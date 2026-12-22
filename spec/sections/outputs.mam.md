---
# MAM Metadata
id: section-outputs
name: Outputs Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Outputs section of the MAM source format. The section defines
  the expected output values of a module using a table format.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - outputs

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

# Outputs Section

## Purpose

Extract, validate, normalize, and document the Outputs section that declares a module's returned
values, optional nullability, side effects, and output configuration. Supports Markdown tables,
union types, dot notation, shorthand lists, and structured schema entries.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing an Outputs section |
| outputs | list | No | Output definitions to validate directly |
| entries | list | No | Structured OutputEntry mappings to validate directly |
| config | object | No | OutputConfig mapping to validate directly |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| outputs | list | Extracted output specifications with types, descriptions, and metadata |
| side_effects | list | Documented side effect statements extracted from the section |
| configs | list | Validated output configuration mappings when supplied |
| valid | bool | True when parse and validation diagnostics contain no errors |
| errors | list | Error diagnostics with stable codes, messages, and line numbers |
| warnings | list | Warning diagnostics for shorthand or ambiguous declarations |
| normalized | list | Canonically cleaned output specifications |
| document | string | Deterministic Markdown documentation fragment |

## Capabilities

### validate

Checks table structure, required columns, row widths, output names, scalar and union types,
Yes/No optional columns, descriptions, unique names, reserved words, structured OutputEntry
mappings, transformations, and output configuration constraints.

### extract

Parses the Outputs section outside fenced code, handles multiple tables, unescaped union-type pipes, escaped cell pipes, bullet shorthand, side-effect lists, and JSON or TOML schema blocks.

### document

Renders extracted outputs as a parameter table with optional example and condition columns, side-effect bullets, and output configuration details in deterministic Markdown.

## Rules

- The section MUST use the exact heading `## Outputs` and appear at most once.
- Tables MUST include the columns Name, Type, and Description.
- Optional columns MAY include Nullable, Example, When, and Optional.
- Output names MUST use snake_case; nested fields use dot-separated snake_case segments.
- Output names MUST be unique within the section and MUST NOT be reserved words.
- Types MUST use documented scalar names or unions separated by `|`, such as `dict|null`.
- Yes/No columns MUST contain exactly `Yes` or `No`.
- Every table output MUST have a non-empty description.
- Side effects SHOULD be documented under a bold `Side Effects:` list when the module performs external changes.
- Bullet shorthand such as `- findings` is accepted with a warning as a low-detail declaration.
- Structured entries MUST satisfy the OutputEntry schema; configurations MUST satisfy OutputConfig and Transformation constraints.
- Extraction and validation MUST be deterministic and MUST NOT access the network or mutate files.

### Type Reference

| Type | Meaning | Example Values |
|------|---------|----------------|
| string | Text data | `"hello"`, `"error message"` |
| int | Integer number | `42`, `-1`, `0` |
| float | Decimal number | `3.14`, `-0.5` |
| bool | Boolean value | `true`, `false` |
| dict | Dictionary or object | `{"key": "value"}` |
| list | Array or list | `[1, 2, 3]` |
| object | Complex object | Structured record |
| any | Dynamic type | Any JSON value |
| null | Null or None | `null`, `None` |
| file | File path | `"/path/to/file"` |
| datetime | Date and time | `"2026-01-01T00:00:00Z"` |
| json | JSON string | `'{"key": "value"}'` |
| bytes | Binary data | `b"data"` |
| stream | Streaming value | Chunk iterator |
| generator | Lazy generator | Yields records |
| promise | Deferred result | Async handle |

Union types combine names with the pipe character, for example `dict|null`, `string|int|dict`, or `dict|list|None`. Nullable outputs can alternatively use the Nullable column.

### Validation Codes

| Code | Severity | Meaning |
|------|----------|---------|
| OUTPUT-MISSING | error | No `## Outputs` heading found |
| OUTPUT-HEADING | error | Near-miss heading instead of `Outputs` |
| OUTPUT-EMPTY | error | Section contains no declarations |
| OUTPUT-COLUMNS | error | Required table columns are missing |
| OUTPUT-SEPARATOR | error | Table lacks a valid alignment separator |
| OUTPUT-ROW | error | Row cell count cannot be reconciled with headers |
| OUTPUT-NAME | error | Invalid or reserved output name |
| OUTPUT-TYPE | error | Unknown scalar type or invalid union member |
| OUTPUT-NULLABLE | error | Yes/No column is not Yes or No |
| OUTPUT-DESCRIPTION | error | Output description is empty |
| OUTPUT-DUPLICATE | error | Output name appears more than once |
| OUTPUT-COLUMN-UNKNOWN | warning | Unrecognized optional table column |
| OUTPUT-SHORTHAND | warning | Bullet shorthand omits type and description |
| OUTPUT-CODEBLOCK | error | Malformed JSON or TOML schema block |
| OUTPUT-CONFIG | error | Invalid OutputConfig field, enum, or constraint |
| OUTPUT-TRANSFORM | error | Invalid Transformation name, kind, or fields |
| OUTPUT-ENTRY | error | Invalid OutputEntry mapping or duplicate entry |

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Outputs Section]
    B --> C{Present}
    C -->|No| D[Report OUTPUT-MISSING]
    C -->|Yes| E[Parse Tables Lists and Blocks]
    E --> F[Validate Names Types and Columns]
    F --> G[Extract Side Effects]
    G --> H[Validate Config and Structured Entries]
    H --> I[Normalize and Document]
    D --> J[Return Report]
    I --> J
```

## Python

### Section Extraction, Table Parsing, and Side Effects

```python
"""Reference implementation for the MAM Outputs section (stdlib only)."""
from __future__ import annotations
from dataclasses import dataclass, field
import json
import re
import tomllib
from typing import Any

ENTRY_TYPES = frozenset({
    "string", "str", "integer", "int", "float", "number", "boolean", "bool",
    "array", "list", "object", "dict", "binary", "bytes", "file", "path",
    "json", "stream", "generator", "promise", "any",
})
TABLE_TYPES = ENTRY_TYPES | {"null", "none", "datetime", "date", "timestamp", "url"}
TYPE_ALIASES = {"none": "null", "None": "null", "str": "string", "integer": "int",
                "number": "float", "boolean": "bool", "array": "list", "map": "dict",
                "binary": "bytes", "timestamp": "datetime"}
RESERVED_WORDS = frozenset({"class", "def", "import", "return", "if", "else", "for", "while",
                            "pass", "from", "as", "global", "lambda", "try", "except", "with",
                            "yield", "raise", "finally", "assert", "del", "in", "is", "not",
                            "and", "or", "async", "await", "nonlocal"})
DYNAMIC_NAMES = frozenset({"**", "*", "**kwargs", "*args"})
REQUIRED_COLUMNS = frozenset({"name", "type", "description"})
OPTIONAL_COLUMNS = frozenset({"nullable", "example", "when", "optional"})
ENTRY_KEYS = frozenset({"name", "type", "description", "example", "when", "optional", "schema"})
CONFIG_KEYS = frozenset({"default_format", "supported_formats", "streaming", "chunk_size",
                         "encoding", "compression", "transformations", "chain"})
DEFAULT_FORMATS = frozenset({"json", "csv", "xml", "yaml", "toml", "text", "binary", "parquet"})
SUPPORTED_FORMATS = frozenset({"json", "csv", "xml", "yaml", "toml", "text", "binary", "parquet", "html", "markdown"})
ENCODINGS = frozenset({"utf-8", "ascii", "latin-1", "base64"})
COMPRESSIONS = frozenset({"none", "gzip", "zstd", "lz4"})
TRANSFORM_KINDS = frozenset({"filter", "map", "sort", "deduplicate", "aggregate", "flatten",
                             "rename", "validate", "enrich", "compress", "encode"})
CHAIN_KEYS = frozenset({"next_module", "input_field", "auto_chain"})
NAME_SEGMENT_RE = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
LIST_RE = re.compile(r"^\s*[-*+]\s+(.*)$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
SIDE_EFFECT_RE = re.compile(r"^\s*\*\*Side Effects:?\*\*:?\s*(.*)$", re.IGNORECASE)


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
class OutputSpec:
    """A parsed output parameter declaration."""
    name: str
    type: str
    description: str
    nullable: bool = False
    optional: bool = False
    example: str | None = None
    when: str | None = None
    line: int | None = None
    declared_via: str = "table"

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"name": self.name, "type": self.type,
                                "description": self.description, "nullable": self.nullable,
                                "optional": self.optional}
        for key in ("example", "when"):
            value = getattr(self, key)
            if value is not None:
                data[key] = value
        return data


@dataclass
class OutputSection:
    """Extracted Outputs section state including side effects and findings."""
    present: bool = False
    heading_line: int | None = None
    specs: list[OutputSpec] = field(default_factory=list)
    side_effects: list[str] = field(default_factory=list)
    structured_entries: list[dict[str, Any]] = field(default_factory=list)
    configs: list[dict[str, Any]] = field(default_factory=list)
    diagnostics: list[Finding] = field(default_factory=list)
    near_miss: str | None = None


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


def _yes_no(value: str) -> bool | None:
    if value == "Yes":
        return True
    if value == "No":
        return False
    return None


def _parse_table(lines: list[tuple[int, str]], diagnostics: list[Finding]) -> list[OutputSpec]:
    """Parse one Markdown table into output specifications."""
    if len(lines) < 2:
        diagnostics.append(Finding("error", "OUTPUT-SEPARATOR", "Output table requires header and separator rows", lines[0][0] if lines else None))
        return []
    header_line, header_raw = lines[0]
    headers = [h.strip().lower() for h in _split_row(header_raw)]
    separator = _split_row(lines[1][1])
    if len(separator) != len(headers) or not all(re.fullmatch(r":?-{3,}:?", cell) for cell in separator):
        diagnostics.append(Finding("error", "OUTPUT-SEPARATOR", "Table separator row is malformed or misaligned", lines[1][0]))
        return []
    missing = sorted(REQUIRED_COLUMNS - set(headers))
    if missing:
        diagnostics.append(Finding("error", "OUTPUT-COLUMNS", f"Missing required columns: {', '.join(missing)}", header_line))
        return []
    for name in sorted(set(headers) - REQUIRED_COLUMNS - OPTIONAL_COLUMNS):
        diagnostics.append(Finding("warning", "OUTPUT-COLUMN-UNKNOWN", f"Unrecognized column '{name}'", header_line))
    specs: list[OutputSpec] = []
    for lineno, raw in lines[2:]:
        cells = _align_cells(_split_row(raw), headers)
        if len(cells) != len(headers):
            diagnostics.append(Finding("error", "OUTPUT-ROW", f"Row has {len(cells)} cells; expected {len(headers)}", lineno))
            continue
        record = dict(zip(headers, cells))
        nullable = False
        if record.get("nullable"):
            parsed = _yes_no(record["nullable"])
            if parsed is None:
                diagnostics.append(Finding("error", "OUTPUT-NULLABLE", f"Nullable must be Yes or No, got '{record['nullable']}'", lineno))
            else:
                nullable = parsed
        optional = False
        if record.get("optional"):
            parsed = _yes_no(record["optional"])
            if parsed is None:
                diagnostics.append(Finding("error", "OUTPUT-NULLABLE", f"Optional must be Yes or No, got '{record['optional']}'", lineno))
            else:
                optional = parsed
        when = record.get("when") or None
        if when and "optional" not in record:
            optional = True
        specs.append(OutputSpec(record["name"], record["type"], record["description"],
                                nullable, optional, record.get("example") or None, when, lineno, "table"))
    return specs


def _parse_structured_block(language: str, body: str, lineno: int,
                            diagnostics: list[Finding]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Parse a JSON or TOML block containing outputs or output configuration."""
    if language not in ("json", "toml"):
        if language in ("yaml", "python", "typescript"):
            diagnostics.append(Finding("warning", "OUTPUT-CODEBLOCK", f"Structured '{language}' blocks are documentation only; validate parsed mappings directly", lineno))
        return [], []
    try:
        parsed = json.loads(body) if language == "json" else tomllib.loads(body)
    except (json.JSONDecodeError, tomllib.TOMLDecodeError) as exc:
        diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", f"Invalid {language.upper()} schema block: {exc}", lineno))
        return [], []
    entries: list[dict[str, Any]] = []
    configs: list[dict[str, Any]] = []
    if isinstance(parsed, list):
        if all(isinstance(item, dict) for item in parsed):
            entries = parsed
        else:
            diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", "Structured output list must contain objects", lineno))
    elif isinstance(parsed, dict):
        if "outputs" in parsed:
            raw_outputs = parsed["outputs"]
            if isinstance(raw_outputs, list) and all(isinstance(item, dict) for item in raw_outputs):
                entries = raw_outputs
            else:
                diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", "Field 'outputs' must be a list of objects", lineno))
        for key in ("output_config", "config"):
            if key in parsed:
                if isinstance(parsed[key], dict):
                    configs.append(parsed[key])
                else:
                    diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", f"Field '{key}' must be an object", lineno))
        if not entries and not configs and set(parsed) <= CONFIG_KEYS:
            configs.append(parsed)
        elif not entries and not configs and "default_format" in parsed:
            configs.append(parsed)
        elif not entries and not configs and not any(k in parsed for k in ("outputs", "output_config", "config")):
            diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", "Structured block must define outputs or output_config", lineno))
    else:
        diagnostics.append(Finding("error", "OUTPUT-CODEBLOCK", "Structured block must be an object or list", lineno))
    return entries, configs


def _extract_side_effects(lines: list[tuple[int, str]]) -> list[str]:
    """Extract side effect statements following a bold Side Effects marker."""
    effects: list[str] = []
    i = 0
    while i < len(lines):
        match = SIDE_EFFECT_RE.match(lines[i][1])
        if not match:
            i += 1
            continue
        inline = match.group(1).strip()
        if inline:
            effects.append(inline)
        i += 1
        while i < len(lines):
            raw = lines[i][1]
            if not raw.strip():
                if effects:
                    i += 1
                    break
                i += 1
                continue
            item = LIST_RE.match(raw)
            if item:
                effects.append(item.group(1).strip())
                i += 1
            else:
                break
        break
    return effects


def parse_outputs(content: str) -> OutputSection:
    """Extract and parse the Outputs section, tables, lists, side effects, and blocks."""
    sections = _sections(content)
    exact = [s for s in sections if s["level"] == 2 and s["name"] == "Outputs"]
    if not exact:
        near = next((s["name"] for s in sections if s["level"] == 2 and s["name"].lower().startswith("output")), None)
        return OutputSection(near_miss=near)
    diagnostics: list[Finding] = []
    if len(exact) > 1:
        diagnostics.append(Finding("error", "OUTPUT-DUPLICATE-SECTION", f"Found {len(exact)} Outputs sections; keep exactly one", exact[1]["line"]))
    section = exact[0]
    result = OutputSection(True, section["line"], diagnostics=diagnostics)
    lines: list[tuple[int, str]] = section["lines"]
    result.side_effects = _extract_side_effects(lines)
    i = 0
    found_declaration = False
    while i < len(lines):
        raw = lines[i][1]
        stripped = raw.strip()
        if not stripped:
            i += 1
            continue
        fence_match = FENCE_RE.match(raw)
        if fence_match:
            marker = fence_match.group(1)
            language = stripped[len(marker):].strip().lower()
            body: list[str] = []
            lineno = lines[i][0]
            i += 1
            while i < len(lines):
                if lines[i][1].strip().startswith(marker):
                    i += 1
                    break
                body.append(lines[i][1])
                i += 1
            entries, configs = _parse_structured_block(language, "\n".join(body), lineno, result.diagnostics)
            result.structured_entries.extend(entries)
            result.configs.extend(configs)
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
        if SIDE_EFFECT_RE.match(raw):
            i += 1
            while i < len(lines) and (not lines[i][1].strip() or LIST_RE.match(lines[i][1])):
                i += 1
            continue
        list_match = LIST_RE.match(raw)
        if list_match and not SIDE_EFFECT_RE.match(raw):
            while i < len(lines):
                item = LIST_RE.match(lines[i][1])
                if not item:
                    break
                item_name = item.group(1).strip().split()[0] if item.group(1).strip() else ""
                if item_name and item_name not in DYNAMIC_NAMES and "," not in item_name:
                    result.specs.append(OutputSpec(item_name, "any", "", False, False, None, None, lines[i][0], "list"))
                    found_declaration = True
                i += 1
            continue
        i += 1
    if not found_declaration and not result.structured_entries and not result.configs:
        result.diagnostics.append(Finding("error", "OUTPUT-EMPTY", "Outputs section has no declarations", section["line"]))
    return result


def extract_outputs(content: str) -> list[OutputSpec]:
    """Return parsed output specifications from a MAM module."""
    return parse_outputs(content).specs
```

### Validation, Configuration, Normalization, and Documentation

```python
def is_valid_type(type_name: str, *, allow_union: bool = True, structured: bool = False) -> bool:
    """Return True when a type expression uses documented output types."""
    if not isinstance(type_name, str) or not type_name.strip():
        return False
    if allow_union and "|" in type_name:
        members = [part.strip() for part in type_name.split("|")]
        return len(members) > 1 and all(is_valid_type(member, allow_union=False, structured=False) for member in members)
    normalized = TYPE_ALIASES.get(type_name.strip(), type_name.strip())
    allowed = ENTRY_TYPES if structured else TABLE_TYPES
    return normalized in allowed


def is_valid_name(name: str) -> bool:
    """Validate an output name including nested dot notation."""
    if name in DYNAMIC_NAMES:
        return True
    if not name or len(name) > 64:
        return False
    segments = name.split(".")
    if any(not NAME_SEGMENT_RE.match(segment) for segment in segments):
        return False
    return all(segment not in RESERVED_WORDS for segment in segments)


def validate_outputs(outputs: list[Any]) -> ValidationReport:
    """Validate table-derived OutputSpec objects or dictionary specifications."""
    findings: list[Finding] = []
    seen: set[str] = set()
    for item in outputs:
        if isinstance(item, OutputSpec):
            name, type_name, description = item.name, item.type, item.description
            line, via = item.line, item.declared_via
        elif isinstance(item, dict):
            name, type_name = str(item.get("name", "")), str(item.get("type", ""))
            description, line = str(item.get("description", "")), item.get("line")
            via = item.get("declared_via", "table")
        else:
            findings.append(Finding("error", "OUTPUT-SPEC", "Output entries must be OutputSpec objects or mappings"))
            continue
        if via == "list":
            findings.append(Finding("warning", "OUTPUT-SHORTHAND", f"Shorthand output '{name}' omits type and description", line))
        else:
            if not is_valid_name(name):
                findings.append(Finding("error", "OUTPUT-NAME", f"Invalid output name '{name}'", line))
            if not is_valid_type(type_name):
                findings.append(Finding("error", "OUTPUT-TYPE", f"Invalid type '{type_name}' for '{name}'", line))
            if not isinstance(description, str) or not description.strip():
                findings.append(Finding("error", "OUTPUT-DESCRIPTION", f"Missing description for '{name}'", line))
        if name in seen and via != "list":
            findings.append(Finding("error", "OUTPUT-DUPLICATE", f"Duplicate output name '{name}'", line))
        seen.add(name)
    return ValidationReport(findings)


def validate_output_entry(entry: Any) -> ValidationReport:
    """Validate a structured OutputEntry mapping against the section schema."""
    findings: list[Finding] = []
    if not isinstance(entry, dict):
        return ValidationReport([Finding("error", "OUTPUT-ENTRY", "Output entry must be a mapping")])
    for key in sorted(set(entry) - ENTRY_KEYS):
        findings.append(Finding("error", "OUTPUT-ENTRY", f"Unknown OutputEntry field '{key}'"))
    name = entry.get("name")
    if not isinstance(name, str) or not (1 <= len(name) <= 128):
        findings.append(Finding("error", "OUTPUT-ENTRY", "Field 'name' must be a string of 1-128 characters"))
    if "type" not in entry or not is_valid_type(entry["type"], allow_union=False, structured=True):
        findings.append(Finding("error", "OUTPUT-ENTRY", f"Invalid or missing OutputEntry type '{entry.get('type')}'"))
    if "description" in entry and (not isinstance(entry["description"], str) or len(entry["description"]) > 512):
        findings.append(Finding("error", "OUTPUT-ENTRY", "Field 'description' must be at most 512 characters"))
    for key in ("example", "when"):
        if key in entry and not isinstance(entry[key], str):
            findings.append(Finding("error", "OUTPUT-ENTRY", f"Field '{key}' must be a string"))
    if "optional" in entry and not isinstance(entry["optional"], bool):
        findings.append(Finding("error", "OUTPUT-ENTRY", "Field 'optional' must be boolean"))
    if "schema" in entry and not isinstance(entry["schema"], dict):
        findings.append(Finding("error", "OUTPUT-ENTRY", "Field 'schema' must be an object"))
    return ValidationReport(findings)


def validate_structured_outputs(entries: list[dict[str, Any]]) -> ValidationReport:
    """Validate structured OutputEntry mappings and duplicates."""
    findings: list[Finding] = []
    names: list[str] = []
    for entry in entries:
        findings.extend(validate_output_entry(entry).diagnostics)
        if isinstance(entry, dict) and isinstance(entry.get("name"), str):
            names.append(entry["name"])
    for name in sorted({n for n in names if names.count(n) > 1}):
        findings.append(Finding("error", "OUTPUT-ENTRY", f"Duplicate output entry '{name}'"))
    return ValidationReport(findings)


def validate_transformation(item: Any) -> ValidationReport:
    """Validate a Transformation mapping for output post-processing."""
    findings: list[Finding] = []
    if not isinstance(item, dict):
        return ValidationReport([Finding("error", "OUTPUT-TRANSFORM", "Transformation must be a mapping")])
    for key in sorted(set(item) - {"name", "kind", "description", "config"}):
        findings.append(Finding("error", "OUTPUT-TRANSFORM", f"Unknown transformation field '{key}'"))
    name = item.get("name")
    if not isinstance(name, str) or not (1 <= len(name) <= 128):
        findings.append(Finding("error", "OUTPUT-TRANSFORM", "Transformation 'name' must be 1-128 characters"))
    if item.get("kind") not in TRANSFORM_KINDS:
        findings.append(Finding("error", "OUTPUT-TRANSFORM", f"Invalid transformation kind '{item.get('kind')}'"))
    if "description" in item and (not isinstance(item["description"], str) or len(item["description"]) > 256):
        findings.append(Finding("error", "OUTPUT-TRANSFORM", "Transformation description must be at most 256 characters"))
    if "config" in item and not isinstance(item["config"], dict):
        findings.append(Finding("error", "OUTPUT-TRANSFORM", "Transformation config must be an object"))
    return ValidationReport(findings)


def validate_output_config(config: Any) -> ValidationReport:
    """Validate an OutputConfig mapping including transformations and chain."""
    findings: list[Finding] = []
    if not isinstance(config, dict):
        return ValidationReport([Finding("error", "OUTPUT-CONFIG", "OutputConfig must be a mapping")])
    for key in sorted(set(config) - CONFIG_KEYS):
        findings.append(Finding("error", "OUTPUT-CONFIG", f"Unknown OutputConfig field '{key}'"))
    if "default_format" in config and config["default_format"] not in DEFAULT_FORMATS:
        findings.append(Finding("error", "OUTPUT-CONFIG", f"Invalid default_format '{config['default_format']}'"))
    if "supported_formats" in config:
        formats = config["supported_formats"]
        if not isinstance(formats, list) or not formats or not all(isinstance(f, str) and f in SUPPORTED_FORMATS for f in formats):
            findings.append(Finding("error", "OUTPUT-CONFIG", "supported_formats must be a non-empty list of valid formats"))
    if "streaming" in config and not isinstance(config["streaming"], bool):
        findings.append(Finding("error", "OUTPUT-CONFIG", "Field 'streaming' must be boolean"))
    if "chunk_size" in config and (not isinstance(config["chunk_size"], int) or isinstance(config["chunk_size"], bool) or config["chunk_size"] < 1):
        findings.append(Finding("error", "OUTPUT-CONFIG", "Field 'chunk_size' must be an integer >= 1"))
    if "encoding" in config and config["encoding"] not in ENCODINGS:
        findings.append(Finding("error", "OUTPUT-CONFIG", f"Invalid encoding '{config['encoding']}'"))
    if "compression" in config and config["compression"] not in COMPRESSIONS:
        findings.append(Finding("error", "OUTPUT-CONFIG", f"Invalid compression '{config['compression']}'"))
    if "transformations" in config:
        transformations = config["transformations"]
        if not isinstance(transformations, list):
            findings.append(Finding("error", "OUTPUT-CONFIG", "Field 'transformations' must be a list"))
        else:
            for item in transformations:
                findings.extend(validate_transformation(item).diagnostics)
    if "chain" in config:
        chain = config["chain"]
        if not isinstance(chain, dict):
            findings.append(Finding("error", "OUTPUT-CONFIG", "Field 'chain' must be an object"))
        else:
            for key in sorted(set(chain) - CHAIN_KEYS):
                findings.append(Finding("error", "OUTPUT-CONFIG", f"Unknown chain field '{key}'"))
            for key in ("next_module", "input_field"):
                if key in chain and not isinstance(chain[key], str):
                    findings.append(Finding("error", "OUTPUT-CONFIG", f"chain.{key} must be a string"))
            if "auto_chain" in chain and not isinstance(chain["auto_chain"], bool):
                findings.append(Finding("error", "OUTPUT-CONFIG", "chain.auto_chain must be boolean"))
    return ValidationReport(findings)


def normalize_outputs(outputs: list[Any]) -> list[OutputSpec]:
    """Return canonical OutputSpec records without mutating the originals."""
    normalized: list[OutputSpec] = []
    for item in outputs:
        if isinstance(item, OutputSpec):
            spec = item
        elif isinstance(item, dict):
            spec = OutputSpec(str(item.get("name", "")), str(item.get("type", "")),
                              str(item.get("description", "")), bool(item.get("nullable", False)),
                              bool(item.get("optional", False)), item.get("example"), item.get("when"),
                              item.get("line"), str(item.get("declared_via", "table")))
        else:
            continue
        parts = [TYPE_ALIASES.get(part.strip(), part.strip()) for part in spec.type.split("|")]
        canonical_type = "|".join(part.lower() for part in parts)
        normalized.append(OutputSpec(spec.name.strip(), canonical_type, spec.description.strip(),
                                     bool(spec.nullable), bool(spec.optional),
                                     spec.example.strip() if isinstance(spec.example, str) else spec.example,
                                     spec.when.strip() if isinstance(spec.when, str) else spec.when,
                                     spec.line, spec.declared_via))
    return normalized


def document_outputs(outputs: list[Any], *, side_effects: tuple[str, ...] | list[str] = (),
                     config: dict[str, Any] | None = None) -> str:
    """Render outputs, side effects, and optional configuration as Markdown."""
    specs = normalize_outputs(outputs)
    lines = ["## Output Values", ""]
    if specs:
        lines.extend(["| Name | Type | Nullable | Optional | Description |", "|------|------|----------|----------|-------------|"])
        for spec in specs:
            description = spec.description.replace("|", "\\|")
            rendered_type = spec.type.replace("|", "\\|")
            lines.append(f"| `{spec.name}` | `{rendered_type}` | {'Yes' if spec.nullable else 'No'} | {'Yes' if spec.optional else 'No'} | {description} |")
        lines.append("")
        for spec in specs:
            lines.extend([f"### {spec.name}", "", f"- **Type**: `{spec.type}`",
                          f"- **Description**: {spec.description or 'Not documented'}",
                          f"- **Nullable**: {'Yes' if spec.nullable else 'No'}",
                          f"- **Optional**: {'Yes' if spec.optional else 'No'}"])
            if spec.example:
                lines.append(f"- **Example**: `{spec.example}`")
            if spec.when:
                lines.append(f"- **When**: {spec.when}")
            lines.append("")
    else:
        lines.extend(["No output values are declared.", ""])
    if side_effects:
        lines.extend(["### Side Effects", ""])
        lines.extend(f"- {effect}" for effect in side_effects)
        lines.append("")
    if config is not None:
        report = validate_output_config(config)
        if not report.valid:
            messages = "; ".join(f"{d.code}: {d.message}" for d in report.errors)
            raise ValueError(f"Invalid output config: {messages}")
        lines.extend(["### Output Configuration", ""])
        for key in ("default_format", "supported_formats", "streaming", "chunk_size", "encoding", "compression"):
            if key in config:
                value = config[key]
                rendered = ", ".join(value) if isinstance(value, list) else str(value)
                lines.append(f"- **{key}**: {rendered}")
        if config.get("transformations"):
            lines.extend(["", "#### Transformations", "", "| Name | Kind | Description |", "|------|------|-------------|"])
            for item in config["transformations"]:
                lines.append(f"| {item.get('name', '')} | {item.get('kind', '')} | {item.get('description', '')} |")
        if config.get("chain"):
            chain = config["chain"]
            lines.extend(["", "#### Chain", ""])
            for key in ("next_module", "input_field", "auto_chain"):
                if key in chain:
                    lines.append(f"- **{key}**: {chain[key]}")
        lines.append("")
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines) + "\n"


def validate_outputs_section(content: str) -> ValidationReport:
    """Run full section parsing plus validation diagnostics."""
    section = parse_outputs(content)
    findings = list(section.diagnostics)
    if not section.present:
        if section.near_miss:
            findings.append(Finding("error", "OUTPUT-HEADING", f"Found heading '{section.near_miss}' but expected 'Outputs'"))
        else:
            findings.append(Finding("error", "OUTPUT-MISSING", "Missing required '## Outputs' section"))
        return ValidationReport(findings)
    findings.extend(validate_outputs(section.specs).diagnostics)
    if section.structured_entries:
        findings.extend(validate_structured_outputs(section.structured_entries).diagnostics)
    for config in section.configs:
        findings.extend(validate_output_config(config).diagnostics)
    return ValidationReport(findings)
```

## Tests

### Input

```yaml
content: |
  ## Outputs

  | Name | Type | Description |
  |------|------|-------------|
  | result | string | Processing result |
  | success | bool | Whether the operation succeeded |
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

### Test Cases

```python
def test_extract_and_validate_valid_outputs():
    content = (
        "## Outputs\n\n"
        "| Name | Type | Nullable | Example | Description |\n"
        "|------|------|----------|---------|-------------|\n"
        "| result | string | No | ok | Processing result |\n"
        "| error | string | Yes | - | Error message if failed |\n"
    )
    specs = extract_outputs(content)
    assert [spec.name for spec in specs] == ["result", "error"]
    assert specs[1].nullable is True and specs[0].nullable is False
    report = validate_outputs_section(content)
    assert report.valid and not report.warnings, report.diagnostics
    docs = document_outputs(specs)
    assert docs.startswith("## Output Values")
    assert "| `error` | `string` | Yes | No |" in docs


def test_unions_nested_and_side_effects():
    content = (
        "## Outputs\n\n"
        "| Name | Type | Nullable | Description |\n"
        "|------|------|----------|-------------|\n"
        "| user | dict | No | User object |\n"
        "| user.profile.name | string | No | Display name |\n"
        "| result | string|int|dict | No | Result value |\n"
        "| error | string | Yes | Error with a \\| pipe |\n\n"
        "**Side Effects:**\n"
        "- Sends notification email\n"
        "- Updates audit log\n"
    )
    section = parse_outputs(content)
    assert [spec.name for spec in section.specs] == ["user", "user.profile.name", "result", "error"]
    assert section.specs[2].type == "string|int|dict"
    assert section.specs[3].description == "Error with a | pipe"
    assert section.side_effects == ["Sends notification email", "Updates audit log"]
    report = validate_outputs_section(content)
    assert report.valid, report.diagnostics
    docs = document_outputs(section.specs, side_effects=section.side_effects)
    assert "### Side Effects" in docs and "- Updates audit log" in docs


def test_shorthand_and_section_errors():
    shorthand = "## Outputs\n\n- findings\n- evidence\n"
    section = parse_outputs(shorthand)
    assert len(section.specs) == 2 and all(spec.declared_via == "list" for spec in section.specs)
    report = validate_outputs_section(shorthand)
    assert report.valid and any(d.code == "OUTPUT-SHORTHAND" for d in report.warnings)
    assert any(d.code == "OUTPUT-MISSING" for d in validate_outputs_section("# Module\n").errors)
    assert any(d.code == "OUTPUT-HEADING" for d in validate_outputs_section("## Output Values\n\n| Name |\n|---|\n| x |\n").errors)
    assert any(d.code == "OUTPUT-EMPTY" for d in validate_outputs_section("## Outputs\n\n").errors)
    dup = validate_outputs_section("## Outputs\n\n| Name | Type | Description |\n|---|---|---|\n| x | string | A |\n\n## Outputs\n\n| Name | Type | Description |\n|---|---|---|\n| y | int | B |\n")
    assert any(d.code == "OUTPUT-DUPLICATE-SECTION" for d in dup.errors)


def test_table_errors_and_edge_cases():
    missing_cols = validate_outputs_section("## Outputs\n\n| Name | Type |\n|---|---|\n| x | string |\n")
    assert any(d.code == "OUTPUT-COLUMNS" for d in missing_cols.errors)
    bad_sep = validate_outputs_section("## Outputs\n\n| Name | Type | Description |\n| x | y | z |\n")
    assert any(d.code == "OUTPUT-SEPARATOR" for d in bad_sep.errors)
    bad_rows = (
        "## Outputs\n\n"
        "| Name | Type | Nullable | Description |\n"
        "|------|------|----------|-------------|\n"
        "| userData | string | No | Name |\n"
        "| class | text | maybe | Desc |\n"
        "| dup | string | No | |\n"
        "| dup | string | No | Duplicate |\n"
    )
    report = validate_outputs_section(bad_rows)
    codes = {d.code for d in report.errors}
    assert {"OUTPUT-NAME", "OUTPUT-TYPE", "OUTPUT-NULLABLE", "OUTPUT-DESCRIPTION", "OUTPUT-DUPLICATE"} <= codes
    row_bad = validate_outputs_section("## Outputs\n\n| Name | Type | Description |\n|---|---|---|\n| x | string |\n")
    assert any(d.code == "OUTPUT-ROW" for d in row_bad.errors)
    unknown = validate_outputs_section("## Outputs\n\n| Name | Type | Description | Extra |\n|---|---|---|---|\n| x | string | Desc | note |\n")
    assert unknown.valid and any(d.code == "OUTPUT-COLUMN-UNKNOWN" for d in unknown.warnings)
    when = validate_outputs_section("## Outputs\n\n| Name | Type | When | Description |\n|---|---|---|---|\n| error | string | On failure | Failure details |\n")
    assert when.valid, when.diagnostics
    assert extract_outputs("## Outputs\n\n| Name | Type | When | Description |\n|---|---|---|---|\n| error | string | On failure | Failure details |\n")[0].optional is True


def test_structured_entries_and_configuration():
    entries = [
        {"name": "results", "type": "array", "description": "Processed records", "optional": False},
        {"name": "errors", "type": "array", "description": "Failed records", "optional": True},
    ]
    assert validate_structured_outputs(entries).valid
    assert any(d.code == "OUTPUT-ENTRY" for d in validate_output_entry({**entries[0], "extra": 1}).errors)
    assert any(d.code == "OUTPUT-ENTRY" for d in validate_output_entry({"name": "x", "type": "null"}).errors)
    assert any(d.code == "OUTPUT-ENTRY" for d in validate_structured_outputs([entries[0], entries[0]]).errors)
    config = {
        "default_format": "json",
        "supported_formats": ["json", "csv", "yaml"],
        "streaming": True,
        "chunk_size": 500,
        "encoding": "utf-8",
        "compression": "gzip",
        "transformations": [
            {"name": "dedupe", "kind": "deduplicate", "description": "Remove duplicate records"},
            {"name": "sort_by_date", "kind": "sort", "config": {"field": "created_at"}},
        ],
        "chain": {"next_module": "reporter", "input_field": "records", "auto_chain": True},
    }
    report = validate_output_config(config)
    assert report.valid, report.diagnostics
    assert any(d.code == "OUTPUT-CONFIG" for d in validate_output_config({**config, "chunk_size": 0}).errors)
    assert any(d.code == "OUTPUT-CONFIG" for d in validate_output_config({**config, "supported_formats": ["bmp"]}).errors)
    assert any(d.code == "OUTPUT-TRANSFORM" for d in validate_output_config({**config, "transformations": [{"name": "x", "kind": "explode"}]}).errors)
    docs = document_outputs(entries, config=config)
    assert "### Output Configuration" in docs and "#### Transformations" in docs


def test_json_schema_block():
    content = (
        "## Outputs\n\n"
        "```json\n"
        "{\"outputs\": [{\"name\": \"result\", \"type\": \"string\"}], "
        "\"output_config\": {\"default_format\": \"json\", \"streaming\": false}}\n"
        "```\n"
    )
    section = parse_outputs(content)
    assert len(section.structured_entries) == 1 and len(section.configs) == 1
    report = validate_outputs_section(content)
    assert report.valid, report.diagnostics
    broken = validate_outputs_section("## Outputs\n\n```json\n{\n```\n")
    assert any(d.code == "OUTPUT-CODEBLOCK" for d in broken.errors)
```

## Examples

### Simple Outputs

```markdown
## Outputs

| Name | Type | Description |
|------|------|-------------|
| result | string | Processing result |
| success | bool | Whether the operation succeeded |
```

### Nullable and Error Outputs

```markdown
## Outputs

| Name | Type | Nullable | Description |
|------|------|----------|-------------|
| success | bool | No | Whether the operation succeeded |
| data | dict | Yes | Result data, null on error |
| error | string | Yes | Error message, null on success |
| error_code | string | Yes | Error code, null on success |
```

### Nested, Union, and Conditional Outputs

```markdown
## Outputs

| Name | Type | Nullable | When | Description |
|------|------|----------|------|-------------|
| user | dict | No | Always | User object |
| user.profile.name | string | No | Always | Display name |
| items | list | No | Always | Result items |
| next_cursor | string | Yes | More pages | Pagination cursor |
```

Types may be unions written with the pipe character, such as `dict|list|None` or
`string|int`. The parser merges unescaped pipes in the Type column and preserves
escaped pipes in description cells.

### Side Effects and Configuration

```markdown
## Outputs

| Name | Type | Description |
|------|------|-------------|
| success | bool | Whether the operation succeeded |
| email_id | string | Identifier of the sent message |

**Side Effects:**
- Sends email to the recipient
- Updates the delivery audit log
```

```yaml
default_format: json
supported_formats:
  - json
  - csv
  - yaml
streaming: true
chunk_size: 500
transformations:
  - name: dedupe
    kind: deduplicate
    description: Remove duplicate records by ID
  - name: sort_by_date
    kind: sort
    description: Sort by creation date descending
chain:
  next_module: reporter
  input_field: records
  auto_chain: true
```

### Structured JSON Output Schema

```json
{
  "outputs": [
    {"name": "results", "type": "array", "description": "Processed records"},
    {"name": "metadata", "type": "object", "description": "Count and duration"},
    {"name": "errors", "type": "array", "description": "Failed records", "optional": true}
  ],
  "output_config": {
    "default_format": "json",
    "supported_formats": ["json", "csv"],
    "streaming": true,
    "chunk_size": 1000
  }
}
```

## Conformance

- [ ] Exactly one `## Outputs` section with the exact heading name is validated.
- [ ] Tables require Name, Type, and Description columns.
- [ ] Missing or malformed separators produce `OUTPUT-SEPARATOR`.
- [ ] Rows with mismatched cell counts produce `OUTPUT-ROW`.
- [ ] Unescaped union pipes in the Type column become one type expression.
- [ ] Escaped pipes inside cells are unescaped without splitting columns.
- [ ] Output names enforce snake_case, dot notation, reserved words, and uniqueness.
- [ ] Nullable, Optional, and When columns are parsed and contextualized correctly.
- [ ] Side effects after `**Side Effects:**` are extracted as deterministic bullets.
- [ ] Structured OutputEntry mappings enforce schema types, keys, and uniqueness.
- [ ] OutputConfig enforces formats, encoding, compression, chunk size, and chain fields.
- [ ] Transformations enforce name, kind enum, description length, and config object shape.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Missing section | No Outputs heading | `OUTPUT-MISSING` | Add `## Outputs` after Inputs or Rules |
| Near-miss heading | Heading is `Output Values` | `OUTPUT-HEADING` | Rename to exactly `Outputs` |
| Duplicate section | Two Outputs sections | `OUTPUT-DUPLICATE-SECTION` | Merge tables under one heading |
| Missing columns | Table omits Description | `OUTPUT-COLUMNS` | Use Name, Type, Description columns |
| Bad separator | Alignment row missing or wrong width | `OUTPUT-SEPARATOR` | Use three dashes per header column |
| Row width mismatch | Unescaped pipe in a description cell | `OUTPUT-ROW` | Escape the pipe with a backslash |
| Invalid name | CamelCase, hyphen, or reserved word | `OUTPUT-NAME` | Use snake_case or dotted snake_case |
| Invalid type | Unknown type or empty union member | `OUTPUT-TYPE` | Use documented scalar or union types |
| Bad nullable flag | Cell contains maybe or yes | `OUTPUT-NULLABLE` | Use exact `Yes` or `No` |
| Empty description | Description cell blank | `OUTPUT-DESCRIPTION` | Explain what the value contains |
| Duplicate name | Same output declared twice | `OUTPUT-DUPLICATE` | Keep one declaration per output |
| Invalid entry | Unknown key or schema-disallowed type | `OUTPUT-ENTRY` | Align entry with OutputEntry schema |
| Invalid config | Bad format, encoding, or chunk size | `OUTPUT-CONFIG` | Use documented enums and positive chunk size |
| Invalid transformation | Unknown kind or missing name | `OUTPUT-TRANSFORM` | Use documented transformation kinds |
| Broken code block | Malformed JSON or TOML | `OUTPUT-CODEBLOCK` | Fix block syntax or pass parsed mappings |

## Quick Reference

| Function | Purpose |
|----------|---------|
| `parse_outputs(content)` | Return OutputSection with specs, effects, configs, diagnostics |
| `extract_outputs(content)` | Return parsed OutputSpec list |
| `validate_outputs_section(content)` | Run parse and validation diagnostics |
| `validate_outputs(specs)` | Validate table-derived output specifications |
| `validate_output_entry(entry)` | Validate one structured OutputEntry mapping |
| `validate_output_config(config)` | Validate OutputConfig including transformations |
| `validate_transformation(item)` | Validate one Transformation mapping |
| `normalize_outputs(outputs)` | Return canonical OutputSpec list |
| `document_outputs(outputs, ...)` | Render outputs, side effects, and configuration |

### Table Header Cheat Sheet

| Column | Required | Values |
|--------|----------|--------|
| Name | Yes | snake_case, dotted path, or dynamic marker |
| Type | Yes | Scalar type, alias, or pipe union |
| Description | Yes | Non-empty human explanation |
| Nullable | No | `Yes` or `No` |
| Optional | No | `Yes` or `No` |
| Example | No | Example value |
| When | No | Condition for producing the output |

## Related Modules

- [Inputs Section](inputs.mam) defines the parameter contract consumed by the module.
- [Purpose Section](purpose.mam) explains the module objective behind these outputs.
- [Tests Section](tests.mam) asserts expected output values and error cases.
- [Examples Section](examples.mam) shows realistic output payloads.
- [Workflow Section](workflow.mam) describes how outputs are produced and chained.
- [Metadata Section](metadata.mam) can declare structured front matter outputs.

## References

- [MAM Specification v2.0.0](../SPEC.md)
- [Outputs Section Schema](../schema/sections/outputs.schema.json)
- [Outputs Grammar](../grammar/section-grammar.bnf)
- [Reference Outputs Section Documentation](outputs.md)
- [JSON Schema](https://json-schema.org/)
- [OpenAPI Specification](https://swagger.io/specification/)
