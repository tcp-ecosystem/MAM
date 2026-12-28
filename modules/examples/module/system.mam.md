---
# MAM Metadata
id: examples-module
name: Module System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composition root for the module example: wires CSV parsing, JSON transformation,
  date and duration arithmetic, numeric statistics, and text statistics into one
  deterministic offline system with registry contracts, graph diagnostics,
  inventory reporting, and a pure end-to-end data and text demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - module

dependencies:
  - name: example-module
    version: ">=2.0.0"
  - name: example-csv-parser
    version: ">=2.0.0"
  - name: example-json-transform
    version: ">=2.0.0"
  - name: example-date-utils
    version: ">=2.0.0"
  - name: example-stats-utils
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Module System

## Purpose

The Module System is the composition root for the `module` example folder. It wires the five
independent pure modules under `modules/` into one deterministic offline pipeline: CSV parsing
and rendering produces structured records, JSON transformation validates and flattens those
records, date and duration utilities normalize their dates, numeric statistics summarize their
measurements, and text statistics produce a canonical summary of the resulting report.

The system maintains a typed registry with contracts, purity guarantees, inputs, outputs,
requirements, and directed edges. Before running any mode it validates duplicate module ids,
duplicate local capabilities, capability ownership conflicts, empty fields, unknown or self
requirements, duplicate requirements, dangling, self, or duplicate edges, and cycles, then
computes a deterministic topological order. It exposes `validate`, `inventory`, and `demo` modes
through `run_system(...)`; demo mode uses embedded reference handlers that implement the same
validated contracts as the five modules and records one trace step per capability.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `csv`, `expected`, `date`, `duration`, `end_date`, `holidays`, `samples`, `percentile`, `method` |
| csv | string | No | CSV document parsed in demo mode; defaults to a three-record team table |
| expected | json | No | Expected JSON document diffed against the derived dataset |
| date | string | No | ISO start date for duration arithmetic; defaults to `2024-01-31` |
| duration | string | No | ISO 8601 duration added to `date`; defaults to `P1M2D` |
| end_date | string | No | ISO end date for business-day counts; defaults to `2024-03-01` |
| holidays | array | No | ISO dates excluded from business days; defaults to `["2024-02-19"]` |
| samples | array | No | Finite numeric samples for statistics; defaults to seven values |
| percentile | number | No | Percentile in `[0, 100]` evaluated in demo mode; defaults to `90` |
| method | string | No | Percentile method: `linear`, `nearest_rank`, `lower`, `higher`, or `midpoint` |

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| status | string | Yes | `ok` on success, otherwise `error` |
| mode | string | Yes | Requested execution mode |
| modules | array | Yes | Declared module ids in registry order |
| order | array | Yes | Deterministic dependency-respecting module order |
| capabilities | array | Yes | Sorted union of module and system capabilities |
| edges | array | Yes | Directed composition edges between modules |
| dependencies | object | Yes | Declared requirements for each module |
| diagnostics | array | Yes | Structured validation and demo diagnostics |
| errors | array | Yes | Formatted error strings, empty when healthy |
| warnings | array | Yes | Formatted warning strings, empty when healthy |
| inventory | object | No | Module, capability ownership, handler, and ordering inventory |
| result | object | No | Structured demo outcomes for CSV, JSON, date, stats, and text stages |
| trace | array | Yes | Ordered capability steps recorded for the requested mode |

## Modules

| Module ID | Name | Capabilities | Contract |
|-----------|------|--------------|----------|
| `example-csv-parser` | CSV Parser Module | `parse_csv`, `detect_dialect`, `render_csv`, `validate_table` | Dialect detection, parsing, validation, rendering |
| `example-json-transform` | JSON Transform Module | `flatten_json`, `unflatten_json`, `diff_json`, `validate_json_value` | JSON validation, flattening, reconstruction, diff |
| `example-date-utils` | Date and Duration Module | `parse_iso_date`, `add_duration`, `format_date`, `business_days` | ISO dates, durations, formatting, business days |
| `example-stats-utils` | Numeric Statistics Module | `compute_mean`, `compute_median`, `compute_percentile`, `describe_samples` | Descriptive statistics and percentile methods |
| `example-module` | Text Statistics | `analyze`, `summarize` | Text metrics and canonical one-line summary |

## Capabilities

### compose

Assemble the five module descriptors into one ordered composition with contracts, purity
guarantees, inputs, outputs, requirements, and directed edges derived from prerequisites.

### inventory

Report module count, deterministic order, contracts, purity guarantees, inputs, outputs,
requirements, capability ownership, handler names, and composition edges as structured data.

### orchestrate

Validate the registry and run a deterministic end-to-end pipeline through CSV, JSON, date, numeric
statistics, and text statistics reference handlers, with one ordered trace step per capability.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, capability
conflicts, empty fields, unknown, self, or repeated requirements, dangling, self, or duplicate
edges, and cycles without running demo work.

## Rules

- Every module id must be unique, non-empty, and kebab-case, with non-empty metadata and inputs.
- Capability names must be unique across modules and disjoint from the system capabilities.
- Requirements and edges must reference declared modules and never the declaring module itself.
- Every declared module capability must have exactly one embedded handler in `REFERENCE_HANDLERS`.
- The composition graph must be acyclic and ordered deterministically.
- Demo mode rejects unknown payload keys and malformed values with structured errors only.
- Every mode is deterministic, stdlib-only, and offline with no filesystem writes or secrets.

## Workflow

```mermaid
flowchart LR
    CSV[CSV Parser] --> JSON[JSON Transform]
    JSON --> DATE[Date and Duration]
    DATE --> STATS[Numeric Statistics]
    STATS --> TEXT[Text Statistics]
    TEXT --> Report[System Result and Trace]
```

## Python

```python
"""Deterministic composition root for the five pure module examples."""

from __future__ import annotations

import calendar
import csv
import heapq
import io
import math
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any, Callable, Iterable, Mapping, Sequence

SYSTEM_ID = "examples-module"
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
PURITY_GUARANTEE = "pure, stateless, deterministic, offline; no I/O or global state"
DEFAULT_CSV = (
    "name,role,city,score\n"
    "Ada Lovelace,analyst,London,98\n"
    "Grace Hopper,engineer,New York,95\n"
    'Alan Turing,"researcher, cryptographer",London,97\n'
)
DEFAULT_DATE = "2024-01-31"
DEFAULT_DURATION = "P1M2D"
DEFAULT_END_DATE = "2024-03-01"
DEFAULT_HOLIDAYS = ("2024-02-19",)
DEFAULT_SAMPLES = (12, 15, 15, 22, 18, 9, 40)
DEFAULT_PERCENTILE = 90
DEFAULT_METHOD = "linear"
DEMO_OPTIONS = (
    "csv", "expected", "date", "duration", "end_date", "holidays",
    "samples", "percentile", "method",
)


class SystemError(ValueError):
    """Raised when system input or a mode violates the contract."""


class HandlerError(ValueError):
    """Structured validation failure raised by an embedded reference handler."""

    def __init__(self, code: str, field_name: str, message: str) -> None:
        self.code, self.field, self.message = code, field_name, message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or orchestration diagnostic."""

    severity: str
    code: str
    message: str
    source: str = SYSTEM_ID

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


def _err(code: str, message: str, source: str = SYSTEM_ID) -> Diagnostic:
    return Diagnostic("error", code, message, source)


@dataclass(frozen=True)
class ModuleSpec:
    """Static contract and wiring metadata for one composed module."""

    id: str
    name: str
    contract: str
    focus: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    purity: str = PURITY_GUARANTEE
    version: str = "2.0.0"


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        "example-csv-parser", "CSV Parser Module",
        "Strict CSV dialect detection, parsing, validation, and rendering",
        "Delimited table ingestion and canonical serialization",
        ("parse_csv", "detect_dialect", "render_csv", "validate_table"),
        ("text", "delimiter", "quotechar", "has_header", "trim_whitespace", "skip_empty_rows"),
        ("table", "dialect", "report", "csv_text"),
    ),
    ModuleSpec(
        "example-json-transform", "JSON Transform Module",
        "JSON value validation, path flattening, reconstruction, and structural diff",
        "Record validation, flattening, and change detection",
        ("flatten_json", "unflatten_json", "diff_json", "validate_json_value"),
        ("value", "left", "right", "separator", "ignore_key_order", "numeric_tolerance"),
        ("report", "flat", "restored", "diff"),
        requires=("example-csv-parser",),
    ),
    ModuleSpec(
        "example-date-utils", "Date and Duration Module",
        "Strict ISO date and duration parsing, arithmetic, formatting, and business days",
        "Calendar-aware scheduling primitives",
        ("parse_iso_date", "add_duration", "format_date", "business_days"),
        ("value", "duration", "style", "start", "end", "holidays", "inclusive"),
        ("date_value", "duration_value", "formatted", "business_days"),
        requires=("example-json-transform",),
    ),
    ModuleSpec(
        "example-stats-utils", "Numeric Statistics Module",
        "Deterministic descriptive statistics with selectable percentile methods",
        "Sample summarization and outlier detection",
        ("compute_mean", "compute_median", "compute_percentile", "describe_samples"),
        ("samples", "percentile", "method"),
        ("mean", "median", "percentile", "summary"),
        requires=("example-date-utils",),
    ),
    ModuleSpec(
        "example-module", "Text Statistics",
        "Deterministic text metrics and canonical one-line summary",
        "Word, character, line, and summary reporting",
        ("analyze", "summarize"), ("text",),
        ("characters", "words", "lines", "longest_word", "summary"),
        requires=("example-stats-utils",),
    ),
)
MODULES = [spec.id for spec in MODULE_SPECS]
EDGES = [[spec.requires[0], spec.id] for spec in MODULE_SPECS if spec.requires]
MODULE_CAPABILITIES = sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities})
CAPABILITIES = sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES))


def _require_text(value: Any, field_name: str = "text") -> str:
    if not isinstance(value, str):
        raise HandlerError("INVALID_TEXT", field_name, f"{field_name} must be a string")
    if len(value) > 1_000_000:
        raise HandlerError("TEXT_TOO_LONG", field_name, f"{field_name} is too long")
    return value


def _require_bool(value: Any, field_name: str) -> bool:
    if not isinstance(value, bool):
        raise HandlerError("INVALID_BOOLEAN", field_name, f"{field_name} must be a boolean")
    return value


def _require_csv_char(value: Any, field_name: str, code: str) -> str:
    if not isinstance(value, str) or len(value) != 1 or value in ("\r", "\n", "\x00"):
        raise HandlerError(code, field_name, f"{field_name} must be one unsafe-free character")
    return value


def _csv_lineterminator(text: str) -> str:
    if "\r\n" in text:
        return "\r\n"
    return "\r" if "\r" in text and "\n" not in text else "\n"


CSV_DELIMITERS = (",", ";", "\t", "|")
CSV_QUOTECHARS = ('"', "'")


def ref_detect_dialect(sample: str) -> dict[str, Any]:
    """Infer delimiter, quote character, and line terminator from a CSV sample."""
    validated = _require_text(sample, "sample")
    if not validated.strip():
        raise HandlerError("EMPTY_SAMPLE", "sample", "sample must not be empty")
    best_score: tuple[int, float, int, int, int] | None = None
    best_delimiter, best_quotechar = ",", '"'
    for delimiter_index, delimiter in enumerate(CSV_DELIMITERS):
        for quote_index, quotechar in enumerate(CSV_QUOTECHARS):
            widths: list[int] = []
            try:
                reader = csv.reader(
                    io.StringIO(validated, newline=""), delimiter=delimiter,
                    quotechar=quotechar, doublequote=True, skipinitialspace=False,
                    strict=False,
                )
                for row in reader:
                    if row and not (len(row) == 1 and row[0] == ""):
                        widths.append(len(row))
                    if len(widths) >= 200:
                        break
            except csv.Error:
                continue
            if not widths:
                continue
            counts = Counter(widths)
            modal_width, modal_count = max(counts.items(), key=lambda item: (item[1], item[0]))
            score = (
                1 if modal_width > 1 else 0, round(modal_count / len(widths), 9),
                modal_width, -delimiter_index, -quote_index,
            )
            if best_score is None or score > best_score:
                best_score, best_delimiter, best_quotechar = score, delimiter, quotechar
    if best_score is None:
        raise HandlerError("MALFORMED_SAMPLE", "sample", "no candidate dialect parsed")
    return {"delimiter": best_delimiter, "quotechar": best_quotechar,
            "lineterminator": _csv_lineterminator(validated),
            "doublequote": True, "skipinitialspace": False}


def ref_parse_csv(
    text: str, delimiter: str | None = None, quotechar: str | None = None,
    has_header: bool = True, trim_whitespace: bool = False,
    skip_empty_rows: bool = False,
) -> dict[str, Any]:
    """Parse CSV text into a table dictionary with headers, rows, and dialect."""
    validated = _require_text(text, "text")
    has_header = _require_bool(has_header, "has_header")
    trim_whitespace = _require_bool(trim_whitespace, "trim_whitespace")
    skip_empty_rows = _require_bool(skip_empty_rows, "skip_empty_rows")
    explicit_delimiter = (
        _require_csv_char(delimiter, "delimiter", "INVALID_DELIMITER")
        if delimiter is not None else None
    )
    explicit_quotechar = (
        _require_csv_char(quotechar, "quotechar", "INVALID_QUOTECHAR")
        if quotechar is not None else None
    )
    if (explicit_delimiter is None or explicit_quotechar is None) and validated.strip():
        detected = ref_detect_dialect(validated)
        parsed_delimiter = explicit_delimiter or detected["delimiter"]
        parsed_quotechar = explicit_quotechar or detected["quotechar"]
    else:
        parsed_delimiter = explicit_delimiter or ","
        parsed_quotechar = explicit_quotechar or '"'
    if parsed_delimiter == parsed_quotechar:
        raise HandlerError("INVALID_DIALECT", "delimiter", "delimiter and quotechar must differ")
    dialect = {"delimiter": parsed_delimiter, "quotechar": parsed_quotechar,
               "lineterminator": _csv_lineterminator(validated),
               "doublequote": True, "skipinitialspace": False}
    raw_rows: list[list[str]] = []
    reader = csv.reader(
        io.StringIO(validated, newline=""), delimiter=parsed_delimiter,
        quotechar=parsed_quotechar, doublequote=True, skipinitialspace=False, strict=True,
    )
    try:
        for row in reader:
            cells = [cell.strip() for cell in row] if trim_whitespace else list(row)
            if skip_empty_rows and (not cells or (len(cells) == 1 and cells[0] == "")):
                continue
            raw_rows.append(cells)
            if len(raw_rows) > 100_001:
                raise HandlerError("ROW_LIMIT_EXCEEDED", "text", "row count exceeds 100000")
    except csv.Error as exc:
        raise HandlerError("MALFORMED_CSV", "text", f"malformed CSV input: {exc}") from exc
    if has_header and raw_rows:
        return {"headers": raw_rows[0], "rows": raw_rows[1:], "dialect": dialect}
    return {"headers": [], "rows": raw_rows, "dialect": dialect}


def ref_validate_table(table: Mapping[str, Any]) -> dict[str, Any]:
    """Validate table structure and contents into a structured report."""
    if not isinstance(table, Mapping):
        raise HandlerError("INVALID_TABLE", "table", "table must be a mapping")
    raw_headers, raw_rows = table.get("headers", []), table.get("rows", [])
    if not isinstance(raw_headers, (list, tuple)):
        raise HandlerError("INVALID_TABLE", "headers", "headers must be a list or tuple")
    if not isinstance(raw_rows, (list, tuple)):
        raise HandlerError("INVALID_TABLE", "rows", "rows must be a list or tuple")
    headers = list(raw_headers)
    issues: list[dict[str, Any]] = []

    def add(code: str, message: str, row: int | None = None, column: int | None = None) -> None:
        issues.append({"code": code, "message": message, "row": row, "column": column})

    if not headers and not raw_rows:
        add("EMPTY_TABLE", "table contains no headers and no rows")
    seen: dict[str, int] = {}
    for column, header in enumerate(headers, start=1):
        if not isinstance(header, str):
            add("INVALID_HEADER", f"header at column {column} must be a string", None, column)
            continue
        if "\x00" in header:
            add("NUL_BYTE", f"header at column {column} contains a NUL byte", None, column)
        if "\n" in header or "\r" in header:
            add("HEADER_NEWLINE", f"header at column {column} contains a line break", None, column)
        if not header.strip():
            add("EMPTY_HEADER", "header must not be empty or whitespace-only", None, column)
        elif header in seen:
            add("DUPLICATE_HEADER", f"duplicate header {header!r}; first at {seen[header]}", None, column)
        else:
            seen[header] = column
    widths = [len(row) if isinstance(row, (list, tuple)) else 0 for row in raw_rows]
    expected_width = len(headers) if headers else max(widths, default=0)
    for row_index, row in enumerate(raw_rows, start=1):
        if not isinstance(row, (list, tuple)):
            add("INVALID_ROW", f"row {row_index} must be a list or tuple", row_index)
            continue
        if len(row) != expected_width:
            add("RAGGED_ROW", f"row {row_index} has {len(row)} cells; expected {expected_width}", row_index)
        for column, cell in enumerate(row, start=1):
            if not isinstance(cell, str):
                add("INVALID_CELL", f"row {row_index} column {column} must be a string", row_index, column)
            elif "\x00" in cell:
                add("NUL_BYTE", f"row {row_index} column {column} contains a NUL byte", row_index, column)
    return {"valid": not issues, "issues": issues, "row_count": len(raw_rows),
            "column_count": expected_width}


def ref_render_csv(
    table: Mapping[str, Any], delimiter: str | None = None,
    quotechar: str | None = None, lineterminator: str | None = None,
    include_headers: bool = True, quote_all: bool = False,
) -> str:
    """Serialize a table to CSV text with explicit dialect options."""
    if not isinstance(table, Mapping):
        raise HandlerError("INVALID_TABLE", "table", "table must be a mapping")
    raw_headers, rows = table.get("headers", []), table.get("rows", [])
    if not isinstance(raw_headers, (list, tuple)) or not isinstance(rows, (list, tuple)):
        raise HandlerError("INVALID_TABLE", "table", "headers and rows must be lists")
    dialect = table.get("dialect") if isinstance(table.get("dialect"), Mapping) else {}
    rendered_delimiter = (
        _require_csv_char(delimiter, "delimiter", "INVALID_DELIMITER")
        if delimiter is not None
        else _require_csv_char(dialect.get("delimiter", ","), "delimiter", "INVALID_DELIMITER")
    )
    rendered_quotechar = (
        _require_csv_char(quotechar, "quotechar", "INVALID_QUOTECHAR")
        if quotechar is not None
        else _require_csv_char(dialect.get("quotechar", '"'), "quotechar", "INVALID_QUOTECHAR")
    )
    rendered_lineterminator = (
        lineterminator if lineterminator is not None
        else dialect.get("lineterminator", "\n")
    )
    if rendered_lineterminator not in ("\n", "\r\n", "\r"):
        raise HandlerError("INVALID_LINETERMINATOR", "lineterminator", "invalid line terminator")
    if rendered_delimiter == rendered_quotechar:
        raise HandlerError("INVALID_DIALECT", "delimiter", "delimiter and quotechar must differ")
    include_headers = _require_bool(include_headers, "include_headers")
    quote_all = _require_bool(quote_all, "quote_all")

    def clean_row(row: Any, label: str) -> list[str]:
        if not isinstance(row, (list, tuple)):
            raise HandlerError("INVALID_ROW", label, f"{label} must be a list or tuple")
        cells: list[str] = []
        for cell in row:
            if not isinstance(cell, str) or "\x00" in cell:
                raise HandlerError("INVALID_CELL", label, f"{label} contains an invalid cell")
            cells.append(cell)
        return cells

    buffer = io.StringIO(newline="")
    writer = csv.writer(
        buffer, delimiter=rendered_delimiter, quotechar=rendered_quotechar,
        lineterminator=rendered_lineterminator,
        quoting=csv.QUOTE_ALL if quote_all else csv.QUOTE_MINIMAL, doublequote=True,
    )
    if include_headers and raw_headers:
        writer.writerow(clean_row(raw_headers, "headers"))
    for row_index, row in enumerate(rows, start=1):
        writer.writerow(clean_row(row, f"row {row_index}"))
    return buffer.getvalue()


def _ref_json_pointer(key: str) -> str:
    return key.replace("~", "~0").replace("/", "~1")


def ref_validate_json_value(
    value: Any, max_depth: int = 64, path: str = "$",
) -> dict[str, Any]:
    """Validate a value against the JSON data model within a depth limit."""
    if isinstance(max_depth, bool) or not isinstance(max_depth, int) or not 1 <= max_depth <= 100:
        raise HandlerError("INVALID_MAX_DEPTH", "max_depth", "max_depth must be 1..100")
    if not isinstance(path, str):
        raise HandlerError("INVALID_PATH", "path", "path must be a string")
    issues: list[dict[str, str]] = []
    active: set[int] = set()

    def add(current_path: str, code: str, message: str) -> None:
        if len(issues) < 100:
            issues.append({"path": current_path, "code": code, "message": message})

    def walk(node: Any, current_path: str, depth: int) -> None:
        if len(issues) >= 100 or node is None or isinstance(node, (bool, str, int)):
            return
        if isinstance(node, float):
            if not math.isfinite(node):
                add(current_path, "NON_FINITE_NUMBER", "number must be finite")
            return
        if isinstance(node, (dict, list)):
            next_depth = depth + 1
            if next_depth > max_depth:
                add(current_path, "MAX_DEPTH_EXCEEDED", "max_depth exceeded")
                return
            identifier = id(node)
            if identifier in active:
                add(current_path, "CIRCULAR_REFERENCE", "circular reference detected")
                return
            active.add(identifier)
            try:
                if isinstance(node, dict):
                    for key, child in node.items():
                        if not isinstance(key, str):
                            add(current_path, "INVALID_KEY", "object key must be a string")
                        else:
                            walk(child, f"{current_path}/{_ref_json_pointer(key)}", next_depth)
                else:
                    for index, child in enumerate(node):
                        walk(child, f"{current_path}/{index}", next_depth)
            finally:
                active.remove(identifier)
            return
        add(current_path, "UNSUPPORTED_TYPE", f"unsupported type: {type(node).__name__}")

    walk(value, path, 0)
    return {"valid": not issues, "issues": issues}


def _require_valid_json(value: Any, field_name: str, max_depth: int = 64) -> None:
    report = ref_validate_json_value(value, max_depth=max_depth)
    if not report["valid"]:
        issue = report["issues"][0]
        raise HandlerError(issue["code"], field_name, f"{field_name}: {issue['message']}")


def _require_separator(separator: Any) -> str:
    if (not isinstance(separator, str) or len(separator) != 1
            or separator in "\\[]" or separator.isalnum() or separator.isspace()
            or not separator.isprintable()):
        raise HandlerError("INVALID_SEPARATOR", "separator", "invalid separator")
    return separator


def _ref_encode_key(key: str, separator: str) -> str:
    if key == "":
        return "\\0"
    parts: list[str] = []
    for character in key:
        if character == "\\":
            parts.append("\\\\")
        elif character in (separator, "[", "]"):
            parts.append("\\" + character)
        else:
            parts.append(character)
    return "".join(parts)


def _ref_decode_key(encoded: str, separator: str) -> str:
    if encoded == "\\0":
        return ""
    decoded: list[str] = []
    index = 0
    while index < len(encoded):
        character = encoded[index]
        if character != "\\":
            if character in "[]":
                raise HandlerError("INVALID_PATH", "path", "unescaped bracket in key")
            decoded.append(character)
            index += 1
            continue
        if index + 1 >= len(encoded):
            raise HandlerError("INVALID_PATH", "path", "dangling escape in key")
        following = encoded[index + 1]
        if following not in ("\\", separator, "[", "]"):
            raise HandlerError("INVALID_PATH", "path", f"invalid escape \\{following}")
        decoded.append(following)
        index += 2
    return "".join(decoded)


def _ref_parse_path(path: str, separator: str) -> list[str | int]:
    if path == "":
        return []
    tokens: list[str | int] = []
    index, length = 0, len(path)
    while True:
        encoded: list[str] = []
        while index < length:
            character = path[index]
            if character == "\\":
                if index + 1 >= length:
                    raise HandlerError("INVALID_PATH", "path", "dangling escape in path")
                encoded.append(path[index:index + 2])
                index += 2
                continue
            if character == separator or character == "[":
                break
            if character == "]":
                raise HandlerError("INVALID_PATH", "path", "unexpected closing bracket")
            encoded.append(character)
            index += 1
        if encoded:
            tokens.append(_ref_decode_key("".join(encoded), separator))
        elif tokens or (index < length and path[index] == separator):
            raise HandlerError("INVALID_PATH", "path", "empty path segment")
        while index < length and path[index] == "[":
            end = path.find("]", index + 1)
            if end == -1:
                raise HandlerError("INVALID_PATH", "path", "unterminated list index")
            digits = path[index + 1:end]
            if not digits.isdigit() or (len(digits) > 1 and digits.startswith("0")):
                raise HandlerError("INVALID_PATH", "path", "invalid list index")
            tokens.append(int(digits))
            index = end + 1
        if index == length:
            break
        if path[index] != separator:
            raise HandlerError("INVALID_PATH", "path", "expected separator")
        index += 1
        if index == length:
            raise HandlerError("INVALID_PATH", "path", "path must not end with separator")
    return tokens


def ref_flatten_json(
    value: Any, separator: str = ".", max_depth: int = 64, keep_empty: bool = False,
) -> dict[str, Any]:
    """Flatten a JSON value into a mapping of encoded paths to leaves."""
    sep, keep = _require_separator(separator), _require_bool(keep_empty, "keep_empty")
    report = ref_validate_json_value(value, max_depth=max_depth)
    if not report["valid"]:
        issue = report["issues"][0]
        raise HandlerError(issue["code"], "value", issue["message"])
    flattened: dict[str, Any] = {}

    def visit(node: Any, path: str, depth: int) -> None:
        if isinstance(node, (dict, list)):
            next_depth = depth + 1
            if next_depth > max_depth:
                raise HandlerError("MAX_DEPTH_EXCEEDED", "max_depth", "max_depth exceeded")
            if not node:
                if keep:
                    flattened[path] = node
                return
            if isinstance(node, dict):
                for key, child in node.items():
                    segment = _ref_encode_key(key, sep)
                    visit(child, segment if path == "" else path + sep + segment, next_depth)
            else:
                for index, child in enumerate(node):
                    visit(child, f"{path}[{index}]", next_depth)
            return
        flattened[path] = node

    visit(value, "", 0)
    return flattened


class _Leaf:
    __slots__ = ("value",)

    def __init__(self, value: Any) -> None:
        self.value = value


_SENTINEL = object()


def ref_unflatten_json(flat: Mapping[str, Any], separator: str = ".") -> Any:
    """Reconstruct a JSON value from a flattened path mapping."""
    sep = _require_separator(separator)
    if not isinstance(flat, Mapping):
        raise HandlerError("INVALID_FLAT", "flat", "flat must be a dictionary")
    if not flat:
        return {}
    entries: list[tuple[str, list[str | int], Any]] = []
    for path, leaf in flat.items():
        if not isinstance(path, str):
            raise HandlerError("INVALID_PATH", "flat", "flat keys must be strings")
        _require_valid_json(leaf, "flat")
        entries.append((path, _ref_parse_path(path, sep), leaf))
    root: Any = _SENTINEL
    root_kind: str | None = None

    def conflict(path: str, detail: str) -> HandlerError:
        return HandlerError("PATH_CONFLICT", "flat", f"conflicting path {path!r}: {detail}")

    for path, tokens, leaf in entries:
        if not tokens:
            if root_kind is not None:
                raise conflict(path, "duplicate root value")
            root_kind, root = "leaf", _Leaf(leaf)
            continue
        if root_kind == "leaf":
            raise conflict(path, "root is already a leaf")
        desired = "list" if isinstance(tokens[0], int) else "dict"
        if root_kind is None:
            root_kind, root = desired, ([] if desired == "list" else {})
        elif root_kind != desired:
            raise conflict(path, "conflicting root container types")
        current: Any = root
        for position, token in enumerate(tokens):
            final = position == len(tokens) - 1
            next_token = tokens[position + 1] if not final else None
            if isinstance(token, int):
                if not isinstance(current, list):
                    raise conflict(path, "list index inside an object")
                while len(current) <= token:
                    current.append(_SENTINEL)
                if final:
                    if current[token] is not _SENTINEL:
                        raise conflict(path, "list slot already occupied")
                    current[token] = _Leaf(leaf)
                else:
                    existing = current[token]
                    if existing is _SENTINEL:
                        existing = [] if isinstance(next_token, int) else {}
                        current[token] = existing
                    elif isinstance(existing, _Leaf):
                        raise conflict(path, "descendant under leaf")
                    current = existing
            else:
                if not isinstance(current, dict):
                    raise conflict(path, "object key inside a list")
                if final:
                    if token in current:
                        raise conflict(path, "object key already occupied")
                    current[token] = _Leaf(leaf)
                else:
                    existing = current.get(token, _SENTINEL)
                    if existing is _SENTINEL:
                        existing = [] if isinstance(next_token, int) else {}
                        current[token] = existing
                    elif isinstance(existing, _Leaf):
                        raise conflict(path, "descendant under leaf")
                    current = existing

    def finalize(node: Any, path: str) -> Any:
        if isinstance(node, _Leaf):
            return node.value
        if isinstance(node, list):
            for index, item in enumerate(node):
                if item is _SENTINEL:
                    raise HandlerError("INDEX_GAP", "flat", f"missing index {index} at {path}")
            return [finalize(item, f"{path}/{index}") for index, item in enumerate(node)]
        if isinstance(node, dict):
            return {key: finalize(item, f"{path}/{_ref_json_pointer(key)}")
                    for key, item in node.items()}
        return node

    return finalize(root, "$")


def _ref_kind_of(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    return "array" if isinstance(value, list) else "object"


def _ref_numbers_equal(left: int | float, right: int | float, tolerance: float) -> bool:
    if left == right:
        return True
    if tolerance <= 0:
        return False
    try:
        return abs(left - right) <= tolerance
    except OverflowError:
        return False


def ref_diff_json(
    left: Any, right: Any, ignore_key_order: bool = True, numeric_tolerance: float = 0.0,
) -> dict[str, Any]:
    """Return an ordered structural diff between two JSON values."""
    ignore_order = _require_bool(ignore_key_order, "ignore_key_order")
    if (isinstance(numeric_tolerance, bool) or not isinstance(numeric_tolerance, (int, float))
            or not math.isfinite(float(numeric_tolerance)) or numeric_tolerance < 0):
        raise HandlerError("INVALID_TOLERANCE", "numeric_tolerance", "invalid tolerance")
    tolerance = float(numeric_tolerance)
    _require_valid_json(left, "left")
    _require_valid_json(right, "right")
    changes: list[dict[str, Any]] = []

    def record(path: str, kind: str, left_value: Any, right_value: Any,
               left_present: bool, right_present: bool) -> None:
        changes.append({"path": path, "kind": kind, "left": left_value, "right": right_value,
                        "left_present": left_present, "right_present": right_present})

    def walk(left_value: Any, right_value: Any, path: str) -> None:
        left_kind, right_kind = _ref_kind_of(left_value), _ref_kind_of(right_value)
        if left_kind != right_kind:
            record(path, "type_changed", left_value, right_value, True, True)
        elif left_kind == "null":
            return
        elif left_kind in ("boolean", "string"):
            if left_value != right_value:
                record(path, "changed", left_value, right_value, True, True)
        elif left_kind == "number":
            if not _ref_numbers_equal(left_value, right_value, tolerance):
                record(path, "changed", left_value, right_value, True, True)
        elif left_kind == "array":
            common = min(len(left_value), len(right_value))
            for index in range(common):
                walk(left_value[index], right_value[index], f"{path}/{index}")
            for index in range(common, len(left_value)):
                record(f"{path}/{index}", "removed", left_value[index], None, True, False)
            for index in range(common, len(right_value)):
                record(f"{path}/{index}", "added", None, right_value[index], False, True)
        else:
            left_keys, right_keys = list(left_value.keys()), list(right_value.keys())
            left_set, right_set = set(left_keys), set(right_keys)
            if not ignore_order and left_set == right_set and left_keys != right_keys:
                record(path, "reordered", left_keys, right_keys, True, True)
            for key in sorted(left_set | right_set):
                child_path = f"{path}/{_ref_json_pointer(key)}"
                if key not in right_set:
                    record(child_path, "removed", left_value[key], None, True, False)
                elif key not in left_set:
                    record(child_path, "added", None, right_value[key], False, True)
                else:
                    walk(left_value[key], right_value[key], child_path)

    walk(left, right, "$")
    counts = {"added": 0, "removed": 0, "changed": 0, "type_changed": 0, "reordered": 0}
    for change in changes:
        counts[change["kind"]] += 1
    return {"equal": not changes, "changes": changes, "counts": counts}


_DATE_RE = re.compile(r"^([0-9]{4})-([0-9]{2})-([0-9]{2})$")
_DURATION_RE = re.compile(
    r"^(?P<sign>-)?P(?:(?P<years>[0-9]+)Y)?(?:(?P<months>[0-9]+)M)?"
    r"(?:(?P<weeks>[0-9]+)W)?(?:(?P<days>[0-9]+)D)?"
    r"(?:T(?:(?P<hours>[0-9]+)H)?(?:(?P<minutes>[0-9]+)M)?"
    r"(?:(?P<seconds>[0-9]+)S)?)?$"
)
MAX_DURATION_COMPONENT = 10_000_000
_DURATION_FIELDS = ("years", "months", "weeks", "days", "hours", "minutes", "seconds")
_MONTH_NAMES = ("January", "February", "March", "April", "May", "June",
                "July", "August", "September", "October", "November", "December")
_WEEKDAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
_DATE_STYLES = ("iso", "compact", "us", "eu", "long", "weekday", "iso_week")
_INCLUSIVE_MODES = ("both", "start", "end", "none")


@dataclass(frozen=True)
class RefDuration:
    """Parsed ISO 8601 duration used by the date reference handlers."""

    years: int = 0
    months: int = 0
    weeks: int = 0
    days: int = 0
    hours: int = 0
    minutes: int = 0
    seconds: int = 0
    sign: int = 1

    @property
    def is_zero(self) -> bool:
        return not any((self.years, self.months, self.weeks, self.days,
                        self.hours, self.minutes, self.seconds))


def ref_parse_iso_date(text: str) -> date:
    """Parse a strict YYYY-MM-DD ISO calendar date."""
    if not isinstance(text, str):
        raise HandlerError("INVALID_TYPE", "text", "text must be a string")
    match = _DATE_RE.fullmatch(text)
    if not match:
        raise HandlerError("INVALID_DATE_FORMAT", "text", "date must use YYYY-MM-DD")
    year, month, day_value = (int(part) for part in match.groups())
    try:
        return date(year, month, day_value)
    except ValueError as exc:
        raise HandlerError("INVALID_DATE", "text", f"invalid date: {exc}") from exc


def ref_parse_duration(text: str) -> RefDuration:
    """Parse an ISO 8601 duration string into a validated duration value."""
    if not isinstance(text, str):
        raise HandlerError("INVALID_TYPE", "duration", "duration must be a string")
    match = _DURATION_RE.fullmatch(text)
    if not match:
        raise HandlerError("INVALID_DURATION", "duration", "invalid ISO 8601 duration")
    groups = match.groupdict()
    if not any(groups.get(name) is not None for name in _DURATION_FIELDS):
        raise HandlerError("INVALID_DURATION", "duration", "duration has no components")
    if "T" in text and not any(
        groups.get(name) is not None for name in ("hours", "minutes", "seconds")
    ):
        raise HandlerError("INVALID_DURATION", "duration", "time designator T requires H, M, or S")
    values: dict[str, int] = {}
    for name in _DURATION_FIELDS:
        raw = groups.get(name)
        value = 0 if raw is None else int(raw)
        if value > MAX_DURATION_COMPONENT:
            raise HandlerError("DURATION_OUT_OF_RANGE", "duration", f"{name} out of range")
        values[name] = value
    return RefDuration(**values, sign=-1 if groups.get("sign") == "-" else 1)


def _ref_coerce_temporal(value: Any, field_name: str = "value") -> date | datetime:
    if isinstance(value, str):
        return ref_parse_iso_date(value)
    if isinstance(value, (datetime, date)):
        return value
    raise HandlerError("INVALID_TYPE", field_name, f"{field_name} must be a date or string")


def _ref_coerce_date_only(value: Any, field_name: str) -> date:
    if isinstance(value, str):
        return ref_parse_iso_date(value)
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    raise HandlerError("INVALID_TYPE", field_name, f"{field_name} must be a date or string")


def ref_add_duration(value: date | datetime | str,
                     duration: RefDuration | str) -> date | datetime:
    """Add an ISO duration to a date or datetime with calendar clamping."""
    base = _ref_coerce_temporal(value, "value")
    if isinstance(duration, str):
        parsed = ref_parse_duration(duration)
    elif isinstance(duration, RefDuration):
        parsed = duration
    else:
        raise HandlerError("INVALID_TYPE", "duration", "duration must be a duration or string")
    is_datetime = isinstance(base, datetime)
    if not is_datetime and (parsed.hours or parsed.minutes or parsed.seconds):
        raise HandlerError("TIME_REQUIRES_DATETIME", "duration", "time requires datetime")
    sign = parsed.sign
    month_index = ((base.year - 1) * 12 + (base.month - 1)
                   + sign * (parsed.years * 12 + parsed.months))
    year_index, month_zero = divmod(month_index, 12)
    new_year, new_month = year_index + 1, month_zero + 1
    if not 1 <= new_year <= 9999:
        raise HandlerError("DATE_OUT_OF_RANGE", "duration", "resulting year out of range")
    clamped_day = min(base.day, calendar.monthrange(new_year, new_month)[1])
    try:
        shifted = base.replace(year=new_year, month=new_month, day=clamped_day)
        delta = timedelta(
            days=sign * (parsed.weeks * 7 + parsed.days), hours=sign * parsed.hours,
            minutes=sign * parsed.minutes, seconds=sign * parsed.seconds,
        )
        result = shifted + delta
    except (OverflowError, ValueError) as exc:
        raise HandlerError("DATE_OUT_OF_RANGE", "duration", "result out of range") from exc
    if isinstance(base, datetime):
        return result
    return result.date() if isinstance(result, datetime) else result


def ref_format_date(value: date | datetime | str, style: str = "iso") -> str:
    """Format a date in a fixed locale-independent style."""
    calendar_date = _ref_coerce_date_only(value, "value")
    if not isinstance(style, str) or style not in _DATE_STYLES:
        raise HandlerError("INVALID_STYLE", "style", f"style must be one of {_DATE_STYLES}")
    year, month, day_value = calendar_date.year, calendar_date.month, calendar_date.day
    if style == "iso":
        return f"{year:04d}-{month:02d}-{day_value:02d}"
    if style == "compact":
        return f"{year:04d}{month:02d}{day_value:02d}"
    if style == "us":
        return f"{month:02d}/{day_value:02d}/{year:04d}"
    if style == "eu":
        return f"{day_value:02d}/{month:02d}/{year:04d}"
    month_name = _MONTH_NAMES[month - 1]
    if style == "long":
        return f"{month_name} {day_value}, {year:04d}"
    if style == "weekday":
        return f"{_WEEKDAY_NAMES[calendar_date.weekday()]}, {month_name} {day_value}, {year:04d}"
    iso_year, iso_week, iso_weekday = calendar_date.isocalendar()
    return f"{iso_year:04d}-W{iso_week:02d}-{iso_weekday}"


def _ref_count_weekdays(start: date, end: date) -> int:
    if start > end:
        return 0
    full_weeks, remainder = divmod((end - start).days + 1, 7)
    weekday, count = start.weekday(), full_weeks * 5
    for offset in range(remainder):
        if (weekday + offset) % 7 < 5:
            count += 1
    return count


def ref_business_days(
    start: date | datetime | str, end: date | datetime | str,
    holidays: Iterable[date | datetime | str] | None = None, inclusive: str = "both",
) -> int:
    """Count business days between start and end under an inclusive mode."""
    start_date, end_date = _ref_coerce_date_only(start, "start"), _ref_coerce_date_only(end, "end")
    if not isinstance(inclusive, str) or inclusive not in _INCLUSIVE_MODES:
        raise HandlerError("INVALID_INCLUSIVE", "inclusive", "invalid inclusive mode")
    if start_date > end_date:
        raise HandlerError("INVALID_RANGE", "start", "start must not be after end")
    holiday_dates: set[date] = set()
    if holidays is not None:
        if isinstance(holidays, (str, bytes, bytearray, dict)):
            raise HandlerError("INVALID_HOLIDAYS", "holidays", "holidays must be iterable")
        try:
            for holiday in holidays:
                holiday_dates.add(_ref_coerce_date_only(holiday, "holidays"))
        except TypeError as exc:
            raise HandlerError("INVALID_HOLIDAYS", "holidays", "holidays must be iterable") from exc
    if inclusive == "both":
        effective_start, effective_end = start_date, end_date
    elif inclusive == "start":
        effective_start, effective_end = start_date, end_date - timedelta(days=1)
    elif inclusive == "end":
        effective_start, effective_end = start_date + timedelta(days=1), end_date
    else:
        effective_start, effective_end = start_date + timedelta(days=1), end_date - timedelta(days=1)
    if effective_start > effective_end:
        return 0
    holidays_on_weekdays = sum(
        1 for holiday in holiday_dates
        if effective_start <= holiday <= effective_end and holiday.weekday() < 5
    )
    return _ref_count_weekdays(effective_start, effective_end) - holidays_on_weekdays


_FORBIDDEN_SAMPLES = (str, bytes, bytearray, dict, set, frozenset)
_STATS_METHODS = ("linear", "nearest_rank", "lower", "higher", "midpoint")


def _ref_coerce_samples(samples: Any, field_name: str = "samples") -> list[float]:
    if isinstance(samples, _FORBIDDEN_SAMPLES):
        raise HandlerError("INVALID_SAMPLES", field_name, "samples must be numeric iterable")
    try:
        iterator = iter(samples)
    except TypeError as exc:
        raise HandlerError("INVALID_SAMPLES", field_name, "samples must be numeric iterable") from exc
    values: list[float] = []
    for index, item in enumerate(iterator):
        if len(values) >= 1_000_000:
            raise HandlerError("TOO_MANY_SAMPLES", field_name, "too many samples")
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise HandlerError("INVALID_SAMPLE", field_name, f"sample {index} is not numeric")
        try:
            numeric = float(item)
        except OverflowError as exc:
            raise HandlerError("NON_FINITE_SAMPLE", field_name, f"sample {index} out of range") from exc
        if not math.isfinite(numeric):
            raise HandlerError("NON_FINITE_SAMPLE", field_name, f"sample {index} must be finite")
        values.append(numeric)
    if not values:
        raise HandlerError("EMPTY_SAMPLES", field_name, "samples must not be empty")
    return values


def _ref_validate_percentile(percentile: Any) -> float:
    if isinstance(percentile, bool) or not isinstance(percentile, (int, float)):
        raise HandlerError("INVALID_PERCENTILE", "percentile", "percentile must be numeric")
    numeric = float(percentile)
    if not math.isfinite(numeric):
        raise HandlerError("INVALID_PERCENTILE", "percentile", "percentile must be finite")
    if numeric < 0.0 or numeric > 100.0:
        raise HandlerError("PERCENTILE_OUT_OF_RANGE", "percentile", "percentile must be 0..100")
    return numeric


def _ref_validate_method(method: Any) -> str:
    if not isinstance(method, str) or method not in _STATS_METHODS:
        raise HandlerError("UNKNOWN_METHOD", "method", f"method must be one of {_STATS_METHODS}")
    return method


def _ref_average_pair(low: float, high: float) -> float:
    return math.fsum((low / 2.0, high / 2.0))


def _ref_mean(values: list[float]) -> float:
    try:
        total = math.fsum(values)
    except OverflowError:
        total = math.fsum(value / len(values) for value in values)
    result = total / len(values)
    if not math.isfinite(result):
        raise HandlerError("NUMERIC_OVERFLOW", "samples", "mean exceeds finite range")
    return result


def _ref_safe_sum(values: list[float]) -> float:
    try:
        total = math.fsum(values)
    except OverflowError as exc:
        raise HandlerError("NUMERIC_OVERFLOW", "samples", "sum overflow") from exc
    if not math.isfinite(total):
        raise HandlerError("NUMERIC_OVERFLOW", "samples", "sum overflow")
    return total


def _ref_percentile_sorted(sorted_values: list[float], percentile: float, method: str) -> float:
    count = len(sorted_values)
    if count == 1:
        return sorted_values[0]
    if method == "nearest_rank":
        position = max(0, min(count - 1, math.ceil((percentile / 100.0) * count) - 1))
        return sorted_values[position]
    rank = (percentile / 100.0) * (count - 1)
    lower_index, upper_index = math.floor(rank), math.ceil(rank)
    if method == "lower":
        return sorted_values[lower_index]
    if method == "higher":
        return sorted_values[upper_index]
    if method == "midpoint":
        return _ref_average_pair(sorted_values[lower_index], sorted_values[upper_index])
    if lower_index == upper_index:
        return sorted_values[lower_index]
    fraction = rank - lower_index
    if fraction <= 0.0:
        return sorted_values[lower_index]
    if fraction >= 1.0:
        return sorted_values[upper_index]
    return math.fsum((sorted_values[lower_index] * (1.0 - fraction),
                      sorted_values[upper_index] * fraction))


def ref_compute_mean(samples: Iterable[int | float]) -> float:
    """Return the arithmetic mean of validated finite samples."""
    return _ref_mean(_ref_coerce_samples(samples))


def ref_compute_median(samples: Iterable[int | float]) -> float:
    """Return the classic median of validated finite samples."""
    values = sorted(_ref_coerce_samples(samples))
    middle = len(values) // 2
    if len(values) % 2 == 1:
        return values[middle]
    return _ref_average_pair(values[middle - 1], values[middle])


def ref_compute_percentile(
    samples: Iterable[int | float], percentile: int | float, method: str = "linear",
) -> float:
    """Return the requested percentile using the selected definition."""
    p, selected = _ref_validate_percentile(percentile), _ref_validate_method(method)
    return _ref_percentile_sorted(sorted(_ref_coerce_samples(samples)), p, selected)


def ref_describe_samples(samples: Iterable[int | float], method: str = "linear") -> dict[str, Any]:
    """Return a complete deterministic descriptive summary for samples."""
    selected = _ref_validate_method(method)
    values = _ref_coerce_samples(samples)
    sorted_values = sorted(values)
    count, minimum, maximum = len(values), sorted_values[0], sorted_values[-1]
    total, mean = _ref_safe_sum(values), _ref_mean(values)
    median = _ref_percentile_sorted(sorted_values, 50.0, selected)
    q1 = _ref_percentile_sorted(sorted_values, 25.0, selected)
    q3 = _ref_percentile_sorted(sorted_values, 75.0, selected)
    range_value = maximum - minimum
    if not math.isfinite(range_value):
        raise HandlerError("NUMERIC_OVERFLOW", "samples", "range overflow")
    if count > 1:
        try:
            squared = math.fsum((value - mean) * (value - mean) for value in values)
        except OverflowError as exc:
            raise HandlerError("NUMERIC_OVERFLOW", "samples", "variance overflow") from exc
        if not math.isfinite(squared):
            raise HandlerError("NUMERIC_OVERFLOW", "samples", "variance overflow")
        variance, population_variance = squared / (count - 1), squared / count
    else:
        variance = population_variance = 0.0
    stdev, population_stdev = math.sqrt(max(variance, 0.0)), math.sqrt(max(population_variance, 0.0))
    iqr = q3 - q1
    lower_fence, upper_fence = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    if not all(math.isfinite(item) for item in (iqr, lower_fence, upper_fence, stdev, population_stdev)):
        raise HandlerError("NUMERIC_OVERFLOW", "samples", "summary overflow")
    outliers = [value for value in sorted_values if value < lower_fence or value > upper_fence]
    return {"count": count, "minimum": minimum, "maximum": maximum, "range": range_value,
            "sum": total, "mean": mean, "median": median, "variance": variance, "stdev": stdev,
            "population_variance": population_variance, "population_stdev": population_stdev,
            "q1": q1, "q3": q3, "iqr": iqr, "lower_fence": lower_fence,
            "upper_fence": upper_fence, "outliers": outliers}


def ref_analyze(text: str) -> dict[str, Any]:
    """Return characters, words, lines, and longest word for validated text."""
    validated = _require_text(text, "text")
    words = validated.split()
    return {"characters": len(validated), "words": len(words),
            "lines": len(validated.splitlines()) if validated.strip() else 0,
            "longest_word": max(words, key=len) if words else ""}


def ref_summarize(text: str) -> str:
    """Return the canonical one-line summary for validated text."""
    stats = ref_analyze(text)
    return f"{stats['words']} words, {stats['characters']} characters"


REFERENCE_HANDLERS: dict[str, Callable[..., Any]] = {
    "parse_csv": ref_parse_csv, "detect_dialect": ref_detect_dialect,
    "render_csv": ref_render_csv, "validate_table": ref_validate_table,
    "flatten_json": ref_flatten_json, "unflatten_json": ref_unflatten_json,
    "diff_json": ref_diff_json, "validate_json_value": ref_validate_json_value,
    "parse_iso_date": ref_parse_iso_date, "add_duration": ref_add_duration,
    "format_date": ref_format_date, "business_days": ref_business_days,
    "compute_mean": ref_compute_mean, "compute_median": ref_compute_median,
    "compute_percentile": ref_compute_percentile, "describe_samples": ref_describe_samples,
    "analyze": ref_analyze, "summarize": ref_summarize,
}


@dataclass(frozen=True)
class CompositionReport:
    """Validated module composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules),
                "order": list(self.order), "capabilities": list(self.capabilities),
                "edges": [list(edge) for edge in self.edges],
                "dependencies": {key: list(value) for key, value in self.dependencies.items()},
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, capabilities, ownership, fields, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {capability: SYSTEM_ID for capability in SYSTEM_CAPABILITIES}
    for module in modules:
        if not module.id.strip():
            diagnostics.append(_err("EMPTY_MODULE_ID", "module id must be non-empty"))
            continue
        if module.id in seen_ids:
            diagnostics.append(_err("DUPLICATE_MODULE_ID", f"{module.id!r} is duplicated", module.id))
        seen_ids.add(module.id)
        for field_name, value in (
            ("MODULE_NAME", module.name), ("CONTRACT", module.contract),
            ("FOCUS", module.focus), ("PURITY", module.purity),
        ):
            if not value.strip():
                diagnostics.append(_err(f"EMPTY_{field_name}", f"{module.id!r} has an empty field", module.id))
        if not module.inputs or any(not item.strip() for item in module.inputs):
            diagnostics.append(_err("EMPTY_INPUTS", f"{module.id!r} must declare inputs", module.id))
        if not module.outputs or any(not item.strip() for item in module.outputs):
            diagnostics.append(_err("EMPTY_OUTPUTS", f"{module.id!r} must declare outputs", module.id))
        if not module.capabilities:
            diagnostics.append(_err("EMPTY_CAPABILITIES", f"{module.id!r} has no capabilities", module.id))
        if len(set(module.capabilities)) != len(module.capabilities):
            diagnostics.append(_err("DUPLICATE_LOCAL_CAPABILITY", f"{module.id!r} repeats a capability", module.id))
        for capability in module.capabilities:
            if not isinstance(capability, str) or not capability.strip():
                diagnostics.append(_err("EMPTY_CAPABILITY", f"{module.id!r} has empty capability", module.id))
                continue
            owner = owners.get(capability)
            if owner is not None and owner != module.id:
                diagnostics.append(_err("CAPABILITY_CONFLICT",
                                        f"{capability!r} owned by {owner!r} and {module.id!r}", module.id))
            else:
                owners[capability] = module.id
        if len(set(module.requires)) != len(module.requires):
            diagnostics.append(_err("DUPLICATE_REQUIREMENT", f"{module.id!r} repeats a requirement", module.id))
    known = {module.id for module in modules if module.id.strip()}
    for module in modules:
        if not module.id.strip():
            continue
        for requirement in module.requires:
            if requirement == module.id:
                diagnostics.append(_err("SELF_REQUIREMENT", f"{module.id!r} requires itself", module.id))
            elif requirement not in known:
                diagnostics.append(_err("UNKNOWN_REQUIREMENT",
                                        f"{module.id!r} requires unknown {requirement!r}", module.id))
    return diagnostics


def validate_edges(edges: Sequence[Sequence[str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set, seen = set(known), set()
    for edge in edges:
        if not isinstance(edge, (list, tuple)) or len(edge) != 2:
            diagnostics.append(_err("INVALID_EDGE", f"edge {edge!r} must be a pair"))
            continue
        source, target = edge[0], edge[1]
        if source not in known_set:
            diagnostics.append(_err("DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(_err("DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(_err("SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(_err("DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _effective_edges(modules: Sequence[ModuleSpec],
                     edges: Sequence[Sequence[str]] | None) -> tuple[tuple[str, str], ...]:
    if edges is not None:
        return tuple((edge[0], edge[1]) for edge in edges
                     if isinstance(edge, (list, tuple)) and len(edge) == 2)
    return tuple((requirement, module.id) for module in modules for requirement in module.requires)


def _adjacency(modules: Sequence[ModuleSpec],
               edges: Sequence[tuple[str, str]]) -> dict[str, set[str]]:
    known = {module.id for module in modules if module.id.strip()}
    adjacency: dict[str, set[str]] = {module_id: set() for module_id in known}
    for module in modules:
        if module.id.strip():
            for requirement in module.requires:
                if requirement in known and requirement != module.id:
                    adjacency[requirement].add(module.id)
    for source, target in edges:
        if source in known and target in known and source != target:
            adjacency[source].add(target)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            return tuple(stack[stack.index(node):] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[Sequence[str]] | None = None,
) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules, _effective_edges(modules, edges))
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node = heapq.heappop(ready)
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(_err("MODULE_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(_err("UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[Sequence[str]] | None = None,
) -> CompositionReport:
    """Validate the complete module composition."""
    effective_edges = _effective_edges(modules, edges)
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(
        effective_edges, [module.id for module in modules if module.id.strip()]
    ))
    order, order_diagnostics = topological_order(modules, effective_edges)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted(
        {capability for module in modules for capability in module.capabilities}
        | set(SYSTEM_CAPABILITIES)
    ))
    dependencies = {module.id: tuple(module.requires) for module in modules if module.id.strip()}
    return CompositionReport(status, tuple(module.id for module in modules), order,
                             capabilities, effective_edges, dependencies, tuple(diagnostics))


def inventory(
    modules: Sequence[ModuleSpec] = MODULE_SPECS,
    edges: Sequence[Sequence[str]] | None = None,
) -> dict[str, Any]:
    """Return a structured inventory of modules, ownership, and handlers."""
    effective_edges = _effective_edges(modules, edges)
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(modules, effective_edges)
    return {
        "count": len(modules), "order": list(order),
        "edges": [list(edge) for edge in effective_edges],
        "system_capabilities": list(SYSTEM_CAPABILITIES),
        "modules": [
            {"id": module.id, "name": module.name, "contract": module.contract,
             "focus": module.focus, "purity": module.purity,
             "capabilities": list(module.capabilities), "inputs": list(module.inputs),
             "outputs": list(module.outputs), "requires": list(module.requires),
             "version": module.version}
            for module in modules
        ],
        "capabilities": dict(sorted(ownership.items())),
        "handlers": {capability: getattr(handler, "__name__", "anonymous")
                     for capability, handler in sorted(REFERENCE_HANDLERS.items())},
    }


def _table_records(table: Mapping[str, Any]) -> list[dict[str, str]]:
    headers = list(table.get("headers", []))
    if not headers:
        raise HandlerError("NO_HEADERS", "headers", "table has no headers")
    records: list[dict[str, str]] = []
    for index, row in enumerate(table.get("rows", []), start=1):
        if len(row) != len(headers):
            raise HandlerError("RAGGED_ROW", "rows", f"row {index} has wrong width")
        records.append(dict(zip(headers, row)))
    return records


def simulate_demo(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic CSV -> JSON -> date -> stats -> text demo pipeline."""
    if options is not None and not isinstance(options, Mapping):
        raise SystemError("payload must be an object")
    opts = dict(options or {})
    unknown = sorted(set(opts) - set(DEMO_OPTIONS))
    if unknown:
        raise SystemError(f"unknown payload keys: {', '.join(unknown)}")
    csv_text = opts.get("csv", DEFAULT_CSV)
    if not isinstance(csv_text, str):
        raise HandlerError("INVALID_PAYLOAD", "csv", "csv must be a string")

    dialect = ref_detect_dialect(csv_text)
    table = ref_parse_csv(csv_text, has_header=True, trim_whitespace=True, skip_empty_rows=True)
    csv_report = ref_validate_table(table)
    if not csv_report["valid"]:
        issue = csv_report["issues"][0]
        raise HandlerError(issue["code"], "csv", issue["message"])
    rendered_csv, records = ref_render_csv(table), _table_records(table)
    trace: list[dict[str, Any]] = [
        {"step": "csv.detect_dialect", "module": "example-csv-parser",
         "delimiter": dialect["delimiter"], "quotechar": dialect["quotechar"]},
        {"step": "csv.parse_csv", "module": "example-csv-parser",
         "rows": len(records), "columns": len(table["headers"])},
        {"step": "csv.validate_table", "module": "example-csv-parser",
         "valid": csv_report["valid"], "issues": len(csv_report["issues"])},
        {"step": "csv.render_csv", "module": "example-csv-parser", "characters": len(rendered_csv)},
    ]

    document = {"dataset": {"row_count": len(records), "columns": list(table["headers"]),
                            "records": records}}
    json_report = ref_validate_json_value(document)
    if not json_report["valid"]:
        issue = json_report["issues"][0]
        raise HandlerError(issue["code"], "json", issue["message"])
    flattened = ref_flatten_json(document)
    roundtrip_diff = ref_diff_json(document, ref_unflatten_json(flattened))
    diff = ref_diff_json(document, opts.get("expected", document))
    trace.extend([
        {"step": "json.validate_json_value", "module": "example-json-transform",
         "valid": json_report["valid"], "leaves": len(flattened)},
        {"step": "json.flatten_json", "module": "example-json-transform", "leaves": len(flattened)},
        {"step": "json.unflatten_json", "module": "example-json-transform",
         "roundtrip": roundtrip_diff["equal"]},
        {"step": "json.diff_json", "module": "example-json-transform",
         "equal": diff["equal"], "changes": len(diff["changes"])},
    ])

    date_text = opts.get("date", DEFAULT_DATE)
    duration_text = opts.get("duration", DEFAULT_DURATION)
    end_text = opts.get("end_date", DEFAULT_END_DATE)
    holidays = opts.get("holidays", list(DEFAULT_HOLIDAYS))
    if not all(isinstance(item, str) for item in (date_text, duration_text, end_text)):
        raise HandlerError("INVALID_PAYLOAD", "date", "date options must be ISO strings")
    if not isinstance(holidays, (list, tuple)) or any(not isinstance(item, str) for item in holidays):
        raise HandlerError("INVALID_PAYLOAD", "holidays", "holidays must be a list of ISO dates")
    start_date = ref_parse_iso_date(date_text)
    shifted_date = ref_add_duration(start_date, duration_text)
    formatted = {"iso": ref_format_date(shifted_date, "iso"),
                 "long": ref_format_date(shifted_date, "long"),
                 "iso_week": ref_format_date(shifted_date, "iso_week")}
    business_day_count = ref_business_days(date_text, end_text, holidays=holidays, inclusive="both")
    trace.extend([
        {"step": "date.parse_iso_date", "module": "example-date-utils",
         "value": start_date.isoformat()},
        {"step": "date.add_duration", "module": "example-date-utils",
         "duration": duration_text, "result": formatted["iso"]},
        {"step": "date.format_date", "module": "example-date-utils", "styles": sorted(formatted)},
        {"step": "date.business_days", "module": "example-date-utils", "count": business_day_count},
    ])

    samples = opts.get("samples", list(DEFAULT_SAMPLES))
    if not isinstance(samples, (list, tuple)):
        raise HandlerError("INVALID_PAYLOAD", "samples", "samples must be a list of numbers")
    percentile, method = opts.get("percentile", DEFAULT_PERCENTILE), opts.get("method", DEFAULT_METHOD)
    mean, median = ref_compute_mean(samples), ref_compute_median(samples)
    percentile_value = ref_compute_percentile(samples, percentile, method)
    summary = ref_describe_samples(samples, method)
    trace.extend([
        {"step": "stats.compute_mean", "module": "example-stats-utils", "value": mean},
        {"step": "stats.compute_median", "module": "example-stats-utils", "value": median},
        {"step": "stats.compute_percentile", "module": "example-stats-utils",
         "percentile": float(percentile), "method": method, "value": percentile_value},
        {"step": "stats.describe_samples", "module": "example-stats-utils",
         "count": summary["count"], "outliers": list(summary["outliers"])},
    ])

    text_input = "\n".join(" ".join(str(value) for value in record.values()) for record in records)
    analysis, summary_line = ref_analyze(text_input), ref_summarize(text_input)
    trace.extend([
        {"step": "text.analyze", "module": "example-module",
         "words": analysis["words"], "lines": analysis["lines"]},
        {"step": "text.summarize", "module": "example-module", "summary": summary_line},
    ])

    return {
        "csv": {"dialect": dialect, "headers": list(table["headers"]),
                "rows": [list(row) for row in table["rows"]], "records": records,
                "validation": csv_report, "rendered": rendered_csv},
        "json": {"document": document, "validation": json_report, "flattened": flattened,
                 "roundtrip_equal": roundtrip_diff["equal"], "diff": diff},
        "date": {"start": date_text, "duration": duration_text, "result": formatted["iso"],
                 "formatted": formatted, "business_days": business_day_count},
        "stats": {"count": summary["count"], "mean": mean, "median": median,
                  "percentile": {"percentile": float(percentile), "method": method,
                                 "value": percentile_value}, "summary": summary},
        "text": {"input": text_input, "analysis": analysis, "summary": summary_line},
        "trace": trace,
    }


def run_system(mode: str = "demo",
               payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors, "warnings": warnings,
    }
    if not report.ok:
        result.update({"reason": "invalid composition", "trace": []})
        return result
    if mode in ("validate", "inventory"):
        result.update({"inventory": inventory(), "trace": []})
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update({"status": "error", "reason": "invalid payload", "trace": [],
                       "errors": errors + ["INVALID_PAYLOAD: payload must be an object"]})
        return result
    try:
        outcome = simulate_demo(payload)
    except (HandlerError, SystemError) as exc:
        if isinstance(exc, HandlerError):
            code, detail, reason = exc.code, f"{exc.code}: {exc.field}: {exc.message}", "demo pipeline failed"
        else:
            code, detail, reason = "INVALID_PAYLOAD", f"INVALID_PAYLOAD: {exc}", "invalid payload"
        result.update({"status": "error", "reason": reason,
                       "errors": errors + [detail], "trace": []})
        result["diagnostics"] = result["diagnostics"] + [
            {"severity": "error", "code": code, "message": detail, "source": SYSTEM_ID}
        ]
        return result
    result.update({"status": "ok", "result": outcome, "trace": list(outcome["trace"])})
    return result
```

## Tests

### Input

```yaml
mode: demo
payload:
  samples: [2, 4, 6, 8]
```

### Expected

```yaml
status: ok
module_count: 5
trace_steps: 18
```

```python
def _expect_handler_error(call, code):
    try:
        call()
    except HandlerError as exc:
        assert exc.code == code and exc.to_dict()["code"] == code
        return exc
    raise AssertionError(f"expected HandlerError {code}")


def test_system_composition_and_registry_contract():
    report = validate_composition()
    assert report.ok and list(report.modules) == MODULES
    assert list(report.order) == MODULES
    assert MODULES == ["example-csv-parser", "example-json-transform",
                       "example-date-utils", "example-stats-utils", "example-module"]
    assert len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES) == set(report.capabilities)
    assert len(CAPABILITIES) == len(set(CAPABILITIES))
    registry = {spec.id: spec for spec in MODULE_SPECS}
    assert registry["example-module"].name == "Text Statistics"
    assert registry["example-module"].capabilities == ("analyze", "summarize")
    assert registry["example-csv-parser"].name == "CSV Parser Module"
    assert registry["example-csv-parser"].capabilities == (
        "parse_csv", "detect_dialect", "render_csv", "validate_table")
    assert registry["example-json-transform"].name == "JSON Transform Module"
    assert registry["example-json-transform"].capabilities == (
        "flatten_json", "unflatten_json", "diff_json", "validate_json_value")
    assert registry["example-date-utils"].name == "Date and Duration Module"
    assert registry["example-date-utils"].capabilities == (
        "parse_iso_date", "add_duration", "format_date", "business_days")
    assert registry["example-stats-utils"].name == "Numeric Statistics Module"
    assert registry["example-stats-utils"].capabilities == (
        "compute_mean", "compute_median", "compute_percentile", "describe_samples")
    assert all(cap in REFERENCE_HANDLERS for spec in MODULE_SPECS for cap in spec.capabilities)
    assert all(spec.purity for spec in MODULE_SPECS)


def test_registry_validation_errors():
    codes = {item.code for item in validate_registry(MODULE_SPECS + (MODULE_SPECS[0],))}
    assert "DUPLICATE_MODULE_ID" in codes
    local = ModuleSpec("example-local", "Local", "c", "f", ("dup", "dup"), ("i",), ("o",))
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry((local,))}
    conflict = MODULE_SPECS + (ModuleSpec(
        "example-extra", "Extra", "c", "f", ("parse_csv",), ("i",), ("o",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    system_conflict = (ModuleSpec("example-extra", "Extra", "c", "f", ("compose",), ("i",), ("o",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(system_conflict)}
    empty = (ModuleSpec("example-empty", "", "", "", (), (), (), purity=""),)
    assert {"EMPTY_MODULE_NAME", "EMPTY_CONTRACT", "EMPTY_FOCUS", "EMPTY_PURITY",
            "EMPTY_INPUTS", "EMPTY_OUTPUTS", "EMPTY_CAPABILITIES"} <= {
        d.code for d in validate_registry(empty)}
    blank = (ModuleSpec("", "Blank", "c", "f", ("x",), ("i",), ("o",)),)
    assert "EMPTY_MODULE_ID" in {d.code for d in validate_registry(blank)}
    broken = (ModuleSpec("example-broken", "Broken", "c", "f", ("broken_cap",),
                         ("i",), ("o",), requires=("example-broken", "missing", "missing")),)
    assert {"SELF_REQUIREMENT", "UNKNOWN_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= {
        d.code for d in validate_registry(broken)}


def test_graph_edges_cycles_and_deterministic_order():
    def spec(module_id, requires=()):
        return ModuleSpec(module_id, module_id.upper(), "contract", "focus",
                          (f"cap_{module_id}",), ("i",), ("o",), requires=requires)

    first, second = spec("alpha", ("beta",)), spec("beta", ("alpha",))
    order, diagnostics = topological_order((first, second))
    assert order == ()
    assert {"MODULE_CYCLE", "UNORDERED_MODULE"} <= {d.code for d in diagnostics}
    assert "MODULE_CYCLE" in {d.code for d in validate_composition((first, second)).diagnostics}
    dangling = validate_composition(
        MODULE_SPECS, (("example-csv-parser", "missing"), ("missing", "example-csv-parser")))
    assert {"DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET"} <= {
        d.code for d in dangling.diagnostics}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    independent = (spec("zeta"), spec("alpha"), spec("middle"))
    ordered, independent_diagnostics = topological_order(independent, ())
    assert ordered == ("alpha", "middle", "zeta") and independent_diagnostics == []
    edge_cycle = validate_composition(independent, (("alpha", "middle"), ("middle", "alpha")))
    assert "MODULE_CYCLE" in {d.code for d in edge_cycle.diagnostics}


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["modules"] == MODULES and validated["order"] == MODULES
    assert validated["capabilities"] == CAPABILITIES and validated["edges"] == EDGES
    assert validated["diagnostics"] == [] and validated["errors"] == [] and validated["trace"] == []
    inv = validated["inventory"]
    assert inv["count"] == 5 and inv["order"] == MODULES
    assert inv["capabilities"]["analyze"] == ["example-module"]
    assert inv["capabilities"]["parse_csv"] == ["example-csv-parser"]
    assert inv["system_capabilities"] == list(SYSTEM_CAPABILITIES)
    assert len(inv["handlers"]) == len(MODULE_CAPABILITIES)
    listed = run_system("inventory")
    assert listed["status"] == "ok" and listed["mode"] == "inventory"
    assert [item["id"] for item in listed["inventory"]["modules"]] == MODULES
    assert all(item["purity"] and item["inputs"] and item["outputs"]
               for item in listed["inventory"]["modules"])
    assert listed == run_system("inventory")
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")


def test_demo_pipeline_end_to_end():
    result = run_system("demo")
    assert result["status"] == "ok" and result["mode"] == "demo"
    assert result["diagnostics"] == [] and result["errors"] == []
    outcome = result["result"]
    assert result["trace"] == outcome["trace"]
    steps = [step["step"] for step in result["trace"]]
    assert steps == [
        "csv.detect_dialect", "csv.parse_csv", "csv.validate_table", "csv.render_csv",
        "json.validate_json_value", "json.flatten_json", "json.unflatten_json", "json.diff_json",
        "date.parse_iso_date", "date.add_duration", "date.format_date", "date.business_days",
        "stats.compute_mean", "stats.compute_median", "stats.compute_percentile",
        "stats.describe_samples", "text.analyze", "text.summarize"]
    assert len(steps) == 18
    csv_result = outcome["csv"]
    assert csv_result["dialect"]["delimiter"] == ","
    assert csv_result["headers"] == ["name", "role", "city", "score"]
    assert len(csv_result["records"]) == 3
    assert csv_result["records"][2]["role"] == "researcher, cryptographer"
    assert csv_result["validation"]["valid"] is True
    assert '"researcher, cryptographer"' in csv_result["rendered"]
    json_result = outcome["json"]
    assert json_result["validation"]["valid"] is True
    assert json_result["roundtrip_equal"] is True and json_result["diff"]["equal"] is True
    assert json_result["flattened"]["dataset.row_count"] == 3
    assert json_result["flattened"]["dataset.records[0].name"] == "Ada Lovelace"
    date_result = outcome["date"]
    assert date_result["result"] == "2024-03-02"
    assert date_result["formatted"]["long"] == "March 2, 2024"
    assert date_result["business_days"] == 22
    stats_result = outcome["stats"]
    assert stats_result["count"] == 7 and stats_result["median"] == 15.0
    assert stats_result["mean"] == ref_compute_mean(DEFAULT_SAMPLES)
    assert stats_result["percentile"]["method"] == "linear"
    assert stats_result["percentile"]["value"] == ref_compute_percentile(
        DEFAULT_SAMPLES, DEFAULT_PERCENTILE, DEFAULT_METHOD)
    assert stats_result["summary"]["outliers"] == [40.0]
    text_result = outcome["text"]
    assert text_result["analysis"] == {
        "characters": 112, "words": 17, "lines": 3, "longest_word": "cryptographer"}
    assert text_result["summary"] == ref_summarize(text_result["input"])
    assert result == run_system("demo")


def test_demo_payload_overrides_and_diff():
    expected = {"dataset": {"row_count": 2, "columns": ["item", "qty"], "records": [
        {"item": "apple", "qty": "3"}, {"item": "banana", "qty": "4"}]}}
    result = run_system("demo", {
        "csv": "item,qty\napple,3\nbanana,5\n", "expected": expected,
        "date": "2024-01-31", "duration": "P1M", "end_date": "2024-02-29",
        "holidays": [], "samples": [1, 2, 3, 4], "percentile": 50, "method": "nearest_rank"})
    assert result["status"] == "ok"
    outcome = result["result"]
    assert outcome["csv"]["records"] == [
        {"item": "apple", "qty": "3"}, {"item": "banana", "qty": "5"}]
    diff = outcome["json"]["diff"]
    assert diff["equal"] is False and diff["counts"]["changed"] == 1
    assert diff["changes"][0]["path"] == "$/dataset/records/1/qty"
    assert outcome["date"]["result"] == "2024-02-29"
    assert outcome["date"]["business_days"] == ref_business_days(
        "2024-01-31", "2024-02-29", holidays=[], inclusive="both")
    assert outcome["stats"]["median"] == 2.5
    assert outcome["stats"]["percentile"]["value"] == 2.0
    assert outcome["stats"]["summary"]["median"] == 2.0
    assert outcome["text"]["input"] == "apple 3\nbanana 5"
    assert outcome["text"]["summary"] == "4 words, 16 characters"


def test_demo_structured_errors():
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error" and bad_payload["reason"] == "invalid payload"
    assert "INVALID_PAYLOAD" in bad_payload["errors"][0]
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and "unknown payload keys" in unknown["errors"][0]
    assert unknown["diagnostics"][-1]["code"] == "INVALID_PAYLOAD"
    for payload, code in (
        ({"date": "not-a-date"}, "INVALID_DATE_FORMAT"),
        ({"samples": []}, "EMPTY_SAMPLES"),
        ({"method": "bogus"}, "UNKNOWN_METHOD"),
        ({"percentile": 101}, "PERCENTILE_OUT_OF_RANGE"),
        ({"csv": 'name,qty\n"bad"x,1\n'}, "MALFORMED_CSV"),
        ({"end_date": "2024-01-01"}, "INVALID_RANGE"),
        ({"holidays": "2024-02-19"}, "INVALID_PAYLOAD"),
    ):
        failed = run_system("demo", payload)
        assert failed["status"] == "error" and failed["trace"] == []
        assert code in failed["errors"][0] and failed["diagnostics"][-1]["code"] == code


def test_reference_csv_handlers():
    assert ref_detect_dialect("a;b\n1;2\n")["delimiter"] == ";"
    table = ref_parse_csv('name,note\nAda,"one, two"\n', trim_whitespace=True)
    assert table["headers"] == ["name", "note"] and table["rows"] == [["Ada", "one, two"]]
    assert ref_validate_table(table)["valid"] is True
    assert ref_parse_csv("1,2\n3,4\n", has_header=False)["headers"] == []
    assert ref_parse_csv("a,b\n\n1,2\n", skip_empty_rows=True)["rows"] == [["1", "2"]]
    dirty = ref_validate_table({"headers": ["a", "a", ""], "rows": [["1", "2"], ["x"]],
                                "dialect": {"delimiter": ",", "quotechar": '"',
                                            "lineterminator": "\n"}})
    assert dirty["valid"] is False
    assert {"EMPTY_HEADER", "DUPLICATE_HEADER", "RAGGED_ROW"} <= {
        issue["code"] for issue in dirty["issues"]}
    rendered = ref_render_csv(table, delimiter=";", lineterminator="\r\n")
    reparsed = ref_parse_csv(rendered, delimiter=";")
    assert reparsed["headers"] == table["headers"] and reparsed["rows"] == table["rows"]
    assert ref_render_csv(table, quote_all=True) == '"name","note"\n"Ada","one, two"\n'
    _expect_handler_error(lambda: ref_parse_csv('a\n"bad\n'), "MALFORMED_CSV")
    _expect_handler_error(lambda: ref_parse_csv("a,b\n1,2\n", delimiter=",", quotechar=","), "INVALID_DIALECT")
    _expect_handler_error(lambda: ref_parse_csv("a,b\n1,2\n", delimiter="::"), "INVALID_DELIMITER")
    _expect_handler_error(lambda: ref_validate_table({"headers": ["a"], "rows": "bad"}), "INVALID_TABLE")
    _expect_handler_error(lambda: ref_render_csv(table, lineterminator="\n\n"), "INVALID_LINETERMINATOR")


def test_reference_json_handlers():
    document = {"a.b": {"c": [1, {"d": 2}]}, "": 0, "list": [True, None, "text", 1.5]}
    assert ref_validate_json_value(document)["valid"] is True
    flat = ref_flatten_json(document)
    assert flat["a\\.b.c[0]"] == 1 and flat["a\\.b.c[1].d"] == 2 and flat["\\0"] == 0
    assert ref_unflatten_json(flat) == document
    assert ref_unflatten_json({"items[0].name": "Ada", "items[1].name": "Grace"}) == {
        "items": [{"name": "Ada"}, {"name": "Grace"}]}
    assert ref_flatten_json({"empty": [], "obj": {}}, keep_empty=True) == {"empty": [], "obj": {}}
    invalid = ref_validate_json_value({"bad": {1, 2}, "nan": float("nan")})
    assert invalid["valid"] is False
    assert {"UNSUPPORTED_TYPE", "NON_FINITE_NUMBER"} <= {i["code"] for i in invalid["issues"]}
    cyclic = {}
    cyclic["self"] = cyclic
    assert "CIRCULAR_REFERENCE" in {i["code"] for i in ref_validate_json_value(cyclic)["issues"]}
    assert ref_validate_json_value({"a": {"b": {}}}, max_depth=2)["valid"] is False
    diff = ref_diff_json(
        {"a": 1, "b": [1, 2], "ordered": {"x": 1, "y": 2}},
        {"a": "1", "b": [1], "ordered": {"y": 2, "x": 1}, "extra": True})
    assert diff["equal"] is False
    assert diff["counts"]["type_changed"] == 1 and diff["counts"]["removed"] == 1
    assert diff["counts"]["added"] == 1 and diff["counts"]["reordered"] == 0
    ordered_diff = ref_diff_json({"x": 1, "y": 2}, {"y": 2, "x": 1}, ignore_key_order=False)
    assert ordered_diff["counts"]["reordered"] == 1
    assert ref_diff_json({"n": 1.0}, {"n": 1.05}, numeric_tolerance=0.1)["equal"] is True
    _expect_handler_error(lambda: ref_flatten_json(document, separator="ab"), "INVALID_SEPARATOR")
    _expect_handler_error(lambda: ref_unflatten_json({"a": 1, "a.b": 2}), "PATH_CONFLICT")
    _expect_handler_error(lambda: ref_unflatten_json({"[1]": "x"}), "INDEX_GAP")
    _expect_handler_error(lambda: ref_diff_json({"a": 1}, {"a": 1}, numeric_tolerance=-1), "INVALID_TOLERANCE")


def test_reference_date_handlers():
    assert ref_parse_iso_date("2024-02-29") == date(2024, 2, 29)
    assert ref_add_duration("2024-01-31", "P1M") == date(2024, 2, 29)
    assert ref_add_duration("2024-03-01", "-P1D") == date(2024, 2, 29)
    assert ref_add_duration("2024-01-31", "P1Y1M2D") == date(2025, 3, 2)
    assert ref_add_duration(datetime(2024, 1, 31, 23, 0), "PT2H") == datetime(2024, 2, 1, 1, 0)
    assert ref_format_date("2024-03-02", "iso") == "2024-03-02"
    assert ref_format_date("2024-03-02", "compact") == "20240302"
    assert ref_format_date("2024-03-02", "us") == "03/02/2024"
    assert ref_format_date("2024-03-02", "eu") == "02/03/2024"
    assert ref_format_date("2024-03-02", "long") == "March 2, 2024"
    assert ref_format_date("2024-03-02", "weekday") == "Saturday, March 2, 2024"
    assert ref_format_date("2024-03-02", "iso_week") == "2024-W09-6"
    assert ref_business_days("2024-02-01", "2024-03-01") == 22
    assert ref_business_days("2024-02-01", "2024-03-01", holidays=["2024-02-19"]) == 21
    assert ref_business_days("2024-03-01", "2024-03-04", inclusive="both") == 2
    assert ref_business_days("2024-03-01", "2024-03-04", inclusive="start") == 1
    assert ref_business_days("2024-03-01", "2024-03-04", inclusive="end") == 1
    assert ref_business_days("2024-03-01", "2024-03-04", inclusive="none") == 0
    _expect_handler_error(lambda: ref_parse_iso_date("2024-2-3"), "INVALID_DATE_FORMAT")
    _expect_handler_error(lambda: ref_parse_iso_date("2023-02-29"), "INVALID_DATE")
    _expect_handler_error(lambda: ref_parse_duration("P"), "INVALID_DURATION")
    _expect_handler_error(lambda: ref_parse_duration("P1DT"), "INVALID_DURATION")
    _expect_handler_error(lambda: ref_add_duration("2024-01-01", "PT1H"), "TIME_REQUIRES_DATETIME")
    _expect_handler_error(lambda: ref_format_date("2024-01-01", "unknown"), "INVALID_STYLE")
    _expect_handler_error(lambda: ref_business_days("2024-01-02", "2024-01-01"), "INVALID_RANGE")
    _expect_handler_error(lambda: ref_business_days("2024-01-01", "2024-01-02", inclusive="bad"), "INVALID_INCLUSIVE")


def test_reference_stats_handlers():
    samples = [1, 2, 3, 4]
    assert ref_compute_mean(samples) == 2.5 and ref_compute_mean([1]) == 1.0
    assert ref_compute_median([3, 1, 2]) == 2.0 and ref_compute_median(samples) == 2.5
    assert ref_compute_percentile(samples, 50, "linear") == 2.5
    assert ref_compute_percentile(samples, 50, "lower") == 2.0
    assert ref_compute_percentile(samples, 50, "higher") == 3.0
    assert ref_compute_percentile(samples, 50, "midpoint") == 2.5
    assert ref_compute_percentile(samples, 50, "nearest_rank") == 2.0
    assert ref_compute_percentile(samples, 0, "linear") == 1.0
    assert ref_compute_percentile(samples, 100, "linear") == 4.0
    summary = ref_describe_samples([1, 2, 3, 4, 100])
    assert summary["count"] == 5 and summary["minimum"] == 1.0
    assert summary["maximum"] == 100.0 and summary["median"] == 3.0
    assert summary["outliers"] == [100.0] and summary["sum"] == 110.0
    single = ref_describe_samples([7])
    assert single["variance"] == 0.0 and single["iqr"] == 0.0
    _expect_handler_error(lambda: ref_compute_mean([]), "EMPTY_SAMPLES")
    _expect_handler_error(lambda: ref_compute_mean("123"), "INVALID_SAMPLES")
    _expect_handler_error(lambda: ref_compute_mean([1, True]), "INVALID_SAMPLE")
    _expect_handler_error(lambda: ref_compute_mean([1, float("inf")]), "NON_FINITE_SAMPLE")
    _expect_handler_error(lambda: ref_compute_percentile(samples, 101), "PERCENTILE_OUT_OF_RANGE")
    _expect_handler_error(lambda: ref_compute_percentile(samples, True), "INVALID_PERCENTILE")
    _expect_handler_error(lambda: ref_compute_percentile(samples, 50, "bad"), "UNKNOWN_METHOD")


def test_reference_text_handlers():
    sample = "the quick brown fox\njumps over"
    assert ref_analyze(sample) == {"characters": 30, "words": 6, "lines": 2, "longest_word": "quick"}
    assert ref_summarize(sample) == "6 words, 30 characters"
    assert ref_analyze("   ") == {"characters": 3, "words": 0, "lines": 0, "longest_word": ""}
    assert ref_summarize("") == "0 words, 0 characters"
    _expect_handler_error(lambda: ref_analyze(None), "INVALID_TEXT")
    _expect_handler_error(lambda: ref_summarize(42), "INVALID_TEXT")
```

## Examples

```python
result = run_system("demo", {"samples": [2, 4, 6, 8]})
print(result["status"], result["result"]["stats"]["median"], result["result"]["date"]["result"])
print([step["step"] for step in result["trace"]][:4])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five modules, declares all five dependencies, and matches the
  documented registry ids, names, and capability ownership.
- Registry, edge, and graph failures produce stable diagnostic codes for every failure mode listed.
- Topological order is deterministic and matches the documented pipeline order.
- Every declared capability has one embedded reference handler and demo mode records one trace
  step per capability in the same order.
- Invalid modes, payloads, dates, durations, CSV input, JSON values, samples, percentiles, and
  methods return structured errors instead of partial results.
- All modes are deterministic, stdlib-only, offline, and free of filesystem or network side effects.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate descriptor |
| Duplicate local or conflicting capability | `DUPLICATE_LOCAL_CAPABILITY`, `CAPABILITY_CONFLICT` | Keep capability names unique globally |
| Empty metadata fields | `EMPTY_MODULE_NAME`, `EMPTY_CONTRACT`, `EMPTY_FOCUS`, `EMPTY_PURITY`, `EMPTY_INPUTS`, `EMPTY_OUTPUTS`, `EMPTY_CAPABILITIES` | Fill every descriptor field |
| Unknown, self, or repeated requirement | `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DUPLICATE_REQUIREMENT` | Reference declared modules once and never self |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE` | Connect distinct declared modules without repeats |
| Composition cycle | `MODULE_CYCLE`, `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Invalid mode or payload key | `SystemError`, `INVALID_PAYLOAD` | Use `demo`, `inventory`, or `validate` and supported keys |
| Invalid demo input | `MALFORMED_CSV`, `INVALID_DATE_FORMAT`, `EMPTY_SAMPLES`, `UNKNOWN_METHOD`, `PERCENTILE_OUT_OF_RANGE` | Fix the value named in the structured error |

## Quick Reference

- `MODULES`: module ids in pipeline registry order.
- `MODULE_SPECS`: descriptors with contracts, focus, capabilities, inputs, outputs, requirements.
- `EDGES`: directed edges for the CSV, JSON, date, stats, text pipeline.
- `CAPABILITIES`: sorted union of module and system capabilities.
- `REFERENCE_HANDLERS`: capability-to-handler map for all eighteen module capabilities.
- `validate_registry()`, `validate_edges()`, `topological_order()`: registry and graph checks.
- `validate_composition()`, `inventory()`: composition report and structured inventory.
- `simulate_demo(options)`, `run_system(mode, payload)`: deterministic pipeline and modes.

## Related Modules

- [CSV Parser Module](./modules/csv-parser.mam)
- [JSON Transform Module](./modules/json-transform.mam)
- [Date and Duration Module](./modules/date-utils.mam)
- [Numeric Statistics Module](./modules/stats-utils.mam)
- [Text Statistics](./modules/module.mam)

## References

- [Module example README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM specification system composition](../../../spec/SPEC.md)
