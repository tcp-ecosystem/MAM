---
# MAM Metadata
id: interop-demo
name: Interop Demo
version: 1.0.0
type: system

author: MAM Team

description: >
  A production-shaped interoperability example that keeps MAM as the system
  description, composes five LIR contract and orchestration modules, and
  delegates two capabilities to ordinary Python and TypeScript files without
  compiling the MAM module into either language.

license: MIT

runtime:
  language: python
  version: ">=3.10"

tags:
  - example
  - lir
  - interoperability
  - python
  - typescript

dependencies:
  - name: interop-contracts
    version: ">=2.0.0"
  - name: interop-runtime-contract
    version: ">=2.0.0"
  - name: interop-adapter-contract
    version: ">=2.0.0"
  - name: interop-policy-contract
    version: ">=2.0.0"
  - name: interop-dispatcher
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

implementations:
  - id: normalize
    language: python
    entry: src/normalize.py
    export: normalize
    description: Trim and lowercase a display name.

  - id: score
    language: typescript
    entry: src/score.ts
    export: score
    inputFrom: normalize
    description: Score the normalized name using the Python result.
---

# Interop Demo

The Interop Demo is the composition root for the `interop` example project. It
shows how a `.mam` system description orchestrates independently authored
Python and TypeScript implementations through the Language Interoperability
Runtime (LIR), without compiling the MAM module into either host language. MAM
remains the single source of truth for identity, inputs, outputs, ordering,
composition, and operational contracts; each implementation remains an ordinary
source file with a single exported entry point.

## Purpose

Normalize a human name with Python, then score the normalized result with
TypeScript. The two implementations exchange JSON through the LIR process
boundary, and the TypeScript step receives both the original system inputs and
the Python result because it declares `inputFrom: normalize`.

The system also composes five documentation-and-reference modules that define
the invocation contract, runtime profiles, adapter behavior, security policy,
and dispatch semantics used by this example. Those modules are offline,
deterministic references: they describe and validate the contract without
spawning processes, reading clocks, touching the network, or mutating the
filesystem. The executable behavior of the demo remains LIR-only and is
declared exclusively by the `implementations` block in this file.

The system answers three operational questions for operators and CI:

1. What does the demo accept and return, and which implementation produces
   each value?
2. How are the Python and TypeScript steps ordered, invoked, and composed?
3. What guarantees, failure codes, and security boundaries apply when the
   composition runs on a host?

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | Yes | Display name to normalize and score |

Input validation is the responsibility of the first implementation. The Python
entry point rejects missing, non-string, empty, and whitespace-only `name`
values with a `ValueError` or `TypeError`; LIR surfaces that failure as a
structured `LIR_INVOKE_FAILED` result. The sample input in `input.json` supplies
`"  Ada Lovelace  "` so the trimming and lowercasing behavior is visible in the
reported values.

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| score | number | Yes | Length-based score produced by TypeScript |
| label | string | Yes | Uppercase display label |
| tokenCount | number | Yes | Number of normalized name tokens |

The final output is the JSON value returned by the last implementation in
document order (`score`). The intermediate `normalize` value is retained in
the per-implementation LIR result list for inspection and is also available as
`upstream` to the composed step.

## Modules

The project composes five module pairs under `modules/`. Each `.mam` file has a
byte-identical `.mam.md` canonical twin. All five modules are version `2.0.0`,
declare Python runtime 3.12 or newer for their reference code, and require only
filesystem read permission.

| Module ID | Name | Type | Capabilities | Focus |
|-----------|------|------|--------------|-------|
| `interop-contracts` | Interop Contracts | `module` | `validate_envelope`, `describe_invocation`, `classify_failure`, `check_contract` | Envelope and conformance checks |
| `interop-runtime-contract` | LIR Runtime Contract | `contract` | `probe_runtime`, `describe_runtime`, `check_capabilities`, `compatibility_report` | Runtime profiles and compatibility |
| `interop-adapter-contract` | LIR Adapter Contract | `contract` | `validate_declaration`, `build_payload`, `parse_result`, `normalize_error` | Declarations, payloads, parsing |
| `interop-policy-contract` | LIR Security Policy Contract | `contract` | `evaluate_policy`, `validate_entry_path`, `filter_environment`, `audit_record` | Policy, paths, env, audit |
| `interop-dispatcher` | Interop Dispatcher Module | `module` | `plan_invocations`, `resolve_upstream`, `evaluate_run`, `render_report` | Planning, evaluation, reports |

The module files are `modules/contracts.mam`,
`modules/runtime-contract.mam`, `modules/adapter-contract.mam`,
`modules/policy-contract.mam`, and `modules/dispatcher.mam`, each with a
byte-identical `.mam.md` twin.

Every module dependency is declared in the frontmatter above with a minimum
version of 2.0.0. The modules coordinate through documented JSON shapes rather
than shared runtime objects:

- `interop-dispatcher` plans declarations in document order, resolves
  `inputFrom` readiness, evaluates results against the envelope contract and
  security policy, and renders reports.
- `interop-contracts` defines the `LirInvocationResult` envelope rules and the
  `LIR_*` failure classification table used by the other modules.
- `interop-runtime-contract` mirrors the Python and Node runtime profiles and
  version constraints checked by the adapters.
- `interop-adapter-contract` mirrors declaration validation, canonical payload
  serialization, and protocol result parsing.
- `interop-policy-contract` mirrors the registry's policy check order, path
  containment rules, environment allowlist, and audit record shape.

## Capabilities

The system-level capability list is descriptive and stable:

### compose

Assemble the two implementation declarations and the five composed contract
and orchestration modules into one system contract. Composition order is the
declaration order of `implementations`; `score` composes with `normalize`
through `inputFrom`.

### inventory

Report the system identity, declared implementations, their languages,
entries, exports, input modes, and the five composed modules with their
capabilities and security focus.

### orchestrate

Run `normalize` with the system inputs, pass `{ inputs, upstream }` to `score`,
fail the run if either required implementation fails, and skip dependents when
an upstream step fails. The runtime produces the `lir` result envelope with
per-implementation outcomes and values.

### validate

Check that declarations are well formed, entries stay inside the project root,
`inputFrom` references an earlier declaration, identities match, runtimes are
available, and result envelopes satisfy the LIR contract.

## Contract and Execution Model

LIR treats MAM as declarative orchestration and each host language as an
isolated process boundary. Nothing is transpiled from the `.mam` file, and no
runtime objects are shared between Python and TypeScript.

### Declaration shape

Each entry in `implementations` supports exactly these fields:

| Field | Required | Meaning |
|-------|----------|---------|
| `id` | Yes | Stable implementation identifier; starts with a letter or digit and contains letters, digits, dots, underscores, or hyphens |
| `language` | Yes | Canonical language (`python`, `javascript`, `typescript`); aliases such as `py`, `python3`, `js`, `node`, and `ts` are accepted on input |
| `entry` | Yes | Project-relative path to the source file; must stay strictly inside the project root |
| `export` | No | Exported callable path; defaults to `main` for Python and `default` for JavaScript and TypeScript |
| `description` | No | Human-readable summary of the capability |
| `inputFrom` | No | Earlier implementation id whose result is supplied as `upstream` |
| `permissions` | No | Requested implementation permissions; must be granted by policy |
| `env` | No | Requested environment variable names; must be allowlisted by policy |
| `timeoutMs` | No | Positive finite per-invocation timeout, clamped to policy bounds |

Unknown declaration keys are rejected because silent typos in fields such as
`permissions`, `env`, or `inputFrom` are dangerous. `entry` cannot be absolute,
cannot contain a NUL byte, cannot equal the project root, and cannot escape the
root after normalization; the runtime also checks resolved real paths for
symlink escapes. `inputFrom` must reference an earlier id in the same list, so
composition is acyclic by construction and forward references are rejected.

### Ordering and composition

Declarations run in document order. The demo declares two steps:

1. `normalize` (`python`, `src/normalize.py`, export `normalize`, no
   `inputFrom`) receives the system inputs object directly:
   `{"name": "  Ada Lovelace  "}`.
2. `score` (`typescript`, `src/score.ts`, export `score`, with `inputFrom`
   set to `normalize`) receives exactly two top-level keys:
   `{"inputs": {...}, "upstream": {...}}`, where `upstream` is the successful
   result value of `normalize`.

The Python function trims, collapses internal whitespace, lowercases the name,
and returns `{name, length, tokens}`. For the sample input this is:

| Field | Value |
|-------|-------|
| `name` | `ada lovelace` |
| `length` | `12` |
| `tokens` | `["ada", "lovelace"]` |

The TypeScript function validates the envelope, requires an upstream object
with a string `name` and a `tokens` array, then computes:

- `score = length * 10 + tokens.length` -> `12 * 10 + 2 = 122`
- `label = uppercase(name) + " (" + length + ")"` -> `"ADA LOVELACE (12)"`
- `tokenCount = tokens.length` -> `2`

The resulting final value is
`{"score": 122, "label": "ADA LOVELACE (12)", "tokenCount": 2}`.

### LIR invocation flow

For each planned step, LIR performs the following sequence before and after
starting a host process:

1. **Plan:** validate all declarations in document order, resolve canonical
   languages, default exports, payload modes, dependencies, timeout metadata,
   permissions, and environment requests. Duplicate ids, malformed fields,
   forward `inputFrom`, and path escapes fail planning with structured
   diagnostics.
2. **Policy preflight:** evaluate the declaration against effective policy in
   deterministic order: allowed language (`LIR_LANGUAGE_NOT_ALLOWED`),
   implementation allowlist (`LIR_IMPLEMENTATION_NOT_ALLOWED`), `process:spawn`
   grant, each requested permission, each requested environment variable name
   (`LIR_PERMISSION_DENIED` for denials), then resolve and clamp the timeout.
3. **Path validation:** confirm the project-relative entry is contained in the
   project root, exists (`LIR_ENTRY_MISSING`), is a regular file
   (`LIR_ENTRY_NOT_FILE`), and does not escape through a symlink
   (`LIR_PATH_ESCAPE`).
4. **Payload construction:** serialize the payload to canonical sorted-key,
   compact UTF-8 JSON on stdin. Direct steps receive the system inputs object;
   composed steps receive `{inputs, upstream}` and require an upstream value.
   Inputs must be strict JSON with finite numbers, string keys, no cycles, and
   safe integer range.
5. **Adapter execution:** select the pinned runtime executable from policy or
   environment override, run in the controlled project-root working directory
   with a filtered environment, enforce timeout and output limits, and capture
   stdout and stderr separately from the structured result.
6. **Protocol parsing:** the adapter emits the result on the last stdout line
   beginning with `__MAM_LIR_RESULT__`; that line is removed from diagnostic
   stdout. Process-level failures (spawn error, timeout, abort, output cap)
   take precedence over protocol parsing so partial output never becomes
   success. Strict JSON parsing rejects duplicate keys, non-finite constants,
   and non-object payloads.
7. **Result normalization:** a success requires `exitCode: 0`, a JSON-compatible
   `value`, and no error. A failure carries a known `LIR_*` code, a non-empty
   message, and optional capped details. A success payload paired with a
   non-zero exit is `LIR_EXIT`; a missing or non-JSON value is
   `LIR_RESULT_INVALID`; an implementation error payload is
   `LIR_INVOKE_FAILED`.
8. **Audit and reporting:** every invocation, including preflight failures,
   produces one auditable record with timestamp, implementation id, language,
   entry, adapter, ok flag, optional failure code, duration, exit code, and
   timeout state; the canonical record JSON is hashed with SHA-256. The run
   reports per-implementation results in document order and exposes the final
   value only when the whole run succeeds.

### Python and TypeScript boundaries

- Python steps execute `src/normalize.py` with export `normalize`. The runtime
  invokes the Python entry through a runner that supplies one positional JSON
  value and captures the returned JSON-compatible value on the protocol line.
- TypeScript steps execute `src/score.ts` with export `score`. Type stripping
  requires Node.js 22.6 or newer; Node 24 enables it by default while Node 22.6
  through 23.5 need `--experimental-strip-types`. TypeScript entries must use
  erasable syntax only; enums, namespaces with runtime values, parameter
  properties, and decorators are unsupported. The `src/score.ts` file uses only
  interfaces and functions, and `package.json` marks the directory as ESM.
- stdout and stderr from either implementation are diagnostics. They never
  replace the structured protocol payload; the last marker line wins and lines
  after it are discarded from cleaned diagnostic stdout.
- The export receives exactly one positional JSON value. Without `inputFrom`
  that value is the system inputs object; with `inputFrom` it is
  `{inputs, upstream}`. The upstream may be JSON `null` when produced by an
  implementation, but it must be supplied for a composed declaration.

## Guarantees

- **Deterministic order:** implementations execute in frontmatter document
  order; the plan step indices are one-based and stable, and the plan hash is
  the SHA-256 of canonical sorted-key JSON for the step list.
- **Acyclic composition:** `inputFrom` only references earlier declarations,
  duplicate ids are rejected, and forward or unknown references fail with
  `LIR_DECLARATION_INVALID`. Cycles are impossible.
- **Strict JSON boundary:** only `null`, booleans, finite numbers, strings,
  lists, and string-keyed objects cross the process boundary. `undefined`,
  functions, symbols, `BigInt`, `NaN`, `Infinity`, cycles, non-string keys, and
  integers outside the IEEE-754 safe integer range are rejected.
- **Canonical payload bytes:** payload text uses sorted object keys and compact
  separators, so identical values produce identical bytes across hosts.
- **Failure propagation:** both implementations are required. A failed step
  fails the run with its error code, dependents are marked skipped with
  `reason: upstream_failed`, and any result supplied for a skipped step is
  recorded as ignored. `finalValue` is non-null only when the whole run
  succeeds.
- **Process failure precedence:** spawn errors, timeouts, aborts, and output
  cap violations override protocol output, so partial or malicious stdout
  cannot become success.
- **Policy before process start:** language, allowlist, permissions,
  environment names, path containment, and limits are checked before any
  subprocess starts. Denials are deterministic and every invocation is
  auditable.
- **Failure classification:** every published `LIR_*` code has a stable
  category, pipeline stage, retryability flag, summary, and operator action;
  unknown codes fall back to `LIR_INVOKE_FAILED` with a diagnostic rather than
  being guessed.
- **Runtime compatibility:** Python 3.10 or newer and Node.js 22.6 or newer are
  the minimum supported host runtimes. The five composed reference modules
  require Python 3.12 or newer for their own code but are pure and offline.
- **Offline reference modules:** the composed modules never spawn processes,
  read clocks, touch the network, or mutate the filesystem; callers supply
  probe observations, results, timestamps, and path metadata.
- **Twins stay synchronized:** `system.mam.md` is a byte-identical copy of this
  file, and every module pair under `modules/` keeps the same invariant.

## Compatibility Window

- **System contract version:** `interop-demo` is version `1.0.0`. The
  frontmatter identity, implementation ids (`normalize`, `score`), languages,
  entries, exports, `inputFrom` composition, and output field names are stable
  for the `1.x` line.
- **Composed modules:** all five dependencies are declared at version 2.0.0 or
  newer and currently describe contract version `2.0.0`. Adding a required field,
  removing a field, narrowing a type, or changing the meaning of an existing
  `LIR_*` code requires a new major version of the affected module.
- **LIR envelope:** contract version `2.0.0` covers base fields
  `implementationId`, `language`, `adapter`, `stdout`, `stderr`, `durationMs`,
  `exitCode`, `timedOut`, `aborted`, `outputTruncated`, and `ok`, plus optional
  `command` when it is a non-empty string.
- **Default exports:** `main` for Python; `default` for JavaScript and
  TypeScript, matching the runtime defaults.
- **Protocol sentinel:** `__MAM_LIR_RESULT__` on its own stdout line; changing
  the sentinel, protocol payload shape, JSON precedence order, or default
  exports requires a new major version of the adapter and contracts modules.
- **Runtime profiles:** Python minimum 3.10; Node minimum 22.6 for JavaScript
  and TypeScript type stripping. Version strings accept `MAJOR.MINOR`,
  `MAJOR.MINOR.PATCH`, an optional leading `v`, and optional pre-release or
  build suffix; comparison uses the numeric release tuple.
- **Policy defaults:** allowed languages are `python`, `javascript`, and
  `typescript`; empty implementation allowlist means all implementations;
  `process:spawn` is granted by default; default timeout is 30000 ms and the
  maximum is 300000 ms; default per-stream output cap is 1048576 bytes.
- **Platform behavior:** path handling normalizes both `/` and `\` separators
  to POSIX form for deterministic cross-platform decisions, while runtime
  real-path checks run on the host filesystem before process start.
- **Breaking changes:** changing status names, error precedence, policy order,
  skip behavior, summary fields, plan hash inputs, or canonical JSON rules
  requires a new major version and updates to the reference modules, their
  twins, tests, and this system together.
- **Deprecations:** deprecated declaration keys or profile fields remain
  accepted for at least one minor release with an explicit diagnostic before
  removal in the next major version.

## Rules

- MAM remains the system description; neither implementation is generated from
  this file and no runtime objects cross the language boundary.
- Only the frontmatter `implementations` block declares executable behavior.
  Documentation prose, tables, command examples, and the Mermaid workflow in
  this file are descriptive and do not execute.
- Both implementations are required; a failure must fail the run. Do not
  silently skip a step, substitute an empty value, or treat diagnostics as a
  result.
- Python receives the system inputs directly. TypeScript receives
  `{inputs, upstream}`, where `upstream` is the Python result.
- `inputFrom` must name an earlier declaration and never the declaration
  itself. Composition order follows the declaration list, not a separate graph.
- Implementations return JSON-compatible values only. Non-JSON values,
  non-finite numbers, unsafe integers, and cycles fail serialization.
- Implementation stdout and stderr are captured separately from the result.
  The result travels on the last protocol marker line and is parsed strictly.
- Exports receive exactly one positional JSON value; defaults are `main` for
  Python and `default` for JavaScript and TypeScript.
- Declaration ids start with a letter or digit and contain only letters,
  digits, dots, underscores, and hyphens. Duplicate ids fail planning.
- Declaration entries are project-relative, contain no NUL byte, are never
  absolute on POSIX or Windows, and stay strictly inside the project root after
  normalization. Entries equal to the project root are path escapes.
- Unknown declaration keys are rejected. `permissions` and `env` accept arrays
  of strings; blank entries are dropped and environment names must match
  `^[A-Za-z_][A-Za-z0-9_]*$`.
- `timeoutMs` must be a positive finite number and is floored to an integer,
  then clamped between 1 ms and the policy maximum.
- Policy is enforced before path resolution and process start: allowed
  language, implementation allowlist, `process:spawn`, requested permissions,
  requested environment names, and timeout resolution, in that deterministic
  order.
- Environment variables not on the safe allowlist are not copied to child
  processes. An explicitly allowlisted sensitive name is still copied because
  policy owns authority, but it is flagged in `sensitiveAllowed` and warnings;
  secrets never appear in diagnostics.
- Audit records are created for preflight failures as well as completed
  invocations, and canonical record JSON is hashed with SHA-256.
- Failure diagnostics use `{field, code, message}` records; the top-level
  `code` repeats the first failure code.
- A subprocess is not a sandbox. Only run implementations you trust, and use
  operating-system or dedicated sandbox isolation for untrusted code.
- TypeScript entries must emit erasable syntax; the adapter does not compile
  enums, namespaces with runtime values, parameter properties, or decorators.
- The five composed reference modules are pure: they must not read clocks,
  environment variables, files, or processes. Callers supply timestamps,
  observations, declarations, and captured output.
- Changing the contract requires updating the Python reference, tests,
  examples, this system, and the byte-identical `.mam.md` twin together.

## Workflow

```mermaid
flowchart TD
    A[System inputs name] --> B[Plan normalize then score]
    B --> C{Declarations valid}
    C -->|no| D[LIR_DECLARATION_INVALID or LIR_PATH_ESCAPE]
    C -->|yes| E[Policy preflight and path containment]
    E --> F{Policy allowed}
    F -->|no| G[LIR_PERMISSION_DENIED or LIR_LANGUAGE_NOT_ALLOWED]
    F -->|yes| H[Serialize inputs as canonical JSON]
    H --> I[Invoke normalize via Python adapter]
    I --> J{normalize ok}
    J -->|no| K[Run fails with invocation code; score skipped]
    J -->|yes| L[Upstream value name length tokens]
    L --> M[Build composed payload inputs plus upstream]
    M --> N[Invoke score via Node adapter with type stripping]
    N --> O{score ok}
    O -->|no| P[Run fails with invocation code]
    O -->|yes| Q[Parse protocol result envelope]
    Q --> R[Report score 122 label ADA LOVELACE 12 tokenCount 2]
    Q --> S[Audit record with SHA-256 hash]
```

The diagram is a view of the contract, not a second source of truth. If the
declarations, implementations, or module contract change, prose, tables, and
diagram change together.

## Failure Modes

| Failure | Code | Operator action |
|---------|------|-----------------|
| Missing Python or Node runtime | `LIR_RUNTIME_MISSING` | Install the required runtime or pass `--python` / `--node`; Node must be 22.6 or newer for TypeScript type stripping |
| Missing adapter probe entry | `LIR_ADAPTER_MISSING` | Ensure the runtime probe reports the adapter needed by a required language or feature |
| Entry file missing | `LIR_ENTRY_MISSING` | Check the `entry` path in frontmatter relative to the project root |
| Entry is not a regular file | `LIR_ENTRY_NOT_FILE` | Point `entry` at a source file, not a directory or special file |
| Malformed declaration or unknown key | `LIR_DECLARATION_INVALID` | Fix frontmatter fields, ids, exports, env names, timeouts, `inputFrom` ordering, or report format |
| Entry or cwd escapes project root | `LIR_PATH_ESCAPE` | Use a project-relative entry inside the root; check symlink targets on the host |
| Unsupported language | `LIR_LANGUAGE_NOT_ALLOWED` | Use `python`, `javascript`, or `typescript`, or the correct language alias |
| Implementation not allowlisted | `LIR_IMPLEMENTATION_NOT_ALLOWED` | Add the implementation id to the policy allowlist or clear the allowlist |
| Policy denial | `LIR_PERMISSION_DENIED` | Grant `process:spawn` and each requested permission or environment variable name |
| Invalid input or payload | `LIR_INPUT_INVALID` | Supply a JSON object with strict JSON values; ensure a composed step has an upstream value |
| Timeout | `LIR_TIMEOUT` | Raise `timeoutMs` or `--timeout`, or optimize the implementation |
| Invocation cancelled | `LIR_ABORTED` | Retry the run or investigate the cancellation source |
| Output cap exceeded | `LIR_OUTPUT_LIMIT` | Reduce noisy output or raise the configured output limit within policy |
| Non-zero exit without success | `LIR_EXIT` | Read stderr diagnostics; success also requires exit code 0 |
| Missing or malformed protocol marker | `LIR_PROTOCOL` | Check the runner emitted valid JSON on the last `__MAM_LIR_RESULT__` line |
| Missing or non-JSON result value | `LIR_RESULT_INVALID` | Return a JSON-compatible value from the export; avoid `undefined`, `NaN`, and unsafe integers |
| Implementation exception | `LIR_INVOKE_FAILED` | Read the error message and capped stack in the JSON result and fix the implementation |
| Upstream step failed | Upstream step code | Fix the upstream failure; `score` is marked skipped with `reason: upstream_failed` and never invoked |

## Security Boundary

LIR starts local subprocesses on behalf of declarations in MAM frontmatter, so
policy and path checks are a containment boundary, not a full sandbox.

- **What LIR controls:** allowed languages; optional implementation allowlist;
  `process:spawn` and requested permissions; requested environment variable
  names; pinned runtime executable with `--python`/`--node` or `MAM_PYTHON`/
  `MAM_NODE` overrides; project-root working directory; project-relative entry
  containment including real-path symlink checks; default and maximum timeouts;
  per-stream output caps; separate stdout/stderr capture; strict protocol
  parsing; and one auditable record per invocation including preflight
  failures.
- **Environment filtering:** child processes receive only allowlisted names
  from the parent environment. The safe default allowlist is `PATH`, `Path`,
  `PATHEXT`, `SYSTEMROOT`, `SystemRoot`, `WINDIR`, `TEMP`, `TMP`, `HOME`,
  `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `LANG`, `LC_ALL`, and `TZ`.
  Explicitly allowlisted sensitive names are copied because policy is the
  authorization point but are flagged in `sensitiveAllowed` and warnings.
- **What LIR does not do:** it does not sandbox the operating system, restrict
  network or filesystem access beyond launch configuration, emulate containers,
  or make untrusted code safe. Any process started by LIR runs with the
  invoking user's authority.
- **Operator responsibility:** declare and run only trusted implementations,
  review `entry` and `export` changes like code changes, keep allowlists as
  narrow as practical, and use OS-level isolation, containers, or a dedicated
  sandbox for untrusted code.
- **Failure disclosure:** diagnostics and error details are capped (messages
  up to 2000 characters, stacks up to 8000 characters) and never include
  copied secret values; environment names that were skipped are reported
  without their contents.

## Quick Reference

Run all commands from `modules/examples/interop`. If the `mam` CLI is not on
`PATH`, substitute `node ../../../cli/dist/index.js` for `mam`.

| Task | Command | Expected result |
|------|---------|-----------------|
| Probe host runtimes | `mam lir probe` | Python and Node availability; Node reports TypeScript support |
| List implementations | `mam lir list system.mam` | `normalize` and `score` in document order |
| Validate this system | `mam validate system.mam` | Zero errors, warnings, and infos |
| Validate the project | `mam validate` | `Project valid: 6 modules` |
| Invoke the Python step | `mam lir invoke system.mam normalize --input "@input.json" --format json` | Normalized name, length 12, tokens `["ada", "lovelace"]` |
| Run the full composition | `mam run system.mam --inputs "@input.json" --format json` | `lir.ok: true`; final score 122, label `ADA LOVELACE (12)`, tokenCount 2 |
| Run Python tests | `python -m unittest discover -s tests -p "test_*.py"` | Three normalize tests pass |
| Run TypeScript tests | `node --test tests/score.test.mjs` | Two score tests pass |

Direct `mam lir invoke score` needs the upstream envelope, so it is mainly
useful for inspecting payload errors; `mam run` performs the full composition.
The `@input.json` form reads JSON from a file, which avoids shell quoting
problems on Windows.

## Related Modules

- [Interop Contracts](./modules/contracts.mam) - envelope validation,
  declaration description, failure classification, and conformance checks.
- [LIR Runtime Contract](./modules/runtime-contract.mam) - runtime profiles,
  deterministic probe normalization, capability checks, and compatibility
  reports.
- [LIR Adapter Contract](./modules/adapter-contract.mam) - declaration
  validation, canonical payloads, protocol parsing, runtime precedence, and
  error normalization.
- [LIR Security Policy Contract](./modules/policy-contract.mam) - policy
  evaluation, path containment, environment filtering, and audit records.
- [Interop Dispatcher Module](./modules/dispatcher.mam) - invocation planning,
  upstream resolution, run evaluation, and deterministic reports.
- [Interop Demo README](./README.md) - project layout, commands, expected
  result, tests, quality gates, and troubleshooting.
- [MAM Examples](../README.md) - sibling example systems and conventions.

## References

- [Interop README](./README.md)
- [Interop system twin](./system.mam.md)
- [Normalize implementation](./src/normalize.py)
- [Score implementation](./src/score.ts)
- [Normalize tests](./tests/test_normalize.py)
- [Score tests](./tests/score.test.mjs)
- [Sample input](./input.json)
- [Project manifest](./mam.toml)
- [MAM specification](../../../spec/SPEC.md)
- [MAM LIR plan](../../../plan-doc/Mam-LIR.md)
- [Repository README](../../../README.md)
- [Python adapter](../../../runtime/src/lir/adapters/python.ts)
- [Node adapter](../../../runtime/src/lir/adapters/node.ts)
- [Shared adapter helpers](../../../runtime/src/lir/adapters/shared.ts)
- [LIR registry and policy](../../../runtime/src/lir/registry.ts)
- [Environment filtering](../../../runtime/src/lir/env.ts)
- [LIR types and defaults](../../../runtime/src/lir/types.ts)
- [Manifest parser](../../../runtime/src/lir/manifest.ts)
