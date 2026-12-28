# Extension Example

A production-grade MAM example system that composes five independent extension points into one
deterministic, offline extension host. Each module defines a complete contract for what an
extension may register, how the host discovers and orders extensions, how host API compatibility
is enforced, and what structured result the host returns. The composing `system.mam` validates the
registry and graph, reports a structured inventory, and runs an end-to-end host scenario across
all five extension points with embedded pure reference handlers and an ordered trace.

The five extension points are:

- **Formatter Extension Point** (`example-extension`) - priority-based formatter registry with host
  API admission and defensive catalogues.
- **Lifecycle Hook Extension Point** (`example-hook-extension`) - deterministic priority dispatch
  for lifecycle phases with failure policies, skips, diagnostics, and trace.
- **Document Validator Extension Point** (`example-validator-extension`) - phase and media-type
  gates that run validators on isolated document copies and aggregate sorted findings.
- **Storage Provider Extension Point** (`example-provider-extension`) - deterministic provider
  selection with capability, cost, priority, and injected-clock health filters.
- **Command Palette Extension Point** (`example-command-extension`) - namespaced command registry
  with argument schemas, capability enablement, permission checks, and guarded invocation.

## Layout

```text
modules/examples/extension/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── command.mam
    ├── command.mam.md
    ├── extension.mam
    ├── extension.mam.md
    ├── lifecycle-hooks.mam
    ├── lifecycle-hooks.mam.md
    ├── provider.mam
    ├── provider.mam.md
    ├── validator.mam
    └── validator.mam.md
```

Every module ships as a `.mam` and a byte-identical `.mam.md` twin. `system.mam` and
`system.mam.md` are also an identical pair. The project manifest `mam.toml` declares the `modules/`
glob as build inputs and `system.mam` as the project entry.

## Modules

| Module ID | Name | Type | Capabilities | Focus |
|-----------|------|------|--------------|-------|
| `example-extension` | Formatter Extension Point | extension | `register`, `resolve`, `list_formatters` | Priority formatter registry with API admission and copied catalogues |
| `example-hook-extension` | Lifecycle Hook Extension Point | extension | `register_hook`, `unregister_hook`, `dispatch_hook`, `list_hooks` | Priority hook dispatch with failure policies, trace, and diagnostics |
| `example-validator-extension` | Document Validator Extension Point | extension | `register_validator`, `unregister_validator`, `run_validators`, `list_validators` | Phase and media-type gates with isolated execution and sorted findings |
| `example-provider-extension` | Storage Provider Extension Point | extension | `register_provider`, `select_provider`, `provider_health`, `list_providers` | Deterministic provider selection and injected-clock health probes |
| `example-command-extension` | Command Palette Extension Point | extension | `register_command`, `unregister_command`, `invoke_command`, `list_commands` | Namespaced commands with schemas, permissions, and guarded invocation |

Each module lives at `modules/<name>.mam` with its exact twin at `modules/<name>.mam.md`:

- `modules/extension.mam` -> `example-extension`
- `modules/lifecycle-hooks.mam` -> `example-hook-extension`
- `modules/validator.mam` -> `example-validator-extension`
- `modules/provider.mam` -> `example-provider-extension`
- `modules/command.mam` -> `example-command-extension`

## Composition Order and Host Model

`system.mam` (id `examples-extension`) depends on all five module ids at `>=2.0.0` and composes
them into one acyclic host chain. An edge `source -> target` means `target` requires `source`:

```text
example-hook-extension
  -> example-validator-extension
  -> example-provider-extension
  -> example-command-extension
  -> example-extension
```

The same order is declared through each module's `requires` metadata and exposed as `EDGES`,
`MODULES`, `CAPABILITIES`, and `topological_order()`. All module capability names are disjoint, so
each capability has exactly one owner across the registry.

| Stage | Module | Host Role |
|-------|--------|-----------|
| 1 | `example-hook-extension` | Register extensions and dispatch lifecycle phases deterministically |
| 2 | `example-validator-extension` | Run matching validators inside a lifecycle gate on copied documents |
| 3 | `example-provider-extension` | Select a compatible healthy storage destination for accepted content |
| 4 | `example-command-extension` | Invoke guarded palette actions against capabilities and resolved storage |
| 5 | `example-extension` | Render records through the highest-priority compatible formatter |

The system host range is `>=1.0.0 <2.0.0` with default host API `1.4.0`. The demo may choose
another compatible version through `payload.host_api`. Host API filtering follows each module's
contract: hooks and formatters reject incompatible extensions at admission, validators register
incompatible ranges but skip them at run time, providers reject incompatible candidates during
selection, and commands register but refuse invocation for an incompatible host.

`run_system(mode, payload)` supports three modes:

- `validate` - validates ids, metadata, versions, host API ranges, requirements, edges, unique
  capability ownership, and cycles; returns the composition report and inventory without demo work.
- `inventory` - returns module contracts, guarantees, compatibility flags, capability ownership,
  edges, and deterministic topological order.
- `demo` - validates the registry, then runs a deterministic scenario across all five extension
  points with embedded pure reference handlers, fixed clock timestamps, sorted catalogues, host API
  filtering, structured results, and a 13-step trace with no network access or filesystem writes.

Demo payload keys are `host_api`, `document`, and `records`. Unknown keys, invalid payload shapes,
an out-of-range host API, or a document that fails validation return structured `error` or
`invalid_document` results with formatted diagnostics.

## Commands

From this directory (`modules/examples/extension/`):

```text
mam validate
mam build
mam run modules/extension.mam
mam run modules/lifecycle-hooks.mam
mam run modules/validator.mam
mam run modules/provider.mam
mam run modules/command.mam
mam run system.mam
```

Using the repository-local CLI instead of a global install:

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/extension.mam
node ../../../cli/dist/index.js run modules/lifecycle-hooks.mam
node ../../../cli/dist/index.js run modules/validator.mam
node ../../../cli/dist/index.js run modules/provider.mam
node ../../../cli/dist/index.js run modules/command.mam
node ../../../cli/dist/index.js run system.mam
```

Validate the system module directly from the repository root:

```text
node cli/dist/index.js validate modules/examples/extension/system.mam
```

Run the demo through the system Python API when embedding it in tests or scripts:

```python
result = run_system("demo", {"host_api": "1.4.0"})
print(result["status"], result["order"], len(result["trace"]))
```

## Quality Gates

- `node cli/dist/index.js validate modules/examples/extension/system.mam` reports 0 errors,
  0 warnings, and 0 info entries.
- Project validation from this folder reports `Project valid: 6 modules`.
- `system.mam` and `system.mam.md` are byte-identical; every module `.mam` and `.mam.md` pair is
  byte-identical.
- The Python fences compile cleanly and all embedded tests pass, covering valid composition,
  registry validation errors, graph cycles and edge failures, inventory and validate modes, the
  full demo scenario, host API filtering, payload errors, and determinism.
- The composition graph is acyclic, capability ownership is unique, and the demo is deterministic,
  offline, and stdlib-only.

## What You'll Learn

- **Formatter Extension Point** - `register`, `resolve`, `list_formatters`: priority resolution,
  strictly higher-priority overrides, API-version admission, and copy-on-read catalogues.
- **Lifecycle Hook Extension Point** - `register_hook`, `unregister_hook`, `dispatch_hook`,
  `list_hooks`: priority ordering with extension-id tie breaks, deep-copied payloads, failure
  policies, skip tracing, and structured diagnostics.
- **Document Validator Extension Point** - `register_validator`, `unregister_validator`,
  `run_validators`, `list_validators`: phase and media-type matching, isolated document copies,
  normalized findings, deterministic sorting, and incompatible-host skipping.
- **Storage Provider Extension Point** - `register_provider`, `select_provider`, `provider_health`,
  `list_providers`: static filter ordering, priority/cost/id ranking, injected-clock health probes,
  staleness budgets, and rejection traces.
- **Command Palette Extension Point** - `register_command`, `unregister_command`,
  `invoke_command`, `list_commands`: namespace ownership, argument schemas with defaults and
  choices, capability enablement, permission grants, compatibility checks, and structured results.
- **System composition** - registry descriptors, dependency and edge validation, topological
  ordering, inventory reporting, host API compatibility filtering, and end-to-end orchestration.

## Related

- [Examples index](../README.md)
- [Extension template](../../templates/extension/)
- [Component System](../component/system.mam)
- [Contract System](../contract/system.mam)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
