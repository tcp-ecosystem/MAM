# Scenarios Example

A complete MAM project that composes ten production-oriented scenario modules into one
deterministic, validated system. Each module is a self-contained stdlib-only Python 3.12+ reference
implementation that is offline, side-effect free, and driven by explicit inputs or injected clocks.

The system covers a full scenario lifecycle: greeting, authentication, memory, prompt rendering,
retrieval, task planning, data preparation, security guardrails, workflow execution, and an
authorized offline bug-hunter assessment.

## Layout

```text
modules/examples/scenarios/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── authentication.mam + authentication.mam.md
    ├── bug-hunter.mam + bug-hunter.mam.md
    ├── data_pipeline.mam + data_pipeline.mam.md
    ├── hello.mam + hello.mam.md
    ├── memory.mam + memory.mam.md
    ├── planner.mam + planner.mam.md
    ├── prompt.mam + prompt.mam.md
    ├── rag.mam + rag.mam.md
    ├── security.mam + security.mam.md
    └── workflow.mam + workflow.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin. `system.mam` (`id:
examples-scenarios`, type `system`) is the composition root for all ten modules.

## Modules

| File | Module ID | Type | Capabilities | Focus |
|------|-----------|------|--------------|-------|
| `hello.mam` | `hello` | module | `greet` | Deterministic greetings with validated names, styles, templates, and injected timestamps |
| `authentication.mam` | `authentication` | module | `generate_token`, `validate_token`, `refresh_access_token`, `hash_password`, `verify_password` | Offline HMAC-SHA256 token pairs, refresh rotation, and PBKDF2 password hashing |
| `memory.mam` | `memory-system` | module | `store`, `retrieve`, `search`, `delete`, `list_keys` | Namespaced key-value store with TTL expiry, defensive copies, and cosine search |
| `prompt.mam` | `prompt-engine` | module | `register`, `render`, `interpolate`, `list_templates` | Prompt template registry with single-pass interpolation, examples, and reasoning scaffolds |
| `rag.mam` | `rag-module` | module | `index`, `query`, `chunk`, `clear` | TF-IDF chunk index with overlapping token chunks and deterministic ranking |
| `planner.mam` | `task-planner` | module | `add_task`, `validate`, `topological_sort`, `critical_path`, `plan` | Task DAG planner with cycle detection, stable ordering, and weighted critical path |
| `data_pipeline.mam` | `data-pipeline` | module | `extract`, `apply_transforms`, `validate_schema`, `run`, `register_transform` | In-memory ETL with list/JSON/CSV/text sources, ordered transforms, and dead letters |
| `security.mam` | `security-scanner` | module | `scan_secrets`, `sanitize`, `check_policy`, `rate_limit` | Redacting secret scanner, text sanitizer, deny/allow policies, sliding-window limiter |
| `workflow.mam` | `data-workflow` | workflow | `define`, `validate`, `run`, `register_handler` | In-memory workflow DAG engine with handlers, conditions, retries, and recovery |
| `bug-hunter.mam` | `bug-hunter` | system | `plan`, `recon`, `analyze`, `report` | Authorized offline assessment from planning and scoped recon to ranked findings and Markdown |

## Composition Pipeline

`system.mam` declares a linear prerequisite chain and derives its directed composition edges from
it, so the topological order is fixed and deterministic:

```text
hello -> authentication -> memory-system -> prompt-engine -> rag-module
      -> task-planner -> data-pipeline -> security-scanner -> data-workflow -> bug-hunter
```

Each module's descriptor records its id, name, type, contract, guarantees, inputs, outputs,
capabilities, requirements, and version. The system validates the registry before running any
mode and rejects duplicate module ids, duplicate local capabilities, empty descriptor fields,
unknown or self requirements, duplicate requirements, dangling/self/duplicate edges, and cycles
in the combined requirement-and-edge graph. Ready-node ties are broken lexicographically.

## Shared Capability Ownership

Three capabilities are intentionally owned by more than one module:

| Capability | Sorted owners | Why it is valid |
|------------|---------------|-----------------|
| `plan` | `bug-hunter`, `task-planner` | Assessment planning and task planning are separate contracts |
| `validate` | `data-workflow`, `task-planner` | Task graph validation and workflow validation are independent operations |
| `run` | `data-pipeline`, `data-workflow` | Pipeline execution and workflow execution are separate engines |

Registry validation accepts shared capabilities instead of treating them as conflicts. Ownership
is reported through `capability_owners()` and `shared_capabilities()` with sorted owner lists, and
the same sorted lists appear in `inventory()` output so results stay deterministic.

## System Modes

`run_system(mode="demo", payload=None)` supports three modes:

- `validate`: validates the registry and graph, then returns the structured inventory report
  without executing any scenario step.
- `inventory`: validates, then returns module metadata, deterministic order, capability ownership,
  shared capability owners, dependencies, and edges.
- `demo`: validates, then runs a deterministic lifecycle across all ten modules using embedded
  reference handlers. Every module capability is invoked and recorded in `trace`, with per-module
  outcomes in `result`, structured `diagnostics`, and formatted `errors`.

Demo options (`payload`): `operator` (default `Ada`), `subject` (`user-42`), `target`
(`scenario.example`), `goal` (`Release the scenario knowledge base safely`), `client_id`
(`scenario-client`), and `authorized` (`true`). Unknown keys or invalid payload shapes return
`status: error` with an `INVALID_PAYLOAD` diagnostic. An unauthorized bug-hunter assessment returns
`status: refused` with an `ASSESSMENT_BLOCKED` diagnostic and a trace ending at the blocked step.
Unknown modes raise `SystemError` (a `ValueError` subclass).

Public API: `MODULES`, `CAPABILITIES`, `EDGES`, `run_system(mode="demo", payload=None)`, plus
`COMPONENTS`, `capability_owners()`, `shared_capabilities()`, `validate_registry()`,
`validate_edges()`, `topological_order()`, `validate_composition()`, `inventory()`, and
`simulate_scenario()`. `MODULES`, `CAPABILITIES`, and `EDGES` remain available for callers that
consume the system constants directly.

Diagnostic codes include `EMPTY_MODULE_ID`, `DUPLICATE_MODULE_ID`, `EMPTY_MODULE_NAME`,
`EMPTY_MODULE_TYPE`, `EMPTY_CONTRACT`, `EMPTY_GUARANTEES`, `EMPTY_CAPABILITIES`,
`EMPTY_CAPABILITY`, `DUPLICATE_LOCAL_CAPABILITY`, `EMPTY_INPUTS`, `EMPTY_OUTPUTS`, `EMPTY_FIELD`,
`UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DUPLICATE_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `MALFORMED_EDGE`, `MODULE_CYCLE`,
`UNORDERED_MODULE`, `INVALID_PAYLOAD`, `INVALID_REQUEST`, `HELLO_VALIDATION_FAILED`,
`ASSESSMENT_BLOCKED`, and `HANDLER_ERROR`.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/hello.mam --format json
mam run modules/authentication.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js run modules/hello.mam --format json
node ../../../cli/dist/index.js run modules/authentication.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project manifest and reports the composed system with its ten modules.
The system file can also be validated directly from the repository root:

```text
node cli/dist/index.js validate modules/examples/scenarios/system.mam
```

## Quality Gates

- `node cli/dist/index.js validate modules/examples/scenarios/system.mam` reports 0 errors,
  0 warnings, and 0 info.
- From this directory, `node ../../../cli/dist/index.js validate` reports `Project valid: 11
  modules` (the ten composed modules plus the system) with no missing dependency warnings.
- Every `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of network,
  filesystem writes, or subprocess side effects.
- Implementation and test Python fences compile; all `test_*` functions pass when fences execute
  in document order.
- Module ids, capability ownership, shared capability owners, dependency edges, and the topological
  order match the descriptors declared in `system.mam`.
- `run_system("demo")` is deterministic: repeated calls return identical results and traces.

## What You Will Learn

- Composing ten heterogeneous modules into one validated MAM system with contracts and guarantees.
- Modeling shared capability ownership with deterministic sorted owner lists and inventory output.
- Diagnosing duplicate ids, duplicate local capabilities, empty fields, invalid requirements,
  dangling/self/duplicate edges, and cycles in a combined dependency graph.
- Building deterministic, offline reference handlers with injected clocks and no hidden state.
- Reporting structured results, diagnostics, errors, and an ordered execution trace across modes.
- Keeping `.mam` sources and `.mam.md` twins byte-identical while documenting a production project.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
