---
# MAM Metadata
id: example-lockfile
name: Dependency Lockfile Package
version: 2.0.0
type: package

author: MAM Team

description: >
  Deterministic dependency lockfile tooling: resolve requirement ranges
  against a candidate index into exact pinned versions with SHA-256 artifact
  checksums, verify artifacts and lockfile integrity, diff two lockfiles, and
  describe a locked dependency set without network or filesystem access.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - package
  - lockfile
  - dependencies

dependencies: []

capabilities:
  - freeze_lockfile
  - verify_lockfile
  - diff_lockfile
  - describe_lockfile

permissions:
  filesystem:
    - read
---

# Dependency Lockfile Package

## Purpose

A lockfile converts loose requirement ranges into one reproducible answer:
the exact version of every package that will be installed, the dependency
edges that justify its presence, and a SHA-256 checksum for its artifact.
This module resolves a root requirement map against a supplied candidate
index, pins the highest satisfying versions deterministically, and records
a canonical JSON lockfile whose own digest makes edits detectable.

The resolver is pure and offline. It understands transitive dependencies
through an optional metadata map, backtracks when a higher candidate leads
to a conflict, and raises `LockfileError` carrying structured diagnostics
rather than printing or mutating global state. `verify_lockfile` checks both
lockfile invariants and actual artifact bytes, `diff_lockfile` reports the
change between two lockfiles, and `describe_lockfile` summarizes roots,
pins, and direct flags.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| requirements | object | Yes | Root map of package name to range specification |
| available | object | Yes | Map of package name to candidate version list |
| dependencies | object | No | Map of package name to version to dependency ranges |
| checksums | object | No | Map of package name to version to SHA-256 hex digest |
| artifacts | object | Yes | Map of `name==version` key to UTF-8 string or bytes payload |
| lockfile | object | Yes | A `Lockfile` returned by `freeze_lockfile` or `parse_lockfile` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| lockfile | object | Frozen `Lockfile` with canonical JSON and digest methods |
| verification | object | `VerifyReport` with matched, missing, mismatched, untracked entries |
| diff | object | `LockDiff` with per-package `Change` records and summary counts |
| description | object | `LockDescription` with root requirements and direct flags |

## Capabilities

### freeze_lockfile

Resolve root requirement ranges plus optional transitive dependency metadata
against the candidate index and return a deterministically ordered `Lockfile`.
Pinned versions come from supplied checksums when present, otherwise from a
content-addressed SHA-256 digest of the canonical resolution record.

### verify_lockfile

Validate lockfile structure and compare SHA-256 digests of supplied artifact
payloads against the pinned checksums. Missing artifacts, extra artifacts,
and byte-level mismatches are reported separately in a `VerifyReport`.

### diff_lockfile

Compare two lockfiles by package name and classify every row as added,
removed, upgraded, downgraded, unchanged, or checksum-changed while keeping
checksum drift visible even when versions match.

### describe_lockfile

Return a compact `LockDescription` containing the schema, lockfile digest,
root requirements, package count, and per-package summaries with a `direct`
flag for packages named in the root requirement map.

## Contents

A serialized lockfile is canonical JSON with sorted keys, no insignificant
whitespace, and four top-level members:

| Member | Shape | Meaning |
|--------|-------|---------|
| `schema` | `"mam-lock/1"` | Format identifier checked on parse |
| `requires` | `{name: range}` | Root constraints originally frozen |
| `packages` | array | Pinned rows sorted strictly by package name |
| `digest` | 64 hex chars | SHA-256 of the canonical payload without `digest` |

Each pinned row contains `name`, `version`, `checksum`, and a `requires`
object mapping dependency names to the range that introduced them.

## Dependency Ranges

- Versions are strict `MAJOR.MINOR.PATCH` triples with no leading zeros.
- Range tokens are `>=`, `<=`, `>`, `<`, `==`, and `!=` followed by a
  version, joined by spaces or commas; `*` alone matches every candidate.
- All tokens in a range must hold for a candidate to match, and all ranges
  constraining a package must hold at once.
- Candidates are attempted from highest version to lowest version, and each
  package is resolved in sorted name order for deterministic backtracking.
- Missing packages, empty candidate sets, and exhausted backtracking produce
  distinct diagnostic codes naming the package and its requesters.

## Integrity

- Artifact checksums are lowercase SHA-256 hex digests over the exact bytes
  of a UTF-8 string or a byte payload.
- Supplied checksums may use uppercase hex and are normalized to lowercase;
  malformed values raise `LockfileError` with `invalid_checksum` diagnostics.
- When no checksum is supplied for a pinned version, the fallback digest is
  the SHA-256 of the canonical `{name, version, requires}` record so freeze
  output is still stable and tamper-evident.
- `parse_lockfile` recomputes the payload digest and compares it with the
  stored value using `hmac.compare_digest`; any edit to roots, pins, checksums,
  or dependency edges is rejected as `lockfile_digest_mismatch`.
- Verification never repairs artifacts, downloads missing files, or edits a
  lockfile; it only reports what it observed.

## Rules

- All inputs are validated before resolution; rejected calls raise
  `TypeError` for wrong container or value types and `LockfileError` for
  semantic problems.
- Package names match `[a-z0-9][a-z0-9._-]{0,63}`; empty requirement maps and
  duplicate candidate versions are rejected.
- Resolution is pure: inputs are never mutated and no network, filesystem,
  clock, environment, or random source is consulted.
- Every diagnostic is a frozen `Diagnostic(code, package, message)` record.
- Lockfiles are sorted by package name and dependency keys are sorted when
  serialized, so equal resolutions always produce byte-identical JSON.
- `diff_lockfile` accepts only `Lockfile` instances; a same-version row with
  a different checksum is reported as `checksum_changed`.

## Workflow

```mermaid
flowchart TD
    A[requirements plus index] --> B{inputs valid}
    B -->|no| X[raise TypeError or LockfileError]
    B -->|yes| C[parse root ranges]
    C --> D[choose next unresolved package]
    D --> E[candidate versions satisfying all constraints]
    E --> F{any candidate}
    F -->|no| G[record diagnostic and backtrack]
    G --> D
    F -->|yes| H[select candidate and add dependency constraints]
    H --> I{all packages selected}
    I -->|no| D
    I -->|yes| J[attach checksums and sort rows]
    J --> K[Lockfile with canonical JSON and digest]
    K --> L[verify_lockfile against artifacts]
    K --> M[diff_lockfile against previous]
    K --> N[describe_lockfile summary]
```

## Python

```python
"""Deterministic dependency lockfile package (standard library only)."""

import hashlib
import hmac
import json
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

SCHEMA = "mam-lock/1"
MAX_STEPS = 10_000
MAX_DIAGNOSTICS = 20
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
VERSION_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
TOKEN_RE = re.compile(r"^(>=|<=|>|<|==|!=)?\s*(\d+\.\d+\.\d+)$")
Version = tuple[int, int, int]
ParsedRange = tuple[tuple[str, Version], ...]


@dataclass(frozen=True)
class Diagnostic:
    """Structured problem emitted by lockfile operations."""
    code: str
    package: str
    message: str


class LockfileError(ValueError):
    """Semantic lockfile failure carrying immutable diagnostics."""

    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))


@dataclass(frozen=True)
class LockedPackage:
    """One pinned package row in a lockfile."""
    name: str
    version: str
    checksum: str
    requires: tuple[tuple[str, str], ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {"name": self.name, "version": self.version,
                "checksum": self.checksum, "requires": dict(self.requires)}


@dataclass(frozen=True)
class Lockfile:
    """Immutable deterministic lockfile with canonical serialization."""
    requirements: tuple[tuple[str, str], ...]
    packages: tuple[LockedPackage, ...]
    schema: str = SCHEMA

    def payload(self) -> dict[str, Any]:
        return {"schema": self.schema, "requires": dict(self.requirements),
                "packages": [row.to_dict() for row in self.packages]}

    def canonical_json(self) -> str:
        return json.dumps(self.payload(), sort_keys=True, separators=(",", ":"), ensure_ascii=True)

    def digest(self) -> str:
        return hashlib.sha256(self.canonical_json().encode("utf-8")).hexdigest()

    def to_dict(self) -> dict[str, Any]:
        return {**self.payload(), "digest": self.digest()}

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"), ensure_ascii=True)


@dataclass(frozen=True)
class VerifyReport:
    """Result of verifying a lockfile against supplied artifact payloads."""
    ok: bool
    checked: int
    matched: tuple[str, ...]
    missing: tuple[str, ...]
    mismatches: tuple[tuple[str, str, str], ...]
    untracked: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass(frozen=True)
class Change:
    """One package row difference between two lockfiles."""
    name: str
    kind: str
    old_version: str | None
    new_version: str | None
    old_checksum: str | None
    new_checksum: str | None
    checksum_changed: bool


@dataclass(frozen=True)
class LockDiff:
    """Structured diff of two lockfiles."""
    changes: tuple[Change, ...]
    added: int
    removed: int
    upgraded: int
    downgraded: int
    unchanged: int
    checksum_changed: int
    requirements_changed: bool


@dataclass(frozen=True)
class PackageSummary:
    """Compact description row for one pinned package."""
    name: str
    version: str
    checksum: str
    direct: bool
    requires: tuple[str, ...]


@dataclass(frozen=True)
class LockDescription:
    """Deterministic summary of a lockfile."""
    schema: str
    digest: str
    root_requirements: tuple[tuple[str, str], ...]
    package_count: int
    packages: tuple[PackageSummary, ...]


def _diag(code: str, package: str, message: str) -> Diagnostic:
    return Diagnostic(code, package, message)


def _name(value: Any, role: str = "package") -> str:
    if not isinstance(value, str):
        raise TypeError(f"{role} name must be a string")
    if not NAME_RE.match(value):
        raise LockfileError([_diag("invalid_name", str(value), f"invalid {role} name {value!r}")])
    return value


def _version(value: Any) -> Version:
    if not isinstance(value, str):
        raise TypeError("version must be a string")
    match = VERSION_RE.match(value)
    if not match:
        raise LockfileError([_diag("invalid_version", "", f"invalid version {value!r}")])
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def _range(spec: Any, package: str) -> ParsedRange:
    if not isinstance(spec, str):
        raise TypeError("range specification must be a string")
    if spec.strip() == "*":
        return ()
    if not spec.strip():
        raise LockfileError([_diag("invalid_range", package, "range specification is empty")])
    parsed: list[tuple[str, Version]] = []
    for token in (t for t in re.split(r"[\s,]+", spec.strip()) if t):
        match = TOKEN_RE.match(token)
        if not match:
            raise LockfileError([_diag("invalid_range", package, f"invalid range token {token!r}")])
        try:
            bound = _version(match.group(2))
        except LockfileError:
            raise LockfileError([_diag("invalid_range", package, f"invalid bound in {token!r}")]) from None
        parsed.append((match.group(1) or "==", bound))
    return tuple(parsed)


def _matches(version: Version, parsed: ParsedRange) -> bool:
    for operator, bound in parsed:
        outcome = (version > bound) - (version < bound)
        table = {">=": outcome >= 0, "<=": outcome <= 0, ">": outcome > 0,
                 "<": outcome < 0, "==": outcome == 0, "!=": outcome != 0}
        if operator not in table:
            raise LockfileError([_diag("invalid_range", "", f"unsupported operator {operator!r}")])
        if not table[operator]:
            return False
    return True


def _index(available: Any) -> dict[str, tuple[str, ...]]:
    if not isinstance(available, Mapping):
        raise TypeError("available must be a mapping")
    result: dict[str, tuple[str, ...]] = {}
    for name in sorted(available):
        _name(name)
        raw = available[name]
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
            raise TypeError(f"available[{name!r}] must be a sequence of versions")
        versions: list[str] = []
        for item in raw:
            if not isinstance(item, str):
                raise TypeError(f"available[{name!r}] must contain version strings")
            _version(item)
            if item in versions:
                raise LockfileError([_diag("duplicate_candidate", name, f"candidate {item} is listed twice")])
            versions.append(item)
        result[name] = tuple(versions)
    return result


def _metadata(dependencies: Any) -> dict[str, dict[str, dict[str, str]]]:
    if dependencies is None:
        return {}
    if not isinstance(dependencies, Mapping):
        raise TypeError("dependencies must be a mapping")
    result: dict[str, dict[str, dict[str, str]]] = {}
    for name in sorted(dependencies):
        _name(name)
        per_version = dependencies[name]
        if not isinstance(per_version, Mapping):
            raise TypeError(f"dependencies[{name!r}] must be a mapping")
        result[name] = {}
        for version in sorted(per_version):
            _version(version)
            edges = per_version[version]
            if not isinstance(edges, Mapping):
                raise TypeError(f"dependencies[{name!r}][{version!r}] must be a mapping")
            result[name][version] = {}
            for dep in sorted(edges):
                _name(dep, "dependency")
                spec = edges[dep]
                if not isinstance(spec, str):
                    raise TypeError(f"dependency range for {dep!r} must be a string")
                _range(spec, dep)
                result[name][version][dep] = spec.strip()
    return result


def _checksum_map(checksums: Any) -> dict[str, dict[str, str]]:
    if checksums is None:
        return {}
    if not isinstance(checksums, Mapping):
        raise TypeError("checksums must be a mapping")
    result: dict[str, dict[str, str]] = {}
    for name in sorted(checksums):
        _name(name)
        per_version = checksums[name]
        if not isinstance(per_version, Mapping):
            raise TypeError(f"checksums[{name!r}] must be a mapping")
        result[name] = {}
        for version in sorted(per_version):
            _version(version)
            value = per_version[version]
            if not isinstance(value, str):
                raise TypeError(f"checksum for {name} {version} must be a string")
            lowered = value.lower()
            if not SHA256_RE.match(lowered):
                raise LockfileError([_diag("invalid_checksum", name, f"checksum for {name} {version} is not SHA-256 hex")])
            result[name][version] = lowered
    return result


def _fallback_checksum(name: str, version: str, requires: tuple[tuple[str, str], ...]) -> str:
    record = {"name": name, "version": version, "requires": dict(requires)}
    encoded = json.dumps(record, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _resolve(roots: dict[str, str], available: dict[str, tuple[str, ...]],
             dependencies: dict[str, dict[str, dict[str, str]]]) -> dict[str, str]:
    constraints: dict[str, list[tuple[str, str, ParsedRange]]] = {
        name: [(name, roots[name], _range(roots[name], name))] for name in sorted(roots)}
    diagnostics: list[Diagnostic] = []
    steps = 0

    def note(diagnostic: Diagnostic) -> None:
        if len(diagnostics) < MAX_DIAGNOSTICS:
            diagnostics.append(diagnostic)

    def search(selected: dict[str, str],
               active: dict[str, list[tuple[str, str, ParsedRange]]]) -> dict[str, str] | None:
        nonlocal steps
        steps += 1
        if steps > MAX_STEPS:
            raise LockfileError([_diag("resolution_limit", "", f"resolution exceeded {MAX_STEPS} steps")])
        unresolved = sorted(name for name in active if name not in selected)
        if not unresolved:
            return dict(selected)
        name = unresolved[0]
        versions = available.get(name, ())
        if not versions:
            note(_diag("missing_package", name, f"{name} has no candidate versions"))
            return None
        candidates = [v for v in versions
                      if all(_matches(_version(v), parsed) for _, _, parsed in active[name])]
        candidates.sort(key=_version, reverse=True)
        if not candidates:
            requesters = "; ".join(f"{req} requires {spec}" for req, spec, _ in active[name])
            note(_diag("no_satisfying_version", name, f"no version of {name} satisfies: {requesters}"))
            return None
        for version in candidates:
            next_selected = {**selected, name: version}
            next_active = {key: list(value) for key, value in active.items()}
            viable = True
            for dep, spec in sorted(dependencies.get(name, {}).get(version, {}).items()):
                parsed = _range(spec, dep)
                if dep in next_selected:
                    if not _matches(_version(next_selected[dep]), parsed):
                        note(_diag("dependency_conflict", dep,
                                   f"{name} {version} requires {dep} {spec} but {next_selected[dep]} is selected"))
                        viable = False
                        break
                else:
                    next_active.setdefault(dep, []).append((f"{name}@{version}", spec, parsed))
            if viable:
                result = search(next_selected, next_active)
                if result is not None:
                    return result
        return None

    solved = search({}, constraints)
    if solved is None:
        raise LockfileError(diagnostics or [_diag("resolution_failed", "", "no resolution exists")])
    return solved


def freeze_lockfile(requirements: Mapping[str, str], available: Mapping[str, Sequence[str]],
                    dependencies: Mapping[str, Mapping[str, Mapping[str, str]]] | None = None,
                    checksums: Mapping[str, Mapping[str, str]] | None = None) -> Lockfile:
    """Resolve requirement ranges into a deterministic pinned Lockfile."""
    if not isinstance(requirements, Mapping):
        raise TypeError("requirements must be a mapping")
    if not requirements:
        raise LockfileError([_diag("empty_requirements", "", "at least one requirement is required")])
    roots: dict[str, str] = {}
    for name in sorted(requirements):
        _name(name)
        spec = requirements[name]
        if not isinstance(spec, str):
            raise TypeError(f"requirement range for {name} must be a string")
        _range(spec, name)
        roots[name] = spec.strip()
    index, metadata, supplied = _index(available), _metadata(dependencies), _checksum_map(checksums)
    solved = _resolve(roots, index, metadata)
    packages: list[LockedPackage] = []
    for name in sorted(solved):
        version = solved[name]
        edges = metadata.get(name, {}).get(version, {})
        requires = tuple((dep, edges[dep]) for dep in sorted(edges))
        checksum = supplied.get(name, {}).get(version) or _fallback_checksum(name, version, requires)
        packages.append(LockedPackage(name, version, checksum, requires))
    return Lockfile(tuple((name, roots[name]) for name in sorted(roots)), tuple(packages))


def _validate_lockfile(lockfile: Lockfile) -> list[Diagnostic]:
    diagnostics: list[Diagnostic] = []
    if lockfile.schema != SCHEMA:
        diagnostics.append(_diag("invalid_schema", "", f"unsupported schema {lockfile.schema!r}"))
    if not lockfile.packages:
        diagnostics.append(_diag("empty_lockfile", "", "lockfile contains no pinned packages"))
    names: list[str] = []
    roots: set[str] = set()
    for name, spec in lockfile.requirements:
        try:
            _name(name, "root")
            _range(spec, name)
        except (LockfileError, TypeError) as exc:
            diagnostics.extend(exc.diagnostics if isinstance(exc, LockfileError) else [_diag("invalid_lockfile", str(name), str(exc))])
        if name in roots:
            diagnostics.append(_diag("duplicate_root", name, f"root requirement {name} appears twice"))
        roots.add(name)
    for row in lockfile.packages:
        names.append(row.name)
        try:
            _name(row.name)
        except (LockfileError, TypeError) as exc:
            diagnostics.append(_diag("invalid_lockfile", str(row.name), str(exc)))
        if not VERSION_RE.match(row.version):
            diagnostics.append(_diag("unpinned_version", row.name, f"{row.name} version is not pinned exactly"))
        if not SHA256_RE.match(row.checksum):
            diagnostics.append(_diag("invalid_checksum", row.name, f"{row.name} checksum is not lowercase SHA-256"))
        seen: set[str] = set()
        for dep, spec in row.requires:
            if dep in seen:
                diagnostics.append(_diag("duplicate_dependency", row.name, f"{row.name} repeats dependency {dep}"))
            seen.add(dep)
            try:
                _name(dep, "dependency")
                _range(spec, dep)
            except (LockfileError, TypeError) as exc:
                diagnostics.append(_diag("invalid_lockfile", row.name, str(exc)))
    if names != sorted(set(names)):
        diagnostics.append(_diag("package_order", "", "packages must be unique and sorted by name"))
    return diagnostics


def parse_lockfile(payload: str | Mapping[str, Any]) -> Lockfile:
    """Parse canonical lockfile JSON or mapping and verify its digest."""
    if isinstance(payload, str):
        try:
            raw = json.loads(payload)
        except json.JSONDecodeError as exc:
            raise LockfileError([_diag("invalid_json", "", f"lockfile is not valid JSON: {exc.msg}")]) from None
    elif isinstance(payload, Mapping):
        raw = payload
    else:
        raise TypeError("payload must be a JSON string or mapping")
    if not isinstance(raw, Mapping):
        raise LockfileError([_diag("invalid_lockfile", "", "lockfile document must be an object")])
    unknown = sorted(set(raw) - {"schema", "requires", "packages", "digest"})
    if unknown:
        raise LockfileError([_diag("invalid_lockfile", "", f"unknown lockfile members: {', '.join(unknown)}")])
    schema, requires_raw, packages_raw = raw.get("schema"), raw.get("requires"), raw.get("packages")
    if not isinstance(schema, str) or not isinstance(requires_raw, Mapping) or not isinstance(packages_raw, list):
        raise LockfileError([_diag("invalid_lockfile", "", "schema, requires, and packages have wrong shapes")])
    requirements: list[tuple[str, str]] = []
    for name in sorted(requires_raw):
        spec = requires_raw[name]
        if not isinstance(name, str) or not isinstance(spec, str):
            raise LockfileError([_diag("invalid_lockfile", "", "requires must map strings to strings")])
        requirements.append((name, spec))
    packages: list[LockedPackage] = []
    for entry in packages_raw:
        if not isinstance(entry, Mapping) or set(entry) != {"name", "version", "checksum", "requires"}:
            raise LockfileError([_diag("invalid_lockfile", "", "package row has wrong members")])
        name, version, checksum, requires = entry["name"], entry["version"], entry["checksum"], entry["requires"]
        if not all(isinstance(v, str) for v in (name, version, checksum)) or not isinstance(requires, Mapping):
            raise LockfileError([_diag("invalid_lockfile", "", "package row fields have wrong types")])
        edges: list[tuple[str, str]] = []
        for dep in sorted(requires):
            spec = requires[dep]
            if not isinstance(dep, str) or not isinstance(spec, str):
                raise LockfileError([_diag("invalid_lockfile", name, "dependency edges must map strings to strings")])
            edges.append((dep, spec))
        packages.append(LockedPackage(name, version, checksum.lower(), tuple(edges)))
    lockfile = Lockfile(tuple(requirements), tuple(packages), schema)
    diagnostics = _validate_lockfile(lockfile)
    stored = raw.get("digest")
    if not isinstance(stored, str) or not SHA256_RE.match(stored.lower()):
        diagnostics.append(_diag("invalid_digest", "", "lockfile digest is missing or malformed"))
    elif not hmac.compare_digest(stored.lower(), lockfile.digest()):
        diagnostics.append(_diag("lockfile_digest_mismatch", "", "computed digest differs from stored digest"))
    if diagnostics:
        raise LockfileError(diagnostics)
    return lockfile


def verify_lockfile(lockfile: Lockfile, artifacts: Mapping[str, str | bytes | bytearray]) -> VerifyReport:
    """Verify lockfile invariants and artifact checksums against pinned rows."""
    if not isinstance(lockfile, Lockfile):
        raise TypeError("lockfile must be a Lockfile")
    if not isinstance(artifacts, Mapping):
        raise TypeError("artifacts must be a mapping")
    diagnostics = _validate_lockfile(lockfile)
    pinned = {f"{row.name}=={row.version}": row for row in lockfile.packages}
    matched: list[str] = []
    mismatches: list[tuple[str, str, str]] = []
    untracked: list[str] = []
    for key in sorted(artifacts):
        payload = artifacts[key]
        if isinstance(payload, str):
            data = payload.encode("utf-8")
        elif isinstance(payload, (bytes, bytearray)):
            data = bytes(payload)
        else:
            raise TypeError(f"artifact payload for {key!r} must be str or bytes")
        if key not in pinned:
            untracked.append(key)
            continue
        row = pinned[key]
        actual = hashlib.sha256(data).hexdigest()
        if hmac.compare_digest(actual, row.checksum):
            matched.append(key)
        else:
            mismatches.append((row.name, row.checksum, actual))
    missing = sorted(key for key in pinned if key not in artifacts)
    ok = not diagnostics and not missing and not mismatches and not untracked and bool(pinned)
    return VerifyReport(ok, len(artifacts), tuple(matched), tuple(missing),
                        tuple(mismatches), tuple(untracked), tuple(diagnostics))


def diff_lockfile(old: Lockfile, new: Lockfile) -> LockDiff:
    """Compare two lockfiles and classify every package row change."""
    if not isinstance(old, Lockfile) or not isinstance(new, Lockfile):
        raise TypeError("old and new must be Lockfile instances")
    old_rows = {row.name: row for row in old.packages}
    new_rows = {row.name: row for row in new.packages}
    changes: list[Change] = []
    counts = {key: 0 for key in ("added", "removed", "upgraded", "downgraded", "unchanged", "checksum_changed")}
    checksum_changes = 0
    for name in sorted(set(old_rows) | set(new_rows)):
        before, after = old_rows.get(name), new_rows.get(name)
        if before is None or after is None:
            kind, checksum_changed = ("added" if before is None else "removed"), False
        else:
            checksum_changed = before.checksum != after.checksum
            if before.version == after.version:
                kind = "checksum_changed" if checksum_changed else "unchanged"
            else:
                kind = "upgraded" if _version(after.version) > _version(before.version) else "downgraded"
        counts[kind] += 1
        checksum_changes += int(checksum_changed)
        changes.append(Change(name, kind, before.version if before else None, after.version if after else None,
                              before.checksum if before else None, after.checksum if after else None,
                              checksum_changed))
    return LockDiff(tuple(changes), counts["added"], counts["removed"], counts["upgraded"],
                    counts["downgraded"], counts["unchanged"], checksum_changes,
                    old.requirements != new.requirements)


def describe_lockfile(lockfile: Lockfile) -> LockDescription:
    """Summarize a lockfile without returning mutable references."""
    if not isinstance(lockfile, Lockfile):
        raise TypeError("lockfile must be a Lockfile")
    roots = {name for name, _ in lockfile.requirements}
    packages = tuple(PackageSummary(row.name, row.version, row.checksum, row.name in roots,
                                    tuple(dep for dep, _ in row.requires)) for row in lockfile.packages)
    return LockDescription(lockfile.schema, lockfile.digest(), tuple(lockfile.requirements),
                           len(packages), packages)
```

## Tests

### Input

```yaml
requirements:
  app: ">=1.0.0 <2.0.0"
available:
  app: [1.0.0, 1.4.0, 2.0.0]
```

### Expected

```yaml
pinned: {app: 1.4.0}
verified: true
conflicts: 0
```

```python
def _expect_error(error_type, call):
    try:
        call()
    except error_type as exc:
        return exc
    raise AssertionError(f"expected {error_type.__name__}")


def _sample_lockfile():
    available = {"app": ["1.0.0", "1.4.0", "2.0.0"], "core": ["1.0.0", "1.2.0", "1.3.0"],
                 "logging": ["0.9.0", "1.0.0"]}
    deps = {"app": {"1.4.0": {"core": ">=1.2.0 <1.3.0", "logging": "*"},
                    "1.0.0": {"core": ">=1.0.0"}}}
    checksums = {"app": {"1.4.0": "A" * 64}, "core": {"1.2.0": "b" * 64}}
    return freeze_lockfile({"app": ">=1.0.0 <2.0.0"}, available, deps, checksums)


def test_freeze_pins_highest_and_uses_checksums():
    lock = _sample_lockfile()
    rows = {row.name: row for row in lock.packages}
    assert sorted(rows) == ["app", "core", "logging"]
    assert (rows["app"].version, rows["app"].checksum) == ("1.4.0", "a" * 64)
    assert (rows["core"].version, rows["core"].checksum) == ("1.2.0", "b" * 64)
    assert rows["logging"].version == "1.0.0" and len(rows["logging"].checksum) == 64
    assert rows["app"].requires == (("core", ">=1.2.0 <1.3.0"), ("logging", "*"))
    assert lock.requirements == (("app", ">=1.0.0 <2.0.0"),)


def test_freeze_is_deterministic_and_backtracks():
    available = {"app": ["1.0.0", "1.4.0", "2.0.0"]}
    first = freeze_lockfile({"app": ">=1.0.0 <2.0.0"}, available)
    second = freeze_lockfile({"app": ">=1.0.0 <2.0.0"}, {"app": ["1.4.0", "1.0.0", "2.0.0"]})
    assert first == second and first.to_json() == second.to_json()
    assert first.to_dict()["digest"] == first.digest() and len(first.digest()) == 64
    older = freeze_lockfile({"app": ">=1.0.0 <1.4.0"}, available)
    assert older.packages[0].version == "1.0.0"
    assert older.packages[0].checksum != first.packages[0].checksum
    index = {"app": ["1.0.0", "1.1.0"], "lib": ["1.0.0", "2.0.0"]}
    deps = {"app": {"1.1.0": {"lib": "<2.0.0"}, "1.0.0": {"lib": ">=1.0.0"}}}
    lock = freeze_lockfile({"app": ">=1.0.0", "lib": ">=1.0.0"}, index, deps)
    rows = {row.name: row for row in lock.packages}
    assert (rows["app"].version, rows["lib"].version) == ("1.1.0", "1.0.0")


def test_freeze_diagnostics_and_validation():
    missing = _expect_error(LockfileError, lambda: freeze_lockfile({"app": ">=1.0.0"}, {"other": ["1.0.0"]}))
    assert [d.code for d in missing.diagnostics] == ["missing_package"]
    index = {"app": ["1.0.0"], "lib": ["1.0.0", "2.0.0"]}
    deps = {"app": {"1.0.0": {"lib": ">=2.0.0"}}}
    conflict = _expect_error(LockfileError,
                             lambda: freeze_lockfile({"app": ">=1.0.0", "lib": "<2.0.0"}, index, deps))
    assert conflict.diagnostics[0].code == "no_satisfying_version"
    assert conflict.diagnostics[0].package == "lib"
    available = {"app": ["1.0.0", "2.0.0"]}
    requirements = {"app": ">=1.0.0 <2.0.0"}
    snapshot = dict(available)
    freeze_lockfile(requirements, available)
    assert available == snapshot and requirements == {"app": ">=1.0.0 <2.0.0"}
    _expect_error(LockfileError, lambda: freeze_lockfile({}, available))
    _expect_error(TypeError, lambda: freeze_lockfile("app", available))
    _expect_error(TypeError, lambda: freeze_lockfile({"app": 1}, available))
    _expect_error(TypeError, lambda: freeze_lockfile({"app": "*"}, {"app": "1.0.0"}))
    _expect_error(LockfileError, lambda: freeze_lockfile({"APP": "*"}, {"APP": ["1.0.0"]}))
    _expect_error(LockfileError, lambda: freeze_lockfile({"app": "^1.0.0"}, available))
    _expect_error(LockfileError, lambda: freeze_lockfile({"app": "*"}, {"app": ["1.0.0", "1.0.0"]}))
    _expect_error(LockfileError, lambda: freeze_lockfile({"app": "*"}, {"app": ["1.0"]}))
    _expect_error(LockfileError,
                  lambda: freeze_lockfile({"app": "*"}, available, checksums={"app": {"1.0.0": "xyz"}}))


def test_verify_artifacts_and_tamper_detection():
    digest = hashlib.sha256(b"release-1.0.0").hexdigest()
    lock = freeze_lockfile({"app": "==1.0.0"}, {"app": ["1.0.0"]},
                           checksums={"app": {"1.0.0": digest}})
    report = verify_lockfile(lock, {"app==1.0.0": b"release-1.0.0"})
    assert report.ok is True and report.matched == ("app==1.0.0",) and report.checked == 1
    tampered = verify_lockfile(lock, {"app==1.0.0": "tampered"})
    assert tampered.ok is False and tampered.mismatches[0] == ("app", digest, hashlib.sha256(b"tampered").hexdigest())
    assert verify_lockfile(lock, {}).missing == ("app==1.0.0",)
    extra = verify_lockfile(lock, {"app==1.0.0": "release-1.0.0", "rogue==1.0.0": b"x"})
    assert extra.ok is False and extra.untracked == ("rogue==1.0.0",)
    fallback = freeze_lockfile({"app": "==1.0.0"}, {"app": ["1.0.0"]})
    assert verify_lockfile(fallback, {"app==1.0.0": b"any"}).ok is False
    _expect_error(TypeError, lambda: verify_lockfile(object(), {}))
    _expect_error(TypeError, lambda: verify_lockfile(lock, []))
    _expect_error(TypeError, lambda: verify_lockfile(lock, {"app==1.0.0": 5}))


def test_parse_roundtrip_and_tamper_detection():
    lock = _sample_lockfile()
    assert parse_lockfile(lock.to_json()) == lock
    assert parse_lockfile(lock.to_dict()) == lock
    raw = json.loads(lock.to_json())
    raw["packages"][0]["checksum"] = "0" * 64
    tampered = _expect_error(LockfileError, lambda: parse_lockfile(raw))
    assert "lockfile_digest_mismatch" in [d.code for d in tampered.diagnostics]
    raw = json.loads(lock.to_json())
    del raw["digest"]
    missing = _expect_error(LockfileError, lambda: parse_lockfile(raw))
    assert "invalid_digest" in [d.code for d in missing.diagnostics]
    _expect_error(LockfileError, lambda: parse_lockfile("not json"))
    _expect_error(LockfileError, lambda: parse_lockfile({"schema": SCHEMA}))
    _expect_error(TypeError, lambda: parse_lockfile(42))


def test_diff_and_describe():
    old = _sample_lockfile()
    new = freeze_lockfile(
        {"app": ">=1.0.0 <3.0.0", "static": "*"},
        {"app": ["1.0.0", "2.0.0"], "core": ["1.2.0"], "static": ["1.0.0"]},
        {"app": {"2.0.0": {"core": ">=1.2.0 <1.3.0"}}},
        checksums={"app": {"2.0.0": "c" * 64}, "core": {"1.2.0": "d" * 64}},
    )
    diff = diff_lockfile(old, new)
    by_name = {change.name: change for change in diff.changes}
    assert by_name["app"].kind == "upgraded" and by_name["app"].checksum_changed is True
    assert by_name["core"].kind == "checksum_changed"
    assert by_name["logging"].kind == "removed" and by_name["static"].kind == "added"
    assert (diff.added, diff.removed, diff.upgraded, diff.checksum_changed) == (1, 1, 1, 2)
    assert diff.requirements_changed is True
    same = diff_lockfile(old, old)
    assert same.unchanged == 3 and same.requirements_changed is False
    assert all(change.kind == "unchanged" for change in same.changes)
    downgrade = diff_lockfile(new, old)
    assert {c.name: c.kind for c in downgrade.changes}["app"] == "downgraded"
    _expect_error(TypeError, lambda: diff_lockfile(old, {}))
    description = describe_lockfile(old)
    assert description.digest == old.digest() and description.package_count == 3
    assert description.root_requirements == (("app", ">=1.0.0 <2.0.0"),)
    assert {row.name: row.direct for row in description.packages} == {
        "app": True, "core": False, "logging": False}
    assert {row.name: row.requires for row in description.packages}["app"] == ("core", "logging")
    _expect_error(TypeError, lambda: describe_lockfile(None))


def _run_tests():
    tests = [
        test_freeze_pins_highest_and_uses_checksums,
        test_freeze_is_deterministic_and_backtracks,
        test_freeze_diagnostics_and_validation,
        test_verify_artifacts_and_tamper_detection,
        test_parse_roundtrip_and_tamper_detection,
        test_diff_and_describe,
    ]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} lockfile tests")


_run_tests()
```

## Examples

### Freeze, serialize, and describe a resolved lockfile

```python
INDEX = {"app": ["1.0.0", "1.4.0", "2.0.0"], "core": ["1.2.0", "1.3.0"]}
DEPS = {"app": {"1.4.0": {"core": ">=1.2.0 <1.3.0"}}}
CHECKSUMS = {"app": {"1.4.0": hashlib.sha256(b"app-1.4.0").hexdigest()}}

lock = freeze_lockfile({"app": ">=1.0.0 <2.0.0"}, INDEX, DEPS, CHECKSUMS)
description = describe_lockfile(lock)
print("lockfile:", description.schema, "packages:", description.package_count)
for row in description.packages:
    print(" ", row.name, row.version, "direct" if row.direct else "transitive", row.checksum[:12])
print("json:", lock.to_json())
```

### Verify artifacts and inspect a tampered payload

```python
active = freeze_lockfile(
    {"app": "==1.0.0"},
    {"app": ["1.0.0"]},
    checksums={"app": {"1.0.0": hashlib.sha256(b"release-1.0.0").hexdigest()}},
)
report = verify_lockfile(active, {"app==1.0.0": b"release-1.0.0"})
print("verified:", report.ok, "matched:", report.matched)
tampered = verify_lockfile(active, {"app==1.0.0": b"release-1.0.1"})
print("tampered:", tampered.ok, "mismatches:", [m[0] for m in tampered.mismatches])
```

### Compare an old lockfile with an upgraded one

```python
old_lock = freeze_lockfile({"app": ">=1.0.0 <2.0.0"}, {"app": ["1.0.0", "1.4.0"]})
new_lock = freeze_lockfile({"app": ">=1.0.0 <3.0.0"}, {"app": ["1.0.0", "1.4.0", "2.0.0"]})
diff = diff_lockfile(old_lock, new_lock)
for change in diff.changes:
    print(change.name, change.kind, change.old_version, "->", change.new_version)
print("requirements changed:", diff.requirements_changed)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-lockfile`, version `2.0.0`, four declared capabilities |
| Deterministic lockfile generation | Conformant | Sorted rows, canonical JSON, stable fallback checksums tested |
| Pinned versions with checksums | Conformant | Exact triples and SHA-256 checksums validated and tested |
| Tamper detection | Conformant | `parse_lockfile` digest comparison and artifact mismatch tests |
| Lockfile diff | Conformant | Added, removed, upgraded, downgraded, checksum-changed cases tested |
| Description summary | Conformant | Direct flags, roots, digest, and package count tested |
| Structured validation | Conformant | `Diagnostic` records, `LockfileError`, `TypeError` boundaries |
| Offline stdlib-only behavior | Conformant | Standard library imports only; no I/O, network, or clock |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Empty requirements map | Raises `LockfileError` with `empty_requirements` | Supply at least one root range |
| Invalid package name or range token | Raises `LockfileError` with `invalid_name` or `invalid_range` | Normalize names and use supported operators |
| Duplicate or malformed candidate version | Raises `LockfileError` with `duplicate_candidate` or `invalid_version` | Deduplicate and use exact triples |
| Package absent from candidate index | Raises `LockfileError` with `missing_package` | Add candidates or remove the requirement |
| No candidate satisfies all constraints | Raises `LockfileError` with `no_satisfying_version` naming requesters | Widen a range or add a compatible version |
| Selected dependency conflicts during backtracking | Backtracks to a lower candidate; reports `dependency_conflict` if exhausted | Align dependency metadata or candidate index |
| Lockfile JSON edited after freezing | `parse_lockfile` raises `LockfileError` with `lockfile_digest_mismatch` | Restore canonical lockfile or re-freeze |
| Artifact bytes differ from pinned checksum | `verify_lockfile` returns `ok=False` with mismatch details | Rebuild or re-download the exact artifact |
| Artifact missing or extra | `verify_lockfile` lists `missing` or `untracked` keys | Supply exactly the pinned artifact set |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `freeze_lockfile` | `freeze_lockfile(requirements, available, dependencies=None, checksums=None)` | `Lockfile` |
| `verify_lockfile` | `verify_lockfile(lockfile, artifacts)` | `VerifyReport` |
| `diff_lockfile` | `diff_lockfile(old, new)` | `LockDiff` |
| `describe_lockfile` | `describe_lockfile(lockfile)` | `LockDescription` |
| `parse_lockfile` | `parse_lockfile(payload)` | Verified `Lockfile` |

## Related Modules

- [Summarizer Package Manifest](./package.mam) — manifest format this lockfile pins against
- [Package Publisher Manifest](./publisher.mam) — artifact checksums for release publication
- [Package Installer Plan](./installer.mam) — deterministic install layout from pinned versions
- [Package Compatibility Matrix](./compatibility.mam) — range evaluation and upgrade planning
- [Package System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Package templates](../../../templates/package/)
- [Summarizer Package Manifest](./package.mam)
- [Package Compatibility Matrix](./compatibility.mam)
