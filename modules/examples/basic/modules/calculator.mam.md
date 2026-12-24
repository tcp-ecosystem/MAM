---
# MAM Metadata
id: calculator
name: Calculator
version: 2.0.0
type: module

author: MAM Team

description: >
  Performs validated arithmetic, safe expression evaluation, and batch
  calculations with configurable precision and structured error results.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - arithmetic
  - calculator

dependencies: []

capabilities:
  - calculate

permissions:
  filesystem:
    - read
---

# Calculator

## Purpose

A production oriented arithmetic module that keeps the original `add`,
`subtract`, `multiply`, `divide`, and `calculate` functions while enforcing the
numeric rules a reliable calculator needs: booleans are rejected, only finite
numbers are accepted, division by zero and unknown operations return structured
error results instead of raising, results are rounded deterministically, and a
safe recursive descent expression evaluator handles precedence and parentheses
without using `eval`.

Every public calculation returns a dictionary with `result` and
`operation_performed` keys, augmented with `ok`, `error`, and `diagnostics`
fields so callers can branch on machine readable error codes.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| operation | string | Yes | One of `add`, `subtract`, `multiply`, `divide` |
| a | number | Yes | First finite operand, integer or float, never boolean |
| b | number | Yes | Second finite operand, integer or float, never boolean |
| precision | int | No | Rounding precision from 0 to 15, defaults to 10 |
| expression | string | No | Arithmetic expression for `evaluate_expression` |
| operations | list | No | Batch request sequence for `calculate_many` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` on success and `false` on validation or arithmetic error |
| result | number or null | Rounded calculation result, or null when an error occurred |
| operation_performed | string | Human readable operation trace or `Error: ...` message |
| operation | string or null | Normalized operation identifier |
| precision | int | Applied rounding precision where supported |
| error | object or null | Structured error with code, message, field, and severity |
| diagnostics | list | Zero or one structured diagnostic records for single calculations |

## Capabilities

### calculate

Validate operands and operation names, execute bounded arithmetic, safely
evaluate infix expressions, and evaluate batches of requests while returning
stable result and diagnostic shapes.

## Rules

- Division by zero MUST return an error dictionary from `calculate` and MUST NOT raise.
- Unknown operations MUST return an error dictionary from `calculate` and MUST NOT raise.
- Booleans, strings, nulls, complex numbers, NaN, and infinity MUST be rejected as operands.
- Low-level helpers MUST raise `CalculationError` with a documented code on invalid operands.
- `divide(a, 0)` MUST keep returning the string `Error: Division by zero` for compatibility.
- Results MUST be rounded to the configured precision, default 10 decimal places.
- Negative zero MUST be normalized to positive zero for deterministic output.
- Expressions MUST be parsed without `eval`, support `+ - * /` and parentheses, and be bounded in length, tokens, and nesting.
- Expression division by zero MUST report `DIVISION_BY_ZERO` with a structured error.

## Workflow

```mermaid
flowchart TD
    A[operation, a, b] --> B[Validate operation name]
    B --> C{known operation}
    C -->|no| D[Return UNKNOWN_OPERATION error dict]
    C -->|yes| E[Validate precision]
    E --> F[Validate finite operands]
    F --> G{operand error}
    G -->|yes| H[Return INVALID_NUMBER or NON_FINITE_NUMBER]
    G -->|no| I[Execute arithmetic]
    I --> J{divide by zero}
    J -->|yes| K[Return DIVISION_BY_ZERO error dict]
    J -->|no| L[Round and normalize result]
    L --> M[Return ok true result dict]
```

## Python

### Error Model and Numeric Validation

```python
"""Production arithmetic module with structured validation and safe evaluation."""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
import math
import re
from typing import Any

Number = int | float
DEFAULT_PRECISION = 10
MIN_PRECISION = 0
MAX_PRECISION = 15
MAX_EXPRESSION_LENGTH = 256
MAX_EXPRESSION_TOKENS = 128
MAX_EXPRESSION_DEPTH = 32
OPERATION_SYMBOLS: dict[str, str] = {
    "add": "+",
    "subtract": "-",
    "multiply": "*",
    "divide": "/",
}


class CalculationError(ValueError):
    """Raised when an operand, precision, or expression is invalid."""

    def __init__(self, code: str, message: str, field: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field


@dataclass(frozen=True)
class Diagnostic:
    """Structured error record used inside result dictionaries."""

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


def _diagnostic(code: str, message: str, field: str | None = None) -> dict[str, Any]:
    """Create a serialized diagnostic with the module's standard shape."""
    return Diagnostic(code=code, message=message, field=field).as_dict()


def _validate_number(value: Any, field: str) -> Number:
    """Return a valid finite number or raise CalculationError."""
    if isinstance(value, bool):
        raise CalculationError("INVALID_NUMBER", f"{field} must be a number, not bool", field)
    if not isinstance(value, (int, float)):
        raise CalculationError(
            "INVALID_NUMBER",
            f"{field} must be int or float, got {type(value).__name__}",
            field,
        )
    if isinstance(value, float) and not math.isfinite(value):
        raise CalculationError(
            "NON_FINITE_NUMBER",
            f"{field} must be finite; NaN and infinity are rejected",
            field,
        )
    if isinstance(value, int):
        try:
            finite = math.isfinite(float(value))
        except OverflowError as exc:
            raise CalculationError(
                "NUMERIC_OVERFLOW",
                f"{field} exceeds the finite numeric range",
                field,
            ) from exc
        if not finite:
            raise CalculationError(
                "NUMERIC_OVERFLOW",
                f"{field} exceeds the finite numeric range",
                field,
            )
    return value


def _guard_result(value: Number, context: str) -> Number:
    """Reject non-finite arithmetic results such as overflowed products."""
    if isinstance(value, float) and not math.isfinite(value):
        raise CalculationError(
            "NUMERIC_OVERFLOW",
            f"{context} produced a non-finite result",
        )
    return value


def _validate_precision(precision: Any) -> int:
    """Validate the rounding precision range and reject booleans."""
    if isinstance(precision, bool) or not isinstance(precision, int):
        raise CalculationError(
            "INVALID_PRECISION",
            f"precision must be an integer between {MIN_PRECISION} and {MAX_PRECISION}",
            "precision",
        )
    if precision < MIN_PRECISION or precision > MAX_PRECISION:
        raise CalculationError(
            "INVALID_PRECISION",
            f"precision must be between {MIN_PRECISION} and {MAX_PRECISION}",
            "precision",
        )
    return precision


def round_result(value: Number, precision: int = DEFAULT_PRECISION) -> Number:
    """Round a validated number and normalize negative zero."""
    checked_precision = _validate_precision(precision)
    number = _validate_number(value, "value")
    rounded = round(number, checked_precision)
    if isinstance(rounded, float) and rounded == 0.0:
        return 0.0
    return rounded
```

### Core Arithmetic Operations

```python
def add(a: Number, b: Number) -> Number:
    """Return the validated sum of two operands."""
    left, right = _validate_number(a, "a"), _validate_number(b, "b")
    return _guard_result(left + right, "addition")


def subtract(a: Number, b: Number) -> Number:
    """Return the validated difference a - b."""
    left, right = _validate_number(a, "a"), _validate_number(b, "b")
    return _guard_result(left - right, "subtraction")


def multiply(a: Number, b: Number) -> Number:
    """Return the validated product of two operands."""
    left, right = _validate_number(a, "a"), _validate_number(b, "b")
    return _guard_result(left * right, "multiplication")


def divide(a: Number, b: Number) -> float | str:
    """Divide a by b, returning an error string when b is zero."""
    left, right = _validate_number(a, "a"), _validate_number(b, "b")
    if right == 0:
        return "Error: Division by zero"
    try:
        result = left / right
    except OverflowError as exc:
        raise CalculationError(
            "NUMERIC_OVERFLOW",
            "division produced a non-finite result",
        ) from exc
    return float(_guard_result(result, "division"))
```

### Calculation API

```python
def _error_result(operation: Any, diagnostic: dict[str, Any]) -> dict[str, Any]:
    """Build the canonical error dictionary for a single calculation."""
    return {
        "ok": False,
        "result": None,
        "operation_performed": f"Error: {diagnostic['message']}",
        "operation": operation if isinstance(operation, str) else None,
        "error": diagnostic,
        "diagnostics": [diagnostic],
    }


def calculate(
    operation: str,
    a: Number,
    b: Number,
    *,
    precision: int = DEFAULT_PRECISION,
) -> dict[str, Any]:
    """Calculate an arithmetic operation and return a structured result.

    Unknown operations, invalid operands, invalid precision, overflow, and
    division by zero are reported as `ok: false` dictionaries rather than
    exceptions so callers can validate input without try/except blocks.
    """
    if not isinstance(operation, str) or operation not in OPERATION_SYMBOLS:
        diagnostic = _diagnostic(
            "UNKNOWN_OPERATION",
            f"Unknown operation '{operation}'",
            "operation",
        )
        return _error_result(operation, diagnostic)
    try:
        checked_precision = _validate_precision(precision)
    except CalculationError as exc:
        return _error_result(operation, _diagnostic(exc.code, exc.message, exc.field))
    operations = {
        "add": add,
        "subtract": subtract,
        "multiply": multiply,
        "divide": divide,
    }
    try:
        raw = operations[operation](a, b)
    except CalculationError as exc:
        return _error_result(operation, _diagnostic(exc.code, exc.message, exc.field))
    if isinstance(raw, str):
        diagnostic = _diagnostic("DIVISION_BY_ZERO", "Division by zero", "b")
        return _error_result(operation, diagnostic)
    try:
        rounded = round_result(raw, checked_precision)
    except CalculationError as exc:
        return _error_result(operation, _diagnostic(exc.code, exc.message, exc.field))
    symbol = OPERATION_SYMBOLS[operation]
    return {
        "ok": True,
        "result": rounded,
        "operation_performed": f"{a} {symbol} {b} = {rounded}",
        "operation": operation,
        "operands": {"a": a, "b": b},
        "precision": checked_precision,
        "error": None,
        "diagnostics": [],
    }
```

### Safe Expression Evaluator

```python
_TOKEN_RE = re.compile(r"\d+(?:\.\d+)?|\.\d+|[()+\-*/]")


def tokenize_expression(expression: Any) -> list[str]:
    """Tokenize an arithmetic expression or raise CalculationError."""
    if not isinstance(expression, str):
        raise CalculationError(
            "INVALID_EXPRESSION",
            f"expression must be a string, got {type(expression).__name__}",
            "expression",
        )
    if len(expression) > MAX_EXPRESSION_LENGTH:
        raise CalculationError(
            "EXPRESSION_TOO_LONG",
            f"expression must be at most {MAX_EXPRESSION_LENGTH} characters",
            "expression",
        )
    tokens: list[str] = []
    position = 0
    while position < len(expression):
        char = expression[position]
        if char.isspace():
            position += 1
            continue
        match = _TOKEN_RE.match(expression, position)
        if match is None:
            raise CalculationError(
                "INVALID_EXPRESSION",
                f"unexpected character {char!r} at position {position}",
                "expression",
            )
        tokens.append(match.group(0))
        position = match.end()
        if len(tokens) > MAX_EXPRESSION_TOKENS:
            raise CalculationError(
                "EXPRESSION_TOO_COMPLEX",
                f"expression must use at most {MAX_EXPRESSION_TOKENS} tokens",
                "expression",
            )
    if not tokens:
        raise CalculationError(
            "EMPTY_EXPRESSION",
            "expression must not be empty",
            "expression",
        )
    return tokens


class _ExpressionParser:
    """Recursive-descent parser for + - * / with parentheses and unary signs."""

    def __init__(self, tokens: Sequence[str]) -> None:
        self.tokens = list(tokens)
        self.index = 0
        self.depth = 0

    def parse(self) -> float:
        """Parse the full token stream and require complete consumption."""
        value = self._parse_expression()
        if self.index != len(self.tokens):
            token = self.tokens[self.index]
            raise CalculationError(
                "INVALID_EXPRESSION",
                f"unexpected token {token!r}",
                "expression",
            )
        return float(value)

    def _peek(self) -> str | None:
        return self.tokens[self.index] if self.index < len(self.tokens) else None

    def _consume(self, expected: str | None = None) -> str:
        token = self._peek()
        if token is None or (expected is not None and token != expected):
            detail = f" {expected!r}" if expected is not None else ""
            raise CalculationError(
                "INVALID_EXPRESSION",
                f"expected{detail} at token {self.index + 1}",
                "expression",
            )
        self.index += 1
        return token

    def _apply_binary(self, operator: str, left: Number, right: Number) -> Number:
        if operator == "+":
            result = left + right
        elif operator == "-":
            result = left - right
        elif operator == "*":
            result = left * right
        else:
            if right == 0:
                raise CalculationError("DIVISION_BY_ZERO", "Division by zero", "expression")
            try:
                result = left / right
            except OverflowError as exc:
                raise CalculationError(
                    "NUMERIC_OVERFLOW",
                    "division produced a non-finite result",
                    "expression",
                ) from exc
        return _guard_result(result, "expression evaluation")

    def _parse_expression(self) -> Number:
        value = self._parse_term()
        while (operator := self._peek()) in ("+", "-"):
            self._consume()
            value = self._apply_binary(operator, value, self._parse_term())
        return value

    def _parse_term(self) -> Number:
        value = self._parse_factor()
        while (operator := self._peek()) in ("*", "/"):
            self._consume()
            value = self._apply_binary(operator, value, self._parse_factor())
        return value

    def _parse_factor(self) -> Number:
        token = self._peek()
        if token in ("+", "-"):
            self._consume()
            operand = self._parse_factor()
            return -operand if token == "-" else operand
        return self._parse_primary()

    def _parse_primary(self) -> Number:
        token = self._peek()
        if token == "(":
            self._consume("(")
            self.depth += 1
            if self.depth > MAX_EXPRESSION_DEPTH:
                raise CalculationError(
                    "EXPRESSION_TOO_COMPLEX",
                    f"expression nesting exceeds {MAX_EXPRESSION_DEPTH}",
                    "expression",
                )
            value = self._parse_expression()
            self._consume(")")
            self.depth -= 1
            return value
        if token is None:
            raise CalculationError(
                "INVALID_EXPRESSION",
                "unexpected end of expression",
                "expression",
            )
        if token in (")", "+", "-", "*", "/"):
            raise CalculationError(
                "INVALID_EXPRESSION",
                f"unexpected token {token!r}",
                "expression",
            )
        self._consume()
        try:
            number = float(token)
        except ValueError as exc:
            raise CalculationError(
                "INVALID_EXPRESSION",
                f"invalid number {token!r}",
                "expression",
            ) from exc
        if not math.isfinite(number):
            raise CalculationError(
                "NUMERIC_OVERFLOW",
                f"number {token!r} exceeds the finite range",
                "expression",
            )
        return number


def evaluate_expression(
    expression: str,
    *,
    precision: int = DEFAULT_PRECISION,
) -> dict[str, Any]:
    """Safely evaluate an arithmetic expression and return structured output."""
    try:
        checked_precision = _validate_precision(precision)
        tokens = tokenize_expression(expression)
        result = _ExpressionParser(tokens).parse()
        rounded = round_result(result, checked_precision)
    except CalculationError as exc:
        diagnostic = _diagnostic(exc.code, exc.message, exc.field)
        safe_precision = (
            precision
            if isinstance(precision, int) and not isinstance(precision, bool)
            else None
        )
        return {
            "ok": False,
            "result": None,
            "expression": expression if isinstance(expression, str) else None,
            "normalized_expression": None,
            "precision": safe_precision,
            "error": diagnostic,
            "diagnostics": [diagnostic],
        }
    return {
        "ok": True,
        "result": rounded,
        "expression": expression,
        "normalized_expression": " ".join(tokens),
        "precision": checked_precision,
        "error": None,
        "diagnostics": [],
    }
```

### Batch Calculations

```python
def calculate_many(
    operations: Sequence[Mapping[str, Any]],
    *,
    precision: int = DEFAULT_PRECISION,
) -> dict[str, Any]:
    """Evaluate a batch of calculation requests independently."""
    if isinstance(operations, (str, bytes)) or not isinstance(operations, Sequence):
        diagnostic = _diagnostic(
            "INVALID_BATCH",
            "operations must be a sequence of operation mappings",
            "operations",
        )
        return {
            "ok": False,
            "results": [],
            "summary": {"total": 0, "succeeded": 0, "failed": 0},
            "diagnostics": [diagnostic],
        }
    results: list[dict[str, Any]] = []
    for index, item in enumerate(operations):
        if not isinstance(item, Mapping):
            diagnostic = _diagnostic(
                "INVALID_BATCH_ITEM",
                f"operations[{index}] must be a mapping",
                f"operations[{index}]",
            )
            results.append(
                {
                    "ok": False,
                    "result": None,
                    "operation_performed": f"Error: {diagnostic['message']}",
                    "operation": None,
                    "error": diagnostic,
                    "diagnostics": [diagnostic],
                }
            )
            continue
        results.append(
            calculate(
                item.get("operation"),
                item.get("a"),
                item.get("b"),
                precision=precision,
            )
        )
    succeeded = sum(1 for result in results if result["ok"])
    diagnostics = [
        diagnostic for result in results for diagnostic in result["diagnostics"]
    ]
    return {
        "ok": succeeded == len(results),
        "results": results,
        "summary": {
            "total": len(results),
            "succeeded": succeeded,
            "failed": len(results) - succeeded,
        },
        "diagnostics": diagnostics,
    }
```

## Tests

### Input

```yaml
operation: add
a: 5
b: 3
```

### Expected

```yaml
result: 8
operation_performed: "5 + 3 = 8"
```

```python
def _expect_calculation_error(code, fn):
    try:
        fn()
    except CalculationError as exc:
        assert exc.code == code, (exc.code, code)
        return exc
    raise AssertionError(f"expected CalculationError {code}")


def test_direct_operations():
    assert add(2, 3) == 5
    assert subtract(10, 4) == 6
    assert multiply(6, 7) == 42
    assert divide(20, 4) == 5.0


def test_calculate_add():
    result = calculate("add", 5, 3)
    assert result["ok"] is True
    assert result["result"] == 8
    assert result["operation_performed"] == "5 + 3 = 8"
    assert result["error"] is None and result["diagnostics"] == []


def test_calculate_subtract_multiply_divide():
    assert calculate("subtract", 10, 4)["operation_performed"] == "10 - 4 = 6"
    assert calculate("multiply", 6, 7)["result"] == 42
    division = calculate("divide", 20, 4)
    assert division["result"] == 5.0
    assert division["operation_performed"] == "20 / 4 = 5.0"


def test_divide_floating_point_precision():
    result = calculate("divide", 10, 3)
    assert result["result"] == round(10 / 3, 10)
    assert result["ok"] is True


def test_divide_by_zero_returns_error_dict():
    result = calculate("divide", 10, 0)
    assert result["ok"] is False
    assert result["result"] is None
    assert result["operation_performed"] == "Error: Division by zero"
    assert result["error"]["code"] == "DIVISION_BY_ZERO"
    assert result["error"]["field"] == "b"
    assert result["diagnostics"] == [result["error"]]


def test_unknown_operation_returns_error_dict():
    result = calculate("modulo", 10, 3)
    assert result["ok"] is False
    assert result["result"] is None
    assert "Unknown operation" in result["operation_performed"]
    assert result["error"]["code"] == "UNKNOWN_OPERATION"


def test_non_string_operation_is_unknown():
    result = calculate(123, 10, 3)
    assert result["ok"] is False
    assert result["operation"] is None
    assert result["error"]["code"] == "UNKNOWN_OPERATION"


def test_boolean_operands_are_rejected():
    result = calculate("add", True, 2)
    assert result["ok"] is False
    assert result["error"]["code"] == "INVALID_NUMBER"
    assert result["error"]["field"] == "a"
    _expect_calculation_error("INVALID_NUMBER", lambda: add(True, 2))
    _expect_calculation_error("INVALID_NUMBER", lambda: multiply(2, False))


def test_non_numeric_operands_are_rejected():
    for bad in ("5", None, [1], {"a": 1}):
        result = calculate("add", bad, 2)
        assert result["ok"] is False
        assert result["error"]["code"] == "INVALID_NUMBER"
    _expect_calculation_error("INVALID_NUMBER", lambda: divide("10", 2))


def test_nan_and_infinity_are_rejected():
    for bad in (float("nan"), float("inf"), float("-inf")):
        result = calculate("add", bad, 1)
        assert result["ok"] is False
        assert result["error"]["code"] == "NON_FINITE_NUMBER"
        _expect_calculation_error("NON_FINITE_NUMBER", lambda value=bad: add(value, 1))


def test_negative_numbers():
    assert calculate("add", -5, -3)["result"] == -8
    assert calculate("subtract", -5, -3)["result"] == -2
    assert calculate("multiply", -5, 3)["result"] == -15
    assert calculate("divide", -10, 2)["result"] == -5.0


def test_floating_point_artifacts_are_rounded():
    result = calculate("add", 0.1, 0.2)
    assert result["result"] == 0.3
    assert result["operation_performed"] == "0.1 + 0.2 = 0.3"
    assert calculate("multiply", 1.1, 3)["result"] == 3.3


def test_negative_zero_is_normalized():
    result = calculate("multiply", -1, 0.0)
    assert result["result"] == 0.0
    assert math.copysign(1.0, result["result"]) == 1.0


def test_precision_option_and_validation():
    result = calculate("divide", 10, 3, precision=2)
    assert result["result"] == 3.33
    assert result["precision"] == 2
    for bad in (-1, 16, 1.5, True, "2"):
        invalid = calculate("add", 1, 2, precision=bad)
        assert invalid["ok"] is False
        assert invalid["error"]["code"] == "INVALID_PRECISION"


def test_overflow_returns_error():
    result = calculate("multiply", 1e308, 10.0)
    assert result["ok"] is False
    assert result["error"]["code"] == "NUMERIC_OVERFLOW"


def test_direct_divide_zero_keeps_string_contract():
    assert divide(10, 0) == "Error: Division by zero"


def test_round_result_normalizes_values():
    assert round_result(2.555, 2) == 2.56
    assert round_result(-0.0) == 0.0
    _expect_calculation_error("INVALID_PRECISION", lambda: round_result(1.5, 20))


def test_evaluate_expression_precedence_and_parentheses():
    assert evaluate_expression("2 + 3 * 4")["result"] == 14.0
    assert evaluate_expression("(2 + 3) * 4")["result"] == 20.0
    assert evaluate_expression("10 / 4")["result"] == 2.5
    assert evaluate_expression("-3 + 5")["result"] == 2.0
    assert evaluate_expression("2 * -3")["result"] == -6.0
    unary = evaluate_expression("--4")
    assert unary["result"] == 4.0


def test_evaluate_expression_rounding_and_normalization():
    result = evaluate_expression("10 / 3", precision=3)
    assert result["result"] == 3.333
    assert result["normalized_expression"] == "10 / 3"
    assert evaluate_expression(" 1 + 2 ")["normalized_expression"] == "1 + 2"


def test_evaluate_expression_errors():
    cases = (
        ("", "EMPTY_EXPRESSION"),
        ("   ", "EMPTY_EXPRESSION"),
        ("10 / 0", "DIVISION_BY_ZERO"),
        ("1 +", "INVALID_EXPRESSION"),
        ("2 + * 3", "INVALID_EXPRESSION"),
        ("(1 + 2", "INVALID_EXPRESSION"),
        ("1 + abc", "INVALID_EXPRESSION"),
        ("1 2", "INVALID_EXPRESSION"),
        ("1" * 300, "EXPRESSION_TOO_LONG"),
        ("(" * 40 + "1" + ")" * 40, "EXPRESSION_TOO_COMPLEX"),
    )
    for expression, code in cases:
        result = evaluate_expression(expression)
        assert result["ok"] is False, (expression, result)
        assert result["result"] is None
        assert result["error"]["code"] == code, (expression, result["error"])


def test_evaluate_expression_rejects_bad_types_and_precision():
    result = evaluate_expression(None)
    assert result["ok"] is False and result["error"]["code"] == "INVALID_EXPRESSION"
    invalid_precision = evaluate_expression("1 + 2", precision=True)
    assert invalid_precision["error"]["code"] == "INVALID_PRECISION"


def test_calculate_many_mixed_results():
    batch = calculate_many(
        [
            {"operation": "add", "a": 1, "b": 2},
            {"operation": "divide", "a": 1, "b": 0},
            {"operation": "multiply", "a": 3, "b": 4},
            "not-a-mapping",
        ]
    )
    assert batch["ok"] is False
    assert batch["summary"] == {"total": 4, "succeeded": 2, "failed": 2}
    assert batch["results"][0]["result"] == 3
    assert batch["results"][1]["error"]["code"] == "DIVISION_BY_ZERO"
    assert batch["results"][2]["result"] == 12
    assert batch["results"][3]["error"]["code"] == "INVALID_BATCH_ITEM"
    assert [item["code"] for item in batch["diagnostics"]] == [
        "DIVISION_BY_ZERO",
        "INVALID_BATCH_ITEM",
    ]


def test_calculate_many_rejects_bare_string():
    batch = calculate_many("1 + 2")
    assert batch["ok"] is False
    assert batch["diagnostics"][0]["code"] == "INVALID_BATCH"
```

## Examples

### Four Basic Operations

```python
for operation, a, b in (("add", 10, 5), ("subtract", 10, 5), ("multiply", 10, 5), ("divide", 10, 5)):
    result = calculate(operation, a, b)
    print(result["operation_performed"])
```

### Structured Errors

```python
print(calculate("divide", 10, 0)["operation_performed"])
print(calculate("modulo", 10, 3)["operation_performed"])
print(calculate("add", True, 2)["error"])
```

### Safe Expression Evaluation

```python
result = evaluate_expression("(2 + 3) * 4 - 6 / 3", precision=4)
print(result["normalized_expression"], "=", result["result"])
print(evaluate_expression("10 / (5 - 5)")["error"])
```

### Batch Processing

```python
batch = calculate_many([
    {"operation": "add", "a": 2, "b": 3},
    {"operation": "divide", "a": 9, "b": 0},
    {"operation": "divide", "a": 10, "b": 4, "precision": 4},
])
print(batch["summary"])
for item in batch["results"]:
    print(item["operation_performed"])
```

## Conformance

- [ ] Frontmatter preserves id `calculator`, version `2.0.0`, type `module`, author, license, runtime, tags, empty dependencies, capability `calculate`, and permissions.
- [ ] `add`, `subtract`, `multiply`, `divide`, and `calculate` remain available with compatible call signatures.
- [ ] `calculate` returns `result` and `operation_performed` keys for success and error cases.
- [ ] Unknown operations and division by zero return error dictionaries without raising.
- [ ] Booleans, non-numbers, NaN, and infinity are rejected with structured diagnostics.
- [ ] Rounding precision defaults to 10, supports 0-15, and normalizes negative zero.
- [ ] Expression evaluation supports precedence, parentheses, and unary signs without `eval`.
- [ ] Batch calculations report per-item results and aggregate diagnostics.
- [ ] All Python tests pass when code fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic / Error | Remedy |
|---------|-------|--------------------|--------|
| Unknown operation | Operation is not add, subtract, multiply, or divide | `UNKNOWN_OPERATION` | Use a documented operation name |
| Division by zero | Divisor is zero or negative zero | `DIVISION_BY_ZERO` | Validate divisor before calling |
| Boolean operand | Caller passes `True` or `False` | `INVALID_NUMBER` | Pass a real numeric value |
| Non-numeric operand | String, null, list, or mapping supplied | `INVALID_NUMBER` | Parse and validate numbers first |
| Non-finite operand | NaN, infinity, or overflowed integer | `NON_FINITE_NUMBER`, `NUMERIC_OVERFLOW` | Reject non-finite values at ingress |
| Overflowed result | Arithmetic exceeds finite float range | `NUMERIC_OVERFLOW` | Bound input magnitudes |
| Invalid precision | Precision outside 0-15, boolean, or non-integer | `INVALID_PRECISION` | Pass an integer from 0 to 15 |
| Malformed expression | Unexpected character, unbalanced parentheses, missing operand | `INVALID_EXPRESSION` | Validate expression syntax |
| Empty expression | Blank or whitespace-only expression | `EMPTY_EXPRESSION` | Provide an expression |
| Oversized expression | Too many characters, tokens, or nesting levels | `EXPRESSION_TOO_LONG`, `EXPRESSION_TOO_COMPLEX` | Simplify the expression |
| Invalid batch | Batch is a bare string or non-sequence | `INVALID_BATCH` | Pass a list of request mappings |
| Invalid batch item | Batch element is not a mapping | `INVALID_BATCH_ITEM` | Use `{operation, a, b}` mappings |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Add, subtract, multiply, divide | `add(a, b)`, `subtract(a, b)`, `multiply(a, b)`, `divide(a, b)` |
| Structured single calculation | `calculate(operation, a, b, precision=10)` |
| Safe expression evaluation | `evaluate_expression(expression, precision=10)` |
| Tokenize expression only | `tokenize_expression(expression)` |
| Batch calculations | `calculate_many(operations, precision=10)` |
| Round and normalize | `round_result(value, precision=10)` |
| Supported operations | `OPERATION_SYMBOLS` |
| Structured error type | `CalculationError`, `Diagnostic` |

## Related Modules

- [Basic System](../../system.mam) uses calculator semantics inside its demo orchestration.
- [Temperature Converter](temperature.mam) performs numeric conversions with two-decimal rounding.
- [Hello World](hello.mam) shares the structured ok/diagnostics response convention.
- [Password Generator](password-gen.mam) uses entropy and numeric option validation.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Outputs Section Specification](../../../../spec/sections/outputs.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
- [Basic Project README](../README.md)
