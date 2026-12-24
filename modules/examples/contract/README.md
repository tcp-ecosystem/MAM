# Contract Example

A complete MAM project that composes four API contract modules into one validated contract family.
A `contract` is an agreement between producers and consumers: it fixes message shapes, guarantees,
compatibility windows, and the rules under which breaking changes are allowed. These contracts are
stdlib-only Python 3.12+, deterministic, offline, and auditable without network access.

## Layout

```text
modules/examples/contract/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── schema-evolution-contract.mam + schema-evolution-contract.mam.md
    ├── webhook-contract.mam + webhook-contract.mam.md
    ├── idempotency-contract.mam + idempotency-contract.mam.md
    └── contract.mam + contract.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Capabilities | Agreement |
|------|-----------|------|--------------|-----------|
| `schema-evolution-contract.mam` | `example-schema-evolution-contract` | Schema Evolution Contract | `validate_schema`, `classify_change`, `assess_evolution`, `migration_plan` | Field, version, and migration rules for schema changes |
| `webhook-contract.mam` | `example-webhook-contract` | Webhook Delivery Contract | `build_event`, `verify_event`, `delivery_schedule`, `assess_delivery` | Signed event envelopes, retries, ordering, and acknowledgements |
| `idempotency-contract.mam` | `example-idempotency-contract` | Idempotency Key Contract | `validate_key`, `claim_request`, `complete_request`, `replay_request` | Key scoping, request fingerprints, replay, conflicts, retention |
| `contract.mam` | `example-contract` | Cursor Pagination Contract | `build_page`, `validate_cursor`, `assess_compatibility` | Page envelopes, opaque cursors, and compatibility windows |

`system.mam` (`id: examples-contract`, type `system`) is the composition root. It validates the
contract registry and composition graph, detects duplicate ids, duplicate capability ownership,
invalid contracts or windows, unknown requirements, dangling edges, self edges, and cycles, then
reports metadata and audits producer/consumer compatibility across all four contracts.

## Contract Family Order

```text
schema-evolution -> webhook -> idempotency -> pagination
                       |
                    system validation + compatibility audit
```

Each contract publishes majors 1 and 2 with a one-major compatibility window. The audit rejects a
consumer that is ahead of its producer, a consumer more than one major behind, and versions whose
major is not published.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/contract.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js run modules/webhook-contract.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all five composed modules.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Contract ids, dependency ids, capability ownership, guarantees, and compatibility metadata match
  `system.mam`.

## What You Will Learn

- Writing concrete `contract` modules with explicit guarantees and breaking-change policies.
- Modeling schema evolution, signed webhooks, idempotent writes, and cursor pagination agreements.
- Validating contract families and auditing version compatibility deterministically.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract templates](../../templates/contract/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
