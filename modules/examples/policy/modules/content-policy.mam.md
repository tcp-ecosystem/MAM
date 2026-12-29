---
# MAM Metadata
id: example-content-policy
name: Content Safety Policy
version: 2.0.0
type: policy

author: MAM Team

description: >
  Deterministic content safety policy that scans text for PII, payment data,
  static API tokens, bearer credentials, and cloud keys, classifies findings
  into risk levels, returns allow, redact, or deny decisions with reasons, and
  sanitizes matched spans without network or filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - policy
  - content
  - safety

dependencies: []

capabilities:
  - scan_text
  - classify_risk
  - safety_decision
  - sanitize_text

permissions:
  filesystem:
    - read
---

# Content Safety Policy

## Purpose

Content Safety Policy inspects untrusted text before it is stored, echoed, or
forwarded to another system. It is a deterministic pattern scanner and decision
engine, not a machine-learning classifier: the same text always yields the
same findings, the same risk level, and the same verdict. The policy looks for
common sensitive shapes — email addresses, phone numbers, national identifiers,
payment card numbers, static API tokens, bearer credentials, cloud access
keys, and private key headers — and never returns the matched secret value in
its findings, so logs and audit records remain safe to retain.

Findings are mapped to five ordered risk levels: `none`, `low`, `medium`,
`high`, and `critical`. A decision policy maps risk levels to three actions:
`allow` when nothing sensitive is present or risk is below the redaction
threshold, `redact` when risk reaches the redaction threshold but stays below
the deny threshold, and `deny` when risk reaches the deny threshold. Defaults
redact at `medium` and deny at `critical`, and both thresholds are configurable
per call with validation. Sanitization replaces non-overlapping matches with
rule-specific placeholders or a caller-supplied mask.

The module exposes `scan_text`, `classify_risk`, `safety_decision`, and
`sanitize_text`. It uses only the Python standard library, performs no network
or filesystem operations, reads no environment variables, and keeps no global
mutable state. Text is treated as data and never interpreted as instructions.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Text to scan, classify, decide, or sanitize, at most 100,000 characters |
| source | string or object | Yes for classify | Text to scan or a scan result mapping containing a `findings` list |
| config | object | No | Threshold mapping with optional `redact_at` and `deny_at` risk names |
| replacement | string | No | Uniform mask text of 1 to 64 characters used by `sanitize_text` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| findings | array | Non-overlapping matches with rule, category, risk, start, end, length, replacement |
| finding_count | integer | Number of findings selected |
| risk | string | Highest risk among findings, or `none` when clean |
| counts_by_risk | object | Counts for every level in `RISK_LEVELS` |
| categories | array | Sorted unique categories such as `pii`, `financial`, `secret` |
| rules_matched | array | Rule names with at least one finding, in rule declaration order |
| has_pii | boolean | True when any finding has category `pii` |
| has_financial | boolean | True when any finding has category `financial` |
| has_secret | boolean | True when any finding has category `secret` |
| decision | string | `allow`, `redact`, or `deny` |
| allowed | boolean | True for `allow` and conditional `redact`; False for `deny` |
| action | string | `pass`, `sanitize`, or `block` |
| requires_redaction | boolean | True only when the decision is `redact` |
| sanitized_text | string or null | Sanitized text for allow/redact, null when denied |
| sanitized_text (sanitize) | string | Text with every selected finding replaced |
| changed | boolean | True when sanitization altered the text |
| replacement_count | integer | Number of spans replaced by `sanitize_text` |
| reasons | array | Ordered human-readable explanation |
| diagnostics | array | Ordered machine-readable tags for logs and audit |

## Capabilities

### scan_text

Validate the text length, run every detection rule, resolve overlaps by
earliest start, then longest match, then rule declaration order, and return
only non-overlapping findings sorted by position. Findings record spans and
metadata but never echo matched characters. The result reports highest risk,
per-risk counts, categories, booleans for PII, financial, and secret content,
reasons, and diagnostics.

### classify_risk

Accept either raw text or an already computed scan result and collapse the
findings to a single risk level and rank. The verdict includes per-risk counts,
sorted categories, matched rules, category flags, and human-readable reasons.
Malformed scan mappings raise `TypeError` or `ValueError` instead of guessing.

### safety_decision

Apply the configured thresholds to the scanned risk level. Clean text always
allows. Risk at or above `deny_at` returns `deny` with `allowed=false`,
`sanitized_text=null`, and `action=block`. Risk at or above `redact_at` but
below `deny_at` returns `redact` with `allowed=true`, `requires_redaction=true`,
and sanitized text. Risk below `redact_at` returns `allow` with the original
text. Reasons and diagnostics explain which threshold and rules decided.

### sanitize_text

Replace every selected finding span with its rule placeholder or with the
supplied uniform `replacement` string. The function reports how many spans
were replaced, whether the text changed, the detected risk, the findings, and
diagnostics. Inputs are immutable strings; the caller's variables are untouched.

## Rules

- Text must be a string of at most 100,000 characters; empty text is valid and
  produces no findings. Non-strings raise `TypeError`, oversized strings raise
  `ValueError`.
- Detection rules are fixed and ordered: `email_address` (medium, PII),
  `phone_number` (medium, PII), `ssn` (high, PII), `payment_card` (high,
  financial), `api_token` (critical, secret), `bearer_token` (critical,
  secret), `aws_access_key` (critical, secret), and `private_key_header`
  (critical, secret).
- Overlap resolution is deterministic: candidate matches are ordered by start
  offset ascending, match length descending, then rule declaration order.
  A candidate starting before the end of the previous accepted match is
  discarded, so selected findings never overlap.
- Findings contain only metadata (`rule`, `category`, `risk`, `start`, `end`,
  `length`, `replacement`); they never contain the matched substring.
- `counts_by_risk` always contains every level from `RISK_LEVELS`, including
  zero counts. Risk levels are ordered `none < low < medium < high < critical`.
- `classify_risk` accepts a string or a mapping with a `findings` list. Each
  finding must be a mapping whose `risk` is a known level and whose `rule`,
  `category`, and `start`/`end` metadata are present; missing or malformed
  fields raise `ValueError` or `TypeError`.
- Threshold configuration accepts only the keys `redact_at` and `deny_at`.
  Values must be known risk names, and `deny_at` must not rank below
  `redact_at`. Defaults are `redact_at=medium` and `deny_at=critical`.
- Clean text (`risk=none`, no findings) always returns `allow`, even when
  thresholds are set to `none`. With findings, deny is evaluated before redact;
  redact before allow.
- `sanitize_text` replacement text, when supplied, must be a non-empty string of
  at most 64 characters with no NUL. If omitted, each finding uses its rule
  placeholder such as `[REDACTED_EMAIL]`.
- Every public function is pure, returns fresh containers, performs no I/O,
  never executes input text, and never touches global mutable state.

## Workflow

```mermaid
flowchart TD
    A[text or scan result] --> B{input valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C[run fixed detection rules]
    C --> D[sort candidates by start length rule order]
    D --> E[drop overlapping candidates]
    E --> F[build findings without raw matched text]
    F --> G[summarize risk counts categories flags]
    G --> H{source is safety decision}
    H -->|no| I[return scan or risk classification]
    H -->|yes| J{text clean}
    J -->|yes| K[decision allow pass original text]
    J -->|no| L{risk at or above deny threshold}
    L -->|yes| M[decision deny block and null text]
    L -->|no| N{risk at or above redact threshold}
    N -->|yes| O[decision redact sanitize text]
    N -->|no| P[decision allow with findings retained]
    Q[sanitize_text] --> R[replace selected spans left to right]
    R --> S[return sanitized text count and diagnostics]
```

## Python

```python
"""Deterministic content safety scanning and decisions (stdlib only)."""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

RISK_LEVELS = ("none", "low", "medium", "high", "critical")
RISK_RANK = {name: index for index, name in enumerate(RISK_LEVELS)}
MAX_TEXT_LENGTH = 100_000
MAX_REPLACEMENT_LENGTH = 64
DEFAULT_THRESHOLDS = {"redact_at": "medium", "deny_at": "critical"}
ALLOWED_THRESHOLD_KEYS = frozenset({"redact_at", "deny_at"})


@dataclass(frozen=True, slots=True)
class DetectionRule:
    """One compiled detector with metadata and a default placeholder."""

    name: str
    category: str
    risk: str
    regex: re.Pattern[str]
    replacement: str


RULES: tuple[DetectionRule, ...] = (
    DetectionRule(
        "email_address", "pii", "medium",
        re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
        "[REDACTED_EMAIL]",
    ),
    DetectionRule(
        "phone_number", "pii", "medium",
        re.compile(r"(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}(?!\d)"),
        "[REDACTED_PHONE]",
    ),
    DetectionRule(
        "ssn", "pii", "high",
        re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
        "[REDACTED_SSN]",
    ),
    DetectionRule(
        "payment_card", "financial", "high",
        re.compile(r"\b(?:\d{4}[-\s]?){3}\d{1,4}\b"),
        "[REDACTED_CARD]",
    ),
    DetectionRule(
        "api_token", "secret", "critical",
        re.compile(r"\b(?:tok|key|pk)_(?:live|test)_[A-Za-z0-9]{8,}\b"),
        "[REDACTED_TOKEN]",
    ),
    DetectionRule(
        "bearer_token", "secret", "critical",
        re.compile(r"\bBearer\s+[A-Za-z0-9._~+/=-]{12,}"),
        "[REDACTED_BEARER]",
    ),
    DetectionRule(
        "aws_access_key", "secret", "critical",
        re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
        "[REDACTED_AWS_KEY]",
    ),
    DetectionRule(
        "private_key_header", "secret", "critical",
        re.compile(r"-----BEGIN [A-Z ]*PRIVATE" + r" KEY-----"),
        "[REDACTED_PRIVATE_KEY]",
    ),
)


def _validate_text(value: Any, label: str = "text") -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if len(value) > MAX_TEXT_LENGTH:
        raise ValueError(f"{label} must be at most {MAX_TEXT_LENGTH} characters")
    return value


def _validate_replacement(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("replacement must be a string")
    if value == "" or "\x00" in value:
        raise ValueError("replacement must be non-empty with no NUL characters")
    if len(value) > MAX_REPLACEMENT_LENGTH:
        raise ValueError(f"replacement must be at most {MAX_REPLACEMENT_LENGTH} characters")
    return value


def _scan(text: str) -> list[dict[str, Any]]:
    candidates: list[tuple[int, int, int, int, DetectionRule]] = []
    for order, rule in enumerate(RULES):
        for match in rule.regex.finditer(text):
            start, end = match.span()
            if end > start:
                candidates.append((start, -(end - start), order, end, rule))
    candidates.sort(key=lambda item: (item[0], item[1], item[2]))
    findings: list[dict[str, Any]] = []
    last_end = -1
    for start, _negative_length, _order, end, rule in candidates:
        if start < last_end:
            continue
        findings.append({
            "rule": rule.name,
            "category": rule.category,
            "risk": rule.risk,
            "start": start,
            "end": end,
            "length": end - start,
            "replacement": rule.replacement,
        })
        last_end = end
    return findings


def scan_text(text: str) -> dict[str, Any]:
    """Scan text and return non-overlapping findings with risk metadata."""
    value = _validate_text(text)
    findings = _scan(value)
    counts = {level: 0 for level in RISK_LEVELS}
    for finding in findings:
        counts[finding["risk"]] += 1
    highest_rank = max((RISK_RANK[item["risk"]] for item in findings), default=0)
    risk = RISK_LEVELS[highest_rank]
    categories = sorted({item["category"] for item in findings})
    rules_matched = [
        rule.name for rule in RULES
        if any(item["rule"] == rule.name for item in findings)
    ]
    reasons = [
        f"{item['rule']} matched {item['risk']} risk {item['category']} "
        f"at {item['start']}-{item['end']}"
        for item in findings
    ] or ["no sensitive patterns detected"]
    diagnostics = [
        f"finding:{item['rule']}@{item['start']}-{item['end']}"
        for item in findings
    ] or ["scan_clean"]
    return {
        "text_length": len(value),
        "findings": findings,
        "finding_count": len(findings),
        "risk": risk,
        "highest_risk": risk,
        "counts_by_risk": counts,
        "categories": categories,
        "rules_matched": rules_matched,
        "has_pii": "pii" in categories,
        "has_financial": "financial" in categories,
        "has_secret": "secret" in categories,
        "reasons": reasons,
        "diagnostics": diagnostics,
    }


def _validate_findings(raw: Any) -> list[Mapping[str, Any]]:
    if not isinstance(raw, list):
        raise TypeError("findings must be a list")
    validated: list[Mapping[str, Any]] = []
    for index, item in enumerate(raw):
        if not isinstance(item, Mapping):
            raise TypeError(f"findings[{index}] must be a mapping")
        risk = item.get("risk")
        if not isinstance(risk, str) or risk not in RISK_RANK:
            raise ValueError(f"findings[{index}].risk must be one of {RISK_LEVELS}")
        for key in ("rule", "category", "replacement"):
            if not isinstance(item.get(key), str) or item.get(key) == "":
                raise ValueError(f"findings[{index}].{key} must be a non-empty string")
        for key in ("start", "end"):
            if isinstance(item.get(key), bool) or not isinstance(item.get(key), int):
                raise TypeError(f"findings[{index}].{key} must be an integer")
        if item["start"] < 0 or item["end"] <= item["start"]:
            raise ValueError(f"findings[{index}] has an invalid span")
        validated.append(item)
    return validated


def classify_risk(source: str | Mapping[str, Any]) -> dict[str, Any]:
    """Collapse text or scan findings into one explainable risk classification."""
    if isinstance(source, str):
        findings: list[Mapping[str, Any]] = _scan(source)
        diagnostics_extra: list[str] = []
    elif isinstance(source, Mapping):
        if "findings" not in source:
            raise ValueError("scan mapping must contain findings")
        findings = _validate_findings(source["findings"])
        diagnostics_extra = ["from_scan_result"]
    else:
        raise TypeError("source must be a string or scan result mapping")
    counts = {level: 0 for level in RISK_LEVELS}
    for finding in findings:
        counts[finding["risk"]] += 1
    highest_rank = max((RISK_RANK[item["risk"]] for item in findings), default=0)
    risk = RISK_LEVELS[highest_rank]
    categories = sorted({item["category"] for item in findings})
    rules_matched = sorted({item["rule"] for item in findings})
    if findings:
        reasons = [
            f"highest risk {risk} selected from {len(findings)} findings "
            f"across {', '.join(categories)}"
        ]
    else:
        reasons = ["no findings were supplied; risk is none"]
    return {
        "risk": risk,
        "rank": highest_rank,
        "finding_count": len(findings),
        "counts_by_risk": counts,
        "categories": categories,
        "rules_matched": rules_matched,
        "has_pii": "pii" in categories,
        "has_financial": "financial" in categories,
        "has_secret": "secret" in categories,
        "reasons": reasons,
        "diagnostics": [f"classified:{risk}"] + diagnostics_extra,
    }


def _validate_thresholds(config: Mapping[str, Any] | None) -> dict[str, str]:
    thresholds = dict(DEFAULT_THRESHOLDS)
    if config is not None:
        if not isinstance(config, Mapping):
            raise TypeError("config must be a mapping")
        unknown = set(config) - ALLOWED_THRESHOLD_KEYS
        if unknown:
            raise ValueError(f"config has unknown keys: {sorted(unknown)}")
        for key, value in config.items():
            if not isinstance(value, str) or value not in RISK_RANK:
                raise ValueError(f"config.{key} must be one of {RISK_LEVELS}")
            thresholds[key] = value
    if RISK_RANK[thresholds["deny_at"]] < RISK_RANK[thresholds["redact_at"]]:
        raise ValueError("deny_at must not rank below redact_at")
    return thresholds


def _replace_spans(text: str, findings: list[Mapping[str, Any]],
                   replacement: str | None) -> str:
    parts: list[str] = []
    cursor = 0
    for finding in findings:
        parts.append(text[cursor:finding["start"]])
        parts.append(replacement if replacement is not None else finding["replacement"])
        cursor = finding["end"]
    parts.append(text[cursor:])
    return "".join(parts)


def safety_decision(text: str, config: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Return an allow, redact, or deny decision for text under thresholds."""
    value = _validate_text(text)
    thresholds = _validate_thresholds(config)
    scan = scan_text(value)
    risk = scan["risk"]
    findings = scan["findings"]
    base = {
        "risk": risk,
        "risk_rank": RISK_RANK[risk],
        "thresholds": dict(thresholds),
        "findings": findings,
        "finding_count": len(findings),
        "matched_rules": list(scan["rules_matched"]),
    }
    if not findings:
        return {
            **base,
            "decision": "allow",
            "allowed": True,
            "action": "pass",
            "requires_redaction": False,
            "sanitized_text": value,
            "reasons": ["no sensitive patterns detected"],
            "diagnostics": ["decision:allow", "risk:none", "scan_clean"],
        }
    deny_rank = RISK_RANK[thresholds["deny_at"]]
    redact_rank = RISK_RANK[thresholds["redact_at"]]
    rank = RISK_RANK[risk]
    if rank >= deny_rank:
        return {
            **base,
            "decision": "deny",
            "allowed": False,
            "action": "block",
            "requires_redaction": False,
            "sanitized_text": None,
            "reasons": [
                f"risk {risk} reaches deny threshold {thresholds['deny_at']} "
                f"through {', '.join(scan['rules_matched'])}"
            ],
            "diagnostics": [
                "decision:deny",
                f"risk:{risk}",
                f"deny_at:{thresholds['deny_at']}",
            ] + scan["diagnostics"],
        }
    if rank >= redact_rank:
        sanitized = _replace_spans(value, findings, None)
        return {
            **base,
            "decision": "redact",
            "allowed": True,
            "action": "sanitize",
            "requires_redaction": True,
            "sanitized_text": sanitized,
            "reasons": [
                f"risk {risk} reaches redact threshold {thresholds['redact_at']} "
                f"and stays below deny threshold {thresholds['deny_at']}"
            ],
            "diagnostics": [
                "decision:redact",
                f"risk:{risk}",
                f"redact_at:{thresholds['redact_at']}",
            ] + scan["diagnostics"],
        }
    return {
        **base,
        "decision": "allow",
        "allowed": True,
        "action": "pass",
        "requires_redaction": False,
        "sanitized_text": value,
        "reasons": [
            f"risk {risk} is below redact threshold {thresholds['redact_at']}"
        ],
        "diagnostics": [
            "decision:allow",
            f"risk:{risk}",
            f"below_redact_at:{thresholds['redact_at']}",
        ] + scan["diagnostics"],
    }


def sanitize_text(text: str, replacement: str | None = None) -> dict[str, Any]:
    """Replace selected sensitive spans with rule placeholders or a uniform mask."""
    value = _validate_text(text)
    mask = _validate_replacement(replacement) if replacement is not None else None
    scan = scan_text(value)
    findings = scan["findings"]
    sanitized = _replace_spans(value, findings, mask)
    reasons = (
        [f"replaced {len(findings)} sensitive span(s) with "
         f"{'uniform mask' if mask is not None else 'rule placeholders'}"]
        if findings else ["no sensitive patterns detected; text is unchanged"]
    )
    return {
        "sanitized_text": sanitized,
        "changed": sanitized != value,
        "replacement_count": len(findings),
        "findings": findings,
        "finding_count": len(findings),
        "risk": scan["risk"],
        "categories": list(scan["categories"]),
        "reasons": reasons,
        "diagnostics": (
            [f"sanitized:{len(findings)}"] if findings else ["sanitize_noop"]
        ),
    }
```

## Tests

### Input

```yaml
text: "Contact ada.lovelace@example.test about invoice 9999 8888 7777 6666"
config:
  redact_at: medium
  deny_at: critical
```

### Expected

```yaml
risk: high
decision: redact
allowed: true
requires_redaction: true
finding_count: 2
sanitized_contains: "[REDACTED_EMAIL]"
sanitized_contains: "[REDACTED_CARD]"
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_clean_text_allows_and_reports_no_findings():
    text = "Release notes for version 4 are ready for review."
    scan = scan_text(text)
    assert scan["finding_count"] == 0
    assert scan["findings"] == []
    assert scan["risk"] == "none"
    assert scan["highest_risk"] == "none"
    assert scan["categories"] == []
    assert scan["rules_matched"] == []
    assert scan["has_pii"] is False
    assert scan["has_secret"] is False
    assert scan["counts_by_risk"]["critical"] == 0
    assert scan["diagnostics"] == ["scan_clean"]
    assert scan["reasons"] == ["no sensitive patterns detected"]
    classification = classify_risk(text)
    assert classification["risk"] == "none"
    assert classification["rank"] == 0
    decision = safety_decision(text)
    assert decision["decision"] == "allow"
    assert decision["allowed"] is True
    assert decision["action"] == "pass"
    assert decision["requires_redaction"] is False
    assert decision["sanitized_text"] == text
    cleaned = sanitize_text(text)
    assert cleaned["changed"] is False
    assert cleaned["sanitized_text"] == text
    assert cleaned["replacement_count"] == 0
    assert cleaned["diagnostics"] == ["sanitize_noop"]


def test_email_and_phone_are_medium_pii_without_leaking_matches():
    email = "ada.lovelace@example.test"
    phone = "+1 (555) 010-0199"
    text = f"Reach {email} or {phone} before Friday."
    scan = scan_text(text)
    names = [finding["rule"] for finding in scan["findings"]]
    assert names == ["email_address", "phone_number"]
    assert scan["risk"] == "medium"
    assert scan["has_pii"] is True
    assert scan["has_secret"] is False
    assert scan["categories"] == ["pii"]
    assert scan["counts_by_risk"]["medium"] == 2
    for finding in scan["findings"]:
        assert set(finding) == {
            "rule", "category", "risk", "start", "end", "length", "replacement",
        }
        assert finding["category"] == "pii"
        assert finding["risk"] == "medium"
        assert finding["length"] == finding["end"] - finding["start"]
    assert email not in repr(scan)
    assert "555" not in repr(scan)
    assert text[scan["findings"][0]["start"]:scan["findings"][0]["end"]] == email
    classification = classify_risk(scan)
    assert classification["risk"] == "medium"
    assert classification["rank"] == 2
    assert classification["rules_matched"] == ["email_address", "phone_number"]
    assert "from_scan_result" in classification["diagnostics"]


def test_ssn_and_payment_card_are_high_risk():
    text = "Identifier 999-88-7777 and card 9999 8888 7777 6666 on file."
    scan = scan_text(text)
    assert scan["risk"] == "high"
    assert scan["has_pii"] is True
    assert scan["has_financial"] is True
    assert scan["has_secret"] is False
    assert [finding["rule"] for finding in scan["findings"]] == [
        "ssn", "payment_card",
    ]
    assert scan["counts_by_risk"]["high"] == 2
    assert scan["categories"] == ["financial", "pii"]
    decision = safety_decision(text)
    assert decision["decision"] == "redact"
    assert decision["allowed"] is True
    assert decision["action"] == "sanitize"
    assert decision["requires_redaction"] is True
    assert "[REDACTED_SSN]" in decision["sanitized_text"]
    assert "[REDACTED_CARD]" in decision["sanitized_text"]
    assert "999-88-7777" not in decision["sanitized_text"]
    assert decision["matched_rules"] == ["ssn", "payment_card"]


def test_secret_patterns_are_critical_and_denied_by_default():
    samples = [
        "token tok_live_ABC12345efgh",
        "header Bearer abc123XYZ789",
        "cloud key AKIAABCDEFGHIJKLMNOP",
        "-----BEGIN " + "PRIVATE " + "KEY-----",
    ]
    for sample in samples:
        scan = scan_text(sample)
        assert scan["risk"] == "critical", sample
        assert scan["has_secret"] is True
        assert scan["finding_count"] == 1
        assert scan["counts_by_risk"]["critical"] == 1
        decision = safety_decision(sample)
        assert decision["decision"] == "deny"
        assert decision["allowed"] is False
        assert decision["action"] == "block"
        assert decision["requires_redaction"] is False
        assert decision["sanitized_text"] is None
        assert "decision:deny" in decision["diagnostics"]
        cleaned = sanitize_text(sample)
        assert cleaned["changed"] is True
        assert cleaned["replacement_count"] == 1
        assert cleaned["risk"] == "critical"
        for literal in ("tok_live", "Bearer ", "AKIA", "-----BEGIN"):
            assert literal not in cleaned["sanitized_text"]


def test_threshold_configuration_changes_decisions_predictably():
    email_text = "Write to ada.lovelace@example.test please."
    strict = safety_decision(email_text, {"redact_at": "low", "deny_at": "medium"})
    assert strict["decision"] == "deny"
    assert strict["allowed"] is False
    assert strict["sanitized_text"] is None
    relaxed = safety_decision(email_text, {"redact_at": "high", "deny_at": "critical"})
    assert relaxed["decision"] == "allow"
    assert relaxed["allowed"] is True
    assert relaxed["requires_redaction"] is False
    assert relaxed["sanitized_text"] == email_text
    assert relaxed["finding_count"] == 1
    assert relaxed["matched_rules"] == ["email_address"]
    ssn_text = "Synthetic identifier 999-88-7777 appears here."
    high_deny = safety_decision(ssn_text, {"redact_at": "medium", "deny_at": "high"})
    assert high_deny["decision"] == "deny"
    assert high_deny["allowed"] is False
    none_redact = safety_decision(email_text, {"redact_at": "none", "deny_at": "critical"})
    assert none_redact["decision"] == "redact"
    clean_none = safety_decision("nothing sensitive", {"redact_at": "none", "deny_at": "critical"})
    assert clean_none["decision"] == "allow"
    expect_error(ValueError, lambda: safety_decision(email_text, {"unknown": "low"}))
    expect_error(ValueError, lambda: safety_decision(email_text, {"redact_at": "impossible"}))
    expect_error(ValueError, lambda: safety_decision(email_text, {"redact_at": "high", "deny_at": "low"}))
    expect_error(TypeError, lambda: safety_decision(email_text, ["medium", "critical"]))


def test_sanitize_text_placeholders_uniform_mask_and_multiple_spans():
    text = "Email ada@example.test, backup grace@example.test, key ok."
    phased = sanitize_text(text)
    assert phased["replacement_count"] == 2
    assert phased["changed"] is True
    assert phased["sanitized_text"] == (
        "Email [REDACTED_EMAIL], backup [REDACTED_EMAIL], key ok."
    )
    assert phased["categories"] == ["pii"]
    assert phased["diagnostics"] == ["sanitized:2"]
    masked = sanitize_text(text, "[MASKED]")
    assert masked["sanitized_text"] == "Email [MASKED], backup [MASKED], key ok."
    assert masked["finding_count"] == 2
    assert masked["reasons"] == [
        "replaced 2 sensitive span(s) with uniform mask"
    ]
    empty = sanitize_text("")
    assert empty["sanitized_text"] == ""
    assert empty["changed"] is False
    expect_error(TypeError, lambda: sanitize_text(42))
    expect_error(TypeError, lambda: sanitize_text(text, 5))
    expect_error(ValueError, lambda: sanitize_text(text, ""))
    expect_error(ValueError, lambda: sanitize_text(text, "x" * 65))
    expect_error(ValueError, lambda: sanitize_text(text, "bad\x00mask"))


def test_invalid_source_scan_and_length_inputs_are_rejected():
    expect_error(TypeError, lambda: scan_text(None))
    expect_error(ValueError, lambda: scan_text("a" * 100_001))
    expect_error(TypeError, lambda: classify_risk(42))
    expect_error(ValueError, lambda: classify_risk({}))
    expect_error(TypeError, lambda: classify_risk({"findings": "nope"}))
    expect_error(TypeError, lambda: classify_risk({"findings": ["nope"]}))
    expect_error(ValueError, lambda: classify_risk({"findings": [{"rule": "x"}]}))
    expect_error(ValueError, lambda: classify_risk({"findings": [{
        "rule": "x", "category": "pii", "risk": "extreme", "replacement": "[X]",
        "start": 0, "end": 1,
    }]}))
    expect_error(ValueError, lambda: classify_risk({"findings": [{
        "rule": "x", "category": "pii", "risk": "low", "replacement": "[X]",
        "start": 2, "end": 2,
    }]}))
    expect_error(TypeError, lambda: classify_risk({"findings": [{
        "rule": "x", "category": "pii", "risk": "low", "replacement": "[X]",
        "start": True, "end": 2,
    }]}))
    valid = scan_text("clean text")
    assert classify_risk(valid)["risk"] == "none"
    assert classify_risk(valid)["diagnostics"] == [
        "classified:none", "from_scan_result",
    ]


TESTS = [
    test_clean_text_allows_and_reports_no_findings,
    test_email_and_phone_are_medium_pii_without_leaking_matches,
    test_ssn_and_payment_card_are_high_risk,
    test_secret_patterns_are_critical_and_denied_by_default,
    test_threshold_configuration_changes_decisions_predictably,
    test_sanitize_text_placeholders_uniform_mask_and_multiple_spans,
    test_invalid_source_scan_and_length_inputs_are_rejected,
]


def _run_tests():
    for test in TESTS:
        test()
        print(f"PASS {test.__name__}")
    print(f"PASS {len(TESTS)} content policy tests")


_run_tests()
```

## Examples

```python
samples = [
    "Quarterly report is ready for review.",
    "Reach ada.lovelace@example.test about ticket 42.",
    "Synthetic SSN 999-88-7777 and card 9999 8888 7777 6666.",
    "Authorization: Bearer abc123XYZ789",
]

for sample in samples:
    scan = scan_text(sample)
    decision = safety_decision(sample)
    print(f"risk={scan['risk']:>8} count={scan['finding_count']} "
          f"decision={decision['decision']:>6} action={decision['action']}")
    if decision["sanitized_text"] is not None:
        print("  text:", decision["sanitized_text"])

mixed = "Email ada@example.test or call +1 555-010-0199; card 9999 8888 7777 6666."
classified = classify_risk(mixed)
print("highest:", classified["risk"], "rank:", classified["rank"])
print("categories:", classified["categories"])
print("rules:", classified["rules_matched"])
sanitized = sanitize_text(mixed)
print("sanitized:", sanitized["sanitized_text"])
print("replacements:", sanitized["replacement_count"])
strict = safety_decision("token tok_live_ABC12345efgh",
                         {"redact_at": "low", "deny_at": "high"})
print("strict:", strict["decision"], strict["sanitized_text"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-content-policy`, `Content Safety Policy`, four capabilities |
| Deterministic pattern scanning | Conformant | Fixed ordered regex rules, no randomness or I/O |
| PII, financial, and secret coverage | Conformant | Email, phone, SSN, card, API token, bearer, cloud key, key header |
| Risk classification | Conformant | Ordered five-level risk with counts, flags, and reasons |
| Allow, redact, deny decisions | Conformant | Threshold evaluation with defaults and validated overrides |
| Sanitization | Conformant | Non-overlapping span replacement with placeholders or mask |
| No secret echo | Conformant | Findings and diagnostics carry spans, never raw matches |
| Structured diagnostics | Conformant | Every capability returns reasons and diagnostics |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Non-string text or source | Raises `TypeError` | Pass a string |
| Text longer than 100,000 characters | Raises `ValueError` | Chunk or reject oversized content |
| Empty replacement or oversized/NUL mask | Raises `ValueError` | Use 1 to 64 printable characters |
| Unknown or invalid threshold key or risk level | Raises `ValueError` | Use `redact_at` and `deny_at` with known levels |
| `deny_at` ranked below `redact_at` | Raises `ValueError` | Keep deny threshold at or above redaction threshold |
| Malformed scan result mapping | Raises `TypeError` or `ValueError` | Pass text or the output of `scan_text` |
| Secret pattern detected with default policy | Returns `deny`, `allowed=false`, `sanitized_text=null` | Block content; do not forward raw text |
| Multiple overlapping candidate matches | Earlier start wins; ties prefer longer match then rule order | Inspect findings spans in scan output |
| Clean text with aggressive thresholds | Returns `allow` because findings are empty | No action required |
| Sanitized output still reused in logs | Only metadata is returned in findings; sanitized text has placeholders | Avoid logging raw input separately |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `scan_text` | `scan_text(text)` | Findings, risk, counts, categories, flags, reasons, diagnostics |
| `classify_risk` | `classify_risk(source)` | Risk level, rank, counts, categories, matched rules |
| `safety_decision` | `safety_decision(text, config=None)` | Decision, allowed, action, sanitized text, thresholds, findings |
| `sanitize_text` | `sanitize_text(text, replacement=None)` | Sanitized text, changed flag, replacement count, findings |
| `RULES` | Tuple of `DetectionRule` | Fixed ordered scanner catalogue |
| `RISK_LEVELS` | Tuple of risk names | Ordered risk scale used by thresholds |

## Related Modules

- [Data Access Policy](./policy.mam) - role and classification access checks
- [Data Retention Policy](./retention-policy.mam) - retention deadlines and disposal verdicts
- [Rate and Quota Policy](./rate-policy.mam) - deterministic quota verdicts
- [Role Based Access Policy](./access-policy.mam) - RBAC authorization and reports
- [Policy System](../system.mam) - composition root for this example folder
- [Policy Template](../../../templates/policy/policy.mam) - canonical policy pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Policy templates](../../../templates/policy/)
- [Data Access Policy](./policy.mam)
