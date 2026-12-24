# Agent Example

A complete multi-agent support system built from five concrete `agent` modules and a composing
`system.mam` root. Each agent has a narrow role, a bounded tool set, explicit escalation rules,
and a deterministic stopping condition. No model calls or network access are used: the examples
focus on the contract an agent must honour, the evidence it produces, and the conditions under
which it hands work to another agent.

## Layout

```text
modules/examples/agent/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── agent.mam + agent.mam.md          # Support Triage Agent
    ├── tier1-agent.mam + tier1-agent.mam.md
    ├── tier2-agent.mam + tier2-agent.mam.md
    ├── oncall-agent.mam + oncall-agent.mam.md
    └── qa-agent.mam + qa-agent.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Role | Capabilities |
|------|-----------|------|------|--------------|
| `agent.mam` | `example-agent` | Support Triage Agent | Support Triage | `classify`, `assess_urgency`, `plan`, `explain` |
| `tier1-agent.mam` | `example-tier1-agent` | Tier 1 Resolution Agent | Tier 1 Resolution | `resolve`, `draft_reply`, `verify_resolution` |
| `tier2-agent.mam` | `example-tier2-agent` | Tier 2 Technical Investigator | Tier 2 Investigation | `investigate`, `collect_evidence`, `propose_fix` |
| `oncall-agent.mam` | `example-oncall-agent` | On-Call Incident Commander | Incident Commander | `declare_incident`, `contain`, `coordinate`, `close_incident` |
| `qa-agent.mam` | `example-qa-agent` | Quality Review Agent | Quality Reviewer | `review`, `score_decision`, `flag_regression`, `report` |

`system.mam` (`id: examples-agent`, type `system`) composes all five modules. It validates the
dependency and handoff graph, detects duplicate ids, unknown dependencies, dangling edges, and
cycles, then runs a deterministic triage → specialist → QA review pipeline through `run_system`.

## Routing Model

- `sev1` and `sev2` tickets escalate and route to the On-Call Incident Commander.
- `sev3` and technical tickets route to Tier 2 Technical Investigation.
- `sev4` routine tickets route to Tier 1 Resolution.
- Every specialist outcome is audited by the Quality Review Agent before completion.

## Commands

From this directory:

```text
mam validate
mam validate modules/tier1-agent.mam
mam run modules/agent.mam
```

From a repository checkout with the CLI built locally:

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/qa-agent.mam
```

`mam validate` validates the project and reports all six composed modules.

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for every module and for the project.
- Each `.mam` has a byte-identical `.mam.md` twin in the same folder.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Agent ids, dependency ids, capability names, and output contracts match `system.mam`.

## What You'll Learn

- Writing concrete `agent` modules with role, goal, tools, permissions, and stop reasons.
- Designing deterministic classification, escalation, investigation, and incident protocols.
- Auditing routing decisions with a QA agent using scoring and regression checks.
- Composing agents into a validated system with explicit handoff contracts.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Advanced multi-module project](../advanced/README.md)
- [Agent templates](../../templates/agent/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
