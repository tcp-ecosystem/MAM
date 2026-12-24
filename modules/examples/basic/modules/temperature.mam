---
# MAM Metadata
id: temperature
name: Temperature Converter
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic temperature conversion between Celsius, Fahrenheit, and Kelvin
  with unit normalization, numeric validation, absolute-zero enforcement,
  two-decimal rounding, audit formulas, and batch conversion support.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - conversion
  - temperature

dependencies: []

capabilities:
  - convert

permissions:
  filesystem:
    - read
---

# Temperature Converter

## Purpose

A production-oriented temperature conversion module for the three standard
scales: Celsius (`C`), Fahrenheit (`F`), and Kelvin (`K`). It converts a finite
numeric value between any pair of scales, normalizes unit symbols and aliases,
enforces absolute zero as the physical lower bound of each scale, rounds the
result deterministically to two decimal places, and returns an auditable
formula string describing the conversion.

The module is deliberately deterministic and side-effect free: it uses only the
Python standard library, performs no filesystem or network access, reads no
clock, environment, or random state, and always returns a JSON-serializable
dictionary. Validation failures never raise out of `convert_temperature`; they
return a structured result with `result` set to `None` and a stable
`error_code`. The direct conversion helpers remain available for callers that
already hold validated numeric inputs.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| value | number | Yes | Finite temperature value in the source scale; booleans are rejected |
| from_unit | string | Yes | Source scale: `C`, `F`, `K`, or a case-insensitive alias |
| to_unit | string | Yes | Target scale using the same accepted symbols and aliases |
| entries | list | No | Batch helper input: iterable of mappings with value and units |
| default_from_unit | string | No | Batch fallback when an entry omits `from_unit` |
| default_to_unit | string | No | Batch fallback when an entry omits `to_unit` |

Accepted unit aliases are `C`/`celsius`, `F`/`fahrenheit`, and `K`/`kelvin`.
Matching trims surrounding whitespace and is case-insensitive; the canonical
scale symbol is returned in the result metadata.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| result | number or null | Rounded converted temperature, or null when validation fails |
| formula | string | Audit text on success, or an `Error: ...` message on failure |
| ok | boolean | True when the conversion succeeded |
| error_code | string or null | Stable code identifying the validation failure |
| error | string or null | Human-readable message for the failure, null on success |
| from_unit | string or null | Canonical source scale after alias normalization when known |
| to_unit | string or null | Canonical target scale after alias normalization when known |
| index | integer | Batch results only: zero-based input position |

`convert_temperature` returns the first seven keys. `convert_temperature_batch`
returns one conversion dictionary per input entry with an added `index` key and
preserves the original input order.

## Capabilities

### convert

Convert a temperature value between Celsius, Fahrenheit, and Kelvin while
validating the numeric input, normalizing unit names, enforcing absolute zero,
rounding to two decimals, and producing an audit formula.

- `celsius_to_fahrenheit`, `fahrenheit_to_celsius`, `celsius_to_kelvin`, and
  `kelvin_to_celsius` provide the raw mathematical formulas without validation.
- `convert_temperature` validates the request in a fixed order, converts via a
  canonical Celsius path, rounds the result, and returns a structured result.
- `convert_temperature_batch` applies `convert_temperature` to every entry in a
  sequence or iterable, applies optional default units, and never stops early
  on a malformed entry.
- `normalize_unit` maps a supported unit symbol or alias to its canonical
  uppercase symbol and raises `ValueError` for unsupported input.

## Rules

- Accept only Celsius (`C`), Fahrenheit (`F`), and Kelvin (`K`) after trimming
  whitespace and case-insensitive alias normalization.
- Validate requests in this fixed order: numeric type, finiteness, source unit,
  target unit, absolute zero, then conversion.
- Reject booleans as numeric values even though `bool` subclasses `int`.
- Reject `NaN`, positive infinity, and negative infinity with
  `NON_FINITE_NUMBER`.
- Enforce absolute zero per scale: Celsius `-273.15`, Fahrenheit `-459.67`,
  Kelvin `0.0`; allow a `1e-9` tolerance for floating-point boundary noise.
- Reject values below absolute zero with `BELOW_ABSOLUTE_ZERO`, a null result,
  and a formula beginning with `Error:`.
- Apply absolute-zero validation to same-unit requests as well as cross-scale
  requests.
- Round every successful result to two decimal places using Python's
  half-to-even `round`, including same-unit normalization.
- Normalize negative zero to positive `0.0` so results and formulas never show
  `-0`.
- Same-unit conversions return the rounded value and a formula containing
  `No conversion needed`.
- Successful cross-scale formulas use
  `{value} {from} -> {result} {to} ({equation})`.
- Return structured validation failures instead of raising from
  `convert_temperature`; direct formula helpers assume valid inputs.
- Preserve batch input order and report malformed entries with their index.
- Keep the implementation deterministic, stdlib-only, offline, and free of
  filesystem, network, clock, environment, and randomness side effects.

## Workflow

```mermaid
flowchart TD
    A[Value and units] --> B{Value is int or float and not bool?}
    B -->|no| E1[Return INVALID_NUMBER]
    B -->|yes| C{Value is finite?}
    C -->|no| E2[Return NON_FINITE_NUMBER]
    C -->|yes| D{Source unit valid?}
    D -->|no| E3[Return INVALID_SOURCE_UNIT]
    D -->|yes| F{Target unit valid?}
    F -->|no| E4[Return INVALID_TARGET_UNIT]
    F -->|yes| G{Value at or above absolute zero?}
    G -->|no| E5[Return BELOW_ABSOLUTE_ZERO]
    G -->|yes| H{Source equals target?}
    H -->|yes| I[Round and normalize negative zero]
    H -->|no| J[Convert through canonical Celsius path]
    J --> I
    I --> K[Format audit formula]
    K --> L[Return ok result dictionary]
```

## Python

### Core implementation

```python
"""Deterministic temperature conversion with validation and audit formulas."""

from __future__ import annotations

import math
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any

SUPPORTED_UNITS: tuple[str, ...] = ("C", "F", "K")
ROUNDING_DECIMALS: int = 2
ABSOLUTE_ZERO_TOLERANCE: float = 1e-9

UNIT_ALIASES: dict[str, str] = {
    "C": "C",
    "CELSIUS": "C",
    "F": "F",
    "FAHRENHEIT": "F",
    "K": "K",
    "KELVIN": "K",
}

ABSOLUTE_ZERO: dict[str, float] = {
    "C": -273.15,
    "F": -459.67,
    "K": 0.0,
}

PAIR_FORMULAS: dict[tuple[str, str], str] = {
    ("C", "F"): "F = (C * 9/5) + 32",
    ("C", "K"): "K = C + 273.15",
    ("F", "C"): "C = (F - 32) * 5/9",
    ("F", "K"): "K = ((F - 32) * 5/9) + 273.15",
    ("K", "C"): "C = K - 273.15",
    ("K", "F"): "F = ((K - 273.15) * 9/5) + 32",
}


@dataclass(frozen=True, slots=True)
class ValidationIssue:
    """Structured validation finding with a stable machine-readable code."""

    code: str
    message: str
    field: str = ""

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable representation of the issue."""
        return {"code": self.code, "message": self.message, "field": self.field}


def celsius_to_fahrenheit(c: float) -> float:
    """Convert a Celsius value to Fahrenheit using the raw formula."""
    return (c * 9 / 5) + 32


def fahrenheit_to_celsius(f: float) -> float:
    """Convert a Fahrenheit value to Celsius using the raw formula."""
    return (f - 32) * 5 / 9


def celsius_to_kelvin(c: float) -> float:
    """Convert a Celsius value to Kelvin using the raw formula."""
    return c + 273.15


def kelvin_to_celsius(k: float) -> float:
    """Convert a Kelvin value to Celsius using the raw formula."""
    return k - 273.15


def _parse_unit(
    unit: Any, label: str, code: str, field: str
) -> tuple[str | None, ValidationIssue | None]:
    """Normalize one unit value and return a diagnostic when it is invalid."""
    if not isinstance(unit, str):
        message = f"Invalid {label} '{unit}'. Use C, F, or K."
        return None, ValidationIssue(code, message, field)
    canonical = UNIT_ALIASES.get(unit.strip().upper())
    if canonical is None:
        message = f"Invalid {label} '{unit}'. Use C, F, or K."
        return None, ValidationIssue(code, message, field)
    return canonical, None


def normalize_unit(unit: str) -> str:
    """Return the canonical C, F, or K symbol for a supported unit alias."""
    canonical, issue = _parse_unit(unit, "unit", "INVALID_UNIT", "unit")
    if issue is not None:
        raise ValueError(issue.message)
    assert canonical is not None
    return canonical


def _validate_value(value: Any) -> ValidationIssue | None:
    """Validate that a temperature value is a finite non-boolean number."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        message = (
            f"Temperature value must be a real number, got {type(value).__name__}."
        )
        return ValidationIssue("INVALID_NUMBER", message, "value")
    if not math.isfinite(float(value)):
        return ValidationIssue(
            "NON_FINITE_NUMBER", "Temperature value must be finite.", "value"
        )
    return None


def _round_result(value: float) -> float:
    """Round to configured decimals and normalize negative zero to 0.0."""
    rounded = round(float(value), ROUNDING_DECIMALS)
    return 0.0 if rounded == 0 else rounded


def _format_number(value: int | float) -> str:
    """Render a compact deterministic decimal for audit formulas."""
    number = float(value)
    if number == 0:
        return "0"
    rendered = format(number, ".12g")
    return "0" if rendered == "-0" else rendered


def _build_result(
    result: float | None,
    formula: str,
    *,
    ok: bool,
    error_code: str | None = None,
    error: str | None = None,
    from_unit: str | None = None,
    to_unit: str | None = None,
) -> dict[str, Any]:
    """Build the stable conversion result envelope."""
    return {
        "result": result,
        "formula": formula,
        "ok": ok,
        "error_code": error_code,
        "error": error,
        "from_unit": from_unit,
        "to_unit": to_unit,
    }


def _error_result(
    issue: ValidationIssue,
    *,
    from_unit: str | None = None,
    to_unit: str | None = None,
) -> dict[str, Any]:
    """Build a structured error result whose formula carries the message."""
    return _build_result(
        None,
        f"Error: {issue.message}",
        ok=False,
        error_code=issue.code,
        error=issue.message,
        from_unit=from_unit,
        to_unit=to_unit,
    )


def _to_celsius(value: float, unit: str) -> float:
    """Convert a value in a canonical scale to Celsius internally."""
    if unit == "C":
        return value
    if unit == "F":
        return fahrenheit_to_celsius(value)
    return kelvin_to_celsius(value)


def _from_celsius(value: float, unit: str) -> float:
    """Convert a Celsius value to a canonical target scale."""
    if unit == "C":
        return value
    if unit == "F":
        return celsius_to_fahrenheit(value)
    return celsius_to_kelvin(value)


def convert_temperature(value: float, from_unit: str, to_unit: str) -> dict[str, Any]:
    """
    Convert a temperature value between Celsius, Fahrenheit, and Kelvin.

    Args:
        value: Finite numeric temperature to convert; booleans are rejected.
        from_unit: Source unit symbol or alias such as C, celsius, F, or K.
        to_unit: Target unit symbol or alias such as C, F, fahrenheit, or K.

    Returns:
        A JSON-serializable dict with result, formula, ok, error_code, error,
        from_unit, and to_unit keys. Validation errors set result to None.
    """
    value_issue = _validate_value(value)
    if value_issue is not None:
        return _error_result(value_issue)

    source_unit, source_issue = _parse_unit(
        from_unit, "source unit", "INVALID_SOURCE_UNIT", "from_unit"
    )
    if source_issue is not None:
        return _error_result(source_issue)

    target_unit, target_issue = _parse_unit(
        to_unit, "target unit", "INVALID_TARGET_UNIT", "to_unit"
    )
    if target_issue is not None:
        return _error_result(target_issue, from_unit=source_unit)

    assert source_unit is not None and target_unit is not None
    numeric = float(value)
    minimum = ABSOLUTE_ZERO[source_unit]
    if numeric < minimum - ABSOLUTE_ZERO_TOLERANCE:
        message = (
            f"{_format_number(numeric)} {source_unit} is below absolute zero "
            f"({_format_number(minimum)} {source_unit})."
        )
        issue = ValidationIssue("BELOW_ABSOLUTE_ZERO", message, "value")
        return _error_result(issue, from_unit=source_unit, to_unit=target_unit)

    if source_unit == target_unit:
        rounded = _round_result(numeric)
        formula = (
            f"No conversion needed: {_format_number(numeric)} {source_unit} = "
            f"{_format_number(rounded)} {target_unit}"
        )
        return _build_result(
            rounded,
            formula,
            ok=True,
            from_unit=source_unit,
            to_unit=target_unit,
        )

    celsius_value = _to_celsius(numeric, source_unit)
    raw_result = _from_celsius(celsius_value, target_unit)
    rounded = _round_result(raw_result)
    equation = PAIR_FORMULAS[(source_unit, target_unit)]
    formula = (
        f"{_format_number(numeric)} {source_unit} -> "
        f"{_format_number(rounded)} {target_unit} ({equation})"
    )
    return _build_result(
        rounded,
        formula,
        ok=True,
        from_unit=source_unit,
        to_unit=target_unit,
    )


def convert_temperature_batch(
    entries: Iterable[Mapping[str, Any]],
    *,
    default_from_unit: str | None = None,
    default_to_unit: str | None = None,
) -> list[dict[str, Any]]:
    """
    Convert a batch of temperature entry mappings in input order.

    Each mapping may provide value, from_unit, and to_unit. Missing units fall
    back to default_from_unit and default_to_unit. Malformed entries produce a
    structured error item instead of stopping the batch.
    """
    if isinstance(entries, (str, bytes)) or not isinstance(entries, Iterable):
        issue = ValidationIssue(
            "INVALID_BATCH", "entries must be an iterable of mappings.", "entries"
        )
        return [_error_result(issue)]

    results: list[dict[str, Any]] = []
    for index, entry in enumerate(entries):
        if not isinstance(entry, Mapping):
            issue = ValidationIssue(
                "INVALID_BATCH_ENTRY",
                f"Batch entry {index} must be a mapping.",
                f"entries[{index}]",
            )
            item = _error_result(issue)
        else:
            from_unit = entry.get("from_unit", default_from_unit)
            to_unit = entry.get("to_unit", default_to_unit)
            item = convert_temperature(entry.get("value"), from_unit, to_unit)
        item["index"] = index
        results.append(item)
    return results
```

## Tests

### Input

```yaml
value: 100
from_unit: C
to_unit: F
```

### Expected

```yaml
result: 212.0
formula: "100 C -> 212 F (F = (C * 9/5) + 32)"
ok: true
```

### Test Assertions

```python
def test_direct_conversion_helpers() -> None:
    """Raw formula helpers match the canonical reference values."""
    assert celsius_to_fahrenheit(0) == 32.0
    assert celsius_to_fahrenheit(100) == 212.0
    assert celsius_to_fahrenheit(-40) == -40.0
    assert fahrenheit_to_celsius(32) == 0.0
    assert fahrenheit_to_celsius(212) == 100.0
    assert fahrenheit_to_celsius(-40) == -40.0
    assert celsius_to_kelvin(0) == 273.15
    assert celsius_to_kelvin(-273.15) == 0.0
    assert kelvin_to_celsius(273.15) == 0.0
    assert kelvin_to_celsius(0) == -273.15


def test_six_scale_pairs() -> None:
    """Every ordered pair of supported scales converts consistently."""
    assert convert_temperature(0, "C", "F")["result"] == 32.0
    assert convert_temperature(100, "C", "K")["result"] == 373.15
    assert convert_temperature(212, "F", "C")["result"] == 100.0
    assert convert_temperature(32, "F", "K")["result"] == 273.15
    assert convert_temperature(373.15, "K", "C")["result"] == 100.0
    assert convert_temperature(273.15, "K", "F")["result"] == 32.0


def test_negative_forty_crosses_c_and_f() -> None:
    """The Celsius and Fahrenheit scales intersect at minus forty."""
    result = convert_temperature(-40, "C", "F")
    assert result["result"] == -40.0
    assert result["formula"] == "-40 C -> -40 F (F = (C * 9/5) + 32)"
    reverse = convert_temperature(-40, "F", "C")
    assert reverse["result"] == -40.0


def test_same_unit_normalization() -> None:
    """Same-unit requests validate, round, and report no conversion needed."""
    result = convert_temperature(100, "C", "C")
    assert result["result"] == 100.0
    assert result["formula"] == "No conversion needed: 100 C = 100 C"
    assert result["ok"] is True
    rounded = convert_temperature(36.789, "c", "C")
    assert rounded["result"] == 36.79
    assert "No conversion needed" in rounded["formula"]
    zero = convert_temperature(-0.0, "C", "C")
    assert str(zero["result"]) == "0.0"
    assert zero["formula"] == "No conversion needed: 0 C = 0 C"


def test_unit_alias_normalization() -> None:
    """Unit symbols and aliases are trimmed and matched case-insensitively."""
    result = convert_temperature(100, " c ", "fahrenheit")
    assert result["result"] == 212.0
    assert result["from_unit"] == "C"
    assert result["to_unit"] == "F"
    assert result["ok"] is True
    assert convert_temperature(32, "Fahrenheit", "celsius")["result"] == 0.0
    assert convert_temperature(273.15, "KELVIN", "C")["result"] == 0.0
    assert normalize_unit(" kelvin ") == "K"
    assert normalize_unit("celsius") == "C"


def test_invalid_units_are_structured() -> None:
    """Invalid source and target units return stable diagnostic fields."""
    bad_source = convert_temperature(100, "X", "C")
    assert bad_source["result"] is None
    assert bad_source["ok"] is False
    assert bad_source["error_code"] == "INVALID_SOURCE_UNIT"
    assert bad_source["formula"].startswith("Error: Invalid source unit")
    assert bad_source["from_unit"] is None and bad_source["to_unit"] is None
    bad_target = convert_temperature(100, "C", "X")
    assert bad_target["result"] is None
    assert bad_target["ok"] is False
    assert bad_target["error_code"] == "INVALID_TARGET_UNIT"
    assert "Invalid target unit" in bad_target["formula"]
    assert bad_target["from_unit"] == "C" and bad_target["to_unit"] is None
    for bad_unit in ("", "   ", None, 7, "rankine", "degC"):
        out = convert_temperature(100, bad_unit, "C")
        assert out["ok"] is False
        assert out["error_code"] == "INVALID_SOURCE_UNIT"
        assert out["result"] is None


def test_numeric_validation() -> None:
    """Booleans, non-numbers, NaN, and infinities are rejected."""
    for bad in (True, False, None, "100", [], {}):
        out = convert_temperature(bad, "C", "F")
        assert out["result"] is None
        assert out["ok"] is False
        assert out["error_code"] == "INVALID_NUMBER"
        assert out["formula"].startswith("Error:")
        assert out["error"]
    for bad in (float("nan"), float("inf"), float("-inf")):
        out = convert_temperature(bad, "C", "F")
        assert out["result"] is None
        assert out["ok"] is False
        assert out["error_code"] == "NON_FINITE_NUMBER"
        assert out["error"]


def test_validation_order_prefers_number_checks() -> None:
    """Numeric validation runs before unit validation."""
    out = convert_temperature(True, "X", "Y")
    assert out["error_code"] == "INVALID_NUMBER"
    out = convert_temperature(100, "C", "Y")
    assert out["error_code"] == "INVALID_TARGET_UNIT"


def test_absolute_zero_enforcement() -> None:
    """Values below each scale's absolute zero are rejected."""
    cases = (
        (-273.16, "C"),
        (-500, "C"),
        (-459.68, "F"),
        (-1000, "F"),
        (-0.01, "K"),
        (-1, "K"),
    )
    for value, unit in cases:
        out = convert_temperature(value, unit, "K")
        assert out["result"] is None
        assert out["ok"] is False
        assert out["error_code"] == "BELOW_ABSOLUTE_ZERO"
        assert "below absolute zero" in out["formula"]
        assert out["error"] and "absolute zero" in out["error"]
        assert out["from_unit"] == unit and out["to_unit"] == "K"
    same_unit = convert_temperature(-300, "C", "C")
    assert same_unit["error_code"] == "BELOW_ABSOLUTE_ZERO"
    assert same_unit["result"] is None


def test_absolute_zero_boundaries_are_valid() -> None:
    """Exact absolute-zero values convert and normalize negative zero."""
    kelvin = convert_temperature(-273.15, "C", "K")
    assert kelvin["result"] == 0.0 and str(kelvin["result"]) == "0.0"
    fahrenheit = convert_temperature(-459.67, "F", "K")
    assert fahrenheit["result"] == 0.0 and str(fahrenheit["result"]) == "0.0"
    assert convert_temperature(0, "K", "C")["result"] == -273.15
    assert convert_temperature(0, "K", "F")["result"] == -459.67
    assert convert_temperature(-273.15, "C", "F")["result"] == -459.67
    assert convert_temperature(-459.67, "F", "C")["result"] == -273.15
    assert convert_temperature(0, "K", "K")["result"] == 0.0


def test_rounding_to_two_decimals() -> None:
    """Conversions use half-to-even rounding to two decimal places."""
    assert convert_temperature(36.6, "C", "F")["result"] == 97.88
    assert convert_temperature(100, "F", "C")["result"] == 37.78
    assert convert_temperature(37.0, "C", "F")["result"] == 98.6
    assert convert_temperature(98.6, "F", "C")["result"] == 37.0
    assert convert_temperature(37.5, "C", "F")["result"] == 99.5


def test_success_formula_audit_text() -> None:
    """Success envelopes carry the exact formula and error metadata."""
    result = convert_temperature(100, "C", "F")
    assert result["formula"] == "100 C -> 212 F (F = (C * 9/5) + 32)"
    assert result["ok"] is True
    assert result["error_code"] is None and result["error"] is None
    assert result["from_unit"] == "C" and result["to_unit"] == "F"
    f_to_k = convert_temperature(32, "F", "K")
    assert f_to_k["formula"] == (
        "32 F -> 273.15 K (K = ((F - 32) * 5/9) + 273.15)"
    )
    k_to_f = convert_temperature(273.15, "K", "F")
    assert k_to_f["formula"] == (
        "273.15 K -> 32 F (F = ((K - 273.15) * 9/5) + 32)"
    )


def test_batch_conversion_preserves_order() -> None:
    """Batch conversion keeps order, indexes, and per-entry results."""
    entries = [
        {"value": 0, "from_unit": "C", "to_unit": "F"},
        {"value": 32, "from_unit": "F", "to_unit": "C"},
        {"value": 273.15, "from_unit": "K", "to_unit": "K"},
    ]
    results = convert_temperature_batch(entries)
    assert [item["index"] for item in results] == [0, 1, 2]
    assert [item["result"] for item in results] == [32.0, 0.0, 273.15]
    assert all(item["ok"] is True for item in results)


def test_batch_defaults_and_malformed_entries() -> None:
    """Batch defaults apply and malformed entries become error items."""
    results = convert_temperature_batch(
        [
            {"value": 100},
            "not-a-mapping",
            {"value": 0},
            {"value": 5, "from_unit": "X", "to_unit": "C"},
            {"from_unit": "C", "to_unit": "F"},
        ],
        default_from_unit="C",
        default_to_unit="F",
    )
    assert len(results) == 5
    assert results[0]["result"] == 212.0 and results[0]["index"] == 0
    assert results[1]["error_code"] == "INVALID_BATCH_ENTRY"
    assert results[1]["index"] == 1 and results[1]["result"] is None
    assert results[2]["result"] == 32.0 and results[2]["index"] == 2
    assert results[3]["error_code"] == "INVALID_SOURCE_UNIT"
    assert results[4]["error_code"] == "INVALID_NUMBER"
    assert results[4]["index"] == 4
    for bad_entries in ("not-a-list", b"bytes", 42, None):
        out = convert_temperature_batch(bad_entries)
        assert len(out) == 1
        assert out[0]["ok"] is False
        assert out[0]["error_code"] == "INVALID_BATCH"


def test_results_are_deterministic_and_serializable() -> None:
    """Equal calls return equal JSON-serializable results."""
    import json

    first = convert_temperature(98.6, "F", "C")
    second = convert_temperature(98.6, "F", "C")
    assert first == second
    assert first["result"] == 37.0
    assert json.loads(json.dumps(first)) == first
    failed = convert_temperature(-500, "C", "F")
    assert json.loads(json.dumps(failed)) == failed
    batch = convert_temperature_batch([{"value": 20, "from_unit": "C", "to_unit": "F"}])
    assert json.loads(json.dumps(batch)) == batch


def test_normalize_unit_rejects_unsupported_values() -> None:
    """The public unit normalizer raises ValueError for invalid input."""
    assert normalize_unit("celsius") == "C"
    assert normalize_unit(" F ") == "F"
    for bad in ("X", "", None, 12):
        try:
            normalize_unit(bad)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {bad!r}")
```

## Examples

### Basic conversions

```python
result = convert_temperature(100, "C", "F")
print(result["result"])
print(result["formula"])

print(convert_temperature(32, "F", "C")["result"])
print(convert_temperature(0, "C", "K")["result"])
print(convert_temperature(273.15, "K", "F")["result"])
```

### Absolute zero validation

```python
blocked = convert_temperature(-300, "C", "K")
print(blocked["ok"], blocked["error_code"])
print(blocked["formula"])

at_zero = convert_temperature(-273.15, "C", "K")
print(at_zero["result"], at_zero["ok"])
```

### Aliases and same-unit normalization

```python
print(convert_temperature(100, " c ", "fahrenheit"))
print(convert_temperature(36.789, "C", "C"))
print(convert_temperature(-0.0, "C", "C"))
```

### Batch conversion

```python
rows = [
    {"value": 0, "from_unit": "C", "to_unit": "F"},
    {"value": 32, "from_unit": "F", "to_unit": "C"},
    {"value": -500, "from_unit": "C", "to_unit": "K"},
    {"value": 273.15, "from_unit": "K", "to_unit": "F"},
]
for item in convert_temperature_batch(rows):
    print(item["index"], item["ok"], item["result"], item["error_code"])
```

### Batch defaults and malformed entries

```python
results = convert_temperature_batch(
    [{"value": 100}, "not-a-mapping", {"value": 0}],
    default_from_unit="C",
    default_to_unit="F",
)
for item in results:
    print(item["index"], item["result"], item["error_code"])
```

## Conformance

- `convert_temperature(value, from_unit, to_unit)` preserves the `result` and
  `formula` keys and adds `ok`, `error_code`, `error`, `from_unit`, and
  `to_unit`.
- `celsius_to_fahrenheit`, `fahrenheit_to_celsius`, `celsius_to_kelvin`, and
  `kelvin_to_celsius` remain available as pure formula helpers.
- Unit parsing accepts `C`/`celsius`, `F`/`fahrenheit`, and `K`/`kelvin` with
  surrounding whitespace and any letter case.
- Validation order is numeric type, finiteness, source unit, target unit,
  absolute zero, then conversion.
- Booleans are rejected as numeric values and non-finite values return
  `NON_FINITE_NUMBER`.
- Absolute zero thresholds are Celsius `-273.15`, Fahrenheit `-459.67`, and
  Kelvin `0.0`, with a `1e-9` comparison tolerance.
- Values below absolute zero return `result` as `None`, `ok` as `False`, and an
  `Error:` formula.
- Successful conversions are rounded to two decimal places and negative zero is
  normalized to positive `0.0`.
- Same-unit requests are validated, rounded, and report
  `No conversion needed`.
- Failure dictionaries carry stable error codes and human-readable messages.
- Batch conversion preserves order, adds zero-based indexes, never short
  circuits, and reports malformed entries as structured items.
- Results are deterministic, JSON-serializable, stdlib-only, and free of I/O,
  network, clock, environment, and randomness side effects.
- Every Python test in this module compiles and passes against the reference
  implementation.

## Failure Modes

| Condition | Error code | Result behavior | Remedy |
|-----------|------------|-----------------|--------|
| Value is bool, null, string, or container | `INVALID_NUMBER` | Null result, `Error:` formula | Pass a finite int or float |
| Value is NaN or positive/negative infinity | `NON_FINITE_NUMBER` | Null result, `Error:` formula | Reject or sanitize non-finite readings |
| Source unit missing or unknown | `INVALID_SOURCE_UNIT` | Null result, units unresolved | Use C, F, K, or a documented alias |
| Target unit missing or unknown | `INVALID_TARGET_UNIT` | Null result, source unit retained | Use C, F, K, or a documented alias |
| Value below scale absolute zero | `BELOW_ABSOLUTE_ZERO` | Null result, absolute-zero formula | Clamp or correct the sensor input |
| Batch container is string, bytes, or not iterable | `INVALID_BATCH` | Single error item | Pass a list, tuple, or generator |
| Batch item is not a mapping | `INVALID_BATCH_ENTRY` | Indexed error item for that position | Pass mapping entries |
| Batch entry omits units and has no default | `INVALID_SOURCE_UNIT` or `INVALID_TARGET_UNIT` | Indexed error item | Supply units or batch defaults |
| Value sits just below threshold from float noise | None within tolerance | Accepted and normalized | No action within `1e-9` |

## Quick Reference

| Function or Class | Purpose |
|-------------------|---------|
| `celsius_to_fahrenheit(c)` | Raw Celsius to Fahrenheit formula |
| `fahrenheit_to_celsius(f)` | Raw Fahrenheit to Celsius formula |
| `celsius_to_kelvin(c)` | Raw Celsius to Kelvin formula |
| `kelvin_to_celsius(k)` | Raw Kelvin to Celsius formula |
| `normalize_unit(unit)` | Canonical C, F, or K symbol; raises `ValueError` |
| `convert_temperature(value, from_unit, to_unit)` | Validated, rounded conversion envelope |
| `convert_temperature_batch(entries, ...)` | Ordered batch conversion with index metadata |
| `ValidationIssue(code, message, field)` | Structured diagnostic with `to_dict()` |

| Constant | Value |
|----------|-------|
| Supported units | `C`, `F`, `K` |
| Accepted aliases | `celsius`, `fahrenheit`, `kelvin` |
| Rounding | Two decimal places, half-to-even |
| Absolute zero | `C` -273.15, `F` -459.67, `K` 0.0 |
| Boundary tolerance | `1e-9` |
| Success keys | `result`, `formula`, `ok`, `error_code`, `error`, `from_unit`, `to_unit` |
| Error codes | `INVALID_NUMBER`, `NON_FINITE_NUMBER`, `INVALID_SOURCE_UNIT`, `INVALID_TARGET_UNIT`, `BELOW_ABSOLUTE_ZERO`, `INVALID_BATCH`, `INVALID_BATCH_ENTRY` |

## Related Modules

- `calculator` — arithmetic operations with structured validation and errors
- `string-utils` — basic string manipulation utilities in the same project
- `text-transform` — sibling deterministic text utility with the same envelope style
- `password-gen` — secure random password generation in the same project
- `data-pipeline` — advanced batch validation and diagnostic conventions

## References

- [MAM specification](../../../../spec/SPEC.md) — frontmatter, sections, and conformance levels
- [MAM source format](../../../../plan-doc/full-mam.md) — canonical module layout and examples
- [Python section contract](../../../../spec/sections/python.md) — executable Python guidance
- [Tests section contract](../../../../spec/sections/tests.md) — test organization guidance
- [ETL data pipeline reference](../../advanced/modules/data-pipeline.mam) — structured diagnostics style
- [NIST SI temperature units](https://www.nist.gov/pml/owm/si-units-temperature) — Kelvin scale reference
