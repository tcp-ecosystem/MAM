---
# MAM Metadata
id: system
name: Plugins
version: 2.0.0
type: system

author: MAM Examples

description: >
  Composes five production plugin examples — custom sections, validation rules, memory backends,
  runtime contexts, and exporters — into one deterministic plugin host with registry validation,
  graph checks, inventory reporting, and an end-to-end lifecycle demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - plugins

dependencies:
  - name: custom-section
    version: ">=2.0.0"
  - name: validation-plugin
    version: ">=2.0.0"
  - name: memory-plugin
    version: ">=2.0.0"
  - name: runtime-plugin
    version: ">=2.0.0"
  - name: export-plugin
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Plugins

## Purpose

The Plugins System is the composition root for the `plugins` example folder. It wires five
independent plugin modules into one deterministic host lifecycle: `custom-section` registers,
validates, and renders a Mermaid section; `validation-plugin` evaluates business and security
rules; `memory-plugin` stores, retrieves, and expires section metadata under an injected clock;
`runtime-plugin` reports runtime capabilities and plans permission-aware code execution; and
`export-plugin` exports validated module documents to HTML, PDF-style, and DOCX-style outputs.

The system validates the declared plugin registry before doing work: plugin ids, unique local and
global capability ownership, required contract and lifecycle metadata, dependency references, and
the acyclic lifecycle graph. It exposes structured `validate`, `inventory`, and `demo` modes through
`run_system(...)`, records every host step in a trace, and uses only the Python 3.12 standard
library with no network, filesystem, process, clock, or environment side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `host_api_version`, `grants`, `accept` |
| host_api_version | string | No | Semantic host API version; defaults to `1.4.0` |
| grants | list or string | No | Host permission tokens; defaults to all declared plugin permissions |
| accept | string | No | Accept header used for export content negotiation |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when composition and execution succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared plugin ids in registry order |
| order | list | Deterministic dependency-respecting lifecycle order |
| capabilities | list | Sorted union of plugin and system capabilities |
| edges | list | Directed composition edges between plugins |
| dependencies | object | Declared composition requirements per plugin |
| diagnostics | list | Structured composition validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Plugin contracts, hooks, capabilities, and ownership report |
| result | object | Per-plugin lifecycle outcomes recorded in demo mode |
| trace | list | Ordered host lifecycle steps with plugin and capability attribution |
| permissions | object | Granted tokens and required permission matrix in demo mode |
| denied_probes | list | Structured permission denials observed on empty grants |
| payload | object | Echo of accepted demo payload options |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `custom-section` | Custom Section | Mermaid section registration, validation, and rendering | `register-section`, `validate-section`, `render-section` |
| `validation-plugin` | Validation Plugin | Business and security rule evaluation over module documents | `check-rules`, `check-security` |
| `memory-plugin` | Memory Plugin | Deterministic in-memory backends with TTL, eviction, and grants | `store`, `retrieve`, `expire` |
| `runtime-plugin` | Runtime Plugin | Runtime contexts, capability reports, and execution planning | `execute-code`, `report-capabilities` |
| `export-plugin` | Export Plugin | Validated HTML, PDF-style, and DOCX-style document export | `export-html`, `export-pdf`, `export-docx` |

## Capabilities

### compose

Assemble the five plugin descriptors into a validated lifecycle composition with contracts,
guarantees, hooks, capabilities, inputs, outputs, permissions, host compatibility ranges, and
composition edges.

### inventory

Report plugin counts, lifecycle order, contract metadata, guarantees, hooks, required permissions,
and unique capability ownership as a structured inventory.

### orchestrate

Validate the registry and run a deterministic end-to-end host lifecycle across all five plugins,
including permission checks, host API compatibility checks, section rendering, rule evaluation,
memory expiration, runtime planning, and HTML, PDF-style, and DOCX-style exports.

### validate

Check the registry and lifecycle graph for duplicate ids, duplicate local capabilities, capability
ownership conflicts, empty fields, invalid versions or host ranges, unknown or self requirements,
dangling edges, self edges, duplicate edges, and cycles without executing plugins.

## Rules

- Every plugin id must be unique, stable, and non-empty.
- Every capability must have exactly one owning plugin across the registry.
- Every plugin must declare a contract, guarantee, lifecycle stage, hook, input, output, permission,
  semantic version, and host compatibility range.
- Requirements and edges must reference declared plugin ids, never unknown ids or the plugin itself.
- The lifecycle graph is acyclic and ordered from `custom-section` through `validation-plugin`,
  `memory-plugin`, `runtime-plugin`, and `export-plugin`.
- Permission checks run before validation or rendering; missing grants raise structured errors.
- Host API compatibility uses explicit comparator ranges over semantic versions.
- Rendering never runs on invalid content; validation returns stable diagnostics.
- Rule exceptions are isolated, and credential findings never echo matched values.
- Memory state is namespaced and expires only through the injected clock; runtime planning never
  spawns a process or evaluates source; exports are pure deterministic strings with SHA-256 digests.
- Every mode is deterministic, offline, and free of network or filesystem side effects.

## Workflow

```mermaid
flowchart LR
    Sections[Custom Section] --> Validation[Validation Plugin]
    Validation --> Memory[Memory Plugin]
    Memory --> Runtime[Runtime Plugin]
    Runtime --> Export[Export Plugin]
    Export --> Report[Host Lifecycle Report]
```

## Python

```python
from __future__ import annotations
import hashlib, html, json, re, textwrap
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
HOST_API_VERSION, DEFAULT_HOST_API_RANGE = "1.4.0", ">=1.0.0 <2.0.0"
DEMO_GRANTS = ("exec.allowed", "filesystem.read", "filesystem.write", "memory.read", "memory.write")
DEFAULT_ACCEPT = "text/html, application/pdf;q=0.9, */*;q=0.5"
PDF_SCHEMA, DOCX_SCHEMA = "mam.export.pdf-style.v1", "mam.export.docx-style.v1"
DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
MAX_VALUE_BYTES = 65536
VERSION_RE, NAME_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$"), re.compile(r"^[a-z][a-z0-9-]*$")
CONSTRAINT_RE = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")
FILENAME_RE, ACCEPT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$"), re.compile(r"^[a-z0-9*][a-z0-9!#$&^_.+-]*/[a-z0-9*][a-z0-9!#$&^_.+-]*$")
SECRET_PATTERNS = (re.compile(r"(?i)\b(?:password|passwd|pwd|api[_-]?key|secret|token|auth)\b\s*[:=]\s*['\"]?[A-Za-z0-9_\-./+]{8,}['\"]?"),
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{16,}"), re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"), re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"))
RESERVED_SECTIONS = frozenset({"purpose", "inputs", "outputs", "capabilities", "rules", "workflow", "python", "tests", "examples", "conformance", "failure-modes", "quick-reference", "references", "metadata"})
DIAGRAM_KINDS = ("block", "c4", "class", "er", "flowchart", "gantt", "gitgraph", "journey", "mindmap", "pie", "quadrant", "sequence", "state", "timeline", "xychart")
HEADER_PATTERNS = (("flowchart", re.compile(r"^(?:flowchart|graph)\s+(?:TD|TB|BT|RL|LR)$")), ("sequence", re.compile(r"^sequenceDiagram$")),
    ("class", re.compile(r"^classDiagram(?:-v2)?$")), ("state", re.compile(r"^stateDiagram(?:-v2)?$")), ("er", re.compile(r"^erDiagram$")),
    ("gantt", re.compile(r"^gantt$")), ("pie", re.compile(r"^pie(?:\s+showData)?$")), ("journey", re.compile(r"^journey$")), ("gitgraph", re.compile(r"^gitGraph$")),
    ("mindmap", re.compile(r"^mindmap$")), ("timeline", re.compile(r"^timeline$")), ("quadrant", re.compile(r"^quadrantChart$")),
    ("xychart", re.compile(r"^xychart-beta$")), ("block", re.compile(r"^block-beta$")), ("c4", re.compile(r"^C4(?:Context|Container|Component|Dynamic|Deployment)$")))
UNSAFE_MARKERS = ("<script", "javascript:", "onerror=", "onload=")
FLOW_EDGE_RE, FLOW_LABEL_RE = re.compile(r"<-->|-->|---|-\.->|==>|--o|--x|~~~"), re.compile(r"\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|\|[^|]*\|")
FLOW_ID_RE = re.compile(r"\b[A-Za-z_][A-Za-z0-9_-]*\b")
FLOW_KEYWORDS = frozenset({"flowchart", "graph", "subgraph", "end", "style", "classDef", "class", "click", "linkStyle", "direction", "TD", "TB", "BT", "RL", "LR"})
SEQ_MSG_RE = re.compile(r"^\s*([A-Za-z0-9_]+)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*([A-Za-z0-9_]+)\s*:")
SEQ_PARTICIPANT_RE = re.compile(r"^\s*(?:participant|actor)\s+([A-Za-z0-9_]+)\b")
BRACKET_PAIRS = {")": "(", "]": "[", "}": "{"}
DANGEROUS_TOKENS = ("child_process", "subprocess", "os.system", "eval(", "exec(", "__import__", "importlib", "pickle.loads", "yaml.load(", "shell=True")
URL_PATTERNS = (("unsafe_url_scheme", "error", re.compile(r"(?i)javascript:")), ("insecure_url", "warning", re.compile(r"(?i)\bhttp://")), ("unsafe_data_url", "warning", re.compile(r"(?i)data:text/html")))
ALLOWED_PERMISSIONS = {"filesystem": ("read", "write"), "memory": ("read", "write"), "exec": ("allowed",)}
SEVERITY_RANK = {"error": 0, "warning": 1, "info": 2}
REQUEST_KEYS = frozenset({"runtime", "language", "code", "timeout_ms", "memory_limit_mb", "permissions", "args", "stdin", "metadata"})
DEFAULT_EXPORT_OPTIONS = {"html": {"theme": "light", "include_toc": False, "lang": "en", "filename": None}, "pdf": {"page_size": "A4", "lines_per_page": 45, "wrap": 80, "filename": None}, "docx": {"include_toc": False, "orientation": "portrait", "creator": "MAM Export Plugin", "filename": None}}
class SystemError(ValueError):
    """Raised when system input, mode, or payload violates the host contract."""
class PluginHostError(ValueError):
    """Structured plugin-host error with stable code, field, and details."""
    def __init__(self, code: str, message: str, *, field: str | None = None, details: Mapping[str, Any] | None = None) -> None:
        self.code, self.message, self.field, self.details = code, message, field, dict(details or {})
        super().__init__(f"{code}: {message}")
    def to_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "field": self.field, "details": dict(self.details)}
@dataclass(frozen=True)
class Diagnostic:
    """Structured composition validation diagnostic."""
    severity: str; code: str; message: str; source: str = "plugins"
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class PluginSpec:
    """Declarative contract, lifecycle, and capability metadata for one plugin."""
    id: str; name: str; contract: str; guarantees: tuple[str, ...]; lifecycle_stage: str; hooks: tuple[str, ...]
    capabilities: tuple[str, ...]; inputs: tuple[str, ...]; outputs: tuple[str, ...]; permissions: tuple[str, ...]
    host_api_range: str = DEFAULT_HOST_API_RANGE; requires: tuple[str, ...] = (); version: str = "2.0.0"
def _spec(id_: str, name: str, contract: str, guarantees: tuple[str, ...], stage: str, caps: tuple[str, ...],
          inputs: tuple[str, ...], outputs: tuple[str, ...], permissions: tuple[str, ...], requires: tuple[str, ...] = ()) -> PluginSpec:
    """Build a plugin descriptor whose hooks mirror its declared capabilities."""
    return PluginSpec(id_, name, contract, guarantees, stage, caps, caps, inputs, outputs, permissions, requires=requires)
PLUGINS = (
    _spec("custom-section", "Custom Section", "Register, validate, and render Mermaid sections",
        ("Section names and aliases resolve atomically", "Validation emits stable diagnostics", "Rendering runs only on valid content with a SHA-256 digest"),
        "section", ("register-section", "validate-section", "render-section"), ("name", "aliases", "diagram_kinds", "content", "output_format", "host_api_version"),
        ("section", "registry_size", "valid", "diagnostics", "output", "digest"), ("filesystem.read",)),
    _spec("validation-plugin", "Validation Plugin", "Evaluate deterministic business and security rules",
        ("Rule ids are namespaced and conflict checked", "Rule exceptions are isolated as diagnostics", "Credential findings never echo values"),
        "validation", ("check-rules", "check-security"), ("document", "rule_ids", "grants"), ("valid", "findings", "summary", "rules_evaluated", "risk_level"),
        ("filesystem.read",), ("custom-section",)),
    _spec("memory-plugin", "Memory Plugin", "Deterministic in-memory backends with TTL and eviction",
        ("State is namespaced and returned values are copied", "Expiry uses only the injected clock", "Every operation enforces declared grants"),
        "memory", ("store", "retrieve", "expire"), ("key", "value", "backend", "namespace", "ttl", "grants"),
        ("stored", "found", "value", "expires_at", "ttl_remaining", "evicted"), ("filesystem.read", "memory.read", "memory.write"), ("validation-plugin",)),
    _spec("runtime-plugin", "Runtime Plugin", "Plan permission-aware execution across runtime contexts",
        ("Plans never spawn processes or evaluate source", "Host compatibility uses version ranges", "Sandbox permissions and secrets are validated per request"),
        "runtime", ("execute-code", "report-capabilities"), ("request", "language", "host_api_version", "grants"),
        ("runtime", "extension", "plan_digest", "spawned", "authorized", "capabilities"), ("filesystem.read", "exec.allowed"), ("memory-plugin",)),
    _spec("export-plugin", "Export Plugin", "Export validated documents to deterministic formats",
        ("Exports require the filesystem.write grant", "Invalid or credential-bearing documents are rejected", "Outputs are pure strings with SHA-256 checksums"),
        "export", ("export-html", "export-pdf", "export-docx"), ("document", "accept", "grants", "options", "filename"),
        ("format", "filename", "output", "checksum", "size_bytes", "details"), ("filesystem.write",), ("runtime-plugin",)),
)
MODULES = tuple(p.id for p in PLUGINS)
EDGES = tuple((p.requires[0], p.id) for p in PLUGINS if p.requires)
PLUGIN_CAPABILITIES = tuple(sorted({c for p in PLUGINS for c in p.capabilities}))
CAPABILITIES = tuple(sorted(set(PLUGIN_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
@dataclass(frozen=True)
class CompositionReport:
    """Validated plugin composition."""
    status: str; modules: tuple[str, ...]; order: tuple[str, ...]; capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]; dependencies: dict[str, tuple[str, ...]]; diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)
    @property
    def ok(self) -> bool:
        return self.status == "ok"
    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities),
                "edges": [list(e) for e in self.edges], "dependencies": {k: list(v) for k, v in self.dependencies.items()},
                "diagnostics": [i.to_dict() for i in self.diagnostics]}
def _parse_version(version: Any) -> tuple[int, int, int]:
    match = VERSION_RE.fullmatch(version.strip()) if isinstance(version, str) else None
    if not match: raise PluginHostError("invalid_version", f"invalid semantic version: {version!r}", field="version")
    return tuple(int(p) for p in match.groups())  # type: ignore[return-value]
def _parse_range(expression: Any) -> tuple[tuple[str, tuple[int, int, int]], ...]:
    if not isinstance(expression, str) or not expression.strip():
        raise PluginHostError("invalid_host_api_range", "host API range must be non-empty", field="host_api_range")
    text, pos, out = expression.strip(), 0, []
    for match in CONSTRAINT_RE.finditer(text):
        gap = text[pos:match.start()].strip(" ,")
        if gap: raise PluginHostError("invalid_host_api_range", f"unexpected token: {gap!r}", field="host_api_range")
        out.append((match.group(1), _parse_version(match.group(2)))); pos = match.end()
    if not out or text[pos:].strip(" ,"):
        raise PluginHostError("invalid_host_api_range", f"malformed host API range: {expression!r}", field="host_api_range")
    return tuple(out)
def _range_allows(expression: str, version: str) -> bool:
    current = _parse_version(version)
    return all({">=": current >= t, ">": current > t, "<=": current <= t, "<": current < t, "=": current == t}[o] for o, t in _parse_range(expression))
def _sha256(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()
def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
def _secret_lines(text: str) -> list[int]:
    return [n for n, line in enumerate(text.splitlines() or [""], start=1) if any(p.search(line) for p in SECRET_PATTERNS)]
def _grants(grants: Any) -> tuple[str, ...]:
    if grants is None: return ()
    if isinstance(grants, Mapping): grants = grants.get("grants", ())
    if isinstance(grants, str): grants = [grants]
    if isinstance(grants, (bytes, bytearray)) or not isinstance(grants, (list, tuple, set, frozenset)):
        raise PluginHostError("invalid_grants", "grants must be a token or collection of tokens", field="grants")
    tokens = []
    for token in grants:
        if not isinstance(token, str) or not token.strip(): raise PluginHostError("invalid_grants", "each grant must be a non-empty string", field="grants")
        tokens.append(token.strip())
    return tuple(sorted(set(tokens)))
def _has_permission(tokens: Sequence[str], permission: str) -> bool:
    return permission in tokens or "*" in tokens or ("." in permission and permission.split(".", 1)[0] + ".*" in tokens)
def _require(grants: Any, permissions: Sequence[str]) -> list[str]:
    tokens = list(_grants(grants)); missing = [p for p in permissions if not _has_permission(tokens, p)]
    if missing: raise PluginHostError("permission_denied", f"missing required permission(s): {', '.join(missing)}", field="grants", details={"required": list(permissions), "missing": missing, "granted": tokens})
    return tokens
def validate_registry(plugins: Sequence[PluginSpec] = PLUGINS) -> list[Diagnostic]:
    """Validate ids, contracts, lifecycle metadata, capabilities, and requirements."""
    diags: list[Diagnostic] = []; seen_ids: set[str] = set(); owners: dict[str, str] = {}
    add = lambda code, msg, src="plugins": diags.append(Diagnostic("error", code, msg, src))
    for p in plugins:
        if not p.id.strip(): add("EMPTY_PLUGIN_ID", "plugin id must be non-empty"); continue
        if p.id in seen_ids: add("DUPLICATE_PLUGIN_ID", f"plugin id {p.id!r} is duplicated", p.id)
        seen_ids.add(p.id)
        checks = ((not p.name.strip(), "EMPTY_PLUGIN_NAME", "must have a name"), (not p.contract.strip(), "EMPTY_CONTRACT", "must declare a contract"),
            (not p.guarantees or any(not g.strip() for g in p.guarantees), "MISSING_GUARANTEES", "must declare guarantees"),
            (not p.lifecycle_stage.strip(), "EMPTY_LIFECYCLE", "must declare a lifecycle stage"), (not p.hooks or any(not h.strip() for h in p.hooks), "MISSING_HOOKS", "must declare hooks"),
            (len(set(p.hooks)) != len(p.hooks), "DUPLICATE_HOOK", "repeats a hook"), (not p.capabilities, "EMPTY_CAPABILITIES", "must declare capabilities"),
            (len(set(p.capabilities)) != len(p.capabilities), "DUPLICATE_LOCAL_CAPABILITY", "repeats a capability"),
            (not p.inputs or any(not i.strip() for i in p.inputs), "EMPTY_INPUTS", "must declare inputs"),
            (not p.outputs or any(not o.strip() for o in p.outputs), "EMPTY_OUTPUTS", "must declare outputs"),
            (not p.permissions or any(not i.strip() for i in p.permissions), "MISSING_PERMISSIONS", "must declare permissions"),
            (len(set(p.permissions)) != len(p.permissions), "DUPLICATE_PERMISSION", "repeats a permission"))
        for bad, code, msg in checks:
            if bad: add(code, f"plugin {p.id!r} {msg}", p.id)
        for fn, arg, code in ((_parse_version, p.version, "INVALID_VERSION"), (_parse_range, p.host_api_range, "INVALID_HOST_API_RANGE")):
            try: fn(arg)
            except PluginHostError as error: add(code, f"plugin {p.id!r}: {error.message}", p.id)
        for cap in p.capabilities:
            if cap in owners and owners[cap] != p.id: add("CAPABILITY_CONFLICT", f"capability {cap!r} owned by {owners[cap]!r} and {p.id!r}", p.id)
            else: owners[cap] = p.id
    known = {p.id for p in plugins if p.id.strip()}
    for p in plugins:
        seen_req: set[str] = set()
        for req in p.requires:
            if req in seen_req: add("DUPLICATE_REQUIREMENT", f"plugin {p.id!r} repeats requirement {req!r}", p.id)
            seen_req.add(req)
            if req == p.id: add("SELF_REQUIREMENT", f"plugin {p.id!r} cannot require itself", p.id)
            elif req not in known: add("UNKNOWN_REQUIREMENT", f"plugin {p.id!r} requires unknown {req!r}", p.id)
    return diags
def validate_edges(edges: Iterable[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known plugin ids."""
    out: list[Diagnostic] = []; known_set, seen = set(known), set()
    for source, target in edges:
        if source not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out
def _adjacency(plugins: Sequence[PluginSpec]) -> dict[str, set[str]]:
    known = {p.id for p in plugins if p.id.strip()}; adj: dict[str, set[str]] = {p.id: set() for p in plugins if p.id.strip()}
    for p in plugins:
        for req in p.requires:
            if req in known and req != p.id and p.id.strip(): adj.setdefault(req, set()).add(p.id)
    return adj
def _find_cycle(adj: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adj.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node); return None
    for node in sorted(adj):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None
def topological_order(plugins: Sequence[PluginSpec] = PLUGINS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adj = _adjacency(plugins); indegree = {node: 0 for node in adj}
    for targets in adj.values():
        for target in targets: indegree[target] += 1
    ready = deque(sorted(n for n, d in indegree.items() if d == 0)); order: list[str] = []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(adj.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: ready.append(target)
    diags: list[Diagnostic] = []
    if len(order) != len(adj):
        cycle = _find_cycle(adj)
        diags.append(Diagnostic("error", "PLUGIN_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle) if cycle else 'unknown cycle'}"))
        diags.extend(Diagnostic("error", "UNORDERED_PLUGIN", f"plugin {n!r} could not be ordered") for n in sorted(set(adj) - set(order)))
    return tuple(order), diags
def validate_composition(plugins: Sequence[PluginSpec] = PLUGINS, edges: Iterable[tuple[str, str]] | None = None) -> CompositionReport:
    """Validate the complete plugin composition."""
    edge_list = tuple(edges) if edges is not None else tuple((r, p.id) for p in plugins for r in p.requires)
    diags = validate_registry(plugins); diags.extend(validate_edges(edge_list, [p.id for p in plugins]))
    order, order_diags = topological_order(plugins); diags.extend(order_diags)
    caps = tuple(sorted({c for p in plugins for c in p.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport("error" if any(d.severity == "error" for d in diags) else "ok", tuple(p.id for p in plugins), order, caps,
                             edge_list, {p.id: tuple(p.requires) for p in plugins}, tuple(diags))
def inventory(plugins: Sequence[PluginSpec] = PLUGINS) -> dict[str, Any]:
    """Return a structured inventory of plugin contracts, hooks, and ownership."""
    ownership: dict[str, list[str]] = {}; hooks: dict[str, list[str]] = {}
    for p in plugins:
        for cap in p.capabilities: ownership.setdefault(cap, []).append(p.id)
        for hook in p.hooks: hooks.setdefault(hook, []).append(p.id)
    for owners in (*ownership.values(), *hooks.values()): owners.sort()
    order, _ = topological_order(plugins)
    return {"count": len(plugins), "order": list(order), "system_capabilities": list(SYSTEM_CAPABILITIES),
        "plugins": [{"id": p.id, "name": p.name, "version": p.version, "contract": p.contract, "guarantees": list(p.guarantees), "lifecycle_stage": p.lifecycle_stage,
                     "hooks": list(p.hooks), "capabilities": list(p.capabilities), "inputs": list(p.inputs), "outputs": list(p.outputs),
                     "permissions": list(p.permissions), "host_api_range": p.host_api_range, "requires": list(p.requires)} for p in plugins],
        "capabilities": dict(sorted(ownership.items())), "hooks": dict(sorted(hooks.items()))}
def _diag(code: str, severity: str, message: str, line: int = 0, column: int = 0) -> dict[str, Any]:
    return {"code": code, "severity": severity, "message": message, "line": line, "column": column}
def _f(code: str, severity: str, message: str, path: str = "", line: int = 0) -> dict[str, Any]:
    return {"code": code, "severity": severity, "message": message, "path": path, "line": line}
def _printable(value: Any) -> bool:
    return isinstance(value, str) and not any(ord(c) < 32 or ord(c) == 127 for c in value)
class CustomSectionHandler:
    """Reference handler for the custom-section plugin contract."""
    def __init__(self) -> None:
        self._sections: dict[str, dict[str, Any]] = {}; self._aliases: dict[str, str] = {}
    def resolve(self, name: Any) -> str | None:
        return (name if name in self._sections else self._aliases.get(name)) if isinstance(name, str) else None
    def register(self, name: str = "diagram", aliases: Sequence[str] | None = None, *, description: str = "", host_api_range: str = DEFAULT_HOST_API_RANGE,
                 owner: str = "custom-section", diagram_kinds: Sequence[str] | None = None, host_api_version: str = HOST_API_VERSION) -> dict[str, Any]:
        _parse_version(host_api_version)
        if not isinstance(name, str) or not NAME_RE.fullmatch(name) or name in RESERVED_SECTIONS: raise PluginHostError("invalid_section_name", f"invalid section name: {name!r}", field="name")
        if not isinstance(owner, str) or not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", owner): raise PluginHostError("invalid_owner", "invalid owner", field="owner")
        if not isinstance(description, str) or len(description.strip()) > 200 or any(ord(c) < 32 for c in description): raise PluginHostError("invalid_description", "invalid description", field="description")
        _parse_range(host_api_range)
        if isinstance(aliases, (str, bytes)) or (aliases is not None and not isinstance(aliases, (list, tuple))): raise PluginHostError("invalid_alias", "aliases must be a list", field="aliases")
        seen_aliases: set[str] = set()
        for alias in list(aliases or ()):
            if not isinstance(alias, str) or not NAME_RE.fullmatch(alias) or alias in RESERVED_SECTIONS: raise PluginHostError("invalid_alias", "invalid alias", field="aliases")
            if alias == name or alias in seen_aliases: raise PluginHostError("duplicate_alias", f"alias cannot repeat: {alias!r}", field="aliases")
            seen_aliases.add(alias)
        kinds = list(DIAGRAM_KINDS if diagram_kinds is None else diagram_kinds)
        if isinstance(diagram_kinds, (str, bytes)) or (diagram_kinds is not None and not isinstance(diagram_kinds, (list, tuple))) or not kinds or len(set(kinds)) != len(kinds) or any(k not in DIAGRAM_KINDS for k in kinds):
            raise PluginHostError("invalid_diagram_kind", "diagram kinds must be unique known kinds", field="diagram_kinds")
        if name in self._sections: raise PluginHostError("duplicate_section", f"section already registered: {name!r}", field="name")
        if name in self._aliases: raise PluginHostError("name_conflicts_with_alias", f"name collides with alias: {name!r}", field="name")
        if any(alias in self._sections or alias in self._aliases for alias in seen_aliases): raise PluginHostError("alias_conflict", "alias already in use", field="aliases")
        section = {"name": name, "aliases": tuple(sorted(seen_aliases)), "description": description.strip(), "host_api_range": host_api_range, "owner": owner, "diagram_kinds": tuple(sorted(kinds))}
        self._sections[name] = section; self._aliases.update({a: name for a in section["aliases"]})
        return {"status": "registered", "registry_size": len(self._sections), "section": {**{k: (list(v) if isinstance(v, tuple) else v) for k, v in section.items()}, "host_compatible": _range_allows(host_api_range, host_api_version)}}
    def _brackets(self, kind: str, lines: Sequence[str], start: int) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for index in range(start, len(lines)):
            line, number = lines[index], index + 1
            if not line.strip() or line.lstrip().startswith("%%"): continue
            stack: list[tuple[str, int]] = []; quoted = False
            for col, char in enumerate(line, start=1):
                if char == '"': quoted = not quoted
                elif quoted or (kind == "er" and char in "{}"): continue
                elif char in "([{": stack.append((char, col))
                elif char in ")]}":
                    if not stack or stack[-1][0] != BRACKET_PAIRS[char]: out.append(_diag("unbalanced_brackets", "error", f"unexpected {char!r} at line {number}", number, col)); stack = []; break
                    stack.pop()
            if quoted: out.append(_diag("unterminated_string", "error", f"unterminated quote at line {number}", number, len(line)))
            elif stack: out.append(_diag("unbalanced_brackets", "error", f"unclosed {stack[-1][0]!r} at line {number}", number, stack[-1][1]))
        return out
    def validate(self, name: str, content: str, *, host_api_version: str = HOST_API_VERSION) -> dict[str, Any]:
        _parse_version(host_api_version); canonical = self.resolve(name)
        if canonical is None: raise PluginHostError("unknown_section", f"section is not registered: {name!r}", field="name")
        section = self._sections[canonical]; diags: list[dict[str, Any]] = []
        if not isinstance(content, str): raise PluginHostError("invalid_content", "content must be a string", field="content")
        if len(content) > 20000: raise PluginHostError("content_too_large", "content exceeds 20000 characters", field="content")
        lines = [l.rstrip() for l in content.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
        while lines and not lines[0].strip(): lines.pop(0)
        while lines and not lines[-1].strip(): lines.pop()
        normalized = "\n".join(lines)
        if not _range_allows(section["host_api_range"], host_api_version): diags.append(_diag("host_incompatible", "error", f"host API {host_api_version} outside range"))
        for number, line in enumerate(lines, start=1):
            if "\t" in line: diags.append(_diag("tab_character", "error", f"tab at line {number}", number, line.index("\t") + 1))
            if len(line) > 300: diags.append(_diag("line_too_long", "error", f"line {number} too long", number, 301))
            low = line.lower()
            for marker in UNSAFE_MARKERS:
                if marker in low: diags.append(_diag("unsafe_content", "error", f"unsafe {marker!r} at line {number}", number, low.index(marker) + 1))
            if any(ord(ch) < 32 and ch != "\t" for ch in line): diags.append(_diag("control_character", "error", f"control character at line {number}", number, 1))
        header_index, kind = None, None
        for index, line in enumerate(lines):
            stripped = line.strip()
            if stripped and not stripped.startswith("%%"): header_index = index; kind = next((item for item, pat in HEADER_PATTERNS if pat.fullmatch(stripped)), None); break
        if header_index is None: diags.append(_diag("empty_content", "error", "section content is empty"))
        elif kind is None: diags.append(_diag("missing_diagram_header", "error", "missing Mermaid header", header_index + 1, 1))
        elif kind not in section["diagram_kinds"]: diags.append(_diag("diagram_kind_not_allowed", "error", f"kind {kind!r} is not allowed", header_index + 1, 1))
        nodes: set[str] = set(); edges = 0
        if header_index is not None and kind is not None:
            body = [lines[i].strip() for i in range(header_index + 1, len(lines)) if lines[i].strip() and not lines[i].strip().startswith("%%")]
            diags.extend(self._brackets(kind, lines, header_index + 1))
            if not body: diags.append(_diag("empty_diagram", "error", "diagram has no statements", header_index + 1, 1))
            elif kind == "flowchart":
                for raw in body:
                    line = FLOW_LABEL_RE.sub(" ", raw).strip()
                    if line and not line.startswith("%%"): edges += len(FLOW_EDGE_RE.findall(line)); nodes.update(t for t in FLOW_ID_RE.findall(line) if t not in FLOW_KEYWORDS)
                if edges == 0: diags.append(_diag("no_edges", "warning", "flowchart has no edges", header_index + 1, 1))
            elif kind == "sequence":
                for raw in body:
                    match = SEQ_PARTICIPANT_RE.match(raw) or SEQ_MSG_RE.match(raw)
                    if match: nodes.update(match.groups()); edges += int(bool(SEQ_MSG_RE.match(raw)))
            else: nodes = set(body)
        unique = {(d["line"], d["column"], d["code"], d["message"]): d for d in diags}; ordered = [unique[k] for k in sorted(unique)]
        return {"section": name, "canonical": canonical, "valid": not any(d["severity"] == "error" for d in ordered), "diagram_kind": kind, "diagnostics": ordered,
                "node_count": len(nodes), "edge_count": edges, "line_count": len(lines), "host_api_version": host_api_version, "digest": _sha256(normalized), "normalized": normalized}
    def render(self, name: str, content: str, *, output_format: str = "markdown", host_api_version: str = HOST_API_VERSION) -> dict[str, Any]:
        if output_format not in ("markdown", "html"): raise PluginHostError("unsupported_format", "render format must be markdown or html", field="output_format")
        result = self.validate(name, content, host_api_version=host_api_version)
        if not result["valid"]: raise PluginHostError("invalid_section", f"section {result['canonical']!r} failed validation", field="content", details={"diagnostics": result["diagnostics"]})
        section, digest, kind = self._sections[result["canonical"]], result["digest"], result["diagram_kind"]
        if output_format == "markdown":
            fence = chr(96) * 3
            output = f'<!-- mam:section name="{section["name"]}" kind="{kind}" digest="{digest}" -->\n{fence}mermaid\n{result["normalized"]}\n{fence}'
        else:
            output = (f'<section class="mam-section" data-section="{html.escape(section["name"], quote=True)}" '
                      f'data-kind="{html.escape(str(kind), quote=True)}" data-digest="{html.escape(digest, quote=True)}"><pre class="mermaid">{html.escape(result["normalized"])}</pre></section>')
        return {"section": name, "canonical": result["canonical"], "format": output_format, "valid": True, "diagram_kind": kind,
                "node_count": result["node_count"], "edge_count": result["edge_count"], "output": output, "digest": digest}
def _collect_strings(value: Any) -> tuple[list[tuple[str, str]], list[str]]:
    strings: list[tuple[str, str]] = []; cycles: list[str] = []
    def walk(node: Any, path: str, seen: set[int], depth: int) -> None:
        if depth > 32: cycles.append(path or "$"); return
        if isinstance(node, str): strings.append((path, node)); return
        if isinstance(node, (Mapping, list, tuple)):
            marker = id(node)
            if marker in seen: cycles.append(path or "$"); return
            seen.add(marker)
            items = sorted(node.items(), key=lambda i: str(i[0])) if isinstance(node, Mapping) else list(enumerate(node))
            for key, item in items: walk(item, f"{path}.{key}" if path and isinstance(node, Mapping) else f"{path}[{key}]" if path else str(key), seen, depth + 1)
            seen.discard(marker)
    walk(value, "", set(), 0); return strings, cycles
def _rule_identity(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    out = []
    if not isinstance(d.get("id"), str) or not NAME_RE.fullmatch(d["id"]): out.append(_f("invalid_id", "error", "id must match [a-z][a-z0-9-]*", "id"))
    if not _printable(d.get("name")) or not d["name"].strip() or len(d["name"].strip()) > 100: out.append(_f("invalid_name", "error", "invalid name", "name"))
    if not isinstance(d.get("version"), str) or not VERSION_RE.fullmatch(d["version"]): out.append(_f("invalid_version", "error", "version must be MAJOR.MINOR.PATCH", "version"))
    if not isinstance(d.get("type"), str) or not NAME_RE.fullmatch(d["type"]): out.append(_f("invalid_type", "error", "invalid type", "type"))
    desc = d.get("description")
    if not isinstance(desc, str) or not desc.strip(): out.append(_f("missing_description", "error", "description is required", "description"))
    elif len(desc.strip()) > 500: out.append(_f("description_too_long", "error", "description too long", "description"))
    return out
def _rule_description(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    text = " ".join(d.get("description", "").split()) if isinstance(d.get("description"), str) else ""
    if not text: return []
    return ([_f("description_too_short", "warning", "description shorter than 20 characters", "description")] if len(text) < 20 else []) + \
           ([_f("description_terminator", "info", "description needs sentence punctuation", "description")] if text[-1] not in ".?!" else [])
def _rule_sections(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    sections = d.get("sections")
    if not isinstance(sections, (list, tuple)) or not sections: return [_f("missing_sections", "error", "sections must be a non-empty list", "sections")]
    out, seen = [], set()
    for index, section in enumerate(sections):
        path = f"sections[{index}]"
        if not isinstance(section, Mapping): out.append(_f("invalid_section", "error", "section must be an object", path)); continue
        heading, content = section.get("heading"), section.get("content")
        if not _printable(heading) or not heading.strip() or len(heading.strip()) > 120: out.append(_f("invalid_heading", "error", "invalid heading", path + ".heading"))
        elif heading.strip().casefold() in seen: out.append(_f("duplicate_section", "error", "duplicate heading", path + ".heading"))
        else: seen.add(heading.strip().casefold())
        if not isinstance(content, str) or any(ord(ch) < 32 and ch not in "\n\r\t" for ch in content): out.append(_f("invalid_content", "error", "invalid content", path + ".content"))
    return out
def _rule_tags(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    if "tags" not in d: return [_f("missing_tags", "warning", "tags should be declared", "tags")]
    tags = d.get("tags")
    if not isinstance(tags, (list, tuple)): return [_f("invalid_tags", "error", "tags must be a list", "tags")]
    out = [] if tags else [_f("empty_tags", "warning", "tags list is empty", "tags")]; seen: set[str] = set()
    for index, tag in enumerate(tags):
        if not isinstance(tag, str) or not NAME_RE.fullmatch(tag): out.append(_f("invalid_tag", "error", "invalid tag", f"tags[{index}]"))
        elif tag in seen: out.append(_f("duplicate_tag", "error", "duplicate tag", f"tags[{index}]"))
        else: seen.add(tag)
    return out
def _rule_secrets(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    strings, cycles = _collect_strings(d); out = [_f("cyclic_document", "error", f"cycle at {path}", path) for path in sorted(set(cycles))]
    for path, text in strings:
        for n, line in enumerate(text.splitlines() or [""], start=1):
            if any(p.search(line) for p in SECRET_PATTERNS): out.append(_f("secret_detected", "error", f"credential pattern in {path} at line {n}", path, n))
    return out
def _rule_dangerous(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    strings, _ = _collect_strings(d)
    return [_f("dangerous_api", "warning", f"dangerous API {token!r}", path, n) for path, text in strings for n, line in enumerate(text.splitlines() or [""], start=1)
            for token in DANGEROUS_TOKENS if token.lower() in line.lower()]
def _rule_urls(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    strings, _ = _collect_strings(d)
    return [_f(code, sev, code, path, n) for path, text in strings for n, line in enumerate(text.splitlines() or [""], start=1) for code, sev, pat in URL_PATTERNS if pat.search(line)]
def _rule_permissions(d: Mapping[str, Any]) -> list[dict[str, Any]]:
    if "permissions" not in d: return []
    perms = d.get("permissions")
    if not isinstance(perms, Mapping): return [_f("invalid_permissions", "error", "permissions must be an object", "permissions")]
    out = []
    for scope in sorted(perms.keys(), key=str):
        path = f"permissions.{scope}"
        if not isinstance(scope, str) or scope not in ALLOWED_PERMISSIONS: out.append(_f("permission_scope_forbidden" if scope == "network" else "unknown_permission_scope", "error", "invalid scope", path))
        elif not isinstance(perms[scope], (list, tuple)): out.append(_f("invalid_permission", "error", "actions must be a list", path))
        else:
            seen: set[str] = set()
            for index, action in enumerate(perms[scope]):
                if action not in ALLOWED_PERMISSIONS[scope]: out.append(_f("permission_not_allowed", "error", "action not allowed", f"{path}[{index}]"))
                elif action in seen: out.append(_f("duplicate_permission", "error", "duplicate action", f"{path}[{index}]"))
                else: seen.add(action)
    return out
BUILTIN_RULES = (("business.identity", "business", "error", _rule_identity), ("business.description-quality", "business", "warning", _rule_description),
    ("business.sections", "business", "error", _rule_sections), ("business.tags", "business", "warning", _rule_tags), ("security.secret-scan", "security", "error", _rule_secrets),
    ("security.dangerous-imports", "security", "warning", _rule_dangerous), ("security.url-schemes", "security", "error", _rule_urls), ("security.permissions", "security", "error", _rule_permissions))
class ValidationHandler:
    """Reference handler for the validation-plugin contract."""
    def __init__(self) -> None:
        self._rules = {rid: {"category": cat, "severity": sev, "evaluator": fn} for rid, cat, sev, fn in BUILTIN_RULES}
    def _check(self, capability: str, category: str, document: Any, rule_ids: Sequence[str] | None, grants: Any) -> dict[str, Any]:
        _require(grants, ("filesystem.read",))
        if not isinstance(document, Mapping): raise PluginHostError("invalid_document", "document must be an object", field="document")
        if rule_ids is None: selected = sorted(rid for rid, rule in self._rules.items() if rule["category"] == category)
        else:
            if isinstance(rule_ids, (str, bytes)) or not isinstance(rule_ids, (list, tuple)): raise PluginHostError("invalid_rule", "rule_ids must be a list", field="rule_ids")
            selected = []
            for rid in rule_ids:
                rule = self._rules.get(rid) if isinstance(rid, str) else None
                if rule is None or rule["category"] != category: raise PluginHostError("unknown_rule", f"rule {rid!r} is not a {category} rule", field="rule_ids")
                if rid not in selected: selected.append(rid)
            selected.sort()
        findings: list[dict[str, Any]] = []
        for rid in selected:
            rule = self._rules[rid]
            try: raw = rule["evaluator"](document)
            except Exception as error: findings.append({"rule_id": rid, "code": "rule_error", "severity": "error", "message": f"rule raised {type(error).__name__}", "path": "", "line": 0}); continue
            for item in ([] if raw is None else list(raw) if isinstance(raw, (list, tuple)) else [raw]):
                if isinstance(item, Mapping):
                    code = item.get("code") if isinstance(item.get("code"), str) and item.get("code") else "finding"
                    sev = item.get("severity") if item.get("severity") in SEVERITY_RANK else rule["severity"]
                    line = item.get("line") if isinstance(item.get("line"), int) and not isinstance(item.get("line"), bool) and item.get("line") >= 0 else 0
                    findings.append({"rule_id": rid, "code": code, "severity": sev, "message": item.get("message") if isinstance(item.get("message"), str) and item.get("message") else code,
                                     "path": item.get("path") if isinstance(item.get("path"), str) else "", "line": line})
                elif item is not None: findings.append({"rule_id": rid, "code": "invalid_finding", "severity": "error", "message": "unsupported finding type", "path": "", "line": 0})
        ordered = sorted(findings, key=lambda i: (SEVERITY_RANK.get(i["severity"], 9), i["rule_id"], i["path"], i["line"], i["code"], i["message"]))
        counts = {s: sum(1 for i in ordered if i["severity"] == s) for s in SEVERITY_RANK}; valid = counts["error"] == 0
        result: dict[str, Any] = {"capability": capability, "category": category, "valid": valid, "passed": valid, "findings": ordered, "diagnostics": [dict(i) for i in ordered],
            "summary": {"errors": counts["error"], "warnings": counts["warning"], "info": counts["info"], "total": len(ordered)}, "rules_evaluated": selected, "rule_count": len(selected),
            "document": {k: document.get(k) if isinstance(document.get(k), str) else None for k in ("id", "name", "version")}}
        if capability == "check-security": result["risk_level"] = "high" if counts["error"] else "medium" if counts["warning"] else "low" if counts["info"] else "none"
        return result
    def check_rules(self, document: Any, *, rule_ids: Sequence[str] | None = None, grants: Any = ()) -> dict[str, Any]:
        return self._check("check-rules", "business", document, rule_ids, grants)
    def check_security(self, document: Any, *, rule_ids: Sequence[str] | None = None, grants: Any = ()) -> dict[str, Any]:
        return self._check("check-security", "security", document, rule_ids, grants)
class LogicalClock:
    """Deterministic injected clock with explicit advancement."""
    def __init__(self, start: float = 0.0, **_: Any) -> None:
        self._now = self._validate(start)
    @staticmethod
    def _validate(value: Any) -> float:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or value in (float("inf"), float("-inf")): raise PluginHostError("invalid_clock", "clock must be a finite number", field="clock")
        return float(value)
    def __call__(self) -> float:
        return self._now
    def advance(self, seconds: float) -> float:
        step = self._validate(seconds)
        if step < 0: raise PluginHostError("invalid_clock", "clock cannot move backwards", field="seconds")
        self._now += step; return self._now
class MemoryHandler:
    """Reference handler for the memory-plugin contract."""
    def __init__(self, clock: Callable[[], float] | None = None, **kwargs: Any) -> None:
        self._clock = clock or kwargs.get("clock_obj") or LogicalClock()
        self._backends = {"memory": (1024, "lru"), "redis": (256, "lru"), "postgres": (512, "noeviction")}
        self._stores: dict[tuple[str, str], dict[str, dict[str, Any]]] = {}; self._sequence = 0
        self._counters = {k: 0 for k in ("stores", "overwrites", "retrieves", "hits", "misses", "evictions", "expirations", "expire_calls")}
    def _now(self) -> float:
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or value in (float("inf"), float("-inf")): raise PluginHostError("invalid_clock", "clock must return a finite number", field="clock")
        return float(value)
    def _scope(self, key: Any, namespace: Any, backend: Any) -> tuple[str, str, str]:
        if not isinstance(backend, str) or backend not in self._backends: raise PluginHostError("unknown_backend", f"backend is not registered: {backend!r}", field="backend")
        if not isinstance(key, str) or not 1 <= len(key) <= 200 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]*", key): raise PluginHostError("invalid_key", "invalid key", field="key")
        if not isinstance(namespace, str) or not 1 <= len(namespace) <= 100 or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", namespace): raise PluginHostError("invalid_namespace", "invalid namespace", field="namespace")
        return backend, key, namespace
    def _ttl(self, ttl: Any, strict: bool) -> float | None:
        if ttl is None: return None
        if isinstance(ttl, bool) or not isinstance(ttl, (int, float)) or ttl != ttl or ttl in (float("inf"), float("-inf")): raise PluginHostError("invalid_ttl", "ttl must be finite", field="ttl")
        if (strict and ttl <= 0) or (not strict and ttl < 0): raise PluginHostError("invalid_ttl", "invalid ttl range", field="ttl")
        return float(ttl)
    def _purge(self, backend: str, namespace: str, now: float) -> None:
        entries = self._stores.get((backend, namespace), {}); expired = [k for k, e in entries.items() if e["expires_at"] is not None and e["expires_at"] <= now]
        for k in expired: entries.pop(k, None)
        self._counters["expirations"] += len(expired)
    def store(self, key: str, value: Any, *, backend: str = "memory", namespace: str = "default", ttl: float | None = None, grants: Any = ()) -> dict[str, Any]:
        _require(grants, ("memory.write",)); name, key, namespace = self._scope(key, namespace, backend); max_entries, policy = self._backends[name]; effective = self._ttl(ttl, True)
        try: payload = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
        except (TypeError, ValueError) as error: raise PluginHostError("serialization_error", f"not serializable: {error}", field="value")
        if len(payload.encode("utf-8")) > MAX_VALUE_BYTES: raise PluginHostError("value_too_large", "value exceeds size limit", field="value")
        now = self._now(); entries = self._stores.setdefault((name, namespace), {}); self._purge(name, namespace, now); evicted, overwritten = [], key in entries
        if not overwritten:
            while len(entries) >= max_entries:
                if policy == "noeviction": raise PluginHostError("backend_full", f"backend {name!r} is full", field="backend")
                victim = min(entries.values(), key=lambda i: (i["last_accessed_at"], i["sequence"], i["key"])); entries.pop(victim["key"], None); self._counters["evictions"] += 1; evicted.append(victim["key"])
        self._sequence += 1; entries[key] = {"key": key, "payload": payload, "created_at": entries[key]["created_at"] if overwritten else now, "updated_at": now,
            "expires_at": None if effective is None else now + effective, "access_count": 0, "last_accessed_at": now, "sequence": self._sequence}
        self._counters["stores"] += 1; self._counters["overwrites"] += int(overwritten)
        return {"stored": True, "backend": name, "namespace": namespace, "key": key, "ttl": effective, "expires_at": entries[key]["expires_at"], "evicted": evicted, "overwritten": overwritten,
                "bytes": len(payload.encode("utf-8")), "digest": _sha256(payload), "namespace_size": len(entries)}
    def retrieve(self, key: str, *, backend: str = "memory", namespace: str = "default", default: Any = None, grants: Any = ()) -> dict[str, Any]:
        _require(grants, ("memory.read",)); name, key, namespace = self._scope(key, namespace, backend); now = self._now(); self._purge(name, namespace, now)
        entry = self._stores.setdefault((name, namespace), {}).get(key); self._counters["retrieves"] += 1
        if entry is None:
            self._counters["misses"] += 1
            return {"found": False, "value": default, "backend": name, "namespace": namespace, "key": key, "created_at": None, "updated_at": None, "expires_at": None, "ttl_remaining": None, "access_count": 0}
        entry["access_count"] += 1; entry["last_accessed_at"] = now; self._counters["hits"] += 1
        return {"found": True, "value": json.loads(entry["payload"]), "backend": name, "namespace": namespace, "key": key, "created_at": entry["created_at"],
                "updated_at": entry["updated_at"], "expires_at": entry["expires_at"], "ttl_remaining": None if entry["expires_at"] is None else entry["expires_at"] - now, "access_count": entry["access_count"]}
    def expire(self, key: str, ttl: float | None = None, *, backend: str = "memory", namespace: str = "default", grants: Any = ()) -> dict[str, Any]:
        _require(grants, ("memory.read", "memory.write")); name, key, namespace = self._scope(key, namespace, backend); clean_ttl = self._ttl(ttl, False); now = self._now()
        entries = self._stores.get((name, namespace), {}); entry = entries.get(key); self._counters["expire_calls"] += 1; base = {"backend": name, "namespace": namespace, "key": key, "ttl": clean_ttl}
        if entry is None: return {**base, "found": False, "expired": False, "removed": False, "expires_at": None}
        if (entry["expires_at"] is not None and entry["expires_at"] <= now) or clean_ttl == 0:
            live = entry["expires_at"] is None or entry["expires_at"] > now; entries.pop(key, None); self._counters["expirations"] += 1
            return {**base, "found": live, "expired": True, "removed": True, "expires_at": now if live else None}
        if clean_ttl is None: entry["expires_at"] = None; return {**base, "found": True, "expired": False, "removed": False, "expires_at": None}
        entry["expires_at"] = now + clean_ttl; return {**base, "found": True, "expired": False, "removed": False, "expires_at": entry["expires_at"]}
class RuntimeHandler:
    """Reference handler for the runtime-plugin contract."""
    def __init__(self) -> None:
        langs, exts = ("javascript", "jsx", "tsx", "typescript"), {"javascript": ".js", "jsx": ".jsx", "tsx": ".tsx", "typescript": ".ts"}
        self._runtimes = {
            "deno": {"languages": langs, "extensions": exts, "features": ("esm", "top-level-await", "wasm", "web-apis"), "allowed": ("fs.read", "wasm"), "max_code_bytes": 1_048_576, "default_timeout_ms": 10_000, "max_timeout_ms": 120_000, "default_memory_mb": 256, "max_memory_mb": 2048, "range": DEFAULT_HOST_API_RANGE},
            "bun": {"languages": langs, "extensions": exts, "features": ("commonjs", "esm", "jsx", "node-compat", "wasm"), "allowed": ("fs.read", "node-compat", "wasm"), "max_code_bytes": 1_048_576, "default_timeout_ms": 8_000, "max_timeout_ms": 60_000, "default_memory_mb": 256, "max_memory_mb": 2048, "range": DEFAULT_HOST_API_RANGE},
            "wasm": {"languages": ("wasm", "wat"), "extensions": {"wasm": ".wasm", "wat": ".wat"}, "features": ("deterministic", "linear-memory", "no-network", "sandboxed"), "allowed": ("memory", "wasm"), "max_code_bytes": 524_288, "default_timeout_ms": 5_000, "max_timeout_ms": 30_000, "default_memory_mb": 64, "max_memory_mb": 1024, "range": DEFAULT_HOST_API_RANGE}}
    def report_capabilities(self, *, language: str | None = None, grants: Any = (), host_api_version: str = HOST_API_VERSION) -> dict[str, Any]:
        _require(grants, ("filesystem.read",)); _parse_version(host_api_version)
        if language is not None and (not isinstance(language, str) or not language.strip()): raise PluginHostError("invalid_request", "language filter must be non-empty", field="language")
        wanted = language.strip().lower() if language is not None else None; runtimes = []
        for name, spec in sorted(self._runtimes.items()):
            if wanted is not None and wanted not in spec["languages"]: continue
            compat = _range_allows(spec["range"], host_api_version)
            runtimes.append({"name": name, "languages": list(spec["languages"]), "extensions": dict(spec["extensions"]), "features": list(spec["features"]),
                "allowed_permissions": list(spec["allowed"]), "max_code_bytes": spec["max_code_bytes"], "default_timeout_ms": spec["default_timeout_ms"], "max_timeout_ms": spec["max_timeout_ms"],
                "default_memory_mb": spec["default_memory_mb"], "max_memory_mb": spec["max_memory_mb"], "host_api_range": spec["range"], "host_compatible": compat, "available": compat})
        if wanted is not None and not runtimes: raise PluginHostError("unsupported_language", f"no runtime supports {wanted!r}", field="language")
        compatible = [item["name"] for item in runtimes if item["host_compatible"]]
        return {"plugin": "runtime-plugin", "host_api_version": host_api_version, "host_compatible": bool(runtimes) and len(compatible) == len(runtimes), "runtime_count": len(runtimes),
                "languages": sorted({l for item in runtimes for l in item["languages"]}), "compatible_runtimes": compatible, "runtimes": runtimes}
    def execute_code(self, request: Any, *, grants: Any = (), host_api_version: str = HOST_API_VERSION) -> dict[str, Any]:
        _require(grants, ("exec.allowed",)); _parse_version(host_api_version)
        if not isinstance(request, Mapping): raise PluginHostError("invalid_request", "request must be an object", field="request")
        unknown = sorted(set(request) - REQUEST_KEYS)
        if unknown: raise PluginHostError("invalid_request", f"unknown fields: {', '.join(unknown)}", field="request")
        language = request.get("language")
        if not isinstance(language, str) or not language.strip(): raise PluginHostError("invalid_request", "language must be non-empty", field="language")
        clean, runtime = language.strip().lower(), request.get("runtime")
        if runtime is not None:
            if not isinstance(runtime, str) or runtime not in self._runtimes: raise PluginHostError("unknown_runtime", f"unknown runtime: {runtime!r}", field="runtime")
            if clean not in self._runtimes[runtime]["languages"]: raise PluginHostError("runtime_language_mismatch", "runtime does not support language", field="language")
            name = runtime
        else:
            priority = {"deno": 0, "bun": 1, "wasm": 2}; candidates = [n for n, s in self._runtimes.items() if clean in s["languages"]]
            if not candidates: raise PluginHostError("unsupported_language", f"no runtime supports {clean!r}", field="language")
            name = sorted(candidates, key=lambda n: (priority.get(n, 50), n))[0]
        spec = self._runtimes[name]
        if not _range_allows(spec["range"], host_api_version): raise PluginHostError("host_incompatible", "host API outside runtime range", field="host_api_version")
        code = request.get("code")
        if not isinstance(code, str) or not code or any(ord(ch) < 32 and ch not in "\n\r\t" for ch in code): raise PluginHostError("invalid_request", "code must be non-empty printable text", field="code")
        size = len(code.encode("utf-8"))
        if size > spec["max_code_bytes"]: raise PluginHostError("code_too_large", "code exceeds runtime limit", field="code")
        timeout, memory = request.get("timeout_ms", spec["default_timeout_ms"]), request.get("memory_limit_mb", spec["default_memory_mb"])
        if isinstance(timeout, bool) or not isinstance(timeout, int) or not 1 <= timeout <= spec["max_timeout_ms"]: raise PluginHostError("invalid_limit", "invalid timeout_ms", field="timeout_ms")
        if isinstance(memory, bool) or not isinstance(memory, int) or not 16 <= memory <= spec["max_memory_mb"]: raise PluginHostError("invalid_limit", "invalid memory_limit_mb", field="memory_limit_mb")
        raw_permissions = request.get("permissions", [])
        if isinstance(raw_permissions, (str, bytes)) or not isinstance(raw_permissions, (list, tuple)): raise PluginHostError("invalid_request", "permissions must be a list", field="permissions")
        permissions: list[str] = []
        for permission in raw_permissions:
            if not isinstance(permission, str) or permission not in spec["allowed"]: raise PluginHostError("permission_not_supported", f"permission {permission!r} not supported", field="permissions")
            permissions.append(permission)
        permissions = sorted(set(permissions)); raw_args = request.get("args", [])
        if isinstance(raw_args, (str, bytes)) or not isinstance(raw_args, (list, tuple)) or len(raw_args) > 16 or any(not isinstance(a, str) or len(a) > 200 or any(ord(ch) < 32 for ch in a) for a in raw_args):
            raise PluginHostError("invalid_request", "invalid args", field="args")
        stdin = request.get("stdin", "")
        if not isinstance(stdin, str) or len(stdin) > 4096 or any(ord(ch) < 32 and ch not in "\n\r\t" for ch in stdin): raise PluginHostError("invalid_request", "invalid stdin", field="stdin")
        raw_meta = request.get("metadata", {})
        if not isinstance(raw_meta, Mapping) or len(raw_meta) > 16 or any(not isinstance(k, str) or not 1 <= len(k) <= 40 or any(ord(c) < 32 for c in k) or not isinstance(v, str) or len(v) > 200 or any(ord(c) < 32 for c in v) for k, v in raw_meta.items()):
            raise PluginHostError("invalid_request", "invalid metadata", field="metadata")
        metadata = dict(sorted(raw_meta.items()))
        for field_name, text in (("code", code), ("stdin", stdin), *[(f"metadata.{k}", v) for k, v in metadata.items()]):
            hits = _secret_lines(text)
            if hits: raise PluginHostError("secret_detected", f"credential pattern in {field_name} at line {hits[0]}", field=field_name, details={"field": field_name, "line": hits[0]})
        digest, ext = _sha256(code), spec["extensions"][clean]
        plan = {"status": "planned", "plugin": "runtime-plugin", "runtime": name, "language": clean, "extension": ext, "code_digest": digest, "code_bytes": size,
            "stdin_digest": _sha256(stdin) if stdin else None, "stdin_bytes": len(stdin.encode("utf-8")), "timeout_ms": timeout, "memory_limit_mb": memory, "permissions": permissions,
            "args": list(raw_args), "metadata": metadata, "limits": {"max_code_bytes": spec["max_code_bytes"], "max_timeout_ms": spec["max_timeout_ms"], "max_memory_mb": spec["max_memory_mb"], "max_args": 16, "max_stdin_chars": 4096},
            "steps": [f"resolve runtime context {name}", f"verify sandbox permissions {','.join(permissions) or 'none'}", f"stage source {clean} bytes={size} digest={digest}",
                      f"apply limits timeout_ms={timeout} memory_limit_mb={memory}", f"invoke runtime adapter for {ext} (planning only)"], "spawned": False, "host_api_version": host_api_version}
        plan["plan_digest"] = _sha256(_canonical(plan)); plan["authorized"] = True; return plan
def _views(document: Mapping[str, Any]) -> list[dict[str, Any]]:
    used: set[str] = set(); views = []
    for index, section in enumerate(document.get("sections", []), start=1):
        heading = section["heading"].strip(); base = re.sub(r"[^a-z0-9]+", "-", heading.lower()).strip("-") or "section"; slug, count = base, 2
        while slug in used: slug, count = f"{base}-{count}", count + 1
        used.add(slug); text = section["content"].replace("\r\n", "\n").replace("\r", "\n").strip()
        views.append({"index": index, "heading": heading, "slug": slug, "paragraphs": [" ".join(p.split()) for p in re.split(r"\n\s*\n", text) if p.strip()]})
    return views
def _render_html(document: Mapping[str, Any], options: Mapping[str, Any]) -> tuple[str, dict[str, Any]]:
    title, views = html.escape(document["title"].strip()), _views(document)
    lines = ["<!DOCTYPE html>", f'<html lang="{html.escape(options["lang"], quote=True)}">', "<head>", '<meta charset="utf-8">',
             f'<meta name="mam-module" content="{html.escape(document["id"], quote=True)}">', f'<meta name="mam-version" content="{html.escape(str(document.get("version", "0.0.0")), quote=True)}">',
             f"<title>{title}</title>", "</head>", f'<body class="theme-{options["theme"]}">', f"<h1>{title}</h1>"]
    if options["include_toc"]: lines.extend(['<nav class="toc">', "<ul>", *(f'<li><a href="#{v["slug"]}">{html.escape(v["heading"])}</a></li>' for v in views), "</ul>", "</nav>"])
    paragraphs = 0
    for view in views:
        lines.extend([f'<section id="{view["slug"]}" data-section="{html.escape(view["heading"], quote=True)}">', f"<h2>{html.escape(view['heading'])}</h2>"])
        for paragraph in view["paragraphs"]: lines.append(f"<p>{html.escape(paragraph)}</p>"); paragraphs += 1
        lines.append("</section>")
    lines.extend(["</body>", "</html>"])
    return "\n".join(lines), {"title": document["title"].strip(), "module_id": document["id"], "theme": options["theme"], "paragraph_count": paragraphs,
                              "sections": [{"heading": v["heading"], "anchor": v["slug"]} for v in views]}
def _render_pdf(document: Mapping[str, Any], options: Mapping[str, Any]) -> tuple[str, dict[str, Any]]:
    title, width, per_page, version = document["title"].strip(), options["wrap"], options["lines_per_page"], str(document.get("version", "0.0.0"))
    lines, headings, views = ["MAM Export", title, f"Module: {document['id']} v{version}", ""], [], _views(document)
    for position, view in enumerate(views):
        headings.append((view["heading"], len(lines))); lines.append(f"## {view['heading']}")
        for paragraph in view["paragraphs"]:
            lines.extend(textwrap.wrap(paragraph, width=width, break_long_words=True, break_on_hyphens=False, replace_whitespace=True) or [""]); lines.append("")
        if position != len(views) - 1 and lines[-1] != "": lines.append("")
    pages = [lines[s:s + per_page] for s in range(0, len(lines), per_page)] or [[""]]; toc = [{"title": h, "page": i // per_page + 1} for h, i in headings]
    payload = {"schema": PDF_SCHEMA, "title": title, "module": {"id": document["id"], "version": version}, "page_size": options["page_size"], "page_count": len(pages),
               "pages": [{"number": n, "lines": p} for n, p in enumerate(pages, start=1)], "toc": toc,
               "metadata": {"producer": "MAM Export Plugin", "format": "pdf-style", "lines_per_page": per_page, "wrap": width, "metadata": dict(document.get("metadata", {}))}}
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False), {"structured": payload, "page_count": len(pages), "line_count": len(lines), "toc": toc}
def _render_docx(document: Mapping[str, Any], options: Mapping[str, Any]) -> tuple[str, dict[str, Any]]:
    title, version, views = document["title"].strip(), str(document.get("version", "0.0.0")), _views(document); toc = [{"text": v["heading"], "anchor": v["slug"]} for v in views]
    body: list[dict[str, Any]] = [{"type": "heading", "level": 1, "style": "Heading1", "text": title, "anchor": "title"}]
    if options["include_toc"]: body.append({"type": "toc", "style": "TOCHeading", "entries": [dict(i) for i in toc]})
    sections = []
    for view in views:
        body.append({"type": "heading", "level": 2, "style": "Heading2", "text": view["heading"], "anchor": view["slug"]})
        for paragraph in view["paragraphs"]: body.append({"type": "paragraph", "style": "Normal", "text": paragraph, "runs": [{"text": paragraph}]})
        sections.append({"index": view["index"], "heading": view["heading"], "anchor": view["slug"], "paragraph_count": len(view["paragraphs"])})
    payload = {"schema": DOCX_SCHEMA, "content_type": DOCX_MEDIA_TYPE, "core_properties": {"title": title, "creator": options["creator"], "subject": document["id"],
               "version": version, "orientation": options["orientation"]}, "include_toc": options["include_toc"], "toc": toc, "sections": sections, "body": body, "metadata": dict(document.get("metadata", {}))}
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False), {"structured": payload, "block_count": len(body), "toc": [dict(i) for i in toc]}
class ExportHandler:
    """Reference handler for the export-plugin contract."""
    def __init__(self) -> None:
        self._formats = {"html": (".html", "text/html", _render_html), "pdf": (".pdf", "application/pdf", _render_pdf), "docx": (".docx", DOCX_MEDIA_TYPE, _render_docx)}
    def check_permission(self, grants: Any = ()) -> list[str]:
        tokens = list(_grants(grants))
        if not _has_permission(tokens, "filesystem.write"): raise PluginHostError("permission_denied", "missing required permission: filesystem.write", field="grants", details={"required": "filesystem.write", "granted": tokens})
        return tokens
    def validate_document(self, document: Any) -> dict[str, Any]:
        diags: list[dict[str, Any]] = []
        def add(code: str, message: str, path: str, sev: str = "error", line: int = 0) -> None: diags.append({"code": code, "severity": sev, "message": message, "path": path, "line": line})
        if not isinstance(document, Mapping):
            add("invalid_document", "document must be an object", ""); return {"valid": False, "title": "", "section_count": 0, "character_count": 0, "diagnostics": diags}
        doc_id, title, version = document.get("id"), document.get("title"), document.get("version", "0.0.0")
        if not isinstance(doc_id, str) or not re.fullmatch(r"[a-z0-9][a-z0-9._-]*", doc_id): add("invalid_field", "invalid id", "id")
        if not _printable(title) or not title.strip() or len(title) > 200: add("invalid_field", "invalid title", "title"); title = ""
        if not isinstance(version, str) or not VERSION_RE.fullmatch(version): add("invalid_field", "invalid version", "version")
        metadata = document.get("metadata", {})
        if not isinstance(metadata, Mapping): add("invalid_field", "invalid metadata", "metadata"); metadata = {}
        sections = document.get("sections")
        if not isinstance(sections, list) or not sections: add("missing_sections", "sections must be a non-empty list", "sections"); sections = []
        chars, seen = len(title), {}
        for index, section in enumerate(sections):
            path = f"sections[{index}]"
            if not isinstance(section, Mapping): add("invalid_section", "section must be an object", path); continue
            heading, content = section.get("heading"), section.get("content")
            if not _printable(heading) or not heading.strip() or len(heading) > 120: add("invalid_section", "invalid heading", path + ".heading"); heading = ""
            if not isinstance(content, str) or any(ord(ch) < 32 and ch not in "\n\r\t" for ch in content): add("invalid_section", "invalid content", path + ".content"); content = ""
            chars += len(heading) + len(content)
            if heading:
                key = heading.strip().casefold()
                if key in seen: add("duplicate_heading", "duplicate heading", path + ".heading", "warning")
                seen[key] = index
                for n in _secret_lines(heading): add("secret_detected", f"credential in heading at line {n}", path + ".heading", line=n)
            for n in _secret_lines(content): add("secret_detected", f"credential in content at line {n}", path + ".content", line=n)
        for key, value in metadata.items():
            if not isinstance(key, str) or not key or not isinstance(value, str): add("invalid_field", "metadata must contain string pairs", "metadata"); continue
            chars += len(key) + len(value)
            for n in _secret_lines(value): add("secret_detected", f"credential in metadata at line {n}", f"metadata.{key}", line=n)
        if title:
            for n in _secret_lines(title): add("secret_detected", f"credential in title at line {n}", "title", line=n)
        if chars > 200000: add("document_too_large", "document too large", "sections")
        return {"valid": not any(d["severity"] == "error" for d in diags), "title": title, "section_count": len(sections), "character_count": chars, "diagnostics": diags}
    def negotiate(self, accept: str = "*/*") -> dict[str, Any]:
        if not isinstance(accept, str): raise PluginHostError("invalid_accept_header", "accept must be a string", field="accept")
        ranges: list[tuple[str, float]] = []
        for part in (accept.strip() or "*/*").split(","):
            tokens = [t.strip() for t in part.split(";") if t.strip()]
            if not tokens or not ACCEPT_RE.fullmatch(tokens[0].lower()): continue
            quality, valid = 1.0, True
            for param in tokens[1:]:
                if param.lower().startswith("q="):
                    try: quality = float(param[2:].strip())
                    except ValueError: valid = False
                    valid = valid and 0.0 <= quality <= 1.0
            if valid: ranges.append((tokens[0].lower(), quality))
        if not ranges: raise PluginHostError("invalid_accept_header", f"no valid media ranges in {accept!r}", field="accept")
        best: tuple[float, int, str, str] | None = None
        for name in sorted(self._formats):
            mtype = self._formats[name][1]
            for mrange, quality in ranges:
                if quality <= 0: continue
                spec = 3 if mrange == mtype else 1 if mrange == "*/*" else 2 if mrange.endswith("/*") and mrange.split("/")[0] == mtype.split("/")[0] else 0
                if spec:
                    cand = (quality, spec, name, mrange)
                    if best is None or (-cand[0], -cand[1], cand[2]) < (-best[0], -best[1], best[2]): best = cand
        if best is None: raise PluginHostError("not_acceptable", f"no registered format satisfies {accept!r}", field="accept")
        quality, spec, name, matched = best; ext, mtype, _ = self._formats[name]
        return {"format": name, "media_type": mtype, "extension": ext, "quality": quality, "specificity": spec, "matched": matched}
    def _options(self, format_name: str, options: Any) -> dict[str, Any]:
        if options is None: options = {}
        if not isinstance(options, Mapping): raise PluginHostError("invalid_options", "options must be an object", field="options")
        unknown = sorted(set(options) - set(DEFAULT_EXPORT_OPTIONS[format_name]))
        if unknown: raise PluginHostError("unknown_option", f"unknown option(s): {', '.join(unknown)}", field="options")
        merged = {**DEFAULT_EXPORT_OPTIONS[format_name], **dict(options)}
        if format_name == "html":
            if merged["theme"] not in ("light", "dark") or not isinstance(merged["include_toc"], bool) or not isinstance(merged["lang"], str): raise PluginHostError("invalid_options", "invalid html option", field="options")
        elif format_name == "pdf":
            if merged["page_size"] not in ("A4", "Letter"): raise PluginHostError("invalid_options", "invalid page_size", field="page_size")
            for key, low, high in (("lines_per_page", 10, 60), ("wrap", 20, 120)):
                if isinstance(merged[key], bool) or not isinstance(merged[key], int) or not low <= merged[key] <= high: raise PluginHostError("invalid_options", f"invalid {key}", field=key)
        elif not isinstance(merged["include_toc"], bool) or merged["orientation"] not in ("portrait", "landscape") or not _printable(merged["creator"]):
            raise PluginHostError("invalid_options", "invalid docx option", field="options")
        return merged
    def export(self, format_name: str, document: Any, *, grants: Any = (), options: Mapping[str, Any] | None = None, filename: str | None = None) -> dict[str, Any]:
        spec = self._formats.get(format_name)
        if spec is None: raise PluginHostError("unsupported_format", f"format is not registered: {format_name!r}", field="format")
        self.check_permission(grants); validation = self.validate_document(document)
        if not validation["valid"]: raise PluginHostError("invalid_document", "document failed validation", field="document", details={"diagnostics": validation["diagnostics"]})
        merged = self._options(format_name, options); chosen = filename if filename is not None else merged.get("filename"); chosen = chosen if chosen is not None else document["id"].strip().lower() + spec[0]
        if not isinstance(chosen, str) or not 1 <= len(chosen) <= 120 or not FILENAME_RE.fullmatch(chosen) or ".." in chosen or not chosen.endswith(spec[0]):
            raise PluginHostError("invalid_filename", f"filename must end in {spec[0]}", field="filename")
        output, extra = spec[2](document, merged)
        return {"format": format_name, "media_type": spec[1], "extension": spec[0], "filename": chosen, "valid": True, "checksum": _sha256(output), "size_bytes": len(output.encode("utf-8")),
                "output": output, "diagnostics": validation["diagnostics"], "details": extra, "metadata": {"title": validation["title"], "module_id": document["id"], "version": str(document.get("version", "0.0.0"))}}
class _LifecycleAbort(Exception):
    """Internal control-flow exception carrying the structured host failure."""
    def __init__(self, error: PluginHostError) -> None:
        super().__init__(error.message); self.error = error
def simulate_lifecycle(*, host_api_version: str = HOST_API_VERSION, grants: Any = DEMO_GRANTS, accept: str = DEFAULT_ACCEPT) -> dict[str, Any]:
    """Run the deterministic end-to-end plugin host lifecycle across all five plugins."""
    _parse_version(host_api_version); tokens = _grants(grants); trace: list[dict[str, Any]] = []; outcomes: dict[str, Any] = {}
    matrix = [{"plugin": p.id, "permission": perm, "granted": _has_permission(tokens, perm)} for p in PLUGINS for perm in p.permissions]
    def rec(plugin_id: str, capability: str, action: Callable[[], Any], summary: Callable[[Any], dict[str, Any]]) -> Any:
        entry: dict[str, Any] = {"step": len(trace) + 1, "plugin": plugin_id, "capability": capability}
        try: value = action()
        except PluginHostError as error: entry.update({"status": "error", "code": error.code, "message": error.message}); trace.append(entry); raise _LifecycleAbort(error) from error
        entry.update({"status": "ok", **summary(value)}); trace.append(entry); return value
    try:
        custom = CustomSectionHandler(); mermaid = "flowchart TD\n    A[Register section] --> B{Valid diagram?}\n    B -->|yes| C[Render output]\n    B -->|no| D[Report diagnostics]"
        registration = rec("custom-section", "register-section", lambda: custom.register("diagram", ["flow", "chart"], description="Mermaid diagram section", diagram_kinds=["flowchart", "sequence"], host_api_version=host_api_version), lambda v: {"section": v["section"]["name"], "registry_size": v["registry_size"]})
        validation = rec("custom-section", "validate-section", lambda: custom.validate("flow", mermaid, host_api_version=host_api_version), lambda v: {"valid": v["valid"], "diagram_kind": v["diagram_kind"], "node_count": v["node_count"], "edge_count": v["edge_count"]})
        rejected = rec("custom-section", "validate-section", lambda: custom.validate("chart", "flowchart TD\n    A[Start --> B[End]", host_api_version=host_api_version), lambda v: {"valid": v["valid"], "codes": [i["code"] for i in v["diagnostics"]]})
        rendered_md = rec("custom-section", "render-section", lambda: custom.render("diagram", mermaid, host_api_version=host_api_version), lambda v: {"format": v["format"], "digest": v["digest"], "bytes": len(v["output"])})
        rendered_html = rec("custom-section", "render-section", lambda: custom.render("chart", mermaid, output_format="html", host_api_version=host_api_version), lambda v: {"format": v["format"], "digest": v["digest"], "bytes": len(v["output"])})
        outcomes["custom-section"] = {"registration": registration, "validation": validation, "rejected": rejected, "rendered": {"markdown": rendered_md, "html": rendered_html}}
        validator = ValidationHandler(); document = {"id": "plugin-demo", "name": "Plugin Demo Module", "version": "2.0.0", "type": "module", "description": "Demonstrates deterministic plugin validation rules and security checks.", "tags": ["plugin", "validation", "example"],
            "sections": [{"heading": "Purpose", "content": "Describe deterministic plugin behavior."}, {"heading": "Rules", "content": "Validate identity, sections, tags, and permissions."}], "permissions": {"filesystem": ["read"], "memory": ["read", "write"], "exec": ["allowed"]}}
        rules = rec("validation-plugin", "check-rules", lambda: validator.check_rules(document, grants=tokens), lambda v: {"valid": v["valid"], "findings": len(v["findings"]), "rules": v["rule_count"]})
        security = rec("validation-plugin", "check-security", lambda: validator.check_security(document, grants=tokens), lambda v: {"valid": v["valid"], "findings": len(v["findings"]), "risk_level": v["risk_level"], "rules": v["rule_count"]})
        outcomes["validation-plugin"] = {"rules": rules, "security": security, "document": document}
        clock = LogicalClock(1000.0); memory = MemoryHandler(clock); value = {"canonical": validation["canonical"], "digest": rendered_md["digest"], "kind": validation["diagram_kind"]}
        stored = rec("memory-plugin", "store", lambda: memory.store("section:diagram", value, backend="memory", namespace="plugin-host", ttl=60, grants=tokens), lambda v: {"stored": v["stored"], "expires_at": v["expires_at"], "bytes": v["bytes"]})
        initial = rec("memory-plugin", "retrieve", lambda: memory.retrieve("section:diagram", backend="memory", namespace="plugin-host", grants=tokens), lambda v: {"found": v["found"], "ttl_remaining": v["ttl_remaining"], "access_count": v["access_count"]})
        expiration = rec("memory-plugin", "expire", lambda: memory.expire("section:diagram", 10, backend="memory", namespace="plugin-host", grants=tokens), lambda v: {"found": v["found"], "expires_at": v["expires_at"], "ttl": v["ttl"]})
        clock.advance(10.0)
        after_expiry = rec("memory-plugin", "retrieve", lambda: memory.retrieve("section:diagram", backend="memory", namespace="plugin-host", default="expired", grants=tokens), lambda v: {"found": v["found"], "value": v["value"]})
        outcomes["memory-plugin"] = {"store": stored, "initial_lookup": initial, "expire": expiration, "after_expiry": after_expiry, "clock": clock(), "counters": dict(memory._counters)}
        runtime = RuntimeHandler()
        capabilities = rec("runtime-plugin", "report-capabilities", lambda: runtime.report_capabilities(language="typescript", grants=tokens, host_api_version=host_api_version), lambda v: {"runtime_count": v["runtime_count"], "compatible_runtimes": v["compatible_runtimes"], "host_compatible": v["host_compatible"]})
        request = {"language": "TypeScript", "code": "export const value: number = 42;\n", "timeout_ms": 2500, "memory_limit_mb": 128, "permissions": ["wasm"], "args": ["--format", "json"], "stdin": "input\n", "metadata": {"plugin": "runtime-plugin"}}
        execution = rec("runtime-plugin", "execute-code", lambda: runtime.execute_code(request, grants=tokens, host_api_version=host_api_version), lambda v: {"runtime": v["runtime"], "extension": v["extension"], "authorized": v["authorized"], "spawned": v["spawned"], "plan_digest": v["plan_digest"]})
        outcomes["runtime-plugin"] = {"capabilities": capabilities, "execution": execution}
        exporter = ExportHandler(); negotiation = exporter.negotiate(accept)
        export_document = {"id": "plugin-demo", "title": "Plugin Host Lifecycle Report", "version": "2.0.0", "metadata": {"owner": "MAM Examples", "runtime": execution["runtime"]},
            "sections": [{"heading": "Purpose", "content": "Demonstrates deterministic plugin lifecycle composition and validation."}, {"heading": "Artifacts", "content": "Section, validation, memory, runtime, and export handlers ran without side effects."}]}
        html_export = rec("export-plugin", "export-html", lambda: exporter.export("html", export_document, grants=tokens, options={"include_toc": True, "theme": "light"}), lambda v: {"format": v["format"], "filename": v["filename"], "checksum": v["checksum"], "size_bytes": v["size_bytes"]})
        pdf_export = rec("export-plugin", "export-pdf", lambda: exporter.export("pdf", export_document, grants=tokens, options={"page_size": "A4", "lines_per_page": 45, "wrap": 80}), lambda v: {"format": v["format"], "filename": v["filename"], "checksum": v["checksum"], "size_bytes": v["size_bytes"]})
        docx_export = rec("export-plugin", "export-docx", lambda: exporter.export("docx", export_document, grants=tokens, options={"include_toc": True}), lambda v: {"format": v["format"], "filename": v["filename"], "checksum": v["checksum"], "size_bytes": v["size_bytes"]})
        outcomes["export-plugin"] = {"negotiation": negotiation, "html": html_export, "pdf": pdf_export, "docx": docx_export}
        denied = []
        for plugin_id, capability, action in (("export-plugin", "export-html", lambda: exporter.export("html", export_document, grants=())), ("runtime-plugin", "report-capabilities", lambda: runtime.report_capabilities(grants=()))):
            try: action()
            except PluginHostError as error: denied.append({"plugin": plugin_id, "capability": capability, "code": error.code, "field": error.field, "required": error.details.get("required", error.details.get("missing"))})
        return {"status": "ok", "host_api_version": host_api_version, "trace": trace, "outcomes": outcomes, "permissions": {"grants": list(tokens), "matrix": matrix}, "denied_probes": denied}
    except _LifecycleAbort as abort:
        return {"status": "error", "host_api_version": host_api_version, "trace": trace, "outcomes": outcomes, "errors": [abort.error.to_dict()], "permissions": {"grants": list(tokens), "matrix": matrix}, "denied_probes": []}
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [i.format() for i in report.diagnostics if i.severity == "error"]; warnings = [i.format() for i in report.diagnostics if i.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": [list(e) for e in report.edges], "dependencies": {k: list(v) for k, v in report.dependencies.items()}, "diagnostics": [i.to_dict() for i in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping): result.update({"status": "error", "reason": "invalid payload", "errors": errors + ["INVALID_PAYLOAD: payload must be an object"]}); return result
    options = dict(payload or {}); unknown = sorted(set(options) - {"host_api_version", "grants", "accept"})
    if unknown: result.update({"status": "error", "reason": "unknown payload keys", "errors": errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]}); return result
    host_api_version = options.get("host_api_version", HOST_API_VERSION)
    try: _parse_version(host_api_version)
    except PluginHostError as error: result.update({"status": "error", "reason": "invalid host API version", "errors": errors + [f"INVALID_HOST_API_VERSION: {error.message}"]}); return result
    accept = options.get("accept", DEFAULT_ACCEPT)
    if not isinstance(accept, str) or not accept.strip(): result.update({"status": "error", "reason": "invalid payload", "errors": errors + ["INVALID_PAYLOAD: accept must be a non-empty string"]}); return result
    lifecycle = simulate_lifecycle(host_api_version=host_api_version, grants=options.get("grants", DEMO_GRANTS), accept=accept)
    result.update({"payload": options, "host_api_version": host_api_version, "trace": lifecycle["trace"], "result": lifecycle.get("outcomes", {}), "permissions": lifecycle["permissions"], "denied_probes": lifecycle["denied_probes"]})
    if lifecycle["status"] != "ok":
        result.update({"status": "error", "reason": "plugin lifecycle failed", "error_details": lifecycle.get("errors", []), "errors": errors + [f"{i['code'].upper()}: {i['message']}" for i in lifecycle.get("errors", [])]})
    return result
```

## Tests

### Input

```yaml
mode: demo
host_api_version: "1.4.0"
```

### Expected

```yaml
status: ok
module_count: 5
```

```python
def test_registry_order_and_inventory():
    report = validate_composition()
    assert report.ok and report.modules == MODULES
    assert report.order == ("custom-section", "validation-plugin", "memory-plugin", "runtime-plugin", "export-plugin")
    assert len(report.edges) == 4 and len(PLUGIN_CAPABILITIES) == 13
    assert set(PLUGIN_CAPABILITIES) <= set(CAPABILITIES) and "orchestrate" in CAPABILITIES
    inv = inventory()
    assert inv["count"] == 5 and inv["capabilities"]["check-rules"] == ["validation-plugin"]
    assert inv["hooks"]["export-docx"] == ["export-plugin"]


def test_registry_failure_modes():
    duplicate = PLUGINS + (PLUGINS[0],)
    assert "DUPLICATE_PLUGIN_ID" in {d.code for d in validate_registry(duplicate)}
    conflict = PLUGINS + (PluginSpec("extra", "Extra", "x", ("g",), "extra", ("h",), ("store",), ("i",), ("o",), ("filesystem.read",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    empty = (PluginSpec("blank", "", "", (), "", (), (), (), (), ()),)
    codes = {d.code for d in validate_registry(empty)}
    assert {"EMPTY_PLUGIN_NAME", "EMPTY_CONTRACT", "MISSING_GUARANTEES", "EMPTY_LIFECYCLE",
            "MISSING_HOOKS", "EMPTY_CAPABILITIES", "EMPTY_INPUTS", "EMPTY_OUTPUTS",
            "MISSING_PERMISSIONS"} <= codes
    local = (PluginSpec("dup", "Dup", "x", ("g",), "s", ("h",), ("a", "a"), ("i",), ("o",), ("filesystem.read",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry(local)}
    bad_refs = (PluginSpec("one", "One", "x", ("g",), "s", ("h",), ("c1",), ("i",), ("o",), ("filesystem.read",),
                           requires=("missing", "one", "missing")),)
    assert {"UNKNOWN_REQUIREMENT", "SELF_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= {d.code for d in validate_registry(bad_refs)}
    invalid = (PluginSpec("bad", "Bad", "x", ("g",), "s", ("h",), ("c2",), ("i",), ("o",), ("filesystem.read",),
                          host_api_range="~1.0.0", version="2.0"),)
    assert {"INVALID_VERSION", "INVALID_HOST_API_RANGE"} <= {d.code for d in validate_registry(invalid)}


def test_graph_cycle_and_edge_failures():
    a = PluginSpec("a", "A", "x", ("g",), "s", ("h",), ("a1",), ("i",), ("o",), ("filesystem.read",), requires=("b",))
    b = PluginSpec("b", "B", "x", ("g",), "s", ("h",), ("b1",), ("i",), ("o",), ("filesystem.read",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == () and any(d.code == "PLUGIN_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "PLUGIN_CYCLE"} <= {d.code for d in report.diagnostics}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    assert "DANGLING_EDGE_SOURCE" in {d.code for d in validate_edges((("ghost", "a"),), ("a",))}


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["inventory"]["count"] == 5
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["plugins"]] == list(MODULES)
    assert all(item["contract"] and item["guarantees"] and item["hooks"] for item in inv["inventory"]["plugins"])


def test_demo_lifecycle_success_and_determinism():
    result = run_system("demo")
    assert result["status"] == "ok" and result["mode"] == "demo"
    assert result["modules"] == list(MODULES) and len(result["order"]) == 5
    assert {step["plugin"] for step in result["trace"]} == set(MODULES)
    out = result["result"]
    assert out["custom-section"]["validation"]["valid"] is True
    assert out["custom-section"]["rejected"]["valid"] is False
    assert [d["code"] for d in out["custom-section"]["rejected"]["diagnostics"]] == ["no_edges", "unbalanced_brackets"]
    assert out["custom-section"]["rendered"]["markdown"]["output"].startswith("<!-- mam:section")
    assert out["validation-plugin"]["rules"]["valid"] is True
    assert out["validation-plugin"]["security"]["risk_level"] == "none"
    assert out["memory-plugin"]["initial_lookup"]["found"] is True
    assert out["memory-plugin"]["after_expiry"]["found"] is False
    assert out["runtime-plugin"]["execution"]["authorized"] is True
    assert out["runtime-plugin"]["execution"]["spawned"] is False
    assert out["runtime-plugin"]["capabilities"]["compatible_runtimes"] == ["bun", "deno"]
    exports = out["export-plugin"]
    assert exports["negotiation"]["format"] == "html"
    assert exports["html"]["output"].startswith("<!DOCTYPE html>")
    assert json.loads(exports["pdf"]["output"])["schema"] == PDF_SCHEMA
    assert json.loads(exports["docx"]["output"])["schema"] == DOCX_SCHEMA
    assert all(item["code"] == "permission_denied" for item in result["denied_probes"])
    assert run_system("demo") == result


def test_demo_permission_host_and_payload_errors():
    assert run_system("demo", {"grants": ["filesystem.*", "memory.*", "exec.*"]})["status"] == "ok"
    denied = run_system("demo", {"grants": ["filesystem.read"]})
    assert denied["status"] == "error" and denied["error_details"][0]["code"] == "permission_denied"
    incompatible = run_system("demo", {"host_api_version": "2.0.0"})
    assert incompatible["status"] == "error" and incompatible["error_details"][0]["code"] == "invalid_section"
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", "not-an-object")["status"] == "error"
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and "INVALID_PAYLOAD" in unknown["errors"][0]
    bad_version = run_system("demo", {"host_api_version": "2.0"})
    assert bad_version["status"] == "error" and "INVALID_HOST_API_VERSION" in bad_version["errors"][0]
```

## Examples

```python
result = run_system("demo")
print(result["status"], len(result["modules"]), len(result["trace"]))
print(result["result"]["custom-section"]["rendered"]["markdown"]["digest"][:19])
print(result["result"]["runtime-plugin"]["execution"]["plan_digest"][:19])
print(result["result"]["export-plugin"]["html"]["filename"], result["result"]["export-plugin"]["html"]["checksum"][:19])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- Composes exactly five plugin modules with all dependencies declared in frontmatter.
- Diagnoses duplicate ids and local capabilities, capability conflicts, empty fields, invalid
  versions or ranges, unknown/self/duplicate requirements, dangling/self/duplicate edges, and cycles.
- Orders the lifecycle deterministically from `custom-section` through `validation-plugin`,
  `memory-plugin`, `runtime-plugin`, and `export-plugin`.
- Exposes contracts, guarantees, lifecycle stages, hooks, inputs, outputs, permissions, host API
  ranges, and requirements for inventory and audit.
- Demo mode exercises all five plugins with embedded contract-consistent reference handlers.
- All modes are deterministic, offline, stdlib-only, and free of external side effects.

## Failure Modes

| Condition | Diagnostic or Error Code | Remedy |
|-----------|--------------------------|--------|
| Duplicate plugin id | `DUPLICATE_PLUGIN_ID` | Remove or rename the duplicate plugin |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per plugin |
| Empty contract or metadata | `EMPTY_*`, `MISSING_*` | Declare all contract, hook, permission, input, and output fields |
| Invalid version or range | `INVALID_VERSION` / `INVALID_HOST_API_RANGE` | Use semantic versions and comparator ranges |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference another declared plugin id |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Use unique edges between declared plugin ids |
| Lifecycle cycle | `PLUGIN_CYCLE` / `UNORDERED_PLUGIN` | Remove the back edge that closes the cycle |
| Missing permission grant | `permission_denied` | Supply the declared permission token or wildcard |
| Malformed grants | `invalid_grants` | Pass a token string, collection, or grants mapping |
| Invalid section content | `invalid_section` or section diagnostics | Fix Mermaid structure, markers, or host API version |
| Memory TTL or capacity errors | `invalid_ttl` / `backend_full` | Use positive TTLs and bounded backend capacity |
| Runtime request errors | `invalid_limit` / `permission_not_supported` / `secret_detected` | Fix request fields and remove credentials |
| Export validation errors | `invalid_document` / `invalid_options` / `unsupported_format` | Fix document, options, or format name |
| Invalid mode or payload | `SystemError` / `INVALID_PAYLOAD` | Use supported modes and payload keys |

## Quick Reference

- `PLUGINS`, `MODULES`, `EDGES`, `CAPABILITIES`: registry metadata and composition graph.
- `validate_registry()`, `validate_edges()`, `validate_composition()`: registry and graph checks.
- `topological_order()`: deterministic lifecycle order with cycle diagnostics.
- `inventory()`: contracts, guarantees, hooks, permissions, and capability ownership report.
- `CustomSectionHandler`, `ValidationHandler`, `MemoryHandler`, `RuntimeHandler`, `ExportHandler`:
  embedded reference handlers used by demo mode.
- `simulate_lifecycle(host_api_version=..., grants=..., accept=...)`: deterministic host lifecycle.
- `run_system(mode, payload)`: run validate, inventory, or demo.

## Related Modules

- [Custom Section](./modules/custom-section.mam)
- [Validation Plugin](./modules/validation-plugin.mam)
- [Memory Plugin](./modules/memory-plugin.mam)
- [Runtime Plugin](./modules/runtime-plugin.mam)
- [Export Plugin](./modules/export-plugin.mam)

## References

- [Plugins README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
