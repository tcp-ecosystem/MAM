# Plugins Example

A complete MAM project that composes five production plugin modules into one deterministic,
offline, stdlib-only Python 3.12+ plugin host. Each module models a real extension surface — custom
Mermaid sections, validation rules, in-memory backends, runtime contexts, and document exporters —
with structured errors, explicit permissions, host API compatibility ranges, and deterministic
outputs.

## Layout

```text
modules/examples/plugins/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── custom-section.mam + custom-section.mam.md
    ├── validation-plugin.mam + validation-plugin.mam.md
    ├── memory-plugin.mam + memory-plugin.mam.md
    ├── runtime-plugin.mam + runtime-plugin.mam.md
    └── export-plugin.mam + export-plugin.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `custom-section.mam` | `custom-section` | Custom Section | plugin | `register-section`, `validate-section`, `render-section` | Mermaid section registry, structural diagnostics, and markdown/HTML rendering |
| `validation-plugin.mam` | `validation-plugin` | Validation Plugin | plugin | `check-rules`, `check-security` | Namespaced business and security rule evaluation with risk levels |
| `memory-plugin.mam` | `memory-plugin` | Memory Plugin | plugin | `store`, `retrieve`, `expire` | Namespaced in-memory backends with TTL, eviction, and injected clock |
| `runtime-plugin.mam` | `runtime-plugin` | Runtime Plugin | plugin | `execute-code`, `report-capabilities` | Deno, Bun, and WebAssembly contexts with permission-aware execution plans |
| `export-plugin.mam` | `export-plugin` | Export Plugin | plugin | `export-html`, `export-pdf`, `export-docx` | Validated HTML, PDF-style, and DOCX-style exports with checksums |

`system.mam` (`id: system`, type `system`) is the composition root. It declares contracts,
guarantees, lifecycle stages, hooks, inputs, outputs, permissions, and host API ranges for all five
plugins, validates the lifecycle graph, reports inventory, and runs the end-to-end lifecycle demo.

## Plugin Architecture

Every plugin module declares `type: plugin`, structured permissions, host API compatibility ranges,
and capabilities in frontmatter. The reference Python implementations are deterministic and pure:
no network calls, filesystem writes, process spawning, real clock reads, random values, or
environment inspection. Credential findings report locations and line numbers without echoing
matched values.

The composed host lifecycle follows a strict dependency chain:

```text
custom-section -> validation-plugin -> memory-plugin -> runtime-plugin -> export-plugin
```

- `custom-section` owns section registration, validation, rendering, and host compatibility checks
  for Mermaid content.
- `validation-plugin` owns business and security rule checks, including secret scanning, risky API
  detection, URL scheme checks, and permission declaration validation.
- `memory-plugin` owns namespaced backend state with injected-clock TTL expiration, capacity
  eviction, canonical JSON payloads, and `memory.read`/`memory.write` grants.
- `runtime-plugin` owns runtime context reports and deterministic execution plans that never spawn
  processes; `execute-code` requires `exec.allowed` and reports `spawned: false`.
- `export-plugin` owns document validation, content negotiation, safe filenames, and HTML,
  PDF-style, and DOCX-style exports; all exports require `filesystem.write`.

Each capability set is unique to its owning plugin, the composition edges contain no cycles, and
the topological order is deterministic.

## System Modes and Diagnostics

`run_system(mode, payload)` supports three modes:

- `validate`: checks the registry and graph without running plugins and returns the inventory.
- `inventory`: reports plugin contracts, guarantees, lifecycle stages, hooks, required permissions,
  host ranges, requirements, capability ownership, and hook ownership.
- `demo`: validates the composition, then runs the embedded reference handlers across all five
  plugins in lifecycle order and records a structured `trace` with 16 steps.

Demo payload options are `host_api_version` (default `1.4.0`), `grants` (defaults to all declared
permissions), and `accept` (default content negotiation header). Demo mode exercises section
registration, valid and invalid diagram validation, markdown and HTML rendering, business and
security rule checks, memory store/retrieve/expire with clock advancement, runtime capability
filtering and execution planning, HTML/PDF/DOCX exports, permission enforcement, and host API
compatibility. `denied_probes` records deterministic `permission_denied` results on empty grants.

Validation diagnostics use stable codes including `DUPLICATE_PLUGIN_ID`, `DUPLICATE_LOCAL_CAPABILITY`,
`CAPABILITY_CONFLICT`, `EMPTY_*`, `MISSING_*`, `INVALID_VERSION`, `INVALID_HOST_API_RANGE`,
`UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DUPLICATE_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `PLUGIN_CYCLE`, and `UNORDERED_PLUGIN`.
Plugin errors use structured codes such as `permission_denied`, `invalid_section`, `invalid_ttl`,
`backend_full`, `invalid_limit`, `secret_detected`, `invalid_document`, and `unsupported_format`.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/custom-section.mam --format json
mam run modules/validation-plugin.mam --format json
mam run modules/memory-plugin.mam --format json
mam run modules/runtime-plugin.mam --format json
mam run modules/export-plugin.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/custom-section.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`validate` validates the project and reports `Project valid: 6 modules` (the five plugin modules
plus the system entry). `build` writes the configured Python target output under `dist/`.

## Quality Gates

- `validate system.mam` reports 0 errors, 0 warnings, and 0 info.
- `node ../../../cli/dist/index.js validate` reports `Project valid: 6 modules`.
- Every `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and free of external side effects.
- System tests cover registry and graph failure modes, validate/inventory modes, end-to-end demo
  behavior, determinism, permission denials, host compatibility, and payload errors.
- Module ids, dependency versions, capability ownership, and lifecycle metadata match `system.mam`.

## What You Will Learn

- Designing plugin contracts with permissions, host API ranges, lifecycle hooks, and guarantees.
- Implementing deterministic custom sections, validation rules, memory backends, runtime planning,
  and document exports without external dependencies.
- Composing plugins into an acyclic host lifecycle with graph diagnostics and inventory reporting.
- Testing capability ownership, permission enforcement, host compatibility filters, and
  byte-identical `.mam`/`.mam.md` source pairs.

## Related

- [Plugins system module](./system.mam)
- [Custom Section](./modules/custom-section.mam)
- [Validation Plugin](./modules/validation-plugin.mam)
- [Memory Plugin](./modules/memory-plugin.mam)
- [Runtime Plugin](./modules/runtime-plugin.mam)
- [Export Plugin](./modules/export-plugin.mam)
- [Examples index](../README.md)
- [Plugin example](../plugin/README.md)
- [Plugin templates](../../templates/plugin/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM full specification](../../../plan-doc/full-mam.md)
- [Repository README](../../../README.md)
