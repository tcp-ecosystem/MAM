---
# MAM Metadata
id: hello
name: Hello
version: 2.0.0
type: module

author: LifeJiggy

description: >
  Deterministic greeting module with validated names, selectable styles,
  safe custom templates, injectable timestamps, batch greeting, and
  structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - starter

dependencies: []

capabilities:
  - greet

permissions:
  filesystem:
    - read
---

# Hello

## Purpose

Return a deterministic greeting for a supplied name while enforcing the
guardrails expected from a reusable production module. The module keeps the
familiar `greet()` entry point, adds strict name and template validation,
supports several greeting styles, accepts an injectable UTC timestamp source
for reproducible tests, and reports every validation problem as structured
data instead of leaking exceptions to batch callers.

The implementation is offline, standard-library only, and side-effect free.
It is intentionally small enough to serve as the starter scenario module while
still demonstrating validation, diagnostics, batch aggregation, and
conformance-oriented documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | No | Name to greet, defaults to `World`; 1-64 characters after trimming |
| style | string | No | `standard`, `formal`, `casual`, or `enthusiastic`; defaults to `standard` |
| template | string or null | No | Custom template containing only the `{name}` placeholder |
| now | datetime or string | No | Explicit UTC timestamp or ISO 8601 string for deterministic output |
| clock | callable | No | Zero-argument callable returning a `datetime` when `now` is absent |
| names | list or tuple | No | Sequence of names passed to `greet_many` for batch processing |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when validation succeeded and the greeting was rendered |
| greeting | string or null | Rendered greeting text, or null when validation failed |
| timestamp | string or null | ISO 8601 UTC timestamp of the attempt, or null when invalid |
| name | string or null | Normalized name that was used in the greeting |
| style | string or null | Validated style identifier when the style was accepted |
| template_used | string or null | Effective template string that produced the greeting |
| diagnostics | list | Structured diagnostic objects with code, severity, message, and field |
| summary | dict | Batch counts with `total`, `succeeded`, and `failed` keys |
| results | list | Per-name greeting results returned by `greet_many` |

## Capabilities

### greet

Validate the supplied name, style, template, and timestamp source, then render
one greeting result. Validation failures are returned as `ok: false` with a
non-empty diagnostics list and a null greeting rather than raising, which lets
callers process mixed valid and invalid batch inputs safely.

## Rules

- `greet(name="World")` MUST return a mapping containing `greeting` and `timestamp` keys.
- Names MUST be strings between 1 and 64 Unicode code points after trimming.
- Control characters, format characters, and non-space whitespace MUST be rejected.
- Surrounding spaces MUST be trimmed and internal runs of spaces MUST collapse to one space.
- Unknown styles MUST produce an `UNKNOWN_STYLE` diagnostic and no greeting.
- Custom templates MUST contain `{name}` and MUST NOT use other fields, conversions, or format specs.
- Timestamp resolution MUST prefer `now`, then `clock`, then the current UTC time.
- Naive datetimes MUST be treated as UTC and serialized with an explicit `+00:00` offset.
- Validation and rendering MUST be deterministic, offline, and free of filesystem or network access.
- Metadata MUST remain unchanged: id `hello`, type `module`, version `2.0.0`, capability `greet`.

## Workflow

```mermaid
flowchart TD
    A[Inputs: name, style, template, now, clock] --> B[Resolve timestamp]
    B --> C[Validate name]
    C --> D[Validate style]
    D --> E[Validate template]
    E --> F{Any error diagnostics}
    F -->|yes| G[Return ok false with null greeting]
    F -->|no| H[Full greeting length check]
    H -->|too long| G
    H -->|within limit| I[Return ok true with greeting and timestamp]
    G --> J[Expose diagnostics with code and field]
    I --> K[Serialize ISO 8601 timestamp]
```

## Python

### Constants and Diagnostics

```python
"""Deterministic greeting module using only the Python standard library."""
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
MAX_GREETING_LENGTH = 250

GREETING_STYLES: dict[str, str] = {
    "standard": "Hello, {name}!",
    "formal": "Dear {name}, welcome.",
    "casual": "Hey {name}!",
    "enthusiastic": "Hello, {name}! Great to see you!",
}
VALID_STYLES: tuple[str, ...] = tuple(GREETING_STYLES)


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation finding returned to callers."""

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
    """Create a diagnostic using the module's canonical field order."""
    return Diagnostic(code=code, severity=severity, message=message, field=field)


def describe_styles() -> dict[str, str]:
    """Return a defensive copy of the built-in style template mapping."""
    return dict(GREETING_STYLES)
```

### Name, Style, and Template Validation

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
    """Trim surrounding spaces and collapse internal spaces to a single space."""
    return " ".join(name.split())


def validate_name(name: Any) -> list[Diagnostic]:
    """Report every validation problem found in a candidate name."""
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
            _diagnostic("EMPTY_NAME", "name must contain at least one visible character", "name")
        )
    return diagnostics


def validate_style(style: Any) -> list[Diagnostic]:
    """Validate that a style identifier is one of the built-in styles."""
    if not isinstance(style, str):
        return [
            _diagnostic(
                "INVALID_STYLE_TYPE",
                f"style must be a string, got {type(style).__name__}",
                "style",
            )
        ]
    if style not in GREETING_STYLES:
        return [
            _diagnostic(
                "UNKNOWN_STYLE",
                f"style must be one of: {', '.join(VALID_STYLES)}",
                "style",
            )
        ]
    return []


def validate_template(template: Any) -> list[Diagnostic]:
    """Validate a custom greeting template containing only `{name}`."""
    if template is None:
        return []
    if not isinstance(template, str):
        return [_diagnostic("INVALID_TEMPLATE", "template must be a string or null", "template")]
    diagnostics: list[Diagnostic] = []
    if not template.strip():
        diagnostics.append(
            _diagnostic("INVALID_TEMPLATE", "template must not be empty", "template")
        )
    if len(template) > MAX_TEMPLATE_LENGTH:
        diagnostics.append(
            _diagnostic(
                "INVALID_TEMPLATE",
                f"template must be at most {MAX_TEMPLATE_LENGTH} characters",
                "template",
            )
        )
    formatter = string.Formatter()
    seen_name = False
    try:
        for _, field_name, format_spec, conversion in formatter.parse(template):
            if field_name is None:
                continue
            if field_name != "name":
                diagnostics.append(
                    _diagnostic(
                        "INVALID_TEMPLATE",
                        "template may only reference the `name` field",
                        "template",
                    )
                )
            elif format_spec or conversion:
                diagnostics.append(
                    _diagnostic(
                        "INVALID_TEMPLATE",
                        "template must not use format specs or conversions",
                        "template",
                    )
                )
            else:
                seen_name = True
    except ValueError as exc:
        diagnostics.append(
            _diagnostic("INVALID_TEMPLATE", f"template syntax error: {exc}", "template")
        )
    if not seen_name and not any(d.code == "INVALID_TEMPLATE" for d in diagnostics):
        diagnostics.append(
            _diagnostic(
                "INVALID_TEMPLATE",
                "template must contain the `{name}` placeholder",
                "template",
            )
        )
    return diagnostics
```

### Timestamp Resolution and Greeting API

```python
def _parse_timestamp(value: Any) -> tuple[datetime | None, list[Diagnostic]]:
    """Parse a datetime or ISO 8601 string into an aware UTC datetime."""
    if isinstance(value, datetime):
        candidate = value
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            return None, [_diagnostic("INVALID_TIMESTAMP", "timestamp must not be empty", "now")]
        if text.endswith(("Z", "z")):
            text = text[:-1] + "+00:00"
        try:
            candidate = datetime.fromisoformat(text)
        except ValueError:
            return None, [
                _diagnostic("INVALID_TIMESTAMP", "timestamp must be ISO 8601", "now")
            ]
    else:
        return None, [
            _diagnostic(
                "INVALID_TIMESTAMP",
                f"timestamp must be a datetime or ISO 8601 string, got {type(value).__name__}",
                "now",
            )
        ]
    if candidate.tzinfo is None:
        candidate = candidate.replace(tzinfo=timezone.utc)
    return candidate.astimezone(timezone.utc), []


def resolve_timestamp(
    now: Any = None,
    clock: Callable[[], datetime] | None = None,
) -> tuple[datetime | None, list[Diagnostic]]:
    """Resolve a UTC timestamp using explicit value, injected clock, or wall clock."""
    if now is not None:
        return _parse_timestamp(now)
    if clock is None:
        return datetime.now(timezone.utc), []
    if not callable(clock):
        return None, [
            _diagnostic("INVALID_CLOCK", "clock must be a zero-argument callable", "clock")
        ]
    try:
        produced = clock()
    except Exception as exc:  # pragma: no cover - defensive branch
        return None, [
            _diagnostic("CLOCK_ERROR", f"clock failed: {exc}", "clock")
        ]
    if not isinstance(produced, datetime):
        return None, [
            _diagnostic(
                "INVALID_CLOCK",
                f"clock must return a datetime, got {type(produced).__name__}",
                "clock",
            )
        ]
    if produced.tzinfo is None:
        produced = produced.replace(tzinfo=timezone.utc)
    return produced.astimezone(timezone.utc), []


def render_greeting(name: str, style: str = DEFAULT_STYLE, template: str | None = None) -> str:
    """Render a greeting from already validated inputs."""
    selected = template if template is not None else GREETING_STYLES[style]
    return selected.format(name=name)


def greet(
    name: Any = DEFAULT_NAME,
    style: Any = DEFAULT_STYLE,
    template: Any = None,
    now: Any = None,
    clock: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Validate inputs and return a structured greeting result."""
    diagnostics: list[Diagnostic] = []
    diagnostics.extend(validate_name(name))
    diagnostics.extend(validate_style(style))
    diagnostics.extend(validate_template(template))
    timestamp, time_diagnostics = resolve_timestamp(now=now, clock=clock)
    diagnostics.extend(time_diagnostics)

    clean_name: str | None = None
    if not any(
        item.field == "name" and item.severity == "error"
        for item in diagnostics
    ):
        clean_name = _clean_name(name)

    valid_style = style if not validate_style(style) else None
    effective_template: str | None = None
    greeting: str | None = None

    errors = [item for item in diagnostics if item.severity == "error"]
    if not errors:
        effective_template = template if template is not None else GREETING_STYLES[style]
        greeting = render_greeting(clean_name, style, template)
        if len(greeting) > MAX_GREETING_LENGTH:
            diagnostics.append(
                _diagnostic(
                    "GREETING_TOO_LONG",
                    f"rendered greeting exceeds {MAX_GREETING_LENGTH} characters",
                    "greeting",
                )
            )
            greeting = None
            effective_template = None
        if any(item.severity == "error" for item in diagnostics):
            greeting = None
            effective_template = None

    return {
        "ok": not any(item.severity == "error" for item in diagnostics),
        "greeting": greeting,
        "timestamp": timestamp.isoformat() if timestamp is not None else None,
        "name": clean_name,
        "style": valid_style,
        "template_used": effective_template,
        "diagnostics": [item.as_dict() for item in diagnostics],
    }


def greet_many(
    names: Sequence[str],
    style: Any = DEFAULT_STYLE,
    template: Any = None,
    now: Any = None,
    clock: Callable[[], datetime] | None = None,
) -> dict[str, Any]:
    """Greet each name independently and return aggregate batch counts."""
    if isinstance(names, (str, bytes)) or not isinstance(names, (list, tuple)):
        diagnostic = _diagnostic(
            "INVALID_NAMES",
            "names must be a list or tuple of strings",
            "names",
        )
        return {
            "ok": False,
            "results": [],
            "summary": {"total": 0, "succeeded": 0, "failed": 0},
            "diagnostics": [diagnostic.as_dict()],
        }
    results = [
        greet(name, style=style, template=template, now=now, clock=clock)
        for name in names
    ]
    succeeded = sum(1 for result in results if result["ok"])
    failed = len(results) - succeeded
    return {
        "ok": failed == 0,
        "results": results,
        "summary": {"total": len(results), "succeeded": succeeded, "failed": failed},
        "diagnostics": [],
    }
```

## Tests

### Input

```yaml
name: World
```

### Expected

```yaml
greeting: Hello, World!
timestamp: present
```

```python
FIXED_NOW = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)


def test_greet_default_values() -> None:
    result = greet(now=FIXED_NOW)
    assert result["ok"] is True
    assert result["greeting"] == "Hello, World!"
    assert result["timestamp"] == "2026-01-01T00:00:00+00:00"
    assert result["name"] == "World"
    assert result["style"] == "standard"
    assert result["diagnostics"] == []


def test_greet_custom_name_and_styles() -> None:
    assert greet("MAM", now=FIXED_NOW)["greeting"] == "Hello, MAM!"
    assert greet("Ada", style="formal", now=FIXED_NOW)["greeting"] == "Dear Ada, welcome."
    assert greet("Ada", style="casual", now=FIXED_NOW)["greeting"] == "Hey Ada!"
    assert greet("Ada", style="enthusiastic", now=FIXED_NOW)["greeting"] == "Hello, Ada! Great to see you!"


def test_name_normalization_and_unicode() -> None:
    result = greet("   Ada   Lovelace   ", now=FIXED_NOW)
    assert result["ok"] is True
    assert result["name"] == "Ada Lovelace"
    assert result["greeting"] == "Hello, Ada Lovelace!"
    unicode_result = greet("Zoë 世界", now=FIXED_NOW)
    assert unicode_result["ok"] is True
    assert "Zoë 世界" in unicode_result["greeting"]


def test_invalid_name_types_return_diagnostics() -> None:
    for bad in (None, 123, ["Ada"], {"name": "Ada"}):
        result = greet(bad, now=FIXED_NOW)
        assert result["ok"] is False
        assert result["greeting"] is None
        assert result["diagnostics"][0]["code"] == "INVALID_NAME_TYPE"


def test_empty_and_oversized_names_are_rejected() -> None:
    empty = greet("   \t  ", now=FIXED_NOW)
    assert empty["ok"] is False
    assert any(item["code"] == "EMPTY_NAME" for item in empty["diagnostics"])
    allowed = greet("A" * MAX_NAME_LENGTH, now=FIXED_NOW)
    assert allowed["ok"] is True
    rejected = greet("A" * (MAX_NAME_LENGTH + 1), now=FIXED_NOW)
    assert rejected["ok"] is False
    assert any(item["code"] == "NAME_TOO_LONG" for item in rejected["diagnostics"])


def test_control_and_format_characters_are_rejected() -> None:
    for bad in ("Ada\nLovelace", "Ada\u0000", "Ada\u202e", "Ada\u00a0Byron"):
        result = greet(bad, now=FIXED_NOW)
        assert result["ok"] is False
        assert any(item["code"] == "CONTROL_CHARACTER" for item in result["diagnostics"])


def test_invalid_styles_and_templates_are_reported() -> None:
    bad_style = greet("Ada", style="dramatic", now=FIXED_NOW)
    assert bad_style["ok"] is False
    assert bad_style["diagnostics"][0]["code"] == "UNKNOWN_STYLE"
    bad_type = greet("Ada", style=42, now=FIXED_NOW)
    assert bad_type["diagnostics"][0]["code"] == "INVALID_STYLE_TYPE"

    cases = (
        "",
        "Hello there",
        "Hello {other}",
        "Hello {name!r}",
        "Hello {name:>10}",
        "Hello {name",
        "Hello {name} and {other}",
    )
    for template in cases:
        result = greet("Ada", template=template, now=FIXED_NOW)
        assert result["ok"] is False
        assert any(
            item["code"] == "INVALID_TEMPLATE" for item in result["diagnostics"]
        )
    non_string = greet("Ada", template=42, now=FIXED_NOW)
    assert non_string["diagnostics"][0]["code"] == "INVALID_TEMPLATE"


def test_custom_template_and_escaped_braces() -> None:
    result = greet("Ada", template="Hi {{friend}} {name}!", now=FIXED_NOW)
    assert result["ok"] is True
    assert result["greeting"] == "Hi {friend} Ada!"
    assert result["template_used"] == "Hi {{friend}} {name}!"


def test_timestamp_resolution_precedence_and_clock_errors() -> None:
    parsed = greet("Ada", now="2026-01-02T03:04:05Z")
    assert parsed["timestamp"] == "2026-01-02T03:04:05+00:00"
    naive = greet("Ada", now=datetime(2026, 1, 2, 3, 4, 5))
    assert naive["timestamp"] == "2026-01-02T03:04:05+00:00"
    from_clock = greet("Ada", clock=lambda: FIXED_NOW)
    assert from_clock["timestamp"] == "2026-01-01T00:00:00+00:00"
    precedence = greet("Ada", now=FIXED_NOW, clock=lambda: datetime(2030, 1, 1, tzinfo=timezone.utc))
    assert precedence["timestamp"] == "2026-01-01T00:00:00+00:00"


def test_invalid_timestamp_and_clock_values() -> None:
    bad_string = greet("Ada", now="not-a-date")
    assert bad_string["ok"] is False
    assert bad_string["diagnostics"][0]["code"] == "INVALID_TIMESTAMP"
    bad_type = greet("Ada", now=12345)
    assert bad_type["diagnostics"][0]["code"] == "INVALID_TIMESTAMP"

    def broken_clock() -> datetime:
        raise RuntimeError("clock offline")

    assert greet("Ada", clock=broken_clock)["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert greet("Ada", clock=lambda: "2026-01-01")["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert greet("Ada", clock="tomorrow")["diagnostics"][0]["code"] == "INVALID_CLOCK"


def test_all_diagnostics_are_collected_together() -> None:
    result = greet("x" * 80 + "\n", style="unknown", template="No placeholder")
    assert result["ok"] is False
    codes = {item["code"] for item in result["diagnostics"]}
    assert {"NAME_TOO_LONG", "CONTROL_CHARACTER", "UNKNOWN_STYLE", "INVALID_TEMPLATE"} <= codes


def test_greeting_too_long_is_rejected() -> None:
    template = "x" * 190 + "{name}"
    result = greet("A" * 64, template=template, now=FIXED_NOW)
    assert result["ok"] is False
    assert any(item["code"] == "GREETING_TOO_LONG" for item in result["diagnostics"])


def test_greet_many_batches_independently() -> None:
    batch = greet_many(["Ada", "", "Grace"], now=FIXED_NOW)
    assert batch["ok"] is False
    assert batch["summary"] == {"total": 3, "succeeded": 2, "failed": 1}
    assert batch["results"][0]["greeting"] == "Hello, Ada!"
    assert batch["results"][1]["diagnostics"][0]["code"] == "EMPTY_NAME"
    assert batch["diagnostics"] == []
    assert greet_many(["Ada", "Grace"], now=FIXED_NOW)["ok"] is True


def test_greet_many_rejects_bare_string() -> None:
    batch = greet_many("Ada", now=FIXED_NOW)
    assert batch["ok"] is False
    assert batch["diagnostics"][0]["code"] == "INVALID_NAMES"


def test_describe_styles_is_defensive_copy() -> None:
    styles = describe_styles()
    styles["standard"] = "mutated"
    assert GREETING_STYLES["standard"] == "Hello, {name}!"
```

## Examples

### Default Greeting with Injected Timestamp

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

### Batch Greeting Summary

```python
batch = greet_many(["Ada", "Grace", " "], now="2026-01-01T00:00:00Z")
print(batch["summary"])
for item in batch["results"]:
    print(item["ok"], item["greeting"], len(item["diagnostics"]))
```

## Conformance

- [ ] Frontmatter preserves id `hello`, name `Hello`, type `module`, version `2.0.0`, author, license, runtime, tags, empty dependencies, capability `greet`, and permissions.
- [ ] `greet(name="World")` returns a mapping containing `greeting` and `timestamp`.
- [ ] Default call returns `Hello, World!` with a valid UTC timestamp.
- [ ] Invalid names, lengths, control characters, styles, templates, and clocks return structured diagnostics without raising.
- [ ] Timestamp injection through `now` and `clock` produces deterministic results.
- [ ] Custom templates accept only `{name}` and reject conversions, format specs, and other fields.
- [ ] Batch greeting returns independent per-item results and aggregate counts.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Wrong name type | Caller passes null, number, list, or object | `INVALID_NAME_TYPE` | Pass a string name |
| Empty name | Name is blank or whitespace only | `EMPTY_NAME` | Provide at least one visible character |
| Name too long | Name exceeds 64 code points | `NAME_TOO_LONG` | Trim or reject at the caller boundary |
| Control characters | Newline, tab, bidi, or format characters present | `CONTROL_CHARACTER` | Sanitize input before greeting |
| Unknown style | Style is not one of the four built-ins | `UNKNOWN_STYLE` | Use a documented style identifier |
| Invalid template | Missing `{name}`, unknown fields, or format syntax | `INVALID_TEMPLATE` | Use a plain template with only `{name}` |
| Invalid timestamp | Unparseable or unsupported `now` value | `INVALID_TIMESTAMP` | Pass a `datetime` or ISO 8601 string |
| Broken clock | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return an aware `datetime` from the clock |
| Oversized greeting | Template repeats the name too many times | `GREETING_TOO_LONG` | Shorten the template or name |
| Bad batch argument | Bare string or non-sequence passed to `greet_many` | `INVALID_NAMES` | Pass a list or tuple of names |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Greet one name | `greet(name="World", style="standard", template=None, now=None, clock=None)` |
| Greet a batch | `greet_many(names, style="standard", template=None, now=None, clock=None)` |
| Validate a name | `validate_name(name)` |
| Validate a style | `validate_style(style)` |
| Validate a template | `validate_template(template)` |
| Resolve a timestamp | `resolve_timestamp(now=None, clock=None)` |
| Render validated input | `render_greeting(name, style="standard", template=None)` |
| Inspect built-in styles | `describe_styles()`, `GREETING_STYLES`, `VALID_STYLES` |
| Inspect diagnostic shape | `Diagnostic.as_dict()` |

## Related Modules

- [Scenarios System](../../system.mam) composes this module with the other scenario modules.
- [Authentication Module](authentication.mam) shares the structured diagnostic pattern for untrusted input.
- [Prompt Module](prompt.mam) also performs validated placeholder substitution and template rendering.
- [Workflow Module](workflow.mam) uses hidden canonical steps in its own examples and tests.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- [Basic Hello Example](../../basic/modules/hello.mam)
- Python `string.Formatter` documentation for safe template parsing
