# Security System Example

A complete MAM project that composes three production-oriented modules into one deterministic,
authorized-only security reconnaissance pipeline. The example is designed for defensive,
scope-bound assessment planning: it validates authorization scope, discovers only disclosed
in-scope assets, ranks rule-based findings with evidence, and renders a byte-stable report with
credential redaction.

All code is stdlib-only Python 3.12+, deterministic, and offline. The modules and system declare
network and filesystem permissions for host adapters, but every reference handler operates strictly
on caller-provided data: no live scanning, DNS resolution, sockets, file reads or writes, process
spawning, randomness, or wall-clock time.

## Layout

```text
modules/examples/security-system/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── recon.mam + recon.mam.md
    ├── analyzer.mam + analyzer.mam.md
    └── reporter.mam + reporter.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `recon.mam` | `recon` | Recon | `module` | `discover` | Authorized-scope asset discovery with normalized provenance, deduplication, and diagnostics |
| `analyzer.mam` | `analyzer` | Analyzer | `module` | `analyze` | Deterministic rule-based analysis producing ranked findings with evidence and confidence |
| `reporter.mam` | `reporter` | Reporter | `module` | `report` | Deterministic markdown and canonical JSON reporting with credential redaction |

Each module is independently runnable and also consumed by the system root:

- **Recon** normalizes an apex scope, filters seeds, declared assets, and provider candidates to
  that scope and optional allowlist, enforces depth limits, sanitizes metadata, and emits sorted
  assets, skipped entries, diagnostics, and statistics.
- **Analyzer** applies built-in rules for asset exposure, administrative and non-production labels,
  deep discovery, expired or disabled TLS, sensitive ports, and end-of-life technology, then ranks
  findings by severity, confidence, asset name, and rule id.
- **Reporter** validates findings, sorts them deterministically, computes exact severity counts,
  redacts credential-like values by default, and produces both markdown and canonical JSON.

The modules declare their own capability sets (`discover`, `analyze`, `report`). Analyzer declares
a dependency on Recon (`>=2.0.0`) and Reporter declares a dependency on Analyzer (`>=2.0.0`).

## Composition Pipeline

```text
recon (discover) -> analyzer (analyze) -> reporter (report)
         |                    |                    |
    in-scope assets     ranked findings     markdown + JSON report
```

`system.mam` (`id: system`, type `system`, version `2.0.0`) is the composition root. Its frontmatter
declares dependencies on `recon`, `analyzer`, and `reporter` at `>=2.0.0` and the system capabilities
`compose`, `inventory`, `orchestrate`, and `validate`. It embeds descriptors with contracts,
authorized-scope guarantees, inputs, outputs, requirements, and composition edges, then derives the
fixed edge chain:

```text
recon -> analyzer -> reporter
```

The system validates the registry and graph before running anything:

- Duplicate module ids and duplicate local capabilities are rejected.
- Capability ownership conflicts and claims against reserved system capabilities are rejected.
- Empty descriptor fields (id, name, type, contract, inputs, outputs, guarantees, capabilities)
  and invalid module versions are diagnosed.
- Unknown and self requirements are diagnosed.
- Dangling edge sources or targets, self edges, duplicate edges, and malformed edges are diagnosed.
- Cycles in requirements or edges produce `MODULE_CYCLE` plus `UNORDERED_MODULE`; the deterministic
  lexicographic topological order is `recon`, `analyzer`, `reporter`.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` supports three modes:

| Mode | Behavior |
|------|----------|
| `validate` | Validates the registry and graph, returns composition diagnostics plus the structured inventory |
| `inventory` | Returns the validated composition and inventory of module metadata, guarantees, ownership, and order |
| `demo` | Runs the embedded Recon, Analyzer, and Reporter handlers in dependency order and returns `result`, `summary`, and `trace` |

Demo payload keys: `scope`, `depth`, `seeds`, `declared_assets`, `allowlist`, `rules`,
`min_confidence`, `report_title`, `generated_at`, `redact`, and `strict`. The default authorized
scenario uses `example.com` at depth `3` with seeded and declared in-scope assets plus one refused
out-of-scope seed; it yields 5 assets, 1 skipped seed, and 13 ranked findings (5 high, 4 medium,
4 low). Passing `scope` alone derives a deterministic scenario relative to that normalized scope.

Every result is structured and deterministic:

- `status` is `ok` or `error`, with `mode`, `modules`, `order`, `capabilities`, `edges`,
  `dependencies`, `diagnostics`, `errors`, and `warnings` always present.
- Successful demo runs include `result` (recon, analyze, report, trace, summary), `summary`, and
  `trace` steps for `recon`, `analyzer`, and `reporter`.
- Invalid modes raise `SystemError` (a `ValueError`).
- Invalid payload shapes or unknown keys return `status: "error"` with `INVALID_PAYLOAD` errors.
- Invalid demo scenarios return `status: "error"` with `reason`, `error_type`, and an
  `INVALID_SCENARIO` error, without partial results.

Key diagnostics and errors across the project include `DUPLICATE_MODULE_ID`, `DUPLICATE_LOCAL_CAPABILITY`,
`CAPABILITY_CONFLICT`, `EMPTY_*`, `MISSING_GUARANTEES`, `INVALID_MODULE_VERSION`, `UNKNOWN_REQUIREMENT`,
`SELF_REQUIREMENT`, `DUPLICATE_REQUIREMENT`, `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET`,
`SELF_EDGE`, `DUPLICATE_EDGE`, `MALFORMED_EDGE`, `MODULE_CYCLE`, `UNORDERED_MODULE`, `INVALID_PAYLOAD`,
and `INVALID_SCENARIO`. Reference pipeline diagnostics include `SEED_OUT_OF_SCOPE`, `SEED_INVALID`,
`SEED_NOT_ALLOWLISTED`, `DECLARED_OUT_OF_SCOPE`, `PROVIDER_ERROR`, `CANDIDATE_DEPTH_EXCEEDED`,
`ASSET_OUT_OF_SCOPE`, `ASSET_INVALID`, and `REPORT_REDACTED`.

## Scope and Authorization

- Only assess domains you own or have explicit written authorization to test. The example is a
  defensive demonstration, not a scanning engine or authorization grant.
- Scope must be a bare ASCII DNS apex name such as `example.com`; schemes, ports, paths, wildcards,
  whitespace, and single-label names are rejected.
- Out-of-scope seeds are refused and listed in `skipped` with a diagnostic; out-of-scope declared or
  provider candidates are rejected with diagnostics. Strict mode raises `OutOfScopeError` instead.
- Optional allowlists further restrict accepted seeds and candidates to exact or subdomain matches.
- Discovery is limited to caller-supplied seeds, declared assets, and optional provider stubs; no
  real network, DNS, filesystem, or process activity occurs in the reference handlers.
- Metadata is sanitized and bounded, provider exception text is never echoed, and reports redact
  credential-like values (assignments, authorization headers, URL userinfo, PEM blocks, JWTs, cloud
  access keys, and common token prefixes) by default. Use `redact=False` only for trusted pipelines.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/recon.mam --format json
mam run modules/analyzer.mam --format json
mam run modules/reporter.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js run modules/recon.mam --format json
node ../../../cli/dist/index.js run modules/analyzer.mam --format json
node ../../../cli/dist/index.js run modules/reporter.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project manifest and reports all four modules (the system root plus
the three composed modules).

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` source has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of side effects.
- Test functions under `## Tests` pass when Python fences execute in document order.
- Registry ids, names, capabilities, dependencies, and guarantees match the module frontmatter and
  `system.mam`.
- Demo output is deterministic across repeated calls, report counts match rendered findings, and
  out-of-scope candidates never appear in results.

## What You Will Learn

- Writing scope-bound, deterministic `module` contracts for discovery, analysis, and reporting.
- Composing modules into a validated system with explicit descriptors, guarantees, requirements,
  edges, and structured diagnostics.
- Detecting registry failures and graph cycles with a deterministic topological order.
- Running an offline end-to-end demo with embedded reference handlers, redaction, and a trace.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Module templates](../../templates/module/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM design notes](../../../plan-doc/full-mam.md)
- [Repository README](../../../README.md)
