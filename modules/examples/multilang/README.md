# Multilang Demo

A complete MAM system whose executable code lives inside the `.mam` document.
Python and JavaScript sections run in separate native subprocesses, and one
`mam run` returns both normalized results.

```text
multilang/
  system.mam              # system description + Python and JavaScript blocks
  system.mam.md           # byte-identical canonical twin
  mam.toml                # project manifest
  input.json              # sample input for Windows-safe --inputs @file
  README.md
  modules/
    contracts.mam         # execution and hardening contract
    contracts.mam.md      # byte-identical canonical twin
```

## Prerequisites

- Python 3.10 or newer (`python` or `py` on Windows)
- Node.js 18 or newer (JavaScript blocks; TypeScript needs Node 22.6+)

Check the runtimes directly with `mam lir probe` or run a small `.mam` module.
The code-block executor selects `python`/`py` and `node` from PATH; override
with `MAM_PYTHON` and `MAM_NODE` when needed.

## Run the system

```powershell
mam validate system.mam
mam run system.mam --inputs "@input.json" --format json
```

Expected result (abridged):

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

`output.execution` is the first executed language (Python); `output.executions`
contains every language result in execution order: Python, JavaScript,
Shell, PowerShell, Go, Rust.

## What runs

- `## Python`: `weighted_total` and `normalized_labels` compute the Python
  result. The Python `## Tests` block asserts the implementation before the
  Python `## Examples` block sets `result`.
- `## JavaScript`: `summarize` computes an independent JavaScript result. The
  JavaScript `## Tests` block imports `node:assert`, then the JavaScript
  `## Examples` block sets `result` and logs a summary.
- Both runtimes receive the parsed input object as `INPUTS`.
- A failing test, exception, timeout, output overflow, or missing runtime fails
  the whole run and populates top-level `errors`.
- `--format json` writes JSON only to stdout; observability goes to stderr.

## Inspect without running

```powershell
mam run system.mam --dry-run
```

The plan lists `python (1 block)` and `javascript (1 block)` without spawning
either runtime.

## Contract and hardening

See `modules/contracts.mam`.

- Same-language implementation, test, and example blocks are combined into one
  process per language; different languages are isolated from each other.
- Node executes from a temporary file in the project root, so relative imports
  and project `node_modules` resolve normally.
- Python adds the project root to `sys.path` and runs with cwd at the project
  root.
- Child environments are allowlisted. Arbitrary parent secrets are not passed.
- Per-stream output is capped at 1 MiB; truncation is an error.
- Timeouts terminate the process tree (`mam run --timeout <ms>`).
- This is subprocess hardening, not an OS sandbox. Only run trusted modules;
  use OS-level isolation for untrusted code.

## Tests

The tests are embedded in `system.mam` and run automatically on every
`mam run`. A dedicated example audit runs:

```powershell
mam validate system.mam
mam validate modules/contracts.mam
mam run system.mam --inputs "@input.json" --format json
```

## Extending with other languages

The same pattern supports:

- `## TypeScript` with `typescript`/`ts` fences (Node 22.6+ type stripping)
- `## Shell` with `bash`/`sh` fences when bash or sh is installed
- `## PowerShell` with `powershell`/`pwsh` fences
- `## Go` with `go`/`golang` fences
- `## Rust` with `rust`/`rs` fences

For shell, PowerShell, Go, and Rust, input is available in `MAM_INPUTS` (JSON
text) and `MAM_INPUTS_FILE` (path to JSON). Print JSON to stdout or emit
`__MAM_RESULT__` followed by `{"result": ..., "variables": {...}}` to return a
structured result. See `docs/guides/codeblocks.md` for the full contract.
