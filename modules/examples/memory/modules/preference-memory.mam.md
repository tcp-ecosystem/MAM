---
# MAM Metadata
id: example-preference-memory
name: Preference Memory Store
version: 2.0.0
type: memory

author: MAM Team

description: >
  Deterministic session-scoped preference store for JSON-compatible settings:
  normalized preference keys, revisioned writes with per-entry TTL expiry,
  bounded per-session retention with oldest-updated eviction, sensitive-key
  refusal, fresh-copy reads, explicit clearing, and sorted snapshots under an
  injected clock with no network or filesystem writes.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - memory
  - preference
  - session
  - ttl

dependencies: []

capabilities:
  - set_preference
  - get_preference
  - clear_preference
  - preference_snapshot

permissions:
  filesystem:
    - read
---

# Preference Memory Store

## Purpose

Preference Memory Store keeps user or agent preferences such as locale, reply
tone, notification channel, or UI density across invocations. Preferences are
scoped to a session, addressed by a normalized key, and stored as canonical
JSON so reads always return a fresh copy that callers may mutate safely. Each
preference carries a revision, an update timestamp, and an absolute expiry
deadline, and each session is bounded to prevent unbounded growth.

The module is deterministic and offline. A zero-argument clock callable is
injected at construction, and no wall-clock, sleep, filesystem, environment, or
network access occurs. Sensitive material is refused before the clock is read
by scanning both the preference key and the canonical JSON text of its value,
so keys such as `api_key` or nested strings containing `token` cannot be
stored. Updating an existing live key increments its revision and resets its
TTL; inserting a new key at capacity evicts the least recently updated key in
that session with deterministic tie-breaking by key name.

The store exposes four capabilities as methods on `PreferenceMemoryStore` and
as module-level wrapper functions: `set_preference`, `get_preference`,
`clear_preference`, and `preference_snapshot`. All results are frozen
dataclasses with explicit diagnostics and reason codes.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| session_id | string | Yes | Non-empty session identifier up to 128 characters, no NUL |
| key | string | Yes | Preference key normalized to lowercase, `[a-z][a-z0-9_.:-]{0,63}` |
| value | any | Yes | JSON-compatible value: null, boolean, finite number, string, list, or string-keyed object |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| ttl | number | No | Positive finite seconds up to one year, defaults to 2,592,000 |
| max_preferences | number | No | Per-session live cap, integer from 1 through 100,000, defaults to 128 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| stored | boolean | `True` only when the preference was written |
| key | string | Normalized preference key targeted by the operation |
| revision | number | Monotonic per-key revision, `0` when not stored or not found |
| replaced | boolean | `True` when an existing live value was updated |
| updated_at | number | Clock value of the write, `0.0` on refusal |
| expires_at | number | Absolute expiry clock value, `0.0` on refusal or not found |
| evicted_keys | array | Preference keys evicted on capacity overflow, in order |
| expired_removed | number | Expired preferences lazily removed by the operation |
| reason | string | Empty on success, otherwise `blocked_key:<key>`, `not_found`, or `expired` |
| diagnostics | array | Structured trace strings for the write decision |
| found | boolean | `True` when `get_preference` returned a live value |
| value | any | Freshly decoded copy of the stored value on a hit, otherwise `None` |
| expired | boolean | `True` when the targeted preference was removed as expired |
| cleared | boolean | `True` when `clear_preference` removed a live preference |
| preferences | array | Sorted immutable `PreferenceItem` records for a snapshot |

## Capabilities

### set_preference

Validate session, key, TTL, and JSON value shape; normalize the key and refuse
blocked sensitive substrings before reading the clock; lazily purge expired
preferences in the target session; evict the least recently updated key when a
new key would exceed capacity; then store canonical JSON with revision `1` for
a new key or `revision + 1` for a live update, preserving the original creation
time and resetting the expiry deadline.

### get_preference

Validate session and key, read the injected clock once, and return a freshly
decoded copy of the stored value when the preference is live. An expired record
is removed lazily and reported with `found=False, expired=True,
reason="expired"`; a missing record returns `found=False, expired=False,
reason="not_found"` without mutating state.

### clear_preference

Validate session and key, then remove one preference for that session. A live
record returns `cleared=True`; an expired record is removed and returns
`cleared=False, expired=True, reason="expired"`; a missing key returns both
flags false with `reason="not_found"`. The session map is dropped when empty.

### preference_snapshot

Validate the session, lazily purge expired preferences for that session, and
return `PreferenceSnapshot` containing `PreferenceItem` records sorted by key
ascending, each with a freshly decoded value, revision, update time, and expiry.
Reports how many expired records were removed and the total live count.

## Rules

- `session_id` is a non-empty, non-whitespace string without NUL bytes and at
  most 128 characters; sessions are matched exactly.
- `key` is stripped and lowercased before validation and must match
  `^[a-z][a-z0-9_.:-]{0,63}$`; invalid types raise `TypeError` and invalid
  shapes raise `ValueError`. Normalization is deterministic and idempotent.
- Values must be JSON-compatible: `None`, `bool`, `int`, finite `float`,
  `str` up to 4,096 characters, `list` up to 256 items, or `dict` up to 256
  entries with non-empty string keys up to 128 characters. Nesting depth is
  limited to four levels. Tuples, sets, bytes, and arbitrary objects raise
  `TypeError`; non-finite floats raise `ValueError`.
- Values are stored as canonical JSON with sorted keys and compact separators,
  so mutations to containers passed in or returned never affect stored state.
- Sensitive blocking checks the fixed key order `password`, `token`, `api_key`,
  `secret` case-insensitively across the normalized key and canonical JSON text
  of the value. Refusal returns `stored=False`,
  `reason=blocked_key:<key>`, does not read the clock, and leaves state and
  revisions unchanged.
- Default TTL is 2,592,000 seconds (30 days); per-write `ttl` overrides it. TTL
  must be finite, greater than zero, and at most 31,536,000 seconds.
- Expiry is absolute: a preference is live strictly while `now < expires_at`.
- A new key evicts the least recently updated live key in the same session when
  at capacity, breaking ties by ascending key name; updates to live keys never
  evict. Capacity is per session.
- Revisions start at `1`, increment by one on every live update of the same
  key, and reset when a key is recreated after clearing or expiry.
- Reads, clears, and snapshots only affect the addressed session and never
  cross session boundaries.
- No network access, filesystem writes, environment reads, global mutable
  state, or interpretation of preference values as instructions occurs.

## Workflow

```mermaid
flowchart TD
    A[set_preference session key value ttl] --> B{inputs valid and JSON-compatible}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C{sensitive substring in key or canonical JSON}
    C -->|yes| R[return stored false reason blocked_key]
    C -->|no| D[read injected clock]
    D --> E[purge expired preferences in session]
    E --> F{key exists live}
    F -->|yes| G[increment revision preserve created_at reset expires_at]
    F -->|no| H{at max_preferences}
    H -->|yes| I[evict oldest updated_at tie by key]
    H -->|no| J[create revision 1 record]
    I --> J
    G --> K[store canonical JSON return SetPreferenceResult]
    J --> K
    L[get_preference session key] --> M[read clock inspect record]
    M --> N{live found}
    N -->|yes| O[return fresh decoded copy]
    N -->|expired| P[remove record return expired true]
    N -->|missing| Q[return not_found]
    S[clear_preference session key] --> T[validate then read clock remove return flags]
    U[preference_snapshot session] --> V[read clock purge expired sort keys return snapshot]
```

## Python

```python
"""Deterministic session-scoped preference memory store (stdlib only)."""

import copy
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable

BLOCKED_KEYS = ("password", "token", "api_key", "secret")
DEFAULT_TTL_SECONDS = 2_592_000.0
MAX_TTL_SECONDS = 31_536_000.0
DEFAULT_MAX_PREFERENCES = 128
MIN_MAX_PREFERENCES = 1
MAX_PREFERENCES_LIMIT = 100_000
MAX_SESSION_LENGTH = 128
KEY_PATTERN = re.compile(r"^[a-z][a-z0-9_.:-]{0,63}$")
MAX_STRING_LENGTH = 4_096
MAX_KEY_STRING_LENGTH = 128
MAX_COLLECTION_ITEMS = 256
MAX_DEPTH = 4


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


def _validate_key(key: Any) -> str:
    if not isinstance(key, str):
        raise TypeError("key must be a string")
    normalized = key.strip().lower()
    if not KEY_PATTERN.fullmatch(normalized):
        raise ValueError(
            "key must match ^[a-z][a-z0-9_.:-]{0,63}$ after normalization"
        )
    return normalized


def _validate_ttl(ttl: Any, label: str = "ttl") -> float:
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise TypeError(f"{label} must be a number")
    value = float(ttl)
    if not math.isfinite(value):
        raise ValueError(f"{label} must be finite")
    if value <= 0.0 or value > MAX_TTL_SECONDS:
        raise ValueError(f"{label} must be > 0 and <= {MAX_TTL_SECONDS}")
    return value


def _validate_max_preferences(max_preferences: Any) -> int:
    if isinstance(max_preferences, bool) or not isinstance(max_preferences, int):
        raise TypeError("max_preferences must be an integer")
    if not MIN_MAX_PREFERENCES <= max_preferences <= MAX_PREFERENCES_LIMIT:
        raise ValueError(
            "max_preferences must be between "
            f"{MIN_MAX_PREFERENCES} and {MAX_PREFERENCES_LIMIT}"
        )
    return max_preferences


def _normalize_value(value: Any, depth: int = 0) -> Any:
    if depth > MAX_DEPTH:
        raise ValueError(f"value nesting must not exceed {MAX_DEPTH} levels")
    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("float values must be finite")
        return value
    if isinstance(value, str):
        if len(value) > MAX_STRING_LENGTH:
            raise ValueError(
                f"string values must be at most {MAX_STRING_LENGTH} characters"
            )
        return value
    if isinstance(value, list):
        if len(value) > MAX_COLLECTION_ITEMS:
            raise ValueError(
                f"list values must have at most {MAX_COLLECTION_ITEMS} items"
            )
        return [_normalize_value(item, depth + 1) for item in value]
    if isinstance(value, dict):
        if len(value) > MAX_COLLECTION_ITEMS:
            raise ValueError(
                f"object values must have at most {MAX_COLLECTION_ITEMS} entries"
            )
        normalized: dict[str, Any] = {}
        for raw_key, raw_item in value.items():
            if not isinstance(raw_key, str):
                raise TypeError("object keys must be strings")
            if raw_key.strip() == "":
                raise ValueError("object keys must not be empty or whitespace-only")
            if "\x00" in raw_key:
                raise ValueError("object keys must not contain NUL characters")
            if len(raw_key) > MAX_KEY_STRING_LENGTH:
                raise ValueError(
                    "object keys must be at most "
                    f"{MAX_KEY_STRING_LENGTH} characters"
                )
            normalized[raw_key] = _normalize_value(raw_item, depth + 1)
        return normalized
    raise TypeError(
        "value must be JSON-compatible: null, bool, int, finite float, "
        "string, list, or string-keyed dict"
    )


def _canonical_json(value: Any) -> str:
    normalized = _normalize_value(value)
    try:
        return json.dumps(
            normalized,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
            allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        raise ValueError(f"value cannot be serialized as JSON: {exc}") from exc


def _blocked_key(texts: tuple[str, ...]) -> str | None:
    lowered = [text.lower() for text in texts]
    for key in BLOCKED_KEYS:
        if any(key in text for text in lowered):
            return key
    return None


@dataclass(frozen=True, slots=True)
class _PreferenceRecord:
    """Immutable internal preference record storing canonical JSON text."""

    key: str
    value_json: str
    revision: int
    created_at: float
    updated_at: float
    expires_at: float


@dataclass(frozen=True, slots=True)
class PreferenceItem:
    """Public snapshot item carrying a fresh caller-owned value copy."""

    key: str
    value: Any
    revision: int
    updated_at: float
    expires_at: float


@dataclass(frozen=True, slots=True)
class SetPreferenceResult:
    """Structured outcome of set_preference."""

    session_id: str
    stored: bool
    key: str
    revision: int
    replaced: bool
    updated_at: float
    expires_at: float
    evicted_keys: tuple[str, ...] = ()
    expired_removed: int = 0
    reason: str = ""
    diagnostics: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class GetPreferenceResult:
    """Structured outcome of get_preference."""

    session_id: str
    key: str
    found: bool
    value: Any
    revision: int
    expires_at: float | None
    expired: bool
    reason: str


@dataclass(frozen=True, slots=True)
class ClearPreferenceResult:
    """Structured outcome of clear_preference."""

    session_id: str
    key: str
    cleared: bool
    expired: bool
    reason: str


@dataclass(frozen=True, slots=True)
class PreferenceSnapshot:
    """Structured snapshot of live preferences for one session."""

    session_id: str
    preferences: tuple[PreferenceItem, ...]
    total: int
    expired_removed: int


class PreferenceMemoryStore:
    """Session-scoped canonical JSON preference store with TTL and capacity."""

    def __init__(
        self,
        clock: Callable[[], float],
        ttl: float | None = None,
        max_preferences: int = DEFAULT_MAX_PREFERENCES,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.ttl = (
            DEFAULT_TTL_SECONDS if ttl is None else _validate_ttl(ttl, "ttl")
        )
        self.max_preferences = _validate_max_preferences(max_preferences)
        self._sessions: dict[str, dict[str, _PreferenceRecord]] = {}

    def _now(self) -> float:
        raw = self.clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _purge_at(self, session_id: str, now: float) -> int:
        store = self._sessions.get(session_id)
        if not store:
            return 0
        expired_keys = [
            key for key, record in store.items() if record.expires_at <= now
        ]
        for key in expired_keys:
            del store[key]
        if not store:
            del self._sessions[session_id]
        return len(expired_keys)

    def set_preference(
        self,
        session_id: str,
        key: str,
        value: Any,
        ttl: float | None = None,
    ) -> SetPreferenceResult:
        """Validate, screen, and store a canonical JSON preference value."""
        session_id = _validate_session_id(session_id)
        normalized_key = _validate_key(key)
        lifetime = self.ttl if ttl is None else _validate_ttl(ttl, "ttl")
        canonical = _canonical_json(value)
        blocked = _blocked_key((normalized_key, canonical))
        if blocked is not None:
            reason = f"blocked_key:{blocked}"
            return SetPreferenceResult(
                session_id=session_id,
                stored=False,
                key=normalized_key,
                revision=0,
                replaced=False,
                updated_at=0.0,
                expires_at=0.0,
                reason=reason,
                diagnostics=(f"refused:{reason}",),
            )
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        store = self._sessions.setdefault(session_id, {})
        existing = store.get(normalized_key)
        evicted_keys: list[str] = []
        if existing is None:
            if len(store) >= self.max_preferences:
                victim_key = min(
                    store,
                    key=lambda candidate: (
                        store[candidate].updated_at,
                        candidate,
                    ),
                )
                del store[victim_key]
                evicted_keys.append(victim_key)
            record = _PreferenceRecord(
                key=normalized_key,
                value_json=canonical,
                revision=1,
                created_at=now,
                updated_at=now,
                expires_at=now + lifetime,
            )
            replaced = False
        else:
            record = _PreferenceRecord(
                key=normalized_key,
                value_json=canonical,
                revision=existing.revision + 1,
                created_at=existing.created_at,
                updated_at=now,
                expires_at=now + lifetime,
            )
            replaced = True
        store[normalized_key] = record
        diagnostics = [
            f"stored:{normalized_key}:revision:{record.revision}",
            f"replaced:{str(replaced).lower()}",
        ]
        if expired_removed:
            diagnostics.append(f"expired_removed:{expired_removed}")
        if evicted_keys:
            diagnostics.append("evicted:" + ",".join(evicted_keys))
        return SetPreferenceResult(
            session_id=session_id,
            stored=True,
            key=normalized_key,
            revision=record.revision,
            replaced=replaced,
            updated_at=record.updated_at,
            expires_at=record.expires_at,
            evicted_keys=tuple(evicted_keys),
            expired_removed=expired_removed,
            reason="",
            diagnostics=tuple(diagnostics),
        )

    def get_preference(self, session_id: str, key: str) -> GetPreferenceResult:
        """Return a fresh copy of a live preference or a structured miss."""
        session_id = _validate_session_id(session_id)
        normalized_key = _validate_key(key)
        now = self._now()
        store = self._sessions.get(session_id)
        record = None if store is None else store.get(normalized_key)
        if record is None:
            return GetPreferenceResult(
                session_id=session_id,
                key=normalized_key,
                found=False,
                value=None,
                revision=0,
                expires_at=None,
                expired=False,
                reason="not_found",
            )
        if record.expires_at <= now:
            del store[normalized_key]
            if not store:
                del self._sessions[session_id]
            return GetPreferenceResult(
                session_id=session_id,
                key=normalized_key,
                found=False,
                value=None,
                revision=0,
                expires_at=None,
                expired=True,
                reason="expired",
            )
        return GetPreferenceResult(
            session_id=session_id,
            key=normalized_key,
            found=True,
            value=copy.deepcopy(json.loads(record.value_json)),
            revision=record.revision,
            expires_at=record.expires_at,
            expired=False,
            reason="",
        )

    def clear_preference(
        self,
        session_id: str,
        key: str,
    ) -> ClearPreferenceResult:
        """Remove one preference and report whether it was live or expired."""
        session_id = _validate_session_id(session_id)
        normalized_key = _validate_key(key)
        store = self._sessions.get(session_id)
        record = None if store is None else store.get(normalized_key)
        if record is None:
            return ClearPreferenceResult(
                session_id=session_id,
                key=normalized_key,
                cleared=False,
                expired=False,
                reason="not_found",
            )
        now = self._now()
        expired = record.expires_at <= now
        del store[normalized_key]
        if not store:
            del self._sessions[session_id]
        return ClearPreferenceResult(
            session_id=session_id,
            key=normalized_key,
            cleared=not expired,
            expired=expired,
            reason="expired" if expired else "",
        )

    def preference_snapshot(self, session_id: str) -> PreferenceSnapshot:
        """Return sorted live preferences for a session after lazy purge."""
        session_id = _validate_session_id(session_id)
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        store = self._sessions.get(session_id, {})
        items = tuple(
            PreferenceItem(
                key=key,
                value=copy.deepcopy(json.loads(store[key].value_json)),
                revision=store[key].revision,
                updated_at=store[key].updated_at,
                expires_at=store[key].expires_at,
            )
            for key in sorted(store)
        )
        return PreferenceSnapshot(
            session_id=session_id,
            preferences=items,
            total=len(items),
            expired_removed=expired_removed,
        )


def _require_store(store: Any) -> PreferenceMemoryStore:
    if not isinstance(store, PreferenceMemoryStore):
        raise TypeError("store must be a PreferenceMemoryStore")
    return store


def set_preference(
    store: PreferenceMemoryStore,
    session_id: str,
    key: str,
    value: Any,
    ttl: float | None = None,
) -> SetPreferenceResult:
    """Capability function delegating to store.set_preference."""
    return _require_store(store).set_preference(session_id, key, value, ttl)


def get_preference(
    store: PreferenceMemoryStore,
    session_id: str,
    key: str,
) -> GetPreferenceResult:
    """Capability function delegating to store.get_preference."""
    return _require_store(store).get_preference(session_id, key)


def clear_preference(
    store: PreferenceMemoryStore,
    session_id: str,
    key: str,
) -> ClearPreferenceResult:
    """Capability function delegating to store.clear_preference."""
    return _require_store(store).clear_preference(session_id, key)


def preference_snapshot(
    store: PreferenceMemoryStore,
    session_id: str,
) -> PreferenceSnapshot:
    """Capability function delegating to store.preference_snapshot."""
    return _require_store(store).preference_snapshot(session_id)
```

## Tests

### Input

```yaml
session_id: pref-9
key: "UI.Theme"
value: {"mode": "dark", "font_scale": 1.25}
clock: starts at 200
ttl: 3600
```

### Expected

```yaml
stored: true
key: ui.theme
revision: 1
replaced: false
updated_at: 200
expires_at: 3800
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


def test_set_get_round_trip_and_fresh_copy_isolation():
    clock = TestClock(200.0)
    store = PreferenceMemoryStore(clock, ttl=3600)
    value = {"mode": "dark", "font_scale": 1.25, "tags": ["compact"]}
    result = store.set_preference("pref-9", "UI.Theme", value)
    value["mode"] = "light"
    assert result.stored is True
    assert result.key == "ui.theme"
    assert result.revision == 1
    assert result.replaced is False
    assert result.updated_at == 200.0
    assert result.expires_at == 3800.0
    assert result.reason == ""
    assert result.diagnostics == (
        "stored:ui.theme:revision:1",
        "replaced:false",
    )
    got = store.get_preference("pref-9", "ui.theme")
    assert got.found is True
    assert got.value == {"mode": "dark", "font_scale": 1.25, "tags": ["compact"]}
    assert got.revision == 1
    assert got.expires_at == 3800.0
    assert got.expired is False
    assert got.reason == ""
    got.value["tags"].append("mutated")
    again = store.get_preference("pref-9", "ui.theme")
    assert again.value["tags"] == ["compact"]


def test_update_increments_revision_and_resets_deadline():
    clock = TestClock(10.0)
    store = PreferenceMemoryStore(clock, ttl=100)
    first = store.set_preference("s-1", "locale", "en-US", ttl=20)
    clock.advance(5.0)
    updated = store.set_preference("s-1", "locale", "fr-FR", ttl=50)
    assert first.revision == 1
    assert updated.stored is True
    assert updated.replaced is True
    assert updated.revision == 2
    assert updated.updated_at == 15.0
    assert updated.expires_at == 65.0
    assert updated.diagnostics == (
        "stored:locale:revision:2",
        "replaced:true",
    )
    assert store.get_preference("s-1", "locale").value == "fr-FR"
    clock.advance(20.0)
    live = store.get_preference("s-1", "locale")
    assert live.found is True and live.revision == 2


def test_expiration_boundary_get_and_snapshot_lazy_purge():
    clock = TestClock(0.0)
    store = PreferenceMemoryStore(clock, ttl=10)
    store.set_preference("s-1", "short", 1, ttl=5)
    store.set_preference("s-1", "long", 2, ttl=10)
    clock.advance(5.0)
    expired = store.get_preference("s-1", "short")
    assert expired.found is False
    assert expired.expired is True
    assert expired.value is None
    assert expired.reason == "expired"
    assert store.get_preference("s-1", "short").reason == "not_found"
    clock.advance(5.0)
    snapshot = store.preference_snapshot("s-1")
    assert snapshot.total == 0
    assert snapshot.expired_removed == 1
    assert snapshot.preferences == ()
    assert store.preference_snapshot("missing").preferences == ()


def test_snapshot_sorted_keys_and_detached_values():
    clock = TestClock()
    store = PreferenceMemoryStore(clock, ttl=60)
    store.set_preference("s-1", "zeta", {"items": [1, 2]})
    store.set_preference("s-1", "alpha", None)
    store.set_preference("s-1", "middle", [True, False])
    store.set_preference("s-2", "other", "session")
    snapshot = store.preference_snapshot("s-1")
    assert [item.key for item in snapshot.preferences] == [
        "alpha",
        "middle",
        "zeta",
    ]
    assert snapshot.total == 3
    assert snapshot.expired_removed == 0
    assert snapshot.preferences[0].value is None
    assert snapshot.preferences[1].value == [True, False]
    snapshot.preferences[2].value["items"].append(3)
    fresh = store.preference_snapshot("s-1")
    assert fresh.preferences[2].value == {"items": [1, 2]}
    assert store.preference_snapshot("s-2").total == 1


def test_clear_live_expired_missing_and_session_cleanup():
    clock = TestClock()
    store = PreferenceMemoryStore(clock, ttl=5)
    store.set_preference("s-1", "tone", "concise")
    store.set_preference("s-1", "short", "yes", ttl=1)
    store.set_preference("s-2", "tone", "friendly")
    clock.advance(2.0)
    live = store.clear_preference("s-1", "tone")
    assert (live.cleared, live.expired, live.reason) == (True, False, "")
    expired = store.clear_preference("s-1", "short")
    assert (expired.cleared, expired.expired, expired.reason) == (
        False,
        True,
        "expired",
    )
    missing = store.clear_preference("s-1", "short")
    assert (missing.cleared, missing.expired, missing.reason) == (
        False,
        False,
        "not_found",
    )
    assert store.get_preference("s-2", "tone").value == "friendly"


def test_capacity_evicts_least_recently_updated_with_key_tiebreak():
    clock = TestClock(0.0)
    store = PreferenceMemoryStore(clock, ttl=100, max_preferences=2)
    store.set_preference("s-1", "beta", 1)
    store.set_preference("s-1", "alpha", 2)
    clock.advance(1.0)
    store.set_preference("s-1", "beta", 3)
    clock.advance(1.0)
    result = store.set_preference("s-1", "gamma", 4)
    assert result.evicted_keys == ("alpha",)
    assert store.get_preference("s-1", "alpha").reason == "not_found"
    assert store.get_preference("s-1", "beta").value == 3
    assert store.get_preference("s-1", "gamma").value == 4
    tie_store = PreferenceMemoryStore(clock, ttl=100, max_preferences=2)
    tie_store.set_preference("s-1", "zeta", 1)
    tie_store.set_preference("s-1", "alpha", 2)
    tied = tie_store.set_preference("s-1", "middle", 3)
    assert tied.evicted_keys == ("alpha",)
    other = store.set_preference("s-2", "alpha", 9)
    assert other.evicted_keys == ()
    temp = PreferenceMemoryStore(clock, ttl=100, max_preferences=2)
    temp.set_preference("s-1", "expiring", 1, ttl=1)
    temp.set_preference("s-1", "kept", 2)
    clock.advance(1.0)
    replaced = temp.set_preference("s-1", "fresh", 3)
    assert replaced.expired_removed == 1
    assert replaced.evicted_keys == ()


def test_sensitive_key_or_value_refused_before_clock_read():
    calls = []

    def clock():
        calls.append(1)
        return 0.0

    store = PreferenceMemoryStore(clock)
    key_refused = store.set_preference("s-1", "api_key", "abc")
    assert key_refused.stored is False
    assert key_refused.revision == 0
    assert key_refused.reason == "blocked_key:api_key"
    assert key_refused.diagnostics == ("refused:blocked_key:api_key",)
    nested = store.set_preference(
        "s-1", "profile", {"password": "sample-value", "safe": True}
    )
    assert nested.stored is False
    assert nested.reason == "blocked_key:password"
    text = store.set_preference("s-1", "note", "my token is abc")
    assert text.reason == "blocked_key:token"
    order = store.set_preference("s-1", "mixed", "secret token password")
    assert order.reason == "blocked_key:password"
    assert calls == []
    assert store.get_preference("s-1", "api_key").reason in {"expired", "not_found"}
    assert calls != []


def test_validation_for_keys_values_configuration_and_wrappers():
    clock = TestClock()
    store = PreferenceMemoryStore(clock, ttl=30, max_preferences=4)
    store.set_preference("kept", "tone", "calm")
    for bad_session in ("", "   ", "a\x00b", "x" * 129, None, 42):
        expected = TypeError if not isinstance(bad_session, str) else ValueError
        expect_error(expected, lambda v=bad_session: store.set_preference(v, "tone", "x"))
    for bad_key in ("", "   ", "1bad", "has space", "bad/slash", "x" * 65, "a\x00b"):
        expect_error(ValueError, lambda v=bad_key: store.set_preference("s", v, "x"))
    expect_error(TypeError, lambda: store.set_preference("s", None, "x"))
    for bad_value in (("tuple",), {1, 2}, b"bytes", object()):
        expect_error(TypeError, lambda v=bad_value: store.set_preference("s", "tone", v))
    expect_error(ValueError, lambda: store.set_preference("s", "tone", float("nan")))
    expect_error(ValueError, lambda: store.set_preference("s", "tone", "x" * 4097))
    expect_error(ValueError, lambda: store.set_preference("s", "tone", [1] * 257))
    expect_error(ValueError, lambda: store.set_preference("s", "tone", {str(i): i for i in range(257)}))
    expect_error(TypeError, lambda: store.set_preference("s", "tone", {1: "x"}))
    expect_error(ValueError, lambda: store.set_preference("s", "tone", {"": "x"}))
    deep = "leaf"
    for _ in range(5):
        deep = [deep]
    expect_error(ValueError, lambda: store.set_preference("s", "tone", deep))
    for bad_ttl in (0, -1, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad_ttl: store.set_preference("s", "tone", "x", ttl=v))
    for bad_ttl in (True, "5", []):
        expect_error(TypeError, lambda v=bad_ttl: store.set_preference("s", "tone", "x", ttl=v))
    for bad_cap in (0, -1, 100_001):
        expect_error(ValueError, lambda v=bad_cap: PreferenceMemoryStore(clock, max_preferences=v))
    for bad_cap in (True, 1.5, "2"):
        expect_error(TypeError, lambda v=bad_cap: PreferenceMemoryStore(clock, max_preferences=v))
    expect_error(TypeError, lambda: PreferenceMemoryStore("clock"))
    broken = PreferenceMemoryStore(lambda: "now")
    expect_error(TypeError, lambda: broken.preference_snapshot("s"))
    result = set_preference(store, "wrapped", "Tone", "brief", ttl=15)
    assert result.stored is True and result.key == "tone"
    assert get_preference(store, "wrapped", "tone").value == "brief"
    assert preference_snapshot(store, "wrapped").total == 1
    assert clear_preference(store, "wrapped", "tone").cleared is True
    assert preference_snapshot(store, "wrapped").total == 0
    for call in (
        lambda: set_preference(object(), "s", "tone", "x"),
        lambda: get_preference(object(), "s", "tone"),
        lambda: clear_preference(object(), "s", "tone"),
        lambda: preference_snapshot(object(), "s"),
    ):
        expect_error(TypeError, call)
    assert get_preference(store, "kept", "tone").value == "calm"
    assert store.ttl == 30.0 and store.max_preferences == 4


def test_default_ttl_and_boolean_values_are_preserved():
    clock = TestClock(5.0)
    store = PreferenceMemoryStore(clock)
    result = store.set_preference("s-1", "notifications", True)
    assert result.expires_at == 5.0 + 2_592_000.0
    assert store.get_preference("s-1", "notifications").value is True
    assert store.set_preference("s-1", "flagged", 1).stored is True
    assert store.get_preference("s-1", "flagged").value == 1
```

## Examples

### Preferences updated and inspected across a session

```python
class ExampleClock:
    def __init__(self, start=0.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


clock = ExampleClock(100.0)
store = PreferenceMemoryStore(clock, ttl=3600)
print(store.set_preference("pref-1", "reply.tone", "concise"))
print(store.set_preference("pref-1", "ui.theme", {"mode": "dark", "scale": 1.1}))
clock.advance(30)
print(store.set_preference("pref-1", "reply.tone", "friendly"))
print("tone:", store.get_preference("pref-1", "reply.tone"))
print("snapshot:", [(item.key, item.value) for item in store.preference_snapshot("pref-1").preferences])
```

### Sensitive refusal and bounded capacity

```python
clock = ExampleClock()
store = PreferenceMemoryStore(clock, ttl=600, max_preferences=2)
print("refused key:", store.set_preference("s-2", "api_key", "abc"))
print("refused value:", store.set_preference("s-2", "note", "token=abc"))
store.set_preference("s-2", "alpha", 1)
store.set_preference("s-2", "beta", 2)
clock.advance(1)
evicted = store.set_preference("s-2", "gamma", 3)
print("evicted:", evicted.evicted_keys)
print("live keys:", [item.key for item in store.preference_snapshot("s-2").preferences])
```

### Expiry, clearing, and snapshot cleanup

```python
clock = ExampleClock()
store = PreferenceMemoryStore(clock, ttl=10)
store.set_preference("s-3", "short", "soon", ttl=2)
store.set_preference("s-3", "long", "later", ttl=10)
clock.advance(3)
print("short:", store.get_preference("s-3", "short"))
snapshot = store.preference_snapshot("s-3")
print("expired removed:", snapshot.expired_removed, "total:", snapshot.total)
print("clear:", store.clear_preference("s-3", "long"))
print("empty snapshot:", store.preference_snapshot("s-3"))
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-preference-memory`, version `2.0.0`, four declared capabilities |
| Deterministic injected clock | Conformant | Every time-dependent operation reads only the supplied callable once |
| Session scoping | Conformant | All reads, writes, clears, snapshots, and capacity are per session |
| Canonical JSON storage | Conformant | Sorted compact serialization with fresh decoded copies on every read |
| TTL and lazy expiry | Conformant | Exact boundary, removal counts, and snapshot purge tests |
| Bounded retention | Conformant | Oldest-updated eviction with key tie-break and capacity tests |
| Revisioned writes | Conformant | New keys start at revision 1 and updates increment without reset |
| Sensitive-key blocking | Conformant | Key and nested JSON text scanned before clock read and mutation |
| Structured diagnostics | Conformant | Frozen result dataclasses with reason codes and diagnostics tuples |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid session or preference key | Raises `TypeError` or `ValueError` before mutation | Normalize key shape and pass a valid session id |
| Non-JSON value or tuple/set/bytes | Raises `TypeError`; stored state unchanged | Convert to JSON-compatible list or object |
| Non-finite float or oversized string/collection/depth | Raises `ValueError`; stored state unchanged | Reduce value size or remove NaN/infinity |
| Sensitive substring in key or canonical value text | Returns `stored=False` with `blocked_key:<key>`; clock not read | Remove sensitive fields before storing |
| New key arrives at `max_preferences` | Least recently updated key evicted, tie broken by key name | Raise capacity or clear unused preferences |
| Read targets expired preference | Record removed lazily; returns `found=False, expired=True` | Treat as unset and use a default |
| Clear targets missing key | Returns `cleared=False, expired=False, reason="not_found"` | No action required |
| Clock not callable or returns non-finite value | Raises `TypeError` or `ValueError` without mutation | Fix the clock source and retry |
| Caller mutates returned value or snapshot item value | Stored canonical JSON is unaffected; next read returns clean copy | No action required |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `PreferenceMemoryStore(clock, ttl=None, max_preferences=128)` | Configured store instance |
| `set_preference` | `store.set_preference(session_id, key, value, ttl=None)` | `SetPreferenceResult` |
| `get_preference` | `store.get_preference(session_id, key)` | `GetPreferenceResult` |
| `clear_preference` | `store.clear_preference(session_id, key)` | `ClearPreferenceResult` |
| `preference_snapshot` | `store.preference_snapshot(session_id)` | `PreferenceSnapshot` |
| Module wrappers | `set_preference`, `get_preference`, `clear_preference`, `preference_snapshot` | Same result types with store validation |

## Related Modules

- [Session Memory](./memory.mam) â€” durable session-scoped conversation memory
- [Working Memory Buffer](./working-memory.mam) â€” short-lived bounded turn buffer
- [Episodic Memory Log](./episodic-memory.mam) â€” append-only event timeline
- [Semantic Fact Memory](./fact-memory.mam) â€” confidence-aware fact assertions
- [Memory System](../system.mam) â€” composition root for this example folder
- [Memory Template](../../../templates/memory/memory.mam) â€” canonical memory pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Memory templates](../../../templates/memory/)
- [Support Triage Agent](../agent/agent.mam)
