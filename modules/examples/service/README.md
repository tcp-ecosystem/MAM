# Service Example

A complete MAM project that composes five production-oriented background services into one
deterministic system. A `service` owns time: it holds a queue or schedule, exposes health and
readiness, records structured diagnostics, and stops cleanly when the platform asks. These
services are stdlib-only Python 3.12+, deterministic, offline, and driven by injected clocks and
in-memory queues, transports, and sinks so tests never touch real time, threads, or the network.

## Layout

```text
modules/examples/service/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── service.mam + service.mam.md
    ├── scheduler-service.mam + scheduler-service.mam.md
    ├── webhook-service.mam + webhook-service.mam.md
    ├── metrics-service.mam + metrics-service.mam.md
    └── session-service.mam + session-service.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `service.mam` | `example-service` | Worker Health Service | service | `start`, `process`, `health`, `shutdown` | Bounded-tick worker queue with health, diagnostics, and idempotent drain |
| `scheduler-service.mam` | `example-scheduler-service` | Cron Scheduler Service | service | `register_job`, `tick_scheduler`, `scheduler_health`, `pause_scheduler` | Validated UTC cron jobs with due ordering, pause control, and failure isolation |
| `webhook-service.mam` | `example-webhook-service` | Webhook Delivery Service | service | `enqueue_delivery`, `process_deliveries`, `delivery_health`, `drain_deliveries` | Idempotent enqueue, retry backoff, dead letters, and drain |
| `metrics-service.mam` | `example-metrics-service` | Metrics Aggregation Service | service | `ingest_metric`, `rollup_metrics`, `metrics_health`, `flush_metrics` | Bounded ingest, pure series rollups, and lossless flush |
| `session-service.mam` | `example-session-service` | Session Lease Service | service | `create_session`, `renew_session`, `expire_sessions`, `session_health` | Deterministic lease IDs, TTL renewal, expiry sweeps, and capacity health |

`system.mam` (`id: examples-service`, type `system`) is the composition root. It maintains
registry metadata, contracts, guarantees, inputs, outputs, and requirements for every service,
rejects duplicate ids, duplicate local capabilities, ownership conflicts, empty fields, unknown or
self requirements, dangling edges, self edges, duplicate edges, and cycles, and orders the chain
deterministically.

## Lifecycle Order

```text
example-service
  -> example-scheduler-service
    -> example-webhook-service
      -> example-metrics-service
        -> example-session-service
```

Each service declares the previous service in `requires`. The graph is acyclic and each capability
has exactly one owner. Demo mode runs the same order through one injected clock: the worker drains
its queue and shuts down, the scheduler registers and fires one cron job then pauses, the webhook
service retries and drains deliveries, metrics ingest, roll up, and flush to an in-memory sink, and
the session service creates, renews, and sweeps leases before reporting health.

## System Modes and Diagnostics

`system.mam` exposes `run_system(mode="demo", payload=None)`:

- `validate` checks the registry and composition graph, then returns the inventory.
- `inventory` returns service metadata, guarantees, deterministic order, and capability ownership.
- `demo` runs the deterministic five-service lifecycle and returns lifecycle details, summary,
  clock state, runtime diagnostics, and a step-by-step trace. Supported payload keys are
  `clock_start`, `worker_items`, and `session_ttl`.

Validation diagnostics use stable codes such as `DUPLICATE_COMPONENT_ID`,
`DUPLICATE_LOCAL_CAPABILITY`, `CAPABILITY_CONFLICT`, `MISSING_GUARANTEES`, `EMPTY_CAPABILITIES`,
`UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET`,
`SELF_EDGE`, `DUPLICATE_EDGE`, `COMPONENT_CYCLE`, and `UNORDERED_COMPONENT`. Demo payload errors
are reported as `INVALID_PAYLOAD` or `INVALID_DEMO`. Runtime handlers record diagnostics such as
`WORKER_HANDLER_FAILED`, `WEBHOOK_RETRY_SCHEDULED`, `WEBHOOK_DEAD_LETTERED`,
`METRICS_FLUSH_FAILED`, `SCHEDULER_JOB_FAILED`, `SESSION_CAPACITY_EXHAUSTED`, and
`SESSION_EXPIRED` without stopping sibling services.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/service.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/service.mam
node ../../../cli/dist/index.js run modules/webhook-service.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`node ../../../cli/dist/index.js validate` validates the project and reports
`Project valid: 6 modules`.

## Quality Gates

- `system.mam` and every module validate with 0 errors, 0 warnings, and 0 info.
- The project validates all six modules, including the composition root.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of real threads,
  timers, network calls, or filesystem writes.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Service ids, dependency ids, capability ownership, contracts, guarantees, and requirements match
  `system.mam`.

## What You Will Learn

- Writing production-style `service` modules with explicit lifecycle, health, and drain semantics.
- Modeling bounded queues, cron schedules, webhook retries, metric rollups, and session leases with
  injected clocks and in-memory provider stubs.
- Composing five services into a validated acyclic system with structured diagnostics and traces.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Service templates](../../templates/service/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
