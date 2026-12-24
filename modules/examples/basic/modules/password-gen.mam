---
# MAM Metadata
id: password-gen
name: Password Generator
version: 2.0.0
type: module

author: MAM Team

description: >
  Generates secure random passwords with configurable complexity, optional
  ambiguous-character exclusion and strength evaluation.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - beginner
  - security
  - password

dependencies: []

capabilities:
  - generate

permissions:
  filesystem:
    - read
---

# Password Generator

## Purpose

A production-oriented password policy and strength assessment module. It
generates random passwords from explicit character classes, guarantees at least
one character from every enabled class, and never writes passwords to logs,
files, or standard output.

The generator uses the operating system cryptographic random source by default
through `secrets.SystemRandom`. A caller may inject a compatible random source
for deterministic testing or reproducible fixtures, but production traffic must
keep the default source. Inputs are validated explicitly; invalid types, boolean
lengths, negative values, oversized requests, and non-boolean flags produce
structured `PasswordValidationError` diagnostics instead of silent coercion.

Strength assessment is transparent and deterministic. `analyze_password`
returns a `StrengthReport` with the detected character classes, charset size,
estimated entropy in bits, diversity score, strength rating, and actionable
warnings. `assess_strength` returns only the rating so existing callers keep the
original interface. Passwords are treated as opaque caller-owned values and are
never echoed in error messages or warning text.

The module is offline, standard-library only, and performs no file writes or
network calls; only the CSPRNG introduces timing-dependent behavior.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| length | int | No | 16 | Desired password length; values 0-7 are raised to 8, negative and greater than 1024 are rejected |
| include_uppercase | bool | No | true | Include uppercase ASCII letters |
| include_symbols | bool | No | true | Include ASCII punctuation symbols |
| avoid_ambiguous | bool | No | false | Remove visually ambiguous characters such as `0`, `O`, `o`, `1`, `l`, `I`, and the vertical bar |
| rng | object | No | OS CSPRNG | Optional random source exposing `choice` and `shuffle`; defaults to `secrets.SystemRandom()` |

The assessment operations accept a single `password` string and reject all
other types. An empty string is valid input and is rated `weak` with an explicit
warning.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| password | string | Generated password containing every enabled character class |
| strength | string | Strength rating: `weak`, `fair`, `strong`, or `very_strong` |
| report | object | Detailed `StrengthReport` dictionary from `analyze_password` |
| error | object | Structured validation error from `PasswordValidationError.to_dict()` |

`StrengthReport.to_dict()` serializes only JSON-compatible primitives and
contains `strength`, `length`, `charset_size`, `entropy_bits`, `diversity`,
`character_classes`, and `warnings`. Password material is intentionally absent
from the report.

## Capabilities

### generate

Generate a CSPRNG-backed password from the requested policy and evaluate its
strength without exposing the secret in diagnostics.

Direct entry points:

- `generate_password(length=16, include_uppercase=True, include_symbols=True, *,
  avoid_ambiguous=False, rng=None) -> str`
- `analyze_password(password) -> StrengthReport`
- `assess_strength(password) -> str`
- `password_strength_report(password) -> dict`

## Rules

- Always include lowercase ASCII letters and digits; never allow an empty
  charset.
- Include one required character from every enabled class before filling the
  remaining positions.
- Shuffle the completed character buffer with the selected random source so
  required characters are not placed at predictable positions.
- Minimum effective length is 8; non-integer and boolean lengths fail with
  `INVALID_LENGTH`.
- Negative lengths are rejected with `NEGATIVE_LENGTH`; lengths above 1024 are
  rejected with `LENGTH_OUT_OF_RANGE`.
- Non-boolean policy flags are rejected with `INVALID_FLAG`.
- `avoid_ambiguous` only removes ambiguous characters; it never removes an
  entire required class.
- Default generation must use `secrets.SystemRandom`, never `random`.
- Never print, log, return in diagnostics, or persist a generated password
  outside the returned string value.
- Strength rating is deterministic from password length, detected character
  classes, charset size, and estimated entropy.
- Unknown or malformed random sources are rejected with `INVALID_RNG`.

## Workflow

```mermaid
flowchart TD
    A[Policy Inputs] --> B{Validate Types and Bounds}
    B --> C[PasswordValidationError]
    B --> D[Normalize Minimum Length]
    D --> E[Build Enabled Character Pools]
    E --> F[Select Required Character Per Pool]
    F --> G[Fill Remaining Positions]
    G --> H[Shuffle Characters]
    H --> I[Password String]
    I --> J[Analyze Classes and Entropy]
    J --> K[StrengthReport and Rating]
```

## Python

```python
"""Cryptographically secure password generation and strength assessment."""

from __future__ import annotations

from dataclasses import dataclass
import math
import secrets
import string
from typing import Any, Protocol

MIN_LENGTH = 8
DEFAULT_LENGTH = 16
MAX_LENGTH = 1024
LOWERCASE = string.ascii_lowercase
UPPERCASE = string.ascii_uppercase
DIGITS = string.digits
SYMBOLS = "!@#$%^&*()-_=+[]{}|;:,.<>?"
AMBIGUOUS_CHARACTERS = frozenset("O0oIl1|")
STRENGTH_RATINGS = ("weak", "fair", "strong", "very_strong")


class PasswordValidationError(ValueError):
    """Raised when password policy or assessment input is invalid."""

    def __init__(self, code: str, message: str, *, field: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field

    def to_dict(self) -> dict[str, str]:
        """Serialize the error without including any secret material."""
        return {"code": self.code, "field": self.field, "message": self.message}


class RandomSource(Protocol):
    """Minimal random interface required by :func:`generate_password`."""

    def choice(self, sequence: str) -> str:
        """Return one element chosen from a non-empty sequence."""

    def shuffle(self, values: list[str]) -> None:
        """Shuffle a list of single-character strings in place."""


@dataclass(frozen=True, slots=True)
class StrengthReport:
    """Detailed, serializable result of password strength analysis."""

    strength: str
    length: int
    charset_size: int
    entropy_bits: float
    diversity: int
    character_classes: tuple[str, ...]
    warnings: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-compatible dictionary without the password value."""
        return {
            "strength": self.strength,
            "length": self.length,
            "charset_size": self.charset_size,
            "entropy_bits": round(self.entropy_bits, 2),
            "diversity": self.diversity,
            "character_classes": list(self.character_classes),
            "warnings": list(self.warnings),
        }


def _validate_length(length: Any) -> int:
    if isinstance(length, bool) or not isinstance(length, int):
        raise PasswordValidationError("INVALID_LENGTH", "length must be an integer", field="length")
    if length < 0:
        raise PasswordValidationError("NEGATIVE_LENGTH", "length must not be negative", field="length")
    if length > MAX_LENGTH:
        raise PasswordValidationError(
            "LENGTH_OUT_OF_RANGE", f"length must not exceed {MAX_LENGTH}", field="length"
        )
    return max(MIN_LENGTH, length)


def _validate_flag(value: Any, field: str) -> bool:
    if not isinstance(value, bool):
        raise PasswordValidationError("INVALID_FLAG", f"{field} must be a boolean", field=field)
    return value


def _validate_password_text(password: Any) -> str:
    if not isinstance(password, str):
        raise PasswordValidationError("INVALID_PASSWORD", "password must be a string", field="password")
    return password


def _filter_pool(pool: str, avoid_ambiguous: bool) -> str:
    if not avoid_ambiguous:
        return pool
    return "".join(char for char in pool if char not in AMBIGUOUS_CHARACTERS)


def _build_pools(
    include_uppercase: bool,
    include_symbols: bool,
    avoid_ambiguous: bool,
) -> tuple[str, ...]:
    pools = [
        _filter_pool(LOWERCASE, avoid_ambiguous),
        _filter_pool(DIGITS, avoid_ambiguous),
    ]
    if include_uppercase:
        pools.append(_filter_pool(UPPERCASE, avoid_ambiguous))
    if include_symbols:
        pools.append(_filter_pool(SYMBOLS, avoid_ambiguous))
    if any(not pool for pool in pools):
        raise PasswordValidationError(
            "EMPTY_CHARACTER_SET", "enabled character sets must not be empty", field="charset"
        )
    return tuple(pools)


def _resolve_rng(rng: Any | None) -> RandomSource:
    if rng is None:
        return secrets.SystemRandom()
    if not callable(getattr(rng, "choice", None)) or not callable(getattr(rng, "shuffle", None)):
        raise PasswordValidationError(
            "INVALID_RNG", "rng must expose callable choice and shuffle methods", field="rng"
        )
    return rng


def generate_password(
    length: int = DEFAULT_LENGTH,
    include_uppercase: bool = True,
    include_symbols: bool = True,
    *,
    avoid_ambiguous: bool = False,
    rng: Any | None = None,
) -> str:
    """Generate a secure password containing every enabled character class.

    Lengths below 8 are raised to 8. Invalid inputs raise
    :class:`PasswordValidationError`; the returned string is the only place
    password material is exposed.
    """
    effective_length = _validate_length(length)
    uppercase_enabled = _validate_flag(include_uppercase, "include_uppercase")
    symbols_enabled = _validate_flag(include_symbols, "include_symbols")
    avoid = _validate_flag(avoid_ambiguous, "avoid_ambiguous")
    pools = _build_pools(uppercase_enabled, symbols_enabled, avoid)
    source = _resolve_rng(rng)
    combined = "".join(pools)
    characters = [source.choice(pool) for pool in pools]
    remaining = effective_length - len(characters)
    characters.extend(source.choice(combined) for _ in range(remaining))
    source.shuffle(characters)
    return "".join(characters)


def _classify(password: str) -> tuple[tuple[str, ...], int]:
    classes: list[str] = []
    charset_size = 0
    if any(char.islower() for char in password):
        classes.append("lowercase")
        charset_size += 26
    if any(char.isupper() for char in password):
        classes.append("uppercase")
        charset_size += 26
    if any(char.isdigit() for char in password):
        classes.append("digits")
        charset_size += 10
    if any(char in string.punctuation for char in password):
        classes.append("symbols")
        charset_size += 32
    return tuple(classes), charset_size


def analyze_password(password: str) -> StrengthReport:
    """Analyze a password with the 26/26/10/32 charset entropy model.

    Ratings: weak below 8 chars, under two classes, or under 28 bits; fair
    under 50 bits or fewer than three classes; strong under 90 bits;
    very_strong at 90 bits or more.
    """
    candidate = _validate_password_text(password)
    classes, charset_size = _classify(candidate)
    length = len(candidate)
    diversity = len(classes)
    entropy = length * math.log2(charset_size) if length and charset_size else 0.0
    if length < MIN_LENGTH or diversity <= 1 or entropy < 28.0:
        strength = "weak"
    elif entropy < 50.0 or diversity < 3:
        strength = "fair"
    elif entropy < 90.0:
        strength = "strong"
    else:
        strength = "very_strong"
    warnings: list[str] = []
    if length == 0:
        warnings.append("password is empty")
    elif length < MIN_LENGTH:
        warnings.append(f"password is shorter than {MIN_LENGTH} characters")
    if length and diversity <= 1:
        warnings.append("password uses fewer than two character classes")
    if any(char in AMBIGUOUS_CHARACTERS for char in candidate):
        warnings.append("password contains ambiguous characters")
    if length and entropy < 50.0:
        warnings.append("estimated entropy is below 50 bits")
    return StrengthReport(
        strength, length, charset_size, entropy, diversity, classes, tuple(warnings)
    )


def assess_strength(password: str) -> str:
    """Return the strength rating for a password string."""
    return analyze_password(password).strength


def password_strength_report(password: str) -> dict[str, Any]:
    """Return the detailed strength report as a JSON-compatible dictionary."""
    return analyze_password(password).to_dict()
```

## Tests

### Input

```yaml
length: 16
include_uppercase: true
include_symbols: true
include_symbols_note: "default policy produces lowercase, uppercase, digits and symbols"
```

### Expected

```yaml
password_length: 16
character_classes:
  - lowercase
  - uppercase
  - digits
  - symbols
strength: strong_or_very_strong
```

```python
import json
import math
import random


def _expect_policy_error(callback, expected_code):
    try:
        callback()
    except PasswordValidationError as error:
        assert error.code == expected_code, error.to_dict()
        return error
    raise AssertionError("expected PasswordValidationError")


def test_default_password_length_and_classes():
    generated = generate_password()
    assert len(generated) == 16
    report = analyze_password(generated)
    assert report.length == 16
    assert report.diversity == 4
    assert report.strength in ("strong", "very_strong")
    assert set(report.character_classes) == {
        "lowercase", "uppercase", "digits", "symbols"
    }


def test_custom_length_and_minimum_clamp():
    assert len(generate_password(length=24)) == 24
    assert len(generate_password(length=4)) == MIN_LENGTH
    assert len(generate_password(length=0)) == MIN_LENGTH
    assert len(generate_password(length=MIN_LENGTH)) == MIN_LENGTH


def test_invalid_length_types_are_rejected():
    for bad in ("16", 16.0, None, [16]):
        _expect_policy_error(
            lambda value=bad: generate_password(length=value),
            "INVALID_LENGTH",
        )
    _expect_policy_error(lambda: generate_password(length=True), "INVALID_LENGTH")
    _expect_policy_error(lambda: generate_password(length=False), "INVALID_LENGTH")


def test_negative_and_oversized_lengths_are_rejected():
    _expect_policy_error(lambda: generate_password(length=-1), "NEGATIVE_LENGTH")
    _expect_policy_error(
        lambda: generate_password(length=MAX_LENGTH + 1),
        "LENGTH_OUT_OF_RANGE",
    )
    assert len(generate_password(length=MAX_LENGTH)) == MAX_LENGTH


def test_invalid_flags_and_rng_are_rejected():
    _expect_policy_error(lambda: generate_password(include_uppercase=1), "INVALID_FLAG")
    _expect_policy_error(lambda: generate_password(include_symbols="yes"), "INVALID_FLAG")
    _expect_policy_error(lambda: generate_password(avoid_ambiguous=0), "INVALID_FLAG")

    class BrokenSource:
        def choice(self, sequence):
            return sequence[0]

    _expect_policy_error(lambda: generate_password(rng=BrokenSource()), "INVALID_RNG")


def test_optional_classes_can_be_disabled():
    generated = generate_password(
        length=32,
        include_uppercase=False,
        include_symbols=False,
    )
    assert len(generated) == 32
    assert all(char in LOWERCASE + DIGITS for char in generated)
    assert any(char.islower() for char in generated)
    assert any(char.isdigit() for char in generated)
    assert not any(char.isupper() for char in generated)


def test_every_enabled_class_is_always_present():
    for _ in range(50):
        generated = generate_password(
            length=12,
            include_uppercase=True,
            include_symbols=True,
        )
        assert any(char.islower() for char in generated)
        assert any(char.isupper() for char in generated)
        assert any(char.isdigit() for char in generated)
        assert any(char in SYMBOLS for char in generated)


def test_avoid_ambiguous_removes_configured_characters():
    for _ in range(50):
        generated = generate_password(
            length=32,
            avoid_ambiguous=True,
            include_uppercase=True,
            include_symbols=True,
        )
        assert not any(char in AMBIGUOUS_CHARACTERS for char in generated)
        assert any(char.islower() for char in generated)
        assert any(char.isdigit() for char in generated)


def test_injectable_rng_is_deterministic():
    first = generate_password(length=20, rng=random.Random(2024))
    second = generate_password(length=20, rng=random.Random(2024))
    different = generate_password(length=20, rng=random.Random(2025))
    assert first == second
    assert first != different
    assert len(first) == 20


def test_entropy_report_matches_charset_model():
    report = analyze_password("abcdefgh1234")
    assert report.length == 12
    assert report.charset_size == 36
    assert report.diversity == 2
    assert report.character_classes == ("lowercase", "digits")
    assert math.isclose(report.entropy_bits, 12 * math.log2(36), rel_tol=1e-9)
    assert report.strength == "fair"
    serialized = report.to_dict()
    assert serialized["entropy_bits"] == round(12 * math.log2(36), 2)
    assert json.loads(json.dumps(serialized))["strength"] == "fair"


def test_strength_rating_examples():
    assert assess_strength("abc123") == "weak"
    assert assess_strength("") == "weak"
    assert assess_strength("abcdefgh") == "weak"
    assert assess_strength("abcdefgh1234") == "fair"
    assert assess_strength("abcdefgh1234AB") == "strong"
    assert assess_strength("A1!aB2@bC3#cD4$dE5%eF6^gG7&hH8*") == "very_strong"


def test_empty_password_report_warnings():
    report = analyze_password("")
    assert report.strength == "weak"
    assert report.length == 0
    assert report.entropy_bits == 0.0
    assert "password is empty" in report.warnings
    assert report.to_dict() == {
        "strength": "weak",
        "length": 0,
        "charset_size": 0,
        "entropy_bits": 0.0,
        "diversity": 0,
        "character_classes": [],
        "warnings": ["password is empty"],
    }


def test_password_warnings_cover_ambiguity_length_and_entropy():
    ambiguous_report = analyze_password("0Oo|")
    assert "password contains ambiguous characters" in ambiguous_report.warnings
    assert ambiguous_report.strength == "weak"
    short_report = analyze_password("abc123")
    assert "password is shorter than 8 characters" in short_report.warnings
    assert "estimated entropy is below 50 bits" in short_report.warnings
    assert short_report.strength == "weak"


def test_non_string_password_is_rejected():
    for bad in (None, 123456, b"bytes", ["a"]):
        _expect_policy_error(
            lambda value=bad: assess_strength(value),
            "INVALID_PASSWORD",
        )
        _expect_policy_error(
            lambda value=bad: analyze_password(value),
            "INVALID_PASSWORD",
        )


def test_policy_error_serializes_without_password_material():
    error = _expect_policy_error(
        lambda: generate_password(length=-5),
        "NEGATIVE_LENGTH",
    )
    payload = error.to_dict()
    assert payload == {
        "code": "NEGATIVE_LENGTH",
        "field": "length",
        "message": "length must not be negative",
    }
    assert str(error) == "length must not be negative"


def test_report_helper_returns_plain_dictionary():
    payload = password_strength_report("abcdefgh1234AB")
    assert payload["strength"] == "strong"
    assert payload["character_classes"] == ["lowercase", "uppercase", "digits"]
    assert "password" not in payload
```

## Examples

### Default Policy

```python
generated = generate_password()
report = analyze_password(generated)
print(f"length={report.length} strength={report.strength}")
print(f"entropy_bits={round(report.entropy_bits, 2)} classes={report.character_classes}")
```

### Restricted Policy Without Ambiguous Characters

```python
readable = generate_password(
    length=20,
    include_uppercase=False,
    include_symbols=False,
    avoid_ambiguous=True,
)
report = analyze_password(readable)
print(f"length={report.length} strength={report.strength}")
print(f"contains_ambiguous={any(char in AMBIGUOUS_CHARACTERS for char in readable)}")
```

### Comparing Candidate Strength

```python
for candidate in ("abc123", "abcdefgh1234", "abcdefgh1234AB"):
    report = analyze_password(candidate)
    print(f"{report.strength:>12} | {report.entropy_bits:6.1f} bits | {report.length:2d} chars")
```

### Deterministic Fixture and Structured Error

```python
import random

fixture = generate_password(length=16, rng=random.Random(7))
same_fixture = generate_password(length=16, rng=random.Random(7))
print(f"deterministic={fixture == same_fixture} strength={assess_strength(fixture)}")
try:
    generate_password(length=-1)
except PasswordValidationError as error:
    print(error.to_dict()["code"], error.to_dict()["field"])
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter identity, version, license, runtime, tags, dependencies,
  capability, and permissions are preserved.
- Python 3.12+ standard library only, with no filesystem writes, network calls,
  subprocesses, environment reads, or secret logging.
- Every valid call returns the requested effective length (minimum 8), with at
  least one character from every enabled class and none from disabled classes.
- `avoid_ambiguous=True` removes only `AMBIGUOUS_CHARACTERS` and preserves every
  enabled class.
- The default path uses `secrets.SystemRandom`; determinism requires explicit
  dependency injection.
- `assess_strength` is a pure projection of `analyze_password` returning
  `weak`, `fair`, `strong`, or `very_strong`; all tests are deterministic and
  offline, using injectable randomness and structural assertions.

## Failure Modes

| Condition | Error code | Response |
|-----------|------------|----------|
| `length` is a string, float, list, or `None` | `INVALID_LENGTH` | Raise `PasswordValidationError` |
| `length` is `True` or `False` | `INVALID_LENGTH` | Reject boolean length explicitly |
| `length < 0` | `NEGATIVE_LENGTH` | Raise `PasswordValidationError` |
| `length > 1024` | `LENGTH_OUT_OF_RANGE` | Reject oversized request |
| Flag is not a `bool` | `INVALID_FLAG` | Reject non-boolean flag |
| Enabled pools become empty | `EMPTY_CHARACTER_SET` | Raise `PasswordValidationError` |
| Injected RNG lacks `choice` or `shuffle` | `INVALID_RNG` | Reject malformed dependency |
| Assessment input is not a string | `INVALID_PASSWORD` | Reject without echoing value |
| Password is empty | none | Return `weak` report with warning |
| Password is shorter than 8 or has one class | none | Return `weak` with warnings |
| Entropy is between 28 and 50 bits or diversity is 2 | none | Return `fair` |
| Entropy is between 50 and 90 bits with diversity 3+ | none | Return `strong` |
| Entropy is 90 bits or more with diversity 3+ | none | Return `very_strong` |

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Default password | `generate_password()` | 16 characters, all four classes |
| Custom length | `generate_password(length=24)` | 24 characters |
| Letters and digits only | `generate_password(include_uppercase=False, include_symbols=False)` | Lowercase plus digits |
| Readable alphabet | `generate_password(avoid_ambiguous=True)` | Ambiguous glyphs removed |
| Deterministic fixture | `generate_password(rng=random.Random(7))` | Reproducible for testing |
| Rating only | `assess_strength(candidate)` | `weak`, `fair`, `strong`, or `very_strong` |
| Detailed report | `analyze_password(candidate)` | `StrengthReport` dataclass |
| JSON report | `password_strength_report(candidate)` | Plain dictionary |
| Validation failure | `PasswordValidationError.to_dict()` | `code`, `field`, `message` |

Operational thresholds: `MIN_LENGTH = 8`, `DEFAULT_LENGTH = 16`, `MAX_LENGTH =
1024`; charset sizes are lowercase 26, uppercase 26, digits 10, symbols 32;
entropy is `length * log2(charset_size)` when both are non-zero.

## Related Modules

- `modules/examples/basic/modules/string-utils.mam`: text utilities for credentials.
- `modules/examples/basic/modules/text-transform.mam`: case and format transforms.
- `modules/examples/basic/system.mam`: composes this module into the basic system.
- `modules/examples/basic/README.md`: project layout and CLI usage.

## References

- MAM module specification and frontmatter contract
- Python `secrets` module documentation for CSPRNG guidance
- NIST Special Publication 800-63B guidance on password entropy and policy
- Open Web Application Security Project authentication cheat sheet
