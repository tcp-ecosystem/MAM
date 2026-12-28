---
# MAM Metadata
id: interop-policy-contract
name: LIR Security Policy Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  Security policy contract for the Language Interoperability Runtime:
  evaluates language, allowlist, permission, environment, and timeout policy;
  validates project-relative entry paths; filters child environments; and
  produces deterministic auditable invocation records.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interop
  - lir
  - security

dependencies: []

capabilities:
  - evaluate_policy
  - validate_entry_path
  - filter_environment
  - audit_record

permissions:
  filesystem:
    - read
---

# LIR Security Policy Contract

LIR starts local subprocesses on behalf of declarations written in MAM
frontmatter. Before any process starts, policy decides whether the language,
implementation, permissions, environment names, path, and limits are
acceptable. This contract makes those decisions explicit, deterministic, and
auditable.

## Purpose

Define and implement the policy, path, environment, and audit boundaries of
the Interop Demo. The reference code mirrors the registry's check order,
default policy values, path containment rules, environment allowlisting, and
invocation record shape, while remaining completely offline and free of
subprocess, network, clock, or filesystem side effects.

A subprocess is not a sandbox. Policy here provides honest containment:
explicit allowlists, filtered environment, pinned working directory,
project-relative entries, timeouts, output caps, and a record for every
invocation including preflight failures. Strong isolation for untrusted code
must come from the operating system or a dedicated sandbox.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| declaration | object | Yes | Implementation declaration with id, language, entry, and optional permissions, env, timeoutMs |
| policy | object | No | Partial policy overrides merged over safe defaults |
| options | object | No | Invocation options; supports optional `timeoutMs` |
| entry | string | Yes | Candidate project-relative entry path |
| project_root | string | Yes | Absolute project root for path containment |
| cwd | string | No | Optional absolute working directory, must remain inside root |
| exists | boolean | No | Caller-supplied existence metadata for the entry |
| is_file | boolean | No | Caller-supplied regular-file metadata for the entry |
| real_entry | string | No | Caller-supplied real path after symlink resolution |
| source_env | object | Yes | Source environment mapping supplied by the caller |
| allow | list | No | Environment allowlist; defaults to the safe LIR allowlist |
| extra | list | No | Additional explicitly allowed environment names |
| result | object | Yes | Invocation result envelope to record |
| timestamp | string | Yes | ISO-8601 UTC timestamp supplied by the caller |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when policy allows, path validates, filtering succeeds, or record is built |
| code | string or null | First `LIR_*` diagnostic code when not successful |
| errors | list | Structured diagnostics `{field, code, message}` |
| checks | list | Ordered policy or path checks with `name`, `ok`, `code`, `message` |
| effective | object | Effective timeout, output cap, adapter, permissions, and environment metadata |
| resolved | object | Normalized entry, relative path, root, cwd, and optional real path |
| env | object | Filtered environment mapping containing only allowed string values |
| record | object | Auditable LIR invocation record with exact runtime fields |
| recordHash | string | SHA-256 hex digest of canonical record JSON |
| policyDecision | object or null | Optional policy summary when policy was supplied to `audit_record` |

## Capabilities

### evaluate_policy

Evaluate one declaration against the policy in the registry's exact order:
allowed language (`LIR_LANGUAGE_NOT_ALLOWED`), implementation allowlist
(`LIR_IMPLEMENTATION_NOT_ALLOWED`), `process:spawn` grant, each requested
implementation permission, each requested environment variable name, and
finally timeout resolution clamped between 1 ms and the policy maximum.
Returns ordered checks, the first denial with a structured diagnostic, and
the effective timeout and output cap metadata on success.

### validate_entry_path

Validate a project-relative entry path without touching the filesystem.
Rejects absolute POSIX and Windows paths as declaration errors, rejects NUL
bytes, normalizes separators and traversal, rejects entries equal to or
escaping the root with `LIR_PATH_ESCAPE`, validates optional absolute cwd
containment, applies caller-supplied `exists` and `is_file` metadata with
`LIR_ENTRY_MISSING` and `LIR_ENTRY_NOT_FILE`, and checks a caller-supplied
`real_entry` for symlink escape using `real_project_root` when provided.

### filter_environment

Copy only explicitly allowed environment variable names from a caller-supplied
mapping. Values that are absent or not strings are skipped without copying
their contents; non-allowlisted secrets remain in the parent environment.
Names are processed in sorted order for deterministic output, and sensitive
names that are explicitly allowlisted are still copied (policy owns authority)
but are flagged in `sensitiveAllowed` and warnings.

### audit_record

Build the exact `LirInvocationRecord` fields for success or failure:
timestamp, implementation id, language, resolved entry when resolvable,
adapter, ok flag, optional failure code, duration, exit code, and timeout
state. Validates the timestamp and result envelope, rejects non-JSON success
values, hashes canonical record JSON with SHA-256, and attaches an optional
policy decision summary. Records are created for preflight failures too.

## Guarantees

- Default policy matches `DEFAULT_LIR_POLICY`: all three languages allowed,
  empty implementation allowlist meaning all, `process:spawn` granted, the
  fixed safe environment allowlist, 30000 ms default timeout, 300000 ms
  maximum timeout, and 1048576-byte output cap.
- Policy check order matches the registry; the first denial returns its
  dedicated code and does not proceed to later checks.
- A declaration never receives permissions or environment names that policy
  does not grant, even when the declaration requests them explicitly.
- Path checks are purely syntactic unless caller metadata is provided; the
  result clearly reports when existence or file-type checks were skipped.
- Absolute entries are `LIR_DECLARATION_INVALID` at the declaration stage;
  traversal and symlink escapes are `LIR_PATH_ESCAPE`.
- Environment filtering never copies values of non-allowlisted variables and
  never puts environment values into diagnostics.
- Audit record field names and optional failure code semantics match the
  public `LirInvocationRecord` type.
- Timestamps are validated with the standard library and never read from the
  wall clock; callers inject time to keep tests deterministic.
- Every output is JSON-compatible and hash input is canonical sorted-key
  compact JSON.
- No subprocess, network, filesystem access, or environment read occurs in
  the reference implementation.

## Compatibility Window

- Contract version `2.0.0` matches the default policy constants and check
  order in `runtime/src/lir/registry.ts` and `types.ts`.
- Policy override keys accepted are exactly `allowedLanguages`,
  `allowedImplementations`, `grantedPermissions`, `allowEnvironment`,
  `defaultTimeoutMs`, `maxTimeoutMs`, and `maxOutputBytes`. Arrays replace the
  default array; numeric limits replace default numbers.
- Path handling normalizes both `/` and `\\` separators to POSIX form for
  deterministic cross-platform decisions. Runtime real-path checks still run
  on the host filesystem before process start.
- Timestamps accept ISO-8601 UTC strings with optional fractional seconds
  from 1 to 9 digits and a trailing `Z`.
- Audit records use the fields `timestamp`, `implementationId`, `language`,
  `entry`, `adapter`, `ok`, optional `code`, `durationMs`, `exitCode`, and
  `timedOut`.

## Breaking Change Policy

- Changing default policy values, denial precedence, path escape semantics,
  or record fields requires a new major version.
- Adding a policy override key or structured warning is a minor change;
  unknown policy keys continue to be rejected.
- Removing a check or accepting a previously denied declaration is a
  breaking change that must update the Compatibility Window and Tests.
- Record hash algorithm changes require a new major version because audit
  consumers may compare digests across releases.

## Rules

- Policy is evaluated before path resolution and process start in the
  registry; this contract preserves that order for dispositions.
- The implementation allowlist is active only when non-empty; an empty list
  allows every implementation id.
- `process:spawn` must be granted for any host-language invocation; removing
  it denies all declarations with `LIR_PERMISSION_DENIED`.
- Declaration permissions and env names must each be present in the policy
  grants; missing entries deny the declaration instead of being dropped.
- Timeout resolution uses options timeout, then declaration timeout, then
  policy default; non-finite or non-numeric option values fall back to the
  default and are flagged. The result is clamped to `[1, maxTimeoutMs]`.
- `maxOutputBytes` is reported as metadata and enforced by the process
  collector in the runtime, not by this pure contract.
- Path resolution rejects absolute entries before containment; `.` and root
  equality are path escapes because an entry must name a file inside the
  project.
- Existence checks use caller metadata only; omitting metadata skips those
  checks rather than pretending to inspect disk.
- Environment allowlist defaults to the safe policy list only when `allow` is
  omitted; passing an explicit empty list copies nothing.
- Sensitive allowlist names are flagged but not blocked because the policy
  allowlist is the explicit authorization point; secrets never appear in
  diagnostics.
- Audit result validation requires `ok`, `durationMs`, `exitCode`, and
  `timedOut`; failures require a known error code and non-empty message;
  successes require a JSON-compatible value.
- Unknown fields in policy overrides and invalid policy value types fail with
  `LIR_DECLARATION_INVALID`.

## Default Policy

| Field | Default | Meaning |
|-------|---------|---------|
| allowedLanguages | python, javascript, typescript | Languages with a first-party adapter |
| allowedImplementations | empty | Empty means every implementation id is allowed |
| grantedPermissions | process:spawn | Required permission for host execution |
| allowEnvironment | PATH, Path, PATHEXT, SYSTEMROOT, SystemRoot, WINDIR, TEMP, TMP, HOME, USERPROFILE, APPDATA, LOCALAPPDATA, LANG, LC_ALL, TZ | Safe parent variables copied to children |
| defaultTimeoutMs | 30000 | Timeout when neither options nor declaration sets one |
| maxTimeoutMs | 300000 | Upper bound for any invocation timeout |
| maxOutputBytes | 1048576 | Per-stream output byte cap |

## Workflow

```mermaid
flowchart TD
    A[declaration and policy overrides] --> B[evaluate_policy]
    B --> C{language allowed}
    C -->|no| D[LIR_LANGUAGE_NOT_ALLOWED]
    C -->|yes| E{implementation allowlisted or list empty}
    E -->|no| F[LIR_IMPLEMENTATION_NOT_ALLOWED]
    E -->|yes| G{process:spawn granted}
    G -->|no| H[LIR_PERMISSION_DENIED]
    G -->|yes| I{requested permissions granted}
    I -->|no| J[LIR_PERMISSION_DENIED]
    I -->|yes| K{requested env names allowed}
    K -->|no| L[LIR_PERMISSION_DENIED]
    K -->|yes| M[clamp timeout and report effective policy]
    N[entry and root] --> O[validate_entry_path]
    O --> P{relative and contained}
    P -->|no| Q[LIR_DECLARATION_INVALID or LIR_PATH_ESCAPE]
    P -->|yes| R{existence and file type metadata}
    R -->|missing| S[LIR_ENTRY_MISSING]
    R -->|not file| T[LIR_ENTRY_NOT_FILE]
    R -->|ok| U{real path contained}
    U -->|no| V[LIR_PATH_ESCAPE]
    U -->|yes| W[validated path]
    X[source environment and allowlist] --> Y[filter_environment]
    Y --> Z[filtered env plus skipped names]
    AA[declaration result timestamp] --> AB[audit_record]
    AB --> AC[record plus SHA-256 hash]
```

## Python

Two consecutive Python fences define constants, helpers, and the policy
dataclass, then the four capability functions. Fences execute in document
order.

```python
"""Pure security policy contract reference for the MAM Language Interoperability Runtime."""

from __future__ import annotations

import hashlib
import json
import math
import posixpath
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Mapping

CONTRACT_VERSION = "2.0.0"
MAX_SAFE_INTEGER = 9_007_199_254_740_991
SUPPORTED_LANGUAGES = ("python", "javascript", "typescript")
LANGUAGE_ALIASES = {
    "py": "python", "python": "python", "python3": "python",
    "js": "javascript", "javascript": "javascript", "node": "javascript",
    "ts": "typescript", "typescript": "typescript",
}
ADAPTERS = {"python": "python", "javascript": "node", "typescript": "node"}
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
ENV_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
ABSOLUTE_PATH_RE = re.compile(r"^(?:/|[A-Za-z]:)")
TIMESTAMP_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$")
SENSITIVE_TOKENS = (
    "SECRET", "TOKEN", "PASSWORD", "PASSWD", "API_KEY", "APIKEY",
    "PRIVATE_KEY", "CREDENTIAL", "COOKIE",
)
ERROR_CODES = (
    "LIR_DECLARATION_INVALID", "LIR_ADAPTER_MISSING", "LIR_LANGUAGE_NOT_ALLOWED",
    "LIR_IMPLEMENTATION_NOT_ALLOWED", "LIR_PERMISSION_DENIED", "LIR_ENTRY_MISSING",
    "LIR_ENTRY_NOT_FILE", "LIR_PATH_ESCAPE", "LIR_RUNTIME_MISSING",
    "LIR_INPUT_INVALID", "LIR_TIMEOUT", "LIR_ABORTED", "LIR_OUTPUT_LIMIT",
    "LIR_EXIT", "LIR_PROTOCOL", "LIR_RESULT_INVALID", "LIR_INVOKE_FAILED",
)


@dataclass(frozen=True)
class PolicyConfig:
    """Normalized policy configuration with safe defaults applied."""

    allowed_languages: tuple[str, ...]
    allowed_implementations: tuple[str, ...]
    granted_permissions: tuple[str, ...]
    allow_environment: tuple[str, ...]
    default_timeout_ms: int | float
    max_timeout_ms: int | float
    max_output_bytes: int

    def to_envelope(self) -> dict[str, Any]:
        """Return a JSON-compatible policy representation."""
        return {
            "allowedLanguages": list(self.allowed_languages),
            "allowedImplementations": list(self.allowed_implementations),
            "grantedPermissions": list(self.granted_permissions),
            "allowEnvironment": list(self.allow_environment),
            "defaultTimeoutMs": self.default_timeout_ms,
            "maxTimeoutMs": self.max_timeout_ms,
            "maxOutputBytes": self.max_output_bytes,
        }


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


def _failure(code: str, issues: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
    """Build a capability failure envelope."""
    envelope: dict[str, Any] = {"ok": False, "code": code, "errors": issues, "contract": CONTRACT_VERSION}
    envelope.update(extra)
    return envelope


def _is_absolute(path: str) -> bool:
    """Return True for POSIX, Windows drive, or UNC absolute paths."""
    return bool(ABSOLUTE_PATH_RE.match(path.replace("\\", "/")))


def _normalize_path(path: str) -> str:
    """Normalize separators and traversal into POSIX form."""
    return posixpath.normpath(path.strip().replace("\\", "/"))


def _normalize_policy(overrides: Any) -> tuple[PolicyConfig | None, list[dict[str, str]]]:
    """Merge policy overrides over safe defaults and validate shapes."""
    issues: list[dict[str, str]] = []
    if overrides is None:
        data: dict[str, Any] = {}
    elif not isinstance(overrides, Mapping):
        return None, [_issue("policy", "LIR_DECLARATION_INVALID", "policy overrides must be a JSON object")]
    else:
        data = dict(overrides)
        for key in sorted(str(key) for key in data if key not in POLICY_KEYS):
            issues.append(_issue(f"policy.{key}", "LIR_DECLARATION_INVALID",
                                 f'unknown policy field "{key}"'))

    def value_for(key: str) -> Any:
        if key in data:
            return data[key]
        default = DEFAULT_POLICY[key]
        return list(default) if isinstance(default, list) else default

    languages_raw = value_for("allowedLanguages")
    languages: list[str] = []
    if not isinstance(languages_raw, list) or any(not isinstance(item, str) for item in languages_raw):
        issues.append(_issue("policy.allowedLanguages", "LIR_DECLARATION_INVALID",
                             "allowedLanguages must be an array of strings"))
    else:
        for language in languages_raw:
            if language not in SUPPORTED_LANGUAGES:
                issues.append(_issue("policy.allowedLanguages", "LIR_DECLARATION_INVALID",
                                     f'unsupported language in allowedLanguages: "{language}"'))
            elif language not in languages:
                languages.append(language)

    implementations_raw = value_for("allowedImplementations")
    implementations: list[str] = []
    if not isinstance(implementations_raw, list) or any(
        not isinstance(item, str) or not item.strip() for item in implementations_raw
    ):
        issues.append(_issue("policy.allowedImplementations", "LIR_DECLARATION_INVALID",
                             "allowedImplementations must be an array of non-empty strings"))
    else:
        implementations = [item.strip() for item in implementations_raw]

    permissions_raw = value_for("grantedPermissions")
    permissions: list[str] = []
    if not isinstance(permissions_raw, list) or any(
        not isinstance(item, str) or not item.strip() for item in permissions_raw
    ):
        issues.append(_issue("policy.grantedPermissions", "LIR_DECLARATION_INVALID",
                             "grantedPermissions must be an array of non-empty strings"))
    else:
        permissions = [item.strip() for item in permissions_raw]

    env_raw = value_for("allowEnvironment")
    environment: list[str] = []
    if not isinstance(env_raw, list) or any(not isinstance(item, str) for item in env_raw):
        issues.append(_issue("policy.allowEnvironment", "LIR_DECLARATION_INVALID",
                             "allowEnvironment must be an array of strings"))
    else:
        for name in env_raw:
            if not ENV_NAME_RE.match(name):
                issues.append(_issue("policy.allowEnvironment", "LIR_DECLARATION_INVALID",
                                     f"invalid environment variable name: {name}"))
            elif name not in environment:
                environment.append(name)

    defaults: dict[str, Any] = {}
    for key in ("defaultTimeoutMs", "maxTimeoutMs"):
        raw = value_for(key)
        if not _is_number(raw) or raw <= 0:
            issues.append(_issue(f"policy.{key}", "LIR_DECLARATION_INVALID",
                                 f"{key} must be a positive finite number"))
        else:
            defaults[key] = raw
    output_raw = value_for("maxOutputBytes")
    output_bytes = 0
    if not _is_number(output_raw) or output_raw < 1:
        issues.append(_issue("policy.maxOutputBytes", "LIR_DECLARATION_INVALID",
                             "maxOutputBytes must be a positive finite number"))
    else:
        output_bytes = int(math.floor(output_raw))

    if issues:
        return None, issues
    config = PolicyConfig(
        tuple(languages), tuple(implementations), tuple(permissions), tuple(environment),
        defaults["defaultTimeoutMs"], defaults["maxTimeoutMs"], output_bytes,
    )
    return config, []


def _declaration_view(declaration: Any, *, require_entry: bool = False) -> tuple[dict[str, Any] | None, list[dict[str, str]]]:
    """Validate and summarize the declaration fields used by policy and audit."""
    issues: list[dict[str, str]] = []
    if not isinstance(declaration, Mapping):
        return None, [_issue("declaration", "LIR_DECLARATION_INVALID", "declaration must be a JSON object")]
    data = dict(declaration)
    declaration_id = data.get("id")
    if not isinstance(declaration_id, str) or not declaration_id.strip():
        issues.append(_issue("id", "LIR_DECLARATION_INVALID", "id must be a non-empty string"))
        declaration_id = ""
    else:
        declaration_id = declaration_id.strip()
    raw_language = data.get("language")
    language: str | None = None
    if not isinstance(raw_language, str) or not raw_language.strip():
        issues.append(_issue("language", "LIR_DECLARATION_INVALID", "language must be a non-empty string"))
    else:
        language = LANGUAGE_ALIASES.get(raw_language.strip().lower())
        if language is None:
            issues.append(_issue("language", "LIR_DECLARATION_INVALID",
                                 f'unsupported language "{raw_language.strip()}"'))
    entry: str | None = None
    raw_entry = data.get("entry")
    if require_entry and (not isinstance(raw_entry, str) or not raw_entry.strip()):
        issues.append(_issue("entry", "LIR_DECLARATION_INVALID", "entry must be a non-empty string"))
    elif raw_entry is not None:
        if not isinstance(raw_entry, str):
            issues.append(_issue("entry", "LIR_DECLARATION_INVALID", "entry must be a string when provided"))
        else:
            entry = raw_entry.strip()
    permissions: list[str] = []
    raw_permissions = data.get("permissions")
    if raw_permissions is not None:
        if not isinstance(raw_permissions, list) or any(not isinstance(item, str) for item in raw_permissions):
            issues.append(_issue("permissions", "LIR_DECLARATION_INVALID", "permissions must be an array of strings"))
        else:
            permissions = [item.strip() for item in raw_permissions if item.strip()]
    environment: list[str] = []
    raw_env = data.get("env")
    if raw_env is not None:
        if not isinstance(raw_env, list) or any(not isinstance(item, str) for item in raw_env):
            issues.append(_issue("env", "LIR_DECLARATION_INVALID", "env must be an array of strings"))
        else:
            for item in raw_env:
                name = item.strip()
                if not name:
                    continue
                if not ENV_NAME_RE.match(name):
                    issues.append(_issue("env", "LIR_DECLARATION_INVALID",
                                         f"invalid environment variable name: {name}"))
                environment.append(name)
    timeout_ms: int | None = None
    raw_timeout = data.get("timeoutMs")
    if raw_timeout is not None:
        if not _is_number(raw_timeout) or raw_timeout <= 0:
            issues.append(_issue("timeoutMs", "LIR_DECLARATION_INVALID", "timeoutMs must be a positive number"))
        else:
            timeout_ms = math.floor(raw_timeout)
    if issues:
        return None, issues
    return {
        "id": declaration_id, "language": language, "entry": entry,
        "permissions": permissions, "env": environment, "timeoutMs": timeout_ms,
    }, []


def _valid_timestamp(value: Any) -> bool:
    """Return True for an ISO-8601 UTC timestamp with valid calendar values."""
    if not isinstance(value, str) or not TIMESTAMP_RE.match(value):
        return False
    try:
        parsed = datetime.fromisoformat(value[:-1] + "+00:00")
    except ValueError:
        return False
    return parsed.tzinfo is not None and parsed.utcoffset() == timezone.utc.utcoffset(parsed)


def _path_inside(root: str, candidate: str) -> bool:
    """Return True when candidate is strictly or equally inside root."""
    relative = posixpath.relpath(candidate, root)
    return not (relative == ".." or relative.startswith("../") or _is_absolute(relative))
```

```python
def evaluate_policy(declaration: Any, policy: Any = None, options: Any = None) -> dict[str, Any]:
    """Evaluate policy checks and resolve effective timeout metadata."""
    config, policy_issues = _normalize_policy(policy)
    if config is None or policy_issues:
        return _failure("LIR_DECLARATION_INVALID", policy_issues or [], checks=[],
                        effective=None, policy=None)
    view, declaration_issues = _declaration_view(declaration)
    if view is None or declaration_issues:
        return _failure("LIR_DECLARATION_INVALID", declaration_issues or [], checks=[],
                        effective=None, policy=config.to_envelope())
    if options is None:
        option_data: dict[str, Any] = {}
    elif not isinstance(options, Mapping):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("options", "LIR_DECLARATION_INVALID", "options must be a JSON object")],
                        checks=[], effective=None, policy=config.to_envelope())
    else:
        option_data = dict(options)
    checks: list[dict[str, Any]] = []

    def add_check(name: str, ok: bool, message: str, code: str | None = None) -> None:
        checks.append({"name": name, "ok": ok, "code": None if ok else code, "message": message})

    def deny(field: str, code: str, message: str) -> dict[str, Any]:
        return _failure(code, [_issue(field, code, message)], checks=checks,
                        effective=None, policy=config.to_envelope())

    if view["language"] not in config.allowed_languages:
        message = (f'Language "{view["language"]}" is not allowed by policy '
                   f'(allowed: {", ".join(config.allowed_languages)})')
        add_check("language_allowed", False, message, "LIR_LANGUAGE_NOT_ALLOWED")
        return deny("language", "LIR_LANGUAGE_NOT_ALLOWED", message)
    add_check("language_allowed", True, f'language "{view["language"]}" is allowed')

    if config.allowed_implementations and view["id"] not in config.allowed_implementations:
        message = f'Implementation "{view["id"]}" is not in the policy allowlist'
        add_check("implementation_allowed", False, message, "LIR_IMPLEMENTATION_NOT_ALLOWED")
        return deny("id", "LIR_IMPLEMENTATION_NOT_ALLOWED", message)
    add_check("implementation_allowed", True,
              "implementation is allowlisted" if config.allowed_implementations else "implementation allowlist is open")

    if "process:spawn" not in config.granted_permissions:
        message = 'Policy does not grant "process:spawn"; host-language execution is disabled'
        add_check("process_spawn_granted", False, message, "LIR_PERMISSION_DENIED")
        return deny("permissions", "LIR_PERMISSION_DENIED", message)
    add_check("process_spawn_granted", True, 'policy grants "process:spawn"')

    missing_permissions = [item for item in view["permissions"] if item not in config.granted_permissions]
    if missing_permissions:
        message = (f'Implementation "{view["id"]}" requests permission "{missing_permissions[0]}", '
                   "which policy does not grant")
        add_check("permissions_granted", False, message, "LIR_PERMISSION_DENIED")
        return deny("permissions", "LIR_PERMISSION_DENIED", message)
    add_check("permissions_granted", True,
              f'{len(view["permissions"])} requested permission(s) granted')

    missing_env = [name for name in view["env"] if name not in config.allow_environment]
    if missing_env:
        message = (f'Implementation "{view["id"]}" requests environment variable "{missing_env[0]}", '
                   "which policy does not allow")
        add_check("environment_allowed", False, message, "LIR_PERMISSION_DENIED")
        return deny("env", "LIR_PERMISSION_DENIED", message)
    add_check("environment_allowed", True,
              f'{len(view["env"])} requested environment variable name(s) allowed')

    invalid_timeout_option = False
    raw_option = option_data.get("timeoutMs")
    if raw_option is not None and _is_number(raw_option):
        requested = raw_option
        source = "options"
    elif "timeoutMs" in option_data and raw_option is not None:
        requested = config.default_timeout_ms
        source = "default"
        invalid_timeout_option = True
    elif view["timeoutMs"] is not None:
        requested = view["timeoutMs"]
        source = "declaration"
    else:
        requested = config.default_timeout_ms
        source = "default"
    bounded = min(max(1, requested), config.max_timeout_ms)
    add_check("timeout_resolved", True,
              f"timeout resolved to {bounded}ms from {source}")
    effective = {
        "id": view["id"],
        "language": view["language"],
        "adapter": ADAPTERS[view["language"]],
        "timeoutMs": bounded,
        "timeoutSource": source,
        "clamped": bounded != requested,
        "invalidTimeoutOption": invalid_timeout_option,
        "maxTimeoutMs": config.max_timeout_ms,
        "maxOutputBytes": config.max_output_bytes,
        "permissionsRequested": view["permissions"],
        "permissionsGranted": list(config.granted_permissions),
        "environmentRequested": view["env"],
        "environmentAllowlist": list(config.allow_environment),
    }
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "checks": checks,
        "effective": effective,
        "policy": config.to_envelope(),
        "contract": CONTRACT_VERSION,
    }


def validate_entry_path(
    entry: Any,
    project_root: Any,
    *,
    cwd: Any = None,
    exists: Any = None,
    is_file: Any = None,
    real_entry: Any = None,
    real_project_root: Any = None,
    implementation_id: Any = None,
) -> dict[str, Any]:
    """Validate an entry path, cwd containment, metadata, and real path."""
    argument_issues: list[dict[str, str]] = []

    def arg(condition: bool, field: str, message: str) -> None:
        if not condition:
            argument_issues.append(_issue(field, "LIR_DECLARATION_INVALID", message))

    arg(isinstance(entry, str) and bool(entry.strip()), "entry", "entry must be a non-empty string")
    arg(isinstance(project_root, str) and bool(project_root.strip()), "project_root",
        "project_root must be a non-empty string")
    arg(cwd is None or (isinstance(cwd, str) and bool(cwd.strip())), "cwd",
        "cwd must be a non-empty string or null")
    arg(exists is None or isinstance(exists, bool), "exists", "exists must be a boolean or null")
    arg(is_file is None or isinstance(is_file, bool), "is_file", "is_file must be a boolean or null")
    arg(real_entry is None or (isinstance(real_entry, str) and bool(real_entry.strip())), "real_entry",
        "real_entry must be a non-empty string or null")
    arg(real_project_root is None or (isinstance(real_project_root, str) and bool(real_project_root.strip())),
        "real_project_root", "real_project_root must be a non-empty string or null")
    arg(implementation_id is None or (isinstance(implementation_id, str) and bool(implementation_id.strip())),
        "implementation_id", "implementation_id must be a non-empty string or null")
    if argument_issues:
        return _failure("LIR_DECLARATION_INVALID", argument_issues, checks=[], resolved=None)
    raw_root = project_root.strip()
    if not _is_absolute(raw_root):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("project_root", "LIR_DECLARATION_INVALID", "project_root must be absolute")],
                        checks=[], resolved=None)
    root = _normalize_path(raw_root)
    checks: list[dict[str, Any]] = []

    def add_check(name: str, ok: bool, message: str, code: str | None = None) -> None:
        checks.append({"name": name, "ok": ok, "code": None if ok else code, "message": message})

    def fail(field: str, code: str, message: str) -> dict[str, Any]:
        return _failure(code, [_issue(field, code, message)], checks=checks, resolved=None)

    if "\x00" in entry:
        add_check("entry_relative", False, "entry contains a NUL byte", "LIR_DECLARATION_INVALID")
        return fail("entry", "LIR_DECLARATION_INVALID", "entry must not contain a NUL byte")
    if _is_absolute(entry.strip()):
        message = f"entry must be project-relative, not absolute: {entry.strip()}"
        add_check("entry_relative", False, message, "LIR_DECLARATION_INVALID")
        return fail("entry", "LIR_DECLARATION_INVALID", message)
    normalized_entry = _normalize_path(entry)
    candidate = posixpath.normpath(posixpath.join(root, normalized_entry))
    relative = posixpath.relpath(candidate, root)
    if relative in ("", ".", "..") or relative.startswith("../") or _is_absolute(relative):
        message = f'entry "{entry.strip()}" escapes the project root "{root}"'
        add_check("path_containment", False, message, "LIR_PATH_ESCAPE")
        return fail("entry", "LIR_PATH_ESCAPE", message)
    add_check("path_containment", True, f'entry resolves to "{candidate}" inside project root')

    if cwd is not None:
        raw_cwd = cwd.strip()
        if not _is_absolute(raw_cwd):
            add_check("cwd_containment", False, "cwd must be absolute", "LIR_DECLARATION_INVALID")
            return fail("cwd", "LIR_DECLARATION_INVALID", "cwd must be absolute")
        cwd_norm = _normalize_path(raw_cwd)
        if cwd_norm != root and not _path_inside(root, cwd_norm):
            message = f'cwd "{raw_cwd}" escapes the project root "{root}"'
            add_check("cwd_containment", False, message, "LIR_PATH_ESCAPE")
            return fail("cwd", "LIR_PATH_ESCAPE", message)
        add_check("cwd_containment", True, f'cwd resolves to "{cwd_norm}"')
    else:
        cwd_norm = root
        add_check("cwd_containment", True, "cwd defaults to the project root")

    label = f' for implementation "{implementation_id.strip()}"' if implementation_id else ""
    if exists is False:
        message = f"Entry file not found{label}: {candidate}"
        add_check("entry_exists", False, message, "LIR_ENTRY_MISSING")
        return fail("entry", "LIR_ENTRY_MISSING", message)
    if exists is None:
        add_check("entry_exists", True, "existence check skipped; no filesystem metadata supplied")
    else:
        add_check("entry_exists", True, "entry existence confirmed by caller metadata")
    if is_file is False:
        message = f"Entry{label} is not a file: {candidate}"
        add_check("entry_is_file", False, message, "LIR_ENTRY_NOT_FILE")
        return fail("entry", "LIR_ENTRY_NOT_FILE", message)
    if is_file is None:
        add_check("entry_is_file", True, "file-type check skipped; no filesystem metadata supplied")
    else:
        add_check("entry_is_file", True, "entry is a regular file according to caller metadata")

    real_norm: str | None = None
    if real_entry is not None:
        raw_real = real_entry.strip()
        if not _is_absolute(raw_real):
            add_check("real_path_containment", False, "real_entry must be absolute", "LIR_DECLARATION_INVALID")
            return fail("real_entry", "LIR_DECLARATION_INVALID", "real_entry must be absolute")
        real_root = _normalize_path(real_project_root if real_project_root is not None else raw_root)
        real_norm = _normalize_path(raw_real)
        if not _path_inside(real_root, real_norm):
            message = f"Entry{label} resolves outside the project root: {real_norm}"
            add_check("real_path_containment", False, message, "LIR_PATH_ESCAPE")
            return fail("real_entry", "LIR_PATH_ESCAPE", message)
        add_check("real_path_containment", True, f'real path "{real_norm}" stays inside "{real_root}"')
    else:
        add_check("real_path_containment", True, "real-path check skipped; no symlink metadata supplied")

    return {
        "ok": True,
        "code": None,
        "errors": [],
        "checks": checks,
        "resolved": {
            "entry": candidate,
            "relative": relative,
            "projectRoot": root,
            "cwd": cwd_norm,
            "realEntry": real_norm,
            "exists": exists,
            "isFile": is_file,
        },
        "contract": CONTRACT_VERSION,
    }


def filter_environment(
    source_env: Any,
    allow: Any = None,
    extra: Any = None,
) -> dict[str, Any]:
    """Copy only allowlisted string environment values into a child environment."""
    issues: list[dict[str, str]] = []
    if not isinstance(source_env, Mapping):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("source_env", "LIR_DECLARATION_INVALID",
                                "source_env must be a mapping of variable names to values")],
                        env={}, names=[], skipped=[], sensitiveAllowed=[], warnings=[])
    for key in source_env:
        if not isinstance(key, str):
            issues.append(_issue("source_env", "LIR_DECLARATION_INVALID",
                                 "source_env keys must be strings"))
            break
    if allow is None:
        allow_names = list(DEFAULT_POLICY["allowEnvironment"])
    elif not isinstance(allow, (list, tuple)) or any(not isinstance(item, str) for item in allow):
        issues.append(_issue("allow", "LIR_DECLARATION_INVALID", "allow must be an array of strings"))
        allow_names = []
    else:
        allow_names = list(allow)
    if extra is None:
        extra_names: list[str] = []
    elif not isinstance(extra, (list, tuple)) or any(not isinstance(item, str) for item in extra):
        issues.append(_issue("extra", "LIR_DECLARATION_INVALID", "extra must be an array of strings"))
        extra_names = []
    else:
        extra_names = list(extra)
    all_names = sorted(set(allow_names) | set(extra_names))
    for name in all_names:
        if not ENV_NAME_RE.match(name):
            issues.append(_issue("allow", "LIR_DECLARATION_INVALID",
                                 f"invalid environment variable name: {name}"))
    if issues:
        return _failure(issues[0]["code"], issues, env={}, names=[], skipped=[],
                        sensitiveAllowed=[], warnings=[])
    env: dict[str, str] = {}
    copied: list[str] = []
    skipped: list[dict[str, str]] = []
    sensitive_allowed: list[str] = []
    for name in all_names:
        if name not in source_env:
            skipped.append({"name": name, "reason": "missing"})
            continue
        value = source_env[name]
        if not isinstance(value, str):
            skipped.append({"name": name, "reason": "not_a_string"})
            continue
        env[name] = value
        copied.append(name)
        upper = name.upper()
        if any(token in upper for token in SENSITIVE_TOKENS):
            sensitive_allowed.append(name)
    warnings: list[dict[str, str]] = []
    for name in sensitive_allowed:
        warnings.append(_issue(f"env.{name}", "SENSITIVE_ENV_ALLOWLISTED",
                               f'sensitive environment variable "{name}" was explicitly allowlisted'))
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "warnings": warnings,
        "env": env,
        "names": copied,
        "skipped": skipped,
        "sensitiveAllowed": sensitive_allowed,
        "contract": CONTRACT_VERSION,
    }


def audit_record(
    declaration: Any,
    result: Any,
    timestamp: Any,
    *,
    project_root: Any = None,
    real_entry: Any = None,
    policy: Any = None,
    adapter: Any = None,
    manifest_path: Any = None,
) -> dict[str, Any]:
    """Build a deterministic auditable invocation record and canonical hash."""
    issues: list[dict[str, str]] = []
    if not _valid_timestamp(timestamp):
        issues.append(_issue("timestamp", "LIR_DECLARATION_INVALID",
                             "timestamp must be an ISO-8601 UTC string ending in Z"))
    if manifest_path is not None and (not isinstance(manifest_path, str) or not manifest_path.strip()):
        issues.append(_issue("manifest_path", "LIR_DECLARATION_INVALID",
                             "manifest_path must be a non-empty string or null"))
    if project_root is not None and (not isinstance(project_root, str) or not project_root.strip()):
        issues.append(_issue("project_root", "LIR_DECLARATION_INVALID",
                             "project_root must be a non-empty string or null"))
    if adapter is not None and (not isinstance(adapter, str) or not adapter.strip()):
        issues.append(_issue("adapter", "LIR_DECLARATION_INVALID",
                             "adapter must be a non-empty string or null"))
    view, declaration_issues = _declaration_view(declaration, require_entry=True)
    issues.extend(declaration_issues)
    if view is not None and isinstance(result, Mapping):
        data = dict(result)
        if not isinstance(data.get("ok"), bool):
            issues.append(_issue("result.ok", "LIR_PROTOCOL", "result ok must be a boolean"))
        if not _is_number(data.get("durationMs")) or data.get("durationMs", -1) < 0:
            issues.append(_issue("result.durationMs", "LIR_PROTOCOL",
                                 "result durationMs must be a finite number >= 0"))
        exit_code = data.get("exitCode")
        if exit_code is not None and (not isinstance(exit_code, int) or isinstance(exit_code, bool)):
            issues.append(_issue("result.exitCode", "LIR_PROTOCOL", "result exitCode must be an integer or null"))
        if not isinstance(data.get("timedOut"), bool):
            issues.append(_issue("result.timedOut", "LIR_PROTOCOL", "result timedOut must be a boolean"))
        if data.get("ok") is True:
            if "value" not in data:
                issues.append(_issue("result.value", "LIR_RESULT_INVALID",
                                     'success result is missing "value"'))
            else:
                for problem in _json_issues(data["value"], "value"):
                    issues.append(_issue("result.value", "LIR_RESULT_INVALID", problem))
            if "error" in data:
                issues.append(_issue("result.error", "LIR_PROTOCOL",
                                     "success result must not include error"))
        elif data.get("ok") is False:
            error = data.get("error")
            if not isinstance(error, Mapping):
                issues.append(_issue("result.error", "LIR_PROTOCOL",
                                     "failure result requires an error object"))
            else:
                if error.get("code") not in ERROR_CODES:
                    issues.append(_issue("result.error.code", "LIR_PROTOCOL",
                                         "failure result error code must be a known LIR code"))
                if not isinstance(error.get("message"), str) or not error["message"].strip():
                    issues.append(_issue("result.error.message", "LIR_PROTOCOL",
                                         "failure result error message must be a non-empty string"))
        if "implementationId" in data and data["implementationId"] != view["id"]:
            issues.append(_issue("result.implementationId", "LIR_RESULT_INVALID",
                                 "result implementationId does not match the declaration"))
        if "language" in data and data["language"] != view["language"]:
            issues.append(_issue("result.language", "LIR_RESULT_INVALID",
                                 "result language does not match the declaration"))
        if "adapter" in data and (not isinstance(data["adapter"], str) or not data["adapter"].strip()):
            issues.append(_issue("result.adapter", "LIR_PROTOCOL",
                                 "result adapter must be a non-empty string"))
    elif view is not None and not isinstance(result, Mapping):
        issues.append(_issue("result", "LIR_PROTOCOL", "result must be a JSON object"))
    if issues or view is None:
        return _failure(issues[0]["code"] if issues else "LIR_DECLARATION_INVALID", issues,
                        record=None, recordHash=None, policyDecision=None)

    assert isinstance(result, Mapping)
    data = dict(result)
    entry_for_record = view["entry"]
    if project_root is not None:
        path_report = validate_entry_path(
            view["entry"], project_root, exists=None, is_file=None,
            real_entry=real_entry, implementation_id=view["id"],
        )
        if path_report["ok"]:
            entry_for_record = path_report["resolved"]["entry"]
    adapter_name = data.get("adapter")
    if not isinstance(adapter_name, str) or not adapter_name.strip():
        adapter_name = adapter.strip() if isinstance(adapter, str) and adapter.strip() else ADAPTERS[view["language"]]
    record: dict[str, Any] = {
        "timestamp": timestamp,
        "implementationId": view["id"],
        "language": view["language"],
        "entry": entry_for_record,
        "adapter": adapter_name,
        "ok": data["ok"],
    }
    if data["ok"] is False:
        record["code"] = data["error"]["code"]
    record.update({
        "durationMs": data["durationMs"],
        "exitCode": data["exitCode"],
        "timedOut": data["timedOut"],
    })
    canonical = json.dumps(record, ensure_ascii=False, allow_nan=False, sort_keys=True, separators=(",", ":"))
    record_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    policy_decision: dict[str, Any] | None = None
    if policy is not None:
        decision = evaluate_policy(declaration, policy)
        effective = decision.get("effective")
        policy_decision = {
            "ok": decision["ok"],
            "code": decision["code"],
            "timeoutMs": effective["timeoutMs"] if effective else None,
            "maxOutputBytes": effective["maxOutputBytes"] if effective else None,
        }
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "record": record,
        "recordHash": record_hash,
        "policyDecision": policy_decision,
        "annotations": {
            "manifestPath": manifest_path if isinstance(manifest_path, str) else None,
            "policyConfigured": policy is not None,
            "source": "interop-policy-contract",
        },
        "contract": CONTRACT_VERSION,
    }
```

## Tests

### Input

```yaml
declaration: {id: normalize, language: python, entry: src/normalize.py, permissions: [process:spawn], env: [LANG], timeoutMs: 5000}
policy_overrides: {allowedImplementations: [normalize, score], maxOutputBytes: 65536}
source_env: {PATH: "/usr/bin", LANG: "C.UTF-8", HOME: "/home/ada", AWS_SECRET_ACCESS_KEY: "must-not-leak", PORT: 8080}
success_result: {implementationId: normalize, language: python, adapter: python, ok: true, value: {name: ada}, durationMs: 12, exitCode: 0, timedOut: false}
timestamp: "2026-01-15T10:30:00.000Z"
```

### Expected

```yaml
policy_ok: true
effective_timeout: 5000
secret_copied: false
path_valid: true
path_escape_code: LIR_PATH_ESCAPE
missing_entry_code: LIR_ENTRY_MISSING
not_file_code: LIR_ENTRY_NOT_FILE
audit_ok: true
record_hash_length: 64
```

```python
DECL = {"id": "normalize", "language": "python", "entry": "src/normalize.py",
        "permissions": ["process:spawn"], "env": ["LANG"], "timeoutMs": 5000}
SUCCESS = {"implementationId": "normalize", "language": "python", "adapter": "python",
           "ok": True, "value": {"name": "ada lovelace"}, "durationMs": 12,
           "exitCode": 0, "timedOut": False}
FAILURE = {"implementationId": "normalize", "language": "python", "adapter": "registry",
           "ok": False, "error": {"code": "LIR_TIMEOUT", "message": "timed out"},
           "durationMs": 30000, "exitCode": None, "timedOut": True}
TIMESTAMP = "2026-01-15T10:30:00.000Z"


def test_default_policy_and_evaluate_policy():
    base = evaluate_policy(DECL)
    assert base["ok"] is True, base["errors"]
    assert [check["name"] for check in base["checks"]] == [
        "language_allowed", "implementation_allowed", "process_spawn_granted",
        "permissions_granted", "environment_allowed", "timeout_resolved"]
    assert all(check["ok"] for check in base["checks"])
    effective = base["effective"]
    assert effective["timeoutMs"] == 5000 and effective["timeoutSource"] == "declaration"
    assert effective["clamped"] is False and effective["maxOutputBytes"] == 1_048_576
    assert effective["adapter"] == "python" and effective["permissionsGranted"] == ["process:spawn"]
    assert base["policy"]["allowedLanguages"] == ["python", "javascript", "typescript"]
    assert "TZ" in base["policy"]["allowEnvironment"] and "MAM_SECRET" not in base["policy"]["allowEnvironment"]
    assert base["policy"]["defaultTimeoutMs"] == 30_000 and base["policy"]["maxTimeoutMs"] == 300_000

    minimal = {"id": "n", "language": "py", "entry": "src/n.py"}
    default_timeout = evaluate_policy(minimal)
    assert default_timeout["ok"] is True
    assert default_timeout["effective"]["timeoutMs"] == 30_000
    assert default_timeout["effective"]["timeoutSource"] == "default"
    option_timeout = evaluate_policy(DECL, options={"timeoutMs": 1000})
    assert option_timeout["effective"]["timeoutMs"] == 1000
    assert option_timeout["effective"]["timeoutSource"] == "options"
    clamped = evaluate_policy(DECL, options={"timeoutMs": 10_000_000})
    assert clamped["effective"]["timeoutMs"] == 300_000 and clamped["effective"]["clamped"] is True
    low = evaluate_policy(DECL, options={"timeoutMs": -5})
    assert low["effective"]["timeoutMs"] == 1 and low["effective"]["clamped"] is True
    zero = evaluate_policy(DECL, options={"timeoutMs": 0})
    assert zero["effective"]["timeoutMs"] == 1
    bad_option = evaluate_policy(DECL, options={"timeoutMs": "soon"})
    assert bad_option["effective"]["timeoutMs"] == 30_000
    assert bad_option["effective"]["invalidTimeoutOption"] is True
    bool_option = evaluate_policy(DECL, options={"timeoutMs": True})
    assert bool_option["effective"]["invalidTimeoutOption"] is True

    custom = evaluate_policy(DECL, {"allowedImplementations": ["normalize"],
                                    "allowEnvironment": ["LANG"], "maxOutputBytes": 65536})
    assert custom["ok"] is True and custom["effective"]["maxOutputBytes"] == 65536

    denials = [
        (DECL, {"allowedLanguages": ["typescript"]}, "LIR_LANGUAGE_NOT_ALLOWED", "language_allowed"),
        (DECL, {"allowedImplementations": ["score"]}, "LIR_IMPLEMENTATION_NOT_ALLOWED", "implementation_allowed"),
        (DECL, {"grantedPermissions": []}, "LIR_PERMISSION_DENIED", "process_spawn_granted"),
        (dict(DECL, permissions=["process:spawn", "network:outbound"]),
         {"grantedPermissions": ["process:spawn"]}, "LIR_PERMISSION_DENIED", "permissions_granted"),
        (dict(DECL, env=["LANG", "MAM_SECRET"]),
         {"allowEnvironment": ["LANG"]}, "LIR_PERMISSION_DENIED", "environment_allowed"),
    ]
    for declaration, overrides, code, failed_check in denials:
        report = evaluate_policy(declaration, overrides)
        assert report["ok"] is False and report["code"] == code, (declaration, overrides, report)
        assert report["effective"] is None and report["checks"][-1]["name"] == failed_check
        assert report["checks"][-1]["ok"] is False and report["errors"]

    precedence = evaluate_policy(DECL, {"allowedLanguages": ["typescript"],
                                        "allowedImplementations": ["score"],
                                        "grantedPermissions": []})
    assert precedence["code"] == "LIR_LANGUAGE_NOT_ALLOWED"
    assert len(precedence["checks"]) == 1

    for bad_declaration in (None, {}, {"id": "x", "language": "rust", "entry": "a.py"},
                            dict(DECL, permissions="spawn"), dict(DECL, env=["BAD-NAME"]),
                            dict(DECL, timeoutMs=0), dict(DECL, timeoutMs=True)):
        report = evaluate_policy(bad_declaration)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", bad_declaration
    bad_policies = [
        "not a policy", {"unknown": 1}, {"allowedLanguages": ["rust"]},
        {"allowedLanguages": "python"}, {"allowedImplementations": [""]},
        {"grantedPermissions": [1]}, {"allowEnvironment": ["BAD-NAME"]},
        {"defaultTimeoutMs": 0}, {"maxTimeoutMs": -1}, {"maxTimeoutMs": True},
        {"maxOutputBytes": 0}, {"maxOutputBytes": float("inf")},
    ]
    for overrides in bad_policies:
        report = evaluate_policy(DECL, overrides)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", overrides
    assert evaluate_policy(DECL, options="bad")["code"] == "LIR_DECLARATION_INVALID"
    json.dumps(base, allow_nan=False)


def test_validate_entry_path():
    root = "/workspace/project"
    good = validate_entry_path("src/normalize.py", root)
    assert good["ok"] is True, good["errors"]
    assert good["resolved"]["entry"] == "/workspace/project/src/normalize.py"
    assert good["resolved"]["relative"] == "src/normalize.py"
    assert good["resolved"]["cwd"] == root and good["resolved"]["realEntry"] is None
    assert good["resolved"]["exists"] is None and good["resolved"]["isFile"] is None
    normalized = validate_entry_path("src/../src/normalize.py", root)
    assert normalized["resolved"]["entry"] == "/workspace/project/src/normalize.py"
    winstyle = validate_entry_path("src\\nested\\a.py", "C:/work/project")
    assert winstyle["ok"] is True
    assert winstyle["resolved"]["entry"] == "C:/work/project/src/nested/a.py"
    cwd_root = validate_entry_path("src/a.py", root, cwd=root)
    assert cwd_root["ok"] is True and cwd_root["resolved"]["cwd"] == root
    cwd_nested = validate_entry_path("src/a.py", root, cwd=root + "/src")
    assert cwd_nested["ok"] is True and cwd_nested["resolved"]["cwd"] == root + "/src"

    escapes = ["../secret.py", "src/../../secret.py", ".", "..", "./"]
    for entry in escapes:
        report = validate_entry_path(entry, root)
        assert report["ok"] is False and report["code"] == "LIR_PATH_ESCAPE", entry
    assert validate_entry_path("src/a.py", root, cwd="/etc")["code"] == "LIR_PATH_ESCAPE"
    assert validate_entry_path("src/a.py", root, cwd="relative")["code"] == "LIR_DECLARATION_INVALID"
    for absolute in ("/etc/passwd", "C:\\Windows\\system.ini", "\\\\server\\share\\a.py"):
        report = validate_entry_path(absolute, root)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", absolute
        assert report["resolved"] is None
    assert validate_entry_path("src/a\x00.py", root)["code"] == "LIR_DECLARATION_INVALID"
    assert validate_entry_path("src/a.py", "relative/root")["code"] == "LIR_DECLARATION_INVALID"
    assert validate_entry_path("src/a.py", root, exists=False)["code"] == "LIR_ENTRY_MISSING"
    missing = validate_entry_path("src/a.py", root, exists=False, implementation_id="normalize")
    assert "normalize" in missing["errors"][0]["message"]
    not_file = validate_entry_path("src", root, exists=True, is_file=False, implementation_id="normalize")
    assert not_file["code"] == "LIR_ENTRY_NOT_FILE" and "normalize" in not_file["errors"][0]["message"]
    assert validate_entry_path("src", root, exists=False, is_file=False)["code"] == "LIR_ENTRY_MISSING"
    assert validate_entry_path("src/a.py", root, exists=True, is_file=True)["ok"] is True
    real_ok = validate_entry_path("src/a.py", root, real_entry="/workspace/project/src/a.py")
    assert real_ok["ok"] is True and real_ok["resolved"]["realEntry"] == "/workspace/project/src/a.py"
    real_escape = validate_entry_path("src/a.py", root, real_entry="/etc/passwd")
    assert real_escape["code"] == "LIR_PATH_ESCAPE"
    real_custom = validate_entry_path("src/a.py", root, real_entry="/real/project/src/a.py",
                                      real_project_root="/real/project")
    assert real_custom["ok"] is True
    assert validate_entry_path("src/a.py", root, real_entry="relative/a.py")["code"] == "LIR_DECLARATION_INVALID"
    for bad_args in ((None, root), ("src/a.py", None), ("src/a.py", root, {"exists": "yes"}),
                     ("src/a.py", root, {"is_file": 1}), ("src/a.py", root, {"cwd": 5}),
                     ("src/a.py", root, {"real_entry": 5}), ("src/a.py", root, {"implementation_id": ""})):
        entry_value, root_value = bad_args[0], bad_args[1]
        kwargs = bad_args[2] if len(bad_args) > 2 else {}
        result = validate_entry_path(entry_value, root_value, **kwargs)
        assert result["ok"] is False and result["code"] == "LIR_DECLARATION_INVALID"
    json.dumps(good, allow_nan=False)


def test_filter_environment():
    source = {
        "PATH": "/usr/bin", "LANG": "C.UTF-8", "HOME": "/home/ada", "EMPTY": "",
        "AWS_SECRET_ACCESS_KEY": "must-not-leak", "GITHUB_TOKEN": "also-secret",
        "PORT": 8080, "MISSING_FROM_SOURCE_NOT_PRESENT": "ignored",
    }
    report = filter_environment(source, allow=["PATH", "HOME", "AWS_SECRET_ACCESS_KEY", "PORT", "NOPE"],
                                extra=["LANG", "EMPTY"])
    assert report["ok"] is True and report["errors"] == []
    assert report["env"] == {"AWS_SECRET_ACCESS_KEY": "must-not-leak", "EMPTY": "",
                             "HOME": "/home/ada", "LANG": "C.UTF-8", "PATH": "/usr/bin"}
    assert report["names"] == ["AWS_SECRET_ACCESS_KEY", "EMPTY", "HOME", "LANG", "PATH"]
    assert report["sensitiveAllowed"] == ["AWS_SECRET_ACCESS_KEY"]
    assert report["warnings"][0]["code"] == "SENSITIVE_ENV_ALLOWLISTED"
    assert report["skipped"] == [
        {"name": "NOPE", "reason": "missing"},
        {"name": "PORT", "reason": "not_a_string"},
    ]
    serialized = json.dumps(report, allow_nan=False)
    assert "GITHUB_TOKEN" not in serialized and "also-secret" not in serialized
    assert source["AWS_SECRET_ACCESS_KEY"] == "must-not-leak"

    default = filter_environment(source)
    assert default["ok"] is True
    assert default["env"] == {"HOME": "/home/ada", "LANG": "C.UTF-8", "PATH": "/usr/bin"}
    assert "AWS_SECRET_ACCESS_KEY" not in default["env"]
    assert "AWS_SECRET_ACCESS_KEY" not in json.dumps(default, allow_nan=False)
    empty = filter_environment(source, allow=[])
    assert empty["ok"] is True and empty["env"] == {} and empty["names"] == []
    assert filter_environment(source, allow=None, extra=[])["env"] == default["env"]
    extra_only = filter_environment({"CUSTOM": "value"}, allow=[], extra=["CUSTOM"])
    assert extra_only["env"] == {"CUSTOM": "value"}
    sorted_env = filter_environment({"Z": "1", "A": "2"}, allow=["Z", "A"])
    assert list(sorted_env["env"].keys()) == ["A", "Z"]

    for args in (None, [], "env", {"PATH": "x", 1: "bad"}):
        report = filter_environment(args)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", args
    for kwargs in ({"allow": "PATH"}, {"allow": ["BAD-NAME"]}, {"extra": "LANG"},
                   {"extra": ["BAD-NAME"]}, {"allow": [1]}):
        report = filter_environment(source, **kwargs)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", kwargs
    json.dumps(default, allow_nan=False)


def test_audit_record():
    root = "/workspace/project"
    success = audit_record(DECL, SUCCESS, TIMESTAMP, project_root=root, manifest_path="/workspace/project/system.mam")
    assert success["ok"] is True, success["errors"]
    record = success["record"]
    assert record == {
        "timestamp": TIMESTAMP,
        "implementationId": "normalize",
        "language": "python",
        "entry": "/workspace/project/src/normalize.py",
        "adapter": "python",
        "ok": True,
        "durationMs": 12,
        "exitCode": 0,
        "timedOut": False,
    }
    assert "code" not in record
    assert len(success["recordHash"]) == 64 and success["recordHash"] == hashlib.sha256(
        json.dumps(record, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
    assert success["annotations"]["manifestPath"] == "/workspace/project/system.mam"
    assert success["policyDecision"] is None

    failure = audit_record(DECL, FAILURE, "2026-01-15T10:30:00Z")
    assert failure["ok"] is True
    assert failure["record"]["code"] == "LIR_TIMEOUT"
    assert failure["record"]["adapter"] == "registry"
    assert failure["record"]["entry"] == "src/normalize.py"
    assert failure["record"]["timedOut"] is True and failure["record"]["exitCode"] is None
    assert failure["recordHash"] != success["recordHash"]

    with_policy = audit_record(DECL, SUCCESS, TIMESTAMP, policy={"allowedImplementations": ["score"]})
    assert with_policy["ok"] is True
    assert with_policy["policyDecision"] == {
        "ok": False, "code": "LIR_IMPLEMENTATION_NOT_ALLOWED",
        "timeoutMs": None, "maxOutputBytes": None,
    }
    ok_policy = audit_record(DECL, SUCCESS, TIMESTAMP, policy={"allowedImplementations": ["normalize"]})
    assert ok_policy["policyDecision"]["ok"] is True
    assert ok_policy["policyDecision"]["timeoutMs"] == 5000
    assert ok_policy["policyDecision"]["maxOutputBytes"] == 1_048_576

    escaped = audit_record({"id": "x", "language": "python", "entry": "../secret.py"},
                           dict(SUCCESS, implementationId="x"), TIMESTAMP, project_root=root)
    assert escaped["ok"] is True and escaped["record"]["entry"] == "../secret.py"
    without_adapter = {key: value for key, value in SUCCESS.items() if key != "adapter"}
    adhoc_adapter = audit_record(DECL, without_adapter, TIMESTAMP, adapter="custom")
    assert adhoc_adapter["ok"] is True and adhoc_adapter["record"]["adapter"] == "custom"

    assert audit_record(DECL, SUCCESS, "2026-02-30T10:30:00Z")["code"] == "LIR_DECLARATION_INVALID"
    assert audit_record(DECL, SUCCESS, "2026-01-15T10:30:00+02:00")["code"] == "LIR_DECLARATION_INVALID"
    assert audit_record(DECL, SUCCESS, 123)["code"] == "LIR_DECLARATION_INVALID"
    assert audit_record({"id": "x", "language": "python"}, SUCCESS, TIMESTAMP)["code"] == "LIR_DECLARATION_INVALID"
    record_cases = [
        (dict(SUCCESS, ok="yes"), "LIR_PROTOCOL"),
        (dict(SUCCESS, durationMs=-1), "LIR_PROTOCOL"),
        (dict(SUCCESS, exitCode=True), "LIR_PROTOCOL"),
        (dict(SUCCESS, timedOut="no"), "LIR_PROTOCOL"),
        ({key: value for key, value in SUCCESS.items() if key != "value"}, "LIR_RESULT_INVALID"),
        (dict(SUCCESS, value=float("nan")), "LIR_RESULT_INVALID"),
        (dict(SUCCESS, value=2**63), "LIR_RESULT_INVALID"),
        (dict(SUCCESS, value=(1, 2)), "LIR_RESULT_INVALID"),
        (dict(FAILURE, error=None), "LIR_PROTOCOL"),
        (dict(FAILURE, error={"code": "LIR_UNKNOWN", "message": "x"}), "LIR_PROTOCOL"),
        (dict(FAILURE, error={"code": "LIR_TIMEOUT", "message": ""}), "LIR_PROTOCOL"),
        (dict(SUCCESS, implementationId="other"), "LIR_RESULT_INVALID"),
        (dict(SUCCESS, language="typescript"), "LIR_RESULT_INVALID"),
        (dict(SUCCESS, adapter=5), "LIR_PROTOCOL"),
        ("not a result", "LIR_PROTOCOL"),
    ]
    for result, expected in record_cases:
        report = audit_record(DECL, result, TIMESTAMP)
        assert report["ok"] is False and report["code"] == expected, (result, report)
        assert report["record"] is None and report["recordHash"] is None
    for kwargs in ({"project_root": 1}, {"adapter": ""}, {"manifest_path": ""}):
        report = audit_record(DECL, SUCCESS, TIMESTAMP, **kwargs)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", kwargs
    json.dumps(success, allow_nan=False)


_LIR_TESTS = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
for _lir_test in _LIR_TESTS:
    _lir_test()
print(f"PASS: {len(_LIR_TESTS)} policy contract tests")
```

## Examples

### Example 1: Evaluate Policy and Filter a Secret-Bearing Environment

```python
declaration = {"id": "normalize", "language": "python", "entry": "src/normalize.py",
               "permissions": ["process:spawn"], "env": ["LANG"], "timeoutMs": 5000}
decision = evaluate_policy(declaration, {"allowedImplementations": ["normalize", "score"]})
assert decision["ok"] is True
print("effective timeout:", decision["effective"]["timeoutMs"],
      "source:", decision["effective"]["timeoutSource"])
source = {"PATH": "/usr/bin", "LANG": "C.UTF-8", "AWS_SECRET_ACCESS_KEY": "must-not-leak"}
filtered = filter_environment(source)
assert filtered["env"] == {"LANG": "C.UTF-8", "PATH": "/usr/bin"}
print("child env names:", filtered["names"])
print("sensitive allowlisted:", filtered["sensitiveAllowed"])
# effective timeout: 5000 source: declaration
# child env names: ['LANG', 'PATH']
# sensitive allowlisted: []
```

### Example 2: Path Checks and Audit Records

```python
root = "/workspace/interop"
ok_path = validate_entry_path("src/normalize.py", root, exists=True, is_file=True,
                              real_entry="/workspace/interop/src/normalize.py")
assert ok_path["ok"] is True
print("resolved:", ok_path["resolved"]["entry"])
escape = validate_entry_path("../secret.py", root)
assert escape["code"] == "LIR_PATH_ESCAPE"
print("escape:", escape["code"])
result = {"implementationId": "normalize", "language": "python", "adapter": "python",
          "ok": True, "value": {"name": "ada"}, "durationMs": 12, "exitCode": 0, "timedOut": False}
audit = audit_record({"id": "normalize", "language": "python", "entry": "src/normalize.py"},
                     result, "2026-01-15T10:30:00.000Z", project_root=root)
assert audit["ok"] is True
print("record hash:", audit["recordHash"])
# resolved: /workspace/interop/src/normalize.py
# escape: LIR_PATH_ESCAPE
# record hash: 54833bad95854e407115640ff7b9ad005ca660a665725b0fa5ca0d785fbb39bd
```

## Conformance

A runtime integration conforms when it checks policy before spawning,
evaluates checks in the documented order, denies missing permissions and
environment names without silently dropping them, pins the working directory
to the project root, rejects entries that are absolute or escape the root
before and after symlink resolution, and filters child environments through
an allowlist. It also conforms when every invocation, including preflight
failure, yields a record with the documented fields and optional failure code,
and when record hashes are computed from canonical sorted-key JSON.

A declaration author conforms when requested permissions and environment names
are minimal, entries are project-relative regular files, timeouts respect the
policy maximum, and TypeScript or Python code is only declared from trusted
sources. Policy is not a sandbox; untrusted implementations require OS-level
isolation.

## Failure Modes

- `LIR_DECLARATION_INVALID`: malformed policy overrides, unknown policy keys,
  unsupported languages in policy, invalid env names, non-positive limits,
  malformed declaration fields, absolute entry or cwd, invalid timestamp, or
  invalid audit result shape.
- `LIR_LANGUAGE_NOT_ALLOWED`: declaration language absent from policy.
- `LIR_IMPLEMENTATION_NOT_ALLOWED`: allowlist is non-empty and lacks the id.
- `LIR_PERMISSION_DENIED`: `process:spawn` missing, requested permission
  missing, or requested environment variable not allowed.
- `LIR_PATH_ESCAPE`: normalized entry or cwd escapes root, or real entry
  escapes the real project root.
- `LIR_ENTRY_MISSING`: caller metadata reports the entry does not exist.
- `LIR_ENTRY_NOT_FILE`: caller metadata reports the entry is not a regular
  file.
- `LIR_PROTOCOL`: audit result missing required execution fields or carrying
  malformed failure metadata.
- `LIR_RESULT_INVALID`: audit result identity mismatch or missing/non-JSON
  success value.

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Evaluate declaration policy | `evaluate_policy(decl, policy, options)` | Checks, effective timeout and limits, denial code |
| Validate an entry path | `validate_entry_path(entry, root, ...)` | Resolved path or path/entry diagnostics |
| Filter child environment | `filter_environment(source_env, allow, extra)` | Filtered env, copied names, skipped names |
| Build an audit record | `audit_record(decl, result, timestamp, ...)` | Record, record hash, optional policy summary |
| Validate this contract | `mam validate modules/policy-contract.mam` | Zero errors, warnings, and infos |
| Inspect real policy defaults | `mam lir list system.mam` | Declarations and resolved metadata |

## Related Modules

- [Interop Contracts](./contracts.mam) - envelope validation and failure classification.
- [LIR Runtime Contract](./runtime-contract.mam) - runtime profiles and probes.
- [LIR Adapter Contract](./adapter-contract.mam) - declarations, payloads, and result parsing.
- [Interop Dispatcher Module](./dispatcher.mam) - planning, run evaluation, and reporting.
- [Interop Demo](../README.md) - security boundary and troubleshooting.

## References

- [Interop README](../README.md)
- [Registry and policy](../../../../runtime/src/lir/registry.ts)
- [Environment filtering](../../../../runtime/src/lir/env.ts)
- [LIR types and defaults](../../../../runtime/src/lir/types.ts)
- [Manifest parser](../../../../runtime/src/lir/manifest.ts)
- [Interop system](../system.mam)
