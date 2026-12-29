---
# MAM Metadata
id: examples-service
name: Service System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five background services — worker health, cron scheduler, webhook
  delivery, metrics aggregation, and session leases — into one validated system
  with registry metadata, deterministic graph checks, inventory reporting, and
  an end-to-end lifecycle demo driven by an injected clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - service

dependencies:
  - name: example-service
    version: ">=2.0.0"
  - name: example-scheduler-service
    version: ">=2.0.0"
  - name: example-webhook-service
    version: ">=2.0.0"
  - name: example-metrics-service
    version: ">=2.0.0"
  - name: example-session-service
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

# Service System

## Purpose

The Service System is the composition root for the `service` example folder. It wires five
background services into one deterministic chain: worker health, cron scheduler, webhook delivery,
metrics aggregation, and session leases. The system validates service ids, unique capability
ownership, contracts, guarantees, requirements, and the acyclic graph before running `validate`,
`inventory`, or an offline `demo` that exercises every lifecycle handler through one injected clock
with in-memory queues, transports, sinks, and a structured trace.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `clock_start`, `worker_items`, `session_ttl` |
| clock_start | number | No | Finite epoch second for the injected clock; defaults to 1704067200 |
| worker_items | list | No | Non-empty integers processed by the worker tick; defaults to `[2, 3, 4]` |
| session_ttl | integer | No | Session lease TTL in seconds, 1 to 3600; defaults to 120 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, `error` on invalid composition or demo options |
| mode | string | Requested execution mode |
| modules | list | Declared service ids in registry order |
| order | list | Deterministic dependency-respecting service order |
| capabilities | list | Sorted union of service and system capabilities |
| edges | list | Directed composition edges between services |
| dependencies | object | Declared composition requirements per service |
| diagnostics | list | Structured validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Service metadata, guarantees, and capability ownership report |
| result | object | Demo lifecycle details, summary, clock state, diagnostics, and trace |
| trace | list | Ordered capability steps recorded in demo mode |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-service` | Worker Health Service | Bounded-tick worker queue with health and idempotent shutdown | `start`, `process`, `health`, `shutdown` |
| `example-scheduler-service` | Cron Scheduler Service | Validated UTC cron jobs with pause control and failure isolation | `register_job`, `tick_scheduler`, `scheduler_health`, `pause_scheduler` |
| `example-webhook-service` | Webhook Delivery Service | Idempotent enqueue, retry scheduling, health, and drain | `enqueue_delivery`, `process_deliveries`, `delivery_health`, `drain_deliveries` |
| `example-metrics-service` | Metrics Aggregation Service | Bounded ingest, pure rollups, health, and lossless flush | `ingest_metric`, `rollup_metrics`, `metrics_health`, `flush_metrics` |
| `example-session-service` | Session Lease Service | Deterministic lease ids, renewal, expiry sweeps, and health | `create_session`, `renew_session`, `expire_sessions`, `session_health` |

## Capabilities

### compose

Assemble the five service descriptors and directed composition edges into one validated acyclic graph.

### inventory

Report service count, deterministic topological order, contracts, guarantees, requirements, and ownership.

### orchestrate

Run a deterministic lifecycle across all five services through one injected clock with retries, drain, pause, and expiry.

### validate

Diagnose duplicate ids, duplicate local capabilities, ownership conflicts, empty fields, bad requirements, and graph errors.

## Rules

- Service ids must be unique and non-empty; each service declares contract, guarantees, inputs, outputs, and capabilities.
- Every capability must have exactly one owning service; requirements and edges reference declared ids only.
- The graph must be acyclic and ordered deterministically along `service -> scheduler -> webhook -> metrics -> session`.
- All demo runtimes share one injected clock advanced only by explicit calls; failures become structured diagnostics.
- Queues, transports, sinks, and session storage are pure in-memory state with no network, write, thread, or timer effects.
- Invalid modes, payloads, options, or demo state produce structured errors and deterministic output.

## Workflow

```mermaid
flowchart LR
    Worker[Worker Health Service] --> Scheduler[Cron Scheduler Service]
    Scheduler --> Webhook[Webhook Delivery Service]
    Webhook --> Metrics[Metrics Aggregation Service]
    Metrics --> Session[Session Lease Service]
    Session --> Report[System Result and Trace]
```

## Python

```python
from __future__ import annotations
import math
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_CLOCK_START = 1704067200.0
HORIZON_MINUTES = 367 * 24 * 60
class SystemError(ValueError):
    """Raised when system input, mode, or embedded runtime state is invalid."""
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""
    severity: str
    code: str
    message: str
    source: str = "examples-service"
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class ComponentSpec:
    """Static contract and wiring metadata for one composed service."""
    id: str
    name: str
    contract: str
    guarantees: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"
COMPONENTS: tuple[ComponentSpec, ...] = (
    ComponentSpec("example-service", "Worker Health Service", "Queue-consuming worker lifecycle with bounded ticks, injected clock, health, and graceful drain", ("Refuses process before start and after shutdown", "Handler exceptions become failed records and diagnostics", "Shutdown is idempotent and reports remaining queued work"), ("start", "process", "health", "shutdown"), ("queue", "handler", "workers", "batch_size", "max_ticks", "clock"), ("state", "healthy", "ready", "processed", "failed", "results", "diagnostics")),
    ComponentSpec("example-scheduler-service", "Cron Scheduler Service", "UTC cron scheduler with validated five-field expressions, due ordering, pause and failure isolation", ("Jobs fire in deterministic next-run and id order bounded by the tick limit", "Handler failures are isolated and rescheduled without starving neighbours", "Paused ticks fire nothing while preserving every job schedule"), ("register_job", "tick_scheduler", "scheduler_health", "pause_scheduler"), ("clock", "max_jobs_per_tick", "job_id", "schedule", "handler", "limit"), ("state", "healthy", "ready", "paused", "fired", "succeeded", "failed", "due_jobs"), ("example-service",)),
    ComponentSpec("example-webhook-service", "Webhook Delivery Service", "Bounded webhook delivery queue with idempotent enqueue, retry backoff, health, and drain", ("Duplicate idempotency keys return the original delivery without consuming capacity", "Retryable failures schedule exponential backoff and permanent failures dead-letter", "Drain finishes queued deliveries and cached summaries are idempotent"), ("enqueue_delivery", "process_deliveries", "delivery_health", "drain_deliveries"), ("transport", "clock", "retry_policy", "max_queue_size", "endpoint", "event", "payload", "idempotency_key"), ("delivery_id", "status", "attempts", "next_attempt_at", "processed", "delivered", "retried", "dead_lettered", "health"), ("example-scheduler-service",)),
    ComponentSpec("example-metrics-service", "Metrics Aggregation Service", "Bounded metric buffer with validated ingest, pure rollups, health, and lossless flush", ("Counters are monotonic per series and invalid samples are rejected before buffering", "Rollups are pure grouped summaries that never mutate buffered points", "Failed flushes retain the buffer and degrade health until a successful flush"), ("ingest_metric", "rollup_metrics", "metrics_health", "flush_metrics"), ("sink", "clock", "max_points", "name", "value", "kind", "labels"), ("point", "rollups", "series", "count", "total", "mean", "flushed", "success", "buffered", "health"), ("example-webhook-service",)),
    ComponentSpec("example-session-service", "Session Lease Service", "Bounded session lease store with deterministic ids, TTL renewal, explicit expiry sweeps, and health", ("Session identifiers are deterministic and sequential without generating secrets", "Renewal extends from the injected clock and expired leases cannot be renewed", "Expiry sweeps are idempotent and overdue leases degrade health before sweeping"), ("create_session", "renew_session", "expire_sessions", "session_health"), ("clock", "max_sessions", "default_ttl", "max_ttl", "subject", "ttl_seconds", "attributes", "session_id"), ("session_id", "status", "issued_at", "expires_at", "renewals", "expired_ids", "active_sessions", "overdue_sessions", "health"), ("example-metrics-service",)),
)
MODULES = tuple(component.id for component in COMPONENTS)
EDGES = tuple((component.requires[0], component.id) for component in COMPONENTS if component.requires)
COMPONENT_CAPABILITIES = tuple(sorted({cap for component in COMPONENTS for cap in component.capabilities}))
CAPABILITIES = tuple(sorted(set(COMPONENT_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
@dataclass(frozen=True)
class CompositionReport:
    """Validated service composition."""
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
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities), "edges": [list(edge) for edge in self.edges], "dependencies": {key: list(value) for key, value in self.dependencies.items()}, "diagnostics": [item.to_dict() for item in self.diagnostics]}
def validate_registry(components: Sequence[ComponentSpec] = COMPONENTS) -> list[Diagnostic]:
    """Validate ids, fields, capabilities, ownership, and requirements."""
    out: list[Diagnostic] = []
    seen: set[str] = set()
    owners: dict[str, str] = {}
    for c in components:
        if not c.id.strip():
            out.append(Diagnostic("error", "EMPTY_COMPONENT_ID", "component id must be non-empty"))
            continue
        if c.id in seen: out.append(Diagnostic("error", "DUPLICATE_COMPONENT_ID", f"component id {c.id!r} is duplicated", c.id))
        seen.add(c.id)
        for code, values, label in (("EMPTY_COMPONENT_NAME", (c.name,), "name"), ("EMPTY_CONTRACT", (c.contract,), "contract"), ("EMPTY_VERSION", (c.version,), "version"), ("MISSING_GUARANTEES", c.guarantees, "guarantees"), ("MISSING_INPUTS", c.inputs, "inputs"), ("MISSING_OUTPUTS", c.outputs, "outputs"), ("EMPTY_CAPABILITIES", c.capabilities, "capabilities")):
            if not values or any(not item.strip() for item in values): out.append(Diagnostic("error", code, f"component {c.id!r} must declare {label}", c.id))
        if len(set(c.capabilities)) != len(c.capabilities): out.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY", f"component {c.id!r} repeats a capability", c.id))
        for cap in c.capabilities:
            if not cap.strip(): continue
            owner = owners.get(cap)
            if owner is not None and owner != c.id: out.append(Diagnostic("error", "CAPABILITY_CONFLICT", f"capability {cap!r} is owned by both {owner!r} and {c.id!r}", c.id))
            else: owners[cap] = c.id
    known = {c.id for c in components}
    for c in components:
        for req in c.requires:
            if req == c.id: out.append(Diagnostic("error", "SELF_REQUIREMENT", f"component {c.id!r} cannot require itself", c.id))
            elif req not in known: out.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"component {c.id!r} requires unknown {req!r}", c.id))
    return out
def validate_edges(edges: Sequence[tuple[str, str]], known: Sequence[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known service ids."""
    out: list[Diagnostic] = []
    known_set, seen = set(known), set()
    for source, target in edges:
        if source not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out
def _adjacency(components: Sequence[ComponentSpec]) -> dict[str, set[str]]:
    known = {c.id for c in components}
    adjacency: dict[str, set[str]] = {c.id: set() for c in components}
    for c in components:
        for req in c.requires:
            if req in known and req != c.id: adjacency.setdefault(req, set()).add(c.id)
    return adjacency
def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node)
        return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None
def topological_order(components: Sequence[ComponentSpec] = COMPONENTS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(components)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets: indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "COMPONENT_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)): diagnostics.append(Diagnostic("error", "UNORDERED_COMPONENT", f"component {node!r} could not be ordered"))
    return tuple(order), diagnostics
def validate_composition(components: Sequence[ComponentSpec] = COMPONENTS, edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete service composition."""
    diagnostics = validate_registry(components) + validate_edges(edges, [c.id for c in components])
    cycle = _find_cycle(_adjacency(components))
    if cycle is not None: diagnostics.append(Diagnostic("error", "COMPONENT_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_diagnostics = topological_order(components)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({cap for c in components for cap in c.capabilities} | set(SYSTEM_CAPABILITIES)))
    dependencies = {c.id: tuple(c.requires) for c in components}
    return CompositionReport(status, tuple(c.id for c in components), order, capabilities, tuple(edges), dependencies, tuple(diagnostics))
def inventory(components: Sequence[ComponentSpec] = COMPONENTS) -> dict[str, Any]:
    """Return a structured inventory of services and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for c in components:
        for cap in c.capabilities: ownership.setdefault(cap, []).append(c.id)
    for owners in ownership.values(): owners.sort()
    order, _ = topological_order(components)
    return {"count": len(components), "order": list(order), "system": {"id": "examples-service", "version": "2.0.0", "capabilities": list(SYSTEM_CAPABILITIES)}, "components": [{"id": c.id, "name": c.name, "version": c.version, "contract": c.contract, "guarantees": list(c.guarantees), "capabilities": list(c.capabilities), "inputs": list(c.inputs), "outputs": list(c.outputs), "requires": list(c.requires)} for c in components], "capabilities": dict(sorted(ownership.items()))}
def _finite(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)): raise SystemError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number): raise SystemError(f"{label} must be finite")
    return number
def _positive_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int): raise SystemError(f"{label} must be an integer")
    if value < 1: raise SystemError(f"{label} must be at least 1")
    return value
@dataclass
class StepClock:
    """Injected deterministic clock advanced explicitly by the demo."""
    now: float = DEFAULT_CLOCK_START
    reads: int = 0
    def __post_init__(self) -> None: self.now = _finite(self.now, "clock_start")
    def read(self) -> float:
        self.reads += 1
        return self.now
    def advance(self, seconds: float) -> float:
        amount = _finite(seconds, "advance")
        if amount < 0: raise SystemError("advance must be non-negative")
        self.now += amount
        return self.now
@dataclass
class WorkerRuntime:
    """Embedded worker lifecycle handler used by demo orchestration."""
    items: list[Any]
    handler: Callable[[Any], Any]
    clock: StepClock
    batch_size: int = 3
    state: str = "created"
    processed: int = 0
    failed: int = 0
    results: list[dict[str, Any]] = field(default_factory=list)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    started_at: float | None = None
    stopped_at: float | None = None
    def start(self) -> dict[str, Any]:
        if self.state in ("draining", "stopped"): raise SystemError(f"worker cannot start while {self.state}")
        self.state, self.started_at, self.stopped_at = "running", self.clock.read(), None
        return self.health()
    def process(self) -> list[dict[str, Any]]:
        if self.state != "running": raise SystemError(f"worker cannot process while {self.state}")
        batch, self.items = self.items[:self.batch_size], self.items[self.batch_size:]
        tick: list[dict[str, Any]] = []
        for item in batch:
            try: value = self.handler(item)
            except Exception as exc:
                self.failed += 1
                self.diagnostics.append(Diagnostic("error", "WORKER_HANDLER_FAILED", f"handler failed for {item!r}: {type(exc).__name__}", "example-service"))
                tick.append({"item": item, "ok": False, "error": type(exc).__name__})
            else:
                self.processed += 1
                tick.append({"item": item, "ok": True, "value": value})
        self.results.extend(tick)
        return tick
    def health(self) -> dict[str, Any]:
        ok = self.state == "running" and self.failed == 0
        return {"service": "worker-health", "state": self.state, "healthy": ok, "ready": ok, "alive": self.state != "stopped", "processed": self.processed, "failed": self.failed, "remaining": len(self.items), "started_at": self.started_at, "stopped_at": self.stopped_at, "diagnostics": len(self.diagnostics)}
    def shutdown(self) -> dict[str, Any]:
        if self.state != "stopped": self.state, self.stopped_at = "stopped", self.clock.read()
        return {"state": self.state, "processed": self.processed, "failed": self.failed, "remaining": len(self.items), "results": [dict(record) for record in self.results]}
@dataclass
class WebhookRuntime:
    """Embedded webhook delivery handler with scripted statuses and drain."""
    clock: StepClock
    statuses: list[int] = field(default_factory=list)
    state: str = "created"
    records: dict[str, dict[str, Any]] = field(default_factory=dict)
    queue: list[str] = field(default_factory=list)
    idempotency: dict[str, str] = field(default_factory=dict)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    sequence: int = 0
    delivered: int = 0
    retried: int = 0
    dead: int = 0
    last_drain: dict[str, Any] | None = None
    def start(self) -> dict[str, Any]:
        if self.state == "stopped": raise SystemError("webhook cannot restart once stopped")
        if self.state == "created": self.state = "running"
        return self.health()
    def enqueue_delivery(self, endpoint: str, event: str, payload: Mapping[str, Any] | None = None, idempotency_key: str | None = None) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"webhook cannot enqueue while {self.state}")
        if not isinstance(endpoint, str) or not endpoint.startswith(("http://", "https://")) or any(ch.isspace() for ch in endpoint): raise SystemError("endpoint must be an absolute http or https URL")
        if not isinstance(event, str) or not event or event != event.lower(): raise SystemError("event must be a lowercase identifier")
        if payload is not None and not isinstance(payload, Mapping): raise SystemError("payload must be a mapping")
        if idempotency_key is not None and (not isinstance(idempotency_key, str) or not idempotency_key.strip()): raise SystemError("idempotency_key must be a non-empty string")
        key = idempotency_key.strip() if isinstance(idempotency_key, str) else None
        if key and key in self.idempotency: return self.records[self.idempotency[key]]
        if len(self.queue) >= 16: raise SystemError("delivery queue is full")
        now, self.sequence = self.clock.read(), self.sequence + 1
        delivery_id = f"dlv-{self.sequence:06d}"
        self.records[delivery_id] = {"delivery_id": delivery_id, "endpoint": endpoint, "event": event, "payload": dict(payload or {}), "status": "pending", "attempts": 0, "created_at": now, "next_attempt_at": now, "last_error": None}
        self.queue.append(delivery_id)
        if key: self.idempotency[key] = delivery_id
        return self.records[delivery_id]
    def _attempt(self, record: dict[str, Any], now: float) -> str:
        record["attempts"] += 1
        status = self.statuses.pop(0) if self.statuses else 200
        if isinstance(status, bool) or not isinstance(status, int) or not 100 <= status <= 599: raise SystemError("scripted status must be between 100 and 599")
        if 200 <= status <= 299:
            record.update(status="delivered", delivered_at=now); self.delivered += 1
            return "delivered"
        record["last_error"] = f"HTTP {status}"
        if (status in (408, 425, 429) or status >= 500) and record["attempts"] < 3:
            record.update(status="retrying", next_attempt_at=now + 5.0 * (2 ** (record["attempts"] - 1)))
            self.retried += 1
            self.diagnostics.append(Diagnostic("warning", "WEBHOOK_RETRY_SCHEDULED", f"{record['delivery_id']} retry scheduled", "example-webhook-service"))
            return "retrying"
        record["status"] = "dead_lettered"; self.dead += 1
        self.diagnostics.append(Diagnostic("error", "WEBHOOK_DEAD_LETTERED", f"{record['delivery_id']} abandoned: HTTP {status}", "example-webhook-service"))
        return "dead_lettered"
    def process_deliveries(self, limit: int = 25) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"webhook cannot process while {self.state}")
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1: raise SystemError("limit must be a positive integer")
        now, kept = self.clock.read(), []
        counts = {"processed": 0, "delivered": 0, "retried": 0, "dead_lettered": 0, "skipped_not_due": 0}
        for delivery_id in self.queue:
            record = self.records[delivery_id]
            if counts["processed"] >= limit or record["next_attempt_at"] > now:
                kept.append(delivery_id)
                if record["next_attempt_at"] > now: counts["skipped_not_due"] += 1
                continue
            outcome = self._attempt(record, now); counts["processed"] += 1
            if outcome == "retrying": kept.append(delivery_id)
            counts["retried" if outcome == "retrying" else outcome] += 1
        self.queue = kept
        return {**counts, "remaining": len(self.queue), "state": self.state}
    def health(self) -> dict[str, Any]:
        return {"service": "webhook-delivery", "state": self.state, "healthy": self.state == "running" and (len(self.records) < 4 or self.dead * 4 <= len(self.records)), "ready": self.state == "running" and len(self.queue) < 16, "alive": self.state != "stopped", "queue_depth": len(self.queue), "capacity": 16, "created_total": self.sequence, "delivered_total": self.delivered, "dead_lettered_total": self.dead, "retried_total": self.retried, "diagnostics": len(self.diagnostics)}
    def drain_deliveries(self, max_attempts: int = 1000) -> dict[str, Any]:
        if self.state == "stopped" and self.last_drain is not None: return dict(self.last_drain)
        if isinstance(max_attempts, bool) or not isinstance(max_attempts, int) or max_attempts < 1: raise SystemError("max_attempts must be a positive integer")
        self.state, now = "draining", self.clock.read()
        counts = {"processed": 0, "delivered": 0, "retried": 0, "dead_lettered": 0}
        while self.queue and counts["processed"] < max_attempts:
            delivery_id = self.queue.pop(0)
            outcome = self._attempt(self.records[delivery_id], now)
            counts["processed"] += 1; counts["retried" if outcome == "retrying" else outcome] += 1
            if outcome == "retrying": self.queue.append(delivery_id)
        self.state = "stopped"
        self.last_drain = {**counts, "state": self.state, "remaining": len(self.queue), "diagnostics": [item.to_dict() for item in self.diagnostics], "health": self.health()}
        return dict(self.last_drain)
@dataclass
class InMemoryMetricSink:
    """Deterministic in-memory sink with optional scripted failures."""
    batches: list[list[dict[str, Any]]] = field(default_factory=list)
    total_written: int = 0
    failures: list[str] = field(default_factory=list)
    def fail_next(self, count: int = 1, message: str = "sink unavailable") -> None:
        if isinstance(count, bool) or not isinstance(count, int) or count < 1: raise SystemError("count must be a positive integer")
        self.failures.extend([message] * count)
    def write(self, points: Sequence[dict[str, Any]]) -> int:
        if self.failures: raise RuntimeError(self.failures.pop(0))
        self.batches.append([dict(point) for point in points]); self.total_written += len(points)
        return len(points)
@dataclass
class MetricsRuntime:
    """Embedded metrics handler with bounded ingest, rollups, and flush."""
    clock: StepClock
    sink: InMemoryMetricSink
    max_points: int = 32
    state: str = "created"
    buffer: list[dict[str, Any]] = field(default_factory=list)
    counters: dict[tuple[str, tuple[tuple[str, str], ...]], float] = field(default_factory=dict)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    ingested: int = 0
    flushed: int = 0
    failures: int = 0
    last_flush_at: float | None = None
    def start(self) -> dict[str, Any]:
        if self.state == "stopped": raise SystemError("metrics cannot restart once stopped")
        if self.state == "created": self.state = "running"
        return self.health()
    def ingest_metric(self, name: str, value: float, kind: str = "gauge", labels: Mapping[str, str] | None = None) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"metrics cannot ingest while {self.state}")
        if not isinstance(name, str) or not name or not name[0].islower() or any(not (ch.islower() or ch.isdigit() or ch in "_.:-") for ch in name): raise SystemError("metric name must be a lowercase identifier")
        if kind not in ("gauge", "counter"): raise SystemError("kind must be gauge or counter")
        number = _finite(value, "value")
        if kind == "counter" and number < 0: raise SystemError("counter value must be non-negative")
        if labels is not None and (not isinstance(labels, Mapping) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in labels.items())): raise SystemError("labels must map strings to strings")
        normalized = dict(sorted((labels or {}).items()))
        series = (name, tuple(normalized.items()))
        if kind == "counter" and series in self.counters and number < self.counters[series]: raise SystemError("counter value must not decrease")
        if len(self.buffer) >= self.max_points: raise SystemError("metric buffer is full")
        point = {"name": name, "kind": kind, "value": number, "timestamp": self.clock.read(), "labels": normalized}
        self.buffer.append(point); self.ingested += 1
        if kind == "counter": self.counters[series] = number
        return point
    def rollup_metrics(self, metric_name: str | None = None) -> dict[str, Any]:
        if metric_name is not None and (not isinstance(metric_name, str) or not metric_name): raise SystemError("metric_name must be a non-empty string")
        generated_at = self.clock.read()
        groups: dict[tuple[str, str, tuple[tuple[str, str], ...]], list[dict[str, Any]]] = {}
        points = 0
        for point in self.buffer:
            if metric_name is not None and point["name"] != metric_name: continue
            groups.setdefault((point["name"], point["kind"], tuple(sorted(point["labels"].items()))), []).append(point)
            points += 1
        rollups = []
        for key in sorted(groups):
            samples = groups[key]; values = [s["value"] for s in samples]; stamps = [s["timestamp"] for s in samples]
            total = float(sum(values))
            rollups.append({"name": key[0], "kind": key[1], "labels": dict(key[2]), "count": len(samples), "total": total, "minimum": min(values), "maximum": max(values), "mean": total / len(samples), "latest": values[-1], "first_at": min(stamps), "last_at": max(stamps)})
        return {"rollups": rollups, "points": points, "series": len(rollups), "generated_at": generated_at}
    def health(self) -> dict[str, Any]:
        series = {(p["name"], p["kind"], tuple(sorted(p["labels"].items()))) for p in self.buffer}
        return {"service": "metrics-aggregation", "state": self.state, "healthy": self.state == "running" and self.failures == 0, "ready": self.state == "running" and len(self.buffer) < self.max_points, "alive": self.state != "stopped", "buffered": len(self.buffer), "capacity": self.max_points, "series_count": len(series), "ingested_total": self.ingested, "flushed_total": self.flushed, "consecutive_flush_failures": self.failures, "last_flush_at": self.last_flush_at, "diagnostics": len(self.diagnostics)}
    def flush_metrics(self) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"metrics cannot flush while {self.state}")
        now = self.clock.read()
        if not self.buffer:
            self.failures = 0
            return {"success": True, "flushed": 0, "attempted": 0, "remaining": 0, "state": self.state}
        batch = [dict(point) for point in self.buffer]
        try:
            accepted = self.sink.write(batch)
            if isinstance(accepted, bool) or not isinstance(accepted, int) or accepted != len(batch): raise ValueError("invalid accepted count")
        except Exception as exc:
            self.failures += 1
            self.diagnostics.append(Diagnostic("error", "METRICS_FLUSH_FAILED", f"sink flush failed: {type(exc).__name__}", "example-metrics-service"))
            return {"success": False, "flushed": 0, "attempted": len(batch), "remaining": len(self.buffer), "state": self.state}
        self.buffer.clear(); self.flushed += accepted; self.failures = 0; self.last_flush_at = now
        return {"success": True, "flushed": accepted, "attempted": len(batch), "remaining": len(self.buffer), "state": self.state}
def _parse_cron(expression: str) -> dict[str, Any]:
    if not isinstance(expression, str): raise SystemError("schedule must be a string")
    fields = expression.split()
    if len(fields) != 5: raise SystemError("cron expression must have five fields")
    parsed: list[set[int]] = []
    for text, (low, high) in zip(fields, ((0, 59), (0, 23), (1, 31), (1, 12), (0, 7))):
        values: set[int] = set()
        for part in text.split(","):
            step, base = 1, part
            if "/" in part:
                base, step_text = part.split("/", 1)
                if not step_text.isdigit() or int(step_text) < 1: raise SystemError(f"invalid cron step: {part!r}")
                step = int(step_text)
            if base == "*": start, end = low, high
            elif "-" in base:
                left, right = base.split("-", 1)
                if not left.isdigit() or not right.isdigit(): raise SystemError(f"invalid cron range: {part!r}")
                start, end = int(left), int(right)
            else:
                if not base.isdigit(): raise SystemError(f"invalid cron value: {part!r}")
                start = end = int(base)
            if start < low or end > high or start > end: raise SystemError(f"cron value out of range: {part!r}")
            values.update(range(start, end + 1, step))
        if not values: raise SystemError("cron field matched no values")
        parsed.append(values)
    weekdays = parsed[4]
    if 7 in weekdays: weekdays.discard(7); weekdays.add(0)
    return {"expression": " ".join(fields), "minutes": tuple(sorted(parsed[0])), "hours": tuple(sorted(parsed[1])), "days": tuple(sorted(parsed[2])), "months": tuple(sorted(parsed[3])), "weekdays": tuple(sorted(weekdays)), "dom_any": fields[2] == "*", "dow_any": fields[4] == "*"}
def _cron_next(schedule: Mapping[str, Any], after: float) -> float:
    stamp = _finite(after, "timestamp")
    cursor = int(math.floor(stamp / 60.0) + 1) * 60
    for _ in range(HORIZON_MINUTES):
        moment = datetime.fromtimestamp(cursor, tz=timezone.utc)
        dom_ok = moment.day in schedule["days"]
        dow_ok = ((moment.weekday() + 1) % 7) in schedule["weekdays"]
        day_ok = True if schedule["dom_any"] and schedule["dow_any"] else dow_ok if schedule["dom_any"] else dom_ok if schedule["dow_any"] else dom_ok or dow_ok
        if day_ok and moment.month in schedule["months"] and moment.hour in schedule["hours"] and moment.minute in schedule["minutes"]: return float(cursor)
        cursor += 60
    raise SystemError("no matching run within the scheduling horizon")
@dataclass
class SchedulerRuntime:
    """Embedded UTC cron scheduler handler with pause and failure isolation."""
    clock: StepClock
    max_jobs_per_tick: int = 100
    state: str = "created"
    jobs: dict[str, dict[str, Any]] = field(default_factory=dict)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    last_tick_at: float | None = None
    last_tick_failed: bool = False
    total_runs: int = 0
    total_failures: int = 0
    def start(self) -> dict[str, Any]:
        if self.state == "stopped": raise SystemError("scheduler cannot restart once stopped")
        if self.state == "created": self.state = "running"
        return self.scheduler_health()
    def register_job(self, job_id: str, schedule: str, handler: Callable[[Mapping[str, Any]], Any]) -> dict[str, Any]:
        if self.state not in ("created", "running"): raise SystemError(f"scheduler cannot register while {self.state}")
        if not isinstance(job_id, str) or not job_id or job_id != job_id.lower() or job_id in self.jobs: raise SystemError(f"invalid or duplicate job_id: {job_id!r}")
        if not callable(handler): raise SystemError("handler must be callable")
        parsed = _parse_cron(schedule); now = self.clock.read()
        record = {"job_id": job_id, "schedule": parsed, "handler": handler, "next_run_at": _cron_next(parsed, now), "registered_at": now, "runs": 0, "failures": 0}
        self.jobs[job_id] = record
        return {"job_id": job_id, "schedule": parsed["expression"], "next_run_at": record["next_run_at"], "registered_at": now}
    def tick_scheduler(self, limit: int | None = None) -> dict[str, Any]:
        if self.state == "stopped": raise SystemError("scheduler cannot tick while stopped")
        if self.state == "created": raise SystemError("scheduler cannot tick before start")
        cap = self.max_jobs_per_tick if limit is None else _positive_int(limit, "limit")
        now = self.clock.read()
        if self.state == "paused": return {"now": now, "fired": 0, "succeeded": 0, "failed": 0, "skipped": 0, "state": self.state, "runs": []}
        due = sorted((job for job in self.jobs.values() if job["next_run_at"] <= now), key=lambda job: (job["next_run_at"], job["job_id"]))
        runs = []
        for job in due[:cap]:
            scheduled_for = job["next_run_at"]; job["next_run_at"] = _cron_next(job["schedule"], now)
            job["runs"] += 1; self.total_runs += 1
            try: value = job["handler"]({"job_id": job["job_id"], "scheduled_for": scheduled_for, "now": now})
            except Exception as exc:
                job["failures"] += 1; self.total_failures += 1
                self.diagnostics.append(Diagnostic("error", "SCHEDULER_JOB_FAILED", f"job {job['job_id']} failed: {type(exc).__name__}", "example-scheduler-service"))
                runs.append({"job_id": job["job_id"], "ok": False, "error": type(exc).__name__})
            else: runs.append({"job_id": job["job_id"], "ok": True, "value": value})
        failed = sum(1 for run in runs if not run["ok"])
        self.last_tick_at, self.last_tick_failed = now, failed > 0
        return {"now": now, "fired": len(runs), "succeeded": len(runs) - failed, "failed": failed, "skipped": max(0, len(due) - cap), "state": self.state, "runs": runs}
    def scheduler_health(self) -> dict[str, Any]:
        now = self.clock.read()
        return {"service": "cron-scheduler", "state": self.state, "healthy": self.state == "running" and not self.last_tick_failed, "ready": self.state == "running", "paused": self.state == "paused", "alive": self.state != "stopped", "jobs_total": len(self.jobs), "due_jobs": sum(1 for job in self.jobs.values() if job["next_run_at"] <= now), "next_run_at": min((job["next_run_at"] for job in self.jobs.values()), default=None), "total_runs": self.total_runs, "total_failures": self.total_failures, "last_tick_at": self.last_tick_at, "diagnostics": len(self.diagnostics)}
    def pause_scheduler(self, paused: bool = True) -> dict[str, Any]:
        if not isinstance(paused, bool): raise SystemError("paused must be a boolean")
        if self.state not in ("running", "paused"): raise SystemError(f"scheduler cannot change pause while {self.state}")
        if paused and self.state == "running": self.state = "paused"
        elif not paused and self.state == "paused": self.state = "running"
        return self.scheduler_health()
@dataclass
class SessionRuntime:
    """Embedded session lease handler with deterministic ids and expiry sweeps."""
    clock: StepClock
    max_sessions: int = 10
    default_ttl: int = 60
    max_ttl: int = 3600
    state: str = "created"
    records: dict[str, dict[str, Any]] = field(default_factory=dict)
    order: list[str] = field(default_factory=list)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    sequence: int = 0
    def start(self) -> dict[str, Any]:
        if self.state == "stopped": raise SystemError("session service cannot restart once stopped")
        if self.state == "created": self.state = "running"
        return self.session_health()
    def _ttl(self, ttl_seconds: int | None, fallback: int) -> int:
        ttl = _positive_int(fallback if ttl_seconds is None else ttl_seconds, "ttl_seconds")
        if ttl > self.max_ttl: raise SystemError("ttl_seconds must not exceed max_ttl")
        return ttl
    def create_session(self, subject: str, ttl_seconds: int | None = None, attributes: Mapping[str, str] | None = None) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"session cannot create while {self.state}")
        if not isinstance(subject, str) or not subject or any(not (ch.isalnum() or ch in "_.:@/-") for ch in subject): raise SystemError("subject must be a safe identifier")
        if attributes is not None and not isinstance(attributes, Mapping): raise SystemError("attributes must be a mapping")
        ttl = self._ttl(ttl_seconds, self.default_ttl)
        if sum(1 for r in self.records.values() if r["status"] == "active") >= self.max_sessions:
            self.diagnostics.append(Diagnostic("error", "SESSION_CAPACITY_EXHAUSTED", "active session capacity reached", "example-session-service"))
            raise SystemError("session capacity reached")
        now, self.sequence = self.clock.read(), self.sequence + 1
        session_id = f"ses-{self.sequence:06d}"
        self.records[session_id] = {"session_id": session_id, "subject": subject, "status": "active", "issued_at": now, "expires_at": now + ttl, "ttl_seconds": ttl, "renewals": 0, "attributes": dict(sorted((attributes or {}).items())), "expired_at": None}
        self.order.append(session_id)
        return self.records[session_id]
    def renew_session(self, session_id: str, ttl_seconds: int | None = None) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"session cannot renew while {self.state}")
        if not isinstance(session_id, str) or session_id not in self.records: raise SystemError("unknown session_id")
        record = self.records[session_id]
        if record["status"] != "active": raise SystemError("session is not active")
        ttl = self._ttl(ttl_seconds, record["ttl_seconds"]); now = self.clock.read()
        if record["expires_at"] <= now:
            record.update(status="expired", expired_at=now)
            self.diagnostics.append(Diagnostic("warning", "SESSION_EXPIRED", f"{session_id} expired before renewal", "example-session-service"))
            raise SystemError("session expired")
        record.update(expires_at=now + ttl, ttl_seconds=ttl, last_renewed_at=now, renewals=record["renewals"] + 1)
        return record
    def expire_sessions(self) -> dict[str, Any]:
        if self.state != "running": raise SystemError(f"session cannot expire while {self.state}")
        now = self.clock.read(); expired_ids = []
        for session_id in self.order:
            record = self.records[session_id]
            if record["status"] == "active" and record["expires_at"] <= now:
                record.update(status="expired", expired_at=now); expired_ids.append(session_id)
        active = sum(1 for r in self.records.values() if r["status"] == "active")
        return {"now": now, "expired": len(expired_ids), "expired_ids": expired_ids, "active_sessions": active, "total_sessions": len(self.order)}
    def session_health(self) -> dict[str, Any]:
        now = self.clock.read()
        active = [r for r in self.records.values() if r["status"] == "active"]
        overdue = [r for r in active if r["expires_at"] <= now]
        return {"service": "session-lease", "state": self.state, "healthy": self.state == "running" and not overdue, "ready": self.state == "running" and len(active) < self.max_sessions, "alive": self.state != "stopped", "active_sessions": len(active), "overdue_sessions": len(overdue), "expired_sessions": len(self.order) - len(active), "total_sessions": len(self.order), "capacity": self.max_sessions, "next_expiry_at": min((r["expires_at"] for r in active), default=None), "created_total": len(self.order), "diagnostics": len(self.diagnostics), "snapshot_at": now}
def _validate_demo_options(options: Mapping[str, Any]) -> dict[str, Any]:
    unknown = sorted(set(options) - {"clock_start", "worker_items", "session_ttl"})
    if unknown: raise SystemError(f"unknown payload keys: {', '.join(unknown)}")
    clock_start = _finite(options.get("clock_start", DEFAULT_CLOCK_START), "clock_start")
    raw_items = options.get("worker_items", [2, 3, 4])
    if isinstance(raw_items, (str, bytes)) or not isinstance(raw_items, (list, tuple)) or not raw_items: raise SystemError("worker_items must be a non-empty list of integers")
    if any(isinstance(item, bool) or not isinstance(item, int) for item in raw_items): raise SystemError("worker_items must contain integers")
    session_ttl = _positive_int(options.get("session_ttl", 120), "session_ttl")
    if session_ttl > 3600: raise SystemError("session_ttl must not exceed 3600")
    return {"clock_start": clock_start, "worker_items": list(raw_items), "session_ttl": session_ttl}
def run_demo(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic five-service lifecycle demo with an injected clock."""
    settings = _validate_demo_options(dict(options or {})); clock = StepClock(settings["clock_start"])
    trace: list[dict[str, Any]] = []; diagnostics: list[Diagnostic] = []
    def record(component: str, capability: str, **detail: Any) -> None:
        trace.append({"step": len(trace) + 1, "component": component, "capability": capability, "clock": clock.now, **detail})
    worker = WorkerRuntime(list(settings["worker_items"]), lambda item: {"input": item, "output": item * 2}, clock)
    worker.start(); record("example-service", "start", state=worker.state)
    processed_count = 0
    while worker.items: processed_count += len(worker.process())
    record("example-service", "process", processed=processed_count, remaining=len(worker.items))
    worker_health = worker.health(); record("example-service", "health", healthy=worker_health["healthy"], ready=worker_health["ready"])
    worker_summary = worker.shutdown(); record("example-service", "shutdown", state=worker_summary["state"], processed=worker_summary["processed"], failed=worker_summary["failed"])
    scheduler = SchedulerRuntime(clock); scheduler.start()
    job = scheduler.register_job("rollup", "*/15 * * * *", lambda context: {"job_id": context["job_id"], "scheduled_for": context["scheduled_for"]})
    record("example-scheduler-service", "register_job", job_id=job["job_id"], next_run_at=job["next_run_at"])
    clock.advance(job["next_run_at"] - clock.now)
    tick_report = scheduler.tick_scheduler(); record("example-scheduler-service", "tick_scheduler", fired=tick_report["fired"], failed=tick_report["failed"], skipped=tick_report["skipped"])
    scheduler_health = scheduler.scheduler_health(); record("example-scheduler-service", "scheduler_health", healthy=scheduler_health["healthy"], due_jobs=scheduler_health["due_jobs"])
    paused_health = scheduler.pause_scheduler(True); record("example-scheduler-service", "pause_scheduler", paused=paused_health["paused"], ready=paused_health["ready"])
    webhook = WebhookRuntime(clock, [503, 200, 200, 200]); webhook.start()
    endpoint = "https://hooks.example.test/orders"
    first = webhook.enqueue_delivery(endpoint, "order.created", {"order_id": 42}, idempotency_key="order-42")
    duplicate = webhook.enqueue_delivery(endpoint, "order.created", {"order_id": 42}, idempotency_key="order-42")
    webhook.enqueue_delivery(endpoint, "order.paid", {"order_id": 42})
    record("example-webhook-service", "enqueue_delivery", delivery_id=first["delivery_id"], duplicate_is_same=first["delivery_id"] == duplicate["delivery_id"], queued=len(webhook.queue))
    tick_one = webhook.process_deliveries(limit=10); record("example-webhook-service", "process_deliveries", tick=1, delivered=tick_one["delivered"], retried=tick_one["retried"], remaining=tick_one["remaining"])
    retry_delay = max(0.0, first["next_attempt_at"] - clock.now)
    if retry_delay: clock.advance(retry_delay)
    tick_two = webhook.process_deliveries(limit=10); record("example-webhook-service", "process_deliveries", tick=2, delivered=tick_two["delivered"], retried=tick_two["retried"], remaining=tick_two["remaining"])
    webhook_health = webhook.health(); record("example-webhook-service", "delivery_health", healthy=webhook_health["healthy"], queue_depth=webhook_health["queue_depth"], delivered_total=webhook_health["delivered_total"])
    webhook.enqueue_delivery(endpoint, "order.shipped", {"order_id": 42})
    drain = webhook.drain_deliveries(); record("example-webhook-service", "drain_deliveries", state=drain["state"], delivered=drain["delivered"], remaining=drain["remaining"])
    diagnostics.extend(webhook.diagnostics)
    sink = InMemoryMetricSink(); metrics = MetricsRuntime(clock, sink); metrics.start()
    metrics.ingest_metric("http_requests_total", 10, "counter", {"route": "/orders"}); clock.advance(10.0)
    metrics.ingest_metric("http_requests_total", 15, "counter", {"route": "/orders"}); metrics.ingest_metric("queue_depth", 4, "gauge", {"route": "/orders"})
    record("example-metrics-service", "ingest_metric", points=3, buffered=len(metrics.buffer))
    rollup = metrics.rollup_metrics(); record("example-metrics-service", "rollup_metrics", series=rollup["series"], points=rollup["points"])
    metrics_health = metrics.health(); record("example-metrics-service", "metrics_health", healthy=metrics_health["healthy"], buffered=metrics_health["buffered"])
    flush = metrics.flush_metrics(); record("example-metrics-service", "flush_metrics", success=flush["success"], flushed=flush["flushed"], remaining=flush["remaining"])
    diagnostics.extend(metrics.diagnostics)
    session = SessionRuntime(clock); session.start()
    lease = session.create_session("user:42", settings["session_ttl"], {"role": "editor"}); record("example-session-service", "create_session", session_id=lease["session_id"], expires_at=lease["expires_at"])
    clock.advance(float(max(1, min(60, settings["session_ttl"] // 2))))
    renewed = session.renew_session(lease["session_id"]); record("example-session-service", "renew_session", session_id=renewed["session_id"], expires_at=renewed["expires_at"], renewals=renewed["renewals"])
    session.create_session("user:7", max(1, min(30, settings["session_ttl"] // 2)), {"role": "viewer"})
    clock.advance(float(max(1, min(30, settings["session_ttl"] // 2))))
    overdue_health = session.session_health(); record("example-session-service", "session_health", phase="overdue", healthy=overdue_health["healthy"], overdue=overdue_health["overdue_sessions"])
    expired = session.expire_sessions(); record("example-session-service", "expire_sessions", expired=expired["expired"], expired_ids=list(expired["expired_ids"]))
    final_session_health = session.session_health(); record("example-session-service", "session_health", phase="after_sweep", healthy=final_session_health["healthy"], active=final_session_health["active_sessions"])
    diagnostics.extend(session.diagnostics)
    final_states = {"example-service": worker_summary["state"], "example-scheduler-service": paused_health["state"], "example-webhook-service": drain["state"], "example-metrics-service": metrics.health()["state"], "example-session-service": final_session_health["state"]}
    return {"lifecycle": {"example-service": {"started_at": worker.started_at, "stopped_at": worker.stopped_at, "processed": worker.processed, "failed": worker.failed, "results": worker.results}, "example-scheduler-service": {"job": job, "tick": tick_report, "health": paused_health}, "example-webhook-service": {"deliveries": {delivery_id: {key: record[key] for key in ("delivery_id", "status", "attempts", "next_attempt_at")} for delivery_id, record in webhook.records.items()}, "tick_1": tick_one, "tick_2": tick_two, "drain": drain}, "example-metrics-service": {"rollup": rollup, "health": metrics_health, "flush": flush, "sink_batches": len(sink.batches), "sink_written": sink.total_written}, "example-session-service": {"leases": {session_id: {key: record[key] for key in ("session_id", "subject", "status", "issued_at", "expires_at", "renewals")} for session_id, record in session.records.items()}, "expired": expired, "health": final_session_health}}, "summary": {"module_count": len(MODULES), "capabilities_exercised": sorted({entry["capability"] for entry in trace}), "trace_steps": len(trace), "final_states": final_states, "diagnostics": len(diagnostics)}, "clock": {"started_at": settings["clock_start"], "finished_at": clock.now, "reads": clock.reads}, "diagnostics": [item.to_dict() for item in diagnostics], "trace": trace}
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges], "dependencies": {key: list(value) for key, value in report.dependencies.items()}, "diagnostics": [item.to_dict() for item in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update(status="error", reason="invalid payload", errors=errors + ["INVALID_PAYLOAD: payload must be an object"]); return result
    options = dict(payload or {})
    unknown = sorted(set(options) - {"clock_start", "worker_items", "session_ttl"})
    if unknown:
        result.update(status="error", reason="unknown payload keys", errors=errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]); return result
    try: outcome = run_demo(options)
    except SystemError as exc:
        result.update(status="error", reason="invalid demo options", errors=errors + [f"INVALID_DEMO: {exc}"]); return result
    result["result"] = outcome; result["trace"] = outcome["trace"]
    return result
```

## Tests

### Input

```yaml
mode: demo
clock_start: 1704067200
worker_items: [2, 3, 4]
session_ttl: 120
```

### Expected

```yaml
status: ok
module_count: 5
trace_includes_all_capabilities: true
final_states:
  example-service: stopped
  example-scheduler-service: paused
  example-webhook-service: stopped
  example-metrics-service: running
  example-session-service: running
```

```python
def test_service_system_composition():
    report = validate_composition()
    assert report.ok, report.diagnostics
    assert report.modules == MODULES == ("example-service", "example-scheduler-service",
                                         "example-webhook-service", "example-metrics-service",
                                         "example-session-service")
    assert report.order == MODULES and len(MODULES) == len(COMPONENTS) == 5
    assert EDGES == (("example-service", "example-scheduler-service"),
                     ("example-scheduler-service", "example-webhook-service"),
                     ("example-webhook-service", "example-metrics-service"),
                     ("example-metrics-service", "example-session-service"))
    assert CAPABILITIES == tuple(sorted(set(COMPONENT_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
    assert len(COMPONENT_CAPABILITIES) == 20 and set(SYSTEM_CAPABILITIES) <= set(CAPABILITIES)
    assert {c.id: c.capabilities for c in COMPONENTS} == {
        "example-service": ("start", "process", "health", "shutdown"),
        "example-scheduler-service": ("register_job", "tick_scheduler", "scheduler_health", "pause_scheduler"),
        "example-webhook-service": ("enqueue_delivery", "process_deliveries", "delivery_health", "drain_deliveries"),
        "example-metrics-service": ("ingest_metric", "rollup_metrics", "metrics_health", "flush_metrics"),
        "example-session-service": ("create_session", "renew_session", "expire_sessions", "session_health")}
def test_registry_validation_errors():
    codes = lambda items: {item.code for item in items}
    assert "DUPLICATE_COMPONENT_ID" in codes(validate_registry(COMPONENTS + (COMPONENTS[0],)))
    repeated = (ComponentSpec("x", "X", "contract", ("g",), ("cap", "cap"), ("in",), ("out",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in codes(validate_registry(repeated))
    conflict = COMPONENTS + (ComponentSpec("extra", "Extra", "contract", ("g",), ("start",), ("in",), ("out",)),)
    assert "CAPABILITY_CONFLICT" in codes(validate_registry(conflict))
    assert "EMPTY_COMPONENT_ID" in codes(validate_registry((ComponentSpec("", "", "", (), (), (), ()),)))
    bare = (ComponentSpec("bare", "", "", (), (), (), ()),)
    assert {"EMPTY_COMPONENT_NAME", "EMPTY_CONTRACT", "MISSING_GUARANTEES", "MISSING_INPUTS",
            "MISSING_OUTPUTS", "EMPTY_CAPABILITIES"} <= codes(validate_registry(bare))
    broken = (ComponentSpec("solo", "Solo", "contract", ("g",), ("solo_cap",), ("in",), ("out",),
                            requires=("solo", "missing")),)
    assert {"SELF_REQUIREMENT", "UNKNOWN_REQUIREMENT"} <= codes(validate_registry(broken))
def test_edge_and_cycle_validation():
    a = ComponentSpec("a", "A", "contract", ("g",), ("a1",), ("in",), ("out",), requires=("b",))
    b = ComponentSpec("b", "B", "contract", ("g",), ("b1",), ("in",), ("out",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == () and any(item.code == "COMPONENT_CYCLE" for item in diagnostics)
    edge_codes = {item.code for item in validate_edges(
        (("a", "a"), ("a", "b"), ("a", "b"), ("missing", "a"), ("a", "missing")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET"} <= edge_codes
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "COMPONENT_CYCLE"} <= {d.code for d in report.diagnostics}
def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["errors"] == [] and validated["warnings"] == []
    inventory_report = validated["inventory"]
    assert inventory_report["count"] == 5 and inventory_report["order"] == list(MODULES)
    assert inventory_report["capabilities"]["tick_scheduler"] == ["example-scheduler-service"]
    assert [item["id"] for item in inventory_report["components"]] == list(MODULES)
    assert all(item["guarantees"] for item in inventory_report["components"])
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert inv["inventory"] == inventory_report and inv["edges"] == [list(edge) for edge in EDGES]
def test_demo_full_lifecycle_and_trace():
    result = run_system("demo")
    assert result["status"] == "ok" and result["errors"] == []
    assert result["result"]["summary"]["final_states"] == {
        "example-service": "stopped", "example-scheduler-service": "paused",
        "example-webhook-service": "stopped", "example-metrics-service": "running",
        "example-session-service": "running"}
    trace = result["trace"]
    assert [entry["step"] for entry in trace] == list(range(1, len(trace) + 1))
    assert {entry["capability"] for entry in trace} == {cap for c in COMPONENTS for cap in c.capabilities}
    lifecycle = result["result"]["lifecycle"]
    assert lifecycle["example-service"]["processed"] == 3
    assert lifecycle["example-service"]["results"][0]["value"] == {"input": 2, "output": 4}
    webhook = lifecycle["example-webhook-service"]
    assert webhook["tick_1"]["delivered"] == 1 and webhook["tick_1"]["retried"] == 1
    assert webhook["tick_2"]["delivered"] == 1 and webhook["drain"]["delivered"] == 1
    assert webhook["deliveries"]["dlv-000001"]["status"] == "delivered"
    metrics = lifecycle["example-metrics-service"]
    assert metrics["rollup"]["series"] == 2 and metrics["rollup"]["points"] == 3
    assert metrics["flush"]["flushed"] == 3 and metrics["sink_written"] == 3
    scheduler = lifecycle["example-scheduler-service"]
    assert scheduler["tick"]["fired"] == 1 and scheduler["health"]["paused"] is True
    session = lifecycle["example-session-service"]
    assert session["expired"]["expired"] == 1 and session["health"]["healthy"] is True
    assert any(item["code"] == "WEBHOOK_RETRY_SCHEDULED" for item in result["result"]["diagnostics"])
def test_demo_payload_validation_and_determinism():
    assert run_system("demo") == run_system("demo")
    custom = run_system("demo", {"clock_start": 1704067200.0, "worker_items": [1, 2], "session_ttl": 90})
    assert custom["status"] == "ok"
    assert custom["result"]["lifecycle"]["example-service"]["processed"] == 2
    assert custom["result"]["lifecycle"]["example-service"]["results"][1]["value"] == {"input": 2, "output": 4}
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error" and "INVALID_PAYLOAD" in bad_payload["errors"][0]
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "INVALID_PAYLOAD" in bad_keys["errors"][0]
    for options in ({"clock_start": "now"}, {"clock_start": float("nan")}, {"worker_items": []},
                    {"worker_items": [True]}, {"worker_items": "abc"}, {"session_ttl": 0},
                    {"session_ttl": True}, {"session_ttl": 3601}):
        failed = run_system("demo", options)
        assert failed["status"] == "error" and "INVALID_DEMO" in failed["errors"][0]
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
def test_embedded_runtime_failures_and_recovery():
    sink = InMemoryMetricSink(); sink.fail_next(1, "collector offline")
    metrics = MetricsRuntime(StepClock(), sink); metrics.start()
    metrics.ingest_metric("active_sessions", 2, "gauge")
    failed = metrics.flush_metrics()
    assert failed["success"] is False and failed["remaining"] == 1
    assert metrics.health()["healthy"] is False
    recovered = metrics.flush_metrics()
    assert recovered["success"] is True and metrics.health()["healthy"] is True
    def fail_on_two(item):
        if item == 2:
            raise ValueError("bad item")
        return item
    worker = WorkerRuntime([1, 2], fail_on_two, StepClock(), batch_size=2); worker.start()
    assert [record["ok"] for record in worker.process()] == [True, False]
    assert worker.health()["healthy"] is False and worker.diagnostics[0].code == "WORKER_HANDLER_FAILED"
    webhook = WebhookRuntime(StepClock(), statuses=[400]); webhook.start()
    webhook.enqueue_delivery("https://hooks.example.test/orders", "order.created")
    report = webhook.process_deliveries()
    assert report["dead_lettered"] == 1 and report["processed"] == 1
    assert webhook.records["dlv-000001"]["status"] == "dead_lettered"
    assert webhook.diagnostics[-1].code == "WEBHOOK_DEAD_LETTERED"
```

## Examples

```python
result = run_system("demo", {"worker_items": [2, 4, 6]})
print(result["status"], result["result"]["summary"]["trace_steps"])
print(result["result"]["summary"]["final_states"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
for entry in result["trace"][:5]:
    print(entry["step"], entry["component"], entry["capability"], entry["clock"])
```

## Conformance

- Composes exactly five service modules with every dependency declared in frontmatter.
- Diagnoses duplicate ids and capabilities, conflicts, empty fields, bad requirements, bad edges, and cycles.
- Deterministic order matches `service -> scheduler -> webhook -> metrics -> session`.
- Demo exercises all twenty capabilities offline with one clock and structured diagnostics and trace.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate service id | `DUPLICATE_COMPONENT_ID` | Remove or rename the duplicate service |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per service |
| Empty contract metadata | `MISSING_*` / `EMPTY_*` | Declare contract, guarantees, inputs, outputs |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference a declared service or remove the edge |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Point edges at declared distinct services once |
| Composition cycle | `COMPONENT_CYCLE` | Remove the back edge that closes the loop |
| Invalid mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid payload or option | `INVALID_PAYLOAD` / `INVALID_DEMO` | Supply supported keys with valid value types |
| Worker handler failure | `WORKER_HANDLER_FAILED` | Fix the item or handler; health stays degraded for the run |
| Webhook repeated failure | `WEBHOOK_DEAD_LETTERED` | Inspect the record and enqueue a new delivery |
| Metrics sink outage | `METRICS_FLUSH_FAILED` | Fix the sink and flush again; the buffer is retained |
| Scheduler job failure | `SCHEDULER_JOB_FAILED` | Fix the job handler; health recovers on a clean tick |
| Session capacity or expiry | `SESSION_CAPACITY_EXHAUSTED` / `SESSION_EXPIRED` | Sweep expired leases or create a new session |

## Quick Reference

- `MODULES`, `COMPONENTS`, `EDGES`, `CAPABILITIES`: registry, metadata, chain, and capability surface.
- `validate_registry()`, `validate_edges()`, `validate_composition()`: validation entry points.
- `topological_order()`, `inventory()`: deterministic order and capability ownership report.
- `run_demo(options)`, `run_system(mode, payload)`: lifecycle demo and system mode dispatcher.

## Related Modules

- [Worker Health Service](./modules/service.mam)
- [Cron Scheduler Service](./modules/scheduler-service.mam)
- [Webhook Delivery Service](./modules/webhook-service.mam)
- [Metrics Aggregation Service](./modules/metrics-service.mam)
- [Session Lease Service](./modules/session-service.mam)

## References

- [service README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
