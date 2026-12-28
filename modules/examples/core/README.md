# Core Anatomy Project

A complete MAM project demonstrating the four core anatomy modules that every MAM document builds
on: metadata, configuration, module contract, and workflow. Each module is production-oriented with
a stdlib-only Python 3.12+ reference implementation, deterministic tests, examples, conformance
requirements, and failure guidance.

## Layout

```text
core/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── metadata.mam + metadata.mam.md
    ├── configuration.mam + configuration.mam.md
    ├── module.mam + module.mam.md
    └── workflow.mam + workflow.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Type | Capabilities | Focus |
|------|-----------|------|--------------|-------|
| `metadata.mam` | `metadata` | module | `parse`, `validate`, `describe` | Frontmatter parser, validator, normalizer, and descriptor |
| `configuration.mam` | `configuration` | module | `load`, `merge`, `validate` | Layered configuration loading, deep merge precedence, validation |
| `module.mam` | `module` | module | `process`, `validate` | Typed module input/output contract and deterministic processing |
| `workflow.mam` | `workflow` | workflow | `run`, `evaluate` | Dependency-aware workflow engine with cycle detection and traces |

`system.mam` (`id: system`, type `system`) is the composition root. It validates the module
registry, capability ownership, dependency edges, and acyclic ordering; produces structured
inventory reports; and orchestrates the full metadata → configuration → module → workflow lifecycle
deterministically through `run_system(...)` in `demo`, `inventory`, and `validate` modes.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/metadata.mam --format json
mam run modules/workflow.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js graph
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all five composed modules.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Module ids, dependencies, capabilities, and contracts match `system.mam`.

## What You Will Learn

- How metadata, configuration, module, and workflow fit together as the MAM core.
- Parsing and validating frontmatter with structured diagnostics.
- Layered configuration merge semantics and validation.
- Dependency-driven workflow execution with deterministic traces.
- Composing core modules into a validated system with inventory and demo modes.

## Related

- [Examples index](../README.md)
- [Basic example](../basic/README.md)
- [Documentation example](../documentation/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
