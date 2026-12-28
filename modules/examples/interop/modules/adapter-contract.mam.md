---
# MAM Metadata
id: interop-adapter-contract
name: LIR Adapter Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  Contract for LIR language adapters and declaration handling: validates
  implementation declarations, builds JSON payloads for direct and composed
  invocations, parses protocol result lines with runtime precedence, and
  normalizes implementation errors into structured LIR failures.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interop
  - lir
  - adapter

dependencies: []

capabilities:
  - validate_declaration
  - build_payload
  - parse_result
  - normalize_error

permissions:
  filesystem:
    - read
---

# LIR Adapter Contract

An adapter sits between MAM orchestration and one host language. It receives a
validated declaration and JSON payload, starts a pinned runtime in a
controlled directory, and turns the protocol line on stdout into a normalized
result. This contract specifies each step boundaries and error precedence.

## Purpose

Define the adapter-facing rules for declarations, payloads, result parsing,
and error normalization used by the Python and Node adapters. The offline
reference implementation validates declarations with the same field rules as
the manifest parser, serializes direct and composed payloads deterministically,
parses runner stdout with the exact precedence of the shared adapter helper,
and converts exceptions or runner errors into structured `LirFailure` objects.

No code in this module spawns a subprocess, reads files, reads clocks, or
touches the network. Callers provide declaration objects, input values, and
captured process output; the module returns deterministic JSON envelopes.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| declaration | object | Yes | Implementation declaration from frontmatter |
| earlier_ids | list | No | Ids declared earlier, used to validate `inputFrom` ordering |
| project_root | string | No | Project root used for syntactic entry containment |
| inputs | object | Yes | System inputs object passed to the first implementation |
| upstream | any JSON value | No | Result value of the `inputFrom` implementation; required when composed |
| stdout | string | Yes | Captured standard output containing optional protocol marker lines |
| exit_code | integer or null | No | Process exit status, default 0 |
| stderr | string | No | Captured standard error used for diagnostics |
| max_output_bytes | integer | No | Byte cap applied to each captured stream, default 1048576 |
| spawn_error | string or object | No | Spawn failure code such as `ENOENT`, or an error object |
| error | string, object, or exception | Yes | Error value to normalize into a structured failure |
| code_hint | string | No | Known `LIR_*` code that overrides inferred failure code |
| context | any JSON value | No | Optional structured context retained in error details |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when validation or parsing succeeds; result envelopes use invocation `ok` |
| code | string or null | First diagnostic code when not successful |
| errors | list | Structured diagnostics `{field, code, message}` |
| declaration | object | Normalized declaration with resolved entry and default export |
| payload | object | JSON-compatible invocation payload |
| payloadText | string | Canonical sorted-key UTF-8 JSON text sent on stdin |
| payloadBytes | integer | UTF-8 byte length of `payloadText` |
| error | object | Normalized `{code, message, details}` LIR failure |

## Capabilities

### validate_declaration

Validate one implementation declaration against the manifest schema: required
`id`, `language`, and `entry`; allowed fields only; canonical language aliases;
identifier formats; project-relative containment; default exports; ordered
`inputFrom` references; permission and environment arrays; and positive
finite timeouts. Returns a normalized declaration with resolved entry or
structured diagnostics with `LIR_DECLARATION_INVALID` or `LIR_PATH_ESCAPE`.

### build_payload

Build the JSON value sent to an export. A declaration without `inputFrom`
receives the system inputs object directly. A declaration with `inputFrom`
requires an `upstream` value and receives `{ inputs, upstream }`; JSON `null`
is a valid upstream result. Inputs must be a JSON object and all values must
be strict JSON with finite numbers, string keys, no cycles, and safe integer
range. Returns canonical sorted-key JSON text and its byte size.

### parse_result

Parse captured process output into a normalized LIR result envelope using the
same precedence as the adapters: spawn failure, timeout, abort, output limit,
malformed protocol payload, non-zero exit or missing marker, missing value,
non-zero exit with claimed success, implementation error payload, then invalid
protocol payload. The protocol marker is the last stdout line beginning with
`__MAM_LIR_RESULT__`; that line is removed from diagnostic stdout. JSON parsing
rejects duplicate keys, non-finite constants, and non-object payloads.

### normalize_error

Normalize an exception, string, or runner error object into a structured
`LirFailure` with `code`, capped `message`, and `details` containing error
name, truncated stack, and optional JSON context. An explicit `code_hint`
takes precedence, then a known `code` in the error object, then
`LIR_INVOKE_FAILED`. Unknown hints or codes produce diagnostics instead of
silently inventing a code.

## Guarantees

- Default exports follow the runtime exactly: `main` for Python, `default` for
  JavaScript and TypeScript.
- Declaration validation rejects unknown keys, absolute entries, entries
  equal to the project root, entries escaping the root, self-references, and
  forward `inputFrom` references.
- Canonical payload text uses sorted object keys and compact separators so
  identical values produce identical bytes across hosts.
- Result parsing never treats process output as success when a spawn error,
  timeout, abort, output overflow, non-zero exit, or malformed protocol line
  is present.
- The protocol marker line is always removed from `stdout`, including from
  failure envelopes and malformed protocol diagnostics.
- Strings, numbers, booleans, lists, and objects are deep-checked for strict
  JSON compatibility; unsafe integers are rejected.
- Stack traces are truncated to 8000 characters and messages to 2000
  characters to bound diagnostic size.
- No hidden coercions: booleans are not numbers, tuples are not lists, and
  `NaN` or `Infinity` are never accepted.
- Every output is JSON-compatible and safe to serialize with `json.dumps`.

## Compatibility Window

- Contract version `2.0.0` matches the adapter protocol sentinel and the
  `LirInvocationResult` fields used by `contracts.mam`.
- Declaration fields accepted are exactly `id`, `language`, `entry`,
  `export`, `description`, `inputFrom`, `permissions`, `env`, and `timeoutMs`.
- Language aliases accepted on input are `py`, `python`, `python3`, `js`,
  `javascript`, `node`, `ts`, and `typescript`; canonical output uses
  `python`, `javascript`, and `typescript`.
- Protocol payload supports `{"ok": true, "value": ...}` and
  `{"ok": false, "error": {"name", "message", "stack"}}`.
- TypeScript implementations must emit erasable syntax; the adapter does not
  compile enums, namespaces with runtime values, parameter properties, or
  decorators.

## Breaking Change Policy

- Changing the sentinel, protocol payload shape, JSON precedence order, or
  default exports requires a new major version.
- Adding an optional declaration field or accepting a new alias is a minor
  change and must update `validate_declaration` and the twin document.
- Rejecting previously accepted JSON values is a breaking change for callers
  that relied on lenient serialization.
- Deprecated declaration keys are rejected for at least one minor release
  with an explicit unknown-field diagnostic before removal.

## Rules

- Declaration `id` starts with a letter or digit and contains only letters,
  digits, dots, underscores, and hyphens; duplicate detection belongs to the
  caller that owns the declaration list.
- Declaration `entry` is non-empty, contains no NUL byte, is not absolute on
  POSIX or Windows, and stays strictly inside the project root after
  normalization.
- `export` defaults by language and otherwise matches dotted identifier
  segments; empty or malformed exports are rejected.
- `inputFrom`, when present, names an id in `earlier_ids` and never the
  declaration itself. Without `earlier_ids`, ordering is reported as an
  unverified warning.
- `permissions` and `env` accept arrays of strings; blank entries are
  dropped, environment names must match `^[A-Za-z_][A-Za-z0-9_]*$`.
- `timeoutMs` must be a positive finite number and is floored to an integer.
- Direct payloads are JSON objects; composed payloads always have exactly
  `inputs` and `upstream` keys.
- Protocol parsing uses text decoded as UTF-8; line splitting accepts both
  LF and CRLF. The last marker line wins and lines after it are discarded
  from cleaned diagnostic stdout.
- Failure message fallback is `<language> implementation failed`; error name
  fallback is `Error`.
- Error stacks preserve runner text up to 8000 characters; messages preserve
  up to 2000 characters.
- The reference implementation performs no I/O and no process execution.

## Adapter Pipeline

```text
frontmatter declaration
    -> validate_declaration (schema, path containment, ordering)
    -> build_payload (canonical JSON stdin)
    -> runtime adapter (python runner or node runner)
    -> stdout lines: diagnostics + last __MAM_LIR_RESULT__ line
    -> parse_result (precedence + strict JSON)
    -> normalized LirInvocationResult envelope
```

## Workflow

```mermaid
flowchart TD
    A[declaration] --> B[validate_declaration]
    B --> C{valid}
    C -->|no| D[LIR_DECLARATION_INVALID or LIR_PATH_ESCAPE]
    C -->|yes| E{inputFrom present}
    E -->|no| F[payload is inputs]
    E -->|yes| G{upstream supplied}
    G -->|no| H[LIR_INPUT_INVALID]
    G -->|yes| I[payload is inputs plus upstream]
    F --> J[canonical JSON payloadText]
    I --> J
    K[captured stdout and process flags] --> L[parse_result]
    L --> M{spawn or timeout or abort or limit}
    M -->|yes| N[process failure result]
    M -->|no| O{protocol marker parsed}
    O -->|no| P[LIR_PROTOCOL or LIR_EXIT]
    O -->|yes| Q{payload ok}
    Q -->|true| R{value and exit code valid}
    R -->|yes| S[success envelope]
    R -->|no| T[LIR_RESULT_INVALID or LIR_EXIT]
    Q -->|false| U[LIR_INVOKE_FAILED with details]
    V[runner error or exception] --> W[normalize_error]
    W --> X[structured LirFailure]
```

## Python

Two consecutive Python fences define helpers and dataclasses, then the four
capability functions. Fences execute in document order.

```python
"""Pure adapter contract reference for the MAM Language Interoperability Runtime."""

from __future__ import annotations

import json
import math
import posixpath
import re
from dataclasses import dataclass
from typing import Any, Mapping

CONTRACT_VERSION = "2.0.0"
SENTINEL = "__MAM_LIR_RESULT__"
DEFAULT_MAX_OUTPUT_BYTES = 1_048_576
MAX_SAFE_INTEGER = 9_007_199_254_740_991
MAX_STACK_CHARS = 8_000
MAX_MESSAGE_CHARS = 2_000
SUPPORTED_LANGUAGES = ("python", "javascript", "typescript")
LANGUAGE_ALIASES = {
    "py": "python", "python": "python", "python3": "python",
    "js": "javascript", "javascript": "javascript", "node": "javascript",
    "ts": "typescript", "typescript": "typescript",
}
DEFAULT_EXPORTS = {"python": "main", "javascript": "default", "typescript": "default"}
ADAPTERS = {"python": "python", "javascript": "node", "typescript": "node"}
DECLARATION_KEYS = (
    "id", "language", "entry", "export", "description",
    "inputFrom", "permissions", "env", "timeoutMs",
)
ERROR_CODES = (
    "LIR_DECLARATION_INVALID", "LIR_ADAPTER_MISSING", "LIR_LANGUAGE_NOT_ALLOWED",
    "LIR_IMPLEMENTATION_NOT_ALLOWED", "LIR_PERMISSION_DENIED", "LIR_ENTRY_MISSING",
    "LIR_ENTRY_NOT_FILE", "LIR_PATH_ESCAPE", "LIR_RUNTIME_MISSING",
    "LIR_INPUT_INVALID", "LIR_TIMEOUT", "LIR_ABORTED", "LIR_OUTPUT_LIMIT",
    "LIR_EXIT", "LIR_PROTOCOL", "LIR_RESULT_INVALID", "LIR_INVOKE_FAILED",
)
IDENTIFIER_RE = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$")
ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
ENV_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ABSOLUTE_PATH_RE = re.compile(r"^(?:/|[A-Za-z]:)")
_MISSING = object()


@dataclass(frozen=True)
class Declaration:
    """Normalized implementation declaration returned by validation."""

    id: str
    language: str
    entry: str
    resolved_entry: str
    export: str
    input_from: str | None
    description: str | None
    permissions: tuple[str, ...]
    env: tuple[str, ...]
    timeout_ms: int | None

    def to_envelope(self) -> dict[str, Any]:
        """Return a JSON-compatible dictionary representation."""
        result: dict[str, Any] = {
            "id": self.id,
            "language": self.language,
            "adapter": ADAPTERS[self.language],
            "entry": self.entry,
            "resolvedEntry": self.resolved_entry,
            "export": self.export,
            "inputMode": "composed" if self.input_from else "system_inputs",
        }
        if self.input_from is not None:
            result["inputFrom"] = self.input_from
        if self.description is not None:
            result["description"] = self.description
        result["permissions"] = list(self.permissions)
        result["env"] = list(self.env)
        result["timeoutMs"] = self.timeout_ms
        return result


@dataclass(frozen=True)
class ProtocolExtraction:
    """Result of locating and parsing the LIR protocol line on stdout."""

    stdout: str
    found: bool
    payload: dict[str, Any] | None
    parse_error: str | None


def _issue(field: str, code: str, message: str) -> dict[str, str]:
    """Create one structured diagnostic record."""
    return {"field": field, "code": code, "message": message}


def _is_number(value: Any) -> bool:
    """Return True for finite numbers that are not booleans."""
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _json_issues(value: Any, path: str = "$", stack: set[int] | None = None) -> list[str]:
    """Return deterministic strict JSON compatibility diagnostics."""
    if stack is None:
        stack = set()
    if value is None or isinstance(value, (str, bool)):
        return []
    if isinstance(value, int):
        return [] if abs(value) <= MAX_SAFE_INTEGER else [f"{path}: integer outside safe range"]
    if isinstance(value, float):
        return [] if math.isfinite(value) else [f"{path}: number must be finite"]
    if isinstance(value, (list, dict)):
        marker = id(value)
        if marker in stack:
            return [f"{path}: circular reference"]
        stack.add(marker)
        issues: list[str] = []
        if isinstance(value, list):
            for index, item in enumerate(value):
                issues.extend(_json_issues(item, f"{path}[{index}]", stack))
        else:
            for key in sorted(value.keys(), key=lambda item: str(item)):
                if not isinstance(key, str):
                    issues.append(f"{path}: object key {key!r} is not a string")
                    continue
                display = key if re.match(r"^[A-Za-z_$][A-Za-z0-9_$]*$", key) else f"[{key!r}]"
                issues.extend(_json_issues(value[key], f"{path}.{display}", stack))
        stack.remove(marker)
        return issues
    return [f"{path}: unsupported {type(value).__name__} value"]


def _is_absolute(path: str) -> bool:
    """Return True for POSIX, Windows drive, or UNC absolute paths."""
    normalized = path.replace("\\", "/")
    return bool(ABSOLUTE_PATH_RE.match(normalized))


def _normalize_root(project_root: str) -> str:
    """Normalize a project root for deterministic POSIX-style path checks."""
    return posixpath.normpath(project_root.strip().replace("\\", "/"))


def _strict_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    """Reject duplicate object keys while decoding JSON."""
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate object key {key!r}")
        result[key] = value
    return result


def _reject_constant(token: str) -> Any:
    """Reject non-finite JSON constants such as NaN and Infinity."""
    raise ValueError(f"non-finite JSON constant {token}")


def _strict_json_loads(text: str) -> Any:
    """Decode strict JSON without duplicate keys or non-finite constants."""
    return json.loads(text, object_pairs_hook=_strict_pairs, parse_constant=_reject_constant)


def extract_protocol(stdout: str) -> ProtocolExtraction:
    """Locate the last protocol line and remove it from diagnostic stdout."""
    lines = re.split(r"\r?\n", stdout)
    marker_index = -1
    for index in range(len(lines) - 1, -1, -1):
        if lines[index].startswith(SENTINEL):
            marker_index = index
            break
    if marker_index < 0:
        return ProtocolExtraction(stdout, False, None, None)
    cleaned = "\n".join(lines[:marker_index])
    raw = lines[marker_index][len(SENTINEL):]
    try:
        parsed = _strict_json_loads(raw)
    except Exception as exc:  # noqa: BLE001 - parser errors become diagnostics
        return ProtocolExtraction(cleaned, False, None, str(exc))
    if not isinstance(parsed, dict):
        return ProtocolExtraction(cleaned, False, None, "protocol payload is not an object")
    return ProtocolExtraction(cleaned, True, parsed, None)


def _base_result(
    implementation_id: str,
    language: str,
    adapter: str,
    stdout: str,
    stderr: str,
    duration_ms: float,
    exit_code: int | None,
    timed_out: bool,
    aborted: bool,
    output_truncated: bool,
    command: str | None,
) -> dict[str, Any]:
    """Build the common metadata portion of a result envelope."""
    result: dict[str, Any] = {
        "implementationId": implementation_id,
        "language": language,
        "adapter": adapter,
    }
    if command is not None:
        result["command"] = command
    result.update({
        "stdout": stdout,
        "stderr": stderr,
        "durationMs": duration_ms,
        "exitCode": exit_code,
        "timedOut": timed_out,
        "aborted": aborted,
        "outputTruncated": output_truncated,
    })
    return result


def _result_failure(base: dict[str, Any], code: str, message: str,
                    details: dict[str, Any] | None = None) -> dict[str, Any]:
    """Attach a LIR failure object to a base result envelope."""
    error: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        error["details"] = details
    return {**base, "ok": False, "error": error}


def _failure(code: str, issues: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
    """Build a capability failure envelope."""
    envelope: dict[str, Any] = {"ok": False, "code": code, "errors": issues, "contract": CONTRACT_VERSION}
    envelope.update(extra)
    return envelope
```

```python
def validate_declaration(
    declaration: Any,
    earlier_ids: list[str] | None = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Validate and normalize one implementation declaration."""
    issues: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        issues.append(_issue(field, code, message))

    if not isinstance(declaration, Mapping):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("declaration", "LIR_DECLARATION_INVALID", "declaration must be a JSON object")],
                        warnings=[], declaration=None)
    data = dict(declaration)
    for key in sorted(str(key) for key in data if key not in DECLARATION_KEYS):
        add("declaration", "LIR_DECLARATION_INVALID",
            f'unknown field "{key}" (allowed: {", ".join(DECLARATION_KEYS)})')
    if not isinstance(project_root, str) or not project_root.strip():
        add("project_root", "LIR_DECLARATION_INVALID", "project_root must be a non-empty string")
        root = "."
    else:
        root = _normalize_root(project_root)

    earlier_set: set[str] | None
    if earlier_ids is None:
        earlier_set = None
    elif not isinstance(earlier_ids, (list, tuple)) or any(not isinstance(item, str) for item in earlier_ids):
        add("earlier_ids", "LIR_DECLARATION_INVALID", "earlier_ids must be an array of strings")
        earlier_set = None
    else:
        earlier_set = set(earlier_ids)

    declaration_id: str | None = None
    raw_id = data.get("id")
    if not isinstance(raw_id, str) or not raw_id.strip():
        add("id", "LIR_DECLARATION_INVALID", "id must be a non-empty string")
    else:
        declaration_id = raw_id.strip()
        if not ID_RE.match(declaration_id):
            add("id", "LIR_DECLARATION_INVALID",
                f'id "{declaration_id}" must start with a letter or digit and use only letters, digits, ".", "_" or "-"')

    language: str | None = None
    raw_language = data.get("language")
    if not isinstance(raw_language, str) or not raw_language.strip():
        add("language", "LIR_DECLARATION_INVALID", "language must be a non-empty string")
    else:
        canonical = LANGUAGE_ALIASES.get(raw_language.strip().lower())
        if canonical is None:
            add("language", "LIR_DECLARATION_INVALID",
                f'language "{raw_language.strip()}" is not supported (supported: {", ".join(SUPPORTED_LANGUAGES)})')
        else:
            language = canonical

    entry_relative = ""
    resolved_entry = ""
    raw_entry = data.get("entry")
    if not isinstance(raw_entry, str) or not raw_entry.strip():
        add("entry", "LIR_DECLARATION_INVALID", "entry must be a non-empty string")
    else:
        entry = raw_entry.strip()
        if "\x00" in entry:
            add("entry", "LIR_DECLARATION_INVALID", "entry must not contain a NUL byte")
        elif _is_absolute(entry):
            add("entry", "LIR_DECLARATION_INVALID", f"entry must be project-relative, not absolute: {entry}")
        else:
            normalized = posixpath.normpath(entry.replace("\\", "/"))
            candidate = posixpath.normpath(posixpath.join(root, normalized))
            relative = posixpath.relpath(candidate, root)
            if relative in ("", ".", "..") or relative.startswith("../"):
                add("entry", "LIR_PATH_ESCAPE", f'entry "{entry}" escapes the project root "{root}"')
            else:
                entry_relative = relative
                resolved_entry = candidate

    export_name: str | None = None
    raw_export = data.get("export")
    if raw_export is None:
        if language is not None:
            export_name = DEFAULT_EXPORTS[language]
    elif not isinstance(raw_export, str):
        add("export", "LIR_DECLARATION_INVALID", "export must be a string when provided")
    else:
        trimmed_export = raw_export.strip()
        if not IDENTIFIER_RE.match(trimmed_export):
            add("export", "LIR_DECLARATION_INVALID", f'export "{trimmed_export}" is not a valid export path')
        else:
            export_name = trimmed_export

    description: str | None = None
    raw_description = data.get("description")
    if raw_description is not None:
        if not isinstance(raw_description, str):
            add("description", "LIR_DECLARATION_INVALID", "description must be a string when provided")
        else:
            description = raw_description.strip() or None

    input_from: str | None = None
    raw_input_from = data.get("inputFrom")
    if raw_input_from is not None:
        if not isinstance(raw_input_from, str):
            add("inputFrom", "LIR_DECLARATION_INVALID", "inputFrom must be a string when provided")
        else:
            target = raw_input_from.strip()
            if not target:
                add("inputFrom", "LIR_DECLARATION_INVALID",
                    "inputFrom must reference an earlier implementation in the same declaration list")
            elif declaration_id is not None and target == declaration_id:
                add("inputFrom", "LIR_DECLARATION_INVALID", "inputFrom cannot reference the declaration itself")
            elif earlier_set is not None and target not in earlier_set:
                add("inputFrom", "LIR_DECLARATION_INVALID",
                    f'inputFrom "{target}" must reference an earlier implementation in the same declaration list')
            else:
                input_from = target
                if earlier_set is None:
                    warnings.append(_issue("inputFrom", "UNVERIFIED_INPUT_FROM",
                                           "inputFrom ordering was not verified because earlier_ids was not supplied"))

    permissions: list[str] = []
    raw_permissions = data.get("permissions")
    if raw_permissions is not None:
        if not isinstance(raw_permissions, list) or any(not isinstance(item, str) for item in raw_permissions):
            add("permissions", "LIR_DECLARATION_INVALID", "permissions must be an array of strings")
        else:
            permissions = [item.strip() for item in raw_permissions if item.strip()]

    environment: list[str] = []
    raw_env = data.get("env")
    if raw_env is not None:
        if not isinstance(raw_env, list) or any(not isinstance(item, str) for item in raw_env):
            add("env", "LIR_DECLARATION_INVALID", "env must be an array of strings")
        else:
            for item in raw_env:
                name = item.strip()
                if not name:
                    continue
                if not ENV_RE.match(name):
                    add("env", "LIR_DECLARATION_INVALID", f"env contains an invalid variable name: {name}")
                environment.append(name)

    timeout_ms: int | None = None
    raw_timeout = data.get("timeoutMs")
    if raw_timeout is not None:
        if not _is_number(raw_timeout) or raw_timeout <= 0:
            add("timeoutMs", "LIR_DECLARATION_INVALID", "timeoutMs must be a positive number")
        else:
            timeout_ms = math.floor(raw_timeout)

    if issues:
        return _failure(issues[0]["code"], issues, warnings=warnings, declaration=None)
    assert declaration_id is not None and language is not None and export_name is not None
    normalized = Declaration(declaration_id, language, entry_relative, resolved_entry, export_name,
                             input_from, description, tuple(permissions), tuple(environment), timeout_ms)
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "warnings": warnings,
        "declaration": normalized.to_envelope(),
        "contract": CONTRACT_VERSION,
    }


def build_payload(
    declaration: Any,
    inputs: Any,
    upstream: Any = _MISSING,
    earlier_ids: list[str] | None = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Build the canonical JSON payload for an implementation invocation."""
    validated = validate_declaration(declaration, earlier_ids=earlier_ids, project_root=project_root)
    if not validated["ok"]:
        return _failure(validated["code"], validated["errors"], warnings=validated.get("warnings", []),
                        inputMode=None, payload=None, payloadText=None, payloadBytes=None)
    declaration_info = validated["declaration"]
    input_mode = declaration_info["inputMode"]
    issues: list[dict[str, str]] = []
    if not isinstance(inputs, dict):
        issues.append(_issue("inputs", "LIR_INPUT_INVALID", "inputs must be a JSON object"))
    else:
        for problem in _json_issues(inputs, "inputs"):
            issues.append(_issue("inputs", "LIR_INPUT_INVALID", problem))
    if input_mode == "composed":
        if upstream is _MISSING:
            issues.append(_issue("upstream", "LIR_INPUT_INVALID",
                                 "inputFrom requires an upstream value"))
        else:
            for problem in _json_issues(upstream, "upstream"):
                issues.append(_issue("upstream", "LIR_INPUT_INVALID", problem))
    elif upstream is not _MISSING:
        issues.append(_issue("upstream", "LIR_INPUT_INVALID",
                             "upstream is only valid when the declaration uses inputFrom"))
    if issues:
        return _failure(issues[0]["code"], issues, warnings=validated.get("warnings", []),
                        inputMode=input_mode, payload=None, payloadText=None, payloadBytes=None)
    payload: dict[str, Any] = {"inputs": inputs, "upstream": upstream} if input_mode == "composed" else inputs
    payload_text = json.dumps(payload, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":"))
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "warnings": validated.get("warnings", []),
        "declaration": declaration_info,
        "inputMode": input_mode,
        "payload": payload,
        "payloadText": payload_text,
        "payloadBytes": len(payload_text.encode("utf-8")),
        "contract": CONTRACT_VERSION,
    }


def parse_result(
    stdout: Any,
    exit_code: Any = 0,
    *,
    stderr: Any = "",
    timed_out: Any = False,
    aborted: Any = False,
    output_truncated: Any = False,
    max_output_bytes: Any = None,
    spawn_error: Any = None,
    implementation_id: Any = "unknown",
    language: Any = "python",
    adapter: Any = "python",
    duration_ms: Any = 0,
    timeout_ms: Any = None,
    command: Any = None,
) -> dict[str, Any]:
    """Convert captured process output into a normalized LIR result envelope."""
    argument_issues: list[dict[str, str]] = []

    def check_arg(condition: bool, field: str, message: str) -> None:
        if not condition:
            argument_issues.append(_issue(field, "LIR_DECLARATION_INVALID", message))

    check_arg(isinstance(stdout, str), "stdout", "stdout must be a string")
    check_arg(exit_code is None or (isinstance(exit_code, int) and not isinstance(exit_code, bool)),
              "exit_code", "exit_code must be an integer or null")
    check_arg(isinstance(stderr, str), "stderr", "stderr must be a string")
    for flag_name, flag_value in (("timed_out", timed_out), ("aborted", aborted),
                                  ("output_truncated", output_truncated)):
        check_arg(isinstance(flag_value, bool), flag_name, f"{flag_name} must be a boolean")
    check_arg(max_output_bytes is None or (isinstance(max_output_bytes, int)
              and not isinstance(max_output_bytes, bool) and max_output_bytes > 0),
              "max_output_bytes", "max_output_bytes must be a positive integer or null")
    check_arg(_is_number(duration_ms) and duration_ms >= 0, "duration_ms",
              "duration_ms must be a finite number >= 0")
    check_arg(timeout_ms is None or _is_number(timeout_ms), "timeout_ms",
              "timeout_ms must be a finite number or null")
    check_arg(command is None or (isinstance(command, str) and bool(command.strip())),
              "command", "command must be a non-empty string or null")
    check_arg(isinstance(implementation_id, str) and bool(implementation_id.strip()),
              "implementation_id", "implementation_id must be a non-empty string")
    canonical_language = (
        LANGUAGE_ALIASES.get(language.strip().lower()) if isinstance(language, str) else None
    )
    check_arg(canonical_language is not None, "language",
              f'language must be one of {list(SUPPORTED_LANGUAGES)}')
    check_arg(isinstance(adapter, str) and bool(adapter.strip()), "adapter",
              "adapter must be a non-empty string")
    if argument_issues:
        safe_stdout = stdout if isinstance(stdout, str) else ""
        safe_stderr = stderr if isinstance(stderr, str) else ""
        safe_id = implementation_id if isinstance(implementation_id, str) and implementation_id.strip() else "invalid"
        base = _base_result(
            safe_id, canonical_language or "python",
            adapter if isinstance(adapter, str) and adapter.strip() else "invalid",
            safe_stdout, safe_stderr,
            duration_ms if _is_number(duration_ms) and duration_ms >= 0 else 0,
            exit_code if exit_code is None or (isinstance(exit_code, int) and not isinstance(exit_code, bool)) else None,
            timed_out if isinstance(timed_out, bool) else False,
            aborted if isinstance(aborted, bool) else False,
            output_truncated if isinstance(output_truncated, bool) else False,
            command if isinstance(command, str) and command.strip() else None,
        )
        return _result_failure(base, "LIR_DECLARATION_INVALID", "invalid parse_result arguments",
                               {"errors": argument_issues})

    effective_limit = max_output_bytes if max_output_bytes is not None else DEFAULT_MAX_OUTPUT_BYTES
    stdout_bytes = stdout.encode("utf-8")
    stderr_bytes = stderr.encode("utf-8")
    stdout_capped = len(stdout_bytes) > effective_limit
    stderr_capped = len(stderr_bytes) > effective_limit
    working_stdout = stdout_bytes[:effective_limit].decode("utf-8", errors="replace") if stdout_capped else stdout
    truncated = bool(output_truncated or stdout_capped or stderr_capped)
    protocol = extract_protocol(working_stdout)
    base = _base_result(implementation_id.strip(), canonical_language, adapter.strip(),
                        protocol.stdout, stderr, duration_ms, exit_code, timed_out,
                        aborted, truncated, command.strip() if isinstance(command, str) else None)

    if spawn_error is not None:
        if isinstance(spawn_error, Mapping):
            spawn_code = spawn_error.get("code")
            spawn_message = spawn_error.get("message")
            missing = spawn_code == "ENOENT"
            detail = spawn_message if isinstance(spawn_message, str) and spawn_message else str(spawn_code or spawn_error)
        else:
            missing = spawn_error == "ENOENT"
            detail = str(spawn_error)
        if missing:
            return _result_failure(base, "LIR_RUNTIME_MISSING",
                                   f'{adapter.strip()} runtime not found: {command or adapter.strip()}')
        return _result_failure(base, "LIR_INVOKE_FAILED", f"Failed to start {adapter.strip()}: {detail}")
    if timed_out:
        suffix = f" after {timeout_ms}ms" if timeout_ms is not None else ""
        return _result_failure(base, "LIR_TIMEOUT",
                               f'{canonical_language} implementation "{implementation_id.strip()}" timed out{suffix}')
    if aborted:
        return _result_failure(base, "LIR_ABORTED",
                               f'Execution of "{implementation_id.strip()}" was aborted')
    if truncated and not protocol.found:
        return _result_failure(base, "LIR_OUTPUT_LIMIT",
                               f"Output exceeded the {effective_limit}-byte limit before a result was produced")
    if protocol.parse_error is not None:
        return _result_failure(base, "LIR_PROTOCOL",
                               f"Malformed LIR protocol payload: {protocol.parse_error}")
    if not protocol.found or protocol.payload is None:
        stderr_trimmed = stderr.strip()
        if exit_code != 0:
            code_text = "null" if exit_code is None else str(exit_code)
            suffix = f": {stderr_trimmed}" if stderr_trimmed else ""
            return _result_failure(base, "LIR_EXIT",
                                   f"{canonical_language} implementation exited with code {code_text}{suffix}")
        return _result_failure(base, "LIR_PROTOCOL",
                               f"{canonical_language} implementation produced no LIR result marker")
    payload = protocol.payload
    if payload.get("ok") is True:
        if "value" not in payload:
            return _result_failure(base, "LIR_RESULT_INVALID",
                                   'LIR protocol success payload is missing "value"')
        value_problems = _json_issues(payload["value"], "value")
        if value_problems:
            return _result_failure(base, "LIR_RESULT_INVALID",
                                   "LIR result value is not JSON-compatible: " + "; ".join(value_problems))
        if exit_code != 0:
            code_text = "null" if exit_code is None else str(exit_code)
            return _result_failure(base, "LIR_EXIT",
                                   f"{canonical_language} implementation reported success but exited with code {code_text}")
        return {**base, "ok": True, "value": payload["value"]}
    if payload.get("ok") is False:
        error = payload.get("error")
        error_object = error if isinstance(error, dict) else {}
        raw_name = error_object.get("name")
        name = raw_name.strip() if isinstance(raw_name, str) and raw_name.strip() else "Error"
        raw_message = error_object.get("message")
        message = (raw_message if isinstance(raw_message, str) and raw_message.strip()
                   else f"{canonical_language} implementation failed")
        details: dict[str, Any] = {"name": name}
        raw_stack = error_object.get("stack")
        if isinstance(raw_stack, str):
            details["stack"] = raw_stack[:MAX_STACK_CHARS]
        return _result_failure(base, "LIR_INVOKE_FAILED", message, details)
    return _result_failure(base, "LIR_PROTOCOL",
                           'LIR protocol payload is missing a boolean "ok" field')


def normalize_error(
    error: Any,
    *,
    code_hint: str | None = None,
    context: Any = None,
) -> dict[str, Any]:
    """Normalize an exception, string, or runner error into a LirFailure."""
    diagnostics: list[dict[str, str]] = []
    if code_hint is not None and code_hint not in ERROR_CODES:
        diagnostics.append(_issue("code_hint", "LIR_DECLARATION_INVALID",
                                  f'unknown code_hint "{code_hint}"; falling back to LIR_INVOKE_FAILED'))
    name = "Error"
    message = ""
    stack: str | None = None
    source_code: str | None = None
    if isinstance(error, BaseException):
        name = type(error).__name__
        message = str(error)
    elif isinstance(error, str):
        message = error
    elif isinstance(error, Mapping):
        raw_name = error.get("name")
        if isinstance(raw_name, str) and raw_name.strip():
            name = raw_name.strip()
        raw_message = error.get("message")
        if isinstance(raw_message, str):
            message = raw_message
        raw_stack = error.get("stack")
        if isinstance(raw_stack, str) and raw_stack:
            stack = raw_stack[:MAX_STACK_CHARS]
        raw_code = error.get("code")
        if isinstance(raw_code, str):
            if raw_code in ERROR_CODES:
                source_code = raw_code
            else:
                diagnostics.append(_issue("error.code", "LIR_INVOKE_FAILED",
                                          f'unknown error code "{raw_code}" was ignored'))
    else:
        diagnostics.append(_issue("error", "LIR_DECLARATION_INVALID",
                                  "error must be a string, mapping, exception, or null"))
    message = message.strip() or f"{name} failed"
    if len(message) > MAX_MESSAGE_CHARS:
        message = message[:MAX_MESSAGE_CHARS]
    if code_hint in ERROR_CODES:
        code = code_hint
    elif source_code is not None:
        code = source_code
    else:
        code = "LIR_INVOKE_FAILED"
    details: dict[str, Any] = {"name": name}
    if stack is not None:
        details["stack"] = stack
    if context is not None:
        context_problems = _json_issues(context, "context")
        if context_problems:
            diagnostics.append(_issue("context", "LIR_INPUT_INVALID",
                                      "context is not JSON-compatible: " + "; ".join(context_problems)))
        else:
            details["context"] = context
    failure = {"code": code, "message": message, "details": details}
    return {
        "ok": False,
        "code": code,
        "error": failure,
        "errors": diagnostics,
        "contract": CONTRACT_VERSION,
    }
```

## Tests

### Input

```yaml
declaration: {id: normalize, language: python, entry: src/normalize.py, export: normalize}
composed: {id: score, language: typescript, entry: src/score.ts, export: score, inputFrom: normalize}
inputs: {name: "  Ada Lovelace  "}
upstream: {name: ada lovelace, length: 12, tokens: [ada, lovelace]}
stdout: "__MAM_LIR_RESULT__{\"ok\":true,\"value\":{\"score\":122}}\n"
```

### Expected

```yaml
payload_mode: system_inputs
composed_payload_keys: [inputs, upstream]
canonical_payload: '{"name":"  Ada Lovelace  "}'
parsed_status: ok
parsed_value: {score: 122}
timeout_code: LIR_TIMEOUT
unknown_error_fallback: LIR_INVOKE_FAILED
```

```python
def _envelope_parse(*args, **kwargs):
    result = parse_result(*args, **kwargs)
    json.dumps(result, allow_nan=False)
    return result


def test_validate_declaration():
    report = validate_declaration(
        {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"},
        earlier_ids=[])
    assert report["ok"] is True, report["errors"]
    info = report["declaration"]
    assert info["language"] == "python" and info["adapter"] == "python"
    assert info["entry"] == "src/normalize.py" and info["resolvedEntry"] == "src/normalize.py"
    assert info["inputMode"] == "system_inputs" and info["export"] == "normalize"
    minimal = validate_declaration({"id": "a", "language": "py", "entry": "./src/../src/a.py"},
                                   project_root="/repo")
    assert minimal["ok"] is True and minimal["declaration"]["export"] == "main"
    assert minimal["declaration"]["entry"] == "src/a.py"
    assert minimal["declaration"]["resolvedEntry"] == "/repo/src/a.py"
    default_ts = validate_declaration({"id": "b", "language": "ts", "entry": "src/b.ts"}, project_root="/repo")
    assert default_ts["declaration"]["export"] == "default"
    assert default_ts["declaration"]["adapter"] == "node"
    composed = validate_declaration({
        "id": "score", "language": "typescript", "entry": "src\\score.ts", "export": "score.core",
        "inputFrom": "normalize", "description": "  score  ", "permissions": ["process:spawn", " "],
        "env": ["LANG", " "], "timeoutMs": 1500.9}, earlier_ids=["normalize"], project_root="/repo")
    assert composed["ok"] is True, composed["errors"]
    info = composed["declaration"]
    assert info["inputMode"] == "composed" and info["inputFrom"] == "normalize"
    assert info["entry"] == "src/score.ts" and info["description"] == "score"
    assert info["permissions"] == ["process:spawn"] and info["env"] == ["LANG"]
    assert info["timeoutMs"] == 1500
    unverified = validate_declaration({
        "id": "score", "language": "typescript", "entry": "src/score.ts", "inputFrom": "normalize"})
    assert unverified["ok"] is True and unverified["warnings"][0]["code"] == "UNVERIFIED_INPUT_FROM"
    escape = validate_declaration({"id": "x", "language": "python", "entry": "../secret.py"}, project_root="/repo")
    assert escape["ok"] is False and escape["code"] == "LIR_PATH_ESCAPE"
    assert validate_declaration({"id": "x", "language": "python", "entry": "."}, project_root="/repo")["code"] == "LIR_PATH_ESCAPE"
    invalid_pairs = [
        ({"id": "x", "language": "python", "entry": "/abs/a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "C:\\abs\\a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "\\\\server\\share\\a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a\x00.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "unknown": 1}, "LIR_DECLARATION_INVALID"),
        ({"id": "-x", "language": "python", "entry": "src/a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "", "language": "python", "entry": "src/a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "rust", "entry": "src/a.py"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "export": ""}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "export": 7}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "description": 7}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "inputFrom": "x"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "permissions": "spawn"}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "env": ["1BAD"]}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": 0}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": True}, "LIR_DECLARATION_INVALID"),
        ({"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": float("inf")}, "LIR_DECLARATION_INVALID"),
        ("not a declaration", "LIR_DECLARATION_INVALID"),
    ]
    for candidate, expected in invalid_pairs:
        result = validate_declaration(candidate, earlier_ids=[])
        assert result["ok"] is False and result["code"] == expected, (candidate, result)
        assert result["declaration"] is None and result["errors"]
    forward = validate_declaration(
        {"id": "score", "language": "typescript", "entry": "src/score.ts", "inputFrom": "later"},
        earlier_ids=["normalize"])
    assert forward["code"] == "LIR_DECLARATION_INVALID"
    assert validate_declaration({"id": "x", "language": "python", "entry": "a.py"}, earlier_ids="bad")["ok"] is False


def test_build_payload():
    declaration = {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"}
    inputs = {"name": "  Ada Lovelace  "}
    direct = build_payload(declaration, inputs, earlier_ids=[])
    assert direct["ok"] is True, direct["errors"]
    assert direct["inputMode"] == "system_inputs" and direct["payload"] == inputs
    assert direct["payloadText"] == '{"name":"  Ada Lovelace  "}'
    assert direct["payloadBytes"] == len(direct["payloadText"].encode("utf-8"))
    ordered = build_payload(declaration, {"b": 1, "a": {"y": 2, "x": [1, 2]}})
    assert ordered["payloadText"] == '{"a":{"x":[1,2],"y":2},"b":1}'
    assert direct["payload"] is inputs

    composed_decl = {"id": "score", "language": "typescript", "entry": "src/score.ts",
                     "export": "score", "inputFrom": "normalize"}
    upstream = {"name": "ada lovelace", "length": 12, "tokens": ["ada", "lovelace"]}
    composed = build_payload(composed_decl, inputs, upstream, earlier_ids=["normalize"])
    assert composed["ok"] is True and composed["inputMode"] == "composed"
    assert set(composed["payload"]) == {"inputs", "upstream"}
    assert composed["payload"]["upstream"] == upstream
    assert composed["payloadText"] == json.dumps(composed["payload"], sort_keys=True, separators=(",", ":"))
    null_upstream = build_payload(composed_decl, {}, None, earlier_ids=["normalize"])
    assert null_upstream["ok"] is True and null_upstream["payload"]["upstream"] is None

    assert build_payload(composed_decl, inputs, earlier_ids=["normalize"])["code"] == "LIR_INPUT_INVALID"
    assert build_payload(declaration, inputs, upstream)["code"] == "LIR_INPUT_INVALID"
    circular: list = []
    circular.append(circular)
    bad_payloads = [
        (declaration, [], {}, "LIR_INPUT_INVALID"),
        (declaration, {"bad": float("nan")}, None, "LIR_INPUT_INVALID"),
        (declaration, {"bad": float("inf")}, None, "LIR_INPUT_INVALID"),
        (declaration, {"bad": {1, 2}}, None, "LIR_INPUT_INVALID"),
        (declaration, {"bad": (1, 2)}, None, "LIR_INPUT_INVALID"),
        (declaration, {1: "key"}, None, "LIR_INPUT_INVALID"),
        (declaration, {"bad": circular}, None, "LIR_INPUT_INVALID"),
        (declaration, {"bad": 2**63}, None, "LIR_INPUT_INVALID"),
        (composed_decl, inputs, {"bad": float("nan")}, "LIR_INPUT_INVALID"),
        (composed_decl, inputs, circular, "LIR_INPUT_INVALID"),
        ({"id": "x"}, inputs, None, "LIR_DECLARATION_INVALID"),
    ]
    for decl, payload_input, extra, expected in bad_payloads:
        kwargs = {"earlier_ids": ["normalize"]}
        if expected == "LIR_DECLARATION_INVALID":
            result = build_payload(decl, payload_input)
        elif decl is composed_decl:
            result = build_payload(decl, payload_input, extra, **kwargs)
        else:
            result = build_payload(decl, payload_input)
        assert result["ok"] is False and result["code"] == expected, (decl, payload_input, result)
        assert result["payload"] is None and result["payloadText"] is None
    json.dumps(direct, allow_nan=False)


def test_parse_result_precedence_and_protocol():
    ok_stdout = "diagnostic line\n__MAM_LIR_RESULT__{\"ok\":true,\"value\":{\"score\":122}}\n"
    success = _envelope_parse(ok_stdout, 0, stderr="warn\n", implementation_id="score",
                              language="typescript", adapter="node", duration_ms=18.5)
    assert success["ok"] is True and success["value"] == {"score": 122}
    assert success["stdout"] == "diagnostic line" and success["stderr"] == "warn\n"
    assert success["implementationId"] == "score" and success["language"] == "typescript"
    assert success["adapter"] == "node" and success["durationMs"] == 18.5
    assert success["exitCode"] == 0 and success["timedOut"] is False and success["outputTruncated"] is False
    assert "command" not in success
    with_command = _envelope_parse(ok_stdout, command="node")
    assert with_command["command"] == "node"

    multiple = _envelope_parse("first\n__MAM_LIR_RESULT__{\"ok\":false,\"error\":{\"message\":\"old\"}}\n"
                               "diagnostic\n__MAM_LIR_RESULT__{\"ok\":true,\"value\":null}\n")
    assert multiple["ok"] is True and multiple["value"] is None
    assert "diagnostic" in multiple["stdout"] and "__MAM" in multiple["stdout"]
    crlf = _envelope_parse("diag\r\n__MAM_LIR_RESULT__{\"ok\":true,\"value\":1}\r\n")
    assert crlf["ok"] is True and crlf["value"] == 1 and crlf["stdout"] == "diag"

    failed_payload = _envelope_parse(
        "__MAM_LIR_RESULT__" + json.dumps({"ok": False, "error": {
            "name": "ValueError", "message": "bad name", "stack": "x" * 9000}}),
        1, implementation_id="normalize")
    assert failed_payload["ok"] is False and failed_payload["error"]["code"] == "LIR_INVOKE_FAILED"
    assert failed_payload["error"]["message"] == "bad name"
    details = failed_payload["error"]["details"]
    assert details["name"] == "ValueError" and len(details["stack"]) == MAX_STACK_CHARS
    sparse_error = _envelope_parse("__MAM_LIR_RESULT__{\"ok\":false,\"error\":null}")
    assert sparse_error["error"]["code"] == "LIR_INVOKE_FAILED"
    assert sparse_error["error"]["message"] == "python implementation failed"
    assert sparse_error["error"]["details"] == {"name": "Error"}

    cases = [
        ("__MAM_LIR_RESULT__{bad json", 0, {}, "LIR_PROTOCOL"),
        ("__MAM_LIR_RESULT__[1,2]", 0, {}, "LIR_PROTOCOL"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"value\":NaN}", 0, {}, "LIR_PROTOCOL"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"ok\":true,\"value\":1}", 0, {}, "LIR_PROTOCOL"),
        ("no marker\n", 0, {}, "LIR_PROTOCOL"),
        ("no marker\n", 2, {"stderr": "boom\n"}, "LIR_EXIT"),
        ("no marker\n", None, {}, "LIR_EXIT"),
        ("__MAM_LIR_RESULT__{\"ok\":true}", 0, {}, "LIR_RESULT_INVALID"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"value\":9007199254740992}", 0, {}, "LIR_RESULT_INVALID"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"value\":1}", 1, {}, "LIR_EXIT"),
        ("__MAM_LIR_RESULT__{\"value\":1}", 0, {}, "LIR_PROTOCOL"),
        ("__MAM_LIR_RESULT__{\"ok\":1,\"value\":1}", 0, {}, "LIR_PROTOCOL"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"value\":1}", 0, {"timed_out": True, "exit_code": None}, "LIR_TIMEOUT"),
        ("__MAM_LIR_RESULT__{\"ok\":true,\"value\":1}", 0, {"aborted": True}, "LIR_ABORTED"),
        ("x" * 30, 0, {"max_output_bytes": 10}, "LIR_OUTPUT_LIMIT"),
        ("", 0, {"spawn_error": "ENOENT"}, "LIR_RUNTIME_MISSING"),
        ("", 0, {"spawn_error": {"code": "EACCES", "message": "denied"}}, "LIR_INVOKE_FAILED"),
    ]
    for stdout, exit_code, kwargs, expected in cases:
        if "exit_code" in kwargs:
            kwargs = dict(kwargs)
            exit_code = kwargs.pop("exit_code")
        result = _envelope_parse(stdout, exit_code, **kwargs)
        assert result["ok"] is False and result["error"]["code"] == expected, (stdout, kwargs, result)
    timeout = _envelope_parse("x", None, timed_out=True, timeout_ms=500, implementation_id="slow")
    assert timeout["error"]["code"] == "LIR_TIMEOUT" and "500ms" in timeout["error"]["message"]
    assert "slow" in timeout["error"]["message"]
    truncated = _envelope_parse("x" * 100 + "__MAM_LIR_RESULT__{\"ok\":true,\"value\":1}", 0, max_output_bytes=10,
                                output_truncated=True)
    assert truncated["error"]["code"] == "LIR_OUTPUT_LIMIT"
    runtime_missing = _envelope_parse("", 0, spawn_error="ENOENT", language="typescript", adapter="node")
    assert "node" in runtime_missing["error"]["message"]
    for bad_args in (
        (None,), (1,), ("", "zero"), ("", 0, {"stderr": 1}), ("", 0, {"timed_out": 1}),
        ("", 0, {"aborted": "no"}), ("", 0, {"max_output_bytes": 0}),
        ("", 0, {"duration_ms": -1}), ("", 0, {"language": "rust"}),
        ("", 0, {"implementation_id": ""}), ("", 0, {"adapter": ""}),
    ):
        stdout_arg = bad_args[0]
        exit_arg = bad_args[1] if len(bad_args) > 1 else 0
        kwargs = bad_args[2] if len(bad_args) > 2 else {}
        result = _envelope_parse(stdout_arg, exit_arg, **kwargs)
        assert result["ok"] is False and result["error"]["code"] == "LIR_DECLARATION_INVALID"
        assert result["error"]["details"]["errors"]


def test_normalize_error():
    report = normalize_error({"name": "TypeError", "message": "bad shape", "stack": "trace" * 3000})
    assert report["ok"] is False and report["code"] == "LIR_INVOKE_FAILED"
    failure = report["error"]
    assert failure["code"] == "LIR_INVOKE_FAILED" and failure["message"] == "bad shape"
    assert failure["details"]["name"] == "TypeError"
    assert len(failure["details"]["stack"]) == MAX_STACK_CHARS
    json.dumps(report, allow_nan=False)

    assert normalize_error("plain failure")["error"]["message"] == "plain failure"
    assert normalize_error("")["error"]["message"] == "Error failed"
    assert normalize_error(None)["error"]["message"] == "Error failed"
    assert normalize_error(ValueError("bad value"))["error"]["details"]["name"] == "ValueError"
    hinted = normalize_error("late", code_hint="LIR_TIMEOUT")
    assert hinted["code"] == "LIR_TIMEOUT" and hinted["error"]["code"] == "LIR_TIMEOUT"
    hinted_context = normalize_error({"message": "x"}, code_hint="LIR_INVOKE_FAILED",
                                     context={"step": 2, "tags": ["a"]})
    assert hinted_context["error"]["details"]["context"] == {"step": 2, "tags": ["a"]}
    sourced = normalize_error({"code": "LIR_PROTOCOL", "message": "wire"})
    assert sourced["error"]["code"] == "LIR_PROTOCOL" and sourced["errors"] == []
    hinted_wins = normalize_error({"code": "LIR_PROTOCOL", "message": "wire"}, code_hint="LIR_EXIT")
    assert hinted_wins["error"]["code"] == "LIR_EXIT"
    unknown_hint = normalize_error("x", code_hint="LIR_FUTURE")
    assert unknown_hint["error"]["code"] == "LIR_INVOKE_FAILED" and unknown_hint["errors"]
    unknown_code = normalize_error({"code": "LIR_FUTURE", "message": "x"})
    assert unknown_code["error"]["code"] == "LIR_INVOKE_FAILED" and unknown_code["errors"]
    bad_context = normalize_error("x", context={"bad": float("nan")})
    assert "context" not in bad_context["error"]["details"] and bad_context["errors"]
    long_message = normalize_error("m" * 5000)
    assert len(long_message["error"]["message"]) == MAX_MESSAGE_CHARS
    invalid = normalize_error(12345)
    assert invalid["error"]["code"] == "LIR_INVOKE_FAILED" and invalid["errors"]
    json.dumps(long_message, allow_nan=False)


_LIR_TESTS = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
for _lir_test in _LIR_TESTS:
    _lir_test()
print(f"PASS: {len(_LIR_TESTS)} adapter contract tests")
```

## Examples

### Example 1: Build Payloads for Both Demo Steps

```python
NORMALIZE = {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"}
SCORE = {"id": "score", "language": "typescript", "entry": "src/score.ts",
         "export": "score", "inputFrom": "normalize"}
inputs = {"name": "  Ada Lovelace  "}
direct = build_payload(NORMALIZE, inputs, project_root="/workspace/interop")
assert direct["ok"] is True
print("normalize stdin:", direct["payloadText"], direct["payloadBytes"], "bytes")
upstream = {"name": "ada lovelace", "length": 12, "tokens": ["ada", "lovelace"]}
composed = build_payload(SCORE, inputs, upstream, earlier_ids=["normalize"], project_root="/workspace/interop")
assert composed["ok"] is True
print("score keys:", sorted(composed["payload"]), "bytes:", composed["payloadBytes"])
# normalize stdin: {"name":"  Ada Lovelace  "} 27 bytes
# score keys: ['inputs', 'upstream'] bytes: 113
```

### Example 2: Parse a Result and Normalize a Failure

```python
raw = "startup diagnostic\n__MAM_LIR_RESULT__{\"ok\":true,\"value\":{\"score\":122}}\n"
result = parse_result(raw, 0, implementation_id="score", language="typescript", adapter="node")
assert result["ok"] is True and result["value"]["score"] == 122
print("parsed:", result["value"], "stdout:", repr(result["stdout"]))
failed = parse_result("__MAM_LIR_RESULT__{\"ok\":false,\"error\":{\"name\":\"ValueError\",\"message\":\"bad name\"}}",
                      0, implementation_id="normalize")
assert failed["error"]["code"] == "LIR_INVOKE_FAILED"
print("failure:", failed["error"]["code"], failed["error"]["details"]["name"])
normalized = normalize_error(failed["error"], code_hint="LIR_INVOKE_FAILED", context={"step": "normalize"})
assert normalized["error"]["details"]["context"]["step"] == "normalize"
# parsed: {'score': 122} stdout: 'startup diagnostic'
# failure: LIR_INVOKE_FAILED ValueError
```

## Conformance

A declaration conforms when `validate_declaration` accepts it, its normalized
export resolves to a callable in the entry file, and its entry remains inside
the project root after real-path resolution by the runtime. An adapter
conforms when payloads are built only by `build_payload` (or an equivalent),
protocol parsing follows the same precedence as `parse_result`, and every
implementation exception is converted by `normalize_error` into a structured
`LirFailure` without fabricating success.

A Node adapter conforms when it strips types with Node's built-in type
stripping, never downloads a toolchain implicitly, rejects `undefined` return
values, and reports unsupported TypeScript syntax with an actionable message.
A Python adapter conforms when it resolves dotted exports, awaits awaitables
with `asyncio.run`, and serializes results with `allow_nan=False`.

## Failure Modes

- `LIR_DECLARATION_INVALID`: malformed declaration, unknown key, invalid
  identifier, absolute entry, bad export, bad env name, non-positive timeout,
  invalid `parse_result` arguments, or invalid `normalize_error` input.
- `LIR_PATH_ESCAPE`: normalized entry escapes or equals the project root.
- `LIR_INPUT_INVALID`: non-object inputs, non-JSON values, missing upstream,
  or upstream supplied to a direct declaration.
- `LIR_RUNTIME_MISSING`: spawn error `ENOENT` for the selected runtime.
- `LIR_TIMEOUT`: process timed out; message includes configured timeout when
  supplied.
- `LIR_ABORTED`: invocation was cancelled.
- `LIR_OUTPUT_LIMIT`: output cap exceeded before a protocol result was found.
- `LIR_PROTOCOL`: malformed or non-object protocol JSON, duplicate JSON keys,
  non-finite constants, missing marker with exit code 0, or missing boolean
  `ok`.
- `LIR_EXIT`: non-zero exit without a result, or success payload paired with a
  non-zero exit code.
- `LIR_RESULT_INVALID`: success payload missing `value` or carrying non-JSON
  or unsafe integer values.
- `LIR_INVOKE_FAILED`: implementation error payload, serialization failure, or
  non-ENOENT spawn failure.

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Validate a declaration | `validate_declaration(decl, earlier_ids, project_root)` | Normalized declaration or diagnostics |
| Build invocation stdin | `build_payload(decl, inputs, upstream)` | Canonical JSON text, bytes, payload |
| Parse process output | `parse_result(stdout, exit_code, ...)` | Normalized LIR success or failure envelope |
| Normalize an exception | `normalize_error(error, code_hint=..., context=...)` | `LirFailure` with capped details |
| Validate this contract | `mam validate modules/adapter-contract.mam` | Zero errors, warnings, and infos |
| Probe adapters | `mam lir probe` | Python and Node runtime availability |

## Related Modules

- [Interop Contracts](./contracts.mam) - envelope validation and failure classification.
- [LIR Runtime Contract](./runtime-contract.mam) - runtime profiles and probes.
- [LIR Security Policy Contract](./policy-contract.mam) - policy and path checks.
- [Interop Dispatcher Module](./dispatcher.mam) - planning and run reports.
- [Interop Demo](../README.md) - commands and security boundary.

## References

- [Interop README](../README.md)
- [Python adapter](../../../../runtime/src/lir/adapters/python.ts)
- [Node adapter](../../../../runtime/src/lir/adapters/node.ts)
- [Shared adapter helpers](../../../../runtime/src/lir/adapters/shared.ts)
- [Manifest parser](../../../../runtime/src/lir/manifest.ts)
- [Interop system](../system.mam)
