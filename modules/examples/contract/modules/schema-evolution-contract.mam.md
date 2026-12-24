---
# MAM Metadata
id: example-schema-evolution-contract
name: Schema Evolution Contract
version: 2.0.0
type: contract
author: MAM Team
description: >
  Producer and consumer agreement for schema versions, field compatibility,
  deprecation windows, and breaking-change handling: strict validation, change
  classification, compatibility verdicts, and ordered migration plans.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - example
  - contract
  - schema
  - evolution
dependencies: []
capabilities:
  - validate_schema
  - classify_change
  - assess_evolution
  - migration_plan
permissions:
  filesystem:
    - read
---

# Schema Evolution Contract

## Purpose

A schema is an agreement between a producer that emits records and a consumer
that reads them. When the schema changes, both sides need one shared answer: was
the change safe, minor, or breaking, can old consumers still read new records,
can new consumers still read old records, and what ordered migration steps are
required before the change ships?

This contract fixes that answer for record schemas: a strict schema model,
deterministic validation diagnostics, a change classifier, directional
compatibility verdicts, and a migration planner with deprecation-window
accounting. The implementation is pure, offline, deterministic, and performs no
network calls or filesystem writes.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| schema | object | Yes | Existing schema with `name`, `version`, and `fields` |
| proposed_schema | object | Yes | Candidate schema to validate, classify, or migrate toward |
| schema.version | string | Yes | Strict `MAJOR.MINOR.PATCH` version without leading zeros |
| field.name | string | Yes | Lowercase snake identifier matching `^[a-z][a-z0-9_]{0,63}$` |
| field.type | string | Yes | `string`, `integer`, `number`, `boolean`, `array`, `object`, or `null` |
| field.required | boolean | No | Whether every record must carry the field; defaults to `false` |
| field.default | any | No | Type-compatible default, forbidden on required fields |
| field.deprecated | boolean | No | Marks a field whose removal window has started |
| field.aliases | list | No | Prior names used for rename detection and dual-reading |
| field.tags | list | No | Allowed: `derived`, `immutable`, `indexed`, `internal`, `pii`, `sensitive` |
| field.enum | list | No | Non-empty typed value constraint on scalar fields |
| field.constraints | object | No | Type-specific length, range, item-count, or pattern bounds |
| producer_version | string | No | Producer semantic version for window assessment |
| consumer_version | string | No | Consumer semantic version for window assessment |
| deprecation_window | integer | No | Full majors a deprecated field must survive; defaults to `1` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| valid | boolean | `true` when schema validation reports no error diagnostics |
| diagnostics | list | Structured severity, code, message, and optional field name |
| change_class | string | `none`, `safe`, `minor`, `breaking`, or `invalid` |
| changes | list | Field changes with kind, severity, and directional flags |
| backward_compatible | boolean | Old consumers can read records produced by the new schema |
| forward_compatible | boolean | New consumers can read records produced by the old schema |
| full_compatible | boolean | Both backward and forward compatibility hold |
| verdict | string | `full`, `backward`, `forward`, `incompatible`, or `invalid` |
| compatible | boolean | Full compatibility for schemas; backward compatibility for versions |
| migration_steps | list | Ordered steps with phase, kind, field, action, and reason |
| deprecation_windows | list | Window state, earliest removal version, and remaining majors |

## Capabilities

### validate_schema

Validate a schema mapping or `Schema` instance without side effects. Returns
`ok`/`valid`, record name, version, field count, structured diagnostics, and
warnings. Covers duplicate fields, invalid identifiers and types,
required-after-optional ordering, tag rules, aliases, enums, defaults, unknown
keys, invalid versions, and unsupported or malformed constraints.

### classify_change

Compare old and proposed schemas field by field and classify each change as
`safe`, `minor`, or `breaking` with deterministic reasons and directional
flags. Detects additions, removals, renames through aliases, retypes,
requiredness, default and enum changes, and deprecation; reports the required
semantic bump and whether the supplied version meets it.

### assess_evolution

Assess compatibility in two modes. Two schemas yield backward, forward, and
full verdicts with blocking reasons. `producer_version` and `consumer_version`
(or two version strings) apply published majors and the one-major window,
reporting whether the older consumer is supported and whether the swapped
direction would also be supported.

### migration_plan

Produce deterministic ordered steps for breaking changes: a preflight
major-bump step when needed, expand and migrate actions per field, deprecation
announcements, and a verification gate. Accounts for every deprecated field's
window, earliest removal version, remaining majors, and flags early removal as
`DEPRECATION_WINDOW_VIOLATION`.

## Guarantees

- Validation is total on untrusted input: malformed mappings, missing keys, and
  wrong types return structured diagnostics instead of raising.
- All calls are deterministic and pure; no network, filesystem writes, clock,
  randomness, or mutation of caller inputs occur.
- Record names are identifiers, field names are lowercase snake identifiers, and
  versions are strict `MAJOR.MINOR.PATCH` without leading zeros.
- Required fields must precede optional fields, else `REQUIRED_AFTER_OPTIONAL`;
  an `immutable` field must be required and not deprecated; unknown tags fail.
- Aliases are valid identifiers, unique per field, and never collide with field
  names or aliases on other fields.
- Required fields cannot have defaults; defaults and enum values must match the
  field type; defaults must belong to a declared enum. Only type-supported
  constraints are accepted, ranges are coherent, and patterns compile.
- Duplicate field names are diagnosed on every repeat. `classify_change` output
  is sorted by field, kind, and reason; the overall class is the highest
  severity present.
- `migration_plan` numbers steps from `1` in phase order: `preflight`, `expand`,
  `migrate`, `deprecation`, then `verify`. A deprecated field removed before its
  earliest removal major is `removed_early` and makes `ready` false.

## Compatibility Window

- Published contract majors are `1` and `2`; any other major is incompatible.
- A consumer may be at most `COMPATIBILITY_WINDOW` (`1`) major behind its
  producer, so a v1 consumer may read a v2 producer, but never be ahead.
- Version mode reports `backward_compatible` when the producer supports the
  consumer, `forward_compatible` when the swapped pair is also within the
  window, and `full_compatible` only when both directions hold.
- In schema mode, backward compatibility means no change blocks old consumers;
  forward compatibility means no change blocks new consumers reading old
  records. Removal breaks backward but not forward compatibility; a rename with
  an alias preserves forward reading while remaining backward breaking.

## Breaking Change Policy

- Removing, renaming, or retyping a field; adding a required field without a
  default; making an optional field required; introducing an enum constraint; or
  removing enum values requires a new major version.
- Adding an optional field, adding a required field with a default, adding an
  enum value, changing a default, marking a field deprecated, or adding an alias
  is a minor change requiring no consumer action.
- Making a required field optional, removing an enum constraint, or
  un-deprecating a field is safe.
- A deprecation starts a window of `DEPRECATION_WINDOW_MAJORS` (`1`) full major
  version; removal is eligible only at or after that major.
- Breaking changes require a higher major; minor changes require a minor or
  major bump; safe changes require a patch or larger bump. Insufficient bumps
  set `version_bump_ok` false and add a preflight step to the migration plan.

## Rules

- Schemas contain only `name`, `version`, and `fields`; fields contain only
  `name`, `type`, `required`, `default`, `deprecated`, `aliases`, `tags`, `enum`,
  and `constraints`. Unknown keys are diagnosed, never ignored.
- String constraints are `min_length`, `max_length`, `pattern`; numeric are
  `minimum`, `maximum`; array are `min_items`, `max_items`; other types allow
  none. Enum values are scalar, unique, and type-matched.
- Every diagnostic carries a stable code, severity, message, and optional field;
  warnings never make `ok` false. Invalid versions and conflicting arguments are
  returned as structured errors rather than raised.
- Migration actions name the concrete field and technique: alias dual-reading,
  coercion adapters, backfills, staged enums, or deprecation windows.

## Workflow

```mermaid
flowchart TD
    A[old and proposed schemas] --> B[validate_schema]
    B --> C{valid}
    C -->|no| D[return structured diagnostics]
    C -->|yes| E[classify_change]
    E --> F{breaking changes}
    F -->|yes| G[require new major]
    F -->|no| H[minor or safe release]
    G --> I[assess_evolution]
    H --> I
    I --> J{backward and forward verdicts}
    J --> K[migration_plan]
    K --> L{deprecation window honored}
    L -->|no| M[DEPRECATION_WINDOW_VIOLATION]
    L -->|yes| N[ordered migration steps ready]
```

## Python

```python
import math
import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Optional

CONTRACT_VERSION = "2.0.0"
PUBLISHED_MAJORS = (1, 2)
COMPATIBILITY_WINDOW = 1
DEPRECATION_WINDOW_MAJORS = 1
SUPPORTED_TYPES = ("array", "boolean", "integer", "null", "number", "object", "string")
ENUM_TYPES = frozenset({"string", "integer", "number", "boolean"})
ALLOWED_TAGS = ("derived", "immutable", "indexed", "internal", "pii", "sensitive")
TYPE_CONSTRAINTS = {"string": ("min_length", "max_length", "pattern"), "integer": ("minimum", "maximum"),
                    "number": ("minimum", "maximum"), "array": ("min_items", "max_items"),
                    "boolean": (), "object": (), "null": ()}
SCHEMA_KEYS = frozenset({"name", "version", "fields"})
FIELD_KEYS = frozenset({"name", "type", "required", "default", "deprecated", "aliases", "tags", "enum", "constraints"})
RECORD_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]{0,63}$")
FIELD_RE = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
VERSION_RE = re.compile(r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")


class SchemaError(ValueError):
    """Raised when a version string or scalar argument violates contract syntax."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation, classification, or planning diagnostic."""
    severity: str
    code: str
    message: str
    field: Optional[str] = None

    def format(self) -> str:
        return f"[{self.severity}] {self.code}{f' [{self.field}]' if self.field else ''}: {self.message}"

    def to_dict(self) -> dict[str, Any]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "field": self.field}


@dataclass(frozen=True)
class FieldSpec:
    """One declared field in a record schema."""
    name: str
    type: str
    required: bool = False
    default: Any = None
    has_default: bool = False
    deprecated: bool = False
    aliases: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
    enum: tuple[Any, ...] = ()
    constraints: tuple[tuple[str, Any], ...] = ()

    def constraint_map(self) -> dict[str, Any]:
        return dict(self.constraints)


@dataclass(frozen=True)
class Schema:
    """Named record schema at an exact semantic version."""
    name: str
    version: str
    fields: tuple[FieldSpec, ...]

    def field_map(self) -> dict[str, FieldSpec]:
        return {item.name: item for item in self.fields}


def _parse_version(value: Any) -> tuple[int, int, int]:
    match = VERSION_RE.fullmatch(value) if isinstance(value, str) else None
    if not match:
        raise SchemaError(f"version must be MAJOR.MINOR.PATCH without leading zeros, got {value!r}")
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse a strict semantic version string into a tuple."""
    return _parse_version(version)


def _matches_type(value: Any, type_name: str) -> bool:
    if type_name == "string":
        return isinstance(value, str)
    if type_name == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if type_name == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
    if type_name == "boolean":
        return isinstance(value, bool)
    if type_name == "array":
        return isinstance(value, list)
    if type_name == "object":
        return isinstance(value, Mapping)
    return type_name == "null" and value is None


def _scalar_key(value: Any) -> tuple[str, Any]:
    return (type(value).__name__, value if isinstance(value, (str, int, float, bool)) else repr(value))


def _schema_to_mapping(schema: Schema) -> dict[str, Any]:
    fields = []
    for item in schema.fields:
        raw: dict[str, Any] = {"name": item.name, "type": item.type, "required": item.required,
                               "deprecated": item.deprecated, "aliases": list(item.aliases), "tags": list(item.tags)}
        if item.has_default:
            raw["default"] = item.default
        if item.enum:
            raw["enum"] = list(item.enum)
        if item.constraints:
            raw["constraints"] = dict(item.constraints)
        fields.append(raw)
    return {"name": schema.name, "version": schema.version, "fields": fields}


def _load_schema(value: Any) -> tuple[Optional[Schema], list[Diagnostic]]:
    diags: list[Diagnostic] = []

    def report(code: str, message: str, field: Optional[str] = None, severity: str = "error") -> None:
        diags.append(Diagnostic(severity, code, message, field))

    if isinstance(value, Schema):
        raw = _schema_to_mapping(value)
    elif isinstance(value, Mapping):
        raw = value
    else:
        report("INVALID_SCHEMA", "schema must be an object with name, version, and fields")
        return None, diags
    for key in sorted(set(raw) - SCHEMA_KEYS, key=str):
        report("UNSUPPORTED_SCHEMA_KEY", f"unsupported schema key {key!r}")
    name = raw.get("name")
    if not isinstance(name, str) or not RECORD_RE.fullmatch(name):
        report("INVALID_RECORD_NAME", "record name must be an identifier"); name = ""
    version, version_ok = raw.get("version"), True
    try:
        _parse_version(version)
    except SchemaError as exc:
        report("INVALID_VERSION", str(exc)); version_ok = False
    if not isinstance(version, str):
        version = ""
    raw_fields = raw.get("fields")
    if not isinstance(raw_fields, (list, tuple)):
        report("INVALID_FIELDS", "fields must be a list of field definitions"); raw_fields = []
    elif not raw_fields:
        report("NO_FIELDS", "schema must declare at least one field")
    fields: list[FieldSpec] = []
    for index, item in enumerate(raw_fields):
        if not isinstance(item, Mapping):
            report("INVALID_FIELD", f"fields[{index}] must be an object"); continue
        raw_name = item.get("name")
        field_name = raw_name if isinstance(raw_name, str) and FIELD_RE.fullmatch(raw_name) else None
        if field_name is None:
            report("INVALID_FIELD_NAME", "field name must be a lowercase snake identifier")
        label = field_name or f"fields[{index}]"
        for key in sorted(set(item) - FIELD_KEYS, key=str):
            report("UNSUPPORTED_FIELD_KEY", f"unsupported field key {key!r}", label)
        raw_type = item.get("type")
        if not isinstance(raw_type, str) or raw_type not in SUPPORTED_TYPES:
            report("INVALID_TYPE", f"unsupported type {raw_type!r}", label); field_type = "null"
        else:
            field_type = raw_type
        required = item.get("required", False)
        if not isinstance(required, bool):
            report("INVALID_REQUIRED", "required must be a boolean", label); required = False
        deprecated = item.get("deprecated", False)
        if not isinstance(deprecated, bool):
            report("INVALID_DEPRECATED", "deprecated must be a boolean", label); deprecated = False
        raw_aliases, aliases = item.get("aliases", []), []
        if not isinstance(raw_aliases, (list, tuple)):
            report("INVALID_ALIAS", "aliases must be a list", label); raw_aliases = []
        for alias in raw_aliases:
            if not isinstance(alias, str) or not FIELD_RE.fullmatch(alias):
                report("INVALID_ALIAS", f"invalid alias {alias!r}", label)
            elif alias in aliases:
                report("DUPLICATE_ALIAS", f"alias {alias!r} is repeated", label)
            else:
                aliases.append(alias)
        raw_tags, tags = item.get("tags", []), []
        if not isinstance(raw_tags, (list, tuple)):
            report("INVALID_TAG", "tags must be a list", label); raw_tags = []
        for tag in raw_tags:
            if not isinstance(tag, str) or tag not in ALLOWED_TAGS:
                report("INVALID_TAG", f"unknown tag {tag!r}", label)
            elif tag in tags:
                report("DUPLICATE_TAG", f"tag {tag!r} is repeated", label)
            else:
                tags.append(tag)
        enum_values: list[Any] = []
        if "enum" in item:
            raw_enum = item["enum"]
            if not isinstance(raw_enum, (list, tuple)) or not raw_enum:
                report("INVALID_ENUM", "enum must be a non-empty list", label)
            elif field_type not in ENUM_TYPES:
                report("ENUM_UNSUPPORTED_TYPE", f"enum is not supported for {field_type!r}", label)
            else:
                seen_enum: set[tuple[str, Any]] = set()
                for value in raw_enum:
                    if not _matches_type(value, field_type):
                        report("ENUM_TYPE_MISMATCH", f"enum value {value!r} does not match {field_type!r}", label)
                    key = _scalar_key(value)
                    if key in seen_enum:
                        report("DUPLICATE_ENUM_VALUE", f"enum value {value!r} is repeated", label)
                    else:
                        seen_enum.add(key); enum_values.append(value)
        constraints: dict[str, Any] = {}
        if "constraints" in item:
            raw_cons = item["constraints"]
            if not isinstance(raw_cons, Mapping):
                report("INVALID_CONSTRAINTS", "constraints must be an object", label)
            else:
                for cname in sorted(raw_cons, key=str):
                    bound = raw_cons[cname]
                    if cname not in TYPE_CONSTRAINTS[field_type]:
                        report("UNSUPPORTED_CONSTRAINT", f"constraint {cname!r} unsupported for {field_type!r}", label)
                    elif cname == "pattern":
                        try:
                            if not isinstance(bound, str):
                                raise TypeError("pattern must be a string")
                            re.compile(bound)
                        except (TypeError, re.error) as exc:
                            report("INVALID_CONSTRAINT", str(exc), label)
                        else:
                            constraints[cname] = bound
                    elif cname in ("min_length", "max_length", "min_items", "max_items"):
                        if not isinstance(bound, int) or isinstance(bound, bool) or bound < 0:
                            report("INVALID_CONSTRAINT", f"{cname} must be a non-negative integer", label)
                        else:
                            constraints[cname] = bound
                    elif not isinstance(bound, (int, float)) or isinstance(bound, bool) or not math.isfinite(bound):
                        report("INVALID_CONSTRAINT", f"{cname} must be a finite number", label)
                    else:
                        constraints[cname] = bound
                for low, high in (("min_length", "max_length"), ("min_items", "max_items"), ("minimum", "maximum")):
                    if low in constraints and high in constraints and constraints[low] > constraints[high]:
                        report("CONSTRAINT_RANGE", f"{low} cannot exceed {high}", label)
        has_default, default = "default" in item, item.get("default")
        if has_default:
            if required:
                report("DEFAULT_ON_REQUIRED", "required fields must not declare a default", label)
            elif not _matches_type(default, field_type):
                report("DEFAULT_TYPE_MISMATCH", f"default {default!r} does not match {field_type!r}", label)
            elif enum_values and not any(_scalar_key(default) == _scalar_key(v) for v in enum_values):
                report("DEFAULT_NOT_IN_ENUM", f"default {default!r} is not an allowed enum value", label)
        if field_name is not None:
            fields.append(FieldSpec(field_name, field_type, required, default, has_default, deprecated,
                                    tuple(aliases), tuple(tags), tuple(enum_values),
                                    tuple(sorted(constraints.items(), key=lambda pair: pair[0]))))
    seen_names: set[str] = set()
    for item in fields:
        if item.name in seen_names:
            report("DUPLICATE_FIELD_NAME", f"field {item.name!r} is declared more than once", item.name)
        seen_names.add(item.name)
    seen_optional = False
    for item in fields:
        if not item.required:
            seen_optional = True
        elif seen_optional:
            report("REQUIRED_AFTER_OPTIONAL", f"required field {item.name!r} follows an optional field", item.name)
    field_names, alias_owners = {item.name for item in fields}, {}
    for item in fields:
        for alias in item.aliases:
            if alias in field_names:
                report("ALIAS_CONFLICT", f"alias {alias!r} collides with a field name", item.name)
            owner = alias_owners.get(alias)
            if owner is not None and owner != item.name:
                report("ALIAS_CONFLICT", f"alias {alias!r} is also declared on {owner!r}", item.name)
            else:
                alias_owners[alias] = item.name
        if "immutable" in item.tags:
            if not item.required:
                report("TAG_REQUIREMENT", "immutable fields must be required", item.name)
            if item.deprecated:
                report("TAG_REQUIREMENT", "immutable fields cannot be deprecated", item.name)
        if item.deprecated:
            report("FIELD_DEPRECATED", f"field {item.name!r} is deprecated; schedule its window", item.name, "warning")
    return Schema(name, version if version_ok else "", tuple(fields)), diags


def validate_schema(schema: Any) -> dict[str, Any]:
    """Validate a schema model and return structured diagnostics."""
    loaded, diags = _load_schema(schema)
    errors = [item for item in diags if item.severity == "error"]
    warnings = [item for item in diags if item.severity != "error"]
    return {"ok": not errors, "valid": not errors, "record": loaded.name if loaded else None,
            "version": loaded.version if loaded else None, "field_count": len(loaded.fields) if loaded else 0,
            "diagnostics": [item.to_dict() for item in diags],
            "errors": [item.format() for item in errors], "warnings": [item.format() for item in warnings]}


def _invalid_change(message: str, diags: list[Diagnostic]) -> dict[str, Any]:
    return {"ok": False, "change_class": "invalid", "from_version": None, "to_version": None, "changes": [],
            "reasons": [message], "required_bump": "none", "version_bump_ok": False,
            "diagnostics": [item.to_dict() for item in diags]}


def classify_change(old: Any, new: Any) -> dict[str, Any]:
    """Classify field-level schema changes as safe, minor, or breaking."""
    old_schema, old_diags = _load_schema(old)
    new_schema, new_diags = _load_schema(new)
    diags = old_diags + new_diags
    if any(item.severity == "error" for item in diags) or old_schema is None or new_schema is None:
        return _invalid_change("schema validation failed; fix diagnostics before classifying", diags)
    old_map, new_map = old_schema.field_map(), new_schema.field_map()
    changes: list[dict[str, Any]] = []

    def add(kind: str, field: str, severity: str, backward: bool, forward: bool, reason: str, **extra: Any) -> None:
        changes.append({"kind": kind, "field": field, "severity": severity, "backward_compatible": backward,
                        "forward_compatible": forward, "reason": reason, **extra})

    rename_sources, rename_targets = {}, set()
    for old_name in sorted(old_map):
        if old_name in new_map:
            continue
        candidates = sorted((c for c in new_map.values()
                             if c.name not in old_map and old_name in c.aliases), key=lambda c: c.name)
        if candidates:
            rename_sources[old_name] = candidates[0]
            rename_targets.add(candidates[0].name)
    for name in sorted(new_map):
        if name in old_map or name in rename_targets:
            continue
        item = new_map[name]
        if item.required and not item.has_default:
            add("added", name, "breaking", False, False,
                f"required field {name!r} added without a default; existing writers cannot supply it")
        else:
            add("added", name, "minor", True, True, f"field {name!r} added as optional or defaulted; old readers ignore it")
    for name in sorted(old_map):
        if name in new_map or name in rename_sources:
            continue
        label = "deprecated field" if old_map[name].deprecated else "field"
        add("removed", name, "breaking", False, True, f"{label} {name!r} removed; old consumers may still require it")
    for old_name in sorted(rename_sources):
        old_item, new_item = old_map[old_name], rename_sources[old_name]
        add("renamed", new_item.name, "breaking", False, old_name in new_item.aliases,
            f"field {old_name!r} renamed to {new_item.name!r}; rename requires a new major",
            old_name=old_name, new_name=new_item.name)
        if old_item.type != new_item.type:
            add("retyped", new_item.name, "breaking", False, False,
                f"field {new_item.name!r} changed type from {old_item.type!r} to {new_item.type!r} during rename",
                old_type=old_item.type, new_type=new_item.type)
    for name in sorted(old_map.keys() & new_map.keys()):
        old_item, new_item = old_map[name], new_map[name]
        if old_item.type != new_item.type:
            add("retyped", name, "breaking", False, False,
                f"field {name!r} changed type from {old_item.type!r} to {new_item.type!r}",
                old_type=old_item.type, new_type=new_item.type)
        if old_item.required != new_item.required:
            if new_item.required:
                add("requiredness", name, "breaking", False, False,
                    f"field {name!r} changed from optional to required; existing records lack a value")
            else:
                add("requiredness", name, "safe", True, True, f"field {name!r} changed from required to optional")
        old_key = (old_item.has_default, _scalar_key(old_item.default) if old_item.has_default else None)
        new_key = (new_item.has_default, _scalar_key(new_item.default) if new_item.has_default else None)
        if old_key != new_key:
            before = repr(old_item.default) if old_item.has_default else "no default"
            after = repr(new_item.default) if new_item.has_default else "no default"
            add("default", name, "minor", True, True, f"default of field {name!r} changed from {before} to {after}")
        old_enum = {_scalar_key(v): v for v in old_item.enum}
        new_enum = {_scalar_key(v): v for v in new_item.enum}
        if old_enum != new_enum:
            if not old_enum:
                add("enum", name, "breaking", False, False,
                    f"enum constraint introduced on field {name!r}; previously open values are rejected")
            elif not new_enum:
                add("enum", name, "safe", True, True, f"enum constraint removed from field {name!r}; domain widened")
            else:
                removed = [old_enum[k] for k in sorted(old_enum) if k not in new_enum]
                added = [new_enum[k] for k in sorted(new_enum) if k not in old_enum]
                if removed:
                    add("enum", name, "breaking", False, False, f"enum values removed from field {name!r}: {removed!r}")
                if added:
                    add("enum", name, "minor", True, True, f"enum values added to field {name!r}: {added!r}")
        if not old_item.deprecated and new_item.deprecated:
            add("deprecation", name, "minor", True, True,
                f"field {name!r} marked deprecated; removal eligible after {DEPRECATION_WINDOW_MAJORS} full major(s)")
        elif old_item.deprecated and not new_item.deprecated:
            add("deprecation", name, "safe", True, True, f"field {name!r} is no longer deprecated")
    changes.sort(key=lambda e: (e["field"], e["kind"], e["reason"]))
    severities = {e["severity"] for e in changes}
    change_class = ("none" if not changes else "breaking" if "breaking" in severities
                    else "minor" if "minor" in severities else "safe")
    required_bump = {"none": "none", "safe": "patch", "minor": "minor", "breaking": "major"}[change_class]
    old_v, new_v = _parse_version(old_schema.version), _parse_version(new_schema.version)
    if not changes:
        version_bump_ok = new_v >= old_v
    elif required_bump == "major":
        version_bump_ok = new_v[0] > old_v[0]
    elif required_bump == "minor":
        version_bump_ok = new_v[0] > old_v[0] or (new_v[0] == old_v[0] and new_v[1] > old_v[1])
    else:
        version_bump_ok = new_v > old_v
    return {"ok": True, "change_class": change_class, "from_version": old_schema.version,
            "to_version": new_schema.version, "changes": changes, "reasons": [e["reason"] for e in changes],
            "required_bump": required_bump, "version_bump_ok": version_bump_ok,
            "diagnostics": [item.to_dict() for item in diags]}


def _check_version_pair(producer_version: str, consumer_version: str) -> list[str]:
    reasons = []
    producer_major, consumer_major = _parse_version(producer_version)[0], _parse_version(consumer_version)[0]
    if producer_major not in PUBLISHED_MAJORS:
        reasons.append(f"producer major {producer_major} is not published by this contract")
    if consumer_major not in PUBLISHED_MAJORS:
        reasons.append(f"consumer major {consumer_major} has no contract in this family")
    elif consumer_major > producer_major:
        reasons.append(f"consumer major {consumer_major} is ahead of producer major {producer_major}")
    elif producer_major - consumer_major > COMPATIBILITY_WINDOW:
        reasons.append(f"consumer is {producer_major - consumer_major} majors behind; window is {COMPATIBILITY_WINDOW}")
    return reasons


def _version_failure(message: str, code: str, mode: str = "versions") -> dict[str, Any]:
    return {"ok": False, "mode": mode, "backward_compatible": False, "forward_compatible": False,
            "full_compatible": False, "compatible": False, "verdict": "invalid", "reasons": [message],
            "backward_reasons": [message], "forward_reasons": [message], "errors": [message],
            "diagnostics": [Diagnostic("error", code, message).to_dict()]}


def _assess_versions(producer_version: Any, consumer_version: Any) -> dict[str, Any]:
    try:
        producer_major, consumer_major = _parse_version(producer_version)[0], _parse_version(consumer_version)[0]
    except SchemaError as exc:
        return _version_failure(str(exc), "INVALID_VERSION")
    backward_issues = _check_version_pair(producer_version, consumer_version)
    forward_issues = _check_version_pair(consumer_version, producer_version)
    backward, forward = not backward_issues, not forward_issues
    backward_reasons = backward_issues or [f"backward compatible: consumer {consumer_version} supported by producer {producer_version}"]
    forward_reasons = forward_issues or [f"forward compatible: producer {producer_version} output supported by consumer {consumer_version}"]
    reasons: list[str] = []
    for item in backward_reasons + forward_reasons:
        if item not in reasons:
            reasons.append(item)
    verdict = "full" if backward and forward else "backward" if backward else "forward" if forward else "incompatible"
    return {"ok": True, "mode": "versions", "producer_version": producer_version, "consumer_version": consumer_version,
            "producer_major": producer_major, "consumer_major": consumer_major, "major_gap": producer_major - consumer_major,
            "backward_compatible": backward, "forward_compatible": forward, "full_compatible": backward and forward,
            "compatible": backward, "verdict": verdict, "backward_reasons": backward_reasons,
            "forward_reasons": forward_reasons, "reasons": reasons, "sunset_fields": [], "diagnostics": []}


def assess_evolution(old: Any = None, new: Any = None, *, producer_version: Optional[str] = None,
                     consumer_version: Optional[str] = None) -> dict[str, Any]:
    """Assess backward, forward, and full compatibility for schemas or versions."""
    if producer_version is not None or consumer_version is not None:
        if old is not None or new is not None:
            return _version_failure("use schema arguments or version keywords, not both", "INVALID_ARGUMENTS")
        if producer_version is None or consumer_version is None:
            return _version_failure("both producer_version and consumer_version are required", "INVALID_ARGUMENTS")
        return _assess_versions(producer_version, consumer_version)
    if isinstance(old, str) and isinstance(new, str):
        return _assess_versions(old, new)
    if old is None or new is None:
        return _version_failure("provide two schemas, two versions, or producer/consumer keywords", "INVALID_ARGUMENTS", "invalid")
    classified = classify_change(old, new)
    if not classified["ok"]:
        return {"ok": False, "mode": "schema", "change_class": "invalid", "old_version": None, "new_version": None,
                "backward_compatible": False, "forward_compatible": False, "full_compatible": False, "compatible": False,
                "verdict": "invalid", "backward_reasons": [], "forward_reasons": [], "reasons": classified["reasons"],
                "changes": [], "diagnostics": classified["diagnostics"]}
    changes = classified["changes"]
    backward_blockers = [f"{e['field']}: {e['reason']}" for e in changes if not e["backward_compatible"]]
    forward_blockers = [f"{e['field']}: {e['reason']}" for e in changes if not e["forward_compatible"]]
    backward, forward = not backward_blockers, not forward_blockers
    full = backward and forward
    if full:
        reasons = ["no schema changes detected"] if not changes else ["all changes are backward and forward compatible"]
    else:
        reasons = []
        for item in backward_blockers + forward_blockers:
            if item not in reasons:
                reasons.append(item)
    verdict = "full" if full else "backward" if backward else "forward" if forward else "incompatible"
    return {"ok": True, "mode": "schema", "old_version": classified["from_version"], "new_version": classified["to_version"],
            "change_class": classified["change_class"], "backward_compatible": backward, "forward_compatible": forward,
            "full_compatible": full, "compatible": full, "verdict": verdict, "backward_reasons": backward_blockers,
            "forward_reasons": forward_blockers, "reasons": reasons, "changes": changes,
            "required_bump": classified["required_bump"], "version_bump_ok": classified["version_bump_ok"],
            "diagnostics": classified["diagnostics"]}


def migration_plan(old: Any, new: Any, *, deprecation_window: int = DEPRECATION_WINDOW_MAJORS) -> dict[str, Any]:
    """Build deterministic ordered migration steps and deprecation accounting."""
    if not isinstance(deprecation_window, int) or isinstance(deprecation_window, bool) or deprecation_window < 0:
        diag = Diagnostic("error", "INVALID_DEPRECATION_WINDOW", "deprecation_window must be a non-negative integer")
        return {"ok": False, "ready": False, "steps": [], "deprecation_windows": [], "diagnostics": [diag.to_dict()],
                "errors": [diag.format()], "warnings": [], "reasons": [diag.format()]}
    old_schema, old_diags = _load_schema(old)
    new_schema, new_diags = _load_schema(new)
    diags = old_diags + new_diags
    classified = classify_change(old, new)
    if not classified["ok"] or old_schema is None or new_schema is None:
        return {"ok": False, "ready": False, "steps": [], "deprecation_windows": [],
                "diagnostics": [item.to_dict() for item in diags],
                "errors": [item.format() for item in diags if item.severity == "error"],
                "warnings": [item.format() for item in diags if item.severity == "warning"], "reasons": classified["reasons"]}
    old_major, new_major = _parse_version(old_schema.version)[0], _parse_version(new_schema.version)[0]
    old_map, new_map = old_schema.field_map(), new_schema.field_map()
    windows: list[dict[str, Any]] = []
    for name in sorted(old_map):
        if not old_map[name].deprecated:
            continue
        earliest_major = old_major + deprecation_window
        earliest = f"{earliest_major}.0.0"
        if name in new_map:
            allowed = new_major >= earliest_major
            windows.append({"field": name, "deprecated_in": old_schema.version, "earliest_removal": earliest,
                            "present_in_new": True, "removal_allowed": allowed,
                            "status": "eligible" if allowed else "active", "remaining_majors": max(0, earliest_major - new_major)})
        else:
            allowed = new_major >= earliest_major
            if not allowed:
                diags.append(Diagnostic("error", "DEPRECATION_WINDOW_VIOLATION",
                                        f"field {name!r} removed in {new_schema.version} before {earliest}", name))
            windows.append({"field": name, "deprecated_in": old_schema.version, "earliest_removal": earliest,
                            "present_in_new": False, "removal_allowed": allowed,
                            "status": "removed_after_window" if allowed else "removed_early",
                            "remaining_majors": 0 if allowed else max(0, earliest_major - new_major)})
    newly_deprecated: list[tuple[str, str]] = []
    for name in sorted(new_map):
        item = new_map[name]
        if not item.deprecated or (name in old_map and old_map[name].deprecated):
            continue
        earliest = f"{new_major + deprecation_window}.0.0"
        windows.append({"field": name, "deprecated_in": new_schema.version, "earliest_removal": earliest,
                        "present_in_new": True, "removal_allowed": False, "status": "active",
                        "remaining_majors": deprecation_window})
        newly_deprecated.append((name, earliest))
    windows.sort(key=lambda entry: (entry["field"], entry["deprecated_in"]))
    breaking = [entry for entry in classified["changes"] if entry["severity"] == "breaking"]
    phase_rank = {"preflight": 0, "expand": 1, "migrate": 2, "deprecation": 3, "verify": 4}
    raw_steps: list[tuple[int, str, str, dict[str, Any]]] = []

    def add_step(phase: str, kind: str, field: str, action: str, is_breaking: bool, reason: str) -> None:
        raw_steps.append((phase_rank[phase], field, kind, {"phase": phase, "kind": kind, "field": field,
                                                           "action": action, "breaking": is_breaking, "reason": reason}))

    if breaking and not classified["version_bump_ok"]:
        add_step("preflight", "version_bump", "_schema",
                 f"bump schema major from {old_schema.version} to {old_major + 1}.0.0 before release",
                 False, "breaking changes require a new major version")
    for entry in breaking:
        kind, field = entry["kind"], entry["field"]
        if kind == "added":
            action = f"backfill new required field {field!r} with a default or relax it to optional before rollout"
        elif kind == "removed":
            action = f"deprecate {field!r} for at least {deprecation_window} full major(s) and dual-emit it"
        elif kind == "renamed":
            action = f"keep alias {entry.get('old_name', field)!r} mapped to {field!r} and dual-read both names"
        elif kind == "retyped":
            action = f"add a coercion adapter for {field!r} from {entry.get('old_type')} to {entry.get('new_type')} and dual-write"
        elif kind == "requiredness":
            action = f"backfill {field!r} on existing records before enforcing required"
        elif kind == "enum":
            action = f"stage enum change on {field!r}: stop emitting removed values and add a legacy fallback"
        else:
            action = f"migrate {field!r} for breaking change {kind!r}"
        add_step("expand" if kind in ("added", "removed", "renamed") else "migrate", kind, field, action, True, entry["reason"])
    for name, earliest in newly_deprecated:
        add_step("deprecation", "deprecation", name, f"announce deprecation of {name!r}; earliest removal is {earliest}",
                 False, f"deprecation starts at schema version {new_schema.version}")
    if breaking:
        add_step("verify", "verify", "_schema",
                 "run shadow validation against both schemas and confirm no unresolved breaking changes",
                 False, "breaking changes require staged verification")
    raw_steps.sort(key=lambda item: (item[0], item[1], item[2]))
    steps = [{"step": index, **payload} for index, (_, _, _, payload) in enumerate(raw_steps, start=1)]
    return {"ok": True, "ready": not any(d.severity == "error" for d in diags),
            "from_version": old_schema.version, "to_version": new_schema.version,
            "change_class": classified["change_class"], "breaking_count": len(breaking),
            "version_bump_ok": classified["version_bump_ok"], "deprecation_window_majors": deprecation_window,
            "steps": steps, "deprecation_windows": windows, "reasons": classified["reasons"],
            "diagnostics": [item.to_dict() for item in diags],
            "errors": [item.format() for item in diags if item.severity == "error"],
            "warnings": [item.format() for item in diags if item.severity == "warning"]}
```

## Tests

### Input

```yaml
old_version: 2.0.0
new_version: 3.0.0
producer_version: 2.0.0
consumer_version: 1.4.2
```

### Expected

```yaml
valid: true
change_class: breaking
backward_compatible: false
full_compatible: false
ready: true
```

```python
import copy


def _base_old():
    return {"name": "Customer", "version": "2.0.0", "fields": [
        {"name": "id", "type": "string", "required": True, "tags": ["immutable"]},
        {"name": "email", "type": "string", "required": True},
        {"name": "handle", "type": "string", "required": False},
        {"name": "legacy_code", "type": "string", "required": False, "deprecated": True},
        {"name": "tier", "type": "string", "required": False, "enum": ["free", "pro"], "default": "free"}]}


def _breaking_new():
    return {"name": "Customer", "version": "3.0.0", "fields": [
        {"name": "id", "type": "string", "required": True, "tags": ["immutable"]},
        {"name": "email", "type": "integer", "required": True},
        {"name": "region", "type": "string", "required": True},
        {"name": "tier", "type": "string", "required": True, "enum": ["free"]},
        {"name": "username", "type": "string", "required": False, "aliases": ["handle"]}]}


def _codes(report):
    return {item["code"] for item in report["diagnostics"]}


def test_validate_schema_accepts_valid_schema():
    report = validate_schema(_base_old())
    assert report["ok"] is True and report["valid"] is True and report["errors"] == []
    assert (report["record"], report["version"], report["field_count"]) == ("Customer", "2.0.0", 5)
    assert _codes(report) == {"FIELD_DEPRECATED"} and len(report["warnings"]) == 1
    schema = Schema("Order", "1.2.3", (FieldSpec("id", "string", required=True, tags=("immutable",)),
                                       FieldSpec("note", "string", has_default=True, default="n/a")))
    assert validate_schema(schema)["ok"] is True and validate_schema(schema)["field_count"] == 2


def test_validate_schema_rejects_invalid_schemas():
    cases = [
        ({"name": "Broken", "version": "1.0.0", "fields": [
            {"name": "email", "type": "string"}, {"name": "id", "type": "string", "required": True},
            {"name": "id", "type": "string", "required": True}]}, {"DUPLICATE_FIELD_NAME", "REQUIRED_AFTER_OPTIONAL"}),
        ({"name": "9bad", "version": "2.0", "fields": [{"name": "Bad-Name", "type": "uuid"}]},
         {"INVALID_RECORD_NAME", "INVALID_VERSION", "INVALID_FIELD_NAME", "INVALID_TYPE"}),
        ({"name": "BadDefaults", "version": "1.0.0", "fields": [
            {"name": "nick", "type": "string", "default": 5, "constraints": {"min_length": 1, "unique": True, "pattern": "["}},
            {"name": "age", "type": "integer", "constraints": {"min_length": 2}},
            {"name": "tier", "type": "string", "enum": ["free"], "default": "pro"}]},
         {"DEFAULT_TYPE_MISMATCH", "UNSUPPORTED_CONSTRAINT", "INVALID_CONSTRAINT", "DEFAULT_NOT_IN_ENUM"}),
        ({"name": "Rules", "version": "1.0.0", "fields": [
            {"name": "id", "type": "string", "required": True, "tags": ["immutable", "mystery"], "deprecated": True},
            {"name": "tier", "type": "string", "enum": ["free", "free", 3], "aliases": ["id", "Bad"]}]},
         {"TAG_REQUIREMENT", "INVALID_TAG", "DUPLICATE_ENUM_VALUE", "ENUM_TYPE_MISMATCH", "INVALID_ALIAS", "ALIAS_CONFLICT"}),
        ({"name": "X", "version": "1.0.0", "fields": [
            {"name": "id", "type": "string", "required": True, "default": "x"},
            {"name": "tags", "type": "array", "enum": ["a"], "required": "yes", "extra": 1}]},
         {"DEFAULT_ON_REQUIRED", "ENUM_UNSUPPORTED_TYPE", "INVALID_REQUIRED", "UNSUPPORTED_FIELD_KEY"}),
        ({"name": "R", "version": "1.0.0", "extra": True, "fields": [
            {"name": "n", "type": "integer", "constraints": {"minimum": 5, "maximum": 1}}]},
         {"UNSUPPORTED_SCHEMA_KEY", "CONSTRAINT_RANGE"}),
    ]
    for schema, expected in cases:
        report = validate_schema(schema)
        assert report["ok"] is False and expected <= _codes(report), (expected, _codes(report))
    assert _codes(validate_schema(None)) == {"INVALID_SCHEMA"}
    assert _codes(validate_schema({"name": "X", "version": "1.0.0", "fields": []})) == {"NO_FIELDS"}
    assert "INVALID_FIELDS" in _codes(validate_schema({"name": "X", "version": "1.0.0", "fields": "nope"}))


def test_classify_change_minor_and_breaking():
    old = _base_old()
    new = copy.deepcopy(old)
    new["version"] = "2.1.0"
    new["fields"].append({"name": "nickname", "type": "string", "required": False})
    new["fields"][-2]["default"], new["fields"][-2]["enum"] = "pro", ["free", "pro", "enterprise"]
    minor = classify_change(old, new)
    assert minor["ok"] is True and minor["change_class"] == "minor"
    assert minor["required_bump"] == "minor" and minor["version_bump_ok"] is True
    assert {item["kind"] for item in minor["changes"]} == {"added", "default", "enum"}
    assert all(item["backward_compatible"] and item["forward_compatible"] and item["severity"] != "breaking"
               for item in minor["changes"])
    report = classify_change(old, _breaking_new())
    assert report["ok"] is True and report["change_class"] == "breaking"
    assert report["required_bump"] == "major" and report["version_bump_ok"] is True
    assert {"added", "removed", "renamed", "retyped", "requiredness", "enum"} <= {i["kind"] for i in report["changes"]}
    rename = [item for item in report["changes"] if item["kind"] == "renamed"][0]
    assert (rename["old_name"], rename["new_name"]) == ("handle", "username")
    assert rename["forward_compatible"] is True and rename["backward_compatible"] is False
    removal = [item for item in report["changes"] if item["kind"] == "removed"][0]
    assert removal["forward_compatible"] is True and removal["backward_compatible"] is False
    assert report["reasons"] == [item["reason"] for item in report["changes"]]


def test_classify_change_safe_and_version_bump_rules():
    old = {"name": "Note", "version": "2.0.0", "fields": [
        {"name": "id", "type": "string", "required": True}, {"name": "body", "type": "string", "required": True}]}
    safe = copy.deepcopy(old)
    safe["version"], safe["fields"][1]["required"] = "2.0.1", False
    safe_report = classify_change(old, safe)
    assert (safe_report["change_class"], safe_report["required_bump"], safe_report["version_bump_ok"]) == ("safe", "patch", True)
    unchanged = classify_change(old, old)
    assert unchanged["change_class"] == "none" and unchanged["reasons"] == []
    insufficient = _breaking_new()
    insufficient["version"] = "2.1.0"
    broken_bump = classify_change(_base_old(), insufficient)
    assert broken_bump["change_class"] == "breaking" and broken_bump["version_bump_ok"] is False
    minor_no_bump = copy.deepcopy(old)
    minor_no_bump["fields"].append({"name": "extra", "type": "string", "required": False})
    assert classify_change(old, minor_no_bump)["version_bump_ok"] is False
    downgrade = copy.deepcopy(old)
    downgrade["version"] = "1.9.0"
    assert classify_change(old, downgrade)["version_bump_ok"] is False
    assert classify_change(None, old)["ok"] is False and classify_change(old, None)["change_class"] == "invalid"


def test_assess_evolution_schema_verdicts():
    old = _base_old()
    identical = assess_evolution(old, copy.deepcopy(old))
    assert identical["ok"] is True and identical["mode"] == "schema"
    assert identical["full_compatible"] is True and identical["verdict"] == "full"
    assert identical["reasons"] == ["no schema changes detected"]
    breaking = assess_evolution(old, _breaking_new())
    assert (breaking["backward_compatible"], breaking["forward_compatible"], breaking["full_compatible"],
            breaking["compatible"], breaking["verdict"]) == (False, False, False, False, "incompatible")
    assert any("changed type" in reason for reason in breaking["reasons"])
    removal_old = {"name": "Item", "version": "1.0.0", "fields": [
        {"name": "id", "type": "string", "required": True}, {"name": "note", "type": "string", "required": False}]}
    removal_new = copy.deepcopy(removal_old)
    removal_new["version"] = "1.0.1"
    removal_new["fields"].pop()
    removal = assess_evolution(removal_old, removal_new)
    assert (removal["backward_compatible"], removal["forward_compatible"], removal["verdict"]) == (False, True, "forward")
    assert any("note" in reason for reason in removal["reasons"])
    rename_old = {"name": "Item", "version": "1.0.0", "fields": [
        {"name": "id", "type": "string", "required": True}, {"name": "handle", "type": "string", "required": False}]}
    rename_new = copy.deepcopy(rename_old)
    rename_new["version"] = "1.0.1"
    rename_new["fields"][1] = {"name": "username", "type": "string", "required": False, "aliases": ["handle"]}
    rename = assess_evolution(rename_old, rename_new)
    assert (rename["backward_compatible"], rename["forward_compatible"], rename["verdict"]) == (False, True, "forward")
    optional_old = {"name": "Item", "version": "1.0.0", "fields": [{"name": "id", "type": "string", "required": True}]}
    optional_new = copy.deepcopy(optional_old)
    optional_new["fields"].append({"name": "note", "type": "string", "required": False})
    added = assess_evolution(optional_old, optional_new)
    assert added["full_compatible"] is True and added["verdict"] == "full"
    required_new = copy.deepcopy(optional_new)
    required_new["version"], required_new["fields"][1]["required"] = "2.0.0", True
    required = assess_evolution(optional_new, required_new)
    assert required["backward_compatible"] is False and required["forward_compatible"] is False
    assert assess_evolution(old, None)["ok"] is False


def test_assess_evolution_version_window():
    mixed = assess_evolution(producer_version="2.0.0", consumer_version="1.4.2")
    assert mixed["ok"] is True and mixed["mode"] == "versions"
    assert (mixed["backward_compatible"], mixed["forward_compatible"], mixed["full_compatible"],
            mixed["compatible"], mixed["verdict"]) == (True, False, False, True, "backward")
    assert mixed["major_gap"] == 1 and mixed["sunset_fields"] == [] and mixed["reasons"]
    same = assess_evolution(producer_version="2.1.0", consumer_version="2.0.0")
    assert same["full_compatible"] is True and same["verdict"] == "full"
    ahead = assess_evolution(producer_version="1.0.0", consumer_version="2.0.0")
    assert (ahead["backward_compatible"], ahead["forward_compatible"], ahead["verdict"]) == (False, True, "forward")
    assert any("ahead" in reason for reason in ahead["backward_reasons"])
    too_old = assess_evolution(producer_version="2.0.0", consumer_version="0.9.0")
    assert too_old["verdict"] == "incompatible" and not too_old["backward_compatible"]
    assert assess_evolution(producer_version="5.0.0", consumer_version="4.0.0")["verdict"] == "incompatible"
    assert assess_evolution("2.0.0", "1.4.2") == mixed
    invalid = assess_evolution(producer_version="2.0", consumer_version="1.4.2")
    assert invalid["ok"] is False and invalid["verdict"] == "invalid"
    assert "INVALID_VERSION" in {item["code"] for item in invalid["diagnostics"]}
    both = assess_evolution(_base_old(), _base_old(), producer_version="2.0.0", consumer_version="2.0.0")
    assert both["ok"] is False and "INVALID_ARGUMENTS" in {item["code"] for item in both["diagnostics"]}
    assert assess_evolution(producer_version="2.0.0")["ok"] is False
    empty = assess_evolution()
    assert empty["ok"] is False and empty["mode"] == "invalid"


def test_migration_plan_breaking_steps():
    plan = migration_plan(_base_old(), _breaking_new())
    assert plan["ok"] is True and plan["ready"] is True and plan["errors"] == []
    assert plan["change_class"] == "breaking" and plan["breaking_count"] == 6
    assert [item["step"] for item in plan["steps"]] == list(range(1, len(plan["steps"]) + 1))
    phase_order = {"preflight": 0, "expand": 1, "migrate": 2, "deprecation": 3, "verify": 4}
    ranks = [phase_order[item["phase"]] for item in plan["steps"]]
    assert ranks == sorted(ranks) and plan["steps"][-1]["phase"] == "verify"
    assert all(item["kind"] != "version_bump" for item in plan["steps"])
    rename_step = [item for item in plan["steps"] if item["kind"] == "renamed"][0]
    assert rename_step["field"] == "username" and "alias 'handle'" in rename_step["action"]
    retype_step = [item for item in plan["steps"] if item["kind"] == "retyped"][0]
    assert "coercion adapter" in retype_step["action"]
    assert any(item["kind"] == "removed" and "deprecate 'legacy_code'" in item["action"] for item in plan["steps"])
    window = [item for item in plan["deprecation_windows"] if item["field"] == "legacy_code"][0]
    assert (window["status"], window["removal_allowed"], window["earliest_removal"]) == ("removed_after_window", True, "3.0.0")
    assert plan == migration_plan(_base_old(), _breaking_new())


def test_migration_plan_version_bump_and_early_removal():
    new = _breaking_new()
    new["version"] = "2.1.0"
    plan = migration_plan(_base_old(), new)
    assert plan["ok"] is True and plan["version_bump_ok"] is False and plan["ready"] is False
    assert (plan["steps"][0]["phase"], plan["steps"][0]["kind"]) == ("preflight", "version_bump")
    assert "3.0.0" in plan["steps"][0]["action"]
    assert any(item["code"] == "DEPRECATION_WINDOW_VIOLATION" for item in plan["diagnostics"])
    window = [item for item in plan["deprecation_windows"] if item["field"] == "legacy_code"][0]
    assert (window["status"], window["removal_allowed"], window["remaining_majors"]) == ("removed_early", False, 1)


def test_migration_plan_deprecation_window_accounting():
    old = _base_old()
    active = copy.deepcopy(old)
    active["version"] = "2.1.0"
    active["fields"].append({"name": "nickname", "type": "string", "required": False})
    active_plan = migration_plan(old, active)
    assert active_plan["ready"] is True
    active_window = [item for item in active_plan["deprecation_windows"] if item["field"] == "legacy_code"][0]
    assert (active_window["status"], active_window["remaining_majors"], active_window["present_in_new"]) == ("active", 1, True)
    eligible = copy.deepcopy(old)
    eligible["version"] = "3.0.0"
    eligible_window = [item for item in migration_plan(old, eligible)["deprecation_windows"] if item["field"] == "legacy_code"][0]
    assert (eligible_window["status"], eligible_window["removal_allowed"], eligible_window["remaining_majors"]) == ("eligible", True, 0)
    early = copy.deepcopy(old)
    early["version"] = "2.1.0"
    early["fields"] = [item for item in early["fields"] if item["name"] != "legacy_code"]
    early_plan = migration_plan(old, early)
    early_window = [item for item in early_plan["deprecation_windows"] if item["field"] == "legacy_code"][0]
    assert early_plan["ready"] is False and early_window["status"] == "removed_early"
    assert any("DEPRECATION_WINDOW_VIOLATION" in error for error in early_plan["errors"])
    base = {"name": "Small", "version": "2.0.0", "fields": [
        {"name": "id", "type": "string", "required": True}, {"name": "note", "type": "string", "required": False}]}
    deprecated = copy.deepcopy(base)
    deprecated["version"] = "2.1.0"
    deprecated["fields"][1]["deprecated"] = True
    dep_plan = migration_plan(base, deprecated)
    dep_window = [item for item in dep_plan["deprecation_windows"] if item["field"] == "note"][0]
    assert (dep_window["deprecated_in"], dep_window["earliest_removal"], dep_window["remaining_majors"],
            dep_window["status"]) == ("2.1.0", "3.0.0", 1, "active")
    dep_step = [item for item in dep_plan["steps"] if item["kind"] == "deprecation"][0]
    assert dep_step["breaking"] is False and "note" in dep_step["action"]
    zero_window = [item for item in migration_plan(old, old, deprecation_window=0)["deprecation_windows"]
                   if item["field"] == "legacy_code"][0]
    assert zero_window["status"] == "eligible" and zero_window["remaining_majors"] == 0


def test_migration_plan_invalid_inputs_and_immutability():
    invalid = migration_plan(None, _base_old())
    assert invalid["ok"] is False and invalid["steps"] == []
    assert "INVALID_SCHEMA" in {item["code"] for item in invalid["diagnostics"]}
    negative = migration_plan(_base_old(), _base_old(), deprecation_window=-1)
    assert negative["ok"] is False and negative["diagnostics"][0]["code"] == "INVALID_DEPRECATION_WINDOW"
    assert migration_plan(_base_old(), _base_old(), deprecation_window=True)["ok"] is False
    old, new = _base_old(), _breaking_new()
    old_snapshot, new_snapshot = copy.deepcopy(old), copy.deepcopy(new)
    assert classify_change(old, new) == classify_change(old, new)
    assert migration_plan(old, new) == migration_plan(old, new)
    assert validate_schema(old) == validate_schema(old)
    assert old == old_snapshot and new == new_snapshot
```

## Examples

```python
v2 = {"name": "Order", "version": "2.0.0", "fields": [
    {"name": "order_id", "type": "string", "required": True, "tags": ["immutable"]},
    {"name": "customer_email", "type": "string", "required": True},
    {"name": "status", "type": "string", "required": False, "enum": ["new", "paid"], "default": "new"},
    {"name": "legacy_ref", "type": "string", "required": False, "deprecated": True}]}
v3 = {"name": "Order", "version": "3.0.0", "fields": [
    {"name": "order_id", "type": "string", "required": True, "tags": ["immutable"]},
    {"name": "customer_email", "type": "string", "required": True},
    {"name": "channel", "type": "string", "required": True},
    {"name": "status", "type": "string", "required": True, "enum": ["new", "paid", "shipped"]}]}
report = validate_schema(v2)
print("validate", report["ok"], report["field_count"])
classified = classify_change(v2, v3)
print("classify", classified["change_class"], len(classified["changes"]))
evolution = assess_evolution(producer_version="2.0.0", consumer_version="1.4.2")
print("window", evolution["verdict"], evolution["backward_compatible"], evolution["forward_compatible"])
plan = migration_plan(v2, v3)
print("plan", plan["ready"], len(plan["steps"]), [step["phase"] for step in plan["steps"]])
# validate True 4
# classify breaking 5
# window backward True False
# plan True 4 ['expand', 'expand', 'migrate', 'verify']
```

## Conformance

- `validate_schema` accepts mappings and `Schema` objects, returns record,
  version, field count, and structured diagnostics, and rejects non-mappings
  with `INVALID_SCHEMA`. Invalid names, types, versions, ordering, duplicates,
  keys, constraints, tags, aliases, enums, and defaults yield documented codes.
- `classify_change` detects added, removed, renamed, retyped, requiredness,
  default, enum, and deprecation changes deterministically and reports the
  highest severity plus bump compliance.
- `assess_evolution` returns directional schema verdicts and version-window
  verdicts with ordered reasons and structured errors for bad arguments.
- `migration_plan` emits steps numbered from one in phase order, adds preflight
  major-bump and verification steps when needed, names field techniques, and
  accounts for active, eligible, removed-after-window, and removed-early fields.
- All functions are deterministic, offline, stdlib-only, and non-mutating.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Non-object schema | `INVALID_SCHEMA` | Pass a mapping or `Schema` instance |
| Bad record, field, or alias identifier | `INVALID_RECORD_NAME` / `INVALID_FIELD_NAME` / `INVALID_ALIAS` | Follow the identifier grammar |
| Invalid semantic version | `INVALID_VERSION` | Use strict `MAJOR.MINOR.PATCH` without leading zeros |
| Duplicate or misordered fields | `DUPLICATE_FIELD_NAME` / `REQUIRED_AFTER_OPTIONAL` | Unique names, required fields first |
| Unknown type or key | `INVALID_TYPE` / `UNSUPPORTED_SCHEMA_KEY` / `UNSUPPORTED_FIELD_KEY` | Use supported types and keys |
| Bad constraint | `UNSUPPORTED_CONSTRAINT` / `INVALID_CONSTRAINT` / `CONSTRAINT_RANGE` | Use type-specific valid bounds |
| Tag violation | `TAG_REQUIREMENT` / `INVALID_TAG` / `DUPLICATE_TAG` | Unique allowed tags, immutable required |
| Alias collision | `ALIAS_CONFLICT` / `DUPLICATE_ALIAS` | Keep aliases unique and non-colliding |
| Bad enum or default | `INVALID_ENUM` / `ENUM_TYPE_MISMATCH` / `DUPLICATE_ENUM_VALUE` / `DEFAULT_*` | Match type and enum values |
| Insufficient version bump | `version_bump_ok: false` | Bump to match the change class |
| Early deprecation removal | `DEPRECATION_WINDOW_VIOLATION` | Keep field until earliest removal major |
| Invalid deprecation window | `INVALID_DEPRECATION_WINDOW` | Pass a non-negative integer |

## Quick Reference

- `validate_schema(schema)`: structured validation report with `ok`/`valid`.
- `classify_change(old, new)`: changes, `change_class`, and bump check.
- `assess_evolution(old, new, *, producer_version=None, consumer_version=None)`:
  directional compatibility verdicts in schema or version mode.
- `migration_plan(old, new, *, deprecation_window=1)`: ordered steps and
  deprecation window accounting with early-removal diagnostics.
- `parse_version`, `Schema`, `FieldSpec`, `Diagnostic`, `SchemaError`: parser,
  model, and error types.
- `PUBLISHED_MAJORS`, `COMPATIBILITY_WINDOW`, `DEPRECATION_WINDOW_MAJORS`,
  `SUPPORTED_TYPES`, `ALLOWED_TAGS`: contract constants.

## Related Modules

- [Cursor Pagination Contract](./contract.mam)
- [Webhook Delivery Contract](./webhook-contract.mam)
- [Idempotency Key Contract](./idempotency-contract.mam)
- [Contract System](../system.mam)
- [Contract README](../README.md)

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Spec](../../../../spec/SPEC.md)
- [Contract Templates](../../../templates/contract/)
- [Examples Index](../../README.md)
