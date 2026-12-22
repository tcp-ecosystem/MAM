---
# MAM Metadata
id: section-dependencies
name: Dependencies Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Dependencies section of the MAM source format. The section
  lists the modules and packages that the current module depends on together
  with their version constraints.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - dependencies

dependencies:
  - name: mam-spec
    version: "1.0.0"

capabilities:
  - validate
  - extract
  - document

permissions:
  filesystem:
    - read
---

# Dependencies Section

## Purpose

Defines the Dependencies section of the MAM specification. A module uses this
section to declare the packages, internal MAM modules, local paths, and git
sources that must be available before its code can execute. The runtime uses
the declaration to install packages, resolve compatible versions, detect
conflicts, and reproduce builds.

Dependencies are declared at the package level, while Imports describe the code
symbols pulled from those packages. An entry may carry a semver constraint, a
comma-separated range, a group marker such as `(optional)` or `(dev)`, a
platform marker such as `(platform=win32)`, a deprecation note, and an inline
comment. The section supports registry packages, scoped names, local paths, and
git URLs.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text or section body containing the Dependencies section |
| installed | list or mapping | No | Installed package names, optionally mapped to concrete versions |
| include_optional | bool | No | Include optional and non-runtime groups during resolution |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| dependencies | list | Parsed dependency records in declaration order |
| valid | bool | True when no error-severity diagnostics were emitted |
| errors | list | Error diagnostics with stable codes, line numbers, and messages |
| warnings | list | Non-fatal diagnostics for advisory conditions |
| missing | list | Required dependencies absent from or unsatisfied by the installed set |

## Capabilities

### extract

Extracts dependency entries from a MAM document while ignoring headings,
bullets, and comments inside fenced code blocks. Each entry becomes a normalized
record containing name, source kind, constraint clauses, group markers, platform
marker, deprecation note, inline comment, and line number.

### validate

Validates registry, scoped, local, and git names; semver operators, ranges,
prerelease versions, and leading zeros; duplicate packages; contradictory
ranges; unknown markers; malformed platform markers; and constraints attached
to git sources.

### resolve

Resolves required and optional dependencies against an installed name list or
name-to-version mapping. Constraints use deterministic semver comparison, and
optional, development, test, and docs groups are reported separately.

### document

Renders normalized records into deterministic markdown grouped as Core,
Optional, Development, Testing, and Docs, preserving declaration order and
including constraints, platform markers, deprecation notes, and comments.

## Rules

- Declare direct dependencies only; never list transitive packages.
- Registry names start with an alphanumeric character, end with an alphanumeric
  character, contain only letters, digits, dots, underscores, or hyphens in
  between, and are at most 214 characters long.
- Scoped names use `@scope/name`; local sources use `./` or `../`; git sources
  use `git+https://`, `git+http://`, or `git+ssh://`.
- Constraints use a documented operator (`>=`, `<=`, `==`, `!=`, `~=`, `>`,
  `<`) followed by a semver version without leading zeros.
- Ranges are comma-separated intersections such as `>= 1.0, < 2.0`; wildcard
  segments such as `1.*` are rejected.
- List each package once; duplicate names are errors even when constraints differ.
- Group related dependencies with `#` comments and mark optional entries with
  `(optional)`, development with `(dev)`, tests with `(test)`, and docs with `(docs)`.
- Use `(platform=win32)`, `(platform=darwin)`, or `(platform=linux)` for
  platform-specific packages and `(deprecated, use replacement)` for migrations.
- Pin security-critical dependencies with `==`; use `~=` or bounded ranges for
  libraries that should receive compatible updates.
- Never encode credentials, tokens, or private registry passwords in entries.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Dependencies Section]
    B --> C{Section Present?}
    C -->|No| D[Return Optional Section Result]
    C -->|Yes| E[Extract Bullet Entries]
    E --> F[Parse Markers Comments Constraints]
    F --> G[Validate Names Ranges Duplicates]
    G --> H{Installed Set Provided?}
    H -->|Yes| I[Resolve Required and Optional]
    H -->|No| J[Skip Resolution]
    I --> K[Render Documentation and Report]
    J --> K
```

## Python

```python
"""Dependencies section parser, validator, resolver, and documenter."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence
import re

VALID_GROUPS = frozenset({"optional", "dev", "test", "docs"})
PACKAGE_RE = re.compile(r"^[a-zA-Z]([a-zA-Z0-9._-]*[a-zA-Z0-9])?$")
SCOPED_RE = re.compile(
    r"^@[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/[A-Za-z0-9]([A-Za-z0-9._-]*[A-Za-z0-9])?$"
)
LOCAL_RE = re.compile(r"^(?:\./|\.\./)[A-Za-z0-9._/-]+$")
GIT_RE = re.compile(r"^git\+(?:https?|ssh)://[^\s#]+$")
VERSION_RE = re.compile(
    r"^(0|[1-9]\d*)(?:\.(0|[1-9]\d*)){0,2}"
    r"(?:[-.]?(?:a|b|rc|alpha|beta|dev|post)\d*)?"
    r"(?:-[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)?"
    r"(?:\+[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)?$"
)
CLAUSE_RE = re.compile(r"^(>=|<=|==|!=|~=|>|<)\s*(\S+)$")
MARKER_RE = re.compile(r"\s+\(([^()]*)\)\s*$")
LIST_RE = re.compile(r"^(?P<indent>[ \t]*)[-*+]\s+(?P<body>.+?)\s*$")
HEADING_RE = re.compile(r"^(#{1,2})\s+(?P<name>.+?)\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


@dataclass(frozen=True)
class Diagnostic:
    """A single structured parsing or validation diagnostic."""

    severity: str
    code: str
    message: str
    line: int = 0

    def format(self) -> str:
        location = f" line {self.line}" if self.line else ""
        return f"[{self.severity}] {self.code}{location}: {self.message}"


@dataclass(frozen=True)
class VersionClause:
    """One operator and version pair from a dependency constraint."""

    operator: str
    version: str


@dataclass(frozen=True)
class Dependency:
    """A parsed dependency declaration."""

    name: str
    constraint: str = ""
    clauses: tuple[VersionClause, ...] = ()
    groups: tuple[str, ...] = ()
    platform: str = ""
    deprecated_note: str = ""
    comment: str = ""
    kind: str = "registry"
    markers: tuple[str, ...] = ()
    line: int = 0

    @property
    def normalized_name(self) -> str:
        return self.name.lower()

    @property
    def runtime_required(self) -> bool:
        return not any(g in VALID_GROUPS for g in self.groups)


@dataclass(frozen=True)
class Resolution:
    """Result of resolving declared dependencies against installed packages."""

    satisfied: tuple[str, ...]
    missing: tuple[str, ...]
    unsatisfied: tuple[str, ...]
    optional_missing: tuple[str, ...]

    @property
    def complete(self) -> bool:
        return not self.missing and not self.unsatisfied


@dataclass(frozen=True)
class DependencyReport:
    """Aggregated extraction, validation, and section metadata."""

    dependencies: tuple[Dependency, ...]
    diagnostics: tuple[Diagnostic, ...]
    section_found: bool = True

    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "error")

    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "warning")

    @property
    def valid(self) -> bool:
        return not self.errors


def validate_package_name(name: str) -> bool:
    """Return True for a valid registry package name (max 214 chars)."""
    return bool(name) and len(name) <= 214 and bool(PACKAGE_RE.match(name))


def classify_source(name: str) -> str:
    """Classify a dependency name as registry, scoped, local, or git."""
    if name.startswith("git+"):
        return "git"
    if name.startswith("./") or name.startswith("../"):
        return "local"
    if name.startswith("@"):
        return "scoped"
    return "registry"


def validate_source_name(name: str, kind: str) -> bool:
    """Validate a package name according to its source kind."""
    patterns = {
        "registry": PACKAGE_RE,
        "scoped": SCOPED_RE,
        "local": LOCAL_RE,
        "git": GIT_RE,
    }
    pattern = patterns.get(kind)
    if pattern is None or not pattern.match(name):
        return False
    return kind != "registry" or len(name) <= 214


def parse_constraint(text: str) -> tuple[tuple[VersionClause, ...], list[str]]:
    """Parse a comma-separated semver constraint into clauses and errors."""
    raw = text.strip()
    if not raw or raw == "*":
        return (), []
    clauses: list[VersionClause] = []
    errors: list[str] = []
    for piece in raw.split(","):
        candidate = piece.strip()
        match = CLAUSE_RE.match(candidate)
        if not match:
            errors.append(f"invalid constraint clause {candidate!r}")
            continue
        operator, version = match.group(1), match.group(2)
        if not VERSION_RE.match(version):
            errors.append(f"invalid version {version!r} in clause {candidate!r}")
            continue
        clauses.append(VersionClause(operator, version))
    return tuple(clauses), errors


def validate_version_constraint(constraint: str) -> bool:
    """Return True when a version constraint uses valid semver syntax."""
    return not parse_constraint(constraint)[1]


def _version_key(version: str) -> tuple[int, int, int, tuple[tuple[int, str], ...]]:
    """Build a deterministic comparison key for a semver version string."""
    match = re.match(
        r"^(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?(?:\.(0|[1-9]\d*))?"
        r"(?:[-.]?(a|b|rc|alpha|beta|dev|post)(\d*))?"
        r"(?:-([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*))?",
        version,
    )
    if not match:
        return (0, 0, 0, ())
    pre: list[tuple[int, str]] = []
    if match.group(4):
        pre.append((0, f"{match.group(4)}{match.group(5) or ''}"))
    if match.group(6):
        pre.extend((1, part) for part in match.group(6).split("."))
    return (int(match.group(1)), int(match.group(2) or 0), int(match.group(3) or 0), tuple(pre))


def _numbers(version: str) -> tuple[int, int, int]:
    """Return only the numeric release components of a version."""
    match = re.match(r"^(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?(?:\.(0|[1-9]\d*))?", version)
    if not match:
        return (0, 0, 0)
    return (int(match.group(1)), int(match.group(2) or 0), int(match.group(3) or 0))


def version_satisfies(version: str, constraint: str) -> bool:
    """Return True when a concrete version satisfies a constraint string."""
    clauses, errors = parse_constraint(constraint)
    if errors:
        return False
    available = _version_key(version)
    release = _numbers(version)
    for clause in clauses:
        required = _version_key(clause.version)
        needed = _numbers(clause.version)
        op = clause.operator
        if op == "==" and available != required:
            return False
        if op == "!=" and available == required:
            return False
        if op == ">=" and available < required:
            return False
        if op == ">" and available <= required:
            return False
        if op == "<=" and available > required:
            return False
        if op == "<" and available >= required:
            return False
        if op == "~=":
            parts = clause.version.split(".")
            upper = (needed[0] + 1, 0, 0) if len(parts) <= 2 else (needed[0], needed[1] + 1, 0)
            if release < needed or release >= upper:
                return False
    return True


def check_version_consistency(clauses: Sequence[VersionClause]) -> bool:
    """Return True when a clause list defines a non-empty version intersection."""
    lower: tuple[int, int, int] | None = None
    upper: tuple[int, int, int] | None = None
    lower_inc = upper_inc = True
    excluded: list[tuple[int, int, int]] = []
    exact: tuple[int, int, int] | None = None
    for clause in clauses:
        value = _numbers(clause.version)
        op = clause.operator
        if op == "==":
            exact = value
        elif op == "!=":
            excluded.append(value)
        elif op in (">=", ">"):
            inclusive = op == ">="
            if lower is None or value > lower or (value == lower and not inclusive):
                lower, lower_inc = value, inclusive
        elif op in ("<=", "<"):
            inclusive = op == "<="
            if upper is None or value < upper or (value == upper and not inclusive):
                upper, upper_inc = value, inclusive
        elif op == "~=":
            parts = clause.version.split(".")
            compatible = (value[0] + 1, 0, 0) if len(parts) <= 2 else (value[0], value[1] + 1, 0)
            if lower is None or value > lower:
                lower, lower_inc = value, True
            if upper is None or compatible < upper:
                upper, upper_inc = compatible, False
    if exact is not None:
        if exact in excluded:
            return False
        if lower is not None and (exact < lower or (exact == lower and not lower_inc)):
            return False
        if upper is not None and (exact > upper or (exact == upper and not upper_inc)):
            return False
        return True
    if lower is not None and upper is not None:
        if lower > upper or (lower == upper and not (lower_inc and upper_inc)):
            return False
    return True


def _split_comment(body: str) -> tuple[str, str]:
    """Split a trailing inline comment from a dependency body."""
    match = re.search(r"\s+#\s?(.*)$", body)
    if not match:
        return body.strip(), ""
    return body[: match.start()].strip(), match.group(1).strip()


def _parse_markers(spec: str) -> tuple[str, tuple[str, ...], tuple[str, ...], str, str]:
    """Strip trailing parenthesized markers and classify them."""
    markers: list[str] = []
    groups: list[str] = []
    platform = ""
    deprecated_note = ""
    remaining = spec.strip()
    while True:
        match = MARKER_RE.search(remaining)
        if not match:
            break
        marker = match.group(1).strip()
        remaining = remaining[: match.start()].rstrip()
        markers.append(marker)
        lowered = marker.lower()
        if lowered in VALID_GROUPS:
            groups.append(lowered)
        elif lowered.startswith("platform="):
            platform = marker.split("=", 1)[1].strip().lower()
        elif lowered == "deprecated" or lowered.startswith("deprecated,"):
            deprecated_note = marker.split(",", 1)[1].strip() if "," in marker else "deprecated"
        else:
            groups.append(f"unknown:{marker}")
    return remaining, tuple(markers), tuple(dict.fromkeys(groups)), platform, deprecated_note


def parse_dependency(body: str, line: int = 0) -> Dependency:
    """Parse one dependency bullet body into a Dependency record."""
    spec, comment = _split_comment(body)
    spec, markers, groups, platform, deprecated_note = _parse_markers(spec)
    spec = spec.strip()
    split = re.search(r"\s+((?:>=|<=|==|!=|~=|>|<|\*).*)$", spec)
    if split:
        name = spec[: split.start()].strip()
        constraint = split.group(1).strip()
    else:
        name = spec
        constraint = ""
    clauses, _ = parse_constraint(constraint)
    return Dependency(
        name=name,
        constraint=constraint,
        clauses=clauses,
        groups=groups,
        platform=platform,
        deprecated_note=deprecated_note,
        comment=comment,
        kind=classify_source(name),
        markers=markers,
        line=line,
    )


def _locate_section(content: str) -> tuple[list[tuple[int, str]], bool]:
    """Return (line_number, raw) pairs for the Dependencies section body."""
    lines = content.splitlines()
    collected: list[tuple[int, str]] = []
    in_section = False
    in_fence = False
    for number, raw in enumerate(lines, start=1):
        if FENCE_RE.match(raw):
            if in_section:
                collected.append((number, raw))
            in_fence = not in_fence
            continue
        if not in_fence:
            heading = HEADING_RE.match(raw)
            if heading:
                level = len(heading.group(1))
                name = heading.group("name").strip().lower()
                if level == 2 and name == "dependencies":
                    in_section = True
                    continue
                if in_section and level == 2:
                    break
        if in_section:
            collected.append((number, raw))
    return collected, in_section


def extract_dependencies(content: str) -> tuple[Dependency, ...]:
    """Extract dependency records from the Dependencies section of content."""
    section_lines, found = _locate_section(content)
    if not found:
        return ()
    entries: list[Dependency] = []
    in_fence = False
    for number, raw in section_lines:
        if FENCE_RE.match(raw):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        match = LIST_RE.match(raw)
        if not match or match.group("indent"):
            continue
        entries.append(parse_dependency(match.group("body"), number))
    return tuple(entries)


def check_duplicates(dependencies: Iterable[Dependency]) -> list[str]:
    """Return normalized package names declared more than once."""
    seen: set[str] = set()
    duplicates: list[str] = []
    for dependency in dependencies:
        key = dependency.normalized_name
        if key in seen and dependency.name not in duplicates:
            duplicates.append(dependency.name)
        seen.add(key)
    return duplicates


def validate_dependencies(dependencies: Iterable[Dependency]) -> list[Diagnostic]:
    """Validate parsed dependencies and return structured diagnostics."""
    diagnostics: list[Diagnostic] = []
    seen: dict[str, Dependency] = {}
    for dependency in dependencies:
        name = dependency.name
        if not name:
            diagnostics.append(Diagnostic("error", "EMPTY_DEPENDENCY", "Entry has no package name", dependency.line))
            continue
        if not validate_source_name(name, dependency.kind):
            diagnostics.append(Diagnostic(
                "error", "INVALID_PACKAGE_NAME",
                f"Dependency name {name!r} is not a valid {dependency.kind} name", dependency.line,
            ))
        if dependency.kind == "git" and dependency.constraint:
            diagnostics.append(Diagnostic(
                "error", "GIT_CONSTRAINT_UNSUPPORTED",
                f"Git dependency {name!r} must not carry a version constraint", dependency.line,
            ))
        if dependency.kind != "git":
            _, constraint_errors = parse_constraint(dependency.constraint)
            for message in constraint_errors:
                diagnostics.append(Diagnostic(
                    "error", "INVALID_VERSION_CONSTRAINT",
                    f"Dependency {name!r}: {message}", dependency.line,
                ))
            if not constraint_errors and not check_version_consistency(dependency.clauses):
                diagnostics.append(Diagnostic(
                    "error", "CONTRADICTORY_RANGE",
                    f"Dependency {name!r} has contradictory constraint {dependency.constraint!r}",
                    dependency.line,
                ))
        for marker in dependency.markers:
            lowered = marker.lower()
            if (lowered not in VALID_GROUPS and not lowered.startswith("platform=")
                    and not (lowered == "deprecated" or lowered.startswith("deprecated,"))):
                diagnostics.append(Diagnostic(
                    "error", "INVALID_MARKER", f"Unknown dependency marker ({marker})", dependency.line,
                ))
        if "platform=" in dependency.markers and not dependency.platform:
            diagnostics.append(Diagnostic(
                "error", "INVALID_PLATFORM", "Platform marker requires a value", dependency.line,
            ))
        key = dependency.normalized_name
        if key in seen:
            diagnostics.append(Diagnostic(
                "error", "DUPLICATE_DEPENDENCY",
                f"Duplicate dependency {name!r} (first declared at line {seen[key].line})", dependency.line,
            ))
        else:
            seen[key] = dependency
    return diagnostics


def parse_dependencies(content: str) -> DependencyReport:
    """Parse and validate the Dependencies section of a MAM document."""
    section_lines, found = _locate_section(content)
    if not found:
        return DependencyReport(
            dependencies=(),
            diagnostics=(Diagnostic("warning", "MISSING_SECTION",
                                    "No ## Dependencies section found; the section is optional"),),
            section_found=False,
        )
    entries = extract_dependencies(content)
    diagnostics = list(validate_dependencies(entries))
    if not entries and not any(raw.strip() for _, raw in section_lines):
        diagnostics.append(Diagnostic(
            "error", "EMPTY_DEPENDENCIES", "Dependencies section contains no dependency entries",
            section_lines[0][0] if section_lines else 0,
        ))
    return DependencyReport(dependencies=entries, diagnostics=tuple(diagnostics))


def resolve_detailed(
    dependencies: Iterable[Dependency],
    installed: Iterable[str] | Mapping[str, str],
    include_optional: bool = False,
) -> Resolution:
    """Resolve dependencies against installed names or name-to-version mapping."""
    entries = list(dependencies)
    if isinstance(installed, Mapping):
        versions = {str(k).lower(): str(v) for k, v in installed.items()}
    else:
        versions = {str(item).lower(): "" for item in installed}
    satisfied: list[str] = []
    missing: list[str] = []
    unsatisfied: list[str] = []
    optional_missing: list[str] = []
    for dependency in entries:
        key = dependency.normalized_name
        required = dependency.runtime_required or include_optional
        if key not in versions:
            (missing if required else optional_missing).append(dependency.name)
            continue
        version = versions[key]
        if version and dependency.constraint and dependency.kind != "git":
            if not version_satisfies(version, dependency.constraint):
                unsatisfied.append(dependency.name)
                continue
        satisfied.append(dependency.name)
    return Resolution(tuple(satisfied), tuple(missing), tuple(unsatisfied), tuple(optional_missing))


def resolve(
    dependencies: Iterable[Dependency],
    installed: Iterable[str] | Mapping[str, str],
    include_optional: bool = False,
) -> list[str]:
    """Return missing or unsatisfied dependency names for the installed set."""
    result = resolve_detailed(dependencies, installed, include_optional=include_optional)
    return list(result.missing) + list(result.unsatisfied)


def document_dependencies(dependencies: Iterable[Dependency]) -> str:
    """Render dependencies into deterministic grouped markdown documentation."""
    buckets: dict[str, list[Dependency]] = {
        "Core": [], "Optional": [], "Development": [], "Testing": [], "Docs": [],
    }
    order = {"optional": "Optional", "dev": "Development", "test": "Testing", "docs": "Docs"}
    for dependency in dependencies:
        bucket = "Core"
        for group in dependency.groups:
            if group in order:
                bucket = order[group]
                break
        buckets[bucket].append(dependency)
    lines = ["# Dependency Documentation", ""]
    for title, items in buckets.items():
        if not items:
            continue
        lines.extend([f"## {title}", ""])
        for dependency in items:
            suffix = f" {dependency.constraint}" if dependency.constraint else ""
            markers: list[str] = []
            if dependency.platform:
                markers.append(f"platform={dependency.platform}")
            if dependency.deprecated_note:
                markers.append(f"deprecated: {dependency.deprecated_note}")
            marker_text = f" ({', '.join(markers)})" if markers else ""
            comment = f" - {dependency.comment}" if dependency.comment else ""
            lines.append(f"- `{dependency.name}`{suffix}{marker_text}{comment}")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"
```

## Tests

### Input

```yaml
content: |
  ## Dependencies

  - requests >= 2.28.0
  - pydantic ~= 2.0
  - redis >= 4.0 (optional)
installed:
  requests: "2.31.0"
  pydantic: "2.5.0"
```

### Expected

```yaml
valid: true
missing: []
optional_missing: [redis]
```

```python
def test_dependencies_parsing_and_validation():
    sample = """## Dependencies

# Core
- requests >= 2.28.0, < 3.0.0  # HTTP client
- @myorg/auth-module >= 1.0.0
- ./local-package >= 1.0.0
- git+https://example.invalid/repo.git@main

# Optional
- redis >= 4.0 (optional)
- pywin32 >= 306 (platform=win32)
- old-package >= 1.0.0 (deprecated, use new-package)
"""
    report = parse_dependencies(sample)
    assert report.valid, [d.format() for d in report.errors]
    assert [entry.name for entry in report.dependencies] == [
        "requests", "@myorg/auth-module", "./local-package",
        "git+https://example.invalid/repo.git@main", "redis", "pywin32", "old-package",
    ]
    assert report.dependencies[0].comment == "HTTP client"
    assert report.dependencies[4].groups == ("optional",)
    assert report.dependencies[5].platform == "win32"
    assert report.dependencies[6].deprecated_note == "use new-package"
    assert report.dependencies[3].kind == "git"


def test_dependency_constraints_and_names():
    assert validate_package_name("requests")
    assert validate_package_name("Pillow")
    assert validate_package_name("my_package-2")
    assert not validate_package_name("1package")
    assert not validate_package_name("my package")
    assert not validate_package_name("a" * 215)
    for constraint in (">= 2.28.0", "<= 2.3.0", "== 1.24.0", "!= 1.5.0", "~= 2.0", "> 3.9", "< 2.0"):
        assert validate_version_constraint(constraint)
    assert validate_version_constraint(">= 1.0, < 2.0")
    assert validate_version_constraint(">= 2.0.0rc1")
    assert validate_version_constraint("")
    assert validate_version_constraint("*")
    assert not validate_version_constraint(">= 1.*")
    assert not validate_version_constraint(">= 01.2.0")
    assert not validate_version_constraint("1.2.3")
    parsed = parse_dependency("requests >= 2.28.0")
    assert (parsed.name, parsed.constraint) == ("requests", ">= 2.28.0")


def test_dependency_errors_and_edge_cases():
    sample = """## Dependencies

- requests >= 2.0
- requests < 3.0
- Bad Name >= 1.0
- package >= 2.0, < 1.0
- other >= 1.*
- weird >= 1.0 (bogus)
- git+https://example.invalid/repo.git >= 1.0
"""
    report = parse_dependencies(sample)
    codes = {d.code for d in report.errors}
    assert not report.valid
    assert {"DUPLICATE_DEPENDENCY", "INVALID_PACKAGE_NAME", "CONTRADICTORY_RANGE",
            "INVALID_VERSION_CONSTRAINT", "INVALID_MARKER", "GIT_CONSTRAINT_UNSUPPORTED"} <= codes
    empty = parse_dependencies("## Dependencies\n\n")
    assert not empty.valid and empty.errors[0].code == "EMPTY_DEPENDENCIES"
    missing = parse_dependencies("## Purpose\n\nNo dependencies here.\n")
    assert missing.valid and not missing.section_found
    assert missing.warnings[0].code == "MISSING_SECTION"
    fenced = parse_dependencies("## Dependencies\n\n```markdown\n- not-a-dep >= 1.0\n```\n")
    assert fenced.valid and not fenced.dependencies


def test_dependency_resolution_and_documentation():
    sample = """## Dependencies

- requests >= 2.28.0
- pydantic ~= 2.0
- redis >= 4.0 (optional)
- pytest >= 7.0 (dev)
"""
    entries = extract_dependencies(sample)
    result = resolve_detailed(entries, {"requests": "2.31.0", "pydantic": "2.5.0"})
    assert result.satisfied == ("requests", "pydantic")
    assert result.missing == () and result.complete
    assert result.optional_missing == ("redis", "pytest")
    bad = resolve_detailed(entries, {"requests": "1.0.0", "pydantic": "1.0.0"})
    assert bad.unsatisfied == ("requests", "pydantic")
    assert resolve(entries, ["requests", "pydantic"]) == []
    docs = document_dependencies(entries)
    assert "# Dependency Documentation" in docs and "## Core" in docs
    assert "## Optional" in docs and "## Development" in docs
    assert "- `requests` >= 2.28.0" in docs
    assert version_satisfies("2.5.0", "~= 2.0")
    assert not version_satisfies("3.0.0", "~= 2.0")
    assert check_duplicates(entries) == []
```

## Examples

### Core, Optional, and Development Groups

```markdown
## Dependencies

# Core
- fastapi >= 0.100.0
- uvicorn >= 0.23.0
- pydantic >= 2.0

# Optional
- redis >= 4.0 (optional)
- celery >= 5.0 (optional)

# Development
- pytest >= 7.4.0 (dev)
- ruff >= 0.0.280 (dev)
```

### Bounded Ranges and Exact Pins

```markdown
## Dependencies

- requests >= 2.28.0, < 3.0.0
- cryptography == 41.0.0  # Security-critical, pinned exactly
- pydantic ~= 2.0
- sqlalchemy >= 1.4.0, != 1.4.5
```

### Platform-Specific Dependencies

```markdown
## Dependencies

# All platforms
- requests >= 2.28.0

# Windows only
- pywin32 >= 306 (platform=win32)

# macOS only
- pyobjc >= 10.0 (platform=darwin)
```

### Internal, Local, and Git Sources

```markdown
## Dependencies

# Internal MAM modules
- @myorg/auth-module >= 1.0.0
- @myorg/utils >= 2.0.0

# Local and git sources
- ./local-package >= 1.0.0
- git+https://example.invalid/team/repo.git@main
```

### Prerelease and Deprecated Entries

```markdown
## Dependencies

- package >= 2.0.0rc1
- old-package >= 1.0.0 (deprecated, use new-package)
- new-package >= 2.0.0
```

### Live check

```python
sample = "## Dependencies\n\n- requests >= 2.28.0\n- redis >= 4.0 (optional)\n"
report = parse_dependencies(sample)
print([(d.name, d.constraint, d.groups) for d in report.dependencies])
print(report.valid)
```

## Conformance

A conforming implementation of the Dependencies section MUST satisfy the
following requirements:

- [ ] Recognizes `## Dependencies` at heading level 2 and ignores lookalike
      headings, bullets, and comments inside fenced code blocks.
- [ ] Parses registry names, `@scope/name` names, `./` and `../` local paths,
      and `git+https://`, `git+http://`, `git+ssh://` sources.
- [ ] Supports `>=`, `<=`, `==`, `!=`, `~=`, `>`, `<`, comma-separated ranges,
      and prerelease suffixes such as `rc1` and `-alpha.1`.
- [ ] Rejects leading zeros, wildcard version segments, missing operators,
      malformed markers, duplicates, and contradictory ranges.
- [ ] Parses `(optional)`, `(dev)`, `(test)`, `(docs)`, `(platform=<name>)`,
      and `(deprecated, <reason>)` markers together with trailing comments.
- [ ] Resolves required dependencies separately from optional and non-runtime
      groups using deterministic semver comparison.
- [ ] Renders deterministic grouped documentation and emits structured
      diagnostics with stable codes and 1-based line numbers.
- [ ] Performs no network or filesystem side effects.

## Failure Modes

| Symptom | Diagnostic Code | Cause | Remedy |
|---------|-----------------|-------|--------|
| Invalid package name | `INVALID_PACKAGE_NAME` | Bad symbol, space, leading digit, or malformed scope/local/git form | Use a registry name, `@scope/name`, `./path`, or `git+https://...` |
| Invalid constraint | `INVALID_VERSION_CONSTRAINT` | Missing operator, wildcard `1.*`, or leading zero `01.2` | Use `>= 1.0, < 2.0` or `== 1.2.3` |
| Duplicate entry | `DUPLICATE_DEPENDENCY` | Same package declared twice with differing constraints | Merge into one entry with a combined range |
| Contradictory range | `CONTRADICTORY_RANGE` | Lower bound exceeds upper bound, e.g. `>= 2.0, < 1.0` | Correct bounds so the intersection is non-empty |
| Git constraint rejected | `GIT_CONSTRAINT_UNSUPPORTED` | Version constraint attached to a git URL | Pin the ref with `@tag` or `@commit` instead |
| Unknown marker | `INVALID_MARKER` | Marker is not a group, platform, or deprecation note | Use a documented marker form |
| Empty section | `EMPTY_DEPENDENCIES` | `## Dependencies` heading with no entries | Add entries or remove the empty section |
| Missing required package | `resolve` missing list | Installed set omits a runtime dependency | Install it or mark it `(optional)` |
| Unsatisfied version | `resolve` unsatisfied list | Installed version violates the constraint | Upgrade, downgrade, or widen the constraint |
| Section not found | `MISSING_SECTION` (warning) | Document omits the optional section | Add the section only when dependencies exist |

## Quick Reference

| Syntax | Meaning | Example |
|--------|---------|---------|
| `name >= version` | Minimum version | `requests >= 2.28.0` |
| `name ~= version` | Compatible release | `pydantic ~= 2.0` |
| `name == version` | Exact pin | `cryptography == 41.0.0` |
| `name >= a, < b` | Bounded range | `sqlalchemy >= 1.4.0, < 2.0` |
| `name != version` | Exclude a release | `pandas != 1.5.0` |
| `@scope/name` | Scoped or internal package | `@myorg/auth-module >= 1.0.0` |
| `./path` | Local package | `./local-package >= 1.0.0` |
| `git+https://...` | Git source | `git+https://example.invalid/repo.git@main` |
| `(optional)` | Non-critical dependency | `redis >= 4.0 (optional)` |
| `(dev)` | Development-only tool | `pytest >= 7.4.0 (dev)` |
| `(platform=win32)` | Platform-specific dependency | `pywin32 >= 306 (platform=win32)` |
| `# comment` | Group header or inline purpose | `requests >= 2.28.0  # HTTP client` |

## Related Modules

- [Imports Section](imports.mam): code-level imports resolved from declared packages
- [Permissions Section](permissions.mam): security grants required at runtime
- [Capabilities Section](capabilities.mam): runtime prerequisites distinct from packages
- [Python Section](python.mam): Python implementation blocks that consume dependencies
- [Metadata Section](metadata.mam): front matter dependency declarations
- [Tests Section](tests.mam): validation test patterns for dependency resolution
- [Workflow Section](workflow.mam): execution flow that depends on installed packages

## References

- MAM Specification, Dependencies section of the canonical source format
- Dependencies section reference documentation in `spec/sections/dependencies.md`
- Dependencies section schema in `spec/schema/sections/dependencies.schema.json`
- Dependencies grammar in `spec/grammar/dependencies-grammar.bnf`
- Semantic Versioning 2.0.0 specification
- Python packaging version specifier conventions
