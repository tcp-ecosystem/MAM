---
# MAM Metadata
id: string-utils
name: String Utilities
version: 2.0.0
type: module

author: MAM Team

description: >
  Unicode-aware string manipulation utilities with explicit input validation,
  deterministic results, and structured error diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - string
  - utilities

dependencies: []

capabilities:
  - manipulate

permissions:
  filesystem:
    - read
---

# String Utilities

## Purpose

A production-oriented collection of pure string operations for normalization,
reversal, counting, palindrome detection, truncation, email extraction, slug
generation, and word frequency analysis. Every operation is deterministic,
offline, and implemented with the Python 3.12 standard library only.

The module preserves the original public functions (`reverse`, `count_words`,
`is_palindrome`, `truncate`, `extract_emails`, and `perform_operation`) while
tightening validation and Unicode behavior. Direct functions raise a structured
`StringValidationError` for invalid input; `perform_operation` catches those
errors and returns a dictionary containing `result`, `error`, and `error_code`,
so callers can branch on stable diagnostics without parsing prose.

Email extraction is pattern based, trims boundary punctuation, returns unique
addresses in first-seen order, and de-duplicates case-insensitively while
preserving the first observed spelling. Text is treated as an immutable string:
no operation mutates its input, reads the environment, touches the filesystem,
or performs network access.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| text | string | Yes | - | Input text; empty strings are valid and handled per operation |
| operation | string | Yes | - | One of `reverse`, `count_words`, `is_palindrome`, `truncate`, `extract_emails`, `normalize_whitespace`, `slugify`, `word_frequencies` |
| max_length | int | No | 100 | Truncation limit for `truncate`; integer from 3 to 1,000,000, booleans rejected |
| case_sensitive | bool | No | false | For `word_frequencies`, preserve token case when true; otherwise casefold |

Direct functions accept the same text constraints. Text longer than 1,000,000
characters is rejected with `TEXT_TOO_LONG` to bound work per call.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| result | any | Operation output: string, integer, boolean, list of emails, or dictionary of word counts |
| error | string | Human-readable error message; `null` or absent when the operation succeeds |
| error_code | string | Stable diagnostic code such as `UNKNOWN_OPERATION` or `INVALID_MAX_LENGTH` |
| field | string | Optional field identifier from `StringValidationError.to_dict()` |

`perform_operation` returns `{"result": value}` on success. On failure it
returns `{"result": None, "error": message, "error_code": code}`. Direct calls
raise `StringValidationError`, whose `code`, `field`, and `message` attributes
and `to_dict()` method mirror the structured error fields.

## Capabilities

### manipulate

Apply one of the supported string operations using Unicode-aware semantics and
validated arguments.

| Operation | Input | Result |
|-----------|-------|--------|
| `reverse` | any string | String with Unicode code points in reverse order |
| `count_words` | any string | Count of whitespace-delimited tokens |
| `is_palindrome` | any string | True when normalized alphanumeric text reads the same both ways and is non-empty |
| `truncate` | text, optional `max_length` | Original text, or text shortened to `max_length` ending in three dots |
| `extract_emails` | any string | Unique, trimmed email addresses in first-seen order |
| `normalize_whitespace` | any string | Text with whitespace runs collapsed to single spaces and trimmed |
| `slugify` | any string | Lowercase ASCII slug with hyphen separators |
| `word_frequencies` | text, optional `case_sensitive` | Deterministic word-to-count dictionary |

## Rules

- All public functions accept `str` only; non-string input raises
  `StringValidationError` with `INVALID_TEXT`.
- Empty strings are valid and never raise: reverse returns `""`, count_words
  returns `0`, is_palindrome returns `False`, truncate returns `""`,
  extract_emails returns `[]`, normalize_whitespace returns `""`, slugify
  returns `""`, and word_frequencies returns `{}`.
- Palindrome detection uses NFKC normalization, casefolding, and Unicode
  alphanumeric characters; punctuation, symbols, and whitespace are ignored.
- Truncation returns the input unchanged when it fits. Otherwise it returns
  exactly `max_length` characters by keeping `max_length - 3` characters and
  appending `...`.
- `max_length` must be an integer (not a boolean) between 3 and 1,000,000.
- Word counting splits on Unicode whitespace and ignores leading, trailing, and
  repeated whitespace.
- Email extraction uses an internal regular expression, excludes trailing
  punctuation, removes duplicates case-insensitively, and keeps first-seen
  order and spelling.
- `word_frequencies` orders entries by descending count then lexicographically
  by token for deterministic output.
- `slugify` normalizes compatibility characters, transliterates to ASCII where
  possible, lowercases, and collapses non-alphanumeric runs to single hyphens.
- Unknown operations return `result=None` with `error_code=UNKNOWN_OPERATION`
  and an error message starting with `Unknown operation:`.
- Unexpected keyword arguments return `UNEXPECTED_ARGUMENT`; unsupported
  argument types return their specific validation code.
- No operation logs input, writes files, accesses the network, or uses `eval`.

## Workflow

```mermaid
flowchart TD
    A[Text and Operation] --> B{Operation Known}
    B --> C[Return Unknown Operation Error]
    B --> D[Dispatch Handler]
    D --> E{Arguments Valid}
    E --> F[Return Structured Validation Error]
    E --> G[Execute Unicode Operation]
    G --> H[Return Result Dictionary]
    H --> I[Result Value]
```

## Python

```python
"""Unicode-aware string utilities with structured validation diagnostics."""

from __future__ import annotations

from collections import Counter
import re
import unicodedata
from typing import Any

MAX_TEXT_LENGTH = 1_000_000
MAX_TRUNCATE_LENGTH = 1_000_000
MIN_TRUNCATE_LENGTH = 3
DEFAULT_MAX_LENGTH = 100
OPERATIONS = (
    "reverse",
    "count_words",
    "is_palindrome",
    "truncate",
    "extract_emails",
    "normalize_whitespace",
    "slugify",
    "word_frequencies",
)

_EMAIL_RE = re.compile(
    r"(?<![A-Za-z0-9._%+-])"
    r"(?P<email>"
    r"[A-Za-z0-9]+(?:[._%+-][A-Za-z0-9]+)*"
    r"@"
    r"(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+"
    r"[A-Za-z]{2,63}"
    r")"
    r"(?![A-Za-z0-9-])"
)
_WORD_RE = re.compile(r"[^\W_]+", re.UNICODE)


class StringValidationError(ValueError):
    """Raised when a string utility receives invalid input or arguments."""

    def __init__(self, code: str, message: str, *, field: str = "text") -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-compatible diagnostic dictionary."""
        return {"error_code": self.code, "field": self.field, "message": self.message}


def _require_text(value: Any, *, field: str = "text") -> str:
    if not isinstance(value, str):
        raise StringValidationError("INVALID_TEXT", f"{field} must be a string", field=field)
    if len(value) > MAX_TEXT_LENGTH:
        raise StringValidationError(
            "TEXT_TOO_LONG", f"{field} must not exceed {MAX_TEXT_LENGTH} characters", field=field
        )
    return value


def _require_max_length(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise StringValidationError("INVALID_MAX_LENGTH", "max_length must be an integer", field="max_length")
    if value < MIN_TRUNCATE_LENGTH:
        raise StringValidationError(
            "MAX_LENGTH_TOO_SMALL", f"max_length must be at least {MIN_TRUNCATE_LENGTH}", field="max_length"
        )
    if value > MAX_TRUNCATE_LENGTH:
        raise StringValidationError(
            "MAX_LENGTH_TOO_LARGE", f"max_length must not exceed {MAX_TRUNCATE_LENGTH}", field="max_length"
        )
    return value


def reverse(text: str) -> str:
    """Return text with Unicode code points in reverse order."""
    return _require_text(text)[::-1]


def count_words(text: str) -> int:
    """Count whitespace-delimited words using Unicode whitespace rules."""
    return len(_require_text(text).split())


def is_palindrome(text: str) -> bool:
    """Return True when normalized Unicode alphanumeric text is a palindrome."""
    normalized = unicodedata.normalize("NFKC", _require_text(text)).casefold()
    cleaned = "".join(char for char in normalized if char.isalnum())
    return bool(cleaned) and cleaned == cleaned[::-1]


def truncate(text: str, max_length: int = DEFAULT_MAX_LENGTH) -> str:
    """Truncate text to max_length characters, appending three dots if shortened."""
    value = _require_text(text)
    limit = _require_max_length(max_length)
    if len(value) <= limit:
        return value
    return value[: limit - 3] + "..."


def extract_emails(text: str) -> list[str]:
    """Extract unique email addresses in first-seen order without boundary punctuation."""
    value = _require_text(text)
    results: list[str] = []
    seen: set[str] = set()
    for match in _EMAIL_RE.finditer(value):
        email = match.group("email").strip().rstrip(".,;:!?)>]}")
        key = email.casefold()
        if key and key not in seen:
            seen.add(key)
            results.append(email)
    return results


def normalize_whitespace(text: str) -> str:
    """Collapse Unicode whitespace runs to single spaces and trim both ends."""
    return " ".join(_require_text(text).split())


def slugify(text: str) -> str:
    """Convert text to a lowercase ASCII slug separated by single hyphens."""
    value = _require_text(text)
    ascii_text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.casefold()).strip("-")


def word_frequencies(text: str, case_sensitive: bool = False) -> dict[str, int]:
    """Count Unicode word tokens, ordered by descending count then token."""
    value = _require_text(text)
    if not isinstance(case_sensitive, bool):
        raise StringValidationError(
            "INVALID_CASE_SENSITIVE", "case_sensitive must be a boolean", field="case_sensitive"
        )
    source = value if case_sensitive else value.casefold()
    counts = Counter(_WORD_RE.findall(source))
    return dict(sorted(counts.items(), key=lambda item: (-item[1], item[0])))


def _reject_unexpected_kwargs(
    operation: str,
    kwargs: dict[str, Any],
    allowed: frozenset[str] = frozenset(),
) -> None:
    unexpected = sorted(set(kwargs) - allowed)
    if unexpected:
        joined = ", ".join(unexpected)
        raise StringValidationError(
            "UNEXPECTED_ARGUMENT",
            f"{operation} does not accept argument(s): {joined}",
            field=unexpected[0],
        )


def perform_operation(text: str, operation: str, **kwargs: Any) -> dict[str, Any]:
    """Dispatch a string operation and return a result or structured error."""
    if not isinstance(operation, str):
        return {"result": None, "error": "operation must be a string", "error_code": "INVALID_OPERATION"}
    if operation not in OPERATIONS:
        return {
            "result": None,
            "error": f"Unknown operation: {operation}",
            "error_code": "UNKNOWN_OPERATION",
        }
    try:
        if operation == "reverse":
            _reject_unexpected_kwargs(operation, kwargs)
            result: Any = reverse(text)
        elif operation == "count_words":
            _reject_unexpected_kwargs(operation, kwargs)
            result = count_words(text)
        elif operation == "is_palindrome":
            _reject_unexpected_kwargs(operation, kwargs)
            result = is_palindrome(text)
        elif operation == "truncate":
            _reject_unexpected_kwargs(operation, kwargs, frozenset({"max_length"}))
            result = truncate(text, kwargs.get("max_length", DEFAULT_MAX_LENGTH))
        elif operation == "extract_emails":
            _reject_unexpected_kwargs(operation, kwargs)
            result = extract_emails(text)
        elif operation == "normalize_whitespace":
            _reject_unexpected_kwargs(operation, kwargs)
            result = normalize_whitespace(text)
        elif operation == "slugify":
            _reject_unexpected_kwargs(operation, kwargs)
            result = slugify(text)
        else:
            _reject_unexpected_kwargs(operation, kwargs, frozenset({"case_sensitive"}))
            result = word_frequencies(text, kwargs.get("case_sensitive", False))
    except StringValidationError as error:
        return {"result": None, "error": str(error), "error_code": error.code}
    return {"result": result}
```

## Tests

### Input

```yaml
text: "  Hello   World  "
operation: count_words
```

### Expected

```yaml
result: 2
```

```python
def _expect_string_error(callback, expected_code):
    try:
        callback()
    except StringValidationError as error:
        assert error.code == expected_code, error.to_dict()
        return error
    raise AssertionError("expected StringValidationError")


def test_reverse_basic_empty_and_unicode():
    assert reverse("hello") == "olleh"
    assert reverse("") == ""
    assert reverse("héllo wörld") == "dlröw olléh"
    assert reverse("日本語テスト") == "トステ語本日"
    for sample in ("", "a", "héllo wörld", "日本語テスト", "e\u0301"):
        assert reverse(reverse(sample)) == sample


def test_count_words_basic_whitespace_and_unicode():
    assert count_words("hello world") == 2
    assert count_words("") == 0
    assert count_words("   \t\n  ") == 0
    assert count_words("  hello   world  ") == 2
    assert count_words("one,\ttwo\nthree\u00a0four") == 4
    assert count_words("日本語 テスト") == 2


def test_is_palindrome_case_punctuation_and_unicode():
    assert is_palindrome("racecar") is True
    assert is_palindrome("RaceCar") is True
    assert is_palindrome("A man, a plan, a canal: Panama") is True
    assert is_palindrome("été") is True
    assert is_palindrome("12321") is True
    assert is_palindrome("hello") is False
    assert is_palindrome("") is False
    assert is_palindrome("!!!...") is False


def test_truncate_short_long_boundaries_and_unicode():
    assert truncate("short", 10) == "short"
    assert truncate("exactly ten", 11) == "exactly ten"
    result = truncate("this is a long text", max_length=10)
    assert result == "this is..."
    assert len(result) == 10
    assert truncate("abcdef", 3) == "..."
    assert truncate("日本語テスト", 4) == "日..."
    assert truncate("", 5) == ""


def test_truncate_invalid_max_length():
    for bad in (2, 0, -5, 3.5, True, False, "10", None):
        _expect_string_error(
            lambda value=bad: truncate("hello", value),
            "MAX_LENGTH_TOO_SMALL" if isinstance(bad, int) and not isinstance(bad, bool) and bad < 3 else "INVALID_MAX_LENGTH",
        )
    _expect_string_error(
        lambda: truncate("hello", MAX_TRUNCATE_LENGTH + 1),
        "MAX_LENGTH_TOO_LARGE",
    )


def test_extract_emails_basic_none_and_trimming():
    assert extract_emails("Contact alice@example.com or bob@test.org") == [
        "alice@example.com",
        "bob@test.org",
    ]
    assert extract_emails("no emails here") == []
    assert extract_emails("") == []
    text = "Reach (alice@example.com), ALICE@example.com; bob@test.org. Done!"
    assert extract_emails(text) == ["alice@example.com", "bob@test.org"]


def test_extract_emails_supports_subdomains_and_plus_tags():
    text = "mailto:first.last+tag@sub.example.co.uk and ops_team@example.org"
    assert extract_emails(text) == ["first.last+tag@sub.example.co.uk", "ops_team@example.org"]


def test_extract_emails_rejects_malformed_candidates():
    text = "bad a@b.c user@localhost @example.com user@-example.com user@example..com"
    assert extract_emails(text) == []


def test_perform_operation_original_operations():
    assert perform_operation("hello", "reverse") == {"result": "olleh"}
    assert perform_operation("hello world", "count_words") == {"result": 2}
    assert perform_operation("racecar", "is_palindrome") == {"result": True}
    assert perform_operation("short", "truncate", max_length=10) == {"result": "short"}
    assert perform_operation("alice@example.com", "extract_emails") == {
        "result": ["alice@example.com"]
    }


def test_perform_operation_added_operations():
    assert perform_operation(" a \t b\n c ", "normalize_whitespace") == {"result": "a b c"}
    assert perform_operation("Héllo, World!", "slugify") == {"result": "hello-world"}
    assert perform_operation("b a b", "word_frequencies") == {
        "result": {"b": 2, "a": 1}
    }
    assert perform_operation("B a b", "word_frequencies", case_sensitive=True) == {
        "result": {"B": 1, "a": 1, "b": 1}
    }


def test_perform_operation_unknown_and_invalid_operation():
    result = perform_operation("hello", "unknown_op")
    assert result["result"] is None
    assert result["error_code"] == "UNKNOWN_OPERATION"
    assert result["error"] == "Unknown operation: unknown_op"
    invalid = perform_operation("hello", 123)
    assert invalid["result"] is None
    assert invalid["error_code"] == "INVALID_OPERATION"


def test_perform_operation_structured_argument_errors():
    unexpected = perform_operation("hello", "reverse", extra=True)
    assert unexpected["result"] is None
    assert unexpected["error_code"] == "UNEXPECTED_ARGUMENT"
    bad_limit = perform_operation("hello", "truncate", max_length=2)
    assert bad_limit["result"] is None
    assert bad_limit["error_code"] == "MAX_LENGTH_TOO_SMALL"
    bad_case = perform_operation("hello", "word_frequencies", case_sensitive="yes")
    assert bad_case["result"] is None
    assert bad_case["error_code"] == "INVALID_CASE_SENSITIVE"


def test_perform_operation_invalid_text_is_structured():
    for bad in (None, 123, ["text"]):
        result = perform_operation(bad, "reverse")
        assert result["result"] is None
        assert result["error_code"] == "INVALID_TEXT"


def test_normalize_whitespace_variants():
    assert normalize_whitespace("  hello   world  ") == "hello world"
    assert normalize_whitespace("a\tb\nc\u00a0d") == "a b c d"
    assert normalize_whitespace("   \n\t ") == ""
    assert normalize_whitespace("already clean") == "already clean"


def test_slugify_variants():
    assert slugify("Héllo, World!") == "hello-world"
    assert slugify("  Multiple --- separators__here ") == "multiple-separators-here"
    assert slugify("Version 2.0") == "version-2-0"
    assert slugify("") == ""
    assert slugify("!!!") == ""


def test_word_frequencies_deterministic_ordering():
    result = word_frequencies("The cat and the hat and the bat")
    assert list(result.items()) == [("the", 3), ("and", 2), ("bat", 1), ("cat", 1), ("hat", 1)]
    assert word_frequencies("") == {}
    assert word_frequencies(" \t\n ") == {}
    assert word_frequencies("Hello hello HELLO", case_sensitive=True) == {
        "HELLO": 1,
        "Hello": 1,
        "hello": 1,
    }


def test_direct_functions_validate_text_type():
    calls = [
        lambda: reverse(None),
        lambda: count_words(42),
        lambda: is_palindrome(b"bytes"),
        lambda: truncate(["a"]),
        lambda: extract_emails(None),
        lambda: normalize_whitespace(1),
        lambda: slugify(None),
        lambda: word_frequencies(3.14),
    ]
    for call in calls:
        _expect_string_error(call, "INVALID_TEXT")


def test_text_length_bound_is_enforced():
    _expect_string_error(
        lambda: reverse("a" * (MAX_TEXT_LENGTH + 1)),
        "TEXT_TOO_LONG",
    )


def test_word_frequencies_validates_flag_and_unicode():
    _expect_string_error(
        lambda: word_frequencies("a b", case_sensitive=1),
        "INVALID_CASE_SENSITIVE",
    )
    assert word_frequencies("Été été 2026") == {"été": 2, "2026": 1}
    assert word_frequencies("日本語 テスト 日本語") == {"日本語": 2, "テスト": 1}


def test_validation_error_serialization():
    error = _expect_string_error(lambda: reverse(123), "INVALID_TEXT")
    assert error.to_dict() == {
        "error_code": "INVALID_TEXT",
        "field": "text",
        "message": "text must be a string",
    }
    assert str(error) == "text must be a string"
    assert error.field == "text"
```

## Examples

### Dispatch Core Operations

```python
for operation, text, kwargs in (
    ("reverse", "Hello, World!", {}),
    ("count_words", "  Hello   World  ", {}),
    ("is_palindrome", "A man a plan a canal Panama", {}),
    ("truncate", "This is a long text", {"max_length": 10}),
):
    payload = perform_operation(text, operation, **kwargs)
    print(operation, "->", payload["result"])
```

### Unicode and Normalization

```python
print(ascii(reverse("日本語テスト")))
print(is_palindrome("Été"))
print(normalize_whitespace("alpha\t\u00a0 beta\n gamma"))
print(slugify("Crème Brûlée, 2nd Edition"))
```

### Email Extraction With Deduplication

```python
contacts = "Reach (alice@example.com), ALICE@example.com, or ops+alerts@sub.example.org."
print(perform_operation(contacts, "extract_emails")["result"])
```

### Frequency Analysis

```python
frequencies = perform_operation("The cat and the hat and the bat", "word_frequencies")
print(frequencies["result"])
print(list(frequencies["result"].items())[:3])
```

### Structured Error Handling

```python
for operation, kwargs in (("unknown_op", {}), ("truncate", {"max_length": 2})):
    payload = perform_operation("sample text", operation, **kwargs)
    print(payload["result"], payload["error_code"], payload["error"])
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter identity, version, license, runtime, tags, dependencies,
  capability, and permissions are preserved.
- Python 3.12+ standard library only, with no filesystem writes, network calls,
  subprocesses, environment reads, or logging.
- All public entry points validate input types and return deterministic results
  for identical inputs; no operation mutates caller data.
- Reverse is an involution: applying `reverse` twice restores the original
  string for any valid Unicode input.
- Palindrome detection is invariant under case changes, whitespace, Unicode
  compatibility normalization, and punctuation removal.
- Truncation never exceeds `max_length` and preserves the original when it fits;
  inputs between 3 and 1,000,000 characters are handled consistently.
- Email extraction never returns boundary punctuation, duplicates, or malformed
  candidates, and preserves first-seen order.
- `perform_operation` returns a dictionary with a `result` key for every call;
  failures set `result=None` and include stable `error` and `error_code` fields.
- All tests are deterministic, offline, and cover valid, invalid, boundary,
  Unicode, and empty-string cases.

## Failure Modes

| Condition | Error code | Response |
|-----------|------------|----------|
| Text is not a string | `INVALID_TEXT` | Raise or return structured error |
| Text exceeds 1,000,000 characters | `TEXT_TOO_LONG` | Reject before processing |
| `max_length` is not an int or is a bool | `INVALID_MAX_LENGTH` | Reject explicitly |
| `max_length` is below 3 | `MAX_LENGTH_TOO_SMALL` | Reject because three dots cannot fit |
| `max_length` exceeds 1,000,000 | `MAX_LENGTH_TOO_LARGE` | Reject oversized limit |
| Unknown operation name | `UNKNOWN_OPERATION` | Return `result=None` with error message |
| Operation is not a string | `INVALID_OPERATION` | Return structured error |
| Unexpected keyword argument | `UNEXPECTED_ARGUMENT` | Reject argument by name |
| Non-boolean `case_sensitive` | `INVALID_CASE_SENSITIVE` | Reject flag type |
| Empty or whitespace-only text | none | Return operation-specific empty value |
| No emails present in text | none | Return empty list |
| Email addresses repeat with different case | none | Keep first spelling and order |

## Quick Reference

| Task | Call | Example result |
|------|------|----------------|
| Reverse text | `reverse("héllo")` | `"olléh"` |
| Count words | `count_words("  a  b  ")` | `2` |
| Check palindrome | `is_palindrome("A man, a plan, a canal: Panama")` | `True` |
| Truncate safely | `truncate("this is a long text", 10)` | `"this is..."` |
| Extract emails | `extract_emails("a@example.com, A@example.com")` | `["a@example.com"]` |
| Collapse whitespace | `normalize_whitespace("a\t b")` | `"a b"` |
| Build slug | `slugify("Crème Brûlée")` | `"creme-brulee"` |
| Word frequencies | `word_frequencies("b a b")` | `{"b": 2, "a": 1}` |
| Dispatch operation | `perform_operation(text, "slugify")` | `{"result": "..."}` |
| Inspect error | `StringValidationError.to_dict()` | `error_code`, `field`, `message` |

Limits and defaults: `MAX_TEXT_LENGTH = 1_000_000`, `MIN_TRUNCATE_LENGTH = 3`,
`DEFAULT_MAX_LENGTH = 100`, and `MAX_TRUNCATE_LENGTH = 1_000_000`.

## Related Modules

- `modules/examples/basic/modules/text-transform.mam`: case and format transforms.
- `modules/examples/basic/modules/password-gen.mam`: credential generation utilities.
- `modules/examples/basic/system.mam`: composes string-utils into the basic system.
- `modules/examples/basic/README.md`: project layout and CLI usage.

## References

- MAM module specification and frontmatter contract
- Python `re` and `unicodedata` standard library documentation
- Unicode Standard annexes on normalization and case folding
- RFC 5322 guidance for email address structure and boundary handling
