---
# MAM Metadata
id: data-pipeline
name: Data Pipeline Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic in-memory ETL pipeline with extractors for list, JSON, CSV,
  and text sources, ordered transforms with dead-letter routing, schema
  validation, custom transforms, and structured run summaries.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - data
  - pipeline
  - etl
  - transformation

dependencies: []

capabilities:
  - extract
  - apply_transforms
  - validate_schema
  - run
  - register_transform

permissions:
  filesystem:
    - read
  memory:
    - local
---

# Data Pipeline Module

## Purpose

Provide a reusable extract-transform-validate-load pipeline that runs fully in
memory using only the standard library. Extracted records are normalized into
mappings, ordered transforms process records one at a time, failures are routed
to a structured dead-letter list without stopping the batch, and optional schema
validation filters invalid records with field-level diagnostics.

Timing is sourced from an injectable clock so summaries are reproducible in
tests. The module performs no network or filesystem I/O: source data and target
labels are supplied by the caller, making the same code safe for offline demos,
unit tests, and embedded workflow steps.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| source_type | string | Yes | One of `list`, `json`, `csv`, or `text` |
| source_data | any | Yes | In-memory data matching the selected source type |
| transforms | list | No | Ordered transform names applied to every record |
| schema | dict | No | Validation schema with required, types, patterns, lengths, enums |
| target | string | No | Logical target label recorded in the run result |
| records | list | Yes | Record mappings passed directly to validation or transforms |
| transform_name | string | Yes | Identifier for `register_transform`, lowercase snake case |
| transform_fn | callable | Yes | Single-argument function receiving one record |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| records | list | Records extracted or surviving validation |
| transformed | list | Records that completed every requested transform |
| dead_letter | list | Structured failure entries with record, stage, code, and message |
| valid | boolean | `true` when extraction, transforms, and validation all succeeded |
| errors | list | Extraction or schema validation error objects |
| summary | dict | Counts for total, valid, errors, dead_letter, loaded, duration_ms |
| valid_records | list | Records accepted by `validate_schema` |

## Capabilities

### extract

Extract record mappings from list, JSON text or structure, CSV text with
headers, or newline-delimited text. Unsupported source types and malformed
payloads raise `ValueError` with a stable message.

### apply_transforms

Apply named transforms in order to each record. Unknown transforms and
exceptions raised by transforms route the original record to the dead-letter
list with a code and failing transform name; remaining records continue.

### validate_schema

Validate records against required fields, type declarations, regex patterns,
minimum and maximum lengths, and allowed enum values. Returns valid records and
structured error entries without raising for record-level violations.

### run

Execute extract, transform, optional schema validation, and in-memory load in
one call. Extraction failures, invalid schemas, and record limits are returned
as structured results with `valid: false`.

### register_transform

Register a custom single-argument transform under a validated name. Built-in
transform names are reserved and cannot be replaced.

## Rules

- Transforms MUST run in the exact order supplied by the caller.
- A failing transform MUST stop only that record and MUST place it in dead-letter output.
- Schema validation MUST run after all transforms complete.
- Built-in transforms are `lower`, `upper`, `strip`, `to_int`, `to_float`, `to_bool`, and `deduplicate`.
- `deduplicate` removes records whose canonical JSON representation was already seen.
- Default maximum records per run is 100,000 and may be lowered per pipeline instance.
- Booleans MUST NOT be accepted as integers during type validation.
- Unknown schema keys and invalid schema definitions MUST raise `ValueError`.
- Source data MUST NOT be `None`; malformed JSON or CSV MUST raise `ValueError` from `extract`.
- Pipeline execution MUST NOT mutate caller input records or touch external systems.
- `duration_ms` MUST use the injected clock; default execution uses `time.perf_counter`.

## Workflow

```mermaid
flowchart TD
    A[run called] --> B{Source data valid}
    B -->|no| C[Return valid false with extraction error]
    B -->|yes| D[extract records]
    D --> E{Count within limit}
    E -->|no| C
    E -->|yes| F[apply_transforms in order]
    F --> G{Transform raised or unknown}
    G -->|yes| H[Append structured dead-letter entry]
    G -->|no| I[Transform record]
    H --> J[Continue next record]
    I --> J
    J --> K{Schema supplied}
    K -->|yes| L[validate_schema]
    K -->|no| M[Accept transformed records]
    L --> N[Split valid and error records]
    M --> O[Build summary with injected clock]
    N --> O
    O --> P[Return records, errors, dead_letter, valid, summary]
```

## Python

### Built-in Transforms and Pipeline Construction

```python
"""Deterministic in-memory ETL pipeline (standard library only)."""
from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
import copy
import csv
from dataclasses import dataclass, field
from datetime import datetime
import io
import json
import re
import time
from typing import Any

BUILTIN_TRANSFORMS = (
    "lower",
    "upper",
    "strip",
    "to_int",
    "to_float",
    "to_bool",
    "deduplicate",
)
VALID_SOURCE_TYPES = frozenset({"list", "json", "csv", "text"})
VALID_SCHEMA_TYPES = frozenset({"str", "int", "float", "number", "bool", "list", "dict", "any"})
SCHEMA_KEYS = frozenset({"required", "types", "patterns", "min_length", "max_length", "enums"})
TRANSFORM_NAME_PATTERN = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
INT_TEXT_PATTERN = re.compile(r"^[+-]?\d+$")
FLOAT_TEXT_PATTERN = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$")
TRUE_TEXTS = frozenset({"true", "yes", "1"})
FALSE_TEXTS = frozenset({"false", "no", "0"})


@dataclass(frozen=True)
class TransformOutcome:
    """Internal result for applying transforms to one record."""

    record: Any = None
    dead_letter: dict[str, Any] | None = None


def _map_strings(record: Any, fn: Callable[[str], str]) -> Any:
    """Apply a string function to top-level mapping values or a scalar string."""
    if isinstance(record, Mapping):
        return {key: fn(value) if isinstance(value, str) else copy.deepcopy(value) for key, value in record.items()}
    if isinstance(record, str):
        return fn(record)
    return copy.deepcopy(record)


def _convert_values(record: Any, converter: Callable[[str], Any]) -> Any:
    """Convert matching top-level string values, leaving others unchanged."""
    if isinstance(record, Mapping):
        result: dict[Any, Any] = {}
        for key, value in record.items():
            if isinstance(value, str):
                converted = converter(value)
                result[key] = converted
            else:
                result[key] = copy.deepcopy(value)
        return result
    if isinstance(record, str):
        return converter(record)
    return copy.deepcopy(record)


def _to_int_value(value: str) -> Any:
    """Convert integer-looking text to int, otherwise return original text."""
    text = value.strip()
    return int(text) if INT_TEXT_PATTERN.fullmatch(text) else value


def _to_float_value(value: str) -> Any:
    """Convert numeric text to float, otherwise return original text."""
    text = value.strip()
    return float(text) if FLOAT_TEXT_PATTERN.fullmatch(text) else value


def _to_bool_value(value: str) -> Any:
    """Convert common boolean literals, otherwise return original text."""
    text = value.strip().lower()
    if text in TRUE_TEXTS:
        return True
    if text in FALSE_TEXTS:
        return False
    return value


def _canonical(record: Any) -> str:
    """Serialize a record into a deterministic deduplication key."""
    try:
        return json.dumps(record, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    except (TypeError, ValueError):
        return repr(record)


class DataPipeline:
    """In-memory ETL pipeline with ordered transforms and schema validation."""

    DEFAULT_MAX_RECORDS = 100_000

    def __init__(
        self,
        max_records: int = DEFAULT_MAX_RECORDS,
        *,
        clock: Callable[[], float] | None = None,
    ) -> None:
        if not isinstance(max_records, int) or isinstance(max_records, bool) or max_records <= 0:
            raise ValueError("max_records must be a positive integer")
        self.max_records = max_records
        self._clock = clock or time.perf_counter
        self._transforms: dict[str, Callable[[Any], Any]] = {}
        self._register_builtins()

    def _register_builtins(self) -> None:
        """Populate the reserved built-in transform table."""
        self._transforms["lower"] = lambda record: _map_strings(record, str.lower)
        self._transforms["upper"] = lambda record: _map_strings(record, str.upper)
        self._transforms["strip"] = lambda record: _map_strings(record, str.strip)
        self._transforms["to_int"] = lambda record: _convert_values(record, _to_int_value)
        self._transforms["to_float"] = lambda record: _convert_values(record, _to_float_value)
        self._transforms["to_bool"] = lambda record: _convert_values(record, _to_bool_value)
        self._transforms["deduplicate"] = lambda record: record

    def register_transform(self, name: str, fn: Callable[[Any], Any]) -> None:
        """Register a custom transform function under a new validated name."""
        if not isinstance(name, str) or not TRANSFORM_NAME_PATTERN.fullmatch(name):
            raise ValueError("transform name must match ^[a-z][a-z0-9_]{0,63}$")
        if name in BUILTIN_TRANSFORMS:
            raise ValueError(f"built-in transform cannot be replaced: {name}")
        if not callable(fn):
            raise ValueError("transform must be callable")
        self._transforms[name] = fn

    def extract(self, source_type: str, source_data: Any) -> list[Any]:
        """Extract normalized records from an in-memory source."""
        if source_type not in VALID_SOURCE_TYPES:
            raise ValueError(
                f"unsupported source_type: {source_type!r}; expected one of {sorted(VALID_SOURCE_TYPES)}"
            )
        if source_data is None:
            raise ValueError("source_data must not be None")
        if source_type == "list":
            if isinstance(source_data, (str, bytes)) or not isinstance(source_data, Sequence):
                raise ValueError("list source requires a list or tuple")
            return [
                copy.deepcopy(dict(item)) if isinstance(item, Mapping) else {"value": copy.deepcopy(item)}
                for item in source_data
            ]
        if source_type == "json":
            if isinstance(source_data, str):
                try:
                    parsed = json.loads(source_data)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"malformed JSON source: {exc.msg}") from exc
            elif isinstance(source_data, (Mapping, list, tuple, int, float, bool)):
                parsed = source_data
            else:
                raise ValueError("json source requires text or JSON-compatible data")
            if isinstance(parsed, Mapping):
                return [copy.deepcopy(dict(parsed))]
            if isinstance(parsed, list):
                return [
                    copy.deepcopy(dict(item)) if isinstance(item, Mapping) else {"value": copy.deepcopy(item)}
                    for item in parsed
                ]
            return [{"value": copy.deepcopy(parsed)}]
        if source_type == "csv":
            if not isinstance(source_data, str):
                raise ValueError("csv source requires a string")
            if not source_data.strip():
                return []
            reader = csv.DictReader(io.StringIO(source_data))
            if not reader.fieldnames:
                return []
            headers = [name.strip() if isinstance(name, str) else "" for name in reader.fieldnames]
            if any(not header for header in headers):
                raise ValueError("csv header names must be non-empty")
            if len(set(headers)) != len(headers):
                raise ValueError("csv header names must be unique")
            records: list[dict[str, str]] = []
            try:
                for row in reader:
                    record: dict[str, str] = {}
                    for original, normalized in zip(reader.fieldnames, headers):
                        value = row.get(original)
                        record[normalized] = value.strip() if isinstance(value, str) else ""
                    records.append(record)
            except csv.Error as exc:
                raise ValueError(f"malformed CSV source: {exc}") from exc
            return records
        if not isinstance(source_data, str):
            raise ValueError("text source requires a string")
        return [
            {"line": index, "text": line}
            for index, line in enumerate(source_data.splitlines())
        ]

    def _apply_one(
        self,
        index: int,
        record: Any,
        transform_names: Sequence[str],
        seen: set[str],
    ) -> TransformOutcome:
        """Apply ordered transforms to a single record."""
        original = copy.deepcopy(record)
        current = copy.deepcopy(record)
        for transform_name in transform_names:
            if transform_name == "deduplicate":
                key = _canonical(current)
                if key in seen:
                    return TransformOutcome(record=None, dead_letter=None)
                seen.add(key)
                continue
            fn = self._transforms.get(transform_name)
            if fn is None:
                return TransformOutcome(
                    dead_letter={
                        "index": index,
                        "record": original,
                        "stage": "transform",
                        "transform": transform_name,
                        "code": "UNKNOWN_TRANSFORM",
                        "error": f"unknown transform: {transform_name}",
                    }
                )
            try:
                current = fn(copy.deepcopy(current))
            except Exception as exc:
                return TransformOutcome(
                    dead_letter={
                        "index": index,
                        "record": original,
                        "stage": "transform",
                        "transform": transform_name,
                        "code": "TRANSFORM_ERROR",
                        "error": f"{type(exc).__name__}: {exc}",
                    }
                )
        return TransformOutcome(record=current)

    def apply_transforms(
        self,
        records: Sequence[Any],
        transform_names: Sequence[str] | None = None,
    ) -> tuple[list[Any], list[dict[str, Any]]]:
        """Apply ordered transforms and return transformed records plus dead letters."""
        if isinstance(records, (str, bytes)) or not isinstance(records, Sequence):
            raise ValueError("records must be a list or tuple")
        names = list(transform_names or [])
        if any(not isinstance(name, str) or not name for name in names):
            raise ValueError("transform_names must contain non-empty strings")
        transformed: list[Any] = []
        dead_letter: list[dict[str, Any]] = []
        seen: set[str] = set()
        for index, record in enumerate(records):
            outcome = self._apply_one(index, record, names, seen)
            if outcome.dead_letter is not None:
                dead_letter.append(outcome.dead_letter)
            elif outcome.record is not None:
                transformed.append(outcome.record)
        return transformed, dead_letter

    def _validate_schema_definition(self, schema: Any) -> dict[str, Any]:
        """Validate schema structure before checking records."""
        if not isinstance(schema, Mapping):
            raise ValueError("schema must be a mapping")
        unknown = sorted(set(schema) - SCHEMA_KEYS)
        if unknown:
            raise ValueError(f"unknown schema keys: {unknown}")
        checked: dict[str, Any] = {
            "required": [],
            "types": {},
            "patterns": {},
            "min_length": {},
            "max_length": {},
            "enums": {},
        }
        required = schema.get("required", [])
        if isinstance(required, (str, bytes)) or not isinstance(required, Sequence):
            raise ValueError("schema required must be a list of field names")
        if any(not isinstance(field, str) or not field for field in required):
            raise ValueError("required field names must be non-empty strings")
        checked["required"] = list(dict.fromkeys(required))
        types = schema.get("types", {})
        if not isinstance(types, Mapping):
            raise ValueError("schema types must be a mapping")
        for field, type_name in types.items():
            if type_name not in VALID_SCHEMA_TYPES:
                raise ValueError(f"unsupported schema type for {field!r}: {type_name!r}")
        checked["types"] = dict(types)
        patterns = schema.get("patterns", {})
        if not isinstance(patterns, Mapping):
            raise ValueError("schema patterns must be a mapping")
        for field, pattern in patterns.items():
            if not isinstance(pattern, str):
                raise ValueError(f"pattern for {field!r} must be a string")
            try:
                re.compile(pattern)
            except re.error as exc:
                raise ValueError(f"invalid regex for {field!r}: {exc}") from exc
        checked["patterns"] = dict(patterns)
        for label in ("min_length", "max_length"):
            limits = schema.get(label, {})
            if not isinstance(limits, Mapping):
                raise ValueError(f"schema {label} must be a mapping")
            for field, limit in limits.items():
                if not isinstance(limit, int) or isinstance(limit, bool) or limit < 0:
                    raise ValueError(f"{label} for {field!r} must be a non-negative integer")
            checked[label] = dict(limits)
        enums = schema.get("enums", {})
        if not isinstance(enums, Mapping):
            raise ValueError("schema enums must be a mapping")
        for field, allowed in enums.items():
            if isinstance(allowed, (str, bytes)) or not isinstance(allowed, Sequence):
                raise ValueError(f"enum values for {field!r} must be a list")
        checked["enums"] = dict(enums)
        return checked

    def _type_matches(self, value: Any, type_name: str) -> bool:
        """Check a value against a schema type declaration."""
        if type_name == "any":
            return True
        if type_name == "bool":
            return isinstance(value, bool)
        if type_name == "int":
            return isinstance(value, int) and not isinstance(value, bool)
        if type_name == "float":
            return isinstance(value, (int, float)) and not isinstance(value, bool)
        if type_name == "number":
            return isinstance(value, (int, float)) and not isinstance(value, bool)
        if type_name == "str":
            return isinstance(value, str)
        if type_name == "list":
            return isinstance(value, list)
        if type_name == "dict":
            return isinstance(value, Mapping)
        return False

    def validate_schema(
        self,
        records: Sequence[Any],
        schema: Mapping[str, Any],
    ) -> tuple[list[Any], list[dict[str, Any]]]:
        """Return valid records and field-level validation errors."""
        if isinstance(records, (str, bytes)) or not isinstance(records, Sequence):
            raise ValueError("records must be a list or tuple")
        checked = self._validate_schema_definition(schema)
        valid: list[Any] = []
        errors: list[dict[str, Any]] = []
        for index, record in enumerate(records):
            record_errors: list[dict[str, Any]] = []
            if not isinstance(record, Mapping):
                record_errors.append(
                    {"field": None, "code": "NOT_A_RECORD", "message": "record must be a mapping"}
                )
            else:
                for field_name in checked["required"]:
                    if field_name not in record:
                        record_errors.append(
                            {
                                "field": field_name,
                                "code": "REQUIRED",
                                "message": f"missing required field: {field_name}",
                            }
                        )
                for field_name, type_name in checked["types"].items():
                    if field_name in record and not self._type_matches(record[field_name], type_name):
                        record_errors.append(
                            {
                                "field": field_name,
                                "code": "TYPE_MISMATCH",
                                "message": f"field {field_name!r} must be {type_name}",
                            }
                        )
                for field_name, pattern in checked["patterns"].items():
                    if field_name not in record:
                        continue
                    value = record[field_name]
                    if not isinstance(value, str):
                        record_errors.append(
                            {
                                "field": field_name,
                                "code": "TYPE_MISMATCH",
                                "message": f"field {field_name!r} must be a string for pattern check",
                            }
                        )
                    elif re.fullmatch(pattern, value) is None:
                        record_errors.append(
                            {
                                "field": field_name,
                                "code": "PATTERN_MISMATCH",
                                "message": f"field {field_name!r} does not match pattern",
                            }
                        )
                for field_name, limit in checked["min_length"].items():
                    if field_name in record and hasattr(record[field_name], "__len__"):
                        if len(record[field_name]) < limit:
                            record_errors.append(
                                {
                                    "field": field_name,
                                    "code": "MIN_LENGTH",
                                    "message": f"field {field_name!r} must have length >= {limit}",
                                }
                            )
                for field_name, limit in checked["max_length"].items():
                    if field_name in record and hasattr(record[field_name], "__len__"):
                        if len(record[field_name]) > limit:
                            record_errors.append(
                                {
                                    "field": field_name,
                                    "code": "MAX_LENGTH",
                                    "message": f"field {field_name!r} must have length <= {limit}",
                                }
                            )
                for field_name, allowed in checked["enums"].items():
                    if field_name in record and record[field_name] not in allowed:
                        record_errors.append(
                            {
                                "field": field_name,
                                "code": "ENUM_MISMATCH",
                                "message": f"field {field_name!r} must be one of {list(allowed)}",
                            }
                        )
            if record_errors:
                errors.append({"index": index, "record": copy.deepcopy(record), "errors": record_errors})
            else:
                valid.append(record)
        return valid, errors

    def run(
        self,
        source_type: str,
        source_data: Any,
        transforms: Sequence[str] | None = None,
        schema: Mapping[str, Any] | None = None,
        target: str | None = None,
        *,
        max_records: int | None = None,
    ) -> dict[str, Any]:
        """Run extract, transform, validate, and in-memory load stages."""
        started = self._clock()
        limit = self.max_records if max_records is None else max_records
        if not isinstance(limit, int) or isinstance(limit, bool) or limit <= 0:
            raise ValueError("max_records must be a positive integer")
        if target is not None and (not isinstance(target, str) or not target.strip()):
            raise ValueError("target must be a non-empty string or None")

        def failure(stage: str, code: str, message: str, total: int = 0) -> dict[str, Any]:
            elapsed = (self._clock() - started) * 1000
            return {
                "ok": False,
                "records": [],
                "valid": False,
                "errors": [{"stage": stage, "code": code, "message": message}],
                "dead_letter": [],
                "summary": {
                    "total": total,
                    "valid": 0,
                    "errors": 1,
                    "dead_letter": 0,
                    "loaded": 0,
                    "duration_ms": round(max(elapsed, 0.0), 3),
                },
            }

        try:
            records = self.extract(source_type, source_data)
        except ValueError as exc:
            return failure("extract", "EXTRACTION_ERROR", str(exc))
        if len(records) > limit:
            return failure(
                "extract",
                "RECORD_LIMIT_EXCEEDED",
                f"record count {len(records)} exceeds limit {limit}",
                total=len(records),
            )
        try:
            transformed, dead_letter = self.apply_transforms(records, transforms or [])
        except ValueError as exc:
            return failure("transform", "INVALID_TRANSFORMS", str(exc), total=len(records))
        validation_errors: list[dict[str, Any]] = []
        if schema is not None:
            try:
                valid_records, validation_errors = self.validate_schema(transformed, schema)
            except ValueError as exc:
                return failure("validate", "INVALID_SCHEMA", str(exc), total=len(records))
        else:
            valid_records = transformed
        elapsed = (self._clock() - started) * 1000
        valid_flag = not validation_errors and not dead_letter
        return {
            "ok": valid_flag,
            "records": valid_records,
            "valid": valid_flag,
            "errors": validation_errors,
            "dead_letter": dead_letter,
            "target": target,
            "summary": {
                "total": len(records),
                "valid": len(valid_records),
                "errors": len(validation_errors),
                "dead_letter": len(dead_letter),
                "loaded": len(valid_records),
                "duration_ms": round(max(elapsed, 0.0), 3),
            },
        }
```

## Tests

### Input

```yaml
action: run
source_type: csv
transforms: [strip]
```

### Expected

```yaml
valid: true
records: 2
```

```python
class FakeClock:
    def __init__(self) -> None:
        self.values = iter([10.0, 10.25])

    def __call__(self) -> float:
        return next(self.values)


def test_extract_list_json_and_text() -> None:
    pipeline = DataPipeline()
    assert pipeline.extract("list", ["a", {"x": 1}]) == [{"value": "a"}, {"x": 1}]
    assert pipeline.extract("json", '{"a": 1}') == [{"a": 1}]
    assert pipeline.extract("json", "[1, 2]") == [{"value": 1}, {"value": 2}]
    assert pipeline.extract("text", "first\n\nthird") == [
        {"line": 0, "text": "first"},
        {"line": 1, "text": ""},
        {"line": 2, "text": "third"},
    ]
    assert pipeline.extract("csv", "") == []


def test_extract_csv_quotes_and_headers() -> None:
    pipeline = DataPipeline()
    data = 'name,note\nAlice,"hello, world"\nBob,fine\n'
    records = pipeline.extract("csv", data)
    assert records == [
        {"name": "Alice", "note": "hello, world"},
        {"name": "Bob", "note": "fine"},
    ]
    for bad in ("a,a\n1,2", ",b\n1,2"):
        try:
            pipeline.extract("csv", bad)
        except ValueError:
            pass
        else:
            raise AssertionError("bad csv headers must be rejected")


def test_extract_rejects_bad_sources() -> None:
    pipeline = DataPipeline()
    bad_cases = (
        ("xml", "x"),
        ("list", "not-a-list"),
        ("json", "{bad"),
        ("csv", 123),
        ("text", None),
    )
    for source_type, data in bad_cases:
        try:
            pipeline.extract(source_type, data)
        except ValueError:
            pass
        else:
            raise AssertionError(f"source {source_type!r} must be rejected")


def test_apply_transforms_chain_and_dead_letter() -> None:
    pipeline = DataPipeline()
    records = [{"name": " ALICE ", "age": "30"}, {"name": "Bob", "age": "x"}]
    transformed, dead = pipeline.apply_transforms(records, ["strip", "lower", "to_int"])
    assert transformed == [{"name": "alice", "age": 30}, {"name": "bob", "age": "x"}]
    assert dead == []
    _, unknown = pipeline.apply_transforms([{"a": 1}], ["strip", "missing"])
    assert len(unknown) == 1
    assert unknown[0]["code"] == "UNKNOWN_TRANSFORM"
    assert unknown[0]["transform"] == "missing"


def test_apply_transforms_handles_custom_failure_and_dedupe() -> None:
    pipeline = DataPipeline()

    def explode(record: Any) -> Any:
        if record.get("bad"):
            raise RuntimeError("boom")
        return record

    pipeline.register_transform("explode_check", explode)
    records = [{"a": 1}, {"a": 1}, {"bad": True}]
    transformed, dead = pipeline.apply_transforms(records, ["deduplicate", "explode_check"])
    assert transformed == [{"a": 1}]
    assert dead[0]["code"] == "TRANSFORM_ERROR"
    assert "boom" in dead[0]["error"]
    assert records[0] == {"a": 1}


def test_register_transform_validation() -> None:
    pipeline = DataPipeline()
    pipeline.register_transform("add_flag", lambda record: {**record, "seen": True})
    transformed, _ = pipeline.apply_transforms([{"a": 1}], ["add_flag"])
    assert transformed == [{"a": 1, "seen": True}]
    for name, fn in (("Upper", str), ("", str), ("upper", str), ("ok", "not-callable")):
        try:
            pipeline.register_transform(name, fn)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"registration must reject {name!r}")


def test_validate_schema_rules_and_types() -> None:
    pipeline = DataPipeline()
    schema = {
        "required": ["name", "age"],
        "types": {"name": "str", "age": "int", "active": "bool"},
        "patterns": {"name": r"[A-Z][a-z]+"},
        "min_length": {"name": 2},
        "max_length": {"name": 10},
        "enums": {"role": ["admin", "user"]},
    }
    records = [
        {"name": "Alice", "age": 30, "active": True, "role": "admin"},
        {"name": "a", "age": True, "role": "guest"},
        {"age": 20},
    ]
    valid, errors = pipeline.validate_schema(records, schema)
    assert valid == [records[0]]
    assert len(errors) == 2
    codes = {item["code"] for item in errors[0]["errors"]}
    assert {"PATTERN_MISMATCH", "MIN_LENGTH", "TYPE_MISMATCH", "ENUM_MISMATCH"} <= codes
    second_codes = {item["code"] for item in errors[1]["errors"]}
    assert "REQUIRED" in second_codes


def test_validate_schema_rejects_malformed_schema() -> None:
    pipeline = DataPipeline()
    bad_schemas = (
        [],
        {"unknown": []},
        {"required": "name"},
        {"types": {"age": "decimal"}},
        {"patterns": {"name": "["}},
        {"min_length": {"name": -1}},
        {"enums": {"role": "admin"}},
    )
    for schema in bad_schemas:
        try:
            pipeline.validate_schema([], schema)
        except ValueError:
            pass
        else:
            raise AssertionError(f"schema must be rejected: {schema}")


def test_run_csv_pipeline_end_to_end() -> None:
    pipeline = DataPipeline(clock=FakeClock())
    data = "name,age\n Alice ,30\n Bob ,twenty\n Charlie ,25"
    result = pipeline.run(
        "csv",
        data,
        transforms=["strip", "to_int"],
        schema={"required": ["name", "age"], "types": {"age": "int"}},
        target="users",
    )
    assert result["ok"] is False
    assert result["valid"] is False
    assert result["records"] == [{"name": "Alice", "age": 30}, {"name": "Charlie", "age": 25}]
    assert result["summary"] == {
        "total": 3,
        "valid": 2,
        "errors": 1,
        "dead_letter": 0,
        "loaded": 2,
        "duration_ms": 250.0,
    }
    assert result["target"] == "users"
    assert result["errors"][0]["errors"][0]["code"] == "TYPE_MISMATCH"


def test_run_handles_errors_and_limits() -> None:
    pipeline = DataPipeline(max_records=2)
    too_many = pipeline.run("list", [1, 2, 3])
    assert too_many["valid"] is False
    assert too_many["errors"][0]["code"] == "RECORD_LIMIT_EXCEEDED"
    malformed = pipeline.run("json", "{bad")
    assert malformed["errors"][0]["code"] == "EXTRACTION_ERROR"
    bad_schema = pipeline.run("list", [{"a": 1}], schema={"types": {"a": "decimal"}})
    assert bad_schema["errors"][0]["code"] == "INVALID_SCHEMA"
    pipeline.register_transform("boom", lambda record: 1 / 0)
    failed = pipeline.run("list", [{"a": 1}], transforms=["boom"])
    assert failed["valid"] is False
    assert len(failed["dead_letter"]) == 1
    assert failed["summary"]["dead_letter"] == 1
```

## Examples

### Run a CSV Pipeline with Coercion and Schema Validation

```python
pipeline = DataPipeline(clock=iter([1.0, 1.125]).__next__)
result = pipeline.run(
    "csv",
    "name,age\nAlice,30\nBob,twenty\nCharlie,25",
    transforms=["strip", "to_int"],
    schema={"required": ["name", "age"], "types": {"age": "int"}},
    target="users",
)
print(result["summary"])
print(result["records"])
print(result["errors"][0]["errors"])
```

### Register and Compose a Custom Transform

```python
pipeline = DataPipeline()
pipeline.register_transform(
    "add_label",
    lambda record: {**record, "label": record.get("name", "").upper()},
)
records, dead = pipeline.apply_transforms([{"name": "Ada"}, {"name": "Grace"}], ["add_label"])
print(records)
print(dead)
```

### Structured Dead-Letter Handling

```python
pipeline = DataPipeline()
records, dead = pipeline.apply_transforms([{"a": 1}, {"a": 2}], ["no_such_transform"])
print(len(records), len(dead))
print(dead[0]["code"], dead[0]["transform"])
```

## Conformance

- [ ] Frontmatter preserves id `data-pipeline`, name `Data Pipeline Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and all processing uses only the Python standard library.
- [ ] Extractors support list, JSON, CSV, and text inputs and reject malformed input with `ValueError`.
- [ ] Built-in transforms cover case, whitespace, numeric conversion, boolean conversion, and deduplication.
- [ ] Transform failures and unknown names route records to structured dead-letter entries.
- [ ] Schema validation reports required, type, pattern, length, and enum violations.
- [ ] `run` returns records, valid flag, errors, dead-letter entries, and summary with deterministic injected timing.
- [ ] Caller records are never mutated by pipeline stages.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Code or Result | Remedy |
|---------|-------|----------------|--------|
| Unsupported source | `source_type` not in the four supported values | `EXTRACTION_ERROR` | Use list, json, csv, or text |
| Malformed JSON | JSON source text cannot be parsed | `EXTRACTION_ERROR` | Validate JSON before submission |
| Duplicate CSV headers | Two header cells share a name | `EXTRACTION_ERROR` | Rename header columns |
| Null source | `source_data` is None | `EXTRACTION_ERROR` | Provide source data |
| Record limit exceeded | Extracted count exceeds configured limit | `RECORD_LIMIT_EXCEEDED` | Batch input or raise limit intentionally |
| Unknown transform | Name not registered | `UNKNOWN_TRANSFORM` dead letter | Register the transform first |
| Transform exception | Custom callable raises | `TRANSFORM_ERROR` dead letter | Fix transform or inspect dead-letter record |
| Invalid schema | Unknown key, bad type, or invalid regex | `INVALID_SCHEMA` | Correct schema definition |
| Record schema violation | Missing, mistyped, or patterned field | Validation error entry | Fix source record or adjust schema |
| Built-in overridden | Register token matches built-in name | `ValueError` | Choose a new transform name |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create pipeline | `DataPipeline(max_records=100000, clock=None)` |
| Extract records | `pipeline.extract(source_type, source_data)` |
| Register transform | `pipeline.register_transform(name, fn)` |
| Apply transforms | `pipeline.apply_transforms(records, transform_names=None)` |
| Validate schema | `pipeline.validate_schema(records, schema)` |
| Run full pipeline | `pipeline.run(source_type, source_data, transforms=None, schema=None, target=None)` |
| Built-in names | `BUILTIN_TRANSFORMS` |
| Supported schema keys | `SCHEMA_KEYS`, `VALID_SCHEMA_TYPES` |

## Related Modules

- [Workflow Module](workflow.mam) can orchestrate multi-step pipelines using DAG execution.
- [Scenarios System](../../system.mam) composes this module into the scenario graph.
- [Memory Module](memory.mam) can hold small lookup tables used by transforms.
- [Security Module](security.mam) can scan extracted text before transformation.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- Python `csv`, `json`, and `collections.abc` standard library documentation
