---
# MAM Metadata
id: examples-extension
name: Extension System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five extension point modules — lifecycle hooks, document validators,
  storage providers, command palette, and formatters — into one validated host
  with deterministic composition order, structured inventory, and an offline
  end-to-end extension host demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - extension

dependencies:
  - name: example-extension
    version: ">=2.0.0"
  - name: example-hook-extension
    version: ">=2.0.0"
  - name: example-validator-extension
    version: ">=2.0.0"
  - name: example-provider-extension
    version: ">=2.0.0"
  - name: example-command-extension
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

# Extension System

## Purpose

The Extension System is the composition root for the `extension` example. It wires lifecycle hooks,
validators, storage providers, commands, and formatters into one deterministic offline host. Every
module declares a contract, typed inputs and outputs, host API range, guarantees, requirements, and
unique capabilities. The system validates the registry and graph before work, exposes `validate`,
`inventory`, and `demo` modes through `run_system(...)`, and runs an end-to-end host scenario with
pure reference handlers, host API filtering, structured results, and an ordered trace.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `host_api`, `document`, `records` |
| host_api | string | No | Host API version for demo mode; defaults to `1.4.0` |
| document | object | No | Document passed to the publish validation gate |
| records | list | No | Flat record objects rendered by the formatter extension point |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok`, `invalid_document`, or `error` |
| mode | string | Requested execution mode |
| modules / order | list | Module ids in registry order; deterministic dependency order |
| capabilities / edges | list | Capability union; edges from prerequisite to dependent |
| dependencies | object | Declared requirements for each module |
| host_api / host_api_range | string | Evaluated host API version and system range |
| diagnostics / errors / warnings | list | Structured and formatted validation or execution messages |
| inventory | object | Module metadata and capability ownership report |
| demo / trace | object / list | Results per extension point and ordered host steps |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-extension` | Formatter Extension Point | Priority registry, API admission, copied catalogues | `register`, `resolve`, `list_formatters` |
| `example-hook-extension` | Lifecycle Hook Extension Point | Priority dispatch, failure policies, trace | `register_hook`, `unregister_hook`, `dispatch_hook`, `list_hooks` |
| `example-validator-extension` | Document Validator Extension Point | Phase and media gates, isolated runs | `register_validator`, `unregister_validator`, `run_validators`, `list_validators` |
| `example-provider-extension` | Storage Provider Extension Point | Deterministic selection, injected-clock health | `register_provider`, `select_provider`, `provider_health`, `list_providers` |
| `example-command-extension` | Command Palette Extension Point | Namespaced commands, schemas, guarded invoke | `register_command`, `unregister_command`, `invoke_command`, `list_commands` |

## Composition Order

The modules form one acyclic host chain: edge `source -> target` means `target` depends on
`source`; every requirement is represented by an edge, all module capabilities are disjoint, and
host API compatibility is evaluated against `1.4.0` inside `>=1.0.0 <2.0.0`.

| Step | Module | Requires | Host Responsibility |
|------|--------|----------|---------------------|
| 1 | `example-hook-extension` | none | Register extensions and dispatch lifecycle phases |
| 2 | `example-validator-extension` | `example-hook-extension` | Run matching validators on copied documents |
| 3 | `example-provider-extension` | `example-validator-extension` | Select a compatible healthy storage provider |
| 4 | `example-command-extension` | `example-provider-extension` | Invoke guarded palette actions |
| 5 | `example-extension` | `example-command-extension` | Render output through the best formatter |

## Capabilities

### compose

Assemble the five module descriptors with contracts, inputs, outputs, guarantees, host API ranges,
requirements, and composition edges into an ordered, validated host composition.

### inventory

Report module counts, contracts, guarantees, compatibility flags, capability ownership, edges, and
the deterministic topological order as a structured inventory.

### orchestrate

Validate the registry and run a deterministic host scenario across hooks, validators, providers,
commands, and formatters, recording host API filtering decisions and an ordered trace.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, capability conflicts,
empty fields, invalid versions or ranges, unknown or self requirements, malformed, dangling, self,
or duplicate edges, and cycles without running the demo.

## Rules

- Module ids must be unique and non-empty; ids, names, contracts, types, versions, and ranges are required.
- Module capabilities must be unique locally and have exactly one owner across the registry.
- Versions use strict `MAJOR.MINOR.PATCH`; host API ranges use comparator syntax such as `>=1.0.0 <2.0.0`.
- Requirements and edges must reference declared module ids and must never form a cycle.
- Topological order is deterministic: hook -> validator -> provider -> command -> formatter.
- Demo uses fixed timestamps, sorted catalogues, and pure reference handlers; every mode is offline
  and performs no network access, filesystem writes, or secret handling.

## Workflow

```mermaid
flowchart LR
    Hooks[Lifecycle Hook Extension Point] --> Validators[Document Validator Extension Point]
    Validators --> Providers[Storage Provider Extension Point]
    Providers --> Commands[Command Palette Extension Point]
    Commands --> Formatters[Formatter Extension Point]
    Formatters --> Host[Extension Host Result]
```

## Python

```python
import copy
import heapq
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Iterable, Mapping, Sequence

SYSTEM_ID = "examples-extension"
HOST_API = "1.4.0"
HOST_API_RANGE = ">=1.0.0 <2.0.0"
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
VERSION_PATTERN = re.compile(r"^\d+\.\d+\.\d+$")
CONSTRAINT_PATTERN = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")
DEFAULT_DOCUMENT: dict[str, Any] = {
    "id": "release-notes", "media_type": "text/markdown", "title": "Extension Host Release Notes",
    "content": ("Lifecycle hooks, document validators, storage providers, commands, and "
                "formatters now compose behind one deterministic host API contract."),
    "tags": ["release", "extensions"]}
DEFAULT_RECORDS: tuple[dict[str, Any], ...] = tuple(
    {"name": name, "capabilities": count, "status": "ready"}
    for name, count in (("hooks", 4), ("validators", 4), ("providers", 4), ("commands", 4),
                        ("formatters", 3)))


class SystemError(ValueError):
    """Raised when system input, host version, or mode violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""
    severity: str
    code: str
    message: str
    source: str = SYSTEM_ID

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ModuleSpec:
    """Static contract and wiring metadata for one composed extension module."""
    id: str
    name: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    guarantees: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"
    host_api_range: str = HOST_API_RANGE
    type: str = "extension"


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec("example-extension", "Formatter Extension Point", "Priority registry, API admission, and copied catalogues",
               ("register", "resolve", "list_formatters"), ("name", "extension_id", "api_version", "render", "priority", "media_type"),
               ("registration", "formatter", "catalogue"),
               ("Highest priority wins; rejected registrations leave the registry unchanged", "Catalogue entries are defensive copies without render callables"),
               requires=("example-command-extension",)),
    ModuleSpec("example-hook-extension", "Lifecycle Hook Extension Point", "Priority dispatch, failure policies, trace, and diagnostics",
               ("register_hook", "unregister_hook", "dispatch_hook", "list_hooks"), ("hook", "extension_id", "handler", "api_version", "priority", "payload", "policy"),
               ("registration", "removed", "hooks", "dispatch"),
               ("Handlers run by descending priority then ascending extension id", "Payloads are deep-copied per handler and failures become diagnostics")),
    ModuleSpec("example-validator-extension", "Document Validator Extension Point", "Phase and media gates with isolated runs and sorted findings",
               ("register_validator", "unregister_validator", "run_validators", "list_validators"), ("validator_id", "extension_id", "phase", "severities", "media_types", "host_api_range", "handler", "priority", "document"),
               ("registration", "removed", "validators", "result"),
               ("Each matching validator receives an isolated document copy", "Findings normalize into deterministically sorted structured diagnostics"),
               requires=("example-hook-extension",)),
    ModuleSpec("example-provider-extension", "Storage Provider Extension Point", "Deterministic selection, cost and capability filters, injected-clock health",
               ("register_provider", "select_provider", "provider_health", "list_providers"), ("provider_id", "extension_id", "schemes", "host_api_range", "cost", "capabilities", "priority", "probe", "scheme", "required_capabilities"),
               ("registration", "selection", "health", "providers"),
               ("Selection ranks by priority, cost, then provider id independent of registration order", "Health is evaluated through the injected clock and never wall time"),
               requires=("example-validator-extension",)),
    ModuleSpec("example-command-extension", "Command Palette Extension Point", "Namespaced commands with schemas, permissions, and guarded invocation",
               ("register_command", "unregister_command", "invoke_command", "list_commands"), ("command_id", "title", "category", "owner", "handler", "when", "permissions", "args_schema", "args", "context"),
               ("registration", "removed", "commands", "invocation"),
               ("Namespace ownership is enforced and duplicate command ids are rejected atomically", "Handlers run only after compatibility, enablement, permission, and argument checks"),
               requires=("example-provider-extension",)),
)
COMPOSITION_CHAIN: tuple[str, ...] = ("example-hook-extension", "example-validator-extension",
                                      "example-provider-extension", "example-command-extension",
                                      "example-extension")
MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple(zip(COMPOSITION_CHAIN, COMPOSITION_CHAIN[1:]))
MODULE_CAPABILITIES = tuple(sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated extension host composition."""
    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order),
                "capabilities": list(self.capabilities), "edges": [list(edge) for edge in self.edges],
                "dependencies": {key: list(value) for key, value in self.dependencies.items()},
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def _is_blank(value: Any) -> bool:
    """Return True when a metadata value is not a non-empty string."""
    return not isinstance(value, str) or not value.strip()


def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse a strict MAJOR.MINOR.PATCH version string."""
    if not isinstance(version, str) or not VERSION_PATTERN.match(version):
        raise SystemError(f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    return tuple(int(part) for part in version.split("."))  # type: ignore[return-value]


def _parse_range(spec: Any) -> list[tuple[str, tuple[int, int, int]]]:
    """Parse a comparator range string strictly."""
    if _is_blank(spec):
        raise SystemError("host API range must be a non-empty string")
    constraints, position = [], 0
    for match in CONSTRAINT_PATTERN.finditer(spec):
        if spec[position:match.start()].strip():
            raise SystemError(f"cannot parse host API range {spec!r}")
        constraints.append((match.group(1), parse_version(match.group(2))))
        position = match.end()
    if spec[position:].strip() or not constraints:
        raise SystemError(f"cannot parse host API range {spec!r}")
    return constraints


def range_contains(spec: str, version: str) -> bool:
    """Return True when version satisfies every comparator in spec."""
    current = parse_version(version)
    for operator, target in _parse_range(spec):
        order = (current > target) - (current < target)
        if (operator == ">=" and order < 0 or operator == ">" and order <= 0
                or operator == "<=" and order > 0 or operator == "<" and order >= 0
                or operator == "=" and order != 0):
            return False
    return True


def _validate_host_api(host_api: Any) -> str:
    """Validate that the requested host API is inside the system compatibility range."""
    rendered = ".".join(str(part) for part in parse_version(host_api))
    if not range_contains(HOST_API_RANGE, rendered):
        raise SystemError(f"host_api {rendered!r} is outside system range {HOST_API_RANGE}")
    return rendered


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata, capabilities, ownership, versions, ranges, and requirements."""
    out: list[Diagnostic] = []
    seen, owners = set(), {}
    def err(code: str, message: str, source: str = SYSTEM_ID) -> None:
        out.append(Diagnostic("error", code, message, source))
    for m in modules:
        if _is_blank(m.id):
            err("EMPTY_MODULE_ID", "module id must be non-empty")
            continue
        if m.id in seen:
            err("DUPLICATE_MODULE_ID", f"module id {m.id!r} is duplicated", m.id)
        seen.add(m.id)
        for label, value, code in (("name", m.name, "EMPTY_MODULE_NAME"), ("contract", m.contract, "EMPTY_CONTRACT"),
                                   ("type", m.type, "EMPTY_MODULE_TYPE")):
            if _is_blank(value):
                err(code, f"module {m.id!r} must declare {label}", m.id)
        if _is_blank(m.version):
            err("EMPTY_VERSION", f"module {m.id!r} must declare a version", m.id)
        else:
            try:
                parse_version(m.version)
            except SystemError as exc:
                err("INVALID_VERSION", f"module {m.id!r}: {exc}", m.id)
        if _is_blank(m.host_api_range):
            err("EMPTY_HOST_API_RANGE", f"module {m.id!r} must declare a host API range", m.id)
        else:
            try:
                _parse_range(m.host_api_range)
            except SystemError as exc:
                err("INVALID_HOST_API_RANGE", f"module {m.id!r}: {exc}", m.id)
            else:
                if not range_contains(m.host_api_range, HOST_API):
                    out.append(Diagnostic("warning", "MODULE_INCOMPATIBLE_HOST_API",
                                          f"module {m.id!r} range {m.host_api_range!r} excludes host {HOST_API}", m.id))
        if not m.capabilities:
            err("EMPTY_CAPABILITIES", f"module {m.id!r} must declare capabilities", m.id)
        else:
            if any(_is_blank(cap) for cap in m.capabilities):
                err("EMPTY_CAPABILITY", f"module {m.id!r} has an empty capability", m.id)
            if len(set(m.capabilities)) != len(m.capabilities):
                err("DUPLICATE_LOCAL_CAPABILITY", f"module {m.id!r} repeats a capability", m.id)
            for capability in m.capabilities:
                if _is_blank(capability):
                    continue
                owner = owners.get(capability)
                if owner is not None and owner != m.id:
                    err("CAPABILITY_CONFLICT", f"capability {capability!r} is owned by both {owner!r} and {m.id!r}", m.id)
                else:
                    owners[capability] = m.id
        for label, values, empty_code, blank_code in (("inputs", m.inputs, "EMPTY_INPUTS", "EMPTY_INPUT"),
                                                      ("outputs", m.outputs, "EMPTY_OUTPUTS", "EMPTY_OUTPUT"),
                                                      ("guarantees", m.guarantees, "EMPTY_GUARANTEES", "EMPTY_GUARANTEE")):
            if not values:
                err(empty_code, f"module {m.id!r} must declare {label}", m.id)
            elif any(_is_blank(item) for item in values):
                err(blank_code, f"module {m.id!r} has empty {label}", m.id)
    for m in modules:
        if _is_blank(m.id):
            continue
        seen_req: set[str] = set()
        for requirement in m.requires:
            if _is_blank(requirement):
                err("EMPTY_REQUIREMENT", f"module {m.id!r} has an empty requirement", m.id)
                continue
            if requirement in seen_req:
                err("DUPLICATE_REQUIREMENT", f"module {m.id!r} repeats {requirement!r}", m.id)
            seen_req.add(requirement)
            if requirement == m.id:
                err("SELF_REQUIREMENT", f"module {m.id!r} cannot require itself", m.id)
            elif requirement not in seen:
                err("UNKNOWN_REQUIREMENT", f"module {m.id!r} requires unknown {requirement!r}", m.id)
    return out


def validate_edges(edges: Sequence[Any], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known module ids."""
    out: list[Diagnostic] = []
    known_set, seen = set(known), set()
    for edge in edges:
        if not isinstance(edge, (tuple, list)) or len(edge) != 2:
            out.append(Diagnostic("error", "INVALID_EDGE", f"edge {edge!r} must be a pair of module ids"))
            continue
        source, target = edge
        if source not in known_set:
            out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set:
            out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target:
            out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out


def _adjacency(modules: Sequence[ModuleSpec], edges: Sequence[Any] = ()) -> dict[str, set[str]]:
    """Build prerequisite-to-dependent adjacency from requirements and edges."""
    known = {m.id for m in modules if not _is_blank(m.id)}
    adjacency: dict[str, set[str]] = {module_id: set() for module_id in known}
    for m in modules:
        if not _is_blank(m.id):
            for requirement in m.requires:
                if requirement in known and requirement != m.id:
                    adjacency.setdefault(requirement, set()).add(m.id)
    for edge in edges:
        if isinstance(edge, (tuple, list)) and len(edge) == 2:
            source, target = edge
            if source in known and target in known and source != target:
                adjacency.setdefault(source, set()).add(target)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Iterable[str]]) -> tuple[str, ...] | None:
    """Return the first deterministic cycle path, or None for an acyclic graph."""
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            return tuple(stack[stack.index(node):] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                      edges: Sequence[Any] = EDGES) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules, edges)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node = heapq.heappop(ready)
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, target)
    out: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        out.append(Diagnostic("error", "SYSTEM_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            out.append(Diagnostic("error", "UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), out


def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                         edges: Sequence[Any] = EDGES) -> CompositionReport:
    """Validate the complete extension host composition."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [m.id for m in modules if not _is_blank(m.id)]))
    order, order_diagnostics = topological_order(modules, edges)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({cap for m in modules for cap in m.capabilities if not _is_blank(cap)}
                                | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(
        status=status, modules=tuple(m.id for m in modules), order=order, capabilities=capabilities,
        edges=tuple(tuple(edge) for edge in edges if isinstance(edge, (tuple, list)) and len(edge) == 2),
        dependencies={m.id: tuple(m.requires) for m in modules if not _is_blank(m.id)},
        diagnostics=tuple(diagnostics))


def _module_compatible(module: ModuleSpec) -> bool:
    """Return whether the module's host API range includes the system host API."""
    try:
        return range_contains(module.host_api_range, HOST_API)
    except SystemError:
        return False


def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> dict[str, Any]:
    """Return a structured inventory of modules, contracts, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(modules, EDGES)
    return {
        "count": len(modules), "order": list(order), "host_api": HOST_API,
        "host_api_range": HOST_API_RANGE, "system_capabilities": list(SYSTEM_CAPABILITIES),
        "modules": [{"id": m.id, "name": m.name, "type": m.type, "version": m.version,
                     "contract": m.contract, "capabilities": list(m.capabilities),
                     "inputs": list(m.inputs), "outputs": list(m.outputs),
                     "guarantees": list(m.guarantees), "requires": list(m.requires),
                     "host_api_range": m.host_api_range, "compatible": _module_compatible(m)}
                    for m in modules],
        "edges": [list(edge) for edge in EDGES], "capabilities": dict(sorted(ownership.items()))}


def _record(trace: list[dict[str, Any]], stage: str, **details: Any) -> None:
    """Append one ordered trace entry to the demo trace."""
    trace.append({"step": len(trace) + 1, "stage": stage, **details})


def _hook_audit(context: dict[str, Any]) -> dict[str, Any]:
    """Reference before_render hook reporting observed payload keys."""
    return {"handler": "mam.core.audit", "payload_keys": sorted(context["payload"].keys())}


def _hook_banner(context: dict[str, Any]) -> str:
    """Reference before_render hook deriving a deterministic banner label."""
    return f"banner:{context['payload'].get('format', 'default')}"


def _hook_telemetry(context: dict[str, Any]) -> dict[str, Any]:
    """Reference after_render hook reporting render completion metadata."""
    return {"handler": "mam.core.telemetry", "hook": context["hook"], "formatted": bool(context["payload"].get("formatted", False))}


def _validator_title(document: Mapping[str, Any], context: dict[str, Any]) -> list[dict[str, Any]]:
    """Draft validator requiring a non-empty title."""
    title = document.get("title")
    return [] if isinstance(title, str) and title.strip() else [{"code": "missing_title", "severity": "error", "path": "title", "message": "document title must be a non-empty string"}]


def _validator_tags(document: Mapping[str, Any], context: dict[str, Any]) -> list[dict[str, Any]]:
    """Publish validator requiring at least one non-empty tag."""
    tags = document.get("tags")
    return [] if isinstance(tags, list) and any(isinstance(t, str) and t.strip() for t in tags) else [{"code": "missing_tags", "severity": "error", "path": "tags", "message": "document must carry at least one non-empty tag"}]


def _validator_summary(document: Mapping[str, Any], context: dict[str, Any]) -> list[dict[str, Any]]:
    """Publish validator warning when a document omits its summary."""
    summary = document.get("summary")
    return [] if isinstance(summary, str) and summary.strip() else [{"code": "missing_summary", "severity": "warning", "path": "summary", "message": "published documents should include a summary"}]


def _validator_future(document: Mapping[str, Any], context: dict[str, Any]) -> list[dict[str, Any]]:
    """Future-host validator that is skipped by the current host."""
    return []


def _probe_memory(now_iso: str) -> dict[str, Any]:
    """Reference deterministic health probe for in-process storage."""
    return {"status": "healthy", "latency_ms": 0.2, "message": "in process"}


def _probe_s3(now_iso: str) -> dict[str, Any]:
    """Reference deterministic health probe for object storage."""
    return {"status": "healthy", "observed_at": "2025-01-01T00:00:00+00:00", "latency_ms": 12.5, "message": "cluster reachable", "details": {"region": "emea"}}


def _probe_degraded(now_iso: str) -> dict[str, Any]:
    """Reference deterministic degraded health probe for archive storage."""
    return {"status": "degraded", "latency_ms": 85.0, "message": "slow region", "details": {"region": "emea"}}


def _command_export(context: dict[str, Any]) -> str:
    """Reference command handler rendering a deterministic export label."""
    return f"exported:{context['args']['format']}:compact={str(context['args']['compact']).lower()}"


def _command_preview(context: dict[str, Any]) -> str:
    """Reference command handler reporting a deterministic preview row count."""
    return f"preview:{context['args']['rows']}:rows"


def _command_future(context: dict[str, Any]) -> str:
    """Future-host command handler refused by the current host."""
    return "future"


def _render_json(records: list[dict[str, Any]]) -> str:
    """Reference formatter emitting compact deterministic JSON."""
    return json.dumps(records, sort_keys=True, separators=(",", ":"))


def _render_csv(records: list[dict[str, Any]]) -> str:
    """Reference formatter emitting deterministic sorted-column CSV."""
    if not records:
        return ""
    columns = sorted({key for row in records for key in row})
    return "\n".join([",".join(columns)] + [",".join(str(row.get(column, "")) for column in columns) for row in records])


def _render_table(records: list[dict[str, Any]]) -> str:
    """Reference formatter emitting a deterministic aligned text table."""
    if not records:
        return ""
    columns = sorted({key for row in records for key in row})
    widths = {column: max(len(column), *(len(str(row.get(column, ""))) for row in records)) for column in columns}
    header = " | ".join(column.ljust(widths[column]) for column in columns).rstrip()
    rule = "-+-".join("-" * widths[column] for column in columns)
    body = [" | ".join(str(row.get(column, "")).ljust(widths[column]) for column in columns).rstrip() for row in records]
    return "\n".join([header, rule, *body])


class HostError(ValueError):
    """Structured embedded host error carrying a stable diagnostic code."""
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class ExtensionRejected(HostError):
    """Raised when a formatter registration violates the host contract."""


class HookError(HostError):
    """Raised when a lifecycle hook operation violates the host contract."""


class ValidatorError(HostError):
    """Raised when a validator operation violates the host contract."""


class ProviderError(HostError):
    """Raised when a provider operation violates the host contract."""


class CommandError(HostError):
    """Raised when a command operation violates the host contract."""


class _ResultBox:
    """Result wrapper exposing a defensive dictionary copy."""
    def __init__(self, data: dict[str, Any]) -> None:
        self.data = data

    def to_dict(self) -> dict[str, Any]:
        return copy.deepcopy(self.data)


class HookRegistry:
    """Embedded lifecycle hook host with deterministic priority dispatch."""
    def __init__(self, host_api: str = "1.4.0", api_range: str = HOST_API_RANGE) -> None:
        self.host_api, self.api_range, self._entries = host_api, api_range, {}

    def register_hook(self, hook: str, extension_id: str, handler: Any, api_version: str,
                      priority: int = 0) -> dict[str, Any]:
        if not range_contains(self.api_range, api_version):
            raise HookError("incompatible_api_version",
                            f"extension {extension_id} targets {api_version}, host accepts {self.api_range}")
        bucket = self._entries.setdefault(hook, {})
        if extension_id in bucket:
            raise HookError("duplicate_hook", f"{extension_id} already registered for {hook!r}")
        bucket[extension_id] = {"hook": hook, "extension_id": extension_id, "handler": handler,
                                "api_version": api_version, "priority": priority}
        return {k: v for k, v in bucket[extension_id].items() if k != "handler"} | {"compatible": True}

    def list_hooks(self, hook: str | None = None, include_incompatible: bool = False) -> list[dict[str, Any]]:
        buckets = [self._entries.get(hook, {})] if hook is not None else list(self._entries.values())
        ordered = sorted((e for b in buckets for e in b.values()),
                         key=lambda e: (e["hook"], -e["priority"], e["extension_id"]))
        return [{k: v for k, v in e.items() if k != "handler"} | {
            "compatible": range_contains(self.api_range, e["api_version"])}
            for e in ordered if include_incompatible or range_contains(self.api_range, e["api_version"])]

    def dispatch_hook(self, hook: str, payload: Mapping[str, Any] | None = None,
                      policy: str = "collect") -> _ResultBox:
        ordered = sorted(self._entries.get(hook, {}).values(),
                         key=lambda e: (-e["priority"], e["extension_id"]))
        invoked, results, errors, skipped, trace = [], [], [], [], []
        for entry in ordered:
            if not range_contains(self.api_range, entry["api_version"]):
                skipped.append({"extension_id": entry["extension_id"], "reason": "incompatible_api"})
                continue
            context = {"hook": hook, "payload": copy.deepcopy(dict(payload or {})),
                       "extension_id": entry["extension_id"], "priority": entry["priority"],
                       "host_api": self.host_api}
            invoked.append(entry["extension_id"])
            try:
                value = entry["handler"](context)
            except Exception as exc:
                errors.append({"code": "handler_failed", "extension_id": entry["extension_id"],
                               "message": f"{type(exc).__name__}: {exc}"})
                continue
            results.append({"extension_id": entry["extension_id"], "priority": entry["priority"], "value": value})
            trace.append({"step": len(trace) + 1, "extension_id": entry["extension_id"], "outcome": "success"})
        return _ResultBox({"hook": hook, "policy": policy, "ok": not errors, "aborted": False,
                           "invoked": invoked, "results": results, "errors": errors, "skipped": skipped,
                           "trace": trace, "diagnostics": []})


VALIDATOR_PHASES = ("draft", "review", "publish")
SEVERITY_ORDER = {"error": 0, "warning": 1, "info": 2}


def _media_matches(patterns: Sequence[str], media_type: str) -> bool:
    """Return True when any media pattern matches the concrete media type."""
    return any(p in ("*/*", media_type) or (p.endswith("/*") and media_type.startswith(p[:-1]))
               for p in patterns)


class ValidatorRegistry:
    """Embedded document validator host with phase, media, and API filtering."""
    def __init__(self, host_api: str = "1.4.0") -> None:
        self.host_api, self._entries = host_api, {}

    def register_validator(self, validator_id: str, extension_id: str, phase: str,
                           severities: Sequence[str], media_types: Sequence[str], host_api_range: str,
                           handler: Any, priority: int = 0, description: str = "") -> dict[str, Any]:
        if phase not in VALIDATOR_PHASES or validator_id in self._entries:
            raise ValidatorError("invalid_validator", f"cannot register {validator_id!r} in phase {phase!r}")
        entry = {"validator_id": validator_id, "extension_id": extension_id, "phase": phase,
                 "severities": list(severities), "media_types": [str(m).lower() for m in media_types],
                 "host_api_range": host_api_range, "priority": priority, "handler": handler,
                 "description": description}
        self._entries[validator_id] = entry
        return {k: v for k, v in entry.items() if k != "handler"} | {
            "compatible": range_contains(host_api_range, self.host_api)}

    def list_validators(self, phase: str | None = None, media_type: str | None = None,
                        include_incompatible: bool = False) -> list[dict[str, Any]]:
        ordered = sorted(self._entries.values(),
                         key=lambda e: (VALIDATOR_PHASES.index(e["phase"]), -e["priority"], e["validator_id"]))
        result = []
        for entry in ordered:
            if (phase is not None and entry["phase"] != phase) or (
                    media_type is not None and not _media_matches(entry["media_types"], media_type.lower())):
                continue
            public = {k: v for k, v in entry.items() if k != "handler"} | {
                "compatible": range_contains(entry["host_api_range"], self.host_api)}
            if include_incompatible or public["compatible"]:
                result.append(public)
        return result

    def run_validators(self, document: Mapping[str, Any], phase: str = "publish",
                       media_type: str | None = None) -> _ResultBox:
        if phase not in VALIDATOR_PHASES or not isinstance(document, Mapping):
            raise ValidatorError("invalid_document", "document must be a mapping and phase valid")
        document_id = document.get("id", "anonymous")
        media = (media_type or document.get("media_type", "text/plain")).lower()
        findings, executed, skipped, failed = [], [], [], []
        for entry in sorted(self._entries.values(), key=lambda e: (-e["priority"], e["validator_id"])):
            reasons = [r for r, ok in (("phase_mismatch", entry["phase"] == phase),
                                       ("media_type_mismatch", _media_matches(entry["media_types"], media)),
                                       ("incompatible_host_api",
                                        range_contains(entry["host_api_range"], self.host_api))) if not ok]
            if reasons:
                skipped.append({"validator_id": entry["validator_id"], "reasons": reasons})
                continue
            executed.append(entry["validator_id"])
            context = {"validator_id": entry["validator_id"], "extension_id": entry["extension_id"],
                       "phase": entry["phase"], "media_type": media, "host_api": self.host_api,
                       "document_id": document_id}
            try:
                raw = entry["handler"](copy.deepcopy(dict(document)), context) or []
            except Exception as exc:
                failed.append(entry["validator_id"])
                findings.append({"validator_id": entry["validator_id"], "extension_id": entry["extension_id"],
                                 "phase": entry["phase"], "code": "validator_failed", "severity": "error",
                                 "message": f"{type(exc).__name__}: {exc}", "path": "$", "line": None, "context": {}})
                continue
            produced = [raw] if isinstance(raw, Mapping) else list(raw)
            for item in produced:
                item = dict(item)
                findings.append({"validator_id": entry["validator_id"], "extension_id": entry["extension_id"],
                                 "phase": entry["phase"], "code": item.get("code", "finding"),
                                 "severity": item.get("severity", "error"), "message": str(item.get("message", "")),
                                 "path": str(item.get("path", "$")), "line": item.get("line"),
                                 "context": dict(item.get("context", {}))})
        findings.sort(key=lambda f: (SEVERITY_ORDER.get(f["severity"], 9), f["path"], f["line"] or 0,
                                     f["code"], f["validator_id"], f["message"]))
        counts = {s: sum(1 for f in findings if f["severity"] == s) for s in SEVERITY_ORDER}
        valid = not failed and not any(f["severity"] == "error" for f in findings)
        return _ResultBox({"document_id": document_id, "phase": phase, "media_type": media,
                           "host_api": self.host_api, "valid": valid, "counts": counts,
                           "diagnostics": findings, "executed": executed, "skipped": skipped,
                           "failed": failed, "trace": []})


class ProviderRegistry:
    """Embedded storage provider host with deterministic selection and health probes."""
    def __init__(self, host_api: str = "1.4.0", api_range: str = HOST_API_RANGE, clock: Any = None) -> None:
        self.host_api, self.api_range, self._clock, self._entries = host_api, api_range, clock, {}

    def register_provider(self, provider_id: str, extension_id: str, schemes: Sequence[str],
                          host_api_range: str, cost: float = 0.0, capabilities: Sequence[str] = (),
                          priority: int = 0, probe: Any = None, description: str = "") -> dict[str, Any]:
        if provider_id in self._entries:
            raise ProviderError("duplicate_provider", f"provider {provider_id!r} already registered")
        _parse_range(host_api_range)
        self._entries[provider_id] = {
            "provider_id": provider_id, "extension_id": extension_id, "schemes": sorted(schemes),
            "priority": priority, "cost": float(cost), "capabilities": sorted(capabilities),
            "host_api_range": host_api_range, "probe": probe, "description": description}
        return self._public(self._entries[provider_id])

    def _public(self, entry: Mapping[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in entry.items() if k != "probe"} | {
            "compatible": range_contains(entry["host_api_range"], self.host_api)}

    def list_providers(self, scheme: str | None = None, compatible_only: bool = False,
                       capability: str | None = None) -> list[dict[str, Any]]:
        result = []
        for entry in sorted(self._entries.values(), key=lambda e: (-e["priority"], e["cost"], e["provider_id"])):
            if scheme is not None and scheme not in entry["schemes"]:
                continue
            if capability is not None and capability not in entry["capabilities"]:
                continue
            public = self._public(entry)
            if not compatible_only or public["compatible"]:
                result.append(public)
        return result

    def _probe(self, entry: Mapping[str, Any], now: str) -> dict[str, Any]:
        probe = entry["probe"]
        if probe is None:
            return {"status": "healthy", "observed_at": now, "latency_ms": None,
                    "message": "no probe registered; liveness assumed", "details": {"probe": "none"}}
        try:
            result = dict(probe(now))
        except Exception as exc:
            return {"status": "unhealthy", "observed_at": now, "latency_ms": None,
                    "message": f"probe failed: {type(exc).__name__}: {exc}", "details": {}}
        status = result.get("status", "unhealthy")
        return {"status": status if status in ("healthy", "degraded", "unhealthy") else "unhealthy",
                "observed_at": result.get("observed_at", now), "latency_ms": result.get("latency_ms"),
                "message": str(result.get("message", "")), "details": dict(result.get("details", {}))}

    def provider_health(self, provider_id: str, max_age_seconds: float | None = None) -> dict[str, Any]:
        entry = self._entries.get(provider_id)
        if entry is None:
            raise ProviderError("unknown_provider", f"provider {provider_id!r} is not registered")
        now = str(self._clock()) if self._clock else "2025-01-01T00:00:00+00:00"
        snapshot = self._probe(entry, now)
        age = max(0.0, (datetime.fromisoformat(now) - datetime.fromisoformat(snapshot["observed_at"])).total_seconds())
        return {"provider_id": provider_id, "status": snapshot["status"], "checked_at": now,
                "observed_at": snapshot["observed_at"], "age_seconds": round(age, 3),
                "stale": max_age_seconds is not None and age > max_age_seconds,
                "latency_ms": snapshot["latency_ms"], "message": snapshot["message"],
                "details": snapshot["details"], "diagnostics": []}

    def select_provider(self, scheme: str, required_capabilities: Sequence[str] = (),
                        max_cost: float | None = None, min_priority: int | None = None,
                        allow_unhealthy: bool = False) -> dict[str, Any]:
        supporting = sorted((e for e in self._entries.values() if scheme in e["schemes"]),
                            key=lambda e: (-e["priority"], e["cost"], e["provider_id"]))
        now = str(self._clock()) if self._clock else "2025-01-01T00:00:00+00:00"
        rejected, eligible = [], []
        for entry in supporting:
            reasons = [r for r, ok in (
                ("incompatible_host_api", range_contains(entry["host_api_range"], self.host_api)),
                ("missing_capability", all(cap in entry["capabilities"] for cap in required_capabilities)),
                ("cost_above_limit", max_cost is None or entry["cost"] <= max_cost),
                ("priority_below_min", min_priority is None or entry["priority"] >= min_priority)) if not ok]
            if reasons:
                rejected.append({"provider_id": entry["provider_id"], "reasons": reasons})
                continue
            snapshot = self._probe(entry, now)
            if snapshot["status"] == "unhealthy" and not allow_unhealthy:
                rejected.append({"provider_id": entry["provider_id"], "reasons": ["unhealthy"],
                                 "health": snapshot["status"]})
                continue
            eligible.append((entry, snapshot))
        selected = self._public(eligible[0][0]) | {"health": eligible[0][1]["status"]} if eligible else None
        diagnostics = [] if selected else [{"code": "no_provider", "severity": "warning",
                                            "message": f"no eligible provider for scheme {scheme!r}"}]
        return {"scheme": scheme, "selected": selected, "evaluated": len(supporting),
                "rejected": rejected, "diagnostics": diagnostics}


COMMAND_ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$")


class CommandRegistry:
    """Embedded command palette host with namespace, schema, and permission checks."""
    def __init__(self, host_api: str = "1.4.0", api_range: str = HOST_API_RANGE) -> None:
        self.host_api, self.api_range, self._entries, self._namespaces = host_api, api_range, {}, {}

    def register_command(self, command_id: str, title: str, category: str, owner: str, handler: Any,
                         when: Sequence[str] = (), args_schema: Mapping[str, Any] | None = None,
                         host_api_range: str = HOST_API_RANGE, permissions: Sequence[str] = (),
                         description: str = "") -> dict[str, Any]:
        if not isinstance(command_id, str) or not COMMAND_ID_PATTERN.match(command_id):
            raise CommandError("invalid_command_id", f"command id {command_id!r} is invalid")
        if command_id in self._entries or not callable(handler):
            raise CommandError("duplicate_command", f"command {command_id!r} is unavailable")
        _parse_range(host_api_range)
        namespace = command_id.split(".", 1)[0]
        bound = self._namespaces.get(namespace)
        if bound is not None and bound != owner:
            raise CommandError("namespace_conflict", f"namespace {namespace!r} owned by {bound}")
        self._entries[command_id] = {
            "command_id": command_id, "title": title.strip(), "category": category, "owner": owner,
            "handler": handler, "when": sorted(when), "permissions": sorted(permissions),
            "args_schema": copy.deepcopy(dict(args_schema or {})), "host_api_range": host_api_range,
            "description": description}
        self._namespaces.setdefault(namespace, owner)
        return self._public(self._entries[command_id])

    def _public(self, entry: Mapping[str, Any]) -> dict[str, Any]:
        return {k: copy.deepcopy(v) if k == "args_schema" else v
                for k, v in entry.items() if k != "handler"} | {
            "compatible": range_contains(entry["host_api_range"], self.host_api)}

    def list_commands(self, category: str | None = None, capabilities: Sequence[str] | None = None,
                      require_permissions: Sequence[str] | None = None,
                      visible_only: bool = False) -> list[dict[str, Any]]:
        cap_set = set(capabilities or ())
        result = []
        for entry in sorted(self._entries.values(), key=lambda e: (e["category"], e["command_id"])):
            if category is not None and entry["category"] != category:
                continue
            if require_permissions is not None and not set(entry["permissions"]) <= set(require_permissions):
                continue
            public = self._public(entry)
            public["missing_capabilities"] = [cap for cap in entry["when"] if cap not in cap_set]
            public["available"] = public["compatible"] and not public["missing_capabilities"]
            if not visible_only or public["available"]:
                result.append(public)
        return result

    def invoke_command(self, command_id: str, args: Mapping[str, Any] | None = None,
                       context: Mapping[str, Any] | None = None) -> dict[str, Any]:
        entry = self._entries.get(command_id)
        if entry is None:
            raise CommandError("unknown_command", f"command {command_id!r} is not registered")
        if not range_contains(entry["host_api_range"], self.host_api):
            raise CommandError("incompatible_host_api",
                               f"command {command_id!r} supports {entry['host_api_range']}, host is {self.host_api}")
        context = dict(context or {})
        capabilities = sorted(set(context.get("capabilities", ())))
        grants = sorted(set(context.get("grants", ())))
        missing_caps = [cap for cap in entry["when"] if cap not in capabilities]
        if missing_caps:
            raise CommandError("command_unavailable", f"command {command_id!r} missing {missing_caps}")
        missing_grants = [perm for perm in entry["permissions"] if perm not in grants]
        if missing_grants:
            raise CommandError("permission_denied", f"command {command_id!r} requires {missing_grants}")
        normalized: dict[str, Any] = {}
        for name, spec in entry["args_schema"].items():
            if name in (args or {}):
                normalized[name] = copy.deepcopy(args[name])
            elif "default" in spec:
                normalized[name] = copy.deepcopy(spec["default"])
            elif spec.get("required"):
                raise CommandError("invalid_arguments", f"command {command_id!r} requires {name!r}")
            else:
                continue
            value = normalized[name]
            type_ok = {"string": isinstance(value, str),
                       "integer": isinstance(value, int) and not isinstance(value, bool),
                       "number": isinstance(value, (int, float)) and not isinstance(value, bool),
                       "boolean": isinstance(value, bool)}.get(spec.get("type"), True)
            if not type_ok or ("choices" in spec and value not in spec["choices"]):
                raise CommandError("invalid_arguments", f"argument {name!r} is invalid")
        handler_context = {"command_id": command_id, "args": normalized,
                           "actor": str(context.get("actor", "")), "capabilities": capabilities,
                           "grants": grants, "owner": entry["owner"], "category": entry["category"]}
        try:
            value = entry["handler"](handler_context)
        except Exception as exc:
            raise CommandError("handler_failed", f"command {command_id!r} failed: {exc}") from exc
        return {"command_id": command_id, "title": entry["title"], "category": entry["category"],
                "owner": entry["owner"], "actor": handler_context["actor"], "args": normalized, "value": value}


class FormatterRegistry:
    """Embedded formatter host with priority resolution and API admission."""
    def __init__(self, host_api: str = "1.4.0", api_range: str = HOST_API_RANGE) -> None:
        self.host_api, self.api_range, self._entries = host_api, api_range, {}

    def register(self, name: str, extension_id: str, api_version: str, render: Any,
                 priority: int = 0, media_type: str = "text/plain") -> dict[str, Any]:
        if not range_contains(self.api_range, api_version):
            raise ExtensionRejected("incompatible_api_version",
                                    f"extension {extension_id} targets {api_version}, host accepts {self.api_range}")
        existing = self._entries.get(name)
        if existing is not None and priority <= existing["priority"]:
            raise ExtensionRejected("duplicate_formatter", f"{name} already registered")
        self._entries[name] = {"name": name, "extension_id": extension_id, "api_version": api_version,
                               "priority": priority, "media_type": media_type, "render": render}
        return dict(self._entries[name])

    def resolve(self, name: str) -> dict[str, Any] | None:
        entry = self._entries.get(name)
        return dict(entry) if entry is not None else None

    def list_formatters(self) -> list[dict[str, Any]]:
        ordered = sorted(self._entries.values(), key=lambda e: (-e["priority"], e["name"]))
        return [{k: v for k, v in e.items() if k != "render"} for e in ordered]

    def format_records(self, records: list[dict[str, Any]], fmt: str) -> str | None:
        entry = self._entries.get(fmt)
        return None if entry is None else entry["render"](records)


def simulate_extension_host(document: Mapping[str, Any] | None = None, host_api: str = HOST_API,
                            records: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Run the deterministic end-to-end extension host scenario."""
    active_host = _validate_host_api(host_api)
    if document is not None and not isinstance(document, Mapping):
        raise SystemError("document must be an object")
    if records is not None and (not isinstance(records, (list, tuple))
                                or any(not isinstance(item, Mapping) for item in records)):
        raise SystemError("records must be a list of objects")
    doc = copy.deepcopy(dict(DEFAULT_DOCUMENT if document is None else document))
    record_list = [copy.deepcopy(dict(item)) for item in (DEFAULT_RECORDS if records is None else records)]
    trace: list[dict[str, Any]] = []

    hook_host = HookRegistry(host_api=active_host, api_range=HOST_API_RANGE)
    for hook, ext, handler, version, prio in (("before_render", "mam.core.audit", _hook_audit, "1.0.0", 10),
                                               ("before_render", "com.example.banner", _hook_banner, "1.2.0", 20),
                                               ("after_render", "mam.core.telemetry", _hook_telemetry, "1.1.0", 5)):
        hook_host.register_hook(hook, ext, handler, version, priority=prio)
    hook_rejected: list[dict[str, Any]] = []
    try:
        hook_host.register_hook("before_render", "com.example.future", _hook_banner, "2.0.0", priority=30)
    except HookError as exc:
        hook_rejected.append({"hook": "before_render", "extension_id": "com.example.future", "reason": "incompatible_host_api", "code": exc.code, "message": str(exc)})
    before = hook_host.dispatch_hook("before_render", {"format": "table", "rows": len(record_list)}, policy="collect")
    after = hook_host.dispatch_hook("after_render", {"formatted": True}, policy="collect")
    _record(trace, "hooks.register", registered=[e["extension_id"] for e in hook_host.list_hooks()], rejected=[e["extension_id"] for e in hook_rejected])
    _record(trace, "hooks.dispatch", hook="before_render", invoked=list(before.data["invoked"]))
    _record(trace, "hooks.dispatch", hook="after_render", invoked=list(after.data["invoked"]))
    lifecycle = {"catalogue": hook_host.list_hooks(), "before_render": before.to_dict(), "after_render": after.to_dict(), "rejected": hook_rejected}

    validator_host = ValidatorRegistry(host_api=active_host)
    for vid, ext, phase, sev, media, rng, handler, prio, desc in (
        ("core.required-title", "mam.core.docs", "draft", ["error"], ["text/markdown"], HOST_API_RANGE, _validator_title, 10, "Requires a non-empty title"),
        ("com.example.docs.publish-summary", "com.example.docs", "publish", ["warning"], ["text/markdown"], HOST_API_RANGE, _validator_summary, 20, "Warns without summary"),
        ("core.required-tags", "mam.core.docs", "publish", ["error"], ["text/markdown"], HOST_API_RANGE, _validator_tags, 1, "Requires at least one tag"),
        ("com.example.future.publish-note", "com.example.future", "publish", ["info"], ["text/markdown"], ">=2.0.0 <3.0.0", _validator_future, 50, "Future host major"),
    ):
        validator_host.register_validator(vid, ext, phase, sev, media, rng, handler, priority=prio, description=desc)
    validation_payload = validator_host.run_validators(doc, phase="publish").to_dict()
    _record(trace, "validators.run", document_id=validation_payload["document_id"], phase=validation_payload["phase"], valid=validation_payload["valid"], executed=list(validation_payload["executed"]), skipped=len(validation_payload["skipped"]), counts=dict(validation_payload["counts"]))
    validation = {"catalogue": validator_host.list_validators(include_incompatible=True), "result": validation_payload}

    storage = ProviderRegistry(host_api=active_host, api_range=HOST_API_RANGE, clock=lambda: "2025-01-01T00:00:00+00:00")
    for pid, ext, schemes, rng, cost, caps, prio, probe, desc in (
        ("builtin.memory", "mam.core.storage", ["memory", "mem"], HOST_API_RANGE, 0.0, ["read", "write", "list", "atomic"], 50, _probe_memory, "In-process storage"),
        ("builtin.local", "mam.core.storage", ["file", "local"], HOST_API_RANGE, 0.1, ["read", "write", "list", "append"], 40, None, "Local filesystem adapter"),
        ("com.example.s3-fast", "com.example.storage", ["s3", "https"], HOST_API_RANGE, 0.9, ["read", "write", "list"], 30, _probe_s3, "Object archive adapter"),
        ("builtin.archive", "mam.core.storage", ["s3", "https"], HOST_API_RANGE, 1.25, ["read", "write", "list"], 20, _probe_degraded, "Slow-region archive adapter"),
        ("com.example.future-archive", "com.example.future", ["s3"], ">=2.0.0 <3.0.0", 0.5, ["read", "write", "list"], 90, _probe_memory, "Future host major"),
    ):
        storage.register_provider(pid, ext, schemes, rng, cost=cost, capabilities=caps, priority=prio, probe=probe, description=desc)
    selection = storage.select_provider("s3", required_capabilities=["read", "write"], max_cost=1.25)
    health = storage.provider_health("builtin.memory", max_age_seconds=60)
    selected_id = selection["selected"]["provider_id"] if selection["selected"] else None
    _record(trace, "providers.select", scheme="s3", selected=selected_id, rejected=[item["provider_id"] for item in selection["rejected"]])
    _record(trace, "providers.health", provider_id="builtin.memory", status=health["status"])
    storage_section = {"catalogue": storage.list_providers(), "selection": selection, "health": health}

    palette = CommandRegistry(host_api=active_host)
    palette.register_command("report.export", "Export Report", "reports", "mam.core.reports", _command_export,
                             args_schema={"format": {"type": "string", "required": True, "choices": ["json", "csv"]},
                                          "compact": {"type": "boolean", "default": False}},
                             permissions=["filesystem.write"], description="Export a report")
    palette.register_command("report.preview", "Preview Report", "reports", "mam.core.reports", _command_preview,
                             when=["viewer"], args_schema={"rows": {"type": "integer", "default": 10, "min": 1, "max": 100}},
                             description="Preview a report")
    palette.register_command("future.export", "Future Export", "reports", "com.example.future", _command_future,
                             host_api_range=">=2.0.0 <3.0.0", description="Future host major")
    _record(trace, "commands.register", registered=[item["command_id"] for item in palette.list_commands()])
    command_context = {"actor": "release-bot", "capabilities": ["viewer", "editor"], "grants": ["filesystem.write"]}
    export_result = palette.invoke_command("report.export", {"format": "json"}, command_context)
    _record(trace, "commands.invoke", command_id="report.export", actor=command_context["actor"])
    preview_result = palette.invoke_command("report.preview", {"rows": 5}, command_context)
    _record(trace, "commands.invoke", command_id="report.preview", actor=command_context["actor"])
    command_rejected: list[dict[str, Any]] = []
    try:
        palette.invoke_command("future.export", {}, command_context)
    except CommandError as exc:
        command_rejected.append({"command_id": "future.export", "reason": "incompatible_host_api", "code": exc.code, "message": str(exc)})
    _record(trace, "commands.reject_incompatible", rejected=[item["command_id"] for item in command_rejected])
    commands_section = {"catalogue": palette.list_commands(capabilities=command_context["capabilities"]),
                        "invocations": [export_result, preview_result], "rejected": command_rejected}

    formats = FormatterRegistry(host_api=active_host, api_range=HOST_API_RANGE)
    for name, ext, version, render, prio, media_type in (("json", "mam.core", "1.0.0", _render_json, 10, "application/json"),
                                                         ("table", "mam.core", "1.0.0", _render_table, 10, "text/plain"),
                                                         ("csv", "com.example.tables", "1.2.0", _render_csv, 20, "text/csv")):
        formats.register(name, ext, version, render, priority=prio, media_type=media_type)
    format_rejected: list[dict[str, Any]] = []
    try:
        formats.register("future", "com.example.future", "2.0.0", _render_json, priority=30, media_type="text/plain")
    except ExtensionRejected as exc:
        format_rejected.append({"format": "future", "extension_id": "com.example.future", "reason": "incompatible_host_api", "message": str(exc)})
    _record(trace, "formatters.register", registered=[item["name"] for item in formats.list_formatters()], rejected=[item["format"] for item in format_rejected])
    resolved: dict[str, Any] = {}
    for name in ("csv", "json", "table"):
        entry = formats.resolve(name)
        resolved[name] = {key: value for key, value in entry.items() if key != "render"} if entry is not None else None
    rendered_csv = formats.format_records(record_list, "csv")
    _record(trace, "formatters.render", format="csv", records=len(record_list))
    rendered_table = formats.format_records(record_list, "table")
    _record(trace, "formatters.render", format="table", records=len(record_list))
    formatters_section = {"catalogue": formats.list_formatters(), "resolved": resolved,
                          "rendered": {"csv": rendered_csv, "table": rendered_table}, "rejected": format_rejected}
    return {"host_api": active_host, "host_api_range": HOST_API_RANGE, "document": doc, "records": record_list,
            "lifecycle": lifecycle, "validation": validation, "storage": storage_section,
            "commands": commands_section, "formatters": formatters_section, "trace": trace}


def _payload_error(result: dict[str, Any], errors: list[str], code: str, message: str) -> dict[str, Any]:
    """Fill a deterministic payload error result and return it."""
    result.update({"status": "error", "reason": "invalid payload", "errors": list(errors) + [f"{code}: {message}"]})
    return result


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order),
        "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "host_api": HOST_API, "host_api_range": HOST_API_RANGE,
        "diagnostics": [item.to_dict() for item in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        return _payload_error(result, errors, "INVALID_PAYLOAD", "payload must be an object")
    options = dict(payload or {})
    unknown = sorted(set(options) - {"host_api", "document", "records"})
    if unknown:
        return _payload_error(result, errors, "INVALID_PAYLOAD", f"unknown keys {', '.join(unknown)}")
    host_api, document, records = options.get("host_api", HOST_API), options.get("document"), options.get("records")
    if "document" in options and not isinstance(document, Mapping):
        return _payload_error(result, errors, "INVALID_DOCUMENT", "document must be an object")
    if "records" in options and (not isinstance(records, (list, tuple))
                                 or any(not isinstance(item, Mapping) for item in records)):
        return _payload_error(result, errors, "INVALID_RECORDS", "records must be a list of objects")
    try:
        _validate_host_api(host_api)
    except SystemError as exc:
        return _payload_error(result, errors, "INVALID_HOST_API", str(exc))
    try:
        demo = simulate_extension_host(document, host_api=host_api, records=records)
    except SystemError as exc:
        return _payload_error(result, errors, "INVALID_DEMO_INPUT", str(exc))
    result["demo"], result["trace"] = demo, demo["trace"]
    findings = demo["validation"]["result"]["diagnostics"]
    validation_errors = [f"[{item['severity']}] {item['code']} ({item['validator_id']}): {item['message']}" for item in findings if item["severity"] == "error"]
    validation_warnings = [f"[{item['severity']}] {item['code']} ({item['validator_id']}): {item['message']}" for item in findings if item["severity"] == "warning"]
    result["warnings"] = warnings + validation_warnings
    if validation_errors:
        result.update({"status": "invalid_document", "reason": "document failed validation", "errors": errors + validation_errors})
    return result
```
## Tests

### Input

```yaml
mode: demo
host_api: "1.4.0"
document:
  id: release-notes
  media_type: text/markdown
  title: Extension Host Release Notes
  tags: [release, extensions]
```

### Expected

```yaml
status: ok
module_count: 5
order: [example-hook-extension, example-validator-extension, example-provider-extension, example-command-extension, example-extension]
trace_steps: 13
```

```python
def _make_spec(**overrides):
    base = {"id": "example-synthetic", "name": "Synthetic Extension", "contract": "Synthetic contract",
            "capabilities": ("synthetic_capability",), "inputs": ("input",), "outputs": ("output",),
            "guarantees": ("deterministic output",)}
    base.update(overrides)
    return ModuleSpec(**base)


def test_extension_composition():
    report = validate_composition()
    assert report.ok and report.modules == MODULES and report.order == COMPOSITION_CHAIN
    assert len(report.order) == 5 and len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert report.dependencies["example-extension"] == ("example-command-extension",)


def test_registry_validation_errors():
    duplicate = MODULE_SPECS + (MODULE_SPECS[0],)
    assert "DUPLICATE_MODULE_ID" in {d.code for d in validate_registry(duplicate)}
    empty = _make_spec(id="", name=" ", contract="", capabilities=(), inputs=(), outputs=(), guarantees=())
    assert "EMPTY_MODULE_ID" in {d.code for d in validate_registry((empty,))}
    assert {"EMPTY_MODULE_NAME", "EMPTY_CONTRACT"} <= {
        d.code for d in validate_registry((_make_spec(name="", contract=""),))}
    assert {"EMPTY_CAPABILITIES", "EMPTY_INPUTS", "EMPTY_OUTPUTS", "EMPTY_GUARANTEES"} <= {
        d.code for d in validate_registry((_make_spec(capabilities=(), inputs=(), outputs=(), guarantees=()),))}
    assert "DUPLICATE_LOCAL_CAPABILITY" in {
        d.code for d in validate_registry((_make_spec(capabilities=("cap", "cap")),))}
    conflict = (_make_spec(id="a", capabilities=("shared",)),
                _make_spec(id="b", capabilities=("shared",), requires=("a",)))
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    for overrides, code in (({"requires": ("missing",)}, "UNKNOWN_REQUIREMENT"),
                            ({"requires": ("example-synthetic",)}, "SELF_REQUIREMENT"),
                            ({"requires": ("x", "x")}, "DUPLICATE_REQUIREMENT"),
                            ({"version": ""}, "EMPTY_VERSION"), ({"version": "2.0"}, "INVALID_VERSION"),
                            ({"host_api_range": ">=1.0"}, "INVALID_HOST_API_RANGE"),
                            ({"host_api_range": ""}, "EMPTY_HOST_API_RANGE")):
        assert code in {d.code for d in validate_registry((_make_spec(**overrides),))}
    future = [d for d in validate_registry((_make_spec(host_api_range=">=2.0.0 <3.0.0"),))
              if d.code == "MODULE_INCOMPATIBLE_HOST_API"]
    assert future and future[0].severity == "warning"


def test_graph_cycle_and_dangling_edges():
    a = _make_spec(id="a", capabilities=("a_cap",), requires=("b",))
    b = _make_spec(id="b", capabilities=("b_cap",), requires=("a",))
    order, diagnostics = topological_order((a, b), edges=())
    assert order == () and any(d.code == "SYSTEM_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "SYSTEM_CYCLE"} <= {d.code for d in report.diagnostics}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "INVALID_EDGE"} <= {
        d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b"), ("bad",)), ("a", "b"))}
    one, two = _make_spec(id="one", capabilities=("one_cap",)), _make_spec(id="two", capabilities=("two_cap",), requires=("one",))
    order2, diags2 = topological_order((one, two), (("two", "one"),))
    assert order2 == () and any(d.code == "SYSTEM_CYCLE" for d in diags2)


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["inventory"]["count"] == 5 and validated["inventory"]["order"] == list(COMPOSITION_CHAIN)
    assert validated["inventory"]["capabilities"]["register"] == ["example-extension"]
    assert validated["inventory"]["capabilities"]["dispatch_hook"] == ["example-hook-extension"]
    assert all(len(owners) == 1 for owners in validated["inventory"]["capabilities"].values())
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["modules"]] == list(MODULES)
    assert all(item["compatible"] and item["guarantees"] for item in inv["inventory"]["modules"])


def test_demo_lifecycle_and_validation():
    result = run_system("demo")
    assert result["status"] == "ok"
    demo = result["demo"]
    before = demo["lifecycle"]["before_render"]
    assert before["ok"] is True and before["invoked"] == ["com.example.banner", "mam.core.audit"]
    assert [item["extension_id"] for item in before["results"]] == before["invoked"]
    assert demo["lifecycle"]["after_render"]["invoked"] == ["mam.core.telemetry"]
    assert demo["lifecycle"]["rejected"][0]["code"] == "incompatible_api_version"
    validation_result = demo["validation"]["result"]
    assert validation_result["valid"] is True and validation_result["counts"] == {"error": 0, "warning": 1, "info": 0}
    assert validation_result["executed"] == ["com.example.docs.publish-summary", "core.required-tags"]
    skipped = {item["validator_id"]: item["reasons"] for item in validation_result["skipped"]}
    assert skipped["com.example.future.publish-note"] == ["incompatible_host_api"]
    assert skipped["core.required-title"] == ["phase_mismatch"]
    assert validation_result["diagnostics"][0]["code"] == "missing_summary"
    assert result["warnings"] and "missing_summary" in result["warnings"][0]
    assert [step["stage"] for step in result["trace"]] == [
        "hooks.register", "hooks.dispatch", "hooks.dispatch", "validators.run", "providers.select",
        "providers.health", "commands.register", "commands.invoke", "commands.invoke",
        "commands.reject_incompatible", "formatters.register", "formatters.render", "formatters.render"]


def test_demo_storage_commands_formatters():
    demo = run_system("demo")["demo"]
    selection = demo["storage"]["selection"]
    assert selection["selected"]["provider_id"] == "com.example.s3-fast" and selection["selected"]["health"] == "healthy"
    rejected = {item["provider_id"]: item["reasons"] for item in selection["rejected"]}
    assert rejected["com.example.future-archive"] == ["incompatible_host_api"]
    health = demo["storage"]["health"]
    assert health["status"] == "healthy" and health["age_seconds"] == 0.0 and health["stale"] is False
    invocations = demo["commands"]["invocations"]
    assert invocations[0]["command_id"] == "report.export" and invocations[0]["args"] == {"format": "json", "compact": False}
    assert invocations[0]["value"] == "exported:json:compact=false" and invocations[1]["value"] == "preview:5:rows"
    catalogue = {item["command_id"]: item for item in demo["commands"]["catalogue"]}
    assert catalogue["report.export"]["available"] is True and catalogue["future.export"]["available"] is False
    assert catalogue["future.export"]["compatible"] is False
    assert demo["commands"]["rejected"][0]["code"] == "incompatible_host_api"
    formatters = demo["formatters"]
    assert [item["name"] for item in formatters["catalogue"]] == ["csv", "json", "table"]
    assert formatters["resolved"]["csv"]["extension_id"] == "com.example.tables"
    assert "render" not in formatters["resolved"]["csv"]
    assert formatters["rendered"]["csv"].startswith("capabilities,name,status")
    assert "hooks" in formatters["rendered"]["table"]
    assert formatters["rejected"][0]["reason"] == "incompatible_host_api"


def test_demo_filtering_and_input_errors():
    alt = run_system("demo", {"host_api": "1.5.0"})
    assert alt["status"] == "ok" and alt["demo"]["host_api"] == "1.5.0"
    clean_doc = {"id": "draft-note", "media_type": "text/markdown", "title": "Draft", "content": "Short.",
                 "tags": ["draft"], "summary": "Short summary"}
    clean = run_system("demo", {"document": clean_doc, "records": [{"name": "only", "capabilities": 1, "status": "ready"}]})
    assert clean["status"] == "ok"
    assert clean["demo"]["validation"]["result"]["counts"] == {"error": 0, "warning": 0, "info": 0}
    assert clean["demo"]["formatters"]["rendered"]["csv"] == "capabilities,name,status\n1,only,ready"
    bad = run_system("demo", {"document": {"id": "draft-note", "media_type": "text/markdown", "title": "Draft", "content": "Short."}})
    assert bad["status"] == "invalid_document" and bad["demo"]["validation"]["result"]["valid"] is False
    assert any("missing_tags" in error for error in bad["errors"])
    bad_host = run_system("demo", {"host_api": "2.0.0"})
    assert bad_host["status"] == "error" and "INVALID_HOST_API" in bad_host["errors"][0]
    assert run_system("demo", "not-an-object")["status"] == "error"
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "unknown keys" in bad_keys["errors"][0]
    bad_doc = run_system("demo", {"document": ["not", "mapping"]})
    assert bad_doc["status"] == "error" and "INVALID_DOCUMENT" in bad_doc["errors"][0]
    bad_records = run_system("demo", {"records": ["not", "mapping"]})
    assert bad_records["status"] == "error" and "INVALID_RECORDS" in bad_records["errors"][0]
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert parse_version("2.3.4") == (2, 3, 4)
    assert range_contains(">=1.0.0 <2.0.0", "1.4.0") is True
    assert run_system("demo") == run_system("demo")
```

## Examples

```python
result = run_system("demo")
print(result["status"], result["order"], len(result["trace"]))
demo = result["demo"]
print(demo["lifecycle"]["before_render"]["invoked"])
print(demo["validation"]["result"]["counts"], demo["validation"]["result"]["executed"])
print(demo["storage"]["selection"]["selected"]["provider_id"])
print(demo["commands"]["invocations"][0]["value"])
print(demo["formatters"]["catalogue"][0]["name"], len(demo["formatters"]["rendered"]["csv"]))
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["capabilities"]["register"])
```

## Conformance

- Composes exactly five extension modules with every dependency in frontmatter.
- Diagnoses duplicate ids, duplicate local capabilities, capability conflicts, empty fields, invalid
  versions and ranges, unknown or self requirements, malformed, dangling, self, or duplicate edges,
  and cycles with stable codes.
- Topological order is deterministic and matches the documented host lifecycle chain.
- Every module capability has exactly one owner and the union matches `CAPABILITIES`.
- Demo exercises all five extension points, surfaces host API filtering at each point, and every
  mode is deterministic, offline, and free of network access or filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Empty metadata field | `EMPTY_*` | Populate ids, names, contracts, capabilities, inputs, outputs, guarantees |
| Duplicate local capability | `DUPLICATE_LOCAL_CAPABILITY` | List each capability once per module |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique across modules |
| Invalid version or range | `INVALID_VERSION` / `INVALID_HOST_API_RANGE` | Use strict `MAJOR.MINOR.PATCH` and comparator syntax |
| Range excludes host | `MODULE_INCOMPATIBLE_HOST_API` warning | Update the range or host API metadata |
| Unknown, self, or repeated requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` / `DUPLICATE_REQUIREMENT` | Reference each declared prerequisite once |
| Malformed or dangling edge | `INVALID_EDGE` / `DANGLING_EDGE_*` | Use pairs of declared module ids |
| Self or duplicate edge | `SELF_EDGE` / `DUPLICATE_EDGE` | Remove repeated or self-referential edges |
| Composition cycle | `SYSTEM_CYCLE` / `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Invalid mode | `SystemError` | Use `demo`, `inventory`, or `validate` |
| Invalid payload or host API | `INVALID_PAYLOAD` / `INVALID_DOCUMENT` / `INVALID_RECORDS` / `INVALID_HOST_API` | Provide supported keys, objects, and a compatible host API |
| Document fails validation | `invalid_document` status with validator errors | Fix the document or pass a document with required fields |

## Quick Reference

- `MODULES`: module ids in registry order.
- `MODULE_SPECS`: contracts, capabilities, inputs, outputs, guarantees, requirements, API ranges.
- `EDGES`: directed composition edges along the host lifecycle chain.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: structured module metadata and capability ownership report.
- `simulate_extension_host(document, host_api, records)`: deterministic host scenario.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Formatter Extension Point](./modules/extension.mam)
- [Lifecycle Hook Extension Point](./modules/lifecycle-hooks.mam)
- [Document Validator Extension Point](./modules/validator.mam)
- [Storage Provider Extension Point](./modules/provider.mam)
- [Command Palette Extension Point](./modules/command.mam)

## References

- [extension README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
