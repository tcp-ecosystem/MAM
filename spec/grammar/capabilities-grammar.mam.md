---
# MAM Metadata
id: grammar-capabilities
name: Capabilities Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Describes the grammar of the MAM capabilities section: functional
  prerequisites a module needs from its runtime environment. Parses capability
  entries, version constraints, optional markers, nested module lists, and
  validates categories, uniqueness, and conflicts.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - capabilities

capabilities:
  - parse
  - validate
  - summarize

permissions:
  filesystem:
    - read
---

# Capabilities Grammar

## Purpose

Describes the grammar of the MAM capabilities section, a markdown bullet list
that declares the functional prerequisites a module needs from its execution
environment. Capabilities are distinct from permissions: capabilities describe
what the module requires in order to function, while permissions describe what
the module is allowed to access.

This module parses a capabilities block into typed `Capability` records,
validates the naming grammar, categories, constraints, optional markers,
duplicate entries, conflicts, and nested module listings, and produces a
deterministic human-readable summary. The implementation is pure and uses only
the Python standard library.

## Inputs

| Name | Type | Required | Description |
|------|------|--------|-------------|
| document | string | Yes | Capabilities section text to parse or validate |
| strict | bool | No | Enforce known capability categories (default: true) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| capabilities | list | Parsed normalized capability names |
| entries | list | Structured capability records with metadata |
| valid | bool | Whether all capabilities are well formed |
| errors | list | Rendered validation diagnostic messages |
| summary | string | Deterministic summary of declared capabilities |

## Capabilities

### parse

Parse a capabilities bullet list into `Capability` records. Each record keeps
the raw text, normalized name, category, path segments, optional version or
quantity constraint, optional marker, trailing comment, source line, and any
nested module entries.

### validate

Check that each capability follows the naming grammar, uses a known category
in strict mode, appears only once, does not conflict with a `none` declaration,
and carries well-formed nested module listings. Validation never raises; it
returns a `ValidationResult` with structured diagnostics and rendered errors.

### summarize

Produce a compact summary such as `3 capabilities (2 required, 1 optional):
compute, network, runtime; 2 nested modules`. Empty documents summarize as
`no capabilities declared`.

## Rules

- Capability entries are markdown bullets beginning with `- `.
- Names are case insensitive and normalized to lowercase.
- A capability name is colon-separated segments: `<category>:<name>[:<constraint>]`.
- The first segment must start with a lowercase letter and contain letters, digits, hyphens.
- Path segments may contain lowercase letters, digits, hyphens, and underscores.
- Capability names must not contain spaces and must not exceed 128 characters.
- Known categories are runtime, network, storage, compute, security, integration, hardware, custom.
- Custom capabilities use the `custom:` namespace prefix such as `custom:mycompany:feature`.
- Version constraints support semver comparators, `+` suffixes, and comma-separated ranges.
- Quantity constraints support memory, duration, CPU, and percentage units.
- The optional marker `(optional)` is preserved and reported separately.
- Trailing `# comments` after an entry are preserved in the record.
- Each normalized capability name must appear only once.
- Conflicting capabilities such as `network:http` and `network:none` are rejected.
- Nested module listings are indented bullets of the form `` `module` - description ``.
- Validation never raises and parsing never performs external side effects.

## Workflow

```mermaid
flowchart TD
    A[Capabilities Section] --> B[Scan Lines]
    B --> C[Parse Bullet Entries]
    C --> D[Parse Nested Modules]
    D --> E[Validate Names and Categories]
    E --> F[Detect Duplicates and Conflicts]
    F --> G{Errors?}
    G -->|Yes| H[Return Invalid Report]
    G -->|No| I[Return Valid Report]
    H --> J[Summarize]
    I --> J
    J --> K[Output]
```

## Python

```python
"""Reference implementation of the MAM capabilities grammar."""

import re
from dataclasses import dataclass, field
from typing import Any, Sequence

KNOWN_CATEGORIES = frozenset({
    "runtime", "network", "storage", "compute",
    "security", "integration", "hardware", "custom",
})
CATEGORY_PATTERN = re.compile(r"^[a-z][a-z0-9-]*$")
SEGMENT_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_-]*$")
VERSION_PART = (
    r"(?:>=|<=|==|!=|~=|>|<)?\d+(?:\.\d+){0,2}"
    r"(?:-[a-z0-9]+(?:\.[a-z0-9]+)*)?\+?"
)
VERSION_CONSTRAINT = re.compile(rf"^{VERSION_PART}(?:,{VERSION_PART})*$")
QUANTITY_CONSTRAINT = re.compile(r"^\d+(?:\.\d+)?(?:kb|mb|gb|tb|ms|s|m|h|cores?|%)?$")
NESTED_MODULE_PATTERN = re.compile(r"^`([a-zA-Z0-9_-]+)`(?:\s+-\s+(.+))?$")
OPTIONAL_MARKER = re.compile(r"\s+(\([^)]*\))\s*$")
MAX_NAME_LENGTH = 128


@dataclass(frozen=True)
class Diagnostic:
    """Single validation finding with a stable code and optional line."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class NestedModule:
    """Nested module requirement attached to a parent capability."""

    name: str
    description: str
    line: int


@dataclass(frozen=True)
class Capability:
    """Parsed capability declaration."""

    raw: str
    name: str
    category: str
    path: tuple[str, ...]
    constraint: str
    optional: bool
    comment: str
    nested: tuple[NestedModule, ...]
    line: int
    well_formed: bool

    @property
    def core_name(self) -> str:
        return ":".join((self.category,) + self.path)


@dataclass(frozen=True)
class ParsedSection:
    """Parse result including malformed-line diagnostics."""

    capabilities: tuple[Capability, ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass
class ValidationResult:
    """Validation outcome for a capabilities section."""

    capabilities: list[str]
    entries: list[Capability]
    valid: bool
    errors: list[str]
    diagnostics: list[Diagnostic] = field(default_factory=list)
    summary: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "capabilities": list(self.capabilities),
            "valid": self.valid,
            "errors": list(self.errors),
            "summary": self.summary,
        }


@dataclass
class _Builder:
    raw: str
    name: str
    category: str
    path: tuple[str, ...]
    constraint: str
    optional: bool
    comment: str
    line: int
    well_formed: bool
    nested: list[NestedModule] = field(default_factory=list)


def _parse_entry(payload: str, line_no: int) -> tuple[Capability | None, list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    rest = payload.strip()
    comment = ""
    if "#" in rest:
        rest, comment = rest.split("#", 1)
        rest = rest.rstrip()
        comment = comment.strip()
    optional = False
    marker = OPTIONAL_MARKER.search(rest)
    if marker:
        marker_text = marker.group(1)
        if marker_text.lower() == "(optional)":
            optional = True
        else:
            diagnostics.append(Diagnostic(
                "CAP_MARKER", f"Unknown capability marker: {marker_text}", line_no))
        rest = rest[:marker.start()].rstrip()
    token = rest.strip()
    if not token:
        diagnostics.append(Diagnostic("CAP_NAME", "Missing capability name", line_no))
        return None, diagnostics
    normalized = token.lower()
    if any(char.isspace() for char in normalized):
        diagnostics.append(Diagnostic(
            "CAP_NAME", f"Invalid capability name: {token}", line_no))
        normalized = normalized.split()[0]
    if len(normalized) > MAX_NAME_LENGTH:
        diagnostics.append(Diagnostic(
            "CAP_NAME",
            f"Invalid capability name: {len(normalized)} characters exceeds {MAX_NAME_LENGTH}",
            line_no))
    raw_segments = normalized.split(":")
    if any(segment == "" for segment in raw_segments):
        diagnostics.append(Diagnostic(
            "CAP_NAME", f"Invalid capability name: {token}", line_no))
        raw_segments = [segment for segment in raw_segments if segment] or [""]
    constraint = ""
    core = raw_segments
    if len(raw_segments) >= 2:
        candidate = raw_segments[-1]
        if VERSION_CONSTRAINT.match(candidate) or QUANTITY_CONSTRAINT.match(candidate):
            constraint = candidate
            core = raw_segments[:-1]
    category = core[0] if core else ""
    path = tuple(core[1:]) if len(core) > 1 else ()
    if not category or not CATEGORY_PATTERN.match(category):
        diagnostics.append(Diagnostic(
            "CAP_NAME", f"Invalid capability name: {token}", line_no))
    if len(core) < 2:
        diagnostics.append(Diagnostic(
            "CAP_NAME", f"Invalid capability name: missing name segment in {token}", line_no))
    for segment in path:
        if not SEGMENT_PATTERN.match(segment):
            diagnostics.append(Diagnostic(
                "CAP_NAME", f"Invalid capability name: {token}", line_no))
            break
    unique_messages: list[Diagnostic] = []
    seen_messages: set[tuple[str, str]] = set()
    for item in diagnostics:
        key = (item.code, item.message)
        if key not in seen_messages:
            seen_messages.add(key)
            unique_messages.append(item)
    builder = _Builder(
        raw=token,
        name=normalized,
        category=category,
        path=path,
        constraint=constraint,
        optional=optional,
        comment=comment,
        line=line_no,
        well_formed=not unique_messages,
    )
    return builder, unique_messages  # type: ignore[return-value]


def parse_section(document: str) -> ParsedSection:
    """Parse a capabilities section with diagnostics for malformed lines."""
    if not isinstance(document, str):
        raise TypeError("document must be a string")
    builders: list[_Builder] = []
    diagnostics: list[Diagnostic] = []
    for line_no, raw in enumerate(document.split("\n"), start=1):
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        indented = raw[:1].isspace()
        if stripped.startswith("- "):
            payload = stripped[2:].strip()
            if indented:
                if not builders:
                    diagnostics.append(Diagnostic(
                        "CAP_NESTED", "Nested module without parent capability", line_no))
                    continue
                match = NESTED_MODULE_PATTERN.match(payload)
                if not match:
                    diagnostics.append(Diagnostic(
                        "CAP_NESTED", f"Invalid nested module entry: {payload}", line_no))
                    continue
                builders[-1].nested.append(NestedModule(
                    match.group(1), (match.group(2) or "").strip(), line_no))
            else:
                entry, entry_diags = _parse_entry(payload, line_no)
                diagnostics.extend(entry_diags)
                if entry is not None:
                    builders.append(entry)
            continue
        diagnostics.append(Diagnostic(
            "CAP_LINE", f"Malformed capability line: {stripped}", line_no))
    capabilities: list[Capability] = []
    for builder in builders:
        capabilities.append(Capability(
            raw=builder.raw,
            name=builder.name,
            category=builder.category,
            path=builder.path,
            constraint=builder.constraint,
            optional=builder.optional,
            comment=builder.comment,
            nested=tuple(builder.nested),
            line=builder.line,
            well_formed=builder.well_formed,
        ))
    return ParsedSection(tuple(capabilities), tuple(diagnostics))


def parse(document: str) -> list[Capability]:
    """Parse a capabilities section into capability records."""
    return list(parse_section(document).capabilities)


def _conflicts(first: Capability, second: Capability) -> bool:
    if first.category != second.category or first.name == second.name:
        return False
    first_none = first.path == ("none",) and not first.constraint
    second_none = second.path == ("none",) and not second.constraint
    return first_none or second_none


def _summarize_capabilities(capabilities: Sequence[Capability]) -> str:
    if not capabilities:
        return "no capabilities declared"
    optional = sum(1 for entry in capabilities if entry.optional)
    required = len(capabilities) - optional
    label = "capability" if len(capabilities) == 1 else "capabilities"
    categories = sorted({entry.category for entry in capabilities if entry.category})
    text = f"{len(capabilities)} {label} ({required} required, {optional} optional)"
    if categories:
        text += ": " + ", ".join(categories)
    nested_count = sum(len(entry.nested) for entry in capabilities)
    if nested_count:
        suffix = "module" if nested_count == 1 else "modules"
        text += f"; {nested_count} nested {suffix}"
    return text


def validate(document: str, strict: bool = True) -> ValidationResult:
    """Validate a capabilities section without raising."""
    parsed = parse_section(document)
    diagnostics = list(parsed.diagnostics)

    def add(code: str, message: str, line: int | None) -> None:
        diagnostics.append(Diagnostic(code, message, line))

    seen: dict[str, int] = {}
    for capability in parsed.capabilities:
        if not capability.well_formed:
            continue
        if capability.name in seen:
            add("CAP_DUPLICATE", f"Duplicate capability: {capability.name}", capability.line)
        else:
            seen[capability.name] = capability.line
        if strict and capability.category not in KNOWN_CATEGORIES:
            add("CAP_CATEGORY", f"Unknown capability category: {capability.category}", capability.line)
        nested_seen: set[str] = set()
        for nested in capability.nested:
            key = nested.name.casefold()
            if key in nested_seen:
                add("CAP_NESTED", f"Duplicate nested module: {nested.name}", nested.line)
            nested_seen.add(key)
    well_formed = [entry for entry in parsed.capabilities if entry.well_formed]
    for position, first in enumerate(well_formed):
        for second in well_formed[position + 1:]:
            if _conflicts(first, second):
                add(
                    "CAP_CONFLICT",
                    f"Conflicting capabilities: {first.name} and {second.name}",
                    second.line,
                )
    errors = [item.render() for item in diagnostics]
    summary = _summarize_capabilities(parsed.capabilities)
    return ValidationResult(
        capabilities=[entry.name for entry in parsed.capabilities],
        entries=list(parsed.capabilities),
        valid=not errors,
        errors=errors,
        diagnostics=diagnostics,
        summary=summary,
    )


def summarize(document: str) -> str:
    """Return a deterministic summary of declared capabilities."""
    return _summarize_capabilities(parse_section(document).capabilities)
```

## Tests

### Input

```yaml
document: |
  - runtime:python:3.12+
  - network:https
  - storage:sqlite
```

### Expected

```yaml
valid: true
summary: "3 capabilities (3 required, 0 optional): network, runtime, storage"
```

### Test Cases

```python
def test_parse_basic():
    doc = "- runtime:python:3.12+\n- network:https\n- storage:sqlite"
    entries = parse(doc)
    assert [entry.name for entry in entries] == [
        "runtime:python:3.12+", "network:https", "storage:sqlite"]
    assert entries[0].category == "runtime"
    assert entries[0].path == ("python",)
    assert entries[0].constraint == "3.12+"
    assert entries[0].well_formed is True
    assert entries[1].path == ("https",)

def test_parse_constraints_and_quantities():
    entries = parse(
        "- runtime:python:>=3.10,<4.0\n"
        "- compute:memory:512MB\n"
        "- compute:timeout:30s\n"
        "- compute:gpu:cuda:11.8+\n"
    )
    assert entries[0].constraint == ">=3.10,<4.0"
    assert entries[1].constraint == "512mb"
    assert entries[1].path == ("memory",)
    assert entries[1].name == "compute:memory:512mb"
    assert entries[2].constraint == "30s"
    assert entries[3].path == ("gpu", "cuda")
    assert entries[3].constraint == "11.8+"
    assert all(entry.well_formed for entry in entries)

def test_parse_optional_marker_and_comment():
    entries = parse("- compute:gpu:cuda (optional) # GPU worker node")
    entry = entries[0]
    assert entry.name == "compute:gpu:cuda"
    assert entry.optional is True
    assert entry.comment == "GPU worker node"
    assert entry.path == ("gpu", "cuda")

def test_parse_case_insensitive_and_underscore():
    entries = parse("- Runtime:Python:3.12+\n- hardware:x86_64")
    assert entries[0].name == "runtime:python:3.12+"
    assert entries[1].name == "hardware:x86_64"
    assert entries[1].path == ("x86_64",)
    assert all(entry.well_formed for entry in entries)

def test_parse_custom_namespace():
    entries = parse("- custom:mycompany:feature")
    entry = entries[0]
    assert entry.category == "custom"
    assert entry.path == ("mycompany", "feature")
    assert entry.well_formed is True

def test_parse_nested_modules():
    doc = (
        "- runtime:python:modules\n"
        "  - `fastapi` - Web framework\n"
        "  - `sqlalchemy` - ORM\n"
    )
    entry = parse(doc)[0]
    assert entry.well_formed is True
    assert [item.name for item in entry.nested] == ["fastapi", "sqlalchemy"]
    assert entry.nested[0].description == "Web framework"
    assert entry.nested[1].line == 3

def test_validate_documented_full():
    doc = (
        "- runtime:python:3.12+\n"
        "- runtime:python:venv\n"
        "- network:https\n"
        "- storage:sqlite\n"
        "- compute:memory:512MB\n"
        "- compute:timeout:30s\n"
        "- security:tls:1.2+\n"
        "- integration:rest-api\n"
        "- hardware:x86_64\n"
    )
    result = validate(doc)
    assert result.valid is True
    assert result.errors == []
    assert len(result.entries) == 9

def test_validate_invalid_names():
    for doc in ("- Python 3.12+", "- runtime", "- :bad", "- runtime::python"):
        result = validate(doc)
        assert result.valid is False
        assert any("Invalid capability name" in error for error in result.errors)

def test_validate_unknown_category_strict_toggle():
    doc = "- weird:thing"
    assert validate(doc).valid is False
    assert any("Unknown capability category: weird" in e for e in validate(doc).errors)
    relaxed = validate(doc, strict=False)
    assert relaxed.valid is True

def test_validate_duplicates_case_insensitive():
    doc = "- network:https\n- Network:HTTPS"
    result = validate(doc)
    assert result.valid is False
    assert any("Duplicate capability: network:https" in e for e in result.errors)

def test_validate_conflicts():
    conflict = validate("- network:http\n- network:none")
    assert conflict.valid is False
    assert any("Conflicting capabilities: network:http and network:none" in e
               for e in conflict.errors)
    compatible = validate("- network:http\n- network:https")
    assert compatible.valid is True

def test_validate_unknown_marker_and_nested_errors():
    marker = validate("- runtime:python (maybe)")
    assert marker.valid is False
    assert any("Unknown capability marker: (maybe)" in e for e in marker.errors)
    orphan = validate("  - `fastapi` - Web framework")
    assert orphan.valid is False
    assert any("Nested module without parent capability" in e for e in orphan.errors)
    malformed = parse_section("- runtime:python\n  - fastapi - no backticks")
    assert any("Invalid nested module entry" in item.message
               for item in malformed.diagnostics)
    duplicate_nested = validate(
        "- runtime:python:modules\n"
        "  - `fastapi` - Web framework\n"
        "  - `fastapi` - duplicate\n"
    )
    assert duplicate_nested.valid is False
    assert any("Duplicate nested module: fastapi" in e for e in duplicate_nested.errors)

def test_validate_empty_and_malformed_lines():
    empty = validate("")
    assert empty.valid is True
    assert empty.summary == "no capabilities declared"
    malformed = validate("runtime:python")
    assert malformed.valid is False
    assert any("Malformed capability line" in e for e in malformed.errors)

def test_summarize_counts_and_nested():
    doc = (
        "- runtime:python:3.12+ (optional)\n"
        "- network:https\n"
        "- runtime:python:modules\n"
        "  - `fastapi` - Web framework\n"
        "  - `sqlalchemy` - ORM\n"
    )
    summary = summarize(doc)
    assert summary.startswith("3 capabilities (2 required, 1 optional):")
    assert "network, runtime" in summary
    assert summary.endswith("2 nested modules")
    assert summarize("   ") == "no capabilities declared"
```

## Examples

### Parse and Validate Capabilities

```yaml
document: |
  - runtime:python:3.12+
  - network:https
  - storage:sqlite
  - compute:gpu:cuda (optional)
  - runtime:python:modules
    - `fastapi` - Web framework
```

```python
sample = (
    "- runtime:python:3.12+\n"
    "- network:https\n"
    "- compute:gpu:cuda (optional) # optional accelerator\n"
)
report = validate(sample)
print(report.summary)
print(report.valid, len(report.entries))
for capability in report.entries:
    print(capability.name, capability.optional, capability.constraint)
```

### Conflict Diagnostic

```python
conflicting = "- network:http\n- network:none"
result = validate(conflicting)
for message in result.errors:
    print(message)
```

### Expected Flow

```text
Section → Scan Lines → Parse Entries → Validate → Summarize → Output
```

## Conformance

- Capability entries are markdown bullets starting with `- `.
- Names are normalized to lowercase and contain no spaces.
- The first segment is a lowercase category starting with a letter.
- Known categories are runtime, network, storage, compute, security, integration, hardware, custom.
- Custom capabilities use the `custom:` namespace prefix.
- Capability names are at most 128 characters.
- Version constraints accept semver comparators and comma-separated ranges.
- Quantity constraints accept kb, mb, gb, tb, ms, s, m, h, core, cores, and percent.
- The `(optional)` marker is preserved on parsed entries.
- Duplicate normalized names and conflicting `none` declarations are rejected.
- Nested module listings use backticked names and optional descriptions.
- Validation returns deterministic diagnostics without raising.
- Parsing and summarization perform no external side effects.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| malformed name | `Invalid capability name: ...` | use colon-separated lowercase segments |
| missing name segment | `Invalid capability name: missing name segment` | include category and name |
| unknown category | `Unknown capability category: ...` | use a known category or `custom:` |
| duplicate capability | `Duplicate capability: ...` | keep one declaration |
| conflicting capability | `Conflicting capabilities: ...` | remove `none` or the conflicting scope |
| unknown marker | `Unknown capability marker: ...` | use only `(optional)` |
| nested without parent | `Nested module without parent capability` | place nested bullets under a parent |
| malformed nested entry | `Invalid nested module entry: ...` | use `` `module` - description `` |
| duplicate nested module | `Duplicate nested module: ...` | list each nested module once |
| malformed line | `Malformed capability line: ...` | prefix every entry with `- ` |

## Quick Reference

- Syntax: `- <category>:<name>[:<constraint>]`.
- Optional marker: `(optional)` before an optional `# comment`.
- Known categories: runtime, network, storage, compute, security, integration, hardware, custom.
- Constraints: `>=3.10,<4.0`, `3.12+`, `1.2+`, `512MB`, `30s`, `1core`.
- Nested modules: indented `` `name` - description `` bullets.
- Conflicts: `category:none` conflicts with other capabilities in that category.

## Related Modules

- `grammar-dependencies`
- `grammar-metadata`
- `grammar-tokens`

## References

- `spec/grammar/capabilities-grammar.md`
- `spec/grammar/capabilities-grammar.bnf`
- `spec/grammar/section-grammar.bnf`
- `spec/grammar/token-reference.md`
- `spec/grammar/ast-specification.md`
- `plan-doc/full-mam.md`
