---
# MAM Metadata
id: example-command-extension
name: Command Palette Extension Point
version: 2.0.0
type: extension

author: MAM Team

description: >
  Extension point for dynamically contributed command palette entries.
  Extensions register namespaced command descriptors with titles, categories,
  required capabilities, argument schemas, permissions, ownership, and host API
  ranges. The host enforces namespace and duplicate conflicts, checks visibility
  and enablement, validates arguments, and invokes handlers deterministically
  with structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - extension
  - commands
  - palette

dependencies: []

capabilities:
  - register_command
  - unregister_command
  - invoke_command
  - list_commands

permissions:
  filesystem:
    - read
---

# Command Palette Extension Point

## Purpose

A command palette is only useful when extensions can add entries without
editing the host. This module defines the extension point: each command has a
namespaced identifier, a human title, a category, a set of required capability
tokens that decide enablement, an optional permission set, a typed argument
schema, an optional host API range, and an owning extension.

The host makes every decision explicit. Namespace ownership prevents one
extension from squatting on another's prefix. Visibility checks hide commands
whose capabilities are absent. Invocation refuses incompatible commands,
missing permissions, unknown arguments, and invalid values using structured
diagnostics instead of partial execution.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| command_id | string | Yes | Namespaced id such as `report.export` |
| title | string | Yes | Display title, 1 to 80 characters, single line |
| category | string | Yes | Palette group matching `[a-z][a-z0-9_-]*` |
| owner | string | Yes | Extension id that owns the command namespace |
| handler | callable | Yes | Function receiving one invocation context dictionary |
| when | list | No | Capability tokens required for enablement |
| permissions | list | No | Permission tokens the caller must be granted |
| args_schema | object | No | Mapping of argument names to typed specifications |
| host_api_range | string | No | Comparator range, default `>=1.0.0 <2.0.0` |
| description | string | No | Human-readable summary of the command |
| args | object | No | Invocation arguments validated against the schema |
| context | object | No | Caller capabilities, grants, and actor metadata |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| registration | object | Public descriptor with compatibility and schema copy |
| removed | boolean | `true` when `unregister_command` removed the command |
| commands | list | Catalogue ordered by category then command id |
| invocation | object | Command id, title, category, owner, actor, args, value |

## Capabilities

### register_command

Validate id, namespace, title, category, owner, capabilities, permissions,
argument schema, host API range syntax, handler callability, and namespace
ownership before storing a descriptor.

### unregister_command

Remove a command by id, optionally enforcing owner identity; release namespace
ownership when the last command in that namespace is removed.

### invoke_command

Check existence, host compatibility, enablement capabilities, permission
grants, and argument validity, then invoke the handler with a deterministic
context dictionary and return a structured invocation record.

### list_commands

Return copied descriptors ordered by category and id, with availability flags,
missing capability details, and optional filters for category, capabilities,
permissions, and visibility.

## Command Contract

A command handler receives one dictionary argument:

```text
{
  "command_id": "acme.markdown.export",
  "args": {"pretty": true, "target": "docs/"},
  "actor": "alice",
  "capabilities": ["viewer"],
  "grants": ["filesystem.write"],
  "owner": "com.acme.docs",
  "category": "reports"
}
```

The host guarantees that:

- the handler runs only after compatibility, enablement, permissions, and
  argument validation all succeed;
- `args` contains validated values plus applied defaults, with unknown keys
  rejected before invocation;
- capabilities and grants are sorted lists, and the context is fresh per call;
- an exception raised by the handler becomes `CommandError` with code
  `handler_failed` and a diagnostic carrying the exception class;
- the returned value is placed unchanged in the invocation result.

A handler guarantees that:

- it is deterministic for the same context and performs no network or
  filesystem I/O on the host's behalf;
- it does not retain or mutate the context after returning;
- it returns a value that the caller can serialise or inspect.

## Namespace, Conflict, and Compatibility Rules

- A command id has at least two dot-separated segments; every segment matches
  `[a-z][a-z0-9-]*`, for example `report.export` or `acme.markdown.export`.
- The first segment is the namespace. The first successful registration binds
  that namespace to its owner. Another owner registering any command under the
  bound namespace fails with `namespace_conflict` and leaves the registry
  unchanged.
- Command ids are globally unique. Re-registering an existing id fails with
  `duplicate_command` even for the same owner; unregister first to replace it.
- Removing the last command in a namespace releases ownership so another
  extension may claim it later.
- `host_api_range` is parsed strictly from comparators `>=`, `>`, `<=`, `<`,
  `=` applied to `MAJOR.MINOR.PATCH` versions. Registration accepts any
  syntactically valid range; incompatibility with the host is evaluated at
  invocation and listing with `compatible: false`, not rejected at load time.
- The default host API range is `>=1.0.0 <2.0.0` and the default host API
  version is `1.4.0`.

## Rules

- `owner` matches `^[a-z0-9][a-z0-9._-]*$`; `category` matches
  `^[a-z][a-z0-9_-]*$`; capabilities match `^[a-z][a-z0-9_.-]*$`; permission
  tokens match `^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)*$`.
- `when` and `permissions` are lists of strings without duplicates and are
  stored in sorted canonical order. Capabilities and grants supplied in an
  invocation context may be any set-like collection and are deduplicated.
- Titles are non-empty, at most 80 characters after trimming, and contain no
  control characters or newlines.
- Argument names match `^[a-z][a-z0-9_]*$`. Each specification allows only
  `type`, `required`, `choices`, `default`, `description`, `min`, and `max`.
- Argument types are `string`, `integer`, `number`, and `boolean`; booleans are
  never accepted as integers or numbers, and non-finite numbers are rejected.
- `min` and `max` apply only to integer and number arguments, require matching
  types, and must satisfy `min <= max`. `default` must satisfy the type,
  choices, and bounds. A required argument may not declare a default.
- Invocation argument failures raise `invalid_arguments` with all diagnostics
  collected in sorted argument-name order, followed by unknown arguments in
  sorted order. No handler runs when any diagnostic exists.
- Visibility and enablement require host compatibility plus every `when`
  capability. Invocation additionally requires every declared permission grant.
- `list_commands(visible_only=True)` returns only commands that are compatible
  and enabled for the supplied capabilities. `require_permissions` filters to
  commands whose declared permissions are a subset of the supplied grants.
- A rejected registration or invocation leaves registry state unchanged;
  catalogue entries and argument schemas are defensive copies.
- No filesystem, network, clock, or environment access occurs in any capability.

## Workflow

```mermaid
flowchart TD
    A[extension declares command] --> B[register_command]
    B --> C{descriptor and schema valid}
    C -->|no| R[reject atomically]
    C -->|yes| D{command_id unique}
    D -->|no| R
    D -->|yes| E{namespace free or owned by same owner}
    E -->|no| R
    E -->|yes| F[store command and bind namespace]
    F --> G[list_commands filters]
    G --> H[capability availability and compatibility flags]
    F --> I[invoke_command]
    I --> J{command known and compatible}
    J -->|no| X[raise unknown or incompatible]
    J -->|yes| K{required capabilities present}
    K -->|no| Y[raise command_unavailable]
    K -->|yes| L{permission grants present}
    L -->|no| Z[raise permission_denied]
    L -->|yes| M{argument schema valid}
    M -->|no| W[raise invalid_arguments with diagnostics]
    M -->|yes| N[invoke handler with context]
    N --> O{handler raised}
    O -->|yes| V[raise handler_failed]
    O -->|no| P[return structured invocation]
```

## Python

```python
from __future__ import annotations

import copy
import math
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

HOST_API = "1.4.0"
HOST_API_RANGE = ">=1.0.0 <2.0.0"
ARG_TYPES = ("string", "integer", "number", "boolean")
SCHEMA_KEYS = ("type", "required", "choices", "default", "description", "min", "max")
COMMAND_ID = re.compile(r"^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$")
NAMESPACE = re.compile(r"^[a-z][a-z0-9-]*$")
OWNER = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
CATEGORY = re.compile(r"^[a-z][a-z0-9_-]*$")
CAPABILITY = re.compile(r"^[a-z][a-z0-9_.-]*$")
PERMISSION = re.compile(r"^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)*$")
ARG_NAME = re.compile(r"^[a-z][a-z0-9_]*$")
VERSION = re.compile(r"^\d+\.\d+\.\d+$")
CONSTRAINT = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")


@dataclass(frozen=True)
class Diagnostic:
    """Structured message describing a validation or invocation problem."""

    code: str
    severity: str
    message: str
    command_id: Optional[str] = None
    arg: Optional[str] = None
    context: Mapping[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"code": self.code, "severity": self.severity, "message": self.message,
                "command_id": self.command_id, "arg": self.arg, "context": dict(self.context)}


class CommandError(ValueError):
    """Structured error raised for rejected command operations."""

    def __init__(self, code: str, message: str, diagnostics: Iterable[Diagnostic] = ()) -> None:
        super().__init__(message)
        self.code = code
        self.diagnostics: Tuple[Diagnostic, ...] = tuple(diagnostics)

    def to_dict(self) -> Dict[str, Any]:
        """Return a serialisable error description."""
        return {"code": self.code, "message": str(self),
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def _error(code: str, message: str, command_id: Optional[str] = None,
           arg: Optional[str] = None, **context: Any) -> CommandError:
    """Build a structured error carrying one diagnostic."""
    return CommandError(code, message, [Diagnostic(code, "error", message, command_id, arg, context)])


def _version_tuple(version: str, code: str = "invalid_host_api") -> Tuple[int, int, int]:
    """Parse a strict MAJOR.MINOR.PATCH version string."""
    if not isinstance(version, str) or not VERSION.match(version):
        raise _error(code, f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    major, minor, patch = (int(part) for part in version.split("."))
    return major, minor, patch


def _parse_range(spec: str) -> List[Tuple[str, Tuple[int, int, int]]]:
    """Parse a comparator range string strictly."""
    if not isinstance(spec, str) or not spec.strip():
        raise _error("invalid_host_api_range", "host_api_range must be a non-empty string")
    constraints: List[Tuple[str, Tuple[int, int, int]]] = []
    position = 0
    for match in CONSTRAINT.finditer(spec):
        if spec[position:match.start()].strip():
            raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
        constraints.append((match.group(1), _version_tuple(match.group(2), "invalid_host_api_range")))
        position = match.end()
    if spec[position:].strip() or not constraints:
        raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
    return constraints


def _range_contains(spec: str, version: str) -> bool:
    """Return True when version satisfies every comparator in spec."""
    current = _version_tuple(version)
    for operator, target in _parse_range(spec):
        order = (current > target) - (current < target)
        if operator == ">=" and order < 0 or operator == ">" and order <= 0:
            return False
        if operator == "<=" and order > 0 or operator == "<" and order >= 0 or operator == "=" and order != 0:
            return False
    return True


def _validate_command_id(command_id: Any) -> str:
    """Validate and return a namespaced command identifier."""
    if not isinstance(command_id, str) or not COMMAND_ID.match(command_id):
        raise _error("invalid_command_id",
                     f"command_id {command_id!r} must have dot-separated [a-z][a-z0-9-]* segments",
                     command_id if isinstance(command_id, str) else None)
    return command_id


def _validate_owner(owner: Any) -> str:
    """Validate and return an owning extension identifier."""
    if not isinstance(owner, str) or not OWNER.match(owner):
        raise _error("invalid_owner", f"owner {owner!r} must match [a-z0-9][a-z0-9._-]*")
    return owner


def _token_list(values: Any, pattern: re.Pattern[str], code: str, label: str) -> Tuple[str, ...]:
    """Validate a duplicate-free list of tokens and return a sorted tuple."""
    if isinstance(values, (str, bytes)) or not isinstance(values, (list, tuple)):
        raise _error(code, f"{label} must be a list of strings")
    if len(set(values)) != len(values):
        raise _error(code, f"{label} must not contain duplicates")
    if any(not isinstance(item, str) or not pattern.match(item) for item in values):
        raise _error(code, f"every entry in {label} must match the allowed pattern")
    return tuple(sorted(values))


def _type_ok(value: Any, type_name: str) -> bool:
    """Return True when a value matches an argument schema type."""
    if type_name == "string":
        return isinstance(value, str)
    if type_name == "boolean":
        return isinstance(value, bool)
    if type_name == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if type_name == "number":
        return (isinstance(value, (int, float)) and not isinstance(value, bool)
                and math.isfinite(value))
    return False


def _typed_equal(left: Any, right: Any) -> bool:
    """Compare two schema-typed values without bool and int conflation."""
    if isinstance(left, bool) or isinstance(right, bool):
        return type(left) is type(right) and left == right
    if isinstance(left, (int, float)) and isinstance(right, (int, float)):
        return left == right
    return type(left) is type(right) and left == right


def _normalize_args_schema(schema: Any) -> Dict[str, Dict[str, Any]]:
    """Validate and normalize an argument schema mapping."""
    if schema is None:
        return {}
    if not isinstance(schema, Mapping):
        raise _error("invalid_args_schema", "args_schema must be a mapping")
    for name in schema:
        if not isinstance(name, str) or not ARG_NAME.match(name):
            raise _error("invalid_args_schema",
                         f"argument name {name!r} must match [a-z][a-z0-9_]*",
                         arg=name if isinstance(name, str) else None)
    normalized: Dict[str, Dict[str, Any]] = {}
    for name in sorted(schema):
        spec = schema[name]
        if not isinstance(spec, Mapping):
            raise _error("invalid_args_schema", f"spec for {name!r} must be a mapping", arg=name)
        unknown = sorted(set(spec) - set(SCHEMA_KEYS))
        if unknown:
            raise _error("invalid_args_schema", f"spec for {name!r} has unknown keys {unknown}",
                         arg=name, unknown_keys=unknown)
        type_name = spec.get("type")
        if type_name not in ARG_TYPES:
            raise _error("invalid_args_schema", f"argument {name!r} type must be one of {ARG_TYPES}",
                         arg=name, type=type_name)
        required = spec.get("required", False)
        if not isinstance(required, bool):
            raise _error("invalid_args_schema", f"argument {name!r} required must be boolean", arg=name)
        description = spec.get("description", "")
        if not isinstance(description, str):
            raise _error("invalid_args_schema", f"argument {name!r} description must be a string", arg=name)
        entry: Dict[str, Any] = {"type": type_name, "required": required, "description": description}
        if "choices" in spec:
            choices = spec["choices"]
            if isinstance(choices, (str, bytes)) or not isinstance(choices, (list, tuple)) or not choices:
                raise _error("invalid_args_schema", f"argument {name!r} choices must be a non-empty list", arg=name)
            if any(not _type_ok(choice, type_name) for choice in choices):
                raise _error("invalid_args_schema",
                             f"argument {name!r} choices must match type {type_name!r}", arg=name)
            entry["choices"] = list(choices)
        if "min" in spec or "max" in spec:
            if type_name not in ("integer", "number"):
                raise _error("invalid_args_schema", f"argument {name!r} bounds require integer or number", arg=name)
            lower = spec.get("min")
            upper = spec.get("max")
            if lower is not None and not _type_ok(lower, type_name):
                raise _error("invalid_args_schema", f"argument {name!r} min must match type {type_name!r}", arg=name)
            if upper is not None and not _type_ok(upper, type_name):
                raise _error("invalid_args_schema", f"argument {name!r} max must match type {type_name!r}", arg=name)
            if lower is not None and upper is not None and lower > upper:
                raise _error("invalid_args_schema", f"argument {name!r} min must not exceed max", arg=name)
            if lower is not None:
                entry["min"] = lower
            if upper is not None:
                entry["max"] = upper
        if "default" in spec:
            if required:
                raise _error("invalid_args_schema", f"required argument {name!r} may not declare a default", arg=name)
            default = spec["default"]
            if not _type_ok(default, type_name):
                raise _error("invalid_args_schema",
                             f"argument {name!r} default must match type {type_name!r}", arg=name)
            if "choices" in entry and not any(_typed_equal(default, c) for c in entry["choices"]):
                raise _error("invalid_args_schema", f"argument {name!r} default must be one of its choices", arg=name)
            if "min" in entry and default < entry["min"]:
                raise _error("invalid_args_schema", f"argument {name!r} default is below min", arg=name)
            if "max" in entry and default > entry["max"]:
                raise _error("invalid_args_schema", f"argument {name!r} default is above max", arg=name)
            entry["default"] = default
        normalized[name] = entry
    return normalized


@dataclass(frozen=True)
class CommandDescriptor:
    """Registration record; the handler is never exposed publicly."""

    command_id: str
    title: str
    category: str
    owner: str
    when: Tuple[str, ...]
    permissions: Tuple[str, ...]
    args_schema: Mapping[str, Mapping[str, Any]]
    host_api_range: str
    handler: Callable[[Dict[str, Any]], Any]
    description: str

    def public(self, host_api: str) -> Dict[str, Any]:
        """Return a defensive public descriptor with live compatibility."""
        return {"command_id": self.command_id, "title": self.title, "category": self.category,
                "owner": self.owner, "when": list(self.when), "permissions": list(self.permissions),
                "args_schema": copy.deepcopy(dict(self.args_schema)),
                "host_api_range": self.host_api_range, "description": self.description,
                "compatible": _range_contains(self.host_api_range, host_api)}


def _context_tokens(raw: Any, pattern: re.Pattern[str], label: str) -> Tuple[str, ...]:
    """Normalize set-like capability or grant tokens from an invocation context."""
    if raw is None:
        return ()
    if isinstance(raw, (str, bytes)) or not isinstance(raw, (list, tuple, set, frozenset)):
        raise _error("invalid_context", f"context {label} must be a collection of strings")
    tokens = list(raw)
    if any(not isinstance(token, str) or not pattern.match(token) for token in tokens):
        raise _error("invalid_context", f"context {label} contains an invalid token")
    return tuple(sorted(set(tokens)))


def _normalize_context(context: Any) -> Tuple[Tuple[str, ...], Tuple[str, ...], str]:
    """Validate invocation context and return capabilities, grants, and actor."""
    if context is None:
        context = {}
    if not isinstance(context, Mapping):
        raise _error("invalid_context", "context must be a mapping or None")
    capabilities = _context_tokens(context.get("capabilities", ()), CAPABILITY, "capabilities")
    grants = _context_tokens(context.get("grants", ()), PERMISSION, "grants")
    actor = context.get("actor", "anonymous")
    if not isinstance(actor, str) or not actor.strip():
        raise _error("invalid_context", "context actor must be a non-empty string")
    return capabilities, grants, actor.strip()


def _validate_arguments(entry: CommandDescriptor, args: Mapping[str, Any]) -> Dict[str, Any]:
    """Validate invocation arguments and return normalized values with defaults."""
    schema = entry.args_schema
    diagnostics: List[Diagnostic] = []
    normalized: Dict[str, Any] = {}
    for name in sorted(schema):
        spec = schema[name]
        if name not in args:
            if "default" in spec:
                normalized[name] = copy.deepcopy(spec["default"])
            elif spec["required"]:
                diagnostics.append(Diagnostic("missing_argument", "error",
                                              f"argument {name!r} is required",
                                              entry.command_id, name))
            continue
        value = args[name]
        type_name = spec["type"]
        if not _type_ok(value, type_name):
            diagnostics.append(Diagnostic("invalid_argument_type", "error",
                                          f"argument {name!r} must be of type {type_name}",
                                          entry.command_id, name, {"expected": type_name}))
            continue
        if "choices" in spec and not any(_typed_equal(value, choice) for choice in spec["choices"]):
            diagnostics.append(Diagnostic("invalid_argument_choice", "error",
                                          f"argument {name!r} must be one of {spec['choices']}",
                                          entry.command_id, name, {"choices": list(spec["choices"])}))
        if "min" in spec and value < spec["min"]:
            diagnostics.append(Diagnostic("invalid_argument_range", "error",
                                          f"argument {name!r} must be >= {spec['min']}",
                                          entry.command_id, name, {"min": spec["min"]}))
        if "max" in spec and value > spec["max"]:
            diagnostics.append(Diagnostic("invalid_argument_range", "error",
                                          f"argument {name!r} must be <= {spec['max']}",
                                          entry.command_id, name, {"max": spec["max"]}))
        normalized[name] = copy.deepcopy(value)
    for name in sorted(set(args) - set(schema)):
        diagnostics.append(Diagnostic("unknown_argument", "error",
                                      f"argument {name!r} is not declared by {entry.command_id}",
                                      entry.command_id, name))
    if diagnostics:
        raise CommandError("invalid_arguments",
                           f"command {entry.command_id!r} has {len(diagnostics)} argument error(s)",
                           diagnostics)
    return normalized


class CommandRegistry:
    """Host-side registry and invoker for dynamically contributed commands."""

    def __init__(self, host_api: str = HOST_API, api_range: str = HOST_API_RANGE) -> None:
        _version_tuple(host_api)
        _parse_range(api_range)
        self.host_api = host_api
        self.api_range = api_range
        self._entries: Dict[str, CommandDescriptor] = {}
        self._namespaces: Dict[str, str] = {}

    def register_command(self, command_id: str, title: str, category: str, owner: str,
                         handler: Callable[[Dict[str, Any]], Any],
                         when: Sequence[str] = (), args_schema: Optional[Mapping[str, Any]] = None,
                         host_api_range: str = HOST_API_RANGE,
                         permissions: Sequence[str] = (), description: str = "") -> Dict[str, Any]:
        """Register a command after validating contract, namespace, and schema."""
        _validate_command_id(command_id)
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 80:
            raise _error("invalid_title", "title must be 1 to 80 non-whitespace characters", command_id)
        if any(ord(ch) < 32 or ord(ch) == 127 for ch in title):
            raise _error("invalid_title", "title must not contain control characters or newlines", command_id)
        clean_title = title.strip()
        if not isinstance(category, str) or not CATEGORY.match(category):
            raise _error("invalid_category", f"category {category!r} must match [a-z][a-z0-9_-]*", command_id)
        _validate_owner(owner)
        canonical_when = _token_list(when, CAPABILITY, "invalid_when", "when")
        canonical_permissions = _token_list(permissions, PERMISSION, "invalid_permissions", "permissions")
        normalized_schema = _normalize_args_schema(args_schema)
        _parse_range(host_api_range)
        if not callable(handler):
            raise _error("invalid_handler", "handler must be callable", command_id)
        if not isinstance(description, str):
            raise _error("invalid_description", "description must be a string", command_id)
        if command_id in self._entries:
            existing = self._entries[command_id]
            raise _error("duplicate_command",
                         f"command {command_id!r} is already registered by {existing.owner}",
                         command_id, existing_owner=existing.owner)
        namespace = command_id.split(".", 1)[0]
        namespace_owner = self._namespaces.get(namespace)
        if namespace_owner is not None and namespace_owner != owner:
            raise _error("namespace_conflict",
                         f"namespace {namespace!r} is owned by {namespace_owner}, not {owner}",
                         command_id, namespace=namespace, existing_owner=namespace_owner,
                         requested_owner=owner)
        entry = CommandDescriptor(command_id, clean_title, category, owner, canonical_when,
                                  canonical_permissions, normalized_schema, host_api_range,
                                  handler, description)
        self._entries[command_id] = entry
        self._namespaces.setdefault(namespace, owner)
        return entry.public(self.host_api)

    def unregister_command(self, command_id: str, owner: Optional[str] = None) -> bool:
        """Remove a command, optionally enforcing ownership, and release namespaces."""
        _validate_command_id(command_id)
        entry = self._entries.get(command_id)
        if entry is None:
            return False
        if owner is not None:
            _validate_owner(owner)
            if entry.owner != owner:
                raise _error("ownership_mismatch",
                             f"command {command_id!r} is owned by {entry.owner}, not {owner}",
                             command_id, owner=entry.owner, requested_owner=owner)
        del self._entries[command_id]
        namespace = command_id.split(".", 1)[0]
        if not any(item.command_id.split(".", 1)[0] == namespace for item in self._entries.values()):
            self._namespaces.pop(namespace, None)
        return True

    def list_commands(self, category: Optional[str] = None,
                      capabilities: Optional[Sequence[str]] = None,
                      require_permissions: Optional[Sequence[str]] = None,
                      visible_only: bool = False) -> List[Dict[str, Any]]:
        """Return copied descriptors ordered by category then command id."""
        if category is not None and (not isinstance(category, str) or not CATEGORY.match(category)):
            raise _error("invalid_category", f"category {category!r} must match [a-z][a-z0-9_-]*")
        cap_list = () if capabilities is None else _token_list(
            capabilities, CAPABILITY, "invalid_capabilities", "capabilities")
        perm_filter = None if require_permissions is None else _token_list(
            require_permissions, PERMISSION, "invalid_permissions", "require_permissions")
        cap_set = set(cap_list)
        ordered = sorted(self._entries.values(), key=lambda e: (e.category, e.command_id))
        listed: List[Dict[str, Any]] = []
        for entry in ordered:
            if category is not None and entry.category != category:
                continue
            if perm_filter is not None and not set(entry.permissions).issubset(set(perm_filter)):
                continue
            public = entry.public(self.host_api)
            missing = [cap for cap in entry.when if cap not in cap_set]
            public["missing_capabilities"] = missing
            public["available"] = public["compatible"] and not missing
            if visible_only and not public["available"]:
                continue
            listed.append(public)
        return listed

    def invoke_command(self, command_id: str, args: Optional[Mapping[str, Any]] = None,
                       context: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
        """Validate and invoke one command, returning a structured result."""
        _validate_command_id(command_id)
        if args is not None and not isinstance(args, Mapping):
            raise _error("invalid_arguments", "args must be a mapping or None", command_id)
        capabilities, grants, actor = _normalize_context(context)
        entry = self._entries.get(command_id)
        if entry is None:
            raise _error("unknown_command", f"command {command_id!r} is not registered", command_id)
        if not _range_contains(entry.host_api_range, self.host_api):
            raise _error("incompatible_host_api",
                         f"command {command_id!r} supports {entry.host_api_range}, host is {self.host_api}",
                         command_id, host_api=self.host_api, host_api_range=entry.host_api_range)
        cap_set, grant_set = set(capabilities), set(grants)
        missing_caps = [cap for cap in entry.when if cap not in cap_set]
        if missing_caps:
            raise _error("command_unavailable",
                         f"command {command_id!r} is disabled; missing capabilities {missing_caps}",
                         command_id, missing_capabilities=missing_caps)
        missing_grants = [perm for perm in entry.permissions if perm not in grant_set]
        if missing_grants:
            raise _error("permission_denied",
                         f"command {command_id!r} requires permissions {missing_grants}",
                         command_id, missing_permissions=missing_grants)
        normalized = _validate_arguments(entry, args or {})
        handler_context = {"command_id": entry.command_id, "args": copy.deepcopy(normalized),
                           "actor": actor, "capabilities": list(capabilities),
                           "grants": list(grants), "owner": entry.owner, "category": entry.category}
        try:
            value = entry.handler(handler_context)
        except Exception as exc:
            message = f"command {command_id!r} failed: {type(exc).__name__}: {exc}"
            diagnostic = Diagnostic("handler_failed", "error", message, command_id,
                                    None, {"exception": type(exc).__name__})
            raise CommandError("handler_failed", message, [diagnostic]) from exc
        return {"command_id": entry.command_id, "title": entry.title, "category": entry.category,
                "owner": entry.owner, "actor": actor, "args": normalized, "value": value}


def _export_report(context: Dict[str, Any]) -> str:
    """Built-in report export handler."""
    args = context["args"]
    return f"exported:{args['format']}:compact={str(args['compact']).lower()}"


def _preview_report(context: Dict[str, Any]) -> str:
    """Built-in report preview handler."""
    return f"preview:{context['args']['rows']}:rows"


def _clear_cache(context: Dict[str, Any]) -> str:
    """Built-in workspace cache handler."""
    return f"cleared:{context['actor']}"


def build_host() -> CommandRegistry:
    """Build a host with built-in report and workspace commands."""
    registry = CommandRegistry()
    registry.register_command(
        "report.export", "Export Report", "reports", "mam.core.reports", _export_report,
        args_schema={"format": {"type": "string", "required": True, "choices": ["json", "csv"],
                                "description": "Output format"},
                     "compact": {"type": "boolean", "default": False}},
        permissions=["filesystem.write"], description="Export a report")
    registry.register_command(
        "report.preview", "Preview Report", "reports", "mam.core.reports", _preview_report,
        when=["viewer"], args_schema={"rows": {"type": "integer", "default": 10, "min": 1, "max": 100}},
        description="Preview a report")
    registry.register_command(
        "workspace.clear-cache", "Clear Workspace Cache", "workspace", "mam.core.workspace",
        _clear_cache, when=["viewer", "editor"], permissions=["workspace.admin"],
        description="Clear cached workspace artifacts")
    return registry
```

## Tests

### Input

```yaml
command_id: acme.markdown.export
title: Export Markdown
category: reports
owner: com.acme.docs
when: [viewer]
permissions: [filesystem.write]
args_schema:
  target: {type: string, required: true}
  pretty: {type: boolean, default: true}
host_api_range: ">=1.0.0 <2.0.0"
```

### Expected

```yaml
accepted: true
invoked: true
normalized_args: {pretty: true, target: docs/}
```

```python
def test_builtin_catalogue_order_filters_and_copies():
    host = build_host()
    listed = host.list_commands()
    assert [item["command_id"] for item in listed] == [
        "report.export", "report.preview", "workspace.clear-cache"]
    assert [item["category"] for item in listed] == ["reports", "reports", "workspace"]
    assert all("handler" not in item for item in listed)
    assert [item["command_id"] for item in host.list_commands(category="workspace")] == [
        "workspace.clear-cache"]
    visible = host.list_commands(capabilities=["viewer"], visible_only=True)
    assert [item["command_id"] for item in visible] == ["report.export", "report.preview"]
    assert visible[0]["available"] is True
    assert visible[1]["missing_capabilities"] == []
    hidden = host.list_commands(visible_only=True)
    assert [item["command_id"] for item in hidden] == ["report.export"]
    assert [item["command_id"] for item in host.list_commands(capabilities=["editor"])] == [
        "report.export", "report.preview", "workspace.clear-cache"]
    editor_only = [item for item in host.list_commands(capabilities=["editor"]) if item["command_id"] == "workspace.clear-cache"][0]
    assert editor_only["available"] is False and editor_only["missing_capabilities"] == ["viewer"]
    assert [item["command_id"] for item in host.list_commands(require_permissions=["filesystem.write", "workspace.admin"])] == [
        "report.export", "report.preview", "workspace.clear-cache"]
    listed[0]["title"] = "tampered"
    listed[0]["when"].append("tampered")
    listed[0]["args_schema"]["format"]["choices"].append("xml")
    listed.clear()
    fresh = host.list_commands()
    assert len(fresh) == 3
    assert fresh[0]["title"] == "Export Report"
    assert fresh[0]["when"] == []
    assert fresh[0]["args_schema"]["format"]["choices"] == ["json", "csv"]


def test_duplicate_command_is_rejected_atomically():
    host = build_host()
    before = host.list_commands()
    try:
        host.register_command("report.export", "Other Export", "reports", "mam.core.reports",
                              lambda context: "other")
    except CommandError as exc:
        assert exc.code == "duplicate_command"
        assert exc.diagnostics[0].context["existing_owner"] == "mam.core.reports"
    else:
        raise AssertionError("expected duplicate_command")
    assert host.list_commands() == before


def test_namespace_ownership_conflict_and_release_cycle():
    host = CommandRegistry()

    def handler(context):
        return context["command_id"]

    host.register_command("acme.export", "Export", "reports", "com.acme.docs", handler)
    host.register_command("acme.preview", "Preview", "reports", "com.acme.docs", handler)
    try:
        host.register_command("acme.delete", "Delete", "reports", "com.other.app", handler)
    except CommandError as exc:
        assert exc.code == "namespace_conflict"
        details = exc.diagnostics[0].context
        assert details == {"namespace": "acme", "existing_owner": "com.acme.docs",
                           "requested_owner": "com.other.app"}
    else:
        raise AssertionError("expected namespace_conflict")
    assert sorted(host.list_commands()[i]["command_id"] for i in range(2)) == ["acme.export", "acme.preview"]
    assert host.unregister_command("acme.export", owner="com.acme.docs") is True
    try:
        host.register_command("acme.delete", "Delete", "reports", "com.other.app", handler)
    except CommandError as exc:
        assert exc.code == "namespace_conflict"
    else:
        raise AssertionError("namespace must stay owned while preview remains")
    assert host.unregister_command("acme.preview") is True
    host.register_command("acme.delete", "Delete", "reports", "com.other.app", handler)
    assert [item["owner"] for item in host.list_commands()] == ["com.other.app"]
    host.register_command("other.export", "Export", "reports", "com.acme.docs", handler)


def test_invalid_registration_inputs_use_stable_codes():
    host = CommandRegistry()
    ok = lambda context: None
    base = dict(command_id="acme.rule", title="Rule", category="reports", owner="com.acme",
                handler=ok)
    cases = [
        ("invalid_command_id", dict(base, command_id="single")),
        ("invalid_command_id", dict(base, command_id="Acme.Rule")),
        ("invalid_command_id", dict(base, command_id="acme..rule")),
        ("invalid_command_id", dict(base, command_id="acme.rule.")),
        ("invalid_command_id", dict(base, command_id="acme.Rule")),
        ("invalid_title", dict(base, title="")),
        ("invalid_title", dict(base, title="   ")),
        ("invalid_title", dict(base, title="x" * 81)),
        ("invalid_title", dict(base, title="line\nbreak")),
        ("invalid_category", dict(base, category="Reports")),
        ("invalid_category", dict(base, category="bad category")),
        ("invalid_owner", dict(base, owner="Com.Acme")),
        ("invalid_owner", dict(base, owner="")),
        ("invalid_when", dict(base, when="viewer")),
        ("invalid_when", dict(base, when=["viewer", "viewer"])),
        ("invalid_when", dict(base, when=["Viewer"])),
        ("invalid_permissions", dict(base, permissions="filesystem.write")),
        ("invalid_permissions", dict(base, permissions=["filesystem.write", "filesystem.write"])),
        ("invalid_permissions", dict(base, permissions=["file write"])),
        ("invalid_args_schema", dict(base, args_schema=[])),
        ("invalid_args_schema", dict(base, args_schema={"Target": {"type": "string"}})),
        ("invalid_args_schema", dict(base, args_schema={"target": "string"})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "text"}})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "string", "extra": 1}})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "string", "required": "yes"}})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "string", "description": 5}})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "string", "choices": []}})),
        ("invalid_args_schema", dict(base, args_schema={"target": {"type": "string", "choices": "ab"}})),
        ("invalid_args_schema", dict(base, args_schema={"count": {"type": "integer", "choices": ["1"]}})),
        ("invalid_args_schema", dict(base, args_schema={"count": {"type": "integer", "min": "0"}})),
        ("invalid_host_api_range", dict(base, host_api_range="~1.2.0")),
        ("invalid_handler", dict(base, handler="nope")),
        ("invalid_description", dict(base, description=42)),
    ]
    for expected_code, kwargs in cases:
        try:
            host.register_command(**kwargs)
        except CommandError as exc:
            assert exc.code == expected_code, (expected_code, exc.code, kwargs)
            assert exc.diagnostics[0].severity == "error"
        else:
            raise AssertionError(f"expected {expected_code} for {kwargs}")
    assert host.list_commands() == []


def test_args_schema_validation_edges():
    host = CommandRegistry()
    valid = {
        "flag": {"type": "boolean", "default": False},
        "name": {"type": "string", "required": True, "choices": ["a", "b"]},
        "ratio": {"type": "number", "default": 0.5, "min": 0, "max": 1},
        "size": {"type": "integer", "default": 2, "min": 1, "max": 4},
    }
    host.register_command("acme.tool", "Tool", "tools", "com.acme", lambda ctx: ctx["args"], args_schema=valid)
    listed = host.list_commands()[0]["args_schema"]
    assert listed["name"] == {"type": "string", "required": True, "description": "", "choices": ["a", "b"]}
    assert listed["size"]["min"] == 1 and listed["size"]["max"] == 4
    assert listed["ratio"]["default"] == 0.5
    bad_schemas = [
        {"x": {"type": "string", "required": True, "default": "a"}},
        {"x": {"type": "integer", "default": True}},
        {"x": {"type": "integer", "default": 1.5}},
        {"x": {"type": "number", "default": float("inf")}},
        {"x": {"type": "string", "default": "c", "choices": ["a", "b"]}},
        {"x": {"type": "integer", "min": 5, "max": 2}},
        {"x": {"type": "integer", "min": 1, "max": 5, "default": 6}},
        {"x": {"type": "integer", "min": 1, "max": 5, "default": 0}},
        {"x": {"type": "boolean", "min": 0}},
        {"x": {"type": "number", "min": True}},
        {"x": {"type": "number", "max": False}},
        {"x": {"type": "number", "default": True}},
    ]
    for schema in bad_schemas:
        try:
            host.register_command("acme.bad", "Bad", "tools", "com.acme", lambda ctx: None, args_schema=schema)
        except CommandError as exc:
            assert exc.code == "invalid_args_schema", schema
            assert exc.diagnostics[0].arg == "x"
        else:
            raise AssertionError(f"expected invalid_args_schema for {schema}")
    assert len(host.list_commands()) == 1


def test_successful_invocation_applies_defaults_and_context():
    host = build_host()
    captured: Dict[str, Any] = {}

    def handler(context):
        captured.update(context)
        return {"rows": context["args"]["limit"], "by": context["actor"]}

    host.register_command(
        "acme.notes.export", "Export Notes", "notes", "com.acme.notes", handler,
        when=["viewer", "editor"], permissions=["filesystem.write", "notes.export"],
        args_schema={"format": {"type": "string", "required": True, "choices": ["md", "txt"]},
                     "limit": {"type": "integer", "default": 25, "min": 1, "max": 100}},
        description="Export notes")
    result = host.invoke_command(
        "acme.notes.export", {"format": "md"},
        {"capabilities": {"editor", "viewer", "viewer"}, "grants": ["notes.export", "filesystem.write"],
         "actor": " alice "})
    assert result == {"command_id": "acme.notes.export", "title": "Export Notes",
                      "category": "notes", "owner": "com.acme.notes", "actor": "alice",
                      "args": {"format": "md", "limit": 25},
                      "value": {"rows": 25, "by": "alice"}}
    assert captured == {"command_id": "acme.notes.export", "args": {"format": "md", "limit": 25},
                        "actor": "alice", "capabilities": ["editor", "viewer"],
                        "grants": ["filesystem.write", "notes.export"],
                        "owner": "com.acme.notes", "category": "notes"}
    builtin = host.invoke_command("report.export", {"format": "csv"},
                                  {"grants": ["filesystem.write"], "actor": "bob"})
    assert builtin["value"] == "exported:csv:compact=false"
    assert builtin["args"] == {"format": "csv", "compact": False}
    preview = host.invoke_command("report.preview", context={"capabilities": ["viewer"]})
    assert preview["value"] == "preview:10:rows"
    default_context = host.invoke_command("report.export", {"format": "json"},
                                          {"grants": ["filesystem.write"]})
    assert default_context["actor"] == "anonymous"


def test_invocation_enablement_permission_compatibility_and_unknown():
    host = build_host()
    try:
        host.invoke_command("report.missing")
    except CommandError as exc:
        assert exc.code == "unknown_command"
    else:
        raise AssertionError("expected unknown_command")
    try:
        host.invoke_command("report.preview", context={"capabilities": ["editor"]})
    except CommandError as exc:
        assert exc.code == "command_unavailable"
        assert exc.diagnostics[0].context["missing_capabilities"] == ["viewer"]
    else:
        raise AssertionError("expected command_unavailable")
    try:
        host.invoke_command("report.export", {"format": "json"}, context={"grants": []})
    except CommandError as exc:
        assert exc.code == "permission_denied"
        assert exc.diagnostics[0].context["missing_permissions"] == ["filesystem.write"]
    else:
        raise AssertionError("expected permission_denied")
    try:
        host.invoke_command("workspace.clear-cache",
                            context={"capabilities": ["viewer", "editor"], "grants": ["filesystem.write"]})
    except CommandError as exc:
        assert exc.code == "permission_denied"
        assert exc.diagnostics[0].context["missing_permissions"] == ["workspace.admin"]
    else:
        raise AssertionError("expected permission_denied for admin grant")
    cleared = host.invoke_command("workspace.clear-cache",
                                  context={"capabilities": ["viewer", "editor"],
                                           "grants": ["workspace.admin"], "actor": "carol"})
    assert cleared["value"] == "cleared:carol"

    host.register_command("future.cmd", "Future", "tools", "com.future", lambda ctx: "future",
                          host_api_range=">=2.0.0 <3.0.0")
    try:
        host.invoke_command("future.cmd")
    except CommandError as exc:
        assert exc.code == "incompatible_host_api"
        assert exc.diagnostics[0].context == {"host_api": "1.4.0", "host_api_range": ">=2.0.0 <3.0.0"}
    else:
        raise AssertionError("expected incompatible_host_api")
    listed = host.list_commands(category="tools")[0]
    assert listed["compatible"] is False and listed["available"] is False
    assert host.list_commands(category="tools", visible_only=True) == []
    host.host_api = "2.2.0"
    assert host.invoke_command("future.cmd")["value"] == "future"
    assert host.list_commands(category="tools", visible_only=True)[0]["available"] is True


def test_argument_validation_collects_all_diagnostics_in_order():
    host = build_host()
    valid_caps = {"capabilities": ["viewer"]}
    try:
        host.invoke_command("report.preview", {"rows": "ten", "zeta": 1, "alpha": 2}, valid_caps)
    except CommandError as exc:
        assert exc.code == "invalid_arguments"
        assert [(d.arg, d.code) for d in exc.diagnostics] == [
            ("rows", "invalid_argument_type"), ("alpha", "unknown_argument"), ("zeta", "unknown_argument")]
        assert exc.diagnostics[0].context == {"expected": "integer"}
    else:
        raise AssertionError("expected invalid_arguments")
    host.register_command(
        "acme.check", "Check", "tools", "com.acme", lambda ctx: ctx["args"],
        args_schema={"count": {"type": "integer", "required": True, "min": 1, "max": 10},
                     "mode": {"type": "string", "choices": ["fast", "safe"]},
                     "ratio": {"type": "number", "min": 0.0, "max": 1.0},
                     "flag": {"type": "boolean", "default": False},
                     "label": {"type": "string"}})
    try:
        host.invoke_command("acme.check", {"count": 11, "mode": "turbo", "ratio": 1.5})
    except CommandError as exc:
        assert exc.code == "invalid_arguments"
        assert [(d.arg, d.code) for d in exc.diagnostics] == [
            ("count", "invalid_argument_range"), ("mode", "invalid_argument_choice"),
            ("ratio", "invalid_argument_range")]
    else:
        raise AssertionError("expected invalid_arguments")
    try:
        host.invoke_command("acme.check", {"count": True, "mode": 1, "ratio": "x", "flag": 1, "label": 7})
    except CommandError as exc:
        assert [(d.arg, d.code) for d in exc.diagnostics] == [
            ("count", "invalid_argument_type"), ("flag", "invalid_argument_type"),
            ("label", "invalid_argument_type"), ("mode", "invalid_argument_type"),
            ("ratio", "invalid_argument_type")]
    else:
        raise AssertionError("expected type diagnostics")
    try:
        host.invoke_command("acme.check", {})
    except CommandError as exc:
        assert [(d.arg, d.code) for d in exc.diagnostics] == [("count", "missing_argument")]
    else:
        raise AssertionError("expected missing_argument")
    ok = host.invoke_command("acme.check", {"count": 1, "mode": "fast", "ratio": 1})
    assert ok["args"] == {"count": 1, "mode": "fast", "ratio": 1, "flag": False}
    wrong_shape = host.invoke_command("report.export", {"format": "json"},
                                      {"grants": ["filesystem.write"]})
    assert wrong_shape["args"] == {"format": "json", "compact": False}
    for bad_args in [[("format", "json")], "format=json", 5]:
        try:
            host.invoke_command("report.export", bad_args)
        except CommandError as exc:
            assert exc.code == "invalid_arguments"
        else:
            raise AssertionError(f"expected invalid_arguments for {bad_args!r}")


def test_handler_failure_is_wrapped_with_diagnostic():
    host = CommandRegistry()

    def broken(context):
        raise RuntimeError("boom")

    host.register_command("acme.broken", "Broken", "tools", "com.acme", broken)
    try:
        host.invoke_command("acme.broken")
    except CommandError as exc:
        assert exc.code == "handler_failed"
        assert len(exc.diagnostics) == 1
        diagnostic = exc.diagnostics[0]
        assert diagnostic.code == "handler_failed"
        assert diagnostic.severity == "error"
        assert diagnostic.context == {"exception": "RuntimeError"}
        assert "boom" in diagnostic.message
    else:
        raise AssertionError("expected handler_failed")


def test_context_validation_rejects_bad_shapes_and_tokens():
    host = build_host()
    bad_contexts = [
        "viewer",
        ["viewer"],
        {"capabilities": "viewer"},
        {"capabilities": ["Viewer"]},
        {"capabilities": [1]},
        {"grants": "filesystem.write"},
        {"grants": ["filesystem.write", "filesystem.write", "Bad Grant"]},
        {"grants": ["file write"]},
        {"actor": ""},
        {"actor": "   "},
        {"actor": 5},
    ]
    for context in bad_contexts:
        try:
            host.invoke_command("report.preview", context=context)
        except CommandError as exc:
            assert exc.code == "invalid_context", context
        else:
            raise AssertionError(f"expected invalid_context for {context!r}")
    mapped = host.invoke_command("report.preview", context={"capabilities": ["viewer"]})
    assert mapped["command_id"] == "report.preview"
    for bad_id in ["Report.Preview", "single", "", None]:
        try:
            host.invoke_command(bad_id)
        except CommandError as exc:
            assert exc.code == "invalid_command_id"
        else:
            raise AssertionError(f"expected invalid_command_id for {bad_id!r}")


def test_unregister_ownership_validation_and_namespace_release():
    host = build_host()
    try:
        host.unregister_command("report.preview", owner="mam.core.workspace")
    except CommandError as exc:
        assert exc.code == "ownership_mismatch"
    else:
        raise AssertionError("expected ownership_mismatch")
    assert "report.preview" in [item["command_id"] for item in host.list_commands()]
    assert host.unregister_command("report.preview", owner="mam.core.reports") is True
    assert host.unregister_command("report.preview") is False
    assert "report.preview" not in [item["command_id"] for item in host.list_commands()]
    try:
        host.unregister_command("report.export", owner="mam.core.workspace")
    except CommandError as exc:
        assert exc.code == "ownership_mismatch"
        assert exc.diagnostics[0].context == {"owner": "mam.core.reports",
                                              "requested_owner": "mam.core.workspace"}
    else:
        raise AssertionError("expected ownership_mismatch")
    try:
        host.unregister_command("report.export", owner="Bad Owner")
    except CommandError as exc:
        assert exc.code == "invalid_owner"
    else:
        raise AssertionError("expected invalid_owner")
    for bad in ["single", "Bad.Id", ""]:
        try:
            host.unregister_command(bad)
        except CommandError as exc:
            assert exc.code == "invalid_command_id"
        else:
            raise AssertionError(f"expected invalid_command_id for {bad!r}")
    host.register_command("report.preview", "Preview Report", "reports", "mam.core.reports",
                          lambda ctx: "preview")
    assert "report.preview" in [item["command_id"] for item in host.list_commands()]


def test_registration_order_does_not_change_listing_or_invocation():
    def build(order):
        registry = CommandRegistry()
        for command_id, category in order:
            registry.register_command(command_id, f"Title {command_id}", category, "com.acme",
                                      lambda ctx, cid=command_id: cid, when=["viewer"],
                                      args_schema={"n": {"type": "integer", "default": 1}})
        return registry

    forward = build([("acme.b", "beta"), ("acme.a", "beta"), ("acme.c", "alpha")])
    reverse = build([("acme.c", "alpha"), ("acme.a", "beta"), ("acme.b", "beta")])
    assert forward.list_commands() == reverse.list_commands()
    assert [item["command_id"] for item in forward.list_commands()] == [
        "acme.c", "acme.a", "acme.b"]
    context = {"capabilities": ["viewer"]}
    assert forward.invoke_command("acme.a", context=context) == reverse.invoke_command("acme.a", context=context)
    assert forward.invoke_command("acme.b", {"n": 4}, context)["args"] == {"n": 4}


def test_list_commands_validates_filters_and_returns_defensive_schema_copies():
    host = build_host()
    for kwargs in [
        dict(category="Reports"), dict(category=""),
        dict(capabilities="viewer"), dict(capabilities=["Viewer"]),
        dict(capabilities=["viewer", "viewer"]),
        dict(require_permissions="filesystem.write"),
        dict(require_permissions=["filesystem.write", "filesystem.write"]),
        dict(require_permissions=["file write"]),
    ]:
        try:
            host.list_commands(**kwargs)
        except CommandError as exc:
            assert exc.code in ("invalid_category", "invalid_capabilities", "invalid_permissions"), kwargs
        else:
            raise AssertionError(f"expected rejection for {kwargs}")
    listed = host.list_commands(category="reports")
    schema = listed[0]["args_schema"]
    schema["format"]["required"] = False
    schema["format"]["choices"].append("xml")
    fresh = host.list_commands(category="reports")[0]["args_schema"]
    assert fresh["format"]["required"] is True
    assert fresh["format"]["choices"] == ["json", "csv"]
    try:
        host.invoke_command("report.export", {"format": "xml"}, {"grants": ["filesystem.write"]})
    except CommandError as exc:
        assert exc.code == "invalid_arguments"
        assert exc.diagnostics[0].code == "invalid_argument_choice"
    else:
        raise AssertionError("schema mutation leaked into registry")
```

## Examples

```python
def main() -> None:
    host = build_host()

    def export_markdown(context):
        args = context["args"]
        return f"exported {args['target']} pretty={str(args['pretty']).lower()}"

    host.register_command(
        "acme.markdown.export", "Export Markdown", "reports", "com.acme.docs", export_markdown,
        when=["viewer"], permissions=["filesystem.write"],
        args_schema={"target": {"type": "string", "required": True},
                     "pretty": {"type": "boolean", "default": True}},
        description="Render a markdown bundle")
    host.register_command(
        "acme.markdown.preview", "Preview Markdown", "reports", "com.acme.docs",
        lambda context: f"preview {context['args']['target']}",
        when=["viewer"], args_schema={"target": {"type": "string", "required": True}},
        description="Preview a markdown bundle")
    try:
        host.register_command("acme.other", "Squat", "reports", "com.other.app", lambda context: None)
    except CommandError as exc:
        print("namespace refused:", exc.code)

    visible = host.list_commands(category="reports", capabilities=["viewer"], visible_only=True)
    print("visible reports:", [item["command_id"] for item in visible])
    hidden = host.list_commands(category="reports", visible_only=True)
    print("visible without caps:", [item["command_id"] for item in hidden])

    invoked = host.invoke_command(
        "acme.markdown.export", {"target": "docs/"},
        {"capabilities": ["viewer"], "grants": ["filesystem.write"], "actor": "alice"})
    print("invoked:", invoked["command_id"], invoked["args"], invoked["value"])

    for label, args, context in [
        ("missing arg", {}, {"capabilities": ["viewer"], "grants": ["filesystem.write"]}),
        ("bad arg", {"target": "docs/", "extra": 1}, {"capabilities": ["viewer"], "grants": ["filesystem.write"]}),
        ("no grant", {"target": "docs/"}, {"capabilities": ["viewer"]}),
        ("no capability", {"target": "docs/"}, {"grants": ["filesystem.write"]}),
    ]:
        try:
            host.invoke_command("acme.markdown.export", args, context)
        except CommandError as exc:
            codes = [item.code for item in exc.diagnostics]
            print(f"{label}:", exc.code, codes)


main()
# namespace refused: namespace_conflict
# visible reports: ['acme.markdown.export', 'acme.markdown.preview', 'report.export', 'report.preview']
# visible without caps: ['report.export']
# invoked: acme.markdown.export {'pretty': True, 'target': 'docs/'} exported docs/ pretty=true
# missing arg: invalid_arguments ['missing_argument']
# bad arg: invalid_arguments ['unknown_argument']
# no grant: permission_denied ['permission_denied']
# no capability: command_unavailable ['command_unavailable']
```

## Conformance

- Determinism: catalogue order is category then command id; invocation
  diagnostics process declared arguments in sorted name order, then unknown
  arguments in sorted order; tests register commands in opposite orders and
  compare listings and invocation results.
- Namespace integrity: the first registration binds a namespace to its owner;
  conflicts are rejected atomically with both owners in the diagnostic context;
  ownership is released only when the last command leaves the namespace.
- Visibility and permissions: listing reports `compatible`, `available`, and
  `missing_capabilities`; `visible_only` hides incompatible or disabled
  commands; invocation refuses unavailable commands and missing grants before
  argument validation.
- Argument safety: schemas are validated at registration; invocation rejects
  unknown keys, missing required arguments, wrong types (including booleans for
  integers and numbers), choice violations, and out-of-range values before any
  handler executes.
- Ownership: `unregister_command` can enforce owner identity and raises
  `ownership_mismatch` without removing the command.
- Isolation: catalogue entries, argument schemas, and invocation contexts are
  defensive copies; a handler exception is wrapped as `handler_failed`.
- Offline execution: only the standard library is used; no filesystem,
  network, clock, or environment access occurs.

## Failure Modes

| Code | Severity | Trigger | Host behaviour |
|------|----------|---------|----------------|
| `invalid_command_id` | error | Missing namespace, bad segments, or wrong type | Reject operation |
| `invalid_title` | error | Empty, over 80 characters, or control characters | Reject registration |
| `invalid_category` | error | Category fails `[a-z][a-z0-9_-]*` | Reject registration or listing |
| `invalid_owner` | error | Owner fails extension id pattern | Reject registration or unregistration |
| `invalid_when` / `invalid_permissions` | error | Non-list, duplicate, or bad tokens | Reject registration |
| `invalid_args_schema` | error | Unknown keys, bad type, choices, bounds, or default | Reject registration |
| `invalid_host_api_range` / `invalid_host_api` | error | Malformed range or host version | Reject operation |
| `invalid_handler` / `invalid_description` | error | Non-callable handler or non-string text | Reject registration |
| `duplicate_command` | error | Command id already registered | Reject, existing stays active |
| `namespace_conflict` | error | Namespace owned by another extension | Reject with both owners named |
| `ownership_mismatch` | error | Unregistration owner differs from command owner | Reject, command remains |
| `invalid_context` | error | Non-mapping context, bad tokens, or empty actor | Reject invocation |
| `unknown_command` | error | Command id not registered | Reject invocation |
| `incompatible_host_api` | error | Host version outside command range | Reject invocation |
| `command_unavailable` | error | Required `when` capability missing | Reject with missing capability list |
| `permission_denied` | error | Declared permission grant missing | Reject with missing permission list |
| `invalid_arguments` | error | Non-mapping args, unknown keys, missing or invalid values | Raise with all diagnostics, no handler call |
| `handler_failed` | error | Handler raised during invocation | Wrap with diagnostic carrying exception class |
| `invalid_capabilities` / `invalid_permissions` | error | Bad listing filter tokens | Reject listing request |

## Quick Reference

```text
registry = CommandRegistry(host_api="1.4.0")
registry.register_command("acme.export", "Export", "reports", "com.acme.docs", handler,
                          when=["viewer"], permissions=["filesystem.write"],
                          args_schema={"target": {"type": "string", "required": True}},
                          host_api_range=">=1.0.0 <2.0.0")
registry.unregister_command("acme.export", owner="com.acme.docs")  # -> bool
registry.list_commands(category="reports", capabilities=["viewer"],
                       require_permissions=["filesystem.write"], visible_only=True)
registry.invoke_command("acme.export", {"target": "docs/"},
                        {"capabilities": ["viewer"], "grants": ["filesystem.write"],
                         "actor": "alice"})
```

| Stage | Check | Error code |
|-------|-------|------------|
| Register | Pattern, schema, unique id, namespace owner | `invalid_*`, `duplicate_command`, `namespace_conflict` |
| List | Category, capability, permission filters | `invalid_category`, `invalid_capabilities`, `invalid_permissions` |
| Invoke | Exists, compatible, enabled, permitted | `unknown_command`, `incompatible_host_api`, `command_unavailable`, `permission_denied` |
| Invoke | Arguments against schema | `invalid_arguments` with diagnostics |
| Invoke | Handler execution | `handler_failed` |

## Related Modules

- [Lifecycle Hook Extension Point](lifecycle-hooks.mam) — ordered handlers with
  collect, continue, and abort policies.
- [Document Validator Extension Point](validator.mam) — aggregated diagnostics
  over document validation phases.
- [Storage Provider Extension Point](provider.mam) — provider selection with
  capability filters and injected-clock health.
- [Formatter Extension Point](extension.mam) — formatter registry with priority
  override semantics.
- [Extension System](../../system.mam) — composition root for this folder.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Extension templates](../../../templates/extension/)
- [Interface templates](../../../templates/interface/)
