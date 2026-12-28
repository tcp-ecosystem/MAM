---
# MAM Metadata
id: multilang-contracts
name: Multilang Contracts
version: 1.0.0
type: module

author: MAM Team

description: >
  Authoritative execution agreement for MAM multilang code blocks: validates
  result envelopes, describes invocation plans, classifies runtime failures,
  and checks execution records and output shapes deterministically.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - multilang
  - contracts

dependencies: []

capabilities:
  - validate_envelope
  - describe_invocation
  - classify_failure
  - check_contract

permissions:
  filesystem:
    - read
---

# Multilang Contracts

The execution model is process-oriented: each language family is collected
from the `.mam` document, combined in a fixed phase order, executed in its own
subprocess, and normalized into one execution record. This module states that
agreement in executable form so tooling, tests, and documentation share one
source of truth.

## Purpose

Define the input, block collection, result, isolation, failure, and output
shape contract used by the Multilang Demo and its companion contracts. Every
function in this module is a pure, deterministic decision procedure over
in-memory values: it performs no subprocess execution, no network access, and
no filesystem reads or writes.

The contract is deliberately stricter than any single executor convenience.
It describes what a conforming run must produce, names the diagnostics that
explain a violation, and keeps result envelopes JSON-compatible so callers can
serialize diagnostics without a custom encoder.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| envelope | object | Conditional | Decoded `__MAM_RESULT__` payload for `validate_envelope` |
| descriptors | array or object | Conditional | Block descriptors with `section` and `fence` or `language` keys |
| subject | string or object | Conditional | Error text or execution record for failure classification |
| record | object | Conditional | Execution record or output report checked by `check_contract` |
| kind | string | No | Contract subject kind: `execution`, `output`, or `invocation` |
| mode | string | No | Envelope mode: `marker` (default) or `value` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when no error-severity diagnostic was produced |
| result | any | Validated result value, or null when validation failed |
| variables | object | Validated variables mapping, or null when absent or empty |
| plan | array | Ordered invocation groups for `describe_invocation` |
| category | string | Normalized failure family returned by `classify_failure` |
| code | string | Stable diagnostic or failure code |
| diagnostics | array | Structured diagnostics with code, severity, message, and path |
| summary | object | Deterministic counts derived from the checked subject |

## Capabilities

### validate_envelope

Validate a decoded result envelope against the marker protocol. In `marker`
mode the payload must be an object whose `result` and optional `variables`
values are JSON-compatible. In `value` mode any JSON-compatible value is
accepted as the result. Non-finite numbers, functions, symbols, non-string
object keys, and cyclic or overly deep structures are rejected.

### describe_invocation

Turn a flat list of code-block descriptors into a deterministic invocation
plan. Same-language implementation, test, and example blocks are grouped into
one process per language family, phases run implementation then tests then
examples, and groups are emitted in adapter order rather than document order.
Data fences and blocks outside executable sections are reported as ignored.

### classify_failure

Map a runtime error message or failed execution record onto a stable failure
taxonomy: missing runtime, timeout, output overflow, invalid result marker,
serialization error, compile error, assertion failure, language exception,
nonzero exit, or unknown failure. The result carries a category, code,
language, retryability flag, and fatal flag for uniform reporting.

### check_contract

Check a complete execution record, an `output.execution` /
`output.executions` report, or an invocation description. The checker verifies
required fields, value types, status and error consistency, JSON
serializability of results and variables, execution order, adapter uniqueness,
and synchronization between the first execution and the executions list.

## Rules

- `## Python` and `## JavaScript` / `## TypeScript` blocks receive the parsed
  input object as `INPUTS`; Python blocks share one module namespace per run.
- Same-language implementation, test, and example blocks are combined into one
  process per language family, in implementation, tests, examples order.
- Different language families run in separate processes; variables never cross
  a runtime boundary.
- Python results come from `result`, `output`, `findings`, `response`, `report`,
  or `verdict`; otherwise a single new example variable is used.
- Node results come from the same named variables or `module.exports`;
  functions and symbols are omitted from collected variables.
- Results and variables are JSON values. Non-finite numbers, `BigInt`,
  functions, symbols, cycles, and non-string object keys are rejected.
- Structured non-Python languages print a JSON value or a line that starts with
  `__MAM_RESULT__` followed by `{"result": ..., "variables": {...}}`.
- The marker line is the last line of stdout that starts with
  `__MAM_RESULT__`; that line is removed from captured stdout.
- stdout and stderr remain separate streams in every execution record.
- A nonzero exit, timeout, output overflow, invalid marker, or exception makes
  the execution fail and adds an error to the top-level run errors.
- Execution groups are reported in adapter order: Python, JavaScript or
  TypeScript, Shell, PowerShell, Go, Rust.
- `output.execution` is the first execution and equals `output.executions[0]`
  when both fields are present.
- Each execution record carries `language`, `status`, `durationMs`, and an
  `error` string whenever `status` is `error`.
- All reference functions are offline and deterministic; no clock or
  randomness enters an envelope.

## Workflow

```mermaid
flowchart TD
    A[Module sections] --> B[describe_invocation]
    B --> C[Group blocks by adapter family]
    C --> D{Implementation block present}
    D -->|no| E[Skip tests and examples]
    D -->|yes| F[Plan implementation tests examples]
    F --> G[Execute separate processes]
    G --> H[Parse marker and normalize]
    H --> I{Execution ok}
    I -->|yes| J[validate_envelope and check_contract]
    I -->|no| K[classify_failure]
    J --> L[Normalized output report]
    K --> L
    L --> M[Conformance decision]
```

## Python

### Constants and Diagnostics

```python
"""Authoritative code-block execution contract helpers."""
from dataclasses import dataclass
import json
import math
import re
from typing import Any, Mapping, Sequence

RESULT_MARKER = "__MAM_RESULT__"
MAX_OUTPUT_BYTES = 1_048_576
DEFAULT_TIMEOUT_MS = 30_000
MAX_TIMEOUT_MS = 300_000
CONTRACT_VERSION = "1.0"
CANONICAL_LANGUAGES = (
    "python", "javascript", "typescript", "shell",
    "powershell", "go", "rust",
)
ADAPTER_ORDER = ("python", "javascript", "shell", "powershell", "go", "rust")
ADAPTER_FAMILIES = ("python", "node", "shell", "powershell", "go", "rust")
RESULT_NAMES = ("result", "output", "findings", "response", "report", "verdict")
SECTION_FAMILIES = {
    "python": "python", "py": "python",
    "javascript": "node", "typescript": "node", "js": "node", "ts": "node",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
FENCE_FAMILIES = dict(SECTION_FAMILIES)
FAMILY_LANGUAGE = {
    "python": "python", "node": "javascript", "shell": "shell",
    "powershell": "powershell", "go": "go", "rust": "rust",
}
PHASE_SECTIONS = {"tests": "tests", "examples": "examples"}
MARKER_PATTERN = re.compile(r"^invalid result marker:")
LANGUAGE_PREFIX = re.compile(r"^([a-z]+)\s+")


@dataclass(frozen=True)
class Diagnostic:
    """Structured contract diagnostic with a deterministic JSON projection."""

    code: str
    message: str
    severity: str = "error"
    field: str | None = None
    path: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return a JSON-compatible diagnostic dictionary."""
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
    """Create a diagnostic without mutating shared state."""
    return Diagnostic(code=code, message=message, severity=severity,
                      field=field, path=path)


def _diagnostics(items: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    """Serialize diagnostics in discovery order."""
    return [item.as_dict() for item in items]


def _normalize(value: Any) -> str:
    """Normalize a section or fence label for lookup."""
    return str(value or "").strip().lower()
```

### JSON Serializability and Envelope Validation

```python
def _json_problem(
    value: Any,
    path: str = "$",
    active: set[int] | None = None,
    depth: int = 0,
    max_depth: int = 64,
) -> tuple[str, str] | None:
    """Return the first JSON-compatibility problem at or below value."""
    if depth > max_depth:
        return ("MAX_DEPTH_EXCEEDED", f"value exceeds maximum depth {max_depth}")
    if value is None or isinstance(value, (bool, str)):
        return None
    if isinstance(value, int):
        return None
    if isinstance(value, float):
        if math.isnan(value):
            return ("NON_FINITE_NUMBER", f"{path} contains NaN")
        if math.isinf(value):
            label = "Infinity" if value > 0 else "-Infinity"
            return ("NON_FINITE_NUMBER", f"{path} contains {label}")
        return None
    if callable(value):
        name = getattr(value, "__name__", type(value).__name__)
        return ("FUNCTION_UNSUPPORTED", f"{path} contains callable {name}")
    if isinstance(value, (list, tuple)):
        seen = active if active is not None else set()
        marker = id(value)
        if marker in seen:
            return ("CYCLE_DETECTED", f"{path} contains a circular reference")
        seen.add(marker)
        try:
            for index, item in enumerate(value):
                problem = _json_problem(
                    item, f"{path}[{index}]", seen, depth + 1, max_depth,
                )
                if problem is not None:
                    return problem
        finally:
            seen.remove(marker)
        return None
    if isinstance(value, Mapping):
        seen = active if active is not None else set()
        marker = id(value)
        if marker in seen:
            return ("CYCLE_DETECTED", f"{path} contains a circular reference")
        keys = list(value.keys())
        for key in keys:
            if not isinstance(key, str):
                return (
                    "INVALID_OBJECT_KEY",
                    f"{path} has non-string key of type {type(key).__name__}",
                )
        seen.add(marker)
        try:
            for key in sorted(keys):
                problem = _json_problem(
                    value[key], f"{path}.{key}", seen, depth + 1, max_depth,
                )
                if problem is not None:
                    return problem
        finally:
            seen.remove(marker)
        return None
    return (
        "UNSUPPORTED_TYPE",
        f"{path} contains unsupported type {type(value).__name__}",
    )


def _reject_constant(token: str) -> Any:
    """Reject NaN and Infinity tokens while decoding marker JSON."""
    raise ValueError(f"non-finite number token {token}")


def validate_envelope(
    envelope: Any,
    *,
    mode: str = "marker",
    max_depth: int = 64,
) -> dict[str, Any]:
    """Validate a decoded result envelope or plain result value.

    In marker mode the envelope must be a mapping. Its result field is checked
    for JSON compatibility, and a present variables field must be a mapping
    whose values are JSON-compatible. Empty variables are normalized to null.
    In value mode any JSON-compatible value is accepted as the result.
    """
    diagnostics: list[Diagnostic] = []
    if mode not in ("marker", "value"):
        diagnostics.append(_diag(
            "UNSUPPORTED_MODE",
            f"unsupported envelope mode: {mode}",
            field="mode",
        ))
        return {
            "ok": False, "mode": mode, "result": None, "variables": None,
            "diagnostics": _diagnostics(diagnostics),
            "summary": {"diagnosticCount": len(diagnostics), "errors": 1},
        }
    if mode == "value":
        problem = _json_problem(envelope, "$", None, 0, max_depth)
        if problem is not None:
            code, message = problem
            diagnostics.append(_diag(code, message, field="result", path="$"))
        ok = not diagnostics
        return {
            "ok": ok,
            "mode": mode,
            "result": envelope if ok else None,
            "variables": None,
            "diagnostics": _diagnostics(diagnostics),
            "summary": {"diagnosticCount": len(diagnostics),
                        "errors": len(diagnostics)},
        }
    if not isinstance(envelope, Mapping):
        diagnostics.append(_diag(
            "INVALID_ENVELOPE",
            "result envelope must be a JSON object",
            field="envelope",
            path="$",
        ))
        return {
            "ok": False, "mode": mode, "result": None, "variables": None,
            "diagnostics": _diagnostics(diagnostics),
            "summary": {"diagnosticCount": 1, "errors": 1},
        }
    result_value = envelope.get("result")
    problem = _json_problem(result_value, "$.result", None, 0, max_depth)
    if problem is not None:
        code, message = problem
        diagnostics.append(_diag(code, message, field="result", path="$.result"))
    variables_value: dict[str, Any] | None = None
    if "variables" in envelope and envelope["variables"] is not None:
        raw_variables = envelope["variables"]
        if not isinstance(raw_variables, Mapping):
            diagnostics.append(_diag(
                "INVALID_VARIABLES",
                "envelope variables must be a JSON object",
                field="variables",
                path="$.variables",
            ))
        elif len(raw_variables) == 0:
            variables_value = None
        else:
            problem = _json_problem(
                raw_variables, "$.variables", None, 0, max_depth,
            )
            if problem is not None:
                code, message = problem
                diagnostics.append(_diag(
                    code, message, field="variables", path="$.variables",
                ))
            else:
                variables_value = {
                    key: raw_variables[key] for key in sorted(raw_variables)
                }
    ok = not any(item.severity == "error" for item in diagnostics)
    return {
        "ok": ok,
        "mode": mode,
        "result": result_value if ok else None,
        "variables": variables_value if ok else None,
        "diagnostics": _diagnostics(diagnostics),
        "summary": {
            "diagnosticCount": len(diagnostics),
            "errors": sum(1 for item in diagnostics if item.severity == "error"),
        },
    }
```

### Result Marker Protocol

```python
def parse_result_marker(stdout: str) -> dict[str, Any]:
    """Parse the last __MAM_RESULT__ line from captured stdout.

    The marker line is removed from the returned stdout, matching the runtime
    behavior. Invalid JSON, non-object envelopes, and non-finite tokens produce
    an error string prefixed with "invalid result marker:".
    """
    text = stdout if isinstance(stdout, str) else ""
    lines = re.split(r"\r?\n", text)
    marker_index: int | None = None
    for index in range(len(lines) - 1, -1, -1):
        if lines[index].startswith(RESULT_MARKER):
            marker_index = index
            break
    if marker_index is None:
        return {
            "found": False,
            "stdout": text.strip(),
            "result": None,
            "variables": None,
            "error": None,
        }
    line = lines[marker_index]
    payload_text = line[len(RESULT_MARKER):]
    remaining = lines[:marker_index] + lines[marker_index + 1:]
    captured = "\n".join(remaining).strip()
    try:
        payload = json.loads(payload_text, parse_constant=_reject_constant)
    except json.JSONDecodeError as error:
        detail = f"{error.msg} at line {error.lineno} column {error.colno}"
        return {
            "found": True,
            "stdout": captured,
            "result": None,
            "variables": None,
            "error": f"invalid result marker: {detail}",
        }
    except ValueError as error:
        return {
            "found": True,
            "stdout": captured,
            "result": None,
            "variables": None,
            "error": f"invalid result marker: {error}",
        }
    if not isinstance(payload, dict):
        return {
            "found": True,
            "stdout": captured,
            "result": None,
            "variables": None,
            "error": "invalid result marker: expected a JSON object",
        }
    checked = validate_envelope(payload, mode="marker")
    if not checked["ok"]:
        first = checked["diagnostics"][0]
        return {
            "found": True,
            "stdout": captured,
            "result": None,
            "variables": None,
            "error": f"invalid result marker: {first['message']}",
        }
    return {
        "found": True,
        "stdout": captured,
        "result": checked["result"],
        "variables": checked["variables"],
        "error": None,
    }
```

### Invocation Planning

```python
def _block_descriptors(descriptors: Any) -> list[dict[str, Any]]:
    """Normalize sequence or mapping input into block descriptor mappings."""
    if isinstance(descriptors, Mapping):
        blocks = descriptors.get("blocks")
        if isinstance(blocks, Sequence) and not isinstance(blocks, (str, bytes)):
            return [dict(item) for item in blocks if isinstance(item, Mapping)]
        normalized: list[dict[str, Any]] = []
        for section, fences in descriptors.items():
            if section == "blocks":
                continue
            if isinstance(fences, str):
                normalized.append({"section": section, "fence": fences})
            elif isinstance(fences, Sequence):
                for entry in fences:
                    if isinstance(entry, str):
                        normalized.append({"section": section, "fence": entry})
                    elif isinstance(entry, Mapping):
                        merged = {"section": section}
                        merged.update(entry)
                        normalized.append(merged)
        return normalized
    if isinstance(descriptors, Sequence) and not isinstance(descriptors, (str, bytes)):
        return [dict(item) for item in descriptors if isinstance(item, Mapping)]
    return []


def describe_invocation(descriptors: Any) -> dict[str, Any]:
    """Describe how a module's code blocks will be grouped and executed.

    Blocks are grouped by adapter family. Only blocks under executable
    implementation sections with matching fence languages trigger execution;
    same-language Tests and Examples blocks join that family's process.
    Groups are emitted in adapter order: Python, Node (JavaScript or
    TypeScript), Shell, PowerShell, Go, Rust.
    """
    entries = _block_descriptors(descriptors)
    diagnostics: list[Diagnostic] = []
    groups: dict[str, dict[str, list[dict[str, Any]]]] = {
        family: {"implementation": [], "tests": [], "examples": []}
        for family in ADAPTER_FAMILIES
    }
    ignored = 0
    for index, entry in enumerate(entries):
        section_label = _normalize(entry.get("section"))
        fence_label = _normalize(entry.get("fence", entry.get("language", entry.get("lang"))))
        section_family = SECTION_FAMILIES.get(section_label)
        phase = PHASE_SECTIONS.get(section_label)
        fence_family = FENCE_FAMILIES.get(fence_label)
        has_source = bool(str(entry.get("source", "")).strip())
        if section_family is None and phase is None:
            ignored += 1
            diagnostics.append(_diag(
                "BLOCK_OUTSIDE_EXECUTABLE_SECTION",
                f"block {index} in section '{section_label}' is not executed",
                "info",
                field=section_label or None,
                path=f"blocks[{index}]",
            ))
            continue
        if fence_family is None:
            ignored += 1
            diagnostics.append(_diag(
                "IGNORED_NON_EXECUTABLE_FENCE",
                f"block {index} fence '{fence_label}' is data or unknown and is not executed",
                "info",
                field=fence_label or None,
                path=f"blocks[{index}]",
            ))
            continue
        if phase is not None:
            groups[fence_family][phase].append({
                "index": index, "section": section_label,
                "fence": fence_label, "hasSource": has_source,
            })
            continue
        if section_family != fence_family:
            ignored += 1
            diagnostics.append(_diag(
                "FENCE_SECTION_MISMATCH",
                f"block {index} fence '{fence_label}' does not match section '{section_label}'",
                "warning",
                field=section_label,
                path=f"blocks[{index}]",
            ))
            continue
        groups[section_family]["implementation"].append({
            "index": index, "section": section_label,
            "fence": fence_label, "hasSource": has_source,
        })
    plan: list[dict[str, Any]] = []
    order = 0
    for family in ADAPTER_FAMILIES:
        bucket = groups[family]
        implementation = bucket["implementation"]
        tests = bucket["tests"]
        examples = bucket["examples"]
        if not implementation:
            if tests or examples:
                diagnostics.append(_diag(
                    "PHASE_WITHOUT_IMPLEMENTATION",
                    f"{family} has {len(tests)} test and {len(examples)} example blocks but no implementation block; they are not executed",
                    "warning",
                    field=family,
                ))
            continue
        order += 1
        all_units = implementation + tests + examples
        is_typescript = family == "node" and any(
            unit["fence"] in ("typescript", "ts") for unit in all_units
        )
        language = "typescript" if is_typescript else FAMILY_LANGUAGE[family]
        ordered_units: list[dict[str, Any]] = []
        for phase_name, units in (
            ("implementation", implementation),
            ("tests", tests),
            ("examples", examples),
        ):
            for unit in units:
                ordered_units.append({
                    "index": unit["index"],
                    "phase": phase_name,
                    "section": unit["section"],
                    "fence": unit["fence"],
                    "hasSource": unit["hasSource"],
                })
        plan.append({
            "order": order,
            "language": language,
            "adapterFamily": family,
            "blocks": len(implementation),
            "implementationBlocks": len(implementation),
            "testBlocks": len(tests),
            "exampleBlocks": len(examples),
            "units": ordered_units,
        })
    diagnostics_sorted = sorted(
        diagnostics,
        key=lambda item: (0 if item.severity == "error" else 1,
                          item.path or "", item.code),
    )
    errors = sum(1 for item in diagnostics_sorted if item.severity == "error")
    return {
        "ok": errors == 0,
        "contractVersion": CONTRACT_VERSION,
        "plan": plan,
        "executions": [
            {"language": item["language"], "blocks": item["blocks"]}
            for item in plan
        ],
        "diagnostics": _diagnostics(diagnostics_sorted),
        "resultProtocol": {
            "marker": RESULT_MARKER,
            "namedVariables": list(RESULT_NAMES),
            "maxOutputBytes": MAX_OUTPUT_BYTES,
            "defaultTimeoutMs": DEFAULT_TIMEOUT_MS,
        },
        "summary": {
            "descriptorCount": len(entries),
            "languages": [item["language"] for item in plan],
            "groups": len(plan),
            "implementationBlocks": sum(item["implementationBlocks"] for item in plan),
            "testBlocks": sum(item["testBlocks"] for item in plan),
            "exampleBlocks": sum(item["exampleBlocks"] for item in plan),
            "ignoredBlocks": ignored,
            "errors": errors,
            "warnings": sum(1 for item in diagnostics_sorted if item.severity == "warning"),
        },
    }
```

### Failure Classification and Contract Checking

```python
def _failure_language(message: str, explicit: str | None, record: Any) -> str | None:
    """Resolve the language named by an explicit argument, record, or message."""
    if explicit is not None:
        alias = _normalize(explicit)
        if alias in SECTION_FAMILIES and alias not in ("py", "js", "ts", "sh", "pwsh", "ps1", "golang", "rs"):
            return FAMILY_LANGUAGE.get(SECTION_FAMILIES[alias], alias)
        if alias in ("py",):
            return "python"
        if alias in ("js",):
            return "javascript"
        if alias in ("ts",):
            return "typescript"
        if alias in ("sh",):
            return "shell"
        if alias in ("pwsh", "ps1"):
            return "powershell"
        if alias == "golang":
            return "go"
        if alias == "rs":
            return "rust"
    if isinstance(record, Mapping):
        raw = _normalize(record.get("language"))
        if raw in CANONICAL_LANGUAGES:
            return raw
    match = LANGUAGE_PREFIX.match(message)
    if match and match.group(1) in CANONICAL_LANGUAGES:
        return match.group(1)
    return None


def classify_failure(
    subject: Any,
    *,
    language: str | None = None,
) -> dict[str, Any]:
    """Classify a runtime failure message or failed execution record.

    Returns a stable category, code, language, retryability and fatal flags,
    and the original diagnostic message. A successful record with no error
    yields category "none".
    """
    if isinstance(subject, Mapping):
        status = subject.get("status")
        raw_error = subject.get("error")
        record_language = subject.get("language")
        if status == "ok" and not raw_error:
            return {
                "category": "none", "code": "NONE",
                "language": _failure_language("", language, subject),
                "message": "", "retryable": False, "fatal": False,
                "phase": "execution",
            }
        if raw_error is None or str(raw_error).strip() == "":
            message = ""
        else:
            message = str(raw_error).strip()
        source_language = record_language if record_language is not None else language
        resolved_language = _failure_language(message, source_language, subject)
    else:
        message = str(subject or "").strip()
        resolved_language = _failure_language(message, language, None)
    lowered = message.lower()
    category = "unknown"
    code = "UNKNOWN_FAILURE"
    retryable = False
    phase = "execution"
    if not message:
        category, code = "unknown", "EMPTY_ERROR"
    elif lowered.startswith("invalid result marker:"):
        category, code = "invalid_result_marker", "INVALID_RESULT_MARKER"
    elif "output exceeded" in lowered or "output truncated" in lowered:
        category, code = "output_overflow", "OUTPUT_OVERFLOW"
    elif "compilation timed out" in lowered or "timed out after" in lowered or "timed out" in lowered:
        category, code, retryable = "timeout", "TIMEOUT", True
        if "compilation" in lowered:
            phase = "compilation"
    elif "runtime not found" in lowered:
        category, code, retryable = "missing_runtime", "RUNTIME_NOT_FOUND", True
    elif "failed to start" in lowered:
        category, code, retryable = "spawn_failure", "SPAWN_FAILURE", True
    elif any(token in lowered for token in (
        "non-finite number", "bigint", "result contains a function",
        "result contains a symbol", "circular structure",
        "not json-serializable", "non_finite_number", "bigint_unsupported",
        "symbol_unsupported", "function_unsupported", "unsupported_type",
    )):
        category, code = "serialization_error", "SERIALIZATION_ERROR"
    elif "compiler output exceeded" in lowered:
        category, code = "output_overflow", "COMPILER_OUTPUT_OVERFLOW"
        phase = "compilation"
    elif "does not support typescript" in lowered or "typescript runtime not available" in lowered:
        category, code, retryable = "runtime_incompatible", "TYPESCRIPT_UNSUPPORTED", True
    elif "compiler exited" in lowered or "compiler failed" in lowered or "compile error" in lowered:
        category, code, phase = "compile_error", "COMPILE_ERROR", "compilation"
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
        "language": resolved_language,
        "message": message,
        "retryable": retryable,
        "fatal": True,
        "phase": phase,
    }


def _check_execution_record(record: Any, path: str) -> list[Diagnostic]:
    """Validate one normalized execution record and return diagnostics."""
    found: list[Diagnostic] = []
    if not isinstance(record, Mapping):
        return [_diag("INVALID_RECORD", "execution record must be an object",
                      path=path)]
    lang = record.get("language")
    if not isinstance(lang, str) or lang not in CANONICAL_LANGUAGES:
        found.append(_diag(
            "INVALID_LANGUAGE",
            f"language must be one of {', '.join(CANONICAL_LANGUAGES)}",
            field="language", path=f"{path}.language",
        ))
    status = record.get("status")
    if status not in ("ok", "error"):
        found.append(_diag(
            "INVALID_STATUS", "status must be 'ok' or 'error'",
            field="status", path=f"{path}.status",
        ))
    for field_name in ("stdout", "stderr"):
        value = record.get(field_name)
        if value is not None and not isinstance(value, str):
            found.append(_diag(
                "INVALID_STREAM",
                f"{field_name} must be a string when present",
                field=field_name, path=f"{path}.{field_name}",
            ))
    duration = record.get("durationMs")
    if (
        isinstance(duration, bool)
        or not isinstance(duration, (int, float))
        or not math.isfinite(duration)
        or duration < 0
    ):
        found.append(_diag(
            "INVALID_DURATION",
            "durationMs must be a finite non-negative number",
            field="durationMs", path=f"{path}.durationMs",
        ))
    if "result" in record and record["result"] is not None:
        problem = _json_problem(record["result"], f"{path}.result")
        if problem is not None:
            code, message = problem
            found.append(_diag(code, message, field="result",
                               path=f"{path}.result"))
    if "variables" in record and record["variables"] is not None:
        variables = record["variables"]
        if not isinstance(variables, Mapping):
            found.append(_diag(
                "INVALID_VARIABLES", "variables must be an object when present",
                field="variables", path=f"{path}.variables",
            ))
        else:
            problem = _json_problem(variables, f"{path}.variables")
            if problem is not None:
                code, message = problem
                found.append(_diag(code, message, field="variables",
                                   path=f"{path}.variables"))
    error_value = record.get("error")
    if error_value is not None and not isinstance(error_value, str):
        found.append(_diag(
            "INVALID_ERROR", "error must be a string when present",
            field="error", path=f"{path}.error",
        ))
    if status == "error":
        if not isinstance(error_value, str) or not error_value.strip():
            found.append(_diag(
                "MISSING_ERROR",
                "error must be a non-empty string when status is 'error'",
                field="error", path=f"{path}.error",
            ))
    elif status == "ok":
        if isinstance(error_value, str) and error_value.strip():
            found.append(_diag(
                "UNEXPECTED_ERROR",
                "error must be absent or empty when status is 'ok'",
                field="error", path=f"{path}.error",
            ))
    truncated = record.get("outputTruncated")
    if truncated is not None and not isinstance(truncated, bool):
        found.append(_diag(
            "INVALID_TRUNCATION_FLAG",
            "outputTruncated must be a boolean when present",
            field="outputTruncated", path=f"{path}.outputTruncated",
        ))
    elif truncated is True and status != "error":
        found.append(_diag(
            "INCONSISTENT_TRUNCATION",
            "outputTruncated requires status 'error'",
            field="outputTruncated", path=f"{path}.outputTruncated",
        ))
    return found


def check_contract(subject: Any, *, kind: str = "execution") -> dict[str, Any]:
    """Check an execution record, output report, or invocation description.

    kind="execution" validates one record. kind="output" validates the
    output.execution and output.executions report shape, including adapter
    ordering and in-sync first execution. kind="invocation" validates the plan
    returned by describe_invocation.
    """
    diagnostics: list[Diagnostic] = []
    summary: dict[str, Any] = {}
    if kind == "execution":
        diagnostics.extend(_check_execution_record(subject, "$"))
        if isinstance(subject, Mapping):
            summary = {
                "records": 1,
                "okRecords": 1 if subject.get("status") == "ok" else 0,
                "errorRecords": 1 if subject.get("status") == "error" else 0,
                "languages": [subject.get("language")] if subject.get("language") else [],
            }
        else:
            summary = {"records": 0, "okRecords": 0, "errorRecords": 0,
                       "languages": []}
    elif kind == "output":
        if not isinstance(subject, Mapping):
            diagnostics.append(_diag(
                "INVALID_OUTPUT", "output report must be an object", path="$",
            ))
        else:
            executions = subject.get("executions")
            first = subject.get("execution")
            has_executions = executions is not None
            has_first = first is not None
            if not has_executions and not has_first:
                diagnostics.append(_diag(
                    "MISSING_EXECUTION",
                    "output must contain execution or executions",
                    field="execution", path="$",
                ))
            records: list[Any] = []
            if has_executions:
                if not isinstance(executions, list) or len(executions) == 0:
                    diagnostics.append(_diag(
                        "INVALID_EXECUTIONS",
                        "output.executions must be a non-empty array",
                        field="executions", path="$.executions",
                    ))
                else:
                    records = list(executions)
                    for index, record in enumerate(records):
                        diagnostics.extend(_check_execution_record(
                            record, f"$.executions[{index}]",
                        ))
            if has_first:
                diagnostics.extend(_check_execution_record(
                    first, "$.execution",
                ))
                if has_executions and isinstance(executions, list) and executions:
                    if first != executions[0]:
                        diagnostics.append(_diag(
                            "EXECUTION_OUT_OF_SYNC",
                            "output.execution must equal output.executions[0]",
                            field="execution", path="$.execution",
                        ))
            if not records and has_first:
                records = [first]
            order_index = {name: index for index, name in enumerate(ADAPTER_ORDER)}
            family_of = {name: ("javascript" if name == "typescript" else name)
                         for name in CANONICAL_LANGUAGES}
            previous = -1
            seen_families: set[str] = set()
            languages: list[str] = []
            for index, record in enumerate(records):
                if not isinstance(record, Mapping):
                    continue
                lang = record.get("language")
                if not isinstance(lang, str) or lang not in order_index:
                    continue
                family = family_of[lang]
                position = order_index[family]
                if position < previous:
                    diagnostics.append(_diag(
                        "EXECUTION_ORDER",
                        f"execution {index} ({lang}) is out of adapter order",
                        field="executions", path=f"$.executions[{index}]",
                    ))
                if family in seen_families:
                    diagnostics.append(_diag(
                        "DUPLICATE_ADAPTER_FAMILY",
                        f"adapter family '{family}' appears more than once",
                        field="executions", path=f"$.executions[{index}]",
                    ))
                seen_families.add(family)
                previous = max(previous, position)
                languages.append(lang)
            summary = {
                "records": len(records),
                "okRecords": sum(
                    1 for item in records
                    if isinstance(item, Mapping) and item.get("status") == "ok"
                ),
                "errorRecords": sum(
                    1 for item in records
                    if isinstance(item, Mapping) and item.get("status") == "error"
                ),
                "languages": languages,
            }
    elif kind == "invocation":
        if not isinstance(subject, Mapping) or not isinstance(subject.get("plan"), list):
            diagnostics.append(_diag(
                "INVALID_INVOCATION",
                "invocation description must be an object with a plan array",
                path="$",
            ))
        else:
            order_index = {name: index for index, name in enumerate(ADAPTER_ORDER)}
            previous = -1
            languages = []
            for index, entry in enumerate(subject["plan"]):
                if not isinstance(entry, Mapping):
                    diagnostics.append(_diag(
                        "INVALID_PLAN_ENTRY",
                        f"plan entry {index} must be an object",
                        path=f"$.plan[{index}]",
                    ))
                    continue
                lang = entry.get("language")
                if not isinstance(lang, str) or lang not in CANONICAL_LANGUAGES:
                    diagnostics.append(_diag(
                        "INVALID_LANGUAGE",
                        f"plan entry {index} has an unsupported language",
                        field="language", path=f"$.plan[{index}].language",
                    ))
                    continue
                family = "javascript" if lang == "typescript" else lang
                position = order_index[family]
                if position < previous:
                    diagnostics.append(_diag(
                        "EXECUTION_ORDER",
                        f"plan entry {index} ({lang}) is out of adapter order",
                        path=f"$.plan[{index}]",
                    ))
                previous = max(previous, position)
                blocks = entry.get("blocks")
                if isinstance(blocks, bool) or not isinstance(blocks, int) or blocks < 1:
                    diagnostics.append(_diag(
                        "INVALID_BLOCK_COUNT",
                        f"plan entry {index} blocks must be a positive integer",
                        field="blocks", path=f"$.plan[{index}].blocks",
                    ))
                languages.append(lang)
            summary = {"groups": len(subject["plan"]), "languages": languages}
    else:
        diagnostics.append(_diag(
            "UNSUPPORTED_KIND",
            f"unsupported contract kind: {kind}",
            field="kind",
        ))
        summary = {"records": 0, "groups": 0, "languages": []}
    errors = sum(1 for item in diagnostics if item.severity == "error")
    summary = dict(summary)
    summary["diagnosticCount"] = len(diagnostics)
    summary["errors"] = errors
    return {
        "ok": errors == 0,
        "kind": kind,
        "contractVersion": CONTRACT_VERSION,
        "diagnostics": _diagnostics(diagnostics),
        "summary": summary,
    }
```

## Guarantees

- Every public function returns a pure JSON-compatible envelope: dictionaries,
  lists, strings, finite numbers, booleans, and null only.
- `validate_envelope` accepts exactly the JSON value domain: null, boolean,
  finite number, string, array, and object with string keys.
- `parse_result_marker` selects the last marker line, strips that line from
  captured stdout, and rejects non-finite numeric tokens and non-object
  envelopes with an `invalid result marker:` error.
- `describe_invocation` produces a stable plan independent of insertion order
  in the document's section sequence: adapter order always wins, while blocks
  within each phase keep document order.
- `classify_failure` maps every documented runtime failure message to exactly
  one category and never raises for arbitrary input.
- `check_contract` never raises for arbitrary input; malformed subjects become
  structured error diagnostics instead of exceptions.
- All returned collections have deterministic ordering and repeated calls with
  equal inputs return equal envelopes.

## Compatibility Window

- Contract version `1.0` applies to MAM runtime `1.0.0` and the code-block
  executor in `cli/src/commands/codeblock-runtime.ts`.
- Supported languages are Python, JavaScript, TypeScript, Shell, PowerShell,
  Go, and Rust. Language aliases are accepted by runtime-matrix metadata, but
  execution records must report canonical language names.
- The marker token `__MAM_RESULT__`, the named result variables `result`,
  `output`, `findings`, `response`, `report`, and `verdict`, and the 1 MiB
  per-stream cap are stable within this major contract.
- `durationMs` is the only timing field in the normalized record; wall-clock
  timestamps are intentionally excluded so envelopes remain comparable across
  runs.
- Adding new diagnostic codes, optional fields, or extra ignored keys is
  backward compatible. Removing a field or changing a code's meaning is not.

## Breaking Change Policy

- Renaming the result marker, result variables, record fields, or diagnostic
  codes requires a major version bump of this module and coordinated updates
  to runtime-matrix, codeblock-contract, sandbox-policy, and result-validator.
- Changing adapter order, phase ordering, or the single-process-per-family rule
  is a breaking change even when all existing examples still pass.
- Tightening validation to reject previously accepted JSON values requires a
  major version bump; loosening validation is minor.
- Any change to the 1 MiB output cap or timeout bounds is owned by
  sandbox-policy and must be reflected here in the same release.
- Deprecations are announced one minor version before removal and keep emitting
  the old diagnostics until the next major version.

## Tests

```python
def test_constants_and_identity():
    assert RESULT_MARKER == "__MAM_RESULT__"
    assert MAX_OUTPUT_BYTES == 1_048_576
    assert DEFAULT_TIMEOUT_MS == 30_000
    assert ADAPTER_ORDER[0] == "python"
    assert ADAPTER_ORDER[-1] == "rust"
    assert RESULT_NAMES[0] == "result"
    assert len(CANONICAL_LANGUAGES) == 7


def test_validate_envelope_accepts_valid_payload():
    checked = validate_envelope({
        "result": {"total": 8, "labels": ["bug", "docs"]},
        "variables": {"alpha": 1, "beta": None},
    })
    assert checked["ok"] is True
    assert checked["result"] == {"total": 8, "labels": ["bug", "docs"]}
    assert list(checked["variables"]) == ["alpha", "beta"]
    assert checked["summary"]["errors"] == 0


def test_validate_envelope_normalizes_empty_variables():
    checked = validate_envelope({"result": [1, 2], "variables": {}})
    assert checked["ok"] is True
    assert checked["result"] == [1, 2]
    assert checked["variables"] is None
    no_result = validate_envelope({"variables": {"only": True}})
    assert no_result["ok"] is True
    assert no_result["result"] is None
    assert no_result["variables"] == {"only": True}


def test_validate_envelope_rejects_bad_shape():
    for bad in (None, [], "text", 4):
        checked = validate_envelope(bad)
        assert checked["ok"] is False
        assert checked["diagnostics"][0]["code"] == "INVALID_ENVELOPE"
        assert checked["result"] is None
    bad_variables = validate_envelope({"result": 1, "variables": ["x"]})
    assert bad_variables["ok"] is False
    assert bad_variables["diagnostics"][0]["code"] == "INVALID_VARIABLES"
    bad_mode = validate_envelope({"result": 1}, mode="other")
    assert bad_mode["ok"] is False
    assert bad_mode["diagnostics"][0]["code"] == "UNSUPPORTED_MODE"


def test_validate_envelope_rejects_non_json_values():
    nan = validate_envelope({"result": {"x": float("nan")}})
    assert nan["ok"] is False
    assert nan["diagnostics"][0]["code"] == "NON_FINITE_NUMBER"
    inf = validate_envelope({"result": [float("-inf")]})
    assert inf["ok"] is False
    assert "Infinity" in inf["diagnostics"][0]["message"]
    func = validate_envelope({"result": len})
    assert func["ok"] is False
    assert func["diagnostics"][0]["code"] == "FUNCTION_UNSUPPORTED"
    key = validate_envelope({"result": {1: "x"}})
    assert key["ok"] is False
    assert key["diagnostics"][0]["code"] == "INVALID_OBJECT_KEY"
    value_mode = validate_envelope({"plain": [1, 2]}, mode="value")
    assert value_mode["ok"] is True
    assert value_mode["result"] == {"plain": [1, 2]}
    cyclic: list[Any] = []
    cyclic.append(cyclic)
    cycle = validate_envelope({"result": cyclic})
    assert cycle["ok"] is False
    assert cycle["diagnostics"][0]["code"] == "CYCLE_DETECTED"


def test_parse_result_marker_protocol():
    stdout = 'log line\n__MAM_RESULT__{"result":{"n":2},"variables":{"result":{"n":2}}}'
    parsed = parse_result_marker(stdout)
    assert parsed["found"] is True
    assert parsed["error"] is None
    assert parsed["stdout"] == "log line"
    assert parsed["result"] == {"n": 2}
    assert parsed["variables"] == {"result": {"n": 2}}
    plain = parse_result_marker("just logs\n")
    assert plain["found"] is False
    assert plain["stdout"] == "just logs"
    assert plain["result"] is None
    empty_vars = parse_result_marker('__MAM_RESULT__{"result":3,"variables":{}}')
    assert empty_vars["variables"] is None
    assert empty_vars["result"] == 3


def test_parse_result_marker_rejects_invalid_payloads():
    broken = parse_result_marker("__MAM_RESULT__{not json")
    assert broken["error"].startswith("invalid result marker:")
    assert broken["result"] is None
    array = parse_result_marker("__MAM_RESULT__[1,2]")
    assert array["error"] == "invalid result marker: expected a JSON object"
    nan = parse_result_marker('__MAM_RESULT__{"result":NaN}')
    assert nan["error"].startswith("invalid result marker:")
    bad_vars = parse_result_marker('__MAM_RESULT__{"result":1,"variables":[1]}')
    assert bad_vars["error"].startswith("invalid result marker:")
```

```python
def test_describe_invocation_groups_and_orders():
    blocks = [
        {"section": "JavaScript", "fence": "javascript", "source": "x"},
        {"section": "Python", "fence": "python", "source": "a"},
        {"section": "Tests", "fence": "python", "source": "b"},
        {"section": "Examples", "fence": "py", "source": "c"},
        {"section": "Tests", "fence": "javascript", "source": "d"},
        {"section": "Examples", "fence": "javascript", "source": "e"},
        {"section": "Purpose", "fence": "python", "source": "ignored"},
        {"section": "Python", "fence": "json", "source": "{}"},
        {"section": "Python", "fence": "javascript", "source": "mismatch"},
    ]
    report = describe_invocation(blocks)
    assert report["ok"] is True
    assert [item["language"] for item in report["plan"]] == ["python", "javascript"]
    python_plan = report["plan"][0]
    assert python_plan["blocks"] == 1
    assert python_plan["testBlocks"] == 1
    assert python_plan["exampleBlocks"] == 1
    assert [unit["index"] for unit in python_plan["units"]] == [1, 2, 3]
    node_plan = report["plan"][1]
    assert [unit["phase"] for unit in node_plan["units"]] == [
        "implementation", "tests", "examples",
    ]
    assert node_plan["units"][0]["index"] == 0
    codes = {item["code"] for item in report["diagnostics"]}
    assert "BLOCK_OUTSIDE_EXECUTABLE_SECTION" in codes
    assert "IGNORED_NON_EXECUTABLE_FENCE" in codes
    assert "FENCE_SECTION_MISMATCH" in codes
    assert report["summary"]["ignoredBlocks"] == 3
    assert report["summary"]["languages"] == ["python", "javascript"]
    mapping_form = describe_invocation({"Python": ["python"], "Tests": ["py"]})
    assert mapping_form["plan"][0]["testBlocks"] == 1


def test_describe_invocation_typescript_and_orphans():
    blocks = [
        {"section": "TypeScript", "fence": "ts", "source": "const x: number = 1;"},
        {"section": "Tests", "fence": "javascript", "source": "// test"},
        {"section": "Tests", "fence": "go", "source": "// orphan"},
    ]
    report = describe_invocation(blocks)
    assert [item["language"] for item in report["plan"]] == ["typescript"]
    assert report["plan"][0]["implementationBlocks"] == 1
    assert report["plan"][0]["testBlocks"] == 1
    codes = [item["code"] for item in report["diagnostics"]]
    assert "PHASE_WITHOUT_IMPLEMENTATION" in codes
    assert report["ok"] is True
    empty = describe_invocation([])
    assert empty["plan"] == []
    assert empty["summary"]["groups"] == 0


def test_classify_failure_taxonomy():
    cases = [
        ("python runtime not found (python)", "missing_runtime", True),
        ("javascript execution timed out after 5000ms", "timeout", True),
        ("go output exceeded 1048576 bytes", "output_overflow", False),
        ("invalid result marker: expected a JSON object", "invalid_result_marker", False),
        ("result contains a BigInt; convert it to a JSON value first",
         "serialization_error", False),
        ("result contains a non-finite number", "serialization_error", False),
        ("Traceback (most recent call last):\nAssertionError: bad total",
         "assertion_failure", False),
        ("ReferenceError: missingName is not defined", "language_exception", False),
        ("shell exited with code 2", "nonzero_exit", False),
        ("rust compiler exited with code 1", "compile_error", False),
        ("This Node.js runtime does not support TypeScript type stripping",
         "runtime_incompatible", True),
    ]
    for message, expected_category, expected_retry in cases:
        result = classify_failure(message)
        assert result["category"] == expected_category, message
        assert result["retryable"] is expected_retry, message
        assert result["fatal"] is True
        assert result["code"]
    record = {
        "language": "python", "status": "error",
        "error": "python execution timed out after 100ms",
    }
    from_record = classify_failure(record)
    assert from_record["category"] == "timeout"
    assert from_record["language"] == "python"
    assert classify_failure({"language": "python", "status": "ok"})["category"] == "none"
    assert classify_failure("")["code"] == "EMPTY_ERROR"


def test_check_contract_execution_records():
    good = {
        "language": "python", "status": "ok", "stdout": "ready",
        "stderr": None, "result": {"total": 8},
        "variables": {"result": {"total": 8}}, "durationMs": 42,
    }
    checked = check_contract(good)
    assert checked["ok"] is True
    assert checked["kind"] == "execution"
    assert checked["summary"]["okRecords"] == 1
    failure = {
        "language": "javascript", "status": "error",
        "error": "javascript execution timed out after 100ms",
        "durationMs": 100, "stderr": "killed",
    }
    failed = check_contract(failure)
    assert failed["ok"] is True
    assert failed["summary"]["errorRecords"] == 1
    missing_error = {"language": "go", "status": "error", "durationMs": 1}
    missing = check_contract(missing_error)
    assert missing["ok"] is False
    assert "MISSING_ERROR" in [d["code"] for d in missing["diagnostics"]]
    bad = {
        "language": "cobol", "status": "done", "durationMs": -1,
        "result": float("nan"), "error": "boom",
    }
    rejected = check_contract(bad)
    codes = {d["code"] for d in rejected["diagnostics"]}
    assert rejected["ok"] is False
    assert {"INVALID_LANGUAGE", "INVALID_STATUS", "INVALID_DURATION",
            "NON_FINITE_NUMBER"} <= codes
    truncated_ok = {
        "language": "python", "status": "ok", "durationMs": 1,
        "outputTruncated": True,
    }
    assert check_contract(truncated_ok)["ok"] is False
    not_object = check_contract([], kind="execution")
    assert not_object["ok"] is False
    assert not_object["diagnostics"][0]["code"] == "INVALID_RECORD"


def test_check_contract_output_and_invocation():
    python_record = {
        "language": "python", "status": "ok", "durationMs": 10,
        "result": {"pythonTotal": 8}, "variables": {"result": {"pythonTotal": 8}},
    }
    javascript_record = {
        "language": "javascript", "status": "ok", "durationMs": 12,
        "result": {"labelCount": 2}, "variables": {"result": {"labelCount": 2}},
    }
    output = {
        "execution": python_record,
        "executions": [python_record, javascript_record],
    }
    report = check_contract(output, kind="output")
    assert report["ok"] is True
    assert report["summary"]["records"] == 2
    assert report["summary"]["languages"] == ["python", "javascript"]
    swapped = {
        "execution": javascript_record,
        "executions": [javascript_record, python_record],
    }
    bad_order = check_contract(swapped, kind="output")
    assert bad_order["ok"] is False
    assert "EXECUTION_ORDER" in [d["code"] for d in bad_order["diagnostics"]]
    unsynced = {
        "execution": javascript_record,
        "executions": [python_record, javascript_record],
    }
    sync = check_contract(unsynced, kind="output")
    assert "EXECUTION_OUT_OF_SYNC" in [d["code"] for d in sync["diagnostics"]]
    both = check_contract(
        {"executions": [javascript_record, javascript_record]}, kind="output",
    )
    assert "DUPLICATE_ADAPTER_FAMILY" in [d["code"] for d in both["diagnostics"]]
    missing = check_contract({}, kind="output")
    assert "MISSING_EXECUTION" in [d["code"] for d in missing["diagnostics"]]
    plan = describe_invocation([
        {"section": "Python", "fence": "python", "source": "x = 1"},
        {"section": "TypeScript", "fence": "ts", "source": "const x = 1;"},
    ])
    invocation = check_contract(plan, kind="invocation")
    assert invocation["ok"] is True
    assert invocation["summary"]["languages"] == ["python", "typescript"]
    unknown = check_contract({}, kind="other")
    assert unknown["ok"] is False
    assert unknown["diagnostics"][0]["code"] == "UNSUPPORTED_KIND"


_CONTRACT_TEST_FUNCTIONS = [
    test_constants_and_identity,
    test_validate_envelope_accepts_valid_payload,
    test_validate_envelope_normalizes_empty_variables,
    test_validate_envelope_rejects_bad_shape,
    test_validate_envelope_rejects_non_json_values,
    test_parse_result_marker_protocol,
    test_parse_result_marker_rejects_invalid_payloads,
    test_describe_invocation_groups_and_orders,
    test_describe_invocation_typescript_and_orphans,
    test_classify_failure_taxonomy,
    test_check_contract_execution_records,
    test_check_contract_output_and_invocation,
]

for _contract_test in _CONTRACT_TEST_FUNCTIONS:
    _contract_test()
print(f"PASS: {len(_CONTRACT_TEST_FUNCTIONS)} contract tests")
```

## Examples

### Plan a Mixed-Language Module

```python
blocks = [
    {"section": "Python", "fence": "python", "source": "x = 1\n"},
    {"section": "Tests", "fence": "python", "source": "assert x == 1\n"},
    {"section": "JavaScript", "fence": "javascript", "source": "const y = 2;\n"},
    {"section": "Examples", "fence": "javascript", "source": "console.log(y);\n"},
]
result = describe_invocation(blocks)
print(result["summary"]["languages"], result["summary"]["groups"])
```

### Validate a Marker Line from Another Runtime

```python
sample = 'building\n__MAM_RESULT__{"result":{"ok":true},"variables":{"seen":3}}'
parsed = parse_result_marker(sample)
rebuilt = validate_envelope({"result": parsed["result"], "variables": parsed["variables"]})
print(parsed["found"], rebuilt["ok"], parsed["stdout"])
```

### Classify and Check a Failed Record

```python
record = {
    "language": "rust", "status": "error",
    "error": "rust output exceeded 1048576 bytes",
    "durationMs": 15, "outputTruncated": True,
}
contract = check_contract(record)
failure = classify_failure(record)
print(contract["ok"], failure["category"], failure["retryable"])
```

## Conformance

- [ ] Frontmatter preserves id `multilang-contracts`, name `Multilang Contracts`,
  version `1.0.0`, type `module`, author `MAM Team`, license `MIT`, runtime
  `python >=3.12`, tags `example`/`multilang`/`contracts`, empty dependencies,
  capabilities `validate_envelope`, `describe_invocation`, `classify_failure`,
  `check_contract`, and filesystem read permission.
- [ ] `validate_envelope` accepts valid marker and value envelopes, normalizes
  empty variables to null, and rejects non-object envelopes, non-object
  variables, non-finite numbers, functions, cycles, and non-string keys.
- [ ] `describe_invocation` groups same-language implementation, test, and
  example blocks into one plan entry, preserves document order inside phases,
  emits adapter order, detects TypeScript, ignores data fences, and reports
  mismatched fences.
- [ ] `classify_failure` maps missing runtime, timeout, output overflow,
  invalid marker, serialization, compile, assertion, exception, and nonzero
  exit messages to stable categories without raising.
- [ ] `check_contract` validates execution records, output reports, and
  invocation plans, including ordering, duplicate families, and synchronization
  between `execution` and `executions[0]`.
- [ ] Every envelope is JSON-serializable with finite numbers and deterministic
  values on repeated calls.
- [ ] All Python tests pass when Python fences under `## Python` and `## Tests`
  execute in document order and print `PASS`.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Envelope is not an object in marker mode | `INVALID_ENVELOPE` | Print `{"result": ...}` after `__MAM_RESULT__` |
| Variables field is not an object | `INVALID_VARIABLES` | Emit a JSON object or omit the field |
| Result contains NaN or Infinity | `NON_FINITE_NUMBER` | Convert to a finite number or null before returning |
| Result contains a function, symbol, or cycle | `FUNCTION_UNSUPPORTED`, `CYCLE_DETECTED` | Return plain JSON data only |
| Object key is not a string | `INVALID_OBJECT_KEY` | Use string keys in JSON objects |
| Marker JSON cannot be decoded | `INVALID_RESULT_MARKER` | Emit compact valid JSON on the marker line |
| Block fence does not match the section | `FENCE_SECTION_MISMATCH` | Move the block to the matching language section |
| Tests or examples without implementation | `PHASE_WITHOUT_IMPLEMENTATION` | Add an implementation block or remove the phase blocks |
| Execution record missing error on failure | `MISSING_ERROR` | Set `error` whenever `status` is `error` |
| Output report order is wrong | `EXECUTION_ORDER` | Sort executions by adapter order |
| `execution` differs from `executions[0]` | `EXECUTION_OUT_OF_SYNC` | Copy the first execution into `output.execution` |
| Duplicate adapter family | `DUPLICATE_ADAPTER_FAMILY` | Keep one JavaScript or TypeScript group |

## Quick Reference

| Task | Function |
|------|----------|
| Validate a decoded envelope | `validate_envelope(envelope, mode="marker")` |
| Parse a marker line from stdout | `parse_result_marker(stdout)` |
| Plan module execution groups | `describe_invocation(descriptors)` |
| Classify a failure message or record | `classify_failure(subject, language=None)` |
| Check one record or report | `check_contract(subject, kind="execution")` |
| Marker token | `RESULT_MARKER` (`__MAM_RESULT__`) |
| Output cap in bytes | `MAX_OUTPUT_BYTES` (`1048576`) |
| Default and maximum timeouts | `DEFAULT_TIMEOUT_MS`, `MAX_TIMEOUT_MS` |
| Execution order | `ADAPTER_ORDER` |
| Named result variables | `RESULT_NAMES` |
| Diagnostic model | `Diagnostic` |

## Related Modules

- [Runtime Matrix](./runtime-matrix.mam) resolves the runtime commands,
  environment overrides, and compatibility rules planned by this contract.
- [Code Block Execution Contract](./codeblock-contract.mam) builds process
  plans and parses marker output using these rules.
- [Code Block Hardening Policy](./sandbox-policy.mam) defines the environment,
  cwd, timeout, and output limits referenced here.
- [Execution Result Validator](./result-validator.mam) validates and aggregates
  the normalized execution records described by this contract.
- [Multilang Demo](../system.mam) is the reference system that exercises the
  Python and JavaScript contract end to end.
- [Multilang README](../README.md) documents the user-facing run workflow and
  expected JSON report shape.

## References

- [Code Blocks Guide](../../../../docs/guides/codeblocks.md)
- [Multilang Demo System](../system.mam)
- [Code Block Runtime Implementation](../../../../cli/src/commands/codeblock-runtime.ts)
- [LIR Environment Filtering](../../../../runtime/src/lir/env.ts)
- [LIR Policy Defaults](../../../../runtime/src/lir/types.ts)
- [MAM Specification](../../../../spec/SPEC.md)
