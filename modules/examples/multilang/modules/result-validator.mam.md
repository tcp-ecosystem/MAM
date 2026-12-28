---
# MAM Metadata
id: multilang-result-validator
name: Execution Result Validator Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Validates and normalizes multilang execution records, checks strict JSON
  serializability, aggregates multi-language execution summaries, and reports
  classified failures deterministically.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - multilang
  - validation

dependencies: []

capabilities:
  - validate_result
  - check_serializable
  - summarize_executions
  - report_failures

permissions:
  filesystem:
    - read
---

# Execution Result Validator Module

Normalized execution records are the hand-off between code-block runtimes and
callers that consume `output.execution` and `output.executions`. This module
validates those records, enforces strict JSON serializability, builds aggregate
summaries, and reports failures with a stable taxonomy.

## Purpose

Provide deterministic validation and reporting for the execution records
defined by the multilang contracts. `check_serializable` proves that a value is
safe to place in a JSON envelope, `validate_result` normalizes one execution
record and reports structured contract violations, `summarize_executions`
aggregates counts, durations, languages, and failures across a run, and
`report_failures` produces classified failure entries suitable for CLI output
or CI gates.

The module is pure and offline. It performs no subprocess execution, network
access, or filesystem operations, and every returned envelope is itself pure
JSON so diagnostics can be embedded in `--format json` output without custom
encoders.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| value | any | Conditional | Value checked by `check_serializable` |
| record | object | Conditional | One execution record validated by `validate_result` |
| executions | array or object | Conditional | Sequence of records or an object with an `executions` array |
| max_depth | int | No | Maximum container nesting depth, default 64 |
| allow_empty_variables | boolean | No | Keep an empty variables object instead of normalizing it to null |
| include_records | boolean | No | Include normalized records in the summary envelope |
| path | string | No | Root path label used in serializability diagnostics |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when validation or serializability checks found no errors |
| record | object | Normalized execution record with known fields only, or null |
| canonical | string | Canonical JSON text when the checked value is serializable |
| bytes | int | UTF-8 byte length of canonical JSON, or null |
| issues | array | Serializability issues with code, path, message, and value type |
| diagnostics | array | Structured validation diagnostics with severity and field |
| total | int | Number of examined execution records |
| okCount | int | Number of records with status `ok` |
| errorCount | int | Number of records with status `error` |
| failedCount | int | Number of failed or invalid records in a failure report |
| failures | array | Classified failure entries with category and code |
| byCategory | object | Count of failures by category |
| summary | object | Deterministic aggregate counts and status flags |

## Capabilities

### check_serializable

Recursively verify that a value is a pure JSON value: null, booleans, finite
numbers, strings, arrays, and objects with string keys. Non-finite floats,
BigInt markers, Symbol markers, functions, symbols, cyclic references, deep
nesting, and unsupported Python types are rejected with structured issues.
Successful checks return canonical JSON with sorted keys and its UTF-8 size.

### validate_result

Validate and normalize one execution record. Recognized language aliases are
mapped to canonical names, stdout and stderr are trimmed with empty streams
becoming null, duration is checked as a finite non-negative number, results and
variables are checked for strict serializability, and status/error consistency
is enforced. Unknown extra fields are allowed by the additive contract and
listed in the summary without being copied into the normalized record.

### summarize_executions

Aggregate a sequence of records, or an object carrying an `executions` array,
into deterministic totals: ok and error counts, invalid record count, total
duration, first-seen language order, per-language counts and durations,
failures, warnings, and `valid` / `allOk` flags. Validation diagnostics are
flattened with record indexes so callers can pinpoint offending entries.

### report_failures

Select every record that failed either at runtime or contract validation and
classify its error into the shared failure taxonomy. Each failure entry keeps
the record index, language, status, message, category, code, retryability, and
validation error codes. Aggregates include failed and succeeded counts,
failures grouped by category, and sorted affected languages.

## Rules

- Execution records must be objects. Required fields are `language`, `status`,
  and `durationMs`; optional fields are `stdout`, `stderr`, `result`,
  `variables`, `error`, and `outputTruncated`.
- The normalized record contains exactly `language`, `status`, `stdout`,
  `stderr`, `result`, `variables`, `durationMs`, `error`, and
  `outputTruncated`. Additional input fields are allowed and reported in the
  summary as `unknownFields`.
- Canonical languages are `python`, `javascript`, `typescript`, `shell`,
  `powershell`, `go`, and `rust`. Aliases `py`, `js`, `ts`, `bash`, `sh`,
  `pwsh`, `ps1`, `golang`, and `rs` normalize to canonical names.
- `status` must be `ok` or `error`.
- `durationMs` must be a finite, non-negative number; booleans and NaN or
  Infinity are rejected. Integral floats normalize to integers.
- `stdout` and `stderr` must be strings or null when present; surrounding
  whitespace is trimmed and empty strings normalize to null.
- `error` must be a non-empty string when status is `error` and must be absent
  or null when status is `ok`. It is trimmed and empty strings normalize to
  null.
- `outputTruncated` must be a boolean when present, and true requires status
  `error`.
- `variables` must be an object with string keys and JSON-serializable values.
  Empty variables normalize to null unless `allow_empty_variables` is true.
- Serializability rejects NaN, Infinity, `-Infinity`, BigInt and Symbol
  markers, Python callables including lambdas and builtins, cycles, non-string
  object keys, unsupported types such as sets and bytes, and depth beyond the
  configured maximum. Shared non-cyclic references are allowed.
- Canonical JSON uses sorted object keys, compact separators, UTF-8 text, and
  no NaN allowance. Canonical JSON for invalid values is null.
- `summarize_executions` accepts a list or an object with an `executions`
  array. Validation of each entry never raises; invalid entries count toward
  `invalid` and make `valid` and `ok` false.
- `valid` means every examined record satisfied the structural contract, which
  is independent of whether runtime status was `ok` or `error`.
- `allOk` requires at least one record, every record structurally valid, and
  every status equal to `ok`.
- Failure classification covers missing runtime, timeout, output overflow,
  invalid result marker, serialization error, compile error, assertion
  failure, language exception, nonzero exit, spawn failure, runtime
  incompatibility, preparation failure, contract violation, and unknown.
- Only timeout, missing runtime, spawn failure, and runtime incompatibility are
  retryable by default; all classified failures are fatal for the current run.
- Summaries and failure reports preserve record order for failure entries and
  use sorted keys for grouped maps, giving byte-identical envelopes across
  repeated calls.
- No function performs I/O, spawns processes, reads the clock, or mutates its
  inputs.

## Workflow

```mermaid
flowchart TD
    A[Execution records] --> B[check_serializable on result and variables]
    B --> C{Serializable and fields valid}
    C -->|no| D[Structured diagnostics]
    C -->|yes| E[validate_result normalized record]
    D --> F[summarize_executions aggregate]
    E --> F
    F --> G[report_failures selection]
    G --> H[Classify error taxonomy]
    H --> I[Failure entries and byCategory]
    F --> J[Summary valid and allOk flags]
    I --> K[Deterministic result envelope]
    J --> K
```

## Python

### Diagnostics and Serializability Checker

```python
"""Deterministic execution result validation and reporting helpers."""
from dataclasses import dataclass
import json
import math
import re
from typing import Any, Mapping, Sequence

VALID_LANGUAGES = (
    "python", "javascript", "typescript", "shell",
    "powershell", "go", "rust",
)
ALIASES = {
    "python": "python", "py": "python",
    "javascript": "javascript", "js": "javascript",
    "typescript": "typescript", "ts": "typescript",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
KNOWN_FIELDS = (
    "language", "status", "stdout", "stderr", "result",
    "variables", "durationMs", "error", "outputTruncated",
)
MAX_DEPTH = 64
MAX_ISSUES = 128
SERIALIZATION_CODES = frozenset({
    "NON_FINITE_NUMBER", "BIGINT_UNSUPPORTED", "SYMBOL_UNSUPPORTED",
    "FUNCTION_UNSUPPORTED", "CYCLE_DETECTED", "INVALID_OBJECT_KEY",
    "UNSUPPORTED_TYPE", "MAX_DEPTH_EXCEEDED", "UNENCODABLE_STRING",
    "SERIALIZATION_FAILED",
})


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation diagnostic."""

    code: str
    message: str
    severity: str = "error"
    field: str | None = None
    path: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return a deterministic JSON-compatible projection."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
            "path": self.path,
        }


def _diag(
    code: str,
    message: str,
    severity: str = "error",
    field: str | None = None,
    path: str | None = None,
) -> Diagnostic:
    """Create a diagnostic."""
    return Diagnostic(code=code, message=message, severity=severity,
                      field=field, path=path)


def _serialize_diags(items: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    """Serialize diagnostics in order."""
    return [item.as_dict() for item in items]


def _normalize(value: Any) -> str:
    """Normalize a language label or alias."""
    return str(value or "").strip().lower()


def _canonical_language(value: Any) -> str | None:
    """Resolve a canonical language or alias."""
    return ALIASES.get(_normalize(value))


class BigInt:
    """Marker modeling a JavaScript BigInt value for serializability checks."""

    def __init__(self, value: Any = 0) -> None:
        self.value = value


class Symbol:
    """Marker modeling a JavaScript Symbol value for serializability checks."""

    def __init__(self, description: str = "") -> None:
        self.description = description


def _value_type(value: Any) -> str:
    """Return a stable JSON-oriented type label for a Python value."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, (list, tuple)):
        return "array"
    if isinstance(value, Mapping):
        return "object"
    if isinstance(value, BigInt) or type(value).__name__ == "BigInt":
        return "bigint"
    if isinstance(value, Symbol) or type(value).__name__ == "Symbol":
        return "symbol"
    if callable(value):
        return "function"
    return type(value).__name__


def _collect_issues(
    value: Any,
    path: str,
    issues: list[dict[str, Any]],
    active: set[int],
    depth: int,
    max_depth: int,
    state: dict[str, Any],
) -> None:
    """Recursively append structured serializability issues."""
    if len(issues) >= MAX_ISSUES:
        state["issuesTruncated"] = True
        return
    if depth > max_depth:
        issues.append({
            "code": "MAX_DEPTH_EXCEEDED",
            "path": path,
            "message": f"value exceeds maximum depth {max_depth}",
            "valueType": _value_type(value),
        })
        return
    if value is None or isinstance(value, (bool, str)):
        return
    if isinstance(value, int):
        return
    if isinstance(value, float):
        if math.isnan(value):
            issues.append({
                "code": "NON_FINITE_NUMBER", "path": path,
                "message": "value contains NaN", "valueType": "number",
            })
        elif math.isinf(value):
            sign = "Infinity" if value > 0 else "-Infinity"
            issues.append({
                "code": "NON_FINITE_NUMBER", "path": path,
                "message": f"value contains {sign}", "valueType": "number",
            })
        return
    if isinstance(value, BigInt) or type(value).__name__ == "BigInt":
        issues.append({
            "code": "BIGINT_UNSUPPORTED", "path": path,
            "message": "result contains a BigInt; convert it to a JSON value first",
            "valueType": "bigint",
        })
        return
    if isinstance(value, Symbol) or type(value).__name__ == "Symbol":
        issues.append({
            "code": "SYMBOL_UNSUPPORTED", "path": path,
            "message": "result contains a symbol; return a JSON value",
            "valueType": "symbol",
        })
        return
    if callable(value):
        name = getattr(value, "__name__", type(value).__name__)
        issues.append({
            "code": "FUNCTION_UNSUPPORTED", "path": path,
            "message": f"result contains a function ({name}); return a JSON value",
            "valueType": "function",
        })
        return
    if isinstance(value, (list, tuple)):
        marker = id(value)
        if marker in active:
            issues.append({
                "code": "CYCLE_DETECTED", "path": path,
                "message": "value contains a circular reference",
                "valueType": "array",
            })
            return
        active.add(marker)
        try:
            for index, item in enumerate(value):
                _collect_issues(
                    item, f"{path}[{index}]", issues, active, depth + 1,
                    max_depth, state,
                )
                if state["issuesTruncated"]:
                    break
        finally:
            active.remove(marker)
        return
    if isinstance(value, Mapping):
        marker = id(value)
        if marker in active:
            issues.append({
                "code": "CYCLE_DETECTED", "path": path,
                "message": "value contains a circular reference",
                "valueType": "object",
            })
            return
        active.add(marker)
        try:
            raw_keys = list(value.keys())
            for key in raw_keys:
                if not isinstance(key, str):
                    issues.append({
                        "code": "INVALID_OBJECT_KEY", "path": path,
                        "message": f"object key has type {type(key).__name__}; keys must be strings",
                        "valueType": type(key).__name__,
                    })
                    return
            for key in sorted(raw_keys):
                _collect_issues(
                    value[key], f"{path}.{key}", issues, active, depth + 1,
                    max_depth, state,
                )
                if state["issuesTruncated"]:
                    break
        finally:
            active.remove(marker)
        return
    if isinstance(value, (set, frozenset)):
        issues.append({
            "code": "UNSUPPORTED_TYPE", "path": path,
            "message": f"value contains unsupported type {type(value).__name__}",
            "valueType": type(value).__name__,
        })
        return
    issues.append({
        "code": "UNSUPPORTED_TYPE", "path": path,
        "message": f"value contains unsupported type {type(value).__name__}",
        "valueType": type(value).__name__,
    })


def _serializable_analysis(
    value: Any,
    path: str = "$",
    max_depth: int = MAX_DEPTH,
) -> dict[str, Any]:
    """Internal serializability analysis without canonical serialization."""
    issues: list[dict[str, Any]] = []
    state = {"issuesTruncated": False}
    _collect_issues(value, path, issues, set(), 0, max_depth, state)
    return {
        "ok": not issues,
        "issues": issues,
        "issuesTruncated": state["issuesTruncated"],
        "valueType": _value_type(value),
    }


def check_serializable(
    value: Any,
    *,
    path: str = "$",
    max_depth: int = MAX_DEPTH,
) -> dict[str, Any]:
    """Check strict JSON serializability and return canonical JSON."""
    if isinstance(max_depth, bool) or not isinstance(max_depth, int) or max_depth < 0:
        max_depth = MAX_DEPTH
    analysis = _serializable_analysis(value, path, max_depth)
    issues = analysis["issues"]
    canonical: str | None = None
    byte_length: int | None = None
    if analysis["ok"]:
        try:
            canonical = json.dumps(
                value, allow_nan=False, ensure_ascii=False,
                separators=(",", ":"), sort_keys=True,
            )
            byte_length = len(canonical.encode("utf-8"))
        except UnicodeEncodeError:
            issues.append({
                "code": "UNENCODABLE_STRING",
                "path": path,
                "message": "value contains a string that cannot be encoded as UTF-8",
                "valueType": analysis["valueType"],
            })
            canonical = None
            byte_length = None
        except (TypeError, ValueError) as error:
            issues.append({
                "code": "SERIALIZATION_FAILED",
                "path": path,
                "message": f"value could not be serialized: {error}",
                "valueType": analysis["valueType"],
            })
            canonical = None
            byte_length = None
    codes = [item["code"] for item in issues]
    return {
        "ok": not issues,
        "path": path,
        "valueType": analysis["valueType"],
        "canonical": canonical,
        "bytes": byte_length,
        "issues": issues,
        "issueCount": len(issues),
        "issuesTruncated": analysis["issuesTruncated"],
        "issueCodes": sorted(set(codes)),
        "summary": {
            "issues": len(issues),
            "truncated": analysis["issuesTruncated"],
            "serializable": not issues,
        },
    }
```

### Record Validation and Normalization

```python
def _json_copy(value: Any) -> Any:
    """Round-trip a serializable value into plain JSON-compatible data."""
    return json.loads(json.dumps(
        value, allow_nan=False, ensure_ascii=False, separators=(",", ":"),
    ))


def _add_serialization_issues(
    diagnostics: list[Diagnostic],
    value: Any,
    field: str,
    path: str,
    max_depth: int,
) -> None:
    """Append serializability issues for one record field."""
    analysis = _serializable_analysis(value, path, max_depth)
    for issue in analysis["issues"]:
        diagnostics.append(_diag(
            issue["code"], issue["message"], "error", field, issue["path"],
        ))


def validate_result(
    record: Any,
    *,
    max_depth: int = MAX_DEPTH,
    allow_empty_variables: bool = False,
) -> dict[str, Any]:
    """Validate and normalize one multilang execution record."""
    if isinstance(max_depth, bool) or not isinstance(max_depth, int) or max_depth < 0:
        max_depth = MAX_DEPTH
    if not isinstance(record, Mapping):
        diagnostics = [_diag(
            "INVALID_RECORD", "execution record must be an object",
            field="record", path="$",
        )]
        return {
            "ok": False,
            "record": None,
            "diagnostics": _serialize_diags(diagnostics),
            "summary": {
                "errors": 1, "warnings": 0, "unknownFields": [],
                "language": None, "status": None,
            },
        }
    diagnostics: list[Diagnostic] = []
    raw_language = record.get("language")
    canonical = _canonical_language(raw_language)
    if raw_language is None:
        diagnostics.append(_diag(
            "MISSING_LANGUAGE", "language is required",
            field="language", path="$.language",
        ))
    elif canonical is None:
        diagnostics.append(_diag(
            "UNSUPPORTED_LANGUAGE",
            f"unsupported language: {raw_language}",
            field="language", path="$.language",
        ))
    raw_status = record.get("status")
    status: str | None
    if raw_status is None:
        diagnostics.append(_diag(
            "MISSING_STATUS", "status is required",
            field="status", path="$.status",
        ))
        status = None
    elif raw_status not in ("ok", "error"):
        diagnostics.append(_diag(
            "INVALID_STATUS", "status must be 'ok' or 'error'",
            field="status", path="$.status",
        ))
        status = None
    else:
        status = str(raw_status)
    normalized_stdout: str | None = None
    if "stdout" in record and record["stdout"] is not None:
        if isinstance(record["stdout"], str):
            normalized_stdout = record["stdout"].strip() or None
        else:
            diagnostics.append(_diag(
                "INVALID_STDOUT", "stdout must be a string or null",
                field="stdout", path="$.stdout",
            ))
    normalized_stderr: str | None = None
    if "stderr" in record and record["stderr"] is not None:
        if isinstance(record["stderr"], str):
            normalized_stderr = record["stderr"].strip() or None
        else:
            diagnostics.append(_diag(
                "INVALID_STDERR", "stderr must be a string or null",
                field="stderr", path="$.stderr",
            ))
    duration_value: int | float | None = None
    if "durationMs" not in record:
        diagnostics.append(_diag(
            "MISSING_DURATION", "durationMs is required",
            field="durationMs", path="$.durationMs",
        ))
    else:
        raw_duration = record["durationMs"]
        if (
            isinstance(raw_duration, bool)
            or not isinstance(raw_duration, (int, float))
            or not math.isfinite(raw_duration)
            or raw_duration < 0
        ):
            diagnostics.append(_diag(
                "INVALID_DURATION",
                "durationMs must be a finite non-negative number",
                field="durationMs", path="$.durationMs",
            ))
        elif isinstance(raw_duration, float) and raw_duration.is_integer():
            duration_value = int(raw_duration)
        else:
            duration_value = raw_duration
    normalized_result: Any = None
    if "result" in record and record["result"] is not None:
        analysis = _serializable_analysis(record["result"], "$.result", max_depth)
        if analysis["ok"]:
            normalized_result = _json_copy(record["result"])
        else:
            _add_serialization_issues(
                diagnostics, record["result"], "result", "$.result", max_depth,
            )
    normalized_variables: dict[str, Any] | None = None
    if "variables" in record and record["variables"] is not None:
        raw_variables = record["variables"]
        if not isinstance(raw_variables, Mapping):
            diagnostics.append(_diag(
                "INVALID_VARIABLES", "variables must be an object or null",
                field="variables", path="$.variables",
            ))
        elif len(raw_variables) == 0:
            normalized_variables = {} if allow_empty_variables else None
        else:
            analysis = _serializable_analysis(
                raw_variables, "$.variables", max_depth,
            )
            if analysis["ok"]:
                normalized_variables = _json_copy(raw_variables)
            else:
                _add_serialization_issues(
                    diagnostics, raw_variables, "variables", "$.variables",
                    max_depth,
                )
    normalized_error: str | None = None
    if "error" in record and record["error"] is not None:
        if isinstance(record["error"], str):
            normalized_error = record["error"].strip() or None
        else:
            diagnostics.append(_diag(
                "INVALID_ERROR", "error must be a string or null",
                field="error", path="$.error",
            ))
    if status == "error" and normalized_error is None:
        if not any(item.code == "INVALID_ERROR" for item in diagnostics):
            diagnostics.append(_diag(
                "MISSING_ERROR",
                "error must be a non-empty string when status is 'error'",
                field="error", path="$.error",
            ))
    elif status == "ok" and normalized_error is not None:
        diagnostics.append(_diag(
            "UNEXPECTED_ERROR",
            "error must be absent or null when status is 'ok'",
            field="error", path="$.error",
        ))
    output_truncated: bool | None = False
    if "outputTruncated" in record and record["outputTruncated"] is not None:
        raw_truncated = record["outputTruncated"]
        if isinstance(raw_truncated, bool):
            output_truncated = raw_truncated
            if raw_truncated and status != "error":
                diagnostics.append(_diag(
                    "INCONSISTENT_TRUNCATION",
                    "outputTruncated requires status 'error'",
                    field="outputTruncated", path="$.outputTruncated",
                ))
        else:
            diagnostics.append(_diag(
                "INVALID_TRUNCATION_FLAG",
                "outputTruncated must be a boolean when present",
                field="outputTruncated", path="$.outputTruncated",
            ))
            output_truncated = None
    normalized = {
        "language": canonical,
        "status": status,
        "stdout": normalized_stdout,
        "stderr": normalized_stderr,
        "result": normalized_result,
        "variables": normalized_variables,
        "durationMs": duration_value,
        "error": normalized_error,
        "outputTruncated": output_truncated,
    }
    unknown_fields = sorted(
        str(key) for key in record.keys() if key not in KNOWN_FIELDS
    )
    errors = sum(1 for item in diagnostics if item.severity == "error")
    warnings = sum(1 for item in diagnostics if item.severity == "warning")
    return {
        "ok": errors == 0,
        "record": normalized,
        "diagnostics": _serialize_diags(diagnostics),
        "summary": {
            "errors": errors,
            "warnings": warnings,
            "unknownFields": unknown_fields,
            "language": canonical,
            "status": status,
        },
    }
```

### Summaries and Failure Reports

```python
def _execution_list(executions: Any) -> tuple[list[Any], list[dict[str, Any]]]:
    """Normalize supported execution containers into a record list."""
    diagnostics: list[dict[str, Any]] = []
    if isinstance(executions, Mapping):
        raw = executions.get("executions")
        if isinstance(raw, Sequence) and not isinstance(raw, (str, bytes)):
            return list(raw), diagnostics
        diagnostics.append({
            "code": "INVALID_EXECUTIONS",
            "severity": "error",
            "message": "executions object must contain an executions array",
            "field": "executions",
            "path": "$.executions",
            "index": None,
        })
        return [], diagnostics
    if isinstance(executions, Sequence) and not isinstance(executions, (str, bytes)):
        return list(executions), diagnostics
    diagnostics.append({
        "code": "INVALID_EXECUTIONS",
        "severity": "error",
        "message": "executions must be an array or an object with an executions array",
        "field": "executions",
        "path": "$",
        "index": None,
    })
    return [], diagnostics


def _classify_error(message: str, language: str | None = None) -> dict[str, Any]:
    """Classify a failure message into the shared taxonomy."""
    lowered = message.strip().lower()
    category = "unknown"
    code = "UNKNOWN_FAILURE"
    retryable = False
    if not lowered:
        category, code = "unknown", "EMPTY_ERROR"
    elif lowered.startswith("invalid result marker:"):
        category, code = "invalid_result_marker", "INVALID_RESULT_MARKER"
    elif "output exceeded" in lowered or "output truncated" in lowered:
        category, code = "output_overflow", "OUTPUT_OVERFLOW"
    elif "compilation timed out" in lowered or "timed out" in lowered:
        category, code, retryable = "timeout", "TIMEOUT", True
    elif "runtime not found" in lowered:
        category, code, retryable = "missing_runtime", "RUNTIME_NOT_FOUND", True
    elif "failed to start" in lowered:
        category, code, retryable = "spawn_failure", "SPAWN_FAILURE", True
    elif any(token in lowered for token in (
        "non-finite number", "bigint", "result contains a function",
        "result contains a symbol", "circular reference", "circular structure",
        "not json-serializable", "unsupported_type", "invalid_object_key",
    )):
        category, code = "serialization_error", "SERIALIZATION_ERROR"
    elif "compiler output exceeded" in lowered:
        category, code = "output_overflow", "COMPILER_OUTPUT_OVERFLOW"
    elif "does not support typescript" in lowered or "typescript runtime not available" in lowered:
        category, code, retryable = (
            "runtime_incompatible", "TYPESCRIPT_UNSUPPORTED", True,
        )
    elif "compiler exited" in lowered or "compiler failed" in lowered or "compile error" in lowered:
        category, code = "compile_error", "COMPILE_ERROR"
    elif "assertionerror" in lowered or "assertion failed" in lowered or "assertion" in lowered:
        category, code = "assertion_failure", "ASSERTION_FAILURE"
    elif any(token in lowered for token in (
        "traceback (most recent call last)", "error:", "exception",
        "typeerror", "valueerror", "referenceerror", "syntaxerror",
    )):
        category, code = "language_exception", "LANGUAGE_EXCEPTION"
    elif "exited with code" in lowered or "exit code" in lowered:
        category, code = "nonzero_exit", "NONZERO_EXIT"
    elif "could not be prepared" in lowered:
        category, code = "preparation_failure", "PREPARATION_FAILURE"
    elif "contract" in lowered or "invalid execution" in lowered:
        category, code = "contract_violation", "CONTRACT_VIOLATION"
    return {
        "category": category,
        "code": code,
        "language": language,
        "message": message.strip(),
        "retryable": retryable,
        "fatal": True,
    }


def report_failures(executions: Any) -> dict[str, Any]:
    """Select and classify failed or contract-invalid execution records."""
    records, container_diagnostics = _execution_list(executions)
    failures: list[dict[str, Any]] = []
    succeeded = 0
    by_category: dict[str, int] = {}
    failed_languages: set[str] = set()
    diagnostics: list[dict[str, Any]] = list(container_diagnostics)
    for index, raw_record in enumerate(records):
        checked = validate_result(raw_record)
        raw_language = (
            raw_record.get("language") if isinstance(raw_record, Mapping) else None
        )
        language = checked["record"]["language"] if checked["record"] else None
        if language is None and raw_language is not None:
            language = _normalize(raw_language) or None
        raw_status = (
            raw_record.get("status") if isinstance(raw_record, Mapping) else None
        )
        status = checked["record"]["status"] if checked["record"] else None
        validation_errors = [
            item for item in checked["diagnostics"]
            if item["severity"] == "error"
        ]
        error_text = (
            checked["record"]["error"] if checked["record"] else None
        )
        failed_runtime = status == "error" or raw_status == "error"
        failed = bool(failed_runtime or not checked["ok"])
        if not failed:
            succeeded += 1
            continue
        for item in validation_errors:
            diagnostics.append({
                **item,
                "index": index,
            })
        validation_codes = [item["code"] for item in validation_errors]
        serialization_codes = [
            code for code in validation_codes if code in SERIALIZATION_CODES
        ]
        if serialization_codes:
            category = "serialization_error"
            code = "SERIALIZATION_ERROR"
            retryable = False
            message = error_text or (
                "contract violation: serialization error "
                + ", ".join(serialization_codes)
            )
        elif failed_runtime and error_text:
            classified = _classify_error(error_text, language)
            category = classified["category"]
            code = classified["code"]
            retryable = classified["retryable"]
            message = error_text
        elif validation_codes:
            category = "contract_violation"
            code = "CONTRACT_VIOLATION"
            retryable = False
            message = (
                "contract violation: " + ", ".join(validation_codes)
            )
        else:
            category = "unknown"
            code = "UNKNOWN_FAILURE"
            retryable = False
            message = "execution failed without a diagnostic message"
        entry = {
            "index": index,
            "language": language or "unknown",
            "status": status or raw_status or "invalid",
            "error": message,
            "category": category,
            "code": code,
            "retryable": bool(retryable),
            "fatal": True,
            "validationErrors": validation_codes,
        }
        failures.append(entry)
        by_category[category] = by_category.get(category, 0) + 1
        failed_languages.add(entry["language"])
    ordered_categories = {
        key: by_category[key] for key in sorted(by_category)
    }
    error_count = sum(
        1 for item in diagnostics if item.get("severity") == "error"
    )
    return {
        "ok": error_count == 0,
        "total": len(records),
        "failedCount": len(failures),
        "succeededCount": succeeded,
        "failures": failures,
        "byCategory": ordered_categories,
        "languages": sorted(failed_languages),
        "diagnostics": diagnostics,
        "summary": {
            "total": len(records),
            "failed": len(failures),
            "succeeded": succeeded,
            "categories": len(ordered_categories),
            "errors": error_count,
        },
    }


def summarize_executions(
    executions: Any,
    *,
    include_records: bool = False,
) -> dict[str, Any]:
    """Aggregate execution records into a deterministic summary envelope."""
    records, container_diagnostics = _execution_list(executions)
    diagnostics: list[dict[str, Any]] = list(container_diagnostics)
    warnings: list[dict[str, Any]] = []
    normalized_records: list[dict[str, Any] | None] = []
    languages: list[str] = []
    by_language: dict[str, dict[str, Any]] = {}
    ok_count = 0
    error_count = 0
    invalid_count = 0
    duration_total: int | float = 0
    for index, raw_record in enumerate(records):
        checked = validate_result(raw_record)
        normalized = checked["record"]
        normalized_records.append(normalized)
        raw_language = (
            raw_record.get("language") if isinstance(raw_record, Mapping) else None
        )
        language = (
            normalized["language"] if normalized and normalized["language"]
            else (_normalize(raw_language) or "unknown")
        )
        if language not in languages:
            languages.append(language)
        bucket = by_language.setdefault(language, {
            "total": 0, "ok": 0, "error": 0, "invalid": 0, "durationMs": 0,
        })
        bucket["total"] += 1
        status = normalized["status"] if normalized else None
        if not checked["ok"]:
            invalid_count += 1
            bucket["invalid"] += 1
        elif status == "ok":
            ok_count += 1
            bucket["ok"] += 1
        elif status == "error":
            error_count += 1
            bucket["error"] += 1
        duration = normalized["durationMs"] if normalized else None
        if isinstance(duration, (int, float)) and not isinstance(duration, bool):
            duration_total += duration
            bucket["durationMs"] += duration
        for item in checked["diagnostics"]:
            entry = {**item, "index": index, "language": language}
            if item["severity"] == "warning":
                warnings.append(entry)
            else:
                diagnostics.append(entry)
    for bucket in by_language.values():
        value = bucket["durationMs"]
        if isinstance(value, float) and value.is_integer():
            bucket["durationMs"] = int(value)
        elif isinstance(value, float):
            bucket["durationMs"] = round(value, 3)
    if isinstance(duration_total, float):
        duration_total = (
            int(duration_total) if duration_total.is_integer()
            else round(duration_total, 3)
        )
    total = len(records)
    valid = invalid_count == 0 and not container_diagnostics
    all_ok = total > 0 and valid and ok_count == total
    failure_report = report_failures(records)
    warnings_all = warnings + list(failure_report.get("warnings", []))
    errors = sum(
        1 for item in diagnostics if item.get("severity") == "error"
    )
    ordered_by_language = {
        name: by_language[name] for name in sorted(by_language)
    }
    return {
        "ok": valid,
        "total": total,
        "okCount": ok_count,
        "errorCount": error_count,
        "invalidCount": invalid_count,
        "valid": valid,
        "allOk": all_ok,
        "empty": total == 0,
        "durationMs": duration_total,
        "languages": languages,
        "byLanguage": ordered_by_language,
        "failures": failure_report["failures"],
        "records": normalized_records if include_records else None,
        "diagnostics": diagnostics,
        "warnings": warnings_all,
        "summary": {
            "total": total,
            "ok": ok_count,
            "error": error_count,
            "invalid": invalid_count,
            "valid": valid,
            "allOk": all_ok,
            "empty": total == 0,
            "durationMs": duration_total,
            "languages": len(languages),
            "failures": len(failure_report["failures"]),
            "errors": errors,
            "warnings": len(warnings_all),
        },
    }
```

## Guarantees

- `check_serializable` returns canonical JSON only when the value contains no
  NaN, Infinity, BigInt or Symbol markers, callables, cycles, non-string keys,
  unsupported types, or excessive depth. It never raises for ordinary Python
  values.
- `validate_result` never raises for arbitrary input. Every returned normalized
  record is itself pure JSON, so invalid values such as NaN or functions are
  replaced with null and explained by diagnostics.
- Alias normalization is deterministic: `py` to python, `js` to javascript,
  `ts` to typescript, `bash`/`sh` to shell, `pwsh`/`ps1` to powershell,
  `golang` to go, and `rs` to rust.
- Output and diagnostic ordering is deterministic: diagnostics preserve
  discovery order, grouped maps use sorted keys, failure entries preserve input
  index order, and languages keep first-seen order.
- Structural validity and runtime success are distinct: `valid` is true when
  every record satisfies the contract, while `allOk` additionally requires at
  least one record and every status equal to `ok`.
- `summarize_executions` and `report_failures` accept both plain arrays and
  objects with an `executions` array; container and entry errors produce
  diagnostics instead of exceptions.
- `report_failures` includes runtime failures, contract-invalid records, and
  missing error messages, mapping them to the shared failure taxonomy with
  retryability flags.
- All inputs are treated as read-only; no function mutates caller mappings or
  lists, reads the clock, performs I/O, or spawns processes.

## Compatibility Window

- Module version `2.0.0` validates execution records from MAM runtime `1.0.0`
  and the contract version `1.0` defined by multilang-contracts.
- Required record fields are `language`, `status`, and `durationMs`; optional
  fields are additive and unknown extra fields are tolerated and listed in
  `unknownFields`.
- Language aliases accepted for normalization are documented in `ALIASES`;
  emitted records always use canonical language names.
- Failure category and code names match `contracts.classify_failure` and
  `codeblock-contract.normalize_error`; adding new categories is minor, while
  renaming existing ones is breaking.
- `check_serializable` accepts Python tuples as arrays and normalizes them to
  JSON arrays. BigInt and Symbol are modeled with marker classes matching the
  JavaScript value kinds rejected by the Node result collector.
- Serializability issue codes are stable: `NON_FINITE_NUMBER`,
  `BIGINT_UNSUPPORTED`, `SYMBOL_UNSUPPORTED`, `FUNCTION_UNSUPPORTED`,
  `CYCLE_DETECTED`, `INVALID_OBJECT_KEY`, `UNSUPPORTED_TYPE`,
  `MAX_DEPTH_EXCEEDED`, `UNENCODABLE_STRING`, and `SERIALIZATION_FAILED`.

## Breaking Change Policy

- Changing required fields, normalized record keys, or the null-normalization
  rules for empty streams and variables requires a major version bump.
- Rejecting values that were previously serializable, such as tuples or large
  integers, is a breaking change; accepting additional JSON-compatible values
  is minor.
- Renaming or removing failure categories, codes, or diagnostic codes breaks
  consumers and requires a major release.
- Changing `valid` / `allOk` semantics or the summary aggregate schema is
  breaking because CI gates depend on them.
- Adding new optional input fields, summary fields, or warning diagnostics is
  backward compatible within the same major version.

## Tests

```python
def test_check_serializable_accepts_json_values():
    value = {
        "text": "hello",
        "count": 3,
        "ratio": 1.5,
        "enabled": True,
        "nothing": None,
        "items": [1, (2, "three"), {"nested": ["ok"]}],
    }
    checked = check_serializable(value)
    assert checked["ok"] is True
    assert checked["valueType"] == "object"
    assert checked["issues"] == []
    assert checked["canonical"] is not None
    assert checked["bytes"] == len(checked["canonical"].encode("utf-8"))
    assert checked["canonical"].startswith('{"count":3,"enabled":true')
    assert checked["summary"]["serializable"] is True
    repeated = check_serializable(value)
    assert repeated == checked
    primitives = check_serializable("plain")
    assert primitives["ok"] is True
    assert primitives["canonical"] == '"plain"'
    assert check_serializable(None)["canonical"] == "null"
    assert check_serializable(True)["canonical"] == "true"
    assert check_serializable(7)["canonical"] == "7"


def test_check_serializable_rejects_unsupported_values():
    nan = check_serializable({"x": float("nan")})
    assert nan["ok"] is False
    assert nan["canonical"] is None
    assert nan["bytes"] is None
    assert nan["issueCodes"] == ["NON_FINITE_NUMBER"]
    assert nan["issues"][0]["path"] == "$.x"
    inf = check_serializable([float("inf"), float("-inf")])
    assert inf["issueCodes"] == ["NON_FINITE_NUMBER"]
    assert inf["issueCount"] == 2
    assert any("Infinity" in item["message"] for item in inf["issues"])
    assert any("-Infinity" in item["message"] for item in inf["issues"])
    bigint = check_serializable({"id": BigInt(123)})
    assert bigint["ok"] is False
    assert bigint["issueCodes"] == ["BIGINT_UNSUPPORTED"]
    symbol = check_serializable(Symbol("tag"))
    assert symbol["ok"] is False
    assert symbol["issueCodes"] == ["SYMBOL_UNSUPPORTED"]
    function = check_serializable({"cb": lambda x: x})
    assert function["ok"] is False
    assert function["issueCodes"] == ["FUNCTION_UNSUPPORTED"]
    builtin = check_serializable([len])
    assert builtin["issueCodes"] == ["FUNCTION_UNSUPPORTED"]
    keys = check_serializable({1: "x"})
    assert keys["ok"] is False
    assert keys["issueCodes"] == ["INVALID_OBJECT_KEY"]
    unsupported = check_serializable({"set": {1, 2}, "raw": b"bytes"})
    assert unsupported["ok"] is False
    assert unsupported["issueCodes"] == ["UNSUPPORTED_TYPE"]
    assert unsupported["issueCount"] == 2
    shared = [1, 2]
    shared_ok = check_serializable({"a": shared, "b": shared})
    assert shared_ok["ok"] is True
    cyclic: list[Any] = []
    cyclic.append(cyclic)
    cycle = check_serializable({"loop": cyclic})
    assert cycle["ok"] is False
    assert cycle["issueCodes"] == ["CYCLE_DETECTED"]
    deep = check_serializable([[[1]]], max_depth=2)
    assert deep["ok"] is False
    assert deep["issueCodes"] == ["MAX_DEPTH_EXCEEDED"]
    custom_path = check_serializable({"bad": float("nan")}, path="record.result")
    assert custom_path["issues"][0]["path"] == "record.result.bad"


def test_validate_result_normalizes_valid_records():
    record = {
        "language": "py",
        "status": "ok",
        "stdout": "  ready\n",
        "stderr": "   ",
        "result": {"total": 8, "labels": ["bug", "docs"]},
        "variables": {"result": {"total": 8}, "extra": [1, (2, 3)]},
        "durationMs": 12.0,
        "error": None,
        "outputTruncated": False,
        "x_trace": "kept-outside-record",
    }
    checked = validate_result(record)
    assert checked["ok"] is True
    normalized = checked["record"]
    assert normalized["language"] == "python"
    assert normalized["status"] == "ok"
    assert normalized["stdout"] == "ready"
    assert normalized["stderr"] is None
    assert normalized["result"] == {"total": 8, "labels": ["bug", "docs"]}
    assert normalized["variables"] == {
        "result": {"total": 8}, "extra": [1, [2, 3]],
    }
    assert normalized["durationMs"] == 12
    assert isinstance(normalized["durationMs"], int)
    assert normalized["error"] is None
    assert normalized["outputTruncated"] is False
    assert set(normalized) == {
        "language", "status", "stdout", "stderr", "result",
        "variables", "durationMs", "error", "outputTruncated",
    }
    assert checked["summary"]["unknownFields"] == ["x_trace"]
    assert checked["diagnostics"] == []
    assert record["stdout"] == "  ready\n"
    error_record = {
        "language": "js",
        "status": "error",
        "error": "  javascript execution timed out after 100ms  ",
        "durationMs": 100,
        "outputTruncated": True,
    }
    failed = validate_result(error_record)
    assert failed["ok"] is True
    assert failed["record"]["language"] == "javascript"
    assert failed["record"]["error"] == (
        "javascript execution timed out after 100ms"
    )
    assert failed["record"]["stdout"] is None
    assert failed["record"]["variables"] is None
    assert failed["record"]["outputTruncated"] is True


def test_validate_result_reports_contract_violations():
    base = {"language": "python", "status": "ok", "durationMs": 5}
    missing_error = validate_result({**base, "status": "error"})
    assert missing_error["ok"] is False
    assert "MISSING_ERROR" in [d["code"] for d in missing_error["diagnostics"]]
    unexpected = validate_result({**base, "error": "should not exist"})
    assert unexpected["ok"] is False
    assert "UNEXPECTED_ERROR" in [d["code"] for d in unexpected["diagnostics"]]
    missing_fields = validate_result({})
    codes = {d["code"] for d in missing_fields["diagnostics"]}
    assert {"MISSING_LANGUAGE", "MISSING_STATUS", "MISSING_DURATION"} <= codes
    not_mapping = validate_result(["bad"])
    assert not_mapping["ok"] is False
    assert not_mapping["record"] is None
    assert not_mapping["diagnostics"][0]["code"] == "INVALID_RECORD"
    bad_fields = validate_result({
        "language": "cobol", "status": "done", "durationMs": True,
        "stdout": 4, "stderr": [], "error": 9,
        "outputTruncated": "yes", "variables": ["not", "object"],
    })
    assert bad_fields["ok"] is False
    codes = {d["code"] for d in bad_fields["diagnostics"]}
    assert {"UNSUPPORTED_LANGUAGE", "INVALID_STATUS", "INVALID_DURATION",
            "INVALID_STDOUT", "INVALID_STDERR", "INVALID_ERROR",
            "INVALID_TRUNCATION_FLAG", "INVALID_VARIABLES"} <= codes
    negative = validate_result({**base, "durationMs": -1})
    assert negative["ok"] is False
    assert negative["diagnostics"][0]["code"] == "INVALID_DURATION"
    nan_duration = validate_result({**base, "durationMs": float("nan")})
    assert nan_duration["ok"] is False
    assert nan_duration["diagnostics"][0]["code"] == "INVALID_DURATION"
    non_finite = validate_result({**base, "result": {"x": float("nan")}})
    assert non_finite["ok"] is False
    issue = non_finite["diagnostics"][0]
    assert issue["code"] == "NON_FINITE_NUMBER"
    assert issue["field"] == "result"
    assert issue["path"] == "$.result.x"
    assert non_finite["record"]["result"] is None
    json.dumps(non_finite)
    bad_variables = validate_result({
        **base, "variables": {"fn": lambda: None, "n": BigInt(1)},
    })
    assert bad_variables["ok"] is False
    codes = {d["code"] for d in bad_variables["diagnostics"]}
    assert {"FUNCTION_UNSUPPORTED", "BIGINT_UNSUPPORTED"} <= codes
    assert all(d["field"] == "variables" for d in bad_variables["diagnostics"])
    empty_vars = validate_result({**base, "variables": {}})
    assert empty_vars["ok"] is True
    assert empty_vars["record"]["variables"] is None
    kept_vars = validate_result(
        {**base, "variables": {}}, allow_empty_variables=True,
    )
    assert kept_vars["record"]["variables"] == {}
    truncation = validate_result({**base, "outputTruncated": True})
    assert truncation["ok"] is False
    assert "INCONSISTENT_TRUNCATION" in [
        d["code"] for d in truncation["diagnostics"]
    ]
```

```python
def _sample_records():
    return [
        {
            "language": "python", "status": "ok",
            "result": {"pythonTotal": 8, "normalizedLabels": ["bug", "docs"]},
            "variables": {"result": {"pythonTotal": 8}},
            "stdout": "python running", "stderr": None,
            "durationMs": 42, "error": None,
        },
        {
            "language": "javascript", "status": "ok",
            "result": {"labelCount": 2, "weightedTotal": 8},
            "stdout": 'javascript summary: {"labelCount":2}',
            "durationMs": 58,
        },
        {
            "language": "shell", "status": "error",
            "error": "shell execution timed out after 500ms",
            "stderr": "killed", "durationMs": 500, "outputTruncated": True,
        },
    ]


def test_summarize_executions_aggregates_records():
    summary = summarize_executions(_sample_records())
    assert summary["ok"] is True
    assert summary["total"] == 3
    assert summary["okCount"] == 2
    assert summary["errorCount"] == 1
    assert summary["invalidCount"] == 0
    assert summary["valid"] is True
    assert summary["allOk"] is False
    assert summary["empty"] is False
    assert summary["durationMs"] == 600
    assert summary["languages"] == ["python", "javascript", "shell"]
    assert summary["byLanguage"] == {
        "javascript": {"total": 1, "ok": 1, "error": 0, "invalid": 0,
                       "durationMs": 58},
        "python": {"total": 1, "ok": 1, "error": 0, "invalid": 0,
                   "durationMs": 42},
        "shell": {"total": 1, "ok": 0, "error": 1, "invalid": 0,
                  "durationMs": 500},
    }
    assert len(summary["failures"]) == 1
    assert summary["failures"][0]["category"] == "timeout"
    assert summary["failures"][0]["code"] == "TIMEOUT"
    assert summary["records"] is None
    with_records = summarize_executions(
        _sample_records(), include_records=True,
    )
    assert len(with_records["records"]) == 3
    assert with_records["records"][0]["language"] == "python"
    assert with_records["records"][0]["durationMs"] == 42
    assert with_records["records"][2]["error"] == (
        "shell execution timed out after 500ms"
    )
    assert summarize_executions(_sample_records()) == summary
    container = {"executions": _sample_records()}
    assert summarize_executions(container)["summary"] == summary["summary"]
    all_ok = summarize_executions(_sample_records()[:2])
    assert all_ok["allOk"] is True
    assert all_ok["errorCount"] == 0
    assert summarize_executions([])["summary"] == {
        "total": 0, "ok": 0, "error": 0, "invalid": 0,
        "valid": True, "allOk": False, "empty": True,
        "durationMs": 0, "languages": 0, "failures": 0,
        "errors": 0, "warnings": 0,
    }


def test_summarize_executions_handles_invalid_records():
    records = [
        {"language": "python", "status": "ok", "durationMs": 10},
        {
            "language": "python", "status": "ok", "durationMs": 5,
            "result": {"value": float("nan")},
        },
        {"language": "go", "status": "error", "durationMs": 20},
        "not-a-record",
    ]
    summary = summarize_executions(records)
    assert summary["ok"] is False
    assert summary["valid"] is False
    assert summary["allOk"] is False
    assert summary["total"] == 4
    assert summary["okCount"] == 1
    assert summary["errorCount"] == 0
    assert summary["invalidCount"] == 3
    assert summary["okCount"] + summary["errorCount"] + summary["invalidCount"] == 4
    assert summary["durationMs"] == 35
    assert summary["byLanguage"]["python"]["invalid"] == 1
    assert summary["byLanguage"]["python"]["total"] == 2
    assert summary["byLanguage"]["python"]["ok"] == 1
    assert summary["byLanguage"]["go"]["invalid"] == 1
    assert summary["byLanguage"]["go"]["error"] == 0
    assert summary["byLanguage"]["unknown"]["invalid"] == 1
    codes = {item["code"] for item in summary["diagnostics"]}
    assert {"NON_FINITE_NUMBER", "MISSING_ERROR", "INVALID_RECORD"} <= codes
    assert all("index" in item for item in summary["diagnostics"])
    json.dumps(summary)
    invalid_container = summarize_executions("bad")
    assert invalid_container["ok"] is False
    assert invalid_container["total"] == 0
    assert invalid_container["diagnostics"][0]["code"] == "INVALID_EXECUTIONS"
    invalid_object = summarize_executions({"executions": "nope"})
    assert invalid_object["ok"] is False
    assert invalid_object["diagnostics"][0]["code"] == "INVALID_EXECUTIONS"


def test_report_failures_taxonomy_and_aggregates():
    records = [
        {"language": "python", "status": "ok", "durationMs": 4},
        {
            "language": "python", "status": "error",
            "error": "python execution timed out after 100ms",
            "durationMs": 100,
        },
        {
            "language": "javascript", "status": "error",
            "error": "javascript runtime not found (tried node)",
            "durationMs": 0,
        },
        {
            "language": "go", "status": "error",
            "error": "go output exceeded 1048576 bytes",
            "durationMs": 2, "outputTruncated": True,
        },
        {
            "language": "shell", "status": "error",
            "error": "invalid result marker: expected a JSON object",
            "durationMs": 1,
        },
        {
            "language": "typescript", "status": "error",
            "error": "This Node.js runtime does not support TypeScript type stripping",
            "durationMs": 1,
        },
        {
            "language": "rust", "status": "error",
            "error": "rust compiler exited with code 1",
            "durationMs": 3,
        },
        {
            "language": "powershell", "status": "error",
            "error": "pwsh exited with code 2",
            "durationMs": 1,
        },
        {
            "language": "python", "status": "error",
            "error": "Traceback (most recent call last):\nAssertionError: bad",
            "durationMs": 5,
        },
        {
            "language": "python", "status": "error",
            "error": "Traceback (most recent call last):\nValueError: bad",
            "durationMs": 5,
        },
        {
            "language": "python", "status": "ok", "durationMs": 4,
            "result": {"bad": Symbol("x")},
        },
        {
            "language": "python", "status": "error", "durationMs": 4,
        },
    ]
    report = report_failures(records)
    assert report["ok"] is False
    assert report["total"] == 12
    assert report["failedCount"] == 11
    assert report["succeededCount"] == 1
    categories = {item["index"]: item["category"] for item in report["failures"]}
    assert categories[1] == "timeout"
    assert categories[2] == "missing_runtime"
    assert categories[3] == "output_overflow"
    assert categories[4] == "invalid_result_marker"
    assert categories[5] == "runtime_incompatible"
    assert categories[6] == "compile_error"
    assert categories[7] == "nonzero_exit"
    assert categories[8] == "assertion_failure"
    assert categories[9] == "language_exception"
    assert categories[10] == "serialization_error"
    assert categories[11] == "contract_violation"
    assert [item["index"] for item in report["failures"]] == list(range(1, 12))
    timeout_entry = report["failures"][0]
    assert timeout_entry["retryable"] is True
    assert timeout_entry["code"] == "TIMEOUT"
    assert timeout_entry["fatal"] is True
    assert timeout_entry["validationErrors"] == []
    missing_runtime = report["failures"][1]
    assert missing_runtime["retryable"] is True
    assert missing_runtime["code"] == "RUNTIME_NOT_FOUND"
    overflow = report["failures"][2]
    assert overflow["retryable"] is False
    assert overflow["code"] == "OUTPUT_OVERFLOW"
    serialization = report["failures"][9]
    assert "SYMBOL_UNSUPPORTED" in serialization["validationErrors"]
    assert serialization["error"].startswith("contract violation: serialization error")
    contract = report["failures"][10]
    assert contract["code"] == "CONTRACT_VIOLATION"
    assert "MISSING_ERROR" in contract["validationErrors"]
    assert report["byCategory"] == {
        "assertion_failure": 1,
        "compile_error": 1,
        "contract_violation": 1,
        "invalid_result_marker": 1,
        "language_exception": 1,
        "missing_runtime": 1,
        "nonzero_exit": 1,
        "output_overflow": 1,
        "runtime_incompatible": 1,
        "serialization_error": 1,
        "timeout": 1,
    }
    assert report["languages"] == [
        "go", "javascript", "powershell", "python", "rust", "shell",
        "typescript",
    ]
    assert report["summary"]["failed"] == 11
    assert report["summary"]["categories"] == 11
    assert any(
        item["code"] == "SYMBOL_UNSUPPORTED" and item["index"] == 10
        for item in report["diagnostics"]
    )
    json.dumps(report)
    clean = report_failures(records[:1])
    assert clean["ok"] is True
    assert clean["failedCount"] == 0
    assert clean["byCategory"] == {}
    assert clean["failures"] == []
    empty = report_failures([])
    assert empty["ok"] is True
    assert empty["failedCount"] == 0
    invalid = report_failures("bad")
    assert invalid["ok"] is False
    assert invalid["diagnostics"][0]["code"] == "INVALID_EXECUTIONS"
    assert report_failures({"executions": records[:2]})["failedCount"] == 1
    assert report_failures(records) == report


_RESULT_TEST_FUNCTIONS = [
    test_check_serializable_accepts_json_values,
    test_check_serializable_rejects_unsupported_values,
    test_validate_result_normalizes_valid_records,
    test_validate_result_reports_contract_violations,
    test_summarize_executions_aggregates_records,
    test_summarize_executions_handles_invalid_records,
    test_report_failures_taxonomy_and_aggregates,
]

for _result_test in _RESULT_TEST_FUNCTIONS:
    _result_test()
print(f"PASS: {len(_RESULT_TEST_FUNCTIONS)} result validator tests")
```

## Examples

### Check Serializability of a Mixed Result

```python
valid = check_serializable({"total": 8, "labels": ["bug", "docs"]})
print(valid["ok"], valid["canonical"], valid["bytes"])
invalid = check_serializable({"total": BigInt(8), "values": [1, float("nan")]})
print(invalid["ok"], invalid["issueCodes"])
```

### Validate and Normalize One Execution Record

```python
checked = validate_result({
    "language": "ts",
    "status": "ok",
    "stdout": "  compiled and ran\n",
    "result": {"labelCount": 2},
    "durationMs": 58.0,
})
print(checked["ok"], checked["record"]["language"])
print(checked["record"]["durationMs"], checked["record"]["stdout"])
```

### Summarize a Run and Report Failures

```python
records = [
    {"language": "python", "status": "ok", "durationMs": 12,
     "result": {"pythonTotal": 8}},
    {"language": "javascript", "status": "error", "durationMs": 100,
     "error": "javascript execution timed out after 100ms"},
    {"language": "shell", "status": "error", "durationMs": 3,
     "error": "shell output exceeded 1048576 bytes"},
]
summary = summarize_executions(records)
failures = report_failures(records)
print(summary["total"], summary["okCount"], summary["errorCount"])
print(failures["byCategory"])
print([item["code"] for item in failures["failures"]])
```

## Conformance

- [ ] Frontmatter preserves id `multilang-result-validator`, name
  `Execution Result Validator Module`, version `2.0.0`, type `module`, author
  `MAM Team`, license `MIT`, runtime `python >=3.12`, tags
  `example`/`multilang`/`validation`, empty dependencies, capabilities
  `validate_result`, `check_serializable`, `summarize_executions`,
  `report_failures`, and filesystem read permission.
- [ ] `check_serializable` accepts all pure JSON shapes, returns canonical
  sorted-key JSON and UTF-8 byte length, and rejects NaN, Infinity, BigInt,
  Symbol, callables, cycles, non-string keys, unsupported types, and depth
  overflow with structured issue codes.
- [ ] `validate_result` normalizes language aliases, trims streams, normalizes
  integral durations, enforces status/error and truncation consistency,
  validates serializability of result and variables, replaces invalid values
  with null, and lists unknown extra fields.
- [ ] `summarize_executions` accepts arrays and `executions` containers,
  aggregates counts, durations, language buckets, diagnostics, failures, and
  exposes `valid`, `allOk`, and `empty` flags.
- [ ] `report_failures` classifies all documented failure families, separates
  runtime errors from contract violations, preserves input order, and
  aggregates counts by category and language.
- [ ] Every envelope is pure JSON and deterministic, and inputs are never
  mutated.
- [ ] All Python tests pass when Python fences under `## Python` and `## Tests`
  execute in document order and print `PASS`.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Record is not an object | `INVALID_RECORD` | Pass an execution record mapping |
| Language missing or unsupported | `MISSING_LANGUAGE`, `UNSUPPORTED_LANGUAGE` | Use a canonical language or alias |
| Status missing or invalid | `MISSING_STATUS`, `INVALID_STATUS` | Use `ok` or `error` |
| Duration missing or invalid | `MISSING_DURATION`, `INVALID_DURATION` | Provide a finite non-negative number |
| Status is error without a message | `MISSING_ERROR` | Set a non-empty error string |
| Status is ok with an error message | `UNEXPECTED_ERROR` | Remove the error field for successful records |
| Truncation flag on a successful record | `INCONSISTENT_TRUNCATION` | Truncation must produce status error |
| Result or variables contain NaN | `NON_FINITE_NUMBER` | Return finite numbers or null |
| Result contains a BigInt or Symbol | `BIGINT_UNSUPPORTED`, `SYMBOL_UNSUPPORTED` | Convert to JSON strings or numbers |
| Result contains a function | `FUNCTION_UNSUPPORTED` | Return plain data only |
| Variables is not an object | `INVALID_VARIABLES` | Use an object with string keys |
| Executions container is invalid | `INVALID_EXECUTIONS` | Pass an array or `{executions: [...]}` |
| Failure has no runtime message | `CONTRACT_VIOLATION` | Fix the record or error field |

## Quick Reference

| Task | Function |
|------|----------|
| Check strict JSON serializability | `check_serializable(value, path="$", max_depth=64)` |
| Validate one execution record | `validate_result(record, allow_empty_variables=False)` |
| Aggregate execution records | `summarize_executions(executions, include_records=False)` |
| Report and classify failures | `report_failures(executions)` |
| Canonical languages | `VALID_LANGUAGES` |
| Language aliases | `ALIASES` |
| Normalized record fields | `KNOWN_FIELDS` |
| JavaScript value markers | `BigInt`, `Symbol` |
| Serialization issue codes | `SERIALIZATION_CODES` |
| Diagnostic model | `Diagnostic` |

## Related Modules

- [Multilang Contracts](./contracts.mam) defines the authoritative marker
  protocol, execution record shape, output report shape, and failure taxonomy.
- [Code Block Execution Contract](./codeblock-contract.mam) parses runtime
  output into the records validated here.
- [Code Block Hardening Policy](./sandbox-policy.mam) produces redacted audit
  summaries from records without exposing raw arguments or environment values.
- [Runtime Matrix Module](./runtime-matrix.mam) selects runtimes whose
  formatted errors populate the failure taxonomy used here.
- [Multilang Demo](../system.mam) returns the Python and JavaScript execution
  records summarized by this module.
- [Multilang README](../README.md) shows the expected `output.execution` and
  `output.executions` JSON output.

## References

- [Code Blocks Guide](../../../../docs/guides/codeblocks.md)
- [Multilang Demo System](../system.mam)
- [Code Block Runtime Implementation](../../../../cli/src/commands/codeblock-runtime.ts)
- [Multilang Contracts](./contracts.mam)
- [MAM Specification](../../../../spec/SPEC.md)
- [Multilang README](../README.md)
