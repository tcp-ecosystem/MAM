# Interop Demo

A complete mixed-language MAM system. MAM describes the system contract,
identity, ordering, and composition in `system.mam`; ordinary Python and
TypeScript source files implement its two capabilities through the Language
Interoperability Runtime (LIR). Five companion modules under `modules/` define
and validate the runtime, adapter, policy, envelope, and dispatch contracts
that make the example production-shaped.

For the sample input `{"name": "  Ada Lovelace  "}`, Python normalizes the name
to `ada lovelace` (length `12`, tokens `["ada", "lovelace"]`) and TypeScript
scores the normalized result as `score: 122`, `label: "ADA LOVELACE (12)"`, and
`tokenCount: 2`.

## Layout

```text
interop/
├── system.mam                     # system contract + implementation declarations
├── system.mam.md                  # byte-identical canonical twin of system.mam
├── mam.toml                       # project manifest (entry, modules, build targets)
├── input.json                     # sample system inputs
├── package.json                   # ESM marker for the TypeScript implementation
├── README.md                      # this document
├── modules/
│   ├── contracts.mam              # invocation envelope and conformance contract
│   ├── contracts.mam.md           # byte-identical canonical twin
│   ├── runtime-contract.mam       # Python and Node runtime profiles and probes
│   ├── runtime-contract.mam.md    # byte-identical canonical twin
│   ├── adapter-contract.mam       # declaration, payload, protocol, error contract
│   ├── adapter-contract.mam.md    # byte-identical canonical twin
│   ├── policy-contract.mam        # policy, paths, environment, audit contract
│   ├── policy-contract.mam.md     # byte-identical canonical twin
│   ├── dispatcher.mam             # planning, evaluation, and report reference
│   └── dispatcher.mam.md          # byte-identical canonical twin
├── src/
│   ├── normalize.py               # Python capability: trim, lowercase, tokenize
│   └── score.ts                   # TypeScript capability: score upstream result
└── tests/
    ├── test_normalize.py          # Python unit tests (unittest)
    └── score.test.mjs             # TypeScript unit tests (node:test)
```

Every `.mam` file has a byte-identical `.mam.md` twin. `mam.toml` sets
`system.mam` as the build entry and includes `system.mam`, `modules/**/*.mam`,
and `modules/**/*.mam.md` in the project; validation therefore covers all six
MAM files.

## Modules

All five composed modules are version `2.0.0`, declare `type: module` or
`type: contract`, require Python `>=3.12` for their own reference code, and
declare only `filesystem: read`. They are deterministic offline references:
none spawns processes, reads clocks, touches the network, or mutates the
filesystem. The demo system declares runtime `>=3.10` and composes these
modules through the `dependencies` block in `system.mam`.

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `modules/contracts.mam` | `interop-contracts` | Interop Contracts | `module` | `validate_envelope`, `describe_invocation`, `classify_failure`, `check_contract` | Envelope validation, declaration description, failure classification, end-to-end conformance checks |
| `modules/runtime-contract.mam` | `interop-runtime-contract` | LIR Runtime Contract | `contract` | `probe_runtime`, `describe_runtime`, `check_capabilities`, `compatibility_report` | Python and Node runtime profiles, deterministic probe normalization, capability checks, version compatibility |
| `modules/adapter-contract.mam` | `interop-adapter-contract` | LIR Adapter Contract | `contract` | `validate_declaration`, `build_payload`, `parse_result`, `normalize_error` | Declaration validation, canonical JSON payloads, protocol result parsing, error normalization |
| `modules/policy-contract.mam` | `interop-policy-contract` | LIR Security Policy Contract | `contract` | `evaluate_policy`, `validate_entry_path`, `filter_environment`, `audit_record` | Policy evaluation, path containment, environment filtering, auditable invocation records |
| `modules/dispatcher.mam` | `interop-dispatcher` | Interop Dispatcher Module | `module` | `plan_invocations`, `resolve_upstream`, `evaluate_run`, `render_report` | Invocation planning, upstream resolution, run evaluation under policy, deterministic text/JSON/Markdown reports |

The system itself declares the capabilities `compose`, `inventory`,
`orchestrate`, and `validate`. Its executable behavior is declared only in the
frontmatter `implementations` block: `normalize` and `score`.

## Composition and Implementation Contract

Each entry under `implementations` supports exactly `id`, `language`, `entry`,
`export`, `description`, `inputFrom`, `permissions`, `env`, and `timeoutMs`.
Unknown keys are rejected. Key rules:

- `id` starts with a letter or digit and contains letters, digits, dots,
  underscores, and hyphens. Duplicate ids fail planning.
- `language` accepts `python`, `javascript`, and `typescript`, plus aliases
  `py`, `python3`, `js`, `node`, and `ts` on input. Canonical output uses the
  full names. `entry` is project-relative, contains no NUL byte, is never
  absolute, cannot equal the project root, and must stay inside the root after
  normalization; the runtime also checks real paths for symlink escapes.
- `export` defaults to `main` for Python and `default` for JavaScript and
  TypeScript. Explicit exports use dotted identifier segments.
- This demo declares `normalize` (`python`, `src/normalize.py`, export
  `normalize`) and `score` (`typescript`, `src/score.ts`, export `score`,
  `inputFrom: normalize`). Declarations run in document order.
- Without `inputFrom`, the export receives exactly one positional JSON value:
  the system inputs object. Here `normalize` receives the sample object
  `{"name": "  Ada Lovelace  "}`.
- With `inputFrom`, the export receives exactly `{inputs, upstream}`, where
  `upstream` is the result value of the referenced earlier implementation.
  Here `score` reads `upstream.name`, `upstream.length`, and `upstream.tokens`.
  `inputFrom` must reference an earlier declaration, so forward references are
  rejected and cycles are impossible.
- Payloads are canonical sorted-key, compact UTF-8 JSON on stdin. Inputs must
  be strict JSON: finite numbers, string keys, no cycles, safe integer range.
- Return values must be JSON-compatible. `undefined`, functions, symbols,
  `BigInt`, `NaN`, `Infinity`, cycles, non-string keys, and unsafe integers
  fail serialization.
- stdout and stderr are diagnostics, not the result. The adapters emit the
  result on the last stdout line beginning with `__MAM_LIR_RESULT__`; strict
  JSON parsing rejects duplicate keys, non-finite constants, and non-object
  payloads. Process failures (spawn error, timeout, abort, output cap) take
  precedence over protocol parsing.
- A successful invocation requires `exitCode: 0`, a JSON-compatible `value`,
  and no error. Both implementations are required: if an upstream step fails,
  dependents are marked skipped with `reason: upstream_failed` and never run.

The five modules give each layer a testable, offline specification:

- `contracts.mam` defines the `LirInvocationResult` success and failure
  envelopes, JSON compatibility rules, declaration descriptions, and `LIR_*`
  failure classification.
- `runtime-contract.mam` fixes Python and Node profiles, probe normalization,
  capability checks, and version compatibility constraints.
- `adapter-contract.mam` mirrors declaration validation, canonical payload
  building, protocol parsing precedence, and error normalization.
- `policy-contract.mam` mirrors the registry's policy check order, project
  path containment, environment allowlisting, and audit record shape.
- `dispatcher.mam` mirrors planning, upstream readiness resolution, run
  evaluation under policy, skip propagation, and report rendering.

## Prerequisites

- Python 3.10 or newer (`python` or `py` on Windows; Python 3.12+ if you want
  to run the reference modules' own Python blocks).
- Node.js 22.6 or newer with TypeScript type stripping. Node 24 enables type
  stripping by default; Node 22.6 through 23.5 need
  `--experimental-strip-types`. JavaScript execution works on Node 22.6+.
- The MAM CLI (`mam`) on `PATH`, or invoke the repository build directly with
  `node ../../../cli/dist/index.js` from this directory.

TypeScript entries must use erasable syntax only: interfaces, type aliases,
and functions are fine; enums, namespaces with runtime values, parameter
properties, and decorators are unsupported by type stripping.

Check both runtimes:

```text
mam lir probe
```

The probe reports Python availability and Node availability with
`typescript: on` when type stripping is supported.

## Commands

Run commands from `modules/examples/interop`:

```text
mam validate system.mam
mam run system.mam --inputs "@input.json" --format json
```

Inspect and invoke implementations directly:

```text
mam lir probe
mam lir list system.mam
mam lir invoke system.mam normalize --input "@input.json" --format json
```

`mam lir invoke score` needs the upstream envelope, so direct invocation is
mainly useful for the first step or for inspecting payload validation.
`mam run` performs the full composition. The `@input.json` form reads JSON
from a file, which avoids shell quoting problems on Windows.

Validate the whole project:

```text
mam validate
```

Expected project result: `Project valid: 6 modules`.

## Expected Result

`mam run system.mam --inputs "@input.json" --format json` returns
`success: true` with `errors: []` and `warnings: []`. The LIR section is
structurally:

```json
{
  "lir": {
    "ok": true,
    "implementations": [
      {
        "id": "normalize",
        "language": "python",
        "ok": true,
        "value": {
          "name": "ada lovelace",
          "length": 12,
          "tokens": ["ada", "lovelace"]
        }
      },
      {
        "id": "score",
        "language": "typescript",
        "ok": true,
        "inputFrom": "normalize",
        "value": {
          "score": 122,
          "label": "ADA LOVELACE (12)",
          "tokenCount": 2
        }
      }
    ],
    "skipped": []
  }
}
```

`durationMs` and `timeMs` vary by host and run. The output also echoes the
system metadata (`name`, `type`, `description`, `inputs`, `outputs`,
`capabilities`) from `system.mam`.

## Tests

Run the implementation unit tests from `modules/examples/interop`:

```text
python -m unittest discover -s tests -p "test_*.py"
node --test tests/score.test.mjs
```

- Python: three tests in `tests/test_normalize.py` cover trimming and
  lowercasing, missing `name` rejection, and non-object payload rejection.
- TypeScript: two tests in `tests/score.test.mjs` cover scoring the normalized
  upstream payload and rejecting a missing upstream payload.

## Security Boundary

LIR starts local subprocesses for declared implementations. It is a controlled
launch boundary, not a sandbox:

- **Controlled by LIR:** allowed languages; optional implementation allowlist;
  `process:spawn` and requested permissions; requested environment variable
  names; pinned executable selection via `--python`/`--node` or
  `MAM_PYTHON`/`MAM_NODE`; controlled project-root working directory;
  project-relative entry containment including symlink real-path checks;
  timeouts (default 30000 ms, maximum 300000 ms); per-stream output caps
  (default 1048576 bytes); separate stdout/stderr capture; strict protocol
  parsing; and one auditable record per invocation, including preflight
  failures, hashed with SHA-256.
- **Environment filtering:** children receive only allowlisted variables. The
  safe default allowlist is `PATH`, `Path`, `PATHEXT`, `SYSTEMROOT`,
  `SystemRoot`, `WINDIR`, `TEMP`, `TMP`, `HOME`, `USERPROFILE`, `APPDATA`,
  `LOCALAPPDATA`, `LANG`, `LC_ALL`, and `TZ`. Explicitly allowlisted sensitive
  names are copied because policy is the authorization point but are flagged
  in `sensitiveAllowed` and warnings; secret values never appear in
  diagnostics.
- **Not provided:** OS sandboxing, container isolation, network restrictions,
  or filesystem confinement beyond launch configuration. A subprocess runs
  with the invoking user's authority.
- **Operator responsibility:** run only trusted implementations, review
  `entry`, `export`, and dependency changes like code changes, keep allowlists
  as narrow as practical, and use OS-level isolation or a dedicated sandbox for
  untrusted code.

Diagnostics and error details are capped (messages up to 2000 characters,
stacks up to 8000 characters). Environment names that were skipped are reported
without their contents.

## Troubleshooting

| Code | Typical cause | Action |
|------|---------------|--------|
| `LIR_RUNTIME_MISSING` | Python or Node is absent, too old, or Node lacks TypeScript type stripping | Install the required runtime, use `--python` / `--node`, and use Node 22.6+ (24+ for default type stripping) |
| `LIR_ADAPTER_MISSING` | Probe output lacks an adapter needed by a required language or feature | Ensure the runtime probe reports the adapter and rerun |
| `LIR_ENTRY_MISSING` | `entry` path does not exist relative to the project root | Check `entry` in `system.mam` and run from the project root |
| `LIR_ENTRY_NOT_FILE` | `entry` points at a directory or special file | Point `entry` at `src/normalize.py` or `src/score.ts` |
| `LIR_DECLARATION_INVALID` | Unknown field, bad id, bad export, bad env name, non-positive timeout, or forward `inputFrom` | Fix the frontmatter declaration or invocation arguments |
| `LIR_PATH_ESCAPE` | Entry or working directory escapes the project root, including through a symlink | Use a project-relative path inside the project root |
| `LIR_LANGUAGE_NOT_ALLOWED` | Language is not `python`, `javascript`, or `typescript` (or a valid alias) | Use a supported language |
| `LIR_IMPLEMENTATION_NOT_ALLOWED` | Policy allowlist is non-empty and omits the implementation id | Add the id to the policy allowlist or clear the allowlist |
| `LIR_PERMISSION_DENIED` | `process:spawn` or a declaration permission or env variable is not granted | Grant the permission or remove the request from the declaration |
| `LIR_INPUT_INVALID` | Inputs are not a JSON object or a composed step lacks an upstream value | Pass a JSON object and let `mam run` supply upstream |
| `LIR_TIMEOUT` | Implementation exceeded its timeout | Raise `--timeout` or `timeoutMs`, or optimize the implementation |
| `LIR_ABORTED` | Invocation was cancelled | Retry or investigate the cancellation source |
| `LIR_OUTPUT_LIMIT` | stdout or stderr exceeded the output cap | Reduce diagnostic output or raise the configured limit |
| `LIR_EXIT` | Process exited non-zero, or a success payload was paired with a non-zero exit | Read stderr in the result and fix the provided implementation flow |
| `LIR_PROTOCOL` | Missing or malformed protocol result marker or JSON | Inspect runner output; the last `__MAM_LIR_RESULT__` line must carry valid JSON |
| `LIR_RESULT_INVALID` | Success payload missing `value` or carrying a non-JSON/unsafe value | Return a JSON-compatible value; avoid `undefined`, `NaN`, and unsafe integers |
| `LIR_INVOKE_FAILED` | Implementation exception, serialization failure, or non-ENOENT spawn failure | Read the error message and capped stack in the JSON result |
| TypeScript syntax error mentioning enums or namespaces | Type stripping only supports erasable syntax | Use plain interfaces, types, and functions in the entry file |

## Quality Gates

Before treating the example as healthy, confirm all of these:

- `mam validate system.mam` reports 0 errors, 0 warnings, and 0 info.
- `mam validate` reports `Project valid: 6 modules`.
- `system.mam` and `system.mam.md` are byte-identical, as is every
  `modules/*.mam` / `modules/*.mam.md` pair.
- `python -m unittest discover -s tests -p "test_*.py"` passes all three
  tests.
- `node --test tests/score.test.mjs` passes both tests.
- `mam run system.mam --inputs "@input.json" --format json` succeeds with
  `lir.ok: true`, normalize result `name: "ada lovelace"`, `length: 12`,
  `tokens: ["ada", "lovelace"]`, and score result `score: 122`,
  `label: "ADA LOVELACE (12)"`, `tokenCount: 2`.
- `mam lir probe` reports Python available and Node available with TypeScript
  support.

## Related

- [MAM Examples](../README.md) - sibling example systems and layout conventions
- [MAM Specification](../../../spec/SPEC.md) - canonical module and system format
- [Repository README](../../../README.md) - project overview and tooling
- [Interop system contract](./system.mam) - this project's composition root
- [MAM LIR plan](../../../plan-doc/Mam-LIR.md) - LIR design and contract notes
- [Python adapter](../../../runtime/src/lir/adapters/python.ts) and
  [Node adapter](../../../runtime/src/lir/adapters/node.ts) - runtime entry points
- [LIR registry and policy](../../../runtime/src/lir/registry.ts) - policy
  defaults, path checks, and dispatch
