---
# MAM Metadata
id: system
name: Security System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes recon, analyzer, and reporter into one validated, authorized-only
  security reconnaissance pipeline with registry contracts, deterministic graph
  diagnostics, inventory reporting, and an offline end-to-end pipeline demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - system
  - example

dependencies:
  - name: recon
    version: ">=2.0.0"
  - name: analyzer
    version: ">=2.0.0"
  - name: reporter
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  network:
    - internet
  filesystem:
    - read
---

# Security System

## Purpose

The Security System is the composition root for the `security-system` example folder. It wires Recon,
Analyzer, and Reporter into one deterministic, authorized-scope reconnaissance pipeline: Recon
validates an apex scope and normalizes in-scope assets with provenance, Analyzer applies deterministic
rules to produce ranked evidence-backed findings, and Reporter renders a byte-stable markdown and JSON
report with credential redaction.

The system validates its registry before doing work (unique ids, capability ownership, reserved
system capabilities, non-empty descriptors, known requirements, and an acyclic graph) and exposes
`validate`, `inventory`, and `demo` modes through `run_system(...)`. Demo mode records an ordered
trace and embeds reference handlers mirroring the three module contracts so the pipeline runs fully
offline without network, filesystem, process, clock, or random side effects; frontmatter permissions
describe what a host adapter would need.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options; defaults to the authorized `example.com` scenario |
| scope | string | No | Authorized apex domain, defaults to `example.com` |
| depth | integer | No | Discovery depth from `1` to `5`; defaults to `3` |
| seeds | list of strings | No | Extra starting hosts that must stay inside scope |
| declared_assets | list of strings or objects | No | Pre-declared in-scope assets with optional metadata |
| allowlist | list of strings | No | Optional domain allowlist for seeds and candidates |
| rules | object | No | Analyzer severity overrides by asset kind or rule id |
| min_confidence | number | No | Analyzer confidence threshold from `0.0` to `1.0` |
| report_title | string | No | Report heading; defaults to `Authorized Security Assessment` |
| generated_at | string or null | No | Optional caller-supplied timestamp echoed verbatim |
| redact | boolean | No | Redact credential-like values in reports; defaults to `true` |
| strict | boolean | No | Raise on refused seeds instead of recording `skipped`; defaults to `false` |

When `scope` is supplied without `seeds` or `declared_assets`, the demo derives a deterministic
scenario from that normalized scope; empty lists disable the corresponding source.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status / mode | string | `ok` or `error`; execution mode |
| modules / order | list | Registry order and deterministic topological order |
| capabilities / edges | list | Sorted module+system capabilities and composition edges |
| dependencies | object | Declared requirements for each module |
| diagnostics | list | Structured composition diagnostics |
| errors / warnings | list | Formatted error and warning strings, empty when healthy |
| error_type | string | Exception class name for invalid demo scenarios |
| inventory | object | Module metadata, guarantees, and capability ownership |
| trace | list | Ordered `recon -> analyzer -> reporter` demo steps |
| summary | object | Scope, asset, finding, severity, and report counters |
| result | object | Demo outcome with recon, analyze, and report sections |

## Modules

| Module ID | Name | Type | Contract | Capabilities |
|-----------|------|------|----------|--------------|
| `recon` | Recon | `module` | Authorized-scope asset discovery with normalized provenance | `discover` |
| `analyzer` | Analyzer | `module` | Deterministic rule analysis with ranked evidence-backed findings | `analyze` |
| `reporter` | Reporter | `module` | Deterministic markdown and JSON reporting with redaction | `report` |

The modules compose in the chain `recon -> analyzer -> reporter`: Analyzer requires Recon, Reporter
requires Analyzer, and the system derives matching edges, rejects unknown or self references, and
rejects any edit that closes a cycle.

## Capabilities

### compose

Assemble module descriptors with contracts, authorized-scope guarantees, inputs, outputs,
requirements, and explicit edges into one validated composition.

### inventory

Report module count, deterministic order, descriptors, guarantees, requirements, edges, capability
ownership, and the system capability list.

### orchestrate

Run the validated registry in dependency order through embedded Recon, Analyzer, and Reporter
handlers with a deterministic trace, summary counts, and structured report output.

### validate

Check registry and graph for duplicate ids, duplicate local capabilities, ownership conflicts,
reserved system capability claims, empty fields, invalid versions, unknown or self requirements,
dangling or self edges, duplicate edges, and cycles.

## Rules

- Operate only inside the declared authorized scope; refuse out-of-scope or non-allowlisted seeds
  and candidates deterministically and never fabricate or scan outside it.
- Require unique module ids and one owner per module capability; system capabilities `compose`,
  `inventory`, `orchestrate`, and `validate` are reserved and cannot be claimed by a module.
- Keep every descriptor non-empty: name, type, contract, version, inputs, outputs, guarantees, and
  capabilities must be present before the system can run.
- Requirements and edges must reference declared modules, never themselves, never duplicates, and
  the graph must be acyclic with a deterministic topological order.
- Execute demo stages strictly in `recon -> analyzer -> reporter` order and stop at the first
  violation with structured errors instead of partial results.
- Redact credential-like values by default, never leak provider exception text, and keep every mode
  offline with no network, filesystem, process, clock, or random side effects.
- Repeated calls with identical inputs return equal dictionaries and never mutate caller inputs.

## Workflow

```mermaid
flowchart LR
    Scope[Authorized Scope] --> Recon[Recon / discover]
    Recon -->|assets| Analyzer[Analyzer / analyze]
    Analyzer -->|ranked findings| Reporter[Reporter / report]
    Reporter --> Output[Markdown + JSON + Trace]
    Registry[Registry Checks] --> Recon
    Registry --> Analyzer
    Registry --> Reporter
```

## Python

Four ordered fences: constants and registry models, validation and inventory helpers, embedded Recon
and Analyzer handlers, and the Reporter handler plus `run_system`. All fences share one namespace
when executed in document order.

```python
from __future__ import annotations

import heapq, json, re
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_SCOPE, DEFAULT_DEPTH, DEFAULT_REPORT_TITLE = "example.com", 3, "Authorized Security Assessment"
MAX_DEPTH, MAX_RECON_SEEDS, MAX_RECON_ASSETS, MAX_ANALYZE_ASSETS = 5, 256, 1000, 2000
MAX_FINDINGS, MAX_EVIDENCE, MAX_METADATA_ITEMS, MAX_METADATA_TEXT = 5000, 20, 32, 200
REPORT_SCHEMA, REDACTED = "mam.security.report/v1", "[REDACTED]"
SEVERITY_ORDER = ("critical", "high", "medium", "low", "info")
SEVERITY_RANK = {name: index for index, name in enumerate(SEVERITY_ORDER)}
VALID_SEVERITIES = frozenset(SEVERITY_ORDER)
DEFAULT_SEVERITY = {"host": "medium", "subdomain": "low"}
ADMIN_LABELS = frozenset("admin internal vpn bastion jump db database backup git ci jenkins".split())
NONPROD_LABELS = frozenset("dev test staging qa uat beta preprod sandbox".split())
SENSITIVE_PORTS = {22: ("SSH", "medium"), 445: ("SMB", "high"), 3389: ("RDP", "medium"), 3306: ("MySQL", "high"),
                   5432: ("PostgreSQL", "high"), 6379: ("Redis", "high"), 9200: ("Elasticsearch", "high"), 27017: ("MongoDB", "high")}
BASE_RULE_ID, ADMIN_RULE_ID, NONPROD_RULE_ID, DEEP_RULE_ID = ("ASSET-EXPOSURE", "ASSET-ADMIN-LABEL", "ASSET-NONPROD-LABEL", "ASSET-DEEP-DISCOVERY")
TLS_EXPIRED_RULE_ID, TLS_DISABLED_RULE_ID, PORT_RULE_ID, EOL_RULE_ID = ("ASSET-TLS-EXPIRED", "ASSET-TLS-DISABLED", "ASSET-SENSITIVE-PORT", "ASSET-EOL-TECHNOLOGY")
RULE_IDS = frozenset({BASE_RULE_ID, ADMIN_RULE_ID, NONPROD_RULE_ID, DEEP_RULE_ID, TLS_EXPIRED_RULE_ID, TLS_DISABLED_RULE_ID, PORT_RULE_ID, EOL_RULE_ID})
ALLOWED_DEMO_KEYS = frozenset({"scope", "depth", "seeds", "declared_assets", "allowlist", "rules", "min_confidence", "report_title", "generated_at", "redact", "strict"})
_SOURCE_PRIORITY = {"root": 0, "seed": 1, "declared": 2, "provider": 3}
_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_KIND_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
_VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
_TIMESTAMP_RE = re.compile(r"^[A-Za-z0-9T:+\-. _Z]+$")
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]+")
_REDACTION_RULES = (
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}"), r"\1 " + REDACTED),
    (re.compile(r"(?i)([a-z][a-z0-9+.-]*://)([^/\s:@]+):([^/\s@]+)@"), r"\1" + REDACTED + "@"),
    (re.compile(r"-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----"), "[REDACTED PEM]"),
    (re.compile(r"(?i)\b(password|passwd|pwd|secret|token|api[_-]?key|apikey|authorization|access[_-]?key|"
                r"access[_-]?token|refresh[_-]?token|client[_-]?secret|credential)\b(\s*[:=]\s*)"
                r"(?!\[REDACTED\]|bearer\b|basic\b)([^\s,;\"']+)"), r"\1\2" + REDACTED),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"), "[REDACTED JWT]"),
    (re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"), "[REDACTED ACCESS KEY]"),
    (re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{8,}|sk-[A-Za-z0-9]{20,})\b"), "[REDACTED TOKEN]"))
class SystemError(ValueError): """Raised when system input, payload, mode, or handler contract is violated."""
class OutOfScopeError(SystemError): """Raised when a scope, seed, or host is malformed or outside authorization."""
class AnalysisError(SystemError): """Raised when analyzer input or configuration is invalid."""
class ReportValidationError(SystemError): """Raised when findings or report options fail validation."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured deterministic composition or validation diagnostic."""
    severity: str
    code: str
    message: str
    source: str = "system"
    def format(self) -> str: return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]: return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ModuleSpec:
    """Static contract and wiring metadata for one composed module."""
    id: str
    name: str
    module_type: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    guarantees: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


MODULE_SPECS = (
    ModuleSpec("recon", "Recon", "module", "Authorized-scope asset discovery with normalized provenance",
               ("discover",), ("scope", "depth", "seeds", "declared_assets", "provider", "allowlist", "strict"),
               ("scope", "depth", "assets", "skipped", "diagnostics", "stats"),
               ("Only assets inside the declared authorized scope and allowlist are returned",
                "Candidates are normalized, depth-filtered, deduplicated, sorted; no network or filesystem side effects")),
    ModuleSpec("analyzer", "Analyzer", "module", "Deterministic rule analysis with ranked evidence-backed findings",
               ("analyze",), ("assets", "rules", "scope", "min_confidence"),
               ("findings", "summary", "by_rule", "diagnostics", "scope", "assets_analyzed", "duplicates_removed", "filtered_out_of_scope", "min_confidence"),
               ("Every finding has a stable id, severity, confidence, and non-empty evidence",
                "Findings rank deterministically; out-of-scope assets are dropped with diagnostics"), requires=("recon",)),
    ModuleSpec("reporter", "Reporter", "module", "Deterministic markdown and JSON reporting with redaction",
               ("report",), ("findings", "title", "generated_at", "redact"),
               ("schema", "title", "generated_at", "counts", "total", "findings", "body", "json", "redactions", "diagnostics"),
               ("Rendered markdown and canonical JSON are byte-identical for identical inputs",
                "Credential-like values are redacted by default; rendering is pure with no file, clock, or network access"), requires=("analyzer",)),
)
MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple((spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires)
MODULE_CAPABILITIES = tuple(sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated security system composition."""
    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)
    @property
    def ok(self) -> bool: return self.status == "ok"
    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities),
                "edges": [list(e) for e in self.edges], "dependencies": {k: list(v) for k, v in self.dependencies.items()},
                "diagnostics": [d.to_dict() for d in self.diagnostics]}
```

```python
def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse a stable MAJOR.MINOR.PATCH version."""
    match = _VERSION_RE.match(version) if isinstance(version, str) else None
    if match is None: raise SystemError(f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def _blank(value: Any) -> bool: return not isinstance(value, str) or not value.strip()


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata, capabilities, versions, and requirements."""
    if not modules: return [Diagnostic("error", "EMPTY_REGISTRY", "registry must declare at least one module")]
    diagnostics: list[Diagnostic] = []
    seen: set[str] = set()
    owners: dict[str, str] = {}
    known = {m.id for m in modules if not _blank(m.id)}
    for m in modules:
        src = m.id
        if _blank(src):
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_ID", "module id must be non-empty")); continue
        def bad(code: str, message: str) -> None: diagnostics.append(Diagnostic("error", code, message, src))
        if src in seen: bad("DUPLICATE_MODULE_ID", f"module id {src!r} is duplicated")
        seen.add(src)
        for attr, code in (("name", "EMPTY_MODULE_NAME"), ("module_type", "EMPTY_MODULE_TYPE"), ("contract", "EMPTY_CONTRACT")):
            if _blank(getattr(m, attr)): bad(code, f"module {src!r} must declare a non-empty {attr}")
        try: parse_version(m.version)
        except SystemError as exc: bad("INVALID_MODULE_VERSION", f"module {src!r}: {exc}")
        for label, values in (("INPUTS", m.inputs), ("OUTPUTS", m.outputs)):
            if not values or any(_blank(v) for v in values): bad(f"EMPTY_{label}", f"module {src!r} must declare non-empty {label.lower()}")
        if not m.guarantees or any(_blank(v) for v in m.guarantees): bad("MISSING_GUARANTEES", f"module {src!r} must declare guarantees")
        if not m.capabilities: bad("EMPTY_CAPABILITIES", f"module {src!r} must declare capabilities")
        if len(set(m.capabilities)) != len(m.capabilities): bad("DUPLICATE_LOCAL_CAPABILITY", f"module {src!r} repeats a capability")
        for cap in m.capabilities:
            if _blank(cap): bad("EMPTY_CAPABILITY", f"module {src!r} declares a blank capability")
            elif cap in SYSTEM_CAPABILITIES or (cap in owners and owners[cap] != src): bad("CAPABILITY_CONFLICT", f"capability {cap!r} has conflicting ownership")
            else: owners[cap] = src
        if len(set(m.requires)) != len(m.requires): bad("DUPLICATE_REQUIREMENT", f"module {src!r} repeats a requirement")
        for req in m.requires:
            if req == src: diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT", f"module {src!r} cannot require itself", src))
            elif req not in known: diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"module {src!r} requires unknown {req!r}", src))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set, seen = set(known), set()
    for edge in edges:
        if not (isinstance(edge, (tuple, list)) and len(edge) == 2 and all(isinstance(p, str) for p in edge)):
            diagnostics.append(Diagnostic("error", "MALFORMED_EDGE", f"edge {edge!r} must be a (source, target) string pair")); continue
        source, target = edge[0], edge[1]
        if source not in known_set: diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: diagnostics.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ModuleSpec], edges: Sequence[tuple[str, str]] | None = None) -> dict[str, set[str]]:
    known = {m.id for m in modules if not _blank(m.id)}
    adjacency: dict[str, set[str]] = {m.id: set() for m in modules if not _blank(m.id)}
    for m in modules:
        for req in m.requires:
            if req in known and req != m.id: adjacency.setdefault(req, set()).add(m.id)
    for edge in edges or ():
        if isinstance(edge, (tuple, list)) and len(edge) == 2 and edge[0] in known and edge[1] in known and edge[0] != edge[1]:
            adjacency.setdefault(edge[0], set()).add(edge[1])
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node); return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None


def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS, edges: Sequence[tuple[str, str]] | None = None
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic lexicographic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules, edges)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets: indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node = heapq.heappop(ready); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: heapq.heappush(ready, target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle) if cycle else 'unknown'}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS, edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete security system composition."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [m.id for m in modules]))
    order, order_diagnostics = topological_order(modules, edges)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({cap for m in modules for cap in m.capabilities} | set(SYSTEM_CAPABILITIES)))
    dependencies = {m.id: tuple(m.requires) for m in modules if not _blank(m.id)}
    return CompositionReport(status=status, modules=tuple(m.id for m in modules), order=order, capabilities=capabilities,
                             edges=tuple(edges), dependencies=dependencies, diagnostics=tuple(diagnostics))


def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS, edges: Sequence[tuple[str, str]] | None = None) -> dict[str, Any]:
    """Return a structured inventory of module contracts and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for m in modules:
        for cap in m.capabilities: ownership.setdefault(cap, []).append(m.id)
    for owners in ownership.values(): owners.sort()
    edge_list = list(edges) if edges is not None else [(req, m.id) for m in modules for req in m.requires]
    order, _ = topological_order(modules, edge_list)
    return {"count": len(modules), "order": list(order), "system_capabilities": list(SYSTEM_CAPABILITIES),
            "edges": [list(edge) for edge in edge_list if isinstance(edge, (tuple, list)) and len(edge) == 2],
            "modules": [{"id": m.id, "name": m.name, "type": m.module_type, "contract": m.contract, "version": m.version,
                         "capabilities": list(m.capabilities), "inputs": list(m.inputs), "outputs": list(m.outputs),
                         "requires": list(m.requires), "guarantees": list(m.guarantees)} for m in modules],
            "capabilities": dict(sorted(ownership.items()))}
```

```python
def _diag(code: str, message: str, field: str = "", asset: str = "") -> dict[str, str]:
    return {"code": code, "severity": "warning", "message": message, "field": field, "asset": asset}


def _norm_host(value: Any, error_cls: type[SystemError] = SystemError) -> str:
    """Validate and normalize a bare ASCII DNS host name."""
    if not isinstance(value, str): raise error_cls("host must be a string")
    host = value.strip().lower().rstrip(".")
    labels = host.split(".")
    if (not host or len(host) > 253 or any(c.isspace() or ord(c) > 127 for c in host)
            or any(tok in host for tok in ("://", "/", ":", "@", "*")) or len(labels) < 2
            or any(not _LABEL_RE.match(label) for label in labels)):
        raise error_cls("host must be a bare ASCII domain with at least two valid DNS labels")
    return host


def _validate_scope(value: Any) -> str:
    if not isinstance(value, str) or not value.strip(): raise OutOfScopeError("scope must be a non-empty string")
    return _norm_host(value, OutOfScopeError)


def _in_scope(host: str, scope: str) -> bool:
    try: normalized_host, normalized_scope = _norm_host(host), _norm_host(scope)
    except SystemError: return False
    return normalized_host == normalized_scope or normalized_host.endswith("." + normalized_scope)


def _clean_metadata(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, Mapping): return {}
    def scalar(v: Any) -> Any:
        return v if v is None or isinstance(v, (bool, int, float)) else "".join(
            c if 32 <= ord(c) < 127 else " " for c in str(v)).strip()[:MAX_METADATA_TEXT]
    out: dict[str, Any] = {}
    for key, value in raw.items():
        if isinstance(key, str) and key.strip():
            out[key.strip().lower()[:64]] = [scalar(v) for v in value[:MAX_METADATA_ITEMS]] if isinstance(value, (list, tuple)) else scalar(value)
    return out


def _extract_candidate(raw: Any, field: str, diagnostics: list[dict[str, str]]) -> tuple[str, str | None, int, dict[str, Any]] | None:
    if isinstance(raw, str): return raw, None, 1, {}
    if not isinstance(raw, Mapping) or not isinstance(raw.get("asset", raw.get("host")), str):
        diagnostics.append(_diag("CANDIDATE_INVALID", "candidate must be a host string or mapping with asset/host", field)); return None
    host = raw.get("asset", raw.get("host"))
    kind_value = raw.get("kind")
    kind = kind_value.strip().lower() if isinstance(kind_value, str) and _KIND_RE.match(kind_value.strip().lower()) else None
    depth_value = raw.get("depth", 1)
    if isinstance(depth_value, bool) or not isinstance(depth_value, int) or depth_value < 1:
        diagnostics.append(_diag("CANDIDATE_DEPTH_INVALID", "depth must be a positive integer; using 1", field)); depth_value = 1
    return host, kind, min(depth_value, MAX_DEPTH), _clean_metadata(raw.get("metadata"))


def _validated_candidate(raw_host: str, kind: str | None, depth: int, source: str, metadata: dict[str, Any],
                         field: str, scope: str, allowlist: tuple[str, ...] | None, diagnostics: list[dict[str, str]]
                         ) -> tuple[str, str, int, str, dict[str, Any]] | None:
    prefix = source.upper()
    try: host = _norm_host(raw_host)
    except OutOfScopeError:
        diagnostics.append(_diag(f"{prefix}_INVALID", "asset is not a valid host name", field)); return None
    if not _in_scope(host, scope):
        diagnostics.append(_diag(f"{prefix}_OUT_OF_SCOPE", "asset is outside the authorized scope", field, host)); return None
    if allowlist is not None and not any(host == e or host.endswith("." + e) for e in allowlist):
        diagnostics.append(_diag(f"{prefix}_NOT_ALLOWLISTED", "asset is outside the configured allowlist", field, host)); return None
    return host, kind or ("host" if host == scope else "subdomain"), depth, source, metadata


def _asset_record(host: str, kind: str, depth: int, source: str, metadata: Mapping[str, Any], scope: str) -> dict[str, Any]:
    labels = [] if host == scope else host[: -(len(scope) + 1)].split(".")
    parent = None if host == scope else (scope if len(labels) == 1 else ".".join(labels[1:]) + "." + scope)
    return {"asset": host, "kind": kind, "depth": depth, "source": source, "parent": parent, "labels": labels, "metadata": dict(metadata)}


def reference_discover(scope: str, depth: int = 1, seeds: Sequence[str] | None = None, *, declared_assets: Sequence[Any] | None = None,
                       provider: Callable[[str, int], Iterable[Any]] | None = None, allowlist: Sequence[str] | None = None,
                       strict: bool = False) -> dict[str, Any]:
    """Discover in-scope assets using the Recon contract without side effects."""
    normalized_scope = _validate_scope(scope)
    if isinstance(depth, bool) or not isinstance(depth, int) or not 1 <= depth <= MAX_DEPTH:
        raise ValueError(f"depth must be an integer between 1 and {MAX_DEPTH}")
    if allowlist is None: normalized_allowlist = None
    else:
        if (isinstance(allowlist, (str, bytes)) or not isinstance(allowlist, Sequence) or len(allowlist) > MAX_RECON_SEEDS
                or any(not isinstance(e, str) for e in allowlist)):
            raise OutOfScopeError(f"allowlist must contain at most {MAX_RECON_SEEDS} domain strings")
        normalized_allowlist = tuple(sorted({_validate_scope(e) for e in allowlist}))
    if not isinstance(strict, bool): raise TypeError("strict must be a boolean")
    if seeds is not None and (isinstance(seeds, (str, bytes)) or not isinstance(seeds, Sequence) or len(seeds) > MAX_RECON_SEEDS):
        raise TypeError(f"seeds must be a sequence of at most {MAX_RECON_SEEDS} host names")
    if declared_assets is not None and (isinstance(declared_assets, (str, bytes, Mapping))
                                        or not isinstance(declared_assets, Sequence) or len(declared_assets) > MAX_RECON_ASSETS):
        raise TypeError(f"declared_assets must be a sequence of at most {MAX_RECON_ASSETS} entries")
    if provider is not None and not callable(provider): raise TypeError("provider must be callable")
    diagnostics: list[dict[str, str]] = []
    skipped: list[str] = []
    candidates: list[tuple[str, str, int, str, dict[str, Any]]] = [(normalized_scope, "host", 1, "root", {})]
    for index, seed in enumerate(seeds or []):
        field = f"seeds[{index}]"
        if not isinstance(seed, str):
            diagnostics.append(_diag("SEED_INVALID", "seed must be a string", field)); skipped.append(f"<invalid:{type(seed).__name__}>"); continue
        try: host = _norm_host(seed, OutOfScopeError)
        except OutOfScopeError:
            diagnostics.append(_diag("SEED_INVALID", "seed is not a valid host name", field)); skipped.append(seed); continue
        if not _in_scope(host, normalized_scope):
            if strict: raise OutOfScopeError(f"seed {seed!r} is outside authorized scope {normalized_scope!r}")
            diagnostics.append(_diag("SEED_OUT_OF_SCOPE", "seed is outside the authorized scope", field, host)); skipped.append(seed); continue
        if normalized_allowlist is not None and not any(host == e or host.endswith("." + e) for e in normalized_allowlist):
            if strict: raise OutOfScopeError("seed is outside the configured allowlist")
            diagnostics.append(_diag("SEED_NOT_ALLOWLISTED", "seed is outside the configured allowlist", field, host)); skipped.append(seed); continue
        candidates.append((host, "host" if host == normalized_scope else "subdomain", 1, "seed", {}))
    def add_entries(source: str, entries: Sequence[Any], label: str) -> list[tuple[str, str, int, str, dict[str, Any]]]:
        added = []
        for index, raw in enumerate(entries):
            if index >= MAX_RECON_ASSETS:
                diagnostics.append(_diag("PROVIDER_TRUNCATED", f"provider output limited to {MAX_RECON_ASSETS} entries", "provider")); break
            field = f"{label}[{index}]"
            extracted = _extract_candidate(raw, field, diagnostics)
            if extracted is not None:
                candidate = _validated_candidate(extracted[0], extracted[1], extracted[2], source, extracted[3], field,
                                                 normalized_scope, normalized_allowlist, diagnostics)
                if candidate is not None: added.append(candidate)
        return added
    candidates.extend(add_entries("declared", declared_assets or [], "declared_assets"))
    if provider is not None:
        try: provided: Any = provider(normalized_scope, depth)
        except Exception as error:
            diagnostics.append(_diag("PROVIDER_ERROR", f"provider raised {type(error).__name__}; continuing without provider data", "provider")); provided = []
        if provided is None: provided = []
        if isinstance(provided, (str, bytes, Mapping)) or not isinstance(provided, Iterable):
            diagnostics.append(_diag("PROVIDER_INVALID", "provider must return an iterable of candidates", "provider")); provided = []
        entries = add_entries("provider", list(provided), "provider")
        entries.sort(key=lambda item: (item[0], item[1], item[2], tuple(sorted((k, repr(v)) for k, v in item[4].items()))))
        candidates.extend(entries)
    merged: dict[str, dict[str, Any]] = {}
    duplicates = 0
    for host, kind, item_depth, source, metadata in candidates:
        if not _in_scope(host, normalized_scope):
            diagnostics.append(_diag("CANDIDATE_OUT_OF_SCOPE", "candidate rejected after scope validation", source, host)); continue
        if item_depth > depth:
            diagnostics.append(_diag("CANDIDATE_DEPTH_EXCEEDED", f"candidate depth {item_depth} exceeds requested depth {depth}", source, host)); continue
        existing = merged.get(host)
        if existing is None: merged[host] = _asset_record(host, kind, item_depth, source, metadata, normalized_scope); continue
        duplicates += 1
        combined = {**existing["metadata"], **metadata}
        if (item_depth, _SOURCE_PRIORITY[source]) < (existing["depth"], _SOURCE_PRIORITY[existing["source"]]):
            merged[host] = _asset_record(host, kind, item_depth, source, combined, normalized_scope)
        else: existing["metadata"] = combined
    ordered = sorted(merged.values(), key=lambda item: item["asset"])
    if len(ordered) > MAX_RECON_ASSETS:
        ordered = ordered[:MAX_RECON_ASSETS]; diagnostics.append(_diag("ASSET_LIMIT_REACHED", f"result truncated to {MAX_RECON_ASSETS} assets", "assets"))
    diagnostic_dicts = sorted(diagnostics, key=lambda d: (d["code"], d["field"], d["asset"], d["message"]))
    assets = [{**asset, "metadata": dict(sorted(asset["metadata"].items()))} for asset in ordered]
    return {"scope": normalized_scope, "depth": depth, "assets": assets, "skipped": skipped, "diagnostics": diagnostic_dicts,
            "stats": {"candidates": len(candidates), "assets": len(assets), "duplicates": duplicates, "skipped": len(skipped), "diagnostics": len(diagnostic_dicts)}}


def _validate_overrides(rules: Mapping[str, str] | None) -> dict[str, str]:
    if rules is None: return {}
    if not isinstance(rules, Mapping): raise AnalysisError("rules must be a mapping of kind or rule id to severity")
    normalized: dict[str, str] = {}
    for key, value in rules.items():
        if not isinstance(key, str) or not key.strip(): raise AnalysisError("rules keys must be non-empty strings")
        name = key.strip(); canonical = name if name.isupper() else name.lower()
        if name.isupper() and name not in RULE_IDS: raise AnalysisError(f"unknown rule id in rules: {name}")
        if not name.isupper() and not _KIND_RE.match(canonical): raise AnalysisError(f"invalid rule or kind key in rules: {key}")
        if not isinstance(value, str) or value.strip().lower() not in VALID_SEVERITIES:
            raise AnalysisError(f"rules[{name}] must be one of: {', '.join(SEVERITY_ORDER)}")
        normalized[canonical] = value.strip().lower()
    return normalized


def _hit(rule_id: str, title: str, severity: str, confidence: float, *evidence: str) -> dict[str, Any]:
    return {"rule_id": rule_id, "title": title, "severity": severity, "confidence": confidence, "evidence": evidence}


def _detect_hits(entry: dict[str, Any]) -> list[dict[str, Any]]:
    kind, depth, source, labels, meta = entry["kind"], entry["depth"], entry["source"], entry["labels"], entry["metadata"]
    hits = [_hit(BASE_RULE_ID, {"host": "Apex host discovered", "subdomain": "Subdomain discovered"}.get(kind, "Asset discovered"),
                 DEFAULT_SEVERITY.get(kind, "info"), 0.5, f"discovered via {source} at depth {depth}")]
    for rule_id, title, severity, conf, label_set, reason in (
            (ADMIN_RULE_ID, "Sensitive administrative label", "high", 0.75, ADMIN_LABELS, "is administrative or internal"),
            (NONPROD_RULE_ID, "Non-production environment label", "medium", 0.65, NONPROD_LABELS, "indicates a non-production environment")):
        matched = sorted(set(labels) & label_set)
        if matched: hits.append(_hit(rule_id, title, severity, conf, *(f"subdomain label '{label}' {reason}" for label in matched)))
    if depth >= 3: hits.append(_hit(DEEP_RULE_ID, "Deep asset discovery", "medium", 0.55, f"discovery depth {depth} meets or exceeds threshold 3"))
    if meta.get("tls_expired") is True: hits.append(_hit(TLS_EXPIRED_RULE_ID, "Expired TLS certificate", "high", 0.9, "metadata reports an expired TLS certificate"))
    elif meta.get("tls_enabled") is False or meta.get("tls") is False: hits.append(_hit(TLS_DISABLED_RULE_ID, "TLS disabled", "medium", 0.75, "metadata reports TLS is disabled"))
    raw_ports = meta.get("ports") if isinstance(meta.get("ports"), (list, tuple)) else []
    ports = sorted({p for p in raw_ports if isinstance(p, int) and not isinstance(p, bool) and p in SENSITIVE_PORTS})
    if ports:
        hits.append(_hit(PORT_RULE_ID, "Sensitive network port exposed", "high" if any(SENSITIVE_PORTS[p][1] == "high" for p in ports) else "medium", 0.8,
                         *(f"port {p} exposed ({SENSITIVE_PORTS[p][0]})" for p in ports)))
    status = meta.get("technology_status")
    if meta.get("eol") is True or meta.get("end_of_life") is True or (isinstance(status, str) and status.strip().lower() == "eol"):
        hits.append(_hit(EOL_RULE_ID, "End-of-life technology", "high", 0.7, "metadata reports an end-of-life technology"))
    return hits


def reference_analyze(assets: Sequence[Mapping[str, Any]], rules: Mapping[str, str] | None = None, *,
                      scope: str | None = None, min_confidence: float = 0.0) -> dict[str, Any]:
    """Analyze asset records using the Analyzer contract deterministically."""
    if isinstance(assets, (str, bytes, Mapping)) or not isinstance(assets, Sequence): raise AnalysisError("assets must be a list or tuple of asset mappings")
    if len(assets) > MAX_ANALYZE_ASSETS: raise AnalysisError(f"assets must contain at most {MAX_ANALYZE_ASSETS} entries")
    overrides = _validate_overrides(rules)
    if scope is not None and not isinstance(scope, str): raise AnalysisError("scope must be a string")
    normalized_scope = _norm_host(scope, AnalysisError) if scope is not None else None
    if isinstance(min_confidence, bool) or not isinstance(min_confidence, (int, float)): raise AnalysisError("min_confidence must be a number between 0.0 and 1.0")
    threshold = float(min_confidence)
    if not 0.0 <= threshold <= 1.0: raise AnalysisError("min_confidence must be between 0.0 and 1.0")
    diagnostics: list[dict[str, str]] = []
    candidates: dict[str, dict[str, Any]] = {}
    duplicates = filtered = 0
    for index, raw in enumerate(assets):
        field = f"assets[{index}]"
        if not isinstance(raw, Mapping) or not isinstance(raw.get("asset"), str) or not raw["asset"].strip():
            diagnostics.append(_diag("ASSET_INVALID", "asset record needs a non-empty asset string", field)); continue
        try: name = _norm_host(raw["asset"], AnalysisError)
        except AnalysisError:
            diagnostics.append(_diag("ASSET_INVALID", "asset name is not a valid host name", field)); continue
        if normalized_scope is not None and not _in_scope(name, normalized_scope):
            filtered += 1; diagnostics.append(_diag("ASSET_OUT_OF_SCOPE", f"asset dropped because it is outside scope {normalized_scope}", field, name)); continue
        raw_kind = raw.get("kind", "host")
        if isinstance(raw_kind, str) and _KIND_RE.match(raw_kind.strip().lower()): kind = raw_kind.strip().lower()
        else: kind = "host"; diagnostics.append(_diag("ASSET_KIND_INVALID", "kind invalid; defaulted to host", field, name))
        raw_depth = raw.get("depth", 1)
        item_depth = raw_depth if isinstance(raw_depth, int) and not isinstance(raw_depth, bool) and raw_depth >= 1 else 1
        if item_depth != raw_depth: diagnostics.append(_diag("ASSET_DEPTH_INVALID", "depth invalid; defaulted to 1", field, name))
        raw_source = raw.get("source", "unknown")
        source = raw_source.strip().lower()[:32] if isinstance(raw_source, str) and raw_source.strip() else "unknown"
        raw_labels = raw.get("labels")
        explicit = [item.strip().lower() for item in raw_labels if isinstance(item, str) and item.strip()
                    and _LABEL_RE.match(item.strip().lower())] if isinstance(raw_labels, (list, tuple)) else []
        if raw_labels is not None and not isinstance(raw_labels, (list, tuple)):
            diagnostics.append(_diag("ASSET_LABELS_INVALID", "labels must be a list of strings; ignored", field, name))
        host_labels = [] if normalized_scope is not None and name == normalized_scope else (
            name[: -(len(normalized_scope) + 1)].split(".") if normalized_scope is not None and _in_scope(name, normalized_scope)
            else name.split(".")[:-2])
        labels = tuple(sorted(set(host_labels) | set(explicit)))[:32]
        raw_meta = raw.get("metadata"); metadata = dict(raw_meta) if isinstance(raw_meta, Mapping) else {}
        if raw_meta is not None and not isinstance(raw_meta, Mapping):
            diagnostics.append(_diag("ASSET_METADATA_INVALID", "metadata must be a mapping; ignored", field, name))
        entry = {"asset": name, "kind": kind, "depth": item_depth, "source": source, "labels": labels, "metadata": metadata}
        existing = candidates.get(name)
        if existing is None: candidates[name] = entry
        else:
            duplicates += 1; existing["labels"] = tuple(sorted(set(existing["labels"]) | set(labels))); existing["metadata"] = {**metadata, **existing["metadata"]}
    findings: list[dict[str, Any]] = []
    for name in sorted(candidates):
        entry = candidates[name]
        for hit in _detect_hits(entry):
            severity = overrides.get(hit["rule_id"], overrides.get(entry["kind"], hit["severity"]))
            confidence = round(min(1.0, max(0.0, float(hit["confidence"]))), 2)
            evidence = tuple(sorted({item for item in hit["evidence"] if item})[:MAX_EVIDENCE])
            if confidence < threshold or not evidence: continue
            findings.append({"id": f"{hit['rule_id']}:{name}", "asset": name, "kind": entry["kind"], "rule_id": hit["rule_id"],
                             "title": hit["title"], "severity": severity, "confidence": confidence, "evidence": list(evidence),
                             "depth": entry["depth"], "source": entry["source"]})
    findings.sort(key=lambda item: (SEVERITY_RANK[item["severity"]], -item["confidence"], item["asset"], item["rule_id"]))
    counts = {level: sum(1 for item in findings if item["severity"] == level) for level in SEVERITY_ORDER}
    by_rule: dict[str, int] = {}
    for finding in findings: by_rule[finding["rule_id"]] = by_rule.get(finding["rule_id"], 0) + 1
    diagnostic_dicts = sorted(diagnostics, key=lambda d: (d["code"], d["field"], d["asset"], d["message"]))
    return {"findings": findings, "summary": {**counts, "total": len(findings)}, "by_rule": dict(sorted(by_rule.items())),
            "diagnostics": diagnostic_dicts, "scope": normalized_scope, "assets_analyzed": len(candidates),
            "duplicates_removed": duplicates, "filtered_out_of_scope": filtered, "min_confidence": threshold}
```

```python
def _redact_text(value: str) -> tuple[str, int]:
    text, total = value, 0
    for pattern, replacement in _REDACTION_RULES:
        text, count = pattern.subn(replacement, text); total += count
    return text, total


def _clean_text(value: str, limit: int = 500) -> str:
    text = " ".join(_CONTROL_RE.sub(" ", value).split())
    return text if len(text) <= limit else text[: max(1, limit - 3)].rstrip() + "..."


def _render_field(raw: Any, field: str, limit: int, redact: bool) -> tuple[str, int]:
    if not isinstance(raw, str): raise ReportValidationError(f"{field} must be a string")
    redacted, count = _redact_text(raw) if redact else (raw, 0)
    return _clean_text(redacted, limit), count


def _normalize_finding(raw: Any, index: int, redact: bool) -> tuple[dict[str, Any], int]:
    prefix = f"findings[{index}]"
    if not isinstance(raw, Mapping): raise ReportValidationError(f"{prefix} must be a mapping")
    raw_severity = raw.get("severity", "info")
    if not isinstance(raw_severity, str) or raw_severity.strip().lower() not in VALID_SEVERITIES:
        raise ReportValidationError(f"{prefix}.severity must be one of: {', '.join(SEVERITY_ORDER)}")
    severity = raw_severity.strip().lower(); redactions = 0
    def text(key: str, default: str, limit: int, fallback: str = "", lower: bool = False) -> str:
        nonlocal redactions
        value = raw.get(key, default)
        if not isinstance(value if value is not None else default, str): raise ReportValidationError(f"{prefix}.{key} must be a string")
        rendered, count = _render_field(default if value is None else value, f"{prefix}.{key}", limit, redact)
        redactions += count
        rendered = rendered.lower() if lower else rendered
        return rendered or fallback
    asset = text("asset", "", 253)
    if not asset: raise ReportValidationError(f"{prefix}.asset must be a non-empty string")
    default_title = f"{severity.capitalize()} finding"
    title = text("title", default_title, 160, default_title)
    rule_id = text("rule_id", "UNSPECIFIED", 80, "UNSPECIFIED")
    kind = text("kind", "unknown", 32, "unknown", True)
    source = text("source", "unknown", 32, "unknown", True)
    raw_confidence = raw.get("confidence", 0.5)
    if isinstance(raw_confidence, bool) or not isinstance(raw_confidence, (int, float)) or not 0.0 <= float(raw_confidence) <= 1.0:
        raise ReportValidationError(f"{prefix}.confidence must be a number from 0.0 to 1.0")
    raw_depth = raw.get("depth", 1)
    if isinstance(raw_depth, bool) or not isinstance(raw_depth, int) or raw_depth < 1: raise ReportValidationError(f"{prefix}.depth must be a positive integer")
    raw_evidence = raw.get("evidence", [])
    if raw_evidence is None: raw_evidence = []
    if not isinstance(raw_evidence, (list, tuple)): raise ReportValidationError(f"{prefix}.evidence must be a list of strings")
    evidence: list[str] = []
    for entry in raw_evidence:
        if not isinstance(entry, str): raise ReportValidationError(f"{prefix}.evidence must contain strings")
        redacted, count = _redact_text(entry) if redact else (entry, 0); redactions += count
        cleaned = _clean_text(redacted)
        if cleaned and cleaned not in evidence:
            evidence.append(cleaned)
            if len(evidence) >= MAX_EVIDENCE: break
    return {"asset": asset, "kind": kind, "rule_id": rule_id, "title": title, "severity": severity,
            "confidence": round(float(raw_confidence), 2), "evidence": evidence, "depth": raw_depth, "source": source}, redactions


def _render_markdown(title: str, generated_at: str | None, redactions: int, counts: Mapping[str, int],
                     total: int, findings: Sequence[Mapping[str, Any]]) -> str:
    lines = [f"# {title}", ""]
    if generated_at is not None: lines += [f"Generated: {generated_at}", ""]
    if redactions: lines += [f"Redactions applied: {redactions}", ""]
    lines += ["## Summary", "", "| Severity | Count |", "|----------|-------|"]
    lines += [f"| {level.capitalize()} | {counts[level]} |" for level in SEVERITY_ORDER]
    lines += [f"| **Total** | **{total}** |", "", "## Findings", ""]
    if not findings: lines += ["No findings were reported.", ""]
    for index, finding in enumerate(findings, start=1):
        lines += [f"### {index}. [{str(finding['severity']).upper()}] {finding['title']}", "",
                  f"- **Asset:** `{str(finding['asset']).replace('`', chr(39))}`", f"- **Rule:** `{str(finding['rule_id']).replace('`', chr(39))}`",
                  f"- **Severity:** {finding['severity']}", f"- **Confidence:** {finding['confidence']:.2f}",
                  f"- **Kind:** {finding['kind']}", f"- **Depth:** {finding['depth']}", "- **Evidence:**"]
        lines += [f"  - {entry}" for entry in finding["evidence"]] or ["  - No evidence recorded."]
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def reference_report(findings: Sequence[Mapping[str, Any]], title: str = "Security Report", *,
                     generated_at: str | None = None, redact: bool = True) -> dict[str, Any]:
    """Render ranked findings using the Reporter contract deterministically."""
    if isinstance(findings, (str, bytes, Mapping)) or not isinstance(findings, Sequence): raise ReportValidationError("findings must be a list or tuple of mappings")
    if len(findings) > MAX_FINDINGS: raise ReportValidationError(f"findings must contain at most {MAX_FINDINGS} entries")
    if not isinstance(redact, bool): raise ReportValidationError("redact must be a boolean")
    if not isinstance(title, str) or not title.strip(): raise ReportValidationError("title must be a non-empty string")
    title_text, title_count = _redact_text(title.strip()) if redact else (title.strip(), 0)
    clean_title = _clean_text(title_text, 120)
    if not clean_title: raise ReportValidationError("title must not be empty after cleaning")
    if generated_at is not None:
        if not isinstance(generated_at, str) or not generated_at.strip(): raise ReportValidationError("generated_at must be a non-empty string or None")
        generated_at = generated_at.strip()
        if len(generated_at) > 64 or not _TIMESTAMP_RE.match(generated_at):
            raise ReportValidationError("generated_at contains unsupported characters or exceeds 64 characters")
    redactions = title_count; normalized: list[tuple[int, dict[str, Any]]] = []
    for index, raw in enumerate(findings):
        item, count = _normalize_finding(raw, index, redact); redactions += count; normalized.append((index, item))
    normalized.sort(key=lambda pair: (SEVERITY_RANK[pair[1]["severity"]], -pair[1]["confidence"], pair[1]["asset"], pair[1]["rule_id"], pair[0]))
    ordered = [item for _, item in normalized]
    counts = {level: 0 for level in SEVERITY_ORDER}
    for item in ordered: counts[item["severity"]] += 1
    total = len(ordered)
    if sum(counts.values()) != total: raise ReportValidationError("severity counts do not match rendered findings")
    diagnostics: list[dict[str, str]] = []
    if total == 0: diagnostics.append({"code": "REPORT_EMPTY", "message": "No findings were supplied.", "severity": "info"})
    if redactions > 0: diagnostics.append({"code": "REPORT_REDACTED", "message": f"{redactions} sensitive value(s) were redacted.", "severity": "info"})
    diagnostics.sort(key=lambda item: item["code"])
    body = _render_markdown(clean_title, generated_at, redactions, counts, total, ordered)
    document = {"schema": REPORT_SCHEMA, "title": clean_title, "generated_at": generated_at, "counts": counts,
                "total": total, "findings": ordered, "redactions": redactions, "diagnostics": diagnostics}
    return {"schema": REPORT_SCHEMA, "title": clean_title, "generated_at": generated_at, "counts": counts, "total": total,
            "findings": ordered, "body": body, "json": json.dumps(document, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            "redactions": redactions, "diagnostics": diagnostics}


def _scenario_defaults(scope_value: Any) -> dict[str, Any]:
    apex = _validate_scope(scope_value)
    return {"scope": apex, "depth": DEFAULT_DEPTH, "seeds": [f"api.{apex}", f"admin.dev.{apex}", "outside.invalid"],
            "declared_assets": [{"asset": apex, "kind": "host", "depth": 1, "metadata": {"tls": True}},
                                {"asset": f"db.{apex}", "kind": "subdomain", "depth": 2, "metadata": {"ports": [5432], "tls_expired": True}},
                                {"asset": f"legacy.deep.{apex}", "kind": "subdomain", "depth": 3, "metadata": {"tls": False, "eol": True}}],
            "allowlist": None, "rules": None, "min_confidence": 0.0, "report_title": DEFAULT_REPORT_TITLE,
            "generated_at": None, "redact": True, "strict": False}


def _scenario_options(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    if payload is None: raw: dict[str, Any] = {}
    elif isinstance(payload, Mapping): raw = dict(payload)
    else: raise SystemError("INVALID_PAYLOAD: payload must be an object")
    unknown = sorted(set(raw) - ALLOWED_DEMO_KEYS)
    if unknown: raise SystemError(f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}")
    return {**_scenario_defaults(raw.get("scope", DEFAULT_SCOPE)), **raw}


def simulate_scenario(payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic authorized reconnaissance pipeline across all modules."""
    options = _scenario_options(payload)
    discovery = reference_discover(options["scope"], options["depth"], seeds=options["seeds"], declared_assets=options["declared_assets"],
                                   allowlist=options["allowlist"], strict=options["strict"])
    analysis = reference_analyze(discovery["assets"], options["rules"], scope=discovery["scope"], min_confidence=options["min_confidence"])
    report_result = reference_report(analysis["findings"], options["report_title"], generated_at=options["generated_at"], redact=options["redact"])
    trace = [{"step": 1, "module": "recon", "capability": "discover", "status": "ok", "assets": len(discovery["assets"]),
              "skipped": len(discovery["skipped"]), "diagnostics": len(discovery["diagnostics"])},
             {"step": 2, "module": "analyzer", "capability": "analyze", "status": "ok", "assets_analyzed": analysis["assets_analyzed"],
              "findings": analysis["summary"]["total"], "diagnostics": len(analysis["diagnostics"])},
             {"step": 3, "module": "reporter", "capability": "report", "status": "ok", "total": report_result["total"],
              "redactions": report_result["redactions"], "schema": report_result["schema"]}]
    summary = {"scope": discovery["scope"], "depth": discovery["depth"], "assets": len(discovery["assets"]), "skipped": len(discovery["skipped"]),
               "findings": analysis["summary"]["total"], "severity_counts": {level: report_result["counts"][level] for level in SEVERITY_ORDER},
               "report_schema": report_result["schema"], "report_total": report_result["total"], "redactions": report_result["redactions"]}
    return {"status": "ok", "scope": discovery["scope"], "depth": discovery["depth"], "recon": discovery, "analyze": analysis,
            "report": report_result, "summary": summary, "trace": trace}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order),
                              "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges],
                              "dependencies": {k: list(v) for k, v in report.dependencies.items()},
                              "diagnostics": [item.to_dict() for item in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update(status="error", reason="invalid payload", errors=errors + ["INVALID_PAYLOAD: payload must be an object"]); return result
    options = dict(payload or {})
    unknown = sorted(set(options) - ALLOWED_DEMO_KEYS)
    if unknown:
        result.update(status="error", reason="unknown payload keys", errors=errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]); return result
    try: outcome = simulate_scenario(options)
    except (SystemError, TypeError, ValueError) as exc:
        result.update(status="error", reason="invalid demo scenario", error_type=type(exc).__name__, errors=errors + [f"INVALID_SCENARIO: {exc}"]); return result
    result.update(status=outcome["status"], result=outcome, summary=outcome["summary"], trace=outcome["trace"])
    return result
```

## Tests

### Input

```yaml
mode: demo
scope: example.com
depth: 3
seeds: [api.example.com, admin.dev.example.com, outside.invalid]
```

### Expected

```yaml
status: ok
module_count: 3
order: [recon, analyzer, reporter]
summary: {assets: 5, findings: 13}
```

```python
from contextlib import contextmanager


@contextmanager
def _raises(expected: type[BaseException]):
    try: yield
    except expected: return
    raise AssertionError(f"expected {expected.__name__} to be raised")


def test_composition_registry_and_order() -> None:
    report = validate_composition()
    assert report.ok and report.status == "ok"
    assert report.modules == MODULES == ("recon", "analyzer", "reporter") and report.order == ("recon", "analyzer", "reporter")
    assert report.edges == (("recon", "analyzer"), ("analyzer", "reporter")) and report.capabilities == CAPABILITIES
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities) and set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert tuple((s.id, s.name) for s in MODULE_SPECS) == (("recon", "Recon"), ("analyzer", "Analyzer"), ("reporter", "Reporter"))
    assert tuple(c for s in MODULE_SPECS for c in s.capabilities) == ("discover", "analyze", "report")
    assert report.dependencies == {"recon": (), "analyzer": ("recon",), "reporter": ("analyzer",)}
    assert all(s.contract and s.inputs and s.outputs and s.guarantees for s in MODULE_SPECS)
    assert inventory()["capabilities"] == {"analyze": ["analyzer"], "discover": ["recon"], "report": ["reporter"]}


def test_registry_and_graph_failure_modes() -> None:
    assert "DUPLICATE_MODULE_ID" in {d.code for d in validate_registry(MODULE_SPECS + (MODULE_SPECS[0],))}
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(
        MODULE_SPECS + (ModuleSpec("extra", "Extra", "module", "c", ("discover",), ("i",), ("o",), ("g",)),))}
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry((ModuleSpec("extra", "Extra", "module", "c", ("validate",), ("i",), ("o",), ("g",)),))}
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry((ModuleSpec("extra", "Extra", "module", "c", ("dup", "dup"), ("i",), ("o",), ("g",)),))}
    assert {"EMPTY_MODULE_NAME", "EMPTY_MODULE_TYPE", "EMPTY_CONTRACT", "EMPTY_CAPABILITIES", "EMPTY_INPUTS", "EMPTY_OUTPUTS", "MISSING_GUARANTEES"} <= {
        d.code for d in validate_registry((ModuleSpec("blank", "", "", "", (), (), (), ()),))}
    assert "EMPTY_MODULE_ID" in {d.code for d in validate_registry((ModuleSpec("", "X", "module", "c", ("c1",), ("i",), ("o",), ("g",)),))}
    assert "UNKNOWN_REQUIREMENT" in {d.code for d in validate_registry((ModuleSpec("solo", "Solo", "module", "c", ("s1",), ("i",), ("o",), ("g",), requires=("missing",)),))}
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry((ModuleSpec("solo", "Solo", "module", "c", ("s1",), ("i",), ("o",), ("g",), requires=("solo",)),))}
    assert "INVALID_MODULE_VERSION" in {d.code for d in validate_registry((ModuleSpec("solo", "Solo", "module", "c", ("s1",), ("i",), ("o",), ("g",), version="2.0"),))}
    edge_codes = {d.code for d in validate_edges((("a", "missing"), ("missing", "b"), ("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET", "SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    a = ModuleSpec("a", "A", "module", "c", ("a1",), ("i",), ("o",), ("g",), requires=("b",))
    b = ModuleSpec("b", "B", "module", "c", ("b1",), ("i",), ("o",), ("g",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == () and any(d.code == "MODULE_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = [d.code for d in report.diagnostics]
    assert not report.ok and "DANGLING_EDGE_TARGET" in codes and codes.count("MODULE_CYCLE") == 1
    c = ModuleSpec("c", "C", "module", "c", ("c1",), ("i",), ("o",), ("g",))
    d = ModuleSpec("d", "D", "module", "c", ("d1",), ("i",), ("o",), ("g",))
    edge_cycle = validate_composition((c, d), (("c", "d"), ("d", "c")))
    assert not edge_cycle.ok and any(x.code == "MODULE_CYCLE" for x in edge_cycle.diagnostics)
    ordered, shuffled_diags = topological_order((MODULE_SPECS[2], MODULE_SPECS[0], MODULE_SPECS[1]))
    assert ordered == ("recon", "analyzer", "reporter") and shuffled_diags == []


def test_validate_and_inventory_modes() -> None:
    report = inventory()
    assert report["count"] == 3 and report["order"] == list(MODULES)
    assert report["edges"] == [["recon", "analyzer"], ["analyzer", "reporter"]] and report["system_capabilities"] == list(SYSTEM_CAPABILITIES)
    assert [m["id"] for m in report["modules"]] == list(MODULES) and all(m["guarantees"] for m in report["modules"])
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate" and validated["inventory"]["count"] == 3
    assert validated["modules"] == list(MODULES)
    inv_mode = run_system("inventory")
    assert inv_mode["status"] == "ok" and inv_mode["mode"] == "inventory" and inv_mode["inventory"]["capabilities"]["report"] == ["reporter"]


def test_demo_default_options_and_redaction() -> None:
    first, second = run_system("demo"), run_system("demo")
    assert first == second and first["status"] == "ok" and first["mode"] == "demo"
    outcome = first["result"]
    assert outcome["status"] == "ok" and outcome["scope"] == "example.com" and outcome["depth"] == 3
    discovery, analysis, report_result = outcome["recon"], outcome["analyze"], outcome["report"]
    assets = [item["asset"] for item in discovery["assets"]]
    assert assets == ["admin.dev.example.com", "api.example.com", "db.example.com", "example.com", "legacy.deep.example.com"]
    assert discovery["skipped"] == ["outside.invalid"] and any(d["code"] == "SEED_OUT_OF_SCOPE" for d in discovery["diagnostics"])
    assert all(a == "example.com" or a.endswith(".example.com") for a in assets) and analysis["summary"]["total"] == 13
    assert (analysis["summary"]["high"], analysis["summary"]["medium"], analysis["summary"]["low"]) == (5, 4, 4)
    assert all(f["evidence"] for f in analysis["findings"])
    assert [SEVERITY_RANK[f["severity"]] for f in analysis["findings"]] == sorted(SEVERITY_RANK[f["severity"]] for f in analysis["findings"])
    assert report_result["schema"] == REPORT_SCHEMA and report_result["total"] == 13
    assert report_result["body"].startswith("# Authorized Security Assessment\n") and report_result["body"].endswith("\n")
    assert report_result["counts"] == {level: analysis["summary"][level] for level in SEVERITY_ORDER}
    parsed = json.loads(report_result["json"])
    assert parsed["schema"] == REPORT_SCHEMA and parsed["total"] == 13 and parsed["findings"] == report_result["findings"]
    assert first["summary"]["findings"] == 13 and first["summary"]["assets"] == 5
    assert [s["module"] for s in first["trace"]] == ["recon", "analyzer", "reporter"]
    assert [s["step"] for s in first["trace"]] == [1, 2, 3] and all(s["status"] == "ok" for s in first["trace"])
    scoped = run_system("demo", {"scope": "Example.ORG.", "min_confidence": 0.7, "report_title": "Scoped Review"})
    assert scoped["status"] == "ok" and scoped["result"]["scope"] == "example.org"
    assert [i["asset"] for i in scoped["result"]["recon"]["assets"]] == ["admin.dev.example.org", "api.example.org", "db.example.org", "example.org", "legacy.deep.example.org"]
    assert all(f["confidence"] >= 0.7 for f in scoped["result"]["analyze"]["findings"]) and scoped["result"]["report"]["body"].startswith("# Scoped Review\n")
    redacted = run_system("demo", {"report_title": "Review api_key=abc123", "declared_assets": [], "seeds": ["api.example.com"]})
    assert redacted["status"] == "ok" and redacted["result"]["report"]["redactions"] >= 1
    assert "abc123" not in json.dumps(redacted, sort_keys=True) and "[REDACTED]" in redacted["result"]["report"]["body"]
    raw = run_system("demo", {"report_title": "Review api_key=abc123", "redact": False, "declared_assets": [], "seeds": ["api.example.com"]})
    assert raw["result"]["report"]["redactions"] == 0 and "api_key=abc123" in raw["result"]["report"]["body"]


def test_demo_errors_and_reference_handlers() -> None:
    with _raises(ValueError): run_system("deploy")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error" and bad_payload["reason"] == "invalid payload" and any(e.startswith("INVALID_PAYLOAD:") for e in bad_payload["errors"])
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and bad_keys["reason"] == "unknown payload keys" and "nope" in bad_keys["errors"][0]
    bad_scope = run_system("demo", {"scope": "https://example.com"})
    assert bad_scope["status"] == "error" and bad_scope["reason"] == "invalid demo scenario"
    assert bad_scope["error_type"] == "OutOfScopeError" and bad_scope["errors"][0].startswith("INVALID_SCENARIO:")
    assert run_system("demo", {"depth": 0})["errors"][0].startswith("INVALID_SCENARIO:")
    strict = run_system("demo", {"strict": True})
    assert strict["status"] == "error" and any("outside authorized scope" in e for e in strict["errors"])
    assert run_system("demo", {"rules": {"ASSET-UNKNOWN": "high"}})["error_type"] == "AnalysisError"
    assert run_system("demo", {"report_title": "   "})["error_type"] == "ReportValidationError"
    with _raises(SystemError): simulate_scenario({"nope": 1})
    outside = reference_discover("example.com", seeds=["evil.test", "api.example.com"], allowlist=["api.example.com"])
    assert outside["skipped"] == ["evil.test"] and [i["asset"] for i in outside["assets"]] == ["api.example.com", "example.com"]
    with _raises(OutOfScopeError): reference_discover("example.com", seeds=["evil.test"], strict=True)

    def broken(scope: str, depth: int) -> list[str]: raise RuntimeError("secret-ish internal message")

    provider_result = reference_discover("example.com", provider=broken)
    assert [i["asset"] for i in provider_result["assets"]] == ["example.com"]
    assert any(d["code"] == "PROVIDER_ERROR" and "secret-ish" not in d["message"] for d in provider_result["diagnostics"])
    analysis = reference_analyze([{"asset": "admin.example.com", "kind": "subdomain", "depth": 2}, {"asset": "evil.test", "kind": "subdomain"}], scope="example.com")
    assert any(d["code"] == "ASSET_OUT_OF_SCOPE" for d in analysis["diagnostics"]) and analysis["filtered_out_of_scope"] == 1
    by_rule = {f["rule_id"]: f for f in analysis["findings"]}
    assert by_rule[ADMIN_RULE_ID]["severity"] == "high" and by_rule[ADMIN_RULE_ID]["evidence"]
    with _raises(AnalysisError): reference_analyze([], rules={"host": "urgent"})
    secret_report = reference_report([{"asset": "example.com", "severity": "high", "title": "token=xyz789", "evidence": ["password: hunter2"]}])
    assert "xyz789" not in secret_report["body"] and "hunter2" not in secret_report["json"] and secret_report["redactions"] >= 2
    with _raises(ReportValidationError): reference_report([{"asset": "example.com", "severity": "urgent"}])
```

## Examples

```python
result = run_system("demo")
print(result["status"], result["summary"]["assets"], result["summary"]["findings"])
print(result["result"]["report"]["counts"])
print([step["module"] for step in result["trace"]])
```

```text
ok 5 13
{'critical': 0, 'high': 5, 'medium': 4, 'low': 4, 'info': 0}
['recon', 'analyzer', 'reporter']
```

```python
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
print(inventory_report["capabilities"])
```

```text
3 ['recon', 'analyzer', 'reporter']
{'analyze': ['analyzer'], 'discover': ['recon'], 'report': ['reporter']}
```

## Conformance

- [ ] Frontmatter declares `id: system`, `type: system`, version `2.0.0`, and dependencies `recon`, `analyzer`, `reporter` at `>=2.0.0`.
- [ ] System capabilities are exactly `compose`, `inventory`, `orchestrate`, and `validate`.
- [ ] Registry ids, names, and capabilities match module frontmatter: `recon`/`discover`, `analyzer`/`analyze`, `reporter`/`report`.
- [ ] Descriptors declare contracts, inputs, outputs, guarantees, and requirements.
- [ ] Duplicate ids, duplicate local capabilities, capability conflicts, reserved claims, empty fields, and invalid versions are diagnosed.
- [ ] Unknown and self requirements plus dangling, self, duplicate, and malformed edges are diagnosed.
- [ ] Cycles produce `MODULE_CYCLE` once plus `UNORDERED_MODULE`; order is deterministic `recon -> analyzer -> reporter`.
- [ ] `inventory()`, `validate`, and `inventory` modes expose structured composition, ownership, and metadata.
- [ ] `demo` runs all three reference handlers in order, refuses out-of-scope seeds, and exposes `result`, `summary`, and `trace`.
- [ ] Reports are deterministic, redact credentials by default, and honor `redact=False`.
- [ ] Unknown modes raise `SystemError`; invalid payloads and scenarios return structured errors with `error_type`.
- [ ] Every mode is offline and side-effect free: no network, filesystem, process, clock, or random access.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice or reserved | `CAPABILITY_CONFLICT` | Keep ownership unique and avoid system capabilities |
| Invalid module version | `INVALID_MODULE_VERSION` | Use stable `MAJOR.MINOR.PATCH` |
| Empty descriptor field | `EMPTY_*`, `MISSING_GUARANTEES` | Fill all required descriptor metadata |
| Duplicate capability or requirement | `DUPLICATE_LOCAL_CAPABILITY`, `DUPLICATE_REQUIREMENT` | Remove repeated entries |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT` | Declare the module or fix the reference |
| Dangling, self, duplicate, or malformed edge | `DANGLING_EDGE_*`, `SELF_EDGE`, `DUPLICATE_EDGE`, `MALFORMED_EDGE` | Correct the edge list |
| Requirement or edge cycle | `MODULE_CYCLE`, `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Unknown mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid payload shape or unknown keys | `INVALID_PAYLOAD` | Pass an object using documented demo keys |
| Invalid scope, depth, seeds, rules, threshold, or title | `INVALID_SCENARIO` with `error_type` | Fix the scenario to match handler contracts |
| Out-of-scope seed in strict mode | `OutOfScopeError` | Remove the seed or widen the authorized scope |
| Provider failure or malformed candidate | `PROVIDER_ERROR`, `CANDIDATE_INVALID` | Fix the stub or candidate, or adjust depth and metadata |

## Quick Reference

- Constants: `MODULES`, `MODULE_SPECS`, `EDGES`, `SYSTEM_CAPABILITIES`, `MODULE_CAPABILITIES`, `CAPABILITIES`.
- Models: `ModuleSpec`, `Diagnostic`, `CompositionReport`; errors: `SystemError`, `OutOfScopeError`, `AnalysisError`, `ReportValidationError`.
- Functions: `validate_registry()`, `validate_edges()`, `topological_order()`, `validate_composition()`, `inventory()`.
- Handlers: `reference_discover()`, `reference_analyze()`, `reference_report()`; demo: `simulate_scenario()`, `run_system()`.
- Modes: `validate`, `inventory`, `demo`; default `example.com` scenario yields 5 assets and 13 findings (5 high, 4 medium, 4 low).
- Chain: `recon -> analyzer -> reporter`; system capabilities: `compose`, `inventory`, `orchestrate`, `validate`.

## Related Modules

- [Recon](./modules/recon.mam)
- [Analyzer](./modules/analyzer.mam)
- [Reporter](./modules/reporter.mam)

## References

- [Security System README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM system composition specification](../../../spec/SPEC.mam)
- [MAM design notes](../../../plan-doc/full-mam.md)
