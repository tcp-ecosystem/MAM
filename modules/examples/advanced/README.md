# Advanced MAM Project

A multi-file MAM project that composes seven production-oriented example modules into one
deterministic system. The modules cover agent orchestration, API gateway behavior, ETL data
processing, knowledge graphs, monitoring and alerting, structured multi-agent debate, and a
content workflow with parallel enrichment.

Every module is a complete, self-contained MAM document with frontmatter metadata, MAM DSL
declarations, a Mermaid workflow, a stdlib-only Python 3.12+ reference implementation, runnable
tests, examples, conformance requirements, and failure-mode guidance.

## Layout

```text
modules/examples/advanced/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── agent.mam + agent.mam.md
    ├── api-gateway.mam + api-gateway.mam.md
    ├── data-pipeline.mam + data-pipeline.mam.md
    ├── knowledge-graph.mam + knowledge-graph.mam.md
    ├── monitoring-agent.mam + monitoring-agent.mam.md
    ├── multi-agent-debate.mam + multi-agent-debate.mam.md
    └── workflow.mam + workflow.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Type | Focus |
|------|-----------|------|-------|
| `agent.mam` | `research-agent` | system | Planner, Researcher, and Writer workflow with tools, memory, and policy |
| `api-gateway.mam` | `api-gateway` | system | Token validation, sliding-window rate limits, route matching, metrics hooks |
| `data-pipeline.mam` | `data-pipeline` | workflow | Extract, transform, validate, load, and report stages with diagnostics |
| `knowledge-graph.mam` | `knowledge-graph` | workflow | Entity/relation extraction, graph storage, queries, and traversal |
| `monitoring-agent.mam` | `monitoring-agent` | system | Metrics collection, rolling statistics, anomaly detection, and alerts |
| `multi-agent-debate.mam` | `multi-agent-debate` | system | Advocate, Opponent, and Judge protocol with scoring and transcript |
| `workflow.mam` | `content-pipeline` | workflow | Content ingestion, classification, summarization, sentiment, and merge |

`system.mam` (`id: system`) is the composition root. It validates the declared graph — unique
module ids, known dependencies, no dangling edges, no cycles, deterministic topological order —
and reports the composed modules, capabilities, and edges through `run_system(...)`.

## Dependency Flow

```text
content-pipeline -> data-pipeline -> monitoring-agent -> api-gateway
content-pipeline -> knowledge-graph -> multi-agent-debate -> research-agent
                        ^
                        └── system composes all seven modules
```

The dependency graph is acyclic; `system.mam` refuses to run if ids, edges, or ordering are invalid.

## Commands

From this directory, using a built CLI:

```text
mam validate
mam validate modules/api-gateway.mam
mam build
mam run modules/agent.mam --format json
```

From a repository checkout with the CLI built locally:

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/api-gateway.mam
```

`mam validate` validates the whole project and reports all eight composed modules.

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for every module and for the project.
- Each module has a byte-identical `.mam` / `.mam.md` pair.
- Python fences are stdlib-only Python 3.12+ and execute deterministically without network access.
- Test functions under `## Tests` pass when Python blocks are executed in document order.
- Frontmatter identities, capability names, dependency ids, and MAM DSL declarations are preserved.

## What You'll Learn

- Composing multi-file MAM systems with `mam.toml` and a `system.mam` root.
- Declaring `module`, `agent`, `workflow`, `tool`, `memory`, and `policy` constructs.
- Writing production reference implementations with typed data models and structured diagnostics.
- Validating module graphs and handoff contracts before execution.
- Pairing executable `.mam` modules with human-readable `.mam.md` twins.

## Related

- [Examples index](../README.md)
- [Agent example](../agent/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
