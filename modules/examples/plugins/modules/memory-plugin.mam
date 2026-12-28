---
# MAM Metadata
id: memory-plugin
name: Memory Plugin
version: 2.0.0
type: plugin

author: MAM Examples

description: >
  Registers in-memory Redis-style, PostgreSQL-style, and plain memory backends
  with namespaces, injected clock, TTL expiration, LRU, LFU, FIFO and
  no-eviction policies, canonical serialization, statistics, and permission
  checks.

license: MIT

runtime:
  language: typescript
  version: ">=5.0"

tags:
  - plugin
  - memory
  - redis
  - postgresql
  - cache
  - example

dependencies: []

capabilities:
  - store
  - retrieve
  - expire

permissions:
  filesystem:
    - read
  memory:
    - read
    - write
---

# Memory Plugin

## Purpose

Plugins often need short-lived state between document sections. This plugin
provides deterministic in-memory storage semantics for three declared backends:
`memory` for general process state, `redis` for cache-style storage with bounds,
and `postgres` for durable-style storage that refuses eviction. No real Redis
server or PostgreSQL database is contacted; every backend is an emulated data
structure inside the plugin instance.

Each backend has a maximum entry count, optional default TTL, eviction policy,
and persistence flag. Entries are partitioned by backend and namespace, keys are
stored as canonical JSON payloads, and every operation reads an injected clock.
Tests advance a `LogicalClock` instead of sleeping, so expiration, TTL
remaining, and eviction order are fully reproducible.

All operations enforce the plugin's declared permissions. Storing requires
`memory.write`, reading requires `memory.read`, expiration requires both,
statistics and snapshots require `memory.read`, and registering a backend
descriptor requires `filesystem.read`. Missing grants raise
`permission_denied`; malformed grant collections raise `invalid_grants`.
No capability performs network, filesystem, process, or environment access.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| key | string | Yes | - | Entry key matching `[A-Za-z0-9][A-Za-z0-9._:-]*` |
| value | any | Yes | - | JSON-serializable value for storage |
| backend | string | No | `memory` | Registered backend name |
| namespace | string | No | `default` | Logical partition within a backend |
| ttl | number or null | No | backend default | Time to live in clock units; `None` clears or omits expiry |
| default | any | No | `None` | Value returned by `retrieve` when a key is missing |
| grants | list or string | No | `[]` | Permission tokens held by the caller |
| name | string | Yes | - | Backend name for registration |
| max_entries | int | Yes | - | Positive entry bound for a registered backend |
| eviction_policy | string | No | `lru` | `lru`, `lfu`, `fifo`, or `noeviction` |
| default_ttl | number or null | No | `None` | Default TTL applied by a registered backend |
| persistent | boolean | No | `False` | Declares durable-style retention semantics |
| clock | callable | No | `LogicalClock()` | Injected callable returning finite numeric time |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| stored | boolean | `true` after a successful store operation |
| found | boolean | Whether a live entry exists for the key |
| value | any | Deserialized value copy from `retrieve` |
| evicted | list | Keys evicted to make room during a store |
| overwritten | boolean | Whether store replaced an existing live entry |
| expires_at | number or null | Absolute expiry time in injected clock units |
| ttl_remaining | number or null | Remaining lifetime at the operation time |
| expired | boolean | Whether an entry was expired by an expire call |
| removed | boolean | Whether an expire call deleted the entry |
| entries | int | Live entry count in the requested scope |
| bytes | int | Total UTF-8 payload bytes in the requested scope |
| stats | object | Operation counters and scope summaries |
| snapshot | string | Canonical JSON snapshot of live entries |
| checksum | string | `sha256:` digest of a snapshot string |
| status | string | `registered` after backend registration |

## Capabilities

### store

Validate permissions, backend, key, namespace, TTL, and JSON serialization
before mutating state. Purge expired entries in the target namespace, make room
under the backend's eviction policy when inserting a new key, write the entry
with timestamps from the injected clock, and return metadata including evicted
keys, overwrite flag, expiry, digest, and namespace size.

### retrieve

Validate permissions, backend, key, and namespace, purge expired entries, and
return the stored value. Missing or expired keys return `found: false` with the
caller's `default`. Live entries increment access counters and last-access time
and report created, updated, expiry, remaining TTL, and access count. Returned
values are fresh deserialized copies and never alias internal state.

### expire

Apply, change, or clear a time to live on an existing entry. Requires both
`memory.read` and `memory.write`. A positive TTL sets `expires_at` from the
injected clock, `None` clears expiry, and zero expires immediately by removing
the entry. Missing keys return `found: false` without raising. Already expired
entries are removed and reported as expired.

## Backend Registry and Namespaces

Built-in backends are `memory` (1024 entries, LRU, non-persistent), `redis`
(256 entries, LRU, non-persistent cache semantics), and `postgres` (512
entries, `noeviction`, persistent flag). Backends are registered by name via
`register_backend`, gated by `filesystem.read`, with unique matching names
`^[a-z][a-z0-9-]*$`. Duplicate names raise `duplicate_backend`; invalid bounds,
TTLs, policies, or descriptions raise `invalid_backend`.

Storage is keyed by `(backend, namespace)` pairs. Namespaces match
`^[A-Za-z0-9][A-Za-z0-9._-]*$` and are isolated from each other even within the
same backend. Custom backends share the same emulated implementation and never
open connections.

## TTL, Eviction, and Serialization

TTL values must be finite numbers, never booleans. Store TTL must be greater
than zero; expire TTL must be zero or greater, or `None` to clear. An entry is
expired when `expires_at is not None and expires_at <= now`. Expired entries are
purged lazily at the start of store, retrieve, expire, stats, and snapshot
operations in the affected namespace and counted in `expirations`.

Eviction runs only when inserting a new key would exceed `max_entries` after
expired entries are purged. `lru` evicts the smallest
`(last_accessed_at, sequence, key)`; `lfu` evicts the smallest
`(access_count, last_accessed_at, sequence, key)`; `fifo` evicts the smallest
`(sequence, key)`; `noeviction` raises `backend_full` instead. Overwriting an
existing key never triggers eviction. Evictions are reported in the store
result and counted globally.

Values serialize with `json.dumps(sort_keys=True, separators=(",", ":"),
ensure_ascii=False, allow_nan=False)`. Non-JSON values, non-finite floats, and
mixed unsortable keys raise `serialization_error`. Payloads larger than 65,536
UTF-8 bytes raise `value_too_large` before any mutation, so a failed store never
evicts or overwrites entries. Deserialization errors raise
`serialization_error`.

## Rules

- Permissions are checked before argument validation or state changes:
  store needs `memory.write`; retrieve needs `memory.read`; expire needs both;
  stats and snapshot need `memory.read`; backend registration needs
  `filesystem.read`.
- Grants accept a token string, a collection of strings, or a mapping with a
  `grants` key. Wildcards `memory.*`, `filesystem.*`, and `*` are honored.
- Keys must be strings of 1 to 200 characters matching
  `[A-Za-z0-9][A-Za-z0-9._:-]*`; invalid keys raise `invalid_key`.
- Namespaces must be strings matching `[A-Za-z0-9][A-Za-z0-9._-]*`; invalid
  namespaces raise `invalid_namespace`.
- Unknown backends raise `unknown_backend`; they are never auto-created.
- Serialization and size checks occur before expiry purging, eviction, or
  writes, keeping mutating operations atomic with respect to bad input.
- Timestamps come solely from the injected clock; each operation reads the
  clock at most once after validation. Non-numeric, non-finite, or boolean
  clock readings raise `invalid_clock`.
- Store increments `stores`; replacing a live key also increments `overwrites`.
- Retrieve increments `retrieves` and either `hits` or `misses`. A hit updates
  `access_count` and `last_accessed_at` before returning a copy.
- Expire with `ttl=0` or on an already-expired entry removes it and increments
  `expirations`. Clearing expiry does not alter the value or timestamps.
- Stats and snapshot purge expired entries in scope first so reported counts
  and bytes describe live data only.
- Snapshots serialize entries sorted by key with canonical JSON and SHA-256
  checksums; identical state, clock, and scope yield identical snapshots.
- All operations are pure with respect to the outside world: no network, disk,
  threads, real time, or random sources are used.

## Workflow

```mermaid
flowchart TD
    A[Operation call] --> B{grants contain required permissions}
    B -->|no| X[raise permission_denied or invalid_grants]
    B -->|yes| C[validate backend key namespace ttl grants]
    C --> D{store serializes value}
    D -->|error| Y[raise serialization_error or value_too_large]
    D -->|ok| E[read injected clock once]
    E --> F[purge expired entries in scope]
    F --> G{store inserting new key at capacity}
    G -->|noeviction| Z[raise backend_full]
    G -->|evictable| H[evict victim and count eviction]
    G -->|space available| I[write canonical entry]
    H --> I
    I --> J[update counters and return metadata]
    B -->|read path| K[purge expired and lookup key]
    K --> L{live entry found}
    L -->|no| M[increment miss and return found false]
    L -->|yes| N[update access counters and return decoded copy]
```

## Python

```python
from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

PLUGIN_ID = "memory-plugin"
PLUGIN_CAPABILITIES = ("store", "retrieve", "expire")
WRITE_PERMISSION = "memory.write"
READ_PERMISSION = "memory.read"
CONFIG_PERMISSION = "filesystem.read"
MAX_VALUE_BYTES = 65536
EVICTION_POLICIES = ("lru", "lfu", "fifo", "noeviction")

BACKEND_NAME_RE = re.compile(r"^[a-z][a-z0-9-]*$")
NAMESPACE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
KEY_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]*$")


class MemoryPluginError(ValueError):
    """Structured memory plugin error with stable code and details."""

    def __init__(self, code: str, message: str, *, field: Optional[str] = None,
                 details: Optional[Dict[str, Any]] = None) -> None:
        self.code, self.message, self.field = code, message, field
        self.details = dict(details or {})
        super().__init__(f"{code}: {message}")

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "field": self.field,
                "details": dict(self.details)}


class LogicalClock:
    """Deterministic injectable clock with explicit advancement."""

    def __init__(self, start: float = 0.0) -> None:
        self._now = self._validate(start, "start")

    @staticmethod
    def _validate(value: Any, field: str) -> float:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise MemoryPluginError("invalid_clock", f"{field} must be a finite number", field=field)
        return float(value)

    def __call__(self) -> float:
        return self._now

    def advance(self, seconds: float) -> float:
        step = self._validate(seconds, "seconds")
        if step < 0:
            raise MemoryPluginError("invalid_clock", "clock cannot move backwards", field="seconds")
        self._now += step
        return self._now

    def set(self, value: float) -> float:
        self._now = self._validate(value, "value")
        return self._now


@dataclass(frozen=True)
class BackendSpec:
    """Immutable backend descriptor with capacity and policy."""

    name: str
    max_entries: int
    default_ttl: Optional[float]
    eviction_policy: str
    persistent: bool
    description: str

    def to_dict(self) -> Dict[str, Any]:
        return {"name": self.name, "max_entries": self.max_entries,
                "default_ttl": self.default_ttl, "eviction_policy": self.eviction_policy,
                "persistent": self.persistent, "description": self.description}


@dataclass
class Entry:
    """Mutable stored entry; returned to callers only through copies."""

    key: str
    payload: str
    created_at: float
    updated_at: float
    expires_at: Optional[float]
    access_count: int
    last_accessed_at: float
    sequence: int


def _require_finite(value: Any, field: str, code: str, *, minimum: float, strict: bool) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise MemoryPluginError(code, f"{field} must be a finite number", field=field)
    number = float(value)
    if (strict and number <= minimum) or (not strict and number < minimum):
        comparator = ">" if strict else ">="
        raise MemoryPluginError(code, f"{field} must be {comparator} {minimum}", field=field)
    return number


def serialize_value(value: Any, *, max_bytes: int = MAX_VALUE_BYTES) -> str:
    """Serialize a value to canonical JSON within the byte budget."""
    try:
        payload = json.dumps(value, sort_keys=True, separators=(",", ":"),
                             ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as error:
        raise MemoryPluginError("serialization_error",
                                f"value is not canonically serializable: {error}", field="value")
    if len(payload.encode("utf-8")) > max_bytes:
        raise MemoryPluginError("value_too_large",
                                f"serialized value exceeds {max_bytes} bytes", field="value",
                                details={"max_bytes": max_bytes})
    return payload


def deserialize_value(payload: str) -> Any:
    """Decode a stored canonical JSON payload."""
    if not isinstance(payload, str):
        raise MemoryPluginError("serialization_error", "payload must be a string", field="payload")
    try:
        return json.loads(payload)
    except (json.JSONDecodeError, ValueError) as error:
        raise MemoryPluginError("serialization_error", f"invalid stored payload: {error}", field="payload")


def normalize_grants(grants: Any) -> Tuple[str, ...]:
    """Normalize grant tokens from a string, collection, or context mapping."""
    if grants is None:
        return ()
    if isinstance(grants, Mapping):
        grants = grants.get("grants", ())
    if isinstance(grants, str):
        grants = [grants]
    if isinstance(grants, (bytes, bytearray)) or not isinstance(grants, (list, tuple, set, frozenset)):
        raise MemoryPluginError("invalid_grants", "grants must be a token or collection of tokens", field="grants")
    tokens: List[str] = []
    for token in grants:
        if not isinstance(token, str) or not token.strip():
            raise MemoryPluginError("invalid_grants", "each grant must be a non-empty string", field="grants")
        tokens.append(token.strip())
    return tuple(sorted(set(tokens)))


def has_permission(grants: Any, permission: str) -> bool:
    """Return True when grants contain permission or an applicable wildcard."""
    tokens = normalize_grants(grants)
    if permission in tokens or "*" in tokens:
        return True
    if "." in permission:
        namespace = permission.split(".", 1)[0]
        return namespace + ".*" in tokens
    return False


def require_permissions(grants: Any, permissions: Sequence[str]) -> List[str]:
    """Validate grants and raise permission_denied when any permission is missing."""
    tokens = list(normalize_grants(grants))
    missing = [permission for permission in permissions if not has_permission(tokens, permission)]
    if missing:
        raise MemoryPluginError("permission_denied",
                                f"missing required permission(s): {', '.join(missing)}", field="grants",
                                details={"required": list(permissions), "missing": missing, "granted": tokens})
    return tokens


def _validate_key(key: Any) -> str:
    if not isinstance(key, str) or not 1 <= len(key) <= 200 or not KEY_RE.fullmatch(key):
        raise MemoryPluginError("invalid_key",
                                "key must be 1 to 200 characters matching [A-Za-z0-9][A-Za-z0-9._:-]*",
                                field="key")
    return key


def _validate_namespace(namespace: Any) -> str:
    if not isinstance(namespace, str) or not 1 <= len(namespace) <= 100 or not NAMESPACE_RE.fullmatch(namespace):
        raise MemoryPluginError("invalid_namespace",
                                "namespace must match [A-Za-z0-9][A-Za-z0-9._-]*", field="namespace")
    return namespace


def _validate_backend_spec(name: Any, max_entries: Any, default_ttl: Any,
                           eviction_policy: Any, persistent: Any, description: Any) -> BackendSpec:
    if not isinstance(name, str) or not BACKEND_NAME_RE.fullmatch(name):
        raise MemoryPluginError("invalid_backend", "backend name must match [a-z][a-z0-9-]*", field="name")
    if isinstance(max_entries, bool) or not isinstance(max_entries, int) or not 1 <= max_entries <= 100000:
        raise MemoryPluginError("invalid_backend", "max_entries must be an integer in [1, 100000]", field="max_entries")
    clean_ttl = None if default_ttl is None else _require_finite(default_ttl, "default_ttl", "invalid_backend", minimum=0.0, strict=True)
    if eviction_policy not in EVICTION_POLICIES:
        raise MemoryPluginError("invalid_backend", f"eviction_policy must be one of {EVICTION_POLICIES}", field="eviction_policy")
    if not isinstance(persistent, bool):
        raise MemoryPluginError("invalid_backend", "persistent must be a boolean", field="persistent")
    if not isinstance(description, str) or len(description) > 200 or any(ord(ch) < 32 for ch in description):
        raise MemoryPluginError("invalid_backend", "description must be one printable line up to 200 characters", field="description")
    return BackendSpec(name, max_entries, clean_ttl, eviction_policy, persistent, description.strip())


class MemoryPlugin:
    """Deterministic in-memory backend registry with TTL and permissions."""

    def __init__(self, clock: Optional[Callable[[], float]] = None) -> None:
        self._clock = LogicalClock() if clock is None else clock
        self._backends: Dict[str, BackendSpec] = {}
        self._stores: Dict[Tuple[str, str], Dict[str, Entry]] = {}
        self._sequence = 0
        self._counters = {"stores": 0, "overwrites": 0, "retrieves": 0, "hits": 0,
                          "misses": 0, "evictions": 0, "expirations": 0, "expire_calls": 0}
        self._register_spec(BackendSpec("memory", 1024, None, "lru", False, "In-process deterministic memory backend"))
        self._register_spec(BackendSpec("redis", 256, None, "lru", False, "Emulated Redis-style cache backend"))
        self._register_spec(BackendSpec("postgres", 512, None, "noeviction", True, "Emulated PostgreSQL-style durable backend"))

    def _register_spec(self, spec: BackendSpec) -> None:
        self._backends[spec.name] = spec

    def _now(self) -> float:
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise MemoryPluginError("invalid_clock", "clock must return a finite number", field="clock")
        return float(value)

    def _spec(self, backend: Any) -> BackendSpec:
        if not isinstance(backend, str) or backend not in self._backends:
            raise MemoryPluginError("unknown_backend", f"backend is not registered: {backend!r}", field="backend")
        return self._backends[backend]

    def _entries(self, backend: str, namespace: str) -> Dict[str, Entry]:
        return self._stores.setdefault((backend, namespace), {})

    def _purge(self, backend: str, namespace: str, now: float) -> List[str]:
        entries = self._stores.get((backend, namespace))
        if not entries:
            return []
        expired = sorted(key for key, entry in entries.items()
                         if entry.expires_at is not None and entry.expires_at <= now)
        for key in expired:
            entries.pop(key, None)
        self._counters["expirations"] += len(expired)
        return expired

    def _evict_one(self, spec: BackendSpec, entries: Dict[str, Entry]) -> Optional[str]:
        if not entries or spec.eviction_policy == "noeviction":
            return None
        if spec.eviction_policy == "lru":
            victim = min(entries.values(), key=lambda item: (item.last_accessed_at, item.sequence, item.key))
        elif spec.eviction_policy == "lfu":
            victim = min(entries.values(), key=lambda item: (item.access_count, item.last_accessed_at, item.sequence, item.key))
        else:
            victim = min(entries.values(), key=lambda item: (item.sequence, item.key))
        entries.pop(victim.key, None)
        self._counters["evictions"] += 1
        return victim.key

    def register_backend(self, name: str, *, max_entries: int = 256, default_ttl: Optional[float] = None,
                         eviction_policy: str = "lru", persistent: bool = False,
                         description: str = "", grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (CONFIG_PERMISSION,))
        if not isinstance(name, str) or name in self._backends:
            if isinstance(name, str) and name in self._backends:
                raise MemoryPluginError("duplicate_backend", f"backend already registered: {name!r}", field="name")
            raise MemoryPluginError("invalid_backend", "backend name must match [a-z][a-z0-9-]*", field="name")
        spec = _validate_backend_spec(name, max_entries, default_ttl, eviction_policy, persistent, description)
        self._register_spec(spec)
        return {"status": "registered", "backend": spec.to_dict(), "backend_count": len(self._backends)}

    def list_backends(self) -> List[Dict[str, Any]]:
        return [self._backends[name].to_dict() for name in sorted(self._backends)]

    def store(self, key: str, value: Any, *, backend: str = "memory", namespace: str = "default",
              ttl: Optional[float] = None, grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (WRITE_PERMISSION,))
        spec = self._spec(backend)
        key = _validate_key(key)
        namespace = _validate_namespace(namespace)
        explicit_ttl = None if ttl is None else _require_finite(ttl, "ttl", "invalid_ttl", minimum=0.0, strict=True)
        effective_ttl = explicit_ttl if explicit_ttl is not None else spec.default_ttl
        payload = serialize_value(value)
        now = self._now()
        entries = self._entries(spec.name, namespace)
        self._purge(spec.name, namespace, now)
        evicted: List[str] = []
        overwritten = key in entries
        if not overwritten:
            while len(entries) >= spec.max_entries:
                victim = self._evict_one(spec, entries)
                if victim is None:
                    raise MemoryPluginError("backend_full",
                                            f"backend {spec.name!r} is full under noeviction",
                                            field="backend", details={"max_entries": spec.max_entries})
                evicted.append(victim)
        self._sequence += 1
        created_at = entries[key].created_at if overwritten else now
        expires_at = None if effective_ttl is None else now + effective_ttl
        entries[key] = Entry(key=key, payload=payload, created_at=created_at, updated_at=now,
                             expires_at=expires_at, access_count=0, last_accessed_at=now,
                             sequence=self._sequence)
        self._counters["stores"] += 1
        if overwritten:
            self._counters["overwrites"] += 1
        return {"stored": True, "backend": spec.name, "namespace": namespace, "key": key,
                "ttl": effective_ttl, "expires_at": expires_at, "evicted": evicted,
                "overwritten": overwritten, "bytes": len(payload.encode("utf-8")),
                "digest": "sha256:" + hashlib.sha256(payload.encode("utf-8")).hexdigest(),
                "namespace_size": len(entries), "backend_size": len(entries)}

    def retrieve(self, key: str, *, backend: str = "memory", namespace: str = "default",
                 default: Any = None, grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (READ_PERMISSION,))
        spec = self._spec(backend)
        key = _validate_key(key)
        namespace = _validate_namespace(namespace)
        now = self._now()
        self._purge(spec.name, namespace, now)
        entries = self._entries(spec.name, namespace)
        entry = entries.get(key)
        self._counters["retrieves"] += 1
        if entry is None:
            self._counters["misses"] += 1
            return {"found": False, "value": default, "backend": spec.name, "namespace": namespace,
                    "key": key, "created_at": None, "updated_at": None, "expires_at": None,
                    "ttl_remaining": None, "access_count": 0}
        entry.access_count += 1
        entry.last_accessed_at = now
        self._counters["hits"] += 1
        remaining = None if entry.expires_at is None else entry.expires_at - now
        return {"found": True, "value": deserialize_value(entry.payload), "backend": spec.name,
                "namespace": namespace, "key": key, "created_at": entry.created_at,
                "updated_at": entry.updated_at, "expires_at": entry.expires_at,
                "ttl_remaining": remaining, "access_count": entry.access_count}

    def expire(self, key: str, ttl: Optional[float] = None, *, backend: str = "memory",
               namespace: str = "default", grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (READ_PERMISSION, WRITE_PERMISSION))
        spec = self._spec(backend)
        key = _validate_key(key)
        namespace = _validate_namespace(namespace)
        clean_ttl = None if ttl is None else _require_finite(ttl, "ttl", "invalid_ttl", minimum=0.0, strict=False)
        now = self._now()
        entries = self._stores.get((spec.name, namespace), {})
        entry = entries.get(key)
        self._counters["expire_calls"] += 1
        if entry is None:
            return {"backend": spec.name, "namespace": namespace, "key": key, "found": False,
                    "expired": False, "removed": False, "expires_at": None, "ttl": clean_ttl}
        if entry.expires_at is not None and entry.expires_at <= now:
            entries.pop(key, None)
            self._counters["expirations"] += 1
            return {"backend": spec.name, "namespace": namespace, "key": key, "found": False,
                    "expired": True, "removed": True, "expires_at": None, "ttl": clean_ttl}
        if clean_ttl == 0:
            entries.pop(key, None)
            self._counters["expirations"] += 1
            return {"backend": spec.name, "namespace": namespace, "key": key, "found": True,
                    "expired": True, "removed": True, "expires_at": now, "ttl": clean_ttl}
        if clean_ttl is None:
            entry.expires_at = None
            return {"backend": spec.name, "namespace": namespace, "key": key, "found": True,
                    "expired": False, "removed": False, "expires_at": None, "ttl": None}
        entry.expires_at = now + clean_ttl
        return {"backend": spec.name, "namespace": namespace, "key": key, "found": True,
                "expired": False, "removed": False, "expires_at": entry.expires_at, "ttl": clean_ttl}

    def stats(self, *, backend: Optional[str] = None, namespace: Optional[str] = None,
              grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (READ_PERMISSION,))
        if backend is not None:
            spec = self._spec(backend)
            backend_names = [spec.name]
        else:
            backend_names = sorted(self._backends)
        if namespace is not None:
            if backend is None:
                raise MemoryPluginError("invalid_scope", "namespace filter requires a backend", field="namespace")
            namespace = _validate_namespace(namespace)
        now = self._now()
        summaries: List[Dict[str, Any]] = []
        for name in backend_names:
            names = [namespace] if namespace is not None else sorted(
                ns for (b, ns) in self._stores if b == name)
            for ns in names:
                self._purge(name, ns, now)
                entries = self._stores.get((name, ns), {})
                summaries.append({"backend": name, "namespace": ns, "entries": len(entries),
                                  "bytes": sum(len(entry.payload.encode("utf-8")) for entry in entries.values())})
        summaries.sort(key=lambda item: (item["backend"], item["namespace"]))
        return {"backend": backend or "all", "namespace": namespace, "namespaces": summaries,
                "entries": sum(item["entries"] for item in summaries),
                "bytes": sum(item["bytes"] for item in summaries),
                "backends": [self._backends[name].to_dict() for name in backend_names],
                "stats": dict(self._counters)}

    def snapshot(self, *, backend: str = "memory", namespace: str = "default",
                 grants: Any = ()) -> Dict[str, Any]:
        require_permissions(grants, (READ_PERMISSION,))
        spec = self._spec(backend)
        namespace = _validate_namespace(namespace)
        now = self._now()
        self._purge(spec.name, namespace, now)
        entries = self._stores.get((spec.name, namespace), {})
        rows = [{"key": key, "value": deserialize_value(entries[key].payload),
                 "created_at": entries[key].created_at, "updated_at": entries[key].updated_at,
                 "expires_at": entries[key].expires_at, "access_count": entries[key].access_count}
                for key in sorted(entries)]
        document = {"backend": spec.name, "namespace": namespace, "captured_at": now, "entries": rows}
        snapshot = json.dumps(document, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
        return {"backend": spec.name, "namespace": namespace, "entry_count": len(rows),
                "snapshot": snapshot, "checksum": "sha256:" + hashlib.sha256(snapshot.encode("utf-8")).hexdigest()}


_DEFAULT_MEMORY = MemoryPlugin()


def default_plugin() -> MemoryPlugin:
    return _DEFAULT_MEMORY


def reset_default_plugin(clock: Optional[Callable[[], float]] = None) -> MemoryPlugin:
    global _DEFAULT_MEMORY
    _DEFAULT_MEMORY = MemoryPlugin(clock=clock)
    return _DEFAULT_MEMORY


def register_backend(name: str, *, max_entries: int = 256, default_ttl: Optional[float] = None,
                     eviction_policy: str = "lru", persistent: bool = False, description: str = "",
                     grants: Any = (), plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.register_backend(name, max_entries=max_entries, default_ttl=default_ttl,
                                   eviction_policy=eviction_policy, persistent=persistent,
                                   description=description, grants=grants)


def list_backends(plugin: Optional[MemoryPlugin] = None) -> List[Dict[str, Any]]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.list_backends()


def store(key: str = "greeting", value: Any = "hello", *, backend: str = "memory",
          namespace: str = "default", ttl: Optional[float] = None, grants: Any = (),
          plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.store(key, value, backend=backend, namespace=namespace, ttl=ttl, grants=grants)


def retrieve(key: str = "greeting", *, backend: str = "memory", namespace: str = "default",
             default: Any = None, grants: Any = (), plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.retrieve(key, backend=backend, namespace=namespace, default=default, grants=grants)


def expire(key: str = "greeting", ttl: Optional[float] = None, *, backend: str = "memory",
           namespace: str = "default", grants: Any = (), plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.expire(key, ttl, backend=backend, namespace=namespace, grants=grants)


def stats(*, backend: Optional[str] = None, namespace: Optional[str] = None, grants: Any = (),
          plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.stats(backend=backend, namespace=namespace, grants=grants)


def snapshot(*, backend: str = "memory", namespace: str = "default", grants: Any = (),
             plugin: Optional[MemoryPlugin] = None) -> Dict[str, Any]:
    target = _DEFAULT_MEMORY if plugin is None else plugin
    return target.snapshot(backend=backend, namespace=namespace, grants=grants)


store_value = store
retrieve_value = retrieve
```

## Tests

```python
ALL_GRANTS = ("filesystem.read", "memory.read", "memory.write")


def _expect_memory_error(code, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except MemoryPluginError as error:
        assert error.code == code, f"expected {code}, got {error.code}"
        assert isinstance(error.to_dict(), dict)
        return error
    raise AssertionError(f"expected MemoryPluginError {code}")


def test_serialization_roundtrip_and_rejection():
    value = {"z": [1, 2, 3], "a": {"nested": True, "none": None}}
    payload = serialize_value(value)
    assert payload == '{"a":{"nested":true,"none":null},"z":[1,2,3]}'
    assert deserialize_value(payload) == value
    _expect_memory_error("serialization_error", serialize_value, {1, 2, 3})
    _expect_memory_error("serialization_error", serialize_value, float("nan"))
    _expect_memory_error("serialization_error", serialize_value, b"bytes")
    _expect_memory_error("value_too_large", serialize_value, "x" * 65537)
    _expect_memory_error("serialization_error", deserialize_value, "{not json")
    _expect_memory_error("serialization_error", deserialize_value, 5)


def test_clock_and_grant_helpers():
    clock = LogicalClock(10)
    assert clock() == 10.0 and clock.advance(2.5) == 12.5 and clock() == 12.5
    assert clock.set(0) == 0.0
    _expect_memory_error("invalid_clock", clock.advance, -1)
    _expect_memory_error("invalid_clock", clock.set, True)
    _expect_memory_error("invalid_clock", LogicalClock, float("inf"))
    assert normalize_grants({"grants": ["memory.read", "memory.read", " memory.write "]}) == ("memory.read", "memory.write")
    assert normalize_grants(None) == ()
    _expect_memory_error("invalid_grants", normalize_grants, [1])
    _expect_memory_error("invalid_grants", normalize_grants, [""])
    assert has_permission("memory.write", "memory.write") is True
    assert has_permission(["memory.*"], "memory.read") is True
    assert has_permission(["*"], "filesystem.read") is True
    assert has_permission(["memory.read"], "memory.write") is False
    assert require_permissions(ALL_GRANTS, ("memory.read", "memory.write")) == sorted(ALL_GRANTS)


def test_store_retrieve_copy_and_namespaces():
    clock = LogicalClock()
    plugin = MemoryPlugin(clock=clock)
    stored = store("greeting", {"text": "hello", "tags": ["a"]}, grants=("memory.write",), plugin=plugin)
    assert stored["stored"] is True and stored["overwritten"] is False
    assert stored["expires_at"] is None and stored["evicted"] == [] and stored["namespace_size"] == 1
    assert stored["digest"].startswith("sha256:")
    got = retrieve("greeting", grants=("memory.*",), plugin=plugin)
    assert got["found"] is True and got["value"] == {"text": "hello", "tags": ["a"]}
    got["value"]["tags"].append("mutated")
    again = plugin.retrieve("greeting", grants=ALL_GRANTS)
    assert again["value"]["tags"] == ["a"] and again["access_count"] == 2
    assert plugin.retrieve("missing", default="fallback", grants=ALL_GRANTS) == {
        "found": False, "value": "fallback", "backend": "memory", "namespace": "default",
        "key": "missing", "created_at": None, "updated_at": None, "expires_at": None,
        "ttl_remaining": None, "access_count": 0}
    plugin.store("greeting", "other-ns", namespace="other", grants=ALL_GRANTS)
    plugin.store("greeting", "redis-value", backend="redis", grants=ALL_GRANTS)
    assert plugin.retrieve("greeting", grants=ALL_GRANTS)["value"] == {"text": "hello", "tags": ["a"]}
    assert plugin.retrieve("greeting", namespace="other", grants=ALL_GRANTS)["value"] == "other-ns"
    assert plugin.retrieve("greeting", backend="redis", grants=ALL_GRANTS)["value"] == "redis-value"
    assert [item["name"] for item in plugin.list_backends()] == ["memory", "postgres", "redis"]
    plugin.store("greeting", "replaced", grants=ALL_GRANTS)
    replaced = plugin.store("greeting", "final", grants=ALL_GRANTS)
    assert replaced["overwritten"] is True
    assert plugin.stats(grants=ALL_GRANTS)["stats"]["overwrites"] == 2


def test_validation_errors_and_atomicity():
    clock = LogicalClock()
    plugin = MemoryPlugin(clock=clock)
    _expect_memory_error("permission_denied", plugin.store, "k", 1, grants=())
    _expect_memory_error("permission_denied", plugin.store, "k", 1, grants=("memory.read",))
    _expect_memory_error("permission_denied", plugin.retrieve, "k", grants=("memory.write",))
    _expect_memory_error("permission_denied", plugin.expire, "k", 5, grants=("memory.write",))
    _expect_memory_error("permission_denied", plugin.stats, grants=("memory.write",))
    _expect_memory_error("unknown_backend", plugin.store, "k", 1, backend="mongo", grants=ALL_GRANTS)
    _expect_memory_error("invalid_key", plugin.store, "bad key", 1, grants=ALL_GRANTS)
    _expect_memory_error("invalid_key", plugin.store, "", 1, grants=ALL_GRANTS)
    _expect_memory_error("invalid_namespace", plugin.store, "k", 1, namespace="bad ns", grants=ALL_GRANTS)
    _expect_memory_error("invalid_ttl", plugin.store, "k", 1, ttl=0, grants=ALL_GRANTS)
    _expect_memory_error("invalid_ttl", plugin.store, "k", 1, ttl=-1, grants=ALL_GRANTS)
    _expect_memory_error("invalid_ttl", plugin.store, "k", 1, ttl=True, grants=ALL_GRANTS)
    _expect_memory_error("invalid_ttl", plugin.store, "k", 1, ttl=float("inf"), grants=ALL_GRANTS)
    plugin.store("stable", "value", grants=ALL_GRANTS)
    _expect_memory_error("serialization_error", plugin.store, "stable", {1, 2}, grants=ALL_GRANTS)
    _expect_memory_error("value_too_large", plugin.store, "stable", "x" * 65537, grants=ALL_GRANTS)
    assert plugin.retrieve("stable", grants=ALL_GRANTS)["value"] == "value"
    assert plugin.stats(grants=ALL_GRANTS)["entries"] == 1


def test_ttl_expiration_and_expire_capability():
    clock = LogicalClock(100)
    plugin = MemoryPlugin(clock=clock)
    stored = plugin.store("session", {"user": "ada"}, ttl=30, grants=ALL_GRANTS)
    assert stored["expires_at"] == 130.0 and stored["ttl"] == 30.0
    clock.advance(20)
    hit = plugin.retrieve("session", grants=ALL_GRANTS)
    assert hit["found"] is True and hit["ttl_remaining"] == 10.0
    changed = plugin.expire("session", 5, grants=ALL_GRANTS)
    assert changed == {"backend": "memory", "namespace": "default", "key": "session",
                       "found": True, "expired": False, "removed": False,
                       "expires_at": 125.0, "ttl": 5.0}
    clock.advance(5)
    miss = plugin.retrieve("session", grants=ALL_GRANTS)
    assert miss["found"] is False
    assert plugin.stats(grants=ALL_GRANTS)["stats"]["expirations"] == 1
    plugin.store("persisted", 1, ttl=10, grants=ALL_GRANTS)
    cleared = plugin.expire("persisted", None, grants=ALL_GRANTS)
    assert cleared["found"] is True and cleared["expires_at"] is None and cleared["ttl"] is None
    clock.advance(1000)
    assert plugin.retrieve("persisted", grants=ALL_GRANTS)["found"] is True
    plugin.store("immediate", 2, grants=ALL_GRANTS)
    gone = plugin.expire("immediate", 0, grants=ALL_GRANTS)
    assert gone["expired"] is True and gone["removed"] is True
    assert plugin.retrieve("immediate", grants=ALL_GRANTS)["found"] is False
    missing = plugin.expire("nope", 10, grants=ALL_GRANTS)
    assert missing["found"] is False and missing["removed"] is False
    _expect_memory_error("invalid_ttl", plugin.expire, "persisted", -2, grants=ALL_GRANTS)
    expired_entry = plugin.store("old", "x", ttl=1, grants=ALL_GRANTS)
    clock.advance(2)
    already = plugin.expire("old", 10, grants=ALL_GRANTS)
    assert already["found"] is False and already["expired"] is True and already["removed"] is True


def test_eviction_policies_and_capacity():
    clock = LogicalClock()
    plugin = MemoryPlugin(clock=clock)
    plugin.register_backend("lru", max_entries=2, eviction_policy="lru", grants=("filesystem.read",))
    plugin.register_backend("lfu", max_entries=2, eviction_policy="lfu", grants=("filesystem.read",))
    plugin.register_backend("fifo", max_entries=2, eviction_policy="fifo", grants=("filesystem.read",))
    plugin.register_backend("strict", max_entries=2, eviction_policy="noeviction", grants=("filesystem.read",))
    _expect_memory_error("permission_denied", plugin.register_backend, "denied", grants=("memory.write",))
    _expect_memory_error("duplicate_backend", plugin.register_backend, "lru", grants=("filesystem.read",))
    _expect_memory_error("invalid_backend", plugin.register_backend, "Bad", grants=("filesystem.read",))
    _expect_memory_error("invalid_backend", plugin.register_backend, "bad-policy", eviction_policy="random", grants=("filesystem.read",))

    plugin.store("a", 1, backend="lru", grants=ALL_GRANTS)
    plugin.store("b", 2, backend="lru", grants=ALL_GRANTS)
    clock.advance(1)
    plugin.retrieve("a", backend="lru", grants=ALL_GRANTS)
    clock.advance(1)
    evicted = plugin.store("c", 3, backend="lru", grants=ALL_GRANTS)
    assert evicted["evicted"] == ["b"] and evicted["namespace_size"] == 2
    assert plugin.retrieve("b", backend="lru", grants=ALL_GRANTS)["found"] is False

    plugin.store("a", 1, backend="lfu", grants=ALL_GRANTS)
    plugin.store("b", 2, backend="lfu", grants=ALL_GRANTS)
    plugin.retrieve("a", backend="lfu", grants=ALL_GRANTS)
    plugin.retrieve("a", backend="lfu", grants=ALL_GRANTS)
    assert plugin.store("c", 3, backend="lfu", grants=ALL_GRANTS)["evicted"] == ["b"]

    plugin.store("a", 1, backend="fifo", grants=ALL_GRANTS)
    plugin.store("b", 2, backend="fifo", grants=ALL_GRANTS)
    plugin.retrieve("a", backend="fifo", grants=ALL_GRANTS)
    assert plugin.store("c", 3, backend="fifo", grants=ALL_GRANTS)["evicted"] == ["a"]

    plugin.store("a", 1, backend="strict", grants=ALL_GRANTS)
    plugin.store("b", 2, backend="strict", grants=ALL_GRANTS)
    _expect_memory_error("backend_full", plugin.store, "c", 3, backend="strict", grants=ALL_GRANTS)
    assert plugin.retrieve("a", backend="strict", grants=ALL_GRANTS)["found"] is True
    assert plugin.store("a", 9, backend="strict", grants=ALL_GRANTS)["overwritten"] is True
    assert plugin.stats(backend="strict", grants=ALL_GRANTS)["entries"] == 2
    assert plugin.stats(grants=ALL_GRANTS)["stats"]["evictions"] == 3


def test_default_ttl_snapshot_stats_and_default_plugin():
    clock = LogicalClock(5)
    plugin = MemoryPlugin(clock=clock)
    plugin.register_backend("cached", max_entries=10, default_ttl=4, eviction_policy="lru",
                            persistent=True, description="Cache with default TTL",
                            grants=("filesystem.read",))
    plugin.store("k", {"n": 1}, backend="cached", grants=ALL_GRANTS)
    assert plugin.retrieve("k", backend="cached", grants=ALL_GRANTS)["ttl_remaining"] == 4.0
    clock.advance(4)
    assert plugin.retrieve("k", backend="cached", grants=ALL_GRANTS)["found"] is False
    snapshot = plugin.snapshot(backend="cached", grants=ALL_GRANTS)
    assert snapshot["entry_count"] == 0 and snapshot["checksum"].startswith("sha256:")
    plugin.store("a", [1, 2], backend="postgres", grants=ALL_GRANTS)
    plugin.store("b", "text", backend="postgres", grants=ALL_GRANTS)
    snap1 = plugin.snapshot(backend="postgres", grants=ALL_GRANTS)
    snap2 = plugin.snapshot(backend="postgres", grants=ALL_GRANTS)
    assert snap1 == snap2
    assert snap1["entry_count"] == 2
    parsed = json.loads(snap1["snapshot"])
    assert [row["key"] for row in parsed["entries"]] == ["a", "b"]
    assert snap1["checksum"] == "sha256:" + hashlib.sha256(snap1["snapshot"].encode("utf-8")).hexdigest()
    summary = plugin.stats(backend="postgres", grants=ALL_GRANTS)
    assert summary["entries"] == 2 and summary["stats"]["stores"] == 3
    _expect_memory_error("invalid_scope", plugin.stats, namespace="default", grants=ALL_GRANTS)
    plugin2 = reset_default_plugin(clock=LogicalClock())
    assert store("greeting", "hello", grants=("memory.write",))["stored"] is True
    assert retrieve_value("greeting", grants=("memory.read",))["value"] == "hello"
    assert expire("greeting", 60, grants=("memory.read", "memory.write"))["ttl"] == 60.0
    assert stats(grants=("memory.read",))["entries"] == 1
    assert [item["name"] for item in list_backends()] == ["memory", "postgres", "redis"]


def _run_plugin_tests():
    executed = []
    for name, value in sorted(list(globals().items())):
        if name.startswith("test_") and callable(value):
            value()
            executed.append(name)
    assert len(executed) >= 7
    return executed


_PASSED = _run_plugin_tests()
print(f"memory-plugin tests passed: {len(_PASSED)}")
```

## Examples

Use an injected `LogicalClock` with the built-in memory backend, then
demonstrate TTL expiry, eviction on a bounded backend, and a canonical snapshot.

```python
clock = LogicalClock(1000)
plugin = MemoryPlugin(clock=clock)
grants = ("memory.read", "memory.write")
print(store("greeting", {"text": "hello", "count": 2}, ttl=60, grants=grants, plugin=plugin)["stored"])
print(retrieve("greeting", grants=grants, plugin=plugin)["value"])
clock.advance(30)
print(expire("greeting", 10, grants=grants, plugin=plugin)["expires_at"])
clock.advance(10)
print(retrieve("greeting", default="expired", grants=grants, plugin=plugin)["value"])

plugin.register_backend("cache", max_entries=2, eviction_policy="lru", grants=("filesystem.read",))
plugin.store("a", 1, backend="cache", grants=grants)
plugin.store("b", 2, backend="cache", grants=grants)
clock.advance(1)
plugin.retrieve("a", backend="cache", grants=grants)
print(plugin.store("c", 3, backend="cache", grants=grants)["evicted"])

snap = snapshot(backend="cache", grants=grants, plugin=plugin)
print(snap["entry_count"], snap["checksum"][:19], len(snap["snapshot"]))
print(stats(backend="cache", grants=grants, plugin=plugin)["stats"])
```

The clock never advances by itself; calling `advance` moves TTLs forward. The
bounded `cache` backend keeps `a` and `c`, evicts `b`, and the snapshot captures
the live keys in sorted order with a matching SHA-256 checksum.

## Conformance

- Declares exactly `store`, `retrieve`, and `expire`, each backed by a public
  function with validation, permission checks, and structured errors.
- Preserves `id: memory-plugin`, `name: Memory Plugin`, `type: plugin`,
  `version: 2.0.0`, `license: MIT`, tags, and TypeScript runtime `>=5.0`.
- Provides built-in `memory`, `redis`, and `postgres` emulated backends plus
  custom registration; no real database or cache connections exist.
- Partitions state by backend and namespace and keeps returned values detached.
- Honors `memory.read`, `memory.write`, and `filesystem.read` grants with
  missing-permission errors and wildcard support.
- Uses only the injected clock; TTL remaining, expiry, and snapshots are
  deterministic across identical operation sequences.
- Implements LRU, LFU, FIFO, and no-eviction capacity behavior with explicit
  eviction reporting and `backend_full` errors.
- Serializes values canonically with size limits and rejects non-JSON values
  before mutating state.
- Exposes statistics and canonical snapshots with SHA-256 checksums and uses
  only the Python standard library with no external side effects.

## Failure Modes

| Failure | Code | Behavior |
|---------|------|----------|
| Missing permission grant | `permission_denied` | Operation rejected before mutation |
| Malformed grants | `invalid_grants` | Structured error raised |
| Unknown backend | `unknown_backend` | Structured error raised |
| Duplicate backend | `duplicate_backend` | Registration rejected |
| Invalid backend descriptor | `invalid_backend` | Registration rejected |
| Invalid key or namespace | `invalid_key`, `invalid_namespace` | Operation rejected |
| Invalid TTL value | `invalid_ttl` | Operation rejected before clock read |
| Non-JSON or non-finite value | `serialization_error` | Store rejected before mutation |
| Payload over 65,536 bytes | `value_too_large` | Store rejected before mutation |
| No-eviction backend full | `backend_full` | New key rejected, entries intact |
| Non-finite clock reading | `invalid_clock` | Operation rejected |

## Quick Reference

| Capability | Public Function | Key Result |
|------------|-----------------|------------|
| `store` | `store`, `store_value` | `stored`, `evicted`, `expires_at`, `digest` |
| `retrieve` | `retrieve`, `retrieve_value` | `found`, `value`, `ttl_remaining`, counters |
| `expire` | `expire` | `expired`, `removed`, `expires_at`, `ttl` |
| Backends | `register_backend`, `list_backends` | Descriptor and sorted backend list |
| Observability | `stats`, `snapshot` | Scope counts, counters, canonical snapshot |
| Clock | `LogicalClock` | `advance`, `set`, callable current time |

## Related Modules

- `runtime-plugin` uses memory backends for runtime capability caches.
- `export-plugin` can record export checksums in namespaced entries.
- `validation-plugin` can validate persisted snapshot structure.
- The composed `system` module wires all five plugins in dependency order.

## References

- MAM Plugin API documentation
- Redis expiration and eviction semantics
- PostgreSQL transaction and durability concepts
- Python 3.12 standard library documentation
