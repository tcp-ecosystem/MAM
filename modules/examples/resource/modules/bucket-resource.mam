---
# MAM Metadata
id: example-bucket-resource
name: Object Bucket Resource
version: 2.0.0
type: resource

author: MAM Team

description: >
  An object bucket resource that compares desired objects, versioning and
  retention policy against an injected provider stub, computes a minimal
  ordered change plan, applies it atomically, and reports structured diffs and
  diagnostics without touching real cloud services or filesystems.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - resource
  - bucket

dependencies: []

capabilities:
  - inspect_bucket
  - plan_bucket
  - apply_bucket
  - bucket_diff

permissions:
  filesystem:
    - read
---

# Object Bucket Resource

## Purpose

An object bucket is external state: the runtime describes the bucket it wants
(objects with content types and metadata, versioning, and a retention policy)
and reconciles a provider towards that description. This module compares a
validated `BucketDesired` specification with a `BucketObservation` produced by
an injected provider, produces a minimal ordered plan containing only changed
fields, applies that plan through the provider protocol, and returns a
structured diff and diagnostics.

The shipped `InMemoryBucketProvider` is deterministic: it stores object
digests and metadata in memory, computes SHA-256 digests locally with the
standard library, stamps audit entries with an injected clock, validates an
entire action list against a simulated copy before committing anything, and
never performs network or filesystem I/O. Plans are ordered versioning then
retention then sorted object puts and deletes, so identical desired and
observed states always yield byte-identical plans.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider | object | Yes | Object exposing `inspect_bucket()` and `apply_bucket_plan(actions)` |
| desired | object | Yes | `BucketDesired` with name, versioning, retention, and object specs |
| plan | object | No | `BucketPlan` to apply; computed from fresh inspection when omitted |
| name | string | Yes | Bucket name, 3-63 lowercase letters, digits, dots or hyphens |
| clock | object | Yes | Provider constructor clock returning finite epoch seconds |
| objects | array | No | `ObjectSpec` items with unique keys and UTF-8 bodies |
| retention | object | No | `RetentionPolicy` mode `none`, `governance`, or `compliance` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| observation | object | `BucketObservation` with versioning, retention, sorted object records |
| diff | object | `BucketDiff` with changed flags, added/removed/updated keys, convergence |
| plan | object | `BucketPlan` with ordered `PlanAction` records and convergence flag |
| applied_actions | array | Actions sent to the provider during apply |
| applied_count | number | Number of actions accepted by the provider |
| before | object | Observation captured before applying actions |
| after | object | Observation captured after applying actions |
| converged | boolean | True when observation matches desired state after apply |
| diagnostics | array | Structured `Diagnostic` mappings explaining apply outcomes |

## Capabilities

### inspect_bucket

Call the provider's `inspect_bucket()` and validate every field into a frozen
`BucketObservation`: bucket name, boolean versioning, retention policy, and
objects sorted by key with 64-character lowercase hex digests, sizes, content
types, and string metadata. Malformed provider output raises `TypeError` or
`ValueError` and is never partially trusted.

### plan_bucket

Inspect the provider and compute a minimal `BucketPlan`. Only changed fields
produce actions: one `set_versioning`, one `set_retention`, `put_object` for
added or updated objects in sorted key order, and `delete_object` for objects
absent from desired state in sorted key order. Unchanged objects and fields
are never included, so a converged bucket plans zero actions.

### apply_bucket

Apply a computed plan (or a freshly computed one) through the provider, then
re-inspect and verify convergence against desired state. Empty plans are a
no-op and do not bump provider revisions. A provider failure propagates, and
a provider that reports an unexpected applied count raises `ValueError`.

### bucket_diff

Compare desired state with the provider's observed state and return a
`BucketDiff` containing versioning and retention change flags, sorted sets of
added, removed, and updated object keys, an overall difference count, and a
`converged` flag. The diff is pure and never mutates the provider.

## Rules

- Bucket names are 3-63 characters of lowercase letters, digits, dots, and
  hyphens, start and end alphanumeric, and must not contain consecutive dots.
- Object keys must be non-empty strings up to 1024 characters, must not start
  with a slash, contain NUL/control characters, or have `.` or `..` segments.
- Retention mode must be `none`, `governance`, or `compliance`; `none` requires
  zero days, while other modes require integer days from 1 through 3650.
- Duplicate object keys in desired state or provider observations raise
  `ValueError`; observed object digests must be 64 lowercase hex characters.
- Desired and observed bucket names must match before planning, diffing, or
  applying; mismatch raises `ValueError`.
- Plans are minimal and deterministic: versioning, retention, sorted puts,
  then sorted deletes; unchanged fields never produce no-op actions.
- The provider applies each action list atomically against a simulated copy;
  any invalid action leaves stored state, revision, and audit log untouched.
- Applying a converged plan performs no provider call and returns a no-op
  result with `applied_count == 0`.
- Failed provider calls propagate their exception; the resource never reports
  convergence on an exception path.
- All timestamps come from the injected clock, read once per provider apply;
  non-callable or non-finite clocks raise before any state change.
- Standard library only; no network, cloud SDK, filesystem, or wall-clock use.

## Workflow

```mermaid
flowchart TD
    A[plan_bucket or apply_bucket] --> B[provider inspect_bucket]
    B --> C[validate observation fields]
    C --> D{name matches desired}
    D -->|no| X[raise ValueError]
    D -->|yes| E[compute BucketDiff]
    E --> F{converged}
    F -->|yes| G[empty plan and no-op]
    F -->|no| H[order versioning retention puts deletes]
    H --> I[plan_bucket returns actions]
    I --> J{apply requested}
    J -->|no| K[return plan]
    J -->|yes| L[provider simulate actions]
    L --> M{simulation valid}
    M -->|no| X
    M -->|yes| N[commit state bump revision stamp audit]
    N --> O[re-inspect and recompute diff]
    O --> P[return ApplyResult with diagnostics]
```

## Python

```python
"""Object bucket desired-state resource with deterministic provider stub."""

import hashlib
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Mapping, Sequence

__all__ = [
    "ApplyResult",
    "BucketDesired",
    "BucketDiff",
    "BucketObservation",
    "BucketPlan",
    "BucketProvider",
    "Diagnostic",
    "InMemoryBucketProvider",
    "ObjectRecord",
    "ObjectSpec",
    "PlanAction",
    "RetentionPolicy",
    "apply_bucket",
    "bucket_diff",
    "inspect_bucket",
    "plan_bucket",
]

BUCKET_NAME_RE = re.compile(r"^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$")
HEX_DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")
RETENTION_MODES = ("none", "governance", "compliance")
MAX_RETENTION_DAYS = 3650
MAX_KEY_LENGTH = 1024
MAX_METADATA_ENTRIES = 64
MAX_METADATA_VALUE = 1024


def _require_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    return value


def _validate_bucket_name(name: Any) -> str:
    if not isinstance(name, str):
        raise TypeError("bucket name must be a string")
    if not 3 <= len(name) <= 63:
        raise ValueError("bucket name must be 3 to 63 characters")
    if not BUCKET_NAME_RE.match(name) or ".." in name:
        raise ValueError("bucket name has invalid characters or dot sequence")
    return name


def _validate_key(key: Any) -> str:
    if not isinstance(key, str):
        raise TypeError("object key must be a string")
    if not key or len(key) > MAX_KEY_LENGTH:
        raise ValueError("object key must be 1 to 1024 characters")
    if key.startswith("/") or "\x00" in key:
        raise ValueError("object key must not start with slash or contain NUL")
    if any(ord(ch) < 32 for ch in key):
        raise ValueError("object key must not contain control characters")
    for segment in key.split("/"):
        if segment in (".", ".."):
            raise ValueError("object key must not contain dot segments")
    return key


def _normalize_metadata(metadata: Any) -> tuple[tuple[str, str], ...]:
    if metadata is None:
        return ()
    if isinstance(metadata, Mapping):
        raw_items = list(metadata.items())
    elif isinstance(metadata, (list, tuple)):
        raw_items = list(metadata)
    else:
        raise TypeError("metadata must be a mapping or sequence of pairs")
    normalized: Dict[str, str] = {}
    for item in raw_items:
        if not isinstance(item, (list, tuple)) or len(item) != 2:
            raise TypeError("metadata entries must be key/value pairs")
        key, value = item
        if not isinstance(key, str) or not isinstance(value, str):
            raise TypeError("metadata keys and values must be strings")
        if not key or len(key) > 128 or "\x00" in key:
            raise ValueError("metadata key must be 1 to 128 characters without NUL")
        if len(value) > MAX_METADATA_VALUE or "\x00" in value:
            raise ValueError("metadata value exceeds limit or contains NUL")
        if key in normalized:
            raise ValueError(f"duplicate metadata key: {key}")
        normalized[key] = value
    if len(normalized) > MAX_METADATA_ENTRIES:
        raise ValueError("too many metadata entries")
    return tuple(sorted(normalized.items()))


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic emitted by apply operations."""

    code: str
    severity: str
    message: str
    details: tuple[tuple[str, Any], ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly diagnostic mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "details": dict(self.details),
        }


@dataclass(frozen=True)
class RetentionPolicy:
    """Bucket retention mode and day count."""

    mode: str = "none"
    days: int = 0

    def __post_init__(self) -> None:
        if not isinstance(self.mode, str):
            raise TypeError("retention mode must be a string")
        if self.mode not in RETENTION_MODES:
            raise ValueError(f"retention mode must be one of {RETENTION_MODES}")
        days = _require_int(self.days, "retention days")
        if self.mode == "none":
            if days != 0:
                raise ValueError("retention mode none requires zero days")
        elif not 1 <= days <= MAX_RETENTION_DAYS:
            raise ValueError(
                f"retention days must be between 1 and {MAX_RETENTION_DAYS}"
            )

    @classmethod
    def from_mapping(cls, raw: Mapping[str, Any]) -> "RetentionPolicy":
        """Build a validated policy from a provider mapping."""
        if not isinstance(raw, Mapping):
            raise TypeError("retention policy must be a mapping")
        if "mode" not in raw or "days" not in raw:
            raise ValueError("retention policy requires mode and days")
        return cls(mode=raw["mode"], days=raw["days"])

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly policy mapping."""
        return {"mode": self.mode, "days": self.days}


@dataclass(frozen=True)
class ObjectSpec:
    """Desired object content, type, and metadata."""

    key: str
    body: str
    content_type: str = "application/octet-stream"
    metadata: Any = ()

    def __post_init__(self) -> None:
        _validate_key(self.key)
        if not isinstance(self.body, str):
            raise TypeError("object body must be a string")
        if not isinstance(self.content_type, str):
            raise TypeError("content_type must be a string")
        if not self.content_type or len(self.content_type) > 128:
            raise ValueError("content_type must be 1 to 128 characters")
        if "\x00" in self.content_type:
            raise ValueError("content_type must not contain NUL")
        object.__setattr__(self, "metadata", _normalize_metadata(self.metadata))

    @property
    def digest(self) -> str:
        """Return the deterministic SHA-256 hex digest of the UTF-8 body."""
        return hashlib.sha256(self.body.encode("utf-8")).hexdigest()

    @property
    def size(self) -> int:
        """Return the UTF-8 encoded byte length of the body."""
        return len(self.body.encode("utf-8"))

    def signature(self) -> tuple[Any, ...]:
        """Return the fields compared during object reconciliation."""
        return (self.digest, self.size, self.content_type, self.metadata)

    def to_dict(self) -> Dict[str, Any]:
        """Return a body-free mapping describing the object."""
        return {
            "key": self.key,
            "digest": self.digest,
            "size": self.size,
            "content_type": self.content_type,
            "metadata": dict(self.metadata),
        }


@dataclass(frozen=True)
class ObjectRecord:
    """Observed object metadata without content bytes."""

    key: str
    size: int
    digest: str
    content_type: str
    metadata: tuple[tuple[str, str], ...] = ()

    def __post_init__(self) -> None:
        _validate_key(self.key)
        size = _require_int(self.size, "object size")
        if size < 0:
            raise ValueError("object size must be non-negative")
        if not isinstance(self.digest, str) or not HEX_DIGEST_RE.match(self.digest):
            raise ValueError("object digest must be 64 lowercase hex characters")
        if not isinstance(self.content_type, str) or not self.content_type:
            raise ValueError("content_type must be a non-empty string")
        normalized = _normalize_metadata(self.metadata)
        object.__setattr__(self, "metadata", normalized)

    def signature(self) -> tuple[Any, ...]:
        """Return the fields compared against desired object specs."""
        return (self.digest, self.size, self.content_type, self.metadata)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly record mapping."""
        return {
            "key": self.key,
            "size": self.size,
            "digest": self.digest,
            "content_type": self.content_type,
            "metadata": dict(self.metadata),
        }


@dataclass(frozen=True)
class BucketDesired:
    """Complete desired state for one object bucket."""

    name: str
    versioning: bool = False
    retention: RetentionPolicy | None = None
    objects: tuple[ObjectSpec, ...] = ()

    def __post_init__(self) -> None:
        _validate_bucket_name(self.name)
        if not isinstance(self.versioning, bool):
            raise TypeError("versioning must be a boolean")
        retention = self.retention
        if retention is None:
            retention = RetentionPolicy()
        elif not isinstance(retention, RetentionPolicy):
            raise TypeError("retention must be a RetentionPolicy")
        object.__setattr__(self, "retention", retention)
        if isinstance(self.objects, (str, bytes)) or not isinstance(self.objects, Sequence):
            raise TypeError("objects must be a sequence of ObjectSpec")
        seen: set[str] = set()
        items: list[ObjectSpec] = []
        for item in self.objects:
            if not isinstance(item, ObjectSpec):
                raise TypeError("objects must contain ObjectSpec instances")
            if item.key in seen:
                raise ValueError(f"duplicate object key in desired state: {item.key}")
            seen.add(item.key)
            items.append(item)
        object.__setattr__(self, "objects", tuple(sorted(items, key=lambda o: o.key)))

    def objects_by_key(self) -> Dict[str, ObjectSpec]:
        """Return desired objects indexed by key."""
        return {item.key: item for item in self.objects}


@dataclass(frozen=True)
class BucketObservation:
    """Validated observed state of one object bucket."""

    name: str
    versioning: bool
    retention: RetentionPolicy
    objects: tuple[ObjectRecord, ...] = ()

    def __post_init__(self) -> None:
        _validate_bucket_name(self.name)
        if not isinstance(self.versioning, bool):
            raise TypeError("versioning must be a boolean")
        if not isinstance(self.retention, RetentionPolicy):
            raise TypeError("retention must be a RetentionPolicy")
        if isinstance(self.objects, (str, bytes)) or not isinstance(self.objects, Sequence):
            raise TypeError("objects must be a sequence of ObjectRecord")
        seen: set[str] = set()
        items: list[ObjectRecord] = []
        for item in self.objects:
            if not isinstance(item, ObjectRecord):
                raise TypeError("objects must contain ObjectRecord instances")
            if item.key in seen:
                raise ValueError(f"duplicate observed object key: {item.key}")
            seen.add(item.key)
            items.append(item)
        object.__setattr__(self, "objects", tuple(sorted(items, key=lambda o: o.key)))

    def objects_by_key(self) -> Dict[str, ObjectRecord]:
        """Return observed objects indexed by key."""
        return {item.key: item for item in self.objects}

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly observation mapping."""
        return {
            "name": self.name,
            "versioning": self.versioning,
            "retention": self.retention.to_dict(),
            "objects": [item.to_dict() for item in self.objects],
        }


@dataclass(frozen=True)
class BucketDiff:
    """Structured difference between desired and observed bucket state."""

    name: str
    versioning_changed: bool
    desired_versioning: bool
    observed_versioning: bool
    retention_changed: bool
    desired_retention: RetentionPolicy
    observed_retention: RetentionPolicy
    added_objects: tuple[str, ...]
    removed_objects: tuple[str, ...]
    updated_objects: tuple[str, ...]
    converged: bool

    def difference_count(self) -> int:
        """Return the number of distinct desired changes."""
        return (
            int(self.versioning_changed)
            + int(self.retention_changed)
            + len(self.added_objects)
            + len(self.removed_objects)
            + len(self.updated_objects)
        )

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly diff mapping."""
        return {
            "name": self.name,
            "versioning_changed": self.versioning_changed,
            "desired_versioning": self.desired_versioning,
            "observed_versioning": self.observed_versioning,
            "retention_changed": self.retention_changed,
            "desired_retention": self.desired_retention.to_dict(),
            "observed_retention": self.observed_retention.to_dict(),
            "added_objects": list(self.added_objects),
            "removed_objects": list(self.removed_objects),
            "updated_objects": list(self.updated_objects),
            "converged": self.converged,
        }


@dataclass(frozen=True)
class PlanAction:
    """One minimal change in a bucket plan."""

    kind: str
    target: str
    before: Any
    after: Any
    reason: str
    object_spec: ObjectSpec | None = None

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly action description without body bytes."""
        return {
            "kind": self.kind,
            "target": self.target,
            "before": self.before,
            "after": self.after,
            "reason": self.reason,
        }

    def to_provider_action(self) -> Dict[str, Any]:
        """Translate this plan action into the provider action payload."""
        if self.kind == "set_versioning":
            return {"action": "set_versioning", "value": self.after}
        if self.kind == "set_retention":
            return {"action": "set_retention", "value": dict(self.after)}
        if self.kind == "put_object":
            if self.object_spec is None:
                raise ValueError("put_object action requires an object spec")
            return {
                "action": "put_object",
                "key": self.object_spec.key,
                "body": self.object_spec.body,
                "content_type": self.object_spec.content_type,
                "metadata": dict(self.object_spec.metadata),
            }
        if self.kind == "delete_object":
            return {"action": "delete_object", "key": self.target}
        raise ValueError(f"unknown plan action kind: {self.kind}")


@dataclass(frozen=True)
class BucketPlan:
    """Ordered minimal change plan with its source diff."""

    name: str
    actions: tuple[PlanAction, ...]
    diff: BucketDiff
    converged: bool

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly plan mapping."""
        return {
            "name": self.name,
            "actions": [action.to_dict() for action in self.actions],
            "diff": self.diff.to_dict(),
            "converged": self.converged,
        }


@dataclass(frozen=True)
class ApplyResult:
    """Result of applying a bucket plan and re-inspecting state."""

    name: str
    applied_actions: tuple[PlanAction, ...]
    applied_count: int
    before: BucketObservation
    after: BucketObservation
    converged: bool
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly apply result mapping."""
        return {
            "name": self.name,
            "applied_actions": [a.to_dict() for a in self.applied_actions],
            "applied_count": self.applied_count,
            "before": self.before.to_dict(),
            "after": self.after.to_dict(),
            "converged": self.converged,
            "diagnostics": [d.to_dict() for d in self.diagnostics],
        }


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


class BucketProvider:
    """Protocol a real object storage adapter must satisfy."""

    def inspect_bucket(self) -> Dict[str, Any]:
        """Return the observed bucket state mapping."""
        raise NotImplementedError

    def apply_bucket_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        """Apply ordered provider actions atomically and return applied count."""
        raise NotImplementedError


class InMemoryBucketProvider(BucketProvider):
    """Deterministic in-memory object bucket provider stub."""

    def __init__(
        self,
        name: str,
        clock: Callable[[], float],
        versioning: bool = False,
        retention: RetentionPolicy | None = None,
        objects: Mapping[str, ObjectSpec] | Sequence[ObjectSpec] = (),
    ) -> None:
        self.name = _validate_bucket_name(name)
        if not callable(clock):
            raise TypeError("clock must be callable")
        if not isinstance(versioning, bool):
            raise TypeError("versioning must be a boolean")
        retention = RetentionPolicy() if retention is None else retention
        if not isinstance(retention, RetentionPolicy):
            raise TypeError("retention must be a RetentionPolicy")
        self._clock = clock
        self._versioning = versioning
        self._retention = retention
        self._objects: Dict[str, Dict[str, Any]] = {}
        self._revision = 0
        self._applied_actions = 0
        self.audit: list[Dict[str, Any]] = []
        if isinstance(objects, Mapping):
            initial = list(objects.values())
        elif isinstance(objects, (str, bytes)) or not isinstance(objects, Sequence):
            raise TypeError("objects must be a sequence or mapping of ObjectSpec")
        else:
            initial = list(objects)
        for spec in initial:
            if not isinstance(spec, ObjectSpec):
                raise TypeError("objects must contain ObjectSpec instances")
            if spec.key in self._objects:
                raise ValueError(f"duplicate initial object key: {spec.key}")
            self._objects[spec.key] = self._record_from_spec(spec, 0.0)

    @staticmethod
    def _record_from_spec(spec: ObjectSpec, timestamp: float) -> Dict[str, Any]:
        return {
            "key": spec.key,
            "size": spec.size,
            "digest": spec.digest,
            "content_type": spec.content_type,
            "metadata": dict(spec.metadata),
            "last_modified": timestamp,
        }

    def inspect_bucket(self) -> Dict[str, Any]:
        """Return a deep copy of the current bucket state."""
        return {
            "name": self.name,
            "versioning": self._versioning,
            "retention": self._retention.to_dict(),
            "objects": [
                {
                    "key": record["key"],
                    "size": record["size"],
                    "digest": record["digest"],
                    "content_type": record["content_type"],
                    "metadata": dict(record["metadata"]),
                }
                for key, record in sorted(self._objects.items())
            ],
            "revision": self._revision,
            "applied_actions": self._applied_actions,
        }

    def _simulate(
        self,
        actions: Sequence[Mapping[str, Any]],
        timestamp: float,
    ) -> tuple[bool, RetentionPolicy, Dict[str, Dict[str, Any]], list[Dict[str, Any]]]:
        versioning = self._versioning
        retention = self._retention
        objects = {key: dict(record) for key, record in self._objects.items()}
        audit: list[Dict[str, Any]] = []
        for index, action in enumerate(actions):
            if not isinstance(action, Mapping):
                raise TypeError(f"action {index} must be a mapping")
            kind = action.get("action")
            if kind == "set_versioning":
                value = action.get("value")
                if not isinstance(value, bool):
                    raise TypeError("set_versioning value must be a boolean")
                versioning = value
                audit.append({"action": kind, "value": value, "timestamp": timestamp})
            elif kind == "set_retention":
                retention = RetentionPolicy.from_mapping(action.get("value"))
                audit.append(
                    {
                        "action": kind,
                        "value": retention.to_dict(),
                        "timestamp": timestamp,
                    }
                )
            elif kind == "put_object":
                if "key" not in action or "body" not in action:
                    raise ValueError("put_object requires key and body")
                spec = ObjectSpec(
                    key=action["key"],
                    body=action["body"],
                    content_type=action.get("content_type", "application/octet-stream"),
                    metadata=action.get("metadata", {}),
                )
                objects[spec.key] = self._record_from_spec(spec, timestamp)
                audit.append(
                    {
                        "action": kind,
                        "key": spec.key,
                        "digest": spec.digest,
                        "timestamp": timestamp,
                    }
                )
            elif kind == "delete_object":
                key = _validate_key(action.get("key"))
                if key not in objects:
                    raise ValueError(f"cannot delete missing object: {key}")
                del objects[key]
                audit.append(
                    {"action": kind, "key": key, "timestamp": timestamp}
                )
            else:
                raise ValueError(f"unknown provider action: {kind!r}")
        return versioning, retention, objects, audit

    def apply_bucket_plan(self, actions: Sequence[Mapping[str, Any]]) -> int:
        """Validate all actions atomically, then commit and stamp audit entries."""
        if isinstance(actions, (str, bytes)) or not isinstance(actions, Sequence):
            raise TypeError("actions must be a sequence of mappings")
        if not actions:
            return 0
        timestamp = _read_clock(self._clock)
        versioning, retention, objects, audit = self._simulate(actions, timestamp)
        self._versioning = versioning
        self._retention = retention
        self._objects = objects
        self._revision += 1
        self._applied_actions += len(actions)
        self.audit.extend(audit)
        return len(actions)


def _require_provider(provider: Any) -> BucketProvider:
    if not isinstance(provider, BucketProvider):
        raise TypeError("provider must be a BucketProvider")
    return provider


def _observation_from_raw(raw: Any) -> BucketObservation:
    if not isinstance(raw, Mapping):
        raise TypeError("bucket observation must be a mapping")
    for field in ("name", "versioning", "retention", "objects"):
        if field not in raw:
            raise ValueError(f"bucket observation missing {field}")
    raw_objects = raw["objects"]
    if isinstance(raw_objects, (str, bytes)) or not isinstance(raw_objects, Sequence):
        raise TypeError("observation objects must be a sequence")
    records: list[ObjectRecord] = []
    for index, item in enumerate(raw_objects):
        if not isinstance(item, Mapping):
            raise TypeError(f"observed object {index} must be a mapping")
        for field in ("key", "size", "digest", "content_type"):
            if field not in item:
                raise ValueError(f"observed object missing {field}")
        records.append(
            ObjectRecord(
                key=item["key"],
                size=item["size"],
                digest=item["digest"],
                content_type=item["content_type"],
                metadata=item.get("metadata", {}),
            )
        )
    return BucketObservation(
        name=raw["name"],
        versioning=raw["versioning"],
        retention=RetentionPolicy.from_mapping(raw["retention"]),
        objects=tuple(records),
    )


def inspect_bucket(provider: BucketProvider) -> BucketObservation:
    """Inspect a bucket provider and return a validated observation."""
    target = _require_provider(provider)
    return _observation_from_raw(target.inspect_bucket())


def _require_desired(desired: Any) -> BucketDesired:
    if not isinstance(desired, BucketDesired):
        raise TypeError("desired must be a BucketDesired")
    return desired


def _compute_diff(
    observed: BucketObservation,
    desired: BucketDesired,
) -> BucketDiff:
    if observed.name != desired.name:
        raise ValueError(
            f"observed bucket {observed.name!r} does not match desired {desired.name!r}"
        )
    observed_objects = observed.objects_by_key()
    desired_objects = desired.objects_by_key()
    observed_keys = set(observed_objects)
    desired_keys = set(desired_objects)
    added = tuple(sorted(desired_keys - observed_keys))
    removed = tuple(sorted(observed_keys - desired_keys))
    updated = tuple(
        sorted(
            key
            for key in desired_keys & observed_keys
            if desired_objects[key].signature() != observed_objects[key].signature()
        )
    )
    versioning_changed = observed.versioning != desired.versioning
    retention_changed = observed.retention != desired.retention
    converged = not (
        versioning_changed or retention_changed or added or removed or updated
    )
    return BucketDiff(
        name=desired.name,
        versioning_changed=versioning_changed,
        desired_versioning=desired.versioning,
        observed_versioning=observed.versioning,
        retention_changed=retention_changed,
        desired_retention=desired.retention,
        observed_retention=observed.retention,
        added_objects=added,
        removed_objects=removed,
        updated_objects=updated,
        converged=converged,
    )


def _build_plan(observed: BucketObservation, desired: BucketDesired) -> BucketPlan:
    diff = _compute_diff(observed, desired)
    actions: list[PlanAction] = []
    if diff.versioning_changed:
        actions.append(
            PlanAction(
                kind="set_versioning",
                target=desired.name,
                before=observed.versioning,
                after=desired.versioning,
                reason="versioning differs",
            )
        )
    if diff.retention_changed:
        actions.append(
            PlanAction(
                kind="set_retention",
                target=desired.name,
                before=observed.retention.to_dict(),
                after=desired.retention.to_dict(),
                reason="retention policy differs",
            )
        )
    observed_objects = observed.objects_by_key()
    desired_objects = desired.objects_by_key()
    for key in sorted(set(diff.added_objects) | set(diff.updated_objects)):
        spec = desired_objects[key]
        previous = observed_objects[key].digest if key in observed_objects else None
        reason = "object missing" if key in diff.added_objects else "object differs"
        actions.append(
            PlanAction(
                kind="put_object",
                target=key,
                before=previous,
                after=spec.digest,
                reason=reason,
                object_spec=spec,
            )
        )
    for key in diff.removed_objects:
        actions.append(
            PlanAction(
                kind="delete_object",
                target=key,
                before=observed_objects[key].digest,
                after=None,
                reason="object not in desired state",
            )
        )
    return BucketPlan(
        name=desired.name,
        actions=tuple(actions),
        diff=diff,
        converged=diff.converged,
    )


def plan_bucket(provider: BucketProvider, desired: BucketDesired) -> BucketPlan:
    """Compute a minimal ordered plan from observed state to desired state."""
    spec = _require_desired(desired)
    observed = inspect_bucket(provider)
    return _build_plan(observed, spec)


def bucket_diff(provider: BucketProvider, desired: BucketDesired) -> BucketDiff:
    """Return the structured difference between provider and desired state."""
    spec = _require_desired(desired)
    observed = inspect_bucket(provider)
    return _compute_diff(observed, spec)


def apply_bucket(
    provider: BucketProvider,
    desired: BucketDesired,
    plan: BucketPlan | None = None,
) -> ApplyResult:
    """Apply a bucket plan, re-inspect, and report convergence."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    before = inspect_bucket(target)
    if plan is None:
        active_plan = _build_plan(before, spec)
    else:
        if not isinstance(plan, BucketPlan):
            raise TypeError("plan must be a BucketPlan")
        if plan.name != spec.name:
            raise ValueError("plan name does not match desired bucket name")
        active_plan = plan
    diagnostics: list[Diagnostic] = []
    if not active_plan.actions:
        diagnostics.append(
            Diagnostic(
                code="bucket.converged",
                severity="info",
                message="no actions required; provider untouched",
                details=(("bucket", spec.name),),
            )
        )
        return ApplyResult(
            name=spec.name,
            applied_actions=(),
            applied_count=0,
            before=before,
            after=before,
            converged=active_plan.converged and _compute_diff(before, spec).converged,
            diagnostics=tuple(diagnostics),
        )
    payload = [action.to_provider_action() for action in active_plan.actions]
    applied_count = target.apply_bucket_plan(payload)
    if (
        isinstance(applied_count, bool)
        or not isinstance(applied_count, int)
        or applied_count < 0
        or applied_count > len(payload)
    ):
        raise ValueError("provider returned an invalid applied action count")
    after = inspect_bucket(target)
    post_diff = _compute_diff(after, spec)
    if applied_count == len(payload):
        diagnostics.append(
            Diagnostic(
                code="bucket.applied",
                severity="info",
                message="provider applied all planned actions",
                details=(("actions", applied_count),),
            )
        )
    else:
        diagnostics.append(
            Diagnostic(
                code="bucket.partial_apply",
                severity="warning",
                message="provider applied fewer actions than planned",
                details=(("applied", applied_count), ("planned", len(payload))),
            )
        )
    if not post_diff.converged:
        diagnostics.append(
            Diagnostic(
                code="bucket.not_converged",
                severity="warning",
                message="state still differs after apply",
                details=(("differences", post_diff.difference_count()),),
            )
        )
    return ApplyResult(
        name=spec.name,
        applied_actions=active_plan.actions if applied_count else (),
        applied_count=applied_count,
        before=before,
        after=after,
        converged=post_diff.converged,
        diagnostics=tuple(diagnostics),
    )
```

## Tests

### Input

```yaml
bucket: reports
versioning: true
retention: {mode: governance, days: 30}
objects:
  - key: daily/summary.txt
    body: hello
    content_type: text/plain
```

### Expected

```yaml
plan_kinds: [set_versioning, set_retention, put_object]
converged: true
applied_count: 3
```

```python
class FixedClock:
    def __init__(self, start: float = 100.0) -> None:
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


def make_desired():
    return BucketDesired(
        name="reports",
        versioning=True,
        retention=RetentionPolicy("governance", 30),
        objects=(
            ObjectSpec("daily/summary.txt", "hello", "text/plain"),
            ObjectSpec("daily/detail.txt", "world", "text/plain", {"tier": "hot"}),
        ),
    )


def test_inspect_plan_apply_and_idempotence():
    clock = FixedClock(100.0)
    provider = InMemoryBucketProvider("reports", clock)
    desired = make_desired()
    observed = inspect_bucket(provider)
    assert observed.name == "reports"
    assert observed.versioning is False
    assert observed.retention == RetentionPolicy()
    assert observed.objects == ()
    diff = bucket_diff(provider, desired)
    assert diff.added_objects == ("daily/detail.txt", "daily/summary.txt")
    assert diff.removed_objects == () and diff.updated_objects == ()
    assert diff.versioning_changed and diff.retention_changed
    assert diff.difference_count() == 4 and not diff.converged
    plan = plan_bucket(provider, desired)
    assert [action.kind for action in plan.actions] == [
        "set_versioning",
        "set_retention",
        "put_object",
        "put_object",
    ]
    assert [action.target for action in plan.actions[2:]] == [
        "daily/detail.txt",
        "daily/summary.txt",
    ]
    result = apply_bucket(provider, desired, plan)
    assert result.applied_count == 4
    assert result.converged is True
    assert result.before.versioning is False
    assert result.after.versioning is True
    assert result.after.retention == RetentionPolicy("governance", 30)
    assert [obj.key for obj in result.after.objects] == [
        "daily/detail.txt",
        "daily/summary.txt",
    ]
    assert result.diagnostics[0].code == "bucket.applied"
    assert provider._revision == 1
    assert [entry["timestamp"] for entry in provider.audit] == [100.0] * 4
    assert clock.reads == 1
    again = plan_bucket(provider, desired)
    assert again.converged and again.actions == ()
    noop = apply_bucket(provider, desired)
    assert noop.applied_count == 0 and noop.converged is True
    assert noop.diagnostics[0].code == "bucket.converged"
    assert provider._revision == 1


def test_minimal_plan_only_changed_objects():
    clock = FixedClock()
    initial = (
        ObjectSpec("keep.txt", "same", "text/plain"),
        ObjectSpec("change.txt", "old", "text/plain"),
        ObjectSpec("meta.txt", "body", "text/plain", {"v": "1"}),
        ObjectSpec("remove.txt", "gone", "text/plain"),
    )
    provider = InMemoryBucketProvider("reports", clock, objects=initial)
    desired = BucketDesired(
        name="reports",
        objects=(
            ObjectSpec("keep.txt", "same", "text/plain"),
            ObjectSpec("change.txt", "new", "text/plain"),
            ObjectSpec("meta.txt", "body", "text/plain", {"v": "2"}),
            ObjectSpec("add.txt", "fresh", "text/plain"),
        ),
    )
    diff = bucket_diff(provider, desired)
    assert diff.added_objects == ("add.txt",)
    assert diff.removed_objects == ("remove.txt",)
    assert diff.updated_objects == ("change.txt", "meta.txt")
    assert not diff.versioning_changed and not diff.retention_changed
    plan = plan_bucket(provider, desired)
    assert [action.kind for action in plan.actions] == [
        "put_object",
        "put_object",
        "put_object",
        "delete_object",
    ]
    assert [action.target for action in plan.actions] == [
        "add.txt",
        "change.txt",
        "meta.txt",
        "remove.txt",
    ]
    result = apply_bucket(provider, desired)
    assert result.applied_count == 4 and result.converged is True
    assert provider.inspect_bucket()["applied_actions"] == 4
    assert "keep.txt" not in [action.target for action in plan.actions]


def test_plan_action_provider_translation_and_stale_plan():
    clock = FixedClock()
    provider = InMemoryBucketProvider("reports", clock)
    desired = BucketDesired(
        name="reports",
        objects=(ObjectSpec("a.txt", "alpha"),),
    )
    plan = plan_bucket(provider, desired)
    action = plan.actions[0]
    assert action.kind == "put_object"
    assert action.reason == "object missing"
    payload = action.to_provider_action()
    assert payload["action"] == "put_object" and payload["key"] == "a.txt"
    assert payload["body"] == "alpha"
    result = apply_bucket(provider, desired, plan)
    assert result.converged and result.applied_count == 1
    empty = plan_bucket(provider, desired)
    stale = BucketPlan("reports", empty.actions, empty.diff, True)
    other = BucketDesired(name="other", objects=())
    expect_error(ValueError, lambda: apply_bucket(provider, other, stale))


def test_retention_and_versioning_boundaries():
    assert RetentionPolicy() == RetentionPolicy("none", 0)
    assert RetentionPolicy("compliance", 3650).days == 3650
    expect_error(ValueError, lambda: RetentionPolicy("none", 1))
    expect_error(ValueError, lambda: RetentionPolicy("governance", 0))
    expect_error(ValueError, lambda: RetentionPolicy("compliance", 3651))
    expect_error(ValueError, lambda: RetentionPolicy("unknown", 1))
    expect_error(TypeError, lambda: RetentionPolicy(1, 1))
    expect_error(TypeError, lambda: RetentionPolicy("governance", True))
    expect_error(TypeError, lambda: RetentionPolicy.from_mapping([]))
    expect_error(ValueError, lambda: RetentionPolicy.from_mapping({"mode": "none"}))
    clock = FixedClock()
    provider = InMemoryBucketProvider(
        "reports", clock, versioning=True, retention=RetentionPolicy("compliance", 10)
    )
    desired = BucketDesired(
        "reports", versioning=False, retention=RetentionPolicy("none", 0)
    )
    plan = plan_bucket(provider, desired)
    assert [a.kind for a in plan.actions] == ["set_versioning", "set_retention"]
    result = apply_bucket(provider, desired)
    assert result.converged is True
    assert result.after.versioning is False
    assert result.after.retention == RetentionPolicy("none", 0)


def test_desired_and_object_validation():
    for bad in ("ab", "A" * 4, "-abc", "abc-", "a..b", "a_b", "x" * 64):
        expect_error(ValueError, lambda v=bad: BucketDesired(v))
    expect_error(TypeError, lambda: BucketDesired(123))
    expect_error(TypeError, lambda: BucketDesired("reports", versioning="yes"))
    expect_error(TypeError, lambda: BucketDesired("reports", retention={"mode": "none"}))
    expect_error(TypeError, lambda: BucketDesired("reports", objects="abc"))
    expect_error(TypeError, lambda: BucketDesired("reports", objects=(object(),)))
    expect_error(
        ValueError,
        lambda: BucketDesired(
            "reports",
            objects=(ObjectSpec("a", "1"), ObjectSpec("a", "2")),
        ),
    )
    for bad_key in ("", "/abs", "a\x00b", "a/../b", "a/./b", "x" * 1025):
        expect_error(ValueError, lambda v=bad_key: ObjectSpec(v, "body"))
    expect_error(TypeError, lambda: ObjectSpec(1, "body"))
    expect_error(TypeError, lambda: ObjectSpec("key", b"body"))
    expect_error(ValueError, lambda: ObjectSpec("key", "body", ""))
    expect_error(ValueError, lambda: ObjectSpec("key", "body", "text/plain\x00"))
    expect_error(TypeError, lambda: ObjectSpec("key", "body", metadata=[("a", 1)]))
    expect_error(ValueError, lambda: ObjectSpec("key", "body", metadata=[("a", "1"), ("a", "2")]))
    spec = ObjectSpec("key", "héllo", metadata={"b": "2", "a": "1"})
    assert spec.metadata == (("a", "1"), ("b", "2"))
    assert spec.size == len("héllo".encode("utf-8"))
    assert len(spec.digest) == 64


def test_observation_validation_errors():
    class RawProvider(BucketProvider):
        def __init__(self, raw):
            self.raw = raw

        def inspect_bucket(self):
            return self.raw

        def apply_bucket_plan(self, actions):
            return len(actions)

    good = {
        "name": "reports",
        "versioning": False,
        "retention": {"mode": "none", "days": 0},
        "objects": [],
    }
    assert inspect_bucket(RawProvider(good)).name == "reports"
    bad_cases = [
        (None, TypeError),
        ({}, ValueError),
        ({**good, "name": "Bad_Name"}, ValueError),
        ({**good, "versioning": "no"}, TypeError),
        ({**good, "retention": {"mode": "none", "days": 1}}, ValueError),
        ({**good, "objects": "nope"}, TypeError),
        ({**good, "objects": [{"key": "a"}]}, ValueError),
        ({**good, "objects": [{"key": "a", "size": 1, "digest": "zz", "content_type": "x"}]}, ValueError),
        ({**good, "objects": [
            {"key": "a", "size": 1, "digest": "0" * 64, "content_type": "x"},
            {"key": "a", "size": 1, "digest": "0" * 64, "content_type": "x"},
        ]}, ValueError),
    ]
    for raw, error_type in bad_cases:
        expect_error(error_type, lambda obs=raw: inspect_bucket(RawProvider(obs)))
    expect_error(TypeError, lambda: inspect_bucket(object()))
    desired = BucketDesired("other")
    expect_error(
        ValueError, lambda: bucket_diff(RawProvider(good), desired)
    )
    expect_error(TypeError, lambda: plan_bucket(RawProvider(good), object()))
    expect_error(TypeError, lambda: apply_bucket(RawProvider(good), desired, object()))


def test_provider_apply_is_atomic_and_validates_actions():
    clock = FixedClock(200.0)
    provider = InMemoryBucketProvider(
        "reports", clock, objects=(ObjectSpec("keep.txt", "value"),)
    )
    good_put = {
        "action": "put_object",
        "key": "new.txt",
        "body": "fresh",
        "content_type": "text/plain",
    }
    bad_delete = {"action": "delete_object", "key": "missing.txt"}
    expect_error(ValueError, lambda: provider.apply_bucket_plan([good_put, bad_delete]))
    state = provider.inspect_bucket()
    assert [obj["key"] for obj in state["objects"]] == ["keep.txt"]
    assert state["revision"] == 0
    assert provider.audit == []
    expect_error(
        ValueError, lambda: provider.apply_bucket_plan([{"action": "unknown"}])
    )
    expect_error(
        TypeError, lambda: provider.apply_bucket_plan("not-actions")
    )
    expect_error(
        TypeError,
        lambda: provider.apply_bucket_plan(
            [{"action": "set_versioning", "value": "yes"}]
        ),
    )
    assert provider.inspect_bucket()["revision"] == 0
    applied = provider.apply_bucket_plan(
        [{"action": "set_versioning", "value": True}]
    )
    assert applied == 1
    assert provider.inspect_bucket()["versioning"] is True
    assert provider.apply_bucket_plan([]) == 0
    assert provider.inspect_bucket()["revision"] == 1


def test_provider_clock_and_failure_paths():
    clock = FixedClock()
    provider = InMemoryBucketProvider("reports", clock)
    clock.now = float("nan")
    expect_error(
        ValueError,
        lambda: provider.apply_bucket_plan(
            [{"action": "put_object", "key": "a", "body": "x"}]
        ),
    )
    assert provider.inspect_bucket()["revision"] == 0
    clock.now = 300.0

    class ExplodingProvider(InMemoryBucketProvider):
        def apply_bucket_plan(self, actions):
            raise RuntimeError("storage offline")

    broken = ExplodingProvider("reports", clock)
    desired = BucketDesired("reports", objects=(ObjectSpec("a", "x"),))
    expect_error(RuntimeError, lambda: apply_bucket(broken, desired))
    assert broken.inspect_bucket()["revision"] == 0
    expect_error(TypeError, lambda: InMemoryBucketProvider("reports", "clock"))
    expect_error(ValueError, lambda: InMemoryBucketProvider("reports", clock, objects=(ObjectSpec("a", "1"), ObjectSpec("a", "2"))))


def test_metadata_and_content_type_changes_are_updates():
    clock = FixedClock()
    provider = InMemoryBucketProvider(
        "reports",
        clock,
        objects=(ObjectSpec("doc", "body", "text/plain", {"owner": "a"}),),
    )
    desired = BucketDesired(
        "reports",
        objects=(ObjectSpec("doc", "body", "application/json", {"owner": "a"}),),
    )
    diff = bucket_diff(provider, desired)
    assert diff.updated_objects == ("doc",)
    assert diff.added_objects == () and diff.removed_objects == ()
    result = apply_bucket(provider, desired)
    assert result.converged is True
    assert result.after.objects[0].content_type == "application/json"
```

## Examples

### Create, verify, and converge an object bucket

```python
class ExampleClock:
    now = 1000.0

    def __call__(self) -> float:
        return self.now


clock = ExampleClock()
provider = InMemoryBucketProvider("reports", clock)
desired = BucketDesired(
    name="reports",
    versioning=True,
    retention=RetentionPolicy("governance", 30),
    objects=(
        ObjectSpec("daily/summary.txt", "hello", "text/plain", {"tier": "hot"}),
        ObjectSpec("daily/detail.txt", "world", "text/plain"),
    ),
)
plan = plan_bucket(provider, desired)
print("actions:", [(action.kind, action.target) for action in plan.actions])
result = apply_bucket(provider, desired, plan)
print("applied:", result.applied_count, "converged:", result.converged)
print("diff:", bucket_diff(provider, desired).to_dict())
```

### Minimal drift correction

```python
clock = ExampleClock()
provider = InMemoryBucketProvider(
    "reports",
    clock,
    objects=(
        ObjectSpec("keep.txt", "same"),
        ObjectSpec("stale.txt", "old"),
        ObjectSpec("extra.txt", "leftover"),
    ),
)
desired = BucketDesired(
    name="reports",
    objects=(ObjectSpec("keep.txt", "same"), ObjectSpec("stale.txt", "new")),
)
diff = bucket_diff(provider, desired)
print("added:", diff.added_objects, "removed:", diff.removed_objects)
print("updated:", diff.updated_objects)
result = apply_bucket(provider, desired)
print("applied:", [action.kind for action in result.applied_actions])
print("revision:", provider.inspect_bucket()["revision"])
```

### Validation rejects invalid bucket and policy inputs

```python
attempts = (
    ("bad bucket", lambda: BucketDesired("Bad_Name")),
    ("bad retention", lambda: RetentionPolicy("none", 7)),
    ("bad key", lambda: ObjectSpec("../escape", "body")),
    ("duplicate key", lambda: BucketDesired("reports", objects=(
        ObjectSpec("a", "1"), ObjectSpec("a", "2")))),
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
| Frontmatter identity and capabilities | Conformant | `example-bucket-resource`, four declared capabilities |
| Desired versus observed reconciliation | Conformant | `BucketDesired`, `BucketObservation`, `BucketDiff` comparisons |
| Objects, versioning, retention | Conformant | Plan/apply tests cover all three dimensions |
| Minimal change plan | Conformant | Unchanged object excluded; only changed fields produce actions |
| Deterministic apply and diff | Conformant | Fixed ordering and fixed-clock audit timestamps tested |
| Atomic provider stub | Conformant | Invalid action list leaves state, revision, audit untouched |
| Validation and diagnostics | Conformant | Invalid names, policies, keys, observations, and failed apply tested |
| No external side effects | Conformant | Standard library only; body digests computed in memory |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid bucket name, object key, or retention policy | Constructor raises `TypeError` or `ValueError` | Correct the desired specification |
| Duplicate desired or observed object keys | Raises `ValueError` during validation | Keep keys unique in both states |
| Observed bucket name differs from desired | `ValueError` before planning or applying | Point provider at the intended bucket |
| Malformed provider observation | `TypeError` or `ValueError`; no plan produced | Fix adapter response fields |
| Provider action list invalid or non-atomic | Provider simulation raises and commits nothing | Correct plan or provider adapter |
| Clock non-callable or non-finite | Error before provider state changes | Provide a finite injected clock |
| Provider apply raises | Exception propagates from `apply_bucket` | Restore provider and retry plan |
| Provider applies fewer actions than planned | Warning diagnostic and non-converged result possible | Inspect `after` observation and re-plan |
| Bucket already converged | Empty plan; provider untouched; revision unchanged | No action required |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `RetentionPolicy` | `RetentionPolicy(mode="none", days=0)` | Validated policy record |
| `ObjectSpec` | `ObjectSpec(key, body, content_type="application/octet-stream", metadata=())` | Validated desired object |
| `BucketDesired` | `BucketDesired(name, versioning=False, retention=None, objects=())` | Normalized desired state |
| `InMemoryBucketProvider` | `InMemoryBucketProvider(name, clock, versioning=False, retention=None, objects=())` | Provider stub |
| `inspect_bucket` | `inspect_bucket(provider)` | `BucketObservation` |
| `plan_bucket` | `plan_bucket(provider, desired)` | `BucketPlan` |
| `apply_bucket` | `apply_bucket(provider, desired, plan=None)` | `ApplyResult` |
| `bucket_diff` | `bucket_diff(provider, desired)` | `BucketDiff` |

## Related Modules

- [Managed Queue](./resource.mam) — original queue reconciliation resource
- [Secret Rotation Resource](./secret-resource.mam) — sibling injected-clock lifecycle resource
- [DNS Record Resource](./dns-resource.mam) — sibling minimal-change plan resource
- [Compute Cluster Resource](./cluster-resource.mam) — sibling scaling resource
- [Resource System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Resource templates](../../../templates/resource/)
- [Resource example README](../README.md)
- [TTL Cache Component](../../component/modules/cache.mam)
