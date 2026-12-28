---
# MAM Metadata
id: configuration
name: Configuration
version: 2.0.0
type: module

author: MAM Team

description: >
  Production-oriented layered configuration system for MAM modules: deep
  merging with deterministic layer precedence, list merge policies, recursive
  normalization, immutable input handling, typed schema validation, schema
  defaults, unknown-key diagnostics, and structured error reporting without
  filesystem writes or network access.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - core
  - configuration

dependencies: []

capabilities:
  - load
  - merge
  - validate

permissions:
  filesystem:
    - read
---

# Configuration

## Purpose

This module demonstrates the Configuration core of a MAM module as a complete,
production-oriented configuration layer. It loads one or more in-memory
mapping layers, deep merges them with deterministic precedence, normalizes
keys and values, applies schema defaults, and validates typed fields with
structured diagnostics.

The public capability functions preserve the original names `load`, `merge`,
and `validate`. Existing simple usage remains concise: `load(base)` returns an
independent copy of `base`, `merge(base, overrides)` merges mappings
recursively, and `validate(config)` reports issues using the default schema.
The implementation adds nested mapping merge, list policies (`replace`,
`append`, `prepend`, `unique`), schema field specifications, unknown-key
policies (`ignore`, `warn`, `error`), typed diagnostics, and immutable input
handling.

Every operation is deterministic, stdlib-only, and side-effect free. Inputs
are never mutated, returned values never alias caller-owned dictionaries or
lists, validation never raises for malformed configuration values, and
invalid layers, keys, schemas, or policies raise `ConfigError` with stable
codes and structured diagnostics.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| layers | list | No | `[]` | Ordered mapping layers passed to `load`; later layers override earlier ones |
| base | dict | Yes | - | Base configuration mapping passed to `load`, `merge`, or `deep_merge` |
| overrides | dict | No | `{}` | Override mapping applied over `base`; `null` behaves like an empty mapping |
| config | any | Yes | - | Candidate configuration passed to `validate`, `normalize`, or `apply_defaults` |
| schema | dict | No | `DEFAULT_SCHEMA` | Mapping of field names to `FieldSpec` objects for validation and defaults |
| required | list | No | `["name", "timeout"]` | Legacy required-key list used when `schema` is omitted |
| list_policy | string | No | `replace` | One of `replace`, `append`, `prepend`, or `unique` for list merge conflicts |
| on_unknown | string | No | `ignore` | One of `ignore`, `warn`, or `error` for keys absent from the schema |
| trim_strings | bool | No | `true` | Strip leading and trailing whitespace from string values during normalization |
| lowercase_keys | bool | No | `false` | Trim and lowercase mapping keys during normalization; collisions raise `DUPLICATE_KEY` |
| drop_none | bool | No | `false` | Remove mapping entries whose value is `None` during normalization |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| config | dict | Freshly cloned, merged, normalized, and optionally defaulted configuration |
| issues | list | Ordered `ConfigIssue` diagnostics returned by `validate`; empty when valid |
| report | object | `ConfigIssue` or `ConfigError` serialized with `as_dict()` as `{code, path, message, severity}` |
| errors | object | `ConfigError` subclasses carrying stable `code`, `path`, `message`, `issues`, and `as_dict()` |

`ConfigIssue` diagnostics use severity `error` for validation failures and
`warning` for unknown keys under the `warn` policy. Each issue includes the
dotted path to the offending value (for example `server.port` or
`retry.delays[2]`). `validate` always returns a list; `load` and `merge` raise
`ConfigError` for invalid structural input or policy names, and `load` raises
`CONFIGURATION_INVALID` when validation produces errors.

## Capabilities

### load

Load one or more mapping layers in order, deep merge them with later-layer
precedence, normalize the result, optionally apply schema defaults, and
validate against a schema when supplied. Returns an independent dictionary.

### merge

Deep merge two mapping layers with deterministic recursive precedence,
configurable list policy, and immutable input handling. `merge(base, None)`
returns a cloned copy of `base`.

### validate

Validate any candidate configuration against a schema or legacy required-key
list. Returns an ordered list of `ConfigIssue` diagnostics and never raises for
malformed configuration values, bad unknown-key policies, or invalid schemas.

## Rules

- Later layers always win over earlier layers; nested mappings merge
  recursively and list conflicts follow the selected `list_policy`.
- List policies are deterministic: `replace` keeps only override items,
  `append` keeps base then override, `prepend` keeps override then base, and
  `unique` keeps first occurrences from base then override.
- Configuration mappings must use non-empty string keys; invalid keys raise
  `ConfigError` with code `INVALID_KEY`.
- `load`, `merge`, `deep_merge`, `normalize`, and `apply_defaults` never mutate
  caller-owned mappings, lists, or tuples, and returned structures never alias
  input containers.
- `merge` and `load` reject non-mapping layers with `INVALID_LAYER`, invalid
  list policies with `INVALID_LIST_POLICY`, and invalid unknown-key policies
  with `INVALID_UNKNOWN_POLICY`.
- `validate` never raises for malformed configuration: non-mapping input yields
  an `INVALID_TYPE` issue, invalid schemas yield `INVALID_SCHEMA`, and invalid
  `on_unknown` values yield `INVALID_UNKNOWN_POLICY`.
- Schema types are `any`, `string`, `integer`, `number`, `boolean`, `mapping`,
  `list`, and `null`. Booleans are never accepted as integers or numbers, and
  non-finite numbers are rejected as `INVALID_TYPE`.
- Required fields missing from a mapping yield `MISSING_REQUIRED`. Present
  fields are checked for type, choices, numeric bounds, length bounds, list
  items, and nested mapping fields using dotted paths.
- Unknown keys are preserved in `load` output. The policy controls diagnostics
  only: `ignore` emits nothing, `warn` emits `UNKNOWN_KEY` with severity
  `warning`, and `error` emits `UNKNOWN_KEY` with severity `error`.
- `load` normalizes each layer before merging so normalized keys can override
  earlier layers, applies schema defaults before validation, and raises
  `CONFIGURATION_INVALID` carrying all issues when any error-severity issue is
  present; warnings alone do not raise.
- `normalize` with `lowercase_keys=true` trims and lowercases keys and raises
  `DUPLICATE_KEY` if two keys collapse to the same normalized name.
- The module uses only the Python 3.12 standard library, performs no disk or
  network I/O, reads no environment variables, and contains no secrets.

## Workflow

```mermaid
flowchart TD
    A[Defaults and override layers] --> B{All layers mappings}
    B -->|no| C[Raise ConfigError INVALID_LAYER]
    B -->|yes| D[Normalize each layer on a fresh clone]
    D --> E[Merge layers left to right]
    E --> F[Merge nested mappings and resolve list_policy]
    F --> G[Build independent merged configuration]
    G --> H{Schema supplied}
    H -->|no| I[Return independent configuration]
    H -->|yes| J[Apply schema defaults]
    J --> K[Validate types, choices, bounds, required keys, unknowns]
    K --> L{Any error severity issue}
    L -->|yes| M[Raise ConfigError CONFIGURATION_INVALID with issues]
    L -->|no| I
    N[Direct validate call] --> K
```

## Python

```python
"""Layered configuration loading, deep merging, normalization, and validation."""
from __future__ import annotations

import copy
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

UNSET = object()
DEFAULT_REQUIRED = ("name", "timeout")
VALID_LIST_POLICIES = ("replace", "append", "prepend", "unique")
VALID_UNKNOWN_POLICIES = ("ignore", "warn", "error")
VALID_TYPES = ("any", "string", "integer", "number", "boolean", "mapping", "list", "null")
REQUIRED = list(DEFAULT_REQUIRED)


@dataclass(frozen=True)
class ConfigIssue:
    """Structured configuration diagnostic with a stable code and dotted path."""

    code: str
    path: str
    message: str
    severity: str = "error"

    def as_dict(self) -> dict[str, str]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "path": self.path,
            "message": self.message,
            "severity": self.severity,
        }


class ConfigError(ValueError):
    """Base configuration error carrying a code, path, and attached issues."""

    def __init__(
        self,
        code: str,
        message: str,
        *,
        path: str = "",
        issues: Sequence[ConfigIssue] = (),
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.path = path
        self.issues = tuple(issues)

    def as_dict(self) -> dict[str, Any]:
        """Serialize the error and all attached diagnostics."""
        return {
            "code": self.code,
            "message": self.message,
            "path": self.path,
            "severity": "error",
            "issues": [issue.as_dict() for issue in self.issues],
        }


@dataclass(frozen=True)
class FieldSpec:
    """Declarative validation rule for one configuration field."""

    type: str = "any"
    required: bool = False
    default: Any = UNSET
    choices: tuple[Any, ...] | None = None
    minimum: float | None = None
    maximum: float | None = None
    min_length: int | None = None
    max_length: int | None = None
    items: "FieldSpec | None" = None
    fields: Mapping[str, "FieldSpec"] | None = None
    nullable: bool = False

    def __post_init__(self) -> None:
        if self.type not in VALID_TYPES:
            raise ConfigError(
                "INVALID_SCHEMA",
                f"unsupported field type: {self.type!r}",
                path="schema",
            )
        if self.choices is not None and not isinstance(self.choices, tuple):
            object.__setattr__(self, "choices", tuple(self.choices))


DEFAULT_SCHEMA: dict[str, FieldSpec] = {
    "name": FieldSpec(type="string", required=True, min_length=1),
    "timeout": FieldSpec(type="number", required=True, minimum=0),
}


def _join(path: str, key: str) -> str:
    return f"{path}.{key}" if path else key


def _clone(value: Any, *, path: str = "") -> Any:
    """Return an independent deep copy while validating string mapping keys."""
    if isinstance(value, Mapping):
        result: dict[str, Any] = {}
        for key, item in value.items():
            key_path = _join(path, str(key))
            if not isinstance(key, str) or not key:
                raise ConfigError(
                    "INVALID_KEY",
                    f"configuration keys must be non-empty strings, got {key!r}",
                    path=key_path,
                )
            result[key] = _clone(item, path=_join(path, key))
        return result
    if isinstance(value, (list, tuple)):
        return [_clone(item, path=f"{path}[{index}]") for index, item in enumerate(value)]
    return copy.deepcopy(value)


def _validate_list_policy(list_policy: Any) -> None:
    if list_policy not in VALID_LIST_POLICIES:
        raise ConfigError(
            "INVALID_LIST_POLICY",
            f"list_policy must be one of {', '.join(VALID_LIST_POLICIES)}",
            path="list_policy",
        )


def _validate_unknown_policy(on_unknown: Any, *, path: str = "on_unknown") -> None:
    if on_unknown not in VALID_UNKNOWN_POLICIES:
        raise ConfigError(
            "INVALID_UNKNOWN_POLICY",
            f"on_unknown must be one of {', '.join(VALID_UNKNOWN_POLICIES)}",
            path=path,
        )


def _merge_lists(
    base: list[Any],
    overrides: Any,
    *,
    list_policy: str,
    path: str,
) -> list[Any]:
    right = _clone(overrides, path=path)
    if not isinstance(right, list):
        return right
    if list_policy == "replace":
        return right
    if list_policy == "append":
        return base + right
    if list_policy == "prepend":
        return right + base
    unique: list[Any] = []
    for item in base + right:
        if item not in unique:
            unique.append(item)
    return unique


def _merge_mappings(
    base: Mapping[str, Any],
    overrides: Mapping[str, Any],
    *,
    list_policy: str,
    path: str,
) -> dict[str, Any]:
    result = _clone(base, path=path)
    if not isinstance(result, dict):
        result = {}
    for key, value in overrides.items():
        key_path = _join(path, str(key))
        if not isinstance(key, str) or not key:
            raise ConfigError(
                "INVALID_KEY",
                f"configuration keys must be non-empty strings, got {key!r}",
                path=key_path,
            )
        if (
            key in result
            and isinstance(result[key], Mapping)
            and isinstance(value, Mapping)
        ):
            result[key] = _merge_mappings(
                result[key],
                value,
                list_policy=list_policy,
                path=_join(path, key),
            )
        elif key in result and isinstance(result[key], list) and isinstance(value, (list, tuple)):
            result[key] = _merge_lists(
                result[key],
                value,
                list_policy=list_policy,
                path=_join(path, key),
            )
        else:
            result[key] = _clone(value, path=_join(path, key))
    return result


def deep_merge(
    base: Mapping[str, Any],
    overrides: Mapping[str, Any],
    *,
    list_policy: str = "replace",
) -> dict[str, Any]:
    """Recursively merge two mappings without mutating either input."""
    _validate_list_policy(list_policy)
    if not isinstance(base, Mapping):
        raise ConfigError("INVALID_LAYER", "base configuration must be a mapping", path="base")
    if not isinstance(overrides, Mapping):
        raise ConfigError(
            "INVALID_LAYER",
            "override configuration must be a mapping",
            path="overrides",
        )
    return _merge_mappings(base, overrides, list_policy=list_policy, path="")


def merge(
    base: Mapping[str, Any],
    overrides: Mapping[str, Any] | None = None,
    *,
    list_policy: str = "replace",
) -> dict[str, Any]:
    """Capability function: merge overrides over base with deterministic precedence."""
    return deep_merge(base, {} if overrides is None else overrides, list_policy=list_policy)


def _normalize_value(
    value: Any,
    *,
    trim_strings: bool,
    lowercase_keys: bool,
    drop_none: bool,
    path: str,
) -> Any:
    if isinstance(value, Mapping):
        return _normalize_mapping(
            value,
            trim_strings=trim_strings,
            lowercase_keys=lowercase_keys,
            drop_none=drop_none,
            path=path,
        )
    if isinstance(value, (list, tuple)):
        return [
            _normalize_value(
                item,
                trim_strings=trim_strings,
                lowercase_keys=lowercase_keys,
                drop_none=drop_none,
                path=f"{path}[{index}]",
            )
            for index, item in enumerate(value)
        ]
    if isinstance(value, str):
        return value.strip() if trim_strings else value
    return copy.deepcopy(value)


def _normalize_mapping(
    mapping: Mapping[str, Any],
    *,
    trim_strings: bool,
    lowercase_keys: bool,
    drop_none: bool,
    path: str,
) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for raw_key, value in mapping.items():
        if not isinstance(raw_key, str) or not raw_key.strip():
            raise ConfigError(
                "INVALID_KEY",
                f"configuration keys must be non-empty strings, got {raw_key!r}",
                path=_join(path, str(raw_key)),
            )
        key = raw_key.strip().lower() if lowercase_keys else raw_key
        key_path = _join(path, key)
        if key in result:
            raise ConfigError(
                "DUPLICATE_KEY",
                f"duplicate key after normalization: {key_path}",
                path=key_path,
            )
        if drop_none and value is None:
            continue
        result[key] = _normalize_value(
            value,
            trim_strings=trim_strings,
            lowercase_keys=lowercase_keys,
            drop_none=drop_none,
            path=key_path,
        )
    return result


def normalize(
    config: Mapping[str, Any],
    *,
    trim_strings: bool = True,
    lowercase_keys: bool = False,
    drop_none: bool = False,
) -> dict[str, Any]:
    """Return a normalized deep clone without mutating the input mapping."""
    if not isinstance(config, Mapping):
        raise ConfigError("INVALID_LAYER", "configuration must be a mapping", path="")
    return _normalize_mapping(
        config,
        trim_strings=trim_strings,
        lowercase_keys=lowercase_keys,
        drop_none=drop_none,
        path="",
    )


def _apply_defaults_to_mapping(
    data: dict[str, Any],
    schema: Mapping[str, FieldSpec],
    *,
    path: str,
) -> None:
    for key, spec in schema.items():
        key_path = _join(path, key)
        if key not in data and spec.default is not UNSET:
            data[key] = _clone(spec.default, path=key_path)
        elif key in data and spec.fields is not None and isinstance(data[key], Mapping):
            nested = data[key]
            if isinstance(nested, dict):
                _apply_defaults_to_mapping(nested, spec.fields, path=key_path)


def apply_defaults(
    config: Mapping[str, Any],
    schema: Mapping[str, FieldSpec],
) -> dict[str, Any]:
    """Return a cloned configuration with missing schema defaults filled in."""
    if not isinstance(config, Mapping):
        raise ConfigError("INVALID_LAYER", "configuration must be a mapping", path="")
    if not isinstance(schema, Mapping):
        raise ConfigError("INVALID_SCHEMA", "schema must be a mapping", path="schema")
    data = _clone(config, path="")
    if isinstance(data, dict):
        _apply_defaults_to_mapping(data, schema, path="")
    return data


def _matches_type(value: Any, expected: str) -> bool:
    if expected == "any":
        return True
    if expected == "string":
        return isinstance(value, str)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(float(value))
        )
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "mapping":
        return isinstance(value, Mapping)
    if expected == "list":
        return isinstance(value, list)
    if expected == "null":
        return value is None
    return False


def _type_name(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, Mapping):
        return "mapping"
    if isinstance(value, (list, tuple)):
        return "list"
    return type(value).__name__


def _validate_value(
    value: Any,
    spec: FieldSpec,
    *,
    path: str,
    issues: list[ConfigIssue],
    on_unknown: str,
) -> None:
    if value is None:
        if spec.nullable or spec.type in ("any", "null"):
            return
        issues.append(
            ConfigIssue("INVALID_TYPE", path, f"expected {spec.type}, got null")
        )
        return
    if not _matches_type(value, spec.type):
        issues.append(
            ConfigIssue(
                "INVALID_TYPE",
                path,
                f"expected {spec.type}, got {_type_name(value)}",
            )
        )
        return
    if spec.choices is not None and value not in spec.choices:
        choices = ", ".join(repr(choice) for choice in spec.choices)
        issues.append(
            ConfigIssue("INVALID_CHOICE", path, f"value must be one of: {choices}")
        )
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if spec.minimum is not None and value < spec.minimum:
            issues.append(
                ConfigIssue(
                    "OUT_OF_RANGE",
                    path,
                    f"value {value!r} is below minimum {spec.minimum!r}",
                )
            )
        if spec.maximum is not None and value > spec.maximum:
            issues.append(
                ConfigIssue(
                    "OUT_OF_RANGE",
                    path,
                    f"value {value!r} is above maximum {spec.maximum!r}",
                )
            )
    if isinstance(value, (str, list, tuple)):
        if spec.min_length is not None and len(value) < spec.min_length:
            issues.append(
                ConfigIssue(
                    "INVALID_LENGTH",
                    path,
                    f"length {len(value)} is below minimum {spec.min_length}",
                )
            )
        if spec.max_length is not None and len(value) > spec.max_length:
            issues.append(
                ConfigIssue(
                    "INVALID_LENGTH",
                    path,
                    f"length {len(value)} exceeds maximum {spec.max_length}",
                )
            )
    if spec.type == "list" and spec.items is not None and isinstance(value, list):
        for index, item in enumerate(value):
            _validate_value(
                item,
                spec.items,
                path=f"{path}[{index}]",
                issues=issues,
                on_unknown=on_unknown,
            )
    if spec.fields is not None:
        if not isinstance(value, Mapping):
            if spec.type != "mapping":
                issues.append(
                    ConfigIssue("INVALID_TYPE", path, "expected mapping for nested schema")
                )
        else:
            _validate_mapping(
                value,
                spec.fields,
                path=path,
                issues=issues,
                on_unknown=on_unknown,
            )


def _validate_mapping(
    data: Mapping[str, Any],
    schema: Mapping[str, FieldSpec],
    *,
    path: str,
    issues: list[ConfigIssue],
    on_unknown: str,
) -> None:
    for key, spec in schema.items():
        if not isinstance(key, str) or not key or not isinstance(spec, FieldSpec):
            issues.append(
                ConfigIssue(
                    "INVALID_SCHEMA",
                    _join(path, str(key)),
                    "schema entries must map non-empty string keys to FieldSpec objects",
                )
            )
            continue
        key_path = _join(path, key)
        if key not in data:
            if spec.required:
                issues.append(
                    ConfigIssue(
                        "MISSING_REQUIRED",
                        key_path,
                        f"missing required key: {key_path}",
                    )
                )
            continue
        _validate_value(
            data[key],
            spec,
            path=key_path,
            issues=issues,
            on_unknown=on_unknown,
        )
    if on_unknown != "ignore":
        for key in data:
            if key not in schema:
                key_path = _join(path, str(key))
                issues.append(
                    ConfigIssue(
                        "UNKNOWN_KEY",
                        key_path,
                        f"unknown key: {key_path}",
                        severity="warning" if on_unknown == "warn" else "error",
                    )
                )


def validate(
    config: Any,
    schema: Mapping[str, FieldSpec] | None = None,
    *,
    required: Sequence[str] | None = None,
    on_unknown: str = "ignore",
) -> list[ConfigIssue]:
    """Capability function: validate configuration and return ordered issues."""
    if on_unknown not in VALID_UNKNOWN_POLICIES:
        return [
            ConfigIssue(
                "INVALID_UNKNOWN_POLICY",
                "on_unknown",
                f"on_unknown must be one of {', '.join(VALID_UNKNOWN_POLICIES)}",
            )
        ]
    if schema is None:
        keys = DEFAULT_REQUIRED if required is None else tuple(required)
        resolved: Mapping[str, FieldSpec] = {
            key: FieldSpec(type="any", required=True) for key in keys
        }
    elif isinstance(schema, Mapping):
        resolved = schema
    else:
        return [ConfigIssue("INVALID_SCHEMA", "", "schema must be a mapping")]
    if not isinstance(config, Mapping):
        return [
            ConfigIssue(
                "INVALID_TYPE",
                "",
                f"configuration must be a mapping, got {_type_name(config)}",
            )
        ]
    issues: list[ConfigIssue] = []
    _validate_mapping(
        config,
        resolved,
        path="",
        issues=issues,
        on_unknown=on_unknown,
    )
    return issues


def load(
    *layers: Mapping[str, Any],
    schema: Mapping[str, FieldSpec] | None = None,
    list_policy: str = "replace",
    on_unknown: str = "ignore",
    trim_strings: bool = True,
    lowercase_keys: bool = False,
    drop_none: bool = False,
) -> dict[str, Any]:
    """Capability function: load, merge, normalize, default, and validate layers."""
    _validate_list_policy(list_policy)
    _validate_unknown_policy(on_unknown)
    merged: dict[str, Any] = {}
    for index, layer in enumerate(layers):
        if not isinstance(layer, Mapping):
            raise ConfigError(
                "INVALID_LAYER",
                f"layer {index} must be a mapping, got {_type_name(layer)}",
                path=f"layers[{index}]",
            )
        normalized_layer = normalize(
            layer,
            trim_strings=trim_strings,
            lowercase_keys=lowercase_keys,
            drop_none=drop_none,
        )
        merged = _merge_mappings(
            merged,
            normalized_layer,
            list_policy=list_policy,
            path="",
        )
    if schema is None:
        return merged
    if not isinstance(schema, Mapping):
        raise ConfigError("INVALID_SCHEMA", "schema must be a mapping", path="schema")
    resolved = apply_defaults(merged, schema)
    issues = validate(resolved, schema, on_unknown=on_unknown)
    errors = [issue for issue in issues if issue.severity == "error"]
    if errors:
        raise ConfigError(
            "CONFIGURATION_INVALID",
            f"configuration validation failed with {len(errors)} error(s)",
            issues=tuple(issues),
        )
    return resolved
```

## Tests

### Input

```yaml
base:
  name: app
  timeout: 30
overrides:
  timeout: 60
```

### Expected

```yaml
config:
  name: app
  timeout: 60
issues: []
```

```python
def expect_config_error(code, callback):
    try:
        callback()
    except ConfigError as exc:
        assert exc.code == code, (exc.code, code)
        return exc
    raise AssertionError(f"expected ConfigError with code {code}")


def issue_pairs(issues):
    return [(issue.code, issue.path, issue.severity) for issue in issues]


def test_merge_preserves_original_contract_and_immutability():
    base = {"name": "app", "timeout": 30, "nested": {"a": 1, "items": [1, 2]}}
    overrides = {"timeout": 60, "nested": {"b": 2, "items": [3]}}
    merged = merge(base, overrides)
    assert merged == {
        "name": "app",
        "timeout": 60,
        "nested": {"a": 1, "b": 2, "items": [3]},
    }
    assert base == {"name": "app", "timeout": 30, "nested": {"a": 1, "items": [1, 2]}}
    assert overrides == {"timeout": 60, "nested": {"b": 2, "items": [3]}}
    merged["nested"]["items"].append(9)
    merged["nested"]["a"] = 99
    assert base["nested"] == {"a": 1, "items": [1, 2]}
    assert merge(base, None) == base
    assert merge(base, None) is not base


def test_deep_merge_list_policies_and_precedence():
    base = {"servers": ["a", "b"], "nested": {"deep": {"x": 1}}}
    overrides = {"servers": ["b", "c"], "nested": {"deep": {"y": 2}}}
    assert merge(base, overrides)["servers"] == ["b", "c"]
    assert merge(base, overrides, list_policy="append")["servers"] == ["a", "b", "b", "c"]
    assert merge(base, overrides, list_policy="prepend")["servers"] == ["b", "c", "a", "b"]
    assert merge(base, overrides, list_policy="unique")["servers"] == ["a", "b", "c"]
    assert merge(base, overrides)["nested"] == {"deep": {"x": 1, "y": 2}}
    expect_config_error(
        "INVALID_LIST_POLICY",
        lambda: merge(base, overrides, list_policy="sort"),
    )
    expect_config_error("INVALID_LAYER", lambda: merge({"a": 1}, ["bad"]))
    expect_config_error("INVALID_LAYER", lambda: merge(["bad"], {}))
    expect_config_error("INVALID_KEY", lambda: merge({"a": 1}, {2: "bad"}))


def test_load_layers_defaults_normalization_and_validation():
    schema = {
        "name": FieldSpec(type="string", required=True, min_length=1),
        "timeout": FieldSpec(type="number", required=True, minimum=0, maximum=300),
        "debug": FieldSpec(type="boolean", default=False),
        "mode": FieldSpec(
            type="string",
            choices=("safe", "fast"),
            default="safe",
        ),
        "retry": FieldSpec(
            type="mapping",
            fields={
                "attempts": FieldSpec(type="integer", minimum=1, default=3),
                "delays": FieldSpec(
                    type="list",
                    items=FieldSpec(type="number", minimum=0),
                ),
            },
        ),
    }
    defaults = {"name": "  app  ", "timeout": 30, "retry": {"delays": [1, 2]}}
    overrides = {"Timeout": 120, "retry": {"attempts": 5, "delays": [0.5]}}
    config = load(
        defaults,
        overrides,
        schema=schema,
        lowercase_keys=True,
        drop_none=True,
    )
    assert config == {
        "name": "app",
        "timeout": 120,
        "debug": False,
        "mode": "safe",
        "retry": {"attempts": 5, "delays": [0.5]},
    }
    assert defaults == {"name": "  app  ", "timeout": 30, "retry": {"delays": [1, 2]}}
    assert overrides == {"Timeout": 120, "retry": {"attempts": 5, "delays": [0.5]}}
    single = load({"name": "app", "timeout": 30})
    assert single == {"name": "app", "timeout": 30}
    expect_config_error("INVALID_LAYER", lambda: load({"a": 1}, "bad"))
    expect_config_error("INVALID_LIST_POLICY", lambda: load({}, list_policy="bad"))
    expect_config_error("INVALID_UNKNOWN_POLICY", lambda: load({}, on_unknown="bad"))


def test_validate_default_schema_and_legacy_required_keys():
    assert validate({"name": "app", "timeout": 30}) == []
    missing = validate({"name": "app"})
    assert issue_pairs(missing) == [("MISSING_REQUIRED", "timeout", "error")]
    assert missing[0].as_dict() == {
        "code": "MISSING_REQUIRED",
        "path": "timeout",
        "message": "missing required key: timeout",
        "severity": "error",
    }
    assert issue_pairs(validate({"name": "app"})) == [("MISSING_REQUIRED", "timeout", "error")]
    assert issue_pairs(validate({}, required=["name"])) == [
        ("MISSING_REQUIRED", "name", "error")
    ]
    non_mapping = validate(["not", "a", "mapping"])
    assert issue_pairs(non_mapping) == [("INVALID_TYPE", "", "error")]
    assert issue_pairs(validate({}, on_unknown="bad")) == [
        ("INVALID_UNKNOWN_POLICY", "on_unknown", "error")
    ]
    assert issue_pairs(validate({}, schema=["bad"])) == [
        ("INVALID_SCHEMA", "", "error")
    ]


def test_schema_types_choices_bounds_lengths_and_nested_paths():
    schema = {
        "name": FieldSpec(type="string", required=True, min_length=3, max_length=8),
        "count": FieldSpec(type="integer", minimum=1, maximum=5),
        "ratio": FieldSpec(type="number", minimum=0.0, maximum=1.0),
        "enabled": FieldSpec(type="boolean"),
        "mode": FieldSpec(type="string", choices=("safe", "fast")),
        "tags": FieldSpec(type="list", items=FieldSpec(type="string", min_length=1)),
        "server": FieldSpec(
            type="mapping",
            fields={
                "host": FieldSpec(type="string", required=True),
                "port": FieldSpec(type="integer", minimum=1, maximum=65535),
            },
        ),
        "optional": FieldSpec(type="string", nullable=True),
    }
    invalid = {
        "name": "ab",
        "count": True,
        "ratio": 2.5,
        "enabled": "yes",
        "mode": "turbo",
        "tags": ["ok", "", 7],
        "server": {"port": 70000, "extra": True},
        "optional": None,
    }
    issues = validate(invalid, schema, on_unknown="error")
    pairs = issue_pairs(issues)
    assert ("INVALID_LENGTH", "name", "error") in pairs
    assert ("INVALID_TYPE", "count", "error") in pairs
    assert ("OUT_OF_RANGE", "ratio", "error") in pairs
    assert ("INVALID_TYPE", "enabled", "error") in pairs
    assert ("INVALID_CHOICE", "mode", "error") in pairs
    assert ("INVALID_LENGTH", "tags[1]", "error") in pairs
    assert ("INVALID_TYPE", "tags[2]", "error") in pairs
    assert ("MISSING_REQUIRED", "server.host", "error") in pairs
    assert ("OUT_OF_RANGE", "server.port", "error") in pairs
    assert ("UNKNOWN_KEY", "server.extra", "error") in pairs
    assert not any(issue.path == "optional" for issue in issues)
    assert all(isinstance(issue, ConfigIssue) for issue in issues)


def test_non_mapping_required_unknown_and_warning_policies():
    schema = {
        "name": FieldSpec(type="string", required=True),
        "server": FieldSpec(
            type="mapping",
            fields={"host": FieldSpec(type="string", required=True)},
        ),
        "items": FieldSpec(type="list", items=FieldSpec(type="mapping", fields={"id": FieldSpec(type="integer", required=True)})),
    }
    config = {"name": "app", "extra": 1, "server": {"host": "localhost", "x": 2}, "items": [{"id": 1}, {"id": "bad"}]}
    warnings = validate(config, schema, on_unknown="warn")
    pairs = issue_pairs(warnings)
    assert ("UNKNOWN_KEY", "extra", "warning") in pairs
    assert ("UNKNOWN_KEY", "server.x", "warning") in pairs
    assert ("INVALID_TYPE", "items[1].id", "error") in pairs
    errors = validate(config, schema, on_unknown="error")
    assert all(issue.severity == "error" for issue in errors)
    assert any(issue.code == "UNKNOWN_KEY" for issue in errors)
    wrong_items = issue_pairs(validate({"items": "wrong"}, schema))
    assert ("MISSING_REQUIRED", "name", "error") in wrong_items
    assert ("INVALID_TYPE", "items", "error") in wrong_items


def test_load_validation_failures_include_all_issues():
    schema = {
        "name": FieldSpec(type="string", required=True),
        "timeout": FieldSpec(type="number", required=True, minimum=0),
    }
    exc = expect_config_error(
        "CONFIGURATION_INVALID",
        lambda: load({"name": 42, "timeout": -1, "extra": True}, schema=schema, on_unknown="error"),
    )
    data = exc.as_dict()
    assert data["code"] == "CONFIGURATION_INVALID"
    codes = {(issue["code"], issue["path"]) for issue in data["issues"]}
    assert ("INVALID_TYPE", "name") in codes
    assert ("OUT_OF_RANGE", "timeout") in codes
    assert ("UNKNOWN_KEY", "extra") in codes
    ok = load(
        {"name": "app", "timeout": 10, "extra": True},
        schema=schema,
        on_unknown="warn",
    )
    assert ok["extra"] is True
    assert expect_config_error(
        "INVALID_SCHEMA",
        lambda: load({}, schema=["bad"]),
    ).path == "schema"


def test_normalize_apply_defaults_and_invalid_inputs():
    source = {"  Name  ": "  App  ", "items": [" a ", " b "], "remove": None}
    normalized = normalize(source, trim_strings=True, drop_none=True)
    assert normalized == {"  Name  ": "App", "items": ["a", "b"]}
    assert source == {"  Name  ": "  App  ", "items": [" a ", " b "], "remove": None}
    normalized["items"].append("c")
    assert source["items"] == [" a ", " b "]
    lowered = normalize(
        {" Name ": " App ", "VALUE": 1},
        trim_strings=True,
        lowercase_keys=True,
    )
    assert lowered == {"name": "App", "value": 1}
    expect_config_error(
        "DUPLICATE_KEY",
        lambda: normalize({"Name": 1, "name": 2}, lowercase_keys=True),
    )
    expect_config_error("INVALID_KEY", lambda: normalize({"": 1}))
    expect_config_error("INVALID_LAYER", lambda: normalize(["bad"]))
    schema = {
        "server": FieldSpec(
            type="mapping",
            default={"host": "localhost", "port": 8080},
            fields={
                "host": FieldSpec(type="string", default="localhost"),
                "port": FieldSpec(type="integer", default=8080),
                "secure": FieldSpec(type="boolean", default=False),
            },
        ),
        "level": FieldSpec(type="string", default="info"),
    }
    defaulted = apply_defaults({"server": {}}, schema)
    assert defaulted == {
        "server": {"host": "localhost", "port": 8080, "secure": False},
        "level": "info",
    }
    original = {"server": {}}
    assert apply_defaults(original, schema) is not original
    assert original == {"server": {}}
    expect_config_error("INVALID_LAYER", lambda: apply_defaults(["bad"], schema))
    expect_config_error("INVALID_SCHEMA", lambda: apply_defaults({}, ["bad"]))
    expect_config_error(
        "INVALID_SCHEMA",
        lambda: FieldSpec(type="unknown"),
    )


def test_field_spec_choices_and_frozen_diagnostics():
    spec = FieldSpec(type="string", choices=["a", "b"])
    assert spec.choices == ("a", "b")
    issue = ConfigIssue("CODE", "a.b", "message")
    assert issue.as_dict()["severity"] == "error"
    try:
        issue.code = "OTHER"
    except Exception:
        pass
    else:
        raise AssertionError("ConfigIssue must be frozen")
    specialized = {
        "value": FieldSpec(type="number", minimum=0.0, maximum=10.0, nullable=True),
    }
    assert validate({"value": None}, specialized) == []
    assert issue_pairs(validate({"value": float("nan")}, specialized)) == [
        ("INVALID_TYPE", "value", "error")
    ]
    assert issue_pairs(validate({"value": float("inf")}, specialized)) == [
        ("INVALID_TYPE", "value", "error")
    ]
    assert issue_pairs(validate({"value": False}, specialized)) == [
        ("INVALID_TYPE", "value", "error")
    ]
```

## Examples

### Merge defaults with overrides

```python
defaults = {"name": "worker", "timeout": 30, "queues": ["default"]}
overrides = {"timeout": 90, "queues": ["critical"], "limits": {"cpu": 2}}
config = merge(defaults, overrides, list_policy="append")
print(config)
```

### Load a validated layered configuration

```python
schema = {
    "name": FieldSpec(type="string", required=True, min_length=1),
    "timeout": FieldSpec(type="number", required=True, minimum=0, maximum=300),
    "debug": FieldSpec(type="boolean", default=False),
}
config = load(
    {"name": "api", "timeout": 30},
    {"timeout": 45, "debug": True},
    schema=schema,
)
print(config)
print(validate(config, schema))
```

### Structured diagnostics for invalid settings

```python
schema = {
    "name": FieldSpec(type="string", required=True, min_length=2),
    "timeout": FieldSpec(type="number", required=True, minimum=0),
    "mode": FieldSpec(type="string", choices=("safe", "fast")),
}
issues = validate(
    {"name": "x", "timeout": -5, "mode": "turbo", "unknown": 1},
    schema,
    on_unknown="warn",
)
for issue in issues:
    print(issue.code, issue.path, issue.severity, issue.as_dict())
```

### Normalization and defaults

```python
schema = {
    "server": FieldSpec(
        type="mapping",
        fields={
            "host": FieldSpec(type="string", required=True),
            "port": FieldSpec(type="integer", default=8080),
        },
    ),
    "name": FieldSpec(type="string", required=True),
}
config = load(
    {"  Name ": "  Demo  ", "server": {"Host": " localhost "}},
    schema=schema,
    lowercase_keys=True,
)
print(config)
```

## Conformance

- [ ] Frontmatter preserves id `configuration`, name `Configuration`, version
  `2.0.0`, type `module`, author `MAM Team`, license `MIT`, runtime Python
  `>=3.12`, tags, empty dependencies, capabilities `load`/`merge`/`validate`,
  and filesystem read permission.
- [ ] `load` accepts any number of mapping layers, merges them left to right,
  normalizes on a fresh clone, applies schema defaults, and validates when a
  schema is supplied.
- [ ] `merge` performs recursive mapping merge, supports `replace`, `append`,
  `prepend`, and `unique` list policies, treats `None` overrides as `{}`, and
  never mutates or aliases caller containers.
- [ ] `validate` returns ordered `ConfigIssue` objects with code, dotted path,
  message, and severity; it never raises for malformed configuration, schemas,
  or policies.
- [ ] Schema validation covers required keys, types including strict
  boolean/integer separation and finite numbers, choices, numeric bounds,
  length bounds, list item paths, nested mapping fields, and unknown-key
  policies.
- [ ] `normalize` supports string trimming, lowercase key normalization with
  duplicate detection, and `None` entry dropping; `apply_defaults` fills
  recursive defaults without mutating its input.
- [ ] Errors carry stable codes (`INVALID_LAYER`, `INVALID_KEY`,
  `INVALID_SCHEMA`, `INVALID_LIST_POLICY`, `INVALID_UNKNOWN_POLICY`,
  `DUPLICATE_KEY`, `CONFIGURATION_INVALID`) and serializable `as_dict()`
  output.
- [ ] Every Python test passes deterministically with the standard library
  only and no filesystem or network side effects.

## Failure Modes

| Failure | Cause | Diagnostic / Error | Remedy |
|---------|-------|--------------------|--------|
| Layer is not a mapping | String, list, `None`, or scalar passed as a layer | `INVALID_LAYER` | Pass dictionaries or mappings only |
| Invalid configuration key | Empty key, whitespace-only key, or non-string key | `INVALID_KEY` | Use non-empty string keys in every mapping |
| Unsupported list policy | `list_policy` outside allowed values | `INVALID_LIST_POLICY` | Use `replace`, `append`, `prepend`, or `unique` |
| Unsupported unknown-key policy | `on_unknown` outside allowed values | `INVALID_UNKNOWN_POLICY` | Use `ignore`, `warn`, or `error` |
| Invalid schema descriptor | Non-mapping schema, non-`FieldSpec` entry, or unknown type | `INVALID_SCHEMA` | Provide `FieldSpec` entries with supported types |
| Required key absent | Schema field marked required missing from mapping | `MISSING_REQUIRED` | Add the key or provide a schema default |
| Wrong value type | Boolean used as number, non-finite number, wrong scalar/container type | `INVALID_TYPE` | Supply a value matching the declared schema type |
| Value outside allowed choices | Value not present in `choices` | `INVALID_CHOICE` | Use one of the documented choices |
| Numeric value out of bounds | Value below `minimum` or above `maximum` | `OUT_OF_RANGE` | Adjust value to the allowed interval |
| Length out of bounds | String or list shorter or longer than bounds | `INVALID_LENGTH` | Adjust string or list length |
| Unknown key under strict policy | Key absent from schema with `on_unknown="error"` | `UNKNOWN_KEY` | Remove the key, extend schema, or use `warn`/`ignore` |
| Unknown key under warning policy | Key absent from schema with `on_unknown="warn"` | `UNKNOWN_KEY` warning | Review warning; key is preserved in output |
| Duplicate key after normalization | Two keys collapse under `lowercase_keys=true` | `DUPLICATE_KEY` | Rename keys to unique normalized names |
| Loaded configuration invalid | Schema validation reports error-severity issues | `CONFIGURATION_INVALID` with issues | Fix values listed in attached diagnostics |

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Clone defaults | `load(base)` | Independent deep copy of `base` |
| Merge overrides | `merge(base, overrides)` | Deep merged dictionary, lists replaced |
| Custom list merge | `merge(base, overrides, list_policy="append")` | Base list followed by override list |
| Load layers with schema | `load(defaults, overrides, schema=schema)` | Validated dictionary or `CONFIGURATION_INVALID` |
| Validate default schema | `validate(config)` | List of `ConfigIssue` objects |
| Validate custom schema | `validate(config, schema, on_unknown="error")` | Ordered structured diagnostics |
| Normalize values | `normalize(config, trim_strings=True)` | Fresh normalized mapping |
| Lowercase keys safely | `normalize(config, lowercase_keys=True)` | Normalized keys or `DUPLICATE_KEY` |
| Apply schema defaults | `apply_defaults(config, schema)` | Cloned mapping with defaults filled |
| Serialize diagnostics | `issue.as_dict()` or `error.as_dict()` | JSON-compatible dictionary |

Constants: `DEFAULT_REQUIRED = ("name", "timeout")`, `VALID_LIST_POLICIES`,
`VALID_UNKNOWN_POLICIES`, `VALID_TYPES`, and `UNSET`. The legacy `REQUIRED`
list mirrors the original demo constant.

## Related Modules

- [Metadata](metadata.mam): parses module front matter consumed by configuration
  loaders.
- [Module](module.mam): reusable processing contract that consumes validated
  configuration values.
- [Workflow](workflow.mam): ordered execution that can branch on configuration
  changes.
- [Core System](../system.mam): composes the core anatomy modules, including
  configuration.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Inputs Section Specification](../../../../spec/sections/inputs.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
