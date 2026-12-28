---
# MAM Metadata
id: multilang-sandbox-policy
name: Code Block Hardening Policy
version: 2.0.0
type: contract

author: MAM Team

description: >
  Hardening policy for MAM code blocks: allowlisted environment filtering,
  project-root working directory checks, timeout and output-cap bounds,
  trust-boundary disclaimers, and deterministic execution audit records.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - multilang
  - sandbox

dependencies: []

capabilities:
  - evaluate_policy
  - filter_environment
  - check_limits
  - audit_execution

permissions:
  filesystem:
    - read
---

# Code Block Hardening Policy

Code-block hardening bounds what a trusted module's subprocess inherits and how
long or how loudly it may run. This contract defines the allowlisted child
environment, project-root working directory rule, timeout and output-cap
bounds, process-tree termination semantics, and an auditable execution record.

## Purpose

Express the hardening rules applied by `mam run` as deterministic, offline
reference functions. `evaluate_policy` approves or rejects an execution
request, `filter_environment` builds the child environment from an explicit
allowlist, `check_limits` validates timeout and per-stream output limits, and
`audit_execution` produces a redacted audit record that never copies parent
environment values or raw argument text.

The policy hardens subprocesses; it is not an operating-system sandbox.
Executed code runs with the OS user's permissions and can read and write
files, access the network, and spawn processes. Only trusted `.mam` modules
should be run, and untrusted code requires container, VM, or restricted-account
isolation outside this policy.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| request | object | Conditional | Execution request for `evaluate_policy` with language, cwd, and limits |
| source | object | No | Parent environment mapping filtered by `filter_environment` |
| measurement | object | Conditional | Timeout, cap, stream sizes, and duration checked by `check_limits` |
| record | object | Conditional | Execution record summarized by `audit_execution` |
| policy | object | No | Partial or complete policy override mapping |
| language | string | No | Canonical language or alias used for transport and messages |
| inputs | any | No | Parsed JSON input object serialized into MAM_INPUTS |
| inputs_file | string | No | Input JSON file path injected as MAM_INPUTS_FILE for env-transport languages |
| extra_allow | array | No | Additional environment variable names allowed by the caller |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when no error-severity diagnostic was produced |
| allowed | boolean | True when an execution request satisfies the policy |
| env | object | Filtered child environment, including injected variables |
| kept | array | Allowlisted variable names inherited from the source environment |
| dropped | array | Source variable names excluded by the allowlist, never their values |
| injected | array | Variable names inserted by the policy |
| withinLimits | boolean | True when measured usage is inside timeout and output bounds |
| exceeded | object | Flags for stdout, stderr, and timeout limit violations |
| audit | object | Deterministic redacted execution audit embedded in audit envelopes |
| diagnostics | array | Structured policy, environment, limit, or audit diagnostics |
| trustBoundary | string | Fixed disclaimer describing the non-sandbox trust model |

## Capabilities

### evaluate_policy

Evaluate an execution request against effective policy settings. The request
names a language, an absolute project root, a working directory equal to that
root (or omitted to default to it), optional command and argument array,
timeout, output cap, source environment, inputs, and optional source text.
Violations produce structured diagnostics; warnings note unenforced metadata
comments. Approved requests return normalized settings and the filtered child
environment.

### filter_environment

Construct a child environment from the source mapping using only the standard
system allowlist, the language toolchain allowlist, and explicitly requested
extra names. Dropped names are reported without values. The function injects
MAM_INPUTS with compact JSON, sets PYTHONIOENCODING and PYTHONUTF8, and adds
MAM_INPUTS_FILE only for Shell, PowerShell, Go, and Rust when an input file
path is supplied.

### check_limits

Validate a requested timeout and per-stream output cap together with measured
stdout and stderr byte sizes, optional duration, and truncation flags. Exact
boundary values are allowed; any value above its bound is an error, because
output truncation is always a failure and timeouts fail the run. Diagnostics
use deterministic, runtime-compatible messages.

### audit_execution

Produce a deterministic, redacted audit summary for one execution record. The
audit includes language, status, executable command, argument count, cwd,
limits, measured sizes, duration, environment key lists, policy version, and a
SHA-256 digest of the redacted fields. Raw argument text and environment values
are never copied into the audit envelope.

## Rules

- Base environment allowlist: `PATH`, `Path`, `PATHEXT`, `SYSTEMROOT`,
  `SystemRoot`, `WINDIR`, `TEMP`, `TMP`, `HOME`, `USERPROFILE`, `APPDATA`,
  `LOCALAPPDATA`, `LANG`, `LC_ALL`, and `TZ`.
- Toolchain allowlist adds Go, Rust, C/C++, pkg-config, virtualenv, and
  standard Windows variables: `GOROOT`, `GOPATH`, `GOBIN`, `GOCACHE`,
  `GOMODCACHE`, `GOENV`, `GOTOOLCHAIN`, `GOPROXY`, `GOSUMDB`, `GOPRIVATE`,
  `GONOSUMDB`, `GOFLAGS`, `CGO_ENABLED`, `CC`, `CXX`, `PKG_CONFIG`,
  `CARGO_HOME`, `RUSTUP_HOME`, `RUSTUP_TOOLCHAIN`, `CARGO_TARGET_DIR`,
  `RUSTFLAGS`, `VIRTUAL_ENV`, `SystemDrive`, `ComSpec`, `ProgramFiles`,
  `ProgramFiles(x86)`, `ProgramData`, `NUMBER_OF_PROCESSORS`, and
  `PROCESSOR_ARCHITECTURE`.
- Arbitrary parent variables, credentials, proxies, and `MAM_*` runtime
  overrides are not inherited into child processes unless explicitly named in
  `extra_allow`.
- Injected variables are always `MAM_INPUTS` (compact JSON of inputs, default
  `{}`), `PYTHONIOENCODING=utf-8`, and `PYTHONUTF8=1`. `MAM_INPUTS_FILE` is
  injected only for Shell, PowerShell, Go, and Rust when `inputs_file` is a
  non-empty string.
- Environment variable names in `extra_allow` must match
  `[A-Za-z_][A-Za-z0-9_]*`; invalid names are rejected.
- Inputs must be JSON-serializable with string object keys and finite numbers;
  non-finite numbers, callables, cycles, and unsupported objects are rejected
  before a child environment is approved.
- Project roots and working directories must be absolute. The working
  directory must equal the project root after normalization; Windows
  comparisons are case-insensitive. Relative paths, trailing `..` escapes,
  and different directories are rejected.
- Timeout bounds: integer milliseconds from 1 to 300000; default 30000.
  Output cap bounds: integer bytes from 1 to 1048576; default and maximum
  1048576 (1 MiB).
- Timeout expiry terminates the whole process tree, not only the direct child.
  Rust compilation and execution share one timeout budget; the run receives the
  remaining time after compilation.
- Each stdout and stderr stream is capped independently at 1 MiB by default.
  Reaching exactly the cap is allowed; exceeding it is an error and never
  silent truncation. Truncation flags always fail the run.
- Metadata comments `@mam:exec`, `@mam:timeout`, `@mam:memory`,
  `@mam:requires`, and `@mam:env` are reserved syntax and are not enforced by
  the current executor; policy evaluation emits a warning when it sees them.
- The policy is subprocess hardening, not an OS sandbox. It does not restrict
  filesystem access, network access, or arbitrary child processes.
- Audit records are deterministic, include no clock timestamps, redact
  argument values, and list environment names without values.

## Workflow

```mermaid
flowchart TD
    A[Execution request] --> B[Resolve policy overrides]
    B --> C{Policy valid}
    C -->|no| D[Policy diagnostics]
    C -->|yes| E[Validate language cwd command argv]
    E --> F[filter_environment source allowlist]
    F --> G[Inject MAM_INPUTS and encoding]
    G --> H[check_limits timeout and output cap]
    H --> I{All checks pass}
    I -->|no| J[Deny with diagnostics]
    I -->|yes| K[Approve normalized settings]
    K --> L[Execute trusted code in subprocess]
    L --> M[audit_execution redacted record]
    M --> N[Audit envelope and digest]
```

## Python

### Policy Constants, Diagnostics, and Environment Filtering

```python
"""Deterministic code-block hardening policy helpers."""
from dataclasses import dataclass
import hashlib
import json
import math
import ntpath
import posixpath
import re
from typing import Any, Mapping, Sequence

POLICY_VERSION = "1.0"
MIN_TIMEOUT_MS = 1
DEFAULT_TIMEOUT_MS = 30_000
MAX_TIMEOUT_MS = 300_000
MAX_OUTPUT_BYTES = 1_048_576
PROBE_TIMEOUT_MS = 5_000
PROBE_MAX_OUTPUT_BYTES = 65_536
CANONICAL_LANGUAGES = (
    "python", "javascript", "typescript", "shell",
    "powershell", "go", "rust",
)
ALIASES = {
    "python": "python", "py": "python",
    "javascript": "javascript", "js": "javascript",
    "typescript": "typescript", "ts": "typescript",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
ENV_TRANSPORT_LANGUAGES = frozenset({"shell", "powershell", "go", "rust"})
BASE_ENV_ALLOWLIST = (
    "PATH", "Path", "PATHEXT", "SYSTEMROOT", "SystemRoot", "WINDIR",
    "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
    "LANG", "LC_ALL", "TZ",
)
TOOLCHAIN_ENV = (
    "GOROOT", "GOPATH", "GOBIN", "GOCACHE", "GOMODCACHE", "GOENV",
    "GOTOOLCHAIN", "GOPROXY", "GOSUMDB", "GOPRIVATE", "GONOSUMDB",
    "GOFLAGS", "CGO_ENABLED", "CC", "CXX", "PKG_CONFIG", "CARGO_HOME",
    "RUSTUP_HOME", "RUSTUP_TOOLCHAIN", "CARGO_TARGET_DIR", "RUSTFLAGS",
    "VIRTUAL_ENV", "SystemDrive", "ComSpec", "ProgramFiles",
    "ProgramFiles(x86)", "ProgramData", "NUMBER_OF_PROCESSORS",
    "PROCESSOR_ARCHITECTURE",
)
PYTHON_INJECTED_ENV = {
    "PYTHONIOENCODING": "utf-8",
    "PYTHONUTF8": "1",
}
TRUST_BOUNDARY = (
    "Subprocess hardening only, not an OS sandbox: code runs with the OS "
    "user's permissions, can read and write files, access the network, and "
    "spawn processes. Use a container, VM, or restricted account for "
    "untrusted code."
)
SENSITIVE_NAME_HINTS = (
    "SECRET", "TOKEN", "PASSWORD", "PASSWD", "APIKEY", "API_KEY",
    "PRIVATE", "CREDENTIAL",
)
METADATA_COMMENT = re.compile(
    r"@mam:(?:exec|timeout|memory|requires|env)\b"
)
ENV_NAME_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
POLICY_KEYS = frozenset({
    "policyVersion", "min_timeout_ms", "default_timeout_ms",
    "max_timeout_ms", "max_output_bytes", "allowed_languages",
    "base_env_allowlist", "toolchain_env", "require_project_root_cwd",
})


@dataclass(frozen=True)
class Diagnostic:
    """Structured policy diagnostic with a JSON projection."""

    code: str
    message: str
    severity: str = "error"
    field: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return a deterministic JSON-compatible diagnostic."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
        }


def _diag(
    code: str,
    message: str,
    severity: str = "error",
    field: str | None = None,
) -> Diagnostic:
    """Create a diagnostic."""
    return Diagnostic(code=code, message=message, severity=severity,
                      field=field)


def _serialize_diags(items: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    """Serialize diagnostics and compute counts."""
    return [item.as_dict() for item in items]


def _counts(items: Sequence[Diagnostic]) -> dict[str, int]:
    """Count diagnostics by severity."""
    return {
        "errors": sum(1 for item in items if item.severity == "error"),
        "warnings": sum(1 for item in items if item.severity == "warning"),
        "info": sum(1 for item in items if item.severity == "info"),
    }


def _normalize(value: Any) -> str:
    """Normalize a language label."""
    return str(value or "").strip().lower()


def _canonical_language(value: Any) -> str | None:
    """Resolve a canonical language or alias."""
    return ALIASES.get(_normalize(value))


def _platform_name(platform: Any) -> str:
    """Normalize platform names to win32 or posix."""
    lowered = _normalize(platform or "linux")
    if lowered in ("win32", "windows", "win"):
        return "win32"
    return "posix"


def _json_problem(value: Any, path: str = "$", active: set[int] | None = None,
                  depth: int = 0, max_depth: int = 64) -> tuple[str, str] | None:
    """Return the first JSON-compatibility problem at or below value."""
    if depth > max_depth:
        return ("MAX_DEPTH_EXCEEDED", f"value exceeds maximum depth {max_depth}")
    if value is None or isinstance(value, (bool, str)):
        return None
    if isinstance(value, int):
        return None
    if isinstance(value, float):
        if math.isnan(value):
            return ("NON_FINITE_NUMBER", f"{path} contains NaN")
        if math.isinf(value):
            sign = "Infinity" if value > 0 else "-Infinity"
            return ("NON_FINITE_NUMBER", f"{path} contains {sign}")
        return None
    if callable(value):
        return ("FUNCTION_UNSUPPORTED", f"{path} contains a callable value")
    if isinstance(value, (list, tuple)):
        seen = active if active is not None else set()
        marker = id(value)
        if marker in seen:
            return ("CYCLE_DETECTED", f"{path} contains a circular reference")
        seen.add(marker)
        try:
            for index, item in enumerate(value):
                problem = _json_problem(
                    item, f"{path}[{index}]", seen, depth + 1, max_depth,
                )
                if problem is not None:
                    return problem
        finally:
            seen.remove(marker)
        return None
    if isinstance(value, Mapping):
        seen = active if active is not None else set()
        marker = id(value)
        if marker in seen:
            return ("CYCLE_DETECTED", f"{path} contains a circular reference")
        keys = list(value.keys())
        for key in keys:
            if not isinstance(key, str):
                return ("INVALID_OBJECT_KEY",
                        f"{path} has a non-string object key")
        seen.add(marker)
        try:
            for key in sorted(keys):
                problem = _json_problem(
                    value[key], f"{path}.{key}", seen, depth + 1, max_depth,
                )
                if problem is not None:
                    return problem
        finally:
            seen.remove(marker)
        return None
    return ("UNSUPPORTED_TYPE",
            f"{path} contains type {type(value).__name__}")


def default_policy() -> dict[str, Any]:
    """Return a fresh copy of the default hardening policy."""
    return {
        "policyVersion": POLICY_VERSION,
        "min_timeout_ms": MIN_TIMEOUT_MS,
        "default_timeout_ms": DEFAULT_TIMEOUT_MS,
        "max_timeout_ms": MAX_TIMEOUT_MS,
        "max_output_bytes": MAX_OUTPUT_BYTES,
        "allowed_languages": list(CANONICAL_LANGUAGES),
        "base_env_allowlist": list(BASE_ENV_ALLOWLIST),
        "toolchain_env": list(TOOLCHAIN_ENV),
        "require_project_root_cwd": True,
    }


def _resolve_policy(
    policy: Mapping[str, Any] | None,
) -> tuple[dict[str, Any], list[Diagnostic]]:
    """Merge policy overrides onto defaults and validate bounds."""
    effective = default_policy()
    diagnostics: list[Diagnostic] = []
    if policy is None:
        return effective, diagnostics
    if not isinstance(policy, Mapping):
        diagnostics.append(_diag(
            "INVALID_POLICY", "policy must be an object when provided",
            field="policy",
        ))
        return effective, diagnostics
    for key in policy:
        if key not in POLICY_KEYS:
            diagnostics.append(_diag(
                "INVALID_POLICY_KEY", f"unknown policy key: {key}",
                field=str(key),
            ))
    for key in ("min_timeout_ms", "default_timeout_ms", "max_timeout_ms",
                "max_output_bytes"):
        if key in policy:
            value = policy[key]
            if isinstance(value, bool) or not isinstance(value, int):
                diagnostics.append(_diag(
                    "INVALID_POLICY", f"{key} must be an integer",
                    field=key,
                ))
            else:
                effective[key] = value
    minimum = effective["min_timeout_ms"]
    default = effective["default_timeout_ms"]
    maximum = effective["max_timeout_ms"]
    if minimum < 1:
        diagnostics.append(_diag(
            "INVALID_POLICY", "min_timeout_ms must be at least 1",
            field="min_timeout_ms",
        ))
    if maximum < minimum:
        diagnostics.append(_diag(
            "INVALID_POLICY", "max_timeout_ms must be at least min_timeout_ms",
            field="max_timeout_ms",
        ))
    if not (minimum <= default <= maximum):
        diagnostics.append(_diag(
            "INVALID_POLICY",
            "default_timeout_ms must lie between min_timeout_ms and max_timeout_ms",
            field="default_timeout_ms",
        ))
    cap = effective["max_output_bytes"]
    if cap < 1 or cap > MAX_OUTPUT_BYTES:
        diagnostics.append(_diag(
            "INVALID_POLICY",
            f"max_output_bytes must be between 1 and {MAX_OUTPUT_BYTES}",
            field="max_output_bytes",
        ))
    if "allowed_languages" in policy:
        requested = policy["allowed_languages"]
        if (
            not isinstance(requested, Sequence)
            or isinstance(requested, (str, bytes))
            or not requested
            or any(_canonical_language(item) is None for item in requested)
        ):
            diagnostics.append(_diag(
                "INVALID_POLICY",
                "allowed_languages must be a non-empty list of supported languages",
                field="allowed_languages",
            ))
        else:
            effective["allowed_languages"] = list(dict.fromkeys(
                _canonical_language(item) for item in requested
            ))
    for key in ("base_env_allowlist", "toolchain_env"):
        if key in policy:
            requested = policy[key]
            if (
                not isinstance(requested, Sequence)
                or isinstance(requested, (str, bytes))
                or any(not isinstance(item, str) or not item for item in requested)
            ):
                diagnostics.append(_diag(
                    "INVALID_POLICY", f"{key} must be a list of variable names",
                    field=key,
                ))
            else:
                effective[key] = list(dict.fromkeys(requested))
    if "require_project_root_cwd" in policy:
        flag = policy["require_project_root_cwd"]
        if not isinstance(flag, bool):
            diagnostics.append(_diag(
                "INVALID_POLICY",
                "require_project_root_cwd must be a boolean",
                field="require_project_root_cwd",
            ))
        elif flag is not True:
            diagnostics.append(_diag(
                "INVALID_POLICY",
                "require_project_root_cwd cannot be disabled by this contract",
                field="require_project_root_cwd",
            ))
    return effective, diagnostics


def filter_environment(
    source: Mapping[str, Any] | None = None,
    *,
    extra_allow: Sequence[str] | None = None,
    include_toolchain: bool = True,
    language: str | None = None,
    inputs: Any = None,
    inputs_file: str | None = None,
    inject_inputs: bool = True,
    policy: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Build an allowlisted child environment and input injection plan."""
    effective, diagnostics = _resolve_policy(policy)
    if source is None:
        source_map: Mapping[str, Any] = {}
    elif isinstance(source, Mapping):
        source_map = source
    else:
        source_map = {}
        diagnostics.append(_diag(
            "INVALID_SOURCE", "source environment must be an object",
            field="source",
        ))
    allow: list[str] = list(effective["base_env_allowlist"])
    if include_toolchain:
        allow.extend(effective["toolchain_env"])
    extra_names: list[str] = []
    if extra_allow is not None:
        if (
            isinstance(extra_allow, Sequence)
            and not isinstance(extra_allow, (str, bytes))
        ):
            for name in extra_allow:
                if not isinstance(name, str) or not ENV_NAME_PATTERN.match(name):
                    diagnostics.append(_diag(
                        "INVALID_ENV_NAME",
                        f"extra_allow name is invalid: {name}",
                        field="extra_allow",
                    ))
                elif name not in extra_names:
                    extra_names.append(name)
        else:
            diagnostics.append(_diag(
                "INVALID_ENV_NAME", "extra_allow must be a list of names",
                field="extra_allow",
            ))
    allow.extend(extra_names)
    allow_set = set(allow)
    kept: list[str] = []
    dropped: list[str] = []
    env: dict[str, str] = {}
    for name in sorted(source_map):
        value = source_map[name]
        if not isinstance(name, str):
            continue
        if name in allow_set and isinstance(value, str):
            kept.append(name)
            env[name] = value
        else:
            dropped.append(name)
            if name in allow_set and not isinstance(value, str):
                diagnostics.append(_diag(
                    "INVALID_ENV_VALUE",
                    f"environment value for {name} must be a string",
                    "warning", field=name,
                ))
    injected: list[str] = []
    canonical = _canonical_language(language)
    transport_language = canonical
    inputs_json: str | None = None
    inputs_file_injected = False
    if inject_inputs:
        input_value = {} if inputs is None else inputs
        problem = _json_problem(input_value, "$.inputs")
        if problem is not None:
            code, message = problem
            diagnostics.append(_diag(
                "INPUTS_NOT_SERIALIZABLE", message, "error", field="inputs",
            ))
        else:
            inputs_json = json.dumps(
                input_value, allow_nan=False, separators=(",", ":"),
                ensure_ascii=False,
            )
            env["MAM_INPUTS"] = inputs_json
            injected.append("MAM_INPUTS")
        for name in sorted(PYTHON_INJECTED_ENV):
            env[name] = PYTHON_INJECTED_ENV[name]
            injected.append(name)
        if inputs_file is not None:
            if not isinstance(inputs_file, str) or not inputs_file.strip():
                diagnostics.append(_diag(
                    "INVALID_INPUTS_FILE",
                    "inputs_file must be a non-empty string when provided",
                    field="inputs_file",
                ))
            elif transport_language in ENV_TRANSPORT_LANGUAGES:
                env["MAM_INPUTS_FILE"] = inputs_file.strip()
                injected.append("MAM_INPUTS_FILE")
                inputs_file_injected = True
            else:
                diagnostics.append(_diag(
                    "INPUTS_FILE_NOT_INJECTED",
                    "MAM_INPUTS_FILE is only injected for shell, powershell, go, and rust",
                    "info", field="inputs_file",
                ))
    final_env = {name: env[name] for name in sorted(env)}
    counts = _counts(diagnostics)
    return {
        "ok": counts["errors"] == 0,
        "policyVersion": effective["policyVersion"],
        "language": canonical,
        "env": final_env,
        "kept": sorted(kept),
        "dropped": sorted(dropped),
        "injected": sorted(injected),
        "inputsJson": inputs_json,
        "transport": {
            "language": transport_language,
            "mode": (
                "object" if canonical in ("python", "javascript", "typescript")
                else ("env" if canonical in ENV_TRANSPORT_LANGUAGES else None)
            ),
            "inputsFileInjected": inputs_file_injected,
        },
        "diagnostics": _serialize_diags(diagnostics),
        "summary": {
            **counts,
            "kept": len(kept),
            "dropped": len(dropped),
            "injected": len(injected),
        },
    }
```

### Policy Evaluation, Limits, and Audit

```python
def _is_absolute(path: str, platform: str) -> bool:
    """Check whether a path is absolute for the selected platform."""
    if platform == "win32":
        return bool(
            re.match(r"^[A-Za-z]:[\\/]", path)
            or path.startswith("\\\\")
            or path.startswith("//")
        )
    return path.startswith("/")


def _normalize_path(path: str, platform: str) -> str:
    """Normalize a path without touching the filesystem."""
    if platform == "win32":
        return ntpath.normpath(path)
    return posixpath.normpath(path)


def _paths_equal(first: str, second: str, platform: str) -> bool:
    """Compare two normalized paths with platform case rules."""
    left = _normalize_path(first, platform)
    right = _normalize_path(second, platform)
    if platform == "win32":
        return left.casefold() == right.casefold()
    return left == right


def _as_bytes(value: Any, label: str, diagnostics: list[Diagnostic]) -> int:
    """Convert a byte count or string measurement into non-negative bytes."""
    if isinstance(value, str):
        return len(value.encode("utf-8"))
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        diagnostics.append(_diag(
            "INVALID_BYTE_COUNT",
            f"{label} must be a non-negative integer or string",
            field=label,
        ))
        return 0
    return value


def check_limits(
    measurement: Mapping[str, Any] | None = None,
    *,
    policy: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate timeout, output caps, measured streams, and duration."""
    effective, diagnostics = _resolve_policy(policy)
    record = measurement if isinstance(measurement, Mapping) else {}
    if measurement is not None and not isinstance(measurement, Mapping):
        diagnostics.append(_diag(
            "INVALID_MEASUREMENT", "measurement must be an object",
            field="measurement",
        ))
    language = _canonical_language(record.get("language"))
    label = language or "runtime"
    raw_timeout = record.get("timeoutMs", record.get("timeout_ms",
                        effective["default_timeout_ms"]))
    minimum = effective["min_timeout_ms"]
    maximum = effective["max_timeout_ms"]
    timeout_valid = not (
        isinstance(raw_timeout, bool)
        or not isinstance(raw_timeout, int)
        or raw_timeout < minimum
        or raw_timeout > maximum
    )
    if not timeout_valid:
        diagnostics.append(_diag(
            "TIMEOUT_OUT_OF_RANGE",
            f"timeoutMs must be an integer from {minimum} to {maximum}",
            field="timeoutMs",
        ))
        timeout_value = effective["default_timeout_ms"]
    else:
        timeout_value = raw_timeout
    raw_cap = record.get("maxOutputBytes", record.get("max_output_bytes",
                      effective["max_output_bytes"]))
    policy_cap = effective["max_output_bytes"]
    cap_valid = not (
        isinstance(raw_cap, bool)
        or not isinstance(raw_cap, int)
        or raw_cap < 1
        or raw_cap > policy_cap
    )
    if not cap_valid:
        diagnostics.append(_diag(
            "OUTPUT_CAP_OUT_OF_RANGE",
            f"maxOutputBytes must be an integer from 1 to {policy_cap}",
            field="maxOutputBytes",
        ))
        cap_value = policy_cap
    else:
        cap_value = raw_cap
    raw_stdout = record.get("stdoutBytes", record.get("stdout_bytes",
                                                    record.get("stdout", 0)))
    raw_stderr = record.get("stderrBytes", record.get("stderr_bytes",
                                                    record.get("stderr", 0)))
    stdout_bytes = _as_bytes(raw_stdout, "stdoutBytes", diagnostics)
    stderr_bytes = _as_bytes(raw_stderr, "stderrBytes", diagnostics)
    raw_duration = record.get("durationMs", record.get("duration_ms"))
    duration_valid = True
    duration_value: float | int | None = None
    if raw_duration is not None:
        if (
            isinstance(raw_duration, bool)
            or not isinstance(raw_duration, (int, float))
            or not math.isfinite(raw_duration)
            or raw_duration < 0
        ):
            diagnostics.append(_diag(
                "INVALID_DURATION",
                "durationMs must be a finite non-negative number",
                field="durationMs",
            ))
            duration_valid = False
        else:
            duration_value = raw_duration
    stdout_exceeded = cap_valid and stdout_bytes > cap_value
    stderr_exceeded = cap_valid and stderr_bytes > cap_value
    if stdout_exceeded:
        diagnostics.append(_diag(
            "OUTPUT_LIMIT_EXCEEDED",
            f"{label} output exceeded {cap_value} bytes",
            field="stdoutBytes",
        ))
    if stderr_exceeded:
        diagnostics.append(_diag(
            "OUTPUT_LIMIT_EXCEEDED",
            f"{label} output exceeded {cap_value} bytes",
            field="stderrBytes",
        ))
    stdout_truncated = record.get("stdoutTruncated", False) is True
    stderr_truncated = record.get("stderrTruncated", False) is True
    if stdout_truncated and not stdout_exceeded:
        diagnostics.append(_diag(
            "TRUNCATION_IS_ERROR",
            f"{label} output exceeded {cap_value} bytes",
            field="stdoutBytes",
        ))
    if stderr_truncated and not stderr_exceeded:
        diagnostics.append(_diag(
            "TRUNCATION_IS_ERROR",
            f"{label} output exceeded {cap_value} bytes",
            field="stderrBytes",
        ))
    timed_out_flag = record.get("timedOut", record.get("timed_out", False)) is True
    duration_exceeded = bool(
        timeout_valid
        and duration_value is not None
        and duration_value > timeout_value
    )
    timeout_exceeded = bool(timed_out_flag or duration_exceeded)
    if timed_out_flag:
        diagnostics.append(_diag(
            "TIMEOUT_EXCEEDED",
            f"{label} execution timed out after {timeout_value}ms",
            field="timedOut",
        ))
    elif duration_exceeded:
        diagnostics.append(_diag(
            "TIME_LIMIT_EXCEEDED",
            f"durationMs {duration_value} exceeds timeoutMs {timeout_value}",
            field="durationMs",
        ))
        timeout_exceeded = True
    counts = _counts(diagnostics)
    within = counts["errors"] == 0
    return {
        "ok": within,
        "withinLimits": within,
        "language": language,
        "limits": {
            "minTimeoutMs": minimum,
            "defaultTimeoutMs": effective["default_timeout_ms"],
            "maxTimeoutMs": maximum,
            "timeoutMs": timeout_value,
            "maxOutputBytes": policy_cap,
            "outputCapBytes": cap_value,
        },
        "usage": {
            "stdoutBytes": stdout_bytes,
            "stderrBytes": stderr_bytes,
            "durationMs": duration_value,
        },
        "exceeded": {
            "stdout": bool(stdout_exceeded or stdout_truncated),
            "stderr": bool(stderr_exceeded or stderr_truncated),
            "timeout": timeout_exceeded,
        },
        "diagnostics": _serialize_diags(diagnostics),
        "summary": {
            **counts,
            "limitChecks": 4,
            "failedChecks": sum(
                1 for flag in (
                    bool(stdout_exceeded or stdout_truncated),
                    bool(stderr_exceeded or stderr_truncated),
                    timeout_exceeded,
                    not (timeout_valid and cap_valid and duration_valid),
                ) if flag
            ),
        },
    }


def evaluate_policy(
    request: Mapping[str, Any] | None,
    *,
    policy: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Evaluate an execution request against the hardening policy."""
    effective, diagnostics = _resolve_policy(policy)
    if not isinstance(request, Mapping):
        diagnostics.append(_diag(
            "INVALID_REQUEST", "request must be an object", field="request",
        ))
        counts = _counts(diagnostics)
        return {
            "ok": False, "allowed": False, "policyVersion": POLICY_VERSION,
            "language": None, "settings": None, "environment": None,
            "diagnostics": _serialize_diags(diagnostics),
            "trustBoundary": TRUST_BOUNDARY, "sandboxed": False,
            "summary": {**counts, "envKept": 0, "envDropped": 0},
        }
    language = _canonical_language(request.get("language"))
    if request.get("language") is None:
        diagnostics.append(_diag(
            "LANGUAGE_REQUIRED", "request must declare a language",
            field="language",
        ))
    elif language is None:
        diagnostics.append(_diag(
            "UNKNOWN_LANGUAGE",
            f"unsupported language: {request.get('language')}",
            field="language",
        ))
    elif language not in effective["allowed_languages"]:
        diagnostics.append(_diag(
            "LANGUAGE_NOT_ALLOWED",
            f"language '{language}' is not allowed by policy",
            field="language",
        ))
    platform = _platform_name(request.get("platform", "linux"))
    project_root = request.get("projectRoot", request.get("project_root"))
    if not isinstance(project_root, str) or not project_root.strip():
        diagnostics.append(_diag(
            "PROJECT_ROOT_INVALID",
            "project_root must be a non-empty absolute path",
            field="project_root",
        ))
        root_value = None
    else:
        root_value = project_root.strip()
        if not _is_absolute(root_value, platform):
            diagnostics.append(_diag(
                "PROJECT_ROOT_INVALID",
                "project_root must be an absolute path",
                field="project_root",
            ))
    cwd = request.get("cwd", root_value if root_value is not None else "")
    cwd_value = None
    if not isinstance(cwd, str) or not cwd.strip():
        diagnostics.append(_diag(
            "CWD_INVALID", "cwd must be a non-empty absolute path",
            field="cwd",
        ))
    elif not _is_absolute(cwd.strip(), platform):
        diagnostics.append(_diag(
            "CWD_INVALID", "cwd must be an absolute path", field="cwd",
        ))
    else:
        cwd_value = cwd.strip()
        if root_value is not None and _is_absolute(root_value, platform):
            if not _paths_equal(cwd_value, root_value, platform):
                diagnostics.append(_diag(
                    "CWD_OUTSIDE_PROJECT_ROOT",
                    "cwd must equal the project root",
                    field="cwd",
                ))
    raw_timeout = request.get("timeoutMs", request.get("timeout_ms",
                          effective["default_timeout_ms"]))
    timeout_valid = not (
        isinstance(raw_timeout, bool)
        or not isinstance(raw_timeout, int)
        or raw_timeout < effective["min_timeout_ms"]
        or raw_timeout > effective["max_timeout_ms"]
    )
    if not timeout_valid:
        diagnostics.append(_diag(
            "TIMEOUT_OUT_OF_RANGE",
            f"timeoutMs must be an integer from {effective['min_timeout_ms']} to {effective['max_timeout_ms']}",
            field="timeoutMs",
        ))
        timeout_value = effective["default_timeout_ms"]
    else:
        timeout_value = raw_timeout
    raw_cap = request.get("maxOutputBytes", request.get("max_output_bytes",
                      effective["max_output_bytes"]))
    cap_valid = not (
        isinstance(raw_cap, bool)
        or not isinstance(raw_cap, int)
        or raw_cap < 1
        or raw_cap > effective["max_output_bytes"]
    )
    if not cap_valid:
        diagnostics.append(_diag(
            "OUTPUT_CAP_OUT_OF_RANGE",
            f"maxOutputBytes must be an integer from 1 to {effective['max_output_bytes']}",
            field="maxOutputBytes",
        ))
        cap_value = effective["max_output_bytes"]
    else:
        cap_value = raw_cap
    command = request.get("command")
    if command is not None:
        if (
            not isinstance(command, str)
            or not command.strip()
            or "\x00" in command
        ):
            diagnostics.append(_diag(
                "INVALID_COMMAND",
                "command must be a non-empty executable string without NUL",
                field="command",
            ))
            command = None
        else:
            command = command.strip()
    argv = request.get("argv", request.get("args"))
    normalized_argv: list[str] = []
    if argv is not None:
        if (
            not isinstance(argv, Sequence)
            or isinstance(argv, (str, bytes))
            or any(
                not isinstance(item, str) or "\x00" in item for item in argv
            )
        ):
            diagnostics.append(_diag(
                "INVALID_ARGV",
                "argv must be an array of strings without NUL",
                field="argv",
            ))
        else:
            normalized_argv = list(argv)
    source_env = request.get("env")
    if source_env is not None and not isinstance(source_env, Mapping):
        diagnostics.append(_diag(
            "INVALID_SOURCE", "request env must be an object", field="env",
        ))
        source_env = {}
    env_result = filter_environment(
        source_env if isinstance(source_env, Mapping) else {},
        extra_allow=request.get("extraAllow", request.get("extra_allow")),
        language=language,
        inputs=request.get("inputs"),
        inputs_file=request.get("inputsFile", request.get("inputs_file")),
        policy=effective,
    )
    for item in env_result["diagnostics"]:
        diagnostics.append(_diag(
            item["code"], item["message"], item["severity"], item["field"],
        ))
    source_text = request.get("source", request.get("source_text"))
    if isinstance(source_text, str) and METADATA_COMMENT.search(source_text):
        diagnostics.append(_diag(
            "METADATA_COMMENT_NOT_ENFORCED",
            "metadata comments @mam:* are reserved and not enforced by mam run",
            "warning", field="source",
        ))
    counts = _counts(diagnostics)
    allowed = counts["errors"] == 0
    settings = {
        "policyVersion": effective["policyVersion"],
        "language": language,
        "platform": platform,
        "projectRoot": root_value,
        "cwd": cwd_value,
        "timeoutMs": timeout_value,
        "maxOutputBytes": cap_value,
        "command": command,
        "argv": normalized_argv,
        "inputsJson": env_result["inputsJson"],
        "inputsTransport": env_result["transport"],
        "requireProjectRootCwd": True,
    }
    return {
        "ok": allowed,
        "allowed": allowed,
        "policyVersion": effective["policyVersion"],
        "language": language,
        "settings": settings,
        "environment": env_result["env"],
        "environmentKeys": sorted(env_result["env"]),
        "droppedEnvNames": env_result["dropped"],
        "injectedEnvNames": env_result["injected"],
        "diagnostics": _serialize_diags(diagnostics),
        "trustBoundary": TRUST_BOUNDARY,
        "sandboxed": False,
        "summary": {
            **counts,
            "envKept": len(env_result["kept"]),
            "envDropped": len(env_result["dropped"]),
            "envInjected": len(env_result["injected"]),
        },
    }


def audit_execution(
    record: Mapping[str, Any] | None,
    *,
    policy: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Build a deterministic, redacted audit record for one execution."""
    effective, diagnostics = _resolve_policy(policy)
    if not isinstance(record, Mapping):
        diagnostics.append(_diag(
            "INVALID_RECORD", "audit record must be an object", field="record",
        ))
        counts = _counts(diagnostics)
        return {
            "ok": False, "auditVersion": "1.0",
            "policyVersion": effective["policyVersion"], "audit": None,
            "diagnostics": _serialize_diags(diagnostics),
            "trustBoundary": TRUST_BOUNDARY, "sandboxed": False,
            "summary": {**counts, "passedChecks": 0},
        }
    language = _canonical_language(record.get("language"))
    status = record.get("status")
    if status not in ("ok", "error"):
        diagnostics.append(_diag(
            "INVALID_STATUS", "status must be 'ok' or 'error'",
            field="status",
        ))
        status_value = "unknown"
    else:
        status_value = status
    error_value = record.get("error")
    if error_value is not None and not isinstance(error_value, str):
        diagnostics.append(_diag(
            "INVALID_ERROR", "error must be a string when present",
            field="error",
        ))
        error_value = None
    if status == "error" and (not isinstance(error_value, str)
                              or not error_value.strip()):
        diagnostics.append(_diag(
            "MISSING_ERROR",
            "error must be a non-empty string when status is 'error'",
            field="error",
        ))
    if status == "ok" and isinstance(error_value, str) and error_value.strip():
        diagnostics.append(_diag(
            "UNEXPECTED_ERROR",
            "error must be absent when status is 'ok'", field="error",
        ))
    platform = _platform_name(record.get("platform", "linux"))
    cwd = record.get("cwd")
    if cwd is not None and (not isinstance(cwd, str) or not cwd.strip()):
        diagnostics.append(_diag(
            "CWD_INVALID", "cwd must be a non-empty string", field="cwd",
        ))
        cwd = None
    project_root = record.get("projectRoot", record.get("project_root"))
    if (
        isinstance(cwd, str) and isinstance(project_root, str)
        and _is_absolute(cwd, platform) and _is_absolute(project_root, platform)
        and not _paths_equal(cwd, project_root, platform)
    ):
        diagnostics.append(_diag(
            "CWD_OUTSIDE_PROJECT_ROOT", "cwd must equal the project root",
            field="cwd",
        ))
    command = record.get("command")
    if command is not None and not isinstance(command, str):
        diagnostics.append(_diag(
            "INVALID_COMMAND", "command must be a string", field="command",
        ))
        command = None
    argv = record.get("argv", [])
    if argv is None:
        argv = []
    if not isinstance(argv, Sequence) or isinstance(argv, (str, bytes)):
        diagnostics.append(_diag(
            "INVALID_ARGV", "argv must be an array of strings", field="argv",
        ))
        argv = []
    limit_request: dict[str, Any] = {
        "language": language,
        "stdout": record.get("stdout", record.get("stdoutBytes", 0)),
        "stderr": record.get("stderr", record.get("stderrBytes", 0)),
        "timedOut": record.get("timedOut", record.get("timed_out", False)),
        "stdoutTruncated": record.get("stdoutTruncated", False),
        "stderrTruncated": record.get("stderrTruncated", False),
    }
    for source_key, target_key in (
        ("timeoutMs", "timeoutMs"), ("timeout_ms", "timeoutMs"),
        ("maxOutputBytes", "maxOutputBytes"),
        ("max_output_bytes", "maxOutputBytes"),
        ("durationMs", "durationMs"), ("duration_ms", "durationMs"),
    ):
        if source_key in record and target_key not in limit_request:
            limit_request[target_key] = record[source_key]
    limit_check = check_limits(limit_request, policy=effective)
    for item in limit_check["diagnostics"]:
        diagnostics.append(_diag(
            item["code"], item["message"], item["severity"], item["field"],
        ))
    env_result = filter_environment(
        record.get("env") if isinstance(record.get("env"), Mapping) else {},
        extra_allow=record.get("extraAllow", record.get("extra_allow")),
        language=language,
        inputs=record.get("inputs"),
        inputs_file=record.get("inputsFile", record.get("inputs_file")),
        policy=effective,
    )
    for item in env_result["diagnostics"]:
        diagnostics.append(_diag(
            item["code"], item["message"], item["severity"], item["field"],
        ))
    source_text = record.get("source")
    if isinstance(source_text, str) and METADATA_COMMENT.search(source_text):
        diagnostics.append(_diag(
            "METADATA_COMMENT_NOT_ENFORCED",
            "metadata comments @mam:* are reserved and not enforced by mam run",
            "warning", field="source",
        ))
    redacted = {
        "language": language,
        "status": status_value,
        "command": command,
        "argvCount": len(argv),
        "argvRedacted": True,
        "cwd": cwd,
        "projectRoot": project_root if isinstance(project_root, str) else None,
        "timeoutMs": limit_check["limits"]["timeoutMs"],
        "maxOutputBytes": limit_check["limits"]["outputCapBytes"],
        "durationMs": limit_check["usage"]["durationMs"],
        "stdoutBytes": limit_check["usage"]["stdoutBytes"],
        "stderrBytes": limit_check["usage"]["stderrBytes"],
        "error": (
            error_value.strip()
            if isinstance(error_value, str) and error_value.strip() else None
        ),
    }
    digest_source = json.dumps(
        redacted, sort_keys=True, separators=(",", ":"), ensure_ascii=False,
    )
    digest = hashlib.sha256(digest_source.encode("utf-8")).hexdigest()
    audit = {
        **redacted,
        "envKeptKeys": env_result["kept"],
        "envInjectedKeys": env_result["injected"],
        "envDroppedNames": env_result["dropped"],
        "trustBoundary": TRUST_BOUNDARY,
        "sandboxed": False,
    }
    counts = _counts(diagnostics)
    passed_checks = 0
    if status_value in ("ok", "error"):
        passed_checks += 1
    if not any(item.code == "CWD_OUTSIDE_PROJECT_ROOT" for item in diagnostics):
        passed_checks += 1
    if limit_check["withinLimits"]:
        passed_checks += 1
    if env_result["ok"]:
        passed_checks += 1
    ok = counts["errors"] == 0
    return {
        "ok": ok,
        "auditVersion": "1.0",
        "policyVersion": effective["policyVersion"],
        "digest": digest,
        "audit": audit,
        "limits": limit_check["limits"],
        "usage": limit_check["usage"],
        "diagnostics": _serialize_diags(diagnostics),
        "trustBoundary": TRUST_BOUNDARY,
        "sandboxed": False,
        "summary": {
            **counts,
            "passedChecks": passed_checks,
            "totalChecks": 4,
            "envKept": len(env_result["kept"]),
            "envDropped": len(env_result["dropped"]),
        },
    }
```

## Guarantees

- `filter_environment` returns only allowlisted variables plus documented
  injected variables. Dropped variable values never appear in the envelope.
- `evaluate_policy` never returns a secret value from a dropped variable in any
  field; `droppedEnvNames` contains names only.
- Project-root and cwd checks are filesystem-free and cross-platform
  deterministic using platform path normalization; Windows comparison is
  case-insensitive.
- Timeout and output limits are validated before execution; boundary values are
  inclusive, and exceeding any bound yields a deterministic error diagnostic.
- Truncation flags always produce an error and are never silently accepted.
- `audit_execution` keeps raw argv values and environment values out of the
  audit, includes a deterministic SHA-256 digest, and contains no wall-clock
  timestamps.
- Every function returns JSON-compatible values and treats arbitrary input
  without raising.
- The trust-boundary disclaimer is present in evaluation and audit envelopes
  and `sandboxed` is always false.

## Compatibility Window

- Policy version `1.0` corresponds to MAM runtime `1.0.0`, the LIR default
  environment allowlist, and the toolchain allowlist in
  `cli/src/commands/codeblock-runtime.ts`.
- Default timeout remains 30000 ms with maximum 300000 ms; default and maximum
  per-stream output cap remain 1048576 bytes (1 MiB).
- Injected variable names and the env-transport language set are stable:
  `MAM_INPUTS` and Python encoding variables for all languages,
  `MAM_INPUTS_FILE` for Shell, PowerShell, Go, and Rust.
- Policy override keys are additive across minor versions; unknown keys are
  rejected until documented in a release.
- Audit version `1.1` may add fields without changing existing values; digest
  inputs are stable within this major version.

## Breaking Change Policy

- Changing the allowlist, injection names, default limits, or trust-boundary
  semantics requires a major version bump of this contract and matching updates
  to contracts, runtime-matrix, and codeblock-contract.
- Lowering the 1 MiB output cap, raising the maximum timeout, or allowing
  non-project-root working directories is a breaking weakening of the policy.
- Removing audit fields, changing digest inputs, or including raw argv or
  environment values in audits is a breaking privacy change.
- Adding new redacted fields or new warning/info diagnostics is backward
  compatible within the same major version.
- Policy disclaimers must remain explicit: the hardening model must never be
  described as an OS sandbox.

## Tests

```python
def test_default_policy_and_allowlists():
    policy = default_policy()
    assert policy["policyVersion"] == "1.0"
    assert policy["min_timeout_ms"] == 1
    assert policy["default_timeout_ms"] == 30_000
    assert policy["max_timeout_ms"] == 300_000
    assert policy["max_output_bytes"] == 1_048_576
    assert policy["require_project_root_cwd"] is True
    for name in ("PATH", "Path", "PATHEXT", "SystemRoot", "TEMP", "HOME",
                 "LANG", "LC_ALL", "TZ", "APPDATA", "LOCALAPPDATA"):
        assert name in policy["base_env_allowlist"]
    for name in ("GOROOT", "GOPATH", "CARGO_HOME", "RUSTUP_HOME",
                 "VIRTUAL_ENV", "ProgramFiles(x86)", "ComSpec"):
        assert name in policy["toolchain_env"]
    assert "SECRET_TOKEN" not in policy["base_env_allowlist"]
    assert "not an OS sandbox" in TRUST_BOUNDARY
    policy["allowed_languages"].append("mutated")
    assert "mutated" not in default_policy()["allowed_languages"]


def test_filter_environment_allowlist_and_injection():
    source = {
        "PATH": "/usr/bin",
        "Path": "C:/Windows",
        "SystemRoot": "C:/Windows",
        "GOROOT": "/usr/local/go",
        "APP_SECRET": "hidden-value-123",
        "REQUEST_TOKEN": "token-value-456",
        "NODE_OPTIONS": "--max-old-space-size=512",
        "NON_STRING": 7,
    }
    filtered = filter_environment(
        source,
        language="python",
        inputs={"labels": ["Bug", "docs"], "weight": 4},
        extra_allow=["NODE_OPTIONS"],
    )
    assert filtered["ok"] is True
    assert filtered["env"]["PATH"] == "/usr/bin"
    assert filtered["env"]["GOROOT"] == "/usr/local/go"
    assert filtered["env"]["NODE_OPTIONS"] == "--max-old-space-size=512"
    assert filtered["env"]["MAM_INPUTS"] == '{"labels":["Bug","docs"],"weight":4}'
    assert filtered["env"]["PYTHONIOENCODING"] == "utf-8"
    assert filtered["env"]["PYTHONUTF8"] == "1"
    assert "MAM_INPUTS_FILE" not in filtered["env"]
    assert filtered["kept"] == [
        "GOROOT", "NODE_OPTIONS", "PATH", "Path", "SystemRoot",
    ]
    assert filtered["dropped"] == ["APP_SECRET", "NON_STRING", "REQUEST_TOKEN"]
    assert filtered["injected"] == [
        "MAM_INPUTS", "PYTHONIOENCODING", "PYTHONUTF8",
    ]
    dumped = json.dumps(filtered)
    assert "hidden-value-123" not in dumped
    assert "token-value-456" not in dumped
    assert filtered["transport"]["mode"] == "object"
    no_inputs = filter_environment(
        source, language="shell", extra_allow=["NODE_OPTIONS"],
        inject_inputs=False,
    )
    assert no_inputs["env"]["GOROOT"] == "/usr/local/go"
    assert no_inputs["env"]["PATH"] == "/usr/bin"
    assert "NODE_OPTIONS" in no_inputs["env"]
    assert "MAM_INPUTS" not in no_inputs["env"]
    assert "PYTHONUTF8" not in no_inputs["env"]
    assert "APP_SECRET" not in no_inputs["env"]
    shell = filter_environment(
        source, language="bash", inputs={"k": "v"},
        inputs_file="/tmp/inputs.json",
    )
    assert shell["env"]["MAM_INPUTS_FILE"] == "/tmp/inputs.json"
    assert shell["env"]["MAM_INPUTS"] == '{"k":"v"}'
    assert shell["transport"]["inputsFileInjected"] is True
    python_file = filter_environment(
        source, language="python", inputs_file="/tmp/inputs.json",
    )
    assert "MAM_INPUTS_FILE" not in python_file["env"]
    assert python_file["diagnostics"][-1]["code"] == "INPUTS_FILE_NOT_INJECTED"
    defaults = filter_environment(language="go")
    assert defaults["env"]["MAM_INPUTS"] == "{}"
    assert defaults["env"]["PYTHONUTF8"] == "1"


def test_filter_environment_rejects_bad_inputs():
    bad_inputs = filter_environment(
        {"PATH": "/usr/bin"}, language="python",
        inputs={"value": float("nan")},
    )
    assert bad_inputs["ok"] is False
    assert "MAM_INPUTS" not in bad_inputs["env"]
    assert bad_inputs["diagnostics"][0]["code"] == "INPUTS_NOT_SERIALIZABLE"
    callable_input = filter_environment(language="python", inputs={"fn": len})
    assert callable_input["ok"] is False
    cyclic: list[Any] = []
    cyclic.append(cyclic)
    cycle = filter_environment(language="python", inputs={"loop": cyclic})
    assert cycle["ok"] is False
    assert cycle["diagnostics"][0]["code"] == "INPUTS_NOT_SERIALIZABLE"
    assert "circular reference" in cycle["diagnostics"][0]["message"]
    bad_extra = filter_environment(
        {}, language="python", extra_allow=["GOOD_NAME", "bad-name", 4],
    )
    assert bad_extra["ok"] is False
    codes = [item["code"] for item in bad_extra["diagnostics"]]
    assert codes.count("INVALID_ENV_NAME") == 2
    bad_source = filter_environment(["not", "a", "mapping"])
    assert bad_source["ok"] is False
    assert bad_source["diagnostics"][0]["code"] == "INVALID_SOURCE"
    non_string = filter_environment({"PATH": 9}, language="python")
    assert non_string["ok"] is True
    assert "PATH" not in non_string["env"]
    assert "PATH" in non_string["dropped"]
    assert non_string["diagnostics"][0]["severity"] == "warning"
    invalid_file = filter_environment(
        {}, language="shell", inputs_file="   ",
    )
    assert invalid_file["ok"] is False
    assert invalid_file["diagnostics"][0]["code"] == "INVALID_INPUTS_FILE"
```

```python
def test_evaluate_policy_accepts_valid_request():
    request = {
        "language": "python",
        "platform": "win32",
        "projectRoot": "C:/work/demo",
        "cwd": "c:/work/demo/",
        "timeoutMs": 5000,
        "maxOutputBytes": 4096,
        "command": "C:/Python312/python.exe",
        "argv": ["main.py"],
        "inputs": {"labels": ["Bug"], "weight": 4},
        "env": {
            "PATH": "C:/Windows/System32",
            "APP_SECRET": "do-not-copy",
            "GOROOT": "C:/Go",
        },
        "source": "def run():\n    return 1\n",
    }
    report = evaluate_policy(request)
    assert report["ok"] is True
    assert report["allowed"] is True
    assert report["language"] == "python"
    assert report["settings"]["cwd"] == "c:/work/demo/"
    assert report["settings"]["timeoutMs"] == 5000
    assert report["settings"]["maxOutputBytes"] == 4096
    assert report["settings"]["command"] == "C:/Python312/python.exe"
    assert report["settings"]["argv"] == ["main.py"]
    assert report["settings"]["inputsJson"] == '{"labels":["Bug"],"weight":4}'
    assert report["environment"]["MAM_INPUTS"] == '{"labels":["Bug"],"weight":4}'
    assert report["environmentKeys"] == sorted(report["environment"])
    assert "APP_SECRET" in report["droppedEnvNames"]
    assert "do-not-copy" not in json.dumps(report)
    assert report["sandboxed"] is False
    assert "not an OS sandbox" in report["trustBoundary"]
    assert report["summary"]["envDropped"] == 1
    assert report["summary"]["errors"] == 0
    default_cwd = evaluate_policy({
        "language": "go", "platform": "linux",
        "projectRoot": "/srv/project",
    })
    assert default_cwd["allowed"] is True
    assert default_cwd["settings"]["cwd"] == "/srv/project"
    assert default_cwd["settings"]["timeoutMs"] == 30_000
    assert default_cwd["settings"]["maxOutputBytes"] == 1_048_576
    assert default_cwd["environment"]["MAM_INPUTS"] == "{}"


def test_evaluate_policy_diagnostics_and_warnings():
    valid = {
        "language": "python", "platform": "linux",
        "projectRoot": "/srv/project",
    }
    warning = evaluate_policy({
        **valid,
        "source": "# @mam:timeout=30s\n# @mam:memory=256MB\nx = 1\n",
    })
    assert warning["allowed"] is True
    assert warning["diagnostics"][0]["code"] == "METADATA_COMMENT_NOT_ENFORCED"
    assert warning["diagnostics"][0]["severity"] == "warning"
    cases = [
        ({**valid, "language": "cobol"}, "UNKNOWN_LANGUAGE"),
        ({**valid, "projectRoot": "relative/path"}, "PROJECT_ROOT_INVALID"),
        ({**valid, "cwd": "/srv/other"}, "CWD_OUTSIDE_PROJECT_ROOT"),
        ({**valid, "cwd": "relative"}, "CWD_INVALID"),
        ({**valid, "timeoutMs": 0}, "TIMEOUT_OUT_OF_RANGE"),
        ({**valid, "timeoutMs": 300_001}, "TIMEOUT_OUT_OF_RANGE"),
        ({**valid, "maxOutputBytes": 0}, "OUTPUT_CAP_OUT_OF_RANGE"),
        ({**valid, "maxOutputBytes": 1_048_577}, "OUTPUT_CAP_OUT_OF_RANGE"),
        ({**valid, "command": "  "}, "INVALID_COMMAND"),
        ({**valid, "command": "bad\x00cmd"}, "INVALID_COMMAND"),
        ({**valid, "argv": "python main.py"}, "INVALID_ARGV"),
        ({**valid, "argv": ["ok", 4]}, "INVALID_ARGV"),
        ({**valid, "env": ["PATH"]}, "INVALID_SOURCE"),
        ({"platform": "linux", "projectRoot": "/srv/project"},
         "LANGUAGE_REQUIRED"),
        ({**valid, "timeoutMs": True}, "TIMEOUT_OUT_OF_RANGE"),
    ]
    for request, expected in cases:
        report = evaluate_policy(request)
        assert report["ok"] is False, expected
        assert report["allowed"] is False, expected
        codes = [item["code"] for item in report["diagnostics"]]
        assert expected in codes, (expected, codes)
    not_mapping = evaluate_policy("bad")  # type: ignore[arg-type]
    assert not_mapping["ok"] is False
    assert not_mapping["diagnostics"][0]["code"] == "INVALID_REQUEST"
    restricted = evaluate_policy(
        {**valid, "maxOutputBytes": 4096},
        policy={"max_output_bytes": 2048},
    )
    assert restricted["allowed"] is False
    assert restricted["diagnostics"][0]["code"] == "OUTPUT_CAP_OUT_OF_RANGE"
    bad_policy = evaluate_policy(
        valid, policy={"max_timeout_ms": 100, "default_timeout_ms": 200,
                       "unknown_key": 1, "max_output_bytes": 2_000_000},
    )
    assert bad_policy["allowed"] is False
    codes = [item["code"] for item in bad_policy["diagnostics"]]
    assert "INVALID_POLICY_KEY" in codes
    assert "INVALID_POLICY" in codes
    narrowed_language = evaluate_policy(
        {**valid, "language": "rust"},
        policy={"allowed_languages": ["python"]},
    )
    assert narrowed_language["allowed"] is False
    assert narrowed_language["diagnostics"][0]["code"] == "LANGUAGE_NOT_ALLOWED"
    escape = evaluate_policy({
        "language": "python", "platform": "linux",
        "projectRoot": "/srv/project",
        "cwd": "/srv/project/../other",
    })
    assert escape["allowed"] is False
    assert "CWD_OUTSIDE_PROJECT_ROOT" in [
        item["code"] for item in escape["diagnostics"]
    ]


def test_check_limits_boundaries_and_violations():
    ok = check_limits({
        "language": "python", "timeoutMs": 1000,
        "maxOutputBytes": 100, "stdoutBytes": 100,
        "stderrBytes": 100, "durationMs": 1000,
    })
    assert ok["ok"] is True
    assert ok["withinLimits"] is True
    assert ok["limits"]["outputCapBytes"] == 100
    assert ok["usage"]["stdoutBytes"] == 100
    assert ok["exceeded"] == {"stdout": False, "stderr": False, "timeout": False}
    over_out = check_limits({
        "language": "python", "timeoutMs": 1000,
        "maxOutputBytes": 100, "stdoutBytes": 101,
    })
    assert over_out["ok"] is False
    assert over_out["exceeded"]["stdout"] is True
    assert over_out["diagnostics"][0]["code"] == "OUTPUT_LIMIT_EXCEEDED"
    assert over_out["diagnostics"][0]["message"] == "python output exceeded 100 bytes"
    over_err = check_limits({
        "language": "js", "maxOutputBytes": 5, "stderr": "123456",
    })
    assert over_err["ok"] is False
    assert over_err["language"] == "javascript"
    assert over_err["exceeded"]["stderr"] is True
    assert over_err["diagnostics"][0]["message"] == "javascript output exceeded 5 bytes"
    late = check_limits({
        "language": "go", "timeoutMs": 50, "durationMs": 51,
    })
    assert late["ok"] is False
    assert late["exceeded"]["timeout"] is True
    assert late["diagnostics"][0]["code"] == "TIME_LIMIT_EXCEEDED"
    timed_out = check_limits({
        "language": "shell", "timeoutMs": 50, "timedOut": True,
    })
    assert timed_out["ok"] is False
    assert timed_out["diagnostics"][0]["code"] == "TIMEOUT_EXCEEDED"
    assert timed_out["diagnostics"][0]["message"] == "shell execution timed out after 50ms"
    truncated = check_limits({
        "language": "rust", "maxOutputBytes": 1000, "stdoutBytes": 10,
        "stdoutTruncated": True,
    })
    assert truncated["ok"] is False
    assert truncated["exceeded"]["stdout"] is True
    assert truncated["diagnostics"][0]["code"] == "TRUNCATION_IS_ERROR"
    bad = check_limits({
        "language": "python", "timeoutMs": 0, "maxOutputBytes": 2_000_000,
        "stdoutBytes": -1, "durationMs": float("nan"),
    })
    assert bad["ok"] is False
    codes = {item["code"] for item in bad["diagnostics"]}
    assert {"TIMEOUT_OUT_OF_RANGE", "OUTPUT_CAP_OUT_OF_RANGE",
            "INVALID_BYTE_COUNT", "INVALID_DURATION"} <= codes
    bad_type = check_limits("bad")  # type: ignore[arg-type]
    assert bad_type["ok"] is False
    assert bad_type["diagnostics"][0]["code"] == "INVALID_MEASUREMENT"
    capped = check_limits(
        {"language": "python", "maxOutputBytes": 4096, "stdoutBytes": 4096},
        policy={"max_output_bytes": 2048},
    )
    assert capped["ok"] is False
    assert capped["diagnostics"][0]["code"] == "OUTPUT_CAP_OUT_OF_RANGE"


def test_audit_execution_redaction_and_checks():
    record = {
        "language": "bash",
        "platform": "linux",
        "status": "ok",
        "command": "/bin/bash",
        "argv": ["-c", "echo hidden-argument-token"],
        "cwd": "/srv/project",
        "projectRoot": "/srv/project",
        "timeoutMs": 1000,
        "maxOutputBytes": 512,
        "durationMs": 120,
        "stdout": "ok\n",
        "stderr": "",
        "inputs": {"x": 1},
        "env": {
            "PATH": "/usr/bin",
            "GOROOT": "/usr/local/go",
            "APP_SECRET": "top-secret-env-value",
        },
        "source": "echo ok\n",
    }
    audit = audit_execution(record)
    assert audit["ok"] is True
    assert audit["policyVersion"] == "1.0"
    assert audit["audit"]["language"] == "shell"
    assert audit["audit"]["status"] == "ok"
    assert audit["audit"]["command"] == "/bin/bash"
    assert audit["audit"]["argvCount"] == 2
    assert audit["audit"]["argvRedacted"] is True
    assert audit["audit"]["durationMs"] == 120
    assert audit["audit"]["stdoutBytes"] == 3
    assert audit["audit"]["stderrBytes"] == 0
    assert audit["audit"]["envKeptKeys"] == ["GOROOT", "PATH"]
    assert "APP_SECRET" in audit["audit"]["envDroppedNames"]
    assert "MAM_INPUTS" in audit["audit"]["envInjectedKeys"]
    assert len(audit["digest"]) == 64
    dumped = json.dumps(audit)
    assert "top-secret-env-value" not in dumped
    assert "hidden-argument-token" not in dumped
    assert audit["sandboxed"] is False
    assert "not an OS sandbox" in audit["trustBoundary"]
    assert audit["summary"]["passedChecks"] == 4
    assert audit["usage"]["durationMs"] == 120
    repeated = audit_execution(record)
    assert repeated == audit
    failed = audit_execution({
        "language": "python", "status": "error",
        "error": "python execution timed out after 1000ms",
        "cwd": "/srv/project", "projectRoot": "/srv/project",
        "timeoutMs": 1000, "durationMs": 1200, "timedOut": True,
    })
    assert failed["ok"] is False
    codes = {item["code"] for item in failed["diagnostics"]}
    assert {"TIMEOUT_EXCEEDED"} <= codes
    inconsistent = audit_execution({
        "language": "python", "status": "ok",
        "error": "unexpected boom", "cwd": "/srv/other",
        "projectRoot": "/srv/project",
    })
    assert inconsistent["ok"] is False
    codes = {item["code"] for item in inconsistent["diagnostics"]}
    assert {"UNEXPECTED_ERROR", "CWD_OUTSIDE_PROJECT_ROOT"} <= codes
    missing_error = audit_execution({
        "language": "python", "status": "error",
    })
    assert missing_error["ok"] is False
    assert "MISSING_ERROR" in [
        item["code"] for item in missing_error["diagnostics"]
    ]
    bad = audit_execution("bad")  # type: ignore[arg-type]
    assert bad["ok"] is False
    assert bad["diagnostics"][0]["code"] == "INVALID_RECORD"
    metadata = audit_execution({
        "language": "python", "status": "ok",
        "cwd": "/srv/project", "projectRoot": "/srv/project",
        "source": "# @mam:timeout=5s\n",
    })
    assert metadata["ok"] is True
    assert metadata["diagnostics"][0]["code"] == "METADATA_COMMENT_NOT_ENFORCED"
    digest_changed = audit_execution({**record, "durationMs": 121})
    assert digest_changed["digest"] != audit["digest"]


_SANDBOX_TEST_FUNCTIONS = [
    test_default_policy_and_allowlists,
    test_filter_environment_allowlist_and_injection,
    test_filter_environment_rejects_bad_inputs,
    test_evaluate_policy_accepts_valid_request,
    test_evaluate_policy_diagnostics_and_warnings,
    test_check_limits_boundaries_and_violations,
    test_audit_execution_redaction_and_checks,
]

for _sandbox_test in _SANDBOX_TEST_FUNCTIONS:
    _sandbox_test()
print(f"PASS: {len(_SANDBOX_TEST_FUNCTIONS)} sandbox policy tests")
```

## Examples

### Filter an Environment and Inspect Dropped Names

```python
filtered = filter_environment(
    {"PATH": "/usr/bin", "GOROOT": "/go", "APP_SECRET": "hidden"},
    language="python",
    inputs={"labels": ["Bug"], "weight": 4},
)
print(filtered["ok"], filtered["kept"], filtered["dropped"])
print(filtered["env"]["MAM_INPUTS"])
```

### Evaluate a Valid Request and a Path Escape

```python
base = {
    "language": "go", "platform": "linux",
    "projectRoot": "/srv/project",
    "timeoutMs": 10000, "maxOutputBytes": 65536,
}
approved = evaluate_policy(base)
denied = evaluate_policy({**base, "cwd": "/srv/project/../secret"})
print(approved["allowed"], approved["settings"]["timeoutMs"])
print(denied["allowed"], [d["code"] for d in denied["diagnostics"]])
```

### Check Limits and Audit an Execution

```python
limits = check_limits({
    "language": "python", "timeoutMs": 1000,
    "maxOutputBytes": 1024, "stdoutBytes": 1025,
})
audit = audit_execution({
    "language": "python", "status": "ok",
    "cwd": "/srv/project", "projectRoot": "/srv/project",
    "timeoutMs": 1000, "maxOutputBytes": 1024,
    "durationMs": 250, "stdout": "ok\n",
    "env": {"PATH": "/usr/bin", "APP_SECRET": "hidden"},
})
print(limits["ok"], limits["exceeded"])
print(audit["ok"], audit["audit"]["envDroppedNames"], len(audit["digest"]))
```

## Conformance

- [ ] Frontmatter preserves id `multilang-sandbox-policy`, name
  `Code Block Hardening Policy`, version `2.0.0`, type `contract`, author
  `MAM Team`, license `MIT`, runtime `python >=3.12`, tags
  `example`/`multilang`/`sandbox`, empty dependencies, capabilities
  `evaluate_policy`, `filter_environment`, `check_limits`, `audit_execution`,
  and filesystem read permission.
- [ ] `filter_environment` allows only the base and toolchain allowlists plus
  explicit extra names, reports dropped names without values, injects
  MAM_INPUTS and Python encoding variables, and injects MAM_INPUTS_FILE only
  for env-transport languages.
- [ ] `evaluate_policy` validates language, absolute project root, cwd equal to
  the root, command and argv shapes, timeout bounds, output cap bounds, source
  environment, and JSON inputs; it warns on reserved metadata comments and
  always includes the trust-boundary disclaimer.
- [ ] `check_limits` accepts exact boundary values and rejects timeout, output
  overflow, truncation flags, invalid byte counts, and invalid durations with
  deterministic messages.
- [ ] `audit_execution` produces deterministic redacted records with a SHA-256
  digest, environment key lists without values, argument counts without raw
  arguments, and consistent status diagnostics.
- [ ] Policy overrides cannot weaken limits beyond contract bounds and unknown
  policy keys are rejected.
- [ ] All Python tests pass when Python fences under `## Python` and `## Tests`
  execute in document order and print `PASS`.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Request is not an object | `INVALID_REQUEST` | Pass a request mapping with language and project root |
| Unknown or disallowed language | `UNKNOWN_LANGUAGE`, `LANGUAGE_NOT_ALLOWED` | Use a supported language allowed by policy |
| Project root is relative or malformed | `PROJECT_ROOT_INVALID` | Supply an absolute project root path |
| Working directory differs from root | `CWD_OUTSIDE_PROJECT_ROOT` | Run processes with cwd set to the project root |
| Invalid command or argument vector | `INVALID_COMMAND`, `INVALID_ARGV` | Use a non-empty executable and an array of string arguments |
| Timeout outside policy bounds | `TIMEOUT_OUT_OF_RANGE` | Use 1 to 300000 milliseconds within policy overrides |
| Output cap above 1 MiB | `OUTPUT_CAP_OUT_OF_RANGE` | Keep maxOutputBytes within 1 to 1048576 bytes |
| Inputs contain NaN or unsupported values | `INPUTS_NOT_SERIALIZABLE` | Pass only JSON-compatible finite inputs |
| Extra allowlist name is invalid | `INVALID_ENV_NAME` | Use names matching `[A-Za-z_][A-Za-z0-9_]*` |
| Stream exceeds output cap | `OUTPUT_LIMIT_EXCEEDED`, `TRUNCATION_IS_ERROR` | Reduce logging; truncation is an error |
| Duration exceeds timeout | `TIME_LIMIT_EXCEEDED`, `TIMEOUT_EXCEEDED` | Optimize code or increase timeout within bounds |
| Record status and error disagree | `MISSING_ERROR`, `UNEXPECTED_ERROR` | Set error exactly when status is error |

## Quick Reference

| Task | Function |
|------|----------|
| Evaluate an execution request | `evaluate_policy(request, policy=None)` |
| Filter and inject environment | `filter_environment(source, language=..., inputs=..., ...)` |
| Check timeout and output limits | `check_limits(measurement, policy=None)` |
| Audit one execution record | `audit_execution(record, policy=None)` |
| Fresh default policy | `default_policy()` |
| Default and maximum timeout | `DEFAULT_TIMEOUT_MS`, `MAX_TIMEOUT_MS` |
| Output cap | `MAX_OUTPUT_BYTES` (1 MiB) |
| Base allowlist | `BASE_ENV_ALLOWLIST` |
| Toolchain allowlist | `TOOLCHAIN_ENV` |
| Trust-boundary text | `TRUST_BOUNDARY` |

## Related Modules

- [Multilang Contracts](./contracts.mam) defines the execution contract,
  result marker, failure taxonomy, and output shapes this policy hardens.
- [Runtime Matrix Module](./runtime-matrix.mam) selects runtime commands whose
  toolchain variables are allowed through this policy's environment filter.
- [Code Block Execution Contract](./codeblock-contract.mam) builds process
  plans with the same timeout and output-cap bounds defined here.
- [Execution Result Validator](./result-validator.mam) validates execution
  records that audits summarize without copying raw arguments or environment
  values.
- [Multilang Demo](../system.mam) runs trusted Python and JavaScript blocks
  under these hardening controls.
- [Multilang README](../README.md) states the trust-boundary disclaimer and
  override environment variables.

## References

- [Code Blocks Guide](../../../../docs/guides/codeblocks.md)
- [Multilang Demo System](../system.mam)
- [Code Block Runtime Implementation](../../../../cli/src/commands/codeblock-runtime.ts)
- [LIR Environment Filtering](../../../../runtime/src/lir/env.ts)
- [LIR Policy Defaults](../../../../runtime/src/lir/types.ts)
- [MAM Specification](../../../../spec/SPEC.md)
