---
# MAM Metadata
id: system
name: Basic System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the six basic utility modules into a validated, deterministic
  executable system with registry metadata, topology diagnostics, routing,
  inventory reporting, and offline demo orchestration.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system

dependencies:
  - name: hello-world
    version: ">=1.0.0"
  - name: calculator
    version: ">=1.0.0"
  - name: password-gen
    version: ">=1.0.0"
  - name: string-utils
    version: ">=1.0.0"
  - name: temperature
    version: ">=1.0.0"
  - name: text-transform
    version: ">=1.0.0"

capabilities:
  - orchestrate

permissions:
  filesystem:
    - read
---

# Basic System

## Purpose

Entry system that composes the six basic utility modules into one validated
pipeline: hello world, calculator, password generator, string utilities,
temperature converter, and text transform. The composition root owns a typed
module registry, validates duplicate ids, unknown dependencies, dangling edges,
cycles, and missing metadata, computes a deterministic topological order and
execution layers, and exposes validation, inventory, route, and demo modes.

Demo execution is completely offline and deterministic. Every handler works on
in-memory data only, consumes the shared payload, and returns structured
outputs recorded in an ordered trace. The demo password generator intentionally
produces a deterministic preview password rather than a cryptographic secret;
real secret generation belongs to the standalone password module.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `demo`, `validate`, `inventory`, or `route`; defaults to `demo` |
| payload | object | No | Offline input object merged over deterministic demo defaults |
| registry | list | No | Optional custom `ModuleSpec` sequence for validation and planning |
| edges | list | No | Optional explicit directed edges added to the plan graph |
| module_nodes | object | No | Optional mapping of module id to handler overrides for demo tests |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when validation and execution succeed, otherwise `error` |
| mode | string | Validated execution mode |
| modules | list | Module ids in deterministic dependency order |
| capabilities | list | System-level capabilities declared by this module |
| module_capabilities | object | Capability name mapped to providing module ids |
| edges | list | Graph edges as ordered `(source, target)` pairs |
| edge_records | list | Graph edges as `{source, target}` objects for serialization |
| dependencies | object | Module dependency metadata by module id |
| layers | list | Execution waves `{layer, modules}` derived from dependency depth |
| permissions | object | Union of module permission values by permission key |
| registry | list | Serialized module metadata: capabilities, inputs, outputs, permissions |
| inventory | object | Inventory summary returned by `inventory` mode |
| route | list | Deterministic per-module routing plan returned by `route` mode |
| diagnostics | list | Structured diagnostics with code, severity, message, and module |
| reason | string | First diagnostic message when `status` is `error`, otherwise null |
| trace | list | Ordered per-module execution records for `demo` mode |
| payload | object | Caller-supplied payload preserved unchanged for auditability |
| effective_payload | object | Demo payload after merging defaults with caller overrides |

## Modules

| Module id | Name | Capabilities | Inputs | Outputs |
|-----------|------|--------------|--------|---------|
| `hello-world` | Hello World | greet | name | greeting, timestamp |
| `calculator` | Calculator | calculate | operation, a, b | result, operation_performed |
| `password-gen` | Password Generator | generate | length, include_uppercase, include_symbols | password, strength |
| `string-utils` | String Utilities | manipulate | text, operation | result |
| `temperature` | Temperature Converter | convert | value, from_unit, to_unit | result, formula |
| `text-transform` | Text Transform | transform | text, transform | transformed_text, original_length, new_length |

## Capabilities

### orchestrate

Validate the registry and dependency graph, compute a deterministic execution
plan, report inventory or routing data on request, and execute offline demo
handlers in dependency order with auditable trace and diagnostics.

## Rules

- Module ids MUST be unique and match the lowercase hyphenated id format.
- Module metadata MUST include name, type, semantic version, capabilities, inputs, outputs, and permissions.
- Dependencies MUST reference registered modules; unknown dependencies are `UNKNOWN_DEPENDENCY` errors.
- Explicit edges MUST reference registered modules; missing endpoints are `DANGLING_EDGE` errors.
- Graphs MUST be acyclic; self-dependencies and cycles are reported as `CYCLE`.
- Topological order MUST be deterministic, using registry order as the tie-break.
- Validation, inventory, and route modes MUST NOT execute handlers or perform I/O.
- Unknown modes raise `InvalidModeError`; non-object payloads raise `InvalidPayloadError`.
- Demo handlers MUST be deterministic, offline, and return `{ok, outputs, notes}`.
- Failed handlers MUST skip downstream dependents while independent branches finish.
- Module dependency metadata mirrors standalone module frontmatter; orchestration edges define pipeline order.

## System Definition

```text
module BasicSystem
type:
    system
modules:
    - HelloWorld
    - Calculator
    - PasswordGenerator
    - StringUtilities
    - TemperatureConverter
    - TextTransform
edges:
    HelloWorld -> Calculator
    Calculator -> PasswordGenerator
    PasswordGenerator -> StringUtilities
    StringUtilities -> TemperatureConverter
    TemperatureConverter -> TextTransform
policy:
    BasicSystemPolicy
```

The registry records all six modules as standalone `module` entries with empty
module-level dependencies, matching the module files and `mam.toml`. The
declared orchestration `EDGES` chain defines the deterministic pipeline order
validated by `plan_system()`.

## Module Registry Metadata

| Module id | Name | Depends on | Capabilities | Inputs | Outputs | Permissions |
|-----------|------|------------|--------------|--------|---------|-------------|
| `hello-world` | Hello World | none | greet | name | greeting, timestamp | filesystem: read |
| `calculator` | Calculator | none | calculate | operation, a, b | result, operation_performed | filesystem: read |
| `password-gen` | Password Generator | none | generate | length, include_uppercase, include_symbols | password, strength | filesystem: read |
| `string-utils` | String Utilities | none | manipulate | text, operation | result | filesystem: read |
| `temperature` | Temperature Converter | none | convert | value, from_unit, to_unit | result, formula | filesystem: read |
| `text-transform` | Text Transform | none | transform | text, transform | transformed_text, original_length, new_length | filesystem: read |

Aggregated permissions: filesystem `read`.

## Workflow

```mermaid
flowchart LR
    Hello[Hello World] --> Calc[Calculator]
    Calc --> Password[Password Generator]
    Password --> Strings[String Utilities]
    Strings --> Temp[Temperature Converter]
    Temp --> Text[Text Transform]
    Hello --> Plan[Registry Validation] --> Trace[Deterministic Trace]
```

## Python

### Registry Model and Defaults

```python
"""Deterministic basic-system composition root (standard library only)."""
from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timezone
import math
import re
import string
from typing import Any

VALID_MODES = ("demo", "inventory", "route", "validate")
ALLOWED_TYPES = frozenset({"module", "system", "workflow", "agent", "tool", "service"})
ID_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")
VERSION_PATTERN = re.compile(r"^\d+\.\d+\.\d+$")
DEFAULT_TIMESTAMP = "2026-01-01T00:00:00+00:00"
EMAIL_PATTERN = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
STRING_OPERATIONS = ("reverse", "count_words", "is_palindrome", "truncate", "extract_emails")
TRANSFORMS = ("uppercase", "lowercase", "title", "snake", "kebab")


class OrchestrationError(ValueError):
    """Base error for invalid orchestrator usage."""


class InvalidModeError(OrchestrationError):
    """Raised when run_system receives an unsupported mode."""


class InvalidPayloadError(OrchestrationError):
    """Raised when run_system receives a non-object payload."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""

    code: str
    severity: str
    message: str
    module: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "module": self.module,
        }


@dataclass(frozen=True)
class ModuleSpec:
    """Registry metadata for one composed module."""

    id: str
    name: str
    type: str
    version: str = "2.0.0"
    dependencies: tuple[str, ...] = ()
    capabilities: tuple[str, ...] = ()
    inputs: tuple[str, ...] = ()
    outputs: tuple[str, ...] = ()
    permissions: Mapping[str, tuple[str, ...]] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        """Serialize module metadata in a stable key order."""
        return {
            "id": self.id,
            "name": self.name,
            "type": self.type,
            "version": self.version,
            "dependencies": list(self.dependencies),
            "capabilities": list(self.capabilities),
            "inputs": list(self.inputs),
            "outputs": list(self.outputs),
            "permissions": {
                key: list(self.permissions[key]) for key in sorted(self.permissions)
            },
        }


def _spec(
    module_id: str,
    name: str,
    kind: str = "module",
    deps: tuple[str, ...] = (),
    caps: tuple[str, ...] = (),
    inputs: tuple[str, ...] = (),
    outputs: tuple[str, ...] = (),
    perms: Mapping[str, tuple[str, ...]] | None = None,
) -> ModuleSpec:
    return ModuleSpec(
        module_id,
        name,
        kind,
        "2.0.0",
        deps,
        caps,
        inputs,
        outputs,
        dict(perms or {}),
    )


DEFAULT_REGISTRY: tuple[ModuleSpec, ...] = (
    _spec("hello-world", "Hello World", caps=("greet",), inputs=("name",), outputs=("greeting", "timestamp"), perms={"filesystem": ("read",)}),
    _spec("calculator", "Calculator", caps=("calculate",), inputs=("operation", "a", "b"), outputs=("result", "operation_performed"), perms={"filesystem": ("read",)}),
    _spec("password-gen", "Password Generator", caps=("generate",), inputs=("length", "include_uppercase", "include_symbols"), outputs=("password", "strength"), perms={"filesystem": ("read",)}),
    _spec("string-utils", "String Utilities", caps=("manipulate",), inputs=("text", "operation"), outputs=("result",), perms={"filesystem": ("read",)}),
    _spec("temperature", "Temperature Converter", caps=("convert",), inputs=("value", "from_unit", "to_unit"), outputs=("result", "formula"), perms={"filesystem": ("read",)}),
    _spec("text-transform", "Text Transform", caps=("transform",), inputs=("text", "transform"), outputs=("transformed_text", "original_length", "new_length"), perms={"filesystem": ("read",)}),
)
MODULES: list[str] = [spec.id for spec in DEFAULT_REGISTRY]
CAPABILITIES: list[str] = ["orchestrate"]
EDGES: list[tuple[str, str]] = [
    ("hello-world", "calculator"),
    ("calculator", "password-gen"),
    ("password-gen", "string-utils"),
    ("string-utils", "temperature"),
    ("temperature", "text-transform"),
]
DEFAULT_PAYLOAD: dict[str, Any] = {
    "name": "MAM",
    "operation": "add",
    "a": 2,
    "b": 3,
    "length": 16,
    "include_uppercase": True,
    "include_symbols": True,
    "text": "Basic system demonstrates deterministic composition.",
    "string_operation": "count_words",
    "value": 100,
    "from_unit": "C",
    "to_unit": "F",
    "transform": "snake",
    "now": DEFAULT_TIMESTAMP,
}
```

### Validation and Planning

```python
def validate_mode(mode: str) -> str:
    """Return a supported mode or raise InvalidModeError."""
    if not isinstance(mode, str) or mode not in VALID_MODES:
        raise InvalidModeError(
            f"unknown mode: {mode!r}; expected one of {', '.join(VALID_MODES)}"
        )
    return mode


def normalize_payload(payload: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """Validate an object payload and return an isolated shallow copy."""
    if payload is None:
        return None
    if not isinstance(payload, Mapping):
        raise InvalidPayloadError(
            f"payload must be an object or null, got {type(payload).__name__}"
        )
    return dict(payload)


def _dependency_ids(spec: ModuleSpec) -> tuple[str, ...]:
    raw = spec.dependencies
    if isinstance(raw, (tuple, list)):
        return tuple(raw)
    return ()


def _string_sequence_ok(value: Any) -> bool:
    return (
        isinstance(value, (tuple, list))
        and bool(value)
        and all(isinstance(item, str) and item.strip() for item in value)
    )


def _permissions_ok(spec: ModuleSpec) -> bool:
    if not isinstance(spec.permissions, Mapping):
        return False
    for value in spec.permissions.values():
        if isinstance(value, str):
            if not value.strip():
                return False
        elif isinstance(value, (list, tuple)):
            if not value or not all(isinstance(item, str) and item.strip() for item in value):
                return False
        else:
            return False
    return True


def validate_registry(specs: Sequence[Any]) -> list[Diagnostic]:
    """Validate module ids, metadata, and dependency references."""
    if not specs:
        return [Diagnostic("EMPTY_REGISTRY", "error", "registry must contain at least one module")]
    out: list[Diagnostic] = []
    seen: set[str] = set()
    known: set[str] = set()
    for spec in specs:
        if not isinstance(spec, ModuleSpec):
            out.append(
                Diagnostic(
                    "INVALID_MODULE_SPEC",
                    "error",
                    f"expected ModuleSpec, got {type(spec).__name__}",
                )
            )
            continue
        if not isinstance(spec.id, str) or len(spec.id) > 64 or not ID_PATTERN.fullmatch(spec.id):
            out.append(
                Diagnostic(
                    "INVALID_MODULE_ID",
                    "error",
                    f"invalid module id: {spec.id!r}",
                    str(spec.id),
                )
            )
        if spec.id in seen:
            out.append(
                Diagnostic(
                    "DUPLICATE_MODULE",
                    "error",
                    f"duplicate module id: {spec.id!r}",
                    spec.id,
                )
            )
            continue
        seen.add(spec.id)
        known.add(spec.id)
        rules = (
            ("INVALID_METADATA", lambda s: all(isinstance(v, str) and v.strip() for v in (s.name, s.version)), "name and version must be non-empty strings"),
            ("INVALID_TYPE", lambda s: s.type in ALLOWED_TYPES, "unsupported module type"),
            ("INVALID_VERSION", lambda s: isinstance(s.version, str) and bool(VERSION_PATTERN.fullmatch(s.version)), "invalid semantic version"),
            ("INVALID_DEPENDENCIES", lambda s: isinstance(s.dependencies, (tuple, list)) and all(isinstance(d, str) and d.strip() for d in s.dependencies), "dependencies must be a sequence of module ids"),
            ("MISSING_CAPABILITIES", lambda s: _string_sequence_ok(s.capabilities), "at least one capability is required"),
            ("MISSING_IO_METADATA", lambda s: _string_sequence_ok(s.inputs) and _string_sequence_ok(s.outputs), "inputs and outputs must be non-empty"),
            ("INVALID_PERMISSIONS", _permissions_ok, "permissions must map keys to non-empty strings or sequences"),
        )
        out.extend(
            Diagnostic(code, "error", message, spec.id)
            for code, check, message in rules
            if not check(spec)
        )
        deps = _dependency_ids(spec)
        duplicates = sorted({dep for dep in deps if isinstance(dep, str) and deps.count(dep) > 1})
        out.extend(
            Diagnostic(
                "DUPLICATE_DEPENDENCY",
                "error",
                f"duplicate dependency: {dep!r}",
                spec.id,
            )
            for dep in duplicates
        )
    for spec in specs:
        if not isinstance(spec, ModuleSpec):
            continue
        for dep in _dependency_ids(spec):
            if isinstance(dep, str) and dep not in known:
                out.append(
                    Diagnostic(
                        "UNKNOWN_DEPENDENCY",
                        "error",
                        f"{spec.id!r} depends on unknown module {dep!r}",
                        spec.id,
                    )
                )
    return out


def _unique_specs(specs: Sequence[Any]) -> list[ModuleSpec]:
    unique: dict[str, ModuleSpec] = {}
    for spec in specs:
        if isinstance(spec, ModuleSpec):
            unique.setdefault(spec.id, spec)
    return list(unique.values())


def _find_cycle(ids: list[str], adjacency: Mapping[str, Sequence[str]]) -> list[str]:
    state = {node: 0 for node in ids}
    stack: list[str] = []

    def visit(node: str) -> list[str]:
        state[node] = 1
        stack.append(node)
        for nxt in adjacency.get(node, ()):
            if state[nxt] == 1:
                return stack[stack.index(nxt):] + [nxt]
            if state[nxt] == 0:
                found = visit(nxt)
                if found:
                    return found
        stack.pop()
        state[node] = 2
        return []

    for node in ids:
        if state[node] == 0:
            found = visit(node)
            if found:
                return found
    return []


def plan_system(
    registry: Sequence[ModuleSpec] | None = None,
    edges: Sequence[Sequence[str]] | None = None,
) -> dict[str, Any]:
    """Validate the registry and graph, then compute a deterministic plan."""
    specs = tuple(DEFAULT_REGISTRY if registry is None else registry)
    diagnostics = validate_registry(specs)
    unique = _unique_specs(specs)
    known = {spec.id for spec in unique}
    graph: list[tuple[str, str]] = []
    for spec in unique:
        for dep in _dependency_ids(spec):
            if isinstance(dep, str) and dep in known:
                edge = (dep, spec.id)
                if edge not in graph:
                    graph.append(edge)
    explicit = list(EDGES) if (registry is None and edges is None) else list(edges or ())
    for raw_edge in explicit:
        if isinstance(raw_edge, (str, bytes)) or not isinstance(raw_edge, (list, tuple)) or len(raw_edge) != 2:
            diagnostics.append(Diagnostic("INVALID_EDGE", "error", f"invalid edge: {raw_edge!r}"))
            continue
        source, target = raw_edge[0], raw_edge[1]
        if not isinstance(source, str) or not isinstance(target, str):
            diagnostics.append(Diagnostic("INVALID_EDGE", "error", f"invalid edge: {raw_edge!r}"))
            continue
        if source not in known or target not in known:
            missing = source if source not in known else target
            diagnostics.append(
                Diagnostic(
                    "DANGLING_EDGE",
                    "error",
                    f"edge {source!r} -> {target!r} references unknown {missing!r}",
                    missing,
                )
            )
            continue
        if (source, target) not in graph:
            graph.append((source, target))
    ids = [spec.id for spec in unique]
    adjacency: dict[str, list[str]] = {module_id: [] for module_id in ids}
    indegree: dict[str, int] = {module_id: 0 for module_id in ids}
    for source, target in graph:
        if source in adjacency and target in indegree and target not in adjacency[source]:
            adjacency[source].append(target)
            indegree[target] += 1
    positions = {module_id: index for index, module_id in enumerate(ids)}
    ready = [module_id for module_id in ids if indegree[module_id] == 0]
    order: list[str] = []
    while ready:
        ready.sort(key=positions.__getitem__)
        node = ready.pop(0)
        order.append(node)
        for nxt in adjacency[node]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                ready.append(nxt)
    if len(order) < len(ids):
        cycle = _find_cycle(ids, adjacency)
        if cycle and not any(item.code == "CYCLE" for item in diagnostics):
            diagnostics.append(
                Diagnostic(
                    "CYCLE",
                    "error",
                    "dependency cycle detected: " + " -> ".join(cycle),
                    cycle[0],
                )
            )
    layers: list[dict[str, Any]] = []
    if len(order) == len(ids):
        layer_of: dict[str, int] = {}
        for node in order:
            deps = [src for src, tgt in graph if tgt == node and src in layer_of]
            layer_of[node] = 1 + max((layer_of[dep] for dep in deps), default=0)
        layers = [
            {"layer": number, "modules": [mid for mid in order if layer_of[mid] == number]}
            for number in sorted(set(layer_of.values()))
        ]
    caps: dict[str, list[str]] = {}
    permissions: dict[str, list[str]] = {}
    for spec in unique:
        for capability in spec.capabilities:
            if not isinstance(capability, str):
                continue
            bucket = caps.setdefault(capability, [])
            if spec.id not in bucket:
                bucket.append(spec.id)
        if isinstance(spec.permissions, Mapping):
            for key, values in spec.permissions.items():
                items = [str(value) for value in values] if isinstance(values, (list, tuple)) else [str(values)]
                bucket = permissions.setdefault(str(key), [])
                for item in items:
                    if item not in bucket:
                        bucket.append(item)
    return {
        "ok": not diagnostics,
        "modules": order if len(order) == len(ids) else [],
        "layers": layers,
        "edges": list(graph),
        "edge_records": [{"source": source, "target": target} for source, target in graph],
        "dependencies": {spec.id: list(_dependency_ids(spec)) for spec in unique},
        "capabilities": list(CAPABILITIES),
        "module_capabilities": {key: caps[key] for key in sorted(caps)},
        "permissions": {key: sorted(permissions[key]) for key in sorted(permissions)},
        "registry": [spec.as_dict() for spec in unique],
        "diagnostics": [item.as_dict() for item in diagnostics],
    }
```

### In-Memory Module Handlers

```python
def _failure(reason: str) -> dict[str, Any]:
    return {"ok": False, "reason": reason}


def _finite_number(value: Any, field_name: str) -> int | float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{field_name} must be a real number")
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError(f"{field_name} must be finite")
    if isinstance(value, int):
        try:
            if not math.isfinite(float(value)):
                raise OverflowError
        except OverflowError as exc:
            raise ValueError(f"{field_name} exceeds finite numeric range") from exc
    return value


def _handle_hello(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    raw_name = payload.get("name", "MAM")
    if not isinstance(raw_name, str):
        return _failure("name must be a string")
    if len(raw_name) > 64:
        return _failure("name must be at most 64 characters")
    if any(ord(char) < 32 or ord(char) == 127 for char in raw_name):
        return _failure("name must not contain control characters")
    name = " ".join(raw_name.split())
    if not name:
        return _failure("name must not be empty")
    raw_now = payload.get("now", DEFAULT_TIMESTAMP)
    if not isinstance(raw_now, str) or not raw_now.strip():
        return _failure("now must be a non-empty ISO 8601 string")
    candidate = raw_now.strip()
    if candidate.endswith(("Z", "z")):
        candidate = candidate[:-1] + "+00:00"
    try:
        moment = datetime.fromisoformat(candidate)
    except ValueError:
        return _failure(f"now is not a valid ISO 8601 timestamp: {raw_now!r}")
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    timestamp = moment.astimezone(timezone.utc).isoformat()
    greeting = f"Hello, {name}! Welcome to MAM."
    return {
        "ok": True,
        "outputs": {"greeting": greeting, "timestamp": timestamp},
        "notes": [f"greeted {name}"],
    }


def _handle_calculator(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    operation = payload.get("operation", "add")
    if not isinstance(operation, str) or operation not in ("add", "subtract", "multiply", "divide"):
        return _failure(f"unknown operation: {operation!r}")
    try:
        a = _finite_number(payload.get("a", 2), "a")
        b = _finite_number(payload.get("b", 3), "b")
        if operation == "add":
            raw = a + b
        elif operation == "subtract":
            raw = a - b
        elif operation == "multiply":
            raw = a * b
        else:
            if b == 0:
                return _failure("division by zero")
            raw = a / b
    except (ValueError, OverflowError) as exc:
        return _failure(str(exc))
    if isinstance(raw, float) and not math.isfinite(raw):
        return _failure("arithmetic overflow")
    result = round(raw, 10)
    if isinstance(result, float) and result == 0.0:
        result = 0.0
    symbol = {"add": "+", "subtract": "-", "multiply": "*", "divide": "/"}[operation]
    return {
        "ok": True,
        "outputs": {
            "result": result,
            "operation_performed": f"{a} {symbol} {b} = {result}",
        },
        "notes": [f"computed {operation}"],
    }


def _handle_password_gen(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    raw_length = payload.get("length", 16)
    include_uppercase = payload.get("include_uppercase", True)
    include_symbols = payload.get("include_symbols", True)
    if isinstance(raw_length, bool) or not isinstance(raw_length, int):
        return _failure("length must be an integer")
    if not isinstance(include_uppercase, bool) or not isinstance(include_symbols, bool):
        return _failure("character set flags must be booleans")
    if raw_length < 8:
        raw_length = 8
    if raw_length > 128:
        return _failure("length must be at most 128")
    charset = string.ascii_lowercase + string.digits
    if include_uppercase:
        charset += string.ascii_uppercase
    if include_symbols:
        charset += "!@#$%^&*()-_=+"
    required = "a1"
    if include_uppercase:
        required += "A"
    if include_symbols:
        required += "!"
    remaining = raw_length - len(required)
    filler = "".join(charset[index % len(charset)] for index in range(remaining))
    password = required + filler
    charset_size = 26 + 10 + (26 if include_uppercase else 0) + (32 if include_symbols else 0)
    entropy = raw_length * math.log2(charset_size)
    diversity = len(required)
    if entropy < 28 or diversity < 2:
        strength = "weak"
    elif entropy < 50 or diversity < 3:
        strength = "fair"
    elif entropy < 70:
        strength = "strong"
    else:
        strength = "very_strong"
    return {
        "ok": True,
        "outputs": {
            "password": password,
            "strength": strength,
            "length": raw_length,
            "charset_size": charset_size,
        },
        "notes": ["deterministic preview generator; not for real secrets"],
    }


def _handle_string_utils(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    text = payload.get("text", "")
    if not isinstance(text, str):
        return _failure("text must be a string")
    operation = payload.get("string_operation")
    if not isinstance(operation, str):
        candidate = payload.get("operation", "count_words")
        operation = candidate if candidate in STRING_OPERATIONS else "count_words"
    if operation not in STRING_OPERATIONS:
        return _failure(f"unknown string operation: {operation!r}")
    if operation == "reverse":
        result: Any = text[::-1]
    elif operation == "count_words":
        result = len(text.split())
    elif operation == "is_palindrome":
        cleaned = re.sub(r"[^A-Za-z0-9]", "", text).lower()
        result = bool(cleaned) and cleaned == cleaned[::-1]
    elif operation == "truncate":
        raw_max = payload.get("max_length", 100)
        if isinstance(raw_max, bool) or not isinstance(raw_max, int) or raw_max < 3:
            return _failure("max_length must be an integer of at least 3")
        result = text if len(text) <= raw_max else text[: raw_max - 3] + "..."
    else:
        result = EMAIL_PATTERN.findall(text)
    return {
        "ok": True,
        "outputs": {"result": result, "operation": operation},
        "notes": [f"string operation {operation}"],
    }


def _handle_temperature(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    try:
        value = _finite_number(payload.get("value", 100), "value")
    except ValueError as exc:
        return _failure(str(exc))
    raw_from = payload.get("from_unit", "C")
    raw_to = payload.get("to_unit", "F")
    if not isinstance(raw_from, str) or not isinstance(raw_to, str):
        return _failure("temperature units must be strings")
    from_unit, to_unit = raw_from.upper(), raw_to.upper()
    valid_units = {"C", "F", "K"}
    if from_unit not in valid_units:
        return _failure(f"invalid source unit: {from_unit!r}")
    if to_unit not in valid_units:
        return _failure(f"invalid target unit: {to_unit!r}")
    absolute_minimum = {"C": -273.15, "F": -459.67, "K": 0.0}
    if value < absolute_minimum[from_unit]:
        return _failure(f"temperature below absolute zero for {from_unit}")
    if from_unit == to_unit:
        result = round(value, 2)
        formula = f"No conversion needed: {value} {from_unit} = {value} {to_unit}"
    else:
        if from_unit == "C":
            celsius = float(value)
        elif from_unit == "F":
            celsius = (float(value) - 32.0) * 5.0 / 9.0
        else:
            celsius = float(value) - 273.15
        if to_unit == "C":
            converted = celsius
            base_formula = "C = (F - 32) * 5/9" if from_unit == "F" else "C = K - 273.15"
        elif to_unit == "F":
            converted = celsius * 9.0 / 5.0 + 32.0
            base_formula = "F = (C * 9/5) + 32" if from_unit == "C" else "F = (K - 273.15) * 9/5 + 32"
        else:
            converted = celsius + 273.15
            base_formula = "K = C + 273.15" if from_unit == "C" else "K = (F - 32) * 5/9 + 273.15"
        result = round(converted, 2)
        formula = f"{value} {from_unit} -> {result} {to_unit} ({base_formula})"
    if isinstance(result, float) and result == 0.0:
        result = 0.0
    return {
        "ok": True,
        "outputs": {"result": result, "formula": formula},
        "notes": [f"converted {from_unit} to {to_unit}"],
    }


def _to_snake(text: str) -> str:
    text = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", text.strip())
    return re.sub(r"[\s\-_]+", "_", text).lower()


def _to_kebab(text: str) -> str:
    text = re.sub(r"([a-z0-9])([A-Z])", r"\1-\2", text.strip())
    return re.sub(r"[\s\-_]+", "-", text).lower()


def _handle_text_transform(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    text = payload.get("text", "")
    if not isinstance(text, str):
        return _failure("text must be a string")
    transform = payload.get("transform", "uppercase")
    if not isinstance(transform, str) or transform not in TRANSFORMS:
        return _failure(f"unknown transform: {transform!r}")
    if transform == "uppercase":
        output = text.upper()
    elif transform == "lowercase":
        output = text.lower()
    elif transform == "title":
        output = text.title()
    elif transform == "snake":
        output = _to_snake(text)
    else:
        output = _to_kebab(text)
    return {
        "ok": True,
        "outputs": {
            "transformed_text": output,
            "original_length": len(text),
            "new_length": len(output),
        },
        "notes": [f"applied {transform}"],
    }


DEFAULT_HANDLERS: dict[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]] = {
    "hello-world": _handle_hello,
    "calculator": _handle_calculator,
    "password-gen": _handle_password_gen,
    "string-utils": _handle_string_utils,
    "temperature": _handle_temperature,
    "text-transform": _handle_text_transform,
}
```

### Execution, Reporting, and Public API

```python
def _execute_plan(
    plan: Mapping[str, Any],
    payload: Mapping[str, Any],
    handlers: Mapping[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]],
    specs: Mapping[str, ModuleSpec],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], str]:
    order = list(plan["modules"])
    deps: dict[str, list[str]] = {module_id: [] for module_id in order}
    for source, target in plan["edges"]:
        if target in deps:
            deps[target].append(source)
    outputs: dict[str, Any] = {}
    trace: list[dict[str, Any]] = []
    diagnostics: list[Diagnostic] = []
    failed: set[str] = set()

    def record(sequence: int, module_id: str, status: str, reason: str | None = None, code: str | None = None) -> None:
        entry: dict[str, Any] = {"sequence": sequence, "module": module_id, "status": status}
        if reason is not None:
            entry["reason"] = reason
        trace.append(entry)
        if code and reason is not None:
            diagnostics.append(Diagnostic(code, "error", f"{module_id!r} {status}: {reason}", module_id))

    for sequence, module_id in enumerate(order, start=1):
        blocked = [dep for dep in deps.get(module_id, []) if dep in failed]
        if blocked:
            failed.add(module_id)
            record(sequence, module_id, "skipped", f"dependency failed: {', '.join(blocked)}", "DEPENDENCY_SKIPPED")
            continue
        handler = handlers.get(module_id)
        if handler is None:
            failed.add(module_id)
            record(sequence, module_id, "failed", "no handler registered", "MISSING_HANDLER")
            continue
        try:
            raw = handler(payload, {"outputs": outputs, "sequence": sequence})
        except Exception as exc:
            failed.add(module_id)
            record(sequence, module_id, "failed", f"{type(exc).__name__}: {exc}", "HANDLER_ERROR")
            continue
        code: str | None = None
        reason: str | None = None
        if not isinstance(raw, Mapping):
            code, reason = "INVALID_HANDLER_RESULT", f"handler returned {type(raw).__name__}"
        elif raw.get("ok") is not True:
            if "ok" in raw:
                code, reason = "MODULE_FAILED", str(raw.get("reason") or "handler returned ok=false")
            else:
                code, reason = "INVALID_HANDLER_RESULT", "handler result must include ok=true"
        elif not isinstance(raw.get("outputs", {}), Mapping):
            code, reason = "INVALID_HANDLER_RESULT", "handler outputs must be a mapping"
        if code:
            failed.add(module_id)
            record(sequence, module_id, "failed", reason, code)
            continue
        outputs[module_id] = dict(raw.get("outputs", {}))
        spec = specs.get(module_id)
        notes_raw = raw.get("notes") or []
        notes = [str(note) for note in notes_raw] if isinstance(notes_raw, (list, tuple)) else [str(notes_raw)]
        trace.append(
            {
                "sequence": sequence,
                "module": module_id,
                "status": "ok",
                "capabilities": list(spec.capabilities) if spec else [],
                "notes": notes,
                "outputs": outputs[module_id],
            }
        )
    return trace, [item.as_dict() for item in diagnostics], "ok" if not failed else "error"


def run_system(
    mode: str = "demo",
    payload: Mapping[str, Any] | None = None,
    *,
    registry: Sequence[ModuleSpec] | None = None,
    edges: Sequence[Sequence[str]] | None = None,
    module_nodes: Mapping[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]] | None = None,
) -> dict[str, Any]:
    """Validate, plan, report, and optionally execute the basic system."""
    checked_mode = validate_mode(mode)
    checked_payload = normalize_payload(payload)
    plan = plan_system(registry=registry, edges=edges)
    specs = {
        spec.id: spec
        for spec in (DEFAULT_REGISTRY if registry is None else _unique_specs(registry))
    }
    result: dict[str, Any] = {
        "status": "ok" if plan["ok"] else "error",
        "mode": checked_mode,
        "modules": list(plan["modules"]),
        "capabilities": list(CAPABILITIES),
        "module_capabilities": plan["module_capabilities"],
        "edges": list(plan["edges"]),
        "edge_records": list(plan["edge_records"]),
        "dependencies": plan["dependencies"],
        "layers": plan["layers"],
        "permissions": plan["permissions"],
        "registry": plan["registry"],
        "payload": checked_payload,
        "diagnostics": list(plan["diagnostics"]),
        "reason": plan["diagnostics"][0]["message"] if plan["diagnostics"] else None,
        "trace": [],
    }
    if checked_mode == "inventory":
        result["inventory"] = {
            "module_count": len(plan["registry"]),
            "layer_count": len(plan["layers"]),
            "capability_count": len(plan["module_capabilities"]),
            "permission_count": sum(len(values) for values in plan["permissions"].values()),
            "module_ids": list(plan["modules"]),
            "capability_index": plan["module_capabilities"],
            "permission_union": plan["permissions"],
        }
        return result
    if checked_mode == "route":
        layer_of = {
            module_id: layer["layer"]
            for layer in plan["layers"]
            for module_id in layer["modules"]
        }
        result["route"] = [
            {
                "sequence": index,
                "module": module_id,
                "layer": layer_of.get(module_id),
                "depends_on": [source for source, target in plan["edges"] if target == module_id],
                "capabilities": list(specs[module_id].capabilities) if module_id in specs else [],
                "inputs": list(specs[module_id].inputs) if module_id in specs else [],
                "outputs": list(specs[module_id].outputs) if module_id in specs else [],
                "handler": module_id in DEFAULT_HANDLERS,
            }
            for index, module_id in enumerate(plan["modules"], start=1)
        ]
        return result
    if not plan["ok"] or checked_mode == "validate":
        return result
    overrides = dict(module_nodes or {})
    unknown = sorted(set(overrides) - set(plan["modules"]))
    if unknown:
        diagnostics = result["diagnostics"] + [
            Diagnostic("UNKNOWN_HANDLER", "error", f"unknown handler override: {module_id!r}", module_id).as_dict()
            for module_id in unknown
        ]
        result.update({"status": "error", "diagnostics": diagnostics, "reason": diagnostics[0]["message"]})
        return result
    non_callable = sorted(module_id for module_id, handler in overrides.items() if not callable(handler))
    if non_callable:
        diagnostics = result["diagnostics"] + [
            Diagnostic("INVALID_HANDLER", "error", f"handler override for {module_id!r} is not callable", module_id).as_dict()
            for module_id in non_callable
        ]
        result.update({"status": "error", "diagnostics": diagnostics, "reason": diagnostics[0]["message"]})
        return result
    effective_payload = {**DEFAULT_PAYLOAD, **(checked_payload or {})}
    trace, run_diagnostics, status = _execute_plan(
        plan,
        effective_payload,
        {**DEFAULT_HANDLERS, **overrides},
        specs,
    )
    combined = result["diagnostics"] + run_diagnostics
    result.update(
        {
            "status": status,
            "diagnostics": combined,
            "trace": trace,
            "effective_payload": effective_payload,
            "reason": combined[0]["message"] if combined else None,
        }
    )
    return result


def render_report(result: Mapping[str, Any]) -> str:
    """Render a deterministic human-readable report for a run_system result."""
    lines = [f"STATUS: {result.get('status')}", f"MODE: {result.get('mode')}"]
    modules = list(result.get("modules", []))
    lines.append(f"MODULES ({len(modules)}): " + (" -> ".join(modules) if modules else "none"))
    for layer in result.get("layers", []):
        lines.append(f"LAYER {layer['layer']}: " + ", ".join(layer["modules"]))
    lines.append("CAPABILITIES: " + ", ".join(result.get("capabilities", [])))
    bits = [
        f"{name}={','.join(values)}"
        for name, values in sorted(result.get("module_capabilities", {}).items())
    ]
    lines.append("MODULE CAPABILITIES: " + ("; ".join(bits) if bits else "none"))
    permission_bits = [
        f"{name}={','.join(values)}"
        for name, values in sorted(result.get("permissions", {}).items())
    ]
    lines.append("PERMISSIONS: " + ("; ".join(permission_bits) if permission_bits else "none"))
    inventory = result.get("inventory")
    if isinstance(inventory, Mapping):
        lines.append(
            "INVENTORY: "
            f"modules={inventory.get('module_count')} "
            f"layers={inventory.get('layer_count')} "
            f"capabilities={inventory.get('capability_count')} "
            f"permissions={inventory.get('permission_count')}"
        )
    route = result.get("route")
    if isinstance(route, list) and route:
        lines.append("ROUTE:")
        for step in route:
            lines.append(
                f"  {step['sequence']}. {step['module']} "
                f"(layer {step['layer']}, handler={step['handler']})"
            )
    diagnostics = result.get("diagnostics", [])
    if diagnostics:
        lines.append("DIAGNOSTICS:")
        for item in diagnostics:
            module = f" [{item['module']}]" if item.get("module") else ""
            lines.append(
                f"  - {item['code']} ({item['severity']}){module}: {item['message']}"
            )
    else:
        lines.append("DIAGNOSTICS: none")
    trace = result.get("trace", [])
    if trace:
        lines.append("TRACE:")
        for step in trace:
            detail = f" ({step['reason']})" if step.get("reason") else ""
            lines.append(f"  {step['sequence']}. {step['module']} [{step['status']}]{detail}")
    return "\n".join(lines)


def run_demo(verbose: bool = True, payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the end-to-end demo and optionally print its deterministic report."""
    result = run_system("demo", payload)
    if verbose:
        print(render_report(result))
    return result
```

## Tests

### Input

```yaml
mode: demo
payload:
  operation: add
  a: 2
  b: 3
```

### Expected

```yaml
status: ok
trace_modules: 6
first_layer:
  - hello-world
```

```python
def _expect_error(error, fn):
    try:
        fn()
    except error:
        return
    raise AssertionError(f"expected {error.__name__}")


def _custom_spec(module_id, deps=(), caps=None, inputs=("x",), outputs=("y",)):
    return ModuleSpec(
        module_id,
        module_id.replace("-", " ").title(),
        "module",
        dependencies=tuple(deps),
        capabilities=tuple(caps or (f"{module_id}-cap",)),
        inputs=tuple(inputs),
        outputs=tuple(outputs),
        permissions={"filesystem": ("read",)},
    )


def test_default_validate_mode_is_dependency_ordered():
    result = run_system("validate")
    assert result["status"] == "ok"
    assert result["modules"] == MODULES
    assert result["capabilities"] == CAPABILITIES
    assert result["edges"] == EDGES
    assert result["diagnostics"] == [] and result["trace"] == []
    assert result["layers"][0] == {"layer": 1, "modules": ["hello-world"]}
    assert result["layers"][-1] == {"layer": 6, "modules": ["text-transform"]}


def test_registry_metadata_matches_module_contracts():
    result = run_system("inventory")
    registry = {item["id"]: item for item in result["registry"]}
    assert set(registry) == set(MODULES)
    expected = {
        "hello-world": ("Hello World", ("greet",), ("name",), ("greeting", "timestamp")),
        "calculator": ("Calculator", ("calculate",), ("operation", "a", "b"), ("result", "operation_performed")),
        "password-gen": ("Password Generator", ("generate",), ("length", "include_uppercase", "include_symbols"), ("password", "strength")),
        "string-utils": ("String Utilities", ("manipulate",), ("text", "operation"), ("result",)),
        "temperature": ("Temperature Converter", ("convert",), ("value", "from_unit", "to_unit"), ("result", "formula")),
        "text-transform": ("Text Transform", ("transform",), ("text", "transform"), ("transformed_text", "original_length", "new_length")),
    }
    for module_id, (name, caps, inputs, outputs) in expected.items():
        entry = registry[module_id]
        assert entry["name"] == name and entry["type"] == "module"
        assert entry["version"] == "2.0.0"
        assert tuple(entry["capabilities"]) == caps
        assert tuple(entry["inputs"]) == inputs
        assert tuple(entry["outputs"]) == outputs
        assert entry["dependencies"] == []
        assert entry["permissions"] == {"filesystem": ["read"]}
    assert result["module_capabilities"] == {
        "calculate": ["calculator"],
        "convert": ["temperature"],
        "generate": ["password-gen"],
        "greet": ["hello-world"],
        "manipulate": ["string-utils"],
        "transform": ["text-transform"],
    }
    assert result["permissions"] == {"filesystem": ["read"]}


def test_demo_runs_every_module_deterministically():
    first, second = run_system("demo"), run_system("demo")
    assert first == second
    assert first["status"] == "ok" and len(first["trace"]) == 6
    assert [step["module"] for step in first["trace"]] == MODULES
    assert [step["sequence"] for step in first["trace"]] == [1, 2, 3, 4, 5, 6]
    assert [step["status"] for step in first["trace"]] == ["ok"] * 6
    outputs = {step["module"]: step["outputs"] for step in first["trace"]}
    assert outputs["hello-world"]["greeting"] == "Hello, MAM! Welcome to MAM."
    assert outputs["hello-world"]["timestamp"] == DEFAULT_TIMESTAMP
    assert outputs["calculator"]["result"] == 5
    assert outputs["calculator"]["operation_performed"] == "2 + 3 = 5"
    assert len(outputs["password-gen"]["password"]) == 16
    assert outputs["password-gen"]["strength"] == "very_strong"
    assert outputs["string-utils"]["result"] == 5
    assert outputs["temperature"]["result"] == 212.0
    assert "F = (C * 9/5) + 32" in outputs["temperature"]["formula"]
    assert outputs["text-transform"]["transformed_text"].startswith("basic_system_demonstrates")
    assert first["effective_payload"] == DEFAULT_PAYLOAD


def test_inventory_and_route_modes_do_not_execute():
    inventory = run_system("inventory")
    assert inventory["status"] == "ok" and inventory["trace"] == []
    assert inventory["inventory"]["module_count"] == 6
    assert inventory["inventory"]["layer_count"] == 6
    assert inventory["inventory"]["capability_count"] == 6
    assert inventory["inventory"]["permission_count"] == 1
    assert inventory["inventory"]["module_ids"] == MODULES
    route = run_system("route")
    assert route["status"] == "ok" and route["trace"] == []
    assert len(route["route"]) == 6
    assert route["route"][0] == {
        "sequence": 1,
        "module": "hello-world",
        "layer": 1,
        "depends_on": [],
        "capabilities": ["greet"],
        "inputs": ["name"],
        "outputs": ["greeting", "timestamp"],
        "handler": True,
    }
    assert route["route"][1]["depends_on"] == ["hello-world"]
    assert route["route"][-1]["depends_on"] == ["temperature"]
    assert route["route"][-1]["layer"] == 6


def test_invalid_mode_and_payload_are_rejected():
    for bad in ("preview", "", None, 3):
        _expect_error(InvalidModeError, lambda value=bad: run_system(value))
    for bad_payload in ([], "text", 42, ("a",)):
        _expect_error(
            InvalidPayloadError,
            lambda value=bad_payload: run_system("validate", value),
        )
    payload = {"name": "Ada"}
    result = run_system("validate", payload)
    assert result["payload"] == {"name": "Ada"}
    assert result["payload"] is not payload


def test_duplicate_ids_unknown_dependencies_and_missing_metadata():
    duplicate = plan_system((DEFAULT_REGISTRY[0], DEFAULT_REGISTRY[0]))
    assert not duplicate["ok"]
    assert any(item["code"] == "DUPLICATE_MODULE" for item in duplicate["diagnostics"])
    orphan = _custom_spec("orphan", deps=("ghost",))
    unknown = plan_system((orphan,))
    assert not unknown["ok"]
    assert any(item["code"] == "UNKNOWN_DEPENDENCY" for item in unknown["diagnostics"])
    bare = ModuleSpec("bare", "Bare", "module")
    bare_plan = plan_system((bare,))
    codes = {item["code"] for item in bare_plan["diagnostics"]}
    assert {"MISSING_CAPABILITIES", "MISSING_IO_METADATA"} <= codes
    bad_id = ModuleSpec("Bad_ID", "Bad", "module", capabilities=("run",), inputs=("x",), outputs=("y",))
    assert any(item["code"] == "INVALID_MODULE_ID" for item in plan_system((bad_id,))["diagnostics"])
    bad_type = ModuleSpec("bad-type", "Bad", "alien", capabilities=("run",), inputs=("x",), outputs=("y",))
    assert any(item["code"] == "INVALID_TYPE" for item in plan_system((bad_type,))["diagnostics"])
    empty = plan_system(())
    assert not empty["ok"] and empty["diagnostics"][0]["code"] == "EMPTY_REGISTRY"


def test_dangling_and_invalid_edges_are_diagnostics():
    dangling = plan_system(edges=[("hello-world", "nowhere")])
    assert not dangling["ok"]
    assert any(item["code"] == "DANGLING_EDGE" for item in dangling["diagnostics"])
    result = run_system("validate", edges=[("hello-world", "nowhere")])
    assert result["status"] == "error"
    assert "unknown 'nowhere'" in result["reason"]
    invalid = plan_system(edges=[("only-one",)])
    assert not invalid["ok"]
    assert any(item["code"] == "INVALID_EDGE" for item in invalid["diagnostics"])
    numeric = plan_system(edges=[(1, "calculator")])
    assert any(item["code"] == "INVALID_EDGE" for item in numeric["diagnostics"])
    unknown_registry = run_system("validate", registry=(_custom_spec("orphan", deps=("ghost",)),))
    assert unknown_registry["status"] == "error"
    assert unknown_registry["diagnostics"][0]["code"] == "UNKNOWN_DEPENDENCY"


def test_cycle_diagnostics_for_dependency_and_explicit_cycles():
    alpha = _custom_spec("alpha", deps=("beta",))
    beta = _custom_spec("beta", deps=("alpha",))
    cyclic = plan_system((alpha, beta))
    assert not cyclic["ok"] and cyclic["modules"] == []
    assert any(item["code"] == "CYCLE" for item in cyclic["diagnostics"])
    self_cycle = plan_system((_custom_spec("self-loop", deps=("self-loop",)),))
    assert any(item["code"] == "CYCLE" for item in self_cycle["diagnostics"])
    explicit = plan_system(edges=[("hello-world", "calculator"), ("calculator", "hello-world")])
    assert any(item["code"] == "CYCLE" for item in explicit["diagnostics"])


def test_demo_failure_skips_dependents_and_records_diagnostics():
    broken = lambda payload, context: {"ok": False, "reason": "schema drift"}
    result = run_system("demo", module_nodes={"calculator": broken})
    assert result["status"] == "error"
    statuses = {step["module"]: step["status"] for step in result["trace"]}
    assert statuses == {
        "hello-world": "ok",
        "calculator": "failed",
        "password-gen": "skipped",
        "string-utils": "skipped",
        "temperature": "skipped",
        "text-transform": "skipped",
    }
    assert [item["code"] for item in result["diagnostics"]] == [
        "MODULE_FAILED",
        "DEPENDENCY_SKIPPED",
        "DEPENDENCY_SKIPPED",
        "DEPENDENCY_SKIPPED",
        "DEPENDENCY_SKIPPED",
    ]
    assert result["reason"] == "'calculator' failed: schema drift"


def test_demo_handler_errors_and_override_validation():
    def raises(payload, context):
        raise RuntimeError("boom")

    errored = run_system("demo", module_nodes={"hello-world": raises})
    assert errored["status"] == "error"
    assert errored["diagnostics"][0]["code"] == "HANDLER_ERROR"
    assert errored["trace"][0]["status"] == "failed"
    unknown = run_system("demo", module_nodes={"not-a-module": lambda p, c: {"ok": True, "outputs": {}}})
    assert unknown["status"] == "error"
    assert unknown["diagnostics"][0]["code"] == "UNKNOWN_HANDLER"
    assert unknown["trace"] == []
    non_callable = run_system("demo", module_nodes={"calculator": 42})
    assert non_callable["diagnostics"][0]["code"] == "INVALID_HANDLER"
    bad_result = run_system("demo", module_nodes={"calculator": lambda p, c: "bad"})
    assert bad_result["diagnostics"][0]["code"] == "INVALID_HANDLER_RESULT"
    bad_outputs = run_system("demo", module_nodes={"calculator": lambda p, c: {"ok": True, "outputs": []}})
    assert bad_outputs["diagnostics"][0]["code"] == "INVALID_HANDLER_RESULT"
    custom = (_custom_spec("custom-only"),)
    missing = run_system("demo", registry=custom, edges=())
    assert missing["diagnostics"][0]["code"] == "MISSING_HANDLER"


def test_independent_branch_finishes_after_failure():
    registry = (
        _custom_spec("alpha"),
        _custom_spec("beta"),
        _custom_spec("gamma", deps=("alpha",)),
        _custom_spec("delta", deps=("beta",)),
    )
    handlers = {
        "alpha": lambda p, c: {"ok": True, "outputs": {"value": 1}},
        "beta": lambda p, c: {"ok": False, "reason": "beta failed"},
        "gamma": lambda p, c: {"ok": True, "outputs": {"value": 3}},
        "delta": lambda p, c: {"ok": True, "outputs": {"value": 4}},
    }
    result = run_system("demo", registry=registry, edges=(), module_nodes=handlers)
    assert result["status"] == "error"
    assert [step["module"] for step in result["trace"]] == ["alpha", "beta", "gamma", "delta"]
    assert [step["status"] for step in result["trace"]] == ["ok", "failed", "ok", "skipped"]
    assert [item["code"] for item in result["diagnostics"]] == ["MODULE_FAILED", "DEPENDENCY_SKIPPED"]


def test_payload_overrides_reach_handlers():
    payload = {
        "name": "Ada",
        "operation": "divide",
        "a": 10,
        "b": 4,
        "text": "Hello World",
        "string_operation": "reverse",
        "value": 0,
        "from_unit": "C",
        "to_unit": "K",
        "transform": "uppercase",
        "now": "2030-01-02T03:04:05Z",
    }
    result = run_system("demo", payload)
    assert result["status"] == "ok"
    outputs = {step["module"]: step["outputs"] for step in result["trace"]}
    assert outputs["hello-world"]["greeting"] == "Hello, Ada! Welcome to MAM."
    assert outputs["hello-world"]["timestamp"] == "2030-01-02T03:04:05+00:00"
    assert outputs["calculator"]["result"] == 2.5
    assert outputs["string-utils"]["result"] == "dlroW olleH"
    assert outputs["temperature"]["result"] == 273.15
    assert outputs["text-transform"]["transformed_text"] == "HELLO WORLD"
    assert result["effective_payload"]["a"] == 10
    assert result["payload"] == payload


def test_demo_invalid_payloads_fail_and_skip_dependents():
    divide_zero = run_system("demo", {"operation": "divide", "b": 0})
    assert divide_zero["status"] == "error"
    assert divide_zero["trace"][1]["status"] == "failed"
    assert "division by zero" in divide_zero["trace"][1]["reason"]
    bad_name = run_system("demo", {"name": "Ada\nLovelace"})
    assert bad_name["status"] == "error"
    assert [step["status"] for step in bad_name["trace"]] == ["failed"] + ["skipped"] * 5
    bad_unit = run_system("demo", {"value": -500, "from_unit": "C", "to_unit": "F"})
    assert bad_unit["status"] == "error"
    assert bad_unit["trace"][4]["status"] == "failed"
    assert bad_unit["trace"][5]["status"] == "skipped"


def test_string_and_transform_handler_variants():
    palindrome = run_system("demo", {"text": "A man, a plan, a canal: Panama", "string_operation": "is_palindrome"})
    outputs = {step["module"]: step["outputs"] for step in palindrome["trace"]}
    assert outputs["string-utils"]["result"] is True
    emails = run_system("demo", {"text": "Contact alice@example.com or bob@test.org", "string_operation": "extract_emails"})
    assert {s["module"]: s["outputs"] for s in emails["trace"]}["string-utils"]["result"] == [
        "alice@example.com",
        "bob@test.org",
    ]
    truncated = run_system("demo", {"text": "this is a long text", "string_operation": "truncate", "max_length": 10})
    assert {s["module"]: s["outputs"] for s in truncated["trace"]}["string-utils"]["result"] == "this is..."
    invalid = run_system("demo", {"string_operation": "unknown"})
    assert invalid["trace"][3]["status"] == "failed"
    kebab = run_system("demo", {"text": "Hello WorldTest", "transform": "kebab"})
    outputs = {step["module"]: step["outputs"] for step in kebab["trace"]}
    assert outputs["text-transform"]["transformed_text"] == "hello-world-test"
    assert outputs["text-transform"]["original_length"] == len("Hello WorldTest")
    assert outputs["text-transform"]["new_length"] == len("hello-world-test")
    bad_transform = run_system("demo", {"transform": "unknown"})
    assert bad_transform["trace"][5]["status"] == "failed"


def test_render_report_and_run_demo():
    result = run_system("demo")
    report = render_report(result)
    assert report == render_report(run_system("demo"))
    assert report.startswith("STATUS: ok\nMODE: demo")
    assert "MODULES (6): hello-world -> calculator" in report
    assert "TRACE:" in report and "DIAGNOSTICS: none" in report
    inventory_report = render_report(run_system("inventory"))
    assert "INVENTORY: modules=6 layers=6 capabilities=6 permissions=1" in inventory_report
    route_report = render_report(run_system("route"))
    assert "ROUTE:" in route_report and "1. hello-world (layer 1, handler=True)" in route_report
    error_report = render_report(run_system("demo", module_nodes={"hello-world": lambda p, c: {"ok": False, "reason": "offline"}}))
    assert error_report.startswith("STATUS: error")
    assert "MODULE_FAILED" in error_report and "DEPENDENCY_SKIPPED" in error_report
    demo = run_demo(verbose=False)
    assert demo["status"] == "ok" and len(demo["trace"]) == 6
```

## Examples

### Deterministic End-to-End Demo

```python
result = run_demo(verbose=False)
print(render_report(result))
print("validated modules:", len(run_system("validate")["modules"]))
```

### Inventory and Route Inspection

```python
inventory = run_system("inventory")
print(inventory["inventory"])
route = run_system("route")
for step in route["route"]:
    print(step["sequence"], step["module"], step["layer"], step["depends_on"])
```

### Custom Registry and Failure Injection

```python
custom = (
    ModuleSpec("ingest", "Ingest", "module", capabilities=("read",), inputs=("raw",), outputs=("clean",), permissions={"filesystem": ("read",)}),
    ModuleSpec("publish", "Publish", "module", dependencies=("ingest",), capabilities=("write",), inputs=("clean",), outputs=("status",), permissions={"filesystem": ("read", "write")}),
)
assert plan_system(custom)["modules"] == ["ingest", "publish"]
report = run_system("demo", module_nodes={"calculator": lambda p, c: {"ok": False, "reason": "mismatch"}})
print(report["status"], report["reason"])
dangling = run_system("validate", edges=[("hello-world", "nowhere")])
print(render_report(dangling))
```

## Conformance

- [ ] Frontmatter preserves id `system`, version `2.0.0`, type `system`, author, license, runtime, tags, six dependencies, capability `orchestrate`, and permissions.
- [ ] `MODULES`, `CAPABILITIES`, `EDGES`, and `run_system(mode="demo", payload=None, ...)` remain available and backward compatible.
- [ ] Registry metadata covers all six modules with ids, names, capabilities, inputs, outputs, versions, and permissions.
- [ ] Duplicate ids, unknown dependencies, dangling edges, invalid edges, empty registries, and cycles produce documented diagnostics.
- [ ] Topological order is deterministic, respects edges, and matches `MODULES` for the default chain.
- [ ] `validate`, `inventory`, and `route` modes never execute handlers and return structured reports.
- [ ] Demo execution runs all six modules offline, records six trace entries, and repeats identically.
- [ ] Handler failures skip dependents while independent branches complete.
- [ ] All Python tests pass when code fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Empty registry | Custom registry contains no specs | `EMPTY_REGISTRY` | Supply at least one `ModuleSpec` |
| Invalid spec | Registry item is not a `ModuleSpec` | `INVALID_MODULE_SPEC` | Use typed registry entries |
| Invalid module id | Id is malformed or longer than 64 characters | `INVALID_MODULE_ID` | Use lowercase hyphenated ids |
| Duplicate module | Two specs share an id | `DUPLICATE_MODULE` | Keep one spec per unique id |
| Missing metadata | Capabilities, inputs, or outputs empty or malformed | `MISSING_CAPABILITIES`, `MISSING_IO_METADATA` | Complete registry metadata |
| Invalid metadata | Metadata fields violate contract | `INVALID_METADATA`, `INVALID_TYPE`, `INVALID_VERSION`, `INVALID_DEPENDENCIES`, `INVALID_PERMISSIONS` | Follow metadata contract |
| Unknown dependency | Dependency id is not registered | `UNKNOWN_DEPENDENCY` | Register the dependency or remove it |
| Dangling edge | Explicit edge points to an unknown module | `DANGLING_EDGE` | Point edges at registered module ids |
| Invalid edge | Edge is malformed or has non-string endpoints | `INVALID_EDGE` | Pass a two-item `(source, target)` pair |
| Dependency cycle | Modules depend on each other recursively | `CYCLE` | Break the cycle or extract shared logic |
| Invalid mode or payload | Unsupported mode or non-object payload | `InvalidModeError`, `InvalidPayloadError` | Pass a documented mode and object payload |
| Unknown handler | Override key is not a planned module | `UNKNOWN_HANDLER` | Use module ids from the plan |
| Non-callable override | Handler override is not callable | `INVALID_HANDLER` | Pass a callable override |
| Handler exception | Handler raises during demo execution | `HANDLER_ERROR` | Fix handler or inspect trace reason |
| Handler contract break | Non-mapping result, missing `ok`, or invalid `outputs` | `INVALID_HANDLER_RESULT` | Return `{ok, outputs, notes}` |
| Module refusal | Handler returns `ok: false` | `MODULE_FAILED` | Inspect trace reason and fix payload |
| Missing handler | Planned module has no registered handler | `MISSING_HANDLER` | Register an override or default handler |
| Skipped dependent | Upstream dependency failed | `DEPENDENCY_SKIPPED` | Fix upstream failure before rerunning |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Inspect default ids, caps, edges | `MODULES`, `CAPABILITIES`, `EDGES` |
| Inspect default registry specs | `DEFAULT_REGISTRY`, `ModuleSpec` |
| Validate registry metadata | `validate_registry(specs)` |
| Build dependency plan | `plan_system(registry=None, edges=None)` |
| Validate, inventory, route, execute | `run_system(mode, payload, ...)` |
| Render deterministic report | `render_report(result)` |
| Run demo | `run_demo(verbose=True, payload=None)` |
| Handler table | `DEFAULT_HANDLERS` |

| Mode | Executes handlers | Returns trace | Purpose |
|------|-------------------|---------------|---------|
| `validate` | no | no | Validate metadata, topology, layers, permissions |
| `inventory` | no | no | Summarize registry metadata and aggregated permissions |
| `route` | no | no | Produce deterministic per-module routing plan |
| `demo` | yes | yes | Execute offline handlers with defaults or overrides |

## Related Modules

- [Hello World](modules/hello.mam) produces validated greetings with deterministic timestamps.
- [Calculator](modules/calculator.mam) performs validated arithmetic and safe expression evaluation.
- [Password Generator](modules/password-gen.mam) generates secure passwords with strength assessment.
- [String Utilities](modules/string-utils.mam) reverses, counts, and extracts text values.
- [Temperature Converter](modules/temperature.mam) converts Celsius, Fahrenheit, and Kelvin values.
- [Text Transform](modules/text-transform.mam) applies case and format transformations.
- [Basic Project Manifest](mam.toml) declares the multi-file project entry point and module globs.

## References

- [MAM Specification v2.0.0](../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../plan-doc/full-mam.md)
- [Capabilities Section Specification](../../../spec/sections/capabilities.md)
- [Dependencies Section Specification](../../../spec/sections/dependencies.md)
- [Advanced System Example](../advanced/system.mam)
- [Basic Project README](README.md)
- [CLI validation command](../../../cli/src/commands/validate.ts)
