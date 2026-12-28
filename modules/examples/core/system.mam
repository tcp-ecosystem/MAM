---
# MAM Metadata
id: system
name: Core System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composition root for the core anatomy modules. Validates the module registry,
  capability ownership, dependency edges, and acyclic order; produces structured
  inventory reports; and deterministically orchestrates the metadata,
  configuration, module, and workflow lifecycle using embedded reference handlers.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - core
  - system

dependencies:
  - name: metadata
    version: ">=1.0.0"
  - name: configuration
    version: ">=1.0.0"
  - name: module
    version: ">=1.0.0"
  - name: workflow
    version: ">=1.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Core System

## Purpose

The Core System is the composition root for the `core` example folder. It
declares registry metadata for the four anatomy modules (`metadata`,
`configuration`, `module`, and `workflow`) and composes them into one
deterministic, acyclic pipeline ordered `metadata -> configuration -> module ->
workflow`.

The system verifies the declared registry before doing any work: module ids,
types, names, contracts, inputs, outputs, capability declarations, local
duplicate capabilities, optional strict capability ownership, dependency
references, directed composition edges, and cycle freedom. It then exposes three
modes through `run_system(...)`: `validate` reports the composition and inventory,
`inventory` returns module, capability, edge, and ordering metadata, and `demo`
executes an end-to-end core anatomy lifecycle using embedded reference handlers
that implement the module contracts without filesystem or network access.

The demo lifecycle parses and validates embedded MAM frontmatter metadata and
describes it, loads and merges configuration layers and validates required keys,
validates and transforms module input, and evaluates and runs a workflow over
deterministic values. Every step is recorded in an ordered trace and returned
with structured diagnostics so behavior can be asserted in tests or audited
without hidden state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options grouped under `metadata`, `configuration`, `module`, and `workflow` sections |
| payload.metadata.document | string | No | MAM frontmatter document parsed by the metadata reference handler |
| payload.configuration.base | object | No | Base configuration mapping loaded by the configuration handler |
| payload.configuration.overrides | object | No | Overrides merged over the base configuration |
| payload.module.data | string | No | Input string validated and processed by the module handler |
| payload.module.flag | boolean | No | When true, the module handler uppercases the processed string |
| payload.workflow.values | list | No | Numeric values evaluated by the workflow handler |
| payload.workflow.threshold | number | No | Branch threshold; values below it branch `low`, others branch `high` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when composition and request succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting topological order |
| capabilities | list | Sorted union of module capabilities and system capabilities |
| system_capabilities | list | System-level operations: `compose`, `inventory`, `orchestrate`, `validate` |
| edges | list | Directed composition edge pairs between modules |
| dependencies | object | Declared module requirements for each module id |
| diagnostics | list | Structured composition validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Registry, capability ownership, edge, and order inventory for `validate` and `inventory` modes |
| trace | list | Ordered lifecycle steps recorded in demo mode |
| result | object | Lifecycle outputs for metadata, configuration, module, and workflow |
| payload | object or null | Echo of the request payload for demo mode |
| reason | string | Machine-readable failure reason when status is `error` |

## Modules

| Module ID | Name | Type | Contract | Capabilities |
|-----------|------|------|----------|--------------|
| `metadata` | Metadata | module | Parse MAM frontmatter, validate identity and fields, describe normalized metadata | `parse`, `validate`, `describe` |
| `configuration` | Configuration | module | Load defaults, merge overrides, validate required configuration keys | `load`, `merge`, `validate` |
| `module` | Module | module | Validate input completeness and process strings with an optional uppercase flag | `process`, `validate` |
| `workflow` | Workflow | workflow | Evaluate branch thresholds and run ordered workflow steps | `run`, `evaluate` |

## Capabilities

### compose

Assemble the four core module descriptors into a validated composition with
registry metadata, inputs, outputs, contracts, module capabilities, system
capabilities, dependencies, directed edges, and deterministic topological order.

### inventory

Report module counts, type counts, required dependencies, edge lists, capability
ownership map, shared capabilities, capability counts, and the deterministic
topological order as a structured inventory.

### orchestrate

Validate the composition and run the deterministic demo lifecycle in dependency
order: metadata parse, validate, and describe; configuration load, merge, and
validate; module validate and process; workflow evaluate and run. Return the
ordered trace and lifecycle results with structured diagnostics.

### validate

Check the registry and graph for empty or invalid ids, duplicate ids, invalid
module types, missing names or contracts, empty inputs or outputs, duplicate
local capabilities, optional exclusive capability ownership conflicts, duplicate
system capabilities, self, unknown, or duplicate dependencies, dangling, self,
duplicate, or malformed edges, and dependency or edge cycles.

## Rules

- Every composed module id MUST be unique, non-empty, and match the lowercase
  hyphenated id pattern without consecutive hyphens.
- Every module MUST declare a name, a valid type, a contract, at least one input,
  at least one output, and at least one capability.
- A module MUST NOT declare the same capability twice; such duplicate ownership
  produces `DUPLICATE_CAPABILITY`.
- System capabilities MUST be unique; duplicates produce
  `DUPLICATE_SYSTEM_CAPABILITY`.
- Capability names MAY be shared across distinct modules when the contract
  intentionally shares a verb (for example `validate` is used by metadata,
  configuration, and module); the inventory reports ownership for every shared
  capability.
- When `exclusive_capabilities=True`, any capability owned by more than one
  module produces `CAPABILITY_OWNERSHIP_CONFLICT`; the default core registry
  intentionally shares `validate`, so exclusive mode is opt-in for stricter systems.
- Dependencies MUST reference declared module ids; self dependencies produce
  `SELF_DEPENDENCY`, unknown ids produce `UNKNOWN_DEPENDENCY`, and repeated ids
  produce `DUPLICATE_DEPENDENCY`.
- Edges MUST reference declared module ids; dangling sources and targets, self
  edges, duplicate edges, and malformed edge pairs are all diagnosed.
- The combined dependency and edge graph MUST be acyclic; cycles produce
  `MODULE_CYCLE` and each unordered module produces `UNORDERED_MODULE`.
- Topological order MUST be deterministic, using registry declaration order to
  break ties between ready modules; the default order is `metadata`,
  `configuration`, `module`, `workflow`.
- Demo mode MUST run the four stages in topological order and halt with
  structured diagnostics when a stage fails validation.
- Reference handlers MUST mirror the module contracts: metadata validation
  requires identity fields; configuration validation returns missing required
  keys; module validation returns `non_empty` checks and processing trims or
  uppercases; workflow evaluation returns `low` or `high` and run returns steps
  and final results.
- All modes MUST be offline, deterministic, and free of filesystem writes,
  network access, secrets, randomness, and wall-clock dependencies.

## Workflow

```mermaid
flowchart TD
    Request[run_system mode and payload] --> Mode{Mode}
    Mode -->|validate or inventory| Compose[Validate composition]
    Compose --> Report[Return report and inventory]
    Mode -->|demo| ValidateComposition[Validate composition]
    ValidateComposition --> MetaParse[metadata.parse]
    MetaParse --> MetaValidate[metadata.validate]
    MetaValidate --> MetaDescribe[metadata.describe]
    MetaDescribe --> ConfLoad[configuration.load]
    ConfLoad --> ConfMerge[configuration.merge]
    ConfMerge --> ConfValidate[configuration.validate]
    ConfValidate --> ModValidate[module.validate]
    ModValidate --> ModProcess[module.process]
    ModProcess --> WfEvaluate[workflow.evaluate]
    WfEvaluate --> WfRun[workflow.run]
    WfRun --> Result[Return status trace and lifecycle result]
```

## Python

### Composition Diagnostics and Registry

```python
"""Deterministic composition root for the core anatomy example system."""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
import heapq
import re
from typing import Any

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
MODULE_TYPES = (
    "module", "workflow", "system", "component", "agent", "plugin", "tool", "prompt",
)
MODULE_ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
CAPABILITY_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$")
SEMVER_PATTERN = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$"
)
TAG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
DESCRIPTION_LIMIT = 500
MAX_TAGS = 32
ALLOWED_RUNTIMES = (
    "python", "javascript", "typescript", "rust", "go", "shell", "mixed",
)
VALID_METADATA_TYPES = (
    "module", "system", "workflow", "agent", "component", "plugin", "tool", "prompt",
)
REQUIRED_METADATA_FIELDS = ("id", "name", "version", "author", "runtime")
PERMISSION_SCOPES = {
    "filesystem": ("read", "write", "execute"),
    "memory": ("local", "shared"),
    "network": ("local", "internet"),
    "environment": ("read", "write"),
    "exec": ("run",),
}

DEFAULT_METADATA_DOCUMENT = """---
# MAM Metadata
id: core-demo
name: Core Demo Module
version: 2.0.0
type: module
author: MAM Team
description: >
  End-to-end demo module for the core anatomy composition lifecycle.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - core
  - demo
dependencies: []
capabilities:
  - parse
  - validate
  - describe
permissions:
  filesystem:
    - read
---
# Core Demo Module
"""
DEFAULT_CONFIG_BASE: dict[str, Any] = {
    "name": "core-demo",
    "timeout": 30,
    "retries": 2,
}
DEFAULT_CONFIG_OVERRIDES: dict[str, Any] = {"timeout": 60}
REQUIRED_CONFIG_KEYS = ("name", "timeout")
DEFAULT_MODULE_DATA = "  core anatomy  "
DEFAULT_MODULE_FLAG = False
DEFAULT_WORKFLOW_VALUES: tuple[int, ...] = (1, 9)
DEFAULT_WORKFLOW_THRESHOLD = 5
PAYLOAD_SECTION_KEYS: dict[str, tuple[str, ...]] = {
    "metadata": ("document",),
    "configuration": ("base", "overrides"),
    "module": ("data", "flag"),
    "workflow": ("values", "threshold"),
}


class SystemError(ValueError):
    """Raised when a system mode or input violates the system contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured composition or runtime diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "core-system"

    def format(self) -> str:
        """Render a stable single-line diagnostic string."""
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable representation."""
        return {
            "severity": self.severity,
            "code": self.code,
            "message": self.message,
            "source": self.source,
        }


@dataclass(frozen=True)
class ModuleSpec:
    """Static registry metadata for one composed core anatomy module."""

    id: str
    name: str
    module_type: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    contract: str
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-serializable registry record."""
        return {
            "id": self.id,
            "name": self.name,
            "type": self.module_type,
            "version": self.version,
            "contract": self.contract,
            "capabilities": list(self.capabilities),
            "inputs": list(self.inputs),
            "outputs": list(self.outputs),
            "requires": list(self.requires),
        }


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        id="metadata",
        name="Metadata",
        module_type="module",
        capabilities=("parse", "validate", "describe"),
        inputs=("document", "strict"),
        outputs=("parsed", "valid", "missing", "errors"),
        contract=(
            "Parse MAM frontmatter metadata, validate identity and field bounds, "
            "and describe normalized metadata summaries."
        ),
        requires=(),
    ),
    ModuleSpec(
        id="configuration",
        name="Configuration",
        module_type="module",
        capabilities=("load", "merge", "validate"),
        inputs=("base", "overrides"),
        outputs=("config", "issues"),
        contract=(
            "Load defaults, merge overrides on top of base values, and validate "
            "that required configuration keys are present."
        ),
        requires=("metadata",),
    ),
    ModuleSpec(
        id="module",
        name="Module",
        module_type="module",
        capabilities=("process", "validate"),
        inputs=("data", "flag"),
        outputs=("result", "checks"),
        contract=(
            "Validate input completeness, trim string data, and optionally "
            "uppercase the processed value."
        ),
        requires=("configuration",),
    ),
    ModuleSpec(
        id="workflow",
        name="Workflow",
        module_type="workflow",
        capabilities=("run", "evaluate"),
        inputs=("values", "threshold"),
        outputs=("steps", "final"),
        contract=(
            "Evaluate numeric branch conditions against a threshold and run "
            "ordered workflow steps returning per-step results and final output."
        ),
        requires=("module",),
    ),
)

MODULES: list[str] = [spec.id for spec in MODULE_SPECS]
EDGES: list[tuple[str, str]] = [
    (spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires
]
MODULE_CAPABILITIES = tuple(sorted({
    capability for spec in MODULE_SPECS for capability in spec.capabilities
}))
CAPABILITIES: list[str] = sorted(
    set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)
)
```

### Registry, Edge, and Cycle Validation

```python
def capability_ownership(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
) -> dict[str, tuple[str, ...]]:
    """Return a deterministic capability -> sorted owner module ids mapping."""
    owners: dict[str, list[str]] = {}
    for module in modules:
        if not isinstance(module.id, str) or not module.id:
            continue
        for capability in module.capabilities:
            if not isinstance(capability, str) or not capability.strip():
                continue
            name = capability.strip()
            bucket = owners.setdefault(name, [])
            if module.id not in bucket:
                bucket.append(module.id)
    return {name: tuple(sorted(bucket)) for name, bucket in sorted(owners.items())}


def validate_registry(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    *,
    system_capabilities: Sequence[str] = SYSTEM_CAPABILITIES,
    exclusive_capabilities: bool = False,
) -> list[Diagnostic]:
    """Validate module ids, fields, capability ownership, and dependencies."""
    diagnostics: list[Diagnostic] = []
    known_ids = {
        module.id for module in modules
        if isinstance(module.id, str) and module.id.strip()
    }
    seen_ids: set[str] = set()
    for module in modules:
        source = module.id if isinstance(module.id, str) and module.id else "module"
        if not isinstance(module.id, str) or not module.id.strip():
            diagnostics.append(Diagnostic(
                "error", "EMPTY_MODULE_ID", "module id must be a non-empty string", source,
            ))
        else:
            if (
                not MODULE_ID_PATTERN.fullmatch(module.id)
                or "--" in module.id
            ):
                diagnostics.append(Diagnostic(
                    "error",
                    "INVALID_MODULE_ID",
                    f"module id {module.id!r} must be lowercase hyphenated without consecutive hyphens",
                    source,
                ))
            if module.id in seen_ids:
                diagnostics.append(Diagnostic(
                    "error",
                    "DUPLICATE_MODULE_ID",
                    f"module id {module.id!r} is duplicated",
                    source,
                ))
            seen_ids.add(module.id)
        if not isinstance(module.name, str) or not module.name.strip():
            diagnostics.append(Diagnostic(
                "error", "EMPTY_MODULE_NAME",
                f"module {source!r} must declare a name", source,
            ))
        if (
            not isinstance(module.module_type, str)
            or module.module_type.strip() not in MODULE_TYPES
        ):
            diagnostics.append(Diagnostic(
                "error", "INVALID_MODULE_TYPE",
                f"module {source!r} type must be one of: {', '.join(MODULE_TYPES)}",
                source,
            ))
        if not isinstance(module.contract, str) or not module.contract.strip():
            diagnostics.append(Diagnostic(
                "error", "EMPTY_CONTRACT",
                f"module {source!r} must declare a contract", source,
            ))
        if not module.inputs:
            diagnostics.append(Diagnostic(
                "error", "EMPTY_INPUTS",
                f"module {source!r} must declare at least one input", source,
            ))
        for name in module.inputs:
            if not isinstance(name, str) or not name.strip():
                diagnostics.append(Diagnostic(
                    "error", "INVALID_INPUT_NAME",
                    f"module {source!r} contains an invalid input name", source,
                ))
        if not module.outputs:
            diagnostics.append(Diagnostic(
                "error", "EMPTY_OUTPUTS",
                f"module {source!r} must declare at least one output", source,
            ))
        for name in module.outputs:
            if not isinstance(name, str) or not name.strip():
                diagnostics.append(Diagnostic(
                    "error", "INVALID_OUTPUT_NAME",
                    f"module {source!r} contains an invalid output name", source,
                ))
        if not module.capabilities:
            diagnostics.append(Diagnostic(
                "error", "EMPTY_CAPABILITIES",
                f"module {source!r} must declare at least one capability", source,
            ))
        local_capabilities: set[str] = set()
        for capability in module.capabilities:
            if (
                not isinstance(capability, str)
                or not CAPABILITY_PATTERN.fullmatch(capability.strip())
            ):
                diagnostics.append(Diagnostic(
                    "error", "INVALID_CAPABILITY",
                    f"module {source!r} capability {capability!r} must be lowercase snake_case or kebab-case",
                    source,
                ))
                continue
            cleaned = capability.strip()
            if cleaned in local_capabilities:
                diagnostics.append(Diagnostic(
                    "error", "DUPLICATE_CAPABILITY",
                    f"module {source!r} declares capability {cleaned!r} more than once",
                    source,
                ))
            local_capabilities.add(cleaned)
        seen_requires: set[str] = set()
        for requirement in module.requires:
            if not isinstance(requirement, str) or not requirement.strip():
                diagnostics.append(Diagnostic(
                    "error", "INVALID_DEPENDENCY",
                    f"module {source!r} contains an invalid dependency id", source,
                ))
                continue
            if requirement == module.id:
                diagnostics.append(Diagnostic(
                    "error", "SELF_DEPENDENCY",
                    f"module {source!r} cannot require itself", source,
                ))
            elif requirement not in known_ids:
                diagnostics.append(Diagnostic(
                    "error", "UNKNOWN_DEPENDENCY",
                    f"module {source!r} requires unknown module {requirement!r}", source,
                ))
            if requirement in seen_requires:
                diagnostics.append(Diagnostic(
                    "error", "DUPLICATE_DEPENDENCY",
                    f"module {source!r} repeats dependency {requirement!r}", source,
                ))
            seen_requires.add(requirement)
    seen_system: set[str] = set()
    for capability in system_capabilities:
        if (
            not isinstance(capability, str)
            or not CAPABILITY_PATTERN.fullmatch(capability.strip())
        ):
            diagnostics.append(Diagnostic(
                "error", "INVALID_CAPABILITY",
                f"system capability {capability!r} must be lowercase snake_case or kebab-case",
                "system",
            ))
            continue
        cleaned = capability.strip()
        if cleaned in seen_system:
            diagnostics.append(Diagnostic(
                "error", "DUPLICATE_SYSTEM_CAPABILITY",
                f"system capability {cleaned!r} is duplicated", "system",
            ))
        seen_system.add(cleaned)
    if exclusive_capabilities:
        for capability, owners in capability_ownership(modules).items():
            if len(owners) > 1:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_OWNERSHIP_CONFLICT",
                    f"capability {capability!r} is owned by multiple modules: {', '.join(owners)}",
                    "system",
                ))
    return diagnostics


def validate_edges(
    edges: Sequence[tuple[str, str]],
    known: Sequence[str],
) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for edge in edges:
        if not isinstance(edge, (tuple, list)) or len(edge) != 2:
            diagnostics.append(Diagnostic(
                "error", "INVALID_EDGE",
                f"edge must be a (source, target) pair, got {edge!r}", "system",
            ))
            continue
        source, target = edge[0], edge[1]
        if not isinstance(source, str) or source not in known_set:
            diagnostics.append(Diagnostic(
                "error", "DANGLING_EDGE_SOURCE",
                f"edge source {source!r} is unknown", "system",
            ))
        if not isinstance(target, str) or target not in known_set:
            diagnostics.append(Diagnostic(
                "error", "DANGLING_EDGE_TARGET",
                f"edge target {target!r} is unknown", "system",
            ))
        if source == target:
            diagnostics.append(Diagnostic(
                "error", "SELF_EDGE",
                f"edge {source!r} cannot point to itself", "system",
            ))
        key = (source, target)
        if key in seen:
            diagnostics.append(Diagnostic(
                "error", "DUPLICATE_EDGE",
                f"edge {source!r} -> {target!r} is duplicated", "system",
            ))
        seen.add(key)
    return diagnostics


def _combined_adjacency(
    modules: Sequence[ModuleSpec],
    edges: Sequence[tuple[str, str]],
) -> dict[str, set[str]]:
    adjacency: dict[str, set[str]] = {}
    for module in modules:
        if isinstance(module.id, str) and module.id:
            adjacency.setdefault(module.id, set())
    for module in modules:
        if not isinstance(module.id, str) or not module.id:
            continue
        for requirement in module.requires:
            if requirement in adjacency and requirement != module.id:
                adjacency[requirement].add(module.id)
    for edge in edges:
        if not isinstance(edge, (tuple, list)) or len(edge) != 2:
            continue
        source, target = edge[0], edge[1]
        if (
            isinstance(source, str)
            and isinstance(target, str)
            and source in adjacency
            and target in adjacency
            and source != target
        ):
            adjacency[source].add(target)
    return adjacency


def _priority_key(node: str, priority: Mapping[str, int]) -> tuple[int, str]:
    return (priority.get(node, 10**9), node)


def _find_cycle(
    adjacency: Mapping[str, Sequence[str]],
    priority: Mapping[str, int] | None = None,
) -> tuple[str, ...] | None:
    priority = priority or {}
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            index = stack.index(node)
            return tuple(stack[index:] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ()), key=lambda item: _priority_key(item, priority)):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency, key=lambda item: _priority_key(item, priority)):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[tuple[str, str]] = EDGES,
) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _combined_adjacency(modules, edges)
    node_order: list[str] = []
    for module in modules:
        if (
            isinstance(module.id, str)
            and module.id
            and module.id not in node_order
        ):
            node_order.append(module.id)
    priority = {node: index for index, node in enumerate(node_order)}
    indegree = {node: 0 for node in node_order}
    for node in node_order:
        for target in adjacency.get(node, ()):
            if target in indegree:
                indegree[target] += 1
    ready: list[tuple[int, str]] = [
        (priority[node], node)
        for node in node_order
        if indegree[node] == 0
    ]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        _, node = heapq.heappop(ready)
        order.append(node)
        for target in sorted(
            adjacency.get(node, ()),
            key=lambda item: _priority_key(item, priority),
        ):
            if target not in indegree:
                continue
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, (priority[target], target))
    diagnostics: list[Diagnostic] = []
    if len(order) != len(node_order):
        cycle = _find_cycle(adjacency, priority)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic(
            "error", "MODULE_CYCLE",
            f"composition graph contains a cycle: {path}", "system",
        ))
        ordered = set(order)
        for node in node_order:
            if node not in ordered:
                diagnostics.append(Diagnostic(
                    "error", "UNORDERED_MODULE",
                    f"module {node!r} could not be ordered", node,
                ))
    return tuple(order), diagnostics
```

### Composition Report and Inventory

```python
@dataclass(frozen=True)
class CompositionReport:
    """Validated core system composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    system_capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        """Return True when composition validation found no errors."""
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-serializable composition report."""
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "system_capabilities": list(self.system_capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {
                key: list(value) for key, value in self.dependencies.items()
            },
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def validate_composition(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[tuple[str, str]] = EDGES,
    system_capabilities: Sequence[str] = SYSTEM_CAPABILITIES,
    *,
    exclusive_capabilities: bool = False,
) -> CompositionReport:
    """Validate the complete module registry, capabilities, edges, and order."""
    diagnostics = validate_registry(
        modules,
        system_capabilities=system_capabilities,
        exclusive_capabilities=exclusive_capabilities,
    )
    known = [
        module.id for module in modules
        if isinstance(module.id, str) and module.id
    ]
    diagnostics.extend(validate_edges(edges, known))
    order, ordering_diagnostics = topological_order(modules, edges)
    diagnostics.extend(ordering_diagnostics)
    status = "error" if any(
        item.severity == "error" for item in diagnostics
    ) else "ok"
    module_caps = {
        capability.strip()
        for module in modules
        for capability in module.capabilities
        if isinstance(capability, str) and capability.strip()
    }
    system_caps = {
        capability.strip()
        for capability in system_capabilities
        if isinstance(capability, str) and capability.strip()
    }
    capabilities = tuple(sorted(module_caps | system_caps))
    dependencies: dict[str, tuple[str, ...]] = {}
    for module in modules:
        if isinstance(module.id, str) and module.id:
            dependencies[module.id] = tuple(module.requires)
    normalized_edges = tuple(
        (edge[0], edge[1])
        for edge in edges
        if isinstance(edge, (tuple, list)) and len(edge) == 2
    )
    return CompositionReport(
        status=status,
        modules=tuple(known),
        order=order,
        capabilities=capabilities,
        system_capabilities=tuple(system_capabilities),
        edges=normalized_edges,
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[tuple[str, str]] = EDGES,
    system_capabilities: Sequence[str] = SYSTEM_CAPABILITIES,
) -> dict[str, Any]:
    """Return a structured inventory of modules, capabilities, edges, and order."""
    ownership = capability_ownership(modules)
    order, _ = topological_order(modules, edges)
    known = [
        module.id for module in modules
        if isinstance(module.id, str) and module.id
    ]
    edge_pairs = [
        (edge[0], edge[1])
        for edge in edges
        if isinstance(edge, (tuple, list)) and len(edge) == 2
    ]
    incoming = {module_id: [] for module_id in known}
    outgoing = {module_id: [] for module_id in known}
    for source, target in edge_pairs:
        if source in outgoing:
            outgoing[source].append(target)
        if target in incoming:
            incoming[target].append(source)
    type_counts: dict[str, int] = {}
    for module in modules:
        if isinstance(module.module_type, str):
            type_counts[module.module_type] = type_counts.get(module.module_type, 0) + 1
    shared = {
        capability: list(owners)
        for capability, owners in ownership.items()
        if len(owners) > 1
    }
    module_capabilities = sorted({
        capability.strip()
        for module in modules
        for capability in module.capabilities
        if isinstance(capability, str) and capability.strip()
    })
    records = []
    for module in modules:
        record = module.to_dict()
        record["edges_in"] = list(incoming.get(module.id, ()))
        record["edges_out"] = list(outgoing.get(module.id, ()))
        record["depends_on"] = list(module.requires)
        records.append(record)
    return {
        "count": len(modules),
        "module_count": len(modules),
        "edge_count": len(edge_pairs),
        "capability_count": len(ownership),
        "order": list(order),
        "modules": records,
        "capabilities": {
            capability: list(owners) for capability, owners in ownership.items()
        },
        "shared_capabilities": shared,
        "module_capabilities": module_capabilities,
        "system_capabilities": [
            item for item in system_capabilities if isinstance(item, str)
        ],
        "dependencies": {
            module.id: list(module.requires)
            for module in modules
            if isinstance(module.id, str) and module.id
        },
        "edges": [[source, target] for source, target in edge_pairs],
        "types": dict(sorted(type_counts.items())),
    }
```

### Reference Metadata Parser

```python
def _ref_strip_comment(text: str) -> str:
    quote: str | None = None
    escaped = False
    for index, char in enumerate(text):
        if quote == '"':
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quote = None
        elif quote == "'":
            if char == "'":
                quote = None
        elif char in ('"', "'"):
            quote = char
        elif char == "#" and (index == 0 or text[index - 1].isspace()):
            return text[:index].rstrip()
    return text.rstrip()


def _ref_split_entry(content: str) -> tuple[str, str] | None:
    quote: str | None = None
    escaped = False
    for index, char in enumerate(content):
        if quote == '"':
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quote = None
        elif quote == "'":
            if char == "'":
                quote = None
        elif char in ('"', "'"):
            quote = char
        elif char == ":" and (index + 1 == len(content) or content[index + 1].isspace()):
            key = content[:index].strip()
            if not key:
                return None
            return key, content[index + 1:]
    return None


def _ref_split_flow(inner: str, lineno: int) -> list[str]:
    parts: list[str] = []
    current: list[str] = []
    quote: str | None = None
    escaped = False
    depth = 0
    for char in inner:
        if quote:
            current.append(char)
            if quote == '"' and escaped:
                escaped = False
            elif quote == '"' and char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif char in ('"', "'"):
            quote = char
            current.append(char)
        elif char in "[{":
            depth += 1
            current.append(char)
        elif char in "]}":
            depth -= 1
            current.append(char)
        elif char == "," and depth == 0:
            part = "".join(current).strip()
            if not part:
                raise SystemError(f"empty flow list item at line {lineno}")
            parts.append(part)
            current = []
        else:
            current.append(char)
    if quote:
        raise SystemError(f"unterminated quote in flow list at line {lineno}")
    part = "".join(current).strip()
    if not part:
        raise SystemError(f"empty flow list item at line {lineno}")
    parts.append(part)
    return parts


def _ref_parse_scalar(text: str, lineno: int) -> Any:
    value = text.strip()
    if not value:
        return None
    if value[0] == '"':
        if len(value) < 2 or not value.endswith('"'):
            raise SystemError(f"unterminated double quoted string at line {lineno}")
        inner = value[1:-1]
        output: list[str] = []
        escapes = {
            '"': '"', "\\": "\\", "/": "/", "n": "\n", "t": "\t", "r": "\r",
            "b": "\b", "f": "\f", "0": "\0", " ": " ",
        }
        index = 0
        while index < len(inner):
            char = inner[index]
            if char == "\\":
                if index + 1 >= len(inner):
                    raise SystemError(f"invalid escape at line {lineno}")
                escape = inner[index + 1]
                if escape in escapes:
                    output.append(escapes[escape])
                    index += 2
                elif escape in ("x", "u", "U"):
                    width = {"x": 2, "u": 4, "U": 8}[escape]
                    digits = inner[index + 2:index + 2 + width]
                    if len(digits) != width or not re.fullmatch(
                        rf"[0-9A-Fa-f]{{{width}}}", digits
                    ):
                        raise SystemError(f"invalid unicode escape at line {lineno}")
                    output.append(chr(int(digits, 16)))
                    index += 2 + width
                else:
                    raise SystemError(f"unsupported escape \\{escape} at line {lineno}")
            else:
                output.append(char)
                index += 1
        return "".join(output)
    if value[0] == "'":
        if len(value) < 2 or not value.endswith("'"):
            raise SystemError(f"unterminated single quoted string at line {lineno}")
        return value[1:-1].replace("''", "'")
    if value.startswith("["):
        if not value.endswith("]"):
            raise SystemError(f"unterminated flow list at line {lineno}")
        inner = value[1:-1].strip()
        if not inner:
            return []
        return [
            _ref_parse_scalar(part, lineno)
            for part in _ref_split_flow(inner, lineno)
        ]
    if value in ("~", "null", "Null", "NULL"):
        return None
    if value in ("true", "True", "TRUE"):
        return True
    if value in ("false", "False", "FALSE"):
        return False
    if re.fullmatch(r"[-+]?[0-9]+", value):
        return int(value)
    if re.fullmatch(r"[-+]?(?:[0-9]+\.[0-9]*|\.[0-9]+)(?:[eE][-+]?[0-9]+)?", value):
        try:
            return float(value)
        except ValueError:
            return value
    return value


class _ReferenceMetadataParser:
    """Compact indentation-aware parser for reference metadata documents."""

    def __init__(self, lines: list[tuple[int, str]]) -> None:
        self.lines = list(lines)
        self.pos = 0

    def _current(self) -> tuple[int, str]:
        return self.lines[self.pos]

    def _skip(self) -> None:
        while self.pos < len(self.lines):
            stripped = self.lines[self.pos][1].strip()
            if not stripped or stripped.startswith("#"):
                self.pos += 1
            else:
                break

    def _indent(self, raw: str, lineno: int) -> int:
        prefix = raw[:len(raw) - len(raw.lstrip(" \t"))]
        if "\t" in prefix:
            raise SystemError(f"tabs are not allowed for indentation at line {lineno}")
        return len(raw) - len(raw.lstrip(" "))

    @staticmethod
    def _is_sequence(content: str) -> bool:
        return content == "-" or content.startswith("- ")

    def parse(self) -> dict[str, Any]:
        self._skip()
        if self.pos >= len(self.lines):
            return {}
        lineno, raw = self._current()
        indent = self._indent(raw, lineno)
        if indent != 0:
            raise SystemError(f"top-level keys must start at column 0 at line {lineno}")
        if self._is_sequence(raw.strip()):
            raise SystemError(f"frontmatter root must be a mapping at line {lineno}")
        data = self._parse_mapping(indent)
        self._skip()
        if self.pos < len(self.lines):
            extra_line, _ = self._current()
            raise SystemError(f"unexpected content at line {extra_line}")
        return data

    def _parse_node(self, indent: int) -> Any:
        self._skip()
        if self.pos >= len(self.lines):
            return None
        raw = self._current()[1]
        if self._is_sequence(raw.strip()):
            return self._parse_sequence(indent)
        return self._parse_mapping(indent)

    def _read_block(self, header: str, parent_indent: int) -> str:
        raw_lines: list[tuple[int, str]] = []
        while self.pos < len(self.lines):
            lineno, raw = self.lines[self.pos]
            if raw.strip() == "":
                raw_lines.append((lineno, ""))
                self.pos += 1
                continue
            indent = self._indent(raw, lineno)
            if indent <= parent_indent:
                break
            raw_lines.append((lineno, raw))
            self.pos += 1
        chomp = header[1] if len(header) > 1 else ""
        nonempty = [(lineno, raw) for lineno, raw in raw_lines if raw.strip() != ""]
        if not nonempty:
            return "\n" * len(raw_lines) if chomp == "+" else ""
        base = min(self._indent(raw, lineno) for lineno, raw in nonempty)
        content = [
            "" if raw.strip() == "" else raw[base:]
            for _, raw in raw_lines
        ]
        if header[0] == "|":
            rendered = "\n".join(content)
        else:
            parts: list[str] = []
            paragraph: list[str] = []
            for line in content:
                if line == "":
                    if paragraph:
                        parts.append(" ".join(paragraph))
                        paragraph = []
                    parts.append("")
                else:
                    paragraph.append(line)
            if paragraph:
                parts.append(" ".join(paragraph))
            rendered = "\n".join(parts)
        stripped = rendered.rstrip("\n")
        if chomp == "-":
            return stripped
        if chomp == "+":
            return rendered + "\n"
        return stripped + ("\n" if stripped else "")

    def _parse_mapping(self, indent: int) -> dict[str, Any]:
        result: dict[str, Any] = {}
        while True:
            self._skip()
            if self.pos >= len(self.lines):
                break
            lineno, raw = self._current()
            current_indent = self._indent(raw, lineno)
            if current_indent < indent:
                break
            if current_indent > indent:
                raise SystemError(f"unexpected indentation at line {lineno}")
            content = raw.strip()
            if self._is_sequence(content):
                raise SystemError(f"mixed collection at line {lineno}")
            clean = _ref_strip_comment(content)
            if not clean:
                self.pos += 1
                continue
            split = _ref_split_entry(clean)
            if split is None:
                raise SystemError(f"expected key: value at line {lineno}")
            raw_key, raw_rest = split
            key = raw_key.strip()
            if len(key) >= 2 and key[0] in ('"', "'") and key[-1] == key[0]:
                key = key[1:-1]
            if not key:
                raise SystemError(f"empty key at line {lineno}")
            if key in result:
                raise SystemError(f"duplicate key {key!r} at line {lineno}")
            rest = raw_rest.strip()
            if not rest:
                self.pos += 1
                self._skip()
                if self.pos < len(self.lines):
                    next_lineno, next_raw = self._current()
                    next_indent = self._indent(next_raw, next_lineno)
                    value = self._parse_node(next_indent) if next_indent > indent else None
                else:
                    value = None
            elif rest in ("|", "|-", "|+", ">", ">-", ">+"):
                self.pos += 1
                value = self._read_block(rest, indent)
            else:
                self.pos += 1
                value = _ref_parse_scalar(rest, lineno)
            result[key] = value
        return result

    def _parse_sequence(self, indent: int) -> list[Any]:
        items: list[Any] = []
        while True:
            self._skip()
            if self.pos >= len(self.lines):
                break
            lineno, raw = self._current()
            current_indent = self._indent(raw, lineno)
            if current_indent < indent:
                break
            if current_indent > indent:
                raise SystemError(f"unexpected indentation at line {lineno}")
            content = raw.strip()
            if not self._is_sequence(content):
                break
            item_content = content[1:].strip()
            if not item_content:
                self.pos += 1
                self._skip()
                if self.pos < len(self.lines):
                    next_lineno, next_raw = self._current()
                    next_indent = self._indent(next_raw, next_lineno)
                    items.append(self._parse_node(next_indent) if next_indent > indent else None)
                else:
                    items.append(None)
                continue
            clean = _ref_strip_comment(item_content)
            if clean in ("|", "|-", "|+", ">", ">-", ">+"):
                self.pos += 1
                items.append(self._read_block(clean, indent))
                continue
            if _ref_split_entry(clean) is not None:
                dash_index = len(raw) - len(raw.lstrip(" "))
                mutated = raw[:dash_index] + " " + raw[dash_index + 1:]
                self.lines[self.pos] = (lineno, mutated)
                map_indent = len(mutated) - len(mutated.lstrip(" "))
                items.append(self._parse_mapping(map_indent))
                continue
            self.pos += 1
            items.append(_ref_parse_scalar(clean, lineno))
        return items


def _ref_frontmatter_lines(document: str) -> list[tuple[int, str]]:
    if not isinstance(document, str):
        raise SystemError("metadata document must be a string")
    text = document.lstrip("\ufeff")
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise SystemError("metadata document must begin with --- frontmatter")
    closing: int | None = None
    for index in range(1, len(lines)):
        if lines[index].strip() in ("---", "..."):
            closing = index
            break
    if closing is None:
        raise SystemError("frontmatter block is not closed by ---")
    return [(index + 1, lines[index]) for index in range(1, closing)]


def ref_parse_metadata(document: str) -> dict[str, Any]:
    """Reference metadata parse handler matching the metadata module contract."""
    return _ReferenceMetadataParser(_ref_frontmatter_lines(document)).parse()
```

### Reference Validation and Lifecycle Handlers

```python
def _ref_issue(
    issues: list[dict[str, Any]],
    code: str,
    message: str,
    field: str | None = None,
) -> None:
    issues.append({
        "code": code,
        "severity": "error",
        "message": message,
        "field": field,
    })


def ref_validate_metadata(data: Any) -> dict[str, Any]:
    """Reference metadata validation handler with structured issues."""
    issues: list[dict[str, Any]] = []
    if not isinstance(data, Mapping):
        _ref_issue(issues, "INVALID_METADATA_TYPE", "metadata must be an object")
        return {
            "valid": False,
            "missing": list(REQUIRED_METADATA_FIELDS),
            "issues": issues,
            "error_codes": ["INVALID_METADATA_TYPE"],
        }
    missing: list[str] = []
    for field_name in REQUIRED_METADATA_FIELDS:
        value = data.get(field_name)
        if value is None or (isinstance(value, str) and not value.strip()):
            missing.append(field_name)
            _ref_issue(
                issues, "MISSING_FIELD",
                f"required field {field_name!r} is missing or empty", field_name,
            )
    if "id" not in missing:
        value = data.get("id")
        if (
            not isinstance(value, str)
            or not MODULE_ID_PATTERN.fullmatch(value.strip())
            or "--" in value
        ):
            _ref_issue(
                issues, "INVALID_ID",
                "id must be lowercase hyphenated without consecutive hyphens", "id",
            )
    if "version" not in missing:
        value = data.get("version")
        if not isinstance(value, str) or not SEMVER_PATTERN.fullmatch(value.strip()):
            _ref_issue(
                issues, "INVALID_VERSION",
                "version must follow Semantic Versioning 2.0.0", "version",
            )
    if "name" not in missing:
        value = data.get("name")
        if not isinstance(value, str) or len(value.strip()) > 128:
            _ref_issue(issues, "INVALID_NAME", "name must be a string of at most 128 characters", "name")
    if "author" not in missing:
        value = data.get("author")
        if not isinstance(value, str) or len(value.strip()) > 128:
            _ref_issue(issues, "INVALID_AUTHOR", "author must be a string of at most 128 characters", "author")
    if "runtime" not in missing:
        value = data.get("runtime")
        if isinstance(value, str):
            if value.strip() not in ALLOWED_RUNTIMES:
                _ref_issue(
                    issues, "INVALID_RUNTIME",
                    f"runtime must be one of: {', '.join(ALLOWED_RUNTIMES)}", "runtime",
                )
        elif isinstance(value, Mapping):
            language = value.get("language")
            if not isinstance(language, str) or language.strip() not in ALLOWED_RUNTIMES:
                _ref_issue(
                    issues, "INVALID_RUNTIME",
                    f"runtime.language must be one of: {', '.join(ALLOWED_RUNTIMES)}",
                    "runtime.language",
                )
        else:
            _ref_issue(issues, "INVALID_RUNTIME", "runtime must be a string or mapping", "runtime")
    if "type" in data and data.get("type") is not None:
        value = data.get("type")
        if not isinstance(value, str) or value.strip() not in VALID_METADATA_TYPES:
            _ref_issue(
                issues, "INVALID_TYPE",
                f"type must be one of: {', '.join(VALID_METADATA_TYPES)}", "type",
            )
    if "description" in data and data.get("description") is not None:
        value = data.get("description")
        if not isinstance(value, str) or len(value.strip()) > DESCRIPTION_LIMIT:
            _ref_issue(
                issues, "DESCRIPTION_TOO_LONG",
                f"description must be a string of at most {DESCRIPTION_LIMIT} characters",
                "description",
            )
    if "tags" in data and data.get("tags") is not None:
        value = data.get("tags")
        if not isinstance(value, list):
            _ref_issue(issues, "INVALID_TAGS_TYPE", "tags must be a list", "tags")
        else:
            if len(value) > MAX_TAGS:
                _ref_issue(issues, "TOO_MANY_TAGS", f"tags must contain at most {MAX_TAGS} entries", "tags")
            seen_tags: set[str] = set()
            for index, tag in enumerate(value):
                if not isinstance(tag, str) or not tag.strip():
                    _ref_issue(issues, "INVALID_TAG", f"tag at index {index} must be a non-empty string", f"tags[{index}]")
                    continue
                cleaned = tag.strip()
                if cleaned in seen_tags:
                    _ref_issue(issues, "DUPLICATE_TAG", f"tag {cleaned!r} is duplicated", f"tags[{index}]")
                seen_tags.add(cleaned)
                if not TAG_PATTERN.fullmatch(cleaned.lower()):
                    _ref_issue(issues, "INVALID_TAG", f"tag {cleaned!r} contains unsupported characters", f"tags[{index}]")
    if "capabilities" in data and data.get("capabilities") is not None:
        value = data.get("capabilities")
        if not isinstance(value, list):
            _ref_issue(issues, "INVALID_CAPABILITIES_TYPE", "capabilities must be a list", "capabilities")
        else:
            seen_caps: set[str] = set()
            for index, capability in enumerate(value):
                if not isinstance(capability, str) or not CAPABILITY_PATTERN.fullmatch(capability.strip()):
                    _ref_issue(issues, "INVALID_CAPABILITY", "capability must be lowercase snake_case or kebab-case", f"capabilities[{index}]")
                    continue
                cleaned = capability.strip()
                if cleaned in seen_caps:
                    _ref_issue(issues, "DUPLICATE_CAPABILITY", f"capability {cleaned!r} is duplicated", f"capabilities[{index}]")
                seen_caps.add(cleaned)
    if "dependencies" in data and data.get("dependencies") is not None:
        value = data.get("dependencies")
        if not isinstance(value, list):
            _ref_issue(issues, "INVALID_DEPENDENCIES_TYPE", "dependencies must be a list", "dependencies")
        else:
            seen_deps: set[str] = set()
            for index, entry in enumerate(value):
                if isinstance(entry, str):
                    name = entry.strip().split()[0] if entry.strip() else ""
                elif isinstance(entry, Mapping):
                    raw_name = entry.get("name")
                    name = raw_name.strip() if isinstance(raw_name, str) else ""
                    constraint = entry.get("version")
                    if constraint is not None and (
                        not isinstance(constraint, str)
                        or not re.fullmatch(
                            r"(?:===|==|!=|>=|<=|>|<|\^|~)?\s*\d+(?:\.\d+){0,2}(?:[-+][0-9A-Za-z.-]+)?",
                            constraint.strip(),
                        )
                    ):
                        _ref_issue(issues, "INVALID_DEPENDENCY_VERSION", "dependency version constraint is invalid", f"dependencies[{index}].version")
                else:
                    name = ""
                if not name:
                    _ref_issue(issues, "INVALID_DEPENDENCY", "dependency must have a non-empty name", f"dependencies[{index}]")
                    continue
                if name in seen_deps:
                    _ref_issue(issues, "DUPLICATE_DEPENDENCY", f"dependency {name!r} is duplicated", f"dependencies[{index}]")
                seen_deps.add(name)
    if "permissions" in data and data.get("permissions") is not None:
        value = data.get("permissions")
        if isinstance(value, list):
            for index, scope in enumerate(value):
                if not isinstance(scope, str) or scope.strip() not in PERMISSION_SCOPES:
                    _ref_issue(
                        issues, "INVALID_PERMISSION",
                        f"permission scope must be one of: {', '.join(sorted(PERMISSION_SCOPES))}",
                        f"permissions[{index}]",
                    )
        elif isinstance(value, Mapping):
            for raw_scope, actions in value.items():
                scope = raw_scope.strip() if isinstance(raw_scope, str) else ""
                if scope not in PERMISSION_SCOPES:
                    _ref_issue(issues, "INVALID_PERMISSION_SCOPE", f"unknown permission scope {scope!r}", "permissions")
                    continue
                allowed = PERMISSION_SCOPES[scope]
                action_items = [actions] if isinstance(actions, str) else actions
                if not isinstance(action_items, list):
                    _ref_issue(issues, "INVALID_PERMISSIONS_TYPE", f"actions for {scope!r} must be a string or list", "permissions")
                    continue
                for action in action_items:
                    if not isinstance(action, str) or action.strip() not in allowed:
                        _ref_issue(
                            issues, "INVALID_PERMISSION_ACTION",
                            f"action for {scope!r} must be one of: {', '.join(allowed)}",
                            f"permissions.{scope}",
                        )
        else:
            _ref_issue(issues, "INVALID_PERMISSIONS_TYPE", "permissions must be a list or mapping", "permissions")
    return {
        "valid": not issues,
        "missing": missing,
        "issues": issues,
        "error_codes": sorted({item["code"] for item in issues}),
    }


def ref_describe_metadata(data: Mapping[str, Any]) -> str:
    """Reference metadata describe handler returning a deterministic summary string."""
    if not isinstance(data, Mapping):
        return "Unnamed v? (id=?, runtime=unknown, capabilities=0)"
    runtime = data.get("runtime")
    if isinstance(runtime, Mapping):
        language = runtime.get("language", "")
        version = runtime.get("version", "")
        runtime_text = " ".join(
            part for part in (
                language.strip() if isinstance(language, str) else "",
                version.strip() if isinstance(version, str) else "",
            ) if part
        ) or "unknown"
    elif isinstance(runtime, str) and runtime.strip():
        runtime_text = runtime.strip()
    else:
        runtime_text = "unknown"
    capabilities = data.get("capabilities")
    capability_count = len(capabilities) if isinstance(capabilities, list) else 0
    name = data.get("name") if isinstance(data.get("name"), str) and data.get("name").strip() else "Unnamed"
    version = data.get("version") if isinstance(data.get("version"), str) and data.get("version").strip() else "?"
    metadata_id = data.get("id") if isinstance(data.get("id"), str) and data.get("id").strip() else "?"
    return (
        f"{name} v{version} (id={metadata_id}, runtime={runtime_text}, "
        f"capabilities={capability_count})"
    )


def ref_config_load(base: Mapping[str, Any]) -> dict[str, Any]:
    """Reference configuration load handler returning a defensive copy."""
    if not isinstance(base, Mapping):
        raise SystemError("configuration.base must be an object")
    return dict(base)


def ref_config_merge(
    base: Mapping[str, Any],
    overrides: Mapping[str, Any] | None,
) -> dict[str, Any]:
    """Reference configuration merge handler applying shallow overrides."""
    if not isinstance(base, Mapping):
        raise SystemError("configuration base must be an object")
    if overrides is None:
        overrides = {}
    if not isinstance(overrides, Mapping):
        raise SystemError("configuration overrides must be an object")
    merged = dict(base)
    merged.update(dict(overrides))
    return merged


def ref_config_validate(config: Mapping[str, Any]) -> list[str]:
    """Reference configuration validate handler returning missing required keys."""
    if not isinstance(config, Mapping):
        raise SystemError("configuration must be an object")
    return [key for key in REQUIRED_CONFIG_KEYS if key not in config]


def ref_module_validate(data: str) -> list[str]:
    """Reference module validate handler returning performed check names."""
    if not isinstance(data, str):
        raise SystemError("module data must be a string")
    checks: list[str] = []
    if data:
        checks.append("non_empty")
    return checks


def ref_module_process(data: str, flag: bool = False) -> str:
    """Reference module process handler trimming and optionally uppercasing data."""
    if not isinstance(data, str):
        raise SystemError("module data must be a string")
    if not isinstance(flag, bool):
        raise SystemError("module flag must be a boolean")
    value = data.strip()
    return value.upper() if flag else value


def ref_workflow_evaluate(value: int | float, threshold: int | float = 5) -> str:
    """Reference workflow evaluate handler returning low or high branch label."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SystemError("workflow value must be a number")
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)):
        raise SystemError("workflow threshold must be a number")
    return "low" if value < threshold else "high"


def ref_workflow_run(
    values: Sequence[int | float],
    threshold: int | float = 5,
) -> dict[str, Any]:
    """Reference workflow run handler returning per-step results and final output."""
    if isinstance(values, (str, bytes, bytearray)) or not isinstance(values, Sequence):
        raise SystemError("workflow values must be a list of numbers")
    steps = [
        {"value": value, "branch": ref_workflow_evaluate(value, threshold)}
        for value in values
    ]
    return {"steps": steps, "final": steps}
```

### Lifecycle Orchestration and System API

```python
def _resolve_options(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    if payload is None:
        raw: Mapping[str, Any] = {}
    elif not isinstance(payload, Mapping):
        raise SystemError("payload must be an object")
    else:
        raw = payload
    unknown_sections = sorted(str(key) for key in set(raw) - set(PAYLOAD_SECTION_KEYS))
    if unknown_sections:
        raise SystemError(f"unknown payload keys: {', '.join(unknown_sections)}")
    sections: dict[str, dict[str, Any]] = {}
    for section, allowed_keys in PAYLOAD_SECTION_KEYS.items():
        value = raw.get(section, {})
        if value is None:
            value = {}
        if not isinstance(value, Mapping):
            raise SystemError(f"{section} options must be an object")
        unknown_keys = sorted(str(key) for key in set(value) - set(allowed_keys))
        if unknown_keys:
            raise SystemError(f"unknown {section} keys: {', '.join(unknown_keys)}")
        sections[section] = dict(value)
    metadata_options = sections["metadata"]
    config_options = sections["configuration"]
    module_options = sections["module"]
    workflow_options = sections["workflow"]
    document = metadata_options.get("document", DEFAULT_METADATA_DOCUMENT)
    if not isinstance(document, str) or not document.strip():
        raise SystemError("metadata.document must be a non-empty string")
    base = config_options.get("base", DEFAULT_CONFIG_BASE)
    overrides = config_options.get("overrides", DEFAULT_CONFIG_OVERRIDES)
    if not isinstance(base, Mapping):
        raise SystemError("configuration.base must be an object")
    if overrides is None:
        overrides = {}
    if not isinstance(overrides, Mapping):
        raise SystemError("configuration.overrides must be an object")
    data = module_options.get("data", DEFAULT_MODULE_DATA)
    flag = module_options.get("flag", DEFAULT_MODULE_FLAG)
    if not isinstance(data, str):
        raise SystemError("module.data must be a string")
    if not isinstance(flag, bool):
        raise SystemError("module.flag must be a boolean")
    values = workflow_options.get("values", DEFAULT_WORKFLOW_VALUES)
    threshold = workflow_options.get("threshold", DEFAULT_WORKFLOW_THRESHOLD)
    if isinstance(values, (str, bytes, bytearray)) or not isinstance(values, Sequence):
        raise SystemError("workflow.values must be a list of numbers")
    normalized_values = list(values)
    for index, value in enumerate(normalized_values):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise SystemError(f"workflow.values[{index}] must be a number")
    if isinstance(threshold, bool) or not isinstance(threshold, (int, float)):
        raise SystemError("workflow.threshold must be a number")
    return {
        "metadata_document": document,
        "config_base": dict(base),
        "config_overrides": dict(overrides),
        "module_data": data,
        "module_flag": flag,
        "workflow_values": normalized_values,
        "workflow_threshold": threshold,
    }


def _record_step(
    trace: list[dict[str, Any]],
    module: str,
    capability: str,
    status: str = "ok",
    **detail: Any,
) -> None:
    entry: dict[str, Any] = {
        "step": f"{module}.{capability}",
        "module": module,
        "capability": capability,
        "status": status,
    }
    if detail:
        entry["detail"] = detail
    trace.append(entry)


def _lifecycle_failure(
    trace: list[dict[str, Any]],
    lifecycle: dict[str, Any],
    reason: str,
    errors: list[str],
) -> dict[str, Any]:
    return {
        "status": "error",
        "reason": reason,
        "trace": trace,
        "lifecycle": lifecycle,
        "errors": errors,
    }


def simulate_lifecycle(
    payload: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Run the deterministic metadata -> configuration -> module -> workflow demo."""
    options = _resolve_options(payload)
    trace: list[dict[str, Any]] = []
    lifecycle: dict[str, Any] = {}
    try:
        parsed = ref_parse_metadata(options["metadata_document"])
    except SystemError as exc:
        _record_step(trace, "metadata", "parse", "error", error=str(exc))
        return _lifecycle_failure(
            trace, lifecycle, "metadata parse failed",
            [f"METADATA_PARSE_ERROR: {exc}"],
        )
    _record_step(trace, "metadata", "parse", "ok", keys=sorted(parsed.keys()))
    validation = ref_validate_metadata(parsed)
    _record_step(
        trace, "metadata", "validate",
        "ok" if validation["valid"] else "error",
        valid=validation["valid"], missing=list(validation["missing"]),
    )
    summary = ref_describe_metadata(parsed) if parsed else ""
    _record_step(
        trace, "metadata", "describe",
        "ok" if summary else "error", summary=summary,
    )
    lifecycle["metadata"] = {
        "parsed": parsed,
        "validation": validation,
        "summary": summary,
    }
    if not validation["valid"]:
        return _lifecycle_failure(
            trace, lifecycle, "metadata validation failed",
            [f"METADATA_INVALID: {', '.join(validation['error_codes'])}"],
        )
    try:
        loaded = ref_config_load(options["config_base"])
        _record_step(
            trace, "configuration", "load", "ok",
            keys=sorted(str(key) for key in loaded.keys()),
        )
        merged = ref_config_merge(loaded, options["config_overrides"])
        _record_step(
            trace, "configuration", "merge", "ok",
            keys=sorted(str(key) for key in merged.keys()),
        )
        issues = ref_config_validate(merged)
    except SystemError as exc:
        _record_step(trace, "configuration", "load", "error", error=str(exc))
        return _lifecycle_failure(
            trace, lifecycle, "configuration failed",
            [f"CONFIGURATION_ERROR: {exc}"],
        )
    _record_step(
        trace, "configuration", "validate",
        "ok" if not issues else "error", issues=list(issues),
    )
    lifecycle["configuration"] = {"config": merged, "issues": list(issues)}
    if issues:
        return _lifecycle_failure(
            trace, lifecycle, "configuration validation failed",
            [f"CONFIGURATION_INVALID: missing {', '.join(issues)}"],
        )
    try:
        checks = ref_module_validate(options["module_data"])
    except SystemError as exc:
        _record_step(trace, "module", "validate", "error", error=str(exc))
        return _lifecycle_failure(
            trace, lifecycle, "module validation failed",
            [f"MODULE_ERROR: {exc}"],
        )
    _record_step(
        trace, "module", "validate",
        "ok" if "non_empty" in checks else "error",
        checks=list(checks),
    )
    if "non_empty" not in checks:
        lifecycle["module"] = {
            "data": options["module_data"],
            "checks": list(checks),
            "result": None,
        }
        return _lifecycle_failure(
            trace, lifecycle, "module validation failed",
            ["MODULE_INVALID: module.data must be non-empty"],
        )
    try:
        processed = ref_module_process(
            options["module_data"], options["module_flag"],
        )
    except SystemError as exc:
        _record_step(trace, "module", "process", "error", error=str(exc))
        lifecycle["module"] = {
            "data": options["module_data"],
            "checks": list(checks),
            "result": None,
        }
        return _lifecycle_failure(
            trace, lifecycle, "module processing failed",
            [f"MODULE_ERROR: {exc}"],
        )
    _record_step(
        trace, "module", "process", "ok",
        result=processed, flag=options["module_flag"],
    )
    lifecycle["module"] = {
        "data": options["module_data"],
        "checks": list(checks),
        "result": processed,
    }
    try:
        branches = [
            ref_workflow_evaluate(value, options["workflow_threshold"])
            for value in options["workflow_values"]
        ]
        _record_step(trace, "workflow", "evaluate", "ok", branches=branches)
        outcome = ref_workflow_run(
            options["workflow_values"], options["workflow_threshold"],
        )
        _record_step(
            trace, "workflow", "run", "ok",
            count=len(outcome["steps"]),
        )
    except SystemError as exc:
        _record_step(trace, "workflow", "run", "error", error=str(exc))
        return _lifecycle_failure(
            trace, lifecycle, "workflow failed",
            [f"WORKFLOW_ERROR: {exc}"],
        )
    lifecycle["workflow"] = {
        "branches": branches,
        "steps": outcome["steps"],
        "final": outcome["final"],
    }
    return {
        "status": "ok",
        "trace": trace,
        "lifecycle": lifecycle,
        "errors": [],
    }


def run_system(
    mode: str = "demo",
    payload: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [
        item.format() for item in report.diagnostics
        if item.severity == "error"
    ]
    warnings = [
        item.format() for item in report.diagnostics
        if item.severity == "warning"
    ]
    result: dict[str, Any] = {
        "status": report.status,
        "mode": mode,
        "modules": list(report.modules),
        "order": list(report.order),
        "capabilities": list(report.capabilities),
        "system_capabilities": list(report.system_capabilities),
        "edges": [tuple(edge) for edge in report.edges],
        "dependencies": {
            key: list(value) for key, value in report.dependencies.items()
        },
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors,
        "warnings": warnings,
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result["status"] = "error"
        result["reason"] = "invalid payload"
        result["errors"] = errors + ["INVALID_PAYLOAD: payload must be an object"]
        return result
    try:
        outcome = simulate_lifecycle(payload)
    except SystemError as exc:
        result["status"] = "error"
        result["reason"] = "invalid demo request"
        result["errors"] = errors + [f"INVALID_REQUEST: {exc}"]
        return result
    result["status"] = outcome["status"]
    result["trace"] = outcome["trace"]
    result["result"] = outcome["lifecycle"]
    result["payload"] = payload
    if outcome.get("reason"):
        result["reason"] = outcome["reason"]
    if outcome.get("errors"):
        result["errors"] = errors + list(outcome["errors"])
    return result
```

## Tests

### Input

```yaml
mode: demo
```

### Expected

```yaml
status: ok
order: [metadata, configuration, module, workflow]
```

```python
DEFAULT_TRACE = [
    "metadata.parse",
    "metadata.validate",
    "metadata.describe",
    "configuration.load",
    "configuration.merge",
    "configuration.validate",
    "module.validate",
    "module.process",
    "workflow.evaluate",
    "workflow.run",
]


def test_default_composition_is_valid_and_ordered():
    report = validate_composition()
    assert report.ok is True
    assert report.modules == tuple(MODULES)
    assert report.modules == ("metadata", "configuration", "module", "workflow")
    assert report.order == tuple(MODULES)
    assert report.edges == tuple(EDGES)
    assert report.system_capabilities == SYSTEM_CAPABILITIES
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities)
    assert report.dependencies["metadata"] == ()
    assert report.dependencies["configuration"] == ("metadata",)
    assert report.dependencies["module"] == ("configuration",)
    assert report.dependencies["workflow"] == ("module",)
    assert report.diagnostics == ()
    assert CAPABILITIES == sorted(
        set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)
    )


def test_modules_edges_and_capabilities_constants():
    assert MODULES == ["metadata", "configuration", "module", "workflow"]
    assert EDGES == [
        ("metadata", "configuration"),
        ("configuration", "module"),
        ("module", "workflow"),
    ]
    assert "orchestrate" in CAPABILITIES
    assert "compose" in SYSTEM_CAPABILITIES
    assert "parse" in CAPABILITIES
    assert len(set(SYSTEM_CAPABILITIES)) == len(SYSTEM_CAPABILITIES)


def test_registry_duplicate_ids_and_local_capabilities():
    duplicate = MODULE_SPECS + (MODULE_SPECS[0],)
    codes = {item.code for item in validate_registry(duplicate)}
    assert "DUPLICATE_MODULE_ID" in codes
    bad_local = ModuleSpec(
        id="custom", name="Custom", module_type="module",
        capabilities=("parse", "parse"),
        inputs=("document",), outputs=("parsed",), contract="Custom contract",
    )
    codes = {item.code for item in validate_registry((bad_local,))}
    assert "DUPLICATE_CAPABILITY" in codes
    bad_fields = ModuleSpec(
        id="Bad--Id", name="", module_type="unknown",
        capabilities=("Bad Cap!",), inputs=(), outputs=(), contract="",
    )
    codes = {item.code for item in validate_registry((bad_fields,))}
    assert {
        "INVALID_MODULE_ID", "EMPTY_MODULE_NAME", "INVALID_MODULE_TYPE",
        "EMPTY_CONTRACT", "EMPTY_INPUTS", "EMPTY_OUTPUTS", "INVALID_CAPABILITY",
    } <= codes


def test_registry_capability_ownership_and_conflicts():
    ownership = capability_ownership()
    assert ownership["parse"] == ("metadata",)
    assert ownership["validate"] == ("configuration", "metadata", "module")
    assert ownership["run"] == ("workflow",)
    assert ownership["process"] == ("module",)
    default_codes = {item.code for item in validate_registry()}
    assert "CAPABILITY_OWNERSHIP_CONFLICT" not in default_codes
    strict = validate_registry(exclusive_capabilities=True)
    conflicts = [item for item in strict if item.code == "CAPABILITY_OWNERSHIP_CONFLICT"]
    assert len(conflicts) == 1
    assert "validate" in conflicts[0].message
    dup_system = validate_registry(system_capabilities=("compose", "compose"))
    codes = {item.code for item in dup_system}
    assert "DUPLICATE_SYSTEM_CAPABILITY" in codes
    bad_system = validate_registry(system_capabilities=("Bad Cap",))
    assert "INVALID_CAPABILITY" in {item.code for item in bad_system}


def test_registry_dependencies_errors():
    unknown = ModuleSpec(
        id="a", name="A", module_type="module", capabilities=("a_cap",),
        inputs=("i",), outputs=("o",), contract="A", requires=("missing",),
    )
    codes = {item.code for item in validate_registry((unknown,))}
    assert "UNKNOWN_DEPENDENCY" in codes
    self_dep = ModuleSpec(
        id="self", name="Self", module_type="module", capabilities=("self_cap",),
        inputs=("i",), outputs=("o",), contract="Self", requires=("self",),
    )
    codes = {item.code for item in validate_registry((self_dep,))}
    assert "SELF_DEPENDENCY" in codes
    repeated = ModuleSpec(
        id="a", name="A", module_type="module", capabilities=("a_cap",),
        inputs=("i",), outputs=("o",), contract="A",
        requires=("missing", "missing"),
    )
    codes = {item.code for item in validate_registry((repeated,))}
    assert "DUPLICATE_DEPENDENCY" in codes


def test_edge_validation_dangling_self_duplicate_malformed():
    known = ("metadata", "configuration", "module", "workflow")
    diagnostics = validate_edges(
        (
            ("metadata", "configuration"),
            ("metadata", "configuration"),
            ("metadata", "metadata"),
            ("missing", "module"),
            ("module", "missing"),
            ("only-one",),
        ),
        known,
    )
    codes = {item.code for item in diagnostics}
    assert {
        "DUPLICATE_EDGE", "SELF_EDGE", "DANGLING_EDGE_SOURCE",
        "DANGLING_EDGE_TARGET", "INVALID_EDGE",
    } <= codes


def test_topological_order_default_and_stable_tie_break():
    order, diagnostics = topological_order()
    assert order == ("metadata", "configuration", "module", "workflow")
    assert diagnostics == []
    zeta = ModuleSpec("zeta", "Zeta", "module", ("z_cap",), ("i",), ("o",), "Z")
    alpha = ModuleSpec("alpha", "Alpha", "module", ("a_cap",), ("i",), ("o",), "A")
    mid = ModuleSpec("mid", "Mid", "module", ("m_cap",), ("i",), ("o",), "M")
    stable, stable_diags = topological_order((zeta, alpha, mid), ())
    assert stable == ("zeta", "alpha", "mid")
    assert stable_diags == []
    assert topological_order((zeta, alpha, mid), ()) == topological_order((zeta, alpha, mid), ())


def test_cycle_diagnostics_from_dependencies_and_edges():
    a = ModuleSpec("a", "A", "module", ("a_cap",), ("i",), ("o",), "A", requires=("b",))
    b = ModuleSpec("b", "B", "module", ("b_cap",), ("i",), ("o",), "B", requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    codes = {item.code for item in diagnostics}
    assert "MODULE_CYCLE" in codes
    assert "UNORDERED_MODULE" in codes
    report = validate_composition((a, b), ())
    assert report.ok is False
    assert "MODULE_CYCLE" in {item.code for item in report.diagnostics}
    tail_a = ModuleSpec("a", "A", "module", ("a_cap",), ("i",), ("o",), "A")
    tail_b = ModuleSpec("b", "B", "module", ("b_cap",), ("i",), ("o",), "B", requires=("c",))
    tail_c = ModuleSpec("c", "C", "module", ("c_cap",), ("i",), ("o",), "C", requires=("b",))
    order, diagnostics = topological_order((tail_a, tail_b, tail_c))
    assert order == ("a",)
    assert any("b -> c -> b" in item.message or "c -> b -> c" in item.message for item in diagnostics)
    x = ModuleSpec("x", "X", "module", ("x_cap",), ("i",), ("o",), "X")
    y = ModuleSpec("y", "Y", "module", ("y_cap",), ("i",), ("o",), "Y")
    edge_order, edge_diags = topological_order((x, y), (("x", "y"), ("y", "x")))
    assert edge_order == ()
    assert "MODULE_CYCLE" in {item.code for item in edge_diags}
    bad_report = validate_composition((x, y), (("x", "missing"),))
    bad_codes = {item.code for item in bad_report.diagnostics}
    assert "DANGLING_EDGE_TARGET" in bad_codes
    assert bad_report.ok is False


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["mode"] == "validate"
    assert validated["modules"] == list(MODULES)
    assert validated["order"] == list(MODULES)
    assert validated["inventory"]["count"] == 4
    assert validated["inventory"]["order"] == list(MODULES)
    inv = run_system("inventory")
    assert inv["status"] == "ok"
    assert inv["mode"] == "inventory"
    report = inv["inventory"]
    assert [item["id"] for item in report["modules"]] == list(MODULES)
    assert report["capabilities"]["validate"] == ["configuration", "metadata", "module"]
    assert report["shared_capabilities"] == {
        "validate": ["configuration", "metadata", "module"]
    }
    assert report["dependencies"]["workflow"] == ["module"]
    assert report["types"] == {"module": 3, "workflow": 1}
    assert report["edge_count"] == 3
    assert report["capability_count"] == len(report["capabilities"])
    assert report["modules"][0]["edges_out"] == ["configuration"]
    assert report["modules"][3]["edges_in"] == ["module"]


def test_reference_metadata_parser_and_validation():
    parsed = ref_parse_metadata(DEFAULT_METADATA_DOCUMENT)
    assert parsed["id"] == "core-demo"
    assert parsed["runtime"] == {"language": "python", "version": ">=3.12"}
    assert parsed["tags"] == ["core", "demo"]
    assert parsed["capabilities"] == ["parse", "validate", "describe"]
    assert parsed["permissions"] == {"filesystem": ["read"]}
    assert parsed["description"] == (
        "End-to-end demo module for the core anatomy composition lifecycle.\n"
    )
    valid = ref_validate_metadata(parsed)
    assert valid["valid"] is True
    assert valid["missing"] == []
    assert valid["issues"] == []
    summary = ref_describe_metadata(parsed)
    assert summary == (
        "Core Demo Module v2.0.0 "
        "(id=core-demo, runtime=python >=3.12, capabilities=3)"
    )


def test_reference_metadata_errors():
    bad_doc = (
        "---\n"
        "name: Missing Identity\n"
        "version: \"2.0\"\n"
        "author: MAM Team\n"
        "runtime: cobol\n"
        "tags: [core, core]\n"
        "capabilities: [Parse!]\n"
        "permissions:\n"
        "  filesystem: [delete]\n"
        "---\n"
    )
    parsed = ref_parse_metadata(bad_doc)
    result = ref_validate_metadata(parsed)
    assert result["valid"] is False
    assert result["missing"] == ["id"]
    codes = set(result["error_codes"])
    assert {
        "MISSING_FIELD", "INVALID_VERSION", "INVALID_RUNTIME",
        "DUPLICATE_TAG", "INVALID_CAPABILITY", "INVALID_PERMISSION_ACTION",
    } <= codes
    non_mapping = ref_validate_metadata(["not", "a", "mapping"])
    assert non_mapping["valid"] is False
    assert "INVALID_METADATA_TYPE" in non_mapping["error_codes"]


def test_reference_metadata_parse_failures():
    cases = (
        ("no frontmatter", "must begin with ---"),
        ("---\nid: a\n", "not closed"),
        ("---\nid: a\nid: b\n---\n", "duplicate key"),
        ("---\n\tid: a\n---\n", "tabs"),
        ("---\nid: \"broken\n---\n", "unterminated"),
        ("---\ntags: [a, b\n---\n", "unterminated flow list"),
        ("---\n- item\n---\n", "root must be a mapping"),
    )
    for document, fragment in cases:
        try:
            ref_parse_metadata(document)
        except SystemError as exc:
            assert fragment in str(exc), (fragment, str(exc))
        else:
            raise AssertionError(f"expected SystemError for {fragment}")


def test_reference_configuration_handlers():
    base = {"name": "app", "timeout": 30, "nested": {"x": 1}}
    loaded = ref_config_load(base)
    assert loaded == base
    assert loaded is not base
    loaded["timeout"] = 99
    assert base["timeout"] == 30
    merged = ref_config_merge(base, {"timeout": 60})
    assert merged["timeout"] == 60
    assert merged["name"] == "app"
    assert base["timeout"] == 30
    assert ref_config_validate({"name": "app"}) == ["timeout"]
    assert ref_config_validate({"name": "app", "timeout": 30}) == []
    try:
        ref_config_load("not-a-mapping")
    except SystemError:
        pass
    else:
        raise AssertionError("invalid configuration base must raise")


def test_reference_module_and_workflow_handlers():
    assert ref_module_validate("x") == ["non_empty"]
    assert ref_module_validate("") == []
    assert ref_module_process("  hello  ") == "hello"
    assert ref_module_process("hello", flag=True) == "HELLO"
    assert ref_workflow_evaluate(1, 5) == "low"
    assert ref_workflow_evaluate(5, 5) == "high"
    result = ref_workflow_run([1, 9], 5)
    assert result["steps"] == [
        {"value": 1, "branch": "low"},
        {"value": 9, "branch": "high"},
    ]
    assert result["final"] == result["steps"]
    try:
        ref_workflow_evaluate("bad")
    except SystemError:
        pass
    else:
        raise AssertionError("non-numeric workflow value must raise")


def test_demo_pipeline_default():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["mode"] == "demo"
    assert result["errors"] == []
    assert result["warnings"] == []
    assert result["modules"] == MODULES
    assert result["order"] == MODULES
    assert result["edges"] == EDGES
    assert result["capabilities"] == CAPABILITIES
    assert result["payload"] is None
    assert [step["step"] for step in result["trace"]] == DEFAULT_TRACE
    assert all(step["status"] == "ok" for step in result["trace"])
    outcome = result["result"]
    assert outcome["metadata"]["parsed"]["id"] == "core-demo"
    assert outcome["metadata"]["validation"]["valid"] is True
    assert outcome["metadata"]["summary"].startswith("Core Demo Module v2.0.0")
    assert outcome["configuration"]["config"] == {
        "name": "core-demo",
        "timeout": 60,
        "retries": 2,
    }
    assert outcome["configuration"]["issues"] == []
    assert outcome["module"]["checks"] == ["non_empty"]
    assert outcome["module"]["result"] == "core anatomy"
    assert outcome["workflow"]["branches"] == ["low", "high"]
    assert outcome["workflow"]["final"] == [
        {"value": 1, "branch": "low"},
        {"value": 9, "branch": "high"},
    ]


def test_demo_pipeline_custom_payload():
    custom_document = (
        "---\n"
        "id: custom-module\n"
        "name: Custom Module\n"
        "version: 1.2.3\n"
        "author: MAM Team\n"
        "runtime: python\n"
        "description: >\n"
        "  Custom demo metadata\n"
        "  for payload testing.\n"
        "---\n"
    )
    payload = {
        "metadata": {"document": custom_document},
        "configuration": {
            "base": {"name": "custom", "timeout": 10, "retries": 1},
            "overrides": {"name": "overridden"},
        },
        "module": {"data": "  hello world  ", "flag": True},
        "workflow": {"values": [10, 2, 5], "threshold": 5},
    }
    result = run_system("demo", payload)
    assert result["status"] == "ok"
    assert result["payload"] == payload
    outcome = result["result"]
    assert outcome["metadata"]["parsed"]["id"] == "custom-module"
    assert outcome["metadata"]["summary"] == (
        "Custom Module v1.2.3 (id=custom-module, runtime=python, capabilities=0)"
    )
    assert outcome["configuration"]["config"] == {
        "name": "overridden",
        "timeout": 10,
        "retries": 1,
    }
    assert outcome["module"]["result"] == "HELLO WORLD"
    assert outcome["workflow"]["branches"] == ["high", "low", "high"]
    assert outcome["workflow"]["final"][0] == {"value": 10, "branch": "high"}


def test_demo_pipeline_metadata_failures():
    invalid_doc = "---\nname: No Id\nversion: 2.0.0\nauthor: A\nruntime: python\n---\n"
    result = run_system("demo", {"metadata": {"document": invalid_doc}})
    assert result["status"] == "error"
    assert result["reason"] == "metadata validation failed"
    assert "METADATA_INVALID" in result["errors"][0]
    assert [step["step"] for step in result["trace"]] == [
        "metadata.parse", "metadata.validate", "metadata.describe",
    ]
    broken_doc = "---\nid: \"broken\n---\n"
    broken = run_system("demo", {"metadata": {"document": broken_doc}})
    assert broken["status"] == "error"
    assert broken["reason"] == "metadata parse failed"
    assert "METADATA_PARSE_ERROR" in broken["errors"][0]
    assert [step["step"] for step in broken["trace"]] == ["metadata.parse"]


def test_demo_pipeline_configuration_and_module_failures():
    missing_timeout = run_system("demo", {
        "configuration": {"base": {"name": "app"}, "overrides": {}},
    })
    assert missing_timeout["status"] == "error"
    assert missing_timeout["reason"] == "configuration validation failed"
    assert "timeout" in missing_timeout["errors"][0]
    assert missing_timeout["result"]["configuration"]["issues"] == ["timeout"]
    assert [step["step"] for step in missing_timeout["trace"]][-3:] == [
        "configuration.load", "configuration.merge", "configuration.validate",
    ]
    empty_data = run_system("demo", {"module": {"data": ""}})
    assert empty_data["status"] == "error"
    assert empty_data["reason"] == "module validation failed"
    assert "MODULE_INVALID" in empty_data["errors"][0]
    assert empty_data["result"]["module"]["checks"] == []
    assert [step["step"] for step in empty_data["trace"]][-1:] == [
        "module.validate",
    ]


def test_demo_pipeline_payload_errors():
    not_object = run_system("demo", "not-an-object")
    assert not_object["status"] == "error"
    assert "INVALID_PAYLOAD" in not_object["errors"][0]
    unknown_key = run_system("demo", {"nope": 1})
    assert unknown_key["status"] == "error"
    assert "unknown payload keys" in unknown_key["errors"][0]
    unknown_section = run_system("demo", {"workflow": {"bad": 1}})
    assert unknown_section["status"] == "error"
    assert "unknown workflow keys" in unknown_section["errors"][0]
    bad_values = run_system("demo", {"workflow": {"values": ["x"]}})
    assert bad_values["status"] == "error"
    assert "workflow.values[0]" in bad_values["errors"][0]
    bad_flag = run_system("demo", {"module": {"flag": "yes"}})
    assert bad_flag["status"] == "error"
    assert "module.flag" in bad_flag["errors"][0]
    bad_threshold = run_system("demo", {"workflow": {"threshold": True}})
    assert bad_threshold["status"] == "error"
    assert "workflow.threshold" in bad_threshold["errors"][0]


def test_unknown_mode_and_determinism():
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo") == run_system("demo")
    assert run_system("validate") == run_system("validate")
    assert run_system("inventory") == run_system("inventory")
    assert run_system("validate", "ignored")["status"] == "ok"
```

## Examples

### Validate the Composition and Print Inventory

```python
validated = run_system("validate")
print(validated["status"], validated["order"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["capabilities"]["validate"])
```

### Run the Default Demo Lifecycle

```python
result = run_system("demo")
for step in result["trace"]:
    print(step["step"], step["status"])
print(result["result"]["configuration"]["config"])
print(result["result"]["workflow"]["final"])
```

### Run a Custom Demo Payload

```python
custom = run_system("demo", {
    "module": {"data": "  core pipeline  ", "flag": True},
    "workflow": {"values": [2, 8, 5], "threshold": 5},
})
print(custom["status"], custom["result"]["module"]["result"])
print(custom["result"]["workflow"]["branches"])
```

### Inspect Structured Composition Failures

```python
broken_report = validate_composition(
    MODULE_SPECS + (MODULE_SPECS[0],),
    EDGES + [("metadata", "metadata")],
)
for diagnostic in broken_report.diagnostics:
    print(diagnostic.format())
```

## Conformance

- [ ] Frontmatter preserves id `system`, name `Core System`, version `2.0.0`,
  type `system`, author, license, runtime, tags, all four module dependencies,
  capabilities `compose`, `inventory`, `orchestrate`, `validate`, and filesystem
  read permission.
- [ ] Registry declares metadata, configuration, module, and workflow with ids,
  names, types, capabilities, inputs, outputs, contracts, and requires edges.
- [ ] Duplicate module ids, local duplicate capabilities, duplicate system
  capabilities, optional exclusive capability ownership conflicts, unknown
  dependencies, self dependencies, duplicate dependencies, dangling edge
  sources/targets, self edges, duplicate edges, malformed edges, cycles, and
  unordered modules are diagnosed with stable codes.
- [ ] Topological order is deterministic and resolves to `metadata`,
  `configuration`, `module`, `workflow` for the default registry.
- [ ] `inventory()` reports modules, capability ownership, shared capabilities,
  dependencies, edges, type counts, and order.
- [ ] `run_system` supports `validate`, `inventory`, and `demo` modes and raises
  on unknown modes.
- [ ] Demo lifecycle executes metadata parse/validate/describe, configuration
  load/merge/validate, module validate/process, and workflow evaluate/run using
  embedded deterministic reference handlers.
- [ ] Demo pipeline failures return structured errors and halt at the failing
  stage; all outputs are deterministic and offline.
- [ ] All Python tests pass when code fences execute in document order.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Empty or invalid module id | `EMPTY_MODULE_ID`, `INVALID_MODULE_ID` | Use lowercase hyphenated ids without consecutive hyphens |
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module spec |
| Invalid module metadata | `EMPTY_MODULE_NAME`, `INVALID_MODULE_TYPE`, `EMPTY_CONTRACT`, `EMPTY_INPUTS`, `EMPTY_OUTPUTS` | Declare complete registry fields for every module |
| Capability repeated in one module | `DUPLICATE_CAPABILITY` | Remove the repeated local capability |
| Invalid or duplicate system capability | `INVALID_CAPABILITY`, `DUPLICATE_SYSTEM_CAPABILITY` | Use unique lowercase capability names |
| Exclusive ownership conflicts | `CAPABILITY_OWNERSHIP_CONFLICT` | Rename shared capabilities or disable exclusive mode |
| Unknown, self, or duplicate dependency | `UNKNOWN_DEPENDENCY`, `SELF_DEPENDENCY`, `DUPLICATE_DEPENDENCY` | Reference existing distinct module ids once |
| Malformed or dangling edge | `INVALID_EDGE`, `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET` | Provide `(source, target)` pairs using declared module ids |
| Self or duplicate edge | `SELF_EDGE`, `DUPLICATE_EDGE` | Remove self loops and repeated edges |
| Dependency or edge cycle | `MODULE_CYCLE`, `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Unknown mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid payload shape or keys | `INVALID_PAYLOAD`, `INVALID_REQUEST` | Pass an object using only documented section keys |
| Metadata parse or validation failure | `METADATA_PARSE_ERROR`, `METADATA_INVALID` | Provide valid frontmatter with required identity fields |
| Configuration validation failure | `CONFIGURATION_INVALID` | Ensure merged configuration includes `name` and `timeout` |
| Module validation or processing failure | `MODULE_INVALID`, `MODULE_ERROR` | Provide non-empty string data and a boolean flag |
| Workflow failure | `WORKFLOW_ERROR` | Provide numeric values and threshold |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Run system mode | `run_system(mode="demo", payload=None)` |
| Validate default composition | `validate_composition()` |
| Validate custom registry | `validate_registry(modules, system_capabilities=..., exclusive_capabilities=False)` |
| Validate edges | `validate_edges(edges, known)` |
| Topological order | `topological_order(modules=MODULE_SPECS, edges=EDGES)` |
| Capability ownership map | `capability_ownership(modules=MODULE_SPECS)` |
| Inventory report | `inventory(modules=MODULE_SPECS, edges=EDGES)` |
| Run demo lifecycle directly | `simulate_lifecycle(payload=None)` |
| Reference parsers | `ref_parse_metadata`, `ref_validate_metadata`, `ref_describe_metadata` |
| Reference configuration | `ref_config_load`, `ref_config_merge`, `ref_config_validate` |
| Reference module and workflow | `ref_module_validate`, `ref_module_process`, `ref_workflow_evaluate`, `ref_workflow_run` |
| Constants | `MODULES`, `MODULE_SPECS`, `EDGES`, `CAPABILITIES`, `SYSTEM_CAPABILITIES`, `MODULE_CAPABILITIES` |
| Diagnostic types | `Diagnostic`, `CompositionReport`, `ModuleSpec`, `SystemError` |

## Related Modules

- [Metadata](./modules/metadata.mam) parses, validates, and describes MAM
  frontmatter used at the start of the demo lifecycle.
- [Configuration](./modules/configuration.mam) loads defaults, merges overrides,
  and validates required runtime settings.
- [Module](./modules/module.mam) validates completeness and processes input
  values into deterministic results.
- [Workflow](./modules/workflow.mam) evaluates branch thresholds and runs
  ordered steps returning per-step and final outputs.
- [Core Anatomy README](./README.md) documents project layout and commands.
- [Component System](../component/system.mam) applies the same composition root
  pattern with registry validation, inventory, deterministic demo pipeline, and
  structured diagnostics.

## References

- [MAM Specification v2.0.0](../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../plan-doc/full-mam.md)
- [MAM Spec System Composition](../../../spec/SPEC.mam)
- [Core Anatomy README](./README.md)
- [Examples Index](../README.md)
