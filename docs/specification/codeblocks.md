# Code Blocks Specification

> **Executable code embedded in MAM modules.**

---

## Overview

Code blocks are fenced code sections within `.mam` modules that contain executable code, configuration, data, or diagrams. They use standard Markdown fenced code block syntax with language identifiers.

When a code block is under an executable section heading and uses a matching fence language, `mam run` executes it natively in that language's own runtime. Data and diagram fences such as `yaml`, `json`, `mermaid`, and `text` are not executed.

---

## Syntax

````markdown
```language
code here
```
````

### Fencing

- Opening: ` ``` ` (three backticks) or `~~~` (three tildes)
- Closing: ` ``` ` or `~~~` (must match opening)

### Language Identifier

The language identifier specifies the runtime:

````markdown
```python
code here
```

```javascript
code here
```
````

---

## Supported Languages and Fences

| Executable section headings | Fence languages | Runtime / executable | Override env | Details |
|-----------------------------|-----------------|----------------------|--------------|---------|
| `## Python` (also `## PY`) | `python`, `py` | Python | `MAM_PYTHON` | Temporary script adds project root to `sys.path` and runs with cwd set to project root. |
| `## JavaScript` / `## TypeScript` (aliases `## JS`, `## TS`) | `javascript`, `js`, `typescript`, `ts` | Node.js | `MAM_NODE` | JavaScript uses `.mjs`. TypeScript uses Node built-in type stripping (Node 22.6+ with flag, default Node 24; otherwise a clear error). ESM and CommonJS supported. |
| `## Shell` / `## Bash` / `## SH` | `shell`, `bash`, `sh` | `bash` or `sh` | `MAM_BASH` | On Windows, common Git Bash install paths are also probed. |
| `## PowerShell` / `## Pwsh` / `## PS1` | `powershell`, `pwsh`, `ps1` | `pwsh` or Windows PowerShell (`powershell`) | `MAM_POWERSHELL` | |
| `## Go` / `## Golang` | `go`, `golang` | `go` | `MAM_GO` | Blocks concatenated into one `.go` program. If there is no `package` declaration, the executor prepends `package main`. The program must define `func main()` (or be a valid runnable program). Compile errors are surfaced. |
| `## Rust` / `## RS` | `rust`, `rs` | `rustc` | `MAM_RUSTC` | Blocks concatenated. If there is no `fn main`, source is wrapped in `fn main() { ... }`, compiled with `rustc --edition=2021 -O`, and then run. |

Data and diagram fences such as `yaml`, `yml`, `json`, `mermaid`, and `text` are not executed by `mam run`.

### Executable Section Conventions

1. Implementation blocks under an executable section trigger execution. The block's fence language must be one of the fence languages for that section.
2. Same-language blocks under `## Tests` and `## Examples` are appended to the implementation and run in the same process. If there is no implementation block for a language, its `## Tests` and `## Examples` blocks are not executed.
3. Multiple languages in one module each run in a separate subprocess and are isolated from each other's variables.
4. For Go and Rust, all collected blocks are concatenated into one source program. Go requires `func main()` (or an otherwise valid runnable program); Rust source without `fn main` is wrapped in `fn main() { ... }`.
5. All executions run with cwd set to the project root: the nearest directory containing `mam.toml`, or the module directory if none.

---

## Code Block Metadata (Reserved)

Code blocks can contain reserved metadata comments in the following syntax. These comments remain in the code block text, but **the current `mam run` executor does not parse or enforce them**. They do not create per-block timeouts, memory limits, permissions, or environment allowlists.

| Metadata | Syntax example | Reserved meaning in this specification | Current `mam run` status |
|----------|----------------|-----------------------------------------|--------------------------|
| Execution control | `# @mam:exec` | Marks a block for execution | Reserved; ignored |
| Timeout | `# @mam:timeout=30s` | Maximum execution time (`30s`, `5m`, `1h`) | Reserved; ignored. Use `mam run --timeout`. |
| Memory limit | `# @mam:memory=256MB` | Maximum memory usage (`128MB`, `1GB`) | Reserved; ignored |
| Dependencies | `# @mam:requires=network` | Declares required capabilities (`network`, `filesystem`, `gpu`) | Reserved; ignored and grants no permissions |
| Environment | `# @mam:env=API_KEY,LOG_LEVEL` | Lists required environment variables | Reserved; ignored |

Current execution controls are the `--timeout` CLI option, the built-in 1 MiB per-stream output cap, and the filtered environment described under [Security Considerations](#security-considerations).

---

## Code Block Isolation and Execution Model

Execution is grouped by language, not by individual code block:

| Scope | Behavior |
|-------|----------|
| Same language | Same-language implementation blocks plus same-language `## Tests` and `## Examples` blocks are combined and run as one execution in one process per language adapter. Variables are shared within that language's execution. |
| Different languages | Each language runs in a separate subprocess. Variables do not leak between languages. |
| Timeouts and output | Each language execution is bounded by the configured timeout and the 1 MiB per-stream output cap. |
| Permissions | No per-block permission isolation. All code runs with the OS permissions of the user invoking `mam run`. |

Go and Rust blocks are concatenated into one source program before compilation. Python and Node temporary files are created per execution; Node's temporary file is written in the project root.

---

## Result and Input Contract

### Python and Node.js

- Python and Node scripts receive an injected `INPUTS` object. Node also has an `inputs` alias.
- Python variables added by `## Examples` blocks are collected. The result is taken from `result`, `output`, `findings`, `response`, `report`, or `verdict` if present; otherwise a single collected variable is used.
- Node/JavaScript code uses `result` (or the other named variables above). ESM `import`/`export` and CommonJS `require`/`module.exports` are supported. `__dirname` and `__filename` point into the project root.
- The Node temporary file is written in the project root so relative imports and the project's `node_modules` resolve.
- The Python temporary script adds the project root to `sys.path` and runs with cwd set to the project root.
- Python blocks are compiled individually into a shared module namespace, so module docstrings, per-block `from __future__` imports, and dataclasses work while later tests/examples see earlier definitions.

### Shell, PowerShell, Go, and Rust

- Input is provided through `MAM_INPUTS` (a JSON string) or `MAM_INPUTS_FILE` (a path to a JSON file).
- To return a structured result, code prints either JSON on stdout or a line `__MAM_RESULT__<json>`, where `<json>` is `{ "result": ..., "variables": {...} }`.
- Otherwise, stdout and stderr are captured and the result is absent.
- Shell, Go, and Rust blocks may simply print logs.

### Execution Report

Every execution reports `language`, `status`, `stdout`, `stderr`, `result`/`variables` when available, `durationMs`, and error diagnostics.

- If a module has one executable language, the result is under `output.execution`.
- If a module has multiple executable languages, `output.execution` is the first in adapter order (`Python`, `JavaScript`/`TypeScript`, `Shell`, `PowerShell`, `Go`, `Rust`), and `output.executions` holds all execution reports in that order, independent of section order in the document.
- A failed execution fails the run and appears in top-level `errors`.
- `mam run --format json` writes JSON to stdout. Observability and spinner output go to stderr.
- `mam run --dry-run` lists executable code-block languages without running them.

---

## Content Types

### Python Code

````markdown
## Python

```python
def process_items(items):
    if not items:
        return None
    return ", ".join(items)

result = process_items(INPUTS.get("items", []))
```
````

### JavaScript Code

````markdown
## JavaScript

```javascript
const items = inputs.items ?? [];
const result = items.length === 0 ? null : items.join(", ");
```
````

### Shell Code

````markdown
## Shell

```bash
printf '%s\n' '{"ok": true}'
```
````

### PowerShell Code

````markdown
## PowerShell

```powershell
Write-Output '{"ok": true}'
```
````

### Go Code

````markdown
## Go

```go
package main

import "fmt"

func main() {
    fmt.Println(`{"ok": true}`)
}
```
````

### Rust Code

````markdown
## Rust

```rust
fn main() {
    println!(r#"{"ok": true}"#);
}
```
````

In the Shell, PowerShell, Go, and Rust examples above, the program prints a
plain JSON object to stdout (`{"ok": true}`), which becomes the execution
`result`. To return both a result and variables, print a line beginning with
`__MAM_RESULT__` followed by `{"result": ..., "variables": {...}}` instead.

### Non-executable Data and Diagrams

Fences such as `yaml`, `json`, `mermaid`, and `text` may be used for configuration, data, or documentation but are not executed by `mam run`.

---

## Code Block Parsing

The parser extracts code blocks with the following content-node shape:

```typescript
interface CodeBlock {
  type: 'codeblock';
  language: string;
  value: string;
}
```

Reserved metadata comments remain inside `value`; the parser does not produce a
structured execution-metadata object for them.

---

## Validation Rules

### Required Rules

1. Code blocks MUST have a language identifier
2. Language MUST be from the supported list

### Format Rules

1. Fencing MUST be three backticks or tildes
2. Closing fence MUST match opening fence
3. Reserved metadata comments, when present, SHOULD use the `@mam:key=value` form

### Semantic Rules

1. Code SHOULD be syntactically valid
2. Executable blocks SHOULD use a fence language matching their section heading
3. Go programs SHOULD include `package`/`func main()` or otherwise be runnable
4. Metadata comments are reserved; `mam run` does not parse, validate, or enforce them

---

## Error Handling

### Missing Language Identifier

```
Error: Code block missing language identifier
  at line 15
  Expected: ```<language>
```

### Invalid Language

```
Error: Unsupported language "perl"
  at line 15
  Supported: python, javascript, typescript, shell, powershell, go, rust
```

### Invalid Metadata (Reserved)

```
Error: Invalid metadata format
  at line 16
  Expected: # @mam:key=value
```

The current validator and executor do not emit or enforce this diagnostic;
metadata comments are reserved syntax.

### Runtime Failure

Missing runtimes, compile errors (Go/Rust), TypeScript type-stripping errors, timeouts, and output-cap violations are reported as execution error diagnostics. A failed execution fails the run and appears in top-level `errors`.

---

## Security Considerations

### Subprocess Hardening

Code blocks are executed as local subprocesses with the following controls:

- Fixed executable and argument array
- Working directory set to the project root
- Filtered child environment using an allowlist of `PATH` and standard toolchain/system variables; arbitrary parent environment secrets are not inherited, and `MAM_INPUTS`/`MAM_INPUTS_FILE` are injected
- Process-tree timeout termination
- 1 MiB per-stream output cap; exceeding the cap is an error
- Python and Node runtime flags supported

### Not a Sandbox

Code execution is explicitly **not** a sandbox. Executed code has the user's OS permissions and can access the filesystem, use the network, and spawn processes. Only run trusted `.mam` modules. Use OS-level isolation (containers, VMs, restricted accounts) for untrusted code.

### Metadata Is Not Enforcement

Metadata comments such as `@mam:requires=network` do not grant or restrict permissions and are not enforced. `@mam:timeout`, `@mam:memory`, and `@mam:env` are likewise reserved comments only. Current controls are `--timeout`, the built-in 1 MiB per-stream output cap, and the filtered environment.

---

## References

- [Specification Overview](./overview.md)
- [Section Types](./sections.md)
- [Examples](./examples.md)

---

**Last Updated:** 2026-12-22
**MAM Version:** 1.0.0
