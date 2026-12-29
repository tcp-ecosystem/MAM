---
# MAM Metadata
id: memory-system
name: Memory Module
version: 2.0.0
type: module

author: MAM Team

description: >
  In-memory namespaced key-value memory for agents with JSON-safe values,
  defensive copying, TTL expiration driven by an injectable clock, bounded
  per-namespace capacity, and deterministic token-similarity search.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - memory
  - state
  - persistence
  - ai

dependencies: []

capabilities:
  - store
  - retrieve
  - search
  - delete
  - list_keys

permissions:
  filesystem:
    - read
    - write
  memory:
    - local
---

# Memory Module

## Purpose

Provide a deterministic in-memory memory layer for agents and workflows. The
module supports key-value storage with JSON-serializable values, namespace
isolation, lazy TTL expiration using an injected clock, capacity limits per
namespace, and simple token-frequency cosine similarity search over stored
values.

All storage is process-local and in-memory; no filesystem or network
persistence occurs. Values and results are defensively copied so callers
cannot mutate stored state after writing or reading. Invalid keys, namespaces,
TTLs, and values raise clear `ValueError` or `MemoryLimitError` exceptions,
while lookup misses and expired entries return `None` or are omitted from
listings and search results.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| key | string | Yes | 1-256 character key without control characters or edge whitespace |
| value | any | Yes | JSON-serializable value stored as a defensive copy |
| namespace | string | No | Scope identifier, defaults to `default`; 1-64 safe characters |
| ttl | number or null | No | Seconds until expiry; null or 0 means no expiry, negative expires immediately |
| query | string | Yes | Text query containing at least one word for similarity search |
| top_k | integer | No | Maximum matches to return, defaults to 5; 0 returns an empty list |
| max_entries | integer | No | Per-namespace capacity, defaults to 10,000 |
| clock | callable | No | Zero-argument callable returning numeric seconds |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| success | boolean | `true` from `store`, `delete`, and `clear` status values |
| value | any or null | Deep copy of the stored value from `retrieve` |
| results | list | Search matches with key, value, and rounded similarity score |
| keys | list | Sorted live keys in a namespace returned by `list_keys` |
| removed | integer | Number of entries deleted or purged |
| count | integer | Live entry count returned by `stats` |

## Capabilities

### store

Validate the key, namespace, TTL, and JSON serializability of the value, then
insert or replace an entry with a defensive copy. Raises `MemoryLimitError`
when adding a new key would exceed the per-namespace capacity limit.

### retrieve

Return a defensive copy of the stored value for a live key. Expired entries
are removed lazily and treated as missing, returning `None` without raising.

### search

Compute token-frequency cosine similarity between the query and each live
entry value in the namespace, skipping zero-score entries and returning at most
`top_k` results sorted by descending score and ascending key.

### delete

Remove a live entry and return `True`. Expired entries are purged and return
`False`; missing keys also return `False`.

### list_keys

Purge expired entries in the namespace and return live keys in sorted order so
callers observe deterministic listings.

## Rules

- Keys MUST be strings of 1-256 characters with no control characters or leading/trailing whitespace.
- Namespaces MUST match `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`.
- Values MUST be JSON serializable with finite numbers; NaN and Infinity are rejected.
- `store` and `retrieve` MUST deep-copy values so caller mutations cannot leak.
- TTL of `None` or `0` means no expiration; negative TTL stores an immediately expired entry.
- Expiration MUST use the injected clock and is applied lazily on access.
- Capacity limits apply per namespace; replacing an existing key MUST NOT consume extra capacity.
- Search scores MUST be in `[0.0, 1.0]`, rounded to four decimals, with deterministic tie-breaking.
- Expired entries MUST be excluded from `retrieve`, `search`, `list_keys`, and live counts.
- Deleted or expired entries MUST NOT be recoverable.

## Workflow

```mermaid
flowchart TD
    A[Receive request] --> B{Operation}
    B -->|store| C[Validate key namespace ttl value]
    C --> D[Purge expired entries in namespace]
    D --> E{New key at capacity}
    E -->|yes| F[Raise MemoryLimitError]
    E -->|no| G[Deep copy value and write entry]
    B -->|retrieve| H[Lookup namespace and key]
    H --> I{Entry exists}
    I -->|no| J[Return None]
    I -->|yes| K{Expired at clock}
    K -->|yes| L[Delete entry and return None]
    K -->|no| M[Return deep copy of value]
    B -->|search| N[Purge expired and tokenize query]
    N --> O[Score live entries with cosine similarity]
    O --> P[Sort by score desc then key asc]
    P --> Q[Return top_k matches]
    B -->|delete| R[Purge if expired and remove key]
    B -->|list_keys| S[Purge expired and return sorted keys]
```

## Python

### Models, Validation, and Similarity Helpers

```python
"""Deterministic in-memory namespaced memory module (stdlib only)."""
from __future__ import annotations

from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass
import copy
from datetime import datetime
import json
import math
import re
import time
from typing import Any
import unicodedata

DEFAULT_NAMESPACE = "default"
MAX_KEY_LENGTH = 256
MAX_NAMESPACE_LENGTH = 64
DEFAULT_MAX_ENTRIES = 10_000
MAX_TTL_SECONDS = 31_536_000
NAMESPACE_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
TOKEN_PATTERN = re.compile(r"[^\W_]+", re.UNICODE)


class MemoryLimitError(ValueError):
    """Raised when a namespace has reached its configured entry limit."""


@dataclass
class MemoryEntry:
    """Stored value with namespace and expiration metadata."""

    key: str
    value: Any
    namespace: str
    created_at: float
    expires_at: float | None = None

    def is_expired(self, now: float) -> bool:
        """Return True when the entry has an expiration at or before now."""
        return self.expires_at is not None and now >= self.expires_at

    def public_record(self, score: float | None = None) -> dict[str, Any]:
        """Build a defensive copy of the entry for search results."""
        record: dict[str, Any] = {
            "key": self.key,
            "value": copy.deepcopy(self.value),
            "namespace": self.namespace,
        }
        if score is not None:
            record["score"] = score
        return record


def _has_control_characters(text: str) -> bool:
    """Return True when text contains control or format characters."""
    return any(unicodedata.category(char).startswith("C") for char in text)


def validate_key(key: Any) -> str:
    """Validate and return a memory key."""
    if not isinstance(key, str):
        raise ValueError(f"key must be a string, got {type(key).__name__}")
    if not key:
        raise ValueError("key must not be empty")
    if len(key) > MAX_KEY_LENGTH:
        raise ValueError(f"key must be at most {MAX_KEY_LENGTH} characters")
    if key != key.strip():
        raise ValueError("key must not have leading or trailing whitespace")
    if _has_control_characters(key):
        raise ValueError("key must not contain control characters")
    return key


def validate_namespace(namespace: Any) -> str:
    """Validate and return a namespace identifier."""
    if not isinstance(namespace, str):
        raise ValueError(f"namespace must be a string, got {type(namespace).__name__}")
    if not (1 <= len(namespace) <= MAX_NAMESPACE_LENGTH):
        raise ValueError("namespace must be 1-64 characters")
    if not NAMESPACE_PATTERN.fullmatch(namespace):
        raise ValueError("namespace must match ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
    return namespace


def _validate_value(value: Any) -> None:
    """Ensure a value is copyable and JSON serializable with finite numbers."""
    try:
        json.dumps(value, allow_nan=False, ensure_ascii=False)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"value must be JSON serializable with finite numbers: {exc}") from exc
    try:
        copy.deepcopy(value)
    except Exception as exc:
        raise ValueError(f"value cannot be defensively copied: {exc}") from exc


def _validate_ttl(ttl: Any) -> float | None:
    """Validate TTL seconds, returning None for no expiration."""
    if ttl is None:
        return None
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise ValueError("ttl must be a number or None")
    numeric = float(ttl)
    if not math.isfinite(numeric):
        raise ValueError("ttl must be finite")
    if abs(numeric) > MAX_TTL_SECONDS:
        raise ValueError(f"ttl magnitude must not exceed {MAX_TTL_SECONDS} seconds")
    return None if numeric == 0 else numeric


def tokenize_text(text: str) -> list[str]:
    """Tokenize text into lowercase word tokens."""
    return [token.casefold() for token in TOKEN_PATTERN.findall(text)]


def value_to_text(value: Any) -> str:
    """Convert a stored value into searchable text."""
    if isinstance(value, str):
        return value
    return json.dumps(value, sort_keys=True, ensure_ascii=False)


def similarity_score(query_tokens: list[str], entry_tokens: list[str]) -> float:
    """Compute cosine similarity over token frequency maps."""
    if not query_tokens or not entry_tokens:
        return 0.0
    query_counts = Counter(query_tokens)
    entry_counts = Counter(entry_tokens)
    common = set(query_counts).intersection(entry_counts)
    if not common:
        return 0.0
    dot = sum(query_counts[token] * entry_counts[token] for token in common)
    query_norm = math.sqrt(sum(count * count for count in query_counts.values()))
    entry_norm = math.sqrt(sum(count * count for count in entry_counts.values()))
    if query_norm == 0.0 or entry_norm == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (query_norm * entry_norm)))
```

### MemorySystem Operations

```python
class MemorySystem:
    """Namespaced in-memory store with TTL and similarity search."""

    def __init__(
        self,
        max_entries: int = DEFAULT_MAX_ENTRIES,
        *,
        clock: Callable[[], float] | None = None,
    ) -> None:
        if isinstance(max_entries, bool) or not isinstance(max_entries, int) or max_entries <= 0:
            raise ValueError("max_entries must be a positive integer")
        if clock is not None and not callable(clock):
            raise ValueError("clock must be a callable or None")
        self.max_entries = max_entries
        self._clock = clock or time.monotonic
        self._entries: dict[tuple[str, str], MemoryEntry] = {}

    def _now(self) -> float:
        """Resolve current time from the injected clock."""
        value = self._clock()
        if isinstance(value, datetime):
            return value.timestamp()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("clock must return numeric seconds")
        numeric = float(value)
        if not math.isfinite(numeric):
            raise ValueError("clock must return finite seconds")
        return numeric

    def _purge_namespace(self, namespace: str, now: float) -> int:
        """Remove expired entries belonging to one namespace."""
        expired = [
            composite
            for composite, entry in self._entries.items()
            if composite[0] == namespace and entry.is_expired(now)
        ]
        for composite in expired:
            del self._entries[composite]
        return len(expired)

    def _namespace_size(self, namespace: str) -> int:
        """Count entries currently stored in a namespace."""
        return sum(1 for stored_namespace, _ in self._entries if stored_namespace == namespace)

    def store(
        self,
        key: str,
        value: Any,
        namespace: str = DEFAULT_NAMESPACE,
        ttl: float | None = None,
    ) -> bool:
        """Store a defensive copy of a value with optional TTL."""
        checked_key = validate_key(key)
        checked_namespace = validate_namespace(namespace)
        ttl_seconds = _validate_ttl(ttl)
        _validate_value(value)
        now = self._now()
        self._purge_namespace(checked_namespace, now)
        composite = (checked_namespace, checked_key)
        if composite not in self._entries:
            if self._namespace_size(checked_namespace) >= self.max_entries:
                raise MemoryLimitError(
                    f"namespace {checked_namespace!r} reached capacity {self.max_entries}"
                )
        expires_at = None if ttl_seconds is None else now + ttl_seconds
        self._entries[composite] = MemoryEntry(
            key=checked_key,
            value=copy.deepcopy(value),
            namespace=checked_namespace,
            created_at=now,
            expires_at=expires_at,
        )
        return True

    def retrieve(self, key: str, namespace: str = DEFAULT_NAMESPACE) -> Any:
        """Return a deep copy of a live value, or None when missing or expired."""
        checked_key = validate_key(key)
        checked_namespace = validate_namespace(namespace)
        now = self._now()
        composite = (checked_namespace, checked_key)
        entry = self._entries.get(composite)
        if entry is None:
            return None
        if entry.is_expired(now):
            del self._entries[composite]
            return None
        return copy.deepcopy(entry.value)

    def search(
        self,
        query: str,
        namespace: str = DEFAULT_NAMESPACE,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        """Rank live namespace entries by token cosine similarity."""
        if not isinstance(query, str):
            raise ValueError(f"query must be a string, got {type(query).__name__}")
        query_tokens = tokenize_text(query)
        if not query_tokens:
            raise ValueError("query must contain at least one word")
        checked_namespace = validate_namespace(namespace)
        if isinstance(top_k, bool) or not isinstance(top_k, int) or top_k < 0:
            raise ValueError("top_k must be a non-negative integer")
        if top_k == 0:
            return []
        now = self._now()
        self._purge_namespace(checked_namespace, now)
        scored: list[tuple[float, str, MemoryEntry]] = []
        for (stored_namespace, _), entry in self._entries.items():
            if stored_namespace != checked_namespace:
                continue
            if entry.is_expired(now):
                continue
            entry_tokens = tokenize_text(value_to_text(entry.value))
            score = similarity_score(query_tokens, entry_tokens)
            if score > 0.0:
                scored.append((round(score, 4), entry.key, entry))
        scored.sort(key=lambda item: (-item[0], item[1]))
        return [entry.public_record(score=score) for score, _, entry in scored[:top_k]]

    def delete(self, key: str, namespace: str = DEFAULT_NAMESPACE) -> bool:
        """Delete a live entry, returning False when missing or already expired."""
        checked_key = validate_key(key)
        checked_namespace = validate_namespace(namespace)
        now = self._now()
        composite = (checked_namespace, checked_key)
        entry = self._entries.get(composite)
        if entry is None:
            return False
        del self._entries[composite]
        return not entry.is_expired(now)

    def list_keys(self, namespace: str = DEFAULT_NAMESPACE) -> list[str]:
        """Return sorted live keys in a namespace after purging expired entries."""
        checked_namespace = validate_namespace(namespace)
        now = self._now()
        self._purge_namespace(checked_namespace, now)
        return sorted(
            entry.key
            for (stored_namespace, _), entry in self._entries.items()
            if stored_namespace == checked_namespace
        )

    def purge_expired(self, namespace: str | None = None) -> int:
        """Remove expired entries across all namespaces or one namespace."""
        now = self._now()
        if namespace is None:
            expired = [
                composite for composite, entry in self._entries.items() if entry.is_expired(now)
            ]
            for composite in expired:
                del self._entries[composite]
            return len(expired)
        checked_namespace = validate_namespace(namespace)
        return self._purge_namespace(checked_namespace, now)

    def clear(self, namespace: str | None = None) -> int:
        """Delete all entries in a namespace, or all namespaces when None."""
        if namespace is None:
            removed = len(self._entries)
            self._entries.clear()
            return removed
        checked_namespace = validate_namespace(namespace)
        keys = [
            composite
            for composite in self._entries
            if composite[0] == checked_namespace
        ]
        for composite in keys:
            del self._entries[composite]
        return len(keys)

    def stats(self, namespace: str | None = None) -> dict[str, Any]:
        """Return live entry counts and namespace totals after purging expired entries."""
        now = self._now()
        if namespace is None:
            expired = [
                composite for composite, entry in self._entries.items() if entry.is_expired(now)
            ]
            for composite in expired:
                del self._entries[composite]
            namespaces: dict[str, int] = {}
            for stored_namespace, _ in self._entries:
                namespaces[stored_namespace] = namespaces.get(stored_namespace, 0) + 1
            return {
                "count": len(self._entries),
                "namespaces": dict(sorted(namespaces.items())),
                "max_entries": self.max_entries,
            }
        checked_namespace = validate_namespace(namespace)
        self._purge_namespace(checked_namespace, now)
        return {
            "count": self._namespace_size(checked_namespace),
            "namespaces": {checked_namespace: self._namespace_size(checked_namespace)},
            "max_entries": self.max_entries,
        }
```

## Tests

### Input

```yaml
action: store
key: goal
value: Build a deterministic memory layer
namespace: project
```

### Expected

```yaml
retrieve: Build a deterministic memory layer
```

```python
class FakeClock:
    def __init__(self, start: float = 100.0) -> None:
        self.now = start
        self.calls = 0

    def __call__(self) -> float:
        self.calls += 1
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_store_and_retrieve_basic() -> None:
    mem = MemorySystem(clock=lambda: 10.0)
    assert mem.store("k", "v") is True
    assert mem.retrieve("k") == "v"
    assert mem.retrieve("missing") is None
    assert mem.delete("k") is True
    assert mem.retrieve("k") is None
    assert mem.delete("k") is False


def test_values_are_defensively_copied() -> None:
    mem = MemorySystem(clock=lambda: 10.0)
    original = {"items": [1, 2], "meta": {"active": True}}
    mem.store("state", original)
    original["items"].append(3)
    assert mem.retrieve("state") == {"items": [1, 2], "meta": {"active": True}}
    fetched = mem.retrieve("state")
    fetched["meta"]["active"] = False
    assert mem.retrieve("state")["meta"]["active"] is True


def test_ttl_expiry_uses_injected_clock_and_lazy_cleanup() -> None:
    clock = FakeClock(100.0)
    mem = MemorySystem(clock=clock)
    mem.store("short", "value", ttl=10)
    mem.store("forever", "value", ttl=0)
    mem.store("none", "value")
    assert mem.retrieve("short") == "value"
    clock.advance(9.9)
    assert mem.retrieve("short") == "value"
    clock.advance(0.1)
    assert mem.retrieve("short") is None
    assert mem.retrieve("forever") == "value"
    assert mem.retrieve("none") == "value"
    assert mem.list_keys() == ["forever", "none"]


def test_negative_ttl_is_immediately_expired() -> None:
    mem = MemorySystem(clock=lambda: 50.0)
    mem.store("gone", "x", ttl=-1)
    assert mem.retrieve("gone") is None
    assert mem.list_keys() == []
    assert mem.delete("gone") is False


def test_namespace_isolation_and_listing_order() -> None:
    mem = MemorySystem(clock=lambda: 10.0)
    mem.store("k", "a", namespace="alpha")
    mem.store("k", "b", namespace="beta")
    mem.store("z", "c", namespace="alpha")
    assert mem.retrieve("k", "alpha") == "a"
    assert mem.retrieve("k", "beta") == "b"
    assert mem.list_keys("alpha") == ["k", "z"]
    assert mem.list_keys("beta") == ["k"]
    assert mem.clear("alpha") == 2
    assert mem.list_keys("alpha") == []
    assert mem.retrieve("k", "beta") == "b"


def test_capacity_limit_and_replacement() -> None:
    mem = MemorySystem(max_entries=2, clock=lambda: 10.0)
    mem.store("a", 1)
    mem.store("b", 2)
    mem.store("a", 3)
    assert mem.retrieve("a") == 3
    try:
        mem.store("c", 4)
    except MemoryLimitError as exc:
        assert "capacity 2" in str(exc)
    else:
        raise AssertionError("capacity limit must reject new keys")
    mem.delete("b")
    assert mem.store("c", 4) is True
    assert mem.stats()["count"] == 2


def test_similarity_search_ranking_and_filters() -> None:
    mem = MemorySystem(clock=lambda: 10.0)
    mem.store("goal", "Build a MAM parser", namespace="project")
    mem.store("lang", "TypeScript compiler", namespace="project")
    mem.store("note", "parser parser parser", namespace="project")
    mem.store("other", "parser", namespace="other")
    results = mem.search("MAM parser build", "project", top_k=5)
    assert results[0]["key"] == "goal"
    assert results[1]["key"] == "note"
    assert all(item["namespace"] == "project" for item in results)
    assert all(0.0 < item["score"] <= 1.0 for item in results)
    assert results[0]["score"] > results[1]["score"]
    assert mem.search("parser", "project", top_k=1)[0]["key"] == "note"
    assert mem.search("no-match-term", "project") == []
    assert mem.search("parser", "project", top_k=0) == []


def test_search_skips_expired_entries() -> None:
    clock = FakeClock(0.0)
    mem = MemorySystem(clock=clock)
    mem.store("fresh", "alpha beta", ttl=100)
    mem.store("stale", "alpha beta", ttl=5)
    clock.advance(5.0)
    results = mem.search("alpha", top_k=5)
    assert [item["key"] for item in results] == ["fresh"]


def test_validation_errors_for_arguments() -> None:
    mem = MemorySystem()
    bad_keys = ("", " leading", "trailing ", "a" * 257, "bad\nkey", 42)
    for bad in bad_keys:
        try:
            mem.store(bad, 1)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"bad key must be rejected: {bad!r}")
    bad_namespaces = ("", "space name", "x" * 65, "-start", 7)
    for bad in bad_namespaces:
        try:
            mem.store("k", 1, namespace=bad)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"bad namespace must be rejected: {bad!r}")
    for value in ({"bad": float("nan")}, object(), {1, 2}):
        try:
            mem.store("k", value)
        except ValueError:
            pass
        else:
            raise AssertionError(f"bad value must be rejected: {value!r}")
    for ttl in ("10", True, float("inf"), MAX_TTL_SECONDS + 1):
        try:
            mem.store("k", 1, ttl=ttl)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"bad ttl must be rejected: {ttl!r}")
    try:
        mem.search("...")
    except ValueError:
        pass
    else:
        raise AssertionError("query without words must be rejected")
    try:
        mem.search("ok", top_k=-1)
    except ValueError:
        pass
    else:
        raise AssertionError("negative top_k must be rejected")


def test_purge_stats_and_clear_all() -> None:
    clock = FakeClock(10.0)
    mem = MemorySystem(clock=clock)
    mem.store("a", 1, ttl=5)
    mem.store("b", 2, namespace="other")
    clock.advance(5.0)
    assert mem.purge_expired() == 1
    assert mem.stats()["count"] == 1
    assert mem.stats("other")["count"] == 1
    assert mem.clear() == 1
    assert mem.stats()["count"] == 0
```

## Examples

### Store, Recall, and Inspect Session Memory

```python
mem = MemorySystem(clock=lambda: 1000.0)
mem.store("goal", "Build a MAM parser", namespace="project")
mem.store("lang", "TypeScript", namespace="project")
mem.store("temp", "session data", namespace="project", ttl=60)

print(mem.retrieve("goal", "project"))
print(mem.list_keys("project"))
print(mem.stats("project"))
```

### Search for Relevant Notes

```python
mem = MemorySystem(clock=lambda: 1000.0, max_entries=100)
mem.store("doc1", "MAM parses markdown into an executable module", namespace="notes")
mem.store("doc2", "Workflow engines execute directed acyclic graphs", namespace="notes")
mem.store("doc3", "Prompt templates interpolate validated variables", namespace="notes")

for match in mem.search("markdown module", "notes", top_k=2):
    print(match["key"], match["score"], match["value"])
```

### TTL Expiration with a Deterministic Clock

```python
class ManualClock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


clock = ManualClock()
mem = MemorySystem(clock=clock)
mem.store("token", "cached", ttl=30)
print(mem.retrieve("token"))
clock.advance(30.0)
print(mem.retrieve("token"))
print(mem.list_keys())
```

## Conformance

- [ ] Frontmatter preserves id `memory-system`, name `Memory Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and storage is in-memory with no external persistence.
- [ ] Store and retrieve defensively copy values and reject non-JSON-serializable input.
- [ ] TTL expiration uses the injected clock and removes expired entries lazily.
- [ ] Namespaces are isolated and keys are listed in sorted deterministic order.
- [ ] Capacity limit applies per namespace and replacement does not consume extra slots.
- [ ] Search returns positive cosine similarity scores sorted by score then key.
- [ ] Delete and expired retrieve return the documented boolean or None results.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Error or Result | Remedy |
|---------|-------|-----------------|--------|
| Invalid key | Empty, too long, control characters, or edge whitespace | `ValueError` | Normalize or reject key at caller boundary |
| Invalid namespace | Bad characters or length outside 1-64 | `ValueError` | Use letters, digits, dot, dash, underscore |
| Non-JSON value | Set, object, NaN, or Infinity stored | `ValueError` | Pass JSON-compatible finite values |
| Invalid TTL | Non-numeric, boolean, infinite, or over one year | `ValueError` | Use seconds within allowed magnitude |
| Namespace capacity reached | New key when namespace is full | `MemoryLimitError` | Delete entries, clear namespace, or raise limit |
| Missing key | Retrieve or delete unknown key | `None` or `False` | Check existence with `list_keys` |
| Expired entry | Clock passed `expires_at` | `None`, omitted from search/list | Rewrite entry or increase TTL |
| Query without words | Punctuation-only search query | `ValueError` | Provide at least one word |
| Negative top_k | Invalid integer argument | `ValueError` | Pass zero or a positive integer |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create memory | `MemorySystem(max_entries=10000, clock=None)` |
| Store value | `mem.store(key, value, namespace="default", ttl=None)` |
| Retrieve value | `mem.retrieve(key, namespace="default")` |
| Similarity search | `mem.search(query, namespace="default", top_k=5)` |
| Delete key | `mem.delete(key, namespace="default")` |
| List live keys | `mem.list_keys(namespace="default")` |
| Purge expired | `mem.purge_expired(namespace=None)` |
| Clear storage | `mem.clear(namespace=None)` |
| Inspect counts | `mem.stats(namespace=None)` |
| Validate helpers | `validate_key`, `validate_namespace`, `tokenize_text`, `similarity_score` |

## Related Modules

- [RAG Module](rag.mam) uses similar tokenization and cosine scoring over chunk indexes.
- [Scenarios System](../../system.mam) composes this module into the scenario workflow.
- [Prompt Module](prompt.mam) supplies templates that can be cached in memory by key.
- [Planner Module](planner.mam) stores task metadata that callers may mirror here.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- Python `json`, `copy`, and `collections.Counter` documentation
