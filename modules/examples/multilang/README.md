# Multilang Demo

A production-shaped MAM example whose executable code lives inside the
`.mam` document. Python and JavaScript sections run in separate native
subprocesses, and one `mam run` returns both normalized results together with
deterministic validation, runtime-matrix, contract, and hardening reference
modules.

## Overview

MAM supports native code-block execution: fenced sections under `## Python`,
`## JavaScript`, and other executable headings are collected by `mam run` and
executed by their own language runtimes. Nothing is translated between
languages. The Python section runs in a Python interpreter process and the
JavaScript section runs in a Node.js process; variables never cross the
process boundary.

This project demonstrates the complete pattern in one auditable folder:

- One system module, `system.mam`, embeds both Python and JavaScript
  implementation, test, and example blocks.
- Both runtimes receive the parsed JSON input object and return structured
  JSON results through the native result mechanism.
- Five companion modules under `modules/` describe and check the execution
  contract, runtime matrix, block planning and parsing, hardening policy, and
  execution-result validation as deterministic offline functions.

## Layout

```text
modules/examples/multilang/
|-- system.mam                    # composition root with Python + JavaScript blocks
|-- system.mam.md                 # byte-identical canonical twin
|-- mam.toml                      # project manifest (entry: system.mam)
|-- input.json                    # sample input for --inputs "@input.json"
|-- README.md                     # this document
`-- modules/
    |-- contracts.mam             # multilang-contracts: execution agreement
    |-- contracts.mam.md          # byte-identical canonical twin
    |-- runtime-matrix.mam        # multilang-runtime-matrix: runtimes and aliases
    |-- runtime-matrix.mam.md     # byte-identical canonical twin
    |-- codeblock-contract.mam    # multilang-codeblock-contract: blocks and parsing
    |-- codeblock-contract.mam.md # byte-identical canonical twin
    |-- sandbox-policy.mam        # multilang-sandbox-policy: hardening bounds
    |-- sandbox-policy.mam.md     # byte-identical canonical twin
    |-- result-validator.mam      # multilang-result-validator: record validation
    `-- result-validator.mam.md   # byte-identical canonical twin
```

Every `.mam` document has a byte-identical `.mam.md` canonical twin. The
`system.mam` document is the entry point declared by `mam.toml`; the five
module pairs are reference contracts and are not executed as part of
`mam run system.mam`.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `modules/contracts.mam` | `multilang-contracts` | Multilang Contracts | module | `validate_envelope`, `describe_invocation`, `classify_failure`, `check_contract` | Marker, phase, record, and output contracts |
| `modules/runtime-matrix.mam` | `multilang-runtime-matrix` | Runtime Matrix Module | module | `probe_languages`, `describe_languages`, `select_runtime`, `compatibility_report` | Aliases, overrides, versions, compatibility |
| `modules/codeblock-contract.mam` | `multilang-codeblock-contract` | Code Block Execution Contract | contract | `validate_block`, `build_process_plan`, `parse_result`, `normalize_error` | Block validation, process plans, parsing |
| `modules/sandbox-policy.mam` | `multilang-sandbox-policy` | Code Block Hardening Policy | contract | `evaluate_policy`, `filter_environment`, `check_limits`, `audit_execution` | Environment, cwd, limits, audit |
| `modules/result-validator.mam` | `multilang-result-validator` | Execution Result Validator Module | module | `validate_result`, `check_serializable`, `summarize_executions`, `report_failures` | Record validation and summaries |

All five modules are pure and offline: they validate descriptors, envelopes,
records, environments, and failure classifications without spawning a runtime
or touching the network. Their `## Tests` blocks assert the contract behavior
when the modules themselves are executed.

## What runs

`mam run system.mam` collects blocks by language family and executes one
process per required language family in a fixed phase order:

1. `## Python` implementation block: defines `weighted_total(payload)` and
   `normalized_labels(payload)`.
2. Python `## Tests` block: asserts the implementation before examples run.
3. Python `## Examples` block: sets `result` to `pythonTotal` and
   `normalizedLabels` from `INPUTS`.
4. `## JavaScript` implementation block: defines `summarize(payload)`.
5. JavaScript `## Tests` block: imports `node:assert` and asserts the
   implementation before examples run.
6. JavaScript `## Examples` block: sets `result` from `INPUTS` and logs one
   summary line to stdout.

Same-language implementation, test, and example blocks are combined into one
process per language in implementation, tests, examples order. This document
also places `## Tests` before `## Examples`, matching the runtime phase order.
Any failing assertion, runtime exception, timeout, output overflow, or
missing runtime fails the whole run and populates top-level `errors`.

Both runtimes receive the parsed input JSON object as `INPUTS` (Node.js also
exposes the `inputs` alias). Python computes a lowercase sorted label list and
a count-times-weight total; JavaScript computes an uppercase label list, label
count, and the same weighted total independently. Data fences such as
`mermaid` and `json` are never executed.

## Prerequisites

- Python 3.10 or newer (`python`/`py` on Windows; `python3`/`python` on POSIX).
  The system runtime floor is Python 3.10+; the five reference modules declare
  Python >=3.12 in their own metadata.
- Node.js 18 or newer for JavaScript blocks. TypeScript blocks require Node.js
  22.6+ (22.6 through 23.x use `--experimental-strip-types`; Node 24+
  enables type stripping by default).
- Optional other runtimes when extending the example: `bash`/`sh`,
  `pwsh`/`powershell`, `go`, and `rustc`.

Check the two runtimes used here with:

```powershell
mam lir probe
```

The code-block executor selects `python`/`py` and `node` from `PATH` by
default. Override the executable when needed:

```powershell
$env:MAM_PYTHON = "C:\path\to\python.exe"
$env:MAM_NODE = "C:\path\to\node.exe"
```

On POSIX shells use `export MAM_PYTHON=/path/to/python` and
`export MAM_NODE=/path/to/node`. Other supported overrides are `MAM_BASH`,
`MAM_SH`, `MAM_POWERSHELL`, `MAM_GO`, and `MAM_RUSTC`.

## Commands

Run these from `modules/examples/multilang` with the `mam` CLI on `PATH` (from
a repository checkout you can substitute
`node ../../../cli/dist/index.js` for `mam`):

```powershell
# Validate the system module
mam validate system.mam

# Validate the whole project (six modules: system plus five module pairs)
mam validate

# Run both native runtimes with machine-readable JSON on stdout
mam run system.mam --inputs "@input.json" --format json

# Inspect the execution plan without spawning any runtime
mam run system.mam --dry-run

# Check Python and Node.js runtime availability
mam lir probe
```

The `--inputs "@input.json"` form passes a file path and avoids
PowerShell/native-command quote mangling for inline JSON. Observability and
spinner output go to stderr under `--format json`, keeping stdout parseable.

`mam run system.mam --dry-run` reports only the executable languages and block
counts for this system: `python (1 block)` and `javascript (1 block)`, with no
side effects. The `mam lir probe` command reports whether Python and Node.js
are available and whether the Node.js runtime supports TypeScript.

## Expected result

With `input.json` containing `{"labels":["Bug","docs"],"weight":4}`, a
successful JSON run has `success: true` and `errors: []`. The essential result
values are:

```json
{
  "success": true,
  "output": {
    "execution": {
      "language": "python",
      "status": "ok",
      "result": {
        "pythonTotal": 8,
        "normalizedLabels": ["bug", "docs"]
      }
    },
    "executions": [
      {
        "language": "python",
        "status": "ok",
        "result": {
          "pythonTotal": 8,
          "normalizedLabels": ["bug", "docs"]
        }
      },
      {
        "language": "javascript",
        "status": "ok",
        "stdout": "javascript summary: {\"labels\":[\"BUG\",\"DOCS\"],\"labelCount\":2,\"weightedTotal\":8}",
        "result": {
          "labels": ["BUG", "DOCS"],
          "labelCount": 2,
          "weightedTotal": 8
        }
      }
    ]
  },
  "errors": []
}
```

`output.execution` is the first executed adapter (Python). `output.executions`
contains every execution record in fixed adapter order: Python, JavaScript or
TypeScript, Shell, PowerShell, Go, and Rust; this system produces the first
two. Each record also includes timing and collected variables in the full
JSON report. The frontmatter capabilities appear as `compose`, `inventory`,
`orchestrate`, and `validate` under `output.capabilities`.

## Contract and hardening summary

- **Isolation:** Same-language implementation, test, and example blocks run in
  one process per language family; different language families run in separate
  subprocesses with no shared variables.
- **Working directory and imports:** Child processes use the project root (the
  nearest directory containing `mam.toml`) as cwd. Python adds the project root
  to `sys.path`; Node.js runs a temporary `.mjs` file in the project root so
  relative imports and `node_modules` resolve normally. TypeScript uses a
  temporary `.ts` file and Node built-in type stripping.
- **Input transport:** Python and Node-family runtimes receive parsed JSON as
  `INPUTS`; Node also receives `inputs`. Shell, PowerShell, Go, and Rust read
  `MAM_INPUTS` (JSON) and `MAM_INPUTS_FILE` (path to JSON).
- **Result protocol:** Python and Node wrappers emit a `__MAM_RESULT__` line
  containing `{"result": ..., "variables": ...}`. The last stdout line
  starting with `__MAM_RESULT__` is decoded as a JSON object and removed from
  captured stdout. Shell, PowerShell, Go, and Rust may print plain JSON or a
  `__MAM_RESULT__` envelope.
- **JSON domain:** Results and variables must be JSON values. NaN, Infinity,
  BigInt, Symbol, functions, cycles, non-string object keys, and excessive
  nesting are rejected or omitted; fatal serialization problems fail the run.
- **Filtered environment:** Children inherit only allowlisted system and
  toolchain variables, not arbitrary parent secrets or `MAM_*` overrides. The
  policy injects `MAM_INPUTS` as compact JSON, `PYTHONIOENCODING=utf-8`, and
  `PYTHONUTF8=1`, plus `MAM_INPUTS_FILE` for env-transport languages when
  provided.
- **Limits:** Timeout defaults to 30000 ms with a range of 1 to 300000 ms; a
  timeout terminates the whole process tree. Each of stdout and stderr is
  independently capped at 1 MiB (1048576 bytes); exceeding the cap is an error,
  never silent truncation. Use `mam run --timeout <ms>` to adjust the timeout.
- **Metadata comments:** `@mam:exec`, `@mam:timeout`, `@mam:memory`,
  `@mam:requires`, and `@mam:env` are reserved syntax and are not enforced by
  the current executor. Policy helpers emit a warning when they see them.
- **Trust boundary:** This is subprocess hardening, not an OS sandbox. Code
  runs with your OS user's permissions and can read/write files, access the
  network, and spawn processes. Only run trusted `.mam` modules; use a
  container, VM, or restricted account for untrusted code.

See [`./modules/contracts.mam`](./modules/contracts.mam),
[`./modules/codeblock-contract.mam`](./modules/codeblock-contract.mam), and
[`./modules/sandbox-policy.mam`](./modules/sandbox-policy.mam) for executable
reference definitions.

## Tests and validation

The Python and JavaScript tests are embedded in `system.mam` and run
automatically on every `mam run`, before their respective examples. They
assert representative and edge-case inputs (defaults, empty label lists,
trimming, casing, sorting, counts, and weighted totals) and never assign
`result` or print to stdout.

Validation and verification gates:

```powershell
# Single-module validation: expected 0 errors, 0 warnings, 0 info
mam validate system.mam

# Project validation: expected "Project valid: 6 modules"
mam validate

# Runtime run: expected success true, empty errors, exact results above
mam run system.mam --inputs "@input.json" --format json
```

Also confirm that `system.mam` and `system.mam.md` are byte-identical, and
that each of the five module pairs under `modules/` remains byte-identical.
The full JSON response includes `durationMs`, which naturally varies between
runs; the language, status, stdout, result, and errors shown above are stable.

## Extending other languages

The same block collection and phase rules support additional runtimes. Add an
executable implementation section plus optional same-language `## Tests` and
`## Examples` blocks; each language family runs in its own process, and
adapter order remains Python, JavaScript/TypeScript, Shell, PowerShell, Go,
Rust.

- **TypeScript:** `## TypeScript` (or `## TS`) with `typescript`/`ts` fences.
  Requires Node.js 22.6+; the Node adapter receives `INPUTS`/`inputs` like
  JavaScript and uses the same marker result protocol. Node 22.6 through 23.x
  needs `--experimental-strip-types`; Node 24+ strips types by default.
- **Shell:** `## Shell`/`## Bash`/`## SH` with `shell`/`bash`/`sh` fences.
  Reads `MAM_INPUTS` (JSON text) or `MAM_INPUTS_FILE` (path to JSON). Print a
  JSON value on stdout, or print `__MAM_RESULT__` followed by
  `{"result": ..., "variables": {...}}` for a structured envelope. Override
  the executable with `MAM_BASH` or `MAM_SH`.
- **PowerShell:** `## PowerShell`/`## Pwsh`/`## PS1` with
  `powershell`/`pwsh`/`ps1` fences. Uses `MAM_INPUTS`/`MAM_INPUTS_FILE` and
  the same stdout JSON or `__MAM_RESULT__` protocol. Override with
  `MAM_POWERSHELL`; Windows runs add `-ExecutionPolicy Bypass` and always use
  `-NoProfile -NonInteractive`.
- **Go:** `## Go`/`## Golang` with `go`/`golang` fences. Blocks concatenate
  into one `main.go`; `package main` is prepended when absent and the program
  must define `func main()`. Read `MAM_INPUTS`/`MAM_INPUTS_FILE`, print JSON
  or an envelope. Override with `MAM_GO`.
- **Rust:** `## Rust`/`## RS` with `rust`/`rs` fences. Blocks concatenate into
  one source file; when `fn main` is absent the source is wrapped in
  `fn main() { ... }` and compiled with `rustc --edition=2021 -O`. Read
  `MAM_INPUTS`/`MAM_INPUTS_FILE`, print JSON or an envelope. Override with
  `MAM_RUSTC`.

For non-Python/Node languages, `MAM_INPUTS_FILE` points at a JSON file when
available, which is often easier than quoting environment JSON on Windows.
Only sections with an implementation block trigger execution; tests and
examples without an implementation are skipped with a warning. See the
[Code Blocks Guide](../../../docs/guides/codeblocks.md) for the full
code-block contract.

## Troubleshooting and failure modes

| Symptom | Likely cause | What to check |
|---------|--------------|---------------|
| `python runtime not found` or `node runtime not found` | Executable missing or not on `PATH` | Install Python 3.10+/Node.js 18+ or set `MAM_PYTHON`/`MAM_NODE`; run `mam lir probe` |
| Node.js rejected as incompatible | Node is older than 18 for JavaScript or 22.6 for TypeScript | Upgrade Node.js or point `MAM_NODE` at a supported build |
| TypeScript block fails before running | Node lacks type stripping or typescript support probe failed | Use Node 22.6+ (flag on 22.6-23) or Node 24+, or rewrite as JavaScript |
| Test assertion fails or process exits nonzero | Embedded `## Tests` assertion failed or runtime exception raised | Read captured `stderr`; fix implementation or test; compare failure category (`assertion_failure`, `language_exception`) |
| Execution timed out | Code exceeded `--timeout` or default 30000 ms | Optimize code or raise `--timeout` up to 300000 ms; process tree is terminated |
| Output overflow / truncated output | stdout or stderr exceeded 1 MiB | Reduce logging; the limit is an error, not silent truncation |
| Invalid result marker | Malformed `__MAM_RESULT__` line or non-object JSON envelope | Do not print a competing marker; let runtime wrappers emit the envelope |
| Serialization error | Result contains NaN, Infinity, BigInt, Symbol, function, cycle, or bad key | Convert to pure JSON before returning or setting `result` |
| Go or Rust compile error | Concatenated program invalid or missing entry point | Check `package`/`func main()` for Go and compiler stderr for both |
| Inline JSON input mangled on Windows | Shell quoting of JSON argument | Use `--inputs "@input.json"` as shown above |
| `@mam:*` metadata comment has no effect | Reserved syntax not enforced by executor | Use `--timeout` or the built-in limits; comments are documentation only |
| `system.mam` runs but results differ from README | Input changed or runtime override points at unexpected binary | Check `input.json` and rerun `mam run system.mam --inputs "@input.json" --format json` |

Failure diagnostics follow a stable taxonomy: missing runtime, timeout, output
overflow, invalid result marker, serialization error, compile error,
assertion failure, language exception, nonzero exit, spawn failure, runtime
incompatibility, preparation failure, contract violation, and unknown. A
failed execution fails the whole run and appears in top-level `errors`.

## Quality gates

Before considering changes complete, verify:

- `mam validate system.mam` reports 0 errors, 0 warnings, and 0 info.
- `mam validate` reports `Project valid: 6 modules` and no dependency warnings.
- `mam run system.mam --inputs "@input.json" --format json` returns
  `success: true`, `errors: []`, Python result
  `{"pythonTotal": 8, "normalizedLabels": ["bug", "docs"]}`, and JavaScript
  stdout `javascript summary: {"labels":["BUG","DOCS"],"labelCount":2,"weightedTotal":8}`
  with result `{"labels": ["BUG", "DOCS"], "labelCount": 2, "weightedTotal": 8}`.
- `mam run system.mam --dry-run` lists exactly `python (1 block)` and
  `javascript (1 block)` and has no side effects.
- `system.mam` and `system.mam.md` are byte-identical; the five module pairs
  under `modules/` are also byte-identical with their `.mam.md` twins.
- Data fences are never executed and no extra code blocks alter the documented
  Python or JavaScript results.

## Related links

- [Examples index](../README.md)
- [MAM Specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
- [Code Blocks Guide](../../../docs/guides/codeblocks.md)
- [Multilang Demo system](./system.mam)
- [Multilang Contracts](./modules/contracts.mam)
- [Runtime Matrix Module](./modules/runtime-matrix.mam)
- [Code Block Execution Contract](./modules/codeblock-contract.mam)
- [Code Block Hardening Policy](./modules/sandbox-policy.mam)
- [Execution Result Validator Module](./modules/result-validator.mam)
- [Code Block Runtime Implementation](../../../cli/src/commands/codeblock-runtime.ts)
