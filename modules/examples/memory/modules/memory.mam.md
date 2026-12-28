---
# MAM Metadata
id: example-memory
name: Session Memory
version: 2.0.0
type: memory

author: MAM Team

description: >
  Production session memory for support conversations: entries are scoped to
  one session, expire under an injected clock, and are bounded per session.
  Sensitive keys are refused before mutation; write, recall, forget,
  purge_expired, and stats return deterministic diagnostics with no network or
  filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - memory
  - conversation
  - ttl

dependencies: []

capabilities:
  - write
  - recall
  - forget
  - purge_expired

permissions:
  filesystem:
    - read
---

# Session Memory

## Purpose

Session Memory is the durable conversation store for a support assistant. It
keeps the turns of one conversation so a later invocation can remember what was
already said, while enforcing strict scope, retention, and safety boundaries:
each entry belongs to exactly one session, each entry carries an absolute
expiry deadline, each session holds a bounded number of live entries, and a
small set of sensitive keys is refused before any state changes.

The clock is injected as a zero-argument callable so tests advance time
deterministically instead of sleeping. The module never reads wall-clock time,
never touches the filesystem, never opens a socket, and never interprets stored
content as instructions. Expired entries are hidden from `recall` immediately
and are physically removed by `purge_expired`, keeping that maintenance call
idempotent and observable.

The original public API is preserved: `SessionMemory(clock, ttl, max_entries)`,
`write`, `recall`, `forget`, `purge_expired`, the `FakeClock` helper, and the
module-level `recall` entry function keep their shapes and result keys. New
additive diagnostics are available through `stats()` and the `diagnostics` list
attached to write results.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| session_id | string | Yes | Non-empty session identifier up to 128 characters, no NUL |
| role | string | Yes | One of `user`, `assistant`, `system`, `tool` |
| content | string | Yes | Turn text, 1 to 20,000 characters, scanned for blocked keys |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| ttl | number | No | Positive finite seconds up to one year, defaults to 1800 |
| max_entries | number | No | Per-session live cap, integer from 1 through 100,000, defaults to 64 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| session_id | string | The session a write targeted |
| entry_id | number | Monotonic identifier of the stored entry, `0` when refused |
| expires_at | number | Absolute clock value where the entry stops being live, `0.0` when refused |
| stored | boolean | `True` only when the entry was appended |
| reason | string | Empty on success, otherwise `blocked_key:<key>` |
| diagnostics | array | Human-readable structured trace for the write decision |
| entries | array | Live entries for a session, oldest first, each a copied dictionary |
| removed | number | Count of entries deleted by `forget` or `purge_expired` |

## Capabilities

### write

Validate the session, role, content, and TTL; refuse sensitive content before
reading the clock; then append an entry with an absolute expiry. When the target
session already holds `max_entries` live entries, the oldest live entry in that
same session is evicted first. Returns the preserved dictionary record with
`session_id`, `entry_id`, `expires_at`, `stored`, `reason`, and `diagnostics`.

### recall

Return a fresh copy of every live entry for one session in insertion order.
Expired entries are filtered out without mutating storage, so a later
`purge_expired` still reports and removes them. Recalling an unknown or empty
session returns an empty list and never crosses session boundaries.

### forget

Remove every stored entry for one session, including entries that are already
expired but not yet purged, and return how many records were removed. Other
sessions are untouched and forgetting an unknown session returns `0`.

### purge_expired

Sweep all sessions, remove every entry whose deadline is at or before the
current clock value, drop sessions that become empty, and return the total
number of removed entries. Calling it twice at the same clock value returns
`0` the second time.

## Rules

- `session_id` must be a non-empty, non-whitespace string with no NUL bytes and
  at most 128 characters; identifiers are matched exactly and never normalized.
- `role` must be one of `user`, `assistant`, `system`, `tool`; any other value
  raises `ValueError` before mutation.
- `content` must be a string between 1 and 20,000 characters; non-strings raise
  `TypeError` and invalid lengths raise `ValueError`.
- Content containing `password`, `token`, `api_key`, or `secret` in any case is
  refused with `stored=False` and `reason=blocked_key:<first-match>` in the
  fixed order `password`, `token`, `api_key`, `secret`; refusal never reads the
  clock and never mutates stored entries or the entry counter.
- Default TTL is 1800 seconds; per-write `ttl` overrides it. TTL must be a
  finite number greater than zero and at most 31,536,000 seconds.
- Expiry is absolute: an entry is live strictly while `now < expires_at`, so a
  deadline equal to the clock value is expired.
- The live-entry cap applies per session, not globally; overflow evicts the
  oldest live entry for that session by ascending `entry_id`.
- Entry identifiers increase monotonically across all sessions and are never
  reused, even after `forget` or `purge_expired`.
- `recall` is non-mutating; expired entries remain pending until `purge_expired`
  or `forget` removes them.
- Every operation that reads the clock validates that the callable returns a
  finite number and raises `TypeError` or `ValueError` otherwise.
- The module performs no network access, filesystem writes, environment reads,
  or global state mutation; results are fresh copies so callers cannot mutate
  internal records.

## Workflow

```mermaid
flowchart TD
    A[write session role content ttl] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C{sensitive substring}
    C -->|yes| R[return stored false reason blocked_key and diagnostics]
    C -->|no| D[read injected clock]
    D --> E[count live entries in target session]
    E --> F{live count at max_entries}
    F -->|yes| G[evict oldest live entry in session]
    F -->|no| H[allocate next entry_id]
    G --> H
    H --> I[store entry with expires_at]
    I --> J[return stored true and diagnostics]
    K[recall session] --> L[read clock and filter live entries]
    L --> M[return copied entries oldest first]
    N[forget session] --> O[remove matching entries and return count]
    P[purge_expired] --> Q[read clock remove expired drop empty sessions]
    Q --> S[return removed count]
```

## Python

```python
"""Deterministic session-scoped conversation memory (stdlib only)."""

import math
from dataclasses import dataclass
from typing import Any, Callable

ALLOWED_ROLES = ("user", "assistant", "system", "tool")
BLOCKED_KEYS = ("password", "token", "api_key", "secret")
DEFAULT_TTL_SECONDS = 1800
MAX_ENTRIES_PER_SESSION = 64
MAX_TTL_SECONDS = 31_536_000.0
MAX_CONTENT_LENGTH = 20_000
MAX_SESSION_ID_LENGTH = 128
MIN_ENTRIES_PER_SESSION = 1
MAX_ENTRIES_LIMIT = 100_000


def _validate_session_id(session_id: Any) -> str:
    if not isinstance(session_id, str):
        raise TypeError("session_id must be a string")
    if session_id.strip() == "":
        raise ValueError("session_id must be a non-empty string")
    if "\x00" in session_id:
        raise ValueError("session_id must not contain NUL characters")
    if len(session_id) > MAX_SESSION_ID_LENGTH:
        raise ValueError(
            f"session_id must be at most {MAX_SESSION_ID_LENGTH} characters"
        )
    return session_id


def _validate_role(role: Any) -> str:
    if not isinstance(role, str) or role not in ALLOWED_ROLES:
        raise ValueError(f"role must be one of {ALLOWED_ROLES}")
    return role


def _validate_content(content: Any) -> str:
    if not isinstance(content, str):
        raise TypeError("content must be a string")
    if content == "" or content.strip() == "":
        raise ValueError("content must not be empty")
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


def _validate_max_entries(max_entries: Any) -> int:
    if isinstance(max_entries, bool) or not isinstance(max_entries, int):
        raise TypeError("max_entries must be an integer")
    if not MIN_ENTRIES_PER_SESSION <= max_entries <= MAX_ENTRIES_LIMIT:
        raise ValueError(
            "max_entries must be between "
            f"{MIN_ENTRIES_PER_SESSION} and {MAX_ENTRIES_LIMIT}"
        )
    return max_entries


def _blocked_key(text: str) -> str | None:
    lowered = text.lower()
    for key in BLOCKED_KEYS:
        if key in lowered:
            return key
    return None


@dataclass(frozen=True, slots=True)
class _StoredEntry:
    """Immutable internal record for a stored session turn."""

    session_id: str
    entry_id: int
    role: str
    content: str
    created_at: float
    expires_at: float

    def as_dict(self) -> dict[str, Any]:
        """Return a fresh public dictionary preserving the original shape."""
        return {
            "session_id": self.session_id,
            "entry_id": self.entry_id,
            "role": self.role,
            "content": self.content,
            "expires_at": self.expires_at,
        }


@dataclass(frozen=True, slots=True)
class MemoryStats:
    """Immutable diagnostic counters for a memory instance."""

    sessions: int
    live_entries: int
    expired_entries: int
    next_entry_id: int
    writes_accepted: int
    writes_refused: int
    evictions: int
    purges_expired: int
    forgets: int
    max_entries: int
    default_ttl: float


class SessionMemory:
    """Session-scoped conversation memory with per-entry expiry.

    The instance is deterministic for a given clock and input sequence. It
    stores immutable entries in per-session lists and never copies mutable
    caller data into internal state because entries contain only strings and
    numbers.
    """

    def __init__(
        self,
        clock: Callable[[], float],
        ttl: float | None = None,
        max_entries: int = MAX_ENTRIES_PER_SESSION,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.ttl = (
            float(DEFAULT_TTL_SECONDS)
            if ttl is None
            else _validate_ttl(ttl, "ttl")
        )
        self.max_entries = _validate_max_entries(max_entries)
        self._sessions: dict[str, list[_StoredEntry]] = {}
        self._next_id = 1
        self._writes_accepted = 0
        self._writes_refused = 0
        self._evictions = 0
        self._purges_expired = 0
        self._forgets = 0

    def _now(self) -> float:
        raw = self.clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _live_in(self, session_id: str, now: float) -> list[_StoredEntry]:
        entries = self._sessions.get(session_id, [])
        return [entry for entry in entries if entry.expires_at > now]

    def write(
        self,
        session_id: str,
        role: str,
        content: str,
        ttl: float | None = None,
    ) -> dict[str, Any]:
        """Append a validated turn to a session, refusing sensitive content."""
        session_id = _validate_session_id(session_id)
        role = _validate_role(role)
        content = _validate_content(content)
        lifetime = self.ttl if ttl is None else _validate_ttl(ttl, "ttl")
        blocked = _blocked_key(content)
        if blocked is not None:
            self._writes_refused += 1
            reason = f"blocked_key:{blocked}"
            return {
                "session_id": session_id,
                "entry_id": 0,
                "expires_at": 0.0,
                "stored": False,
                "reason": reason,
                "diagnostics": [f"refused:{reason}"],
            }
        now = self._now()
        expiry = now + lifetime
        entries = self._sessions.setdefault(session_id, [])
        live = [entry for entry in entries if entry.expires_at > now]
        evicted: list[int] = []
        if len(live) >= self.max_entries:
            overflow = len(live) - self.max_entries + 1
            victims = live[:overflow]
            for victim in victims:
                entries.remove(victim)
                evicted.append(victim.entry_id)
            self._evictions += len(victims)
        entry = _StoredEntry(
            session_id=session_id,
            entry_id=self._next_id,
            role=role,
            content=content,
            created_at=now,
            expires_at=expiry,
        )
        self._next_id += 1
        entries.append(entry)
        self._writes_accepted += 1
        diagnostics = [f"stored:entry:{entry.entry_id}"]
        if evicted:
            diagnostics.append(
                "evicted:" + ",".join(str(value) for value in evicted)
            )
        return {
            "session_id": session_id,
            "entry_id": entry.entry_id,
            "expires_at": expiry,
            "stored": True,
            "reason": "",
            "diagnostics": diagnostics,
        }

    def recall(self, session_id: str) -> list[dict[str, Any]]:
        """Return copied live entries for one session in chronological order."""
        session_id = _validate_session_id(session_id)
        now = self._now()
        return [
            entry.as_dict()
            for entry in self._sessions.get(session_id, [])
            if entry.expires_at > now
        ]

    def forget(self, session_id: str) -> int:
        """Remove every stored entry for one session and return the count."""
        session_id = _validate_session_id(session_id)
        entries = self._sessions.pop(session_id, None)
        if entries is None:
            self._forgets += 1
            return 0
        removed = len(entries)
        self._forgets += 1
        return removed

    def purge_expired(self) -> int:
        """Remove every expired entry across sessions and return the count."""
        now = self._now()
        removed = 0
        for session_id in list(self._sessions):
            entries = self._sessions[session_id]
            kept = [entry for entry in entries if entry.expires_at > now]
            removed += len(entries) - len(kept)
            if kept:
                self._sessions[session_id] = kept
            else:
                del self._sessions[session_id]
        self._purges_expired += removed
        return removed

    def stats(self) -> MemoryStats:
        """Return an immutable snapshot of live counts and lifetime counters."""
        now = self._now()
        live_total = 0
        total = 0
        for entries in self._sessions.values():
            total += len(entries)
            live_total += sum(1 for entry in entries if entry.expires_at > now)
        return MemoryStats(
            sessions=len(self._sessions),
            live_entries=live_total,
            expired_entries=total - live_total,
            next_entry_id=self._next_id,
            writes_accepted=self._writes_accepted,
            writes_refused=self._writes_refused,
            evictions=self._evictions,
            purges_expired=self._purges_expired,
            forgets=self._forgets,
            max_entries=self.max_entries,
            default_ttl=self.ttl,
        )


class FakeClock:
    """Deterministic clock for tests and examples."""

    def __init__(self, start: float = 0.0) -> None:
        if isinstance(start, bool) or not isinstance(start, (int, float)):
            raise TypeError("start must be a number")
        start_value = float(start)
        if not math.isfinite(start_value):
            raise ValueError("start must be finite")
        self.now = start_value

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
            raise TypeError("seconds must be a number")
        delta = float(seconds)
        if not math.isfinite(delta):
            raise ValueError("seconds must be finite")
        self.now += delta


def _require_memory(memory: Any) -> SessionMemory:
    if not isinstance(memory, SessionMemory):
        raise TypeError("memory must be a SessionMemory")
    return memory


def write(
    memory: SessionMemory,
    session_id: str,
    role: str,
    content: str,
    ttl: float | None = None,
) -> dict[str, Any]:
    """Capability function delegating to memory.write."""
    return _require_memory(memory).write(session_id, role, content, ttl)


def recall(memory: SessionMemory, session_id: str) -> list[dict[str, Any]]:
    """Capability function delegating to memory.recall."""
    return _require_memory(memory).recall(session_id)


def forget(memory: SessionMemory, session_id: str) -> int:
    """Capability function delegating to memory.forget."""
    return _require_memory(memory).forget(session_id)


def purge_expired(memory: SessionMemory) -> int:
    """Capability function delegating to memory.purge_expired."""
    return _require_memory(memory).purge_expired()
```

## Tests

### Input

```yaml
session_id: s-42
role: user
content: "My billing address changed to 12 Mill Lane"
clock: starts at 0
ttl: default
```

### Expected

```yaml
stored: true
entry_id: 1
expires_at: 1800
reason: ""
entries_returned: 1
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_write_and_recall_round_trip():
    clock = FakeClock()
    memory = SessionMemory(clock)
    result = memory.write("s-42", "user", "My billing address changed")
    assert result["stored"] is True
    assert result["entry_id"] == 1
    assert result["expires_at"] == 1800
    assert result["reason"] == ""
    assert result["diagnostics"] == ["stored:entry:1"]
    entries = memory.recall("s-42")
    assert len(entries) == 1
    assert entries[0] == {
        "session_id": "s-42",
        "entry_id": 1,
        "role": "user",
        "content": "My billing address changed",
        "expires_at": 1800.0,
    }
    entries[0]["content"] = "mutated by caller"
    assert memory.recall("s-42")[0]["content"] == "My billing address changed"


def test_entries_expire_after_ttl_and_recall_stays_non_mutating():
    clock = FakeClock()
    memory = SessionMemory(clock, ttl=10)
    memory.write("s-1", "user", "hello")
    memory.write("s-1", "assistant", "hi")
    clock.advance(10)
    assert memory.recall("s-1") == []
    assert memory.stats().expired_entries == 2
    assert memory.purge_expired() == 2
    assert memory.purge_expired() == 0
    assert memory.stats().sessions == 0


def test_exact_expiry_boundary_is_exclusive():
    clock = FakeClock(start=100.0)
    memory = SessionMemory(clock, ttl=5)
    memory.write("s-1", "user", "alive")
    clock.advance(4.999)
    assert len(memory.recall("s-1")) == 1
    clock.advance(0.001)
    assert memory.recall("s-1") == []


def test_recall_is_scoped_to_a_session_and_orders_entries():
    clock = FakeClock()
    memory = SessionMemory(clock)
    memory.write("s-1", "user", "mine")
    memory.write("s-2", "user", "theirs")
    memory.write("s-1", "assistant", "reply")
    assert [e["content"] for e in memory.recall("s-1")] == ["mine", "reply"]
    assert memory.recall("s-2")[0]["content"] == "theirs"
    assert memory.recall("s-3") == []


def test_blocked_keys_are_refused_in_fixed_order_without_clock_read():
    calls = []

    def clock():
        calls.append(1)
        return 0.0

    memory = SessionMemory(clock)
    result = memory.write("s-1", "user", "my api_key is abc123")
    assert result["stored"] is False
    assert result["entry_id"] == 0
    assert result["expires_at"] == 0.0
    assert result["reason"] == "blocked_key:api_key"
    assert result["diagnostics"] == ["refused:blocked_key:api_key"]
    assert calls == []
    assert memory.recall("s-1") == []
    mixed = memory.write("s-1", "user", "PASSWORD and token and secret")
    assert mixed["reason"] == "blocked_key:password"
    sensitive = memory.write("s-1", "user", "my secret value")
    assert sensitive["reason"] == "blocked_key:secret"
    stats = memory.stats()
    assert (stats.writes_refused, stats.writes_accepted) == (3, 0)


def test_forget_removes_a_whole_session_including_pending_expired():
    clock = FakeClock()
    memory = SessionMemory(clock, ttl=5)
    memory.write("s-1", "user", "one")
    memory.write("s-1", "assistant", "two")
    memory.write("s-2", "user", "keep me")
    clock.advance(6)
    assert memory.forget("s-1") == 2
    assert memory.recall("s-1") == []
    assert memory.forget("s-1") == 0
    live = memory.recall("s-2")
    assert len(live) == 0
    clock2 = FakeClock()
    fresh = SessionMemory(clock2)
    fresh.write("s-2", "user", "still here")
    assert len(fresh.recall("s-2")) == 1
    assert fresh.forget("missing") == 0


def test_session_size_is_capped_per_session_with_fifo_eviction():
    memory = SessionMemory(FakeClock(), max_entries=2)
    for index in range(4):
        memory.write("s-1", "user", f"message {index}")
    entries = memory.recall("s-1")
    assert [entry["content"] for entry in entries] == ["message 2", "message 3"]
    assert [entry["entry_id"] for entry in entries] == [3, 4]
    memory.write("s-2", "user", "other session")
    memory.write("s-2", "user", "other two")
    memory.write("s-2", "user", "other three")
    assert len(memory.recall("s-1")) == 2
    assert len(memory.recall("s-2")) == 2
    stats = memory.stats()
    assert (stats.evictions, stats.live_entries, stats.next_entry_id) == (3, 4, 8)


def test_invalid_role_session_content_and_ttl_are_rejected():
    memory = SessionMemory(FakeClock())
    memory.write("kept", "user", "valid")
    expect_error(ValueError, lambda: memory.write("s-1", "wizard", "hello"))
    expect_error(ValueError, lambda: memory.write("", "user", "hello"))
    expect_error(ValueError, lambda: memory.write("   ", "user", "hello"))
    expect_error(ValueError, lambda: memory.write("a\x00b", "user", "hello"))
    expect_error(ValueError, lambda: memory.write("x" * 129, "user", "hello"))
    expect_error(TypeError, lambda: memory.write(42, "user", "hello"))
    expect_error(TypeError, lambda: memory.write("s-1", "user", None))
    expect_error(ValueError, lambda: memory.write("s-1", "user", ""))
    expect_error(ValueError, lambda: memory.write("s-1", "user", "x" * 20_001))
    for bad_ttl in (0, -1, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad_ttl: memory.write("s-1", "user", "ok", ttl=v))
    for bad_ttl in (True, "10", []):
        expect_error(TypeError, lambda v=bad_ttl: memory.write("s-1", "user", "ok", ttl=v))
    assert [e["content"] for e in memory.recall("kept")] == ["valid"]
    assert memory.recall("s-1") == []


def test_custom_clock_and_configuration_validation():
    expect_error(TypeError, lambda: SessionMemory("noon"))
    for bad_ttl in (0, -5, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad_ttl: SessionMemory(FakeClock(), ttl=v))
    for bad_ttl in (True, "5", []):
        expect_error(TypeError, lambda v=bad_ttl: SessionMemory(FakeClock(), ttl=v))
    for bad_cap in (0, -1, 100_001):
        expect_error(ValueError, lambda v=bad_cap: SessionMemory(FakeClock(), max_entries=v))
    for bad_cap in (True, 1.5, "2", None):
        expect_error(TypeError, lambda v=bad_cap: SessionMemory(FakeClock(), max_entries=v))
    for bad_clock in (lambda: "now", lambda: None, lambda: True):
        broken = SessionMemory(bad_clock)
        expect_error(TypeError, lambda m=broken: m.recall("s"))
    for bad_clock in (lambda: float("inf"), lambda: float("nan")):
        broken = SessionMemory(bad_clock)
        expect_error(ValueError, lambda m=broken: m.purge_expired())


def test_module_functions_and_stats():
    clock = FakeClock()
    memory = SessionMemory(clock, ttl=30)
    result = write(memory, "s-1", "tool", "lookup done", ttl=10)
    assert result["stored"] is True and result["expires_at"] == 10.0
    assert len(recall(memory, "s-1")) == 1
    stats = memory.stats()
    assert (stats.sessions, stats.live_entries, stats.expired_entries) == (1, 1, 0)
    assert (stats.max_entries, stats.default_ttl) == (64, 30.0)
    clock.advance(10)
    assert purge_expired(memory) == 1
    assert forget(memory, "s-1") == 0
    for call in (
        lambda: write(object(), "s", "user", "x"),
        lambda: recall(object(), "s"),
        lambda: forget(object(), "s"),
        lambda: purge_expired(object()),
    ):
        expect_error(TypeError, call)
    assert memory.stats().purges_expired == 1


def test_fake_clock_validation_and_advance():
    clock = FakeClock(5)
    clock.advance(2)
    assert clock() == 7.0
    expect_error(TypeError, lambda: FakeClock(True))
    expect_error(ValueError, lambda: FakeClock(float("nan")))
    expect_error(TypeError, lambda: clock.advance("1"))
    expect_error(ValueError, lambda: clock.advance(float("inf")))
```

## Examples

### Basic support conversation lifecycle

```python
class ExampleClock:
    def __init__(self, start=0.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


clock = ExampleClock(1000.0)
memory = SessionMemory(clock, ttl=300)
print(memory.write("chat-1", "user", "Where is my invoice?"))
print(memory.write("chat-1", "assistant", "It is in Settings, Billing."))
print("recall:", memory.recall("chat-1"))
clock.advance(301)
print("after ttl:", memory.recall("chat-1"))
print("purged:", memory.purge_expired())
```

### Sensitive content refusal keeps state unchanged

```python
clock = ExampleClock()
memory = SessionMemory(clock, ttl=60)
memory.write("chat-2", "user", "Please remember my plan is Pro")
refused = memory.write("chat-2", "user", "my api_key is leaked")
print("refused:", refused)
print("stored entries:", memory.recall("chat-2"))
print("stats:", memory.stats())
```

### Per-session capacity eviction and isolation

```python
clock = ExampleClock()
memory = SessionMemory(clock, ttl=600, max_entries=2)
for index in range(3):
    memory.write("chat-a", "user", f"turn {index}")
memory.write("chat-b", "user", "separate session")
print("chat-a:", [entry["content"] for entry in memory.recall("chat-a")])
print("chat-b:", [entry["content"] for entry in memory.recall("chat-b")])
print("evictions:", memory.stats().evictions)
print("forgot:", memory.forget("chat-a"), "remaining sessions:", memory.stats().sessions)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-memory`, `Session Memory`, version `2.0.0`, four original capabilities |
| Preserved API compatibility | Conformant | `SessionMemory`, `FakeClock`, `recall`, result keys and reasons unchanged |
| Deterministic injected clock | Conformant | Every time-dependent operation reads only the supplied callable |
| Session scoping | Conformant | Recall, forget, and capacity eviction are isolated per session |
| TTL and expiry boundary | Conformant | Default 1800 seconds, finite bounds, exclusive deadline tests |
| Bounded retention | Conformant | Per-session cap evicts oldest live entry and counts evictions |
| Sensitive-key blocking | Conformant | Refusal precedes clock read and mutation for all blocked keys |
| Structured diagnostics | Conformant | `stats()` snapshot plus per-write `diagnostics` list |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid session identifier | Raises `TypeError` or `ValueError` before mutation | Pass a non-empty string up to 128 characters |
| Unsupported role | Raises `ValueError`; no entry stored | Use `user`, `assistant`, `system`, or `tool` |
| Empty, non-string, or oversized content | Raises `TypeError` or `ValueError`; counters unchanged | Normalize content and keep it under 20,000 characters |
| TTL zero, negative, non-finite, or over one year | Raises `ValueError`; no entry stored | Supply a positive finite TTL within bounds |
| Content contains a blocked key | Returns `stored=False` with `blocked_key:<key>`; clock not read | Remove sensitive material before writing |
| Clock not callable or returns non-number/non-finite value | Raises `TypeError` or `ValueError` before mutation | Fix the clock source and retry |
| Session reaches `max_entries` live entries | Oldest live entry for that session is evicted; diagnostic lists its id | Size the session cap or forget old sessions |
| `recall` called after expiry | Returns only live entries; expired records remain pending | Call `purge_expired` during maintenance |
| `purge_expired` called twice | Second call returns `0` | Safe to retry; operation is idempotent |
| Caller mutates returned entry dictionary | Internal records are unaffected because recall returns copies | No action required |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `SessionMemory(clock, ttl=None, max_entries=64)` | Configured memory instance |
| `write` | `memory.write(session_id, role, content, ttl=None)` or `write(memory, ...)` | Dictionary with `stored`, `entry_id`, `expires_at`, `reason`, `diagnostics` |
| `recall` | `memory.recall(session_id)` or `recall(memory, session_id)` | List of copied live entry dictionaries, oldest first |
| `forget` | `memory.forget(session_id)` or `forget(memory, session_id)` | Integer count of removed records |
| `purge_expired` | `memory.purge_expired()` or `purge_expired(memory)` | Integer count of expired records removed |
| `stats` | `memory.stats()` | Frozen `MemoryStats` diagnostic snapshot |
| Clock helper | `FakeClock(start=0.0)` with `.advance(seconds)` | Deterministic callable clock |

## Related Modules

- [Working Memory Buffer](./working-memory.mam) â€” short-lived bounded turn buffer
- [Episodic Memory Log](./episodic-memory.mam) â€” append-only event timeline
- [Preference Memory Store](./preference-memory.mam) â€” scoped preference key-value store
- [Semantic Fact Memory](./fact-memory.mam) â€” confidence-aware fact assertions
- [Memory System](../system.mam) â€” composition root for this example folder
- [Memory Template](../../../templates/memory/memory.mam) â€” canonical memory pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Memory templates](../../../templates/memory/)
- [Support Triage Agent](../agent/agent.mam)
