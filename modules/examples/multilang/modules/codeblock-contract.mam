---
# MAM Metadata
id: multilang-codeblock-contract
name: Code Block Execution Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  Deterministic code-block execution contract that validates blocks and fence
  aliases, builds ordered process plans, parses __MAM_RESULT__ output, and
  normalizes runtime errors into a stable taxonomy.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - multilang
  - codeblocks

dependencies: []

capabilities:
  - validate_block
  - build_process_plan
  - parse_result
  - normalize_error

permissions:
  filesystem:
    - read
---

# Code Block Execution Contract

A code block is only executable when its section heading, fence language,
position, and content satisfy the executor's collection rules. This module
turns that collection and normalization contract into pure reference
functions that validate blocks, assemble deterministic process plans, parse
runtime output, and classify failures.

## Purpose

Provide one executable description of how fenced code blocks become process
invocations and normalized execution results. `validate_block` checks a single
block, `build_process_plan` groups all blocks into per-language process plans,
`parse_result` implements the `__MAM_RESULT__` and plain-JSON output protocol,
and `normalize_error` maps runtime diagnostics onto the shared failure
taxonomy.

The reference implementation performs no subprocess execution, network access,
or filesystem writes. It consumes in-memory block descriptors and strings, and
returns JSON-compatible envelopes with deterministic ordering. It mirrors the
observable behavior of `cli/src/commands/codeblock-runtime.ts` so plans and
parsed records can be compared in tests without launching a runtime.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| block | object | Conditional | One block descriptor with `section`, `fence` or `language`, and `source` |
| blocks | array or object | Conditional | Sequence of block descriptors or section-to-fence mapping |
| project_root | string | No | Project working directory recorded in each process plan entry |
| inputs | any | No | Parsed JSON input object serialized into MAM_INPUTS for planning |
| timeout_ms | int | No | Per-process timeout bound, 1 to 300000 milliseconds |
| max_output_bytes | int | No | Per-stream output cap, 1 to 1048576 bytes |
| stdout | string | Conditional | Captured standard output parsed by `parse_result` |
| error | string or object | Conditional | Failure message or execution record normalized by `normalize_error` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when validation, planning, or execution parsing succeeded |
| executable | boolean | True when a block is collected for execution |
| language | string | Canonical runtime language associated with a block or plan group |
| plan | array | Ordered process plan entries produced by `build_process_plan` |
| status | string | `ok` or `error` from `parse_result` |
| stdout | string | Captured stdout with the marker line removed, or null when empty |
| result | any | Parsed result value, or null when absent |
| variables | object | Parsed variables mapping, or null when absent or empty |
| error | string | Normalized diagnostic message, or null for successful parses |
| category | string | Failure family returned by `normalize_error` |
| code | string | Stable diagnostic or failure code |
| diagnostics | array | Structured diagnostics emitted during validation or planning |
| summary | object | Deterministic counts for the returned envelope |

## Capabilities

### validate_block

Validate one code block descriptor. The block must carry a section and a
fence language, a closed fence marker, and a string source. Blocks under
implementation sections are executable only when the fence belongs to that
section's adapter family. Blocks under `## Tests` and `## Examples` attach to
the language of their fence. Data fences and documentation blocks are
reported as non-executable with informational diagnostics instead of errors.

### build_process_plan

Validate every block, ignore non-executable blocks with diagnostics, and group
collected blocks by adapter family. Each group requires at least one
implementation block; its process combines implementation, test, and example
sources in phase order while preserving document order within each phase.
Groups are emitted in adapter order: Python, Node (JavaScript or TypeScript),
Shell, PowerShell, Go, and Rust. Each entry records temp-file strategy, cwd,
timeout, output cap, input transport, result protocol, and deterministic
digests of its combined unit bundle.

### parse_result

Parse captured stdout according to the language's output protocol. Python and
Node-family languages use the marker protocol: the last line that starts with
`__MAM_RESULT__` is decoded as a JSON object and removed from captured stdout.
Shell, PowerShell, Go, and Rust use auto mode: a marker line wins, otherwise
stdout is decoded as plain JSON when possible and treated as log text
otherwise. Truncation, timeout, spawn failures, invalid markers, and nonzero
exits produce normalized errors with deterministic precedence.

### normalize_error

Normalize a message, structured flags, or an execution record into one
failure taxonomy: missing runtime, timeout, output overflow, invalid result
marker, serialization error, compile error, assertion failure, language
exception, nonzero exit, spawn failure, preparation failure, runtime
incompatibility, or unknown. The result carries category, code, language,
message, retryability, phase, and limit details.

## Rules

- Executable implementation sections and fence families match exactly:
  Python/PY with `python`/`py`; JavaScript, TypeScript, JS, TS with
  `javascript`/`js`/`typescript`/`ts`; Shell, Bash, SH with
  `shell`/`bash`/`sh`; PowerShell, Pwsh, PS1 with `powershell`/`pwsh`/`ps1`;
  Go, Golang with `go`/`golang`; Rust, RS with `rust`/`rs`.
- `## Tests` and `## Examples` accept any recognized executable fence; those
  blocks join the process for their fence's adapter family.
- A language family executes only when it has at least one implementation
  block; otherwise its test and example blocks are skipped with a warning.
- Python and Node-family languages receive parsed JSON as `INPUTS`; Node also
  aliases `inputs`. Shell, PowerShell, Go, and Rust receive `MAM_INPUTS` JSON
  and a `MAM_INPUTS_FILE` path.
- The marker token is `__MAM_RESULT__`. The last stdout line starting with the
  token wins; JSON after the token must decode to an object. Non-finite JSON
  tokens are rejected.
- The marker line is removed from captured stdout before trimming. Leading and
  trailing whitespace in stdout and stderr is trimmed; empty streams become
  null in parsed envelopes.
- Marker JSON variables are kept only when they form a non-empty object.
- In auto mode, plain JSON stdout becomes the result without setting
  variables; non-JSON stdout is preserved as logs with no result and no error.
- Error precedence for parsed results: marker error, then output truncation,
  timeout, spawn failure, and nonzero exit with stderr or generic exit message.
- A successful parse requires exit code zero and no timeout, spawn error,
  truncation, or marker error.
- Plans cap output at 1048576 bytes and require positive timeouts of at most
  300000 milliseconds, matching sandbox-policy defaults.
- All functions are pure and deterministic, with no real process, network, or
  filesystem side effects.

## Workflow

```mermaid
flowchart TD
    A[Block descriptors] --> B[validate_block each block]
    B --> C{Executable and family match}
    C -->|no| D[Diagnostic and ignore]
    C -->|yes| E[Group by adapter family]
    E --> F{Implementation present}
    F -->|no| G[Skip phase-only group]
    F -->|yes| H[Order phases and units]
    H --> I[build_process_plan]
    I --> J[External runtime execution]
    J --> K[parse_result stdout stderr flags]
    K --> L{Marker or JSON valid}
    L -->|no| M[normalize_error]
    L -->|yes| N{Process failed}
    N -->|yes| M
    N -->|no| O[Normalized ok record]
```

## Python

### Block Validation and Diagnostics

```python
"""Deterministic code-block execution contract reference implementation."""
from dataclasses import dataclass
import hashlib
import json
import math
import re
from typing import Any, Mapping, Sequence

RESULT_MARKER = "__MAM_RESULT__"
RESULT_NAMES = ("result", "output", "findings", "response", "report", "verdict")
MAX_OUTPUT_BYTES = 1_048_576
DEFAULT_TIMEOUT_MS = 30_000
MAX_TIMEOUT_MS = 300_000
CONTRACT_VERSION = "1.0"
CANONICAL_LANGUAGES = (
    "python", "javascript", "typescript", "shell",
    "powershell", "go", "rust",
)
ADAPTER_FAMILIES = ("python", "node", "shell", "powershell", "go", "rust")
FAMILY_LANGUAGE = {
    "python": "python", "node": "javascript", "shell": "shell",
    "powershell": "powershell", "go": "go", "rust": "rust",
}
SECTION_FAMILIES = {
    "python": "python", "py": "python",
    "javascript": "node", "typescript": "node", "js": "node", "ts": "node",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
FENCE_FAMILIES = dict(SECTION_FAMILIES)
ALIASES = {
    "python": "python", "py": "python",
    "javascript": "javascript", "js": "javascript",
    "typescript": "typescript", "ts": "typescript",
    "shell": "shell", "bash": "shell", "sh": "shell",
    "powershell": "powershell", "pwsh": "powershell", "ps1": "powershell",
    "go": "go", "golang": "go",
    "rust": "rust", "rs": "rust",
}
PHASE_SECTIONS = {"tests": "tests", "examples": "examples"}
DATA_FENCES = frozenset({
    "json", "yaml", "yml", "toml", "xml", "text", "plaintext", "mermaid",
    "diff", "markdown", "md", "html", "css", "sql",
})
MARKER_MODE_LANGUAGES = frozenset({"python", "javascript", "typescript"})
TS_FENCES = frozenset({"typescript", "ts"})


@dataclass(frozen=True)
class Diagnostic:
    """Structured block plan or parsing diagnostic."""

    code: str
    message: str
    severity: str = "error"
    field: str | None = None
    path: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Return a deterministic JSON-compatible projection."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
            "path": self.path,
        }


def _diag(
    code: str,
    message: str,
    severity: str = "error",
    field: str | None = None,
    path: str | None = None,
) -> Diagnostic:
    """Create a structured diagnostic."""
    return Diagnostic(code=code, message=message, severity=severity,
                      field=field, path=path)


def _serialize_diags(items: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    """Serialize diagnostics in order."""
    return [item.as_dict() for item in items]


def _normalize(value: Any) -> str:
    """Normalize a section, fence, or language label."""
    return str(value or "").strip().lower()


def _canonical_language(value: Any) -> str | None:
    """Resolve a canonical language name or alias."""
    return ALIASES.get(_normalize(value))


def validate_block(
    block: Any,
    *,
    section: str | None = None,
    position: int | None = None,
) -> dict[str, Any]:
    """Validate one code block descriptor for execution collection.

    A block is executable when its section and fence language are recognized
    and compatible. Non-executable blocks still validate as documentation
    content and report informational or warning diagnostics. Structural errors
    such as a missing fence, non-string source, or unclosed fence set ok false.
    """
    diagnostics: list[Diagnostic] = []
    if not isinstance(block, Mapping):
        diagnostics.append(_diag(
            "INVALID_BLOCK", "block descriptor must be an object",
            field="block", path="$",
        ))
        return {
            "ok": False, "executable": False, "language": None, "phase": None,
            "block": None, "diagnostics": _serialize_diags(diagnostics),
            "summary": {"errors": 1, "warnings": 0, "info": 0},
        }
    raw_section = block.get("section", section)
    section_label = _normalize(raw_section)
    raw_fence = block.get("fence", block.get("language", block.get("lang")))
    fence_label = _normalize(raw_fence)
    raw_source = block.get("source", block.get("code", ""))
    source = raw_source if isinstance(raw_source, str) else ""
    closed_value = block.get("closed", True)
    raw_position = block.get("position", position)
    if raw_section is None or not section_label:
        diagnostics.append(_diag(
            "MISSING_SECTION", "block must declare a section heading",
            field="section", path="$.section",
        ))
    if raw_fence is None or not fence_label:
        diagnostics.append(_diag(
            "MISSING_FENCE", "block must declare a fence language",
            field="fence", path="$.fence",
        ))
    if not isinstance(raw_source, str):
        diagnostics.append(_diag(
            "INVALID_SOURCE", "block source must be a string",
            field="source", path="$.source",
        ))
    elif not source.strip():
        diagnostics.append(_diag(
            "EMPTY_SOURCE", "block source is empty or whitespace only",
            "warning", field="source", path="$.source",
        ))
    if not isinstance(closed_value, bool):
        diagnostics.append(_diag(
            "INVALID_CLOSED_FLAG", "closed must be a boolean",
            field="closed", path="$.closed",
        ))
    elif not closed_value:
        diagnostics.append(_diag(
            "UNCLOSED_BLOCK", "code fence is not closed",
            field="closed", path="$.closed",
        ))
    if raw_position is not None:
        if (
            isinstance(raw_position, bool)
            or not isinstance(raw_position, int)
            or raw_position < 0
        ):
            diagnostics.append(_diag(
                "INVALID_POSITION",
                "position must be a non-negative integer when present",
                field="position", path="$.position",
            ))
    section_family = SECTION_FAMILIES.get(section_label)
    phase = PHASE_SECTIONS.get(section_label)
    fence_family = FENCE_FAMILIES.get(fence_label)
    executable = False
    resolved_phase: str | None = None
    resolved_language: str | None = None
    if section_label and section_family is None and phase is None:
        diagnostics.append(_diag(
            "BLOCK_OUTSIDE_EXECUTABLE_SECTION",
            f"section '{section_label}' is not an executable section",
            "info", field="section", path="$.section",
        ))
    elif section_family is not None or phase is not None:
        if not fence_label:
            pass
        elif fence_family is None:
            if fence_label in DATA_FENCES:
                diagnostics.append(_diag(
                    "IGNORED_NON_EXECUTABLE_FENCE",
                    f"fence '{fence_label}' is data or presentation and is not executed",
                    "info", field="fence", path="$.fence",
                ))
            else:
                diagnostics.append(_diag(
                    "UNKNOWN_FENCE",
                    f"fence '{fence_label}' is not a recognized executable or data fence",
                    "warning", field="fence", path="$.fence",
                ))
        elif phase is not None:
            executable = True
            resolved_phase = phase
            if fence_family == "node":
                resolved_language = (
                    "typescript" if fence_label in TS_FENCES else "javascript"
                )
            else:
                resolved_language = FAMILY_LANGUAGE[fence_family]
        elif fence_family == section_family:
            executable = True
            resolved_phase = "implementation"
            if fence_family == "node":
                resolved_language = (
                    "typescript" if fence_label in TS_FENCES else "javascript"
                )
            else:
                resolved_language = FAMILY_LANGUAGE[fence_family]
        else:
            diagnostics.append(_diag(
                "FENCE_SECTION_MISMATCH",
                f"fence '{fence_label}' does not match section '{section_label}'",
                "warning", field="fence", path="$.fence",
            ))
    errors = sum(1 for item in diagnostics if item.severity == "error")
    warnings = sum(1 for item in diagnostics if item.severity == "warning")
    info = sum(1 for item in diagnostics if item.severity == "info")
    normalized_block = {
        "section": section_label,
        "sectionFamily": section_family,
        "fence": fence_label,
        "fenceFamily": fence_family,
        "phase": resolved_phase,
        "executable": executable,
        "language": resolved_language,
        "closed": closed_value if isinstance(closed_value, bool) else None,
        "position": raw_position if isinstance(raw_position, int)
        and not isinstance(raw_position, bool) else None,
        "sourceChars": len(source),
        "sourceLines": len(source.splitlines()) if source else 0,
    }
    return {
        "ok": errors == 0,
        "executable": executable,
        "language": resolved_language,
        "phase": resolved_phase,
        "block": normalized_block,
        "diagnostics": _serialize_diags(diagnostics),
        "summary": {"errors": errors, "warnings": warnings, "info": info},
    }
```

### Process Plan Construction

```python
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


def _block_list(blocks: Any) -> list[Any]:
    """Normalize sequence or mapping block descriptors into a list."""
    if isinstance(blocks, Mapping):
        raw = blocks.get("blocks")
        if isinstance(raw, Sequence) and not isinstance(raw, (str, bytes)):
            return [dict(item) if isinstance(item, Mapping) else item for item in raw]
        result: list[Any] = []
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
                    else:
                        result.append(entry)
        return result
    if isinstance(blocks, Sequence) and not isinstance(blocks, (str, bytes)):
        return [dict(item) if isinstance(item, Mapping) else item for item in blocks]
    return []


def _temp_strategy(language: str) -> dict[str, Any]:
    """Describe deterministic temp-file handling for a language."""
    if language == "python":
        return {"kind": "temp-dir", "file": "main.py",
                "cwd": "project-root", "note": "project root added to sys.path"}
    if language == "javascript":
        return {"kind": "project-root-temp", "file": ".mam-run-<unique>.mjs",
                "cwd": "project-root",
                "note": "falls back to temp dir when project root is read-only"}
    if language == "typescript":
        return {"kind": "project-root-temp", "file": ".mam-run-<unique>.ts",
                "cwd": "project-root",
                "note": "Node probe selects type stripping support"}
    if language == "shell":
        return {"kind": "temp-dir", "file": "main.sh",
                "cwd": "project-root", "note": "MAM_INPUTS_FILE added"}
    if language == "powershell":
        return {"kind": "temp-dir", "file": "main.ps1",
                "cwd": "project-root",
                "note": "-NoProfile -NonInteractive plus Windows execution policy bypass"}
    if language == "go":
        return {"kind": "temp-dir", "file": "main.go",
                "cwd": "project-root",
                "note": "package main prepended when absent; go run"}
    return {"kind": "temp-dir", "file": "main.rs",
            "cwd": "project-root",
            "note": "fn main wrapper when absent; rustc --edition=2021 -O then run binary"}


def _input_transport(language: str) -> dict[str, Any]:
    """Describe how parsed input reaches a language runtime."""
    if language == "python":
        return {"mode": "object", "names": ["INPUTS"],
                "env": ["MAM_INPUTS", "PYTHONIOENCODING", "PYTHONUTF8"]}
    if language in ("javascript", "typescript"):
        return {"mode": "object", "names": ["INPUTS", "inputs"],
                "env": ["MAM_INPUTS", "PYTHONIOENCODING", "PYTHONUTF8"]}
    return {"mode": "env", "names": [],
            "env": ["MAM_INPUTS", "MAM_INPUTS_FILE",
                    "PYTHONIOENCODING", "PYTHONUTF8"]}


def _result_protocol(language: str) -> dict[str, Any]:
    """Describe how a language reports its result."""
    if language == "python":
        return {"mode": "marker", "marker": RESULT_MARKER,
                "namedVariables": list(RESULT_NAMES),
                "fallback": "single new example variable"}
    if language in ("javascript", "typescript"):
        return {"mode": "marker", "marker": RESULT_MARKER,
                "namedVariables": list(RESULT_NAMES),
                "fallback": "module.exports or single collected variable"}
    return {"mode": "auto", "marker": RESULT_MARKER,
            "namedVariables": list(RESULT_NAMES),
            "fallback": "plain JSON stdout"}


def build_process_plan(
    blocks: Any,
    *,
    project_root: str = ".",
    inputs: Any = None,
    timeout_ms: int = DEFAULT_TIMEOUT_MS,
    max_output_bytes: int = MAX_OUTPUT_BYTES,
) -> dict[str, Any]:
    """Build deterministic per-language process plans from blocks."""
    diagnostics: list[Diagnostic] = []
    if not isinstance(project_root, str) or not project_root.strip():
        diagnostics.append(_diag(
            "INVALID_PROJECT_ROOT",
            "project_root must be a non-empty string",
            field="project_root", path="$.project_root",
        ))
    if (
        isinstance(timeout_ms, bool)
        or not isinstance(timeout_ms, int)
        or timeout_ms < 1
        or timeout_ms > MAX_TIMEOUT_MS
    ):
        diagnostics.append(_diag(
            "INVALID_TIMEOUT",
            f"timeout_ms must be an integer from 1 to {MAX_TIMEOUT_MS}",
            field="timeout_ms", path="$.timeout_ms",
        ))
    if (
        isinstance(max_output_bytes, bool)
        or not isinstance(max_output_bytes, int)
        or max_output_bytes < 1
        or max_output_bytes > MAX_OUTPUT_BYTES
    ):
        diagnostics.append(_diag(
            "INVALID_OUTPUT_CAP",
            f"max_output_bytes must be an integer from 1 to {MAX_OUTPUT_BYTES}",
            field="max_output_bytes", path="$.max_output_bytes",
        ))
    input_value = {} if inputs is None else inputs
    problem = _json_problem(input_value, "$.inputs")
    inputs_json = "{}"
    if problem is not None:
        code, message = problem
        diagnostics.append(_diag(
            code, message, field="inputs", path="$.inputs",
        ))
    else:
        inputs_json = json.dumps(
            input_value, allow_nan=False, separators=(",", ":"),
            ensure_ascii=False,
        )
    raw_blocks = _block_list(blocks)
    groups: dict[str, dict[str, list[dict[str, Any]]]] = {
        family: {"implementation": [], "tests": [], "examples": []}
        for family in ADAPTER_FAMILIES
    }
    executable_blocks = 0
    for index, raw_block in enumerate(raw_blocks):
        checked = validate_block(raw_block, position=index)
        for item in checked["diagnostics"]:
            diagnostics.append(_diag(
                item["code"], f"block {index}: {item['message']}",
                item["severity"], item["field"],
                f"blocks[{index}]" + (
                    item["path"][1:] if item["path"] and item["path"].startswith("$")
                    else ""
                ),
            ))
        if not checked["ok"] or not checked["executable"]:
            continue
        normalized = checked["block"]
        family = normalized["fenceFamily"]
        phase = normalized["phase"]
        source = (raw_block.get("source", raw_block.get("code", ""))
                  if isinstance(raw_block, Mapping) else "")
        source_text = source if isinstance(source, str) else ""
        groups[family][phase].append({
            "index": index,
            "section": normalized["section"],
            "fence": normalized["fence"],
            "phase": phase,
            "language": checked["language"],
            "source": source_text,
        })
        executable_blocks += 1
    plan: list[dict[str, Any]] = []
    order = 0
    for family in ADAPTER_FAMILIES:
        bucket = groups[family]
        implementation = bucket["implementation"]
        tests = bucket["tests"]
        examples = bucket["examples"]
        if not implementation:
            if tests or examples:
                diagnostics.append(_diag(
                    "PHASE_WITHOUT_IMPLEMENTATION",
                    f"{family}: {len(tests)} test and {len(examples)} example blocks are skipped because no implementation block exists",
                    "warning", field=family,
                ))
            continue
        order += 1
        all_units = implementation + tests + examples
        is_ts = family == "node" and any(
            unit["fence"] in TS_FENCES for unit in all_units
        )
        language = "typescript" if is_ts else FAMILY_LANGUAGE[family]
        units: list[dict[str, Any]] = []
        bundle_hasher = hashlib.sha256()
        for phase_name, source_units in (
            ("implementation", implementation),
            ("tests", tests),
            ("examples", examples),
        ):
            for unit in source_units:
                source_text = unit["source"]
                encoded = source_text.encode("utf-8")
                bundle_hasher.update(encoded)
                bundle_hasher.update(b"\n\n")
                units.append({
                    "index": unit["index"],
                    "phase": phase_name,
                    "section": unit["section"],
                    "fence": unit["fence"],
                    "sourceSha256": hashlib.sha256(encoded).hexdigest(),
                    "sourceChars": len(source_text),
                    "sourceLines": len(source_text.splitlines()),
                })
        entry: dict[str, Any] = {
            "order": order,
            "language": language,
            "adapterFamily": family,
            "cwd": project_root.strip(),
            "phases": {
                "implementation": [u["index"] for u in implementation],
                "tests": [u["index"] for u in tests],
                "examples": [u["index"] for u in examples],
            },
            "counts": {
                "implementation": len(implementation),
                "tests": len(tests),
                "examples": len(examples),
                "total": len(all_units),
            },
            "units": units,
            "bundleSha256": bundle_hasher.hexdigest(),
            "timeoutMs": timeout_ms if isinstance(timeout_ms, int) else DEFAULT_TIMEOUT_MS,
            "maxOutputBytes": max_output_bytes if isinstance(max_output_bytes, int) else MAX_OUTPUT_BYTES,
            "inputsJson": inputs_json,
            "temp": _temp_strategy(language),
            "inputTransport": _input_transport(language),
            "resultProtocol": _result_protocol(language),
        }
        if language == "typescript":
            entry["nodeProbe"] = {
                "feature": "process.features.typescript",
                "fallbackFlag": "--experimental-strip-types",
                "probeTimeoutMs": 5_000,
                "probeMaxOutputBytes": 65_536,
            }
        plan.append(entry)
    if not raw_blocks:
        diagnostics.append(_diag(
            "NO_BLOCKS", "module contains no code block descriptors",
            "info", field="blocks",
        ))
    elif not plan:
        diagnostics.append(_diag(
            "NO_EXECUTABLE_BLOCKS",
            "no executable implementation group was found",
            "info", field="blocks",
        ))
    errors = sum(1 for item in diagnostics if item.severity == "error")
    warnings = sum(1 for item in diagnostics if item.severity == "warning")
    info = sum(1 for item in diagnostics if item.severity == "info")
    return {
        "ok": errors == 0,
        "contractVersion": CONTRACT_VERSION,
        "plan": plan,
        "diagnostics": _serialize_diags(diagnostics),
        "summary": {
            "blocks": len(raw_blocks),
            "executableBlocks": executable_blocks,
            "groups": len(plan),
            "languages": [item["language"] for item in plan],
            "errors": errors,
            "warnings": warnings,
            "info": info,
        },
    }
```

### Output Parsing and Error Normalization

```python
def _reject_constant(token: str) -> Any:
    """Reject NaN and Infinity tokens while decoding JSON."""
    raise ValueError(f"non-finite number token {token}")


def _split_lines(text: str) -> list[str]:
    """Split stdout on CRLF or LF while preserving empty lines."""
    return re.split(r"\r?\n", text)


def _parse_marker(stdout: str) -> dict[str, Any]:
    """Parse the last marker line from stdout and strip it."""
    text = stdout if isinstance(stdout, str) else ""
    lines = _split_lines(text)
    index: int | None = None
    for current in range(len(lines) - 1, -1, -1):
        if lines[current].startswith(RESULT_MARKER):
            index = current
            break
    if index is None:
        return {"markerFound": False, "stdout": text.strip(),
                "result": None, "variables": None, "error": None}
    payload_text = lines[index][len(RESULT_MARKER):]
    remaining = lines[:index] + lines[index + 1:]
    captured = "\n".join(remaining).strip()
    try:
        payload = json.loads(payload_text, parse_constant=_reject_constant)
    except json.JSONDecodeError as error:
        detail = f"{error.msg} at line {error.lineno} column {error.colno}"
        return {"markerFound": True, "stdout": captured, "result": None,
                "variables": None,
                "error": f"invalid result marker: {detail}"}
    except ValueError as error:
        return {"markerFound": True, "stdout": captured, "result": None,
                "variables": None,
                "error": f"invalid result marker: {error}"}
    if not isinstance(payload, dict):
        return {"markerFound": True, "stdout": captured, "result": None,
                "variables": None,
                "error": "invalid result marker: expected a JSON object"}
    raw_variables = payload.get("variables")
    variables = None
    if isinstance(raw_variables, Mapping) and len(raw_variables) > 0:
        problem = _json_problem(raw_variables, "$.variables")
        if problem is not None:
            code, message = problem
            return {"markerFound": True, "stdout": captured, "result": None,
                    "variables": None,
                    "error": f"invalid result marker: {message}"}
        variables = {key: raw_variables[key] for key in sorted(raw_variables)}
    return {
        "markerFound": True,
        "stdout": captured,
        "result": payload.get("result"),
        "variables": variables,
        "error": None,
    }


def _parse_auto(stdout: str) -> dict[str, Any]:
    """Parse auto-mode stdout: marker wins, else plain JSON, else logs."""
    text = stdout if isinstance(stdout, str) else ""
    marker = _parse_marker(text)
    if marker["markerFound"]:
        return marker
    trimmed = text.strip()
    if not trimmed:
        return {"markerFound": False, "stdout": "", "result": None,
                "variables": None, "error": None}
    try:
        value = json.loads(trimmed, parse_constant=_reject_constant)
    except (json.JSONDecodeError, ValueError):
        return {"markerFound": False, "stdout": trimmed, "result": None,
                "variables": None, "error": None}
    return {"markerFound": False, "stdout": trimmed, "result": value,
            "variables": None, "error": None}


def parse_result(
    stdout: str,
    *,
    language: str = "python",
    mode: str | None = None,
    stderr: str | None = None,
    exit_code: int | None = 0,
    timed_out: bool = False,
    output_truncated: bool = False,
    timeout_ms: int = DEFAULT_TIMEOUT_MS,
    max_output_bytes: int = MAX_OUTPUT_BYTES,
    spawn_error: str | None = None,
    command: str | None = None,
) -> dict[str, Any]:
    """Parse captured process output into a normalized execution record."""
    canonical = _canonical_language(language) or _normalize(language) or "unknown"
    effective_mode = (
        mode if mode in ("marker", "auto")
        else ("marker" if canonical in MARKER_MODE_LANGUAGES else "auto")
    )
    if effective_mode == "marker":
        parsed = _parse_marker(stdout if isinstance(stdout, str) else "")
        if not parsed["markerFound"]:
            text = stdout if isinstance(stdout, str) else ""
            parsed = {"markerFound": False, "stdout": text.strip(),
                      "result": None, "variables": None, "error": None}
    else:
        parsed = _parse_auto(stdout if isinstance(stdout, str) else "")
    parsed_error = parsed["error"]
    error: str | None = parsed_error
    failure_kind: str | None = None
    if error is not None:
        failure_kind = "marker"
    elif output_truncated:
        error = f"{canonical} output exceeded {max_output_bytes} bytes"
        failure_kind = "output"
    elif timed_out:
        error = f"{canonical} execution timed out after {timeout_ms}ms"
        failure_kind = "timeout"
    elif spawn_error is not None:
        if spawn_error == "ENOENT":
            suffix = f" ({command})" if command else ""
            error = f"{canonical} runtime not found{suffix}"
        else:
            error = f"{canonical} failed to start: {spawn_error}"
        failure_kind = "spawn"
    elif exit_code != 0:
        stderr_text = stderr.strip() if isinstance(stderr, str) else ""
        if stderr_text:
            error = stderr_text
        else:
            label = exit_code if exit_code is not None else "unknown"
            error = f"{canonical} exited with code {label}"
        failure_kind = "exit"
    status = "ok" if error is None else "error"
    stdout_value = parsed["stdout"].strip()
    stderr_value = stderr.strip() if isinstance(stderr, str) else ""
    return {
        "ok": status == "ok",
        "language": canonical,
        "status": status,
        "mode": effective_mode,
        "markerFound": parsed["markerFound"],
        "stdout": stdout_value or None,
        "stderr": stderr_value or None,
        "result": parsed["result"],
        "variables": parsed["variables"],
        "error": error,
        "failureKind": failure_kind,
        "outputTruncated": bool(output_truncated),
        "timedOut": bool(timed_out),
        "exitCode": exit_code,
    }


def _normalize_error_language(value: Any, message: str) -> str:
    """Resolve language from an explicit value or message prefix."""
    canonical = _canonical_language(value)
    if canonical is not None:
        return canonical
    match = re.match(r"^([a-z]+)\s+", message)
    if match and match.group(1) in CANONICAL_LANGUAGES:
        return match.group(1)
    raw = _normalize(value)
    return raw or "unknown"


def normalize_error(
    error: Any = None,
    *,
    language: str | None = None,
    exit_code: int | None = None,
    stderr: str | None = None,
    timed_out: bool = False,
    output_truncated: bool = False,
    max_output_bytes: int = MAX_OUTPUT_BYTES,
    timeout_ms: int = DEFAULT_TIMEOUT_MS,
    command: str | None = None,
    spawn_error: str | None = None,
    stage: str = "execution",
) -> dict[str, Any]:
    """Normalize a failure message, flags, or record into one taxonomy."""
    message = ""
    if isinstance(error, Mapping):
        record = error
        raw = record.get("error")
        message = str(raw).strip() if raw is not None else ""
        language = record.get("language", language)
        exit_code = record.get("exitCode", record.get("exit_code", exit_code))
        stderr = record.get("stderr", stderr)
        timed_out = bool(record.get("timedOut", record.get("timed_out", timed_out)))
        output_truncated = bool(record.get(
            "outputTruncated", record.get("output_truncated", output_truncated),
        ))
        max_output_bytes = record.get("maxOutputBytes", max_output_bytes)
        timeout_ms = record.get("timeoutMs", timeout_ms)
        command = record.get("command", command)
        spawn_error = record.get("spawnError", record.get("spawn_error", spawn_error))
        stage = str(record.get("stage", stage))
    elif isinstance(error, str):
        message = error.strip()
    elif error is not None:
        message = str(error).strip()
    if not message and isinstance(stderr, str) and stderr.strip():
        message = stderr.strip()
    lang = _normalize_error_language(language, message)
    lowered = message.lower()
    category = "unknown"
    code = "UNKNOWN_FAILURE"
    retryable = False
    phase = stage if stage in ("execution", "compilation", "preparation") else "execution"
    normalized_message = message
    if lowered.startswith("invalid result marker:"):
        category, code = "invalid_result_marker", "INVALID_RESULT_MARKER"
    elif any(token in lowered for token in (
        "non-finite number", "bigint", "result contains a function",
        "result contains a symbol", "circular structure",
        "unsupported_type", "function_unsupported",
    )):
        category, code = "serialization_error", "SERIALIZATION_ERROR"
        if not normalized_message:
            if "bigint" in lowered:
                normalized_message = "result contains a BigInt; convert it to a JSON value first"
            elif "function" in lowered:
                normalized_message = "result contains a function; return a JSON value"
            elif "symbol" in lowered:
                normalized_message = "result contains a symbol; return a JSON value"
            else:
                normalized_message = "result contains a non-finite number"
    elif output_truncated:
        category, code = "output_overflow", "OUTPUT_OVERFLOW"
        prefix = f"{lang} compiler" if phase == "compilation" else lang
        normalized_message = f"{prefix} output exceeded {max_output_bytes} bytes"
    elif timed_out or "timed out after" in lowered or "timed out" in lowered:
        category, code, retryable = "timeout", "TIMEOUT", True
        if timed_out or not normalized_message:
            label = "compilation" if phase == "compilation" else "execution"
            normalized_message = f"{lang} {label} timed out after {timeout_ms}ms"
    elif spawn_error == "ENOENT" or "runtime not found" in lowered:
        category, code, retryable = "missing_runtime", "RUNTIME_NOT_FOUND", True
        if not normalized_message or "runtime not found" not in lowered:
            suffix = f" ({command})" if command else ""
            normalized_message = f"{lang} runtime not found{suffix}"
    elif spawn_error is not None or "failed to start" in lowered:
        category, code, retryable = "spawn_failure", "SPAWN_FAILURE", True
        if not normalized_message:
            normalized_message = f"{lang} failed to start: {spawn_error}"
    elif "does not support typescript" in lowered or "typescript runtime not available" in lowered:
        category, code, retryable = (
            "runtime_incompatible", "TYPESCRIPT_UNSUPPORTED", True,
        )
        phase = "preparation"
    elif "could not be prepared" in lowered:
        category, code, phase = "preparation_failure", "PREPARATION_FAILURE", "preparation"
    elif phase == "compilation" or any(token in lowered for token in (
        "compiler exited", "compiler failed", "compile error", "syntax error",
    )):
        category, code, phase = "compile_error", "COMPILE_ERROR", "compilation"
        if not normalized_message:
            label = exit_code if exit_code is not None else "unknown"
            normalized_message = f"{lang} compiler exited with code {label}"
    elif "assertionerror" in lowered or "assertion failed" in lowered:
        category, code = "assertion_failure", "ASSERTION_FAILURE"
    elif any(token in lowered for token in (
        "traceback (most recent call last)", "error:", "exception",
        "typeerror", "valueerror", "referenceerror",
    )):
        category, code = "language_exception", "LANGUAGE_EXCEPTION"
    elif exit_code is not None and exit_code != 0:
        category, code = "nonzero_exit", "NONZERO_EXIT"
        if not normalized_message:
            normalized_message = f"{lang} exited with code {exit_code}"
    elif message:
        category, code = "unknown", "UNKNOWN_FAILURE"
    else:
        category, code = "unknown", "EMPTY_ERROR"
    if not normalized_message:
        normalized_message = f"{lang} exited with code {exit_code if exit_code is not None else 'unknown'}"
    if category in ("compile_error", "runtime_incompatible", "preparation_failure"):
        phase = "compilation" if category == "compile_error" else phase
    return {
        "ok": False,
        "category": category,
        "code": code,
        "language": lang,
        "message": normalized_message,
        "retryable": retryable,
        "fatal": True,
        "phase": phase,
        "exitCode": exit_code,
        "details": {
            "timedOut": bool(timed_out),
            "outputTruncated": bool(output_truncated),
            "timeoutMs": timeout_ms,
            "maxOutputBytes": max_output_bytes,
            "command": command,
        },
    }
```

## Guarantees

- `validate_block` never raises for arbitrary input and returns a structured
  envelope with `ok`, `executable`, normalized block metadata, diagnostics,
  and error/warning/info counts.
- `build_process_plan` emits groups only for adapter families that contain at
  least one valid implementation block, in fixed adapter order, with phases
  ordered implementation, tests, examples and document order preserved inside
  each phase.
- Plan digests are deterministic: each unit has a SHA-256 of its UTF-8 source
  and each group has a SHA-256 over its ordered sources separated by blank
  lines.
- `parse_result` mirrors runtime precedence: marker errors win over process
  failures, followed by output truncation, timeout, spawn failure, and exit
  status. Non-finite JSON tokens are rejected during marker and auto JSON
  decoding.
- Marker lines are removed from captured stdout before trimming, and empty
  stdout, stderr, or variables normalize to null.
- `normalize_error` maps every documented failure family to one category and
  code without raising, including structured flag-driven cases.
- All functions are offline and perform no real subprocess, network, or
  filesystem operation.

## Compatibility Window

- Contract version `1.0` matches MAM runtime `1.0.0` and the runtime adapter
  behavior in `cli/src/commands/codeblock-runtime.ts`.
- Supported languages and aliases match the runtime matrix: Python, JavaScript,
  TypeScript, Shell, PowerShell, Go, and Rust.
- The marker token `__MAM_RESULT__`, named result variables, 1 MiB output cap,
  300000 ms maximum timeout, and default 30000 ms timeout are stable within this
  major version.
- Plan entries include optional extension points (`nodeProbe`, temp strategy,
  input transport, result protocol). Consumers must ignore unknown fields.
- Execution record fields are additive: `markerFound`, `failureKind`,
  `timedOut`, `exitCode`, and `outputTruncated` may be extended with new
  diagnostic fields in minor releases.

## Breaking Change Policy

- Changing the marker token, phase ordering, adapter order, or fence alias
  tables requires a major version bump of this contract and coordinated updates
  to runtime-matrix, contracts, and sandbox-policy.
- Changing error precedence in `parse_result` or category names in
  `normalize_error` is breaking because tests and user diagnostics depend on
  them.
- Tightening block validation to reject previously accepted descriptors
  requires a major version; adding new warning or info diagnostics is minor.
- Changing limit bounds (1 MiB output cap, timeout range) is owned by
  sandbox-policy and must be mirrored here in the same release.
- Deprecated fields remain readable for one minor release before removal at
  the next major version.

## Tests

```python
def test_validate_block_executable_cases():
    py = validate_block({
        "section": "Python", "fence": "python", "source": "x = 1\n",
    })
    assert py["ok"] is True
    assert py["executable"] is True
    assert py["language"] == "python"
    assert py["phase"] == "implementation"
    assert py["block"]["sourceChars"] == 6
    ts = validate_block({
        "section": "TypeScript", "fence": "ts", "source": "const x: number = 1;",
    })
    assert ts["executable"] is True
    assert ts["language"] == "typescript"
    js = validate_block({
        "section": "JavaScript", "fence": "javascript", "source": "const x = 1;",
    })
    assert js["language"] == "javascript"
    test_block = validate_block({
        "section": "Tests", "fence": "py", "source": "assert True",
    })
    assert test_block["executable"] is True
    assert test_block["phase"] == "tests"
    assert test_block["language"] == "python"
    example = validate_block({
        "section": "Examples", "fence": "golang", "source": "package main",
    })
    assert example["executable"] is True
    assert example["language"] == "go"
    assert example["phase"] == "examples"


def test_validate_block_non_executable_and_errors():
    mismatch = validate_block({
        "section": "Python", "fence": "javascript", "source": "let x = 1;",
    })
    assert mismatch["ok"] is True
    assert mismatch["executable"] is False
    assert mismatch["diagnostics"][0]["code"] == "FENCE_SECTION_MISMATCH"
    assert mismatch["diagnostics"][0]["severity"] == "warning"
    data = validate_block({
        "section": "Python", "fence": "json", "source": "{}",
    })
    assert data["ok"] is True
    assert data["executable"] is False
    assert data["diagnostics"][0]["code"] == "IGNORED_NON_EXECUTABLE_FENCE"
    unknown = validate_block({
        "section": "Python", "fence": "cobol", "source": "DISPLAY 1",
    })
    assert unknown["ok"] is True
    assert unknown["diagnostics"][0]["code"] == "UNKNOWN_FENCE"
    outside = validate_block({
        "section": "Purpose", "fence": "python", "source": "x = 1",
    })
    assert outside["ok"] is True
    assert outside["executable"] is False
    assert outside["diagnostics"][0]["code"] == "BLOCK_OUTSIDE_EXECUTABLE_SECTION"
    for bad, expected in (
        ({"fence": "python", "source": "x"}, "MISSING_SECTION"),
        ({"section": "Python", "source": "x"}, "MISSING_FENCE"),
        ({"section": "Python", "fence": "python", "source": 3}, "INVALID_SOURCE"),
        ({"section": "Python", "fence": "python", "source": "x", "closed": False},
         "UNCLOSED_BLOCK"),
        ({"section": "Python", "fence": "python", "source": "x", "closed": "no"},
         "INVALID_CLOSED_FLAG"),
        ({"section": "Python", "fence": "python", "source": "x", "position": -1},
         "INVALID_POSITION"),
        ("not-a-block", "INVALID_BLOCK"),
    ):
        checked = validate_block(bad)
        assert checked["ok"] is False, expected
        codes = [item["code"] for item in checked["diagnostics"]]
        assert expected in codes, (expected, codes)
    empty = validate_block({
        "section": "Python", "fence": "python", "source": "   ",
    })
    assert empty["ok"] is True
    assert empty["diagnostics"][0]["code"] == "EMPTY_SOURCE"
    assert empty["diagnostics"][0]["severity"] == "warning"


def test_build_process_plan_groups_order_and_digests():
    blocks = [
        {"section": "JavaScript", "fence": "js", "source": "const a = 1;"},
        {"section": "Python", "fence": "python", "source": "a = 1\n"},
        {"section": "Tests", "fence": "python", "source": "assert a == 1\n"},
        {"section": "Examples", "fence": "py", "source": "print(a)\n"},
        {"section": "Tests", "fence": "ts", "source": "// ts test"},
        {"section": "Purpose", "fence": "python", "source": "ignored"},
        {"section": "Python", "fence": "json", "source": "{}"},
    ]
    plan = build_process_plan(
        blocks, project_root="C:/work/project",
        inputs={"labels": ["Bug", "docs"]}, timeout_ms=45000,
    )
    assert plan["ok"] is True
    assert [entry["language"] for entry in plan["plan"]] == ["python", "typescript"]
    python_entry = plan["plan"][0]
    assert python_entry["order"] == 1
    assert python_entry["adapterFamily"] == "python"
    assert python_entry["phases"] == {
        "implementation": [1], "tests": [2], "examples": [3],
    }
    assert [unit["phase"] for unit in python_entry["units"]] == [
        "implementation", "tests", "examples",
    ]
    assert [unit["index"] for unit in python_entry["units"]] == [1, 2, 3]
    assert python_entry["counts"]["total"] == 3
    assert python_entry["cwd"] == "C:/work/project"
    assert python_entry["timeoutMs"] == 45000
    assert python_entry["inputsJson"] == '{"labels":["Bug","docs"]}'
    assert python_entry["resultProtocol"]["mode"] == "marker"
    assert len(python_entry["bundleSha256"]) == 64
    node_entry = plan["plan"][1]
    assert node_entry["language"] == "typescript"
    assert node_entry["nodeProbe"]["fallbackFlag"] == "--experimental-strip-types"
    assert [unit["index"] for unit in node_entry["units"]] == [0, 4]
    assert node_entry["inputTransport"]["names"] == ["INPUTS", "inputs"]
    repeated = build_process_plan(
        blocks, project_root="C:/work/project",
        inputs={"labels": ["Bug", "docs"]}, timeout_ms=45000,
    )
    assert repeated == plan
    assert plan["summary"]["groups"] == 2
    assert plan["summary"]["errors"] == 0
    assert "IGNORED_NON_EXECUTABLE_FENCE" in [
        item["code"] for item in plan["diagnostics"]
    ]


def test_build_process_plan_ignores_orphans_and_validates_parameters():
    orphan = build_process_plan([
        {"section": "Tests", "fence": "go", "source": "// test"},
        {"section": "Examples", "fence": "go", "source": "// demo"},
    ])
    assert orphan["ok"] is True
    assert orphan["plan"] == []
    codes = [item["code"] for item in orphan["diagnostics"]]
    assert "PHASE_WITHOUT_IMPLEMENTATION" in codes
    assert "NO_EXECUTABLE_BLOCKS" in codes
    empty = build_process_plan([])
    assert empty["plan"] == []
    assert empty["diagnostics"][0]["code"] == "NO_BLOCKS"
    bad = build_process_plan(
        [{"section": "Python", "fence": "python", "source": "x = 1"}],
        project_root=" ",
        inputs={"x": float("nan")},
        timeout_ms=0,
        max_output_bytes=MAX_OUTPUT_BYTES + 1,
    )
    assert bad["ok"] is False
    codes = {item["code"] for item in bad["diagnostics"]}
    assert {"INVALID_PROJECT_ROOT", "NON_FINITE_NUMBER",
            "INVALID_TIMEOUT", "INVALID_OUTPUT_CAP"} <= codes
    mapping_form = build_process_plan({
        "Go": ["go"],
        "Tests": ["golang"],
    })
    assert mapping_form["ok"] is True
    assert mapping_form["plan"][0]["language"] == "go"
    assert mapping_form["plan"][0]["inputTransport"]["mode"] == "env"
    assert mapping_form["plan"][0]["temp"]["file"] == "main.go"
```

```python
def test_parse_result_python_marker_protocol():
    stdout = (
        "working\n"
        '__MAM_RESULT__{"result":{"pythonTotal":8},"variables":{"result":{"pythonTotal":8}}}\n'
    )
    parsed = parse_result(stdout, language="python", exit_code=0)
    assert parsed["ok"] is True
    assert parsed["status"] == "ok"
    assert parsed["mode"] == "marker"
    assert parsed["markerFound"] is True
    assert parsed["stdout"] == "working"
    assert parsed["stderr"] is None
    assert parsed["result"] == {"pythonTotal": 8}
    assert parsed["variables"] == {"result": {"pythonTotal": 8}}
    assert parsed["error"] is None
    assert parsed["failureKind"] is None
    last_wins = parse_result(
        '__MAM_RESULT__{"result":1}\n'
        '__MAM_RESULT__{"result":2,"variables":{}}\n',
        language="javascript",
    )
    assert last_wins["result"] == 2
    assert last_wins["variables"] is None
    assert last_wins["stdout"] == '__MAM_RESULT__{"result":1}'
    no_marker = parse_result("just logs\n", language="python")
    assert no_marker["ok"] is True
    assert no_marker["markerFound"] is False
    assert no_marker["stdout"] == "just logs"
    assert no_marker["result"] is None
    type_script = parse_result(
        '__MAM_RESULT__{"result":{"ok":true}}', language="ts",
    )
    assert type_script["language"] == "typescript"
    assert type_script["ok"] is True


def test_parse_result_invalid_marker_and_auto_mode():
    broken = parse_result("__MAM_RESULT__{broken", language="python", stderr=" warn \n")
    assert broken["ok"] is False
    assert broken["status"] == "error"
    assert broken["error"].startswith("invalid result marker:")
    assert broken["failureKind"] == "marker"
    assert broken["stderr"] == "warn"
    array = parse_result("__MAM_RESULT__[1,2]", language="python")
    assert array["error"] == "invalid result marker: expected a JSON object"
    nan = parse_result('__MAM_RESULT__{"result":NaN}', language="python")
    assert nan["error"].startswith("invalid result marker:")
    ignored_vars = parse_result(
        '__MAM_RESULT__{"result":5,"variables":[1]}', language="python",
    )
    assert ignored_vars["ok"] is True
    assert ignored_vars["variables"] is None
    plain = parse_result('{"ok":true,"count":2}\n', language="bash")
    assert plain["ok"] is True
    assert plain["mode"] == "auto"
    assert plain["markerFound"] is False
    assert plain["result"] == {"ok": True, "count": 2}
    assert plain["stdout"] == '{"ok":true,"count":2}'
    logs = parse_result("server started\n", language="shell")
    assert logs["ok"] is True
    assert logs["result"] is None
    assert logs["stdout"] == "server started"
    auto_marker = parse_result(
        'log\n__MAM_RESULT__{"result":["a"],"variables":{"n":1}}',
        language="go",
    )
    assert auto_marker["mode"] == "auto"
    assert auto_marker["markerFound"] is True
    assert auto_marker["result"] == ["a"]
    assert auto_marker["variables"] == {"n": 1}
    assert auto_marker["stdout"] == "log"
    nan_text = parse_result("NaN\n", language="shell")
    assert nan_text["ok"] is True
    assert nan_text["result"] is None
    assert nan_text["stdout"] == "NaN"


def test_parse_result_failure_precedence():
    truncated = parse_result(
        '{"x":1}', language="python", output_truncated=True,
        max_output_bytes=1024,
    )
    assert truncated["ok"] is False
    assert truncated["error"] == "python output exceeded 1024 bytes"
    assert truncated["failureKind"] == "output"
    timed = parse_result(
        "", language="python", timed_out=True, timeout_ms=250,
        exit_code=None,
    )
    assert timed["error"] == "python execution timed out after 250ms"
    assert timed["failureKind"] == "timeout"
    timed_overflow = parse_result(
        "", language="go", timed_out=True, output_truncated=True,
        timeout_ms=10, max_output_bytes=7,
    )
    assert timed_overflow["error"] == "go output exceeded 7 bytes"
    marker_wins = parse_result(
        "__MAM_RESULT__{bad", language="python", output_truncated=True,
        max_output_bytes=5,
    )
    assert marker_wins["error"].startswith("invalid result marker:")
    exited = parse_result(
        "", language="rust", exit_code=3, stderr="boom\n",
    )
    assert exited["error"] == "boom"
    assert exited["failureKind"] == "exit"
    quiet_exit = parse_result("", language="shell", exit_code=2)
    assert quiet_exit["error"] == "shell exited with code 2"
    missing = parse_result(
        "", language="python", exit_code=None,
        spawn_error="ENOENT", command="python",
    )
    assert missing["error"] == "python runtime not found (python)"
    assert missing["failureKind"] == "spawn"
    spawn_other = parse_result(
        "", language="javascript", exit_code=None, spawn_error="EACCES",
    )
    assert spawn_other["error"] == "javascript failed to start: EACCES"
    ok_with_stderr = parse_result(
        "", language="python", exit_code=0, stderr="warning",
    )
    assert ok_with_stderr["ok"] is True
    assert ok_with_stderr["stderr"] == "warning"


def test_normalize_error_taxonomy_and_records():
    timeout = normalize_error(
        language="python", timed_out=True, timeout_ms=5000,
    )
    assert timeout["category"] == "timeout"
    assert timeout["code"] == "TIMEOUT"
    assert timeout["message"] == "python execution timed out after 5000ms"
    assert timeout["retryable"] is True
    overflow = normalize_error(
        language="javascript", output_truncated=True, max_output_bytes=2048,
    )
    assert overflow["category"] == "output_overflow"
    assert overflow["message"] == "javascript output exceeded 2048 bytes"
    missing = normalize_error(
        language="python", spawn_error="ENOENT", command="py",
    )
    assert missing["category"] == "missing_runtime"
    assert missing["message"] == "python runtime not found (py)"
    spawn = normalize_error(language="go", spawn_error="EPERM")
    assert spawn["category"] == "spawn_failure"
    marker = normalize_error(
        "invalid result marker: expected a JSON object", language="python",
    )
    assert marker["category"] == "invalid_result_marker"
    serial = normalize_error("result contains a BigInt; convert it first")
    assert serial["category"] == "serialization_error"
    nonfinite = normalize_error("result contains a non-finite number")
    assert nonfinite["category"] == "serialization_error"
    assertion = normalize_error(
        "AssertionError: bad total", language="python", exit_code=1,
    )
    assert assertion["category"] == "assertion_failure"
    exception = normalize_error(
        "Traceback (most recent call last):\nValueError: bad", language="python",
        exit_code=1,
    )
    assert exception["category"] == "language_exception"
    compiled = normalize_error(
        "main.go:3: undefined: x", language="go", exit_code=1,
        stage="compilation",
    )
    assert compiled["category"] == "compile_error"
    assert compiled["phase"] == "compilation"
    nonzero = normalize_error("", language="shell", exit_code=4, stderr="oops")
    assert nonzero["category"] == "nonzero_exit"
    assert nonzero["message"] == "oops"
    compile_timeout = normalize_error(
        language="rust", timed_out=True, timeout_ms=100,
        stage="compilation",
    )
    assert compile_timeout["message"] == "rust compilation timed out after 100ms"
    ts = normalize_error(
        "This Node.js runtime does not support TypeScript type stripping",
        language="typescript",
    )
    assert ts["category"] == "runtime_incompatible"
    record = normalize_error({
        "language": "python", "status": "error",
        "error": "python execution timed out after 50ms",
        "exitCode": None, "stderr": None,
    })
    assert record["category"] == "timeout"
    assert record["language"] == "python"
    empty = normalize_error("", language="shell")
    assert empty["code"] == "EMPTY_ERROR"
    assert empty["category"] == "unknown"


_CODEBLOCK_TEST_FUNCTIONS = [
    test_validate_block_executable_cases,
    test_validate_block_non_executable_and_errors,
    test_build_process_plan_groups_order_and_digests,
    test_build_process_plan_ignores_orphans_and_validates_parameters,
    test_parse_result_python_marker_protocol,
    test_parse_result_invalid_marker_and_auto_mode,
    test_parse_result_failure_precedence,
    test_normalize_error_taxonomy_and_records,
]

for _codeblock_test in _CODEBLOCK_TEST_FUNCTIONS:
    _codeblock_test()
print(f"PASS: {len(_CODEBLOCK_TEST_FUNCTIONS)} codeblock contract tests")
```

## Examples

### Validate Matching and Mismatched Blocks

```python
good = validate_block({
    "section": "Python", "fence": "py", "source": "result = 1\n",
})
bad = validate_block({
    "section": "Python", "fence": "bash", "source": "echo no\n",
})
print(good["executable"], good["language"], bad["executable"])
print([item["code"] for item in bad["diagnostics"]])
```

### Build a Two-Language Process Plan

```python
plan = build_process_plan(
    [
        {"section": "JavaScript", "fence": "javascript", "source": "const n = 2;\n"},
        {"section": "Python", "fence": "python", "source": "n = 2\n"},
        {"section": "Tests", "fence": "python", "source": "assert n == 2\n"},
    ],
    project_root="C:/work/demo",
    inputs={"labels": ["Bug"]},
)
print(plan["summary"]["languages"])
for entry in plan["plan"]:
    print(entry["order"], entry["language"], entry["phases"])
```

### Parse Output and Normalize a Failure

```python
parsed = parse_result(
    '__MAM_RESULT__{"result":{"ok":true},"variables":{"seen":1}}',
    language="python",
)
timed = normalize_error(
    language="go", timed_out=True, timeout_ms=1500,
)
print(parsed["ok"], parsed["result"], parsed["variables"])
print(timed["category"], timed["message"], timed["retryable"])
```

## Conformance

- [ ] Frontmatter preserves id `multilang-codeblock-contract`, name
  `Code Block Execution Contract`, version `2.0.0`, type `contract`, author
  `MAM Team`, license `MIT`, runtime `python >=3.12`, tags
  `example`/`multilang`/`codeblocks`, empty dependencies, capabilities
  `validate_block`, `build_process_plan`, `parse_result`, `normalize_error`,
  and filesystem read permission.
- [ ] `validate_block` accepts executable implementation, test, and example
  blocks; reports data fences, unknown fences, section mismatches, and
  non-executable sections without crashing; and rejects missing section or
  fence, invalid source, unclosed fences, and invalid positions.
- [ ] `build_process_plan` groups same-family phases, emits adapter order,
  preserves document order within phases, detects TypeScript, computes
  deterministic SHA-256 digests, serializes inputs compactly, and validates
  timeout, output cap, project root, and JSON inputs.
- [ ] `parse_result` implements marker and auto modes, last-marker-wins, marker
  line stripping, empty variable normalization, invalid marker rejection,
  plain JSON results, log passthrough, and deterministic failure precedence.
- [ ] `normalize_error` covers missing runtime, timeout, output overflow,
  invalid marker, serialization, compile, runtime incompatibility, assertion,
  exception, nonzero exit, spawn failure, and unknown errors.
- [ ] All public functions return JSON-compatible deterministic envelopes and
  perform no real process or filesystem side effects.
- [ ] All Python tests pass when Python fences under `## Python` and `## Tests`
  execute in document order and print `PASS`.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Block descriptor is not an object | `INVALID_BLOCK` | Pass a mapping with section, fence, and source |
| Section heading is missing | `MISSING_SECTION` | Add the section name to the descriptor |
| Fence language is missing | `MISSING_FENCE` | Add a fence language such as `python` or `bash` |
| Source is not a string | `INVALID_SOURCE` | Provide block text as a string |
| Fence is unclosed | `UNCLOSED_BLOCK` | Close the fenced block with three backticks |
| Fence does not match section | `FENCE_SECTION_MISMATCH` | Move the block under the matching language heading |
| Tests or examples lack implementation | `PHASE_WITHOUT_IMPLEMENTATION` | Add an implementation block for the language |
| Timeout outside 1 to 300000 ms | `INVALID_TIMEOUT` | Use a positive bounded timeout |
| Output cap above 1 MiB | `INVALID_OUTPUT_CAP` | Keep max_output_bytes at or below 1048576 |
| Inputs contain NaN or Infinity | `NON_FINITE_NUMBER` | Pass finite JSON-compatible inputs |
| Marker line is invalid JSON or not an object | `INVALID_RESULT_MARKER` | Print `__MAM_RESULT__` followed by a JSON object |
| Process times out or overflows output | `TIMEOUT`, `OUTPUT_OVERFLOW` | Optimize code, reduce logs, or adjust limits |

## Quick Reference

| Task | Function |
|------|----------|
| Validate one block | `validate_block(block, section=None, position=None)` |
| Build process plans | `build_process_plan(blocks, project_root=".", inputs=None, ...)` |
| Parse runtime stdout | `parse_result(stdout, language="python", ...)` |
| Normalize an error | `normalize_error(error=None, language=None, ...)` |
| Marker token | `RESULT_MARKER` (`__MAM_RESULT__`) |
| Named result variables | `RESULT_NAMES` |
| Output cap and timeout bounds | `MAX_OUTPUT_BYTES`, `DEFAULT_TIMEOUT_MS`, `MAX_TIMEOUT_MS` |
| Adapter order | `ADAPTER_FAMILIES` |
| Data fences ignored by execution | `DATA_FENCES` |
| Diagnostic model | `Diagnostic` |

## Related Modules

- [Multilang Contracts](./contracts.mam) owns the authoritative envelope,
  invocation, failure, and output-shape contract.
- [Runtime Matrix Module](./runtime-matrix.mam) selects runtime commands and
  validates version and TypeScript support before planning.
- [Code Block Hardening Policy](./sandbox-policy.mam) owns environment
  filtering, working directory rules, timeout semantics, and output caps.
- [Execution Result Validator](./result-validator.mam) validates and aggregates
  parsed execution records across languages.
- [Multilang Demo](../system.mam) exercises the marker protocol with real
  Python and JavaScript blocks.
- [Multilang README](../README.md) summarizes the user-facing run contract.

## References

- [Code Blocks Guide](../../../../docs/guides/codeblocks.md)
- [Multilang Demo System](../system.mam)
- [Code Block Runtime Implementation](../../../../cli/src/commands/codeblock-runtime.ts)
- [LIR Policy Defaults](../../../../runtime/src/lir/types.ts)
- [MAM Specification](../../../../spec/SPEC.md)
- [Multilang Contracts](./contracts.mam)
