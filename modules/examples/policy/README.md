# Policy Example

A complete MAM project that composes five policy modules into one deterministic, explainable
policy evaluation lifecycle. A `policy` module runs before the thing it governs: it answers a
narrow allow, deny, classify, or redact question and always returns a reason so a decision can be
audited instead of routed around.

The five modules cover role based access, content safety, rate and quota, data retention, and
record-level data access. All are stdlib-only Python 3.12+, deterministic, offline, and driven by
injected clocks so tests never depend on wall-clock time, the network, or filesystem writes.

## Layout

```text
modules/examples/policy/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── access-policy.mam + access-policy.mam.md
    ├── content-policy.mam + content-policy.mam.md
    ├── rate-policy.mam + rate-policy.mam.md
    ├── retention-policy.mam + retention-policy.mam.md
    └── policy.mam + policy.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Type | Name | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `access-policy.mam` | `example-access-policy` | policy | Role Based Access Policy | `bind_role`, `authorize_action`, `effective_permissions`, `access_report` | Role hierarchy, scoped bindings, wildcard permissions, and deny-overrides-allow |
| `content-policy.mam` | `example-content-policy` | policy | Content Safety Policy | `scan_text`, `classify_risk`, `safety_decision`, `sanitize_text` | Deterministic sensitive-pattern scanning, risk levels, and allow/redact/deny decisions |
| `rate-policy.mam` | `example-rate-policy` | policy | Rate and Quota Policy | `check_quota`, `quota_status`, `apply_override`, `policy_report` | Stateless fixed-window quotas with soft and hard limits and scoped overrides |
| `retention-policy.mam` | `example-retention-policy` | policy | Data Retention Policy | `classify_record`, `retention_deadline`, `assess_disposal`, `audit_retention` | Catalogue classification, deadlines, legal holds, and disposal review |
| `policy.mam` | `example-policy` | policy | Data Access Policy | `evaluate`, `explain`, `redact` | Ordered allow and deny rules over role clearance and classification |

`system.mam` (`id: examples-policy`, type `system`) is the composition root. It validates the
module registry and lifecycle graph, detects duplicate ids, duplicate local capabilities,
capability ownership conflicts, empty metadata fields, unknown or self requirements, dangling,
self, or duplicate edges, and cycles, then reports metadata and runs an end-to-end policy
lifecycle with embedded reference handlers.

## Composition and Lifecycle

The composed lifecycle is a single acyclic chain. Each module requires the preceding module, so
the deterministic topological order is:

```text
access-policy -> content-policy -> rate-policy -> retention-policy -> policy
```

1. **Role Based Access Policy** admits the subject for the requested resource and action.
2. **Content Safety Policy** scans payload text, classifies risk, decides allow/redact/deny, and
   sanitizes matched spans.
3. **Rate and Quota Policy** applies scoped overrides and evaluates projected usage against soft
   and hard limits with the injected clock.
4. **Data Retention Policy** classifies records, computes deadlines, blocks disposal on legal
   holds, and audits a bounded record batch.
5. **Data Access Policy** evaluates ordered clearance and classification rules, explains the
   verdict, and redacts fields above the actor's clearance.

The registry declares one owner per capability across all five modules plus four system
capabilities: `compose`, `inventory`, `orchestrate`, and `validate`.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` supports three deterministic modes:

| Mode | Behavior |
|------|----------|
| `validate` | Validates the registry and graph, returns diagnostics, order, dependencies, and inventory |
| `inventory` | Returns module contracts, enforcement points, guarantees, inputs, outputs, and capability ownership |
| `demo` | Runs the five-module lifecycle with an injected clock and returns stages, reasons, trace, and verdict |

Demo output is `status: ok` when every gate allows, `status: denied` when a policy gate denies the
request, and `status: error` for invalid payload shapes or scenarios. Each mode returns structured
`diagnostics`, `errors`, and `warnings`; demo also returns an ordered `trace` and per-stage reasons.
The default demo payload exercises redaction, an active quota override, a disposal-eligible record,
a legal hold, and an active retention record. All results are reproducible and offline.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/access-policy.mam --format json
mam run modules/policy.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/policy.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

From the repository root, validate the composition root directly:

```text
node cli/dist/index.js validate modules/examples/policy/system.mam
```

`mam validate` validates the project and reports all six modules: the five policy modules and the
`system.mam` composition root.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Module ids, dependency ids, names, capability ownership, and contracts match `system.mam`.
- Demo traces traverse every module in the documented topological order and include reasons.

## What You Will Learn

- Writing concrete `policy` modules with explicit decisions, reasons, and structured diagnostics.
- Implementing RBAC, content safety scanning, quota evaluation, retention assessment, and
  record-level access control with ordered rules and redaction.
- Composing policies into a validated acyclic lifecycle with contracts, enforcement points, and
  unique capability ownership.
- Keeping `.mam` sources and `.mam.md` twins byte-identical and demo output deterministic.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Policy templates](../../templates/policy/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM system composition specification](../../../spec/SPEC.mam)
- [Repository README](../../../README.md)
