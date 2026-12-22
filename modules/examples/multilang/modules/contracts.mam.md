---
# MAM Metadata
id: multilang-contracts
name: Multilang Contracts
version: 1.0.0
type: module

author: MAM Team

description: >
  Documents the execution contract shared by the Python and JavaScript code
  blocks in the Multilang Demo system.

license: MIT

runtime: python

tags:
  - example
  - code-blocks
  - contract
---

# Multilang Contracts

The contract is process-oriented: each language section receives JSON input,
runs in its own subprocess, and returns a normalized execution record.

## Purpose

Define the input, result, isolation, failure, and trust-boundary contract used
by the Multilang Demo.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| labels | list | Yes | Labels to normalize and count |
| weight | int | No | Weight applied per label |

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| pythonTotal | int | Yes | Weighted total returned by Python |
| normalizedLabels | list | Yes | Lowercase sorted labels returned by Python |
| labelCount | int | Yes | Label count returned by JavaScript |
| weightedTotal | int | Yes | Weighted total returned by JavaScript |

## Rules

- `## Python` runs with the `python` runtime; `## JavaScript` runs with Node.js.
- Each language section is a separate process; variables never cross runtimes.
- Same-language `## Tests` and `## Examples` blocks are appended in document
  order and run in that language's process.
- Python and Node receive the parsed input object as `INPUTS`.
- Python results come from `result` (or a single new example variable).
- Node results come from `result`, a supported named variable, or
  `module.exports`; functions and symbols are removed from `variables`.
- Non-finite numbers, `BigInt`, functions, and symbols in a result are rejected.
- A nonzero exit, timeout, output overflow, or exception fails `mam run`.

## Runtime Contract

```text
MAM input JSON
    -> separate Python subprocess  -> output.execution (first result)
    -> separate Node subprocess    -> output.executions[1]
    -> normalized output.execution
```

Every execution record contains `language`, `status`, `stdout`, `stderr`,
`result`, `variables`, `durationMs`, and an `error` when status is `error`.

## Hardening

- Child environments are filtered to PATH, standard system variables, and
  language toolchain variables. Arbitrary parent secrets are not inherited.
- Python and Node run with the project root as cwd. Node resolves relative
  imports and project `node_modules` from the project root.
- `mam run --timeout` bounds each subprocess; timeout terminates the process
  tree.
- Each stdout/stderr stream is capped at 1 MiB. Truncation is an error.
- This is subprocess hardening, not a sandbox. Code runs with the user's OS
  permissions and must be trusted.

## Failure Modes

- Missing runtime: `python runtime not found` or `javascript runtime not found`.
- Timeout: `... execution timed out after Nms`.
- Output overflow: `... output exceeded N bytes`.
- Exception or assertion failure: stderr carries the language diagnostic.
- Invalid JavaScript result: a serialization error naming the unsupported value.
- Invalid marker: `invalid result marker: ...`.

## Quick Reference

- Implementation: `cli/src/commands/codeblock-runtime.ts`
- Execution integration: `cli/src/commands/run.ts`
- Guide: `docs/guides/codeblocks.md`
- Example: `modules/examples/multilang/system.mam`
