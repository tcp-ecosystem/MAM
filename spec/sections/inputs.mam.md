---
# MAM Metadata
id: section-inputs
name: Inputs Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Inputs section of the MAM source format. The section defines
  the expected input parameters of a module using a table format that names
  each parameter, its type, whether it is required, and its purpose.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - inputs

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

# Inputs Section

## Purpose

Extract, validate, normalize, and document the Inputs section that declares a module's runtime
parameter contract. Supports Markdown tables, union types, nested dot notation, bullet shorthand,
and structured schema entries.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing an Inputs section |
| inputs | list | No | Input definitions to validate directly |
| entries | list | No | Structured schema entries to validate directly |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| inputs | list | Extracted input specifications with name, type, required flag, and metadata |
| valid | bool | True when parse and validation diagnostics contain no errors |
| errors | list | Error diagnostics with stable codes, messages, and line numbers |
| warnings | list | Warning diagnostics for shorthand or ambiguous declarations |
| normalized | list | Canonically ordered and cleaned input specifications |
| document | string | Deterministic Markdown documentation fragment |

## Capabilities

### validate

Checks table structure, required columns, row widths, parameter names, union and scalar types,
Yes/No required flags, unique names, descriptions, defaults, reserved words, and structured
schema entry constraints.

### extract

Parses the Inputs section outside fenced code, handles multiple tables, unescaped union-type pipes, escaped cell pipes, bullet shorthand, and JSON or TOML structured schema blocks.

### document

Renders extracted inputs as a parameter table with optional defaults and constraints, deterministic ordering, and escaped Markdown cell content.

## Rules

- The section MUST use the exact heading `## Inputs` and appear at most once.
- Tables MUST include the columns Name, Type, Required, and Description.
- Optional columns MAY include Default, Constraints, Validation, and Example.
- Parameter names MUST use snake_case; nested fields use dot-separated snake_case segments.
- Parameter names MUST be unique within the section and MUST NOT be reserved words.
- Types MUST use documented scalar names or unions separated by `|`, such as `string|int`.
- Required values MUST be exactly `Yes` or `No`.
- Every table parameter MUST have a non-empty description.
- A required parameter with a non-empty default triggers a warning.
- Bullet shorthand such as `- target` is accepted as a low-detail declaration with type `any`.
- Structured entries MUST satisfy the InputEntry schema including validation, env_var, and dependency fields.
- Extraction and validation MUST be deterministic and MUST NOT access the network or mutate files.

### Type Reference

| Type | Meaning | Example Values |
|------|---------|----------------|
| string | Text data | `"hello"`, `"user@example.com"` |
| int | Integer number | `42`, `-1`, `0` |
| float | Decimal number | `3.14`, `-0.5` |
| bool | Boolean value | `true`, `false` |
| dict | Dictionary or object | `{"key": "value"}` |
| list | Array or list | `[1, 2, 3]` |
| object | Complex object instance | Structured record |
| any | Dynamic type | Any JSON value |
| null | Null or None | `null`, `None` |
| file | File path | `"/path/to/file"` |
| datetime | Date and time | `"2026-01-01T00:00:00Z"` |
| json | JSON string | `'{"key": "value"}'` |
| bytes | Binary data | `b"data"` |
| path | Filesystem path | `"./data/input.csv"` |
| url | Absolute URL | `"https://example.com"` |
| binary | Binary payload | Raw bytes |
| enum | Fixed value set | schema validation enum |
| union | Pipe-separated types | string, int, dict, or null |

### Naming Rules

| Rule | Valid | Invalid |
|------|-------|---------|
| snake_case | `user_name` | `userName`, `user-name` |
| Dotted nesting | `config.database.host` | `.config`, `config.` |
| Starts with letter | `name`, `retries_2` | `1name`, `_internal` |
| Reserved words | `value` | `class`, `def`, `import` |
| Dynamic marker | `**kwargs` | `**other` |

### Validation Codes

| Code | Severity | Meaning |
|------|----------|---------|
| INPUT-MISSING | error | No `## Inputs` heading found |
| INPUT-HEADING | error | Near-miss heading instead of `Inputs` |
| INPUT-EMPTY | error | Section contains no declarations |
| INPUT-COLUMNS | error | Required table columns are missing |
| INPUT-SEPARATOR | error | Table lacks a valid alignment separator |
| INPUT-ROW | error | Row cell count cannot be reconciled with headers |
| INPUT-NAME | error | Invalid or reserved parameter name |
| INPUT-TYPE | error | Unknown scalar type or invalid union member |
| INPUT-REQUIRED | error | Required value is not Yes or No |
| INPUT-DESCRIPTION | error | Parameter description is empty |
| INPUT-DUPLICATE | error | Parameter name appears more than once |
| INPUT-DEFAULT-REQ | warning | Required parameter declares a default |
| INPUT-COLUMN-UNKNOWN | warning | Unrecognized optional table column |
| INPUT-SHORTHAND | warning | Bullet shorthand omits type and description |

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Inputs Section]
    B --> C{Present}
    C -->|No| D[Report INPUT-MISSING]
    C -->|Yes| E[Parse Tables Lists and Blocks]
    E --> F[Validate Columns Names Types]
    F --> G[Validate Structured Entries]
    G --> H[Normalize Specifications]
    H --> I[Render Documentation]
    D --> J[Return Report]
    I --> J
```

## Python

### Section Extraction and Table Parsing

```python
"""Reference implementation for the MAM Inputs section (stdlib only)."""
from __future__ import annotations
from dataclasses import dataclass, field
import json
import re
import tomllib
from typing import Any

VALID_TYPES = frozenset({
    "string", "str", "integer", "int", "float", "number", "boolean", "bool",
    "array", "list", "object", "dict", "map", "tuple", "set", "null", "none",
    "any", "file", "path", "url", "date", "datetime", "timestamp", "json",
    "binary", "bytes", "enum", "union",
})
TABLE_TYPE_ALIASES = {"none": "null", "None": "null", "str": "string", "integer": "int",
                      "number": "float", "boolean": "bool", "array": "list",
                      "map": "dict", "binary": "bytes", "timestamp": "datetime"}
RESERVED_WORDS = frozenset({"class", "def", "import", "return", "if", "else", "for", "while",
                            "pass", "from", "as", "global", "lambda", "try", "except", "with",
                            "yield", "raise", "finally", "assert", "del", "in", "is", "not",
                            "and", "or", "async", "await", "nonlocal"})
DYNAMIC_NAMES = frozenset({"**kwargs", "*args", "**args"})
REQUIRED_COLUMNS = frozenset({"name", "type", "required", "description"})
OPTIONAL_COLUMNS = frozenset({"default", "constraints", "validation", "example", "examples"})
FORMATS = frozenset({"email", "uri", "url", "uuid", "date", "date-time", "ipv4", "ipv6", "hostname", "path", "file"})
VALIDATION_KEYS = frozenset({"pattern", "min", "max", "min_length", "max_length", "enum", "format", "custom"})
ENTRY_KEYS = frozenset({"name", "type", "required", "default", "description", "validation", "env_var",
                        "positional", "group", "requires", "conflicts", "examples", "deprecated", "since"})
NAME_SEGMENT_RE = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
ENTRY_NAME_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")
ENV_RE = re.compile(r"^[A-Z_][A-Z0-9_]*$")
SEMVER_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+$")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
LIST_RE = re.compile(r"^\s*[-*+]\s+(.*)$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


@dataclass(frozen=True)
class Finding:
    """Parse or validation diagnostic with stable code and source line."""
    severity: str
    code: str
    message: str
    line: int | None = None

    def __str__(self) -> str:
        loc = f"line {self.line}: " if self.line else ""
        return f"{self.severity}: {self.code}: {loc}{self.message}"


@dataclass
class InputSpec:
    """A parsed input parameter declaration."""
    name: str
    type: str
    required: bool
    description: str
    default: str | None = None
    constraints: str | None = None
    example: str | None = None
    line: int | None = None
    declared_via: str = "table"

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"name": self.name, "type": self.type, "required": self.required,
                                "description": self.description}
        for key in ("default", "constraints", "example"):
            value = getattr(self, key)
            if value is not None:
                data[key] = value
        return data


@dataclass
class InputSection:
    """Extracted Inputs section state including parse findings."""
    present: bool = False
    heading_line: int | None = None
    specs: list[InputSpec] = field(default_factory=list)
    diagnostics: list[Finding] = field(default_factory=list)
    near_miss: str | None = None
    structured_entries: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class ValidationReport:
    """Collection of validation findings."""
    diagnostics: list[Finding] = field(default_factory=list)

    @property
    def errors(self) -> list[Finding]:
        return [d for d in self.diagnostics if d.severity == "error"]

    @property
    def warnings(self) -> list[Finding]:
        return [d for d in self.diagnostics if d.severity == "warning"]

    @property
    def valid(self) -> bool:
        return not self.errors


def _sections(content: str) -> list[dict[str, Any]]:
    """Split content into H1/H2 sections while ignoring headings inside fences."""
    sections: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    fence: str | None = None
    for index, line in enumerate(content.splitlines(), 1):
        stripped = line.strip()
        if fence:
            if current is not None:
                current["lines"].append((index, line))
            if stripped.startswith(fence):
                fence = None
            continue
        match = FENCE_RE.match(line)
        if match:
            fence = match.group(1)
            if current is not None:
                current["lines"].append((index, line))
            continue
        heading = HEADING_RE.match(line)
        if heading and len(heading.group(1)) <= 2:
            if current is not None:
                sections.append(current)
            current = {"level": len(heading.group(1)), "name": heading.group(2).strip(),
                       "line": index, "lines": []}
            continue
        if current is not None:
            current["lines"].append((index, line))
    if current is not None:
        sections.append(current)
    return sections


def _split_row(line: str) -> list[str]:
    """Split a Markdown table row on unescaped pipes and unescape cell content."""
    text = line.strip()
    cells: list[str] = []
    buffer: list[str] = []
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text) and text[i + 1] == "|":
            buffer.append("|")
            i += 2
            continue
        if ch == "|":
            cells.append("".join(buffer).strip())
            buffer = []
        else:
            buffer.append(ch)
        i += 1
    cells.append("".join(buffer).strip())
    if text.startswith("|"):
        cells = cells[1:]
    if text.endswith("|") and not text.endswith("\\|"):
        cells = cells[:-1]
    return cells


def _align_cells(cells: list[str], headers: list[str]) -> list[str]:
    """Absorb unescaped union-type pipes into the Type column when needed."""
    if len(cells) <= len(headers) or "type" not in headers:
        return cells
    extra = len(cells) - len(headers)
    idx = headers.index("type")
    merged = "|".join(part.strip() for part in cells[idx:idx + extra + 1] if part.strip())
    return cells[:idx] + [merged] + cells[idx + extra + 1:]


def _parse_table(lines: list[tuple[int, str]], diagnostics: list[Finding]) -> list[InputSpec]:
    """Parse one Markdown table into input specifications."""
    if len(lines) < 2:
        diagnostics.append(Finding("error", "INPUT-SEPARATOR", "Input table requires header and separator rows", lines[0][0] if lines else None))
        return []
    header_line, header_raw = lines[0]
    headers = [h.strip().lower() for h in _split_row(header_raw)]
    separator = _split_row(lines[1][1])
    separator_line = lines[1][0]
    if len(separator) != len(headers) or not all(re.fullmatch(r":?-{3,}:?", cell) for cell in separator):
        diagnostics.append(Finding("error", "INPUT-SEPARATOR", "Table separator row is malformed or misaligned", separator_line))
        return []
    missing = sorted(REQUIRED_COLUMNS - set(headers))
    if missing:
        diagnostics.append(Finding("error", "INPUT-COLUMNS", f"Missing required columns: {', '.join(missing)}", header_line))
        return []
    unknown = sorted(set(headers) - REQUIRED_COLUMNS - OPTIONAL_COLUMNS)
    for name in unknown:
        diagnostics.append(Finding("warning", "INPUT-COLUMN-UNKNOWN", f"Unrecognized column '{name}'", header_line))
    specs: list[InputSpec] = []
    for lineno, raw in lines[2:]:
        cells = _align_cells(_split_row(raw), headers)
        if len(cells) != len(headers):
            diagnostics.append(Finding("error", "INPUT-ROW", f"Row has {len(cells)} cells; expected {len(headers)}", lineno))
            continue
        record = dict(zip(headers, cells))
        required_raw = record["required"]
        if required_raw == "Yes":
            required = True
        elif required_raw == "No":
            required = False
        else:
            diagnostics.append(Finding("error", "INPUT-REQUIRED", f"Required must be Yes or No, got '{required_raw}'", lineno))
            required = False
        default = record.get("default")
        if default in ("", "-"):
            default = None
        constraints = record.get("constraints") or record.get("validation") or None
        example = record.get("example") or record.get("examples") or None
        spec = InputSpec(record["name"], record["type"], required, record["description"],
                         default, constraints, example, lineno, "table")
        specs.append(spec)
    return specs


def _parse_structured_block(language: str, body: str, lineno: int,
                            diagnostics: list[Finding]) -> list[dict[str, Any]] | None:
    """Parse a JSON or TOML schema block from the Inputs section."""
    if language not in ("json", "toml"):
        if language in ("yaml", "python", "typescript"):
            diagnostics.append(Finding("warning", "INPUT-CODEBLOCK", f"Structured '{language}' blocks are documentation only; validate parsed mappings directly", lineno))
        return None
    try:
        parsed = json.loads(body) if language == "json" else tomllib.loads(body)
    except (json.JSONDecodeError, tomllib.TOMLDecodeError) as exc:
        diagnostics.append(Finding("error", "INPUT-CODEBLOCK", f"Invalid {language.upper()} schema block: {exc}", lineno))
        return None
    if isinstance(parsed, dict):
        parsed = parsed.get("inputs", [])
    if not isinstance(parsed, list) or not all(isinstance(item, dict) for item in parsed):
        diagnostics.append(Finding("error", "INPUT-CODEBLOCK", "Structured block must define an inputs list of objects", lineno))
        return None
    return parsed


def parse_inputs(content: str) -> InputSection:
    """Extract and parse the Inputs section, tables, lists, and schema blocks."""
    sections = _sections(content)
    exact = [s for s in sections if s["level"] == 2 and s["name"] == "Inputs"]
    if not exact:
        near = next((s["name"] for s in sections if s["level"] == 2 and s["name"].lower().startswith("input")), None)
        return InputSection(near_miss=near)
    if len(exact) > 1:
        diagnostics = [Finding("error", "INPUT-DUPLICATE", f"Found {len(exact)} Inputs sections; keep exactly one", exact[1]["line"])]
    else:
        diagnostics = []
    section = exact[0]
    result = InputSection(True, section["line"], diagnostics=diagnostics)
    lines: list[tuple[int, str]] = section["lines"]
    i = 0
    found_declaration = False
    while i < len(lines):
        lineno, raw = lines[i]
        stripped = raw.strip()
        if not stripped:
            i += 1
            continue
        fence_match = FENCE_RE.match(raw)
        if fence_match:
            marker = fence_match.group(1)
            language = stripped[len(marker):].strip().lower()
            body: list[str] = []
            i += 1
            while i < len(lines):
                if lines[i][1].strip().startswith(marker):
                    i += 1
                    break
                body.append(lines[i][1])
                i += 1
            entries = _parse_structured_block(language, "\n".join(body), lineno, result.diagnostics)
            if entries is not None:
                result.structured_entries.extend(entries)
                found_declaration = found_declaration or bool(entries)
            continue
        if stripped.startswith("|"):
            table_lines: list[tuple[int, str]] = []
            while i < len(lines) and lines[i][1].strip().startswith("|"):
                table_lines.append(lines[i])
                i += 1
            parsed_specs = _parse_table(table_lines, result.diagnostics)
            result.specs.extend(parsed_specs)
            found_declaration = found_declaration or bool(parsed_specs)
            continue
        list_match = LIST_RE.match(raw)
        if list_match:
            while i < len(lines):
                item = LIST_RE.match(lines[i][1])
                if not item:
                    break
                item_line = lines[i][0]
                item_name = item.group(1).strip().split()[0] if item.group(1).strip() else ""
                if item_name:
                    result.specs.append(InputSpec(item_name, "any", False, "", None, None, None, item_line, "list"))
                    found_declaration = True
                i += 1
            continue
        i += 1
    if not found_declaration:
        result.diagnostics.append(Finding("error", "INPUT-EMPTY", "Inputs section has no declarations", section["line"]))
    return result


def extract_inputs(content: str) -> list[InputSpec]:
    """Return parsed input specifications from a MAM module."""
    return parse_inputs(content).specs
```

### Validation, Normalization, and Documentation

```python
def is_valid_type(type_name: str, *, allow_union: bool = True) -> bool:
    """Return True when a type or union type uses documented type names."""
    if not isinstance(type_name, str) or not type_name.strip():
        return False
    if allow_union and "|" in type_name:
        members = [part.strip() for part in type_name.split("|")]
        return len(members) > 1 and all(is_valid_type(member, allow_union=False) for member in members)
    normalized = TABLE_TYPE_ALIASES.get(type_name.strip(), type_name.strip())
    return normalized in VALID_TYPES


def is_valid_name(name: str) -> bool:
    """Validate a table parameter name including nested dot notation."""
    if name in DYNAMIC_NAMES:
        return True
    if not name or len(name) > 64:
        return False
    segments = name.split(".")
    if any(not NAME_SEGMENT_RE.match(segment) for segment in segments):
        return False
    return all(segment not in RESERVED_WORDS for segment in segments)


def _validate_default_type(type_name: str, default: str) -> bool:
    """Best-effort compatibility check between a default literal and its type."""
    base = type_name.split("|")[0].strip()
    value = default.strip()
    if value in ("", "-", "null", "None"):
        return True
    if base in ("bool", "boolean"):
        return value.lower() in ("true", "false")
    if base in ("int", "integer"):
        return bool(re.fullmatch(r"[+-]?[0-9]+", value))
    if base in ("float", "number"):
        return bool(re.fullmatch(r"[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)", value))
    if base in ("list", "array", "tuple", "set"):
        return value.startswith("[")
    if base in ("dict", "object", "map"):
        return value.startswith("{")
    return True


def validate_inputs(inputs: list[Any]) -> ValidationReport:
    """Validate table-derived InputSpec objects or dictionary specifications."""
    findings: list[Finding] = []
    seen: set[str] = set()
    for item in inputs:
        if isinstance(item, InputSpec):
            name, type_name, required = item.name, item.type, item.required
            description, default, line, via = item.description, item.default, item.line, item.declared_via
            constraints = item.constraints
        elif isinstance(item, dict):
            name, type_name = str(item.get("name", "")), str(item.get("type", ""))
            required = bool(item.get("required", False))
            description = str(item.get("description", ""))
            default = item.get("default")
            constraints = item.get("constraints")
            line, via = item.get("line"), item.get("declared_via", "table")
        else:
            findings.append(Finding("error", "INPUT-SPEC", "Input entries must be InputSpec objects or mappings"))
            continue
        if via == "list":
            findings.append(Finding("warning", "INPUT-SHORTHAND", f"Shorthand input '{name}' omits type and description", line))
        else:
            if not is_valid_name(name):
                findings.append(Finding("error", "INPUT-NAME", f"Invalid parameter name '{name}'", line))
            if not is_valid_type(type_name):
                findings.append(Finding("error", "INPUT-TYPE", f"Invalid type '{type_name}' for '{name}'", line))
            if not isinstance(description, str) or not description.strip():
                findings.append(Finding("error", "INPUT-DESCRIPTION", f"Missing description for '{name}'", line))
            if default not in (None, "", "-") and required:
                findings.append(Finding("warning", "INPUT-DEFAULT-REQ", f"Required parameter '{name}' declares a default", line))
            if default not in (None, "", "-") and is_valid_type(type_name) and not _validate_default_type(type_name, str(default)):
                findings.append(Finding("error", "INPUT-DEFAULT-TYPE", f"Default '{default}' does not match type '{type_name}'", line))
            if constraints is not None and not str(constraints).strip():
                findings.append(Finding("warning", "INPUT-CONSTRAINT-EMPTY", f"Empty constraints cell for '{name}'", line))
        if name in seen and via != "list":
            findings.append(Finding("error", "INPUT-DUPLICATE", f"Duplicate input name '{name}'", line))
        seen.add(name)
    return ValidationReport(findings)


def validate_input_entry(entry: Any) -> ValidationReport:
    """Validate a structured InputEntry mapping against the section schema."""
    findings: list[Finding] = []
    if not isinstance(entry, dict):
        return ValidationReport([Finding("error", "ENTRY-TYPE", "Input entry must be a mapping")])
    for key in sorted(set(entry) - ENTRY_KEYS):
        findings.append(Finding("error", "ENTRY-UNKNOWN", f"Unknown InputEntry field '{key}'"))
    name = entry.get("name")
    if not isinstance(name, str) or not (1 <= len(name) <= 128) or not ENTRY_NAME_RE.match(name):
        findings.append(Finding("error", "ENTRY-NAME", "Field 'name' must match ^[a-zA-Z_][a-zA-Z0-9_]*$ and be at most 128 characters"))
    elif "_" in name and name != name.lower():
        findings.append(Finding("warning", "ENTRY-STYLE", f"Parameter '{name}' is not snake_case"))
    if "type" not in entry or entry["type"] not in VALID_TYPES:
        findings.append(Finding("error", "ENTRY-TYPE", f"Invalid or missing type '{entry.get('type')}'"))
    if "required" in entry and not isinstance(entry["required"], bool):
        findings.append(Finding("error", "ENTRY-REQUIRED", "Field 'required' must be boolean"))
    if "description" in entry and (not isinstance(entry["description"], str) or len(entry["description"]) > 512):
        findings.append(Finding("error", "ENTRY-DESCRIPTION", "Field 'description' must be at most 512 characters"))
    if "env_var" in entry and (not isinstance(entry["env_var"], str) or not ENV_RE.match(entry["env_var"])):
        findings.append(Finding("error", "ENTRY-ENV", "Field 'env_var' must be uppercase like OUTPUT_FORMAT"))
    for key in ("positional", "deprecated"):
        if key in entry and not isinstance(entry[key], bool):
            findings.append(Finding("error", "ENTRY-BOOL", f"Field '{key}' must be boolean"))
    if "since" in entry and (not isinstance(entry["since"], str) or not SEMVER_RE.match(entry["since"])):
        findings.append(Finding("error", "ENTRY-SINCE", "Field 'since' must be MAJOR.MINOR.PATCH"))
    if "group" in entry and not isinstance(entry["group"], str):
        findings.append(Finding("error", "ENTRY-GROUP", "Field 'group' must be a string"))
    for key in ("requires", "conflicts"):
        if key in entry and (not isinstance(entry[key], list) or not all(isinstance(v, str) and v for v in entry[key])):
            findings.append(Finding("error", "ENTRY-RELATION", f"Field '{key}' must be a list of parameter names"))
    if "examples" in entry:
        examples = entry["examples"]
        if not isinstance(examples, list) or not (1 <= len(examples) <= 5) or not all(isinstance(v, str) for v in examples):
            findings.append(Finding("error", "ENTRY-EXAMPLES", "Field 'examples' must be 1-5 strings"))
    if "validation" in entry:
        validation = entry["validation"]
        if not isinstance(validation, dict):
            findings.append(Finding("error", "ENTRY-VALIDATION", "Field 'validation' must be an object"))
        else:
            for key in sorted(set(validation) - VALIDATION_KEYS):
                findings.append(Finding("error", "ENTRY-VALIDATION", f"Unknown validation key '{key}'"))
            if "pattern" in validation:
                try:
                    re.compile(str(validation["pattern"]))
                except re.error as exc:
                    findings.append(Finding("error", "ENTRY-PATTERN", f"Invalid regex pattern: {exc}"))
            for key in ("min_length", "max_length"):
                if key in validation and (not isinstance(validation[key], int) or isinstance(validation[key], bool) or validation[key] < 0):
                    findings.append(Finding("error", "ENTRY-VALIDATION", f"Field '{key}' must be a non-negative integer"))
            for key in ("min", "max"):
                if key in validation and (not isinstance(validation[key], (int, float)) or isinstance(validation[key], bool)):
                    findings.append(Finding("error", "ENTRY-VALIDATION", f"Field '{key}' must be numeric"))
            if "format" in validation and validation["format"] not in FORMATS:
                findings.append(Finding("error", "ENTRY-FORMAT", f"Unknown validation format '{validation['format']}'"))
            if "enum" in validation and not isinstance(validation["enum"], list):
                findings.append(Finding("error", "ENTRY-VALIDATION", "Field 'enum' must be a list"))
    return ValidationReport(findings)


def validate_structured_inputs(entries: list[dict[str, Any]]) -> ValidationReport:
    """Validate structured InputEntry mappings and cross-entry relations."""
    findings: list[Finding] = []
    names: list[str] = []
    for entry in entries:
        findings.extend(validate_input_entry(entry).diagnostics)
        if isinstance(entry, dict) and isinstance(entry.get("name"), str):
            names.append(entry["name"])
    for name in sorted({n for n in names if names.count(n) > 1}):
        findings.append(Finding("error", "ENTRY-DUPLICATE", f"Duplicate input entry '{name}'"))
    known = set(names)
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        name = entry.get("name", "?")
        for relation in ("requires", "conflicts"):
            for target in entry.get(relation, []) if isinstance(entry.get(relation), list) else []:
                if target == name:
                    findings.append(Finding("error", "ENTRY-RELATION", f"'{name}' cannot {relation} itself"))
                elif target not in known:
                    findings.append(Finding("error", "ENTRY-RELATION", f"'{name}' {relation} unknown parameter '{target}'"))
    groups: dict[str, list[dict[str, Any]]] = {}
    for entry in entries:
        if isinstance(entry, dict) and isinstance(entry.get("group"), str):
            groups.setdefault(entry["group"], []).append(entry)
    for group, members in sorted(groups.items()):
        if sum(1 for member in members if member.get("required")) > 1:
            findings.append(Finding("warning", "ENTRY-GROUP", f"Group '{group}' marks multiple mutually exclusive members as required"))
    return ValidationReport(findings)


def normalize_inputs(inputs: list[Any]) -> list[InputSpec]:
    """Return canonical InputSpec records without mutating the originals."""
    normalized: list[InputSpec] = []
    for item in inputs:
        if isinstance(item, InputSpec):
            spec = item
        elif isinstance(item, dict):
            spec = InputSpec(str(item.get("name", "")), str(item.get("type", "")),
                             bool(item.get("required", False)), str(item.get("description", "")),
                             item.get("default"), item.get("constraints"), item.get("example"),
                             item.get("line"), str(item.get("declared_via", "table")))
        else:
            continue
        type_parts = [TABLE_TYPE_ALIASES.get(part.strip(), part.strip()) for part in spec.type.split("|")]
        canonical_type = "|".join(part.lower() for part in type_parts)
        normalized.append(InputSpec(spec.name.strip(), canonical_type, bool(spec.required),
                                    spec.description.strip(), spec.default.strip() if isinstance(spec.default, str) else spec.default,
                                    spec.constraints.strip() if isinstance(spec.constraints, str) else spec.constraints,
                                    spec.example.strip() if isinstance(spec.example, str) else spec.example,
                                    spec.line, spec.declared_via))
    normalized.sort(key=lambda spec: (0 if spec.required else 1, spec.name))
    return normalized


def document_inputs(inputs: list[Any]) -> str:
    """Render inputs as deterministic Markdown documentation."""
    specs = normalize_inputs(inputs)
    lines = ["## Input Parameters", ""]
    if not specs:
        lines.extend(["No input parameters are declared.", ""])
        return "\n".join(lines)
    lines.extend(["| Name | Type | Required | Default | Description |", "|------|------|----------|---------|-------------|"])
    for spec in specs:
        description = spec.description.replace("|", "\\|")
        rendered_type = spec.type.replace("|", "\\|")
        default = (spec.default if spec.default not in (None, "") else "-").replace("|", "\\|")
        lines.append(f"| `{spec.name}` | `{rendered_type}` | {'Yes' if spec.required else 'No'} | {default} | {description} |")
    lines.append("")
    for spec in specs:
        lines.extend([f"### {spec.name}", "", f"- **Type**: `{spec.type}`",
                      f"- **Required**: {'Yes' if spec.required else 'No'}",
                      f"- **Description**: {spec.description or 'Not documented'}"])
        if spec.default not in (None, ""):
            lines.append(f"- **Default**: `{spec.default}`")
        if spec.constraints:
            lines.append(f"- **Constraints**: {spec.constraints}")
        if spec.example:
            lines.append(f"- **Example**: `{spec.example}`")
        lines.append("")
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines) + "\n"


def validate_inputs_section(content: str) -> ValidationReport:
    """Run full section parsing plus validation diagnostics."""
    section = parse_inputs(content)
    findings = list(section.diagnostics)
    if not section.present:
        if section.near_miss:
            findings.append(Finding("error", "INPUT-HEADING", f"Found heading '{section.near_miss}' but expected 'Inputs'"))
        else:
            findings.append(Finding("error", "INPUT-MISSING", "Missing required '## Inputs' section"))
        return ValidationReport(findings)
    findings.extend(validate_inputs(section.specs).diagnostics)
    if section.structured_entries:
        findings.extend(validate_structured_inputs(section.structured_entries).diagnostics)
    return ValidationReport(findings)
```

## Tests

### Input

```yaml
content: |
  ## Inputs

  | Name | Type | Required | Description |
  |------|------|----------|-------------|
  | name | string | Yes | User full name |
  | email | string | Yes | User email address |
  | age | int | No | User age |
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

### Test Cases

```python
def test_extract_table_and_validate_valid_inputs():
    content = (
        "## Inputs\n\n"
        "| Name | Type | Required | Default | Description |\n"
        "|------|------|----------|---------|-------------|\n"
        "| name | string | Yes | - | User full name |\n"
        "| email | string | Yes | - | User email address |\n"
        "| timeout | int | No | 30 | Request timeout in seconds |\n"
    )
    specs = extract_inputs(content)
    assert [spec.name for spec in specs] == ["name", "email", "timeout"]
    assert specs[0].required is True and specs[2].default == "30"
    report = validate_inputs_section(content)
    assert report.valid and not report.warnings, report.diagnostics
    normalized = normalize_inputs(specs)
    assert [spec.name for spec in normalized] == ["email", "name", "timeout"]
    docs = document_inputs(specs)
    assert docs.startswith("## Input Parameters")
    assert "| `timeout` | `int` | No | 30 |" in docs


def test_union_types_nested_names_and_escaped_pipes():
    content = (
        "## Inputs\n\n"
        "| Name | Type | Required | Description |\n"
        "|------|------|----------|-------------|\n"
        "| value | string|int|float | Yes | Numeric or string value |\n"
        "| config.database.host | string | Yes | Host name with a \\| pipe |\n"
        "| tags | list | No | List of tags |\n"
        "| **kwargs | dict | No | Additional parameters |\n"
    )
    specs = extract_inputs(content)
    assert len(specs) == 4
    assert specs[0].type == "string|int|float"
    assert specs[1].name == "config.database.host"
    assert specs[1].description == "Host name with a | pipe"
    report = validate_inputs_section(content)
    assert report.valid, report.diagnostics
    assert next(spec for spec in normalize_inputs(specs) if spec.name == "**kwargs").type == "dict"


def test_shorthand_list_and_missing_section():
    shorthand = "## Inputs\n\n- target\n- scope\n"
    section = parse_inputs(shorthand)
    assert section.present and len(section.specs) == 2
    assert all(spec.type == "any" and spec.declared_via == "list" for spec in section.specs)
    report = validate_inputs_section(shorthand)
    assert report.valid and any(d.code == "INPUT-SHORTHAND" for d in report.warnings)
    missing = validate_inputs_section("# Module\n\n## Outputs\n")
    assert any(d.code == "INPUT-MISSING" for d in missing.errors)
    near = validate_inputs_section("## Input Parameters\n\n| Name |\n|---|\n| x |\n")
    assert any(d.code == "INPUT-HEADING" for d in near.errors)
    empty = validate_inputs_section("## Inputs\n\n")
    assert any(d.code == "INPUT-EMPTY" for d in empty.errors)


def test_table_errors_and_edge_cases():
    missing_cols = validate_inputs_section("## Inputs\n\n| Name | Type |\n|---|---|\n| x | string |\n")
    assert any(d.code == "INPUT-COLUMNS" for d in missing_cols.errors)
    bad_sep = validate_inputs_section("## Inputs\n\n| Name | Type | Required | Description |\n| x | y | z | w |\n")
    assert any(d.code == "INPUT-SEPARATOR" for d in bad_sep.errors)
    bad_rows = "## Inputs\n\n| Name | Type | Required | Description |\n|---|---|---|---|\n| userName | string | Yes | Name |\n| class | text | maybe | Desc |\n| dup | string | Yes | |\n| dup | string | Yes | Duplicate |\n"
    report = validate_inputs_section(bad_rows)
    codes = {d.code for d in report.errors}
    assert {"INPUT-NAME", "INPUT-TYPE", "INPUT-REQUIRED", "INPUT-DESCRIPTION", "INPUT-DUPLICATE"} <= codes
    unexpected = validate_inputs_section("## Inputs\n\n| Name | Type | Required | Description |\n|---|---|---|---|\n| x | string | Yes |\n")
    assert any(d.code == "INPUT-ROW" for d in unexpected.errors)
    default_warning = validate_inputs_section("## Inputs\n\n| Name | Type | Required | Default | Description |\n|---|---|---|---|---|\n| timeout | int | Yes | 30 | Timeout |\n")
    assert default_warning.valid and any(d.code == "INPUT-DEFAULT-REQ" for d in default_warning.warnings)
    bad_default = validate_inputs_section("## Inputs\n\n| Name | Type | Required | Default | Description |\n|---|---|---|---|---|\n| count | int | No | abc | Count |\n")
    assert any(d.code == "INPUT-DEFAULT-TYPE" for d in bad_default.errors)
    unknown_col = validate_inputs_section("## Inputs\n\n| Name | Type | Required | Description | Notes |\n|---|---|---|---|---|\n| x | string | Yes | Desc | extra |\n")
    assert unknown_col.valid and any(d.code == "INPUT-COLUMN-UNKNOWN" for d in unknown_col.warnings)


def test_structured_entries_and_relations():
    entries = [
        {"name": "query", "type": "string", "required": True, "description": "Search query",
         "validation": {"min_length": 1, "max_length": 1000}, "env_var": "SEARCH_QUERY"},
        {"name": "format", "type": "enum", "required": False, "default": "json",
         "validation": {"enum": ["json", "csv"], "format": "hostname"}, "since": "1.2.0"},
        {"name": "limit", "type": "integer", "required": False, "group": "paging",
         "requires": ["format"]},
        {"name": "offset", "type": "integer", "required": False, "group": "paging",
         "conflicts": ["limit"]},
    ]
    report = validate_structured_inputs(entries)
    assert report.valid, report.diagnostics
    assert any(d.code == "ENTRY-UNKNOWN" for d in validate_input_entry({**entries[0], "extra": 1}).errors)
    assert any(d.code == "ENTRY-NAME" for d in validate_input_entry({"name": "bad-name", "type": "string"}).errors)
    assert any(d.code == "ENTRY-ENV" for d in validate_input_entry({"name": "x", "type": "string", "env_var": "lower"}).errors)
    assert any(d.code == "ENTRY-PATTERN" for d in validate_input_entry({"name": "x", "type": "string", "validation": {"pattern": "["}}).errors)
    assert any(d.code == "ENTRY-RELATION" for d in validate_structured_inputs([{"name": "x", "type": "string", "requires": ["missing"]}]).errors)
    assert any(d.code == "ENTRY-DUPLICATE" for d in validate_structured_inputs([{"name": "x", "type": "string"}, {"name": "x", "type": "int"}]).errors)


def test_json_schema_block_and_codeblock():
    content = (
        "## Inputs\n\n"
        "```json\n"
        "{\"inputs\": [{\"name\": \"target\", \"type\": \"string\", \"required\": true}]}\n"
        "```\n"
    )
    section = parse_inputs(content)
    assert len(section.structured_entries) == 1
    report = validate_inputs_section(content)
    assert report.valid, report.diagnostics
    broken = validate_inputs_section("## Inputs\n\n```json\n{\n```\n")
    assert any(d.code == "INPUT-CODEBLOCK" for d in broken.errors)
```

## Examples

### Simple Parameters

```markdown
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | Yes | User full name |
| email | string | Yes | User email address |
| age | int | No | User age |
```

### Extended Parameters with Defaults and Constraints

```markdown
## Inputs

| Name | Type | Required | Default | Constraints | Description |
|------|------|----------|---------|-------------|-------------|
| username | string | Yes | - | 3-32 chars, alphanumeric | User identifier |
| password | string | Yes | - | min 8 chars | User password |
| timeout | int | No | 30 | 1-300 | Request timeout in seconds |
| retries | int | No | 3 | 0-10 | Number of retry attempts |
| verbose | bool | No | false | - | Enable verbose logging |
```

### Nested Objects and Unions

```markdown
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| config | dict | Yes | Configuration object |
| config.database.host | string | Yes | Database host |
| config.database.port | int | No | Database port |
| tags | list | Yes | List of tags |
```

Union types combine scalar type names with the pipe character, for example
`string|int|float`, `dict|list`, and `string|null`. The parser absorbs unescaped
pipes in the Type column into a single type expression.

### File and Dynamic Parameters

```markdown
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| input_file | file | Yes | Path to input CSV file |
| output_file | file | No | Path to output file |
| tags | list | No | List of tags |
| **kwargs | dict | No | Additional parameters |
```

### Structured JSON Schema Block

```json
{
  "inputs": [
    {
      "name": "query",
      "type": "string",
      "required": true,
      "description": "Search query string",
      "validation": {"min_length": 1, "max_length": 1000},
      "env_var": "SEARCH_QUERY"
    },
    {
      "name": "format",
      "type": "string",
      "required": false,
      "default": "json",
      "validation": {"enum": ["json", "csv", "xml"]}
    }
  ]
}
```

## Conformance

- [ ] Exactly one `## Inputs` section with the exact heading name is validated.
- [ ] Tables require Name, Type, Required, and Description columns.
- [ ] Missing or malformed separator rows produce `INPUT-SEPARATOR`.
- [ ] Rows with mismatched cell counts produce `INPUT-ROW`.
- [ ] Unescaped union pipes in the Type column are preserved as a single type.
- [ ] Escaped pipes inside cells are unescaped without splitting columns.
- [ ] Parameter names enforce snake_case, dot-separated nesting, reserved words, and uniqueness.
- [ ] Required values accept only exact `Yes` and `No`.
- [ ] Defaults are type-checked and trigger warnings when combined with required inputs.
- [ ] Bullet shorthand parses with a warning while remaining error-free.
- [ ] Structured entries enforce schema fields, validation keys, patterns, formats, and relations.
- [ ] JSON and TOML schema blocks parse safely and report malformed content.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Missing section | No Inputs heading | `INPUT-MISSING` | Add `## Inputs` before downstream sections |
| Near-miss heading | Heading is `Input Parameters` | `INPUT-HEADING` | Rename to exactly `Inputs` |
| Duplicate section | Two Inputs sections | `INPUT-DUPLICATE` | Merge tables under one section |
| Missing columns | Table omits Required or Description | `INPUT-COLUMNS` | Use Name, Type, Required, Description |
| Bad separator | Alignment row missing or wrong width | `INPUT-SEPARATOR` | Use a separator row with three dashes per header column |
| Row width mismatch | Extra cell from an unescaped description pipe | `INPUT-ROW` | Escape internal pipes in cells or move union syntax to Type |
| Bad name | CamelCase, hyphen, leading digit, reserved word | `INPUT-NAME` | Use snake_case or dotted snake_case |
| Bad type | Unknown type or empty union member | `INPUT-TYPE` | Use documented scalar or union types |
| Bad required flag | `Yes (update)` or `yes` | `INPUT-REQUIRED` | Use exact `Yes` or `No`; put conditions in description |
| Empty description | Description cell blank | `INPUT-DESCRIPTION` | Explain the parameter purpose |
| Duplicate name | Same parameter declared twice | `INPUT-DUPLICATE` | Keep one declaration per parameter |
| Required default | Required input sets default | `INPUT-DEFAULT-REQ` | Remove default or mark Required as No |
| Default mismatch | `int` default is `abc` | `INPUT-DEFAULT-TYPE` | Use a value matching the declared type |
| Invalid structured entry | Unknown key or bad regex | `ENTRY-*` | Align entry fields with InputEntry schema |
| Broken code block | Malformed JSON or TOML | `INPUT-CODEBLOCK` | Fix syntax or validate parsed mapping directly |

## Quick Reference

| Function | Purpose |
|----------|---------|
| `parse_inputs(content)` | Return InputSection with specs, structured entries, and diagnostics |
| `extract_inputs(content)` | Return parsed InputSpec list |
| `validate_inputs_section(content)` | Run parse and validation diagnostics |
| `validate_inputs(specs)` | Validate table-derived specifications |
| `validate_input_entry(entry)` | Validate one structured InputEntry mapping |
| `validate_structured_inputs(entries)` | Validate entries and cross-entry relations |
| `normalize_inputs(inputs)` | Return sorted canonical InputSpec list |
| `document_inputs(inputs)` | Render parameter table and detail sections |

### Table Header Cheat Sheet

| Column | Required | Values |
|--------|----------|--------|
| Name | Yes | snake_case, dotted path, or dynamic marker |
| Type | Yes | Scalar type, alias, or pipe union |
| Required | Yes | `Yes` or `No` |
| Description | Yes | Non-empty human explanation |
| Default | No | Literal text checked against type |
| Constraints / Validation | No | Human-readable constraints |
| Example | No | Example value |

## Related Modules

- [Outputs Section](outputs.mam) complements Inputs with the produced value contract.
- [Purpose Section](purpose.mam) states the module objective served by these inputs.
- [Metadata Section](metadata.mam) can declare structured front matter inputs.
- [Rules Section](rules.mam) documents behavioral constraints applied to inputs.
- [Tests Section](tests.mam) supplies input fixtures and expected results.
- [Examples Section](examples.mam) demonstrates realistic parameter values.

## References

- [MAM Specification v2.0.0](../SPEC.md)
- [Inputs Section Schema](../schema/sections/inputs.schema.json)
- [Inputs Grammar](../grammar/section-grammar.bnf)
- [Reference Inputs Section Documentation](inputs.md)
- [JSON Schema](https://json-schema.org/)
- [OpenAPI Specification](https://swagger.io/specification/)
