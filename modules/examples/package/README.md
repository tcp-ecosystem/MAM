# Package Example

A complete MAM project that composes five package lifecycle modules into one deterministic,
offline system. Together they model the path from a published artifact to a verified release:
the manifest describes bytes and dependency ranges, the lockfile pins a reproducible resolution,
the compatibility matrix checks environments and upgrades, the installer plans a safe layout,
and the publisher prepares an ordered release.

All five modules and the composing system are stdlib-only Python 3.12+, deterministic,
offline, and free of filesystem or network side effects. The system is rooted at `system.mam`
(`id: examples-package`, type `system`) and exposes `validate`, `inventory`, and `demo` through
`run_system(...)`.

## Layout

```text
modules/examples/package/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── package.mam + package.mam.md
    ├── lockfile.mam + lockfile.mam.md
    ├── compatibility.mam + compatibility.mam.md
    ├── installer.mam + installer.mam.md
    └── publisher.mam + publisher.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `package.mam` | `example-package` | Summarizer Package Manifest | `package` | `resolve`, `verify`, `describe` | Published files, half-open ranges, SHA-256 digests, install layout |
| `lockfile.mam` | `example-lockfile` | Dependency Lockfile Package | `package` | `freeze_lockfile`, `verify_lockfile`, `diff_lockfile`, `describe_lockfile` | Deterministic resolution, pinned checksums, verification, diff, description |
| `compatibility.mam` | `example-package-compat` | Package Compatibility Matrix | `package` | `evaluate_range`, `check_environment`, `conflict_report`, `upgrade_plan` | SemVer ranges, environment checks, conflict matrix, ordered upgrades |
| `installer.mam` | `example-package-installer` | Package Installer Plan | `package` | `plan_install`, `verify_layout`, `permission_audit`, `rollback_plan` | Safe target layout, layout verification, permissions, rollback order |
| `publisher.mam` | `example-package-publisher` | Package Publisher Manifest | `package` | `build_manifest`, `validate_artifacts`, `compute_checksums`, `release_plan` | Checksums, artifact validation, publication manifest, release plan |

`system.mam` (`id: examples-package`, type `system`) is the composition root. It maintains
descriptors with contracts, integrity metadata, guarantees, inputs, outputs, and requirements;
validates duplicate ids, duplicate local capabilities, capability ownership conflicts, empty
fields, invalid versions, unknown or self requirements, dangling or duplicate edges, and
cycles; orders modules deterministically; reports an inventory; and runs the demo lifecycle.

## Composition and Package Lifecycle

The system uses a fixed, acyclic lifecycle chain:

```text
example-package -> example-lockfile -> example-package-compat
                -> example-package-installer -> example-package-publisher
```

- `example-package` has no requirements.
- `example-lockfile` requires `example-package`.
- `example-package-compat` requires `example-lockfile`.
- `example-package-installer` requires `example-package-compat`.
- `example-package-publisher` requires `example-package-installer`.

All nineteen module capabilities and the four system capabilities (`compose`, `inventory`,
`orchestrate`, `validate`) are unique. Descriptor digests and the composition digest use
canonical compact JSON with SHA-256.

## System Modes and Diagnostics

| Mode | Payload | Result |
|------|---------|--------|
| `validate` | none | Validated composition, topological order, inventory, diagnostics |
| `inventory` | none | Module metadata, contracts, guarantees, descriptor digests, capability ownership |
| `demo` | optional `environment`, `install_prefix`, `channel` | Per-stage lifecycle outputs, structured diagnostics, errors, and numbered trace |

`demo` defaults to a clean environment (`mam-runtime` 1.5.0, `httpx` 0.27.2, `pydantic` 2.6.1),
`/opt/mam` as install prefix, and `stable` channel. It exercises all nineteen capabilities:
manifest verify/resolve/describe, lockfile freeze/verify/diff/describe, compatibility
range/environment/conflict/upgrade, installer plan/layout/audit/rollback, and publisher
checksums/artifact validation/manifest/release plan.

Invalid modes raise `SystemError`. Invalid payloads return `status: error` with an
`INVALID_PAYLOAD` error string. Failed lifecycle stages produce structured diagnostics naming
the module, return `status: error`, and preserve outputs from unaffected stages. All outputs
are deterministic and side-effect free.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/package.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/package.mam
node ../../../cli/dist/index.js run modules/package.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all six composed modules (`system.mam` plus
the five modules under `modules/`).

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python fences execute in document order.
- Module ids, dependency ids, capability ownership, and lifecycle edges match `system.mam`.

## What You Will Learn

- Writing concrete `package` modules for manifests, lockfiles, compatibility, installers, and publishing.
- Validating package registries and dependency graphs with deterministic structured diagnostics.
- Composing five lifecycle stages into one offline system with digests, inventory, and trace.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Package templates](../../templates/package/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM machine specification](../../../spec/SPEC.mam)
- [MAM full guide](../../../plan-doc/full-mam.md)
- [Repository README](../../../README.md)
