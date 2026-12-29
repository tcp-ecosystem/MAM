# Team Example

A complete MAM project that composes five production-oriented `team` modules into one
deterministic, offline lifecycle. A `team` is a group of agents with an explicit shape: who leads,
who reports to whom, what each role owns, and what every handoff guarantees. These five teams cover
research, incident response, code review, support escalation, and sales deal execution.

Every module and the composing `system.mam` root are stdlib-only Python 3.12+, deterministic, and
side-effect free. Timing comes from injected clocks, never the wall clock, and no code performs
network access, filesystem writes, environment lookups, or secret handling.

## Layout

```text
modules/examples/team/
|-- mam.toml
|-- README.md
|-- system.mam
|-- system.mam.md
`-- modules/
    |-- team.mam + team.mam.md
    |-- incident-team.mam + incident-team.mam.md
    |-- review-team.mam + review-team.mam.md
    |-- support-team.mam + support-team.mam.md
    `-- sales-team.mam + sales-team.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin. The `system.mam` root (id
`examples-team`, type `system`, version `2.0.0`) composes all five modules, validates their
registry and graph, reports inventory, and runs an end-to-end demo lifecycle.

## Modules

| File | Module ID | Name | Lead | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `team.mam` | `example-team` | Research Team | `planner` | `plan`, `delegate`, `compose` | Cited research with append-only handoffs and gap reporting |
| `incident-team.mam` | `example-incident-team` | Incident Response Team | `incident_commander` | `assign_roles`, `handoff_incident`, `coordinate_response`, `incident_report` | Severity-scaled roles, injected-clock SLA checkpoints, read-only actions |
| `review-team.mam` | `example-review-team` | Code Review Team | `review_lead` | `assign_reviewers`, `collect_reviews`, `resolve_review`, `review_report` | Risk-scored reviewer assignment, deadlines, checks, and decisions |
| `support-team.mam` | `example-support-team` | Support Escalation Team | `support_lead` | `triage_queue`, `escalate_case`, `handoff_case`, `support_report` | Tiered triage, upward escalation, redacted handoffs, SLA metrics |
| `sales-team.mam` | `example-sales-team` | Sales Deal Team | `sales_manager` | `qualify_lead`, `assign_deal`, `handoff_deal`, `pipeline_report` | Scorecard qualification, deal owners, stage artifacts, pipeline value |

Each module declares its own inputs, outputs, roles, reporting lines, handoff kinds, rules, tests,
and capabilities. The composing root mirrors every id, name, capability, lead, role, and handoff
kind in its registry and checks that ownership stays unique across the whole system.

## Composition and Team Lifecycle

The registry is one acyclic directed chain with unique capability ownership:

```text
example-team --answer--> example-incident-team --incident_handoff--> example-review-team
    --resolve_review--> example-support-team --handoff_case--> example-sales-team
```

| Stage | Module | Embedded Handler Order | Outbound Handoff |
|-------|--------|------------------------|------------------|
| 1 | `example-team` | `plan` -> `delegate` -> `compose` | `writer` -> `incident_commander`, kind `answer` |
| 2 | `example-incident-team` | `assign_roles` -> `coordinate_response` -> `handoff_incident` -> `incident_report` | `incident_commander` -> `review_lead`, kind `incident_handoff` |
| 3 | `example-review-team` | `assign_reviewers` -> `collect_reviews` -> `resolve_review` -> `review_report` | `review_lead` -> `support_lead`, kind `resolve_review` |
| 4 | `example-support-team` | `triage_queue` -> `escalate_case` -> `handoff_case` -> `support_report` | `support_lead` -> `sales_manager`, kind `handoff_case` or `support_report` |
| 5 | `example-sales-team` | `qualify_lead` -> `assign_deal` -> `handoff_deal` -> `pipeline_report` | `account_executive` -> stage recipient, kind `handoff_deal` |

The default demo tells one coherent story. The research team explains the authentication outage
and session key rotation with cited findings. The incident team assigns three `sev2` roles,
coordinates seven read-only actions, hands off to the review lead, and reports the incident as
within SLA. The review team scores the overlapping key-rotation change as critical risk, assigns
three reviewers, collects two approvals and one comment, and approves the change. The support team
triages three cases, escalates the premium token-rotation case from `tier1` to `tier2`, emits a
redacted handoff, and reports. The sales team qualifies the Northwind Robotics lead as tier A with
a score of 87, assigns three deal owners, hands off the proposal stage to `deal_desk`, and reports a
weighted pipeline value of `38250.0`.

The lifecycle clock starts at `2026-01-01T09:00:00Z` (or an injected `payload.start`) and advances
one minute per stage. Every stage receives the previous stage's outbound handoff; the system wraps
the native payload with `received` naming the inbound handoff kind, so the chain is auditable
without mutating native module artifacts. The support stage forwards its last case handoff to the
sales manager so enterprise renewal risk reaches the deal team; if no case was handed off, it emits
a `support_report` handoff with queue totals instead. The 19 embedded handlers correspond one-to-one
with the 19 declared module capabilities and are validated for missing or orphan handlers.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` is the public entry point:

| Mode | Behavior | Extra Output |
|------|----------|--------------|
| `validate` | Validate registry, team shapes, guarantees, handlers, stages, edges, and graph | `inventory` |
| `inventory` | Return module order, descriptors, team shapes, guarantees, and capability ownership | `inventory` |
| `demo` | Run all five stages with embedded handlers, injected clock, handoffs, and trace | `result`, `trace` |

Every result includes `status`, `mode`, `modules`, `order`, `capabilities`, `edges`,
`dependencies`, structured `diagnostics`, formatted `errors`, and `warnings`. Error results add a
`reason`. Demo results add `result.stages`, `result.handoffs`, `result.summary`, and a 19-step
`trace`; successful demos record an info diagnostic `LIFECYCLE_COMPLETE`. Unsupported modes raise
`SystemError`; invalid payloads return `status: "error"` with `INVALID_PAYLOAD` or `DEMO_ERROR`.

Validation covers duplicate module ids, duplicate local capabilities, capability ownership
conflicts, empty names, contracts, inputs, outputs, guarantees, team leads, roles, role
responsibilities, reporting lines, and handoff kinds, invalid versions, unknown/self/duplicate
requirements, missing/multiple/mismatched lead roles, invalid member reporting lines, lead
reporting cycles, missing or orphan handlers, stage mismatches, dangling edges, self edges,
duplicate edges, and cycles. Topological order is deterministic with lexicographic tie-breaking.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/team.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/examples/team/system.mam
node ../../../cli/dist/index.js run modules/team.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all six modules (five team modules plus the
`system.mam` composition root). The module-level `validate` command checks that `system.mam` has
zero errors, warnings, and info diagnostics.

## Quality Gates

- `mam validate` from this directory reports `Project valid: 6 modules`.
- Module validation reports 0 errors, 0 warnings, and 0 info for `system.mam` and every module.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of wall-clock reads.
- Extracted Python fences compile, and every test function under `## Tests` passes.
- Registry ids, names, capabilities, leads, roles, and handoff kinds match the five module twins.
- Demo runs are reproducible: identical payloads return identical results, diagnostics, and traces.

## What You Will Learn

- Designing explicit team shapes with one lead, clear reporting lines, and named handoff kinds.
- Writing deterministic multi-role flows with scorecards, SLA clocks, escalations, and reports.
- Composing five `team` modules under a single validated `system` root with unique ownership.
- Diagnosing registry, team-shape, handler, stage, and graph errors with stable codes.
- Running embedded handlers end-to-end and preserving traceable, non-mutating handoff chains.
- Keeping `.mam` sources and `.mam.md` twins byte-identical and projects offline-testable.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Team templates](../../templates/team/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
