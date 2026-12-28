---
# MAM Metadata
id: example-stats-utils
name: Numeric Statistics Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic descriptive statistics over finite numeric samples: mean,
  median, percentile methods, sample and population variance, quartiles,
  fences, and outliers. Uses only the Python standard library with structured
  validation diagnostics and no I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - module
  - statistics
  - numeric
  - math

dependencies: []

capabilities:
  - compute_mean
  - compute_median
  - compute_percentile
  - describe_samples

permissions:
  filesystem:
    - read
---

# Numeric Statistics Module

## Purpose

Numeric Statistics Module provides a compact, deterministic statistics toolkit
for finite collections of real numbers. `compute_mean` uses compensated
summation for accuracy and handles overflow safely; `compute_median` computes
the classic middle value with overflow-resistant averaging for even counts;
`compute_percentile` supports five documented percentile definitions; and
`describe_samples` returns a frozen `SampleSummary` containing count, minimum,
maximum, range, sum, mean, median, quartiles, interquartile range, sample and
population variance and standard deviation, Tukey fences, and sorted outliers.

The module validates every input before computing. Samples may be any finite
iterable of integers or floats (excluding booleans), lists are never mutated,
and generators are consumed exactly once. Non-iterable values, mappings,
strings, sets (unordered), non-numeric or boolean elements, NaN, infinities,
values that overflow float conversion, excessive sample counts, empty
iterables, invalid percentiles, and unknown methods raise
`StatsValidationError`, a `ValueError` subclass with stable `code`, `field`,
and `message` attributes plus `to_dict()`.

All operations are pure, offline, standard-library-only, and deterministic:
identical sample sequences produce identical float results and identical
serialized summaries, independent of call order, locale, clock, or platform
environment. There is no logging, filesystem write, network access, or random
sampling. The numeric field conventions are explicit: `variance` and `stdev`
are the unbiased sample estimators dividing by `n - 1` (defined as `0.0` for a
single sample), while `population_variance` and `population_stdev` divide by
`n`; quartiles use the selected percentile method with `linear` as the default.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| samples | array | Yes | Finite iterable of int or float values; booleans rejected |
| percentile | number | Yes | Percentile in the closed interval `[0, 100]`; booleans rejected |
| method | string | No | One of `linear`, `nearest_rank`, `lower`, `higher`, `midpoint`; default `linear` |

`samples` accepts lists, tuples, ranges, and other finite iterables except
`str`, `bytes`, `bytearray`, `dict`, `set`, and `frozenset`. Elements must be
`int` or `float` instances (excluding `bool`), and each must convert to a
finite float. At most `MAX_SAMPLES` (1,000,000) samples are accepted per call.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mean | number | Yes | Arithmetic mean as a finite float |
| median | number | Yes | Median as a finite float |
| percentile | number | Yes | Selected percentile as a finite float |
| summary | object | Yes | Immutable `SampleSummary` returned by `describe_samples` |
| count | number | Yes | Number of validated samples |
| minimum, maximum, range | number | Yes | Smallest, largest, and difference |
| sum | number | Yes | Compensated sum of sample floats |
| variance, stdev | number | Yes | Sample variance and standard deviation, `0.0` for one sample |
| population_variance, population_stdev | number | Yes | Population variance and standard deviation |
| q1, q3, iqr | number | Yes | First quartile, third quartile, and interquartile range |
| lower_fence, upper_fence | number | Yes | Tukey fences `q1 - 1.5*iqr` and `q3 + 1.5*iqr` |
| outliers | array | Yes | Sorted sample values strictly outside the fences |

`SampleSummary` exposes the fields `count`, `minimum`, `maximum`, `range`,
`sum`, `mean`, `median`, `variance`, `stdev`, `population_variance`,
`population_stdev`, `q1`, `q3`, `iqr`, `lower_fence`, `upper_fence`, and
`outliers` (a tuple), plus `to_dict()` with `outliers` serialized as a list.

## Capabilities

### compute_mean

Validate samples and return their arithmetic mean as a float. Normal path uses
`math.fsum(values) / n`; if the exact sum exceeds float range, the mean falls
back to `math.fsum(value / n for value in values)`, which stays finite for
finite inputs. Empty samples raise `EMPTY_SAMPLES`.

### compute_median

Validate samples, sort a copy without mutating input, and return the middle
value for odd counts or the average of the two middle values for even counts.
Even-count averaging halves each operand before summing, so pairs of large
same-sign finite values cannot overflow.

### compute_percentile

Validate `percentile` in `[0, 100]` and `method`, then compute a percentile over
a sorted copy of the samples. `linear` uses rank `(p/100)*(n-1)` with linear
interpolation (R-7); `lower` and `higher` return values at the floor and ceiling
of that rank; `midpoint` averages them; `nearest_rank` returns the element at
1-based position `ceil((p/100)*n)` clamped to `[1, n]`. All methods return
identical values for a single sample.

### describe_samples

Validate samples and method once, then return a `SampleSummary` computed from
a sorted copy. The summary includes total, mean, median, selected quartiles,
sample and population variance and standard deviation based on two-pass
squared deviations from the mean, Tukey fences, and sorted outliers strictly
below the lower fence or strictly above the upper fence. A single sample has
zero variance, zero standard deviation, equal quartiles, zero IQR, and no
outliers.

## Rules

- All functions are pure, deterministic, offline, and standard-library-only;
  no input container is mutated and no global state is modified.
- Samples must be a finite iterable; `str`, `bytes`, `bytearray`, mappings,
  `set`, `frozenset`, `None`, and non-iterables raise `INVALID_SAMPLES`.
- Each sample must be an `int` or `float` (booleans rejected); other element
  types raise `INVALID_SAMPLE` with the zero-based index in the message.
- NaN, positive or negative infinity, and integers too large to convert to a
  finite float raise `NON_FINITE_SAMPLE`.
- Empty sample collections raise `EMPTY_SAMPLES` for all four capabilities.
- More than 1,000,000 samples raise `TOO_MANY_SAMPLES` before overflow.
- `percentile` must be a non-boolean number in `[0, 100]` and finite;
  non-numbers and non-finite values raise `INVALID_PERCENTILE`, and finite
  values outside the interval raise `PERCENTILE_OUT_OF_RANGE`.
- `method` must be one of the five documented strings; anything else raises
  `UNKNOWN_METHOD`.
- `linear` interpolation uses convex weights so intermediate arithmetic stays
  within the range of adjacent sorted values.
- `nearest_rank` uses the ceiling of the cumulative rank so `p=0` maps to the
  minimum and `p=100` maps to the maximum.
- Sample variance divides by `n - 1` and is defined as `0.0` when `n == 1`;
  population variance divides by `n`. Both use the same squared-deviation sum.
- Outliers are selected from sorted values with strict inequalities against
  Tukey fences and retain duplicate multiplicities.
- Sum, range, variance, and standard deviation overflow raises
  `NUMERIC_OVERFLOW` rather than returning infinity.
- Every error exposes `code`, `field`, `message`, and `to_dict()`.

## Workflow

```mermaid
flowchart TD
    A[samples iterable] --> B{iterable and allowed type}
    B -->|no| X[raise INVALID_SAMPLES]
    B -->|yes| C[validate each element as finite float]
    C -->|bad element| Y[raise INVALID_SAMPLE or NON_FINITE_SAMPLE]
    C --> D{collection non-empty}
    D -->|no| Z[raise EMPTY_SAMPLES]
    D -->|yes| E[copy and sort values]
    E --> F[compute mean or median or percentile]
    E --> G[describe_samples summary]
    G --> H[two-pass variance and fences]
    H --> I[collect sorted outliers]
    F --> J[return finite float]
    I --> K[return frozen SampleSummary]
```

## Python

```python
"""Deterministic descriptive statistics with structured validation."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any, Iterable

MAX_SAMPLES = 1_000_000
PERCENTILE_METHODS = ("linear", "nearest_rank", "lower", "higher", "midpoint")
_FORBIDDEN_ITERABLES = (str, bytes, bytearray, dict, set, frozenset)


class StatsValidationError(ValueError):
    """Structured validation failure with a stable diagnostic code."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code = code
        self.field = field
        self.message = message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class SampleSummary:
    """Immutable descriptive statistics summary for a sample collection."""

    count: int
    minimum: float
    maximum: float
    range: float
    sum: float
    mean: float
    median: float
    variance: float
    stdev: float
    population_variance: float
    population_stdev: float
    q1: float
    q3: float
    iqr: float
    lower_fence: float
    upper_fence: float
    outliers: tuple[float, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "count": self.count,
            "minimum": self.minimum,
            "maximum": self.maximum,
            "range": self.range,
            "sum": self.sum,
            "mean": self.mean,
            "median": self.median,
            "variance": self.variance,
            "stdev": self.stdev,
            "population_variance": self.population_variance,
            "population_stdev": self.population_stdev,
            "q1": self.q1,
            "q3": self.q3,
            "iqr": self.iqr,
            "lower_fence": self.lower_fence,
            "upper_fence": self.upper_fence,
            "outliers": list(self.outliers),
        }


def _coerce_samples(samples: Any, field_name: str = "samples") -> list[float]:
    if isinstance(samples, _FORBIDDEN_ITERABLES):
        raise StatsValidationError(
            "INVALID_SAMPLES",
            field_name,
            "samples must be an iterable of finite numbers",
        )
    try:
        iterator = iter(samples)
    except TypeError as exc:
        raise StatsValidationError(
            "INVALID_SAMPLES",
            field_name,
            "samples must be an iterable of finite numbers",
        ) from exc
    values: list[float] = []
    for index, item in enumerate(iterator):
        if len(values) >= MAX_SAMPLES:
            raise StatsValidationError(
                "TOO_MANY_SAMPLES",
                field_name,
                f"sample count exceeds maximum {MAX_SAMPLES}",
            )
        if isinstance(item, bool) or not isinstance(item, (int, float)):
            raise StatsValidationError(
                "INVALID_SAMPLE",
                field_name,
                f"sample at index {index} must be an int or float, got {type(item).__name__}",
            )
        try:
            numeric = float(item)
        except OverflowError as exc:
            raise StatsValidationError(
                "NON_FINITE_SAMPLE",
                field_name,
                f"sample at index {index} is outside finite float range",
            ) from exc
        if not math.isfinite(numeric):
            raise StatsValidationError(
                "NON_FINITE_SAMPLE",
                field_name,
                f"sample at index {index} must be finite",
            )
        values.append(numeric)
    if not values:
        raise StatsValidationError(
            "EMPTY_SAMPLES", field_name, "samples must not be empty"
        )
    return values


def _validate_percentile(percentile: Any) -> float:
    if isinstance(percentile, bool) or not isinstance(percentile, (int, float)):
        raise StatsValidationError(
            "INVALID_PERCENTILE",
            "percentile",
            "percentile must be a finite number between 0 and 100",
        )
    numeric = float(percentile)
    if not math.isfinite(numeric):
        raise StatsValidationError(
            "INVALID_PERCENTILE",
            "percentile",
            "percentile must be a finite number between 0 and 100",
        )
    if numeric < 0.0 or numeric > 100.0:
        raise StatsValidationError(
            "PERCENTILE_OUT_OF_RANGE",
            "percentile",
            "percentile must be between 0 and 100 inclusive",
        )
    return numeric


def _validate_method(method: Any) -> str:
    if not isinstance(method, str) or method not in PERCENTILE_METHODS:
        raise StatsValidationError(
            "UNKNOWN_METHOD",
            "method",
            f"method must be one of: {', '.join(PERCENTILE_METHODS)}",
        )
    return method


def _average_pair(low: float, high: float) -> float:
    return math.fsum((low / 2.0, high / 2.0))


def _mean(values: list[float]) -> float:
    try:
        total = math.fsum(values)
    except OverflowError:
        return math.fsum(value / len(values) for value in values)
    result = total / len(values)
    if not math.isfinite(result):
        raise StatsValidationError(
            "NUMERIC_OVERFLOW",
            "samples",
            "mean exceeds finite float range",
        )
    return result


def _safe_sum(values: list[float]) -> float:
    try:
        total = math.fsum(values)
    except OverflowError as exc:
        raise StatsValidationError(
            "NUMERIC_OVERFLOW",
            "samples",
            "sum of samples exceeds finite float range",
        ) from exc
    if not math.isfinite(total):
        raise StatsValidationError(
            "NUMERIC_OVERFLOW",
            "samples",
            "sum of samples exceeds finite float range",
        )
    return total


def _percentile_sorted(
    sorted_values: list[float], percentile: float, method: str
) -> float:
    count = len(sorted_values)
    if count == 1:
        return sorted_values[0]
    if method == "nearest_rank":
        position = math.ceil((percentile / 100.0) * count) - 1
        position = max(0, min(count - 1, position))
        return sorted_values[position]
    rank = (percentile / 100.0) * (count - 1)
    lower_index = math.floor(rank)
    upper_index = math.ceil(rank)
    if method == "lower":
        return sorted_values[lower_index]
    if method == "higher":
        return sorted_values[upper_index]
    if method == "midpoint":
        return _average_pair(
            sorted_values[lower_index], sorted_values[upper_index]
        )
    if lower_index == upper_index:
        return sorted_values[lower_index]
    fraction = rank - lower_index
    if fraction <= 0.0:
        return sorted_values[lower_index]
    if fraction >= 1.0:
        return sorted_values[upper_index]
    return math.fsum(
        (
            sorted_values[lower_index] * (1.0 - fraction),
            sorted_values[upper_index] * fraction,
        )
    )


def compute_mean(samples: Iterable[int | float]) -> float:
    """Return the arithmetic mean of validated finite samples."""
    values = _coerce_samples(samples)
    return _mean(values)


def compute_median(samples: Iterable[int | float]) -> float:
    """Return the classic median of validated finite samples."""
    values = sorted(_coerce_samples(samples))
    count = len(values)
    middle = count // 2
    if count % 2 == 1:
        return values[middle]
    return _average_pair(values[middle - 1], values[middle])


def compute_percentile(
    samples: Iterable[int | float],
    percentile: int | float,
    method: str = "linear",
) -> float:
    """Return the requested percentile using the selected definition."""
    p = _validate_percentile(percentile)
    selected = _validate_method(method)
    values = sorted(_coerce_samples(samples))
    return _percentile_sorted(values, p, selected)


def describe_samples(
    samples: Iterable[int | float],
    method: str = "linear",
) -> SampleSummary:
    """Return a complete deterministic SampleSummary for validated samples."""
    selected = _validate_method(method)
    values = _coerce_samples(samples)
    sorted_values = sorted(values)
    count = len(values)
    minimum = sorted_values[0]
    maximum = sorted_values[-1]
    total = _safe_sum(values)
    mean = _mean(values)
    median = _percentile_sorted(sorted_values, 50.0, selected)
    q1 = _percentile_sorted(sorted_values, 25.0, selected)
    q3 = _percentile_sorted(sorted_values, 75.0, selected)
    range_value = maximum - minimum
    if not math.isfinite(range_value):
        raise StatsValidationError(
            "NUMERIC_OVERFLOW",
            "samples",
            "sample range exceeds finite float range",
        )
    if count > 1:
        try:
            squared_deviation_sum = math.fsum(
                (value - mean) * (value - mean) for value in values
            )
        except OverflowError as exc:
            raise StatsValidationError(
                "NUMERIC_OVERFLOW",
                "samples",
                "variance exceeds finite float range",
            ) from exc
        if not math.isfinite(squared_deviation_sum):
            raise StatsValidationError(
                "NUMERIC_OVERFLOW",
                "samples",
                "variance exceeds finite float range",
            )
        variance = squared_deviation_sum / (count - 1)
        population_variance = squared_deviation_sum / count
    else:
        variance = 0.0
        population_variance = 0.0
    stdev = math.sqrt(max(variance, 0.0))
    population_stdev = math.sqrt(max(population_variance, 0.0))
    iqr = q3 - q1
    lower_fence = q1 - 1.5 * iqr
    upper_fence = q3 + 1.5 * iqr
    if not all(
        math.isfinite(item)
        for item in (iqr, lower_fence, upper_fence, stdev, population_stdev)
    ):
        raise StatsValidationError(
            "NUMERIC_OVERFLOW",
            "samples",
            "summary values exceed finite float range",
        )
    outliers = tuple(
        value
        for value in sorted_values
        if value < lower_fence or value > upper_fence
    )
    return SampleSummary(
        count=count,
        minimum=minimum,
        maximum=maximum,
        range=range_value,
        sum=total,
        mean=mean,
        median=median,
        variance=variance,
        stdev=stdev,
        population_variance=population_variance,
        population_stdev=population_stdev,
        q1=q1,
        q3=q3,
        iqr=iqr,
        lower_fence=lower_fence,
        upper_fence=upper_fence,
        outliers=outliers,
    )
```

## Tests

### Input

```yaml
samples: [1, 2, 3, 4, 5]
```

### Expected

```yaml
mean: 3.0
median: 3.0
percentile_75: 4.0
```

```python
def _expect_stats_error(call, code: str) -> StatsValidationError:
    try:
        call()
    except StatsValidationError as exc:
        assert exc.code == code
        assert isinstance(exc, ValueError)
        assert exc.to_dict()["code"] == code
        assert exc.to_dict()["field"] == exc.field
        return exc
    raise AssertionError(f"expected StatsValidationError {code}")


def test_compute_mean_values_precision_and_inputs():
    assert compute_mean([1, 2, 3]) == 2.0
    assert compute_mean([2, 4, 6, 8]) == 5.0
    assert compute_mean([5]) == 5.0
    assert compute_mean([-1, 0, 1]) == 0.0
    assert compute_mean((x for x in [1, 2, 3, 4])) == 2.5
    assert compute_mean(range(1, 11)) == 5.5
    samples = [3, 1, 2]
    assert compute_mean(samples) == 2.0
    assert samples == [3, 1, 2]
    assert compute_mean([0.1] * 10) == 0.1
    assert abs(compute_mean([0.1, 0.2, 0.3]) - 0.2) < 1e-15
    assert abs(compute_mean([1e16, 1, -1e16]) - (1.0 / 3.0)) < 1e-15
    assert compute_mean([1e308, 1e308]) == 1e308
    assert compute_mean([1e308, -1e308]) == 0.0


def test_compute_median_odd_even_and_extremes():
    assert compute_median([3, 1, 2]) == 2.0
    assert compute_median([4, 1, 3, 2]) == 2.5
    assert compute_median([7]) == 7.0
    assert compute_median([5, 1, 5, 5]) == 5.0
    assert compute_median([-10, -2, -8]) == -8.0
    assert compute_median([10, 2, 8, 4]) == 6.0
    assert compute_median([1e308, 1e308]) == 1e308
    assert compute_median([1e308, -1e308]) == 0.0
    values = [9, 1, 5, 3]
    assert compute_median(values) == 4.0
    assert values == [9, 1, 5, 3]
    assert compute_median((x for x in [1, 2, 3, 4, 5])) == 3.0


def test_compute_percentile_methods_and_boundaries():
    data = [1, 2, 3, 4, 5]
    assert compute_percentile(data, 0) == 1.0
    assert compute_percentile(data, 100) == 5.0
    assert compute_percentile(data, 50) == 3.0
    assert compute_percentile(data, 25) == 2.0
    assert compute_percentile(data, 75) == 4.0
    assert compute_percentile(data, 10) == 1.4
    assert compute_percentile(data, 90) == 4.6
    assert compute_percentile(data, 25.0, "linear") == 2.0
    assert compute_percentile(data, 40, "nearest_rank") == 2.0
    assert compute_percentile(data, 20, "nearest_rank") == 1.0
    assert compute_percentile(data, 50, "nearest_rank") == 3.0
    assert compute_percentile(data, 75, "nearest_rank") == 4.0
    assert compute_percentile(data, 0, "nearest_rank") == 1.0
    assert compute_percentile(data, 100, "nearest_rank") == 5.0
    even = [10, 20, 30, 40]
    assert compute_percentile(even, 25, "lower") == 10.0
    assert compute_percentile(even, 25, "higher") == 20.0
    assert compute_percentile(even, 25, "midpoint") == 15.0
    assert compute_percentile(even, 25, "linear") == 17.5
    assert compute_percentile(even, 50, "lower") == 20.0
    assert compute_percentile(even, 50, "higher") == 30.0
    assert compute_percentile(even, 50, "midpoint") == 25.0
    assert compute_percentile(even, 50, "nearest_rank") == 20.0
    for method in PERCENTILE_METHODS:
        assert compute_percentile([42], 0, method) == 42.0
        assert compute_percentile([42], 37.5, method) == 42.0
        assert compute_percentile([42], 100, method) == 42.0
    assert compute_percentile(data, 50) == compute_median(data)
    assert compute_percentile(even, 50) == compute_median(even)


def test_sample_collection_validation():
    for bad in (None, 5, "123", b"123", bytearray(b"1"), {"a": 1}, {1, 2}):
        error = _expect_stats_error(
            lambda value=bad: compute_mean(value), "INVALID_SAMPLES"
        )
        assert error.field == "samples"
    for bad_element in (True, False, None, "1", [1], object(), 1 + 2j):
        for function in (
            lambda values: compute_mean(values),
            lambda values: compute_median(values),
            lambda values: compute_percentile(values, 50),
            lambda values: describe_samples(values),
        ):
            _expect_stats_error(
                lambda fn=function, item=bad_element: fn([1, item]), "INVALID_SAMPLE"
            )
    for bad_number in (float("nan"), float("inf"), float("-inf"), 10**400):
        for function in (
            lambda values: compute_mean(values),
            lambda values: compute_median(values),
            lambda values: compute_percentile(values, 50),
            lambda values: describe_samples(values),
        ):
            _expect_stats_error(
                lambda fn=function, number=bad_number: fn([number]),
                "NON_FINITE_SAMPLE",
            )
    for function in (
        lambda values: compute_mean(values),
        lambda values: compute_median(values),
        lambda values: compute_percentile(values, 50),
        lambda values: describe_samples(values),
    ):
        _expect_stats_error(lambda fn=function: fn([]), "EMPTY_SAMPLES")
        _expect_stats_error(lambda fn=function: fn((x for x in [])), "EMPTY_SAMPLES")


def test_percentile_and_method_validation():
    data = [1, 2, 3, 4]
    for bad in (-0.1, 100.1, -100, 1000):
        _expect_stats_error(
            lambda value=bad: compute_percentile(data, value),
            "PERCENTILE_OUT_OF_RANGE",
        )
    for bad in (True, False, "50", None, float("nan"), float("inf"), [50]):
        _expect_stats_error(
            lambda value=bad: compute_percentile(data, value),
            "INVALID_PERCENTILE",
        )
    for bad in ("", "cubic", "LINEAR", None, 5, ["linear"]):
        _expect_stats_error(
            lambda value=bad: compute_percentile(data, 50, value),
            "UNKNOWN_METHOD",
        )
        _expect_stats_error(
            lambda value=bad: describe_samples(data, value),
            "UNKNOWN_METHOD",
        )
    assert compute_percentile(data, -0.0) == 1.0
    assert compute_percentile(data, 100.0) == 4.0


def test_describe_samples_linear_summary():
    summary = describe_samples([1, 2, 3, 4, 5])
    assert isinstance(summary, SampleSummary)
    assert summary.count == 5
    assert summary.minimum == 1.0 and summary.maximum == 5.0
    assert summary.range == 4.0 and summary.sum == 15.0
    assert summary.mean == 3.0 and summary.median == 3.0
    assert summary.variance == 2.5
    assert math.isclose(summary.stdev, math.sqrt(2.5))
    assert summary.population_variance == 2.0
    assert math.isclose(summary.population_stdev, math.sqrt(2.0))
    assert summary.q1 == 2.0 and summary.q3 == 4.0
    assert summary.iqr == 2.0
    assert summary.lower_fence == -1.0
    assert summary.upper_fence == 7.0
    assert summary.outliers == ()
    payload = summary.to_dict()
    assert payload["count"] == 5
    assert payload["outliers"] == []
    assert set(payload) == {
        "count",
        "minimum",
        "maximum",
        "range",
        "sum",
        "mean",
        "median",
        "variance",
        "stdev",
        "population_variance",
        "population_stdev",
        "q1",
        "q3",
        "iqr",
        "lower_fence",
        "upper_fence",
        "outliers",
    }
    assert isinstance(summary.outliers, tuple)


def test_describe_samples_single_sample_and_methods():
    single = describe_samples([5])
    assert single.count == 1
    assert single.minimum == single.maximum == 5.0
    assert single.range == 0.0 and single.sum == 5.0
    assert single.mean == single.median == 5.0
    assert single.variance == 0.0 and single.stdev == 0.0
    assert single.population_variance == 0.0
    assert single.population_stdev == 0.0
    assert single.q1 == single.q3 == 5.0 and single.iqr == 0.0
    assert single.lower_fence == single.upper_fence == 5.0
    assert single.outliers == ()
    linear = describe_samples([1, 2, 3, 4])
    assert linear.q1 == 1.75 and linear.median == 2.5 and linear.q3 == 3.25
    assert linear.iqr == 1.5
    assert linear.lower_fence == -0.5 and linear.upper_fence == 5.5
    nearest = describe_samples([1, 2, 3, 4], "nearest_rank")
    assert nearest.q1 == 1.0 and nearest.median == 2.0 and nearest.q3 == 3.0
    assert nearest.iqr == 2.0
    assert nearest.lower_fence == -2.0 and nearest.upper_fence == 6.0
    lower = describe_samples([1, 2, 3, 4], "lower")
    assert lower.q1 == 1.0 and lower.median == 2.0 and lower.q3 == 3.0
    higher = describe_samples([1, 2, 3, 4], "higher")
    assert higher.q1 == 2.0 and higher.median == 3.0 and higher.q3 == 4.0
    midpoint = describe_samples([1, 2, 3, 4], "midpoint")
    assert midpoint.q1 == 1.5 and midpoint.median == 2.5 and midpoint.q3 == 3.5


def test_describe_samples_outliers_and_determinism():
    summary = describe_samples([100, 1, 2, 3, 4])
    assert summary.q1 == 2.0 and summary.q3 == 4.0
    assert summary.outliers == (100.0,)
    assert summary.to_dict()["outliers"] == [100.0]
    lower = describe_samples([-100, 1, 2, 3, 4])
    assert lower.outliers == (-100.0,)
    both = describe_samples([-100, 1, 2, 3, 4, 100])
    assert both.outliers == (-100.0, 100.0)
    sample = [5, 1, 4, 2, 3]
    first = describe_samples(sample)
    second = describe_samples(list(reversed(sample)))
    assert first.to_dict() == second.to_dict()
    assert sample == [5, 1, 4, 2, 3]
    reversed_input = [3, 2, 1]
    assert describe_samples(reversed_input).minimum == 1.0
    assert reversed_input == [3, 2, 1]


def test_describe_samples_overflow_and_error_serialization():
    _expect_stats_error(
        lambda: describe_samples([1e308, 1e308]), "NUMERIC_OVERFLOW"
    )
    _expect_stats_error(
        lambda: describe_samples([-1e308, 1e308]), "NUMERIC_OVERFLOW"
    )
    error = _expect_stats_error(lambda: compute_mean([]), "EMPTY_SAMPLES")
    assert error.to_dict() == {
        "code": "EMPTY_SAMPLES",
        "field": "samples",
        "message": "samples must not be empty",
    }
    assert str(error) == "samples must not be empty"
    percentile_error = _expect_stats_error(
        lambda: compute_percentile([1, 2], 101), "PERCENTILE_OUT_OF_RANGE"
    )
    assert percentile_error.field == "percentile"
    assert percentile_error.to_dict()["code"] == "PERCENTILE_OUT_OF_RANGE"
```

## Examples

### Mean and Median

```python
values = [1, 2, 3, 4, 5]
print("mean:", compute_mean(values))
print("median:", compute_median(values))
print("median even:", compute_median([10, 20, 30, 40]))
print("generator mean:", compute_mean(x * x for x in range(1, 5)))
```

### Percentile Methods

```python
data = [10, 20, 30, 40]
for method in PERCENTILE_METHODS:
    print(method, {p: compute_percentile(data, p, method) for p in (0, 25, 50, 75, 100)})
```

### Full Summary

```python
summary = describe_samples([1, 2, 3, 4, 5])
for key, value in summary.to_dict().items():
    print(f"{key}: {value!r}")
```

### Quartiles and Outliers

```python
sample = [-100, 1, 2, 3, 4, 100]
report = describe_samples(sample)
print("q1:", report.q1, "median:", report.median, "q3:", report.q3)
print("fences:", (report.lower_fence, report.upper_fence))
print("outliers:", report.outliers)
print("nearest_rank:", describe_samples([1, 2, 3, 4], "nearest_rank").to_dict())
```

### Structured Error Handling

```python
for call in (
    lambda: compute_mean([]),
    lambda: compute_mean([1, float("nan")]),
    lambda: compute_percentile([1, 2, 3], 120),
    lambda: describe_samples([1, 2, 3], "cubic"),
):
    try:
        call()
    except StatsValidationError as error:
        print(error.code, error.to_dict())
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter declares `example-stats-utils`, `Numeric Statistics Module`,
  version `2.0.0`, type `module`, MIT license, Python `>=3.12`, no
  dependencies, capabilities `compute_mean`, `compute_median`,
  `compute_percentile`, and `describe_samples`, and filesystem read
  permission.
- Python 3.12 standard library only (`math`, `dataclasses`, `typing`),
  offline, deterministic, and free of filesystem writes, network calls,
  environment reads, or randomness.
- All sample inputs are copied or consumed once; caller lists and other
  containers are never mutated, and generators are read exactly once.
- `compute_mean` uses `math.fsum` with a divide-first overflow fallback;
  `compute_median` avoids overflow when averaging pairs of large values.
- All five percentile methods are implemented in one shared helper, agree at
  `p=0`, `p=100`, and single-sample inputs, and reject out-of-range percentiles
  and unknown methods with stable codes.
- `describe_samples` computes two-pass sample and population variance,
  standard deviations, Tukey fences, and sorted outliers from a single sorted
  copy and returns an immutable serializable summary.
- Floating-point overflow in sum, range, variance, or fences raises
  `NUMERIC_OVERFLOW` rather than returning NaN or infinity.
- Every error path raises `StatsValidationError` with `code`, `field`,
  `message`, and `to_dict()`; every capability has runnable assertions.

## Failure Modes

| Condition | Code | Behavior |
|-----------|------|----------|
| Samples is None, number, string, mapping, set, or non-iterable | `INVALID_SAMPLES` | Raise with field `samples` |
| Element is boolean, string, None, or other non-number | `INVALID_SAMPLE` | Raise with zero-based element index in message |
| Element is NaN, infinity, or overflows float conversion | `NON_FINITE_SAMPLE` | Raise before statistics |
| Empty list, tuple, range, or generator | `EMPTY_SAMPLES` | Raise for all four capabilities |
| More than 1,000,000 samples | `TOO_MANY_SAMPLES` | Stop iteration before overflow |
| Percentile is boolean, string, or non-finite number | `INVALID_PERCENTILE` | Raise with field `percentile` |
| Percentile is finite but below 0 or above 100 | `PERCENTILE_OUT_OF_RANGE` | Raise before sorting |
| Unknown or non-string percentile method | `UNKNOWN_METHOD` | Raise with supported method list |
| Sum, range, or variance exceeds float range | `NUMERIC_OVERFLOW` | Raise instead of returning infinity |
| Single sample summary | none | Variance, stdev, IQR are `0.0`; no outliers |
| Even sample median or midpoint percentile | none | Pair averaged after halving to avoid overflow |
| Duplicate outliers | none | Preserved in sorted outliers tuple |

## Quick Reference

```text
compute_mean(samples) -> float
compute_median(samples) -> float
compute_percentile(samples, percentile, method="linear") -> float
describe_samples(samples, method="linear") -> SampleSummary

percentile rank space: rank = (p / 100) * (n - 1)
    linear       interpolate floor..ceil by fractional part
    lower        sorted[floor(rank)]
    higher       sorted[ceil(rank)]
    midpoint     average of lower and higher
    nearest_rank sorted[clamp(ceil((p / 100) * n) - 1, 0, n - 1)]

SampleSummary fields: count, minimum, maximum, range, sum, mean, median,
    variance, stdev, population_variance, population_stdev,
    q1, q3, iqr, lower_fence, upper_fence, outliers
fences: q1 - 1.5 * iqr, q3 + 1.5 * iqr
```

- Limits: `MAX_SAMPLES = 1_000_000`; percentile domain `[0, 100]`.
- Methods: `linear`, `nearest_rank`, `lower`, `higher`, `midpoint`.
- Error codes: `INVALID_SAMPLES`, `INVALID_SAMPLE`, `NON_FINITE_SAMPLE`,
  `EMPTY_SAMPLES`, `TOO_MANY_SAMPLES`, `INVALID_PERCENTILE`,
  `PERCENTILE_OUT_OF_RANGE`, `UNKNOWN_METHOD`, `NUMERIC_OVERFLOW`.

## Related Modules

- [Text Statistics](./module.mam) — deterministic text metrics.
- [CSV Parser Module](./csv-parser.mam) — delimited table parsing, validation,
  and rendering.
- [JSON Transform Module](./json-transform.mam) — JSON validation, flattening,
  and diffing.
- [Date and Duration Module](./date-utils.mam) — ISO date operations and
  business-day counting.
- [Module Template](../../../templates/module/) — starter template for the
  `module` type.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Module Example README](../README.md)
- Python standard library documentation for `math` and `dataclasses`
- Hyndman and Fan (1996), Sample Quantiles in Statistical Packages
- Tukey (1977), Exploratory Data Analysis, fence conventions
