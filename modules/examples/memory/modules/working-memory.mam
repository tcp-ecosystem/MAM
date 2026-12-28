---
# MAM Metadata
id: example-working-memory
name: Working Memory Buffer
version: 2.0.0
type: memory

author: MAM Team

description: >
  Deterministic working memory buffer for active reasoning context: each
  session holds a short bounded FIFO of role-tagged items under an injected
  clock, with per-item TTL expiry, sensitive-key refusal, explicit session
  clearing, and structured buffer statistics using only the Python standard
  library and no network or filesystem writes.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - memory
  - working-memory
  - buffer
  - ttl

dependencies: []

capabilities:
  - push_item
  - peek_recent
  - clear_session
  - buffer_stats

permissions:
  filesystem:
    - read
---

# Working Memory Buffer

## Purpose

Working Memory Buffer models the short-lived scratchpad an agent uses while
serving a single task: recent turns, tool observations, and intermediate notes
that matter now but should not persist indefinitely. It is deliberately small,
bounded, and disposable. Every item is scoped to one session, carries an
absolute expiry deadline, and is evicted oldest-first when the session buffer
fills.

The module is deterministic and offline. A zero-argument clock callable is
injected at construction, and no wall-clock, sleep, filesystem, environment, or
network access occurs. Items are immutable frozen dataclasses, sensitive
substrings are refused before the clock is read, and `peek_recent` never
returns a view that lets a caller mutate internal state.

The buffer complements durable session memory. Durable memory favors longer
retention and explicit purge, while this buffer favors a small working set with
a short default TTL of 900 seconds and a default capacity of 32 items per
session. All capability functions are available as methods on
`WorkingMemoryBuffer` and as module-level wrappers that validate the buffer
argument.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| session_id | string | Yes | Non-empty session identifier up to 128 characters, no NUL |
| content | string | Yes | Item text, 1 to 10,000 characters, scanned for blocked keys |
| role | string | No | One of `user`, `assistant`, `system`, `tool`, defaults to `user` |
| tags | array | No | Up to 16 short labels, each 1 to 32 characters, no NUL |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| ttl | number | No | Positive finite seconds up to 86,400, defaults to 900 |
| capacity | number | No | Per-session live cap, integer from 1 through 10,000, defaults to 32 |
| limit | number | No | Integer from 1 through 10,000 for `peek_recent`, defaults to 10 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| stored | boolean | `True` only when a new item was buffered |
| item_id | number | Monotonic identifier across the buffer, `0` on refusal |
| buffered | number | Live item count for the session after acceptance, `None` on refusal |
| evicted_ids | array | Item identifiers evicted FIFO during the push, in order |
| expired_removed | number | Expired items lazily removed during the operation |
| reason | string | Empty on success, otherwise `blocked_key:<key>` |
| diagnostics | array | Structured trace strings for the operation decision |
| items | array | Frozen `WorkingItem` records, oldest to newest among the newest slice |
| live_count | number | Live items in the session at peek time before the limit slice |
| truncated | boolean | `True` when `limit` hid older live items |
| removed | number | Count of records deleted by `clear_session` |
| stats | object | Frozen `BufferStats` snapshot for global or session scope |

## Capabilities

### push_item

Validate session, content, role, tags, and TTL; refuse blocked substrings
before reading the clock; purge expired items in the target session; evict
oldest live items when the session is at capacity; then append a new immutable
item with a fresh monotonic identifier and absolute deadline. Refusals leave
storage and counters untouched except the refusal counter.

### peek_recent

Lazily purge expired items in one session, then return up to `limit` of the
most recent live items ordered oldest-to-newest. Reports `live_count`,
`truncated`, and `expired_removed`. Unknown sessions return an empty item
tuple and never cross session boundaries.

### clear_session

Remove every buffered item for one session, including expired items still
pending cleanup, and report the total removed, how many of those were expired,
and how many sessions remain. Clearing an unknown session returns zeros and is
idempotent.

### buffer_stats

Return a frozen diagnostic snapshot. With `session_id=None` it aggregates all
sessions; with a session identifier it reports only that session's stored and
live item counts. Lifetime counters for pushes, refusals, evictions, lazy
expirations, and clears are included along with configured capacity and TTL.
Statistics are read-only and never purge entries.

## Rules

- `session_id` must be a non-empty, non-whitespace string without NUL bytes
  and at most 128 characters; sessions are matched exactly.
- `role` must be one of `user`, `assistant`, `system`, `tool`.
- `content` must be a string from 1 to 10,000 characters; empty or
  whitespace-only content raises `ValueError` and non-strings raise `TypeError`.
- `tags` must be a list or tuple of at most 16 non-empty strings, each at most
  32 characters with no NUL bytes; tags are stored as an immutable tuple in the
  supplied order.
- Sensitive material is detected case-insensitively by substring in content or
  any tag using the fixed order `password`, `token`, `api_key`, `secret`. A
  refused push returns `stored=False`, `reason=blocked_key:<key>`, does not
  read the clock, and does not change stored items or item identifiers.
- Default TTL is 900 seconds; a per-push `ttl` overrides it. TTL must be finite,
  greater than zero, and at most 86,400 seconds.
- Expiry is absolute: an item is live strictly while `now < expires_at`.
- Capacity is per session and defaults to 32. When a session already holds the
  maximum live items, a push evicts the oldest live items FIFO by `item_id`
  before inserting the new item.
- `push_item` and `peek_recent` remove expired items for the touched session
  and report the count; `buffer_stats` and `clear_session` do not lazily purge,
  so pending expired entries stay observable until touched or cleared.
- `peek_recent` returns the newest `limit` live items in chronological order,
  so the newest item is always the last element.
- Item identifiers are monotonic across all sessions and never reused.
- No network, filesystem writes, environment reads, global mutable state, or
  interpretation of item content beyond sensitive-key screening occurs.

## Workflow

```mermaid
flowchart TD
    A[push_item session content role ttl tags] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C{sensitive substring in content or tags}
    C -->|yes| R[increment refusals return stored false and reason]
    C -->|no| D[read injected clock]
    D --> E[purge expired items in target session]
    E --> F{live count at capacity}
    F -->|yes| G[evict oldest live items FIFO]
    F -->|no| H[allocate next item_id]
    G --> H
    H --> I[append item with expires_at]
    I --> J[return stored true buffered evictions and diagnostics]
    K[peek_recent session limit] --> L[read clock purge expired in session]
    L --> M[take newest limit items oldest first]
    M --> N[return PeekResult]
    O[clear_session session] --> P[remove all session items and report counts]
    Q[buffer_stats optional session] --> S[read clock count session or aggregate without purge]
    S --> T[return BufferStats]
```

## Python

```python
"""Deterministic bounded working memory buffer (stdlib only)."""

import math
from dataclasses import dataclass
from typing import Any, Callable, Iterable

ALLOWED_ROLES = ("user", "assistant", "system", "tool")
BLOCKED_KEYS = ("password", "token", "api_key", "secret")
DEFAULT_TTL_SECONDS = 900.0
MAX_TTL_SECONDS = 86_400.0
DEFAULT_CAPACITY = 32
MIN_CAPACITY = 1
MAX_CAPACITY = 10_000
MAX_CONTENT_LENGTH = 10_000
MAX_SESSION_LENGTH = 128
MAX_TAGS = 16
MAX_TAG_LENGTH = 32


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


def _validate_role(role: Any) -> str:
    if not isinstance(role, str) or role not in ALLOWED_ROLES:
        raise ValueError(f"role must be one of {ALLOWED_ROLES}")
    return role


def _validate_content(content: Any) -> str:
    if not isinstance(content, str):
        raise TypeError("content must be a string")
    if content.strip() == "":
        raise ValueError("content must not be empty or whitespace-only")
    if len(content) > MAX_CONTENT_LENGTH:
        raise ValueError(
            f"content must be at most {MAX_CONTENT_LENGTH} characters"
        )
    return content


def _validate_ttl(ttl: Any, label: str = "ttl") -> float:
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise TypeError(f"{label} must be a number")
    value = float(ttl)
    if not math.isfinite(value):
        raise ValueError(f"{label} must be finite")
    if value <= 0.0 or value > MAX_TTL_SECONDS:
        raise ValueError(f"{label} must be > 0 and <= {MAX_TTL_SECONDS}")
    return value


def _validate_capacity(capacity: Any) -> int:
    if isinstance(capacity, bool) or not isinstance(capacity, int):
        raise TypeError("capacity must be an integer")
    if not MIN_CAPACITY <= capacity <= MAX_CAPACITY:
        raise ValueError(
            f"capacity must be between {MIN_CAPACITY} and {MAX_CAPACITY}"
        )
    return capacity


def _validate_limit(limit: Any) -> int:
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise TypeError("limit must be an integer")
    if not 1 <= limit <= MAX_CAPACITY:
        raise ValueError(f"limit must be between 1 and {MAX_CAPACITY}")
    return limit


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


def _blocked_key(texts: Iterable[str]) -> str | None:
    lowered = [text.lower() for text in texts]
    for key in BLOCKED_KEYS:
        if any(key in text for text in lowered):
            return key
    return None


@dataclass(frozen=True, slots=True)
class WorkingItem:
    """Immutable buffered item scoped to one session."""

    session_id: str
    item_id: int
    role: str
    content: str
    tags: tuple[str, ...]
    created_at: float
    expires_at: float


@dataclass(frozen=True, slots=True)
class PushItemResult:
    """Structured outcome of a push_item call."""

    session_id: str
    stored: bool
    item_id: int
    buffered: int | None
    evicted_ids: tuple[int, ...] = ()
    expired_removed: int = 0
    reason: str = ""
    diagnostics: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class PeekResult:
    """Structured result of peeking the newest live items."""

    session_id: str
    items: tuple[WorkingItem, ...]
    live_count: int
    expired_removed: int
    truncated: bool


@dataclass(frozen=True, slots=True)
class ClearResult:
    """Structured result of clearing one session."""

    session_id: str
    removed: int
    expired_included: int
    remaining_sessions: int


@dataclass(frozen=True, slots=True)
class BufferStats:
    """Immutable diagnostic snapshot for a global or session scope."""

    scope: str
    sessions: int
    items: int
    live_items: int
    expired_items: int
    capacity: int
    default_ttl: float
    next_item_id: int
    pushes_total: int
    refusals_total: int
    evictions_total: int
    expirations_removed: int
    clears_total: int


class WorkingMemoryBuffer:
    """Bounded per-session FIFO buffer with lazy TTL expiry."""

    def __init__(
        self,
        clock: Callable[[], float],
        capacity: int = DEFAULT_CAPACITY,
        ttl: float | None = None,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.capacity = _validate_capacity(capacity)
        self.ttl = (
            DEFAULT_TTL_SECONDS if ttl is None else _validate_ttl(ttl, "ttl")
        )
        self._sessions: dict[str, list[WorkingItem]] = {}
        self._next_id = 1
        self._pushes_total = 0
        self._refusals_total = 0
        self._evictions_total = 0
        self._expirations_removed = 0
        self._clears_total = 0

    def _now(self) -> float:
        raw = self.clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _purge_session(self, session_id: str, now: float) -> int:
        entries = self._sessions.get(session_id)
        if not entries:
            return 0
        kept = [item for item in entries if item.expires_at > now]
        removed = len(entries) - len(kept)
        if kept:
            self._sessions[session_id] = kept
        else:
            del self._sessions[session_id]
        self._expirations_removed += removed
        return removed

    def push_item(
        self,
        session_id: str,
        content: str,
        role: str = "user",
        ttl: float | None = None,
        tags: Iterable[str] = (),
    ) -> PushItemResult:
        """Append a validated item to a session buffer with FIFO eviction."""
        session_id = _validate_session_id(session_id)
        content = _validate_content(content)
        role = _validate_role(role)
        lifetime = self.ttl if ttl is None else _validate_ttl(ttl, "ttl")
        clean_tags = _validate_tags(tags)
        blocked = _blocked_key((content, *clean_tags))
        if blocked is not None:
            self._refusals_total += 1
            reason = f"blocked_key:{blocked}"
            return PushItemResult(
                session_id=session_id,
                stored=False,
                item_id=0,
                buffered=None,
                reason=reason,
                diagnostics=(f"refused:{reason}",),
            )
        now = self._now()
        expired_removed = self._purge_session(session_id, now)
        entries = list(self._sessions.get(session_id, []))
        evicted_ids: list[int] = []
        if len(entries) >= self.capacity:
            overflow = len(entries) - self.capacity + 1
            victims = entries[:overflow]
            evicted_ids = [item.item_id for item in victims]
            entries = entries[overflow:]
            self._evictions_total += len(victims)
        item = WorkingItem(
            session_id=session_id,
            item_id=self._next_id,
            role=role,
            content=content,
            tags=clean_tags,
            created_at=now,
            expires_at=now + lifetime,
        )
        self._next_id += 1
        entries.append(item)
        self._sessions[session_id] = entries
        self._pushes_total += 1
        diagnostics = [f"stored:item:{item.item_id}"]
        if expired_removed:
            diagnostics.append(f"expired_removed:{expired_removed}")
        if evicted_ids:
            diagnostics.append(
                "evicted:" + ",".join(str(value) for value in evicted_ids)
            )
        return PushItemResult(
            session_id=session_id,
            stored=True,
            item_id=item.item_id,
            buffered=len(entries),
            evicted_ids=tuple(evicted_ids),
            expired_removed=expired_removed,
            reason="",
            diagnostics=tuple(diagnostics),
        )

    def peek_recent(
        self,
        session_id: str,
        limit: int = 10,
    ) -> PeekResult:
        """Return the newest live items for a session in chronological order."""
        session_id = _validate_session_id(session_id)
        limit = _validate_limit(limit)
        now = self._now()
        expired_removed = self._purge_session(session_id, now)
        live = self._sessions.get(session_id, [])
        total = len(live)
        truncated = total > limit
        selected = tuple(live[-limit:]) if truncated else tuple(live)
        return PeekResult(
            session_id=session_id,
            items=selected,
            live_count=total,
            expired_removed=expired_removed,
            truncated=truncated,
        )

    def clear_session(self, session_id: str) -> ClearResult:
        """Remove all items for one session including pending expired ones."""
        session_id = _validate_session_id(session_id)
        entries = self._sessions.pop(session_id, None)
        self._clears_total += 1
        if entries is None:
            return ClearResult(
                session_id=session_id,
                removed=0,
                expired_included=0,
                remaining_sessions=len(self._sessions),
            )
        now = self._now()
        expired = sum(1 for item in entries if item.expires_at <= now)
        return ClearResult(
            session_id=session_id,
            removed=len(entries),
            expired_included=expired,
            remaining_sessions=len(self._sessions),
        )

    def buffer_stats(self, session_id: str | None = None) -> BufferStats:
        """Return global or session-scoped counts and lifetime diagnostics."""
        if session_id is not None:
            session_id = _validate_session_id(session_id)
        now = self._now()
        if session_id is not None:
            entries = self._sessions.get(session_id, [])
            scopes = [entries]
            scope_label = session_id
        else:
            scopes = list(self._sessions.values())
            scope_label = "all"
        total_items = sum(len(entries) for entries in scopes)
        live_items = sum(
            1
            for entries in scopes
            for item in entries
            if item.expires_at > now
        )
        return BufferStats(
            scope=scope_label,
            sessions=sum(1 for entries in scopes if entries),
            items=total_items,
            live_items=live_items,
            expired_items=total_items - live_items,
            capacity=self.capacity,
            default_ttl=self.ttl,
            next_item_id=self._next_id,
            pushes_total=self._pushes_total,
            refusals_total=self._refusals_total,
            evictions_total=self._evictions_total,
            expirations_removed=self._expirations_removed,
            clears_total=self._clears_total,
        )


def _require_buffer(buffer: Any) -> WorkingMemoryBuffer:
    if not isinstance(buffer, WorkingMemoryBuffer):
        raise TypeError("buffer must be a WorkingMemoryBuffer")
    return buffer


def push_item(
    buffer: WorkingMemoryBuffer,
    session_id: str,
    content: str,
    role: str = "user",
    ttl: float | None = None,
    tags: Iterable[str] = (),
) -> PushItemResult:
    """Capability function delegating to buffer.push_item."""
    return _require_buffer(buffer).push_item(
        session_id, content, role, ttl, tags
    )


def peek_recent(
    buffer: WorkingMemoryBuffer,
    session_id: str,
    limit: int = 10,
) -> PeekResult:
    """Capability function delegating to buffer.peek_recent."""
    return _require_buffer(buffer).peek_recent(session_id, limit)


def clear_session(
    buffer: WorkingMemoryBuffer,
    session_id: str,
) -> ClearResult:
    """Capability function delegating to buffer.clear_session."""
    return _require_buffer(buffer).clear_session(session_id)


def buffer_stats(
    buffer: WorkingMemoryBuffer,
    session_id: str | None = None,
) -> BufferStats:
    """Capability function delegating to buffer.buffer_stats."""
    return _require_buffer(buffer).buffer_stats(session_id)
```

## Tests

### Input

```yaml
session_id: ws-7
content: "Draft refund reply awaiting manager approval"
role: assistant
tags: ["billing", "draft"]
clock: starts at 50
ttl: 120
```

### Expected

```yaml
stored: true
item_id: 1
buffered: 1
expires_at: 170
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


def test_push_and_peek_round_trip_with_tags():
    clock = TestClock(50.0)
    buffer = WorkingMemoryBuffer(clock, capacity=4, ttl=120)
    result = buffer.push_item(
        "ws-7", "Draft refund reply", role="assistant", tags=["billing", "draft"]
    )
    assert result.stored is True
    assert result.item_id == 1
    assert result.buffered == 1
    assert result.reason == ""
    assert result.diagnostics == ("stored:item:1",)
    peek = buffer.peek_recent("ws-7", limit=5)
    assert peek.live_count == 1
    assert peek.truncated is False
    assert peek.expired_removed == 0
    item = peek.items[0]
    assert item.content == "Draft refund reply"
    assert item.role == "assistant"
    assert item.tags == ("billing", "draft")
    assert item.expires_at == 170.0
    expect_error(AttributeError, lambda: setattr(item, "content", "changed"))


def test_peek_recent_limit_returns_newest_slice_chronologically():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=5, ttl=60)
    for index in range(4):
        buffer.push_item("s-1", f"note {index}")
    buffer.push_item("s-2", "other")
    peek = buffer.peek_recent("s-1", limit=2)
    assert [item.content for item in peek.items] == ["note 2", "note 3"]
    assert peek.live_count == 4
    assert peek.truncated is True
    assert buffer.peek_recent("s-1", limit=10).truncated is False
    assert buffer.peek_recent("missing").items == ()
    assert buffer.peek_recent("missing").live_count == 0


def test_fifo_eviction_is_per_session_and_counts_ids():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=2, ttl=300)
    first = buffer.push_item("s-1", "one")
    second = buffer.push_item("s-1", "two")
    third = buffer.push_item("s-1", "three")
    assert (first.item_id, second.item_id, third.item_id) == (1, 2, 3)
    assert third.evicted_ids == (1,)
    assert third.buffered == 2
    assert third.diagnostics == ("stored:item:3", "evicted:1")
    other = buffer.push_item("s-2", "isolated")
    assert other.evicted_ids == ()
    assert [item.content for item in buffer.peek_recent("s-1").items] == [
        "two",
        "three",
    ]
    assert [item.content for item in buffer.peek_recent("s-2").items] == [
        "isolated"
    ]
    stats = buffer.buffer_stats()
    assert (stats.evictions_total, stats.pushes_total, stats.next_item_id) == (
        1,
        4,
        5,
    )


def test_ttl_expiry_boundary_and_lazy_purge_counts():
    clock = TestClock(10.0)
    buffer = WorkingMemoryBuffer(clock, capacity=3, ttl=10)
    buffer.push_item("s-1", "short", ttl=5)
    buffer.push_item("s-1", "long")
    clock.advance(5.0)
    stats = buffer.buffer_stats("s-1")
    assert (stats.items, stats.live_items, stats.expired_items) == (2, 1, 1)
    peek = buffer.peek_recent("s-1")
    assert peek.expired_removed == 1
    assert [item.content for item in peek.items] == ["long"]
    assert buffer.buffer_stats("s-1").expired_items == 0
    assert buffer.buffer_stats().expirations_removed == 1
    clock.advance(5.0)
    assert buffer.peek_recent("s-1").items == ()
    assert buffer.buffer_stats().sessions == 0


def test_expired_items_purged_before_capacity_eviction():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=2, ttl=100)
    buffer.push_item("s-1", "expires", ttl=1)
    buffer.push_item("s-1", "keeps")
    clock.advance(1.0)
    result = buffer.push_item("s-1", "fresh")
    assert result.expired_removed == 1
    assert result.evicted_ids == ()
    assert result.buffered == 2
    assert [item.content for item in buffer.peek_recent("s-1").items] == [
        "keeps",
        "fresh",
    ]
    stats = buffer.buffer_stats()
    assert (stats.expirations_removed, stats.evictions_total) == (1, 0)


def test_sensitive_content_and_tags_refused_before_clock_read():
    calls = []

    def clock():
        calls.append(1)
        return 0.0

    buffer = WorkingMemoryBuffer(clock)
    refused = buffer.push_item("s-1", "my api_key is abc123")
    assert refused.stored is False
    assert refused.item_id == 0
    assert refused.buffered is None
    assert refused.reason == "blocked_key:api_key"
    assert refused.diagnostics == ("refused:blocked_key:api_key",)
    tag_refused = buffer.push_item(
        "s-1", "normal text", tags=["password-hint"]
    )
    assert tag_refused.reason == "blocked_key:password"
    mixed = buffer.push_item("s-1", "secret and token")
    assert mixed.reason == "blocked_key:token"
    assert calls == []
    stats = buffer.buffer_stats()
    assert (stats.pushes_total, stats.refusals_total, stats.items) == (0, 3, 0)
    assert buffer.peek_recent("s-1").items == ()


def test_clear_session_removes_expired_and_live_items():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, ttl=5)
    buffer.push_item("s-1", "old", ttl=1)
    buffer.push_item("s-1", "new")
    buffer.push_item("s-2", "keep")
    clock.advance(2.0)
    cleared = buffer.clear_session("s-1")
    assert cleared.removed == 2
    assert cleared.expired_included == 1
    assert cleared.remaining_sessions == 1
    assert buffer.peek_recent("s-1").items == ()
    again = buffer.clear_session("s-1")
    assert (again.removed, again.expired_included, again.remaining_sessions) == (
        0,
        0,
        1,
    )
    assert [item.content for item in buffer.peek_recent("s-2").items] == [
        "keep"
    ]
    assert buffer.buffer_stats().clears_total == 2


def test_stats_aggregate_and_scoped_snapshots_are_read_only():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=4, ttl=45)
    buffer.push_item("s-1", "alpha")
    buffer.push_item("s-2", "beta")
    buffer.push_item("s-2", "gamma")
    all_stats = buffer.buffer_stats()
    assert all_stats.scope == "all"
    assert (all_stats.sessions, all_stats.items, all_stats.live_items) == (
        2,
        3,
        3,
    )
    assert (all_stats.capacity, all_stats.default_ttl) == (4, 45.0)
    scoped = buffer.buffer_stats("s-2")
    assert scoped.scope == "s-2"
    assert (scoped.sessions, scoped.items, scoped.live_items) == (1, 2, 2)
    empty = buffer.buffer_stats("missing")
    assert (empty.scope, empty.sessions, empty.items) == ("missing", 0, 0)


def test_validation_for_inputs_configuration_and_wrappers():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=2, ttl=30)
    buffer.push_item("kept", "valid")
    for bad_session in ("", "   ", "a\x00b", "x" * 129, None, 42):
        expected = TypeError if not isinstance(bad_session, str) else ValueError
        expect_error(expected, lambda v=bad_session: buffer.push_item(v, "x"))
    expect_error(ValueError, lambda: buffer.push_item("s", "plain", role="wizard"))
    expect_error(TypeError, lambda: buffer.push_item("s", None))
    expect_error(ValueError, lambda: buffer.push_item("s", "  "))
    expect_error(ValueError, lambda: buffer.push_item("s", "x" * 10_001))
    for bad_ttl in (0, -1, float("inf"), float("nan"), 86_401.0):
        expect_error(ValueError, lambda v=bad_ttl: buffer.push_item("s", "x", ttl=v))
    for bad_ttl in (True, "5", []):
        expect_error(TypeError, lambda v=bad_ttl: buffer.push_item("s", "x", ttl=v))
    expect_error(TypeError, lambda: buffer.push_item("s", "x", tags="tag"))
    expect_error(TypeError, lambda: buffer.push_item("s", "x", tags=[1]))
    expect_error(ValueError, lambda: buffer.push_item("s", "x", tags=[""]))
    expect_error(ValueError, lambda: buffer.push_item("s", "x", tags=["a" * 33]))
    expect_error(ValueError, lambda: buffer.push_item("s", "x", tags=["t"] * 17))
    expect_error(TypeError, lambda: buffer.peek_recent("s", limit=True))
    expect_error(ValueError, lambda: buffer.peek_recent("s", limit=0))
    for bad_cap in (0, -1, 10_001):
        expect_error(ValueError, lambda v=bad_cap: WorkingMemoryBuffer(clock, capacity=v))
    for bad_cap in (True, 1.5, "2"):
        expect_error(TypeError, lambda v=bad_cap: WorkingMemoryBuffer(clock, capacity=v))
    expect_error(TypeError, lambda: WorkingMemoryBuffer("clock"))
    broken = WorkingMemoryBuffer(lambda: float("nan"))
    expect_error(ValueError, lambda: broken.buffer_stats())
    assert [item.content for item in buffer.peek_recent("kept").items] == ["valid"]


def test_module_level_wrappers():
    clock = TestClock()
    buffer = WorkingMemoryBuffer(clock, capacity=2, ttl=20)
    result = push_item(buffer, "s-1", "hello", tags=("tag",))
    assert result.stored is True
    assert peek_recent(buffer, "s-1", 1).items[0].content == "hello"
    assert buffer_stats(buffer, "s-1").items == 1
    assert clear_session(buffer, "s-1").removed == 1
    for call in (
        lambda: push_item(object(), "s-1", "x"),
        lambda: peek_recent(object(), "s-1"),
        lambda: clear_session(object(), "s-1"),
        lambda: buffer_stats(object()),
    ):
        expect_error(TypeError, call)
```

## Examples

### Working context for an active ticket

```python
class ExampleClock:
    def __init__(self, start=0.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


clock = ExampleClock(100.0)
buffer = WorkingMemoryBuffer(clock, capacity=3, ttl=120)
buffer.push_item("ticket-9", "Customer reports duplicate charge", tags=["billing"])
buffer.push_item("ticket-9", "Checked ledger, two authorizations", role="tool")
buffer.push_item("ticket-9", "Draft refund response", role="assistant")
peek = buffer.peek_recent("ticket-9", limit=2)
print("recent:", [item.content for item in peek.items])
print("buffered:", buffer.buffer_stats("ticket-9").items)
```

### Capacity pressure and expiry cleanup

```python
clock = ExampleClock()
buffer = WorkingMemoryBuffer(clock, capacity=2, ttl=10)
buffer.push_item("s-1", "ephemeral", ttl=2)
buffer.push_item("s-1", "stable")
clock.advance(3)
result = buffer.push_item("s-1", "new note")
print("expired removed:", result.expired_removed)
print("evicted ids:", result.evicted_ids)
print("live:", [item.content for item in buffer.peek_recent("s-1").items])
```

### Sensitive refusal and session cleanup

```python
clock = ExampleClock()
buffer = WorkingMemoryBuffer(clock, ttl=60)
blocked = buffer.push_item("s-2", "token=abc123")
print("blocked:", blocked.reason, blocked.stored)
buffer.push_item("s-2", "ordinary note")
print("cleared:", buffer.clear_session("s-2"))
print("remaining:", buffer.buffer_stats().sessions)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-working-memory`, version `2.0.0`, four declared capabilities |
| Deterministic injected clock | Conformant | Every time-dependent call reads the supplied callable once |
| Session scoping | Conformant | Push, peek, clear, eviction, and scoped stats isolate sessions |
| Bounded capacity | Conformant | FIFO eviction per session with identifiers and counters tested |
| TTL and lazy expiry | Conformant | Exact boundary, purge-before-eviction, and removed counts tested |
| Sensitive-key blocking | Conformant | Content and tag refusal precedes clock read and mutation |
| Immutable structured results | Conformant | Frozen dataclasses for items, results, and stats |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid session, role, content, tags, or TTL | Raises `TypeError` or `ValueError` before mutation | Normalize inputs and retry |
| Sensitive substring in content or tag | Returns `stored=False` and `blocked_key:<key>`; clock not read | Remove sensitive material before pushing |
| Buffer at capacity with live items | Oldest live items evicted FIFO and listed in `evicted_ids` | Increase capacity or clear stale sessions |
| Buffer at capacity with expired items | Expired items purged first and counted in `expired_removed` | No eviction if live count drops below capacity |
| `peek_recent` after TTL elapsed | Expired items removed, result may be empty | Treat as no active context |
| Limit smaller than live count | Newest `limit` items returned oldest-to-newest with `truncated=True` | Increase limit or page through older items elsewhere |
| Clear targets unknown session | Returns zero counts; `remaining_sessions` unchanged | Safe to retry; operation is idempotent |
| Clock not callable or non-finite | Raises `TypeError` or `ValueError` without mutating state | Fix clock source and retry |
| Caller attempts to mutate returned item | Frozen dataclass rejects attribute assignment | Copy fields into caller-owned structures if needed |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `WorkingMemoryBuffer(clock, capacity=32, ttl=None)` | Configured buffer instance |
| `push_item` | `buffer.push_item(session_id, content, role="user", ttl=None, tags=())` | `PushItemResult` |
| `peek_recent` | `buffer.peek_recent(session_id, limit=10)` | `PeekResult` |
| `clear_session` | `buffer.clear_session(session_id)` | `ClearResult` |
| `buffer_stats` | `buffer.buffer_stats(session_id=None)` | `BufferStats` |
| Module wrappers | `push_item`, `peek_recent`, `clear_session`, `buffer_stats` | Same result types with buffer validation |

## Related Modules

- [Session Memory](./memory.mam) â€” durable session-scoped conversation memory
- [Episodic Memory Log](./episodic-memory.mam) â€” append-only event timeline
- [Preference Memory Store](./preference-memory.mam) â€” scoped preference key-value store
- [Semantic Fact Memory](./fact-memory.mam) â€” confidence-aware fact assertions
- [Memory System](../system.mam) â€” composition root for this example folder
- [Memory Template](../../../templates/memory/memory.mam) â€” canonical memory pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Memory templates](../../../templates/memory/)
- [Support Triage Agent](../agent/agent.mam)
