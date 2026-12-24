---
# MAM Metadata
id: examples-contract
name: Contract System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes four API contracts — schema evolution, webhook delivery, idempotency
  keys, and cursor pagination — into one validated contract family with registry
  metadata, graph checks, inventory reporting, and a deterministic compatibility
  audit across producer and consumer versions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - contract
  - api

dependencies:
  - name: example-contract
    version: ">=2.0.0"
  - name: example-idempotency-contract
    version: ">=2.0.0"
  - name: example-webhook-contract
    version: ">=2.0.0"
  - name: example-schema-evolution-contract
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

# Contract System

## Purpose

The Contract System is the composition root for the `contract` example folder. Contracts are
agreements, not implementations, so this system composes four independent API agreements into one
auditable contract family: Schema Evolution defines how payload shapes change across versions,
Webhook Delivery defines event envelopes and retry obligations, Idempotency Keys define safe write
retries, and Cursor Pagination defines list traversal and compatibility windows.

The system validates the registry before auditing anything: unique contract ids, unique capability
ownership, required guarantees and compatibility metadata, known requirements, and an acyclic
composition graph. It then answers two operational questions deterministically: what the contract
family contains (`inventory`) and whether a producer/consumer version pair is compatible for every
contract in the family (`demo`/compatibility audit).

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options with producer_version and consumer_version |
| producer_version | string | No | Semantic version of the producer; defaults to 2.0.0 |
| consumer_version | string | No | Semantic version of the consumer; defaults to 1.4.2 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when the composition and audit succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared contract ids in registry order |
| order | list | Deterministic dependency-respecting contract order |
| capabilities | list | Sorted union of contract and system capabilities |
| edges | list | Directed composition edges between contracts |
| dependencies | object | Declared composition requirements per contract |
| diagnostics | list | Structured validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| inventory | object | Contract metadata, guarantees, and capability ownership |
| audit | object | Compatibility matrix and overall verdict for demo mode |
| trace | list | Ordered audit steps recorded in demo mode |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-schema-evolution-contract` | Schema Evolution Contract | Field and version compatibility across schema changes | `validate_schema`, `classify_change`, `assess_evolution`, `migration_plan` |
| `example-webhook-contract` | Webhook Delivery Contract | Event envelopes, signatures, retries, and acknowledgements | `build_event`, `verify_event`, `delivery_schedule`, `assess_delivery` |
| `example-idempotency-contract` | Idempotency Key Contract | Safe retries and response replay for write operations | `validate_key`, `claim_request`, `complete_request`, `replay_request` |
| `example-contract` | Cursor Pagination Contract | Page envelopes, opaque cursors, and compatibility windows | `build_page`, `validate_cursor`, `assess_compatibility` |

## Capabilities

### compose

Assemble the four contract descriptors with guarantees, compatibility windows, breaking-change
policies, required inputs and outputs, and explicit composition ordering.

### inventory

Report contract count, ordering, guarantees, compatibility metadata, breaking-change policies,
and unique capability ownership as a structured inventory.

### orchestrate

Run a deterministic producer/consumer compatibility audit across every contract in the family and
record per-contract reasons plus an overall verdict in the trace.

### validate

Check the registry and composition graph for duplicate ids, duplicate capability ownership, empty
metadata, unknown requirements, dangling edges, self edges, duplicate edges, and cycles.

## Rules

- Every contract id must be unique, stable, and non-empty.
- Every capability must have exactly one owning contract across the family.
- Every contract must declare a valid semantic version, published majors, a non-negative
  compatibility window, at least one guarantee, and a breaking-change policy.
- Requirements and edges must reference declared contract ids, never unknown ids.
- The composition graph must be acyclic and ordered deterministically.
- A consumer may never be ahead of its producer major.
- A consumer major may be at most the contract's compatibility window behind the producer.
- Both producer and consumer majors must be published majors for the contract.
- Invalid versions, payload shapes, or modes produce structured errors, never partial results.
- Every mode is deterministic, offline, and free of network or filesystem side effects.

## Workflow

```mermaid
flowchart LR
    Schema[Schema Evolution] --> Webhook[Webhook Delivery]
    Webhook --> Idem[Idempotency Keys]
    Idem --> Page[Cursor Pagination]
    Page --> Audit[Compatibility Audit]
    Audit --> Report[System Report]
```

## Python

```python
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_PRODUCER = "2.0.0"
DEFAULT_CONSUMER = "1.4.2"


class SystemError(ValueError):
    """Raised when system input, version, or mode violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or audit diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-contract"

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ContractSpec:
    """Declarative contract agreement metadata for one composed module."""

    id: str
    name: str
    contract_version: str
    published_majors: tuple[int, ...]
    compatibility_window: int
    guarantees: tuple[str, ...]
    compatibility_policy: str
    breaking_change_policy: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


CONTRACTS: tuple[ContractSpec, ...] = (
    ContractSpec(
        id="example-schema-evolution-contract",
        name="Schema Evolution Contract",
        contract_version="2.0.0",
        published_majors=(1, 2),
        compatibility_window=1,
        guarantees=(
            "Field tags, types, and requiredness change only through reviewed schema versions",
            "Consumers can ignore unknown optional fields and keep reading records",
            "Breaking changes require a new major and a migration window",
        ),
        compatibility_policy="Consumer major must be published and at most one major behind",
        breaking_change_policy="Removal, rename, or type narrowing requires a new major",
        capabilities=("validate_schema", "classify_change", "assess_evolution", "migration_plan"),
        inputs=("schema", "proposed_schema"),
        outputs=("valid", "change_class", "compatible", "migration_steps"),
        requires=(),
    ),
    ContractSpec(
        id="example-webhook-contract",
        name="Webhook Delivery Contract",
        contract_version="2.0.0",
        published_majors=(1, 2),
        compatibility_window=1,
        guarantees=(
            "Every event has a stable id, type, version, timestamp, and signed payload",
            "Consumers verify signatures and timestamps before processing",
            "Delivery is at-least-once with deterministic retry scheduling and deduplication",
        ),
        compatibility_policy="Event envelope major versions stay compatible for one major",
        breaking_change_policy="Envelope key removal or signature change requires a new major",
        capabilities=("build_event", "verify_event", "delivery_schedule", "assess_delivery"),
        inputs=("event", "secret", "clock", "delivery_attempt"),
        outputs=("envelope", "verified", "schedule", "delivery_status"),
        requires=("example-schema-evolution-contract",),
    ),
    ContractSpec(
        id="example-idempotency-contract",
        name="Idempotency Key Contract",
        contract_version="2.0.0",
        published_majors=(1, 2),
        compatibility_window=1,
        guarantees=(
            "A key is scoped to an operation and binds one request fingerprint",
            "Same key with same fingerprint replays the original response",
            "Same key with a different fingerprint is a conflict, never a replay",
        ),
        compatibility_policy="Producer and consumer major versions interoperate within one major",
        breaking_change_policy="Changing key scope, fingerprint rules, or replay shape needs a major",
        capabilities=("validate_key", "claim_request", "complete_request", "replay_request"),
        inputs=("key", "method", "path", "body", "ttl", "clock"),
        outputs=("valid", "claimed", "response", "replayed", "expires_at"),
        requires=("example-webhook-contract",),
    ),
    ContractSpec(
        id="example-contract",
        name="Cursor Pagination Contract",
        contract_version="2.0.0",
        published_majors=(1, 2),
        compatibility_window=1,
        guarantees=(
            "A page contains contract, data, next_cursor, and has_more keys exactly",
            "has_more is true if and only if next_cursor is a non-null string",
            "Cursors are opaque, URL-safe, validated before use, and resume exactly",
        ),
        compatibility_policy="A consumer may be at most one major behind its producer",
        breaking_change_policy="Key removal, type narrowing, or cursor encoding change requires a major",
        capabilities=("build_page", "validate_cursor", "assess_compatibility"),
        inputs=("items", "next_offset", "limit", "cursor", "versions"),
        outputs=("page", "valid", "compatible", "reasons"),
        requires=("example-idempotency-contract",),
    ),
)

MODULES = tuple(contract.id for contract in CONTRACTS)
EDGES = tuple((contract.requires[0], contract.id)
              for contract in CONTRACTS if contract.requires)
CONTRACT_CAPABILITIES = tuple(sorted({
    capability for contract in CONTRACTS for capability in contract.capabilities
}))
CAPABILITIES = tuple(sorted(set(CONTRACT_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated contract composition."""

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


def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse MAJOR.MINOR.PATCH with non-negative integers."""
    if not isinstance(version, str):
        raise SystemError("version must be a string in MAJOR.MINOR.PATCH form")
    parts = version.strip().split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise SystemError(f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    major, minor, patch = (int(part) for part in parts)
    return major, minor, patch


def validate_registry(contracts: Sequence[ContractSpec] = CONTRACTS) -> list[Diagnostic]:
    """Validate contract ids, capabilities, versions, guarantees, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for contract in contracts:
        if not contract.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT_ID",
                                           "contract id must be non-empty"))
            continue
        if contract.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_CONTRACT_ID",
                                           f"contract id {contract.id!r} is duplicated", contract.id))
        seen_ids.add(contract.id)
        if not contract.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT_NAME",
                                           f"contract {contract.id!r} must have a name", contract.id))
        try:
            major, _, _ = parse_version(contract.contract_version)
        except SystemError as exc:
            diagnostics.append(Diagnostic("error", "INVALID_CONTRACT_VERSION",
                                           f"contract {contract.id!r}: {exc}", contract.id))
        else:
            if major not in contract.published_majors:
                diagnostics.append(Diagnostic(
                    "error", "UNPUBLISHED_MAJOR",
                    f"contract {contract.id!r} version major {major} is not in published_majors",
                    contract.id,
                ))
        if not contract.published_majors or any(
                not isinstance(item, int) or isinstance(item, bool) or item < 0
                for item in contract.published_majors):
            diagnostics.append(Diagnostic("error", "INVALID_PUBLISHED_MAJORS",
                                           f"contract {contract.id!r} has invalid published majors",
                                           contract.id))
        if (not isinstance(contract.compatibility_window, int)
                or isinstance(contract.compatibility_window, bool)
                or contract.compatibility_window < 0):
            diagnostics.append(Diagnostic("error", "INVALID_COMPATIBILITY_WINDOW",
                                           f"contract {contract.id!r} has invalid compatibility window",
                                           contract.id))
        if not contract.guarantees or any(not item.strip() for item in contract.guarantees):
            diagnostics.append(Diagnostic("error", "MISSING_GUARANTEES",
                                           f"contract {contract.id!r} must declare guarantees", contract.id))
        if not contract.compatibility_policy.strip():
            diagnostics.append(Diagnostic("error", "MISSING_COMPATIBILITY_POLICY",
                                           f"contract {contract.id!r} must declare compatibility policy",
                                           contract.id))
        if not contract.breaking_change_policy.strip():
            diagnostics.append(Diagnostic("error", "MISSING_BREAKING_POLICY",
                                           f"contract {contract.id!r} must declare breaking-change policy",
                                           contract.id))
        if not contract.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"contract {contract.id!r} must declare capabilities", contract.id))
        if len(set(contract.capabilities)) != len(contract.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                           f"contract {contract.id!r} repeats a capability", contract.id))
        for capability in contract.capabilities:
            owner = owners.get(capability)
            if owner is not None and owner != contract.id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} is owned by both {owner!r} and {contract.id!r}",
                    contract.id,
                ))
            else:
                owners[capability] = contract.id
    known = {contract.id for contract in contracts}
    for contract in contracts:
        for requirement in contract.requires:
            if requirement == contract.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"contract {contract.id!r} cannot require itself", contract.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"contract {contract.id!r} requires unknown {requirement!r}",
                                               contract.id))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]],
                   known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known contract ids."""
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


def _adjacency(contracts: Sequence[ContractSpec]) -> dict[str, set[str]]:
    known = {contract.id for contract in contracts}
    adjacency: dict[str, set[str]] = {contract.id: set() for contract in contracts}
    for contract in contracts:
        for requirement in contract.requires:
            if requirement in known and requirement != contract.id:
                adjacency.setdefault(requirement, set()).add(contract.id)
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


def topological_order(contracts: Sequence[ContractSpec] = CONTRACTS
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(contracts)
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
        diagnostics.append(Diagnostic("error", "CONTRACT_CYCLE",
                                       f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_CONTRACT",
                                           f"contract {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(contracts: Sequence[ContractSpec] = CONTRACTS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete contract family composition."""
    diagnostics = validate_registry(contracts)
    diagnostics.extend(validate_edges(edges, [contract.id for contract in contracts]))
    cycle = _find_cycle(_adjacency(contracts))
    if cycle is not None:
        diagnostics.append(Diagnostic("error", "CONTRACT_CYCLE",
                                       f"composition graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_diagnostics = topological_order(contracts)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for contract in contracts for capability in contract.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    dependencies = {contract.id: tuple(contract.requires) for contract in contracts}
    return CompositionReport(
        status=status,
        modules=tuple(contract.id for contract in contracts),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(contracts: Sequence[ContractSpec] = CONTRACTS) -> dict[str, Any]:
    """Return a structured inventory of contract metadata and ownership."""
    ownership: dict[str, list[str]] = {}
    for contract in contracts:
        for capability in contract.capabilities:
            ownership.setdefault(capability, []).append(contract.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(contracts)
    return {
        "count": len(contracts),
        "order": list(order),
        "contracts": [
            {
                "id": contract.id,
                "name": contract.name,
                "contract_version": contract.contract_version,
                "published_majors": list(contract.published_majors),
                "compatibility_window": contract.compatibility_window,
                "guarantees": list(contract.guarantees),
                "compatibility_policy": contract.compatibility_policy,
                "breaking_change_policy": contract.breaking_change_policy,
                "capabilities": list(contract.capabilities),
                "inputs": list(contract.inputs),
                "outputs": list(contract.outputs),
                "requires": list(contract.requires),
            }
            for contract in contracts
        ],
        "capabilities": dict(sorted(ownership.items())),
    }


def assess_contract(contract: ContractSpec, producer_version: str,
                    consumer_version: str) -> dict[str, Any]:
    """Assess producer/consumer compatibility for one contract."""
    reasons: list[str] = []
    errors: list[str] = []
    try:
        producer_major, _, _ = parse_version(producer_version)
        consumer_major, _, _ = parse_version(consumer_version)
    except SystemError as exc:
        errors.append(str(exc))
        return {"contract": contract.id, "compatible": False, "reasons": [],
                "errors": errors}
    if producer_major not in contract.published_majors:
        errors.append(f"producer major {producer_major} is not published")
    if consumer_major not in contract.published_majors:
        errors.append(f"consumer major {consumer_major} is not published")
    if consumer_major > producer_major:
        errors.append("consumer major is ahead of producer major")
    gap = producer_major - consumer_major
    if gap > contract.compatibility_window:
        errors.append(
            f"consumer major {consumer_major} is {gap} majors behind; "
            f"window is {contract.compatibility_window}"
        )
    if not errors:
        reasons.append(
            f"consumer {consumer_version} is compatible with producer {producer_version}"
        )
        if consumer_major != producer_major:
            reasons.append(
                f"major {consumer_major} is within the {contract.compatibility_window}-major window"
            )
    return {
        "contract": contract.id,
        "compatible": not errors,
        "producer_major": producer_major,
        "consumer_major": consumer_major,
        "reasons": reasons,
        "errors": errors,
    }


def audit_family(producer_version: str = "2.0.0",
                 consumer_version: str = "1.4.2") -> dict[str, Any]:
    """Audit producer/consumer compatibility across every composed contract."""
    parse_version(producer_version)
    parse_version(consumer_version)
    matrix: list[dict[str, Any]] = []
    trace: list[dict[str, Any]] = []
    errors: list[str] = []
    for position, contract in enumerate(CONTRACTS, start=1):
        item = assess_contract(contract, producer_version, consumer_version)
        matrix.append(item)
        trace.append({"step": position, "contract": contract.id,
                      "compatible": item["compatible"]})
        for message in item["errors"]:
            errors.append(f"{contract.id}: {message}")
    return {
        "compatible": not errors,
        "producer_version": producer_version,
        "consumer_version": consumer_version,
        "matrix": matrix,
        "trace": trace,
        "errors": errors,
    }


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo audit mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status,
        "mode": mode,
        "modules": list(report.modules),
        "order": list(report.order),
        "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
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
    options = dict(payload or {})
    allowed = {"producer_version", "consumer_version"}
    unknown = sorted(set(options) - allowed)
    if unknown:
        result["status"] = "error"
        result["reason"] = "unknown payload keys"
        result["errors"] = errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]
        return result
    producer = options.get("producer_version", DEFAULT_PRODUCER)
    consumer = options.get("consumer_version", DEFAULT_CONSUMER)
    try:
        audit = audit_family(producer, consumer)
    except SystemError as exc:
        result["status"] = "error"
        result["reason"] = "invalid version"
        result["errors"] = errors + [f"INVALID_VERSION: {exc}"]
        return result
    result["audit"] = audit
    result["trace"] = audit["trace"]
    if not audit["compatible"]:
        result["status"] = "error"
        result["reason"] = "incompatible contract versions"
        result["errors"] = errors + audit["errors"]
    return result
```

## Tests

### Input

```yaml
mode: demo
producer_version: "2.0.0"
consumer_version: "1.4.2"
```

### Expected

```yaml
status: ok
compatible: true
module_count: 4
```

```python
def test_contract_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-schema-evolution-contract",
        "example-webhook-contract",
        "example-idempotency-contract",
        "example-contract",
    )
    assert len(report.order) == 4
    assert set(CONTRACT_CAPABILITIES) <= set(report.capabilities)
    assert "orchestrate" in report.capabilities
    assert len(report.edges) == 3


def test_registry_validation_errors():
    duplicate = CONTRACTS + (CONTRACTS[0],)
    codes = {d.code for d in validate_registry(duplicate)}
    assert "DUPLICATE_CONTRACT_ID" in codes
    conflict = CONTRACTS + (ContractSpec(
        id="example-extra", name="Extra", contract_version="2.0.0",
        published_majors=(2,), compatibility_window=1, guarantees=("g",),
        compatibility_policy="p", breaking_change_policy="b",
        capabilities=("build_page",), inputs=("i",), outputs=("o",)),)
    codes = {d.code for d in validate_registry(conflict)}
    assert "CAPABILITY_CONFLICT" in codes
    broken = (ContractSpec(
        id="bad", name="Bad", contract_version="2.0.0",
        published_majors=(2,), compatibility_window=1, guarantees=("g",),
        compatibility_policy="p", breaking_change_policy="b",
        capabilities=("c",), inputs=("i",), outputs=("o",),
        requires=("missing",)),)
    codes = {d.code for d in validate_registry(broken)}
    assert "UNKNOWN_REQUIREMENT" in codes
    no_guarantee = (ContractSpec(
        id="bare", name="Bare", contract_version="2.0.0",
        published_majors=(2,), compatibility_window=1, guarantees=(),
        compatibility_policy="p", breaking_change_policy="b",
        capabilities=("c2",), inputs=("i",), outputs=("o",)),)
    codes = {d.code for d in validate_registry(no_guarantee)}
    assert "MISSING_GUARANTEES" in codes


def test_graph_cycle_and_dangling_edges():
    a = ContractSpec("a", "A", "2.0.0", (2,), 1, ("g",), "p", "b",
                     ("a1",), ("i",), ("o",), requires=("b",))
    b = ContractSpec("b", "B", "2.0.0", (2,), 1, ("g",), "p", "b",
                     ("b1",), ("i",), ("o",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(d.code == "CONTRACT_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {d.code for d in report.diagnostics}
    assert not report.ok
    assert {"DANGLING_EDGE_TARGET", "CONTRACT_CYCLE"} <= codes
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["inventory"]["count"] == 4
    assert validated["inventory"]["capabilities"]["build_page"] == ["example-contract"]
    inv = run_system("inventory")
    assert inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["contracts"]] == list(MODULES)
    assert all(item["guarantees"] for item in inv["inventory"]["contracts"])


def test_demo_compatibility_audit():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["audit"]["compatible"] is True
    assert len(result["audit"]["matrix"]) == 4
    assert [step["step"] for step in result["trace"]] == [1, 2, 3, 4]
    ahead = run_system("demo", {"producer_version": "2.0.0", "consumer_version": "5.0.0"})
    assert ahead["status"] == "error"
    assert ahead["audit"]["compatible"] is False
    assert any("ahead" in error for error in ahead["audit"]["errors"])
    too_old = run_system("demo", {"producer_version": "2.0.0", "consumer_version": "0.9.0"})
    assert too_old["status"] == "error"
    assert any("not published" in error for error in too_old["audit"]["errors"])
    wide = audit_family("2.0.0", "1.4.2")
    assert wide["compatible"] is True


def test_demo_errors_and_determinism():
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "INVALID_PAYLOAD" in bad_keys["errors"][0]
    bad_version = run_system("demo", {"producer_version": "2.0"})
    assert bad_version["status"] == "error" and "INVALID_VERSION" in bad_version["errors"][0]
    parsed = parse_version("2.3.4")
    assert parsed == (2, 3, 4)
    assert run_system("demo") == run_system("demo")
```

## Examples

```python
report = run_system("demo", {"producer_version": "2.0.0", "consumer_version": "1.4.2"})
print(report["status"], report["audit"]["compatible"], len(report["audit"]["matrix"]))
for item in report["audit"]["matrix"]:
    print(item["contract"], item["compatible"], item["reasons"][0] if item["reasons"] else item["errors"][0])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly four contract modules and declares every dependency in frontmatter.
- Duplicate ids, duplicate local capabilities, capability conflicts, invalid contract versions or
  windows, missing guarantees or policies, unknown requirements, dangling edges, self edges,
  duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and matches the documented contract family order.
- Compatibility assessment rejects unpublished majors, consumers ahead of producers, and consumers
  beyond the contract compatibility window.
- Audit output contains one matrix entry per contract plus an ordered trace.
- All modes return deterministic structured output and never perform network or filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate contract id | `DUPLICATE_CONTRACT_ID` | Remove or rename the duplicate contract |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per contract |
| Invalid contract version | `INVALID_CONTRACT_VERSION` / `UNPUBLISHED_MAJOR` | Use a published MAJOR.MINOR.PATCH version |
| Invalid compatibility window | `INVALID_COMPATIBILITY_WINDOW` | Use a non-negative integer window |
| Missing guarantees or policy | `MISSING_GUARANTEES` / `MISSING_*_POLICY` | Document the agreement metadata |
| Unknown requirement or edge | `UNKNOWN_REQUIREMENT` / `DANGLING_EDGE_TARGET` | Declare the contract or fix the id |
| Composition cycle | `CONTRACT_CYCLE` | Remove the back edge that closes the cycle |
| Consumer ahead or too old | Audit compatibility errors | Align consumer major with contract window |
| Invalid mode or payload | `SystemError` / `INVALID_PAYLOAD` / `INVALID_VERSION` | Use supported modes, keys, and versions |

## Quick Reference

- `MODULES`: contract ids in registry order.
- `CONTRACTS`: metadata with guarantees, compatibility window, policies, and capabilities.
- `EDGES`: directed composition edges for the contract family.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: structured contract metadata and capability ownership report.
- `assess_contract(contract, producer, consumer)`: per-contract compatibility verdict.
- `audit_family(producer_version, consumer_version)`: compatibility matrix across the family.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Schema Evolution Contract](./modules/schema-evolution-contract.mam)
- [Webhook Delivery Contract](./modules/webhook-contract.mam)
- [Idempotency Key Contract](./modules/idempotency-contract.mam)
- [Cursor Pagination Contract](./modules/contract.mam)

## References

- [contract README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
