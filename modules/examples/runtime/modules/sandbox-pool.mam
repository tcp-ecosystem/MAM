---
# MAM Metadata
id: example-sandbox-pool
name: Sandbox Pool Runtime
version: 2.0.0
type: runtime

author: MAM Team

description: >
  A bounded deterministic pool of sandbox slots and leases with an injected
  clock. It models capacity, FIFO waiting and TTL expiry, issues stable slot and
  isolation identifiers, supports release, forced and graceful drain, health
  reporting and a bounded audit log, without starting any real process.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - runtime
  - sandbox
  - pool

dependencies: []

capabilities:
  - acquire_sandbox
  - release_sandbox
  - pool_status
  - drain_pool

permissions:
  filesystem:
    - read
---

# Sandbox Pool Runtime

## Purpose

A sandbox pool is the admission layer in front of execution. Before a workflow
step runs anywhere, someone has to decide which slot it may occupy, for how
long, what happens when the pool is full, and how that slot is reclaimed when a
lease expires or a job finishes. This runtime models exactly that layer.

Every slot and lease has a deterministic identity derived from the pool name,
slot index and grant generation. Capacity is strictly bounded, waiting requests
are served first-in-first-out, leases expire at a TTL boundary measured by an
injected clock, and all changes are written to a bounded audit log. The runtime
is pure in-memory data: it never starts, stops or contacts a real process.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| pool | object | Yes | A configured `SandboxPool` instance |
| owner | string | Yes | Non-empty name of the caller; control characters are rejected |
| ttl_ms | integer | No | Per-lease TTL override; defaults to the pool TTL |
| request_id | string | No | Caller-supplied idempotency-style identifier, unique per pool |
| wait | boolean | No | Queue the request when full instead of raising, defaults to `false` |
| lease_id | string | Yes | Lease returned by `acquire_sandbox` |
| reason | string | No | Non-empty release, cancellation or audit reason |
| force | boolean | No | Revoke active leases immediately during `drain_pool` |
| include_audit | boolean | No | Include the audit tail in `pool_status`, defaults to `true` |
| audit_limit | integer | No | Number of trailing audit events to include, defaults to 20 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| acquisition | object | `status` (`granted` or `queued`), `lease`, `request_id` or `position` |
| release | object | `released`, `lease_id`, `slot_id`, `promoted` lease, `state`, counts |
| status | object | `pool`, `state`, `health`, capacity counts, leases, waiters, counters, audit |
| drain | object | `state`, `forced`, `cancelled_requests`, `revoked_leases`, `status` snapshot |

## Capabilities

### acquire_sandbox

Validate the request and sweep TTL expiry at the current clock time. If the pool
is open and a slot is free, grant the lowest-index free slot and return the
lease. If the pool is full and `wait=true`, enqueue a FIFO waiter up to
`max_waiters`; otherwise raise `POOL_EXHAUSTED`.

### release_sandbox

Release an active lease by id, record how long it was held, free its slot and
promote as many FIFO waiters as there are free slots. Releasing an expired,
revoked or already released lease is a deterministic `LEASE_NOT_ACTIVE` error.

### pool_status

Sweep expiry and return a deep-copied snapshot: state, health label, capacity
and utilization, active leases sorted by slot, waiters in FIFO order with
positions, cumulative counters, earliest expiry and an optional audit tail.

### drain_pool

Stop new acquisitions, cancel every queued waiter and either revoke all active
leases (`force=true`) or let them finish naturally (`force=false`). When no
active leases remain the pool becomes `drained`; the call is idempotent.

## Execution Model

- Slots are numbered from 0 to `capacity - 1` and displayed as `slot-01`,
  `slot-02`, and so on, padded to at least two digits.
- A free slot is always the lowest-index free slot. This makes allocation
  independent of dictionary ordering and of which slot was released first.
- Waiting requests are held in one FIFO queue ordered by enqueue time. Promotion
  takes the head of the queue and gives it the lowest-index free slot.
- Each granted lease increments a single generation counter used for both the
  lease id and the isolation id. Isolation ids are unique for the lifetime of
  the pool because the generation never resets.
- TTL expiry is lazy and happens at the start of every capability call that
  reads the clock. Expired leases are swept in `(expires_at_ms, slot_index,
  lease_id)` order, then freed slots are offered to waiters in FIFO order.
- `pool_status` and `drain_pool` never start real processes and never block;
  all state transitions are synchronous and deterministic.

## Resource Limits

| Limit | Default | Enforcement |
|-------|---------|-------------|
| capacity | 2 | No more than `capacity` active leases exist; extra requests wait or fail |
| default_ttl_ms | 30000 | Leases expire when `now_ms >= acquired_at_ms + ttl_ms` |
| max_waiters | `capacity * 2` | A waiting request beyond this bound raises `QUEUE_FULL` |
| audit_capacity | 256 | Oldest audit events are dropped and counted in `audit_dropped` |
| wait queue promotion | at sweep | Each free slot promotes exactly one waiter, head first |
| Clock monotonicity | always | A clock that moves backwards raises `CLOCK_REGRESSION` |

The TTL boundary is inclusive: a lease with `expires_at_ms == now_ms` is expired
as soon as any capability reads the clock at `now_ms`. Zero and negative TTLs,
non-integer capacities and boolean values passed as integers are rejected.

## Lifecycle

1. `open` — the pool accepts acquisitions; slots are allocated and waiters are
   promoted as capacity becomes available.
2. `draining` — `drain_pool` has been called; new acquisitions raise
   `POOL_DRAINING`, queued waiters have been cancelled, and active leases may
   still be released or expire.
3. `drained` — no active leases remain after drain; new acquisitions raise
   `POOL_DRAINED`; status reports `health: drained`.
4. A lease moves `granted -> released`, `expired` or `revoked`. Terminal lease
   states are remembered so late releases return `LEASE_NOT_ACTIVE` with the
   terminal status rather than a generic unknown-lease error.

## Conformance

- Two pools created with the same name, configuration and clock history produce
  byte-for-byte equal status snapshots and identical lease identifiers.
- The number of active leases never exceeds `capacity` and the number of
  waiters never exceeds `max_waiters`.
- Every granted lease has the lowest free slot, a unique lease id and a unique
  isolation id; slot and lease ids are never recycled.
- A lease is active exactly while `now_ms < expires_at_ms`; at the boundary it
  is expired and its slot is reusable.
- No waiter is promoted while the pool is `draining` or `drained`; all waiters
  are cancelled with one audit entry each when drain begins.
- Every state mutation appends exactly one audit event with a monotonically
  increasing `seq`; `audit_count` counts appended events while `audit` keeps at
  most `audit_capacity` trailing events.
- Returned envelopes and snapshots are independent copies; mutating a snapshot
  cannot change pool state or later snapshots.
- A caller-supplied `request_id` is unique for the pool's lifetime, including
  completed requests, and duplicates raise `DUPLICATE_REQUEST`.

## Failure Modes

| Failure | Detection | Outcome |
|---------|-----------|---------|
| Invalid configuration | constructor validation | `SandboxPoolError`, code `INVALID_CONFIG` |
| Invalid owner, TTL, id or reason | argument validation | `SandboxPoolError`, code `INVALID_ARGUMENT` |
| Pool full without wait | free-slot check | `SandboxPoolError`, code `POOL_EXHAUSTED` |
| Queue full with wait | waiter count check | `SandboxPoolError`, code `QUEUE_FULL` |
| Duplicate request id | pool-lifetime id set | `SandboxPoolError`, code `DUPLICATE_REQUEST` |
| Acquire while draining | state check | `POOL_DRAINING` when draining, `POOL_DRAINED` when drained |
| Release unknown lease | lease table lookup | `UNKNOWN_LEASE` |
| Release inactive lease | terminal-state table | `LEASE_NOT_ACTIVE` with status `released`, `expired` or `revoked` |
| Clock moves backwards | monotonic guard | `CLOCK_REGRESSION`; first bad return gives `INVALID_CLOCK` |

## Quick Reference

| Function | Signature | Returns |
|----------|-----------|---------|
| `acquire_sandbox` | `acquire_sandbox(pool, owner, *, ttl_ms=None, request_id=None, wait=False)` | acquisition dict |
| `release_sandbox` | `release_sandbox(pool, lease_id, *, reason="released")` | release dict |
| `pool_status` | `pool_status(pool, *, include_audit=True, audit_limit=20)` | status snapshot |
| `drain_pool` | `drain_pool(pool, *, force=False)` | drain result dict |

Pool states: `open`, `draining`, `drained`. Health labels: `healthy`,
`saturated`, `degraded`, `draining`, `drained`. Terminal lease states:
`released`, `expired`, `revoked`.

## Rules

- Licences to run are leases, not slots: a caller holds a `lease_id` that names
  one slot and one isolation id for its TTL.
- A pool with a free slot never queues a request; `wait=true` only matters when
  the pool is full.
- Waiters are promoted in strict FIFO order and never jump the queue; priority
  is not supported in this version.
- Every call that needs time reads the injected clock exactly once and applies
  all due expiries and promotions for that timestamp before acting.
- `drain_pool` begins by cancelling queued waiters, then expires due leases, and
  never promotes a waiter after draining starts.
- Graceful drain completes automatically when the last active lease is released
  or expires; forced drain revokes leases immediately in slot order.
- Audit events and counters are append-only; counters never decrease.
- All identifiers, snapshots and ordering rules are deterministic; no random
  source, hash seed, wall clock, thread or subprocess is used.

## Workflow

```mermaid
flowchart TD
    A[acquire_sandbox] --> B[read injected clock once]
    B --> C[sweep expired leases and promote waiters]
    C --> D{pool open}
    D -->|no| E[raise POOL_DRAINING or POOL_DRAINED]
    D -->|yes| F{free slot available}
    F -->|yes| G[grant lowest free slot lease]
    F -->|no| H{wait is true}
    H -->|no| I[raise POOL_EXHAUSTED]
    H -->|yes| J{queue has room}
    J -->|no| K[raise QUEUE_FULL]
    J -->|yes| L[append FIFO waiter return queued]
    G --> M[caller runs work]
    L --> N[slot frees by release or expiry]
    M --> N
    N --> O[promote head waiter if pool open]
    O --> P[pool_status or drain_pool]
    P --> Q[drained when no leases remain]
```

## Python

```python
"""Deterministic in-memory sandbox slot pool with leases, TTL and audit."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional

POOL_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$")


class SandboxPoolError(Exception):
    """Structured pool error with a stable code and details."""

    def __init__(self, code: str, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        self.code = code
        self.message = message
        self.details: Dict[str, Any] = dict(details or {})
        super().__init__(f"{code}: {message}")

    def as_dict(self) -> Dict[str, Any]:
        return {
            "error": type(self).__name__,
            "code": self.code,
            "message": self.message,
            "details": dict(self.details),
        }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_positive_int(value: Any) -> bool:
    return _is_int(value) and value > 0


def _require(condition: bool, code: str, message: str, **details: Any) -> None:
    if not condition:
        raise SandboxPoolError(code, message, details)


def _validate_owner(owner: Any) -> str:
    _require(isinstance(owner, str), "INVALID_ARGUMENT", "owner must be a string")
    cleaned = owner.strip()
    _require(
        bool(cleaned) and len(cleaned) <= 128 and not any(ch in cleaned for ch in "\n\r\t"),
        "INVALID_ARGUMENT",
        "owner must be 1..128 characters without control characters",
        owner=owner,
    )
    return cleaned


def _validate_reason(reason: Any, field: str = "reason") -> str:
    _require(isinstance(reason, str), "INVALID_ARGUMENT", f"{field} must be a string")
    cleaned = reason.strip()
    _require(bool(cleaned) and len(cleaned) <= 256, "INVALID_ARGUMENT", f"{field} must be 1..256 characters", **{field: reason})
    return cleaned


def _validate_request_id(request_id: Any) -> str:
    _require(
        isinstance(request_id, str) and bool(REQUEST_ID_RE.match(request_id)),
        "INVALID_ARGUMENT",
        "request_id must match [A-Za-z0-9][A-Za-z0-9_.:-]{0,63}",
        request_id=repr(request_id),
    )
    return request_id


class ManualClock:
    """Deterministic clock returning integer milliseconds."""

    def __init__(self, now_ms: int = 0) -> None:
        _require(
            _is_int(now_ms) and now_ms >= 0,
            "INVALID_ARGUMENT",
            "now_ms must be a non-negative integer",
            now_ms=repr(now_ms),
        )
        self._now_ms = now_ms

    def __call__(self) -> int:
        return self._now_ms

    def now_ms(self) -> int:
        return self._now_ms

    def advance(self, delta_ms: int) -> int:
        _require(
            _is_int(delta_ms) and delta_ms >= 0,
            "INVALID_ARGUMENT",
            "delta_ms must be a non-negative integer",
            delta_ms=repr(delta_ms),
        )
        self._now_ms += delta_ms
        return self._now_ms


@dataclass
class Lease:
    """An active grant of one slot to one owner until expires_at_ms."""

    lease_id: str
    request_id: str
    owner: str
    slot_index: int
    slot_id: str
    isolation_id: str
    generation: int
    acquired_at_ms: int
    ttl_ms: int
    expires_at_ms: int

    def as_dict(self) -> Dict[str, Any]:
        return {
            "lease_id": self.lease_id,
            "request_id": self.request_id,
            "owner": self.owner,
            "slot_id": self.slot_id,
            "isolation_id": self.isolation_id,
            "generation": self.generation,
            "acquired_at_ms": self.acquired_at_ms,
            "ttl_ms": self.ttl_ms,
            "expires_at_ms": self.expires_at_ms,
        }


@dataclass
class Waiter:
    """A request waiting in FIFO order for a slot."""

    request_id: str
    owner: str
    ttl_ms: int
    enqueued_at_ms: int

    def as_dict(self, position: int) -> Dict[str, Any]:
        return {
            "request_id": self.request_id,
            "owner": self.owner,
            "ttl_ms": self.ttl_ms,
            "enqueued_at_ms": self.enqueued_at_ms,
            "position": position,
        }


@dataclass
class AuditEvent:
    """One immutable pool mutation record."""

    seq: int
    at_ms: int
    event: str
    lease_id: Optional[str] = None
    request_id: Optional[str] = None
    slot_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None

    def as_dict(self) -> Dict[str, Any]:
        return {
            "seq": self.seq,
            "at_ms": self.at_ms,
            "event": self.event,
            "lease_id": self.lease_id,
            "request_id": self.request_id,
            "slot_id": self.slot_id,
            "details": dict(self.details or {}),
        }


class SandboxPool:
    """Bounded pool of deterministic sandbox slots."""

    name = "sandbox-pool"

    def __init__(
        self,
        name: str = "default",
        *,
        capacity: int = 2,
        default_ttl_ms: int = 30_000,
        max_waiters: Optional[int] = None,
        clock: Optional[Callable[[], int]] = None,
        audit_capacity: int = 256,
    ) -> None:
        _require(
            isinstance(name, str) and bool(POOL_NAME_RE.match(name)),
            "INVALID_CONFIG",
            "pool name must match [A-Za-z0-9][A-Za-z0-9_.-]{0,63}",
            name=repr(name),
        )
        _require(_is_positive_int(capacity), "INVALID_CONFIG", "capacity must be a positive integer", capacity=repr(capacity))
        _require(_is_positive_int(default_ttl_ms), "INVALID_CONFIG", "default_ttl_ms must be a positive integer", default_ttl_ms=repr(default_ttl_ms))
        _require(_is_positive_int(audit_capacity), "INVALID_CONFIG", "audit_capacity must be a positive integer", audit_capacity=repr(audit_capacity))
        if max_waiters is None:
            max_waiters = capacity * 2
        _require(
            _is_int(max_waiters) and max_waiters >= 0,
            "INVALID_CONFIG",
            "max_waiters must be a non-negative integer",
            max_waiters=repr(max_waiters),
        )
        _require(clock is None or callable(clock), "INVALID_CONFIG", "clock must be callable or None")

        self.name = name
        self.pool_id = hashlib.sha256(name.encode("utf-8")).hexdigest()[:8]
        self.capacity = capacity
        self.default_ttl_ms = default_ttl_ms
        self.max_waiters = max_waiters
        self.audit_capacity = audit_capacity
        self._width = max(2, len(str(capacity)))
        self._clock: Callable[[], int] = clock if clock is not None else ManualClock()
        self._last_clock_ms: Optional[int] = None

        self.state = "open"
        self._leases: Dict[str, Lease] = {}
        self._busy: Dict[int, str] = {}
        self._waiters: List[Waiter] = []
        self._closed: Dict[str, str] = {}
        self._audit: List[AuditEvent] = []
        self._audit_dropped = 0
        self._audit_seq = 0
        self._lease_seq = 0
        self._request_seq = 0
        self._request_ids: set[str] = set()
        self._counters: Dict[str, int] = {
            "leases_granted": 0,
            "leases_released": 0,
            "leases_expired": 0,
            "leases_revoked": 0,
            "requests_queued": 0,
            "requests_promoted": 0,
            "requests_cancelled": 0,
            "acquires_rejected": 0,
            "drains": 0,
        }

    def _slot_id(self, slot_index: int) -> str:
        return f"slot-{slot_index + 1:0{self._width}d}"

    def _isolation_id(self, slot_index: int, generation: int) -> str:
        return f"iso-{self.pool_id}-{slot_index + 1:0{self._width}d}-{generation:04d}"


def _require_pool(pool: Any) -> SandboxPool:
    if not isinstance(pool, SandboxPool):
        raise TypeError("pool must be a SandboxPool")
    return pool


def _read_clock(pool: SandboxPool) -> int:
    try:
        value = pool._clock()
    except Exception as exc:
        raise SandboxPoolError(
            "INVALID_CLOCK", f"clock raised {type(exc).__name__}: {exc}"
        ) from exc
    if not _is_int(value) or value < 0:
        raise SandboxPoolError(
            "INVALID_CLOCK",
            "clock must return a non-negative integer number of milliseconds",
            {"value": repr(value)},
        )
    if pool._last_clock_ms is not None and value < pool._last_clock_ms:
        raise SandboxPoolError(
            "CLOCK_REGRESSION",
            f"clock moved backwards from {pool._last_clock_ms} to {value}",
            {"previous_ms": pool._last_clock_ms, "now_ms": value},
        )
    pool._last_clock_ms = value
    return value


def _audit(
    pool: SandboxPool,
    at_ms: int,
    event: str,
    *,
    lease_id: Optional[str] = None,
    request_id: Optional[str] = None,
    slot_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    pool._audit_seq += 1
    pool._audit.append(
        AuditEvent(
            seq=pool._audit_seq,
            at_ms=at_ms,
            event=event,
            lease_id=lease_id,
            request_id=request_id,
            slot_id=slot_id,
            details=dict(details or {}),
        )
    )
    if len(pool._audit) > pool.audit_capacity:
        pool._audit.pop(0)
        pool._audit_dropped += 1


def _free_slot(pool: SandboxPool) -> Optional[int]:
    for index in range(pool.capacity):
        if index not in pool._busy:
            return index
    return None


def _next_request_id(pool: SandboxPool) -> str:
    while True:
        pool._request_seq += 1
        candidate = f"req-{pool.pool_id}-{pool._request_seq:04d}"
        if candidate not in pool._request_ids:
            return candidate


def _grant(
    pool: SandboxPool,
    owner: str,
    ttl_ms: int,
    request_id: str,
    now_ms: int,
    *,
    waiter: Optional[Waiter] = None,
) -> Lease:
    slot_index = _free_slot(pool)
    if slot_index is None:
        raise SandboxPoolError("NO_FREE_SLOT", "internal invariant violated: no free slot")
    pool._lease_seq += 1
    generation = pool._lease_seq
    slot_id = pool._slot_id(slot_index)
    lease = Lease(
        lease_id=f"lease-{pool.pool_id}-{generation:04d}",
        request_id=request_id,
        owner=owner,
        slot_index=slot_index,
        slot_id=slot_id,
        isolation_id=pool._isolation_id(slot_index, generation),
        generation=generation,
        acquired_at_ms=now_ms,
        ttl_ms=ttl_ms,
        expires_at_ms=now_ms + ttl_ms,
    )
    pool._leases[lease.lease_id] = lease
    pool._busy[slot_index] = lease.lease_id
    pool._counters["leases_granted"] += 1
    if waiter is not None:
        pool._counters["requests_promoted"] += 1
        _audit(
            pool,
            now_ms,
            "waiter_promoted",
            lease_id=lease.lease_id,
            request_id=request_id,
            slot_id=slot_id,
            details={
                "owner": owner,
                "ttl_ms": ttl_ms,
                "expires_at_ms": lease.expires_at_ms,
                "wait_ms": now_ms - waiter.enqueued_at_ms,
            },
        )
    else:
        _audit(
            pool,
            now_ms,
            "acquire_granted",
            lease_id=lease.lease_id,
            request_id=request_id,
            slot_id=slot_id,
            details={"owner": owner, "ttl_ms": ttl_ms, "expires_at_ms": lease.expires_at_ms},
        )
    return lease


def _promote(pool: SandboxPool, now_ms: int) -> List[Lease]:
    promoted: List[Lease] = []
    while pool.state == "open" and pool._waiters and _free_slot(pool) is not None:
        waiter = pool._waiters.pop(0)
        promoted.append(_grant(pool, waiter.owner, waiter.ttl_ms, waiter.request_id, now_ms, waiter=waiter))
    return promoted


def _maybe_finish_drain(pool: SandboxPool, now_ms: int) -> None:
    if pool.state == "draining" and not pool._leases:
        pool.state = "drained"
        _audit(pool, now_ms, "pool_drained", details={"active": 0, "waiting": 0})


def _sweep(pool: SandboxPool, now_ms: int) -> List[str]:
    due = sorted(
        (lease for lease in pool._leases.values() if lease.expires_at_ms <= now_ms),
        key=lambda lease: (lease.expires_at_ms, lease.slot_index, lease.lease_id),
    )
    expired_ids: List[str] = []
    for lease in due:
        pool._leases.pop(lease.lease_id, None)
        pool._busy.pop(lease.slot_index, None)
        pool._closed[lease.lease_id] = "expired"
        pool._counters["leases_expired"] += 1
        expired_ids.append(lease.lease_id)
        _audit(
            pool,
            now_ms,
            "lease_expired",
            lease_id=lease.lease_id,
            request_id=lease.request_id,
            slot_id=lease.slot_id,
            details={
                "owner": lease.owner,
                "expired_at_ms": lease.expires_at_ms,
                "expired_after_ms": now_ms - lease.expires_at_ms,
            },
        )
    if expired_ids:
        _promote(pool, now_ms)
    _maybe_finish_drain(pool, now_ms)
    return expired_ids


def _snapshot(
    pool: SandboxPool, now_ms: int, include_audit: bool, audit_limit: int
) -> Dict[str, Any]:
    active = len(pool._leases)
    waiting = len(pool._waiters)
    free = pool.capacity - active
    if pool.state == "open":
        if waiting > 0:
            health = "degraded"
        elif active >= pool.capacity:
            health = "saturated"
        else:
            health = "healthy"
    else:
        health = pool.state
    leases = [
        lease.as_dict()
        for lease in sorted(pool._leases.values(), key=lambda item: item.slot_index)
    ]
    waiters = [
        waiter.as_dict(position)
        for position, waiter in enumerate(pool._waiters, start=1)
    ]
    tail: List[Dict[str, Any]] = []
    if include_audit and audit_limit > 0:
        tail = [event.as_dict() for event in pool._audit[-audit_limit:]]
    return {
        "pool": pool.name,
        "pool_id": pool.pool_id,
        "state": pool.state,
        "health": health,
        "capacity": pool.capacity,
        "active_count": active,
        "free_count": free,
        "waiting_count": waiting,
        "max_waiters": pool.max_waiters,
        "default_ttl_ms": pool.default_ttl_ms,
        "now_ms": now_ms,
        "utilization_pct": round(active * 100.0 / pool.capacity, 2),
        "earliest_expiry_ms": min((lease.expires_at_ms for lease in pool._leases.values()), default=None),
        "leases": leases,
        "waiting": waiters,
        "counters": dict(pool._counters),
        "audit_count": len(pool._audit) + pool._audit_dropped,
        "audit_dropped": pool._audit_dropped,
        "audit": tail,
    }


def acquire_sandbox(
    pool: SandboxPool,
    owner: str,
    *,
    ttl_ms: Optional[int] = None,
    request_id: Optional[str] = None,
    wait: bool = False,
) -> Dict[str, Any]:
    """Acquire a slot lease immediately or queue a deterministic waiter."""
    pool = _require_pool(pool)
    owner = _validate_owner(owner)
    if not isinstance(wait, bool):
        raise SandboxPoolError("INVALID_ARGUMENT", "wait must be a boolean", {"wait": repr(wait)})
    if ttl_ms is None:
        ttl_ms = pool.default_ttl_ms
    _require(
        _is_positive_int(ttl_ms),
        "INVALID_ARGUMENT",
        "ttl_ms must be a positive integer",
        ttl_ms=repr(ttl_ms),
    )
    if request_id is not None:
        request_id = _validate_request_id(request_id)
        _require(
            request_id not in pool._request_ids,
            "DUPLICATE_REQUEST",
            f"request_id {request_id!r} has already been used in this pool",
            request_id=request_id,
        )

    now_ms = _read_clock(pool)
    _sweep(pool, now_ms)

    if pool.state == "draining":
        raise SandboxPoolError("POOL_DRAINING", "pool is draining and rejects new acquisitions", {"pool": pool.name})
    if pool.state == "drained":
        raise SandboxPoolError("POOL_DRAINED", "pool is drained and rejects new acquisitions", {"pool": pool.name})

    resolved_id = request_id if request_id is not None else _next_request_id(pool)
    if _free_slot(pool) is not None:
        pool._request_ids.add(resolved_id)
        lease = _grant(pool, owner, ttl_ms, resolved_id, now_ms)
        _maybe_finish_drain(pool, now_ms)
        return {
            "status": "granted",
            "pool": pool.name,
            "lease": lease.as_dict(),
            "request_id": resolved_id,
            "position": None,
        }

    if not wait:
        pool._counters["acquires_rejected"] += 1
        raise SandboxPoolError(
            "POOL_EXHAUSTED",
            f"all {pool.capacity} sandbox slots are leased",
            {"capacity": pool.capacity, "active": len(pool._leases), "waiting": len(pool._waiters)},
        )
    if len(pool._waiters) >= pool.max_waiters:
        pool._counters["acquires_rejected"] += 1
        raise SandboxPoolError(
            "QUEUE_FULL",
            f"waiting queue is full at {pool.max_waiters} requests",
            {"max_waiters": pool.max_waiters, "waiting": len(pool._waiters)},
        )
    pool._request_ids.add(resolved_id)
    waiter = Waiter(request_id=resolved_id, owner=owner, ttl_ms=ttl_ms, enqueued_at_ms=now_ms)
    pool._waiters.append(waiter)
    pool._counters["requests_queued"] += 1
    position = len(pool._waiters)
    _audit(
        pool,
        now_ms,
        "acquire_queued",
        request_id=resolved_id,
        details={"owner": owner, "ttl_ms": ttl_ms, "position": position},
    )
    return {
        "status": "queued",
        "pool": pool.name,
        "lease": None,
        "request_id": resolved_id,
        "position": position,
        "owner": owner,
        "ttl_ms": ttl_ms,
        "enqueued_at_ms": now_ms,
    }


def release_sandbox(
    pool: SandboxPool, lease_id: str, *, reason: str = "released"
) -> Dict[str, Any]:
    """Release an active lease and promote waiting requests into freed slots."""
    pool = _require_pool(pool)
    _require(
        isinstance(lease_id, str) and bool(lease_id.strip()),
        "INVALID_ARGUMENT",
        "lease_id must be a non-empty string",
        lease_id=repr(lease_id),
    )
    reason = _validate_reason(reason)
    now_ms = _read_clock(pool)
    _sweep(pool, now_ms)

    lease = pool._leases.get(lease_id)
    if lease is None:
        terminal = pool._closed.get(lease_id)
        if terminal is not None:
            raise SandboxPoolError(
                "LEASE_NOT_ACTIVE",
                f"lease {lease_id!r} is already {terminal}",
                {"lease_id": lease_id, "status": terminal},
            )
        raise SandboxPoolError(
            "UNKNOWN_LEASE", f"no lease {lease_id!r} exists in pool {pool.name!r}", {"lease_id": lease_id}
        )

    pool._leases.pop(lease_id)
    pool._busy.pop(lease.slot_index, None)
    pool._closed[lease_id] = "released"
    pool._counters["leases_released"] += 1
    held_ms = max(0, now_ms - lease.acquired_at_ms)
    _audit(
        pool,
        now_ms,
        "lease_released",
        lease_id=lease_id,
        request_id=lease.request_id,
        slot_id=lease.slot_id,
        details={
            "owner": lease.owner,
            "reason": reason,
            "held_ms": held_ms,
            "released_early_ms": max(0, lease.expires_at_ms - now_ms),
        },
    )
    promoted = _promote(pool, now_ms)
    _maybe_finish_drain(pool, now_ms)
    return {
        "released": True,
        "lease_id": lease_id,
        "request_id": lease.request_id,
        "slot_id": lease.slot_id,
        "reason": reason,
        "held_ms": held_ms,
        "promoted": promoted[0].as_dict() if promoted else None,
        "promoted_leases": [item.as_dict() for item in promoted],
        "state": pool.state,
        "active": len(pool._leases),
        "waiting": len(pool._waiters),
    }


def pool_status(
    pool: SandboxPool, *, include_audit: bool = True, audit_limit: int = 20
) -> Dict[str, Any]:
    """Sweep expiry and return a deep-copied pool status snapshot."""
    pool = _require_pool(pool)
    if not isinstance(include_audit, bool):
        raise SandboxPoolError("INVALID_ARGUMENT", "include_audit must be a boolean")
    _require(
        _is_int(audit_limit) and audit_limit >= 0,
        "INVALID_ARGUMENT",
        "audit_limit must be a non-negative integer",
        audit_limit=repr(audit_limit),
    )
    now_ms = _read_clock(pool)
    _sweep(pool, now_ms)
    return _snapshot(pool, now_ms, include_audit, audit_limit)


def drain_pool(pool: SandboxPool, *, force: bool = False) -> Dict[str, Any]:
    """Stop acquisitions, cancel waiters and optionally revoke active leases."""
    pool = _require_pool(pool)
    if not isinstance(force, bool):
        raise SandboxPoolError("INVALID_ARGUMENT", "force must be a boolean")
    now_ms = _read_clock(pool)

    cancelled_requests: List[str] = []
    revoked_leases: List[str] = []
    if pool.state == "open":
        pool.state = "draining"
        pool._counters["drains"] += 1
        _audit(
            pool,
            now_ms,
            "pool_drain_started",
            details={"force": force, "active": len(pool._leases), "waiting": len(pool._waiters)},
        )
        waiters = list(pool._waiters)
        pool._waiters.clear()
        for position, waiter in enumerate(waiters, start=1):
            cancelled_requests.append(waiter.request_id)
            pool._counters["requests_cancelled"] += 1
            _audit(
                pool,
                now_ms,
                "waiter_cancelled",
                request_id=waiter.request_id,
                details={
                    "owner": waiter.owner,
                    "position": position,
                    "reason": "pool_draining",
                    "enqueued_at_ms": waiter.enqueued_at_ms,
                },
            )

    _sweep(pool, now_ms)

    if force and pool.state == "draining":
        for lease in sorted(pool._leases.values(), key=lambda item: item.slot_index):
            pool._leases.pop(lease.lease_id, None)
            pool._busy.pop(lease.slot_index, None)
            pool._closed[lease.lease_id] = "revoked"
            pool._counters["leases_revoked"] += 1
            revoked_leases.append(lease.lease_id)
            _audit(
                pool,
                now_ms,
                "lease_revoked",
                lease_id=lease.lease_id,
                request_id=lease.request_id,
                slot_id=lease.slot_id,
                details={
                    "owner": lease.owner,
                    "reason": "forced_drain",
                    "held_ms": max(0, now_ms - lease.acquired_at_ms),
                },
            )

    _maybe_finish_drain(pool, now_ms)
    snapshot = _snapshot(pool, now_ms, include_audit=False, audit_limit=0)
    return {
        "state": pool.state,
        "forced": force,
        "cancelled_requests": cancelled_requests,
        "revoked_leases": revoked_leases,
        "active": len(pool._leases),
        "waiting": len(pool._waiters),
        "status": snapshot,
    }
```

## Tests

### Input

```yaml
config:
  name: build
  capacity: 1
  default_ttl_ms: 100
owner: ci-runner
ttl_ms: 100
```

### Expected

```yaml
status: granted
slot: slot-01
state: open
health: saturated
```

```python
def _pool(capacity=2, ttl=100, **kwargs):
    clock = kwargs.pop("clock", None) or ManualClock(1000)
    pool = SandboxPool(
        "build",
        capacity=capacity,
        default_ttl_ms=ttl,
        clock=clock,
        **kwargs,
    )
    return pool, clock


def _errors(fn, code):
    try:
        fn()
    except SandboxPoolError as exc:
        assert exc.code == code, (exc.code, exc.message)
        return exc
    raise AssertionError(f"expected SandboxPoolError({code})")


def test_configuration_is_validated():
    for kwargs in (
        {"capacity": 0},
        {"capacity": True},
        {"default_ttl_ms": 0},
        {"max_waiters": -1},
        {"audit_capacity": 0},
        {"clock": "later"},
    ):
        _errors(lambda kw=kwargs: SandboxPool("x", **kw), "INVALID_CONFIG")
    _errors(lambda: SandboxPool("bad name"), "INVALID_CONFIG")


def test_acquire_grants_lowest_free_slot_with_deterministic_ids():
    pool, _ = _pool(capacity=2)
    first = acquire_sandbox(pool, "alpha")
    second = acquire_sandbox(pool, "beta")
    assert first["status"] == "granted"
    assert first["lease"]["slot_id"] == "slot-01"
    assert second["lease"]["slot_id"] == "slot-02"
    assert first["lease"]["lease_id"] == f"lease-{pool.pool_id}-0001"
    assert first["lease"]["isolation_id"] == f"iso-{pool.pool_id}-01-0001"
    assert first["request_id"] == f"req-{pool.pool_id}-0001"
    assert second["lease"]["isolation_id"] != first["lease"]["isolation_id"]
    assert second["lease"]["expires_at_ms"] == 1100

    released = release_sandbox(pool, first["lease"]["lease_id"], reason="done")
    assert released["slot_id"] == "slot-01"
    assert released["held_ms"] == 0
    assert released["state"] == "open"
    third = acquire_sandbox(pool, "gamma")
    assert third["lease"]["slot_id"] == "slot-01"
    assert third["lease"]["lease_id"].endswith("0003")
    assert third["lease"]["isolation_id"] != first["lease"]["isolation_id"]


def test_identical_pools_produce_identical_snapshots():
    def drive():
        pool, clock = _pool(capacity=2)
        a = acquire_sandbox(pool, "alpha")
        acquire_sandbox(pool, "beta")
        clock.advance(10)
        acquire_sandbox(pool, "gamma", wait=True)
        release_sandbox(pool, a["lease"]["lease_id"])
        return pool_status(pool)

    assert drive() == drive()


def test_full_pool_raises_unless_wait_is_requested():
    pool, _ = _pool(capacity=1)
    acquire_sandbox(pool, "alpha")
    exc = _errors(lambda: acquire_sandbox(pool, "beta"), "POOL_EXHAUSTED")
    assert exc.details == {"capacity": 1, "active": 1, "waiting": 0}
    assert pool_status(pool)["counters"]["acquires_rejected"] == 1
    queued = acquire_sandbox(pool, "beta", wait=True)
    assert queued["status"] == "queued"
    assert queued["lease"] is None
    assert queued["position"] == 1
    snapshot = pool_status(pool)
    assert snapshot["health"] == "degraded"
    assert snapshot["active_count"] == 1 and snapshot["waiting_count"] == 1
    assert snapshot["waiting"] == [
        {
            "request_id": queued["request_id"],
            "owner": "beta",
            "ttl_ms": 100,
            "enqueued_at_ms": 1000,
            "position": 1,
        }
    ]


def test_waiters_are_promoted_in_fifo_order_on_release():
    pool, clock = _pool(capacity=1)
    first = acquire_sandbox(pool, "alpha")
    second = acquire_sandbox(pool, "beta", wait=True, ttl_ms=40)
    third = acquire_sandbox(pool, "gamma", request_id="job-gamma", wait=True, ttl_ms=70)
    assert second["position"] == 1 and third["position"] == 2

    clock.advance(15)
    released = release_sandbox(pool, first["lease"]["lease_id"])
    assert released["promoted"]["owner"] == "beta"
    assert released["promoted"]["request_id"] == second["request_id"]
    assert released["promoted"]["acquired_at_ms"] == 1015
    assert released["promoted"]["expires_at_ms"] == 1055
    assert released["promoted_leases"][0]["slot_id"] == "slot-01"
    assert released["waiting"] == 1
    assert released["state"] == "open"

    clock.advance(5)
    released2 = release_sandbox(pool, released["promoted"]["lease_id"])
    assert released2["promoted"]["owner"] == "gamma"
    assert released2["promoted"]["request_id"] == "job-gamma"
    assert released2["promoted"]["ttl_ms"] == 70
    assert pool_status(pool)["waiting_count"] == 0
    assert pool_status(pool)["health"] == "saturated"


def test_ttl_boundary_expires_and_promotes_waiter():
    clock = ManualClock(500)
    pool = SandboxPool("timed", capacity=1, default_ttl_ms=50, clock=clock)
    first = acquire_sandbox(pool, "alpha")
    queued = acquire_sandbox(pool, "beta", ttl_ms=30, wait=True)
    assert queued["status"] == "queued"

    clock.advance(49)
    before = pool_status(pool)
    assert before["active_count"] == 1
    assert before["waiting_count"] == 1
    assert before["earliest_expiry_ms"] == 550

    clock.advance(1)
    at_boundary = pool_status(pool)
    assert at_boundary["active_count"] == 1
    assert at_boundary["waiting_count"] == 0
    assert at_boundary["leases"][0]["owner"] == "beta"
    assert at_boundary["leases"][0]["acquired_at_ms"] == 550
    assert at_boundary["leases"][0]["expires_at_ms"] == 580
    assert at_boundary["counters"]["leases_expired"] == 1
    assert at_boundary["counters"]["requests_promoted"] == 1
    events = [entry["event"] for entry in at_boundary["audit"]]
    assert "lease_expired" in events and "waiter_promoted" in events
    assert events.index("lease_expired") < events.index("waiter_promoted")

    exc = _errors(lambda: release_sandbox(pool, first["lease"]["lease_id"]), "LEASE_NOT_ACTIVE")
    assert exc.details["status"] == "expired"


def test_release_validation_and_unknown_or_repeated_leases():
    pool, _ = _pool(capacity=1)
    acquired = acquire_sandbox(pool, "alpha")
    lease_id = acquired["lease"]["lease_id"]
    _errors(lambda: release_sandbox(pool, "lease-" + "0" * 8 + "-9999"), "UNKNOWN_LEASE")
    release_sandbox(pool, lease_id)
    exc = _errors(lambda: release_sandbox(pool, lease_id), "LEASE_NOT_ACTIVE")
    assert exc.details["status"] == "released"
    _errors(lambda: release_sandbox(pool, ""), "INVALID_ARGUMENT")
    _errors(lambda: release_sandbox(pool, lease_id, reason="  "), "INVALID_ARGUMENT")


def test_argument_validation_and_duplicate_requests():
    pool, _ = _pool(capacity=1)
    _errors(lambda: acquire_sandbox(pool, ""), "INVALID_ARGUMENT")
    _errors(lambda: acquire_sandbox(pool, "bad\nname"), "INVALID_ARGUMENT")
    _errors(lambda: acquire_sandbox(pool, "alpha", ttl_ms=0), "INVALID_ARGUMENT")
    _errors(lambda: acquire_sandbox(pool, "alpha", ttl_ms=True), "INVALID_ARGUMENT")
    _errors(lambda: acquire_sandbox(pool, "alpha", request_id="bad id"), "INVALID_ARGUMENT")
    _errors(lambda: acquire_sandbox(pool, "alpha", wait="yes"), "INVALID_ARGUMENT")

    first = acquire_sandbox(pool, "alpha", request_id="job-1")
    _errors(
        lambda: acquire_sandbox(pool, "beta", request_id="job-1", wait=True),
        "DUPLICATE_REQUEST",
    )
    release_sandbox(pool, first["lease"]["lease_id"])
    _errors(
        lambda: acquire_sandbox(pool, "gamma", request_id="job-1"),
        "DUPLICATE_REQUEST",
    )
    granted = acquire_sandbox(pool, "beta", request_id="job-2", wait=True)
    assert granted["status"] == "granted"
    _errors(lambda: acquire_sandbox(pool, "gamma", request_id="job-2", wait=True), "DUPLICATE_REQUEST")
    queued = acquire_sandbox(pool, "gamma", request_id="job-3", wait=True)
    assert queued["status"] == "queued" and queued["position"] == 1
    _errors(lambda: acquire_sandbox(pool, "delta", request_id="job-3", wait=True), "DUPLICATE_REQUEST")


def test_queue_capacity_and_health_labels():
    pool, clock = _pool(capacity=1, max_waiters=1)
    assert pool_status(pool)["health"] == "healthy"
    acquire_sandbox(pool, "alpha")
    assert pool_status(pool)["health"] == "saturated"
    acquire_sandbox(pool, "beta", wait=True)
    assert pool_status(pool)["health"] == "degraded"
    _errors(lambda: acquire_sandbox(pool, "gamma", wait=True), "QUEUE_FULL")
    assert pool_status(pool)["counters"]["acquires_rejected"] == 1
    clock.advance(1000)
    promoted = pool_status(pool, include_audit=False)
    assert promoted["audit"] == []
    assert promoted["waiting_count"] == 0
    assert promoted["leases"][0]["owner"] == "beta"
    assert promoted["health"] == "saturated"
    clock.advance(100)
    drained = pool_status(pool, include_audit=False)
    assert drained["audit"] == []
    assert drained["active_count"] == 0
    assert drained["health"] == "healthy"


def test_audit_log_is_bounded_ordered_and_copied():
    pool, _ = _pool(capacity=1, audit_capacity=3)
    first = acquire_sandbox(pool, "alpha")
    release_sandbox(pool, first["lease"]["lease_id"])
    second = acquire_sandbox(pool, "beta")
    release_sandbox(pool, second["lease"]["lease_id"])
    third = acquire_sandbox(pool, "gamma")
    snapshot = pool_status(pool, audit_limit=2)
    assert [entry["seq"] for entry in snapshot["audit"]] == [4, 5]
    assert snapshot["audit_count"] == 5
    assert snapshot["audit_dropped"] == 2
    assert len(snapshot["audit"]) == 2
    snapshot["audit"].clear()
    snapshot["leases"][0]["owner"] = "mutated"
    fresh = pool_status(pool)
    assert len(fresh["audit"]) == 3
    assert fresh["leases"][0]["owner"] == "gamma"
    _errors(lambda: pool_status(pool, audit_limit=-1), "INVALID_ARGUMENT")
    _errors(lambda: pool_status(pool, include_audit="yes"), "INVALID_ARGUMENT")


def test_graceful_drain_cancels_waiters_and_finishes_when_released():
    pool, clock = _pool(capacity=1)
    active = acquire_sandbox(pool, "alpha")
    queued = acquire_sandbox(pool, "beta", wait=True)
    clock.advance(10)
    started = drain_pool(pool)
    assert started["state"] == "draining"
    assert started["forced"] is False
    assert started["cancelled_requests"] == [queued["request_id"]]
    assert started["revoked_leases"] == []
    assert started["active"] == 1
    assert started["waiting"] == 0
    assert started["status"]["health"] == "draining"
    _errors(lambda: acquire_sandbox(pool, "gamma"), "POOL_DRAINING")

    again = drain_pool(pool)
    assert again["state"] == "draining"
    assert again["cancelled_requests"] == []
    assert pool_status(pool)["counters"]["drains"] == 1

    clock.advance(5)
    finished = release_sandbox(pool, active["lease"]["lease_id"])
    assert finished["state"] == "drained"
    assert finished["promoted"] is None
    snapshot = pool_status(pool)
    assert snapshot["health"] == "drained"
    assert snapshot["waiting_count"] == 0
    _errors(lambda: acquire_sandbox(pool, "delta"), "POOL_DRAINED")
    idempotent = drain_pool(pool, force=True)
    assert idempotent["state"] == "drained"
    assert idempotent["revoked_leases"] == []


def test_graceful_drain_completes_automatically_on_expiry():
    pool, clock = _pool(capacity=1, ttl=25)
    acquire_sandbox(pool, "alpha")
    queued = acquire_sandbox(pool, "beta", wait=True)
    drain_pool(pool)
    clock.advance(25)
    snapshot = pool_status(pool)
    assert snapshot["state"] == "drained"
    assert snapshot["active_count"] == 0
    assert snapshot["waiting_count"] == 0
    events = [entry["event"] for entry in snapshot["audit"]]
    assert "pool_drain_started" in events
    assert "waiter_cancelled" in events
    assert "lease_expired" in events
    assert "pool_drained" in events
    assert "waiter_promoted" not in events
    assert queued["status"] == "queued"


def test_forced_drain_revokes_active_leases_in_slot_order():
    pool, clock = _pool(capacity=2)
    first = acquire_sandbox(pool, "alpha")
    second = acquire_sandbox(pool, "beta")
    queued = acquire_sandbox(pool, "gamma", wait=True)
    clock.advance(7)
    result = drain_pool(pool, force=True)
    assert result["state"] == "drained"
    assert result["forced"] is True
    assert result["revoked_leases"] == [
        first["lease"]["lease_id"],
        second["lease"]["lease_id"],
    ]
    assert result["cancelled_requests"] == [queued["request_id"]]
    assert result["active"] == 0 and result["waiting"] == 0
    assert result["status"]["free_count"] == 2
    assert result["status"]["health"] == "drained"
    for lease in (first["lease"], second["lease"]):
        exc = _errors(lambda lid=lease["lease_id"]: release_sandbox(pool, lid), "LEASE_NOT_ACTIVE")
        assert exc.details["status"] == "revoked"
    events = [entry["event"] for entry in pool_status(pool)["audit"]]
    assert events.count("lease_revoked") == 2
    assert events.index("pool_drain_started") < events.index("waiter_cancelled")


def test_clock_contract_is_enforced():
    ticks = [100]
    pool = SandboxPool("c", capacity=1, clock=lambda: ticks[0])
    acquire_sandbox(pool, "alpha")
    ticks[0] = 99
    _errors(lambda: pool_status(pool), "CLOCK_REGRESSION")
    ticks[0] = 100
    assert pool_status(pool)["now_ms"] == 100

    bad = SandboxPool("bad", clock=lambda: "soon")
    _errors(lambda: pool_status(bad), "INVALID_CLOCK")
    bad2 = SandboxPool("bad2", clock=lambda: True)
    _errors(lambda: pool_status(bad2), "INVALID_CLOCK")

    clock = ManualClock(10)
    assert clock() == 10
    assert clock.advance(5) == 15
    _errors(lambda: clock.advance(-1), "INVALID_ARGUMENT")
    _errors(lambda: ManualClock(-1), "INVALID_ARGUMENT")


def test_explicit_ttl_override_and_multiple_expiries_are_deterministic():
    clock = ManualClock(0)
    pool = SandboxPool("multi", capacity=3, default_ttl_ms=100, clock=clock)
    a = acquire_sandbox(pool, "a", ttl_ms=30)
    b = acquire_sandbox(pool, "b", ttl_ms=10)
    c = acquire_sandbox(pool, "c", ttl_ms=20)
    assert [a["lease"]["slot_id"], b["lease"]["slot_id"], c["lease"]["slot_id"]] == [
        "slot-01",
        "slot-02",
        "slot-03",
    ]
    clock.advance(20)
    snapshot = pool_status(pool)
    assert [lease["owner"] for lease in snapshot["leases"]] == ["a"]
    assert snapshot["counters"]["leases_expired"] == 2
    expired_events = [entry for entry in snapshot["audit"] if entry["event"] == "lease_expired"]
    assert [entry["lease_id"] for entry in expired_events] == [
        b["lease"]["lease_id"],
        c["lease"]["lease_id"],
    ]
    clock.advance(10)
    assert pool_status(pool)["active_count"] == 0
```

## Examples

```python
def main():
    clock = ManualClock(1_000)
    pool = SandboxPool("ci", capacity=1, default_ttl_ms=50, clock=clock)

    first = acquire_sandbox(pool, "builder-a")
    second = acquire_sandbox(pool, "builder-b", wait=True, ttl_ms=25)
    print("first:", first["lease"]["lease_id"], first["lease"]["slot_id"],
          first["lease"]["isolation_id"])
    print("queued:", second["status"], second["request_id"], "position", second["position"])
    print("status:", {k: pool_status(pool)[k] for k in ("state", "health", "active_count", "waiting_count")})

    clock.advance(20)
    released = release_sandbox(pool, first["lease"]["lease_id"], reason="done")
    print("promoted:", released["promoted"]["owner"], released["promoted"]["lease_id"],
          "held_ms", released["held_ms"])
    print("audit:", [entry["event"] for entry in pool_status(pool)["audit"]])

    drain = drain_pool(pool, force=True)
    print("drain:", drain["state"], "revoked", drain["revoked_leases"])
    print("final health:", pool_status(pool)["health"])


main()
# first: lease-1b158839-0001 slot-01 iso-1b158839-01-0001
# queued: queued req-1b158839-0002 position 1
# status: {'state': 'open', 'health': 'degraded', 'active_count': 1, 'waiting_count': 1}
# promoted: builder-b lease-1b158839-0002 held_ms 20
# audit: ['acquire_granted', 'acquire_queued', 'lease_released', 'waiter_promoted']
# drain: drained revoked ['lease-1b158839-0002']
# final health: drained
```

## Related Modules

- [DAG Workflow Runtime](./workflow-runtime.mam) — leases slots for compiled workflow steps
- [Sandboxed Step Runner](./runtime.mam) — budgets and lifecycle for a single step
- [Artifact Store Runtime](./artifact-runtime.mam) — content-addressed outputs produced in sandbox slots
- [Deterministic Task Scheduler Runtime](./scheduler-runtime.mam) — schedules acquisitions and expiry sweeps
- [Runtime examples overview](../README.md)

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Runtime templates](../../templates/runtime/)
- [Resource templates](../../templates/resource/)
