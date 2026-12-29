---
# MAM Metadata
id: example-dns-resource
name: DNS Record Resource
version: 2.0.0
type: resource

author: MAM Team

description: >
  A DNS record resource that compares desired and observed record sets,
  validates TTLs and record values for A, AAAA, CNAME, TXT, and MX records,
  computes a minimal ordered change plan, applies it atomically to a provider
  stub, and reports structured diffs without network or filesystem effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - resource
  - dns

dependencies: []

capabilities:
  - inspect_dns
  - plan_dns_changes
  - apply_dns_changes
  - dns_diff

permissions:
  filesystem:
    - read
---

# DNS Record Resource

## Purpose

A DNS record set is external state owned by a zone provider. This resource
describes the complete desired record set for one zone, compares it with the
observed record set from an injected provider, validates record names, types,
values, TTL bounds, and cross-record CNAME constraints, then produces a
minimal ordered change plan.

Plans delete removed records first, update TTLs for records whose value and
type are unchanged, and create new records last, with every group sorted by
owner name, type, and value. The shipped `InMemoryDnsProvider` validates a
whole change list against a simulated zone before committing, bumps a serial
counter on success, stamps audit entries from an injected clock, and performs
no network or filesystem access. Applying a converged plan is a no-op.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| provider | object | Yes | Object exposing `inspect_dns()` and `apply_dns_changes(changes)` |
| desired | object | Yes | `DnsZoneDesired` with zone name and complete record tuple |
| plan | object | No | `DnsPlan` to apply; computed from fresh inspection when omitted |
| zone | string | Yes | Lowercase DNS zone without trailing dot, at least two labels |
| records | array | Yes | `DnsRecord` items keyed by name, record_type, and value |
| clock | object | Yes | Provider constructor clock returning finite epoch seconds |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| observation | object | `DnsObservation` with normalized zone, records, serial |
| diff | object | `DnsDiff` with added, removed, TTL-changed records, convergence |
| plan | object | `DnsPlan` with ordered `DnsChange` records and convergence flag |
| applied_changes | array | Changes sent to the provider during apply |
| applied_count | number | Number of changes accepted by the provider |
| before | object | Observation captured before applying changes |
| after | object | Observation captured after applying changes |
| converged | boolean | True when the observed zone matches desired records |
| diagnostics | array | Structured `Diagnostic` mappings for apply outcomes |

## Capabilities

### inspect_dns

Call the provider's `inspect_dns()` and validate everything into a frozen
`DnsObservation`: normalized zone, non-negative integer serial, and canonical
records sorted by owner name, type, and value. Record values are revalidated
per type, duplicates are rejected, and CNAME exclusivity rules are enforced on
the observed set.

### plan_dns_changes

Inspect the provider, compute a `DnsDiff` against desired state, and build a
minimal `DnsPlan`. Removed records are deleted first, TTL-only changes become
`update_ttl` actions without recreating records, and missing records are
created last. Unchanged records never appear in the plan, and matching zone
names are required before planning.

### apply_dns_changes

Apply a supplied plan or a freshly computed one through the provider, then
re-inspect and verify convergence. Empty plans return a no-op result without
calling the provider. Provider exceptions propagate, and an invalid applied
count raises `ValueError`. Diagnostics report applied, partial, and
non-converged outcomes.

### dns_diff

Return a pure `DnsDiff` comparing desired and observed record sets: added
desired records, removed observed records, TTL changes with old and new TTL,
an overall change count, and a convergence flag. The diff never mutates the
provider and rejects zone mismatches.

## Rules

- Zone names are normalized to lowercase with one trailing dot removed and
  must contain at least two labels of 1-63 valid hostname characters, max 253.
- Record owner names are normalized to lowercase without trailing dots, allow
  `@` for the apex, allow a leading `*.` wildcard, and allow underscore labels.
- Supported record types are `A`, `AAAA`, `CNAME`, `TXT`, and `MX`; unknown
  types raise `ValueError`.
- TTLs are integers from 30 through 86400 seconds inclusive; booleans, floats,
  and strings raise `TypeError`.
- `A` values must parse as IPv4 addresses, `AAAA` values as IPv6 addresses,
  and canonical compressed forms are stored.
- `CNAME` targets are normalized hostnames without trailing dots; CNAME
  records are forbidden at the zone apex, only one CNAME may exist per owner
  name, and a CNAME cannot coexist with any other record at that owner name.
- `TXT` values are 1-255 characters without NUL or control characters;
  `MX` values are `"priority host"` with priority 0-65535 and a valid host.
- Record identity is `(name, record_type, value)`, so TTL changes update in
  place while value or type changes are represented as delete plus create.
- Plans are ordered deletes, TTL updates, then creates; each group is sorted
  by owner name, record type, and value for deterministic output.
- Provider application is atomic: a simulated zone must satisfy duplicate and
  CNAME constraints before any state, serial, or audit entry changes.
- All timestamps come from the injected clock read once per provider apply;
  invalid clocks raise before mutation, and no real DNS or network calls occur.

## Workflow

```mermaid
flowchart TD
    A[plan_dns_changes or apply_dns_changes] --> B[provider inspect_dns]
    B --> C[validate zone serial and records]
    C --> D{zone matches desired}
    D -->|no| X[raise ValueError]
    D -->|yes| E[compute added removed ttl changes]
    E --> F{converged}
    F -->|yes| G[empty plan and no-op]
    F -->|no| H[order deletes then ttl updates then creates]
    H --> I[plan returns changes]
    I --> J{apply requested}
    J -->|no| K[return DnsPlan]
    J -->|yes| L[provider simulate changes]
    L --> M{final zone valid}
    M -->|no| X
    M -->|yes| N[commit records bump serial stamp audit]
    N --> O[re-inspect and recompute diff]
    O --> P[return DnsApplyResult with diagnostics]
```

## Python

```python
"""Desired-state DNS record resource with deterministic provider stub."""

import ipaddress
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Mapping, Sequence

__all__ = [
    "Diagnostic",
    "DnsApplyResult",
    "DnsChange",
    "DnsDiff",
    "DnsObservation",
    "DnsPlan",
    "DnsProvider",
    "DnsRecord",
    "DnsZoneDesired",
    "InMemoryDnsProvider",
    "TtlChange",
    "apply_dns_changes",
    "dns_diff",
    "inspect_dns",
    "plan_dns_changes",
]

SUPPORTED_TYPES = ("A", "AAAA", "CNAME", "TXT", "MX")
MIN_TTL = 30
MAX_TTL = 86_400
MAX_TXT_LENGTH = 255
MAX_NAME_LENGTH = 253
HOST_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
OWNER_LABEL_RE = re.compile(r"^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$")


def _require_int(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    return value


def _normalize_zone(zone: Any) -> str:
    if not isinstance(zone, str):
        raise TypeError("zone must be a string")
    candidate = zone[:-1] if zone.endswith(".") else zone
    candidate = candidate.lower()
    if not candidate or len(candidate) > MAX_NAME_LENGTH:
        raise ValueError("zone must be 1 to 253 characters")
    labels = candidate.split(".")
    if len(labels) < 2:
        raise ValueError("zone must contain at least two labels")
    for label in labels:
        if not HOST_LABEL_RE.match(label):
            raise ValueError(f"invalid zone label: {label!r}")
    return candidate


def _normalize_hostname(value: Any, label: str) -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    candidate = value[:-1] if value.endswith(".") else value
    candidate = candidate.lower()
    if not candidate or len(candidate) > MAX_NAME_LENGTH:
        raise ValueError(f"{label} must be 1 to 253 characters")
    for part in candidate.split("."):
        if not HOST_LABEL_RE.match(part):
            raise ValueError(f"{label} contains invalid label: {part!r}")
    return candidate


def _normalize_owner_name(name: Any) -> str:
    if not isinstance(name, str):
        raise TypeError("record name must be a string")
    candidate = name[:-1] if name.endswith(".") else name
    candidate = candidate.lower()
    if not candidate or len(candidate) > MAX_NAME_LENGTH:
        raise ValueError("record name must be 1 to 253 characters")
    if candidate in ("@", "*"):
        return candidate
    labels = candidate.split(".")
    for index, label in enumerate(labels):
        if index == 0 and label == "*":
            if len(labels) == 1:
                return candidate
            continue
        if not OWNER_LABEL_RE.match(label):
            raise ValueError(f"record name has invalid label: {label!r}")
    return candidate


def _canonical_record_type(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("record_type must be a string")
    upper = value.upper()
    if upper not in SUPPORTED_TYPES:
        raise ValueError(f"unsupported record_type: {value!r}")
    return upper


def _validate_ttl(ttl: Any) -> int:
    value = _require_int(ttl, "ttl")
    if not MIN_TTL <= value <= MAX_TTL:
        raise ValueError(f"ttl must be between {MIN_TTL} and {MAX_TTL}")
    return value


def _canonical_value(record_type: str, value: Any, name: str) -> str:
    if not isinstance(value, str):
        raise TypeError("record value must be a string")
    if record_type == "A":
        try:
            return str(ipaddress.IPv4Address(value))
        except ipaddress.AddressValueError as exc:
            raise ValueError(f"invalid A record value: {value!r}") from exc
    if record_type == "AAAA":
        try:
            return str(ipaddress.IPv6Address(value))
        except ipaddress.AddressValueError as exc:
            raise ValueError(f"invalid AAAA record value: {value!r}") from exc
    if record_type == "CNAME":
        if name == "@":
            raise ValueError("CNAME records are not allowed at the zone apex")
        return _normalize_hostname(value, "CNAME target")
    if record_type == "TXT":
        if not 1 <= len(value) <= MAX_TXT_LENGTH:
            raise ValueError("TXT value must be 1 to 255 characters")
        if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
            raise ValueError("TXT value must not contain control characters")
        return value
    if record_type == "MX":
        parts = value.split()
        if len(parts) != 2:
            raise ValueError("MX value must be 'priority host'")
        priority_text, host_text = parts
        if not priority_text.isdigit():
            raise ValueError("MX priority must be an integer")
        priority = int(priority_text)
        if not 0 <= priority <= 65535:
            raise ValueError("MX priority must be between 0 and 65535")
        host = _normalize_hostname(host_text, "MX host")
        return f"{priority} {host}"
    raise ValueError(f"unsupported record_type: {record_type}")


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
class DnsRecord:
    """One validated canonical DNS record."""

    name: str
    record_type: str
    value: str
    ttl: int

    def __post_init__(self) -> None:
        name = _normalize_owner_name(self.name)
        record_type = _canonical_record_type(self.record_type)
        value = _canonical_value(record_type, self.value, name)
        ttl = _validate_ttl(self.ttl)
        object.__setattr__(self, "name", name)
        object.__setattr__(self, "record_type", record_type)
        object.__setattr__(self, "value", value)
        object.__setattr__(self, "ttl", ttl)

    @property
    def key(self) -> tuple[str, str, str]:
        """Return the identity key excluding TTL."""
        return (self.name, self.record_type, self.value)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly record mapping."""
        return {
            "name": self.name,
            "record_type": self.record_type,
            "value": self.value,
            "ttl": self.ttl,
        }


def _validate_record_collection(records: Sequence[DnsRecord]) -> tuple[DnsRecord, ...]:
    if isinstance(records, (str, bytes)) or not isinstance(records, Sequence):
        raise TypeError("records must be a sequence of DnsRecord")
    items: list[DnsRecord] = []
    seen_keys: set[tuple[str, str, str]] = set()
    by_name: Dict[str, list[DnsRecord]] = {}
    for item in records:
        if not isinstance(item, DnsRecord):
            raise TypeError("records must contain DnsRecord instances")
        if item.key in seen_keys:
            raise ValueError(
                f"duplicate record: {item.name} {item.record_type} {item.value}"
            )
        seen_keys.add(item.key)
        items.append(item)
        by_name.setdefault(item.name, []).append(item)
    for owner, owner_records in by_name.items():
        cnames = [r for r in owner_records if r.record_type == "CNAME"]
        if len(cnames) > 1:
            raise ValueError(f"multiple CNAME records at owner {owner!r}")
        if cnames and len(owner_records) > 1:
            raise ValueError(
                f"CNAME record at {owner!r} cannot coexist with other records"
            )
    items.sort(key=lambda record: (record.name, record.record_type, record.value))
    return tuple(items)


@dataclass(frozen=True)
class DnsZoneDesired:
    """Complete desired record set for one DNS zone."""

    zone: str
    records: tuple[DnsRecord, ...] = ()

    def __post_init__(self) -> None:
        zone = _normalize_zone(self.zone)
        records = _validate_record_collection(self.records)
        object.__setattr__(self, "zone", zone)
        object.__setattr__(self, "records", records)

    def records_by_key(self) -> Dict[tuple[str, str, str], DnsRecord]:
        """Return desired records indexed by identity key."""
        return {record.key: record for record in self.records}


@dataclass(frozen=True)
class DnsObservation:
    """Validated observed DNS zone state."""

    zone: str
    records: tuple[DnsRecord, ...] = ()
    serial: int = 0

    def __post_init__(self) -> None:
        zone = _normalize_zone(self.zone)
        records = _validate_record_collection(self.records)
        serial = _require_int(self.serial, "serial")
        if serial < 0:
            raise ValueError("serial must be non-negative")
        object.__setattr__(self, "zone", zone)
        object.__setattr__(self, "records", records)
        object.__setattr__(self, "serial", serial)

    def records_by_key(self) -> Dict[tuple[str, str, str], DnsRecord]:
        """Return observed records indexed by identity key."""
        return {record.key: record for record in self.records}

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly observation mapping."""
        return {
            "zone": self.zone,
            "records": [record.to_dict() for record in self.records],
            "serial": self.serial,
        }


@dataclass(frozen=True)
class TtlChange:
    """TTL change for a record whose name, type, and value are unchanged."""

    record: DnsRecord
    previous_ttl: int

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly TTL change mapping."""
        return {
            "record": self.record.to_dict(),
            "previous_ttl": self.previous_ttl,
            "new_ttl": self.record.ttl,
        }


@dataclass(frozen=True)
class DnsDiff:
    """Structured difference between desired and observed DNS zones."""

    zone: str
    added: tuple[DnsRecord, ...]
    removed: tuple[DnsRecord, ...]
    ttl_changed: tuple[TtlChange, ...]
    converged: bool

    def change_count(self) -> int:
        """Return the number of added, removed, or TTL-changed records."""
        return len(self.added) + len(self.removed) + len(self.ttl_changed)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly diff mapping."""
        return {
            "zone": self.zone,
            "added": [record.to_dict() for record in self.added],
            "removed": [record.to_dict() for record in self.removed],
            "ttl_changed": [change.to_dict() for change in self.ttl_changed],
            "converged": self.converged,
        }


@dataclass(frozen=True)
class DnsChange:
    """One minimal ordered change in a DNS plan."""

    kind: str
    name: str
    record_type: str
    value: str
    ttl: int
    previous_ttl: int | None
    reason: str

    @property
    def key(self) -> tuple[str, str, str]:
        """Return the affected record identity key."""
        return (self.name, self.record_type, self.value)

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly change mapping."""
        return {
            "kind": self.kind,
            "name": self.name,
            "record_type": self.record_type,
            "value": self.value,
            "ttl": self.ttl,
            "previous_ttl": self.previous_ttl,
            "reason": self.reason,
        }

    def to_provider_action(self) -> Dict[str, Any]:
        """Translate this plan change into a provider action mapping."""
        if self.kind == "create":
            return {
                "action": "create",
                "name": self.name,
                "record_type": self.record_type,
                "value": self.value,
                "ttl": self.ttl,
            }
        if self.kind == "delete":
            return {
                "action": "delete",
                "name": self.name,
                "record_type": self.record_type,
                "value": self.value,
                "ttl": self.ttl,
            }
        if self.kind == "update_ttl":
            return {
                "action": "update_ttl",
                "name": self.name,
                "record_type": self.record_type,
                "value": self.value,
                "ttl": self.ttl,
                "previous_ttl": self.previous_ttl,
            }
        raise ValueError(f"unknown DNS change kind: {self.kind}")


@dataclass(frozen=True)
class DnsPlan:
    """Ordered minimal DNS change plan with its source diff."""

    zone: str
    changes: tuple[DnsChange, ...]
    diff: DnsDiff
    converged: bool

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly plan mapping."""
        return {
            "zone": self.zone,
            "changes": [change.to_dict() for change in self.changes],
            "diff": self.diff.to_dict(),
            "converged": self.converged,
        }


@dataclass(frozen=True)
class DnsApplyResult:
    """Result of applying a DNS plan and re-inspecting the zone."""

    zone: str
    applied_changes: tuple[DnsChange, ...]
    applied_count: int
    before: DnsObservation
    after: DnsObservation
    converged: bool
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        """Return a JSON-friendly apply result mapping."""
        return {
            "zone": self.zone,
            "applied_changes": [change.to_dict() for change in self.applied_changes],
            "applied_count": self.applied_count,
            "before": self.before.to_dict(),
            "after": self.after.to_dict(),
            "converged": self.converged,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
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


class DnsProvider:
    """Protocol a real DNS zone adapter must satisfy."""

    def inspect_dns(self) -> Dict[str, Any]:
        """Return observed zone mapping with zone, records, and serial."""
        raise NotImplementedError

    def apply_dns_changes(self, changes: Sequence[Mapping[str, Any]]) -> int:
        """Apply ordered changes atomically and return the applied count."""
        raise NotImplementedError


class InMemoryDnsProvider(DnsProvider):
    """Deterministic in-memory DNS zone provider stub."""

    def __init__(
        self,
        zone: str,
        clock: Callable[[], float],
        records: Sequence[DnsRecord] = (),
    ) -> None:
        self.zone = _normalize_zone(zone)
        if not callable(clock):
            raise TypeError("clock must be callable")
        self._clock = clock
        validated = _validate_record_collection(records)
        self._records: Dict[tuple[str, str, str], DnsRecord] = {
            record.key: record for record in validated
        }
        self._serial = 0
        self._applied_changes = 0
        self.audit: list[Dict[str, Any]] = []

    def inspect_dns(self) -> Dict[str, Any]:
        """Return a fresh observation mapping of the zone."""
        return {
            "zone": self.zone,
            "records": [
                record.to_dict()
                for record in sorted(
                    self._records.values(),
                    key=lambda r: (r.name, r.record_type, r.value),
                )
            ],
            "serial": self._serial,
        }

    def _simulate(
        self,
        changes: Sequence[Mapping[str, Any]],
        timestamp: float,
    ) -> tuple[Dict[tuple[str, str, str], DnsRecord], list[Dict[str, Any]]]:
        records = dict(self._records)
        audit: list[Dict[str, Any]] = []
        for index, change in enumerate(changes):
            if not isinstance(change, Mapping):
                raise TypeError(f"change {index} must be a mapping")
            kind = change.get("action")
            if kind == "create":
                for field in ("name", "record_type", "value", "ttl"):
                    if field not in change:
                        raise ValueError(f"create change missing {field}")
                record = DnsRecord(
                    name=change["name"],
                    record_type=change["record_type"],
                    value=change["value"],
                    ttl=change["ttl"],
                )
                if record.key in records:
                    raise ValueError(f"record already exists: {record.key}")
                records[record.key] = record
                audit.append(
                    {
                        "action": kind,
                        "name": record.name,
                        "record_type": record.record_type,
                        "value": record.value,
                        "ttl": record.ttl,
                        "timestamp": timestamp,
                    }
                )
            elif kind == "delete":
                for field in ("name", "record_type", "value"):
                    if field not in change:
                        raise ValueError(f"delete change missing {field}")
                ttl = change.get("ttl", MIN_TTL)
                record = DnsRecord(
                    name=change["name"],
                    record_type=change["record_type"],
                    value=change["value"],
                    ttl=ttl,
                )
                if record.key not in records:
                    raise ValueError(f"record not found for delete: {record.key}")
                del records[record.key]
                audit.append(
                    {
                        "action": kind,
                        "name": record.name,
                        "record_type": record.record_type,
                        "value": record.value,
                        "ttl": record.ttl,
                        "timestamp": timestamp,
                    }
                )
            elif kind == "update_ttl":
                for field in ("name", "record_type", "value", "ttl"):
                    if field not in change:
                        raise ValueError(f"update_ttl change missing {field}")
                candidate = DnsRecord(
                    name=change["name"],
                    record_type=change["record_type"],
                    value=change["value"],
                    ttl=change["ttl"],
                )
                existing = records.get(candidate.key)
                if existing is None:
                    raise ValueError(
                        f"record not found for ttl update: {candidate.key}"
                    )
                if existing.ttl == candidate.ttl:
                    raise ValueError("ttl update must change the ttl value")
                records[candidate.key] = candidate
                audit.append(
                    {
                        "action": kind,
                        "name": candidate.name,
                        "record_type": candidate.record_type,
                        "value": candidate.value,
                        "ttl": candidate.ttl,
                        "previous_ttl": existing.ttl,
                        "timestamp": timestamp,
                    }
                )
            else:
                raise ValueError(f"unknown DNS change action: {kind!r}")
        validated = _validate_record_collection(tuple(records.values()))
        return {record.key: record for record in validated}, audit

    def apply_dns_changes(self, changes: Sequence[Mapping[str, Any]]) -> int:
        """Validate all changes against a simulated zone, then commit."""
        if isinstance(changes, (str, bytes)) or not isinstance(changes, Sequence):
            raise TypeError("changes must be a sequence of mappings")
        if not changes:
            return 0
        timestamp = _read_clock(self._clock)
        records, audit = self._simulate(changes, timestamp)
        self._records = records
        self._serial += 1
        self._applied_changes += len(changes)
        self.audit.extend(audit)
        return len(changes)


def _require_provider(provider: Any) -> DnsProvider:
    if not isinstance(provider, DnsProvider):
        raise TypeError("provider must be a DnsProvider")
    return provider


def _require_desired(desired: Any) -> DnsZoneDesired:
    if not isinstance(desired, DnsZoneDesired):
        raise TypeError("desired must be a DnsZoneDesired")
    return desired


def _observation_from_raw(raw: Any) -> DnsObservation:
    if not isinstance(raw, Mapping):
        raise TypeError("DNS observation must be a mapping")
    for field in ("zone", "records"):
        if field not in raw:
            raise ValueError(f"DNS observation missing {field}")
    raw_records = raw["records"]
    if isinstance(raw_records, (str, bytes)) or not isinstance(raw_records, Sequence):
        raise TypeError("observation records must be a sequence")
    records: list[DnsRecord] = []
    for index, item in enumerate(raw_records):
        if not isinstance(item, Mapping):
            raise TypeError(f"observed record {index} must be a mapping")
        for field in ("name", "record_type", "value", "ttl"):
            if field not in item:
                raise ValueError(f"observed record missing {field}")
        records.append(
            DnsRecord(
                name=item["name"],
                record_type=item["record_type"],
                value=item["value"],
                ttl=item["ttl"],
            )
        )
    return DnsObservation(
        zone=raw["zone"],
        records=tuple(records),
        serial=raw.get("serial", 0),
    )


def inspect_dns(provider: DnsProvider) -> DnsObservation:
    """Inspect a DNS provider and return a validated observation."""
    target = _require_provider(provider)
    return _observation_from_raw(target.inspect_dns())


def _sorted_records(keys: set[tuple[str, str, str]], store: Mapping[tuple[str, str, str], DnsRecord]) -> tuple[DnsRecord, ...]:
    return tuple(
        sorted((store[key] for key in keys), key=lambda r: (r.name, r.record_type, r.value))
    )


def _compute_diff(observed: DnsObservation, desired: DnsZoneDesired) -> DnsDiff:
    if observed.zone != desired.zone:
        raise ValueError(
            f"observed zone {observed.zone!r} does not match desired {desired.zone!r}"
        )
    observed_records = observed.records_by_key()
    desired_records = desired.records_by_key()
    observed_keys = set(observed_records)
    desired_keys = set(desired_records)
    added = _sorted_records(desired_keys - observed_keys, desired_records)
    removed = _sorted_records(observed_keys - desired_keys, observed_records)
    ttl_changes: list[TtlChange] = []
    for key in sorted(desired_keys & observed_keys):
        desired_record = desired_records[key]
        observed_record = observed_records[key]
        if desired_record.ttl != observed_record.ttl:
            ttl_changes.append(
                TtlChange(record=desired_record, previous_ttl=observed_record.ttl)
            )
    converged = not (added or removed or ttl_changes)
    return DnsDiff(
        zone=desired.zone,
        added=added,
        removed=removed,
        ttl_changed=tuple(ttl_changes),
        converged=converged,
    )


def _build_plan(observed: DnsObservation, desired: DnsZoneDesired) -> DnsPlan:
    diff = _compute_diff(observed, desired)
    changes: list[DnsChange] = []
    for record in diff.removed:
        changes.append(
            DnsChange(
                kind="delete",
                name=record.name,
                record_type=record.record_type,
                value=record.value,
                ttl=record.ttl,
                previous_ttl=None,
                reason="record not in desired state",
            )
        )
    for change in diff.ttl_changed:
        record = change.record
        changes.append(
            DnsChange(
                kind="update_ttl",
                name=record.name,
                record_type=record.record_type,
                value=record.value,
                ttl=record.ttl,
                previous_ttl=change.previous_ttl,
                reason="ttl differs",
            )
        )
    for record in diff.added:
        changes.append(
            DnsChange(
                kind="create",
                name=record.name,
                record_type=record.record_type,
                value=record.value,
                ttl=record.ttl,
                previous_ttl=None,
                reason="record missing",
            )
        )
    return DnsPlan(
        zone=desired.zone,
        changes=tuple(changes),
        diff=diff,
        converged=diff.converged,
    )


def plan_dns_changes(provider: DnsProvider, desired: DnsZoneDesired) -> DnsPlan:
    """Compute a minimal ordered DNS change plan."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    observed = inspect_dns(target)
    return _build_plan(observed, spec)


def dns_diff(provider: DnsProvider, desired: DnsZoneDesired) -> DnsDiff:
    """Return the structured difference between provider and desired zones."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    observed = inspect_dns(target)
    return _compute_diff(observed, spec)


def apply_dns_changes(
    provider: DnsProvider,
    desired: DnsZoneDesired,
    plan: DnsPlan | None = None,
) -> DnsApplyResult:
    """Apply a DNS plan, re-inspect, and report convergence."""
    target = _require_provider(provider)
    spec = _require_desired(desired)
    before = inspect_dns(target)
    if plan is None:
        active_plan = _build_plan(before, spec)
    else:
        if not isinstance(plan, DnsPlan):
            raise TypeError("plan must be a DnsPlan")
        if plan.zone != spec.zone:
            raise ValueError("plan zone does not match desired zone")
        active_plan = plan
    diagnostics: list[Diagnostic] = []
    if not active_plan.changes:
        diagnostics.append(
            Diagnostic(
                code="dns.converged",
                severity="info",
                message="no changes required; provider untouched",
                details=(("zone", spec.zone),),
            )
        )
        return DnsApplyResult(
            zone=spec.zone,
            applied_changes=(),
            applied_count=0,
            before=before,
            after=before,
            converged=active_plan.converged and _compute_diff(before, spec).converged,
            diagnostics=tuple(diagnostics),
        )
    payload = [change.to_provider_action() for change in active_plan.changes]
    applied_count = target.apply_dns_changes(payload)
    if (
        isinstance(applied_count, bool)
        or not isinstance(applied_count, int)
        or applied_count < 0
        or applied_count > len(payload)
    ):
        raise ValueError("provider returned an invalid applied change count")
    after = inspect_dns(target)
    post_diff = _compute_diff(after, spec)
    if applied_count == len(payload):
        diagnostics.append(
            Diagnostic(
                code="dns.applied",
                severity="info",
                message="provider applied all planned changes",
                details=(("changes", applied_count),),
            )
        )
    else:
        diagnostics.append(
            Diagnostic(
                code="dns.partial_apply",
                severity="warning",
                message="provider applied fewer changes than planned",
                details=(("applied", applied_count), ("planned", len(payload))),
            )
        )
    if not post_diff.converged:
        diagnostics.append(
            Diagnostic(
                code="dns.not_converged",
                severity="warning",
                message="zone still differs after apply",
                details=(("changes", post_diff.change_count()),),
            )
        )
    return DnsApplyResult(
        zone=spec.zone,
        applied_changes=active_plan.changes if applied_count else (),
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
zone: example.com
records:
  - {name: "@", record_type: MX, value: "10 mail.example.com", ttl: 3600}
  - {name: www, record_type: A, value: 192.0.2.10, ttl: 300}
  - {name: www, record_type: AAAA, value: "2001:db8::1", ttl: 300}
```

### Expected

```yaml
plan_kinds: [create, create, create]
converged: true
serial_after: 1
```

```python
class FixedClock:
    def __init__(self, start: float = 500.0) -> None:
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


def sample_desired():
    return DnsZoneDesired(
        zone="Example.COM.",
        records=(
            DnsRecord("@", "mx", "10 Mail.Example.com.", 3600),
            DnsRecord("WWW", "a", "192.0.2.10", 300),
            DnsRecord("www", "AAAA", "2001:0db8:0:0:0:0:0:1", 300),
            DnsRecord("txt", "TXT", "v=spf1 -all", 600),
            DnsRecord("alias", "CNAME", "Target.Example.COM.", 120),
        ),
    )


def test_inspect_plan_apply_and_idempotence():
    clock = FixedClock(500.0)
    provider = InMemoryDnsProvider("Example.COM.", clock)
    desired = sample_desired()
    assert desired.zone == "example.com"
    assert [r.name for r in desired.records] == ["@", "alias", "txt", "www", "www"]
    observed = inspect_dns(provider)
    assert observed.zone == "example.com" and observed.records == ()
    assert observed.serial == 0
    diff = dns_diff(provider, desired)
    assert len(diff.added) == 5
    assert diff.removed == () and diff.ttl_changed == ()
    assert diff.change_count() == 5 and not diff.converged
    plan = plan_dns_changes(provider, desired)
    assert [change.kind for change in plan.changes] == ["create"] * 5
    assert [change.key for change in plan.changes] == sorted(
        record.key for record in desired.records
    )
    result = apply_dns_changes(provider, desired, plan)
    assert result.applied_count == 5
    assert result.converged is True
    assert result.before.serial == 0 and result.after.serial == 1
    assert result.diagnostics[0].code == "dns.applied"
    assert clock.reads == 1
    assert [entry["timestamp"] for entry in provider.audit] == [500.0] * 5
    by_key = {r.key: r for r in result.after.records}
    assert by_key[("www", "AAAA", "2001:db8::1")].ttl == 300
    assert by_key[("alias", "CNAME", "target.example.com")].ttl == 120
    assert result.after.records == desired.records
    again = plan_dns_changes(provider, desired)
    assert again.converged and again.changes == ()
    noop = apply_dns_changes(provider, desired)
    assert noop.applied_count == 0 and noop.converged is True
    assert noop.diagnostics[0].code == "dns.converged"
    assert noop.after.serial == 1 and clock.reads == 1


def test_minimal_plan_ordering_delete_update_create():
    clock = FixedClock(100.0)
    initial = (
        DnsRecord("api", "A", "192.0.2.1", 300),
        DnsRecord("keep", "A", "192.0.2.2", 300),
        DnsRecord("old", "TXT", "remove me", 300),
        DnsRecord("www", "CNAME", "old.example.com", 300),
    )
    provider = InMemoryDnsProvider("example.com", clock, records=initial)
    desired = DnsZoneDesired(
        "example.com",
        records=(
            DnsRecord("api", "A", "192.0.2.1", 600),
            DnsRecord("keep", "A", "192.0.2.2", 300),
            DnsRecord("new", "A", "192.0.2.3", 300),
            DnsRecord("www", "CNAME", "new.example.com", 300),
        ),
    )
    diff = dns_diff(provider, desired)
    assert [r.key for r in diff.added] == [
        ("new", "A", "192.0.2.3"),
        ("www", "CNAME", "new.example.com"),
    ]
    assert [r.key for r in diff.removed] == [
        ("old", "TXT", "remove me"),
        ("www", "CNAME", "old.example.com"),
    ]
    assert [(c.record.key, c.previous_ttl, c.record.ttl) for c in diff.ttl_changed] == [
        (("api", "A", "192.0.2.1"), 300, 600)
    ]
    plan = plan_dns_changes(provider, desired)
    assert [(change.kind, change.key) for change in plan.changes] == [
        ("delete", ("old", "TXT", "remove me")),
        ("delete", ("www", "CNAME", "old.example.com")),
        ("update_ttl", ("api", "A", "192.0.2.1")),
        ("create", ("new", "A", "192.0.2.3")),
        ("create", ("www", "CNAME", "new.example.com")),
    ]
    assert plan.changes[2].previous_ttl == 300 and plan.changes[2].ttl == 600
    result = apply_dns_changes(provider, desired)
    assert result.applied_count == 5
    assert result.converged is True
    assert result.after.records == desired.records
    assert result.after.serial == 1
    assert ("keep", "A", "192.0.2.2") not in [c.key for c in plan.changes]


def test_ttl_and_record_validation():
    assert DnsRecord("a", "A", "192.0.2.1", 30).ttl == 30
    assert DnsRecord("a", "A", "192.0.2.1", 86400).ttl == 86400
    for bad_ttl, error_type in (
        (29, ValueError),
        (86401, ValueError),
        (-1, ValueError),
        (True, TypeError),
        (300.0, TypeError),
        ("300", TypeError),
    ):
        expect_error(
            error_type,
            lambda v=bad_ttl: DnsRecord("a", "A", "192.0.2.1", v),
        )
    for bad_a in ("999.1.1.1", "1.2.3", "::1", "host"):
        expect_error(ValueError, lambda v=bad_a: DnsRecord("a", "A", v, 60))
    for bad_aaaa in ("1.2.3.4", "gg::1", "2001:db8:::1"):
        expect_error(ValueError, lambda v=bad_aaaa: DnsRecord("a", "AAAA", v, 60))
    for bad_txt in ("", "x" * 256, "line\nbreak", "nul\x00byte"):
        expect_error(ValueError, lambda v=bad_txt: DnsRecord("t", "TXT", v, 60))
    for bad_mx in ("mail.example.com", "70000 mail.example.com", "-1 mail.example.com", "10 bad host"):
        expect_error(ValueError, lambda v=bad_mx: DnsRecord("@", "MX", v, 60))
    assert DnsRecord("@", "MX", "  10   Mail.Example.COM. ", 60).value == "10 mail.example.com"
    assert DnsRecord("a", "MX", "0 mail", 60).value == "0 mail"
    expect_error(ValueError, lambda: DnsRecord("@", "CNAME", "target.example.com", 60))
    expect_error(ValueError, lambda: DnsRecord("a", "SRV", "target.example.com", 60))
    expect_error(TypeError, lambda: DnsRecord(1, "A", "192.0.2.1", 60))
    expect_error(TypeError, lambda: DnsRecord("a", 1, "192.0.2.1", 60))
    expect_error(TypeError, lambda: DnsRecord("a", "A", 123, 60))
    expect_error(TypeError, lambda: DnsRecord("a", "TXT", "ok", "60"))
    for bad_name in ("", "a..b", "bad name", "-bad", "bad-", "a/b", "x" * 254):
        expect_error(ValueError, lambda v=bad_name: DnsRecord(v, "TXT", "ok", 60))
    assert DnsRecord("API.Example.COM.", "TXT", "ok", 60).name == "api.example.com"
    assert DnsRecord("*.API", "TXT", "ok", 60).name == "*.api"
    assert DnsRecord("*", "TXT", "ok", 60).name == "*"
    for bad_zone in ("", "localhost", "bad_zone.com", "-bad.com", "bad-.com", "a..b"):
        expect_error(ValueError, lambda v=bad_zone: DnsZoneDesired(v))
    expect_error(TypeError, lambda: DnsZoneDesired(123))
    expect_error(TypeError, lambda: DnsZoneDesired("example.com", "records"))


def test_cname_exclusivity_duplicates_and_validation():
    a = DnsRecord("alias", "A", "192.0.2.1", 60)
    cname = DnsRecord("alias", "CNAME", "target.example.com", 60)
    expect_error(
        ValueError,
        lambda: DnsZoneDesired("example.com", records=(a, cname)),
    )
    expect_error(
        ValueError,
        lambda: DnsZoneDesired(
            "example.com",
            records=(
                DnsRecord("alias", "CNAME", "one.example.com", 60),
                DnsRecord("alias", "CNAME", "two.example.com", 60),
            ),
        ),
    )
    expect_error(
        ValueError,
        lambda: DnsZoneDesired(
            "example.com",
            records=(DnsRecord("a", "A", "192.0.2.1", 60), DnsRecord("a", "A", "192.0.2.1", 300)),
        ),
    )
    expect_error(
        ValueError,
        lambda: DnsZoneDesired(
            "example.com",
            records=(DnsRecord("alias", "CNAME", "target.example.com", 60), a),
        ),
    )
    provider = InMemoryDnsProvider(
        "example.com",
        FixedClock(),
        records=(DnsRecord("a", "A", "192.0.2.1", 60),),
    )
    conflict_create = {
        "action": "create",
        "name": "a",
        "record_type": "CNAME",
        "value": "target.example.com",
        "ttl": 60,
    }
    valid_txt = {
        "action": "create",
        "name": "txt",
        "record_type": "TXT",
        "value": "ok",
        "ttl": 60,
    }
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes([valid_txt, conflict_create]),
    )
    state = provider.inspect_dns()
    assert [r["name"] for r in state["records"]] == ["a"]
    assert state["serial"] == 0 and provider.audit == []


def test_provider_atomic_action_validation():
    clock = FixedClock(200.0)
    provider = InMemoryDnsProvider(
        "example.com",
        clock,
        records=(
            DnsRecord("a", "A", "192.0.2.1", 60),
            DnsRecord("txt", "TXT", "value", 120),
        ),
    )
    valid_create = {
        "action": "create",
        "name": "b",
        "record_type": "A",
        "value": "192.0.2.2",
        "ttl": 60,
    }
    bad_delete = {
        "action": "delete",
        "name": "missing",
        "record_type": "A",
        "value": "192.0.2.9",
        "ttl": 60,
    }
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes([valid_create, bad_delete]),
    )
    assert [r["name"] for r in provider.inspect_dns()["records"]] == ["a", "txt"]
    assert provider.inspect_dns()["serial"] == 0
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes([{**valid_create, "action": "unknown"}]),
    )
    expect_error(
        TypeError,
        lambda: provider.apply_dns_changes("not-a-list"),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes(
            [{"action": "create", "name": "c", "record_type": "A"}]
        ),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes(
            [{"action": "update_ttl", "name": "a", "record_type": "A", "value": "192.0.2.1", "ttl": 60}]
        ),
    )
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes(
            [{"action": "update_ttl", "name": "none", "record_type": "A", "value": "192.0.2.1", "ttl": 120}]
        ),
    )
    assert provider.apply_dns_changes([]) == 0
    assert provider.inspect_dns()["serial"] == 0
    applied = provider.apply_dns_changes(
        [
            {
                "action": "update_ttl",
                "name": "a",
                "record_type": "A",
                "value": "192.0.2.1",
                "ttl": 300,
            }
        ]
    )
    assert applied == 1
    assert provider.inspect_dns()["serial"] == 1
    assert provider.inspect_dns()["records"][0]["ttl"] == 300
    expect_error(
        ValueError,
        lambda: provider.apply_dns_changes([valid_create, valid_create]),
    )
    assert provider.inspect_dns()["serial"] == 1


def test_observation_validation_and_zone_mismatch():
    class RawProvider(DnsProvider):
        def __init__(self, raw):
            self.raw = raw

        def inspect_dns(self):
            return self.raw

        def apply_dns_changes(self, changes):
            return len(changes)

    good = {"zone": "example.com", "records": [], "serial": 3}
    assert inspect_dns(RawProvider(good)).serial == 3
    record = {"name": "www", "record_type": "A", "value": "192.0.2.1", "ttl": 60}
    cases = [
        (None, TypeError),
        ({}, ValueError),
        ({"zone": "example.com"}, ValueError),
        ({**good, "zone": "Bad_Zone"}, ValueError),
        ({**good, "records": "nope"}, TypeError),
        ({**good, "records": [{"name": "www"}]}, ValueError),
        ({**good, "records": ["bad"]}, TypeError),
        ({**good, "records": [record, {**record, "ttl": 300}]}, ValueError),
        ({**good, "records": [
            record,
            {"name": "www", "record_type": "CNAME", "value": "x.example.com", "ttl": 60},
        ]}, ValueError),
        ({**good, "records": [{"name": "a", "record_type": "A", "value": "bad", "ttl": 60}]}, ValueError),
        ({**good, "serial": True}, TypeError),
        ({**good, "serial": -1}, ValueError),
    ]
    for raw, error_type in cases:
        expect_error(error_type, lambda r=raw: inspect_dns(RawProvider(r)))
    expect_error(TypeError, lambda: inspect_dns(object()))
    desired = DnsZoneDesired("other.com")
    expect_error(ValueError, lambda: dns_diff(RawProvider(good), desired))
    expect_error(ValueError, lambda: plan_dns_changes(RawProvider(good), desired))
    expect_error(TypeError, lambda: plan_dns_changes(RawProvider(good), object()))
    expect_error(TypeError, lambda: apply_dns_changes(RawProvider(good), desired, object()))
    mismatch_plan = DnsPlan("other.com", (), dns_diff(RawProvider({**good, "zone": "other.com"}), desired), True)
    expect_error(ValueError, lambda: apply_dns_changes(RawProvider(good), desired, mismatch_plan))


def test_provider_clock_failures_and_partial_apply():
    clock = FixedClock(300.0)
    provider = InMemoryDnsProvider("example.com", clock)
    clock.now = float("nan")
    change = {
        "action": "create",
        "name": "a",
        "record_type": "A",
        "value": "192.0.2.1",
        "ttl": 60,
    }
    expect_error(ValueError, lambda: provider.apply_dns_changes([change]))
    assert provider.inspect_dns()["serial"] == 0
    clock.now = 400.0
    expect_error(TypeError, lambda: InMemoryDnsProvider("example.com", "clock"))

    class ExplodingProvider(InMemoryDnsProvider):
        def apply_dns_changes(self, changes):
            raise RuntimeError("dns api unavailable")

    broken = ExplodingProvider("example.com", clock)
    desired = DnsZoneDesired(
        "example.com", records=(DnsRecord("a", "A", "192.0.2.1", 60),)
    )
    expect_error(RuntimeError, lambda: apply_dns_changes(broken, desired))
    assert broken.inspect_dns()["serial"] == 0

    class PartialProvider(InMemoryDnsProvider):
        def apply_dns_changes(self, changes):
            return 0

    partial = PartialProvider("example.com", clock)
    result = apply_dns_changes(partial, desired)
    assert result.applied_count == 0
    assert result.applied_changes == ()
    assert result.converged is False
    codes = [item.code for item in result.diagnostics]
    assert codes == ["dns.partial_apply", "dns.not_converged"]


def test_module_capability_functions_and_plan_apply():
    clock = FixedClock(700.0)
    provider = InMemoryDnsProvider("example.com", clock)
    desired = DnsZoneDesired(
        "example.com",
        records=(
            DnsRecord("api", "A", "192.0.2.10", 300),
            DnsRecord("api", "TXT", "v=1", 300),
        ),
    )
    observation = inspect_dns(provider)
    assert observation.records == ()
    diff = dns_diff(provider, desired)
    assert diff.change_count() == 2
    plan = plan_dns_changes(provider, desired)
    assert plan.converged is False
    result = apply_dns_changes(provider, desired, plan)
    assert result.converged is True
    assert result.after.records == desired.records
    assert result.after.serial == 1
    assert [entry["action"] for entry in provider.audit] == ["create", "create"]
    second = apply_dns_changes(provider, desired)
    assert second.applied_count == 0 and second.converged is True
    assert second.after.serial == 1
```

## Examples

### Build a small zone from scratch

```python
class ExampleClock:
    now = 900.0

    def __call__(self) -> float:
        return self.now


clock = ExampleClock()
provider = InMemoryDnsProvider("example.com", clock)
desired = DnsZoneDesired(
    "example.com",
    records=(
        DnsRecord("@", "MX", "10 mail.example.com", 3600),
        DnsRecord("www", "A", "192.0.2.10", 300),
        DnsRecord("www", "AAAA", "2001:db8::1", 300),
        DnsRecord("txt", "TXT", "v=spf1 -all", 600),
    ),
)
plan = plan_dns_changes(provider, desired)
print("planned:", [(c.kind, c.name, c.record_type) for c in plan.changes])
result = apply_dns_changes(provider, desired, plan)
print("applied:", result.applied_count, "converged:", result.converged)
print("serial:", result.after.serial)
print("diff:", dns_diff(provider, desired).change_count())
```

### TTL update, record removal, and CNAME replacement

```python
clock = ExampleClock()
provider = InMemoryDnsProvider(
    "example.com",
    clock,
    records=(
        DnsRecord("api", "A", "192.0.2.10", 300),
        DnsRecord("legacy", "TXT", "retire", 300),
        DnsRecord("www", "CNAME", "old.example.com", 300),
    ),
)
desired = DnsZoneDesired(
    "example.com",
    records=(
        DnsRecord("api", "A", "192.0.2.10", 600),
        DnsRecord("www", "CNAME", "new.example.com", 300),
    ),
)
plan = plan_dns_changes(provider, desired)
for change in plan.changes:
    print(change.kind, change.name, change.record_type, change.previous_ttl, change.ttl)
result = apply_dns_changes(provider, desired)
print("converged:", result.converged, "serial:", result.after.serial)
print("records:", [(r.name, r.record_type, r.value, r.ttl) for r in result.after.records])
```

### Validation rejects malformed records and conflicts

```python
attempts = (
    ("bad ipv4", lambda: DnsRecord("a", "A", "999.0.0.1", 60)),
    ("bad ttl", lambda: DnsRecord("a", "A", "192.0.2.1", 5)),
    ("apex cname", lambda: DnsRecord("@", "CNAME", "target.example.com", 60)),
    ("cname conflict", lambda: DnsZoneDesired("example.com", records=(
        DnsRecord("alias", "A", "192.0.2.1", 60),
        DnsRecord("alias", "CNAME", "target.example.com", 60),
    ))),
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
| Frontmatter identity and capabilities | Conformant | `example-dns-resource`, four declared capabilities |
| Desired versus observed record sets | Conformant | `DnsZoneDesired`, `DnsObservation`, `DnsDiff` comparisons |
| TTL and record validation | Conformant | Boundary TTL, IPv4/IPv6, MX, TXT, CNAME tests |
| CNAME exclusivity | Conformant | Apex rejection, multiple CNAME, mixed-owner tests |
| Minimal change plan | Conformant | Deletes, TTL updates, creates ordered deterministically |
| Atomic apply and diff | Conformant | Simulated zone validation; state/serial/audit untouched on error |
| Injected clock and diagnostics | Conformant | Fixed clock timestamps and applied/partial diagnostics tested |
| No external side effects | Conformant | Standard library only; in-memory provider stub |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Unsupported record type or malformed value | `ValueError` during record validation | Fix value or type before planning |
| TTL out of range or wrong type | `ValueError` or `TypeError` | Use integer TTL from 30 to 86400 |
| Apex CNAME, multiple CNAME, or mixed owner records | `ValueError` in record or collection validation | Use a single CNAME alone at non-apex owner |
| Duplicate record identity in desired or observed set | `ValueError` | Deduplicate `(name, type, value)` keys |
| Observed zone differs from desired zone | `ValueError` before planning or applying | Point provider at intended zone |
| Malformed provider observation | `TypeError` or `ValueError`; no plan produced | Fix adapter response fields |
| Provider change list invalid or final zone conflicts | Provider simulation raises and commits nothing | Correct action list or adapter |
| Clock non-callable or non-finite | Error before provider mutation | Provide valid injected clock |
| Provider apply raises | Exception propagates from `apply_dns_changes` | Restore provider and retry |
| Provider applies fewer changes than planned | Partial warning and possible non-converged result | Re-inspect and re-plan remaining diff |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `DnsRecord` | `DnsRecord(name, record_type, value, ttl)` | Validated canonical record |
| `DnsZoneDesired` | `DnsZoneDesired(zone, records=())` | Normalized desired zone |
| `InMemoryDnsProvider` | `InMemoryDnsProvider(zone, clock, records=())` | Deterministic zone stub |
| `inspect_dns` | `inspect_dns(provider)` | `DnsObservation` |
| `dns_diff` | `dns_diff(provider, desired)` | `DnsDiff` |
| `plan_dns_changes` | `plan_dns_changes(provider, desired)` | `DnsPlan` |
| `apply_dns_changes` | `apply_dns_changes(provider, desired, plan=None)` | `DnsApplyResult` |

## Related Modules

- [Managed Queue](./resource.mam) — original queue reconciliation resource
- [Object Bucket Resource](./bucket-resource.mam) — sibling desired-state resource
- [Secret Rotation Resource](./secret-resource.mam) — sibling clock-driven resource
- [Compute Cluster Resource](./cluster-resource.mam) — sibling scaling resource
- [Resource System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Resource templates](../../../templates/resource/)
- [Resource example README](../README.md)
- [TTL Cache Component](../../component/modules/cache.mam)
