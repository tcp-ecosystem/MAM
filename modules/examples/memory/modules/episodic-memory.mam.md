---
# MAM Metadata
id: example-episodic-memory
name: Episodic Memory Log
version: 2.0.0
type: memory

author: MAM Team

description: >
  Deterministic append-only episodic memory log: each session keeps a bounded
  timeline of typed events with importance, tags, absolute TTL expiry, FIFO
  retention, sensitive-key refusal, timeline reading, filtered search, and
  idempotent pruning under an injected clock with structured diagnostics and
  no network or filesystem writes.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - memory
  - episodic
  - timeline
  - retention

dependencies: []

capabilities:
  - append_event
  - read_timeline
  - search_events
  - prune_events

permissions:
  filesystem:
    - read
---

# Episodic Memory Log

## Purpose

Episodic Memory Log records what happened during a session as an ordered,
append-only timeline of typed events. It answers the questions an agent asks
after the fact: what happened, in what order, how important was it, and which
events match a topic? Events carry a normalized `kind`, a concise `summary`,
the acting `actor`, an importance score from 1 to 5, optional tags, and an
absolute expiry deadline.

The log is deterministic and offline. A zero-argument clock callable is
injected at construction, and every time-dependent capability reads only that
callable. Events are immutable frozen dataclasses, sensitive substrings are
refused before the clock is read, retention is bounded per session with FIFO
eviction, and expired events are removed lazily by reads, searches, and
pruning. No filesystem writes, network calls, environment reads, or global
mutable state are used.

Timeline ordering is insertion order by monotonic `event_id`, which stays
deterministic even when the injected clock returns equal timestamps or moves
backward. Read and search capabilities are strictly scoped to one session;
only maintenance `prune_events` may be called without a session identifier to
sweep every session. The module never interprets event text as instructions.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| session_id | string | Yes | Non-empty session identifier up to 128 characters, no NUL |
| kind | string | Yes | Event category normalized to lowercase, matching `[a-z][a-z0-9_.-]{0,63}` |
| summary | string | Yes | Event description, 1 to 2,000 characters, scanned for blocked keys |
| actor | string | No | Acting party normalized to lowercase, defaults to `user`, max 64 characters |
| importance | number | No | Integer from 1 through 5, defaults to 3 |
| tags | array | No | Up to 16 short labels, each 1 to 32 characters, no NUL |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| ttl | number | No | Positive finite seconds up to one year, defaults to 86,400 |
| max_events | number | No | Per-session live cap, integer from 1 through 100,000, defaults to 256 |
| query | string | No | Case-insensitive substring filter, empty string matches all |
| limit | number | No | Optional positive integer cap on returned events |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| stored | boolean | `True` only when the event was appended |
| event_id | number | Monotonic event identifier, `0` on refusal |
| occurred_at | number | Clock value recorded at append, `0.0` on refusal |
| expires_at | number | Absolute expiry clock value, `0.0` on refusal |
| retained | number | Live event count in the session after append, `0` on refusal |
| evicted_ids | array | Event identifiers evicted FIFO during the append |
| expired_removed | number | Expired events lazily removed by the operation |
| reason | string | Empty on success, otherwise `blocked_key:<key>` |
| diagnostics | array | Structured trace strings for the append decision |
| events | array | Frozen `Event` records in chronological event-id order |
| total_live | number | Live events in the session after lazy expiration |
| truncated | boolean | `True` when a limit hid additional matching events |
| matches | array | Frozen `Event` records matching search filters, oldest first |
| searched_live | number | Live events evaluated by the search |
| removed | number | Expired events removed by `prune_events` |
| sessions_scanned | number | Sessions inspected by `prune_events` |
| sessions_removed | number | Empty sessions dropped after pruning |
| remaining_live | number | Live events left in the pruned scope |

## Capabilities

### append_event

Validate session, kind, summary, actor, importance, TTL, and tags; refuse
blocked substrings before reading the clock; lazily purge expired events in the
target session; evict oldest live events FIFO when at capacity; then append an
immutable event with a monotonic identifier and absolute deadline. Returns a
structured `AppendEventResult` with diagnostics.

### read_timeline

Lazily purge expired events in one session and return live events in
chronological order. Optional `since` and `until` clock bounds filter on
`occurred_at` inclusively and must satisfy `since <= until`. When `limit` is
supplied, the newest `limit` matching events are returned in chronological
order with `truncated=True` if more matched.

### search_events

Lazily purge expired events in one session, then match live events by
case-insensitive query substring across summary, kind, actor, and tags, by an
optional tuple of normalized kinds, and by minimum importance. Results stay in
chronological order; an optional limit keeps the newest matches and reports
`truncated`. Searches never cross session boundaries.

### prune_events

Remove expired events across all sessions when `session_id` is omitted, or
within one session when supplied. Empty sessions are dropped, and the result
reports removed events, sessions scanned, sessions removed, and remaining live
events in scope. Pruning is idempotent at a fixed clock value.

## Rules

- Session identifiers are non-empty, non-whitespace strings without NUL bytes
  and at most 128 characters; sessions are matched exactly.
- `kind` is stripped and lowercased, then must match
  `^[a-z][a-z0-9_.-]{0,63}$`; invalid types raise `TypeError` and invalid
  shapes raise `ValueError`.
- `actor` is stripped and lowercased, then must match
  `^[a-z0-9][a-z0-9_.:-]{0,63}$`.
- `summary` is a string from 1 to 2,000 characters after trimming; non-strings
  raise `TypeError` and empty or oversized summaries raise `ValueError`.
- `importance` is an integer from 1 through 5, excluding booleans.
- `tags` is a list or tuple of at most 16 non-empty strings of at most 32
  characters without NUL bytes, stored as an immutable tuple in input order.
- Blocked substrings are checked case-insensitively in the fixed order
  `password`, `token`, `api_key`, `secret` across kind, actor, summary, and
  tags. Refusal returns `stored=False`, `reason=blocked_key:<key>`, performs no
  clock read, and leaves stored events and the identifier counter unchanged.
- Default TTL is 86,400 seconds; per-append `ttl` overrides it. TTL must be a
  finite number greater than zero and at most 31,536,000 seconds.
- Expiry is absolute: an event is live strictly while `now < expires_at`;
  reads and searches remove expired events lazily and report the count.
- Per-session retention defaults to 256 live events. Overflow evicts the
  oldest live events FIFO by ascending `event_id`.
- Event identifiers increase monotonically across all sessions and are never
  reused. Timeline ordering is ascending `event_id` regardless of clock value.
- `since` and `until` filters compare `occurred_at` inclusively and must be
  finite numbers with `since <= until`.
- No network access, filesystem writes, environment reads, global mutable
  state, or interpretation of event text as instructions occurs.

## Workflow

```mermaid
flowchart TD
    A[append_event session kind summary fields] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C{blocked substring in text}
    C -->|yes| R[increment refusals return stored false reason]
    C -->|no| D[read injected clock]
    D --> E[purge expired events in target session]
    E --> F{live count at max_events}
    F -->|yes| G[evict oldest live events FIFO]
    F -->|no| H[allocate next event_id]
    G --> H
    H --> I[append immutable event with expires_at]
    I --> J[return AppendEventResult]
    K[read_timeline session filters] --> L[read clock purge expired in session]
    L --> M[filter live by since until query and limit]
    M --> N[return TimelineResult]
    O[search_events session filters] --> P[read clock purge expired in session]
    P --> Q[match query kinds and importance]
    Q --> S[return SearchResult chronological]
    T[prune_events optional session] --> U[read clock remove expired and drop empty sessions]
    U --> V[return PruneResult]
```

## Python

```python
"""Deterministic append-only episodic memory log (stdlib only)."""

import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Iterable

BLOCKED_KEYS = ("password", "token", "api_key", "secret")
DEFAULT_TTL_SECONDS = 86_400.0
MAX_TTL_SECONDS = 31_536_000.0
DEFAULT_MAX_EVENTS = 256
MIN_MAX_EVENTS = 1
MAX_EVENTS_LIMIT = 100_000
MAX_SESSION_LENGTH = 128
MAX_SUMMARY_LENGTH = 2_000
MAX_TAGS = 16
MAX_TAG_LENGTH = 32
MAX_QUERY_LENGTH = 256
KIND_PATTERN = re.compile(r"^[a-z][a-z0-9_.-]{0,63}$")
ACTOR_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_.:-]{0,63}$")
DEFAULT_IMPORTANCE = 3
MIN_IMPORTANCE = 1
MAX_IMPORTANCE = 5


def _validate_session_id(session_id: Any) -> str:
    if not isinstance(session_id, str):
        raise TypeError("session_id must be a string")
    if session_id.strip() == "":
        raise ValueError("session_id must be a non-empty string")
    if "\x00" in session_id:
        raise ValueError("session_id must not contain NUL characters")
    if len(session_id) > MAX_SESSION_LENGTH:
        raise ValueError(
            f"session_id must be at most {MAX_SESSION_LENGTH} characters"
        )
    return session_id


def _validate_kind(kind: Any) -> str:
    if not isinstance(kind, str):
        raise TypeError("kind must be a string")
    normalized = kind.strip().lower()
    if not KIND_PATTERN.fullmatch(normalized):
        raise ValueError(
            "kind must match ^[a-z][a-z0-9_.-]{0,63}$ after normalization"
        )
    return normalized


def _validate_actor(actor: Any) -> str:
    if not isinstance(actor, str):
        raise TypeError("actor must be a string")
    normalized = actor.strip().lower()
    if not ACTOR_PATTERN.fullmatch(normalized):
        raise ValueError(
            "actor must match ^[a-z0-9][a-z0-9_.:-]{0,63}$ after normalization"
        )
    return normalized


def _validate_summary(summary: Any) -> str:
    if not isinstance(summary, str):
        raise TypeError("summary must be a string")
    if summary.strip() == "":
        raise ValueError("summary must not be empty or whitespace-only")
    if len(summary) > MAX_SUMMARY_LENGTH:
        raise ValueError(
            f"summary must be at most {MAX_SUMMARY_LENGTH} characters"
        )
    return summary


def _validate_importance(importance: Any) -> int:
    if isinstance(importance, bool) or not isinstance(importance, int):
        raise TypeError("importance must be an integer")
    if not MIN_IMPORTANCE <= importance <= MAX_IMPORTANCE:
        raise ValueError(
            f"importance must be between {MIN_IMPORTANCE} and {MAX_IMPORTANCE}"
        )
    return importance


def _validate_ttl(ttl: Any, label: str = "ttl") -> float:
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise TypeError(f"{label} must be a number")
    value = float(ttl)
    if not math.isfinite(value):
        raise ValueError(f"{label} must be finite")
    if value <= 0.0 or value > MAX_TTL_SECONDS:
        raise ValueError(f"{label} must be > 0 and <= {MAX_TTL_SECONDS}")
    return value


def _validate_max_events(max_events: Any) -> int:
    if isinstance(max_events, bool) or not isinstance(max_events, int):
        raise TypeError("max_events must be an integer")
    if not MIN_MAX_EVENTS <= max_events <= MAX_EVENTS_LIMIT:
        raise ValueError(
            f"max_events must be between {MIN_MAX_EVENTS} and {MAX_EVENTS_LIMIT}"
        )
    return max_events


def _validate_tags(tags: Any) -> tuple[str, ...]:
    if not isinstance(tags, (list, tuple)):
        raise TypeError("tags must be a list or tuple of strings")
    if len(tags) > MAX_TAGS:
        raise ValueError(f"tags must contain at most {MAX_TAGS} entries")
    validated: list[str] = []
    for tag in tags:
        if not isinstance(tag, str):
            raise TypeError("each tag must be a string")
        if tag.strip() == "":
            raise ValueError("tags must not be empty or whitespace-only")
        if "\x00" in tag:
            raise ValueError("tags must not contain NUL characters")
        if len(tag) > MAX_TAG_LENGTH:
            raise ValueError(
                f"each tag must be at most {MAX_TAG_LENGTH} characters"
            )
        validated.append(tag)
    return tuple(validated)


def _validate_limit(limit: Any) -> int | None:
    if limit is None:
        return None
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise TypeError("limit must be an integer")
    if not 1 <= limit <= MAX_EVENTS_LIMIT:
        raise ValueError(f"limit must be between 1 and {MAX_EVENTS_LIMIT}")
    return limit


def _validate_time_bound(value: Any, label: str) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    result = float(value)
    if not math.isfinite(result):
        raise ValueError(f"{label} must be finite")
    return result


def _blocked_key(texts: Iterable[str]) -> str | None:
    lowered = [text.lower() for text in texts]
    for key in BLOCKED_KEYS:
        if any(key in text for text in lowered):
            return key
    return None


@dataclass(frozen=True, slots=True)
class Event:
    """Immutable episodic event stored in one session timeline."""

    event_id: int
    session_id: str
    kind: str
    summary: str
    actor: str
    importance: int
    tags: tuple[str, ...]
    occurred_at: float
    expires_at: float


@dataclass(frozen=True, slots=True)
class AppendEventResult:
    """Structured outcome of append_event."""

    session_id: str
    stored: bool
    event_id: int
    occurred_at: float
    expires_at: float
    retained: int
    evicted_ids: tuple[int, ...] = ()
    expired_removed: int = 0
    reason: str = ""
    diagnostics: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class TimelineResult:
    """Structured result of read_timeline."""

    session_id: str
    events: tuple[Event, ...]
    total_live: int
    expired_removed: int
    truncated: bool


@dataclass(frozen=True, slots=True)
class SearchResult:
    """Structured result of search_events."""

    session_id: str
    query: str
    kinds: tuple[str, ...]
    min_importance: int
    matches: tuple[Event, ...]
    searched_live: int
    expired_removed: int
    truncated: bool


@dataclass(frozen=True, slots=True)
class PruneResult:
    """Structured result of prune_events."""

    scope: str
    removed: int
    sessions_scanned: int
    sessions_removed: int
    remaining_live: int


class EpisodicMemoryLog:
    """Per-session append-only event timeline with TTL and FIFO retention."""

    def __init__(
        self,
        clock: Callable[[], float],
        ttl: float | None = None,
        max_events: int = DEFAULT_MAX_EVENTS,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.ttl = (
            DEFAULT_TTL_SECONDS if ttl is None else _validate_ttl(ttl, "ttl")
        )
        self.max_events = _validate_max_events(max_events)
        self._sessions: dict[str, list[Event]] = {}
        self._next_id = 1

    def _now(self) -> float:
        raw = self.clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _purge_at(self, session_id: str, now: float) -> int:
        entries = self._sessions.get(session_id)
        if not entries:
            return 0
        kept = [event for event in entries if event.expires_at > now]
        removed = len(entries) - len(kept)
        if kept:
            self._sessions[session_id] = kept
        else:
            del self._sessions[session_id]
        return removed

    def append_event(
        self,
        session_id: str,
        kind: str,
        summary: str,
        actor: str = "user",
        importance: int = DEFAULT_IMPORTANCE,
        ttl: float | None = None,
        tags: Iterable[str] = (),
    ) -> AppendEventResult:
        """Validate and append one episodic event to a session timeline."""
        session_id = _validate_session_id(session_id)
        normalized_kind = _validate_kind(kind)
        summary = _validate_summary(summary)
        normalized_actor = _validate_actor(actor)
        importance = _validate_importance(importance)
        lifetime = self.ttl if ttl is None else _validate_ttl(ttl, "ttl")
        clean_tags = _validate_tags(tags)
        blocked = _blocked_key(
            (normalized_kind, normalized_actor, summary, *clean_tags)
        )
        if blocked is not None:
            reason = f"blocked_key:{blocked}"
            return AppendEventResult(
                session_id=session_id,
                stored=False,
                event_id=0,
                occurred_at=0.0,
                expires_at=0.0,
                retained=0,
                reason=reason,
                diagnostics=(f"refused:{reason}",),
            )
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        entries = list(self._sessions.get(session_id, []))
        evicted_ids: list[int] = []
        if len(entries) >= self.max_events:
            overflow = len(entries) - self.max_events + 1
            victims = entries[:overflow]
            evicted_ids = [event.event_id for event in victims]
            entries = entries[overflow:]
        event = Event(
            event_id=self._next_id,
            session_id=session_id,
            kind=normalized_kind,
            summary=summary,
            actor=normalized_actor,
            importance=importance,
            tags=clean_tags,
            occurred_at=now,
            expires_at=now + lifetime,
        )
        self._next_id += 1
        entries.append(event)
        self._sessions[session_id] = entries
        diagnostics = [f"appended:event:{event.event_id}"]
        if expired_removed:
            diagnostics.append(f"expired_removed:{expired_removed}")
        if evicted_ids:
            diagnostics.append(
                "evicted:" + ",".join(str(value) for value in evicted_ids)
            )
        return AppendEventResult(
            session_id=session_id,
            stored=True,
            event_id=event.event_id,
            occurred_at=now,
            expires_at=event.expires_at,
            retained=len(entries),
            evicted_ids=tuple(evicted_ids),
            expired_removed=expired_removed,
            reason="",
            diagnostics=tuple(diagnostics),
        )

    def read_timeline(
        self,
        session_id: str,
        limit: int | None = None,
        since: float | None = None,
        until: float | None = None,
    ) -> TimelineResult:
        """Return live events for one session in chronological order."""
        session_id = _validate_session_id(session_id)
        limit = _validate_limit(limit)
        since_value = _validate_time_bound(since, "since")
        until_value = _validate_time_bound(until, "until")
        if (
            since_value is not None
            and until_value is not None
            and since_value > until_value
        ):
            raise ValueError("since must be <= until")
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        live = self._sessions.get(session_id, [])
        selected = [
            event
            for event in live
            if (since_value is None or event.occurred_at >= since_value)
            and (until_value is None or event.occurred_at <= until_value)
        ]
        truncated = limit is not None and len(selected) > limit
        if truncated:
            selected = selected[-limit:]
        return TimelineResult(
            session_id=session_id,
            events=tuple(selected),
            total_live=len(live),
            expired_removed=expired_removed,
            truncated=truncated,
        )

    def search_events(
        self,
        session_id: str,
        query: str = "",
        kinds: Iterable[str] = (),
        min_importance: int = MIN_IMPORTANCE,
        limit: int | None = None,
    ) -> SearchResult:
        """Search live events in one session by text, kind, and importance."""
        session_id = _validate_session_id(session_id)
        if not isinstance(query, str):
            raise TypeError("query must be a string")
        if len(query) > MAX_QUERY_LENGTH:
            raise ValueError(
                f"query must be at most {MAX_QUERY_LENGTH} characters"
            )
        if not isinstance(kinds, (list, tuple)):
            raise TypeError("kinds must be a list or tuple of strings")
        normalized_kinds = tuple(_validate_kind(kind) for kind in kinds)
        min_importance = _validate_importance(min_importance)
        limit = _validate_limit(limit)
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        live = self._sessions.get(session_id, [])
        needle = query.lower()
        kind_filter = set(normalized_kinds)
        matches: list[Event] = []
        for event in live:
            if event.importance < min_importance:
                continue
            if kind_filter and event.kind not in kind_filter:
                continue
            if needle:
                haystack = (
                    event.summary.lower(),
                    event.kind,
                    event.actor,
                    *(tag.lower() for tag in event.tags),
                )
                if not any(needle in field for field in haystack):
                    continue
            matches.append(event)
        truncated = limit is not None and len(matches) > limit
        if truncated:
            matches = matches[-limit:]
        return SearchResult(
            session_id=session_id,
            query=query,
            kinds=normalized_kinds,
            min_importance=min_importance,
            matches=tuple(matches),
            searched_live=len(live),
            expired_removed=expired_removed,
            truncated=truncated,
        )

    def prune_events(self, session_id: str | None = None) -> PruneResult:
        """Remove expired events globally or within one session."""
        if session_id is not None:
            session_id = _validate_session_id(session_id)
        now = self._now()
        if session_id is not None:
            existed = session_id in self._sessions
            removed = self._purge_at(session_id, now)
            remaining = len(self._sessions.get(session_id, []))
            return PruneResult(
                scope=session_id,
                removed=removed,
                sessions_scanned=1 if existed else 0,
                sessions_removed=1 if existed and removed > 0 and remaining == 0 else 0,
                remaining_live=remaining,
            )
        scanned = len(self._sessions)
        removed_total = 0
        removed_sessions = 0
        for key in list(self._sessions):
            entries = self._sessions[key]
            kept = [event for event in entries if event.expires_at > now]
            removed_total += len(entries) - len(kept)
            if kept:
                self._sessions[key] = kept
            else:
                del self._sessions[key]
                removed_sessions += 1
        remaining_total = sum(len(entries) for entries in self._sessions.values())
        return PruneResult(
            scope="all",
            removed=removed_total,
            sessions_scanned=scanned,
            sessions_removed=removed_sessions,
            remaining_live=remaining_total,
        )


def _require_log(log: Any) -> EpisodicMemoryLog:
    if not isinstance(log, EpisodicMemoryLog):
        raise TypeError("log must be an EpisodicMemoryLog")
    return log


def append_event(
    log: EpisodicMemoryLog,
    session_id: str,
    kind: str,
    summary: str,
    actor: str = "user",
    importance: int = DEFAULT_IMPORTANCE,
    ttl: float | None = None,
    tags: Iterable[str] = (),
) -> AppendEventResult:
    """Capability function delegating to log.append_event."""
    return _require_log(log).append_event(
        session_id, kind, summary, actor, importance, ttl, tags
    )


def read_timeline(
    log: EpisodicMemoryLog,
    session_id: str,
    limit: int | None = None,
    since: float | None = None,
    until: float | None = None,
) -> TimelineResult:
    """Capability function delegating to log.read_timeline."""
    return _require_log(log).read_timeline(session_id, limit, since, until)


def search_events(
    log: EpisodicMemoryLog,
    session_id: str,
    query: str = "",
    kinds: Iterable[str] = (),
    min_importance: int = MIN_IMPORTANCE,
    limit: int | None = None,
) -> SearchResult:
    """Capability function delegating to log.search_events."""
    return _require_log(log).search_events(
        session_id, query, kinds, min_importance, limit
    )


def prune_events(
    log: EpisodicMemoryLog,
    session_id: str | None = None,
) -> PruneResult:
    """Capability function delegating to log.prune_events."""
    return _require_log(log).prune_events(session_id)
```

## Tests

### Input

```yaml
session_id: ep-3
kind: ticket.updated
summary: "Priority raised to high after manager review"
actor: assistant
importance: 4
tags: ["triage", "priority"]
clock: starts at 100
ttl: 3600
```

### Expected

```yaml
stored: true
event_id: 1
occurred_at: 100
expires_at: 3700
retained: 1
reason: ""
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


class TestClock:
    def __init__(self, start=0.0):
        self.now = float(start)

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


def test_append_and_read_timeline_ordering():
    clock = TestClock(100.0)
    log = EpisodicMemoryLog(clock, ttl=3600)
    first = log.append_event(
        "ep-3",
        "ticket.updated",
        "Priority raised to high",
        actor="Assistant",
        importance=4,
        tags=["triage", "priority"],
    )
    assert first.stored is True
    assert first.event_id == 1
    assert first.occurred_at == 100.0
    assert first.expires_at == 3700.0
    assert first.retained == 1
    assert first.reason == ""
    assert first.diagnostics == ("appended:event:1",)
    clock.advance(50)
    second = log.append_event("ep-3", "note.added", "Customer called back")
    assert second.occurred_at == 150.0
    timeline = log.read_timeline("ep-3")
    assert [event.event_id for event in timeline.events] == [1, 2]
    assert [event.kind for event in timeline.events] == [
        "ticket.updated",
        "note.added",
    ]
    assert timeline.events[0].actor == "assistant"
    assert timeline.events[0].tags == ("triage", "priority")
    assert timeline.events[1].actor == "user"
    assert timeline.events[1].importance == 3
    assert (timeline.total_live, timeline.truncated) == (2, False)
    expect_error(AttributeError, lambda: setattr(timeline.events[0], "summary", "x"))


def test_timeline_limit_and_time_window_filters():
    clock = TestClock(0.0)
    log = EpisodicMemoryLog(clock, ttl=1000)
    for index in range(5):
        clock.now = float(index * 10)
        log.append_event("s-1", "step", f"event {index}")
    log.append_event("s-2", "step", "other session")
    limited = log.read_timeline("s-1", limit=2)
    assert [event.summary for event in limited.events] == [
        "event 3",
        "event 4",
    ]
    assert limited.total_live == 5
    assert limited.truncated is True
    window = log.read_timeline("s-1", since=10, until=30)
    assert [event.summary for event in window.events] == [
        "event 1",
        "event 2",
        "event 3",
    ]
    assert window.truncated is False
    expect_error(ValueError, lambda: log.read_timeline("s-1", since=20, until=10))
    expect_error(TypeError, lambda: log.read_timeline("s-1", since="0"))
    expect_error(ValueError, lambda: log.read_timeline("s-1", limit=0))
    expect_error(TypeError, lambda: log.read_timeline("s-1", limit=True))


def test_search_filters_query_kinds_importance_and_limit():
    clock = TestClock()
    log = EpisodicMemoryLog(clock, ttl=500, max_events=20)
    log.append_event("s-1", "ticket.updated", "Priority raised", importance=5, tags=["billing"])
    log.append_event("s-1", "note.added", "Customer asked about invoice", importance=2, tags=["billing"])
    log.append_event("s-1", "ticket.escalated", "Priority review requested", importance=4)
    log.append_event("s-2", "ticket.updated", "Other priority event", importance=5)
    by_query = log.search_events("s-1", query="PRIORITY")
    assert [event.event_id for event in by_query.matches] == [1, 3]
    by_kind = log.search_events("s-1", query="priority", kinds=["ticket.updated", "ticket.escalated"])
    assert [event.kind for event in by_kind.matches] == [
        "ticket.updated",
        "ticket.escalated",
    ]
    high = log.search_events("s-1", query="priority", min_importance=5)
    assert [event.event_id for event in high.matches] == [1]
    by_tag = log.search_events("s-1", query="invoice")
    assert [event.event_id for event in by_tag.matches] == [2]
    limited = log.search_events("s-1", query="priority", limit=1)
    assert [event.event_id for event in limited.matches] == [3]
    assert limited.truncated is True
    assert limited.searched_live == 3
    assert log.search_events("s-1", query="other").matches == ()


def test_expiry_boundary_lazy_purge_and_idempotent_prune():
    clock = TestClock(10.0)
    log = EpisodicMemoryLog(clock, ttl=10)
    log.append_event("s-1", "step", "ten seconds", ttl=10)
    log.append_event("s-1", "step", "long lived", ttl=20)
    log.append_event("s-2", "step", "other short", ttl=5)
    clock.advance(5.0)
    first = log.prune_events("s-2")
    assert (first.removed, first.sessions_scanned, first.sessions_removed) == (
        1,
        1,
        1,
    )
    assert first.remaining_live == 0
    assert log.prune_events("s-2").removed == 0
    clock.advance(5.0)
    timeline = log.read_timeline("s-1")
    assert timeline.expired_removed == 1
    assert [event.summary for event in timeline.events] == ["long lived"]
    global_prune = log.prune_events()
    assert global_prune.removed == 0
    clock.advance(10.0)
    final = log.prune_events()
    assert final.removed == 1
    assert final.sessions_removed == 1
    assert final.remaining_live == 0
    assert log.prune_events().removed == 0


def test_capacity_eviction_per_session_and_expiry_before_eviction():
    clock = TestClock()
    log = EpisodicMemoryLog(clock, ttl=100, max_events=2)
    log.append_event("s-1", "step", "first")
    log.append_event("s-1", "step", "second")
    third = log.append_event("s-1", "step", "third")
    assert third.evicted_ids == (1,)
    assert third.retained == 2
    assert third.diagnostics == ("appended:event:3", "evicted:1")
    log.append_event("s-2", "step", "isolated")
    assert [event.summary for event in log.read_timeline("s-1").events] == [
        "second",
        "third",
    ]
    assert [event.summary for event in log.read_timeline("s-2").events] == [
        "isolated"
    ]
    temp_log = EpisodicMemoryLog(TestClock(), ttl=100, max_events=2)
    temp_log.append_event("s-1", "step", "short", ttl=1)
    temp_log.append_event("s-1", "step", "live")
    temp_log.clock.advance(1.0)
    appended = temp_log.append_event("s-1", "step", "fresh")
    assert appended.expired_removed == 1
    assert appended.evicted_ids == ()
    assert appended.retained == 2


def test_sensitive_text_refused_before_clock_read():
    calls = []

    def clock():
        calls.append(1)
        return 0.0

    log = EpisodicMemoryLog(clock)
    blocked = log.append_event("s-1", "note.added", "my api_key is abc123")
    assert blocked.stored is False
    assert blocked.event_id == 0
    assert blocked.reason == "blocked_key:api_key"
    assert blocked.diagnostics == ("refused:blocked_key:api_key",)
    tag_blocked = log.append_event(
        "s-1", "note.added", "ordinary", tags=["password-share"]
    )
    assert tag_blocked.reason == "blocked_key:password"
    kind_blocked = log.append_event("s-1", "secret.note", "ordinary")
    assert kind_blocked.reason == "blocked_key:secret"
    actor_blocked = log.append_event("s-1", "note.added", "ordinary", actor="token-agent")
    assert actor_blocked.reason == "blocked_key:token"
    assert calls == []
    assert log.read_timeline("s-1").events == ()
    assert log.prune_events("s-1").removed == 0


def test_validation_for_append_search_configuration_and_wrappers():
    clock = TestClock()
    log = EpisodicMemoryLog(clock, ttl=30, max_events=4)
    log.append_event("kept", "note.added", "valid")
    for bad_session in ("", "   ", "a\x00b", "x" * 129, None, 42):
        expected = TypeError if not isinstance(bad_session, str) else ValueError
        expect_error(expected, lambda v=bad_session: log.append_event(v, "note.added", "x"))
    for bad_kind in ("", "1bad", "has space", "bad/slash", "x" * 65):
        expect_error(ValueError, lambda v=bad_kind: log.append_event("s", v, "x"))
    expect_error(TypeError, lambda: log.append_event("s", None, "x"))
    expect_error(ValueError, lambda: log.append_event("s", "note.added", "   "))
    expect_error(TypeError, lambda: log.append_event("s", "note.added", None))
    expect_error(ValueError, lambda: log.append_event("s", "note.added", "x" * 2001))
    expect_error(ValueError, lambda: log.append_event("s", "note.added", "x", actor="bad actor"))
    expect_error(TypeError, lambda: log.append_event("s", "note.added", "x", actor=1))
    for bad_importance in (0, 6, -1):
        expect_error(ValueError, lambda v=bad_importance: log.append_event("s", "note.added", "x", importance=v))
    for bad_importance in (True, "3", 1.5, None):
        expect_error(TypeError, lambda v=bad_importance: log.append_event("s", "note.added", "x", importance=v))
    for bad_ttl in (0, -1, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad_ttl: log.append_event("s", "note.added", "x", ttl=v))
    for bad_ttl in (True, "5", []):
        expect_error(TypeError, lambda v=bad_ttl: log.append_event("s", "note.added", "x", ttl=v))
    expect_error(TypeError, lambda: log.append_event("s", "note.added", "x", tags="tag"))
    expect_error(TypeError, lambda: log.append_event("s", "note.added", "x", tags=[1]))
    expect_error(ValueError, lambda: log.append_event("s", "note.added", "x", tags=[""]))
    expect_error(ValueError, lambda: log.append_event("s", "note.added", "x", tags=["t"] * 17))
    expect_error(TypeError, lambda: log.search_events("s", query=None))
    expect_error(ValueError, lambda: log.search_events("s", query="x" * 257))
    expect_error(TypeError, lambda: log.search_events("s", kinds="bad"))
    expect_error(ValueError, lambda: log.search_events("s", kinds=["Bad Kind"]))
    expect_error(ValueError, lambda: log.search_events("s", min_importance=0))
    for bad_cap in (0, -1, 100_001):
        expect_error(ValueError, lambda v=bad_cap: EpisodicMemoryLog(clock, max_events=v))
    for bad_cap in (True, 1.5, "2"):
        expect_error(TypeError, lambda v=bad_cap: EpisodicMemoryLog(clock, max_events=v))
    expect_error(TypeError, lambda: EpisodicMemoryLog("clock"))
    broken = EpisodicMemoryLog(lambda: float("inf"))
    expect_error(ValueError, lambda: broken.prune_events())
    result = append_event(log, "wrapped", "note.added", "via wrapper", importance=2, tags=("a",))
    assert result.stored is True
    assert read_timeline(log, "wrapped").events[0].summary == "via wrapper"
    assert [e.summary for e in search_events(log, "wrapped", query="wrapper").matches] == ["via wrapper"]
    assert prune_events(log, "wrapped").remaining_live == 1
    for call in (
        lambda: append_event(object(), "s", "note.added", "x"),
        lambda: read_timeline(object(), "s"),
        lambda: search_events(object(), "s"),
        lambda: prune_events(object()),
    ):
        expect_error(TypeError, call)
    assert [event.summary for event in log.read_timeline("kept").events] == ["valid"]
```

## Examples

### Support ticket timeline

```python
class ExampleClock:
    def __init__(self, start=0.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


clock = ExampleClock(1000.0)
log = EpisodicMemoryLog(clock, ttl=3600, max_events=10)
log.append_event("ticket-1", "ticket.created", "Customer opened billing ticket")
clock.advance(60)
log.append_event(
    "ticket-1",
    "ticket.updated",
    "Priority raised after review",
    actor="assistant",
    importance=5,
    tags=["triage"],
)
log.append_event("ticket-1", "note.added", "Customer sent invoice screenshot")
timeline = log.read_timeline("ticket-1")
print("events:", [(e.event_id, e.kind, e.importance) for e in timeline.events])
high = log.search_events("ticket-1", query="priority", min_importance=4)
print("high priority:", [e.summary for e in high.matches])
```

### Expiry and pruning lifecycle

```python
clock = ExampleClock()
log = EpisodicMemoryLog(clock, ttl=10)
log.append_event("s-1", "step", "short", ttl=2)
log.append_event("s-1", "step", "long", ttl=10)
clock.advance(3)
timeline = log.read_timeline("s-1")
print("expired removed:", timeline.expired_removed)
print("live:", [e.summary for e in timeline.events])
clock.advance(10)
print("pruned:", log.prune_events())
print("pruned again:", log.prune_events())
```

### Sensitive refusal and bounded retention

```python
clock = ExampleClock()
log = EpisodicMemoryLog(clock, ttl=60, max_events=2)
print("refused:", log.append_event("s-2", "note.added", "token=abc123"))
for index in range(3):
    result = log.append_event("s-2", "step", f"turn {index}")
    print("append:", result.event_id, "evicted:", result.evicted_ids)
print("timeline:", [e.summary for e in log.read_timeline("s-2").events])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-episodic-memory`, version `2.0.0`, four declared capabilities |
| Deterministic injected clock | Conformant | All time-dependent calls read only the supplied callable once |
| Append-only event model | Conformant | Immutable `Event` records, normalized kind/actor, monotonic ids |
| Session scoping | Conformant | Reads and searches require one session; timelines never cross |
| TTL and lazy expiry | Conformant | Exact boundary and removal counts tested across read/prune |
| Bounded retention | Conformant | Per-session FIFO eviction after purge, identifiers reported |
| Filtered search | Conformant | Query, kinds, importance, limit, and truncation tests |
| Sensitive-key blocking | Conformant | Refusal across kind, actor, summary, tags before clock read |
| Idempotent pruning | Conformant | Repeated prune calls at fixed clock return zero removals |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid session, kind, summary, actor, or importance | Raises `TypeError` or `ValueError` before mutation | Normalize identifiers and text, then retry |
| Tags exceed count, length, or type bounds | Raises `TypeError` or `ValueError` before mutation | Pass a short list or tuple of strings |
| Sensitive substring in kind, actor, summary, or tag | Returns `stored=False` with `blocked_key:<key>`; clock not read | Remove sensitive material before appending |
| Per-session cap reached with live events | Oldest live events evicted FIFO and listed in `evicted_ids` | Raise `max_events` or prune old events |
| Time window has `since > until` | Raises `ValueError`; timeline state unchanged | Swap bounds or omit one side |
| Limit is zero, negative, or non-integer | Raises `ValueError` or `TypeError` before mutation | Supply an integer of at least one |
| Timeline or search after TTL elapsed | Expired events removed lazily; result may be empty | Treat as no recorded episodes |
| Prune called on missing or empty session | Returns zero removed and zero scanned sessions | Safe to retry; operation is idempotent |
| Clock not callable or returns non-finite value | Raises `TypeError` or `ValueError` without mutation | Fix the clock source and retry |
| Caller attempts to mutate returned event | Frozen dataclass rejects assignment | Copy fields if caller needs mutable data |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `EpisodicMemoryLog(clock, ttl=None, max_events=256)` | Configured log instance |
| `append_event` | `log.append_event(session_id, kind, summary, actor="user", importance=3, ttl=None, tags=())` | `AppendEventResult` |
| `read_timeline` | `log.read_timeline(session_id, limit=None, since=None, until=None)` | `TimelineResult` |
| `search_events` | `log.search_events(session_id, query="", kinds=(), min_importance=1, limit=None)` | `SearchResult` |
| `prune_events` | `log.prune_events(session_id=None)` | `PruneResult` |
| Module wrappers | `append_event`, `read_timeline`, `search_events`, `prune_events` | Same result types with log validation |

## Related Modules

- [Session Memory](./memory.mam) â€” durable session-scoped conversation memory
- [Working Memory Buffer](./working-memory.mam) â€” short-lived bounded turn buffer
- [Preference Memory Store](./preference-memory.mam) â€” scoped preference key-value store
- [Semantic Fact Memory](./fact-memory.mam) â€” confidence-aware fact assertions
- [Memory System](../system.mam) â€” composition root for this example folder
- [Memory Template](../../../templates/memory/memory.mam) â€” canonical memory pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Memory templates](../../../templates/memory/)
- [Support Triage Agent](../agent/agent.mam)
