---
# MAM Metadata
id: example-provider-extension
name: Storage Provider Extension Point
version: 2.0.0
type: extension

author: MAM Team

description: >
  Extension point for pluggable storage providers. Extensions register
  descriptors with identifiers, URI schemes, priority, cost, capabilities, a
  host API range, and an optional health probe. The host filters incompatible
  or under-qualified providers, selects deterministically by priority, cost,
  and identifier, and reports health against an injected clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - extension
  - provider
  - storage

dependencies: []

capabilities:
  - register_provider
  - select_provider
  - provider_health
  - list_providers

permissions:
  filesystem:
    - read
---

# Storage Provider Extension Point

## Purpose

A host that reads and writes documents should not hard-code where those bytes
live. This extension point lets extensions contribute storage providers that
claim URI schemes such as `file`, `s3`, or `memory`, declare the operations they
support, state a cost and priority preference, and advertise the host API range
they were built for.

Selection must be reproducible: the host never depends on dictionary order or
registration order. It filters by scheme, required capabilities, cost ceiling,
priority floor, host compatibility, and health, then ranks survivors by
descending priority, ascending cost, and ascending provider identifier. Health
is evaluated through an injected clock so tests and replays are deterministic.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider_id | string | Yes | Unique identifier matching `[a-z][a-z0-9_.-]*` |
| extension_id | string | Yes | Stable identifier of the providing extension |
| schemes | list | Yes | Non-empty unique URI schemes such as `s3` or `file` |
| host_api_range | string | Yes | Comparator range the provider supports |
| cost | number | No | Non-negative unit cost, default `0.0` |
| capabilities | list | No | Operation names such as `read`, `write`, `list` |
| priority | integer | No | Ordering weight in `[-1000, 1000]`, default `0` |
| probe | callable | No | Health probe receiving the injected ISO timestamp |
| description | string | No | Human-readable summary of the provider |
| scheme | string | Yes | Scheme passed to selection and listing |
| required_capabilities | list | No | Operations every candidate must support |
| max_cost | number | No | Inclusive upper cost bound for candidates |
| min_priority | integer | No | Inclusive lower priority bound for candidates |
| allow_unhealthy | boolean | No | Include unhealthy providers, default `false` |
| max_age_seconds | number | No | Freshness budget for `provider_health` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| registration | object | Public provider descriptor with live compatibility flag |
| selection | object | Winning provider or `null`, rejected candidates, diagnostics |
| health | object | Status, injected timestamps, age, staleness, latency, diagnostics |
| providers | list | Copied descriptors ordered for deterministic selection |

## Capabilities

### register_provider

Validate identifier, schemes, cost, capabilities, priority, host API range
syntax, probe callability, and global identifier uniqueness before storing a
descriptor.

### select_provider

Filter providers by scheme, compatibility, capabilities, cost, priority, and
health; rank the survivors deterministically and return the winner with a
rejection trace.

### provider_health

Evaluate a provider's optional probe at the current injected clock time and
return status, age, staleness against a budget, latency, details, and
diagnostics.

### list_providers

Return copied descriptors ordered by priority descending, cost ascending, and
identifier ascending, optionally filtered by scheme, compatibility, or
required capability.

## Provider Contract

A provider health probe has the signature `probe(now_iso)` where `now_iso` is
the current timestamp from the registry clock. It returns a mapping:

```text
{
  "status": "healthy",             # healthy | degraded | unhealthy
  "observed_at": "2025-01-01T00:00:00+00:00",  # optional ISO timestamp
  "latency_ms": 12.5,              # optional non-negative number
  "message": "cluster reachable",  # optional string
  "details": {"region": "emea"}    # optional mapping
}
```

The host guarantees that:

- the probe receives the ISO timestamp from the injected clock, never wall time;
- a missing probe means `healthy` with the message
  `no probe registered; liveness assumed` and details `{"probe": "none"}`;
- probe exceptions and malformed probe results become `unhealthy` with
  structured diagnostics instead of escaping;
- an `observed_at` later than the injected clock is clamped to the clock time
  and flagged with warning `future_observed_at`;
- selection calls the probe at most once per candidate and never probes a
  candidate already rejected by static filters.

A provider guarantees that:

- its probe is deterministic for a given timestamp and performs no network or
  filesystem I/O on the host's behalf;
- its declared schemes and capabilities are lowercase stable tokens;
- it returns a mapping with a recognised `status` when a probe is registered.

## Discovery, Selection, and Compatibility

- Providers register explicitly; the host never imports a provider module.
- A descriptor is compatible when its `host_api_range` contains the registry's
  `host_api`, default `1.4.0`. Any syntactically valid range may register;
  incompatible providers are filtered during selection and listing with
  `compatible: false`.
- Range syntax accepts comparators `>=`, `>`, `<=`, `<`, `=` joined to
  `MAJOR.MINOR.PATCH` versions; anything else fails with
  `invalid_host_api_range`.
- Selection filters candidates in this order: scheme, host compatibility,
  required capabilities, cost ceiling, priority floor, then health unless
  `allow_unhealthy` is true.
- Ranking is total: higher priority wins; equal priority prefers lower cost;
  equal priority and cost prefers lexicographically smaller `provider_id`.
- Rejected candidates retain every applicable static reason in a deterministic
  order and include their health status when probed.

## Rules

- `provider_id` matches `^[a-z][a-z0-9_.-]*$`; `extension_id` matches
  `^[a-z0-9][a-z0-9._-]*$`; schemes match `^[a-z][a-z0-9+.-]*$`; capabilities
  match `^[a-z][a-z0-9_.-]*$`.
- Schemes, capabilities, and severities are non-empty lists without duplicates
  where required; schemes and capabilities are stored in canonical sorted order.
- `cost` is a finite number greater than or equal to zero; booleans are
  rejected. `priority` is an integer in `[-1000, 1000]`; booleans are rejected.
- Provider identifiers are globally unique. A duplicate fails with
  `duplicate_provider` and leaves the existing descriptor active.
- The registry clock is a zero-argument callable returning a `datetime` or ISO
  string. The default clock is fixed at `2025-01-01T00:00:00+00:00`; no wall
  clock is ever consulted.
- `provider_health` flags a result stale when `age_seconds > max_age_seconds`;
  staleness is reported, not turned into a different health status.
- Selection returns `selected: null` with a `no_provider` warning when no
  candidate supports the scheme or none survives filtering.
- No filesystem, network, or environment access occurs in any capability.

## Workflow

```mermaid
flowchart TD
    A[extension declares provider] --> B[register_provider]
    B --> C{descriptor valid}
    C -->|no| R[reject atomically]
    C -->|yes| D{provider_id unique}
    D -->|no| R
    D -->|yes| E[store descriptor]
    E --> F[select_provider scheme filters]
    F --> G[collect providers supporting scheme]
    G --> H[sort priority desc cost asc id asc]
    H --> I{host compatible}
    I -->|no| X[reject incompatible_host_api]
    I -->|yes| J{capabilities cost priority pass}
    J -->|no| Y[reject missing_capability or limits]
    J -->|yes| K[probe at injected clock time]
    K --> L{healthy or allow_unhealthy}
    L -->|no| Z[reject unhealthy]
    L -->|yes| M[eligible candidate]
    M --> N[first candidate wins]
    N --> O[return selection with rejected trace]
    E --> P[provider_health or list_providers]
```

## Python

```python
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

HOST_API = "1.4.0"
HOST_API_RANGE = ">=1.0.0 <2.0.0"
HEALTH_STATUSES = ("healthy", "degraded", "unhealthy")
PROVIDER_ID = re.compile(r"^[a-z][a-z0-9_.-]*$")
EXTENSION_ID = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
SCHEME = re.compile(r"^[a-z][a-z0-9+.-]*$")
CAPABILITY = re.compile(r"^[a-z][a-z0-9_.-]*$")
VERSION = re.compile(r"^\d+\.\d+\.\d+$")
CONSTRAINT = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")


def _default_clock() -> datetime:
    """Return the fixed default clock used for deterministic replays."""
    return datetime(2025, 1, 1, tzinfo=timezone.utc)


@dataclass(frozen=True)
class Diagnostic:
    """Structured message produced during selection or health evaluation."""

    code: str
    severity: str
    message: str
    provider_id: Optional[str] = None
    context: Mapping[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"code": self.code, "severity": self.severity, "message": self.message,
                "provider_id": self.provider_id, "context": dict(self.context)}


class ProviderError(ValueError):
    """Structured error for invalid provider operations."""

    def __init__(self, code: str, message: str, diagnostics: Iterable[Diagnostic] = ()) -> None:
        super().__init__(message)
        self.code = code
        self.diagnostics: Tuple[Diagnostic, ...] = tuple(diagnostics)

    def to_dict(self) -> Dict[str, Any]:
        """Return a serialisable error description."""
        return {"code": self.code, "message": str(self),
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def _error(code: str, message: str, provider_id: Optional[str] = None, **context: Any) -> ProviderError:
    """Build a structured error carrying one host diagnostic."""
    return ProviderError(code, message, [Diagnostic(code, "error", message, provider_id, context)])


def _version_tuple(version: str, code: str = "invalid_host_api") -> Tuple[int, int, int]:
    """Parse a strict MAJOR.MINOR.PATCH version string."""
    if not isinstance(version, str) or not VERSION.match(version):
        raise _error(code, f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    major, minor, patch = (int(part) for part in version.split("."))
    return major, minor, patch


def _parse_range(spec: str) -> List[Tuple[str, Tuple[int, int, int]]]:
    """Parse a comparator range string strictly."""
    if not isinstance(spec, str) or not spec.strip():
        raise _error("invalid_host_api_range", "host_api_range must be a non-empty string")
    constraints: List[Tuple[str, Tuple[int, int, int]]] = []
    position = 0
    for match in CONSTRAINT.finditer(spec):
        if spec[position:match.start()].strip():
            raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
        constraints.append((match.group(1), _version_tuple(match.group(2), "invalid_host_api_range")))
        position = match.end()
    if spec[position:].strip() or not constraints:
        raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
    return constraints


def _range_contains(spec: str, version: str) -> bool:
    """Return True when version satisfies every comparator in spec."""
    current = _version_tuple(version)
    for operator, target in _parse_range(spec):
        order = (current > target) - (current < target)
        if operator == ">=" and order < 0 or operator == ">" and order <= 0:
            return False
        if operator == "<=" and order > 0 or operator == "<" and order >= 0 or operator == "=" and order != 0:
            return False
    return True


def _coerce_datetime(value: Any, code: str) -> datetime:
    """Convert a datetime or ISO string into an aware UTC datetime."""
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as exc:
            raise _error(code, f"invalid ISO timestamp {value!r}") from exc
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
    raise _error(code, f"expected datetime or ISO string, got {type(value).__name__}")


def _token_list(values: Any, pattern: re.Pattern[str], code: str, label: str,
                allow_empty: bool = True) -> Tuple[str, ...]:
    """Validate a sequence of lowercase tokens and return a sorted tuple."""
    if isinstance(values, (str, bytes)) or not isinstance(values, (list, tuple)):
        raise _error(code, f"{label} must be a list of strings")
    if not allow_empty and not values:
        raise _error(code, f"{label} must not be empty")
    if len(set(values)) != len(values):
        raise _error(code, f"{label} must not contain duplicates")
    if any(not isinstance(item, str) or not pattern.match(item) for item in values):
        raise _error(code, f"every entry in {label} must match the allowed pattern")
    return tuple(sorted(values))


def _validate_number(value: Any, code: str, label: str) -> float:
    """Validate a finite non-negative number, rejecting booleans."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
        raise _error(code, f"{label} must be a finite number >= 0")
    return float(value)


@dataclass(frozen=True)
class ProviderDescriptor:
    """Registration record; the probe stays private to the host."""

    provider_id: str
    extension_id: str
    schemes: Tuple[str, ...]
    priority: int
    cost: float
    capabilities: Tuple[str, ...]
    host_api_range: str
    probe: Optional[Callable[[str], Mapping[str, Any]]]
    description: str

    def public(self, host_api: str) -> Dict[str, Any]:
        """Return the public descriptor including live compatibility."""
        return {"provider_id": self.provider_id, "extension_id": self.extension_id,
                "schemes": list(self.schemes), "priority": self.priority, "cost": self.cost,
                "capabilities": list(self.capabilities), "host_api_range": self.host_api_range,
                "description": self.description,
                "compatible": _range_contains(self.host_api_range, host_api)}


@dataclass(frozen=True)
class ProbeResult:
    """Internal snapshot returned by one health probe evaluation."""

    status: str
    observed_at: datetime
    latency_ms: Optional[float]
    message: str
    details: Mapping[str, Any]
    diagnostics: Tuple[Diagnostic, ...]


def _invalid_probe(entry: ProviderDescriptor, message: str) -> ProbeResult:
    """Build an unhealthy snapshot for a malformed or failed probe."""
    diagnostic = Diagnostic("invalid_probe_result", "error", message, entry.provider_id)
    return ProbeResult("unhealthy", _default_clock(), None, message, {"probe": "invalid"}, (diagnostic,))


def _run_probe(entry: ProviderDescriptor, now: datetime) -> ProbeResult:
    """Evaluate a provider probe at the injected clock time."""
    if entry.probe is None:
        return ProbeResult("healthy", now, None, "no probe registered; liveness assumed",
                           {"probe": "none"}, ())
    try:
        raw = entry.probe(now.isoformat())
    except Exception as exc:
        message = f"probe for {entry.provider_id} failed: {type(exc).__name__}: {exc}"
        diagnostic = Diagnostic("probe_failed", "error", message, entry.provider_id,
                                {"exception": type(exc).__name__})
        return ProbeResult("unhealthy", now, None, message, {"probe": "raised"}, (diagnostic,))
    if not isinstance(raw, Mapping):
        return _invalid_probe(entry, f"probe for {entry.provider_id} must return a mapping")
    status = raw.get("status", "healthy")
    if status not in HEALTH_STATUSES:
        return _invalid_probe(entry, f"probe for {entry.provider_id} returned unknown status {status!r}")
    observed_raw = raw.get("observed_at", now.isoformat())
    try:
        observed = _coerce_datetime(observed_raw, "invalid_probe_result")
    except ProviderError as exc:
        return _invalid_probe(entry, f"probe for {entry.provider_id}: {exc}")
    latency = raw.get("latency_ms")
    if latency is not None:
        if isinstance(latency, bool) or not isinstance(latency, (int, float)) or not math.isfinite(latency) or latency < 0:
            return _invalid_probe(entry, f"probe for {entry.provider_id} returned invalid latency_ms")
        latency = float(latency)
    message = raw.get("message", "")
    if not isinstance(message, str):
        return _invalid_probe(entry, f"probe for {entry.provider_id} returned non-string message")
    details = raw.get("details", {})
    if not isinstance(details, Mapping):
        return _invalid_probe(entry, f"probe for {entry.provider_id} returned non-mapping details")
    diagnostics: List[Diagnostic] = []
    if observed > now:
        diagnostics.append(Diagnostic("future_observed_at", "warning",
                                      f"probe for {entry.provider_id} reported a future observed_at",
                                      entry.provider_id, {"observed_at": observed.isoformat(),
                                                          "checked_at": now.isoformat()}))
        observed = now
    return ProbeResult(status, observed, latency, message, dict(details), tuple(diagnostics))


class ProviderRegistry:
    """Host-side registry and selector for pluggable storage providers."""

    def __init__(self, host_api: str = HOST_API, api_range: str = HOST_API_RANGE,
                 clock: Optional[Callable[[], Any]] = None) -> None:
        _version_tuple(host_api)
        _parse_range(api_range)
        if clock is not None and not callable(clock):
            raise _error("invalid_clock", "clock must be a callable or None")
        self.host_api = host_api
        self.api_range = api_range
        self._clock = clock or _default_clock
        self._entries: Dict[str, ProviderDescriptor] = {}

    def _now(self) -> datetime:
        """Read and normalize the current time from the injected clock."""
        try:
            raw = self._clock()
        except Exception as exc:
            raise _error("invalid_clock", f"clock raised {type(exc).__name__}: {exc}") from exc
        return _coerce_datetime(raw, "invalid_clock")

    def register_provider(self, provider_id: str, extension_id: str, schemes: Sequence[str],
                          host_api_range: str, cost: float = 0.0,
                          capabilities: Sequence[str] = (), priority: int = 0,
                          probe: Optional[Callable[[str], Mapping[str, Any]]] = None,
                          description: str = "") -> Dict[str, Any]:
        """Register a storage provider after full descriptor validation."""
        if not isinstance(provider_id, str) or not PROVIDER_ID.match(provider_id):
            raise _error("invalid_provider_id", f"provider_id {provider_id!r} must match [a-z][a-z0-9_.-]*")
        if not isinstance(extension_id, str) or not EXTENSION_ID.match(extension_id):
            raise _error("invalid_extension_id", f"extension_id {extension_id!r} must match [a-z0-9][a-z0-9._-]*")
        canonical_schemes = _token_list(schemes, SCHEME, "invalid_schemes", "schemes", allow_empty=False)
        canonical_caps = _token_list(capabilities, CAPABILITY, "invalid_capabilities", "capabilities")
        canonical_cost = _validate_number(cost, "invalid_cost", "cost")
        if isinstance(priority, bool) or not isinstance(priority, int) or not -1000 <= priority <= 1000:
            raise _error("invalid_priority", "priority must be an integer within [-1000, 1000]")
        _parse_range(host_api_range)
        if probe is not None and not callable(probe):
            raise _error("invalid_probe", "probe must be callable or None")
        if not isinstance(description, str):
            raise _error("invalid_description", "description must be a string")
        if provider_id in self._entries:
            existing = self._entries[provider_id]
            raise _error("duplicate_provider",
                         f"provider {provider_id!r} is already registered by {existing.extension_id}",
                         provider_id, existing_extension=existing.extension_id)
        entry = ProviderDescriptor(provider_id, extension_id, canonical_schemes, priority, canonical_cost,
                                   canonical_caps, host_api_range, probe, description)
        self._entries[provider_id] = entry
        return entry.public(self.host_api)

    def list_providers(self, scheme: Optional[str] = None, compatible_only: bool = False,
                       capability: Optional[str] = None) -> List[Dict[str, Any]]:
        """Return copied descriptors in deterministic selection order."""
        if scheme is not None and (not isinstance(scheme, str) or not SCHEME.match(scheme)):
            raise _error("invalid_scheme", f"scheme {scheme!r} must match [a-z][a-z0-9+.-]*")
        if capability is not None and (not isinstance(capability, str) or not CAPABILITY.match(capability)):
            raise _error("invalid_capability", f"capability {capability!r} must match [a-z][a-z0-9_.-]*")
        ordered = sorted(self._entries.values(), key=lambda e: (-e.priority, e.cost, e.provider_id))
        listed: List[Dict[str, Any]] = []
        for entry in ordered:
            if scheme is not None and scheme not in entry.schemes:
                continue
            if capability is not None and capability not in entry.capabilities:
                continue
            public = entry.public(self.host_api)
            if compatible_only and not public["compatible"]:
                continue
            listed.append(public)
        return listed

    def provider_health(self, provider_id: str, max_age_seconds: Optional[float] = None) -> Dict[str, Any]:
        """Evaluate one provider's health against the injected clock."""
        if not isinstance(provider_id, str) or not PROVIDER_ID.match(provider_id):
            raise _error("invalid_provider_id", f"provider_id {provider_id!r} must match [a-z][a-z0-9_.-]*")
        entry = self._entries.get(provider_id)
        if entry is None:
            raise _error("unknown_provider", f"provider {provider_id!r} is not registered", provider_id)
        if max_age_seconds is not None:
            max_age_seconds = _validate_number(max_age_seconds, "invalid_health_limit", "max_age_seconds")
        now = self._now()
        snapshot = _run_probe(entry, now)
        age = max(0.0, (now - snapshot.observed_at).total_seconds())
        stale = max_age_seconds is not None and age > max_age_seconds
        diagnostics = list(snapshot.diagnostics)
        if stale:
            diagnostics.append(Diagnostic(
                "stale_health", "warning",
                f"health for {provider_id} is {age:.3f}s old, budget is {max_age_seconds:.3f}s",
                provider_id, {"age_seconds": age, "max_age_seconds": max_age_seconds}))
        return {"provider_id": provider_id, "status": snapshot.status,
                "checked_at": now.isoformat(), "observed_at": snapshot.observed_at.isoformat(),
                "age_seconds": round(age, 3), "stale": stale, "latency_ms": snapshot.latency_ms,
                "message": snapshot.message, "details": dict(snapshot.details),
                "diagnostics": [item.to_dict() for item in diagnostics]}

    def select_provider(self, scheme: str, required_capabilities: Sequence[str] = (),
                        max_cost: Optional[float] = None, min_priority: Optional[int] = None,
                        allow_unhealthy: bool = False) -> Dict[str, Any]:
        """Select the best eligible provider for a scheme and filters."""
        if not isinstance(scheme, str) or not SCHEME.match(scheme):
            raise _error("invalid_scheme", f"scheme {scheme!r} must match [a-z][a-z0-9+.-]*")
        required = _token_list(required_capabilities, CAPABILITY, "invalid_capabilities", "required_capabilities")
        if max_cost is not None:
            max_cost = _validate_number(max_cost, "invalid_cost_limit", "max_cost")
        if min_priority is not None:
            if isinstance(min_priority, bool) or not isinstance(min_priority, int) or not -1000 <= min_priority <= 1000:
                raise _error("invalid_priority_limit", "min_priority must be an integer within [-1000, 1000]")
        if not isinstance(allow_unhealthy, bool):
            raise _error("invalid_allow_unhealthy", "allow_unhealthy must be a boolean")
        supporting = sorted((entry for entry in self._entries.values() if scheme in entry.schemes),
                            key=lambda e: (-e.priority, e.cost, e.provider_id))
        diagnostics: List[Diagnostic] = []
        if not supporting:
            diagnostics.append(Diagnostic("no_provider", "warning",
                                          f"no provider supports scheme {scheme!r}", None, {"scheme": scheme}))
            return {"scheme": scheme, "selected": None, "evaluated": 0, "rejected": [],
                    "diagnostics": [item.to_dict() for item in diagnostics]}
        now = self._now()
        rejected: List[Dict[str, Any]] = []
        eligible: List[Tuple[ProviderDescriptor, ProbeResult]] = []
        for entry in supporting:
            reasons: List[str] = []
            if not _range_contains(entry.host_api_range, self.host_api):
                reasons.append("incompatible_host_api")
            missing = [cap for cap in required if cap not in entry.capabilities]
            if missing:
                reasons.append("missing_capability")
            if max_cost is not None and entry.cost > max_cost:
                reasons.append("cost_above_limit")
            if min_priority is not None and entry.priority < min_priority:
                reasons.append("priority_below_min")
            if reasons:
                rejected.append({"provider_id": entry.provider_id, "reasons": reasons,
                                 "missing_capabilities": missing})
                continue
            snapshot = _run_probe(entry, now)
            diagnostics.extend(snapshot.diagnostics)
            if snapshot.status == "unhealthy" and not allow_unhealthy:
                rejected.append({"provider_id": entry.provider_id, "reasons": ["unhealthy"],
                                 "health": snapshot.status})
                continue
            eligible.append((entry, snapshot))
        selected: Optional[Dict[str, Any]] = None
        if eligible:
            winner, snapshot = eligible[0]
            selected = winner.public(self.host_api)
            selected["health"] = snapshot.status
        else:
            diagnostics.append(Diagnostic("no_provider", "warning",
                                          f"no eligible provider for scheme {scheme!r} after filtering",
                                          None, {"scheme": scheme, "evaluated": len(supporting)}))
        return {"scheme": scheme, "selected": selected, "evaluated": len(supporting),
                "rejected": rejected, "diagnostics": [item.to_dict() for item in diagnostics]}


def build_host(clock: Optional[Callable[[], Any]] = None) -> ProviderRegistry:
    """Build a host with memory, local file, and archive providers."""
    registry = ProviderRegistry(clock=clock)
    registry.register_provider(
        "builtin.memory", "mam.core.storage", ["memory", "mem"], ">=1.0.0 <2.0.0",
        cost=0.0, capabilities=["read", "write", "list", "atomic"], priority=50,
        probe=lambda now: {"status": "healthy", "latency_ms": 0.2, "message": "in process"},
        description="Volatile in-process storage")
    registry.register_provider(
        "builtin.local", "mam.core.storage", ["file", "local"], ">=1.0.0 <2.0.0",
        cost=0.1, capabilities=["read", "write", "list", "append"], priority=40,
        description="Local filesystem adapter")
    registry.register_provider(
        "builtin.archive", "mam.core.storage", ["s3", "https"], ">=1.0.0 <2.0.0",
        cost=1.25, capabilities=["read", "write", "list"], priority=20,
        probe=lambda now: {"status": "degraded", "latency_ms": 85.0, "message": "slow region",
                           "details": {"region": "emea"}},
        description="Object archive adapter")
    return registry
```

## Tests

### Input

```yaml
provider_id: com.acme.s3-fast
schemes: [s3, https]
priority: 30
cost: 0.9
capabilities: [read, write, list]
host_api_range: ">=1.0.0 <2.0.0"
```

### Expected

```yaml
accepted: true
selected_for_s3: com.acme.s3-fast
tie_break: priority_then_cost_then_id
```

```python
def test_builtin_host_lists_providers_and_applies_filters():
    host = build_host()
    listed = host.list_providers()
    assert [item["provider_id"] for item in listed] == [
        "builtin.memory", "builtin.local", "builtin.archive"]
    assert all("probe" not in item and item["compatible"] is True for item in listed)
    assert [item["provider_id"] for item in host.list_providers(scheme="s3")] == ["builtin.archive"]
    assert [item["provider_id"] for item in host.list_providers(capability="append")] == ["builtin.local"]
    assert host.list_providers(scheme="ftp") == []
    assert host.list_providers(compatible_only=True) == listed


def test_duplicate_registration_is_atomic_and_keeps_existing():
    host = build_host()
    before = host.list_providers()
    try:
        host.register_provider("builtin.memory", "com.other", ["s3"], ">=1.0.0 <2.0.0", cost=0.0, priority=999)
    except ProviderError as exc:
        assert exc.code == "duplicate_provider"
        assert exc.diagnostics[0].context["existing_extension"] == "mam.core.storage"
    else:
        raise AssertionError("expected duplicate_provider")
    assert host.list_providers() == before


def test_invalid_descriptor_values_are_rejected_with_stable_codes():
    host = ProviderRegistry()
    base = dict(provider_id="acme.store", extension_id="com.acme", schemes=["s3"],
                host_api_range=">=1.0.0 <2.0.0")
    cases = [
        ("invalid_provider_id", dict(base, provider_id="Acme.Store")),
        ("invalid_provider_id", dict(base, provider_id="1store")),
        ("invalid_extension_id", dict(base, extension_id="Com.Acme")),
        ("invalid_schemes", dict(base, schemes=[])),
        ("invalid_schemes", dict(base, schemes="s3")),
        ("invalid_schemes", dict(base, schemes=["s3", "s3"])),
        ("invalid_schemes", dict(base, schemes=["S3"])),
        ("invalid_schemes", dict(base, schemes=["bad scheme"])),
        ("invalid_capabilities", dict(base, capabilities="read")),
        ("invalid_capabilities", dict(base, capabilities=["read", "read"])),
        ("invalid_capabilities", dict(base, capabilities=["Read"])),
        ("invalid_cost", dict(base, cost=-0.01)),
        ("invalid_cost", dict(base, cost=True)),
        ("invalid_cost", dict(base, cost=float("nan"))),
        ("invalid_cost", dict(base, cost=float("inf"))),
        ("invalid_cost", dict(base, cost="1.0")),
        ("invalid_priority", dict(base, priority=True)),
        ("invalid_priority", dict(base, priority=1001)),
        ("invalid_priority", dict(base, priority=1.5)),
        ("invalid_host_api_range", dict(base, host_api_range="~1.2.0")),
        ("invalid_host_api_range", dict(base, host_api_range="")),
        ("invalid_probe", dict(base, probe="not-callable")),
        ("invalid_description", dict(base, description=42)),
    ]
    for expected_code, kwargs in cases:
        try:
            host.register_provider(**kwargs)
        except ProviderError as exc:
            assert exc.code == expected_code, (expected_code, exc.code, kwargs)
            assert exc.diagnostics[0].severity == "error"
        else:
            raise AssertionError(f"expected {expected_code} for {kwargs}")
    assert host.list_providers() == []
    try:
        ProviderRegistry(host_api="1.4")
    except ProviderError as exc:
        assert exc.code == "invalid_host_api"


def test_selection_priority_then_cost_then_identifier():
    host = ProviderRegistry()
    host.register_provider("com.zeta", "com.acme", ["s3"], ">=1.0.0 <2.0.0", cost=5.0, priority=50)
    host.register_provider("com.cheap", "com.acme", ["s3"], ">=1.0.0 <2.0.0", cost=0.1, priority=10)
    winner = host.select_provider("s3")
    assert winner["selected"]["provider_id"] == "com.zeta"
    assert winner["selected"]["priority"] == 50 and winner["selected"]["cost"] == 5.0

    host.register_provider("com.b.mid", "com.acme", ["gs"], ">=1.0.0 <2.0.0", cost=2.0, priority=20)
    host.register_provider("com.a.mid", "com.acme", ["gs"], ">=1.0.0 <2.0.0", cost=2.0, priority=20)
    host.register_provider("com.c.lowcost", "com.acme", ["gs"], ">=1.0.0 <2.0.0", cost=1.0, priority=20)
    gs = host.select_provider("gs")
    assert gs["selected"]["provider_id"] == "com.c.lowcost"
    assert [item["provider_id"] for item in host.list_providers(scheme="gs")] == [
        "com.c.lowcost", "com.a.mid", "com.b.mid"]

    host2 = ProviderRegistry()
    host2.register_provider("com.b.tie", "com.acme", ["mem"], ">=1.0.0 <2.0.0", cost=1.0, priority=20)
    host2.register_provider("com.a.tie", "com.acme", ["mem"], ">=1.0.0 <2.0.0", cost=1.0, priority=20)
    assert host2.select_provider("mem")["selected"]["provider_id"] == "com.a.tie"


def test_selection_filters_record_all_rejection_reasons():
    host = build_host()
    host.register_provider("com.acme.s3-fast", "com.acme", ["s3", "https"], ">=1.0.0 <2.0.0",
                           cost=0.9, capabilities=["read", "write", "list"], priority=30)
    host.register_provider("com.acme.s3-writeonly", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           cost=0.05, capabilities=["write"], priority=90)
    result = host.select_provider("s3", required_capabilities=["read", "write"],
                                  max_cost=1.0, min_priority=10)
    assert result["selected"]["provider_id"] == "com.acme.s3-fast"
    assert result["evaluated"] == 3
    rejected = {item["provider_id"]: item for item in result["rejected"]}
    assert rejected["com.acme.s3-writeonly"]["reasons"] == ["missing_capability"]
    assert rejected["com.acme.s3-writeonly"]["missing_capabilities"] == ["read"]
    assert rejected["builtin.archive"]["reasons"] == ["cost_above_limit"]
    assert rejected["builtin.archive"]["missing_capabilities"] == []
    empty = host.select_provider("s3", required_capabilities=["read"], max_cost=1.0, min_priority=10)
    assert empty["selected"]["provider_id"] == "com.acme.s3-fast"
    tight = host.select_provider("s3", required_capabilities=["read"], max_cost=0.5, min_priority=50)
    assert tight["selected"] is None
    reasons = {item["provider_id"]: item["reasons"] for item in tight["rejected"]}
    assert reasons["builtin.archive"] == ["cost_above_limit", "priority_below_min"]
    assert reasons["com.acme.s3-fast"] == ["cost_above_limit", "priority_below_min"]
    assert reasons["com.acme.s3-writeonly"] == ["missing_capability"]
    assert [item["code"] for item in tight["diagnostics"]] == ["no_provider"]


def test_host_compatibility_filtering_and_listing():
    host = ProviderRegistry(host_api="2.1.0")
    host.register_provider("future.store", "com.future", ["s3"], ">=2.0.0 <3.0.0", cost=0.5, priority=40)
    host.register_provider("legacy.store", "com.legacy", ["s3"], ">=1.0.0 <2.0.0", cost=0.1, priority=90)
    listed = host.list_providers()
    assert [(item["provider_id"], item["compatible"]) for item in listed] == [
        ("legacy.store", False), ("future.store", True)]
    assert [item["provider_id"] for item in host.list_providers(compatible_only=True)] == ["future.store"]
    result = host.select_provider("s3")
    assert result["selected"]["provider_id"] == "future.store"
    assert result["rejected"] == [{"provider_id": "legacy.store", "reasons": ["incompatible_host_api"],
                                   "missing_capabilities": []}]
    host.register_provider("broken.store", "com.broken", ["s3"], ">=2.0.0 <3.0.0", cost=0.01, priority=100)
    host.register_provider("healthy.store", "com.healthy", ["s3"], ">=2.0.0 <3.0.0", cost=0.2, priority=10)
    host.host_api = "1.4.0"
    switched = host.select_provider("s3")
    assert switched["selected"]["provider_id"] == "legacy.store"
    assert "future.store" in {item["provider_id"] for item in switched["rejected"]}


def test_health_probe_injected_clock_and_staleness():
    times = [datetime(2025, 3, 1, 12, 0, tzinfo=timezone.utc)]

    def clock():
        return times[0]

    seen_timestamps: List[str] = []

    def probe(now_iso):
        seen_timestamps.append(now_iso)
        return {"status": "degraded", "observed_at": "2025-03-01T11:59:30+00:00",
                "latency_ms": 42.5, "message": "replica lag", "details": {"lag": 30}}

    host = ProviderRegistry(clock=clock)
    host.register_provider("acme.store", "com.acme", ["s3"], ">=1.0.0 <2.0.0", probe=probe)
    health = host.provider_health("acme.store", max_age_seconds=60)
    assert seen_timestamps == ["2025-03-01T12:00:00+00:00"]
    assert health["status"] == "degraded"
    assert health["checked_at"] == "2025-03-01T12:00:00+00:00"
    assert health["observed_at"] == "2025-03-01T11:59:30+00:00"
    assert health["age_seconds"] == 30.0
    assert health["stale"] is False
    assert health["latency_ms"] == 42.5
    assert health["details"] == {"lag": 30}
    assert health["diagnostics"] == []
    stale = host.provider_health("acme.store", max_age_seconds=10)
    assert stale["stale"] is True
    assert [item["code"] for item in stale["diagnostics"]] == ["stale_health"]
    assert stale["diagnostics"][0]["severity"] == "warning"
    times[0] = datetime(2025, 3, 1, 12, 5, tzinfo=timezone.utc)
    later = host.provider_health("acme.store")
    assert later["checked_at"] == "2025-03-01T12:05:00+00:00"
    assert later["age_seconds"] == 330.0
    assert len(seen_timestamps) == 3


def test_missing_probe_assumes_healthy_and_builtin_health_values():
    host = build_host()
    local = host.provider_health("builtin.local")
    assert local["status"] == "healthy"
    assert local["message"] == "no probe registered; liveness assumed"
    assert local["details"] == {"probe": "none"}
    assert local["checked_at"] == "2025-01-01T00:00:00+00:00"
    assert local["age_seconds"] == 0.0 and local["stale"] is False
    archive = host.provider_health("builtin.archive")
    assert archive["status"] == "degraded"
    assert archive["latency_ms"] == 85.0
    assert archive["details"] == {"region": "emea"}
    try:
        host.provider_health("missing.store")
    except ProviderError as exc:
        assert exc.code == "unknown_provider"
    else:
        raise AssertionError("expected unknown_provider")


def test_probe_failures_and_malformed_results_become_unhealthy():
    host = ProviderRegistry()

    def raising(now_iso):
        raise ConnectionError("down")

    host.register_provider("acme.raising", "com.acme", ["s3"], ">=1.0.0 <2.0.0", probe=raising)
    host.register_provider("acme.not-mapping", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           probe=lambda now: "healthy")
    host.register_provider("acme.bad-status", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           probe=lambda now: {"status": "great"})
    host.register_provider("acme.bad-latency", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           probe=lambda now: {"status": "healthy", "latency_ms": -1})
    host.register_provider("acme.bad-observed", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           probe=lambda now: {"status": "healthy", "observed_at": "yesterday"})
    for provider_id, expected_code in [
        ("acme.raising", "probe_failed"), ("acme.not-mapping", "invalid_probe_result"),
        ("acme.bad-status", "invalid_probe_result"), ("acme.bad-latency", "invalid_probe_result"),
        ("acme.bad-observed", "invalid_probe_result"),
    ]:
        report = host.provider_health(provider_id)
        assert report["status"] == "unhealthy", provider_id
        assert report["diagnostics"][0]["code"] == expected_code, provider_id
        assert report["diagnostics"][0]["severity"] == "error"
    selection = host.select_provider("s3")
    assert selection["selected"] is None
    assert all(item["reasons"] == ["unhealthy"] for item in selection["rejected"])
    assert len(selection["rejected"]) == 5
    allowed = host.select_provider("s3", allow_unhealthy=True)
    assert allowed["selected"] is not None
    assert allowed["selected"]["health"] == "unhealthy"
    codes = [item["code"] for item in allowed["diagnostics"]]
    assert "probe_failed" in codes and "invalid_probe_result" in codes


def test_unhealthy_provider_is_excluded_unless_allowed():
    host = ProviderRegistry()
    host.register_provider("acme.primary", "com.acme", ["s3"], ">=1.0.0 <2.0.0", priority=50,
                           probe=lambda now: {"status": "unhealthy", "message": "offline"})
    host.register_provider("acme.secondary", "com.acme", ["s3"], ">=1.0.0 <2.0.0", priority=10,
                           probe=lambda now: {"status": "degraded", "message": "slow"})
    result = host.select_provider("s3")
    assert result["selected"]["provider_id"] == "acme.secondary"
    assert result["selected"]["health"] == "degraded"
    assert result["rejected"] == [{"provider_id": "acme.primary", "reasons": ["unhealthy"],
                                   "health": "unhealthy"}]
    allowed = host.select_provider("s3", allow_unhealthy=True)
    assert allowed["selected"]["provider_id"] == "acme.primary"
    assert allowed["selected"]["health"] == "unhealthy"
    assert allowed["rejected"] == []


def test_future_observed_at_is_clamped_and_flagged():
    host = ProviderRegistry(clock=lambda: "2025-05-01T10:00:00Z")
    host.register_provider("acme.skewed", "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                           probe=lambda now: {"status": "healthy", "observed_at": "2025-05-01T10:05:00Z"})
    report = host.provider_health("acme.skewed")
    assert report["observed_at"] == "2025-05-01T10:00:00+00:00"
    assert report["age_seconds"] == 0.0
    assert [item["code"] for item in report["diagnostics"]] == ["future_observed_at"]
    assert report["diagnostics"][0]["severity"] == "warning"


def test_invalid_clock_and_invalid_selection_arguments():
    host = ProviderRegistry()

    def broken_clock():
        raise RuntimeError("clock unavailable")

    bad = ProviderRegistry(clock=broken_clock)
    bad.register_provider("acme.store", "com.acme", ["s3"], ">=1.0.0 <2.0.0")
    for operation in [lambda: bad.provider_health("acme.store"), lambda: bad.select_provider("s3")]:
        try:
            operation()
        except ProviderError as exc:
            assert exc.code == "invalid_clock"
        else:
            raise AssertionError("expected invalid_clock")
    wrong_type = ProviderRegistry(clock=lambda: 12345)
    wrong_type.register_provider("acme.store", "com.acme", ["s3"], ">=1.0.0 <2.0.0")
    try:
        wrong_type.provider_health("acme.store")
    except ProviderError as exc:
        assert exc.code == "invalid_clock"
    else:
        raise AssertionError("expected invalid_clock for wrong clock type")
    try:
        ProviderRegistry(clock="soon")  # type: ignore[arg-type]
    except ProviderError as exc:
        assert exc.code == "invalid_clock"
    host.register_provider("acme.store", "com.acme", ["s3"], ">=1.0.0 <2.0.0")
    for kwargs in [
        dict(scheme="S3"), dict(scheme=""), dict(scheme="bad scheme"),
        dict(scheme="s3", required_capabilities="read"),
        dict(scheme="s3", required_capabilities=["Read"]),
        dict(scheme="s3", max_cost=-1), dict(scheme="s3", max_cost=True),
        dict(scheme="s3", min_priority=True), dict(scheme="s3", min_priority=1001),
        dict(scheme="s3", allow_unhealthy="yes"),
    ]:
        try:
            host.select_provider(**kwargs)
        except ProviderError as exc:
            assert exc.code in ("invalid_scheme", "invalid_capabilities", "invalid_cost_limit",
                                "invalid_priority_limit", "invalid_allow_unhealthy")
        else:
            raise AssertionError(f"expected selection rejection for {kwargs}")
    try:
        host.provider_health("acme.store", max_age_seconds=-5)
    except ProviderError as exc:
        assert exc.code == "invalid_health_limit"
    else:
        raise AssertionError("expected invalid_health_limit")


def test_no_supporting_provider_and_selection_is_registration_order_independent():
    host = ProviderRegistry()
    none = host.select_provider("s3")
    assert none["selected"] is None and none["evaluated"] == 0 and none["rejected"] == []
    assert none["diagnostics"][0]["code"] == "no_provider"
    assert none["diagnostics"][0]["severity"] == "warning"

    def register(registry, order):
        descriptors = {
            "com.a": dict(cost=1.0, priority=20, capabilities=["read", "write"]),
            "com.b": dict(cost=1.0, priority=20, capabilities=["read", "write"]),
            "com.c": dict(cost=0.5, priority=20, capabilities=["read", "write"]),
            "com.d": dict(cost=9.0, priority=90, capabilities=["read"]),
        }
        for provider_id in order:
            registry.register_provider(provider_id, "com.acme", ["s3"], ">=1.0.0 <2.0.0",
                                       **descriptors[provider_id])

    forward = ProviderRegistry()
    register(forward, ["com.a", "com.b", "com.c", "com.d"])
    reverse = ProviderRegistry()
    register(reverse, ["com.d", "com.c", "com.b", "com.a"])
    left = forward.select_provider("s3", required_capabilities=["read", "write"])
    right = reverse.select_provider("s3", required_capabilities=["read", "write"])
    assert left == right
    assert left["selected"]["provider_id"] == "com.c"
    assert left["rejected"] == [{"provider_id": "com.d", "reasons": ["missing_capability"],
                                 "missing_capabilities": ["write"]}]


def test_catalogue_copies_and_combined_filters():
    host = build_host()
    listed = host.list_providers()
    listed[0]["provider_id"] = "tampered"
    listed[0]["schemes"].append("tampered")
    listed.clear()
    fresh = host.list_providers()
    assert len(fresh) == 3
    assert fresh[0]["provider_id"] == "builtin.memory"
    assert fresh[0]["schemes"] == ["mem", "memory"]
    combos = host.list_providers(scheme="https", compatible_only=True, capability="read")
    assert [item["provider_id"] for item in combos] == ["builtin.archive"]
    assert host.list_providers(scheme="https", capability="atomic") == []
    for bad in ["S3", "bad scheme", "", 5]:
        try:
            host.list_providers(scheme=bad)  # type: ignore[arg-type]
        except ProviderError as exc:
            assert exc.code == "invalid_scheme"
        else:
            raise AssertionError(f"expected invalid_scheme for {bad!r}")
```

## Examples

```python
def main() -> None:
    host = build_host()
    host.register_provider(
        "com.acme.s3-fast", "com.acme.storage", ["s3", "https"], ">=1.0.0 <2.0.0",
        cost=0.9, capabilities=["read", "write", "list"], priority=30,
        probe=lambda now: {"status": "healthy", "latency_ms": 18.0, "message": "edge cache warm"},
        description="Low latency object store")
    host.register_provider(
        "com.acme.s3-offline", "com.acme.storage", ["s3"], ">=1.0.0 <2.0.0",
        cost=0.2, capabilities=["read", "write"], priority=60,
        probe=lambda now: {"status": "unhealthy", "message": "maintenance window"})

    selected = host.select_provider("s3", required_capabilities=["read", "write"])
    print("selected:", selected["selected"]["provider_id"])
    print("health:", selected["selected"]["health"])
    print("rejected:", [(item["provider_id"], item["reasons"]) for item in selected["rejected"]])

    permissive = host.select_provider("s3", required_capabilities=["read", "write"], allow_unhealthy=True)
    print("allow_unhealthy:", permissive["selected"]["provider_id"], permissive["selected"]["health"])

    health = host.provider_health("com.acme.s3-fast")
    print("fast health:", health["status"], health["latency_ms"], health["checked_at"])
    print("catalogue order:", [item["provider_id"] for item in host.list_providers()])
    print("s3 providers:", [item["provider_id"] for item in host.list_providers(scheme="s3")])

    empty = host.select_provider("gs", required_capabilities=["read"])
    print("empty:", empty["selected"], [item["code"] for item in empty["diagnostics"]])
    try:
        host.register_provider("com.acme.s3-fast", "com.other", ["file"], ">=1.0.0 <2.0.0")
    except ProviderError as exc:
        print("refused:", exc.code)


main()
# selected: com.acme.s3-fast
# health: healthy
# rejected: [('com.acme.s3-offline', ['unhealthy'])]
# allow_unhealthy: com.acme.s3-offline unhealthy
# fast health: healthy 18.0 2025-01-01T00:00:00+00:00
# catalogue order: ['com.acme.s3-offline', 'builtin.memory', 'builtin.local', 'com.acme.s3-fast', 'builtin.archive']
# s3 providers: ['com.acme.s3-offline', 'com.acme.s3-fast', 'builtin.archive']
# empty: None ['no_provider']
# refused: duplicate_provider
```

## Conformance

- Determinism: ranking uses descending priority, ascending cost, ascending
  provider id; tests register the same descriptors in opposite orders and
  compare complete selection results.
- Filtering: scheme, host compatibility, required capabilities, cost ceiling,
  priority floor, and health are evaluated in a documented order; every reject
  retains all applicable static reasons and the missing capability list.
- Compatibility: providers outside the host range register successfully, show
  `compatible: false`, are rejected during selection with
  `incompatible_host_api`, and are re-evaluated when `host_api` changes.
- Health determinism: all timestamps originate from the registry clock; tests
  advance a mutable clock, verify probe inputs, compute age and staleness,
  clamp future observations with a warning, and convert failures to structured
  diagnostics.
- Atomicity and isolation: duplicate registrations leave the catalogue intact;
  catalogue entries and descriptors are copies without probe references.
- Offline execution: only the standard library is used; no filesystem,
  network, or wall-clock access occurs.

## Failure Modes

| Code | Severity | Trigger | Host behaviour |
|------|----------|---------|----------------|
| `invalid_provider_id` / `invalid_extension_id` | error | Identifier fails pattern | Reject operation |
| `invalid_schemes` | error | Empty, duplicate, non-string, or bad scheme | Reject registration |
| `invalid_capabilities` | error | Non-list, duplicate, or bad capability token | Reject registration or selection |
| `invalid_cost` | error | Negative, boolean, non-finite, or non-numeric | Reject registration |
| `invalid_priority` / `invalid_priority_limit` | error | Boolean, non-integer, or out of bounds | Reject operation |
| `invalid_host_api_range` / `invalid_host_api` | error | Malformed range or host version | Reject operation |
| `invalid_probe` / `invalid_description` | error | Non-callable probe or non-string text | Reject registration |
| `duplicate_provider` | error | Provider id already registered | Reject, existing stays active |
| `unknown_provider` | error | Health requested for unknown id | Raise structured error |
| `invalid_clock` | error | Clock raises or returns unsupported value | Raise structured error |
| `invalid_health_limit` | error | Negative or invalid `max_age_seconds` | Reject health request |
| `invalid_scheme` / `invalid_cost_limit` / `invalid_allow_unhealthy` | error | Bad selection argument | Reject before evaluating providers |
| `no_provider` | warning | No provider supports scheme or survives filters | Return `selected: null` with diagnostic |
| `incompatible_host_api` | rejection reason | Range excludes current host | Exclude candidate from selection |
| `missing_capability` | rejection reason | Required capability not declared | Exclude with missing list |
| `cost_above_limit` / `priority_below_min` | rejection reason | Cost or priority outside filter | Exclude candidate |
| `unhealthy` | rejection reason | Probe returned unhealthy or failed | Exclude unless `allow_unhealthy` |
| `probe_failed` / `invalid_probe_result` | error diagnostic | Probe raised or returned malformed data | Treat as unhealthy, attach diagnostic |
| `stale_health` / `future_observed_at` | warning diagnostic | Age above budget or future timestamp | Report warning, clamp future time |

## Quick Reference

```text
registry = ProviderRegistry(host_api="1.4.0", clock=my_clock)
registry.register_provider("acme.store", "com.acme", ["s3", "https"], ">=1.0.0 <2.0.0",
                           cost=0.9, capabilities=["read", "write"], priority=30, probe=probe)
registry.list_providers(scheme="s3", compatible_only=True, capability="read")
registry.select_provider("s3", required_capabilities=["read"], max_cost=1.0,
                         min_priority=10, allow_unhealthy=False)
registry.provider_health("acme.store", max_age_seconds=60)
```

| Rank key | Direction | Purpose |
|----------|-----------|---------|
| `priority` | Higher wins | Operator preference for a provider |
| `cost` | Lower wins | Tie-break among equal priority |
| `provider_id` | Lexicographically smaller wins | Final deterministic tie-break |

## Related Modules

- [Lifecycle Hook Extension Point](lifecycle-hooks.mam) — ordered handlers with
  collect, continue, and abort policies.
- [Document Validator Extension Point](validator.mam) — aggregated diagnostics
  over document validation phases.
- [Formatter Extension Point](extension.mam) — formatter registry with priority
  override semantics.
- [Command Palette Extension Point](command.mam) — namespaced commands with
  visibility, permission, and argument validation.
- [Extension System](../../system.mam) — composition root for this folder.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Extension templates](../../../templates/extension/)
- [Interface templates](../../../templates/interface/)
