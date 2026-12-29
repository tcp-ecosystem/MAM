---
# MAM Metadata
id: example-session-service
name: Session Lease Service
version: 2.0.0
type: service

author: MAM Team

description: >
  A deterministic session lease service with bounded active capacity,
  validated TTL renewal, explicit expiry sweeps, injected clock timestamps,
  structured diagnostics, deterministic non-secret identifiers, and graceful
  drain semantics without threads, timers, network or filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - service
  - session
  - lease

dependencies: []

capabilities:
  - create_session
  - renew_session
  - expire_sessions
  - session_health

permissions:
  filesystem:
    - read
---

# Session Lease Service

## Purpose

Session leases bound how long a client may act on a subject before it must
renew. A production lease store issues identifiers, enforces TTL bounds and
concurrency limits, extends active leases, sweeps expired ones, and exposes
capacity and expiry health for autoscaling and alerting. This module models
that service as a deterministic state machine driven by an injected clock.
Identifiers are predictable, non-secret references (`ses-000001`) suitable for
logs and tests; the module never generates authentication tokens or secrets.

All timing comes from the injected clock. Creation, renewal, expiry sweeps and
health checks each read the clock once, so tests can advance time explicitly
and assert exact lease deadlines. Expiry is explicit through `expire_sessions`
or `shutdown`; the service never starts a background timer or thread.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| clock | object | Yes | Callable returning finite epoch seconds |
| max_sessions | number | No | Maximum simultaneous active leases, defaults to 1000 |
| default_ttl | number | No | TTL in seconds when create omits it, defaults to 300 |
| max_ttl | number | No | Upper bound on lease TTL in seconds, defaults to 86400 |
| subject | string | Yes | Lease subject matching `^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,127}$` |
| ttl_seconds | number | No | Integer TTL between 1 and `max_ttl`; renew defaults to the lease TTL |
| attributes | object | No | Up to 16 string metadata pairs, keys sorted on storage |
| session_id | string | Yes | Existing session identifier for renew or lookup |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| session_id | string | Deterministic identifier such as `ses-000001` |
| status | string | One of `active` or `expired` |
| issued_at | number | Clock reading when the lease was created |
| expires_at | number | Clock reading when the lease stops being renewable |
| last_renewed_at | number | Clock reading of the most recent renewal or null |
| renewals | number | Number of successful renewals on this lease |
| expired_at | number | Clock reading when the expiry sweep observed the lease |
| active_sessions | number | Count of leases currently active |
| expired_ids | array | Session ids transitioned by an expiry sweep |
| overdue_sessions | number | Active leases already past `expires_at` at the clock reading |
| healthy | boolean | True when running with no overdue active leases |
| ready | boolean | True when running with free active capacity |

## Capabilities

### create_session

Validate subject, TTL and attributes, then issue a new active lease with a
monotonic deterministic identifier, `issued_at` equal to the clock reading and
`expires_at` equal to `issued_at + ttl_seconds`. Creation requires the
`running` state; capacity exhaustion raises `RuntimeError`, records a
structured diagnostic and leaves existing leases untouched.

### renew_session

Read the clock once, look up an active lease and extend it to
`now + ttl_seconds`, using the supplied TTL or the lease's original TTL. An
active lease whose deadline has already passed is marked expired and the call
raises `RuntimeError`; renewing an already expired lease also raises. Renewal
updates `last_renewed_at`, increments `renewals` and preserves identity,
subject, attributes and original `issued_at`.

### expire_sessions

Read the clock once, transition every active lease with `expires_at <= now` to
`expired`, stamp `expired_at` with that clock reading, and return an
`ExpireReport` containing the transitioned ids, counts and sweep timestamp.
Sweeping is idempotent: a second call at the same time transitions nothing.
Leases are never deleted, so expired records remain queryable for audit.

### session_health

Return a point-in-time mapping with lifecycle state, liveness, readiness,
health, active count, overdue active count, capacity, total and expired counts,
the next expiry timestamp and the last sweep timestamp. Health is degraded
while any active lease is past its deadline and not yet swept; readiness drops
when active leases reach capacity.

## Rules

- Subjects are 1 to 128 characters, start alphanumeric and use only letters,
  digits, underscore, dot, colon, at sign, slash and hyphen.
- TTL values are integers from 1 to `max_ttl`; booleans, floats and strings are
  rejected with `TypeError`.
- `max_ttl` defaults to 86400 and `default_ttl` defaults to 300; the
  constructor rejects `default_ttl > max_ttl`, `max_ttl < 1` and
  `max_sessions < 1`.
- Attributes are an optional string mapping of at most 16 entries; keys match
  `^[a-z][a-z0-9_.-]{0,63}$`, values are at most 256 characters without control
  characters, and stored attributes are sorted by key.
- Active capacity is enforced at creation; expired records do not count against
  `max_sessions` once a sweep has marked them expired.
- Create and renew require the `running` state; expired, overdue or unknown
  leases can never be renewed.
- Renewal extends from the current clock reading rather than adding to the old
  deadline, so a lease never exceeds `max_ttl` from its renewal time.
- An active lease is overdue when `expires_at <= now`; health reports overdue
  leases before they are swept, and renewal treats them as expired.
- Expiry uses `expires_at <= now` so a lease is no longer valid at its deadline.
- Session identifiers are deterministic, sequential and non-secret; the
  service never generates cryptographic tokens.
- `shutdown()` is idempotent: it drains new issuance, sweeps due leases once,
  enters `stopped` and caches its summary for repeated calls.
- Standard library only; no network, filesystem, wall-clock, threads or timers.

## Lifecycle

| State | Meaning | Create | Renew | Expire | Health |
|-------|---------|--------|-------|--------|--------|
| `created` | Constructed, no leases | Rejected | Rejected | Rejected | Allowed |
| `running` | Issuing and renewing leases | Allowed | Allowed | Allowed | Allowed |
| `draining` | Transient shutdown state | Rejected | Rejected | Internal sweep | Allowed |
| `stopped` | Terminal state | Rejected | Rejected | Rejected | Allowed |

`start()` moves `created` to `running`, is a no-op while running and raises
`RuntimeError` once stopped. `shutdown()` transitions through `draining`,
sweeps leases whose deadline has passed, then enters `stopped`; active leases
that are not yet due stay active in the audit records but can no longer be
renewed.

## Health and Readiness

`session_health()` reads the clock once and classifies active leases into
valid and overdue using `expires_at <= now`. `healthy` is true only while
running with zero overdue active leases, which makes a missed sweep visible.
`ready` is true while running below active capacity; at capacity `ready` is
false and new creations fail with `RuntimeError`. Counters such as
`created_total`, `expired_total` and `sweep_count` are monotonic for the
instance lifetime. `next_expiry_at` is the earliest active deadline or null
when no leases are active.

## Shutdown and Drain

`shutdown()` refuses new leases by entering `draining`, performs one final
expiry sweep at the current clock reading, captures the stopped summary and
returns a copy. The summary includes state, active and expired counts, swept
ids, timestamp and final health. Repeated calls return the cached summary
without sweeping, reading the clock or mutating records. Because leases are
value objects held in memory, no external cleanup call is required on exit.

## Workflow

```mermaid
flowchart TD
    A[created] -->|start| B[running]
    B -->|create_session| C[validate subject ttl attributes]
    C --> D{capacity available}
    D -->|no| E[raise RuntimeError and record diagnostic]
    D -->|yes| F[issue active lease with expires_at]
    F --> B
    B -->|renew_session| G[read clock and inspect lease]
    G --> H{active and now below deadline}
    H -->|yes| I[extend expires_at renewals plus one]
    H -->|overdue| J[mark expired and raise RuntimeError]
    H -->|expired| K[raise RuntimeError]
    I --> B
    B -->|expire_sessions| L[mark active leases with expires_at at or before now]
    L --> M[return ExpireReport]
    B -->|shutdown| N[draining then final sweep then stopped]
```

## Python

```python
"""Deterministic session lease service with TTLs and explicit expiry sweeps."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Mapping, Optional, Tuple

__all__ = [
    "CREATED",
    "RUNNING",
    "DRAINING",
    "STOPPED",
    "ACTIVE",
    "EXPIRED",
    "Diagnostic",
    "SessionLease",
    "ExpireReport",
    "SessionLeaseService",
    "create_session",
    "renew_session",
    "expire_sessions",
    "session_health",
]

CREATED = "created"
RUNNING = "running"
DRAINING = "draining"
STOPPED = "stopped"

ACTIVE = "active"
EXPIRED = "expired"

SUBJECT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,127}$")
ATTRIBUTE_KEY_RE = re.compile(r"^[a-z][a-z0-9_.-]{0,63}$")
MAX_ATTRIBUTES = 16
MAX_ATTRIBUTE_VALUE = 256


def _require_positive_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if value < 1:
        raise ValueError(f"{label} must be at least 1")
    return value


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


def _validate_subject(subject: Any) -> str:
    if not isinstance(subject, str):
        raise TypeError("subject must be a string")
    if not SUBJECT_RE.match(subject):
        raise ValueError("subject must be a safe identifier of 1 to 128 characters")
    return subject


def _normalize_attributes(attributes: Any) -> Tuple[Tuple[str, str], ...]:
    if attributes is None:
        return ()
    if not isinstance(attributes, Mapping):
        raise TypeError("attributes must be a mapping")
    if len(attributes) > MAX_ATTRIBUTES:
        raise ValueError("too many attributes")
    normalized: Dict[str, str] = {}
    for key, value in attributes.items():
        if not isinstance(key, str) or not isinstance(value, str):
            raise TypeError("attribute keys and values must be strings")
        if not ATTRIBUTE_KEY_RE.match(key):
            raise ValueError(f"invalid attribute key: {key!r}")
        if len(value) > MAX_ATTRIBUTE_VALUE or any(ord(ch) < 32 for ch in value):
            raise ValueError(f"invalid attribute value for {key!r}")
        normalized[key] = value
    return tuple(sorted(normalized.items()))


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic recorded for rejected session operations."""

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
class SessionLease:
    """Immutable snapshot of one session lease."""

    session_id: str
    subject: str
    status: str
    issued_at: float
    expires_at: float
    ttl_seconds: int
    renewals: int = 0
    attributes: Tuple[Tuple[str, str], ...] = ()
    last_renewed_at: Optional[float] = None
    expired_at: Optional[float] = None

    def __post_init__(self) -> None:
        if not isinstance(self.session_id, str) or not self.session_id:
            raise ValueError("session_id must be a non-empty string")
        _validate_subject(self.subject)
        if self.status not in (ACTIVE, EXPIRED):
            raise ValueError("status must be active or expired")
        _require_positive_int(self.ttl_seconds, "ttl_seconds")
        for label, value in (
            ("issued_at", self.issued_at),
            ("expires_at", self.expires_at),
        ):
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise TypeError(f"{label} must be a number")
            if not math.isfinite(float(value)):
                raise ValueError(f"{label} must be finite")
        if self.expires_at <= self.issued_at:
            raise ValueError("expires_at must be after issued_at")
        if isinstance(self.renewals, bool) or not isinstance(self.renewals, int) or self.renewals < 0:
            raise ValueError("renewals must be a non-negative integer")
        object.__setattr__(self, "attributes", _normalize_attributes(dict(self.attributes)))

    @property
    def remaining(self) -> float:
        """Return the lease duration configured at issuance or renewal."""
        return float(self.expires_at - self.issued_at)

    def is_expired_at(self, now: float) -> bool:
        """Return whether the lease deadline is at or before now."""
        return self.expires_at <= now

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly lease mapping."""
        return {
            "session_id": self.session_id,
            "subject": self.subject,
            "status": self.status,
            "issued_at": self.issued_at,
            "expires_at": self.expires_at,
            "ttl_seconds": self.ttl_seconds,
            "renewals": self.renewals,
            "attributes": dict(self.attributes),
            "last_renewed_at": self.last_renewed_at,
            "expired_at": self.expired_at,
        }


@dataclass(frozen=True)
class ExpireReport:
    """Outcome of one expiry sweep."""

    now: float
    expired: int
    expired_ids: Tuple[str, ...]
    active_sessions: int
    total_sessions: int

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly expiry report."""
        return {
            "now": self.now,
            "expired": self.expired,
            "expired_ids": list(self.expired_ids),
            "active_sessions": self.active_sessions,
            "total_sessions": self.total_sessions,
        }


class SessionLeaseService:
    """In-memory session lease store with TTLs and explicit expiry sweeps."""

    name = "session-lease"

    def __init__(
        self,
        clock: Callable[[], float],
        max_sessions: int = 1000,
        default_ttl: int = 300,
        max_ttl: int = 86400,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        capacity = _require_positive_int(max_sessions, "max_sessions")
        ceiling = _require_positive_int(max_ttl, "max_ttl")
        fallback = _require_positive_int(default_ttl, "default_ttl")
        if fallback > ceiling:
            raise ValueError("default_ttl must not exceed max_ttl")
        self.clock = clock
        self.max_sessions = capacity
        self.default_ttl = fallback
        self.max_ttl = ceiling
        self.state = CREATED
        self._sessions: Dict[str, SessionLease] = {}
        self._order: List[str] = []
        self._sequence = 0
        self._diagnostics: List[Diagnostic] = []
        self._last_shutdown: Optional[Dict[str, Any]] = None
        self.created_total = 0
        self.expired_total = 0
        self.sweep_count = 0
        self.last_sweep_at: Optional[float] = None

    def start(self) -> Dict[str, Any]:
        """Transition from created to running; running start is a no-op."""
        if self.state == STOPPED:
            raise RuntimeError("service cannot be restarted once stopped")
        if self.state == CREATED:
            self.state = RUNNING
        return self.session_health()

    def _validate_ttl(self, ttl_seconds: Any, fallback: int) -> int:
        value = fallback if ttl_seconds is None else ttl_seconds
        checked = _require_positive_int(value, "ttl_seconds")
        if checked > self.max_ttl:
            raise ValueError("ttl_seconds must not exceed max_ttl")
        return checked

    def _active_ids(self) -> List[str]:
        return [
            session_id
            for session_id in self._order
            if self._sessions[session_id].status == ACTIVE
        ]

    def create_session(
        self,
        subject: str,
        ttl_seconds: Optional[int] = None,
        attributes: Optional[Mapping[str, str]] = None,
    ) -> SessionLease:
        """Issue a new active lease and return its snapshot."""
        if self.state != RUNNING:
            raise RuntimeError(f"cannot create session while {self.state}")
        validated_subject = _validate_subject(subject)
        ttl = self._validate_ttl(ttl_seconds, self.default_ttl)
        normalized_attributes = _normalize_attributes(attributes)
        if len(self._active_ids()) >= self.max_sessions:
            self._diagnostics.append(
                Diagnostic(
                    code="session.capacity_exhausted",
                    severity="error",
                    message="active session capacity reached",
                    details=(("max_sessions", self.max_sessions),),
                )
            )
            raise RuntimeError("session capacity reached")
        now = _read_clock(self.clock)
        self._sequence += 1
        session_id = f"ses-{self._sequence:06d}"
        lease = SessionLease(
            session_id=session_id,
            subject=validated_subject,
            status=ACTIVE,
            issued_at=now,
            expires_at=now + ttl,
            ttl_seconds=ttl,
            attributes=normalized_attributes,
        )
        self._sessions[session_id] = lease
        self._order.append(session_id)
        self.created_total += 1
        return lease

    def renew_session(
        self, session_id: str, ttl_seconds: Optional[int] = None
    ) -> SessionLease:
        """Extend an active lease from the current clock reading."""
        if self.state != RUNNING:
            raise RuntimeError(f"cannot renew session while {self.state}")
        if not isinstance(session_id, str):
            raise TypeError("session_id must be a string")
        if session_id not in self._sessions:
            raise KeyError(session_id)
        current = self._sessions[session_id]
        if current.status != ACTIVE:
            raise RuntimeError("session is not active")
        ttl = self._validate_ttl(ttl_seconds, current.ttl_seconds)
        now = _read_clock(self.clock)
        if current.is_expired_at(now):
            expired = SessionLease(
                session_id=current.session_id,
                subject=current.subject,
                status=EXPIRED,
                issued_at=current.issued_at,
                expires_at=current.expires_at,
                ttl_seconds=current.ttl_seconds,
                renewals=current.renewals,
                attributes=current.attributes,
                last_renewed_at=current.last_renewed_at,
                expired_at=now,
            )
            self._sessions[session_id] = expired
            self.expired_total += 1
            self._diagnostics.append(
                Diagnostic(
                    code="session.expired",
                    severity="warning",
                    message="session expired before renewal",
                    details=(
                        ("session_id", session_id),
                        ("expires_at", current.expires_at),
                        ("now", now),
                    ),
                )
            )
            raise RuntimeError("session expired")
        renewed = SessionLease(
            session_id=current.session_id,
            subject=current.subject,
            status=ACTIVE,
            issued_at=current.issued_at,
            expires_at=now + ttl,
            ttl_seconds=ttl,
            renewals=current.renewals + 1,
            attributes=current.attributes,
            last_renewed_at=now,
        )
        self._sessions[session_id] = renewed
        return renewed

    def _sweep(self, now: float) -> Tuple[str, ...]:
        expired_ids: List[str] = []
        for session_id in self._order:
            lease = self._sessions[session_id]
            if lease.status == ACTIVE and lease.is_expired_at(now):
                self._sessions[session_id] = SessionLease(
                    session_id=lease.session_id,
                    subject=lease.subject,
                    status=EXPIRED,
                    issued_at=lease.issued_at,
                    expires_at=lease.expires_at,
                    ttl_seconds=lease.ttl_seconds,
                    renewals=lease.renewals,
                    attributes=lease.attributes,
                    last_renewed_at=lease.last_renewed_at,
                    expired_at=now,
                )
                expired_ids.append(session_id)
        self.expired_total += len(expired_ids)
        self.sweep_count += 1
        self.last_sweep_at = now
        return tuple(expired_ids)

    def expire_sessions(self) -> ExpireReport:
        """Mark every active lease at or past its deadline as expired."""
        if self.state != RUNNING:
            raise RuntimeError(f"cannot expire sessions while {self.state}")
        now = _read_clock(self.clock)
        expired_ids = self._sweep(now)
        active = len(self._active_ids())
        return ExpireReport(
            now=now,
            expired=len(expired_ids),
            expired_ids=expired_ids,
            active_sessions=active,
            total_sessions=len(self._order),
        )

    def session_health(self) -> Dict[str, Any]:
        """Return lifecycle, capacity and expiry health snapshot."""
        now = _read_clock(self.clock)
        active = [self._sessions[sid] for sid in self._active_ids()]
        overdue = [lease for lease in active if lease.is_expired_at(now)]
        expired_total = len(self._order) - len(active)
        next_expiry = min(
            (lease.expires_at for lease in active), default=None
        )
        return {
            "service": self.name,
            "state": self.state,
            "healthy": self.state == RUNNING and not overdue,
            "ready": self.state == RUNNING and len(active) < self.max_sessions,
            "alive": self.state != STOPPED,
            "active_sessions": len(active),
            "overdue_sessions": len(overdue),
            "expired_sessions": expired_total,
            "total_sessions": len(self._order),
            "capacity": self.max_sessions,
            "next_expiry_at": next_expiry,
            "created_total": self.created_total,
            "expired_total": self.expired_total,
            "sweep_count": self.sweep_count,
            "last_sweep_at": self.last_sweep_at,
            "diagnostics": len(self._diagnostics),
            "snapshot_at": now,
        }

    def shutdown(self) -> Dict[str, Any]:
        """Drain intake, sweep due leases once and stop idempotently."""
        if self.state == STOPPED and self._last_shutdown is not None:
            return {
                key: (list(value) if isinstance(value, list) else value)
                for key, value in self._last_shutdown.items()
            }
        self.state = DRAINING
        now = _read_clock(self.clock)
        expired_ids = self._sweep(now)
        self.state = STOPPED
        summary = {
            "state": self.state,
            "now": now,
            "expired": len(expired_ids),
            "expired_ids": list(expired_ids),
            "active_sessions": len(self._active_ids()),
            "total_sessions": len(self._order),
            "health": self.session_health(),
        }
        self._last_shutdown = summary
        return {
            key: (list(value) if isinstance(value, list) else value)
            for key, value in summary.items()
        }

    def session(self, session_id: str) -> SessionLease:
        """Return a stored lease snapshot by id or raise KeyError."""
        if not isinstance(session_id, str):
            raise TypeError("session_id must be a string")
        if session_id not in self._sessions:
            raise KeyError(session_id)
        return self._sessions[session_id]

    def sessions(self) -> Tuple[SessionLease, ...]:
        """Return every stored lease in creation order."""
        return tuple(self._sessions[session_id] for session_id in self._order)

    def diagnostic_records(self) -> List[Dict[str, Any]]:
        """Return JSON-friendly copies of recorded diagnostics."""
        return [item.to_dict() for item in self._diagnostics]


def _require_service(service: Any) -> SessionLeaseService:
    if not isinstance(service, SessionLeaseService):
        raise TypeError("service must be a SessionLeaseService")
    return service


def create_session(
    service: SessionLeaseService,
    subject: str,
    ttl_seconds: Optional[int] = None,
    attributes: Optional[Mapping[str, str]] = None,
) -> SessionLease:
    """Capability wrapper: create a new session lease."""
    return _require_service(service).create_session(
        subject, ttl_seconds, attributes
    )


def renew_session(
    service: SessionLeaseService,
    session_id: str,
    ttl_seconds: Optional[int] = None,
) -> SessionLease:
    """Capability wrapper: renew an active session lease."""
    return _require_service(service).renew_session(session_id, ttl_seconds)


def expire_sessions(service: SessionLeaseService) -> ExpireReport:
    """Capability wrapper: sweep expired session leases."""
    return _require_service(service).expire_sessions()


def session_health(service: SessionLeaseService) -> Dict[str, Any]:
    """Capability wrapper: return session service health."""
    return _require_service(service).session_health()
```

## Tests

### Input

```yaml
clock_start: 1000
max_sessions: 2
default_ttl: 60
max_ttl: 3600
lease:
  subject: user:42
  ttl_seconds: 120
  attributes: {role: editor, tenant: acme}
```

### Expected

```yaml
session_id: ses-000001
issued_at: 1000.0
expires_at: 1120.0
renewed_expires_at: 1200.0
expired_after_sweep: 1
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


def make_service(max_sessions=2, default_ttl=60, max_ttl=3600):
    clock = FixedClock(1000.0)
    service = SessionLeaseService(
        clock,
        max_sessions=max_sessions,
        default_ttl=default_ttl,
        max_ttl=max_ttl,
    )
    return service, clock


def test_create_requires_running_and_validates_inputs():
    service, clock = make_service()
    expect_error(RuntimeError, lambda: create_session(service, "user:42"))
    service.start()
    lease = create_session(
        service,
        "user:42",
        120,
        {"tenant": "acme", "role": "editor"},
    )
    assert lease.session_id == "ses-000001"
    assert lease.status == "active"
    assert lease.issued_at == 1000.0 and lease.expires_at == 1120.0
    assert lease.ttl_seconds == 120 and lease.renewals == 0
    assert lease.attributes == (("role", "editor"), ("tenant", "acme"))
    assert lease.remaining == 120.0
    assert clock.reads == 2
    expect_error(TypeError, lambda: create_session(service, 42))
    expect_error(ValueError, lambda: create_session(service, ""))
    expect_error(ValueError, lambda: create_session(service, "bad subject"))
    expect_error(ValueError, lambda: create_session(service, "user:42", 0))
    expect_error(TypeError, lambda: create_session(service, "user:42", True))
    expect_error(TypeError, lambda: create_session(service, "user:42", 1.5))
    expect_error(ValueError, lambda: create_session(service, "user:42", 3601))
    expect_error(TypeError, lambda: create_session(service, "user:42", 60, ["a"]))
    expect_error(TypeError, lambda: create_session(service, "user:42", 60, {"a": 1}))
    expect_error(ValueError, lambda: create_session(service, "user:42", 60, {"Bad": "v"}))
    expect_error(ValueError, lambda: create_session(service, "user:42", 60, {"a": "x" * 257}))
    expect_error(
        ValueError,
        lambda: create_session(
            service, "user:42", 60, {f"k{i}": "v" for i in range(17)}
        ),
    )
    defaulted = create_session(service, "user:43")
    assert defaulted.ttl_seconds == 60 and defaulted.expires_at == 1060.0
    assert defaulted.session_id == "ses-000002"


def test_capacity_enforced_and_records_diagnostic():
    service, clock = make_service(max_sessions=1)
    service.start()
    create_session(service, "user:1")
    assert service.session_health()["ready"] is False
    expect_error(RuntimeError, lambda: create_session(service, "user:2"))
    health = service.session_health()
    assert health["active_sessions"] == 1 and health["ready"] is False
    assert service.diagnostic_records()[0]["code"] == "session.capacity_exhausted"
    clock.now = 1060.0
    report = expire_sessions(service)
    assert report.expired == 1
    assert service.session_health()["ready"] is True
    second = create_session(service, "user:3")
    assert second.session_id == "ses-000002"


def test_renew_extends_from_current_time_and_preserves_identity():
    service, clock = make_service()
    service.start()
    lease = create_session(service, "user:1", 100, {"tier": "gold"})
    clock.now = 1040.0
    renewed = renew_session(service, lease.session_id)
    assert renewed.expires_at == 1140.0
    assert renewed.issued_at == 1000.0
    assert renewed.renewals == 1
    assert renewed.last_renewed_at == 1040.0
    assert renewed.ttl_seconds == 100
    assert renewed.attributes == (("tier", "gold"),)
    assert service.session(lease.session_id) == renewed
    clock.now = 1050.0
    custom = renew_session(service, lease.session_id, 30)
    assert custom.expires_at == 1080.0 and custom.ttl_seconds == 30
    assert custom.renewals == 2
    expect_error(KeyError, lambda: renew_session(service, "ses-999999"))
    expect_error(TypeError, lambda: renew_session(service, 1))
    expect_error(ValueError, lambda: renew_session(service, lease.session_id, 3601))


def test_renewal_at_or_after_deadline_marks_expired():
    service, clock = make_service()
    service.start()
    lease = create_session(service, "user:1", 50)
    clock.now = 1050.0
    expect_error(RuntimeError, lambda: renew_session(service, lease.session_id))
    expired = service.session(lease.session_id)
    assert expired.status == "expired"
    assert expired.expired_at == 1050.0
    assert service.diagnostic_records()[0]["code"] == "session.expired"
    expect_error(RuntimeError, lambda: renew_session(service, lease.session_id))
    health = service.session_health()
    assert health["active_sessions"] == 0 and health["expired_sessions"] == 1
    assert health["healthy"] is True and health["ready"] is True


def test_expire_sweep_boundary_and_idempotence():
    service, clock = make_service()
    service.start()
    first = create_session(service, "user:1", 60)
    second = create_session(service, "user:2", 120)
    clock.now = 1059.0
    early = expire_sessions(service)
    assert early.expired == 0 and early.expired_ids == ()
    assert service.session_health()["overdue_sessions"] == 0
    clock.now = 1060.0
    before = service.session_health()
    assert before["overdue_sessions"] == 1 and before["healthy"] is False
    report = expire_sessions(service)
    assert report.now == 1060.0
    assert report.expired == 1 and report.expired_ids == (first.session_id,)
    assert report.active_sessions == 1 and report.total_sessions == 2
    assert service.session(first.session_id).status == "expired"
    assert service.session(first.session_id).expired_at == 1060.0
    assert service.session(second.session_id).status == "active"
    assert service.session_health()["healthy"] is True
    clock.now = 1060.0
    again = expire_sessions(service)
    assert again.expired == 0 and again.expired_ids == ()
    assert service.session_health()["sweep_count"] == 3


def test_health_snapshot_fields_and_next_expiry():
    service, clock = make_service()
    service.start()
    empty = session_health(service)
    assert empty["healthy"] is True and empty["ready"] is True
    assert empty["next_expiry_at"] is None
    assert empty["active_sessions"] == 0 and empty["total_sessions"] == 0
    first = create_session(service, "user:1", 30)
    second = create_session(service, "user:2", 10)
    snapshot = session_health(service)
    assert snapshot["active_sessions"] == 2
    assert snapshot["next_expiry_at"] == second.expires_at
    assert snapshot["capacity"] == 2 and snapshot["ready"] is False
    assert snapshot["created_total"] == 2
    assert snapshot["snapshot_at"] == 1000.0
    assert first.expires_at == 1030.0 and second.expires_at == 1010.0


def test_shutdown_drains_sweeps_and_is_idempotent():
    service, clock = make_service()
    service.start()
    due = create_session(service, "user:1", 30)
    active = create_session(service, "user:2", 120)
    clock.now = 1040.0
    summary = service.shutdown()
    assert summary["state"] == "stopped"
    assert summary["expired"] == 1 and summary["expired_ids"] == [due.session_id]
    assert summary["active_sessions"] == 1
    assert summary["total_sessions"] == 2
    assert summary["health"]["alive"] is False
    assert service.session(due.session_id).status == "expired"
    assert service.session(active.session_id).status == "active"
    clock.now = 2000.0
    repeated = service.shutdown()
    assert repeated == summary
    expect_error(RuntimeError, lambda: create_session(service, "user:3"))
    expect_error(RuntimeError, lambda: renew_session(service, active.session_id))
    expect_error(RuntimeError, lambda: expire_sessions(service))
    expect_error(RuntimeError, service.start)
    assert service.session_health()["overdue_sessions"] == 1


def test_created_shutdown_and_clock_errors():
    service, clock = make_service()
    summary = service.shutdown()
    assert summary["state"] == "stopped" and summary["expired"] == 0
    assert summary["health"]["alive"] is False
    clock_bad = FixedClock(1000.0)
    broken = SessionLeaseService(clock_bad)
    broken.start()
    clock_bad.now = float("nan")
    expect_error(ValueError, lambda: create_session(broken, "user:1"))
    expect_error(ValueError, lambda: expire_sessions(broken))
    expect_error(ValueError, lambda: session_health(broken))
    assert broken.sessions() == ()


def test_constructor_and_wrapper_validation():
    clock = FixedClock()
    expect_error(TypeError, lambda: SessionLeaseService("clock"))
    expect_error(TypeError, lambda: SessionLeaseService(clock, max_sessions=True))
    expect_error(ValueError, lambda: SessionLeaseService(clock, max_sessions=0))
    expect_error(ValueError, lambda: SessionLeaseService(clock, max_ttl=0))
    expect_error(ValueError, lambda: SessionLeaseService(clock, default_ttl=10, max_ttl=5))
    expect_error(TypeError, lambda: create_session(object(), "user:1"))
    expect_error(TypeError, lambda: renew_session(object(), "ses-1"))
    expect_error(TypeError, lambda: expire_sessions(object()))
    expect_error(TypeError, lambda: session_health(object()))
    service, _ = make_service()
    service.start()
    expect_error(KeyError, lambda: service.session("missing"))
    expect_error(TypeError, lambda: service.session(5))
    expect_error(ValueError, lambda: SessionLease("", "u", "active", 1.0, 2.0, 1))
    expect_error(ValueError, lambda: SessionLease("s", "u", "active", 2.0, 1.0, 1))
    expect_error(ValueError, lambda: SessionLease("s", "u", "revoked", 1.0, 2.0, 1))
    assert SessionLease("s", "u", "active", 1.0, 2.0, 1).remaining == 1.0
```

## Examples

### Create, renew and sweep a lease

```python
class ExampleClock:
    def __init__(self, now: float = 1000.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


example_clock = ExampleClock(1000.0)
service = SessionLeaseService(example_clock, max_sessions=2, default_ttl=60)
service.start()
lease = create_session(
    service,
    "user:42",
    120,
    {"role": "editor", "tenant": "acme"},
)
print("created:", lease.session_id, lease.expires_at, lease.to_dict())
example_clock.now = 1080.0
renewed = renew_session(service, lease.session_id)
print("renewed:", renewed.expires_at, "renewals:", renewed.renewals)
example_clock.now = 1200.0
report = expire_sessions(service)
print("sweep:", report.to_dict())
print("health:", session_health(service))
```

### Track overdue leases before sweeping

```python
example_clock = ExampleClock(1000.0)
service = SessionLeaseService(example_clock, max_sessions=2)
service.start()
create_session(service, "user:1", 30)
create_session(service, "user:2", 90)
example_clock.now = 1040.0
before = session_health(service)
print("overdue:", before["overdue_sessions"], "healthy:", before["healthy"])
print("ready while full:", before["ready"])
swept = expire_sessions(service)
print("expired ids:", swept.expired_ids, "active:", swept.active_sessions)
print("after sweep healthy:", session_health(service)["healthy"])
print("freed capacity:", session_health(service)["ready"])
```

### Graceful drain during shutdown

```python
clock = ExampleClock(5000.0)
service = SessionLeaseService(clock, max_sessions=3)
service.start()
due = service.create_session("user:1", 100)
active = service.create_session("user:2", 1000)
clock.now = 5100.0
summary = service.shutdown()
print("shutdown:", summary["state"], "expired:", summary["expired_ids"])
print("still active:", service.session(active.session_id).status)
print("idempotent:", service.shutdown() == summary)
try:
    service.create_session("user:3")
except RuntimeError as exc:
    print("rejected after stop:", exc)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-session-service`, four declared capabilities |
| Lifecycle state machine | Conformant | `created`, `running`, `draining`, `stopped` enforced and tested |
| Bounded active capacity | Conformant | Capacity rejection, diagnostic and capacity release tested |
| Deterministic identifiers | Conformant | Sequential `ses-000001` identifiers verified |
| TTL validation and renewal | Conformant | Bounds, default TTL, custom renewal and clock anchoring tested |
| Expiry boundary semantics | Conformant | Early, exact-deadline and repeated sweeps tested |
| Overdue health degradation | Conformant | Unswept overdue lease flips healthy false |
| Idempotent shutdown drain | Conformant | Cached summary, final sweep and post-stop rejection tested |
| Injected clock | Conformant | Fixed clock read counts and non-finite rejection tested |
| No external side effects | Conformant | Standard library only, in-memory lease map |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid subject, TTL or attributes | Raises `TypeError` or `ValueError` before lease creation | Correct the request |
| Create before start or after stop | Raises `RuntimeError` | Start a running service or create a new instance |
| Active capacity reached | Raises `RuntimeError`, records capacity diagnostic | Sweep expired leases or raise capacity |
| Renew unknown session | Raises `KeyError` | Use a valid session identifier |
| Renew expired or overdue session | Overdue lease marked expired, raises `RuntimeError`, diagnostic recorded | Create a new lease |
| Renew after stop | Raises `RuntimeError` | Lease cannot be renewed on a stopped service |
| Expire before start or after stop | Raises `RuntimeError` | Perform sweeps while running |
| Non-finite or invalid clock | Raises before mutating leases or health | Inject a finite deterministic clock |
| Shutdown with overdue leases | Final sweep expires due leases; summary reports remaining active | Inspect summary and health |
| Active lease not yet due at shutdown | Remains active for audit but cannot renew after stop | Create a new service for new sessions |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `SessionLease` | `SessionLease(session_id, subject, status, issued_at, expires_at, ttl_seconds, ...)` | Immutable lease snapshot |
| `SessionLeaseService` | `SessionLeaseService(clock, max_sessions=1000, default_ttl=300, max_ttl=86400)` | Service instance |
| `create_session` | `create_session(service, subject, ttl_seconds=None, attributes=None)` | `SessionLease` |
| `renew_session` | `renew_session(service, session_id, ttl_seconds=None)` | Renewed `SessionLease` |
| `expire_sessions` | `expire_sessions(service)` | `ExpireReport` |
| `session_health` | `session_health(service)` | Health mapping |
| `session` | `service.session(session_id)` | Stored `SessionLease` |
| `sessions` | `service.sessions()` | Tuple of leases in creation order |
| `shutdown` | `service.shutdown()` | Cached final summary |
| `diagnostic_records` | `service.diagnostic_records()` | JSON-friendly diagnostics |

## Related Modules

- [Worker Health Service](./service.mam) — base lifecycle and drain pattern
- [Webhook Delivery Service](./webhook-service.mam) — injected clock and retry deadlines
- [Metrics Aggregation Service](./metrics-service.mam) — bounded buffer and flush lifecycle
- [Cron Scheduler Service](./scheduler-service.mam) — UTC clock scheduling and pause control
- [Service System](../system.mam) — composition root for this example folder
- [TTL Cache Component](../../component/modules/cache.mam) — time-to-live eviction component

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Service templates](../../../templates/service/)
- [Service example README](../README.md)
- [Service Example System](../system.mam)
