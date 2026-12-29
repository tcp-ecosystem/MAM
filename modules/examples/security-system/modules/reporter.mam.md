---
# MAM Metadata
id: reporter
name: Reporter
version: 2.0.0
type: module

author: MAM Team

description: >
  Renders ranked security findings into a deterministic markdown and JSON report
  with validated severity counts, stable ordering, and credential redaction
  without performing filesystem writes in pure functions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - reporting

dependencies:
  - name: analyzer
    version: ">=2.0.0"

capabilities:
  - report

permissions:
  filesystem:
    - write
---

# Reporter

## Purpose

Reporter is the final stage of the authorized-scope security pipeline. It turns
ranked findings from Analyzer into a stakeholder-ready report whose markdown
body and canonical JSON document are fully deterministic: the same findings,
title, timestamp, and redaction option always produce byte-identical output.

The module validates every finding before rendering, normalizes text, sorts
findings into severity order, computes summary counts from the rendered set,
and redacts credential-like values from titles, assets, rule ids, and evidence.
Redaction covers credential assignments, authorization headers, URL userinfo,
pem-style key blocks, JWT-shaped tokens, cloud-style access keys, and common
provider token prefixes. Redaction is enabled by default and can be disabled
explicitly for trusted internal pipelines.

Although the frontmatter declares the filesystem write permission a host
adapter would need to persist reports, the reference functions are pure. They
never read, write, delete, or list files, never touch the network, never spawn
processes, and never read the system clock. Callers receive the markdown body
and JSON string and decide where and whether to store them.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| findings | list of objects | Yes | - | Ranked or unranked findings from Analyzer |
| title | string | No | `Security Report` | Report heading, cleaned and capped at 120 characters |
| generated_at | string or null | No | `None` | Optional caller-supplied timestamp echoed verbatim |
| redact | boolean | No | `True` | Enable credential-like value redaction in rendered fields |

Each finding object recognizes a required non-empty string `asset`, optional
`severity` defaulting to `info`, optional `title`, `rule_id`, `kind`, `source`,
`depth` defaulting to `1`, `confidence` defaulting to `0.5`, and `evidence`
defaulting to an empty list. Evidence must be a list or tuple of strings.
Confidence must be a number from `0.0` to `1.0`, depth must be a positive
integer, and severity must be one of the five supported levels. Invalid
findings raise `ReportValidationError` before any output is produced.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| schema | string | Report schema identifier `mam.security.report/v1` |
| title | string | Cleaned and redacted report title |
| generated_at | string or null | Validated caller timestamp or `None` |
| counts | object | Counts per severity in order critical, high, medium, low, info |
| total | integer | Total number of rendered findings |
| findings | list | Sanitized findings in deterministic severity order |
| body | string | Deterministic markdown report ending with a newline |
| json | string | Canonical JSON rendering of the structured report |
| redactions | integer | Number of redaction substitutions applied |
| diagnostics | list | Sorted informational diagnostics such as `REPORT_EMPTY` |

The markdown body starts with the report heading, optional generated timestamp
line, optional redaction count line, a severity summary table, and a findings
section. Findings are numbered and include severity tag, title, asset, rule id,
confidence, kind, depth, and evidence entries. The `json` field parses to a
document containing `schema`, `title`, `generated_at`, `counts`, `total`,
`findings`, `redactions`, and `diagnostics` with sorted keys and two-space
indentation, making stored reports safe to diff and compare.

## Capabilities

### report

Validate the findings collection, title, optional timestamp, and redaction
flag; normalize and redact every rendered field; reject malformed findings;
sort by severity rank, confidence descending, asset, rule id, and input order;
compute counts from the ordered set; render deterministic markdown and
canonical JSON strings; and return the structured report object without any
filesystem or network side effect.

## Rules

- Validate findings before reporting; never render an unknown severity,
  non-mapping finding, blank asset, invalid confidence, or non-string evidence.
- Counts must equal the number of rendered findings per severity, and `total`
  must equal the sum of all severity counts.
- List findings in severity order regardless of caller ordering.
- Always redact credential-like values when `redact` is true, and never place
  raw secrets in `body`, `json`, sanitized `findings`, or diagnostics.
- Keep `report` pure: no file reads, file writes, network access, process
  spawning, clock access, or randomness inside the reference functions.
- Preserve caller timestamp verbatim when supplied, or return `None`; never
  generate a wall-clock timestamp automatically.
- Normalize control characters and newlines in rendered text so evidence cannot
  break markdown structure or inject heading lines.

## Workflow

```mermaid
flowchart TD
    A[Findings, title, options] --> B[Validate report arguments]
    B --> C[Normalize and validate each finding]
    C --> D[Redact credential-like values]
    D --> E[Sort by severity, confidence, asset, rule]
    E --> F[Compute severity counts]
    F --> G[Render markdown body]
    G --> H[Render canonical JSON]
    H --> I[Return report object]
```

## Python

The implementation is split into two ordered fences. The first fence defines
the severity model, redaction rules, diagnostics, text cleanup, and finding
normalization. The second fence defines markdown rendering, JSON rendering, and
the public `report` function. Both fences share one namespace when executed in
document order.

```python
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

SEVERITY_ORDER = ["critical", "high", "medium", "low", "info"]
VALID_SEVERITIES = set(SEVERITY_ORDER)
SEVERITY_RANK = {name: index for index, name in enumerate(SEVERITY_ORDER)}
MAX_FINDINGS = 5000
MAX_EVIDENCE = 20
MAX_TEXT_LENGTH = 500
REDACTED = "[REDACTED]"
SCHEMA_VERSION = "mam.security.report/v1"
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]+")
_TIMESTAMP_RE = re.compile(r"^[A-Za-z0-9T:+\-. _Z]+$")

_AUTH_HEADER = re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}")
_URL_USERINFO = re.compile(r"(?i)([a-z][a-z0-9+.-]*://)([^/\s:@]+):([^/\s@]+)@")
_PEM_BLOCK = re.compile(r"-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----")
_CREDENTIAL_ASSIGNMENT = re.compile(
    r"(?i)\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|authorization|"
    r"access[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|credential)"
    r"\b(\s*[:=]\s*)(?!\[REDACTED\]|bearer\b|basic\b)([^\s,;\"']+)"
)
_JWT = re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")
_ACCESS_KEY = re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")
_GITHUB_TOKEN = re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")
_SLACK_TOKEN = re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{8,}\b")
_OPENAI_STYLE = re.compile(r"\bsk-[A-Za-z0-9]{20,}\b")
_REDACTION_RULES: tuple[tuple[re.Pattern[str], str], ...] = (
    (_AUTH_HEADER, r"\1 " + REDACTED),
    (_URL_USERINFO, r"\1" + REDACTED + "@"),
    (_PEM_BLOCK, "[REDACTED PEM]"),
    (_CREDENTIAL_ASSIGNMENT, r"\1\2" + REDACTED),
    (_JWT, "[REDACTED JWT]"),
    (_ACCESS_KEY, "[REDACTED ACCESS KEY]"),
    (_GITHUB_TOKEN, "[REDACTED TOKEN]"),
    (_SLACK_TOKEN, "[REDACTED TOKEN]"),
    (_OPENAI_STYLE, "[REDACTED TOKEN]"),
)


class ReportValidationError(ValueError):
    """Raised when findings or report options fail validation."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured informational diagnostic emitted while building a report."""

    code: str
    message: str
    severity: str = "info"

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "message": self.message, "severity": self.severity}


def _redact_text(value: str) -> tuple[str, int]:
    """Apply every redaction rule in order and return text plus replacement count."""
    text = value
    total = 0
    for pattern, replacement in _REDACTION_RULES:
        text, count = pattern.subn(replacement, text)
        total += count
    return text, total


def _clean_text(value: str, limit: int = MAX_TEXT_LENGTH) -> str:
    """Collapse whitespace and control characters, then bound rendered length."""
    text = _CONTROL_RE.sub(" ", value)
    text = " ".join(text.split())
    if len(text) > limit:
        text = text[: max(1, limit - 3)].rstrip() + "..."
    return text


def _normalize_severity(value: Any, field_name: str) -> str:
    if not isinstance(value, str):
        raise ReportValidationError(f"{field_name} must be a string")
    severity = value.strip().lower()
    if severity not in VALID_SEVERITIES:
        raise ReportValidationError(f"{field_name} must be one of: {', '.join(SEVERITY_ORDER)}")
    return severity


def _render_field(raw: Any, field_name: str, limit: int, redact: bool) -> tuple[str, int]:
    if not isinstance(raw, str):
        raise ReportValidationError(f"{field_name} must be a string")
    redacted, count = _redact_text(raw) if redact else (raw, 0)
    return _clean_text(redacted, limit), count


def _normalize_finding(raw: Any, index: int, redact: bool) -> tuple[dict[str, Any], int]:
    """Validate one finding mapping and return a sanitized copy and redaction count."""
    field_prefix = f"findings[{index}]"
    if not isinstance(raw, Mapping):
        raise ReportValidationError(f"{field_prefix} must be a mapping")
    severity = _normalize_severity(raw.get("severity", "info"), f"{field_prefix}.severity")
    raw_asset = raw.get("asset")
    if not isinstance(raw_asset, str) or not raw_asset.strip():
        raise ReportValidationError(f"{field_prefix}.asset must be a non-empty string")
    redactions = 0
    asset, count = _render_field(raw_asset.strip(), f"{field_prefix}.asset", 253, redact)
    redactions += count
    if not asset:
        raise ReportValidationError(f"{field_prefix}.asset must not be empty after cleaning")

    raw_title = raw.get("title", f"{severity.capitalize()} finding")
    title, count = _render_field(raw_title, f"{field_prefix}.title", 160, redact)
    redactions += count
    if not title:
        title = f"{severity.capitalize()} finding"

    raw_rule = raw.get("rule_id", "UNSPECIFIED")
    if raw_rule is None:
        raw_rule = "UNSPECIFIED"
    rule_id, count = _render_field(raw_rule, f"{field_prefix}.rule_id", 80, redact)
    redactions += count
    if not rule_id:
        rule_id = "UNSPECIFIED"

    raw_kind = raw.get("kind", "unknown")
    if raw_kind is None:
        raw_kind = "unknown"
    kind, count = _render_field(raw_kind, f"{field_prefix}.kind", 32, redact)
    redactions += count
    kind = kind.lower() or "unknown"

    raw_source = raw.get("source", "unknown")
    if raw_source is None:
        raw_source = "unknown"
    source, count = _render_field(raw_source, f"{field_prefix}.source", 32, redact)
    redactions += count
    source = source.lower() or "unknown"

    raw_confidence = raw.get("confidence", 0.5)
    if isinstance(raw_confidence, bool) or not isinstance(raw_confidence, (int, float)):
        raise ReportValidationError(f"{field_prefix}.confidence must be a number from 0.0 to 1.0")
    if not 0.0 <= float(raw_confidence) <= 1.0:
        raise ReportValidationError(f"{field_prefix}.confidence must be from 0.0 to 1.0")
    confidence = round(float(raw_confidence), 2)

    raw_depth = raw.get("depth", 1)
    if isinstance(raw_depth, bool) or not isinstance(raw_depth, int) or raw_depth < 1:
        raise ReportValidationError(f"{field_prefix}.depth must be a positive integer")

    raw_evidence = raw.get("evidence", [])
    if raw_evidence is None:
        raw_evidence = []
    if not isinstance(raw_evidence, (list, tuple)):
        raise ReportValidationError(f"{field_prefix}.evidence must be a list of strings")
    evidence: list[str] = []
    seen_evidence: set[str] = set()
    for evidence_index, entry in enumerate(raw_evidence):
        if not isinstance(entry, str):
            raise ReportValidationError(f"{field_prefix}.evidence[{evidence_index}] must be a string")
        redacted, count = _redact_text(entry) if redact else (entry, 0)
        redactions += count
        cleaned = _clean_text(redacted)
        if cleaned and cleaned not in seen_evidence:
            seen_evidence.add(cleaned)
            evidence.append(cleaned)
            if len(evidence) >= MAX_EVIDENCE:
                break

    return {
        "asset": asset, "kind": kind, "rule_id": rule_id, "title": title,
        "severity": severity, "confidence": confidence, "evidence": evidence,
        "depth": raw_depth, "source": source,
    }, redactions
```

```python
def _render_markdown(
    title: str,
    generated_at: str | None,
    redactions: int,
    counts: Mapping[str, int],
    total: int,
    findings: Sequence[Mapping[str, Any]],
) -> str:
    """Render the deterministic markdown report body."""
    lines = [f"# {title}", ""]
    if generated_at is not None:
        lines += [f"Generated: {generated_at}", ""]
    if redactions:
        lines += [f"Redactions applied: {redactions}", ""]
    lines += ["## Summary", "", "| Severity | Count |", "|----------|-------|"]
    for level in SEVERITY_ORDER:
        lines.append(f"| {level.capitalize()} | {counts[level]} |")
    lines += [f"| **Total** | **{total}** |", "", "## Findings", ""]
    if not findings:
        lines += ["No findings were reported.", ""]
    for index, finding in enumerate(findings, start=1):
        lines += [
            f"### {index}. [{str(finding['severity']).upper()}] {finding['title']}", "",
            f"- **Asset:** `{str(finding['asset']).replace('`', chr(39))}`",
            f"- **Rule:** `{str(finding['rule_id']).replace('`', chr(39))}`",
            f"- **Severity:** {finding['severity']}",
            f"- **Confidence:** {finding['confidence']:.2f}",
            f"- **Kind:** {finding['kind']}",
            f"- **Depth:** {finding['depth']}",
            "- **Evidence:**",
        ]
        if finding["evidence"]:
            lines.extend(f"  - {entry}" for entry in finding["evidence"])
        else:
            lines.append("  - No evidence recorded.")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def report(
    findings: Sequence[Mapping[str, Any]],
    title: str = "Security Report",
    *,
    generated_at: str | None = None,
    redact: bool = True,
) -> dict[str, Any]:
    """Build a deterministic markdown and JSON report from ranked findings."""
    if isinstance(findings, (str, bytes, Mapping)) or not isinstance(findings, Sequence):
        raise ReportValidationError("findings must be a list or tuple of mappings")
    if len(findings) > MAX_FINDINGS:
        raise ReportValidationError(f"findings must contain at most {MAX_FINDINGS} entries")
    if not isinstance(redact, bool):
        raise ReportValidationError("redact must be a boolean")
    if not isinstance(title, str) or not title.strip():
        raise ReportValidationError("title must be a non-empty string")
    title_redacted, title_count = _redact_text(title.strip()) if redact else (title.strip(), 0)
    clean_title = _clean_text(title_redacted, 120)
    if not clean_title:
        raise ReportValidationError("title must not be empty after cleaning")
    if generated_at is not None:
        if not isinstance(generated_at, str) or not generated_at.strip():
            raise ReportValidationError("generated_at must be a non-empty string or None")
        generated_at = generated_at.strip()
        if len(generated_at) > 64 or not _TIMESTAMP_RE.match(generated_at):
            raise ReportValidationError("generated_at contains unsupported characters or exceeds 64 characters")

    redactions = title_count
    normalized: list[tuple[int, dict[str, Any]]] = []
    for index, raw in enumerate(findings):
        item, count = _normalize_finding(raw, index, redact)
        redactions += count
        normalized.append((index, item))

    normalized.sort(key=lambda pair: (
        SEVERITY_RANK[pair[1]["severity"]],
        -pair[1]["confidence"],
        pair[1]["asset"],
        pair[1]["rule_id"],
        pair[0],
    ))
    ordered = [item for _, item in normalized]
    counts = {level: 0 for level in SEVERITY_ORDER}
    for item in ordered:
        counts[item["severity"]] += 1
    total = len(ordered)
    if sum(counts.values()) != total:
        raise ReportValidationError("severity counts do not match rendered findings")

    diagnostics = [
        Diagnostic("REPORT_EMPTY", "No findings were supplied."),
        Diagnostic("REPORT_REDACTED", f"{redactions} sensitive value(s) were redacted."),
    ]
    active_diagnostics = []
    if total == 0:
        active_diagnostics.append(diagnostics[0])
    if redactions > 0:
        active_diagnostics.append(diagnostics[1])
    active_diagnostics.sort(key=lambda item: item.code)
    diagnostic_dicts = [item.to_dict() for item in active_diagnostics]

    body = _render_markdown(clean_title, generated_at, redactions, counts, total, ordered)
    document = {
        "schema": SCHEMA_VERSION,
        "title": clean_title,
        "generated_at": generated_at,
        "counts": counts,
        "total": total,
        "findings": ordered,
        "redactions": redactions,
        "diagnostics": diagnostic_dicts,
    }
    json_body = json.dumps(document, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    return {
        "schema": SCHEMA_VERSION,
        "title": clean_title,
        "generated_at": generated_at,
        "counts": counts,
        "total": total,
        "findings": ordered,
        "body": body,
        "json": json_body,
        "redactions": redactions,
        "diagnostics": diagnostic_dicts,
    }
```

## Tests

### Input

```yaml
findings:
  - asset: example.com
    severity: medium
  - asset: admin.example.com
    severity: high
```

### Expected

```yaml
counts: {critical: 0, high: 1, medium: 1, low: 0, info: 0}
total: 2
```

```python
import json as _json
from contextlib import contextmanager


@contextmanager
def _raises(expected: type[BaseException]):
    try:
        yield
    except expected:
        return
    raise AssertionError(f"expected {expected.__name__} to be raised")


def test_report_counts_and_markdown() -> None:
    result = report([
        {"asset": "example.com", "severity": "medium", "rule_id": "ASSET-EXPOSURE", "evidence": ["discovered"]},
        {"asset": "admin.example.com", "severity": "high", "title": "Sensitive admin label", "confidence": 0.75},
    ])
    assert result["counts"] == {"critical": 0, "high": 1, "medium": 1, "low": 0, "info": 0}
    assert result["total"] == 2
    assert result["generated_at"] is None
    assert result["body"].startswith("# Security Report\n")
    assert "### 1. [HIGH] Sensitive admin label" in result["body"]
    assert result["body"].index("admin.example.com") < result["body"].index("example.com")
    assert "| **Total** | **2** |" in result["body"]
    assert sum(result["counts"].values()) == result["total"] == len(result["findings"])
    parsed = _json.loads(result["json"])
    assert parsed["schema"] == SCHEMA_VERSION
    assert parsed["counts"] == result["counts"] and parsed["total"] == 2
    assert parsed["findings"] == result["findings"]


def test_report_rejects_invalid_findings() -> None:
    invalid_cases = [
        [{"asset": "example.com", "severity": "urgent"}],
        [{"asset": "", "severity": "high"}],
        [{"severity": "high"}],
        ["not-a-mapping"],
        [{"asset": "example.com", "severity": "low", "confidence": 1.5}],
        [{"asset": "example.com", "severity": "low", "confidence": True}],
        [{"asset": "example.com", "severity": "low", "evidence": "text"}],
        [{"asset": "example.com", "severity": "low", "evidence": [1]}],
        [{"asset": "example.com", "severity": "low", "depth": 0}],
        [{"asset": "example.com", "severity": "low", "rule_id": 7}],
    ]
    for case in invalid_cases:
        with _raises(ReportValidationError):
            report(case)  # type: ignore[arg-type]
    with _raises(ReportValidationError):
        report("not-a-list")  # type: ignore[arg-type]
    with _raises(ReportValidationError):
        report([], title="   ")
    with _raises(ReportValidationError):
        report([], generated_at="bad\ntime")
    with _raises(ReportValidationError):
        report([], redact="yes")  # type: ignore[arg-type]


def test_report_redacts_sensitive_values() -> None:
    finding = {
        "asset": "example.com",
        "severity": "high",
        "title": "Leaked api_key=abc123",
        "confidence": 0.8,
        "evidence": [
            "password: hunter2",
            "Authorization: Bearer abc123def456",
            "https://user:pass123@example.com/reset",
            "token: xyz789",
        ],
    }
    result = report([finding])
    rendered = result["body"] + result["json"]
    for secret in ("hunter2", "abc123def456", "pass123", "xyz789", "abc123"):
        assert secret not in rendered
    assert "[REDACTED]" in result["body"]
    assert result["redactions"] >= 5
    assert any(item["code"] == "REPORT_REDACTED" for item in result["diagnostics"])
    raw = report([finding], redact=False)
    assert "hunter2" in raw["body"] and raw["redactions"] == 0
    assert raw["diagnostics"] == []


def test_redaction_idempotence_and_timestamp_determinism() -> None:
    once, count = _redact_text("password: hunter2 token: xyz789")
    twice, _ = _redact_text(once)
    assert once == twice and count >= 2
    findings = [{"asset": "example.com", "severity": "medium"}]
    first = report(findings, generated_at="2026-01-01T00:00:00Z")
    second = report(findings, generated_at="2026-01-01T00:00:00Z")
    assert first == second
    assert first["generated_at"] == "2026-01-01T00:00:00Z"
    assert "Generated: 2026-01-01T00:00:00Z" in first["body"]


def test_report_empty_and_missing_optional_fields() -> None:
    empty = report([])
    assert empty["total"] == 0
    assert all(empty["counts"][level] == 0 for level in SEVERITY_ORDER)
    assert "No findings were reported." in empty["body"]
    assert any(item["code"] == "REPORT_EMPTY" for item in empty["diagnostics"])
    minimal = report([{"asset": "example.com"}])
    finding = minimal["findings"][0]
    assert finding["severity"] == "info"
    assert finding["rule_id"] == "UNSPECIFIED"
    assert finding["confidence"] == 0.5
    assert finding["evidence"] == []
    assert "- No evidence recorded." in minimal["body"]


def test_report_ordering_and_sanitization() -> None:
    findings = [
        {"asset": "b.example.com", "severity": "low", "confidence": 0.5},
        {"asset": "a.example.com", "severity": "low", "confidence": 0.9},
        {"asset": "c.example.com", "severity": "critical", "confidence": 0.4},
        {
            "asset": "a.example.com", "severity": "high", "confidence": 0.5,
            "rule_id": "Z-RULE", "evidence": ["line1\nline2", " line1\nline2 "],
        },
    ]
    result = report(findings)
    order = [(item["severity"], item["asset"], item["confidence"]) for item in result["findings"]]
    assert order == [
        ("critical", "c.example.com", 0.4),
        ("high", "a.example.com", 0.5),
        ("low", "a.example.com", 0.9),
        ("low", "b.example.com", 0.5),
    ]
    assert result["findings"][1]["evidence"] == ["line1 line2"]
    assert "line1\nline2" not in result["body"]
```

## Examples

### Example 1: Ordered report with redaction

```python
result = report([
    {"asset": "example.com", "severity": "medium", "rule_id": "ASSET-EXPOSURE"},
    {"asset": "admin.example.com", "severity": "high", "title": "Sensitive admin label", "confidence": 0.75},
])
print([(item["asset"], item["severity"]) for item in result["findings"]])
print(result["counts"])
print(result["body"].splitlines()[0])
```

```text
[('admin.example.com', 'high'), ('example.com', 'medium')]
{'critical': 0, 'high': 1, 'medium': 1, 'low': 0, 'info': 0}
# Security Report
```

### Example 2: Credential redaction

```python
result = report([{
    "asset": "example.com",
    "severity": "high",
    "title": "Leaked token",
    "evidence": ["api_key=abc123", "Authorization: Bearer abc123def456"],
}])
print(result["findings"][0]["evidence"])
print(result["redactions"])
```

```text
['api_key=[REDACTED]', 'Authorization: Bearer [REDACTED]']
2
```

### Example 3: Canonical JSON output

```python
result = report([{"asset": "example.com", "severity": "low"}], generated_at="2026-01-01T00:00:00Z")
document = json.loads(result["json"])
print(document["schema"], document["total"], document["counts"]["low"])
print(result["body"].splitlines()[2])
```

```text
mam.security.report/v1 1 1
Generated: 2026-01-01T00:00:00Z
```

## Conformance

- [ ] `report` rejects non-list findings, non-mapping entries, blank assets, and unknown severities.
- [ ] Confidence must be numeric and in `[0.0, 1.0]`; booleans and out-of-range values raise.
- [ ] Evidence must be a list or tuple of strings; entries are cleaned, redacted, deduplicated, and capped at 20.
- [ ] Depth must be a positive integer; kind and source default safely when missing.
- [ ] Findings sort by severity rank, confidence descending, asset, rule id, and original order.
- [ ] Counts include all five severity keys, match rendered findings exactly, and total equals their sum.
- [ ] Markdown body lists findings in severity order with numbered headings, evidence, and summary table.
- [ ] JSON rendering uses sorted keys, two-space indentation, trailing newline, and matches returned fields.
- [ ] Credential assignments, authorization headers, URL userinfo, key blocks, JWTs, and token prefixes are redacted by default.
- [ ] Redaction is idempotent, does not leak raw values into body/json/findings, and can be disabled with `redact=False`.
- [ ] Control characters and newlines are collapsed in rendered text fields and evidence entries.
- [ ] `generated_at` defaults to `None`; repeated calls return equal dictionaries and never read the clock.
- [ ] Empty findings produce zero counts, the `REPORT_EMPTY` diagnostic, and a clear markdown message.
- [ ] Pure functions perform no filesystem writes, reads, network calls, or process spawning.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| findings not a list or tuple | `ReportValidationError` | pass a list or tuple of finding mappings |
| findings exceeds 5000 entries | `ReportValidationError` | split reporting into batches |
| finding is not a mapping | `ReportValidationError` | pass dictionaries from Analyzer |
| missing or blank asset | `ReportValidationError` | supply a non-empty asset string |
| unknown or non-string severity | `ReportValidationError` | use `critical`, `high`, `medium`, `low`, or `info` |
| confidence boolean or out of range | `ReportValidationError` | pass a number from `0.0` to `1.0` |
| non-positive or non-integer depth | `ReportValidationError` | pass an integer depth of at least 1 |
| evidence not a list of strings | `ReportValidationError` | pass a list or tuple of string evidence entries |
| blank or non-string title | `ReportValidationError` | pass a non-empty title string |
| timestamp with control characters or long value | `ReportValidationError` | pass an ISO-like string up to 64 safe characters |
| non-boolean redact option | `ReportValidationError` | pass `True` or `False` |
| sensitive values in fields | `REPORT_REDACTED` diagnostic, redacted output | review evidence before distributing reports |
| no findings supplied | `REPORT_EMPTY` diagnostic | provide findings or accept an empty report |

## Quick Reference

- Entry point: `report(findings, title="Security Report", *, generated_at=None, redact=True)`; error type: `ReportValidationError`.
- Helpers: `_redact_text`, `_clean_text`, `_normalize_severity`, `_render_field`, `_normalize_finding`, `_render_markdown`; model: `Diagnostic`.
- Severity order: `critical`, `high`, `medium`, `low`, `info`; defaults: severity `info`, confidence `0.5`, depth `1`, rule `UNSPECIFIED`.
- Limits: 5000 findings, 20 evidence entries, 500 characters per evidence entry, 160 title, 120 report title, 64 timestamp.
- Redaction: enabled by default; disable explicitly with `redact=False`; replacements use `[REDACTED]` markers.
- Output keys: `schema`, `title`, `generated_at`, `counts`, `total`, `findings`, `body`, `json`, `redactions`, `diagnostics`.
- Diagnostics: `REPORT_EMPTY` when no findings are rendered; `REPORT_REDACTED` when substitutions occur.

## Related Modules

- `analyzer` produces ranked findings with evidence and confidence consumed by this module.
- `recon` supplies the normalized assets that flow through analysis into reports.
- `system` composes `recon`, `analyzer`, and `reporter` into the security pipeline.

## References

- MAM specification and validation rules in `spec/SPEC.md`
- Full MAM design notes in `plan-doc/full-mam.md`
- Security system overview in `modules/examples/security-system/README.md`
- Python standard library modules: `dataclasses`, `json`, `re`, `typing`
