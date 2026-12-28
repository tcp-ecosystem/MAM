---
# MAM Metadata
id: interop-dispatcher
name: Interop Dispatcher Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Pure orchestration module for the Interop Demo: validates and plans
  implementation invocations in document order, resolves upstream payload
  dependencies, evaluates run results under LIR policy, and renders
  deterministic text, JSON, or Markdown run reports.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interop
  - lir
  - dispatcher

dependencies: []

capabilities:
  - plan_invocations
  - resolve_upstream
  - evaluate_run
  - render_report

permissions:
  filesystem:
    - read
---

# Interop Dispatcher Module

MAM orchestration turns a list of implementation declarations into a run:
order steps, build the payload for each export, invoke adapters, skip
dependents when upstream fails, and report the outcome. This module is the
offline reference for that orchestration loop.

## Purpose

Plan implementation declarations in document order, resolve `inputFrom`
dependencies against supplied invocation results, evaluate a complete run
under LIR security policy and envelope conformance, and render deterministic
operator reports in text, JSON, or Markdown. The module coordinates the
interop contracts without spawning processes or reading the host.

A run result in this module is a mapping from implementation id to a
normalized LIR result envelope. `evaluate_run` validates each envelope with
the same rules as `contracts.mam`, checks policy before considering results,
marks steps with failed upstream dependencies as skipped, aggregates counts
and durations, and exposes the final value when the run succeeds.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| declarations | list | Yes | Implementation declarations in document document order |
| project_root | string | No | Project root used for syntactic entry containment |
| results | object | Yes | Mapping from implementation id to normalized LIR result envelope |
| target_id | string | No | Optional implementation id to resolve in `resolve_upstream` |
| policy | object | No | Partial policy overrides merged over safe defaults |
| evaluation | object | Yes | Run evaluation returned by `evaluate_run` |
| format | string | No | Report format: `text` (default), `json`, or `markdown` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when planning, resolution, evaluation, or rendering succeeds |
| code | string or null | First `LIR_*` code when `ok` is false, otherwise null |
| errors | list | Structured diagnostics `{field, code, message}` |
| steps | list | Planned steps, evaluated step entries, or both depending on capability |
| planHash | string or null | SHA-256 of canonical planned step JSON |
| resolutions | list | Per-step upstream payload readiness records |
| summary | object | Totals, duration, status, error codes, and first failure |
| values | object | Successful step values keyed by implementation id |
| finalValue | any JSON value | Value of the last step when the run succeeds, else null |
| text | string | Rendered report for the requested format |
| lineCount | integer | Number of lines in rendered report text |

## Capabilities

### plan_invocations

Validate every declaration in document order and build an immutable plan.
Each step records one-based index, canonical language, adapter, normalized
entry, resolved entry, default export, input mode, payload keys, dependency
list, timeout metadata, permissions, and environment requests. Duplicate ids,
forward or unknown `inputFrom` references, malformed fields, and path escapes
fail planning with structured diagnostics. The plan hash is the SHA-256 of
canonical sorted-key JSON for the step list.

### resolve_upstream

Given a plan's declarations and a mapping of available results, compute the
payload readiness of each step (or one `target_id`). Root steps without
`inputFrom` are always ready for the system inputs object. A composed step is
ready when its upstream envelope is valid and successful, pending when no
upstream result has been supplied yet, blocked when the upstream result is a
valid failure envelope (code carries the upstream failure code), or invalid
when the upstream envelope itself fails conformance. Pending is not an error;
blocked and invalid resolutions fail the capability with diagnostics.

### evaluate_run

Evaluate all steps under effective policy. Policy denials fail a step before
its result is considered. A valid failed result fails a step with its error
code. A dependent step whose upstream did not succeed is marked skipped and
reported without running; results supplied for skipped steps are recorded as
ignored. Invalid or missing result envelopes fail with `LIR_PROTOCOL`,
`LIR_RESULT_INVALID`, or `LIR_INVOKE_FAILED`. Successful steps contribute
duration and values; the final step's value becomes `finalValue` only when the
whole run succeeds.

### render_report

Render an evaluation deterministically in text, JSON, or Markdown. Text uses
a readable header, step list, failure and skip sections, and final value.
JSON uses sorted keys and two-space indentation. Markdown uses a status
heading, summary list, step table, failure bullets, and final value. Invalid
formats or structurally inconsistent evaluations fail with
`LIR_DECLARATION_INVALID` instead of rendering misleading output.

## Guarantees

- Declaration validation matches the manifest schema: allowed keys only,
  canonical languages, default exports, project-relative entries, ordered
  `inputFrom`, validated env names, and positive finite timeouts.
- `inputFrom` always references an earlier declaration; cycles are impossible
  and forward references are rejected with `LIR_DECLARATION_INVALID`.
- Plan step indices are one-based and follow document order; plan hashes are
  deterministic across runs and Python processes.
- Policy defaults and check order match `DEFAULT_LIR_POLICY` and the registry:
  language, implementation allowlist, `process:spawn`, permissions, env,
  timeout clamp to `[1, maxTimeoutMs]`, and output cap metadata.
- Result envelopes are validated strictly: required metadata fields, known
  failure codes, JSON-compatible values, safe integers, and identity pairing
  with the planned step id, language, and adapter.
- Process-level failures from an upstream step propagate as skip causes for
  dependents; a skipped step never produces a new success or failure code.
- Evaluation aggregates totals deterministically and preserves step order.
- Reports contain no clock reads or random data; identical inputs produce
  byte-identical output.
- All outputs are JSON-compatible; no subprocess, network, or filesystem
  side effects occur in this module.

## Compatibility Window

- Contract version `2.0.0` consumes declarations in the LIR frontmatter
  shape and results in the `LirInvocationResult` envelope shape.
- Plan step fields are `index`, `id`, `language`, `adapter`, `entry`,
  `resolvedEntry`, `export`, `inputMode`, `inputFrom`, `dependsOn`,
  `payloadKeys`, `receives`, `timeoutMs`, `permissions`, `env`, and
  `description`.
- Evaluation statuses are `succeeded`, `failed`, and `skipped`; failure phases
  are `policy`, `result`, `upstream`, and `complete`.
- Evaluation failures include step index, implementation id, code, message,
  and phase; skipped entries include upstream id, status, and code.
- Report formats are limited to `text`, `json`, and `markdown`.

## Breaking Change Policy

- Changing status names, error precedence, policy order, skip behavior, or
  summary field names requires a new major version.
- Adding optional step metadata or an additional report format is a minor
  change; existing report formats must remain stable for the same input.
- Changing plan hash inputs or canonical JSON rules breaks recorded hashes and
  requires a new major version.
- Deprecated fields remain present through one minor release before removal.

## Rules

- Declarations must be an array; non-list inputs fail with
  `LIR_DECLARATION_INVALID`.
- Duplicate implementation ids are rejected at the later declaration index.
- Missing policy overrides use the safe default policy; unknown policy keys
  or invalid policy value types fail evaluation with
  `LIR_DECLARATION_INVALID`.
- Results must be a JSON object mapping implementation ids to envelopes; any
  other type fails with `LIR_INPUT_INVALID`.
- A step missing from `results` fails evaluation with `LIR_INVOKE_FAILED`
  unless it is skipped because its upstream did not succeed.
- A malformed envelope fails with the first envelope validation code, either
  `LIR_PROTOCOL` or `LIR_RESULT_INVALID`; identity mismatch is
  `LIR_RESULT_INVALID`.
- A valid failure envelope fails the step with its own error code and message.
- Skipped steps record `reason: upstream_failed` and whether a result was
  supplied and ignored.
- `finalValue` is the last planned step's value only when the run `ok` is
  true; otherwise it is `null`.
- Empty declaration lists are valid plans and valid empty runs with `ok: true`.
- Report rendering validates evaluation structure, statuses, and summary
  counts before producing text.
- No reference function reads clocks, environment variables, files, or
  processes; callers supply timestamps and actual adapter results.

## Dispatch Flow

```text
declarations (frontmatter implementations)
    -> plan_invocations (validate, order, hash)
    -> resolve_upstream (ready / pending / blocked / invalid per step)
    -> evaluate_run (policy, envelope conformance, skip, aggregate)
    -> render_report (text / json / markdown)
```

## Workflow

```mermaid
flowchart TD
    A[declarations] --> B[plan_invocations]
    B --> C{declarations valid}
    C -->|no| D[LIR_DECLARATION_INVALID or LIR_PATH_ESCAPE]
    C -->|yes| E[ordered plan with planHash]
    E --> F[resolve_upstream]
    F --> G{upstream results}
    G -->|missing| H[pending]
    G -->|valid success| I[ready with upstream value]
    G -->|valid failure| J[blocked with upstream code]
    G -->|bad envelope| K[invalid with protocol code]
    E --> L[evaluate_run]
    L --> M{policy allowed}
    M -->|no| N[failed at policy phase]
    M -->|yes| O{upstream succeeded}
    O -->|no| P[skipped because upstream failed]
    O -->|yes| Q{result envelope valid}
    Q -->|no| R[failed at result phase]
    Q -->|yes| S{result ok}
    S -->|yes| T[succeeded and collect value]
    S -->|no| U[failed with invocation code]
    L --> V[evaluation]
    V --> W[render_report]
    W --> X[text json or markdown report]
```

## Python

Two consecutive Python fences define constants, dataclasses, validation, and
policy helpers, then the four orchestration capabilities. Fences execute in
document order.

```python
"""Pure dispatcher reference for the MAM Language Interoperability Runtime."""

from __future__ import annotations

import hashlib
import json
import math
import posixpath
import re
from dataclasses import dataclass
from typing import Any, Mapping

CONTRACT_VERSION = "2.0.0"
MAX_SAFE_INTEGER = 9_007_199_254_740_991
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
DEFAULT_POLICY: dict[str, Any] = {
    "allowedLanguages": ["python", "javascript", "typescript"],
    "allowedImplementations": [],
    "grantedPermissions": ["process:spawn"],
    "allowEnvironment": [
        "PATH", "Path", "PATHEXT", "SYSTEMROOT", "SystemRoot", "WINDIR",
        "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
        "LANG", "LC_ALL", "TZ",
    ],
    "defaultTimeoutMs": 30_000,
    "maxTimeoutMs": 300_000,
    "maxOutputBytes": 1_048_576,
}
POLICY_KEYS = tuple(DEFAULT_POLICY.keys())
IDENTIFIER_RE = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$")
ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
ENV_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ABSOLUTE_PATH_RE = re.compile(r"^(?:/|[A-Za-z]:)")
RESULT_BASE_KEYS = (
    "implementationId", "language", "adapter", "stdout", "stderr",
    "durationMs", "exitCode", "timedOut", "aborted", "outputTruncated", "ok",
)
RESULT_OPTIONAL_KEYS = ("command", "value", "error")


@dataclass(frozen=True)
class PlanStep:
    """Validated implementation step stored in invocation order."""

    index: int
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

    def to_envelope(self) -> dict[str, Any]:
        """Return the JSON-compatible planning record for this step."""
        record: dict[str, Any] = {
            "index": self.index,
            "id": self.id,
            "language": self.language,
            "adapter": ADAPTERS[self.language],
            "entry": self.entry,
            "resolvedEntry": self.resolved_entry,
            "export": self.export,
            "inputMode": self.input_mode,
            "inputFrom": self.input_from,
            "dependsOn": [self.input_from] if self.input_from else [],
            "payloadKeys": ["inputs", "upstream"] if self.input_mode == "composed" else ["inputs"],
            "receives": "{ inputs, upstream }" if self.input_mode == "composed" else "inputs",
            "timeoutMs": self.timeout_ms,
            "permissions": list(self.permissions),
            "env": list(self.env),
            "description": self.description,
        }
        return record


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


def _canonical_json(value: Any) -> str:
    """Serialize a JSON value with sorted keys and compact separators."""
    return json.dumps(value, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":"))


def _sha256(text: str) -> str:
    """Return the lowercase SHA-256 hex digest of UTF-8 text."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _failure(code: str, issues: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
    """Build a failure envelope with stable JSON-compatible fields."""
    envelope: dict[str, Any] = {"ok": False, "code": code, "errors": issues, "contract": CONTRACT_VERSION}
    envelope.update(extra)
    return envelope


def _is_absolute(path: str) -> bool:
    """Return True for POSIX, Windows drive, or UNC absolute paths."""
    return bool(ABSOLUTE_PATH_RE.match(path.replace("\\", "/")))


def _normalize_root(project_root: str) -> str:
    """Normalize a project root for deterministic containment checks."""
    return posixpath.normpath(project_root.strip().replace("\\", "/"))


def _normalize_declaration(
    declaration: Any,
    earlier_ids: tuple[str, ...],
    root: str,
    prefix: str,
    step_index: int,
) -> tuple[PlanStep | None, list[dict[str, str]], list[dict[str, str]]]:
    """Validate one declaration using the manifest parser rules."""
    issues: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        issues.append(_issue(f"{prefix}.{field}" if field else prefix, code, message))

    if not isinstance(declaration, Mapping):
        return None, [_issue(prefix, "LIR_DECLARATION_INVALID", "declaration must be a JSON object")], []
    data = dict(declaration)
    for key in sorted(str(key) for key in data if key not in DECLARATION_KEYS):
        add("", "LIR_DECLARATION_INVALID",
            f'unknown field "{key}" (allowed: {", ".join(DECLARATION_KEYS)})')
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
        language = LANGUAGE_ALIASES.get(raw_language.strip().lower())
        if language is None:
            add("language", "LIR_DECLARATION_INVALID",
                f'language "{raw_language.strip()}" is not supported')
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
            if relative in ("", ".", "..") or relative.startswith("../") or _is_absolute(relative):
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
        trimmed = raw_export.strip()
        if not IDENTIFIER_RE.match(trimmed):
            add("export", "LIR_DECLARATION_INVALID", f'export "{trimmed}" is not a valid export path')
        else:
            export_name = trimmed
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
            elif target not in earlier_ids:
                add("inputFrom", "LIR_DECLARATION_INVALID",
                    f'inputFrom "{target}" must reference an earlier implementation in the same declaration list')
            else:
                input_from = target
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
        return None, issues, warnings
    assert declaration_id is not None and language is not None and export_name is not None
    mode = "composed" if input_from is not None else "system_inputs"
    step = PlanStep(step_index, declaration_id, language, entry_relative, resolved_entry,
                    export_name, mode, input_from, description, timeout_ms,
                    tuple(permissions), tuple(environment))
    return step, [], warnings


def _normalize_policy(overrides: Any) -> tuple[dict[str, Any] | None, list[dict[str, str]]]:
    """Merge policy overrides over safe defaults and validate shapes."""
    issues: list[dict[str, str]] = []
    if overrides is None:
        data: dict[str, Any] = {}
    elif not isinstance(overrides, Mapping):
        return None, [_issue("policy", "LIR_DECLARATION_INVALID", "policy overrides must be a JSON object")]
    else:
        data = dict(overrides)
        for key in sorted(str(key) for key in data if key not in POLICY_KEYS):
            issues.append(_issue(f"policy.{key}", "LIR_DECLARATION_INVALID", f'unknown policy field "{key}"'))

    def value_for(key: str) -> Any:
        if key in data:
            return data[key]
        default = DEFAULT_POLICY[key]
        return list(default) if isinstance(default, list) else default

    languages = value_for("allowedLanguages")
    if not isinstance(languages, list) or any(item not in SUPPORTED_LANGUAGES for item in languages):
        issues.append(_issue("policy.allowedLanguages", "LIR_DECLARATION_INVALID",
                             "allowedLanguages must be an array of supported languages"))
        languages = []
    implementations = value_for("allowedImplementations")
    if not isinstance(implementations, list) or any(
        not isinstance(item, str) or not item.strip() for item in implementations
    ):
        issues.append(_issue("policy.allowedImplementations", "LIR_DECLARATION_INVALID",
                             "allowedImplementations must be an array of non-empty strings"))
        implementations = []
    permissions = value_for("grantedPermissions")
    if not isinstance(permissions, list) or any(
        not isinstance(item, str) or not item.strip() for item in permissions
    ):
        issues.append(_issue("policy.grantedPermissions", "LIR_DECLARATION_INVALID",
                             "grantedPermissions must be an array of non-empty strings"))
        permissions = []
    environment = value_for("allowEnvironment")
    if not isinstance(environment, list) or any(
        not isinstance(item, str) or not ENV_RE.match(item) for item in environment
    ):
        issues.append(_issue("policy.allowEnvironment", "LIR_DECLARATION_INVALID",
                             "allowEnvironment must be an array of valid variable names"))
        environment = []
    numbers: dict[str, Any] = {}
    for key in ("defaultTimeoutMs", "maxTimeoutMs"):
        raw = value_for(key)
        if not _is_number(raw) or raw <= 0:
            issues.append(_issue(f"policy.{key}", "LIR_DECLARATION_INVALID",
                                 f"{key} must be a positive finite number"))
        else:
            numbers[key] = raw
    raw_output = value_for("maxOutputBytes")
    if not _is_number(raw_output) or raw_output < 1:
        issues.append(_issue("policy.maxOutputBytes", "LIR_DECLARATION_INVALID",
                             "maxOutputBytes must be a positive finite number"))
        output_bytes = 0
    else:
        output_bytes = int(math.floor(raw_output))
    if issues:
        return None, issues
    config = {
        "allowedLanguages": list(languages),
        "allowedImplementations": [item.strip() for item in implementations],
        "grantedPermissions": [item.strip() for item in permissions],
        "allowEnvironment": list(environment),
        "defaultTimeoutMs": numbers["defaultTimeoutMs"],
        "maxTimeoutMs": numbers["maxTimeoutMs"],
        "maxOutputBytes": output_bytes,
    }
    return config, []


def _policy_for_step(step: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Apply registry policy check order to one planned step."""
    if step["language"] not in config["allowedLanguages"]:
        return {"ok": False, "code": "LIR_LANGUAGE_NOT_ALLOWED", "timeoutMs": None,
                "message": f'Language "{step["language"]}" is not allowed by policy'}
    if config["allowedImplementations"] and step["id"] not in config["allowedImplementations"]:
        return {"ok": False, "code": "LIR_IMPLEMENTATION_NOT_ALLOWED", "timeoutMs": None,
                "message": f'Implementation "{step["id"]}" is not in the policy allowlist'}
    if "process:spawn" not in config["grantedPermissions"]:
        return {"ok": False, "code": "LIR_PERMISSION_DENIED", "timeoutMs": None,
                "message": 'Policy does not grant "process:spawn"; host-language execution is disabled'}
    for permission in step["permissions"]:
        if permission not in config["grantedPermissions"]:
            return {"ok": False, "code": "LIR_PERMISSION_DENIED", "timeoutMs": None,
                    "message": f'Implementation "{step["id"]}" requests permission "{permission}", which policy does not grant'}
    for name in step["env"]:
        if name not in config["allowEnvironment"]:
            return {"ok": False, "code": "LIR_PERMISSION_DENIED", "timeoutMs": None,
                    "message": f'Implementation "{step["id"]}" requests environment variable "{name}", which policy does not allow'}
    requested = step["timeoutMs"] if step["timeoutMs"] is not None else config["defaultTimeoutMs"]
    bounded = min(max(1, requested), config["maxTimeoutMs"])
    return {"ok": True, "code": None, "timeoutMs": bounded, "message": None}


def _result_issues(
    result: Any,
    expected_id: str | None = None,
    expected_language: str | None = None,
    field_prefix: str = "result",
) -> list[dict[str, str]]:
    """Validate a normalized LIR result envelope and identity pairing."""
    issues: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        issues.append(_issue(f"{field_prefix}.{field}" if field else field_prefix, code, message))

    if not isinstance(result, Mapping):
        return [_issue(field_prefix, "LIR_PROTOCOL", "result envelope must be a JSON object")]
    data = dict(result)
    allowed = set(RESULT_BASE_KEYS) | set(RESULT_OPTIONAL_KEYS)
    for key in sorted(str(key) for key in data if key not in allowed):
        add(str(key), "LIR_PROTOCOL", f'unexpected envelope field "{key}"')
    for key in RESULT_BASE_KEYS:
        if key not in data:
            add(key, "LIR_PROTOCOL", f'missing required field "{key}"')
    if "implementationId" in data and (
        not isinstance(data["implementationId"], str) or not data["implementationId"].strip()
    ):
        add("implementationId", "LIR_PROTOCOL", "implementationId must be a non-empty string")
    if "language" in data and data["language"] not in SUPPORTED_LANGUAGES:
        add("language", "LIR_PROTOCOL", "language must be a supported LIR language")
    if "adapter" in data and (not isinstance(data["adapter"], str) or not data["adapter"].strip()):
        add("adapter", "LIR_PROTOCOL", "adapter must be a non-empty string")
    if "command" in data and (not isinstance(data["command"], str) or not data["command"].strip()):
        add("command", "LIR_PROTOCOL", "command must be a non-empty string when present")
    for name in ("stdout", "stderr"):
        if name in data and not isinstance(data[name], str):
            add(name, "LIR_PROTOCOL", f"{name} must be a string")
    if "durationMs" in data and (not _is_number(data["durationMs"]) or data["durationMs"] < 0):
        add("durationMs", "LIR_PROTOCOL", "durationMs must be a finite number >= 0")
    if "exitCode" in data and data["exitCode"] is not None and (
        not isinstance(data["exitCode"], int) or isinstance(data["exitCode"], bool)
    ):
        add("exitCode", "LIR_PROTOCOL", "exitCode must be an integer or null")
    for name in ("timedOut", "aborted", "outputTruncated", "ok"):
        if name in data and not isinstance(data[name], bool):
            add(name, "LIR_PROTOCOL", f"{name} must be a boolean")
    ok_value = data.get("ok")
    if ok_value is True:
        if "value" not in data:
            add("value", "LIR_RESULT_INVALID", 'success envelope is missing "value"')
        else:
            for problem in _json_issues(data["value"], "value"):
                add("value", "LIR_RESULT_INVALID", problem)
        if "error" in data:
            add("error", "LIR_PROTOCOL", "success envelope must not include error")
        if data.get("timedOut") is True or data.get("aborted") is True:
            add("timedOut", "LIR_PROTOCOL", "success envelope cannot be timedOut or aborted")
        exit_code = data.get("exitCode")
        if not (isinstance(exit_code, int) and not isinstance(exit_code, bool) and exit_code == 0):
            add("exitCode", "LIR_PROTOCOL", "success envelope must have exitCode 0")
    elif ok_value is False:
        if "value" in data:
            add("value", "LIR_PROTOCOL", "failure envelope must not include value")
        error = data.get("error")
        if not isinstance(error, Mapping):
            add("error", "LIR_PROTOCOL", "failure envelope requires an error object")
        else:
            raw_code = error.get("code")
            if not isinstance(raw_code, str) or raw_code not in ERROR_CODES:
                add("error.code", "LIR_PROTOCOL", "error.code must be a known LIR error code")
            raw_message = error.get("message")
            if not isinstance(raw_message, str) or not raw_message.strip():
                add("error.message", "LIR_PROTOCOL", "error.message must be a non-empty string")
            if isinstance(raw_code, str) and raw_code in ERROR_CODES:
                if data.get("timedOut") is True and raw_code != "LIR_TIMEOUT":
                    add("error.code", "LIR_PROTOCOL", "timedOut failure must use LIR_TIMEOUT")
                if data.get("timedOut") is not True and data.get("aborted") is True and raw_code != "LIR_ABORTED":
                    add("error.code", "LIR_PROTOCOL", "aborted failure must use LIR_ABORTED")
    if expected_id is not None and data.get("implementationId") != expected_id:
        add("implementationId", "LIR_RESULT_INVALID",
            f'result implementationId does not match "{expected_id}"')
    if expected_language is not None and data.get("language") != expected_language:
        add("language", "LIR_RESULT_INVALID",
            f'result language does not match "{expected_language}"')
    if expected_language is not None and data.get("adapter") != ADAPTERS[expected_language]:
        add("adapter", "LIR_RESULT_INVALID",
            f'result adapter must be "{ADAPTERS[expected_language]}"')
    return issues
```

```python
def plan_invocations(declarations: Any, project_root: str = ".") -> dict[str, Any]:
    """Validate declarations and build an ordered invocation plan."""
    issues: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []
    if not isinstance(project_root, str) or not project_root.strip():
        issues.append(_issue("project_root", "LIR_DECLARATION_INVALID",
                             "project_root must be a non-empty string"))
        root = "."
    else:
        root = _normalize_root(project_root)
    if not isinstance(declarations, (list, tuple)):
        issues.append(_issue("declarations", "LIR_DECLARATION_INVALID",
                             "declarations must be an array of implementation declarations"))
        declarations = []
    steps: list[dict[str, Any]] = []
    seen: list[str] = []
    for position, declaration in enumerate(declarations):
        step, step_issues, step_warnings = _normalize_declaration(
            declaration, tuple(seen), root, f"declarations[{position}]", len(steps) + 1)
        warnings.extend(step_warnings)
        if step_issues:
            issues.extend(step_issues)
            continue
        assert step is not None
        if step.id in seen:
            issues.append(_issue(f"declarations[{position}].id", "LIR_DECLARATION_INVALID",
                                 f'id "{step.id}" is declared more than once'))
            continue
        seen.append(step.id)
        steps.append(step.to_envelope())
    if issues:
        return _failure(issues[0]["code"], issues, warnings=warnings, steps=[], order=[],
                        count=0, planHash=None)
    plan_hash = _sha256(_canonical_json(steps))
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "warnings": warnings,
        "steps": steps,
        "order": [step["id"] for step in steps],
        "count": len(steps),
        "planHash": plan_hash,
        "contract": CONTRACT_VERSION,
    }


def resolve_upstream(
    declarations: Any,
    results: Any,
    target_id: str | None = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Resolve upstream payload readiness for planned steps."""
    plan = plan_invocations(declarations, project_root)
    if not plan["ok"]:
        return _failure(plan["code"], plan["errors"], warnings=plan.get("warnings", []),
                        steps=[], order=[], planHash=None, targetId=target_id,
                        resolutions=[], ready=[], pending=[], blocked=[], invalid=[], complete=False)
    if not isinstance(results, Mapping):
        return _failure("LIR_INPUT_INVALID",
                        [_issue("results", "LIR_INPUT_INVALID",
                                "results must be an object keyed by implementation id")],
                        steps=plan["steps"], order=plan["order"], planHash=plan["planHash"],
                        targetId=target_id, resolutions=[], ready=[], pending=[], blocked=[],
                        invalid=[], complete=False)
    steps_by_id = {step["id"]: step for step in plan["steps"]}
    if target_id is not None:
        if not isinstance(target_id, str) or target_id not in steps_by_id:
            return _failure("LIR_DECLARATION_INVALID",
                            [_issue("targetId", "LIR_DECLARATION_INVALID",
                                    f'unknown target implementation id: "{target_id}"')],
                            steps=plan["steps"], order=plan["order"], planHash=plan["planHash"],
                            targetId=target_id, resolutions=[], ready=[], pending=[], blocked=[],
                            invalid=[], complete=False)
    selected = [steps_by_id[target_id]] if target_id is not None else plan["steps"]
    resolutions: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    ready: list[str] = []
    pending: list[str] = []
    blocked: list[str] = []
    invalid: list[str] = []
    for step in selected:
        resolution: dict[str, Any] = {
            "id": step["id"],
            "index": step["index"],
            "inputMode": step["inputMode"],
            "inputFrom": step["inputFrom"],
            "payloadKeys": step["payloadKeys"],
            "status": "ready",
            "reason": None,
            "code": None,
            "upstreamId": step["inputFrom"],
            "upstreamStatus": None,
            "upstreamCode": None,
            "upstream": None,
            "envelopeErrors": [],
        }
        if step["inputFrom"] is None:
            ready.append(step["id"])
            resolutions.append(resolution)
            continue
        upstream_id = step["inputFrom"]
        upstream_step = steps_by_id[upstream_id]
        if upstream_id not in results:
            resolution.update({"status": "pending", "reason": "upstream_result_missing",
                               "upstreamStatus": "missing"})
            pending.append(step["id"])
            resolutions.append(resolution)
            continue
        upstream_result = results[upstream_id]
        envelope_issues = _result_issues(
            upstream_result, expected_id=upstream_id,
            expected_language=upstream_step["language"], field_prefix=f"results.{upstream_id}")
        if envelope_issues:
            code = envelope_issues[0]["code"]
            resolution.update({"status": "invalid", "reason": "upstream_result_invalid",
                               "code": code, "upstreamStatus": "invalid",
                               "envelopeErrors": envelope_issues})
            invalid.append(step["id"])
            errors.append(_issue(f"steps[{step['index']}].{step['id']}.upstream", code,
                                 f'upstream result "{upstream_id}" is invalid: {envelope_issues[0]["message"]}'))
            resolutions.append(resolution)
            continue
        data = dict(upstream_result)
        if data["ok"] is False:
            upstream_code = data["error"]["code"]
            resolution.update({"status": "blocked", "reason": "upstream_failed",
                               "code": upstream_code, "upstreamStatus": "failed",
                               "upstreamCode": upstream_code})
            blocked.append(step["id"])
            errors.append(_issue(f"steps[{step['index']}].{step['id']}.upstream", upstream_code,
                                 f'upstream "{upstream_id}" failed with {upstream_code}; dependent step is blocked'))
            resolutions.append(resolution)
            continue
        resolution.update({"status": "ready", "upstreamStatus": "succeeded",
                           "upstream": data["value"]})
        ready.append(step["id"])
        resolutions.append(resolution)
    overall_ok = not errors
    first_code = errors[0]["code"] if errors else None
    return {
        "ok": overall_ok,
        "code": first_code,
        "errors": errors,
        "steps": plan["steps"],
        "order": plan["order"],
        "planHash": plan["planHash"],
        "targetId": target_id,
        "resolutions": resolutions,
        "ready": ready,
        "pending": pending,
        "blocked": blocked,
        "invalid": invalid,
        "complete": not pending and not blocked and not invalid,
        "contract": CONTRACT_VERSION,
    }


def evaluate_run(
    declarations: Any,
    results: Any,
    policy: Any = None,
    project_root: str = ".",
) -> dict[str, Any]:
    """Evaluate a complete run under policy and result envelope conformance."""
    config, policy_issues = _normalize_policy(policy)
    if config is None or policy_issues:
        return _failure("LIR_DECLARATION_INVALID", policy_issues or [], steps=[], values={},
                        finalValue=None, failures=[], skipped=[], planHash=None, policy=None,
                        summary={"total": 0, "succeeded": 0, "failed": 0, "skipped": 0,
                                 "durationMs": 0, "ok": False, "errorCodes": [], "firstFailure": None})
    plan = plan_invocations(declarations, project_root)
    if not plan["ok"]:
        return _failure(plan["code"], plan["errors"], warnings=plan.get("warnings", []),
                        steps=[], values={}, finalValue=None, failures=[], skipped=[],
                        planHash=None, policy=config,
                        summary={"total": 0, "succeeded": 0, "failed": 0, "skipped": 0,
                                 "durationMs": 0, "ok": False, "errorCodes": [], "firstFailure": None})
    if not isinstance(results, Mapping):
        return _failure("LIR_INPUT_INVALID",
                        [_issue("results", "LIR_INPUT_INVALID",
                                "results must be an object keyed by implementation id")],
                        steps=[], values={}, finalValue=None, failures=[], skipped=[],
                        planHash=plan["planHash"], policy=config,
                        summary={"total": 0, "succeeded": 0, "failed": 0, "skipped": 0,
                                 "durationMs": 0, "ok": False, "errorCodes": [], "firstFailure": None})
    step_entries: list[dict[str, Any]] = []
    failures: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    values: dict[str, Any] = {}
    statuses: dict[str, str] = {}
    status_codes: dict[str, str | None] = {}
    duration_total: int | float = 0
    for step in plan["steps"]:
        step_id = step["id"]
        step_index = step["index"]
        prefix = f"steps[{step_index}].{step_id}"
        policy_check = _policy_for_step(step, config)
        entry: dict[str, Any] = {
            "index": step_index,
            "id": step_id,
            "language": step["language"],
            "adapter": step["adapter"],
            "entry": step["entry"],
            "inputMode": step["inputMode"],
            "inputFrom": step["inputFrom"],
            "timeoutMs": policy_check["timeoutMs"],
            "policyAllowed": policy_check["ok"],
        }
        if not policy_check["ok"]:
            failure = {"index": step_index, "id": step_id, "code": policy_check["code"],
                       "message": policy_check["message"], "phase": "policy"}
            failures.append(failure)
            errors.append(_issue(prefix, policy_check["code"], policy_check["message"]))
            statuses[step_id] = "failed"
            status_codes[step_id] = policy_check["code"]
            entry.update({"status": "failed", "phase": "policy", "code": policy_check["code"],
                          "message": policy_check["message"], "durationMs": None,
                          "exitCode": None, "timedOut": False})
            step_entries.append(entry)
            continue
        if step["inputFrom"] is not None:
            upstream_id = step["inputFrom"]
            upstream_status = statuses.get(upstream_id, "missing")
            if upstream_status != "succeeded":
                upstream_code = status_codes.get(upstream_id)
                message = f'upstream "{upstream_id}" did not succeed ({upstream_status}); dependent step skipped'
                entry.update({"status": "skipped", "phase": "upstream", "reason": "upstream_failed",
                              "upstreamId": upstream_id, "upstreamStatus": upstream_status,
                              "upstreamCode": upstream_code, "code": None, "message": message,
                              "durationMs": None, "exitCode": None, "timedOut": False,
                              "ignoredResult": step_id in results})
                skipped.append({"index": step_index, "id": step_id, "upstreamId": upstream_id,
                                "upstreamStatus": upstream_status, "upstreamCode": upstream_code})
                statuses[step_id] = "skipped"
                status_codes[step_id] = None
                step_entries.append(entry)
                continue
        if step_id not in results:
            message = f'No invocation result supplied for implementation "{step_id}"'
            failure = {"index": step_index, "id": step_id, "code": "LIR_INVOKE_FAILED",
                       "message": message, "phase": "result"}
            failures.append(failure)
            errors.append(_issue(prefix, "LIR_INVOKE_FAILED", message))
            statuses[step_id] = "failed"
            status_codes[step_id] = "LIR_INVOKE_FAILED"
            entry.update({"status": "failed", "phase": "result", "code": "LIR_INVOKE_FAILED",
                          "message": message, "durationMs": None, "exitCode": None, "timedOut": False})
            step_entries.append(entry)
            continue
        result = results[step_id]
        envelope_issues = _result_issues(result, expected_id=step_id,
                                         expected_language=step["language"],
                                         field_prefix=f"{prefix}.result")
        if envelope_issues:
            first = envelope_issues[0]
            message = first["message"]
            failure = {"index": step_index, "id": step_id, "code": first["code"],
                       "message": message, "phase": "result"}
            failures.append(failure)
            errors.append(_issue(f"{prefix}.result", first["code"], message))
            statuses[step_id] = "failed"
            status_codes[step_id] = first["code"]
            entry.update({"status": "failed", "phase": "result", "code": first["code"],
                          "message": message, "durationMs": None, "exitCode": None,
                          "timedOut": False, "envelopeErrors": envelope_issues})
            step_entries.append(entry)
            continue
        data = dict(result)
        duration_total += data["durationMs"]
        entry["adapter"] = data["adapter"]
        if data["ok"] is True:
            values[step_id] = data["value"]
            statuses[step_id] = "succeeded"
            status_codes[step_id] = None
            entry.update({"status": "succeeded", "phase": "complete", "code": None,
                          "message": "invocation succeeded", "durationMs": data["durationMs"],
                          "exitCode": data["exitCode"], "timedOut": data["timedOut"],
                          "value": data["value"]})
        else:
            code = data["error"]["code"]
            message = data["error"]["message"]
            failures.append({"index": step_index, "id": step_id, "code": code,
                             "message": message, "phase": "complete"})
            errors.append(_issue(prefix, code, message))
            statuses[step_id] = "failed"
            status_codes[step_id] = code
            entry.update({"status": "failed", "phase": "complete", "code": code,
                          "message": message, "durationMs": data["durationMs"],
                          "exitCode": data["exitCode"], "timedOut": data["timedOut"]})
        step_entries.append(entry)
    succeeded_count = sum(1 for entry in step_entries if entry["status"] == "succeeded")
    run_ok = not failures and not skipped and succeeded_count == len(plan["steps"])
    error_codes: list[str] = []
    for failure in failures:
        if failure["code"] not in error_codes:
            error_codes.append(failure["code"])
    first_failure = failures[0] if failures else None
    final_value = None
    if run_ok and plan["steps"]:
        final_value = values.get(plan["steps"][-1]["id"])
    summary = {
        "total": len(plan["steps"]),
        "succeeded": succeeded_count,
        "failed": len(failures),
        "skipped": len(skipped),
        "durationMs": duration_total,
        "ok": run_ok,
        "errorCodes": error_codes,
        "firstFailure": first_failure,
    }
    result_envelope: dict[str, Any] = {
        "ok": run_ok,
        "code": first_failure["code"] if first_failure else None,
        "errors": errors,
        "steps": step_entries,
        "values": values,
        "finalValue": final_value,
        "failures": failures,
        "skipped": skipped,
        "summary": summary,
        "planHash": plan["planHash"],
        "policy": config,
        "contract": CONTRACT_VERSION,
    }
    return result_envelope


def _format_number(value: int | float) -> str:
    """Format a finite duration without unnecessary decimal noise."""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def _escape_markdown(value: str) -> str:
    """Escape pipe characters in a Markdown table cell."""
    return value.replace("|", "\\|").replace("\n", " ")


def render_report(evaluation: Any, format: str = "text") -> dict[str, Any]:
    """Render an evaluation as deterministic text, JSON, or Markdown."""
    if not isinstance(format, str) or format.strip().lower() not in ("text", "json", "markdown"):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("format", "LIR_DECLARATION_INVALID",
                                'format must be "text", "json", or "markdown"')],
                        format=format if isinstance(format, str) else None,
                        text=None, lineCount=0, summary=None)
    chosen_format = format.strip().lower()
    if not isinstance(evaluation, Mapping):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("evaluation", "LIR_DECLARATION_INVALID",
                                "evaluation must be a JSON object")],
                        format=chosen_format, text=None, lineCount=0, summary=None)
    issues: list[dict[str, str]] = []
    for problem in _json_issues(evaluation, "evaluation"):
        issues.append(_issue("evaluation", "LIR_DECLARATION_INVALID", problem))
    data = dict(evaluation)
    if not isinstance(data.get("ok"), bool):
        issues.append(_issue("evaluation.ok", "LIR_DECLARATION_INVALID", "ok must be a boolean"))
    steps = data.get("steps")
    summary = data.get("summary")
    if not isinstance(steps, list):
        issues.append(_issue("evaluation.steps", "LIR_DECLARATION_INVALID", "steps must be an array"))
        steps = []
    if not isinstance(summary, Mapping):
        issues.append(_issue("evaluation.summary", "LIR_DECLARATION_INVALID", "summary must be an object"))
        summary = {}
    for key in ("total", "succeeded", "failed", "skipped"):
        value = summary.get(key)
        if not isinstance(value, int) or isinstance(value, bool) or value < 0:
            issues.append(_issue(f"evaluation.summary.{key}", "LIR_DECLARATION_INVALID",
                                 f"summary.{key} must be a non-negative integer"))
    if not _is_number(summary.get("durationMs")) or summary.get("durationMs", -1) < 0:
        issues.append(_issue("evaluation.summary.durationMs", "LIR_DECLARATION_INVALID",
                             "summary.durationMs must be a finite number >= 0"))
    if not isinstance(summary.get("ok"), bool):
        issues.append(_issue("evaluation.summary.ok", "LIR_DECLARATION_INVALID",
                             "summary.ok must be a boolean"))
    statuses: list[str] = []
    normalized_steps: list[dict[str, Any]] = []
    for position, step in enumerate(steps):
        if not isinstance(step, Mapping):
            issues.append(_issue(f"evaluation.steps[{position}]", "LIR_DECLARATION_INVALID",
                                 "step must be an object"))
            continue
        step_data = dict(step)
        if not isinstance(step_data.get("id"), str) or not step_data["id"].strip():
            issues.append(_issue(f"evaluation.steps[{position}].id", "LIR_DECLARATION_INVALID",
                                 "step id must be a non-empty string"))
        if not isinstance(step_data.get("index"), int) or isinstance(step_data.get("index"), bool):
            issues.append(_issue(f"evaluation.steps[{position}].index", "LIR_DECLARATION_INVALID",
                                 "step index must be an integer"))
        status = step_data.get("status")
        if status not in ("succeeded", "failed", "skipped"):
            issues.append(_issue(f"evaluation.steps[{position}].status", "LIR_DECLARATION_INVALID",
                                 "step status must be succeeded, failed, or skipped"))
        else:
            statuses.append(status)
        if "language" in step_data and not isinstance(step_data["language"], str):
            issues.append(_issue(f"evaluation.steps[{position}].language", "LIR_DECLARATION_INVALID",
                                 "step language must be a string"))
        if "code" in step_data and step_data["code"] is not None and not isinstance(step_data["code"], str):
            issues.append(_issue(f"evaluation.steps[{position}].code", "LIR_DECLARATION_INVALID",
                                 "step code must be a string or null"))
        if "message" in step_data and step_data["message"] is not None and not isinstance(step_data["message"], str):
            issues.append(_issue(f"evaluation.steps[{position}].message", "LIR_DECLARATION_INVALID",
                                 "step message must be a string or null"))
        normalized_steps.append(step_data)
    if not issues:
        total = summary["total"]
        counts = {
            "succeeded": statuses.count("succeeded"),
            "failed": statuses.count("failed"),
            "skipped": statuses.count("skipped"),
        }
        if total != len(normalized_steps) or any(summary[key] != counts[key] for key in counts):
            issues.append(_issue("evaluation.summary", "LIR_DECLARATION_INVALID",
                                 "summary counts do not match steps"))
        if summary["ok"] != (data["ok"] is True):
            issues.append(_issue("evaluation.summary.ok", "LIR_DECLARATION_INVALID",
                                 "summary.ok must match evaluation ok"))
    if issues:
        return _failure("LIR_DECLARATION_INVALID", issues, format=chosen_format,
                        text=None, lineCount=0, summary=None)
    ordered_steps = sorted(normalized_steps, key=lambda item: item["index"])
    status_word = "OK" if data["ok"] else "FAILED"
    total = summary["total"]
    first_failure_code = data.get("code") if isinstance(data.get("code"), str) else None
    if first_failure_code is None:
        for step in ordered_steps:
            if step["status"] == "failed" and isinstance(step.get("code"), str):
                first_failure_code = step["code"]
                break
    report_summary = {
        "status": "ok" if data["ok"] else "failed",
        "total": total,
        "succeeded": summary["succeeded"],
        "failed": summary["failed"],
        "skipped": summary["skipped"],
        "durationMs": summary["durationMs"],
        "firstFailureCode": first_failure_code,
        "planHash": data.get("planHash") if isinstance(data.get("planHash"), str) else None,
    }
    if chosen_format == "json":
        text = json.dumps(data, ensure_ascii=False, allow_nan=False, sort_keys=True, indent=2) + "\n"
    elif chosen_format == "text":
        lines = [
            "LIR Run Report",
            "==============",
            f"Status: {status_word}",
            f"Steps: {total} total, {summary['succeeded']} succeeded, {summary['failed']} failed, {summary['skipped']} skipped",
            f"Duration: {_format_number(summary['durationMs'])}ms",
            f"Plan: {report_summary['planHash'] or 'n/a'}",
            "",
            "Steps:",
        ]
        for step in ordered_steps:
            parts = [f"{step['index']}. [{step['status'].upper()}] {step['id']}",
                     f"({step.get('language', 'unknown')})"]
            if isinstance(step.get("code"), str) and step["code"]:
                parts.append(f"code={step['code']}")
            if _is_number(step.get("durationMs")):
                parts.append(f"duration={_format_number(step['durationMs'])}ms")
            if step.get("status") == "skipped" and isinstance(step.get("upstreamId"), str):
                parts.append(f"upstream={step['upstreamId']}")
            if isinstance(step.get("message"), str) and step["message"] and step["status"] != "succeeded":
                parts.append(f"- {step['message']}")
            lines.append(" ".join(parts))
        failures = [step for step in ordered_steps if step["status"] == "failed"]
        if failures:
            lines.extend(["", "Failures:"])
            for step in failures:
                detail = f"- [{step['index']}] {step['id']}: {step.get('code') or 'unknown'}"
                if isinstance(step.get("message"), str) and step["message"]:
                    detail += f" - {step['message']}"
                lines.append(detail)
        skipped_steps = [step for step in ordered_steps if step["status"] == "skipped"]
        if skipped_steps:
            lines.extend(["", "Skipped:"])
            for step in skipped_steps:
                lines.append(f"- [{step['index']}] {step['id']}: upstream "
                             f"{step.get('upstreamId', 'unknown')} ({step.get('upstreamStatus', 'unknown')})")
        if data["ok"] and "finalValue" in data:
            lines.extend(["", "Final value:", _canonical_json(data.get("finalValue"))])
        text = "\n".join(lines) + "\n"
    else:
        lines = [
            "# LIR Run Report",
            "",
            f"**Status:** {status_word}",
            "",
            f"- Total: {total}",
            f"- Succeeded: {summary['succeeded']}",
            f"- Failed: {summary['failed']}",
            f"- Skipped: {summary['skipped']}",
            f"- Duration: {_format_number(summary['durationMs'])}ms",
            f"- Plan: {report_summary['planHash'] or 'n/a'}",
            "",
            "| # | Implementation | Language | Status | Code | Duration |",
            "|---|----------------|----------|--------|------|----------|",
        ]
        for step in ordered_steps:
            duration = (f"{_format_number(step['durationMs'])}ms"
                        if _is_number(step.get("durationMs")) else "-")
            lines.append(
                f"| {step['index']} | {_escape_markdown(step['id'])} | "
                f"{_escape_markdown(str(step.get('language', 'unknown')))} | "
                f"{step['status']} | {_escape_markdown(str(step.get('code') or '-'))} | {duration} |"
            )
        failures = [step for step in ordered_steps if step["status"] == "failed"]
        if failures:
            lines.extend(["", "## Failures", ""])
            for step in failures:
                detail = f"- **[{step['index']}] {step['id']}** `{step.get('code') or 'unknown'}`"
                if isinstance(step.get("message"), str) and step["message"]:
                    detail += f": {step['message']}"
                lines.append(detail)
        skipped_steps = [step for step in ordered_steps if step["status"] == "skipped"]
        if skipped_steps:
            lines.extend(["", "## Skipped", ""])
            for step in skipped_steps:
                lines.append(f"- **[{step['index']}] {step['id']}**: upstream "
                             f"`{step.get('upstreamId', 'unknown')}` "
                             f"({step.get('upstreamStatus', 'unknown')})")
        if data["ok"] and "finalValue" in data:
            lines.extend(["", "## Final Value", "", "```json",
                          _canonical_json(data.get("finalValue")), "```"])
        text = "\n".join(lines) + "\n"
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "format": chosen_format,
        "text": text,
        "lineCount": len(text.splitlines()),
        "summary": report_summary,
        "contract": CONTRACT_VERSION,
    }
```

## Tests

### Input

```yaml
declarations:
  - {id: normalize, language: python, entry: src/normalize.py, export: normalize}
  - {id: score, language: typescript, entry: src/score.ts, export: score, inputFrom: normalize}
results:
  normalize: {implementationId: normalize, language: python, adapter: python, ok: true, value: {name: ada lovelace, length: 12, tokens: [ada, lovelace]}, durationMs: 10, exitCode: 0, timedOut: false, aborted: false, outputTruncated: false, stdout: "", stderr: ""}
  score: {implementationId: score, language: typescript, adapter: node, ok: true, value: {score: 122, label: ADA LOVELACE (12), tokenCount: 2}, durationMs: 15, exitCode: 0, timedOut: false, aborted: false, outputTruncated: false, stdout: "", stderr: ""}
```

### Expected

```yaml
plan_order: [normalize, score]
score_input_mode: composed
run_ok: true
run_code: null
final_score: 122
missing_upstream_status: pending
failed_upstream_status: blocked
skipped_step_reason: upstream_failed
timeout_report_code: LIR_TIMEOUT
```

```python
DECLS = [
    {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"},
    {"id": "score", "language": "typescript", "entry": "src/score.ts", "export": "score",
     "inputFrom": "normalize"},
]
NORMALIZED_VALUE = {"name": "ada lovelace", "length": 12, "tokens": ["ada", "lovelace"]}
SCORE_VALUE = {"score": 122, "label": "ADA LOVELACE (12)", "tokenCount": 2}


def _envelope(identifier, language="python", adapter="python", ok=True, value=None,
              code="LIR_INVOKE_FAILED", message="synthetic failure", duration=10,
              exit_code=0, timed_out=False, aborted=False):
    envelope = {
        "implementationId": identifier,
        "language": language,
        "adapter": adapter,
        "stdout": "",
        "stderr": "",
        "durationMs": duration,
        "exitCode": exit_code,
        "timedOut": timed_out,
        "aborted": aborted,
        "outputTruncated": False,
        "ok": ok,
    }
    if ok:
        envelope["value"] = value
    else:
        envelope["error"] = {"code": code, "message": message}
    return envelope


def _good_results():
    return {
        "normalize": _envelope("normalize", "python", "python", True, NORMALIZED_VALUE, duration=10),
        "score": _envelope("score", "typescript", "node", True, SCORE_VALUE, duration=15),
    }


def test_plan_invocations_order_hash_and_errors():
    plan = plan_invocations(DECLS, "/workspace/interop")
    assert plan["ok"] is True, plan["errors"]
    assert plan["order"] == ["normalize", "score"] and plan["count"] == 2
    first, second = plan["steps"]
    assert first["index"] == 1 and first["id"] == "normalize" and first["inputMode"] == "system_inputs"
    assert first["adapter"] == "python" and first["export"] == "normalize"
    assert first["entry"] == "src/normalize.py" and first["resolvedEntry"] == "/workspace/interop/src/normalize.py"
    assert first["payloadKeys"] == ["inputs"] and first["dependsOn"] == []
    assert second["index"] == 2 and second["inputMode"] == "composed"
    assert second["adapter"] == "node" and second["dependsOn"] == ["normalize"]
    assert second["payloadKeys"] == ["inputs", "upstream"]
    assert second["timeoutMs"] is None and second["permissions"] == [] and second["env"] == []
    assert len(plan["planHash"]) == 64
    assert plan_invocations(DECLS, "/workspace/interop")["planHash"] == plan["planHash"]
    assert plan_invocations(DECLS, "/other")["planHash"] != plan["planHash"]
    empty = plan_invocations([])
    assert empty["ok"] is True and empty["steps"] == [] and empty["planHash"] == _sha256("[]")

    defaulted = plan_invocations(
        [{"id": "a", "language": "ts", "entry": "src/a.ts", "permissions": ["process:spawn", " "],
          "env": ["LANG"], "timeoutMs": 2500.9, "description": "  demo  "}], "/repo")
    assert defaulted["ok"] is True
    step = defaulted["steps"][0]
    assert step["language"] == "typescript" and step["export"] == "default"
    assert step["permissions"] == ["process:spawn"] and step["env"] == ["LANG"]
    assert step["timeoutMs"] == 2500 and step["description"] == "demo"

    error_cases = [
        ("not a list", "LIR_DECLARATION_INVALID"),
        ([{"id": "a", "language": "python", "entry": "src/a.py"},
          {"id": "a", "language": "python", "entry": "src/b.py"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "b", "language": "python", "entry": "src/b.py", "inputFrom": "later"},
          {"id": "later", "language": "python", "entry": "src/later.py"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "inputFrom": "missing"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "inputFrom": "x"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "../secret.py"}], "LIR_PATH_ESCAPE"),
        ([{"id": "x", "language": "python", "entry": "."}], "LIR_PATH_ESCAPE"),
        ([{"id": "x", "language": "python", "entry": "/etc/passwd"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "rust", "entry": "src/x.py"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "unknown": 1}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "export": "bad-name"}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "env": ["BAD-NAME"]}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "timeoutMs": 0}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py", "timeoutMs": True}], "LIR_DECLARATION_INVALID"),
        ([{"id": "x", "language": "python", "entry": "src/x.py"}, "not an object"], "LIR_DECLARATION_INVALID"),
    ]
    for declarations, expected in error_cases:
        report = plan_invocations(declarations)
        assert report["ok"] is False and report["code"] == expected, (declarations, report)
        assert report["steps"] == [] and report["planHash"] is None and report["errors"]
    assert plan_invocations(DECLS, "")["code"] == "LIR_DECLARATION_INVALID"
    json.dumps(plan, allow_nan=False)


def test_resolve_upstream_states_and_target():
    empty = resolve_upstream(DECLS, {})
    assert empty["ok"] is True and empty["code"] is None
    assert empty["ready"] == ["normalize"] and empty["pending"] == ["score"]
    assert empty["blocked"] == [] and empty["invalid"] == [] and empty["complete"] is False
    resolutions = {item["id"]: item for item in empty["resolutions"]}
    assert resolutions["normalize"]["status"] == "ready" and resolutions["normalize"]["payloadKeys"] == ["inputs"]
    assert resolutions["score"]["status"] == "pending"
    assert resolutions["score"]["reason"] == "upstream_result_missing"
    assert resolutions["score"]["upstreamStatus"] == "missing"

    good = resolve_upstream(DECLS, _good_results())
    assert good["ok"] is True and good["complete"] is True and good["ready"] == ["normalize", "score"]
    by_id = {item["id"]: item for item in good["resolutions"]}
    assert by_id["score"]["status"] == "ready"
    assert by_id["score"]["upstream"] == NORMALIZED_VALUE
    null_value = dict(_good_results(), normalize=_envelope("normalize", value=None))
    null_report = resolve_upstream(DECLS, null_value)
    assert null_report["ok"] is True
    assert {item["id"]: item for item in null_report["resolutions"]}["score"]["upstream"] is None

    failed = resolve_upstream(
        DECLS, {"normalize": _envelope("normalize", ok=False, code="LIR_TIMEOUT", message="late",
                                       duration=100, exit_code=None, timed_out=True)})
    assert failed["ok"] is False and failed["code"] == "LIR_TIMEOUT"
    assert failed["blocked"] == ["score"] and failed["pending"] == [] and failed["complete"] is False
    blocked = {item["id"]: item for item in failed["resolutions"]}["score"]
    assert blocked["status"] == "blocked" and blocked["upstreamCode"] == "LIR_TIMEOUT"
    assert blocked["reason"] == "upstream_failed" and failed["errors"]

    invalid_missing_value = {"normalize": {key: value for key, value in
                                           _envelope("normalize", value=NORMALIZED_VALUE).items()
                                           if key != "value"}}
    invalid = resolve_upstream(DECLS, invalid_missing_value)
    assert invalid["ok"] is False and invalid["code"] == "LIR_RESULT_INVALID"
    assert invalid["invalid"] == ["score"] and invalid["blocked"] == []
    invalid_entry = {item["id"]: item for item in invalid["resolutions"]}["score"]
    assert invalid_entry["status"] == "invalid" and invalid_entry["envelopeErrors"]

    malformed = resolve_upstream(DECLS, {"normalize": "not an envelope"})
    assert malformed["code"] == "LIR_PROTOCOL" and malformed["invalid"] == ["score"]

    only_score = resolve_upstream(DECLS, _good_results(), target_id="score")
    assert only_score["ok"] is True and len(only_score["resolutions"]) == 1
    assert only_score["resolutions"][0]["id"] == "score"
    assert only_score["resolutions"][0]["status"] == "ready"
    assert resolve_upstream(DECLS, {}, target_id="unknown")["code"] == "LIR_DECLARATION_INVALID"
    assert resolve_upstream(DECLS, [])["code"] == "LIR_INPUT_INVALID"
    assert resolve_upstream("bad", {})["code"] == "LIR_DECLARATION_INVALID"
    json.dumps(good, allow_nan=False)


def test_evaluate_run_success_failure_skip_policy():
    report = evaluate_run(DECLS, _good_results(), project_root="/workspace/interop")
    assert report["ok"] is True and report["code"] is None, report["errors"]
    assert report["finalValue"] == SCORE_VALUE
    assert report["values"] == {"normalize": NORMALIZED_VALUE, "score": SCORE_VALUE}
    assert report["failures"] == [] and report["skipped"] == [] and report["errors"] == []
    summary = report["summary"]
    assert summary["total"] == 2 and summary["succeeded"] == 2
    assert summary["failed"] == 0 and summary["skipped"] == 0
    assert summary["durationMs"] == 25 and summary["ok"] is True
    assert summary["errorCodes"] == [] and summary["firstFailure"] is None
    entries = report["steps"]
    assert [entry["status"] for entry in entries] == ["succeeded", "succeeded"]
    assert entries[0]["timeoutMs"] == 30_000 and entries[0]["policyAllowed"] is True
    assert entries[0]["phase"] == "complete" and entries[1]["value"] == SCORE_VALUE
    assert report["policy"]["defaultTimeoutMs"] == 30_000

    failed_upstream = dict(_good_results(), normalize=_envelope(
        "normalize", ok=False, code="LIR_TIMEOUT", message="late", duration=100,
        exit_code=None, timed_out=True))
    failed = evaluate_run(DECLS, failed_upstream)
    assert failed["ok"] is False and failed["code"] == "LIR_TIMEOUT"
    assert failed["finalValue"] is None and failed["values"] == {}
    assert failed["failures"][0]["id"] == "normalize"
    assert failed["failures"][0]["code"] == "LIR_TIMEOUT"
    assert failed["failures"][0]["phase"] == "complete"
    assert failed["skipped"] == [{"index": 2, "id": "score", "upstreamId": "normalize",
                                  "upstreamStatus": "failed", "upstreamCode": "LIR_TIMEOUT"}]
    assert failed["steps"][1]["status"] == "skipped"
    assert failed["steps"][1]["reason"] == "upstream_failed"
    assert failed["steps"][1]["ignoredResult"] is True
    assert failed["summary"]["failed"] == 1 and failed["summary"]["skipped"] == 1
    assert failed["summary"]["errorCodes"] == ["LIR_TIMEOUT"]
    assert failed["summary"]["firstFailure"]["id"] == "normalize"
    assert failed["summary"]["durationMs"] == 100

    missing_score = evaluate_run(DECLS, {"normalize": _good_results()["normalize"]})
    assert missing_score["ok"] is False and missing_score["code"] == "LIR_INVOKE_FAILED"
    assert missing_score["failures"][0]["phase"] == "result"

    malformed = evaluate_run(DECLS, {"normalize": _good_results()["normalize"], "score": {"ok": True}})
    assert malformed["code"] == "LIR_PROTOCOL"
    assert malformed["steps"][1]["envelopeErrors"]
    wrong_id = dict(_good_results(), score=_envelope("other", "typescript", "node", True, SCORE_VALUE))
    assert evaluate_run(DECLS, wrong_id)["code"] == "LIR_RESULT_INVALID"
    wrong_adapter = dict(_good_results(), score=_envelope("score", "typescript", "python", True, SCORE_VALUE))
    assert evaluate_run(DECLS, wrong_adapter)["code"] == "LIR_RESULT_INVALID"
    bad_value = dict(_good_results(), score=_envelope("score", "typescript", "node", True, 2**63))
    assert evaluate_run(DECLS, bad_value)["code"] == "LIR_RESULT_INVALID"

    second_failed = evaluate_run(DECLS, dict(_good_results(), score=_envelope(
        "score", "typescript", "node", ok=False, code="LIR_INVOKE_FAILED", message="bad score", duration=7)))
    assert second_failed["ok"] is False and second_failed["code"] == "LIR_INVOKE_FAILED"
    assert second_failed["summary"]["succeeded"] == 1 and second_failed["summary"]["failed"] == 1
    assert second_failed["steps"][0]["status"] == "succeeded"
    assert second_failed["steps"][1]["message"] == "bad score"
    assert second_failed["finalValue"] is None

    policy_denied = evaluate_run(DECLS, _good_results(), {"allowedImplementations": ["score"]})
    assert policy_denied["ok"] is False and policy_denied["code"] == "LIR_IMPLEMENTATION_NOT_ALLOWED"
    assert policy_denied["failures"][0]["id"] == "normalize"
    assert policy_denied["failures"][0]["phase"] == "policy"
    assert policy_denied["steps"][0]["policyAllowed"] is False
    assert policy_denied["steps"][1]["status"] == "skipped"
    assert policy_denied["summary"]["failed"] == 1 and policy_denied["summary"]["skipped"] == 1
    env_denied = evaluate_run(
        [{"id": "a", "language": "python", "entry": "a.py", "env": ["SECRET"]}],
        {"a": _envelope("a")}, {"allowEnvironment": ["LANG"]})
    assert env_denied["code"] == "LIR_PERMISSION_DENIED"
    spawn_denied = evaluate_run(DECLS, _good_results(), {"grantedPermissions": []})
    assert spawn_denied["code"] == "LIR_PERMISSION_DENIED"
    clamped = evaluate_run(
        [{"id": "a", "language": "python", "entry": "a.py", "timeoutMs": 999999}],
        {"a": _envelope("a")})
    assert clamped["steps"][0]["timeoutMs"] == 300_000

    empty = evaluate_run([], {})
    assert empty["ok"] is True and empty["summary"]["total"] == 0 and empty["finalValue"] is None
    for declarations, results, expected in [
        (DECLS, [], "LIR_INPUT_INVALID"),
        (DECLS, _good_results(), "LIR_DECLARATION_INVALID"),
        ("bad", {}, "LIR_DECLARATION_INVALID"),
    ]:
        policy_arg = {"unknown": 1} if expected == "LIR_DECLARATION_INVALID" and results == _good_results() else None
        result = evaluate_run(declarations, results, policy_arg)
        assert result["ok"] is False and result["code"] == expected, (declarations, results, result)
    invalid_policy = evaluate_run(DECLS, _good_results(), {"maxTimeoutMs": 0})
    assert invalid_policy["code"] == "LIR_DECLARATION_INVALID" and invalid_policy["policy"] is None
    json.dumps(report, allow_nan=False)


def test_render_report_formats_and_validation():
    evaluation = evaluate_run(DECLS, _good_results(), project_root="/workspace/interop")
    text_report = render_report(evaluation)
    assert text_report["ok"] is True and text_report["format"] == "text"
    text = text_report["text"]
    assert "LIR Run Report" in text and "Status: OK" in text
    assert "2 total, 2 succeeded, 0 failed, 0 skipped" in text
    assert "1. [SUCCEEDED] normalize (python)" in text
    assert "2. [SUCCEEDED] score (typescript)" in text
    assert "Final value:" in text and '"score":122' in text
    assert text_report["summary"]["status"] == "ok" and text_report["summary"]["total"] == 2
    assert text_report["lineCount"] == len(text.splitlines())
    assert render_report(evaluation, "text")["text"] == text

    json_report = render_report(evaluation, "JSON")
    assert json_report["ok"] is True and json_report["format"] == "json"
    parsed = json.loads(json_report["text"])
    assert parsed["ok"] is True and parsed["finalValue"] == SCORE_VALUE
    assert json_report["summary"]["status"] == "ok"
    assert json_report["lineCount"] == len(json_report["text"].splitlines())

    markdown = render_report(evaluation, "markdown")
    assert markdown["ok"] is True and markdown["format"] == "markdown"
    assert markdown["text"].startswith("# LIR Run Report")
    assert "**Status:** OK" in markdown["text"]
    assert "| 1 | normalize | python | succeeded | - | 10ms |" in markdown["text"]
    assert "## Final Value" in markdown["text"]

    failed = evaluate_run(DECLS, dict(_good_results(), normalize=_envelope(
        "normalize", ok=False, code="LIR_TIMEOUT", message="late", duration=30000,
        exit_code=None, timed_out=True)))
    failed_text = render_report(failed, "text")["text"]
    assert "Status: FAILED" in failed_text and "1 failed, 1 skipped" in failed_text
    assert "Failures:" in failed_text and "LIR_TIMEOUT" in failed_text
    assert "Skipped:" in failed_text and "upstream normalize" in failed_text
    assert "Final value:" not in failed_text
    failed_md = render_report(failed, "markdown")["text"]
    assert "## Failures" in failed_md and "## Skipped" in failed_md
    assert render_report(failed, "json")["summary"]["firstFailureCode"] == "LIR_TIMEOUT"

    null_value_eval = evaluate_run(DECLS, dict(_good_results(), score=_envelope(
        "score", "typescript", "node", True, None)))
    assert null_value_eval["ok"] is True and null_value_eval["finalValue"] is None
    null_text = render_report(null_value_eval, "text")["text"]
    assert "Final value:\nnull" in null_text

    for bad_format in ("html", "", None, 7):
        report = render_report(evaluation, bad_format)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID"
        assert report["text"] is None and report["summary"] is None
    invalid_evaluations = [
        None, [], "report", {"ok": True},
        {"ok": "yes", "steps": [], "summary": {"total": 0, "succeeded": 0, "failed": 0,
                                               "skipped": 0, "durationMs": 0, "ok": True}},
        {"ok": True, "steps": [], "summary": {"total": 1, "succeeded": 0, "failed": 0,
                                               "skipped": 0, "durationMs": 0, "ok": True}},
        {"ok": True, "steps": [{"index": 1, "id": "a", "status": "succeeded"}],
         "summary": {"total": 1, "succeeded": 1, "failed": 0, "skipped": 0,
                     "durationMs": 0, "ok": False}},
        {"ok": True, "steps": [{"index": 1, "id": "a", "status": "unknown"}],
         "summary": {"total": 1, "succeeded": 1, "failed": 0, "skipped": 0,
                     "durationMs": 0, "ok": True}},
        {"ok": True, "steps": [{"index": True, "id": "a", "status": "succeeded"}],
         "summary": {"total": 1, "succeeded": 1, "failed": 0, "skipped": 0,
                     "durationMs": 0, "ok": True}},
        {"ok": True, "steps": [{"index": 1, "id": "", "status": "succeeded"}],
         "summary": {"total": 1, "succeeded": 1, "failed": 0, "skipped": 0,
                     "durationMs": 0, "ok": True}},
    ]
    for bad_evaluation in invalid_evaluations:
        report = render_report(bad_evaluation)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", bad_evaluation
        assert report["text"] is None and report["errors"]
    circular: list = []
    circular.append(circular)
    cyclic_eval = {"ok": True, "steps": [], "summary": {
        "total": 0, "succeeded": 0, "failed": 0, "skipped": 0,
        "durationMs": 0, "ok": True}, "extra": circular}
    assert render_report(cyclic_eval)["code"] == "LIR_DECLARATION_INVALID"


_LIR_TESTS = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
for _lir_test in _LIR_TESTS:
    _lir_test()
print(f"PASS: {len(_LIR_TESTS)} dispatcher tests")
```

## Examples

### Example 1: Plan and Evaluate the Demo Composition

```python
declarations = [
    {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"},
    {"id": "score", "language": "typescript", "entry": "src/score.ts", "export": "score",
     "inputFrom": "normalize"},
]
plan = plan_invocations(declarations, "/workspace/interop")
print("order:", plan["order"], "plan hash:", plan["planHash"][:12])
results = {
    "normalize": {
        "implementationId": "normalize", "language": "python", "adapter": "python",
        "stdout": "", "stderr": "", "durationMs": 10, "exitCode": 0,
        "timedOut": False, "aborted": False, "outputTruncated": False,
        "ok": True, "value": {"name": "ada lovelace", "length": 12, "tokens": ["ada", "lovelace"]},
    },
    "score": {
        "implementationId": "score", "language": "typescript", "adapter": "node",
        "stdout": "", "stderr": "", "durationMs": 15, "exitCode": 0,
        "timedOut": False, "aborted": False, "outputTruncated": False,
        "ok": True, "value": {"score": 122, "label": "ADA LOVELACE (12)", "tokenCount": 2},
    },
}
evaluation = evaluate_run(declarations, results, project_root="/workspace/interop")
assert evaluation["ok"] is True
print("status:", evaluation["summary"]["ok"], "final score:", evaluation["finalValue"]["score"])
print(render_report(evaluation)["text"])
# order: ['normalize', 'score'] plan hash: d393534ac441
# status: True final score: 122
# LIR Run Report ... Status: OK ...
```

### Example 2: Report a Failed Run with a Skipped Dependent

```python
declarations = [
    {"id": "normalize", "language": "python", "entry": "src/normalize.py", "export": "normalize"},
    {"id": "score", "language": "typescript", "entry": "src/score.ts", "export": "score",
     "inputFrom": "normalize"},
]
failed_results = {
    "normalize": {
        "implementationId": "normalize", "language": "python", "adapter": "python",
        "stdout": "", "stderr": "", "durationMs": 30000, "exitCode": None,
        "timedOut": True, "aborted": False, "outputTruncated": False,
        "ok": False, "error": {"code": "LIR_TIMEOUT", "message": "timed out"},
    },
}
failed_evaluation = evaluate_run(declarations, failed_results)
assert failed_evaluation["ok"] is False
assert failed_evaluation["code"] == "LIR_TIMEOUT"
assert failed_evaluation["steps"][1]["status"] == "skipped"
print(render_report(failed_evaluation, "markdown")["text"])
# # LIR Run Report ... **Status:** FAILED ... ## Failures ... ## Skipped ...
```

## Conformance

A dispatcher conforms when declarations are validated with the manifest rules,
`inputFrom` always refers to an earlier step, plan hashes are deterministic,
policy is applied before result interpretation, skipped dependents are
reported when upstream fails, malformed result envelopes never become
success, and reports are byte-identical for identical inputs. A run consumer
conforms when it uses `evaluate_run` as the authority for run status instead
of inferring success from the presence of result entries, and renders outputs
only through `render_report` or an equivalent deterministic formatter.

## Failure Modes

- `LIR_DECLARATION_INVALID`: invalid declarations, duplicates, forward or
  unknown `inputFrom`, malformed policy overrides or options, unknown target,
  unknown report format, or inconsistent evaluation structure.
- `LIR_PATH_ESCAPE`: declaration entry escapes or equals the project root.
- `LIR_LANGUAGE_NOT_ALLOWED` / `LIR_IMPLEMENTATION_NOT_ALLOWED` /
  `LIR_PERMISSION_DENIED`: policy denials fail the step at policy phase and
  skip dependents.
- `LIR_INPUT_INVALID`: results is not a JSON object mapping ids to envelopes.
- `LIR_INVOKE_FAILED`: missing result for a non-skipped step, or a valid
  failure envelope carrying that code.
- `LIR_PROTOCOL` / `LIR_RESULT_INVALID`: malformed result envelope, missing
  required metadata, invalid identity pairing, or non-JSON result value.
- Upstream invocation codes: a valid failed upstream envelope preserves its
  code (for example `LIR_TIMEOUT`, `LIR_EXIT`, `LIR_INVOKE_FAILED`) as the
  run code and as the skip cause for dependents.

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Build execution plan | `plan_invocations(declarations, project_root)` | Ordered steps, order, deterministic planHash |
| Resolve upstream readiness | `resolve_upstream(declarations, results, target_id)` | Per-step ready, pending, blocked, or invalid |
| Evaluate full run | `evaluate_run(declarations, results, policy, project_root)` | Run status, step statuses, values, summary |
| Render operator report | `render_report(evaluation, "text" or "json" or "markdown")` | Deterministic report text and summary |
| Validate this module | `mam validate modules/dispatcher.mam` | Zero errors, warnings, and infos |
| Run the demo | `mam run system.mam --inputs "@input.json" --format json` | `score: 122` |

## Related Modules

- [Interop Contracts](./contracts.mam) - shared envelope validation and failure classification.
- [LIR Runtime Contract](./runtime-contract.mam) - runtime profiles, probes, compatibility.
- [LIR Adapter Contract](./adapter-contract.mam) - declarations, payloads, protocol parsing, errors.
- [LIR Security Policy Contract](./policy-contract.mam) - policy checks, paths, environment, audit.
- [Interop Demo](../README.md) - operator overview and commands.

## References

- [Interop README](../README.md)
- [Interop system](../system.mam)
- [LIR registry and dispatcher](../../../../runtime/src/lir/registry.ts)
- [LIR types](../../../../runtime/src/lir/types.ts)
- [Python adapter](../../../../runtime/src/lir/adapters/python.ts)
- [Node adapter](../../../../runtime/src/lir/adapters/node.ts)
- [MAM LIR plan](../../../../plan-doc/Mam-LIR.md)
