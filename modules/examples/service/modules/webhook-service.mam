---
# MAM Metadata
id: example-webhook-service
name: Webhook Delivery Service
version: 2.0.0
type: service

author: MAM Team

description: >
  A deterministic webhook delivery service with a bounded in-memory queue,
  idempotent enqueue, exponential retry scheduling, dead-letter handling,
  injected clock and transport stubs, structured diagnostics and graceful
  drain semantics that never perform real network I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - service
  - webhook
  - delivery

dependencies: []

capabilities:
  - enqueue_delivery
  - process_deliveries
  - delivery_health
  - drain_deliveries

permissions:
  filesystem:
    - read
---

# Webhook Delivery Service

## Purpose

Webhook delivery is a classic at-least-once background problem: accept an event
for an endpoint, persist a pending delivery, attempt it on a schedule, retry
transient failures with backoff, and stop retrying permanent failures. This
module models that workflow as a deterministic `service` with an explicit
lifecycle, a bounded queue, injected clock and transport abstractions, and a
structured health view. Nothing in the module opens a socket, starts a timer,
or spawns a thread.

The shipped `InMemoryWebhookTransport` is scripted per endpoint so tests and
examples can force success, throttling, server errors, permanent rejections and
simulated network exceptions without leaving the process. Each delivery keeps a
deterministic identifier, attempt count, next-attempt timestamp and terminal
status, which makes retry ordering and drain behaviour fully reproducible.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| transport | object | Yes | `WebhookTransport` with `send(delivery_id, endpoint, event, payload, attempt)` |
| clock | object | Yes | Callable returning finite epoch seconds |
| retry_policy | object | No | `RetryPolicy` with max attempts and backoff bounds |
| max_queue_size | number | No | Maximum queued deliveries, defaults to 1000 |
| endpoint | string | Yes | Absolute http or https URL without embedded credentials |
| event | string | Yes | Event name, lowercase dotted identifier up to 128 characters |
| payload | object | No | JSON-serialisable mapping, defaults to an empty mapping |
| idempotency_key | string | No | Optional key making repeated enqueue calls return the same delivery |
| limit | number | No | Maximum due deliveries processed in one tick, defaults to 25 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| delivery_id | string | Deterministic identifier such as `dlv-000001` |
| status | string | One of `pending`, `retrying`, `delivered`, `dead_lettered` |
| attempts | number | Number of transport attempts made so far |
| next_attempt_at | number | Earliest epoch second for the next attempt |
| processed | number | Due deliveries attempted during a tick |
| delivered | number | Deliveries that reached a 2xx response |
| retried | number | Retryable failures deferred to a later timestamp |
| dead_lettered | number | Deliveries abandoned after permanent or final failure |
| remaining | number | Deliveries still queued after an operation |
| healthy | boolean | True when running, not saturated and within error tolerance |
| ready | boolean | True when running and queue capacity remains |
| diagnostics | list | Structured diagnostic mappings for failed attempts |

## Capabilities

### enqueue_delivery

Validate endpoint, event, payload and optional idempotency key, then append a
new pending delivery to the queue with `attempts == 0` and `next_attempt_at`
equal to the current clock reading. A repeated idempotency key returns the
existing delivery without creating a second queue entry. Enqueueing requires
the `running` state, a non-full queue and a valid clock.

### process_deliveries

Read the clock once, walk queued deliveries in enqueue order and attempt up to
`limit` deliveries whose `next_attempt_at` is due. A 2xx response marks the
delivery `delivered`; a retryable failure either schedules exponential backoff
or dead-letters the delivery when `max_attempts` is reached; a permanent
failure dead-letters immediately. The tick returns a `ProcessReport` mapping
with per-status counts and diagnostics.

### delivery_health

Return a point-in-time health mapping with lifecycle state, liveness,
readiness, queue depth, capacity, status counts, success ratio and the count of
diagnostics. A service is healthy while running unless it is saturated by
repeated dead letters or an exhausted queue; readiness additionally requires
free queue capacity.

### drain_deliveries

Stop accepting new deliveries, transition through `draining`, and finish every
queued delivery by attempting it immediately regardless of backoff timestamps
until the queue is empty or the attempt cap is reached. Then transition to
`stopped` and return a cached summary; repeated calls return the same summary
without touching the transport again.

## Rules

- Endpoints must be absolute `http` or `https` URLs with a host, at most 2048
  characters, no whitespace, control characters or embedded credentials.
- Event names match `^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$` and are at most 128
  characters long.
- Payloads must be JSON-serialisable mappings with string keys and finite
  numbers; `NaN` and infinity are rejected with `ValueError`.
- Idempotency keys are trimmed strings of 1 to 128 characters; a duplicate key
  returns the original delivery record and does not consume queue capacity.
- `limit` must be a positive integer; booleans, floats and strings are rejected.
- A 2xx status code is success; 408, 425, 429 and 5xx are retryable; all other
  status codes are permanent failures.
- A transport exception is treated as a retryable failure whose diagnostic
  records the exception class name.
- Retry delays are `min(max_delay, base_delay * multiplier ** (attempt - 1))`.
- Once `max_attempts` is reached, the next retryable failure dead-letters the
  delivery; permanent failures dead-letter on the first attempt.
- Delivery order within a tick is enqueue order; skipped future deliveries stay
  queued in their original relative order.
- The queue is bounded by `max_queue_size`; enqueueing beyond capacity raises
  `RuntimeError` without mutating existing records.
- `drain_deliveries` is idempotent and never re-attempts terminal deliveries.
- Standard library only; no network, filesystem, wall-clock, threads or timers.

## Lifecycle

| State | Meaning | Enqueue | Process | Drain |
|-------|---------|---------|---------|-------|
| `created` | Constructed, clock and transport ready | Rejected | Rejected | Allowed, stops immediately |
| `running` | Accepting and delivering webhooks | Allowed | Allowed | Transitions to stopped |
| `draining` | Transient internal drain state | Rejected | Rejected | Not observable between calls |
| `stopped` | Terminal state after drain | Rejected | Rejected | Returns cached summary |

Call `start()` to move from `created` to `running`. Calling `start()` while
already running is a no-op that returns the current health snapshot. Calling it
on a stopped service raises `RuntimeError`; starting a fresh instance is the
only supported restart path.

## Health and Readiness

`delivery_health()` reports `healthy` as true when the service is running, its
queue is below capacity, and dead-lettered deliveries do not exceed 25% of all
created deliveries once at least four deliveries exist. `ready` is true only
while running with remaining queue capacity. Counters are monotonic for the
lifetime of the instance: `created_total`, `delivered_total`,
`dead_lettered_total`, `retried_total` and `attempts_total` never reset except
by constructing a new service.

## Shutdown and Drain

`drain_deliveries()` is the graceful stop primitive. It refuses nothing: a
created service transitions straight to stopped with zero deliveries, while a
running service switches to draining, closes the queue to new work, then
attempts every queued delivery immediately with the same retry policy until
each reaches `delivered` or `dead_lettered`. The final summary contains the
processed count, terminal counts, remaining queue depth, diagnostics and the
final health snapshot.

## Workflow

```mermaid
flowchart TD
    A[created] -->|start| B[running]
    B -->|enqueue_delivery| C[pending delivery queued]
    C -->|process_deliveries due| D[transport send attempt]
    D -->|2xx| E[delivered and removed from queue]
    D -->|retryable and attempts left| F[retrying with backoff next_attempt_at]
    F -->|clock reaches next_attempt_at| D
    D -->|permanent or attempts exhausted| G[dead_lettered with diagnostic]
    B -->|drain_deliveries| H[draining]
    H --> D
    E --> I[stopped with cached summary]
    G --> I
```

## Python

```python
"""Deterministic webhook delivery service with retries and drain semantics."""

from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple
from urllib.parse import urlsplit

__all__ = [
    "CREATED",
    "RUNNING",
    "DRAINING",
    "STOPPED",
    "PENDING",
    "RETRYING",
    "DELIVERED",
    "DEAD_LETTERED",
    "Diagnostic",
    "RetryPolicy",
    "DeliveryRecord",
    "ProcessReport",
    "WebhookTransport",
    "InMemoryWebhookTransport",
    "WebhookDeliveryService",
    "enqueue_delivery",
    "process_deliveries",
    "delivery_health",
    "drain_deliveries",
]

CREATED = "created"
RUNNING = "running"
DRAINING = "draining"
STOPPED = "stopped"

PENDING = "pending"
RETRYING = "retrying"
DELIVERED = "delivered"
DEAD_LETTERED = "dead_lettered"

EVENT_RE = re.compile(r"^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$")
RETRYABLE_STATUS = frozenset({408, 425, 429})
MAX_ENDPOINT_LENGTH = 2048
MAX_EVENT_LENGTH = 128


def _require_int(value: Any, label: str, minimum: int = 0) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if value < minimum:
        raise ValueError(f"{label} must be at least {minimum}")
    return value


def _require_finite(value: Any, label: str, positive: bool = False) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f"{label} must be finite")
    if positive and number <= 0:
        raise ValueError(f"{label} must be positive")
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


def _validate_endpoint(endpoint: Any) -> str:
    if not isinstance(endpoint, str):
        raise TypeError("endpoint must be a string")
    if not endpoint or len(endpoint) > MAX_ENDPOINT_LENGTH:
        raise ValueError("endpoint must be 1 to 2048 characters")
    if any(ord(ch) < 33 for ch in endpoint):
        raise ValueError("endpoint must not contain whitespace or control characters")
    parts = urlsplit(endpoint)
    if parts.scheme not in ("http", "https"):
        raise ValueError("endpoint scheme must be http or https")
    if not parts.hostname:
        raise ValueError("endpoint requires a host")
    if parts.username is not None or parts.password is not None:
        raise ValueError("endpoint must not embed credentials")
    if parts.fragment:
        raise ValueError("endpoint must not contain a fragment")
    return endpoint


def _validate_event(event: Any) -> str:
    if not isinstance(event, str):
        raise TypeError("event must be a string")
    if not event or len(event) > MAX_EVENT_LENGTH or not EVENT_RE.match(event):
        raise ValueError("event must be a lowercase dotted identifier")
    return event


def _normalize_payload(payload: Any) -> Dict[str, Any]:
    if payload is None:
        return {}
    if not isinstance(payload, Mapping):
        raise TypeError("payload must be a mapping")
    for key in payload:
        if not isinstance(key, str):
            raise TypeError("payload keys must be strings")
    try:
        encoded = json.dumps(payload, sort_keys=True, allow_nan=False)
        decoded = json.loads(encoded)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"payload must be JSON-serialisable: {exc}") from exc
    if not isinstance(decoded, dict):
        raise ValueError("payload must serialise to an object")
    return decoded


def _canonical_digest(payload: Mapping[str, Any]) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted for failed delivery attempts."""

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
class RetryPolicy:
    """Bounds for exponential webhook delivery retries."""

    max_attempts: int = 3
    base_delay: float = 1.0
    max_delay: float = 60.0
    multiplier: float = 2.0

    def __post_init__(self) -> None:
        attempts = _require_int(self.max_attempts, "max_attempts", 1)
        if attempts > 10:
            raise ValueError("max_attempts must not exceed 10")
        base = _require_finite(self.base_delay, "base_delay", positive=True)
        cap = _require_finite(self.max_delay, "max_delay", positive=True)
        factor = _require_finite(self.multiplier, "multiplier", positive=True)
        if cap < base:
            raise ValueError("max_delay must be at least base_delay")
        if factor < 1.0:
            raise ValueError("multiplier must be at least 1.0")

    def delay_for(self, attempt: int) -> float:
        """Return the backoff delay after a failed 1-based attempt number."""
        number = _require_int(attempt, "attempt", 1)
        delay = self.base_delay * (self.multiplier ** (number - 1))
        return min(self.max_delay, delay)


@dataclass
class DeliveryRecord:
    """Mutable delivery state tracked by the service."""

    delivery_id: str
    endpoint: str
    event: str
    payload: Dict[str, Any]
    idempotency_key: Optional[str]
    created_at: float
    next_attempt_at: float
    attempts: int = 0
    status: str = PENDING
    last_status_code: Optional[int] = None
    last_error: Optional[str] = None
    delivered_at: Optional[float] = None

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly snapshot without shared mutable payload."""
        return {
            "delivery_id": self.delivery_id,
            "endpoint": self.endpoint,
            "event": self.event,
            "payload": json.loads(json.dumps(self.payload, sort_keys=True)),
            "payload_digest": _canonical_digest(self.payload),
            "idempotency_key": self.idempotency_key,
            "created_at": self.created_at,
            "next_attempt_at": self.next_attempt_at,
            "attempts": self.attempts,
            "status": self.status,
            "last_status_code": self.last_status_code,
            "last_error": self.last_error,
            "delivered_at": self.delivered_at,
        }


@dataclass(frozen=True)
class ProcessReport:
    """Outcome of one process_deliveries tick or drain call."""

    processed: int
    delivered: int
    retried: int
    dead_lettered: int
    skipped_not_due: int
    remaining: int
    state: str
    diagnostics: Tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly report mapping."""
        return {
            "processed": self.processed,
            "delivered": self.delivered,
            "retried": self.retried,
            "dead_lettered": self.dead_lettered,
            "skipped_not_due": self.skipped_not_due,
            "remaining": self.remaining,
            "state": self.state,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


class WebhookTransport:
    """Protocol a real webhook adapter must satisfy."""

    def send(
        self,
        delivery_id: str,
        endpoint: str,
        event: str,
        payload: Mapping[str, Any],
        attempt: int,
    ) -> int:
        """Attempt one delivery and return an HTTP status code."""
        raise NotImplementedError


class InMemoryWebhookTransport(WebhookTransport):
    """Scripted deterministic transport stub with an audit log."""

    def __init__(self, default_status: int = 200) -> None:
        self.default_status = self._validate_status(default_status)
        self._scripted: Dict[str, List[int]] = {}
        self.audit: List[Dict[str, Any]] = []

    @staticmethod
    def _validate_status(status: Any) -> int:
        if isinstance(status, bool) or not isinstance(status, int):
            raise TypeError("status code must be an integer")
        if status == 0:
            return status
        if not 100 <= status <= 599:
            raise ValueError("status code must be 0 or between 100 and 599")
        return status

    def queue(self, endpoint: str, *codes: int) -> None:
        """Append scripted status codes for an endpoint in call order."""
        target = _validate_endpoint(endpoint)
        for code in codes:
            self._scripted.setdefault(target, []).append(self._validate_status(code))

    def send(
        self,
        delivery_id: str,
        endpoint: str,
        event: str,
        payload: Mapping[str, Any],
        attempt: int,
    ) -> int:
        """Consume one scripted code or the default, recording the attempt."""
        codes = self._scripted.get(endpoint)
        if codes:
            status = codes.pop(0)
        else:
            status = self.default_status
        self.audit.append(
            {
                "delivery_id": delivery_id,
                "endpoint": endpoint,
                "event": event,
                "attempt": attempt,
                "status_code": status,
                "payload_digest": _canonical_digest(payload),
            }
        )
        if status == 0:
            raise ConnectionError("simulated transport failure")
        return status


class WebhookDeliveryService:
    """In-memory webhook delivery queue with retries and graceful drain."""

    name = "webhook-delivery"

    def __init__(
        self,
        transport: WebhookTransport,
        clock: Callable[[], float],
        retry_policy: Optional[RetryPolicy] = None,
        max_queue_size: int = 1000,
    ) -> None:
        if not isinstance(transport, WebhookTransport):
            raise TypeError("transport must be a WebhookTransport")
        if not callable(clock):
            raise TypeError("clock must be callable")
        policy = RetryPolicy() if retry_policy is None else retry_policy
        if not isinstance(policy, RetryPolicy):
            raise TypeError("retry_policy must be a RetryPolicy")
        capacity = _require_int(max_queue_size, "max_queue_size", 1)
        self.transport = transport
        self.clock = clock
        self.retry_policy = policy
        self.max_queue_size = capacity
        self.state = CREATED
        self._queue: List[str] = []
        self._records: Dict[str, DeliveryRecord] = {}
        self._idempotency: Dict[str, str] = {}
        self._sequence = 0
        self._diagnostics: List[Diagnostic] = []
        self._last_drain: Optional[Dict[str, Any]] = None
        self.attempts_total = 0
        self.retried_total = 0
        self.delivered_total = 0
        self.dead_lettered_total = 0

    def start(self) -> Dict[str, Any]:
        """Transition from created to running; running start is idempotent."""
        if self.state == STOPPED:
            raise RuntimeError("service cannot be restarted once stopped")
        if self.state == CREATED:
            self.state = RUNNING
        return self.delivery_health()

    def _require_running(self, action: str) -> None:
        if self.state != RUNNING:
            raise RuntimeError(f"cannot {action} while {self.state}")

    def enqueue_delivery(
        self,
        endpoint: str,
        event: str,
        payload: Optional[Mapping[str, Any]] = None,
        idempotency_key: Optional[str] = None,
    ) -> DeliveryRecord:
        """Enqueue one delivery and return its record."""
        self._require_running("enqueue delivery")
        validated_endpoint = _validate_endpoint(endpoint)
        validated_event = _validate_event(event)
        normalized_payload = _normalize_payload(payload)
        key: Optional[str] = None
        if idempotency_key is not None:
            if not isinstance(idempotency_key, str):
                raise TypeError("idempotency_key must be a string")
            key = idempotency_key.strip()
            if not 1 <= len(key) <= 128:
                raise ValueError("idempotency_key must be 1 to 128 characters")
            if key in self._idempotency:
                return self._records[self._idempotency[key]]
        if len(self._queue) >= self.max_queue_size:
            raise RuntimeError("delivery queue is full")
        now = _read_clock(self.clock)
        self._sequence += 1
        delivery_id = f"dlv-{self._sequence:06d}"
        record = DeliveryRecord(
            delivery_id=delivery_id,
            endpoint=validated_endpoint,
            event=validated_event,
            payload=normalized_payload,
            idempotency_key=key,
            created_at=now,
            next_attempt_at=now,
        )
        self._records[delivery_id] = record
        self._queue.append(delivery_id)
        if key is not None:
            self._idempotency[key] = delivery_id
        return record

    def _attempt(self, record: DeliveryRecord, now: float) -> str:
        record.attempts += 1
        self.attempts_total += 1
        try:
            raw = self.transport.send(
                record.delivery_id,
                record.endpoint,
                record.event,
                record.payload,
                record.attempts,
            )
            if isinstance(raw, bool) or not isinstance(raw, int):
                raise TypeError("transport returned a non-integer status")
            if not 100 <= raw <= 599:
                raise ValueError("transport returned an out-of-range status")
            status_code: Optional[int] = raw
            error_name: Optional[str] = None
        except Exception as exc:
            status_code = None
            error_name = type(exc).__name__
        record.last_status_code = status_code
        if status_code is not None and 200 <= status_code <= 299:
            record.status = DELIVERED
            record.last_error = None
            record.delivered_at = now
            self.delivered_total += 1
            self._diagnostics.append(
                Diagnostic(
                    code="webhook.delivered",
                    severity="info",
                    message="delivery succeeded",
                    details=(
                        ("delivery_id", record.delivery_id),
                        ("attempts", record.attempts),
                        ("status_code", status_code),
                    ),
                )
            )
            return DELIVERED
        retryable = status_code is None or status_code in RETRYABLE_STATUS or status_code >= 500
        record.last_error = error_name if status_code is None else f"HTTP {status_code}"
        if retryable and record.attempts < self.retry_policy.max_attempts:
            record.status = RETRYING
            delay = self.retry_policy.delay_for(record.attempts)
            record.next_attempt_at = now + delay
            self.retried_total += 1
            self._diagnostics.append(
                Diagnostic(
                    code="webhook.retry_scheduled",
                    severity="warning",
                    message="delivery failed and will be retried",
                    details=(
                        ("delivery_id", record.delivery_id),
                        ("attempts", record.attempts),
                        ("error", record.last_error),
                        ("next_attempt_at", record.next_attempt_at),
                    ),
                )
            )
            return RETRYING
        record.status = DEAD_LETTERED
        self.dead_lettered_total += 1
        self._diagnostics.append(
            Diagnostic(
                code="webhook.dead_lettered",
                severity="error",
                message="delivery abandoned after failure",
                details=(
                    ("delivery_id", record.delivery_id),
                    ("attempts", record.attempts),
                    ("error", record.last_error),
                    ("retryable", retryable),
                ),
            )
        )
        return DEAD_LETTERED

    def _process(self, limit: int, ignore_schedule: bool) -> ProcessReport:
        now = _read_clock(self.clock)
        processed = delivered = retried = dead = skipped = 0
        tick_diagnostics: List[Diagnostic] = []
        kept: List[str] = []
        attempted_ids: set[str] = set()
        for delivery_id in self._queue:
            record = self._records[delivery_id]
            due = ignore_schedule or record.next_attempt_at <= now
            if processed >= limit or not due:
                kept.append(delivery_id)
                if not due:
                    skipped += 1
                continue
            before = len(self._diagnostics)
            outcome = self._attempt(record, now)
            tick_diagnostics.extend(self._diagnostics[before:])
            attempted_ids.add(delivery_id)
            processed += 1
            if outcome == DELIVERED:
                delivered += 1
            elif outcome == RETRYING:
                retried += 1
                kept.append(delivery_id)
            else:
                dead += 1
        self._queue = kept
        return ProcessReport(
            processed=processed,
            delivered=delivered,
            retried=retried,
            dead_lettered=dead,
            skipped_not_due=skipped,
            remaining=len(self._queue),
            state=self.state,
            diagnostics=tuple(tick_diagnostics),
        )

    def process_deliveries(self, limit: int = 25) -> ProcessReport:
        """Attempt up to limit due deliveries in enqueue order."""
        self._require_running("process deliveries")
        count = _require_int(limit, "limit", 1)
        return self._process(count, ignore_schedule=False)

    def delivery_health(self) -> Dict[str, Any]:
        """Return a health, readiness and backlog snapshot."""
        counts = {
            PENDING: 0,
            RETRYING: 0,
            DELIVERED: 0,
            DEAD_LETTERED: 0,
        }
        for record in self._records.values():
            counts[record.status] = counts.get(record.status, 0) + 1
        total = len(self._records)
        dead_ratio = (counts[DEAD_LETTERED] / total) if total else 0.0
        saturated = total >= 4 and dead_ratio > 0.25
        healthy = self.state == RUNNING and not saturated
        ready = self.state == RUNNING and len(self._queue) < self.max_queue_size
        return {
            "service": self.name,
            "state": self.state,
            "healthy": healthy,
            "ready": ready,
            "alive": self.state != STOPPED,
            "queue_depth": len(self._queue),
            "capacity": self.max_queue_size,
            "created_total": total,
            "pending_total": counts[PENDING],
            "retrying_total": counts[RETRYING],
            "delivered_total": self.delivered_total,
            "dead_lettered_total": self.dead_lettered_total,
            "retried_total": self.retried_total,
            "attempts_total": self.attempts_total,
            "dead_letter_ratio": dead_ratio,
            "diagnostics": len(self._diagnostics),
        }

    def drain_deliveries(self, max_attempts: int = 1000) -> Dict[str, Any]:
        """Stop intake and finish every queued delivery immediately."""
        if self.state == STOPPED and self._last_drain is not None:
            return {
                key: (list(value) if isinstance(value, list) else value)
                for key, value in self._last_drain.items()
            }
        budget = _require_int(max_attempts, "max_attempts", 1)
        self.state = DRAINING
        total_processed = total_delivered = total_retried = total_dead = 0
        drain_diagnostics: List[Diagnostic] = []
        remaining_budget = budget
        while self._queue and remaining_budget > 0:
            report = self._process(
                min(remaining_budget, len(self._queue)), ignore_schedule=True
            )
            if report.processed == 0:
                break
            total_processed += report.processed
            total_delivered += report.delivered
            total_retried += report.retried
            total_dead += report.dead_lettered
            drain_diagnostics.extend(report.diagnostics)
            remaining_budget -= report.processed
        self.state = STOPPED
        summary = {
            "state": self.state,
            "processed": total_processed,
            "delivered": total_delivered,
            "retried": total_retried,
            "dead_lettered": total_dead,
            "remaining": len(self._queue),
            "diagnostics": [item.to_dict() for item in drain_diagnostics],
            "health": self.delivery_health(),
        }
        self._last_drain = summary
        return {
            key: (list(value) if isinstance(value, list) else value)
            for key, value in summary.items()
        }

    def delivery(self, delivery_id: str) -> DeliveryRecord:
        """Return a tracked delivery record by id."""
        if not isinstance(delivery_id, str):
            raise TypeError("delivery_id must be a string")
        if delivery_id not in self._records:
            raise KeyError(delivery_id)
        return self._records[delivery_id]

    def diagnostic_records(self) -> List[Dict[str, Any]]:
        """Return every diagnostic as a JSON-friendly mapping."""
        return [item.to_dict() for item in self._diagnostics]


def _require_service(service: Any) -> WebhookDeliveryService:
    if not isinstance(service, WebhookDeliveryService):
        raise TypeError("service must be a WebhookDeliveryService")
    return service


def enqueue_delivery(
    service: WebhookDeliveryService,
    endpoint: str,
    event: str,
    payload: Optional[Mapping[str, Any]] = None,
    idempotency_key: Optional[str] = None,
) -> DeliveryRecord:
    """Capability wrapper: enqueue one webhook delivery."""
    return _require_service(service).enqueue_delivery(
        endpoint, event, payload, idempotency_key
    )


def process_deliveries(
    service: WebhookDeliveryService, limit: int = 25
) -> ProcessReport:
    """Capability wrapper: process due webhook deliveries."""
    return _require_service(service).process_deliveries(limit)


def delivery_health(service: WebhookDeliveryService) -> Dict[str, Any]:
    """Capability wrapper: return webhook service health."""
    return _require_service(service).delivery_health()


def drain_deliveries(
    service: WebhookDeliveryService, max_attempts: int = 1000
) -> Dict[str, Any]:
    """Capability wrapper: drain and stop webhook deliveries."""
    return _require_service(service).drain_deliveries(max_attempts)
```

## Tests

### Input

```yaml
endpoint: https://hooks.example.test/orders
event: order.created
payload: {order_id: 42, total: 19.5}
retry_policy: {max_attempts: 3, base_delay: 10, max_delay: 60, multiplier: 2}
```

### Expected

```yaml
first_attempt: 503
second_attempt: 200
state_after_drain: stopped
delivered: 1
```

```python
class FixedClock:
    def __init__(self, start: float = 1000.0) -> None:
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


def make_service(policy=None, default_status=200, capacity=10):
    clock = FixedClock()
    transport = InMemoryWebhookTransport(default_status)
    service = WebhookDeliveryService(
        transport, clock, retry_policy=policy, max_queue_size=capacity
    )
    return service, transport, clock


ENDPOINT = "https://hooks.example.test/orders"


def test_enqueue_requires_running_and_validates_inputs():
    service, transport, clock = make_service()
    expect_error(RuntimeError, lambda: enqueue_delivery(service, ENDPOINT, "order.created"))
    service.start()
    record = enqueue_delivery(service, ENDPOINT, "order.created", {"order_id": 42})
    assert record.delivery_id == "dlv-000001"
    assert record.status == "pending"
    assert record.created_at == 1000.0
    assert record.payload == {"order_id": 42}
    assert clock.reads == 1
    expect_error(ValueError, lambda: enqueue_delivery(service, "ftp://x.test/hook", "order.created"))
    expect_error(ValueError, lambda: enqueue_delivery(service, "https://u:p@x.test/hook", "order.created"))
    expect_error(ValueError, lambda: enqueue_delivery(service, ENDPOINT, "Bad Event"))
    expect_error(TypeError, lambda: enqueue_delivery(service, ENDPOINT, "order.created", []))
    expect_error(ValueError, lambda: enqueue_delivery(service, ENDPOINT, "order.created", {"x": float("nan")}))
    expect_error(TypeError, lambda: enqueue_delivery(service, ENDPOINT, "order.created", {"x": 1}, 5))
    expect_error(ValueError, lambda: enqueue_delivery(service, ENDPOINT, "order.created", {}, "   "))
    assert service.delivery_health()["created_total"] == 1


def test_idempotent_enqueue_returns_existing_delivery():
    service, transport, clock = make_service()
    service.start()
    first = enqueue_delivery(service, ENDPOINT, "order.created", {"id": 1}, "key-1")
    second = enqueue_delivery(service, ENDPOINT, "order.created", {"id": 2}, " key-1 ")
    assert first is second
    assert service.delivery_health()["queue_depth"] == 1
    assert clock.reads == 1


def test_retry_flow_schedules_then_delivers():
    policy = RetryPolicy(max_attempts=3, base_delay=10.0, max_delay=60.0, multiplier=2.0)
    service, transport, clock = make_service(policy)
    transport.queue(ENDPOINT, 503, 200)
    service.start()
    record = enqueue_delivery(service, ENDPOINT, "order.created", {"id": 1})
    first = process_deliveries(service, limit=5)
    assert first.processed == 1 and first.retried == 1
    assert record.status == "retrying"
    assert record.attempts == 1
    assert record.next_attempt_at == 1010.0
    assert first.diagnostics[0].code == "webhook.retry_scheduled"
    clock.now = 1005.0
    early = process_deliveries(service, limit=5)
    assert early.processed == 0 and early.skipped_not_due == 1
    clock.now = 1010.0
    second = process_deliveries(service, limit=5)
    assert second.processed == 1 and second.delivered == 1
    assert record.status == "delivered"
    assert record.delivered_at == 1010.0
    assert service.delivery_health()["healthy"] is True


def test_permanent_failure_dead_letters_immediately():
    service, transport, clock = make_service()
    transport.queue(ENDPOINT, 400)
    service.start()
    record = enqueue_delivery(service, ENDPOINT, "order.created")
    report = process_deliveries(service)
    assert report.dead_lettered == 1 and report.retried == 0
    assert record.status == "dead_lettered"
    assert record.attempts == 1
    assert report.diagnostics[0].code == "webhook.dead_lettered"
    assert service.delivery_health()["queue_depth"] == 0


def test_retryable_failure_exhausts_attempts():
    policy = RetryPolicy(max_attempts=2, base_delay=5.0, max_delay=20.0, multiplier=2.0)
    service, transport, clock = make_service(policy)
    transport.queue(ENDPOINT, 429, 500)
    service.start()
    record = enqueue_delivery(service, ENDPOINT, "order.created")
    process_deliveries(service)
    assert record.status == "retrying" and record.next_attempt_at == 1005.0
    clock.now = 1005.0
    report = process_deliveries(service)
    assert report.dead_lettered == 1 and record.status == "dead_lettered"
    assert record.attempts == 2 and record.last_error == "HTTP 500"


def test_transport_exception_and_invalid_response_are_retryable():
    service, transport, clock = make_service()
    transport.queue(ENDPOINT, 0)
    service.start()
    record = enqueue_delivery(service, ENDPOINT, "order.created")
    report = process_deliveries(service)
    assert report.retried == 1 and record.last_error == "ConnectionError"

    class BadTransport(WebhookTransport):
        def send(self, delivery_id, endpoint, event, payload, attempt):
            return "200"

    clock2 = FixedClock()
    other = WebhookDeliveryService(BadTransport(), clock2)
    other.start()
    bad_record = other.enqueue_delivery(ENDPOINT, "order.created")
    other_report = other.process_deliveries()
    assert other_report.retried == 1
    assert bad_record.last_error == "TypeError"
    assert other_report.diagnostics[0].details[-1][1] == 1001.0


def test_drain_finishes_retries_and_is_idempotent():
    policy = RetryPolicy(max_attempts=4, base_delay=10.0, max_delay=60.0, multiplier=2.0)
    service, transport, clock = make_service(policy)
    transport.queue(ENDPOINT, 503, 429, 200)
    service.start()
    first = enqueue_delivery(service, ENDPOINT, "order.created", {"id": 1})
    second = enqueue_delivery(service, ENDPOINT, "order.created", {"id": 2})
    summary = drain_deliveries(service)
    assert summary["state"] == "stopped"
    assert summary["processed"] == 4
    assert summary["delivered"] == 2
    assert summary["remaining"] == 0
    assert first.status == "delivered" and second.status == "delivered"
    assert service.delivery_health()["alive"] is False
    audit_len = len(transport.audit)
    again = drain_deliveries(service)
    assert again["processed"] == summary["processed"]
    assert len(transport.audit) == audit_len
    expect_error(RuntimeError, lambda: enqueue_delivery(service, ENDPOINT, "order.created"))
    expect_error(RuntimeError, service.start)
    expect_error(RuntimeError, service.process_deliveries)


def test_queue_capacity_and_health_degradation():
    service, transport, clock = make_service(capacity=2)
    service.start()
    enqueue_delivery(service, ENDPOINT, "order.created", {"id": 1})
    enqueue_delivery(service, ENDPOINT, "order.created", {"id": 2})
    assert service.delivery_health()["ready"] is False
    expect_error(RuntimeError, lambda: enqueue_delivery(service, ENDPOINT, "order.created"))
    for code in (400, 400, 400):
        transport.queue(ENDPOINT, code)
    enqueue_service, transport2, _ = make_service(capacity=10)
    transport2.queue(ENDPOINT, 400, 400, 400)
    enqueue_service.start()
    for index in range(4):
        enqueue_service.enqueue_delivery(ENDPOINT, "order.created", {"id": index})
    enqueue_service.process_deliveries(limit=10)
    health = enqueue_service.delivery_health()
    assert health["dead_lettered_total"] >= 3
    assert health["healthy"] is False


def test_retry_policy_and_constructor_validation():
    assert RetryPolicy().delay_for(1) == 1.0
    assert RetryPolicy().delay_for(3) == 4.0
    assert RetryPolicy(max_attempts=4, base_delay=10, max_delay=30).delay_for(5) == 30.0
    expect_error(ValueError, lambda: RetryPolicy(max_attempts=0))
    expect_error(ValueError, lambda: RetryPolicy(max_attempts=11))
    expect_error(TypeError, lambda: RetryPolicy(max_attempts=True))
    expect_error(ValueError, lambda: RetryPolicy(base_delay=0))
    expect_error(ValueError, lambda: RetryPolicy(base_delay=10, max_delay=5))
    expect_error(ValueError, lambda: RetryPolicy(multiplier=0.5))
    expect_error(ValueError, lambda: RetryPolicy(base_delay=float("inf")))
    clock = FixedClock()
    transport = InMemoryWebhookTransport()
    expect_error(TypeError, lambda: WebhookDeliveryService(object(), clock))
    expect_error(TypeError, lambda: WebhookDeliveryService(transport, "clock"))
    expect_error(TypeError, lambda: WebhookDeliveryService(transport, clock, object()))
    expect_error(ValueError, lambda: WebhookDeliveryService(transport, clock, max_queue_size=0))
    expect_error(ValueError, lambda: InMemoryWebhookTransport(700))
    expect_error(ValueError, lambda: transport.queue("http://x.test", 99))


def test_created_service_drains_empty_and_clock_errors():
    service, transport, clock = make_service()
    summary = drain_deliveries(service)
    assert summary["state"] == "stopped" and summary["processed"] == 0
    assert summary["remaining"] == 0
    assert transport.audit == []
    clock2 = FixedClock(float("nan"))
    transport2 = InMemoryWebhookTransport()
    broken = WebhookDeliveryService(transport2, clock2)
    broken.start()
    expect_error(ValueError, lambda: broken.enqueue_delivery(ENDPOINT, "order.created"))
    assert broken.delivery_health()["created_total"] == 0
    good, _, _ = make_service()
    good.start()
    expect_error(TypeError, lambda: delivery_health(object()))
    expect_error(TypeError, lambda: enqueue_delivery(object(), ENDPOINT, "order.created"))
    expect_error(TypeError, lambda: process_deliveries(object()))
    expect_error(TypeError, lambda: drain_deliveries(object()))
    expect_error(ValueError, lambda: good.process_deliveries(limit=0))
    expect_error(KeyError, lambda: good.delivery("missing"))
```

## Examples

### Successful delivery with payload digest audit

```python
class ExampleClock:
    def __init__(self, now: float = 2000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


ENDPOINT = "https://hooks.example.test/orders"
example_clock = ExampleClock(2000.0)
transport = InMemoryWebhookTransport()
transport.queue(ENDPOINT, 200)
service = WebhookDeliveryService(transport, example_clock)
service.start()
record = enqueue_delivery(
    service,
    ENDPOINT,
    "order.created",
    {"order_id": 42, "total": 19.5},
    idempotency_key="order-42",
)
report = process_deliveries(service, limit=10)
print("enqueued:", record.delivery_id, record.status)
print("tick:", report.to_dict())
print("audit:", transport.audit)
print("health:", delivery_health(service))
```

### Retry with backoff then drain remaining backlog

```python
ENDPOINT = "https://hooks.example.test/orders"
example_clock = ExampleClock(3000.0)
policy = RetryPolicy(max_attempts=4, base_delay=5.0, max_delay=30.0, multiplier=2.0)
transport = InMemoryWebhookTransport()
transport.queue(ENDPOINT, 503, 200, 429, 200)
service = WebhookDeliveryService(transport, example_clock, retry_policy=policy)
service.start()
first = enqueue_delivery(service, ENDPOINT, "order.created", {"order_id": 1})
second = enqueue_delivery(service, ENDPOINT, "order.created", {"order_id": 2})
initial = process_deliveries(service, limit=1)
print("first tick retried:", initial.retried, "next at", first.next_attempt_at)
example_clock.now = first.next_attempt_at
print("second tick:", process_deliveries(service, limit=10).to_dict())
summary = drain_deliveries(service)
print("drained:", summary["state"], summary["delivered"], "delivered", summary["remaining"], "remaining")
print("statuses:", first.status, second.status)
```

### Validation rejects unsafe endpoints and payloads

```python
ENDPOINT = "https://hooks.example.test/orders"
service = WebhookDeliveryService(InMemoryWebhookTransport(), ExampleClock())
service.start()
attempts = (
    ("credentials", lambda: service.enqueue_delivery("https://u:p@x.test/hook", "order.created")),
    ("scheme", lambda: service.enqueue_delivery("ftp://x.test/hook", "order.created")),
    ("event", lambda: service.enqueue_delivery(ENDPOINT, "Order Created")),
    ("payload", lambda: service.enqueue_delivery(ENDPOINT, "order.created", {"n": float("inf")})),
)
for label, attempt in attempts:
    try:
        attempt()
    except (TypeError, ValueError) as exc:
        print(f"{label} rejected: {type(exc).__name__}")
print("queue depth:", service.delivery_health()["queue_depth"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-webhook-service`, four declared capabilities |
| Lifecycle state machine | Conformant | `created`, `running`, `draining`, `stopped` enforced and tested |
| Bounded queue | Conformant | Capacity limit and readiness transition tested |
| Idempotent enqueue | Conformant | Duplicate key returns the same record and consumes no capacity |
| Retry with exponential backoff | Conformant | Scheduled timestamp, early tick skip and exhaustion tested |
| Permanent failure handling | Conformant | 4xx dead-letters on first attempt with diagnostic |
| Transport failure isolation | Conformant | Exception and invalid response become retryable diagnostics |
| Graceful drain and idempotence | Conformant | Drain finishes retries, caches summary, does not re-send |
| Injected clock and audit | Conformant | Fixed clock, exact timestamps, digest-stamped transport audit |
| No external side effects | Conformant | Standard library only; audit and transport stay in memory |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid endpoint, event, payload or idempotency key | Raises `TypeError` or `ValueError` before queue mutation | Correct the request |
| Enqueue before `start()` | Raises `RuntimeError` | Start the service first |
| Enqueue after drain or stop | Raises `RuntimeError` | Create a new service instance |
| Queue at capacity | Raises `RuntimeError`; existing records intact | Process or drain before enqueueing |
| Process while not running | Raises `RuntimeError` | Start a running service |
| Transport returns 2xx | Delivery marked `delivered` and removed from queue | None |
| Transport raises or returns invalid status | Recorded as retryable error with exception class diagnostic | Inspect diagnostic and retry schedule |
| Retryable status with attempts remaining | Delivery moves to `retrying` with backoff timestamp | Advance clock to `next_attempt_at` |
| Retryable failure at attempt cap | Delivery moves to `dead_lettered` with error diagnostic | Inspect dead letter and requeue via new delivery |
| Permanent 4xx response | Delivery moves to `dead_lettered` immediately | Fix endpoint or payload and enqueue again |
| Non-finite clock reading | Raises `ValueError` before attempts or enqueue | Inject a finite clock |
| Drain attempt cap reached | Remaining deliveries stay queued in summary; state stopped | Inspect remaining count and create new service |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `RetryPolicy` | `RetryPolicy(max_attempts=3, base_delay=1.0, max_delay=60.0, multiplier=2.0)` | Validated policy |
| `InMemoryWebhookTransport` | `InMemoryWebhookTransport(default_status=200)` | Scripted transport stub |
| `WebhookDeliveryService` | `WebhookDeliveryService(transport, clock, retry_policy=None, max_queue_size=1000)` | Service instance |
| `enqueue_delivery` | `enqueue_delivery(service, endpoint, event, payload=None, idempotency_key=None)` | `DeliveryRecord` |
| `process_deliveries` | `process_deliveries(service, limit=25)` | `ProcessReport` |
| `delivery_health` | `delivery_health(service)` | Health mapping |
| `drain_deliveries` | `drain_deliveries(service, max_attempts=1000)` | Cached drain summary |
| `delivery_health` method | `service.delivery_health()` | Health mapping |
| `delivery` | `service.delivery(delivery_id)` | Tracked `DeliveryRecord` |
| `diagnostic_records` | `service.diagnostic_records()` | JSON-friendly diagnostics |

## Related Modules

- [Worker Health Service](./service.mam) — base queue-consumer lifecycle and drain model
- [Metrics Aggregation Service](./metrics-service.mam) — telemetry rollups and flush lifecycle
- [Cron Scheduler Service](./scheduler-service.mam) — injected-clock scheduled execution
- [Session Lease Service](./session-service.mam) — time-bound lease expiry patterns
- [Service System](../system.mam) — composition root for this example folder
- [Object Bucket Resource](../../resource/modules/bucket-resource.mam) — deterministic provider stub style

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Service templates](../../../templates/service/)
- [Service example README](../README.md)
- [Service Example System](../system.mam)
