---
# MAM Metadata
id: hello-world
name: Hello World
version: 2.0.0
type: module

author: MAM Team

description: >
  Validates a caller supplied name and renders deterministic greeting variants
  with injectable timestamps and structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - hello

dependencies: []

capabilities:
  - greet

permissions:
  filesystem:
    - read
---

# Hello World

## Purpose

A production oriented greeting module that keeps the simple `greet()` contract
while adding the guardrails expected from a reusable library: strict name
validation, control character rejection, bounded lengths, deterministic clock
injection for tests, selectable greeting styles, and safe custom templates.

The module is fully offline and uses only the Python standard library. Default
calls still return `greeting` and `timestamp` keys, while invalid input never
raises from `greet()`: it returns `ok: false` together with a list of structured
diagnostics that callers can log, map to HTTP status codes, or surface in a UI.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | No | Name to greet, defaults to `World`; 1-64 characters after trimming |
| style | string | No | `standard`, `formal`, `casual`, or `enthusiastic`; defaults to `standard` |
| template | string | No | Custom greeting template containing only the `{name}` placeholder |
| now | datetime or string | No | Explicit UTC timestamp or ISO 8601 string used for tests |
| clock | callable | No | Zero-argument callable returning a `datetime` for timestamp injection |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when validation succeeded and a greeting was rendered |
| greeting | string or null | Rendered greeting message, or null when validation failed |
| timestamp | string or null | ISO 8601 UTC timestamp of the greeting attempt |
| name | string or null | Normalized name used in the greeting |
| style | string or null | Validated style identifier when supplied |
| template_used | string or null | Template that produced the greeting |
| diagnostics | list | Structured diagnostic objects with code, severity, message, and field |

## Capabilities

### greet

Validate a name, style, optional template, and timestamp source, then render a
single greeting result. Validation failures are reported as data rather than
exceptions so batch callers can process mixed valid and invalid inputs safely.

## Rules

- `greet(name="World")` MUST keep returning a mapping with `greeting` and `timestamp` keys.
- Names MUST be strings between 1 and 64 Unicode code points after validation.
- Control, format, and non-space whitespace characters MUST be rejected.
- Multiple internal spaces and surrounding whitespace MAY be normalized to single spaces.
- Unknown styles MUST produce an `UNKNOWN_STYLE` diagnostic and no greeting.
- Custom templates MUST contain `{name}` and MUST NOT use other fields, conversions, or format specs.
- Timestamp resolution MUST prefer `now`, then `clock`, then the current UTC time.
- Naive datetimes MUST be interpreted as UTC and serialized with an explicit offset.
- Validation and rendering MUST be deterministic and MUST NOT perform I/O or network access.

## Workflow

```mermaid
flowchart TD
    A[Inputs: name, style, template, now, clock] --> B[Resolve timestamp]
    B --> C[Validate name]
    C --> D[Validate style and template]
    D --> E{Any error diagnostics}
    E -->|yes| F[Return ok false with null greeting]
    E -->|no| G[Normalize name and render template]
    G --> H{GREETING_TOO_LONG}
    H -->|yes| F
    H -->|no| I[Return ok true with greeting and timestamp]
```

## Python

### Validation Model

```python
"""Deterministic greeting module (standard library only)."""
from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
import string
from typing import Any
import unicodedata

DEFAULT_NAME = "World"
DEFAULT_STYLE = "standard"
MAX_NAME_LENGTH = 64
MAX_TEMPLATE_LENGTH = 200
MAX_GREETING_LENGTH = 200

STYLE_TEMPLATES: dict[str, str] = {
    "standard": "Hello, {name}! Welcome to MAM.",
    "formal": "Greetings, {name}. Welcome to MAM.",
    "casual": "Hey, {name}! Glad you are here with MAM.",
    "enthusiastic": "Hello, {name}! Great to see you in MAM!",
}
VALID_STYLES: tuple[str, ...] = tuple(STYLE_TEMPLATES)


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation diagnostic returned to API callers."""

    code: str
    severity: str
    message: str
    field: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
        }


def _diagnostic(
    code: str,
    message: str,
    field: str | None = None,
    severity: str = "error",
) -> Diagnostic:
    """Create a Diagnostic with the module's standard field order."""
    return Diagnostic(code=code, severity=severity, message=message, field=field)


def describe_styles() -> dict[str, str]:
    """Return a defensive copy of the built-in style template mapping."""
    return dict(STYLE_TEMPLATES)
```

### Name and Template Validation

```python
def _has_unsafe_characters(value: str) -> bool:
    """Return True when text contains control, format, or unusual whitespace."""
    for char in value:
        if char in "\t\n\r":
            return True
        if unicodedata.category(char).startswith("C"):
            return True
        if char.isspace() and char != " ":
            return True
    return False


def _clean_name(name: str) -> str:
    """Trim surrounding spaces and collapse internal spaces to one."""
    return " ".join(name.split())


def validate_name(name: Any) -> list[Diagnostic]:
    """Validate and report every problem found in a candidate name."""
    if not isinstance(name, str):
        return [
            _diagnostic(
                "INVALID_NAME_TYPE",
                f"name must be a string, got {type(name).__name__}",
                "name",
            )
        ]
    diagnostics: list[Diagnostic] = []
    if len(name) > MAX_NAME_LENGTH:
        diagnostics.append(
            _diagnostic(
                "NAME_TOO_LONG",
                f"name must be at most {MAX_NAME_LENGTH} characters",
                "name",
            )
        )
    if _has_unsafe_characters(name):
        diagnostics.append(
            _diagnostic(
                "CONTROL_CHARACTER",
                "name must not contain control, format, or non-space whitespace characters",
                "name",
            )
        )
    if not _clean_name(name):
        diagnostics.append(
            _diagnostic(
                "EMPTY_NAME",
                "name must not be empty or whitespace",
                "name",
            )
        )
    return diagnostics


def validate_style(style: Any) -> Diagnostic | None:
    """Validate a greeting style, returning a diagnostic when unsupported."""
    if not isinstance(style, str) or style not in STYLE_TEMPLATES:
        options = ", ".join(VALID_STYLES)
        return _diagnostic(
            "UNKNOWN_STYLE",
            f"style must be one of: {options}",
            "style",
        )
    return None


def validate_template(template: Any) -> Diagnostic | None:
    """Validate a custom template containing only the {name} placeholder."""
    if template is None:
        return None
    if not isinstance(template, str):
        return _diagnostic(
            "INVALID_TEMPLATE",
            "template must be a string or null",
            "template",
        )
    if not template.strip():
        return _diagnostic(
            "INVALID_TEMPLATE",
            "template must not be empty or whitespace",
            "template",
        )
    if len(template) > MAX_TEMPLATE_LENGTH:
        return _diagnostic(
            "INVALID_TEMPLATE",
            f"template must be at most {MAX_TEMPLATE_LENGTH} characters",
            "template",
        )
    formatter = string.Formatter()
    field_names: list[str] = []
    try:
        for _literal, field_name, format_spec, conversion in formatter.parse(template):
            if field_name is None:
                continue
            if format_spec or conversion:
                return _diagnostic(
                    "INVALID_TEMPLATE",
                    "template fields must not use format specs or conversions",
                    "template",
                )
            field_names.append(field_name)
    except ValueError as exc:
        return _diagnostic(
            "INVALID_TEMPLATE",
            f"template syntax is invalid: {exc}",
            "template",
        )
    if not field_names:
        return _diagnostic(
            "INVALID_TEMPLATE",
            "template must include the {name} placeholder",
            "template",
        )
    if any(field != "name" for field in field_names):
        return _diagnostic(
            "INVALID_TEMPLATE",
            "template may reference only the {name} placeholder",
            "template",
        )
    return None
```

### Timestamp Resolution and Greeting API

```python
def _iso_utc(moment: datetime) -> str:
    """Normalize a datetime to UTC and serialize it as ISO 8601."""
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).isoformat()


def resolve_timestamp(
    now: datetime | str | None = None,
    clock: Callable[[], datetime] | None = None,
) -> tuple[str | None, list[Diagnostic]]:
    """Resolve an explicit timestamp, an injected clock, or the current UTC time."""
    moment: datetime
    if now is not None:
        if isinstance(now, datetime):
            moment = now
        elif isinstance(now, str):
            candidate = now.strip()
            if not candidate:
                return None, [
                    _diagnostic(
                        "INVALID_TIMESTAMP",
                        "now must be a non-empty ISO 8601 string",
                        "now",
                    )
                ]
            if candidate.endswith(("Z", "z")):
                candidate = candidate[:-1] + "+00:00"
            try:
                moment = datetime.fromisoformat(candidate)
            except ValueError:
                return None, [
                    _diagnostic(
                        "INVALID_TIMESTAMP",
                        f"now is not a valid ISO 8601 timestamp: {now!r}",
                        "now",
                    )
                ]
        else:
            return None, [
                _diagnostic(
                    "INVALID_TIMESTAMP",
                    f"now must be a datetime or ISO 8601 string, got {type(now).__name__}",
                    "now",
                )
            ]
    elif clock is not None:
        if not callable(clock):
            return None, [
                _diagnostic("INVALID_CLOCK", "clock must be callable or null", "clock")
            ]
        try:
            moment = clock()
        except Exception as exc:  # caller supplied clock: convert failures to data
            return None, [
                _diagnostic(
                    "CLOCK_ERROR",
                    f"clock raised {type(exc).__name__}: {exc}",
                    "clock",
                )
            ]
        if not isinstance(moment, datetime):
            return None, [
                _diagnostic(
                    "INVALID_CLOCK",
                    f"clock must return datetime, got {type(moment).__name__}",
                    "clock",
                )
            ]
    else:
        moment = datetime.now(timezone.utc)
    return _iso_utc(moment), []


def render_greeting(
    name: str,
    style: str = DEFAULT_STYLE,
    template: str | None = None,
) -> str:
    """Render a validated name with a custom template or built-in style."""
    chosen = template if template is not None else STYLE_TEMPLATES[style]
    return chosen.format(name=name)


def greet(
    name: str = DEFAULT_NAME,
    *,
    style: str = DEFAULT_STYLE,
    template: str | None = None,
    now: datetime | str | None = None,
    clock: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Return a validated greeting with timestamp and structured diagnostics.

    Validation failures return `ok: false`, a null greeting, and every
    diagnostic collected in a single pass. Valid calls preserve the original
    `greeting` and `timestamp` keys while adding audit friendly metadata.
    """
    timestamp, timestamp_diagnostics = resolve_timestamp(now=now, clock=clock)
    diagnostics: list[Diagnostic] = list(timestamp_diagnostics)
    diagnostics.extend(validate_name(name))
    style_diagnostic = validate_style(style)
    if style_diagnostic is not None:
        diagnostics.append(style_diagnostic)
    template_diagnostic = validate_template(template)
    if template_diagnostic is not None:
        diagnostics.append(template_diagnostic)
    if diagnostics:
        return {
            "ok": False,
            "greeting": None,
            "timestamp": timestamp,
            "name": name if isinstance(name, str) else None,
            "style": style if isinstance(style, str) and style in STYLE_TEMPLATES else None,
            "template_used": template if isinstance(template, str) else None,
            "diagnostics": [item.as_dict() for item in diagnostics],
        }
    cleaned_name = _clean_name(name)
    selected_template = template if template is not None else STYLE_TEMPLATES[style]
    greeting = render_greeting(cleaned_name, style=style, template=template)
    if len(greeting) > MAX_GREETING_LENGTH:
        diagnostic = _diagnostic(
            "GREETING_TOO_LONG",
            f"rendered greeting exceeds {MAX_GREETING_LENGTH} characters",
            "template",
        )
        return {
            "ok": False,
            "greeting": None,
            "timestamp": timestamp,
            "name": cleaned_name,
            "style": style,
            "template_used": selected_template,
            "diagnostics": [diagnostic.as_dict()],
        }
    return {
        "ok": True,
        "greeting": greeting,
        "timestamp": timestamp,
        "name": cleaned_name,
        "style": style,
        "template_used": selected_template,
        "diagnostics": [],
    }


def greet_many(
    names: Sequence[Any],
    *,
    style: str = DEFAULT_STYLE,
    template: str | None = None,
    now: datetime | str | None = None,
    clock: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Greet a batch of names independently and return aggregate diagnostics."""
    if isinstance(names, (str, bytes)) or not isinstance(names, Sequence):
        diagnostic = _diagnostic(
            "INVALID_NAMES",
            "names must be a sequence of names, not a single string",
            "names",
        ).as_dict()
        return {
            "ok": False,
            "results": [],
            "summary": {"total": 0, "succeeded": 0, "failed": 0},
            "diagnostics": [diagnostic],
        }
    results = [
        greet(item, style=style, template=template, now=now, clock=clock)
        for item in names
    ]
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
name: World
style: standard
now: "2026-01-01T00:00:00Z"
```

### Expected

```yaml
ok: true
greeting: "Hello, World! Welcome to MAM."
timestamp: "2026-01-01T00:00:00+00:00"
```

```python
FIXED_NOW = "2026-01-01T00:00:00+00:00"


def test_default_greeting_is_stable():
    result = greet("World", now=FIXED_NOW)
    assert result["ok"] is True
    assert result["greeting"] == "Hello, World! Welcome to MAM."
    assert result["timestamp"] == FIXED_NOW
    assert result["diagnostics"] == []


def test_default_name_and_timestamp_keys():
    result = greet(now=FIXED_NOW)
    assert result["greeting"] == "Hello, World! Welcome to MAM."
    assert "timestamp" in result and result["timestamp"].endswith("+00:00")


def test_custom_name_trimmed_and_collapsed():
    result = greet("  Alice   Smith  ", now=FIXED_NOW)
    assert result["ok"] is True
    assert result["name"] == "Alice Smith"
    assert "Alice Smith" in result["greeting"]


def test_injected_clock_controls_timestamp():
    from datetime import datetime, timezone

    fixed = datetime(2030, 5, 1, 12, 30, tzinfo=timezone.utc)
    result = greet("Clock", clock=lambda: fixed)
    assert result["timestamp"] == "2030-05-01T12:30:00+00:00"
    assert greet("Clock", clock=lambda: fixed) == result


def test_naive_datetime_is_treated_as_utc():
    from datetime import datetime

    result = greet("Naive", now=datetime(2026, 1, 1, 0, 0, 0))
    assert result["timestamp"] == "2026-01-01T00:00:00+00:00"


def test_all_built_in_styles():
    expected = {
        "standard": "Hello, MAM! Welcome to MAM.",
        "formal": "Greetings, MAM. Welcome to MAM.",
        "casual": "Hey, MAM! Glad you are here with MAM.",
        "enthusiastic": "Hello, MAM! Great to see you in MAM!",
    }
    for style, greeting in expected.items():
        result = greet("MAM", style=style, now=FIXED_NOW)
        assert result["ok"] is True
        assert result["greeting"] == greeting
        assert result["style"] == style


def test_custom_template_and_escaped_braces():
    result = greet("Ada", template="Hi {{friend}} {name}!", now=FIXED_NOW)
    assert result["ok"] is True
    assert result["greeting"] == "Hi {friend} Ada!"
    assert result["template_used"] == "Hi {{friend}} {name}!"


def test_invalid_name_types_return_diagnostics():
    for bad in (None, 123, ["Ada"], {"name": "Ada"}):
        result = greet(bad, now=FIXED_NOW)
        assert result["ok"] is False and result["greeting"] is None
        assert result["diagnostics"][0]["code"] == "INVALID_NAME_TYPE"


def test_empty_name_is_rejected():
    result = greet("   \t  ", now=FIXED_NOW)
    assert result["ok"] is False
    codes = {item["code"] for item in result["diagnostics"]}
    assert "EMPTY_NAME" in codes


def test_control_characters_are_rejected():
    for bad in ("Ada\nLovelace", "Ada\u0000", "Ada\u202e", "Ada\u00a0Byron"):
        result = greet(bad, now=FIXED_NOW)
        assert result["ok"] is False
        codes = {item["code"] for item in result["diagnostics"]}
        assert "CONTROL_CHARACTER" in codes


def test_name_length_boundaries():
    allowed = "A" * MAX_NAME_LENGTH
    rejected = "A" * (MAX_NAME_LENGTH + 1)
    assert greet(allowed, now=FIXED_NOW)["ok"] is True
    result = greet(rejected, now=FIXED_NOW)
    assert result["ok"] is False
    assert result["diagnostics"][0]["code"] == "NAME_TOO_LONG"


def test_unicode_names_are_supported():
    result = greet("Zoë 李", now=FIXED_NOW)
    assert result["ok"] is True
    assert "Zoë 李" in result["greeting"]


def test_unknown_style_is_reported():
    result = greet("Ada", style="dramatic", now=FIXED_NOW)
    assert result["ok"] is False and result["style"] is None
    assert result["diagnostics"][0]["code"] == "UNKNOWN_STYLE"


def test_invalid_templates_are_rejected():
    cases = (
        ("", "INVALID_TEMPLATE"),
        ("Hello there", "INVALID_TEMPLATE"),
        ("Hello {other}", "INVALID_TEMPLATE"),
        ("Hello {name!r}", "INVALID_TEMPLATE"),
        ("Hello {name:>10}", "INVALID_TEMPLATE"),
        ("Hello {name", "INVALID_TEMPLATE"),
        (42, "INVALID_TEMPLATE"),
    )
    for template, code in cases:
        result = greet("Ada", template=template, now=FIXED_NOW)
        assert result["ok"] is False
        assert any(item["code"] == code for item in result["diagnostics"])


def test_invalid_timestamps_and_clocks_are_reported():
    bad_string = greet("Ada", now="not-a-date")
    assert bad_string["ok"] is False
    assert bad_string["diagnostics"][0]["code"] == "INVALID_TIMESTAMP"
    bad_type = greet("Ada", now=12345)
    assert bad_type["diagnostics"][0]["code"] == "INVALID_TIMESTAMP"

    def broken_clock():
        raise RuntimeError("clock offline")

    failed_clock = greet("Ada", clock=broken_clock)
    assert failed_clock["ok"] is False
    assert failed_clock["diagnostics"][0]["code"] == "CLOCK_ERROR"
    wrong_clock = greet("Ada", clock=lambda: "2026-01-01")
    assert wrong_clock["diagnostics"][0]["code"] == "INVALID_CLOCK"
    non_callable = greet("Ada", clock="tomorrow")
    assert non_callable["diagnostics"][0]["code"] == "INVALID_CLOCK"


def test_all_diagnostics_are_collected_together():
    result = greet("x" * 80 + "\n", style="unknown", template="No placeholder")
    assert result["ok"] is False
    codes = {item["code"] for item in result["diagnostics"]}
    assert {"NAME_TOO_LONG", "CONTROL_CHARACTER", "UNKNOWN_STYLE", "INVALID_TEMPLATE"} <= codes


def test_greeting_too_long_is_rejected():
    template = "x" * 190 + "{name}"
    result = greet("A" * 20, template=template, now=FIXED_NOW)
    assert result["ok"] is False
    assert result["diagnostics"][0]["code"] == "GREETING_TOO_LONG"


def test_greet_many_batches_independently():
    batch = greet_many(["Ada", "", "Grace"], now=FIXED_NOW)
    assert batch["ok"] is False
    assert batch["summary"] == {"total": 3, "succeeded": 2, "failed": 1}
    assert batch["results"][0]["greeting"].startswith("Hello, Ada!")
    assert batch["results"][1]["diagnostics"][0]["code"] == "EMPTY_NAME"
    assert len(batch["diagnostics"]) == 1


def test_greet_many_rejects_bare_string():
    batch = greet_many("Ada", now=FIXED_NOW)
    assert batch["ok"] is False
    assert batch["diagnostics"][0]["code"] == "INVALID_NAMES"


def test_describe_styles_is_a_copy():
    styles = describe_styles()
    assert styles["standard"] == "Hello, {name}! Welcome to MAM."
    styles["standard"] = "mutated"
    assert STYLE_TEMPLATES["standard"] == "Hello, {name}! Welcome to MAM."
```

## Examples

### Standard Greeting with Fixed Timestamp

```python
result = greet(now="2026-01-01T00:00:00Z")
print(result["greeting"])
print(result["timestamp"])
print(result["diagnostics"])
```

### Styled and Custom Template Greetings

```python
for style in ("formal", "casual", "enthusiastic"):
    print(greet("Ada", style=style, now="2026-01-01T00:00:00Z")["greeting"])

print(greet("Grace", template="Welcome, {name}!", now="2026-01-01T00:00:00Z")["greeting"])
```

### Structured Validation Failure

```python
invalid = greet("Ada\nLovelace", style="dramatic", now="2026-01-01T00:00:00Z")
print(invalid["ok"], invalid["greeting"])
for diagnostic in invalid["diagnostics"]:
    print(diagnostic["code"], diagnostic["field"], diagnostic["message"])
```

## Conformance

- [ ] Frontmatter preserves id `hello-world`, version `2.0.0`, type `module`, author, license, runtime, tags, empty dependencies, capability `greet`, and permissions.
- [ ] `greet(name="World")` returns a mapping containing `greeting` and `timestamp`.
- [ ] Default output remains `Hello, World! Welcome to MAM.` with a valid UTC timestamp.
- [ ] Invalid names, lengths, control characters, styles, templates, and clocks return structured diagnostics without raising.
- [ ] Timestamp injection through `now` and `clock` produces deterministic results in tests.
- [ ] Custom templates allow only `{name}` and reject format specs, conversions, and other fields.
- [ ] Batch greeting reports independent per-item results and aggregate diagnostics.
- [ ] All Python tests pass when code fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Wrong name type | Caller passes null, number, list, or object | `INVALID_NAME_TYPE` | Pass a string name |
| Empty name | Name is blank or whitespace only | `EMPTY_NAME` | Provide at least one visible character |
| Name too long | Name exceeds 64 code points | `NAME_TOO_LONG` | Truncate or reject at the caller boundary |
| Control characters | Newline, tab, bidi, or format characters present | `CONTROL_CHARACTER` | Sanitize input before greeting |
| Unknown style | Style is not one of the four built-ins | `UNKNOWN_STYLE` | Use `standard`, `formal`, `casual`, or `enthusiastic` |
| Invalid template | Missing `{name}`, unknown fields, or format syntax | `INVALID_TEMPLATE` | Use a plain template containing only `{name}` |
| Invalid timestamp | Unparseable or unsupported `now` value | `INVALID_TIMESTAMP` | Pass a `datetime` or ISO 8601 string |
| Broken clock | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return a timezone-aware `datetime` |
| Oversized greeting | Template repeats the name too many times | `GREETING_TOO_LONG` | Shorten template or name |
| Bad batch argument | A bare string or non-sequence is passed to `greet_many` | `INVALID_NAMES` | Pass a list or tuple of names |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Greet one name | `greet(name="World", style="standard", template=None, now=None, clock=None)` |
| Greet a batch | `greet_many(names, ...)` |
| Validate a name | `validate_name(name)` |
| List built-in styles | `describe_styles()`, `STYLE_TEMPLATES` |
| Validate style and template | `validate_style(style)`, `validate_template(template)` |
| Resolve a timestamp | `resolve_timestamp(now=None, clock=None)` |
| Render without validation | `render_greeting(name, style, template)` |

## Related Modules

- [Basic System](../../system.mam) composes this module into the basic utility workflow.
- [Calculator](calculator.mam) returns structured result dictionaries with the same ok/error shape.
- [Text Transform](text-transform.mam) applies deterministic case transformations to greeting text.
- [String Utilities](string-utils.mam) counts words and extracts emails from message bodies.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Inputs Section Specification](../../../../spec/sections/inputs.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
- [Basic Project README](../README.md)
