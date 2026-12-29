# System Example

A complete MAM project that composes five production-oriented system modules into one
deterministic order lifecycle. A `system` module is a composition root: it declares the
contracts, guarantees, requirements, and dependency graph of its parts, validates that graph
before doing any work, and exposes a single deterministic entry point (`run_system`) over
injected clocks and pure in-memory state.

The five modules cover order processing, fulfillment, billing, approval, and notification.
Every module is stdlib-only Python 3.12+, deterministic, offline, and free of network or
filesystem side effects.

## Layout

```text
modules/examples/system/
|--  mam.toml
|--  README.md
|--  system.mam
|--  system.mam.md
`--  modules/
    |--  system.mam + system.mam.md
    |--  fulfillment-system.mam + fulfillment-system.mam.md
    |--  billing-system.mam + billing-system.mam.md
    |--  approval-system.mam + approval-system.mam.md
    `--  notification-system.mam + notification-system.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin. `system.mam` (`id:
examples-system`, type `system`) is the composition root for the folder and declares all five
modules as `>=2.0.0` dependencies.

## Modules

| File | Module ID | Name | Capabilities | Contract focus |
|------|-----------|------|--------------|----------------|
| `modules/system.mam` | `example-system` | Order Processing System | `validate_order`, `charge_order`, `fulfil_order`, `orchestrate` | Order validation, charge capture, fulfillment orchestration, trace |
| `modules/fulfillment-system.mam` | `example-fulfillment-system` | Fulfillment Pipeline System | `reserve_inventory`, `pack_shipment`, `dispatch_shipment`, `fulfillment_report` | Atomic holds, deterministic packing, carrier dispatch, compensation |
| `modules/billing-system.mam` | `example-billing-system` | Billing and Invoice System | `calculate_invoice`, `apply_payment`, `issue_refund`, `billing_report` | Integer-cent invoices, payments, capped refunds, ledger |
| `modules/approval-system.mam` | `example-approval-system` | Approval Workflow System | `submit_request`, `decide_request`, `escalate_request`, `approval_report` | Threshold stages, role decisions, SLA escalation, audit |
| `modules/notification-system.mam` | `example-notification-system` | Notification Dispatch System | `compose_message`, `route_notification`, `deliver_notification`, `notification_report` | Safe templates, routing, retry delivery, deduplication |

`system.mam` validates the registry for duplicate module ids, duplicate local capabilities,
capability ownership conflicts, empty contracts/guarantees/requirements, unknown or self
requirements, dangling/self/duplicate edges, and cycles. It owns four system capabilities:
`compose`, `inventory`, `orchestrate`, and `validate`. All twenty module capabilities have
exactly one owner across the five modules.

## Composition and Order Lifecycle

The validated composition graph is a deterministic, acyclic chain:

```text
example-system -> example-fulfillment-system -> example-billing-system
               -> example-approval-system -> example-notification-system
```

The topological order matches the chain and is reported in both `validate` and `inventory`
modes. The demo mode executes the business lifecycle across all five modules in this order:

```text
validate_order -> charge_order -> submit_request -> escalate_request
  -> decide_request (manager, finance) -> reserve_inventory -> pack_shipment
  -> dispatch_shipment -> fulfil_order -> calculate_invoice -> apply_payment
  -> issue_refund -> compose_message -> route_notification -> deliver_notification
  -> fulfillment_report -> billing_report -> approval_report -> notification_report
```

The default demo order `ORD-2001` totals `75000` cents (five units at `15000` cents), selects
both approval stages, escalates the overdue manager stage to the director role, dispatches one
package, collects full payment, issues a `5000` cent goodwill refund, and delivers one
transactional email. Every step is recorded in an ordered `trace`, and every module report is
returned under `result.reports`.

Packing failures release the inventory hold; dispatch failures cancel packing and then release
inventory. A refused stage stops later stages and returns structured diagnostics without
partial success. All timestamps come from the injected deterministic clock.

## System Modes and Diagnostics

| Mode | Purpose | Result |
|------|---------|--------|
| `validate` | Validate registry metadata, ownership, edges, and graph acyclicity | Composition report plus inventory |
| `inventory` | Report modules, contracts, guarantees, requirements, ownership, edge counts | Structured inventory report |
| `demo` | Run the end-to-end lifecycle with embedded capability handlers | `result` with stages, reports, trace, diagnostics |

Demo payload keys are `order`, `preferences`, `refund_cents`, `carrier`, and
`simulate_escalation`. Unknown keys, non-object payloads, invalid carriers, negative refunds,
or non-boolean escalation flags return `status: error` with `INVALID_PAYLOAD` errors. Invalid
orders return `status: rejected` with structured diagnostics such as `INVALID_ITEMS`,
`CREDIT_LIMIT`, `INSUFFICIENT_STOCK`, `REFUND_EXCEEDS_PAID`, or `UNKNOWN_CARRIER`.

| Diagnostic Code | Meaning |
|-----------------|---------|
| `DUPLICATE_MODULE_ID`, `DUPLICATE_LOCAL_CAPABILITY` | Registry repeats an id or local capability |
| `CAPABILITY_CONFLICT` | One capability is owned by two modules |
| `EMPTY_CONTRACT`, `EMPTY_GUARANTEES`, `EMPTY_REQUIREMENTS` | Module descriptor is incomplete |
| `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT` | Dependency does not reference a valid peer |
| `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE` | Composition edge is invalid |
| `MODULE_CYCLE` | Dependency graph is cyclic |
| `INVALID_PAYLOAD`, `SYSTEM_ERROR` | Demo input or wiring is invalid |

## Commands

From this directory:

```text
mam validate
mam build
mam run system.mam --format json
mam run modules/system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate system.mam
node ../../../cli/dist/index.js run system.mam --format json
node ../../../cli/dist/index.js run modules/system.mam --format json
```

From the repository root, validate the module directly:

```text
node cli/dist/index.js validate modules/examples/system/system.mam
```

`mam validate` (or the local CLI `validate` in this directory) validates the project and reports
`Project valid: 6 modules`: the five modules under `modules/` plus the composition root.

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for `system.mam` and every module.
- The project validates as 6 modules: the root plus the five canonical module pairs.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and use injected clocks.
- All test functions under `## Tests` pass when Python blocks execute in document order.
- Registry ids, names, capabilities, guarantees, requirements, and edges match `system.mam`.
- Demo results, traces, ledger entries, hashes, and timestamps are deterministic across runs.

## What You Will Learn

- Writing a production `system` composition root with descriptors and explicit contracts.
- Validating capability ownership, dependency metadata, edges, and acyclic graph order.
- Wiring four capabilities per module into one deterministic cross-module lifecycle.
- Compensating failed fulfillment work in reverse order and confirming stock restoration.
- Keeping integer-cent billing, approval SLAs, and notification delivery purely in memory.
- Exposing structured modes, diagnostics, reports, and traces through one entry point.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [System templates](../../templates/system/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
