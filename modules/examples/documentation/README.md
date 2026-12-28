# Documentation Example

A complete MAM project that composes five documentation modules into one validated lifecycle
system. Documentation is treated as typed, verifiable material rather than a folder of prose: every
page has an owner and a review date, every published endpoint carries a source fingerprint, every
release records its semantic-versioning impact, every decision keeps its alternatives and
supersession links, and every runbook is scored for operational readiness.

All five modules are stdlib-only Python 3.12+, deterministic, offline, and free of filesystem or
network side effects. The composition root, `system.mam`, validates the registry and graph, reports
an inventory, and runs a 19-step end-to-end lifecycle demo with an ordered trace.

## Layout

```text
modules/examples/documentation/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── docs-index.mam + docs-index.mam.md
    ├── documentation.mam + documentation.mam.md
    ├── changelog.mam + changelog.mam.md
    ├── adr.mam + adr.mam.md
    └── runbook.mam + runbook.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `docs-index.mam` | `example-docs-index` | Documentation Index and Ownership Register | documentation | `index_documents`, `find_orphans`, `ownership_report`, `staleness_report` | Inventory, link graph, ownership coverage, injected-clock staleness |
| `documentation.mam` | `example-documentation` | Versioned API Reference | documentation | `index_endpoints`, `compare_versions`, `report_drift` | Published endpoint index, version diff, fingerprint-based drift |
| `changelog.mam` | `example-changelog` | Release Changelog Documentation | documentation | `record_change`, `classify_change`, `group_release`, `render_changelog` | Typed change entries, semver impact, release grouping, Markdown rendering |
| `adr.mam` | `example-adr` | Architecture Decision Record Documentation | documentation | `validate_adr`, `classify_status`, `link_decisions`, `render_adr` | Decision validation, lifecycle status, supersession link graph, rendering |
| `runbook.mam` | `example-runbook` | Operational Runbook Documentation | documentation | `validate_runbook`, `build_checklist`, `render_runbook`, `readiness_report` | Procedure validation, checklists, readiness scoring, Markdown rendering |

`system.mam` (`id: examples-documentation`, type `system`, version `2.0.0`) is the composition root.
It declares all five module dependencies at `>=2.0.0`, exposes the system capabilities `compose`,
`inventory`, `orchestrate`, and `validate`, and provides these modes:

- `validate` — check module ids, unique capability ownership, non-empty metadata and guarantees,
  known requirements, edges, and the acyclic graph, then return the composition and inventory.
- `inventory` — report module count, deterministic order, contract metadata, guarantees, inputs,
  outputs, requirements, and capability ownership.
- `demo` — run the deterministic lifecycle across all five modules with embedded reference handlers
  consistent with the module contracts. The default injected clock is `2025-12-01` with a
  180-day review threshold; payload keys `today` and `max_age_days` override them.

The system rejects duplicate module ids, duplicate local capabilities, capability ownership
conflicts, empty fields, invalid versions, unknown or self requirements, dangling edges, self edges,
duplicate edges, and composition cycles with stable structured diagnostic codes.

## Lifecycle Order

The registry defines one acyclic chain; each module requires the previous stage:

```text
docs-index -> documentation -> changelog -> adr -> runbook
```

1. `example-docs-index` establishes the inventory, owners, link graph, and review freshness.
2. `example-documentation` indexes the published API version, diffs versions, and reports drift.
3. `example-changelog` classifies and groups the release changes, then renders the changelog.
4. `example-adr` validates decision records, classifies status, and resolves supersession links.
5. `example-runbook` validates the procedure, scores readiness, builds the checklist, and renders.

The deterministic topological order is therefore
`example-docs-index`, `example-documentation`, `example-changelog`, `example-adr`,
`example-runbook`. The demo records one trace entry per exercised capability (19 steps total) and
returns `result.healthy: true` for the clean baseline scenario.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/docs-index.mam --format json
mam run modules/documentation.mam --format json
mam run modules/changelog.mam --format json
mam run modules/adr.mam --format json
mam run modules/runbook.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/documentation.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

To validate only the composition root from the repository root:

```text
node cli/dist/index.js validate modules/examples/documentation/system.mam
```

`mam validate` validates the project and reports `Project valid: 6 modules` (the system root plus
the five composed modules).

## Quality Gates

- `mam validate` and the single-file system validation report 0 errors, 0 warnings, and 0 info.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of ambient clock reads
  and filesystem side effects.
- Test functions under `## Tests` pass when Python blocks execute in document order, covering valid
  composition, invalid metadata, graph failure modes, modes, payload errors, and every reference
  handler.
- Module ids, names, capability ownership, dependency ids, and lifecycle order match the registry in
  `system.mam`.
- The project validates as six modules: the `examples-documentation` system plus the five modules.

## What You Will Learn

- Modeling documentation as validated modules: ownership registers, API references, changelogs,
  architecture decision records, and operational runbooks.
- Building a deterministic composition root with explicit contracts, guarantees, requirements, and
  directed edges.
- Diagnosing duplicate ids, capability ownership conflicts, unknown requirements, dangling or
  duplicate edges, and cycles with structured diagnostics.
- Running a deterministic end-to-end lifecycle with structured results, traces, diagnostics, and
  rendered Markdown.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM specification source](../../../spec/SPEC.mam)
- [Repository README](../../../README.md)
