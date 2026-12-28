---
# MAM Metadata
id: multilang-runtime-matrix
name: Runtime Matrix Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic runtime matrix for MAM code blocks: probes language
  availability from an injected command inventory, describes fence aliases and
  overrides, selects runtime commands, and reports module compatibility.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - multilang
  - runtime

dependencies: []

capabilities:
  - probe_languages
  - describe_languages
  - select_runtime
  - compatibility_report

permissions:
  filesystem:
    - read
---

# Runtime Matrix Module

Every executable code-block language has a small, fixed runtime contract: which
section headings select it, which fence aliases feed it, which environment
variable overrides its executable, and what version or feature it needs. This
module captures that matrix as data and deterministic decision functions.

## Purpose

Resolve, describe, and verify runtimes for the seven supported code-block
languages without spawning processes. `probe_languages` evaluates an injected
inventory of discovered commands, `describe_languages` exposes the matrix
metadata, `select_runtime` resolves one language with override and preference
rules, and `compatibility_report` maps a module's block descriptors to the
runtimes it requires.

All functions are pure: discovery is supplied by the caller as an inventory
mapping, never performed by reading the filesystem or starting a subprocess.
This makes the same reference logic usable in dry-run planning, CLI
diagnostics, CI checks, and documentation tests.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| env | object | No | Source environment for `MAM_*` executable overrides |
| platform | string | No | `linux`, `posix`, `win32`, `windows`, or `auto` |
| inventory | object | No | Discovered commands mapped to version strings or metadata |
| language | string | Conditional | Canonical language or alias for selection and description |
| preferred | string | No | Preferred executable among PATH candidates |
| blocks | array or object | Conditional | Section and fence descriptors for compatibility reporting |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when the requested resolution or compatibility check succeeds |
| languages | array | Per-language probe, metadata, or requirement entries |
| selected | object | Chosen command, version, source, candidates, and arguments |
| compatible | boolean | True when every required runtime was selected |
| available | array | Languages whose runtime was selected during a probe |
| missing | array | Languages with no available runtime command |
| incompatible | array | Languages whose runtime version or feature failed requirements |
| diagnostics | array | Structured codes, messages, severities, and languages |
| summary | object | Deterministic counts for the returned report |

## Capabilities

### probe_languages

Probe all languages or a requested subset against an injected command
inventory. Each language entry carries selection status, command, version,
fallback candidates tried, override source, and version compliance diagnostics.
The report separates available, missing, and incompatible languages.

### describe_languages

Return the static capability matrix: section headings, fence aliases, adapter
family, runtime executable, platform command candidates, override variables,
minimum versions, input transport, result protocol, and special notes for all
languages or one canonical language or alias.

### select_runtime

Resolve a single language to a concrete command. An active `MAM_*` override is
the sole candidate; otherwise platform PATH candidates are tried in order with
an optional preferred candidate promoted first. Version bounds and TypeScript
type-stripping support are validated before selection succeeds.

### compatibility_report

Group a module's block descriptors by adapter family and determine which
language entries are required. JavaScript and TypeScript share the Node.js
adapter, so a Node group becomes TypeScript when any collected fence is
`typescript` or `ts`. Each required runtime is selected and summarized with a
final `compatible` decision for dry-run and CI use.

## Rules

- Supported canonical languages are `python`, `javascript`, `typescript`,
  `shell`, `powershell`, `go`, and `rust`.
- Adapter families are `python`, `node`, `shell`, `powershell`, `go`, and
  `rust`; adapter order is Python, Node, Shell, PowerShell, Go, Rust.
- Section and fence aliases: Python/PY with `python`/`py`; JavaScript,
  TypeScript, JS, TS with `javascript`/`js`/`typescript`/`ts`; Shell, Bash, SH
  with `shell`/`bash`/`sh`; PowerShell, Pwsh, PS1 with
  `powershell`/`pwsh`/`ps1`; Go, Golang with `go`/`golang`; Rust, RS with
  `rust`/`rs`.
- Override precedence: `MAM_PYTHON`, `MAM_NODE`, `MAM_BASH` then `MAM_SH`,
  `MAM_POWERSHELL`, `MAM_GO`, and `MAM_RUSTC`. Empty or whitespace-only
  overrides are ignored; a non-empty override is used as the only candidate.
- When no override is active, Python tries `python` then `py` on Windows and
  `python3` then `python` elsewhere. Node, Go, Rust, and Shell default to
  `node`, `go`, `rustc`, and `bash` then `sh`.
- PowerShell tries `pwsh` then `powershell` with `-NoProfile` and
  `-NonInteractive`; Windows adds `-ExecutionPolicy Bypass`.
- JavaScript requires Node.js 18 or newer. TypeScript requires Node.js 22.6 or
  newer: Node 22.6 through 23 uses `--experimental-strip-types`, Node 24+
  strips types by default.
- Python code blocks require Python 3.10 or newer at runtime; this module's own
  reference implementation requires Python 3.12 or newer.
- Data fences such as `json`, `yaml`, `mermaid`, and `text` are never mapped to
  a runtime and never trigger selection.
- Tests and Examples blocks attach to an implementation group only; a language
  with no implementation block is not required and produces a diagnostic.
- Discovery is injected: missing commands are never guessed from the host
  filesystem, network, or process table.
- Every returned object is JSON-compatible and deterministic for equal inputs.

## Workflow

```mermaid
flowchart TD
    A[Language or block descriptors] --> B[describe_languages]
    A --> C[select_runtime]
    D[Injected inventory] --> C
    E[Environment overrides] --> C
    C --> F{Override active}
    F -->|yes| G[Use override as sole candidate]
    F -->|no| H[Order platform PATH candidates]
    G --> I{Inventory contains command}
    H --> I
    I -->|no| J[missing_runtime diagnostic]
    I -->|yes| K{Version and feature checks}
    K -->|fail| L[incompatible diagnostic]
    K -->|pass| M[Selected runtime plan]
    M --> N[probe_languages report]
    N --> O[compatibility_report]
```

## Python

### Matrix Metadata and Diagnostics

```python
"""Deterministic runtime matrix for MAM multilang code blocks."""
from dataclasses import dataclass
import os
import re
from typing import Any, Mapping, Sequence

CANONICAL_LANGUAGES = (
    "python", "javascript", "typescript", "shell",
    "powershell", "go", "rust",
)
ADAPTER_ORDER = ("python", "node", "shell", "powershell", "go", "rust")
ADAPTER_FAMILY = {
    "python": "python",
    "javascript": "node",
    "typescript": "node",
    "shell": "shell",
    "powershell": "powershell",
    "go": "go",
    "rust": "rust",
}
ALIASES = {
    "python": "python", "py": "python",
    "javascript": "javascript", "js": "javascript",
    "typescript": "typescript", "ts": "typescript",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
SECTION_FAMILY = {
    "python": "python", "py": "python",
    "javascript": "node", "js": "node", "typescript": "node", "ts": "node",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
FENCE_FAMILY = dict(SECTION_FAMILY)
PHASES = {"tests": "tests", "examples": "examples"}
FAMILY_LANGUAGE = {
    "python": "python", "node": "javascript", "shell": "shell",
    "powershell": "powershell", "go": "go", "rust": "rust",
}
NODE_FENCES = ("javascript", "js", "typescript", "ts")
TS_FENCES = ("typescript", "ts")
TOOLCHAIN_ENV = (
    "GOROOT", "GOPATH", "GOBIN", "GOCACHE", "GOMODCACHE", "GOENV",
    "GOTOOLCHAIN", "GOPROXY", "GOSUMDB", "GOPRIVATE", "GONOSUMDB",
    "GOFLAGS", "CGO_ENABLED", "CC", "CXX", "PKG_CONFIG", "CARGO_HOME",
    "RUSTUP_HOME", "RUSTUP_TOOLCHAIN", "CARGO_TARGET_DIR", "RUSTFLAGS",
    "VIRTUAL_ENV", "SystemDrive", "ComSpec", "ProgramFiles",
    "ProgramFiles(x86)", "ProgramData", "NUMBER_OF_PROCESSORS",
    "PROCESSOR_ARCHITECTURE",
)


@dataclass(frozen=True)
class LanguageSpec:
    """Static runtime metadata for one canonical language."""

    language: str
    label: str
    adapter: str
    sections: tuple[str, ...]
    fences: tuple[str, ...]
    overrides: tuple[str, ...]
    commands: dict[str, tuple[str, ...]]
    min_version: tuple[int, int] | None
    input_contract: str
    result_contract: str
    notes: str
    args_template: tuple[str, ...]

    def as_dict(self, platform: str) -> dict[str, Any]:
        """Project the spec into a JSON-compatible metadata mapping."""
        return {
            "language": self.language,
            "label": self.label,
            "adapter": self.adapter,
            "runtimeFamily": ADAPTER_FAMILY[self.language],
            "sections": list(self.sections),
            "fences": list(self.fences),
            "overrideEnv": list(self.overrides),
            "commands": {
                "win32": list(self.commands["win32"]),
                "posix": list(self.commands["posix"]),
            },
            "defaultCommands": list(self.commands[platform]),
            "minVersion": (
                f"{self.min_version[0]}.{self.min_version[1]}"
                if self.min_version else None
            ),
            "inputContract": self.input_contract,
            "resultContract": self.result_contract,
            "argsTemplate": list(self.args_template),
            "notes": self.notes,
        }


def _spec(
    language: str,
    label: str,
    adapter: str,
    sections: Sequence[str],
    fences: Sequence[str],
    overrides: Sequence[str],
    commands: Mapping[str, Sequence[str]],
    min_version: tuple[int, int] | None,
    input_contract: str,
    result_contract: str,
    notes: str,
    args_template: Sequence[str],
) -> LanguageSpec:
    """Build an immutable language specification."""
    return LanguageSpec(
        language=language,
        label=label,
        adapter=adapter,
        sections=tuple(sections),
        fences=tuple(fences),
        overrides=tuple(overrides),
        commands={key: tuple(value) for key, value in commands.items()},
        min_version=min_version,
        input_contract=input_contract,
        result_contract=result_contract,
        notes=notes,
        args_template=tuple(args_template),
    )


NODE_RESULT = (
    "Named variable result/output/findings/response/report/verdict, "
    "module.exports, or a single collected variable"
)
PYTHON_RESULT = (
    "Named variable result/output/findings/response/report/verdict, "
    "or a single new example variable"
)
SPECS: dict[str, LanguageSpec] = {
    "python": _spec(
        "python", "Python", "python", ("python", "py"), ("python", "py"),
        ("MAM_PYTHON",),
        {"win32": ("python", "py"), "posix": ("python3", "python")},
        (3, 10),
        "Parsed JSON object as INPUTS; project root added to sys.path",
        PYTHON_RESULT,
        "Temporary script runs with cwd at project root; blocks share one module namespace.",
        ("<temp>/main.py",),
    ),
    "javascript": _spec(
        "javascript", "JavaScript (Node.js)", "node",
        ("javascript", "js", "typescript", "ts"),
        NODE_FENCES, ("MAM_NODE",),
        {"win32": ("node",), "posix": ("node",)}, (18, 0),
        "Parsed JSON object as INPUTS and inputs alias; ESM and CommonJS supported",
        NODE_RESULT,
        "Runs as .mjs from a temporary file in the project root; node_modules resolves normally.",
        ("<projectRoot>/.mam-run-<unique>.mjs",),
    ),
    "typescript": _spec(
        "typescript", "TypeScript (Node.js)", "node",
        ("typescript", "ts", "javascript", "js"),
        NODE_FENCES, ("MAM_NODE",),
        {"win32": ("node",), "posix": ("node",)}, (22, 6),
        "Parsed JSON object as INPUTS and inputs alias; ESM and CommonJS supported",
        NODE_RESULT,
        "Uses Node built-in type stripping; Node 22.6+ needs --experimental-strip-types, Node 24+ is default.",
        ("<node-flags>", "<projectRoot>/.mam-run-<unique>.ts"),
    ),
    "shell": _spec(
        "shell", "Shell", "shell",
        ("shell", "bash", "sh"), ("shell", "bash", "sh"),
        ("MAM_BASH", "MAM_SH"),
        {"win32": ("bash", "sh"), "posix": ("bash", "sh")}, None,
        "MAM_INPUTS JSON and MAM_INPUTS_FILE path in environment",
        "Plain JSON on stdout or __MAM_RESULT__ envelope; optional variables",
        "Windows also probes Git Bash locations under Program Files and LOCALAPPDATA before PATH.",
        ("<temp>/main.sh",),
    ),
    "powershell": _spec(
        "powershell", "PowerShell", "powershell",
        ("powershell", "pwsh", "ps1"),
        ("powershell", "pwsh", "ps1"), ("MAM_POWERSHELL",),
        {"win32": ("pwsh", "powershell"), "posix": ("pwsh", "powershell")},
        None,
        "MAM_INPUTS JSON and MAM_INPUTS_FILE path in environment",
        "Plain JSON on stdout or __MAM_RESULT__ envelope; optional variables",
        "Runs with -NoProfile -NonInteractive and -ExecutionPolicy Bypass on Windows.",
        ("-NoProfile", "-NonInteractive", "-File", "<temp>/main.ps1"),
    ),
    "go": _spec(
        "go", "Go", "go", ("go", "golang"), ("go", "golang"),
        ("MAM_GO",), {"win32": ("go",), "posix": ("go",)}, None,
        "MAM_INPUTS JSON and MAM_INPUTS_FILE path in environment",
        "Plain JSON on stdout or __MAM_RESULT__ envelope; optional variables",
        "Blocks concatenate into main.go; package main is prepended when no package clause exists.",
        ("run", "<temp>/main.go"),
    ),
    "rust": _spec(
        "rust", "Rust", "rust", ("rust", "rs"), ("rust", "rs"),
        ("MAM_RUSTC",), {"win32": ("rustc",), "posix": ("rustc",)}, None,
        "MAM_INPUTS JSON and MAM_INPUTS_FILE path in environment",
        "Plain JSON on stdout or __MAM_RESULT__ envelope; optional variables",
        "Blocks concatenate into main.rs, are wrapped in fn main when absent, and compile with --edition=2021 -O.",
        ("<temp>/main.rs",),
    ),
}
SPEC_ORDER = CANONICAL_LANGUAGES


def _diag(
    code: str,
    message: str,
    severity: str = "error",
    language: str | None = None,
) -> dict[str, Any]:
    """Create a JSON-compatible diagnostic."""
    return {
        "code": code, "severity": severity, "message": message,
        "language": language,
    }


def _normalize_label(value: Any) -> str:
    """Lowercase and trim a section or fence label."""
    return str(value or "").strip().lower()


def _canonical_language(value: Any) -> str | None:
    """Resolve a canonical language name or alias."""
    return ALIASES.get(_normalize_label(value))


def _platform_name(platform: str) -> str:
    """Normalize platform names to win32 or posix."""
    lowered = str(platform or "linux").strip().lower()
    if lowered == "auto":
        return "win32" if os.name == "nt" else "posix"
    if lowered in ("win32", "windows", "win"):
        return "win32"
    if lowered in ("posix", "linux", "darwin", "macos", "mac"):
        return "posix"
    return "posix"


def _parse_version(value: Any) -> tuple[int, int, int] | None:
    """Extract a numeric major.minor.patch tuple from a version string."""
    if value is None:
        return None
    match = re.search(r"(\d+)(?:\.(\d+))?(?:\.(\d+))?", str(value))
    if not match:
        return None
    parts = [int(part) if part is not None else 0 for part in match.groups()]
    return (parts[0], parts[1], parts[2])


def _version_text(version: tuple[int, int, int] | None) -> str | None:
    """Render a parsed version tuple or return None."""
    if version is None:
        return None
    return f"{version[0]}.{version[1]}.{version[2]}"


def _version_ok(
    version: tuple[int, int, int] | None,
    minimum: tuple[int, int] | None,
) -> bool:
    """Compare a parsed version against a two-component minimum."""
    if minimum is None:
        return True
    if version is None:
        return False
    return version[0] > minimum[0] or (
        version[0] == minimum[0] and version[1] >= minimum[1]
    )
```

### Command Selection, Probing, and Reports

```python
def _lookup_inventory(
    inventory: Mapping[str, Any] | None,
    command: str,
) -> dict[str, Any] | None:
    """Return inventory metadata for command, or None when unavailable."""
    if not isinstance(inventory, Mapping) or command not in inventory:
        return None
    value = inventory[command]
    if value is None or value is False:
        return None
    if value is True:
        return {"available": True, "version": None}
    if isinstance(value, str):
        return {"available": True, "version": value}
    if isinstance(value, Mapping):
        if value.get("available") is False:
            return None
        return dict(value)
    return {"available": True, "version": str(value)}


def _ordered_candidates(
    spec: LanguageSpec,
    env: Mapping[str, Any],
    platform: str,
    preferred: str | None,
    diagnostics: list[dict[str, Any]],
) -> tuple[list[str], str]:
    """Resolve override or PATH candidate order and its source label."""
    for override_name in spec.overrides:
        raw = env.get(override_name)
        if isinstance(raw, str) and raw.strip():
            value = raw.strip()
            if "\x00" in value:
                diagnostics.append(_diag(
                    "INVALID_OVERRIDE",
                    f"{override_name} contains a NUL character",
                    "error", spec.language,
                ))
                return [], f"override:{override_name}"
            return [value], f"override:{override_name}"
    base = list(spec.commands[platform])
    if preferred and isinstance(preferred, str) and preferred.strip():
        choice = preferred.strip()
        if choice not in base:
            diagnostics.append(_diag(
                "PREFERRED_NOT_STANDARD",
                f"preferred command '{choice}' is not a standard {spec.language} candidate; tried first",
                "info", spec.language,
            ))
        base = [choice] + [item for item in base if item != choice]
    return base, "path"


def _typescript_support(
    command: str,
    entry: Mapping[str, Any],
    version: tuple[int, int, int] | None,
    diagnostics: list[dict[str, Any]],
) -> tuple[bool, str | None]:
    """Decide whether a Node runtime supports TypeScript type stripping."""
    explicit = entry.get("typescriptSupport", entry.get("typescript"))
    if isinstance(explicit, bool):
        if explicit:
            if version is not None and version >= (24, 0, 0):
                return True, None
            if version is not None and version >= (22, 6, 0):
                return True, "--experimental-strip-types"
            return True, "--experimental-strip-types"
        diagnostics.append(_diag(
            "TYPESCRIPT_UNSUPPORTED",
            "This Node.js runtime does not support TypeScript type stripping; use Node 22.6+ or a JavaScript block",
            "error", "typescript",
        ))
        return False, None
    if version is not None and version >= (24, 0, 0):
        return True, None
    if version is not None and version >= (22, 6, 0):
        return True, "--experimental-strip-types"
    diagnostics.append(_diag(
        "TYPESCRIPT_UNSUPPORTED",
        "This Node.js runtime does not support TypeScript type stripping; use Node 22.6+ or a JavaScript block",
        "error", "typescript",
    ))
    return False, None


def select_runtime(
    language: Any,
    *,
    env: Mapping[str, Any] | None = None,
    platform: str = "linux",
    inventory: Mapping[str, Any] | None = None,
    preferred: str | None = None,
) -> dict[str, Any]:
    """Resolve one language to a runtime command with validation."""
    env_map = env if isinstance(env, Mapping) else {}
    plat = _platform_name(platform)
    canonical = _canonical_language(language)
    diagnostics: list[dict[str, Any]] = []
    base = {
        "ok": False,
        "language": canonical,
        "requested": language,
        "platform": plat,
        "status": "missing",
        "command": None,
        "version": None,
        "source": None,
        "candidatesTried": [],
        "versionFlag": None,
        "overrideEnv": None,
    }
    if canonical is None:
        diagnostics.append(_diag(
            "UNKNOWN_LANGUAGE",
            f"unsupported language: {language}",
            "error", None,
        ))
        return {**base, "diagnostics": diagnostics,
                "summary": {"tried": 0, "errors": 1}}
    spec = SPECS[canonical]
    candidates, source = _ordered_candidates(
        spec, env_map, plat, preferred, diagnostics,
    )
    base["source"] = source
    if source.startswith("override:"):
        base["overrideEnv"] = source.split(":", 1)[1]
    tried: list[dict[str, Any]] = []
    incompatible_diagnostics: list[dict[str, Any]] = []
    selected: dict[str, Any] | None = None
    for command in candidates:
        entry = _lookup_inventory(inventory, command)
        if entry is None:
            tried.append({"command": command, "status": "missing"})
            continue
        raw_version = entry.get("version")
        parsed = _parse_version(raw_version)
        minimum = spec.min_version
        if minimum is not None and parsed is None:
            tried.append({
                "command": command, "status": "incompatible",
                "version": raw_version,
            })
            incompatible_diagnostics.append(_diag(
                "VERSION_UNPARSEABLE",
                f"{canonical} runtime version could not be parsed: {raw_version}",
                "error", canonical,
            ))
            continue
        if canonical != "typescript" and not _version_ok(parsed, minimum):
            minimum_text = (
                f"{minimum[0]}.{minimum[1]}" if minimum is not None else "any"
            )
            tried.append({
                "command": command, "status": "incompatible",
                "version": raw_version,
            })
            incompatible_diagnostics.append(_diag(
                "RUNTIME_VERSION_INCOMPATIBLE",
                f"{canonical} requires {minimum_text}+ but {command} is {raw_version}",
                "error", canonical,
            ))
            continue
        version_flag: str | None = None
        if canonical == "typescript":
            supported, version_flag = _typescript_support(
                command, entry, parsed, incompatible_diagnostics,
            )
            if not supported:
                tried.append({
                    "command": command, "status": "incompatible",
                    "version": raw_version,
                })
                break
        tried.append({
            "command": command,
            "status": "selected",
            "version": raw_version,
        })
        selected = {
            "command": command,
            "version": raw_version,
            "versionParsed": list(parsed) if parsed is not None else None,
            "versionFlag": version_flag,
            "argsTemplate": _args_for(spec, canonical, version_flag),
        }
        break
    if selected is None:
        tried_text = ", ".join(candidates) if candidates else "none"
        if incompatible_diagnostics:
            diagnostics.extend(incompatible_diagnostics)
            status = "incompatible"
            error_code = incompatible_diagnostics[0]["code"]
        else:
            status = "missing"
            diagnostics.append(_diag(
                "RUNTIME_NOT_FOUND",
                f"{canonical} runtime not found (tried {tried_text})",
                "error", canonical,
            ))
            error_code = "RUNTIME_NOT_FOUND"
        return {
            **base,
            "status": status,
            "candidatesTried": tried,
            "diagnostics": diagnostics,
            "errorCode": error_code,
            "summary": {
                "tried": len(tried),
                "errors": sum(1 for d in diagnostics if d["severity"] == "error"),
            },
        }
    return {
        **base,
        "ok": True,
        "status": "selected",
        "command": selected["command"],
        "version": selected["version"],
        "versionParsed": selected["versionParsed"],
        "versionFlag": selected["versionFlag"],
        "argsTemplate": selected["argsTemplate"],
        "candidatesTried": tried,
        "diagnostics": diagnostics,
        "errorCode": None,
        "summary": {
            "tried": len(tried),
            "errors": 0,
            "info": sum(1 for d in diagnostics if d["severity"] == "info"),
        },
    }


def _args_for(
    spec: LanguageSpec,
    language: str,
    version_flag: str | None,
) -> list[str]:
    """Return the deterministic argument template for a selection."""
    if language == "typescript" and version_flag:
        return [version_flag] + list(spec.args_template)
    if language == "typescript":
        return list(spec.args_template[1:])
    return list(spec.args_template)


def probe_languages(
    *,
    env: Mapping[str, Any] | None = None,
    platform: str = "linux",
    inventory: Mapping[str, Any] | None = None,
    languages: Sequence[str] | None = None,
) -> dict[str, Any]:
    """Probe runtime availability for all or selected languages."""
    diagnostics: list[dict[str, Any]] = []
    if languages is None:
        requested = list(SPEC_ORDER)
    else:
        requested = []
        for item in languages:
            canonical = _canonical_language(item)
            if canonical is None:
                diagnostics.append(_diag(
                    "UNKNOWN_LANGUAGE",
                    f"unsupported language: {item}",
                    "error", None,
                ))
            elif canonical not in requested:
                requested.append(canonical)
    entries: list[dict[str, Any]] = []
    for language in requested:
        selection = select_runtime(
            language, env=env, platform=platform,
            inventory=inventory,
        )
        diagnostics.extend(selection["diagnostics"])
        spec = SPECS[language]
        entries.append({
            "language": language,
            "label": spec.label,
            "adapter": spec.adapter,
            "status": selection["status"],
            "ok": selection["ok"],
            "command": selection["command"],
            "version": selection["version"],
            "source": selection["source"],
            "overrideEnv": selection["overrideEnv"],
            "candidatesTried": selection["candidatesTried"],
            "versionFlag": selection["versionFlag"],
            "diagnostics": selection["diagnostics"],
        })
    available = [e["language"] for e in entries if e["ok"]]
    missing = [e["language"] for e in entries if e["status"] == "missing"]
    incompatible = [
        e["language"] for e in entries if e["status"] == "incompatible"
    ]
    errors = sum(1 for d in diagnostics if d["severity"] == "error")
    all_available = len(available) == len(requested) and errors == 0
    return {
        "ok": all_available,
        "platform": _platform_name(platform),
        "languages": entries,
        "available": available,
        "missing": missing,
        "incompatible": incompatible,
        "diagnostics": diagnostics,
        "summary": {
            "requested": len(requested),
            "available": len(available),
            "missing": len(missing),
            "incompatible": len(incompatible),
            "errors": errors,
        },
    }


def describe_languages(language: Any = None) -> dict[str, Any]:
    """Describe static runtime metadata for all or one language."""
    diagnostics: list[dict[str, Any]] = []
    if language is None:
        names = list(SPEC_ORDER)
    else:
        canonical = _canonical_language(language)
        if canonical is None:
            diagnostics.append(_diag(
                "UNKNOWN_LANGUAGE",
                f"unsupported language: {language}",
                "error", None,
            ))
            return {
                "ok": False, "count": 0, "languages": [],
                "adapterOrder": list(ADAPTER_ORDER),
                "aliases": dict(sorted(ALIASES.items())),
                "diagnostics": diagnostics,
                "summary": {"languages": 0, "errors": 1},
            }
        names = [canonical]
    entries = []
    for index, name in enumerate(names):
        spec = SPECS[name]
        metadata = spec.as_dict("win32")
        metadata["adapterOrder"] = list(ADAPTER_ORDER).index(ADAPTER_FAMILY[name]) + 1
        metadata["defaultCommands"] = list(spec.commands["posix"])
        metadata["describedPlatform"] = "both"
        metadata["order"] = (SPEC_ORDER.index(name) + 1) if language is None else 1
        entries.append(metadata)
    return {
        "ok": True,
        "count": len(entries),
        "languages": entries,
        "adapterOrder": list(ADAPTER_ORDER),
        "aliases": dict(sorted(ALIASES.items())),
        "diagnostics": diagnostics,
        "summary": {
            "languages": len(entries),
            "errors": 0,
            "fenceAliases": sum(len(item["fences"]) for item in entries),
        },
    }
```

```python
def _descriptor_blocks(blocks: Any) -> list[dict[str, Any]]:
    """Normalize block descriptors supplied to compatibility_report."""
    if isinstance(blocks, Mapping):
        raw = blocks.get("blocks")
        if isinstance(raw, Sequence) and not isinstance(raw, (str, bytes)):
            return [dict(item) for item in raw if isinstance(item, Mapping)]
        result: list[dict[str, Any]] = []
        for section, fences in blocks.items():
            if section == "blocks":
                continue
            if isinstance(fences, str):
                result.append({"section": section, "fence": fences})
            elif isinstance(fences, Sequence):
                for entry in fences:
                    if isinstance(entry, str):
                        result.append({"section": section, "fence": entry})
                    elif isinstance(entry, Mapping):
                        merged = {"section": section}
                        merged.update(entry)
                        result.append(merged)
        return result
    if isinstance(blocks, Sequence) and not isinstance(blocks, (str, bytes)):
        return [dict(item) for item in blocks if isinstance(item, Mapping)]
    return []


def compatibility_report(
    blocks: Any,
    *,
    env: Mapping[str, Any] | None = None,
    platform: str = "linux",
    inventory: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Report runtime compatibility for a module's code blocks."""
    descriptors = _descriptor_blocks(blocks)
    diagnostics: list[dict[str, Any]] = []
    unique_families = list(dict.fromkeys(ADAPTER_FAMILY.values()))
    groups = {
        family: {"implementation": [], "tests": [], "examples": []}
        for family in unique_families
    }
    for index, entry in enumerate(descriptors):
        section = _normalize_label(entry.get("section"))
        fence = _normalize_label(
            entry.get("fence", entry.get("language", entry.get("lang")))
        )
        section_family = SECTION_FAMILY.get(section)
        phase = PHASES.get(section)
        fence_family = FENCE_FAMILY.get(fence)
        if section_family is None and phase is None:
            continue
        if fence_family is None:
            diagnostics.append(_diag(
                "IGNORED_NON_EXECUTABLE_FENCE",
                f"block {index} fence '{fence}' is not executable",
                "info", None,
            ))
            continue
        if phase is not None:
            groups[fence_family][phase].append(
                {"index": index, "fence": fence},
            )
            continue
        if section_family != fence_family:
            diagnostics.append(_diag(
                "FENCE_SECTION_MISMATCH",
                f"block {index} fence '{fence}' does not match section '{section}'",
                "warning", None,
            ))
            continue
        groups[section_family]["implementation"].append(
            {"index": index, "fence": fence},
        )
    required: list[str] = []
    for family in unique_families:
        bucket = groups[family]
        implementation = bucket["implementation"]
        tests = bucket["tests"]
        examples = bucket["examples"]
        if not implementation:
            if tests or examples:
                diagnostics.append(_diag(
                    "PHASE_WITHOUT_IMPLEMENTATION",
                    f"{family} phases have no implementation block and are not executed",
                    "warning", None,
                ))
            continue
        if family == "node":
            all_fences = [
                item["fence"]
                for item in implementation + tests + examples
            ]
            is_ts = any(item in TS_FENCES for item in all_fences)
            required.append("typescript" if is_ts else "javascript")
        else:
            required.append(FAMILY_LANGUAGE[family])
    runtimes: list[dict[str, Any]] = []
    for language in required:
        selection = select_runtime(
            language, env=env, platform=platform, inventory=inventory,
        )
        diagnostics.extend(selection["diagnostics"])
        runtimes.append({
            "language": language,
            "ok": selection["ok"],
            "status": selection["status"],
            "command": selection["command"],
            "version": selection["version"],
            "source": selection["source"],
            "overrideEnv": selection["overrideEnv"],
            "versionFlag": selection["versionFlag"],
            "argsTemplate": selection.get("argsTemplate", []),
            "candidatesTried": selection["candidatesTried"],
            "diagnostics": selection["diagnostics"],
        })
    compatible = all(item["ok"] for item in runtimes)
    missing = [item["language"] for item in runtimes
               if item["status"] == "missing"]
    incompatible = [item["language"] for item in runtimes
                    if item["status"] == "incompatible"]
    return {
        "ok": compatible,
        "compatible": compatible,
        "platform": _platform_name(platform),
        "required": required,
        "runtimes": runtimes,
        "missing": missing,
        "incompatible": incompatible,
        "diagnostics": diagnostics,
        "summary": {
            "blocks": len(descriptors),
            "required": len(required),
            "selected": sum(1 for item in runtimes if item["ok"]),
            "missing": len(missing),
            "incompatible": len(incompatible),
            "errors": sum(
                1 for item in diagnostics if item["severity"] == "error"
            ),
        },
    }
```

## Guarantees

- `describe_languages` always returns the complete static matrix for every
  canonical language and alias, independent of the host environment.
- Override discovery inspects only `MAM_PYTHON`, `MAM_NODE`, `MAM_BASH`,
  `MAM_SH`, `MAM_POWERSHELL`, `MAM_GO`, and `MAM_RUSTC`. No other parent
  variable influences candidate order.
- A non-empty override is never mixed with PATH fallback candidates, matching
  executor behavior; an empty or whitespace-only override falls back to PATH.
- Missing runtimes are reported as `RUNTIME_NOT_FOUND` with the exact tried
  candidate list. Version failures are reported as
  `RUNTIME_VERSION_INCOMPATIBLE` or `VERSION_UNPARSEABLE`.
- TypeScript selection reports `TYPESCRIPT_UNSUPPORTED` below Node 22.6 and
  selects `--experimental-strip-types` for Node 22.6 through 23.x.
- Probe, selection, and compatibility calls are pure functions; they never
  inspect PATH, spawn processes, or read files.
- Results use only JSON types and preserve deterministic ordering for equal
  inputs, including diagnostic order.

## Compatibility Window

- Matrix version `2.0.0` tracks the runtime adapter contract in
  `cli/src/commands/codeblock-runtime.ts` and the aliases documented in the
  code blocks guide.
- Python 3.10+, Node.js 18+ for JavaScript, Node.js 22.6+ for TypeScript, and
  any install of bash/sh, pwsh/powershell, go, and rustc are supported.
- Inventory entries may be version strings, booleans, or mappings carrying
  `version`, `available`, and optional `typescript` or `typescriptSupport`
  fields. Additional metadata keys are ignored.
- Adding a language or alias is a minor change. Removing a language, changing
  override precedence, or changing default candidate order is a breaking change.
- Platform normalization accepts `linux`, `posix`, `darwin`, `win32`,
  `windows`, `win`, and `auto`. Unknown platform strings normalize to posix.

## Breaking Change Policy

- Changing `ADAPTER_ORDER`, override environment variable names, or default
  command candidates requires a major version bump because dry-run plans and CI
  compatibility gates depend on them.
- Raising minimum versions is a breaking change; lowering them is a minor
  compatibility improvement.
- Changing diagnostic codes or status strings (`selected`, `missing`,
  `incompatible`) breaks consumers and requires a major release.
- New optional metadata fields and new info diagnostics may ship in minor
  releases without changing existing return shapes.
- The runtime matrix and contracts module must be updated together whenever
  the execution order or fence aliases change.

## Tests

```python
def _inventory_all():
    return {
        "python": {"version": "3.12.4"},
        "node": {"version": "v22.6.0", "typescript": True},
        "bash": {"version": "5.2.21"},
        "pwsh": {"version": "7.4.1"},
        "go": {"version": "go1.22.5"},
        "rustc": {"version": "1.79.0"},
    }


def test_describe_languages_matrix():
    report = describe_languages()
    assert report["ok"] is True
    assert report["count"] == 7
    assert [item["language"] for item in report["languages"]] == list(CANONICAL_LANGUAGES)
    assert report["adapterOrder"] == list(ADAPTER_ORDER)
    python = describe_languages("py")["languages"][0]
    assert python["language"] == "python"
    assert python["sections"] == ["python", "py"]
    assert python["fences"] == ["python", "py"]
    assert python["overrideEnv"] == ["MAM_PYTHON"]
    assert python["commands"]["win32"] == ["python", "py"]
    assert python["commands"]["posix"] == ["python3", "python"]
    assert python["minVersion"] == "3.10"
    javascript = describe_languages("javascript")["languages"][0]
    assert set(javascript["fences"]) == {"javascript", "js", "typescript", "ts"}
    assert javascript["minVersion"] == "18.0"
    typescript = describe_languages("ts")["languages"][0]
    assert typescript["adapter"] == "node"
    assert typescript["minVersion"] == "22.6"
    shell = describe_languages("bash")["languages"][0]
    assert shell["overrideEnv"] == ["MAM_BASH", "MAM_SH"]
    assert describe_languages("cobol")["ok"] is False
    assert describe_languages("cobol")["diagnostics"][0]["code"] == "UNKNOWN_LANGUAGE"


def test_select_runtime_override_and_fallback():
    env = {"MAM_PYTHON": "C:/tools/python.exe"}
    inventory = {"C:/tools/python.exe": "3.12.1", "python": "3.11.0"}
    selected = select_runtime("python", env=env, platform="win32", inventory=inventory)
    assert selected["ok"] is True
    assert selected["command"] == "C:/tools/python.exe"
    assert selected["source"] == "override:MAM_PYTHON"
    assert selected["overrideEnv"] == "MAM_PYTHON"
    assert selected["version"] == "3.12.1"
    assert selected["versionParsed"] == [3, 12, 1]
    assert [item["command"] for item in selected["candidatesTried"]] == ["C:/tools/python.exe"]
    missing_override = select_runtime(
        "python", env=env, platform="win32", inventory={"python": "3.12.1"},
    )
    assert missing_override["ok"] is False
    assert missing_override["diagnostics"][0]["code"] == "RUNTIME_NOT_FOUND"
    assert "C:/tools/python.exe" in missing_override["diagnostics"][0]["message"]
    empty_override = select_runtime(
        "python", env={"MAM_PYTHON": "   "}, platform="posix",
        inventory={"python3": "3.12.0"},
    )
    assert empty_override["ok"] is True
    assert empty_override["command"] == "python3"
    assert empty_override["source"] == "path"
    assert empty_override["overrideEnv"] is None


def test_select_runtime_path_fallback_versions_and_preference():
    win = select_runtime(
        "python", platform="win32", inventory={"py": "3.12.2"},
    )
    assert win["ok"] is True
    assert win["command"] == "py"
    assert [item["command"] for item in win["candidatesTried"]] == ["python", "py"]
    assert [item["status"] for item in win["candidatesTried"]] == ["missing", "selected"]
    posix = select_runtime(
        "python", platform="linux", inventory={"python": "3.12.0"},
    )
    assert posix["command"] == "python"
    assert [item["command"] for item in posix["candidatesTried"]] == ["python3", "python"]
    old = select_runtime(
        "javascript", platform="posix", inventory={"node": "v16.20.0"},
    )
    assert old["ok"] is False
    assert old["status"] == "incompatible"
    assert old["diagnostics"][0]["code"] == "RUNTIME_VERSION_INCOMPATIBLE"
    unparseable = select_runtime(
        "go", platform="posix", inventory={"go": "custom-build"},
    )
    assert unparseable["ok"] is True
    assert unparseable["versionParsed"] is None
    preferred = select_runtime(
        "shell", platform="posix", inventory={"bash": "5.2", "sh": "5.2"},
        preferred="sh",
    )
    assert preferred["ok"] is True
    assert preferred["command"] == "sh"
    assert preferred["diagnostics"] == []
    info = select_runtime(
        "go", platform="posix", inventory={"go": "1.22", "custom-go": "1.23"},
        preferred="custom-go",
    )
    assert info["ok"] is True
    assert info["command"] == "custom-go"
    assert info["diagnostics"][0]["code"] == "PREFERRED_NOT_STANDARD"
    assert info["diagnostics"][0]["severity"] == "info"
    unknown = select_runtime("cobol")
    assert unknown["ok"] is False
    assert unknown["diagnostics"][0]["code"] == "UNKNOWN_LANGUAGE"
    bad_override = select_runtime(
        "python", env={"MAM_PYTHON": "bad\x00path"}, inventory={},
    )
    assert bad_override["ok"] is False
    assert bad_override["diagnostics"][0]["code"] == "INVALID_OVERRIDE"


def test_typescript_version_thresholds():
    below = select_runtime(
        "typescript", platform="posix", inventory={"node": "v22.5.0"},
    )
    assert below["ok"] is False
    assert below["status"] == "incompatible"
    assert below["diagnostics"][0]["code"] == "TYPESCRIPT_UNSUPPORTED"
    flag = select_runtime(
        "typescript", platform="posix", inventory={"node": "v22.6.0"},
    )
    assert flag["ok"] is True
    assert flag["versionFlag"] == "--experimental-strip-types"
    assert flag["argsTemplate"][0] == "--experimental-strip-types"
    default = select_runtime(
        "typescript", platform="posix", inventory={"node": "v24.1.0"},
    )
    assert default["ok"] is True
    assert default["versionFlag"] is None
    assert default["argsTemplate"][0] == "<projectRoot>/.mam-run-<unique>.ts"
    explicit = select_runtime(
        "typescript", platform="posix",
        inventory={"node": {"version": "v24.0.0", "typescript": False}},
    )
    assert explicit["ok"] is False
    assert explicit["diagnostics"][0]["code"] == "TYPESCRIPT_UNSUPPORTED"
    js_alias = select_runtime(
        "js", platform="posix", inventory={"node": "v18.20.0"},
    )
    assert js_alias["ok"] is True
    assert js_alias["language"] == "javascript"


def test_probe_languages_reports_groups():
    report = probe_languages(
        platform="win32", inventory=_inventory_all(),
    )
    assert report["ok"] is True
    assert report["available"] == list(CANONICAL_LANGUAGES)
    assert report["missing"] == []
    assert report["incompatible"] == []
    assert report["summary"]["requested"] == 7
    assert report["summary"]["available"] == 7
    partial = probe_languages(
        platform="linux", inventory={"python3": "3.12.0"},
        env={"MAM_GO": "/opt/go"},
    )
    assert partial["ok"] is False
    assert partial["available"] == ["python"]
    assert "go" in partial["missing"]
    assert "node" not in partial["missing"]
    go = [item for item in partial["languages"] if item["language"] == "go"][0]
    assert go["status"] == "missing"
    assert go["source"] == "override:MAM_GO"
    subset = probe_languages(
        platform="linux", inventory={"python3": "3.12.0"},
        languages=["py", "rust"],
    )
    assert subset["summary"]["requested"] == 2
    assert subset["available"] == ["python"]
    assert subset["missing"] == ["rust"]
    bad = probe_languages(platform="linux", inventory={}, languages=["cobol"])
    assert bad["ok"] is False
    assert bad["diagnostics"][0]["code"] == "UNKNOWN_LANGUAGE"
    missing_env = probe_languages(
        platform="linux", inventory=_inventory_all(),
        env={"MAM_NODE": "/missing/node"},
    )
    node = [item for item in missing_env["languages"] if item["language"] == "javascript"][0]
    assert node["ok"] is False
    assert node["status"] == "missing"
    assert node["overrideEnv"] == "MAM_NODE"


def test_compatibility_report_groups_and_decisions():
    blocks = [
        {"section": "JavaScript", "fence": "javascript", "source": "const a = 1;"},
        {"section": "Python", "fence": "python", "source": "a = 1"},
        {"section": "Tests", "fence": "python", "source": "assert a == 1"},
        {"section": "Tests", "fence": "ts", "source": "// test"},
        {"section": "Purpose", "fence": "python", "source": "doc"},
        {"section": "Python", "fence": "json", "source": "{}"},
        {"section": "Python", "fence": "javascript", "source": "mismatch"},
    ]
    report = compatibility_report(
        blocks, platform="win32", inventory=_inventory_all(),
    )
    assert report["ok"] is True
    assert report["compatible"] is True
    assert report["required"] == ["python", "typescript"]
    assert report["summary"]["selected"] == 2
    assert report["summary"]["errors"] == 0
    codes = {item["code"] for item in report["diagnostics"]}
    assert "IGNORED_NON_EXECUTABLE_FENCE" in codes
    assert "FENCE_SECTION_MISMATCH" in codes
    js_report = compatibility_report(
        [{"section": "JavaScript", "fence": "js", "source": "x"}],
        platform="linux", inventory={"node": "v20.11.0"},
    )
    assert js_report["required"] == ["javascript"]
    assert js_report["compatible"] is True
    blocked = compatibility_report(
        [{"section": "Rust", "fence": "rs", "source": "fn main() {}"}],
        platform="linux", inventory={"python3": "3.12.0"},
    )
    assert blocked["compatible"] is False
    assert blocked["missing"] == ["rust"]
    assert blocked["diagnostics"][0]["code"] == "RUNTIME_NOT_FOUND"
    empty = compatibility_report([], inventory={})
    assert empty["compatible"] is True
    assert empty["required"] == []
    assert empty["summary"]["required"] == 0
    mapping_form = compatibility_report(
        {"Go": ["go"], "Tests": ["go"]},
        platform="linux", inventory={"go": "1.22.0"},
    )
    assert mapping_form["required"] == ["go"]
    assert mapping_form["compatible"] is True
    overridden = compatibility_report(
        [{"section": "Shell", "fence": "bash", "source": "echo ok"}],
        env={"MAM_BASH": "/custom/bash"}, platform="linux",
        inventory={"/custom/bash": "5.2.0"},
    )
    assert overridden["compatible"] is True
    assert overridden["runtimes"][0]["source"] == "override:MAM_BASH"
    assert overridden["runtimes"][0]["overrideEnv"] == "MAM_BASH"


_RUNTIME_TEST_FUNCTIONS = [
    test_describe_languages_matrix,
    test_select_runtime_override_and_fallback,
    test_select_runtime_path_fallback_versions_and_preference,
    test_typescript_version_thresholds,
    test_probe_languages_reports_groups,
    test_compatibility_report_groups_and_decisions,
]

for _runtime_test in _RUNTIME_TEST_FUNCTIONS:
    _runtime_test()
print(f"PASS: {len(_RUNTIME_TEST_FUNCTIONS)} runtime matrix tests")
```

## Examples

### Describe Python and TypeScript Aliases

```python
info = describe_languages()
print(info["summary"]["languages"], info["adapterOrder"])
py = describe_languages("py")["languages"][0]
print(py["sections"], py["overrideEnv"], py["minVersion"])
ts = describe_languages("ts")["languages"][0]
print(ts["adapter"], ts["minVersion"], ts["fences"])
```

### Select a Runtime with an Override

```python
selection = select_runtime(
    "javascript",
    env={"MAM_NODE": "/opt/node/bin/node"},
    platform="linux",
    inventory={"/opt/node/bin/node": "v20.11.0"},
)
print(selection["ok"], selection["command"], selection["version"])
```

### Report Compatibility for a Mixed Module

```python
blocks = [
    {"section": "Python", "fence": "python", "source": "x = 1"},
    {"section": "Go", "fence": "golang", "source": "package main"},
    {"section": "Tests", "fence": "python", "source": "assert x == 1"},
]
report = compatibility_report(
    blocks,
    platform="linux",
    inventory={"python3": "3.12.1", "go": "go1.22.4"},
)
print(report["compatible"], report["required"], report["summary"])
```

## Conformance

- [ ] Frontmatter preserves id `multilang-runtime-matrix`, name
  `Runtime Matrix Module`, version `2.0.0`, type `module`, author `MAM Team`,
  license `MIT`, runtime `python >=3.12`, tags
  `example`/`multilang`/`runtime`, empty dependencies, capabilities
  `probe_languages`, `describe_languages`, `select_runtime`,
  `compatibility_report`, and filesystem read permission.
- [ ] Matrix covers python, javascript, typescript, shell, powershell, go, and
  rust with section headings, fence aliases, override variables, platform
  commands, minimum versions, input and result contracts, and notes.
- [ ] Overrides act as sole candidates; empty overrides fall back to PATH;
  non-standard preferred candidates are appended with an info diagnostic.
- [ ] Probe reports separate available, missing, and incompatible lists and
  emits stable diagnostic codes.
- [ ] Compatibility report groups same-family phases, promotes Node groups to
  TypeScript when any TypeScript fence is collected, ignores data fences, and
  reports missing or incompatible runtimes.
- [ ] All functions are pure and return JSON-compatible deterministic objects.
- [ ] All Python tests pass when Python fences under `## Python` and `## Tests`
  execute in document order and print `PASS`.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Unknown language or alias | `UNKNOWN_LANGUAGE` | Use one of the seven canonical names or documented aliases |
| Override contains NUL | `INVALID_OVERRIDE` | Provide a valid executable path or command |
| Runtime absent from inventory | `RUNTIME_NOT_FOUND` | Install the runtime or set the matching `MAM_*` override |
| Runtime version below minimum | `RUNTIME_VERSION_INCOMPATIBLE` | Upgrade Python, Node.js, or use JavaScript instead of TypeScript |
| Version string cannot be parsed | `VERSION_UNPARSEABLE` | Supply major.minor version text in the inventory |
| Node lacks TypeScript type stripping | `TYPESCRIPT_UNSUPPORTED` | Use Node 22.6+ with the flag, Node 24+, or a JavaScript block |
| Preferred command not standard | `PREFERRED_NOT_STANDARD` (info) | Keep preference on a standard candidate or expect fallback order |
| Phase blocks lack implementation | `PHASE_WITHOUT_IMPLEMENTATION` | Add the implementation block or remove the phase |
| Fence does not match section | `FENCE_SECTION_MISMATCH` | Move the block to the matching language section |
| Data fence ignored | `IGNORED_NON_EXECUTABLE_FENCE` | Use a data section rather than an executable section |

## Quick Reference

| Task | Function |
|------|----------|
| Probe runtimes from an inventory | `probe_languages(platform=..., inventory=...)` |
| Describe matrix metadata | `describe_languages(language=None)` |
| Select one runtime | `select_runtime(language, env=..., platform=..., inventory=...)` |
| Check module compatibility | `compatibility_report(blocks, env=..., platform=..., inventory=...)` |
| Canonical languages | `CANONICAL_LANGUAGES` |
| Adapter order | `ADAPTER_ORDER` |
| Alias map | `ALIASES` |
| Language metadata model | `LanguageSpec`, `SPECS` |
| Toolchain environment allowlist | `TOOLCHAIN_ENV` |
| Default platform | `linux` |

## Related Modules

- [Multilang Contracts](./contracts.mam) defines the execution agreement,
  result marker, named variables, and output shape this matrix supports.
- [Code Block Execution Contract](./codeblock-contract.mam) turns validated
  blocks into process plans using the runtimes selected here.
- [Code Block Hardening Policy](./sandbox-policy.mam) owns environment
  filtering, working directory, timeout, and output-cap rules.
- [Execution Result Validator](./result-validator.mam) validates records
  produced by the selected runtimes.
- [Multilang Demo](../system.mam) demonstrates Python and JavaScript blocks
  running through the runtime selection rules.
- [Multilang README](../README.md) documents prerequisites, overrides, and the
  Windows-safe input file workflow.

## References

- [Code Blocks Guide](../../../../docs/guides/codeblocks.md)
- [Multilang Demo System](../system.mam)
- [Code Block Runtime Implementation](../../../../cli/src/commands/codeblock-runtime.ts)
- [LIR Policy Defaults](../../../../runtime/src/lir/types.ts)
- [LIR Environment Filtering](../../../../runtime/src/lir/env.ts)
- [MAM Specification](../../../../spec/SPEC.md)
