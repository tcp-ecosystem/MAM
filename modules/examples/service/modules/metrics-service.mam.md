---
# MAM Metadata
id: example-metrics-service
name: Metrics Aggregation Service
version: 2.0.0
type: service

author: MAM Team

description: >
  A deterministic metrics aggregation service with a bounded in-memory buffer,
  validated counter and gauge ingestion, pure rollups by series, injected clock
  and sink stubs, structured diagnostics and flush lifecycle without network,
  filesystem or wall-clock side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - service
  - metrics
  - aggregation

dependencies: []

capabilities:
  - ingest_metric
  - rollup_metrics
  - metrics_health
  - flush_metrics

permissions:
  filesystem:
    - read
---

# Metrics Aggregation Service

## Purpose

A metrics service sits between producers and a time-series backend. It accepts
validated samples, keeps a bounded buffer, answers aggregation queries over the
unflushed window, and flushes batches to an exporter when asked. This module
models that service deterministically: every sample carries an injected clock
timestamp, buffering is plain in-memory state, and the exporter is an injected
sink protocol with a scripted in-memory implementation.

The implementation distinguishes counters from gauges. Counters must be
monotonic for a given series so an accidental reset is rejected at ingestion
instead of corrupting downstream rollups. Rollups are pure summaries computed
from a snapshot of the buffer: count, sum, minimum, maximum, mean, latest value
and the first and last timestamps observed for the series.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| sink | object | Yes | `MetricSink` with `write(points)` returning accepted point count |
| clock | object | Yes | Callable returning finite epoch seconds |
| max_points | number | No | Buffer capacity, defaults to 10000 |
| name | string | Yes | Metric name matching `^[a-z][a-z0-9_.:-]{0,127}$` |
| value | number | Yes | Finite numeric sample value; counters must be non-negative |
| kind | string | No | `gauge` or `counter`, defaults to `gauge` |
| labels | object | No | Up to 16 string label pairs, keys sorted on storage |
| metric_name | string | No | Optional filter passed to `rollup_metrics` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| point | object | `MetricPoint` with name, kind, value, timestamp and sorted labels |
| rollups | array | One `Rollup` per metric name, kind and label set |
| count | number | Samples in a rollup series |
| total | number | Sum of sample values in a series |
| mean | number | Arithmetic mean of sample values |
| flushed | number | Points accepted by the sink during a flush |
| success | boolean | True when the sink accepted the whole batch |
| buffered | number | Points currently waiting to be flushed |
| healthy | boolean | True when running with no consecutive flush failures |
| ready | boolean | True when running and the buffer has capacity |

## Capabilities

### ingest_metric

Validate name, kind, finite value and labels, enforce non-negative monotonic
counters for each series, read the clock once and append a frozen `MetricPoint`
to the buffer. Ingestion requires the `running` state and free capacity;
overflow raises `RuntimeError` without altering buffered points or counters.

### rollup_metrics

Compute a deterministic `RollupReport` over the current buffer, optionally
filtered to one metric name. Samples are grouped by metric name, kind and
sorted labels. Each series reports count, sum, minimum, maximum, mean, latest
value, first timestamp and last timestamp. The buffer and clock-backed state are
never mutated by a rollup; the report timestamp comes from one clock read.

### metrics_health

Return a point-in-time mapping with lifecycle state, liveness, readiness,
buffered point count, capacity, total ingested and flushed counts, series
count, flush count, consecutive flush failures and diagnostic count. Health is
degraded by consecutive sink failures until a successful flush clears them.

### flush_metrics

Hand every buffered point to the sink as one ordered batch and return a
`FlushReport`. A successful flush clears the buffer, increments lifetime
counters and resets consecutive failures. If the sink raises or reports an
invalid accepted count, the buffer is left intact, a structured failure
diagnostic is appended and `success` is false so no telemetry is lost.

## Rules

- Metric names are 1 to 128 characters, start with a lowercase letter and use
  only lowercase letters, digits, underscore, dot, colon and hyphen.
- Kinds are limited to `gauge` and `counter`; any other value raises `ValueError`.
- Values must be finite numbers; booleans are rejected with `TypeError`.
- Counter values must be non-negative and never decrease for the same name and
  label set; gauges may be negative and may move in either direction.
- Labels are string mappings of at most 16 entries; keys match
  `^[a-z][a-z0-9_.-]{0,63}$`, values are at most 256 characters without control
  characters, and stored labels are sorted by key.
- Buffer capacity is enforced on ingest; exceeding `max_points` raises
  `RuntimeError` and leaves existing data untouched.
- Ingest and flush require the `running` state; ingest after stop is rejected.
- Rollups and health snapshots never mutate the buffer or sample values.
- A failed flush never discards points; the next successful flush sends the
  complete buffer in original ingestion order.
- Flush reports the exact sink accepted count; a partial or invalid count is a
  failure and the buffer is retained.
- Standard library only; no network, filesystem, wall-clock, threads or timers.

## Lifecycle

| State | Meaning | Ingest | Rollup | Flush | Shutdown |
|-------|---------|--------|--------|-------|----------|
| `created` | Constructed, empty buffer | Rejected | Allowed | Rejected | Moves to stopped |
| `running` | Accepting samples | Allowed | Allowed | Allowed | Flushes then stops |
| `draining` | Transient shutdown state | Rejected | Allowed | Internal flush only | Moves to stopped |
| `stopped` | Terminal state | Rejected | Allowed | Rejected | No-op summary |

`start()` transitions `created` to `running`; calling it while running is a
no-op, and calling it after stop raises `RuntimeError`. `shutdown()` attempts
one final flush if points are buffered, records the outcome, and moves to
`stopped`; repeated shutdown calls return a summary without re-flushing.

## Health and Readiness

`metrics_health()` reports `ready` while running below buffer capacity and
`healthy` while running with zero consecutive flush failures. A sink outage
makes the service unhealthy but never destroys buffered points; once the sink
recovers, a successful flush resets the failure streak and health returns to
true. `series_count` is the number of distinct name, kind and label groups
currently buffered, which also indicates cardinality pressure.

## Shutdown and Drain

`shutdown()` transitions to `draining`, tries to flush any buffered points
through the sink once, then transitions to `stopped`. If the flush fails the
points remain in memory and are visible in the returned summary as
`buffered`, allowing an operator to export them before discarding the process.
The summary is cached so repeated calls are idempotent and never call the sink
again.

## Workflow

```mermaid
flowchart TD
    A[created] -->|start| B[running]
    B -->|ingest_metric valid| C[append point to buffer]
    C --> D{capacity reached}
    D -->|yes| E[ready false and overflow raises]
    D -->|no| B
    B -->|rollup_metrics| F[group by name kind labels]
    F --> G[compute count sum min max mean latest]
    B -->|flush_metrics| H[sink.write buffered batch]
    H -->|accepted all| I[clear buffer reset failures]
    H -->|raises or bad count| J[keep buffer append diagnostic]
    B -->|shutdown| K[draining and final flush]
    K --> L[stopped with cached summary]
```

## Python

```python
"""Deterministic metrics aggregation service with rollups and flush."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Mapping, Optional, Sequence, Tuple

__all__ = [
    "CREATED",
    "RUNNING",
    "DRAINING",
    "STOPPED",
    "GAUGE",
    "COUNTER",
    "Diagnostic",
    "MetricPoint",
    "Rollup",
    "RollupReport",
    "FlushReport",
    "MetricSink",
    "InMemoryMetricSink",
    "MetricsAggregationService",
    "ingest_metric",
    "rollup_metrics",
    "metrics_health",
    "flush_metrics",
]

CREATED = "created"
RUNNING = "running"
DRAINING = "draining"
STOPPED = "stopped"

GAUGE = "gauge"
COUNTER = "counter"
KINDS = (GAUGE, COUNTER)

METRIC_NAME_RE = re.compile(r"^[a-z][a-z0-9_.:-]{0,127}$")
LABEL_KEY_RE = re.compile(r"^[a-z][a-z0-9_.-]{0,63}$")
MAX_LABELS = 16
MAX_LABEL_VALUE = 256


def _require_int(value: Any, label: str, minimum: int = 1) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if value < minimum:
        raise ValueError(f"{label} must be at least {minimum}")
    return value


def _require_finite(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{label} must be finite")
    return number


def _read_clock(clock: Any) -> float:
    if not callable(clock):
        raise TypeError("clock must be callable")
    raw = clock()
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        raise TypeError("clock must return a number")
    value = float(raw)
    if not math.isfinite(value):
        raise ValueError("clock must return a finite number")
    return value


def _validate_name(name: Any) -> str:
    if not isinstance(name, str):
        raise TypeError("metric name must be a string")
    if not METRIC_NAME_RE.match(name):
        raise ValueError("metric name must be a lowercase identifier")
    return name


def _validate_labels(labels: Any) -> Tuple[Tuple[str, str], ...]:
    if labels is None:
        return ()
    if not isinstance(labels, Mapping):
        raise TypeError("labels must be a mapping")
    if len(labels) > MAX_LABELS:
        raise ValueError("too many labels")
    normalized: Dict[str, str] = {}
    for key, value in labels.items():
        if not isinstance(key, str) or not isinstance(value, str):
            raise TypeError("label keys and values must be strings")
        if not LABEL_KEY_RE.match(key):
            raise ValueError(f"invalid label key: {key!r}")
        if len(value) > MAX_LABEL_VALUE or any(ord(ch) < 32 for ch in value):
            raise ValueError(f"invalid label value for {key!r}")
        normalized[key] = value
    return tuple(sorted(normalized.items()))


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic recorded for flush failures."""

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


@dataclass(frozen=True)
class MetricPoint:
    """One immutable validated metric sample."""

    name: str
    kind: str
    value: float
    timestamp: float
    labels: Tuple[Tuple[str, str], ...] = ()

    def __post_init__(self) -> None:
        _validate_name(self.name)
        if self.kind not in KINDS:
            raise ValueError("kind must be gauge or counter")
        value = _require_finite(self.value, "value")
        if self.kind == COUNTER and value < 0:
            raise ValueError("counter value must be non-negative")
        _require_finite(self.timestamp, "timestamp")
        normalized = _validate_labels(dict(self.labels))
        object.__setattr__(self, "value", value)
        object.__setattr__(self, "labels", normalized)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly point mapping."""
        return {
            "name": self.name,
            "kind": self.kind,
            "value": self.value,
            "timestamp": self.timestamp,
            "labels": dict(self.labels),
        }


@dataclass(frozen=True)
class Rollup:
    """Aggregate statistics for one metric series."""

    name: str
    kind: str
    labels: Tuple[Tuple[str, str], ...]
    count: int
    total: float
    minimum: float
    maximum: float
    mean: float
    latest: float
    first_at: float
    last_at: float

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly rollup mapping."""
        return {
            "name": self.name,
            "kind": self.kind,
            "labels": dict(self.labels),
            "count": self.count,
            "total": self.total,
            "minimum": self.minimum,
            "maximum": self.maximum,
            "mean": self.mean,
            "latest": self.latest,
            "first_at": self.first_at,
            "last_at": self.last_at,
        }


@dataclass(frozen=True)
class RollupReport:
    """Pure aggregation result over the buffered window."""

    rollups: Tuple[Rollup, ...]
    points: int
    series: int
    generated_at: float

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly rollup report."""
        return {
            "rollups": [item.to_dict() for item in self.rollups],
            "points": self.points,
            "series": self.series,
            "generated_at": self.generated_at,
        }


@dataclass(frozen=True)
class FlushReport:
    """Outcome of one flush or shutdown attempt."""

    success: bool
    flushed: int
    attempted: int
    remaining: int
    state: str
    diagnostics: Tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly flush report."""
        return {
            "success": self.success,
            "flushed": self.flushed,
            "attempted": self.attempted,
            "remaining": self.remaining,
            "state": self.state,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


class MetricSink:
    """Protocol for a metrics exporter sink."""

    def write(self, points: Sequence[MetricPoint]) -> int:
        """Accept a batch and return the number of points written."""
        raise NotImplementedError


class InMemoryMetricSink(MetricSink):
    """Deterministic in-memory sink with optional scripted failures."""

    def __init__(self) -> None:
        self.batches: list[list[Dict[str, Any]]] = []
        self.total_written = 0
        self._failures: list[str] = []

    def fail_next(self, count: int = 1, message: str = "sink unavailable") -> None:
        """Schedule the next count writes to raise the supplied message."""
        number = _require_int(count, "count", 1)
        if not isinstance(message, str) or not message:
            raise ValueError("message must be a non-empty string")
        self._failures.extend([message] * number)

    def write(self, points: Sequence[MetricPoint]) -> int:
        """Record a validated batch or raise a scripted failure."""
        if isinstance(points, (str, bytes)) or not isinstance(points, Sequence):
            raise TypeError("points must be a sequence of MetricPoint")
        for point in points:
            if not isinstance(point, MetricPoint):
                raise TypeError("points must contain MetricPoint instances")
        if self._failures:
            raise RuntimeError(self._failures.pop(0))
        batch = [point.to_dict() for point in points]
        self.batches.append(batch)
        self.total_written += len(batch)
        return len(batch)


class MetricsAggregationService:
    """Bound-buffer metrics service with pure rollups and a flush sink."""

    name = "metrics-aggregation"

    def __init__(
        self,
        sink: MetricSink,
        clock: Callable[[], float],
        max_points: int = 10000,
    ) -> None:
        if not isinstance(sink, MetricSink):
            raise TypeError("sink must be a MetricSink")
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.sink = sink
        self.clock = clock
        self.max_points = _require_int(max_points, "max_points", 1)
        self.state = CREATED
        self._buffer: list[MetricPoint] = []
        self._last_counters: Dict[Tuple[str, Tuple[Tuple[str, str], ...]], float] = {}
        self._diagnostics: list[Diagnostic] = []
        self._last_shutdown: Optional[FlushReport] = None
        self.ingested_total = 0
        self.flushed_total = 0
        self.flush_count = 0
        self.flush_failures = 0
        self.consecutive_flush_failures = 0
        self.last_flush_at: Optional[float] = None

    def start(self) -> Dict[str, Any]:
        """Move from created to running; running start is a no-op."""
        if self.state == STOPPED:
            raise RuntimeError("service cannot be restarted once stopped")
        if self.state == CREATED:
            self.state = RUNNING
        return self.metrics_health()

    def _require_running(self, action: str) -> None:
        if self.state != RUNNING:
            raise RuntimeError(f"cannot {action} while {self.state}")

    def ingest_metric(
        self,
        name: str,
        value: float,
        kind: str = GAUGE,
        labels: Optional[Mapping[str, str]] = None,
    ) -> MetricPoint:
        """Validate and buffer one metric sample."""
        self._require_running("ingest metric")
        validated_name = _validate_name(name)
        if not isinstance(kind, str):
            raise TypeError("kind must be a string")
        if kind not in KINDS:
            raise ValueError("kind must be gauge or counter")
        number = _require_finite(value, "value")
        if kind == COUNTER and number < 0:
            raise ValueError("counter value must be non-negative")
        normalized_labels = _validate_labels(labels)
        series_key = (validated_name, normalized_labels)
        if kind == COUNTER:
            previous = self._last_counters.get(series_key)
            if previous is not None and number < previous:
                raise ValueError("counter value must not decrease")
        if len(self._buffer) >= self.max_points:
            raise RuntimeError("metric buffer is full")
        timestamp = _read_clock(self.clock)
        point = MetricPoint(
            name=validated_name,
            kind=kind,
            value=number,
            timestamp=timestamp,
            labels=normalized_labels,
        )
        self._buffer.append(point)
        self.ingested_total += 1
        if kind == COUNTER:
            self._last_counters[series_key] = number
        return point

    def rollup_metrics(self, metric_name: Optional[str] = None) -> RollupReport:
        """Compute pure rollups over the current buffer."""
        filter_name: Optional[str] = None
        if metric_name is not None:
            filter_name = _validate_name(metric_name)
        generated_at = _read_clock(self.clock)
        groups: Dict[Tuple[str, str, Tuple[Tuple[str, str], ...]], list[MetricPoint]] = {}
        points = 0
        for point in self._buffer:
            if filter_name is not None and point.name != filter_name:
                continue
            key = (point.name, point.kind, point.labels)
            groups.setdefault(key, []).append(point)
            points += 1
        rollups: list[Rollup] = []
        for key in sorted(groups):
            samples = groups[key]
            values = [sample.value for sample in samples]
            total = float(sum(values))
            timestamps = [sample.timestamp for sample in samples]
            rollups.append(
                Rollup(
                    name=key[0],
                    kind=key[1],
                    labels=key[2],
                    count=len(samples),
                    total=total,
                    minimum=min(values),
                    maximum=max(values),
                    mean=total / len(samples),
                    latest=values[-1],
                    first_at=min(timestamps),
                    last_at=max(timestamps),
                )
            )
        return RollupReport(
            rollups=tuple(rollups),
            points=points,
            series=len(rollups),
            generated_at=generated_at,
        )

    def metrics_health(self) -> Dict[str, Any]:
        """Return a health, readiness and buffer snapshot."""
        series_keys = {(p.name, p.kind, p.labels) for p in self._buffer}
        return {
            "service": self.name,
            "state": self.state,
            "healthy": self.state == RUNNING and self.consecutive_flush_failures == 0,
            "ready": self.state == RUNNING and len(self._buffer) < self.max_points,
            "alive": self.state != STOPPED,
            "buffered": len(self._buffer),
            "capacity": self.max_points,
            "series_count": len(series_keys),
            "ingested_total": self.ingested_total,
            "flushed_total": self.flushed_total,
            "flush_count": self.flush_count,
            "flush_failures": self.flush_failures,
            "consecutive_flush_failures": self.consecutive_flush_failures,
            "last_flush_at": self.last_flush_at,
            "diagnostics": len(self._diagnostics),
        }

    def _flush(self) -> FlushReport:
        now = _read_clock(self.clock)
        if not self._buffer:
            self.consecutive_flush_failures = 0
            return FlushReport(True, 0, 0, 0, self.state, ())
        batch = tuple(self._buffer)
        diagnostic: Optional[Diagnostic] = None
        accepted = 0
        try:
            raw = self.sink.write(batch)
            if isinstance(raw, bool) or not isinstance(raw, int):
                raise TypeError("sink returned a non-integer count")
            if raw != len(batch):
                raise ValueError("sink accepted only part of the batch")
            accepted = raw
        except Exception as exc:
            diagnosis = Diagnostic(
                code="metrics.flush_failed",
                severity="error",
                message=f"sink flush failed: {type(exc).__name__}",
                details=(
                    ("attempted", len(batch)),
                    ("error", type(exc).__name__),
                    ("timestamp", now),
                ),
            )
            self._diagnostics.append(diagnosis)
            self.flush_failures += 1
            self.consecutive_flush_failures += 1
            return FlushReport(
                False, 0, len(batch), len(self._buffer), self.state, (diagnosis,)
            )
        self._buffer.clear()
        self.flushed_total += accepted
        self.flush_count += 1
        self.consecutive_flush_failures = 0
        self.last_flush_at = now
        return FlushReport(True, accepted, len(batch), len(self._buffer), self.state, ())

    def flush_metrics(self) -> FlushReport:
        """Flush the buffered batch to the sink."""
        self._require_running("flush metrics")
        return self._flush()

    def shutdown(self) -> FlushReport:
        """Flush buffered points once, then enter the stopped state."""
        if self.state == STOPPED and self._last_shutdown is not None:
            return self._last_shutdown
        if self.state == CREATED:
            self.state = STOPPED
            self._last_shutdown = FlushReport(True, 0, 0, 0, self.state, ())
            return self._last_shutdown
        self.state = DRAINING
        report = self._flush()
        self.state = STOPPED
        final = FlushReport(
            success=report.success,
            flushed=report.flushed,
            attempted=report.attempted,
            remaining=report.remaining,
            state=self.state,
            diagnostics=report.diagnostics,
        )
        self._last_shutdown = final
        return final

    def buffered_points(self) -> Tuple[MetricPoint, ...]:
        """Return an immutable snapshot of buffered points."""
        return tuple(self._buffer)

    def diagnostic_records(self) -> list[Dict[str, Any]]:
        """Return JSON-friendly copies of all flush failure diagnostics."""
        return [item.to_dict() for item in self._diagnostics]


def _require_service(service: Any) -> MetricsAggregationService:
    if not isinstance(service, MetricsAggregationService):
        raise TypeError("service must be a MetricsAggregationService")
    return service


def ingest_metric(
    service: MetricsAggregationService,
    name: str,
    value: float,
    kind: str = GAUGE,
    labels: Optional[Mapping[str, str]] = None,
) -> MetricPoint:
    """Capability wrapper: ingest one metric sample."""
    return _require_service(service).ingest_metric(name, value, kind, labels)


def rollup_metrics(
    service: MetricsAggregationService, metric_name: Optional[str] = None
) -> RollupReport:
    """Capability wrapper: compute rollups over buffered metrics."""
    return _require_service(service).rollup_metrics(metric_name)


def metrics_health(service: MetricsAggregationService) -> Dict[str, Any]:
    """Capability wrapper: return metrics service health."""
    return _require_service(service).metrics_health()


def flush_metrics(service: MetricsAggregationService) -> FlushReport:
    """Capability wrapper: flush buffered metrics to the sink."""
    return _require_service(service).flush_metrics()
```

## Tests

### Input

```yaml
max_points: 100
samples:
  - {name: http_requests_total, kind: counter, value: 10, labels: {route: /orders}}
  - {name: http_requests_total, kind: counter, value: 15, labels: {route: /orders}}
  - {name: queue_depth, kind: gauge, value: 4, labels: {route: /orders}}
```

### Expected

```yaml
series: 2
points: 3
http_requests_total:
  count: 2
  total: 25
  mean: 12.5
  latest: 15
queue_depth:
  count: 1
  minimum: 4
  maximum: 4
flushed: 3
```

```python
class FixedClock:
    def __init__(self, start: float = 100.0) -> None:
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


def make_service(max_points=100):
    clock = FixedClock()
    sink = InMemoryMetricSink()
    service = MetricsAggregationService(sink, clock, max_points=max_points)
    return service, sink, clock


def test_ingest_requires_running_and_validates_inputs():
    service, sink, clock = make_service()
    expect_error(RuntimeError, lambda: ingest_metric(service, "queue_depth", 1))
    service.start()
    point = ingest_metric(service, "queue_depth", 4, labels={"b": "2", "a": "1"})
    assert point.value == 4.0 and point.timestamp == 100.0
    assert point.labels == (("a", "1"), ("b", "2"))
    assert clock.reads == 1
    expect_error(TypeError, lambda: ingest_metric(service, 123, 1))
    expect_error(ValueError, lambda: ingest_metric(service, "BadName", 1))
    expect_error(ValueError, lambda: ingest_metric(service, "ok", 1, "histogram"))
    expect_error(TypeError, lambda: ingest_metric(service, "ok", True))
    expect_error(ValueError, lambda: ingest_metric(service, "ok", float("nan")))
    expect_error(ValueError, lambda: ingest_metric(service, "ok", 1, labels={"Bad": "v"}))
    expect_error(TypeError, lambda: ingest_metric(service, "ok", 1, labels={"a": 1}))
    expect_error(ValueError, lambda: ingest_metric(service, "ok", 1, labels={"a": "x" * 257}))
    expect_error(
        ValueError,
        lambda: ingest_metric(service, "ok", 1, labels={f"k{i}": "v" for i in range(17)}),
    )
    assert service.metrics_health()["buffered"] == 1
    expect_error(ValueError, lambda: ingest_metric(service, "c_total", -1, "counter"))


def test_counter_monotonicity_and_gauge_freedom():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "req_total", 10, "counter", {"route": "/a"})
    ingest_metric(service, "req_total", 10, "counter", {"route": "/a"})
    ingest_metric(service, "req_total", 15, "counter", {"route": "/a"})
    expect_error(
        ValueError,
        lambda: ingest_metric(service, "req_total", 14, "counter", {"route": "/a"}),
    )
    ingest_metric(service, "req_total", 1, "counter", {"route": "/b"})
    ingest_metric(service, "temp", -5, "gauge")
    ingest_metric(service, "temp", 3, "gauge")
    assert service.metrics_health()["buffered"] == 6


def test_rollup_groups_series_and_is_pure():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "http_requests_total", 10, "counter", {"route": "/orders"})
    clock.now = 110.0
    ingest_metric(service, "http_requests_total", 15, "counter", {"route": "/orders"})
    clock.now = 115.0
    ingest_metric(service, "queue_depth", 4, "gauge", {"route": "/orders"})
    before = service.buffered_points()
    report = rollup_metrics(service)
    assert report.points == 3 and report.series == 2
    assert report.generated_at == 115.0
    assert clock.reads == 4
    first = report.rollups[0]
    assert first.name == "http_requests_total"
    assert first.count == 2 and first.total == 25.0 and first.mean == 12.5
    assert first.minimum == 10.0 and first.maximum == 15.0 and first.latest == 15.0
    assert first.first_at == 100.0 and first.last_at == 110.0
    second = report.rollups[1]
    assert second.name == "queue_depth" and second.count == 1
    filtered = rollup_metrics(service, "queue_depth")
    assert filtered.series == 1 and filtered.rollups[0].name == "queue_depth"
    assert rollup_metrics(service, "missing_metric").rollups == ()
    assert service.buffered_points() == before
    assert sink.batches == []


def test_flush_success_clears_buffer_and_tracks_clock():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "a", 1)
    ingest_metric(service, "a", 2)
    clock.now = 200.0
    report = flush_metrics(service)
    assert report.success and report.flushed == 2 and report.attempted == 2
    assert report.remaining == 0 and report.diagnostics == ()
    assert service.metrics_health()["buffered"] == 0
    assert service.metrics_health()["flushed_total"] == 2
    assert service.metrics_health()["last_flush_at"] == 200.0
    assert sink.total_written == 2 and len(sink.batches) == 1
    assert [point["name"] for point in sink.batches[0]] == ["a", "a"]
    empty = flush_metrics(service)
    assert empty.success and empty.flushed == 0
    assert len(sink.batches) == 1


def test_flush_failure_retains_buffer_and_degrades_health():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "a", 1)
    ingest_metric(service, "b", 2)
    sink.fail_next(1, "backend down")
    failed = flush_metrics(service)
    assert failed.success is False and failed.flushed == 0
    assert failed.attempted == 2 and failed.remaining == 2
    assert failed.diagnostics[0].code == "metrics.flush_failed"
    health = service.metrics_health()
    assert health["healthy"] is False and health["buffered"] == 2
    assert health["flush_failures"] == 1
    assert health["consecutive_flush_failures"] == 1
    assert service.diagnostic_records()[0]["details"]["error"] == "RuntimeError"
    clock.now = 300.0
    recovered = flush_metrics(service)
    assert recovered.success and recovered.flushed == 2
    health = service.metrics_health()
    assert health["healthy"] is True and health["buffered"] == 0
    assert health["consecutive_flush_failures"] == 0
    assert sink.total_written == 2


def test_partial_or_invalid_sink_count_is_a_failure():
    class BadSink(MetricSink):
        def __init__(self, result):
            self.result = result
            self.calls = 0

        def write(self, points):
            self.calls += 1
            if isinstance(self.result, Exception):
                raise self.result
            return self.result

    for result, error_name in ((1, "ValueError"), ("2", "TypeError"), (True, "TypeError")):
        sink = BadSink(result)
        clock = FixedClock()
        service = MetricsAggregationService(sink, clock)
        service.start()
        service.ingest_metric("a", 1)
        service.ingest_metric("b", 2)
        report = service.flush_metrics()
        assert report.success is False and report.remaining == 2
        assert report.diagnostics[0].details[1] == ("error", error_name)
        assert sink.calls == 1


def test_capacity_and_readiness():
    service, sink, clock = make_service(max_points=2)
    service.start()
    ingest_metric(service, "a", 1)
    assert service.metrics_health()["ready"] is True
    ingest_metric(service, "b", 2)
    assert service.metrics_health()["ready"] is False
    expect_error(RuntimeError, lambda: ingest_metric(service, "c", 3))
    assert service.metrics_health()["buffered"] == 2
    flush_metrics(service)
    assert service.metrics_health()["ready"] is True
    ingest_metric(service, "c", 3)


def test_shutdown_flushes_and_is_idempotent():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "a", 1)
    clock.now = 400.0
    summary = service.shutdown()
    assert summary.success and summary.flushed == 1 and summary.state == "stopped"
    assert sink.total_written == 1
    again = service.shutdown()
    assert again is summary
    assert len(sink.batches) == 1
    expect_error(RuntimeError, service.start)
    expect_error(RuntimeError, lambda: flush_metrics(service))
    expect_error(RuntimeError, lambda: ingest_metric(service, "a", 2))
    assert service.metrics_health()["alive"] is False


def test_shutdown_flush_failure_keeps_points_visible():
    service, sink, clock = make_service()
    service.start()
    ingest_metric(service, "a", 1)
    sink.fail_next(1)
    summary = service.shutdown()
    assert summary.success is False and summary.remaining == 1
    assert service.metrics_health()["buffered"] == 1
    assert service.metrics_health()["alive"] is False
    assert service.shutdown() is summary
    empty_sink = InMemoryMetricSink()
    created = MetricsAggregationService(empty_sink, FixedClock())
    done = created.shutdown()
    assert done.success and done.attempted == 0 and empty_sink.batches == []


def test_constructor_validation_and_wrappers():
    clock = FixedClock()
    sink = InMemoryMetricSink()
    expect_error(TypeError, lambda: MetricsAggregationService(object(), clock))
    expect_error(TypeError, lambda: MetricsAggregationService(sink, "clock"))
    expect_error(ValueError, lambda: MetricsAggregationService(sink, clock, max_points=0))
    expect_error(TypeError, lambda: MetricsAggregationService(sink, clock, max_points=True))
    expect_error(TypeError, lambda: sink.write(["not-point"]))
    expect_error(TypeError, lambda: sink.write("abc"))
    expect_error(ValueError, lambda: sink.fail_next(0))
    expect_error(ValueError, lambda: sink.fail_next(1, ""))
    expect_error(TypeError, lambda: metrics_health(object()))
    expect_error(TypeError, lambda: ingest_metric(object(), "a", 1))
    expect_error(TypeError, lambda: rollup_metrics(object()))
    expect_error(TypeError, lambda: flush_metrics(object()))
    expect_error(ValueError, lambda: MetricPoint("a", "gauge", float("inf"), 1.0))
    expect_error(ValueError, lambda: MetricPoint("a", "counter", -1.0, 1.0))
    expect_error(ValueError, lambda: MetricPoint("a", "unknown", 1.0, 1.0))
    service, _, _ = make_service()
    service.start()
    clock_bad = FixedClock(float("nan"))
    bad = MetricsAggregationService(InMemoryMetricSink(), clock_bad)
    bad.start()
    expect_error(ValueError, lambda: bad.ingest_metric("a", 1))
    expect_error(ValueError, lambda: bad.rollup_metrics())
    assert bad.metrics_health()["buffered"] == 0
```

## Examples

### Ingest, roll up and flush a mixed batch

```python
class ExampleClock:
    def __init__(self, now: float = 1000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


example_clock = ExampleClock(1000.0)
sink = InMemoryMetricSink()
service = MetricsAggregationService(sink, example_clock)
service.start()
ingest_metric(service, "http_requests_total", 10, "counter", {"route": "/orders"})
example_clock.now = 1010.0
ingest_metric(service, "http_requests_total", 15, "counter", {"route": "/orders"})
ingest_metric(service, "queue_depth", 4, "gauge", {"route": "/orders"})
report = rollup_metrics(service)
for rollup in report.rollups:
    print(rollup.name, rollup.count, rollup.total, rollup.mean)
flushed = flush_metrics(service)
print("flushed:", flushed.flushed, "remaining:", flushed.remaining)
print("health:", metrics_health(service))
```

### Sink outage and recovery

```python
example_clock = ExampleClock(2000.0)
sink = InMemoryMetricSink()
sink.fail_next(1, "collector offline")
service = MetricsAggregationService(sink, example_clock, max_points=10)
service.start()
service.ingest_metric("active_sessions", 12, "gauge")
failed = flush_metrics(service)
print("failed:", failed.success, failed.diagnostics[0].to_dict())
print("degraded:", service.metrics_health()["healthy"], "buffered:", metrics_health(service)["buffered"])
recovered = flush_metrics(service)
print("recovered:", recovered.success, "health:", service.metrics_health()["healthy"])
```

### Shutdown with a failing sink keeps data visible

```python
sink = InMemoryMetricSink()
sink.fail_next(1)
service = MetricsAggregationService(sink, ExampleClock(3000.0))
service.start()
service.ingest_metric("queue_depth", 7, "gauge", {"queue": "default"})
summary = service.shutdown()
print("shutdown:", summary.to_dict())
print("remaining points:", [point.to_dict() for point in service.buffered_points()])
print("idempotent:", service.shutdown() == summary)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-metrics-service`, four declared capabilities |
| Lifecycle state machine | Conformant | `created`, `running`, `draining`, `stopped` enforced and tested |
| Validated ingestion | Conformant | Names, kinds, finite values, labels and counter monotonicity tested |
| Bounded buffer | Conformant | Capacity overflow raises, readiness flips, flush restores capacity |
| Pure deterministic rollups | Conformant | Series grouping, all statistics and filtering tested without mutation |
| Flush success and failure | Conformant | Success clears buffer; exceptions and bad counts retain points |
| Health degradation and recovery | Conformant | Consecutive failure counter and recovery tested |
| Idempotent shutdown | Conformant | Final flush, cached summary and terminal state tested |
| Injected clock and sink | Conformant | Exact timestamps and scripted sink audit verified |
| No external side effects | Conformant | Standard library only, in-memory sink and buffer |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid metric name, kind, value or labels | Raises `TypeError` or `ValueError` before buffering | Correct the sample |
| Counter decreases for an existing series | Raises `ValueError`; previous baseline intact | Emit monotonic counter values or use a gauge |
| Ingest before `start()` or after stop | Raises `RuntimeError` | Start a running service or create a new instance |
| Buffer full | Raises `RuntimeError`; stored points unchanged | Flush or raise capacity |
| Sink raises during flush | Buffer retained, diagnostic recorded, health degraded | Fix sink and flush again |
| Sink returns partial or non-integer count | Treated as failure; buffer retained | Fix sink contract |
| Sink fails during shutdown | Summary reports failure and remaining count; paused state is stopped | Inspect buffered points and export in a new process |
| Non-finite clock reading | Raises `ValueError` before buffer mutation on ingest or flush | Inject a finite clock |
| Rollup filter matches nothing | Empty rollups tuple with zero points | Use an ingested metric name |
| Start after shutdown | Raises `RuntimeError` | Create a new service instance |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `MetricPoint` | `MetricPoint(name, kind, value, timestamp, labels=())` | Frozen validated sample |
| `InMemoryMetricSink` | `InMemoryMetricSink()` | Scripted in-memory sink |
| `MetricsAggregationService` | `MetricsAggregationService(sink, clock, max_points=10000)` | Service instance |
| `ingest_metric` | `ingest_metric(service, name, value, kind="gauge", labels=None)` | `MetricPoint` |
| `rollup_metrics` | `rollup_metrics(service, metric_name=None)` | `RollupReport` |
| `metrics_health` | `metrics_health(service)` | Health mapping |
| `flush_metrics` | `flush_metrics(service)` | `FlushReport` |
| `shutdown` | `service.shutdown()` | Cached final `FlushReport` |
| `buffered_points` | `service.buffered_points()` | Immutable point snapshot |
| `diagnostic_records` | `service.diagnostic_records()` | JSON-friendly diagnostics |

## Related Modules

- [Worker Health Service](./service.mam) — base lifecycle and drain pattern
- [Webhook Delivery Service](./webhook-service.mam) — retried delivery with injected transport
- [Cron Scheduler Service](./scheduler-service.mam) — clock-driven scheduled work
- [Session Lease Service](./session-service.mam) — injected-clock lease expiry
- [Service System](../system.mam) — composition root for this example folder
- [Object Bucket Resource](../../resource/modules/bucket-resource.mam) — deterministic provider stub style

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Service templates](../../../templates/service/)
- [Service example README](../README.md)
- [Service Example System](../system.mam)
