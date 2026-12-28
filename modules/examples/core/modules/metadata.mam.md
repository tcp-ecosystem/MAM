---
# MAM Metadata
id: metadata
name: Metadata
version: 2.0.0
type: module

author: MAM Team

description: >
  Parses MAM frontmatter metadata into structured mappings, validates identity,
  versioning, runtime, tags, dependencies, capabilities, and permissions with
  structured diagnostics, and describes normalized metadata summaries.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - core
  - metadata

dependencies: []

capabilities:
  - parse
  - validate
  - describe

permissions:
  filesystem:
    - read
---

# Metadata

## Purpose

The Metadata core module owns the identity layer of a MAM document. It parses
the YAML-subset frontmatter block used by `.mam` and `.mam.md` files into plain
Python mappings and lists, validates every documented field with structured
diagnostics, and produces a normalized metadata summary that is independent of
formatting choices such as comments, quoting styles, or folded scalars.

The parser is deliberately strict and deterministic: it supports the metadata
constructs used across the MAM project (flat keys, single and double quoted
strings, folded `>` and literal `|` block scalars with chomping indicators,
nested mappings, block and flow lists, inline flow mappings, and comments) and
reports precise error codes for malformed input. It never performs filesystem
or network I/O, preserves unknown fields instead of dropping them, and never
uses wall-clock time, randomness, or environment state.

`validate()` never raises: syntax failures, missing required fields, invalid
types, bad version numbers, oversized descriptions, duplicate tags, malformed
dependencies, invalid capabilities, and unsupported permissions are all
returned as data so callers can aggregate diagnostics safely. `parse()` is
strict by default and raises `FrontmatterError` carrying the complete list of
structured diagnostics; `describe()` returns a stable human-readable string or
a normalized dictionary when called with `as_dict=True`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | MAM document with `---` frontmatter delimiters or a legacy bare frontmatter block |
| strict | boolean | No | In `parse()`, raise on syntax errors; in `validate()`, treat missing required fields as errors (default: true) |
| as_dict | boolean | No | In `describe()`, return the normalized summary mapping instead of a formatted string |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| parsed | object | Parsed frontmatter mapping with original key names and preserved unknown fields |
| valid | boolean | `true` when no error diagnostics were produced and all required fields are valid |
| missing | list | Required fields that are absent, null, or blank, in canonical order |
| errors | list | Structured error diagnostics with `code`, `severity`, `message`, `field`, and `line` |
| warnings | list | Structured warning diagnostics, including missing fields when `strict=false` |
| diagnostics | list | Combined error and warning diagnostics in deterministic discovery order |
| summary | object | Normalized metadata summary produced by `normalize_metadata()` |
| ok | boolean | In `ParseResult`, `true` when frontmatter extraction and parsing succeeded |
| data | object | Parsed mapping in a `ParseResult` |
| body | string | Markdown body following the closing frontmatter delimiter, or an empty string |
| had_delimiters | boolean | Whether the input used explicit `---` frontmatter delimiters |

## Capabilities

### parse

Extract the frontmatter block and parse it into Python dictionaries, lists,
strings, numbers, booleans, and nulls. Supports comments, quoted strings with
escapes, folded and literal block scalars, nested mappings, block sequences,
sequence items that are mappings, flow lists, and flow mappings. `parse()`
raises `FrontmatterError` when `strict=True`; `parse_frontmatter()` returns a
`ParseResult` with structured diagnostics instead of raising.

### validate

Parse and validate a complete metadata document. Reports missing mandatory
fields (`id`, `name`, `version`, `author`, `runtime`), invalid identifiers,
non-semver versions, oversized names, authors, or descriptions, invalid runtime
declarations, tag limits and duplicates, dependency shapes, capability names,
permission scopes and actions, and optional field types. Validation never
raises for caller input and preserves compatibility with the earlier
`parsed`, `valid`, and `missing` result keys.

### describe

Produce a deterministic summary of valid metadata. `describe()` returns a
single-line string containing the name, version, id, type, author, runtime,
and counts of tags, dependencies, and capabilities. With `as_dict=True` it
returns the normalized summary mapping including sorted tags, normalized
dependencies, capability list, permission map, and extra field names.

## Rules

- Frontmatter normally begins on the first line with `---` and ends with `---`
  or `...`; a bare YAML mapping without delimiters is accepted for legacy callers.
- Comments start with `#` only at the start of a line or after whitespace and
  outside quoted strings; `#` inside quotes is data.
- Duplicate mapping keys are errors and must not be silently overwritten in the
  diagnostic stream, even though a deterministic last-value-wins mapping is returned.
- Indentation must use spaces; tabs in indentation are rejected.
- Scalar typing follows YAML 1.2 core conventions for null, booleans, integers,
  and floats; quoted scalars are always strings and versions remain strings.
- `id` MUST match `^[a-z][a-z0-9-]{0,63}$` and MUST NOT contain consecutive hyphens.
- `version` MUST follow Semantic Versioning 2.0.0 (`MAJOR.MINOR.PATCH` with optional
  prerelease and build metadata).
- `name` and `author` MUST be non-empty strings of at most 128 characters.
- `runtime` MUST be a supported runtime name or a mapping with a supported
  `language` and an optional version constraint string.
- `description` MUST be a string of at most 500 characters with no control
  characters other than newline, carriage return, or tab.
- `tags` MUST contain at most 32 unique lowercase-compatible strings of at most
  32 characters each; uppercase tags produce a `TAG_NOT_LOWERCASE` warning.
- `dependencies` MUST be a list of package strings or mappings with `name` and
  optional `version` constraint; duplicate dependency names are errors.
- `capabilities` MUST contain unique lowercase snake_case or kebab-case names.
- `permissions` MUST be either a list of known permission scopes or a mapping
  from known scopes to allowed action strings or action lists.
- Unknown top-level fields MUST be preserved in `parsed` and listed in the
  normalized summary under `extra_fields`.
- Validation failures MUST be returned as structured diagnostics, never raised.
- Parsing, validation, and description MUST be pure, offline, and deterministic.

## Workflow

```mermaid
flowchart TD
    A[Document] --> B[Extract frontmatter block]
    B --> C{Delimited or bare mapping}
    C -->|extract error| X[Structured diagnostics]
    C -->|lines| D[Line parser]
    D --> E[Comments, scalars, blocks, collections]
    E --> F{Strict parse}
    F -->|failure| X
    F -->|mapping| G[Validate identity and fields]
    G --> H[Diagnostics and missing list]
    G --> I[Normalize summary]
    I --> J[Describe string or dictionary]
    X --> K[Validation result or FrontmatterError]
    H --> K
```

## Python

### Diagnostics and Models

```python
"""Deterministic MAM frontmatter metadata parser, validator, and describer."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
import re
from typing import Any

MANDATORY = ("id", "name", "version", "author", "runtime")
MAX_ID_LENGTH = 64
MAX_NAME_LENGTH = 128
MAX_AUTHOR_LENGTH = 128
MAX_DESCRIPTION_LENGTH = 500
MAX_LICENSE_LENGTH = 64
MAX_TAGS = 32
MAX_TAG_LENGTH = 32
MAX_DEPENDENCY_LENGTH = 128
MAX_CAPABILITY_LENGTH = 64

ALLOWED_RUNTIMES = (
    "python", "javascript", "typescript", "rust", "go", "shell", "mixed",
)
VALID_TYPES = (
    "module", "system", "workflow", "agent", "component", "plugin", "tool", "prompt",
)
PERMISSION_SCOPES: dict[str, tuple[str, ...]] = {
    "filesystem": ("read", "write", "execute"),
    "memory": ("local", "shared"),
    "network": ("local", "internet"),
    "environment": ("read", "write"),
    "exec": ("run",),
}
KNOWN_FIELDS = frozenset({
    "id", "name", "version", "type", "author", "description", "license",
    "runtime", "tags", "dependencies", "capabilities", "permissions",
    "repository", "mam_version",
})

ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
SEMVER_PATTERN = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$"
)
CAPABILITY_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$")
TAG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
LICENSE_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9.+-]{0,63}$")
KEY_PATTERN = re.compile(r"^[A-Za-z0-9_.-]+$")
DEPENDENCY_NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$")
CONSTRAINT_PATTERN = re.compile(
    r"^(?:===|==|!=|>=|<=|>|<|\^|~)?\s*"
    r"\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$"
)
RUNTIME_VERSION_PATTERN = CONSTRAINT_PATTERN
BLOCK_HEADER = re.compile(r"^([|>])([+-]?)([1-9]?)$")
INTEGER_PATTERN = re.compile(r"^[-+]?[0-9]+$")
FLOAT_PATTERN = re.compile(
    r"^[-+]?(?:[0-9]+\.[0-9]*|\.[0-9]+)(?:[eE][-+]?[0-9]+)?$"
)
UNSAFE_DESCRIPTION_CHARS = frozenset(
    chr(code) for code in range(32) if chr(code) not in "\n\r\t"
)


@dataclass(frozen=True)
class Diagnostic:
    """Structured parse or validation diagnostic."""

    code: str
    message: str
    severity: str = "error"
    field: str | None = None
    line: int | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return a deterministic JSON-compatible representation."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
            "line": self.line,
        }


class FrontmatterError(ValueError):
    """Raised when strict frontmatter parsing fails."""

    def __init__(self, diagnostics: tuple[Diagnostic, ...] | list[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        self.errors = tuple(item for item in self.diagnostics if item.severity == "error")
        summary = "; ".join(
            f"{item.code}: {item.message}"
            + (f" (line {item.line})" if item.line is not None else "")
            for item in (self.errors or self.diagnostics)
        )
        super().__init__(summary or "frontmatter parse failed")


@dataclass(frozen=True)
class ParseResult:
    """Result of extracting and parsing a MAM frontmatter block."""

    ok: bool
    data: dict[str, Any]
    diagnostics: tuple[Diagnostic, ...]
    body: str = ""
    had_delimiters: bool = False

    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        """Return only error diagnostics in discovery order."""
        return tuple(item for item in self.diagnostics if item.severity == "error")

    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        """Return only warning diagnostics in discovery order."""
        return tuple(item for item in self.diagnostics if item.severity == "warning")

    def as_dict(self) -> dict[str, Any]:
        """Return a JSON-compatible parse result."""
        return {
            "ok": self.ok,
            "data": self.data,
            "body": self.body,
            "had_delimiters": self.had_delimiters,
            "diagnostics": [item.as_dict() for item in self.diagnostics],
        }
```

### Frontmatter Extraction and Scalar Parsing

```python
def _extract_document(
    document: str,
) -> tuple[list[tuple[int, str]], str, bool, list[Diagnostic]]:
    """Split a MAM document into numbered frontmatter lines and body text."""
    diagnostics: list[Diagnostic] = []
    text = document.lstrip("\ufeff")
    lines = text.splitlines()
    if not lines:
        diagnostics.append(Diagnostic(
            "MISSING_FRONTMATTER", "document is empty", field="document", line=1,
        ))
        return [], "", False, diagnostics
    if lines[0].strip() == "---":
        closing: int | None = None
        for index in range(1, len(lines)):
            if lines[index].strip() in ("---", "..."):
                closing = index
                break
        if closing is None:
            diagnostics.append(Diagnostic(
                "FRONTMATTER_UNCLOSED",
                "frontmatter block is not closed by --- or ...",
                field="document",
                line=len(lines),
            ))
            return [], "", True, diagnostics
        block = [(index + 1, lines[index]) for index in range(1, closing)]
        body = "\n".join(lines[closing + 1:])
        return block, body, True, diagnostics
    first_content = next(
        (line for line in lines if line.strip() and not line.lstrip().startswith("#")),
        None,
    )
    if first_content is None or ":" not in first_content:
        diagnostics.append(Diagnostic(
            "MISSING_FRONTMATTER",
            "document must begin with a --- frontmatter block",
            field="document",
            line=1,
        ))
        return [], "", False, diagnostics
    block = [(index + 1, line) for index, line in enumerate(lines)]
    return block, "", False, diagnostics


def _strip_comment(text: str) -> str:
    """Remove an unquoted YAML comment from a single line."""
    quote: str | None = None
    escaped = False
    for index, char in enumerate(text):
        if quote == '"':
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                quote = None
        elif quote == "'":
            if char == "'":
                if index + 1 < len(text) and text[index + 1] == "'":
                    continue
                quote = None
        elif char in ('"', "'"):
            quote = char
        elif char == "#" and (index == 0 or text[index - 1].isspace()):
            return text[:index].rstrip()
    return text.rstrip()


def _plain_scalar(text: str) -> Any:
    """Convert an unquoted scalar using YAML 1.2 core conventions."""
    value = text.strip()
    if value in ("", "~", "null", "Null", "NULL"):
        return None
    if value in ("true", "True", "TRUE"):
        return True
    if value in ("false", "False", "FALSE"):
        return False
    if INTEGER_PATTERN.fullmatch(value):
        try:
            return int(value)
        except ValueError:
            return value
    if FLOAT_PATTERN.fullmatch(value):
        try:
            return float(value)
        except ValueError:
            return value
    return value


def _parse_double_quoted(
    text: str,
    lineno: int | None,
    diagnostics: list[Diagnostic],
    field: str | None,
) -> tuple[str | None, int | None]:
    """Parse a double quoted scalar at the start of text, returning value and end."""
    output: list[str] = []
    index = 1
    escapes = {
        '"': '"', "\\": "\\", "/": "/", "n": "\n", "t": "\t", "r": "\r",
        "b": "\b", "f": "\f", "0": "\0", " ": " ",
    }
    while index < len(text):
        char = text[index]
        if char == '"':
            return "".join(output), index + 1
        if char == "\\":
            index += 1
            if index >= len(text):
                diagnostics.append(Diagnostic(
                    "UNTERMINATED_STRING", "double quoted string ends with a backslash",
                    field=field, line=lineno,
                ))
                return None, None
            escape = text[index]
            if escape in escapes:
                output.append(escapes[escape])
            elif escape in ("x", "u", "U"):
                width = {"x": 2, "u": 4, "U": 8}[escape]
                digits = text[index + 1:index + 1 + width]
                if len(digits) != width or not re.fullmatch(
                    rf"[0-9A-Fa-f]{{{width}}}", digits
                ):
                    diagnostics.append(Diagnostic(
                        "INVALID_ESCAPE",
                        f"invalid \\{escape} escape sequence in double quoted string",
                        field=field, line=lineno,
                    ))
                    return None, None
                codepoint = int(digits, 16)
                if codepoint > 0x10FFFF or 0xD800 <= codepoint <= 0xDFFF:
                    diagnostics.append(Diagnostic(
                        "INVALID_ESCAPE",
                        f"invalid Unicode code point \\{escape}{digits}",
                        field=field, line=lineno,
                    ))
                    return None, None
                output.append(chr(codepoint))
                index += width
            else:
                diagnostics.append(Diagnostic(
                    "INVALID_ESCAPE",
                    f"unsupported escape sequence \\{escape}",
                    field=field, line=lineno,
                ))
                return None, None
        else:
            output.append(char)
        index += 1
    diagnostics.append(Diagnostic(
        "UNTERMINATED_STRING", "double quoted string is not terminated",
        field=field, line=lineno,
    ))
    return None, None


def _parse_single_quoted(
    text: str,
    lineno: int | None,
    diagnostics: list[Diagnostic],
    field: str | None,
) -> tuple[str | None, int | None]:
    """Parse a single quoted scalar at the start of text, returning value and end."""
    output: list[str] = []
    index = 1
    while index < len(text):
        char = text[index]
        if char == "'":
            if index + 1 < len(text) and text[index + 1] == "'":
                output.append("'")
                index += 2
                continue
            return "".join(output), index + 1
        output.append(char)
        index += 1
    diagnostics.append(Diagnostic(
        "UNTERMINATED_STRING", "single quoted string is not terminated",
        field=field, line=lineno,
    ))
    return None, None


def _parse_inline_value(
    text: str,
    lineno: int,
    field: str | None,
    diagnostics: list[Diagnostic],
) -> Any:
    """Parse a scalar or flow collection written on a single line."""
    value = text.strip()
    if not value:
        return None
    if value[0] == '"':
        parsed, end = _parse_double_quoted(value, lineno, diagnostics, field)
        if end is None:
            return None
        trailing = value[end:].strip()
        if trailing:
            diagnostics.append(Diagnostic(
                "TRAILING_CONTENT", f"unexpected content after quoted string: {trailing!r}",
                field=field, line=lineno,
            ))
        return parsed
    if value[0] == "'":
        parsed, end = _parse_single_quoted(value, lineno, diagnostics, field)
        if end is None:
            return None
        trailing = value[end:].strip()
        if trailing:
            diagnostics.append(Diagnostic(
                "TRAILING_CONTENT", f"unexpected content after quoted string: {trailing!r}",
                field=field, line=lineno,
            ))
        return parsed
    if value[0] in "[{":
        return _FlowParser(value, lineno, diagnostics, field).parse()
    if value[0] in "|>":
        diagnostics.append(Diagnostic(
            "INVALID_BLOCK_HEADER", f"invalid block scalar header: {value!r}",
            field=field, line=lineno,
        ))
        return None
    return _plain_scalar(value)


def _render_block_scalar(header: re.Match[str], raw_lines: list[tuple[int, str]]) -> str:
    """Render literal or folded block scalar content with chomping."""
    style = header.group(1)
    chomp = header.group(2)
    non_empty = [(lineno, raw) for lineno, raw in raw_lines if raw.strip() != ""]
    if not non_empty:
        return "\n" * len(raw_lines) if chomp == "+" else ""
    base_indent = min(len(raw) - len(raw.lstrip(" ")) for _, raw in non_empty)
    content = [
        "" if raw.strip() == "" else raw[base_indent:]
        for _, raw in raw_lines
    ]
    if style == "|":
        rendered = "\n".join(content)
    else:
        parts: list[str] = []
        paragraph: list[str] = []
        for line in content:
            if line == "":
                if paragraph:
                    parts.append(" ".join(paragraph))
                    paragraph = []
                parts.append("")
            elif line.startswith(" "):
                if paragraph:
                    parts.append(" ".join(paragraph))
                    paragraph = []
                parts.append(line)
            else:
                paragraph.append(line)
        if paragraph:
            parts.append(" ".join(paragraph))
        rendered = "\n".join(parts)
    stripped = rendered.rstrip("\n")
    if chomp == "-":
        return stripped
    if chomp == "+":
        return rendered + "\n"
    return stripped + ("\n" if stripped else "")
```

### Mapping, Sequence, and Flow Parsers

```python
def _looks_like_mapping_entry(content: str) -> bool:
    """Return True when a sequence item begins a key: value mapping entry."""
    if not content:
        return False
    if content[0] in ('"', "'"):
        quote = content[0]
        escaped = False
        index = 1
        while index < len(content):
            char = content[index]
            if quote == '"' and escaped:
                escaped = False
            elif quote == '"' and char == "\\":
                escaped = True
            elif char == quote:
                if quote == "'" and index + 1 < len(content) and content[index + 1] == "'":
                    index += 2
                    continue
                rest = content[index + 1:].lstrip()
                return rest.startswith(":") and (len(rest) == 1 or rest[1].isspace())
            index += 1
        return False
    for index, char in enumerate(content):
        if char == ":" and (index + 1 == len(content) or content[index + 1].isspace()):
            return bool(content[:index].strip())
    return False


def _split_mapping_entry(
    content: str,
    lineno: int,
    diagnostics: list[Diagnostic],
) -> tuple[str, str] | None:
    """Split a mapping line into a key and a raw value expression."""
    if not content:
        return None
    if content[0] in ('"', "'"):
        if content[0] == '"':
            key, end = _parse_double_quoted(content, lineno, diagnostics, None)
        else:
            key, end = _parse_single_quoted(content, lineno, diagnostics, None)
        if end is None or not isinstance(key, str):
            return None
        rest = content[end:].lstrip()
        if not rest.startswith(":"):
            return None
        after = rest[1:]
        if after and not after[0].isspace():
            return None
        return key, after.strip()
    index = 0
    while True:
        index = content.find(":", index)
        if index == -1:
            return None
        if index + 1 == len(content) or content[index + 1].isspace():
            key = content[:index].strip()
            if not key or not KEY_PATTERN.fullmatch(key):
                return None
            return key, content[index + 1:].strip()
        index += 1


class _FlowParser:
    """Strict recursive parser for inline YAML flow lists and mappings."""

    def __init__(
        self,
        text: str,
        lineno: int,
        diagnostics: list[Diagnostic],
        field: str | None,
    ) -> None:
        self.text = text
        self.lineno = lineno
        self.diagnostics = diagnostics
        self.field = field
        self.pos = 0

    def _diag(self, code: str, message: str) -> None:
        self.diagnostics.append(Diagnostic(
            code=code, message=message, field=self.field, line=self.lineno,
        ))

    def _skip_ws(self) -> None:
        while self.pos < len(self.text) and self.text[self.pos] in " \t":
            self.pos += 1

    def parse(self) -> Any:
        """Parse the complete flow expression and reject trailing text."""
        self._skip_ws()
        if self.pos >= len(self.text):
            self._diag("EMPTY_FLOW_VALUE", "expected a flow collection value")
            return None
        value = self._parse_value()
        self._skip_ws()
        if self.pos < len(self.text):
            self._diag("TRAILING_CONTENT", f"unexpected trailing content {self.text[self.pos:]!r}")
        return value

    def _parse_value(self, *, key: bool = False) -> Any:
        self._skip_ws()
        if self.pos >= len(self.text):
            self._diag("UNEXPECTED_END", "unexpected end of flow collection")
            return None
        char = self.text[self.pos]
        if char == "[":
            return self._parse_list()
        if char == "{":
            return self._parse_map()
        if char in ('"', "'"):
            parser = _parse_double_quoted if char == '"' else _parse_single_quoted
            value, end = parser(self.text[self.pos:], self.lineno, self.diagnostics, self.field)
            if end is None:
                self.pos = len(self.text)
                return None
            self.pos += end
            return value
        start = self.pos
        stops = ",]}" if not key else ",]}:"
        while self.pos < len(self.text) and self.text[self.pos] not in stops:
            self.pos += 1
        raw = self.text[start:self.pos].strip()
        if not raw:
            self._diag("EMPTY_FLOW_VALUE", "flow item must not be empty")
            return None
        if key:
            return raw
        return _plain_scalar(raw)

    def _parse_list(self) -> list[Any]:
        self.pos += 1
        items: list[Any] = []
        self._skip_ws()
        if self.pos < len(self.text) and self.text[self.pos] == "]":
            self.pos += 1
            return items
        while True:
            self._skip_ws()
            if self.pos >= len(self.text):
                self._diag("UNCLOSED_FLOW_LIST", "flow list is missing closing ]")
                return items
            if self.text[self.pos] == ",":
                self._diag("EMPTY_FLOW_ITEM", "flow list contains an empty item")
                self.pos += 1
                continue
            items.append(self._parse_value())
            self._skip_ws()
            if self.pos >= len(self.text):
                self._diag("UNCLOSED_FLOW_LIST", "flow list is missing closing ]")
                return items
            char = self.text[self.pos]
            if char == ",":
                self.pos += 1
                self._skip_ws()
                if self.pos < len(self.text) and self.text[self.pos] == "]":
                    self.pos += 1
                    return items
                continue
            if char == "]":
                self.pos += 1
                return items
            self._diag("INVALID_FLOW_SEPARATOR", f"expected ',' or ']' in flow list, got {char!r}")
            self.pos += 1

    def _parse_map(self) -> dict[str, Any]:
        self.pos += 1
        result: dict[str, Any] = {}
        self._skip_ws()
        if self.pos < len(self.text) and self.text[self.pos] == "}":
            self.pos += 1
            return result
        while True:
            self._skip_ws()
            if self.pos >= len(self.text):
                self._diag("UNCLOSED_FLOW_MAP", "flow mapping is missing closing }")
                return result
            if self.text[self.pos] == ",":
                self._diag("EMPTY_FLOW_ITEM", "flow mapping contains an empty item")
                self.pos += 1
                continue
            key = self._parse_value(key=True)
            self._skip_ws()
            if self.pos >= len(self.text):
                self._diag("UNCLOSED_FLOW_MAP", "flow mapping is missing closing }")
                return result
            if self.text[self.pos] != ":":
                self._diag("MISSING_FLOW_COLON", "flow mapping key must be followed by ':'")
                while self.pos < len(self.text) and self.text[self.pos] not in ",}":
                    self.pos += 1
                if self.pos < len(self.text) and self.text[self.pos] == ",":
                    self.pos += 1
                    continue
                if self.pos < len(self.text) and self.text[self.pos] == "}":
                    self.pos += 1
                return result
            self.pos += 1
            value = self._parse_value()
            if not isinstance(key, str) or not key:
                self._diag("INVALID_FLOW_KEY", "flow mapping keys must be non-empty strings")
            else:
                if key in result:
                    self._diag("DUPLICATE_KEY", f"duplicate key {key!r}")
                result[key] = value
            self._skip_ws()
            if self.pos >= len(self.text):
                self._diag("UNCLOSED_FLOW_MAP", "flow mapping is missing closing }")
                return result
            char = self.text[self.pos]
            if char == ",":
                self.pos += 1
                self._skip_ws()
                if self.pos < len(self.text) and self.text[self.pos] == "}":
                    self.pos += 1
                    return result
                continue
            if char == "}":
                self.pos += 1
                return result
            self._diag("INVALID_FLOW_SEPARATOR", f"expected ',' or '}}' in flow mapping, got {char!r}")
            self.pos += 1


class _FrontmatterParser:
    """Indentation aware parser for the MAM frontmatter YAML subset."""

    def __init__(self, lines: list[tuple[int, str]], diagnostics: list[Diagnostic]) -> None:
        self.lines = list(lines)
        self.pos = 0
        self.diagnostics = diagnostics

    def _diag(
        self,
        code: str,
        message: str,
        field: str | None = None,
        line: int | None = None,
        severity: str = "error",
    ) -> None:
        self.diagnostics.append(Diagnostic(
            code=code, message=message, severity=severity, field=field, line=line,
        ))

    def _skip(self) -> None:
        while self.pos < len(self.lines):
            stripped = self.lines[self.pos][1].strip()
            if not stripped or stripped.startswith("#"):
                self.pos += 1
            else:
                break

    def _indent(self, raw: str, lineno: int) -> int:
        count = 0
        for char in raw:
            if char == " ":
                count += 1
            elif char == "\t":
                self._diag("TAB_INDENTATION", "tabs are not allowed for indentation", line=lineno)
                return count
            else:
                break
        return count

    @staticmethod
    def _is_sequence_line(content: str) -> bool:
        return content == "-" or content.startswith("- ")

    def parse(self) -> dict[str, Any]:
        """Parse the full line list as a single top-level mapping."""
        self._skip()
        if self.pos >= len(self.lines):
            return {}
        lineno, raw = self.lines[self.pos]
        indent = self._indent(raw, lineno)
        if indent != 0:
            self._diag(
                "TOP_LEVEL_INDENTATION",
                "top-level frontmatter keys must start at column 0",
                line=lineno,
            )
        if self._is_sequence_line(raw.strip()):
            self._diag("TOP_LEVEL_NOT_MAPPING", "frontmatter root must be a mapping", line=lineno)
            return {}
        data = self._parse_mapping(indent)
        self._skip()
        if self.pos < len(self.lines):
            extra_line, extra_raw = self.lines[self.pos]
            self._diag(
                "UNEXPECTED_CONTENT",
                f"unexpected content: {extra_raw.strip()!r}",
                line=extra_line,
            )
            self.pos += 1
        return data

    def _parse_node(self, indent: int) -> Any:
        self._skip()
        if self.pos >= len(self.lines):
            return None
        raw = self.lines[self.pos][1]
        if self._is_sequence_line(raw.strip()):
            return self._parse_sequence(indent)
        return self._parse_mapping(indent)

    def _read_block_lines(self, parent_indent: int) -> list[tuple[int, str]]:
        raw_lines: list[tuple[int, str]] = []
        while self.pos < len(self.lines):
            lineno, raw = self.lines[self.pos]
            if raw.strip() == "":
                raw_lines.append((lineno, ""))
                self.pos += 1
                continue
            indent = self._indent(raw, lineno)
            if indent <= parent_indent:
                break
            raw_lines.append((lineno, raw))
            self.pos += 1
        return raw_lines

    def _parse_value_after_colon(
        self,
        rest: str,
        parent_indent: int,
        lineno: int,
        field: str,
    ) -> Any:
        if not rest:
            self.pos += 1
            self._skip()
            if self.pos < len(self.lines):
                next_line, next_raw = self.lines[self.pos]
                next_indent = self._indent(next_raw, next_line)
                if next_indent > parent_indent:
                    return self._parse_node(next_indent)
            return None
        header = BLOCK_HEADER.fullmatch(rest)
        if header:
            self.pos += 1
            return _render_block_scalar(header, self._read_block_lines(parent_indent))
        if rest[0] in "|>":
            self._diag(
                "INVALID_BLOCK_HEADER", f"invalid block scalar header: {rest!r}",
                field=field, line=lineno,
            )
            self.pos += 1
            return None
        self.pos += 1
        return _parse_inline_value(rest, lineno, field, self.diagnostics)

    def _parse_mapping(self, indent: int) -> dict[str, Any]:
        result: dict[str, Any] = {}
        while True:
            self._skip()
            if self.pos >= len(self.lines):
                break
            lineno, raw = self.lines[self.pos]
            current_indent = self._indent(raw, lineno)
            if current_indent < indent:
                break
            if current_indent > indent:
                self._diag(
                    "UNEXPECTED_INDENTATION", "unexpected indentation in mapping", line=lineno,
                )
                self.pos += 1
                continue
            stripped = raw.strip()
            if self._is_sequence_line(stripped):
                self._diag(
                    "MIXED_COLLECTION",
                    "mapping cannot contain a sequence at the same indentation",
                    line=lineno,
                )
                self.pos += 1
                continue
            clean = _strip_comment(stripped)
            if not clean:
                self.pos += 1
                continue
            split = _split_mapping_entry(clean, lineno, self.diagnostics)
            if split is None:
                self._diag(
                    "INVALID_MAPPING_ENTRY",
                    f"expected a 'key: value' mapping entry, got {clean!r}",
                    line=lineno,
                )
                self.pos += 1
                continue
            key, rest = split
            if key in result:
                self._diag("DUPLICATE_KEY", f"duplicate key {key!r}", field=key, line=lineno)
            result[key] = self._parse_value_after_colon(rest, indent, lineno, key)
        return result

    def _parse_sequence(self, indent: int) -> list[Any]:
        items: list[Any] = []
        while True:
            self._skip()
            if self.pos >= len(self.lines):
                break
            lineno, raw = self.lines[self.pos]
            current_indent = self._indent(raw, lineno)
            if current_indent < indent:
                break
            if current_indent > indent:
                self._diag(
                    "UNEXPECTED_INDENTATION", "unexpected indentation in sequence", line=lineno,
                )
                self.pos += 1
                continue
            stripped = raw.strip()
            if not self._is_sequence_line(stripped):
                break
            after_dash = stripped[1:]
            item_content = after_dash.strip()
            if not item_content:
                self.pos += 1
                self._skip()
                if self.pos < len(self.lines):
                    next_line, next_raw = self.lines[self.pos]
                    next_indent = self._indent(next_raw, next_line)
                    if next_indent > indent:
                        items.append(self._parse_node(next_indent))
                    else:
                        items.append(None)
                else:
                    items.append(None)
                continue
            clean_item = _strip_comment(item_content)
            if _looks_like_mapping_entry(clean_item):
                dash_index = len(raw) - len(raw.lstrip(" "))
                mutated = raw[:dash_index] + " " + raw[dash_index + 1:]
                self.lines[self.pos] = (lineno, mutated)
                map_indent = len(mutated) - len(mutated.lstrip(" "))
                items.append(self._parse_mapping(map_indent))
                continue
            header = BLOCK_HEADER.fullmatch(clean_item)
            if header:
                self.pos += 1
                items.append(_render_block_scalar(header, self._read_block_lines(indent)))
                continue
            self.pos += 1
            items.append(_parse_inline_value(clean_item, lineno, None, self.diagnostics))
        return items
```

### Public Parser API

```python
def parse_frontmatter(document: Any) -> ParseResult:
    """Extract and parse frontmatter, returning structured diagnostics without raising."""
    diagnostics: list[Diagnostic] = []
    if not isinstance(document, str):
        diagnostics.append(Diagnostic(
            "INVALID_DOCUMENT_TYPE",
            f"document must be a string, got {type(document).__name__}",
            field="document",
        ))
        return ParseResult(False, {}, tuple(diagnostics))
    lines, body, had_delimiters, extraction = _extract_document(document)
    diagnostics.extend(extraction)
    fatal = {"FRONTMATTER_UNCLOSED", "MISSING_FRONTMATTER"}
    if any(item.code in fatal for item in extraction):
        return ParseResult(False, {}, tuple(diagnostics), body, had_delimiters)
    parser = _FrontmatterParser(lines, diagnostics)
    data = parser.parse()
    errors = [item for item in diagnostics if item.severity == "error"]
    return ParseResult(
        ok=not errors,
        data=data if isinstance(data, dict) else {},
        diagnostics=tuple(diagnostics),
        body=body,
        had_delimiters=had_delimiters,
    )


def parse(document: str, *, strict: bool = True) -> dict[str, Any]:
    """Parse MAM frontmatter into a mapping, raising FrontmatterError when strict."""
    result = parse_frontmatter(document)
    if strict and not result.ok:
        raise FrontmatterError(result.errors)
    return result.data
```

### Metadata Validation

```python
def _is_blank(value: Any) -> bool:
    """Return True for None or whitespace-only strings."""
    return value is None or (isinstance(value, str) and not value.strip())


def _validate_runtime(
    value: Any, diagnostics: list[Diagnostic]
) -> None:
    if isinstance(value, str):
        if value.strip() not in ALLOWED_RUNTIMES:
            diagnostics.append(Diagnostic(
                "INVALID_RUNTIME",
                f"runtime must be one of: {', '.join(ALLOWED_RUNTIMES)}",
                field="runtime",
            ))
        return
    if isinstance(value, Mapping):
        language = value.get("language")
        if not isinstance(language, str) or not language.strip():
            diagnostics.append(Diagnostic(
                "INVALID_RUNTIME_LANGUAGE",
                "runtime.language must be a non-empty string",
                field="runtime.language",
            ))
        elif language.strip() not in ALLOWED_RUNTIMES:
            diagnostics.append(Diagnostic(
                "INVALID_RUNTIME",
                f"runtime.language must be one of: {', '.join(ALLOWED_RUNTIMES)}",
                field="runtime.language",
            ))
        version = value.get("version")
        if version is not None:
            if not isinstance(version, str) or not version.strip():
                diagnostics.append(Diagnostic(
                    "INVALID_RUNTIME_VERSION",
                    "runtime.version must be a non-empty version constraint string",
                    field="runtime.version",
                ))
            elif not CONSTRAINT_PATTERN.fullmatch(version.strip()):
                diagnostics.append(Diagnostic(
                    "INVALID_RUNTIME_VERSION",
                    f"runtime.version is not a valid constraint: {version!r}",
                    field="runtime.version",
                ))
        return
    diagnostics.append(Diagnostic(
        "INVALID_RUNTIME_TYPE",
        f"runtime must be a string or mapping, got {type(value).__name__}",
        field="runtime",
    ))


def _validate_tags(value: Any, diagnostics: list[Diagnostic]) -> None:
    if not isinstance(value, list):
        diagnostics.append(Diagnostic(
            "INVALID_TAGS_TYPE",
            f"tags must be a list, got {type(value).__name__}",
            field="tags",
        ))
        return
    if len(value) > MAX_TAGS:
        diagnostics.append(Diagnostic(
            "TOO_MANY_TAGS", f"tags must contain at most {MAX_TAGS} entries", field="tags",
        ))
    seen: set[str] = set()
    for index, tag in enumerate(value):
        path = f"tags[{index}]"
        if not isinstance(tag, str):
            diagnostics.append(Diagnostic(
                "INVALID_TAG_TYPE",
                f"tag must be a string, got {type(tag).__name__}",
                field=path,
            ))
            continue
        cleaned = tag.strip()
        if not cleaned:
            diagnostics.append(Diagnostic("EMPTY_TAG", "tag must not be empty", field=path))
            continue
        if len(cleaned) > MAX_TAG_LENGTH:
            diagnostics.append(Diagnostic(
                "TAG_TOO_LONG",
                f"tag {cleaned!r} exceeds {MAX_TAG_LENGTH} characters",
                field=path,
            ))
        if cleaned in seen:
            diagnostics.append(Diagnostic(
                "DUPLICATE_TAG", f"tag {cleaned!r} is duplicated", field=path,
            ))
        seen.add(cleaned)
        if TAG_PATTERN.fullmatch(cleaned):
            continue
        if TAG_PATTERN.fullmatch(cleaned.lower()):
            diagnostics.append(Diagnostic(
                "TAG_NOT_LOWERCASE",
                f"tag {cleaned!r} should be lowercase",
                severity="warning",
                field=path,
            ))
        else:
            diagnostics.append(Diagnostic(
                "INVALID_TAG",
                f"tag {cleaned!r} contains unsupported characters",
                field=path,
            ))


def _validate_dependencies(value: Any, diagnostics: list[Diagnostic]) -> None:
    if not isinstance(value, list):
        diagnostics.append(Diagnostic(
            "INVALID_DEPENDENCIES_TYPE",
            f"dependencies must be a list, got {type(value).__name__}",
            field="dependencies",
        ))
        return
    seen: set[str] = set()
    for index, entry in enumerate(value):
        path = f"dependencies[{index}]"
        name: str | None = None
        if isinstance(entry, str):
            text = entry.strip()
            if not text:
                diagnostics.append(Diagnostic(
                    "EMPTY_DEPENDENCY", "dependency string must not be empty", field=path,
                ))
                continue
            if len(text) > MAX_DEPENDENCY_LENGTH:
                diagnostics.append(Diagnostic(
                    "DEPENDENCY_TOO_LONG",
                    f"dependency string exceeds {MAX_DEPENDENCY_LENGTH} characters",
                    field=path,
                ))
            if any(char in UNSAFE_DESCRIPTION_CHARS for char in text):
                diagnostics.append(Diagnostic(
                    "INVALID_DEPENDENCY",
                    "dependency string must not contain control characters",
                    field=path,
                ))
            name = text.split()[0]
        elif isinstance(entry, Mapping):
            raw_name = entry.get("name")
            if not isinstance(raw_name, str) or not raw_name.strip():
                diagnostics.append(Diagnostic(
                    "INVALID_DEPENDENCY_NAME",
                    "dependency mapping requires a non-empty string name",
                    field=f"{path}.name",
                ))
            else:
                name = raw_name.strip()
                if not DEPENDENCY_NAME_PATTERN.fullmatch(name):
                    diagnostics.append(Diagnostic(
                        "INVALID_DEPENDENCY_NAME",
                        f"dependency name {name!r} is not valid",
                        field=f"{path}.name",
                    ))
            constraint = entry.get("version")
            if constraint is not None:
                if not isinstance(constraint, str) or not constraint.strip():
                    diagnostics.append(Diagnostic(
                        "INVALID_DEPENDENCY_VERSION",
                        "dependency version must be a non-empty string",
                        field=f"{path}.version",
                    ))
                elif not CONSTRAINT_PATTERN.fullmatch(constraint.strip()):
                    diagnostics.append(Diagnostic(
                        "INVALID_DEPENDENCY_VERSION",
                        f"dependency version constraint is invalid: {constraint!r}",
                        field=f"{path}.version",
                    ))
            extras = sorted(str(key) for key in entry if key not in ("name", "version"))
            if extras:
                diagnostics.append(Diagnostic(
                    "UNKNOWN_DEPENDENCY_FIELD",
                    f"unsupported dependency fields: {', '.join(extras)}",
                    field=path,
                ))
        else:
            diagnostics.append(Diagnostic(
                "INVALID_DEPENDENCY_TYPE",
                f"dependency entry must be a string or mapping, got {type(entry).__name__}",
                field=path,
            ))
            continue
        if name:
            if name in seen:
                diagnostics.append(Diagnostic(
                    "DUPLICATE_DEPENDENCY", f"dependency {name!r} is duplicated", field=path,
                ))
            seen.add(name)


def _validate_capabilities(value: Any, diagnostics: list[Diagnostic]) -> None:
    if not isinstance(value, list):
        diagnostics.append(Diagnostic(
            "INVALID_CAPABILITIES_TYPE",
            f"capabilities must be a list, got {type(value).__name__}",
            field="capabilities",
        ))
        return
    seen: set[str] = set()
    for index, capability in enumerate(value):
        path = f"capabilities[{index}]"
        if not isinstance(capability, str) or not capability.strip():
            diagnostics.append(Diagnostic(
                "INVALID_CAPABILITY",
                "capability must be a non-empty string",
                field=path,
            ))
            continue
        cleaned = capability.strip()
        if len(cleaned) > MAX_CAPABILITY_LENGTH:
            diagnostics.append(Diagnostic(
                "CAPABILITY_TOO_LONG",
                f"capability {cleaned!r} exceeds {MAX_CAPABILITY_LENGTH} characters",
                field=path,
            ))
        if not CAPABILITY_PATTERN.fullmatch(cleaned):
            diagnostics.append(Diagnostic(
                "INVALID_CAPABILITY",
                f"capability {cleaned!r} must be lowercase snake_case or kebab-case",
                field=path,
            ))
        if cleaned in seen:
            diagnostics.append(Diagnostic(
                "DUPLICATE_CAPABILITY",
                f"capability {cleaned!r} is duplicated",
                field=path,
            ))
        seen.add(cleaned)


def _validate_permissions(value: Any, diagnostics: list[Diagnostic]) -> None:
    if isinstance(value, list):
        seen: set[str] = set()
        for index, item in enumerate(value):
            path = f"permissions[{index}]"
            if not isinstance(item, str) or item.strip() not in PERMISSION_SCOPES:
                diagnostics.append(Diagnostic(
                    "INVALID_PERMISSION",
                    f"permission must be one of: {', '.join(sorted(PERMISSION_SCOPES))}",
                    field=path,
                ))
                continue
            scope = item.strip()
            if scope in seen:
                diagnostics.append(Diagnostic(
                    "DUPLICATE_PERMISSION", f"permission {scope!r} is duplicated", field=path,
                ))
            seen.add(scope)
        return
    if isinstance(value, Mapping):
        for raw_scope, raw_actions in value.items():
            scope = raw_scope.strip() if isinstance(raw_scope, str) else str(raw_scope)
            path = f"permissions.{scope}"
            if not isinstance(raw_scope, str) or scope not in PERMISSION_SCOPES:
                diagnostics.append(Diagnostic(
                    "INVALID_PERMISSION_SCOPE",
                    f"unknown permission scope {scope!r}",
                    field=path,
                ))
                continue
            allowed_actions = PERMISSION_SCOPES[scope]
            if isinstance(raw_actions, str):
                actions = [raw_actions]
            elif isinstance(raw_actions, list):
                actions = raw_actions
            else:
                diagnostics.append(Diagnostic(
                    "INVALID_PERMISSIONS_TYPE",
                    f"permission actions for {scope!r} must be a string or list",
                    field=path,
                ))
                continue
            seen_actions: set[str] = set()
            for act_index, action in enumerate(actions):
                act_path = f"{path}[{act_index}]"
                if not isinstance(action, str) or action.strip() not in allowed_actions:
                    diagnostics.append(Diagnostic(
                        "INVALID_PERMISSION_ACTION",
                        f"action for {scope!r} must be one of: {', '.join(allowed_actions)}",
                        field=act_path,
                    ))
                    continue
                action_name = action.strip()
                if action_name in seen_actions:
                    diagnostics.append(Diagnostic(
                        "DUPLICATE_PERMISSION",
                        f"permission action {scope}.{action_name} is duplicated",
                        field=act_path,
                    ))
                seen_actions.add(action_name)
        return
    diagnostics.append(Diagnostic(
        "INVALID_PERMISSIONS_TYPE",
        f"permissions must be a list or mapping, got {type(value).__name__}",
        field="permissions",
    ))


def validate(document: Any, *, strict: bool = True) -> dict[str, Any]:
    """Validate MAM frontmatter metadata and return structured diagnostics."""
    diagnostics: list[Diagnostic] = []
    parsed: dict[str, Any] = {}
    if not isinstance(document, str):
        diagnostics.append(Diagnostic(
            "INVALID_DOCUMENT_TYPE",
            f"document must be a string, got {type(document).__name__}",
            field="document",
        ))
    else:
        result = parse_frontmatter(document)
        diagnostics.extend(result.diagnostics)
        parsed = dict(result.data) if isinstance(result.data, dict) else {}
    missing = [
        field for field in MANDATORY
        if field not in parsed or _is_blank(parsed.get(field))
    ]
    for field in missing:
        diagnostics.append(Diagnostic(
            "MISSING_FIELD",
            f"required field {field!r} is missing or empty",
            severity="error" if strict else "warning",
            field=field,
        ))
    if "id" not in missing:
        value = parsed.get("id")
        if not isinstance(value, str):
            diagnostics.append(Diagnostic(
                "INVALID_ID_TYPE",
                f"id must be a string, got {type(value).__name__}",
                field="id",
            ))
        else:
            cleaned = value.strip()
            if not ID_PATTERN.fullmatch(cleaned) or "--" in cleaned:
                diagnostics.append(Diagnostic(
                    "INVALID_ID",
                    "id must match ^[a-z][a-z0-9-]{0,63}$ without consecutive hyphens",
                    field="id",
                ))
    if "name" not in missing:
        value = parsed.get("name")
        if not isinstance(value, str):
            diagnostics.append(Diagnostic(
                "INVALID_NAME_TYPE",
                f"name must be a string, got {type(value).__name__}",
                field="name",
            ))
        elif len(value.strip()) > MAX_NAME_LENGTH:
            diagnostics.append(Diagnostic(
                "NAME_TOO_LONG",
                f"name must be at most {MAX_NAME_LENGTH} characters",
                field="name",
            ))
    if "author" not in missing:
        value = parsed.get("author")
        if not isinstance(value, str):
            diagnostics.append(Diagnostic(
                "INVALID_AUTHOR_TYPE",
                f"author must be a string, got {type(value).__name__}",
                field="author",
            ))
        elif len(value.strip()) > MAX_AUTHOR_LENGTH:
            diagnostics.append(Diagnostic(
                "AUTHOR_TOO_LONG",
                f"author must be at most {MAX_AUTHOR_LENGTH} characters",
                field="author",
            ))
    if "version" not in missing:
        value = parsed.get("version")
        if not isinstance(value, str):
            diagnostics.append(Diagnostic(
                "INVALID_VERSION_TYPE",
                f"version must be a string, got {type(value).__name__}",
                field="version",
            ))
        elif not SEMVER_PATTERN.fullmatch(value.strip()):
            diagnostics.append(Diagnostic(
                "INVALID_VERSION",
                f"version {value!r} must follow Semantic Versioning 2.0.0",
                field="version",
            ))
    if "runtime" not in missing:
        _validate_runtime(parsed.get("runtime"), diagnostics)
    if "type" in parsed and not _is_blank(parsed.get("type")):
        value = parsed.get("type")
        if not isinstance(value, str) or value.strip() not in VALID_TYPES:
            diagnostics.append(Diagnostic(
                "INVALID_TYPE",
                f"type must be one of: {', '.join(VALID_TYPES)}",
                field="type",
            ))
    if "description" in parsed and parsed.get("description") is not None:
        value = parsed.get("description")
        if not isinstance(value, str):
            diagnostics.append(Diagnostic(
                "INVALID_DESCRIPTION_TYPE",
                f"description must be a string, got {type(value).__name__}",
                field="description",
            ))
        else:
            cleaned = value.strip()
            if len(cleaned) > MAX_DESCRIPTION_LENGTH:
                diagnostics.append(Diagnostic(
                    "DESCRIPTION_TOO_LONG",
                    f"description must be at most {MAX_DESCRIPTION_LENGTH} characters",
                    field="description",
                ))
            if any(char in UNSAFE_DESCRIPTION_CHARS for char in value):
                diagnostics.append(Diagnostic(
                    "INVALID_DESCRIPTION",
                    "description must not contain control characters",
                    field="description",
                ))
    if "license" in parsed and parsed.get("license") is not None:
        value = parsed.get("license")
        if not isinstance(value, str) or not LICENSE_PATTERN.fullmatch(value.strip()):
            diagnostics.append(Diagnostic(
                "INVALID_LICENSE",
                "license must be a valid SPDX-style identifier string",
                field="license",
            ))
    if "tags" in parsed and parsed.get("tags") is not None:
        _validate_tags(parsed.get("tags"), diagnostics)
    if "dependencies" in parsed and parsed.get("dependencies") is not None:
        _validate_dependencies(parsed.get("dependencies"), diagnostics)
    if "capabilities" in parsed and parsed.get("capabilities") is not None:
        _validate_capabilities(parsed.get("capabilities"), diagnostics)
    if "permissions" in parsed and parsed.get("permissions") is not None:
        _validate_permissions(parsed.get("permissions"), diagnostics)
    if "mam_version" in parsed and parsed.get("mam_version") is not None:
        value = parsed.get("mam_version")
        if not isinstance(value, str) or not SEMVER_PATTERN.fullmatch(value.strip()):
            diagnostics.append(Diagnostic(
                "INVALID_MAM_VERSION",
                "mam_version must be a Semantic Versioning string",
                field="mam_version",
            ))
    if "repository" in parsed and parsed.get("repository") is not None:
        value = parsed.get("repository")
        if not isinstance(value, str) or not value.strip():
            diagnostics.append(Diagnostic(
                "INVALID_REPOSITORY",
                "repository must be a non-empty string",
                field="repository",
            ))
    errors = [item for item in diagnostics if item.severity == "error"]
    warnings = [item for item in diagnostics if item.severity == "warning"]
    summary = normalize_metadata(parsed)
    return {
        "parsed": parsed,
        "valid": not errors,
        "missing": missing,
        "strict": strict,
        "errors": [item.as_dict() for item in errors],
        "warnings": [item.as_dict() for item in warnings],
        "diagnostics": [item.as_dict() for item in diagnostics],
        "error_codes": sorted({item.code for item in errors}),
        "warning_codes": sorted({item.code for item in warnings}),
        "summary": summary,
    }
```

### Normalization and Description

```python
def _normalize_runtime(value: Any) -> dict[str, str]:
    if isinstance(value, Mapping):
        language = value.get("language", "")
        version = value.get("version", "")
        return {
            "language": language.strip() if isinstance(language, str) else "",
            "version": version.strip() if isinstance(version, str) else "",
        }
    if isinstance(value, str):
        return {"language": value.strip(), "version": ""}
    return {"language": "", "version": ""}


def _normalize_dependencies(value: Any) -> list[dict[str, str | None]]:
    entries: list[dict[str, str | None]] = []
    if not isinstance(value, list):
        return entries
    for item in value:
        if isinstance(item, str):
            text = item.strip()
            if not text:
                continue
            parts = text.split(None, 1)
            entries.append({
                "name": parts[0],
                "constraint": parts[1].strip() if len(parts) > 1 else None,
            })
        elif isinstance(item, Mapping):
            name = item.get("name", "")
            constraint = item.get("version")
            entries.append({
                "name": name.strip() if isinstance(name, str) else "",
                "constraint": constraint.strip() if isinstance(constraint, str) else None,
            })
    return sorted(entries, key=lambda entry: (entry["name"] or "", entry["constraint"] or ""))


def _normalize_permissions(value: Any) -> dict[str, list[str]]:
    if isinstance(value, Mapping):
        result: dict[str, list[str]] = {}
        for raw_scope, raw_actions in value.items():
            if not isinstance(raw_scope, str) or not raw_scope.strip():
                continue
            actions = raw_actions if isinstance(raw_actions, list) else [raw_actions]
            cleaned = sorted({
                action.strip()
                for action in actions
                if isinstance(action, str) and action.strip()
            })
            result[raw_scope.strip()] = cleaned
        return dict(sorted(result.items()))
    if isinstance(value, list):
        scopes = sorted({
            item.strip()
            for item in value
            if isinstance(item, str) and item.strip()
        })
        return {scope: [] for scope in scopes}
    return {}


def normalize_metadata(data: Mapping[str, Any]) -> dict[str, Any]:
    """Return a canonical metadata summary independent of formatting choices."""
    if not isinstance(data, Mapping):
        data = {}

    def text(key: str, default: str = "") -> str:
        value = data.get(key, default)
        if value is None:
            return default
        return value.strip() if isinstance(value, str) else str(value)

    raw_description = data.get("description", "")
    description = (
        " ".join(raw_description.split())
        if isinstance(raw_description, str)
        else ""
    )
    raw_tags = data.get("tags")
    tags = sorted({
        item.strip()
        for item in raw_tags
        if isinstance(item, str) and item.strip()
    }) if isinstance(raw_tags, list) else []
    raw_caps = data.get("capabilities")
    capabilities = sorted({
        item.strip()
        for item in raw_caps
        if isinstance(item, str) and item.strip()
    }) if isinstance(raw_caps, list) else []
    extra_fields = sorted(
        str(key) for key in data
        if not isinstance(key, str) or key not in KNOWN_FIELDS
    )
    return {
        "id": text("id"),
        "name": text("name"),
        "version": text("version"),
        "type": text("type", "module") or "module",
        "author": text("author"),
        "description": description,
        "license": text("license", "MIT") or "MIT",
        "runtime": _normalize_runtime(data.get("runtime")),
        "tags": tags,
        "dependencies": _normalize_dependencies(data.get("dependencies")),
        "capabilities": capabilities,
        "permissions": _normalize_permissions(data.get("permissions")),
        "repository": text("repository"),
        "mam_version": text("mam_version", "1.0.0") or "1.0.0",
        "extra_fields": extra_fields,
    }


def describe(document: Any, *, as_dict: bool = False) -> str | dict[str, Any]:
    """Describe valid frontmatter metadata as a stable string or summary mapping."""
    result = parse_frontmatter(document)
    if not result.ok:
        raise FrontmatterError(result.errors)
    summary = normalize_metadata(result.data)
    if as_dict:
        return summary
    runtime = summary["runtime"]
    runtime_text = runtime["language"] or "unknown"
    if runtime["version"]:
        runtime_text = f"{runtime_text} {runtime['version']}"
    name = summary["name"] or "Unnamed"
    version = summary["version"] or "?"
    details = ", ".join([
        f"id={summary['id'] or '?'}",
        f"type={summary['type']}",
        f"author={summary['author'] or 'unknown'}",
        f"runtime={runtime_text}",
        f"tags={len(summary['tags'])}",
        f"dependencies={len(summary['dependencies'])}",
        f"capabilities={len(summary['capabilities'])}",
    ])
    return f"{name} v{version} ({details})"
```

## Tests

### Input

```yaml
document: |
  ---
  id: hello
  name: Hello
  version: 2.0.0
  author: MAM Team
  runtime: python
  ---
```

### Expected

```yaml
valid: true
missing: []
```

```python
VALID_DOCUMENT = """---
# MAM Metadata
id: metadata
name: Metadata
version: 2.0.0
type: module
author: MAM Team
description: >
  Parses MAM frontmatter metadata into structured mappings,
  validates fields, and describes summaries.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - core
  - metadata
dependencies: []
capabilities:
  - parse
  - validate
  - describe
permissions:
  filesystem:
    - read
---
# Metadata

Body text.
"""


def test_parse_flat_and_quoted_values():
    doc = (
        "---\n"
        "id: demo\n"
        "name: \"Demo: Module\"\n"
        "version: '2.0.0'\n"
        "author: 'Ada ''Lovelace'' <ada@example.com>'\n"
        "runtime: python\n"
        "quoted_hash: \"value # not a comment\"\n"
        "plain_hash: C#\n"
        "---\n"
    )
    data = parse(doc)
    assert data["id"] == "demo"
    assert data["name"] == "Demo: Module"
    assert data["version"] == "2.0.0"
    assert data["author"] == "Ada 'Lovelace' <ada@example.com>"
    assert data["quoted_hash"] == "value # not a comment"
    assert data["plain_hash"] == "C#"


def test_parse_scalar_types_and_comments():
    doc = (
        "---\n"
        "count: 42 # trailing comment\n"
        "ratio: 2.5\n"
        "enabled: true\n"
        "disabled: false\n"
        "nothing: null\n"
        "version: 2.0.0\n"
        "---\n"
    )
    data = parse(doc)
    assert data["count"] == 42
    assert data["ratio"] == 2.5
    assert data["enabled"] is True
    assert data["disabled"] is False
    assert data["nothing"] is None
    assert data["version"] == "2.0.0"


def test_parse_nested_mappings_and_lists():
    data = parse(VALID_DOCUMENT)
    assert data["runtime"] == {"language": "python", "version": ">=3.12"}
    assert data["tags"] == ["core", "metadata"]
    assert data["permissions"] == {"filesystem": ["read"]}
    assert data["capabilities"] == ["parse", "validate", "describe"]
    assert data["dependencies"] == []


def test_parse_list_of_mappings_and_flow_collections():
    doc = (
        "---\n"
        "dependencies:\n"
        "  - name: metadata\n"
        "    version: \">=1.0.0\"\n"
        "  - name: workflow\n"
        "    version: \">=2.0.0\"\n"
        "capabilities: [parse, validate, describe]\n"
        "permissions: {filesystem: [read], memory: local}\n"
        "tags: []\n"
        "---\n"
    )
    data = parse(doc)
    assert data["dependencies"] == [
        {"name": "metadata", "version": ">=1.0.0"},
        {"name": "workflow", "version": ">=2.0.0"},
    ]
    assert data["capabilities"] == ["parse", "validate", "describe"]
    assert data["permissions"] == {"filesystem": ["read"], "memory": "local"}
    assert data["tags"] == []


def test_parse_block_scalars_and_chomping():
    doc = (
        "---\n"
        "folded: >\n"
        "  first line\n"
        "  second line\n"
        "\n"
        "  second paragraph\n"
        "literal: |\n"
        "  line one\n"
        "  line two\n"
        "stripped: |-\n"
        "  no trailing newline\n"
        "kept: |+\n"
        "  keep trailing\n"
        "\n"
        "---\n"
    )
    data = parse(doc)
    assert data["folded"] == "first line second line\n\nsecond paragraph\n"
    assert data["literal"] == "line one\nline two\n"
    assert data["stripped"] == "no trailing newline"
    assert data["kept"] == "keep trailing\n\n"


def test_parse_double_quote_escapes_and_unicode():
    doc = (
        "---\n"
        "escaped: \"line\\nnext\\t\\\"quoted\\\" \\u00e9\"\n"
        "---\n"
    )
    data = parse(doc)
    assert data["escaped"] == "line\nnext\t\"quoted\" é"


def test_parse_frontmatter_result_and_body():
    result = parse_frontmatter(VALID_DOCUMENT)
    assert result.ok is True
    assert result.had_delimiters is True
    assert result.body.startswith("# Metadata")
    assert result.errors == ()
    assert result.as_dict()["data"]["id"] == "metadata"


def test_parse_legacy_bare_mapping():
    data = parse("id: hello\nname: Hello\nversion: 2.0.0\nauthor: MAM Team\nruntime: python")
    assert data["id"] == "hello"


def test_parse_reports_structured_errors():
    cases = (
        ("---\nid: a\nid: b\n---\n", "DUPLICATE_KEY"),
        ("---\nid: a\n\tname: b\n---\n", "TAB_INDENTATION"),
        ("---\nid: \"unterminated\n---\n", "UNTERMINATED_STRING"),
        ("---\nid: \"bad\\q\"\n---\n", "INVALID_ESCAPE"),
        ("---\nid: a\nname: b\n  version: 1.0.0\n---\n", "UNEXPECTED_INDENTATION"),
        ("---\nid a\n---\n", "INVALID_MAPPING_ENTRY"),
        ("---\ntags: [a, b\n---\n", "UNCLOSED_FLOW_LIST"),
        ("---\ndeps: {name: a, name: b}\n---\n", "DUPLICATE_KEY"),
    )
    for document, code in cases:
        try:
            parse(document)
        except FrontmatterError as exc:
            codes = {item.code for item in exc.diagnostics}
            assert code in codes, (code, codes)
        else:
            raise AssertionError(f"expected FrontmatterError with {code}")


def test_parse_missing_and_unclosed_frontmatter():
    for document, code in (
        ("", "MISSING_FRONTMATTER"),
        ("# just a heading\nno mapping here\n", "MISSING_FRONTMATTER"),
        ("---\nid: a\n", "FRONTMATTER_UNCLOSED"),
    ):
        result = parse_frontmatter(document)
        assert result.ok is False
        assert code in {item.code for item in result.errors}


def test_parse_strict_false_returns_partial_data():
    data = parse("---\nid: a\nname: \"bad\\q\"\n---\n", strict=False)
    assert data["id"] == "a"


def test_validate_valid_document():
    result = validate(VALID_DOCUMENT)
    assert result["valid"] is True
    assert result["missing"] == []
    assert result["errors"] == []
    assert result["parsed"]["id"] == "metadata"
    assert result["summary"]["runtime"] == {"language": "python", "version": ">=3.12"}


def test_validate_legacy_result_keys():
    result = validate("name: A")
    assert result["valid"] is False
    assert result["missing"] == ["id", "version", "author", "runtime"]
    codes = {item["code"] for item in result["errors"]}
    assert "MISSING_FIELD" in codes


def test_validate_invalid_identity_and_semver():
    doc = (
        "---\n"
        "id: Bad--Id\n"
        "name: \"x\"\n"
        "version: \"2.0\"\n"
        "author: MAM Team\n"
        "runtime: cobol\n"
        "---\n"
    )
    result = validate(doc)
    assert result["valid"] is False
    codes = {item["code"] for item in result["errors"]}
    assert {"INVALID_ID", "INVALID_VERSION", "INVALID_RUNTIME"} <= codes


def test_validate_semver_variants():
    for version in ("0.0.1", "1.2.3", "2.0.0-alpha.1", "2.0.0+build.5"):
        doc = f"---\nid: demo\nname: Demo\nversion: {version}\nauthor: A\nruntime: python\n---\n"
        assert validate(doc)["valid"] is True, version
    for version in ("1.0", "1.0.0.0", "01.2.3", "v1.0.0", "1.2.x"):
        doc = f"---\nid: demo\nname: Demo\nversion: \"{version}\"\nauthor: A\nruntime: python\n---\n"
        result = validate(doc)
        assert result["valid"] is False, version
        assert "INVALID_VERSION" in result["error_codes"]


def test_validate_description_bounds_and_controls():
    base = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n"
    ok = validate(base + "description: " + ("x" * MAX_DESCRIPTION_LENGTH) + "\n---\n")
    assert ok["valid"] is True
    too_long = validate(base + "description: " + ("x" * (MAX_DESCRIPTION_LENGTH + 1)) + "\n---\n")
    assert too_long["valid"] is False
    assert "DESCRIPTION_TOO_LONG" in too_long["error_codes"]
    control = validate(base + "description: \"bad\\u0007value\"\n---\n")
    assert "INVALID_DESCRIPTION" in control["error_codes"]


def test_validate_name_author_and_id_bounds():
    long_name = "N" * 129
    doc = (
        f"---\nid: demo\nname: {long_name}\nversion: 2.0.0\n"
        f"author: {'A' * 129}\nruntime: python\n---\n"
    )
    result = validate(doc)
    assert {"NAME_TOO_LONG", "AUTHOR_TOO_LONG"} <= set(result["error_codes"])
    for bad_id in ("demo--x", "1demo", "Demo", "a" * 65):
        doc = f"---\nid: {bad_id}\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n---\n"
        assert validate(doc)["valid"] is False, bad_id


def test_validate_runtime_shapes():
    base = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\n"
    ok_map = validate(base + "runtime:\n  language: python\n  version: \">=3.12\"\n---\n")
    assert ok_map["valid"] is True
    missing_lang = validate(base + "runtime:\n  version: \">=3.12\"\n---\n")
    assert "INVALID_RUNTIME_LANGUAGE" in missing_lang["error_codes"]
    bad_version = validate(base + "runtime:\n  language: python\n  version: latest\n---\n")
    assert "INVALID_RUNTIME_VERSION" in bad_version["error_codes"]
    bad_type = validate(base + "runtime: 42\n---\n")
    assert "INVALID_RUNTIME_TYPE" in bad_type["error_codes"]


def test_validate_tags_limits_and_duplicates():
    base = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n"
    too_many = ", ".join(f"t{index}" for index in range(33))
    result = validate(base + f"tags: [{too_many}]\n---\n")
    assert "TOO_MANY_TAGS" in result["error_codes"]
    dup = validate(base + "tags: [core, core]\n---\n")
    assert "DUPLICATE_TAG" in dup["error_codes"]
    upper = validate(base + "tags: [Core]\n---\n")
    assert upper["valid"] is True
    assert "TAG_NOT_LOWERCASE" in upper["warning_codes"]
    bad_type = validate(base + "tags: core\n---\n")
    assert "INVALID_TAGS_TYPE" in bad_type["error_codes"]


def test_validate_dependencies_shapes_and_duplicates():
    base = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n"
    ok = validate(
        base
        + "dependencies:\n"
        + "  - metadata\n"
        + "  - name: configuration\n"
        + "    version: \">=1.0.0\"\n"
        + "---\n"
    )
    assert ok["valid"] is True
    dup = validate(base + "dependencies:\n  - metadata\n  - name: metadata\n---\n")
    assert "DUPLICATE_DEPENDENCY" in dup["error_codes"]
    bad_version = validate(base + "dependencies:\n  - name: metadata\n    version: banana\n---\n")
    assert "INVALID_DEPENDENCY_VERSION" in bad_version["error_codes"]
    bad_type = validate(base + "dependencies: metadata\n---\n")
    assert "INVALID_DEPENDENCIES_TYPE" in bad_type["error_codes"]
    extra = validate(base + "dependencies:\n  - name: metadata\n    source: hub\n---\n")
    assert "UNKNOWN_DEPENDENCY_FIELD" in extra["error_codes"]


def test_validate_capabilities_and_permissions():
    base = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n"
    dup = validate(base + "capabilities: [parse, parse]\n---\n")
    assert "DUPLICATE_CAPABILITY" in dup["error_codes"]
    invalid = validate(base + "capabilities: [Parse!]\n---\n")
    assert "INVALID_CAPABILITY" in invalid["error_codes"]
    list_perm = validate(base + "permissions: [network, filesystem]\n---\n")
    assert list_perm["valid"] is True
    mapping_perm = validate(base + "permissions:\n  filesystem: [read, write]\n  memory: local\n---\n")
    assert mapping_perm["valid"] is True
    unknown_scope = validate(base + "permissions:\n  kernel: [read]\n---\n")
    assert "INVALID_PERMISSION_SCOPE" in unknown_scope["error_codes"]
    unknown_action = validate(base + "permissions:\n  filesystem: [delete]\n---\n")
    assert "INVALID_PERMISSION_ACTION" in unknown_action["error_codes"]


def test_validate_strict_false_turns_missing_into_warning():
    result = validate("---\nname: Demo\n---\n", strict=False)
    assert result["strict"] is False
    assert result["missing"] == ["id", "version", "author", "runtime"]
    assert "MISSING_FIELD" in result["warning_codes"]
    assert result["valid"] is True


def test_validate_non_string_never_raises():
    for value in (None, 42, [], {}, b"bytes"):
        result = validate(value)
        assert result["valid"] is False
        assert "INVALID_DOCUMENT_TYPE" in result["error_codes"]


def test_validate_preserves_unknown_fields():
    doc = (
        "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\n"
        "runtime: python\nx_custom: kept\n---\n"
    )
    result = validate(doc)
    assert result["valid"] is True
    assert result["parsed"]["x_custom"] == "kept"
    assert result["summary"]["extra_fields"] == ["x_custom"]


def test_describe_string_and_summary():
    text = describe(VALID_DOCUMENT)
    assert text.startswith("Metadata v2.0.0 (")
    assert "id=metadata" in text
    assert "runtime=python >=3.12" in text
    assert "capabilities=3" in text
    summary = describe(VALID_DOCUMENT, as_dict=True)
    assert summary["id"] == "metadata"
    assert summary["tags"] == ["core", "metadata"]
    assert summary["capabilities"] == ["describe", "parse", "validate"]
    assert summary["permissions"] == {"filesystem": ["read"]}
    assert summary["description"] == (
        "Parses MAM frontmatter metadata into structured mappings, "
        "validates fields, and describes summaries."
    )


def test_describe_raises_on_invalid_syntax():
    try:
        describe("---\nid: \"broken\n---\n")
    except FrontmatterError as exc:
        assert any(item.code == "UNTERMINATED_STRING" for item in exc.errors)
    else:
        raise AssertionError("describe must raise FrontmatterError")


def test_describe_normalizes_dependencies_and_permissions():
    doc = (
        "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: A\nruntime: python\n"
        "dependencies:\n"
        "  - workflow\n"
        "  - name: metadata\n"
        "    version: \">=1.0.0\"\n"
        "permissions: [network, filesystem]\n"
        "---\n"
    )
    summary = describe(doc, as_dict=True)
    assert summary["dependencies"] == [
        {"name": "metadata", "constraint": ">=1.0.0"},
        {"name": "workflow", "constraint": None},
    ]
    assert summary["permissions"] == {"filesystem": [], "network": []}


def test_deterministic_repeated_calls():
    assert parse(VALID_DOCUMENT) == parse(VALID_DOCUMENT)
    assert validate(VALID_DOCUMENT) == validate(VALID_DOCUMENT)
    assert describe(VALID_DOCUMENT) == describe(VALID_DOCUMENT)
    assert parse(VALID_DOCUMENT)["id"] == "metadata"
```

## Examples

### Parse and Validate a Core Module

```python
document = """---
id: metadata
name: Metadata
version: 2.0.0
author: MAM Team
runtime:
  language: python
  version: ">=3.12"
tags:
  - core
  - metadata
capabilities: [parse, validate, describe]
permissions:
  filesystem: [read]
---
# Metadata
"""
result = validate(document)
print(result["valid"], result["missing"])
print(result["summary"]["capabilities"])
```

### Describe Normalized Metadata

```python
print(describe(document))
summary = describe(document, as_dict=True)
print(summary["id"], summary["version"], summary["runtime"])
```

### Report Structured Parse Errors

```python
broken = "---\nid: demo\nid: duplicate\nname: \"unterminated\n---\n"
report = validate(broken)
print(report["valid"])
for diagnostic in report["errors"]:
    print(diagnostic["code"], diagnostic["field"], diagnostic["line"])
```

### Folded Description and Dependency Mapping

```python
sample = """---
id: worker
name: Worker
version: 1.4.0
author: MAM Team
description: >
  Runs deterministic jobs
  without network access.
runtime: python
dependencies:
  - name: metadata
    version: ">=2.0.0"
---
"""
print(parse(sample)["description"])
print(validate(sample)["valid"])
```

## Conformance

- [ ] Frontmatter preserves id `metadata`, name `Metadata`, version `2.0.0`, type
  `module`, author, license, runtime, tags, empty dependencies, capabilities
  `parse`, `validate`, `describe`, and filesystem read permission.
- [ ] `parse` handles flat keys, single and double quoted strings, escapes,
  comments, folded and literal scalars with chomping, nested mappings, block
  lists, mapping list items, flow lists, and flow mappings.
- [ ] `parse` raises `FrontmatterError` with structured diagnostics in strict
  mode and returns partial data in non-strict mode.
- [ ] `parse_frontmatter` never raises for caller input and reports body text
  and delimiter metadata.
- [ ] `validate` never raises, preserves `parsed`, `valid`, and `missing`, and
  validates identity, semver, runtime, description bounds, tags, dependencies,
  capabilities, permissions, and optional fields.
- [ ] `describe` returns a deterministic string or the normalized summary via
  `as_dict=True` and raises `FrontmatterError` for invalid syntax.
- [ ] Unknown fields are preserved in parsed output and reported in
  `extra_fields`.
- [ ] All Python tests pass when code fences execute in document order.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Missing or unclosed frontmatter | `MISSING_FRONTMATTER`, `FRONTMATTER_UNCLOSED` | Wrap metadata with `---` delimiters and close the block |
| Duplicate or malformed mapping key | `DUPLICATE_KEY`, `INVALID_MAPPING_ENTRY` | Keep keys unique and use `key: value` syntax |
| Tab or unexpected indentation | `TAB_INDENTATION`, `UNEXPECTED_INDENTATION` | Indent nested blocks with spaces only |
| Unterminated or invalid quoted string | `UNTERMINATED_STRING`, `INVALID_ESCAPE` | Close quotes and use supported escapes |
| Malformed flow collection | `UNCLOSED_FLOW_LIST`, `INVALID_FLOW_SEPARATOR`, `MISSING_FLOW_COLON` | Close brackets and separate items with commas |
| Invalid block scalar header | `INVALID_BLOCK_HEADER` | Use a literal or folded header with an optional chomping indicator |
| Missing required field | `MISSING_FIELD` (warning when `strict=false`) | Provide `id`, `name`, `version`, `author`, and `runtime` |
| Invalid id or version | `INVALID_ID`, `INVALID_VERSION` | Use lowercase hyphenated ids and SemVer 2.0.0 versions |
| Oversized name, author, or description | `NAME_TOO_LONG`, `AUTHOR_TOO_LONG`, `DESCRIPTION_TOO_LONG` | Shorten the value to the documented limit |
| Bad tag list | `TOO_MANY_TAGS`, `DUPLICATE_TAG`, `INVALID_TAG` | Use at most 32 unique lowercase-compatible tags |
| Bad dependency entry | `INVALID_DEPENDENCY_VERSION`, `DUPLICATE_DEPENDENCY`, `UNKNOWN_DEPENDENCY_FIELD` | Use supported string or `name`/`version` mapping entries |
| Bad capability or permission | `INVALID_CAPABILITY`, `DUPLICATE_CAPABILITY`, `INVALID_PERMISSION_SCOPE` | Use unique lowercase capabilities and supported permission scopes/actions |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Parse strict frontmatter | `parse(document, strict=True)` |
| Parse with structured result | `parse_frontmatter(document)` |
| Validate metadata | `validate(document, strict=True)` |
| Normalize parsed metadata | `normalize_metadata(data)` |
| Describe metadata | `describe(document, as_dict=False)` |
| Required fields | `MANDATORY` |
| Description limit | `MAX_DESCRIPTION_LENGTH` (500) |
| Version pattern | `SEMVER_PATTERN` |
| Permission scopes | `PERMISSION_SCOPES` |
| Parse diagnostic type | `Diagnostic`, `FrontmatterError`, `ParseResult` |

## Related Modules

- [Configuration](./configuration.mam) consumes validated runtime and defaults
  metadata when merging configuration layers.
- [Module](./module.mam) exposes the module contract whose identity fields are
  validated by this module.
- [Workflow](./workflow.mam) uses declared capabilities and dependencies as
  part of workflow composition.
- [Core System](../system.mam) composes this module with configuration, module,
  and workflow into the end-to-end core anatomy lifecycle.
- [Hello World](../../basic/modules/hello.mam) demonstrates the same structured
  diagnostic style in a basic example module.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Metadata Section Specification](../../../../spec/sections/metadata.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Core Anatomy README](../README.md)
