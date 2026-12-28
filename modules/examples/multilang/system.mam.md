---
# MAM Metadata
id: multilang-demo
name: Multilang Demo
version: 1.0.0
type: system

author: MAM Team

description: >
  Runs Python and JavaScript code blocks embedded in one MAM system in
  separate native subprocesses, returning normalized results under a shared
  execution report governed by reusable multilang contract modules.

license: MIT

runtime:
  language: python
  version: ">=3.10"

tags:
  - example
  - code-blocks
  - python
  - javascript
  - multilang

dependencies:
  - name: multilang-contracts
    version: ">=2.0.0"
  - name: multilang-runtime-matrix
    version: ">=2.0.0"
  - name: multilang-codeblock-contract
    version: ">=2.0.0"
  - name: multilang-sandbox-policy
    version: ">=2.0.0"
  - name: multilang-result-validator
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Multilang Demo

This system is the reference example for native code-block execution in MAM.
Python and JavaScript source lives directly inside this `.mam` document, and
`mam run` executes each language section in its own native subprocess instead
of translating or emulating one runtime inside the other.

## Purpose

Normalize a list of labels and compute a weighted total in Python, then
compute the same aggregation independently in JavaScript. The two runtimes
never share variables or process state. Each receives the parsed input object
as `INPUTS`, and the run returns one normalized execution block per language
plus an `output.executions` list in fixed adapter order.

The system is intentionally small enough to audit in one sitting, while the
companion modules under `modules/` turn the execution rules into deterministic
reference functions. Together they demonstrate:

- Native Python `## Python` code blocks with shared implementation, test, and
  example phases in one interpreter process.
- Native JavaScript `## JavaScript` code blocks using Node.js ESM with the
  same phase ordering and isolated process boundary.
- Machine-readable execution records for `--format json` consumers and CI.
- Contract, runtime-matrix, parsing, hardening, and result-validation modules
  that describe and check the behavior without spawning nested subprocesses.

The document is data plus code. Headings such as `Purpose`, `Runtime Matrix`,
`Hardening Policy`, and `Result Validation` are prose sections; only matching
fences under executable language headings or under `Tests` and `Examples`
run. Fences such as `mermaid`, `json`, `yaml`, and `text` are presentation or
data blocks and are never executed by `mam run`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| labels | list | Yes | Labels to normalize and count |
| weight | int | No | Weight applied per label (default: 1) |

The sample input file `input.json` supplies
`{"labels":["Bug","docs"],"weight":4}`. Both runtimes receive the parsed JSON
object through `INPUTS`; Node.js also exposes the `inputs` alias. Python
trims and lowercases labels for a sorted result, while JavaScript trims and
uppercases labels for a count-and-total summary. Empty or whitespace-only
labels are filtered out by both implementations.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| pythonTotal | int | Yes | Weighted total produced by Python |
| normalizedLabels | list | Yes | Lowercase, sorted labels produced by Python |
| labels | list | Yes | Uppercase labels produced by JavaScript |
| labelCount | int | Yes | Number of labels produced by JavaScript |
| weightedTotal | int | Yes | Weighted total produced by JavaScript |

Python writes `result` with `pythonTotal` and `normalizedLabels`; JavaScript
writes `result` with `labels`, `labelCount`, and `weightedTotal`, and logs a
single summary line to stdout. The run report places the Python record in
`output.execution` because it is the first adapter in execution order, and
both records in `output.executions` as Python followed by JavaScript.

## Modules

The project composes five pure reference modules that make the execution
model explicit and testable. Each module has a byte-identical `.mam.md`
canonical twin beside its `.mam` source.

| Module ID | Name | Type | Capabilities | Focus |
|-----------|------|------|--------------|-------|
| `multilang-contracts` | Multilang Contracts | module | `validate_envelope`, `describe_invocation`, `classify_failure`, `check_contract` | Marker, phase, record, and output contracts |
| `multilang-runtime-matrix` | Runtime Matrix Module | module | `probe_languages`, `describe_languages`, `select_runtime`, `compatibility_report` | Aliases, overrides, versions, compatibility |
| `multilang-codeblock-contract` | Code Block Execution Contract | contract | `validate_block`, `build_process_plan`, `parse_result`, `normalize_error` | Block validation, process plans, parsing |
| `multilang-sandbox-policy` | Code Block Hardening Policy | contract | `evaluate_policy`, `filter_environment`, `check_limits`, `audit_execution` | Environment, cwd, limits, audit |
| `multilang-result-validator` | Execution Result Validator Module | module | `validate_result`, `check_serializable`, `summarize_executions`, `report_failures` | Record validation and summaries |

These modules do not execute this system. They are the reusable contract
family that documents and checks the runtime behavior: runtime metadata and
selection live in `runtime-matrix.mam`, block planning and output parsing in
`codeblock-contract.mam`, record and envelope validation in `contracts.mam`,
hardening bounds in `sandbox-policy.mam`, and result aggregation and failure
reporting in `result-validator.mam`. All five are offline and deterministic,
so they can be exercised in unit tests and CI without launching Python or
Node.js subprocesses.

## Runtime Matrix

Every executable code-block language has fixed section aliases, fence
aliases, an override variable, and a minimum runtime requirement. The current
demo uses only the Python and JavaScript rows; the remaining rows describe
the full matrix supported by the reference modules.

| Language | Sections and fences | Required runtime | Override | Input transport |
|----------|---------------------|------------------|----------|-----------------|
| Python | `Python`/`PY`; `python`/`py` | Python 3.10+ | `MAM_PYTHON` | Parsed object as `INPUTS` |
| JavaScript | `JavaScript`/`JS`; `javascript`/`js` | Node.js 18+ | `MAM_NODE` | Parsed object as `INPUTS` and `inputs` |
| TypeScript | `TypeScript`/`TS`; `typescript`/`ts` | Node.js 22.6+ | `MAM_NODE` | Parsed object as `INPUTS` and `inputs` |
| Shell | `Shell`/`Bash`/`SH`; `shell`/`bash`/`sh` | `bash` or `sh` | `MAM_BASH`, then `MAM_SH` | `MAM_INPUTS` JSON and `MAM_INPUTS_FILE` |
| PowerShell | `PowerShell`/`Pwsh`/`PS1`; `powershell`/`pwsh`/`ps1` | `pwsh` or Windows PowerShell | `MAM_POWERSHELL` | `MAM_INPUTS` JSON and `MAM_INPUTS_FILE` |
| Go | `Go`/`Golang`; `go`/`golang` | `go` | `MAM_GO` | `MAM_INPUTS` JSON and `MAM_INPUTS_FILE` |
| Rust | `Rust`/`RS`; `rust`/`rs` | `rustc` | `MAM_RUSTC` | `MAM_INPUTS` JSON and `MAM_INPUTS_FILE` |

Adapter order is fixed regardless of section order in the document: Python,
JavaScript or TypeScript (shared Node family), Shell, PowerShell, Go, then
Rust. Python tries `python` then `py` on Windows and `python3` then `python`
elsewhere. Node.js default candidate is `node`. TypeScript requires Node
22.6+; Node 22.6 through 23.x uses `--experimental-strip-types`, while Node
24+ strips types by default. A non-empty `MAM_*` override is the sole
candidate and is not mixed with PATH fallbacks; an empty or whitespace-only
override is ignored. Shell additionally probes common Git Bash locations on
Windows, and PowerShell runs with `-NoProfile` and `-NonInteractive` plus
`-ExecutionPolicy Bypass` on Windows.

Data and presentation fences such as `json`, `yaml`, `mermaid`, `text`, and
`diff` are never mapped to a runtime, even when they appear under an
executable section heading. A language family is required only when it has
at least one valid implementation block; `Tests` and `Examples` blocks for a
language without an implementation are skipped with a diagnostic.

## Code-Block Execution Contract

Collection follows one deterministic rule set, mirrored by
`multilang-codeblock-contract` and `multilang-contracts`:

1. Blocks under an executable implementation section run only when the fence
   language matches that section's adapter family. Data fences and mismatched
   fences are ignored with informational or warning diagnostics.
2. Same-language blocks under `## Tests` and `## Examples` attach to the same
   implementation group. Phase order is always implementation, tests, then
   examples, and document order is preserved inside each phase.
3. Different language families run in separate subprocesses. Variables,
   modules, and globals never cross a runtime boundary.
4. Python and Node-family runtimes receive the parsed input object as
   `INPUTS` at the start of the generated script. Node also receives
   `inputs = INPUTS`. The input JSON is serialized deterministically before
   launch.
5. Python blocks are compiled and executed one block at a time in a shared
   module namespace. The temporary script runs with the project root on
   `sys.path` and with the working directory at the project root. New
   non-callable JSON-compatible variables created during the Examples phase
   are collected; the result is taken from `result`, `output`, `findings`,
   `response`, `report`, or `verdict` when present, otherwise from a single
   collected example variable.
6. Node.js blocks are concatenated into a temporary `.mjs` file in the
   project root (or `.ts` for TypeScript) so relative imports and project
   `node_modules` resolve normally. ESM `import`/`export` and CommonJS
   `require`/`module.exports` are both supported, and `__dirname` and
   `__filename` point into the project root.
7. Python and Node wrappers emit one `__MAM_RESULT__` marker line containing
   `{"result": ..., "variables": ...}`. The last stdout line beginning with
   `__MAM_RESULT__` is parsed as JSON, rejected if malformed or non-object,
   and removed from captured stdout. Shell, PowerShell, Go, and Rust use auto
   mode: a marker line wins, otherwise plain JSON stdout becomes the result
   and non-JSON stdout is preserved as logs.
8. Results and variables must be pure JSON values. Functions, symbols,
   BigInts, cycles, non-string object keys, and non-finite numbers are
   rejected or omitted according to the runtime collector rules; any fatal
   serialization error fails the run.
9. A failing assertion or exception, nonzero exit code, timeout, output
   overflow, prepare failure, or missing runtime makes the execution fail and
   adds an error to top-level `errors`, failing the whole run.
10. `output.execution` equals the first execution record, and
    `output.executions` contains every record in adapter order. `stdout` and
    `stderr` remain separate trimmed streams; empty streams and empty
    variables are normalized to null in contract form.

The Python and JavaScript sections below rely on these rules. Their
implementation blocks define pure functions, their `Tests` blocks assert the
functions without touching the example result, and their `Examples` blocks
set `result` from `INPUTS`. Because tests run before examples in the same
process, a failing assertion stops the process before `result` is produced.

## Hardening Policy

`mam run` hardens subprocess execution but is **not an operating-system
sandbox**. The hardening policy implemented by `multilang-sandbox-policy` and
the code-block runtime is:

- Child processes start from a fixed executable and argument array with the
  working directory set to the project root (the nearest directory containing
  `mam.toml`, or the module directory when no manifest exists).
- Child environments are filtered to an allowlist of standard system
  variables (`PATH`, home, temp, locale, and Windows shell locations) plus
  toolchain variables for Go, Rust, C/C++, pkg-config, virtual environments,
  and standard Windows process variables. Arbitrary parent secrets, proxies,
  and `MAM_*` overrides are not inherited.
- The policy injects `MAM_INPUTS` as compact JSON (default `{}`),
  `PYTHONIOENCODING=utf-8`, and `PYTHONUTF8=1`. `MAM_INPUTS_FILE` is injected
  only for Shell, PowerShell, Go, and Rust when an input file path is
  supplied. Names in `extra_allow` must match `[A-Za-z_][A-Za-z0-9_]*`.
- Timeout bounds are integer milliseconds from 1 to 300000, with a default of
  30000. When the timeout expires, the whole process tree is terminated. For
  Rust, compilation and execution share one timeout budget.
- Each of stdout and stderr is capped independently at 1 MiB (1048576 bytes)
  by default. Reaching the boundary exactly is allowed; exceeding it is an
  error, never silent truncation. A truncation flag always fails the run.
- Metadata comments `@mam:exec`, `@mam:timeout`, `@mam:memory`,
  `@mam:requires`, and `@mam:env` are reserved specification syntax but are
  not enforced by the current executor. Policy evaluation emits a warning
  when it detects them; use `--timeout` and the built-in caps for active
  controls.
- Audit records are deterministic and redacted: they include executable
  command names, argument counts, cwd, limits, stream sizes, durations, and
  environment key lists, but never raw argument text, environment values, or
  clock timestamps.

Executed code runs with the OS user's permissions and can read and write
files, access the network, and spawn processes. Only run trusted `.mam`
modules. Untrusted code requires OS-level isolation such as a container, VM,
or restricted account.

## Result Validation

`multilang-result-validator` and `multilang-contracts` define the result
domain and record shape checked by consumers:

- Strict JSON values are null, booleans, finite numbers, strings, arrays, and
  objects with string keys. NaN, positive and negative Infinity, BigInt and
  Symbol markers, functions, callables, cycles, non-string keys, unsupported
  types such as sets or bytes, and nesting deeper than 64 levels are rejected
  with structured issue codes.
- A normalized execution record contains `language`, `status`, `stdout`,
  `stderr`, `result`, `variables`, `durationMs`, `error`, and
  `outputTruncated`. Language aliases normalize to canonical names; streams
  trim whitespace and empty strings become null; integral durations
  normalize to integers.
- `status` must be `ok` or `error`. A successful record must not carry a
  non-empty error; an error record must carry one. `outputTruncated` must be
  a boolean, and `true` requires status `error`.
- Historical record fields are additive: unknown extra fields are tolerated
  and listed in `unknownFields` rather than copied into the normalized
  record. Shared non-cyclic references are allowed.
- Aggregate summaries distinguish structural validity from runtime success:
  `valid` means every record satisfies the contract, while `allOk` requires
  at least one record, every record structurally valid, and every status
  equal to `ok`.
- Failure reporting maps runtime and contract failures onto one taxonomy:
  missing runtime, timeout, output overflow, invalid result marker,
  serialization error, compile error, assertion failure, language exception,
  nonzero exit, spawn failure, runtime incompatibility, preparation failure,
  contract violation, and unknown. Only timeout, missing runtime, spawn
  failure, and runtime incompatibility are retryable by default; every
  classified failure is fatal for the current run.

For the sample input, the expected Python result is
`{"pythonTotal": 8, "normalizedLabels": ["bug", "docs"]}`. The expected
JavaScript result is
`{"labels": ["BUG", "DOCS"], "labelCount": 2, "weightedTotal": 8}`, with
stdout `javascript summary: {"labels":["BUG","DOCS"],"labelCount":2,"weightedTotal":8}`.
Both records have status `ok`, and top-level `errors` is empty.

## Rules

- Python and JavaScript run in separate native subprocesses and never share
  variables, modules, or interpreter state.
- Each runtime receives `INPUTS` as a parsed JSON object; Node.js also
  receives the `inputs` alias.
- Same-language implementation, test, and example blocks combine into one
  process in implementation, tests, examples order.
- `## Tests` blocks run before `## Examples` blocks; any failing assertion or
  runtime exception fails the whole `mam run`.
- The Python implementation keeps the exact pure functions `weighted_total`
  and `normalized_labels`; the JavaScript implementation keeps the exact pure
  function `summarize`.
- The Python `## Examples` block assigns `result` with keys `pythonTotal` and
  `normalizedLabels`; the JavaScript `## Examples` block assigns `result`
  with keys `labels`, `labelCount`, and `weightedTotal` and logs one summary
  line.
- Results and variables are JSON values; functions, symbols, BigInt, NaN,
  Infinity, cycles, and non-string object keys are rejected or omitted.
- Execution records are emitted in fixed adapter order, and
  `output.execution` always equals the first record in `output.executions`.
- Data and presentation fences are never executed by `mam run`; only
  matching executable fences under language or phase sections are collected.
- Code blocks are trusted module code. `mam run` applies filtered
  environments, process-tree timeouts, and per-stream output caps, but it is
  not an OS sandbox.
- Metadata comments are reserved syntax and are not enforced limits; use CLI
  and policy controls instead.
- All reference module functions are offline, deterministic, and free of
  clock or randomness; repeated calls with equal inputs return equal values.

## Workflow

```mermaid
flowchart TD
    Input[input.json labels and weight] --> PythonImpl[Python implementation blocks]
    PythonImpl --> PythonTests[Python tests phase]
    PythonTests --> PythonExamples[Python examples phase sets result]
    PythonExamples --> PythonProc[Python subprocess INPUTS and marker output]
    Input --> JSImpl[JavaScript implementation blocks]
    JSImpl --> JSTests[JavaScript tests phase]
    JSTests --> JSExamples[JavaScript examples phase sets result and logs summary]
    JSExamples --> JSProc[Node.js subprocess INPUTS and marker output]
    PythonProc --> Report[output.execution and output.executions]
    JSProc --> Report
    Report --> Validation[contracts and result-validator checks]
    Validation --> Outcome{all records ok}
    Outcome -->|yes| Success[success true and errors empty]
    Outcome -->|no| Failure[errors populated and run fails]
```

The diagram is descriptive only. The only executable code blocks in this
document are the Python and JavaScript implementation, test, and example
blocks collected under the headings below.

## Python

The Python implementation defines two pure functions. `weighted_total`
reads `labels` and `weight` from a payload mapping and returns the count of
labels times the integer weight, defaulting missing or falsy weights to 1.
`normalized_labels` strips, lowercases, sorts, and filters labels without
mutating the input. Neither function reads files, prints, or performs I/O.

```python
def weighted_total(payload):
    labels = payload.get("labels") or []
    weight = int(payload.get("weight") or 1)
    return len(labels) * weight


def normalized_labels(payload):
    labels = payload.get("labels") or []
    return sorted(
        str(label).strip().lower()
        for label in labels
        if str(label).strip()
    )
```

## JavaScript

The JavaScript implementation defines one pure function. `summarize`
accepts a payload, maps labels to trimmed uppercase strings, filters empty
values, and returns the labels, their count, and the count multiplied by the
numeric weight, defaulting missing or nullish weights to 1. It does not
mutate the payload or perform I/O.

```javascript
function summarize(payload) {
  const labels = Array.isArray(payload.labels)
    ? payload.labels
        .map((label) => String(label).trim().toUpperCase())
        .filter(Boolean)
    : [];
  const weight = Number(payload.weight ?? 1);
  return {
    labels,
    labelCount: labels.length,
    weightedTotal: labels.length * weight,
  };
}
```

## Tests

The tests are embedded in this document and run automatically on every
`mam run`. Python tests execute in the Python process after the implementation
and before the Python examples. JavaScript tests execute in the Node.js
process after the implementation and before the JavaScript examples. Tests
assert behavior only and never assign `result` or log to stdout.

### Python Tests

```python
assert weighted_total({"labels": ["bug", "docs"], "weight": 3}) == 6
assert normalized_labels({"labels": ["Docs", " bug "]}) == ["bug", "docs"]
assert weighted_total({"labels": ["alpha"]}) == 1
assert weighted_total({"labels": [], "weight": 9}) == 0
assert normalized_labels({"labels": []}) == []
assert normalized_labels({"labels": [" B ", "", "a", "A"]}) == ["a", "a", "b"]
```

### JavaScript Tests

```javascript
import assert from "node:assert";

const sample = summarize({ labels: ["bug", "docs"], weight: 3 });
assert.equal(sample.labelCount, 2);
assert.deepEqual(sample.labels, ["BUG", "DOCS"]);
assert.equal(sample.weightedTotal, 6);
const empty = summarize({ labels: [], weight: 5 });
assert.equal(empty.labelCount, 0);
assert.equal(empty.weightedTotal, 0);
const defaults = summarize({ labels: ["solo"] });
assert.deepEqual(defaults.labels, ["SOLO"]);
assert.equal(defaults.weightedTotal, 1);
const trimmed = summarize({ labels: [" a ", "", "B"], weight: 2 });
assert.deepEqual(trimmed.labels, ["A", "B"]);
assert.equal(trimmed.weightedTotal, 4);
```

## Examples

### Python Example

```python
result = {
    "pythonTotal": weighted_total(INPUTS),
    "normalizedLabels": normalized_labels(INPUTS),
}
```

### JavaScript Example

```javascript
const result = summarize(INPUTS);
console.log("javascript summary:", JSON.stringify(result));
```

With `input.json` containing two labels and weight 4, Python computes a
weighted total of 8 and reports the sorted lowercase labels `bug` and `docs`.
JavaScript computes the same total independently, reports the uppercase
labels `BUG` and `DOCS` with a label count of 2, and prints the single summary
line shown in the Result Validation section.

## Conformance

- [x] Frontmatter preserves id `multilang-demo`, name `Multilang Demo`,
  version `1.0.0`, type `system`, author `MAM Team`, license `MIT`, runtime
  `python >=3.10`, and tags `example`/`code-blocks`/`python`/`javascript`/
  `multilang`; description stays within 500 characters.
- [x] The document declares the five composed multilang module dependencies
  and the capabilities `compose`, `inventory`, `orchestrate`, and `validate`.
- [x] Python implementation keeps exact `weighted_total` and
  `normalized_labels` functions; JavaScript implementation keeps exact
  `summarize`; both read `INPUTS` and avoid I/O.
- [x] Python and JavaScript tests run before examples in their own language
  processes, assert representative and edge cases, and do not alter results.
- [x] Python example assigns `result` with `pythonTotal` and
  `normalizedLabels`; JavaScript example assigns `result` with `labels`,
  `labelCount`, and `weightedTotal` and logs one console summary.
- [x] Python and JavaScript run in separate native subprocesses; no variables
  cross the runtime boundary.
- [x] Sample input produces Python result
  `{"pythonTotal": 8, "normalizedLabels": ["bug", "docs"]}` and JavaScript
  result `{"labels": ["BUG", "DOCS"], "labelCount": 2, "weightedTotal": 8}`
  with matching stdout summary.
- [x] `output.execution` equals the first record in `output.executions`;
  top-level `success` is true and `errors` is empty on the documented input.
- [x] Runtime matrix, execution contract, hardening policy, and result
  validation sections match the five companion modules and `mam run`
  behavior, including the non-sandbox trust boundary.
- [x] Data fences such as `mermaid` are not executed, and no additional code
  blocks change the documented results.

## Failure Modes

| Condition | Symptom | Category / code | Remedy |
|-----------|---------|-----------------|--------|
| Python or Node.js not installed or not on PATH | Spawn fails before code runs | `missing_runtime` / `RUNTIME_NOT_FOUND` | Install the runtime or set `MAM_PYTHON` / `MAM_NODE` to an executable |
| Node.js below version 18 for JavaScript | Runtime rejected during selection | `runtime_incompatible` / `RUNTIME_VERSION_INCOMPATIBLE` | Install Node.js 18+ or point `MAM_NODE` at a supported build |
| TypeScript block on Node.js below 22.6 | Preparation fails with type-stripping error | `runtime_incompatible` / `TYPESCRIPT_UNSUPPORTED` | Use Node.js 22.6+ or rewrite the section as JavaScript |
| Test assertion fails | Process exits nonzero with traceback or AssertionError | `assertion_failure` / `ASSERTION_FAILURE` | Fix the implementation or the test expectation |
| Uncaught Python exception or Node.js TypeError | Nonzero exit with stack trace | `language_exception` / `LANGUAGE_EXCEPTION` | Read stderr and correct the code |
| Execution exceeds timeout | Process tree is terminated; timeout error recorded | `timeout` / `TIMEOUT` | Optimize the code or raise `--timeout` within the 300000 ms maximum |
| stdout or stderr exceeds 1 MiB | Execution fails with output overflow; no silent truncation | `output_overflow` / `OUTPUT_OVERFLOW` | Remove verbose logging or cap output before printing |
| Marker line malformed or not a JSON object | Parse fails with invalid marker diagnostic | `invalid_result_marker` / `INVALID_RESULT_MARKER` | Use the wrapper marker; avoid conflicting marker lines |
| Result has NaN, Infinity, BigInt, Symbol, or function | Serialization error fails the run | `serialization_error` / `SERIALIZATION_ERROR` | Return finite JSON; convert special values |
| Go or Rust compilation fails | Compiler diagnostics captured in stderr | `compile_error` / `COMPILE_ERROR` | Fix package/main declarations or compile errors in the concatenated source |
| Non-zero process exit without a more specific error | Exit code recorded on execution | `nonzero_exit` / `NONZERO_EXIT` | Inspect stderr and exit code; check tests and runtime flags |
| Missing executable in override or PATH candidate list | Selection reports tried candidates | `missing_runtime` / `RUNTIME_NOT_FOUND` | Correct the override path or install a standard candidate |
| Metadata comment expected to set a limit | No per-block limit takes effect | warning `METADATA_COMMENT_NOT_ENFORCED` | Use `--timeout` and the built-in 1 MiB per-stream cap |
| Malformed execution record reaches validator | Structured validation diagnostics returned | `contract_violation` / `CONTRACT_VIOLATION` | Fix `language`, `status`, `durationMs`, and `error` |

## Quick Reference

| Task | Command or function |
|------|---------------------|
| Validate this system module | `mam validate system.mam` |
| Validate the whole project | `mam validate` |
| Run with JSON report and sample input | `mam run system.mam --inputs "@input.json" --format json` |
| Inspect the execution plan without running | `mam run system.mam --dry-run` |
| Probe Python and Node.js availability | `mam lir probe` |
| Override runtime executables | Set `MAM_PYTHON` and/or `MAM_NODE` |
| Python weighted total | `weighted_total(INPUTS)` |
| Python normalized labels | `normalized_labels(INPUTS)` |
| JavaScript summary | `summarize(INPUTS)` |
| Runtime input object | `INPUTS` (Node.js also `inputs`) |
| Marker protocol | `__MAM_RESULT__` followed by `{"result": ..., "variables": ...}` |
| Output cap and timeout | 1 MiB per stream; default 30000 ms, maximum 300000 ms |
| Adapter order | Python, JavaScript/TypeScript, Shell, PowerShell, Go, Rust |

## Related Modules

- [Multilang Contracts](./modules/contracts.mam) is the authoritative
  execution agreement for markers, phases, isolation, execution records, and
  output shape checks.
- [Runtime Matrix Module](./modules/runtime-matrix.mam) defines supported
  languages, aliases, override precedence, candidates, and version thresholds.
- [Code Block Execution Contract](./modules/codeblock-contract.mam) validates
  blocks, builds deterministic process plans, parses output, and normalizes
  errors.
- [Code Block Hardening Policy](./modules/sandbox-policy.mam) defines the
  environment allowlist, project-root rule, limit bounds, trust boundary, and
  redacted audit records.
- [Execution Result Validator Module](./modules/result-validator.mam)
  validates and summarizes execution records, checks serializability, and
  reports classified failures.
- [Multilang README](./README.md) documents layout, commands, expected output,
  troubleshooting, and quality gates for this project.
- [Examples Index](../README.md) lists all worked example systems and types.

## References

- [MAM Specification](../../../spec/SPEC.md)
- [Code Blocks Guide](../../../docs/guides/codeblocks.md)
- [Repository README](../../../README.md)
- [Examples Index](../README.md)
- [Multilang README](./README.md)
- [Multilang Demo System](./system.mam)
- [Multilang Contracts](./modules/contracts.mam)
- [Runtime Matrix Module](./modules/runtime-matrix.mam)
- [Code Block Execution Contract](./modules/codeblock-contract.mam)
- [Code Block Hardening Policy](./modules/sandbox-policy.mam)
- [Execution Result Validator Module](./modules/result-validator.mam)
- [Code Block Runtime Implementation](../../../cli/src/commands/codeblock-runtime.ts)
