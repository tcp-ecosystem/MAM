---
# MAM Metadata
id: example-artifact-runtime
name: Artifact Store Runtime
version: 2.0.0
type: runtime

author: MAM Team

description: >
  An in-memory content-addressed artifact store. Artifacts are named by the
  SHA-256 digest of their bytes, validated against size, total-quota, media-type
  and metadata rules, retained for a TTL or indefinitely, garbage-collected by an
  injected clock, listed through a deterministic manifest and verified against
  silent in-memory tampering.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - runtime
  - artifact
  - store

dependencies: []

capabilities:
  - store_artifact
  - load_artifact
  - verify_artifact
  - artifact_manifest

permissions:
  filesystem:
    - read
---

# Artifact Store Runtime

## Purpose

An artifact is a named result: a report, a bundle, a diff or a serialized model
that something produced and something else needs to read later. Naming that
result by where it happened to be written makes it easy to overwrite the wrong
one; naming it by a digest of its own bytes makes identity and integrity the
same fact. This runtime implements that idea in memory over SHA-256.

The store owns bytes, media type, descriptive metadata, retention and a bounded
audit log. It enforces a per-artifact size cap and a total store quota, dedupes
identical content, refuses to silently rewrite metadata for an existing digest,
expires artifacts lazily through an injected clock and exposes a manifest sorted
by digest. Verification recomputes the hash of stored bytes and reports tamper
instead of trusting the key, while loading refuses corrupted content.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| store | object | Yes | A configured `ArtifactStore` instance |
| data | bytes or string | Yes | Payload to store; strings are UTF-8 encoded |
| media_type | string | No | Lowercase `type/subtype` media type, defaults to `application/octet-stream` |
| metadata | object | No | Flat mapping of metadata keys to scalar JSON-like values |
| retention_ms | integer | No | Positive TTL override; `None` uses the store default |
| digest | string | Yes | Lowercase 64-character hexadecimal SHA-256 digest |
| include_audit | boolean | No | Include the audit tail in `artifact_manifest`, defaults to `false` |
| audit_limit | integer | No | Trailing audit events to include, defaults to 20 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| store envelope | object | `created`, `deduplicated`, `digest`, `size`, media type, metadata, timestamps and totals |
| load envelope | object | `digest`, `data`, `size`, media type, metadata, `verified` and retention timestamps |
| verify envelope | object | `digest`, `valid`, `expected_digest`, `actual_digest`, `size` and `reason` |
| manifest | object | Store totals, sorted artifact summaries, counters and optional audit tail |
| garbage report | object | `reaped`, `reaped_count`, `freed_bytes`, remaining counts and `now_ms` |

## Capabilities

### store_artifact

Normalize bytes or a UTF-8 string, validate media type, metadata and retention,
sweep expired artifacts, and compute the SHA-256 digest. New content is stored
if it fits the per-artifact and total quota. Existing content with identical
media type, metadata and retention is deduplicated; differing attributes raise
`METADATA_CONFLICT` so an address never silently changes meaning.

### load_artifact

Recompute the digest of the stored bytes before returning them. A valid artifact
returns exact bytes plus its attributes; a tampered record raises
`INTEGRITY_MISMATCH`, an expired digest raises `ARTIFACT_EXPIRED` and an unknown
digest raises `ARTIFACT_NOT_FOUND`.

### verify_artifact

Return a verification report for a stored digest: `valid` is true only when the
SHA-256 of the bytes currently held equals the digest key and the recorded size.
Tampered content produces `valid: false` with the actual digest and a reason,
and increments the integrity-failure counter without raising.

### artifact_manifest

Sweep expired artifacts and return a deterministic manifest sorted by digest,
with sizes, media types, metadata copies, retention timestamps, aggregate
counts, store limits, counters and an optional trailing audit slice.

## Execution Model

- The address of an artifact is the lowercase hexadecimal SHA-256 digest of its
  raw bytes. The digest is both the key and the integrity claim.
- Storage is a dictionary from digest to one immutable record per active
  artifact; duplicate content shares the single record and byte count.
- Every capability reads the injected clock once at entry, applies all due
  expirations for that timestamp and then performs its own work. Expired
  records move to tombstones that remember why a digest is gone.
- `load_artifact` and `verify_artifact` both recompute the hash from stored
  bytes; loading fails on mismatch, verification reports it. Neither trusts the
  recorded size or the key alone.
- Metadata is normalized into sorted keys of scalar values and serialized in a
  canonical form for size checks and conflict comparison. Nested objects and
  non-finite floats are rejected.
- There are no references, links, overwrite or merge operations in this
  version. Re-storing expired content creates a fresh record and clears its
  tombstone.

## Resource Limits

| Limit | Default | Enforcement |
|-------|---------|-------------|
| max_artifact_bytes | 1048576 | A new artifact larger than this raises `ARTIFACT_TOO_LARGE` |
| max_total_bytes | 8388608 | Sum of live artifact bytes may not exceed this quota |
| max_metadata_bytes | 8192 | Canonical UTF-8 JSON metadata larger than this is rejected |
| default_retention_ms | none | When set, new artifacts expire at `stored_at_ms + retention_ms` |
| audit_capacity | 256 | Oldest audit events are dropped and counted in `audit_dropped` |
| Metadata scalar size | 4096 chars | Individual string metadata values longer than this are rejected |

Deduplicated stores never consume additional quota. Quota is checked before a
record is inserted, so a rejected store leaves the store unchanged. Expiry is
inclusive at the boundary: an artifact with `expires_at_ms == now_ms` is expired
during the sweep for `now_ms`.

## Lifecycle

1. `stored` — bytes are hashed and inserted with `stored_at_ms` from the clock,
   an optional retention window and a canonical metadata snapshot.
2. `deduplicated` — an identical active digest with matching attributes returns
   the existing record and leaves totals unchanged.
3. `expired` — at or after `expires_at_ms` a sweep removes the record, releases
   its bytes from the quota, writes a tombstone and audits `artifact_expired`.
4. `reaped` — `collect_garbage` (or any capability's sweep) reports newly
   expired artifacts with freed bytes; tombstones make `ARTIFACT_EXPIRED`
   distinguishable from `ARTIFACT_NOT_FOUND`.
5. `re-created` — storing an expired digest again removes the tombstone and
   creates a new active record with fresh timestamps.

## Conformance

- The same bytes always produce the same digest and the same canonical metadata
  comparison, independent of mapping insertion order.
- An active digest has exactly one record, one media type, one metadata snapshot
  and one retention setting; conflicting re-store raises `METADATA_CONFLICT`.
- `store_artifact` is atomic with respect to errors: failed validation, size cap,
  quota, conflict or clock checks leave records, quota and counters unchanged.
- `load_artifact` never returns bytes whose SHA-256 differs from the digest key.
- `verify_artifact` reports `valid: false` for tampered bytes and increments
  `integrity_failures`; it does not remove or repair the record.
- Expired artifacts are absent from manifests and total bytes; tombstones are
  never listed as active artifacts.
- Manifest artifacts are sorted by digest and every returned container,
  including metadata, is a copy that cannot mutate store state.
- Audit events carry monotonically increasing `seq` values and the stored tail
  never exceeds `audit_capacity`.

## Failure Modes

| Failure | Detection | Outcome |
|---------|-----------|---------|
| Invalid configuration | constructor validation | `ArtifactStoreError`, code `INVALID_CONFIG` |
| Unsupported data type | payload normalization | `INVALID_DATA` |
| Malformed media type | media type regex | `INVALID_MEDIA_TYPE` |
| Malformed metadata | key, scalar and finite checks | `INVALID_METADATA` or `METADATA_TOO_LARGE` |
| Invalid retention | positive integer check | `INVALID_RETENTION` |
| Artifact larger than cap | per-record size check | `ARTIFACT_TOO_LARGE` |
| Store quota exceeded | total bytes check | `STORE_QUOTA_EXCEEDED` |
| Re-store with different attributes | canonical comparison | `METADATA_CONFLICT` |
| Malformed digest | 64 lowercase hex check | `INVALID_DIGEST` |
| Unknown digest | record and tombstone lookup | `ARTIFACT_NOT_FOUND` |
| Expired digest | tombstone lookup after sweep | `ARTIFACT_EXPIRED` |
| Stored bytes do not match digest | hash recomputation | `load` raises `INTEGRITY_MISMATCH`; `verify` returns `valid: false` |
| Clock moves backwards | monotonic guard | `CLOCK_REGRESSION`; bad return gives `INVALID_CLOCK` |

## Quick Reference

| Function | Signature | Returns |
|----------|-----------|---------|
| `store_artifact` | `store_artifact(store, data, *, media_type="application/octet-stream", metadata=None, retention_ms=None)` | store envelope |
| `load_artifact` | `load_artifact(store, digest)` | load envelope |
| `verify_artifact` | `verify_artifact(store, digest)` | verify envelope |
| `artifact_manifest` | `artifact_manifest(store, *, include_audit=False, audit_limit=20)` | manifest dict |
| `collect_garbage` | `collect_garbage(store)` | garbage report dict |

`collect_garbage` is a maintenance helper exposed alongside the four
capabilities. Error codes are stable strings on `ArtifactStoreError.code`.

## Rules

- Digests are exactly 64 lowercase hexadecimal characters; no `sha256:` prefix
  or uppercase form is accepted.
- Artifact identity is content identity: metadata is descriptive, not part of
  the hash, but it is immutable for as long as the digest is active.
- `store_artifact` accepts `bytes`, `bytearray`, `memoryview` and `str`; strings
  are encoded as UTF-8. Empty byte strings are valid artifacts.
- Metadata keys match `[A-Za-z_][A-Za-z0-9_.-]{0,63}` in any order and are
  returned sorted by key. Values must be `None`, `bool`, `int`, finite `float`
  or `str`.
- Retention applies from `stored_at_ms`, not from last access; reading an
  artifact never extends its life in this version.
- Every capability except `store_artifact`'s validation failures sweeps expiry
  before lookup, so expired artifacts can never be loaded or verified.
- `artifact_manifest` and `load_artifact` never mutate stored bytes; only the
  expiry sweep removes records.
- No filesystem, network, subprocess or wall-clock access occurs. The store is
  a pure in-memory model driven by its injected clock.

## Workflow

```mermaid
flowchart TD
    A[store_artifact data] --> B[normalize bytes media type metadata retention]
    B --> C{input valid}
    C -->|no| D[raise structured error store unchanged]
    C -->|yes| E[read clock and sweep expired records]
    E --> F[compute sha256 digest]
    F --> G{digest already active}
    G -->|yes same attributes| H[return deduplicated envelope]
    G -->|yes different attributes| I[raise METADATA_CONFLICT]
    G -->|no| J{within artifact cap and total quota}
    J -->|no| K[raise ARTIFACT_TOO_LARGE or STORE_QUOTA_EXCEEDED]
    J -->|yes| L[insert record update quota audit stored]
    L --> M[load_artifact recomputes digest]
    L --> N[verify_artifact reports valid or tampered]
    L --> O[artifact_manifest lists sorted summaries]
    E --> P[expired records become tombstones]
    P --> Q[collect_garbage reports reaped bytes]
    M --> R{hash matches}
    R -->|yes| S[return exact bytes]
    R -->|no| T[raise INTEGRITY_MISMATCH]
```

## Python

```python
"""Deterministic in-memory content-addressed artifact store."""

from __future__ import annotations

import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Mapping, Optional, Union

DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")
MEDIA_TYPE_RE = re.compile(r"^[a-z0-9][a-z0-9!#$&^_.+-]{0,127}/[a-z0-9][a-z0-9!#$&^_.+-]{0,127}$")
METADATA_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
STORE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
MAX_METADATA_VALUE_CHARS = 4096
_DATA_TYPES = (bytes, bytearray, memoryview)


class ArtifactStoreError(Exception):
    """Structured artifact store error with a stable code and details."""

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
        raise ArtifactStoreError(code, message, details)


def _sha256_hex(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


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


@dataclass
class ArtifactRecord:
    """One active artifact. The data field is re-hashed on every load or verify."""

    digest: str
    data: bytes
    size: int
    media_type: str
    metadata: Dict[str, Any]
    stored_at_ms: int
    retention_ms: Optional[int]
    expires_at_ms: Optional[int]

    def manifest_entry(self) -> Dict[str, Any]:
        return {
            "digest": self.digest,
            "size": self.size,
            "media_type": self.media_type,
            "metadata": dict(self.metadata),
            "stored_at_ms": self.stored_at_ms,
            "retention_ms": self.retention_ms,
            "expires_at_ms": self.expires_at_ms,
        }


class ArtifactStore:
    """Bounded in-memory artifact store with retention and audit."""

    name = "artifact-store"

    def __init__(
        self,
        name: str = "default",
        *,
        max_artifact_bytes: int = 1_048_576,
        max_total_bytes: int = 8_388_608,
        default_retention_ms: Optional[int] = None,
        max_metadata_bytes: int = 8192,
        clock: Optional[Callable[[], int]] = None,
        audit_capacity: int = 256,
    ) -> None:
        _require(isinstance(name, str) and bool(STORE_NAME_RE.match(name)), "INVALID_CONFIG", "store name must match [A-Za-z0-9][A-Za-z0-9_.-]{0,63}", name=repr(name))
        _require(_is_positive_int(max_artifact_bytes), "INVALID_CONFIG", "max_artifact_bytes must be a positive integer", max_artifact_bytes=repr(max_artifact_bytes))
        _require(_is_positive_int(max_total_bytes), "INVALID_CONFIG", "max_total_bytes must be a positive integer", max_total_bytes=repr(max_total_bytes))
        _require(max_total_bytes >= max_artifact_bytes, "INVALID_CONFIG", "max_total_bytes must be at least max_artifact_bytes", max_total_bytes=max_total_bytes, max_artifact_bytes=max_artifact_bytes)
        _require(default_retention_ms is None or _is_positive_int(default_retention_ms), "INVALID_CONFIG", "default_retention_ms must be a positive integer or None", default_retention_ms=repr(default_retention_ms))
        _require(_is_positive_int(max_metadata_bytes), "INVALID_CONFIG", "max_metadata_bytes must be a positive integer", max_metadata_bytes=repr(max_metadata_bytes))
        _require(_is_positive_int(audit_capacity), "INVALID_CONFIG", "audit_capacity must be a positive integer", audit_capacity=repr(audit_capacity))
        _require(clock is None or callable(clock), "INVALID_CONFIG", "clock must be callable or None")

        self.name = name
        self.max_artifact_bytes = max_artifact_bytes
        self.max_total_bytes = max_total_bytes
        self.default_retention_ms = default_retention_ms
        self.max_metadata_bytes = max_metadata_bytes
        self.audit_capacity = audit_capacity
        self.total_bytes = 0
        self._clock: Callable[[], int] = clock if clock is not None else ManualClock()
        self._last_clock_ms: Optional[int] = None
        self._records: Dict[str, ArtifactRecord] = {}
        self._tombstones: Dict[str, Dict[str, Any]] = {}
        self._audit: List[Dict[str, Any]] = []
        self._audit_seq = 0
        self._audit_dropped = 0
        self._counters: Dict[str, int] = {
            "stored": 0,
            "deduplicated": 0,
            "loaded": 0,
            "verified": 0,
            "integrity_failures": 0,
            "expired": 0,
            "metadata_conflicts": 0,
        }


def _require_store(store: Any) -> ArtifactStore:
    if not isinstance(store, ArtifactStore):
        raise TypeError("store must be an ArtifactStore")
    return store


def _read_clock(store: ArtifactStore) -> int:
    try:
        value = store._clock()
    except Exception as exc:
        raise ArtifactStoreError("INVALID_CLOCK", f"clock raised {type(exc).__name__}: {exc}") from exc
    if not _is_int(value) or value < 0:
        raise ArtifactStoreError("INVALID_CLOCK", "clock must return a non-negative integer number of milliseconds", {"value": repr(value)})
    if store._last_clock_ms is not None and value < store._last_clock_ms:
        raise ArtifactStoreError("CLOCK_REGRESSION", f"clock moved backwards from {store._last_clock_ms} to {value}", {"previous_ms": store._last_clock_ms, "now_ms": value})
    store._last_clock_ms = value
    return value


def _audit(store: ArtifactStore, at_ms: int, event: str, digest: Optional[str] = None, details: Optional[Dict[str, Any]] = None) -> None:
    store._audit_seq += 1
    store._audit.append(
        {
            "seq": store._audit_seq,
            "at_ms": at_ms,
            "event": event,
            "digest": digest,
            "details": dict(details or {}),
        }
    )
    if len(store._audit) > store.audit_capacity:
        store._audit.pop(0)
        store._audit_dropped += 1


def _validate_media_type(media_type: Any) -> str:
    _require(isinstance(media_type, str) and bool(MEDIA_TYPE_RE.match(media_type)), "INVALID_MEDIA_TYPE", "media_type must be a lowercase type/subtype string", media_type=repr(media_type))
    return media_type


def _normalize_metadata(store: ArtifactStore, metadata: Any) -> Dict[str, Any]:
    if metadata is None:
        return {}
    _require(isinstance(metadata, Mapping), "INVALID_METADATA", "metadata must be a mapping or None")
    normalized: Dict[str, Any] = {}
    for key, value in metadata.items():
        _require(isinstance(key, str) and bool(METADATA_KEY_RE.match(key)), "INVALID_METADATA", f"invalid metadata key {key!r}", key=repr(key))
        if isinstance(value, bool) or value is None or isinstance(value, int):
            pass
        elif isinstance(value, float):
            _require(math.isfinite(value), "INVALID_METADATA", f"metadata value for {key!r} must be finite", key=key)
        elif isinstance(value, str):
            _require(len(value) <= MAX_METADATA_VALUE_CHARS, "METADATA_TOO_LARGE", f"metadata value for {key!r} exceeds {MAX_METADATA_VALUE_CHARS} characters", key=key)
        else:
            raise ArtifactStoreError("INVALID_METADATA", f"metadata value for {key!r} must be a scalar", {"key": key, "type": type(value).__name__})
        normalized[key] = value
    canonical = json.dumps(normalized, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    size = len(canonical.encode("utf-8"))
    _require(size <= store.max_metadata_bytes, "METADATA_TOO_LARGE", f"canonical metadata is {size} bytes, limit is {store.max_metadata_bytes}", size=size, max_metadata_bytes=store.max_metadata_bytes)
    return {key: normalized[key] for key in sorted(normalized)}


def _normalize_data(data: Any) -> bytes:
    if isinstance(data, str):
        return data.encode("utf-8")
    if isinstance(data, _DATA_TYPES):
        return bytes(data)
    raise ArtifactStoreError("INVALID_DATA", "data must be bytes-like or a string", {"type": type(data).__name__})


def _validate_digest(digest: Any) -> str:
    _require(isinstance(digest, str) and bool(DIGEST_RE.match(digest)), "INVALID_DIGEST", "digest must be 64 lowercase hexadecimal characters", digest=repr(digest))
    return digest


def _sweep(store: ArtifactStore, now_ms: int) -> List[Dict[str, Any]]:
    due = sorted(
        (record for record in store._records.values() if record.expires_at_ms is not None and record.expires_at_ms <= now_ms),
        key=lambda record: (record.expires_at_ms, record.digest),
    )
    reaped: List[Dict[str, Any]] = []
    for record in due:
        store._records.pop(record.digest, None)
        store.total_bytes -= record.size
        store._counters["expired"] += 1
        tombstone = {
            "digest": record.digest,
            "size": record.size,
            "media_type": record.media_type,
            "stored_at_ms": record.stored_at_ms,
            "retention_ms": record.retention_ms,
            "expires_at_ms": record.expires_at_ms,
            "expired_at_ms": now_ms,
        }
        store._tombstones[record.digest] = tombstone
        _audit(store, now_ms, "artifact_expired", record.digest, {"size": record.size, "expires_at_ms": record.expires_at_ms})
        reaped.append({"digest": record.digest, "size": record.size, "expires_at_ms": record.expires_at_ms})
    return reaped


def _lookup(store: ArtifactStore, digest: str, now_ms: int) -> ArtifactRecord:
    _sweep(store, now_ms)
    record = store._records.get(digest)
    if record is not None:
        return record
    tombstone = store._tombstones.get(digest)
    if tombstone is not None:
        raise ArtifactStoreError(
            "ARTIFACT_EXPIRED",
            f"artifact {digest} expired at {tombstone['expired_at_ms']}ms",
            {"digest": digest, "expired_at_ms": tombstone["expired_at_ms"], "expires_at_ms": tombstone["expires_at_ms"]},
        )
    raise ArtifactStoreError("ARTIFACT_NOT_FOUND", f"no artifact with digest {digest}", {"digest": digest})


def store_artifact(
    store: ArtifactStore,
    data: Union[bytes, bytearray, memoryview, str],
    *,
    media_type: str = "application/octet-stream",
    metadata: Optional[Mapping[str, Any]] = None,
    retention_ms: Optional[int] = None,
) -> Dict[str, Any]:
    """Store bytes under their SHA-256 digest with validation and deduplication."""
    store = _require_store(store)
    payload = _normalize_data(data)
    media_type = _validate_media_type(media_type)
    normalized_metadata = _normalize_metadata(store, metadata)
    if retention_ms is None:
        retention = store.default_retention_ms
    else:
        _require(_is_positive_int(retention_ms), "INVALID_RETENTION", "retention_ms must be a positive integer or None", retention_ms=repr(retention_ms))
        retention = retention_ms

    now_ms = _read_clock(store)
    _sweep(store, now_ms)
    digest = _sha256_hex(payload)
    size = len(payload)

    existing = store._records.get(digest)
    if existing is not None:
        same = (
            existing.media_type == media_type
            and existing.metadata == normalized_metadata
            and existing.retention_ms == retention
        )
        if not same:
            store._counters["metadata_conflicts"] += 1
            differing: List[str] = []
            if existing.media_type != media_type:
                differing.append("media_type")
            if existing.metadata != normalized_metadata:
                differing.append("metadata")
            if existing.retention_ms != retention:
                differing.append("retention_ms")
            raise ArtifactStoreError(
                "METADATA_CONFLICT",
                f"artifact {digest} already exists with different {', '.join(differing)}",
                {"digest": digest, "fields": differing, "existing": existing.manifest_entry(), "requested_retention_ms": retention},
            )
        store._counters["deduplicated"] += 1
        _audit(store, now_ms, "artifact_deduplicated", digest, {"size": size})
        return {
            "created": False,
            "deduplicated": True,
            "digest": digest,
            "size": size,
            "media_type": existing.media_type,
            "metadata": dict(existing.metadata),
            "stored_at_ms": existing.stored_at_ms,
            "retention_ms": existing.retention_ms,
            "expires_at_ms": existing.expires_at_ms,
            "total_bytes": store.total_bytes,
            "artifact_count": len(store._records),
        }

    _require(size <= store.max_artifact_bytes, "ARTIFACT_TOO_LARGE", f"artifact is {size} bytes, limit is {store.max_artifact_bytes}", size=size, max_artifact_bytes=store.max_artifact_bytes)
    projected = store.total_bytes + size
    _require(projected <= store.max_total_bytes, "STORE_QUOTA_EXCEEDED", f"store quota exceeded: {projected} > {store.max_total_bytes}", total_bytes=store.total_bytes, size=size, projected_bytes=projected, max_total_bytes=store.max_total_bytes)

    expires_at = now_ms + retention if retention is not None else None
    record = ArtifactRecord(
        digest=digest,
        data=payload,
        size=size,
        media_type=media_type,
        metadata=normalized_metadata,
        stored_at_ms=now_ms,
        retention_ms=retention,
        expires_at_ms=expires_at,
    )
    store._records[digest] = record
    store._tombstones.pop(digest, None)
    store.total_bytes += size
    store._counters["stored"] += 1
    _audit(store, now_ms, "artifact_stored", digest, {"size": size, "media_type": media_type, "expires_at_ms": expires_at})
    return {
        "created": True,
        "deduplicated": False,
        "digest": digest,
        "size": size,
        "media_type": media_type,
        "metadata": dict(normalized_metadata),
        "stored_at_ms": now_ms,
        "retention_ms": retention,
        "expires_at_ms": expires_at,
        "total_bytes": store.total_bytes,
        "artifact_count": len(store._records),
    }


def load_artifact(store: ArtifactStore, digest: str) -> Dict[str, Any]:
    """Return exact stored bytes after verifying their digest, or raise."""
    store = _require_store(store)
    digest = _validate_digest(digest)
    now_ms = _read_clock(store)
    record = _lookup(store, digest, now_ms)
    actual = _sha256_hex(record.data)
    if actual != digest:
        store._counters["integrity_failures"] += 1
        _audit(store, now_ms, "integrity_failed", digest, {"phase": "load", "expected": digest, "actual": actual, "size": len(record.data)})
        raise ArtifactStoreError(
            "INTEGRITY_MISMATCH",
            f"stored bytes for {digest} hash to {actual}",
            {"digest": digest, "expected": digest, "actual": actual, "size": len(record.data), "recorded_size": record.size},
        )
    store._counters["loaded"] += 1
    _audit(store, now_ms, "artifact_loaded", digest, {"size": record.size})
    return {
        "digest": digest,
        "data": record.data,
        "size": record.size,
        "media_type": record.media_type,
        "metadata": dict(record.metadata),
        "stored_at_ms": record.stored_at_ms,
        "retention_ms": record.retention_ms,
        "expires_at_ms": record.expires_at_ms,
        "verified": True,
    }


def verify_artifact(store: ArtifactStore, digest: str) -> Dict[str, Any]:
    """Report whether stored bytes still hash to the digest key and size."""
    store = _require_store(store)
    digest = _validate_digest(digest)
    now_ms = _read_clock(store)
    record = _lookup(store, digest, now_ms)
    actual = _sha256_hex(record.data)
    valid = actual == digest and len(record.data) == record.size
    store._counters["verified"] += 1
    if not valid:
        store._counters["integrity_failures"] += 1
        _audit(store, now_ms, "integrity_failed", digest, {"phase": "verify", "expected": digest, "actual": actual, "size": len(record.data), "recorded_size": record.size})
    else:
        _audit(store, now_ms, "artifact_verified", digest, {"size": record.size})
    reason: Optional[str] = None
    if actual != digest:
        reason = "content hash does not match digest"
    elif len(record.data) != record.size:
        reason = "stored size does not match recorded size"
    return {
        "digest": digest,
        "valid": valid,
        "expected_digest": digest,
        "actual_digest": actual,
        "size": len(record.data),
        "recorded_size": record.size,
        "verified_at_ms": now_ms,
        "reason": reason,
    }


def collect_garbage(store: ArtifactStore) -> Dict[str, Any]:
    """Sweep expired artifacts and report what was reaped and freed."""
    store = _require_store(store)
    now_ms = _read_clock(store)
    reaped = _sweep(store, now_ms)
    freed = sum(entry["size"] for entry in reaped)
    return {
        "reaped": reaped,
        "reaped_count": len(reaped),
        "freed_bytes": freed,
        "artifact_count": len(store._records),
        "total_bytes": store.total_bytes,
        "tombstone_count": len(store._tombstones),
        "now_ms": now_ms,
    }


def artifact_manifest(
    store: ArtifactStore, *, include_audit: bool = False, audit_limit: int = 20
) -> Dict[str, Any]:
    """Return a deterministic manifest of live artifacts sorted by digest."""
    store = _require_store(store)
    if not isinstance(include_audit, bool):
        raise ArtifactStoreError("INVALID_ARGUMENT", "include_audit must be a boolean")
    _require(_is_int(audit_limit) and audit_limit >= 0, "INVALID_ARGUMENT", "audit_limit must be a non-negative integer", audit_limit=repr(audit_limit))
    now_ms = _read_clock(store)
    _sweep(store, now_ms)
    artifacts = [store._records[digest].manifest_entry() for digest in sorted(store._records)]
    tail: List[Dict[str, Any]] = []
    if include_audit and audit_limit > 0:
        tail = [
            {**entry, "details": dict(entry["details"])}
            for entry in store._audit[-audit_limit:]
        ]
    return {
        "store": store.name,
        "generated_at_ms": now_ms,
        "artifact_count": len(artifacts),
        "total_bytes": store.total_bytes,
        "max_total_bytes": store.max_total_bytes,
        "max_artifact_bytes": store.max_artifact_bytes,
        "default_retention_ms": store.default_retention_ms,
        "artifacts": artifacts,
        "counters": dict(store._counters),
        "audit_count": store._audit_seq,
        "audit_dropped": store._audit_dropped,
        "audit": tail,
    }
```

## Tests

### Input

```yaml
store:
  max_artifact_bytes: 64
  max_total_bytes: 128
artifact:
  data: "hello artifact"
  media_type: text/plain
  metadata: {source: demo}
```

### Expected

```yaml
created: true
size: 14
sha256_prefix: 64 hex characters
```

```python
def _store(**kwargs):
    clock = kwargs.pop("clock", None) or ManualClock(1000)
    config = {"max_artifact_bytes": 64, "max_total_bytes": 128}
    config.update(kwargs)
    store = ArtifactStore("artifacts", clock=clock, **config)
    return store, clock


def _expect_error(fn, code):
    try:
        fn()
    except ArtifactStoreError as exc:
        assert exc.code == code, (exc.code, exc.message)
        return exc
    raise AssertionError(f"expected ArtifactStoreError({code})")


def test_configuration_is_validated():
    for kwargs in (
        {"name": "bad name"},
        {"max_artifact_bytes": 0},
        {"max_total_bytes": 0},
        {"max_artifact_bytes": 10, "max_total_bytes": 9},
        {"default_retention_ms": 0},
        {"max_metadata_bytes": 0},
        {"audit_capacity": 0},
        {"clock": "later"},
    ):
        _expect_error(lambda kw=kwargs: ArtifactStore(**kw), "INVALID_CONFIG")


def test_store_and_load_bytes_are_content_addressed():
    store, _ = _store()
    data = b"hello artifact"
    stored = store_artifact(store, data, media_type="text/plain", metadata={"source": "demo"})
    expected_digest = hashlib.sha256(data).hexdigest()
    assert stored["created"] is True and stored["deduplicated"] is False
    assert stored["digest"] == expected_digest
    assert stored["size"] == len(data) == 14
    assert stored["media_type"] == "text/plain"
    assert stored["metadata"] == {"source": "demo"}
    assert stored["retention_ms"] is None and stored["expires_at_ms"] is None
    assert stored["total_bytes"] == 14 and stored["artifact_count"] == 1

    loaded = load_artifact(store, expected_digest)
    assert loaded["data"] == data
    assert loaded["verified"] is True
    assert loaded["metadata"] == {"source": "demo"}
    assert loaded["stored_at_ms"] == 1000
    assert store.total_bytes == 14


def test_store_twice_deduplicates_without_charging_quota():
    store, clock = _store()
    first = store_artifact(store, "same", metadata={"k": "v"})
    clock.advance(25)
    second = store_artifact(store, b"same", metadata={"k": "v"})
    assert first["created"] is True and second["created"] is False
    assert second["deduplicated"] is True
    assert second["digest"] == first["digest"]
    assert second["stored_at_ms"] == first["stored_at_ms"] == 1000
    assert store.total_bytes == 4
    assert artifact_manifest(store)["counters"]["deduplicated"] == 1
    events = [entry["event"] for entry in artifact_manifest(store, include_audit=True)["audit"]]
    assert events == ["artifact_stored", "artifact_deduplicated"]


def test_store_normalizes_text_and_empty_bytes():
    store, _ = _store()
    text = store_artifact(store, "héllo")
    assert text["digest"] == hashlib.sha256("héllo".encode("utf-8")).hexdigest()
    assert text["size"] == len("héllo".encode("utf-8"))
    empty = store_artifact(store, b"", media_type="application/octet-stream")
    assert empty["digest"] == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    assert empty["size"] == 0
    assert load_artifact(store, empty["digest"])["data"] == b""


def test_metadata_conflicts_are_rejected_without_mutation():
    store, _ = _store()
    first = store_artifact(store, b"payload", media_type="text/plain", metadata={"a": 1, "b": True})
    snapshot = artifact_manifest(store)
    for kwargs in (
        {"media_type": "application/json", "metadata": {"a": 1, "b": True}},
        {"media_type": "text/plain", "metadata": {"a": 2, "b": True}},
        {"media_type": "text/plain", "metadata": {"b": True, "a": 1}, "retention_ms": 50},
    ):
        exc = _expect_error(lambda kw=kwargs: store_artifact(store, b"payload", **kw), "METADATA_CONFLICT")
        assert exc.details["digest"] == first["digest"]
        assert exc.details["fields"]
    assert store.total_bytes == 7
    assert artifact_manifest(store)["counters"]["metadata_conflicts"] == 3
    assert artifact_manifest(store)["artifacts"] == snapshot["artifacts"]


def test_size_cap_and_total_quota_are_enforced():
    store, clock = _store(max_artifact_bytes=4, max_total_bytes=6)
    _expect_error(lambda: store_artifact(store, b"12345"), "ARTIFACT_TOO_LARGE")
    assert store.total_bytes == 0
    store_artifact(store, b"1234", retention_ms=1)
    exc = _expect_error(lambda: store_artifact(store, b"567"), "STORE_QUOTA_EXCEEDED")
    assert exc.details["projected_bytes"] == 7
    assert store.total_bytes == 4
    clock.advance(1)
    report = collect_garbage(store)
    assert report["reaped_count"] == 1 and report["freed_bytes"] == 4
    assert store_artifact(store, b"567")["created"] is True
    assert store.total_bytes == 3


def test_input_validation_errors():
    store, _ = _store(max_artifact_bytes=16, max_metadata_bytes=32)
    for bad in (123, None, ["a"], {"a": 1}):
        _expect_error(lambda item=bad: store_artifact(store, item), "INVALID_DATA")
    for media in ("", "text", "TEXT/PLAIN", "text/plain; charset=utf-8", None):
        _expect_error(lambda item=media: store_artifact(store, b"x", media_type=item), "INVALID_MEDIA_TYPE")
    for metadata in ([], "not mapping", {"bad key": 1}, {"": 1}, {"ok": [1, 2]}, {"ok": {"nested": 1}}, {"ok": float("nan")}):
        _expect_error(lambda item=metadata: store_artifact(store, b"x", metadata=item), "INVALID_METADATA")
    _expect_error(lambda: store_artifact(store, b"x", metadata={"k": "v" * 5000}), "METADATA_TOO_LARGE")
    _expect_error(lambda: store_artifact(store, b"x", metadata={"key": "v" * 40}), "METADATA_TOO_LARGE")
    for retention in (0, -5, True, "10"):
        _expect_error(lambda item=retention: store_artifact(store, b"x", retention_ms=item), "INVALID_RETENTION")
    assert store.total_bytes == 0 and artifact_manifest(store)["artifact_count"] == 0


def test_digest_validation_and_unknown_artifacts():
    store, _ = _store()
    for bad in ("", "abc", "A" * 64, "sha256:" + "0" * 64, "g" * 64):
        _expect_error(lambda item=bad: load_artifact(store, item), "INVALID_DIGEST")
        _expect_error(lambda item=bad: verify_artifact(store, item), "INVALID_DIGEST")
    missing = "0" * 64
    _expect_error(lambda: load_artifact(store, missing), "ARTIFACT_NOT_FOUND")
    _expect_error(lambda: verify_artifact(store, missing), "ARTIFACT_NOT_FOUND")


def test_retention_expiry_boundary_and_restore():
    store, clock = _store(default_retention_ms=100)
    stored = store_artifact(store, b"temp")
    assert stored["expires_at_ms"] == 1100
    clock.advance(99)
    assert load_artifact(store, stored["digest"])["data"] == b"temp"
    clock.advance(1)
    exc = _expect_error(lambda: load_artifact(store, stored["digest"]), "ARTIFACT_EXPIRED")
    assert exc.details["expired_at_ms"] == 1100
    _expect_error(lambda: verify_artifact(store, stored["digest"]), "ARTIFACT_EXPIRED")
    manifest = artifact_manifest(store)
    assert manifest["artifact_count"] == 0
    assert manifest["total_bytes"] == 0
    assert manifest["counters"]["expired"] == 1
    assert collect_garbage(store)["reaped_count"] == 0

    clock.advance(50)
    restored = store_artifact(store, b"temp")
    assert restored["created"] is True
    assert restored["stored_at_ms"] == 1150
    assert restored["expires_at_ms"] == 1250
    assert artifact_manifest(store)["artifact_count"] == 1


def test_per_artifact_retention_and_explicit_garbage_collection():
    store, clock = _store(default_retention_ms=None)
    short = store_artifact(store, b"short", retention_ms=30)
    long = store_artifact(store, b"long")
    assert long["expires_at_ms"] is None
    clock.advance(30)
    report = collect_garbage(store)
    assert report["reaped"] == [
        {"digest": short["digest"], "size": 5, "expires_at_ms": 1030}
    ]
    assert report["reaped_count"] == 1 and report["freed_bytes"] == 5
    assert report["artifact_count"] == 1 and report["total_bytes"] == 4
    assert report["tombstone_count"] == 1
    manifest = artifact_manifest(store)
    assert [item["digest"] for item in manifest["artifacts"]] == [long["digest"]]
    assert manifest["counters"]["expired"] == 1


def test_manifest_is_sorted_copied_and_auditable():
    store, _ = _store()
    b = store_artifact(store, b"bbb", media_type="text/plain", metadata={"z": 1, "a": "x"})
    a = store_artifact(store, b"a", media_type="application/json", metadata={"n": False})
    manifest = artifact_manifest(store, include_audit=True, audit_limit=1)
    digests = [item["digest"] for item in manifest["artifacts"]]
    assert digests == sorted(digests) == sorted([a["digest"], b["digest"]])
    assert manifest["artifact_count"] == 2
    assert manifest["total_bytes"] == 4
    assert [entry["event"] for entry in manifest["audit"]] == ["artifact_stored"]
    assert list(manifest["artifacts"][0]["metadata"]) == list(manifest["artifacts"][0]["metadata"])
    for item in manifest["artifacts"]:
        assert list(item["metadata"]) == sorted(item["metadata"])
    manifest["artifacts"][0]["metadata"]["injected"] = "mutated"
    fresh = artifact_manifest(store)
    assert all("injected" not in item["metadata"] for item in fresh["artifacts"])
    assert fresh["audit"] == []
    assert artifact_manifest(store, include_audit=True, audit_limit=0)["audit"] == []
    _expect_error(lambda: artifact_manifest(store, include_audit="yes"), "INVALID_ARGUMENT")
    _expect_error(lambda: artifact_manifest(store, audit_limit=-1), "INVALID_ARGUMENT")


def test_tampered_content_is_detected_by_verify_and_refused_by_load():
    store, clock = _store()
    good = store_artifact(store, b"original")
    bad = store_artifact(store, b"tamper-me")
    store._records[bad["digest"]].data = b"changed!"

    report = verify_artifact(store, good["digest"])
    assert report["valid"] is True and report["reason"] is None
    assert report["actual_digest"] == good["digest"]

    clock.advance(5)
    tampered = verify_artifact(store, bad["digest"])
    assert tampered["valid"] is False
    assert tampered["expected_digest"] == bad["digest"]
    assert tampered["actual_digest"] == hashlib.sha256(b"changed!").hexdigest()
    assert tampered["size"] == 8 and tampered["recorded_size"] == 9
    assert "does not match" in tampered["reason"]
    assert store._counters["integrity_failures"] == 1

    exc = _expect_error(lambda: load_artifact(store, bad["digest"]), "INTEGRITY_MISMATCH")
    assert exc.details["expected"] == bad["digest"]
    assert exc.details["actual"] == hashlib.sha256(b"changed!").hexdigest()
    assert store._counters["integrity_failures"] == 2
    assert store._counters["loaded"] == 0
    events = [entry["event"] for entry in artifact_manifest(store, include_audit=True)["audit"]]
    assert events.count("integrity_failed") == 2


def test_audit_log_is_bounded_and_clock_contract_is_enforced():
    store, _ = _store(audit_capacity=3)
    for index in range(4):
        store_artifact(store, f"item-{index}".encode())
    manifest = artifact_manifest(store, include_audit=True, audit_limit=10)
    assert [entry["seq"] for entry in manifest["audit"]] == [2, 3, 4]
    assert manifest["audit_count"] == 4 and manifest["audit_dropped"] == 1
    assert manifest["audit"][-1]["event"] == "artifact_stored"

    ticks = [10]
    dynamic = ArtifactStore("dynamic", max_artifact_bytes=16, max_total_bytes=16, clock=lambda: ticks[0])
    ticks[0] = 11
    assert artifact_manifest(dynamic)["generated_at_ms"] == 11
    ticks[0] = 9
    _expect_error(lambda: artifact_manifest(dynamic), "CLOCK_REGRESSION")
    bad = ArtifactStore("bad", max_artifact_bytes=16, max_total_bytes=16, clock=lambda: -1)
    _expect_error(lambda: artifact_manifest(bad), "INVALID_CLOCK")


def test_bytearray_memoryview_and_metadata_scalars_are_supported():
    store, _ = _store()
    payload = bytearray(b"view-bytes")
    stored = store_artifact(
        store,
        memoryview(payload),
        metadata={"count": 3, "ratio": 1.5, "active": True, "empty": None, "label": "v"},
    )
    assert stored["created"] is True
    assert stored["digest"] == hashlib.sha256(b"view-bytes").hexdigest()
    loaded = load_artifact(store, stored["digest"])
    assert loaded["data"] == b"view-bytes"
    assert loaded["metadata"] == {
        "active": True,
        "count": 3,
        "empty": None,
        "label": "v",
        "ratio": 1.5,
    }
    payload[0] = ord("X")
    assert load_artifact(store, stored["digest"])["data"] == b"view-bytes"
```

## Examples

```python
def main():
    clock = ManualClock(0)
    store = ArtifactStore(
        "reports",
        max_artifact_bytes=64,
        max_total_bytes=100,
        default_retention_ms=100,
        clock=clock,
    )
    first = store_artifact(
        store,
        "hello artifact",
        media_type="text/plain",
        metadata={"source": "demo", "version": 1},
    )
    print("stored:", first["digest"][:12], first["size"], "created", first["created"])
    again = store_artifact(
        store,
        b"hello artifact",
        media_type="text/plain",
        metadata={"version": 1, "source": "demo"},
    )
    print("dedup:", again["created"], again["deduplicated"], "total_bytes", again["total_bytes"])
    try:
        store_artifact(store, b"hello artifact", media_type="application/json")
    except ArtifactStoreError as exc:
        print("conflict:", exc.code, exc.details["fields"])
    second = store_artifact(store, b'{"ok": true}', media_type="application/json")
    manifest = artifact_manifest(store, include_audit=True, audit_limit=2)
    print("manifest:", manifest["artifact_count"], "artifacts", manifest["total_bytes"], "bytes")
    print("audit tail:", [entry["event"] for entry in manifest["audit"]])
    print("verify:", verify_artifact(store, first["digest"])["valid"])
    print("load:", load_artifact(store, first["digest"])["data"])
    clock.advance(100)
    report = collect_garbage(store)
    print("gc:", report["reaped_count"], "reaped", report["freed_bytes"], "bytes freed")
    print("after:", artifact_manifest(store)["artifact_count"], "artifacts")


main()
# stored: d1cc3064379f 14 created True
# dedup: False True total_bytes 14
# conflict: METADATA_CONFLICT ['media_type', 'metadata']
# manifest: 2 artifacts 26 bytes
# audit tail: ['artifact_deduplicated', 'artifact_stored']
# verify: True
# load: b'hello artifact'
# gc: 2 reaped 26 bytes freed
# after: 0 artifacts
```

## Related Modules

- [DAG Workflow Runtime](./workflow-runtime.mam) — produces values that can be stored as artifacts
- [Sandbox Pool Runtime](./sandbox-pool.mam) — leases the slots where artifacts are produced
- [Sandboxed Step Runner](./runtime.mam) — single-step budgets and output envelopes
- [Deterministic Task Scheduler Runtime](./scheduler-runtime.mam) — schedules retention sweeps and verification runs
- [Runtime examples overview](../README.md)

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Runtime templates](../../templates/runtime/)
- [Repository templates](../../templates/repository/)
- [Python hashlib documentation](https://docs.python.org/3/library/hashlib.html)
