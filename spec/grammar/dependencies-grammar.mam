---
# MAM Metadata
id: grammar-dependencies
name: Dependencies Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Describes the grammar of the MAM dependencies section: the packages and
  modules a module needs to function. Parses scoped, local, constrained,
  marked, and commented entries, validates names, constraints, and cycles,
  and resolves declarations into a package-to-constraint map.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - dependencies

capabilities:
  - parse
  - validate
  - resolve

permissions:
  filesystem:
    - read
---

# Dependencies Grammar

## Purpose

Describes the grammar of the MAM dependencies section, a markdown bullet list
that declares external packages, MAM modules, and local module paths with
optional version constraints, group markers, platform markers, and comments.
The section drives package management, version resolution, and deployment
automation.

This module implements a deterministic parser for dependency entries, a
validator for package names, constraints, markers, duplicates, self-dependency,
and graph cycles, and a resolver that produces a compact package-to-constraint
map. The graph helpers detect circular module dependencies without performing
network or filesystem access.

## Inputs

| Name | Type | Required | Description |
|------|------|--------|-------------|
| document | string | Yes | Dependencies section text to parse or validate |
| strict | bool | No | Reject duplicate package entries (default: true) |
| module_id | string | No | Module identifier used to reject self-dependencies |
| graph | object | No | Module dependency graph for cycle validation |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| dependencies | list | Parsed dependency package tokens in declaration order |
| entries | list | Structured dependency records with constraints and markers |
| valid | bool | Whether all dependencies are well formed |
| errors | list | Rendered validation diagnostic messages |
| resolved | object | Map of package token to normalized version constraint |

## Capabilities

### parse

Parse a dependencies bullet list into `Dependency` records. Each record keeps
the raw source text, package token, optional scope, unscoped name, local flag,
constraint clauses, group marker, platform marker, trailing comment, source
line, and validity flag. Comment lines such as group headers are skipped.

### validate

Check package name syntax, scope and local path rules, version constraint
operators and version shapes, markers, duplicates, and optional self-reference
against a module identifier. Validation never raises; it returns a
`ValidationResult` with structured diagnostics, rendered errors, and resolved
constraints. Graph validation helpers report cycles and missing targets.

### resolve

Produce an insertion-ordered map of package token to normalized constraint
string. Unconstrained entries map to `*`; ranges normalize to comma-separated
`operator version` clauses. The first well-formed declaration of a package
wins so resolution is deterministic.

## Rules

- Dependency entries are markdown bullets beginning with `- `.
- Package names start and end with alphanumeric characters and may contain dots, underscores, and hyphens.
- Scoped packages use `@scope/name` with scope segments separated by hyphens.
- Local dependencies use `./path` without empty, dot, or parent traversal segments.
- Package tokens must not exceed 214 characters.
- Constraints use operators `>=`, `<=`, `==`, `!=`, `~=`, `>`, or `<`.
- Versions follow `MAJOR[.MINOR[.PATCH]]` with optional pre-release identifier.
- Range constraints combine comma-separated clauses such as `>= 1.0, < 2.0`.
- Group markers are `(optional)`, `(dev)`, `(test)`, and `(docs)`.
- Platform markers use `(platform=win32)`, `(platform=darwin)`, or another platform name.
- At most one marker is allowed per entry.
- Trailing `# comments` are preserved outside the dependency specification.
- Local dependencies cannot carry version constraints.
- Duplicate package tokens are rejected in strict mode.
- A module cannot depend on itself when checked against a module identifier.
- Circular dependencies between modules are rejected by graph validation.
- Validation never raises and parsing has no external side effects.

## Workflow

```mermaid
flowchart TD
    A[Dependencies Section] --> B[Scan Bullet Lines]
    B --> C[Parse Package and Constraint]
    C --> D[Parse Markers and Comments]
    D --> E[Validate Names and Constraints]
    E --> F[Detect Duplicates and Self Refs]
    F --> G{Errors?}
    G -->|Yes| H[Return Invalid Report]
    G -->|No| I[Return Valid Report]
    H --> J[Resolve Map]
    I --> J
    J --> K[Output]
```

## Python

```python
"""Reference implementation of the MAM dependencies grammar."""

import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping, Sequence

OPERATORS = (">=", "<=", "==", "!=", "~=", ">", "<")
OPERATOR_PATTERN = "|".join(re.escape(operator) for operator in OPERATORS)
NAME_BODY = re.compile(r"^[a-zA-Z0-9](?:[a-zA-Z0-9._-]*[a-zA-Z0-9])?$")
SCOPE_PATTERN = re.compile(r"^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$")
LOCAL_PATH_PATTERN = re.compile(r"^\./[A-Za-z0-9._/-]+$")
VERSION_PATTERN = re.compile(r"^\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?$")
CLAUSE_PATTERN = re.compile(rf"^({OPERATOR_PATTERN})\s*(\S+)$")
TRAILING_MARKER_PATTERN = re.compile(r"\s+(\([^)]*\))\s*$")
MARKER_PATTERN = re.compile(r"^\((optional|dev|test|docs|platform=(.+))\)$")
MAX_PACKAGE_LENGTH = 214


@dataclass(frozen=True)
class Diagnostic:
    """Single validation finding with a stable code and optional line."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class ConstraintClause:
    """Single operator and version pair in a dependency constraint."""

    operator: str
    version: str

    def render(self) -> str:
        return f"{self.operator} {self.version}"


@dataclass(frozen=True)
class Dependency:
    """Parsed dependency declaration."""

    raw: str
    package: str
    scope: str
    name: str
    local: bool
    clauses: tuple[ConstraintClause, ...]
    marker: str
    platform: str
    comment: str
    line: int
    well_formed: bool

    @property
    def constraint(self) -> str:
        if not self.clauses:
            return "*"
        return ", ".join(clause.render() for clause in self.clauses)

    @property
    def kind(self) -> str:
        if self.local:
            return "local"
        return "scoped" if self.scope else "package"


@dataclass(frozen=True)
class ParsedSection:
    """Parse result including malformed-line diagnostics."""

    dependencies: tuple[Dependency, ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass
class ValidationResult:
    """Validation outcome for a dependencies section."""

    dependencies: list[str]
    entries: list[Dependency]
    valid: bool
    errors: list[str]
    resolved: dict[str, str]
    diagnostics: list[Diagnostic] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "dependencies": list(self.dependencies),
            "valid": self.valid,
            "errors": list(self.errors),
            "resolved": dict(self.resolved),
        }


def _parse_package(token: str, line_no: int) -> tuple[str, str, bool, list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    if len(token) > MAX_PACKAGE_LENGTH:
        diagnostics.append(Diagnostic(
            "DEP_NAME",
            f"Invalid package name: exceeds {MAX_PACKAGE_LENGTH} characters",
            line_no,
        ))
    if token.startswith("./"):
        segments = token[2:].split("/")
        valid_local = (
            LOCAL_PATH_PATTERN.match(token) is not None
            and all(segment not in ("", ".", "..") for segment in segments)
        )
        if not valid_local:
            diagnostics.append(Diagnostic(
                "DEP_NAME", f"Invalid package name: {token}", line_no))
        return "", token, True, diagnostics
    if token.startswith("@"):
        body = token[1:]
        scope_part, separator, name_part = body.partition("/")
        valid_scoped = (
            separator == "/"
            and bool(scope_part)
            and "/" not in name_part
            and SCOPE_PATTERN.match(scope_part) is not None
            and NAME_BODY.match(name_part) is not None
        )
        if not valid_scoped:
            diagnostics.append(Diagnostic(
                "DEP_NAME", f"Invalid package name: {token}", line_no))
        return scope_part, name_part, False, diagnostics
    if not NAME_BODY.match(token):
        diagnostics.append(Diagnostic(
            "DEP_NAME", f"Invalid package name: {token}", line_no))
    return "", token, False, diagnostics


def _parse_constraint(
    text: str, line_no: int
) -> tuple[list[ConstraintClause], list[Diagnostic]]:
    clauses: list[ConstraintClause] = []
    diagnostics: list[Diagnostic] = []
    if not text:
        return clauses, diagnostics
    for raw_part in text.split(","):
        part = raw_part.strip()
        if not part:
            diagnostics.append(Diagnostic(
                "DEP_CONSTRAINT", f"Invalid version constraint: {text}", line_no))
            continue
        match = CLAUSE_PATTERN.match(part)
        if (not match or match.group(1) not in OPERATORS
                or not VERSION_PATTERN.match(match.group(2))):
            diagnostics.append(Diagnostic(
                "DEP_CONSTRAINT", f"Invalid version constraint: {part}", line_no))
            continue
        clauses.append(ConstraintClause(match.group(1), match.group(2)))
    return clauses, diagnostics


def _parse_entry(payload: str, line_no: int) -> tuple[Dependency | None, list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    rest = payload.strip()
    if not rest:
        diagnostics.append(Diagnostic("DEP_PACKAGE", "Missing package name", line_no))
        return None, diagnostics
    comment = ""
    hash_index = rest.find("#")
    if hash_index != -1:
        comment = rest[hash_index + 1:].strip()
        rest = rest[:hash_index].rstrip()
    markers: list[str] = []
    while True:
        match = TRAILING_MARKER_PATTERN.search(rest)
        if not match:
            break
        markers.append(match.group(1))
        rest = rest[:match.start()].rstrip()
    marker = ""
    platform = ""
    if len(markers) > 1:
        diagnostics.append(Diagnostic(
            "DEP_MARKER", "Multiple dependency markers are not allowed", line_no))
    if markers:
        marker_text = markers[0]
        marker_match = MARKER_PATTERN.match(marker_text)
        if not marker_match:
            diagnostics.append(Diagnostic(
                "DEP_MARKER", f"Unknown dependency marker: {marker_text}", line_no))
        elif marker_match.group(1).startswith("platform="):
            marker = "platform"
            platform = (marker_match.group(2) or "").strip()
            if not platform:
                diagnostics.append(Diagnostic(
                    "DEP_MARKER", "Platform marker requires a platform name", line_no))
        else:
            marker = marker_match.group(1)
    if not rest:
        diagnostics.append(Diagnostic("DEP_PACKAGE", "Missing package name", line_no))
        return None, diagnostics
    parts = rest.split(None, 1)
    package_token = parts[0]
    constraint_text = parts[1].strip() if len(parts) > 1 else ""
    scope, name, local, package_diags = _parse_package(package_token, line_no)
    diagnostics.extend(package_diags)
    clauses: list[ConstraintClause] = []
    if local and constraint_text:
        diagnostics.append(Diagnostic(
            "DEP_CONSTRAINT",
            f"Local dependency cannot have a version constraint: {package_token}",
            line_no,
        ))
    elif constraint_text:
        clauses, constraint_diags = _parse_constraint(constraint_text, line_no)
        diagnostics.extend(constraint_diags)
    unique: list[Diagnostic] = []
    seen: set[tuple[str, str]] = set()
    for item in diagnostics:
        key = (item.code, item.message)
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return Dependency(
        raw=payload.strip(),
        package=package_token,
        scope=scope,
        name=name,
        local=local,
        clauses=tuple(clauses),
        marker=marker,
        platform=platform,
        comment=comment,
        line=line_no,
        well_formed=not unique,
    ), unique


def parse_section(document: str) -> ParsedSection:
    """Parse a dependencies section with diagnostics for malformed lines."""
    if not isinstance(document, str):
        raise TypeError("document must be a string")
    dependencies: list[Dependency] = []
    diagnostics: list[Diagnostic] = []
    for line_no, raw in enumerate(document.split("\n"), start=1):
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped == "-" or stripped.startswith("- "):
            payload = stripped[2:].strip() if stripped.startswith("- ") else ""
            entry, entry_diags = _parse_entry(payload, line_no)
            diagnostics.extend(entry_diags)
            if entry is not None:
                dependencies.append(entry)
            continue
        diagnostics.append(Diagnostic(
            "DEP_LINE", f"Malformed dependency line: {stripped}", line_no))
    return ParsedSection(tuple(dependencies), tuple(diagnostics))


def parse(document: str) -> list[Dependency]:
    """Parse a dependencies section into dependency records."""
    return list(parse_section(document).dependencies)


def _resolve_entries(entries: Sequence[Dependency]) -> dict[str, str]:
    resolved: dict[str, str] = {}
    for entry in entries:
        if not entry.well_formed or entry.package in resolved:
            continue
        resolved[entry.package] = entry.constraint
    return resolved


def resolve(document: str) -> dict[str, str]:
    """Produce a deterministic map of package token to constraint."""
    return _resolve_entries(parse_section(document).dependencies)


def validate(
    document: str,
    strict: bool = True,
    *,
    module_id: str | None = None,
) -> ValidationResult:
    """Validate a dependencies section without raising."""
    parsed = parse_section(document)
    diagnostics = list(parsed.diagnostics)

    def add(code: str, message: str, line: int | None) -> None:
        diagnostics.append(Diagnostic(code, message, line))

    seen: dict[str, int] = {}
    for entry in parsed.dependencies:
        if strict:
            key = entry.package.casefold()
            if key in seen:
                add("DEP_DUPLICATE", f"Duplicate dependency: {entry.package}", entry.line)
            else:
                seen[key] = entry.line
        if module_id and not entry.local:
            module_key = module_id.casefold()
            if entry.name.casefold() == module_key or entry.package.casefold() == module_key:
                add(
                    "DEP_SELF",
                    f"Module cannot depend on itself: {entry.package}",
                    entry.line,
                )
    errors = [item.render() for item in diagnostics]
    return ValidationResult(
        dependencies=[entry.package for entry in parsed.dependencies],
        entries=list(parsed.dependencies),
        valid=not errors,
        errors=errors,
        resolved=_resolve_entries(parsed.dependencies),
        diagnostics=diagnostics,
    )


def detect_cycles(graph: Mapping[str, Sequence[str]]) -> list[list[str]]:
    """Return deterministic simple dependency cycles found in a graph."""
    adjacency: dict[str, list[str]] = {}
    for node, targets in graph.items():
        adjacency[node] = sorted(set(targets))
    for targets in list(adjacency.values()):
        for target in targets:
            adjacency.setdefault(target, [])
    state: dict[str, int] = {}
    stack: list[str] = []
    cycles: dict[tuple[str, ...], list[str]] = {}

    def visit(node: str) -> None:
        state[node] = 1
        stack.append(node)
        for target in adjacency.get(node, []):
            if state.get(target, 0) == 0:
                visit(target)
            elif state.get(target) == 1:
                index = stack.index(target)
                core = stack[index:]
                smallest = min(core)
                start = core.index(smallest)
                rotated = core[start:] + core[:start]
                cycle = rotated + [rotated[0]]
                cycles[tuple(cycle)] = cycle
        stack.pop()
        state[node] = 2

    for node in sorted(adjacency):
        if state.get(node, 0) == 0:
            visit(node)
    return sorted(cycles.values())


def validate_graph(
    graph: Mapping[str, Sequence[str]],
    *,
    available: Iterable[str] | None = None,
    module_id: str | None = None,
) -> list[str]:
    """Report self-dependencies, missing targets, and cycles in a graph."""
    errors: list[str] = []
    graph_nodes = set(graph.keys())
    adjacency: dict[str, list[str]] = {
        node: sorted(set(targets)) for node, targets in graph.items()
    }
    for node in sorted(adjacency):
        if node in adjacency[node]:
            errors.append(f"Module cannot depend on itself: {node}")
    if available is not None:
        known = set(available)
        for node in sorted(adjacency):
            for target in adjacency[node]:
                if target not in known and target not in graph_nodes:
                    errors.append(f"Dependency not found: {target}")
    for cycle in detect_cycles(graph):
        if len(cycle) == 2 and cycle[0] == cycle[1]:
            continue
        errors.append("Circular dependency detected: " + " -> ".join(cycle))
    if module_id is not None and module_id in adjacency and module_id in adjacency[module_id]:
        self_message = f"Module cannot depend on itself: {module_id}"
        if self_message not in errors:
            errors.append(self_message)
    unique: list[str] = []
    for message in errors:
        if message not in unique:
            unique.append(message)
    return unique
```

## Tests

### Input

```yaml
document: |
  - requests >= 2.28.0
  - pydantic ~= 2.0
```

### Expected

```yaml
valid: true
resolved:
  requests: ">= 2.28.0"
  pydantic: "~= 2.0"
```

### Test Cases

```python
def test_parse_simple():
    entries = parse("- requests >= 2.28.0\n- pydantic ~= 2.0")
    assert [entry.package for entry in entries] == ["requests", "pydantic"]
    assert entries[0].clauses[0].operator == ">="
    assert entries[0].clauses[0].version == "2.28.0"
    assert entries[0].constraint == ">= 2.28.0"
    assert entries[1].constraint == "~= 2.0"
    assert all(entry.well_formed for entry in entries)

def test_parse_scoped_and_local():
    entries = parse(
        "- @myorg/auth-module >= 1.0.0\n"
        "- ./modules/shared\n"
    )
    assert entries[0].package == "@myorg/auth-module"
    assert entries[0].scope == "myorg"
    assert entries[0].name == "auth-module"
    assert entries[0].kind == "scoped"
    assert entries[1].local is True
    assert entries[1].package == "./modules/shared"
    assert entries[1].kind == "local"
    assert entries[1].constraint == "*"

def test_parse_markers_and_comments():
    doc = (
        "- redis >= 4.0 (optional)\n"
        "- pytest >= 7.4.0 (dev)\n"
        "- hypothesis >= 6.0 (test)\n"
        "- mkdocs >= 1.5 (docs)\n"
        "- uvloop >= 0.19 (platform=linux)\n"
        "- fastapi >= 0.100.0 # web framework\n"
    )
    entries = parse(doc)
    assert [entry.marker for entry in entries] == [
        "optional", "dev", "test", "docs", "platform", ""]
    assert entries[4].platform == "linux"
    assert entries[5].comment == "web framework"
    assert validate(doc).valid is True

def test_parse_range_and_prerelease():
    entries = parse("- requests >= 2.28.0, < 3.0.0\n- tool >= 1.0.0-rc.1")
    assert len(entries[0].clauses) == 2
    assert entries[0].constraint == ">= 2.28.0, < 3.0.0"
    assert entries[1].constraint == ">= 1.0.0-rc.1"
    assert validate("- requests >= 2.28.0, < 3.0.0").valid is True

def test_parse_group_comments_skipped():
    doc = "# Core\n- fastapi >= 0.100.0\n\n# Optional\n- redis >= 4.0 (optional)\n"
    entries = parse(doc)
    assert [entry.package for entry in entries] == ["fastapi", "redis"]

def test_validate_ok_full():
    doc = (
        "- fastapi >= 0.100.0\n"
        "- uvicorn >= 0.23.0\n"
        "- pydantic >= 2.0\n"
        "- sqlalchemy >= 1.4.0\n"
        "- requests >= 2.28.0, < 3.0.0\n"
        "- @myorg/utils >= 2.0.0\n"
    )
    result = validate(doc)
    assert result.valid is True
    assert result.errors == []
    assert len(result.entries) == 6
    assert result.resolved["requests"] == ">= 2.28.0, < 3.0.0"

def test_validate_bad_names_and_constraints():
    bad_name = validate("- bad!/name >= 1.0")
    assert bad_name.valid is False
    assert any("Invalid package name" in error for error in bad_name.errors)
    spaced = validate("- My Package >= 1.0")
    assert spaced.valid is False
    assert any("Invalid version constraint" in error for error in spaced.errors)
    trailing = validate("- requests >= 2.28.0,")
    assert trailing.valid is False
    assert any("Invalid version constraint" in error for error in trailing.errors)
    for doc in ("- numpy => 1.0", "- pydantic ^2.0", "- flask >= v2"):
        result = validate(doc)
        assert result.valid is False
        assert any("Invalid version constraint" in e for e in result.errors)

def test_validate_duplicates_strict_toggle():
    doc = "- requests >= 2.28.0\n- Requests >= 2.0"
    strict_result = validate(doc)
    assert strict_result.valid is False
    assert any("Duplicate dependency: Requests" in e for e in strict_result.errors)
    relaxed = validate(doc, strict=False)
    assert relaxed.valid is True

def test_validate_self_dependency():
    doc = "- http-client >= 1.0.0"
    result = validate(doc, module_id="http-client")
    assert result.valid is False
    assert any("Module cannot depend on itself: http-client" in e for e in result.errors)
    assert validate(doc, module_id="other").valid is True

def test_validate_markers_and_local_constraints():
    unknown = validate("- redis >= 4.0 (beta)")
    assert unknown.valid is False
    assert any("Unknown dependency marker: (beta)" in e for e in unknown.errors)
    multiple = validate("- redis >= 4.0 (optional) (dev)")
    assert multiple.valid is False
    assert any("Multiple dependency markers" in e for e in multiple.errors)
    local_constraint = validate("- ./shared >= 1.0.0")
    assert local_constraint.valid is False
    assert any("Local dependency cannot have a version constraint" in e
               for e in local_constraint.errors)
    traversal = validate("- ./../secret")
    assert traversal.valid is False
    assert any("Invalid package name" in e for e in traversal.errors)
    assert validate("- ./modules/shared").valid is True

def test_validate_malformed_lines_and_empty():
    malformed = validate("requests >= 1.0")
    assert malformed.valid is False
    assert any("Malformed dependency line" in e for e in malformed.errors)
    empty = validate("")
    assert empty.valid is True
    assert resolve("") == {}

def test_resolve_map_first_wins():
    doc = (
        "- requests >= 2.28.0\n"
        "- pydantic ~= 2.0\n"
        "- @myorg/auth-module >= 1.0.0\n"
        "- ./modules/shared\n"
        "- requests >= 3.0\n"
    )
    resolved = resolve(doc)
    assert resolved["requests"] == ">= 2.28.0"
    assert resolved["pydantic"] == "~= 2.0"
    assert resolved["@myorg/auth-module"] == ">= 1.0.0"
    assert resolved["./modules/shared"] == "*"

def test_detect_cycles_and_graph_validation():
    assert detect_cycles({"a": ["b", "c"], "b": ["d"], "c": ["d"], "d": []}) == []
    cycles = detect_cycles({"a": ["b"], "b": ["c"], "c": ["a"]})
    assert cycles == [["a", "b", "c", "a"]]
    assert detect_cycles({"self": ["self"]}) == [["self", "self"]]
    graph_errors = validate_graph({"a": ["b"], "b": ["a"], "self": ["self"]})
    assert "Module cannot depend on itself: self" in graph_errors
    assert "Circular dependency detected: a -> b -> a" in graph_errors
    missing = validate_graph({"a": ["unknown-dep"]}, available=["a"])
    assert "Dependency not found: unknown-dep" in missing
    assert validate_graph({"a": ["b"], "b": []}) == []
```

## Examples

### Parse and Resolve Dependencies

```yaml
document: |
  - fastapi >= 0.100.0
  - pydantic >= 2.0
  - redis >= 4.0 (optional)
  - @myorg/utils >= 2.0.0
```

```python
sample = (
    "- fastapi >= 0.100.0\n"
    "- pydantic >= 2.0\n"
    "- redis >= 4.0 (optional)\n"
    "- @myorg/utils >= 2.0.0\n"
)
report = validate(sample)
resolved = resolve(sample)
print(report.valid, len(report.entries))
for package, constraint in resolved.items():
    print(package, constraint)
```

### Cycle Detection

```python
graph = {"service-a": ["service-b"], "service-b": ["service-c"], "service-c": ["service-a"]}
print(detect_cycles(graph))
print(validate_graph(graph))
```

### Expected Flow

```text
Section → Parse Entries → Validate Names and Ranges → Resolve → Output
```

## Conformance

- Entries are markdown bullets starting with `- `; group comment lines are ignored.
- Package names match the documented alphanumeric, dot, underscore, hyphen pattern.
- Scoped packages use `@scope/name` with valid scope and package segments.
- Local dependencies use safe `./path` tokens without parent traversal.
- Package tokens are at most 214 characters.
- Constraints use `>=`, `<=`, `==`, `!=`, `~=`, `>`, or `<` with one to three version parts.
- Range constraints are comma-separated clauses with optional pre-release identifiers.
- Local dependencies reject version constraints.
- Markers are limited to optional, dev, test, docs, and platform forms.
- At most one marker appears per entry; trailing comments are preserved.
- Duplicate package tokens are rejected in strict mode.
- Self-dependencies are rejected when a module identifier is supplied.
- Graph validation reports self loops, missing targets, and deterministic cycles.
- Resolution maps package tokens to normalized constraints with first declaration wins.
- Validation returns deterministic diagnostics without raising.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| invalid name | `Invalid package name: ...` | fix scope and package characters |
| bad range | `Invalid version constraint: ...` | use a documented semver operator |
| missing operator | `Invalid version constraint: ...` | include `>=`, `<=`, `==`, `!=`, `~=`, `>`, or `<` |
| unknown marker | `Unknown dependency marker: ...` | use optional, dev, test, docs, or platform |
| multiple markers | `Multiple dependency markers are not allowed` | keep one marker per entry |
| missing platform | `Platform marker requires a platform name` | add a value such as `linux` |
| local constraint | `Local dependency cannot have a version constraint` | remove the constraint |
| self dependency | `Module cannot depend on itself: ...` | remove the entry |
| duplicate | `Duplicate dependency: ...` | keep one declaration |
| unresolvable target | `Dependency not found: ...` | add the dependency or manifest entry |
| circular graph | `Circular dependency detected: ...` | break the cycle between modules |
| malformed line | `Malformed dependency line: ...` | prefix every entry with `- ` |
| missing package | `Missing package name` | provide a package after `- ` |

## Quick Reference

- Package: `requests`, `@scope/name`, or `./local/path`.
- Constraint: `>= 2.28.0`, `~= 2.0`, or comma-separated range.
- Markers: `(optional)`, `(dev)`, `(test)`, `(docs)`, `(platform=linux)`.
- Comments: group headings use `# Group`; trailing comments follow a dependency.
- Resolution: package token to normalized constraint, unconstrained maps to `*`.
- Cycles: use `detect_cycles` and `validate_graph` for module graphs.

## Related Modules

- `grammar-capabilities`
- `grammar-metadata`
- `grammar-tokens`

## References

- `spec/grammar/dependencies-grammar.md`
- `spec/grammar/dependencies-grammar.bnf`
- `spec/grammar/section-grammar.bnf`
- `spec/grammar/token-reference.md`
- `spec/grammar/ast-specification.md`
- `plan-doc/full-mam.md`
