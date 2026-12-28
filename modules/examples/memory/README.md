# Memory Example

A complete MAM project that composes five memory modules into one deterministic, offline system.
Each module models one tier of agent memory: a short-lived working buffer, an append-only episodic
timeline, a revisioned preference store, a confidence-scored fact store, and durable session turns.
All five share the same safety boundaries: entries are scoped to one session, expire against an
injected clock, stay bounded by explicit retention policies, and refuse sensitive substrings
(`password`, `token`, `api_key`, `secret`) before reading the clock or mutating state.

Every module is stdlib-only Python 3.12+, deterministic, offline, and free of network or
filesystem side effects. `system.mam` (`id: examples-memory`, type `system`) is the composition
root: it validates the registry and lifecycle graph, reports an inventory, and runs a deterministic
end-to-end demo across all five reference handlers with a full trace.

## Layout

```text
modules/examples/memory/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── working-memory.mam + working-memory.mam.md
    ├── episodic-memory.mam + episodic-memory.mam.md
    ├── preference-memory.mam + preference-memory.mam.md
    ├── fact-memory.mam + fact-memory.mam.md
    └── memory.mam + memory.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Type | Capabilities | Focus |
|------|-----------|------|------|--------------|-------|
| `modules/working-memory.mam` | `example-working-memory` | Working Memory Buffer | `memory` | `push_item`, `peek_recent`, `clear_session`, `buffer_stats` | Bounded per-session FIFO scratchpad with lazy TTL expiry |
| `modules/episodic-memory.mam` | `example-episodic-memory` | Episodic Memory Log | `memory` | `append_event`, `read_timeline`, `search_events`, `prune_events` | Append-only per-session event timeline with importance, tags, and pruning |
| `modules/preference-memory.mam` | `example-preference-memory` | Preference Memory Store | `memory` | `set_preference`, `get_preference`, `clear_preference`, `preference_snapshot` | Revisioned per-session canonical JSON preferences with oldest-updated eviction |
| `modules/fact-memory.mam` | `example-fact-memory` | Semantic Fact Memory | `memory` | `assert_fact`, `query_facts`, `retract_fact`, `confidence_report` | Confidence-scored subject-predicate-value facts with revisioned deduplication |
| `modules/memory.mam` | `example-memory` | Session Memory | `memory` | `write`, `recall`, `forget`, `purge_expired` | Durable per-session conversation turns with TTL, oldest-live eviction, and idempotent purge |

## Lifecycle Chain

The system composes the modules in a single acyclic lifecycle chain. Each module depends on the
previous tier, so topological order is deterministic:

```text
working-memory -> episodic-memory -> preference-memory -> fact-memory -> session-memory
       |                |                    |                   |               |
  active context   what happened      settings             beliefs        durable turns
       +----------------+--------------------+-------------------+---------------+
                                        system trace + checks
```

- `EDGES`: `working -> episodic`, `episodic -> preference`, `preference -> fact`, `fact -> session`.
- `MODULES`: module ids in registry order (`example-working-memory`, `example-episodic-memory`,
  `example-preference-memory`, `example-fact-memory`, `example-memory`).
- `CAPABILITIES`: the 20 unique module capabilities plus system capabilities `compose`,
  `inventory`, `orchestrate`, and `validate`.

## System Modes and Diagnostics

`run_system(mode="demo", payload=None)` returns a structured result with `status`, `mode`,
`modules`, `order`, `capabilities`, `edges`, `dependencies`, `diagnostics`, `errors`, and
`warnings`.

| Mode | Behavior |
|------|----------|
| `validate` | Runs registry and graph validation, includes the structured inventory, and reports all diagnostics |
| `inventory` | Returns module contracts, scopes, guarantees, retention policies, sensitive keys, inputs, outputs, dependencies, edges, and capability ownership |
| `demo` | Runs a deterministic end-to-end lifecycle with an injected clock, session isolation, sensitive-key refusals, TTL expiry, FIFO retention eviction, revisioning, confidence reporting, and idempotent maintenance; returns `result` snapshots, `checks`, and a 74-step `trace` |

Demo payload keys: `session_id`, `other_session_id`, and `clock_start`. Both session ids must be
non-empty strings of at most 128 characters without NUL and must differ; `clock_start` must be a
finite number. Unknown keys and invalid values return structured `INVALID_PAYLOAD` or
`INVALID_OPTIONS` errors.

Validation diagnostics use stable codes: `EMPTY_MODULE_ID`, `DUPLICATE_MODULE_ID`,
`EMPTY_MODULE_NAME`, `EMPTY_CONTRACT`, `EMPTY_SCOPE`, `MISSING_GUARANTEES`,
`INVALID_RETENTION`, `MISSING_SENSITIVE_KEYS`, `EMPTY_CAPABILITIES`,
`DUPLICATE_LOCAL_CAPABILITY`, `EMPTY_INPUTS`, `EMPTY_OUTPUTS`, `CAPABILITY_CONFLICT`,
`SELF_REQUIREMENT`, `UNKNOWN_REQUIREMENT`, `DANGLING_EDGE_SOURCE`, `DANGLING_EDGE_TARGET`,
`SELF_EDGE`, `DUPLICATE_EDGE`, `MEMORY_CYCLE`, and `UNORDERED_MODULE`.

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/memory.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate system.mam
node ../../../cli/dist/index.js build
node ../../../cli/dist/index.js run modules/working-memory.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports 6 modules: the `system.mam` composition root plus
the five modules under `modules/`.

## Quality Gates

- `node cli/dist/index.js validate modules/examples/memory/system.mam` reports 0 errors,
  0 warnings, and 0 info.
- `node ../../../cli/dist/index.js validate` from this folder reports `Project valid: 6 modules`.
- Every `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and side-effect free.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- The demo exercises all 20 module capabilities, all 7 lifecycle checks pass, and repeated demo
  runs produce identical results.
- Registry ids, names, capabilities, retention metadata, and dependency ids in `system.mam` match
  the five module files and frontmatter.

## What You Will Learn

- Designing layered agent memory: disposable working context, episodic history, preferences,
  semantic facts, and durable session turns.
- Enforcing per-session isolation, injected clocks, absolute TTL expiry, bounded retention, and
  pre-mutation sensitive-key refusal across five complementary stores.
- Composing validated systems with deterministic topological ordering, structured diagnostics,
  inventory reporting, and auditable lifecycle traces.
- Running deterministic demo scenarios that prove safety and lifecycle behavior end to end.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Memory templates](../../templates/memory/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
