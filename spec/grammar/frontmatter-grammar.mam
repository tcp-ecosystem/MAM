---
# MAM Metadata
id: grammar-frontmatter
name: Frontmatter Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Defines the MAM frontmatter grammar: YAML-style containers, key-value pairs,
  strings, numbers, booleans, nulls, dates, references, flow and block lists,
  nested objects, inline objects, multiline strings, comments, and field
  validation patterns.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - frontmatter

capabilities:
  - parse
  - validate
  - summarize

permissions:
  filesystem:
    - read
---

# Frontmatter Grammar

## Purpose

Defines and validates the YAML-style frontmatter block at the start of a MAM
module. The reference parser supports the subset described by
`frontmatter-grammar.bnf`: comments, blank lines, scalar values, quoted
strings, flow and block lists, inline and nested objects, literal and folded
multiline strings, and standard MAM metadata fields.

The implementation is pure and deterministic, uses only the Python standard
library, and makes no filesystem, network, or process side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | Full document or frontmatter content to parse |
| strict | bool | No | Enable detailed metadata pattern checks (default: true) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| data | object | Parsed frontmatter mapping |
| fields | list | Ordered field names in source order |
| valid | bool | True when delimiters, syntax, and fields are valid |
| errors | list | Rendered diagnostics |
| diagnostics | list | Structured diagnostics with stable codes and line numbers |
| summary | string | Deterministic summary of the frontmatter |

## Capabilities

### parse

Extract the frontmatter container and parse its lines into Python values.
Mappings preserve source order. Comments and blank lines are ignored outside
multiline scalars. Malformed lines are reported as diagnostics rather than
raising exceptions.

### validate

Validate the container delimiters, required fields (`name`, `version`,
`type`), and standard metadata patterns: name, semver version, module type,
SPDX license, lowercase tags, ISO dates, and runtime declarations when
present. Validation returns structured diagnostics and rendered messages.

### summarize

Return a compact summary such as `5 fields; runtime: python; required fields
complete`. Empty input summarizes as `no frontmatter fields`.

## Rules

- Frontmatter starts and ends with a `---` line at the beginning of the document.
- Keys match letters, digits, underscores, and hyphens and end with a colon.
- Quoted keys use double quotes around an identifier.
- Values support plain, double-quoted, and single-quoted strings.
- Numbers support integers, floats, hexadecimal, and scientific notation.
- Booleans accept true/false, yes/no, and on/off in either case.
- Nulls accept null, NULL, `~`, and an empty value.
- Dates accept `YYYY-MM-DD` and `MM-DD` forms.
- References use `*anchor` with an identifier.
- Lists support flow `[a, b]` and block `- a` forms, including nested objects.
- Inline objects use `{key: value, key2: value2}`.
- Literal blocks `|` preserve newlines; folded blocks `>` fold lines to spaces.
- Standard fields validate name, version, type, license, tags, dates, and runtime.
- Unclosed or missing delimiters, malformed lines, and invalid fields produce deterministic diagnostics.
- Parsing and validation never perform side effects and never raise for malformed input.

## Workflow

```mermaid
flowchart TD
    A[Document] --> B{Opening --- ?}
    B -->|No| C[Report Missing Delimiter]
    B -->|Yes| D[Read Until Closing ---]
    D --> E{Closed?}
    E -->|No| F[Report Unclosed Frontmatter]
    E -->|Yes| G[Scan Indented Lines]
    G --> H[Parse Mappings, Lists, Scalars]
    H --> I[Parse Multiline Strings]
    I --> J[Validate Standard Fields]
    J --> K{Errors?}
    K -->|Yes| L[Return Invalid Report]
    K -->|No| M[Return Valid Report]
    L --> N[Summarize]
    M --> N
    N --> O[Output]
```

## Python

```python
"""Reference implementation of the MAM frontmatter grammar."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

REQUIRED_FIELDS = ("name", "version", "type")
MODULE_TYPES = frozenset({
    "module", "agent", "tool", "memory", "workflow", "team", "policy",
    "system", "service", "component", "resource", "interface", "contract",
    "plugin", "extension", "runtime", "package", "repository", "documentation",
})
VALID_LICENSES = frozenset({
    "MIT", "Apache-2.0", "GPL-3.0", "BSD-2-Clause", "BSD-3-Clause", "ISC",
    "MPL-2.0", "Proprietary",
})
RUNTIME_LANGUAGES = frozenset({
    "python", "javascript", "typescript", "rust", "go", "shell", "bash",
    "mixed",
})
KEY_RE = re.compile(r"^(?P<key>\"[A-Za-z_][A-Za-z0-9_-]*\"|'[A-Za-z_][A-Za-z0-9_-]*'|[A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(?P<rest>.*)$")
NAME_RE = re.compile(r"^[a-z][a-z0-9-]{2,63}$")
VERSION_RE = re.compile(
    r"^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)"
    r"(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?"
    r"(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$"
)
TAG_RE = re.compile(r"^[a-z][a-z0-9-]*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})?)?$|^\d{2}-\d{2}$")
RUNTIME_VERSION_RE = re.compile(r"^(?:(?:>=|<=|>|<|==|!=|~=)\s*)?\d+(?:\.\d+){0,2}(?:[.,<>=!~+\s]*\d+(?:\.\d+){0,2})*$")
REFERENCE_RE = re.compile(r"^\*[A-Za-z_][A-Za-z0-9_-]*$")
SCIENTIFIC_RE = re.compile(r"^-?\d+(?:\.\d+)?[eE]-?\d+$")
HEX_RE = re.compile(r"^0x[0-9a-fA-F]+$")
INTEGER_RE = re.compile(r"^-?\d+$")
FLOAT_RE = re.compile(r"^-?\d+\.\d+$")


@dataclass(frozen=True)
class Diagnostic:
    """Structured frontmatter validation finding."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class Field:
    """Top-level frontmatter field with source location."""

    key: str
    value: Any
    line: int


@dataclass(frozen=True)
class FrontmatterDocument:
    """Parsed frontmatter data plus parse diagnostics."""

    data: dict[str, Any]
    fields: tuple[Field, ...]
    diagnostics: tuple[Diagnostic, ...]
    closed: bool
    start_line: int


@dataclass(frozen=True)
class ValidationResult:
    """Result of parsing and validating a frontmatter block."""

    valid: bool
    data: dict[str, Any]
    fields: tuple[Field, ...]
    errors: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    summary: str


def _indent(raw: str) -> int:
    expanded = raw.expandtabs(2)
    return len(expanded) - len(expanded.lstrip(" "))


def _content(raw: str) -> str:
    expanded = raw.expandtabs(2)
    return expanded.lstrip(" ")


def _ignorable(raw: str) -> bool:
    stripped = raw.strip()
    return stripped == "" or stripped.startswith("#")


def _strip_comment(text: str) -> str:
    quote: str | None = None
    escaped = False
    for index, char in enumerate(text):
        if escaped:
            escaped = False
            continue
        if char == "\\" and quote == '"':
            escaped = True
            continue
        if quote:
            if char == quote:
                quote = None
            continue
        if char in {'"', "'"}:
            quote = char
        elif char == "#" and (index == 0 or text[index - 1].isspace()):
            return text[:index].rstrip()
    return text.rstrip()


def _split_top(text: str, separator: str = ",") -> list[str]:
    parts: list[str] = []
    buffer: list[str] = []
    depth = 0
    quote: str | None = None
    escaped = False
    for char in text:
        if escaped:
            buffer.append(char)
            escaped = False
            continue
        if char == "\\" and quote == '"':
            buffer.append(char)
            escaped = True
            continue
        if quote:
            buffer.append(char)
            if char == quote:
                quote = None
            continue
        if char in {'"', "'"}:
            quote = char
            buffer.append(char)
        elif char in "[{(":
            depth += 1
            buffer.append(char)
        elif char in "]})":
            depth = max(0, depth - 1)
            buffer.append(char)
        elif char == separator and depth == 0:
            parts.append("".join(buffer).strip())
            buffer = []
        else:
            buffer.append(char)
    tail = "".join(buffer).strip()
    if tail or parts:
        parts.append(tail)
    return parts


def _parse_scalar(text: str) -> Any:
    value = text.strip()
    if value == "":
        return None
    if len(value) >= 2 and value[0] == value[-1] == '"':
        return (
            value[1:-1]
            .replace('\\"', '"')
            .replace("\\n", "\n")
            .replace("\\t", "\t")
            .replace("\\\\", "\\")
        )
    if len(value) >= 2 and value[0] == value[-1] == "'":
        return value[1:-1].replace("''", "'")
    if value.startswith("[") and value.endswith("]"):
        body = value[1:-1].strip()
        return [] if not body else [_parse_scalar(item) for item in _split_top(body) if item != ""]
    if value.startswith("{") and value.endswith("}"):
        result: dict[str, Any] = {}
        for pair in _split_top(value[1:-1].strip()):
            if ":" not in pair:
                continue
            key, item = pair.split(":", 1)
            result[key.strip().strip("\"'")] = _parse_scalar(item)
        return result
    lowered = value.lower()
    if lowered in {"true", "yes", "on"}:
        return True
    if lowered in {"false", "no", "off"}:
        return False
    if lowered in {"null", "~"}:
        return None
    if REFERENCE_RE.match(value):
        return {"$ref": value[1:]}
    if HEX_RE.match(value):
        return int(value, 16)
    if SCIENTIFIC_RE.match(value):
        return float(value)
    if INTEGER_RE.match(value):
        return int(value)
    if FLOAT_RE.match(value):
        return float(value)
    return value


def _extract(document: str) -> tuple[list[str], int, tuple[Diagnostic, ...], bool]:
    normalized = document.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    if not lines or lines[0].strip() != "---":
        return lines, 1, (Diagnostic("MISSING_DELIMITER", "Frontmatter must start with ---", 1),), False
    closing = None
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            closing = index
            break
    if closing is None:
        return lines[1:], 2, (Diagnostic("UNCLOSED_FRONTMATTER", "Frontmatter is missing a closing ---", len(lines)),), False
    return lines[1:closing], 2, (), True


class _Parser:
    def __init__(self, lines: list[str], first_line: int) -> None:
        self.lines = lines
        self.first_line = first_line
        self.index = 0
        self.diagnostics: list[Diagnostic] = []

    def line_no(self, index: int) -> int:
        return self.first_line + index

    def skip_ignorable(self) -> None:
        while self.index < len(self.lines) and _ignorable(self.lines[self.index]):
            self.index += 1

    def add(self, code: str, message: str, index: int | None = None) -> None:
        line = self.line_no(self.index if index is None else index)
        self.diagnostics.append(Diagnostic(code, message, line))

    def parse_block_scalar(self, marker: str, parent_indent: int) -> str:
        self.index += 1
        collected: list[str] = []
        base_indent: int | None = None
        while self.index < len(self.lines):
            raw = self.lines[self.index]
            if raw.strip() == "":
                collected.append("")
                self.index += 1
                continue
            current_indent = _indent(raw)
            if current_indent <= parent_indent:
                break
            if base_indent is None:
                base_indent = current_indent
            if current_indent < base_indent:
                break
            expanded = raw.expandtabs(2)
            collected.append(expanded[base_indent:])
            self.index += 1
        while collected and collected[-1] == "":
            collected.pop()
        if marker.startswith(">"):
            folded: list[str] = []
            for line in collected:
                if not folded:
                    folded.append(line)
                elif line == "":
                    folded.append("\n")
                elif folded[-1] == "\n":
                    folded.append(line)
                else:
                    folded[-1] = folded[-1] + " " + line
            return "".join(folded).strip()
        return "\n".join(collected)

    def parse_list(self, item_indent: int) -> list[Any]:
        items: list[Any] = []
        while self.index < len(self.lines):
            if _ignorable(self.lines[self.index]):
                self.index += 1
                continue
            raw = self.lines[self.index]
            current_indent = _indent(raw)
            content = _strip_comment(_content(raw))
            if current_indent < item_indent:
                break
            if current_indent > item_indent:
                self.add("UNEXPECTED_INDENT", "Unexpected indentation in block list")
                self.index += 1
                continue
            if not (content == "-" or content.startswith("- ")):
                break
            rest = content[1:].strip()
            item_index = self.index
            self.index += 1
            if rest == "":
                self.skip_ignorable()
                if self.index < len(self.lines) and _indent(self.lines[self.index]) > item_indent:
                    nested_indent = _indent(self.lines[self.index])
                    nested_content = _content(self.lines[self.index])
                    if nested_content.startswith("- ") or nested_content == "-":
                        value, _ = self.parse_list(nested_indent)
                    else:
                        value, _ = self.parse_mapping(nested_indent)
                    items.append(value)
                else:
                    items.append(None)
                continue
            key_match = KEY_RE.match(rest)
            if key_match and not rest.startswith(('"', "'", "[", "{")):
                entry: dict[str, Any] = {}
                key = key_match.group("key").strip("\"'")
                value_text = _strip_comment(key_match.group("rest")).strip()
                if value_text in {"|", ">"}:
                    entry[key] = self.parse_block_scalar(value_text, item_indent)
                elif value_text == "":
                    entry[key] = None
                else:
                    entry[key] = _parse_scalar(value_text)
                self.skip_ignorable()
                if self.index < len(self.lines) and _indent(self.lines[self.index]) > item_indent:
                    continuation, _ = self.parse_mapping(_indent(self.lines[self.index]))
                    if isinstance(continuation, dict):
                        entry.update(continuation)
                items.append(entry)
            else:
                items.append(_parse_scalar(rest))
            del item_index
        return items, self.index

    def parse_mapping(self, expected_indent: int) -> tuple[dict[str, Any], int]:
        result: dict[str, Any] = {}
        while self.index < len(self.lines):
            if _ignorable(self.lines[self.index]):
                self.index += 1
                continue
            raw = self.lines[self.index]
            current_indent = _indent(raw)
            if current_indent < expected_indent:
                break
            if current_indent > expected_indent:
                self.add("UNEXPECTED_INDENT", "Unexpected indentation in mapping")
                self.index += 1
                continue
            content = _strip_comment(_content(raw))
            if content == "-" or content.startswith("- "):
                break
            key_match = KEY_RE.match(content)
            if not key_match:
                self.add("MALFORMED_LINE", f"Malformed frontmatter line: {content}")
                self.index += 1
                continue
            key = key_match.group("key").strip("\"'")
            rest = _strip_comment(key_match.group("rest")).strip()
            if rest in {"|", ">"}:
                result[key] = self.parse_block_scalar(rest, expected_indent)
                continue
            self.index += 1
            if rest == "":
                self.skip_ignorable()
                if self.index < len(self.lines) and _indent(self.lines[self.index]) > expected_indent:
                    next_indent = _indent(self.lines[self.index])
                    next_content = _content(self.lines[self.index])
                    if next_content == "-" or next_content.startswith("- "):
                        value, _ = self.parse_list(next_indent)
                    else:
                        value, _ = self.parse_mapping(next_indent)
                else:
                    value = None
                result[key] = value
            else:
                if (rest.startswith("[") and not rest.endswith("]")) or (rest.startswith("{") and not rest.endswith("}")):
                    self.add("UNCLOSED_FLOW", "Unclosed flow collection", self.index - 1)
                result[key] = _parse_scalar(rest)
        return result, self.index


def parse_frontmatter(document: str) -> FrontmatterDocument:
    """Parse a frontmatter block and return data, fields, and diagnostics."""
    lines, start_line, pre_diagnostics, closed = _extract(document)
    if not closed and pre_diagnostics:
        return FrontmatterDocument({}, (), pre_diagnostics, False, start_line)
    parser = _Parser(lines, start_line)
    data, _ = parser.parse_mapping(0)
    fields: list[Field] = []
    line_lookup: dict[str, int] = {}
    all_lines = document.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    for key in data:
        for index, raw in enumerate(all_lines):
            match = KEY_RE.match(_content(raw)) if raw.strip() and not raw.strip().startswith("#") else None
            if match and match.group("key").strip("\"'") == key:
                line_lookup.setdefault(key, index + 1)
                break
    for key, value in data.items():
        fields.append(Field(key, value, line_lookup.get(key, start_line)))
    diagnostics = list(pre_diagnostics) + parser.diagnostics
    return FrontmatterDocument(data, tuple(fields), tuple(diagnostics), closed, start_line)


def parse(document: str) -> dict[str, Any]:
    """Parse frontmatter and return the data mapping."""
    return parse_frontmatter(document).data


def validate(document: str, strict: bool = True) -> ValidationResult:
    """Validate frontmatter delimiters, syntax, and standard MAM fields."""
    parsed = parse_frontmatter(document)
    diagnostics = list(parsed.diagnostics)
    fields_by_key = {item.key: item for item in parsed.fields}
    data = parsed.data
    for required in REQUIRED_FIELDS:
        if required not in data or data[required] in {None, ""}:
            diagnostics.append(Diagnostic("MISSING_REQUIRED_FIELD", f"Missing required frontmatter field: {required}", parsed.start_line))
    if "name" in fields_by_key and fields_by_key["name"].value not in {None, ""}:
        value = fields_by_key["name"].value
        if not isinstance(value, str) or not NAME_RE.match(value):
            diagnostics.append(Diagnostic("INVALID_NAME", f"Invalid frontmatter name: {value!r}", fields_by_key["name"].line))
    if "version" in fields_by_key and fields_by_key["version"].value not in {None, ""}:
        value = fields_by_key["version"].value
        if not isinstance(value, str) or not VERSION_RE.match(value):
            diagnostics.append(Diagnostic("INVALID_VERSION", f"Invalid frontmatter version: {value!r}", fields_by_key["version"].line))
    if "type" in fields_by_key and fields_by_key["type"].value not in {None, ""}:
        value = fields_by_key["type"].value
        if value not in MODULE_TYPES:
            diagnostics.append(Diagnostic("INVALID_TYPE", f"Invalid module type: {value!r}", fields_by_key["type"].line))
    if "license" in fields_by_key and fields_by_key["license"].value is not None:
        value = fields_by_key["license"].value
        if value not in VALID_LICENSES:
            diagnostics.append(Diagnostic("INVALID_LICENSE", f"Invalid license: {value!r}", fields_by_key["license"].line))
    if "tags" in fields_by_key and fields_by_key["tags"].value is not None:
        value = fields_by_key["tags"].value
        if not isinstance(value, list) or any(not isinstance(tag, str) or not TAG_RE.match(tag) for tag in value):
            diagnostics.append(Diagnostic("INVALID_TAGS", "Frontmatter tags must be a list of lowercase hyphenated strings", fields_by_key["tags"].line))
    for date_key in ("created", "updated", "deprecated"):
        if date_key in fields_by_key and fields_by_key[date_key].value is not None:
            value = fields_by_key[date_key].value
            if not isinstance(value, str) or not DATE_RE.match(value):
                diagnostics.append(Diagnostic("INVALID_DATE", f"Invalid {date_key} date: {value!r}", fields_by_key[date_key].line))
    if "runtime" in fields_by_key and fields_by_key["runtime"].value is not None:
        runtime = fields_by_key["runtime"].value
        line = fields_by_key["runtime"].line
        if isinstance(runtime, str):
            if strict and runtime not in RUNTIME_LANGUAGES:
                diagnostics.append(Diagnostic("INVALID_RUNTIME", f"Invalid runtime language: {runtime!r}", line))
        elif isinstance(runtime, dict):
            language = runtime.get("language")
            if strict and language is not None and language not in RUNTIME_LANGUAGES:
                diagnostics.append(Diagnostic("INVALID_RUNTIME", f"Invalid runtime language: {language!r}", line))
            version = runtime.get("version")
            if version is not None and (not isinstance(version, str) or not RUNTIME_VERSION_RE.match(version)):
                diagnostics.append(Diagnostic("INVALID_RUNTIME_VERSION", f"Invalid runtime version constraint: {version!r}", line))
        else:
            diagnostics.append(Diagnostic("INVALID_RUNTIME", "Frontmatter runtime must be a string or mapping", line))
    unique: list[Diagnostic] = []
    seen: set[tuple[str, str, int | None]] = set()
    for diagnostic in diagnostics:
        marker = (diagnostic.code, diagnostic.message, diagnostic.line)
        if marker not in seen:
            seen.add(marker)
            unique.append(diagnostic)
    messages = tuple(item.render() for item in unique)
    return ValidationResult(
        valid=not unique,
        data=data,
        fields=parsed.fields,
        errors=messages,
        diagnostics=tuple(unique),
        summary=summarize(document),
    )


def summarize(document: str) -> str:
    """Return a deterministic summary of frontmatter fields."""
    parsed = parse_frontmatter(document)
    data = parsed.data
    if not data:
        return "no frontmatter fields"
    keys = ", ".join(data.keys())
    runtime = data.get("runtime")
    runtime_label = runtime.get("language") if isinstance(runtime, dict) else runtime
    required = [key for key in REQUIRED_FIELDS if key in data and data[key] not in {None, ""}]
    required_state = "required fields complete" if len(required) == len(REQUIRED_FIELDS) else "required fields incomplete"
    parts = [f"{len(data)} field{'s' if len(data) != 1 else ''}: {keys}"]
    if runtime_label:
        parts.append(f"runtime: {runtime_label}")
    parts.append(required_state)
    if parsed.diagnostics:
        parts.append(f"{len(parsed.diagnostics)} syntax error{'s' if len(parsed.diagnostics) != 1 else ''}")
    return "; ".join(parts)
```

## Tests

### Input

```yaml
---
name: demo-module
version: 1.0.0
type: module
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [example, demo]
---
```

### Expected

```yaml
valid: true
runtime: python
name: demo-module
```

### Test Cases

```python
from __future__ import annotations


def test_parse_full_mapping():
    document = (
        "---\n"
        "id: demo\n"
        "name: demo-module\n"
        "version: 1.0.0\n"
        "type: module\n"
        "license: MIT\n"
        "runtime:\n"
        "  language: python\n"
        '  version: ">=3.12"\n'
        "tags: [example, demo]\n"
        "---\n"
    )
    parsed = parse_frontmatter(document)
    assert parsed.closed is True
    assert parsed.data["name"] == "demo-module"
    assert parsed.data["runtime"] == {"language": "python", "version": ">=3.12"}
    assert parsed.data["tags"] == ["example", "demo"]
    assert [item.key for item in parsed.fields] == [
        "id", "name", "version", "type", "license", "runtime", "tags"]


def test_parse_block_list_and_nested_object():
    document = (
        "---\n"
        "name: demo-module\n"
        "version: 1.0.0\n"
        "type: module\n"
        "dependencies:\n"
        "  - name: grammar-tokens\n"
        '    version: ">=2.0.0"\n'
        "  - name: grammar-agent\n"
        "permissions:\n"
        "  filesystem:\n"
        "    - read\n"
        "  network: internet\n"
        "---\n"
    )
    result = validate(document)
    assert result.valid is True
    assert result.data["dependencies"] == [
        {"name": "grammar-tokens", "version": ">=2.0.0"},
        {"name": "grammar-agent"},
    ]
    assert result.data["permissions"] == {"filesystem": ["read"], "network": "internet"}


def test_parse_multiline_literal_and_folded():
    literal = (
        "---\n"
        "name: demo-module\n"
        "version: 1.0.0\n"
        "type: module\n"
        "description: |\n"
        "  line one\n"
        "  line two\n"
        "notes: >\n"
        "  folded\n"
        "  text\n"
        "---\n"
    )
    result = validate(literal)
    assert result.valid is True
    assert result.data["description"] == "line one\nline two"
    assert result.data["notes"] == "folded text"


def test_parse_scalars_types_and_comments():
    document = (
        "---\n"
        "name: demo-module\n"
        "version: 1.0.0\n"
        "type: module\n"
        "count: 42\n"
        "ratio: 1.5\n"
        "hex: 0x10\n"
        "scientific: 1.2e3\n"
        "enabled: yes\n"
        "disabled: OFF\n"
        "missing: ~\n"
        "created: 2026-12-24\n"
        "anchor: *root\n"
        "object: {a: 1, b: \"two\"}\n"
        "# comment\n"
        "quoted: \"value with # hash\"\n"
        "---\n"
    )
    data = parse(document)
    assert data["count"] == 42
    assert data["ratio"] == 1.5
    assert data["hex"] == 16
    assert data["scientific"] == 1200.0
    assert data["enabled"] is True
    assert data["disabled"] is False
    assert data["missing"] is None
    assert data["created"] == "2026-12-24"
    assert data["anchor"] == {"$ref": "root"}
    assert data["object"] == {"a": 1, "b": "two"}
    assert data["quoted"] == "value with # hash"


def test_validate_missing_and_unclosed_delimiters():
    missing = validate("name: demo-module\nversion: 1.0.0\ntype: module\n")
    assert missing.valid is False
    assert any(item.code == "MISSING_DELIMITER" for item in missing.diagnostics)
    unclosed = validate("---\nname: demo-module\n")
    assert unclosed.valid is False
    assert any(item.code == "UNCLOSED_FRONTMATTER" for item in unclosed.diagnostics)


def test_validate_required_fields():
    result = validate("---\nname: demo-module\n---\n")
    codes = {item.code for item in result.diagnostics}
    assert "MISSING_REQUIRED_FIELD" in codes
    assert result.valid is False


def test_validate_standard_fields():
    document = (
        "---\n"
        "name: Bad_Name\n"
        "version: 1.0\n"
        "type: unknown\n"
        "license: Proprietary\n"
        "tags: [Upper, bad_tag]\n"
        "created: 24-12-2026\n"
        "runtime:\n"
        "  language: brainfuck\n"
        "  version: not-a-version\n"
        "---\n"
    )
    result = validate(document)
    codes = {item.code for item in result.diagnostics}
    assert "INVALID_NAME" in codes
    assert "INVALID_VERSION" in codes
    assert "INVALID_TYPE" in codes
    assert "INVALID_TAGS" in codes
    assert "INVALID_DATE" in codes
    assert "INVALID_RUNTIME" in codes
    assert "INVALID_RUNTIME_VERSION" in codes
    assert result.valid is False


def test_validate_license_and_relaxed_runtime():
    invalid = validate(
        "---\nname: demo-module\nversion: 1.0.0\ntype: module\nlicense: Unknown\n---\n"
    )
    assert any(item.code == "INVALID_LICENSE" for item in invalid.diagnostics)
    relaxed = validate(
        "---\nname: demo-module\nversion: 1.0.0\ntype: module\nruntime: custom-lang\n---\n",
        strict=False,
    )
    assert relaxed.valid is True


def test_parse_syntax_diagnostics():
    document = (
        "---\n"
        "name: demo-module\n"
        "bad line without colon\n"
        "tags: [a, b\n"
        "  bad_indent: value\n"
        "---\n"
    )
    parsed = parse_frontmatter(document)
    codes = {item.code for item in parsed.diagnostics}
    assert "MALFORMED_LINE" in codes
    assert "UNCLOSED_FLOW" in codes or "UNEXPECTED_INDENT" in codes


def test_summarize_and_empty():
    assert summarize("---\n---\n") == "no frontmatter fields"
    summary = summarize(
        "---\nname: demo-module\nversion: 1.0.0\ntype: module\nruntime:\n  language: python\n---\n"
    )
    assert summary.startswith("4 fields:")
    assert "runtime: python" in summary
    assert "required fields complete" in summary


if __name__ == "__main__":
    tests = sorted(
        (name, obj) for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, test in tests:
        test()
    print(f"{len(tests)} frontmatter tests passed")
```

## Examples

### Parse and Validate Frontmatter

```python
sample = (
    "---\n"
    "name: demo-module\n"
    "version: 1.0.0\n"
    "type: module\n"
    "license: MIT\n"
    "runtime:\n"
    "  language: python\n"
    '  version: ">=3.12"\n'
    "tags: [example, demo]\n"
    "---\n"
)
report = validate(sample)
result = {
    "valid": report.valid,
    "summary": report.summary,
    "runtime": report.data.get("runtime"),
    "tags": report.data.get("tags"),
}
print(report.summary)
```

### Expected Flow

```text
Document -> Extract Delimiters -> Parse Mappings and Lists -> Validate Fields -> Summarize -> Output
```

## Conformance

- Frontmatter starts and ends with a `---` delimiter line.
- Comments and blank lines are ignored outside multiline scalars.
- Keys are identifiers or quoted identifiers followed by a colon.
- Scalars parse strings, numbers, hexadecimal, scientific notation, booleans, nulls, dates, and references.
- Flow lists, block lists, inline objects, and nested mappings parse into Python values.
- Literal blocks preserve newlines and folded blocks join lines with spaces.
- Required fields are `name`, `version`, and `type`.
- Standard fields validate names, semver versions, module types, licenses, tags, dates, and runtimes.
- Missing or unclosed delimiters, malformed lines, and invalid fields produce deterministic diagnostics.
- Parsing and validation never raise for malformed input and perform no external side effects.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| missing opening delimiter | `MISSING_DELIMITER` | start the file with `---` |
| missing closing delimiter | `UNCLOSED_FRONTMATTER` | close the frontmatter with `---` |
| missing required field | `MISSING_REQUIRED_FIELD` | add `name`, `version`, and `type` |
| malformed line | `MALFORMED_LINE` | use `key: value` syntax |
| unexpected indentation | `UNEXPECTED_INDENT` | align nested keys consistently |
| unclosed flow collection | `UNCLOSED_FLOW` | close `[` with `]` or `{` with `}` |
| invalid name/version/type | `INVALID_NAME`, `INVALID_VERSION`, `INVALID_TYPE` | follow the documented field patterns |
| invalid license/tags/date | `INVALID_LICENSE`, `INVALID_TAGS`, `INVALID_DATE` | use documented SPDX, tag, and date forms |
| invalid runtime | `INVALID_RUNTIME`, `INVALID_RUNTIME_VERSION` | use a supported language and version constraint |

## Quick Reference

- Delimiters: `---` at the start and a matching `---` at the end.
- Required fields: `name`, `version`, `type`.
- Scalars: strings, integers, floats, hex, scientific, booleans, nulls, dates, references.
- Collections: flow lists, block lists, inline objects, nested mappings.
- Blocks: `|` literal and `>` folded.
- Entry points: `parse(document)`, `parse_frontmatter(document)`, `validate(document, strict=True)`, `summarize(document)`.

## Related Modules

- `grammar-metadata`
- `grammar-tokens`
- `grammar-section`
- `grammar-codeblock`

## References

- `spec/grammar/frontmatter-grammar.bnf`
- `spec/grammar/metadata-grammar.bnf`
- `spec/grammar/section-grammar.bnf`
- `spec/grammar/token-reference.md`
