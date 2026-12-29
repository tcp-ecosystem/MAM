---
# MAM Metadata
id: bug-hunter
name: BugHunter System
version: 2.0.0
type: system

author: LifeJiggy

description: >
  Offline multi-stage bug hunting system that plans scoped assessments,
  normalizes supplied observations, analyzes deterministic signal rules,
  and produces prioritized vulnerability reports with remediation guidance.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - bug-bounty
  - multi-agent

dependencies: []

capabilities:
  - plan
  - recon
  - analyze
  - report

permissions:
  filesystem:
    - read
  python:
    - sandbox
---

# BugHunter System

## Purpose

Coordinate a safe, deterministic vulnerability assessment workflow from
planning through reporting without performing any network, filesystem, or
subprocess activity. The system accepts caller supplied observations (assets,
technologies, and normalized signal tags) and applies transparent correlation
rules to produce reproducible findings.

The four stages mirror a multi-agent pipeline: `plan` establishes scope and
rules, `recon` validates and filters observations to authorized hosts,
`analyze` maps signal tags to severity-ranked findings, and `report` renders
deterministic prioritized output. Unauthorized targets are refused before any
processing begins.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| target | string | Yes | Authorized hostname for the assessment, e.g. `example.com` |
| authorized | boolean | No | Explicit authorization flag; defaults to `true` |
| scope | list | No | Allowed hostnames or parent domains; defaults to the target host |
| observations | list | No | Caller supplied observation mappings with endpoint, tags, technology |
| findings | list | No | Analyzer output passed to `report` for aggregation |
| generated_at | string | No | Optional caller supplied report timestamp label |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `completed`, `refused`, or `invalid` |
| stages | list | Executed stage names in order |
| assets | list | In-scope normalized observations from `recon` |
| excluded | list | Observations skipped because their host was out of scope |
| findings | list | Severity-ranked findings with rule, evidence, remediation |
| summary | dict | Counts of findings by severity and total |
| markdown | string | Deterministic Markdown report rendered by `report` |
| diagnostics | list | Structured validation errors with code, message, and index |

## Capabilities

### plan

Validate the target and scope, enforce authorization, and return the ordered
stage list, active signal rules, and observation limits for the run.

### recon

Validate caller supplied observations, normalize endpoints and tags, and drop
assets whose host is outside the authorized scope. No active probing occurs.

### analyze

Correlate normalized asset tags with deterministic signal rules and return
deduplicated findings ordered by severity, endpoint, and rule identifier.

### report

Aggregate findings into severity counts, produce remediation ordering, and
render a deterministic Markdown report without timestamps or environment data.

## Rules

- Only authorized targets within the declared scope may be processed.
- The module MUST remain offline: no sockets, HTTP clients, subprocesses, or filesystem writes.
- Observations are treated as untrusted input and validated field by field.
- Scope matching uses exact host equality or dotted subdomain suffix matching only.
- Signal rules map explicit tags to fixed severities and confidences; unknown tags are ignored.
- Findings are deduplicated by endpoint and rule identifier and sorted deterministically.
- Reports MUST NOT include fabricated evidence, exploit payloads, or raw secret material.
- Refused or invalid runs return structured status and diagnostics without raising.
- Dependencies are empty; the system is pure standard-library Python 3.12+.

## Workflow

```mermaid
flowchart TD
    A[Target, authorization, scope, observations] --> B[plan: validate target and scope]
    B --> C{Authorized and valid}
    C -->|no| D[Return refused or invalid status]
    C -->|yes| E[recon: normalize observations]
    E --> F{Observation valid}
    F -->|no| G[Return invalid with diagnostics]
    F -->|yes| H[Filter to authorized scope]
    H --> I[analyze: match signal tags to rules]
    I --> J[Deduplicate and sort by severity]
    J --> K[report: counts and Markdown]
    K --> L[Return completed result with findings]
```

## Python

### Models, Scope, and Rules

```python
"""Deterministic offline bug-hunting scenario pipeline (stdlib only)."""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
import re
from typing import Any

STAGES: tuple[str, ...] = ("planner", "recon", "analyzer", "reporter")
MAX_OBSERVATIONS = 1000
MAX_TAGS = 20
MAX_ENDPOINT_LENGTH = 512
MAX_TARGET_LENGTH = 253
SEVERITY_ORDER: dict[str, int] = {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "info": 4,
}
HOST_PATTERN = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
    r"(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$"
)


@dataclass(frozen=True)
class SignalRule:
    """Deterministic mapping from an observation tag to a finding."""

    tag: str
    title: str
    severity: str
    confidence: float
    remediation: str


SIGNAL_RULES: tuple[SignalRule, ...] = (
    SignalRule(
        "missing-auth",
        "Endpoint lacks authentication",
        "critical",
        0.92,
        "Require authenticated sessions and deny anonymous access by default.",
    ),
    SignalRule(
        "exposed-admin",
        "Administrative interface is externally reachable",
        "high",
        0.88,
        "Restrict administrative paths to a private network or VPN allowlist.",
    ),
    SignalRule(
        "open-directory",
        "Directory listing is exposed",
        "high",
        0.8,
        "Disable directory indexes and serve only explicit allowlisted files.",
    ),
    SignalRule(
        "debug-mode",
        "Debug mode is enabled",
        "medium",
        0.85,
        "Disable debug mode in deployed environments and rotate diagnostic secrets.",
    ),
    SignalRule(
        "outdated-version",
        "Component version is outdated",
        "medium",
        0.7,
        "Upgrade to a supported release and track version advisories.",
    ),
    SignalRule(
        "cors-wildcard",
        "Permissive CORS policy",
        "medium",
        0.75,
        "Replace wildcard origins with an explicit trusted-origin allowlist.",
    ),
    SignalRule(
        "insecure-cookie",
        "Cookie missing secure attributes",
        "medium",
        0.78,
        "Set Secure, HttpOnly, and SameSite attributes on session cookies.",
    ),
    SignalRule(
        "verbose-error",
        "Verbose error output leaked",
        "low",
        0.8,
        "Return generic error pages and log stack traces internally only.",
    ),
)
RULE_BY_TAG: dict[str, SignalRule] = {rule.tag: rule for rule in SIGNAL_RULES}


def _diagnostic(code: str, message: str, index: int | None = None) -> dict[str, Any]:
    """Build a structured diagnostic object."""
    return {"code": code, "message": message, "index": index}


def _normalize_target(target: Any) -> tuple[str | None, list[dict[str, Any]]]:
    """Validate and lowercase a hostname target."""
    if not isinstance(target, str):
        return None, [_diagnostic("INVALID_TARGET", "target must be a string")]
    cleaned = target.strip().lower().rstrip(".")
    if not cleaned or len(cleaned) > MAX_TARGET_LENGTH:
        return None, [_diagnostic("INVALID_TARGET", "target must be 1-253 characters")]
    if "://" in cleaned or "/" in cleaned or any(char.isspace() for char in cleaned):
        return None, [
            _diagnostic("INVALID_TARGET", "target must be a bare hostname without scheme or path")
        ]
    if not HOST_PATTERN.fullmatch(cleaned):
        return None, [_diagnostic("INVALID_TARGET", "target is not a valid hostname")]
    return cleaned, []


def _normalize_scope(
    target: str,
    scope: Sequence[Any] | None,
) -> tuple[list[str] | None, list[dict[str, Any]]]:
    """Validate the authorized scope, defaulting to the exact target host."""
    if scope is None:
        return [target], []
    if isinstance(scope, (str, bytes)) or not isinstance(scope, Sequence):
        return None, [_diagnostic("INVALID_SCOPE", "scope must be a list of hostnames")]
    if not scope:
        return None, [_diagnostic("INVALID_SCOPE", "scope must not be empty when provided")]
    normalized: list[str] = []
    diagnostics: list[dict[str, Any]] = []
    for index, entry in enumerate(scope):
        host, errors = _normalize_target(entry)
        if host is None:
            diagnostics.append(
                _diagnostic("INVALID_SCOPE_ENTRY", errors[0]["message"], index)
            )
        elif host not in normalized:
            normalized.append(host)
    if diagnostics:
        return None, diagnostics
    return normalized, []


def _host_in_scope(host: str, scope: Sequence[str]) -> bool:
    """Return True for exact host or dotted subdomain scope matches."""
    for entry in scope:
        if host == entry or host.endswith("." + entry):
            return True
    return False


def _extract_host(endpoint: str, default_host: str) -> str | None:
    """Extract a hostname from an absolute or relative endpoint."""
    text = endpoint.strip()
    if "://" in text:
        remainder = text.split("://", 1)[1]
        authority = remainder.split("/", 1)[0]
        host = authority.split("@")[-1].split(":", 1)[0].lower().rstrip(".")
        return host or None
    if text.startswith("/"):
        return default_host
    candidate = text.split("/", 1)[0].split(":", 1)[0].lower().rstrip(".")
    if not candidate:
        return None
    return candidate
```

### Stage Implementations

```python
def plan(
    target: Any,
    authorized: Any = True,
    scope: Sequence[Any] | None = None,
) -> dict[str, Any]:
    """Validate scope and authorization and describe the assessment plan."""
    normalized, target_errors = _normalize_target(target)
    if normalized is None:
        return {
            "ok": False,
            "status": "invalid",
            "target": None,
            "scope": [],
            "stages": [],
            "signal_rules": [],
            "diagnostics": target_errors,
            "reason": target_errors[0]["message"],
        }
    scope_hosts, scope_errors = _normalize_scope(normalized, scope)
    if scope_hosts is None:
        return {
            "ok": False,
            "status": "invalid",
            "target": normalized,
            "scope": [],
            "stages": [],
            "signal_rules": [],
            "diagnostics": scope_errors,
            "reason": scope_errors[0]["message"],
        }
    if not isinstance(authorized, bool):
        return {
            "ok": False,
            "status": "invalid",
            "target": normalized,
            "scope": scope_hosts,
            "stages": [],
            "signal_rules": [],
            "diagnostics": [_diagnostic("INVALID_AUTHORIZATION", "authorized must be a boolean")],
            "reason": "authorized must be a boolean",
        }
    if not authorized:
        return {
            "ok": False,
            "status": "refused",
            "target": normalized,
            "scope": scope_hosts,
            "stages": [],
            "signal_rules": [],
            "diagnostics": [_diagnostic("NOT_AUTHORIZED", "target is not authorized")],
            "reason": "target is not authorized",
        }
    return {
        "ok": True,
        "status": "planned",
        "target": normalized,
        "authorized": True,
        "scope": scope_hosts,
        "stages": list(STAGES),
        "signal_rules": [rule.tag for rule in SIGNAL_RULES],
        "max_observations": MAX_OBSERVATIONS,
        "diagnostics": [],
    }


def _normalize_observation(
    raw: Any,
    index: int,
    target: str,
) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
    """Validate and normalize a single observation mapping."""
    if not isinstance(raw, Mapping):
        return None, [_diagnostic("INVALID_OBSERVATION", "observation must be a mapping", index)]
    endpoint = raw.get("endpoint")
    if not isinstance(endpoint, str) or not endpoint.strip():
        return None, [_diagnostic("INVALID_ENDPOINT", "endpoint must be a non-empty string", index)]
    endpoint = endpoint.strip()
    if len(endpoint) > MAX_ENDPOINT_LENGTH:
        return None, [_diagnostic("INVALID_ENDPOINT", "endpoint exceeds maximum length", index)]
    declared_host = raw.get("host")
    if declared_host is not None:
        host, errors = _normalize_target(declared_host)
        if host is None:
            return None, [_diagnostic("INVALID_HOST", errors[0]["message"], index)]
    else:
        host = _extract_host(endpoint, target)
        if host is None:
            return None, [_diagnostic("INVALID_HOST", "endpoint host could not be determined", index)]
        normalized_host, errors = _normalize_target(host)
        if normalized_host is None:
            return None, [_diagnostic("INVALID_HOST", errors[0]["message"], index)]
        host = normalized_host
    raw_tags = raw.get("tags", [])
    if isinstance(raw_tags, (str, bytes)) or not isinstance(raw_tags, Sequence):
        return None, [_diagnostic("INVALID_TAGS", "tags must be a list of strings", index)]
    if len(raw_tags) > MAX_TAGS:
        return None, [_diagnostic("INVALID_TAGS", "too many tags supplied", index)]
    tags: list[str] = []
    for tag in raw_tags:
        if not isinstance(tag, str) or not tag.strip():
            return None, [_diagnostic("INVALID_TAGS", "tags must be non-empty strings", index)]
        normalized_tag = tag.strip().lower()
        if normalized_tag not in tags:
            tags.append(normalized_tag)
    technology = raw.get("technology", "")
    if technology is not None and not isinstance(technology, str):
        return None, [
            _diagnostic("INVALID_TECHNOLOGY", "technology must be a string or null", index)
        ]
    return {
        "endpoint": endpoint,
        "host": host,
        "tags": sorted(tags),
        "technology": (technology or "").strip()[:120],
        "observation_index": index,
    }, []


def recon(
    target: Any,
    observations: Any = None,
    scope: Sequence[Any] | None = None,
    authorized: Any = True,
) -> dict[str, Any]:
    """Validate observations and filter them to the authorized scope."""
    planned = plan(target, authorized=authorized, scope=scope)
    if not planned["ok"]:
        return {
            "ok": False,
            "status": planned["status"],
            "target": planned["target"],
            "assets": [],
            "excluded": [],
            "diagnostics": planned["diagnostics"],
            "reason": planned["reason"],
        }
    resolved_target = planned["target"]
    scope_hosts = planned["scope"]
    if observations is None:
        observations = []
    if isinstance(observations, (str, bytes)) or not isinstance(observations, Sequence):
        return {
            "ok": False,
            "status": "invalid",
            "target": resolved_target,
            "assets": [],
            "excluded": [],
            "diagnostics": [_diagnostic("INVALID_OBSERVATIONS", "observations must be a list")],
            "reason": "observations must be a list",
        }
    if len(observations) > MAX_OBSERVATIONS:
        return {
            "ok": False,
            "status": "invalid",
            "target": resolved_target,
            "assets": [],
            "excluded": [],
            "diagnostics": [
                _diagnostic(
                    "TOO_MANY_OBSERVATIONS",
                    f"at most {MAX_OBSERVATIONS} observations are accepted",
                )
            ],
            "reason": "observation limit exceeded",
        }
    assets: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    diagnostics: list[dict[str, Any]] = []
    for index, raw in enumerate(observations):
        normalized, errors = _normalize_observation(raw, index, resolved_target)
        if errors:
            diagnostics.extend(errors)
            continue
        if not _host_in_scope(normalized["host"], scope_hosts):
            excluded.append(
                {"endpoint": normalized["endpoint"], "host": normalized["host"], "index": index}
            )
            continue
        assets.append(normalized)
    if diagnostics:
        return {
            "ok": False,
            "status": "invalid",
            "target": resolved_target,
            "assets": [],
            "excluded": excluded,
            "diagnostics": diagnostics,
            "reason": diagnostics[0]["message"],
        }
    return {
        "ok": True,
        "status": "recon_complete",
        "target": resolved_target,
        "assets": sorted(assets, key=lambda item: (item["endpoint"], item["observation_index"])),
        "excluded": excluded,
        "diagnostics": [],
    }


def analyze(assets: Any) -> dict[str, Any]:
    """Convert normalized asset tags into deduplicated severity-ranked findings."""
    if isinstance(assets, (str, bytes)) or not isinstance(assets, Sequence):
        return {
            "ok": False,
            "status": "invalid",
            "findings": [],
            "stats": {"assets": 0, "findings": 0, "by_severity": {}},
            "diagnostics": [_diagnostic("INVALID_ASSETS", "assets must be a list")],
        }
    diagnostics: list[dict[str, Any]] = []
    raw_findings: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for index, asset in enumerate(assets):
        if not isinstance(asset, Mapping):
            diagnostics.append(_diagnostic("INVALID_ASSET", "asset must be a mapping", index))
            continue
        endpoint = asset.get("endpoint")
        if not isinstance(endpoint, str) or not endpoint.strip():
            diagnostics.append(_diagnostic("INVALID_ASSET", "asset endpoint is required", index))
            continue
        raw_tags = asset.get("tags", [])
        if isinstance(raw_tags, (str, bytes)) or not isinstance(raw_tags, Sequence):
            diagnostics.append(_diagnostic("INVALID_ASSET", "asset tags must be a list", index))
            continue
        for raw_tag in raw_tags:
            if not isinstance(raw_tag, str):
                diagnostics.append(_diagnostic("INVALID_ASSET", "asset tag must be a string", index))
                continue
            tag = raw_tag.strip().lower()
            rule = RULE_BY_TAG.get(tag)
            if rule is None:
                continue
            key = (endpoint.strip(), rule.tag)
            if key in seen:
                continue
            seen.add(key)
            raw_findings.append(
                {
                    "rule": rule.tag,
                    "title": rule.title,
                    "severity": rule.severity,
                    "confidence": rule.confidence,
                    "endpoint": endpoint.strip(),
                    "evidence": f"Observation tag '{rule.tag}' matched at {endpoint.strip()}",
                    "remediation": rule.remediation,
                }
            )
    if diagnostics:
        return {
            "ok": False,
            "status": "invalid",
            "findings": [],
            "stats": {"assets": len(assets), "findings": 0, "by_severity": {}},
            "diagnostics": diagnostics,
        }
    raw_findings.sort(
        key=lambda item: (
            SEVERITY_ORDER[item["severity"]],
            item["endpoint"],
            item["rule"],
        )
    )
    findings: list[dict[str, Any]] = []
    counts = {severity: 0 for severity in SEVERITY_ORDER}
    for number, finding in enumerate(raw_findings, start=1):
        record = {"id": f"F-{number:03d}", **finding}
        findings.append(record)
        counts[record["severity"]] += 1
    return {
        "ok": True,
        "status": "analyzed",
        "findings": findings,
        "stats": {
            "assets": len(assets),
            "findings": len(findings),
            "by_severity": {key: value for key, value in counts.items() if value},
        },
        "diagnostics": [],
    }


def report(
    target: Any,
    findings: Any,
    generated_at: str | None = None,
) -> dict[str, Any]:
    """Aggregate findings into counts and a deterministic Markdown report."""
    normalized, target_errors = _normalize_target(target)
    if normalized is None:
        return {
            "ok": False,
            "status": "invalid",
            "target": None,
            "summary": {"total": 0, "by_severity": {}},
            "findings": [],
            "markdown": "",
            "diagnostics": target_errors,
        }
    if isinstance(findings, (str, bytes)) or not isinstance(findings, Sequence):
        return {
            "ok": False,
            "status": "invalid",
            "target": normalized,
            "summary": {"total": 0, "by_severity": {}},
            "findings": [],
            "markdown": "",
            "diagnostics": [_diagnostic("INVALID_FINDINGS", "findings must be a list")],
        }
    diagnostics: list[dict[str, Any]] = []
    clean: list[dict[str, Any]] = []
    for index, finding in enumerate(findings):
        if not isinstance(finding, Mapping):
            diagnostics.append(_diagnostic("INVALID_FINDING", "finding must be a mapping", index))
            continue
        severity = finding.get("severity")
        if severity not in SEVERITY_ORDER:
            diagnostics.append(_diagnostic("INVALID_SEVERITY", "unknown finding severity", index))
            continue
        title = finding.get("title")
        endpoint = finding.get("endpoint")
        if not isinstance(title, str) or not title.strip():
            diagnostics.append(_diagnostic("INVALID_FINDING", "finding title is required", index))
            continue
        if not isinstance(endpoint, str) or not endpoint.strip():
            diagnostics.append(_diagnostic("INVALID_FINDING", "finding endpoint is required", index))
            continue
        clean.append(dict(finding))
    if diagnostics:
        return {
            "ok": False,
            "status": "invalid",
            "target": normalized,
            "summary": {"total": 0, "by_severity": {}},
            "findings": [],
            "markdown": "",
            "diagnostics": diagnostics,
        }
    clean.sort(
        key=lambda item: (
            SEVERITY_ORDER[item["severity"]],
            str(item.get("endpoint", "")),
            str(item.get("rule", item.get("title", ""))),
        )
    )
    counts = {severity: 0 for severity in SEVERITY_ORDER}
    for finding in clean:
        counts[finding["severity"]] += 1
    by_severity = {key: value for key, value in counts.items() if value}
    lines = [f"# Security Assessment Report: {normalized}", ""]
    if generated_at:
        lines.append(f"Generated: {generated_at}")
        lines.append("")
    lines.append("## Summary")
    lines.append("")
    lines.append(f"- Total findings: {len(clean)}")
    for severity in SEVERITY_ORDER:
        if counts[severity]:
            lines.append(f"- {severity.title()}: {counts[severity]}")
    lines.append("")
    lines.append("## Findings")
    if not clean:
        lines.append("")
        lines.append("No findings were confirmed from the supplied observations.")
    for index, finding in enumerate(clean, start=1):
        lines.append("")
        lines.append(
            f"### {index}. [{finding['severity'].upper()}] {finding.get('title', 'Finding')}"
        )
        lines.append("")
        lines.append(f"- Rule: `{finding.get('rule', 'unspecified')}`")
        lines.append(f"- Endpoint: `{finding['endpoint']}`")
        lines.append(f"- Confidence: {finding.get('confidence', 'n/a')}")
        lines.append(f"- Evidence: {finding.get('evidence', 'not provided')}")
        lines.append(f"- Remediation: {finding.get('remediation', 'review manually')}")
    return {
        "ok": True,
        "status": "reported",
        "target": normalized,
        "summary": {"total": len(clean), "by_severity": by_severity},
        "findings": clean,
        "markdown": "\n".join(lines) + "\n",
        "diagnostics": [],
    }


def run_bughunter(
    target: Any,
    observations: Any = None,
    authorized: Any = True,
    scope: Sequence[Any] | None = None,
) -> dict[str, Any]:
    """Run planner, recon, analyzer, and reporter in order for one target."""
    planned = plan(target, authorized=authorized, scope=scope)
    if not planned["ok"]:
        return {
            "target": planned["target"],
            "status": planned["status"],
            "stages": [],
            "findings": [],
            "summary": {"total": 0, "by_severity": {}},
            "markdown": "",
            "diagnostics": planned["diagnostics"],
            "reason": planned.get("reason"),
        }
    recon_result = recon(
        planned["target"],
        observations=observations,
        scope=planned["scope"],
        authorized=authorized,
    )
    if not recon_result["ok"]:
        return {
            "target": planned["target"],
            "status": recon_result["status"],
            "stages": ["planner", "recon"],
            "findings": [],
            "summary": {"total": 0, "by_severity": {}},
            "markdown": "",
            "diagnostics": recon_result["diagnostics"],
            "reason": recon_result.get("reason"),
        }
    analyzed = analyze(recon_result["assets"])
    if not analyzed["ok"]:
        return {
            "target": planned["target"],
            "status": "invalid",
            "stages": ["planner", "recon", "analyzer"],
            "findings": [],
            "summary": {"total": 0, "by_severity": {}},
            "markdown": "",
            "diagnostics": analyzed["diagnostics"],
            "reason": "analysis input invalid",
        }
    reported = report(planned["target"], analyzed["findings"])
    return {
        "target": planned["target"],
        "status": "completed",
        "stages": list(STAGES),
        "findings": reported["findings"],
        "summary": reported["summary"],
        "markdown": reported["markdown"],
        "excluded": recon_result["excluded"],
        "diagnostics": [],
    }
```

## Tests

### Input

```yaml
target: example.com
observations:
  - endpoint: https://app.example.com/login
    tags: [debug-mode]
```

### Expected

```yaml
status: completed
stages: [planner, recon, analyzer, reporter]
findings: at_least_one
```

```python
SAMPLE_OBSERVATIONS = [
    {
        "endpoint": "https://app.example.com/admin",
        "tags": ["exposed-admin", "missing-auth"],
        "technology": "nginx",
    },
    {
        "endpoint": "/debug",
        "tags": ["debug-mode", "unknown-tag"],
    },
    {
        "endpoint": "https://evil.test/login",
        "tags": ["missing-auth"],
    },
]


def test_plan_creates_stage_order_and_rules() -> None:
    result = plan("Example.COM")
    assert result["ok"] is True
    assert result["target"] == "example.com"
    assert result["scope"] == ["example.com"]
    assert result["stages"] == ["planner", "recon", "analyzer", "reporter"]
    assert "missing-auth" in result["signal_rules"]
    assert result["diagnostics"] == []


def test_plan_refuses_unauthorized_target() -> None:
    result = plan("example.com", authorized=False)
    assert result["ok"] is False
    assert result["status"] == "refused"
    assert result["diagnostics"][0]["code"] == "NOT_AUTHORIZED"
    run = run_bughunter("example.com", authorized=False)
    assert run["status"] == "refused"
    assert run["stages"] == []
    assert run["findings"] == []


def test_plan_rejects_invalid_targets_and_scopes() -> None:
    for bad in ("", "https://example.com", "bad host", "a" * 254, None, 42):
        result = plan(bad)
        assert result["ok"] is False
        assert result["status"] == "invalid"
        assert result["diagnostics"][0]["code"] == "INVALID_TARGET"
    bad_scope = plan("example.com", scope=["good.example.com", "bad host"])
    assert bad_scope["ok"] is False
    assert bad_scope["diagnostics"][0]["code"] == "INVALID_SCOPE_ENTRY"
    assert plan("example.com", scope="example.com")["diagnostics"][0]["code"] == "INVALID_SCOPE"
    assert plan("example.com", authorized="yes")["diagnostics"][0]["code"] == "INVALID_AUTHORIZATION"


def test_recon_filters_scope_and_normalizes_observations() -> None:
    result = recon("example.com", SAMPLE_OBSERVATIONS, scope=["example.com"])
    assert result["ok"] is True
    assert len(result["assets"]) == 2
    assert [asset["endpoint"] for asset in result["assets"]] == [
        "/debug",
        "https://app.example.com/admin",
    ]
    assert result["assets"][1]["tags"] == ["exposed-admin", "missing-auth"]
    assert result["excluded"] == [
        {"endpoint": "https://evil.test/login", "host": "evil.test", "index": 2}
    ]
    assert len(result["diagnostics"]) == 0
    assert recon("example.com", None)["assets"] == []


def test_scope_matching_requires_dot_boundary() -> None:
    observations = [
        {"endpoint": "https://sub.example.com/", "tags": []},
        {"endpoint": "https://notexample.com/", "tags": []},
        {"endpoint": "https://example.com/", "tags": []},
    ]
    result = recon("example.com", observations, scope=["example.com"])
    assert [asset["host"] for asset in result["assets"]] == ["example.com", "sub.example.com"]
    assert len(result["excluded"]) == 1


def test_recon_reports_invalid_observations() -> None:
    bad = recon("example.com", [{"endpoint": "", "tags": []}])
    assert bad["ok"] is False
    assert bad["diagnostics"][0]["code"] == "INVALID_ENDPOINT"
    bad_tags = recon("example.com", [{"endpoint": "/x", "tags": "debug-mode"}])
    assert bad_tags["diagnostics"][0]["code"] == "INVALID_TAGS"
    too_many = recon("example.com", [{"endpoint": "/x", "tags": []}] * (MAX_OBSERVATIONS + 1))
    assert too_many["diagnostics"][0]["code"] == "TOO_MANY_OBSERVATIONS"


def test_analyze_detects_rules_deduplicates_and_sorts() -> None:
    recon_result = recon("example.com", SAMPLE_OBSERVATIONS)
    analyzed = analyze(recon_result["assets"])
    assert analyzed["ok"] is True
    findings = analyzed["findings"]
    assert [item["id"] for item in findings] == ["F-001", "F-002", "F-003"]
    assert [item["severity"] for item in findings] == ["critical", "high", "medium"]
    assert findings[0]["rule"] == "missing-auth"
    assert findings[0]["endpoint"] == "https://app.example.com/admin"
    assert findings[1]["rule"] == "exposed-admin"
    assert findings[2]["rule"] == "debug-mode"
    assert "unknown-tag" not in {item["rule"] for item in findings}
    assert analyzed["stats"]["by_severity"] == {"critical": 1, "high": 1, "medium": 1}
    duplicate = analyze(
        [{"endpoint": "/login", "tags": ["debug-mode", "debug-mode"]}, {"endpoint": "/login", "tags": ["debug-mode"]}]
    )
    assert len(duplicate["findings"]) == 1


def test_report_renders_deterministic_markdown() -> None:
    findings = analyze(recon("example.com", SAMPLE_OBSERVATIONS)["assets"])["findings"]
    first = report("example.com", findings)
    second = report("example.com", list(reversed(findings)))
    assert first["ok"] is True
    assert first["summary"] == {
        "total": 3,
        "by_severity": {"critical": 1, "high": 1, "medium": 1},
    }
    assert first["markdown"] == second["markdown"]
    assert "# Security Assessment Report: example.com" in first["markdown"]
    empty = report("example.com", [])
    assert empty["summary"]["total"] == 0
    assert "No findings were confirmed" in empty["markdown"]
    stamped = report("example.com", findings, generated_at="2026-01-01T00:00:00Z")
    assert "Generated: 2026-01-01T00:00:00Z" in stamped["markdown"]


def test_report_rejects_malformed_findings() -> None:
    bad_severity = report("example.com", [{"title": "x", "severity": "urgent", "endpoint": "/"}])
    assert bad_severity["ok"] is False
    assert bad_severity["diagnostics"][0]["code"] == "INVALID_SEVERITY"
    assert report("bad host", [])["diagnostics"][0]["code"] == "INVALID_TARGET"
    assert report("example.com", "nope")["diagnostics"][0]["code"] == "INVALID_FINDINGS"


def test_run_bughunter_end_to_end() -> None:
    result = run_bughunter("example.com", SAMPLE_OBSERVATIONS)
    assert result["status"] == "completed"
    assert result["stages"] == ["planner", "recon", "analyzer", "reporter"]
    assert result["summary"] == {"total": 3, "by_severity": {"critical": 1, "high": 1, "medium": 1}}
    assert len(result["excluded"]) == 1
    assert "Remediation:" in result["markdown"]
    empty = run_bughunter("example.com")
    assert empty["status"] == "completed"
    assert empty["summary"]["total"] == 0


def test_invalid_observations_halt_after_recon() -> None:
    result = run_bughunter("example.com", observations=[{"tags": ["debug-mode"]}])
    assert result["status"] == "invalid"
    assert result["stages"] == ["planner", "recon"]
    assert result["diagnostics"][0]["code"] == "INVALID_ENDPOINT"
    assert result["findings"] == []
```

## Examples

### Plan a Scoped Assessment

```python
planned = plan("example.com", scope=["example.com", "api.example.com"])
print(planned["status"], planned["scope"])
print(", ".join(planned["stages"]))
print(len(planned["signal_rules"]), "signal rules")
```

### Run the Full Offline Pipeline

```python
observations = [
    {"endpoint": "https://api.example.com/admin", "tags": ["exposed-admin", "debug-mode"]},
    {"endpoint": "https://api.example.com/health", "tags": ["verbose-error"], "technology": "fastapi"},
    {"endpoint": "https://other.test/", "tags": ["missing-auth"]},
]
result = run_bughunter("example.com", observations, scope=["example.com"])
print(result["status"], result["summary"])
print(result["markdown"].splitlines()[0])
print("excluded:", len(result["excluded"]))
```

### Refuse an Unauthorized Target

```python
refused = run_bughunter("example.com", authorized=False)
print(refused["status"], refused["reason"])
print(refused["diagnostics"][0]["code"])
```

## Conformance

- [ ] Frontmatter preserves id `bug-hunter`, name `BugHunter System`, type `system`, version `2.0.0`, author, license, runtime, tags, capabilities, and safe permissions.
- [ ] Dependencies are empty and no network, subprocess, or filesystem operations occur.
- [ ] Unauthorized targets return `refused` before recon or analysis.
- [ ] Invalid targets, scopes, observations, assets, and findings produce structured diagnostics.
- [ ] Recon enforces exact and dotted-subdomain scope boundaries.
- [ ] Analyze produces deterministic deduplicated finding identifiers ordered by severity.
- [ ] Report summary counts and Markdown match regardless of input finding order.
- [ ] Full pipeline returns stages `planner`, `recon`, `analyzer`, `reporter` in order.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Missing authorization | `authorized` is false | `NOT_AUTHORIZED` | Obtain documented authorization before assessment |
| Invalid target | Scheme, path, whitespace, or empty target | `INVALID_TARGET` | Pass a bare hostname |
| Invalid scope | Non-list scope, empty scope, or bad host entry | `INVALID_SCOPE`, `INVALID_SCOPE_ENTRY` | Supply a list of valid hostnames |
| Non-boolean authorization | `authorized` is a string or number | `INVALID_AUTHORIZATION` | Pass `True` or `False` |
| Missing endpoint | Observation lacks endpoint text | `INVALID_ENDPOINT` | Include an endpoint or relative path |
| Invalid tags | Tags not a list, too many, or blank | `INVALID_TAGS` | Pass up to 20 non-empty strings |
| Too many observations | More than 1000 observations | `TOO_MANY_OBSERVATIONS` | Split the assessment into batches |
| Unknown edit severity | Report receives unknown severity label | `INVALID_SEVERITY` | Use critical, high, medium, low, or info |
| Out-of-scope observation | Host not equal to or under scope domain | Listed in `excluded` | Confirm scope or remove the asset |

## Quick Reference

| Task | Function |
|------|----------|
| Plan assessment | `plan(target, authorized=True, scope=None)` |
| Normalize observations | `recon(target, observations=None, scope=None, authorized=True)` |
| Match signal rules | `analyze(assets)` |
| Render report | `report(target, findings, generated_at=None)` |
| Run full pipeline | `run_bughunter(target, observations=None, authorized=True, scope=None)` |
| Inspect rule catalog | `SIGNAL_RULES`, `RULE_BY_TAG`, `STAGES` |

## Related Modules

- [Security Module](security.mam) provides secret scanning and policy checks that complement offline findings.
- [Scenarios System](../../system.mam) composes this system into the example scenario graph.
- [Authentication Module](authentication.mam) defines identity primitives for scoped tooling.
- [Workflow Module](workflow.mam) models DAG execution similar to the stage pipeline used here.

## References

- [OWASP Web Security Testing Guide](https://owasp.org/www-project-web-security-testing-guide/)
- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
