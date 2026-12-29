---
# MAM Metadata
id: example-secret-resource
name: Secret Rotation Resource
version: 2.0.0
type: resource

author: MAM Team

description: >
  A secret rotation resource that tracks metadata-only secret versions with an
  injected clock, plans and applies rotation and retirement actions, reports
  rotation status and redacted diagnostics, and rejects providers that expose
  secret material. It never stores or generates real secret values.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - resource
  - secret

dependencies: []

capabilities:
  - inspect_secret
  - plan_rotation
  - rotate_secret
  - rotation_status

permissions:
  filesystem:
    - read
---

# Secret Rotation Resource

## Purpose

Secret rotation is a lifecycle problem: the runtime tracks which opaque
version is current, when it was created, when it becomes due, and how many
older versions may remain. This module manages that lifecycle without ever
handling secret material. Provider observations contain only version ids,
creation timestamps, and synthetic fingerprints; any provider payload that
contains value, secret, plaintext, password, token, material, or credential
fields is rejected before planning.

The injected clock drives all due, grace, and overdue decisions. Rotation is
planned as a minimal ordered action list containing an optional `rotate`
action followed by oldest-first `retire` actions for stale or surplus
versions. Applying a plan creates a new metadata version through the provider,
retires planned versions, re-inspects, and reports redacted diagnostics. The
`InMemorySecretProvider` stub is fully deterministic and stores no secret
values at all.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider | object | Yes | Object exposing inspect, rotate, and retire metadata operations |
| policy | object | Yes | `RotationPolicy` with interval, grace, and retained version limit |
| clock | object | Yes | Zero-argument callable returning finite non-negative seconds |
| name | string | Yes | Secret resource name, 1-128 safe path characters |
| versions | array | No | Initial metadata-only version mappings for the provider stub |
| created_at | number | No | Injected timestamp supplied by the resource during rotation |
| version_id | string | No | Optional deterministic provider-stub version identifier |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| observation | object | `SecretObservation` with versions ordered newest first |
| status | object | `RotationStatus` with state, due/stale timestamps, overdue seconds |
| plan | object | `RotationPlan` with ordered rotate/retire actions and convergence |
| rotated | boolean | True when a new metadata version was created during apply |
| retired_versions | array | Version ids removed by the provider during apply |
| new_version | object | Redacted metadata for the newly rotated version, if any |
| missing_retirements | array | Planned retirements the provider reported as absent |
| converged | boolean | True when re-inspection yields no further actions |
| diagnostics | array | Structured `Diagnostic` mappings with redacted details |

## Capabilities

### inspect_secret

Read provider metadata into a frozen `SecretObservation`. Validate the secret
name, reject any forbidden secret-material keys at top level or inside version
records, validate each `SecretVersion`, enforce unique ids, and require
newest-first timestamp ordering. No value or fingerprint secret ever enters
the model.

### plan_rotation

Read the clock once, inspect the provider, compute `RotationStatus`, and build
a pure `RotationPlan`. A `rotate` action is planned when the secret is
missing, due, or overdue. `retire` actions are planned oldest first for
versions that are stale or fall beyond `retain_versions`, counting the
hypothetical new version as one slot. A healthy, clean secret plans nothing.

### rotate_secret

Apply the rotation plan using the same single clock reading. If no actions
are required the provider is untouched and a no-op result is returned.
Otherwise the resource calls `rotate_secret(created_at=now)` for the rotate
action, retires planned version ids, re-inspects, recomputes status and
convergence, and reports redacted diagnostics without exposing fingerprints.

### rotation_status

Return the lifecycle state at the current injected time: `missing` when no
version exists, `healthy` before the due instant, `due` inside the grace
window starting at the due instant, and `overdue` once the stale instant is
reached. The status includes due and stale timestamps, seconds until due,
seconds overdue, whether rotation is required, and version count.

## Rules

- Secret material is forbidden everywhere: provider observations and rotate
  results must not contain `value`, `secret`, `secret_value`, `plaintext`,
  `material`, `password`, `token`, or `credential` keys in any casing.
- Secret names are 1-128 characters starting alphanumeric and containing only
  letters, digits, dot, underscore, slash, and hyphen.
- Version ids are 1-128 characters starting alphanumeric with letters, digits,
  dot, underscore, and hyphen; duplicate version ids raise `ValueError`.
- Fingerprints must be 8-64 lowercase hex characters and are always redacted
  to the first eight characters plus `...` in serialized output.
- Creation timestamps must be finite non-negative numbers and observations
  must be ordered newest first; out-of-order observations raise `ValueError`.
- `interval_days` is 1-3650, `grace_days` is 0-3650, and `retain_versions` is
  1-10; wrong types raise `TypeError` and out-of-range values `ValueError`.
- Due time is `created_at + interval_days * 86400`; stale time adds
  `grace_days * 86400`. Rotation is required for `missing`, `due`, and
  `overdue` states.
- Retention counts the newly rotated version as a slot, so
  `retain_versions == 1` retires the previous current version when rotating.
- Plans are deterministic and minimal: one `rotate` first, then `retire`
  actions sorted oldest first; converged plans contain zero actions.
- Clock is read exactly once per capability call and must return finite
  non-negative seconds; invalid clocks raise before any provider mutation.
- Provider exceptions propagate unchanged; no network, filesystem, or real
  cryptographic secret generation is used.

## Workflow

```mermaid
flowchart TD
    A[plan_rotation or rotate_secret] --> B[read injected clock once]
    B --> C[provider inspect_secret metadata]
    C --> D{forbidden secret keys}
    D -->|yes| X[raise ValueError]
    D -->|no| E[validate versions newest first]
    E --> F[compute RotationStatus]
    F --> G{missing due or overdue}
    G -->|yes| H[add rotate action]
    G -->|no| I[no rotate action]
    H --> J[mark stale or surplus versions retire oldest first]
    I --> J
    J --> K{plan converged}
    K -->|yes| L[return no-op result]
    K -->|no| M{apply requested}
    M -->|no| N[return RotationPlan]
    M -->|yes| O[provider rotate metadata]
    O --> P[retire planned version ids]
    P --> Q[re-inspect and recompute status]
    Q --> R[return redacted RotationResult]
```

## Python

```python
"""Secret rotation metadata resource with redaction and injected clock."""

import hashlib
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Mapping, Sequence

__all__ = [
    "Diagnostic",
    "InMemorySecretProvider",
    "RotationAction",
    "RotationPlan",
    "RotationPolicy",
    "RotationResult",
    "RotationStatus",
    "SecretObservation",
    "SecretProvider",
    "SecretVersion",
    "inspect_secret",
    "plan_rotation",
    "redact_fingerprint",
    "rotate_secret",
    "rotation_status",
]

SECONDS_PER_DAY = 86_400.0
MAX_INTERVAL_DAYS = 3650
MAX_GRACE_DAYS = 3650
MIN_RETAINED_VERSIONS = 1
MAX_RETAINED_VERSIONS = 10
SECRET_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$")
VERSION_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
FINGERPRINT_RE = re.compile(r"^[0-9a-f]{8,64}$")
FORBIDDEN_SECRET_KEYS = frozenset(
    {
        "value",
        "secret",
        "secret_value",
        "plaintext",
        "material",
        "password",
        "token",
        "credential",
    }
)


def _require_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    return value


def _validate_secret_name(name: Any) -> str:
    if not isinstance(name, str):
        raise TypeError("secret name must be a string")
    if not SECRET_NAME_RE.match(name):
        raise ValueError("secret name has invalid format")
    return name


def _validate_version_id(version_id: Any) -> str:
    if not isinstance(version_id, str):
        raise TypeError("version_id must be a string")
    if not VERSION_ID_RE.match(version_id):
        raise ValueError("version_id has invalid format")
    return version_id


def _validate_fingerprint(fingerprint: Any) -> str:
    if not isinstance(fingerprint, str):
        raise TypeError("fingerprint must be a string")
    if not FINGERPRINT_RE.match(fingerprint):
        raise ValueError("fingerprint must be 8-64 lowercase hex characters")
    return fingerprint


def _validate_created_at(created_at: Any) -> float:
    if isinstance(created_at, bool) or not isinstance(created_at, (int, float)):
        raise TypeError("created_at must be a number")
    value = float(created_at)
    if not math.isfinite(value) or value < 0.0:
        raise ValueError("created_at must be finite and non-negative")
    return value


def _read_clock(clock: Any) -> float:
    if not callable(clock):
        raise TypeError("clock must be callable")
    raw = clock()
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        raise TypeError("clock must return a number")
    value = float(raw)
    if not math.isfinite(value) or value < 0.0:
        raise ValueError("clock must return finite non-negative seconds")
    return value


def _reject_secret_keys(mapping: Mapping[str, Any], label: str) -> None:
    for key in mapping:
        if isinstance(key, str) and key.casefold() in FORBIDDEN_SECRET_KEYS:
            raise ValueError(f"{label} must not contain secret material key {key!r}")


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic with redaction-safe details."""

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
class RotationPolicy:
    """Rotation interval, grace window, and retained version count."""

    interval_days: int
    grace_days: int = 0
    retain_versions: int = 2

    def __post_init__(self) -> None:
        interval = _require_int(self.interval_days, "interval_days")
        grace = _require_int(self.grace_days, "grace_days")
        retained = _require_int(self.retain_versions, "retain_versions")
        if not 1 <= interval <= MAX_INTERVAL_DAYS:
            raise ValueError(f"interval_days must be 1 to {MAX_INTERVAL_DAYS}")
        if not 0 <= grace <= MAX_GRACE_DAYS:
            raise ValueError(f"grace_days must be 0 to {MAX_GRACE_DAYS}")
        if not MIN_RETAINED_VERSIONS <= retained <= MAX_RETAINED_VERSIONS:
            raise ValueError(
                f"retain_versions must be {MIN_RETAINED_VERSIONS} to "
                f"{MAX_RETAINED_VERSIONS}"
            )

    @property
    def due_seconds(self) -> float:
        """Return the rotation interval in seconds."""
        return self.interval_days * SECONDS_PER_DAY

    @property
    def stale_seconds(self) -> float:
        """Return the interval plus grace window in seconds."""
        return (self.interval_days + self.grace_days) * SECONDS_PER_DAY


@dataclass(frozen=True)
class SecretVersion:
    """Metadata-only secret version; never contains secret material."""

    version_id: str
    created_at: float
    fingerprint: str

    def __post_init__(self) -> None:
        _validate_version_id(self.version_id)
        object.__setattr__(
            self, "created_at", _validate_created_at(self.created_at)
        )
        _validate_fingerprint(self.fingerprint)

    @property
    def redacted_fingerprint(self) -> str:
        """Return the redacted fingerprint shown in diagnostics and outputs."""
        return redact_fingerprint(self.fingerprint)

    def due_at(self, policy: RotationPolicy) -> float:
        """Return the timestamp when this version becomes due."""
        return self.created_at + policy.due_seconds

    def stale_at(self, policy: RotationPolicy) -> float:
        """Return the timestamp when this version leaves the grace window."""
        return self.created_at + policy.stale_seconds

    def is_due(self, policy: RotationPolicy, now: float) -> bool:
        """Return True once the rotation interval has elapsed."""
        return now >= self.due_at(policy)

    def is_stale(self, policy: RotationPolicy, now: float) -> bool:
        """Return True once interval plus grace has elapsed."""
        return now >= self.stale_at(policy)

    def to_dict(self, redact: bool = True) -> Dict[str, Any]:
        """Return a metadata mapping, redacted by default."""
        fingerprint = self.redacted_fingerprint if redact else self.fingerprint
        return {
            "version_id": self.version_id,
            "created_at": self.created_at,
            "fingerprint": fingerprint,
        }


def redact_fingerprint(fingerprint: str) -> str:
    """Return a short redacted form of a validated fingerprint."""
    _validate_fingerprint(fingerprint)
    return f"{fingerprint[:8]}..."


@dataclass(frozen=True)
class SecretObservation:
    """Validated metadata-only snapshot of a secret's versions."""

    name: str
    versions: tuple[SecretVersion, ...] = ()

    def __post_init__(self) -> None:
        _validate_secret_name(self.name)
        if isinstance(self.versions, (str, bytes)) or not isinstance(
            self.versions, Sequence
        ):
            raise TypeError("versions must be a sequence of SecretVersion")
        seen: set[str] = set()
        previous_created: float | None = None
        items: list[SecretVersion] = []
        for item in self.versions:
            if not isinstance(item, SecretVersion):
                raise TypeError("versions must contain SecretVersion instances")
            if item.version_id in seen:
                raise ValueError(f"duplicate version_id: {item.version_id}")
            if previous_created is not None and item.created_at > previous_created:
                raise ValueError("versions must be ordered newest first")
            seen.add(item.version_id)
            previous_created = item.created_at
            items.append(item)
        object.__setattr__(self, "versions", tuple(items))

    @property
    def current(self) -> SecretVersion | None:
        """Return the newest version or None when the secret is missing."""
        return self.versions[0] if self.versions else None

    def version_ids(self) -> tuple[str, ...]:
        """Return version ids in newest-first order."""
        return tuple(version.version_id for version in self.versions)

    def to_dict(self, redact: bool = True) -> Dict[str, Any]:
        """Return a metadata mapping with redacted fingerprints by default."""
        return {
            "name": self.name,
            "versions": [version.to_dict(redact=redact) for version in self.versions],
        }


@dataclass(frozen=True)
class RotationStatus:
    """Lifecycle status computed at a specific clock reading."""

    name: str
    state: str
    current_version: SecretVersion | None
    due_at: float | None
    stale_at: float | None
    seconds_until_due: float | None
    seconds_overdue: float | None
    needs_rotation: bool
    version_count: int
    now: float

    def to_dict(self) -> Dict[str, Any]:
        """Return a redacted JSON-friendly status mapping."""
        return {
            "name": self.name,
            "state": self.state,
            "current_version": (
                self.current_version.to_dict() if self.current_version else None
            ),
            "due_at": self.due_at,
            "stale_at": self.stale_at,
            "seconds_until_due": self.seconds_until_due,
            "seconds_overdue": self.seconds_overdue,
            "needs_rotation": self.needs_rotation,
            "version_count": self.version_count,
            "now": self.now,
        }


@dataclass(frozen=True)
class RotationAction:
    """One rotate or retire action in a rotation plan."""

    kind: str
    target: str
    reason: str
    version_id: str | None = None

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly action mapping."""
        return {
            "kind": self.kind,
            "target": self.target,
            "reason": self.reason,
            "version_id": self.version_id,
        }


@dataclass(frozen=True)
class RotationPlan:
    """Ordered rotation plan with status and convergence flag."""

    name: str
    actions: tuple[RotationAction, ...]
    status: RotationStatus
    reason: str
    converged: bool
    now: float

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly plan mapping."""
        return {
            "name": self.name,
            "actions": [action.to_dict() for action in self.actions],
            "status": self.status.to_dict(),
            "reason": self.reason,
            "converged": self.converged,
            "now": self.now,
        }


@dataclass(frozen=True)
class RotationResult:
    """Redacted outcome of applying a rotation plan."""

    name: str
    rotated: bool
    retired_versions: tuple[str, ...]
    new_version: SecretVersion | None
    missing_retirements: tuple[str, ...]
    before: SecretObservation
    after: SecretObservation
    status: RotationStatus
    converged: bool
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a fully redacted JSON-friendly result mapping."""
        return {
            "name": self.name,
            "rotated": self.rotated,
            "retired_versions": list(self.retired_versions),
            "new_version": (
                self.new_version.to_dict() if self.new_version else None
            ),
            "missing_retirements": list(self.missing_retirements),
            "before": self.before.to_dict(),
            "after": self.after.to_dict(),
            "status": self.status.to_dict(),
            "converged": self.converged,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def _version_from_payload(raw: Any) -> SecretVersion:
    if not isinstance(raw, Mapping):
        raise TypeError("version payload must be a mapping")
    _reject_secret_keys(raw, "version payload")
    for field in ("version_id", "created_at", "fingerprint"):
        if field not in raw:
            raise ValueError(f"version payload missing {field}")
    return SecretVersion(
        version_id=raw["version_id"],
        created_at=raw["created_at"],
        fingerprint=raw["fingerprint"],
    )


class SecretProvider:
    """Protocol for metadata-only secret rotation providers."""

    def inspect_secret(self) -> Dict[str, Any]:
        """Return secret metadata mapping with versions ordered newest first."""
        raise NotImplementedError

    def rotate_secret(
        self, created_at: float, version_id: str | None = None
    ) -> Dict[str, Any]:
        """Create metadata for a new version and return its mapping."""
        raise NotImplementedError

    def retire_version(self, version_id: str) -> bool:
        """Retire a version by id, returning True when it existed."""
        raise NotImplementedError


class InMemorySecretProvider(SecretProvider):
    """Deterministic metadata-only secret provider; stores no secret values."""

    def __init__(
        self,
        name: str,
        initial_versions: Sequence[Mapping[str, Any]] = (),
    ) -> None:
        self.name = _validate_secret_name(name)
        if isinstance(initial_versions, (str, bytes)) or not isinstance(
            initial_versions, Sequence
        ):
            raise TypeError("initial_versions must be a sequence")
        parsed = [_version_from_payload(item) for item in initial_versions]
        seen: set[str] = set()
        for version in parsed:
            if version.version_id in seen:
                raise ValueError(f"duplicate initial version_id: {version.version_id}")
            seen.add(version.version_id)
        parsed.sort(key=lambda item: item.created_at, reverse=True)
        self._versions: list[SecretVersion] = parsed
        self.retired: list[str] = []
        self.rotations = 0

    def _next_version_id(self) -> str:
        highest = 0
        for version in self._versions:
            match = re.match(r"^v(\d+)$", version.version_id)
            if match:
                highest = max(highest, int(match.group(1)))
        return f"v{highest + 1}"

    def _fingerprint(self, version_id: str, created_at: float) -> str:
        seed = f"{self.name}:{version_id}:{created_at:.6f}".encode("utf-8")
        return hashlib.sha256(seed).hexdigest()[:16]

    def inspect_secret(self) -> Dict[str, Any]:
        """Return a fresh metadata mapping with versions newest first."""
        return {
            "name": self.name,
            "versions": [
                version.to_dict(redact=False) for version in self._versions
            ],
        }

    def rotate_secret(
        self, created_at: float, version_id: str | None = None
    ) -> Dict[str, Any]:
        """Create a deterministic metadata version without any secret value."""
        timestamp = _validate_created_at(created_at)
        if self._versions and timestamp < self._versions[0].created_at:
            raise ValueError("new version must not predate the current version")
        chosen = self._next_version_id() if version_id is None else _validate_version_id(
            version_id
        )
        if any(version.version_id == chosen for version in self._versions):
            raise ValueError(f"duplicate version_id: {chosen}")
        version = SecretVersion(
            version_id=chosen,
            created_at=timestamp,
            fingerprint=self._fingerprint(chosen, timestamp),
        )
        self._versions.insert(0, version)
        self.rotations += 1
        return version.to_dict(redact=False)

    def retire_version(self, version_id: str) -> bool:
        """Remove a version from metadata and record the retirement."""
        _validate_version_id(version_id)
        for index, version in enumerate(self._versions):
            if version.version_id == version_id:
                del self._versions[index]
                self.retired.append(version_id)
                return True
        return False


def _require_provider(provider: Any) -> SecretProvider:
    if not isinstance(provider, SecretProvider):
        raise TypeError("provider must be a SecretProvider")
    return provider


def _require_policy(policy: Any) -> RotationPolicy:
    if not isinstance(policy, RotationPolicy):
        raise TypeError("policy must be a RotationPolicy")
    return policy


def _observation_from_raw(raw: Any) -> SecretObservation:
    if not isinstance(raw, Mapping):
        raise TypeError("secret observation must be a mapping")
    _reject_secret_keys(raw, "secret observation")
    if "name" not in raw or "versions" not in raw:
        raise ValueError("secret observation requires name and versions")
    raw_versions = raw["versions"]
    if isinstance(raw_versions, (str, bytes)) or not isinstance(
        raw_versions, Sequence
    ):
        raise TypeError("secret versions must be a sequence")
    versions = tuple(_version_from_payload(item) for item in raw_versions)
    return SecretObservation(name=raw["name"], versions=versions)


def inspect_secret(provider: SecretProvider) -> SecretObservation:
    """Inspect a secret provider and return metadata-only observation."""
    target = _require_provider(provider)
    return _observation_from_raw(target.inspect_secret())


def _build_status(
    observation: SecretObservation,
    policy: RotationPolicy,
    now: float,
) -> RotationStatus:
    current = observation.current
    if current is None:
        return RotationStatus(
            name=observation.name,
            state="missing",
            current_version=None,
            due_at=None,
            stale_at=None,
            seconds_until_due=None,
            seconds_overdue=None,
            needs_rotation=True,
            version_count=0,
            now=now,
        )
    due_at = current.due_at(policy)
    stale_at = current.stale_at(policy)
    if now < due_at:
        state = "healthy"
        seconds_until_due = due_at - now
        seconds_overdue = 0.0
        needs_rotation = False
    elif now < stale_at:
        state = "due"
        seconds_until_due = 0.0
        seconds_overdue = now - due_at
        needs_rotation = True
    else:
        state = "overdue"
        seconds_until_due = 0.0
        seconds_overdue = now - due_at
        needs_rotation = True
    return RotationStatus(
        name=observation.name,
        state=state,
        current_version=current,
        due_at=due_at,
        stale_at=stale_at,
        seconds_until_due=seconds_until_due,
        seconds_overdue=seconds_overdue,
        needs_rotation=needs_rotation,
        version_count=len(observation.versions),
        now=now,
    )


def _build_plan(
    observation: SecretObservation,
    policy: RotationPolicy,
    now: float,
) -> RotationPlan:
    status = _build_status(observation, policy, now)
    actions: list[RotationAction] = []
    if status.needs_rotation:
        actions.append(
            RotationAction(
                kind="rotate",
                target=observation.name,
                reason=f"rotation state is {status.state}",
            )
        )
    keep_slots = policy.retain_versions - (1 if status.needs_rotation else 0)
    kept = 0
    retire_candidates: list[SecretVersion] = []
    for version in observation.versions:
        stale = version.is_stale(policy, now)
        if not stale and kept < keep_slots:
            kept += 1
        else:
            retire_candidates.append(version)
    for version in sorted(
        retire_candidates, key=lambda item: (item.created_at, item.version_id)
    ):
        reason = "stale beyond grace window" if version.is_stale(policy, now) else "retained version limit"
        actions.append(
            RotationAction(
                kind="retire",
                target=version.version_id,
                reason=reason,
                version_id=version.version_id,
            )
        )
    converged = not actions
    if status.needs_rotation:
        reason = status.state
    elif actions:
        reason = "prune_versions"
    else:
        reason = "converged"
    return RotationPlan(
        name=observation.name,
        actions=tuple(actions),
        status=status,
        reason=reason,
        converged=converged,
        now=now,
    )


def rotation_status(
    provider: SecretProvider,
    policy: RotationPolicy,
    clock: Callable[[], float],
) -> RotationStatus:
    """Compute lifecycle status using one injected clock reading."""
    target = _require_provider(provider)
    active_policy = _require_policy(policy)
    now = _read_clock(clock)
    observation = inspect_secret(target)
    return _build_status(observation, active_policy, now)


def plan_rotation(
    provider: SecretProvider,
    policy: RotationPolicy,
    clock: Callable[[], float],
) -> RotationPlan:
    """Build a deterministic rotation plan from metadata and clock."""
    target = _require_provider(provider)
    active_policy = _require_policy(policy)
    now = _read_clock(clock)
    observation = inspect_secret(target)
    return _build_plan(observation, active_policy, now)


def rotate_secret(
    provider: SecretProvider,
    policy: RotationPolicy,
    clock: Callable[[], float],
) -> RotationResult:
    """Apply a rotation plan, re-inspect, and return redacted results."""
    target = _require_provider(provider)
    active_policy = _require_policy(policy)
    now = _read_clock(clock)
    before = inspect_secret(target)
    plan = _build_plan(before, active_policy, now)
    diagnostics: list[Diagnostic] = []
    if plan.converged:
        diagnostics.append(
            Diagnostic(
                code="secret.converged",
                severity="info",
                message="no rotation or retirement required",
                details=(("state", plan.status.state),),
            )
        )
        return RotationResult(
            name=before.name,
            rotated=False,
            retired_versions=(),
            new_version=None,
            missing_retirements=(),
            before=before,
            after=before,
            status=plan.status,
            converged=True,
            diagnostics=tuple(diagnostics),
        )
    rotated = False
    new_version: SecretVersion | None = None
    retired: list[str] = []
    missing: list[str] = []
    for action in plan.actions:
        if action.kind == "rotate":
            raw = target.rotate_secret(created_at=now)
            new_version = _version_from_payload(raw)
            rotated = True
            diagnostics.append(
                Diagnostic(
                    code="secret.rotated",
                    severity="info",
                    message="created new metadata-only secret version",
                    details=(
                        ("version_id", new_version.version_id),
                        ("fingerprint", new_version.redacted_fingerprint),
                    ),
                )
            )
        elif action.kind == "retire":
            if action.version_id is None:
                raise ValueError("retire action requires version_id")
            if target.retire_version(action.version_id):
                retired.append(action.version_id)
            else:
                missing.append(action.version_id)
    after = inspect_secret(target)
    status = _build_status(after, active_policy, now)
    remaining = _build_plan(after, active_policy, now)
    converged = remaining.converged
    if retired:
        diagnostics.append(
            Diagnostic(
                code="secret.retired",
                severity="info",
                message="retired previous secret versions",
                details=(("versions", tuple(retired)),),
            )
        )
    if missing:
        diagnostics.append(
            Diagnostic(
                code="secret.retire_missing",
                severity="warning",
                message="provider reported planned versions missing",
                details=(("versions", tuple(missing)),),
            )
        )
    if not converged:
        diagnostics.append(
            Diagnostic(
                code="secret.not_converged",
                severity="warning",
                message="state still requires rotation or retirement",
                details=(("state", status.state),),
            )
        )
    return RotationResult(
        name=after.name,
        rotated=rotated,
        retired_versions=tuple(retired),
        new_version=new_version,
        missing_retirements=tuple(missing),
        before=before,
        after=after,
        status=status,
        converged=converged,
        diagnostics=tuple(diagnostics),
    )
```

## Tests

### Input

```yaml
name: prod/db/password
policy: {interval_days: 30, grace_days: 3, retain_versions: 2}
initial_versions: []
now: 1000
```

### Expected

```yaml
state_before: missing
rotated: true
state_after: healthy
converged: true
```

```python
class FixedClock:
    def __init__(self, start: float = 0.0) -> None:
        self.now = start
        self.reads = 0

    def __call__(self) -> float:
        self.reads += 1
        return self.now


DAY = 86_400.0


def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def seeded_provider(ages_days=(), name="prod/db/password"):
    provider = InMemorySecretProvider(name)
    for index, days in enumerate(ages_days, start=1):
        provider.rotate_secret(created_at=days * DAY, version_id=f"v{index}")
    return provider


def test_missing_secret_rotates_and_then_is_idempotent():
    clock = FixedClock(1000.0)
    provider = InMemorySecretProvider("prod/db/password")
    policy = RotationPolicy(interval_days=30, grace_days=3, retain_versions=2)
    observed = inspect_secret(provider)
    assert observed.versions == () and observed.current is None
    status = rotation_status(provider, policy, clock)
    assert status.state == "missing" and status.needs_rotation is True
    assert status.due_at is None and status.version_count == 0
    plan = plan_rotation(provider, policy, clock)
    assert [action.kind for action in plan.actions] == ["rotate"]
    assert plan.reason == "missing" and plan.converged is False
    result = rotate_secret(provider, policy, clock)
    assert result.rotated is True
    assert result.new_version is not None
    assert result.new_version.version_id == "v1"
    assert result.new_version.created_at == 1000.0
    assert result.after.version_ids() == ("v1",)
    assert result.status.state == "healthy"
    assert result.converged is True
    assert result.retired_versions == ()
    assert result.diagnostics[0].code == "secret.rotated"
    assert provider.rotations == 1
    assert clock.reads == 3
    again = rotate_secret(provider, policy, clock)
    assert again.rotated is False
    assert again.new_version is None
    assert again.converged is True
    assert again.diagnostics[0].code == "secret.converged"
    assert provider.rotations == 1
    assert clock.reads == 4
    assert provider.inspect_secret()["versions"][0]["version_id"] == "v1"


def test_due_grace_and_overdue_boundaries():
    provider = seeded_provider([0.0])
    policy = RotationPolicy(interval_days=10, grace_days=2, retain_versions=2)
    due = 10 * DAY
    stale = 12 * DAY

    early_clock = FixedClock(due - 1.0)
    early = rotation_status(provider, policy, early_clock)
    assert early.state == "healthy"
    assert early.needs_rotation is False
    assert early.due_at == due and early.stale_at == stale
    assert early.seconds_until_due == 1.0
    assert early.seconds_overdue == 0.0
    assert plan_rotation(provider, policy, early_clock).converged is True

    at_due = FixedClock(due)
    due_status = rotation_status(provider, policy, at_due)
    assert due_status.state == "due"
    assert due_status.needs_rotation is True
    assert due_status.seconds_overdue == 0.0
    assert due_status.seconds_until_due == 0.0

    late_grace = FixedClock(stale - 1.0)
    still_due = rotation_status(provider, policy, late_grace)
    assert still_due.state == "due"
    assert still_due.seconds_overdue == stale - 1.0 - due

    at_stale = FixedClock(stale)
    overdue = rotation_status(provider, policy, at_stale)
    assert overdue.state == "overdue"
    assert overdue.needs_rotation is True
    assert overdue.seconds_overdue == stale - due

    zero_grace = RotationPolicy(interval_days=10, grace_days=0)
    zero_status = rotation_status(provider, zero_grace, FixedClock(due))
    assert zero_status.state == "overdue"
    assert zero_status.stale_at == zero_status.due_at


def test_plan_keeps_previous_version_inside_grace_and_prunes_stale():
    provider = seeded_provider([0.0, 5.0])
    policy = RotationPolicy(interval_days=10, grace_days=2, retain_versions=2)
    clock = FixedClock(15 * DAY + 1.0)
    plan = plan_rotation(provider, policy, clock)
    assert plan.status.state == "due"
    assert [action.kind for action in plan.actions] == ["rotate", "retire"]
    assert plan.actions[0].target == "prod/db/password"
    assert plan.actions[1].target == "v1"
    assert plan.actions[1].reason == "stale beyond grace window"
    result = rotate_secret(provider, policy, clock)
    assert result.rotated is True
    assert result.new_version.version_id == "v3"
    assert result.retired_versions == ("v1",)
    assert result.after.version_ids() == ("v3", "v2")
    assert result.status.state == "healthy"
    assert result.converged is True
    assert result.missing_retirements == ()


def test_retain_limit_prunes_without_rotation_and_retain_one():
    provider = seeded_provider([0.0, 50.0, 100.0])
    policy = RotationPolicy(interval_days=100, grace_days=10, retain_versions=2)
    clock = FixedClock(101 * DAY)
    plan = plan_rotation(provider, policy, clock)
    assert plan.status.state == "healthy"
    assert [action.kind for action in plan.actions] == ["retire"]
    assert [action.target for action in plan.actions] == ["v1"]
    result = rotate_secret(provider, policy, clock)
    assert result.rotated is False
    assert result.retired_versions == ("v1",)
    assert result.after.version_ids() == ("v3", "v2")
    assert result.converged is True
    assert result.diagnostics[0].code == "secret.retired"

    single = seeded_provider([0.0])
    one_policy = RotationPolicy(interval_days=1, grace_days=0, retain_versions=1)
    one_clock = FixedClock(DAY)
    one_plan = plan_rotation(single, one_policy, one_clock)
    assert [action.kind for action in one_plan.actions] == ["rotate", "retire"]
    assert [action.target for action in one_plan.actions] == ["prod/db/password", "v1"]
    one_result = rotate_secret(single, one_policy, one_clock)
    assert one_result.after.version_ids() == ("v2",)
    assert one_result.retired_versions == ("v1",)
    assert one_result.converged is True
    assert one_result.status.state == "healthy"


def test_redaction_and_secret_material_rejection():
    provider = seeded_provider([1.0])
    policy = RotationPolicy(interval_days=30, grace_days=3)
    clock = FixedClock(2 * DAY)
    observation = inspect_secret(provider)
    raw_fingerprint = observation.current.fingerprint
    assert len(raw_fingerprint) == 16
    redacted = observation.to_dict()
    assert raw_fingerprint not in str(redacted)
    assert redacted["versions"][0]["fingerprint"] == f"{raw_fingerprint[:8]}..."
    status = rotation_status(provider, policy, clock)
    assert raw_fingerprint not in str(status.to_dict())
    assert status.to_dict()["current_version"]["fingerprint"].endswith("...")
    assert redact_fingerprint(raw_fingerprint) == f"{raw_fingerprint[:8]}..."
    expect_error(ValueError, lambda: redact_fingerprint("short"))
    expect_error(TypeError, lambda: redact_fingerprint(123))
    result = rotate_secret(provider, policy, FixedClock(400 * DAY))
    serialized = str(result.to_dict())
    assert raw_fingerprint not in serialized
    if result.new_version is not None:
        assert result.new_version.fingerprint not in serialized
    forbidden = [
        {"name": "x", "versions": [{"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef", "value": "hunter2"}]},
        {"name": "x", "versions": [{"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef", "Secret": "s"}]},
        {"name": "x", "versions": [], "token": "abc"},
    ]

    class LeakingProvider(SecretProvider):
        def __init__(self, payload):
            self.payload = payload

        def inspect_secret(self):
            return self.payload

        def rotate_secret(self, created_at, version_id=None):
            return {"version_id": "v2", "created_at": created_at, "fingerprint": "deadbeef", "plaintext": "leak"}

        def retire_version(self, version_id):
            return True

    for payload in forbidden:
        expect_error(ValueError, lambda p=payload: inspect_secret(LeakingProvider(p)))
    expect_error(
        ValueError,
        lambda: InMemorySecretProvider(
            "x", initial_versions=[{"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef", "password": "x"}]
        ),
    )
    leaky = LeakingProvider(
        {"name": "x", "versions": []}
    )
    expect_error(
        ValueError,
        lambda: rotate_secret(leaky, RotationPolicy(1), FixedClock(1.0)),
    )


def test_observation_validation_errors():
    class RawProvider(SecretProvider):
        def __init__(self, payload):
            self.payload = payload

        def inspect_secret(self):
            return self.payload

        def rotate_secret(self, created_at, version_id=None):
            return self.payload

        def retire_version(self, version_id):
            return True

    good = {"name": "x", "versions": []}
    assert inspect_secret(RawProvider(good)).version_ids() == ()
    cases = [
        (None, TypeError),
        ({}, ValueError),
        ({"name": "bad name", "versions": []}, ValueError),
        ({"name": 123, "versions": []}, TypeError),
        ({"name": "x", "versions": "nope"}, TypeError),
        ({"name": "x", "versions": [{"version_id": "v1", "created_at": 0}]}, ValueError),
        ({"name": "x", "versions": [{"version_id": "v1", "created_at": True, "fingerprint": "deadbeef"}]}, TypeError),
        ({"name": "x", "versions": [{"version_id": "v1", "created_at": -1, "fingerprint": "deadbeef"}]}, ValueError),
        ({"name": "x", "versions": [{"version_id": "v1", "created_at": 0, "fingerprint": "XYZ"}]}, ValueError),
        ({"name": "x", "versions": [
            {"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef"},
            {"version_id": "v1", "created_at": 1, "fingerprint": "deadbeef"},
        ]}, ValueError),
        ({"name": "x", "versions": [
            {"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef"},
            {"version_id": "v2", "created_at": 2, "fingerprint": "deadbeef"},
        ]}, ValueError),
        ({"name": "x", "versions": [{"version_id": "bad id", "created_at": 0, "fingerprint": "deadbeef"}]}, ValueError),
        ({"name": "x", "versions": [{"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef"}, "bad"]}, TypeError),
    ]
    for payload, error_type in cases:
        expect_error(error_type, lambda p=payload: inspect_secret(RawProvider(p)))
    expect_error(TypeError, lambda: inspect_secret(object()))
    expect_error(TypeError, lambda: InMemorySecretProvider("x", initial_versions="bad"))
    expect_error(ValueError, lambda: InMemorySecretProvider("x", initial_versions=[
        {"version_id": "v1", "created_at": 0, "fingerprint": "deadbeef"},
        {"version_id": "v1", "created_at": 1, "fingerprint": "deadbeef"},
    ]))
    duplicate_rotate = InMemorySecretProvider("x")
    duplicate_rotate.rotate_secret(1.0, version_id="v1")
    expect_error(ValueError, lambda: duplicate_rotate.rotate_secret(2.0, version_id="v1"))
    expect_error(ValueError, lambda: duplicate_rotate.rotate_secret(0.5))


def test_policy_and_clock_validation():
    for interval, error_type in (
        (0, ValueError),
        (-1, ValueError),
        (3651, ValueError),
        (True, TypeError),
        ("10", TypeError),
    ):
        expect_error(
            error_type,
            lambda v=interval: RotationPolicy(interval_days=v),
        )
    for bad in (-1, 3651, True, "2"):
        error = TypeError if isinstance(bad, (bool, str)) else ValueError
        expect_error(error, lambda v=bad: RotationPolicy(1, grace_days=v))
    for bad in (0, 11, True, "2"):
        error = TypeError if isinstance(bad, (bool, str)) else ValueError
        expect_error(error, lambda v=bad: RotationPolicy(1, retain_versions=v))
    expect_error(TypeError, lambda: RotationPolicy(1.5))
    expect_error(TypeError, lambda: RotationPolicy(1, 2.5))
    expect_error(TypeError, lambda: RotationPolicy(1, 0, 2.5))
    policy = RotationPolicy(30)
    provider = InMemorySecretProvider("x")
    for bad_clock in ("clock", 123, None):
        expect_error(
            TypeError,
            lambda c=bad_clock: plan_rotation(provider, policy, c),
        )
        expect_error(
            TypeError,
            lambda c=bad_clock: rotate_secret(provider, policy, c),
        )
    for bad_clock in (lambda: "now", lambda: True, lambda: None):
        expect_error(
            TypeError,
            lambda c=bad_clock: rotation_status(provider, policy, c),
        )
    for bad_clock in (
        lambda: float("nan"),
        lambda: float("inf"),
        lambda: -1.0,
        lambda: float("-inf"),
    ):
        expect_error(
            ValueError,
            lambda c=bad_clock: rotate_secret(provider, policy, c),
        )
    assert provider.rotations == 0
    expect_error(TypeError, lambda: plan_rotation(provider, object(), lambda: 1.0))
    expect_error(TypeError, lambda: rotate_secret(provider, object(), lambda: 1.0))
    expect_error(TypeError, lambda: rotation_status(provider, object(), lambda: 1.0))


def test_provider_failure_paths_and_missing_retirement():
    class BrokenInspect(SecretProvider):
        def inspect_secret(self):
            raise ConnectionError("vault offline")

        def rotate_secret(self, created_at, version_id=None):
            return {}

        def retire_version(self, version_id):
            return False

    policy = RotationPolicy(1)
    expect_error(
        ConnectionError,
        lambda: rotate_secret(BrokenInspect(), policy, FixedClock(1.0)),
    )

    class MissingRetire(InMemorySecretProvider):
        def retire_version(self, version_id):
            return False

    provider = MissingRetire("x")
    provider.rotate_secret(0.0, version_id="v1")
    clock = FixedClock(2 * DAY)
    result = rotate_secret(provider, policy, clock)
    assert result.rotated is True
    assert result.missing_retirements == ("v1",)
    assert result.converged is False
    codes = [item.code for item in result.diagnostics]
    assert "secret.retire_missing" in codes and "secret.not_converged" in codes
    assert result.after.version_ids() == ("v2", "v1")

    class BrokenRotate(SecretProvider):
        def inspect_secret(self):
            return {"name": "x", "versions": []}

        def rotate_secret(self, created_at, version_id=None):
            raise RuntimeError("rotation failed")

        def retire_version(self, version_id):
            return False

    expect_error(
        RuntimeError,
        lambda: rotate_secret(BrokenRotate(), policy, FixedClock(1.0)),
    )
    expect_error(TypeError, lambda: rotate_secret(object(), policy, FixedClock(1.0)))


def test_module_capability_functions_full_lifecycle():
    clock = FixedClock(0.0)
    provider = InMemorySecretProvider("app/api-key")
    policy = RotationPolicy(interval_days=7, grace_days=1, retain_versions=2)
    first = rotate_secret(provider, policy, clock)
    assert first.rotated and first.after.version_ids() == ("v1",)
    clock.now = 7 * DAY + 3600.0
    assert inspect_secret(provider).version_ids() == ("v1",)
    status = rotation_status(provider, policy, clock)
    assert status.state == "due"
    plan = plan_rotation(provider, policy, clock)
    assert [action.kind for action in plan.actions] == ["rotate"]
    assert plan.status.state == "due"
    second = rotate_secret(provider, policy, clock)
    assert second.after.version_ids() == ("v2", "v1")
    assert second.retired_versions == ()
    assert second.status.state == "healthy"
    clock.now = 16 * DAY
    third = rotate_secret(provider, policy, clock)
    assert third.after.version_ids() == ("v3",)
    assert third.retired_versions == ("v1", "v2")
    assert third.converged is True
```

## Examples

### Empty secret rotates into a healthy version

```python
class ExampleClock:
    now = 1000.0

    def __call__(self) -> float:
        return self.now


clock = ExampleClock()
provider = InMemorySecretProvider("prod/db/password")
policy = RotationPolicy(interval_days=30, grace_days=3, retain_versions=2)
print("before:", rotation_status(provider, policy, clock).state)
result = rotate_secret(provider, policy, clock)
print("rotated:", result.rotated, "state:", result.status.state)
print("versions:", result.after.version_ids())
print("redacted:", result.to_dict()["after"]["versions"][0]["fingerprint"])
```

### Grace window and retention pruning over time

```python
DAY = 86_400.0
provider = InMemorySecretProvider("prod/db/password")
provider.rotate_secret(0.0, version_id="v1")
policy = RotationPolicy(interval_days=10, grace_days=2, retain_versions=2)
clock = ExampleClock()
clock.now = 10 * DAY + 60.0
print("due status:", rotation_status(provider, policy, clock).state)
plan = plan_rotation(provider, policy, clock)
print("plan:", [(action.kind, action.target) for action in plan.actions])
result = rotate_secret(provider, policy, clock)
print("retired:", result.retired_versions, "kept:", result.after.version_ids())
clock.now = 22 * DAY + 1.0
print("grace status:", rotation_status(provider, policy, clock).state)
print("stale prune:", [(a.kind, a.target) for a in plan_rotation(provider, policy, clock).actions])
```

### Redaction and secret-material rejection

```python
provider = InMemorySecretProvider("app/token")
provider.rotate_secret(0.0, version_id="v1")
observation = inspect_secret(provider)
print("redacted observation:", observation.to_dict())


class LeakyProvider(InMemorySecretProvider):
    def inspect_secret(self):
        payload = super().inspect_secret()
        payload["versions"][0]["secret"] = "not-allowed"
        return payload


leaky = LeakyProvider("app/token")
leaky.rotate_secret(0.0, version_id="v1")
try:
    inspect_secret(leaky)
except ValueError as exc:
    print("rejected:", exc)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-secret-resource`, four declared capabilities |
| Rotation state and version metadata | Conformant | Frozen `SecretVersion`, `SecretObservation`, newest-first validation |
| Injected clock due/grace/overdue | Conformant | Boundary tests at due minus one, due, stale minus one, stale |
| Rotation plan and apply | Conformant | Ordered rotate then retire; no-op idempotence tested |
| Retention and stale pruning | Conformant | Retain limit, stale grace, and retain-one rotation covered |
| Redaction and no real secrets | Conformant | Forbidden keys rejected; serialized outputs redact fingerprints |
| Structured diagnostics | Conformant | Diagnostic codes for rotate, retire, missing retirement, converged |
| Deterministic offline behavior | Conformant | In-memory provider, standard library, injected clock only |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid policy range or type | `TypeError` or `ValueError` before provider access | Supply interval 1-3650, grace 0-3650, retain 1-10 |
| Clock non-callable or non-finite/negative | Error before provider mutation | Repair injected clock source |
| Provider exposes secret fields | `ValueError` and no observation produced | Remove secret material from adapter output |
| Malformed version payload | `TypeError` or `ValueError` during inspection | Include valid id, created_at, fingerprint only |
| Duplicate version ids or out-of-order versions | `ValueError` during observation validation | Return newest-first unique metadata |
| Provider rotate/create raises | Exception propagates to caller | Restore provider and retry rotation |
| Planned retirement not found by provider | Warning diagnostic, id recorded in `missing_retirements` | Re-inspect state; provider may have concurrent maintenance |
| Retain limit requires immediate removal | Rotate action precedes retire actions in plan | Apply once to rotate then retire atomically per provider |
| Secret already healthy and within retention | Empty plan; no-op result; provider untouched | No action required |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `RotationPolicy` | `RotationPolicy(interval_days, grace_days=0, retain_versions=2)` | Validated policy |
| `SecretVersion` | `SecretVersion(version_id, created_at, fingerprint)` | Metadata-only version |
| `InMemorySecretProvider` | `InMemorySecretProvider(name, initial_versions=())` | Deterministic metadata stub |
| `inspect_secret` | `inspect_secret(provider)` | `SecretObservation` |
| `rotation_status` | `rotation_status(provider, policy, clock)` | `RotationStatus` |
| `plan_rotation` | `plan_rotation(provider, policy, clock)` | `RotationPlan` |
| `rotate_secret` | `rotate_secret(provider, policy, clock)` | `RotationResult` |
| `redact_fingerprint` | `redact_fingerprint(fingerprint)` | First 8 chars plus `...` |

## Related Modules

- [Managed Queue](./resource.mam) — original queue reconciliation resource
- [Object Bucket Resource](./bucket-resource.mam) — sibling desired-state resource
- [DNS Record Resource](./dns-resource.mam) — sibling minimal-change plan resource
- [Compute Cluster Resource](./cluster-resource.mam) — sibling scaling resource
- [Resource System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Resource templates](../../../templates/resource/)
- [Resource example README](../README.md)
- [TTL Cache Component](../../component/modules/cache.mam)
