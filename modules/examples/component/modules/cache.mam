---
# MAM Metadata
id: example-cache
name: TTL Cache Component
version: 2.0.0
type: component

author: MAM Team

description: >
  A deterministic, bounded TTL/LRU cache component with an injected clock,
  per-entry and default expiry, lazy expiration, and structured statistics.
  It exposes get, set, delete, and cache_stats with strict input validation
  and no external side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - component
  - caching
  - ttl

dependencies: []

capabilities:
  - get
  - set
  - delete
  - cache_stats

permissions:
  filesystem:
    - read
---

# TTL Cache Component

## Purpose

A `component` is a part of a bigger system that other code may depend on: it has
a contract, a deterministic state model, and no opinion about cached values.
This bounded TTL cache adds least-recently used eviction, lazy expiration, and
structured hit, miss, expiry, replacement, eviction, and statistics results.

The clock is injected as a zero-argument callable, so every TTL decision is
reproducible without wall-clock, sleep, network, or filesystem calls. Expiry is
`now >= expires_at`. At capacity, a new key purges expired entries first, then
evicts the least-recently used live entry; hits and live updates promote a key.
Each capability is a `TTLCache` method and a module-level function.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| capacity | number | Yes | Maximum live entries, integer from 1 through 1,000,000 |
| default_ttl | number | Yes | Positive finite seconds used when `set` omits `ttl` |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| key | string | No | Non-empty lookup key, at most 256 characters, no NUL bytes |
| value | object | No | Any non-`None` Python object stored by reference |
| ttl | number | No | Positive finite per-entry seconds, bounded by one year |

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| hit | boolean | Yes | `True` when `get` returned a live value |
| value | object | No | Stored value on a hit, otherwise `None` |
| remaining_ttl | number | No | Seconds until expiry on hit, `0.0` expired, `None` on miss |
| stored | boolean | Yes | Always `True` on a successful `set` result |
| deleted | boolean | Yes | `True` when `delete` removed a live entry |
| evicted_keys | array | No | Keys removed by LRU eviction during `set`, in order |
| expired_keys | array | No | Keys lazily purged during `set`, in deterministic order |
| stats | object | Yes | `CacheStats` snapshot with counters, live size, capacity |

## Capabilities

### get

Look up a key at the current clock. A live entry returns `GetResult` with
`hit=True`, value, and remaining TTL after refreshing LRU position. An expired
entry is removed lazily as a miss and expiration; a missing key counts a miss.

### set

Store a value with per-entry `ttl` or the cache `default_ttl`. A live update
replaces value and deadline, marks `replaced=True`, and promotes the key. A new
key purges expired entries first, then evicts the LRU live entry if still full.

### delete

Remove a key explicitly. A live entry returns `deleted=True`; an expired entry
is removed as `deleted=False, expired=True` and counts one expiration; a missing
key returns `deleted=False, expired=False` with counters unchanged.

### cache_stats

Return an immutable `CacheStats` snapshot with hits, misses, evictions,
expirations, live size, and capacity after lazily purging expired entries.

## Rules

- Capacity is an integer in `[1, 1_000_000]`; `default_ttl` and per-entry `ttl`
  are finite numbers in `(0, 31_536_000]`. Wrong types raise `TypeError`, and
  out-of-bounds values raise `ValueError`, before any clock read.
- Keys are non-empty non-whitespace strings up to 256 characters without NUL
  bytes; values must not be `None`.
- Validation precedes mutation; rejected calls leave entries and counters intact.
- Expiry is absolute (`now >= expires_at`); the clock returns finite numbers,
  is read once per operation, and backward jumps extend remaining lifetimes.
- Hits and live updates promote a key to MRU; misses, expired reads, deletes,
  and `cache_stats` do not change recency.
- New-key insertion purges expired entries first (counted as expirations), then
  evicts one LRU live entry if still full (counted as an eviction).
- Expired entries are never returned and never survive `get`, `delete`, or
  `cache_stats` for their key; expiration is otherwise lazy.
- No network, filesystem, environment, or real-time access and no global state.

## Workflow

```mermaid
flowchart TD
    A[set called] --> B{valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C[read clock]
    C --> D{key state}
    D -->|live| E[replace value deadline mark MRU]
    D -->|expired or absent| F[purge expired entries]
    F --> G{at capacity}
    G -->|yes| H[evict LRU count eviction]
    G -->|no| I[insert new entry]
    H --> I
    E --> J[return SetResult]
    I --> J
    K[get called] --> L{live entry}
    L -->|yes| M[count hit mark MRU return value]
    L -->|expired| N[delete count miss expiration return expired]
    L -->|missing| O[count miss return absent]
```

## Python

```python
"""Deterministic bounded TTL/LRU cache component (stdlib only)."""

import math
from collections import OrderedDict
from dataclasses import dataclass
from typing import Any, Callable

__all__ = ["CacheEntry", "CacheStats", "DeleteResult", "GetResult",
           "SetResult", "TTLCache", "cache_stats", "delete", "get", "set"]

MIN_CAPACITY = 1
MAX_CAPACITY = 1_000_000
MAX_TTL_SECONDS = 31_536_000.0
MAX_KEY_LENGTH = 256

def _validate_capacity(capacity: Any) -> int:
    if isinstance(capacity, bool) or not isinstance(capacity, int):
        raise TypeError("capacity must be an integer")
    if not MIN_CAPACITY <= capacity <= MAX_CAPACITY:
        raise ValueError(f"capacity must be between {MIN_CAPACITY} and {MAX_CAPACITY}")
    return capacity

def _validate_ttl(ttl: Any, label: str) -> float:
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise TypeError(f"{label} must be a number")
    value = float(ttl)
    if not math.isfinite(value):
        raise ValueError(f"{label} must be finite")
    if value <= 0.0 or value > MAX_TTL_SECONDS:
        raise ValueError(f"{label} must be > 0 and <= {MAX_TTL_SECONDS}")
    return value

def _validate_key(key: Any) -> str:
    if not isinstance(key, str):
        raise TypeError("key must be a string")
    if key == "" or key.strip() == "":
        raise ValueError("key must not be empty or whitespace-only")
    if "\x00" in key:
        raise ValueError("key must not contain NUL characters")
    if len(key) > MAX_KEY_LENGTH:
        raise ValueError(f"key must be at most {MAX_KEY_LENGTH} characters")
    return key

@dataclass(frozen=True)
class CacheEntry:
    """Stored value with absolute expiry timestamp and TTL."""
    value: Any
    expires_at: float
    ttl: float

    def is_expired(self, now: float) -> bool:
        """Return True when the entry is expired at ``now``."""
        return now >= self.expires_at

@dataclass(frozen=True)
class GetResult:
    """Structured lookup outcome."""
    key: str
    hit: bool
    value: Any | None
    expired: bool
    remaining_ttl: float | None

@dataclass(frozen=True)
class SetResult:
    """Structured insertion or replacement outcome."""
    key: str
    stored: bool
    replaced: bool
    expires_at: float
    evicted_keys: tuple[str, ...] = ()
    expired_keys: tuple[str, ...] = ()

@dataclass(frozen=True)
class DeleteResult:
    """Structured delete outcome."""
    key: str
    deleted: bool
    expired: bool

@dataclass(frozen=True)
class CacheStats:
    """Immutable statistics snapshot."""
    hits: int
    misses: int
    evictions: int
    expirations: int
    size: int
    capacity: int

class TTLCache:
    """Bounded TTL cache with deterministic LRU eviction and injected clock."""

    def __init__(self, capacity: int, default_ttl: float,
                 clock: Callable[[], float]) -> None:
        self.capacity = _validate_capacity(capacity)
        self.default_ttl = _validate_ttl(default_ttl, "default_ttl")
        if not callable(clock):
            raise TypeError("clock must be callable")
        self._clock = clock
        self._entries: OrderedDict[str, CacheEntry] = OrderedDict()
        self._hits = self._misses = self._evictions = self._expirations = 0

    def _now(self) -> float:
        raw = self._clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _purge_expired_at(self, now: float) -> list[str]:
        removed = [key for key, entry in self._entries.items()
                   if entry.is_expired(now)]
        for key in removed:
            del self._entries[key]
        self._expirations += len(removed)
        return removed

    def get(self, key: str) -> GetResult:
        """Look up a key, refreshing LRU position on a live hit."""
        key = _validate_key(key)
        now = self._now()
        entry = self._entries.get(key)
        if entry is None:
            self._misses += 1
            return GetResult(key, False, None, False, None)
        if entry.is_expired(now):
            del self._entries[key]
            self._expirations += 1
            self._misses += 1
            return GetResult(key, False, None, True, 0.0)
        self._hits += 1
        self._entries.move_to_end(key)
        return GetResult(key, True, entry.value, False, entry.expires_at - now)

    def set(self, key: str, value: Any, ttl: float | None = None) -> SetResult:
        """Store a value using the supplied per-entry TTL or default TTL."""
        key = _validate_key(key)
        if value is None:
            raise ValueError("value must not be None")
        effective_ttl = (self.default_ttl if ttl is None
                         else _validate_ttl(ttl, "ttl"))
        now = self._now()
        expires_at = now + effective_ttl
        expired_keys: list[str] = []
        evicted_keys: list[str] = []
        existing = self._entries.get(key)
        replaced = False
        if existing is not None:
            if existing.is_expired(now):
                del self._entries[key]
                self._expirations += 1
                expired_keys.append(key)
            else:
                replaced = True
                del self._entries[key]
        if not replaced:
            expired_keys.extend(self._purge_expired_at(now))
            while len(self._entries) >= self.capacity:
                oldest, _ = self._entries.popitem(last=False)
                evicted_keys.append(oldest)
                self._evictions += 1
        self._entries[key] = CacheEntry(value, expires_at, effective_ttl)
        self._entries.move_to_end(key)
        return SetResult(key, True, replaced, expires_at,
                         tuple(evicted_keys), tuple(expired_keys))

    def delete(self, key: str) -> DeleteResult:
        """Delete a key, reporting live deletion, expiration, or absence."""
        key = _validate_key(key)
        now = self._now()
        entry = self._entries.get(key)
        if entry is None:
            return DeleteResult(key, False, False)
        del self._entries[key]
        if entry.is_expired(now):
            self._expirations += 1
            return DeleteResult(key, False, True)
        return DeleteResult(key, True, False)

    def cache_stats(self) -> CacheStats:
        """Purge expired entries and return an immutable stats snapshot."""
        self._purge_expired_at(self._now())
        return CacheStats(self._hits, self._misses, self._evictions,
                          self._expirations, len(self._entries), self.capacity)

def _require_cache(cache: Any) -> TTLCache:
    if not isinstance(cache, TTLCache):
        raise TypeError("cache must be a TTLCache")
    return cache

def get(cache: TTLCache, key: str) -> GetResult:
    """Capability function delegating to cache.get(key)."""
    return _require_cache(cache).get(key)

def set(cache: TTLCache, key: str, value: Any, ttl: float | None = None) -> SetResult:
    """Capability function delegating to cache.set(key, value, ttl)."""
    return _require_cache(cache).set(key, value, ttl)

def delete(cache: TTLCache, key: str) -> DeleteResult:
    """Capability function delegating to cache.delete(key)."""
    return _require_cache(cache).delete(key)

def cache_stats(cache: TTLCache) -> CacheStats:
    """Capability function delegating to cache.cache_stats()."""
    return _require_cache(cache).cache_stats()
```

## Tests

### Input

```yaml
capacity: 2
default_ttl: 10
key: user:1
value: {"name": "Ada"}
ttl: 5
```

### Expected

```yaml
hit: true
remaining_ttl: 5
size: 1
capacity: 2
```

```python
class FakeClock:
    def __init__(self, start: float = 0.0) -> None:
        self.now = start
    def __call__(self) -> float:
        return self.now
    def advance(self, seconds: float) -> None:
        self.now += seconds

def make_cache(capacity: int = 2, default_ttl: float = 10.0, start: float = 0.0):
    clock = FakeClock(start)
    return TTLCache(capacity, default_ttl, clock), clock

def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")

def test_hit_miss_and_stats():
    cache, _ = make_cache()
    first = cache.set("user:1", {"name": "Ada"})
    assert (first.stored, first.replaced, first.expires_at) == (True, False, 10.0)
    hit = cache.get("user:1")
    assert (hit.hit, hit.expired, hit.value, hit.remaining_ttl) == (True, False, {"name": "Ada"}, 10.0)
    miss = cache.get("absent")
    assert (miss.hit, miss.value, miss.expired, miss.remaining_ttl) == (False, None, False, None)
    stats = cache.cache_stats()
    assert (stats.hits, stats.misses, stats.evictions, stats.expirations,
            stats.size, stats.capacity) == (1, 1, 0, 0, 1, 2)

def test_expired_get_delete_and_exact_boundary():
    cache, clock = make_cache(default_ttl=5.0)
    cache.set("token", "abc")
    clock.advance(5.0)
    expired = cache.get("token")
    assert (expired.hit, expired.value, expired.expired, expired.remaining_ttl) == (False, None, True, 0.0)
    assert cache.get("token").expired is False
    cache.set("temp", "x", ttl=1.0)
    clock.advance(1.0)
    deleted = cache.delete("temp")
    assert (deleted.deleted, deleted.expired) == (False, True)
    assert (cache.delete("nope").deleted, cache.delete("nope").expired) == (False, False)
    cache.set("live", "v")
    removed = cache.delete("live")
    assert (removed.deleted, removed.expired) == (True, False)
    stats = cache.cache_stats()
    assert (stats.misses, stats.expirations, stats.size) == (2, 2, 0)

def test_ttl_override_update_resets_deadline():
    cache, clock = make_cache(default_ttl=100.0)
    assert cache.set("session", "v1", ttl=5.0).expires_at == 5.0
    clock.advance(4.0)
    assert cache.get("session").remaining_ttl == 1.0
    updated = cache.set("session", "v2", ttl=20.0)
    assert (updated.replaced, updated.evicted_keys, updated.expires_at) == (True, (), 24.0)
    clock.advance(18.0)
    still = cache.get("session")
    assert (still.hit, still.value, still.remaining_ttl) == (True, "v2", 2.0)
    clock.advance(2.0)
    assert cache.get("session").expired is True

def test_lru_eviction_update_and_capacity_one():
    cache, _ = make_cache(capacity=2, default_ttl=60.0)
    cache.set("a", 1)
    cache.set("b", 2)
    assert cache.get("a").hit is True
    assert cache.set("c", 3).evicted_keys == ("b",)
    assert cache.get("b").hit is False
    assert (cache.get("a").value, cache.get("c").value) == (1, 3)
    updated = cache.set("a", 10)
    assert updated.replaced is True and updated.evicted_keys == ()
    assert cache.cache_stats().evictions == 1
    assert cache.set("d", 4).evicted_keys == ("c",)
    assert cache.get("a").value == 10
    one, _ = make_cache(capacity=1)
    one.set("first", 1)
    assert one.set("second", 2).evicted_keys == ("first",)
    assert one.set("second", 3).replaced is True
    assert one.cache_stats().evictions == 1

def test_expired_purged_before_eviction():
    cache, clock = make_cache(capacity=2, default_ttl=10.0)
    cache.set("short", "gone", ttl=2.0)
    cache.set("long", "kept", ttl=10.0)
    clock.advance(3.0)
    result = cache.set("new", "fresh")
    assert result.expired_keys == ("short",) and result.evicted_keys == ()
    assert cache.get("long").value == "kept" and cache.get("new").value == "fresh"
    stats = cache.cache_stats()
    assert (stats.expirations, stats.evictions, stats.size) == (1, 0, 2)
    full, clock2 = make_cache(capacity=2, default_ttl=5.0)
    full.set("a", 1)
    full.set("b", 2)
    clock2.advance(6.0)
    repopulated = full.set("c", 3)
    assert (repopulated.expired_keys, repopulated.evicted_keys) == (("a", "b"), ())
    other = full.cache_stats()
    assert (other.expirations, other.evictions, other.size) == (2, 0, 1)

def test_clock_jumps_stats_purge_and_backward_clock():
    cache, clock = make_cache(capacity=3, default_ttl=5.0)
    cache.set("a", 1)
    cache.set("b", 2)
    clock.advance(1000.0)
    stats = cache.cache_stats()
    assert (stats.expirations, stats.size) == (2, 0)
    shifted, shifted_clock = make_cache(default_ttl=10.0, start=10.0)
    shifted.set("k", "v")
    shifted_clock.advance(-5.0)
    hit = shifted.get("k")
    assert (hit.hit, hit.remaining_ttl) == (True, 15.0)

def test_capacity_and_ttl_bounds():
    for bad in (0, -1, 1_000_001):
        expect_error(ValueError, lambda v=bad: TTLCache(v, 1.0, FakeClock()))
    for bad in (True, 1.5, "2", None):
        expect_error(TypeError, lambda v=bad: TTLCache(v, 1.0, FakeClock()))
    for bad in (0, -0.1, 31_536_001.0, float("inf"), float("nan")):
        expect_error(ValueError, lambda v=bad: TTLCache(2, v, FakeClock()))
    for bad in (True, "10", None):
        expect_error(TypeError, lambda v=bad: TTLCache(2, v, FakeClock()))
    cache, _ = make_cache()
    for bad in (0, -1, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad: cache.set("k", "v", ttl=v))
    for bad in (True, "5", []):
        expect_error(TypeError, lambda v=bad: cache.set("k", "v", ttl=v))

def test_key_value_and_clock_validation():
    cache, _ = make_cache()
    cache.set("kept", "value")
    for bad in ("", "   ", "a\x00b", "x" * 257):
        expect_error(ValueError, lambda v=bad: cache.set(v, "v"))
        expect_error(ValueError, lambda v=bad: cache.get(v))
        expect_error(ValueError, lambda v=bad: cache.delete(v))
    for bad in (None, 123, b"bytes"):
        expect_error(TypeError, lambda v=bad: cache.set(v, "v"))
    expect_error(ValueError, lambda: cache.set("k", None))
    expect_error(TypeError, lambda: cache.get(42))
    stats = cache.cache_stats()
    assert (stats.size, stats.hits, stats.misses) == (1, 0, 0)
    expect_error(TypeError, lambda: TTLCache(2, 1.0, "not-callable"))
    for bad_clock in (lambda: "now", lambda: None, lambda: True):
        broken = TTLCache(2, 1.0, bad_clock)
        expect_error(TypeError, lambda c=broken: c.cache_stats())
    for bad_clock in (lambda: float("inf"), lambda: float("nan")):
        broken = TTLCache(2, 1.0, bad_clock)
        expect_error(ValueError, lambda c=broken: c.get("k"))

def test_module_functions_and_empty_stats():
    cache, _ = make_cache(capacity=2, default_ttl=10.0)
    assert set(cache, "alpha", 1).stored is True
    assert get(cache, "alpha").value == 1
    stats = cache_stats(cache)
    assert (stats.hits, stats.misses, stats.size, stats.capacity) == (1, 0, 1, 2)
    assert delete(cache, "alpha").deleted is True
    assert get(cache, "alpha").hit is False
    for call in (lambda: get(object(), "x"), lambda: set(object(), "x", 1),
                 lambda: delete(object(), "x"), lambda: cache_stats(object())):
        expect_error(TypeError, call)
    empty, _ = make_cache()
    assert empty.cache_stats().size == 0
```

## Examples

### Basic TTL lifecycle and statistics

```python
class ExampleClock:
    now = 0.0
    def __call__(self) -> float:
        return self.now
    def advance(self, seconds: float) -> None:
        self.now += seconds

clock = ExampleClock()
cache = TTLCache(capacity=3, default_ttl=30.0, clock=clock)
cache.set("user:1", {"role": "admin"})
cache.set("user:2", {"role": "viewer"}, ttl=5.0)
print("hit:", cache.get("user:1").value)
clock.advance(5.0)
print("expired:", cache.get("user:2").expired)
stats = cache.cache_stats()
print("stats:", stats.hits, stats.misses, stats.expirations, stats.size)
```

### Expiry before LRU eviction under capacity pressure

```python
clock = ExampleClock()
cache = TTLCache(capacity=2, default_ttl=10.0, clock=clock)
cache.set("a", 1, ttl=2.0)
cache.set("b", 2, ttl=10.0)
clock.advance(3.0)
result = cache.set("c", 3)
print("expired removed:", result.expired_keys)
print("evicted:", result.evicted_keys)
print("remaining:", cache.get("b").value, cache.get("c").value)
```

### Validation policy for bad configuration and inputs

```python
clock = ExampleClock()
cache = TTLCache(capacity=2, default_ttl=10.0, clock=clock)
attempts = (
    ("zero ttl", lambda: cache.set("k", "v", ttl=0)),
    ("none value", lambda: cache.set("k", None)),
    ("bad capacity", lambda: TTLCache(0, 10.0, clock)),
)
for label, attempt in attempts:
    try:
        attempt()
    except (TypeError, ValueError) as exc:
        print(f"{label} rejected: {type(exc).__name__}")
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-cache`, version `2.0.0`, four declared capabilities |
| Deterministic injected clock | Conformant | Every operation reads only the supplied callable once |
| Bounded capacity with LRU | Conformant | Ordered dict eviction tests cover reads, updates, capacity 1 |
| Per-entry and default TTL | Conformant | Override, update reset, and exact-boundary expiry tests |
| Lazy expiration | Conformant | Get, delete, stats, and insertion purge expired entries lazily |
| Results and deterministic statistics | Conformant | Frozen dataclasses; hits, misses, evictions, expirations, size, capacity |
| Input and bounds validation | Conformant | Capacity, TTL, key, value, and clock validation tests |
| No external side effects | Conformant | Standard library only; no clock, filesystem, network access |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Capacity zero, negative, too large, or non-integer | Constructor raises `ValueError` or `TypeError`; no cache exists | Construct with an integer in range |
| TTL zero, negative, non-finite, or above one year | Raises `ValueError`; existing state unchanged | Supply a positive finite TTL within bounds |
| Key invalid or value is `None` | Raises `ValueError` or `TypeError` before mutation | Normalize key or wrap nullable data |
| Clock not callable or returns non-number or non-finite value | Raises `TypeError` or `ValueError` without mutating state | Fix the clock source and retry |
| Lookup finds an expired entry | Entry removed; miss and expiration counters increment; `expired=True` | Treat as a miss and recompute |
| Insert at capacity with expired entries present | Expired entries purged first and listed in `expired_keys` | No eviction unless live entries still fill capacity |
| Insert at capacity with all entries live | Least-recently used entry evicted and listed in `evicted_keys` | Recompute the evicted value if needed |
| Delete targets a missing key | Returns `deleted=False, expired=False`; counters unchanged | No action required |
| Clock moves backward | Absolute deadlines stay valid and `remaining_ttl` grows deterministically | Use a monotonic clock if fixed lifetimes are required |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `TTLCache(capacity, default_ttl, clock)` | Configured cache instance |
| `get` | `cache.get(key)` or `get(cache, key)` | `GetResult(hit, value, expired, remaining_ttl)` |
| `set` | `cache.set(key, value, ttl=None)` or `set(cache, key, value, ttl=None)` | `SetResult(stored, replaced, expires_at, evicted_keys, expired_keys)` |
| `delete` | `cache.delete(key)` or `delete(cache, key)` | `DeleteResult(deleted, expired)` |
| `cache_stats` | `cache.cache_stats()` or `cache_stats(cache)` | `CacheStats(hits, misses, evictions, expirations, size, capacity)` |

All result records are frozen dataclasses with explicit named fields.

## Related Modules

- [Circuit Breaker](./component.mam) — sibling component example in this folder
- [Component System](../system.mam) — composition root for this example folder
- [Component Template (Advanced)](../../../templates/component/component-advanced.mam) — reusable component pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Component templates](../../../../modules/templates/component/)
- [Circuit Breaker component](./component.mam)
