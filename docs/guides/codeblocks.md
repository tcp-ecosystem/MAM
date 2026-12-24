# Code Blocks Guide

> **Executable code blocks in MAM modules, run natively by `mam run`.**

---

## Overview

Code blocks are fenced code sections in `.mam` modules. Blocks under an executable section heading (`## Python`, `## JavaScript`, etc.) with a matching fence language are executed natively by `mam run` in that language's own runtime. This guide covers supported languages, the result and input contract, and the hardening and trust boundary.

Fences used for data or documentation (`yaml`, `json`, `mermaid`, `text`, etc.) are not executed by `mam run`.

Execution is **not sandboxed**. Only run trusted modules. See [Hardening and Trust Boundary](#hardening-and-trust-boundary).

---

## Basic Syntax

````markdown
```language
code here
```
````

---

## Supported Languages

| Section heading | Fence languages | Runtime required | Override env | Notes |
|-----------------|-----------------|------------------|--------------|-------|
| `## Python` (also `## PY`) | `python`, `py` | Python | `MAM_PYTHON` | Temp script adds project root to `sys.path` and runs with project-root cwd. |
| `## JavaScript` / `## TypeScript` (aliases `## JS`, `## TS`) | `javascript`, `js`, `typescript`, `ts` | Node.js | `MAM_NODE` | JavaScript runs as `.mjs`. TypeScript uses Node built-in type stripping (Node 22.6+ with flag, default Node 24; otherwise a clear error). ESM and CommonJS are supported. |
| `## Shell` / `## Bash` / `## SH` | `shell`, `bash`, `sh` | `bash` or `sh` | `MAM_BASH` | On Windows, common Git Bash install paths are also probed. |
| `## PowerShell` / `## Pwsh` / `## PS1` | `powershell`, `pwsh`, `ps1` | `pwsh` or Windows PowerShell (`powershell`) | `MAM_POWERSHELL` | |
| `## Go` / `## Golang` | `go`, `golang` | `go` | `MAM_GO` | Blocks are concatenated into one `.go` program. If there is no `package` declaration, the executor prepends `package main`. The program must define `func main()` (or otherwise be a valid runnable program). Compile errors are surfaced. |
| `## Rust` / `## RS` | `rust`, `rs` | `rustc` | `MAM_RUSTC` | Blocks are concatenated. If there is no `fn main`, the source is wrapped in `fn main() { ... }`, compiled with `rustc --edition=2021 -O`, and then run. |

The override environment variables let you point `mam run` at a specific executable instead of relying on `PATH`.

Data and diagram fences such as `yaml`, `json`, `mermaid`, and `text` are not executed by `mam run`.

---

## How Sections Are Collected

- Implementation blocks under an executable section (`## Python`, `## JavaScript`, etc.) trigger execution. A block must use one of that language's fence languages.
- Same-language blocks under `## Tests` and `## Examples` are appended to the implementation and run in the same process. If a language has no implementation block, its `## Tests` and `## Examples` blocks are not executed.
- For Go and Rust, all collected blocks for the language are concatenated into one source file before compilation.
- Multiple languages in one module each run in a separate subprocess. Variables are isolated between languages.

---

## Native execution with `mam run`

`mam run` executes code blocks natively in each language's own runtime. All executions run with the working directory set to the project root: the nearest directory containing `mam.toml`, or the module directory if there is no `mam.toml`.

Useful CLI options:

- `mam run --dry-run` lists the executable code-block languages without running them.
- `mam run --format json` writes JSON to stdout. Observability and spinner output go to stderr, keeping stdout machine-readable.
- `mam run --timeout <ms>` bounds each execution. When the timeout expires, the process tree is terminated.

### Execution report

Every execution reports:

- `language`
- `status`
- `stdout` and `stderr`
- `result` / `variables` when available
- `durationMs`
- error diagnostics when execution fails

If a module has one executable language, its result is under `output.execution`. If it has multiple languages, `output.execution` is the first one in adapter order (`Python`, `JavaScript`/`TypeScript`, `Shell`, `PowerShell`, `Go`, `Rust`) and `output.executions` holds all of them in that order, independent of section order in the document.

A failed execution fails the run and appears in top-level `errors`.

---

## Result and Input Contract

### Python and Node.js

- Python and Node scripts receive an `INPUTS` object. Node also has an `inputs` alias.
- Python variables added by `## Examples` blocks are collected. The result is taken from `result`, `output`, `findings`, `response`, `report`, or `verdict` if present; otherwise a single collected variable is used.
- For Node/JavaScript, use `result` (or the other named variables listed above). ESM `import`/`export` and CommonJS `require`/`module.exports` are both supported. `__dirname` and `__filename` point into the project root.
- The Node temporary file is written in the project root so relative imports and the project's `node_modules` resolve.
- The Python temporary script adds the project root to `sys.path` and runs with cwd set to the project root.
- Python blocks are compiled and executed one block at a time in a shared module namespace. Module docstrings, per-block `from __future__` imports, and dataclasses work, while functions and variables remain visible to later `## Tests` and `## Examples` blocks.

Example Python block:

```python
result = {"greeting": f"Hello, {INPUTS.get('name', 'world')}!"}
```

Example JavaScript block:

```javascript
const result = { greeting: `Hello, ${inputs.name ?? 'world'}!` };
```

### Shell, PowerShell, Go, and Rust

- Read input from the environment variable `MAM_INPUTS` (a JSON string) or `MAM_INPUTS_FILE` (a path to a JSON file).
- To return a structured result, print either a JSON value on stdout or a line `__MAM_RESULT__<json>` where `<json>` is `{ "result": ..., "variables": {...} }`.
- Otherwise, stdout and stderr are captured and the result is absent.
- Shell, Go, and Rust blocks may simply print logs.

Example Shell block returning structured output:

```bash
printf '%s\n' '{"ok": true}'
```

This returns `result: { "ok": true }`. For explicit result/variables envelopes,
print a line beginning with `__MAM_RESULT__` followed by
`{"result": ..., "variables": {...}}`.

---

## Hardening and Trust Boundary

`mam run` applies the following hardening to code-block execution:

- Local subprocesses are started with a fixed executable and argument array.
- The working directory is the project root.
- The child environment is filtered to an allowlist of `PATH` and standard toolchain/system variables. Arbitrary parent environment secrets are not inherited. `MAM_INPUTS` and `MAM_INPUTS_FILE` are injected for input.
- Timeouts terminate the process tree.
- Each output stream (`stdout` and `stderr`) is capped at 1 MiB. Exceeding the cap is an error, not silent truncation.
- Python and Node runtime flags are supported.

**This is not a sandbox.** Executed code runs with your OS user's permissions and can read and write files, access the network, and spawn processes. Only run trusted `.mam` modules. For untrusted code, use OS-level isolation such as a container, VM, or restricted account.

### Metadata Comments Are Reserved

The metadata comments `@mam:exec`, `@mam:timeout`, `@mam:memory`, `@mam:requires`, and `@mam:env` are reserved specification syntax and remain in the code block text, but the current `mam run` executor does **not** parse or enforce them. They do not create per-block timeouts, memory limits, capability grants, or environment allowlists.

The current controls are `--timeout`, the built-in 1 MiB per-stream output cap, and the filtered environment described above.

```python
# @mam:timeout=30s
# @mam:memory=256MB
def process():
    pass
```

---

## Examples

### Multi-language module

`modules/examples/multilang/` contains an example module that uses both `## Python` and `## JavaScript`. Each language runs in its own subprocess.

From the repository root, validate the module and run it with JSON output:

```bash
mam validate modules/examples/multilang/system.mam
mam run modules/examples/multilang/system.mam --inputs "@modules/examples/multilang/input.json" --format json
```

The `@file` form avoids native-command quote mangling on Windows PowerShell.

### Single-language module

````markdown
## Python

```python
def double(value: int) -> int:
    return value * 2

result = {"doubled": double(INPUTS.get("value", 21))}
```
````

The result is reported under `output.execution`.

---

## Troubleshooting

| Symptom | Likely cause | What to check |
|---------|--------------|---------------|
| Runtime executable not found | Runtime is not installed or not on `PATH` | Install it or set the matching override environment variable (`MAM_PYTHON`, `MAM_NODE`, `MAM_BASH`, `MAM_POWERSHELL`, `MAM_GO`, `MAM_RUSTC`). |
| TypeScript execution fails before running | Node version lacks built-in type stripping | Use Node with type stripping support (Node 22.6+ with the flag, Node 24+ by default) or set `MAM_NODE`. |
| Go or Rust compile error | Concatenated program is invalid | Check for `package`/`func main()` in Go and compile diagnostics in stderr. |
| Output size error | A stream exceeded 1 MiB | Reduce logging on stdout/stderr. |
| Execution timed out | Exceeded the configured timeout | Increase `--timeout` or optimize the code. |

---

## Best Practices

1. **Return structured results** - Set `result` (or another recognized result variable) in Python/Node, or print JSON / `__MAM_RESULT__` in other languages.
2. **Keep stdout and stderr small** - Each stream has a 1 MiB cap, and exceeding it is an error.
3. **Read inputs from the contract** - Use `INPUTS`/`inputs` in Python/Node and `MAM_INPUTS`/`MAM_INPUTS_FILE` in Shell, PowerShell, Go, and Rust.
4. **Do not rely on metadata comments for safety or limits** - They are parsed but not enforced by `mam run`.
5. **Treat modules as trusted code** - The executor is not a sandbox.

---

## References

- [Specification](../specification/codeblocks.md)
- [Writing Modules](./writing-modules.md)
- [Testing Guide](./testing.md)

---

**Last Updated:** 2026-12-22
**MAM Version:** 1.0.0
