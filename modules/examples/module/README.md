# Module Example

A complete MAM example project that composes five independent pure `module` modules into one
deterministic, offline system. Each module is a small, contract-bearing capability set with
structured validation errors, no state between calls, and no network or filesystem side effects.
`system.mam` is the composition root: it validates the registry and composition graph, reports an
inventory, and runs a deterministic end-to-end CSV, JSON, date, statistics, and text pipeline.

## Overview

The project demonstrates the full `module` example shape: a project manifest, a composing
`system.mam` with its byte-identical `.mam.md` twin, and five module pairs under `modules/`.
Every module is stdlib-only Python 3.12+, deterministic, and safe to retry, cache, or replay.

The system enforces unique module ids, unique capability ownership, non-empty metadata, known
requirements, valid directed edges, and an acyclic graph before any mode executes. Demo mode uses
embedded reference handlers that match the five module contracts and records one ordered trace
step per capability.

## Layout

```text
modules/examples/module/
|-- mam.toml
|-- README.md
|-- system.mam
|-- system.mam.md
`-- modules/
    |-- csv-parser.mam + csv-parser.mam.md
    |-- json-transform.mam + json-transform.mam.md
    |-- date-utils.mam + date-utils.mam.md
    |-- stats-utils.mam + stats-utils.mam.md
    `-- module.mam + module.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `modules/csv-parser.mam` | `example-csv-parser` | CSV Parser Module | module | `parse_csv`, `detect_dialect`, `render_csv`, `validate_table` | Dialect detection, parsing, validation, rendering |
| `modules/json-transform.mam` | `example-json-transform` | JSON Transform Module | module | `flatten_json`, `unflatten_json`, `diff_json`, `validate_json_value` | JSON validation, flattening, reconstruction, diff |
| `modules/date-utils.mam` | `example-date-utils` | Date and Duration Module | module | `parse_iso_date`, `add_duration`, `format_date`, `business_days` | ISO dates, durations, formatting, business days |
| `modules/stats-utils.mam` | `example-stats-utils` | Numeric Statistics Module | module | `compute_mean`, `compute_median`, `compute_percentile`, `describe_samples` | Descriptive statistics and percentile methods |
| `modules/module.mam` | `example-module` | Text Statistics | module | `analyze`, `summarize` | Text metrics and canonical one-line summary |

`system.mam` (`id: examples-module`, type `system`) composes all five modules, depends on every
module id at `>=2.0.0`, and owns the system capabilities `compose`, `inventory`, `orchestrate`,
and `validate`. Each module capability name is unique across the registry.

## Composition Pipeline

The composition graph is a deterministic chain derived from each module's prerequisite:

```text
example-csv-parser -> example-json-transform -> example-date-utils
                   -> example-stats-utils -> example-module
```

Topological order is fixed:

1. `example-csv-parser` detects the dialect, parses a CSV document, validates the table, and
   renders canonical CSV.
2. `example-json-transform` validates the derived dataset, flattens and reconstructs it,
   and diffs it against an expected document.
3. `example-date-utils` parses an ISO date, adds an ISO duration with calendar clamping,
   formats it, and counts business days excluding holidays.
4. `example-stats-utils` computes mean, median, percentile, and a full descriptive summary.
5. `example-module` analyzes the report text and returns the canonical summary line.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` supports:

- `validate` checks the registry and graph and returns diagnostics and inventory.
- `inventory` returns module count, order, contracts, purity, inputs, outputs, requirements,
  capability ownership, handler names, and edges.
- `demo` runs all five pipeline stages with embedded reference handlers and returns structured
  stage results plus an 18-step trace. Supported payload keys are `csv`, `expected`, `date`,
  `duration`, `end_date`, `holidays`, `samples`, `percentile`, and `method`.

Validation failures use stable codes: `DUPLICATE_MODULE_ID`, `DUPLICATE_LOCAL_CAPABILITY`,
`CAPABILITY_CONFLICT`, `EMPTY_MODULE_NAME`, `EMPTY_CONTRACT`, `EMPTY_FOCUS`, `EMPTY_PURITY`,
`EMPTY_INPUTS`, `EMPTY_OUTPUTS`, `EMPTY_CAPABILITIES`, `UNKNOWN_REQUIREMENT`,
`SELF_REQUIREMENT`, `DUPLICATE_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `MODULE_CYCLE`, and `UNORDERED_MODULE`.
Invalid demo input returns `status: error`, formatted `errors`, and a structured diagnostic,
never partial results. Unknown modes raise `SystemError` (a `ValueError`).

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/module.mam --format json
mam run modules/csv-parser.mam --format json
mam run modules/json-transform.mam --format json
mam run modules/date-utils.mam --format json
mam run modules/stats-utils.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally:

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/module.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all six modules.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python fences execute in document order.
- Module ids, dependency ids, capability ownership, and contracts match `system.mam`.
- Demo mode produces identical results for identical payloads and no filesystem side effects.

## What You Will Learn

- Writing self-contained pure `module` modules with typed validation and structured diagnostics.
- Implementing CSV parsing and rendering, JSON transforms, ISO date arithmetic, statistics,
  and text metrics using only the Python standard library.
- Composing modules through a typed registry with contract metadata and deterministic ordering.
- Diagnosing duplicate ids, capability conflicts, dangling edges, and cycles before execution.
- Running a deterministic, traceable pipeline from a MAM `system` module.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Full MAM guide](../../../plan-doc/full-mam.md)
- [Repository README](../../../README.md)
