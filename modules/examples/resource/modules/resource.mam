---
# MAM Metadata
id: example-resource
name: Managed Queue
version: 2.0.0
type: resource

author: MAM Team

description: >
  A managed work queue that reconciles external broker depth towards a desired
  target with an injected clock and provider stub. It observes, plans bounded
  production, reports surplus without deleting messages, exposes structured
  diagnostics, and supports deterministic convergence and drift inspection.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - resource
  - queue
  - reconcile

dependencies: []

capabilities:
  - observe
  - plan
  - reconcile
  - drift

permissions:
  filesystem:
    - read
---

# Managed Queue

## Purpose

A `resource` is state that the runtime does not own. The bytes live in a
broker, a bucket or a cluster; the module's job is to describe what that state
*should* be and to keep nudging reality towards it. This resource manages a
work queue held at a desired depth: when the queue is short the reconciler
produces work up to the target in bounded batches, when it is long it stops
producing and reports the surplus, and every pass emits a structured report
describing what changed and why.

The provider is a small protocol with `observe` and `produce` operations, and
the module ships with a deterministic in-process stub. Planning is a pure
function of observed state, desired depth, tolerance and the per-pass cap, so
the same observation always yields the same plan. The reconciler never deletes
messages: a queue above target is reported as `drain` and left to the
provider's retention policy. All time-dependent output uses an injected clock
or a deterministic logical clock, so no wall-clock, network, or filesystem
side effects occur.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider | object | Yes | Object exposing `observe()` and `produce(messages)` |
| name | string | Yes | Non-empty resource name used in messages and reports |
| desired_depth | number | Yes | Target number of queued messages, integer >= 0 |
| max_produce | number | No | Cap on messages produced per pass, integer >= 1, default 10 |
| tolerance | number | No | Depth difference treated as converged, integer >= 0, default 1 |
| clock | object | No | Zero-argument callable returning finite epoch seconds |
| observed | object | No | Mapping with `depth` (and optional totals) for pure planning |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| name | string | The resource name |
| pass | number | One-based reconcile pass counter |
| depth | number | Messages queued according to the provider after the pass |
| desired_depth | number | Configured target depth |
| action | string | `produce`, `hold` or `drain` chosen for the pass |
| produced | number | Messages accepted by the provider during this pass |
| delta_before | number | Observed depth minus desired depth before changes |
| delta_after | number | Observed depth minus desired depth after changes |
| converged | boolean | True when `abs(delta_after) <= tolerance` |
| timestamp | number | Injected or logical clock reading for the pass |
| diagnostics | array | Structured diagnostic records with code, severity, message |
| drift | object | Optional `DriftSample` from `sample_drift()` |
| plan | object | `ReconcilePlan` mapping or dataclass from `plan()` / `plan_detail()` |

## Capabilities

### observe

Read the current queue state from the provider, validate that `depth` is a
non-negative integer and that optional counters are non-negative integers, and
return a normalized mapping. Provider exceptions propagate unchanged; the
resource never caches a previous depth between calls.

### plan

Compute a deterministic `ReconcilePlan` from observed state without mutating
the provider. `drain` is selected when drift exceeds positive tolerance,
`produce` when drift is below negative tolerance with a count capped by
`max_produce`, and `hold` when the queue is within tolerance. The legacy
mapping returned by `ManagedQueue.plan()` always contains `action`,
`produce_count` and `delta` plus descriptive fields.

### reconcile

Run exactly one pass: observe, plan, produce at most the planned batch, then
observe again and emit a report. The pass counter increments once, local
message tracking is committed only after the provider accepts the batch, and
structured diagnostics explain survive-cap behavior, surplus, hold, and
non-convergence.

### drift

Return the signed difference `observed_depth - desired_depth`. Positive drift
means surplus above target, negative drift means deficit below target, and zero
means exact convergence. The standalone `sample_drift()` helper returns the
richer `DriftSample` record with a band label and convergence flag.

## Rules

- The reconciler never deletes messages; an over-target queue is reported as
  `drain` and left to the provider's retention policy.
- A pass produces at most `max_produce` messages regardless of how far behind
  the queue is, so reconciliation is gradual rather than a burst.
- A queue within `tolerance` of the target is converged with action `hold` and
  zero produced messages.
- The provider is the only source of truth for depth; the reconciler never
  caches it between passes and always re-observes after applying a plan.
- A provider that raises propagates the exception; the reconciler does not
  swallow failures and report success, and it does not advance `passes`.
- A pass is the only unit of change: an observer polling concurrently sees
  complete observations, never a half-applied pass.
- `desired_depth` must be a non-negative integer; invalid values raise
  `ValueError` to preserve the original module contract.
- `max_produce` must be an integer >= 1 and `tolerance` an integer >= 0.
- Provider observations must contain an integer `depth >= 0`; malformed
  observations raise `TypeError` or `ValueError` before any plan is applied.
- The injected clock must be callable and return a finite number; when no
  clock is supplied a deterministic logical timestamp equal to the pass count
  is used instead of wall time.
- Local message history is append-only and only records messages the provider
  reported as accepted.

## Workflow

```mermaid
flowchart TD
    A[reconcile pass] --> B[observe depth from provider]
    B --> C[validate observation fields]
    C --> D[compute drift as depth minus desired]
    D --> E{drift above tolerance}
    E -->|yes| F[action drain and produce nothing]
    E -->|no| G{drift below minus tolerance}
    G -->|yes| H[action produce min of gap and max_produce]
    G -->|no| I[action hold and produce nothing]
    F --> J[emit report and diagnostic]
    H --> K[provider produce batch]
    K --> L[observe depth again]
    I --> L
    J --> L
    L --> M[increment passes and return report]
    M --> N{converged}
    N -->|yes| O[stop reconciling]
    N -->|no| P[run another pass when requested]
```

## Python

```python
"""Managed queue resource with injected clock and deterministic provider stub."""

from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Mapping, Optional

__all__ = [
    "DEFAULT_MAX_PRODUCE",
    "DEFAULT_TOLERANCE",
    "DRAIN",
    "HOLD",
    "PRODUCE",
    "Diagnostic",
    "DriftSample",
    "InProcessQueue",
    "ManagedQueue",
    "QueueObservation",
    "QueueProvider",
    "ReconcilePlan",
    "drain_to_depth",
    "drift",
    "observe",
    "plan",
    "reconcile",
]

PRODUCE = "produce"
HOLD = "hold"
DRAIN = "drain"

DEFAULT_MAX_PRODUCE = 10
DEFAULT_TOLERANCE = 1


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted by a reconcile pass."""

    code: str
    severity: str
    message: str
    details: tuple[tuple[str, Any], ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly mapping of this diagnostic."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "details": dict(self.details),
        }


@dataclass(frozen=True)
class QueueObservation:
    """Validated snapshot of provider queue state."""

    depth: int
    produced_total: int = 0
    drained_total: int = 0

    def to_dict(self) -> Dict[str, Any]:
        """Return the legacy provider-shaped mapping for this snapshot."""
        return {
            "depth": self.depth,
            "produced_total": self.produced_total,
            "drained_total": self.drained_total,
        }


@dataclass(frozen=True)
class ReconcilePlan:
    """Pure plan describing the next action for a queue observation."""

    action: str
    produce_count: int
    delta: int
    observed_depth: int
    desired_depth: int
    tolerance: int
    reason: str

    def to_dict(self) -> Dict[str, Any]:
        """Return the plan mapping, including legacy plan keys."""
        return {
            "action": self.action,
            "produce_count": self.produce_count,
            "delta": self.delta,
            "observed_depth": self.observed_depth,
            "desired_depth": self.desired_depth,
            "tolerance": self.tolerance,
            "reason": self.reason,
        }


@dataclass(frozen=True)
class DriftSample:
    """Structured drift sample relative to the configured target."""

    depth: int
    desired_depth: int
    delta: int
    band: str
    converged: bool

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly mapping of the drift sample."""
        return {
            "depth": self.depth,
            "desired_depth": self.desired_depth,
            "delta": self.delta,
            "band": self.band,
            "converged": self.converged,
        }


def _require_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    return value


def validate_observation(raw: Any) -> QueueObservation:
    """Validate a provider observation mapping and normalize its fields."""
    if not isinstance(raw, Mapping):
        raise TypeError("observation must be a mapping")
    if "depth" not in raw:
        raise ValueError("observation is missing depth")
    depth = _require_int(raw["depth"], "depth")
    if depth < 0:
        raise ValueError("depth must be non-negative")
    produced_total = raw.get("produced_total", 0)
    drained_total = raw.get("drained_total", 0)
    produced_total = _require_int(produced_total, "produced_total")
    drained_total = _require_int(drained_total, "drained_total")
    if produced_total < 0:
        raise ValueError("produced_total must be non-negative")
    if drained_total < 0:
        raise ValueError("drained_total must be non-negative")
    return QueueObservation(depth, produced_total, drained_total)


class QueueProvider:
    """Protocol a real broker adapter must satisfy."""

    def observe(self) -> Dict[str, Any]:
        """Return the broker's current queue observation mapping."""
        raise NotImplementedError

    def produce(self, messages: List[Dict[str, Any]]) -> int:
        """Append messages to the queue and return how many were accepted."""
        raise NotImplementedError


class InProcessQueue(QueueProvider):
    """Deterministic in-process stand-in for a broker."""

    def __init__(self, depth: int = 0) -> None:
        if isinstance(depth, bool) or not isinstance(depth, int) or depth < 0:
            raise ValueError("depth must be a non-negative integer")
        self.depth = depth
        self.produced: List[Dict[str, Any]] = []
        self.drained: List[Dict[str, Any]] = []
        self.observations = 0

    def observe(self) -> Dict[str, Any]:
        """Return depth and cumulative counters, incrementing observations."""
        self.observations += 1
        return {
            "depth": self.depth,
            "produced_total": len(self.produced),
            "drained_total": len(self.drained),
        }

    def produce(self, messages: List[Dict[str, Any]]) -> int:
        """Accept a batch of messages and grow the simulated depth."""
        if not isinstance(messages, list):
            raise TypeError("messages must be a list")
        self.produced.extend(messages)
        self.depth += len(messages)
        return len(messages)

    def drain(self, count: int) -> int:
        """Remove up to ``count`` messages for provider-side retention tests."""
        if isinstance(count, bool) or not isinstance(count, int) or count < 0:
            raise ValueError("count must be a non-negative integer")
        count = min(count, self.depth)
        self.drained.extend([{"drained": True}] * count)
        self.depth -= count
        return count


class ManagedQueue:
    """Keeps an external queue at a desired depth, one pass at a time."""

    def __init__(
        self,
        provider: QueueProvider,
        name: str,
        desired_depth: int,
        max_produce: int = DEFAULT_MAX_PRODUCE,
        tolerance: int = DEFAULT_TOLERANCE,
        clock: Optional[Callable[[], float]] = None,
    ) -> None:
        if not isinstance(name, str) or not name.strip():
            raise ValueError("name must be a non-empty string")
        if isinstance(desired_depth, bool) or not isinstance(desired_depth, int):
            raise ValueError("desired_depth must be a non-negative integer")
        if desired_depth < 0:
            raise ValueError("desired_depth must be a non-negative integer")
        if (
            isinstance(max_produce, bool)
            or not isinstance(max_produce, int)
            or max_produce < 1
        ):
            raise ValueError("max_produce must be an integer of at least 1")
        if (
            isinstance(tolerance, bool)
            or not isinstance(tolerance, int)
            or tolerance < 0
        ):
            raise ValueError("tolerance must be a non-negative integer")
        if clock is not None and not callable(clock):
            raise TypeError("clock must be callable")
        self.provider = provider
        self.name = name
        self.desired_depth = desired_depth
        self.max_produce = max_produce
        self.tolerance = tolerance
        self.passes = 0
        self.messages: List[Dict[str, Any]] = []
        self._clock = clock

    def _read_clock(self) -> float:
        if self._clock is None:
            return float(self.passes)
        raw = self._clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        timestamp = float(raw)
        if timestamp != timestamp or timestamp in (float("inf"), float("-inf")):
            raise ValueError("clock must return a finite number")
        return timestamp

    def observe(self) -> Dict[str, Any]:
        """Observe the provider and return a validated normalized mapping."""
        return validate_observation(self.provider.observe()).to_dict()

    def drift(self, observed: Mapping[str, Any]) -> int:
        """Return signed observed depth minus desired depth."""
        if not isinstance(observed, Mapping):
            if isinstance(observed, QueueObservation):
                observed = observed.to_dict()
            else:
                raise TypeError("observed must be a mapping")
        snapshot = validate_observation(observed)
        return snapshot.depth - self.desired_depth

    def plan_detail(self, observed: Mapping[str, Any]) -> ReconcilePlan:
        """Build the immutable reconcile plan for an observation."""
        if isinstance(observed, QueueObservation):
            observed = observed.to_dict()
        snapshot = validate_observation(observed)
        delta = snapshot.depth - self.desired_depth
        if delta > self.tolerance:
            return ReconcilePlan(
                action=DRAIN,
                produce_count=0,
                delta=delta,
                observed_depth=snapshot.depth,
                desired_depth=self.desired_depth,
                tolerance=self.tolerance,
                reason="surplus_above_tolerance",
            )
        if delta < -self.tolerance:
            return ReconcilePlan(
                action=PRODUCE,
                produce_count=min(-delta, self.max_produce),
                delta=delta,
                observed_depth=snapshot.depth,
                desired_depth=self.desired_depth,
                tolerance=self.tolerance,
                reason="deficit_below_tolerance",
            )
        return ReconcilePlan(
            action=HOLD,
            produce_count=0,
            delta=delta,
            observed_depth=snapshot.depth,
            desired_depth=self.desired_depth,
            tolerance=self.tolerance,
            reason="within_tolerance",
        )

    def plan(self, observed: Mapping[str, Any]) -> Dict[str, Any]:
        """Return the reconcile plan mapping for the supplied observation."""
        return self.plan_detail(observed).to_dict()

    def sample_drift(self, observed: Optional[Mapping[str, Any]] = None) -> DriftSample:
        """Return a structured drift sample, observing when not supplied."""
        if observed is None:
            observed = self.observe()
        snapshot = validate_observation(observed)
        delta = snapshot.depth - self.desired_depth
        if delta > self.tolerance:
            band = "over"
        elif delta < -self.tolerance:
            band = "under"
        else:
            band = "within"
        return DriftSample(
            depth=snapshot.depth,
            desired_depth=self.desired_depth,
            delta=delta,
            band=band,
            converged=abs(delta) <= self.tolerance,
        )

    def _build_messages(self, count: int) -> List[Dict[str, Any]]:
        base = len(self.messages)
        return [
            {"queue": self.name, "seq": base + index + 1}
            for index in range(count)
        ]

    def reconcile(self) -> Dict[str, Any]:
        """Run one atomic observe-plan-produce-observe pass and report it."""
        observed = self.observe()
        step = self.plan_detail(observed)
        produced = 0
        if step.produce_count > 0:
            batch = self._build_messages(step.produce_count)
            raw_produced = self.provider.produce(batch)
            if isinstance(raw_produced, bool) or not isinstance(raw_produced, int):
                raise TypeError("produce must return an integer count")
            if raw_produced < 0 or raw_produced > len(batch):
                raise ValueError("produce returned an out-of-range count")
            produced = raw_produced
            self.messages.extend(batch[:produced])
        after = self.observe()
        timestamp = self._read_clock()
        self.passes += 1
        delta_after = int(after["depth"]) - self.desired_depth
        converged = abs(delta_after) <= self.tolerance
        diagnostics: List[Diagnostic] = []
        if step.action == DRAIN:
            diagnostics.append(
                Diagnostic(
                    code="queue.over_target",
                    severity="warning",
                    message="queue exceeds target; leaving retention to provider",
                    details=(("surplus", step.delta),),
                )
            )
        elif step.action == PRODUCE:
            diagnostics.append(
                Diagnostic(
                    code="queue.produced",
                    severity="info",
                    message="produced bounded batch toward desired depth",
                    details=(("produced", produced), ("planned", step.produce_count)),
                )
            )
        else:
            diagnostics.append(
                Diagnostic(
                    code="queue.hold",
                    severity="info",
                    message="queue within tolerance of target",
                    details=(("delta", step.delta),),
                )
            )
        if not converged:
            diagnostics.append(
                Diagnostic(
                    code="queue.not_converged",
                    severity="warning",
                    message="pass finished outside tolerance",
                    details=(
                        ("delta_after", delta_after),
                        ("tolerance", self.tolerance),
                    ),
                )
            )
        return {
            "name": self.name,
            "pass": self.passes,
            "depth": int(after["depth"]),
            "desired_depth": self.desired_depth,
            "action": step.action,
            "produced": produced,
            "delta_before": step.delta,
            "delta_after": delta_after,
            "converged": converged,
            "timestamp": timestamp,
            "tolerance": self.tolerance,
            "max_produce": self.max_produce,
            "diagnostics": [item.to_dict() for item in diagnostics],
        }

    def reconcile_until_converged(self, max_passes: int = 20) -> List[Dict[str, Any]]:
        """Run passes until converged or until ``max_passes`` is reached."""
        if (
            isinstance(max_passes, bool)
            or not isinstance(max_passes, int)
            or max_passes < 1
        ):
            raise ValueError("max_passes must be an integer of at least 1")
        reports: List[Dict[str, Any]] = []
        for _ in range(max_passes):
            report = self.reconcile()
            reports.append(report)
            if report["converged"]:
                break
        return reports


def drain_to_depth(provider: InProcessQueue, target: int) -> int:
    """Drain a queue that the reconciler deliberately never truncates."""
    if isinstance(target, bool) or not isinstance(target, int) or target < 0:
        raise ValueError("target must be a non-negative integer")
    if provider.depth <= target:
        return 0
    return provider.drain(provider.depth - target)


def _require_queue(queue: Any) -> ManagedQueue:
    if not isinstance(queue, ManagedQueue):
        raise TypeError("queue must be a ManagedQueue")
    return queue


def observe(queue: ManagedQueue) -> Dict[str, Any]:
    """Capability function: observe the managed queue provider."""
    return _require_queue(queue).observe()


def plan(queue: ManagedQueue, observed: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
    """Capability function: plan from an observation or the current state."""
    target = _require_queue(queue)
    snapshot = target.observe() if observed is None else observed
    return target.plan(snapshot)


def reconcile(queue: ManagedQueue) -> Dict[str, Any]:
    """Capability function: run one reconcile pass."""
    return _require_queue(queue).reconcile()


def drift(queue: ManagedQueue, observed: Optional[Mapping[str, Any]] = None) -> int:
    """Capability function: return signed drift from an observation."""
    target = _require_queue(queue)
    snapshot = target.observe() if observed is None else observed
    return target.drift(snapshot)
```

## Tests

### Input

```yaml
name: jobs
desired_depth: 5
initial_depth: 0
max_produce: 2
```

### Expected

```yaml
converged_after: 3
final_depth: 5
```

```python
class FixedClock:
    def __init__(self, start: float = 1000.0) -> None:
        self.now = start
        self.reads = 0

    def __call__(self) -> float:
        self.reads += 1
        return self.now


def make_queue(depth=0, desired=5, **kwargs):
    return ManagedQueue(InProcessQueue(depth), "jobs", desired, **kwargs)


def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_produces_until_converged():
    queue = make_queue(0, 5, max_produce=2, tolerance=0)
    reports = queue.reconcile_until_converged()
    assert queue.passes == 3
    assert reports[-1]["converged"] is True
    assert reports[-1]["depth"] == 5
    assert reports[-1]["delta_after"] == 0
    assert [report["produced"] for report in reports] == [2, 2, 1]


def test_holds_when_within_tolerance():
    queue = make_queue(5, 5)
    report = queue.reconcile()
    assert report["action"] == HOLD
    assert report["produced"] == 0
    assert report["converged"] is True
    assert report["diagnostics"][0]["code"] == "queue.hold"


def test_reports_drain_without_deleting():
    provider = InProcessQueue(20)
    queue = ManagedQueue(provider, "jobs", 5)
    report = queue.reconcile()
    assert report["action"] == DRAIN
    assert report["produced"] == 0
    assert provider.depth == 20
    assert provider.drained == []
    assert report["converged"] is False
    codes = {item["code"] for item in report["diagnostics"]}
    assert codes == {"queue.over_target", "queue.not_converged"}


def test_drift_is_signed_and_sampled():
    queue = make_queue(3, 5)
    assert queue.drift({"depth": 3}) == -2
    assert queue.drift({"depth": 9}) == 4
    under = queue.sample_drift({"depth": 3})
    assert (under.band, under.converged, under.delta) == ("under", False, -2)
    over = queue.sample_drift({"depth": 9})
    assert (over.band, over.converged) == ("over", False)
    within = queue.sample_drift({"depth": 5})
    assert (within.band, within.converged, within.delta) == ("within", True, 0)


def test_production_is_capped_per_pass():
    queue = make_queue(0, 100, max_produce=10)
    report = queue.reconcile()
    assert report["produced"] == 10
    assert report["converged"] is False
    assert queue.messages[0] == {"queue": "jobs", "seq": 1}
    assert queue.messages[-1] == {"queue": "jobs", "seq": 10}


def test_provider_is_the_only_source_of_truth():
    provider = InProcessQueue(2)
    queue = ManagedQueue(provider, "jobs", 2)
    queue.reconcile()
    provider.depth = 99
    report = queue.reconcile()
    assert report["depth"] == 99
    assert report["action"] == DRAIN


def test_provider_failure_propagates():
    class BrokenProvider(QueueProvider):
        def observe(self):
            raise ConnectionError("broker unreachable")

        def produce(self, messages):
            return 0

    queue = ManagedQueue(BrokenProvider(), "jobs", 1)
    expect_error(ConnectionError, queue.reconcile)
    assert queue.passes == 0


def test_invalid_configuration_is_rejected():
    for args in ((-1,), ("5",)):
        expect_error(ValueError, lambda a=args: ManagedQueue(InProcessQueue(), "jobs", *a))
    for bad in (0, -1, True, "2"):
        expect_error(
            ValueError,
            lambda v=bad: ManagedQueue(InProcessQueue(), "jobs", 1, max_produce=v),
        )
    for bad in (-1, True, "1"):
        expect_error(
            ValueError,
            lambda v=bad: ManagedQueue(InProcessQueue(), "jobs", 1, tolerance=v),
        )
    for bad in ("", "   ", 42):
        expect_error(ValueError, lambda v=bad: ManagedQueue(InProcessQueue(), v, 1))
    expect_error(TypeError, lambda: ManagedQueue(InProcessQueue(), "jobs", 1, clock="x"))
    queue = make_queue(1, 1)
    expect_error(ValueError, lambda: queue.reconcile_until_converged(0))
    expect_error(ValueError, lambda: drain_to_depth(InProcessQueue(3), -1))


def test_injected_clock_and_plan_shape():
    clock = FixedClock(1234.5)
    queue = make_queue(0, 4, max_produce=2, tolerance=0, clock=clock)
    first = queue.reconcile()
    clock.now = 1300.0
    second = queue.reconcile()
    assert first["timestamp"] == 1234.5
    assert second["timestamp"] == 1300.0
    assert clock.reads == 2
    step = queue.plan({"depth": 1})
    assert step["action"] == PRODUCE
    assert step["produce_count"] == 2
    assert step["delta"] == -3
    assert step["reason"] == "deficit_below_tolerance"
    assert step["observed_depth"] == 1
    assert step["desired_depth"] == 4
    assert step["tolerance"] == 0


def test_logical_clock_is_deterministic():
    queue = make_queue(0, 3, max_produce=1, tolerance=0)
    reports = queue.reconcile_until_converged(max_passes=5)
    assert [report["timestamp"] for report in reports] == [0.0, 1.0, 2.0]
    assert [report["pass"] for report in reports] == [1, 2, 3]


def test_malformed_observations_raise_without_side_effects():
    queue = make_queue(1, 3)
    for bad, error_type in (
        (None, TypeError),
        ({"depth": "3"}, TypeError),
        ({"depth": True}, TypeError),
        ({"depth": -1}, ValueError),
        ({"produced_total": -1, "depth": 1}, ValueError),
        ({"depth": 1, "drained_total": "0"}, TypeError),
        ({}, ValueError),
    ):
        expect_error(error_type, lambda obs=bad: queue.plan(obs))
        expect_error(error_type, lambda obs=bad: queue.drift(obs))
    assert queue.passes == 0
    assert queue.messages == []


def test_failed_produce_is_atomic_locally():
    class FailingProduce(InProcessQueue):
        def produce(self, messages):
            raise RuntimeError("broker rejected batch")

    provider = FailingProduce(0)
    queue = ManagedQueue(provider, "jobs", 3, max_produce=2, tolerance=0)
    expect_error(RuntimeError, queue.reconcile)
    assert queue.passes == 0
    assert queue.messages == []
    assert provider.depth == 0
    expect_error(TypeError, lambda: observe(object()))
    expect_error(TypeError, lambda: plan(object()))
    expect_error(TypeError, lambda: reconcile(object()))
    expect_error(TypeError, lambda: drift(object()))


def test_module_capability_functions_and_provider_drain():
    provider = InProcessQueue(1)
    queue = ManagedQueue(provider, "jobs", 4, max_produce=2, tolerance=0)
    assert observe(queue)["depth"] == 1
    assert plan(queue, {"depth": 1})["action"] == PRODUCE
    assert drift(queue, {"depth": 1}) == -3
    report = reconcile(queue)
    assert report["depth"] == 3
    assert report["produced"] == 2
    assert drain_to_depth(provider, 4) == 0
    provider.depth = 10
    assert drain_to_depth(provider, 4) == 6
    assert provider.depth == 4
```

## Examples

### Gradual convergence with an injected provider

```python
provider = InProcessQueue(depth=1)
queue = ManagedQueue(
    provider,
    "jobs",
    desired_depth=6,
    max_produce=2,
    tolerance=0,
)

print("before:", queue.observe())
for report in queue.reconcile_until_converged():
    print(
        f"pass {report['pass']}: depth={report['depth']} "
        f"action={report['action']} produced={report['produced']} "
        f"converged={report['converged']}"
    )
print("after:", queue.observe())
```

### Surplus is reported, never deleted by the reconciler

```python
crowded = ManagedQueue(
    InProcessQueue(depth=12),
    "jobs",
    desired_depth=6,
    tolerance=0,
)
report = crowded.reconcile()
print("action:", report["action"])
print("diagnostic:", report["diagnostics"][0]["code"])
print("still queued:", crowded.observe()["depth"])
print("provider owner drained:", drain_to_depth(crowded.provider, 6))
```

### Deterministic clock and structured drift sampling

```python
clock = FixedClock(start=500.0)
clocked = ManagedQueue(
    InProcessQueue(depth=2),
    "priority",
    desired_depth=5,
    max_produce=3,
    tolerance=0,
    clock=clock,
)
sample = clocked.sample_drift()
print("sample:", sample.to_dict())
first = clocked.reconcile()
clock.now += 30.0
second = clocked.reconcile()
print("timestamps:", first["timestamp"], second["timestamp"])
print("plan keys:", sorted(second.keys()))
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-resource`, `Managed Queue`, four declared capabilities |
| Original public API preserved | Conformant | `QueueProvider`, `InProcessQueue`, `ManagedQueue`, `drain_to_depth` retained |
| Bounded production per pass | Conformant | `max_produce` cap test and multi-pass convergence report |
| Surplus reported without deletion | Conformant | Drain test proves provider depth and drained list untouched |
| Deterministic injected clock | Conformant | Fixed clock timestamps and logical fallback timestamps tested |
| Structured diagnostics and plan records | Conformant | Frozen `Diagnostic`, `ReconcilePlan`, `DriftSample`, `QueueObservation` |
| Contextual validation | Conformant | Configuration, observation mapping, and provider failures tested |
| No external side effects | Conformant | Standard library only; no wall clock, network, or filesystem calls |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid `desired_depth`, `max_produce`, or `tolerance` | Constructor raises `ValueError` before state exists | Supply in-range integer configuration |
| Provider observe raises | Exception propagates; pass counter and messages unchanged | Restore provider and retry the pass |
| Provider returns malformed observation | `TypeError` or `ValueError` raised before planning | Fix adapter output to include integer depth |
| Provider produce raises | Exception propagates; local history and pass counter unchanged | Retry after broker recovers; batch is regenerated deterministically |
| Provider reports partial or invalid produced count | Out-of-range `ValueError`, non-integer `TypeError` | Adapter must return accepted count within batch size |
| Queue is above target | Action `drain`, zero produced, warning diagnostics, no deletion | Provider owner applies retention or `drain_to_depth` |
| Queue behind target but cap limits batch | Action `produce`, warning `queue.not_converged` | Run additional passes until converged |
| Clock returns non-number or non-finite value | `TypeError` or `ValueError` before pass counter increments | Repair injected clock source |
| Convergence request limited by `max_passes` | Returns available reports without raising | Inspect `converged` flag and run again when expected |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `ManagedQueue(provider, name, desired_depth, max_produce=10, tolerance=1, clock=None)` | Configured queue resource |
| `observe` | `queue.observe()` or `observe(queue)` | Normalized observation mapping |
| `plan` | `queue.plan(observed)` or `plan(queue, observed=None)` | Plan mapping with legacy keys |
| `plan_detail` | `queue.plan_detail(observed)` | Frozen `ReconcilePlan` |
| `reconcile` | `queue.reconcile()` or `reconcile(queue)` | Pass report mapping |
| `drift` | `queue.drift(observed)` or `drift(queue, observed=None)` | Signed integer delta |
| `sample_drift` | `queue.sample_drift(observed=None)` | Frozen `DriftSample` |
| `reconcile_until_converged` | `queue.reconcile_until_converged(max_passes=20)` | List of pass reports |
| `drain_to_depth` | `drain_to_depth(provider, target)` | Messages drained by provider owner |

## Related Modules

- [Resource System](../system.mam) — composition root for this example folder
- [TTL Cache Component](../../component/modules/cache.mam) — sibling injected-clock component pattern
- [Object Bucket Resource](./bucket-resource.mam) — sibling desired-versus-observed resource
- [Secret Rotation Resource](./secret-resource.mam) — sibling clock-driven resource
- [DNS Record Resource](./dns-resource.mam) — sibling minimal-change resource
- [Compute Cluster Resource](./cluster-resource.mam) — sibling scaling resource

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Resource templates](../../../templates/resource/)
- [Resource example README](../README.md)
- [Circuit Breaker Component](../../component/modules/component.mam)
