---
# MAM Metadata
id: example-cluster-resource
name: Compute Cluster Resource
version: 2.0.0
type: resource

author: MAM Team

description: >
  A compute cluster resource that reconciles desired replicas and node
  template against an injected cluster provider, planning bounded scaling
  under surge, unavailable, and node limits with drain-then-remove rollout
  ordering, atomic apply, drift reporting, and deterministic node identifiers.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - resource
  - cluster

dependencies: []

capabilities:
  - inspect_cluster
  - plan_scaling
  - apply_cluster_plan
  - cluster_drift

permissions:
  filesystem:
    - read
---

# Compute Cluster Resource

## Purpose

A compute cluster is external state made of nodes with templates and
lifecycle states. This resource describes the desired cluster (replica count,
node template, and drain timeout), compares it with an observed cluster from
an injected provider, and computes a bounded scaling plan. The plan adds nodes
under surge limits, drains ready nodes that are surplus or use the wrong
template, removes drained or not-ready nodes when safe, and accounts for
maximum node count so rollouts do not exceed capacity limits.

The shipped `InMemoryClusterProvider` keeps nodes in memory, records
`drain_started_at` timestamps from an injected clock, validates every action
against a simulated copy before committing, and rejects early removal before
the configured drain timeout elapses. Actions are ordered removes first, then
adds, then drains, keeping new capacity available before old capacity leaves
service. Drift reports count ready replicas, template mismatches, draining
nodes, not-ready nodes, and missing or surplus capacity.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider | object | Yes | Object exposing `inspect_cluster()` and `apply_cluster_plan(actions)` |
| desired | object | Yes | `ClusterDesired` with name, replicas, template, and drain timeout |
| limits | object | Yes | `ClusterLimits` with node bounds, surge cap, unavailable cap |
| clock | object | Yes | Zero-argument callable returning finite non-negative seconds |
| plan | object | No | `ClusterPlan` to apply; computed from fresh inspection when omitted |
| nodes | array | No | Initial `ClusterNode` records for the provider stub |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| observation | object | `ClusterObservation` with sorted nodes and generation |
| drift | object | `ClusterDrift` with replica delta, counts, reasons, convergence |
| plan | object | `ClusterPlan` with ordered actions, waiting flag, diagnostics |
| applied_actions | array | Actions sent to the provider during apply |
| applied_count | number | Number of actions accepted by the provider |
| before | object | Observation captured before applying actions |
| after | object | Observation captured after applying actions |
| converged | boolean | True when observed cluster exactly matches desired state |
| diagnostics | array | Structured `Diagnostic` mappings for plan and apply |

## Capabilities

### inspect_cluster

Call the provider's `inspect_cluster()` and validate cluster name, node
records, unique node ids, lifecycle states, drain timestamps, and generation.
Nodes are sorted by id and returned as a frozen `ClusterObservation`. Invalid
states or inconsistent drain timestamps raise `TypeError` or `ValueError`.

### plan_scaling

Validate that desired replicas fall inside `ClusterLimits`, read the injected
clock once, inspect the cluster, and build a deterministic `ClusterPlan`.
Already-draining nodes past their timeout and not-ready nodes are removed;
surplus or wrong-template ready nodes are drained up to `max_unavailable`;
missing ready replicas are added up to `max_surge` and available `max_nodes`
room. Actions are ordered removes, adds, then drains.

### apply_cluster_plan

Apply a supplied plan or a freshly computed one through the provider, then
re-inspect and report drift and convergence. Empty plans return a no-op result
without calling the provider. Provider exceptions propagate, invalid applied
counts raise `ValueError`, and diagnostics report applied, partial, and
non-converged outcomes.

### cluster_drift

Return a pure `ClusterDrift` report comparing observed cluster state with
desired replicas and template: ready replica count, signed delta, missing and
surplus replicas, total nodes, wrong-template count, draining count,
not-ready count, convergence, and ordered reason codes.

## Rules

- Cluster names and node templates are 1-64 characters starting alphanumeric
  and containing letters, digits, dot, underscore, and hyphen.
- Desired replicas are integers from 0 through 10,000; desired replicas must
  fall within `[min_nodes, max_nodes]` during planning and applying.
- `ClusterLimits` requires integers `0 <= min_nodes <= max_nodes <= 10000`,
  `1 <= max_surge <= 100`, and `1 <= max_unavailable <= 100`.
- Node ids are unique 1-128 character identifiers; states are `ready`,
  `draining`, or `not_ready`. Draining nodes require a finite non-negative
  `drain_started_at`; other states must leave it `None`.
- Drain timeout is an integer 0-86400 seconds. A draining node is removable
  only when `now - drain_started_at >= drain_timeout`; not-ready nodes are
  removable immediately because they are not serving.
- Only ready nodes are drained, and removal of a ready node is rejected by the
  provider. Drain actions apply to at most `max_unavailable` ready nodes per
  plan; wrong-template nodes are drained before scale-down nodes, and surplus
  ready nodes are chosen from highest node id first.
- Additions only fill a deficit in ready right-template replicas, capped by
  `max_surge`, by plan capacity, and by `max_nodes` room after planned
  removals; node ids are allocated deterministically as `name-node-NNN`.
- Action ordering is fixed: `remove_node`, then `add_node`, then `drain_node`,
  so new capacity is added before old capacity begins draining.
- Plan convergence requires zero actions and no waiting condition; pending
  drains, drain budgets, surge budgets, and max-node limits all mark waiting.
- Provider application is atomic: any invalid action leaves node state,
  generation, and audit entries untouched.
- All time comes from the injected clock; invalid clocks raise before mutation.
  Standard library only; no real cloud, network, or filesystem calls occur.

## Workflow

```mermaid
flowchart TD
    A[plan_scaling or apply_cluster_plan] --> B[validate desired against limits]
    B --> C[read injected clock once]
    C --> D[provider inspect_cluster]
    D --> E[validate nodes unique ids and states]
    E --> F[remove drained or not_ready nodes]
    F --> G[classify ready nodes keep surplus wrong template]
    G --> H{deficit replicas}
    H -->|yes| I[add up to surge and max_nodes room]
    H -->|no| J[no additions]
    I --> K{drain candidates}
    J --> K
    K --> L[drain up to max_unavailable]
    L --> M[order removes adds drains]
    M --> N{converged}
    N -->|no| O{apply requested}
    O -->|no| P[return ClusterPlan]
    O -->|yes| Q[provider simulate actions atomically]
    Q --> R{valid}
    R -->|no| X[raise and leave state unchanged]
    R -->|yes| S[commit increment generation stamp audit]
    S --> T[re-inspect compute drift]
    T --> U[return ClusterApplyResult]
    N -->|yes| V[empty converged plan or no-op apply]
```

## Python

```python
"""Compute cluster desired-state resource with deterministic provider stub."""

import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Mapping, Sequence

__all__ = [
    "ClusterApplyResult",
    "ClusterDesired",
    "ClusterDrift",
    "ClusterLimits",
    "ClusterNode",
    "ClusterObservation",
    "ClusterPlan",
    "ClusterProvider",
    "Diagnostic",
    "InMemoryClusterProvider",
    "PlanAction",
    "apply_cluster_plan",
    "cluster_drift",
    "inspect_cluster",
    "plan_scaling",
]

MAX_NODES = 10_000
MAX_STEP_LIMIT = 100
MAX_DRAIN_TIMEOUT = 86_400
NODE_STATES = ("ready", "draining", "not_ready")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
NODE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
ACTION_KINDS = ("add_node", "drain_node", "remove_node")


def _require_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    return value


def _validate_name(value: Any, label: str) -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if not NAME_RE.match(value):
        raise ValueError(f"{label} has invalid format")
    return value


def _validate_node_id(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("node_id must be a string")
    if not NODE_ID_RE.match(value):
        raise ValueError("node_id has invalid format")
    return value


def _validate_timestamp(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    timestamp = float(value)
    if not math.isfinite(timestamp) or timestamp < 0.0:
        raise ValueError(f"{label} must be finite and non-negative")
    return timestamp


def _read_clock(clock: Any) -> float:
    if not callable(clock):
        raise TypeError("clock must be callable")
    raw = clock()
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        raise TypeError("clock must return a number")
    value = float(raw)
    if not math.isfinite(value) or value < 0.0:
        raise ValueError("clock must return finite non-negative seconds")
    return value


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted by planning or apply operations."""

    code: str
    severity: str
    message: str
    details: tuple[tuple[str, Any], ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly diagnostic mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "details": dict(self.details),
        }


@dataclass(frozen=True)
class ClusterLimits:
    """Scaling bounds and bounded per-pass surge/unavailable steps."""

    min_nodes: int
    max_nodes: int
    max_surge: int = 1
    max_unavailable: int = 1

    def __post_init__(self) -> None:
        minimum = _require_int(self.min_nodes, "min_nodes")
        maximum = _require_int(self.max_nodes, "max_nodes")
        surge = _require_int(self.max_surge, "max_surge")
        unavailable = _require_int(self.max_unavailable, "max_unavailable")
        if minimum < 0 or maximum > MAX_NODES:
            raise ValueError(f"node bounds must be within 0 to {MAX_NODES}")
        if maximum < 1:
            raise ValueError("max_nodes must be at least 1")
        if minimum > maximum:
            raise ValueError("min_nodes must not exceed max_nodes")
        if not 1 <= surge <= MAX_STEP_LIMIT:
            raise ValueError(f"max_surge must be 1 to {MAX_STEP_LIMIT}")
        if not 1 <= unavailable <= MAX_STEP_LIMIT:
            raise ValueError(
                f"max_unavailable must be 1 to {MAX_STEP_LIMIT}"
            )


@dataclass(frozen=True)
class ClusterDesired:
    """Desired compute cluster size, node template, and drain policy."""

    name: str
    replicas: int
    node_template: str = "standard-1"
    drain_timeout: int = 300

    def __post_init__(self) -> None:
        _validate_name(self.name, "cluster name")
        replicas = _require_int(self.replicas, "replicas")
        if not 0 <= replicas <= MAX_NODES:
            raise ValueError(f"replicas must be 0 to {MAX_NODES}")
        _validate_name(self.node_template, "node_template")
        timeout = _require_int(self.drain_timeout, "drain_timeout")
        if not 0 <= timeout <= MAX_DRAIN_TIMEOUT:
            raise ValueError(
                f"drain_timeout must be 0 to {MAX_DRAIN_TIMEOUT}"
            )


@dataclass(frozen=True)
class ClusterNode:
    """One validated cluster node and its lifecycle metadata."""

    node_id: str
    template: str
    state: str = "ready"
    drain_started_at: float | None = None

    def __post_init__(self) -> None:
        _validate_node_id(self.node_id)
        _validate_name(self.template, "node template")
        if not isinstance(self.state, str):
            raise TypeError("node state must be a string")
        if self.state not in NODE_STATES:
            raise ValueError(f"node state must be one of {NODE_STATES}")
        if self.state == "draining":
            if self.drain_started_at is None:
                raise ValueError("draining node requires drain_started_at")
            timestamp = _validate_timestamp(
                self.drain_started_at, "drain_started_at"
            )
            object.__setattr__(self, "drain_started_at", timestamp)
        else:
            if self.drain_started_at is not None:
                raise ValueError(
                    "only draining nodes may set drain_started_at"
                )

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly node mapping."""
        return {
            "node_id": self.node_id,
            "template": self.template,
            "state": self.state,
            "drain_started_at": self.drain_started_at,
        }


@dataclass(frozen=True)
class ClusterObservation:
    """Validated observed compute cluster state."""

    name: str
    nodes: tuple[ClusterNode, ...] = ()
    generation: int = 0

    def __post_init__(self) -> None:
        _validate_name(self.name, "cluster name")
        if isinstance(self.nodes, (str, bytes)) or not isinstance(
            self.nodes, Sequence
        ):
            raise TypeError("nodes must be a sequence of ClusterNode")
        if len(self.nodes) > MAX_NODES:
            raise ValueError(f"observed cluster exceeds {MAX_NODES} nodes")
        seen: set[str] = set()
        items: list[ClusterNode] = []
        for item in self.nodes:
            if not isinstance(item, ClusterNode):
                raise TypeError("nodes must contain ClusterNode instances")
            if item.node_id in seen:
                raise ValueError(f"duplicate node_id: {item.node_id}")
            seen.add(item.node_id)
            items.append(item)
        generation = _require_int(self.generation, "generation")
        if generation < 0:
            raise ValueError("generation must be non-negative")
        object.__setattr__(
            self, "nodes", tuple(sorted(items, key=lambda node: node.node_id))
        )
        object.__setattr__(self, "generation", generation)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly observation mapping."""
        return {
            "name": self.name,
            "nodes": [node.to_dict() for node in self.nodes],
            "generation": self.generation,
        }


@dataclass(frozen=True)
class ClusterDrift:
    """Structured drift between observed cluster and desired replicas."""

    name: str
    desired_replicas: int
    ready_replicas: int
    delta: int
    missing_replicas: int
    surplus_replicas: int
    total_nodes: int
    wrong_template: int
    draining: int
    not_ready: int
    converged: bool
    reasons: tuple[str, ...]

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly drift mapping."""
        return {
            "name": self.name,
            "desired_replicas": self.desired_replicas,
            "ready_replicas": self.ready_replicas,
            "delta": self.delta,
            "missing_replicas": self.missing_replicas,
            "surplus_replicas": self.surplus_replicas,
            "total_nodes": self.total_nodes,
            "wrong_template": self.wrong_template,
            "draining": self.draining,
            "not_ready": self.not_ready,
            "converged": self.converged,
            "reasons": list(self.reasons),
        }


@dataclass(frozen=True)
class PlanAction:
    """One ordered cluster action in a scaling plan."""

    action: str
    node_id: str
    template: str | None = None
    reason: str = ""
    drain_timeout: int | None = None

    def __post_init__(self) -> None:
        if self.action not in ACTION_KINDS:
            raise ValueError(f"unknown cluster action: {self.action!r}")
        _validate_node_id(self.node_id)
        if self.action == "add_node":
            if self.template is None:
                raise ValueError("add_node requires template")
            _validate_name(self.template, "node template")
            if self.drain_timeout is not None:
                raise ValueError("add_node must not set drain_timeout")
        elif self.action == "drain_node":
            if self.template is not None or self.drain_timeout is not None:
                raise ValueError("drain_node accepts only node_id and reason")
        else:
            if self.template is not None:
                raise ValueError("remove_node must not set template")
            if self.drain_timeout is None:
                raise ValueError("remove_node requires drain_timeout")
            timeout = _require_int(self.drain_timeout, "drain_timeout")
            if not 0 <= timeout <= MAX_DRAIN_TIMEOUT:
                raise ValueError(
                    f"drain_timeout must be 0 to {MAX_DRAIN_TIMEOUT}"
                )

    def to_dict(self) -> Dict[str, Any]:
        """Return a resource-facing JSON-friendly action mapping."""
        return {
            "action": self.action,
            "node_id": self.node_id,
            "template": self.template,
            "reason": self.reason,
            "drain_timeout": self.drain_timeout,
        }

    def to_provider_action(self) -> Dict[str, Any]:
        """Translate this action into a provider payload mapping."""
        if self.action == "add_node":
            return {
                "action": "add_node",
                "node_id": self.node_id,
                "template": self.template,
            }
        if self.action == "drain_node":
            return {"action": "drain_node", "node_id": self.node_id}
        return {
            "action": "remove_node",
            "node_id": self.node_id,
            "drain_timeout": self.drain_timeout,
        }


@dataclass(frozen=True)
class ClusterPlan:
    """Ordered deterministic scaling plan with diagnostics."""

    name: str
    desired_replicas: int
    actions: tuple[PlanAction, ...]
    converged: bool
    waiting: bool
    diagnostics: tuple[Diagnostic, ...]
    now: float

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly plan mapping."""
        return {
            "name": self.name,
            "desired_replicas": self.desired_replicas,
            "actions": [action.to_dict() for action in self.actions],
            "converged": self.converged,
            "waiting": self.waiting,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
            "now": self.now,
        }


@dataclass(frozen=True)
class ClusterApplyResult:
    """Result of applying a scaling plan and re-inspecting the cluster."""

    name: str
    applied_actions: tuple[PlanAction, ...]
    applied_count: int
    before: ClusterObservation
    after: ClusterObservation
    drift_after: ClusterDrift
    converged: bool
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly apply result mapping."""
        return {
            "name": self.name,
            "applied_actions": [action.to_dict() for action in self.applied_actions],
            "applied_count": self.applied_count,
            "before": self.before.to_dict(),
            "after": self.after.to_dict(),
            "drift_after": self.drift_after.to_dict(),
            "converged": self.converged,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


class ClusterProvider:
    """Protocol a real compute cluster adapter must satisfy."""

    def inspect_cluster(self) -> Dict[str, Any]:
        """Return observed cluster mapping with name, nodes, generation."""
        raise NotImplementedError

    def apply_cluster_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        """Apply ordered actions atomically and return the applied count."""
        raise NotImplementedError


def _parse_node(raw: Any) -> ClusterNode:
    if isinstance(raw, ClusterNode):
        return raw
    if not isinstance(raw, Mapping):
        raise TypeError("node must be a ClusterNode or mapping")
    for field in ("node_id", "template", "state"):
        if field not in raw:
            raise ValueError(f"node payload missing {field}")
    return ClusterNode(
        node_id=raw["node_id"],
        template=raw["template"],
        state=raw["state"],
        drain_started_at=raw.get("drain_started_at"),
    )


class InMemoryClusterProvider(ClusterProvider):
    """Deterministic in-memory compute cluster provider stub."""

    def __init__(
        self,
        name: str,
        clock: Callable[[], float],
        nodes: Sequence[ClusterNode | Mapping[str, Any]] = (),
    ) -> None:
        self.name = _validate_name(name, "cluster name")
        if not callable(clock):
            raise TypeError("clock must be callable")
        self._clock = clock
        if isinstance(nodes, (str, bytes)) or not isinstance(nodes, Sequence):
            raise TypeError("nodes must be a sequence")
        if len(nodes) > MAX_NODES:
            raise ValueError(f"cluster cannot exceed {MAX_NODES} nodes")
        parsed = [_parse_node(item) for item in nodes]
        self._nodes: Dict[str, ClusterNode] = {}
        for node in parsed:
            if node.node_id in self._nodes:
                raise ValueError(f"duplicate initial node_id: {node.node_id}")
            self._nodes[node.node_id] = node
        self._generation = 0
        self._applied_actions = 0
        self.audit: list[Dict[str, Any]] = []

    def inspect_cluster(self) -> Dict[str, Any]:
        """Return a fresh observation mapping of the cluster."""
        return {
            "name": self.name,
            "nodes": [
                node.to_dict()
                for node in sorted(
                    self._nodes.values(), key=lambda item: item.node_id
                )
            ],
            "generation": self._generation,
            "applied_actions": self._applied_actions,
        }

    def _simulate(
        self,
        actions: Sequence[Mapping[str, Any]],
        timestamp: float,
    ) -> tuple[Dict[str, ClusterNode], list[Dict[str, Any]]]:
        nodes = dict(self._nodes)
        audit: list[Dict[str, Any]] = []
        for index, action in enumerate(actions):
            if not isinstance(action, Mapping):
                raise TypeError(f"action {index} must be a mapping")
            kind = action.get("action")
            node_id = _validate_node_id(action.get("node_id"))
            if kind == "add_node":
                if "template" not in action:
                    raise ValueError("add_node requires template")
                if node_id in nodes:
                    raise ValueError(f"node already exists: {node_id}")
                node = ClusterNode(
                    node_id=node_id,
                    template=action["template"],
                    state="ready",
                )
                nodes[node_id] = node
                audit.append(
                    {
                        "action": kind,
                        "node_id": node_id,
                        "template": node.template,
                        "timestamp": timestamp,
                    }
                )
            elif kind == "drain_node":
                existing = nodes.get(node_id)
                if existing is None:
                    raise ValueError(f"node not found for drain: {node_id}")
                if existing.state != "ready":
                    raise ValueError(
                        f"only ready nodes can be drained: {node_id} is {existing.state}"
                    )
                drained = ClusterNode(
                    node_id=node_id,
                    template=existing.template,
                    state="draining",
                    drain_started_at=timestamp,
                )
                nodes[node_id] = drained
                audit.append(
                    {
                        "action": kind,
                        "node_id": node_id,
                        "timestamp": timestamp,
                    }
                )
            elif kind == "remove_node":
                existing = nodes.get(node_id)
                if existing is None:
                    raise ValueError(f"node not found for removal: {node_id}")
                if "drain_timeout" in action:
                    timeout = _require_int(
                        action["drain_timeout"], "drain_timeout"
                    )
                    if not 0 <= timeout <= MAX_DRAIN_TIMEOUT:
                        raise ValueError(
                            f"drain_timeout must be 0 to {MAX_DRAIN_TIMEOUT}"
                        )
                else:
                    timeout = None
                if existing.state == "ready":
                    raise ValueError(
                        f"ready node must be drained before removal: {node_id}"
                    )
                if existing.state == "draining":
                    if timeout is None:
                        raise ValueError("remove_node requires drain_timeout")
                    started = existing.drain_started_at
                    if started is None or timestamp - started < timeout:
                        raise ValueError(
                            f"drain timeout has not elapsed for {node_id}"
                        )
                elif existing.state == "not_ready":
                    if timeout is None:
                        timeout = 0
                del nodes[node_id]
                audit.append(
                    {
                        "action": kind,
                        "node_id": node_id,
                        "timestamp": timestamp,
                    }
                )
            else:
                raise ValueError(f"unknown cluster action: {kind!r}")
        return nodes, audit

    def apply_cluster_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        """Validate all actions against a simulated cluster, then commit."""
        if isinstance(actions, (str, bytes)) or not isinstance(actions, Sequence):
            raise TypeError("actions must be a sequence of mappings")
        if not actions:
            return 0
        timestamp = _read_clock(self._clock)
        nodes, audit = self._simulate(actions, timestamp)
        self._nodes = nodes
        self._generation += 1
        self._applied_actions += len(actions)
        self.audit.extend(audit)
        return len(actions)


def _require_provider(provider: Any) -> ClusterProvider:
    if not isinstance(provider, ClusterProvider):
        raise TypeError("provider must be a ClusterProvider")
    return provider


def _require_desired(desired: Any) -> ClusterDesired:
    if not isinstance(desired, ClusterDesired):
        raise TypeError("desired must be a ClusterDesired")
    return desired


def _require_limits(limits: Any) -> ClusterLimits:
    if not isinstance(limits, ClusterLimits):
        raise TypeError("limits must be a ClusterLimits")
    return limits


def _observation_from_raw(raw: Any) -> ClusterObservation:
    if not isinstance(raw, Mapping):
        raise TypeError("cluster observation must be a mapping")
    for field in ("name", "nodes"):
        if field not in raw:
            raise ValueError(f"cluster observation missing {field}")
    raw_nodes = raw["nodes"]
    if isinstance(raw_nodes, (str, bytes)) or not isinstance(raw_nodes, Sequence):
        raise TypeError("observed nodes must be a sequence")
    nodes = tuple(_parse_node(item) for item in raw_nodes)
    return ClusterObservation(
        name=raw["name"],
        nodes=nodes,
        generation=raw.get("generation", 0),
    )


def inspect_cluster(provider: ClusterProvider) -> ClusterObservation:
    """Inspect a compute cluster provider and return validated observation."""
    target = _require_provider(provider)
    return _observation_from_raw(target.inspect_cluster())


def _compute_drift(
    observation: ClusterObservation, desired: ClusterDesired
) -> ClusterDrift:
    nodes = observation.nodes
    ready_replicas = sum(
        1
        for node in nodes
        if node.state == "ready" and node.template == desired.node_template
    )
    wrong_template = sum(
        1 for node in nodes if node.template != desired.node_template
    )
    draining = sum(1 for node in nodes if node.state == "draining")
    not_ready = sum(1 for node in nodes if node.state == "not_ready")
    delta = ready_replicas - desired.replicas
    missing = max(0, desired.replicas - ready_replicas)
    surplus = max(0, ready_replicas - desired.replicas)
    converged = (
        delta == 0
        and wrong_template == 0
        and draining == 0
        and not_ready == 0
        and len(nodes) == desired.replicas
    )
    reasons: list[str] = []
    if converged:
        reasons.append("converged")
    else:
        if delta < 0:
            reasons.append("replicas_short")
        elif delta > 0:
            reasons.append("replicas_surplus")
        if wrong_template > 0:
            reasons.append("template_mismatch")
        if draining > 0:
            reasons.append("nodes_draining")
        if not_ready > 0:
            reasons.append("nodes_not_ready")
    return ClusterDrift(
        name=observation.name,
        desired_replicas=desired.replicas,
        ready_replicas=ready_replicas,
        delta=delta,
        missing_replicas=missing,
        surplus_replicas=surplus,
        total_nodes=len(nodes),
        wrong_template=wrong_template,
        draining=draining,
        not_ready=not_ready,
        converged=converged,
        reasons=tuple(reasons),
    )


def cluster_drift(
    provider: ClusterProvider, desired: ClusterDesired
) -> ClusterDrift:
    """Return structured drift between observed cluster and desired state."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    return _compute_drift(inspect_cluster(target), spec)


def _allocate_node_ids(
    cluster_name: str, existing_ids: set[str], count: int
) -> list[str]:
    allocated: list[str] = []
    index = 1
    limit = MAX_NODES + 1000
    while len(allocated) < count and index <= limit:
        candidate = f"{cluster_name}-node-{index:03d}"
        if candidate not in existing_ids and candidate not in allocated:
            allocated.append(candidate)
        index += 1
    if len(allocated) < count:
        raise RuntimeError("unable to allocate unique node identifiers")
    return allocated


def _build_plan(
    observation: ClusterObservation,
    desired: ClusterDesired,
    limits: ClusterLimits,
    now: float,
) -> ClusterPlan:
    nodes_sorted = sorted(observation.nodes, key=lambda node: node.node_id)
    diagnostics: list[Diagnostic] = []
    waiting = False

    remove_nodes: list[tuple[ClusterNode, str]] = []
    for node in nodes_sorted:
        if node.state == "draining":
            started = node.drain_started_at or 0.0
            elapsed = now - started
            if elapsed >= desired.drain_timeout:
                remove_nodes.append((node, "drain timeout elapsed"))
            else:
                waiting = True
                remaining = desired.drain_timeout - elapsed
                diagnostics.append(
                    Diagnostic(
                        code="cluster.waiting_drain",
                        severity="info",
                        message="node is still draining",
                        details=(
                            ("node_id", node.node_id),
                            ("remaining_seconds", remaining),
                        ),
                    )
                )
        elif node.state == "not_ready":
            remove_nodes.append((node, "node not ready"))

    ready_right = sorted(
        (
            node
            for node in nodes_sorted
            if node.state == "ready" and node.template == desired.node_template
        ),
        key=lambda node: node.node_id,
    )
    ready_wrong = sorted(
        (
            node
            for node in nodes_sorted
            if node.state == "ready" and node.template != desired.node_template
        ),
        key=lambda node: node.node_id,
    )
    keep_ready = ready_right[: desired.replicas]
    surplus_right = ready_right[desired.replicas:]

    drain_candidates: list[tuple[ClusterNode, str]] = [
        (node, "template mismatch") for node in ready_wrong
    ] + [
        (node, "scale down")
        for node in sorted(
            surplus_right, key=lambda item: item.node_id, reverse=True
        )
    ]
    selected_drains = drain_candidates[: limits.max_unavailable]
    if len(drain_candidates) > limits.max_unavailable:
        waiting = True
        diagnostics.append(
            Diagnostic(
                code="cluster.limit_drain",
                severity="warning",
                message="drain candidates exceed max_unavailable",
                details=(
                    ("candidates", len(drain_candidates)),
                    ("max_unavailable", limits.max_unavailable),
                ),
            )
        )

    kept_ready_count = len(keep_ready)
    deficit = max(0, desired.replicas - kept_ready_count)
    nodes_remaining = len(observation.nodes) - len(remove_nodes)
    room = max(0, limits.max_nodes - nodes_remaining)
    surge_cap = min(deficit, limits.max_surge)
    add_cap = min(surge_cap, room)
    if add_cap < deficit:
        waiting = True
        if surge_cap < deficit:
            diagnostics.append(
                Diagnostic(
                    code="cluster.limit_surge",
                    severity="warning",
                    message="deficit exceeds per-plan surge cap",
                    details=(
                        ("deficit", deficit),
                        ("max_surge", limits.max_surge),
                    ),
                )
            )
        if add_cap < surge_cap:
            diagnostics.append(
                Diagnostic(
                    code="cluster.limit_max_nodes",
                    severity="warning",
                    message="max_nodes room limits additions this plan",
                    details=(("room", room), ("wanted", surge_cap)),
                )
            )

    existing_ids = {node.node_id for node in observation.nodes}
    new_ids = _allocate_node_ids(observation.name, existing_ids, add_cap)

    remove_actions = [
        PlanAction(
            action="remove_node",
            node_id=node.node_id,
            reason=reason,
            drain_timeout=desired.drain_timeout,
        )
        for node, reason in remove_nodes
    ]
    add_actions = [
        PlanAction(
            action="add_node",
            node_id=node_id,
            template=desired.node_template,
            reason="scale up or replace",
        )
        for node_id in new_ids
    ]
    drain_actions = [
        PlanAction(
            action="drain_node",
            node_id=node.node_id,
            reason=reason,
        )
        for node, reason in selected_drains
    ]
    actions = tuple(remove_actions + add_actions + drain_actions)
    converged = not actions and not waiting
    if remove_actions:
        diagnostics.append(
            Diagnostic(
                code="cluster.remove_planned",
                severity="info",
                message="planned node removals",
                details=(("count", len(remove_actions)),),
            )
        )
    if add_actions:
        diagnostics.append(
            Diagnostic(
                code="cluster.add_planned",
                severity="info",
                message="planned node additions",
                details=(("count", len(add_actions)),),
            )
        )
    if drain_actions:
        diagnostics.append(
            Diagnostic(
                code="cluster.drain_planned",
                severity="info",
                message="planned node drains",
                details=(("count", len(drain_actions)),),
            )
        )
    if converged:
        diagnostics.append(
            Diagnostic(
                code="cluster.converged",
                severity="info",
                message="cluster already matches desired state",
                details=(("replicas", desired.replicas),),
            )
        )
    return ClusterPlan(
        name=observation.name,
        desired_replicas=desired.replicas,
        actions=actions,
        converged=converged,
        waiting=waiting,
        diagnostics=tuple(diagnostics),
        now=now,
    )


def _validate_replicas_in_limits(desired: ClusterDesired, limits: ClusterLimits) -> None:
    if not limits.min_nodes <= desired.replicas <= limits.max_nodes:
        raise ValueError(
            f"desired replicas {desired.replicas} outside limits "
            f"[{limits.min_nodes}, {limits.max_nodes}]"
        )


def plan_scaling(
    provider: ClusterProvider,
    desired: ClusterDesired,
    limits: ClusterLimits,
    clock: Callable[[], float],
) -> ClusterPlan:
    """Compute a deterministic bounded scaling plan for a cluster."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    bounds = _require_limits(limits)
    _validate_replicas_in_limits(spec, bounds)
    now = _read_clock(clock)
    observation = inspect_cluster(target)
    if observation.name != spec.name:
        raise ValueError(
            f"observed cluster {observation.name!r} does not match desired {spec.name!r}"
        )
    return _build_plan(observation, spec, bounds, now)


def apply_cluster_plan(
    provider: ClusterProvider,
    desired: ClusterDesired,
    limits: ClusterLimits,
    clock: Callable[[], float],
    plan: ClusterPlan | None = None,
) -> ClusterApplyResult:
    """Apply a scaling plan, re-inspect, and report drift and convergence."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    bounds = _require_limits(limits)
    _validate_replicas_in_limits(spec, bounds)
    now = _read_clock(clock)
    before = inspect_cluster(target)
    if before.name != spec.name:
        raise ValueError(
            f"observed cluster {before.name!r} does not match desired {spec.name!r}"
        )
    drift_before = _compute_drift(before, spec)
    if plan is None:
        active_plan = _build_plan(before, spec, bounds, now)
    else:
        if not isinstance(plan, ClusterPlan):
            raise TypeError("plan must be a ClusterPlan")
        if plan.name != spec.name:
            raise ValueError("plan cluster name does not match desired cluster")
        active_plan = plan
    diagnostics: list[Diagnostic] = []
    if not active_plan.actions:
        converged = drift_before.converged
        if converged:
            diagnostics.append(
                Diagnostic(
                    code="cluster.converged",
                    severity="info",
                    message="no actions required; provider untouched",
                    details=(("cluster", spec.name),),
                )
            )
        else:
            diagnostics.append(
                Diagnostic(
                    code="cluster.not_converged",
                    severity="warning",
                    message="no applicable actions; state still drifts",
                    details=(("reasons", drift_before.reasons),),
                )
            )
        return ClusterApplyResult(
            name=spec.name,
            applied_actions=(),
            applied_count=0,
            before=before,
            after=before,
            drift_after=drift_before,
            converged=converged,
            diagnostics=tuple(diagnostics),
        )
    payload = [action.to_provider_action() for action in active_plan.actions]
    applied_count = target.apply_cluster_plan(payload)
    if (
        isinstance(applied_count, bool)
        or not isinstance(applied_count, int)
        or applied_count < 0
        or applied_count > len(payload)
    ):
        raise ValueError("provider returned an invalid applied action count")
    after = inspect_cluster(target)
    drift_after = _compute_drift(after, spec)
    if applied_count == len(payload):
        diagnostics.append(
            Diagnostic(
                code="cluster.applied",
                severity="info",
                message="provider applied all planned actions",
                details=(("actions", applied_count),),
            )
        )
    else:
        diagnostics.append(
            Diagnostic(
                code="cluster.partial_apply",
                severity="warning",
                message="provider applied fewer actions than planned",
                details=(("applied", applied_count), ("planned", len(payload))),
            )
        )
    if not drift_after.converged:
        diagnostics.append(
            Diagnostic(
                code="cluster.not_converged",
                severity="warning",
                message="cluster still differs after apply",
                details=(
                    ("delta", drift_after.delta),
                    ("reasons", drift_after.reasons),
                ),
            )
        )
    return ClusterApplyResult(
        name=spec.name,
        applied_actions=active_plan.actions if applied_count else (),
        applied_count=applied_count,
        before=before,
        after=after,
        drift_after=drift_after,
        converged=drift_after.converged,
        diagnostics=tuple(diagnostics),
    )
```

## Tests

### Input

```yaml
cluster: web
desired: {replicas: 3, node_template: std-2, drain_timeout: 60}
limits: {min_nodes: 0, max_nodes: 10, max_surge: 2, max_unavailable: 2}
initial_nodes: []
now: 100
```

### Expected

```yaml
first_plan_actions: 2
first_apply_converged: false
final_ready_replicas: 3
final_converged: true
```

```python
class FixedClock:
    def __init__(self, start: float = 0.0) -> None:
        self.now = start
        self.reads = 0

    def __call__(self) -> float:
        self.reads += 1
        return self.now


def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def nodes_for(name, count, template="std-2", state="ready", start_index=1):
    return tuple(
        ClusterNode(
            node_id=f"{name}-node-{index:03d}",
            template=template,
            state=state,
            drain_started_at=0.0 if state == "draining" else None,
        )
        for index in range(start_index, start_index + count)
    )


def test_scale_up_respects_surge_and_converges():
    clock = FixedClock(100.0)
    provider = InMemoryClusterProvider("web", clock)
    desired = ClusterDesired("web", 3, "std-2", 60)
    limits = ClusterLimits(0, 10, max_surge=2, max_unavailable=2)
    initial = inspect_cluster(provider)
    assert initial.nodes == () and initial.generation == 0
    drift = cluster_drift(provider, desired)
    assert (drift.ready_replicas, drift.delta, drift.missing_replicas) == (0, -3, 3)
    assert drift.reasons == ("replicas_short",) and not drift.converged
    first_plan = plan_scaling(provider, desired, limits, clock)
    assert [a.action for a in first_plan.actions] == ["add_node", "add_node"]
    assert [a.node_id for a in first_plan.actions] == [
        "web-node-001",
        "web-node-002",
    ]
    assert first_plan.waiting is True and first_plan.converged is False
    codes = {item.code for item in first_plan.diagnostics}
    assert "cluster.limit_surge" in codes and "cluster.add_planned" in codes
    first = apply_cluster_plan(provider, desired, limits, clock, first_plan)
    assert first.applied_count == 2
    assert first.converged is False
    assert first.drift_after.delta == -1
    assert first.diagnostics[0].code == "cluster.applied"
    assert first.diagnostics[-1].code == "cluster.not_converged"
    assert provider.inspect_cluster()["generation"] == 1
    second_plan = plan_scaling(provider, desired, limits, clock)
    assert [a.node_id for a in second_plan.actions] == ["web-node-003"]
    second = apply_cluster_plan(provider, desired, limits, clock)
    assert second.applied_count == 1 and second.converged is True
    assert second.drift_after.ready_replicas == 3
    assert second.drift_after.reasons == ("converged",)
    final_plan = plan_scaling(provider, desired, limits, clock)
    assert final_plan.converged is True and final_plan.actions == ()
    assert final_plan.waiting is False
    assert final_plan.diagnostics[0].code == "cluster.converged"
    noop = apply_cluster_plan(provider, desired, limits, clock)
    assert noop.applied_count == 0 and noop.converged is True
    assert noop.diagnostics[0].code == "cluster.converged"
    assert provider.inspect_cluster()["generation"] == 2
    assert len(provider.audit) == 3
    assert [entry["timestamp"] for entry in provider.audit] == [100.0] * 3
    assert [entry["action"] for entry in provider.audit] == [
        "add_node",
        "add_node",
        "add_node",
    ]


def test_scale_down_drains_then_removes_after_timeout():
    clock = FixedClock(0.0)
    provider = InMemoryClusterProvider(
        "web", clock, nodes=nodes_for("web", 4)
    )
    desired = ClusterDesired("web", 2, "std-2", 60)
    limits = ClusterLimits(0, 10, max_surge=1, max_unavailable=1)
    first_plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in first_plan.actions] == [
        ("drain_node", "web-node-004")
    ]
    assert first_plan.waiting is True
    first = apply_cluster_plan(provider, desired, limits, clock)
    assert first.applied_count == 1 and first.converged is False
    after_first = inspect_cluster(provider)
    states = {node.node_id: node.state for node in after_first.nodes}
    assert states == {
        "web-node-001": "ready",
        "web-node-002": "ready",
        "web-node-003": "ready",
        "web-node-004": "draining",
    }
    assert first.drift_after.draining == 1
    assert "nodes_draining" in first.drift_after.reasons
    assert "replicas_surplus" in first.drift_after.reasons

    clock.now = 30.0
    waiting_plan = plan_scaling(provider, desired, limits, clock)
    assert [a.action for a in waiting_plan.actions] == ["drain_node"]
    assert waiting_plan.actions[0].node_id == "web-node-003"
    assert waiting_plan.waiting is True
    codes = [item.code for item in waiting_plan.diagnostics]
    assert "cluster.waiting_drain" in codes

    clock.now = 60.0
    second_plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in second_plan.actions] == [
        ("remove_node", "web-node-004"),
        ("drain_node", "web-node-003"),
    ]
    second_plan_actions = [
        a.to_provider_action() for a in second_plan.actions
    ]
    assert second_plan_actions[0] == {
        "action": "remove_node",
        "node_id": "web-node-004",
        "drain_timeout": 60,
    }
    second = apply_cluster_plan(provider, desired, limits, clock)
    assert second.applied_count == 2 and second.converged is False
    states = {node.node_id: node.state for node in second.after.nodes}
    assert states == {
        "web-node-001": "ready",
        "web-node-002": "ready",
        "web-node-003": "draining",
    }

    clock.now = 120.0
    third_plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in third_plan.actions] == [
        ("remove_node", "web-node-003")
    ]
    third = apply_cluster_plan(provider, desired, limits, clock)
    assert third.applied_count == 1 and third.converged is True
    assert [node.node_id for node in third.after.nodes] == [
        "web-node-001",
        "web-node-002",
    ]
    assert third.drift_after.converged is True
    assert [entry["action"] for entry in provider.audit] == [
        "drain_node",
        "remove_node",
        "drain_node",
        "remove_node",
    ]


def test_template_mismatch_replacement_uses_surge_and_ordering():
    clock = FixedClock(0.0)
    provider = InMemoryClusterProvider(
        "web", clock, nodes=(ClusterNode("web-node-001", "old-1"),)
    )
    desired = ClusterDesired("web", 1, "new-2", 30)
    limits = ClusterLimits(0, 2, max_surge=1, max_unavailable=1)
    plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id, a.template) for a in plan.actions] == [
        ("add_node", "web-node-002", "new-2"),
        ("drain_node", "web-node-001", None),
    ]
    result = apply_cluster_plan(provider, desired, limits, clock)
    assert result.applied_count == 2
    assert result.converged is False
    assert result.drift_after.delta == 0
    assert result.drift_after.wrong_template == 1
    assert result.drift_after.draining == 1
    assert result.drift_after.reasons == ("template_mismatch", "nodes_draining")
    states = {node.node_id: node.state for node in result.after.nodes}
    assert states == {"web-node-001": "draining", "web-node-002": "ready"}
    clock.now = 30.0
    cleanup = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in cleanup.actions] == [
        ("remove_node", "web-node-001")
    ]
    final = apply_cluster_plan(provider, desired, limits, clock)
    assert final.applied_count == 1 and final.converged is True
    assert [node.node_id for node in final.after.nodes] == ["web-node-002"]
    assert final.after.nodes[0].template == "new-2"


def test_max_nodes_blocks_surge_until_removal():
    clock = FixedClock(0.0)
    provider = InMemoryClusterProvider(
        "web", clock, nodes=nodes_for("web", 2, template="old-1")
    )
    desired = ClusterDesired("web", 2, "new-2", 0)
    limits = ClusterLimits(0, 2, max_surge=2, max_unavailable=2)
    first_plan = plan_scaling(provider, desired, limits, clock)
    assert [a.action for a in first_plan.actions] == ["drain_node", "drain_node"]
    assert first_plan.waiting is True
    codes = {item.code for item in first_plan.diagnostics}
    assert "cluster.limit_max_nodes" in codes
    first = apply_cluster_plan(provider, desired, limits, clock)
    assert first.applied_count == 2 and first.converged is False
    assert first.drift_after.draining == 2
    second_plan = plan_scaling(provider, desired, limits, clock)
    assert [a.action for a in second_plan.actions] == [
        "remove_node",
        "remove_node",
        "add_node",
        "add_node",
    ]
    assert [a.node_id for a in second_plan.actions] == [
        "web-node-001",
        "web-node-002",
        "web-node-003",
        "web-node-004",
    ]
    second = apply_cluster_plan(provider, desired, limits, clock)
    assert second.applied_count == 4 and second.converged is True
    assert [node.node_id for node in second.after.nodes] == [
        "web-node-003",
        "web-node-004",
    ]
    assert [node.template for node in second.after.nodes] == ["new-2", "new-2"]


def test_not_ready_node_removed_and_replaced():
    clock = FixedClock(50.0)
    provider = InMemoryClusterProvider(
        "web",
        clock,
        nodes=(
            ClusterNode("web-node-001", "std-2", "ready"),
            ClusterNode("web-node-002", "std-2", "not_ready"),
        ),
    )
    desired = ClusterDesired("web", 2, "std-2", 60)
    limits = ClusterLimits(0, 3, max_surge=1, max_unavailable=1)
    drift = cluster_drift(provider, desired)
    assert drift.not_ready == 1 and drift.ready_replicas == 1
    assert drift.delta == -1 and "nodes_not_ready" in drift.reasons
    plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in plan.actions] == [
        ("remove_node", "web-node-002"),
        ("add_node", "web-node-003"),
    ]
    result = apply_cluster_plan(provider, desired, limits, clock)
    assert result.applied_count == 2 and result.converged is True
    assert [node.node_id for node in result.after.nodes] == [
        "web-node-001",
        "web-node-003",
    ]
    assert [entry["timestamp"] for entry in provider.audit] == [50.0, 50.0]


def test_drift_report_reasons_and_converged_noop():
    clock = FixedClock()
    provider = InMemoryClusterProvider(
        "web", clock, nodes=nodes_for("web", 2)
    )
    desired = ClusterDesired("web", 2, "std-2", 60)
    drift = cluster_drift(provider, desired)
    assert drift.converged is True
    assert drift.reasons == ("converged",)
    assert (drift.delta, drift.missing_replicas, drift.surplus_replicas) == (0, 0, 0)
    limits = ClusterLimits(0, 4)
    plan = plan_scaling(provider, desired, limits, clock)
    assert plan.converged is True and plan.actions == () and plan.waiting is False
    result = apply_cluster_plan(provider, desired, limits, clock)
    assert result.converged is True and result.applied_count == 0
    assert result.diagnostics[0].code == "cluster.converged"
    assert provider.inspect_cluster()["generation"] == 0
    assert provider.audit == []
    expect_error(
        ValueError,
        lambda: plan_scaling(
            provider, ClusterDesired("web", 5, "std-2"), ClusterLimits(0, 4), clock
        ),
    )
    expect_error(
        ValueError,
        lambda: plan_scaling(
            provider, ClusterDesired("web", 1, "std-2"), ClusterLimits(2, 4), clock
        ),
    )
    other = InMemoryClusterProvider("other", clock)
    expect_error(
        ValueError,
        lambda: plan_scaling(other, desired, limits, clock),
    )
    expect_error(
        ValueError,
        lambda: apply_cluster_plan(other, desired, limits, clock),
    )


def test_desired_limits_node_and_observation_validation():
    for kwargs in (
        {"min_nodes": -1, "max_nodes": 2},
        {"min_nodes": 3, "max_nodes": 2},
        {"min_nodes": 0, "max_nodes": 0},
        {"min_nodes": 0, "max_nodes": 10001},
        {"min_nodes": 0, "max_nodes": 2, "max_surge": 0},
        {"min_nodes": 0, "max_nodes": 2, "max_surge": 101},
        {"min_nodes": 0, "max_nodes": 2, "max_unavailable": 0},
        {"min_nodes": 0, "max_nodes": 2, "max_unavailable": 101},
    ):
        expect_error(ValueError, lambda k=kwargs: ClusterLimits(**k))
    for kwargs in (
        {"min_nodes": True, "max_nodes": 2},
        {"min_nodes": 0, "max_nodes": "2"},
        {"min_nodes": 0, "max_nodes": 2, "max_surge": True},
        {"min_nodes": 0, "max_nodes": 2, "max_unavailable": 1.5},
    ):
        expect_error(TypeError, lambda k=kwargs: ClusterLimits(**k))
    expect_error(ValueError, lambda: ClusterDesired("bad name", 1))
    expect_error(TypeError, lambda: ClusterDesired(1, 1))
    expect_error(ValueError, lambda: ClusterDesired("web", -1))
    expect_error(ValueError, lambda: ClusterDesired("web", 10001))
    expect_error(TypeError, lambda: ClusterDesired("web", True))
    expect_error(TypeError, lambda: ClusterDesired("web", "1"))
    expect_error(ValueError, lambda: ClusterDesired("web", 1, "bad template"))
    expect_error(ValueError, lambda: ClusterDesired("web", 1, "std", -1))
    expect_error(ValueError, lambda: ClusterDesired("web", 1, "std", 86401))
    expect_error(TypeError, lambda: ClusterDesired("web", 1, "std", True))
    expect_error(ValueError, lambda: ClusterNode("web-1", "std", "unknown"))
    expect_error(TypeError, lambda: ClusterNode("web-1", "std", 1))
    expect_error(ValueError, lambda: ClusterNode("web-1", "std", "draining"))
    expect_error(
        ValueError,
        lambda: ClusterNode("web-1", "std", "ready", drain_started_at=1.0),
    )
    expect_error(
        ValueError,
        lambda: ClusterNode("web-1", "std", "draining", drain_started_at=-1.0),
    )
    expect_error(
        ValueError,
        lambda: ClusterNode("web-1", "std", "draining", drain_started_at=float("nan")),
    )
    expect_error(
        TypeError,
        lambda: ClusterNode("web-1", "std", "draining", drain_started_at="now"),
    )
    expect_error(ValueError, lambda: ClusterNode("bad id", "std"))
    expect_error(ValueError, lambda: ClusterNode("web-1", "bad template"))
    expect_error(TypeError, lambda: ClusterNode(1, "std"))

    class RawProvider(ClusterProvider):
        def __init__(self, raw):
            self.raw = raw

        def inspect_cluster(self):
            return self.raw

        def apply_cluster_plan(self, actions):
            return len(actions)

    good = {"name": "web", "nodes": [], "generation": 2}
    assert inspect_cluster(RawProvider(good)).generation == 2
    node = {"node_id": "web-1", "template": "std", "state": "ready"}
    cases = [
        (None, TypeError),
        ({}, ValueError),
        ({"name": "web"}, ValueError),
        ({"name": "web", "nodes": "nope"}, TypeError),
        ({**good, "name": "bad name"}, ValueError),
        ({**good, "nodes": ["bad"]}, TypeError),
        ({**good, "nodes": [{"node_id": "web-1"}]}, ValueError),
        ({**good, "nodes": [node, node]}, ValueError),
        ({**good, "nodes": [{**node, "state": "unknown"}]}, ValueError),
        ({**good, "nodes": [{**node, "state": "draining"}]}, ValueError),
        ({**good, "generation": True}, TypeError),
        ({**good, "generation": -1}, ValueError),
    ]
    for raw, error_type in cases:
        expect_error(error_type, lambda r=raw: inspect_cluster(RawProvider(r)))
    expect_error(TypeError, lambda: inspect_cluster(object()))
    expect_error(TypeError, lambda: plan_scaling(RawProvider(good), object(), ClusterLimits(0, 1), FixedClock()))
    expect_error(TypeError, lambda: plan_scaling(RawProvider(good), ClusterDesired("web", 0), object(), FixedClock()))
    expect_error(
        TypeError,
        lambda: plan_scaling(RawProvider(good), ClusterDesired("web", 0), ClusterLimits(0, 1), "clock"),
    )


def test_provider_atomic_validation_and_failure_paths():
    clock = FixedClock(10.0)
    provider = InMemoryClusterProvider(
        "web",
        clock,
        nodes=(
            ClusterNode("web-node-001", "std-2", "ready"),
            ClusterNode("web-node-002", "std-2", "not_ready"),
            ClusterNode("web-node-003", "std-2", "draining", 0.0),
        ),
    )
    add = {"action": "add_node", "node_id": "web-node-004", "template": "std-2"}
    drain = {"action": "drain_node", "node_id": "web-node-001"}
    early_remove = {
        "action": "remove_node",
        "node_id": "web-node-003",
        "drain_timeout": 30,
    }
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan([add, drain, early_remove]),
    )
    state = provider.inspect_cluster()
    assert state["generation"] == 0 and provider.audit == []
    assert [node["node_id"] for node in state["nodes"]] == [
        "web-node-001",
        "web-node-002",
        "web-node-003",
    ]
    assert state["nodes"][0]["state"] == "ready"
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan([add, add]),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan(
            [{"action": "drain_node", "node_id": "web-node-002"}]
        ),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan(
            [{"action": "remove_node", "node_id": "web-node-001", "drain_timeout": 0}]
        ),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan(
            [{"action": "remove_node", "node_id": "missing", "drain_timeout": 0}]
        ),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan([{"action": "unknown", "node_id": "x"}]),
    )
    expect_error(TypeError, lambda: provider.apply_cluster_plan("not-actions"))
    expect_error(
        ValueError,
        lambda: provider.apply_cluster_plan(
            [{"action": "add_node", "node_id": "bad id", "template": "std-2"}]
        ),
    )
    assert provider.apply_cluster_plan([]) == 0
    assert provider.inspect_cluster()["generation"] == 0
    applied = provider.apply_cluster_plan(
        [
            {
                "action": "remove_node",
                "node_id": "web-node-002",
                "drain_timeout": 0,
            },
            add,
            drain,
        ]
    )
    assert applied == 3
    after = provider.inspect_cluster()
    assert after["generation"] == 1
    assert [node["node_id"] for node in after["nodes"]] == [
        "web-node-001",
        "web-node-003",
        "web-node-004",
    ]
    assert after["nodes"][0]["state"] == "draining"
    assert after["nodes"][0]["drain_started_at"] == 10.0
    assert after["nodes"][2]["state"] == "ready"
    assert [entry["timestamp"] for entry in provider.audit] == [10.0] * 3
    clock.now = 40.0
    removed = provider.apply_cluster_plan([early_remove])
    assert removed == 1
    assert [node["node_id"] for node in provider.inspect_cluster()["nodes"]] == [
        "web-node-001",
        "web-node-004",
    ]

    bad_clock = FixedClock(5.0)
    bad_clock.now = float("nan")
    broken_clock = InMemoryClusterProvider("web", bad_clock)
    expect_error(
        ValueError,
        lambda: broken_clock.apply_cluster_plan([add]),
    )
    assert broken_clock.inspect_cluster()["generation"] == 0
    expect_error(TypeError, lambda: InMemoryClusterProvider("web", "clock"))
    expect_error(
        ValueError,
        lambda: InMemoryClusterProvider(
            "web",
            clock,
            nodes=(ClusterNode("web-1", "std"), ClusterNode("web-1", "std")),
        ),
    )
    expect_error(TypeError, lambda: InMemoryClusterProvider("web", clock, nodes="bad"))

    class ExplodingProvider(InMemoryClusterProvider):
        def apply_cluster_plan(self, actions):
            raise RuntimeError("cluster api offline")

    exploding = ExplodingProvider("web", clock)
    desired = ClusterDesired("web", 1, "std-2", 60)
    limits = ClusterLimits(0, 2)
    expect_error(
        RuntimeError,
        lambda: apply_cluster_plan(exploding, desired, limits, clock),
    )
    assert exploding.inspect_cluster()["generation"] == 0

    class PartialProvider(InMemoryClusterProvider):
        def apply_cluster_plan(self, actions):
            return 0

    partial = PartialProvider("web", clock)
    result = apply_cluster_plan(partial, desired, limits, clock)
    assert result.applied_count == 0
    assert result.applied_actions == ()
    assert result.converged is False
    codes = [item.code for item in result.diagnostics]
    assert codes == ["cluster.partial_apply", "cluster.not_converged"]


def test_module_capability_functions_and_plan_apply():
    clock = FixedClock(0.0)
    provider = InMemoryClusterProvider("web", clock)
    desired = ClusterDesired("web", 1, "std-2", 60)
    limits = ClusterLimits(0, 2, max_surge=1, max_unavailable=1)
    assert inspect_cluster(provider).nodes == ()
    assert cluster_drift(provider, desired).delta == -1
    plan = plan_scaling(provider, desired, limits, clock)
    assert [(a.action, a.node_id) for a in plan.actions] == [
        ("add_node", "web-node-001")
    ]
    result = apply_cluster_plan(provider, desired, limits, clock, plan)
    assert result.applied_count == 1 and result.converged is True
    assert result.drift_after.converged is True
    assert [node.node_id for node in result.after.nodes] == ["web-node-001"]
    second = apply_cluster_plan(provider, desired, limits, clock)
    assert second.applied_count == 0 and second.converged is True
    assert provider.inspect_cluster()["generation"] == 1
    other_plan = ClusterPlan(
        "other", 1, (), True, False, (), 0.0
    )
    expect_error(
        ValueError,
        lambda: apply_cluster_plan(provider, desired, limits, clock, other_plan),
    )
    expect_error(
        TypeError,
        lambda: apply_cluster_plan(provider, desired, limits, clock, object()),
    )
```

## Examples

### Scale a cluster up in bounded surge steps

```python
class ExampleClock:
    now = 100.0

    def __call__(self) -> float:
        return self.now


clock = ExampleClock()
provider = InMemoryClusterProvider("web", clock)
desired = ClusterDesired("web", replicas=3, node_template="std-2", drain_timeout=60)
limits = ClusterLimits(min_nodes=0, max_nodes=10, max_surge=2, max_unavailable=2)
plan = plan_scaling(provider, desired, limits, clock)
print("plan:", [(a.action, a.node_id) for a in plan.actions])
result = apply_cluster_plan(provider, desired, limits, clock, plan)
print("first pass:", result.applied_count, "converged:", result.converged)
final = apply_cluster_plan(provider, desired, limits, clock)
print("second pass:", final.applied_count, "converged:", final.converged)
print("nodes:", [node.to_dict() for node in final.after.nodes])
```

### Replace wrong-template nodes with drain timeout

```python
clock = ExampleClock()
provider = InMemoryClusterProvider(
    "api",
    clock,
    nodes=(ClusterNode("api-node-001", "old-1", "ready"),),
)
desired = ClusterDesired("api", replicas=1, node_template="new-2", drain_timeout=30)
limits = ClusterLimits(0, 2, max_surge=1, max_unavailable=1)
first = apply_cluster_plan(provider, desired, limits, clock)
print("after first:", [(n.node_id, n.state) for n in first.after.nodes])
print("drift reasons:", first.drift_after.reasons)
clock.now = 130.0
final = apply_cluster_plan(provider, desired, limits, clock)
print("final:", [(n.node_id, n.template) for n in final.after.nodes])
print("converged:", final.converged)
```

### Limits, draining wait, and provider rollback

```python
clock = ExampleClock()
provider = InMemoryClusterProvider(
    "web",
    clock,
    nodes=(
        ClusterNode("web-node-001", "std-2", "ready"),
        ClusterNode("web-node-002", "std-2", "ready"),
    ),
)
desired = ClusterDesired("web", replicas=1, node_template="std-2", drain_timeout=60)
limits = ClusterLimits(0, 2, max_surge=1, max_unavailable=1)
first = apply_cluster_plan(provider, desired, limits, clock)
print("drained one:", first.applied_count, "converged:", first.converged)
clock.now = 160.0
plan = plan_scaling(provider, desired, limits, clock)
print("next actions:", [a.action for a in plan.actions])
try:
    provider.apply_cluster_plan(
        [{"action": "remove_node", "node_id": "web-node-001", "drain_timeout": 1000}]
    )
except ValueError as exc:
    print("rollback preserved generation:", provider.inspect_cluster()["generation"], exc)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-cluster-resource`, four declared capabilities |
| Desired versus observed cluster state | Conformant | `ClusterDesired`, `ClusterObservation`, `ClusterDrift` |
| Scaling limits and surge bounds | Conformant | Multi-pass scale-up, max_nodes, max_unavailable tests |
| Drain timeout and rollout ordering | Conformant | Timed drain then remove; actions ordered remove-add-drain |
| Atomic provider stub | Conformant | Invalid sequence leaves nodes, generation, audit unchanged |
| Template mismatch and not-ready replacement | Conformant | Surge replacement and immediate not-ready removal tests |
| Injected clock and diagnostics | Conformant | Fixed clock timestamps and structured plan/apply diagnostics |
| No external side effects | Conformant | Standard library only; in-memory provider stub |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid limits, desired, node, or observation fields | `TypeError` or `ValueError` during validation | Supply in-range and consistent values |
| Desired replicas outside limits | `ValueError` before planning or applying | Adjust desired replicas or limits |
| Observed cluster name differs from desired | `ValueError` before planning or applying | Point provider at intended cluster |
| Node draining before timeout | Plan waits with `cluster.waiting_drain`; remove rejected | Advance clock or wait for drain timeout |
| Surge or unavailable budget exhausted | Plan emits at most configured actions and marks waiting | Run additional plans or raise limits |
| Max nodes room exhausted | Additions wait until removals complete | Scale after removal or raise `max_nodes` |
| Provider removes ready node or removes early | Provider simulation raises and commits nothing | Drain first and wait until timeout elapses |
| Clock non-callable or non-finite/negative | Error before provider mutation | Repair injected clock source |
| Provider apply raises | Exception propagates from `apply_cluster_plan` | Restore provider and retry |
| Provider applies fewer actions than planned | Partial warning and non-converged result | Re-inspect drift and re-plan |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `ClusterLimits` | `ClusterLimits(min_nodes, max_nodes, max_surge=1, max_unavailable=1)` | Validated limits |
| `ClusterDesired` | `ClusterDesired(name, replicas, node_template="standard-1", drain_timeout=300)` | Desired cluster |
| `ClusterNode` | `ClusterNode(node_id, template, state="ready", drain_started_at=None)` | Validated node |
| `InMemoryClusterProvider` | `InMemoryClusterProvider(name, clock, nodes=())` | Deterministic provider stub |
| `inspect_cluster` | `inspect_cluster(provider)` | `ClusterObservation` |
| `cluster_drift` | `cluster_drift(provider, desired)` | `ClusterDrift` |
| `plan_scaling` | `plan_scaling(provider, desired, limits, clock)` | `ClusterPlan` |
| `apply_cluster_plan` | `apply_cluster_plan(provider, desired, limits, clock, plan=None)` | `ClusterApplyResult` |

## Related Modules

- [Managed Queue](./resource.mam) — original queue reconciliation resource
- [Object Bucket Resource](./bucket-resource.mam) — sibling desired-state resource
- [Secret Rotation Resource](./secret-resource.mam) — sibling clock-driven resource
- [DNS Record Resource](./dns-resource.mam) — sibling minimal-change resource
- [Resource System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Resource templates](../../../templates/resource/)
- [Resource example README](../README.md)
- [TTL Cache Component](../../component/modules/cache.mam)
