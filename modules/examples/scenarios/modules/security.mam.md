---
# MAM Metadata
id: security-scanner
name: Security Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Offline security guardrail primitives for MAM modules: secret pattern
  scanning with placeholder suppression and redaction, input sanitization,
  allow/deny policy evaluation, and sliding-window rate limiting with an
  injectable clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - scanning
  - secrets
  - validation

dependencies: []

capabilities:
  - scan_secrets
  - sanitize
  - check_policy
  - rate_limit

permissions:
  filesystem:
    - read
  network:
    - none
  python:
    - sandbox
---

# Security Module

## Purpose

Provide deterministic security primitives that can be embedded as guardrails
in agent workflows, pipelines, and API boundaries without network access or
third-party dependencies. The module detects common credential shapes, suppresses
documented placeholder values, and reports only redacted findings so logs and
telemetry never receive raw secret material.

Additional capabilities sanitize untrusted text by removing control and format
characters, normalize whitespace, evaluate deny and allow policy patterns, and
enforce sliding-window rate limits per client using an injected clock.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Text scanned for secrets, sanitized, or evaluated against policy |
| policy | dict | Yes | Mapping with optional `deny` and `allow` pattern lists |
| client_id | string | Yes | Non-empty client identifier up to 128 characters for rate limiting |
| window_sec | integer | No | Sliding window in seconds from 1 to 86400, defaults to 60 |
| max_requests | integer | No | Maximum requests per window, defaults to 100 |
| max_length | integer | No | Optional truncation limit for `sanitize` |
| clock | callable | No | Zero-argument callable returning numeric seconds |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| findings | list | Redacted matches with rule, severity, position, length, redacted text |
| sanitized | string | Cleaned text with control characters and excess whitespace removed |
| violations | list | Policy violations with pattern, reason, severity, and position |
| allowed | boolean | Whether a rate-limited request is permitted |
| remaining | integer | Remaining requests in the current window after this call |
| retry_after_sec | float | Seconds until the next request is permitted when denied |

## Capabilities

### scan_secrets

Scan text with ordered regex rules for cloud keys, provider tokens, private key
blocks, connection strings, generic API keys, password assignments, JWT-shaped
tokens, and generic secrets. Findings whose matched text resembles a documented
placeholder are suppressed; remaining findings contain only masked previews.

### sanitize

Remove control characters except newlines, replace tabs and carriage returns
deterministically, remove Unicode format characters, collapse repeated spaces,
limit consecutive blank lines to one, trim outer whitespace, and optionally
truncate to `max_length`.

### check_policy

Evaluate text against deny patterns and optional allow patterns. Each entry may
be a regex string or a mapping with `pattern`, `reason`, `severity`, and
`case_sensitive`. Invalid regexes, unknown keys, and invalid severities raise
`ValueError`.

### rate_limit

Apply a per-client sliding-window rate limit using the scanner clock, update
the request log for allowed calls, return retry timing for denied calls, and
evict stale or least-recently-used client buckets beyond `max_clients`.

## Rules

- Findings MUST NOT contain raw matched secret values; previews MUST be masked.
- Placeholder matches containing markers such as `example`, `changeme`, `placeholder`, or `your_secret` MUST be suppressed.
- Scanning, sanitization, and policy evaluation MUST be pure string/pattern processing with no I/O.
- `sanitize` MUST preserve single newlines and collapse 3+ newlines to two.
- Policy deny entries MUST be evaluated in listed order; an allow list requires at least one match.
- Policy patterns MUST compile with case-insensitive matching unless `case_sensitive` is true.
- Rate limits MUST use a sliding window and a non-decreasing injected clock.
- Denied rate-limited requests MUST NOT append to the client's timestamp log.
- `max_clients` MUST bound memory by evicting stale buckets and then least-recently-used clients.
- Invalid text types, patterns, severities, and limit arguments MUST raise `ValueError`.

## Workflow

```mermaid
flowchart TD
    A[Receive request] --> B{Action}
    B -->|scan_secrets| C[Compile ordered secret rules]
    C --> D[Find matches in text]
    D --> E{Placeholder marker present}
    E -->|yes| F[Suppress match]
    E -->|no| G[Redact span and record finding]
    G --> H[Sort findings by position and rule]
    B -->|sanitize| I[Normalize newlines and remove control chars]
    I --> J[Collapse spaces and blank lines]
    J --> K[Trim and optionally truncate]
    B -->|check_policy| L[Validate policy entries]
    L --> M[Evaluate deny rules in order]
    M --> N{Allow list present}
    N -->|yes| O[Require at least one allow match]
    N -->|no| P[Return violations]
    O --> P
    B -->|rate_limit| Q[Validate client and window arguments]
    Q --> R[Evict stale timestamps for client]
    R --> S{Count below max_requests}
    S -->|yes| T[Append timestamp and allow]
    S -->|no| U[Deny with retry_after_sec]
```

## Python

### Rules, Redaction, and Sanitization

```python
"""Deterministic offline security guardrail primitives (stdlib only)."""
from __future__ import annotations

from collections import OrderedDict, deque
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
import math
import re
import time
from typing import Any
import unicodedata

MAX_POLICY_TEXT_LENGTH = 1_000_000
MAX_CLIENT_ID_LENGTH = 128
DEFAULT_WINDOW_SEC = 60
DEFAULT_MAX_REQUESTS = 100
DEFAULT_MAX_CLIENTS = 1000
VALID_SEVERITIES = ("critical", "high", "medium", "low", "info")
SEVERITY_SET = frozenset(VALID_SEVERITIES)
PLACEHOLDER_MARKERS = (
    "your_secret",
    "your-secret",
    "your_secret_here",
    "changeme",
    "placeholder",
    "example",
    "sample",
    "dummy",
    "redacted",
    "xxxx",
    "test_secret",
    "test-secret",
)


@dataclass(frozen=True)
class SecretRule:
    """Named regular expression that identifies a credential shape."""

    name: str
    pattern: re.Pattern[str]
    severity: str


SECRET_RULES: tuple[SecretRule, ...] = (
    SecretRule(
        "AWS Access Key",
        re.compile(r"(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])"),
        "critical",
    ),
    SecretRule(
        "GitHub Token",
        re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,255}\b"),
        "critical",
    ),
    SecretRule(
        "Private Key Block",
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
        "critical",
    ),
    SecretRule(
        "Connection String",
        re.compile(
            r"(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://"
            r"[^\s:@/]+:[^\s:@/]+@[^\s/]+",
            re.IGNORECASE,
        ),
        "critical",
    ),
    SecretRule(
        "Generic API Key",
        re.compile(
            r"(?i)\b(?:api[_-]?key|apikey|access[_-]?key)\b\s*[:=]\s*"
            r"['\"]?([A-Za-z0-9_\-]{16,})['\"]?"
        ),
        "high",
    ),
    SecretRule(
        "Password Assignment",
        re.compile(
            r"(?i)\b(?:password|passwd|pwd)\b\s*[:=]\s*['\"]?([^\s'\"]{8,})['\"]?"
        ),
        "high",
    ),
    SecretRule(
        "JWT Token",
        re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"),
        "medium",
    ),
    SecretRule(
        "Generic Secret",
        re.compile(
            r"(?i)\b(?:secret|token|credential)\b\s*[:=]\s*"
            r"['\"]?([A-Za-z0-9_\-]{12,})['\"]?"
        ),
        "medium",
    ),
)


def _mask(text: str) -> str:
    """Return a masked preview that never includes most of the secret."""
    if len(text) <= 8:
        return "****"
    return f"{text[:2]}****{text[-2:]}"


def _is_placeholder(matched_text: str) -> bool:
    """Suppress matches containing documented example or placeholder markers."""
    lowered = matched_text.lower()
    return any(marker in lowered for marker in PLACEHOLDER_MARKERS)


def validate_severity(value: Any) -> str:
    """Validate a severity label used by policy entries."""
    if value not in SEVERITY_SET:
        raise ValueError(f"severity must be one of: {', '.join(VALID_SEVERITIES)}")
    return value


class SecurityScanner:
    """Secret scanning, sanitization, policy checks, and rate limiting."""

    def __init__(
        self,
        *,
        clock: Callable[[], float] | None = None,
        max_clients: int = DEFAULT_MAX_CLIENTS,
    ) -> None:
        if isinstance(max_clients, bool) or not isinstance(max_clients, int) or max_clients <= 0:
            raise ValueError("max_clients must be a positive integer")
        if clock is not None and not callable(clock):
            raise ValueError("clock must be callable or None")
        self._clock = clock or time.monotonic
        self.max_clients = max_clients
        self._windows: OrderedDict[str, deque[float]] = OrderedDict()

    def _validate_text(self, text: Any) -> str:
        """Validate text arguments for scanning and filtering."""
        if not isinstance(text, str):
            raise ValueError(f"text must be a string, got {type(text).__name__}")
        if len(text) > MAX_POLICY_TEXT_LENGTH:
            raise ValueError(f"text must be at most {MAX_POLICY_TEXT_LENGTH} characters")
        return text

    def scan_secrets(self, text: str) -> list[dict[str, Any]]:
        """Scan text for credential patterns and return redacted findings."""
        checked = self._validate_text(text)
        findings: list[dict[str, Any]] = []
        for rule in SECRET_RULES:
            for match in rule.pattern.finditer(checked):
                matched = match.group(0)
                if _is_placeholder(matched):
                    continue
                findings.append(
                    {
                        "rule": rule.name,
                        "severity": rule.severity,
                        "start": match.start(),
                        "end": match.end(),
                        "length": len(matched),
                        "redacted": _mask(matched),
                    }
                )
        findings.sort(key=lambda item: (item["start"], item["rule"]))
        return findings

    def sanitize(self, text: str, *, max_length: int | None = None) -> str:
        """Strip control and format characters and normalize whitespace."""
        checked = self._validate_text(text)
        if max_length is not None:
            if isinstance(max_length, bool) or not isinstance(max_length, int) or max_length <= 0:
                raise ValueError("max_length must be a positive integer or None")
        normalized = checked.replace("\r\n", "\n").replace("\r", "\n")
        cleaned_chars: list[str] = []
        for char in normalized:
            if char == "\n":
                cleaned_chars.append("\n")
            elif char == "\t":
                cleaned_chars.append(" ")
            elif unicodedata.category(char) in ("Cc", "Cf"):
                continue
            else:
                cleaned_chars.append(char)
        cleaned = "".join(cleaned_chars)
        cleaned = re.sub(r"[ \f\v]+", " ", cleaned)
        cleaned = re.sub(r" *\n *", "\n", cleaned)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        cleaned = cleaned.strip()
        if max_length is not None and len(cleaned) > max_length:
            cleaned = cleaned[:max_length].rstrip()
        return cleaned

    def _compile_policy_entries(
        self,
        entries: Any,
        label: str,
    ) -> list[dict[str, Any]]:
        """Validate and compile deny or allow policy entries."""
        if entries is None:
            return []
        if isinstance(entries, (str, bytes)) or not isinstance(entries, Sequence):
            raise ValueError(f"policy {label} must be a list")
        compiled: list[dict[str, Any]] = []
        for index, entry in enumerate(entries):
            if isinstance(entry, str):
                pattern_text = entry
                reason = f"Matched {label} pattern"
                severity = "medium"
                case_sensitive = False
            elif isinstance(entry, Mapping):
                unknown = set(entry) - {"pattern", "reason", "severity", "case_sensitive"}
                if unknown:
                    raise ValueError(f"policy {label}[{index}] has unknown keys: {sorted(unknown)}")
                pattern_text = entry.get("pattern")
                reason = entry.get("reason", f"Matched {label} pattern")
                severity = validate_severity(entry.get("severity", "medium"))
                case_sensitive = entry.get("case_sensitive", False)
                if not isinstance(reason, str) or not reason.strip():
                    raise ValueError(f"policy {label}[{index}] reason must be a non-empty string")
                if not isinstance(case_sensitive, bool):
                    raise ValueError(f"policy {label}[{index}] case_sensitive must be a boolean")
            else:
                raise ValueError(f"policy {label}[{index}] must be a string or mapping")
            if not isinstance(pattern_text, str) or not pattern_text:
                raise ValueError(f"policy {label}[{index}] pattern must be a non-empty string")
            flags = 0 if case_sensitive else re.IGNORECASE
            try:
                compiled_pattern = re.compile(pattern_text, flags)
            except re.error as exc:
                raise ValueError(
                    f"policy {label}[{index}] has invalid regex: {exc}"
                ) from exc
            compiled.append(
                {
                    "pattern": pattern_text,
                    "regex": compiled_pattern,
                    "reason": reason,
                    "severity": severity,
                }
            )
        return compiled

    def check_policy(self, text: str, policy: Mapping[str, Any]) -> list[dict[str, Any]]:
        """Evaluate deny and allow policy patterns and return violations."""
        checked = self._validate_text(text)
        if not isinstance(policy, Mapping):
            raise ValueError("policy must be a mapping")
        unknown = set(policy) - {"deny", "allow"}
        if unknown:
            raise ValueError(f"unknown policy keys: {sorted(unknown)}")
        deny = self._compile_policy_entries(policy.get("deny"), "deny")
        allow = self._compile_policy_entries(policy.get("allow"), "allow")
        violations: list[dict[str, Any]] = []
        for entry in deny:
            match = entry["regex"].search(checked)
            if match:
                violations.append(
                    {
                        "type": "deny",
                        "pattern": entry["pattern"],
                        "reason": entry["reason"],
                        "severity": entry["severity"],
                        "position": match.start(),
                    }
                )
        if allow:
            if not any(entry["regex"].search(checked) for entry in allow):
                violations.append(
                    {
                        "type": "allow",
                        "pattern": None,
                        "reason": "Text does not match any allow pattern",
                        "severity": "medium",
                        "position": None,
                    }
                )
        return violations

    def _sanitize_bound(self, value: Any, label: str, low: int, high: int) -> int:
        """Validate an integer bound for rate limiting."""
        if isinstance(value, bool) or not isinstance(value, int) or not (low <= value <= high):
            raise ValueError(f"{label} must be an integer between {low} and {high}")
        return value

    def _now(self) -> float:
        """Read a finite timestamp from the injected clock."""
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("clock must return numeric seconds")
        numeric = float(value)
        if not math.isfinite(numeric):
            raise ValueError("clock must return finite seconds")
        return numeric

    def _evict_stale_clients(self, now: float, window_sec: int) -> None:
        """Drop client buckets whose newest timestamp left the window."""
        cutoff = now - window_sec
        stale = [
            key
            for key, timestamps in self._windows.items()
            if not timestamps or timestamps[-1] <= cutoff
        ]
        for key in stale:
            del self._windows[key]

    def rate_limit(
        self,
        client_id: str,
        window_sec: int = DEFAULT_WINDOW_SEC,
        max_requests: int = DEFAULT_MAX_REQUESTS,
    ) -> dict[str, Any]:
        """Check and update a sliding-window request limit for one client."""
        if (
            not isinstance(client_id, str)
            or not client_id.strip()
            or len(client_id) > MAX_CLIENT_ID_LENGTH
            or any(unicodedata.category(char).startswith("C") for char in client_id)
        ):
            raise ValueError("client_id must be a non-empty safe string up to 128 characters")
        checked_window = self._sanitize_bound(window_sec, "window_sec", 1, 86_400)
        checked_limit = self._sanitize_bound(max_requests, "max_requests", 1, 1_000_000)
        now = self._now()
        self._evict_stale_clients(now, checked_window)
        timestamps = self._windows.get(client_id)
        if timestamps is None:
            if len(self._windows) >= self.max_clients:
                oldest = next(iter(self._windows))
                del self._windows[oldest]
            timestamps = deque()
            self._windows[client_id] = timestamps
        else:
            self._windows.move_to_end(client_id)
        if timestamps and now < timestamps[-1]:
            raise ValueError("clock moved backwards for client")
        cutoff = now - checked_window
        while timestamps and timestamps[0] <= cutoff:
            timestamps.popleft()
        allowed = len(timestamps) < checked_limit
        if allowed:
            timestamps.append(now)
        remaining = max(0, checked_limit - len(timestamps))
        retry_after = 0.0 if allowed else max(0.0, timestamps[0] + checked_window - now)
        return {
            "allowed": allowed,
            "remaining": remaining,
            "limit": checked_limit,
            "window_sec": checked_window,
            "retry_after_sec": round(retry_after, 3),
        }
```

## Tests

### Input

```yaml
action: scan_secrets
text: "api_key=Q7Q7Q7Q7Q7Q7Q7Q7Q7"
```

### Expected

```yaml
findings: at_least_one
severity: high
```

```python
class FakeClock:
    def __init__(self, start: float = 100.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_scan_clean_text_has_no_findings() -> None:
    scanner = SecurityScanner()
    assert scanner.scan_secrets("No secrets here, just plain documentation.") == []
    assert scanner.scan_secrets("") == []


def test_scan_detects_synthetic_api_key_without_leaking() -> None:
    secret_value = "Q7" * 12
    scanner = SecurityScanner()
    findings = scanner.scan_secrets(f"api_key={secret_value}")
    assert len(findings) == 1
    finding = findings[0]
    assert finding["rule"] == "Generic API Key"
    assert finding["severity"] == "high"
    assert finding["length"] == len(f"api_key={secret_value}")
    assert "redacted" in finding and "match" not in finding
    assert secret_value not in repr(findings)
    assert finding["redacted"].startswith("ap")
    assert finding["redacted"].endswith("Q7")


def test_scan_multiple_rule_types_and_order() -> None:
    gh_token = "ghp_" + "A1" * 18
    aws_key = "AKIA" + "Z7Q7Q7Q7Q7Q7Q7Q7"
    conn = "postgres://user:pass@db.internal:5432/app"
    text = f"first {aws_key} then {gh_token} and {conn}"
    findings = SecurityScanner().scan_secrets(text)
    rules = [finding["rule"] for finding in findings]
    assert {"AWS Access Key", "GitHub Token", "Connection String"} <= set(rules)
    assert [f["start"] for f in findings] == sorted(f["start"] for f in findings)
    assert all(f["severity"] == "critical" for f in findings if f["rule"] != "Password Assignment")


def test_scan_suppresses_placeholders() -> None:
    scanner = SecurityScanner()
    samples = [
        "api_key=your_secret_here",
        "password=changeme",
        "token=placeholder_value_123",
        "AKIAIOSFODNN7EXAMPLE",
        "secret=example_value_1234",
    ]
    for sample in samples:
        assert scanner.scan_secrets(sample) == [], sample


def test_sanitize_control_and_whitespace() -> None:
    scanner = SecurityScanner()
    dirty = "Hello\x00\x01  World\t\t!\n\n\n\nNext\u202eline"
    cleaned = scanner.sanitize(dirty)
    assert cleaned == "Hello World !\n\nNextline"
    assert "\x00" not in cleaned
    assert "\u202e" not in cleaned
    assert scanner.sanitize("  a\r\n\r\n\r\n b  ") == "a\n\nb"
    assert scanner.sanitize("abcdef", max_length=3) == "abc"
    try:
        scanner.sanitize(42)  # type: ignore[arg-type]
    except ValueError:
        pass
    else:
        raise AssertionError("non-string text must be rejected")
    try:
        scanner.sanitize("text", max_length=0)
    except ValueError:
        pass
    else:
        raise AssertionError("zero max_length must be rejected")


def test_policy_deny_allow_and_validation() -> None:
    scanner = SecurityScanner()
    deny_policy = {
        "deny": [
            {
                "pattern": r"rm\s+-rf",
                "reason": "Dangerous command",
                "severity": "critical",
            }
        ]
    }
    violations = scanner.check_policy("sudo rm -rf /", deny_policy)
    assert len(violations) == 1
    assert violations[0]["reason"] == "Dangerous command"
    assert violations[0]["severity"] == "critical"
    assert violations[0]["position"] == 5
    clean = scanner.check_policy("echo hello", deny_policy)
    assert clean == []

    allow_policy = {"allow": [r"select\s+.*\s+from"]}
    assert scanner.check_policy("SELECT name FROM users", allow_policy) == []
    denied_by_allow = scanner.check_policy("DROP TABLE users", allow_policy)
    assert len(denied_by_allow) == 1
    assert denied_by_allow[0]["type"] == "allow"

    case_policy = {"deny": [{"pattern": "SECRET", "case_sensitive": True}]}
    assert scanner.check_policy("secret", case_policy) == []
    assert len(scanner.check_policy("SECRET", case_policy)) == 1

    bad_policies = (
        "not-a-map",
        {"unknown": []},
        {"deny": "rm"},
        {"deny": [{"pattern": "["}]},
        {"deny": [{"pattern": "x", "severity": "urgent"}]},
        {"deny": [{"pattern": "x", "extra": True}]},
        {"deny": [{"pattern": "x", "case_sensitive": "yes"}]},
        {"allow": [123]},
    )
    for policy in bad_policies:
        try:
            scanner.check_policy("text", policy)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid policy must be rejected: {policy!r}")


def test_rate_limit_window_and_retry_after() -> None:
    clock = FakeClock(10.0)
    scanner = SecurityScanner(clock=clock)
    for _ in range(3):
        result = scanner.rate_limit("client-1", window_sec=60, max_requests=3)
        assert result["allowed"] is True
    assert result["remaining"] == 0
    denied = scanner.rate_limit("client-1", window_sec=60, max_requests=3)
    assert denied["allowed"] is False
    assert denied["remaining"] == 0
    assert denied["retry_after_sec"] == 60.0
    clock.advance(59.0)
    still_denied = scanner.rate_limit("client-1", window_sec=60, max_requests=3)
    assert still_denied["allowed"] is False
    assert still_denied["retry_after_sec"] == 1.0
    clock.advance(1.0)
    allowed_again = scanner.rate_limit("client-1", window_sec=60, max_requests=3)
    assert allowed_again["allowed"] is True
    assert allowed_again["remaining"] == 2


def test_rate_limit_client_isolation_lru_and_validation() -> None:
    clock = FakeClock(0.0)
    scanner = SecurityScanner(clock=clock, max_clients=2)
    assert scanner.rate_limit("a", 10, 1)["allowed"] is True
    assert scanner.rate_limit("b", 10, 1)["allowed"] is True
    clock.advance(1.0)
    assert scanner.rate_limit("a", 10, 1)["allowed"] is False
    assert scanner.rate_limit("c", 10, 1)["allowed"] is True
    assert scanner.rate_limit("b", 10, 1)["allowed"] is True
    assert scanner.rate_limit("a", 10, 1)["allowed"] is True

    for args in (
        ({},),
    ):
        pass
    bad_calls = (
        ("", 60, 10),
        ("x" * 129, 60, 10),
        ("client", 0, 10),
        ("client", True, 10),
        ("client", 60, 0),
        ("client", 60, "10"),
        (42, 60, 10),
    )
    for client_id, window, limit in bad_calls:
        try:
            scanner.rate_limit(client_id, window, limit)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid rate limit args must fail: {client_id!r}")

    backwards_clock = FakeClock(10.0)
    broken = SecurityScanner(clock=backwards_clock)
    assert broken.rate_limit("c", 60, 5)["allowed"] is True
    backwards_clock.now = 5.0
    try:
        broken.rate_limit("c", 60, 5)
    except ValueError:
        pass
    else:
        raise AssertionError("backwards clock must be rejected")
```

## Examples

### Scan Text and Inspect Redacted Findings

```python
scanner = SecurityScanner()
aws_key = "AKIA" + "Z7Q7Q7Q7Q7Q7Q7Q7"
findings = scanner.scan_secrets(f"deploy key {aws_key} and api_key={'Q7' * 12}")
for finding in findings:
    print(finding["rule"], finding["severity"], finding["redacted"])
assert aws_key not in repr(findings)
```

### Sanitize Untrusted Input

```python
scanner = SecurityScanner()
cleaned = scanner.sanitize("Hello\x00\x01  World\n\n\n\nNext\tline", max_length=40)
print(repr(cleaned))
```

### Enforce a Policy and a Rate Limit

```python
scanner = SecurityScanner()
violations = scanner.check_policy(
    "SELECT * FROM users",
    {"deny": [{"pattern": r"(?i)select.*from", "reason": "Raw SQL not allowed", "severity": "high"}]},
)
print(violations)
print(scanner.rate_limit("client-1", window_sec=60, max_requests=5))
```

## Conformance

- [ ] Frontmatter preserves id `security-scanner`, name `Security Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and no network or filesystem side effects occur.
- [ ] Secret scans detect documented credential patterns and never expose raw matched secrets.
- [ ] Placeholder values are suppressed and findings are sorted deterministically.
- [ ] Sanitization removes control and format characters and normalizes whitespace safely.
- [ ] Policy evaluation supports deny and allow lists, case sensitivity, reasons, and severities.
- [ ] Rate limiting uses a sliding window, honors injected clock, and returns retry timing.
- [ ] Invalid arguments and malformed policies raise `ValueError`.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Error or Result | Remedy |
|---------|-------|-----------------|--------|
| Non-string text | Number or null passed to text capability | `ValueError` | Convert input to string before scanning |
| Oversized text | Text exceeds 1,000,000 characters | `ValueError` | Scan in chunks |
| Invalid policy shape | Not a mapping or unknown top-level keys | `ValueError` | Use only `deny` and `allow` lists |
| Invalid policy regex | Pattern fails to compile | `ValueError` | Correct regex syntax |
| Invalid severity | Label outside five severities | `ValueError` | Use critical, high, medium, low, or info |
| Missing allow match | Text matches no allow pattern | Allow violation entry | Adjust input or allow policy |
| Invalid client id | Empty, too long, or control characters | `ValueError` | Pass a bounded safe identifier |
| Invalid window or limit | Zero, negative, boolean, or non-integer | `ValueError` | Use positive integers in range |
| Clock moved backwards | Injected clock timestamp decreased | `ValueError` | Use a monotonic clock |
| Stale secrets suppressed | Match contained placeholder marker | No finding | Replace placeholder with synthetic test value when testing |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create scanner | `SecurityScanner(clock=None, max_clients=1000)` |
| Scan for secrets | `scanner.scan_secrets(text)` |
| Sanitize text | `scanner.sanitize(text, max_length=None)` |
| Check policy | `scanner.check_policy(text, policy)` |
| Enforce rate limit | `scanner.rate_limit(client_id, window_sec=60, max_requests=100)` |
| Validate severity | `validate_severity(value)` |
| Inspect secret rules | `SECRET_RULES`, `PLACEHOLDER_MARKERS`, `VALID_SEVERITIES` |

## Related Modules

- [Authentication Module](authentication.mam) provides credential issuance and password hashing.
- [BugHunter System](bug-hunter.mam) performs offline vulnerability analysis and reporting.
- [Scenarios System](../../system.mam) composes this module into the scenario graph.
- [Workflow Module](workflow.mam) can invoke guardrails as workflow steps.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- [Scenarios README](../README.md)
