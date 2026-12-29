---
# MAM Metadata
id: examples-policy
name: Policy System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five policy modules - RBAC access, content safety, rate and quota,
  data retention, and data access - into one validated policy lifecycle with
  registry contracts, graph diagnostics, deterministic inventory, and an
  explainable offline demo pipeline using injected clocks.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - policy

dependencies:
  - name: example-policy
    version: ">=2.0.0"
  - name: example-retention-policy
    version: ">=2.0.0"
  - name: example-rate-policy
    version: ">=2.0.0"
  - name: example-content-policy
    version: ">=2.0.0"
  - name: example-access-policy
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

# Policy System

## Purpose

The Policy System is the composition root for the `policy` example folder. It wires five
independent policy modules into one deterministic evaluation lifecycle: role based access admits
the subject, content safety inspects the payload, rate and quota checks planned consumption,
data retention classifies and assesses the record, and data access renders the final
record-level verdict and field redaction.

The system validates the declared registry before doing work: module ids, unique capability
ownership, contracts, enforcement points, guarantees, inputs and outputs, requirement references,
and the acyclic lifecycle graph. It then exposes structured `validate`, `inventory`, and `demo`
modes through `run_system(...)`, records an ordered trace and reasons for every step, and uses
only an injected clock so results are reproducible offline.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options for clock, actor, records, content text, quota, and redaction |
| clock | number | No | Injected evaluation timestamp; defaults to `1700000000.0` |
| actor | object | No | Actor envelope with `id` and `role` for data access evaluation |
| record | object | No | Record envelope with `id` and `classification` for data access |
| action | string | No | Data access action: `read`, `write`, `delete`, or `export` |
| region | string | No | Optional two-letter ASCII region code |
| subject | string | No | RBAC subject bound to the analyst role in the demo |
| resource | string | No | RBAC resource checked for the access decision |
| access_action | string | No | RBAC action checked against the resource |
| content_text | string | No | Text scanned, classified, decided, and sanitized |
| content_config | object | No | Optional `redact_at` and `deny_at` safety thresholds |
| tenant | string | No | Tenant evaluated against the quota plans |
| metric | string | No | Quota metric name such as `requests` or `tokens` |
| quota_amount | number | No | Planned consumption added to quota usage |
| quota_usage | number | No | Already-observed usage for the tenant |
| override | object | No | Scoped quota override applied before evaluation; `null` skips it |
| retention_records | list | No | Record envelopes classified and audited for retention |
| redact_actor | object | No | Actor envelope used for field-level redaction |
| redact_record | object | No | Record with per-field classification labels for redaction |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok`, `denied`, or `error` |
| mode | string | Requested execution mode |
| modules | list | Declared policy module ids in registry order |
| order | list | Deterministic dependency-respecting lifecycle order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared prerequisites per module |
| diagnostics | list | Structured validation and execution diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Module contracts, enforcement points, and capability ownership |
| result | object | Full lifecycle stages, stage reasons, and trace for demo mode |
| trace | list | Ordered capability trace with module, outcome, and reasons |
| verdict | string | `allow` or `deny` for the composed demo lifecycle |

## Modules

| Module ID | Name | Contract | Capabilities |
|-----------|------|----------|--------------|
| `example-access-policy` | Role Based Access Policy | Role hierarchy, scoped bindings, deny-overrides-allow | `bind_role`, `authorize_action`, `effective_permissions`, `access_report` |
| `example-content-policy` | Content Safety Policy | Pattern scanning, risk levels, safety decisions, sanitization | `scan_text`, `classify_risk`, `safety_decision`, `sanitize_text` |
| `example-rate-policy` | Rate and Quota Policy | Fixed-window soft and hard limits with scoped overrides | `check_quota`, `quota_status`, `apply_override`, `policy_report` |
| `example-retention-policy` | Data Retention Policy | Catalogue retention, deadlines, holds, disposal review | `classify_record`, `retention_deadline`, `assess_disposal`, `audit_retention` |
| `example-policy` | Data Access Policy | Ordered clearance and classification access rules | `evaluate`, `explain`, `redact` |

## Capabilities

### compose

Assemble the five module descriptors with contracts, enforcement points, guarantees, inputs,
outputs, requirements, and directed lifecycle edges, then verify the registry and graph.

### inventory

Report module count, deterministic order, contracts, enforcement points, guarantees, inputs,
outputs, requirements, and unique capability ownership as a structured inventory.

### orchestrate

Run a deterministic end-to-end policy lifecycle across every module capability with an injected
clock, explainable reasons, structured stages, and an ordered trace.

### validate

Check the registry and lifecycle graph for duplicate ids, duplicate local capabilities,
capability ownership conflicts, empty metadata fields, unknown or self requirements, dangling,
self, or duplicate edges, and cycles without executing policy handlers.

## Rules

- Every module id must be unique, stable, and non-empty.
- Every capability must be owned by exactly one module across the registry.
- Every module must declare a name, contract, enforcement point, guarantees, inputs, outputs,
  and capabilities.
- Requirements and edges must reference declared module ids, never unknown ids.
- The lifecycle graph must be acyclic and ordered deterministically as
  `access-policy -> content-policy -> rate-policy -> retention-policy -> policy`.
- Referenced modules run before the modules that require them.
- Duplicate ids, duplicate local capabilities, duplicate edges, and capability conflicts are
  diagnosed as errors and block execution.
- Every demo decision must carry a non-empty reason and be fully reproducible from the payload.
- All modes are deterministic, offline, and free of network, filesystem writes, and real secrets.

## Workflow

```mermaid
flowchart LR
    Request[Request] --> Access[Role Based Access Policy]
    Access -->|allow| Content[Content Safety Policy]
    Content -->|allow or redact| Rate[Rate and Quota Policy]
    Rate -->|allow| Retention[Data Retention Policy]
    Retention --> Policy[Data Access Policy]
    Policy --> Verdict[Verdict and Redaction]
    Access -->|deny| Denied[Denied]
    Content -->|deny| Denied
    Rate -->|deny| Denied
```

## Python

```python
from __future__ import annotations

import copy
import math
import re
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_CLOCK = 1_700_000_000.0
SECONDS_PER_DAY = 86_400.0
MASK = "[redacted]"


class SystemError(ValueError):
    """Raised when system input, scenario, or mode violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-policy"

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ModuleSpec:
    """Static contract and wiring metadata for one composed policy module."""

    id: str
    name: str
    contract: str
    enforcement_point: str
    guarantees: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        id="example-access-policy",
        name="Role Based Access Policy",
        contract=("Role hierarchy, scoped bindings, wildcard permissions, "
                  "and deny-overrides-allow authorization"),
        enforcement_point="Request admission before any payload processing",
        guarantees=(
            "Explicit deny rules override matching allow rules",
            "Scoped bindings restrict roles to matching resources only",
            "Unmatched requests are denied by the default-deny rule",
        ),
        capabilities=("bind_role", "authorize_action", "effective_permissions", "access_report"),
        inputs=("subject", "action", "resource", "roles", "bindings"),
        outputs=("decision", "matched_rule", "reasons", "report"),
        requires=(),
    ),
    ModuleSpec(
        id="example-content-policy",
        name="Content Safety Policy",
        contract=("Deterministic pattern scanning with risk classification, "
                  "allow/redact/deny safety decisions, and span sanitization"),
        enforcement_point="Payload inspection before storage or downstream forwarding",
        guarantees=(
            "Matched sensitive values are never returned in findings",
            "Risk thresholds map deterministically to allow, redact, or deny",
            "Sanitization replaces non-overlapping spans only",
        ),
        capabilities=("scan_text", "classify_risk", "safety_decision", "sanitize_text"),
        inputs=("text", "config", "replacement"),
        outputs=("findings", "risk", "decision", "sanitized_text"),
        requires=("example-access-policy",),
    ),
    ModuleSpec(
        id="example-rate-policy",
        name="Rate and Quota Policy",
        contract=("Stateless fixed-window quota evaluation with soft and hard limits "
                  "and scoped expiry-aware overrides"),
        enforcement_point="Pre-execution capacity check after request admission",
        guarantees=(
            "Hard limits deny and soft limits warn without hidden counters",
            "Active overrides are selected by specificity then override id",
            "Expired overrides never apply to an evaluation",
        ),
        capabilities=("check_quota", "quota_status", "apply_override", "policy_report"),
        inputs=("policy", "tenant", "metric", "amount", "usage", "clock", "override"),
        outputs=("allowed", "decision", "remaining_hard", "reset_at", "override_id"),
        requires=("example-content-policy",),
    ),
    ModuleSpec(
        id="example-retention-policy",
        name="Data Retention Policy",
        contract=("Catalogue-driven record classification with retention deadlines, "
                  "legal holds, and disposal assessment"),
        enforcement_point="Post-processing lifecycle gate before disposal or archival",
        guarantees=(
            "Legal holds block disposal regardless of the retention deadline",
            "Unknown categories route to manual review instead of deletion",
            "Every deadline and disposal decision derives from the injected clock",
        ),
        capabilities=("classify_record", "retention_deadline", "assess_disposal", "audit_retention"),
        inputs=("record", "clock", "records"),
        outputs=("category", "deadline", "decision", "eligible", "audit"),
        requires=("example-rate-policy",),
    ),
    ModuleSpec(
        id="example-policy",
        name="Data Access Policy",
        contract=("Ordered allow and deny rules over actor role clearance and record "
                  "classification with explainable verdicts and field redaction"),
        enforcement_point="Final record-level access decision before release or redaction",
        guarantees=(
            "The first matching rule decides and every evaluated rule is recorded",
            "Deletes are always denied and contractors may never export",
            "Clearance governs access and redaction masks fields above clearance",
        ),
        capabilities=("evaluate", "explain", "redact"),
        inputs=("actor", "record", "action", "region"),
        outputs=("allowed", "decision", "reason", "matched_rule", "masked"),
        requires=("example-retention-policy",),
    ),
)

MODULES = tuple(module.id for module in MODULE_SPECS)
EDGES = tuple((module.requires[0], module.id)
              for module in MODULE_SPECS if module.requires)
MODULE_CAPABILITIES = tuple(sorted({
    capability for module in MODULE_SPECS for capability in module.capabilities
}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated policy module composition."""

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
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, capabilities, ownership, metadata fields, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for module in modules:
        if not module.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_ID",
                                           "module id must be non-empty"))
            continue
        if module.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_MODULE_ID",
                                           f"module id {module.id!r} is duplicated", module.id))
        seen_ids.add(module.id)
        if not module.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_NAME",
                                           f"module {module.id!r} must have a name", module.id))
        if not module.contract.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT",
                                           f"module {module.id!r} must declare a contract", module.id))
        if not module.enforcement_point.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_ENFORCEMENT_POINT",
                                           f"module {module.id!r} must declare an enforcement point",
                                           module.id))
        if not module.guarantees or any(
                not isinstance(item, str) or not item.strip() for item in module.guarantees):
            diagnostics.append(Diagnostic("error", "MISSING_GUARANTEES",
                                           f"module {module.id!r} must declare guarantees", module.id))
        if not module.inputs or any(
                not isinstance(item, str) or not item.strip() for item in module.inputs):
            diagnostics.append(Diagnostic("error", "EMPTY_INPUTS",
                                           f"module {module.id!r} must declare inputs", module.id))
        if not module.outputs or any(
                not isinstance(item, str) or not item.strip() for item in module.outputs):
            diagnostics.append(Diagnostic("error", "EMPTY_OUTPUTS",
                                           f"module {module.id!r} must declare outputs", module.id))
        if not module.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"module {module.id!r} must declare capabilities", module.id))
        if len(set(module.capabilities)) != len(module.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                           f"module {module.id!r} repeats a capability", module.id))
        for capability in module.capabilities:
            owner = owners.get(capability)
            if owner is not None and owner != module.id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} is owned by both {owner!r} and {module.id!r}",
                    module.id,
                ))
            else:
                owners[capability] = module.id
    known = {module.id for module in modules}
    for module in modules:
        seen_requirements: set[str] = set()
        for requirement in module.requires:
            if not isinstance(requirement, str) or not requirement.strip():
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"module {module.id!r} has an empty requirement",
                                               module.id))
                continue
            if requirement == module.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"module {module.id!r} cannot require itself",
                                               module.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"module {module.id!r} requires unknown {requirement!r}",
                                               module.id))
            if requirement in seen_requirements:
                diagnostics.append(Diagnostic("error", "DUPLICATE_REQUIREMENT",
                                               f"module {module.id!r} repeats requirement {requirement!r}",
                                               module.id))
            seen_requirements.add(requirement)
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]],
                   known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                           f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                           f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                           f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE",
                                           f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ModuleSpec]) -> dict[str, set[str]]:
    known = {module.id for module in modules}
    adjacency: dict[str, set[str]] = {module.id: set() for module in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement in known and requirement != module.id:
                adjacency.setdefault(requirement, set()).add(module.id)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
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


def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft()
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE",
                                       f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE",
                                           f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete policy module composition."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [module.id for module in modules]))
    order, order_diagnostics = topological_order(modules)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for module in modules for capability in module.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    dependencies = {module.id: tuple(module.requires) for module in modules}
    return CompositionReport(
        status=status,
        modules=tuple(module.id for module in modules),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> dict[str, Any]:
    """Return a structured inventory of module metadata and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(modules)
    return {
        "count": len(modules),
        "order": list(order),
        "modules": [
            {
                "id": module.id,
                "name": module.name,
                "contract": module.contract,
                "enforcement_point": module.enforcement_point,
                "guarantees": list(module.guarantees),
                "capabilities": list(module.capabilities),
                "inputs": list(module.inputs),
                "outputs": list(module.outputs),
                "requires": list(module.requires),
                "version": module.version,
            }
            for module in modules
        ],
        "capabilities": dict(sorted(ownership.items())),
        "system_capabilities": list(SYSTEM_CAPABILITIES),
    }


def _validate_text(value: Any, label: str, max_length: int = 128) -> str:
    """Validate a non-empty, bounded text identifier without NUL bytes."""
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if value.strip() == "":
        raise ValueError(f"{label} must be non-empty")
    if "\x00" in value:
        raise ValueError(f"{label} must not contain NUL characters")
    if len(value) > max_length:
        raise ValueError(f"{label} must be at most {max_length} characters")
    return value


def _finite_number(value: Any, label: str) -> float:
    """Validate a finite non-negative number."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{label} must be finite")
    if number < 0.0:
        raise ValueError(f"{label} must be non-negative")
    return number


def _read_clock(clock: Any) -> float:
    """Read one finite numeric value from an injected zero-argument clock."""
    if not callable(clock):
        raise TypeError("clock must be callable")
    value = clock()
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError("clock must return a number")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError("clock must return a finite number")
    return number


def _wildcard_match(pattern: str, value: str) -> bool:
    """Match a glob pattern supporting '*' and '?' against a full value."""
    parts = [
        ".*" if char == "*" else "." if char == "?" else re.escape(char)
        for char in pattern
    ]
    return re.fullmatch("".join(parts), value) is not None


class AccessPolicy:
    """Reference RBAC engine matching the access-policy module contract."""

    def __init__(self, roles: Mapping[str, Mapping[str, Any]],
                 bindings: Sequence[Mapping[str, Any] | tuple[str, str, str]] | None = None) -> None:
        if not isinstance(roles, Mapping) or not roles:
            raise ValueError("roles must be a non-empty mapping")
        self._roles: dict[str, dict[str, Any]] = {}
        for raw_name, raw in roles.items():
            name = _validate_text(raw_name, "role name")
            if not isinstance(raw, Mapping):
                raise TypeError(f"role {name!r} must be a mapping")
            unknown = set(raw) - {"parents", "allow", "deny", "description"}
            if unknown:
                raise ValueError(f"role {name!r} has unknown fields: {sorted(unknown)}")
            parents: list[str] = []
            for index, parent in enumerate(raw.get("parents", ())):
                parent_name = _validate_text(parent, f"role {name!r} parent[{index}]")
                if parent_name in parents:
                    raise ValueError(f"role {name!r} has duplicate parent {parent_name!r}")
                parents.append(parent_name)
            if not isinstance(raw.get("description", ""), str):
                raise TypeError(f"role {name!r} description must be a string")
            self._roles[name] = {
                "parents": tuple(parents),
                "allow": self._normalize_rules(raw.get("allow", ()), f"role {name!r} allow"),
                "deny": self._normalize_rules(raw.get("deny", ()), f"role {name!r} deny"),
            }
        for name, role in self._roles.items():
            for parent in role["parents"]:
                if parent not in self._roles:
                    raise ValueError(f"role {name!r} references unknown parent {parent!r}")
        self._validate_hierarchy()
        self._bindings: list[dict[str, str]] = []
        for index, raw in enumerate(bindings or ()):
            self._bindings.append(self._parse_binding(raw, index))

    @staticmethod
    def _normalize_rules(entries: Any, label: str) -> tuple[tuple[str, str], ...]:
        if isinstance(entries, (str, bytes)) or not isinstance(entries, Sequence):
            raise TypeError(f"{label} must be a sequence")
        normalized: list[tuple[str, str]] = []
        for index, entry in enumerate(entries):
            if isinstance(entry, str):
                resource, separator, action = entry.rpartition(":")
                if not separator or not resource or not action:
                    raise ValueError(f"{label}[{index}] must use resource_pattern:action_pattern")
            elif isinstance(entry, Mapping):
                if set(entry) - {"resource", "action"}:
                    raise ValueError(f"{label}[{index}] has unknown fields")
                resource, action = entry.get("resource"), entry.get("action")
                if not isinstance(resource, str) or not isinstance(action, str):
                    raise TypeError(f"{label}[{index}] resource and action must be strings")
            else:
                raise TypeError(f"{label}[{index}] must be a string or mapping")
            normalized.append((
                _validate_text(resource, f"{label}[{index}].resource"),
                _validate_text(action, f"{label}[{index}].action"),
            ))
        return tuple(normalized)

    def _parse_binding(self, raw: Any, index: int) -> dict[str, str]:
        if isinstance(raw, Mapping):
            if set(raw) - {"subject", "role", "scope"}:
                raise ValueError(f"bindings[{index}] has unknown fields")
            subject, role, scope = raw.get("subject"), raw.get("role"), raw.get("scope", "*")
        elif isinstance(raw, (tuple, list)) and len(raw) in (2, 3):
            subject, role = raw[0], raw[1]
            scope = raw[2] if len(raw) == 3 else "*"
        else:
            raise TypeError(f"bindings[{index}] must be a mapping or 2-3 tuple")
        subject = _validate_text(subject, f"bindings[{index}].subject")
        role = _validate_text(role, f"bindings[{index}].role")
        if role not in self._roles:
            raise ValueError(f"bindings[{index}] references unknown role {role!r}")
        scope = _validate_text(scope, f"bindings[{index}].scope")
        return {"subject": subject, "role": role, "scope": scope}

    def _validate_hierarchy(self) -> None:
        state: dict[str, int] = {}

        def visit(name: str, path: list[str]) -> None:
            if state.get(name) == 1:
                raise ValueError("role hierarchy cycle detected: " + " -> ".join(path + [name]))
            if state.get(name) == 2:
                return
            state[name] = 1
            for parent in self._roles[name]["parents"]:
                visit(parent, path + [name])
            state[name] = 2

        for name in sorted(self._roles):
            visit(name, [])

    def _expanded_roles(self, base_roles: set[str]) -> list[str]:
        seen: set[str] = set()
        stack = list(base_roles)
        while stack:
            name = stack.pop()
            if name in seen:
                continue
            seen.add(name)
            stack.extend(self._roles[name]["parents"])
        return sorted(seen)

    def _matching_bindings(self, subject: str, resource: str | None) -> list[dict[str, str]]:
        matches = [item for item in self._bindings if item["subject"] == subject]
        if resource is not None:
            matches = [item for item in matches if _wildcard_match(item["scope"], resource)]
        return sorted(matches, key=lambda item: (item["role"], item["scope"]))

    def bind_role(self, subject: str, role: str, scope: str = "*") -> dict[str, Any]:
        """Bind a subject to a defined role within a resource scope wildcard."""
        subject = _validate_text(subject, "subject")
        role = _validate_text(role, "role")
        if role not in self._roles:
            raise ValueError(f"unknown role {role!r}")
        scope = _validate_text(scope, "scope")
        binding = {"subject": subject, "role": role, "scope": scope}
        if binding in self._bindings:
            roles = self._expanded_roles({
                item["role"] for item in self._bindings if item["subject"] == subject
            })
            return {
                "bound": True, "added": False, "subject": subject, "role": role,
                "scope": scope, "binding_count": len(self._bindings),
                "effective_roles": roles,
                "reasons": [f"binding already exists for {subject} as {role}"],
                "diagnostics": ["duplicate_binding"],
            }
        self._bindings.append(binding)
        roles = self._expanded_roles({
            item["role"] for item in self._bindings if item["subject"] == subject
        })
        return {
            "bound": True, "added": True, "subject": subject, "role": role,
            "scope": scope, "binding_count": len(self._bindings),
            "effective_roles": roles,
            "reasons": [f"bound {subject} to role {role} for scope {scope}"],
            "diagnostics": [f"bound:{subject}:{role}:{scope}"],
        }

    def authorize_action(self, subject: str, action: str, resource: str) -> dict[str, Any]:
        """Authorize one action on one resource using deny-overrides-allow."""
        subject = _validate_text(subject, "subject")
        action = _validate_text(action, "action")
        resource = _validate_text(resource, "resource", 256)
        bindings = self._matching_bindings(subject, resource)
        roles = self._expanded_roles({item["role"] for item in bindings})
        allow_matches: list[str] = []
        deny_matches: list[str] = []
        for role_name in roles:
            role = self._roles[role_name]
            for resource_pattern, action_pattern in role["allow"]:
                if (_wildcard_match(resource_pattern, resource)
                        and _wildcard_match(action_pattern, action)):
                    allow_matches.append(f"{role_name}:{resource_pattern}:{action_pattern}")
            for resource_pattern, action_pattern in role["deny"]:
                if (_wildcard_match(resource_pattern, resource)
                        and _wildcard_match(action_pattern, action)):
                    deny_matches.append(f"{role_name}:{resource_pattern}:{action_pattern}")
        allow_matches.sort()
        deny_matches.sort()
        base = {
            "subject": subject, "action": action, "resource": resource, "roles": roles,
            "bindings": [{"role": item["role"], "scope": item["scope"]} for item in bindings],
            "allowed_by": allow_matches, "denied_by": deny_matches,
        }
        if deny_matches:
            rule = deny_matches[0]
            reason = f"explicit deny rule {rule} matches {action} on {resource}"
            return {
                **base, "allowed": False, "decision": "deny", "matched_rule": rule,
                "reason": reason, "reasons": [reason],
                "diagnostics": ["decision:deny", "deny_overrides_allow", f"denied_by:{rule}"],
            }
        if allow_matches:
            rule = allow_matches[0]
            reason = f"allow rule {rule} grants {action} on {resource}"
            return {
                **base, "allowed": True, "decision": "allow", "matched_rule": rule,
                "reason": reason, "reasons": [reason],
                "diagnostics": ["decision:allow", f"matched:{rule}"],
            }
        reason = f"no allow rule grants {action} on {resource} to {subject}; default deny applies"
        return {
            **base, "allowed": False, "decision": "deny", "matched_rule": "default-deny",
            "reason": reason, "reasons": [reason],
            "diagnostics": ["decision:deny", "default_deny"],
        }

    def effective_permissions(self, subject: str,
                              resource: str | None = None) -> dict[str, Any]:
        """Return effective roles, bindings, and allow/deny rules for a subject."""
        subject = _validate_text(subject, "subject")
        if resource is not None:
            resource = _validate_text(resource, "resource", 256)
        bindings = self._matching_bindings(subject, resource)
        roles = self._expanded_roles({item["role"] for item in bindings})
        allow_rules: list[str] = []
        deny_rules: list[str] = []
        for role_name in roles:
            role = self._roles[role_name]
            for resource_pattern, action_pattern in role["allow"]:
                allow_rules.append(f"{role_name}:{resource_pattern}:{action_pattern}")
            for resource_pattern, action_pattern in role["deny"]:
                deny_rules.append(f"{role_name}:{resource_pattern}:{action_pattern}")
        allow_rules.sort()
        deny_rules.sort()
        return {
            "subject": subject, "resource": resource,
            "scope": "all" if resource is None else "resource",
            "bindings": [{"role": item["role"], "scope": item["scope"]} for item in bindings],
            "roles": roles, "allow_rules": allow_rules, "deny_rules": deny_rules,
            "rule_counts": {"allow": len(allow_rules), "deny": len(deny_rules)},
            "deny_overrides_allow": True,
            "reasons": [f"{subject} has effective roles {', '.join(roles) if roles else 'none'}"],
            "diagnostics": ["permissions:effective"] + ([] if bindings else ["no_bindings"]),
        }

    def access_report(self, subject: str | None = None,
                      resource: str | None = None) -> dict[str, Any]:
        """Return a global or subject-scoped explainable access report."""
        if subject is None:
            if resource is not None:
                raise ValueError("resource requires a subject")
            subjects = sorted({item["subject"] for item in self._bindings})
            report = {
                "kind": "policy", "role_count": len(self._roles),
                "subject_count": len(subjects), "binding_count": len(self._bindings),
                "roles": sorted(self._roles),
                "subjects": {
                    name: self._expanded_roles({
                        item["role"] for item in self._bindings if item["subject"] == name
                    })
                    for name in subjects
                },
                "bindings": sorted(
                    [dict(item) for item in self._bindings],
                    key=lambda item: (item["subject"], item["role"], item["scope"]),
                ),
                "deny_overrides_allow": True,
                "reasons": [
                    f"{len(self._roles)} roles, {len(subjects)} subjects, "
                    f"{len(self._bindings)} bindings"
                ],
                "diagnostics": ["report:policy"],
            }
            return report
        subject = _validate_text(subject, "subject")
        if resource is not None:
            resource = _validate_text(resource, "resource", 256)
        permissions = self.effective_permissions(subject, resource)
        return {
            "kind": "subject", "subject": subject, "resource": resource,
            "roles": permissions["roles"], "permissions": permissions,
            "deny_overrides_allow": True,
            "reasons": [f"{subject} holds {len(permissions['roles'])} effective role(s)"],
            "diagnostics": ["report:subject"],
        }


def bind_role(policy: AccessPolicy, subject: str, role: str,
              scope: str = "*") -> dict[str, Any]:
    """Bind a subject to a defined role within a resource scope wildcard."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.bind_role(subject, role, scope)


def authorize_action(policy: AccessPolicy, subject: str, action: str,
                     resource: str) -> dict[str, Any]:
    """Authorize one action on one resource using deny-overrides-allow."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.authorize_action(subject, action, resource)


def effective_permissions(policy: AccessPolicy, subject: str,
                          resource: str | None = None) -> dict[str, Any]:
    """Return effective roles, bindings, and allow/deny rules for a subject."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.effective_permissions(subject, resource)


def access_report(policy: AccessPolicy, subject: str | None = None,
                  resource: str | None = None) -> dict[str, Any]:
    """Return a global or subject-scoped explainable access report."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.access_report(subject, resource)


RISK_LEVELS = ("none", "low", "medium", "high", "critical")
RISK_RANK = {name: index for index, name in enumerate(RISK_LEVELS)}
CONTENT_RULES: tuple[tuple[str, str, str, re.Pattern[str], str], ...] = (
    ("email_address", "pii", "medium",
     re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    ("phone_number", "pii", "medium",
     re.compile(r"(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}(?!\d)"),
     "[REDACTED_PHONE]"),
    ("ssn", "pii", "high", re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[REDACTED_SSN]"),
    ("payment_card", "financial", "high",
     re.compile(r"\b(?:\d{4}[-\s]?){3}\d{1,4}\b"), "[REDACTED_CARD]"),
    ("api_token", "secret", "critical",
     re.compile(r"\b(?:tok|key|pk)_(?:live|test)_[A-Za-z0-9]{8,}\b"), "[REDACTED_TOKEN]"),
    ("bearer_token", "secret", "critical",
     re.compile(r"\bBearer\s+[A-Za-z0-9._~+/=-]{12,}"), "[REDACTED_BEARER]"),
    ("aws_access_key", "secret", "critical",
     re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    ("private_key_header", "secret", "critical",
     re.compile(r"-----BEGIN [A-Z ]*PRIVATE" + r" KEY-----"), "[REDACTED_PRIVATE_KEY]"),
)


def _content_text(value: Any, label: str = "text") -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if len(value) > 100_000:
        raise ValueError(f"{label} must be at most 100000 characters")
    return value


def _content_scan(text: str) -> list[dict[str, Any]]:
    candidates: list[tuple[int, int, int, int, tuple[str, str, str, re.Pattern[str], str]]] = []
    for order, rule in enumerate(CONTENT_RULES):
        for match in rule[3].finditer(text):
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
            "rule": rule[0], "category": rule[1], "risk": rule[2],
            "start": start, "end": end, "length": end - start,
            "replacement": rule[4],
        })
        last_end = end
    return findings


def _content_risk_summary(findings: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    counts = {level: 0 for level in RISK_LEVELS}
    for finding in findings:
        counts[finding["risk"]] += 1
    highest = max((RISK_RANK[finding["risk"]] for finding in findings), default=0)
    risk = RISK_LEVELS[highest]
    categories = sorted({finding["category"] for finding in findings})
    rules_matched = sorted({finding["rule"] for finding in findings})
    reasons = (
        [f"highest risk {risk} selected from {len(findings)} findings "
         f"across {', '.join(categories)}"]
        if findings else ["no sensitive patterns detected"]
    )
    return {
        "risk": risk, "rank": highest, "finding_count": len(findings),
        "counts_by_risk": counts, "categories": categories,
        "rules_matched": rules_matched, "has_pii": "pii" in categories,
        "has_financial": "financial" in categories, "has_secret": "secret" in categories,
        "reasons": reasons, "diagnostics": [f"classified:{risk}"],
    }


def scan_text(text: str) -> dict[str, Any]:
    """Scan text and return non-overlapping findings with risk metadata."""
    value = _content_text(text)
    findings = _content_scan(value)
    summary = _content_risk_summary(findings)
    return {
        "text_length": len(value), "findings": findings,
        "finding_count": len(findings), "risk": summary["risk"],
        "highest_risk": summary["risk"], "counts_by_risk": summary["counts_by_risk"],
        "categories": summary["categories"], "rules_matched": summary["rules_matched"],
        "has_pii": summary["has_pii"], "has_financial": summary["has_financial"],
        "has_secret": summary["has_secret"],
        "reasons": [
            f"{item['rule']} matched {item['risk']} risk {item['category']} "
            f"at {item['start']}-{item['end']}"
            for item in findings
        ] or ["no sensitive patterns detected"],
        "diagnostics": [
            f"finding:{item['rule']}@{item['start']}-{item['end']}"
            for item in findings
        ] or ["scan_clean"],
    }


def classify_risk(source: str | Mapping[str, Any]) -> dict[str, Any]:
    """Collapse text or scan findings into one explainable risk classification."""
    if isinstance(source, str):
        findings: list[Mapping[str, Any]] = _content_scan(_content_text(source))
        extra: list[str] = []
    elif isinstance(source, Mapping):
        raw = source.get("findings")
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
            start, end = item.get("start"), item.get("end")
            if isinstance(start, bool) or not isinstance(start, int) or isinstance(end, bool) or not isinstance(end, int):
                raise TypeError(f"findings[{index}] spans must be integers")
            if start < 0 or end <= start:
                raise ValueError(f"findings[{index}] has an invalid span")
            validated.append(item)
        findings = validated
        extra = ["from_scan_result"]
    else:
        raise TypeError("source must be a string or scan result mapping")
    summary = _content_risk_summary(findings)
    summary["diagnostics"] = summary["diagnostics"] + extra
    return summary


def _content_thresholds(config: Mapping[str, Any] | None) -> dict[str, str]:
    thresholds = {"redact_at": "medium", "deny_at": "critical"}
    if config is not None:
        if not isinstance(config, Mapping):
            raise TypeError("config must be a mapping")
        unknown = set(config) - {"redact_at", "deny_at"}
        if unknown:
            raise ValueError(f"config has unknown keys: {sorted(unknown)}")
        for key, value in config.items():
            if not isinstance(value, str) or value not in RISK_RANK:
                raise ValueError(f"config.{key} must be one of {RISK_LEVELS}")
            thresholds[key] = value
    if RISK_RANK[thresholds["deny_at"]] < RISK_RANK[thresholds["redact_at"]]:
        raise ValueError("deny_at must not rank below redact_at")
    return thresholds


def _replace_spans(text: str, findings: Sequence[Mapping[str, Any]],
                   replacement: str | None) -> str:
    parts: list[str] = []
    cursor = 0
    for finding in findings:
        parts.append(text[cursor:finding["start"]])
        parts.append(replacement if replacement is not None else finding["replacement"])
        cursor = finding["end"]
    parts.append(text[cursor:])
    return "".join(parts)


def safety_decision(text: str,
                    config: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Return an allow, redact, or deny decision for text under thresholds."""
    value = _content_text(text)
    thresholds = _content_thresholds(config)
    scan = scan_text(value)
    risk = scan["risk"]
    findings = scan["findings"]
    base = {
        "risk": risk, "risk_rank": RISK_RANK[risk], "thresholds": dict(thresholds),
        "findings": findings, "finding_count": len(findings),
        "matched_rules": list(scan["rules_matched"]),
    }
    if not findings:
        return {
            **base, "decision": "allow", "allowed": True, "action": "pass",
            "requires_redaction": False, "sanitized_text": value,
            "reasons": ["no sensitive patterns detected"],
            "diagnostics": ["decision:allow", "risk:none", "scan_clean"],
        }
    deny_rank = RISK_RANK[thresholds["deny_at"]]
    redact_rank = RISK_RANK[thresholds["redact_at"]]
    rank = RISK_RANK[risk]
    if rank >= deny_rank:
        return {
            **base, "decision": "deny", "allowed": False, "action": "block",
            "requires_redaction": False, "sanitized_text": None,
            "reasons": [f"risk {risk} reaches deny threshold {thresholds['deny_at']} "
                        f"through {', '.join(scan['rules_matched'])}"],
            "diagnostics": ["decision:deny", f"risk:{risk}",
                            f"deny_at:{thresholds['deny_at']}"] + scan["diagnostics"],
        }
    if rank >= redact_rank:
        sanitized = _replace_spans(value, findings, None)
        return {
            **base, "decision": "redact", "allowed": True, "action": "sanitize",
            "requires_redaction": True, "sanitized_text": sanitized,
            "reasons": [f"risk {risk} reaches redact threshold {thresholds['redact_at']} "
                        f"and stays below deny threshold {thresholds['deny_at']}"],
            "diagnostics": ["decision:redact", f"risk:{risk}",
                            f"redact_at:{thresholds['redact_at']}"] + scan["diagnostics"],
        }
    return {
        **base, "decision": "allow", "allowed": True, "action": "pass",
        "requires_redaction": False, "sanitized_text": value,
        "reasons": [f"risk {risk} is below redact threshold {thresholds['redact_at']}"],
        "diagnostics": ["decision:allow", f"risk:{risk}",
                        f"below_redact_at:{thresholds['redact_at']}"] + scan["diagnostics"],
    }


def sanitize_text(text: str, replacement: str | None = None) -> dict[str, Any]:
    """Replace selected sensitive spans with rule placeholders or a uniform mask."""
    value = _content_text(text)
    mask: str | None = None
    if replacement is not None:
        if not isinstance(replacement, str):
            raise TypeError("replacement must be a string")
        if replacement == "" or "\x00" in replacement or len(replacement) > 64:
            raise ValueError("replacement must be 1-64 characters without NUL bytes")
        mask = replacement
    scan = scan_text(value)
    findings = scan["findings"]
    sanitized = _replace_spans(value, findings, mask)
    return {
        "sanitized_text": sanitized, "changed": sanitized != value,
        "replacement_count": len(findings), "findings": findings,
        "finding_count": len(findings), "risk": scan["risk"],
        "categories": list(scan["categories"]),
        "reasons": (
            [f"replaced {len(findings)} sensitive span(s) with "
             f"{'uniform mask' if mask is not None else 'rule placeholders'}"]
            if findings else ["no sensitive patterns detected; text is unchanged"]
        ),
        "diagnostics": [f"sanitized:{len(findings)}"] if findings else ["sanitize_noop"],
    }


RATE_LIMIT_KEYS = ("window_seconds", "soft_limit", "hard_limit")
RATE_OVERRIDE_KEYS = frozenset({
    "override_id", "tenant", "plan", "metric", "soft_limit", "hard_limit",
    "window_seconds", "expires_at", "reason",
})


def _rate_window(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if not 1 <= value <= 31_536_000:
        raise ValueError(f"{label} must be between 1 and 31536000")
    return value


def _rate_limits(raw: Any, label: str) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise TypeError(f"{label} must be a mapping")
    unknown = set(raw) - set(RATE_LIMIT_KEYS)
    if unknown:
        raise ValueError(f"{label} has unknown fields: {sorted(unknown)}")
    for key in RATE_LIMIT_KEYS:
        if key not in raw:
            raise ValueError(f"{label} is missing {key}")
    window = _rate_window(raw["window_seconds"], f"{label}.window_seconds")
    soft = _finite_number(raw["soft_limit"], f"{label}.soft_limit")
    hard = _finite_number(raw["hard_limit"], f"{label}.hard_limit")
    if soft > hard:
        raise ValueError(f"{label} soft_limit must not exceed hard_limit")
    return {"window_seconds": window, "soft_limit": soft, "hard_limit": hard}


def _rate_override(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise TypeError("override must be a mapping")
    unknown = set(raw) - RATE_OVERRIDE_KEYS
    if unknown:
        raise ValueError(f"override has unknown fields: {sorted(unknown)}")
    normalized: dict[str, Any] = {
        "override_id": _validate_text(raw.get("override_id"), "override.override_id"),
        "tenant": _validate_text(raw.get("tenant", "*"), "override.tenant"),
        "plan": _validate_text(raw.get("plan", "*"), "override.plan"),
        "metric": _validate_text(raw.get("metric", "*"), "override.metric"),
        "soft_limit": None, "hard_limit": None, "window_seconds": None,
        "expires_at": None,
        "reason": _validate_text(raw.get("reason"), "override.reason", 500),
    }
    provided = False
    for key in ("soft_limit", "hard_limit"):
        if raw.get(key) is not None:
            normalized[key] = _finite_number(raw[key], f"override.{key}")
            provided = True
    if raw.get("window_seconds") is not None:
        normalized["window_seconds"] = _rate_window(
            raw["window_seconds"], "override.window_seconds"
        )
        provided = True
    if raw.get("expires_at") is not None:
        normalized["expires_at"] = _finite_number(raw["expires_at"], "override.expires_at")
    if not provided:
        raise ValueError("override must set soft_limit, hard_limit, or window_seconds")
    soft, hard = normalized["soft_limit"], normalized["hard_limit"]
    if soft is not None and hard is not None and soft > hard:
        raise ValueError("override.soft_limit must not exceed override.hard_limit")
    return normalized


class RatePolicy:
    """Reference quota policy matching the rate-policy module contract."""

    def __init__(self, plans: Mapping[str, Mapping[str, Mapping[str, Any]]],
                 tenants: Mapping[str, str] | None = None,
                 overrides: Sequence[Mapping[str, Any]] | None = None,
                 default_plan: str = "free",
                 clock: Callable[[], float] | None = None) -> None:
        if not isinstance(plans, Mapping) or not plans:
            raise ValueError("plans must be a non-empty mapping")
        self._plans: dict[str, dict[str, dict[str, Any]]] = {}
        for raw_plan, raw_metrics in plans.items():
            plan_name = _validate_text(raw_plan, "plan name")
            if not isinstance(raw_metrics, Mapping) or not raw_metrics:
                raise ValueError(f"plan {plan_name!r} must define at least one metric")
            self._plans[plan_name] = {
                _validate_text(raw_metric, "metric name"): _rate_limits(
                    raw_quota, f"plans.{plan_name}.{raw_metric}"
                )
                for raw_metric, raw_quota in raw_metrics.items()
            }
        self._default_plan = _validate_text(default_plan, "default_plan")
        if self._default_plan not in self._plans:
            raise ValueError(f"default_plan {self._default_plan!r} is not defined in plans")
        self._tenants: dict[str, str] = {}
        for raw_tenant, raw_plan in (tenants or {}).items():
            tenant = _validate_text(raw_tenant, "tenant")
            plan = _validate_text(raw_plan, f"tenants.{tenant}")
            if plan not in self._plans:
                raise ValueError(f"tenant {tenant!r} references unknown plan {plan!r}")
            self._tenants[tenant] = plan
        self._clock = clock
        self._overrides: list[dict[str, Any]] = []
        for raw in overrides or ():
            override = _rate_override(raw)
            if any(item["override_id"] == override["override_id"] for item in self._overrides):
                raise ValueError(f"duplicate override_id {override['override_id']!r}")
            self._overrides.append(override)

    def _now(self, clock: Callable[[], float] | None) -> float:
        source = clock if clock is not None else self._clock
        if source is None:
            raise ValueError("a clock is required for quota evaluation")
        return _read_clock(source)

    def _resolve_quota(self, tenant: str, plan: str, metric: str, now: float,
                       diagnostics: list[str]) -> tuple[dict[str, Any], str | None]:
        effective = dict(self._plans[plan][metric])
        matching: list[dict[str, Any]] = []
        for override in self._overrides:
            expires = override["expires_at"]
            if expires is not None and now >= expires:
                continue
            if override["tenant"] not in ("*", tenant):
                continue
            if override["plan"] not in ("*", plan):
                continue
            if override["metric"] not in ("*", metric):
                continue
            matching.append(override)
        matching.sort(key=lambda item: (
            -(item["tenant"] != "*"), -(item["plan"] != "*"),
            -(item["metric"] != "*"), item["override_id"],
        ))
        override_id: str | None = None
        if matching:
            chosen = matching[0]
            override_id = chosen["override_id"]
            for key in RATE_LIMIT_KEYS:
                if chosen[key] is not None:
                    effective[key] = chosen[key]
            diagnostics.append(f"override_applied:{override_id}")
            if len(matching) > 1:
                diagnostics.append(f"override_candidates:{len(matching)}")
        if effective["soft_limit"] > effective["hard_limit"]:
            effective["soft_limit"] = effective["hard_limit"]
            diagnostics.append("soft_clamped_to_hard")
        return effective, override_id

    def check_quota(self, tenant: str, metric: str, amount: float, usage: float = 0.0,
                    clock: Callable[[], float] | None = None) -> dict[str, Any]:
        """Evaluate planned consumption against the tenant's effective quota."""
        tenant = _validate_text(tenant, "tenant")
        metric = _validate_text(metric, "metric")
        amount_value = _finite_number(amount, "amount")
        used_value = _finite_number(usage, "usage")
        now = self._now(clock)
        diagnostics: list[str] = []
        plan = self._tenants.get(tenant, self._default_plan)
        diagnostics.append(
            f"tenant_plan:{plan}" if tenant in self._tenants
            else f"tenant_defaulted:{tenant}->{plan}"
        )
        projected = used_value + amount_value
        if metric not in self._plans[plan]:
            reason = f"metric {metric!r} is not governed by plan {plan!r}"
            return {
                "allowed": False, "decision": "deny", "matched_rule": "unknown-metric",
                "reason": reason, "reasons": [reason], "tenant": tenant, "plan": plan,
                "metric": metric, "amount": amount_value, "used": used_value,
                "projected": projected, "window_seconds": None, "soft_limit": None,
                "hard_limit": None, "remaining_soft": None, "remaining_hard": None,
                "soft_exceeded": False, "hard_exceeded": False, "warning": "",
                "reset_at": None, "override_applied": False, "override_id": None,
                "evaluated_at": now,
                "diagnostics": diagnostics + [f"unknown_metric:{metric}"],
            }
        effective, override_id = self._resolve_quota(tenant, plan, metric, now, diagnostics)
        soft, hard, window = (
            effective["soft_limit"], effective["hard_limit"], effective["window_seconds"]
        )
        reset_at = (math.floor(now / window) + 1) * window
        soft_exceeded = projected > soft
        hard_exceeded = projected > hard
        prefix = "override-" if override_id is not None else ""
        if hard_exceeded:
            allowed, decision = False, "deny"
            matched_rule = f"{prefix}hard-limit"
            reason = (f"projected usage {projected:g} exceeds hard limit {hard:g} "
                      f"for {metric} in window {window}s")
            warning = ""
            diagnostics.append(f"hard_exceeded:{metric}")
        elif soft_exceeded:
            allowed, decision = True, "allow"
            matched_rule = f"{prefix}soft-limit"
            reason = (f"projected usage {projected:g} exceeds soft limit {soft:g} "
                      f"but remains within hard limit {hard:g}")
            warning = f"soft limit exceeded for {metric}: {projected:g} > {soft:g}"
            diagnostics.append(f"soft_exceeded:{metric}")
        else:
            allowed, decision = True, "allow"
            matched_rule = f"{prefix}within-quota"
            reason = (f"projected usage {projected:g} is within soft limit {soft:g} "
                      f"and hard limit {hard:g}")
            warning = ""
            diagnostics.append(f"within_quota:{metric}")
        reasons = [reason]
        if override_id is not None:
            reasons.append(f"override {override_id!r} applied to {tenant}/{metric}")
        return {
            "allowed": allowed, "decision": decision, "matched_rule": matched_rule,
            "reason": reason, "reasons": reasons, "tenant": tenant, "plan": plan,
            "metric": metric, "amount": amount_value, "used": used_value,
            "projected": projected, "window_seconds": window, "soft_limit": soft,
            "hard_limit": hard, "remaining_soft": max(0.0, soft - projected),
            "remaining_hard": max(0.0, hard - projected),
            "soft_exceeded": soft_exceeded, "hard_exceeded": hard_exceeded,
            "warning": warning, "reset_at": reset_at,
            "override_applied": override_id is not None, "override_id": override_id,
            "evaluated_at": now, "diagnostics": diagnostics,
        }

    def _status_at(self, tenant: str, usage: Mapping[str, Any] | None,
                   now: float, metric: str | None = None) -> dict[str, Any]:
        usage = {} if usage is None else usage
        if not isinstance(usage, Mapping):
            raise TypeError("usage must be a mapping of metric to used units")
        validated_usage = {
            _validate_text(raw_metric, "usage metric"):
            _finite_number(raw_used, f"usage.{raw_metric}")
            for raw_metric, raw_used in usage.items()
        }
        diagnostics: list[str] = []
        plan = self._tenants.get(tenant, self._default_plan)
        diagnostics.append(
            f"tenant_plan:{plan}" if tenant in self._tenants
            else f"tenant_defaulted:{tenant}->{plan}"
        )
        metrics_config = self._plans[plan]
        if metric is not None:
            metric = _validate_text(metric, "metric")
        names = [metric] if metric is not None else sorted(metrics_config)
        entries: dict[str, dict[str, Any]] = {}
        for name in names:
            if name not in metrics_config:
                diagnostics.append(f"unknown_metric:{name}")
                continue
            used = validated_usage.get(name, 0.0)
            effective, override_id = self._resolve_quota(tenant, plan, name, now, diagnostics)
            soft, hard, window = (
                effective["soft_limit"], effective["hard_limit"],
                effective["window_seconds"],
            )
            status = "hard-exceeded" if used > hard else "soft-exceeded" if used > soft else "ok"
            entries[name] = {
                "used": used, "window_seconds": window, "soft_limit": soft,
                "hard_limit": hard, "remaining_soft": max(0.0, soft - used),
                "remaining_hard": max(0.0, hard - used), "soft_exceeded": used > soft,
                "hard_exceeded": used > hard, "status": status,
                "reset_at": (math.floor(now / window) + 1) * window,
                "override_applied": override_id is not None, "override_id": override_id,
            }
        any_soft = any(entry["soft_exceeded"] for entry in entries.values())
        any_hard = any(entry["hard_exceeded"] for entry in entries.values())
        reasons = [
            f"{name}: {entry['status']} at {entry['used']:g}/{entry['hard_limit']:g}"
            for name, entry in entries.items()
        ] or [f"metric {metric!r} is not governed by plan {plan!r}"]
        return {
            "tenant": tenant, "plan": plan, "evaluated_at": now,
            "known_metric": metric in metrics_config if metric is not None else True,
            "metrics": entries, "any_soft_exceeded": any_soft,
            "any_hard_exceeded": any_hard, "reasons": reasons,
            "diagnostics": diagnostics,
        }

    def quota_status(self, tenant: str, usage: Mapping[str, Any] | None = None,
                     clock: Callable[[], float] | None = None,
                     metric: str | None = None) -> dict[str, Any]:
        """Return per-metric quota status for a tenant at one clock value."""
        tenant = _validate_text(tenant, "tenant")
        return self._status_at(tenant, usage, self._now(clock), metric)

    def apply_override(self, override: Mapping[str, Any]) -> dict[str, Any]:
        """Register a quota override and return the registration result."""
        normalized = _rate_override(override)
        if any(item["override_id"] == normalized["override_id"] for item in self._overrides):
            raise ValueError(f"duplicate override_id {normalized['override_id']!r}")
        self._overrides.append(normalized)
        return {
            "applied": True, "override_id": normalized["override_id"],
            "override": dict(normalized), "override_count": len(self._overrides),
            "reasons": [f"override {normalized['override_id']} registered"],
            "diagnostics": [f"override_registered:{normalized['override_id']}"],
        }

    def policy_report(self, clock: Callable[[], float] | None = None,
                      tenant: str | None = None,
                      usage: Mapping[str, Any] | None = None) -> dict[str, Any]:
        """Return a deterministic configuration and override report."""
        now = self._now(clock)
        if tenant is None and usage is not None:
            raise ValueError("usage requires a tenant")
        plans_snapshot = {
            plan: {metric: dict(quota) for metric, quota in sorted(metrics.items())}
            for plan, metrics in sorted(self._plans.items())
        }
        overrides_snapshot: list[dict[str, Any]] = []
        active_count = 0
        for override in sorted(self._overrides, key=lambda item: item["override_id"]):
            expires = override["expires_at"]
            active = expires is None or now < expires
            active_count += int(active)
            entry = dict(override)
            entry["active"] = active
            entry["expired"] = expires is not None and now >= expires
            overrides_snapshot.append(entry)
        tenant_report = None
        if tenant is not None:
            tenant = _validate_text(tenant, "tenant")
            tenant_report = self._status_at(tenant, usage, now)
        return {
            "evaluated_at": now, "default_plan": self._default_plan,
            "plans": plans_snapshot, "tenants": dict(sorted(self._tenants.items())),
            "overrides": overrides_snapshot, "plan_count": len(plans_snapshot),
            "tenant_count": len(self._tenants), "override_count": len(overrides_snapshot),
            "active_override_count": active_count,
            "expired_override_count": len(overrides_snapshot) - active_count,
            "tenant_report": tenant_report,
            "reasons": [f"report covers {len(plans_snapshot)} plans and "
                        f"{len(overrides_snapshot)} overrides"],
            "diagnostics": ["report_generated", f"clock:{now:.3f}"],
        }


def check_quota(policy: RatePolicy, tenant: str, metric: str, amount: float,
                usage: float = 0.0,
                clock: Callable[[], float] | None = None) -> dict[str, Any]:
    """Evaluate a quota request against a configured RatePolicy."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.check_quota(tenant, metric, amount, usage, clock)


def quota_status(policy: RatePolicy, tenant: str,
                 usage: Mapping[str, Any] | None = None,
                 clock: Callable[[], float] | None = None,
                 metric: str | None = None) -> dict[str, Any]:
    """Return per-metric quota status for a tenant at one clock value."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.quota_status(tenant, usage, clock, metric)


def apply_override(policy: RatePolicy, override: Mapping[str, Any]) -> dict[str, Any]:
    """Register a quota override and return the registration result."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.apply_override(override)


def policy_report(policy: RatePolicy, clock: Callable[[], float] | None = None,
                  tenant: str | None = None,
                  usage: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Return a deterministic configuration and override report."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.policy_report(clock, tenant, usage)


@dataclass(frozen=True, slots=True)
class RetentionRule:
    """Immutable catalogue entry describing how one record category is retained."""

    category: str
    retention_days: int
    disposal_action: str
    sensitivity: str


RETENTION_CATALOGUE: dict[str, RetentionRule] = {
    "ephemeral_session": RetentionRule("ephemeral_session", 1, "purge", "internal"),
    "operational_log": RetentionRule("operational_log", 30, "purge", "internal"),
    "marketing_contact": RetentionRule("marketing_contact", 180, "delete", "confidential"),
    "support_ticket": RetentionRule("support_ticket", 365, "anonymize", "confidential"),
    "customer_profile": RetentionRule("customer_profile", 730, "delete", "confidential"),
    "security_event": RetentionRule("security_event", 1_095, "archive", "restricted"),
    "financial_record": RetentionRule("financial_record", 2_555, "archive", "restricted"),
    "legal_matter": RetentionRule("legal_matter", 3_650, "review", "restricted"),
}


def _retention_envelope(record: Any) -> tuple[str, str, bool]:
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    record_id = _validate_text(record.get("id"), "record.id")
    raw_category = _validate_text(record.get("category"), "record.category", 64)
    category = raw_category.strip().lower().replace("-", "_").replace(" ", "_")
    legal_hold = record.get("legal_hold", False)
    if not isinstance(legal_hold, bool):
        raise TypeError("record.legal_hold must be a boolean")
    return record_id, category, legal_hold


def _retention_created(record: Mapping[str, Any]) -> float:
    return _finite_number(record.get("created_at"), "record.created_at")


def classify_record(record: Mapping[str, Any]) -> dict[str, Any]:
    """Classify a record against the fixed retention catalogue."""
    record_id, category, legal_hold = _retention_envelope(record)
    rule = RETENTION_CATALOGUE.get(category)
    if rule is None:
        return {
            "record_id": record_id, "declared_category": record.get("category"),
            "category": category, "known": False, "retention_days": 0,
            "retention_seconds": 0.0, "disposal_action": "review",
            "sensitivity": "unknown", "legal_hold": legal_hold,
            "reasons": [f"category {category!r} is not in the retention catalogue"],
            "diagnostics": [f"unknown_category:{category}"],
        }
    return {
        "record_id": record_id, "declared_category": record.get("category"),
        "category": category, "known": True, "retention_days": rule.retention_days,
        "retention_seconds": rule.retention_days * SECONDS_PER_DAY,
        "disposal_action": rule.disposal_action, "sensitivity": rule.sensitivity,
        "legal_hold": legal_hold,
        "reasons": [f"category {rule.category!r} retains for {rule.retention_days} days "
                    f"then {rule.disposal_action}"],
        "diagnostics": [f"classified:{rule.category}"],
    }


def _retention_deadline_at(record: Mapping[str, Any],
                           now: float) -> dict[str, Any]:
    classification = classify_record(record)
    created_at = _retention_created(record)
    legal_hold = classification["legal_hold"]
    if not classification["known"]:
        return {
            "record_id": classification["record_id"],
            "category": classification["category"], "known": False,
            "created_at": created_at, "retention_days": 0, "retention_seconds": 0.0,
            "deadline": None, "ttl_seconds": None, "overdue_seconds": None,
            "expired": False, "legal_hold": legal_hold, "status": "unclassified",
            "evaluated_at": now,
            "reasons": ["unknown categories have no computed deadline"],
            "diagnostics": [f"unknown_category:{classification['category']}",
                            "unclassified_deadline"],
        }
    deadline = created_at + float(classification["retention_seconds"])
    expired = now >= deadline
    remaining = max(0.0, deadline - now)
    overdue = max(0.0, now - deadline)
    if legal_hold:
        status = "held"
        reasons = [f"legal hold is active; retention deadline {deadline} "
                   "is not sufficient grounds for disposal"]
    elif expired:
        status = "expired"
        reasons = [f"retention deadline {deadline} has elapsed by {overdue:.3f} seconds"]
    else:
        status = "active"
        reasons = [f"retention period is active with {remaining:.3f} seconds remaining"]
    diagnostics = [f"deadline:{deadline:.3f}", f"status:{status}"]
    if expired:
        diagnostics.append("deadline_elapsed")
    if legal_hold:
        diagnostics.append("legal_hold_active")
    return {
        "record_id": classification["record_id"], "category": classification["category"],
        "known": True, "created_at": created_at,
        "retention_days": classification["retention_days"],
        "retention_seconds": classification["retention_seconds"],
        "deadline": deadline, "ttl_seconds": remaining, "overdue_seconds": overdue,
        "expired": expired, "legal_hold": legal_hold, "status": status,
        "evaluated_at": now, "reasons": reasons, "diagnostics": diagnostics,
    }


def retention_deadline(record: Mapping[str, Any],
                       clock: Callable[[], float]) -> dict[str, Any]:
    """Compute the absolute retention deadline and remaining TTL for a record."""
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    classify_record(record)
    _retention_created(record)
    return _retention_deadline_at(record, _read_clock(clock))


def _assess_disposal_at(record: Mapping[str, Any], now: float) -> dict[str, Any]:
    classification = classify_record(record)
    created_at = _retention_created(record)
    legal_hold = classification["legal_hold"]
    deadline = _retention_deadline_at(record, now)
    base = {
        "record_id": classification["record_id"], "category": classification["category"],
        "known": classification["known"], "created_at": created_at,
        "deadline": deadline["deadline"], "ttl_seconds": deadline["ttl_seconds"],
        "overdue_seconds": deadline["overdue_seconds"], "expired": deadline["expired"],
        "legal_hold": legal_hold, "evaluated_at": now,
        "sensitivity": classification["sensitivity"],
    }
    if not classification["known"]:
        return {
            **base, "decision": "review", "eligible": False, "action": "review",
            "reasons": [f"category {classification['category']!r} is unclassified; "
                        "manual review is required before disposal"],
            "diagnostics": [f"unknown_category:{classification['category']}",
                            "manual_review_required"],
        }
    if created_at > now:
        return {
            **base, "decision": "review", "eligible": False, "action": "review",
            "reasons": [f"record created_at {created_at} is later than clock {now}; "
                        "disposal is not evaluated on future-dated records"],
            "diagnostics": ["clock_before_creation", "manual_review_required"],
        }
    if legal_hold:
        return {
            **base, "decision": "hold", "eligible": False, "action": "none",
            "reasons": ["legal hold is active; disposal is denied regardless of the "
                        "retention deadline"],
            "diagnostics": [f"category:{classification['category']}",
                            "legal_hold_active", "disposal_blocked"],
        }
    if not deadline["expired"]:
        return {
            **base, "decision": "retain", "eligible": False, "action": "none",
            "reasons": [f"retention period for {classification['category']!r} is active; "
                        f"{deadline['ttl_seconds']:.3f} seconds remain until "
                        f"{deadline['deadline']}"],
            "diagnostics": [f"category:{classification['category']}", "retention_active"],
        }
    action = classification["disposal_action"]
    return {
        **base, "decision": "dispose", "eligible": True, "action": action,
        "reasons": [f"retention deadline {deadline['deadline']} has elapsed; record is "
                    f"eligible for {action}"],
        "diagnostics": [f"category:{classification['category']}",
                        "deadline_elapsed", f"disposal_due:{action}"],
    }


def assess_disposal(record: Mapping[str, Any],
                    clock: Callable[[], float]) -> dict[str, Any]:
    """Decide whether a record may be disposed of at the injected clock value."""
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    now = _read_clock(clock)
    return _assess_disposal_at(record, now)


def audit_retention(records: Sequence[Mapping[str, Any]],
                    clock: Callable[[], float]) -> dict[str, Any]:
    """Audit a bounded batch of records using one injected clock reading."""
    if isinstance(records, (str, bytes, bytearray)) or not isinstance(records, Sequence):
        raise TypeError("records must be a sequence of mappings")
    if len(records) > 10_000:
        raise ValueError("records must contain at most 10000 entries")
    now = _read_clock(clock)
    items: list[dict[str, Any]] = []
    decision_counts = {"retain": 0, "hold": 0, "dispose": 0, "review": 0}
    action_counts: dict[str, int] = {}
    category_counts: dict[str, int] = {}
    held_ids: list[str] = []
    disposal_queue: list[dict[str, Any]] = []
    invalid_count = 0
    for index, record in enumerate(records):
        try:
            assessed = _assess_disposal_at(record, now)
            item = {"index": index, **assessed}
        except (TypeError, ValueError) as error:
            invalid_count += 1
            record_id = record.get("id") if isinstance(record, Mapping) else None
            item = {
                "index": index,
                "record_id": record_id if isinstance(record_id, str) else None,
                "category": "unknown", "known": False, "decision": "review",
                "eligible": False, "action": "review", "deadline": None,
                "ttl_seconds": None, "overdue_seconds": None, "expired": False,
                "legal_hold": False, "evaluated_at": now, "sensitivity": "unknown",
                "reasons": [f"record at index {index} is invalid: {error}"],
                "diagnostics": ["invalid_record", "manual_review_required"],
            }
        items.append(item)
        decision_counts[item["decision"]] = decision_counts.get(item["decision"], 0) + 1
        action = item["action"]
        action_counts[action] = action_counts.get(action, 0) + 1
        category = item["category"]
        category_counts[category] = category_counts.get(category, 0) + 1
        if item["decision"] == "hold" and item["record_id"] is not None:
            held_ids.append(item["record_id"])
        if item["eligible"]:
            disposal_queue.append({
                "index": index, "record_id": item["record_id"],
                "category": item["category"], "action": item["action"],
                "deadline": item["deadline"],
            })
    return {
        "evaluated_at": now, "total": len(items), "decision_counts": decision_counts,
        "action_counts": {key: action_counts[key] for key in sorted(action_counts)},
        "category_counts": {key: category_counts[key] for key in sorted(category_counts)},
        "eligible_count": len(disposal_queue), "held_count": len(held_ids),
        "held_ids": held_ids, "invalid_count": invalid_count,
        "disposal_queue": disposal_queue, "items": items,
        "reasons": [f"audited {len(items)} records at clock {now}: "
                    f"{decision_counts['dispose']} eligible, {decision_counts['hold']} held, "
                    f"{decision_counts['review']} review, {decision_counts['retain']} retained"],
        "diagnostics": [f"audit_total:{len(items)}", f"audit_invalid:{invalid_count}",
                        f"clock:{now:.3f}"],
    }


CLASSIFICATIONS = ("public", "internal", "confidential", "restricted")
CLASSIFICATION_RANK = {name: index for index, name in enumerate(CLASSIFICATIONS)}
ROLE_CLEARANCE = {
    "intern": 0, "support": 1, "analyst": 2,
    "engineer": 3, "auditor": 3, "contractor": 1,
}
ALLOWED_ACTIONS = ("read", "write", "delete", "export")
POLICY_RULES = ("no-delete", "export-restricted", "clearance-insufficient", "default-allow")


def _policy_deny(reason: str, matched_rule: str) -> dict[str, Any]:
    return {"allowed": False, "decision": "deny", "reason": reason,
            "matched_rule": matched_rule, "evaluated": []}


def evaluate(actor: Mapping[str, Any], record: Mapping[str, Any], action: str,
             region: str | None = None) -> dict[str, Any]:
    """Evaluate an access request and return the first matching rule verdict."""
    if not isinstance(actor, Mapping) or not isinstance(record, Mapping):
        return _policy_deny("actor and record must be mapping envelopes", "invalid-request")
    if not isinstance(action, str) or action not in ALLOWED_ACTIONS:
        return _policy_deny(f"action {action!r} is not a governed action", "unknown-action")
    if region is not None and not (
            isinstance(region, str) and len(region) == 2
            and region.isascii() and region.isalpha()):
        return _policy_deny(
            f"region {region!r} is not a two-letter ASCII region code", "invalid-region"
        )
    evaluated: list[str] = []
    role = actor.get("role")
    classification = record.get("classification")
    for name in POLICY_RULES:
        evaluated.append(name)
        if name == "no-delete":
            if action == "delete":
                reason = "destructive deletes are never permitted by policy"
            else:
                continue
        elif name == "export-restricted":
            if role == "contractor" and action == "export":
                reason = "contractors may not export records"
            else:
                continue
        elif name == "clearance-insufficient":
            if not isinstance(role, str) or role not in ROLE_CLEARANCE:
                reason = f"unknown role {role!r} has no clearance"
            elif not isinstance(classification, str) or classification not in CLASSIFICATION_RANK:
                reason = f"unknown classification {classification!r} is not governed"
            elif CLASSIFICATION_RANK[classification] > ROLE_CLEARANCE[role]:
                reason = (f"{role} clearance {ROLE_CLEARANCE[role]} is below "
                          f"{classification}")
            else:
                continue
        else:
            reason = (f"{actor.get('role')} may {action} "
                      f"{record.get('classification')} records")
        allowed = name == "default-allow"
        return {"allowed": allowed, "decision": "allow" if allowed else "deny",
                "reason": reason, "matched_rule": name, "evaluated": evaluated}
    return {"allowed": False, "decision": "deny", "reason": "no rule matched",
            "matched_rule": "default-deny", "evaluated": evaluated}


def explain(actor: Mapping[str, Any], record: Mapping[str, Any], action: str,
            region: str | None = None) -> dict[str, Any]:
    """Return the verdict with actor, record, action, rule, and trace context."""
    verdict = evaluate(actor, record, action, region)
    actor_map = actor if isinstance(actor, Mapping) else {}
    record_map = record if isinstance(record, Mapping) else {}
    return {
        "actor": actor_map.get("id"), "role": actor_map.get("role"),
        "record": record_map.get("id"), "action": action,
        "decision": verdict["decision"], "matched_rule": verdict["matched_rule"],
        "reason": verdict["reason"], "evaluated": verdict["evaluated"],
    }


def redact(actor: Mapping[str, Any], record: Mapping[str, Any]) -> dict[str, Any]:
    """Mask every top-level field whose own classification outranks the actor."""
    if not isinstance(actor, Mapping) or not isinstance(record, Mapping):
        raise TypeError("actor and record must be mappings")
    clearance = ROLE_CLEARANCE.get(actor.get("role"), -1)
    masked = copy.deepcopy(dict(record))
    for key, value in masked.items():
        label = value.get("classification") if isinstance(value, Mapping) else None
        if (isinstance(label, str) and label in CLASSIFICATION_RANK
                and CLASSIFICATION_RANK[label] > clearance):
            masked[key] = MASK
    return masked


DEFAULT_ACCESS_ROLES: dict[str, dict[str, Any]] = {
    "viewer": {"allow": ["records/*:read", "reports/*:read"]},
    "analyst": {
        "parents": ["viewer"],
        "allow": ["records/*:read", "reports/*:read"],
        "deny": ["records/sealed/*:read"],
    },
    "auditor": {"parents": ["viewer"], "allow": ["records/*:read", "audit/*:read"]},
}
DEFAULT_QUOTA_PLANS: dict[str, dict[str, dict[str, Any]]] = {
    "free": {
        "requests": {"window_seconds": 60, "soft_limit": 20, "hard_limit": 50},
        "tokens": {"window_seconds": 60, "soft_limit": 1_000, "hard_limit": 2_000},
    },
    "pro": {
        "requests": {"window_seconds": 60, "soft_limit": 100, "hard_limit": 200},
        "tokens": {"window_seconds": 60, "soft_limit": 10_000, "hard_limit": 20_000},
    },
}
DEFAULT_TENANTS = {"acme": "pro", "globex": "free"}
ALLOWED_PAYLOAD_KEYS = frozenset({
    "clock", "actor", "record", "action", "region", "subject", "resource",
    "access_action", "content_text", "content_config", "tenant", "metric",
    "quota_amount", "quota_usage", "override", "retention_records",
    "redact_actor", "redact_record",
})


def _default_scenario(now: float) -> dict[str, Any]:
    return {
        "clock": now,
        "actor": {"id": "user-ada", "role": "analyst"},
        "record": {"id": "rec-1001", "classification": "confidential"},
        "action": "read",
        "region": "US",
        "subject": "user-ada",
        "resource": "records/rec-1001",
        "access_action": "read",
        "content_text": "Contact ada@example.test or +1 555-010-0199 about support ticket 42.",
        "content_config": None,
        "tenant": "acme",
        "metric": "requests",
        "quota_amount": 10.0,
        "quota_usage": 70.0,
        "override": {
            "override_id": "ovr-acme-peak",
            "tenant": "acme",
            "plan": "*",
            "metric": "requests",
            "soft_limit": 60.0,
            "hard_limit": 180.0,
            "expires_at": now + 3_600.0,
            "reason": "peak campaign window",
        },
        "retention_records": [
            {"id": "rec-1001", "category": "support_ticket",
             "created_at": max(0.0, now - 400.0 * SECONDS_PER_DAY), "legal_hold": False},
            {"id": "rec-1002", "category": "financial_record",
             "created_at": max(0.0, now - 3_000.0 * SECONDS_PER_DAY), "legal_hold": True},
            {"id": "rec-1003", "category": "ephemeral_session",
             "created_at": max(0.0, now - 3_600.0), "legal_hold": False},
        ],
        "redact_actor": {"id": "user-intern", "role": "intern"},
        "redact_record": {
            "id": "rec-1001", "classification": "public",
            "ssn": {"classification": "restricted", "value": "synthetic-value"},
            "team": {"classification": "public", "value": "support"},
        },
    }


def _build_scenario(options: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(options, Mapping):
        raise SystemError("payload must be a mapping")
    unknown = sorted(set(options) - ALLOWED_PAYLOAD_KEYS)
    if unknown:
        raise SystemError(f"unknown payload keys: {', '.join(unknown)}")
    raw_clock = options.get("clock", DEFAULT_CLOCK)
    if isinstance(raw_clock, bool) or not isinstance(raw_clock, (int, float)):
        raise SystemError("clock must be a number")
    now = float(raw_clock)
    if not math.isfinite(now) or now < 0.0:
        raise SystemError("clock must be finite and non-negative")
    scenario = _default_scenario(now)
    if "override" in options:
        if options["override"] is None:
            scenario["override"] = None
        else:
            scenario["override"] = copy.deepcopy(options["override"])
    for key, value in options.items():
        if key in ("clock", "override"):
            continue
        scenario[key] = copy.deepcopy(value)
    if not isinstance(scenario["actor"], Mapping) or not isinstance(scenario["record"], Mapping):
        raise SystemError("actor and record must be mappings")
    if (not isinstance(scenario["redact_actor"], Mapping)
            or not isinstance(scenario["redact_record"], Mapping)):
        raise SystemError("redact_actor and redact_record must be mappings")
    if (scenario["content_config"] is not None
            and not isinstance(scenario["content_config"], Mapping)):
        raise SystemError("content_config must be a mapping or null")
    records = scenario["retention_records"]
    if (isinstance(records, (str, bytes, bytearray))
            or not isinstance(records, Sequence) or len(records) == 0):
        raise SystemError("retention_records must be a non-empty sequence of mappings")
    return scenario


def run_lifecycle(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic five-module policy lifecycle with an injected clock."""
    raw_options = {} if options is None else options
    if not isinstance(raw_options, Mapping):
        raise SystemError("lifecycle options must be a mapping")
    scenario = _build_scenario(raw_options)
    now = float(scenario["clock"])
    clock = lambda: now
    trace: list[dict[str, Any]] = []
    stages: dict[str, dict[str, Any]] = {}
    diagnostics: list[str] = []

    def record(module: str, capability: str, outcome: str,
               result: Mapping[str, Any]) -> None:
        step_reasons = list(result.get("reasons", []))
        reason = result.get("reason") or (step_reasons[0] if step_reasons else "")
        entry = {
            "step": len(trace) + 1, "module": module, "capability": capability,
            "outcome": outcome, "reason": reason,
            "diagnostics": list(result.get("diagnostics", [])),
        }
        trace.append(entry)
        diagnostics.extend(f"{module}.{capability}:{item}"
                           for item in entry["diagnostics"])

    access_policy = AccessPolicy(copy.deepcopy(DEFAULT_ACCESS_ROLES))
    bind = bind_role(access_policy, scenario["subject"], "analyst", "records/*")
    record("example-access-policy", "bind_role", "bound" if bind["added"] else "existing", bind)
    effective = effective_permissions(access_policy, scenario["subject"], scenario["resource"])
    record("example-access-policy", "effective_permissions", "ok", effective)
    access_decision = authorize_action(access_policy, scenario["subject"],
                                       scenario["access_action"], scenario["resource"])
    record("example-access-policy", "authorize_action", access_decision["decision"],
           access_decision)
    access_summary = access_report(access_policy, scenario["subject"], scenario["resource"])
    record("example-access-policy", "access_report", "ok", access_summary)
    stages["example-access-policy"] = {
        "bind": bind, "effective": effective,
        "decision": access_decision, "report": access_summary,
    }

    text = _content_text(scenario["content_text"], "content_text")
    scan = scan_text(text)
    record("example-content-policy", "scan_text", scan["risk"], scan)
    risk = classify_risk(scan)
    record("example-content-policy", "classify_risk", risk["risk"], risk)
    safety = safety_decision(text, scenario["content_config"])
    record("example-content-policy", "safety_decision", safety["decision"], safety)
    sanitized = sanitize_text(text)
    record("example-content-policy", "sanitize_text",
           "changed" if sanitized["changed"] else "unchanged", sanitized)
    stages["example-content-policy"] = {
        "scan": scan, "risk": risk, "decision": safety, "sanitized": sanitized,
    }

    rate_policy = RatePolicy(copy.deepcopy(DEFAULT_QUOTA_PLANS),
                             tenants=dict(DEFAULT_TENANTS), default_plan="free", clock=clock)
    if scenario["override"] is not None:
        applied = apply_override(rate_policy, scenario["override"])
        record("example-rate-policy", "apply_override", "applied", applied)
    else:
        applied = {"applied": False, "override_id": None, "override_count": 0,
                   "reasons": ["no override supplied"],
                   "diagnostics": ["override_skipped"]}
    quota = check_quota(rate_policy, scenario["tenant"], scenario["metric"],
                        scenario["quota_amount"], scenario["quota_usage"], clock)
    record("example-rate-policy", "check_quota", quota["decision"], quota)
    observed = {scenario["metric"]: scenario["quota_usage"] + scenario["quota_amount"]}
    status = quota_status(rate_policy, scenario["tenant"], observed, clock)
    status_outcome = (
        "hard-exceeded" if status["any_hard_exceeded"]
        else "soft-exceeded" if status["any_soft_exceeded"] else "ok"
    )
    record("example-rate-policy", "quota_status", status_outcome, status)
    report = policy_report(rate_policy, clock, tenant=scenario["tenant"], usage=observed)
    record("example-rate-policy", "policy_report", "ok", report)
    stages["example-rate-policy"] = {
        "applied": applied, "decision": quota, "status": status, "report": report,
    }

    records = copy.deepcopy(list(scenario["retention_records"]))
    primary = records[0]
    classified = classify_record(primary)
    record("example-retention-policy", "classify_record", classified["category"], classified)
    deadline = retention_deadline(primary, clock)
    record("example-retention-policy", "retention_deadline", deadline["status"], deadline)
    disposal = assess_disposal(primary, clock)
    record("example-retention-policy", "assess_disposal", disposal["decision"], disposal)
    audit = audit_retention(records, clock)
    record("example-retention-policy", "audit_retention", "ok", audit)
    stages["example-retention-policy"] = {
        "classification": classified, "deadline": deadline,
        "disposal": disposal, "audit": audit,
    }

    verdict = evaluate(scenario["actor"], scenario["record"],
                       scenario["action"], scenario["region"])
    record("example-policy", "evaluate", verdict["decision"], verdict)
    explained = explain(scenario["actor"], scenario["record"],
                        scenario["action"], scenario["region"])
    record("example-policy", "explain", explained["decision"], explained)
    masked = redact(scenario["redact_actor"], scenario["redact_record"])
    redaction_report = {
        "masked": masked,
        "reasons": ["redaction completed"],
        "diagnostics": ["redaction:applied"
                        if masked != scenario["redact_record"] else "redaction:noop"],
    }
    record("example-policy", "redact", "ok", redaction_report)
    stages["example-policy"] = {
        "verdict": verdict, "explanation": explained,
        "masked": masked, "redact_actor": scenario["redact_actor"],
    }

    allowed = bool(access_decision["allowed"] and safety["allowed"]
                   and quota["allowed"] and verdict["allowed"])
    verdict_label = "allow" if allowed else "deny"
    reasons = [
        f"access: {access_decision['reason']}",
        f"content: {safety['reasons'][0]}",
        f"rate: {quota['reason']}",
        f"retention: {disposal['reasons'][0]}",
        f"policy: {verdict['reason']}",
    ]
    diagnostics.append(f"verdict:{verdict_label}")
    diagnostics.append(
        "redaction:required" if safety["requires_redaction"] else "redaction:not_required"
    )
    return {
        "status": "ok", "clock": now, "order": list(MODULES),
        "verdict": verdict_label,
        "redaction_required": bool(safety["requires_redaction"]),
        "stages": stages, "trace": trace, "reasons": reasons,
        "diagnostics": diagnostics, "errors": [],
    }


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode,
        "modules": list(report.modules), "order": list(report.order),
        "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors, "warnings": warnings,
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
    options = dict(payload or {})
    unknown = sorted(set(options) - ALLOWED_PAYLOAD_KEYS)
    if unknown:
        result["status"] = "error"
        result["reason"] = "unknown payload keys"
        result["errors"] = errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]
        return result
    try:
        lifecycle = run_lifecycle(options)
    except (TypeError, ValueError) as exc:
        result["status"] = "error"
        result["reason"] = "invalid demo scenario"
        result["errors"] = errors + [f"INVALID_SCENARIO: {exc}"]
        return result
    result["result"] = lifecycle
    result["trace"] = lifecycle["trace"]
    result["verdict"] = lifecycle["verdict"]
    result["status"] = "ok" if lifecycle["verdict"] == "allow" else "denied"
    if lifecycle["verdict"] != "allow":
        result["reason"] = "policy lifecycle denied the request"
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
verdict: allow
module_count: 5
```

```python
def test_policy_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-access-policy",
        "example-content-policy",
        "example-rate-policy",
        "example-retention-policy",
        "example-policy",
    )
    assert len(report.order) == 5
    assert len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert "orchestrate" in report.capabilities
    assert len(set(MODULE_CAPABILITIES)) == len(MODULE_CAPABILITIES)


def test_registry_validation_errors():
    duplicate = MODULE_SPECS + (MODULE_SPECS[0],)
    codes = {item.code for item in validate_registry(duplicate)}
    assert "DUPLICATE_MODULE_ID" in codes
    conflict = MODULE_SPECS + (ModuleSpec(
        id="example-extra", name="Extra", contract="x", enforcement_point="y",
        guarantees=("g",), capabilities=("evaluate",), inputs=("i",), outputs=("o",)),)
    codes = {item.code for item in validate_registry(conflict)}
    assert "CAPABILITY_CONFLICT" in codes
    local = (ModuleSpec("a", "A", "x", "y", ("g",), ("c", "c"), ("i",), ("o",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {item.code for item in validate_registry(local)}
    unknown = (ModuleSpec(
        id="bad", name="Bad", contract="x", enforcement_point="y",
        guarantees=("g",), capabilities=("c1",), inputs=("i",), outputs=("o",),
        requires=("missing",)),)
    assert "UNKNOWN_REQUIREMENT" in {item.code for item in validate_registry(unknown)}
    own = (ModuleSpec(
        id="self", name="S", contract="x", enforcement_point="y",
        guarantees=("g",), capabilities=("c2",), inputs=("i",), outputs=("o",),
        requires=("self",)),)
    assert "SELF_REQUIREMENT" in {item.code for item in validate_registry(own)}
    empty = (ModuleSpec("blank", "", "", "", (), (), (), ()),)
    empty_codes = {item.code for item in validate_registry(empty)}
    assert {"EMPTY_MODULE_NAME", "EMPTY_CONTRACT", "EMPTY_ENFORCEMENT_POINT",
            "MISSING_GUARANTEES", "EMPTY_INPUTS", "EMPTY_OUTPUTS",
            "EMPTY_CAPABILITIES"} <= empty_codes


def test_graph_cycle_and_edge_errors():
    a = ModuleSpec("a", "A", "c", "e", ("g",), ("a1",), ("i",), ("o",), requires=("b",))
    b = ModuleSpec("b", "B", "c", "e", ("g",), ("b1",), ("i",), ("o",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(item.code == "MODULE_CYCLE" for item in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {item.code for item in report.diagnostics}
    assert not report.ok
    assert {"DANGLING_EDGE_TARGET", "MODULE_CYCLE"} <= codes
    edge_codes = {item.code for item in validate_edges(
        (("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    source_codes = {item.code for item in validate_edges((("missing", "a"),), ("a",))}
    assert "DANGLING_EDGE_SOURCE" in source_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["inventory"]["count"] == 5
    ownership = validated["inventory"]["capabilities"]
    assert ownership["evaluate"] == ["example-policy"]
    assert ownership["scan_text"] == ["example-content-policy"]
    assert ownership["check_quota"] == ["example-rate-policy"]
    assert ownership["classify_record"] == ["example-retention-policy"]
    assert ownership["bind_role"] == ["example-access-policy"]
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["modules"]] == list(MODULES)
    assert all(item["enforcement_point"] for item in inv["inventory"]["modules"])
    assert all(item["guarantees"] for item in inv["inventory"]["modules"])


def test_demo_lifecycle_default_path():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["verdict"] == "allow"
    assert result["result"]["verdict"] == "allow"
    stages = result["result"]["stages"]
    assert stages["example-access-policy"]["decision"]["allowed"] is True
    assert stages["example-content-policy"]["decision"]["decision"] == "redact"
    assert stages["example-content-policy"]["decision"]["requires_redaction"] is True
    assert stages["example-rate-policy"]["decision"]["override_id"] == "ovr-acme-peak"
    assert stages["example-rate-policy"]["decision"]["decision"] == "allow"
    assert stages["example-rate-policy"]["decision"]["warning"]
    assert stages["example-retention-policy"]["disposal"]["decision"] == "dispose"
    assert stages["example-retention-policy"]["audit"]["decision_counts"] == {
        "retain": 1, "hold": 1, "dispose": 1, "review": 0,
    }
    assert stages["example-policy"]["verdict"]["matched_rule"] == "default-allow"
    assert stages["example-policy"]["masked"]["ssn"] == MASK
    assert result["result"]["clock"] == DEFAULT_CLOCK
    seen_modules = []
    for entry in result["trace"]:
        if entry["module"] not in seen_modules:
            seen_modules.append(entry["module"])
    assert seen_modules == list(MODULES)
    assert all(entry["reason"] for entry in result["trace"])
    assert run_system("demo") == run_system("demo")


def test_demo_denials_and_custom_clock():
    content_denied = run_system("demo", {
        "content_text": "credential tok_live_ABC12345efgh must not leak",
    })
    assert content_denied["status"] == "denied"
    assert content_denied["result"]["stages"]["example-content-policy"]["decision"]["decision"] == "deny"
    rate_denied = run_system("demo", {"quota_usage": 500.0, "quota_amount": 50.0})
    assert rate_denied["status"] == "denied"
    assert rate_denied["result"]["stages"]["example-rate-policy"]["decision"]["matched_rule"] == "override-hard-limit"
    access_denied = run_system("demo", {"resource": "records/sealed/42"})
    assert access_denied["status"] == "denied"
    assert access_denied["result"]["stages"]["example-access-policy"]["decision"]["matched_rule"] == (
        "analyst:records/sealed/*:read"
    )
    policy_denied = run_system("demo", {
        "actor": {"id": "user-intern", "role": "intern"},
        "record": {"id": "rec-1001", "classification": "restricted"},
    })
    assert policy_denied["status"] == "denied"
    assert policy_denied["result"]["stages"]["example-policy"]["verdict"]["matched_rule"] == (
        "clearance-insufficient"
    )
    custom = run_system("demo", {
        "clock": 1_750_000_000.0,
        "retention_records": [
            {"id": "r-old", "category": "operational_log",
             "created_at": 1_750_000_000.0 - 31.0 * SECONDS_PER_DAY, "legal_hold": False},
            {"id": "r-new", "category": "operational_log",
             "created_at": 1_750_000_000.0 - 10.0, "legal_hold": False},
        ],
        "override": None,
    })
    assert custom["status"] == "ok"
    assert custom["result"]["clock"] == 1_750_000_000.0
    audit = custom["result"]["stages"]["example-retention-policy"]["audit"]
    assert audit["decision_counts"]["dispose"] == 1
    assert audit["decision_counts"]["retain"] == 1
    assert custom["result"]["stages"]["example-rate-policy"]["applied"]["applied"] is False


def test_demo_payload_validation_and_determinism():
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    assert "INVALID_PAYLOAD" in bad_payload["errors"][0]
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "INVALID_PAYLOAD" in bad_keys["errors"][0]
    for bad_clock in (-1.0, "now", True, float("inf")):
        invalid_clock = run_system("demo", {"clock": bad_clock})
        assert invalid_clock["status"] == "error"
        assert "INVALID_SCENARIO" in invalid_clock["errors"][0]
    bad_records = run_system("demo", {"retention_records": "none"})
    assert bad_records["status"] == "error"
    assert "INVALID_SCENARIO" in bad_records["errors"][0]
    bad_config = run_system("demo", {"content_config": {"redact_at": "severe"}})
    assert bad_config["status"] == "error"
    bad_actor = run_system("demo", {"actor": ["not", "a", "mapping"]})
    assert bad_actor["status"] == "error"
    assert run_system("demo", {"clock": 1_700_000_000.0}) == run_system("demo")


def test_reference_access_handler():
    policy = AccessPolicy(DEFAULT_ACCESS_ROLES)
    first = bind_role(policy, "user-ada", "analyst", "records/*")
    again = bind_role(policy, "user-ada", "analyst", "records/*")
    assert first["added"] is True and again["added"] is False
    allowed = authorize_action(policy, "user-ada", "read", "records/rec-1001")
    assert allowed["allowed"] is True and allowed["matched_rule"] == "analyst:records/*:read"
    denied = authorize_action(policy, "user-ada", "read", "records/sealed/1")
    assert denied["allowed"] is False and "deny_overrides_allow" in denied["diagnostics"]
    unbound = authorize_action(policy, "nobody", "read", "records/rec-1001")
    assert unbound["matched_rule"] == "default-deny"
    permissions = effective_permissions(policy, "user-ada", "records/rec-1001")
    assert permissions["roles"] == ["analyst", "viewer"]
    assert access_report(policy)["kind"] == "policy"
    assert access_report(policy, "user-ada", "records/rec-1001")["kind"] == "subject"


def test_reference_content_handler():
    text = "Email ada@example.test and card 9999 8888 7777 6666."
    scan = scan_text(text)
    assert scan["has_pii"] is True and scan["has_financial"] is True
    assert scan["risk"] == "high"
    serialized = repr(scan)
    assert "ada@example.test" not in serialized and "9999 8888 7777 6666" not in serialized
    assert classify_risk(scan)["risk"] == "high"
    decision = safety_decision(text)
    assert decision["decision"] == "redact" and decision["requires_redaction"] is True
    assert "ada@example.test" not in decision["sanitized_text"]
    strict = safety_decision("token tok_live_ABC12345efgh", {"redact_at": "low", "deny_at": "high"})
    assert strict["decision"] == "deny" and strict["allowed"] is False
    masked = sanitize_text(text, "[MASK]")
    assert masked["replacement_count"] == 2 and "[MASK]" in masked["sanitized_text"]
    assert scan_text("plain status note")["finding_count"] == 0


def test_reference_rate_handler():
    clock = [120.0]
    policy = RatePolicy(copy.deepcopy(DEFAULT_QUOTA_PLANS),
                        tenants=dict(DEFAULT_TENANTS), clock=lambda: clock[0])
    soft = check_quota(policy, "acme", "requests", 10.0, 95.0)
    assert soft["allowed"] is True and soft["matched_rule"] == "soft-limit"
    hard = check_quota(policy, "acme", "requests", 201.0, 0.0)
    assert hard["allowed"] is False and hard["matched_rule"] == "hard-limit"
    unknown = check_quota(policy, "acme", "bandwidth", 1.0)
    assert unknown["matched_rule"] == "unknown-metric"
    apply_override(policy, {
        "override_id": "ovr-1", "tenant": "acme", "metric": "requests",
        "soft_limit": 60.0, "hard_limit": 180.0, "expires_at": 600.0, "reason": "peak",
    })
    tightened = check_quota(policy, "acme", "requests", 10.0, 70.0)
    assert tightened["matched_rule"] == "override-soft-limit"
    assert tightened["override_id"] == "ovr-1"
    status = quota_status(policy, "acme", {"requests": 190.0})
    assert status["any_hard_exceeded"] is True
    report = policy_report(policy, tenant="acme")
    assert report["override_count"] == 1 and report["active_override_count"] == 1
    clock[0] = 600.0
    expired = check_quota(policy, "acme", "requests", 10.0, 70.0)
    assert expired["override_applied"] is False
    assert policy_report(policy)["expired_override_count"] == 1


def test_reference_retention_handler():
    now = [1_700_000_000.0]
    clock = lambda: now[0]
    classified = classify_record({"id": "r-1", "category": "Support-Ticket"})
    assert classified["category"] == "support_ticket" and classified["known"] is True
    assert classify_record({"id": "r-x", "category": "unsorted_scan"})["disposal_action"] == "review"
    record = {
        "id": "r-old", "category": "support_ticket",
        "created_at": now[0] - 400.0 * SECONDS_PER_DAY, "legal_hold": False,
    }
    deadline = retention_deadline(record, clock)
    assert deadline["status"] == "expired" and deadline["expired"] is True
    disposal = assess_disposal(record, clock)
    assert disposal["decision"] == "dispose" and disposal["action"] == "anonymize"
    held = assess_disposal({**record, "legal_hold": True}, clock)
    assert held["decision"] == "hold" and held["eligible"] is False
    future = assess_disposal({**record, "created_at": now[0] + 10.0}, clock)
    assert future["decision"] == "review"
    audit = audit_retention([record, {**record, "id": "r-hold", "legal_hold": True},
                             {"id": "r-new", "category": "ephemeral_session",
                              "created_at": now[0] - 10.0}], clock)
    assert audit["eligible_count"] == 1 and audit["held_count"] == 1
    assert audit["decision_counts"]["retain"] == 1
    assert audit["invalid_count"] == 0


def test_reference_data_access_handler():
    analyst = {"id": "u-1", "role": "analyst"}
    record = {"id": "r-1", "classification": "confidential"}
    allowed = evaluate(analyst, record, "read", "US")
    assert allowed["allowed"] is True and allowed["matched_rule"] == "default-allow"
    assert "invalid-region" == evaluate(analyst, record, "read", "USA")["matched_rule"]
    assert evaluate(analyst, record, "delete")["matched_rule"] == "no-delete"
    contractor = {"id": "u-2", "role": "contractor"}
    assert evaluate(contractor, {"id": "r", "classification": "public"},
                    "export")["matched_rule"] == "export-restricted"
    assert evaluate({"id": "u-3", "role": "intern"},
                    {"id": "r", "classification": "internal"},
                    "read")["matched_rule"] == "clearance-insufficient"
    explained = explain(analyst, record, "read")
    assert explained["actor"] == "u-1" and explained["evaluated"][-1] == "default-allow"
    source = {
        "id": "r-1", "classification": "public", "name": "Ada",
        "ssn": {"classification": "restricted", "value": "stored-value"},
        "team": {"classification": "public", "value": "support"},
    }
    masked = redact({"id": "u-4", "role": "intern"}, source)
    assert masked["ssn"] == MASK
    assert masked["team"] == {"classification": "public", "value": "support"}
    assert source["ssn"]["value"] == "stored-value"
```

## Examples

```python
result = run_system("demo")
print(result["status"], result["verdict"], len(result["modules"]), len(result["trace"]))
print(result["result"]["stages"]["example-content-policy"]["decision"]["decision"])
denied = run_system("demo", {"content_text": "credential tok_live_ABC12345efgh"})
print(denied["status"], denied["result"]["stages"]["example-content-policy"]["decision"]["decision"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five policy modules and declares every dependency in frontmatter.
- Registry ids, names, and capability ownership match the five composed modules exactly.
- Duplicate ids, duplicate local capabilities, capability conflicts, empty metadata, unknown or
  self requirements, dangling or self edges, duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and matches
  `access-policy -> content-policy -> rate-policy -> retention-policy -> policy`.
- Demo runs every module capability with an injected clock and returns explainable reasons,
  structured stages, diagnostics, and an ordered trace.
- All modes are deterministic, stdlib-only, offline, and free of filesystem writes and real secrets.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique across modules |
| Empty metadata field | `EMPTY_*` / `MISSING_GUARANTEES` | Fill in names, contracts, guarantees, inputs, outputs |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Declare the module or remove the cycle |
| Dangling edge | `DANGLING_EDGE_SOURCE` / `DANGLING_EDGE_TARGET` | Reference declared module ids only |
| Self or duplicate edge | `SELF_EDGE` / `DUPLICATE_EDGE` | Remove redundant or looping edges |
| Dependency cycle | `MODULE_CYCLE` | Remove the back edge that closes the cycle |
| Invalid mode | `SystemError` | Use `demo`, `inventory`, or `validate` |
| Invalid payload or scenario | `INVALID_PAYLOAD` / `INVALID_SCENARIO` | Provide supported keys and valid envelopes |
| Policy denial in demo | `status: denied` | Inspect stage reasons and trace before retrying |

## Quick Reference

- `MODULES`: policy module ids in registry order.
- `MODULE_SPECS`: contracts, enforcement points, guarantees, capabilities, inputs, outputs, requirements.
- `EDGES`: directed lifecycle edges for the policy evaluation chain.
- `validate_registry()`: id, metadata, capability ownership, and requirement checks.
- `validate_edges()`: dangling, self, and duplicate edge checks.
- `validate_composition()`: registry, edge, and ordering validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: structured metadata and capability ownership report.
- `run_lifecycle(options)`: deterministic five-module lifecycle with reference handlers.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Role Based Access Policy](./modules/access-policy.mam)
- [Content Safety Policy](./modules/content-policy.mam)
- [Rate and Quota Policy](./modules/rate-policy.mam)
- [Data Retention Policy](./modules/retention-policy.mam)
- [Data Access Policy](./modules/policy.mam)

## References

- [policy README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
