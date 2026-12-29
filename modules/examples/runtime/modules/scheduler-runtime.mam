---
# MAM Metadata
id: example-scheduler-runtime
name: Deterministic Task Scheduler Runtime
version: 2.0.0
type: runtime

author: MAM Team

description: >
  A deterministic in-memory task scheduler driven by an injected clock. It
  supports one-shot, interval and five-field cron-like triggers, priority
  ordering, misfire policies, bounded catch-up, idempotent occurrence keys,
  cancellation, expiry, history and a deterministic schedule report without
  threads, wall-clock reads or real timers.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - runtime
  - scheduler
  - tasks

dependencies: []

capabilities:
  - schedule_task
  - run_due_tasks
  - cancel_task
  - schedule_report

permissions:
  filesystem:
    - read
---

# Deterministic Task Scheduler Runtime

## Purpose

A scheduler decides which task runs next and proves it did so only once. This
runtime keeps that decision entirely in memory and entirely deterministic: time
comes from an injected clock, due occurrences are ordered by timestamp, then
priority, then task id, and every executed or missed occurrence becomes a
history record with a stable key.

Triggers are one-shot timestamps or delays, fixed intervals, and a five-field
cron-like expression evaluated in UTC. Each task can have a priority, a run
limit, an expiry time, a payload and a misfire policy. Nothing starts a thread,
reads the wall clock or installs a real timer; calling `run_due_tasks` is the
only way work executes.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| scheduler | object | Yes | A configured `TaskScheduler` instance |
| task_id | string | Yes | Lowercase kebab/snake identifier unique for the scheduler lifetime |
| trigger | object | Yes | Trigger mapping with `type` `once`, `interval` or `cron` |
| handler | callable | Yes | Called as `handler(ctx)` for each occurrence; result is copied |
| payload | object | No | Deep-copied into every `TaskContext`, defaults to `None` |
| priority | integer | No | Higher priority runs first for equal due times, defaults to 0 |
| max_runs | integer | No | Positive cap on handler executions; one-shots always stop after one |
| expires_at_ms | integer | No | Absolute expiry; must be strictly after the first due time |
| misfire_policy | string | No | `run_once`, `catch_up` or `skip`, defaults to `run_once` |
| limit | integer | No | Maximum handler executions for one `run_due_tasks` call |
| reason | string | No | Non-empty cancellation reason, defaults to `cancelled` |
| history_limit | integer | No | Trailing history rows in `schedule_report`, defaults to 50 |
| audit_limit | integer | No | Trailing audit rows in `schedule_report`, defaults to 50 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| scheduled | object | `task_id`, `status`, normalized trigger, priority, first due, limits and payload |
| run report | object | `occurrences`, executed/ok/failed/missed counts, `limit_reached`, `due_remaining` (active tasks still due at the call timestamp) |
| cancellation | object | `task_id`, `cancelled`, `changed`, `status`, `reason`, `next_due_ms` |
| schedule report | object | `now_ms`, task counts, status counts, due count, counters, sorted tasks, history, audit |

## Capabilities

### schedule_task

Validate the task identifier, trigger, handler, priority, run cap, expiry,
misfire policy and payload, then register an active task with a deterministic
first due timestamp. One-shot triggers require exactly one of `at_ms` or
`delay_ms`; interval triggers require `interval_ms`; cron triggers parse a
five-field expression and resolve its first occurrence in UTC.

### run_due_tasks

Expire overdue tasks at the current clock time, then repeatedly select the due
active task with the smallest `(next_due_ms, -priority, task_id)` tuple. Each
selected occurrence is fired at most once, recorded in history and processed
according to its misfire policy, run cap and expiry. The returned report
describes exactly what happened during the call.

### cancel_task

Cancel an active task by id. First cancellation clears `next_due_ms`, marks the
task `cancelled` and audits the change; repeating cancellation is idempotent
and reports `changed: false`. Unknown ids raise `TASK_NOT_FOUND`, and tasks in
any other terminal state raise `TASK_NOT_ACTIVE`.

### schedule_report

Apply the expiry sweep at the current clock time and return a deep-copied
snapshot: scheduler state, due count, task counts by status, cumulative
counters, task views sorted by id, bounded history and bounded audit tails.
The report never fires tasks.

## Execution Model

- All timestamps are integer milliseconds from the injected clock. The clock
  must return a non-negative integer and may never move backwards.
- Due tasks are selected by `(next_due_ms ascending, priority descending,
  task_id ascending)`. A task that stays due after a catch-up firing competes
  again with every other due occurrence by the same tuple.
- One-shot tasks have a single occurrence. Recurring tasks advance to
  `occurrence + interval_ms` for intervals, or to the next matching cron minute
  strictly after the occurrence for cron expressions.
- Cron uses five whitespace-separated fields: minute, hour, day-of-month, month,
  day-of-week. Values are numeric; ranges, lists, steps and `*` are supported,
  and day-of-week accepts `0-7` with both `0` and `7` meaning Sunday. When both
  day-of-month and day-of-week are restricted, a day matches if either matches;
  if either is `*`, the other must match.
- Idempotence is enforced by an occurrence key `(task_id, occurrence_ms)` kept
  for the scheduler lifetime. A second run at the same clock time cannot fire
  the same occurrence twice.
- `run_due_tasks` is non-reentrant: a handler that calls it receives
  `SCHEDULER_BUSY`, which is recorded as a failed run like any other exception.
- A handler may schedule or cancel tasks. Cancelling the currently running task
  is honored after the handler returns: the run is recorded, then the task
  stays cancelled and is not rescheduled.

## Resource Limits

| Limit | Default | Enforcement |
|-------|---------|-------------|
| max_occurrences_per_run | 100 | Upper bound on handler executions per `run_due_tasks` call |
| cron_horizon_days | 1830 | Cron lookup raises `UNUSABLE_CRON` if no match exists inside this window |
| history_capacity | 10000 | Oldest history rows are dropped and counted in `history_dropped` |
| audit_capacity | 512 | Oldest audit rows are dropped and counted in `audit_dropped` |
| catch-up backlog | limit per call | Remaining due occurrences stay due for the next call |
| Cron missed scan | 1000000 iterations | Exceeding it raises `SCHEDULE_HORIZON_EXCEEDED` |

A run limit applies to handler executions. Missed occurrences recorded under
`skip` or `run_once` advance the task beyond the current clock time and do not
consume the next call's execution budget. Payloads and handler return values
are deep-copied; values that cannot be copied fail the run deterministically.

## Lifecycle

1. `scheduled` — validation succeeds, first due time is resolved, the task is
   `active`, counters and the audit log are updated.
2. `due` — `next_due_ms <= now_ms`; the task competes for selection by due time,
   priority and id, and expiry is applied before selection.
3. `fired` — the occurrence key is reserved, `TaskContext` is built, the handler
   runs, the result or error becomes a history row, and the task is rescheduled,
   completed, cancelled or expired.
4. `terminal` — a task ends as `completed` (one-shot ran or `max_runs` reached),
   `cancelled`, `expired` or `missed` (one-shot skipped). Terminal tasks never
   return to active; their ids remain reserved.
5. `reported` — `schedule_report` and every `run_due_tasks` report include
   copies of state, so callers cannot mutate scheduler internals.

## Conformance

- The same scheduler configuration, tasks, handlers and clock values produce
  identical task ids, due order, history rows, audit events and reports.
- Every `(task_id, occurrence_ms)` fires at most once for the scheduler's life,
  even when `run_due_tasks` is called repeatedly at the same clock value.
- A task's handler is never called when its status is not `active`, when its
  expiry is at or before the current clock, or when it is blocked by the run
  limit for that call.
- For equal due timestamps, higher priority runs first; equal priorities use
  ascending task id. Earlier due timestamps always run before later ones.
- Cron expressions are evaluated in UTC at minute resolution; a task scheduled
  at an exact matching minute may be due immediately at that minute.
- `max_runs` counts fired handler occurrences only, not missed occurrences.
- Expiry is inclusive: a task with `expires_at_ms == now_ms` is expired before
  any due occurrence is selected for firing.
- Returned reports, task views, payloads and history values are copies;
  mutating them cannot alter scheduler state.
- No thread, process, timer, filesystem, network or wall-clock call is made.

## Failure Modes

| Failure | Detection | Outcome |
|---------|-----------|---------|
| Invalid configuration | constructor validation | `SchedulerError`, code `INVALID_CONFIG` |
| Invalid task id or arguments | argument validation | `INVALID_ARGUMENT` |
| Duplicate task id | task table including terminal tasks | `TASK_EXISTS` |
| Malformed trigger or unknown keys | trigger validation | `INVALID_TRIGGER` |
| Malformed cron field or count | cron parser | `INVALID_CRON` |
| Cron with no occurrence in horizon | bounded day search | `UNUSABLE_CRON` |
| Expiry not after first due | schedule validation | `INVALID_EXPIRY` |
| Unknown task id | task lookup | `TASK_NOT_FOUND` |
| Cancel non-active task | status check | `TASK_NOT_ACTIVE` |
| Re-entrant run call | running guard | `SCHEDULER_BUSY`, recorded as failed run if raised in a handler |
| Handler exception or uncopyable result | run boundary catch | history row `failed`, run continues with other tasks |
| Clock moves backwards or bad return | monotonic guard | `CLOCK_REGRESSION` or `INVALID_CLOCK` |

## Quick Reference

| Function | Signature | Returns |
|----------|-----------|---------|
| `schedule_task` | `schedule_task(scheduler, task_id, *, trigger, handler, payload=None, priority=0, max_runs=None, expires_at_ms=None, misfire_policy="run_once")` | task view |
| `run_due_tasks` | `run_due_tasks(scheduler, *, limit=None)` | run report dict |
| `cancel_task` | `cancel_task(scheduler, task_id, *, reason="cancelled")` | cancellation dict |
| `schedule_report` | `schedule_report(scheduler, *, include_tasks=True, include_audit=True, history_limit=50, audit_limit=50)` | report dict |

Trigger shapes: `{"type": "once", "at_ms": ...}` or `{"type": "once",
"delay_ms": ...}`; `{"type": "interval", "interval_ms": ..., "delay_ms": ...}`
with optional `at_ms` instead of `delay_ms`; `{"type": "cron", "expression":
"*/15 * * * *"}`. Task statuses: `active`, `completed`, `cancelled`, `expired`,
`missed`. Hit statuses: `ok`, `failed`, `missed`.

## Rules

- Task ids match `^[a-z][a-z0-9_-]{0,63}$` and stay reserved after completion,
  cancellation, expiry or a missed one-shot; reuse raises `TASK_EXISTS`.
- A one-shot trigger has exactly one of `at_ms` or `delay_ms`; an interval
  trigger defaults its first occurrence to `now + interval_ms` when neither is
  given; both `at_ms` and `delay_ms` together are rejected.
- `at_ms`, `delay_ms` and `expires_at_ms` are non-negative integers; interval
  lengths, `max_runs` and `run_due_tasks(limit=...)` must be positive integers.
  Booleans are rejected wherever integers are expected.
- `expires_at_ms` must be strictly greater than the first due time; later
  rescheduling expires a task as soon as its next occurrence would fall at or
  after the expiry.
- Misfire policies apply only when `occurrence_ms < now_ms`: `run_once` fires the
  earliest overdue occurrence then skips the rest of the backlog; `skip` fires
  nothing and records one missed row with the skipped count; `catch_up` fires
  every overdue occurrence subject to the call limit, leaving the remainder due.
- History rows form an append-only sequence with monotonically increasing
  `seq`; `missed_count` is zero on fired rows and at least one on missed rows.
- The audit log records scheduling, firing, failure, missed occurrences, task
  completion, cancellation and expiry with monotonically increasing `seq`.
- Handlers should be short, deterministic and side-effect free; the runtime
  does not retry a failed occurrence in this version.

## Workflow

```mermaid
flowchart TD
    A[schedule_task validates trigger and arguments] --> B[register active task with first due time]
    B --> C[run_due_tasks reads injected clock]
    C --> D[expire active tasks with expiry <= now]
    D --> E{any active task due at now}
    E -->|no| F[finish run report]
    E -->|yes| G{executed count reached limit}
    G -->|yes| H[set limit_reached and finish]
    G -->|no| I[select smallest due, highest priority, lowest task id]
    I --> J{overdue and policy skip}
    J -->|yes| K[record missed row and advance beyond now]
    K --> E
    J -->|no| L[reserve occurrence key and run handler with TaskContext]
    L --> M{handler ok}
    M -->|yes| N[append ok history row]
    M -->|no| O[append failed history row]
    N --> P{once or max_runs reached}
    O --> P
    P -->|yes| Q[mark completed]
    P -->|no| R{overdue and policy run_once}
    R -->|yes| S[advance beyond now and record skipped backlog]
    R -->|no| T[advance one interval or next cron minute]
    S --> U{next due at or after expiry}
    T --> U
    U -->|yes| V[mark expired]
    U -->|no| W[store next_due_ms]
    Q --> E
    V --> E
    W --> E
    K --> E
    H --> F
    F --> X[schedule_report snapshot]
```

## Python

```python
"""Deterministic in-memory task scheduler with cron-like triggers."""

from __future__ import annotations

import copy
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple

TASK_ID_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")
SCHEDULER_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
PRIORITY_LIMIT = 1_000_000
MISFIRE_POLICIES = ("run_once", "catch_up", "skip")
TASK_STATUSES = ("active", "completed", "cancelled", "expired", "missed")
_CRON_FIELD_SPECS = (
    (0, 59, "minute", False),
    (0, 23, "hour", False),
    (1, 31, "day-of-month", False),
    (1, 12, "month", False),
    (0, 7, "day-of-week", True),
)


class SchedulerError(Exception):
    """Structured scheduler error with a stable code and details."""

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
        raise SchedulerError(code, message, details)


class ManualClock:
    """Deterministic clock returning integer milliseconds."""

    def __init__(self, now_ms: int = 0) -> None:
        _require(_is_int(now_ms) and now_ms >= 0, "INVALID_ARGUMENT", "now_ms must be a non-negative integer", now_ms=repr(now_ms))
        self._now_ms = now_ms

    def __call__(self) -> int:
        return self._now_ms

    def now_ms(self) -> int:
        return self._now_ms

    def advance(self, delta_ms: int) -> int:
        _require(_is_int(delta_ms) and delta_ms >= 0, "INVALID_ARGUMENT", "delta_ms must be a non-negative integer", delta_ms=repr(delta_ms))
        self._now_ms += delta_ms
        return self._now_ms


@dataclass(frozen=True)
class CronExpression:
    """A parsed five-field cron-like expression evaluated in UTC."""

    expression: str
    minutes: Tuple[int, ...]
    hours: Tuple[int, ...]
    days_of_month: Tuple[int, ...]
    months: Tuple[int, ...]
    days_of_week: Tuple[int, ...]
    dom_wildcard: bool
    dow_wildcard: bool

    def matches_day(self, day: date) -> bool:
        if day.month not in self.months:
            return False
        dom_match = day.day in self.days_of_month
        dow = (day.weekday() + 1) % 7
        dow_match = dow in self.days_of_week
        if self.dom_wildcard and self.dow_wildcard:
            return True
        if self.dom_wildcard:
            return dow_match
        if self.dow_wildcard:
            return dom_match
        return dom_match or dow_match


def _parse_cron_field(text: str, low: int, high: int, name: str, normalise_sunday: bool) -> Tuple[int, ...]:
    if not text:
        raise ValueError(f"{name} field is empty")
    values: set[int] = set()
    for part in text.split(","):
        if not part:
            raise ValueError(f"{name} field has an empty list item")
        step = 1
        base = part
        if "/" in part:
            base, _, step_text = part.partition("/")
            if not base or not step_text.isdigit() or int(step_text) <= 0:
                raise ValueError(f"{name} field has an invalid step in {part!r}")
            step = int(step_text)
        if base == "*":
            start, end = low, high
        elif "-" in base:
            left, _, right = base.partition("-")
            if not (left.isdigit() and right.isdigit()):
                raise ValueError(f"{name} field has an invalid range in {part!r}")
            start, end = int(left), int(right)
            if start > end:
                raise ValueError(f"{name} field range is reversed in {part!r}")
        else:
            if not base.isdigit():
                raise ValueError(f"{name} field has a non-numeric value in {part!r}")
            start = end = int(base)
        if start < low or end > high:
            raise ValueError(f"{name} field value must be between {low} and {high}")
        for value in range(start, end + 1, step):
            values.add(value)
    if normalise_sunday and 7 in values:
        values.discard(7)
        values.add(0)
    if not values:
        raise ValueError(f"{name} field matches no values")
    return tuple(sorted(values))


def _parse_cron(expression: Any) -> CronExpression:
    if not isinstance(expression, str) or not expression.strip():
        raise SchedulerError("INVALID_CRON", "cron expression must be a non-empty string", {"expression": repr(expression)})
    parts = expression.split()
    if len(parts) != 5:
        raise SchedulerError("INVALID_CRON", f"cron expression needs 5 fields, got {len(parts)}", {"expression": expression, "field_count": len(parts)})
    parsed: List[Tuple[int, ...]] = []
    for text, (low, high, name, sunday) in zip(parts, _CRON_FIELD_SPECS):
        try:
            parsed.append(_parse_cron_field(text, low, high, name, sunday))
        except ValueError as exc:
            raise SchedulerError("INVALID_CRON", str(exc), {"expression": expression, "field": name, "value": text}) from exc
    return CronExpression(
        expression=" ".join(parts),
        minutes=parsed[0],
        hours=parsed[1],
        days_of_month=parsed[2],
        months=parsed[3],
        days_of_week=parsed[4],
        dom_wildcard=parts[2] == "*",
        dow_wildcard=parts[4] == "*",
    )


def _next_cron_occurrence(expr: CronExpression, from_ms: int, horizon_days: int) -> int:
    """Return the first UTC minute boundary at or after from_ms matching expr."""
    candidate = ((from_ms + 59_999) // 60_000) * 60_000
    start_date = datetime.fromtimestamp(candidate / 1000, tz=timezone.utc).date()
    for offset in range(horizon_days + 1):
        day = start_date + timedelta(days=offset)
        if not expr.matches_day(day):
            continue
        for hour in expr.hours:
            for minute in expr.minutes:
                due_ms = int(datetime(day.year, day.month, day.day, hour, minute, tzinfo=timezone.utc).timestamp() * 1000)
                if due_ms >= candidate:
                    return due_ms
    raise SchedulerError(
        "UNUSABLE_CRON",
        f"cron expression {expr.expression!r} has no occurrence within {horizon_days} days",
        {"expression": expr.expression, "from_ms": from_ms, "horizon_days": horizon_days},
    )


@dataclass(frozen=True)
class TaskContext:
    """Input handed to a task handler for one occurrence."""

    task_id: str
    occurrence_ms: int
    fired_at_ms: int
    run_number: int
    priority: int
    payload: Any

    @property
    def lateness_ms(self) -> int:
        return max(0, self.fired_at_ms - self.occurrence_ms)


@dataclass
class Task:
    task_id: str
    trigger_type: str
    trigger_view: Dict[str, Any]
    interval_ms: Optional[int]
    cron: Optional[CronExpression]
    priority: int
    misfire_policy: str
    max_runs: Optional[int]
    expires_at_ms: Optional[int]
    handler: Callable[[TaskContext], Any]
    payload: Any
    created_at_ms: int
    first_due_ms: int
    next_due_ms: Optional[int]
    status: str = "active"
    runs: int = 0
    failures: int = 0
    last_fired_at_ms: Optional[int] = None
    last_occurrence_ms: Optional[int] = None
    cancel_reason: Optional[str] = None
    terminal_reason: Optional[str] = None

    def as_dict(self) -> Dict[str, Any]:
        return {
            "task_id": self.task_id,
            "status": self.status,
            "trigger": copy.deepcopy(self.trigger_view),
            "priority": self.priority,
            "misfire_policy": self.misfire_policy,
            "max_runs": self.max_runs,
            "runs": self.runs,
            "failures": self.failures,
            "next_due_ms": self.next_due_ms,
            "first_due_ms": self.first_due_ms,
            "expires_at_ms": self.expires_at_ms,
            "created_at_ms": self.created_at_ms,
            "last_fired_at_ms": self.last_fired_at_ms,
            "last_occurrence_ms": self.last_occurrence_ms,
            "cancel_reason": self.cancel_reason,
            "terminal_reason": self.terminal_reason,
            "payload": copy.deepcopy(self.payload),
        }


class TaskScheduler:
    """Deterministic in-memory scheduler for one-shot, interval and cron tasks."""

    name = "task-scheduler"

    def __init__(
        self,
        name: str = "scheduler",
        *,
        clock: Optional[Callable[[], int]] = None,
        max_occurrences_per_run: int = 100,
        cron_horizon_days: int = 1830,
        history_capacity: int = 10_000,
        audit_capacity: int = 512,
    ) -> None:
        _require(isinstance(name, str) and bool(SCHEDULER_NAME_RE.match(name)), "INVALID_CONFIG", "scheduler name must match [A-Za-z0-9][A-Za-z0-9_.-]{0,63}", name=repr(name))
        for field_name, value in (
            ("max_occurrences_per_run", max_occurrences_per_run),
            ("cron_horizon_days", cron_horizon_days),
            ("history_capacity", history_capacity),
            ("audit_capacity", audit_capacity),
        ):
            _require(_is_positive_int(value), "INVALID_CONFIG", f"{field_name} must be a positive integer", **{field_name: repr(value)})
        _require(clock is None or callable(clock), "INVALID_CONFIG", "clock must be callable or None")
        self.name = name
        self.max_occurrences_per_run = max_occurrences_per_run
        self.cron_horizon_days = cron_horizon_days
        self.history_capacity = history_capacity
        self.audit_capacity = audit_capacity
        self._clock: Callable[[], int] = clock if clock is not None else ManualClock()
        self._last_clock_ms: Optional[int] = None
        self._tasks: Dict[str, Task] = {}
        self._history: List[Dict[str, Any]] = []
        self._history_total = 0
        self._history_dropped = 0
        self._audit: List[Dict[str, Any]] = []
        self._audit_seq = 0
        self._audit_dropped = 0
        self._fired_occurrences: set[Tuple[str, int]] = set()
        self._running = False
        self._counters: Dict[str, int] = {
            "scheduled": 0,
            "runs_ok": 0,
            "runs_failed": 0,
            "runs_missed": 0,
            "cancellations": 0,
            "expirations": 0,
            "completed": 0,
        }


def _require_scheduler(scheduler: Any) -> TaskScheduler:
    if not isinstance(scheduler, TaskScheduler):
        raise TypeError("scheduler must be a TaskScheduler")
    return scheduler


def _read_clock(scheduler: TaskScheduler) -> int:
    try:
        value = scheduler._clock()
    except Exception as exc:
        raise SchedulerError("INVALID_CLOCK", f"clock raised {type(exc).__name__}: {exc}") from exc
    if not _is_int(value) or value < 0:
        raise SchedulerError("INVALID_CLOCK", "clock must return a non-negative integer number of milliseconds", {"value": repr(value)})
    if scheduler._last_clock_ms is not None and value < scheduler._last_clock_ms:
        raise SchedulerError("CLOCK_REGRESSION", f"clock moved backwards from {scheduler._last_clock_ms} to {value}", {"previous_ms": scheduler._last_clock_ms, "now_ms": value})
    scheduler._last_clock_ms = value
    return value


def _audit(scheduler: TaskScheduler, at_ms: int, event: str, task_id: Optional[str] = None, details: Optional[Dict[str, Any]] = None) -> None:
    scheduler._audit_seq += 1
    scheduler._audit.append(
        {
            "seq": scheduler._audit_seq,
            "at_ms": at_ms,
            "event": event,
            "task_id": task_id,
            "details": dict(details or {}),
        }
    )
    if len(scheduler._audit) > scheduler.audit_capacity:
        scheduler._audit.pop(0)
        scheduler._audit_dropped += 1


def _append_history(scheduler: TaskScheduler, entry: Dict[str, Any]) -> Dict[str, Any]:
    scheduler._history_total += 1
    stored = dict(entry)
    stored["seq"] = scheduler._history_total
    scheduler._history.append(stored)
    if len(scheduler._history) > scheduler.history_capacity:
        scheduler._history.pop(0)
        scheduler._history_dropped += 1
    return stored


def _build_trigger(scheduler: TaskScheduler, trigger: Any, now_ms: int) -> Dict[str, Any]:
    _require(isinstance(trigger, Mapping), "INVALID_TRIGGER", "trigger must be a mapping")
    trigger_type = trigger.get("type")
    if trigger_type == "once":
        allowed = {"type", "at_ms", "delay_ms"}
        extra = sorted(set(trigger) - allowed)
        _require(not extra, "INVALID_TRIGGER", f"unknown once trigger fields: {extra}", fields=extra)
        has_at, has_delay = "at_ms" in trigger, "delay_ms" in trigger
        _require(has_at != has_delay, "INVALID_TRIGGER", "once trigger requires exactly one of at_ms or delay_ms")
        if has_at:
            at_ms = trigger["at_ms"]
            _require(_is_int(at_ms) and at_ms >= 0, "INVALID_TRIGGER", "at_ms must be a non-negative integer", at_ms=repr(at_ms))
            first_due = at_ms
        else:
            delay_ms = trigger["delay_ms"]
            _require(_is_int(delay_ms) and delay_ms >= 0, "INVALID_TRIGGER", "delay_ms must be a non-negative integer", delay_ms=repr(delay_ms))
            first_due = now_ms + delay_ms
        return {"trigger_type": "once", "first_due_ms": first_due, "interval_ms": None, "cron": None, "view": {"type": "once", "at_ms": first_due}}

    if trigger_type == "interval":
        allowed = {"type", "interval_ms", "at_ms", "delay_ms"}
        extra = sorted(set(trigger) - allowed)
        _require(not extra, "INVALID_TRIGGER", f"unknown interval trigger fields: {extra}", fields=extra)
        _require("interval_ms" in trigger, "INVALID_TRIGGER", "interval trigger requires interval_ms")
        interval_ms = trigger["interval_ms"]
        _require(_is_positive_int(interval_ms), "INVALID_TRIGGER", "interval_ms must be a positive integer", interval_ms=repr(interval_ms))
        has_at, has_delay = "at_ms" in trigger, "delay_ms" in trigger
        _require(not (has_at and has_delay), "INVALID_TRIGGER", "use either at_ms or delay_ms for an interval trigger, not both")
        if has_at:
            at_ms = trigger["at_ms"]
            _require(_is_int(at_ms) and at_ms >= 0, "INVALID_TRIGGER", "at_ms must be a non-negative integer", at_ms=repr(at_ms))
            first_due = at_ms
        elif has_delay:
            delay_ms = trigger["delay_ms"]
            _require(_is_int(delay_ms) and delay_ms >= 0, "INVALID_TRIGGER", "delay_ms must be a non-negative integer", delay_ms=repr(delay_ms))
            first_due = now_ms + delay_ms
        else:
            first_due = now_ms + interval_ms
        return {"trigger_type": "interval", "first_due_ms": first_due, "interval_ms": interval_ms, "cron": None, "view": {"type": "interval", "interval_ms": interval_ms, "first_due_ms": first_due}}

    if trigger_type == "cron":
        allowed = {"type", "expression"}
        extra = sorted(set(trigger) - allowed)
        _require(not extra, "INVALID_TRIGGER", f"unknown cron trigger fields: {extra}", fields=extra)
        expr = _parse_cron(trigger.get("expression"))
        first_due = _next_cron_occurrence(expr, now_ms, scheduler.cron_horizon_days)
        return {"trigger_type": "cron", "first_due_ms": first_due, "interval_ms": None, "cron": expr, "view": {"type": "cron", "expression": expr.expression, "first_due_ms": first_due}}

    raise SchedulerError("INVALID_TRIGGER", f"unsupported trigger type {trigger_type!r}", {"type": repr(trigger_type)})


def schedule_task(
    scheduler: TaskScheduler,
    task_id: str,
    *,
    trigger: Mapping[str, Any],
    handler: Callable[[TaskContext], Any],
    payload: Any = None,
    priority: int = 0,
    max_runs: Optional[int] = None,
    expires_at_ms: Optional[int] = None,
    misfire_policy: str = "run_once",
) -> Dict[str, Any]:
    """Validate and register a deterministic task; returns its task view."""
    scheduler = _require_scheduler(scheduler)
    _require(isinstance(task_id, str) and bool(TASK_ID_RE.match(task_id)), "INVALID_ARGUMENT", "task_id must match [a-z][a-z0-9_-]{0,63}", task_id=repr(task_id))
    _require(task_id not in scheduler._tasks, "TASK_EXISTS", f"task id {task_id!r} is already registered", task_id=task_id)
    _require(callable(handler), "INVALID_ARGUMENT", "handler must be callable")
    _require(_is_int(priority) and -PRIORITY_LIMIT <= priority <= PRIORITY_LIMIT, "INVALID_ARGUMENT", f"priority must be an integer between {-PRIORITY_LIMIT} and {PRIORITY_LIMIT}", priority=repr(priority))
    _require(max_runs is None or _is_positive_int(max_runs), "INVALID_ARGUMENT", "max_runs must be a positive integer or None", max_runs=repr(max_runs))
    _require(expires_at_ms is None or (_is_int(expires_at_ms) and expires_at_ms >= 0), "INVALID_ARGUMENT", "expires_at_ms must be a non-negative integer or None", expires_at_ms=repr(expires_at_ms))
    _require(misfire_policy in MISFIRE_POLICIES, "INVALID_ARGUMENT", "misfire_policy must be run_once, catch_up or skip", misfire_policy=repr(misfire_policy))
    try:
        stored_payload = copy.deepcopy(payload)
    except Exception as exc:
        raise SchedulerError("INVALID_ARGUMENT", "payload must be deep-copyable", {"type": type(payload).__name__}) from exc

    now_ms = _read_clock(scheduler)
    spec = _build_trigger(scheduler, trigger, now_ms)
    first_due = spec["first_due_ms"]
    if expires_at_ms is not None:
        _require(expires_at_ms > first_due, "INVALID_EXPIRY", "expires_at_ms must be strictly greater than the first due time", expires_at_ms=expires_at_ms, first_due_ms=first_due)
    task = Task(
        task_id=task_id,
        trigger_type=spec["trigger_type"],
        trigger_view=spec["view"],
        interval_ms=spec["interval_ms"],
        cron=spec["cron"],
        priority=priority,
        misfire_policy=misfire_policy,
        max_runs=max_runs,
        expires_at_ms=expires_at_ms,
        handler=handler,
        payload=stored_payload,
        created_at_ms=now_ms,
        first_due_ms=first_due,
        next_due_ms=first_due,
    )
    scheduler._tasks[task_id] = task
    scheduler._counters["scheduled"] += 1
    _audit(scheduler, now_ms, "task_scheduled", task_id, {"trigger": copy.deepcopy(spec["view"]), "priority": priority, "misfire_policy": misfire_policy, "first_due_ms": first_due})
    return task.as_dict()


def _expire_overdue(scheduler: TaskScheduler, now_ms: int) -> None:
    due_expired = sorted(
        (
            task
            for task in scheduler._tasks.values()
            if task.status == "active" and task.expires_at_ms is not None and task.expires_at_ms <= now_ms
        ),
        key=lambda task: (task.expires_at_ms, task.task_id),
    )
    for task in due_expired:
        would_be_due = task.next_due_ms
        task.status = "expired"
        task.next_due_ms = None
        task.terminal_reason = "expiry_reached"
        scheduler._counters["expirations"] += 1
        _audit(scheduler, now_ms, "task_expired", task.task_id, {"expires_at_ms": task.expires_at_ms, "would_be_due_ms": would_be_due, "terminal_reason": "expiry_reached"})


def _complete_task(scheduler: TaskScheduler, task: Task, now_ms: int, reason: str) -> None:
    task.status = "completed"
    task.next_due_ms = None
    task.terminal_reason = reason
    scheduler._counters["completed"] += 1
    _audit(scheduler, now_ms, "task_completed", task.task_id, {"reason": reason, "runs": task.runs})


def _schedule_next(scheduler: TaskScheduler, task: Task, next_due: int, now_ms: int) -> None:
    if task.status != "active":
        return
    if task.expires_at_ms is not None and next_due >= task.expires_at_ms:
        task.status = "expired"
        task.next_due_ms = None
        task.terminal_reason = "expired_before_next_run"
        scheduler._counters["expirations"] += 1
        _audit(scheduler, now_ms, "task_expired", task.task_id, {"expires_at_ms": task.expires_at_ms, "would_be_due_ms": next_due, "terminal_reason": "expired_before_next_run"})
    else:
        task.next_due_ms = next_due


def _next_after(scheduler: TaskScheduler, task: Task, occurrence_ms: int) -> int:
    if task.trigger_type == "interval":
        assert task.interval_ms is not None
        return occurrence_ms + task.interval_ms
    assert task.cron is not None
    return _next_cron_occurrence(task.cron, occurrence_ms + 1, scheduler.cron_horizon_days)


def _cron_skipped_after(task: Task, fired_due_ms: int, now_ms: int, horizon_days: int) -> int:
    assert task.cron is not None
    cursor = _next_cron_occurrence(task.cron, fired_due_ms + 1, horizon_days)
    count = 0
    while cursor <= now_ms:
        count += 1
        if count > 1_000_000:
            raise SchedulerError("SCHEDULE_HORIZON_EXCEEDED", "too many missed cron occurrences to count", {"task_id": task.task_id, "from_ms": fired_due_ms, "now_ms": now_ms})
        cursor = _next_cron_occurrence(task.cron, cursor + 1, horizon_days)
    return count


def _plan_skip(scheduler: TaskScheduler, task: Task, occurrence_ms: int, now_ms: int) -> Tuple[int, Optional[int]]:
    if task.trigger_type == "once":
        return 1, None
    if task.trigger_type == "interval":
        assert task.interval_ms is not None
        count = (now_ms - occurrence_ms) // task.interval_ms + 1
        return count, occurrence_ms + count * task.interval_ms
    assert task.cron is not None
    count = 1 + _cron_skipped_after(task, occurrence_ms, now_ms, scheduler.cron_horizon_days)
    return count, _next_cron_occurrence(task.cron, now_ms + 1, scheduler.cron_horizon_days)


def _plan_after_fire_once(scheduler: TaskScheduler, task: Task, occurrence_ms: int, now_ms: int) -> Tuple[int, int]:
    if task.trigger_type == "interval":
        assert task.interval_ms is not None
        skipped = (now_ms - occurrence_ms) // task.interval_ms
        return skipped, occurrence_ms + (skipped + 1) * task.interval_ms
    assert task.cron is not None
    skipped = _cron_skipped_after(task, occurrence_ms, now_ms, scheduler.cron_horizon_days)
    return skipped, _next_cron_occurrence(task.cron, now_ms + 1, scheduler.cron_horizon_days)


def _record_missed(
    scheduler: TaskScheduler,
    task: Task,
    occurrence_ms: int,
    now_ms: int,
    missed_count: int,
    occurrences: List[Dict[str, Any]],
    next_due_ms: Optional[int],
) -> Dict[str, Any]:
    entry = _append_history(
        scheduler,
        {
            "task_id": task.task_id,
            "status": "missed",
            "occurrence_ms": occurrence_ms,
            "fired_at_ms": now_ms,
            "lateness_ms": max(0, now_ms - occurrence_ms),
            "run_number": task.runs,
            "priority": task.priority,
            "error": None,
            "value": None,
            "missed_count": missed_count,
        },
    )
    occurrences.append(copy.deepcopy(entry))
    scheduler._counters["runs_missed"] += missed_count
    _audit(scheduler, now_ms, "occurrences_missed", task.task_id, {"occurrence_ms": occurrence_ms, "missed_count": missed_count, "next_due_ms": next_due_ms})
    return entry


def _fire(
    scheduler: TaskScheduler,
    task: Task,
    occurrence_ms: int,
    now_ms: int,
    occurrences: List[Dict[str, Any]],
) -> Tuple[Dict[str, Any], bool]:
    key = (task.task_id, occurrence_ms)
    if key in scheduler._fired_occurrences:
        raise SchedulerError("DUPLICATE_OCCURRENCE", f"occurrence {key!r} was already processed", {"task_id": task.task_id, "occurrence_ms": occurrence_ms})
    scheduler._fired_occurrences.add(key)
    task.runs += 1
    task.last_fired_at_ms = now_ms
    task.last_occurrence_ms = occurrence_ms
    context = TaskContext(
        task_id=task.task_id,
        occurrence_ms=occurrence_ms,
        fired_at_ms=now_ms,
        run_number=task.runs,
        priority=task.priority,
        payload=copy.deepcopy(task.payload),
    )
    status = "ok"
    value: Any = None
    error: Optional[str] = None
    try:
        raw = task.handler(context)
        try:
            value = copy.deepcopy(raw)
        except Exception as exc:
            raise ValueError("handler result is not deep-copyable") from exc
    except Exception as exc:
        status = "failed"
        error = f"{type(exc).__name__}: {exc}"
        value = None
        task.failures += 1
    if status == "ok":
        scheduler._counters["runs_ok"] += 1
    else:
        scheduler._counters["runs_failed"] += 1
    entry = _append_history(
        scheduler,
        {
            "task_id": task.task_id,
            "status": status,
            "occurrence_ms": occurrence_ms,
            "fired_at_ms": now_ms,
            "lateness_ms": max(0, now_ms - occurrence_ms),
            "run_number": task.runs,
            "priority": task.priority,
            "error": error,
            "value": value,
            "missed_count": 0,
        },
    )
    occurrences.append(copy.deepcopy(entry))
    details = {
        "occurrence_ms": occurrence_ms,
        "run_number": task.runs,
        "lateness_ms": max(0, now_ms - occurrence_ms),
    }
    if error is not None:
        details["error"] = error
    _audit(scheduler, now_ms, "occurrence_fired" if status == "ok" else "occurrence_failed", task.task_id, details)
    return entry, status == "ok"


def run_due_tasks(scheduler: TaskScheduler, *, limit: Optional[int] = None) -> Dict[str, Any]:
    """Fire due occurrences once each and return a deterministic run report."""
    scheduler = _require_scheduler(scheduler)
    if limit is None:
        limit = scheduler.max_occurrences_per_run
    else:
        _require(_is_int(limit) and limit >= 1, "INVALID_ARGUMENT", "limit must be a positive integer", limit=repr(limit))
    if scheduler._running:
        raise SchedulerError("SCHEDULER_BUSY", "run_due_tasks is already running on this scheduler")
    now_ms = _read_clock(scheduler)
    _expire_overdue(scheduler, now_ms)
    occurrences: List[Dict[str, Any]] = []
    executed = ok_count = failed_count = missed_count = 0
    touched: set[str] = set()
    limit_reached = False
    scheduler._running = True
    try:
        while True:
            candidates = [
                task
                for task in scheduler._tasks.values()
                if task.status == "active" and task.next_due_ms is not None and task.next_due_ms <= now_ms
            ]
            if not candidates:
                break
            candidates.sort(key=lambda task: (task.next_due_ms, -task.priority, task.task_id))
            task = candidates[0]
            occurrence_ms = task.next_due_ms
            assert occurrence_ms is not None
            if executed >= limit:
                limit_reached = True
                break
            touched.add(task.task_id)
            overdue = occurrence_ms < now_ms

            if task.misfire_policy == "skip" and overdue:
                skip_count, next_due = _plan_skip(scheduler, task, occurrence_ms, now_ms)
                _record_missed(scheduler, task, occurrence_ms, now_ms, skip_count, occurrences, next_due)
                missed_count += skip_count
                if task.trigger_type == "once":
                    task.status = "missed"
                    task.next_due_ms = None
                    task.terminal_reason = "misfire_skipped"
                    _audit(scheduler, now_ms, "task_missed", task.task_id, {"occurrence_ms": occurrence_ms, "next_due_ms": None})
                else:
                    assert next_due is not None
                    _schedule_next(scheduler, task, next_due, now_ms)
                continue

            _fire(scheduler, task, occurrence_ms, now_ms, occurrences)
            executed += 1
            if occurrences[-1]["status"] == "ok":
                ok_count += 1
            else:
                failed_count += 1
            if task.status != "active":
                continue
            if task.trigger_type == "once":
                _complete_task(scheduler, task, now_ms, "one_shot_completed")
                continue
            if task.max_runs is not None and task.runs >= task.max_runs:
                _complete_task(scheduler, task, now_ms, "max_runs_reached")
                continue

            if task.misfire_policy == "run_once" and overdue:
                skipped, next_due = _plan_after_fire_once(scheduler, task, occurrence_ms, now_ms)
                if skipped > 0:
                    first_skipped = _next_after(scheduler, task, occurrence_ms)
                    _record_missed(scheduler, task, first_skipped, now_ms, skipped, occurrences, next_due)
                    missed_count += skipped
            else:
                next_due = _next_after(scheduler, task, occurrence_ms)
            _schedule_next(scheduler, task, next_due, now_ms)

        due_remaining = sum(
            1
            for task in scheduler._tasks.values()
            if task.status == "active" and task.next_due_ms is not None and task.next_due_ms <= now_ms
        )
        try:
            finished_ms = _read_clock(scheduler)
        except SchedulerError:
            finished_ms = scheduler._last_clock_ms if scheduler._last_clock_ms is not None else now_ms
        return {
            "started_at_ms": now_ms,
            "finished_at_ms": finished_ms,
            "limit": limit,
            "occurrences": occurrences,
            "executed_count": executed,
            "ok_count": ok_count,
            "failed_count": failed_count,
            "missed_count": missed_count,
            "limit_reached": limit_reached,
            "due_remaining": due_remaining,
            "touched_tasks": sorted(touched),
        }
    finally:
        scheduler._running = False


def cancel_task(scheduler: TaskScheduler, task_id: str, *, reason: str = "cancelled") -> Dict[str, Any]:
    """Cancel an active task; repeating cancellation is idempotent."""
    scheduler = _require_scheduler(scheduler)
    _require(isinstance(task_id, str) and bool(task_id.strip()), "INVALID_ARGUMENT", "task_id must be a non-empty string", task_id=repr(task_id))
    _require(isinstance(reason, str) and bool(reason.strip()), "INVALID_ARGUMENT", "reason must be a non-empty string", reason=repr(reason))
    task = scheduler._tasks.get(task_id)
    if task is None:
        raise SchedulerError("TASK_NOT_FOUND", f"no task named {task_id!r}", {"task_id": task_id})
    if task.status == "cancelled":
        return {
            "task_id": task_id,
            "cancelled": True,
            "changed": False,
            "status": "cancelled",
            "reason": task.cancel_reason,
            "next_due_ms": None,
        }
    if task.status != "active":
        raise SchedulerError("TASK_NOT_ACTIVE", f"task {task_id!r} is {task.status} and cannot be cancelled", {"task_id": task_id, "status": task.status})
    now_ms = _read_clock(scheduler)
    previous_due = task.next_due_ms
    task.status = "cancelled"
    task.next_due_ms = None
    task.cancel_reason = reason.strip()
    task.terminal_reason = "cancelled"
    scheduler._counters["cancellations"] += 1
    _audit(scheduler, now_ms, "task_cancelled", task_id, {"reason": task.cancel_reason, "previous_next_due_ms": previous_due})
    return {
        "task_id": task_id,
        "cancelled": True,
        "changed": True,
        "status": "cancelled",
        "reason": task.cancel_reason,
        "previous_next_due_ms": previous_due,
        "next_due_ms": None,
        "cancelled_at_ms": now_ms,
    }


def schedule_report(
    scheduler: TaskScheduler,
    *,
    include_tasks: bool = True,
    include_audit: bool = True,
    history_limit: int = 50,
    audit_limit: int = 50,
) -> Dict[str, Any]:
    """Apply expiry at the current clock and return a copied scheduler report."""
    scheduler = _require_scheduler(scheduler)
    if not isinstance(include_tasks, bool) or not isinstance(include_audit, bool):
        raise SchedulerError("INVALID_ARGUMENT", "include_tasks and include_audit must be booleans")
    _require(_is_int(history_limit) and history_limit >= 0, "INVALID_ARGUMENT", "history_limit must be a non-negative integer", history_limit=repr(history_limit))
    _require(_is_int(audit_limit) and audit_limit >= 0, "INVALID_ARGUMENT", "audit_limit must be a non-negative integer", audit_limit=repr(audit_limit))
    now_ms = _read_clock(scheduler)
    _expire_overdue(scheduler, now_ms)
    status_counts = {status: 0 for status in TASK_STATUSES}
    for task in scheduler._tasks.values():
        status_counts[task.status] += 1
    due_count = sum(
        1
        for task in scheduler._tasks.values()
        if task.status == "active" and task.next_due_ms is not None and task.next_due_ms <= now_ms
    )
    tasks = [scheduler._tasks[task_id].as_dict() for task_id in sorted(scheduler._tasks)] if include_tasks else []
    history = [copy.deepcopy(entry) for entry in scheduler._history[-history_limit:]] if history_limit > 0 else []
    audit: List[Dict[str, Any]] = []
    if include_audit and audit_limit > 0:
        audit = [copy.deepcopy(entry) for entry in scheduler._audit[-audit_limit:]]
    return {
        "scheduler": scheduler.name,
        "now_ms": now_ms,
        "running": scheduler._running,
        "task_count": len(scheduler._tasks),
        "status_counts": status_counts,
        "due_count": due_count,
        "counters": dict(scheduler._counters),
        "tasks": tasks,
        "history_count": len(scheduler._history),
        "history_total": scheduler._history_total,
        "history_dropped": scheduler._history_dropped,
        "history": history,
        "audit_appended": scheduler._audit_seq,
        "audit_dropped": scheduler._audit_dropped,
        "audit": audit,
    }
```

## Tests

### Input

```yaml
scheduler:
  name: demo
  clock_ms: 0
trigger:
  type: interval
  interval_ms: 100
  delay_ms: 0
handler: collect
misfire_policy: catch_up
```

### Expected

```yaml
first_due_ms: 0
task_status: active
run_occurrences: [0, 100, 200]
```

```python
def _scheduler(**kwargs):
    clock = kwargs.pop("clock", None) or ManualClock(1000)
    scheduler = TaskScheduler("dispatch", clock=clock, **kwargs)
    return scheduler, clock


def _expect_error(fn, code):
    try:
        fn()
    except SchedulerError as exc:
        assert exc.code == code, (exc.code, exc.message)
        return exc
    raise AssertionError(f"expected SchedulerError({code})")


def _utc_ms(year, month, day, hour=0, minute=0, second=0):
    moment = datetime(year, month, day, hour, minute, second, tzinfo=timezone.utc)
    return int(moment.timestamp() * 1000)


def test_configuration_and_manual_clock_are_validated():
    for kwargs in (
        {"name": "bad name"},
        {"max_occurrences_per_run": 0},
        {"cron_horizon_days": 0},
        {"history_capacity": 0},
        {"audit_capacity": 0},
        {"clock": "later"},
    ):
        _expect_error(lambda kw=kwargs: TaskScheduler(**kw), "INVALID_CONFIG")
    clock = ManualClock(10)
    assert clock.advance(5) == 15
    _expect_error(lambda: clock.advance(-1), "INVALID_ARGUMENT")
    _expect_error(lambda: ManualClock(True), "INVALID_ARGUMENT")


def test_schedule_once_respects_boundary_and_completes():
    scheduler, clock = _scheduler()
    calls = []

    def handler(ctx):
        calls.append((ctx.occurrence_ms, ctx.fired_at_ms, ctx.run_number, ctx.payload))
        return {"seen": ctx.payload["id"]}

    view = schedule_task(
        scheduler,
        "send-report",
        trigger={"type": "once", "delay_ms": 50},
        handler=handler,
        payload={"id": 7},
    )
    assert view["status"] == "active"
    assert view["next_due_ms"] == 1050
    assert view["trigger"] == {"type": "once", "at_ms": 1050}
    assert view["payload"] == {"id": 7}

    clock.advance(49)
    early = run_due_tasks(scheduler)
    assert early["executed_count"] == 0 and early["due_remaining"] == 0
    assert calls == []

    clock.advance(1)
    due = run_due_tasks(scheduler)
    assert due["executed_count"] == 1 and due["ok_count"] == 1
    assert due["occurrences"][0]["status"] == "ok"
    assert due["occurrences"][0]["occurrence_ms"] == 1050
    assert due["occurrences"][0]["fired_at_ms"] == 1050
    assert calls == [(1050, 1050, 1, {"id": 7})]
    assert due["occurrences"][0]["value"] == {"seen": 7}

    again = run_due_tasks(scheduler)
    assert again["executed_count"] == 0
    assert len(calls) == 1
    report = schedule_report(scheduler)
    assert report["tasks"][0]["status"] == "completed"
    assert report["tasks"][0]["runs"] == 1
    assert report["counters"]["completed"] == 1
    _expect_error(
        lambda: schedule_task(scheduler, "send-report", trigger={"type": "once", "at_ms": 2000}, handler=handler),
        "TASK_EXISTS",
    )


def test_interval_max_runs_and_idempotent_firing():
    scheduler, clock = _scheduler()
    seen = []

    def handler(ctx):
        seen.append((ctx.occurrence_ms, ctx.run_number))
        return ctx.run_number

    view = schedule_task(
        scheduler,
        "heartbeat",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0},
        handler=handler,
        max_runs=3,
    )
    assert view["next_due_ms"] == 1000

    first = run_due_tasks(scheduler)
    second_same_clock = run_due_tasks(scheduler)
    assert first["executed_count"] == 1 and second_same_clock["executed_count"] == 0
    clock.advance(100)
    assert run_due_tasks(scheduler)["executed_count"] == 1
    clock.advance(100)
    third = run_due_tasks(scheduler)
    assert third["executed_count"] == 1
    assert seen == [(1000, 1), (1100, 2), (1200, 3)]
    assert third["due_remaining"] == 0
    report = schedule_report(scheduler)
    task = report["tasks"][0]
    assert task["status"] == "completed"
    assert task["terminal_reason"] == "max_runs_reached"
    assert task["next_due_ms"] is None
    assert report["counters"]["runs_ok"] == 3
    assert report["history_total"] == 3


def test_priority_and_time_order_are_deterministic():
    scheduler, clock = _scheduler(clock=ManualClock(1000))
    order = []

    def make(label):
        def handler(ctx):
            order.append(label)
            return label
        return handler

    schedule_task(scheduler, "low", trigger={"type": "once", "at_ms": 1000}, handler=make("low"), priority=1)
    schedule_task(scheduler, "beta", trigger={"type": "once", "at_ms": 1000}, handler=make("beta"), priority=5)
    schedule_task(scheduler, "alpha", trigger={"type": "once", "at_ms": 1000}, handler=make("alpha"), priority=5)
    schedule_task(scheduler, "early", trigger={"type": "once", "at_ms": 900}, handler=make("early"), priority=0)
    result = run_due_tasks(scheduler)
    assert order == ["early", "alpha", "beta", "low"]
    assert result["executed_count"] == 4
    assert [row["task_id"] for row in result["occurrences"]] == [
        "early",
        "alpha",
        "beta",
        "low",
    ]


def test_cron_expression_resolves_minute_occurrences():
    base = _utc_ms(2026, 1, 1, 12, 7, 0)
    scheduler, clock = _scheduler(clock=ManualClock(base))
    seen = []

    def handler(ctx):
        seen.append(ctx.occurrence_ms)
        return "done"

    view = schedule_task(
        scheduler,
        "quarter-hour",
        trigger={"type": "cron", "expression": "*/15 * * * *"},
        handler=handler,
        max_runs=3,
    )
    assert view["next_due_ms"] == _utc_ms(2026, 1, 1, 12, 15, 0)
    clock.advance(7 * 60 * 1000)
    assert run_due_tasks(scheduler)["executed_count"] == 0
    clock.advance(60 * 1000)
    first = run_due_tasks(scheduler)
    assert first["executed_count"] == 1
    assert seen == [_utc_ms(2026, 1, 1, 12, 15, 0)]
    assert schedule_report(scheduler)["tasks"][0]["next_due_ms"] == _utc_ms(2026, 1, 1, 12, 30, 0)
    clock.advance(15 * 60 * 1000)
    assert run_due_tasks(scheduler)["executed_count"] == 1
    clock.advance(15 * 60 * 1000)
    final = run_due_tasks(scheduler)
    assert final["executed_count"] == 1
    assert seen == [
        _utc_ms(2026, 1, 1, 12, 15, 0),
        _utc_ms(2026, 1, 1, 12, 30, 0),
        _utc_ms(2026, 1, 1, 12, 45, 0),
    ]
    assert schedule_report(scheduler)["tasks"][0]["status"] == "completed"


def test_cron_day_semantics_leap_day_and_sunday_alias():
    start = _utc_ms(2026, 1, 1, 0, 0, 0)
    scheduler, _ = _scheduler(clock=ManualClock(start))
    schedule_task(
        scheduler,
        "thirteenth-or-friday",
        trigger={"type": "cron", "expression": "0 0 13 * 5"},
        handler=lambda ctx: "hit",
    )
    task = schedule_report(scheduler)["tasks"][0]
    assert task["next_due_ms"] == _utc_ms(2026, 1, 2, 0, 0, 0)

    scheduler2, _ = _scheduler(clock=ManualClock(start))
    schedule_task(
        scheduler2,
        "sunday",
        trigger={"type": "cron", "expression": "30 6 * * 7"},
        handler=lambda ctx: "hit",
    )
    sunday = schedule_report(scheduler2)["tasks"][0]["next_due_ms"]
    assert datetime.fromtimestamp(sunday / 1000, tz=timezone.utc).weekday() == 6
    assert datetime.fromtimestamp(sunday / 1000, tz=timezone.utc).hour == 6
    assert datetime.fromtimestamp(sunday / 1000, tz=timezone.utc).minute == 30

    leap_start = _utc_ms(2026, 3, 1, 0, 0, 0)
    scheduler3, _ = _scheduler(clock=ManualClock(leap_start))
    schedule_task(
        scheduler3,
        "leap-day",
        trigger={"type": "cron", "expression": "0 0 29 2 *"},
        handler=lambda ctx: "hit",
    )
    leap_due = schedule_report(scheduler3)["tasks"][0]["next_due_ms"]
    assert leap_due == _utc_ms(2028, 2, 29, 0, 0, 0)


def test_invalid_cron_and_unusable_cron_are_rejected():
    scheduler, _ = _scheduler()
    bad_expressions = [
        "",
        "* * * *",
        "* * * * * *",
        "60 * * * *",
        "* 24 * * *",
        "* * 0 * *",
        "* * * 13 *",
        "* * * * 8",
        "*/0 * * * *",
        "5-1 * * * *",
        "abc * * * *",
        "1,,2 * * * *",
        "*/x * * * *",
    ]
    for expression in bad_expressions:
        _expect_error(
            lambda expr=expression: schedule_task(
                scheduler, "bad-cron", trigger={"type": "cron", "expression": expr}, handler=lambda ctx: 1
            ),
            "INVALID_CRON",
        )
    _expect_error(
        lambda: schedule_task(
            scheduler, "impossible", trigger={"type": "cron", "expression": "0 0 31 2 *"}, handler=lambda ctx: 1
        ),
        "UNUSABLE_CRON",
    )
    assert schedule_report(scheduler, include_audit=False)["task_count"] == 0


def test_trigger_and_argument_validation():
    scheduler, _ = _scheduler()
    valid_handler = lambda ctx: 1
    bad_schedules = [
        ("BadId", {"type": "once", "delay_ms": 1}, {}, "INVALID_ARGUMENT"),
        ("t", {"type": "once"}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "once", "at_ms": 10, "delay_ms": 10}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "once", "at_ms": -1}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "once", "delay_ms": True}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "once", "at_ms": 10, "extra": 1}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "interval"}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "interval", "interval_ms": 0}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "interval", "interval_ms": 10, "at_ms": 1, "delay_ms": 2}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "cron"}, {}, "INVALID_CRON"),
        ("t", {"type": "cron", "expression": "* * * * *", "at_ms": 1}, {}, "INVALID_TRIGGER"),
        ("t", {"type": "later"}, {}, "INVALID_TRIGGER"),
        ("t", "not-a-mapping", {}, "INVALID_TRIGGER"),
        ("t", {"type": "once", "delay_ms": 10}, {"priority": True}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 10}, {"priority": 2_000_000}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 10}, {"max_runs": 0}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 10}, {"expires_at_ms": -1}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 10}, {"misfire_policy": "retry"}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 10}, {"handler": "nope"}, "INVALID_ARGUMENT"),
        ("t", {"type": "once", "delay_ms": 50}, {"expires_at_ms": 1050}, "INVALID_EXPIRY"),
        ("t", {"type": "once", "delay_ms": 50}, {"expires_at_ms": 1000}, "INVALID_EXPIRY"),
    ]
    for task_id, trigger, overrides, expected in bad_schedules:
        kwargs = {"trigger": trigger, "handler": valid_handler}
        kwargs.update(overrides)
        _expect_error(
            lambda tid=task_id, kw=kwargs: schedule_task(scheduler, tid, **kw), expected
        )
    assert schedule_report(scheduler, include_audit=False)["task_count"] == 0


def test_misfire_run_once_fires_once_and_records_skipped_backlog():
    scheduler, clock = _scheduler()
    calls = []

    def handler(ctx):
        calls.append((ctx.occurrence_ms, ctx.fired_at_ms, ctx.lateness_ms))
        return "ok"

    schedule_task(
        scheduler,
        "batch",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0},
        handler=handler,
        misfire_policy="run_once",
    )
    clock.advance(350)
    report = run_due_tasks(scheduler)
    assert calls == [(1000, 1350, 350)]
    assert report["executed_count"] == 1
    assert report["missed_count"] == 3
    statuses = [(row["status"], row["missed_count"]) for row in report["occurrences"]]
    assert statuses == [("ok", 0), ("missed", 3)]
    missed = report["occurrences"][1]
    assert missed["occurrence_ms"] == 1100
    assert missed["lateness_ms"] == 250
    assert report["due_remaining"] == 0
    task = schedule_report(scheduler)["tasks"][0]
    assert task["status"] == "active"
    assert task["next_due_ms"] == 1400
    assert task["runs"] == 1
    assert schedule_report(scheduler)["counters"]["runs_missed"] == 3
    assert run_due_tasks(scheduler)["executed_count"] == 0


def test_misfire_skip_records_missed_backlog_and_keeps_schedule():
    scheduler, clock = _scheduler()
    calls = []
    schedule_task(
        scheduler,
        "skip-me",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0},
        handler=lambda ctx: calls.append(ctx.occurrence_ms),
        misfire_policy="skip",
    )
    clock.advance(350)
    report = run_due_tasks(scheduler)
    assert calls == []
    assert report["executed_count"] == 0
    assert report["missed_count"] == 4
    row = report["occurrences"][0]
    assert row["status"] == "missed" and row["missed_count"] == 4
    assert row["occurrence_ms"] == 1000 and row["fired_at_ms"] == 1350
    task = schedule_report(scheduler)["tasks"][0]
    assert task["next_due_ms"] == 1400 and task["status"] == "active"
    clock.advance(50)
    fired = run_due_tasks(scheduler)
    assert calls == [1400]
    assert fired["executed_count"] == 1 and fired["missed_count"] == 0


def test_one_shot_skip_marks_task_missed():
    scheduler, clock = _scheduler()
    calls = []
    schedule_task(
        scheduler,
        "one-shot",
        trigger={"type": "once", "delay_ms": 10},
        handler=lambda ctx: calls.append("ran"),
        misfire_policy="skip",
    )
    clock.advance(20)
    report = run_due_tasks(scheduler)
    assert calls == []
    assert report["missed_count"] == 1
    assert report["occurrences"][0]["status"] == "missed"
    task = schedule_report(scheduler)["tasks"][0]
    assert task["status"] == "missed"
    assert task["terminal_reason"] == "misfire_skipped"
    assert task["runs"] == 0 and task["next_due_ms"] is None
    assert run_due_tasks(scheduler)["executed_count"] == 0
    _expect_error(
        lambda: cancel_task(scheduler, "one-shot"),
        "TASK_NOT_ACTIVE",
    )


def test_misfire_catch_up_is_bounded_and_resumable():
    scheduler, clock = _scheduler()
    seen = []

    def handler(ctx):
        seen.append((ctx.occurrence_ms, ctx.fired_at_ms, ctx.run_number, ctx.lateness_ms))
        return ctx.run_number

    schedule_task(
        scheduler,
        "catch-up",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0},
        handler=handler,
        misfire_policy="catch_up",
    )
    clock.advance(350)
    first = run_due_tasks(scheduler, limit=2)
    assert first["executed_count"] == 2
    assert first["limit_reached"] is True
    assert first["due_remaining"] == 1
    assert [row["occurrence_ms"] for row in first["occurrences"]] == [1000, 1100]
    assert seen == [
        (1000, 1350, 1, 350),
        (1100, 1350, 2, 250),
    ]
    second = run_due_tasks(scheduler, limit=10)
    assert second["executed_count"] == 2
    assert second["limit_reached"] is False
    assert second["due_remaining"] == 0
    assert [row["occurrence_ms"] for row in second["occurrences"]] == [1200, 1300]
    assert seen[-1] == (1300, 1350, 4, 50)
    assert schedule_report(scheduler)["tasks"][0]["next_due_ms"] == 1400
    assert len({(row["task_id"], row["occurrence_ms"]) for row in schedule_report(scheduler, history_limit=100)["history"]}) == 4
    _expect_error(lambda: run_due_tasks(scheduler, limit=0), "INVALID_ARGUMENT")


def test_handler_failures_are_recorded_and_do_not_block_other_tasks():
    scheduler, clock = _scheduler()
    attempts = []

    def broken(ctx):
        attempts.append("broken")
        raise ValueError("boom")

    schedule_task(scheduler, "broken", trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0}, handler=broken)
    schedule_task(scheduler, "healthy", trigger={"type": "once", "delay_ms": 0}, handler=lambda ctx: "fine")
    schedule_task(scheduler, "uncopyable", trigger={"type": "once", "delay_ms": 0}, handler=lambda ctx: (x for x in range(2)))
    report = run_due_tasks(scheduler)
    assert report["executed_count"] == 3
    assert report["ok_count"] == 1
    assert report["failed_count"] == 2
    by_task = {row["task_id"]: row for row in report["occurrences"]}
    assert by_task["broken"]["status"] == "failed"
    assert by_task["broken"]["error"] == "ValueError: boom"
    assert by_task["healthy"]["status"] == "ok" and by_task["healthy"]["value"] == "fine"
    assert by_task["uncopyable"]["status"] == "failed"
    assert "ValueError" in by_task["uncopyable"]["error"]
    tasks = {task["task_id"]: task for task in schedule_report(scheduler)["tasks"]}
    assert tasks["broken"]["status"] == "active"
    assert tasks["broken"]["next_due_ms"] == 1100
    assert tasks["broken"]["failures"] == 1
    assert tasks["healthy"]["status"] == "completed"
    assert tasks["uncopyable"]["status"] == "completed"
    clock.advance(100)
    second = run_due_tasks(scheduler)
    assert attempts == ["broken", "broken"]
    assert second["failed_count"] == 1
    assert schedule_report(scheduler)["counters"]["runs_failed"] == 3


def test_cancellation_is_idempotent_and_handler_can_cancel_itself():
    scheduler, clock = _scheduler()
    calls = []
    schedule_task(
        scheduler,
        "stopped",
        trigger={"type": "interval", "interval_ms": 50, "delay_ms": 0},
        handler=lambda ctx: calls.append("stopped"),
    )
    first = cancel_task(scheduler, "stopped", reason="operator request")
    assert first["changed"] is True
    assert first["status"] == "cancelled" and first["reason"] == "operator request"
    assert first["cancelled_at_ms"] == 1000
    second = cancel_task(scheduler, "stopped", reason="other")
    assert second["changed"] is False and second["reason"] == "operator request"
    clock.advance(100)
    assert run_due_tasks(scheduler)["executed_count"] == 0
    assert calls == []
    _expect_error(lambda: cancel_task(scheduler, "ghost"), "TASK_NOT_FOUND")
    _expect_error(lambda: cancel_task(scheduler, ""), "INVALID_ARGUMENT")

    def self_cancel(ctx):
        result = cancel_task(scheduler, "self-cancel", reason="done now")
        return result["changed"]

    schedule_task(
        scheduler,
        "self-cancel",
        trigger={"type": "interval", "interval_ms": 50, "delay_ms": 0},
        handler=self_cancel,
    )
    clock.advance(50)
    report = run_due_tasks(scheduler)
    assert report["executed_count"] == 1
    assert report["occurrences"][0]["value"] is True
    task = {item["task_id"]: item for item in schedule_report(scheduler)["tasks"]}["self-cancel"]
    assert task["status"] == "cancelled"
    assert task["next_due_ms"] is None
    assert task["cancel_reason"] == "done now"
    assert schedule_report(scheduler)["counters"]["cancellations"] == 2
    assert cancel_task(scheduler, "self-cancel")["changed"] is False


def test_expiry_is_inclusive_and_prevents_firing():
    scheduler, clock = _scheduler()
    calls = []
    schedule_task(
        scheduler,
        "expires-before-run",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 50},
        handler=lambda ctx: calls.append(ctx.occurrence_ms),
        expires_at_ms=1200,
    )
    clock.advance(50)
    first = run_due_tasks(scheduler)
    assert calls == [1050]
    assert first["executed_count"] == 1
    assert schedule_report(scheduler)["tasks"][0]["status"] == "active"
    clock.advance(100)
    second = run_due_tasks(scheduler)
    assert calls == [1050, 1150]
    assert second["executed_count"] == 1
    task = schedule_report(scheduler)["tasks"][0]
    assert task["status"] == "expired"
    assert task["terminal_reason"] == "expired_before_next_run"
    assert task["next_due_ms"] is None
    assert schedule_report(scheduler)["counters"]["expirations"] == 1

    clock2 = ManualClock(500)
    scheduler2 = TaskScheduler("two", clock=clock2)
    schedule_task(
        scheduler2,
        "boundary",
        trigger={"type": "once", "at_ms": 550},
        handler=lambda ctx: calls.append("boundary"),
        expires_at_ms=600,
    )
    clock2.advance(100)
    result = run_due_tasks(scheduler2)
    assert result["executed_count"] == 0
    boundary = schedule_report(scheduler2)["tasks"][0]
    assert boundary["status"] == "expired"
    assert boundary["terminal_reason"] == "expiry_reached"
    assert boundary["runs"] == 0
    events = [entry["event"] for entry in schedule_report(scheduler2)["audit"]]
    assert "task_expired" in events


def test_cron_misfire_policies_and_report_sweep_expiry():
    base = _utc_ms(2026, 1, 1, 0, 0, 0)
    scheduler, clock = _scheduler(clock=ManualClock(base))
    seen = []
    schedule_task(
        scheduler,
        "cron-run-once",
        trigger={"type": "cron", "expression": "*/10 * * * *"},
        handler=lambda ctx: seen.append(ctx.occurrence_ms),
        misfire_policy="run_once",
    )
    clock.advance(35 * 60 * 1000)
    report = run_due_tasks(scheduler)
    assert report["executed_count"] == 1
    assert seen == [base]
    assert report["missed_count"] == 3
    row_missed = [row for row in report["occurrences"] if row["status"] == "missed"][0]
    assert row_missed["occurrence_ms"] == base + 10 * 60 * 1000
    assert row_missed["missed_count"] == 3
    next_due = schedule_report(scheduler)["tasks"][0]["next_due_ms"]
    assert next_due == base + 40 * 60 * 1000

    scheduler2, clock2 = _scheduler(clock=ManualClock(base))
    schedule_task(
        scheduler2,
        "cron-skip",
        trigger={"type": "cron", "expression": "*/10 * * * *"},
        handler=lambda ctx: 1,
        misfire_policy="skip",
    )
    clock2.advance(25 * 60 * 1000)
    skipped = run_due_tasks(scheduler2)
    assert skipped["executed_count"] == 0
    assert skipped["missed_count"] == 3
    assert schedule_report(scheduler2)["tasks"][0]["next_due_ms"] == base + 30 * 60 * 1000

    scheduler3, clock3 = _scheduler(clock=ManualClock(base))
    schedule_task(
        scheduler3,
        "sweep-expiry",
        trigger={"type": "cron", "expression": "0 0 * * *"},
        handler=lambda ctx: 1,
        expires_at_ms=base + 24 * 60 * 60 * 1000,
    )
    clock3.advance(24 * 60 * 60 * 1000)
    swept = schedule_report(scheduler3)
    assert swept["tasks"][0]["status"] == "expired"
    assert swept["tasks"][0]["terminal_reason"] == "expiry_reached"
    assert swept["due_count"] == 0
    assert swept["counters"]["expirations"] == 1
    assert run_due_tasks(scheduler3)["executed_count"] == 0


def test_payload_isolation_and_schedule_report_copies():
    scheduler, clock = _scheduler()
    payload = {"items": [1]}
    contexts = []

    def handler(ctx):
        contexts.append((ctx.task_id, list(ctx.payload["items"])))
        ctx.payload["items"].append(2)
        return {"items": list(ctx.payload["items"])}

    schedule_task(
        scheduler,
        "isolated",
        trigger={"type": "interval", "interval_ms": 10, "delay_ms": 0},
        handler=handler,
        payload=payload,
    )
    payload["items"].append(99)
    run_due_tasks(scheduler)
    clock.advance(10)
    second = run_due_tasks(scheduler)
    assert contexts == [("isolated", [1]), ("isolated", [1])]
    assert second["occurrences"][0]["value"] == {"items": [1, 2]}

    report = schedule_report(scheduler, history_limit=1, audit_limit=2)
    assert report["scheduler"] == "dispatch"
    assert report["now_ms"] == 1010
    assert report["tasks"][0]["payload"] == {"items": [1]}
    assert len(report["history"]) == 1 and report["history_total"] == 2
    assert len(report["audit"]) == 2 and report["audit_appended"] > 2
    report["tasks"][0]["payload"]["items"].append(7)
    report["tasks"][0]["status"] = "cancelled"
    report["history"][0]["value"]["items"].append(8)
    report["audit"].clear()
    fresh = schedule_report(scheduler)
    assert fresh["tasks"][0]["status"] == "active"
    assert fresh["tasks"][0]["payload"] == {"items": [1]}
    assert fresh["history"][-1]["value"] == {"items": [1, 2]}
    assert len(fresh["audit"]) == fresh["audit_appended"] and len(fresh["audit"]) >= 3
    limited = schedule_report(scheduler, include_tasks=False, include_audit=False, history_limit=0)
    assert limited["tasks"] == [] and limited["history"] == [] and limited["audit"] == []
    _expect_error(lambda: schedule_report(scheduler, history_limit=-1), "INVALID_ARGUMENT")
    _expect_error(lambda: schedule_report(scheduler, include_tasks="yes"), "INVALID_ARGUMENT")


def test_reentrant_run_and_failed_task_retry_are_deterministic():
    scheduler, clock = _scheduler()
    codes = []

    def nested(ctx):
        try:
            run_due_tasks(scheduler)
        except SchedulerError as exc:
            codes.append(exc.code)
            return "nested-busy"
        return "unexpected"

    schedule_task(scheduler, "nested", trigger={"type": "once", "delay_ms": 0}, handler=nested)
    report = run_due_tasks(scheduler)
    assert codes == ["SCHEDULER_BUSY"]
    assert report["ok_count"] == 1
    assert report["occurrences"][0]["value"] == "nested-busy"
    assert schedule_report(scheduler)["running"] is False


def test_history_and_audit_capacities_are_bounded():
    scheduler, clock = _scheduler(history_capacity=2, audit_capacity=3)
    schedule_task(
        scheduler,
        "many",
        trigger={"type": "interval", "interval_ms": 10, "delay_ms": 0},
        handler=lambda ctx: ctx.run_number,
    )
    for _ in range(4):
        run_due_tasks(scheduler)
        clock.advance(10)
    report = schedule_report(scheduler, history_limit=10, audit_limit=10)
    assert report["history_count"] == 2
    assert report["history_total"] == 4
    assert report["history_dropped"] == 2
    assert [row["seq"] for row in report["history"]] == [3, 4]
    assert len(report["audit"]) == 3
    assert report["audit_appended"] == 5
    assert report["audit_dropped"] == report["audit_appended"] - 3
    assert [entry["seq"] for entry in report["audit"]] == [
        report["audit_appended"] - 2,
        report["audit_appended"] - 1,
        report["audit_appended"],
    ]


def test_clock_contract_is_enforced():
    ticks = [1000]
    scheduler = TaskScheduler("clocked", clock=lambda: ticks[0])
    schedule_task(
        scheduler,
        "tick",
        trigger={"type": "once", "delay_ms": 0},
        handler=lambda ctx: "ok",
    )
    ticks[0] = 1001
    assert run_due_tasks(scheduler)["executed_count"] == 1
    ticks[0] = 999
    _expect_error(lambda: schedule_report(scheduler), "CLOCK_REGRESSION")
    ticks[0] = 1001
    assert schedule_report(scheduler)["now_ms"] == 1001

    bad = TaskScheduler("bad", clock=lambda: "soon")
    _expect_error(lambda: schedule_report(bad), "INVALID_CLOCK")
    negative = TaskScheduler("negative", clock=lambda: -1)
    _expect_error(lambda: schedule_report(negative), "INVALID_CLOCK")
```

## Examples

```python
def main():
    clock = ManualClock(0)
    scheduler = TaskScheduler("demo", clock=clock, max_occurrences_per_run=10)
    executed = []

    schedule_task(
        scheduler,
        "collect",
        trigger={"type": "interval", "interval_ms": 100, "delay_ms": 0},
        handler=lambda ctx: executed.append((ctx.task_id, ctx.occurrence_ms, ctx.run_number)),
        misfire_policy="catch_up",
        max_runs=3,
    )
    schedule_task(
        scheduler,
        "urgent",
        trigger={"type": "once", "at_ms": 50},
        handler=lambda ctx: executed.append((ctx.task_id, ctx.occurrence_ms, ctx.run_number)),
        priority=10,
    )
    print("scheduled:", [task["task_id"] for task in schedule_report(scheduler)["tasks"]])
    clock.advance(250)
    report = run_due_tasks(scheduler)
    print("run:", report["executed_count"], "executed", "missed", report["missed_count"],
          "due_remaining", report["due_remaining"])
    for row in report["occurrences"]:
        print(f"  {row['task_id']} {row['status']} occurrence={row['occurrence_ms']} run={row['run_number']}")
    summary = schedule_report(scheduler)
    print("status_counts:", summary["status_counts"])
    print("counters:", summary["counters"])
    print("audit tail:", [entry["event"] for entry in summary["audit"][-4:]])


main()
# scheduled: ['collect', 'urgent']
# run: 4 executed missed 0 due_remaining 0
#   collect ok occurrence=0 run=1
#   urgent ok occurrence=50 run=1
#   collect ok occurrence=100 run=2
#   collect ok occurrence=200 run=3
# status_counts: {'active': 0, 'completed': 2, 'cancelled': 0, 'expired': 0, 'missed': 0}
# counters: {'scheduled': 2, 'runs_ok': 4, 'runs_failed': 0, 'runs_missed': 0, 'cancellations': 0, 'expirations': 0, 'completed': 2}
# audit tail: ['task_completed', 'occurrence_fired', 'occurrence_fired', 'task_completed']
```

## Related Modules

- [DAG Workflow Runtime](./workflow-runtime.mam) — executes the workflow plans that scheduled tasks trigger
- [Sandbox Pool Runtime](./sandbox-pool.mam) — leases execution slots consumed by scheduled jobs
- [Artifact Store Runtime](./artifact-runtime.mam) — stores outputs and retention windows for scheduled runs
- [Sandboxed Step Runner](./runtime.mam) — per-step budgets used inside scheduled handlers
- [Runtime examples overview](../README.md)

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Runtime templates](../../templates/runtime/)
- [Service templates](../../templates/service/)
- [Python datetime documentation](https://docs.python.org/3/library/datetime.html)
