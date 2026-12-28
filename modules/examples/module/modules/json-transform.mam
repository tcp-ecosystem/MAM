---
# MAM Metadata
id: example-json-transform
name: JSON Transform Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic JSON utilities for flattening, unflattening, structural diffing,
  and strict value validation using the Python standard library. Returns
  immutable diagnostics and raises structured errors with no I/O.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - module
  - json
  - data
  - transformation

dependencies: []

capabilities:
  - flatten_json
  - unflatten_json
  - diff_json
  - validate_json_value

permissions:
  filesystem:
    - read
---

# JSON Transform Module

## Purpose

JSON Transform Module provides four complementary, deterministic operations for
working with JSON-compatible Python values: `validate_json_value` checks that a
value can be represented as JSON and returns a report with JSON-Pointer-like
paths; `flatten_json` converts nested objects and arrays into a single-level
path-to-leaf mapping; `unflatten_json` reverses flattening with strict conflict
and index-gap detection; and `diff_json` compares two JSON values and returns
an ordered list of typed changes.

Flattening uses an unambiguous path grammar. Object keys are joined with a
configurable single-character separator (default `.`), with backslash escapes
for the separator, backslashes, and square brackets, and `\0` for an empty
key. Array positions use bracket notation such as `items[0]` or `[1][2]`.
Because object keys never use unescaped brackets and separator chunks always
start with an encoded key, flattening is invertible for arbitrary JSON objects,
including keys containing dots, brackets, backslashes, and empty strings.

The module is pure and offline: it imports only the standard library, performs
no file or network access, reads no clocks or environment variables, and never
mutates caller data. All functions validate arguments and raise
`JsonTransformError`, a `ValueError` subclass carrying stable `code`, `field`,
and `message` attributes plus `to_dict()`. Validation reports and diff results
are frozen dataclasses that serialize cleanly for logging or transport.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| value | object | Yes | JSON-compatible value for validation or flattening |
| flat | object | Yes | Mapping of encoded path strings to leaf values for unflattening |
| left, right | object | Yes | JSON values compared by `diff_json` |
| separator | string | No | Single printable punctuation character excluding brackets and backslash; default `.` |
| max_depth | number | No | Container nesting limit from 1 to 100; booleans rejected; default 64 |
| keep_empty | boolean | No | Preserve empty objects and arrays as leaf values when flattening; default false |
| ignore_key_order | boolean | No | Treat differing object key order as equal in `diff_json`; default true |
| numeric_tolerance | number | No | Finite non-negative tolerance for numeric comparisons in `diff_json`; default 0.0 |
| path | string | No | Root path prefix used by `validate_json_value`; default `$` |

Accepted JSON types are `None`, booleans, integers, finite floats, strings,
lists, and dictionaries with string keys. Tuples, sets, bytes, arbitrary
objects, non-string dictionary keys, non-finite floats, circular references,
and excessive nesting are reported as validation issues.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| valid | boolean | Yes | Whether the value is valid JSON within the depth limit |
| issues | array | Yes | Ordered `JsonIssue` entries with `path`, `code`, and `message` |
| flattened | object | Yes | Mapping of encoded path strings to leaf values |
| value | object | Yes | Reconstructed JSON value returned by `unflatten_json` |
| equal | boolean | Yes | Whether no differences were found by `diff_json` |
| changes | array | Yes | Ordered `JsonChange` entries describing differences |
| counts | object | Yes | Change counts by kind: added, removed, changed, type_changed, reordered |

`JsonValidationReport` exposes `valid`, `issues`, and `to_dict()`.
`JsonIssue` exposes `path`, `code`, `message`, and `to_dict()`. `JsonDiff`
exposes `equal`, `changes`, `counts()`, and `to_dict()`. Each `JsonChange`
stores `path`, `kind`, `left`, `right`, `left_present`, and `right_present` so
a legitimate `None` value is never confused with a missing side.

## Capabilities

### flatten_json

Recursively convert a validated JSON value into a dictionary mapping encoded
paths to scalar leaves, or to empty `{}`/`[]` leaves when `keep_empty` is true.
Objects preserve insertion order and arrays preserve index order. Depth is
counted by nested containers starting at one for the root container; exceeding
`max_depth` raises `MAX_DEPTH_EXCEEDED`. A scalar root becomes `{"": value}`.

### unflatten_json

Reconstruct a JSON value from a flattened path mapping using the same path
grammar and separator. Paths are parsed strictly: malformed escapes, empty
segments, leading-zero indices, trailing separator characters, and unescaped
brackets raise `INVALID_PATH`. Conflicting scalar and container paths raise
`PATH_CONFLICT`, and list indices must form a contiguous zero-based range or
`INDEX_GAP` is raised. Leaf values are validated before insertion.

### diff_json

Compare two validated JSON values and return a deterministic `JsonDiff`.
Objects are compared by sorted key, arrays by ascending index, and scalars by
type and value. Numeric values use exact equality first and then the optional
`numeric_tolerance`. Changes record `added`, `removed`, `changed`,
`type_changed`, and optionally `reordered` when key order differs and
`ignore_key_order` is false. Paths use `$` plus `/`-escaped pointer segments.

### validate_json_value

Inspect a value recursively and return a `JsonValidationReport`. Type errors,
non-finite numbers, invalid dictionary keys, circular references, and depth
violations are collected as `JsonIssue` entries with deterministic traversal
order and paths, capped at 100 issues. Invalid report arguments such as a
non-integer `max_depth` raise `JsonTransformError` instead of appearing as
value issues.

## Rules

- All operations are pure, deterministic, offline, and standard-library-only;
  no caller-owned container is mutated.
- JSON values are `None`, `bool`, `int`, finite `float`, `str`, `list`, and
  `dict` with string keys; `bool` is never treated as a number.
- Validation reports at most 100 issues; circular references are reported with
  `CIRCULAR_REFERENCE` and not traversed further.
- Container depth counts the root container as depth 1; values deeper than the
  configured `max_depth` raise or report `MAX_DEPTH_EXCEEDED`.
- `separator` must be one printable punctuation character excluding `[`, `]`,
  and `\\`; configuration errors raise `INVALID_SEPARATOR`.
- Flattened object keys encode `\\` as `\\\\`, separator as `\\<sep>`, `[` as
  `\\[`, `]` as `\\]`, and an empty key as `\\0`; array indices use `[digits]`.
- Flattening drops empty containers unless `keep_empty=True`; with
  `keep_empty=True` empty containers become leaf values and round-trip.
- Unflattening rejects non-dictionary input with `INVALID_FLAT`, non-string or
  malformed paths with `INVALID_PATH`, and conflicts with `PATH_CONFLICT`.
- List indices in paths must be canonical non-negative integers without
  leading zeros and must be contiguous from zero.
- Diff output is deterministic: object keys are visited in sorted order, list
  indices in ascending order, and a root or nested reorder change is emitted
  before child changes when key order is significant.
- Numeric tolerance only applies when both sides have JSON number type; NaN
  and infinite values are invalid inputs rather than unequal values.
- Every error exposes `code`, `field`, `message`, and `to_dict()`.

## Workflow

```mermaid
flowchart TD
    A[input value] --> B[validate_json_value]
    B --> C{valid JSON}
    C -->|no| X[raise JsonTransformError from first issue]
    C -->|yes| D[flatten_json walks containers]
    D --> E[encode keys and bracket indices]
    E --> F[emit path to leaf mapping]
    F --> G[unflatten_json parses paths]
    G --> H{path conflict or index gap}
    H -->|yes| Y[raise PATH_CONFLICT or INDEX_GAP]
    H -->|no| I[reconstruct JSON value]
    B --> J[diff_json compares left and right]
    J --> K[emit ordered JsonChange entries]
    K --> L[JsonDiff equal, changes, counts]
```

## Python

```python
"""Deterministic JSON validation, flattening, and structural diffing."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

DEFAULT_SEPARATOR = "."
DEFAULT_MAX_DEPTH = 64
MAX_DEPTH_LIMIT = 100
MAX_ISSUES = 100
VALID_KINDS = ("added", "removed", "changed", "type_changed", "reordered")


class JsonTransformError(ValueError):
    """Structured validation failure with a stable diagnostic code."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code = code
        self.field = field
        self.message = message
        super().__init__(message)

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class JsonIssue:
    """One validation issue located by a JSON-Pointer-like path."""

    path: str
    code: str
    message: str

    def to_dict(self) -> dict[str, str]:
        return {"path": self.path, "code": self.code, "message": self.message}


@dataclass(frozen=True)
class JsonValidationReport:
    """Deterministic JSON validation report."""

    valid: bool
    issues: tuple[JsonIssue, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "issues": [issue.to_dict() for issue in self.issues],
        }


@dataclass(frozen=True)
class JsonChange:
    """One difference between two JSON values."""

    path: str
    kind: str
    left: Any = None
    right: Any = None
    left_present: bool = False
    right_present: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "kind": self.kind,
            "left": self.left,
            "right": self.right,
            "left_present": self.left_present,
            "right_present": self.right_present,
        }


@dataclass(frozen=True)
class JsonDiff:
    """Structured result of diff_json."""

    equal: bool
    changes: tuple[JsonChange, ...]

    def counts(self) -> dict[str, int]:
        result = {kind: 0 for kind in VALID_KINDS}
        for change in self.changes:
            result[change.kind] = result.get(change.kind, 0) + 1
        return result

    def to_dict(self) -> dict[str, Any]:
        return {
            "equal": self.equal,
            "changes": [change.to_dict() for change in self.changes],
            "counts": self.counts(),
        }


class _Leaf:
    """Internal wrapper distinguishing a leaf value from constructed nodes."""

    __slots__ = ("value",)

    def __init__(self, value: Any) -> None:
        self.value = value


_SENTINEL = object()


def _escape_pointer(key: str) -> str:
    return key.replace("~", "~0").replace("/", "~1")


def _validate_depth(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise JsonTransformError(
            "INVALID_MAX_DEPTH", "max_depth", "max_depth must be an integer"
        )
    if value < 1 or value > MAX_DEPTH_LIMIT:
        raise JsonTransformError(
            "INVALID_MAX_DEPTH",
            "max_depth",
            f"max_depth must be between 1 and {MAX_DEPTH_LIMIT}",
        )
    return value


def _validate_separator(separator: Any) -> str:
    if (
        not isinstance(separator, str)
        or len(separator) != 1
        or separator in "\\[]"
        or separator.isalnum()
        or separator.isspace()
        or not separator.isprintable()
    ):
        raise JsonTransformError(
            "INVALID_SEPARATOR",
            "separator",
            "separator must be one printable punctuation character other than brackets or backslash",
        )
    return separator


def _validate_bool(value: Any, field_name: str) -> bool:
    if not isinstance(value, bool):
        raise JsonTransformError(
            "INVALID_BOOLEAN", field_name, f"{field_name} must be a boolean"
        )
    return value


def validate_json_value(
    value: Any,
    max_depth: int = DEFAULT_MAX_DEPTH,
    path: str = "$",
) -> JsonValidationReport:
    """Validate a value against the JSON data model within a depth limit."""
    depth_limit = _validate_depth(max_depth)
    if not isinstance(path, str):
        raise JsonTransformError("INVALID_PATH", "path", "path must be a string")
    issues: list[JsonIssue] = []
    active: set[int] = set()

    def add_issue(current_path: str, code: str, message: str) -> None:
        if len(issues) < MAX_ISSUES:
            issues.append(JsonIssue(current_path, code, message))

    def walk(node: Any, current_path: str, depth: int) -> None:
        if len(issues) >= MAX_ISSUES:
            return
        if node is None or isinstance(node, (bool, str)):
            return
        if isinstance(node, int):
            return
        if isinstance(node, float):
            if not math.isfinite(node):
                add_issue(current_path, "NON_FINITE_NUMBER", "number must be finite")
            return
        if isinstance(node, (dict, list)):
            next_depth = depth + 1
            if next_depth > depth_limit:
                add_issue(
                    current_path,
                    "MAX_DEPTH_EXCEEDED",
                    f"container depth {next_depth} exceeds max_depth {depth_limit}",
                )
                return
            identifier = id(node)
            if identifier in active:
                add_issue(current_path, "CIRCULAR_REFERENCE", "circular reference detected")
                return
            active.add(identifier)
            try:
                if isinstance(node, dict):
                    for key, child in node.items():
                        if not isinstance(key, str):
                            add_issue(
                                current_path,
                                "INVALID_KEY",
                                f"object key must be a string, got {type(key).__name__}",
                            )
                            continue
                        walk(child, f"{current_path}/{_escape_pointer(key)}", next_depth)
                else:
                    for index, child in enumerate(node):
                        walk(child, f"{current_path}/{index}", next_depth)
            finally:
                active.remove(identifier)
            return
        add_issue(
            current_path,
            "UNSUPPORTED_TYPE",
            f"unsupported JSON value type: {type(node).__name__}",
        )

    walk(value, path, 0)
    return JsonValidationReport(valid=not issues, issues=tuple(issues))


def _require_valid_json(value: Any, field_name: str) -> None:
    report = validate_json_value(value, max_depth=MAX_DEPTH_LIMIT)
    if not report.valid:
        first = report.issues[0]
        raise JsonTransformError(
            first.code, field_name, f"{first.path}: {first.message}"
        )


def _encode_key(key: str, separator: str) -> str:
    if key == "":
        return "\\0"
    encoded: list[str] = []
    for character in key:
        if character == "\\":
            encoded.append("\\\\")
        elif character == separator:
            encoded.append("\\" + separator)
        elif character == "[":
            encoded.append("\\[")
        elif character == "]":
            encoded.append("\\]")
        else:
            encoded.append(character)
    return "".join(encoded)


def _decode_key(encoded: str, separator: str) -> str:
    if encoded == "\\0":
        return ""
    decoded: list[str] = []
    index = 0
    while index < len(encoded):
        character = encoded[index]
        if character != "\\":
            if character in "[]":
                raise JsonTransformError(
                    "INVALID_PATH", "path", "unescaped bracket in object key"
                )
            decoded.append(character)
            index += 1
            continue
        if index + 1 >= len(encoded):
            raise JsonTransformError(
                "INVALID_PATH", "path", "dangling escape in object key"
            )
        following = encoded[index + 1]
        if following == "\\":
            decoded.append("\\")
        elif following == separator:
            decoded.append(separator)
        elif following == "[":
            decoded.append("[")
        elif following == "]":
            decoded.append("]")
        else:
            raise JsonTransformError(
                "INVALID_PATH",
                "path",
                f"invalid escape sequence \\{following} in object key",
            )
        index += 2
    return "".join(decoded)


def _parse_bracket(chunk: str, start: int) -> tuple[int, int]:
    end = chunk.find("]", start + 1)
    if end == -1:
        raise JsonTransformError("INVALID_PATH", "path", "unclosed list index bracket")
    digits = chunk[start + 1 : end]
    if not digits or not digits.isdigit():
        raise JsonTransformError(
            "INVALID_PATH", "path", "list index must contain decimal digits only"
        )
    if len(digits) > 1 and digits.startswith("0"):
        raise JsonTransformError(
            "INVALID_PATH", "path", "list index must not have leading zeros"
        )
    return int(digits), end + 1


def _parse_path(path: str, separator: str) -> list[str | int]:
    if not isinstance(path, str):
        raise JsonTransformError("INVALID_PATH", "path", "path must be a string")
    if path == "":
        return []
    chunks: list[str] = []
    current: list[str] = []
    index = 0
    while index < len(path):
        character = path[index]
        if character == "\\":
            if index + 1 >= len(path):
                raise JsonTransformError(
                    "INVALID_PATH", "path", "dangling escape in path"
                )
            current.append(path[index : index + 2])
            index += 2
            continue
        if character == separator:
            chunks.append("".join(current))
            current = []
            index += 1
            continue
        current.append(character)
        index += 1
    chunks.append("".join(current))
    tokens: list[str | int] = []
    for chunk_index, chunk in enumerate(chunks):
        if chunk == "":
            raise JsonTransformError(
                "INVALID_PATH", "path", "empty path segment is not allowed"
            )
        prefix: list[str] = []
        indices: list[int] = []
        position = 0
        key_mode = True
        while position < len(chunk):
            character = chunk[position]
            if key_mode:
                if character == "\\":
                    if position + 1 >= len(chunk):
                        raise JsonTransformError(
                            "INVALID_PATH", "path", "dangling escape in object key"
                        )
                    prefix.append(chunk[position : position + 2])
                    position += 2
                    continue
                if character == "[":
                    key_mode = False
                    parsed, position = _parse_bracket(chunk, position)
                    indices.append(parsed)
                    continue
                if character == "]":
                    raise JsonTransformError(
                        "INVALID_PATH", "path", "unescaped closing bracket in path"
                    )
                prefix.append(character)
                position += 1
                continue
            if character != "[":
                raise JsonTransformError(
                    "INVALID_PATH",
                    "path",
                    "list index bracket must be followed by another bracket",
                )
            parsed, position = _parse_bracket(chunk, position)
            indices.append(parsed)
        encoded_key = "".join(prefix)
        if encoded_key:
            tokens.append(_decode_key(encoded_key, separator))
        elif chunk_index > 0:
            raise JsonTransformError(
                "INVALID_PATH",
                "path",
                "list index segment cannot follow a separator",
            )
        tokens.extend(indices)
    return tokens


def flatten_json(
    value: Any,
    separator: str = DEFAULT_SEPARATOR,
    max_depth: int = DEFAULT_MAX_DEPTH,
    keep_empty: bool = False,
) -> dict[str, Any]:
    """Flatten a JSON value into a mapping of encoded paths to leaves."""
    sep = _validate_separator(separator)
    depth_limit = _validate_depth(max_depth)
    keep = _validate_bool(keep_empty, "keep_empty")
    _require_valid_json(value, "value")
    flattened: dict[str, Any] = {}

    def visit(node: Any, path: str, depth: int) -> None:
        if isinstance(node, dict):
            next_depth = depth + 1
            if next_depth > depth_limit:
                raise JsonTransformError(
                    "MAX_DEPTH_EXCEEDED",
                    "max_depth",
                    f"container depth {next_depth} exceeds max_depth {depth_limit}",
                )
            if not node:
                if keep:
                    flattened[path] = {}
                return
            for key, child in node.items():
                segment = _encode_key(key, sep)
                child_path = segment if path == "" else path + sep + segment
                visit(child, child_path, next_depth)
            return
        if isinstance(node, list):
            next_depth = depth + 1
            if next_depth > depth_limit:
                raise JsonTransformError(
                    "MAX_DEPTH_EXCEEDED",
                    "max_depth",
                    f"container depth {next_depth} exceeds max_depth {depth_limit}",
                )
            if not node:
                if keep:
                    flattened[path] = []
                return
            for index, child in enumerate(node):
                visit(child, path + f"[{index}]", next_depth)
            return
        flattened[path] = node

    visit(value, "", 0)
    return flattened


def unflatten_json(
    flat: dict[str, Any],
    separator: str = DEFAULT_SEPARATOR,
) -> Any:
    """Reconstruct a JSON value from a flattened path mapping."""
    sep = _validate_separator(separator)
    if not isinstance(flat, dict):
        raise JsonTransformError("INVALID_FLAT", "flat", "flat must be a dictionary")
    if not flat:
        return {}
    entries: list[tuple[str, list[str | int], Any]] = []
    for path, leaf in flat.items():
        if not isinstance(path, str):
            raise JsonTransformError(
                "INVALID_PATH", "flat", "flat dictionary keys must be strings"
            )
        _require_valid_json(leaf, "flat")
        entries.append((path, _parse_path(path, sep), leaf))
    root: Any = _SENTINEL
    root_kind: str | None = None

    def conflict(path: str, detail: str) -> JsonTransformError:
        return JsonTransformError(
            "PATH_CONFLICT", "flat", f"conflicting path {path!r}: {detail}"
        )

    for path, tokens, leaf in entries:
        if not tokens:
            if root_kind is not None:
                raise conflict(path, "root value conflicts with another path")
            root_kind = "leaf"
            root = _Leaf(leaf)
            continue
        if root_kind == "leaf":
            raise conflict(path, "root value already assigned as a leaf")
        desired = "list" if isinstance(tokens[0], int) else "dict"
        if root_kind is None:
            root_kind = desired
            root = [] if desired == "list" else {}
        elif root_kind != desired:
            raise JsonTransformError(
                "PATH_CONFLICT",
                "flat",
                f"conflicting root container types for path {path!r}",
            )
        current: Any = root
        for position, token in enumerate(tokens):
            final = position == len(tokens) - 1
            next_token = tokens[position + 1] if not final else None
            if isinstance(token, int):
                if not isinstance(current, list):
                    raise conflict(path, "list index used inside an object")
                while len(current) <= token:
                    current.append(_SENTINEL)
                if final:
                    if current[token] is not _SENTINEL:
                        raise conflict(path, "list slot already occupied")
                    current[token] = _Leaf(leaf)
                else:
                    existing = current[token]
                    if existing is _SENTINEL:
                        existing = [] if isinstance(next_token, int) else {}
                        current[token] = existing
                    elif isinstance(existing, _Leaf):
                        raise conflict(path, "descendant under a leaf value")
                    elif not isinstance(existing, (list, dict)):
                        raise conflict(path, "unexpected container node")
                    current = existing
            else:
                if not isinstance(current, dict):
                    raise conflict(path, "object key used inside a list")
                if final:
                    if token in current:
                        raise conflict(path, "object key already occupied")
                    current[token] = _Leaf(leaf)
                else:
                    existing = current.get(token, _SENTINEL)
                    if existing is _SENTINEL:
                        existing = [] if isinstance(next_token, int) else {}
                        current[token] = existing
                    elif isinstance(existing, _Leaf):
                        raise conflict(path, "descendant under a leaf value")
                    elif not isinstance(existing, (list, dict)):
                        raise conflict(path, "unexpected container node")
                    current = existing

    def finalize(node: Any, path: str) -> Any:
        if isinstance(node, _Leaf):
            return node.value
        if isinstance(node, list):
            for index, item in enumerate(node):
                if item is _SENTINEL:
                    raise JsonTransformError(
                        "INDEX_GAP",
                        "flat",
                        f"missing list index {index} at {path}",
                    )
            return [
                finalize(item, f"{path}/{index}")
                for index, item in enumerate(node)
            ]
        if isinstance(node, dict):
            return {
                key: finalize(item, f"{path}/{_escape_pointer(key)}")
                for key, item in node.items()
            }
        return node

    return finalize(root, "$")


def _kind_of(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    return "object"


def _numbers_equal(left: int | float, right: int | float, tolerance: float) -> bool:
    if left == right:
        return True
    if tolerance <= 0:
        return False
    try:
        return abs(left - right) <= tolerance
    except OverflowError:
        return False


def diff_json(
    left: Any,
    right: Any,
    ignore_key_order: bool = True,
    numeric_tolerance: float = 0.0,
) -> JsonDiff:
    """Return an ordered structural diff between two JSON values."""
    ignore_order = _validate_bool(ignore_key_order, "ignore_key_order")
    if (
        isinstance(numeric_tolerance, bool)
        or not isinstance(numeric_tolerance, (int, float))
        or not math.isfinite(float(numeric_tolerance))
        or numeric_tolerance < 0
    ):
        raise JsonTransformError(
            "INVALID_TOLERANCE",
            "numeric_tolerance",
            "numeric_tolerance must be a finite non-negative number",
        )
    tolerance = float(numeric_tolerance)
    _require_valid_json(left, "left")
    _require_valid_json(right, "right")
    changes: list[JsonChange] = []

    def record(
        path: str,
        kind: str,
        left_value: Any,
        right_value: Any,
        left_present: bool,
        right_present: bool,
    ) -> None:
        changes.append(
            JsonChange(
                path=path,
                kind=kind,
                left=left_value,
                right=right_value,
                left_present=left_present,
                right_present=right_present,
            )
        )

    def walk(left_value: Any, right_value: Any, path: str) -> None:
        left_kind = _kind_of(left_value)
        right_kind = _kind_of(right_value)
        if left_kind != right_kind:
            record(path, "type_changed", left_value, right_value, True, True)
            return
        if left_kind == "null":
            return
        if left_kind in ("boolean", "string"):
            if left_value != right_value:
                record(path, "changed", left_value, right_value, True, True)
            return
        if left_kind == "number":
            if not _numbers_equal(left_value, right_value, tolerance):
                record(path, "changed", left_value, right_value, True, True)
            return
        if left_kind == "array":
            common = min(len(left_value), len(right_value))
            for index in range(common):
                walk(left_value[index], right_value[index], f"{path}/{index}")
            for index in range(common, len(left_value)):
                record(
                    f"{path}/{index}",
                    "removed",
                    left_value[index],
                    None,
                    True,
                    False,
                )
            for index in range(common, len(right_value)):
                record(
                    f"{path}/{index}",
                    "added",
                    None,
                    right_value[index],
                    False,
                    True,
                )
            return
        left_keys = list(left_value.keys())
        right_keys = list(right_value.keys())
        left_set = set(left_keys)
        right_set = set(right_keys)
        if not ignore_order and left_set == right_set and left_keys != right_keys:
            record(path, "reordered", left_keys, right_keys, True, True)
        for key in sorted(left_set | right_set):
            child_path = f"{path}/{_escape_pointer(key)}"
            if key not in right_set:
                record(child_path, "removed", left_value[key], None, True, False)
            elif key not in left_set:
                record(child_path, "added", None, right_value[key], False, True)
            else:
                walk(left_value[key], right_value[key], child_path)

    walk(left, right, "$")
    return JsonDiff(equal=not changes, changes=tuple(changes))
```

## Tests

### Input

```yaml
value:
  user:
    name: Ada
  tags: [admin, ops]
```

### Expected

```yaml
flattened:
  user.name: Ada
  tags[0]: admin
  tags[1]: ops
```

```python
def _expect_json_error(call, code: str) -> JsonTransformError:
    try:
        call()
    except JsonTransformError as exc:
        assert exc.code == code
        assert isinstance(exc, ValueError)
        assert exc.to_dict()["code"] == code
        return exc
    raise AssertionError(f"expected JsonTransformError {code}")


def test_validate_json_value_valid_and_invalid_types():
    valid_value = {
        "null": None,
        "bool": True,
        "int": 42,
        "float": 3.5,
        "str": "text",
        "list": [1, "two", False],
        "nested": {"ok": [None]},
    }
    report = validate_json_value(valid_value)
    assert report.valid is True and report.issues == ()
    assert report.to_dict() == {"valid": True, "issues": []}
    for bad in (set([1]), (1, 2), b"bytes", object()):
        bad_report = validate_json_value(bad)
        assert not bad_report.valid
        assert bad_report.issues[0].code == "UNSUPPORTED_TYPE"
    non_finite = validate_json_value({"a": [float("nan"), float("inf")]})
    assert [issue.code for issue in non_finite.issues] == [
        "NON_FINITE_NUMBER",
        "NON_FINITE_NUMBER",
    ]
    assert [issue.path for issue in non_finite.issues] == ["$/a/0", "$/a/1"]
    key_report = validate_json_value({1: "x"})
    assert [(i.code, i.path) for i in key_report.issues] == [
        ("INVALID_KEY", "$")
    ]


def test_validate_json_value_cycles_and_depth():
    cycle: list[Any] = []
    cycle.append(cycle)
    cycle_report = validate_json_value(cycle)
    assert not cycle_report.valid
    assert cycle_report.issues[0].code == "CIRCULAR_REFERENCE"
    mapping: dict[str, Any] = {}
    mapping["self"] = mapping
    map_report = validate_json_value(mapping)
    assert map_report.issues[0].code == "CIRCULAR_REFERENCE"
    assert map_report.issues[0].path == "$/self"
    nested = {"a": {"b": {"c": 1}}}
    assert validate_json_value(nested, max_depth=2).valid is False
    assert validate_json_value(nested, max_depth=2).issues[0].code == (
        "MAX_DEPTH_EXCEEDED"
    )
    assert validate_json_value(nested, max_depth=3).valid is True
    assert validate_json_value(1, max_depth=1).valid is True
    for depth in (0, -1, True, "3", 101):
        _expect_json_error(
            lambda value=depth: validate_json_value({}, max_depth=value),
            "INVALID_MAX_DEPTH",
        )
    _expect_json_error(lambda: validate_json_value({}, path=5), "INVALID_PATH")
    assert validate_json_value(1, path="root").issues == ()
    custom = validate_json_value([set()], path="body")
    assert custom.issues[0].path == "body/0"


def test_validate_json_value_reports_are_capped():
    huge = [set() for _ in range(150)]
    report = validate_json_value(huge)
    assert not report.valid
    assert len(report.issues) == 100


def test_flatten_json_core_and_order():
    value = {"user": {"name": "Ada", "roles": ["admin", "ops"]}, "active": True}
    flat = flatten_json(value)
    assert flat == {
        "user.name": "Ada",
        "user.roles[0]": "admin",
        "user.roles[1]": "ops",
        "active": True,
    }
    assert list(flat) == ["user.name", "user.roles[0]", "user.roles[1]", "active"]
    assert flatten_json(42) == {"": 42}
    assert flatten_json([{"a": 1}, {"b": 2}]) == {"[0].a": 1, "[1].b": 2}
    assert flatten_json([[1], [2, 3]]) == {"[0][0]": 1, "[1][0]": 2, "[1][1]": 3}
    assert flatten_json({"a": [], "b": {}}) == {}
    assert flatten_json({"a": [], "b": {}}, keep_empty=True) == {"a": [], "b": {}}
    assert flatten_json([], keep_empty=True) == {"": []}
    assert flatten_json({}, keep_empty=True) == {"": {}}


def test_flatten_json_escaping_separator_and_depth():
    tricky = {"a.b": 1, "x[0]": 2, "c\\d": 3, "": 4}
    flat = flatten_json(tricky)
    assert flat == {
        r"a\.b": 1,
        r"x\[0\]": 2,
        r"c\\d": 3,
        r"\0": 4,
    }
    assert unflatten_json(flat) == tricky
    custom = flatten_json({"a": {"b": [1]}, "k/v": 2}, separator="/")
    assert custom == {"a/b[0]": 1, r"k\/v": 2}
    assert unflatten_json(custom, separator="/") == {"a": {"b": [1]}, "k/v": 2}
    _expect_json_error(
        lambda: flatten_json({"a": {"b": 1}}, max_depth=1), "MAX_DEPTH_EXCEEDED"
    )
    assert flatten_json({"a": {"b": 1}}, max_depth=2) == {"a.b": 1}
    for separator in ("", "..", "a", "[", "]", "\\", " ", "\t"):
        _expect_json_error(
            lambda value=separator: flatten_json({}, separator=value),
            "INVALID_SEPARATOR",
        )
    for depth in (0, True, "2"):
        _expect_json_error(
            lambda value=depth: flatten_json({}, max_depth=value),
            "INVALID_MAX_DEPTH",
        )
    _expect_json_error(
        lambda: flatten_json({}, keep_empty=1), "INVALID_BOOLEAN"
    )
    _expect_json_error(lambda: flatten_json({"a": float("nan")}), "NON_FINITE_NUMBER")
    _expect_json_error(lambda: flatten_json({"a": set()}), "UNSUPPORTED_TYPE")


def test_unflatten_json_structure_and_errors():
    assert unflatten_json({}) == {}
    assert unflatten_json({"": 7}) == 7
    assert unflatten_json({"[0]": "a", "[1]": "b"}) == ["a", "b"]
    assert unflatten_json({"[0][0]": 1, "[0][1]": 2}) == [[1, 2]]
    assert unflatten_json({r"\0": 1}) == {"": 1}
    assert unflatten_json({"a[0]": 1, "a[1]": 2, "b.c": 3}) == {
        "a": [1, 2],
        "b": {"c": 3},
    }
    assert unflatten_json({"b.c": 3, "a[1]": 2, "a[0]": 1}) == {
        "b": {"c": 3},
        "a": [1, 2],
    }
    _expect_json_error(lambda: unflatten_json([1]), "INVALID_FLAT")
    _expect_json_error(lambda: unflatten_json(None), "INVALID_FLAT")
    _expect_json_error(lambda: unflatten_json({1: "x"}), "INVALID_PATH")
    for bad_path in (
        ".a",
        "a.",
        "a..b",
        "a[",
        "a[x]",
        "a[-1]",
        "a[01]",
        "a]",
        r"a\x",
        r"a\0b",
        "a.[0]",
    ):
        _expect_json_error(
            lambda value=bad_path: unflatten_json({value: 1}), "INVALID_PATH"
        )
    for conflict in (
        {"a": 1, "a.b": 2},
        {"a.b": 2, "a": 1},
        {"a": [], "a[0]": 1},
        {"a": 1, "[0]": 2},
        {"": 1, "a": 2},
    ):
        _expect_json_error(
            lambda value=conflict: unflatten_json(value), "PATH_CONFLICT"
        )
    _expect_json_error(lambda: unflatten_json({"a[1]": 1}), "INDEX_GAP")
    _expect_json_error(lambda: unflatten_json({"[1]": 1}), "INDEX_GAP")
    _expect_json_error(lambda: unflatten_json({"a": float("inf")}), "NON_FINITE_NUMBER")
    _expect_json_error(
        lambda: unflatten_json({"a": 1}, separator="["), "INVALID_SEPARATOR"
    )


def test_flatten_unflatten_roundtrips():
    values = [
        42,
        "text",
        None,
        True,
        [1, 2, 3],
        {"": {"dot.key": [{"x": 1}, {}, []]}, "a/b": "slash"},
        {"deep": [[[{"k[0]": "v"}]]], "empty_obj": {}, "empty_arr": []},
        {"unicode": "日本語", "quote": 'a "b"', "newline": "a\nb"},
    ]
    for value in values:
        flat = flatten_json(value, keep_empty=True)
        assert unflatten_json(flat) == value
        custom = flatten_json(value, separator="/", keep_empty=True)
        assert unflatten_json(custom, separator="/") == value
    with_empties = {"a": {}, "b": [], "c": [{"d": {}}]}
    assert unflatten_json(flatten_json(with_empties, keep_empty=True)) == with_empties


def test_diff_json_equal_types_and_tolerance():
    left = {"a": 1, "b": [1, 2, {"c": True}], "d": None}
    right = {"d": None, "b": [1, 2, {"c": True}], "a": 1.0}
    diff = diff_json(left, right)
    assert diff.equal is True and diff.changes == ()
    assert diff.counts() == {
        "added": 0,
        "removed": 0,
        "changed": 0,
        "type_changed": 0,
        "reordered": 0,
    }
    assert diff.to_dict() == {
        "equal": True,
        "changes": [],
        "counts": {
            "added": 0,
            "removed": 0,
            "changed": 0,
            "type_changed": 0,
            "reordered": 0,
        },
    }
    assert diff_json(1.0, 1.05, numeric_tolerance=0.1).equal is True
    assert diff_json(1.0, 1.05, numeric_tolerance=0.01).equal is False
    assert diff_json(1.0, 1.05).equal is False
    assert diff_json(10**30, 10**30 + 5, numeric_tolerance=10).equal is True
    assert diff_json(0, -0.0).equal is True
    type_pairs = [
        (1, "1"),
        (True, 1),
        (None, False),
        ([], {}),
        ({"a": 1}, [1]),
        ("x", 1.0),
    ]
    for left_value, right_value in type_pairs:
        result = diff_json(left_value, right_value)
        assert result.equal is False
        assert len(result.changes) == 1
        assert result.changes[0].kind == "type_changed"
        assert result.changes[0].path == "$"
    for tolerance in (-0.1, True, "0.1", float("nan"), float("inf")):
        _expect_json_error(
            lambda value=tolerance: diff_json(1, 2, numeric_tolerance=value),
            "INVALID_TOLERANCE",
        )
    _expect_json_error(
        lambda: diff_json({}, {}, ignore_key_order="yes"), "INVALID_BOOLEAN"
    )
    _expect_json_error(lambda: diff_json(set(), {}), "UNSUPPORTED_TYPE")
    _expect_json_error(lambda: diff_json(1, float("nan")), "NON_FINITE_NUMBER")


def test_diff_json_structural_changes_and_ordering():
    left = {"a": 1, "b": "x", "c": [1, 2, 3], "gone": True}
    right = {"a": 1.0, "b": "y", "c": [1, 2], "d": None, "new": [1]}
    diff = diff_json(left, right)
    assert diff.equal is False
    assert [(c.path, c.kind) for c in diff.changes] == [
        ("$/b", "changed"),
        ("$/c/2", "removed"),
        ("$/d", "added"),
        ("$/gone", "removed"),
        ("$/new", "added"),
    ]
    by_path = {change.path: change for change in diff.changes}
    assert by_path["$/c/2"].left == 3 and by_path["$/c/2"].right is None
    assert by_path["$/c/2"].left_present is True
    assert by_path["$/c/2"].right_present is False
    assert by_path["$/d"].right is None and by_path["$/d"].right_present is True
    assert by_path["$/d"].left is None and by_path["$/d"].left_present is False
    assert diff.counts() == {
        "added": 2,
        "removed": 2,
        "changed": 1,
        "type_changed": 0,
        "reordered": 0,
    }
    assert [c.to_dict()["path"] for c in diff.changes] == [
        "$/b",
        "$/c/2",
        "$/d",
        "$/gone",
        "$/new",
    ]


def test_diff_json_key_order_and_pointer_escaping():
    left = {"a/b": 1, "t~x": 2}
    right = {"t~x": 2, "a/b": 1}
    assert diff_json(left, right).equal is True
    reordered = diff_json(left, right, ignore_key_order=False)
    assert reordered.equal is False
    assert len(reordered.changes) == 1
    change = reordered.changes[0]
    assert change.kind == "reordered"
    assert change.path == "$"
    assert change.left == ["a/b", "t~x"] and change.right == ["t~x", "a/b"]
    assert reordered.counts()["reordered"] == 1
    changed = diff_json({"a/b": 1, "t~x": 2}, {"a/b": 2, "t~x": 2})
    assert [c.path for c in changed.changes] == ["$/a~1b"]
    changed_tilde = diff_json({"t~x": 2}, {"t~x": 3})
    assert [c.path for c in changed_tilde.changes] == ["$/t~0x"]
    nested = diff_json({"outer": {"a": 1, "b": 2}}, {"outer": {"b": 2, "a": 1}})
    assert nested.equal is True
    nested_ordered = diff_json(
        {"outer": {"a": 1, "b": 2}},
        {"outer": {"b": 2, "a": 1}},
        ignore_key_order=False,
    )
    assert [(c.path, c.kind) for c in nested_ordered.changes] == [
        ("$/outer", "reordered")
    ]


def test_error_serialization_and_immutability():
    error = _expect_json_error(
        lambda: flatten_json(None, separator="["), "INVALID_SEPARATOR"
    )
    assert error.to_dict() == {
        "code": "INVALID_SEPARATOR",
        "field": "separator",
        "message": error.message,
    }
    assert str(error) == error.message
    original = {"a": [1, {"b": {}}]}
    snapshot = {"a": [1, {"b": {}}]}
    flat = flatten_json(original, keep_empty=True)
    flat["extra"] = "ignored"
    assert original == snapshot
    reconstructed = unflatten_json(flatten_json(original, keep_empty=True))
    assert reconstructed == original
    issue = JsonIssue(path="$/a", code="X", message="msg")
    assert issue.to_dict() == {"path": "$/a", "code": "X", "message": "msg"}
```

## Examples

### Validate and Flatten a Document

```python
document = {
    "user": {"name": "Ada", "roles": ["admin", "ops"]},
    "active": True,
    "preferences": {"theme": "dark"},
}
print("valid:", validate_json_value(document).to_dict())
flat = flatten_json(document)
for path, value in flat.items():
    print(path, "->", value)
```

### Round Trip With Tricky Keys

```python
payload = {"a.b": 1, "x[0]": 2, "c\\d": 3, "": {"nested": [True, None]}}
flat = flatten_json(payload, keep_empty=True)
print("flat:", flat)
print("equal:", unflatten_json(flat) == payload)
custom = flatten_json(payload, separator="/", keep_empty=True)
print("custom equal:", unflatten_json(custom, separator="/") == payload)
```

### Structural Diff

```python
before = {"id": 1, "tags": ["a", "b"], "score": 1.0, "old": True}
after = {"id": 1, "tags": ["a"], "score": 1.04, "new": [1]}
diff = diff_json(before, after, numeric_tolerance=0.05)
print("equal:", diff.equal, "counts:", diff.counts())
for change in diff.changes:
    print(change.path, change.kind, change.left, change.right)
```

### Detect Key Reordering and Invalid Values

```python
ordered = diff_json({"a": 1, "b": 2}, {"b": 2, "a": 1}, ignore_key_order=False)
print("reordered:", [(c.path, c.kind) for c in ordered.changes])
report = validate_json_value({"bad": [float("nan")], "key": {1: "x"}})
print("valid:", report.valid)
for issue in report.issues:
    print(issue.path, issue.code, issue.message)
```

### Structured Error Handling

```python
try:
    unflatten_json({"a": 1, "a.b": 2})
except JsonTransformError as error:
    print("code:", error.code)
    print("diagnostic:", error.to_dict())
```

## Conformance

This module conforms to the MAM module contract and the following invariants:

- Frontmatter declares `example-json-transform`, `JSON Transform Module`,
  version `2.0.0`, type `module`, MIT license, Python `>=3.12`, no
  dependencies, capabilities `flatten_json`, `unflatten_json`, `diff_json`,
  and `validate_json_value`, and filesystem read permission.
- Python 3.12 standard library only (`math`, `dataclasses`, `typing`), offline,
  deterministic, and free of filesystem or network I/O.
- Validation accepts exactly None, bool, int, finite float, str, list, and
  dict with string keys; all other values produce structured issues.
- Flattening and unflattening are exact inverses for every valid JSON value
  when `keep_empty=True`, including keys containing separators, brackets,
  backslashes, empty strings, and unicode text.
- Separator validation prevents ambiguous path encodings; list indices are
  canonical non-negative integers and contiguous from zero on unflatten.
- Diff traversal is deterministic: sorted object keys, ascending list indices,
  and stable change ordering with present flags that distinguish missing from
  null.
- Every error path raises `JsonTransformError` with `code`, `field`,
  `message`, and `to_dict()`, and every capability has runnable assertions.

## Failure Modes

| Condition | Code | Behavior |
|-----------|------|----------|
| Value contains tuple, set, bytes, or object | `UNSUPPORTED_TYPE` | Report issue or raise from transform |
| Value contains NaN or infinity | `NON_FINITE_NUMBER` | Report issue or raise from transform |
| Object key is not a string | `INVALID_KEY` | Report issue at containing object path |
| Circular list or dictionary reference | `CIRCULAR_REFERENCE` | Report issue without recursing |
| Container nesting exceeds `max_depth` | `MAX_DEPTH_EXCEEDED` | Report issue or raise before deeper walk |
| Invalid `max_depth` argument | `INVALID_MAX_DEPTH` | Raise with field `max_depth` |
| Invalid separator character | `INVALID_SEPARATOR` | Raise with field `separator` |
| Non-boolean `keep_empty` or `ignore_key_order` | `INVALID_BOOLEAN` | Raise with offending field |
| Flattened input is not a dictionary | `INVALID_FLAT` | Raise from `unflatten_json` |
| Path syntax is malformed | `INVALID_PATH` | Raise with field `path` or `flat` |
| Conflicting container and leaf paths | `PATH_CONFLICT` | Raise before constructing invalid tree |
| List indices skip a slot | `INDEX_GAP` | Raise after insertion during finalize |
| Negative, boolean, NaN, infinite, or string tolerance | `INVALID_TOLERANCE` | Raise with field `numeric_tolerance` |
| Values differ in type | `type_changed` change | Record both values with present flags |
| Object keys differ only in order | `reordered` change | Emitted only when `ignore_key_order=False` |

## Quick Reference

```text
validate_json_value(value, max_depth=64, path="$")
    -> JsonValidationReport(valid, issues)
    issue fields: path, code, message

flatten_json(value, separator=".", max_depth=64, keep_empty=False)
    -> dict[path, leaf]
    scalar root -> {"": value}
    empty key -> "\\0"; separator -> "\\<sep>"; brackets -> "\\[" "\\]"
    array index -> "[0]", nested -> "items[0].name"

unflatten_json(flat, separator=".") -> value

diff_json(left, right, ignore_key_order=True, numeric_tolerance=0.0)
    -> JsonDiff(equal, changes)
    change fields: path, kind, left, right, left_present, right_present
    kinds: added, removed, changed, type_changed, reordered
```

- Limits: `DEFAULT_MAX_DEPTH = 64`, `MAX_DEPTH_LIMIT = 100`,
  `MAX_ISSUES = 100`.
- Error codes: `INVALID_SEPARATOR`, `INVALID_MAX_DEPTH`, `INVALID_BOOLEAN`,
  `INVALID_PATH`, `INVALID_FLAT`, `PATH_CONFLICT`, `INDEX_GAP`,
  `INVALID_TOLERANCE`, plus validation issue codes.

## Related Modules

- [Text Statistics](./module.mam) — deterministic text metrics.
- [CSV Parser Module](./csv-parser.mam) — delimited table parsing and
  rendering.
- [Date and Duration Module](./date-utils.mam) — ISO date operations and
  business-day counting.
- [Numeric Statistics Module](./stats-utils.mam) — descriptive statistics over
  numeric samples.
- [Module Template](../../../templates/module/) — starter template for the
  `module` type.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Module Example README](../README.md)
- Python standard library documentation for `math`, `dataclasses`, and `json`
- RFC 6901 JavaScript Object Notation (JSON) Pointer
- RFC 8259 The JavaScript Object Notation (JSON) Data Interchange Format
