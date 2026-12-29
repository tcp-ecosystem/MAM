---
# MAM Metadata
id: example-scheduler-service
name: Cron Scheduler Service
version: 2.0.0
type: service

author: MAM Team

description: >
  A deterministic cron scheduler service with validated five-field cron
  expressions, injected clock and UTC next-run calculation, isolated job
  failures, pause and resume controls, structured diagnostics, and health
  reporting without threads, timers, network or filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - service
  - scheduler
  - cron

dependencies: []

capabilities:
  - register_job
  - tick_scheduler
  - scheduler_health
  - pause_scheduler

permissions:
  filesystem:
    - read
---

# Cron Scheduler Service

## Purpose

A scheduler owns the clock on behalf of other work: jobs declare when they
should run, the service decides what is due on each tick, invokes handlers,
isolates failures so one bad job cannot starve its neighbours, and computes the
next occurrence from UTC calendar fields. This module implements that contract
deterministically. It never sleeps, sets timers, spawns threads, or reads the
wall clock; a caller supplies an injected clock and calls `tick_scheduler()`
whenever the runtime advances.

Cron expressions use the familiar five fields: minute, hour, day of month,
month and day of week, evaluated in UTC. The parser supports wildcards, comma
lists, inclusive ranges, steps and stepped ranges, then precomputes sorted
allowed values for fast, reproducible matching and next-run calculation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| clock | object | Yes | Callable returning finite epoch seconds interpreted as UTC |
| max_jobs_per_tick | number | No | Default due-job cap per tick, defaults to 100 |
| job_id | string | Yes | Unique lowercase identifier matching `^[a-z][a-z0-9_-]{0,63}$` |
| schedule | string | Yes | Five-field cron expression or a `CronExpression` instance |
| handler | object | Yes | Callable receiving a context mapping for each due job |
| paused | boolean | No | Target state for `pause_scheduler`, defaults to true |
| limit | number | No | Optional per-call cap overriding `max_jobs_per_tick` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| job_id | string | Registered job identifier |
| next_run_at | number | Next UTC epoch second when the job is due |
| fired | number | Jobs invoked during a tick |
| succeeded | number | Jobs whose handler returned normally |
| failed | number | Jobs whose handler raised |
| skipped | number | Jobs not due at the tick timestamp |
| runs | array | Per-job outcome mappings for a tick |
| healthy | boolean | True when running and the last tick had no failures |
| ready | boolean | True when running and able to accept ticks |
| paused | boolean | True when scheduler state is `paused` |
| due_jobs | number | Registered jobs due at the current clock reading |

## Capabilities

### register_job

Validate a unique job id, parse the cron schedule, require a callable handler
and compute the first `next_run_at` strictly after the current clock reading.
Registration is allowed in `created` and `running` states, rejected while
paused, draining or stopped, and duplicate ids raise `ValueError` without
changing existing jobs.

### tick_scheduler

Read the clock once, select every job with `next_run_at <= now`, sort due jobs
by `(next_run_at, job_id)` and invoke at most the tick limit. Each handler
receives a context mapping with `job_id`, `scheduled_for` and `now`. Handler
exceptions are captured as failed run records and diagnostics; successful jobs
record their return value. Every attempted job is rescheduled with
`next_run_at = schedule.next_after(now)`, coalescing missed occurrences instead
of replaying a backlog.

### scheduler_health

Return a point-in-time mapping with lifecycle state, liveness, readiness,
paused flag, job count, due-job count, total runs, total failures, last tick
timestamp and diagnostics count. Health is degraded when the most recent tick
contained at least one failed job and recovers after a clean tick.

### pause_scheduler

Pause a running scheduler or resume a paused one. With `paused=True` the state
moves from `running` to `paused`; with `paused=False` it moves from `paused`
back to `running`. Calling pause in the requested state is an idempotent no-op,
and both invalid transitions and non-boolean values raise. Paused ticks return
an empty report without invoking handlers or moving job schedules.

## Rules

- Cron expressions have exactly five whitespace-separated fields in the order
  minute, hour, day of month, month, day of week.
- Allowed values are minutes 0-59, hours 0-23, days of month 1-31, months
  1-12 and days of week 0-7 where both 0 and 7 mean Sunday.
- Each field accepts `*`, single values, comma lists, inclusive ranges `a-b`,
  steps `*/n` and stepped ranges `a-b/n`; step values must be positive and
  ranges must be ascending and in bounds.
- Day-of-month and day-of-week use classic cron semantics: when both are
  restricted a day matches if either matches; when one is a wildcard only the
  other constrains the day.
- A job's first run is strictly after registration time; a tick at exactly
  `next_run_at` fires the job, then schedules the next occurrence strictly
  after the tick timestamp.
- Due jobs fire in deterministic `(next_run_at, job_id)` order and are bounded
  by `limit` or `max_jobs_per_tick`; remaining due jobs wait for the next tick.
- One handler exception never prevents other due jobs from running.
- Missed intervals are coalesced: a late tick runs a job once and schedules the
  next occurrence from the current tick time.
- Job ids are unique, lowercase identifiers; registration after shutdown and
  ticks while stopped raise `RuntimeError`.
- Paused schedulers reject registration and return zero-fired ticks while
  preserving every job and its next-run timestamp.
- Standard library only; no network, filesystem, wall-clock, threads or timers.

## Lifecycle

| State | Meaning | Register | Tick | Pause | Shutdown |
|-------|---------|----------|------|-------|----------|
| `created` | Constructed, no tick yet | Allowed | Rejected | Rejected | Allowed |
| `running` | Normal scheduling | Allowed | Fires due jobs | Moves to paused | Allowed |
| `paused` | Suspended scheduling | Rejected | Returns paused report | Resumes to running | Allowed |
| `draining` | Transient shutdown state | Rejected | Rejected | Rejected | Moves to stopped |
| `stopped` | Terminal state | Rejected | Rejected | Rejected | No-op summary |

`start()` moves `created` to `running`; starting a running scheduler is a no-op
and starting a stopped one raises `RuntimeError`. `shutdown()` transitions
through `draining` to `stopped`, after which all mutating and tick operations
are rejected.

## Health and Readiness

`scheduler_health()` reports `ready` only in the `running` state. `healthy` is
true in the running state unless the most recent tick recorded at least one job
failure, so operators can react to failures without restarting the service.
`due_jobs` counts jobs whose `next_run_at` is at or before the current injected
clock reading, making backlog pressure visible before the next tick. A paused
scheduler remains `alive` but is neither healthy nor ready until resumed.

## Shutdown and Drain

`scheduler_shutdown` is exposed as `service.shutdown()` and is synchronous: it
enters `draining`, records the stop timestamp from the injected clock, and
moves to `stopped`. Because handlers execute inside `tick_scheduler()` calls,
there is no background in-flight work to wait for; any jobs still due remain
listed in the final health snapshot as due work, and terminal state guarantees
they will never fire unless the operator transfers them to a new scheduler.

## Workflow

```mermaid
flowchart TD
    A[created] -->|start| B[running]
    B -->|register_job| C[parse cron and compute next_run_at]
    C --> B
    B -->|tick_scheduler| D[read clock once]
    D --> E[select due jobs sorted by next_run_at and id]
    E --> F{job limit reached}
    F -->|yes| G[leave remaining due jobs for next tick]
    F -->|no| H[invoke handler with context]
    H -->|returns| I[record success and reschedule]
    H -->|raises| J[record failure diagnostic and reschedule]
    I --> K[return TickReport]
    J --> K
    B -->|pause_scheduler true| L[paused]
    L -->|pause_scheduler false| B
    B -->|shutdown| M[draining then stopped]
```

## Python

```python
"""Deterministic UTC cron scheduler service with injected clock."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, FrozenSet, List, Mapping, Optional, Sequence, Tuple, Union

__all__ = [
    "CREATED",
    "RUNNING",
    "PAUSED",
    "DRAINING",
    "STOPPED",
    "Diagnostic",
    "CronExpression",
    "JobRecord",
    "RunRecord",
    "TickReport",
    "CronSchedulerService",
    "register_job",
    "tick_scheduler",
    "scheduler_health",
    "pause_scheduler",
]

CREATED = "created"
RUNNING = "running"
PAUSED = "paused"
DRAINING = "draining"
STOPPED = "stopped"

JOB_ID_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")
FIELD_BOUNDS = ((0, 59), (0, 23), (1, 31), (1, 12), (0, 7))
HORIZON_DAYS = 367


def _require_int(value: Any, label: str, minimum: int = 1) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if value < minimum:
        raise ValueError(f"{label} must be at least {minimum}")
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


def _parse_field(text: str, low: int, high: int, label: str) -> FrozenSet[int]:
    if not text:
        raise ValueError(f"empty cron field for {label}")
    values: set[int] = set()
    for part in text.split(","):
        if not part:
            raise ValueError(f"empty cron list item in {label}")
        step = 1
        base = part
        if "/" in part:
            pieces = part.split("/")
            if len(pieces) != 2 or not pieces[1].isdigit():
                raise ValueError(f"invalid cron step in {label}: {part!r}")
            base = pieces[0]
            step = int(pieces[1])
            if step < 1:
                raise ValueError(f"cron step must be positive in {label}")
        if base == "*":
            start, end = low, high
        elif "-" in base:
            pieces = base.split("-")
            if len(pieces) != 2 or not pieces[0].isdigit() or not pieces[1].isdigit():
                raise ValueError(f"invalid cron range in {label}: {part!r}")
            start, end = int(pieces[0]), int(pieces[1])
            if start > end:
                raise ValueError(f"descending cron range in {label}: {part!r}")
        else:
            if not base.isdigit():
                raise ValueError(f"invalid cron value in {label}: {part!r}")
            start = int(base)
            end = high if "/" in part else start
        if start < low or end > high:
            raise ValueError(f"cron value out of range in {label}: {part!r}")
        for value in range(start, end + 1, step):
            values.add(value)
    if not values:
        raise ValueError(f"cron field matched no values for {label}")
    return frozenset(values)


@dataclass(frozen=True)
class CronExpression:
    """Validated five-field UTC cron expression."""

    expression: str
    minutes: Tuple[int, ...]
    hours: Tuple[int, ...]
    days_of_month: Tuple[int, ...]
    months: Tuple[int, ...]
    days_of_week: Tuple[int, ...]
    dom_wildcard: bool
    dow_wildcard: bool

    @classmethod
    def parse(cls, expression: Any) -> "CronExpression":
        """Parse and validate a five-field cron expression."""
        if not isinstance(expression, str):
            raise TypeError("schedule must be a string or CronExpression")
        normalized = " ".join(expression.split())
        fields = normalized.split(" ")
        if len(fields) != 5:
            raise ValueError("cron expression must have exactly five fields")
        labels = ("minute", "hour", "day-of-month", "month", "day-of-week")
        parsed: List[FrozenSet[int]] = []
        for index, field in enumerate(fields):
            low, high = FIELD_BOUNDS[index]
            parsed.append(_parse_field(field, low, high, labels[index]))
        days_of_week = set(parsed[4])
        if 7 in days_of_week:
            days_of_week.discard(7)
            days_of_week.add(0)
        return cls(
            expression=normalized,
            minutes=tuple(sorted(parsed[0])),
            hours=tuple(sorted(parsed[1])),
            days_of_month=tuple(sorted(parsed[2])),
            months=tuple(sorted(parsed[3])),
            days_of_week=tuple(sorted(days_of_week)),
            dom_wildcard=fields[2] == "*",
            dow_wildcard=fields[4] == "*",
        )

    def matches_day(self, day: datetime) -> bool:
        """Return whether a UTC datetime's calendar day matches."""
        if day.month not in self.months:
            return False
        dom_ok = day.day in self.days_of_month
        cron_dow = (day.weekday() + 1) % 7
        dow_ok = cron_dow in self.days_of_week
        if self.dom_wildcard and self.dow_wildcard:
            return True
        if self.dom_wildcard:
            return dow_ok
        if self.dow_wildcard:
            return dom_ok
        return dom_ok or dow_ok

    def matches(self, timestamp: float) -> bool:
        """Return whether an epoch second matches the expression in UTC."""
        moment = datetime.fromtimestamp(timestamp, tz=timezone.utc)
        return (
            moment.second == 0
            and moment.microsecond == 0
            and moment.minute in self.minutes
            and moment.hour in self.hours
            and self.matches_day(moment)
        )

    def next_after(self, timestamp: float) -> float:
        """Return the first matching epoch second strictly after timestamp."""
        if isinstance(timestamp, bool) or not isinstance(timestamp, (int, float)):
            raise TypeError("timestamp must be a number")
        tstamp = float(timestamp)
        if not math.isfinite(tstamp):
            raise ValueError("timestamp must be finite")
        next_minute = math.floor(tstamp / 60.0) + 1
        start = datetime.fromtimestamp(next_minute * 60, tz=timezone.utc)
        cursor = start.replace(hour=0, minute=0, second=0, microsecond=0)
        for offset in range(HORIZON_DAYS):
            day = cursor + timedelta(days=offset)
            if not self.matches_day(day):
                continue
            for hour in self.hours:
                if offset == 0 and hour < start.hour:
                    continue
                for minute in self.minutes:
                    if offset == 0 and hour == start.hour and minute < start.minute:
                        continue
                    candidate = day + timedelta(hours=hour, minutes=minute)
                    return candidate.timestamp()
        raise ValueError("no matching run within the scheduling horizon")

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly cron summary."""
        return {
            "expression": self.expression,
            "minutes": list(self.minutes),
            "hours": list(self.hours),
            "days_of_month": list(self.days_of_month),
            "months": list(self.months),
            "days_of_week": list(self.days_of_week),
        }


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted when a job handler fails."""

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


@dataclass
class JobRecord:
    """Mutable schedule and counters for one registered job."""

    job_id: str
    schedule: CronExpression
    handler: Callable[[Mapping[str, Any]], Any]
    next_run_at: float
    registered_at: float
    runs: int = 0
    failures: int = 0
    last_run_at: Optional[float] = None
    last_error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly job snapshot without handler reference."""
        return {
            "job_id": self.job_id,
            "schedule": self.schedule.expression,
            "next_run_at": self.next_run_at,
            "registered_at": self.registered_at,
            "runs": self.runs,
            "failures": self.failures,
            "last_run_at": self.last_run_at,
            "last_error": self.last_error,
        }


@dataclass(frozen=True)
class RunRecord:
    """Outcome of one job invocation during a tick."""

    job_id: str
    scheduled_for: float
    ok: bool
    value: Any = None
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly run record."""
        payload: Dict[str, Any] = {
            "job_id": self.job_id,
            "scheduled_for": self.scheduled_for,
            "ok": self.ok,
        }
        if self.ok:
            payload["value"] = self.value
        else:
            payload["error"] = self.error
        return payload


@dataclass(frozen=True)
class TickReport:
    """Summary of one scheduler tick."""

    now: float
    fired: int
    succeeded: int
    failed: int
    skipped: int
    state: str
    runs: Tuple[RunRecord, ...] = ()
    diagnostics: Tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly tick report."""
        return {
            "now": self.now,
            "fired": self.fired,
            "succeeded": self.succeeded,
            "failed": self.failed,
            "skipped": self.skipped,
            "state": self.state,
            "runs": [item.to_dict() for item in self.runs],
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


class CronSchedulerService:
    """UTC cron scheduler driven exclusively by explicit ticks."""

    name = "cron-scheduler"

    def __init__(
        self,
        clock: Callable[[], float],
        max_jobs_per_tick: int = 100,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.max_jobs_per_tick = _require_int(
            max_jobs_per_tick, "max_jobs_per_tick", 1
        )
        self.state = CREATED
        self._jobs: Dict[str, JobRecord] = {}
        self._diagnostics: List[Diagnostic] = []
        self.last_tick_at: Optional[float] = None
        self.last_tick_failed = False
        self.total_runs = 0
        self.total_failures = 0
        self.stopped_at: Optional[float] = None

    def start(self) -> Dict[str, Any]:
        """Move from created to running; running start is a no-op."""
        if self.state == STOPPED:
            raise RuntimeError("scheduler cannot be restarted once stopped")
        if self.state == CREATED:
            self.state = RUNNING
        return self.scheduler_health()

    def _require_active(self, action: str) -> None:
        if self.state == STOPPED:
            raise RuntimeError(f"cannot {action} while stopped")

    def register_job(
        self,
        job_id: str,
        schedule: Union[str, CronExpression],
        handler: Callable[[Mapping[str, Any]], Any],
    ) -> JobRecord:
        """Register a unique cron job and compute its first run."""
        if self.state not in (CREATED, RUNNING):
            raise RuntimeError(f"cannot register job while {self.state}")
        if not isinstance(job_id, str):
            raise TypeError("job_id must be a string")
        if not JOB_ID_RE.match(job_id):
            raise ValueError("job_id must be a lowercase identifier")
        if job_id in self._jobs:
            raise ValueError(f"duplicate job_id: {job_id}")
        if not callable(handler):
            raise TypeError("handler must be callable")
        expression = (
            schedule
            if isinstance(schedule, CronExpression)
            else CronExpression.parse(schedule)
        )
        now = _read_clock(self.clock)
        next_run = expression.next_after(now)
        record = JobRecord(
            job_id=job_id,
            schedule=expression,
            handler=handler,
            next_run_at=next_run,
            registered_at=now,
        )
        self._jobs[job_id] = record
        return record

    def _run_job(self, job: JobRecord, now: float) -> Tuple[RunRecord, Diagnostic]:
        scheduled_for = job.next_run_at
        job.next_run_at = job.schedule.next_after(now)
        job.last_run_at = now
        job.runs += 1
        self.total_runs += 1
        context = {"job_id": job.job_id, "scheduled_for": scheduled_for, "now": now}
        try:
            value = job.handler(context)
        except Exception as exc:
            job.failures += 1
            self.total_failures += 1
            job.last_error = type(exc).__name__
            diagnostic = Diagnostic(
                code="scheduler.job_failed",
                severity="error",
                message=f"job {job.job_id} raised {type(exc).__name__}",
                details=(
                    ("job_id", job.job_id),
                    ("scheduled_for", scheduled_for),
                    ("error", type(exc).__name__),
                    ("next_run_at", job.next_run_at),
                ),
            )
            self._diagnostics.append(diagnostic)
            return RunRecord(job.job_id, scheduled_for, False, error=type(exc).__name__), diagnostic
        job.last_error = None
        return RunRecord(job.job_id, scheduled_for, True, value=value), None

    def tick_scheduler(self, limit: Optional[int] = None) -> TickReport:
        """Invoke due jobs and reschedule each attempted job."""
        if self.state == STOPPED:
            raise RuntimeError("cannot tick while stopped")
        if self.state == CREATED:
            raise RuntimeError("cannot tick before start")
        cap = (
            self.max_jobs_per_tick
            if limit is None
            else _require_int(limit, "limit", 1)
        )
        now = _read_clock(self.clock)
        if self.state == PAUSED:
            return TickReport(now, 0, 0, 0, 0, self.state, (), ())
        due = sorted(
            (job for job in self._jobs.values() if job.next_run_at <= now),
            key=lambda job: (job.next_run_at, job.job_id),
        )
        skipped = max(0, len(due) - cap)
        selected = due[:cap]
        runs: List[RunRecord] = []
        diagnostics: List[Diagnostic] = []
        for job in selected:
            run, diagnostic = self._run_job(job, now)
            runs.append(run)
            if diagnostic is not None:
                diagnostics.append(diagnostic)
        failed = sum(1 for run in runs if not run.ok)
        self.last_tick_at = now
        self.last_tick_failed = failed > 0
        return TickReport(
            now=now,
            fired=len(runs),
            succeeded=len(runs) - failed,
            failed=failed,
            skipped=skipped,
            state=self.state,
            runs=tuple(runs),
            diagnostics=tuple(diagnostics),
        )

    def scheduler_health(self) -> Dict[str, Any]:
        """Return lifecycle, job and due-count health snapshot."""
        now = _read_clock(self.clock)
        due = sum(1 for job in self._jobs.values() if job.next_run_at <= now)
        next_run = min(
            (job.next_run_at for job in self._jobs.values()), default=None
        )
        return {
            "service": self.name,
            "state": self.state,
            "healthy": self.state == RUNNING and not self.last_tick_failed,
            "ready": self.state == RUNNING,
            "paused": self.state == PAUSED,
            "alive": self.state != STOPPED,
            "jobs_total": len(self._jobs),
            "due_jobs": due,
            "next_run_at": next_run,
            "total_runs": self.total_runs,
            "total_failures": self.total_failures,
            "last_tick_at": self.last_tick_at,
            "diagnostics": len(self._diagnostics),
            "stopped_at": self.stopped_at,
        }

    def pause_scheduler(self, paused: bool = True) -> Dict[str, Any]:
        """Pause a running scheduler or resume a paused scheduler."""
        if not isinstance(paused, bool):
            raise TypeError("paused must be a boolean")
        if self.state in (CREATED, DRAINING, STOPPED):
            raise RuntimeError(f"cannot change pause while {self.state}")
        if paused and self.state == RUNNING:
            self.state = PAUSED
        elif not paused and self.state == PAUSED:
            self.state = RUNNING
        return self.scheduler_health()

    def shutdown(self) -> Dict[str, Any]:
        """Stop the scheduler; repeated calls return the same snapshot."""
        if self.state == STOPPED:
            return self.scheduler_health()
        self.state = DRAINING
        self.stopped_at = _read_clock(self.clock)
        self.state = STOPPED
        return self.scheduler_health()

    def job(self, job_id: str) -> JobRecord:
        """Return a registered job by id or raise KeyError."""
        if not isinstance(job_id, str):
            raise TypeError("job_id must be a string")
        if job_id not in self._jobs:
            raise KeyError(job_id)
        return self._jobs[job_id]

    def diagnostic_records(self) -> List[Dict[str, Any]]:
        """Return JSON-friendly failure diagnostics."""
        return [item.to_dict() for item in self._diagnostics]


def _require_service(service: Any) -> CronSchedulerService:
    if not isinstance(service, CronSchedulerService):
        raise TypeError("service must be a CronSchedulerService")
    return service


def register_job(
    service: CronSchedulerService,
    job_id: str,
    schedule: Union[str, CronExpression],
    handler: Callable[[Mapping[str, Any]], Any],
) -> JobRecord:
    """Capability wrapper: register one cron job."""
    return _require_service(service).register_job(job_id, schedule, handler)


def tick_scheduler(
    service: CronSchedulerService, limit: Optional[int] = None
) -> TickReport:
    """Capability wrapper: execute one scheduler tick."""
    return _require_service(service).tick_scheduler(limit)


def scheduler_health(service: CronSchedulerService) -> Dict[str, Any]:
    """Capability wrapper: return scheduler health."""
    return _require_service(service).scheduler_health()


def pause_scheduler(
    service: CronSchedulerService, paused: bool = True
) -> Dict[str, Any]:
    """Capability wrapper: pause or resume the scheduler."""
    return _require_service(service).pause_scheduler(paused)
```

## Tests

### Input

```yaml
clock: 1704067200
schedule: "*/15 * * * *"
job_id: report
handler: records calls
```

### Expected

```yaml
first_next_run_at: 1704068100
paused_tick_fired: 0
resumed_tick_fired: 1
next_run_after_tick: 1704069000
```

```python
class FixedClock:
    def __init__(self, start: float = 1704067200.0) -> None:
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


def make_scheduler(start=1704067200.0, cap=100):
    clock = FixedClock(start)
    service = CronSchedulerService(clock, max_jobs_per_tick=cap)
    return service, clock


def test_cron_parsing_and_next_run():
    cron = CronExpression.parse("*/15 * * * *")
    assert cron.minutes == (0, 15, 30, 45)
    assert cron.next_after(1704067200.0) == 1704068100.0
    assert cron.matches(1704068100.0) is True
    assert cron.matches(1704068101.0) is False
    weekly = CronExpression.parse("0 9 * * 1-5")
    assert CronExpression.parse("30 8 1,15 * *").next_after(1704067200.0) == 1704097800.0
    assert CronExpression.parse("0 0 * * 7").next_after(1704067200.0) == 1704585600.0
    stepped = CronExpression.parse("5-25/10 1-3/1 * * *")
    assert stepped.minutes == (5, 15, 25)
    assert stepped.hours == (1, 2, 3)
    assert weekly.next_after(1704067200.0) == 1704099600.0
    assert weekly.matches(1704099600.0) is True


def test_cron_rejects_invalid_expressions():
    bad = [
        "",
        "* * * *",
        "* * * * * *",
        "60 * * * *",
        "* 24 * * *",
        "* * 0 * *",
        "* * * 13 *",
        "* * * * 8",
        "5-1 * * * *",
        "*/0 * * * *",
        "*/x * * * *",
        "1,,2 * * * *",
        "* * * * MON",
        "abc * * * *",
    ]
    for expression in bad:
        expect_error(ValueError, lambda item=expression: CronExpression.parse(item))
    expect_error(TypeError, lambda: CronExpression.parse(123))


def test_register_validates_and_computes_first_run():
    service, clock = make_scheduler()
    expect_error(RuntimeError, lambda: tick_scheduler(service))
    service.start()
    job = register_job(service, "report", "*/15 * * * *", lambda ctx: ctx["job_id"])
    assert job.next_run_at == 1704068100.0
    assert job.registered_at == 1704067200.0
    assert clock.reads == 2
    expect_error(ValueError, lambda: register_job(service, "report", "* * * * *", lambda ctx: None))
    expect_error(ValueError, lambda: register_job(service, "Bad", "* * * * *", lambda ctx: None))
    expect_error(ValueError, lambda: register_job(service, "other", "bad", lambda ctx: None))
    expect_error(TypeError, lambda: register_job(service, "other", "* * * * *", "nope"))
    expect_error(TypeError, lambda: register_job(123, "* * * * *", lambda ctx: None))
    assert scheduler_health(service)["jobs_total"] == 1


def test_tick_fires_due_jobs_in_order_and_reschedules():
    calls = []
    service, clock = make_scheduler()
    service.start()
    register_job(service, "b-job", "*/15 * * * *", lambda ctx: calls.append(("b", ctx["now"])))
    register_job(service, "a-job", "*/15 * * * *", lambda ctx: calls.append(("a", ctx["now"])))
    clock.now = 1704068100.0
    assert scheduler_health(service)["due_jobs"] == 2
    report = tick_scheduler(service)
    assert report.fired == 2 and report.succeeded == 2 and report.failed == 0
    assert [run.job_id for run in report.runs] == ["a-job", "b-job"]
    assert calls == [("a", 1704068100.0), ("b", 1704068100.0)]
    assert service.job("a-job").next_run_at == 1704069000.0
    assert scheduler_health(service)["due_jobs"] == 0
    empty = tick_scheduler(service)
    assert empty.fired == 0 and empty.skipped == 0
    assert service.job("a-job").runs == 1


def test_tick_limit_leaves_remaining_due_jobs():
    service, clock = make_scheduler()
    service.start()
    for job_id in ("alpha", "beta", "gamma"):
        register_job(service, job_id, "* * * * *", lambda ctx: ctx["job_id"])
    clock.now = 1704067260.0
    first = tick_scheduler(service, limit=2)
    assert first.fired == 2 and first.skipped == 1
    assert [run.job_id for run in first.runs] == ["alpha", "beta"]
    assert scheduler_health(service)["due_jobs"] == 1
    second = tick_scheduler(service, limit=2)
    assert [run.job_id for run in second.runs] == ["gamma"]
    expect_error(ValueError, lambda: tick_scheduler(service, limit=0))


def test_handler_failure_is_isolated_and_health_recovers():
    service, clock = make_scheduler()
    service.start()

    def failing(ctx):
        raise ValueError("boom")

    register_job(service, "bad", "* * * * *", failing)
    register_job(service, "good", "* * * * *", lambda ctx: "ok")
    clock.now = 1704067260.0
    report = tick_scheduler(service)
    assert report.fired == 2 and report.failed == 1 and report.succeeded == 1
    assert report.diagnostics[0].code == "scheduler.job_failed"
    assert report.diagnostics[0].details[2] == ("error", "ValueError")
    assert service.job("bad").failures == 1
    assert service.job("bad").last_error == "ValueError"
    assert service.job("bad").next_run_at == 1704067320.0
    health = scheduler_health(service)
    assert health["healthy"] is False and health["ready"] is True
    assert service.diagnostic_records()[0]["details"]["job_id"] == "bad"


def test_pause_resume_semantics():
    calls = []
    service, clock = make_scheduler()
    expect_error(RuntimeError, lambda: pause_scheduler(service, True))
    service.start()
    register_job(service, "ping", "* * * * *", lambda ctx: calls.append(ctx["now"]))
    paused = pause_scheduler(service, True)
    assert paused["state"] == "paused" and paused["paused"] is True
    assert paused["healthy"] is False and paused["ready"] is False
    assert paused["alive"] is True
    again = pause_scheduler(service, True)
    assert again["state"] == "paused"
    clock.now = 1704067260.0
    report = tick_scheduler(service)
    assert report.fired == 0 and report.state == "paused" and calls == []
    expect_error(RuntimeError, lambda: register_job(service, "new", "* * * * *", lambda ctx: None))
    resumed = pause_scheduler(service, False)
    assert resumed["state"] == "running" and resumed["ready"] is True
    resumed_again = pause_scheduler(service, False)
    assert resumed_again["state"] == "running"
    fired = tick_scheduler(service)
    assert fired.fired == 1 and calls == [1704067260.0]
    expect_error(TypeError, lambda: pause_scheduler(service, "yes"))


def test_shutdown_and_clock_validation():
    service, clock = make_scheduler()
    service.start()
    register_job(service, "ping", "* * * * *", lambda ctx: None)
    clock.now = 1704069000.0
    stopped = service.shutdown()
    assert stopped["state"] == "stopped" and stopped["alive"] is False
    assert stopped["stopped_at"] == 1704069000.0
    assert service.shutdown() == stopped
    expect_error(RuntimeError, lambda: tick_scheduler(service))
    expect_error(RuntimeError, lambda: register_job(service, "other", "* * * * *", lambda c: None))
    expect_error(RuntimeError, lambda: pause_scheduler(service, True))
    expect_error(RuntimeError, service.start)

    bad_clock = FixedClock(1704067200.0)
    broken = CronSchedulerService(bad_clock)
    broken.start()
    bad_clock.now = float("nan")
    expect_error(ValueError, lambda: register_job(broken, "x", "* * * * *", lambda c: None))
    expect_error(ValueError, lambda: tick_scheduler(broken))
    expect_error(ValueError, broken.scheduler_health)
    expect_error(ValueError, lambda: CronExpression.parse("* * * * *").next_after(float("inf")))
    expect_error(ValueError, lambda: CronExpression.parse("* * * * *").next_after(float("nan")))
    expect_error(TypeError, lambda: CronExpression.parse("* * * * *").next_after("now"))


def test_constructor_and_wrapper_validation():
    clock = FixedClock()
    expect_error(TypeError, lambda: CronSchedulerService("clock"))
    expect_error(TypeError, lambda: CronSchedulerService(clock, True))
    expect_error(ValueError, lambda: CronSchedulerService(clock, 0))
    service = CronSchedulerService(clock)
    expect_error(TypeError, lambda: scheduler_health(object()))
    expect_error(TypeError, lambda: register_job(object(), "a", "* * * * *", lambda c: None))
    expect_error(TypeError, lambda: tick_scheduler(object()))
    expect_error(TypeError, lambda: pause_scheduler(object()))
    service.start()
    expect_error(KeyError, lambda: service.job("missing"))
    expect_error(TypeError, lambda: service.job(1))
    cron = CronExpression.parse("0 0 29 2 *")
    assert cron.next_after(1704067200.0) > 1704067200.0
    assert cron.to_dict()["expression"] == "0 0 29 2 *"


def test_day_of_month_and_weekday_or_semantics():
    both = CronExpression.parse("0 0 1 * 1")
    monday = 1704067200.0
    assert both.matches(monday) is True
    first = CronExpression.parse("0 0 1 * *")
    assert first.matches(1704067200.0) is True
    assert first.matches(1704153600.0) is False
    only_weekday = CronExpression.parse("0 0 * * 1")
    assert only_weekday.matches(1704067200.0) is True
    assert only_weekday.matches(1704153600.0) is False
```

## Examples

### Schedule, tick and reschedule a minute job

```python
class ExampleClock:
    def __init__(self, now: float = 1704067200.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now


example_clock = ExampleClock(1704067200.0)
scheduler = CronSchedulerService(example_clock)
scheduler.start()
seen = []
register_job(
    scheduler,
    "heartbeat",
    "* * * * *",
    lambda ctx: seen.append((ctx["job_id"], ctx["now"])) or "beat",
)
print("initial next run:", scheduler.job("heartbeat").next_run_at)
example_clock.now = 1704067260.0
report = tick_scheduler(scheduler)
print("tick:", report.to_dict())
print("seen:", seen)
print("next run:", scheduler.job("heartbeat").next_run_at)
print("health:", scheduler_health(scheduler))
```

### Pause during maintenance and resume

```python
example_clock = ExampleClock(1704067200.0)
scheduler = CronSchedulerService(example_clock)
scheduler.start()
calls = []
register_job(scheduler, "cleanup", "*/5 * * * *", lambda ctx: calls.append(ctx["now"]))
print("paused:", pause_scheduler(scheduler, True)["paused"])
example_clock.now = 1704067500.0
blocked = tick_scheduler(scheduler)
print("blocked tick:", blocked.fired, "fired while", blocked.state)
print("resumed:", pause_scheduler(scheduler, False)["ready"])
ran = tick_scheduler(scheduler)
print("ran:", ran.fired, "at", ran.now, "calls:", calls)
```

### Failure isolation with diagnostics

```python
example_clock = ExampleClock(1704067200.0)
scheduler = CronSchedulerService(example_clock)
scheduler.start()

def broken_handler(ctx):
    raise RuntimeError("downstream unavailable")

register_job(scheduler, "broken", "* * * * *", broken_handler)
register_job(scheduler, "healthy", "* * * * *", lambda ctx: "done")
example_clock.now = 1704067260.0
outcome = tick_scheduler(scheduler)
print("fired:", outcome.fired, "failed:", outcome.failed, "succeeded:", outcome.succeeded)
print("diagnostic:", outcome.diagnostics[0].to_dict())
print("healthy after failed tick:", scheduler_health(scheduler)["healthy"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-scheduler-service`, four declared capabilities |
| Cron parser coverage | Conformant | Wildcards, lists, ranges, steps, bounds, Sunday 7 and errors tested |
| Deterministic next run | Conformant | UTC calendar calculation and strict-after boundary tested |
| Ordering and tick limits | Conformant | `(next_run_at, job_id)` order and skipped due jobs tested |
| Failure isolation | Conformant | Failing job records diagnostic while sibling job succeeds |
| Pause and resume | Conformant | Paused ticks fire nothing, preserve schedules, block registration |
| Health and readiness | Conformant | Failure degradation, due count and paused readiness tested |
| Lifecycle and shutdown | Conformant | Created guard, started state and terminal stop tested |
| Injected clock | Conformant | Fixed clock read counts and non-finite clock rejection tested |
| No external side effects | Conformant | Standard library only, pure UTC math and in-memory jobs |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Malformed cron field, range or step | `CronExpression.parse` raises `ValueError` | Correct the five-field expression |
| Duplicate job id | Raises `ValueError`; existing job untouched | Choose a unique id |
| Invalid job id or non-callable handler | Raises `ValueError` or `TypeError` before registration | Fix job metadata |
| Tick before `start()` | Raises `RuntimeError` | Call `start()` first |
| Tick while paused | Returns zero-fired paused report; no schedules change | Resume with `pause_scheduler(service, False)` |
| Register while paused or stopped | Raises `RuntimeError` | Resume or use a new scheduler |
| Handler raises exception | Job recorded failed, diagnostic appended, next run still scheduled | Fix handler; health recovers on a clean tick |
| Tick limit smaller than due jobs | Remaining due jobs wait in deterministic order | Call tick again |
| No cron match within horizon | Raises `ValueError` from `next_after` | Use a schedule with an occurrence in 367 days |
| Non-finite or invalid clock | Raises before registration or tick mutation | Inject a finite clock |
| Operations after shutdown | Mutating calls and ticks raise `RuntimeError` | Create a new scheduler instance |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `CronExpression` | `CronExpression.parse(expression)` | Validated cron object |
| `CronExpression.next_after` | `cron.next_after(timestamp)` | Next UTC epoch second |
| `CronExpression.matches` | `cron.matches(timestamp)` | Boolean match result |
| `CronSchedulerService` | `CronSchedulerService(clock, max_jobs_per_tick=100)` | Scheduler instance |
| `register_job` | `register_job(service, job_id, schedule, handler)` | `JobRecord` |
| `tick_scheduler` | `tick_scheduler(service, limit=None)` | `TickReport` |
| `scheduler_health` | `scheduler_health(service)` | Health mapping |
| `pause_scheduler` | `pause_scheduler(service, paused=True)` | Health mapping |
| `shutdown` | `service.shutdown()` | Final health snapshot |
| `job` | `service.job(job_id)` | Registered `JobRecord` |
| `diagnostic_records` | `service.diagnostic_records()` | JSON-friendly diagnostics |

## Related Modules

- [Worker Health Service](./service.mam) — base lifecycle and bounded tick pattern
- [Webhook Delivery Service](./webhook-service.mam) — retries scheduled with injected clock
- [Metrics Aggregation Service](./metrics-service.mam) — periodic rollups and flush lifecycle
- [Session Lease Service](./session-service.mam) — time-based expiry driven by injected clock
- [Service System](../system.mam) — composition root for this example folder
- [Scheduler Runtime](../../runtime/modules/scheduler-runtime.mam) — workflow scheduling runtime

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Service templates](../../../templates/service/)
- [Service example README](../README.md)
- [Service Example System](../system.mam)
