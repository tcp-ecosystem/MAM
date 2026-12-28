---
# MAM Metadata
id: module
name: Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Production-oriented reusable MAM module anatomy demonstration: typed text
  input and output validation, configurable deterministic text processing
  pipeline, structured diagnostics and errors, immutable options, legacy
  process and validate compatibility, and offline standard-library-only
  execution with no filesystem or network side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - core
  - module

dependencies: []

capabilities:
  - process
  - validate

permissions:
  filesystem:
    - read
---

# Module

## Purpose

This module demonstrates the anatomy of a reusable MAM module as a real,
production-oriented text processing unit. It exposes the standard MAM module
structure: front matter identity, typed inputs and outputs, declared
capabilities, behavioral rules, a mermaid workflow, runnable Python, tests,
examples, conformance criteria, failure modes, and references.

The original `process` and `validate` entry points are preserved for
compatibility: `process("hello", flag=True)` returns `"HELLO"`,
`process("hello")` returns `"hello"`, and `validate("x")` returns
`["non_empty"]`. The implementation extends this contract with an immutable
`ProcessOptions` value object, a deterministic pipeline of trim, whitespace
collapse, case conversion, repetition, prefix/suffix decoration, and Unicode
safe truncation, typed structured diagnostics for invalid input and options,
and report-returning helpers that never raise for malformed data.

Everything operates on in-memory strings, uses only the Python 3.12 standard
library, and performs no disk writes, network calls, environment reads,
subprocess launches, or logging. Invalid public calls raise
`ModuleValidationError` with a stable `code`, `field`, `message`, and
`as_dict()` representation, while `inspect_input`, `validate_options`,
`validate_output`, and `process_with_report` return structured diagnostic
objects for callers that prefer a non-raising API.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| data | string | Yes | - | Input text to validate or process; must contain non-whitespace characters and no NUL bytes |
| flag | bool | No | `false` | Legacy uppercase toggle; true converts text to uppercase after trimming and whitespace collapsing |
| trim | bool | No | `true` | Strip leading and trailing Unicode whitespace before other transformations |
| collapse_whitespace | bool | No | `false` | Replace internal whitespace runs with a single ASCII space |
| lowercase | bool | No | `false` | Convert text to lowercase; cannot be combined with `flag=true` |
| prefix | string | No | `""` | Text prepended once after repetition and before truncation |
| suffix | string | No | `""` | Text appended once after repetition and before truncation |
| repeat | int | No | `1` | Whole-text repetition count from 1 to 1,000 inclusive; booleans rejected |
| max_length | int | No | `null` | Optional output cap from 1 to 1,000,000; must be at least the truncation marker length |
| truncation | string | No | `...` | Marker appended when truncating; defaults to three dots |
| options | object | No | `ProcessOptions()` | Immutable options object accepted by `process_with_report` and `validate_options` |
| output | any | Yes | - | Candidate output value for `validate_output` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| result | string | Processed text returned by `process` on success |
| checks | list | Legacy check names returned by `validate`: `["non_empty"]` for non-empty text, otherwise `[]` |
| report | object | `ValidationReport` from `inspect_input` or `validate_output` with `valid`, `checks`, `diagnostics` |
| process_report | object | `ProcessReport` with `output`, `valid`, `applied`, `checks`, `diagnostics`, input/output lengths |
| diagnostics | list | Ordered `Diagnostic` objects with `code`, `message`, `field`, `severity`, and `as_dict()` |
| errors | object | `ModuleValidationError` subclass of `ModuleError` with stable `code`, `field`, `message`, `details`, `as_dict()` |

`process` returns a string on success and raises `ModuleValidationError` on
invalid input, invalid options, conflicting options, or an output bound
overflow. `process_with_report` never raises and returns `valid=false` with an
empty output and populated diagnostics instead. `inspect_input` and
`validate_output` always return a `ValidationReport`, and `validate_options`
always returns a list of `Diagnostic` objects.

## Capabilities

### process

Run the deterministic text pipeline with validated input and options:
optional trim, optional whitespace collapse, mutually exclusive uppercase or
lowercase conversion, optional repetition, optional prefix and suffix,
optional truncation, and output validation. Returns the resulting string or
raises structured `ModuleValidationError`.

### validate

Run behavioral validation checks against input text, preserving the original
contract that returns `["non_empty"]` for non-empty text and `[]` for empty or
whitespace-only text, while raising `ModuleValidationError` for non-string
input. Detailed typed reports are available through `inspect_input`,
`validate_options`, and `validate_output`.

## Rules

- `data` must be a `str`; non-string values raise or report `INVALID_INPUT`.
- `data` must contain at least one non-whitespace character after stripping;
  empty and whitespace-only text raise or report `INPUT_EMPTY`.
- `data` must not exceed `MAX_TEXT_LENGTH` (1,000,000 characters); larger text
  raises or reports `INPUT_TOO_LONG`.
- `data` must not contain NUL (`\x00`) characters; NUL input raises or reports
  `INPUT_CONTAINS_NUL`.
- `flag`, `trim`, `collapse_whitespace`, and `lowercase` must be booleans;
  integers such as `1` and strings such as `"true"` are rejected.
- `flag=true` selects uppercase output and `lowercase=true` selects lowercase
  output; enabling both is a structured `OPTION_CONFLICT` error.
- `repeat` must be an integer (not a boolean) from 1 to `MAX_REPEAT` (1,000).
- `max_length` is `None` or an integer (not a boolean) from 1 to
  `MAX_TEXT_LENGTH`, and must be at least `len(truncation)`.
- `prefix`, `suffix`, and `truncation` must be strings no longer than
  `MAX_TEXT_LENGTH`; invalid options report field-specific diagnostics.
- Pipeline order is fixed: trim, collapse whitespace, case conversion, repeat,
  prefix, suffix, truncate, then output validation.
- Truncation produces exactly `max_length` characters when shortening:
  keep the first `max_length - len(truncation)` characters and append
  `truncation`; text that already fits is unchanged.
- Output length is bounded by `MAX_OUTPUT_LENGTH` (2,000,000 characters);
  projected oversized output raises or reports `OUTPUT_TOO_LONG` before
  constructing the string.
- `ProcessOptions` and `Diagnostic` instances are immutable frozen
  dataclasses; processing never mutates caller-owned input or options.
- The module uses only the Python 3.12 standard library and performs no
  filesystem writes, network calls, subprocess execution, or environment reads.

## Workflow

```mermaid
flowchart TD
    A[Input data and options] --> B{Input is string}
    B -->|no| C[Diagnostic INVALID_INPUT]
    B -->|yes| D[Check length, non-empty, NUL bytes]
    D --> E{Input diagnostics}
    E -->|yes| F[Raise or return invalid report]
    E -->|no| G[Validate option types and conflicts]
    G --> H{Option diagnostics}
    H -->|yes| I[Raise or return invalid report]
    H -->|no| J[Trim and collapse whitespace]
    J --> K[Apply uppercase or lowercase]
    K --> L[Project output length within bound]
    L --> M[Repeat then prefix and suffix]
    M --> N[Truncate to max_length when needed]
    N --> O[Validate output string]
    O --> P[Return result or ProcessReport]
```

## Python

```python
"""Reusable deterministic text processing module with structured validation."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

MAX_TEXT_LENGTH = 1_000_000
MAX_OUTPUT_LENGTH = 2_000_000
MAX_REPEAT = 1_000
DEFAULT_TRUNCATION = "..."


class ModuleError(ValueError):
    """Base module error carrying a stable code, field, and serializable details."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        field: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field
        self.details = dict(details or {})

    def as_dict(self) -> dict[str, Any]:
        """Serialize the error for diagnostics and structured logging."""
        return {
            "code": self.code,
            "message": self.message,
            "field": self.field,
            "details": dict(self.details),
            "severity": "error",
        }


class ModuleValidationError(ModuleError):
    """Raised when input, options, or output violate the module contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Immutable structured validation diagnostic."""

    code: str
    message: str
    field: str | None = None
    severity: str = "error"

    def as_dict(self) -> dict[str, Any]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "message": self.message,
            "field": self.field,
            "severity": self.severity,
        }


@dataclass(frozen=True)
class ValidationReport:
    """Non-raising validation result with checks and diagnostics."""

    valid: bool
    checks: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]

    def as_dict(self) -> dict[str, Any]:
        """Serialize the report into a JSON-compatible mapping."""
        return {
            "valid": self.valid,
            "checks": list(self.checks),
            "diagnostics": [item.as_dict() for item in self.diagnostics],
        }


@dataclass(frozen=True)
class ProcessOptions:
    """Immutable options controlling the deterministic text pipeline."""

    flag: bool = False
    trim: bool = True
    collapse_whitespace: bool = False
    lowercase: bool = False
    prefix: str = ""
    suffix: str = ""
    repeat: int = 1
    max_length: int | None = None
    truncation: str = DEFAULT_TRUNCATION

    def as_dict(self) -> dict[str, Any]:
        """Serialize options into a JSON-compatible mapping."""
        return {
            "flag": self.flag,
            "trim": self.trim,
            "collapse_whitespace": self.collapse_whitespace,
            "lowercase": self.lowercase,
            "prefix": self.prefix,
            "suffix": self.suffix,
            "repeat": self.repeat,
            "max_length": self.max_length,
            "truncation": self.truncation,
        }


@dataclass(frozen=True)
class ProcessReport:
    """Non-raising result of running the text pipeline with diagnostics."""

    output: str
    valid: bool
    applied: tuple[str, ...]
    checks: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    input_length: int
    output_length: int

    def as_dict(self) -> dict[str, Any]:
        """Serialize the processing report into a JSON-compatible mapping."""
        return {
            "output": self.output,
            "valid": self.valid,
            "applied": list(self.applied),
            "checks": list(self.checks),
            "diagnostics": [item.as_dict() for item in self.diagnostics],
            "input_length": self.input_length,
            "output_length": self.output_length,
        }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _input_checks_and_diagnostics(
    data: Any,
    *,
    max_length: int = MAX_TEXT_LENGTH,
) -> tuple[list[str], list[Diagnostic]]:
    checks: list[str] = []
    diagnostics: list[Diagnostic] = []
    if not isinstance(data, str):
        diagnostics.append(
            Diagnostic(
                "INVALID_INPUT",
                f"data must be a string, got {type(data).__name__}",
                "data",
            )
        )
        return checks, diagnostics
    checks.append("type_string")
    if len(data) > max_length:
        diagnostics.append(
            Diagnostic(
                "INPUT_TOO_LONG",
                f"data length {len(data)} exceeds maximum {max_length}",
                "data",
            )
        )
    if data.strip():
        checks.append("non_empty")
    else:
        diagnostics.append(
            Diagnostic(
                "INPUT_EMPTY",
                "data must contain at least one non-whitespace character",
                "data",
            )
        )
    if "\x00" in data:
        diagnostics.append(
            Diagnostic(
                "INPUT_CONTAINS_NUL",
                "data must not contain NUL characters",
                "data",
            )
        )
    return checks, diagnostics


def inspect_input(
    data: Any,
    *,
    max_length: int = MAX_TEXT_LENGTH,
) -> ValidationReport:
    """Inspect input data and return a detailed non-raising validation report."""
    checks, diagnostics = _input_checks_and_diagnostics(data, max_length=max_length)
    return ValidationReport(
        valid=not diagnostics,
        checks=tuple(checks),
        diagnostics=tuple(diagnostics),
    )


def validate_output(
    output: Any,
    *,
    max_length: int = MAX_OUTPUT_LENGTH,
) -> ValidationReport:
    """Validate output text type and length, returning a structured report."""
    if not isinstance(output, str):
        return ValidationReport(
            valid=False,
            checks=(),
            diagnostics=(
                Diagnostic(
                    "INVALID_OUTPUT",
                    f"output must be a string, got {type(output).__name__}",
                    "output",
                ),
            ),
        )
    checks = ["output_string"]
    diagnostics: list[Diagnostic] = []
    if len(output) > max_length:
        diagnostics.append(
            Diagnostic(
                "OUTPUT_TOO_LONG",
                f"output length {len(output)} exceeds maximum {max_length}",
                "output",
            )
        )
    else:
        checks.append("within_output_limit")
    return ValidationReport(
        valid=not diagnostics,
        checks=tuple(checks),
        diagnostics=tuple(diagnostics),
    )


def validate_options(options: ProcessOptions) -> list[Diagnostic]:
    """Validate every option and return ordered structured diagnostics."""
    if not isinstance(options, ProcessOptions):
        return [
            Diagnostic(
                "INVALID_OPTIONS",
                f"options must be a ProcessOptions instance, got {type(options).__name__}",
                "options",
            )
        ]
    diagnostics: list[Diagnostic] = []
    boolean_fields = (
        ("flag", options.flag, "INVALID_FLAG"),
        ("trim", options.trim, "INVALID_OPTION"),
        ("collapse_whitespace", options.collapse_whitespace, "INVALID_OPTION"),
        ("lowercase", options.lowercase, "INVALID_OPTION"),
    )
    for name, value, code in boolean_fields:
        if not isinstance(value, bool):
            diagnostics.append(
                Diagnostic(code, f"{name} must be a boolean", name)
            )
    if options.flag is True and options.lowercase is True:
        diagnostics.append(
            Diagnostic(
                "OPTION_CONFLICT",
                "flag (uppercase) and lowercase cannot both be enabled",
                "lowercase",
            )
        )
    for name, value in (("prefix", options.prefix), ("suffix", options.suffix)):
        if not isinstance(value, str):
            code = "INVALID_PREFIX" if name == "prefix" else "INVALID_SUFFIX"
            diagnostics.append(
                Diagnostic(code, f"{name} must be a string", name)
            )
        elif len(value) > MAX_TEXT_LENGTH:
            code = "INVALID_PREFIX" if name == "prefix" else "INVALID_SUFFIX"
            diagnostics.append(
                Diagnostic(
                    code,
                    f"{name} length {len(value)} exceeds maximum {MAX_TEXT_LENGTH}",
                    name,
                )
            )
    truncation_valid = isinstance(options.truncation, str)
    if not truncation_valid:
        diagnostics.append(
            Diagnostic(
                "INVALID_TRUNCATION",
                "truncation must be a string",
                "truncation",
            )
        )
    elif len(options.truncation) > MAX_TEXT_LENGTH:
        truncation_valid = False
        diagnostics.append(
            Diagnostic(
                "INVALID_TRUNCATION",
                f"truncation length {len(options.truncation)} exceeds maximum {MAX_TEXT_LENGTH}",
                "truncation",
            )
        )
    max_length_valid = options.max_length is None or (
        _is_int(options.max_length)
        and 1 <= options.max_length <= MAX_TEXT_LENGTH
    )
    if not max_length_valid:
        diagnostics.append(
            Diagnostic(
                "INVALID_MAX_LENGTH",
                f"max_length must be an integer from 1 to {MAX_TEXT_LENGTH} or null",
                "max_length",
            )
        )
    elif (
        options.max_length is not None
        and truncation_valid
        and len(options.truncation) > options.max_length
    ):
        diagnostics.append(
            Diagnostic(
                "INVALID_MAX_LENGTH",
                "max_length must be at least the truncation marker length",
                "max_length",
            )
        )
    if not _is_int(options.repeat) or not 1 <= options.repeat <= MAX_REPEAT:
        diagnostics.append(
            Diagnostic(
                "INVALID_REPEAT",
                f"repeat must be an integer from 1 to {MAX_REPEAT}",
                "repeat",
            )
        )
    return diagnostics


def _apply_pipeline(data: str, options: ProcessOptions) -> tuple[str, tuple[str, ...]]:
    applied: list[str] = []
    text = data
    if options.trim:
        text = text.strip()
        applied.append("trim")
    if options.collapse_whitespace:
        text = re.sub(r"\s+", " ", text)
        applied.append("collapse_whitespace")
    if options.flag:
        text = text.upper()
        applied.append("uppercase")
    elif options.lowercase:
        text = text.lower()
        applied.append("lowercase")
    projected = (
        len(text) * options.repeat + len(options.prefix) + len(options.suffix)
    )
    if projected > MAX_OUTPUT_LENGTH:
        raise ModuleValidationError(
            "OUTPUT_TOO_LONG",
            f"projected output length {projected} exceeds maximum {MAX_OUTPUT_LENGTH}",
            field="output",
        )
    if options.repeat > 1:
        text = text * options.repeat
        applied.append("repeat")
    if options.prefix:
        text = options.prefix + text
        applied.append("prefix")
    if options.suffix:
        text = text + options.suffix
        applied.append("suffix")
    if options.max_length is not None and len(text) > options.max_length:
        keep = options.max_length - len(options.truncation)
        text = text[:keep] + options.truncation
        applied.append("truncate")
    return text, tuple(applied)


def process_with_report(
    data: Any,
    options: ProcessOptions | None = None,
) -> ProcessReport:
    """Run the pipeline and return a non-raising structured report."""
    resolved = ProcessOptions() if options is None else options
    input_checks, input_diagnostics = _input_checks_and_diagnostics(data)
    option_diagnostics = validate_options(resolved)
    diagnostics = list(input_diagnostics) + list(option_diagnostics)
    input_length = len(data) if isinstance(data, str) else 0
    if diagnostics:
        return ProcessReport(
            output="",
            valid=False,
            applied=(),
            checks=tuple(input_checks),
            diagnostics=tuple(diagnostics),
            input_length=input_length,
            output_length=0,
        )
    try:
        output, applied = _apply_pipeline(data, resolved)
    except ModuleValidationError as exc:
        diagnostic = Diagnostic(exc.code, exc.message, exc.field)
        return ProcessReport(
            output="",
            valid=False,
            applied=(),
            checks=tuple(input_checks),
            diagnostics=(diagnostic,),
            input_length=input_length,
            output_length=0,
        )
    output_report = validate_output(output)
    checks = tuple(input_checks) + tuple(output_report.checks)
    valid = output_report.valid
    return ProcessReport(
        output=output if valid else "",
        valid=valid,
        applied=applied if valid else (),
        checks=checks,
        diagnostics=output_report.diagnostics,
        input_length=input_length,
        output_length=len(output) if valid else 0,
    )


def validate(data: str) -> list[str]:
    """Capability function: return legacy passed checks for input text.

    Non-empty text returns ``["non_empty"]``; empty or whitespace-only text
    returns ``[]``. Non-string values raise structured ModuleValidationError.
    """
    if not isinstance(data, str):
        raise ModuleValidationError(
            "INVALID_INPUT",
            f"data must be a string, got {type(data).__name__}",
            field="data",
        )
    return ["non_empty"] if data.strip() else []


def process(
    data: str,
    flag: bool = False,
    *,
    trim: bool = True,
    collapse_whitespace: bool = False,
    lowercase: bool = False,
    prefix: str = "",
    suffix: str = "",
    repeat: int = 1,
    max_length: int | None = None,
    truncation: str = DEFAULT_TRUNCATION,
) -> str:
    """Capability function: run the validated deterministic text pipeline.

    Preserves the original contract ``process("hello", flag=True) == "HELLO"``
    and ``process("hello") == "hello"`` while extending processing with
    validated, immutable options and structured error diagnostics.
    """
    options = ProcessOptions(
        flag=flag,
        trim=trim,
        collapse_whitespace=collapse_whitespace,
        lowercase=lowercase,
        prefix=prefix,
        suffix=suffix,
        repeat=repeat,
        max_length=max_length,
        truncation=truncation,
    )
    report = process_with_report(data, options)
    if not report.valid:
        first = report.diagnostics[0]
        raise ModuleValidationError(
            first.code,
            first.message,
            field=first.field,
            details={
                "diagnostics": [item.as_dict() for item in report.diagnostics],
            },
        )
    return report.output
```

## Tests

### Input

```yaml
data: hello
flag: true
```

### Expected

```yaml
result: HELLO
```

```python
def expect_module_error(code, callback):
    try:
        callback()
    except ModuleValidationError as exc:
        assert exc.code == code, (exc.code, code)
        return exc
    raise AssertionError(f"expected ModuleValidationError with code {code}")


def test_legacy_validate_contract_and_structured_error():
    assert validate("x") == ["non_empty"]
    assert validate("hello") == ["non_empty"]
    assert validate("") == []
    assert validate("   \t\n ") == []
    error = expect_module_error("INVALID_INPUT", lambda: validate(123))
    assert error.field == "data"
    assert error.as_dict() == {
        "code": "INVALID_INPUT",
        "message": "data must be a string, got int",
        "field": "data",
        "details": {},
        "severity": "error",
    }


def test_legacy_process_contract_and_options():
    assert process("hello", flag=True) == "HELLO"
    assert process("hello") == "hello"
    assert process("  hello  ", flag=True) == "HELLO"
    assert process("  hello  ", trim=False) == "  hello  "
    assert process("Hello", lowercase=True) == "hello"
    assert process("  a\t b  ", collapse_whitespace=True) == "a b"
    assert process("ab", repeat=2, prefix="<", suffix=">") == "<abab>"
    assert process("abcdef", max_length=5) == "ab..."
    assert process("abcdef", max_length=4, truncation="~") == "abc~"
    assert process("abcdef", max_length=4, truncation="") == "abcd"
    assert process("short", max_length=20) == "short"


def test_pipeline_order_and_applied_steps():
    report = process_with_report(
        "  a\t b  ",
        ProcessOptions(
            collapse_whitespace=True,
            prefix="[",
            suffix="]",
            repeat=2,
            max_length=6,
        ),
    )
    assert report.valid is True
    assert report.output == "[a ..."
    assert report.applied == (
        "trim",
        "collapse_whitespace",
        "repeat",
        "prefix",
        "suffix",
        "truncate",
    )
    assert report.checks == (
        "type_string",
        "non_empty",
        "output_string",
        "within_output_limit",
    )
    assert report.input_length == 8
    assert report.output_length == 6
    assert report.diagnostics == ()
    assert report.as_dict()["output"] == "[a ..."


def test_input_inspection_valid_and_invalid_cases():
    valid = inspect_input("hello")
    assert valid.valid is True
    assert valid.checks == ("type_string", "non_empty")
    assert valid.diagnostics == ()
    assert valid.as_dict() == {"valid": True, "checks": ["type_string", "non_empty"], "diagnostics": []}
    empty = inspect_input(" \n\t ")
    assert empty.valid is False
    assert [item.code for item in empty.diagnostics] == ["INPUT_EMPTY"]
    nul = inspect_input("a\x00b")
    assert [item.code for item in nul.diagnostics] == ["INPUT_CONTAINS_NUL"]
    too_long = inspect_input("abcdef", max_length=3)
    assert [item.code for item in too_long.diagnostics] == ["INPUT_TOO_LONG"]
    wrong_type = inspect_input(None)
    assert wrong_type.valid is False
    assert wrong_type.checks == ()
    assert wrong_type.diagnostics[0].code == "INVALID_INPUT"
    assert wrong_type.diagnostics[0].field == "data"
    both = inspect_input("")
    assert {item.code for item in both.diagnostics} == {"INPUT_EMPTY"}


def test_option_validation_diagnostics():
    assert validate_options(ProcessOptions()) == []
    bad_flag = validate_options(ProcessOptions(flag="yes"))
    assert [(item.code, item.field) for item in bad_flag] == [("INVALID_FLAG", "flag")]
    bad_trim = validate_options(ProcessOptions(trim=1))
    assert [(item.code, item.field) for item in bad_trim] == [("INVALID_OPTION", "trim")]
    both_cases = validate_options(ProcessOptions(flag=True, lowercase=True))
    assert [(item.code, item.field) for item in both_cases] == [("OPTION_CONFLICT", "lowercase")]
    bad_prefix = validate_options(ProcessOptions(prefix=7))
    assert [(item.code, item.field) for item in bad_prefix] == [("INVALID_PREFIX", "prefix")]
    bad_suffix = validate_options(ProcessOptions(suffix=[]))
    assert [(item.code, item.field) for item in bad_suffix] == [("INVALID_SUFFIX", "suffix")]
    bad_marker = validate_options(ProcessOptions(truncation=1))
    assert [(item.code, item.field) for item in bad_marker] == [("INVALID_TRUNCATION", "truncation")]
    bad_cap = validate_options(ProcessOptions(max_length=2))
    assert [(item.code, item.field) for item in bad_cap] == [("INVALID_MAX_LENGTH", "max_length")]
    bad_cap_type = validate_options(ProcessOptions(max_length=True))
    assert [(item.code, item.field) for item in bad_cap_type] == [("INVALID_MAX_LENGTH", "max_length")]
    bad_repeat = validate_options(ProcessOptions(repeat=0))
    assert [(item.code, item.field) for item in bad_repeat] == [("INVALID_REPEAT", "repeat")]
    bool_repeat = validate_options(ProcessOptions(repeat=True))
    assert [(item.code, item.field) for item in bool_repeat] == [("INVALID_REPEAT", "repeat")]
    huge_repeat = validate_options(ProcessOptions(repeat=1001))
    assert [(item.code, item.field) for item in huge_repeat] == [("INVALID_REPEAT", "repeat")]
    wrong_options = validate_options({"flag": True})
    assert wrong_options[0].code == "INVALID_OPTIONS"


def test_process_errors_are_structured():
    for bad_data in (None, 42, b"bytes", ["text"]):
        exc = expect_module_error("INVALID_INPUT", lambda value=bad_data: process(value))
        assert exc.field == "data"
    empty_exc = expect_module_error("INPUT_EMPTY", lambda: process("   "))
    assert empty_exc.field == "data"
    nul_exc = expect_module_error("INPUT_CONTAINS_NUL", lambda: process("a\x00b"))
    assert nul_exc.field == "data"
    conflict_exc = expect_module_error(
        "OPTION_CONFLICT",
        lambda: process("hello", flag=True, lowercase=True),
    )
    assert conflict_exc.field == "lowercase"
    flag_exc = expect_module_error(
        "INVALID_FLAG",
        lambda: process("hello", flag=1),
    )
    assert flag_exc.field == "flag"
    repeat_exc = expect_module_error(
        "INVALID_REPEAT",
        lambda: process("hello", repeat=0),
    )
    assert repeat_exc.field == "repeat"
    cap_exc = expect_module_error(
        "INVALID_MAX_LENGTH",
        lambda: process("hello", max_length=2),
    )
    assert cap_exc.field == "max_length"
    conflict_data = conflict_exc.as_dict()
    assert conflict_data["code"] == "OPTION_CONFLICT"
    assert conflict_data["details"]["diagnostics"][0]["code"] == "OPTION_CONFLICT"
    too_long = expect_module_error(
        "INPUT_TOO_LONG",
        lambda: process("a" * (MAX_TEXT_LENGTH + 1), trim=False),
    )
    assert too_long.field == "data"


def test_process_with_report_never_raises():
    valid = process_with_report(" hi ", ProcessOptions(flag=True))
    assert valid.valid is True
    assert valid.output == "HI"
    assert valid.applied == ("trim", "uppercase")
    assert valid.input_length == 4
    assert valid.output_length == 2
    invalid_input = process_with_report("", ProcessOptions())
    assert invalid_input.valid is False
    assert invalid_input.output == ""
    assert invalid_input.diagnostics[0].code == "INPUT_EMPTY"
    invalid_options = process_with_report("ok", ProcessOptions(repeat=0))
    assert invalid_options.valid is False
    assert invalid_options.diagnostics[0].code == "INVALID_REPEAT"
    wrong_type = process_with_report(None, ProcessOptions())
    assert wrong_type.valid is False
    assert wrong_type.diagnostics[0].code == "INVALID_INPUT"
    wrong_options = process_with_report("ok", {"flag": True})
    assert wrong_options.valid is False
    assert wrong_options.diagnostics[0].code == "INVALID_OPTIONS"
    oversized = process_with_report("a" * 800_000, ProcessOptions(repeat=3))
    assert oversized.valid is False
    assert oversized.diagnostics[0].code == "OUTPUT_TOO_LONG"
    assert oversized.diagnostics[0].field == "output"
    oversized_direct = expect_module_error(
        "OUTPUT_TOO_LONG",
        lambda: process("a" * 800_000, repeat=3),
    )
    assert oversized_direct.field == "output"


def test_output_validation_and_bounds():
    ok = validate_output("result")
    assert ok.valid is True
    assert ok.checks == ("output_string", "within_output_limit")
    assert ok.diagnostics == ()
    wrong = validate_output(123)
    assert wrong.valid is False
    assert wrong.checks == ()
    assert wrong.diagnostics[0].code == "INVALID_OUTPUT"
    assert wrong.diagnostics[0].field == "output"
    long_output = validate_output("abcdef", max_length=3)
    assert long_output.valid is False
    assert long_output.diagnostics[0].code == "OUTPUT_TOO_LONG"
    assert long_output.checks == ("output_string",)
    assert validate_output("").valid is True


def test_unicode_determinism_and_immutability():
    source = "  Straße\t 中文  "
    first = process(source, collapse_whitespace=True, flag=True, prefix="[", suffix="]")
    second = process(source, collapse_whitespace=True, flag=True, prefix="[", suffix="]")
    assert first == second == "[STRASSE 中文]"
    assert source == "  Straße\t 中文  "
    options = ProcessOptions(flag=True, max_length=10)
    before = options.as_dict()
    assert process("hello world", options.flag, max_length=options.max_length) == "HELLO W..."
    assert options.as_dict() == before
    diagnostic = Diagnostic("CODE", "message", "field")
    assert diagnostic.as_dict() == {
        "code": "CODE",
        "message": "message",
        "field": "field",
        "severity": "error",
    }
    frozen_ok = False
    try:
        options.flag = False
    except Exception:
        frozen_ok = True
    assert frozen_ok is True
    assert Diagnostic("C", "m").field is None
```

## Examples

### Legacy processing and validation

```python
print(process("hello", flag=True))
print(process("hello"))
print(validate("x"), validate(""))
```

### Configured text pipeline

```python
report = process_with_report(
    "  alpha\tbeta  ",
    ProcessOptions(
        collapse_whitespace=True,
        prefix="[",
        suffix="]",
        repeat=2,
        max_length=12,
    ),
)
print(report.output)
print(report.applied)
print(report.as_dict())
```

### Inspect and surface diagnostics

```python
for payload, options in (
    ("", ProcessOptions()),
    ("ok", ProcessOptions(flag=True, lowercase=True)),
    (None, ProcessOptions()),
):
    report = process_with_report(payload, options)
    print(report.valid, [item.as_dict() for item in report.diagnostics])
```

### Unicode-aware transformation

```python
text = "  Café\tCrème  "
print(process(text, collapse_whitespace=True, lowercase=True, prefix="(", suffix=")"))
print(process("Straße", flag=True))
print(inspect_input("a\x00b").as_dict())
```

## Conformance

- [ ] Frontmatter preserves id `module`, name `Module`, version `2.0.0`,
  type `module`, author `MAM Team`, license `MIT`, runtime Python `>=3.12`,
  tags, empty dependencies, capabilities `process`/`validate`, and filesystem
  read permission.
- [ ] `process("hello", flag=True)` returns `"HELLO"`, `process("hello")`
  returns `"hello"`, `validate("x")` returns `["non_empty"]`, and
  `validate("")` returns `[]`.
- [ ] Input validation rejects non-strings, empty or whitespace-only text,
  text beyond `MAX_TEXT_LENGTH`, and NUL characters with stable diagnostics.
- [ ] Option validation rejects non-boolean flags, conflicting uppercase and
  lowercase flags, invalid repeat counts, invalid max length, non-string
  decorations or truncation markers, and oversized projected output.
- [ ] Pipeline order is fixed and documented: trim, collapse whitespace, case
  conversion, repeat, prefix, suffix, truncation, output validation.
- [ ] Truncation respects `max_length` and the truncation marker length and
  never produces text longer than `max_length`.
- [ ] `process_with_report`, `inspect_input`, `validate_output`, and
  `validate_options` never raise for malformed input or options; `process`
  raises `ModuleValidationError` with matching structured codes.
- [ ] `ProcessOptions`, `Diagnostic`, `ValidationReport`, and `ProcessReport`
  are immutable or value-stable with JSON-compatible `as_dict()` output.
- [ ] All tests pass deterministically under Python 3.12+ using only the
  standard library and no filesystem, network, or environment side effects.

## Failure Modes

| Failure | Cause | Diagnostic / Error | Remedy |
|---------|-------|--------------------|--------|
| Input is not a string | `None`, number, bytes, list, or object passed as data | `INVALID_INPUT` | Pass a `str` value |
| Input is empty after trimming | Empty string or whitespace-only text | `INPUT_EMPTY` | Provide non-whitespace text |
| Input exceeds size bound | More than 1,000,000 characters | `INPUT_TOO_LONG` | Shorten input or split the workload |
| Input contains NUL | Embedded `\x00` character | `INPUT_CONTAINS_NUL` | Remove NUL bytes from text |
| Flag is not boolean | `1`, `"true"`, or other non-boolean | `INVALID_FLAG` | Use `True` or `False` |
| Boolean option has wrong type | `trim`, `collapse_whitespace`, or `lowercase` is not boolean | `INVALID_OPTION` | Use `True` or `False` |
| Uppercase and lowercase both enabled | `flag=True` with `lowercase=True` | `OPTION_CONFLICT` | Choose one case conversion |
| Invalid prefix or suffix | Non-string or longer than 1,000,000 characters | `INVALID_PREFIX`, `INVALID_SUFFIX` | Pass bounded strings |
| Invalid truncation marker | Non-string or longer than 1,000,000 characters | `INVALID_TRUNCATION` | Pass a bounded string marker |
| Invalid max length | Non-integer, boolean, out of range, or smaller than marker | `INVALID_MAX_LENGTH` | Use `None` or an integer at least marker length |
| Invalid repeat count | Non-integer, boolean, zero, negative, or above 1,000 | `INVALID_REPEAT` | Use an integer from 1 to 1,000 |
| Projected output too large | Repeat and decoration exceed 2,000,000 characters | `OUTPUT_TOO_LONG` | Lower repeat, decorations, or use truncation input |
| Wrong options object | Non-`ProcessOptions` value passed to report API | `INVALID_OPTIONS` | Pass a `ProcessOptions` instance |
| Invalid output value | Non-string passed to `validate_output` | `INVALID_OUTPUT` | Return a string result |

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Legacy uppercase processing | `process("hello", flag=True)` | `"HELLO"` |
| Plain trimmed processing | `process(" hello ")` | `"hello"` |
| Whitespace collapse | `process("a\t b", collapse_whitespace=True)` | `"a b"` |
| Lowercase conversion | `process("Hello", lowercase=True)` | `"hello"` |
| Repeat and decorate | `process("ab", repeat=2, prefix="<", suffix=">")` | `"<abab>"` |
| Safe truncation | `process("abcdef", max_length=5)` | `"ab..."` |
| Legacy validation checks | `validate("x")` | `["non_empty"]` |
| Detailed input report | `inspect_input("hello")` | `ValidationReport` |
| Option diagnostics | `validate_options(ProcessOptions(repeat=0))` | `[Diagnostic(...)]` |
| Non-raising pipeline report | `process_with_report(" hi ", ProcessOptions(flag=True))` | `ProcessReport` |
| Validate output shape | `validate_output("result")` | `ValidationReport` |
| Serialize result | `report.as_dict()` or `diagnostic.as_dict()` | JSON-compatible mapping |

Constants: `MAX_TEXT_LENGTH = 1_000_000`, `MAX_OUTPUT_LENGTH = 2_000_000`,
`MAX_REPEAT = 1_000`, and `DEFAULT_TRUNCATION = "..."`.

## Related Modules

- [Configuration](configuration.mam): validates and layers configuration data
  consumed as processing options.
- [Metadata](metadata.mam): parses module front matter that declares module
  anatomy.
- [Workflow](workflow.mam): sequences module steps in dependency order.
- [Core System](../system.mam): composes the core anatomy modules into one
  executable system.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Python Section Specification](../../../../spec/sections/python.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
