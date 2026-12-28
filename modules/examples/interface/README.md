# Interface Example

A complete MAM project that composes five versioned API interface contracts into one deterministic
system. An `interface` is a promise: callers code against the response shape, field meaning,
versioning policy, and failure codes rather than a particular implementation. Each module here
publishes a strict, offline-exercisable contract for a different stage of an API lifecycle:
paginated search, streaming events, resumable uploads, asynchronous batches, and long-running
commands.

All five modules and the composing system are stdlib-only Python 3.12+, deterministic, offline, and
driven by injected integer clocks, so tests never touch the network, wall time, or external state.

## Layout

```text
modules/examples/interface/
├── mam.toml
├── README.md
├── system.mam + system.mam.md
└── modules/
    ├── interface.mam + interface.mam.md
    ├── streaming.mam + streaming.mam.md
    ├── upload.mam + upload.mam.md
    ├── batch.mam + batch.mam.md
    └── command.mam + command.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `interface.mam` | `example-interface` | Paginated Search Interface | `interface` | `search`, `describe`, `negotiate_version` | Versioned search envelope, opaque cursors, bounded page size, compatibility promise |
| `streaming.mam` | `example-streaming-interface` | Streaming Events Interface | `interface` | `open_stream`, `next_events`, `resume_stream`, `describe_stream` | Bounded event buffers, Last-Event-ID resume, heartbeat timing and ordered delivery |
| `upload.mam` | `example-upload-interface` | Resumable Upload Interface | `interface` | `create_upload`, `upload_chunk`, `complete_upload`, `upload_status` | Deterministic sessions, ordered chunks, base64 and digest validation, sliding expiry |
| `batch.mam` | `example-batch-interface` | Batch Operations Interface | `interface` | `submit_batch`, `batch_status`, `cancel_batch`, `describe_batch` | Asynchronous state machine, ordered item aggregation, partial failures, reasoned cancellation |
| `command.mam` | `example-command-interface` | Command Execution Interface | `interface` | `execute_command`, `command_status`, `cancel_command`, `describe_commands` | Request-id idempotency, registry validation, clock-derived states, cancellation |

`system.mam` (`id: examples-interface`, type `system`) is the composition root. It composes all five
interfaces, validates their metadata and dependency graph, reports an inventory, and runs a
deterministic end-to-end lifecycle demo with embedded reference handlers.

## Composition Graph

Dependency direction follows the API interface lifecycle chain, where each contract requires the
one before it:

```text
command -> batch -> upload -> streaming -> interface
```

Requirements are declared on the later interfaces, so the deterministic build and execution order
is the reverse:

```text
interface -> streaming -> upload -> batch -> command
```

`EDGES` records `interface -> streaming -> upload -> batch -> command` as directed prerequisite
edges. `system.mam` rejects duplicate ids, duplicate local capabilities, capability ownership
conflicts, empty metadata fields, invalid or unpublished contract versions, unknown requirements,
dangling edges, self edges, duplicate edges, and dependency cycles.

The system exposes three modes through `run_system(mode="demo", payload=None)`:

- `validate`: validates the registry and graph, returning diagnostics and the inventory.
- `inventory`: reports contracts, guarantees, compatibility policies, inputs, outputs, and unique
  capability ownership.
- `demo`: runs a deterministic lifecycle across all five interfaces, exercising search pagination
  and version negotiation, stream open/deliver/resume/heartbeat, upload create/chunk/complete/status,
  batch submit/poll/run/cancel, and command execute/status/replay/cancel/failure. It returns
  structured `result`, `errors`, `diagnostics`, and an ordered `trace`.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/interface.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/command.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all six modules: the `system.mam` composition root
plus the five interface modules.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` source has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Interface ids, dependency ids, capability ownership, capability names, and lifecycle order match
  `system.mam`.
- Demo output is deterministic across repeated runs and uses no network or filesystem writes.

## What You'll Learn

- Writing versioned `interface` modules with explicit envelopes, stable error codes, and additive
  compatibility policies.
- Implementing strict validation for cursors, pagination bounds, event frames, chunk digests,
  batch item ordering, and idempotency fingerprints.
- Modeling state machines with injected clocks, reasoned cancellation, expiry, and detached copies.
- Composing interface contracts into a validated system with deterministic graph checks, inventory
  reporting, and a traceable end-to-end lifecycle demo.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Interface templates](../../templates/interface/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
