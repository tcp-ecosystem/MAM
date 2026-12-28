---
# MAM Metadata
id: example-package-compat
name: Package Compatibility Matrix
version: 2.0.0
type: package

author: MAM Team

description: >
  Deterministic package compatibility analysis: strict semver parsing and
  range evaluation with comparison, caret, tilde, wildcard, and OR clauses,
  environment checks for runtime, language version, capabilities, and
  dependency versions, dependency conflict matrix reporting, and ordered
  upgrade or migration plans with no external side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - package
  - compatibility
  - versions

dependencies: []

capabilities:
  - evaluate_range
  - check_environment
  - conflict_report
  - upgrade_plan

permissions:
  filesystem:
    - read
---

# Package Compatibility Matrix

## Purpose

Compatibility questions deserve a single deterministic answer. This module
parses strict SemVer versions, evaluates range expressions with comparison
operators, caret and tilde shorthand, wildcards, `!=` exclusions, and `||`
alternation, and reports the matching clause. `check_environment` compares a
requirement document against a concrete environment description covering
runtime name, language version, capability names, and installed package
versions.

`conflict_report` collects every constraint on each dependency across a
requester graph and decides whether a version exists that satisfies all of
them, using an explicit candidate index or deterministic boundary probes.
`upgrade_plan` resolves target ranges against available versions and produces
an ordered migration plan with removals first, then upgrades, downgrades, and
additions, then unchanged pins. Every function is pure and offline.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| version | string | Yes | Strict SemVer string to evaluate or resolve |
| range | string | Yes | Range expression with comparison, caret, tilde, wildcard, or OR |
| requirement | object | Yes | Runtime, language range, capabilities, and package ranges |
| environment | object | Yes | Runtime name, language version, capabilities, package versions |
| graph | object | Yes | Map of requester to dependency name to range constraint |
| available | object | No | Map of package name to candidate version sequences |
| current_requirements | object | Yes | Existing requirement ranges before migration |
| target_requirements | object | Yes | Desired requirement ranges after migration |
| locked | object | No | Map of package name to currently locked version |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| evaluation | object | `RangeEvaluation` with satisfied flag, matched clause, clause count |
| report | object | `EnvironmentReport` with runtime, language, capability, package outcomes |
| matrix | object | `ConflictReport` with per-dependency `ConflictRow` records and diagnostics |
| plan | object | `UpgradePlan` with ordered `UpgradeStep` records, counts, target lock |

## Capabilities

### evaluate_range

Parse a strict SemVer version and range expression, then decide whether the
version satisfies any OR clause. Returns the one-based index of the first
matching clause or `None` when no clause matches; malformed input raises
`CompatibilityError`.

### check_environment

Validate a requirement document and environment description, then report
runtime mismatches, language version mismatches, missing capabilities, and
unsatisfied or missing packages with structured diagnostics and an `ok` flag.

### conflict_report

Build the dependency conflict matrix from a requester graph. Each row records
all constraints on a dependency, candidate versions considered, versions that
satisfy every constraint, and a conflict flag. Uses the supplied `available`
index when given, otherwise deterministic boundary probes.

### upgrade_plan

Resolve each target requirement to the highest available satisfying version,
classify every package as remove, add, upgrade, downgrade, or keep relative
to locked versions, validate all target ranges, and return a deterministic
ordered plan with a resolved target lock and summary counts.

## Dependency Ranges

- Versions are `MAJOR.MINOR.PATCH` with optional `-pre.release` identifiers
  and optional `+build` metadata; numeric pre-release identifiers forbid
  leading zeros, and build metadata is ignored in precedence.
- Comparison operators `>=`, `<=`, `>`, `<`, `==`, `=` and `!=` must be
  attached to a version token, for example `>=1.2.0 <2.0.0`.
- Caret ranges `^M.m.p` allow changes that do not modify the leftmost
  non-zero component; tilde ranges `~M.m.p` allow patch-level changes.
- Wildcards `*`, `1.x`, and `1.2.x` (also `X` and `*` in place of `x`) expand
  to half-open intervals; spaces or commas join AND tokens and `||` joins OR
  clauses.
- Pre-release versions compare by SemVer precedence and are not excluded
  implicitly; constraints must say what they want.

## Compatibility

| Requirement key | Environment key | Check |
|-----------------|-----------------|-------|
| `runtime` | `runtime` | Exact runtime name match |
| `language` | `language_version` | SemVer range over language version |
| `capabilities` | `capabilities` | Every required capability must be present |
| `packages` | `packages` | Each package must be installed and satisfy its range |

- Unknown requirement keys and malformed inputs raise `CompatibilityError`
  or `TypeError`; known compatibility mismatches are returned in the report
  with `ok=False` and diagnostics.
- Conflict rows preserve requester names and original range text, so a
  conflict can be explained without recomputing the graph.
- Upgrade ordering phases are: `remove` first, then `add`, `upgrade`, and
  `downgrade` sorted by package name, then `keep` sorted by package name.

## Integrity

- Range and version parsing are total and deterministic: identical inputs
  produce identical results in any process without environment or clock data.
- No network, filesystem, locale, timezone, hash randomization, or global
  mutable state is consulted; results contain only frozen dataclasses.
- Diagnostics are frozen `Diagnostic(code, subject, message)` records; errors
  carry all collected diagnostics in `CompatibilityError.diagnostics`.
- Candidate resolution always picks the highest satisfying version by SemVer
  precedence, never by input order, and reports every unsolvable package.
- Mismatch reports never mutate requirement, environment, graph, or locked
  mappings; copies are returned for all lists and mappings.

## Rules

- Inputs must be mappings or sequences of the documented types; container
  and field type mistakes raise `TypeError`.
- Package and requester names match `[a-z0-9][a-z0-9._-]{0,63}`; ranges must
  be non-empty strings with at least one valid token per clause.
- `evaluate_range` raises `CompatibilityError` for invalid versions and
  ranges instead of returning `False`, so typos never look like mismatches.
- `conflict_report` with `available` considers exactly the listed candidates;
  without it, probes include bound versions, following patch, minor, and major
  releases, same-core `-0` pre-releases, and `0.0.0`.
- `upgrade_plan` treats `locked=None` as an empty lock; packages present only
  in the lock are removed, and target packages without a satisfying available
  version abort the whole plan with `no_satisfying_version` diagnostics.
- Counts in `UpgradePlan` always equal the number of steps per action.

## Workflow

```mermaid
flowchart TD
    A[version and range] --> B{parse strict semver}
    B -->|no| X[raise CompatibilityError]
    B -->|yes| C[parse OR clauses and tokens]
    C --> D{evaluate comparisons}
    D --> E[RangeEvaluation matched clause]
    F[requirement and environment] --> G{validate shapes and ranges}
    G -->|no| X
    G -->|yes| H[compare runtime language capabilities packages]
    H --> I[EnvironmentReport with diagnostics]
    J[requester graph] --> K[collect constraints per dependency]
    K --> L{candidate index supplied}
    L -->|yes| M[use listed versions]
    L -->|no| N[derive boundary probe versions]
    M --> O[intersect constraints]
    N --> O
    O --> P[ConflictReport rows and conflicts]
    Q[target ranges and locked versions] --> R[resolve highest satisfying version]
    R --> S{all resolved}
    S -->|no| X
    S -->|yes| T[classify remove add upgrade downgrade keep]
    T --> U[order phases and emit UpgradePlan]
```

## Python

```python
"""Deterministic SemVer compatibility and upgrade planning (stdlib only)."""

import re
from dataclasses import dataclass
from functools import cmp_to_key
from typing import Any, Mapping, Sequence

NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
VERSION_RE = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?"
    r"(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
)
WILDCARD_MAJOR_RE = re.compile(r"^(0|[1-9]\d*)\.(?:x|X|\*)$")
WILDCARD_MINOR_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(?:x|X|\*)$")
TOKEN_RE = re.compile(r"^(>=|<=|>|<|==|=|!=)?(.+)$")
REQUIREMENT_KEYS = {"runtime", "language", "capabilities", "packages"}

Bound = tuple[str, "Version"]
Clause = tuple[Bound, ...]
ParsedRange = tuple[Clause, ...]


@dataclass(frozen=True)
class Diagnostic:
    """Structured compatibility diagnostic."""
    code: str
    subject: str
    message: str


class CompatibilityError(ValueError):
    """Semantic compatibility failure carrying immutable diagnostics."""

    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))


@dataclass(frozen=True)
class Version:
    """Strict SemVer value with pre-release and build metadata."""
    major: int
    minor: int
    patch: int
    prerelease: tuple[str, ...] = ()
    build: tuple[str, ...] = ()

    def __str__(self) -> str:
        text = f"{self.major}.{self.minor}.{self.patch}"
        if self.prerelease:
            text += "-" + ".".join(self.prerelease)
        if self.build:
            text += "+" + ".".join(self.build)
        return text


@dataclass(frozen=True)
class RangeEvaluation:
    """Result of evaluating one version against a range expression."""
    version: str
    range: str
    satisfied: bool
    matched_clause: int | None
    clauses: int


@dataclass(frozen=True)
class EnvironmentReport:
    """Result of checking requirements against an environment."""
    ok: bool
    runtime_ok: bool
    language_ok: bool
    missing_capabilities: tuple[str, ...]
    satisfied_packages: tuple[str, ...]
    unsatisfied_packages: tuple[str, ...]
    checked_packages: int
    diagnostics: tuple[Diagnostic, ...]


@dataclass(frozen=True)
class ConflictRow:
    """One dependency row in a conflict matrix."""
    package: str
    constraints: tuple[tuple[str, str], ...]
    candidates_considered: int
    satisfying: tuple[str, ...]
    conflict: bool


@dataclass(frozen=True)
class ConflictReport:
    """Dependency conflict matrix across a requester graph."""
    ok: bool
    rows: tuple[ConflictRow, ...]
    conflicts: tuple[str, ...]
    checked: int
    diagnostics: tuple[Diagnostic, ...]


@dataclass(frozen=True)
class UpgradeStep:
    """One ordered package migration action."""
    order: int
    action: str
    package: str
    from_version: str | None
    to_version: str | None
    target_range: str | None


@dataclass(frozen=True)
class UpgradePlan:
    """Deterministic upgrade and migration plan."""
    steps: tuple[UpgradeStep, ...]
    target_lock: tuple[tuple[str, str], ...]
    changed_requirements: tuple[str, ...]
    adds: int
    removes: int
    upgrades: int
    downgrades: int
    keeps: int


def _diag(code: str, subject: str, message: str) -> Diagnostic:
    return Diagnostic(code, subject, message)


def _pkg(name: Any, role: str = "package") -> str:
    if not isinstance(name, str):
        raise TypeError(f"{role} name must be a string")
    if not NAME_RE.match(name):
        raise CompatibilityError([_diag("invalid_name", str(name), f"invalid {role} name {name!r}")])
    return name


def _parse_version(text: Any, subject: str = "version") -> Version:
    if not isinstance(text, str):
        raise TypeError(f"{subject} version must be a string")
    match = VERSION_RE.match(text)
    if not match:
        raise CompatibilityError([_diag("invalid_version", subject, f"invalid SemVer version {text!r}")])
    prerelease = tuple(match.group(4).split(".")) if match.group(4) else ()
    for identifier in prerelease:
        if identifier.isdigit() and len(identifier) > 1 and identifier.startswith("0"):
            raise CompatibilityError([_diag("invalid_version", subject, f"leading zero in pre-release of {text!r}")])
    build = tuple(match.group(5).split(".")) if match.group(5) else ()
    return Version(int(match.group(1)), int(match.group(2)), int(match.group(3)), prerelease, build)


def _cmp(left: Version, right: Version) -> int:
    left_core = (left.major, left.minor, left.patch)
    right_core = (right.major, right.minor, right.patch)
    if left_core != right_core:
        return (left_core > right_core) - (left_core < right_core)
    if not left.prerelease or not right.prerelease:
        return (bool(not left.prerelease) - bool(not right.prerelease))
    for a, b in zip(left.prerelease, right.prerelease):
        if a == b:
            continue
        a_num, b_num = a.isdigit(), b.isdigit()
        if a_num and b_num:
            return (int(a) > int(b)) - (int(a) < int(b))
        if a_num != b_num:
            return -1 if a_num else 1
        return (a > b) - (a < b)
    return (len(left.prerelease) > len(right.prerelease)) - (len(left.prerelease) < len(right.prerelease))


def _version_key(pairs: list[tuple[str, Version]]) -> list[tuple[str, Version]]:
    return sorted(pairs, key=cmp_to_key(lambda a, b: _cmp(a[1], b[1])))


def _bounds(token: str, subject: str) -> list[Bound]:
    if token in ("*", "x", "X"):
        return []
    major_wild = WILDCARD_MAJOR_RE.match(token)
    if major_wild:
        major = int(major_wild.group(1))
        return [(">=", Version(major, 0, 0)), ("<", Version(major + 1, 0, 0))]
    minor_wild = WILDCARD_MINOR_RE.match(token)
    if minor_wild:
        major, minor = int(minor_wild.group(1)), int(minor_wild.group(2))
        return [(">=", Version(major, minor, 0)), ("<", Version(major, minor + 1, 0))]
    if token.startswith("^") or token.startswith("~"):
        try:
            base = _parse_version(token[1:], subject)
        except CompatibilityError:
            raise CompatibilityError([_diag("invalid_range", subject, f"invalid range token {token!r}")]) from None
        if token.startswith("^"):
            if base.major > 0:
                upper = Version(base.major + 1, 0, 0)
            elif base.minor > 0:
                upper = Version(0, base.minor + 1, 0)
            else:
                upper = Version(0, 0, base.patch + 1)
        else:
            upper = Version(base.major, base.minor + 1, 0)
        return [(">=", base), ("<", upper)]
    match = TOKEN_RE.match(token)
    assert match is not None
    operator = match.group(1) or "=="
    if operator == "=":
        operator = "=="
    try:
        version = _parse_version(match.group(2), subject)
    except CompatibilityError:
        raise CompatibilityError([_diag("invalid_range", subject, f"invalid range token {token!r}")]) from None
    return [(operator, version)]


def _parse_range(spec: Any, subject: str = "range") -> ParsedRange:
    if not isinstance(spec, str):
        raise TypeError("range must be a string")
    text = spec.strip()
    if not text:
        raise CompatibilityError([_diag("invalid_range", subject, "range must not be empty")])
    clauses: list[Clause] = []
    for raw_clause in text.split("||"):
        clause = raw_clause.strip()
        if not clause:
            raise CompatibilityError([_diag("invalid_range", subject, f"empty OR clause in {spec!r}")])
        bounds: list[Bound] = []
        for token in (part for part in re.split(r"[\s,]+", clause) if part):
            bounds.extend(_bounds(token, subject))
        clauses.append(tuple(bounds))
    return tuple(clauses)


def _satisfies(version: Version, operator: str, bound: Version) -> bool:
    outcome = _cmp(version, bound)
    table = {">=": outcome >= 0, "<=": outcome <= 0, ">": outcome > 0,
             "<": outcome < 0, "==": outcome == 0, "!=": outcome != 0}
    if operator not in table:
        raise CompatibilityError([_diag("invalid_range", "", f"unsupported operator {operator!r}")])
    return table[operator]


def _matches(version: Version, parsed: ParsedRange) -> bool:
    return any(all(_satisfies(version, op, bound) for op, bound in clause) for clause in parsed)


def evaluate_range(version: str, spec: str) -> RangeEvaluation:
    """Evaluate strict SemVer version against a range expression."""
    parsed_version = _parse_version(version, "version")
    clauses = _parse_range(spec, "range")
    matched: int | None = None
    for index, clause in enumerate(clauses, start=1):
        if all(_satisfies(parsed_version, op, bound) for op, bound in clause):
            matched = index
            break
    return RangeEvaluation(version, spec, matched is not None, matched, len(clauses))


def _string_list(value: Any, label: str) -> list[str]:
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence):
        raise TypeError(f"{label} must be a sequence of strings")
    result: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise TypeError(f"{label} entries must be strings")
        if not item.strip():
            raise CompatibilityError([_diag("invalid_capability", label, f"{label} entry must not be blank")])
        result.append(item)
    return result


def _string_map(value: Any, label: str) -> dict[str, str]:
    if not isinstance(value, Mapping):
        raise TypeError(f"{label} must be a mapping")
    result: dict[str, str] = {}
    for key, item in value.items():
        if not isinstance(key, str) or not isinstance(item, str):
            raise TypeError(f"{label} must map strings to strings")
        _pkg(key, "package")
        result[key] = item
    return result


def check_environment(requirement: Mapping[str, Any], environment: Mapping[str, Any]) -> EnvironmentReport:
    """Check runtime, language, capabilities, and packages in an environment."""
    if not isinstance(requirement, Mapping):
        raise TypeError("requirement must be a mapping")
    if not isinstance(environment, Mapping):
        raise TypeError("environment must be a mapping")
    unknown = sorted(set(requirement) - REQUIREMENT_KEYS)
    if unknown:
        raise CompatibilityError([_diag("unknown_field", "requirement", f"unknown requirement fields: {', '.join(unknown)}")])
    req_runtime = requirement.get("runtime")
    if req_runtime is not None:
        if not isinstance(req_runtime, str):
            raise TypeError("requirement runtime must be a string")
        if not req_runtime.strip():
            raise CompatibilityError([_diag("invalid_runtime", "runtime", "runtime must not be blank")])
    req_language = requirement.get("language")
    if req_language is not None:
        _parse_range(req_language, "language")
    req_caps = sorted(set(_string_list(requirement.get("capabilities", []), "capabilities")))
    req_packages = _string_map(requirement.get("packages", {}), "requirement packages")
    range_map = {name: _parse_range(spec, name) for name, spec in req_packages.items()}
    env_runtime = environment.get("runtime")
    if not isinstance(env_runtime, str):
        raise TypeError("environment runtime must be a string")
    env_language = environment.get("language_version")
    env_language_version = _parse_version(env_language, "language")
    env_caps = set(_string_list(environment.get("capabilities", []), "environment capabilities"))
    env_packages = _string_map(environment.get("packages", {}), "environment packages")
    env_versions = {name: _parse_version(text, name) for name, text in env_packages.items()}
    diagnostics: list[Diagnostic] = []
    runtime_ok = req_runtime is None or req_runtime == env_runtime
    if not runtime_ok:
        diagnostics.append(_diag("runtime_mismatch", "runtime", f"requires runtime {req_runtime!r}, got {env_runtime!r}"))
    language_ok = True
    if req_language is not None and not _matches(env_language_version, _parse_range(req_language, "language")):
        language_ok = False
        diagnostics.append(_diag("language_mismatch", "language",
                                 f"language {env_language} does not satisfy {req_language}"))
    missing_caps = tuple(cap for cap in req_caps if cap not in env_caps)
    for cap in missing_caps:
        diagnostics.append(_diag("missing_capability", cap, f"required capability {cap!r} is absent"))
    satisfied: list[str] = []
    unsatisfied: list[str] = []
    for name in sorted(req_packages):
        spec = req_packages[name]
        if name not in env_packages:
            unsatisfied.append(f"{name} is required {spec} but is not installed")
            diagnostics.append(_diag("missing_package", name, f"{name} is not installed"))
            continue
        if _matches(env_versions[name], range_map[name]):
            satisfied.append(f"{name} {env_packages[name]} satisfies {spec}")
        else:
            unsatisfied.append(f"{name} {env_packages[name]} does not satisfy {spec}")
            diagnostics.append(_diag("package_mismatch", name, f"{name} {env_packages[name]} does not satisfy {spec}"))
    ok = runtime_ok and language_ok and not missing_caps and not unsatisfied
    return EnvironmentReport(ok, runtime_ok, language_ok, missing_caps, tuple(satisfied),
                             tuple(unsatisfied), len(req_packages), tuple(diagnostics))


def _candidate_index(available: Any) -> dict[str, list[tuple[str, Version]]]:
    if not isinstance(available, Mapping):
        raise TypeError("available must be a mapping")
    result: dict[str, list[tuple[str, Version]]] = {}
    for name in sorted(available):
        _pkg(name)
        raw = available[name]
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
            raise TypeError(f"available[{name!r}] must be a sequence of versions")
        pairs: list[tuple[str, Version]] = []
        seen: set[str] = set()
        for item in raw:
            if not isinstance(item, str):
                raise TypeError("available versions must be strings")
            parsed = _parse_version(item, name)
            if item in seen:
                raise CompatibilityError([_diag("duplicate_version", name, f"version {item} is listed twice")])
            seen.add(item)
            pairs.append((item, parsed))
        result[name] = _version_key(pairs)
    return result


def _probe_versions(entries: Sequence[tuple[str, str, ParsedRange]]) -> list[tuple[str, Version]]:
    probes: dict[str, Version] = {}

    def add(version: Version) -> None:
        probes.setdefault(str(version), version)

    add(Version(0, 0, 0))
    for _, _, clauses in entries:
        for clause in clauses:
            for _, bound in clause:
                add(bound)
                add(Version(bound.major, bound.minor, bound.patch + 1))
                add(Version(bound.major, bound.minor + 1, 0))
                add(Version(bound.major + 1, 0, 0))
                add(Version(bound.major, bound.minor, bound.patch, ("0",)))
    return _version_key(list(probes.items()))


def conflict_report(graph: Mapping[str, Mapping[str, str]],
                    available: Mapping[str, Sequence[str]] | None = None) -> ConflictReport:
    """Build a dependency conflict matrix for a requester graph."""
    if not isinstance(graph, Mapping):
        raise TypeError("graph must be a mapping")
    constraints: dict[str, list[tuple[str, str, ParsedRange]]] = {}
    for requester in sorted(graph):
        _pkg(requester, "requester")
        edges = graph[requester]
        if not isinstance(edges, Mapping):
            raise TypeError(f"graph[{requester!r}] must be a mapping")
        for dep in sorted(edges):
            _pkg(dep, "dependency")
            spec = edges[dep]
            if not isinstance(spec, str):
                raise TypeError("dependency range must be a string")
            constraints.setdefault(dep, []).append((requester, spec, _parse_range(spec, dep)))
    index = _candidate_index(available) if available is not None else None
    rows: list[ConflictRow] = []
    conflicts: list[str] = []
    diagnostics: list[Diagnostic] = []
    for dep in sorted(constraints):
        entries = constraints[dep]
        candidates = index.get(dep, []) if index is not None else _probe_versions(entries)
        satisfying = [text for text, version in candidates
                      if all(_matches(version, parsed) for _, _, parsed in entries)]
        failed = not satisfying
        rows.append(ConflictRow(dep, tuple((requester, spec) for requester, spec, _ in entries),
                                len(candidates), tuple(satisfying), failed))
        if failed:
            conflicts.append(dep)
            detail = "; ".join(f"{requester} requires {spec}" for requester, spec, _ in entries)
            code = "missing_package" if index is not None and dep not in index else "conflict"
            diagnostics.append(_diag(code, dep, f"no version of {dep} satisfies: {detail}"))
    return ConflictReport(not conflicts, tuple(rows), tuple(conflicts), len(constraints), tuple(diagnostics))


def _requirement_map(value: Any, label: str) -> dict[str, str]:
    mapping = _string_map(value, label)
    for name, spec in mapping.items():
        _parse_range(spec, name)
    return mapping


def _locked_versions(value: Any) -> dict[str, str]:
    if value is None:
        return {}
    mapping = _string_map(value, "locked")
    for name, version in mapping.items():
        _parse_version(version, name)
    return mapping


def upgrade_plan(current_requirements: Mapping[str, str], target_requirements: Mapping[str, str],
                 available: Mapping[str, Sequence[str]], locked: Mapping[str, str] | None = None) -> UpgradePlan:
    """Resolve target ranges and produce an ordered migration plan."""
    current = _requirement_map(current_requirements, "current_requirements")
    target = _requirement_map(target_requirements, "target_requirements")
    index = _candidate_index(available)
    locked_map = _locked_versions(locked)
    pending: list[tuple[int, str, str, str | None, str | None, str | None]] = []
    target_lock: list[tuple[str, str]] = []
    failures: list[Diagnostic] = []
    for name in sorted(target):
        spec = target[name]
        parsed = _parse_range(spec, name)
        matches = [(text, version) for text, version in index.get(name, []) if _matches(version, parsed)]
        if not matches:
            failures.append(_diag("no_satisfying_version", name, f"no available version of {name} satisfies {spec}"))
            continue
        chosen = matches[-1][0]
        target_lock.append((name, chosen))
        before = locked_map.get(name)
        if before is None:
            pending.append((1, "add", name, None, chosen, spec))
        else:
            comparison = _cmp(_parse_version(before, name), _parse_version(chosen, name))
            if comparison == 0:
                pending.append((3, "keep", name, before, chosen, spec))
            elif comparison < 0:
                pending.append((1, "upgrade", name, before, chosen, spec))
            else:
                pending.append((1, "downgrade", name, before, chosen, spec))
    for name in sorted(locked_map):
        if name not in target:
            pending.append((0, "remove", name, locked_map[name], None, None))
    if failures:
        raise CompatibilityError(failures)
    pending.sort(key=lambda row: (row[0], row[2]))
    steps = tuple(UpgradeStep(order, action, name, before, after, spec)
                  for order, (_, action, name, before, after, spec) in enumerate(pending, start=1))
    counts = {action: sum(1 for step in steps if step.action == action)
              for action in ("add", "remove", "upgrade", "downgrade", "keep")}
    changed = tuple(sorted(name for name in set(current) | set(target)
                           if current.get(name) != target.get(name)))
    return UpgradePlan(steps, tuple(sorted(target_lock)), changed, counts["add"], counts["remove"],
                       counts["upgrade"], counts["downgrade"], counts["keep"])
```

## Tests

### Input

```yaml
version: 3.12.4
range: ">=3.12.0 <4.0.0"
requirement:
  runtime: python
  language: ">=3.12.0 <4.0.0"
  capabilities: [hashlib.sha256]
```

### Expected

```yaml
satisfied: true
runtime_ok: true
conflicts: 0
```

```python
def _expect_error(error_type, call):
    try:
        call()
    except error_type as exc:
        return exc
    raise AssertionError(f"expected {error_type.__name__}")


def test_evaluate_range_operators_shorthand_and_or():
    cases = [
        ("1.5.0", ">=1.2.0 <2.0.0", True, 1),
        ("2.0.0", ">=1.2.0 <2.0.0", False, None),
        ("1.2.3", "1.2.3", True, 1),
        ("1.2.4", "!=1.2.3 >=1.0.0", True, 1),
        ("1.2.3", "!=1.2.3 >=1.0.0", False, None),
        ("1.9.9", "^1.2.3", True, 1),
        ("2.0.0", "^1.2.3", False, None),
        ("0.2.9", "^0.2.3", True, 1),
        ("0.3.0", "^0.2.3", False, None),
        ("0.0.3", "^0.0.3", True, 1),
        ("0.0.4", "^0.0.3", False, None),
        ("1.2.9", "~1.2.3", True, 1),
        ("1.3.0", "~1.2.3", False, None),
        ("1.8.0", "1.x", True, 1),
        ("2.0.0", "1.x", False, None),
        ("1.2.7", "1.2.*", True, 1),
        ("1.3.0", "1.2.x", False, None),
        ("4.0.0", "*", True, 1),
        ("1.2.3", ">=2.0.0 || >=1.0.0 <1.5.0", True, 2),
        ("0.9.0", ">=2.0.0 || >=1.0.0 <1.5.0", False, None),
    ]
    for version, spec, satisfied, matched in cases:
        result = evaluate_range(version, spec)
        assert (result.satisfied, result.matched_clause) == (satisfied, matched), (version, spec)
        assert result.version == version and result.range == spec
    assert evaluate_range("1.2.3+build.5", "==1.2.3").satisfied is True
    assert evaluate_range("1.2.3-beta.2", "<1.2.3").satisfied is True
    assert evaluate_range("1.2.3-beta.2", ">1.2.3-alpha.1").satisfied is True
    assert evaluate_range("1.2.3-beta.10", ">1.2.3-beta.2").satisfied is True
    assert evaluate_range("1.2.3-alpha.1", "~1.2.3-beta.1 || ^2.0.0").satisfied is False
    assert evaluate_range("1.2.3-beta.2", "~1.2.3-beta.1 || ^2.0.0").matched_clause == 1
    assert evaluate_range("1.2.3", ">=1.2.3 <=1.2.3").clauses == 1


def test_evaluate_range_rejects_malformed_inputs():
    bad_versions = ["1.2", "01.2.3", "1.2.3-01", "1.2.3-", "v1.2.3", "1.2.3.4", ""]
    for version in bad_versions:
        error = _expect_error(CompatibilityError, lambda v=version: evaluate_range(v, "*"))
        assert error.diagnostics[0].code == "invalid_version"
    bad_ranges = ["", "   ", ">=1.0.0 ||", "1.2", "^1.2", "~1", "~>1.2.3", ">=1.2.3 <", "==01.0.0"]
    for spec in bad_ranges:
        error = _expect_error(CompatibilityError, lambda s=spec: evaluate_range("1.0.0", s))
        assert error.diagnostics[0].code == "invalid_range", spec
    _expect_error(TypeError, lambda: evaluate_range(1, "*"))
    _expect_error(TypeError, lambda: evaluate_range("1.0.0", 3))


def test_check_environment_success_mismatches_and_purity():
    requirement = {"runtime": "python", "language": ">=3.12.0 <4.0.0",
                   "capabilities": ["hashlib.sha256", "filesystem.read"],
                   "packages": {"mam-runtime": ">=1.2.0 <2.0.0", "core": "^1.2.0"}}
    environment = {"runtime": "python", "language_version": "3.12.4",
                   "capabilities": ["filesystem.read", "hashlib.sha256", "extra"],
                   "packages": {"mam-runtime": "1.5.0", "core": "1.4.0"}}
    snapshot_req, snapshot_env = dict(requirement), {**environment, "packages": dict(environment["packages"])}
    report = check_environment(requirement, environment)
    assert report.ok is True and report.runtime_ok is True and report.language_ok is True
    assert report.missing_capabilities == () and report.unsatisfied_packages == ()
    assert report.checked_packages == 2 and len(report.satisfied_packages) == 2
    assert requirement == snapshot_req and environment == snapshot_env
    bad_env = {"runtime": "node", "language_version": "3.11.9",
               "capabilities": ["hashlib.sha256"],
               "packages": {"mam-runtime": "2.0.0"}}
    bad = check_environment(requirement, bad_env)
    assert bad.ok is False and bad.runtime_ok is False and bad.language_ok is False
    assert bad.missing_capabilities == ("filesystem.read",)
    assert len(bad.unsatisfied_packages) == 2
    codes = [d.code for d in bad.diagnostics]
    for code in ("runtime_mismatch", "language_mismatch", "missing_capability", "missing_package", "package_mismatch"):
        assert code in codes
    partial = check_environment({"runtime": "python"}, environment)
    assert partial.ok is True and partial.checked_packages == 0
    _expect_error(CompatibilityError, lambda: check_environment({"unknown": 1}, environment))
    _expect_error(CompatibilityError, lambda: check_environment({"language": ">=x"}, environment))
    _expect_error(TypeError, lambda: check_environment([], environment))
    _expect_error(TypeError, lambda: check_environment({"runtime": 1}, environment))
    _expect_error(TypeError, lambda: check_environment({}, {"runtime": "python"}))
    _expect_error(CompatibilityError, lambda: check_environment({}, {"runtime": "python", "language_version": "3.12"}))


def test_conflict_report_with_index_and_derived_probes():
    graph = {
        "app": {"lib": ">=1.0.0 <2.0.0", "util": "^1.0.0"},
        "plugin": {"lib": ">=1.4.0 <2.0.0"},
        "legacy": {"util": "~1.2.0"},
    }
    available = {"lib": ["1.0.0", "1.5.0", "2.0.0"], "util": ["1.2.3", "1.3.0", "2.0.0"]}
    report = conflict_report(graph, available)
    assert report.ok is True and report.conflicts == () and report.checked == 2
    rows = {row.package: row for row in report.rows}
    assert rows["lib"].satisfying == ("1.5.0",)
    assert rows["lib"].constraints == (("app", ">=1.0.0 <2.0.0"), ("plugin", ">=1.4.0 <2.0.0"))
    assert rows["util"].satisfying == ("1.2.3",)
    assert rows["lib"].conflict is False and rows["util"].conflict is False
    conflicting = {"app": {"lib": ">=1.0.0 <1.5.0", "util": "^1.0.0"},
                   "plugin": {"lib": ">=1.5.0"}, "legacy": {"util": "~2.0.0"}}
    bad = conflict_report(conflicting, available)
    assert bad.ok is False and bad.conflicts == ("lib", "util")
    assert {row.package: row.conflict for row in bad.rows} == {"lib": True, "util": True}
    assert {d.code for d in bad.diagnostics} == {"conflict"}
    missing = conflict_report({"app": {"ghost": ">=1.0.0"}}, available)
    assert missing.conflicts == ("ghost",) and missing.rows[0].candidates_considered == 0
    assert missing.diagnostics[0].code == "missing_package"
    probes = conflict_report({"app": {"lib": ">=1.0.0 <2.0.0"}, "plugin": {"lib": ">=1.5.0 <2.0.0"}})
    lib_row = [row for row in probes.rows if row.package == "lib"][0]
    assert probes.ok is True and "1.5.0" in lib_row.satisfying
    alone = conflict_report({"app": {"x": ">=1.0.0 <1.1.0"}})
    assert alone.ok is True and "1.0.0" in alone.rows[0].satisfying
    imp = conflict_report({"app": {"x": ">=1.0.0 <1.0.1"}, "other": {"x": ">=1.0.1"}})
    assert imp.ok is False and imp.conflicts == ("x",)
    _expect_error(TypeError, lambda: conflict_report([]))
    _expect_error(TypeError, lambda: conflict_report({"app": []}))
    _expect_error(CompatibilityError, lambda: conflict_report({"app": {"x": ">=1.0.0 <"}}))
    _expect_error(CompatibilityError, lambda: conflict_report({"Bad": {"x": "*"}}))
    _expect_error(CompatibilityError, lambda: conflict_report({"app": {"x": "*"}}, {"x": ["1.0.0", "1.0.0"]}))


def test_upgrade_plan_orders_actions_and_reports_counts():
    current = {"app": ">=1.0.0 <2.0.0", "util": "==2.0.0", "old": "*"}
    target = {"app": ">=2.0.0", "util": "==2.0.0", "new": ">=1.0.0", "feature": "*"}
    available = {"app": ["1.0.0", "2.0.0", "3.0.0"], "util": ["2.0.0"],
                 "new": ["1.0.0", "1.5.0"], "feature": ["1.0.0", "1.2.0"], "old": ["1.0.0"]}
    locked = {"app": "1.0.0", "util": "2.0.0", "old": "1.0.0", "forgotten": "1.0.0"}
    plan = upgrade_plan(current, target, available, locked)
    assert [(step.order, step.action, step.package) for step in plan.steps] == [
        (1, "remove", "forgotten"), (2, "remove", "old"),
        (3, "upgrade", "app"), (4, "add", "feature"), (5, "add", "new"),
        (6, "keep", "util")]
    by_pkg = {step.package: step for step in plan.steps}
    assert (by_pkg["app"].from_version, by_pkg["app"].to_version) == ("1.0.0", "3.0.0")
    assert by_pkg["old"].to_version is None and by_pkg["old"].target_range is None
    assert (by_pkg["feature"].from_version, by_pkg["feature"].to_version) == (None, "1.2.0")
    assert plan.target_lock == (("app", "3.0.0"), ("feature", "1.2.0"), ("new", "1.5.0"), ("util", "2.0.0"))
    assert (plan.adds, plan.removes, plan.upgrades, plan.downgrades, plan.keeps) == (2, 2, 1, 0, 1)
    assert plan.changed_requirements == ("app", "feature", "new", "old")
    downgrade = upgrade_plan({"app": "*"}, {"app": "==1.0.0"}, available, {"app": "2.0.0"})
    assert downgrade.steps[0].action == "downgrade" and downgrade.downgrades == 1
    fresh = upgrade_plan({}, {"app": ">=1.0.0"}, available)
    assert fresh.steps[0].action == "add" and fresh.adds == 1 and fresh.removes == 0
    failing = _expect_error(CompatibilityError,
                            lambda: upgrade_plan({"app": "*"}, {"app": ">=9.0.0", "ghost": "*"}, available))
    assert {d.subject for d in failing.diagnostics} == {"app", "ghost"}
    assert all(d.code == "no_satisfying_version" for d in failing.diagnostics)
    _expect_error(TypeError, lambda: upgrade_plan([], {}, available))
    _expect_error(CompatibilityError, lambda: upgrade_plan({}, {"app": "*"}, {"app": ["1.0.0", "1.0.0"]}))
    _expect_error(CompatibilityError, lambda: upgrade_plan({"app": "^bad"}, {}, available))


def _run_tests():
    tests = [
        test_evaluate_range_operators_shorthand_and_or,
        test_evaluate_range_rejects_malformed_inputs,
        test_check_environment_success_mismatches_and_purity,
        test_conflict_report_with_index_and_derived_probes,
        test_upgrade_plan_orders_actions_and_reports_counts,
    ]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} compatibility tests")


_run_tests()
```

## Examples

### Evaluate a range matrix

```python
checks = [
    ("1.4.2", ">=1.0.0 <2.0.0"),
    ("2.0.0", "^1.4.0"),
    ("2.0.0", "^1.4.0 || >=2.0.0 <3.0.0"),
    ("1.4.0", "~1.4.0"),
]
for version, spec in checks:
    result = evaluate_range(version, spec)
    print(version, spec, "->", result.satisfied, "clause", result.matched_clause)
```

### Check an environment and show diagnostics

```python
requirement = {
    "runtime": "python",
    "language": ">=3.12.0 <4.0.0",
    "capabilities": ["hashlib.sha256", "filesystem.read"],
    "packages": {"mam-runtime": ">=1.2.0 <2.0.0"},
}
environment = {
    "runtime": "python",
    "language_version": "3.12.4",
    "capabilities": ["hashlib.sha256"],
    "packages": {"mam-runtime": "1.5.0"},
}
report = check_environment(requirement, environment)
print("ok:", report.ok, "missing:", report.missing_capabilities)
print("packages:", report.satisfied_packages, report.unsatisfied_packages)
for diagnostic in report.diagnostics:
    print(" ", diagnostic.code, diagnostic.subject)
```

### Build a conflict matrix and an upgrade plan

```python
graph = {"app": {"lib": ">=1.0.0 <2.0.0"}, "plugin": {"lib": ">=1.5.0 <2.0.0"}}
matrix = conflict_report(graph, {"lib": ["1.0.0", "1.5.0", "2.0.0"]})
print("matrix ok:", matrix.ok, "conflicts:", matrix.conflicts)
for row in matrix.rows:
    print(" ", row.package, "satisfying:", row.satisfying)

plan = upgrade_plan(
    {"app": ">=1.0.0 <2.0.0", "lib": ">=1.0.0"},
    {"app": ">=2.0.0", "lib": ">=1.5.0 <2.0.0", "cli": ">=1.0.0"},
    {"app": ["1.0.0", "2.0.0"], "lib": ["1.0.0", "1.5.0"], "cli": ["1.2.0"]},
    {"app": "1.0.0", "lib": "1.0.0"},
)
for step in plan.steps:
    print(step.order, step.action, step.package, step.from_version, "->", step.to_version)
print("target lock:", plan.target_lock)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-package-compat`, version `2.0.0`, four capabilities |
| SemVer range evaluation | Conformant | Operators, caret, tilde, wildcards, OR, pre-release tests |
| Invalid input rejection | Conformant | Malformed versions, ranges, fields, and types tested |
| Environment compatibility | Conformant | Runtime, language, capabilities, packages success and mismatch tests |
| Dependency conflict matrix | Conformant | Indexed and derived-probe compatible, conflicting, missing tests |
| Deterministic upgrade plan | Conformant | Remove, upgrade, add, keep ordering, target lock, failure tests |
| Structured diagnostics | Conformant | Frozen `Diagnostic`, `CompatibilityError`, report records |
| Offline stdlib-only behavior | Conformant | No I/O, network, clock, locale, or global mutable state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Version not strict SemVer | `evaluate_range` raises `CompatibilityError` with `invalid_version` | Use `MAJOR.MINOR.PATCH` with valid pre-release identifiers |
| Range empty or token malformed | Raises `CompatibilityError` with `invalid_range` | Attach operator to a version or use caret, tilde, wildcard |
| Unknown requirement key | `check_environment` raises `CompatibilityError` with `unknown_field` | Use runtime, language, capabilities, or packages |
| Runtime, language, capability, or package mismatch | Report has `ok=False` with specific diagnostic codes | Adjust environment or requirement |
| Package required but missing in environment | Report lists `missing_package` and unsatisfied message | Install the package or relax requirement |
| Constraints admit no candidate version | `ConflictReport` row has `conflict=True` and diagnostic | Relax a range or add a compatible candidate |
| Candidate index lacks dependency | Row has zero candidates and `missing_package` diagnostic | Add versions for the dependency |
| Target range has no satisfying available version | `upgrade_plan` raises `CompatibilityError` naming every package | Publish a satisfying version or relax target range |
| Locked version older or newer than target resolution | Step action becomes `upgrade` or `downgrade` with both versions | Review ordering before applying migration |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `evaluate_range` | `evaluate_range(version, spec)` | `RangeEvaluation` |
| `check_environment` | `check_environment(requirement, environment)` | `EnvironmentReport` |
| `conflict_report` | `conflict_report(graph, available=None)` | `ConflictReport` |
| `upgrade_plan` | `upgrade_plan(current_requirements, target_requirements, available, locked=None)` | `UpgradePlan` |

## Related Modules

- [Summarizer Package Manifest](./package.mam) — dependency ranges and environment expectations
- [Dependency Lockfile Package](./lockfile.mam) — pinned versions resolved from requirement ranges
- [Package Publisher Manifest](./publisher.mam) — release channels and version tags
- [Package Installer Plan](./installer.mam) — install layout after compatibility checks
- [Package System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Package templates](../../../templates/package/)
- [Summarizer Package Manifest](./package.mam)
- [Dependency Lockfile Package](./lockfile.mam)
