---
# MAM Metadata
id: analyzer
name: Analyzer
version: 2.0.0
type: module

author: MAM Team

description: >
  Applies deterministic rule-based detection to discovered assets, producing
  deduplicated findings ranked by severity with evidence and confidence
  attached to every result.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - analysis

dependencies:
  - name: recon
    version: ">=2.0.0"

capabilities:
  - analyze

permissions:
  filesystem:
    - read
---

# Analyzer

## Purpose

Analyzer is the second stage of the authorized-scope security pipeline. It
consumes the asset inventory produced by Recon and derives deterministic,
rule-based findings that the reporter can render without inventing detail.
Every finding carries the asset name, normalized kind, stable rule id, title,
severity, confidence score, and a non-empty evidence list.

The module is a pure offline function over plain mappings. It never performs
network requests, reads files, executes processes, or uses clocks, randomness,
or third-party packages. Asset names and rule inputs are normalized so repeated
runs over the same inputs produce equal dictionaries. Findings are deduplicated
per asset and rule, sorted by severity rank, confidence descending, asset name,
and rule id.

Built-in rules cover the signals available in a Recon asset record: baseline
exposure for the asset kind, sensitive administrative labels, non-production
environment labels, deep discovery depth, expired or disabled TLS metadata,
sensitive exposed ports, and end-of-life technology metadata. Rule severity can
be overridden by rule id or asset kind, and confidence thresholds allow callers
to suppress weak findings without changing evidence.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| assets | list of objects | Yes | - | Asset records from Recon or compatible producer |
| rules | object | No | `None` | Severity overrides keyed by asset kind or rule id |
| scope | string | No | `None` | Optional authorized scope used to drop out-of-scope assets |
| min_confidence | number | No | `0.0` | Minimum confidence from `0.0` to `1.0` inclusive |

Each asset object recognizes `asset` as a required host name plus optional
`kind`, `depth`, `source`, `labels`, and `metadata`. Missing `kind` defaults to
`host`; invalid or missing `depth` defaults to `1`; missing `source` defaults
to `unknown`. A `labels` list may supply extra lowercase labels, and a metadata
mapping may carry `ports`, `tls`, `tls_enabled`, `tls_expired`, `eol`,
`end_of_life`, and `technology_status` signals. Invalid optional values are
reported as diagnostics rather than raising exceptions.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| findings | list | Ranked findings: `{id, asset, kind, rule_id, title, severity, confidence, evidence, depth, source}` |
| summary | object | Counts per severity plus `total` |
| by_rule | object | Finding counts keyed by rule id in sorted order |
| diagnostics | list | Sorted structured diagnostics for invalid or dropped inputs |
| scope | string or null | Normalized scope used for filtering, or `None` |
| assets_analyzed | integer | Number of unique valid assets processed |
| duplicates_removed | integer | Duplicate asset records merged during normalization |
| filtered_out_of_scope | integer | Assets dropped because they were outside scope |
| min_confidence | number | Confidence threshold applied to findings |

A finding `id` is the stable string `RULE_ID:asset`, for example
`ASSET-ADMIN-LABEL:admin.example.com`. The `evidence` list is sorted and
deduplicated, capped at 20 entries, and always non-empty. Confidence is rounded
to two decimal places and constrained to the interval `[0.0, 1.0]`. The
`summary` object always contains all five severity keys even when zero.

## Capabilities

### analyze

Validate the asset collection, rules mapping, optional scope, and confidence
threshold. Normalize and deduplicate assets, drop empty or malformed records
with diagnostics, filter out-of-scope assets when a scope is supplied, apply
all built-in rules, resolve severity overrides with rule id taking precedence
over asset kind, filter by confidence, and return ranked deduplicated findings
with summary counts and sorted diagnostics.

## Rules

- Preserve evidence for every finding; never emit a finding with an empty
  evidence list or raise severity without a matching evidence entry.
- Validate findings and configuration before returning results; reject invalid
  severities, unknown uppercase rule ids, non-mapping rules, and invalid bounds.
- Drop assets outside the supplied scope instead of downgrading them.
- Deduplicate assets by normalized host and findings by asset and rule id.
- Rank deterministically by severity order `critical`, `high`, `medium`, `low`,
  `info`, then confidence descending, asset name ascending, and rule id ascending.
- Treat rule id overrides as higher precedence than asset kind overrides, and
  both as higher precedence than built-in rule defaults.
- Never read files, write files, touch the network, spawn processes, or use
  wall-clock time in the reference implementation.

## Workflow

```mermaid
flowchart TD
    A[Assets, rules, scope] --> B[Validate inputs and overrides]
    B --> C[Normalize and deduplicate assets]
    C --> D[Filter out-of-scope and invalid records]
    D --> E[Apply built-in rules per asset]
    E --> F[Attach evidence and confidence]
    F --> G[Resolve severity overrides]
    G --> H[Filter by min_confidence and deduplicate]
    H --> I[Rank findings and count severities]
    I --> J[Return findings, summary, diagnostics]
```

## Python

The implementation has three ordered fences: the first defines the severity
model, rules catalog, diagnostics, and input validation; the second defines
rule detection; the third defines the public `analyze` function. All fences
share one module namespace when executed in document order.

```python
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

SEVERITY_ORDER = ["critical", "high", "medium", "low", "info"]
SEVERITY_RANK = {name: index for index, name in enumerate(SEVERITY_ORDER)}
VALID_SEVERITIES = frozenset(SEVERITY_ORDER)
DEFAULT_SEVERITY = {"host": "medium", "subdomain": "low"}
MAX_ASSETS = 2000
MAX_EVIDENCE = 20
_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_KIND_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
_ADMIN_LABELS = frozenset({"admin", "internal", "vpn", "bastion", "jump", "db", "database", "backup", "git", "ci", "jenkins"})
_NONPROD_LABELS = frozenset({"dev", "test", "staging", "qa", "uat", "beta", "preprod", "sandbox"})
_SENSITIVE_PORTS = {
    22: ("SSH", "medium"), 445: ("SMB", "high"), 3389: ("RDP", "medium"),
    3306: ("MySQL", "high"), 5432: ("PostgreSQL", "high"), 6379: ("Redis", "high"),
    9200: ("Elasticsearch", "high"), 27017: ("MongoDB", "high"),
}
BASE_RULE_ID = "ASSET-EXPOSURE"
ADMIN_RULE_ID = "ASSET-ADMIN-LABEL"
NONPROD_RULE_ID = "ASSET-NONPROD-LABEL"
DEEP_RULE_ID = "ASSET-DEEP-DISCOVERY"
TLS_EXPIRED_RULE_ID = "ASSET-TLS-EXPIRED"
TLS_DISABLED_RULE_ID = "ASSET-TLS-DISABLED"
PORT_RULE_ID = "ASSET-SENSITIVE-PORT"
EOL_RULE_ID = "ASSET-EOL-TECHNOLOGY"
RULE_IDS = frozenset({
    BASE_RULE_ID, ADMIN_RULE_ID, NONPROD_RULE_ID, DEEP_RULE_ID,
    TLS_EXPIRED_RULE_ID, TLS_DISABLED_RULE_ID, PORT_RULE_ID, EOL_RULE_ID,
})


class AnalysisError(ValueError):
    """Raised when analyzer input or configuration is invalid."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured deterministic diagnostic emitted during analysis."""

    code: str
    message: str
    field: str = ""
    asset: str = ""
    severity: str = "warning"

    def to_dict(self) -> dict[str, str]:
        return {
            "code": self.code, "severity": self.severity, "message": self.message,
            "field": self.field, "asset": self.asset,
        }


@dataclass(frozen=True)
class RuleHit:
    """Single rule match before severity overrides and ranking."""

    rule_id: str
    title: str
    severity: str
    confidence: float
    evidence: tuple[str, ...]


@dataclass(frozen=True)
class Finding:
    """Ranked, evidence-backed finding for one asset and rule."""

    asset: str
    kind: str
    rule_id: str
    title: str
    severity: str
    confidence: float
    evidence: tuple[str, ...]
    depth: int
    source: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": f"{self.rule_id}:{self.asset}", "asset": self.asset,
            "kind": self.kind, "rule_id": self.rule_id, "title": self.title,
            "severity": self.severity, "confidence": self.confidence,
            "evidence": list(self.evidence), "depth": self.depth,
            "source": self.source,
        }


def _normalize_host(value: str) -> str:
    """Validate and normalize a bare ASCII DNS host name."""
    if not isinstance(value, str):
        raise AnalysisError("host must be a string")
    host = value.strip().lower()
    if host.endswith("."):
        host = host[:-1]
    if not host or len(host) > 253:
        raise AnalysisError("host must be a non-empty name of at most 253 characters")
    if any(ch.isspace() or ord(ch) > 127 for ch in host):
        raise AnalysisError("host must contain ASCII DNS characters only")
    if any(token in host for token in ("://", "/", ":", "@", "*")):
        raise AnalysisError("host must be a bare domain without scheme, port, path, or wildcard")
    labels = host.split(".")
    if len(labels) < 2 or any(not _LABEL_RE.match(label) for label in labels):
        raise AnalysisError("host must contain at least two valid DNS labels")
    return host


def _in_scope(host: str, scope: str) -> bool:
    return host == scope or host.endswith("." + scope)


def _normalize_severity(value: Any, field_name: str = "severity") -> str:
    if not isinstance(value, str):
        raise AnalysisError(f"{field_name} must be a string")
    severity = value.strip().lower()
    if severity not in VALID_SEVERITIES:
        raise AnalysisError(f"{field_name} must be one of: {', '.join(SEVERITY_ORDER)}")
    return severity


def _validate_overrides(rules: Mapping[str, str] | None) -> dict[str, str]:
    if rules is None:
        return {}
    if not isinstance(rules, Mapping):
        raise AnalysisError("rules must be a mapping of kind or rule id to severity")
    normalized: dict[str, str] = {}
    for key, value in rules.items():
        if not isinstance(key, str) or not key.strip():
            raise AnalysisError("rules keys must be non-empty strings")
        name = key.strip()
        if name.isupper():
            if name not in RULE_IDS:
                raise AnalysisError(f"unknown rule id in rules: {name}")
            canonical = name
        else:
            canonical = name.lower()
            if not _KIND_RE.match(canonical):
                raise AnalysisError(f"invalid rule or kind key in rules: {key}")
        normalized[canonical] = _normalize_severity(value, f"rules[{name}]")
    return normalized


def _host_labels(host: str, scope: str | None) -> tuple[str, ...]:
    if scope is not None and _in_scope(host, scope):
        if host == scope:
            return ()
        labels = host[: -(len(scope) + 1)].split(".")
    else:
        labels = host.split(".")[:-2]
    return tuple(sorted({label for label in labels if label}))


def _extract_ports(metadata: Mapping[str, Any]) -> list[int]:
    raw = metadata.get("ports")
    if not isinstance(raw, (list, tuple)):
        return []
    ports = {item for item in raw if isinstance(item, int) and not isinstance(item, bool) and 0 < item < 65536}
    return sorted(ports)
```

```python
def _detect_hits(entry: dict[str, Any]) -> list[RuleHit]:
    kind = entry["kind"]
    depth = entry["depth"]
    source = entry["source"]
    labels = entry["labels"]
    metadata = entry["metadata"]
    titles = {"host": "Apex host discovered", "subdomain": "Subdomain discovered"}
    hits = [RuleHit(
        BASE_RULE_ID, titles.get(kind, "Asset discovered"),
        DEFAULT_SEVERITY.get(kind, "info"), 0.5,
        (f"discovered via {source} at depth {depth}",),
    )]
    admin_labels = sorted(set(labels) & _ADMIN_LABELS)
    if admin_labels:
        hits.append(RuleHit(
            ADMIN_RULE_ID, "Sensitive administrative label", "high", 0.75,
            tuple(f"subdomain label '{label}' is administrative or internal" for label in admin_labels),
        ))
    nonprod_labels = sorted(set(labels) & _NONPROD_LABELS)
    if nonprod_labels:
        hits.append(RuleHit(
            NONPROD_RULE_ID, "Non-production environment label", "medium", 0.65,
            tuple(f"subdomain label '{label}' indicates a non-production environment" for label in nonprod_labels),
        ))
    if depth >= 3:
        hits.append(RuleHit(
            DEEP_RULE_ID, "Deep asset discovery", "medium", 0.55,
            (f"discovery depth {depth} meets or exceeds threshold 3",),
        ))
    if metadata.get("tls_expired") is True:
        hits.append(RuleHit(
            TLS_EXPIRED_RULE_ID, "Expired TLS certificate", "high", 0.9,
            ("metadata reports an expired TLS certificate",),
        ))
    elif metadata.get("tls_enabled") is False or metadata.get("tls") is False:
        hits.append(RuleHit(
            TLS_DISABLED_RULE_ID, "TLS disabled", "medium", 0.75,
            ("metadata reports TLS is disabled",),
        ))
    ports = [port for port in _extract_ports(metadata) if port in _SENSITIVE_PORTS]
    if ports:
        severity = "high" if any(_SENSITIVE_PORTS[port][1] == "high" for port in ports) else "medium"
        hits.append(RuleHit(
            PORT_RULE_ID, "Sensitive network port exposed", severity, 0.8,
            tuple(f"port {port} exposed ({_SENSITIVE_PORTS[port][0]})" for port in ports),
        ))
    status = metadata.get("technology_status")
    if metadata.get("eol") is True or metadata.get("end_of_life") is True or (
        isinstance(status, str) and status.strip().lower() == "eol"
    ):
        hits.append(RuleHit(
            EOL_RULE_ID, "End-of-life technology", "high", 0.7,
            ("metadata reports an end-of-life technology",),
        ))
    return hits
```

```python
def analyze(
    assets: Sequence[Mapping[str, Any]],
    rules: Mapping[str, str] | None = None,
    *,
    scope: str | None = None,
    min_confidence: float = 0.0,
) -> dict[str, Any]:
    """Assess assets and return ranked findings with evidence and confidence."""
    if isinstance(assets, (str, bytes, Mapping)) or not isinstance(assets, Sequence):
        raise AnalysisError("assets must be a list or tuple of asset mappings")
    if len(assets) > MAX_ASSETS:
        raise AnalysisError(f"assets must contain at most {MAX_ASSETS} entries")
    overrides = _validate_overrides(rules)
    normalized_scope: str | None = None
    if scope is not None:
        if not isinstance(scope, str):
            raise AnalysisError("scope must be a string")
        try:
            normalized_scope = _normalize_host(scope)
        except AnalysisError as error:
            raise AnalysisError(f"invalid scope: {error}") from error
    if isinstance(min_confidence, bool) or not isinstance(min_confidence, (int, float)):
        raise AnalysisError("min_confidence must be a number between 0.0 and 1.0")
    threshold = float(min_confidence)
    if not 0.0 <= threshold <= 1.0:
        raise AnalysisError("min_confidence must be between 0.0 and 1.0")

    diagnostics: list[Diagnostic] = []
    candidates: dict[str, dict[str, Any]] = {}
    duplicates = 0
    filtered = 0

    for index, raw in enumerate(assets):
        field_name = f"assets[{index}]"
        if not isinstance(raw, Mapping):
            diagnostics.append(Diagnostic("ASSET_INVALID", "asset record must be a mapping", field_name))
            continue
        raw_name = raw.get("asset")
        if not isinstance(raw_name, str) or not raw_name.strip():
            diagnostics.append(Diagnostic("ASSET_INVALID", "asset name must be a non-empty string", field_name))
            continue
        try:
            name = _normalize_host(raw_name)
        except AnalysisError:
            diagnostics.append(Diagnostic("ASSET_INVALID", "asset name is not a valid host name", field_name))
            continue
        if normalized_scope is not None and not _in_scope(name, normalized_scope):
            filtered += 1
            diagnostics.append(Diagnostic(
                "ASSET_OUT_OF_SCOPE", f"asset dropped because it is outside scope {normalized_scope}",
                field_name, name,
            ))
            continue

        raw_kind = raw.get("kind", "host")
        if not isinstance(raw_kind, str) or not _KIND_RE.match(raw_kind.strip().lower()):
            diagnostics.append(Diagnostic("ASSET_KIND_INVALID", "kind invalid; defaulted to host", field_name, name))
            kind = "host"
        else:
            kind = raw_kind.strip().lower()
        raw_depth = raw.get("depth", 1)
        if isinstance(raw_depth, bool) or not isinstance(raw_depth, int) or raw_depth < 1:
            diagnostics.append(Diagnostic("ASSET_DEPTH_INVALID", "depth invalid; defaulted to 1", field_name, name))
            depth = 1
        else:
            depth = raw_depth
        raw_source = raw.get("source", "unknown")
        source = raw_source.strip().lower()[:32] if isinstance(raw_source, str) and raw_source.strip() else "unknown"

        explicit_labels: list[str] = []
        raw_labels = raw.get("labels")
        if isinstance(raw_labels, (list, tuple)):
            explicit_labels = [
                item.strip().lower() for item in raw_labels
                if isinstance(item, str) and item.strip() and _LABEL_RE.match(item.strip().lower())
            ]
        elif raw_labels is not None:
            diagnostics.append(Diagnostic("ASSET_LABELS_INVALID", "labels must be a list of strings; ignored", field_name, name))
        labels = tuple(sorted(set(_host_labels(name, normalized_scope)) | set(explicit_labels)))[:32]

        raw_metadata = raw.get("metadata")
        if raw_metadata is None:
            metadata: dict[str, Any] = {}
        elif isinstance(raw_metadata, Mapping):
            metadata = dict(raw_metadata)
        else:
            diagnostics.append(Diagnostic("ASSET_METADATA_INVALID", "metadata must be a mapping; ignored", field_name, name))
            metadata = {}

        entry = {
            "asset": name, "kind": kind, "depth": depth, "source": source,
            "labels": labels, "metadata": metadata,
        }
        existing = candidates.get(name)
        if existing is None:
            candidates[name] = entry
            continue
        duplicates += 1
        combined_labels = tuple(sorted(set(existing["labels"]) | set(labels)))
        if (depth, source) < (existing["depth"], existing["source"]):
            entries_merged = {**existing["metadata"], **metadata}
            candidates[name] = {**entry, "labels": combined_labels, "metadata": entries_merged}
        else:
            existing["labels"] = combined_labels
            existing["metadata"] = {**metadata, **existing["metadata"]}

    findings: list[Finding] = []
    for name in sorted(candidates):
        entry = candidates[name]
        for hit in _detect_hits(entry):
            severity = overrides.get(entry["kind"], hit.severity)
            if hit.rule_id in overrides:
                severity = overrides[hit.rule_id]
            confidence = round(min(1.0, max(0.0, hit.confidence)), 2)
            if confidence < threshold:
                continue
            evidence = tuple(sorted({item for item in hit.evidence if item})[:MAX_EVIDENCE])
            if not evidence:
                continue
            findings.append(Finding(
                name, entry["kind"], hit.rule_id, hit.title, severity,
                confidence, evidence, entry["depth"], entry["source"],
            ))

    findings.sort(key=lambda item: (SEVERITY_RANK[item.severity], -item.confidence, item.asset, item.rule_id))
    counts = {level: sum(1 for item in findings if item.severity == level) for level in SEVERITY_ORDER}
    by_rule: dict[str, int] = {}
    for finding in findings:
        by_rule[finding.rule_id] = by_rule.get(finding.rule_id, 0) + 1
    diagnostic_dicts = [
        item.to_dict()
        for item in sorted(diagnostics, key=lambda item: (item.code, item.field, item.asset, item.message))
    ]
    return {
        "findings": [item.to_dict() for item in findings],
        "summary": {**counts, "total": len(findings)},
        "by_rule": dict(sorted(by_rule.items())),
        "diagnostics": diagnostic_dicts,
        "scope": normalized_scope,
        "assets_analyzed": len(candidates),
        "duplicates_removed": duplicates,
        "filtered_out_of_scope": filtered,
        "min_confidence": threshold,
    }
```

## Tests

### Input

```yaml
assets:
  - asset: example.com
    kind: host
    depth: 1
  - asset: admin.example.com
    kind: subdomain
    depth: 2
    labels: [admin]
```

### Expected

```yaml
summary: {high: 1, medium: 1, low: 1, critical: 0, info: 0, total: 3}
```

```python
from contextlib import contextmanager


@contextmanager
def _raises(expected: type[BaseException]):
    try:
        yield
    except expected:
        return
    raise AssertionError(f"expected {expected.__name__} to be raised")


def test_analyze_orders_findings_and_counts() -> None:
    result = analyze([
        {"asset": "a.example.com", "kind": "subdomain", "depth": 2},
        {"asset": "example.com", "kind": "host", "depth": 1},
    ])
    assert [item["asset"] for item in result["findings"]] == ["example.com", "a.example.com"]
    assert result["summary"]["medium"] == 1
    assert result["summary"]["low"] == 1
    assert result["summary"]["total"] == 2
    assert result["assets_analyzed"] == 2
    assert all(item["evidence"] for item in result["findings"])
    assert all(item["id"] == f"{item['rule_id']}:{item['asset']}" for item in result["findings"])


def test_analyze_drops_empty_and_invalid_assets() -> None:
    result = analyze([
        {"asset": "  "}, {"asset": "bad host"}, {"asset": "example.com"}, "nope",
    ])
    assert [item["asset"] for item in result["findings"]] == ["example.com"]
    assert result["assets_analyzed"] == 1
    codes = {item["code"] for item in result["diagnostics"]}
    assert codes == {"ASSET_INVALID"}
    empty = analyze([])
    assert empty["findings"] == []
    assert empty["summary"]["total"] == 0
    assert all(empty["summary"][level] == 0 for level in SEVERITY_ORDER)


def test_sensitive_labels_and_nonprod_rules() -> None:
    result = analyze([{"asset": "admin.dev.example.com", "kind": "subdomain", "depth": 2}])
    rule_ids = {item["rule_id"] for item in result["findings"]}
    assert {ADMIN_RULE_ID, NONPROD_RULE_ID, BASE_RULE_ID} <= rule_ids
    admin = next(item for item in result["findings"] if item["rule_id"] == ADMIN_RULE_ID)
    assert admin["severity"] == "high"
    assert admin["confidence"] == 0.75
    assert any("admin" in entry for entry in admin["evidence"])
    assert result["findings"][0]["severity"] == "high"
    assert result["summary"]["high"] == 1
    assert result["summary"]["medium"] == 1
    assert result["summary"]["low"] == 1


def test_depth_ports_tls_and_eol_rules() -> None:
    result = analyze([{
        "asset": "deep.example.com", "kind": "subdomain", "depth": 4,
        "metadata": {"tls_expired": True, "ports": [443, 6379, 22], "eol": True},
    }])
    by_rule = {item["rule_id"]: item for item in result["findings"]}
    assert by_rule[DEEP_RULE_ID]["severity"] == "medium"
    assert by_rule[TLS_EXPIRED_RULE_ID]["severity"] == "high"
    assert by_rule[PORT_RULE_ID]["severity"] == "high"
    assert by_rule[EOL_RULE_ID]["severity"] == "high"
    port_evidence = by_rule[PORT_RULE_ID]["evidence"]
    assert "port 6379 exposed (Redis)" in port_evidence
    assert "port 22 exposed (SSH)" in port_evidence
    assert not any("443" in entry for entry in port_evidence)
    assert all(0.0 <= item["confidence"] <= 1.0 for item in result["findings"])
    ranks = [SEVERITY_RANK[item["severity"]] for item in result["findings"]]
    assert ranks == sorted(ranks)

    disabled = analyze([{"asset": "legacy.example.com", "metadata": {"tls": False, "ports": [3389]}}])
    rules = {item["rule_id"]: item for item in disabled["findings"]}
    assert rules[TLS_DISABLED_RULE_ID]["severity"] == "medium"
    assert rules[PORT_RULE_ID]["severity"] == "medium"
    assert rules[PORT_RULE_ID]["evidence"] == ["port 3389 exposed (RDP)"]


def test_overrides_precedence_and_validation() -> None:
    result = analyze([{"asset": "example.com", "kind": "host"}], rules={"host": "high"})
    assert result["findings"][0]["severity"] == "high"
    result = analyze(
        [{"asset": "admin.example.com", "kind": "subdomain"}],
        rules={"subdomain": "info", ADMIN_RULE_ID: "critical"},
    )
    rules = {item["rule_id"]: item["severity"] for item in result["findings"]}
    assert rules[ADMIN_RULE_ID] == "critical"
    assert rules[BASE_RULE_ID] == "info"
    with _raises(ValueError):
        analyze([], rules={"host": "urgent"})
    with _raises(ValueError):
        analyze([], rules={"ASSET-UNKNOWN": "high"})
    with _raises(ValueError):
        analyze([], rules={"host": 3})  # type: ignore[dict-item]
    with _raises(ValueError):
        analyze("not-a-list")  # type: ignore[arg-type]
    with _raises(ValueError):
        analyze([], min_confidence=1.5)
    with _raises(ValueError):
        analyze([], min_confidence=True)  # type: ignore[arg-type]


def test_scope_filtering_and_deduplication() -> None:
    result = analyze(
        [
            {"asset": "example.com", "kind": "host"},
            {"asset": "EXAMPLE.COM.", "kind": "host"},
            {"asset": "evil.test"},
        ],
        scope="Example.com.",
    )
    assert result["scope"] == "example.com"
    assert result["assets_analyzed"] == 1
    assert result["duplicates_removed"] == 1
    assert result["filtered_out_of_scope"] == 1
    assert [item["asset"] for item in result["findings"]] == ["example.com"]
    assert any(item["code"] == "ASSET_OUT_OF_SCOPE" for item in result["diagnostics"])
    with _raises(ValueError):
        analyze([], scope="https://example.com")
    with _raises(ValueError):
        analyze([], scope=123)  # type: ignore[arg-type]


def test_min_confidence_and_determinism() -> None:
    assets = [
        {"asset": "admin.example.com", "kind": "subdomain", "depth": 2},
        {"asset": "dev.example.com", "kind": "subdomain", "depth": 2},
    ]
    first = analyze(assets)
    second = analyze(assets)
    assert first == second
    filtered = analyze(assets, min_confidence=0.7)
    assert all(item["confidence"] >= 0.7 for item in filtered["findings"])
    assert all(item["rule_id"] == ADMIN_RULE_ID for item in filtered["findings"])


def test_invalid_optional_fields_are_reported() -> None:
    result = analyze([{
        "asset": "a.example.com", "kind": "Bad Kind!", "depth": "x",
        "labels": "admin", "metadata": "not-a-map",
    }])
    assert result["assets_analyzed"] == 1
    codes = {item["code"] for item in result["diagnostics"]}
    assert codes == {
        "ASSET_KIND_INVALID", "ASSET_DEPTH_INVALID",
        "ASSET_LABELS_INVALID", "ASSET_METADATA_INVALID",
    }
    finding = result["findings"][0]
    assert finding["kind"] == "host"
    assert finding["depth"] == 1
    assert finding["severity"] == "medium"
    assert finding["rule_id"] == BASE_RULE_ID
```

## Examples

### Example 1: Rank host and subdomain findings

```python
result = analyze([
    {"asset": "example.com", "kind": "host", "depth": 1},
    {"asset": "a.example.com", "kind": "subdomain", "depth": 2},
])
print([(item["asset"], item["severity"]) for item in result["findings"]])
print(result["summary"])
```

```text
[('example.com', 'medium'), ('a.example.com', 'low')]
{'critical': 0, 'high': 0, 'medium': 1, 'low': 1, 'info': 0, 'total': 2}
```

### Example 2: Sensitive label with metadata signals

```python
result = analyze([{
    "asset": "admin.dev.example.com",
    "kind": "subdomain",
    "depth": 3,
    "metadata": {"ports": [6379], "tls_expired": True},
}])
for item in result["findings"]:
    print(item["severity"], item["rule_id"], item["confidence"])
print(result["by_rule"])
```

```text
high ASSET-TLS-EXPIRED 0.9
high ASSET-SENSITIVE-PORT 0.8
high ASSET-ADMIN-LABEL 0.75
medium ASSET-NONPROD-LABEL 0.65
medium ASSET-DEEP-DISCOVERY 0.55
low ASSET-EXPOSURE 0.5
{'ASSET-ADMIN-LABEL': 1, 'ASSET-DEEP-DISCOVERY': 1, 'ASSET-EXPOSURE': 1, 'ASSET-NONPROD-LABEL': 1, 'ASSET-SENSITIVE-PORT': 1, 'ASSET-TLS-EXPIRED': 1}
```

### Example 3: Rule override and confidence filter

```python
result = analyze(
    [{"asset": "example.com", "kind": "host"}],
    rules={"ASSET-EXPOSURE": "critical"},
    min_confidence=0.45,
)
print(result["findings"][0]["id"], result["findings"][0]["severity"])
```

```text
ASSET-EXPOSURE:example.com critical
```

## Conformance

- [ ] `analyze` returns findings sorted by severity rank, confidence descending, asset, and rule id.
- [ ] Baseline finding uses host `medium`, subdomain `low`, and other kinds `info` with evidence and 0.5 confidence.
- [ ] Administrative labels trigger high-confidence `ASSET-ADMIN-LABEL` findings with label evidence.
- [ ] Non-production labels trigger `ASSET-NONPROD-LABEL` findings with label evidence.
- [ ] Depth of 3 or more triggers `ASSET-DEEP-DISCOVERY`; depth below 3 does not.
- [ ] Expired TLS, disabled TLS, sensitive ports, and end-of-life metadata trigger rules with evidence.
- [ ] Sensitive port findings include only recognized ports, sorted numerically, and choose highest severity.
- [ ] Rule id overrides take precedence over asset kind overrides and built-in defaults.
- [ ] Invalid rule mappings, severities, unknown uppercase rule ids, and invalid thresholds raise `AnalysisError`.
- [ ] Empty names, malformed names, non-mappings, and invalid optional fields produce diagnostics.
- [ ] Out-of-scope assets are dropped and counted when `scope` is supplied.
- [ ] Duplicate assets and findings are deduplicated with stable `RULE_ID:asset` identifiers.
- [ ] Summary counts match findings and repeated calls return equal dictionaries.
- [ ] No network, filesystem, process, randomness, clock, or third-party library is used.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| assets not a list or tuple | `AnalysisError` | pass a list or tuple of mappings |
| assets exceeds 2000 entries | `AnalysisError` | split analysis into bounded batches |
| rules is not a mapping or has empty key | `AnalysisError` | pass `{kind_or_rule_id: severity}` |
| unknown uppercase rule id in rules | `AnalysisError` | use a documented `ASSET-*` rule id or a lowercase kind |
| invalid severity or non-string severity | `AnalysisError` | use `critical`, `high`, `medium`, `low`, or `info` |
| invalid scope value | `AnalysisError` | pass a bare authorized domain or omit scope |
| min_confidence outside `[0.0, 1.0]` or boolean | `AnalysisError` | pass a numeric threshold in range |
| asset record not a mapping or blank name | `ASSET_INVALID` diagnostic | supply `{asset: host}` mappings |
| malformed host name | `ASSET_INVALID` diagnostic | use a normalized ASCII DNS name |
| asset outside supplied scope | `ASSET_OUT_OF_SCOPE` diagnostic | widen scope or remove asset |
| invalid kind, depth, labels, or metadata | `ASSET_*_INVALID` diagnostic | use valid optional field types |
| no findings after filtering | empty findings and zero summary counts | lower `min_confidence` or supply assets |

## Quick Reference

- Entry point: `analyze(assets, rules=None, *, scope=None, min_confidence=0.0)`; error type: `AnalysisError`.
- Baseline rule: `ASSET-EXPOSURE`.
- Extra rules: `ASSET-ADMIN-LABEL`, `ASSET-NONPROD-LABEL`, `ASSET-DEEP-DISCOVERY`, `ASSET-TLS-EXPIRED`, `ASSET-TLS-DISABLED`, `ASSET-SENSITIVE-PORT`, `ASSET-EOL-TECHNOLOGY`.
- Severity order: `critical`, `high`, `medium`, `low`, `info`; default kind severities: host `medium`, subdomain `low`, other `info`.
- Confidence defaults: baseline 0.5, admin 0.75, nonprod 0.65, deep 0.55, TLS expired 0.9, TLS disabled 0.75, ports 0.8, EOL 0.7.
- Sensitive ports: 22, 445, 3389, 3306, 5432, 6379, 9200, 27017.
- Admin labels: admin, internal, vpn, bastion, jump, db, database, backup, git, ci, jenkins; nonprod labels include dev, test, staging, qa, uat.
- Result keys: `findings`, `summary`, `by_rule`, `diagnostics`, `scope`, `assets_analyzed`, `duplicates_removed`, `filtered_out_of_scope`, `min_confidence`.

## Related Modules

- `recon` supplies normalized assets, labels, depth, and metadata consumed by this module.
- `reporter` turns ranked findings, summary counts, and evidence into deterministic reports.
- `system` composes `recon`, `analyzer`, and `reporter` into the security pipeline.

## References

- MAM specification and validation rules in `spec/SPEC.md`
- Full MAM design notes in `plan-doc/full-mam.md`
- Security system overview in `modules/examples/security-system/README.md`
- Python standard library modules: `dataclasses`, `re`, `typing`
