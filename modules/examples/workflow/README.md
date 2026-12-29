# Workflow Example

A complete MAM project that composes five deterministic workflow modules into one validated
system. `system.mam` (`id: examples-workflow`, version `2.0.0`, type `system`) is the composition
root: it declares registry descriptors, contracts, ordered steps, retry policies, compensation
guarantees, inputs, outputs, and requirements for every workflow, checks the registry and graph,
reports inventory and capability ownership, and runs a deterministic end-to-end lifecycle demo.

All five modules are stdlib-only Python 3.12+, deterministic, and offline. Time comes from an
injected monotonic clock, providers are pure in-memory objects, and no mode performs network or
filesystem side effects.

## Layout

```text
modules/examples/workflow/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── workflow.mam + workflow.mam.md
    ├── order-workflow.mam + order-workflow.mam.md
    ├── data-sync-workflow.mam + data-sync-workflow.mam.md
    ├── content-review-workflow.mam + content-review-workflow.mam.md
    └── release-workflow.mam + release-workflow.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Capabilities | Responsibilities |
|------|-----------|------|--------------|------------------|
| `modules/workflow.mam` | `example-workflow` | Ledger Extract Transform Load | `extract`, `transform`, `load`, `run_pipeline` | Three-step ledger ETL: parse lines, normalise cents and deduplicate ids, load batches with retry-safe writes |
| `modules/order-workflow.mam` | `example-order-workflow` | Order Fulfillment Workflow | `validate_steps`, `execute_order`, `compensate_order`, `order_report` | Reserve, pack, and dispatch orders with bounded retries and reverse-order compensation |
| `modules/data-sync-workflow.mam` | `example-data-sync-workflow` | Data Sync Workflow | `plan_sync`, `apply_sync`, `resolve_conflicts`, `sync_report` | Three-way snapshot diff, ordered conflict rules, fingerprinted plans, drift checks, and resume checkpoints |
| `modules/content-review-workflow.mam` | `example-content-review-workflow` | Content Review Workflow | `assign_review`, `record_decision`, `request_changes`, `review_summary` | Least-loaded reviewer assignment, approve/reject decisions, change requests, revision rounds, and SLA summary |
| `modules/release-workflow.mam` | `example-release-workflow` | Release Pipeline Workflow | `plan_release`, `build_artifacts`, `verify_release`, `publish_release` | Fingerprinted release plan, in-memory artifact checksums, five verification gates, approval binding, and publish plan |

`system.mam` owns the system capabilities `compose`, `inventory`, `orchestrate`, and `validate`.
It declares all five workflow dependencies at `>=2.0.0` and derives its directed edges from module
requirements.

## Composition and Lifecycle

```text
example-workflow
  -> example-order-workflow
  -> example-data-sync-workflow
  -> example-content-review-workflow
  -> example-release-workflow
```

The composition graph is acyclic and topologically ordered deterministically. Each module owns a
unique set of capabilities, and `system.mam` exposes full descriptors with contracts, inputs,
outputs, ordered steps, retry policies, compensation guarantees, and requirements.

The `demo` mode runs all five embedded handlers in order:

1. **Ledger ETL** - extract `id,currency,amount` lines, transform to integer cents with duplicate
   removal, and load into an in-memory sink. Transient load failures retry within the load budget;
   extract and transform refusals stop immediately.
2. **Order fulfillment** - reserve stock, pack the parcel, and dispatch through an in-memory
   carrier. Transient dispatch failures retry; exhausted retries compensate completed steps in
   reverse (`pack` discarded, then `reserve` released).
3. **Data sync** - resolve the divergent `x` key with the selected conflict strategy, build a
   fingerprinted key-sorted plan, and apply it to an in-memory target with before-state checks.
   `fail` leaves the conflict unresolved and blocks the run.
4. **Content review** - register reviewers, assign the least-loaded eligible reviewer, request an
   urgent change, resubmit into a second resolved round, approve, and summarise SLA state.
5. **Release pipeline** - plan `v2.1.0` with bump enforcement and rollback steps, build UTF-8
   artifact checksums, evaluate all five gates (plan integrity, version/changelog, checksums,
   approvals, rollback), and emit a ready or blocked publish plan.

Demo payload options (all optional and deterministic):

| Option | Default | Effect |
|--------|---------|--------|
| `clock_start` | `1700000000` | Injected monotonic integer clock start |
| `ledger_load_failures` | `1` | Initial transient ledger load failures before success |
| `dispatch_failures` | `1` | Initial transient carrier failures before success |
| `resolve_strategy` | `prefer_source` | `prefer_source`, `prefer_target`, `latest_timestamp`, or `fail` |
| `request_changes` | `true` | Run the revision round before approving content |
| `approvals` | `["alice", "bob"]` | Distinct release approver ids checked by the approval gate |

## System Modes and Diagnostics

- `validate` - validates registry ids, required fields, duplicate local capabilities, capability
  ownership conflicts, empty or duplicate requirements, self/unknown requirements, dangling edge
  sources/targets, self edges, duplicate edges, and cycles, then reports inventory.
- `inventory` - returns workflow count, deterministic order, edges, full descriptors, capability
  ownership, and system capabilities without executing handlers.
- `demo` - validates first, then runs the five-stage lifecycle and returns `result` with stages,
  completed stages, failed stage, trace, and diagnostics.

Returned structured fields include `status`, `mode`, `modules`, `order`, `capabilities`, `edges`,
`dependencies`, `registry`, `diagnostics`, `errors`, `warnings`, `inventory`, `trace`, and `result`.
Diagnostic codes cover `DUPLICATE_WORKFLOW_ID`, `DUPLICATE_LOCAL_CAPABILITY`, `CAPABILITY_CONFLICT`,
`EMPTY_*` fields, `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `WORKFLOW_CYCLE`, and runtime stage failures.
Invalid modes raise `SystemError`; invalid payloads return `status: error` with `INVALID_PAYLOAD`
messages.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/workflow.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate system.mam
node ../../../cli/dist/index.js run system.mam --format json
node ../../../cli/dist/index.js run modules/workflow.mam --format json
```

`mam validate` (or the local CLI `validate`) validates the project and reports six composed
modules (the system plus five module files).

## Quality Gates

- `node ../../../cli/dist/index.js validate system.mam` reports 0 errors, 0 warnings, and 0 info.
- `node ../../../cli/dist/index.js validate` reports `Project valid: 6 modules`.
- Each `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and compile cleanly.
- Test functions under `## Tests` pass in document order with zero external dependencies.
- Registry ids, names, capabilities, dependency versions, retry guarantees, and compensation
  metadata match the module frontmatter and `system.mam`.

## What You Will Learn

- Writing descriptors with contracts, inputs, outputs, ordered steps, retry policies, and
  compensation guarantees.
- Validating composition registries and acyclic graphs with deterministic topological ordering
  and structured diagnostics.
- Implementing offline in-memory handlers with injected clocks, bounded retries, reverse
  compensation, conflict resolution, review rounds, and release verification gates.
- Composing multiple workflow modules into one auditable system with `validate`, `inventory`, and
  `demo` modes and keeping `.mam` and `.mam.md` sources byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Workflow templates](../../templates/workflow/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM format specification](../../../plan-doc/full-mam.md)
- [Repository README](../../../README.md)
