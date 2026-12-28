---
# MAM Metadata
id: example-date-utils
name: Date and Duration Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic ISO date parsing, ISO 8601 duration arithmetic with calendar
  clamping, locale-independent date formatting, and business-day counting.
  Uses only the Python standard library with structured diagnostics and no I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - module
  - date
  - time
  - calendar

dependencies: []

capabilities:
  - parse_iso_date
  - add_duration
  - format_date
  - business_days

permissions:
  filesystem:
    - read
---

# Date and Duration Module

## Purpose

Date and Duration Module collects deterministic calendar operations that are
commonly needed in scheduling, reporting, and data-cleaning workflows without
pulling in third-party date libraries. `parse_iso_date` accepts strict
extended-format ISO 8601 calendar dates (`YYYY-MM-DD`); `add_duration` adds
ISO 8601 durations to dates or datetimes using calendar-aware month and year
arithmetic; `format_date` renders dates in several fixed, locale-independent
styles; and `business_days` counts Monday-through-Friday dates in a range minus
deduplicated holidays using constant-time weekday arithmetic.

Every operation is explicit about its inputs: the module never reads the
current clock, timezone database, locale, environment, or filesystem. Results
are deterministic for identical arguments and safe to cache or replay. Calendar
arithmetic clamps month-end dates instead of overflowing, so adding one month
to January 31 yields February 28 in a common year and February 29 in a leap
year. Negative durations subtract calendar months and years before subtracting
days and time components, and the order of operations is documented so results
are reproducible.

Invalid inputs raise `DateValidationError`, a `ValueError` subclass carrying a
stable `code`, `field`, and `message` plus `to_dict()`. A frozen `Duration`
dataclass validates component ranges at construction, and helper functions
`parse_duration`, `format_duration`, and `is_business_day` make duration and
calendar checks reusable. The module imports only standard-library modules and
never writes files, accesses the network, or mutates caller state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Strict `YYYY-MM-DD` date or ISO 8601 duration string |
| value | object | Yes | Date, datetime, or ISO date string depending on operation |
| duration | object | Yes | `Duration` instance or ISO 8601 duration string |
| style | string | No | One of `iso`, `compact`, `us`, `eu`, `long`, `weekday`, `iso_week`; default `iso` |
| start, end | object | Yes | Range endpoints as date, datetime, or ISO date string |
| holidays | array | No | Iterable of date, datetime, or ISO date strings; defaults to empty |
| inclusive | string | No | One of `both`, `start`, `end`, `none`; default `both` |
| sign | number | No | `Duration` sign, either `1` or `-1`; default 1 |

`parse_iso_date` requires an ASCII four-digit year, two-digit month, and
two-digit day separated by hyphens. `parse_duration` accepts the standard
designators `Y`, `M`, `W`, `D`, `H`, `M`, and `S` in order, with optional
leading `+` or `-`, and rejects lowercase, fractional values, duplicate units,
empty `P` or `PT`, and components above 10,000,000.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| date | object | Yes | `datetime.date` returned by `parse_iso_date` |
| duration | object | Yes | Immutable `Duration` returned by `parse_duration` |
| result | object | Yes | `date` or `datetime` returned by `add_duration` matching input type |
| formatted | string | Yes | Locale-independent formatted date string |
| count | number | Yes | Number of business days in the selected range |
| is_business_day | boolean | Yes | Whether a date is Monday-Friday and not a holiday |

`Duration` exposes `years`, `months`, `weeks`, `days`, `hours`, `minutes`,
`seconds`, `sign`, `is_zero`, and `to_dict()`. `add_duration` returns a `date`
for a `date` or ISO date string input and preserves `datetime` (including time
and optional timezone information) for a `datetime` input. `business_days`
returns a non-negative integer. `DateValidationError` exposes `code`, `field`,
`message`, and `to_dict()`.

## Capabilities

### parse_iso_date

Parse a strict extended-format ISO calendar date into a `datetime.date`.
Format violations raise `INVALID_DATE_FORMAT`; syntactically valid but
non-existent calendar dates such as February 29 in a non-leap year or April 31
raise `INVALID_DATE`. Non-string input raises `INVALID_TYPE`.

### add_duration

Add a `Duration` or ISO duration string to a date, datetime, or strict ISO date
string. Years and months are combined into signed calendar months, applied with
day clamping to the last valid day of the target month, and then signed weeks,
days, hours, minutes, and seconds are added as a `timedelta`. Time components
require a `datetime` input; date inputs with non-zero time components raise
`TIME_REQUIRES_DATETIME`. Results outside years 1 through 9999 raise
`DATE_OUT_OF_RANGE`.

### format_date

Format a date, datetime, or ISO date string using one of seven fixed styles:
`iso` (`YYYY-MM-DD`), `compact` (`YYYYMMDD`), `us` (`MM/DD/YYYY`), `eu`
(`DD/MM/YYYY`), `long` (`January 5, 2026`), `weekday`
(`Monday, January 5, 2026`), and `iso_week` (`YYYY-Www-d`). Month and weekday
names are hardcoded English constants so output never depends on process
locale. Unknown styles raise `INVALID_STYLE`.

### business_days

Count Monday-through-Friday dates in the selected inclusive range, subtracting
each unique holiday that falls on a weekday inside that range. Inclusive modes
adjust endpoints before counting: `both` keeps both, `start` drops the end
date, `end` drops the start date, and `none` drops both. Weekend holidays and
holidays outside the effective range are ignored. Reversed ranges raise
`INVALID_RANGE`.

## Rules

- The module is pure and offline: no clock reads, timezone conversions,
  locale lookups, environment reads, randomness, filesystem access, or
  network calls occur.
- Dates use the proleptic Gregorian calendar implemented by Python's
  `datetime.date`, with years 1 through 9999 inclusive.
- `parse_iso_date` accepts only ASCII digits and exactly `YYYY-MM-DD`;
  surrounding whitespace, timestamps, basic format, and Unicode digits fail
  with `INVALID_DATE_FORMAT`.
- `parse_duration` is case-sensitive uppercase, requires at least one
  component, and rejects `T` without an accompanying time component.
- `Duration` components must be non-negative integers (booleans rejected) no
  greater than 10,000,000; `sign` must be exactly `1` or `-1`.
- Calendar month arithmetic clamps the day to the target month length; adding
  years and months happens before adding weeks, days, and time components.
- Negative durations apply the same order with the sign applied to every
  component, including calendar months and timedeltas.
- A plain `date` input rejects non-zero hours, minutes, or seconds with
  `TIME_REQUIRES_DATETIME`; a `datetime` input returns a `datetime` preserving
  its existing time fields and timezone object.
- `format_date` formats the calendar date portion; for `datetime` values the
  time fields are intentionally ignored.
- `business_days` is computed with arithmetic weekday counting rather than
  day-by-day iteration, and holidays are deduplicated before subtraction.
- `is_business_day` reuses the same holiday validation and weekday rule.
- Every error exposes `code`, `field`, `message`, and `to_dict()`.

## Workflow

```mermaid
flowchart TD
    A[date string or date] --> B{parse_iso_date strict check}
    B -->|invalid| X[raise DateValidationError]
    B -->|valid| C[date or datetime value]
    C --> D[parse_duration ISO 8601]
    D --> E{Duration and input valid}
    E -->|no| X
    E -->|yes| F[apply signed calendar months with day clamp]
    F --> G[apply signed timedelta for weeks, days, time]
    G --> H{result in years 1..9999}
    H -->|no| X
    H -->|yes| I[return date or datetime]
    C --> J[format_date fixed style]
    C --> K[business_days range selection]
    K --> L[count weekdays minus unique weekday holidays]
```

## Python

```python
"""Deterministic ISO date parsing, duration arithmetic, and business days."""

from __future__ import annotations

import calendar
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Any, Iterable

MIN_YEAR = 1
MAX_YEAR = 9999
MAX_DURATION_COMPONENT = 10_000_000
DURATION_COMPONENT_FIELDS = (
    "years",
    "months",
    "weeks",
    "days",
    "hours",
    "minutes",
    "seconds",
)

_MONTH_NAMES = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)
_WEEKDAY_NAMES = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)
_DATE_RE = re.compile(r"^([0-9]{4})-([0-9]{2})-([0-9]{2})$")
_DURATION_RE = re.compile(
    r"^(?P<sign>[+-])?P"
    r"(?:(?P<years>[0-9]+)Y)?"
    r"(?:(?P<months>[0-9]+)M)?"
    r"(?:(?P<weeks>[0-9]+)W)?"
    r"(?:(?P<days>[0-9]+)D)?"
    r"(?:T"
    r"(?:(?P<hours>[0-9]+)H)?"
    r"(?:(?P<minutes>[0-9]+)M)?"
    r"(?:(?P<seconds>[0-9]+)S)?"
    r")?$"
)
_SUPPORTED_STYLES = ("iso", "compact", "us", "eu", "long", "weekday", "iso_week")
_INCLUSIVE_MODES = ("both", "start", "end", "none")


class DateValidationError(ValueError):
    """Structured validation failure with a stable diagnostic code."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code = code
        self.field = field
        self.message = message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class Duration:
    """Immutable ISO 8601 duration with a shared sign."""

    years: int = 0
    months: int = 0
    weeks: int = 0
    days: int = 0
    hours: int = 0
    minutes: int = 0
    seconds: int = 0
    sign: int = 1

    def __post_init__(self) -> None:
        for field_name in DURATION_COMPONENT_FIELDS:
            value = getattr(self, field_name)
            if isinstance(value, bool) or not isinstance(value, int):
                raise DateValidationError(
                    "INVALID_DURATION",
                    field_name,
                    f"{field_name} must be an integer",
                )
            if value < 0 or value > MAX_DURATION_COMPONENT:
                raise DateValidationError(
                    "DURATION_OUT_OF_RANGE",
                    field_name,
                    f"{field_name} must be between 0 and {MAX_DURATION_COMPONENT}",
                )
        if (
            isinstance(self.sign, bool)
            or not isinstance(self.sign, int)
            or self.sign not in (1, -1)
        ):
            raise DateValidationError(
                "INVALID_SIGN", "sign", "sign must be either 1 or -1"
            )

    @property
    def is_zero(self) -> bool:
        return not any(getattr(self, name) for name in DURATION_COMPONENT_FIELDS)

    def to_dict(self) -> dict[str, int]:
        return {
            "years": self.years,
            "months": self.months,
            "weeks": self.weeks,
            "days": self.days,
            "hours": self.hours,
            "minutes": self.minutes,
            "seconds": self.seconds,
            "sign": self.sign,
        }


def parse_iso_date(text: str) -> date:
    """Parse a strict YYYY-MM-DD ISO calendar date."""
    if not isinstance(text, str):
        raise DateValidationError("INVALID_TYPE", "text", "text must be a string")
    match = _DATE_RE.fullmatch(text)
    if not match:
        raise DateValidationError(
            "INVALID_DATE_FORMAT",
            "text",
            "date must use strict YYYY-MM-DD format",
        )
    year, month, day_value = (int(part) for part in match.groups())
    try:
        return date(year, month, day_value)
    except ValueError as exc:
        raise DateValidationError(
            "INVALID_DATE", "text", f"invalid calendar date: {exc}"
        ) from exc


def parse_duration(text: str) -> Duration:
    """Parse an ISO 8601 duration string into a validated Duration."""
    if not isinstance(text, str):
        raise DateValidationError(
            "INVALID_TYPE", "duration", "duration must be a string"
        )
    match = _DURATION_RE.fullmatch(text)
    if not match:
        raise DateValidationError(
            "INVALID_DURATION",
            "duration",
            "duration must be an ISO 8601 value such as P1Y2M3DT4H5M6S",
        )
    groups = match.groupdict()
    components_present = [
        name for name in DURATION_COMPONENT_FIELDS if groups.get(name) is not None
    ]
    if not components_present:
        raise DateValidationError(
            "INVALID_DURATION", "duration", "duration must contain at least one component"
        )
    if "T" in text and not any(
        groups.get(name) is not None for name in ("hours", "minutes", "seconds")
    ):
        raise DateValidationError(
            "INVALID_DURATION", "duration", "time designator T requires H, M, or S"
        )
    values: dict[str, int] = {}
    for name in DURATION_COMPONENT_FIELDS:
        raw = groups.get(name)
        if raw is None:
            values[name] = 0
            continue
        try:
            parsed = int(raw)
        except ValueError as exc:
            raise DateValidationError(
                "INVALID_DURATION", "duration", "duration component is too large"
            ) from exc
        if parsed > MAX_DURATION_COMPONENT:
            raise DateValidationError(
                "DURATION_OUT_OF_RANGE",
                "duration",
                f"component {name} exceeds maximum {MAX_DURATION_COMPONENT}",
            )
        values[name] = parsed
    sign = -1 if groups.get("sign") == "-" else 1
    return Duration(**values, sign=sign)


def format_duration(duration: Duration | str) -> str:
    """Render a Duration or duration string in canonical ISO 8601 form."""
    if isinstance(duration, str):
        value = parse_duration(duration)
    elif isinstance(duration, Duration):
        value = duration
    else:
        raise DateValidationError(
            "INVALID_TYPE", "duration", "duration must be a Duration or string"
        )
    if value.is_zero:
        return "P0D"
    parts: list[str] = []
    if value.years:
        parts.append(f"{value.years}Y")
    if value.months:
        parts.append(f"{value.months}M")
    if value.weeks:
        parts.append(f"{value.weeks}W")
    if value.days:
        parts.append(f"{value.days}D")
    time_parts: list[str] = []
    if value.hours:
        time_parts.append(f"{value.hours}H")
    if value.minutes:
        time_parts.append(f"{value.minutes}M")
    if value.seconds:
        time_parts.append(f"{value.seconds}S")
    prefix = "-" if value.sign < 0 else ""
    suffix = f"T{''.join(time_parts)}" if time_parts else ""
    return f"{prefix}P{''.join(parts)}{suffix}"


def _coerce_base(value: Any, field_name: str) -> date | datetime:
    if isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        return parse_iso_date(value)
    raise DateValidationError(
        "INVALID_TYPE",
        field_name,
        f"{field_name} must be a date, datetime, or YYYY-MM-DD string",
    )


def add_duration(value: date | datetime | str, duration: Duration | str) -> date | datetime:
    """Add an ISO duration to a date or datetime with calendar clamping."""
    base = _coerce_base(value, "value")
    if isinstance(duration, str):
        parsed = parse_duration(duration)
    elif isinstance(duration, Duration):
        parsed = duration
    else:
        raise DateValidationError(
            "INVALID_TYPE", "duration", "duration must be a Duration or string"
        )
    is_datetime = isinstance(base, datetime)
    if not is_datetime and (parsed.hours or parsed.minutes or parsed.seconds):
        raise DateValidationError(
            "TIME_REQUIRES_DATETIME",
            "duration",
            "time components require a datetime input",
        )
    sign = parsed.sign
    total_month_offset = sign * (parsed.years * 12 + parsed.months)
    month_index = (base.year - 1) * 12 + (base.month - 1) + total_month_offset
    year_index, month_zero = divmod(month_index, 12)
    new_year = year_index + 1
    new_month = month_zero + 1
    if new_year < MIN_YEAR or new_year > MAX_YEAR:
        raise DateValidationError(
            "DATE_OUT_OF_RANGE",
            "duration",
            f"resulting year {new_year} is outside supported range",
        )
    clamped_day = min(base.day, calendar.monthrange(new_year, new_month)[1])
    try:
        shifted = base.replace(year=new_year, month=new_month, day=clamped_day)
        delta = timedelta(
            days=sign * (parsed.weeks * 7 + parsed.days),
            hours=sign * parsed.hours,
            minutes=sign * parsed.minutes,
            seconds=sign * parsed.seconds,
        )
        result = shifted + delta
    except (OverflowError, ValueError) as exc:
        raise DateValidationError(
            "DATE_OUT_OF_RANGE",
            "duration",
            "resulting value is outside the supported date range",
        ) from exc
    if isinstance(base, datetime):
        return result
    return result.date() if isinstance(result, datetime) else result


def format_date(value: date | datetime | str, style: str = "iso") -> str:
    """Format a date in a fixed locale-independent style."""
    if isinstance(value, str):
        calendar_date = parse_iso_date(value)
    elif isinstance(value, datetime):
        calendar_date = value.date()
    elif isinstance(value, date):
        calendar_date = value
    else:
        raise DateValidationError(
            "INVALID_TYPE",
            "value",
            "value must be a date, datetime, or YYYY-MM-DD string",
        )
    if not isinstance(style, str) or style not in _SUPPORTED_STYLES:
        raise DateValidationError(
            "INVALID_STYLE",
            "style",
            f"style must be one of: {', '.join(_SUPPORTED_STYLES)}",
        )
    year = calendar_date.year
    month = calendar_date.month
    day_value = calendar_date.day
    if style == "iso":
        return f"{year:04d}-{month:02d}-{day_value:02d}"
    if style == "compact":
        return f"{year:04d}{month:02d}{day_value:02d}"
    if style == "us":
        return f"{month:02d}/{day_value:02d}/{year:04d}"
    if style == "eu":
        return f"{day_value:02d}/{month:02d}/{year:04d}"
    month_name = _MONTH_NAMES[month - 1]
    weekday_name = _WEEKDAY_NAMES[calendar_date.weekday()]
    if style == "long":
        return f"{month_name} {day_value}, {year:04d}"
    if style == "weekday":
        return f"{weekday_name}, {month_name} {day_value}, {year:04d}"
    iso_year, iso_week, iso_weekday = calendar_date.isocalendar()
    return f"{iso_year:04d}-W{iso_week:02d}-{iso_weekday}"


def _coerce_holidays(holidays: Iterable[date | datetime | str] | None) -> set[date]:
    if holidays is None:
        return set()
    if isinstance(holidays, (str, bytes, bytearray)) or isinstance(holidays, dict):
        raise DateValidationError(
            "INVALID_HOLIDAYS",
            "holidays",
            "holidays must be an iterable of dates or YYYY-MM-DD strings",
        )
    try:
        iterator = iter(holidays)
    except TypeError as exc:
        raise DateValidationError(
            "INVALID_HOLIDAYS",
            "holidays",
            "holidays must be an iterable of dates or YYYY-MM-DD strings",
        ) from exc
    parsed: set[date] = set()
    for item in iterator:
        if isinstance(item, datetime):
            parsed.add(item.date())
        elif isinstance(item, date):
            parsed.add(item)
        elif isinstance(item, str):
            try:
                parsed.add(parse_iso_date(item))
            except DateValidationError as exc:
                raise DateValidationError(
                    "INVALID_HOLIDAY",
                    "holidays",
                    f"invalid holiday {item!r}: {exc.message}",
                ) from exc
        else:
            raise DateValidationError(
                "INVALID_HOLIDAY",
                "holidays",
                f"holiday must be a date or YYYY-MM-DD string, got {type(item).__name__}",
            )
    return parsed


def _coerce_date_only(value: Any, field_name: str) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        return parse_iso_date(value)
    raise DateValidationError(
        "INVALID_TYPE",
        field_name,
        f"{field_name} must be a date, datetime, or YYYY-MM-DD string",
    )


def _count_weekdays(start: date, end: date) -> int:
    if start > end:
        return 0
    total_days = (end - start).days + 1
    full_weeks, remainder = divmod(total_days, 7)
    count = full_weeks * 5
    start_weekday = start.weekday()
    for offset in range(remainder):
        if (start_weekday + offset) % 7 < 5:
            count += 1
    return count


def is_business_day(
    value: date | datetime | str,
    holidays: Iterable[date | datetime | str] | None = None,
) -> bool:
    """Return True for Monday-Friday dates that are not listed holidays."""
    candidate = _coerce_date_only(value, "value")
    holiday_dates = _coerce_holidays(holidays)
    return candidate.weekday() < 5 and candidate not in holiday_dates


def business_days(
    start: date | datetime | str,
    end: date | datetime | str,
    holidays: Iterable[date | datetime | str] | None = None,
    inclusive: str = "both",
) -> int:
    """Count business days between start and end under an inclusive mode."""
    start_date = _coerce_date_only(start, "start")
    end_date = _coerce_date_only(end, "end")
    if not isinstance(inclusive, str) or inclusive not in _INCLUSIVE_MODES:
        raise DateValidationError(
            "INVALID_INCLUSIVE",
            "inclusive",
            f"inclusive must be one of: {', '.join(_INCLUSIVE_MODES)}",
        )
    if start_date > end_date:
        raise DateValidationError(
            "INVALID_RANGE",
            "start",
            "start must not be after end",
        )
    holiday_dates = _coerce_holidays(holidays)
    if inclusive == "both":
        effective_start, effective_end = start_date, end_date
    elif inclusive == "start":
        effective_start, effective_end = start_date, end_date - timedelta(days=1)
    elif inclusive == "end":
        effective_start, effective_end = start_date + timedelta(days=1), end_date
    else:
        effective_start = start_date + timedelta(days=1)
        effective_end = end_date - timedelta(days=1)
    if effective_start > effective_end:
        return 0
    weekday_count = _count_weekdays(effective_start, effective_end)
    holiday_weekdays = sum(
        1
        for holiday in holiday_dates
        if effective_start <= holiday <= effective_end and holiday.weekday() < 5
    )
    return weekday_count - holiday_weekdays
```

## Tests

### Input

```yaml
date: "2026-01-05"
duration: "P1M"
```

### Expected

```yaml
parsed: 2026-01-05
formatted_weekday: "Monday, January 5, 2026"
```

```python
def _expect_date_error(call, code: str) -> DateValidationError:
    try:
        call()
    except DateValidationError as exc:
        assert exc.code == code
        assert isinstance(exc, ValueError)
        assert exc.to_dict()["code"] == code
        assert exc.to_dict()["field"] == exc.field
        return exc
    raise AssertionError(f"expected DateValidationError {code}")


def test_parse_iso_date_valid_values():
    assert parse_iso_date("2026-01-05") == date(2026, 1, 5)
    assert parse_iso_date("2024-02-29") == date(2024, 2, 29)
    assert parse_iso_date("0001-01-01") == date(1, 1, 1)
    assert parse_iso_date("9999-12-31") == date(9999, 12, 31)
    parsed = parse_iso_date("2026-07-04")
    assert isinstance(parsed, date) and not isinstance(parsed, datetime)


def test_parse_iso_date_format_and_calendar_errors():
    for bad in (None, 20260105, date(2026, 1, 5), b"2026-01-05"):
        error = _expect_date_error(lambda value=bad: parse_iso_date(value), "INVALID_TYPE")
        assert error.field == "text"
    for bad in (
        "",
        "2026-1-5",
        "20260105",
        "2026/01/05",
        "2026-01-05T00:00:00",
        " 2026-01-05",
        "2026-01-05 ",
        "٢٠٢٦-٠١-٠٥",
        "+2026-01-05",
    ):
        _expect_date_error(lambda value=bad: parse_iso_date(value), "INVALID_DATE_FORMAT")
    for bad in ("2023-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "2026-01-00"):
        _expect_date_error(lambda value=bad: parse_iso_date(value), "INVALID_DATE")
    error = _expect_date_error(lambda: parse_iso_date("2026-02-30"), "INVALID_DATE")
    assert error.to_dict() == {
        "code": "INVALID_DATE",
        "field": "text",
        "message": error.message,
    }
    assert str(error) == error.message


def test_parse_duration_valid_and_formatting():
    full = parse_duration("P1Y2M3W4DT5H6M7S")
    assert full == Duration(
        years=1, months=2, weeks=3, days=4, hours=5, minutes=6, seconds=7
    )
    assert full.to_dict() == {
        "years": 1,
        "months": 2,
        "weeks": 3,
        "days": 4,
        "hours": 5,
        "minutes": 6,
        "seconds": 7,
        "sign": 1,
    }
    assert format_duration(full) == "P1Y2M3W4DT5H6M7S"
    assert format_duration("PT90M") == "PT90M"
    assert format_duration("-P2W") == "-P2W"
    assert format_duration("+P0D") == "P0D"
    assert parse_duration("P2W") == Duration(weeks=2)
    assert parse_duration("PT30M") == Duration(minutes=30)
    negative = parse_duration("-P1Y2M3DT4H5M6S")
    assert negative.sign == -1 and format_duration(negative) == "-P1Y2M3DT4H5M6S"
    assert parse_duration(format_duration(negative)) == negative
    zero = parse_duration("PT0S")
    assert zero.is_zero is True and zero.sign == 1
    assert format_duration(zero) == "P0D"
    assert parse_duration("P0D").is_zero is True


def test_parse_duration_and_duration_validation():
    for bad in (None, 12, timedelta(days=1)):
        _expect_date_error(lambda value=bad: parse_duration(value), "INVALID_TYPE")
    for bad in (
        "",
        "P",
        "PT",
        "P1DT",
        "P1D2D",
        "P1.5D",
        "p1d",
        "1D",
        "P-1D",
        "P1M2Y",
        "P1Y2M3W4DT5H6M7S8X",
        "PT1S2H",
    ):
        _expect_date_error(lambda value=bad: parse_duration(value), "INVALID_DURATION")
    _expect_date_error(
        lambda: parse_duration("P99999999D"), "DURATION_OUT_OF_RANGE"
    )
    _expect_date_error(
        lambda: Duration(days=-1), "DURATION_OUT_OF_RANGE"
    )
    _expect_date_error(
        lambda: Duration(days=MAX_DURATION_COMPONENT + 1), "DURATION_OUT_OF_RANGE"
    )
    _expect_date_error(lambda: Duration(days=True), "INVALID_DURATION")
    _expect_date_error(lambda: Duration(sign=0), "INVALID_SIGN")
    _expect_date_error(lambda: Duration(sign=-1.0), "INVALID_SIGN")
    _expect_date_error(lambda: format_duration(5), "INVALID_TYPE")
    _expect_date_error(lambda: format_duration("P"), "INVALID_DURATION")


def test_add_duration_calendar_clamping_and_signs():
    assert add_duration("2026-01-31", "P1M") == date(2026, 2, 28)
    assert add_duration("2024-01-31", "P1M") == date(2024, 2, 29)
    assert add_duration("2024-02-29", "P1Y") == date(2025, 2, 28)
    assert add_duration("2026-01-01", "P2W") == date(2026, 1, 15)
    assert add_duration("2026-03-31", "-P1M") == date(2026, 2, 28)
    assert add_duration("2026-05-31", "-P3M") == date(2026, 2, 28)
    assert add_duration("2026-01-01", "P1Y2M3D") == date(2027, 3, 4)
    assert add_duration("2026-01-10", "-P1Y2M3D") == date(2024, 11, 7)
    assert add_duration(date(2026, 1, 31), Duration(months=1)) == date(2026, 2, 28)
    assert add_duration("2026-01-01", "P0D") == date(2026, 1, 1)
    assert add_duration("2026-01-01", "-P0D") == date(2026, 1, 1)
    assert add_duration("9999-12-31", "-P1D") == date(9999, 12, 30)
    assert add_duration("0001-01-01", "P1D") == date(1, 1, 2)


def test_add_duration_datetime_and_errors():
    base = datetime(2026, 1, 1, 23, 30, 0)
    assert add_duration(base, "PT2H") == datetime(2026, 1, 2, 1, 30, 0)
    assert add_duration(base, "-PT45M") == datetime(2026, 1, 1, 22, 45, 0)
    assert add_duration(base, "P1DT1H1M1S") == datetime(2026, 1, 3, 0, 31, 1)
    assert isinstance(add_duration(base, "P6M"), datetime)
    assert add_duration("2026-01-31", "P1M") == date(2026, 2, 28)
    _expect_date_error(
        lambda: add_duration("2026-01-01", "PT1H"), "TIME_REQUIRES_DATETIME"
    )
    _expect_date_error(
        lambda: add_duration("2026-01-01", "P1DT1S"), "TIME_REQUIRES_DATETIME"
    )
    for start, duration in (
        ("9999-12-31", "P1D"),
        ("0001-01-01", "-P1D"),
        ("9999-12-01", "P1M"),
        ("0001-01-01", "-P1M"),
        ("9999-01-01", "P1Y"),
    ):
        _expect_date_error(
            lambda a=start, b=duration: add_duration(a, b), "DATE_OUT_OF_RANGE"
        )
    for bad in (None, 5, ["2026-01-01"]):
        _expect_date_error(
            lambda value=bad: add_duration(value, "P1D"), "INVALID_TYPE"
        )
    _expect_date_error(
        lambda: add_duration("2026-01-01", 5), "INVALID_TYPE"
    )
    _expect_date_error(
        lambda: add_duration("2026-01-01", "P"), "INVALID_DURATION"
    )
    _expect_date_error(
        lambda: add_duration("2026-02-30", "P1D"), "INVALID_DATE"
    )


def test_format_date_styles_and_validation():
    sample = date(2026, 1, 5)
    assert format_date(sample) == "2026-01-05"
    assert format_date(sample, "iso") == "2026-01-05"
    assert format_date(sample, "compact") == "20260105"
    assert format_date(sample, "us") == "01/05/2026"
    assert format_date(sample, "eu") == "05/01/2026"
    assert format_date(sample, "long") == "January 5, 2026"
    assert format_date(sample, "weekday") == "Monday, January 5, 2026"
    assert format_date(sample, "iso_week") == "2026-W02-1"
    assert format_date("2024-02-29", "weekday") == "Thursday, February 29, 2024"
    assert format_date(datetime(2026, 12, 31, 23, 59), "long") == "December 31, 2026"
    assert format_date(date(2021, 1, 1), "iso_week") == "2020-W53-5"
    assert format_date(date(1, 1, 1), "iso") == "0001-01-01"
    for style in ("unknown", "", None, 5):
        _expect_date_error(
            lambda value=style: format_date(sample, value), "INVALID_STYLE"
        )
    for bad in (None, 123, ["2026-01-01"]):
        _expect_date_error(
            lambda value=bad: format_date(value), "INVALID_TYPE"
        )
    _expect_date_error(lambda: format_date("not-a-date"), "INVALID_DATE_FORMAT")


def test_business_days_ranges_and_inclusive_modes():
    monday = date(2026, 1, 5)
    friday = date(2026, 1, 9)
    assert business_days(monday, friday) == 5
    assert business_days(monday, friday, inclusive="both") == 5
    assert business_days(monday, friday, inclusive="start") == 4
    assert business_days(monday, friday, inclusive="end") == 4
    assert business_days(monday, friday, inclusive="none") == 3
    saturday = date(2026, 1, 10)
    sunday = date(2026, 1, 11)
    assert business_days(saturday, sunday) == 0
    assert business_days(saturday, sunday, inclusive="start") == 0
    assert business_days(monday, monday) == 1
    assert business_days(monday, monday, inclusive="start") == 0
    assert business_days(monday, monday, inclusive="end") == 0
    assert business_days(monday, monday, inclusive="none") == 0
    assert business_days(saturday, saturday) == 0
    assert business_days("2026-01-05", "2026-01-09") == 5
    assert business_days(datetime(2026, 1, 5, 8), datetime(2026, 1, 9, 18)) == 5
    assert business_days("2026-01-01", "2026-12-31") == 261
    assert business_days("2026-01-05", "2026-01-09", inclusive="none") == 3
    assert business_days("2026-01-05", "2026-01-06", inclusive="none") == 0


def test_business_days_holidays_and_validation():
    start, end = "2026-01-05", "2026-01-09"
    assert business_days(start, end, holidays=["2026-01-07"]) == 4
    assert business_days(
        start, end, holidays=["2026-01-07", date(2026, 1, 7), datetime(2026, 1, 7)]
    ) == 4
    assert business_days(start, end, holidays=["2026-01-10"]) == 5
    assert business_days(start, end, holidays=["2025-12-31", "2026-01-12"]) == 5
    assert business_days(start, end, holidays=None) == 5
    assert business_days(start, end, holidays=[]) == 5
    assert business_days(start, end, holidays=["2026-01-09"], inclusive="start") == 4
    assert business_days(start, end, holidays=["2026-01-08"], inclusive="start") == 3
    assert business_days(start, end, holidays=("2026-01-06",)) == 4
    _expect_date_error(
        lambda: business_days(end, start), "INVALID_RANGE"
    )
    for bad_inclusive in ("all", "", None, 5):
        _expect_date_error(
            lambda value=bad_inclusive: business_days(start, end, inclusive=value),
            "INVALID_INCLUSIVE",
        )
    _expect_date_error(
        lambda: business_days(start, end, holidays="2026-01-07"),
        "INVALID_HOLIDAYS",
    )
    _expect_date_error(
        lambda: business_days(start, end, holidays={"2026-01-07": True}),
        "INVALID_HOLIDAYS",
    )
    _expect_date_error(
        lambda: business_days(start, end, holidays=5),
        "INVALID_HOLIDAYS",
    )
    for bad_holiday in (None, 5, "bad-date", "2026-02-30"):
        _expect_date_error(
            lambda value=bad_holiday: business_days(start, end, holidays=[value]),
            "INVALID_HOLIDAY",
        )
    _expect_date_error(
        lambda: business_days(None, end), "INVALID_TYPE"
    )
    _expect_date_error(
        lambda: business_days(start, 123), "INVALID_TYPE"
    )
    _expect_date_error(
        lambda: business_days("bad", end), "INVALID_DATE_FORMAT"
    )


def test_is_business_day_and_error_serialization():
    assert is_business_day("2026-01-05") is True
    assert is_business_day(date(2026, 1, 10)) is False
    assert is_business_day(datetime(2026, 1, 5, 23, 59)) is True
    assert is_business_day("2026-01-05", holidays=["2026-01-05"]) is False
    assert is_business_day("2026-01-10", holidays=["2026-01-10"]) is False
    _expect_date_error(lambda: is_business_day(None), "INVALID_TYPE")
    _expect_date_error(
        lambda: is_business_day("2026-01-05", holidays="2026-01-05"),
        "INVALID_HOLIDAYS",
    )
    _expect_date_error(
        lambda: is_business_day("2026-01-05", holidays=[123]), "INVALID_HOLIDAY"
    )
    error = _expect_date_error(
        lambda: add_duration("2026-01-01", "nope"), "INVALID_DURATION"
    )
    payload = error.to_dict()
    assert set(payload) == {"code", "field", "message"}
    assert payload["field"] == "duration"
    assert str(error) == payload["message"]
```

## Examples

### Parse and Format Dates

```python
sample = "2026-01-05"
print("parsed:", parse_iso_date(sample))
for style in ("iso", "compact", "us", "eu", "long", "weekday", "iso_week"):
    print(style, "->", format_date(sample, style))
```

### Duration Arithmetic and Clamping

```python
for start, duration in (
    ("2026-01-31", "P1M"),
    ("2024-01-31", "P1M"),
    ("2024-02-29", "P1Y"),
    ("2026-03-31", "-P1M"),
    ("2026-01-01", "P2W3D"),
):
    print(start, "+", duration, "=", add_duration(start, duration))
parsed = parse_duration("P1Y2M3DT4H5M6S")
print("duration:", parsed.to_dict(), "canonical:", format_duration(parsed))
```

### Datetime Arithmetic

```python
base = datetime(2026, 1, 1, 23, 30, 0)
print(add_duration(base, "PT2H"))
print(add_duration(base, "P1DT1H1M1S"))
print(add_duration(base, "-PT45M"))
```

### Business Days With Holidays

```python
holidays = ["2026-01-07", "2026-01-10", "2026-01-07"]
for mode in ("both", "start", "end", "none"):
    print(mode, business_days("2026-01-05", "2026-01-09", holidays, mode))
print("year 2026 weekdays:", business_days("2026-01-01", "2026-12-31"))
print("is business day:", is_business_day("2026-01-07", holidays))
```

### Structured Errors

```python
for call in (
    lambda: parse_iso_date("2023-02-29"),
    lambda: add_duration("2026-01-01", "PT1H"),
    lambda: business_days("2026-01-09", "2026-01-05"),
    lambda: format_date("2026-01-05", "unknown"),
):
    try:
        call()
    except DateValidationError as error:
        print(error.code, error.to_dict())
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter declares `example-date-utils`, `Date and Duration Module`, version
  `2.0.0`, type `module`, MIT license, Python `>=3.12`, no dependencies,
  capabilities `parse_iso_date`, `add_duration`, `format_date`, and
  `business_days`, and filesystem read permission.
- Python 3.12 standard library only (`calendar`, `re`, `dataclasses`,
  `datetime`, `typing`), offline, deterministic, and free of filesystem or
  network I/O, clock reads, locale dependence, or environment access.
- `parse_iso_date` accepts only strict ASCII `YYYY-MM-DD` dates within years
  1 through 9999 and distinguishes format errors from invalid calendar dates.
- `Duration` is immutable, validates every component and sign at construction,
  and round-trips through `parse_duration` and `format_duration` in canonical
  order.
- `add_duration` clamps month-end dates, applies calendar months before weeks,
  days, and time, preserves datetime type and timezone objects, and rejects
  time components on plain dates.
- `format_date` has deterministic English names and fixed styles independent
  of process locale; `iso_week` uses Python's ISO year, week, and weekday.
- `business_days` uses O(1) weekday arithmetic for weekday counts, ignores
  weekend and out-of-range holidays, deduplicates repeated holidays, and
  validates reversed ranges and inclusive modes.
- Every error path raises `DateValidationError` with `code`, `field`,
  `message`, and `to_dict()`; every capability has runnable assertions.

## Failure Modes

| Condition | Code | Behavior |
|-----------|------|----------|
| Non-string text to `parse_iso_date` | `INVALID_TYPE` | Raise with field `text` |
| Date does not match strict `YYYY-MM-DD` | `INVALID_DATE_FORMAT` | Raise before constructing date |
| Date uses nonexistent calendar day or month | `INVALID_DATE` | Raise with parser explanation |
| Duration is not a string or Duration | `INVALID_TYPE` | Raise with field `duration` |
| Duration syntax malformed or empty components | `INVALID_DURATION` | Raise with format guidance |
| Duration component above 10,000,000 | `DURATION_OUT_OF_RANGE` | Raise before arithmetic |
| Invalid direct `Duration` sign | `INVALID_SIGN` | Raise at construction |
| Time component on plain date input | `TIME_REQUIRES_DATETIME` | Raise instead of discarding time |
| Result outside years 1 through 9999 | `DATE_OUT_OF_RANGE` | Raise on overflow or invalid year |
| Unknown format style | `INVALID_STYLE` | Raise with supported style list |
| Reversed business-day range | `INVALID_RANGE` | Raise before counting |
| Unknown inclusive mode | `INVALID_INCLUSIVE` | Raise with supported modes |
| Holidays argument is string, mapping, or non-iterable | `INVALID_HOLIDAYS` | Raise before iteration |
| Holiday item has invalid type or date | `INVALID_HOLIDAY` | Raise with offending holiday context |
| Time component zero on date input | none | Allowed; date unchanged by zero delta |
| Holiday falls on weekend or outside range | none | Ignored in count |

## Quick Reference

```text
parse_iso_date("2026-01-05") -> date(2026, 1, 5)

parse_duration("P1Y2M3DT4H5M6S") -> Duration(...)
format_duration(Duration(...)) -> "P1Y2M3DT4H5M6S"
Duration(years, months, weeks, days, hours, minutes, seconds, sign=1)

add_duration(value, duration) -> date | datetime
    order: signed years/months (day clamped), then weeks/days/time

format_date(value, style="iso") -> str
    styles: iso, compact, us, eu, long, weekday, iso_week

business_days(start, end, holidays=None, inclusive="both") -> int
    inclusive: both, start, end, none
is_business_day(value, holidays=None) -> bool

DateValidationError(code, field, message).to_dict()
```

- Limits: `MAX_DURATION_COMPONENT = 10_000_000`, years `1..9999`.
- Weekdays are Monday (0) through Friday (4); weekends are Saturday/Sunday.
- Error codes: `INVALID_TYPE`, `INVALID_DATE_FORMAT`, `INVALID_DATE`,
  `INVALID_DURATION`, `DURATION_OUT_OF_RANGE`, `INVALID_SIGN`,
  `TIME_REQUIRES_DATETIME`, `DATE_OUT_OF_RANGE`, `INVALID_STYLE`,
  `INVALID_RANGE`, `INVALID_INCLUSIVE`, `INVALID_HOLIDAYS`, `INVALID_HOLIDAY`.

## Related Modules

- [Text Statistics](./module.mam) — deterministic text metrics.
- [CSV Parser Module](./csv-parser.mam) — delimited table parsing and
  validation.
- [JSON Transform Module](./json-transform.mam) — JSON validation,
  flattening, and diffing.
- [Numeric Statistics Module](./stats-utils.mam) — descriptive statistics over
  numeric samples.
- [Module Template](../../../templates/module/) — starter template for the
  `module` type.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Module Example README](../README.md)
- Python standard library documentation for `datetime`, `calendar`, and `re`
- ISO 8601 date and time format, including calendar dates and durations
