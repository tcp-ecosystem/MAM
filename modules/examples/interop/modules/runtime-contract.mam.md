---
# MAM Metadata
id: interop-runtime-contract
name: LIR Runtime Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  Defines the runtime contract for the Language Interoperability Runtime:
  Python and Node runtime profiles, deterministic probe normalization,
  capability checks for Python and TypeScript, and version compatibility
  reports against declared runtime requirements.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interop
  - lir
  - runtime

dependencies: []

capabilities:
  - probe_runtime
  - describe_runtime
  - check_capabilities
  - compatibility_report

permissions:
  filesystem:
    - read
---

# LIR Runtime Contract

A runtime probe answers one question: can this host execute the declared
implementation language right now? This contract fixes the shape of that
answer, the static profiles of the first-party adapters, and the policy for
comparing observed runtime versions with declared requirements.

## Purpose

Describe the Python and Node runtime profiles used by LIR, normalize raw
probe observations into deterministic JSON, decide whether a set of required
languages and features is runnable, and evaluate version constraints such as
`python: ">=3.12"` or `typescript: ">=22.6"`.

The Python reference is offline and side-effect free. It does not spawn
interpreters or inspect the host; callers supply probe observations obtained
from the runtime and receive a pure, auditable compatibility verdict. This
keeps CI tests deterministic while matching the real adapter behavior in
`runtime/src/lir/adapters/python.ts` and `node.ts`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| observation | object | Yes | One probe result with `adapter`, `languages`, `available`, and optional `version`, `command`, `reason`, `typescript` |
| requested_languages | list | No | Languages that must be runnable for `probe_runtime` to return `ok: true` |
| language | string | Yes | Language or adapter key for `describe_runtime`: `python`, `javascript`, `typescript`, or `node` |
| platform | string | No | `posix` or `win32`, selecting Python interpreter candidate order |
| probes | list | Yes | Probe observations used by capability and compatibility checks |
| required_languages | list | Yes | Canonical languages that must be runnable |
| required_features | list | No | Feature names from the feature catalog |
| requirements | object | Yes | Version constraints keyed by `python`, `node`, `javascript`, or `typescript` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when the observation is valid and the requested check passes |
| code | string or null | First `LIR_*` code when `ok` is false, otherwise null |
| errors | list | Structured diagnostics `{field, code, message}` |
| probe | object | Normalized probe with explicit nulls for absent optional fields |
| runnable | list | Canonical languages this probe can actually execute |
| runtime | object | Static runtime profile returned by `describe_runtime` |
| missing | list | Unsatisfied languages, features, or version constraints with codes |
| checks | list | One ordered compatibility check per requirement key |
| compatible | boolean | Convenience alias for `ok` on compatibility reports |

## Capabilities

### probe_runtime

Normalize a raw adapter probe result and compute the exact set of runnable
languages. The Python adapter supports only `python`; the Node adapter
supports `javascript` always when available and `typescript` only when its
probe reports `typescript: true`. When `requested_languages` is supplied,
each requested language must appear in the runnable set or the result fails
with `LIR_RUNTIME_MISSING` and a concrete reason.

### describe_runtime

Return the static runtime profile for a language or adapter key: adapter
name, adapter languages, default export, minimum supported version, executable
candidate order, override environment variable and CLI flag, protocol
constants, TypeScript type-stripping requirements, and adapter notes. Unknown
languages fail with `LIR_LANGUAGE_NOT_ALLOWED`.

### check_capabilities

Combine a list of probe observations to decide whether every required
language and feature is runnable. A missing probe for a needed adapter is
reported as `LIR_ADAPTER_MISSING`; a probe that is unavailable, too old for
TypeScript stripping, or missing a runnable language is reported as
`LIR_RUNTIME_MISSING`. Feature names are checked against the fixed catalog
`python.async`, `python.utf8`, `javascript.esm`, and
`typescript.type_stripping`.

### compatibility_report

Evaluate version constraints for requested runtime keys. Keys map to probe
adapters: `python` uses adapter `python`, `node` and `javascript` use adapter
`node` and its Node version, and `typescript` uses adapter `node` and also
requires `typescript: true`. Constraints support `>=`, `<=`, `==`, `!=`,
`>`, and `<`, combined with commas or whitespace as logical AND. A failed
constraint reports `LIR_RUNTIME_MISSING` with observed version and required
constraint.

## Guarantees

- Probe normalization never trusts the caller's `available` flag alone:
  adapter identity, language list equality, version format, reason presence,
  and TypeScript support are all validated.
- An available Node probe that reports TypeScript support must have Node
  version 22.6 or newer; older versions fail validation with `LIR_PROTOCOL`.
- Normalized probe objects always contain every key, using `null` for absent
  `version`, `command`, and `reason`, and `false` for absent `typescript`.
- Runnable languages are derived deterministically: Python yields `python`;
  Node yields `javascript` plus `typescript` only when stripping is reported.
- Missing runtimes always produce actionable messages naming the adapter or
  the required Node version for type stripping.
- The reference implementation reads no environment variables and spawns no
  processes; `MAM_PYTHON`, `MAM_NODE`, `--python`, and `--node` are reported
  as profile metadata for the real registry to honor.
- All outputs are JSON-compatible with finite numbers and string keys.

## Compatibility Window

- Minimum Python version documented by the Interop Demo is 3.10; this module
  itself requires Python 3.12+ to execute its reference code.
- Node.js 22.6 or newer is required for TypeScript type stripping; Node 24
  enables it by default while 22.6 through 23.5 need
  `--experimental-strip-types`. JavaScript execution works on the same
  minimum Node version without type stripping.
- TypeScript entries must use erasable syntax only: enums, namespaces with
  runtime values, parameter properties, and decorators are unsupported by
  type stripping.
- Version strings accept `MAJOR.MINOR`, `MAJOR.MINOR.PATCH`, an optional
  leading `v`, and an optional pre-release or build suffix; comparison uses
  the numeric release tuple.
- Constraint values are strings; structured requirement objects are not part
  of contract version `2.0.0`.

## Breaking Change Policy

- Removing a language, changing a default export, raising a minimum runtime
  version, or changing probe normalization rules requires a new major
  version.
- Adding an optional probe field, a new language adapter, or a new feature
  name is a minor change; unknown fields in probe observations remain
  rejected until the contract is explicitly extended.
- Changing the semantics of `ok` for unrequested unavailable probes is a
  breaking change.
- Deprecated profile fields remain present for one minor release before
  removal.

## Rules

- Probe observations are strict objects with only `adapter`, `languages`,
  `available`, `version`, `command`, `reason`, and `typescript` allowed.
- `languages` must equal the adapter's declared language set with no
  duplicates; order is normalized to the adapter order.
- `available` must be a boolean. When true, `version` must parse as a release
  version; when false, `reason` must be a non-empty string.
- Optional `command` and `reason` must be non-empty strings when present and
  are trimmed; empty strings are rejected.
- `typescript: true` is rejected for the Python adapter and for Node probes
  older than 22.6.
- `probe_runtime` without `requested_languages` reports availability but
  still returns `ok: true` for a valid unavailable probe.
- Duplicate probe entries for the same adapter are rejected rather than
  silently merged.
- Requirement constraints must be non-empty strings with supported
  comparators; invalid constraints fail with `LIR_DECLARATION_INVALID`.
- Compatibility checks run in sorted requirement-key order so output is
  stable regardless of mapping insertion order.
- No wall-clock reads, random values, environment access, subprocesses, or
  network calls are permitted in the reference implementation.

## Runtime Profiles

| Key | Adapter | Languages | Default export | Minimum version | Override |
|-----|---------|-----------|----------------|-----------------|----------|
| python | python | python | main | 3.10 | `MAM_PYTHON`, `--python` |
| javascript | node | javascript, typescript | default | 22.6 | `MAM_NODE`, `--node` |
| typescript | node | javascript, typescript | default | 22.6 | `MAM_NODE`, `--node` |
| node | node | javascript, typescript | default | 22.6 | `MAM_NODE`, `--node` |

## Workflow

```mermaid
flowchart TD
    A[raw probe observation] --> B[probe_runtime normalize]
    B --> C{shape valid}
    C -->|no| D[LIR_PROTOCOL diagnostics]
    C -->|yes| E{requested languages supplied}
    E -->|no| F[report availability and runnable set]
    E -->|yes| G{all requested runnable}
    G -->|yes| H[ok true]
    G -->|no| I[LIR_RUNTIME_MISSING with missing entries]
    J[probe list] --> K[check_capabilities]
    K --> L{required languages and features satisfied}
    L -->|yes| M[ok true]
    L -->|no| N[LIR_ADAPTER_MISSING or LIR_RUNTIME_MISSING]
    O[probes and requirements] --> P[compatibility_report]
    P --> Q[parse constraints sorted by key]
    Q --> R{version and feature satisfied}
    R -->|yes| S[compatible true]
    R -->|no| T[compatible false with checks and missing]
```

## Python

Two consecutive fences define constants, profiles, and helpers, then the
four capability functions. Fences execute in document order.

```python
"""Pure runtime contract reference for the MAM Language Interoperability Runtime."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Mapping

CONTRACT_VERSION = "2.0.0"
SENTINEL = "__MAM_LIR_RESULT__"
SUPPORTED_LANGUAGES = ("python", "javascript", "typescript")
ADAPTER_LANGUAGES = {"python": ("python",), "node": ("javascript", "typescript")}
ADAPTER_BY_LANGUAGE = {"python": "python", "javascript": "node", "typescript": "node"}
PROFILE_ALIASES = {
    "py": "python", "python": "python", "python3": "python",
    "js": "javascript", "javascript": "javascript", "node": "node",
    "ts": "typescript", "typescript": "typescript",
}
FEATURE_REQUIREMENTS = {
    "python.async": "python",
    "python.utf8": "python",
    "javascript.esm": "javascript",
    "typescript.type_stripping": "typescript",
}
REQUIREMENT_SPECS = {
    "python": ("python", "python", False),
    "node": ("node", "javascript", False),
    "javascript": ("node", "javascript", False),
    "typescript": ("node", "typescript", True),
}
PROBE_KEYS = ("adapter", "languages", "available", "version", "command", "reason", "typescript")
VERSION_RE = re.compile(r"^v?(\d+)\.(\d+)(?:\.(\d+))?(?:[-+][0-9A-Za-z.-]+)?$")
CONSTRAINT_TOKEN_RE = re.compile(r"^(>=|<=|==|!=|>|<)?\s*v?(\d+(?:\.\d+){0,2})$")


@dataclass(frozen=True)
class RuntimeProfile:
    """Static description of one first-party runtime profile."""

    key: str
    adapter: str
    languages: tuple[str, ...]
    default_export: str
    minimum_version: str
    override_env: str
    override_flag: str
    type_stripping: bool
    typescript_required: bool
    injected_environment: tuple[str, ...]
    notes: str


PROFILES: dict[str, RuntimeProfile] = {
    "python": RuntimeProfile(
        "python", "python", ("python",), "main", "3.10", "MAM_PYTHON", "--python",
        False, False, ("PYTHONIOENCODING=utf-8", "PYTHONUNBUFFERED=1"),
        "Export defaults to main; async exports are awaited with asyncio.run."),
    "javascript": RuntimeProfile(
        "javascript", "node", ("javascript", "typescript"), "default", "22.6",
        "MAM_NODE", "--node", True, False, (),
        "ESM entry files are imported with a cache-busting query string."),
    "typescript": RuntimeProfile(
        "typescript", "node", ("javascript", "typescript"), "default", "22.6",
        "MAM_NODE", "--node", True, True, (),
        "Type stripping requires erasable syntax only; enums and namespaces fail."),
    "node": RuntimeProfile(
        "node", "node", ("javascript", "typescript"), "default", "22.6",
        "MAM_NODE", "--node", True, False, (),
        "Adapter profile shared by JavaScript and TypeScript declarations."),
}


def _issue(field: str, code: str, message: str) -> dict[str, str]:
    """Create one structured diagnostic record."""
    return {"field": field, "code": code, "message": message}


def _parse_version(value: Any) -> tuple[int, int, int] | None:
    """Parse a release version into a three-part integer tuple."""
    if not isinstance(value, str):
        return None
    match = VERSION_RE.match(value.strip())
    if match is None:
        return None
    return (int(match.group(1)), int(match.group(2)), int(match.group(3) or 0))


def _parse_constraint(constraint: Any) -> list[tuple[str, tuple[int, int, int]]] | None:
    """Parse a comma or whitespace separated AND constraint string."""
    if not isinstance(constraint, str) or not constraint.strip():
        return None
    parts = [part for part in re.split(r"[,\s]+", constraint.strip()) if part]
    if not parts:
        return None
    tokens: list[tuple[str, tuple[int, int, int]]] = []
    for part in parts:
        match = CONSTRAINT_TOKEN_RE.match(part)
        if match is None:
            return None
        operator = match.group(1) or "=="
        numbers = tuple(int(piece) for piece in match.group(2).split("."))
        padded = numbers + (0,) * (3 - len(numbers))
        tokens.append((operator, (padded[0], padded[1], padded[2])))
    return tokens


def _satisfies(version: tuple[int, int, int], tokens: list[tuple[str, tuple[int, int, int]]]) -> bool:
    """Return True when every comparator in the constraint accepts version."""
    for operator, target in tokens:
        if operator == ">=":
            ok = version >= target
        elif operator == "<=":
            ok = version <= target
        elif operator == "==":
            ok = version == target
        elif operator == "!=":
            ok = version != target
        elif operator == ">":
            ok = version > target
        else:
            ok = version < target
        if not ok:
            return False
    return True


def _normalize_probe(observation: Any, position: int | None = None) -> tuple[dict[str, Any] | None, list[dict[str, str]]]:
    """Validate and normalize one adapter probe observation."""
    prefix = f"probes[{position}]" if position is not None else "probe"
    if not isinstance(observation, Mapping):
        return None, [_issue(prefix, "LIR_PROTOCOL", "probe observation must be a JSON object")]
    data = dict(observation)
    issues: list[dict[str, str]] = []

    def add(field: str, code: str, message: str) -> None:
        field_name = f"{prefix}.{field}" if position is not None else field
        issues.append(_issue(field_name, code, message))

    for key in sorted(str(key) for key in data if key not in PROBE_KEYS):
        add(str(key), "LIR_PROTOCOL", f'unexpected probe field "{key}"')
    adapter = data.get("adapter")
    adapter_valid = isinstance(adapter, str) and adapter in ADAPTER_LANGUAGES
    if not adapter_valid:
        add("adapter", "LIR_PROTOCOL", f'adapter must be one of {sorted(ADAPTER_LANGUAGES)}')
    expected_languages = list(ADAPTER_LANGUAGES[adapter]) if adapter_valid else []
    languages = data.get("languages")
    if not isinstance(languages, list) or any(not isinstance(item, str) for item in languages):
        add("languages", "LIR_PROTOCOL", "languages must be an array of strings")
    elif adapter_valid and (set(languages) != set(expected_languages) or len(languages) != len(expected_languages)):
        add("languages", "LIR_PROTOCOL",
            f'adapter "{adapter}" reports languages {expected_languages}, got {languages}')
    available = data.get("available")
    if not isinstance(available, bool):
        add("available", "LIR_PROTOCOL", "available must be a boolean")
    raw_typescript = data.get("typescript", False)
    if not isinstance(raw_typescript, bool):
        add("typescript", "LIR_PROTOCOL", "typescript must be a boolean when present")
    typescript = raw_typescript if isinstance(raw_typescript, bool) else False
    if adapter == "python" and typescript:
        add("typescript", "LIR_PROTOCOL", "python probes do not support typescript true")
    version_text: str | None = None
    version_tuple: tuple[int, int, int] | None = None
    raw_version = data.get("version")
    if raw_version is not None:
        parsed = _parse_version(raw_version)
        if parsed is None:
            add("version", "LIR_PROTOCOL", "version must be a valid release version string")
        else:
            version_text = raw_version.strip()
            version_tuple = parsed
    command: str | None = None
    raw_command = data.get("command")
    if raw_command is not None:
        if not isinstance(raw_command, str) or not raw_command.strip():
            add("command", "LIR_PROTOCOL", "command must be a non-empty string when present")
        else:
            command = raw_command.strip()
    reason: str | None = None
    raw_reason = data.get("reason")
    if raw_reason is not None:
        if not isinstance(raw_reason, str) or not raw_reason.strip():
            add("reason", "LIR_PROTOCOL", "reason must be a non-empty string when present")
        else:
            reason = raw_reason.strip()
    if available is True:
        if version_text is None:
            add("version", "LIR_PROTOCOL", "available probe must include a parseable version")
        if adapter == "node" and typescript and version_tuple is not None and version_tuple < (22, 6, 0):
            add("typescript", "LIR_PROTOCOL", "TypeScript type stripping requires Node >= 22.6")
    elif available is False and reason is None:
        add("reason", "LIR_PROTOCOL", "unavailable probe must include a non-empty reason")
    if issues:
        return None, issues
    runnable: list[str] = []
    if available is True:
        if adapter == "python":
            runnable = ["python"]
        else:
            runnable = ["javascript"] + (["typescript"] if typescript else [])
    normalized = {
        "adapter": adapter,
        "languages": expected_languages,
        "available": available,
        "version": version_text,
        "command": command,
        "reason": reason,
        "typescript": typescript,
    }
    return {"probe": normalized, "runnable": runnable, "versionTuple": version_tuple}, []


def _collect_probes(probes: Any) -> tuple[dict[str, dict[str, Any]], list[dict[str, str]]]:
    """Normalize a probe list into a mapping keyed by adapter name."""
    if not isinstance(probes, (list, tuple)):
        return {}, [_issue("probes", "LIR_PROTOCOL", "probes must be an array of probe observations")]
    collected: dict[str, dict[str, Any]] = {}
    issues: list[dict[str, str]] = []
    for index, observation in enumerate(probes):
        normalized, item_issues = _normalize_probe(observation, index)
        if item_issues:
            issues.extend(item_issues)
            continue
        assert normalized is not None
        adapter = normalized["probe"]["adapter"]
        if adapter in collected:
            issues.append(_issue(f"probes[{index}].adapter", "LIR_PROTOCOL",
                                 f'duplicate probe for adapter "{adapter}"'))
        else:
            collected[adapter] = normalized
    return collected, issues


def _failure(code: str, issues: list[dict[str, str]], **extra: Any) -> dict[str, Any]:
    """Build a failure envelope with stable JSON-compatible fields."""
    envelope: dict[str, Any] = {"ok": False, "code": code, "errors": issues, "contract": CONTRACT_VERSION}
    envelope.update(extra)
    return envelope
```

```python
def probe_runtime(observation: Any, requested_languages: list[str] | None = None) -> dict[str, Any]:
    """Normalize one probe observation and check requested languages."""
    normalized, issues = _normalize_probe(observation)
    if issues:
        return _failure("LIR_PROTOCOL", issues, probe=None, runnable=[], requested=[],
                        missing=[], satisfied=False)
    assert normalized is not None
    requested: list[str] = []
    request_issues: list[dict[str, str]] = []
    if requested_languages is not None:
        if not isinstance(requested_languages, (list, tuple)) or any(
            not isinstance(item, str) for item in requested_languages
        ):
            request_issues.append(_issue("requested_languages", "LIR_DECLARATION_INVALID",
                                         "requested_languages must be an array of strings"))
        else:
            for language in requested_languages:
                if language not in SUPPORTED_LANGUAGES:
                    request_issues.append(_issue("requested_languages", "LIR_DECLARATION_INVALID",
                                                 f'unsupported requested language: "{language}"'))
                elif language not in requested:
                    requested.append(language)
    if request_issues:
        return _failure("LIR_DECLARATION_INVALID", request_issues, probe=normalized["probe"],
                        runnable=normalized["runnable"], requested=requested, missing=[], satisfied=False)
    missing: list[dict[str, Any]] = []
    for language in requested:
        if language in normalized["runnable"]:
            continue
        probe = normalized["probe"]
        reason = probe["reason"]
        if probe["available"] and language == "typescript" and not probe["typescript"]:
            reason = "Node.js runtime does not support TypeScript type stripping (requires Node >= 22.6)"
        missing.append({
            "language": language,
            "adapter": ADAPTER_BY_LANGUAGE[language],
            "code": "LIR_RUNTIME_MISSING",
            "message": reason or f'language "{language}" is not runnable on this probe',
        })
    error_issues = [_issue("requested_languages", item["code"], item["message"]) for item in missing]
    if missing:
        return _failure("LIR_RUNTIME_MISSING", error_issues, probe=normalized["probe"],
                        runnable=normalized["runnable"], requested=requested, missing=missing,
                        satisfied=False)
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "probe": normalized["probe"],
        "runnable": normalized["runnable"],
        "requested": requested,
        "missing": [],
        "satisfied": True,
        "contract": CONTRACT_VERSION,
    }


def describe_runtime(language: Any, platform: str = "posix") -> dict[str, Any]:
    """Return the static runtime profile for a language or adapter key."""
    if not isinstance(language, str) or not language.strip():
        return _failure("LIR_LANGUAGE_NOT_ALLOWED",
                        [_issue("language", "LIR_LANGUAGE_NOT_ALLOWED", "language must be a non-empty string")],
                        runtime=None)
    key = PROFILE_ALIASES.get(language.strip().lower())
    if key is None:
        return _failure("LIR_LANGUAGE_NOT_ALLOWED",
                        [_issue("language", "LIR_LANGUAGE_NOT_ALLOWED",
                                f'unknown runtime profile "{language.strip()}"')],
                        runtime=None)
    if platform not in ("posix", "win32"):
        return _failure("LIR_DECLARATION_INVALID",
                        [_issue("platform", "LIR_DECLARATION_INVALID", 'platform must be "posix" or "win32"')],
                        runtime=None)
    profile = PROFILES[key]
    if profile.adapter == "python":
        candidates = ["python3", "python"] if platform == "posix" else ["python", "py"]
    else:
        candidates = ["node"]
    runtime = {
        "language": profile.key,
        "adapter": profile.adapter,
        "adapterLanguages": list(profile.languages),
        "defaultExport": profile.default_export,
        "minimumVersion": profile.minimum_version,
        "candidates": candidates,
        "platform": platform if profile.adapter == "python" else "any",
        "overrideEnv": profile.override_env,
        "overrideFlag": profile.override_flag,
        "typeStripping": profile.type_stripping,
        "typescriptRequired": profile.typescript_required,
        "injectedEnvironment": list(profile.injected_environment),
        "probeTimeoutMs": 5000,
        "protocol": {
            "sentinel": SENTINEL,
            "encoding": "utf-8",
            "resultChannel": "last stdout line beginning with the sentinel",
            "stdin": "single JSON value",
        },
        "notes": profile.notes,
    }
    return {"ok": True, "code": None, "errors": [], "runtime": runtime, "contract": CONTRACT_VERSION}


def _missing_for_language(by_adapter: dict[str, dict[str, Any]], language: str) -> tuple[str, str] | None:
    """Return code and message when a language is not runnable, else None."""
    adapter = ADAPTER_BY_LANGUAGE[language]
    normalized = by_adapter.get(adapter)
    if normalized is None:
        return ("LIR_ADAPTER_MISSING", f'no probe result supplied for adapter "{adapter}"')
    if language in normalized["runnable"]:
        return None
    reason = normalized["probe"]["reason"]
    if normalized["probe"]["available"] and language == "typescript" and not normalized["probe"]["typescript"]:
        reason = "Node.js runtime does not support TypeScript type stripping (requires Node >= 22.6)"
    return ("LIR_RUNTIME_MISSING", reason or f'language "{language}" is not runnable')


def check_capabilities(
    probes: Any,
    required_languages: Any,
    required_features: Any = None,
) -> dict[str, Any]:
    """Check required languages and features against a probe list."""
    by_adapter, issues = _collect_probes(probes)
    languages: list[str] = []
    if not isinstance(required_languages, (list, tuple)) or any(
        not isinstance(item, str) for item in required_languages
    ):
        issues.append(_issue("required_languages", "LIR_DECLARATION_INVALID",
                             "required_languages must be an array of strings"))
    else:
        for language in required_languages:
            if language not in SUPPORTED_LANGUAGES:
                issues.append(_issue("required_languages", "LIR_DECLARATION_INVALID",
                                     f'unsupported required language: "{language}"'))
            elif language not in languages:
                languages.append(language)
    features: list[str] = []
    if required_features is not None:
        if not isinstance(required_features, (list, tuple)) or any(
            not isinstance(item, str) for item in required_features
        ):
            issues.append(_issue("required_features", "LIR_DECLARATION_INVALID",
                                 "required_features must be an array of strings"))
        else:
            for feature in required_features:
                if feature not in FEATURE_REQUIREMENTS:
                    issues.append(_issue("required_features", "LIR_DECLARATION_INVALID",
                                         f'unknown feature: "{feature}"'))
                elif feature not in features:
                    features.append(feature)
    probes_list = [by_adapter[key]["probe"] for key in sorted(by_adapter)]
    if issues:
        return _failure(issues[0]["code"], issues, probes=probes_list, missing=[],
                        satisfiedLanguages=[], satisfiedFeatures=[])
    satisfied_languages: list[str] = []
    missing: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for language in languages:
        problem = _missing_for_language(by_adapter, language)
        if problem is None:
            satisfied_languages.append(language)
        else:
            code, message = problem
            adapter = ADAPTER_BY_LANGUAGE[language]
            missing.append({"kind": "language", "language": language, "feature": None,
                            "adapter": adapter, "code": code, "message": message})
            errors.append(_issue(f"required_languages.{language}", code, message))
    satisfied_features: list[str] = []
    for feature in features:
        language = FEATURE_REQUIREMENTS[feature]
        problem = _missing_for_language(by_adapter, language)
        if problem is None:
            satisfied_features.append(feature)
            continue
        code, message = problem
        adapter = ADAPTER_BY_LANGUAGE[language]
        missing.append({"kind": "feature", "language": language, "feature": feature,
                        "adapter": adapter, "code": code,
                        "message": f'feature "{feature}" requires {language}: {message}'})
        errors.append(_issue(f"required_features.{feature}", code, f'feature "{feature}" requires {language}: {message}'))
    if missing:
        return _failure(missing[0]["code"], errors, probes=probes_list, missing=missing,
                        satisfiedLanguages=satisfied_languages, satisfiedFeatures=satisfied_features)
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "probes": probes_list,
        "missing": [],
        "satisfiedLanguages": satisfied_languages,
        "satisfiedFeatures": satisfied_features,
        "contract": CONTRACT_VERSION,
    }


def compatibility_report(probes: Any, requirements: Any) -> dict[str, Any]:
    """Evaluate runtime version and feature requirements against probes."""
    by_adapter, issues = _collect_probes(probes)
    parsed: dict[str, tuple[str, list[tuple[str, tuple[int, int, int]]]]] = {}
    if not isinstance(requirements, Mapping):
        issues.append(_issue("requirements", "LIR_DECLARATION_INVALID",
                             "requirements must be an object keyed by runtime name"))
    else:
        for raw_key in sorted(requirements.keys(), key=str):
            key = raw_key
            if not isinstance(key, str) or key not in REQUIREMENT_SPECS:
                issues.append(_issue(f"requirements.{key}", "LIR_DECLARATION_INVALID",
                                     f'unknown requirement key: "{key}"'))
                continue
            constraint = requirements[key]
            tokens = _parse_constraint(constraint)
            if tokens is None:
                issues.append(_issue(f"requirements.{key}", "LIR_DECLARATION_INVALID",
                                     "constraint must be a non-empty version constraint string"))
                continue
            parsed[key] = (constraint.strip(), tokens)
    probes_list = [by_adapter[adapter]["probe"] for adapter in sorted(by_adapter)]
    if issues:
        return _failure(issues[0]["code"], issues, compatible=False, checks=[], missing=[],
                        probes=probes_list)
    checks: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for key in sorted(parsed):
        constraint, tokens = parsed[key]
        adapter, language, needs_typescript = REQUIREMENT_SPECS[key]
        normalized = by_adapter.get(adapter)
        check: dict[str, Any] = {
            "key": key,
            "adapter": adapter,
            "language": language,
            "constraint": constraint,
            "observedVersion": None,
            "satisfied": False,
            "code": None,
            "message": "",
        }
        problem: tuple[str, str] | None = None
        if normalized is None:
            problem = ("LIR_RUNTIME_MISSING", f'no probe result supplied for adapter "{adapter}"')
        else:
            probe = normalized["probe"]
            check["observedVersion"] = probe["version"]
            if not probe["available"]:
                problem = ("LIR_RUNTIME_MISSING", probe["reason"] or f'adapter "{adapter}" is unavailable')
            elif needs_typescript and not probe["typescript"]:
                problem = ("LIR_RUNTIME_MISSING",
                           "Node.js runtime does not support TypeScript type stripping (requires Node >= 22.6)")
            else:
                version_tuple = normalized["versionTuple"]
                assert version_tuple is not None
                if not _satisfies(version_tuple, tokens):
                    problem = ("LIR_RUNTIME_MISSING",
                               f'{adapter} version {probe["version"]} does not satisfy "{constraint}"')
        if problem is None:
            check["satisfied"] = True
            check["message"] = f'{adapter} version {check["observedVersion"]} satisfies "{constraint}"'
        else:
            check["code"], check["message"] = problem
            missing.append({"key": key, "adapter": adapter, "language": language,
                            "code": problem[0], "message": problem[1]})
            errors.append(_issue(f"requirements.{key}", problem[0], problem[1]))
        checks.append(check)
    if missing:
        return _failure(missing[0]["code"], errors, compatible=False, checks=checks,
                        missing=missing, probes=probes_list)
    return {
        "ok": True,
        "code": None,
        "errors": [],
        "compatible": True,
        "checks": checks,
        "missing": [],
        "probes": probes_list,
        "contract": CONTRACT_VERSION,
    }
```

## Tests

### Input

```yaml
python_probe: {adapter: python, languages: [python], available: true, version: 3.12.4, command: python}
node_probe: {adapter: node, languages: [javascript, typescript], available: true, version: 24.1.0, command: node, typescript: true}
requirements: {python: ">=3.12", typescript: ">=22.6"}
```

### Expected

```yaml
python_profile_export: main
typescript_profile_install: node
python_probe_runnable: [python]
node_probe_runnable: [javascript, typescript]
capabilities_ok: true
compatibility_ok: true
old_python_code: LIR_RUNTIME_MISSING
malformed_probe_code: LIR_PROTOCOL
```

```python
PY = {"adapter": "python", "languages": ["python"], "available": True,
      "version": "3.12.4", "command": "python"}
NODE = {"adapter": "node", "languages": ["javascript", "typescript"], "available": True,
        "version": "24.1.0", "command": "node", "typescript": True}


def test_describe_runtime_profiles():
    python = describe_runtime("python")
    assert python["ok"] is True, python["errors"]
    info = python["runtime"]
    assert info["adapter"] == "python" and info["defaultExport"] == "main"
    assert info["minimumVersion"] == "3.10" and info["candidates"] == ["python3", "python"]
    assert info["overrideEnv"] == "MAM_PYTHON" and info["overrideFlag"] == "--python"
    assert info["injectedEnvironment"] == ["PYTHONIOENCODING=utf-8", "PYTHONUNBUFFERED=1"]
    assert info["protocol"]["sentinel"] == SENTINEL
    win_python = describe_runtime("py", platform="win32")
    assert win_python["runtime"]["candidates"] == ["python", "py"]
    ts = describe_runtime("ts")
    assert ts["ok"] is True and ts["runtime"]["adapter"] == "node"
    assert ts["runtime"]["defaultExport"] == "default"
    assert ts["runtime"]["typescriptRequired"] is True and ts["runtime"]["typeStripping"] is True
    assert ts["runtime"]["candidates"] == ["node"]
    node = describe_runtime("node")
    assert node["ok"] is True and node["runtime"]["language"] == "node"
    for bad in ("rust", "", None, 7):
        report = describe_runtime(bad)
        assert report["ok"] is False and report["code"] == "LIR_LANGUAGE_NOT_ALLOWED"
    assert describe_runtime("python", platform="solaris")["code"] == "LIR_DECLARATION_INVALID"


def test_probe_runtime_normalization():
    report = probe_runtime(PY)
    assert report["ok"] is True and report["probe"]["available"] is True
    assert report["probe"]["version"] == "3.12.4" and report["probe"]["command"] == "python"
    assert report["probe"]["reason"] is None and report["probe"]["typescript"] is False
    assert report["runnable"] == ["python"]

    node_ts = probe_runtime(NODE, requested_languages=["python", "typescript"])
    assert node_ts["ok"] is False and node_ts["code"] == "LIR_RUNTIME_MISSING"
    assert node_ts["missing"][0]["language"] == "python"
    assert node_ts["runnable"] == ["javascript", "typescript"]
    assert probe_runtime(NODE, requested_languages=["typescript"])["ok"] is True
    assert probe_runtime(NODE, requested_languages=["python", "python"])["requested"] == ["python"]

    node_js = {"adapter": "node", "languages": ["javascript", "typescript"],
               "available": True, "version": "22.6.0", "typescript": False,
               "reason": "TypeScript execution requires Node >= 22.6 with type stripping."}
    js_report = probe_runtime(node_js)
    assert js_report["ok"] is True and js_report["runnable"] == ["javascript"]
    ts_missing = probe_runtime(node_js, requested_languages=["typescript"])
    assert ts_missing["ok"] is False and ts_missing["code"] == "LIR_RUNTIME_MISSING"
    assert "type stripping" in ts_missing["missing"][0]["message"]
    assert probe_runtime(node_js, requested_languages=["javascript"])["ok"] is True

    unavailable = probe_runtime({"adapter": "python", "languages": ["python"],
                                 "available": False, "reason": "No usable Python interpreter found"})
    assert unavailable["ok"] is True and unavailable["runnable"] == []
    assert unavailable["probe"]["version"] is None and unavailable["probe"]["command"] is None
    assert probe_runtime(unavailable_probe := {"adapter": "python", "languages": ["python"],
                                               "available": False, "reason": "missing"},
                         requested_languages=["python"])["code"] == "LIR_RUNTIME_MISSING"

    bad_observations = [
        None, [], {},
        dict(PY, adapter="ruby"),
        dict(PY, languages=["javascript"]),
        dict(PY, languages=["python", "python"]),
        dict(PY, available="yes"),
        dict(PY, version="latest"),
        dict(PY, version=None),
        dict(PY, command=""),
        dict(PY, reason=""),
        dict(PY, typescript=True),
        {"adapter": "python", "languages": ["python"], "available": False},
        dict(NODE, version="22.5.9"),
        dict(NODE, typescript="yes"),
        dict(PY, extraField=1),
    ]
    for observation in bad_observations:
        report = probe_runtime(observation)
        assert report["ok"] is False and report["code"] == "LIR_PROTOCOL", observation
        assert report["probe"] is None and report["errors"], observation
    assert probe_runtime(PY, requested_languages="python")["code"] == "LIR_DECLARATION_INVALID"
    assert probe_runtime(PY, requested_languages=["rust"])["code"] == "LIR_DECLARATION_INVALID"
    assert probe_runtime(dict(PY, version="v3.12.4-rc.1"))["ok"] is True


def test_check_capabilities():
    ok = check_capabilities([PY, NODE], ["python", "typescript"],
                            ["python.async", "typescript.type_stripping", "javascript.esm"])
    assert ok["ok"] is True, ok["errors"]
    assert ok["satisfiedLanguages"] == ["python", "typescript"]
    assert ok["satisfiedFeatures"] == ["python.async", "typescript.type_stripping", "javascript.esm"]
    assert [probe["adapter"] for probe in ok["probes"]] == ["node", "python"]

    js_only = dict(NODE, typescript=False, reason="TypeScript unavailable")
    missing_ts = check_capabilities([PY, js_only], ["typescript"], ["typescript.type_stripping"])
    assert missing_ts["ok"] is False and missing_ts["code"] == "LIR_RUNTIME_MISSING"
    assert missing_ts["missing"][0]["kind"] == "language"
    assert missing_ts["missing"][1]["feature"] == "typescript.type_stripping"
    assert missing_ts["satisfiedLanguages"] == [] and missing_ts["satisfiedFeatures"] == []

    no_probe = check_capabilities([PY], ["python", "typescript"])
    assert no_probe["ok"] is False and no_probe["code"] == "LIR_ADAPTER_MISSING"
    assert no_probe["missing"][0]["adapter"] == "node"
    unavailable = check_capabilities([dict(PY, available=False, version=None, reason="missing")], ["python"])
    assert unavailable["code"] == "LIR_RUNTIME_MISSING"
    assert "missing" in unavailable["missing"][0]["message"]

    empty = check_capabilities([], [])
    assert empty["ok"] is True and empty["missing"] == []
    for probes, languages, features, expected in [
        ("not-a-list", ["python"], None, "LIR_PROTOCOL"),
        ([PY, PY], ["python"], None, "LIR_PROTOCOL"),
        ([PY], "python", None, "LIR_DECLARATION_INVALID"),
        ([PY], ["rust"], None, "LIR_DECLARATION_INVALID"),
        ([PY], ["python"], ["unknown.feature"], "LIR_DECLARATION_INVALID"),
        ([PY], ["python"], "python.async", "LIR_DECLARATION_INVALID"),
    ]:
        report = check_capabilities(probes, languages, features)
        assert report["ok"] is False and report["code"] == expected, (probes, languages, features, report)
        assert report["errors"]


def test_compatibility_report():
    ok = compatibility_report([PY, NODE], {"python": ">=3.12", "typescript": ">=22.6",
                                           "node": ">=22.6,<26", "javascript": "!=21.0"})
    assert ok["ok"] is True and ok["compatible"] is True and ok["missing"] == []
    assert [check["key"] for check in ok["checks"]] == ["javascript", "node", "python", "typescript"]
    assert all(check["satisfied"] for check in ok["checks"])

    old = compatibility_report(
        [dict(PY, version="3.10.12"), NODE], {"python": ">=3.12"})
    assert old["ok"] is False and old["code"] == "LIR_RUNTIME_MISSING"
    assert old["compatible"] is False and old["missing"][0]["key"] == "python"
    assert "3.10.12" in old["missing"][0]["message"]
    old_node = compatibility_report([PY, dict(NODE, version="22.5.1", typescript=False)], {"node": ">=22.6"})
    assert old_node["code"] == "LIR_RUNTIME_MISSING"
    assert compatibility_report([PY, dict(NODE, version="22.5.1")], {"node": ">=22.6"})["code"] == "LIR_PROTOCOL"
    no_ts = compatibility_report([PY, dict(NODE, typescript=False, reason="no strip")],
                                 {"typescript": ">=22.6"})
    assert no_ts["code"] == "LIR_RUNTIME_MISSING" and "type stripping" in no_ts["missing"][0]["message"]
    missing_probe = compatibility_report([PY], {"node": ">=22.6"})
    assert missing_probe["code"] == "LIR_RUNTIME_MISSING"
    down = compatibility_report([dict(PY, available=False, version=None, reason="missing")],
                                {"python": ">=3.10"})
    assert down["code"] == "LIR_RUNTIME_MISSING"

    exact = compatibility_report([PY, NODE], {"python": "==3.12.4", "node": ">=22.6 <=25"})
    assert exact["ok"] is True
    wrong_exact = compatibility_report([PY], {"python": "==3.11.0"})
    assert wrong_exact["ok"] is False
    assert compatibility_report([PY], {})["ok"] is True
    for requirements in ({"rust": ">=1"}, {"python": ""}, {"python": "~=3.12"},
                         {"python": 312}, "python>=3.12", {"python": ">=3.12", "node": "bad"}):
        report = compatibility_report([PY, NODE], requirements)
        assert report["ok"] is False and report["code"] == "LIR_DECLARATION_INVALID", requirements
        assert report["checks"] == []
    assert compatibility_report("bad", {"python": ">=3.12"})["code"] == "LIR_PROTOCOL"


_LIR_TESTS = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
for _lir_test in _LIR_TESTS:
    _lir_test()
print(f"PASS: {len(_LIR_TESTS)} runtime contract tests")
```

## Examples

### Example 1: Probe and Compatibility Report for the Demo

```python
python_probe = {"adapter": "python", "languages": ["python"], "available": True,
                "version": "3.12.4", "command": "python"}
node_probe = {"adapter": "node", "languages": ["javascript", "typescript"],
              "available": True, "version": "24.1.0", "command": "node", "typescript": True}
print("python export:", describe_runtime("python")["runtime"]["defaultExport"])
print("typescript probe:", probe_runtime(node_probe, ["typescript"])["runnable"])
report = compatibility_report([python_probe, node_probe], {"python": ">=3.12", "typescript": ">=22.6"})
assert report["compatible"] is True
for check in report["checks"]:
    print(check["key"], check["observedVersion"], "->", check["satisfied"])
# python export: main
# typescript probe: ['javascript', 'typescript']
# node 24.1.0 -> True
# python 3.12.4 -> True
# typescript 24.1.0 -> True
```

### Example 2: Missing TypeScript Stripping

```python
node_without_strip = {"adapter": "node", "languages": ["javascript", "typescript"],
                      "available": True, "version": "22.6.0", "typescript": False,
                      "reason": "TypeScript execution requires Node >= 22.6 with type stripping."}
capabilities = check_capabilities(
    [{"adapter": "python", "languages": ["python"], "available": True, "version": "3.12.4"}, node_without_strip],
    ["python", "typescript"],
    ["typescript.type_stripping"])
assert capabilities["ok"] is False
for item in capabilities["missing"]:
    print(item["code"], item["kind"], item["language"], item["feature"])
# LIR_RUNTIME_MISSING language typescript None
# LIR_RUNTIME_MISSING feature typescript typescript.type_stripping
```

## Conformance

A runtime probe conforms when it reports the adapter's exact language set,
includes a parseable version when available, includes a non-empty reason when
unavailable, and reports `typescript: true` only on Node 22.6 or newer. A
runtime profile conforms when default exports, candidates, override flags,
and protocol metadata match the Python and Node adapters. A requirement set
conforms when every key maps to a known runtime, every constraint parses,
and every requested runtime is reported with observed version and verdict.

## Failure Modes

- `LIR_PROTOCOL`: malformed probe object, duplicate adapter probe, bad
  version, missing reason, wrong language set, or TypeScript claimed on an
  old Node version.
- `LIR_DECLARATION_INVALID`: unknown runtime profile, invalid platform,
  unsupported requested language, unknown feature, or malformed constraint.
- `LIR_ADAPTER_MISSING`: no probe entry was supplied for an adapter needed by
  a required language or feature.
- `LIR_RUNTIME_MISSING`: probe reports unavailable, missing TypeScript
  stripping, missing requested language, missing probe for a compatibility
  requirement, or version outside the constraint.
- `LIR_LANGUAGE_NOT_ALLOWED`: `describe_runtime` received an unknown runtime
  key.

## Quick Reference

| Task | Call | Result |
|------|------|--------|
| Inspect a runtime profile | `describe_runtime("python")` | Adapter, export, candidates, flags, protocol |
| Normalize a probe | `probe_runtime(observation, ["typescript"])` | Probe, runnable set, missing entries |
| Check required capabilities | `check_capabilities(probes, ["python", "typescript"])` | Missing adapters, runtimes, or features |
| Compare version constraints | `compatibility_report(probes, {"python": ">=3.12"})` | Ordered checks and compatible verdict |
| Probe real runtimes | `mam lir probe` | Host adapter availability and versions |
| Validate this contract | `mam validate modules/runtime-contract.mam` | Zero errors, warnings, and infos |

## Related Modules

- [Interop Contracts](./contracts.mam) - shared envelope and failure contract.
- [LIR Adapter Contract](./adapter-contract.mam) - declarations, payloads, protocol parsing.
- [LIR Security Policy Contract](./policy-contract.mam) - policy, path, environment, audit.
- [Interop Dispatcher Module](./dispatcher.mam) - planning and run evaluation.
- [Interop Demo](../README.md) - prerequisites and operator commands.

## References

- [Interop README](../README.md)
- [Python adapter](../../../../runtime/src/lir/adapters/python.ts)
- [Node adapter](../../../../runtime/src/lir/adapters/node.ts)
- [LIR types](../../../../runtime/src/lir/types.ts)
- [Interop system](../system.mam)
- [MAM LIR plan](../../../../plan-doc/Mam-LIR.md)
