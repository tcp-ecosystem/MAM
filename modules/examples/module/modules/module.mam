---
# MAM Metadata
id: example-module
name: Text Statistics
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic text statistics module with structured validation diagnostics.
  Preserves the original analyze, summarize, and run contract while adding
  detailed metrics, word frequencies, and reading-time estimates with no state
  and no I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - module
  - text
  - statistics

dependencies: []

capabilities:
  - analyze
  - summarize

permissions:
  filesystem:
    - read
---

# Text Statistics

## Purpose

Text Statistics is the canonical `module` example: a pure function over a single
string input that returns deterministic statistics with no state between calls,
no filesystem writes, no network access, and no dependency on any other module.
The original public contract is preserved exactly: `analyze(text)` returns the
`characters`, `words`, `lines`, and `longest_word` fields; `summarize(text)`
returns the `"<words> words, <characters> characters"` summary line; and
`run(text)` returns the analyzed statistics merged with the summary.

This production revision keeps those entry points and their semantics while
hardening validation and extending the module with practical offline utilities
for richer inspection. Inputs that are not strings raise a structured
`TextStatisticsError` (a `TypeError` subclass) carrying a stable `code`,
`field`, and `message` plus a `to_dict()` serializer. Oversized inputs are
rejected before any tokenization so a single call cannot exhaust memory or CPU.
Whitespace-only input consistently yields zero counts for words, lines, and
longest word, matching the original test expectations.

Additional helpers cover detailed metrics, deterministic word frequencies,
bounded top-word extraction, and a reading-time estimate based on an explicit
words-per-minute argument. Nothing in the module reads the environment, clocks,
locale settings, or caller-owned mutable objects, so identical input always
produces identical output and results are safe to cache, replay, or retry.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Text to analyze; empty and whitespace-only strings are valid |
| limit | number | No | Maximum entries returned by `top_words`; integer from 1 to 1,000, default 5 |
| case_sensitive | boolean | No | Preserve token case in word frequencies when true; default false |
| words_per_minute | number | No | Positive finite reading speed for `reading_time_seconds`; default 200 |

All functions accept only `str` where text is required. Text longer than
`MAX_TEXT_LENGTH` (1,000,000 characters) is rejected with `TEXT_TOO_LONG`.
Booleans are rejected wherever an integer or number is expected.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| characters | number | Yes | Total Unicode code points including whitespace |
| words | number | Yes | Whitespace-separated tokens |
| lines | number | Yes | Newline-separated lines; zero for empty or whitespace-only text |
| longest_word | string | Yes | Longest token, first seen on ties; empty when there are no words |
| summary | string | Yes | `"<words> words, <characters> characters"` from `run` |
| details | object | No | Extended metrics returned by `analyze_detailed` |
| frequencies | object | No | Deterministically ordered token counts from `top_words` |

`analyze` returns exactly the four historical keys in insertion order:
`characters`, `words`, `lines`, and `longest_word`. `run` returns those four
keys followed by `summary`. `analyze_detailed` adds `unique_words`,
`characters_no_whitespace`, `average_word_length`, `sentences`, `paragraphs`,
`lexical_diversity`, and `top_words` while still including the core keys.
`top_words` returns a dictionary ordered by descending count and then by token
so JSON serialization is stable across processes and Python runs.

## Capabilities

### analyze

Compute the core statistics for a piece of text. The function validates the
input type and length, splits tokens on Unicode whitespace, counts newline
separated lines while treating whitespace-only text as zero lines, and selects
the first longest token deterministically. It returns a fresh dictionary on
every call so caller mutations cannot leak into later calls.

### summarize

Return the short human-readable summary line for a piece of text. The summary
is derived from `analyze` so validation and counting rules are identical, and
the output format remains exactly `"<words> words, <characters> characters"`.

The module also exposes `analyze_detailed`, which returns the core fields plus
unique casefolded tokens, non-whitespace character count, average word length
rounded to three decimals, heuristic sentence and paragraph counts, lexical
diversity rounded to four decimals, and the top five case-insensitive terms.
`top_words` provides bounded frequency extraction, and
`reading_time_seconds` converts the validated token count into seconds at an
explicit reading speed.

## Rules

- The module is pure: identical input always produces identical output, and no
  call mutates caller data or global state.
- No file access, network access, environment reads, logging, randomness, or
  clock reads occur inside any function.
- Non-string text raises `TextStatisticsError` with code `INVALID_TEXT`; because
  the error subclasses `TypeError`, existing `except TypeError` handlers remain
  compatible.
- Text longer than 1,000,000 characters raises `TextStatisticsError` with code
  `TEXT_TOO_LONG` before splitting or counting.
- Empty and whitespace-only text returns zeroes for `characters` only when
  empty; whitespace characters still count toward `characters`, while `words`,
  `lines`, and `longest_word` are zero or empty.
- A word is any whitespace-separated run of non-whitespace characters using
  Python's Unicode whitespace rules.
- `lines` equals `len(text.splitlines())` for text containing non-whitespace
  characters, and is zero for empty or whitespace-only text.
- `longest_word` uses the first token when multiple tokens share the maximum
  length; it is the empty string when no tokens exist.
- `summarize` always returns the exact format `"<words> words, <characters>
  characters"` and uses the same validation as `analyze`.
- `run` returns a new dictionary combining every `analyze` field with
  `summary`, preserving the original key order.
- `top_words` accepts `limit` from 1 to 1,000 (booleans rejected), validates
  `case_sensitive` as a boolean, and uses deterministic descending-count then
  lexicographic-token ordering.
- `reading_time_seconds` accepts positive finite numbers only, rejects
  booleans, and returns `0.0` for text with no words.
- Diagnostic errors expose `code`, `field`, `message`, and `to_dict()` with
  stable string values suitable for programmatic branching.

## Workflow

```mermaid
flowchart TD
    A[text input] --> B{string and length valid}
    B -->|no| X[raise TextStatisticsError]
    B -->|yes| C[split on Unicode whitespace]
    C --> D[count characters and words]
    D --> E{any non-whitespace content}
    E -->|no| F[lines = 0, longest_word empty]
    E -->|yes| G[count splitlines and pick first longest token]
    F --> H[build analyze dictionary]
    G --> H
    H --> I[summarize formatting]
    I --> J[run merges stats and summary]
```

## Python

```python
"""Deterministic text statistics with structured validation diagnostics."""

from __future__ import annotations

import math
import re
from typing import Any

MAX_TEXT_LENGTH = 1_000_000
MAX_TOP_WORDS_LIMIT = 1_000
DEFAULT_TOP_WORDS_LIMIT = 5
DEFAULT_WORDS_PER_MINUTE = 200

_SENTENCE_SPLIT_RE = re.compile(r"[^.!?]+")
_PARAGRAPH_SPLIT_RE = re.compile(r"(?:\r?\n)\s*(?:\r?\n)+")


class TextStatisticsError(TypeError):
    """Structured validation failure carrying a stable diagnostic code."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code = code
        self.field = field
        self.message = message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        """Return the diagnostic as a plain serializable dictionary."""
        return {"code": self.code, "field": self.field, "message": self.message}


def _validate_text(text: Any) -> str:
    if not isinstance(text, str):
        raise TextStatisticsError("INVALID_TEXT", "text", "text must be a string")
    if len(text) > MAX_TEXT_LENGTH:
        raise TextStatisticsError(
            "TEXT_TOO_LONG",
            "text",
            f"text length {len(text)} exceeds maximum {MAX_TEXT_LENGTH}",
        )
    return text


def _validate_limit(limit: Any) -> int:
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise TextStatisticsError(
            "INVALID_LIMIT", "limit", "limit must be an integer"
        )
    if limit < 1 or limit > MAX_TOP_WORDS_LIMIT:
        raise TextStatisticsError(
            "LIMIT_OUT_OF_RANGE",
            "limit",
            f"limit must be between 1 and {MAX_TOP_WORDS_LIMIT}",
        )
    return limit


def _validate_words_per_minute(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TextStatisticsError(
            "INVALID_WORDS_PER_MINUTE",
            "words_per_minute",
            "words_per_minute must be a positive finite number",
        )
    numeric = float(value)
    if not math.isfinite(numeric) or numeric <= 0:
        raise TextStatisticsError(
            "INVALID_WORDS_PER_MINUTE",
            "words_per_minute",
            "words_per_minute must be a positive finite number",
        )
    return numeric


def tokenize(text: str) -> list[str]:
    """Return whitespace-separated tokens for validated text."""
    validated = _validate_text(text)
    return validated.split()


def _count_lines(text: str) -> int:
    if not text.strip():
        return 0
    return len(text.splitlines())


def analyze(text: str) -> dict[str, Any]:
    """Compute characters, words, lines, and longest_word for text."""
    validated = _validate_text(text)
    words = validated.split()
    longest = max(words, key=len) if words else ""
    return {
        "characters": len(validated),
        "words": len(words),
        "lines": _count_lines(validated),
        "longest_word": longest,
    }


def summarize(text: str) -> str:
    """Return the canonical one-line summary for text."""
    stats = analyze(text)
    return f"{stats['words']} words, {stats['characters']} characters"


def run(text: str) -> dict[str, Any]:
    """Return analyze statistics merged with the summary line."""
    stats = analyze(text)
    return {**stats, "summary": summarize(text)}


def _frequency_table(text: str, case_sensitive: bool) -> dict[str, int]:
    counts: dict[str, int] = {}
    for token in text.split():
        key = token if case_sensitive else token.casefold()
        counts[key] = counts.get(key, 0) + 1
    return dict(sorted(counts.items(), key=lambda item: (-item[1], item[0])))


def top_words(
    text: str,
    limit: int = DEFAULT_TOP_WORDS_LIMIT,
    case_sensitive: bool = False,
) -> dict[str, int]:
    """Return up to limit token frequencies in deterministic order."""
    validated = _validate_text(text)
    bounded = _validate_limit(limit)
    if not isinstance(case_sensitive, bool):
        raise TextStatisticsError(
            "INVALID_CASE_SENSITIVE",
            "case_sensitive",
            "case_sensitive must be a boolean",
        )
    ordered = _frequency_table(validated, case_sensitive)
    return dict(list(ordered.items())[:bounded])


def reading_time_seconds(
    text: str,
    words_per_minute: float = DEFAULT_WORDS_PER_MINUTE,
) -> float:
    """Estimate reading time in seconds from validated token count."""
    validated = _validate_text(text)
    speed = _validate_words_per_minute(words_per_minute)
    word_count = len(validated.split())
    return round(word_count / speed * 60.0, 3)


def analyze_detailed(text: str) -> dict[str, Any]:
    """Return core statistics plus richer deterministic text metrics."""
    validated = _validate_text(text)
    stats = analyze(validated)
    words = validated.split()
    paragraphs = [
        part
        for part in _PARAGRAPH_SPLIT_RE.split(validated.strip())
        if part.strip()
    ]
    sentence_parts = [
        part for part in _SENTENCE_SPLIT_RE.findall(validated) if part.strip()
    ]
    unique_words = len({token.casefold() for token in words})
    characters_no_whitespace = sum(
        1 for character in validated if not character.isspace()
    )
    average_word_length = (
        round(sum(len(token) for token in words) / len(words), 3)
        if words
        else 0.0
    )
    lexical_diversity = (
        round(unique_words / len(words), 4) if words else 0.0
    )
    return {
        **stats,
        "unique_words": unique_words,
        "characters_no_whitespace": characters_no_whitespace,
        "average_word_length": average_word_length,
        "sentences": len(sentence_parts),
        "paragraphs": len(paragraphs),
        "lexical_diversity": lexical_diversity,
        "top_words": top_words(validated, limit=5),
    }
```

## Tests

### Input

```yaml
text: "the quick brown fox\njumps over"
```

### Expected

```yaml
words: 6
lines: 2
longest_word: quick
```

```python
def _expect_text_error(call, code: str) -> TextStatisticsError:
    try:
        call()
    except TextStatisticsError as exc:
        assert exc.code == code
        assert exc.to_dict()["code"] == code
        assert exc.to_dict()["field"] == exc.field
        assert isinstance(exc, TypeError)
        return exc
    raise AssertionError(f"expected TextStatisticsError {code}")


def test_analyze_counts_words():
    stats = analyze("the quick brown fox\njumps over")
    assert stats == {
        "characters": 30,
        "words": 6,
        "lines": 2,
        "longest_word": "quick",
    }


def test_analyze_handles_empty_input():
    stats = analyze("   ")
    assert stats["words"] == 0
    assert stats["longest_word"] == ""
    assert stats["lines"] == 0
    assert stats["characters"] == 3
    assert analyze("") == {
        "characters": 0,
        "words": 0,
        "lines": 0,
        "longest_word": "",
    }


def test_analyze_is_pure():
    text = "repeatable"
    first = analyze(text)
    second = analyze(text)
    assert first == second
    first["words"] = 99
    assert analyze(text)["words"] == 1


def test_analyze_multiline_and_whitespace_only():
    stats = analyze("alpha\n\nbeta\r\ngamma")
    assert stats["words"] == 3
    assert stats["lines"] == 4
    assert stats["characters"] == len("alpha\n\nbeta\r\ngamma")
    for blank in ("", " ", "\t\n\r\n   "):
        empty_stats = analyze(blank)
        assert empty_stats["words"] == 0
        assert empty_stats["lines"] == 0
        assert empty_stats["longest_word"] == ""


def test_longest_word_tie_break_and_unicode():
    assert analyze("cat dog")["longest_word"] == "cat"
    assert analyze("café noël")["longest_word"] == "café"
    assert analyze("日本語 テスト")["longest_word"] == "日本語"
    assert analyze("a   bb\tccc\ndddd")["longest_word"] == "dddd"


def test_summarize_and_run_contract():
    text = "the quick brown fox\njumps over"
    assert summarize(text) == "6 words, 30 characters"
    result = run(text)
    assert list(result) == [
        "characters",
        "words",
        "lines",
        "longest_word",
        "summary",
    ]
    assert result == {
        "characters": 30,
        "words": 6,
        "lines": 2,
        "longest_word": "quick",
        "summary": "6 words, 30 characters",
    }
    assert run("")["summary"] == "0 words, 0 characters"


def test_text_validation_and_length_bound():
    for bad in (None, 123, 3.5, b"bytes", ["text"], {"text": "x"}):
        error = _expect_text_error(lambda value=bad: analyze(value), "INVALID_TEXT")
        assert error.field == "text"
    assert _expect_text_error(lambda: summarize(None), "INVALID_TEXT")
    assert _expect_text_error(lambda: run(42), "INVALID_TEXT")
    oversized = "a" * (MAX_TEXT_LENGTH + 1)
    error = _expect_text_error(lambda: analyze(oversized), "TEXT_TOO_LONG")
    assert "1000000" in error.message
    assert tokenize("  one\ttwo  ") == ["one", "two"]


def test_top_words_limit_case_and_determinism():
    text = "The cat and the hat and the bat"
    assert top_words(text, limit=3) == {"the": 3, "and": 2, "bat": 1}
    assert top_words(text) == {
        "the": 3,
        "and": 2,
        "bat": 1,
        "cat": 1,
        "hat": 1,
    }
    assert top_words("Hello hello HELLO", limit=10, case_sensitive=True) == {
        "HELLO": 1,
        "Hello": 1,
        "hello": 1,
    }
    assert top_words("", limit=5) == {}
    _expect_text_error(lambda: top_words(text, limit=0), "LIMIT_OUT_OF_RANGE")
    _expect_text_error(
        lambda: top_words(text, limit=MAX_TOP_WORDS_LIMIT + 1),
        "LIMIT_OUT_OF_RANGE",
    )
    _expect_text_error(lambda: top_words(text, limit=True), "INVALID_LIMIT")
    _expect_text_error(lambda: top_words(text, limit="3"), "INVALID_LIMIT")
    _expect_text_error(
        lambda: top_words(text, limit=3, case_sensitive=1),
        "INVALID_CASE_SENSITIVE",
    )
    _expect_text_error(lambda: top_words(None), "INVALID_TEXT")


def test_reading_time_seconds_validation():
    assert reading_time_seconds("") == 0.0
    assert reading_time_seconds("   \n\t ") == 0.0
    text = " ".join(["word"] * 400)
    assert reading_time_seconds(text) == 120.0
    assert reading_time_seconds(text, words_per_minute=400) == 60.0
    assert reading_time_seconds("one two three", words_per_minute=120) == 1.5
    for bad in (0, -10, True, "200", float("nan"), float("inf"), float("-inf")):
        _expect_text_error(
            lambda value=bad: reading_time_seconds(text, value),
            "INVALID_WORDS_PER_MINUTE",
        )


def test_analyze_detailed_metrics():
    text = "Hello world. Hello again!\n\nSecond paragraph."
    detailed = analyze_detailed(text)
    assert detailed["characters"] == len(text)
    assert detailed["words"] == 6
    assert detailed["lines"] == 3
    assert detailed["unique_words"] == 5
    assert detailed["characters_no_whitespace"] == sum(
        1 for character in text if not character.isspace()
    )
    assert detailed["average_word_length"] == 6.333
    assert detailed["sentences"] == 3
    assert detailed["paragraphs"] == 2
    assert detailed["lexical_diversity"] == 0.8333
    assert detailed["top_words"] == {
        "hello": 2,
        "again!": 1,
        "paragraph.": 1,
        "second": 1,
        "world.": 1,
    }
    empty = analyze_detailed("")
    assert empty["average_word_length"] == 0.0
    assert empty["lexical_diversity"] == 0.0
    assert empty["sentences"] == 0
    assert empty["paragraphs"] == 0
    assert empty["unique_words"] == 0


def test_error_serialization_and_determinism():
    error = _expect_text_error(lambda: tokenize(123), "INVALID_TEXT")
    assert error.to_dict() == {
        "code": "INVALID_TEXT",
        "field": "text",
        "message": "text must be a string",
    }
    assert str(error) == "text must be a string"
    sample = "Deterministic text with repeated repeated words."
    assert analyze_detailed(sample) == analyze_detailed(sample)
    assert top_words(sample) == top_words(sample)
```

## Examples

### Core Statistics and Summary

```python
text = "the quick brown fox\njumps over"
stats = analyze(text)
print("stats:", stats)
print("summary:", summarize(text))
print("run:", run(text))
```

### Empty and Whitespace-Heavy Text

```python
for sample in ("", "   ", "\n\t\n"):
    print(repr(sample), "->", analyze(sample))
```

### Detailed Metrics

```python
article = "Hello world. Hello again!\n\nSecond paragraph."
for key, value in analyze_detailed(article).items():
    print(f"{key}: {value!r}")
```

### Word Frequency and Reading Time

```python
text = "The cat and the hat and the bat"
print("top 3:", top_words(text, limit=3))
print("case-sensitive:", top_words("Hello hello HELLO", limit=10, case_sensitive=True))
print("reading seconds:", reading_time_seconds(text, words_per_minute=120))
```

### Structured Error Handling

```python
try:
    analyze(123)
except TextStatisticsError as error:
    print("code:", error.code)
    print("diagnostic:", error.to_dict())
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter preserves the original identity: `example-module`,
  `Text Statistics`, version `2.0.0`, type `module`, MIT license, Python
  `>=3.12`, no dependencies, capabilities `analyze` and `summarize`, and
  filesystem read permission.
- Python 3.12+ standard library only, with no filesystem writes, network
  calls, environment reads, subprocesses, logging, or nondeterministic sources.
- The historical public API remains source-compatible: `analyze`,
  `summarize`, and `run` keep their names, arguments, core output keys, and
  output semantics.
- `TextStatisticsError` subclasses `TypeError` so callers that previously
  caught `TypeError` continue to work while new callers can branch on `code`.
- `analyze` includes exactly `characters`, `words`, `lines`, and
  `longest_word`; `run` merges the same four keys with `summary`.
- Empty and whitespace-only inputs never raise and return zero counts for
  tokens and lines, while characters reflects the actual string length.
- `analyze_detailed`, `top_words`, and `reading_time_seconds` are pure,
  deterministic, validated, and covered by assertions for valid, invalid, and
  boundary cases.
- Python fences under `## Python` and `## Tests` execute in document order,
  and every `test_*` function passes without external fixtures.

## Failure Modes

| Condition | Code | Behavior |
|-----------|------|----------|
| Text is not a string | `INVALID_TEXT` | Raise `TextStatisticsError` (a `TypeError`) |
| Text exceeds 1,000,000 characters | `TEXT_TOO_LONG` | Reject before tokenization |
| Empty or whitespace-only text | none | Return zero words, zero lines, empty longest word |
| No sentence punctuation present | none | Sentence heuristic counts non-empty text as one sentence |
| `limit` is not an integer or is a boolean | `INVALID_LIMIT` | Reject explicitly |
| `limit` is below 1 or above 1,000 | `LIMIT_OUT_OF_RANGE` | Reject before slicing frequencies |
| `case_sensitive` is not a boolean | `INVALID_CASE_SENSITIVE` | Reject flag type |
| `words_per_minute` is non-numeric or boolean | `INVALID_WORDS_PER_MINUTE` | Reject explicitly |
| `words_per_minute` is zero, negative, NaN, or infinite | `INVALID_WORDS_PER_MINUTE` | Reject before division |
| Multiple tokens share maximum length | none | Keep the first token in document order |
| Repeated calls with same text | none | Return identical fresh values every time |

## Quick Reference

```text
analyze(text) -> {characters, words, lines, longest_word}
summarize(text) -> "<words> words, <characters> characters"
run(text) -> {characters, words, lines, longest_word, summary}

tokenize(text) -> list[str]
analyze_detailed(text) -> core fields + unique_words,
    characters_no_whitespace, average_word_length, sentences,
    paragraphs, lexical_diversity, top_words
top_words(text, limit=5, case_sensitive=False) -> dict[str, int]
reading_time_seconds(text, words_per_minute=200) -> float

TextStatisticsError(code, field, message).to_dict()
```

- Limits: `MAX_TEXT_LENGTH = 1_000_000`,
  `MAX_TOP_WORDS_LIMIT = 1_000`, `DEFAULT_TOP_WORDS_LIMIT = 5`,
  `DEFAULT_WORDS_PER_MINUTE = 200`.
- Error codes: `INVALID_TEXT`, `TEXT_TOO_LONG`, `INVALID_LIMIT`,
  `LIMIT_OUT_OF_RANGE`, `INVALID_CASE_SENSITIVE`,
  `INVALID_WORDS_PER_MINUTE`.
- Ordering: frequencies sort by descending count, then ascending token.

## Related Modules

- [CSV Parser Module](./csv-parser.mam) — parses, validates, and renders
  delimited tables for structured tabular data.
- [JSON Transform Module](./json-transform.mam) — flattens, unflattens,
  validates, and diffs JSON values.
- [Date and Duration Module](./date-utils.mam) — parses ISO dates, adds
  durations, formats dates, and counts business days.
- [Numeric Statistics Module](./stats-utils.mam) — computes numeric summaries
  over collections of samples.
- [Module Template](../../../templates/module/) — starter template for the
  `module` type.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Module Example README](../README.md)
- Python standard library documentation for `re`, `math`, and `str.splitlines`
