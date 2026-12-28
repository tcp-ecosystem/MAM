---
# MAM Metadata
id: example-csv-parser
name: CSV Parser Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic CSV parsing, dialect detection, rendering, and table validation
  built on the Python standard library. Produces immutable tables and
  structured validation reports with stable diagnostic codes and no I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - module
  - csv
  - data
  - parsing

dependencies: []

capabilities:
  - parse_csv
  - detect_dialect
  - render_csv
  - validate_table

permissions:
  filesystem:
    - read
---

# CSV Parser Module

## Purpose

CSV Parser Module packages the common operations needed to handle delimited
text safely and deterministically: `detect_dialect` inspects a sample to infer
the delimiter, quote character, and line terminator; `parse_csv` turns text into
an immutable `CsvTable`; `validate_table` reports structural problems as a
collection of coded issues; and `render_csv` serializes a table back to text
using explicit dialect options.

The module is implemented with the Python 3.12 standard library (`csv`, `io`,
`collections`, `dataclasses`) and has no network, filesystem, environment, or
clock dependencies. Parsing is strict about malformed quoting so truncated or
unbalanced fields fail loudly instead of producing silently shifted columns.
Ragged rows are preserved by `parse_csv` rather than repaired, allowing
`validate_table` to report precise row and column diagnostics before a caller
decides whether to clean, reject, or quarantine a dataset.

All public operations validate their arguments and raise `CsvValidationError`,
a `ValueError` subclass with stable `code`, `field`, and `message` attributes
plus `to_dict()`. Tables are frozen dataclasses holding tuples of tuples, so
callers cannot mutate parsed data through accidental aliasing. Rendering uses
the standard library writer with minimal quoting by default, preserving commas,
quotes, and embedded newlines for reliable round trips.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | CSV document text for `parse_csv` |
| sample | string | Yes | Non-empty CSV sample for `detect_dialect` |
| table | object | Yes | `CsvTable` or mapping with `headers`, `rows`, optional `dialect` |
| delimiter | string | No | Single-character field delimiter; auto-detected by default; must differ from quotechar |
| quotechar | string | No | Single-character quote character; auto-detected by default |
| has_header | boolean | No | Treat the first parsed row as headers; default true |
| trim_whitespace | boolean | No | Strip leading and trailing whitespace from headers and cells; default false |
| skip_empty_rows | boolean | No | Skip rows with zero cells or a single empty cell; default false |
| max_rows | number | No | Maximum data rows allowed; integer from 1 to 1,000,000; default 100000 |
| max_cells | number | No | Maximum total cells allowed; integer from 1 to 10,000,000; default 1000000 |
| include_headers | boolean | No | Emit the header row when rendering; default true |
| quote_all | boolean | No | Quote every rendered field instead of only when required; default false |
| lineterminator | string | No | One of `\n`, `\r\n`, or `\r` for rendering; defaults to table dialect |
| candidates | array | No | Candidate delimiters for dialect detection; default comma, semicolon, tab, pipe |

Text longer than `MAX_TEXT_LENGTH` (1,000,000 characters) is rejected with
`TEXT_TOO_LONG`. Sample text for `detect_dialect` has the same upper bound and
must contain at least one non-whitespace character.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| table | object | Yes | Immutable `CsvTable` with `headers`, `rows`, and `dialect` |
| dialect | object | Yes | `CsvDialect` with delimiter, quotechar, lineterminator, and flags |
| report | object | Yes | `ValidationReport` with `valid`, `issues`, `row_count`, `column_count` |
| csv_text | string | Yes | Serialized CSV text from `render_csv` |
| records | array | Yes | Header-mapped row dictionaries from `CsvTable.to_records()` |

`CsvTable` exposes `row_count`, `column_count`, `to_records()`, and
`to_dict()`. `CsvDialect` exposes `delimiter`, `quotechar`, `lineterminator`,
`doublequote`, `skipinitialspace`, and `to_dict()`. `ValidationReport` exposes
`valid`, `issues`, `row_count`, `column_count`, and `to_dict()`. Each
`CsvIssue` carries `code`, `message`, optional `row`, optional `column`, and
`to_dict()`, where row and column numbers are 1-based.

## Capabilities

### parse_csv

Parse CSV text into an immutable `CsvTable`. When `delimiter` or `quotechar`
is omitted, `detect_dialect` chooses them from the input; explicit values
override detection and are validated before reading. Quoted fields, doubled
quote escapes, embedded delimiters, and embedded newlines follow standard CSV
semantics. The function rejects malformed quoting, text beyond the length
bound, option type errors, and rows or cells beyond configured limits.

### detect_dialect

Infer a `CsvDialect` from a sample string. Candidate delimiter and quote
character pairs are scored deterministically by whether they produce multiple
columns, how consistent the resulting field counts are across non-blank rows,
the modal column count, and candidate preference order. Line terminator
detection reports `\r\n` when present, `\r` for lone carriage returns, and `\n`
otherwise.

### render_csv

Serialize a `CsvTable` or compatible mapping to CSV text. Options override the
table dialect for delimiter, quote character, line terminator, header emission,
and all-field quoting. Cells must be strings without NUL bytes. Minimal quoting
escapes delimiters, quotes, and line breaks so `parse_csv` can reconstruct the
original headers and rows.

### validate_table

Inspect a `CsvTable` or mapping and return a `ValidationReport` without raising
for content problems. Checks cover empty tables, non-string and empty headers,
duplicate headers, header newlines, NUL bytes, non-sequence rows, ragged row
widths, and non-string cells. Structural failures, such as a non-table value or
missing mapping keys, raise `CsvValidationError` with `INVALID_TABLE`.

## Rules

- All operations are deterministic, offline, and side-effect free; no global
  or mutable shared state is used.
- Text and sample arguments must be strings. Non-string input raises
  `INVALID_TEXT` or `INVALID_SAMPLE` respectively.
- Text length above 1,000,000 characters raises `TEXT_TOO_LONG`; samples above
  the same bound raise `SAMPLE_TOO_LONG`.
- Delimiters and quote characters must be single characters other than CR, LF,
  or NUL, and must differ from each other; violations raise `INVALID_DIALECT`.
- Boolean flags reject integers and other truthy values with `INVALID_BOOLEAN`.
- `parse_csv` uses `csv.reader(..., strict=True)` so unterminated quotes raise
  `MALFORMED_CSV` with the underlying parser message.
- Blank lines parse as empty rows unless `skip_empty_rows=True`; with trimming
  enabled a single-cell whitespace row also counts as blank.
- `has_header=False` leaves `headers` empty and keeps every parsed row in
  `rows`; `has_header=True` promotes the first non-skipped row to headers.
- `parse_csv` never fabricates or pads cells; ragged rows are preserved for
  `validate_table` to diagnose.
- `detect_dialect` prefers earlier candidate delimiters and quote characters
  when scores tie, and defaults to comma and double quote for single-column
  samples.
- `validate_table` reports issues in a deterministic order: table-level, then
  headers left to right, then rows top to bottom and cells left to right.
- Header and cell checks treat whitespace-only headers as `EMPTY_HEADER`, exact
  duplicates as `DUPLICATE_HEADER`, and embedded newlines as `HEADER_NEWLINE`.
- `render_csv` emits `\n`, `\r\n`, or `\r` line terminators only and rejects
  other values with `INVALID_LINETERMINATOR`.
- Every failure exposes `CsvValidationError.code`, `.field`, `.message`, and
  `.to_dict()`; module-level functions only use the standard library.

## Workflow

```mermaid
flowchart TD
    A[CSV text] --> B{delimiter and quotechar supplied}
    B -->|no| C[detect_dialect scores candidates]
    B -->|yes| D[validate explicit dialect]
    C --> E[dialect selected or empty-input default]
    D --> F[configure strict csv.reader]
    E --> F
    F --> G{csv.Error raised}
    G -->|yes| X[raise CsvValidationError MALFORMED_CSV]
    G -->|no| H[trim or skip rows, enforce row and cell limits]
    H --> I{has_header}
    I -->|yes| J[first row headers, remainder data]
    I -->|no| K[empty headers, all rows data]
    J --> L[build immutable CsvTable]
    K --> L
    L --> M[validate_table emits coded issues]
    L --> N[render_csv serializes with quoting]
```

## Python

```python
"""Deterministic CSV parsing, dialect detection, validation, and rendering."""

from __future__ import annotations

import csv
import io
from collections import Counter
from dataclasses import dataclass, field
from typing import Any, Mapping

MAX_TEXT_LENGTH = 1_000_000
MAX_ROWS_LIMIT = 1_000_000
MAX_CELLS_LIMIT = 10_000_000
DEFAULT_MAX_ROWS = 100_000
DEFAULT_MAX_CELLS = 1_000_000

DEFAULT_DELIMITERS = (",", ";", "\t", "|")
DEFAULT_QUOTECHARS = ('"', "'")
VALID_LINETERMINATORS = ("\n", "\r\n", "\r")

_FORBIDDEN_CHARS = ("\r", "\n", "\x00")


class CsvValidationError(ValueError):
    """Structured validation failure with a stable diagnostic code."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code = code
        self.field = field
        self.message = message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        """Return the diagnostic as a serializable dictionary."""
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class CsvDialect:
    """Immutable CSV dialect description."""

    delimiter: str = ","
    quotechar: str = '"'
    lineterminator: str = "\n"
    doublequote: bool = True
    skipinitialspace: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "delimiter": self.delimiter,
            "quotechar": self.quotechar,
            "lineterminator": self.lineterminator,
            "doublequote": self.doublequote,
            "skipinitialspace": self.skipinitialspace,
        }


@dataclass(frozen=True)
class CsvTable:
    """Immutable parsed CSV table with headers, rows, and dialect."""

    headers: tuple[str, ...] = ()
    rows: tuple[tuple[str, ...], ...] = ()
    dialect: CsvDialect = field(default_factory=CsvDialect)

    @property
    def row_count(self) -> int:
        return len(self.rows)

    @property
    def column_count(self) -> int:
        if self.headers:
            return len(self.headers)
        return max((len(row) for row in self.rows), default=0)

    def to_dict(self) -> dict[str, Any]:
        return {
            "headers": list(self.headers),
            "rows": [list(row) for row in self.rows],
            "dialect": self.dialect.to_dict(),
        }

    def to_records(self) -> list[dict[str, str]]:
        """Return rows as dictionaries keyed by header name."""
        if not self.headers:
            raise CsvValidationError(
                "NO_HEADERS", "headers", "table has no headers"
            )
        records: list[dict[str, str]] = []
        for index, row in enumerate(self.rows, start=1):
            if len(row) != len(self.headers):
                raise CsvValidationError(
                    "RAGGED_ROW",
                    "rows",
                    f"row {index} has {len(row)} cells; expected {len(self.headers)}",
                )
            records.append(dict(zip(self.headers, row)))
        return records


@dataclass(frozen=True)
class CsvIssue:
    """One structural issue discovered by validate_table."""

    code: str
    message: str
    row: int | None = None
    column: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "message": self.message,
            "row": self.row,
            "column": self.column,
        }


@dataclass(frozen=True)
class ValidationReport:
    """Deterministic table validation result."""

    valid: bool
    issues: tuple[CsvIssue, ...]
    row_count: int
    column_count: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "issues": [issue.to_dict() for issue in self.issues],
            "row_count": self.row_count,
            "column_count": self.column_count,
        }


def _validate_text(text: Any, field_name: str = "text") -> str:
    if not isinstance(text, str):
        code = "INVALID_TEXT" if field_name == "text" else "INVALID_SAMPLE"
        raise CsvValidationError(code, field_name, f"{field_name} must be a string")
    if len(text) > MAX_TEXT_LENGTH:
        code = "TEXT_TOO_LONG" if field_name == "text" else "SAMPLE_TOO_LONG"
        raise CsvValidationError(
            code,
            field_name,
            f"{field_name} length {len(text)} exceeds maximum {MAX_TEXT_LENGTH}",
        )
    return text


def _validate_character(value: Any, field_name: str, code: str) -> str:
    if not isinstance(value, str) or len(value) != 1 or value in _FORBIDDEN_CHARS:
        raise CsvValidationError(
            code,
            field_name,
            f"{field_name} must be a single character other than CR, LF, or NUL",
        )
    return value


def _validate_delimiter(value: Any, field_name: str = "delimiter") -> str:
    return _validate_character(value, field_name, "INVALID_DELIMITER")


def _validate_quotechar(value: Any, field_name: str = "quotechar") -> str:
    return _validate_character(value, field_name, "INVALID_QUOTECHAR")


def _validate_lineterminator(value: Any) -> str:
    if not isinstance(value, str) or value not in VALID_LINETERMINATORS:
        raise CsvValidationError(
            "INVALID_LINETERMINATOR",
            "lineterminator",
            "lineterminator must be one of \\n, \\r\\n, or \\r",
        )
    return value


def _validate_bool(value: Any, field_name: str) -> bool:
    if not isinstance(value, bool):
        raise CsvValidationError(
            "INVALID_BOOLEAN", field_name, f"{field_name} must be a boolean"
        )
    return value


def _validate_bounded_int(
    value: Any, field_name: str, code: str, maximum: int
) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise CsvValidationError(code, field_name, f"{field_name} must be an integer")
    if value < 1 or value > maximum:
        raise CsvValidationError(
            code,
            field_name,
            f"{field_name} must be between 1 and {maximum}",
        )
    return value


def _validate_dialect_pair(delimiter: str, quotechar: str) -> None:
    if delimiter == quotechar:
        raise CsvValidationError(
            "INVALID_DIALECT",
            "delimiter",
            "delimiter and quotechar must be different characters",
        )


def _detect_lineterminator(text: str) -> str:
    if "\r\n" in text:
        return "\r\n"
    if "\r" in text and "\n" not in text:
        return "\r"
    return "\n"


def _validate_choices(
    values: Any, field_name: str, code: str, validator
) -> tuple[str, ...]:
    if not isinstance(values, (list, tuple)) or not values:
        raise CsvValidationError(
            code, field_name, f"{field_name} must be a non-empty list or tuple"
        )
    cleaned: list[str] = []
    for value in values:
        char = validator(value, field_name)
        if char not in cleaned:
            cleaned.append(char)
    if not cleaned:
        raise CsvValidationError(
            code, field_name, f"{field_name} must contain at least one character"
        )
    return tuple(cleaned)


def detect_dialect(
    sample: str,
    candidates: tuple[str, ...] | list[str] = DEFAULT_DELIMITERS,
    quotechars: tuple[str, ...] | list[str] = DEFAULT_QUOTECHARS,
) -> CsvDialect:
    """Infer delimiter, quotechar, and line terminator from a CSV sample."""
    validated = _validate_text(sample, "sample")
    if not validated.strip():
        raise CsvValidationError("EMPTY_SAMPLE", "sample", "sample must not be empty")
    delimiter_choices = _validate_choices(
        candidates, "candidates", "INVALID_CANDIDATES", _validate_delimiter
    )
    quote_choices = _validate_choices(
        quotechars, "quotechars", "INVALID_QUOTECHARS", _validate_quotechar
    )
    best_delimiter_score: tuple[int, float, int, int] | None = None
    best_delimiter = delimiter_choices[0]
    best_quotechar = quote_choices[0]
    for delimiter_index, delimiter in enumerate(delimiter_choices):
        delimiter_best: tuple[tuple[int, float, int, int], str] | None = None
        delimiter_stats: tuple[int, float, int] | None = None
        for quote_index, quotechar in enumerate(quote_choices):
            if delimiter == quotechar:
                continue
            widths: list[int] = []
            try:
                reader = csv.reader(
                    io.StringIO(validated, newline=""),
                    delimiter=delimiter,
                    quotechar=quotechar,
                    doublequote=True,
                    skipinitialspace=False,
                    strict=False,
                )
                for row in reader:
                    if not row or (len(row) == 1 and row[0] == ""):
                        continue
                    widths.append(len(row))
                    if len(widths) >= 200:
                        break
            except csv.Error:
                continue
            if not widths:
                continue
            frequencies = Counter(widths)
            modal_width, modal_frequency = max(
                frequencies.items(), key=lambda item: (item[1], item[0])
            )
            consistency = modal_frequency / len(widths)
            multiple_columns = 1 if modal_width > 1 else 0
            quote_boundaries = 0
            for position, character in enumerate(validated):
                if character != quotechar:
                    continue
                previous = validated[position - 1] if position > 0 else ""
                following = (
                    validated[position + 1]
                    if position + 1 < len(validated)
                    else ""
                )
                if (
                    previous in ("", "\n", "\r", delimiter)
                    or following in ("", "\n", "\r", delimiter)
                ):
                    quote_boundaries += 1
            quote_present = 1 if quote_boundaries > 0 else 0
            quote_score = (
                quote_present,
                round(consistency, 9),
                modal_width,
                -quote_index,
            )
            if delimiter_best is None or quote_score > delimiter_best[0]:
                delimiter_best = (quote_score, quotechar)
                delimiter_stats = (multiple_columns, round(consistency, 9), modal_width)
        if delimiter_best is None or delimiter_stats is None:
            continue
        delimiter_score = (
            delimiter_stats[0],
            delimiter_stats[1],
            delimiter_stats[2],
            -delimiter_index,
        )
        if best_delimiter_score is None or delimiter_score > best_delimiter_score:
            best_delimiter_score = delimiter_score
            best_delimiter = delimiter
            best_quotechar = delimiter_best[1]
    if best_delimiter_score is None:
        raise CsvValidationError(
            "MALFORMED_SAMPLE",
            "sample",
            "sample could not be parsed with any candidate dialect",
        )
    return CsvDialect(
        delimiter=best_delimiter,
        quotechar=best_quotechar,
        lineterminator=_detect_lineterminator(validated),
    )


def parse_csv(
    text: str,
    delimiter: str | None = None,
    quotechar: str | None = None,
    has_header: bool = True,
    trim_whitespace: bool = False,
    skip_empty_rows: bool = False,
    max_rows: int = DEFAULT_MAX_ROWS,
    max_cells: int = DEFAULT_MAX_CELLS,
) -> CsvTable:
    """Parse CSV text into an immutable CsvTable with strict error handling."""
    validated = _validate_text(text, "text")
    has_header = _validate_bool(has_header, "has_header")
    trim_whitespace = _validate_bool(trim_whitespace, "trim_whitespace")
    skip_empty_rows = _validate_bool(skip_empty_rows, "skip_empty_rows")
    max_rows = _validate_bounded_int(
        max_rows, "max_rows", "INVALID_MAX_ROWS", MAX_ROWS_LIMIT
    )
    max_cells = _validate_bounded_int(
        max_cells, "max_cells", "INVALID_MAX_CELLS", MAX_CELLS_LIMIT
    )
    explicit_delimiter = (
        _validate_delimiter(delimiter) if delimiter is not None else None
    )
    explicit_quotechar = (
        _validate_quotechar(quotechar) if quotechar is not None else None
    )
    if explicit_delimiter is not None and explicit_quotechar is not None:
        _validate_dialect_pair(explicit_delimiter, explicit_quotechar)
    if (explicit_delimiter is None or explicit_quotechar is None) and validated.strip():
        detected = detect_dialect(validated)
        parsed_delimiter = explicit_delimiter or detected.delimiter
        parsed_quotechar = explicit_quotechar or detected.quotechar
    else:
        parsed_delimiter = explicit_delimiter or ","
        parsed_quotechar = explicit_quotechar or '"'
    _validate_dialect_pair(parsed_delimiter, parsed_quotechar)
    dialect = CsvDialect(
        delimiter=parsed_delimiter,
        quotechar=parsed_quotechar,
        lineterminator=_detect_lineterminator(validated),
    )
    raw_rows: list[tuple[str, ...]] = []
    total_cells = 0
    row_budget = max_rows + (1 if has_header else 0)
    reader = csv.reader(
        io.StringIO(validated, newline=""),
        delimiter=dialect.delimiter,
        quotechar=dialect.quotechar,
        doublequote=True,
        skipinitialspace=False,
        strict=True,
    )
    try:
        for row in reader:
            cells = [cell.strip() for cell in row] if trim_whitespace else row
            if skip_empty_rows and (
                not cells or (len(cells) == 1 and cells[0] == "")
            ):
                continue
            if len(raw_rows) + 1 > row_budget:
                raise CsvValidationError(
                    "ROW_LIMIT_EXCEEDED",
                    "max_rows",
                    f"row count exceeds max_rows limit of {max_rows}",
                )
            total_cells += len(cells)
            if total_cells > max_cells:
                raise CsvValidationError(
                    "TABLE_TOO_LARGE",
                    "max_cells",
                    f"cell count exceeds max_cells limit of {max_cells}",
                )
            raw_rows.append(tuple(cells))
    except csv.Error as exc:
        raise CsvValidationError(
            "MALFORMED_CSV", "text", f"malformed CSV: {exc}"
        ) from exc
    if has_header and raw_rows:
        headers = raw_rows[0]
        data_rows = tuple(raw_rows[1:])
    elif has_header:
        headers = ()
        data_rows = ()
    else:
        headers = ()
        data_rows = tuple(raw_rows)
    return CsvTable(headers=headers, rows=data_rows, dialect=dialect)


def _dialect_from_mapping(value: Any, field_name: str = "dialect") -> CsvDialect:
    if isinstance(value, CsvDialect):
        _validate_dialect_pair(value.delimiter, value.quotechar)
        _validate_lineterminator(value.lineterminator)
        return value
    if isinstance(value, Mapping):
        delimiter = _validate_delimiter(value.get("delimiter", ","))
        quotechar = _validate_quotechar(value.get("quotechar", '"'))
        lineterminator = _validate_lineterminator(value.get("lineterminator", "\n"))
        _validate_dialect_pair(delimiter, quotechar)
        return CsvDialect(
            delimiter=delimiter,
            quotechar=quotechar,
            lineterminator=lineterminator,
        )
    raise CsvValidationError(
        "INVALID_DIALECT", field_name, "dialect must be CsvDialect or a mapping"
    )


def _extract_table(
    table: Any,
) -> tuple[list[Any] | tuple[Any, ...], list[Any] | tuple[Any, ...], CsvDialect]:
    if isinstance(table, CsvTable):
        return table.headers, table.rows, table.dialect
    if isinstance(table, Mapping):
        if "headers" not in table or "rows" not in table:
            raise CsvValidationError(
                "INVALID_TABLE",
                "table",
                "table mapping must contain headers and rows keys",
            )
        headers = table["headers"]
        rows = table["rows"]
        if not isinstance(headers, (list, tuple)) or isinstance(headers, (str, bytes)):
            raise CsvValidationError(
                "INVALID_TABLE", "headers", "headers must be a list or tuple"
            )
        if not isinstance(rows, (list, tuple)) or isinstance(rows, (str, bytes)):
            raise CsvValidationError(
                "INVALID_TABLE", "rows", "rows must be a list or tuple"
            )
        dialect_value = table.get("dialect")
        dialect = (
            CsvDialect()
            if dialect_value is None
            else _dialect_from_mapping(dialect_value)
        )
        return headers, rows, dialect
    raise CsvValidationError(
        "INVALID_TABLE", "table", "table must be a CsvTable or mapping"
    )


def validate_table(table: CsvTable | Mapping[str, Any]) -> ValidationReport:
    """Validate table structure and contents into a structured report."""
    headers, rows, _ = _extract_table(table)
    issues: list[CsvIssue] = []
    if not headers and not rows:
        issues.append(
            CsvIssue("EMPTY_TABLE", "table contains no headers and no rows")
        )
    seen_headers: dict[str, int] = {}
    for column, header in enumerate(headers, start=1):
        if not isinstance(header, str):
            issues.append(
                CsvIssue(
                    "INVALID_HEADER",
                    f"header at column {column} must be a string",
                    column=column,
                )
            )
            continue
        if "\x00" in header:
            issues.append(
                CsvIssue(
                    "NUL_BYTE",
                    "header contains a NUL byte",
                    column=column,
                )
            )
        if "\n" in header or "\r" in header:
            issues.append(
                CsvIssue(
                    "HEADER_NEWLINE",
                    "header contains a line break",
                    column=column,
                )
            )
        if not header.strip():
            issues.append(
                CsvIssue(
                    "EMPTY_HEADER",
                    "header must not be empty or whitespace-only",
                    column=column,
                )
            )
        elif header in seen_headers:
            issues.append(
                CsvIssue(
                    "DUPLICATE_HEADER",
                    f"duplicate header {header!r}; first seen at column {seen_headers[header]}",
                    column=column,
                )
            )
        else:
            seen_headers[header] = column
    expected_width: int | None = len(headers) if headers else None
    first_row_width = 0
    for row_index, row in enumerate(rows, start=1):
        if not isinstance(row, (list, tuple)) or isinstance(row, (str, bytes)):
            issues.append(
                CsvIssue(
                    "INVALID_ROW",
                    f"row {row_index} must be a list or tuple",
                    row=row_index,
                )
            )
            continue
        if row_index == 1:
            first_row_width = len(row)
        if not headers and expected_width is None:
            expected_width = len(row)
        if expected_width is not None and len(row) != expected_width:
            issues.append(
                CsvIssue(
                    "RAGGED_ROW",
                    f"row {row_index} has {len(row)} cells; expected {expected_width}",
                    row=row_index,
                )
            )
        for column_index, cell in enumerate(row, start=1):
            if not isinstance(cell, str):
                issues.append(
                    CsvIssue(
                        "INVALID_CELL",
                        f"cell at row {row_index}, column {column_index} must be a string",
                        row=row_index,
                        column=column_index,
                    )
                )
            elif "\x00" in cell:
                issues.append(
                    CsvIssue(
                        "NUL_BYTE",
                        f"cell at row {row_index}, column {column_index} contains a NUL byte",
                        row=row_index,
                        column=column_index,
                    )
                )
    column_count = len(headers) if headers else first_row_width
    return ValidationReport(
        valid=not issues,
        issues=tuple(issues),
        row_count=len(rows),
        column_count=column_count,
    )


def render_csv(
    table: CsvTable | Mapping[str, Any],
    delimiter: str | None = None,
    quotechar: str | None = None,
    lineterminator: str | None = None,
    include_headers: bool = True,
    quote_all: bool = False,
) -> str:
    """Serialize a table to CSV text with explicit dialect options."""
    headers, rows, dialect = _extract_table(table)
    include_headers = _validate_bool(include_headers, "include_headers")
    quote_all = _validate_bool(quote_all, "quote_all")
    rendered_delimiter = (
        _validate_delimiter(delimiter)
        if delimiter is not None
        else _validate_delimiter(dialect.delimiter)
    )
    rendered_quotechar = (
        _validate_quotechar(quotechar)
        if quotechar is not None
        else _validate_quotechar(dialect.quotechar)
    )
    rendered_lineterminator = (
        _validate_lineterminator(lineterminator)
        if lineterminator is not None
        else _validate_lineterminator(dialect.lineterminator)
    )
    _validate_dialect_pair(rendered_delimiter, rendered_quotechar)
    clean_headers: list[str] = []
    for column, header in enumerate(headers, start=1):
        if not isinstance(header, str):
            raise CsvValidationError(
                "INVALID_CELL",
                "headers",
                f"header at column {column} must be a string",
            )
        if "\x00" in header:
            raise CsvValidationError(
                "NUL_BYTE",
                "headers",
                f"header at column {column} contains a NUL byte",
            )
        clean_headers.append(header)
    clean_rows: list[list[str]] = []
    for row_index, row in enumerate(rows, start=1):
        if not isinstance(row, (list, tuple)) or isinstance(row, (str, bytes)):
            raise CsvValidationError(
                "INVALID_ROW", "rows", f"row {row_index} must be a list or tuple"
            )
        clean_row: list[str] = []
        for column_index, cell in enumerate(row, start=1):
            if not isinstance(cell, str):
                raise CsvValidationError(
                    "INVALID_CELL",
                    "rows",
                    f"cell at row {row_index}, column {column_index} must be a string",
                )
            if "\x00" in cell:
                raise CsvValidationError(
                    "NUL_BYTE",
                    "rows",
                    f"cell at row {row_index}, column {column_index} contains a NUL byte",
                )
            clean_row.append(cell)
        clean_rows.append(clean_row)
    buffer = io.StringIO(newline="")
    writer = csv.writer(
        buffer,
        delimiter=rendered_delimiter,
        quotechar=rendered_quotechar,
        doublequote=True,
        skipinitialspace=False,
        lineterminator=rendered_lineterminator,
        quoting=csv.QUOTE_ALL if quote_all else csv.QUOTE_MINIMAL,
    )
    if include_headers and clean_headers:
        writer.writerow(clean_headers)
    for clean_row in clean_rows:
        writer.writerow(clean_row)
    return buffer.getvalue()
```

## Tests

### Input

```yaml
text: "name,age\nAda,36\nLinus,55\n"
```

### Expected

```yaml
headers: ["name", "age"]
rows: [["Ada", "36"], ["Linus", "55"]]
```

```python
def _expect_csv_error(call, code: str) -> CsvValidationError:
    try:
        call()
    except CsvValidationError as exc:
        assert exc.code == code
        assert isinstance(exc, ValueError)
        payload = exc.to_dict()
        assert set(payload) == {"code", "field", "message"}
        assert payload["code"] == code
        return exc
    raise AssertionError(f"expected CsvValidationError {code}")


def test_detect_dialect_common_delimiters():
    comma = detect_dialect("name,age\nAda,36\nLinus,55\n")
    assert comma.delimiter == ","
    assert comma.quotechar == '"'
    assert comma.lineterminator == "\n"
    semicolon = detect_dialect("name;price\nwidget;1,50\n")
    assert semicolon.delimiter == ";"
    tabbed = detect_dialect("a\tb\n1\t2\n")
    assert tabbed.delimiter == "\t"
    piped = detect_dialect("a|b\n1|2\n")
    assert piped.delimiter == "|"


def test_detect_dialect_quotes_and_line_endings():
    crlf = detect_dialect("a,b\r\n1,2\r\n")
    assert crlf.lineterminator == "\r\n"
    lone_cr = detect_dialect("a;b\r1;2\r")
    assert lone_cr.delimiter == ";" and lone_cr.lineterminator == "\r"
    quoted = detect_dialect('"a,b";c\n"d,e";f\n')
    assert quoted.delimiter == ";" and quoted.quotechar == '"'
    single = detect_dialect("'a;b',c\n'd;e',f\n")
    assert single.delimiter == "," and single.quotechar == "'"
    single_column = detect_dialect("only\nvalues\n")
    assert single_column.delimiter == "," and single_column.quotechar == '"'


def test_detect_dialect_validation_and_candidates():
    _expect_csv_error(lambda: detect_dialect(123), "INVALID_SAMPLE")
    _expect_csv_error(lambda: detect_dialect("  \n\t "), "EMPTY_SAMPLE")
    _expect_csv_error(
        lambda: detect_dialect("a,b\n1,2", candidates=[]), "INVALID_CANDIDATES"
    )
    _expect_csv_error(
        lambda: detect_dialect("a,b\n1,2", candidates=("||",)),
        "INVALID_DELIMITER",
    )
    _expect_csv_error(
        lambda: detect_dialect("a,b\n1,2", quotechars=()), "INVALID_QUOTECHARS"
    )
    forced = detect_dialect("a,b|c\n1,2|3", candidates=("|",), quotechars=('"',))
    assert forced.delimiter == "|"
    assert forced.to_dict() == {
        "delimiter": "|",
        "quotechar": '"',
        "lineterminator": "\n",
        "doublequote": True,
        "skipinitialspace": False,
    }


def test_parse_csv_quoted_fields_and_records():
    text = 'name,age,note\nAda,36,"likes, commas"\nLinus,55,"line1\nline2"\n'
    table = parse_csv(text)
    assert table.headers == ("name", "age", "note")
    assert table.rows == (
        ("Ada", "36", "likes, commas"),
        ("Linus", "55", "line1\nline2"),
    )
    assert table.row_count == 2 and table.column_count == 3
    assert table.dialect.delimiter == ","
    assert table.to_records() == [
        {"name": "Ada", "age": "36", "note": "likes, commas"},
        {"name": "Linus", "age": "55", "note": "line1\nline2"},
    ]
    escaped = parse_csv('a,b\n"say ""hi""",2\n')
    assert escaped.rows == (('say "hi"', "2"),)


def test_parse_csv_headerless_trim_and_skip_rows():
    headerless = parse_csv("a,b\n1,2\n", has_header=False)
    assert headerless.headers == ()
    assert headerless.rows == (("a", "b"), ("1", "2"))
    assert headerless.column_count == 2
    trimmed = parse_csv(" a , b \n c , d \n", trim_whitespace=True)
    assert trimmed.headers == ("a", "b")
    assert trimmed.rows == (("c", "d"),)
    spaced = "a,b\n\n1,2\n   \n,\n"
    kept = parse_csv(spaced)
    assert len(kept.rows) == 4
    skipped = parse_csv(spaced, skip_empty_rows=True, trim_whitespace=True)
    assert skipped.rows == (("1", "2"), ("", ""))


def test_parse_csv_empty_crlf_and_override():
    empty = parse_csv("")
    assert empty.headers == () and empty.rows == ()
    assert empty.row_count == 0 and empty.column_count == 0
    crlf = parse_csv("a,b\r\n1,2\r\n")
    assert crlf.headers == ("a", "b") and crlf.rows == (("1", "2"),)
    assert crlf.dialect.lineterminator == "\r\n"
    auto = parse_csv("a;b\n1;2\n")
    assert auto.dialect.delimiter == ";"
    assert auto.headers == ("a", "b") and auto.rows == (("1", "2"),)
    forced = parse_csv("a|b\n1|2\n", delimiter="|", quotechar='"')
    assert forced.headers == ("a", "b") and forced.rows == (("1", "2"),)
    assert parse_csv("a,b\n", has_header=True).rows == ()


def test_parse_csv_malformed_and_limits():
    _expect_csv_error(
        lambda: parse_csv('a,b\n"unterminated,2\n'), "MALFORMED_CSV"
    )
    _expect_csv_error(lambda: parse_csv(None), "INVALID_TEXT")
    _expect_csv_error(
        lambda: parse_csv("a" * (MAX_TEXT_LENGTH + 1)), "TEXT_TOO_LONG"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2\n3,4\n", max_rows=1), "ROW_LIMIT_EXCEEDED"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2,3\n", max_cells=4), "TABLE_TOO_LARGE"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2", max_rows=0), "INVALID_MAX_ROWS"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2", max_rows=True), "INVALID_MAX_ROWS"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2", max_cells="10"), "INVALID_MAX_CELLS"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b\n1,2", has_header=1), "INVALID_BOOLEAN"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b", trim_whitespace="yes"), "INVALID_BOOLEAN"
    )
    _expect_csv_error(
        lambda: parse_csv("a,b", skip_empty_rows=0), "INVALID_BOOLEAN"
    )


def test_parse_csv_option_validation():
    for bad in ("", "||", "\n", "\x00", 5):
        _expect_csv_error(
            lambda value=bad: parse_csv("a,b", delimiter=value, quotechar='"'),
            "INVALID_DELIMITER",
        )
    for bad in ("", "''", "\r", "\x00", None):
        _expect_csv_error(
            lambda value=bad: parse_csv("a,b", delimiter=",", quotechar=value),
            "INVALID_QUOTECHAR",
        ) if bad is not None else None
    _expect_csv_error(
        lambda: parse_csv("a,b", delimiter='"', quotechar='"'), "INVALID_DIALECT"
    )
    _expect_csv_error(
        lambda: parse_csv("a;b", delimiter=";", quotechar=";"), "INVALID_DIALECT"
    )


def test_validate_table_valid_and_empty():
    report = validate_table(parse_csv("a,b\n1,2\n"))
    assert report.valid is True and report.issues == ()
    assert report.row_count == 1 and report.column_count == 2
    assert report.to_dict() == {
        "valid": True,
        "issues": [],
        "row_count": 1,
        "column_count": 2,
    }
    header_only = validate_table(parse_csv("a,b\n"))
    assert header_only.valid is True and header_only.row_count == 0
    empty = validate_table(parse_csv(""))
    assert empty.valid is False
    assert [issue.code for issue in empty.issues] == ["EMPTY_TABLE"]
    mapping = validate_table({"headers": ["a", "b"], "rows": [["1", "2"]]})
    assert mapping.valid is True


def test_validate_table_header_and_row_issues():
    duplicates = validate_table(parse_csv("a,a\n1,2\n"))
    assert not duplicates.valid
    assert [(i.code, i.column) for i in duplicates.issues] == [
        ("DUPLICATE_HEADER", 2)
    ]
    blanks = validate_table(parse_csv("a, \n1,2\n"))
    assert [(i.code, i.column) for i in blanks.issues] == [("EMPTY_HEADER", 2)]
    ragged = validate_table(parse_csv("a,b\n1\n2,3,4\n"))
    assert [(i.code, i.row) for i in ragged.issues] == [
        ("RAGGED_ROW", 1),
        ("RAGGED_ROW", 2),
    ]
    nul = validate_table(parse_csv("a,b\n1,\x002\n"))
    assert [(i.code, i.row, i.column) for i in nul.issues] == [
        ("NUL_BYTE", 1, 2)
    ]
    newline_header = validate_table(parse_csv('"a\nb",c\n1,2\n'))
    assert any(
        issue.code == "HEADER_NEWLINE" and issue.column == 1
        for issue in newline_header.issues
    )
    bad_mapping = validate_table(
        {"headers": [1, "b"], "rows": [[2, "x"], "not-a-row"]}
    )
    codes = [issue.code for issue in bad_mapping.issues]
    assert "INVALID_HEADER" in codes
    assert "INVALID_CELL" in codes
    assert "INVALID_ROW" in codes


def test_validate_table_headerless_and_structural_errors():
    headerless = validate_table(parse_csv("1,2\n3,4\n", has_header=False))
    assert headerless.valid is True and headerless.column_count == 2
    ragged = validate_table(parse_csv("1,2\n3\n", has_header=False))
    assert [(i.code, i.row) for i in ragged.issues] == [("RAGGED_ROW", 2)]
    for bad in (123, None, ["a"], {"headers": ["a"]}, {"rows": []}):
        _expect_csv_error(lambda value=bad: validate_table(value), "INVALID_TABLE")
    _expect_csv_error(
        lambda: validate_table({"headers": "ab", "rows": []}), "INVALID_TABLE"
    )
    _expect_csv_error(
        lambda: validate_table({"headers": ["a"], "rows": "bad"}), "INVALID_TABLE"
    )
    _expect_csv_error(
        lambda: validate_table(
            {"headers": ["a"], "rows": [], "dialect": {"delimiter": "||"}}
        ),
        "INVALID_DELIMITER",
    )


def test_render_csv_roundtrip_and_options():
    original = parse_csv('name,note\nAda,"likes, commas"\nLinus,"line1\nline2"\n')
    rendered = render_csv(original)
    assert 'Ada,"likes, commas"' in rendered
    reparsed = parse_csv(rendered)
    assert reparsed.headers == original.headers
    assert reparsed.rows == original.rows
    custom = render_csv(
        {"headers": ["a", "b"], "rows": [["1", "2"]]},
        delimiter=";",
        lineterminator="\r\n",
    )
    assert custom == "a;b\r\n1;2\r\n"
    quoted_all = render_csv(
        {"headers": ["a", "b"], "rows": [["1", "2"]]},
        delimiter=";",
        lineterminator="\n",
        quote_all=True,
    )
    assert quoted_all == '"a";"b"\n"1";"2"\n'
    no_headers = render_csv(original, include_headers=False)
    assert no_headers.splitlines()[0].startswith("Ada")
    assert render_csv({"headers": [], "rows": []}) == ""
    assert render_csv({"headers": ["a", "b"], "rows": []}) == "a,b\n"


def test_render_csv_validation_and_records():
    for bad in (123, {"headers": ["a"]}):
        _expect_csv_error(lambda value=bad: render_csv(value), "INVALID_TABLE")
    _expect_csv_error(
        lambda: render_csv({"headers": [1], "rows": []}), "INVALID_CELL"
    )
    _expect_csv_error(
        lambda: render_csv({"headers": ["a"], "rows": [["\x00"]]}), "NUL_BYTE"
    )
    _expect_csv_error(
        lambda: render_csv(
            {"headers": ["a"], "rows": [["1"]]}, delimiter="||"
        ),
        "INVALID_DELIMITER",
    )
    _expect_csv_error(
        lambda: render_csv(
            {"headers": ["a"], "rows": [["1"]]}, quotechar=""
        ),
        "INVALID_QUOTECHAR",
    )
    _expect_csv_error(
        lambda: render_csv(
            {"headers": ["a"], "rows": [["1"]]}, lineterminator="\n\n"
        ),
        "INVALID_LINETERMINATOR",
    )
    _expect_csv_error(
        lambda: render_csv(
            {"headers": ["a"], "rows": [["1"]]}, delimiter="'", quotechar="'"
        ),
        "INVALID_DIALECT",
    )
    _expect_csv_error(
        lambda: render_csv(
            {"headers": ["a"], "rows": []}, include_headers="yes"
        ),
        "INVALID_BOOLEAN",
    )
    _expect_csv_error(
        lambda: render_csv({"headers": ["a"], "rows": []}, quote_all=1),
        "INVALID_BOOLEAN",
    )
    headerless = parse_csv("1,2\n", has_header=False)
    _expect_csv_error(headerless.to_records, "NO_HEADERS")
    ragged = CsvTable(headers=("a", "b"), rows=(("1",),))
    _expect_csv_error(ragged.to_records, "RAGGED_ROW")


def test_table_and_error_serialization():
    table = parse_csv("x,y\n1,2\n")
    payload = table.to_dict()
    assert payload["headers"] == ["x", "y"]
    assert payload["rows"] == [["1", "2"]]
    assert payload["dialect"]["delimiter"] == ","
    error = _expect_csv_error(lambda: parse_csv(5), "INVALID_TEXT")
    assert error.to_dict() == {
        "code": "INVALID_TEXT",
        "field": "text",
        "message": "text must be a string",
    }
    issue = CsvIssue("X", "message", row=1, column=2)
    assert issue.to_dict() == {
        "code": "X",
        "message": "message",
        "row": 1,
        "column": 2,
    }
```

## Examples

### Detect Dialect and Parse

```python
sample = "name;price;note\nwidget;1,50;\"in stock\"\nbolt;0,20;\"back order\"\n"
dialect = detect_dialect(sample)
print("dialect:", dialect.to_dict())
table = parse_csv(sample)
print("headers:", table.headers)
print("rows:", table.rows)
print("records:", table.to_records())
```

### Validate a Dirty Table

```python
dirty = "id,name,name\n1,Ada\n2,Linus,extra\n"
table = parse_csv(dirty)
report = validate_table(table)
print("valid:", report.valid)
for issue in report.issues:
    print(issue.code, issue.row, issue.column, issue.message)
```

### Render With Custom Options

```python
table = parse_csv('a,b\n"x,y","line1\nline2"\n')
print(repr(render_csv(table)))
print(repr(render_csv(table, lineterminator="\r\n")))
print(repr(render_csv(table, quote_all=True)))
print(repr(render_csv(table, include_headers=False)))
```

### Reject Malformed Input

```python
for bad in ('a,b\n"unterminated,2\n', "a,b\n1,2\n3,4\n"):
    try:
        if "unterminated" in bad:
            parse_csv(bad)
        else:
            parse_csv(bad, max_rows=1)
    except CsvValidationError as error:
        print(error.code, error.to_dict())
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter declares `example-csv-parser`, `CSV Parser Module`, version
  `2.0.0`, type `module`, MIT license, Python `>=3.12`, no dependencies, the
  four capabilities `parse_csv`, `detect_dialect`, `render_csv`, and
  `validate_table`, and filesystem read permission.
- Python 3.12 standard library only (`csv`, `io`, `collections`, `dataclasses`,
  `typing`), offline, deterministic, and free of filesystem or network I/O.
- All tables are immutable frozen dataclasses; parsed headers and rows are
  tuples so caller code cannot accidentally mutate shared state.
- `detect_dialect` returns a deterministic dialect for every non-empty sample,
  preferring candidate order on ties and handling quoted delimiters.
- `parse_csv` rejects malformed quoting with `MALFORMED_CSV` and enforces text,
  row, and cell limits before unbounded allocation.
- `validate_table` reports content issues as a deterministic `ValidationReport`
  and raises only for structurally unusable table arguments.
- `render_csv` output round-trips through `parse_csv` for headers and rows
  when the same dialect options are used.
- Every error path uses `CsvValidationError` with `code`, `field`, `message`,
  and `to_dict()`; every capability is covered by runnable assertions.

## Failure Modes

| Condition | Code | Behavior |
|-----------|------|----------|
| Non-string CSV text or sample | `INVALID_TEXT`, `INVALID_SAMPLE` | Raise before parsing |
| Text or sample exceeds 1,000,000 characters | `TEXT_TOO_LONG`, `SAMPLE_TOO_LONG` | Reject before reading |
| Empty or whitespace-only dialect sample | `EMPTY_SAMPLE` | Raise in `detect_dialect` |
| Invalid candidate lists | `INVALID_CANDIDATES`, `INVALID_QUOTECHARS` | Reject non-list, empty, or invalid characters |
| Delimiter or quotechar not a single valid character | `INVALID_DELIMITER`, `INVALID_QUOTECHAR` | Raise before configuring reader |
| Delimiter equals quotechar | `INVALID_DIALECT` | Reject ambiguous dialect |
| Unterminated or malformed quoting | `MALFORMED_CSV` | Raise strict `csv` error as structured failure |
| Row count exceeds `max_rows` | `ROW_LIMIT_EXCEEDED` | Stop parsing before appending row |
| Cell count exceeds `max_cells` | `TABLE_TOO_LARGE` | Stop parsing before appending row |
| Non-boolean flag or invalid limit | `INVALID_BOOLEAN`, `INVALID_MAX_ROWS`, `INVALID_MAX_CELLS` | Raise with field name |
| Duplicate, empty, newline, or non-string header | `DUPLICATE_HEADER`, `EMPTY_HEADER`, `HEADER_NEWLINE`, `INVALID_HEADER` | Report issue or raise in render |
| Ragged row or non-sequence row | `RAGGED_ROW`, `INVALID_ROW` | Report issue; raise from `to_records` or render |
| Non-string or NUL-containing cell | `INVALID_CELL`, `NUL_BYTE` | Report issue or raise before rendering |
| Empty table in validation | `EMPTY_TABLE` | Report invalid with zero counts |
| Headerless table rendered to records | `NO_HEADERS` | Raise because no mapping keys exist |
| Non-table value or missing mapping keys | `INVALID_TABLE` | Raise structural error |
| Invalid render line terminator | `INVALID_LINETERMINATOR` | Accept only `\n`, `\r\n`, or `\r` |

## Quick Reference

```text
detect_dialect(sample, candidates=(",", ";", "\t", "|"),
               quotechars=('"', "'")) -> CsvDialect

parse_csv(text, delimiter=None, quotechar=None, has_header=True,
          trim_whitespace=False, skip_empty_rows=False,
          max_rows=100_000, max_cells=1_000_000) -> CsvTable

validate_table(table) -> ValidationReport(valid, issues, row_count, column_count)

render_csv(table, delimiter=None, quotechar=None, lineterminator=None,
           include_headers=True, quote_all=False) -> str

CsvTable(headers, rows, dialect).to_records() -> list[dict[str, str]]
CsvTable(headers, rows, dialect).to_dict() -> dict
CsvValidationError(code, field, message).to_dict() -> dict
```

- Validation issue codes: `EMPTY_TABLE`, `INVALID_HEADER`, `EMPTY_HEADER`,
  `DUPLICATE_HEADER`, `HEADER_NEWLINE`, `INVALID_ROW`, `RAGGED_ROW`,
  `INVALID_CELL`, `NUL_BYTE`.
- Limits: `MAX_TEXT_LENGTH = 1_000_000`, `MAX_ROWS_LIMIT = 1_000_000`,
  `MAX_CELLS_LIMIT = 10_000_000`.
- Row and column positions in issues are 1-based; absent positions are `None`.

## Related Modules

- [Text Statistics](./module.mam) — pure text metrics over strings and
  documents.
- [JSON Transform Module](./json-transform.mam) — validates, flattens,
  unflattens, and diffs JSON values.
- [Date and Duration Module](./date-utils.mam) — ISO date parsing, duration
  arithmetic, formatting, and business-day counting.
- [Numeric Statistics Module](./stats-utils.mam) — descriptive statistics over
  numeric samples.
- [Module Template](../../../templates/module/) — starter template for the
  `module` type.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Module Example README](../README.md)
- Python standard library documentation for `csv`, `io`, and `collections`
- RFC 4180 common format and MIME type for CSV files
