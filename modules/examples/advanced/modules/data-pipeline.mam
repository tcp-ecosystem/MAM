---
# MAM Metadata
id: data-pipeline
name: ETL Data Pipeline
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic in-memory ETL workflow that extracts and normalizes source
  records, applies configurable transformation rules, validates constraints and
  uniqueness, loads into an indexed store with optional upsert, aggregates
  diagnostics, and produces a structured pipeline report.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - workflow
  - etl
  - pipeline
  - data
  - advanced

dependencies:
  - name: content-pipeline
    version: ">=1.0.0"

capabilities:
  - extract
  - transform
  - validate
  - load
  - report

permissions:
  filesystem:
    - read
    - write
---

# ETL Data Pipeline

## Purpose

A robust in-memory ETL workflow that extracts raw source records, normalizes
keys and JSON-encoded objects, applies declarative transformation rules,
validates configurable constraints and uniqueness, loads clean records into an
indexed store with optional upsert semantics, and generates a deterministic
summary report. Invalid records are rejected at the stage where they fail,
every diagnostic is aggregated with stage and record context, and stage metrics
preserve full lineage counts. No network or filesystem access is performed.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| source | list | Yes | Raw records as mappings or JSON object strings |
| transform_rules | list | No | Declarative rule mappings such as trim, cast, or rename |
| required_fields | list | No | Field names that must be present and non-empty |
| unique_fields | list | No | Field names whose values must be unique across records |
| field_types | object | No | Mapping of field name to expected logical type |
| upsert_key | string | No | Store key field enabling replace-on-key semantics |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| report | object | Pipeline summary report with counts, metrics, and errors |
| status | string | `ok`, `partial`, or `error` depending on loaded rows and diagnostics |
| errors | list | Sorted aggregated diagnostics with stage, code, and record context |
| metrics | object | Per-stage input, output, failure, and store-size counters |
| store_size | int | Number of records held by the target store after loading |

## Capabilities

### extract

Read mappings or JSON object strings, deep-copy values, strip and validate
keys, reject duplicate keys, and preserve original source record indices.

### transform

Apply ordered declarative rules including trim, case conversion, rename,
default, constant, drop, mapping, and typed cast operations to each record.

### validate

Check required fields, logical field types, finite numeric values, and
uniqueness constraints, rejecting every invalid record with clear diagnostics.

### load

Write valid records into an indexed in-memory store with deterministic order,
optional upsert on a configured key field, and written/updated counters.

### report

Summarize pipeline stage counts, rejected totals, aggregated errors, metrics,
and final status into a deterministic JSON-serializable report.

## Rules

- Preserve input order for every successfully processed record.
- Deep-copy extracted and loaded values so callers cannot observe aliasing.
- Reject malformed sources, records, keys, JSON strings, and rule definitions.
- Apply transform rules in declaration order and reject records on rule failure.
- Reject invalid records before loading; never load a record with diagnostics.
- Aggregate all errors with stage, stable code, message, and record index.
- Configurable validation supports required fields, logical types, and uniqueness.
- Upsert replaces existing records by deterministic serialized key value.
- Status is `ok` with no errors, `partial` with errors and loaded rows, else `error`.
- Produce deterministic JSON-serializable output without timestamps or randomness.
- Keep all pipeline state in memory and perform no real network or disk writes.

## Workflow Definition

module ETLPipeline

type:
    workflow

steps:
    - Extract
    - Branch:
        parallel:
            - Transform
            - Validate
    - Load
    - Report

## Step: Extract

module Extract

type:
    tool

provider:
    python

role:
    Ingestion

goal:
    Read raw source records, normalize keys and JSON strings, and reject malformed entries

capabilities:
    - read
    - parse
    - normalize

## Step: Transform

module Transform

type:
    tool

provider:
    python

role:
    Transformation

goal:
    Apply declarative normalization, mapping, casting, and cleanup rules in order

capabilities:
    - clean
    - map
    - aggregate

## Step: Validate

module Validate

type:
    tool

provider:
    python

role:
    Quality Gate

goal:
    Enforce required fields, logical types, finite values, and uniqueness constraints

capabilities:
    - check-constraints
    - verify-types
    - detect-outliers

## Step: Load

module Load

type:
    tool

provider:
    python

role:
    Loading

goal:
    Write validated records to an indexed in-memory store with optional upsert semantics

capabilities:
    - write
    - upsert
    - index

## Step: Report

module Report

type:
    tool

provider:
    python

role:
    Reporting

goal:
    Aggregate stage counts, diagnostics, metrics, and final status into a summary report

capabilities:
    - summarize
    - export

## Workflow

```mermaid
flowchart TD
    Source[Raw Source] --> Extract[Extract and normalize]
    Extract --> ExtractCheck{Extraction errors?}
    ExtractCheck -->|Record rejected| Errors[Aggregate diagnostics]
    ExtractCheck -->|Valid records| Transform[Transform rules]
    ExtractCheck -->|Valid records| Validate[Validate constraints]
    Transform --> TransformCheck{Rule failure?}
    TransformCheck -->|Record rejected| Errors
    TransformCheck -->|Transformed| Validate
    Validate --> ValidateCheck{Constraint failure?}
    ValidateCheck -->|Record rejected| Errors
    ValidateCheck -->|Valid records| Load[Load or upsert]
    Load --> Report[Build summary report]
    Errors --> Report
    Report --> Output[Summary Report]
```

## Python

```python
from __future__ import annotations

import json
import math
from copy import deepcopy
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

PIPELINE_ID, PIPELINE_VERSION = "data-pipeline", "2.0.0"
SUPPORTED_OPS = frozenset({"rename", "uppercase", "lowercase", "trim", "default", "cast", "map", "drop", "const"})
CAST_TYPES = frozenset({"int", "float", "str", "bool"})
FIELD_TYPES = frozenset({"string", "str", "int", "integer", "float", "number", "bool", "boolean", "object", "mapping", "list", "array"})


@dataclass(frozen=True, slots=True)
class Diagnostic:
    """Machine-readable pipeline error with stage and record context."""

    stage: str
    code: str
    message: str
    record_index: int | None = None
    field: str | None = None
    severity: str = "error"

    def to_dict(self) -> dict[str, Any]:
        return {"stage": self.stage, "code": self.code, "message": self.message,
                "record_index": self.record_index, "field": self.field, "severity": self.severity}


@dataclass(frozen=True, slots=True)
class Record:
    """Record carrying its original source index and normalized data."""

    index: int
    data: dict[str, Any]


@dataclass(frozen=True, slots=True)
class TransformRule:
    """Validated declarative transformation rule."""

    op: str
    field: str
    to: str | None = None
    value: Any = None
    mapping: Mapping[str, Any] | None = None
    cast_type: str | None = None


@dataclass(frozen=True, slots=True)
class ExtractResult:
    """Extraction outcome with valid records, diagnostics, and input count."""

    records: tuple[Record, ...]
    diagnostics: tuple[Diagnostic, ...]
    input_count: int

    def rejected(self) -> int:
        return self.input_count - len(self.records)

    def to_dict(self) -> dict[str, Any]:
        return {"input_count": self.input_count, "records": [dict(record.data) for record in self.records],
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


@dataclass(frozen=True, slots=True)
class TransformResult:
    """Transformation outcome with surviving records and failure count."""

    records: tuple[Record, ...]
    diagnostics: tuple[Diagnostic, ...]
    failed: int

    def to_dict(self) -> dict[str, Any]:
        return {"transformed": len(self.records), "failed": self.failed,
                "records": [dict(record.data) for record in self.records],
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


@dataclass(frozen=True, slots=True)
class ValidationResult:
    """Validation outcome with accepted records and rejected count."""

    records: tuple[Record, ...]
    diagnostics: tuple[Diagnostic, ...]
    rejected: int

    def to_dict(self) -> dict[str, Any]:
        return {"validated": len(self.records), "rejected": self.rejected,
                "records": [dict(record.data) for record in self.records],
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


@dataclass(frozen=True, slots=True)
class LoadResult:
    """Load outcome with store size and write/update counters."""

    store_size: int
    written: int
    updated: int
    loaded: int
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {"store_size": self.store_size, "written": self.written, "updated": self.updated,
                "loaded": self.loaded, "diagnostics": [item.to_dict() for item in self.diagnostics]}


def _sort_diags(diagnostics: Sequence[Diagnostic]) -> tuple[Diagnostic, ...]:
    return tuple(sorted(diagnostics, key=lambda d: (-1 if d.record_index is None else d.record_index,
                                                     d.stage, d.code, d.field or "", d.message)))


def _coerce_records(items: Any, stage: str) -> tuple[list[Record], list[Diagnostic]]:
    if isinstance(items, (str, bytes)) or not isinstance(items, Sequence):
        return [], [Diagnostic(stage, f"{stage.upper()}_INVALID_INPUT", "records must be a sequence.")]
    records: list[Record] = []
    diagnostics: list[Diagnostic] = []
    for position, item in enumerate(items):
        if isinstance(item, Record):
            records.append(item)
        elif isinstance(item, Mapping):
            records.append(Record(position, deepcopy(dict(item))))
        else:
            code = f"{stage.upper()}_INVALID_RECORD"
            diagnostics.append(Diagnostic(stage, code, f"Record at position {position} must be a mapping.", position))
    return records, diagnostics


def extract(source: Any) -> ExtractResult:
    """Read mappings or JSON object strings and normalize keys safely."""
    if isinstance(source, (str, bytes)) or not isinstance(source, Sequence):
        diagnostic = Diagnostic("extract", "EXTRACT_INVALID_SOURCE", "source must be a sequence of records.")
        return ExtractResult((), (diagnostic,), 0)
    records: list[Record] = []
    diagnostics: list[Diagnostic] = []
    for index, item in enumerate(source):
        if isinstance(item, str):
            try:
                decoded = json.loads(item)
            except (TypeError, ValueError) as error:
                diagnostics.append(Diagnostic("extract", "EXTRACT_INVALID_JSON", f"Malformed JSON object: {error}.", index))
                continue
            if not isinstance(decoded, Mapping):
                diagnostics.append(Diagnostic("extract", "EXTRACT_INVALID_JSON", "JSON record must decode to an object.", index))
                continue
            raw: Mapping[str, Any] = decoded
        elif isinstance(item, Mapping):
            raw = item
        else:
            diagnostics.append(Diagnostic("extract", "EXTRACT_INVALID_RECORD", "Record must be a mapping or JSON object string.", index))
            continue
        normalized: dict[str, Any] = {}
        valid = True
        for key, value in raw.items():
            if not isinstance(key, str) or not key.strip():
                diagnostics.append(Diagnostic("extract", "EXTRACT_INVALID_KEY", "Record keys must be non-empty strings.", index))
                valid = False
                break
            clean = key.strip()
            if clean in normalized:
                diagnostics.append(Diagnostic("extract", "EXTRACT_DUPLICATE_KEY", f"Duplicate key {clean!r} after trimming.", index, clean))
                valid = False
                break
            normalized[clean] = deepcopy(value)
        if valid:
            records.append(Record(index, normalized))
    return ExtractResult(tuple(records), _sort_diags(diagnostics), len(source))


def parse_rules(specs: Any = None) -> tuple[tuple[TransformRule, ...], list[Diagnostic]]:
    """Validate declarative rule mappings and return rules plus diagnostics."""
    if specs is None:
        return (), []
    if isinstance(specs, (str, bytes)) or not isinstance(specs, Sequence):
        return (), [Diagnostic("config", "CONFIG_INVALID_RULES", "transform_rules must be a sequence of rules.")]
    rules: list[TransformRule] = []
    diagnostics: list[Diagnostic] = []
    for position, spec in enumerate(specs):
        if isinstance(spec, TransformRule):
            rules.append(spec)
            continue
        if not isinstance(spec, Mapping):
            diagnostics.append(Diagnostic("config", "CONFIG_INVALID_RULE", f"Rule {position} must be a mapping or TransformRule.", position))
            continue
        op, field = spec.get("op"), spec.get("field")
        if op not in SUPPORTED_OPS:
            diagnostics.append(Diagnostic("config", "CONFIG_UNSUPPORTED_OP", f"Rule {position} uses unsupported op {op!r}.", position))
            continue
        if not isinstance(field, str) or not field.strip():
            diagnostics.append(Diagnostic("config", "CONFIG_MISSING_FIELD", f"Rule {position} requires a non-empty field.", position))
            continue
        field = field.strip()
        to = spec.get("to")
        cast_type = spec.get("type")
        mapping = spec.get("mapping")
        value = deepcopy(spec.get("value"))
        if op == "rename" and (not isinstance(to, str) or not to.strip()):
            diagnostics.append(Diagnostic("config", "CONFIG_INVALID_RULE", f"Rename rule {position} requires a non-empty to field.", position, field))
            continue
        if op == "cast" and cast_type not in CAST_TYPES:
            diagnostics.append(Diagnostic("config", "CONFIG_INVALID_CAST", f"Cast rule {position} requires type in {sorted(CAST_TYPES)}.", position, field))
            continue
        if op in {"default", "const"} and "value" not in spec:
            diagnostics.append(Diagnostic("config", "CONFIG_MISSING_VALUE", f"Rule {position} requires a value.", position, field))
            continue
        if op == "map" and (not isinstance(mapping, Mapping) or not mapping):
            diagnostics.append(Diagnostic("config", "CONFIG_INVALID_MAPPING", f"Map rule {position} requires a non-empty mapping.", position, field))
            continue
        rules.append(TransformRule(op, field, to.strip() if isinstance(to, str) else None, value,
                                   dict(mapping) if isinstance(mapping, Mapping) else None,
                                   cast_type if isinstance(cast_type, str) else None))
    return tuple(rules), diagnostics


def _cast_value(value: Any, target: str) -> Any:
    if value is None:
        raise ValueError("cannot cast null value")
    if target == "str":
        return str(value)
    if target == "bool":
        if isinstance(value, bool):
            return value
        if isinstance(value, (int, float)) and not isinstance(value, bool) and value in (0, 1):
            return bool(value)
        if isinstance(value, str):
            lowered = value.strip().lower()
            if lowered in {"true", "1", "yes"}:
                return True
            if lowered in {"false", "0", "no"}:
                return False
        raise ValueError("expected boolean value")
    if isinstance(value, bool):
        raise ValueError("boolean is not numeric")
    if target == "int":
        if isinstance(value, int):
            return value
        if isinstance(value, float) and math.isfinite(value) and value.is_integer():
            return int(value)
        if isinstance(value, str):
            return int(value.strip())
        raise ValueError("expected integer value")
    if isinstance(value, (int, float)):
        number = float(value)
        if math.isfinite(number):
            return number
    if isinstance(value, str):
        number = float(value.strip())
        if math.isfinite(number):
            return number
    raise ValueError("expected finite float value")


def _apply_rule(data: dict[str, Any], rule: TransformRule, index: int) -> Diagnostic | None:
    if rule.op == "const":
        data[rule.field] = deepcopy(rule.value)
        return None
    if rule.op == "default":
        if rule.field not in data or data[rule.field] is None:
            data[rule.field] = deepcopy(rule.value)
        return None
    if rule.op == "drop":
        data.pop(rule.field, None)
        return None
    if rule.field not in data:
        return None
    value = data[rule.field]
    if rule.op == "rename":
        data[rule.to or rule.field] = data.pop(rule.field)
        return None
    if rule.op in {"trim", "uppercase", "lowercase"}:
        if not isinstance(value, str):
            return Diagnostic("transform", "TRANSFORM_INVALID_TYPE",
                              f"Rule {rule.op!r} requires a string field.", index, rule.field)
        if rule.op == "trim":
            data[rule.field] = value.strip()
        elif rule.op == "uppercase":
            data[rule.field] = value.upper()
        else:
            data[rule.field] = value.lower()
        return None
    if rule.op == "map":
        try:
            mapped = (rule.mapping or {}).get(value, value)
        except TypeError:
            return Diagnostic("transform", "TRANSFORM_UNMAPPABLE",
                              f"Value for field {rule.field!r} cannot be mapped.", index, rule.field)
        data[rule.field] = deepcopy(mapped)
        return None
    if rule.op == "cast":
        try:
            data[rule.field] = _cast_value(value, rule.cast_type or "")
        except (TypeError, ValueError) as error:
            message = f"Field {rule.field!r} cannot be cast to {rule.cast_type}: {error}."
            return Diagnostic("transform", "TRANSFORM_CAST_ERROR", message, index, rule.field)
        return None
    return Diagnostic("transform", "TRANSFORM_UNSUPPORTED_OP", f"Unsupported op {rule.op!r}.", index, rule.field)


def transform(records: Any, transform_rules: Any = None) -> TransformResult:
    """Apply ordered declarative rules to extracted or raw records."""
    coerced, input_diags = _coerce_records(records, "transform")
    rules, rule_diags = parse_rules(transform_rules)
    if rule_diags:
        return TransformResult((), _sort_diags(input_diags + rule_diags), len(coerced))
    output: list[Record] = []
    diagnostics = list(input_diags)
    failed = 0
    for record in coerced:
        data = deepcopy(record.data)
        failure: Diagnostic | None = None
        for rule in rules:
            failure = _apply_rule(data, rule, record.index)
            if failure is not None:
                break
        if failure is not None:
            diagnostics.append(failure)
            failed += 1
            continue
        output.append(Record(record.index, data))
    return TransformResult(tuple(output), _sort_diags(diagnostics), failed)


def _type_matches(value: Any, expected: str) -> bool:
    if expected in {"string", "str"}:
        return isinstance(value, str)
    if expected in {"int", "integer"}:
        return isinstance(value, int) and not isinstance(value, bool)
    if expected in {"float", "number"}:
        return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(float(value))
    if expected in {"bool", "boolean"}:
        return isinstance(value, bool)
    if expected in {"object", "mapping"}:
        return isinstance(value, Mapping)
    if expected in {"list", "array"}:
        return isinstance(value, (list, tuple))
    return False


def validate(records: Any, *, required_fields: Sequence[str] | None = None,
             unique_fields: Sequence[str] | None = None,
             field_types: Mapping[str, str] | None = None) -> ValidationResult:
    """Validate required fields, logical types, finite values, and uniqueness."""
    coerced, diagnostics = _coerce_records(records, "validate")
    required = required_fields or ()
    unique = unique_fields or ()
    types = field_types or {}
    config_errors: list[Diagnostic] = []
    for label, fields in (("required_fields", required), ("unique_fields", unique)):
        if isinstance(fields, (str, bytes)) or not isinstance(fields, Sequence):
            config_errors.append(Diagnostic("validate", "VALIDATION_INVALID_CONFIG", f"{label} must be a sequence."))
            continue
        for field in fields:
            if not isinstance(field, str) or not field.strip():
                config_errors.append(Diagnostic("validate", "VALIDATION_INVALID_CONFIG", f"{label} entries must be non-empty strings."))
    if not isinstance(types, Mapping):
        config_errors.append(Diagnostic("validate", "VALIDATION_INVALID_CONFIG", "field_types must be a mapping."))
        types = {}
    else:
        for field, expected in types.items():
            if not isinstance(field, str) or not field.strip() or expected not in FIELD_TYPES:
                config_errors.append(Diagnostic("validate", "VALIDATION_INVALID_CONFIG",
                                                f"Invalid type rule for field {field!r}: {expected!r}.", None, str(field)))
    if config_errors:
        return ValidationResult((), _sort_diags(diagnostics + config_errors), len(coerced))
    required_fields_clean = tuple(dict.fromkeys(field.strip() for field in required))
    unique_fields_clean = tuple(dict.fromkeys(field.strip() for field in unique))
    seen: dict[str, set[str]] = {field: set() for field in unique_fields_clean}
    output: list[Record] = []
    rejected = 0
    for record in coerced:
        data = record.data
        errors: list[Diagnostic] = []
        for field in required_fields_clean:
            value = data.get(field)
            if field not in data or value is None or (isinstance(value, str) and not value.strip()):
                errors.append(Diagnostic("validate", "VALIDATION_REQUIRED",
                                         f"Required field {field!r} is missing or empty.", record.index, field))
        for field, expected in types.items():
            if field not in data or data[field] is None:
                continue
            if not _type_matches(data[field], expected):
                errors.append(Diagnostic("validate", "VALIDATION_TYPE",
                                         f"Field {field!r} must be of type {expected!r}.", record.index, field))
        for field in unique_fields_clean:
            if field not in data or data[field] is None:
                continue
            try:
                key = json.dumps(data[field], sort_keys=True, ensure_ascii=False, default=str)
            except (TypeError, ValueError):
                key = repr(data[field])
            if key in seen[field]:
                errors.append(Diagnostic("validate", "VALIDATION_DUPLICATE",
                                         f"Duplicate value for unique field {field!r}.", record.index, field))
            else:
                seen[field].add(key)
        for field, value in data.items():
            if isinstance(value, float) and not math.isfinite(value):
                errors.append(Diagnostic("validate", "VALIDATION_NON_FINITE",
                                         f"Field {field!r} contains a non-finite number.", record.index, field))
        if errors:
            diagnostics.extend(errors)
            rejected += 1
            continue
        output.append(record)
    return ValidationResult(tuple(output), _sort_diags(diagnostics), rejected)


class InMemoryStore:
    """Deterministic in-memory target store with optional key upsert index."""

    def __init__(self, upsert_key: str | None = None) -> None:
        if upsert_key is not None and (not isinstance(upsert_key, str) or not upsert_key.strip()):
            raise ValueError("upsert_key must be a non-empty string or None")
        self.upsert_key = upsert_key.strip() if isinstance(upsert_key, str) else None
        self._records: list[dict[str, Any]] = []
        self._index: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._records)

    @staticmethod
    def _key_for(value: Any) -> str:
        try:
            return json.dumps(value, sort_keys=True, ensure_ascii=False, default=str)
        except (TypeError, ValueError):
            return repr(value)

    def write(self, records: Any) -> LoadResult:
        """Write records, replacing instead of appending when upsert key exists."""
        coerced, diagnostics = _coerce_records(records, "load")
        written = updated = 0
        for record in coerced:
            data = deepcopy(dict(record.data))
            key = self._key_for(data.get(self.upsert_key)) if self.upsert_key else None
            if key is not None:
                existing = self._index.get(key)
                if existing is not None:
                    self._records[existing] = data
                    updated += 1
                    continue
                self._index[key] = len(self._records)
            self._records.append(data)
            written += 1
        return LoadResult(len(self._records), written, updated, written + updated, _sort_diags(diagnostics))

    def records(self) -> list[dict[str, Any]]:
        return [deepcopy(item) for item in self._records]

    def snapshot(self) -> dict[str, Any]:
        return {"upsert_key": self.upsert_key, "size": len(self._records), "records": self.records()}


def load(records: Any, store: InMemoryStore | None = None, *, upsert_key: str | None = None) -> LoadResult:
    """Load records into an existing or new in-memory store."""
    if store is not None and upsert_key is not None and store.upsert_key != upsert_key.strip():
        diagnostic = Diagnostic("load", "LOAD_CONFIG_CONFLICT", "store upsert_key does not match requested upsert_key.")
        return LoadResult(len(store), 0, 0, 0, (diagnostic,))
    target = store if store is not None else InMemoryStore(upsert_key)
    return target.write(records)


def report(extracted: int, transformed: int, validated: int, loaded: int, rejected: int,
           errors: Sequence[Diagnostic | Mapping[str, Any]] = (), *,
           store_size: int | None = None, metrics: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Aggregate stage counts, errors, and metrics into a summary report."""
    error_dicts = [item.to_dict() if isinstance(item, Diagnostic) else dict(item) for item in errors]
    error_dicts.sort(key=lambda item: (
        -1 if item.get("record_index") is None else int(item.get("record_index")),
        str(item.get("stage", "")), str(item.get("code", "")),
        str(item.get("field") or ""), str(item.get("message", ""))))
    if not error_dicts:
        status = "ok"
    elif loaded > 0:
        status = "partial"
    else:
        status = "error"
    stage_metrics = {str(stage): ({str(key): value for key, value in sorted(dict(values).items())}
                                  if isinstance(values, Mapping) else values)
                     for stage, values in sorted((metrics or {}).items())}
    result: dict[str, Any] = {
        "status": status, "extracted": extracted, "transformed": transformed,
        "validated": validated, "loaded": loaded, "rejected": rejected,
        "error_count": len(error_dicts), "errors": error_dicts, "metrics": stage_metrics,
    }
    if store_size is not None:
        result["store_size"] = store_size
    return result


def run_pipeline(source: Any, transform_rules: Any = None, *, required_fields: Sequence[str] | None = None,
                 unique_fields: Sequence[str] | None = None, field_types: Mapping[str, str] | None = None,
                 store: InMemoryStore | None = None, upsert_key: str | None = None) -> dict[str, Any]:
    """Run extract, transform, validate, load, and report in order."""
    rules, rule_diags = parse_rules(transform_rules)
    if rule_diags:
        return report(0, 0, 0, 0, 0, _sort_diags(rule_diags),
                      metrics={"config": {"errors": len(rule_diags)}})
    extracted = extract(source)
    transformed = transform(extracted.records, rules)
    validated = validate(transformed.records, required_fields=required_fields,
                         unique_fields=unique_fields, field_types=field_types)
    loaded = load(validated.records, store=store, upsert_key=upsert_key)
    errors: list[Diagnostic] = [*extracted.diagnostics, *transformed.diagnostics,
                                *validated.diagnostics, *loaded.diagnostics]
    rejected = extracted.rejected() + transformed.failed + validated.rejected
    metrics = {
        "extract": {"input": extracted.input_count, "output": len(extracted.records), "errors": len(extracted.diagnostics)},
        "transform": {"input": len(extracted.records), "output": len(transformed.records),
                      "failed": transformed.failed, "rules": len(rules)},
        "validate": {"input": len(transformed.records), "output": len(validated.records),
                     "rejected": validated.rejected},
        "load": {"input": len(validated.records), "written": loaded.written,
                 "updated": loaded.updated, "store_size": loaded.store_size},
    }
    return report(extracted.input_count, len(transformed.records), len(validated.records),
                  loaded.loaded, rejected, _sort_diags(errors),
                  store_size=loaded.store_size, metrics=metrics)
```

## Tests

### Input

```yaml
source:
  - name: Alice
  - name: Bob
```

### Expected

```yaml
loaded: 2
status: ok
```

```python
def test_run_pipeline_compatibility() -> None:
    result = run_pipeline([{"name": "Alice"}, {"name": "Bob"}])
    assert result["status"] == "ok" and result["loaded"] == 2
    assert result["extracted"] == 2 and result["transformed"] == 2
    assert result["validated"] == 2 and result["rejected"] == 0
    assert result["errors"] == [] and result["error_count"] == 0
    assert result["store_size"] == 2
    assert result["metrics"]["extract"] == {"errors": 0, "input": 2, "output": 2}
    assert json.loads(json.dumps(result)) == result


def test_extract_normalization_and_validation_errors() -> None:
    source = [{" name ": " Ada "}, '{"age": 30}', 42, "{bad json", '"text"', {1: "x"}, {"name": "A", " name": "B"}]
    result = extract(source)
    assert len(result.records) == 2 and result.input_count == 7 and result.rejected() == 5
    assert result.records[0].index == 0 and result.records[0].data == {"name": " Ada "}
    assert result.records[1].index == 1 and result.records[1].data == {"age": 30}
    codes = {item.code for item in result.diagnostics}
    assert codes == {"EXTRACT_INVALID_RECORD", "EXTRACT_INVALID_JSON", "EXTRACT_INVALID_KEY", "EXTRACT_DUPLICATE_KEY"}
    invalid_source = extract("not-a-list")
    assert invalid_source.records == () and invalid_source.diagnostics[0].code == "EXTRACT_INVALID_SOURCE"
    original = {"nested": {"value": 1}}
    extracted = extract([original])
    extracted.records[0].data["nested"]["value"] = 99
    assert original["nested"]["value"] == 1


def test_transform_rules_and_failures() -> None:
    rules = [
        {"op": "trim", "field": "name"},
        {"op": "uppercase", "field": "code"},
        {"op": "cast", "field": "age", "type": "int"},
        {"op": "map", "field": "tier", "mapping": {"gold": "premium"}},
        {"op": "default", "field": "status", "value": "active"},
        {"op": "const", "field": "source", "value": "batch"},
        {"op": "drop", "field": "obsolete"},
        {"op": "rename", "field": "name", "to": "full_name"},
        {"op": "cast", "field": "score", "type": "float"},
        {"op": "cast", "field": "verified", "type": "bool"},
        {"op": "lowercase", "field": "email"},
    ]
    record = {"name": "  Ada  ", "code": "ab", "age": "42", "tier": "gold", "obsolete": True,
              "score": "9.5", "verified": "yes", "email": "ADA@EXAMPLE.COM"}
    result = transform([record], rules)
    assert len(result.records) == 1 and result.failed == 0
    assert result.records[0].data == {"full_name": "Ada", "code": "AB", "age": 42, "tier": "premium",
                                      "status": "active", "source": "batch", "score": 9.5,
                                      "verified": True, "email": "ada@example.com"}
    assert "obsolete" not in result.records[0].data
    bad_cast = transform([{"age": "abc"}], [{"op": "cast", "field": "age", "type": "int"}])
    assert bad_cast.records == () and bad_cast.failed == 1
    assert bad_cast.diagnostics[0].code == "TRANSFORM_CAST_ERROR"
    bad_type = transform([{"name": 7}], [{"op": "uppercase", "field": "name"}])
    assert bad_type.records == () and bad_type.diagnostics[0].code == "TRANSFORM_INVALID_TYPE"
    missing_ok = transform([{"name": "Ada"}], [{"op": "trim", "field": "other"}])
    assert missing_ok.records[0].data == {"name": "Ada"}
    _, rule_diags = parse_rules([{"op": "unknown", "field": "x"}, {"op": "rename", "field": "x"},
                                 {"op": "cast", "field": "x", "type": "decimal"},
                                 {"op": "map", "field": "x", "mapping": {}},
                                 {"op": "default", "field": "x"}])
    assert {item.code for item in rule_diags} == {
        "CONFIG_UNSUPPORTED_OP", "CONFIG_INVALID_RULE", "CONFIG_INVALID_CAST",
        "CONFIG_INVALID_MAPPING", "CONFIG_MISSING_VALUE"}


def test_validate_constraints_types_and_uniqueness() -> None:
    records = [
        {"name": "Ada", "age": 30, "email": "a@example.com"},
        {"name": " ", "age": 30, "email": "b@example.com"},
        {"name": "Bo", "age": "thirty", "email": "a@example.com"},
        {"name": "Cy", "age": True, "email": "c@example.com"},
        {"name": "Di", "age": 20, "email": "d@example.com", "score": float("nan")},
    ]
    result = validate(records, required_fields=("name",), unique_fields=("email",),
                      field_types={"age": "int"})
    assert len(result.records) == 1 and result.rejected == 4
    assert result.records[0].data["name"] == "Ada"
    codes = {item.code for item in result.diagnostics}
    assert {"VALIDATION_REQUIRED", "VALIDATION_TYPE", "VALIDATION_DUPLICATE", "VALIDATION_NON_FINITE"} <= codes
    assert all(item.record_index in {1, 2, 3, 4} for item in result.diagnostics)
    invalid_config = validate(records, field_types={"name": "uuid"}, required_fields="name")
    assert invalid_config.records == () and invalid_config.rejected == 5
    assert {item.code for item in invalid_config.diagnostics} == {"VALIDATION_INVALID_CONFIG"}
    objects = validate([{"payload": {"a": 1}, "tags": [1, 2]}],
                       field_types={"payload": "object", "tags": "list"})
    assert len(objects.records) == 1 and objects.rejected == 0


def test_load_upsert_index_and_conflicts() -> None:
    store = InMemoryStore(upsert_key="id")
    first = load([{"id": 1, "value": "a"}, {"id": 2, "value": "b"}], store=store)
    assert (first.written, first.updated, first.loaded, first.store_size) == (2, 0, 2, 2)
    second = load([{"id": 2, "value": "B"}, {"id": 3, "value": "c"}], store=store)
    assert (second.written, second.updated, second.loaded, second.store_size) == (1, 1, 2, 3)
    assert store.records() == [{"id": 1, "value": "a"}, {"id": 2, "value": "B"}, {"id": 3, "value": "c"}]
    snapshot = store.snapshot()
    assert snapshot["upsert_key"] == "id" and snapshot["size"] == 3
    snapshot["records"][0]["value"] = "mutated"
    assert store.records()[0]["value"] == "a"
    conflict = load([{"id": 4}], store=store, upsert_key="other")
    assert conflict.loaded == 0 and conflict.diagnostics[0].code == "LOAD_CONFIG_CONFLICT"
    invalid = load(["bad"], store=store)
    assert invalid.loaded == 0 and invalid.diagnostics[0].code == "LOAD_INVALID_RECORD"
    no_key = load([{"value": "x"}, {"value": "y"}])
    assert no_key.loaded == 2 and no_key.written == 2 and no_key.updated == 0


def test_pipeline_error_aggregation_and_partial_status() -> None:
    source = [
        {" name ": " Ada ", "age": "42", "email": "a@example.com"},
        {"name": "", "age": "7", "email": "b@example.com"},
        "not valid json",
        {"name": "Bo", "age": "bad", "email": "c@example.com"},
    ]
    result = run_pipeline(
        source,
        [{"op": "trim", "field": "name"}, {"op": "cast", "field": "age", "type": "int"}],
        required_fields=("name", "age"), unique_fields=("email",), field_types={"age": "int"},
    )
    assert result["status"] == "partial"
    assert result["extracted"] == 4 and result["transformed"] == 2 and result["validated"] == 1
    assert result["loaded"] == 1 and result["rejected"] == 3 and result["error_count"] == 3
    assert [item["stage"] for item in result["errors"]] == ["validate", "extract", "transform"]
    assert [item["record_index"] for item in result["errors"]] == [1, 2, 3]
    assert result["metrics"]["transform"]["failed"] == 1
    assert result["metrics"]["validate"]["rejected"] == 1
    all_bad = run_pipeline([{"age": "bad"}], [{"op": "cast", "field": "age", "type": "int"}])
    assert all_bad["status"] == "error" and all_bad["loaded"] == 0
    assert all_bad["errors"][0]["code"] == "TRANSFORM_CAST_ERROR"


def test_pipeline_config_errors_and_store_reuse() -> None:
    bad_rule = run_pipeline([{"name": "Ada"}], [{"op": "rename", "field": "name"}])
    assert bad_rule["status"] == "error" and bad_rule["loaded"] == 0
    assert bad_rule["errors"][0]["code"] == "CONFIG_INVALID_RULE"
    assert run_pipeline([{"name": "Ada"}], "not-rules")["errors"][0]["code"] == "CONFIG_INVALID_RULES"
    bad_source = run_pipeline("not-a-list")
    assert bad_source["status"] == "error" and bad_source["errors"][0]["code"] == "EXTRACT_INVALID_SOURCE"
    store = InMemoryStore(upsert_key="id")
    first = run_pipeline([{"id": 1, "name": "A"}], store=store, upsert_key="id")
    second = run_pipeline([{"id": 1, "name": "B"}, {"id": 2, "name": "C"}], store=store, upsert_key="id")
    assert first["status"] == "ok" and first["loaded"] == 1 and first["store_size"] == 1
    assert second["status"] == "ok" and second["loaded"] == 2 and second["store_size"] == 2
    assert second["metrics"]["load"] == {"input": 2, "store_size": 2, "updated": 1, "written": 1}
    assert store.records() == [{"id": 1, "name": "B"}, {"id": 2, "name": "C"}]


def test_report_capability_and_json_round_trip() -> None:
    diagnostic = Diagnostic("validate", "VALIDATION_REQUIRED", "Missing name.", 1, "name")
    partial = report(2, 2, 1, 1, 1, [diagnostic], store_size=1, metrics={"load": {"written": 1, "updated": 0}})
    assert partial["status"] == "partial" and partial["error_count"] == 1
    assert partial["errors"][0]["record_index"] == 1 and partial["metrics"]["load"]["written"] == 1
    clean = report(1, 1, 1, 1, 0)
    assert clean["status"] == "ok" and clean["errors"] == [] and "store_size" not in clean
    failed = report(1, 0, 0, 0, 1, [diagnostic.to_dict()])
    assert failed["status"] == "error"
    assert json.loads(json.dumps(partial)) == partial
```

## Examples

### Transform, validate, and load a clean batch

```python
source = ['{"name": " Ada ", "age": "36", "email": "ada@example.com"}',
          {"name": "Bob", "age": 41, "email": "bob@example.com"}]
rules = [{"op": "trim", "field": "name"}, {"op": "cast", "field": "age", "type": "int"},
         {"op": "lowercase", "field": "email"}, {"op": "default", "field": "status", "value": "active"}]
result = run_pipeline(source, rules, required_fields=("name", "age"), unique_fields=("email",),
                      field_types={"age": "int"})
print(result["status"], result["loaded"], result["errors"])
```

### Handle partial failures with aggregated diagnostics

```python
result = run_pipeline([{"id": 1, "name": "Ada"}, {"id": 2, "name": ""}],
                      [{"op": "trim", "field": "name"}], required_fields=("id", "name"))
print(result["status"], result["loaded"], result["rejected"], result["errors"][0]["code"])
```

### Upsert records into a reusable store

```python
store = InMemoryStore(upsert_key="id")
run_pipeline([{"id": 1, "value": "a"}, {"id": 2, "value": "b"}], store=store, upsert_key="id")
report_two = run_pipeline([{"id": 2, "value": "B"}, {"id": 3, "value": "c"}], store=store, upsert_key="id")
print(report_two["loaded"], report_two["metrics"]["load"], store.records())
```

### Inspect a transform rule failure

```python
result = transform([{"name": "Ada", "age": "not-a-number"}],
                   [{"op": "cast", "field": "age", "type": "int"}])
print(result.failed, result.diagnostics[0].to_dict())
```

### Extract mixed mappings and JSON strings

```python
extracted = extract([{" name ": "Ada"}, '{"role": "engineer"}', 42])
print(len(extracted.records), extracted.input_count, [item["code"] for item in extracted.to_dict()["diagnostics"]])
```

## Conformance

- `run_pipeline(source, transform_rules)` remains compatible and returns top-level stage counts and errors.
- Extracted records preserve source indices, trim keys, deep-copy values, and parse JSON object strings.
- Malformed sources, records, keys, JSON strings, and rule definitions yield stable diagnostics.
- Transform rules support rename, uppercase, lowercase, trim, default, cast, map, drop, and const.
- Rule application is ordered; the first rule failure rejects the record with record context.
- Validation checks required fields, logical types, finite numeric values, and uniqueness.
- Invalid records are rejected before load; rejected totals equal all stage rejections.
- In-memory store loading preserves order and supports deterministic upsert by serialized key.
- Store snapshots return deep copies so callers cannot mutate internal state.
- Pipeline reports aggregate sorted errors, per-stage metrics, counts, and final status.
- Report status is `ok` with no errors, `partial` when rows loaded with errors, otherwise `error`.
- Every Python test in this module compiles and passes against the reference implementation.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Source is not a sequence | `EXTRACT_INVALID_SOURCE` | Pass a list or tuple of records |
| Record is not a mapping or JSON string | `EXTRACT_INVALID_RECORD` | Use mapping records or JSON object strings |
| Malformed JSON record string | `EXTRACT_INVALID_JSON` | Provide valid JSON that decodes to an object |
| Non-string or empty record key | `EXTRACT_INVALID_KEY` | Use non-empty string field names |
| Duplicate key after trimming | `EXTRACT_DUPLICATE_KEY` | Remove duplicate normalized keys |
| Rules container is not a sequence | `CONFIG_INVALID_RULES` | Pass a list of rule mappings |
| Unsupported transform op | `CONFIG_UNSUPPORTED_OP` | Use one of the supported rule operations |
| Missing rule field or rename target | `CONFIG_MISSING_FIELD`, `CONFIG_INVALID_RULE` | Provide non-empty `field` and `to` values |
| Invalid cast type | `CONFIG_INVALID_CAST` | Use `int`, `float`, `str`, or `bool` |
| Missing default or const value | `CONFIG_MISSING_VALUE` | Include a `value` key in the rule |
| Invalid map configuration | `CONFIG_INVALID_MAPPING` | Provide a non-empty mapping object |
| Field value fails rule type or cast | `TRANSFORM_INVALID_TYPE`, `TRANSFORM_CAST_ERROR` | Normalize input or adjust the rule |
| Required field missing or empty | `VALIDATION_REQUIRED` | Supply a non-empty value for the field |
| Logical type mismatch | `VALIDATION_TYPE` | Convert values before validation or fix `field_types` |
| Duplicate unique field value | `VALIDATION_DUPLICATE` | Deduplicate records or choose another unique field |
| Non-finite numeric value | `VALIDATION_NON_FINITE` | Remove NaN or infinity values |
| Invalid validation configuration | `VALIDATION_INVALID_CONFIG` | Use sequence fields and supported type names |
| Upsert key mismatch with store | `LOAD_CONFIG_CONFLICT` | Reuse the store's configured `upsert_key` |

## Quick Reference

| Function or Class | Purpose |
|-------------------|---------|
| `run_pipeline(source, transform_rules, ...)` | Run all ETL stages and return the summary report |
| `extract(source)` | Normalize mappings and JSON strings into indexed records |
| `parse_rules(specs)` | Validate rule mappings into `TransformRule` objects |
| `transform(records, transform_rules)` | Apply ordered rules and reject failing records |
| `validate(records, ...)` | Enforce required fields, types, finiteness, and uniqueness |
| `load(records, store, upsert_key)` | Write records into an indexed in-memory store |
| `report(extracted, transformed, ...)` | Build a deterministic summary report with sorted errors |
| `InMemoryStore(upsert_key)` | Indexed in-memory target supporting upsert and snapshots |
| `Diagnostic.to_dict()` | Serialize a stage diagnostic with record context |

| Constant | Value |
|----------|-------|
| Pipeline id | `data-pipeline` |
| Pipeline version | `2.0.0` |
| Supported rule operations | `rename`, `uppercase`, `lowercase`, `trim`, `default`, `cast`, `map`, `drop`, `const` |
| Supported cast types | `int`, `float`, `str`, `bool` |
| Supported logical field types | `string`, `int`, `integer`, `float`, `number`, `bool`, `object`, `list` variants |
| Pipeline stages | Extract, Transform, Validate, Load, Report |
| Report statuses | `ok`, `partial`, `error` |

## Related Modules

- `content-pipeline` — workflow dependency declared for the advanced composition
- `monitoring-agent` — depends on this pipeline and consumes its metrics reports
- `api-gateway` — gateway surface for batch pipeline triggers in the system composition
- `system` — advanced composition entry that wires this module into the demo system

## References

- MAM documentation — module structure, sections, and metadata conventions
- `plan-doc/full-mam.md` — canonical MAM source format and examples
- `spec/SPEC.md` — MAM v2 specification and section contracts
- `spec/grammar/grammar-v3.bnf` — declaration grammar used by the DSL sections
- `spec/sections/python.md` — Python section contract
- `spec/sections/tests.md` — Tests section contract
