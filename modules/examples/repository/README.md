# Repository Example

A complete, production-oriented MAM project that composes five repository modules into one
deterministic system. The modules cover the core lifecycle of a content-addressed document
repository: immutable document commits, branch refs and merge classification, annotated release
tags, canonical packfiles with reachability garbage collection, and an append-only hash-chained
audit log.

All five modules and the `system.mam` composition root are stdlib-only Python 3.12+, offline,
deterministic, and pure in-memory. Content, commit, tag, pack, and audit hashes use SHA-256;
time-dependent behavior (audit timestamps) uses an injected clock. No network calls, filesystem
writes, secrets, or real clock reads occur during validation, inventory, or demo execution.

## Layout

```text
modules/examples/repository/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── repository.mam + repository.mam.md
    ├── branch-repository.mam + branch-repository.mam.md
    ├── tag-repository.mam + tag-repository.mam.md
    ├── pack-repository.mam + pack-repository.mam.md
    └── audit-repository.mam + audit-repository.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin. `system.mam` (`id: examples-repository`,
type `system`) is the composition root that owns registry metadata, graph validation, inventory
reporting, and the end-to-end lifecycle demo.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `repository.mam` | `example-repository` | Document Store Repository | repository | `commit`, `read_blob`, `checkout` | Content-addressed blobs, immutable commits, path and ownership checks, checkout by ref |
| `branch-repository.mam` | `example-branch-repository` | Branch and Merge Repository | repository | `create_branch`, `merge_branches`, `branch_history`, `delete_branch` | Branch refs, merge classification and conflicts, history walks, protected/checked-out deletion rules |
| `tag-repository.mam` | `example-tag-repository` | Release Tag Repository | repository | `create_tag`, `resolve_tag`, `list_tags`, `verify_tag` | Immutable SemVer annotated tags, checksums folded into repository anchors, lookup, verification |
| `pack-repository.mam` | `example-pack-repository` | Pack Index Repository | repository | `write_pack`, `verify_pack`, `read_pack_index`, `gc_packs` | Canonical sorted packs, checksum trailers, offset index, corruption diagnostics, reachability GC |
| `audit-repository.mam` | `example-audit-repository` | Repository Audit Log | repository | `append_audit`, `query_audit`, `verify_chain`, `audit_summary` | Append-only hash chain, injected clock, tamper/truncation detection, filters, pagination, summaries |

Each module has type `repository`, declares its own capabilities and rules, and contains executable
tests covering success paths, determinism, validation failures, and integrity checks.

## Composition and Lifecycle Order

The system composes the five modules through declared `requires` dependencies in one acyclic chain:

```text
example-repository -> example-branch-repository -> example-tag-repository
                   -> example-pack-repository    -> example-audit-repository
```

- `example-repository` is the foundation: documents are stored by SHA-256 content address and
  commits are immutable snapshots moving `trunk` or a feature line forward.
- `example-branch-repository` manages movable refs over immutable commits, classifies merges as
  `up_to_date`, `fast_forward`, `three_way`, or `conflict`, lists reachable history, and refuses
  unsafe deletions.
- `example-tag-repository` pins registered commits with immutable SemVer annotated tags and checks
  tag metadata checksums against stored anchors.
- `example-pack-repository` packs typed objects into deterministic sorted streams with trailer
  checksums, builds offset indexes, and computes reachability-based keep/drop/repack plans.
- `example-audit-repository` records lifecycle events in an append-only hash chain using an
  injected clock and verifies links, hashes, anchors, and optional external expectations.

The deterministic topological order is `example-repository`, `example-branch-repository`,
`example-tag-repository`, `example-pack-repository`, `example-audit-repository`.

## System Modes and Diagnostics

`system.mam` exposes `run_system(mode="demo", payload=None)` plus `MODULES`, `CAPABILITIES`,
`EDGES`, `REPOSITORIES`, `validate_registry()`, `validate_edges()`, `validate_composition()`,
`topological_order()`, `inventory()`, and `run_lifecycle(options)`.

| Mode | Behavior |
|------|----------|
| `validate` | Validates registry, descriptors, capability ownership, requirements, edges, and acyclicity; returns metadata plus `inventory` |
| `inventory` | Returns the same validated composition with descriptor guarantees, lifecycle order, and capability ownership per capability |
| `demo` | Runs a deterministic end-to-end lifecycle across all five modules and returns stage outputs, checks, trace, errors, and diagnostics |

Demo payload options are `author` (default `mam-team`), `branch` (default `feature/lifecycle`),
`tag` (default `v1.0.0`), `clock_start` (default `1000`), and `clock_step` (default `10`). The demo
performs content-addressed commits, blob reads, isolated checkouts, branch creation, a clean
three-way merge, history listing, safe branch deletion, tag creation/resolution/listing/verification,
pack writing/verification/indexing, reachability GC with deterministic repack, audit appends with the
injected clock, filtered querying, summary aggregation, and chain verification.

Structured diagnostic codes include `DUPLICATE_REPOSITORY_ID`, `DUPLICATE_LOCAL_CAPABILITY`,
`CAPABILITY_CONFLICT`, `EMPTY_*`, `UNKNOWN_REQUIREMENT`, `SELF_REQUIREMENT`, `DANGLING_EDGE_SOURCE`,
`DANGLING_EDGE_TARGET`, `SELF_EDGE`, `DUPLICATE_EDGE`, `REPOSITORY_CYCLE`, `INVALID_PAYLOAD`,
`INVALID_REQUEST`, and `LIFECYCLE_FAILURE`. Unknown modes raise `SystemError`.

## Commands

From this directory (`modules/examples/repository`):

```text
mam validate
mam build
mam run modules/repository.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate system.mam
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/branch-repository.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports 6 modules (the system root plus five module files).

## Quality Gates

- `node cli/dist/index.js validate modules/examples/repository/system.mam` reports 0 errors, 0
  warnings, and 0 info.
- Project validation from this folder reports `Project valid: 6 modules`, including the `system.mam`
  composition root.
- Every `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python fences execute in document order.
- Module ids, dependency names, capability ownership, and system metadata match the module
  frontmatter and `system.mam` registry.

## What You Will Learn

- Designing content-addressed storage and immutable commit snapshots with SHA-256 identities.
- Implementing deterministic branch, three-way merge, history, and safe deletion semantics.
- Building annotated SemVer release tags with canonical checksums and anchor verification.
- Writing deterministic packfile serialization, integrity verification, offset indexing, and
  reachability garbage collection.
- Constructing append-only hash-chained audit logs with injected clocks, queries, and summaries.
- Composing typed MAM modules into a validated, acyclic system with structured diagnostics,
  deterministic inventory, and traced end-to-end demo execution.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Repository templates](../../templates/repository/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM system composition](../../../spec/SPEC.mam)
- [Repository README](../../../README.md)
