---
# MAM Metadata
id: examples-component
name: Component System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes four resilience components — circuit breaker, token bucket rate
  limiter, bounded TTL cache, and retry policy — into one validated system with
  registry metadata, deterministic graph checks, inventory reporting, and an
  end-to-end request pipeline demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - component
  - resilience

dependencies:
  - name: example-component
    version: ">=2.0.0"
  - name: example-rate-limiter
    version: ">=2.0.0"
  - name: example-cache
    version: ">=2.0.0"
  - name: example-retry-policy
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Component System

## Purpose

The Component System is the composition root for the `component` example folder. It wires four
independently useful components into one deterministic resilience pipeline: a bounded TTL cache
absorbs repeated reads, a token bucket rate limiter protects downstream capacity, a retry policy
handles transient failures with deterministic exponential backoff, and a circuit breaker stops
calls to an unhealthy dependency while a cooldown elapses.

The system validates the declared registry before doing work: component ids, unique capability
ownership, required inputs and outputs, dependency references, and the acyclic pipeline graph.
It then exposes structured `validate`, `inventory`, and `demo` modes through `run_system(...)` and
records a trace of every step so behavior can be audited without hidden state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: request, backend_failures, cache_seed |
| request | object | No | Pipeline request with `key`, `value`, and optional `cost` |
| backend_failures | integer | No | Number of initial backend calls that fail in demo mode |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, `rate_limited`, `failed`, or `error` |
| mode | string | Requested execution mode |
| modules | list | Declared component ids in registry order |
| order | list | Deterministic dependency-respecting component order |
| capabilities | list | Sorted union of component and system capabilities |
| edges | list | Directed composition edges between components |
| dependencies | object | Declared requirements for each component |
| diagnostics | list | Structured validation and execution diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| inventory | object | Component capability and contract inventory report |
| trace | list | Ordered pipeline steps recorded in demo mode |
| result | object | Detailed outcome for the demo request |

## Modules

| Module ID | Name | Contract | Capabilities |
|-----------|------|----------|--------------|
| `example-cache` | TTL Cache Component | Bounded TTL and LRU cache with injected clock | `get`, `set`, `delete`, `cache_stats` |
| `example-rate-limiter` | Token Bucket Rate Limiter | Token bucket with capacity, refill rate, injected clock | `acquire`, `try_acquire`, `retry_after`, `bucket_state` |
| `example-retry-policy` | Retry Policy Component | Exponential backoff with caps, attempts, injected clock and sleeper | `execute`, `should_retry`, `backoff_delay`, `retry_plan` |
| `example-component` | Circuit Breaker | Closed, open, and half-open state machine with threshold and cooldown | `call`, `record_success`, `record_failure`, `state_of` |

## Capabilities

### compose

Assemble the four component descriptors into an ordered, validated composition with explicit
inputs, outputs, contracts, capabilities, and composition edges.

### inventory

Report component counts, capability ownership, contracts, required dependencies, and the
deterministic topological order as a structured inventory.

### orchestrate

Validate the registry and run a deterministic end-to-end request through cache lookup, rate
limiting, retry policy, and circuit breaker protection with an ordered trace.

### validate

Check the registry and pipeline graph for duplicate ids, duplicate capability ownership, missing
fields, unknown requirements, dangling edges, self edges, and cycles without executing requests.

## Rules

- Every component id must be unique and non-empty.
- Every capability must have exactly one owning component across the registry.
- Component requirements and edges must reference declared component ids, never unknown ids.
- The pipeline graph must be acyclic and its topological order must be deterministic.
- A cache hit must return without consuming rate-limit tokens or calling the backend.
- A denied rate-limit acquisition must return `rate_limited` with a retry-after value.
- Only transient backend failures are retried; open-circuit calls are not retried.
- A successful backend call must be stored in the cache before returning.
- The circuit breaker starts closed and uses only the injected clock for cooldowns.
- Every mode uses no network access, no filesystem writes, and no secrets.

## Workflow

```mermaid
flowchart LR
    Request[Request] --> Cache[TTL Cache]
    Cache -->|miss| Limit[Rate Limiter]
    Limit -->|denied| Rejected[Rate Limited]
    Limit -->|allowed| Retry[Retry Policy]
    Retry --> Breaker[Circuit Breaker]
    Breaker --> Backend[Backend]
    Backend --> Cache
    Cache -->|hit| Response[Response]
    Retry --> Response
```

## Python

```python
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_REQUEST: dict[str, Any] = {
    "key": "profile:42",
    "value": {"name": "Ada", "tier": "gold"},
    "cost": 1.0,
}


class SystemError(ValueError):
    """Raised when system input or a mode violates the contract."""


class ComponentError(RuntimeError):
    """Raised by a simulated backend or component operation."""


class RateLimitExceeded(ComponentError):
    """Raised when a token acquisition cannot be satisfied immediately."""

    def __init__(self, retry_after: float) -> None:
        super().__init__(f"rate limit exceeded; retry after {retry_after:.3f}s")
        self.retry_after = retry_after


class CircuitOpenError(ComponentError):
    """Raised when the circuit breaker short-circuits a call."""


class RetryExhaustedError(ComponentError):
    """Raised when all retry attempts fail."""

    def __init__(self, attempts: int, last_error: BaseException) -> None:
        super().__init__(f"retry exhausted after {attempts} attempts: {last_error}")
        self.attempts = attempts
        self.last_error = last_error


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-component"

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ComponentSpec:
    """Static contract and wiring metadata for one composed component."""

    id: str
    name: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


COMPONENTS: tuple[ComponentSpec, ...] = (
    ComponentSpec(
        id="example-cache",
        name="TTL Cache Component",
        contract="Bounded TTL and LRU cache with injected clock",
        capabilities=("get", "set", "delete", "cache_stats"),
        inputs=("key", "value", "ttl", "clock"),
        outputs=("hit", "value", "stats"),
        requires=(),
    ),
    ComponentSpec(
        id="example-rate-limiter",
        name="Token Bucket Rate Limiter",
        contract="Token bucket with capacity, refill rate, and injected clock",
        capabilities=("acquire", "try_acquire", "retry_after", "bucket_state"),
        inputs=("cost", "clock", "capacity", "refill_rate"),
        outputs=("allowed", "tokens_remaining", "retry_after", "bucket_state"),
        requires=("example-cache",),
    ),
    ComponentSpec(
        id="example-retry-policy",
        name="Retry Policy Component",
        contract="Exponential backoff policy with caps and injected clock",
        capabilities=("execute", "should_retry", "backoff_delay", "retry_plan"),
        inputs=("operation", "max_attempts", "base_delay", "multiplier",
                "max_delay", "clock", "sleep"),
        outputs=("result", "attempts", "attempt_history", "elapsed"),
        requires=("example-rate-limiter",),
    ),
    ComponentSpec(
        id="example-component",
        name="Circuit Breaker",
        contract="Closed, open, and half-open breaker with injected clock",
        capabilities=("call", "record_success", "record_failure", "state_of"),
        inputs=("operation", "failure_threshold", "reset_timeout",
                "success_threshold", "clock", "name"),
        outputs=("state", "state_of", "calls", "short_circuited", "failures"),
        requires=("example-retry-policy",),
    ),
)

MODULES = tuple(component.id for component in COMPONENTS)
EDGES = tuple((component.requires[0], component.id)
              for component in COMPONENTS if component.requires)
COMPONENT_CAPABILITIES = tuple(sorted({
    capability for component in COMPONENTS for capability in component.capabilities
}))
CAPABILITIES = tuple(sorted(set(COMPONENT_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated component composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def validate_registry(components: Sequence[ComponentSpec] = COMPONENTS) -> list[Diagnostic]:
    """Validate ids, capabilities, ownership, and requirement references."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for component in components:
        if not component.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_COMPONENT_ID",
                                           "component id must be non-empty"))
            continue
        if component.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_COMPONENT_ID",
                                           f"component id {component.id!r} is duplicated", component.id))
        seen_ids.add(component.id)
        if not component.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_COMPONENT_NAME",
                                           f"component {component.id!r} must have a name", component.id))
        if not component.contract.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT",
                                           f"component {component.id!r} must declare a contract", component.id))
        if not component.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"component {component.id!r} must declare capabilities", component.id))
        if len(set(component.capabilities)) != len(component.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                           f"component {component.id!r} repeats a capability", component.id))
        for capability in component.capabilities:
            owner = owners.get(capability)
            if owner is not None and owner != component.id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} is owned by both {owner!r} and {component.id!r}",
                    component.id,
                ))
            else:
                owners[capability] = component.id
    known = {component.id for component in components}
    for component in components:
        for requirement in component.requires:
            if requirement == component.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"component {component.id!r} cannot require itself", component.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"component {component.id!r} requires unknown {requirement!r}",
                                               component.id))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]],
                   known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known component ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                           f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                           f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                           f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE",
                                           f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(components: Sequence[ComponentSpec]) -> dict[str, set[str]]:
    known = {component.id for component in components}
    adjacency: dict[str, set[str]] = {component.id: set() for component in components}
    for component in components:
        for requirement in component.requires:
            if requirement in known and requirement != component.id:
                adjacency.setdefault(requirement, set()).add(component.id)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            index = stack.index(node)
            return tuple(stack[index:] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(components: Sequence[ComponentSpec] = COMPONENTS
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(components)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft()
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "COMPONENT_CYCLE",
                                       f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_COMPONENT",
                                           f"component {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(components: Sequence[ComponentSpec] = COMPONENTS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete component composition."""
    diagnostics = validate_registry(components)
    diagnostics.extend(validate_edges(edges, [component.id for component in components]))
    adjacency = _adjacency(components)
    cycle = _find_cycle(adjacency)
    if cycle is not None:
        diagnostics.append(Diagnostic("error", "COMPONENT_CYCLE",
                                       f"composition graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_diagnostics = topological_order(components)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for component in components for capability in component.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    dependencies = {component.id: tuple(component.requires) for component in components}
    return CompositionReport(
        status=status,
        modules=tuple(component.id for component in components),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(components: Sequence[ComponentSpec] = COMPONENTS) -> dict[str, Any]:
    """Return a structured inventory of components and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for component in components:
        for capability in component.capabilities:
            ownership.setdefault(capability, []).append(component.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(components)
    return {
        "count": len(components),
        "order": list(order),
        "components": [
            {
                "id": component.id,
                "name": component.name,
                "contract": component.contract,
                "capabilities": list(component.capabilities),
                "inputs": list(component.inputs),
                "outputs": list(component.outputs),
                "requires": list(component.requires),
                "version": component.version,
            }
            for component in components
        ],
        "capabilities": dict(sorted(ownership.items())),
    }


class _TokenBucket:
    """Deterministic token-bucket component used by the demo pipeline."""

    def __init__(self, capacity: float = 5.0, refill_rate: float = 2.0,
                 initial_tokens: float | None = None,
                 clock: Callable[[], float] | None = None) -> None:
        if not isinstance(capacity, (int, float)) or isinstance(capacity, bool) or capacity <= 0:
            raise SystemError("capacity must be a positive number")
        if not isinstance(refill_rate, (int, float)) or isinstance(refill_rate, bool) or refill_rate <= 0:
            raise SystemError("refill_rate must be a positive number")
        self.capacity = float(capacity)
        self.refill_rate = float(refill_rate)
        self.clock = clock or (lambda: 0.0)
        self.tokens = float(capacity if initial_tokens is None else initial_tokens)
        if self.tokens < 0 or self.tokens > self.capacity:
            raise SystemError("initial_tokens must be between 0 and capacity")
        self._last = float(self.clock())

    def _refill(self) -> None:
        now = float(self.clock())
        elapsed = max(0.0, now - self._last)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_rate)
        self._last = now

    def try_acquire(self, cost: float = 1.0) -> dict[str, Any]:
        if not isinstance(cost, (int, float)) or isinstance(cost, bool) or cost <= 0:
            raise SystemError("cost must be a positive number")
        self._refill()
        if self.tokens + 1e-9 >= cost:
            self.tokens -= cost
            return {"allowed": True, "tokens_remaining": round(self.tokens, 6),
                    "retry_after": 0.0}
        missing = max(0.0, cost - self.tokens)
        retry = missing / self.refill_rate
        return {"allowed": False, "tokens_remaining": round(self.tokens, 6),
                "retry_after": round(retry, 6)}

    def acquire(self, cost: float = 1.0) -> dict[str, Any]:
        outcome = self.try_acquire(cost)
        if not outcome["allowed"]:
            raise RateLimitExceeded(outcome["retry_after"])
        return outcome

    def snapshot(self) -> dict[str, Any]:
        self._refill()
        return {"capacity": self.capacity, "refill_rate": self.refill_rate,
                "tokens": round(self.tokens, 6)}


class _TTLCache:
    """Bounded TTL/LRU cache component used by the demo pipeline."""

    def __init__(self, capacity: int = 32, default_ttl: float = 60.0,
                 clock: Callable[[], float] | None = None) -> None:
        if not isinstance(capacity, int) or isinstance(capacity, bool) or capacity < 1:
            raise SystemError("capacity must be a positive integer")
        if not isinstance(default_ttl, (int, float)) or isinstance(default_ttl, bool) or default_ttl <= 0:
            raise SystemError("default_ttl must be positive")
        self.capacity = capacity
        self.default_ttl = float(default_ttl)
        self.clock = clock or (lambda: 0.0)
        self._entries: dict[str, tuple[Any, float]] = {}
        self.hits = 0
        self.misses = 0
        self.evictions = 0
        self.expirations = 0

    def _purge(self) -> None:
        now = float(self.clock())
        expired = [key for key, (_, expires) in self._entries.items() if expires <= now]
        for key in expired:
            self._entries.pop(key, None)
            self.expirations += 1

    def get(self, key: str) -> dict[str, Any]:
        if not isinstance(key, str) or not key:
            raise SystemError("cache key must be a non-empty string")
        self._purge()
        if key in self._entries:
            value, expires = self._entries.pop(key)
            self._entries[key] = (value, expires)
            self.hits += 1
            return {"hit": True, "value": value}
        self.misses += 1
        return {"hit": False, "value": None}

    def set(self, key: str, value: Any, ttl: float | None = None) -> None:
        if not isinstance(key, str) or not key:
            raise SystemError("cache key must be a non-empty string")
        lifetime = self.default_ttl if ttl is None else ttl
        if not isinstance(lifetime, (int, float)) or isinstance(lifetime, bool) or lifetime <= 0:
            raise SystemError("ttl must be positive")
        self._purge()
        expires = float(self.clock()) + float(lifetime)
        self._entries.pop(key, None)
        self._entries[key] = (value, expires)
        while len(self._entries) > self.capacity:
            oldest = next(iter(self._entries))
            self._entries.pop(oldest, None)
            self.evictions += 1

    def delete(self, key: str) -> bool:
        self._purge()
        return self._entries.pop(key, None) is not None

    def state(self) -> dict[str, Any]:
        self._purge()
        return {"size": len(self._entries), "capacity": self.capacity,
                "hits": self.hits, "misses": self.misses,
                "evictions": self.evictions, "expirations": self.expirations}


class _CircuitBreaker:
    """Deterministic three-state circuit breaker used by the demo pipeline."""

    def __init__(self, failure_threshold: int = 2, reset_timeout: float = 10.0,
                 success_threshold: int = 1, clock: Callable[[], float] | None = None,
                 name: str = "dependency") -> None:
        if failure_threshold < 1 or success_threshold < 1 or reset_timeout < 0:
            raise SystemError("invalid circuit breaker thresholds")
        self.failure_threshold = failure_threshold
        self.reset_timeout = float(reset_timeout)
        self.success_threshold = success_threshold
        self.clock = clock or (lambda: 0.0)
        self.name = name
        self.state = "closed"
        self.failures = 0
        self.calls = 0
        self.short_circuited = 0
        self._opened_at: float | None = None
        self._half_open_successes = 0

    def _try_admit(self) -> None:
        if self.state == "open":
            now = float(self.clock())
            if self._opened_at is not None and now - self._opened_at >= self.reset_timeout:
                self.state = "half_open"
                self._half_open_successes = 0
            else:
                self.short_circuited += 1
                raise CircuitOpenError(f"{self.name} circuit is open")

    def record_success(self) -> None:
        if self.state == "half_open":
            self._half_open_successes += 1
            if self._half_open_successes >= self.success_threshold:
                self.state = "closed"
                self.failures = 0
                self._opened_at = None
        else:
            self.failures = 0

    def record_failure(self) -> None:
        if self.state == "half_open":
            self.state = "open"
            self._opened_at = float(self.clock())
            self.failures = self.failure_threshold
            return
        self.failures += 1
        if self.failures >= self.failure_threshold:
            self.state = "open"
            self._opened_at = float(self.clock())

    def call(self, operation: Callable[[], Any]) -> Any:
        self._try_admit()
        self.calls += 1
        try:
            result = operation()
        except Exception:
            self.record_failure()
            raise
        self.record_success()
        return result

    def state_of(self) -> str:
        return f"{self.state} after {self.failures} failures"

    def snapshot(self) -> dict[str, Any]:
        return {"name": self.name, "state": self.state, "failures": self.failures,
                "calls": self.calls, "short_circuited": self.short_circuited,
                "state_of": self.state_of()}


class _RetryPolicy:
    """Deterministic exponential-backoff retry component used by the demo."""

    def __init__(self, max_attempts: int = 3, base_delay: float = 1.0,
                 multiplier: float = 2.0, max_delay: float = 5.0,
                 clock: Callable[[], float] | None = None,
                 sleep: Callable[[float], None] | None = None,
                 retryable: Callable[[BaseException], bool] | None = None) -> None:
        if not isinstance(max_attempts, int) or isinstance(max_attempts, bool) or max_attempts < 1:
            raise SystemError("max_attempts must be a positive integer")
        if base_delay < 0 or multiplier < 1 or max_delay < 0:
            raise SystemError("invalid retry delays")
        self.max_attempts = max_attempts
        self.base_delay = float(base_delay)
        self.multiplier = float(multiplier)
        self.max_delay = float(max_delay)
        self.clock = clock or (lambda: 0.0)
        self.sleep = sleep or (lambda delay: None)
        self.retryable = retryable or (lambda exc: not isinstance(
            exc, (CircuitOpenError, RateLimitExceeded, SystemError)))

    def backoff_delay(self, retry_number: int) -> float:
        if retry_number < 1:
            raise SystemError("retry_number must be >= 1")
        delay = self.base_delay * (self.multiplier ** (retry_number - 1))
        return round(min(self.max_delay, delay), 6)

    def should_retry(self, attempt: int, error: BaseException) -> bool:
        return attempt < self.max_attempts and bool(self.retryable(error))

    def retry_plan(self) -> list[float]:
        return [self.backoff_delay(retry) for retry in range(1, self.max_attempts)]

    def execute(self, operation: Callable[[], Any]) -> dict[str, Any]:
        history: list[dict[str, Any]] = []
        started = float(self.clock())
        last_error: BaseException | None = None
        for attempt in range(1, self.max_attempts + 1):
            try:
                result = operation()
                history.append({"attempt": attempt, "outcome": "success"})
                return {"result": result, "attempts": attempt,
                        "attempt_history": history,
                        "elapsed": round(float(self.clock()) - started, 6)}
            except BaseException as exc:
                last_error = exc
                history.append({"attempt": attempt, "outcome": "error",
                                "error": type(exc).__name__})
                if not self.should_retry(attempt, exc):
                    if isinstance(exc, (CircuitOpenError, RateLimitExceeded, SystemError)):
                        raise
                    raise RetryExhaustedError(attempt, exc) from exc
                delay = self.backoff_delay(attempt)
                self.sleep(delay)
        assert last_error is not None
        raise RetryExhaustedError(self.max_attempts, last_error)


def simulate_request(request: Mapping[str, Any] | None = None, *,
                     backend_failures: int = 0,
                     cache_seed: Mapping[str, Any] | None = None,
                     cache_capacity: int = 32,
                     default_ttl: float = 60.0,
                     bucket_capacity: float = 5.0,
                     refill_rate: float = 2.0,
                     max_attempts: int = 3,
                     base_delay: float = 1.0,
                     multiplier: float = 2.0,
                     max_delay: float = 5.0,
                     failure_threshold: int = 2,
                     reset_timeout: float = 10.0) -> dict[str, Any]:
    """Run one deterministic request through cache, limiter, retry, and breaker."""
    payload = dict(DEFAULT_REQUEST if request is None else request)
    key = payload.get("key")
    if not isinstance(key, str) or not key.strip():
        raise SystemError("request.key must be a non-empty string")
    cost = payload.get("cost", 1.0)
    if not isinstance(cost, (int, float)) or isinstance(cost, bool) or cost <= 0:
        raise SystemError("request.cost must be a positive number")
    if not isinstance(backend_failures, int) or isinstance(backend_failures, bool) or backend_failures < 0:
        raise SystemError("backend_failures must be a non-negative integer")
    now = [0.0]

    def clock() -> float:
        return now[0]

    def sleep(delay: float) -> None:
        now[0] += delay

    cache = _TTLCache(capacity=cache_capacity, default_ttl=default_ttl, clock=clock)
    for seed_key, seed_value in dict(cache_seed or {}).items():
        cache.set(str(seed_key), seed_value)
    limiter = _TokenBucket(capacity=bucket_capacity, refill_rate=refill_rate, clock=clock)
    breaker = _CircuitBreaker(failure_threshold=failure_threshold,
                              reset_timeout=reset_timeout, success_threshold=1,
                              clock=clock, name=key)
    retry = _RetryPolicy(max_attempts=max_attempts, base_delay=base_delay,
                         multiplier=multiplier, max_delay=max_delay,
                         clock=clock, sleep=sleep)
    trace: list[dict[str, Any]] = []
    cached = cache.get(key)
    trace.append({"step": "cache.get", "hit": cached["hit"]})
    if cached["hit"]:
        return {"status": "ok", "source": "cache", "value": cached["value"], "trace": trace,
                "cache": cache.state(), "rate_limit": limiter.snapshot(),
                "circuit_breaker": breaker.snapshot(), "retry_plan": retry.retry_plan()}
    admission = limiter.try_acquire(float(cost))
    trace.append({"step": "rate_limit.try_acquire", "allowed": admission["allowed"],
                  "retry_after": admission["retry_after"]})
    if not admission["allowed"]:
        return {"status": "rate_limited", "retry_after": admission["retry_after"],
                "trace": trace, "cache": cache.state(), "rate_limit": limiter.snapshot(),
                "circuit_breaker": breaker.snapshot(), "retry_plan": retry.retry_plan()}
    calls = {"count": 0}

    def backend() -> Any:
        calls["count"] += 1
        if calls["count"] <= backend_failures:
            raise ComponentError(f"transient backend failure {calls['count']}")
        return payload.get("value", {"key": key})

    try:
        outcome = retry.execute(lambda: breaker.call(backend))
    except Exception as exc:
        trace.append({"step": "retry.execute", "outcome": "error",
                      "error": type(exc).__name__, "message": str(exc)})
        return {"status": "failed", "error": f"{type(exc).__name__}: {exc}", "trace": trace,
                "cache": cache.state(), "rate_limit": limiter.snapshot(),
                "circuit_breaker": breaker.snapshot(), "retry_plan": retry.retry_plan()}
    cache.set(key, outcome["result"])
    trace.append({"step": "retry.execute", "outcome": "success",
                  "attempts": outcome["attempts"], "elapsed": outcome["elapsed"]})
    trace.append({"step": "cache.set", "key": key})
    return {"status": "ok", "source": "backend", "value": outcome["result"],
            "attempts": outcome["attempts"], "elapsed": outcome["elapsed"], "trace": trace,
            "cache": cache.state(), "rate_limit": limiter.snapshot(),
            "circuit_breaker": breaker.snapshot(), "retry_plan": retry.retry_plan()}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status,
        "mode": mode,
        "modules": list(report.modules),
        "order": list(report.order),
        "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors,
        "warnings": warnings,
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result["status"] = "error"
        result["reason"] = "invalid payload"
        result["errors"] = errors + ["INVALID_PAYLOAD: payload must be an object"]
        return result
    options = dict(payload or {})
    allowed = {"request", "backend_failures", "cache_seed"}
    unknown = sorted(set(options) - allowed)
    if unknown:
        result["status"] = "error"
        result["reason"] = "unknown payload keys"
        result["errors"] = errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]
        return result
    try:
        outcome = simulate_request(
            options.get("request", DEFAULT_REQUEST),
            backend_failures=options.get("backend_failures", 0),
            cache_seed=options.get("cache_seed"),
        )
    except SystemError as exc:
        result["status"] = "error"
        result["reason"] = "invalid demo request"
        result["errors"] = errors + [f"INVALID_REQUEST: {exc}"]
        return result
    result["status"] = outcome["status"]
    result["result"] = outcome
    result["request"] = dict(options.get("request", DEFAULT_REQUEST))
    return result
```

## Tests

### Input

```yaml
mode: demo
request:
  key: profile:42
  value:
    name: Ada
    tier: gold
```

### Expected

```yaml
status: ok
source: backend
module_count: 4
```

```python
def test_component_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-cache", "example-rate-limiter", "example-retry-policy", "example-component"
    )
    assert len(report.order) == 4
    assert set(COMPONENT_CAPABILITIES) <= set(report.capabilities)
    assert "orchestrate" in report.capabilities
    assert len(report.edges) == 3


def test_registry_validation_errors():
    duplicate = COMPONENTS + (COMPONENTS[0],)
    codes = {d.code for d in validate_registry(duplicate)}
    assert "DUPLICATE_COMPONENT_ID" in codes
    conflict = COMPONENTS + (ComponentSpec(
        id="example-extra", name="Extra", contract="x",
        capabilities=("get",), inputs=("k",), outputs=("v",)),)
    codes = {d.code for d in validate_registry(conflict)}
    assert "CAPABILITY_CONFLICT" in codes
    broken = (ComponentSpec(
        id="a", name="A", contract="x", capabilities=("a1",),
        inputs=("i",), outputs=("o",), requires=("missing",)),)
    codes = {d.code for d in validate_registry(broken)}
    assert "UNKNOWN_REQUIREMENT" in codes
    own = (ComponentSpec(
        id="self", name="S", contract="x", capabilities=("s1",),
        inputs=("i",), outputs=("o",), requires=("self",)),)
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry(own)}


def test_graph_cycle_and_dangling_edges():
    a = ComponentSpec("a", "A", "x", ("a1",), ("i",), ("o",), requires=("b",))
    b = ComponentSpec("b", "B", "x", ("b1",), ("i",), ("o",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(d.code == "COMPONENT_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {d.code for d in report.diagnostics}
    assert not report.ok
    assert {"DANGLING_EDGE_TARGET", "COMPONENT_CYCLE"} <= codes
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["inventory"]["count"] == 4
    assert validated["inventory"]["capabilities"]["state_of"] == ["example-component"]
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["components"]] == list(MODULES)


def test_demo_pipeline_success_and_cache_hit():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["result"]["source"] == "backend"
    assert result["result"]["value"] == DEFAULT_REQUEST["value"]
    steps = [step["step"] for step in result["result"]["trace"]]
    assert steps == ["cache.get", "rate_limit.try_acquire", "retry.execute", "cache.set"]
    seeded = run_system("demo", {"cache_seed": {"profile:42": {"name": "Cached"}}})
    assert seeded["status"] == "ok"
    assert seeded["result"]["source"] == "cache"
    assert seeded["result"]["value"] == {"name": "Cached"}
    assert [step["step"] for step in seeded["result"]["trace"]] == ["cache.get"]


def test_demo_retry_and_circuit_breaker_paths():
    retried = run_system("demo", {"backend_failures": 1})
    assert retried["status"] == "ok"
    assert retried["result"]["attempts"] == 2
    assert retried["result"]["elapsed"] == 1.0
    assert retried["result"]["retry_plan"] == [1.0, 2.0]
    failed = run_system("demo", {"backend_failures": 2})
    assert failed["status"] == "failed"
    assert failed["result"]["circuit_breaker"]["state"] == "open"
    assert "CircuitOpenError" in failed["result"]["error"]


def test_demo_rate_limit_and_input_errors():
    limited = simulate_request({"key": "k", "value": 1, "cost": 9}, bucket_capacity=2, refill_rate=1)
    assert limited["status"] == "rate_limited"
    assert limited["retry_after"] > 0
    limited_via_mode = run_system("demo", {"request": {"key": "k", "value": 1, "cost": 9}})
    assert limited_via_mode["status"] in ("ok", "rate_limited")
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "INVALID_PAYLOAD" in bad_keys["errors"][0]
    bad_request = run_system("demo", {"request": {"key": ""}})
    assert bad_request["status"] == "error"
    assert run_system("demo") == run_system("demo")
```

## Examples

```python
result = run_system("demo", {"request": {"key": "profile:42", "value": {"name": "Ada", "tier": "gold"}}})
print(result["status"], result["result"]["source"], result["result"]["cache"]["hits"])
result = run_system("demo", {"backend_failures": 1})
print(result["result"]["attempts"], result["result"]["elapsed"], result["result"]["circuit_breaker"]["state"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly four component modules and declares all dependencies in frontmatter.
- Duplicate component ids, duplicate local capabilities, capability ownership conflicts, unknown
  requirements, dangling edges, self edges, duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and matches `cache -> rate-limiter -> retry-policy -> breaker`.
- Cache hits bypass rate limiting, retries, and backend calls.
- Rate-limit denials return `rate_limited` with a positive retry-after value.
- Transient backend failures retry with deterministic exponential backoff; open breakers stop retries.
- Successful backend results are cached and all mode outputs are deterministic.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate component id | `DUPLICATE_COMPONENT_ID` | Remove or rename the duplicate component |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per component |
| Unknown requirement or edge | `UNKNOWN_REQUIREMENT` / `DANGLING_EDGE_TARGET` | Declare the component or fix the id |
| Dependency or edge cycle | `COMPONENT_CYCLE` | Remove the back edge that closes the cycle |
| Invalid mode | `SystemError` | Use `demo`, `inventory`, or `validate` |
| Invalid payload or request | `INVALID_PAYLOAD` / `INVALID_REQUEST` | Provide supported keys and a non-empty request key |
| Backend or breaker exhaustion | `RetryExhaustedError` / `CircuitOpenError` | Inspect the trace and breaker snapshot before retrying |

## Quick Reference

- `MODULES`: component ids in registry order.
- `COMPONENTS`: registry metadata with contracts, capabilities, inputs, outputs, requirements.
- `EDGES`: directed composition edges for the resilience pipeline.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: structured component and capability ownership report.
- `simulate_request(request, backend_failures=..., cache_seed=...)`: deterministic pipeline run.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [TTL Cache Component](./modules/cache.mam)
- [Token Bucket Rate Limiter](./modules/rate-limiter.mam)
- [Retry Policy Component](./modules/retry-policy.mam)
- [Circuit Breaker](./modules/component.mam)

## References

- [component README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
