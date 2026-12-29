# Runtime Example

A complete MAM project that composes five production-oriented runtime modules into one
deterministic execution lifecycle. The modules model the layers around untrusted work: a bounded
sandbox pool leases execution slots, a task scheduler selects due work from an injected clock, a
DAG workflow runtime compiles and runs plans under per-step budgets, a content-addressed artifact
store keeps verified outputs, and a step runner enforces single-step compute, output, and time
ceilings with cumulative metrics.

All five modules are stdlib-only Python 3.12+, deterministic, offline, and driven by injected
integer-millisecond clocks and in-memory models. No module starts a real process, thread, timer,
socket, or filesystem write, and no module contains secrets or external service calls.

## Layout

```text
modules/examples/runtime/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── runtime.mam + runtime.mam.md
    ├── workflow-runtime.mam + workflow-runtime.mam.md
    ├── sandbox-pool.mam + sandbox-pool.mam.md
    ├── artifact-runtime.mam + artifact-runtime.mam.md
    └── scheduler-runtime.mam + scheduler-runtime.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `sandbox-pool.mam` | `example-sandbox-pool` | Sandbox Pool Runtime | runtime | `acquire_sandbox`, `release_sandbox`, `pool_status`, `drain_pool` | Bounded slot leases, FIFO waiters, TTL expiry, graceful and forced drain |
| `scheduler-runtime.mam` | `example-scheduler-runtime` | Deterministic Task Scheduler Runtime | runtime | `schedule_task`, `run_due_tasks`, `cancel_task`, `schedule_report` | One-shot, interval, and cron triggers with priority, misfire policy, and history |
| `workflow-runtime.mam` | `example-workflow-runtime` | DAG Workflow Runtime | runtime | `compile_plan`, `execute_plan`, `cancel_execution`, `runtime_status` | Deterministic DAG compilation, budgeted execution, and cooperative cancellation |
| `artifact-runtime.mam` | `example-artifact-runtime` | Artifact Store Runtime | runtime | `store_artifact`, `load_artifact`, `verify_artifact`, `artifact_manifest` | SHA-256 content addressing, retention, quota, and integrity reports |
| `runtime.mam` | `example-runtime` | Sandboxed Step Runner | runtime | `run_step`, `enforce_budget`, `collect_metrics` | Single-step compute, output, and timeout budgets with lifecycle disposal |

`system.mam` (`id: examples-runtime`, type `system`) is the composition root. It maintains registry
descriptors with contracts, isolation and budget guarantees, inputs, outputs, requirements, and
directed edges. It validates duplicate ids, duplicate local capabilities, capability ownership
conflicts, empty fields, unknown or self requirements, dangling edges, self edges, duplicate edges,
and cycles, then orders the lifecycle deterministically and runs a demo across all five modules.

## Composition Order

```text
sandbox-pool -> scheduler-runtime -> workflow-runtime -> artifact-runtime -> runtime
```

1. **Sandbox Pool Runtime** provides bounded execution slots and leases first; later layers
   consume capacity without creating host resources.
2. **Deterministic Task Scheduler Runtime** selects due work from the shared injected clock.
3. **DAG Workflow Runtime** compiles and executes the selected plan in deterministic order.
4. **Artifact Store Runtime** keeps verified content-addressed outputs from workflow steps.
5. **Sandboxed Step Runner** enforces the single-step budgets and metrics used by the lifecycle.

Each module requires the previous module in the chain, giving four directed edges and no cycles.
Every module capability name is owned by exactly one module; the system adds `compose`,
`inventory`, `orchestrate`, and `validate`. The exported constants are `MODULES`, `CAPABILITIES`,
and `EDGES`; `run_system(mode="demo", payload=None)` is the entry point.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` supports three modes:

- `validate` checks registry descriptors, capability ownership, requirements, edges, and cycles and
  returns the inventory alongside the composition report.
- `inventory` returns module count, deterministic order, contracts, isolation guarantees, budget
  metadata, inputs, outputs, requirements, and unique capability ownership.
- `demo` runs the offline lifecycle with an injected clock (`clock_start`, default `0`). It schedules
  a one-shot `pipeline` task, a recurring `heartbeat` task, and an `obsolete` task that is cancelled
  idempotently. When due, `pipeline` acquires a pool lease, runs a successful `normalize` step and a
  compute-budget-exceeding `guard` step with metrics, compiles and executes an
  `extract -> transform -> publish` DAG that stores an artifact, loads/verifies/manifests it, runs a
  second execution that is cooperatively cancelled, reads runtime status, and releases the lease. A
  retention lease then exercises graceful drain and release to `drained`; after advancing the clock,
  the heartbeat completes its run cap and the scheduler report is captured.

Structured validation diagnostics use stable codes including `EMPTY_MODULE_ID`,
`DUPLICATE_MODULE_ID`, `EMPTY_MODULE_NAME`, `EMPTY_CONTRACT`, `EMPTY_ISOLATION`, `EMPTY_BUDGETS`,
`EMPTY_INPUTS`, `EMPTY_OUTPUTS`, `EMPTY_CAPABILITIES`, `DUPLICATE_LOCAL_CAPABILITY`,
`CAPABILITY_CONFLICT`, `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `MODULE_CYCLE`, and `UNORDERED_MODULE`.
Demo diagnostics record the expected `STEP_BUDGET_EXCEEDED` warning and `WORKFLOW_CANCELLED` info
event; errors stay empty on success. Invalid modes raise `SystemError`; invalid payloads or options
return `status: error` with `INVALID_PAYLOAD` or `INVALID_OPTIONS`. Demo runs are byte-for-byte
deterministic and perform no network or filesystem writes.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/runtime.mam --format json
mam run modules/workflow-runtime.mam --format json
mam run modules/sandbox-pool.mam --format json
mam run modules/artifact-runtime.mam --format json
mam run modules/scheduler-runtime.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/runtime.mam --format json
node ../../../cli/dist/index.js run modules/workflow-runtime.mam --format json
node ../../../cli/dist/index.js run modules/sandbox-pool.mam --format json
node ../../../cli/dist/index.js run modules/artifact-runtime.mam --format json
node ../../../cli/dist/index.js run modules/scheduler-runtime.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`validate` validates the project manifest and reports 6 modules (five runtimes plus the system).

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for `system.mam` and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Module ids, dependency ids, capability ownership, contracts, and guarantees match `system.mam`.
- Demo lifecycle exercises every module capability and is byte-for-byte repeatable.

## What You Will Learn

- Modeling leases, TTL expiry, FIFO promotion, drain, and audit trails in a sandbox pool.
- Driving one-shot, interval, and cron scheduling from an injected clock with deterministic reports.
- Compiling DAG plans, enforcing step budgets, propagating failures, and cancelling cooperatively.
- Storing content-addressed artifacts with deduplication, retention, quota, and integrity checks.
- Composing runtime modules with registry validation, deterministic ordering, and a traced demo.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Runtime templates](../../templates/runtime/README.md)
- [Workflow templates](../../templates/workflow/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
