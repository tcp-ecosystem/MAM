---
# MAM Metadata
id: interop-contracts
name: Interop Contracts
version: 2.0.0
type: module

author: MAM Team

description: >
  Documents and validates the invocation contract shared by the Python and
  TypeScript implementations used by the Interop Demo system, including
  envelope checks, declaration descriptions, failure classification, and
  end-to-end conformance checks.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interop
  - lir
  - contracts

dependencies: []

capabilities:
  - validate_envelope
  - describe_invocation
  - classify_failure
  - check_contract

permissions:
  filesystem:
    - read
---

# Interop Contracts

The contract is deliberately process-oriented: MAM passes JSON in, receives
JSON out, and never shares runtime objects across languages. This module is
the executable reference for the contract described by the Interop Demo
system and README.

## Purpose

Define the callable shape, data envelope, error behavior, and security
boundaries used by the Interop Demo, and provide a deterministic offline
conformance kit for every participant in the composition. The original
contract intent is preserved and expanded into four testable capabilities:
envelope validation, invocation description, failure classification, and
whole-contract checking.

Nothing here starts a process, reads a clock, touches the network, or mutates
the filesystem. Inputs are validated values; outputs are structured,
JSON-compatible diagnostics that can run in CI or an operator console.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| envelope | object | No | Normalized LIR invocation result envelope to validate or pair with a declaration |
| declaration | object | Yes | Frontmatter implementation declaration with `id`, `language`, and `entry` |
| earlier_ids | list | No | Ids declared earlier in the same implementation list, used to verify `inputFrom` |
| project_root | string | No | Project root used for syntactic entry containment checks |
| failure | string or object | Yes | Error code string, or an object carrying `code` and optional `message` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when the requested check passes under this contract version |
| code | string or null | First `LIR_*` diagnostic code when `ok` is false, otherwise null |
| errors | list | Structured diagnostics `{field, code, message}` in deterministic order |
| warnings | list | Non-fatal structured diagnostics such as unverified ordering |
| summary | object | JSON-safe description of a validated envelope |
| checks | list | Ordered conformance checks with `name`, `ok`, `code`, and `message` |
| invocation | object | Normalized invocation metadata with payload and protocol details |
| classification | object | Category, stage, retryability, and operator action for an error code |

## Capabilities

### validate_envelope

Validate a normalized LIR result envelope returned by an adapter against the
`LirInvocationResult` union. A success carries `ok: true`, exit code 0, and a
JSON-compatible `value`; a failure carries `ok: false` and an `error` object
with a known `LIR_*` code and a non-empty message. Base execution metadata is
checked for type and cross-field consistency, including timeout and abort
error-code rules.

### describe_invocation

Validate a frontmatter declaration against the manifest parser rules and
return a normalized description: canonical language, project-relative entry,
resolved entry, default export (`main` for Python, `default` for JavaScript
and TypeScript), payload mode, timeout metadata, requested permissions and
environment variables, and protocol constants.

### classify_failure

Classify a known `LIR_*` code into an operational category, pipeline stage,
retryable flag, summary, and recommended operator action. Unknown codes are
not guessed; they return `LIR_INVOKE_FAILED` with a diagnostic so drift in
the runtime code table is visible to tests and operators.

### check_contract

Run the static declaration check and, when an envelope is supplied, the
dynamic envelope check plus pairing checks for implementation id, language,
expected adapter, and failure classification. One ordered entry appears in
`checks` per rule so callers can render a conformance matrix.

## Guarantees

- JSON compatibility is strict and local: only `null`, booleans, finite
  numbers, strings, lists, and string-keyed objects are accepted. Cycles,
  tuples, sets, non-finite numbers, non-string keys, and integers outside
  the IEEE-754 safe integer range are rejected.
- A success envelope has `ok: true`, `exitCode: 0`, a `value` key, and no
  `error`. A failure envelope has `ok: false`, an `error` object with a known
  code, and no `value`.
- Validation never mutates inputs and returns only JSON-compatible values.
- Descriptions use canonical language names; aliases are accepted on input.
- Classification covers every code in the LIR public types, including
  adapter, policy, path, runtime, protocol, and implementation failures.
- Diagnostics are deterministic and emitted in stable field order.

## Compatibility Window

- Contract version `2.0.0` covers the LIR result envelope base fields
  `implementationId`, `language`, `adapter`, `stdout`, `stderr`,
  `durationMs`, `exitCode`, `timedOut`, `aborted`, `outputTruncated`, and `ok`.
- Optional envelope field `command` is accepted when it is a non-empty
  string and rejected otherwise.
- Default exports are `main` for Python and `default` for JavaScript and
  TypeScript, matching `DEFAULT_EXPORT_FOR_LANGUAGE` in the runtime.
- The result marker is `__MAM_LIR_RESULT__`, emitted on its own stdout line.
- Earlier revisions documented a subset of error codes; all published codes
  remain valid and are classified here.

## Breaking Change Policy

- Adding a required field, removing a field, narrowing a type, or changing
  the meaning of an existing `LIR_*` code requires a new major version.
- Adding an optional field or a new error code is a minor change; the
  classification table must be updated in the same change set.
- Tightening JSON compatibility is breaking for producers that relied on the
  looser behavior.
- Deprecations remain accepted for at least one minor release before removal
  in the next major version.
- Contract changes update the Python reference, Tests, Examples, and the
  byte-identical `.mam.md` twin together.

## Rules

- An export receives exactly one positional JSON value: the system inputs
  object without `inputFrom`, or `{ inputs, upstream }` with `inputFrom`
  referencing an earlier implementation.
- Python exports default to `main`; JavaScript and TypeScript exports default
  to `default`. Explicit export paths use dotted identifier segments.
- `entry` is project-relative and stays inside the project root after
  syntactic normalization; the runtime also checks real paths for symlinks.
- Return values must be JSON-compatible. `undefined`, functions, symbols,
  `BigInt`, `NaN`, `Infinity`, cycles, and platform-specific objects fail.
- stdout and stderr are diagnostics. The last stdout line beginning with
  `__MAM_LIR_RESULT__` is the protocol payload and is removed from returned
  diagnostic stdout.
- Process-level failures (spawn error, timeout, abort, output cap) take
  precedence over protocol parsing so partial output never becomes success.
- The runtime chooses executable, working directory, filtered environment,
  timeout, and output cap. A subprocess is not a sandbox; only trusted
  implementations should be declared.
- Policy is enforced before process start: allowed languages,
  implementation allowlist, `process:spawn`, requested permissions, and
  requested environment variable names are checked in deterministic order.
- One invocation produces one auditable record, including preflight failures.
- Unknown declaration keys are rejected because silent typos in fields such
  as `permissions` or `env` are dangerous.
- Inputs and results must survive a cross-language JSON round trip without
  precision loss; integers outside the safe range are invalid.
- Validation and classification are pure functions with no subprocess,
  network, filesystem mutation, or wall-clock side effects.
- Diagnostics use `{field, code, message}` records and the top-level `code`
  repeats the first failure code.

## Invocation Contract

```text
MAM inputs
    ->
JSON serialization (validated, finite numbers, string keys)
    ->
Policy preflight (language, allowlist, permissions, env, path)
    ->
Language adapter (python or node) with pinned executable and cwd
    ->
export(payload) -> JSON value
    ->
protocol line __MAM_LIR_RESULT__{...} on stdout
    ->
normalized LIR result envelope (stdout diagnostics separated)
```

## Workflow

```mermaid
flowchart TD
    A[declaration and optional envelope] --> B[describe_invocation]
    B --> C{declaration valid}
    C -->|no| D[report declaration or path code]
    C -->|yes| E{envelope supplied}
    E -->|no| F[static conformance ok]
    E -->|yes| G[validate_envelope]
    G --> H{envelope valid}
    H -->|no| I[report LIR_PROTOCOL or LIR_RESULT_INVALID]
    H -->|yes| J[pair id language adapter]
    J --> K{pairing ok}
    K -->|no| L[report LIR_RESULT_INVALID]
    K -->|yes| M[failure code classification]
    M --> N[conformance ok]
    X[error code or failure object] --> Y[classify_failure]
    Y --> Z{known code}
    Z -->|yes| AA[category stage retryable action]
    Z -->|no| AB[fallback LIR_INVOKE_FAILED with diagnostic]
```

## Python

The reference is split into three Python fences for readability. Fences are
concatenated in document order before execution: constants and helpers,
declaration and envelope checks, then classification and contract checks.

```python
"""Pure reference contract for the MAM Language Interoperability Runtime."""

from __future__ import annotations

import json
import math
import posixpath
import re
from dataclasses import dataclass
from typing import Any, Mapping

CONTRACT_VERSION = "2.0.0"
SENTINEL = "__MAM_LIR_RESULT__"
MAX_SAFE_INTEGER = 9_007_199_254_740_991
SUPPORTED_LANGUAGES = ("python", "javascript", "typescript")
LANGUAGE_ALIASES = {
    "py": "python", "python": "python", "python3": "python",
    "js": "javascript", "javascript": "javascript", "node": "javascript",
    "ts": "typescript", "typescript": "typescript",
}
DEFAULT_EXPORTS = {"python": "main", "javascript": "default", "typescript": "default"}
ADAPTERS = {"python": "python", "javascript": "node", "typescript": "node"}
IDENTIFIER_RE = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$")
ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
ENV_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ABSOLUTE_ENTRY_RE = re.compile(r"^(?:/|[A-Za-z]:)")
DECLARATION_KEYS = (
    "id", "language", "entry", "export", "description",
    "inputFrom", "permissions", "env", "timeoutMs",
)
REQUIRED_ENVELOPE_KEYS = (
    "implementationId", "language", "adapter", "stdout", "stderr",
    "durationMs", "exitCode", "timedOut", "aborted", "outputTruncated", "ok",
)
OPTIONAL_ENVELOPE_KEYS = ("command", "value", "error")
ERROR_KEYS = ("code", "message", "details")


@dataclass(frozen=True)
class ErrorSpec:
    """Operational classification for one published LIR error code."""

    code: str
    category: str
    stage: str
    retryable: bool
    operator_action: str
    summary: str


@dataclass(frozen=True)
class InvocationSpec:
    """Normalized description of one declared implementation invocation."""

    id: str
    language: str
    entry: str
    resolved_entry: str
    export: str
    input_mode: str
    input_from: str | None
    description: str | None
    timeout_ms: int | None
    permissions: tuple[str, ...]
    env: tuple[str, ...]


ERROR_TABLE = (
    ("LIR_DECLARATION_INVALID", "declaration", "parse", False,
     "Fix the implementations entry in frontmatter and rerun validation.",
     "The declaration is missing a field, has an unknown field, or has a malformed value."),
    ("LIR_ADAPTER_MISSING", "adapter", "adapter_lookup", False,
     "Register an adapter for the declared language.",
     "No adapter is registered for the implementation language."),
    ("LIR_LANGUAGE_NOT_ALLOWED", "policy", "policy", False,
     "Allow the language in policy or change the declaration language.",
     "Policy does not allow the implementation language."),
    ("LIR_IMPLEMENTATION_NOT_ALLOWED", "policy", "policy", False,
     "Add the implementation id to the policy allowlist.",
     "The implementation id is not present in the policy allowlist."),
    ("LIR_PERMISSION_DENIED", "policy", "policy", False,
     "Grant the permission or environment variable, or remove the request.",
     "Policy denied spawn, a requested permission, or an environment variable."),
    ("LIR_ENTRY_MISSING", "filesystem", "prepare", False,
     "Check the project-relative entry path and confirm the file exists.",
     "The declared entry file does not exist."),
    ("LIR_ENTRY_NOT_FILE", "filesystem", "prepare", False,
     "Point entry at a regular file rather than a directory or special file.",
     "The declared entry exists but is not a regular file."),
    ("LIR_PATH_ESCAPE", "security", "resolve", False,
     "Use a project-relative entry that stays inside the project root.",
     "The entry resolves outside the project root, including through a symlink."),
    ("LIR_RUNTIME_MISSING", "runtime", "probe", False,
     "Install the runtime, set MAM_PYTHON or MAM_NODE, or pass a path flag.",
     "The host runtime needed by the adapter is unavailable or unsuitable."),
    ("LIR_INPUT_INVALID", "input", "serialize", False,
     "Pass JSON-compatible inputs with finite numbers and string keys.",
     "The invocation input cannot cross the JSON boundary safely."),
    ("LIR_TIMEOUT", "process", "execute", True,
     "Raise the timeout within policy limits or optimize the implementation.",
     "The implementation exceeded its wall-clock timeout and was terminated."),
    ("LIR_ABORTED", "process", "execute", True,
     "Retry if cancellation was intentional or check the abort signal source.",
     "The invocation was cancelled before producing a result."),
    ("LIR_OUTPUT_LIMIT", "process", "execute", False,
     "Reduce output volume or raise maxOutputBytes within policy limits.",
     "Output exceeded the byte cap before a result was produced."),
    ("LIR_EXIT", "process", "execute", False,
     "Inspect stderr and the entry for an uncaught failure or early exit.",
     "The implementation exited non-zero or reported success with a non-zero exit."),
    ("LIR_PROTOCOL", "protocol", "parse", False,
     "Inspect the runner and ensure the implementation never writes the sentinel line.",
     "The protocol marker is missing, malformed, or has an invalid payload."),
    ("LIR_RESULT_INVALID", "result", "validate_result", False,
     "Return a JSON-compatible value from the export, including null when intended.",
     "The protocol reported success but the result value is missing or invalid."),
    ("LIR_INVOKE_FAILED", "implementation", "execute", False,
     "Read the failure message and stack in the JSON result and fix the implementation.",
     "The implementation raised, failed to serialize a result, or failed to start."),
)
ERROR_SPECS = {row[0]: ErrorSpec(*row) for row in ERROR_TABLE}


def _issue(field: str, code: str, message: str) -> dict[str, str]:
    """Create one structured diagnostic record."""
    return {"field": field, "code": code, "message": message}


def _is_number(value: Any) -> bool:
    """Return True for finite numbers that are not booleans."""
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _json_issues(value: Any, path: str = "$", stack: set[int] | None = None) -> list[str]:
    """Return deterministic JSON-compatibility diagnostics for a value."""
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


def _failure(code: str, issues: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
    """Build a failure envelope with a stable JSON-compatible shape."""
    envelope: dict[str, Any] = {"ok": False, "code": code, "errors": issues, "contract": CONTRACT_VERSION}
    envelope.update(extra)
    return envelope
```

```python
def validate_envelope(envelope: Any) -> dict[str, Any]:
    """Validate a normalized LIR invocation result envelope."""
    if not isinstance(envelope, Mapping):
        return _failure("LIR_PROTOCOL", [_issue("envelope", "LIR_PROTOCOL", "envelope must be a JSON object")],
                        warnings=[], summary=None)
    data = dict(envelope)
    issues: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        issues.append(_issue(field, code, message))

    allowed = set(REQUIRED_ENVELOPE_KEYS) | set(OPTIONAL_ENVELOPE_KEYS)
    for key in sorted(str(key) for key in data if key not in allowed):
        add(f"envelope.{key}", "LIR_PROTOCOL", f'unexpected envelope field "{key}"')
    for key in REQUIRED_ENVELOPE_KEYS:
        if key not in data:
            add(f"envelope.{key}", "LIR_PROTOCOL", f'missing required field "{key}"')
    if "implementationId" in data and (not isinstance(data["implementationId"], str) or not data["implementationId"].strip()):
        add("envelope.implementationId", "LIR_PROTOCOL", "implementationId must be a non-empty string")
    if "language" in data and data["language"] not in SUPPORTED_LANGUAGES:
        add("envelope.language", "LIR_PROTOCOL", f"language must be one of {list(SUPPORTED_LANGUAGES)}")
    if "adapter" in data and (not isinstance(data["adapter"], str) or not data["adapter"].strip()):
        add("envelope.adapter", "LIR_PROTOCOL", "adapter must be a non-empty string")
    if "command" in data and (not isinstance(data["command"], str) or not data["command"].strip()):
        add("envelope.command", "LIR_PROTOCOL", "command must be a non-empty string when present")
    for field in ("stdout", "stderr"):
        if field in data and not isinstance(data[field], str):
            add(f"envelope.{field}", "LIR_PROTOCOL", f"{field} must be a string")
    if "durationMs" in data and (not _is_number(data["durationMs"]) or data["durationMs"] < 0):
        add("envelope.durationMs", "LIR_PROTOCOL", "durationMs must be a finite number >= 0")
    if "exitCode" in data and data["exitCode"] is not None and (
        not isinstance(data["exitCode"], int) or isinstance(data["exitCode"], bool)
    ):
        add("envelope.exitCode", "LIR_PROTOCOL", "exitCode must be an integer or null")
    for field in ("timedOut", "aborted", "outputTruncated", "ok"):
        if field in data and not isinstance(data[field], bool):
            add(f"envelope.{field}", "LIR_PROTOCOL", f"{field} must be a boolean")

    ok_value = data.get("ok")
    error_code: str | None = None
    outcome = "success" if ok_value is True else "failure" if ok_value is False else "invalid"
    if ok_value is True:
        if "value" not in data:
            add("envelope.value", "LIR_RESULT_INVALID", 'success envelope is missing "value"')
        else:
            for problem in _json_issues(data["value"], "value"):
                add("envelope.value", "LIR_RESULT_INVALID", problem)
        if "error" in data:
            add("envelope.error", "LIR_PROTOCOL", "success envelope must not include error")
        if data.get("timedOut") is True:
            add("envelope.timedOut", "LIR_PROTOCOL", "success envelope cannot be timedOut")
        if data.get("aborted") is True:
            add("envelope.aborted", "LIR_PROTOCOL", "success envelope cannot be aborted")
        exit_code = data.get("exitCode")
        if not (isinstance(exit_code, int) and not isinstance(exit_code, bool) and exit_code == 0):
            add("envelope.exitCode", "LIR_PROTOCOL", "success envelope must have exitCode 0")
    elif ok_value is False:
        if "value" in data:
            add("envelope.value", "LIR_PROTOCOL", "failure envelope must not include value")
        error = data.get("error")
        if not isinstance(error, Mapping):
            add("envelope.error", "LIR_PROTOCOL", "failure envelope requires an error object")
        else:
            error_data = dict(error)
            for key in sorted(str(key) for key in error_data if key not in ERROR_KEYS):
                add(f"envelope.error.{key}", "LIR_PROTOCOL", f'unexpected error field "{key}"')
            raw_code = error_data.get("code")
            if not isinstance(raw_code, str) or raw_code not in ERROR_SPECS:
                add("envelope.error.code", "LIR_PROTOCOL", "error.code must be a known LIR error code")
            else:
                error_code = raw_code
            raw_message = error_data.get("message")
            if not isinstance(raw_message, str) or not raw_message.strip():
                add("envelope.error.message", "LIR_PROTOCOL", "error.message must be a non-empty string")
            if "details" in error_data:
                for problem in _json_issues(error_data["details"], "error.details"):
                    add("envelope.error.details", "LIR_PROTOCOL", problem)
            if error_code is not None:
                if data.get("timedOut") is True and error_code != "LIR_TIMEOUT":
                    add("envelope.error.code", "LIR_PROTOCOL", "timedOut failure must use LIR_TIMEOUT")
                if data.get("timedOut") is not True and data.get("aborted") is True and error_code != "LIR_ABORTED":
                    add("envelope.error.code", "LIR_PROTOCOL", "aborted failure must use LIR_ABORTED")

    summary = {
        "implementationId": data.get("implementationId") if isinstance(data.get("implementationId"), str) else None,
        "language": data.get("language") if isinstance(data.get("language"), str) else None,
        "adapter": data.get("adapter") if isinstance(data.get("adapter"), str) else None,
        "outcome": outcome,
        "errorCode": error_code,
        "durationMs": data.get("durationMs") if _is_number(data.get("durationMs")) else None,
        "valueType": type(data.get("value")).__name__ if "value" in data else None,
    }
    if issues:
        return _failure(issues[0]["code"], issues, warnings=[], summary=summary)
    return {"ok": True, "code": None, "errors": [], "warnings": [], "summary": summary, "contract": CONTRACT_VERSION}


def describe_invocation(
    declaration: Any,
    earlier_ids: list[str] | tuple[str, ...] | None = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Validate and describe one implementation declaration."""
    issues: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        issues.append(_issue(field, code, message))

    if not isinstance(declaration, Mapping):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("declaration", "LIR_DECLARATION_INVALID", "declaration must be a JSON object")],
                        warnings=[], invocation=None)
    data = dict(declaration)
    for key in sorted(str(key) for key in data if key not in DECLARATION_KEYS):
        add("declaration", "LIR_DECLARATION_INVALID",
            f'unknown field "{key}" (allowed: {", ".join(DECLARATION_KEYS)})')
    if not isinstance(project_root, str) or not project_root.strip():
        add("project_root", "LIR_DECLARATION_INVALID", "project_root must be a non-empty string")
        root = "."
    else:
        root = posixpath.normpath(project_root.strip().replace("\\", "/"))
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
            add("id", "LIR_DECLARATION_INVALID", f'id "{declaration_id}" has invalid characters')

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

    resolved_entry = ""
    entry_relative = ""
    raw_entry = data.get("entry")
    if not isinstance(raw_entry, str) or not raw_entry.strip():
        add("entry", "LIR_DECLARATION_INVALID", "entry must be a non-empty string")
    else:
        entry = raw_entry.strip()
        normalized = posixpath.normpath(entry.replace("\\", "/"))
        if "\x00" in entry:
            add("entry", "LIR_DECLARATION_INVALID", "entry must not contain a NUL byte")
        elif ABSOLUTE_ENTRY_RE.match(entry.replace("\\", "/")):
            add("entry", "LIR_DECLARATION_INVALID", f"entry must be project-relative, not absolute: {entry}")
        else:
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
        return _failure(issues[0]["code"], issues, warnings=warnings, invocation=None)
    assert declaration_id is not None and language is not None and export_name is not None
    input_mode = "composed" if input_from is not None else "system_inputs"
    spec = InvocationSpec(declaration_id, language, entry_relative, resolved_entry, export_name,
                          input_mode, input_from, description, timeout_ms,
                          tuple(permissions), tuple(environment))
    invocation = {
        "id": spec.id, "language": spec.language, "adapter": ADAPTERS[spec.language],
        "entry": spec.entry, "entryRelative": spec.entry, "resolvedEntry": spec.resolved_entry,
        "export": spec.export, "inputMode": spec.input_mode, "inputFrom": spec.input_from,
        "payloadKeys": ["inputs", "upstream"] if spec.input_mode == "composed" else ["inputs"],
        "receives": "{ inputs, upstream }" if spec.input_mode == "composed" else "inputs",
        "description": spec.description, "timeoutMs": spec.timeout_ms,
        "permissions": list(spec.permissions), "env": list(spec.env),
        "protocol": {
            "sentinel": SENTINEL, "stdin": "single JSON value",
            "resultChannel": "last stdout line beginning with the sentinel",
            "stdoutDiagnostics": "all other stdout and stderr lines",
        },
    }
    return {"ok": True, "code": None, "errors": [], "warnings": warnings,
            "invocation": invocation, "contract": CONTRACT_VERSION}
```

```python
def classify_failure(failure: Any) -> dict[str, Any]:
    """Classify an error code or failure object for operators and tests."""
    input_code: str | None = None
    source_message: str | None = None
    if isinstance(failure, str):
        input_code = failure
    elif isinstance(failure, Mapping):
        raw_code = failure.get("code")
        input_code = raw_code if isinstance(raw_code, str) else None
        raw_message = failure.get("message")
        source_message = raw_message[:2000] if isinstance(raw_message, str) else None
    if input_code is not None and input_code in ERROR_SPECS:
        spec = ERROR_SPECS[input_code]
        return {
            "ok": True, "known": True, "code": spec.code, "inputCode": input_code,
            "category": spec.category, "stage": spec.stage, "retryable": spec.retryable,
            "operatorAction": spec.operator_action, "summary": spec.summary,
            "message": source_message, "errors": [], "contract": CONTRACT_VERSION,
        }
    fallback = ERROR_SPECS["LIR_INVOKE_FAILED"]
    return {
        "ok": False, "known": False, "code": fallback.code, "inputCode": input_code,
        "category": fallback.category, "stage": fallback.stage, "retryable": False,
        "operatorAction": "Inspect the runtime release notes and update the classification table.",
        "summary": fallback.summary, "message": source_message,
        "errors": [_issue("code", "LIR_INVOKE_FAILED", f"unknown LIR error code: {input_code!r}")],
        "contract": CONTRACT_VERSION,
    }


def check_contract(
    declaration: Any,
    envelope: Any = None,
    earlier_ids: list[str] | tuple[str, ...] | None = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Check static declaration conformance and optional envelope pairing."""
    described = describe_invocation(declaration, earlier_ids=earlier_ids, project_root=project_root)
    checks: list[dict[str, Any]] = [{
        "name": "declaration", "ok": described["ok"], "code": described["code"],
        "message": "declaration satisfies the LIR shape" if described["ok"] else described["errors"][0]["message"],
    }]
    if not described["ok"]:
        return _failure(described["code"], described["errors"], warnings=described["warnings"],
                        checks=checks, invocation=None, envelope=None)
    invocation = described["invocation"]
    errors: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = list(described["warnings"])
    envelope_summary: dict[str, Any] | None = None
    if envelope is not None:
        validation = validate_envelope(envelope)
        if not validation["ok"]:
            checks.append({"name": "envelope_shape", "ok": False, "code": validation["code"],
                           "message": validation["errors"][0]["message"]})
            errors.extend(validation["errors"])
        else:
            checks.append({"name": "envelope_shape", "ok": True, "code": None,
                           "message": "result envelope satisfies the LIR shape"})
            data = dict(envelope)
            envelope_summary = validation["summary"]
            pairings = (
                ("envelope_implementation_id", "implementationId", invocation["id"],
                 "envelope implementationId matches the declaration"),
                ("envelope_language", "language", invocation["language"],
                 "envelope language matches the declaration"),
                ("envelope_adapter", "adapter", ADAPTERS[invocation["language"]],
                 "envelope adapter matches the language adapter"),
            )
            for name, field, expected, ok_message in pairings:
                matches = data.get(field) == expected
                checks.append({
                    "name": name, "ok": matches,
                    "code": None if matches else "LIR_RESULT_INVALID",
                    "message": ok_message if matches else f'{field} "{data.get(field)}" does not match "{expected}"',
                })
                if not matches:
                    errors.append(_issue(f"envelope.{field}", "LIR_RESULT_INVALID",
                                         f'envelope {field} does not match "{expected}"'))
            if data.get("ok") is False:
                failure_code = data["error"]["code"]
                checks.append({"name": "failure_classification", "ok": True, "code": None,
                               "message": f"failure code {failure_code} is classified in this contract"})
    overall_ok = all(check["ok"] for check in checks)
    if not overall_ok:
        first_code = next((check["code"] for check in checks if not check["ok"] and check["code"]),
                          "LIR_PROTOCOL")
        return _failure(first_code,
                        errors if errors else [_issue("contract", first_code, "contract checks failed")],
                        warnings=warnings, checks=checks, invocation=invocation, envelope=envelope_summary)
    return {"ok": True, "code": None, "errors": [], "warnings": warnings, "checks": checks,
            "invocation": invocation, "envelope": envelope_summary, "contract": CONTRACT_VERSION}
```

## Tests

### Input

```yaml
declaration: {id: normalize, language: python, entry: src/normalize.py, export: normalize}
composed: {id: score, language: typescript, entry: src/score.ts, export: score, inputFrom: normalize}
success_envelope:
  implementationId: normalize
  language: python
  adapter: python
  stdout: ""
  stderr: ""
  durationMs: 12
  exitCode: 0
  timedOut: false
  aborted: false
  outputTruncated: false
  ok: true
  value: {name: ada lovelace}
failure_envelope:
  implementationId: normalize
  language: python
  adapter: python
  stdout: ""
  stderr: ""
  durationMs: 30000
  exitCode: null
  timedOut: true
  aborted: false
  outputTruncated: false
  ok: false
  error: {code: LIR_TIMEOUT, message: timed out after 30000ms}
```

### Expected

```yaml
declaration_ok: true
composed_input_mode: composed
success_envelope_ok: true
failure_error_code: LIR_TIMEOUT
timeout_retryable: true
timeout_stage: execute
unknown_code_fallback: LIR_INVOKE_FAILED
contract: 2.0.0
```

```python
def _success(identifier="normalize", language="python", adapter="python"):
    return {"implementationId": identifier, "language": language, "adapter": adapter,
            "stdout": "", "stderr": "", "durationMs": 12, "exitCode": 0,
            "timedOut": False, "aborted": False, "outputTruncated": False, "ok": True,
            "value": {"name": "ada lovelace", "length": 12, "tokens": ["ada", "lovelace"]}}


def _failure_env(code, **overrides):
    envelope = {"implementationId": "normalize", "language": "python", "adapter": "python",
                "stdout": "", "stderr": "", "durationMs": 5, "exitCode": 1,
                "timedOut": False, "aborted": False, "outputTruncated": False, "ok": False,
                "error": {"code": code, "message": "synthetic failure"}}
    envelope.update(overrides)
    return envelope


def test_validate_envelope():
    success = _success()
    report = validate_envelope(success)
    assert report["ok"] is True and report["errors"] == [] and report["summary"]["valueType"] == "dict"
    assert validate_envelope(dict(success, command="python"))["ok"] is True
    timeout = _failure_env("LIR_TIMEOUT", durationMs=30000, exitCode=None, timedOut=True)
    report = validate_envelope(timeout)
    assert report["ok"] is True and report["summary"]["errorCode"] == "LIR_TIMEOUT"
    assert validate_envelope(_failure_env("LIR_ABORTED", exitCode=None, aborted=True))["ok"] is True
    assert validate_envelope(_failure_env("LIR_OUTPUT_LIMIT", outputTruncated=True))["ok"] is True
    circular: list = []
    circular.append(circular)
    invalid = [
        None, [], "x", {}, dict(success, ok="yes"), dict(success, language="rust"),
        dict(success, adapter=""), dict(success, command=""), dict(success, stdout=5),
        dict(success, durationMs=-1), dict(success, durationMs=True), dict(success, exitCode=True),
        dict(success, exitCode=1), dict(success, timedOut=True), dict(success, aborted=True),
        dict(success, error={"code": "LIR_TIMEOUT", "message": "x"}),
        {key: value for key, value in success.items() if key != "value"},
        dict(success, value=float("nan")), dict(success, value=float("inf")),
        dict(success, value={1: "key"}), dict(success, value=(1, 2)),
        dict(success, value=2**63), dict(success, value=circular), dict(success, extraField=True),
        dict(success, ok=False), dict(timeout, error=None),
        dict(timeout, error={"code": "LIR_UNKNOWN", "message": "no"}),
        dict(timeout, error={"code": "LIR_TIMEOUT", "message": ""}),
        dict(timeout, error={"code": "LIR_TIMEOUT", "message": "x", "details": float("nan")}),
        dict(timeout, error={"code": "LIR_TIMEOUT", "message": "x", "extra": 1}),
        dict(timeout, value=1), dict(timeout, error={"code": "LIR_EXIT", "message": "wrong"}),
    ]
    for candidate in invalid:
        result = validate_envelope(candidate)
        assert result["ok"] is False and result["code"] in ERROR_SPECS and result["errors"], candidate
    missing = validate_envelope({key: value for key, value in success.items() if key != "value"})
    assert missing["code"] == "LIR_RESULT_INVALID"
    assert validate_envelope(dict(success, value=MAX_SAFE_INTEGER))["ok"] is True


def test_describe_invocation():
    report = describe_invocation(
        {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"},
        earlier_ids=[])
    assert report["ok"] is True and report["warnings"] == []
    info = report["invocation"]
    assert info["adapter"] == "python" and info["inputMode"] == "system_inputs"
    assert info["payloadKeys"] == ["inputs"] and info["protocol"]["sentinel"] == SENTINEL
    default_python = describe_invocation(
        {"id": "n", "language": "py", "entry": "src/../src/a.py"}, project_root="/repo")
    assert default_python["ok"] is True
    assert default_python["invocation"]["export"] == "main"
    assert default_python["invocation"]["entry"] == "src/a.py"
    assert default_python["invocation"]["resolvedEntry"] == "/repo/src/a.py"
    default_ts = describe_invocation({"id": "s", "language": "ts", "entry": "src/score.ts"}, project_root="/repo")
    assert default_ts["ok"] is True and default_ts["invocation"]["adapter"] == "node"
    assert default_ts["invocation"]["export"] == "default"
    composed = describe_invocation({
        "id": "score", "language": "typescript", "entry": "src/score.ts", "export": "score",
        "inputFrom": "normalize", "description": "  score  ", "permissions": ["process:spawn", " "],
        "env": ["LANG"], "timeoutMs": 1500.9}, earlier_ids=["normalize"])
    assert composed["ok"] is True, composed["errors"]
    info = composed["invocation"]
    assert info["inputMode"] == "composed" and info["inputFrom"] == "normalize"
    assert info["payloadKeys"] == ["inputs", "upstream"] and info["permissions"] == ["process:spawn"]
    assert info["env"] == ["LANG"] and info["timeoutMs"] == 1500 and info["description"] == "score"
    unverified = describe_invocation(
        {"id": "score", "language": "typescript", "entry": "src/score.ts", "inputFrom": "normalize"})
    assert unverified["warnings"][0]["code"] == "UNVERIFIED_INPUT_FROM"
    escape = describe_invocation({"id": "x", "language": "python", "entry": "../secret.py"}, project_root="/repo")
    assert escape["code"] == "LIR_PATH_ESCAPE"
    assert describe_invocation({"id": "x", "language": "python", "entry": "."}, project_root="/repo")["code"] == "LIR_PATH_ESCAPE"
    cases = [
        {"id": "x", "language": "python", "entry": "/etc/passwd"},
        {"id": "x", "language": "python", "entry": "C:\\temp\\x.py"},
        {"id": "x", "language": "python", "entry": "src/a.py", "unknown": 1},
        {"id": "-bad", "language": "python", "entry": "src/a.py"},
        {"id": "x", "language": "rust", "entry": "src/a.py"},
        {"id": "x", "language": "python", "entry": ""},
        {"id": "x", "language": "python", "entry": "src/a\x00.py"},
        {"id": "x", "language": "python", "entry": "src/a.py", "export": "bad-name"},
        {"id": "x", "language": "python", "entry": "src/a.py", "export": ""},
        {"id": "x", "language": "python", "entry": "src/a.py", "description": 1},
        {"id": "x", "language": "python", "entry": "src/a.py", "inputFrom": "x"},
        {"id": "x", "language": "python", "entry": "src/a.py", "permissions": ["ok", 1]},
        {"id": "x", "language": "python", "entry": "src/a.py", "env": ["BAD-NAME"]},
        {"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": 0},
        {"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": True},
        {"id": "x", "language": "python", "entry": "src/a.py", "timeoutMs": float("inf")},
        "not a declaration",
    ]
    for candidate in cases:
        result = describe_invocation(candidate, earlier_ids=[])
        assert result["ok"] is False and result["code"] in ("LIR_DECLARATION_INVALID",), (candidate, result)
        assert result["errors"], candidate
    forward = describe_invocation(
        {"id": "score", "language": "typescript", "entry": "src/score.ts", "inputFrom": "later"},
        earlier_ids=["normalize"])
    assert forward["code"] == "LIR_DECLARATION_INVALID"
    assert describe_invocation({"id": "x", "language": "python", "entry": "a.py"}, earlier_ids="bad")["ok"] is False


def test_classify_failure():
    assert len(ERROR_SPECS) == 17
    for code in ERROR_SPECS:
        report = classify_failure(code)
        assert report["ok"] is True and report["known"] is True and report["code"] == code
        assert report["category"] and report["stage"] and report["operatorAction"] and report["summary"]
        assert isinstance(report["retryable"], bool)
    timeout = classify_failure({"code": "LIR_TIMEOUT", "message": "late"})
    assert timeout["retryable"] is True and timeout["stage"] == "execute" and timeout["message"] == "late"
    assert classify_failure("LIR_PERMISSION_DENIED")["category"] == "policy"
    assert classify_failure("LIR_PATH_ESCAPE")["category"] == "security"
    assert classify_failure("LIR_ENTRY_MISSING")["category"] == "filesystem"
    assert classify_failure("LIR_RUNTIME_MISSING")["category"] == "runtime"
    assert classify_failure("LIR_PROTOCOL")["category"] == "protocol"
    assert classify_failure("LIR_OUTPUT_LIMIT")["category"] == "process"
    for unknown in ("LIR_FUTURE_CODE", "", None, {"message": "no code"}, {"code": 7}):
        report = classify_failure(unknown)
        assert report["ok"] is False and report["known"] is False
        assert report["code"] == "LIR_INVOKE_FAILED" and report["errors"]
        assert report["inputCode"] == (unknown if isinstance(unknown, str) else None)


def test_check_contract():
    declaration = {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"}
    static = check_contract(declaration, earlier_ids=[])
    assert static["ok"] is True and static["envelope"] is None and static["invocation"]["id"] == "normalize"
    paired = check_contract(declaration, _success(), earlier_ids=[])
    assert paired["ok"] is True, paired["errors"]
    assert [check["name"] for check in paired["checks"]] == [
        "declaration", "envelope_shape", "envelope_implementation_id",
        "envelope_language", "envelope_adapter"]
    failed = check_contract(declaration, _failure_env("LIR_INVOKE_FAILED"), earlier_ids=[])
    assert failed["ok"] is True and failed["checks"][-1]["name"] == "failure_classification"
    assert check_contract(declaration, _success(identifier="other"), earlier_ids=[])["code"] == "LIR_RESULT_INVALID"
    assert check_contract(declaration, _success(language="typescript", adapter="node"),
                          earlier_ids=[])["code"] == "LIR_RESULT_INVALID"
    assert check_contract(declaration, _success(adapter="node"), earlier_ids=[])["code"] == "LIR_RESULT_INVALID"
    bad_envelope = check_contract(declaration, {"ok": True}, earlier_ids=[])
    assert bad_envelope["ok"] is False and bad_envelope["code"] == "LIR_PROTOCOL"
    assert bad_envelope["envelope"] is None and bad_envelope["errors"]
    composed = {"id": "score", "language": "typescript", "entry": "src/score.ts",
                "export": "score", "inputFrom": "normalize"}
    composed_ok = check_contract(composed, _success("score", "typescript", "node"), earlier_ids=["normalize"])
    assert composed_ok["ok"] is True
    bad_declaration = check_contract({"id": "bad id"}, earlier_ids=[])
    assert bad_declaration["code"] == "LIR_DECLARATION_INVALID" and bad_declaration["invocation"] is None


_LIR_TESTS = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
for _lir_test in _LIR_TESTS:
    _lir_test()
print(f"PASS: {len(_LIR_TESTS)} contract tests")
```

## Examples

### Example 1: Describe the Demo Declarations and Check a Result

```python
NORMALIZE = {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"}
SCORE = {"id": "score", "language": "typescript", "entry": "src/score.ts",
         "export": "score", "inputFrom": "normalize"}
plan = describe_invocation(NORMALIZE, earlier_ids=[], project_root="/workspace/interop")
composed = describe_invocation(SCORE, earlier_ids=["normalize"], project_root="/workspace/interop")
print("normalize:", plan["invocation"]["inputMode"], plan["invocation"]["export"])
print("score:", composed["invocation"]["inputMode"], composed["invocation"]["payloadKeys"])
SCORE_ENVELOPE = {
    "implementationId": "score", "language": "typescript", "adapter": "node",
    "stdout": "", "stderr": "", "durationMs": 18, "exitCode": 0,
    "timedOut": False, "aborted": False, "outputTruncated": False,
    "ok": True, "value": {"score": 122, "label": "ADA LOVELACE (12)", "tokenCount": 2},
}
result = check_contract(SCORE, SCORE_ENVELOPE, earlier_ids=["normalize"])
assert result["ok"] is True
print("conformance:", "ok" if result["ok"] else result["code"])
# normalize: system_inputs normalize
# score: composed ['inputs', 'upstream']
# conformance: ok
```

### Example 2: Explain Failures and Reject a Broken Envelope

```python
for code in ("LIR_PATH_ESCAPE", "LIR_TIMEOUT", "LIR_PROTOCOL", "LIR_PERMISSION_DENIED"):
    report = classify_failure(code)
    print(code, "->", report["category"], "retryable=" + str(report["retryable"]))
broken = validate_envelope({
    "implementationId": "normalize", "language": "python", "adapter": "python",
    "stdout": "diagnostic\n", "stderr": "", "durationMs": 4.5, "exitCode": 1,
    "timedOut": False, "aborted": False, "outputTruncated": False, "ok": True,
    "value": {"name": "ada"},
})
assert broken["ok"] is False and broken["code"] == "LIR_PROTOCOL"
print("broken:", broken["code"], broken["errors"][0]["message"])
# LIR_PATH_ESCAPE -> security retryable=False
# LIR_TIMEOUT -> process retryable=True
# LIR_PROTOCOL -> protocol retryable=False
# LIR_PERMISSION_DENIED -> policy retryable=False
# broken: LIR_PROTOCOL success envelope must have exitCode 0
```

## Conformance

A declaration conforms when `describe_invocation` returns `ok: true`, its
normalized export matches the actual callable in the entry file, and any
`inputFrom` target appears earlier in the same implementation list. A result
envelope conforms when `validate_envelope` returns `ok: true` and
`check_contract` accepts the pairing: matching implementation id, canonical
language, expected adapter, and a classified failure code on failure.

A host integration conforms when every test and example in this module
passes unchanged, unknown declaration keys are rejected, non-JSON result
values are reported instead of serialized, process-level failures use their
dedicated codes, and `classify_failure` is used for operator guidance rather
than pattern-matching message text.

## Failure Modes

| Failure | Code | Handling in this module |
|---------|------|-------------------------|
| Malformed declaration or unknown field | `LIR_DECLARATION_INVALID` | Rejected with field and message |
| Entry escapes project root | `LIR_PATH_ESCAPE` | Rejected after path normalization |
| Missing entry file | `LIR_ENTRY_MISSING` | Runtime failure; classified here |
| Entry is not a file | `LIR_ENTRY_NOT_FILE` | Runtime failure; classified here |
| Policy denial | `LIR_PERMISSION_DENIED` | Non-retryable policy classification |
| Unsupported language | `LIR_LANGUAGE_NOT_ALLOWED` | Policy classification; declaration rejects unknown names |
| Implementation not allowlisted | `LIR_IMPLEMENTATION_NOT_ALLOWED` | Policy classification |
| Missing adapter | `LIR_ADAPTER_MISSING` | Adapter registration classification |
| Missing host runtime | `LIR_RUNTIME_MISSING` | Runtime classification with install guidance |
| Invalid input JSON | `LIR_INPUT_INVALID` | Serialization classification |
| Timeout | `LIR_TIMEOUT` | Failure envelope must set `timedOut: true` |
| Abort | `LIR_ABORTED` | Failure envelope must set `aborted: true` |
| Output cap exceeded | `LIR_OUTPUT_LIMIT` | Valid failure envelope with truncation metadata |
| Non-zero exit | `LIR_EXIT` | Success requires `exitCode: 0` |
| Missing or malformed marker | `LIR_PROTOCOL` | Invalid envelope reported |
| Missing or non-JSON value | `LIR_RESULT_INVALID` | Success requires JSON-compatible `value` |
| Implementation exception | `LIR_INVOKE_FAILED` | Valid failure envelope; unknown codes fall back here |

## Quick Reference

| Task | Entry point | Expected result |
|------|-------------|-----------------|
| Validate a result envelope | `validate_envelope(envelope)` | `ok: true` or `LIR_PROTOCOL` / `LIR_RESULT_INVALID` |
| Describe a declaration | `describe_invocation(decl, earlier_ids, project_root)` | Normalized invocation metadata |
| Explain an error code | `classify_failure(code_or_failure)` | Category, stage, retryability, operator action |
| Check declaration and result | `check_contract(decl, envelope, earlier_ids)` | Ordered conformance checks and pairing verdict |
| Validate this module | `mam validate modules/contracts.mam` | Zero errors, warnings, and infos |
| Inspect the demo system | `mam lir list system.mam` | Declared implementations in document order |
| Invoke the Python step | `mam lir invoke system.mam normalize --input "@input.json"` | Normalized name envelope |
| Run the composition | `mam run system.mam --inputs "@input.json" --format json` | Final score 122 |

## Related Modules

- [Interop Demo](../README.md) - overview, contract summary, commands, security boundary.
- [Interop Demo system](../system.mam) - declarations for `normalize` and `score`.
- [LIR Runtime Contract](./runtime-contract.mam) - runtime profiles, probes, capability and compatibility reports.
- [LIR Adapter Contract](./adapter-contract.mam) - declarations, payloads, result parsing, error normalization.
- [LIR Security Policy Contract](./policy-contract.mam) - policy decisions, path checks, environment filtering, audit records.
- [Interop Dispatcher Module](./dispatcher.mam) - invocation planning, upstream resolution, run evaluation, reporting.

## References

- [Interop README](../README.md)
- [Interop system contract](../system.mam)
- [Normalize implementation](../src/normalize.py)
- [Score implementation](../src/score.ts)
- [Normalize tests](../tests/test_normalize.py)
- [Score tests](../tests/score.test.mjs)
- [MAM LIR plan](../../../../plan-doc/Mam-LIR.md)
- [MAM specification](../../../spec/README.md)
