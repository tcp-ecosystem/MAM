# Resource Example

A complete MAM project that composes five production-oriented resource modules into one
deterministic reconciliation system. A `resource` is external state that the runtime does not own:
the module observes the provider, compares reality with desired state, computes a minimal plan,
applies it through an injected provider, and reports structured drift and diagnostics.

The five modules cover a managed queue, an object bucket, secret rotation metadata, DNS records,
and a compute cluster. All are stdlib-only Python 3.12+, deterministic, offline, and driven by
injected clocks and in-memory provider stubs so tests never touch real services, real time, or
secret material.

## Layout

```text
modules/examples/resource/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── resource.mam + resource.mam.md
    ├── bucket-resource.mam + bucket-resource.mam.md
    ├── secret-resource.mam + secret-resource.mam.md
    ├── dns-resource.mam + dns-resource.mam.md
    └── cluster-resource.mam + cluster-resource.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Responsibilities |
|------|-----------|------|------|--------------|------------------|
| `resource.mam` | `example-resource` | Managed Queue | resource | `observe`, `plan`, `reconcile`, `drift` | Reconcile broker queue depth with bounded production, drain reporting, and drift sampling |
| `bucket-resource.mam` | `example-bucket-resource` | Object Bucket Resource | resource | `inspect_bucket`, `plan_bucket`, `apply_bucket`, `bucket_diff` | Reconcile versioning, retention, and SHA-256 object digests with atomic ordered plans |
| `secret-resource.mam` | `example-secret-resource` | Secret Rotation Resource | resource | `inspect_secret`, `plan_rotation`, `rotate_secret`, `rotation_status` | Track metadata-only versions, rotate and retire through an injected clock, redact outputs |
| `dns-resource.mam` | `example-dns-resource` | DNS Record Resource | resource | `inspect_dns`, `plan_dns_changes`, `apply_dns_changes`, `dns_diff` | Validate A/AAAA/CNAME/TXT/MX records, diff zones, apply delete/update/create atomically |
| `cluster-resource.mam` | `example-cluster-resource` | Compute Cluster Resource | resource | `inspect_cluster`, `plan_scaling`, `apply_cluster_plan`, `cluster_drift` | Reconcile replicas and node template with bounded surge, drain timeout, and drift reports |

`system.mam` (`id: examples-resource`, type `system`) is the composition root. It maintains registry
metadata and contracts for every resource, validates unique ids and capability ownership, rejects
empty metadata, unknown or self requirements, dangling edges, self edges, duplicate edges, and
cycles, orders the pipeline deterministically, and runs a deterministic end-to-end reconciliation
with an ordered trace.

## Composition Order

```text
queue -> bucket -> secret -> dns -> cluster
```

1. **Managed Queue** converges broker depth first so downstream work has a stable source.
2. **Object Bucket Resource** reconciles versioning, retention, and object contents.
3. **Secret Rotation Resource** rotates and prunes metadata-only secret versions.
4. **DNS Record Resource** converges zone records before endpoints are referenced.
5. **Compute Cluster Resource** rolls out replicas and node templates within surge limits.

Each resource requires the previous resource in the chain, giving four directed edges and no
cycles. Every capability name is owned by exactly one resource; the system adds `compose`,
`inventory`, `orchestrate`, and `validate`.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` supports three modes:

- `validate` checks registry descriptors, capability ownership, requirements, edges, and cycles.
- `inventory` returns resource count, deterministic order, contracts, desired-state and provider
  metadata, guarantees, inputs, outputs, and capability ownership.
- `demo` runs the five-resource reconciliation offline with an injected clock, in-memory provider
  stubs, per-resource plans/applies, drift reports, diagnostics, and a trace. Optional payload keys
  (`clock_start`, `queue_depth`, `queue_desired_depth`, `queue_max_produce`, `queue_tolerance`, and
  resource names/zones) are validated before execution.

Structured diagnostics use stable codes such as `DUPLICATE_RESOURCE_ID`, `CAPABILITY_CONFLICT`,
`UNKNOWN_REQUIREMENT`, `DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `RESOURCE_CYCLE`,
`INVALID_PAYLOAD`, `INVALID_OPTIONS`, and runtime `*.over_target`, `*.applied`, `*.converged`, and
`*.not_converged` records. Failed runs return `status: error` with `errors` populated and never
return partial hidden state.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/resource.mam --format json
mam run modules/bucket-resource.mam --format json
mam run modules/secret-resource.mam --format json
mam run modules/dns-resource.mam --format json
mam run modules/cluster-resource.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/resource.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`validate` validates the project manifest and reports 6 modules (five resources plus the system).

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for `system.mam` and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Resource ids, dependency ids, capability ownership, contracts, and guarantees match `system.mam`.
- Demo reconciliation converges every resource and is byte-for-byte deterministic across runs.

## What You Will Learn

- Modeling external providers with desired state, observation, planning, atomic apply, and drift.
- Writing bounded reconciliation loops that never delete surplus state and respect surge limits.
- Keeping secret material out of models, diagnostics, and outputs through metadata-only handling.
- Composing resource modules with registry validation, deterministic ordering, and graph diagnostics.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Resource templates](../../templates/resource/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
