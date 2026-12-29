---
# MAM Metadata
id: example-service
name: Worker Health Service
version: 2.0.0
type: service

author: MAM Team

description: >
  A long-running background service with an explicit lifecycle, a health
  endpoint, bounded concurrency, structured diagnostics and graceful
  drain-on-shutdown. Demonstrates the service type with deterministic ticks,
  injected clocks and an in-memory queue that can be driven without threads.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - service
  - health
  - background

dependencies: []

capabilities:
  - start
  - process
  - health
  - shutdown

permissions:
  filesystem:
    - read
---

# Worker Health Service

## Purpose

A `service` is the one module type that owns time. It does not return an answer,
it runs: it holds a loop, exposes a health endpoint, and must be able to stop
cleanly when the platform asks it to. This one drains a queue with a bounded
pool of workers, reports its lifecycle state through `health()`, and finishes
in-flight work on shutdown instead of dropping it.

For testability the loop is driven by an injected tick function rather than
`time.sleep`, and concurrency is modelled with an explicit worker count rather
than real threads. That keeps the service honest about its state machine —
`created`, `running`, `draining`, `stopped` — while remaining deterministic. A
real deployment swaps the tick for a timer and the worker count for a thread
pool; the contract does not change.

The module keeps the original `WorkerService` constructor, attributes and
methods intact. It adds strict configuration validation, an optional injected
clock, structured diagnostics for failed items, same-name wrapper functions for
every declared capability, and a readiness view suitable for a load balancer.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| queue | list | Yes | Work items the service consumes, consumed in order |
| handler | object | Yes | Callable turning one item into a result record |
| workers | number | No | Maximum items processed per tick, defaults to 4 |
| batch_size | number | No | Items pulled from the queue per tick, defaults to 8 |
| max_ticks | number | No | Safety bound on loop iterations, defaults to 1000 |
| clock | object | No | Callable returning finite epoch seconds for timestamps |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| state | string | One of created, running, draining, stopped |
| healthy | boolean | True when the service is running and the error rate is acceptable |
| ready | boolean | True when the service can accept new work |
| processed | number | Items successfully handled since start |
| failed | number | Items whose handler raised |
| remaining | number | Items still queued |
| results | list | Per-item outcome records in completion order |
| diagnostics | list | Structured failure diagnostics keyed by item index |

## Capabilities

### start

Move the service into the running state and reset counters, results and
diagnostics. Starting an already-running instance resets the current run, but a
service that is draining or stopped raises `RuntimeError` because a stopped
service never returns to running; restarting requires a new instance.

### process

Run one bounded tick of the worker loop, returning the results of that tick.
Each tick pulls at most `batch_size` items, handles at most `workers` items and
places untouched items back at the front of the queue in their original order.
Calling before `start`, after `shutdown`, or after the tick budget is exhausted
raises `RuntimeError`.

### health

Report the current lifecycle state, readiness, counters and queue depth for a
health endpoint. `healthy` is true only in the running state with zero failed
items. The returned mapping is a point-in-time copy and never includes mutable
internal collections.

### shutdown

Transition through `draining`, finish any in-flight items, mark the service
`stopped` and return the final results. The call is idempotent: a second call
returns the same summary without re-draining or mutating counters.

## Rules

- The service must refuse to process before `start` and after `shutdown`.
- Each tick handles at most `batch_size` items and at most `workers` items may
  be in flight.
- Deferred items from a partial batch are returned to the front of the queue in
  their original order before the next tick.
- A handler exception is recorded as a failed result and never stops the loop.
- `health()` reports healthy only in the running state with no failed items.
- `health()` reports ready only in the running state with no failed items and
  remaining tick budget.
- `shutdown()` is idempotent: a second call returns the same results and does
  not re-drain.
- The loop stops after `max_ticks` even if the queue is not empty, and reports
  the remaining count.
- A stopped service never returns to running; restarting requires a new instance.
- `workers`, `batch_size` and `max_ticks` must be integers of at least one;
  booleans, floats and strings are rejected with `TypeError`.
- The handler must be callable; otherwise construction raises `TypeError`.
- When a clock is supplied it must be callable and return one finite number per
  read; invalid clocks raise before state is mutated.
- Failures append one immutable diagnostic each; diagnostics are cleared by a
  new successful `start`.
- Standard library only; no threads, timers, network, filesystem or wall-clock
  reads are performed by the module.

## Lifecycle

| State | Meaning | Allowed next states | Health |
|-------|---------|---------------------|--------|
| `created` | Constructed but not started | `running`, `stopped` | Not healthy, not ready |
| `running` | Processing ticks | `running` (reset), `draining`, `stopped` | Healthy until first failure |
| `draining` | Finishing in-flight work | `stopped` | Not healthy, not ready |
| `stopped` | Terminal state | None | Not healthy, not ready |

`start()` is the only transition into `running`. `shutdown()` is the only
transition into `draining` and `stopped`. There is no path from `stopped` back
to `running`, which prevents a stale queue or counter set from leaking into a
new run.

## Health and Readiness

`health()` returns a flat mapping with stable keys. Liveness is represented by
`alive`, which stays true until the service reaches `stopped`. Readiness is
separate from liveness: a service that has recorded a handler failure remains
alive but is removed from rotation until a new run is started. `remaining`
tracks queued items only; `in_flight` tracks items deferred by the current tick
and is zero between ticks. `tick_budget_remaining` makes it obvious when a
service has stopped accepting work because `max_ticks` was reached.

## Shutdown and Drain

On `shutdown()` the service enters `draining` before touching in-flight work,
then invokes the handler for every remaining in-flight item, appends those
results, and finally transitions to `stopped`. The queue itself is not drained:
work that was never pulled stays in `remaining` so an operator can inspect or
hand it to a replacement instance. Because the in-memory model completes each
tick synchronously, `_in_flight` is normally empty at shutdown; the drain step
still exists so a real threaded adapter can reuse the same state machine.

## Workflow

```mermaid
flowchart TD
    A[created] -->|start| B[running]
    B --> C[health reports healthy]
    B --> D[tick pulls batch_size items]
    D --> E[process up to workers items]
    E --> F[record result or failure]
    F --> G{queue empty}
    G -->|no| D
    G -->|yes| H[shutdown drains in flight]
    B -->|shutdown| I[draining]
    I --> H
    H --> J[stopped and report results]
    B -->|handler raises| K[append diagnostic and failed result]
    K --> B
```

## Python

```python
"""Worker health service with deterministic ticks, diagnostics and drain."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

__all__ = [
    "CREATED",
    "RUNNING",
    "DRAINING",
    "STOPPED",
    "DEFAULT_WORKERS",
    "DEFAULT_BATCH_SIZE",
    "DEFAULT_MAX_TICKS",
    "Diagnostic",
    "WorkerService",
    "start",
    "process",
    "health",
    "shutdown",
    "handle_job",
]

CREATED = "created"
RUNNING = "running"
DRAINING = "draining"
STOPPED = "stopped"

DEFAULT_WORKERS = 4
DEFAULT_BATCH_SIZE = 8
DEFAULT_MAX_TICKS = 1000


def _require_positive_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if value < 1:
        raise ValueError(f"{label} must be at least 1")
    return value


def _read_optional_clock(clock: Optional[Callable[[], float]]) -> Optional[float]:
    if clock is None:
        return None
    if not callable(clock):
        raise TypeError("clock must be callable")
    raw = clock()
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        raise TypeError("clock must return a number")
    value = float(raw)
    if not math.isfinite(value):
        raise ValueError("clock must return a finite number")
    return value


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted when a handler fails."""

    code: str
    severity: str
    message: str
    details: Tuple[Tuple[str, Any], ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly diagnostic mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "details": dict(self.details),
        }


class WorkerService:
    """A long-running queue consumer with a health endpoint and drain."""

    name = "worker-health"

    def __init__(
        self,
        queue: Sequence[Any],
        handler: Callable[[Any], Any],
        workers: int = DEFAULT_WORKERS,
        batch_size: int = DEFAULT_BATCH_SIZE,
        max_ticks: int = DEFAULT_MAX_TICKS,
        clock: Optional[Callable[[], float]] = None,
    ) -> None:
        if not callable(handler):
            raise TypeError("handler must be callable")
        workers = _require_positive_int(workers, "workers")
        batch_size = _require_positive_int(batch_size, "batch_size")
        max_ticks = _require_positive_int(max_ticks, "max_ticks")
        if clock is not None and not callable(clock):
            raise TypeError("clock must be callable")
        if isinstance(queue, (str, bytes)):
            raise TypeError("queue must be an iterable of work items")
        try:
            initial_items = list(queue)
        except TypeError as exc:
            raise TypeError("queue must be an iterable of work items") from exc
        self.queue: List[Any] = initial_items
        self.handler = handler
        self.workers = workers
        self.batch_size = batch_size
        self.max_ticks = max_ticks
        self._clock = clock
        self.state = CREATED
        self.processed = 0
        self.failed = 0
        self.ticks = 0
        self.results: List[Dict[str, Any]] = []
        self.diagnostics: List[Diagnostic] = []
        self.started_at: Optional[float] = None
        self.stopped_at: Optional[float] = None
        self._in_flight: List[Any] = []

    def start(self) -> Dict[str, Any]:
        """Move into running and reset counters for a fresh run."""
        if self.state in (DRAINING, STOPPED):
            raise RuntimeError("service cannot be restarted once stopped")
        stamp = _read_optional_clock(self._clock)
        self.state = RUNNING
        self.processed = 0
        self.failed = 0
        self.ticks = 0
        self.results = []
        self.diagnostics = []
        self.started_at = stamp
        self.stopped_at = None
        return self.health()

    def _handle(self, item: Any) -> Dict[str, Any]:
        try:
            value = self.handler(item)
        except Exception as exc:
            self.failed += 1
            result = {"item": item, "ok": False, "error": type(exc).__name__}
            self.diagnostics.append(
                Diagnostic(
                    code="worker.handler_failed",
                    severity="error",
                    message=f"handler raised {type(exc).__name__}",
                    details=(
                        ("item", item),
                        ("error", type(exc).__name__),
                        ("ticks", self.ticks),
                    ),
                )
            )
            return result
        self.processed += 1
        return {"item": item, "ok": True, "value": value}

    def process(self) -> List[Dict[str, Any]]:
        """Run one bounded tick and return the results produced by it."""
        if self.state != RUNNING:
            raise RuntimeError(f"cannot process while {self.state}")
        if self.ticks >= self.max_ticks:
            raise RuntimeError("tick budget exhausted")
        self.ticks += 1
        batch: List[Any] = []
        while self.queue and len(batch) < self.batch_size:
            batch.append(self.queue.pop(0))
        handled, deferred = batch[: self.workers], batch[self.workers :]
        self._in_flight = list(deferred)
        tick_results = [self._handle(item) for item in handled]
        self._in_flight = []
        self.results.extend(tick_results)
        self.queue = deferred + self.queue
        return tick_results

    def health(self) -> Dict[str, Any]:
        """Return a point-in-time health and readiness snapshot."""
        ready = (
            self.state == RUNNING
            and self.failed == 0
            and self.ticks < self.max_ticks
        )
        return {
            "service": self.name,
            "state": self.state,
            "healthy": self.state == RUNNING and self.failed == 0,
            "ready": ready,
            "alive": self.state != STOPPED,
            "processed": self.processed,
            "failed": self.failed,
            "remaining": len(self.queue),
            "in_flight": len(self._in_flight),
            "ticks": self.ticks,
            "tick_budget_remaining": max(0, self.max_ticks - self.ticks),
            "diagnostics": len(self.diagnostics),
            "started_at": self.started_at,
            "stopped_at": self.stopped_at,
        }

    def shutdown(self) -> Dict[str, Any]:
        """Drain in-flight work, stop and return the final summary."""
        if self.state == STOPPED:
            return {
                "state": self.state,
                "results": list(self.results),
                "processed": self.processed,
                "failed": self.failed,
                "remaining": len(self.queue),
            }
        self.state = DRAINING
        drained = [self._handle(item) for item in self._in_flight]
        self.results.extend(drained)
        self._in_flight = []
        self.state = STOPPED
        self.stopped_at = _read_optional_clock(self._clock)
        return {
            "state": self.state,
            "results": list(self.results),
            "processed": self.processed,
            "failed": self.failed,
            "remaining": len(self.queue),
        }

    def run(self) -> Dict[str, Any]:
        """Start, process until empty or budget-bound, then shut down."""
        self.start()
        while self.queue and self.ticks < self.max_ticks:
            self.process()
        return self.shutdown()

    def diagnostic_records(self) -> List[Dict[str, Any]]:
        """Return diagnostics as JSON-friendly mappings."""
        return [diagnostic.to_dict() for diagnostic in self.diagnostics]


def start(service: WorkerService) -> Dict[str, Any]:
    """Capability wrapper: start a WorkerService and return health."""
    if not isinstance(service, WorkerService):
        raise TypeError("service must be a WorkerService")
    return service.start()


def process(service: WorkerService) -> List[Dict[str, Any]]:
    """Capability wrapper: run one bounded processing tick."""
    if not isinstance(service, WorkerService):
        raise TypeError("service must be a WorkerService")
    return service.process()


def health(service: WorkerService) -> Dict[str, Any]:
    """Capability wrapper: return a health and readiness snapshot."""
    if not isinstance(service, WorkerService):
        raise TypeError("service must be a WorkerService")
    return service.health()


def shutdown(service: WorkerService) -> Dict[str, Any]:
    """Capability wrapper: drain and stop a WorkerService."""
    if not isinstance(service, WorkerService):
        raise TypeError("service must be a WorkerService")
    return service.shutdown()


def handle_job(job: Dict[str, Any]) -> Dict[str, Any]:
    """Default deterministic handler used by tests and examples."""
    if not isinstance(job, dict):
        raise TypeError("job must be a mapping")
    if job.get("kind") == "poison":
        raise ValueError("poison job")
    return {"echo": job.get("payload"), "kind": job.get("kind")}
```

## Tests

### Input

```yaml
queue:
  - {kind: index, payload: 1}
  - {kind: index, payload: 2}
handler: handle_job
```

### Expected

```yaml
state: stopped
processed: 2
failed: 0
```

```python
class FixedClock:
    def __init__(self, start: float = 100.0) -> None:
        self.now = start
        self.reads = 0

    def __call__(self) -> float:
        self.reads += 1
        return self.now


def make_service(count=4, **kwargs):
    queue = [{"kind": "index", "payload": index} for index in range(count)]
    return WorkerService(queue, handle_job, **kwargs)


def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_starts_unhealthy_until_running():
    service = make_service(1)
    assert service.health()["state"] == "created"
    assert service.health()["healthy"] is False
    assert service.health()["ready"] is False
    service.start()
    assert service.health()["state"] == "running"
    assert service.health()["healthy"] is True
    assert service.health()["ready"] is True


def test_refuses_to_process_before_start():
    service = make_service(1)
    expect_error(RuntimeError, service.process)


def test_tick_processes_one_batch():
    service = make_service(4, batch_size=2, workers=2)
    service.start()
    results = service.process()
    assert len(results) == 2
    assert service.health()["remaining"] == 2
    assert all(result["ok"] for result in results)


def test_deferred_items_keep_original_order():
    service = make_service(5, batch_size=4, workers=1)
    service.start()
    first = service.process()
    assert [record["item"]["payload"] for record in first] == [0]
    assert service.health()["remaining"] == 4
    second = service.process()
    assert [record["item"]["payload"] for record in second] == [1]
    assert [item["payload"] for item in service.queue] == [2, 3, 4]


def test_handler_failure_is_recorded_not_raised():
    queue = [{"kind": "index", "payload": 1}, {"kind": "poison"}]
    service = WorkerService(queue, handle_job, batch_size=2, workers=2)
    service.start()
    results = service.process()
    assert [result["ok"] for result in results] == [True, False]
    assert results[1]["error"] == "ValueError"
    assert service.health()["healthy"] is False
    assert service.health()["ready"] is False
    assert service.health()["alive"] is True
    assert service.diagnostic_records()[0]["code"] == "worker.handler_failed"
    assert service.diagnostic_records()[0]["details"]["error"] == "ValueError"


def test_run_drains_everything():
    service = make_service(7, batch_size=2, workers=2)
    outcome = service.run()
    assert outcome["state"] == "stopped"
    assert outcome["processed"] == 7
    assert outcome["remaining"] == 0


def test_shutdown_is_idempotent():
    service = make_service(3, batch_size=2, workers=2)
    service.start()
    service.process()
    first = service.shutdown()
    second = service.shutdown()
    assert first["state"] == second["state"] == "stopped"
    assert len(first["results"]) == len(second["results"])
    assert first == second


def test_tick_budget_stops_the_loop():
    service = make_service(20, batch_size=1, workers=1, max_ticks=3)
    outcome = service.run()
    assert outcome["remaining"] == 17
    assert service.health()["ticks"] == 3
    assert service.health()["ready"] is False


def test_process_rejects_exhausted_budget():
    service = make_service(5, batch_size=1, workers=1, max_ticks=1)
    service.start()
    service.process()
    expect_error(RuntimeError, service.process)
    assert service.health()["tick_budget_remaining"] == 0


def test_stopped_service_cannot_restart():
    service = make_service(1)
    service.start()
    service.shutdown()
    expect_error(RuntimeError, service.start)
    assert service.health()["alive"] is False


def test_invalid_configuration_is_rejected():
    expect_error(TypeError, lambda: WorkerService([], "not callable"))
    expect_error(ValueError, lambda: WorkerService([], handle_job, workers=0))
    expect_error(ValueError, lambda: WorkerService([], handle_job, batch_size=0))
    expect_error(ValueError, lambda: WorkerService([], handle_job, max_ticks=0))
    expect_error(TypeError, lambda: WorkerService([], handle_job, workers=True))
    expect_error(TypeError, lambda: WorkerService([], handle_job, batch_size=1.5))
    expect_error(TypeError, lambda: WorkerService("abc", handle_job))
    expect_error(TypeError, lambda: WorkerService([], handle_job, clock="clock"))


def test_capability_functions_and_clock_stamps():
    clock = FixedClock(50.0)
    service = WorkerService(
        [{"kind": "index", "payload": "a"}], handle_job, clock=clock
    )
    assert start(service)["state"] == "running"
    assert service.health()["started_at"] == 50.0
    assert len(process(service)) == 1
    assert service.health()["healthy"] is True
    assert service.health()["started_at"] == 50.0
    clock.now = 75.0
    outcome = shutdown(service)
    assert outcome["processed"] == 1
    assert service.health()["stopped_at"] == 75.0
    assert health(service)["state"] == "stopped"
    assert clock.reads == 2
    expect_error(TypeError, lambda: start(object()))
    expect_error(TypeError, lambda: process(object()))
    expect_error(TypeError, lambda: health(object()))
    expect_error(TypeError, lambda: shutdown(object()))


def test_invalid_clock_fails_before_state_change():
    clock = FixedClock(float("nan"))
    service = WorkerService([{"kind": "index", "payload": 1}], handle_job, clock=clock)
    expect_error(ValueError, service.start)
    assert service.state == "created"
    assert service.health()["started_at"] is None


def test_handler_non_mapping_and_empty_queue():
    service = WorkerService([], handle_job)
    outcome = service.run()
    assert outcome["state"] == "stopped"
    assert outcome["results"] == []
    assert service.health()["remaining"] == 0
    bad = WorkerService(["not-a-mapping"], handle_job)
    bad.start()
    results = bad.process()
    assert results[0]["ok"] is False
    assert results[0]["error"] == "TypeError"


def test_start_while_running_resets_the_run():
    service = make_service(3, batch_size=1, workers=1)
    service.start()
    service.process()
    assert service.processed == 1
    service.start()
    snapshot = service.health()
    assert snapshot["processed"] == 0
    assert snapshot["ticks"] == 0
    assert snapshot["diagnostics"] == 0
```

## Examples

### Drain a mixed queue and inspect health

```python
class ExampleClock:
    def __init__(self, now: float = 1000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


example_clock = ExampleClock(1000.0)
jobs = [
    {"kind": "index", "payload": "a"},
    {"kind": "poison", "payload": "bad"},
    {"kind": "index", "payload": "b"},
]
service = WorkerService(jobs, handle_job, workers=1, batch_size=2, clock=example_clock)
print("before start:", service.health())
service.start()
while service.queue and service.ticks < service.max_ticks:
    tick = service.process()
    print("tick", service.ticks, [(r["ok"], r.get("value")) for r in tick])
print("mid-run health:", service.health())
final = service.shutdown()
print("final:", final["state"], final["processed"], "processed,", final["failed"], "failed")
print("diagnostics:", service.diagnostic_records())
```

### Graceful shutdown leaves unpulled work queued

```python
backlog = [{"kind": "index", "payload": index} for index in range(6)]
service = WorkerService(backlog, handle_job, workers=2, batch_size=2)
service.start()
service.process()
print("after one tick:", service.health()["processed"], "processed,", service.health()["remaining"], "remaining")
summary = service.shutdown()
print("stopped with remaining:", summary["remaining"], "processed:", summary["processed"])
print("second shutdown equal:", service.shutdown() == summary)
```

### Configuration validation fails fast

```python
attempts = (
    ("non-callable handler", lambda: WorkerService([], "handler")),
    ("zero workers", lambda: WorkerService([], handle_job, workers=0)),
    ("boolean batch size", lambda: WorkerService([], handle_job, batch_size=True)),
    ("string queue", lambda: WorkerService("items", handle_job)),
)
for label, attempt in attempts:
    try:
        attempt()
    except (TypeError, ValueError) as exc:
        print(f"{label} rejected: {type(exc).__name__}")
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-service`, four declared capabilities |
| Lifecycle state machine | Conformant | `created`, `running`, `draining`, `stopped` transitions tested |
| Bounded concurrency | Conformant | `workers` per tick, `batch_size` per batch, ordering tested |
| Failure isolation | Conformant | Poison item produces failed result and diagnostic, loop continues |
| Health and readiness | Conformant | Healthy and ready flags, liveness and budget fields tested |
| Idempotent shutdown | Conformant | Repeated shutdown returns identical summaries |
| Tick budget | Conformant | `max_ticks` boundary and exhausted-budget guard tested |
| Injected clock | Conformant | Fixed clock stamps start and stop; non-finite rejected before mutation |
| Capability surface | Conformant | `start`, `process`, `health`, `shutdown` methods and wrappers |
| No external side effects | Conformant | Standard library only, deterministic in-memory queue |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Handler raises any exception | Result `ok: false`, error class recorded, diagnostic appended | Fix item or handler; health stays degraded for the run |
| Handler returns a non-mapping for a mapping job | Default `handle_job` raises `TypeError`, isolated like any failure | Supply mapping jobs or a tolerant handler |
| `process()` before `start()` | Raises `RuntimeError` | Call `start()` first |
| `process()` after shutdown | Raises `RuntimeError` | Construct a new service instance |
| `max_ticks` exhausted | `process()` raises `RuntimeError` and readiness becomes false | Raise budget or create a new service |
| `start()` after shutdown | Raises `RuntimeError` | New instance required; terminal state is intentional |
| Invalid worker count, batch size or tick budget | Constructor raises `TypeError` or `ValueError` | Provide positive integers |
| Non-callable handler | Constructor raises `TypeError` | Pass a callable accepting one item |
| Clock non-callable or non-finite | Raises before start or stop state changes | Inject a finite deterministic clock |
| Queue not iterable | Constructor raises `TypeError` | Pass a list, tuple or generator of items |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `WorkerService` | `WorkerService(queue, handler, workers=4, batch_size=8, max_ticks=1000, clock=None)` | Service instance |
| `start` | `start(service)` or `service.start()` | Health snapshot |
| `process` | `process(service)` or `service.process()` | Tick result records |
| `health` | `health(service)` or `service.health()` | Health and readiness snapshot |
| `shutdown` | `shutdown(service)` or `service.shutdown()` | Final summary with results |
| `run` | `service.run()` | Start, process to completion, shut down |
| `diagnostic_records` | `service.diagnostic_records()` | JSON-friendly failure diagnostics |
| `handle_job` | `handle_job(job)` | Deterministic echo or `ValueError` for poison |

## Related Modules

- [Webhook Delivery Service](./webhook-service.mam) — queue-driven delivery with retries and drain
- [Metrics Aggregation Service](./metrics-service.mam) — periodic rollups and flush lifecycle
- [Cron Scheduler Service](./scheduler-service.mam) — clock-driven job scheduling
- [Session Lease Service](./session-service.mam) — lease expiry and renewal lifecycle
- [Service System](../system.mam) — composition root for this example folder
- [Sandboxed Step Runner](../../runtime/modules/runtime.mam) — budgeted execution model

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Service templates](../../../templates/service/)
- [Service example README](../README.md)
- [Session Memory](../../memory/modules/memory.mam)
