# MAM Examples

Working example modules. Unlike [`../templates/`](../templates/), which are
starting points you fill in, everything here is a **complete, runnable module**
with real logic, real tests and a concrete domain.

Every folder follows the same layout, taken from [`advanced/`](./advanced):

```text
modules/examples/<folder>/
├── system.mam                 # composition root (type: system)
├── system.mam.md              # canonical twin
├── mam.toml                   # project manifest
└── modules/
    ├── example.mam            # the worked module
    └── example.mam.md         # byte-identical canonical twin
```

Each `.mam` has a byte-identical `.mam.md` twin, per the `full-mam.md` V1
specification in which `.mam.md` is the canonical module format.

## Coverage

All 19 `VALID_MODULE_TYPES` from `@mam/ast` are represented. Each type has a
folder at `modules/examples/<type>/` containing a worked example of that type.

| Type | Example | What it demonstrates |
|------|---------|----------------------|
| [`module`](./module) | Text Statistics, CSV Parser, JSON Transform, Date/Duration, Numeric Statistics | Pure deterministic transforms: parsing, rendering, diffing, calendar math, statistics |
| [`agent`](./agent) | Support Triage, Tier 1, Tier 2, On-Call, and QA agents | Role, goal, tool calls, escalation, stop reasons, and validated multi-agent handoffs |
| [`tool`](./tool) | Rate-Limited HTTP Fetcher, SQL Query, Scoped File Read, Web Search, Email Send Tools | Narrow typed contracts, token bucket, idempotency, sandboxed providers and guards |
| [`memory`](./memory) | Session, Working, Episodic, Preference, Fact Memory | Per-session scoping, TTL, retention, sensitive keys, timeline, preferences, and provenance |
| [`workflow`](./workflow) | Ledger ETL, Order Fulfillment, Data Sync, Content Review, Release Pipeline Workflows | `Workflow Definition` and `Step:` blocks, retries, compensation, deterministic reports |
| [`team`](./team) | Research, Incident Response, Code Review, Support Escalation, Sales Deal Teams | Roles, delegation, handoff records, escalation, deterministic team reports |
| [`policy`](./policy) | Data Access, Retention, Rate/Quota, Content Safety, RBAC Policies | Explainable allow/deny rules, redaction, retention deadlines, quotas, risk classification, role authorization |
| [`system`](./system) | Order Processing, Fulfillment, Billing, Approval, Notification Systems | `Modules` and `System Definition`, composition, compensation, deterministic reports |
| [`service`](./service) | Worker Health, Webhook Delivery, Metrics Aggregation, Scheduler, Session Lease Services | Lifecycle states, health, graceful drain, deterministic timers, deliveries, leases |
| [`component`](./component) | Cache, Rate Limiter, Retry Policy, Circuit Breaker | Contract-bearing resilience components with injected clocks and validated composition |
| [`resource`](./resource) | Managed Queue, Bucket, Secret Rotation, DNS, Compute Cluster | External providers, desired-state reconciliation, drift reports, injected clocks |
| [`interface`](./interface) | Paginated Search, Batch, Streaming, Upload, Command Interfaces | Opaque cursors, async batches, event streams, resumable uploads, long-running commands, version negotiation |
| [`contract`](./contract) | Schema Evolution, Webhook Delivery, Idempotency Key, Cursor Pagination | Guarantees, compatibility windows, breaking-change policies, and family version audit |
| [`extension`](./extension) | Formatter, Lifecycle Hook, Validator, Provider, Command Extension Points | Hook contracts, host API ranges, deterministic priority, discovery, and invocation |
| [`runtime`](./runtime) | Sandboxed Step Runner, DAG Workflow Runtime, Sandbox Pool, Artifact Store, Scheduler | Isolation context, budgets, lifecycle, deterministic task execution, artifacts, and scheduling |
| [`package`](./package) | Package Manifest, Lockfile, Publisher, Installer Plan, Compatibility Matrix | Contents, dependency ranges, checksums, install layout, release flows, and upgrade conflicts |
| [`repository`](./repository) | Document Store, Branch/Merge, Release Tag, Pack Index, Audit Log Repositories | Content addressing, layouts, versioning strategy, deterministic ids, ownership, history integrity |
| [`documentation`](./documentation) | Versioned API Reference, Changelog, Runbook, ADR, Docs Index | Audience, structure, freshness, ownership, release notes, operations, and decision records |
| [`plugin`](./plugin) | Report Banner Plugin | `Lifecycle`, `Extensions`, `Pointcuts`, intercepting a call site |

## Example systems

Every folder is a complete **system**: `system.mam` composes the modules in
`modules/`. The single-type folders compose one worked example each; these
folders compose several:

| Folder | Composes |
|--------|----------|
| [`basic/`](./basic) | Six production utility modules: calculator, hello, password-gen, string-utils, temperature, text-transform |
| [`advanced/`](./advanced) | Agent, api-gateway, data-pipeline, knowledge-graph, monitoring-agent, multi-agent-debate, workflow |
| [`core/`](./core) | Production core anatomy: metadata, configuration, module, workflow |
| [`plugins/`](./plugins) | custom-section, export-plugin, memory-plugin, runtime-plugin, validation-plugin |
| [`security-system/`](./security-system) | recon, analyzer, reporter |
| [`scenarios/`](./scenarios) | Production scenario modules: authentication, bug-hunter, data_pipeline, hello, memory, planner, prompt, rag, security, workflow |

## File format

Examples use the canonical frontmatter from `plan-doc/full-mam.md`:

```yaml
---
# MAM Metadata
id: example-tool
name: Rate-Limited HTTP Fetcher
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  One or more lines of folded description.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool

dependencies: []

capabilities:
  - fetch

permissions:
  filesystem:
    - read
---
```

The `# MAM Metadata` marker is kept, and metadata groups are separated by one
blank line exactly as the specification shows.

Every example then carries the full V1 surface: `Purpose`, `Inputs`, `Outputs`,
`Capabilities`, `Rules`, `Workflow` (with a Mermaid diagram), `Python`, `Tests`
(Input/Expected plus a `test_*` function), `Examples` and `References`.

## Conventions

- **Examples run.** The Python, Tests and Examples blocks concatenate into a
  script that executes cleanly and passes every assertion. This is verified, not
  assumed.
- **Examples are concrete.** No `example-provider` placeholders — the templates
  folder owns generic scaffolding, so examples pick a real domain instead.
- **`type` always matches the folder.** The compiler's `checkModuleType`
  validates against `VALID_MODULE_TYPES`, so a module in `examples/tool/`
  declares `type: tool`.
- **Capability is what, workflow is when.** A module's capability list and its
  Mermaid diagram must not contradict each other.
- **The diagram is a view, not a second source of truth.** If the prose and the
  Python change, the diagram changes with them.
- **Examples link back to templates.** Each `## References` points at the
  matching `../../../templates/<type>/` folder (three levels up from
  `modules/examples/<folder>/modules/`), so a reader can go from a working
  example to the starting point.

## Related

- [`../templates/`](../templates) — starter templates for all 19 types
- [`../../plan-doc/full-mam.md`](../../plan-doc/full-mam.md) — the `.mam` format specification
