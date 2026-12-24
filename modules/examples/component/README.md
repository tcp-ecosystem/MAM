# Component Example

A complete MAM project that composes four production-oriented resilience components into one
deterministic system. A `component` is a contract-bearing part that other code may depend on: it
has an explicit interface, a bounded state machine, and no opinion about the workload it protects.

The four components cover cache, rate limiting, retry policy, and circuit breaking. All are
stdlib-only Python 3.12+, deterministic, offline, and driven by injected clocks or sleepers so
tests never touch real time or the network.

## Layout

```text
modules/examples/component/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── cache.mam + cache.mam.md
    ├── rate-limiter.mam + rate-limiter.mam.md
    ├── retry-policy.mam + retry-policy.mam.md
    └── component.mam + component.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Name | Capabilities | Responsibilities |
|------|-----------|------|--------------|------------------|
| `cache.mam` | `example-cache` | TTL Cache Component | `get`, `set`, `delete`, `cache_stats` | Bounded TTL and LRU cache with statistics |
| `rate-limiter.mam` | `example-rate-limiter` | Token Bucket Rate Limiter | `acquire`, `try_acquire`, `retry_after`, `bucket_state` | Token bucket admission control and retry hints |
| `retry-policy.mam` | `example-retry-policy` | Retry Policy Component | `execute`, `should_retry`, `backoff_delay`, `retry_plan` | Deterministic exponential backoff and attempt plans |
| `component.mam` | `example-component` | Circuit Breaker | `call`, `record_success`, `record_failure`, `state_of` | Closed, open, and half-open dependency guard |

`system.mam` (`id: examples-component`, type `system`) is the composition root. It maintains
registry metadata and contracts for every component, rejects duplicate ids, capability ownership
conflicts, unknown requirements, dangling edges, self edges, and cycles, orders the pipeline
deterministically, and runs a demo request through cache, rate limiter, retry policy, and circuit
breaker with a full trace.

## Pipeline

```text
request -> cache.get --hit--> response
              |
             miss
              v
       rate limiter --denied--> rate_limited
              |
           allowed
              v
        retry policy -> circuit breaker -> backend
              ^                              |
              +------------- cache.set <----+ (on success)
```

## Commands

From this directory:

```text
mam validate
mam build
mam run modules/component.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally (three levels above this folder):

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js run modules/rate-limiter.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

`mam validate` validates the project and reports all five composed modules.

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Component ids, dependency ids, capability ownership, and contracts match `system.mam`.

## What You Will Learn

- Writing concrete `component` modules with explicit contracts and injected clocks.
- Implementing bounded state machines, TTL/LRU caches, token buckets, and retry backoff.
- Composing components into a validated pipeline with structured diagnostics and traces.
- Keeping `.mam` sources and `.mam.md` twins byte-identical.

## Related

- [Examples index](../README.md)
- [Contract example](../contract/README.md)
- [Component templates](../../templates/component/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
