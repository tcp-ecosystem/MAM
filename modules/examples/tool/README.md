# Tool Example

A complete MAM project that composes five production-oriented agent tools into one validated,
deterministic system. A `tool` is a narrow capability surface an agent calls with typed arguments
and receives a typed result from; these examples cover rate-limited HTTP fetching, read-only SQL,
scoped file reading, offline search, and idempotent email delivery.

Every tool is stdlib-only Python 3.12+, deterministic, and offline. Network, filesystem, database,
search, and email behavior is provided by injected in-memory providers, so examples and tests never
touch real hosts, sockets, clocks, or mail servers.

## Layout

```text
modules/examples/tool/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── tool.mam + tool.mam.md
    ├── sql-query-tool.mam + sql-query-tool.mam.md
    ├── file-read-tool.mam + file-read-tool.mam.md
    ├── search-tool.mam + search-tool.mam.md
    └── email-send-tool.mam + email-send-tool.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Capabilities | Responsibilities |
|------|-----------|------|--------------|------------------|
| `tool.mam` | `example-tool` | Rate-Limited HTTP Fetcher | `fetch`, `acquire_token` | Token-bucket fetch, bounded retry backoff, URL validation, idempotent URL cache |
| `sql-query-tool.mam` | `example-sql-query-tool` | SQL Query Tool | `validate_query`, `execute_query`, `explain_query`, `query_schema` | Read-only SELECT subset, schema allowlist, parameter binding, plans, schema introspection |
| `file-read-tool.mam` | `example-file-read-tool` | Scoped File Read Tool | `list_files`, `read_file`, `stat_file`, `search_text` | Virtual filesystem listing, bounded reads, metadata, literal search, containment guards |
| `search-tool.mam` | `example-search-tool` | Web Search Tool | `search_index`, `fetch_result`, `rank_results`, `search_report` | Offline corpus index, deterministic ranking, checksummed fetch, citation reports |
| `email-send-tool.mam` | `example-email-send-tool` | Email Send Tool | `validate_email`, `compose_email`, `send_email`, `delivery_status` | Address validation, strict templates, idempotent queue send, redacted delivery status |

`system.mam` (`id: examples-tool`, type `system`) is the composition root. Its frontmatter declares
all five tool ids as `>=2.0.0` dependencies, system capabilities `compose`, `inventory`,
`orchestrate`, and `validate`, and read-only `filesystem: read` permission.

## Composition and Tool Lifecycle

The system registers descriptors with contracts, inputs, outputs, permissions, security guarantees,
requirements, and four directed edges that form an acyclic pipeline:

```text
fetch -> search -> file -> sql -> email
```

Every capability call passes through `ToolRuntime.invoke(...)`, which enforces a permission check,
resolves idempotency by tool, capability, and caller key, converts tool failures into typed
`ToolEnvelope` diagnostics instead of exceptions, and appends a trace step.

Demo mode runs a deterministic end-to-end lifecycle with embedded handlers across all five tools:

1. Fetch the offline catalog through the rate-limited fetcher, replay the same fetch idempotently,
   and acquire a token to inspect bucket state.
2. Index the fetched documents, search and rank them, fetch the selected result, and build a
   citation report.
3. Stat, read a bounded line range, list, and search text in the scoped virtual filesystem.
4. Validate, execute, explain, and introspect the read-only SQL table.
5. Validate the recipient, compose a strict template, send through the in-memory queue, replay the
   send with the same idempotency key, and look up delivery status.

All 18 tool capabilities are exercised across 20 envelope calls with two idempotent replays, an
ordered permission-checked trace, summary metrics, and structured artifacts.

## System Modes and Diagnostics

| Mode | Behavior |
|------|----------|
| `validate` | Validates the registry, edges, and graph; returns inventory and diagnostics without running demo work |
| `inventory` | Returns tool metadata, contracts, permissions, guarantees, requirements, edges, capability ownership, and deterministic order |
| `demo` | Runs the full lifecycle; accepts `url`, `query`, `sql`, `recipient`, `idempotency_key`, and `advance_seconds` options |

Validation reports empty fields, duplicate tool ids, duplicate local capabilities, capability
ownership conflicts, unsupported permissions, unknown or self requirements, dangling edges, self
edges, duplicate edges, and cycles with stable diagnostic codes. Demo failures return structured
`status: error`, `errors`, `diagnostics`, completed `envelopes`, and partial `trace` instead of
raising. Invalid payloads, unknown options, unsupported URL schemes, invalid recipients, and empty
searches are reported explicitly.

## Commands

From this directory:

```text
mam validate
mam build
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js validate modules/tool.mam
node ../../../cli/dist/index.js run system.mam --format json
```

`validate` validates the project and reports all six modules (system plus five tools).

## Quality Gates

- `validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` file has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, offline, and free of placeholders.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Tool ids, dependencies, capability ownership, and contracts match `system.mam`.
- No network, host filesystem, database, email, or wall-clock side effects occur in any mode.

## What You Will Learn

- Writing narrow `tool` contracts with typed envelopes, permissions, and idempotency keys.
- Wrapping rate limits, retries, SQL allowlists, path containment, ranking, and templating safely.
- Composing five tools into a validated, deterministically ordered system with inventory reporting.
- Testing and tracing an offline end-to-end agent tool lifecycle with injected providers.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Component example](../component/README.md)
- [Contract example](../contract/README.md)
- [Tool templates](../../templates/tool/README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec](../../../spec/SPEC.mam)
- [MAM spec markdown](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
