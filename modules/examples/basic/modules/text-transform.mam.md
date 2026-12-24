---
# MAM Metadata
id: text-transform
name: Text Transform
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic Unicode-friendly text transformations for uppercase, lowercase,
  title case, snake case, and kebab case with length tracking, alias
  normalization, and structured input validation.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - text
  - transformation

dependencies: []

capabilities:
  - transform

permissions:
  filesystem:
    - read
---

# Text Transform

## Purpose

A production-oriented text transformation module that converts strings between
uppercase, lowercase, title case, snake case, and kebab case while tracking
character counts. It is deterministic, Unicode-friendly, and structured: every
call to `transform_text` returns a JSON-serializable dictionary containing the
transformed text, original and new lengths, success flag, canonical transform
name, and a stable diagnostic code when validation fails.

The module uses only the Python standard library, performs no filesystem or
network access, reads no clock or environment state, and never mutates its
input. The direct helpers are intended for callers that already hold a string;
`transform_text` adds validation and structured error handling for untrusted or
mixed input. Unknown transforms return the original text unchanged with an
explicit `UNKNOWN_TRANSFORM` diagnostic instead of raising.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Unicode input text to transform |
| transform | string | Yes | Target format or alias: uppercase, lowercase, title, snake, kebab |

Transform names are trimmed, lowercased, and have hyphens folded to underscores
before lookup, so names such as `UPPER`, `title-case`, and `snake_case` resolve
to their canonical transform. Non-string text is rejected with `INVALID_TEXT`;
blank or non-string transform names are rejected with `INVALID_TRANSFORM`.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| transformed_text | string | Result text; original text on transform errors, empty on invalid text |
| original_length | integer | Length of input text in Unicode code points |
| new_length | integer | Length of transformed_text in Unicode code points |
| ok | boolean | True when a supported transform was applied |
| error_code | string or null | Stable diagnostic code, or null on success |
| error | string or null | Human-readable diagnostic message, or null on success |
| transform | string or null | Canonical transform name when resolved, otherwise null |

Lengths are measured with Python `len` over Unicode code points, not grapheme
clusters. Unicode case mappings can change length, so `new_length` may differ
from `original_length` even for uppercase or lowercase.

## Capabilities

### transform

Apply a case or format transformation to a text value and report length
changes and structured diagnostics.

- `to_uppercase` and `to_lowercase` apply Python Unicode case mapping while
  preserving punctuation, numbers, symbols, and whitespace exactly.
- `to_title_case` preserves every whitespace run and token separator while
  normalizing each non-whitespace token to title case.
- `to_snake_case` and `to_kebab_case` segment Unicode text into words, split
  camelCase and acronym boundaries, collapse every non-word separator run into
  one delimiter, lowercase each word, and join with `_` or `-`.
- `normalize_transform` resolves a transform name or alias to its canonical
  name, returning `None` for malformed or unsupported values.
- `transform_text` validates inputs, dispatches to the selected helper, measures
  both lengths, and returns the complete result envelope.

## Rules

- `transform_text` requires text to be a string; non-string input returns
  `INVALID_TEXT` with an empty transformed string and zero lengths.
- `transform_text` requires transform to be a non-empty string; otherwise it
  returns `INVALID_TRANSFORM` with the original text and lengths unchanged.
- Transform names are case-insensitive, trimmed, and hyphen-to-underscore
  normalized before alias lookup.
- Supported aliases include `uppercase`/`upper`/`upper_case`,
  `lowercase`/`lower`/`lower_case`, `title`/`titlecase`/`title_case`,
  `snake`/`snakecase`/`snake_case`, and `kebab`/`kebabcase`/`kebab_case`.
- Unknown transform names return the original text unchanged with equal
  lengths, `ok` false, and `error_code` `UNKNOWN_TRANSFORM`.
- Direct helper functions raise `TypeError` when passed a non-string value.
- Uppercase and lowercase preserve all non-letter characters and whitespace;
  `new_length` reflects any Unicode case expansion such as `ß` to `SS`.
- Title case splits on whitespace only: in each non-whitespace token the first
  alphabetic character is uppercased and remaining alphabetic characters are
  lowercased; digits, punctuation, and whitespace are preserved in place.
- Snake and kebab normalization applies Unicode NFC, keeps Unicode
  alphanumerics and combining marks as word characters, and treats every other
  character as a separator.
- Consecutive separators collapse to a single delimiter and leading or trailing
  separators are trimmed; input containing no word characters returns an empty
  string for snake and kebab.
- Camel boundaries split between a lowercase letter or digit and an uppercase
  letter, and between an uppercase acronym run and an uppercase letter followed
  by a lowercase letter.
- Snake and kebab lowercase each word with `str.lower` and join with `_` or `-`.
- Empty strings are valid input and return empty output with zero lengths and
  `ok` true for every supported transform.
- Length fields always use Python `len` over code points and match the returned
  strings.
- The implementation is deterministic, stdlib-only, offline, and free of
  filesystem, network, clock, environment, and randomness side effects.

## Workflow

```mermaid
flowchart TD
    A[Text and transform name] --> B{Text is a string?}
    B -->|no| E1[Return INVALID_TEXT with empty text]
    B -->|yes| C{Transform is non-empty string?}
    C -->|no| E2[Return INVALID_TRANSFORM with original text]
    C -->|yes| D[Normalize name: trim, lowercase, fold hyphens]
    D --> F{Alias recognized?}
    F -->|no| E3[Return UNKNOWN_TRANSFORM with original text]
    F -->|yes| G{Which transform?}
    G -->|uppercase or lowercase| H[Apply Unicode upper or lower]
    G -->|title| I[Preserve whitespace and title each token]
    G -->|snake or kebab| J[NFC normalize and split words]
    J --> K[Collapse separators and join delimiter]
    H --> L[Measure original and new lengths]
    I --> L
    K --> L
    L --> M[Return ok result envelope]
```

## Python

### Core implementation

```python
"""Deterministic Unicode-friendly case transformations with length tracking."""

from __future__ import annotations

import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

SUPPORTED_TRANSFORMS: tuple[str, ...] = (
    "uppercase",
    "lowercase",
    "title",
    "snake",
    "kebab",
)

TRANSFORM_ALIASES: dict[str, str] = {
    "uppercase": "uppercase",
    "upper": "uppercase",
    "upper_case": "uppercase",
    "lowercase": "lowercase",
    "lower": "lowercase",
    "lower_case": "lowercase",
    "title": "title",
    "titlecase": "title",
    "title_case": "title",
    "snake": "snake",
    "snakecase": "snake",
    "snake_case": "snake",
    "kebab": "kebab",
    "kebabcase": "kebab",
    "kebab_case": "kebab",
}


@dataclass(frozen=True, slots=True)
class TransformIssue:
    """Structured diagnostic describing why a text transform was rejected."""

    code: str
    message: str
    field: str

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable representation of the diagnostic."""
        return {"code": self.code, "message": self.message, "field": self.field}


def _require_text(text: Any) -> str:
    """Validate that a direct helper received a string."""
    if not isinstance(text, str):
        raise TypeError(f"text must be a string, got {type(text).__name__}")
    return text


def to_uppercase(text: str) -> str:
    """Return text with every cased character mapped to uppercase."""
    return _require_text(text).upper()


def to_lowercase(text: str) -> str:
    """Return text with every cased character mapped to lowercase."""
    return _require_text(text).lower()


def _title_token(token: str) -> str:
    """Title one non-whitespace token while preserving non-letters."""
    characters: list[str] = []
    seen_letter = False
    for char in token:
        if char.isalpha():
            if seen_letter:
                characters.append(char.lower())
            else:
                characters.append(char.upper())
                seen_letter = True
        else:
            characters.append(char)
    return "".join(characters)


def to_title_case(text: str) -> str:
    """Title each whitespace-delimited token, preserving whitespace exactly."""
    source = _require_text(text)
    parts: list[str] = []
    index = 0
    length = len(source)
    while index < length:
        start = index
        whitespace = source[index].isspace()
        while index < length and source[index].isspace() == whitespace:
            index += 1
        chunk = source[start:index]
        parts.append(chunk if whitespace else _title_token(chunk))
    return "".join(parts)


def _is_word_char(char: str) -> bool:
    """Return True for Unicode alphanumerics and combining marks."""
    return char.isalnum() or unicodedata.category(char).startswith("M")


def _is_camel_boundary(previous: str, current: str, following: str) -> bool:
    """Detect camelCase and acronym-to-word boundaries between word chars."""
    if not current.isupper():
        return False
    if previous.islower() or previous.isdigit():
        return True
    return previous.isupper() and bool(following) and following.islower()


def _split_words(text: str) -> list[str]:
    """Split NFC-normalized text into words across separators and camelCase."""
    source = unicodedata.normalize("NFC", text)
    words: list[str] = []
    current: list[str] = []
    for index, char in enumerate(source):
        if not _is_word_char(char):
            if current:
                words.append("".join(current))
                current = []
            continue
        if current:
            following = source[index + 1] if index + 1 < len(source) else ""
            if _is_camel_boundary(current[-1], char, following):
                words.append("".join(current))
                current = []
        current.append(char)
    if current:
        words.append("".join(current))
    return words


def _join_words(text: str, delimiter: str) -> str:
    """Split text into lowercase words and join with one delimiter."""
    return delimiter.join(word.lower() for word in _split_words(_require_text(text)))


def to_snake_case(text: str) -> str:
    """Convert text to lowercase snake_case with deterministic separators."""
    return _join_words(text, "_")


def to_kebab_case(text: str) -> str:
    """Convert text to lowercase kebab-case with deterministic separators."""
    return _join_words(text, "-")


def normalize_transform(transform: str) -> str | None:
    """Resolve a transform name or alias to its canonical name, or None."""
    if not isinstance(transform, str) or not transform.strip():
        return None
    key = transform.strip().lower().replace("-", "_")
    return TRANSFORM_ALIASES.get(key)


_TRANSFORMERS: dict[str, Callable[[str], str]] = {
    "uppercase": to_uppercase,
    "lowercase": to_lowercase,
    "title": to_title_case,
    "snake": to_snake_case,
    "kebab": to_kebab_case,
}


def _build_result(
    transformed_text: str,
    original_length: int,
    *,
    ok: bool,
    error_code: str | None,
    error: str | None,
    transform: str | None,
) -> dict[str, Any]:
    """Build the stable transformation result envelope."""
    return {
        "transformed_text": transformed_text,
        "original_length": original_length,
        "new_length": len(transformed_text),
        "ok": ok,
        "error_code": error_code,
        "error": error,
        "transform": transform,
    }


def transform_text(text: str, transform: str) -> dict[str, Any]:
    """
    Apply a named text transformation and return text, lengths, and diagnostics.

    Args:
        text: Unicode string to transform.
        transform: Transform name or alias.

    Returns:
        A JSON-serializable dict with transformed_text, original_length,
        new_length, ok, error_code, error, and transform keys.
    """
    if not isinstance(text, str):
        message = (
            f"Invalid text input: expected a string, got {type(text).__name__}."
        )
        return _build_result(
            "",
            0,
            ok=False,
            error_code="INVALID_TEXT",
            error=message,
            transform=None,
        )

    if not isinstance(transform, str) or not transform.strip():
        message = "Invalid transform: expected a non-empty string."
        return _build_result(
            text,
            len(text),
            ok=False,
            error_code="INVALID_TRANSFORM",
            error=message,
            transform=None,
        )

    canonical = normalize_transform(transform)
    if canonical is None:
        supported = ", ".join(SUPPORTED_TRANSFORMS)
        message = (
            f"Unknown transform '{transform}'. Supported transforms: {supported}."
        )
        return _build_result(
            text,
            len(text),
            ok=False,
            error_code="UNKNOWN_TRANSFORM",
            error=message,
            transform=None,
        )

    transformed = _TRANSFORMERS[canonical](text)
    return _build_result(
        transformed,
        len(text),
        ok=True,
        error_code=None,
        error=None,
        transform=canonical,
    )
```

## Tests

### Input

```yaml
text: Hello World
transform: uppercase
```

### Expected

```yaml
transformed_text: HELLO WORLD
ok: true
```

### Test Assertions

```python
def test_uppercase_and_lowercase() -> None:
    """Basic case transforms preserve punctuation, numbers, and whitespace."""
    assert to_uppercase("Hello, 123!") == "HELLO, 123!"
    assert to_lowercase("HELLO, 123!") == "hello, 123!"
    result = transform_text("hello", "uppercase")
    assert result["transformed_text"] == "HELLO"
    assert result["original_length"] == 5
    assert result["new_length"] == 5
    assert result["ok"] is True
    assert result["error_code"] is None and result["error"] is None
    assert result["transform"] == "uppercase"


def test_title_case_rules() -> None:
    """Title case preserves whitespace and normalizes each token."""
    assert to_title_case("hello world") == "Hello World"
    assert to_title_case("HELLO WORLD") == "Hello World"
    assert to_title_case("  don't stop  ") == "  Don't Stop  "
    assert to_title_case("123abc DEF") == "123Abc Def"
    assert to_title_case("hello-world") == "Hello-world"
    result = transform_text("the quick brown fox", "title")
    assert result["transformed_text"] == "The Quick Brown Fox"
    assert result["original_length"] == 19
    assert result["new_length"] == 19
    assert result["ok"] is True


def test_snake_and_kebab_core() -> None:
    """Snake and kebab handle spaces, hyphens, underscores, and tabs."""
    assert to_snake_case("Hello World") == "hello_world"
    assert to_snake_case("hello-world") == "hello_world"
    assert to_snake_case("hello_world") == "hello_world"
    assert to_snake_case("hello   world") == "hello_world"
    assert to_kebab_case("Hello World") == "hello-world"
    assert to_kebab_case("hello_world") == "hello-world"
    assert to_kebab_case("hello-world") == "hello-world"
    fixed = transform_text("hello-world", "snake")
    assert fixed["transformed_text"] == "hello_world"
    assert fixed["ok"] is True


def test_camel_case_boundaries() -> None:
    """CamelCase and acronym boundaries split deterministically."""
    assert to_snake_case("helloWorldTest") == "hello_world_test"
    assert to_snake_case("HTTPServer") == "http_server"
    assert to_snake_case("getHTTPResponseCode") == "get_http_response_code"
    assert to_snake_case("XMLHttpRequest") == "xml_http_request"
    assert to_snake_case("userID") == "user_id"
    assert to_kebab_case("helloWorldTest") == "hello-world-test"
    assert to_kebab_case("HTTPServer") == "http-server"
    result = transform_text("helloWorldTest", "snake")
    assert result["transformed_text"] == "hello_world_test"
    assert result["original_length"] == 14
    assert result["new_length"] == 16


def test_separator_collapsing_and_punctuation() -> None:
    """Non-word characters separate words and collapse with trimming."""
    assert to_snake_case("  Hello---World__Again  ") == "hello_world_again"
    assert to_kebab_case("  Hello---World__Again  ") == "hello-world-again"
    assert to_snake_case("Hello, World!") == "hello_world"
    assert to_kebab_case("path/to/file.py") == "path-to-file-py"
    assert to_snake_case("---") == ""
    assert to_kebab_case("___") == ""
    result = transform_text("---", "snake")
    assert result["transformed_text"] == ""
    assert result["original_length"] == 3
    assert result["new_length"] == 0
    assert result["ok"] is True


def test_numbers_preserved() -> None:
    """Digits remain in place and participate in boundary splitting."""
    assert to_snake_case("Version 2 Beta") == "version_2_beta"
    assert to_snake_case("ISO-8601 Date") == "iso_8601_date"
    assert to_snake_case("Model2D") == "model2_d"
    assert to_snake_case("version2Value") == "version2_value"
    assert to_kebab_case("ISO 8601") == "iso-8601"
    assert to_uppercase("Hello123World") == "HELLO123WORLD"
    assert transform_text("Hello123World", "uppercase")["transformed_text"] == "HELLO123WORLD"


def test_unicode_friendly_transforms() -> None:
    """Unicode letters and scripts survive case and separator transforms."""
    assert to_snake_case("Über Café") == "über_café"
    assert to_kebab_case("Über Café") == "über-café"
    assert to_snake_case("ÉCOLENormale") == "école_normale"
    assert to_snake_case("Καλημέρα Κόσμε") == "καλημέρα_κόσμε"
    assert to_snake_case("Hello 世界") == "hello_世界"
    assert to_uppercase("café") == "CAFÉ"
    assert to_title_case("élan vital") == "Élan Vital"


def test_length_tracking_unicode() -> None:
    """Lengths use code points and reflect Unicode case expansion."""
    result = transform_text("straße", "uppercase")
    assert result["transformed_text"] == "STRASSE"
    assert result["original_length"] == 6
    assert result["new_length"] == 7
    cafe = transform_text("Café", "snake")
    assert cafe["transformed_text"] == "café"
    assert cafe["original_length"] == 4
    assert cafe["new_length"] == 4
    empty = transform_text("", "snake")
    assert empty["transformed_text"] == ""
    assert empty["original_length"] == 0
    assert empty["new_length"] == 0
    assert empty["ok"] is True


def test_empty_string_all_transforms() -> None:
    """Every supported transform accepts an empty string cleanly."""
    for name in SUPPORTED_TRANSFORMS:
        result = transform_text("", name)
        assert result["transformed_text"] == ""
        assert result["original_length"] == 0
        assert result["new_length"] == 0
        assert result["ok"] is True
        assert result["transform"] == name
        assert result["error_code"] is None and result["error"] is None


def test_unknown_transform_is_structured() -> None:
    """Unknown names leave text unchanged and explain the rejection."""
    result = transform_text("hello", "unknown")
    assert result["transformed_text"] == "hello"
    assert result["original_length"] == 5
    assert result["new_length"] == 5
    assert result["ok"] is False
    assert result["error_code"] == "UNKNOWN_TRANSFORM"
    assert "unknown" in result["error"]
    assert "uppercase" in result["error"]
    assert result["transform"] is None


def test_invalid_transform_diagnostics() -> None:
    """Blank or non-string transform names return INVALID_TRANSFORM."""
    for bad in ("", "   ", None, 42, ["snake"]):
        result = transform_text("Keep Me", bad)
        assert result["transformed_text"] == "Keep Me"
        assert result["original_length"] == 7
        assert result["new_length"] == 7
        assert result["ok"] is False
        assert result["error_code"] == "INVALID_TRANSFORM"
        assert result["error"]
        assert result["transform"] is None


def test_invalid_text_diagnostics() -> None:
    """Non-string text returns INVALID_TEXT with empty output and zero lengths."""
    for bad in (None, 123, ["x"], b"text", {"a": 1}):
        result = transform_text(bad, "uppercase")
        assert result["transformed_text"] == ""
        assert result["original_length"] == 0
        assert result["new_length"] == 0
        assert result["ok"] is False
        assert result["error_code"] == "INVALID_TEXT"
        assert result["error"]
        assert result["transform"] is None


def test_direct_helpers_reject_non_strings() -> None:
    """Direct helpers raise TypeError for non-string inputs."""
    helpers = (
        to_uppercase,
        to_lowercase,
        to_title_case,
        to_snake_case,
        to_kebab_case,
    )
    for helper in helpers:
        try:
            helper(None)
        except TypeError:
            continue
        raise AssertionError(f"{helper.__name__} accepted None")


def test_transform_aliases_and_normalization() -> None:
    """Aliases resolve case-insensitively with hyphen folding."""
    cases = {
        " UPPER ": ("hello", "HELLO", "uppercase"),
        "upper_case": ("hello", "HELLO", "uppercase"),
        "Lower-Case": ("HELLO", "hello", "lowercase"),
        "titlecase": ("hello world", "Hello World", "title"),
        "Title-Case": ("hello world", "Hello World", "title"),
        "snake_case": ("Hello World", "hello_world", "snake"),
        "Snake-Case": ("Hello World", "hello_world", "snake"),
        "KEBAB-CASE": ("Hello World", "hello-world", "kebab"),
        "kebabcase": ("Hello World", "hello-world", "kebab"),
    }
    for alias, (source, expected_text, canonical) in cases.items():
        result = transform_text(source, alias)
        assert result["ok"] is True
        assert result["transform"] == canonical
        assert result["transformed_text"] == expected_text
    assert normalize_transform("  Title-Case ") == "title"
    assert normalize_transform("unknown") is None
    assert normalize_transform("") is None
    assert normalize_transform(None) is None


def test_idempotence_and_determinism() -> None:
    """Repeated transformation is stable and equal inputs match."""
    samples = ("helloWorld", "  HTTPServer--2  ", "Über Café", "---", "")
    for sample in samples:
        snake = to_snake_case(sample)
        kebab = to_kebab_case(sample)
        assert to_snake_case(snake) == snake
        assert to_kebab_case(kebab) == kebab
        assert to_uppercase(to_uppercase(sample)) == to_uppercase(sample)
        assert to_lowercase(to_lowercase(sample)) == to_lowercase(sample)
    first = transform_text("HelloWorld", "kebab")
    second = transform_text("HelloWorld", "kebab")
    assert first == second


def test_result_is_json_serializable() -> None:
    """Success and error envelopes round-trip through JSON."""
    import json

    result = transform_text("Hello World", "snake")
    assert json.loads(json.dumps(result)) == result
    error = transform_text(123, "snake")
    assert json.loads(json.dumps(error)) == error
    unknown = transform_text("hello", "camel")
    assert json.loads(json.dumps(unknown)) == unknown
```

## Examples

### Basic case transforms

```python
print(transform_text("Hello World", "uppercase")["transformed_text"])
print(transform_text("Hello World", "lowercase")["transformed_text"])
print(transform_text("hello world", "title")["transformed_text"])
```

### Camel and acronym conversion

```python
for sample in ("helloWorldTest", "HTTPServer", "getHTTPResponseCode", "XMLHttpRequest"):
    print(sample, "->", to_snake_case(sample), to_kebab_case(sample))
```

### Separators, numbers, and Unicode

```python
print(to_snake_case("  Hello---World__Again  "))
print(to_kebab_case("ISO 8601 Date"))
print(to_snake_case("Über Café"))
print(to_title_case("  don't stop  "))
```

### Structured diagnostics

```python
unknown = transform_text("keep me", "camel")
print(unknown["ok"], unknown["error_code"], unknown["transformed_text"])

invalid = transform_text(42, "snake")
print(invalid["ok"], invalid["error_code"], invalid["original_length"])
```

### Length tracking

```python
result = transform_text("straße", "uppercase")
print(result["transformed_text"], result["original_length"], result["new_length"])
```

## Conformance

- `to_uppercase`, `to_lowercase`, `to_title_case`, `to_snake_case`,
  `to_kebab_case`, and `transform_text` preserve their public names and core
  signatures.
- `transform_text` returns `transformed_text`, `original_length`, and
  `new_length`, plus `ok`, `error_code`, `error`, and `transform`.
- Unknown transforms return the original text unchanged with equal lengths,
  `ok` false, `error_code` `UNKNOWN_TRANSFORM`, and an explanatory message.
- Blank or non-string transforms return `INVALID_TRANSFORM` with the original
  text unchanged.
- Non-string text returns `INVALID_TEXT` with an empty transformed string and
  zero lengths.
- Direct helpers raise `TypeError` for non-string values.
- Transform aliases are resolved after trimming, lowercasing, and folding
  hyphens to underscores.
- Uppercase and lowercase preserve punctuation, numbers, symbols, and
  whitespace while applying Unicode case mapping.
- Title case preserves every whitespace run, uppercases the first alphabetic
  character of each non-whitespace token, and lowercases remaining letters.
- Snake and kebab apply NFC normalization, use Unicode alphanumerics and
  combining marks as word characters, split camelCase and acronym boundaries,
  collapse separator runs, trim edges, lowercase words, and join with `_` or `-`.
- Lengths use Python `len` over Unicode code points and match the returned
  strings.
- Results are deterministic, JSON-serializable, stdlib-only, and free of I/O,
  network, clock, environment, and randomness side effects.
- Every Python test in this module compiles and passes against the reference
  implementation.

## Failure Modes

| Condition | Error code | Result behavior | Remedy |
|-----------|------------|-----------------|--------|
| Text is not a string | `INVALID_TEXT` | Empty text, zero lengths, `ok` false | Convert or validate text before calling |
| Transform is blank or not a string | `INVALID_TRANSFORM` | Original text unchanged | Pass a non-empty transform name |
| Transform is an unsupported name | `UNKNOWN_TRANSFORM` | Original text unchanged, lengths equal | Use uppercase, lowercase, title, snake, or kebab |
| Input contains only separators in snake or kebab | None | Empty string, `ok` true, new length 0 | Treat empty output as no word characters |
| Unicode case mapping expands text | None | New length can exceed original length | Track `new_length`, not the input length |
| Leading or trailing whitespace in title case | None | Whitespace preserved intentionally | Trim input first when not wanted |
| Direct helper receives a non-string | None | Raises `TypeError` | Validate or use `transform_text` |
| Multiple spaces around words in snake or kebab | None | Collapsed to one delimiter | No action; behavior is deterministic |

## Quick Reference

| Function or Class | Purpose |
|-------------------|---------|
| `to_uppercase(text)` | Unicode uppercase preserving other characters |
| `to_lowercase(text)` | Unicode lowercase preserving other characters |
| `to_title_case(text)` | Title tokens while preserving whitespace |
| `to_snake_case(text)` | Unicode-friendly snake_case with camel boundaries |
| `to_kebab_case(text)` | Unicode-friendly kebab-case with camel boundaries |
| `normalize_transform(transform)` | Canonical transform name or `None` |
| `transform_text(text, transform)` | Validated transform envelope with lengths |
| `TransformIssue(code, message, field)` | Structured diagnostic with `to_dict()` |

| Item | Value |
|------|-------|
| Supported transforms | `uppercase`, `lowercase`, `title`, `snake`, `kebab` |
| Common aliases | `upper`, `lower`, `titlecase`, `snake_case`, `kebab_case` |
| Result keys | `transformed_text`, `original_length`, `new_length`, `ok`, `error_code`, `error`, `transform` |
| Error codes | `INVALID_TEXT`, `INVALID_TRANSFORM`, `UNKNOWN_TRANSFORM` |
| Case folding | `str.lower` for snake and kebab; Unicode mapping for upper and lower |
| Word characters | Unicode alphanumerics plus combining marks after NFC |
| Delimiters | `_` for snake, `-` for kebab, collapsed and trimmed |

## Related Modules

- `temperature` — sibling conversion module with the same structured envelope
- `string-utils` — basic reverse, count, and extract string utilities
- `calculator` — numeric validation and error reporting patterns
- `password-gen` — secure random generation in the same project
- `data-pipeline` — advanced batch diagnostics and normalization conventions

## References

- [MAM specification](../../../../spec/SPEC.md) — frontmatter, sections, and conformance levels
- [MAM source format](../../../../plan-doc/full-mam.md) — canonical module layout and examples
- [Python section contract](../../../../spec/sections/python.md) — executable Python guidance
- [Tests section contract](../../../../spec/sections/tests.md) — test organization guidance
- [Python text sequence methods](https://docs.python.org/3/library/stdtypes.html#string-methods) — case and whitespace behavior
- [Unicode Standard Annex 15](https://www.unicode.org/reports/tr15/) — NFC normalization reference
