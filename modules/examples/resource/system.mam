---
# MAM Metadata
id: examples-resource
name: Resource System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five resource modules — managed queue, object bucket, secret
  rotation, DNS records, and compute cluster — into a validated reconciliation
  pipeline with graph diagnostics, inventory reporting, and a deterministic
  offline end-to-end demo driven by injected clocks and in-memory providers.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - resource

dependencies:
  - name: example-resource
    version: ">=2.0.0"
  - name: example-bucket-resource
    version: ">=2.0.0"
  - name: example-secret-resource
    version: ">=2.0.0"
  - name: example-dns-resource
    version: ">=2.0.0"
  - name: example-cluster-resource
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

# Resource System

## Purpose

The Resource System is the composition root for the `resource` example folder. It wires five
external-state reconcilers into one deterministic pipeline: a managed queue converges broker
depth, an object bucket reconciles versioning, retention, and objects, a secret rotation resource
tracks metadata-only versions, a DNS record resource converges zone records, and a compute cluster
resource rolls out bounded scaling and template changes.

The system validates the registry before doing work: ids, unique capability ownership, contracts,
desired-state and provider metadata, guarantees, inputs, outputs, requirements, and the acyclic
graph. It exposes structured `validate`, `inventory`, and `demo` modes through `run_system(...)`
and records an ordered trace of every demo step.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options; all keys are optional and validated |
| clock_start | number | No | Initial injected clock reading in seconds; default 100000.0 |
| queue_depth | integer | No | Initial broker queue depth; default 0 |
| queue_desired_depth | integer | No | Queue target depth; default 5 |
| queue_max_produce | integer | No | Maximum messages produced per pass; default 2 |
| queue_tolerance | integer | No | Queue convergence tolerance; default 0 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when composition and mode succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared resource ids in registry order |
| order | list | Deterministic dependency-respecting resource order |
| capabilities | list | Sorted union of resource and system capabilities |
| edges | list | Directed composition edges between resources |
| dependencies | object | Declared requirements for each resource |
| diagnostics | list | Structured validation and runtime diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| inventory | object | Resource metadata and capability ownership report |
| trace | list | Ordered reconciliation steps recorded in demo mode |
| result | object | Per-resource plans, apply outcomes, drift, and convergence |
| converged | boolean | True when every resource converged in demo mode |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-resource` | Managed Queue | Queue depth convergence with bounded production and drain reporting | `observe`, `plan`, `reconcile`, `drift` |
| `example-bucket-resource` | Object Bucket Resource | Bucket versioning, retention, object digest diff, atomic apply | `inspect_bucket`, `plan_bucket`, `apply_bucket`, `bucket_diff` |
| `example-secret-resource` | Secret Rotation Resource | Metadata-only rotation, retirement, status, and redaction | `inspect_secret`, `plan_rotation`, `rotate_secret`, `rotation_status` |
| `example-dns-resource` | DNS Record Resource | Zone record diff, ordered delete/update/create apply, serial | `inspect_dns`, `plan_dns_changes`, `apply_dns_changes`, `dns_diff` |
| `example-cluster-resource` | Compute Cluster Resource | Bounded scaling, template rollout, drain timeout, drift | `inspect_cluster`, `plan_scaling`, `apply_cluster_plan`, `cluster_drift` |

## Capabilities

### compose

Assemble the five descriptors with contracts, desired-state and provider metadata, guarantees,
inputs, outputs, requirements, and explicit pipeline edges.

### inventory

Report resource count, deterministic order, contracts, desired state, providers, guarantees, and
unique capability ownership as a structured inventory.

### orchestrate

Run a deterministic offline reconciliation of all five resources using embedded reference handlers
and in-memory provider stubs with one injected clock and an ordered trace.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, ownership conflicts,
empty fields, unknown or self requirements, dangling edges, self edges, duplicate edges, and cycles.

## Rules

- Every resource id must be unique, stable, and non-empty.
- Every capability must have exactly one owning resource across the registry.
- Every resource declares a contract, desired state, provider, guarantees, inputs, and outputs.
- Requirements and edges must reference declared resource ids, never unknown ids.
- The pipeline graph must be acyclic and ordered deterministically.
- Reconciliation pipeline order is queue -> bucket -> secret -> dns -> cluster.
- Providers are the source of truth; plans are pure functions of observed state and the clock.
- Queue passes produce at most `max_produce` messages and never delete surplus messages.
- Secret handling stores only metadata and synthetic fingerprints; outputs are redacted.
- Empty bucket, DNS, secret, or cluster plans are no-ops that do not mutate providers.
- Invalid modes, payload shapes, and options return structured errors, never partial results.
- Every mode is deterministic, offline, stdlib-only, with no network or filesystem side effects.

## Workflow

```mermaid
flowchart LR
    Queue[Managed Queue] --> Bucket[Object Bucket]
    Bucket --> Secret[Secret Rotation]
    Secret --> DNS[DNS Records]
    DNS --> Cluster[Compute Cluster]
    Cluster --> Report[Convergence Report]
```

## Python

```python
"""Resource System composition root with deterministic offline reference handlers."""

from collections import deque
from dataclasses import dataclass, field
import hashlib
import re
from typing import Any, Callable, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_CLOCK_START = 100_000.0
DEFAULT_OPTIONS: dict[str, Any] = {
    "clock_start": DEFAULT_CLOCK_START, "queue_name": "jobs", "queue_depth": 0,
    "queue_desired_depth": 5, "queue_max_produce": 2, "queue_tolerance": 0,
    "bucket_name": "artifacts", "secret_name": "prod/db/password",
    "dns_zone": "example.com", "cluster_name": "web",
}
_BUCKET_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$")
_SECRET_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$")
_VERSION_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
_FINGERPRINT_RE = re.compile(r"^[0-9a-f]{8,64}$")
_HEX_DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")
_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
_HOST_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_OWNER_LABEL_RE = re.compile(r"^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$")
_DNS_TYPES = ("A", "AAAA", "CNAME", "TXT", "MX")
_FORBIDDEN_SECRET_KEYS = frozenset({
    "value", "secret", "plaintext", "password", "token", "material", "credential",
})


class SystemError(ValueError):
    """Raised when system input, a mode, or an option violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-resource"
    details: tuple[tuple[str, Any], ...] = ()

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, Any]:
        return {"severity": self.severity, "code": self.code, "message": self.message,
                "source": self.source, "details": dict(self.details)}


def _diag(severity: str, code: str, message: str, source: str, **details: Any) -> dict[str, Any]:
    return Diagnostic(severity, code, message, source, tuple(sorted(details.items()))).to_dict()


@dataclass(frozen=True)
class ResourceSpec:
    """Static contract, desired state, provider, and wiring metadata for one resource."""

    id: str
    name: str
    contract: str
    desired_state: str
    provider: str
    guarantees: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


RESOURCES: tuple[ResourceSpec, ...] = (
    ResourceSpec(
        id="example-resource", name="Managed Queue",
        contract="Observe queue depth, plan bounded production, reconcile one pass without deleting, and sample drift",
        desired_state="queue depth is within tolerance of desired_depth",
        provider="QueueProvider with observe() and produce(messages)",
        guarantees=("never deletes messages; surplus is reported as drain",
                    "each pass produces at most max_produce messages",
                    "provider failures propagate without advancing passes",
                    "timestamps come from the injected clock or a logical counter"),
        capabilities=("observe", "plan", "reconcile", "drift"),
        inputs=("provider", "name", "desired_depth", "max_produce", "tolerance", "clock"),
        outputs=("depth", "plan", "report", "drift"), requires=(),
    ),
    ResourceSpec(
        id="example-bucket-resource", name="Object Bucket Resource",
        contract="Inspect versioning, retention, and object digests; build a minimal ordered plan; apply atomically; report diff",
        desired_state="bucket versioning, retention, and object digests match the desired spec",
        provider="BucketProvider with inspect_bucket() and apply_bucket_plan(actions)",
        guarantees=("plan orders versioning, retention, sorted puts, then sorted deletes",
                    "provider validates every action before committing any change",
                    "empty plans leave provider revisions untouched",
                    "object bodies are hashed with SHA-256 using the standard library"),
        capabilities=("inspect_bucket", "plan_bucket", "apply_bucket", "bucket_diff"),
        inputs=("provider", "desired", "name", "clock", "objects", "retention"),
        outputs=("observation", "diff", "plan", "applied_count", "converged"),
        requires=("example-resource",),
    ),
    ResourceSpec(
        id="example-secret-resource", name="Secret Rotation Resource",
        contract="Track metadata-only secret versions, rotate before staleness, retire stale or surplus versions, redact outputs",
        desired_state="current version is healthy and retained versions stay within policy",
        provider="SecretProvider with inspect_secret(), rotate_secret(created_at), retire_version(id)",
        guarantees=("observations reject value, secret, plaintext, password, token, material keys",
                    "lifecycle state uses a single injected clock reading",
                    "fingerprints are redacted in every public output",
                    "healthy secrets produce converged no-op plans"),
        capabilities=("inspect_secret", "plan_rotation", "rotate_secret", "rotation_status"),
        inputs=("provider", "policy", "clock", "name", "versions", "created_at"),
        outputs=("observation", "status", "plan", "rotated", "retired_versions", "converged"),
        requires=("example-bucket-resource",),
    ),
    ResourceSpec(
        id="example-dns-resource", name="DNS Record Resource",
        contract="Diff desired and observed DNS records, order delete/update/create changes, apply atomically, report serial",
        desired_state="zone records match desired names, types, values, and TTLs exactly",
        provider="DnsProvider with inspect_dns() and apply_dns_changes(changes)",
        guarantees=("TTL bounds and CNAME exclusivity are enforced on desired and observed sets",
                    "plan deletes removed records, updates TTLs, then creates missing records",
                    "empty plans do not mutate records or bump the zone serial",
                    "provider rejects any partially invalid change list before committing"),
        capabilities=("inspect_dns", "plan_dns_changes", "apply_dns_changes", "dns_diff"),
        inputs=("provider", "desired", "zone", "records", "clock"),
        outputs=("observation", "diff", "plan", "applied_count", "converged", "serial"),
        requires=("example-secret-resource",),
    ),
    ResourceSpec(
        id="example-cluster-resource", name="Compute Cluster Resource",
        contract="Compare replicas and node template, plan bounded removes/adds/drains, apply atomically with drain timeout, report drift",
        desired_state="ready replicas using node_template equal replicas within node limits",
        provider="ClusterProvider with inspect_cluster() and apply_cluster_plan(actions)",
        guarantees=("actions are ordered removes, adds, then drains",
                    "max_surge, max_unavailable, and max_nodes bound each pass",
                    "draining nodes are removed only after drain_timeout elapses",
                    "node identifiers are deterministic and never reused while present"),
        capabilities=("inspect_cluster", "plan_scaling", "apply_cluster_plan", "cluster_drift"),
        inputs=("provider", "desired", "limits", "clock", "nodes", "plan"),
        outputs=("observation", "drift", "plan", "applied_count", "converged"),
        requires=("example-dns-resource",),
    ),
)

MODULES = tuple(resource.id for resource in RESOURCES)
EDGES = tuple((resource.requires[0], resource.id) for resource in RESOURCES if resource.requires)
RESOURCE_CAPABILITIES = tuple(sorted({
    capability for resource in RESOURCES for capability in resource.capabilities
}))
CAPABILITIES = tuple(sorted(set(RESOURCE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated resource composition."""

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
                "capabilities": list(self.capabilities),
                "edges": [list(edge) for edge in self.edges],
                "dependencies": {key: list(value) for key, value in self.dependencies.items()},
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def validate_registry(resources: Sequence[ResourceSpec] = RESOURCES) -> list[Diagnostic]:
    """Validate descriptors, metadata, capability ownership, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for resource in resources:
        source = resource.id or "?"
        if not resource.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_RESOURCE_ID",
                                           "resource id must be non-empty"))
        elif resource.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_RESOURCE_ID",
                                           f"resource id {resource.id!r} is duplicated", source))
        else:
            seen_ids.add(resource.id)
        checks = (("name", "EMPTY_RESOURCE_NAME", "a name"),
                  ("contract", "EMPTY_CONTRACT", "a contract"),
                  ("desired_state", "EMPTY_DESIRED_STATE", "desired state"),
                  ("provider", "EMPTY_PROVIDER", "a provider protocol"))
        for attr, code, label in checks:
            if not str(getattr(resource, attr)).strip():
                diagnostics.append(Diagnostic("error", code,
                                               f"resource {source!r} must declare {label}", source))
        if not resource.guarantees or any(not str(item).strip() for item in resource.guarantees):
            diagnostics.append(Diagnostic("error", "EMPTY_GUARANTEES",
                                           f"resource {source!r} must declare guarantees", source))
        if not resource.inputs or any(not str(item).strip() for item in resource.inputs):
            diagnostics.append(Diagnostic("error", "EMPTY_INPUTS",
                                           f"resource {source!r} must declare inputs", source))
        if not resource.outputs or any(not str(item).strip() for item in resource.outputs):
            diagnostics.append(Diagnostic("error", "EMPTY_OUTPUTS",
                                           f"resource {source!r} must declare outputs", source))
        if not resource.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"resource {source!r} must declare capabilities", source))
        if len(set(resource.capabilities)) != len(resource.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                           f"resource {source!r} repeats a capability", source))
        if len(set(resource.requires)) != len(resource.requires):
            diagnostics.append(Diagnostic("error", "DUPLICATE_REQUIREMENT",
                                           f"resource {source!r} repeats a requirement", source))
        for capability in resource.capabilities:
            if not str(capability).strip():
                diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITY",
                                               f"resource {source!r} has an empty capability", source))
            elif capability in owners and owners[capability] != resource.id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} owned by both {owners[capability]!r} and {source!r}",
                    source))
            else:
                owners[capability] = resource.id
    known = {resource.id for resource in resources}
    for resource in resources:
        for requirement in resource.requires:
            if requirement == resource.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"resource {resource.id!r} cannot require itself",
                                               resource.id or "?"))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"resource {resource.id!r} requires unknown {requirement!r}",
                                               resource.id or "?"))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known resource ids."""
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


def _adjacency(resources: Sequence[ResourceSpec]) -> dict[str, set[str]]:
    known = {resource.id for resource in resources}
    adjacency: dict[str, set[str]] = {resource.id: set() for resource in resources}
    for resource in resources:
        for requirement in resource.requires:
            if requirement in known and requirement != resource.id:
                adjacency.setdefault(requirement, set()).add(resource.id)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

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


def topological_order(resources: Sequence[ResourceSpec] = RESOURCES
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic dependency-respecting order and cycle diagnostics."""
    adjacency = _adjacency(resources)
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
        diagnostics.append(Diagnostic("error", "RESOURCE_CYCLE",
                                       f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_RESOURCE",
                                           f"resource {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(resources: Sequence[ResourceSpec] = RESOURCES,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete resource composition."""
    diagnostics = validate_registry(resources)
    diagnostics.extend(validate_edges(edges, [resource.id for resource in resources]))
    order, order_diagnostics = topological_order(resources)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for resource in resources for capability in resource.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    dependencies = {resource.id: tuple(resource.requires) for resource in resources}
    return CompositionReport(status=status, modules=tuple(r.id for r in resources),
                             order=order, capabilities=capabilities, edges=tuple(edges),
                             dependencies=dependencies, diagnostics=tuple(diagnostics))


def inventory(resources: Sequence[ResourceSpec] = RESOURCES) -> dict[str, Any]:
    """Return a structured inventory of resources and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for resource in resources:
        for capability in resource.capabilities:
            ownership.setdefault(capability, []).append(resource.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(resources)
    return {"count": len(resources), "order": list(order), "resources": [
        {"id": r.id, "name": r.name, "contract": r.contract, "desired_state": r.desired_state,
         "provider": r.provider, "guarantees": list(r.guarantees),
         "capabilities": list(r.capabilities), "inputs": list(r.inputs),
         "outputs": list(r.outputs), "requires": list(r.requires), "version": r.version}
        for r in resources], "capabilities": dict(sorted(ownership.items()))}


def _int(value: Any, label: str, minimum: int | None = None) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise SystemError(f"{label} must be an integer")
    if minimum is not None and value < minimum:
        raise SystemError(f"{label} must be >= {minimum}")
    return value


def _num(value: Any, label: str, minimum: float | None = None) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SystemError(f"{label} must be a number")
    number = float(value)
    if number != number or number in (float("inf"), float("-inf")):
        raise SystemError(f"{label} must be finite")
    if minimum is not None and number < minimum:
        raise SystemError(f"{label} must be >= {minimum}")
    return number


def _text(value: Any, label: str, limit: int = 256) -> str:
    if not isinstance(value, str) or not value.strip():
        raise SystemError(f"{label} must be a non-empty string")
    if len(value) > limit or "\x00" in value:
        raise SystemError(f"{label} must be at most {limit} characters without NUL")
    return value


def _clock(clock: Callable[[], Any]) -> float:
    if not callable(clock):
        raise SystemError("clock must be callable")
    return _num(clock(), "clock reading", 0.0)


class _InjectedClock:
    """Deterministic monotonic clock advanced explicitly by the demo."""

    def __init__(self, start: float = DEFAULT_CLOCK_START) -> None:
        self.now = _num(start, "clock_start", 0.0)

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now = round(self.now + _num(seconds, "seconds", 0.0), 6)


class _QueueProvider:
    """In-memory queue provider stub exposing observe() and produce()."""

    def __init__(self, depth: int = 0) -> None:
        self.depth = _int(depth, "queue_depth", 0)
        self.produced_total = 0
        self.observations = 0

    def observe(self) -> dict[str, Any]:
        self.observations += 1
        return {"depth": self.depth, "produced_total": self.produced_total, "drained_total": 0}

    def produce(self, messages: list[dict[str, Any]]) -> int:
        if not isinstance(messages, list):
            raise SystemError("messages must be a list")
        self.depth += len(messages)
        self.produced_total += len(messages)
        return len(messages)


class _QueueReference:
    """Embedded handler for queue observe, plan, reconcile, and drift contracts."""

    def __init__(self, provider: _QueueProvider, name: str, desired_depth: int,
                 max_produce: int = 10, tolerance: int = 0,
                 clock: Callable[[], float] | None = None) -> None:
        self.provider = provider
        self.name = _text(name, "queue_name", 128)
        self.desired_depth = _int(desired_depth, "queue_desired_depth", 0)
        self.max_produce = _int(max_produce, "queue_max_produce", 1)
        self.tolerance = _int(tolerance, "queue_tolerance", 0)
        self.clock = clock or (lambda: 0.0)
        self.passes = 0

    def observe(self) -> dict[str, Any]:
        raw = self.provider.observe()
        if not isinstance(raw, Mapping) or "depth" not in raw:
            raise SystemError("queue observation requires depth")
        return {"depth": _int(raw["depth"], "depth", 0),
                "produced_total": _int(raw.get("produced_total", 0), "produced_total", 0),
                "drained_total": _int(raw.get("drained_total", 0), "drained_total", 0)}

    def plan(self, observed: Mapping[str, Any] | None = None) -> dict[str, Any]:
        snapshot = self.observe() if observed is None else observed
        if not isinstance(snapshot, Mapping):
            raise SystemError("observed must be a mapping")
        depth = _int(snapshot.get("depth"), "depth", 0)
        delta = depth - self.desired_depth
        if delta > self.tolerance:
            action, count, reason = "drain", 0, "surplus_above_tolerance"
        elif delta < -self.tolerance:
            action, count, reason = "produce", min(-delta, self.max_produce), "deficit_below_tolerance"
        else:
            action, count, reason = "hold", 0, "within_tolerance"
        return {"action": action, "produce_count": count, "delta": delta,
                "observed_depth": depth, "desired_depth": self.desired_depth,
                "tolerance": self.tolerance, "reason": reason}

    def drift(self, observed: Mapping[str, Any] | None = None) -> int:
        snapshot = self.observe() if observed is None else observed
        if not isinstance(snapshot, Mapping):
            raise SystemError("observed must be a mapping")
        return _int(snapshot.get("depth"), "depth", 0) - self.desired_depth

    def reconcile(self) -> dict[str, Any]:
        before = self.observe()
        step = self.plan(before)
        produced = 0
        if step["produce_count"] > 0:
            batch = [{"queue": self.name, "seq": i + 1} for i in range(step["produce_count"])]
            produced = self.provider.produce(batch)
            if (isinstance(produced, bool) or not isinstance(produced, int)
                    or not 0 <= produced <= len(batch)):
                raise SystemError("produce returned an out-of-range count")
        after = self.observe()
        timestamp = _clock(self.clock)
        self.passes += 1
        delta_after = after["depth"] - self.desired_depth
        converged = abs(delta_after) <= self.tolerance
        diagnostics: list[dict[str, Any]] = []
        if step["action"] == "drain":
            diagnostics.append(_diag("warning", "queue.over_target",
                                     "queue exceeds target; surplus left to provider retention",
                                     "example-resource", surplus=step["delta"]))
        elif step["action"] == "produce":
            diagnostics.append(_diag("info", "queue.produced",
                                     "produced bounded batch toward desired depth",
                                     "example-resource", produced=produced,
                                     planned=step["produce_count"]))
        else:
            diagnostics.append(_diag("info", "queue.hold", "queue is within tolerance of target",
                                     "example-resource", delta=step["delta"]))
        if not converged:
            diagnostics.append(_diag("warning", "queue.not_converged",
                                     "pass finished outside tolerance", "example-resource",
                                     delta_after=delta_after, tolerance=self.tolerance))
        return {"name": self.name, "pass": self.passes, "depth": after["depth"],
                "desired_depth": self.desired_depth, "action": step["action"],
                "produced": produced, "delta_before": step["delta"], "delta_after": delta_after,
                "converged": converged, "timestamp": timestamp, "tolerance": self.tolerance,
                "max_produce": self.max_produce, "diagnostics": diagnostics}


def _bucket_name(name: Any) -> str:
    text = _text(name, "bucket_name", 63)
    if not _BUCKET_NAME_RE.match(text) or ".." in text:
        raise SystemError("bucket name must be 3-63 lowercase letters, digits, dots, or hyphens")
    return text


def _retention_doc(raw: Any) -> dict[str, Any]:
    if raw is None:
        return {"mode": "none", "days": 0}
    if not isinstance(raw, Mapping):
        raise SystemError("retention must be a mapping")
    mode = raw.get("mode", "none")
    days = _int(raw.get("days", 0), "retention days", 0)
    if mode not in ("none", "governance", "compliance"):
        raise SystemError("retention mode must be none, governance, or compliance")
    if mode == "none" and days != 0:
        raise SystemError("retention mode none requires zero days")
    if mode != "none" and not 1 <= days <= 3650:
        raise SystemError("retention days must be 1 to 3650")
    return {"mode": mode, "days": days}


def _obj_key(key: Any) -> str:
    text = _text(key, "object key", 1024)
    if text.startswith("/") or text.endswith("/"):
        raise SystemError("object key must be relative and must not end with '/'")
    return text


def _metadata(raw: Any) -> dict[str, str]:
    if raw is None:
        return {}
    if isinstance(raw, Mapping):
        entries = list(raw.items())
    elif isinstance(raw, Sequence) and not isinstance(raw, (str, bytes)):
        entries = list(raw)
    else:
        raise SystemError("metadata must be a mapping or sequence of pairs")
    result: dict[str, str] = {}
    for entry in entries:
        if isinstance(entry, (str, bytes)) or not isinstance(entry, Sequence) or len(entry) != 2:
            raise SystemError("metadata entries must be key/value pairs")
        key, value = entry
        if not isinstance(key, str) or not key or not isinstance(value, str):
            raise SystemError("metadata keys and values must be strings")
        result[key] = value
    if len(result) > 64:
        raise SystemError("metadata supports at most 64 entries")
    return dict(sorted(result.items()))


def _object_spec(key: Any, body: Any, content_type: Any = "application/octet-stream",
                 metadata: Any = ()) -> dict[str, Any]:
    obj_key = _obj_key(key)
    if not isinstance(body, str):
        raise SystemError("object body must be a string")
    if (not isinstance(content_type, str) or not 1 <= len(content_type) <= 128
            or "\x00" in content_type):
        raise SystemError("content_type must be 1 to 128 characters without NUL")
    meta = _metadata(metadata)
    encoded = body.encode("utf-8")
    return {"key": obj_key, "body": body, "digest": hashlib.sha256(encoded).hexdigest(),
            "size": len(encoded), "content_type": content_type, "metadata": meta}


def _record_from_spec(spec: Mapping[str, Any]) -> dict[str, Any]:
    return {"digest": spec["digest"], "size": spec["size"],
            "content_type": spec["content_type"], "metadata": dict(spec["metadata"])}


def _normalize_bucket_desired(desired: Any) -> dict[str, Any]:
    if not isinstance(desired, Mapping):
        raise SystemError("desired bucket must be a mapping")
    versioning = desired.get("versioning", False)
    if not isinstance(versioning, bool):
        raise SystemError("bucket versioning must be a boolean")
    raw_objects = desired.get("objects", ())
    if isinstance(raw_objects, (str, bytes)) or not isinstance(raw_objects, Sequence):
        raise SystemError("bucket objects must be a sequence")
    objects: dict[str, dict[str, Any]] = {}
    for item in raw_objects:
        if not isinstance(item, Mapping):
            raise SystemError("bucket objects must be mappings")
        spec = _object_spec(item.get("key"), item.get("body"),
                            item.get("content_type", "application/octet-stream"),
                            item.get("metadata", ()))
        if spec["key"] in objects:
            raise SystemError(f"duplicate desired object key: {spec['key']}")
        objects[spec["key"]] = spec
    return {"name": _bucket_name(desired.get("name")), "versioning": versioning,
            "retention": _retention_doc(desired.get("retention")), "objects": objects}


class _BucketProvider:
    """In-memory bucket provider with atomic plan application."""

    def __init__(self, name: str, clock: Callable[[], float], versioning: bool = False,
                 retention: Mapping[str, Any] | None = None,
                 objects: Sequence[Mapping[str, Any]] = ()) -> None:
        self.name = _bucket_name(name)
        if not callable(clock):
            raise SystemError("clock must be callable")
        self._clock = clock
        self._versioning = bool(versioning)
        self._retention = _retention_doc(retention)
        self._objects = {spec["key"]: _record_from_spec(spec) for spec in objects}
        self._revision = 0

    def inspect_bucket(self) -> dict[str, Any]:
        return {"name": self.name, "versioning": self._versioning,
                "retention": dict(self._retention),
                "objects": [{"key": key, "digest": rec["digest"], "size": rec["size"],
                             "content_type": rec["content_type"],
                             "metadata": dict(rec["metadata"])}
                            for key, rec in sorted(self._objects.items())],
                "revision": self._revision}

    def apply_bucket_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        if isinstance(actions, (str, bytes)) or not isinstance(actions, Sequence):
            raise SystemError("actions must be a sequence of mappings")
        if not actions:
            return 0
        if any(not isinstance(item, Mapping) for item in actions):
            raise SystemError("actions must contain mappings")
        _clock(self._clock)
        versioning = self._versioning
        retention = dict(self._retention)
        objects = {key: dict(rec, metadata=dict(rec["metadata"]))
                   for key, rec in self._objects.items()}
        for action in actions:
            kind = action.get("action")
            if kind == "set_versioning":
                value = action.get("value")
                if not isinstance(value, bool):
                    raise SystemError("set_versioning value must be a boolean")
                versioning = value
            elif kind == "set_retention":
                retention = _retention_doc(action.get("value"))
            elif kind == "put_object":
                spec = _object_spec(action.get("key"), action.get("body"),
                                    action.get("content_type", "application/octet-stream"),
                                    action.get("metadata", ()))
                objects[spec["key"]] = _record_from_spec(spec)
            elif kind == "delete_object":
                key = _obj_key(action.get("key"))
                if key not in objects:
                    raise SystemError(f"delete_object key does not exist: {key}")
                del objects[key]
            else:
                raise SystemError(f"unknown bucket action: {kind!r}")
        self._versioning = versioning
        self._retention = retention
        self._objects = objects
        self._revision += 1
        return len(actions)


class _BucketReference:
    """Embedded handler for bucket inspect, plan, apply, and diff contracts."""

    def __init__(self, provider: _BucketProvider) -> None:
        self.provider = provider

    def _observe(self) -> dict[str, Any]:
        raw = self.provider.inspect_bucket()
        if not isinstance(raw, Mapping):
            raise SystemError("bucket observation must be a mapping")
        name = _bucket_name(raw.get("name"))
        versioning = raw.get("versioning")
        if not isinstance(versioning, bool):
            raise SystemError("bucket versioning must be a boolean")
        retention = _retention_doc(raw.get("retention"))
        raw_objects = raw.get("objects", ())
        if isinstance(raw_objects, (str, bytes)) or not isinstance(raw_objects, Sequence):
            raise SystemError("bucket observation objects must be a sequence")
        objects: dict[str, dict[str, Any]] = {}
        for item in raw_objects:
            if not isinstance(item, Mapping):
                raise SystemError("bucket object records must be mappings")
            key = _obj_key(item.get("key"))
            if key in objects:
                raise SystemError(f"duplicate observed object key: {key}")
            size = _int(item.get("size"), "object size", 0)
            digest = item.get("digest")
            if not isinstance(digest, str) or not _HEX_DIGEST_RE.match(digest):
                raise SystemError("object digest must be 64 lowercase hex characters")
            objects[key] = {"digest": digest, "size": size,
                            "content_type": _text(item.get("content_type"), "content_type", 128),
                            "metadata": _metadata(item.get("metadata", ()))}
        return {"name": name, "versioning": versioning, "retention": retention, "objects": objects}

    @staticmethod
    def _public(obs: Mapping[str, Any]) -> dict[str, Any]:
        return {"name": obs["name"], "versioning": obs["versioning"],
                "retention": dict(obs["retention"]),
                "objects": [{"key": key, "digest": rec["digest"], "size": rec["size"],
                             "content_type": rec["content_type"],
                             "metadata": dict(rec["metadata"])}
                            for key, rec in sorted(obs["objects"].items())]}

    @staticmethod
    def _diff(obs: Mapping[str, Any], desired: Mapping[str, Any]) -> dict[str, Any]:
        if obs["name"] != desired["name"]:
            raise SystemError("observed bucket name does not match desired bucket name")
        obs_map, des_map = obs["objects"], desired["objects"]
        added = sorted(set(des_map) - set(obs_map))
        removed = sorted(set(obs_map) - set(des_map))
        updated = sorted(
            key for key in set(des_map) & set(obs_map)
            if (des_map[key]["digest"], des_map[key]["size"], des_map[key]["content_type"],
                des_map[key]["metadata"])
            != (obs_map[key]["digest"], obs_map[key]["size"], obs_map[key]["content_type"],
                obs_map[key]["metadata"]))
        versioning_changed = obs["versioning"] != desired["versioning"]
        retention_changed = obs["retention"] != desired["retention"]
        converged = not (versioning_changed or retention_changed or added or removed or updated)
        return {"name": desired["name"], "versioning_changed": versioning_changed,
                "desired_versioning": desired["versioning"],
                "observed_versioning": obs["versioning"],
                "retention_changed": retention_changed,
                "desired_retention": dict(desired["retention"]),
                "observed_retention": dict(obs["retention"]),
                "added_objects": added, "removed_objects": removed, "updated_objects": updated,
                "difference_count": int(versioning_changed) + int(retention_changed)
                + len(added) + len(removed) + len(updated), "converged": converged}

    @staticmethod
    def _build_plan(obs: Mapping[str, Any], desired: Mapping[str, Any]) -> dict[str, Any]:
        diff = _BucketReference._diff(obs, desired)
        obs_map, des_map = obs["objects"], desired["objects"]
        actions: list[dict[str, Any]] = []
        if diff["versioning_changed"]:
            actions.append({"kind": "set_versioning", "target": desired["name"],
                            "before": obs["versioning"], "after": desired["versioning"],
                            "reason": "versioning differs"})
        if diff["retention_changed"]:
            actions.append({"kind": "set_retention", "target": desired["name"],
                            "before": dict(obs["retention"]), "after": dict(desired["retention"]),
                            "reason": "retention policy differs"})
        for key in sorted(set(diff["added_objects"]) | set(diff["updated_objects"])):
            spec = des_map[key]
            previous = obs_map[key]["digest"] if key in obs_map else None
            reason = "object missing" if key in diff["added_objects"] else "object differs"
            actions.append({"kind": "put_object", "target": key, "before": previous,
                            "after": spec["digest"], "reason": reason, "_spec": spec})
        for key in diff["removed_objects"]:
            actions.append({"kind": "delete_object", "target": key,
                            "before": obs_map[key]["digest"], "after": None,
                            "reason": "object not in desired state"})
        return {"name": desired["name"], "actions": actions, "diff": diff,
                "converged": diff["converged"]}

    @staticmethod
    def _public_plan(plan: Mapping[str, Any]) -> dict[str, Any]:
        return {"name": plan["name"],
                "actions": [{k: v for k, v in action.items() if not k.startswith("_")}
                            for action in plan["actions"]],
                "diff": plan["diff"], "converged": plan["converged"]}

    def inspect_bucket(self) -> dict[str, Any]:
        return self._public(self._observe())

    def bucket_diff(self, desired: Mapping[str, Any]) -> dict[str, Any]:
        spec = _normalize_bucket_desired(desired)
        return self._diff(self._observe(), spec)

    def plan_bucket(self, desired: Mapping[str, Any]) -> dict[str, Any]:
        spec = _normalize_bucket_desired(desired)
        return self._build_plan(self._observe(), spec)

    def apply_bucket(self, desired: Mapping[str, Any],
                     plan: Mapping[str, Any] | None = None) -> dict[str, Any]:
        spec = _normalize_bucket_desired(desired)
        before = self._observe()
        if before["name"] != spec["name"]:
            raise SystemError("observed bucket name does not match desired bucket name")
        active = self._build_plan(before, spec) if plan is None else plan
        if active.get("name") != spec["name"]:
            raise SystemError("plan name does not match desired bucket name")
        if not active["actions"]:
            active = self._build_plan(before, spec)
        diagnostics: list[dict[str, Any]] = []
        if not active["actions"]:
            diagnostics.append(_diag("info", "bucket.converged",
                                     "no actions required; provider untouched",
                                     "example-bucket-resource", bucket=spec["name"]))
            return {"name": spec["name"], "applied_actions": [], "applied_count": 0,
                    "before": self._public(before), "after": self._public(before),
                    "converged": True, "diagnostics": diagnostics}
        payload: list[dict[str, Any]] = []
        for action in active["actions"]:
            kind = action["kind"]
            if kind == "set_versioning":
                payload.append({"action": "set_versioning", "value": action["after"]})
            elif kind == "set_retention":
                payload.append({"action": "set_retention", "value": dict(action["after"])})
            elif kind == "put_object":
                spec_item = action["_spec"]
                payload.append({"action": "put_object", "key": spec_item["key"],
                                "body": spec_item["body"],
                                "content_type": spec_item["content_type"],
                                "metadata": dict(spec_item["metadata"])})
            elif kind == "delete_object":
                payload.append({"action": "delete_object", "key": action["target"]})
            else:
                raise SystemError(f"unknown bucket action kind: {kind!r}")
        applied = self.provider.apply_bucket_plan(payload)
        if applied != len(payload):
            raise SystemError("provider returned an invalid applied action count")
        after = self._observe()
        post = self._diff(after, spec)
        converged = post["converged"]
        diagnostics.append(_diag("info", "bucket.applied",
                                 "provider applied all planned bucket actions",
                                 "example-bucket-resource", actions=applied))
        if converged:
            diagnostics.append(_diag("info", "bucket.converged",
                                     "bucket matches desired state after apply",
                                     "example-bucket-resource", bucket=spec["name"]))
        else:
            diagnostics.append(_diag("warning", "bucket.not_converged",
                                     "bucket still differs after apply",
                                     "example-bucket-resource",
                                     remaining=post["difference_count"]))
        return {"name": spec["name"],
                "applied_actions": [{k: v for k, v in a.items() if not k.startswith("_")}
                                    for a in active["actions"]],
                "applied_count": applied, "before": self._public(before),
                "after": self._public(after), "converged": converged,
                "diagnostics": diagnostics}


def _secret_name(name: Any) -> str:
    if not isinstance(name, str) or not _SECRET_NAME_RE.match(name):
        raise SystemError("secret name is invalid")
    return name


def _secret_fingerprint(name: str, version_id: str, created_at: float) -> str:
    seed = f"{name}:{version_id}:{created_at:.6f}".encode("utf-8")
    return hashlib.sha256(seed).hexdigest()[:16]


def _redact(fingerprint: str) -> str:
    return f"{fingerprint[:8]}..."


class _SecretProvider:
    """Metadata-only secret provider stub; stores no secret values."""

    def __init__(self, name: str, initial_versions: Sequence[tuple[str, float]] = ()) -> None:
        self.name = _secret_name(name)
        self._versions: list[dict[str, Any]] = []
        for version_id, created_at in initial_versions:
            if not isinstance(version_id, str) or not _VERSION_ID_RE.match(version_id):
                raise SystemError("secret version_id is invalid")
            timestamp = _num(created_at, "created_at", 0.0)
            self._versions.append({"version_id": version_id, "created_at": timestamp,
                                   "fingerprint": _secret_fingerprint(
                                       self.name, version_id, timestamp)})
        self._versions.sort(key=lambda item: item["created_at"], reverse=True)
        self.rotations = 0
        self.retired: list[str] = []

    def inspect_secret(self) -> dict[str, Any]:
        return {"name": self.name, "versions": [dict(item) for item in self._versions]}

    def rotate_secret(self, created_at: float, version_id: str | None = None) -> dict[str, Any]:
        timestamp = _num(created_at, "created_at", 0.0)
        if self._versions and timestamp < self._versions[0]["created_at"]:
            raise SystemError("new version must not predate the current version")
        if version_id is None:
            highest = 0
            for item in self._versions:
                match = re.match(r"^v(\d+)$", item["version_id"])
                if match:
                    highest = max(highest, int(match.group(1)))
            chosen = f"v{highest + 1}"
        else:
            chosen = version_id
            if not isinstance(chosen, str) or not _VERSION_ID_RE.match(chosen):
                raise SystemError("secret version_id is invalid")
        if any(item["version_id"] == chosen for item in self._versions):
            raise SystemError(f"duplicate version_id: {chosen}")
        record = {"version_id": chosen, "created_at": timestamp,
                  "fingerprint": _secret_fingerprint(self.name, chosen, timestamp)}
        self._versions.insert(0, record)
        self.rotations += 1
        return dict(record)

    def retire_version(self, version_id: str) -> bool:
        for index, item in enumerate(self._versions):
            if item["version_id"] == version_id:
                del self._versions[index]
                self.retired.append(version_id)
                return True
        return False


class _SecretReference:
    """Embedded handler for secret inspect, plan, rotate, and status contracts."""

    def __init__(self, provider: _SecretProvider, interval_days: int = 1,
                 grace_days: int = 0, retain_versions: int = 2,
                 clock: Callable[[], float] | None = None) -> None:
        self.provider = provider
        self.interval_days = _int(interval_days, "interval_days", 1)
        self.grace_days = _int(grace_days, "grace_days", 0)
        self.retain_versions = _int(retain_versions, "retain_versions", 1)
        if self.interval_days > 3650 or self.grace_days > 3650 or self.retain_versions > 10:
            raise SystemError("rotation policy is outside supported bounds")
        self.clock = clock or (lambda: 0.0)

    @property
    def due_seconds(self) -> float:
        return float(self.interval_days) * 86_400.0

    @property
    def stale_seconds(self) -> float:
        return float(self.interval_days + self.grace_days) * 86_400.0

    def _inspect(self) -> dict[str, Any]:
        raw = self.provider.inspect_secret()
        if not isinstance(raw, Mapping):
            raise SystemError("secret observation must be a mapping")
        if _FORBIDDEN_SECRET_KEYS & set(raw.keys()):
            raise SystemError("secret observation contains forbidden secret material keys")
        name = _secret_name(raw.get("name"))
        raw_versions = raw.get("versions")
        if isinstance(raw_versions, (str, bytes)) or not isinstance(raw_versions, Sequence):
            raise SystemError("secret versions must be a sequence")
        versions: list[dict[str, Any]] = []
        seen: set[str] = set()
        for item in raw_versions:
            if not isinstance(item, Mapping):
                raise SystemError("secret version must be a mapping")
            if _FORBIDDEN_SECRET_KEYS & set(item.keys()):
                raise SystemError("secret version contains forbidden secret material keys")
            version_id = item.get("version_id")
            if not isinstance(version_id, str) or not _VERSION_ID_RE.match(version_id):
                raise SystemError("secret version_id is invalid")
            if version_id in seen:
                raise SystemError(f"duplicate version_id: {version_id}")
            created_at = _num(item.get("created_at"), "created_at", 0.0)
            fingerprint = item.get("fingerprint")
            if not isinstance(fingerprint, str) or not _FINGERPRINT_RE.match(fingerprint):
                raise SystemError("fingerprint must be 8-64 lowercase hex characters")
            if versions and created_at > versions[-1]["created_at"]:
                raise SystemError("secret versions must be ordered newest first")
            seen.add(version_id)
            versions.append({"version_id": version_id, "created_at": created_at,
                             "fingerprint": fingerprint})
        return {"name": name, "versions": versions}

    @staticmethod
    def _public(observation: Mapping[str, Any]) -> dict[str, Any]:
        return {"name": observation["name"],
                "versions": [{"version_id": item["version_id"],
                              "created_at": item["created_at"],
                              "fingerprint": _redact(item["fingerprint"])}
                             for item in observation["versions"]]}

    def _status(self, observation: Mapping[str, Any], now: float) -> dict[str, Any]:
        versions = observation["versions"]
        if not versions:
            return {"name": observation["name"], "state": "missing", "current_version": None,
                    "due_at": None, "stale_at": None, "seconds_until_due": None,
                    "seconds_overdue": None, "needs_rotation": True, "version_count": 0,
                    "now": now}
        current = versions[0]
        due_at = current["created_at"] + self.due_seconds
        stale_at = current["created_at"] + self.stale_seconds
        if now < due_at:
            state, until_due, overdue, needs = "healthy", due_at - now, 0.0, False
        elif now < stale_at:
            state, until_due, overdue, needs = "due", 0.0, now - due_at, True
        else:
            state, until_due, overdue, needs = "overdue", 0.0, now - due_at, True
        public_current = {"version_id": current["version_id"],
                          "created_at": current["created_at"],
                          "fingerprint": _redact(current["fingerprint"])}
        return {"name": observation["name"], "state": state,
                "current_version": public_current, "due_at": due_at, "stale_at": stale_at,
                "seconds_until_due": until_due, "seconds_overdue": overdue,
                "needs_rotation": needs, "version_count": len(versions), "now": now}

    def _build_plan(self, observation: Mapping[str, Any], now: float) -> dict[str, Any]:
        status = self._status(observation, now)
        actions: list[dict[str, Any]] = []
        if status["needs_rotation"]:
            actions.append({"kind": "rotate", "target": observation["name"],
                            "reason": f"rotation state is {status['state']}"})
        keep_slots = self.retain_versions - (1 if status["needs_rotation"] else 0)
        kept = 0
        retirees: list[dict[str, Any]] = []
        for version in observation["versions"]:
            stale = now >= version["created_at"] + self.stale_seconds
            if not stale and kept < keep_slots:
                kept += 1
            else:
                retirees.append(version)
        for version in sorted(retirees, key=lambda v: (v["created_at"], v["version_id"])):
            stale = now >= version["created_at"] + self.stale_seconds
            actions.append({"kind": "retire", "target": version["version_id"],
                            "reason": "stale beyond grace window" if stale
                            else "retained version limit",
                            "version_id": version["version_id"]})
        converged = not actions
        reason = status["state"] if status["needs_rotation"] else (
            "prune_versions" if actions else "converged")
        return {"name": observation["name"], "actions": actions, "status": status,
                "reason": reason, "converged": converged, "now": now}

    def inspect_secret(self) -> dict[str, Any]:
        return self._public(self._inspect())

    def rotation_status(self) -> dict[str, Any]:
        now = _clock(self.clock)
        return self._status(self._inspect(), now)

    def plan_rotation(self) -> dict[str, Any]:
        now = _clock(self.clock)
        return self._build_plan(self._inspect(), now)

    def rotate_secret(self) -> dict[str, Any]:
        now = _clock(self.clock)
        before = self._inspect()
        plan = self._build_plan(before, now)
        diagnostics: list[dict[str, Any]] = []
        if plan["converged"]:
            diagnostics.append(_diag("info", "secret.converged",
                                     "no rotation or retirement required",
                                     "example-secret-resource", state=plan["status"]["state"]))
            return {"name": before["name"], "rotated": False, "retired_versions": [],
                    "new_version": None, "missing_retirements": [],
                    "before": self._public(before), "after": self._public(before),
                    "status": plan["status"], "converged": True, "diagnostics": diagnostics}
        rotated = False
        new_version: dict[str, Any] | None = None
        retired: list[str] = []
        missing: list[str] = []
        for action in plan["actions"]:
            if action["kind"] == "rotate":
                raw = self.provider.rotate_secret(created_at=now)
                new_version = {"version_id": raw["version_id"],
                               "created_at": raw["created_at"],
                               "fingerprint": _redact(raw["fingerprint"])}
                rotated = True
                diagnostics.append(_diag("info", "secret.rotated",
                                         "created new metadata-only secret version",
                                         "example-secret-resource",
                                         version_id=new_version["version_id"],
                                         fingerprint=new_version["fingerprint"]))
            elif action["kind"] == "retire":
                if self.provider.retire_version(action["version_id"]):
                    retired.append(action["version_id"])
                else:
                    missing.append(action["version_id"])
        after = self._inspect()
        status_after = self._status(after, now)
        converged = self._build_plan(after, now)["converged"]
        if retired:
            diagnostics.append(_diag("info", "secret.retired",
                                     "retired stale or surplus secret versions",
                                     "example-secret-resource", versions=retired))
        if missing:
            diagnostics.append(_diag("warning", "secret.missing_retirement",
                                     "provider reported planned retirement absent",
                                     "example-secret-resource", versions=missing))
        if converged:
            diagnostics.append(_diag("info", "secret.converged",
                                     "secret lifecycle converged after rotation",
                                     "example-secret-resource", state=status_after["state"]))
        else:
            diagnostics.append(_diag("warning", "secret.not_converged",
                                     "secret still requires lifecycle actions",
                                     "example-secret-resource", state=status_after["state"]))
        return {"name": before["name"], "rotated": rotated,
                "retired_versions": retired, "new_version": new_version,
                "missing_retirements": missing, "before": self._public(before),
                "after": self._public(after), "status": status_after,
                "converged": converged, "diagnostics": diagnostics}


def _zone(zone: Any) -> str:
    text = _text(zone, "zone", 253).lower().rstrip(".")
    labels = text.split(".")
    if len(text) > 253 or len(labels) < 2:
        raise SystemError("zone must contain at least two labels")
    for label in labels:
        if not label or len(label) > 63 or not _HOST_LABEL_RE.match(label):
            raise SystemError(f"invalid zone label: {label!r}")
    return text


def _owner(name: Any) -> str:
    text = _text(name, "record name", 253).lower().rstrip(".")
    if text == "@":
        return "@"
    if text.startswith("*."):
        text = text[2:]
    labels = text.split(".")
    if not text or len(text) > 253:
        raise SystemError("record owner name is invalid")
    for label in labels:
        if not label or len(label) > 63 or not _OWNER_LABEL_RE.match(label):
            raise SystemError(f"invalid record owner label: {label!r}")
    return text


def _dns_record(name: Any, record_type: Any, value: Any, ttl: Any) -> dict[str, Any]:
    owner = _owner(name)
    rtype = _text(record_type, "record_type", 8).upper()
    if rtype not in _DNS_TYPES:
        raise SystemError(f"record_type must be one of {_DNS_TYPES}")
    val = _text(value, "record value", 4096)
    if rtype == "CNAME":
        val = val.lower().rstrip(".")
    elif rtype == "AAAA":
        val = val.lower()
    elif rtype == "MX":
        parts = val.split()
        if len(parts) != 2 or not parts[0].isdigit():
            raise SystemError("MX value must be '<preference> <host>'")
        val = f"{int(parts[0])} {_zone(parts[1])}"
    ttl_value = _int(ttl, "ttl", 30)
    if ttl_value > 86_400:
        raise SystemError("ttl must be 30 to 86400 seconds")
    return {"name": owner, "record_type": rtype, "value": val, "ttl": ttl_value}


def _dns_key(record: Mapping[str, Any]) -> tuple[str, str, str]:
    return (record["name"], record["record_type"], record["value"])


def _dns_records(items: Any) -> list[dict[str, Any]]:
    if isinstance(items, (str, bytes)) or not isinstance(items, Sequence):
        raise SystemError("DNS records must be a sequence")
    seen: set[tuple[str, str, str]] = set()
    by_name: dict[str, set[str]] = {}
    records: list[dict[str, Any]] = []
    for item in items:
        if not isinstance(item, Mapping):
            raise SystemError("DNS records must be mappings")
        record = _dns_record(item.get("name"), item.get("record_type"),
                              item.get("value"), item.get("ttl"))
        key = _dns_key(record)
        if key in seen:
            raise SystemError(f"duplicate DNS record: {key}")
        seen.add(key)
        by_name.setdefault(record["name"], set()).add(record["record_type"])
        records.append(record)
    for name, types in by_name.items():
        if "CNAME" in types and len(types) > 1:
            raise SystemError(f"CNAME record {name!r} cannot coexist with other record types")
    return sorted(records, key=_dns_key)


def _normalize_desired_dns(desired: Any) -> dict[str, Any]:
    if not isinstance(desired, Mapping):
        raise SystemError("desired DNS zone must be a mapping")
    return {"zone": _zone(desired.get("zone")),
            "records": _dns_records(desired.get("records", ()))}


class _DnsProvider:
    """In-memory DNS zone provider with atomic change application."""

    def __init__(self, zone: str, clock: Callable[[], float],
                 records: Sequence[Mapping[str, Any]] = ()) -> None:
        self.zone = _zone(zone)
        if not callable(clock):
            raise SystemError("clock must be callable")
        self._clock = clock
        validated = _dns_records(records)
        self._records = {_dns_key(record): record for record in validated}
        self._serial = 0
        self.audit: list[dict[str, Any]] = []

    def inspect_dns(self) -> dict[str, Any]:
        ordered = sorted(self._records.values(), key=_dns_key)
        return {"zone": self.zone, "records": [dict(record) for record in ordered],
                "serial": self._serial}

    def apply_dns_changes(self, changes: Sequence[Mapping[str, Any]]) -> int:
        if isinstance(changes, (str, bytes)) or not isinstance(changes, Sequence):
            raise SystemError("changes must be a sequence of mappings")
        if not changes:
            return 0
        if any(not isinstance(item, Mapping) for item in changes):
            raise SystemError("changes must contain mappings")
        timestamp = _clock(self._clock)
        records = {key: dict(record) for key, record in self._records.items()}
        audit: list[dict[str, Any]] = []
        for change in changes:
            action = change.get("action")
            record = _dns_record(change.get("name"), change.get("record_type"),
                                 change.get("value"), change.get("ttl"))
            key = _dns_key(record)
            if action == "create":
                if key in records:
                    raise SystemError(f"record already exists: {key}")
                records[key] = record
            elif action == "delete":
                if key not in records:
                    raise SystemError(f"record does not exist: {key}")
                del records[key]
            elif action == "update_ttl":
                if key not in records:
                    raise SystemError(f"record does not exist: {key}")
                records[key] = record
            else:
                raise SystemError(f"unknown DNS action: {action!r}")
            audit.append({"action": action, "name": record["name"],
                          "record_type": record["record_type"], "value": record["value"],
                          "at": timestamp})
        _dns_records(list(records.values()))
        self._records = records
        self._serial += 1
        self.audit.extend(audit)
        return len(changes)


class _DnsReference:
    """Embedded handler for DNS inspect, plan, apply, and diff contracts."""

    def __init__(self, provider: _DnsProvider) -> None:
        self.provider = provider

    def _observe(self) -> dict[str, Any]:
        raw = self.provider.inspect_dns()
        if not isinstance(raw, Mapping):
            raise SystemError("DNS observation must be a mapping")
        zone = _zone(raw.get("zone"))
        records = _dns_records(raw.get("records", ()))
        serial = _int(raw.get("serial", 0), "serial", 0)
        return {"zone": zone, "records": records, "serial": serial}

    @staticmethod
    def _public(observation: Mapping[str, Any]) -> dict[str, Any]:
        return {"zone": observation["zone"],
                "records": [dict(record) for record in observation["records"]],
                "serial": observation["serial"]}

    @staticmethod
    def _diff(obs: Mapping[str, Any], desired: Mapping[str, Any]) -> dict[str, Any]:
        if obs["zone"] != desired["zone"]:
            raise SystemError("observed zone does not match desired zone")
        obs_map = {_dns_key(r): r for r in obs["records"]}
        des_map = {_dns_key(r): r for r in desired["records"]}
        added = [des_map[k] for k in sorted(set(des_map) - set(obs_map))]
        removed = [obs_map[k] for k in sorted(set(obs_map) - set(des_map))]
        ttl_changed: list[dict[str, Any]] = []
        for key in sorted(set(des_map) & set(obs_map)):
            if des_map[key]["ttl"] != obs_map[key]["ttl"]:
                ttl_changed.append({"record": dict(des_map[key]),
                                    "previous_ttl": obs_map[key]["ttl"],
                                    "new_ttl": des_map[key]["ttl"]})
        converged = not (added or removed or ttl_changed)
        return {"zone": desired["zone"], "added": added, "removed": removed,
                "ttl_changed": ttl_changed,
                "change_count": len(added) + len(removed) + len(ttl_changed),
                "converged": converged}

    @staticmethod
    def _build_plan(obs: Mapping[str, Any], desired: Mapping[str, Any]) -> dict[str, Any]:
        diff = _DnsReference._diff(obs, desired)
        changes: list[dict[str, Any]] = []
        for record in diff["removed"]:
            changes.append({"kind": "delete", **record, "previous_ttl": None,
                            "reason": "record not in desired state"})
        for change in diff["ttl_changed"]:
            record = change["record"]
            changes.append({"kind": "update_ttl", **record,
                            "previous_ttl": change["previous_ttl"], "reason": "ttl differs"})
        for record in diff["added"]:
            changes.append({"kind": "create", **record, "previous_ttl": None,
                            "reason": "record missing"})
        return {"zone": desired["zone"], "changes": changes, "diff": diff,
                "converged": diff["converged"]}

    def inspect_dns(self) -> dict[str, Any]:
        return self._public(self._observe())

    def dns_diff(self, desired: Mapping[str, Any]) -> dict[str, Any]:
        return self._diff(self._observe(), _normalize_desired_dns(desired))

    def plan_dns_changes(self, desired: Mapping[str, Any]) -> dict[str, Any]:
        return self._build_plan(self._observe(), _normalize_desired_dns(desired))

    def apply_dns_changes(self, desired: Mapping[str, Any],
                          plan: Mapping[str, Any] | None = None) -> dict[str, Any]:
        spec = _normalize_desired_dns(desired)
        before = self._observe()
        if before["zone"] != spec["zone"]:
            raise SystemError("observed zone does not match desired zone")
        active = self._build_plan(before, spec) if plan is None else plan
        if active.get("zone") != spec["zone"]:
            raise SystemError("plan zone does not match desired zone")
        if not active["changes"]:
            active = self._build_plan(before, spec)
        diagnostics: list[dict[str, Any]] = []
        if not active["changes"]:
            diagnostics.append(_diag("info", "dns.converged",
                                     "no changes required; provider untouched",
                                     "example-dns-resource", zone=spec["zone"]))
            return {"zone": spec["zone"], "applied_changes": [], "applied_count": 0,
                    "before": self._public(before), "after": self._public(before),
                    "converged": True, "diagnostics": diagnostics}
        payload = [{"action": change["kind"], "name": change["name"],
                    "record_type": change["record_type"], "value": change["value"],
                    "ttl": change["ttl"]} for change in active["changes"]]
        applied = self.provider.apply_dns_changes(payload)
        if applied != len(payload):
            raise SystemError("provider returned an invalid applied change count")
        after = self._observe()
        post = self._diff(after, spec)
        converged = post["converged"]
        diagnostics.append(_diag("info", "dns.applied",
                                 "provider applied all planned DNS changes",
                                 "example-dns-resource", changes=applied,
                                 serial=after["serial"]))
        if converged:
            diagnostics.append(_diag("info", "dns.converged",
                                     "zone matches desired records after apply",
                                     "example-dns-resource", zone=spec["zone"]))
        else:
            diagnostics.append(_diag("warning", "dns.not_converged",
                                     "zone still differs after apply",
                                     "example-dns-resource",
                                     remaining=post["change_count"]))
        return {"zone": spec["zone"],
                "applied_changes": [dict(change) for change in active["changes"]],
                "applied_count": applied, "before": self._public(before),
                "after": self._public(after), "converged": converged,
                "diagnostics": diagnostics}


def _cluster_node(node_id: Any, template: Any, state: Any = "ready",
                  drain_started_at: Any = None) -> dict[str, Any]:
    if not isinstance(node_id, str) or not _NAME_RE.match(node_id):
        raise SystemError("node_id is invalid")
    if not isinstance(template, str) or not _NAME_RE.match(template):
        raise SystemError("node template is invalid")
    if state not in ("ready", "draining", "not_ready"):
        raise SystemError("node state must be ready, draining, or not_ready")
    if state == "draining":
        if drain_started_at is None:
            raise SystemError("draining node requires drain_started_at")
        timestamp: float | None = _num(drain_started_at, "drain_started_at", 0.0)
    elif drain_started_at is not None:
        raise SystemError("only draining nodes may set drain_started_at")
    else:
        timestamp = None
    return {"node_id": node_id, "template": template, "state": state,
            "drain_started_at": timestamp}


def _cluster_desired(name: Any, replicas: Any, node_template: Any = "standard-1",
                     drain_timeout: Any = 300) -> dict[str, Any]:
    if not isinstance(name, str) or not _NAME_RE.match(name):
        raise SystemError("cluster name is invalid")
    if not isinstance(node_template, str) or not _NAME_RE.match(node_template):
        raise SystemError("node_template is invalid")
    count = _int(replicas, "replicas", 0)
    timeout = _int(drain_timeout, "drain_timeout", 0)
    if count > 10_000 or timeout > 86_400:
        raise SystemError("cluster desired values are outside supported bounds")
    return {"name": name, "replicas": count, "node_template": node_template,
            "drain_timeout": timeout}


def _cluster_limits(min_nodes: Any, max_nodes: Any, max_surge: Any = 1,
                    max_unavailable: Any = 1) -> dict[str, int]:
    minimum = _int(min_nodes, "min_nodes", 0)
    maximum = _int(max_nodes, "max_nodes", 1)
    surge = _int(max_surge, "max_surge", 1)
    unavailable = _int(max_unavailable, "max_unavailable", 1)
    if minimum > maximum or maximum > 10_000 or surge > 100 or unavailable > 100:
        raise SystemError("cluster limits are invalid")
    return {"min_nodes": minimum, "max_nodes": maximum,
            "max_surge": surge, "max_unavailable": unavailable}


class _ClusterProvider:
    """In-memory compute cluster provider with atomic apply and drain timeouts."""

    def __init__(self, name: str, clock: Callable[[], float],
                 nodes: Sequence[Mapping[str, Any]] = ()) -> None:
        if not isinstance(name, str) or not _NAME_RE.match(name):
            raise SystemError("cluster name is invalid")
        if not callable(clock):
            raise SystemError("clock must be callable")
        self.name = name
        self._clock = clock
        self._nodes: dict[str, dict[str, Any]] = {}
        for item in nodes:
            node = _cluster_node(item.get("node_id"), item.get("template"),
                                 item.get("state", "ready"), item.get("drain_started_at"))
            if node["node_id"] in self._nodes:
                raise SystemError(f"duplicate initial node_id: {node['node_id']}")
            self._nodes[node["node_id"]] = node
        self._generation = 0

    def inspect_cluster(self) -> dict[str, Any]:
        return {"name": self.name,
                "nodes": [dict(self._nodes[key]) for key in sorted(self._nodes)],
                "generation": self._generation}

    def apply_cluster_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        if isinstance(actions, (str, bytes)) or not isinstance(actions, Sequence):
            raise SystemError("actions must be a sequence of mappings")
        if not actions:
            return 0
        if any(not isinstance(item, Mapping) for item in actions):
            raise SystemError("actions must contain mappings")
        timestamp = _clock(self._clock)
        nodes = {key: dict(node) for key, node in self._nodes.items()}
        for action in actions:
            kind = action.get("action")
            node_id = action.get("node_id")
            if not isinstance(node_id, str) or not _NAME_RE.match(node_id):
                raise SystemError("node_id is invalid")
            if kind == "add_node":
                if node_id in nodes:
                    raise SystemError(f"node already exists: {node_id}")
                nodes[node_id] = _cluster_node(node_id, action.get("template"), "ready")
            elif kind == "drain_node":
                node = nodes.get(node_id)
                if node is None or node["state"] != "ready":
                    raise SystemError(f"only ready nodes can drain: {node_id}")
                nodes[node_id] = _cluster_node(node_id, node["template"], "draining", timestamp)
            elif kind == "remove_node":
                node = nodes.get(node_id)
                if node is None:
                    raise SystemError(f"node does not exist: {node_id}")
                timeout = _int(action.get("drain_timeout", 0), "drain_timeout", 0)
                if node["state"] == "draining":
                    elapsed = timestamp - (node["drain_started_at"] or 0.0)
                    if elapsed < timeout:
                        raise SystemError(f"drain timeout has not elapsed for {node_id}")
                elif node["state"] != "not_ready":
                    raise SystemError("only draining or not-ready nodes can be removed")
                del nodes[node_id]
            else:
                raise SystemError(f"unknown cluster action: {kind!r}")
        self._nodes = nodes
        self._generation += 1
        return len(actions)


class _ClusterReference:
    """Embedded handler for cluster inspect, plan, apply, and drift contracts."""

    def __init__(self, provider: _ClusterProvider) -> None:
        self.provider = provider

    def _observe(self) -> dict[str, Any]:
        raw = self.provider.inspect_cluster()
        if not isinstance(raw, Mapping):
            raise SystemError("cluster observation must be a mapping")
        name = raw.get("name")
        if not isinstance(name, str) or not _NAME_RE.match(name):
            raise SystemError("cluster name is invalid")
        raw_nodes = raw.get("nodes", ())
        if isinstance(raw_nodes, (str, bytes)) or not isinstance(raw_nodes, Sequence):
            raise SystemError("cluster nodes must be a sequence")
        nodes: dict[str, dict[str, Any]] = {}
        for item in raw_nodes:
            if not isinstance(item, Mapping):
                raise SystemError("cluster nodes must be mappings")
            node = _cluster_node(item.get("node_id"), item.get("template"),
                                 item.get("state", "ready"), item.get("drain_started_at"))
            if node["node_id"] in nodes:
                raise SystemError(f"duplicate node_id: {node['node_id']}")
            nodes[node["node_id"]] = node
        generation = _int(raw.get("generation", 0), "generation", 0)
        return {"name": name, "nodes": nodes, "generation": generation}

    @staticmethod
    def _public(obs: Mapping[str, Any]) -> dict[str, Any]:
        return {"name": obs["name"],
                "nodes": [dict(obs["nodes"][key]) for key in sorted(obs["nodes"])],
                "generation": obs["generation"]}

    @staticmethod
    def _drift(obs: Mapping[str, Any], desired: Mapping[str, Any]) -> dict[str, Any]:
        nodes = [obs["nodes"][key] for key in sorted(obs["nodes"])]
        template = desired["node_template"]
        ready = sum(1 for n in nodes if n["state"] == "ready" and n["template"] == template)
        wrong = sum(1 for n in nodes if n["template"] != template)
        draining = sum(1 for n in nodes if n["state"] == "draining")
        not_ready = sum(1 for n in nodes if n["state"] == "not_ready")
        delta = ready - desired["replicas"]
        converged = (delta == 0 and wrong == 0 and draining == 0 and not_ready == 0
                     and len(nodes) == desired["replicas"])
        reasons: list[str] = []
        if converged:
            reasons.append("converged")
        else:
            if delta < 0:
                reasons.append("replicas_short")
            elif delta > 0:
                reasons.append("replicas_surplus")
            if wrong:
                reasons.append("template_mismatch")
            if draining:
                reasons.append("nodes_draining")
            if not_ready:
                reasons.append("nodes_not_ready")
        return {"name": obs["name"], "desired_replicas": desired["replicas"],
                "ready_replicas": ready, "delta": delta, "missing_replicas": max(0, -delta),
                "surplus_replicas": max(0, delta), "total_nodes": len(nodes),
                "wrong_template": wrong, "draining": draining, "not_ready": not_ready,
                "converged": converged, "reasons": reasons}

    def _build_plan(self, obs: Mapping[str, Any], desired: Mapping[str, Any],
                    limits: Mapping[str, int], now: float) -> dict[str, Any]:
        nodes = [obs["nodes"][key] for key in sorted(obs["nodes"])]
        diagnostics: list[dict[str, Any]] = []
        waiting = False
        removals: list[tuple[dict[str, Any], str]] = []
        for node in nodes:
            if node["state"] == "draining":
                elapsed = now - (node["drain_started_at"] or 0.0)
                if elapsed >= desired["drain_timeout"]:
                    removals.append((node, "drain timeout elapsed"))
                else:
                    waiting = True
                    diagnostics.append(_diag(
                        "info", "cluster.waiting_drain", "node is still draining",
                        "example-cluster-resource", node_id=node["node_id"],
                        remaining_seconds=desired["drain_timeout"] - elapsed))
            elif node["state"] == "not_ready":
                removals.append((node, "node not ready"))
        ready_right = [n for n in nodes if n["state"] == "ready"
                       and n["template"] == desired["node_template"]]
        ready_wrong = [n for n in nodes if n["state"] == "ready"
                       and n["template"] != desired["node_template"]]
        keep_ready = ready_right[:desired["replicas"]]
        surplus_right = ready_right[desired["replicas"]:]
        drain_candidates = ([(n, "template mismatch") for n in ready_wrong]
                            + [(n, "scale down")
                               for n in sorted(surplus_right, key=lambda n: n["node_id"],
                                               reverse=True)])
        selected_drains = drain_candidates[:limits["max_unavailable"]]
        if len(drain_candidates) > limits["max_unavailable"]:
            waiting = True
            diagnostics.append(_diag(
                "warning", "cluster.limit_drain", "drain candidates exceed max_unavailable",
                "example-cluster-resource", candidates=len(drain_candidates),
                max_unavailable=limits["max_unavailable"]))
        deficit = max(0, desired["replicas"] - len(keep_ready))
        remaining = len(nodes) - len(removals)
        room = max(0, limits["max_nodes"] - remaining)
        surge_cap = min(deficit, limits["max_surge"])
        add_cap = min(surge_cap, room)
        if add_cap < deficit:
            waiting = True
            if surge_cap < deficit:
                diagnostics.append(_diag(
                    "warning", "cluster.limit_surge", "deficit exceeds per-plan surge cap",
                    "example-cluster-resource", deficit=deficit,
                    max_surge=limits["max_surge"]))
            if add_cap < surge_cap:
                diagnostics.append(_diag(
                    "warning", "cluster.limit_max_nodes", "max_nodes room limits additions",
                    "example-cluster-resource", room=room, wanted=surge_cap))
        existing = set(obs["nodes"])
        new_ids: list[str] = []
        index = 1
        while len(new_ids) < add_cap and index <= 2000:
            candidate = f"{obs['name']}-node-{index:03d}"
            if candidate not in existing and candidate not in new_ids:
                new_ids.append(candidate)
            index += 1
        if len(new_ids) < add_cap:
            raise SystemError("unable to allocate unique node identifiers")
        remove_actions = [{"action": "remove_node", "node_id": node["node_id"],
                           "reason": reason, "drain_timeout": desired["drain_timeout"]}
                          for node, reason in removals]
        add_actions = [{"action": "add_node", "node_id": node_id,
                        "template": desired["node_template"], "reason": "scale up or replace"}
                       for node_id in new_ids]
        drain_actions = [{"action": "drain_node", "node_id": node["node_id"],
                          "reason": reason} for node, reason in selected_drains]
        actions = remove_actions + add_actions + drain_actions
        converged = not actions and not waiting
        if remove_actions:
            diagnostics.append(_diag("info", "cluster.remove_planned",
                                     "planned node removals", "example-cluster-resource",
                                     count=len(remove_actions)))
        if add_actions:
            diagnostics.append(_diag("info", "cluster.add_planned",
                                     "planned node additions", "example-cluster-resource",
                                     count=len(add_actions)))
        if drain_actions:
            diagnostics.append(_diag("info", "cluster.drain_planned",
                                     "planned node drains", "example-cluster-resource",
                                     count=len(drain_actions)))
        if converged:
            diagnostics.append(_diag("info", "cluster.converged",
                                     "cluster already matches desired state",
                                     "example-cluster-resource",
                                     replicas=desired["replicas"]))
        return {"name": obs["name"], "desired_replicas": desired["replicas"],
                "actions": actions, "converged": converged, "waiting": waiting,
                "diagnostics": diagnostics, "now": now}

    def inspect_cluster(self) -> dict[str, Any]:
        return self._public(self._observe())

    def cluster_drift(self, desired: Mapping[str, Any]) -> dict[str, Any]:
        spec = _cluster_desired(desired["name"], desired["replicas"],
                                desired["node_template"], desired["drain_timeout"])
        return self._drift(self._observe(), spec)

    def plan_scaling(self, desired: Mapping[str, Any],
                     limits: Mapping[str, Any]) -> dict[str, Any]:
        spec = _cluster_desired(desired["name"], desired["replicas"],
                                desired["node_template"], desired["drain_timeout"])
        bounds = _cluster_limits(limits["min_nodes"], limits["max_nodes"],
                                 limits["max_surge"], limits["max_unavailable"])
        if not bounds["min_nodes"] <= spec["replicas"] <= bounds["max_nodes"]:
            raise SystemError("desired replicas fall outside cluster limits")
        now = _clock(self.provider._clock)
        obs = self._observe()
        if obs["name"] != spec["name"]:
            raise SystemError("observed cluster name does not match desired name")
        return self._build_plan(obs, spec, bounds, now)

    def apply_cluster_plan(self, desired: Mapping[str, Any], limits: Mapping[str, Any],
                           plan: Mapping[str, Any] | None = None) -> dict[str, Any]:
        spec = _cluster_desired(desired["name"], desired["replicas"],
                                desired["node_template"], desired["drain_timeout"])
        bounds = _cluster_limits(limits["min_nodes"], limits["max_nodes"],
                                 limits["max_surge"], limits["max_unavailable"])
        if not bounds["min_nodes"] <= spec["replicas"] <= bounds["max_nodes"]:
            raise SystemError("desired replicas fall outside cluster limits")
        now = _clock(self.provider._clock)
        before = self._observe()
        if before["name"] != spec["name"]:
            raise SystemError("observed cluster name does not match desired name")
        active = self._build_plan(before, spec, bounds, now) if plan is None else plan
        if active.get("name") != spec["name"]:
            raise SystemError("plan name does not match desired cluster name")
        if not active.get("actions"):
            active = self._build_plan(before, spec, bounds, now)
        diagnostics: list[dict[str, Any]] = list(active.get("diagnostics", []))
        if not active["actions"]:
            drift = self._drift(before, spec)
            diagnostics.append(_diag("info", "cluster.converged",
                                     "no cluster actions required; provider untouched",
                                     "example-cluster-resource",
                                     replicas=spec["replicas"]))
            return {"name": spec["name"], "applied_actions": [], "applied_count": 0,
                    "before": self._public(before), "after": self._public(before),
                    "drift_after": drift, "converged": drift["converged"],
                    "diagnostics": diagnostics}
        applied = self.provider.apply_cluster_plan(active["actions"])
        if applied != len(active["actions"]):
            raise SystemError("provider returned an invalid applied action count")
        after = self._observe()
        drift_after = self._drift(after, spec)
        converged = drift_after["converged"]
        diagnostics.append(_diag("info", "cluster.applied",
                                 "provider applied all planned cluster actions",
                                 "example-cluster-resource", actions=applied,
                                 generation=after["generation"]))
        if converged:
            diagnostics.append(_diag("info", "cluster.converged",
                                     "cluster matches desired state after apply",
                                     "example-cluster-resource",
                                     replicas=spec["replicas"]))
        else:
            diagnostics.append(_diag("warning", "cluster.not_converged",
                                     "cluster still differs after apply",
                                     "example-cluster-resource",
                                     reasons=drift_after["reasons"]))
        return {"name": spec["name"],
                "applied_actions": [dict(action) for action in active["actions"]],
                "applied_count": applied, "before": self._public(before),
                "after": self._public(after), "drift_after": drift_after,
                "converged": converged, "diagnostics": diagnostics}


def _normalize_options(payload: Mapping[str, Any] | None) -> dict[str, Any]:
    merged = dict(DEFAULT_OPTIONS)
    merged.update({} if payload is None else dict(payload))
    return {
        "clock_start": _num(merged["clock_start"], "clock_start", 0.0),
        "queue_name": _text(merged["queue_name"], "queue_name", 128),
        "queue_depth": _int(merged["queue_depth"], "queue_depth", 0),
        "queue_desired_depth": _int(merged["queue_desired_depth"], "queue_desired_depth", 0),
        "queue_max_produce": _int(merged["queue_max_produce"], "queue_max_produce", 1),
        "queue_tolerance": _int(merged["queue_tolerance"], "queue_tolerance", 0),
        "bucket_name": _bucket_name(merged["bucket_name"]),
        "secret_name": _secret_name(merged["secret_name"]),
        "dns_zone": _zone(merged["dns_zone"]),
        "cluster_name": _text(merged["cluster_name"], "cluster_name", 64),
    }


def simulate_reconciliation(payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic five-resource reconciliation pipeline offline."""
    options = _normalize_options(payload)
    clock = _InjectedClock(options["clock_start"])
    trace: list[dict[str, Any]] = []
    diagnostics: list[dict[str, Any]] = []
    steps: dict[str, Any] = {}

    queue = _QueueReference(_QueueProvider(options["queue_depth"]), options["queue_name"],
                            options["queue_desired_depth"], options["queue_max_produce"],
                            options["queue_tolerance"], clock)
    queue_observed = queue.observe()
    queue_plan = queue.plan(queue_observed)
    queue_drift_before = queue.drift(queue_observed)
    queue_passes: list[dict[str, Any]] = []
    for _ in range(64):
        report = queue.reconcile()
        queue_passes.append(report)
        diagnostics.extend(report["diagnostics"])
        if report["converged"] or report["action"] != "produce":
            break
    queue_drift_after = queue.drift()
    queue_converged = bool(queue_passes and queue_passes[-1]["converged"])
    steps["queue"] = {"id": "example-resource", "name": queue.name,
                      "observed": queue_observed, "plan": queue_plan,
                      "drift_before": queue_drift_before, "passes": queue_passes,
                      "drift_after": queue_drift_after, "converged": queue_converged}
    trace.append({"step": 1, "resource": "example-resource", "capability": "reconcile",
                  "passes": len(queue_passes), "converged": queue_converged})
    clock.advance(5.0)

    bucket_provider = _BucketProvider(
        options["bucket_name"], clock, versioning=False, retention=None,
        objects=(_object_spec("archive/report.txt", "stale summary", "text/plain"),
                 _object_spec("legacy/obsolete.txt", "retire me", "text/plain")))
    bucket = _BucketReference(bucket_provider)
    bucket_desired = {"name": options["bucket_name"], "versioning": True,
                      "retention": {"mode": "governance", "days": 30},
                      "objects": (
                          _object_spec("daily/summary.txt", "reconciled summary",
                                       "text/plain", {"tier": "hot"}),
                          _object_spec("daily/detail.txt", "reconciled detail",
                                       "text/plain", {"tier": "hot"}),
                          _object_spec("archive/report.txt", "fresh summary", "text/plain"))}
    bucket_observation = bucket.inspect_bucket()
    bucket_diff_before = bucket.bucket_diff(bucket_desired)
    bucket_plan = bucket.plan_bucket(bucket_desired)
    bucket_apply = bucket.apply_bucket(bucket_desired, bucket_plan)
    bucket_diff_after = bucket.bucket_diff(bucket_desired)
    diagnostics.extend(bucket_apply["diagnostics"])
    bucket_converged = bool(bucket_apply["converged"] and bucket_diff_after["converged"])
    steps["bucket"] = {"id": "example-bucket-resource",
                       "observation_before": bucket_observation,
                       "diff_before": bucket_diff_before,
                       "plan": _BucketReference._public_plan(bucket_plan),
                       "apply": bucket_apply, "diff_after": bucket_diff_after,
                       "converged": bucket_converged}
    trace.append({"step": 2, "resource": "example-bucket-resource",
                  "capability": "apply_bucket", "actions": bucket_apply["applied_count"],
                  "converged": bucket_converged})
    clock.advance(5.0)

    secret_provider = _SecretProvider(options["secret_name"], initial_versions=(("v1", 0.0),))
    secret = _SecretReference(secret_provider, interval_days=1, grace_days=0,
                              retain_versions=2, clock=clock)
    secret_status_before = secret.rotation_status()
    secret_plan = secret.plan_rotation()
    secret_rotate = secret.rotate_secret()
    secret_status_after = secret.rotation_status()
    secret_plan_after = secret.plan_rotation()
    diagnostics.extend(secret_rotate["diagnostics"])
    secret_converged = bool(secret_rotate["converged"] and secret_plan_after["converged"]
                            and secret_status_after["state"] == "healthy")
    steps["secret"] = {"id": "example-secret-resource",
                       "policy": {"interval_days": 1, "grace_days": 0,
                                  "retain_versions": 2},
                       "status_before": secret_status_before, "plan": secret_plan,
                       "rotate": secret_rotate, "status_after": secret_status_after,
                       "plan_after": secret_plan_after, "converged": secret_converged}
    trace.append({"step": 3, "resource": "example-secret-resource",
                  "capability": "rotate_secret", "converged": secret_converged})
    clock.advance(5.0)

    dns_provider = _DnsProvider(
        options["dns_zone"], clock,
        records=(_dns_record("api", "A", "192.0.2.10", 300),
                 _dns_record("legacy", "TXT", "retire", 300)))
    dns = _DnsReference(dns_provider)
    dns_desired = {"zone": options["dns_zone"],
                   "records": (_dns_record("api", "A", "192.0.2.10", 600),
                               _dns_record("www", "A", "192.0.2.20", 300),
                               _dns_record("@", "MX", "10 mail.example.com", 3600))}
    dns_observation = dns.inspect_dns()
    dns_diff_before = dns.dns_diff(dns_desired)
    dns_plan = dns.plan_dns_changes(dns_desired)
    dns_apply = dns.apply_dns_changes(dns_desired, dns_plan)
    dns_diff_after = dns.dns_diff(dns_desired)
    diagnostics.extend(dns_apply["diagnostics"])
    dns_converged = bool(dns_apply["converged"] and dns_diff_after["converged"])
    steps["dns"] = {"id": "example-dns-resource", "observation_before": dns_observation,
                    "diff_before": dns_diff_before, "plan": dns_plan, "apply": dns_apply,
                    "diff_after": dns_diff_after, "serial": dns_apply["after"]["serial"],
                    "converged": dns_converged}
    trace.append({"step": 4, "resource": "example-dns-resource",
                  "capability": "apply_dns_changes",
                  "changes": dns_apply["applied_count"], "converged": dns_converged})
    clock.advance(5.0)

    cluster_provider = _ClusterProvider(
        options["cluster_name"], clock,
        nodes=(_cluster_node(f"{options['cluster_name']}-node-001", "std-1", "ready"),))
    cluster = _ClusterReference(cluster_provider)
    cluster_desired = _cluster_desired(options["cluster_name"], 2, "std-2", 60)
    cluster_limits = _cluster_limits(0, 4, 1, 1)
    cluster_observation_before = cluster.inspect_cluster()
    cluster_drift_before = cluster.cluster_drift(cluster_desired)
    cluster_passes: list[dict[str, Any]] = []
    for pass_index in range(4):
        plan = cluster.plan_scaling(cluster_desired, cluster_limits)
        apply_result = cluster.apply_cluster_plan(cluster_desired, cluster_limits, plan)
        diagnostics.extend(apply_result["diagnostics"])
        cluster_passes.append({"pass": pass_index + 1, "plan": plan, "apply": apply_result})
        if apply_result["converged"] or apply_result["applied_count"] == 0:
            break
        clock.advance(float(cluster_desired["drain_timeout"]) + 1.0)
    cluster_observation_after = cluster.inspect_cluster()
    cluster_drift_after = cluster.cluster_drift(cluster_desired)
    cluster_converged = bool(cluster_passes
                             and cluster_passes[-1]["apply"]["converged"]
                             and cluster_drift_after["converged"])
    steps["cluster"] = {"id": "example-cluster-resource", "limits": dict(cluster_limits),
                        "observation_before": cluster_observation_before,
                        "drift_before": cluster_drift_before, "passes": cluster_passes,
                        "observation_after": cluster_observation_after,
                        "drift_after": cluster_drift_after, "converged": cluster_converged}
    trace.append({"step": 5, "resource": "example-cluster-resource",
                  "capability": "apply_cluster_plan",
                  "passes": len(cluster_passes), "converged": cluster_converged})

    errors: list[str] = []
    if not queue_converged:
        errors.append("queue: depth did not converge within tolerance")
    if not bucket_converged:
        errors.append("bucket: bucket state did not converge")
    if not secret_converged:
        errors.append("secret: secret lifecycle did not converge")
    if not dns_converged:
        errors.append("dns: zone records did not converge")
    if not cluster_converged:
        errors.append("cluster: cluster state did not converge")
    converged = not errors
    return {"status": "ok" if converged else "error", "converged": converged,
            "clock_start": options["clock_start"], "clock_end": clock.now,
            "order": list(MODULES), "steps": steps, "trace": trace,
            "diagnostics": diagnostics, "errors": errors}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities),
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
    unknown = sorted(set(options) - set(DEFAULT_OPTIONS))
    if unknown:
        result["status"] = "error"
        result["reason"] = "unknown payload keys"
        result["errors"] = errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]
        return result
    try:
        outcome = simulate_reconciliation(options)
    except SystemError as exc:
        result["status"] = "error"
        result["reason"] = "invalid demo options"
        result["errors"] = errors + [f"INVALID_OPTIONS: {exc}"]
        return result
    result["status"] = outcome["status"]
    result["converged"] = outcome["converged"]
    result["result"] = outcome
    result["trace"] = outcome["trace"]
    result["diagnostics"] = result["diagnostics"] + outcome["diagnostics"]
    result["errors"] = errors + outcome["errors"]
    if not outcome["converged"]:
        result["reason"] = "reconciliation did not converge"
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
module_count: 5
converged: true
```

```python
def test_resource_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-resource",
        "example-bucket-resource",
        "example-secret-resource",
        "example-dns-resource",
        "example-cluster-resource",
    )
    assert report.dependencies["example-cluster-resource"] == ("example-dns-resource",)
    assert len(report.edges) == 4
    assert len(RESOURCE_CAPABILITIES) == 20
    assert set(RESOURCE_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    ownership = inventory()["capabilities"]
    assert all(len(owners) == 1 for owners in ownership.values())


def test_registry_validation_errors():
    duplicate = RESOURCES + (RESOURCES[0],)
    codes = {item.code for item in validate_registry(duplicate)}
    assert "DUPLICATE_RESOURCE_ID" in codes
    conflict = RESOURCES + (ResourceSpec(
        id="example-extra", name="Extra", contract="x", desired_state="x",
        provider="x", guarantees=("g",), capabilities=("observe",),
        inputs=("i",), outputs=("o",)),)
    assert "CAPABILITY_CONFLICT" in {item.code for item in validate_registry(conflict)}
    empty = (ResourceSpec(
        id="", name=" ", contract="", desired_state="", provider="",
        guarantees=(), capabilities=(), inputs=(), outputs=()),)
    codes = {item.code for item in validate_registry(empty)}
    assert {
        "EMPTY_RESOURCE_ID", "EMPTY_RESOURCE_NAME", "EMPTY_CONTRACT",
        "EMPTY_DESIRED_STATE", "EMPTY_PROVIDER", "EMPTY_GUARANTEES",
        "EMPTY_CAPABILITIES", "EMPTY_INPUTS", "EMPTY_OUTPUTS",
    } <= codes
    local = (ResourceSpec(
        id="local", name="Local", contract="x", desired_state="x", provider="x",
        guarantees=("g",), capabilities=("cap", "cap"), inputs=("i",), outputs=("o",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {item.code for item in validate_registry(local)}
    own = (ResourceSpec(
        id="self", name="Self", contract="x", desired_state="x", provider="x",
        guarantees=("g",), capabilities=("s",), inputs=("i",), outputs=("o",),
        requires=("self", "missing", "missing")),)
    codes = {item.code for item in validate_registry(own)}
    assert {"SELF_REQUIREMENT", "UNKNOWN_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= codes


def test_graph_cycle_and_dangling_edges():
    a = ResourceSpec("a", "A", "x", "d", "p", ("g",), ("a1",), ("i",), ("o",),
                     requires=("b",))
    b = ResourceSpec("b", "B", "x", "d", "p", ("g",), ("b1",), ("i",), ("o",),
                     requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(item.code == "RESOURCE_CYCLE" for item in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {item.code for item in report.diagnostics}
    assert not report.ok
    assert {"DANGLING_EDGE_TARGET", "RESOURCE_CYCLE"} <= codes
    edge_codes = {item.code for item in validate_edges(
        (("a", "a"), ("a", "b"), ("a", "b"), ("missing", "a")), ("a", "b"))}
    assert {"DANGLING_EDGE_SOURCE", "SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["inventory"]["count"] == 5
    assert [item["id"] for item in validated["inventory"]["resources"]] == list(MODULES)
    assert all(item["guarantees"] for item in validated["inventory"]["resources"])
    assert all(item["desired_state"] and item["provider"]
               for item in validated["inventory"]["resources"])
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert inv["inventory"]["capabilities"]["observe"] == ["example-resource"]
    assert inv["inventory"]["order"] == list(MODULES)


def test_demo_end_to_end_reconciliation():
    result = run_system("demo")
    assert result["status"] == "ok" and result["converged"] is True
    assert result["errors"] == []
    assert [step["resource"] for step in result["trace"]] == list(MODULES)
    steps = result["result"]["steps"]
    queue = steps["queue"]
    assert queue["converged"] and len(queue["passes"]) == 3
    assert [report["depth"] for report in queue["passes"]] == [2, 4, 5]
    bucket = steps["bucket"]
    assert bucket["converged"] and bucket["apply"]["applied_count"] == 6
    assert bucket["diff_before"]["added_objects"] == ["daily/detail.txt", "daily/summary.txt"]
    assert bucket["diff_before"]["removed_objects"] == ["legacy/obsolete.txt"]
    assert bucket["diff_before"]["updated_objects"] == ["archive/report.txt"]
    secret = steps["secret"]
    assert secret["converged"] and secret["rotate"]["rotated"] is True
    assert secret["rotate"]["retired_versions"] == ["v1"]
    assert secret["rotate"]["new_version"]["version_id"] == "v2"
    assert secret["rotate"]["new_version"]["fingerprint"].endswith("...")
    assert secret["status_before"]["state"] == "overdue"
    assert secret["status_after"]["state"] == "healthy"
    dns = steps["dns"]
    assert dns["converged"] and dns["serial"] == 1
    assert dns["apply"]["applied_count"] == 4
    assert [change["kind"] for change in dns["plan"]["changes"]] == [
        "delete", "update_ttl", "create", "create",
    ]
    cluster = steps["cluster"]
    assert cluster["converged"] and len(cluster["passes"]) == 2
    final_nodes = cluster["observation_after"]["nodes"]
    assert [node["template"] for node in final_nodes] == ["std-2", "std-2"]
    assert all(node["state"] == "ready" for node in final_nodes)
    assert cluster["drift_after"]["reasons"] == ["converged"]


def test_demo_non_converged_and_input_errors():
    over = run_system("demo", {"queue_depth": 9})
    assert over["status"] == "error" and over["converged"] is False
    queue = over["result"]["steps"]["queue"]
    assert queue["passes"][0]["action"] == "drain"
    assert queue["passes"][0]["produced"] == 0
    assert queue["observed"]["depth"] == 9
    codes = {item["code"] for item in over["diagnostics"]}
    assert "queue.over_target" in codes
    assert any("queue: depth did not converge" in error for error in over["errors"])
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", "not-an-object")["status"] == "error"
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and "INVALID_PAYLOAD" in unknown["errors"][0]
    invalid = run_system("demo", {"queue_max_produce": 0})
    assert invalid["status"] == "error"
    assert any("INVALID_OPTIONS" in error for error in invalid["errors"])
    assert run_system("demo") == run_system("demo")
```

## Examples

```python
result = run_system("demo")
print(result["status"], result["converged"], [step["resource"] for step in result["trace"]])
cluster = result["result"]["steps"]["cluster"]
print("cluster passes:", len(cluster["passes"]), cluster["drift_after"]["reasons"])
queue = result["result"]["steps"]["queue"]
print("queue depths:", [report["depth"] for report in queue["passes"]])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five resource modules and declares all dependencies in frontmatter.
- Resource ids, names, and capabilities match the five module contracts exactly.
- Duplicate ids, duplicate local capabilities, capability conflicts, empty fields, unknown or
  self requirements, dangling edges, self edges, duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and matches the documented reconciliation pipeline.
- Demo mode reconciles queue, bucket, secret, DNS, and cluster through reference handlers using
  one injected clock and in-memory provider stubs with an ordered trace.
- All modes return deterministic structured output and never perform network or filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate resource id | `DUPLICATE_RESOURCE_ID` | Remove or rename the duplicate resource |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per resource |
| Empty descriptor field | `EMPTY_*` | Declare contract, desired state, provider, guarantees, inputs, outputs |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Fix the requirement id or remove the cycle |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Use unique declared resource ids |
| Composition cycle | `RESOURCE_CYCLE` | Remove the dependency that closes the loop |
| Invalid mode or payload | `SystemError` / `INVALID_PAYLOAD` | Use `demo`, `inventory`, or `validate` and supported keys |
| Invalid demo option | `INVALID_OPTIONS` | Use documented integer, string, and number bounds |
| Non-converged reconciliation | `*.not_converged` / `errors` | Inspect per-resource plans, diagnostics, and drift |

## Quick Reference

- `MODULES`: resource ids in registry order.
- `RESOURCES`: descriptors with contracts, desired state, providers, guarantees, and capabilities.
- `EDGES`: directed composition edges for the reconciliation pipeline.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: structured resource metadata and capability ownership report.
- `simulate_reconciliation(payload)`: deterministic end-to-end offline reconciliation.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Managed Queue](./modules/resource.mam)
- [Object Bucket Resource](./modules/bucket-resource.mam)
- [Secret Rotation Resource](./modules/secret-resource.mam)
- [DNS Record Resource](./modules/dns-resource.mam)
- [Compute Cluster Resource](./modules/cluster-resource.mam)

## References

- [resource README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
