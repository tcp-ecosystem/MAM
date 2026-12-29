---
# MAM Metadata
id: examples-runtime
name: Runtime System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the runtime example modules — sandbox pool, deterministic task
  scheduler, DAG workflow runtime, content-addressed artifact store, and
  sandboxed step runner — into one validated lifecycle system with graph
  diagnostics, inventory reporting, and a deterministic offline demo driven by
  an injected clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - runtime

dependencies:
  - name: example-sandbox-pool
    version: ">=2.0.0"
  - name: example-scheduler-runtime
    version: ">=2.0.0"
  - name: example-workflow-runtime
    version: ">=2.0.0"
  - name: example-artifact-runtime
    version: ">=2.0.0"
  - name: example-runtime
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

# Runtime System

## Purpose

The Runtime System is the composition root for the `runtime` example folder. It wires five runtime
modules into one deterministic lifecycle:

`sandbox-pool -> scheduler-runtime -> workflow-runtime -> artifact-runtime -> runtime`

The sandbox pool leases execution slots, the scheduler selects due work, the workflow runtime
compiles and runs DAG plans under per-step budgets, the artifact store keeps content-addressed
outputs with integrity checks, and the step runner executes single steps with strict budgets.
The system validates its registry before work: unique ids, capability ownership, contracts,
isolation and budget metadata, inputs and outputs, requirements, edges, and acyclicity. It exposes
`validate`, `inventory`, and `demo` through `run_system(...)` with structured diagnostics and trace.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options object; unknown keys are rejected |
| clock_start | integer | No | Non-negative injected clock start in milliseconds; defaults to `0` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting lifecycle order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared requirements per module |
| diagnostics | list | Structured validation and lifecycle diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Contracts, isolation, budgets, and capability ownership |
| result | object | Structured lifecycle output produced in demo mode |
| trace | list | Ordered lifecycle steps recorded in demo mode |

## Modules

| Module ID | Name | Capabilities |
|-----------|------|--------------|
| `example-sandbox-pool` | Sandbox Pool Runtime | `acquire_sandbox`, `release_sandbox`, `pool_status`, `drain_pool` |
| `example-scheduler-runtime` | Deterministic Task Scheduler Runtime | `schedule_task`, `run_due_tasks`, `cancel_task`, `schedule_report` |
| `example-workflow-runtime` | DAG Workflow Runtime | `compile_plan`, `execute_plan`, `cancel_execution`, `runtime_status` |
| `example-artifact-runtime` | Artifact Store Runtime | `store_artifact`, `load_artifact`, `verify_artifact`, `artifact_manifest` |
| `example-runtime` | Sandboxed Step Runner | `run_step`, `enforce_budget`, `collect_metrics` |

## Capabilities

### compose

Assemble the five descriptors with contracts, isolation and budget guarantees, inputs, outputs,
requirements, and lifecycle edges.

### inventory

Report module count, deterministic order, contracts, isolation, budgets, and unique capability
ownership as a structured report.

### orchestrate

Run a deterministic offline lifecycle across all five modules using embedded reference handlers and
one injected clock: schedule and cancel tasks, acquire and drain pool leases, execute and cancel
workflow plans, store and verify artifacts, and run budgeted steps with metrics.

### validate

Check duplicate ids, duplicate local capabilities, ownership conflicts, empty fields, unknown or
self requirements, dangling edges, self edges, duplicate edges, and cycles.

## Rules

- Every module id must be unique, stable, and non-empty.
- Every capability must have exactly one owning module across the registry.
- Contracts, isolation, budgets, inputs, and outputs must be non-empty and non-blank.
- Requirements and edges must reference declared module ids, never unknown ids.
- The composition graph must be acyclic and its topological order deterministic.
- Demo mode uses one injected integer-millisecond clock and pure in-memory models.
- No mode performs network, filesystem, subprocess, thread, or wall-clock access.
- Failed validation or invalid payloads return `status: error` with structured diagnostics.

## Workflow

```mermaid
flowchart LR
    Pool[Sandbox Pool] --> Scheduler[Task Scheduler]
    Scheduler --> Workflow[DAG Workflow Runtime]
    Workflow --> Artifact[Artifact Store]
    Artifact --> Runtime[Step Runner]
    Runtime --> Report[Trace and Result]
```

## Python

```python
"""Runtime System composition root: validation, inventory, and lifecycle demo."""
from __future__ import annotations
import copy, hashlib, heapq, json, math, re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Iterable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
STEP_ID_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")
DIGEST_RE = re.compile(r"^[0-9a-f]{64}$")
MEDIA_TYPE_RE = re.compile(r"^[a-z0-9][a-z0-9!#$&^_.+-]{0,127}/[a-z0-9][a-z0-9!#$&^_.+-]{0,127}$")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$")
METADATA_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
MISFIRE_POLICIES = ("run_once", "catch_up", "skip")
TASK_STATUSES = ("active", "completed", "cancelled", "expired", "missed")
DEFAULT_TASK_PAYLOAD = {"items": [1, 2, 3], "label": "runtime-demo"}
class SystemError(ValueError):
    """Raised when system input, a mode, or an option violates the contract."""
class ReferenceFailure(Exception):
    """Structured failure raised by embedded reference handlers."""
    def __init__(self, code: str, message: str, details: Mapping[str, Any] | None = None) -> None:
        self.code, self.message, self.details = code, message, dict(details or {})
        super().__init__(f"{code}: {message}")
    def as_dict(self) -> dict[str, Any]:
        return {"error": type(self).__name__, "code": self.code, "message": self.message, "details": dict(self.details)}
class BudgetExceededError(Exception):
    """Raised inside a step when a compute, output, or time ceiling is crossed."""
class ExecutionCancelledError(Exception):
    """Raised at a workflow checkpoint after cooperative cancellation."""
def _fail(code: str, message: str) -> None:
    raise ReferenceFailure(code, message)
def _is_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)
def _pos(v: Any) -> bool:
    return _is_int(v) and v > 0
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or lifecycle diagnostic."""
    severity: str
    code: str
    message: str
    source: str = "examples-runtime"
    details: tuple[tuple[str, Any], ...] = ()
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, Any]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source, "details": dict(self.details)}
def _diag(severity: str, code: str, message: str, source: str, **details: Any) -> Diagnostic:
    return Diagnostic(severity, code, message, source, tuple(sorted(details.items())))
@dataclass(frozen=True)
class ModuleSpec:
    """Static contract, isolation, budget, and wiring metadata for one module."""
    id: str
    name: str
    contract: str
    isolation: str
    budgets: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"
MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec("example-sandbox-pool", "Sandbox Pool Runtime",
        "Bounded deterministic sandbox slot leases with FIFO waiters, TTL expiry, and graceful or forced drain",
        "In-memory leases only; no processes, sockets, threads, or host resources are created",
        "Capacity-bounded slots, positive TTL milliseconds, bounded wait queue, bounded audit log",
        ("acquire_sandbox", "release_sandbox", "pool_status", "drain_pool"),
        ("pool", "owner", "ttl_ms", "request_id", "wait", "lease_id", "force"), ("acquisition", "release", "status", "drain")),
    ModuleSpec("example-scheduler-runtime", "Deterministic Task Scheduler Runtime",
        "Deterministic one-shot, interval, and five-field cron scheduling with misfire policies and bounded catch-up",
        "Pure in-memory clock-driven model; no threads, timers, or wall-clock reads",
        "Bounded occurrences per run, history and audit capacity, cron horizon days",
        ("schedule_task", "run_due_tasks", "cancel_task", "schedule_report"),
        ("scheduler", "task_id", "trigger", "handler", "payload", "limit", "reason"),
        ("scheduled", "run_report", "cancellation", "schedule_report"), requires=("example-sandbox-pool",)),
    ModuleSpec("example-workflow-runtime", "DAG Workflow Runtime",
        "Compile DAG step plans with cycle detection, execute in deterministic order under budgets, and cancel cooperatively",
        "Sequential in-memory execution; each step sees only copied payload and direct dependency values",
        "Per-step timeout, compute, and output budgets; bounded runtime history capacity",
        ("compile_plan", "execute_plan", "cancel_execution", "runtime_status"),
        ("step_specs", "plan", "handlers", "payload", "runtime", "execution_id"),
        ("plan", "execution", "cancellation", "runtime_status"), requires=("example-scheduler-runtime",)),
    ModuleSpec("example-artifact-runtime", "Artifact Store Runtime",
        "Content-addressed in-memory artifact storage keyed by SHA-256 with retention, deduplication, and verification",
        "Bytes stay in memory; digests name content and metadata is immutable while active",
        "Per-artifact byte cap, total store quota, metadata byte cap, bounded audit log",
        ("store_artifact", "load_artifact", "verify_artifact", "artifact_manifest"),
        ("store", "data", "media_type", "metadata", "retention_ms", "digest"),
        ("store_envelope", "load_envelope", "verify_envelope", "manifest"), requires=("example-workflow-runtime",)),
    ModuleSpec("example-runtime", "Sandboxed Step Runner",
        "Execute single steps inside compute, output, and time budgets with lifecycle disposal and cumulative metrics",
        "Steps receive only a StepContext bound to copied payload and their own budget",
        "Strict compute, UTF-8 output, and elapsed-time ceilings checked on every charge",
        ("run_step", "enforce_budget", "collect_metrics"),
        ("name", "fn", "timeout_ms", "max_output_bytes", "max_compute_units", "payload"), ("result", "metrics", "verdict"),
        requires=("example-artifact-runtime",)),
)
MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple((spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires)
MODULE_CAPABILITIES = tuple(sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
@dataclass(frozen=True)
class CompositionReport:
    """Validated runtime system composition."""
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
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities),
                "edges": [list(e) for e in self.edges], "dependencies": {k: list(v) for k, v in self.dependencies.items()},
                "diagnostics": [d.to_dict() for d in self.diagnostics]}
def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata, capability ownership, and requirements."""
    if not modules:
        return [Diagnostic("error", "EMPTY_REGISTRY", "registry must declare at least one module")]
    out: list[Diagnostic] = []; seen: set[str] = set(); owners: dict[str, str] = {}
    for m in modules:
        src = m.id
        if not src.strip():
            out.append(Diagnostic("error", "EMPTY_MODULE_ID", "module id must be non-empty")); continue
        bad = lambda code, msg: out.append(Diagnostic("error", code, msg, src))
        if src in seen: bad("DUPLICATE_MODULE_ID", f"module id {src!r} is duplicated")
        seen.add(src)
        for attr, code, label in (("name", "EMPTY_MODULE_NAME", "a name"), ("contract", "EMPTY_CONTRACT", "a contract"),
                                  ("isolation", "EMPTY_ISOLATION", "an isolation guarantee"), ("budgets", "EMPTY_BUDGETS", "budget guarantees")):
            if not str(getattr(m, attr)).strip(): bad(code, f"module {src!r} must declare {label}")
        for label, values in (("INPUTS", m.inputs), ("OUTPUTS", m.outputs)):
            if not values or any(not str(v).strip() for v in values): bad(f"EMPTY_{label}", f"module {src!r} must declare non-empty {label.lower()}")
        if not m.capabilities or any(not str(c).strip() for c in m.capabilities): bad("EMPTY_CAPABILITIES", f"module {src!r} must declare capabilities")
        if len(set(m.capabilities)) != len(m.capabilities): bad("DUPLICATE_LOCAL_CAPABILITY", f"module {src!r} repeats a capability")
        for cap in m.capabilities:
            if not str(cap).strip(): continue
            owner = owners.get(cap)
            if owner is not None and owner != src: bad("CAPABILITY_CONFLICT", f"capability {cap!r} is owned by both {owner!r} and {src!r}")
            else: owners[cap] = src
        if len(set(m.requires)) != len(m.requires): bad("DUPLICATE_REQUIREMENT", f"module {src!r} repeats a requirement")
    known = {m.id for m in modules}
    for m in modules:
        for req in m.requires:
            if req == m.id: out.append(Diagnostic("error", "SELF_REQUIREMENT", f"module {m.id!r} cannot require itself", m.id))
            elif req not in known: out.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"module {m.id!r} requires unknown {req!r}", m.id))
    return out
def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    out: list[Diagnostic] = []; known_set, seen = set(known), set()
    for source, target in edges:
        if source not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out
def _adjacency(modules: Sequence[ModuleSpec], edges: Sequence[tuple[str, str]] | None = None) -> dict[str, set[str]]:
    known = {m.id for m in modules}; adjacency: dict[str, set[str]] = {m.id: set() for m in modules}
    for m in modules:
        for req in m.requires:
            if req in known and req != m.id: adjacency.setdefault(req, set()).add(m.id)
    for source, target in edges if edges is not None else EDGES:
        if source in known and target in known and source != target: adjacency.setdefault(source, set()).add(target)
    return adjacency
def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node); return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None
def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                      edges: Sequence[tuple[str, str]] | None = None) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic lexicographic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules, edges); indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets: indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]; heapq.heapify(ready); order: list[str] = []
    while ready:
        node = heapq.heappop(ready); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: heapq.heappush(ready, target)
    out: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        out.append(Diagnostic("error", "MODULE_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle) if cycle else 'unknown cycle'}"))
        for node in sorted(set(adjacency) - set(order)):
            out.append(Diagnostic("error", "UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), out
def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete runtime system composition."""
    diagnostics = validate_registry(modules); diagnostics.extend(validate_edges(edges, [m.id for m in modules]))
    cycle = _find_cycle(_adjacency(modules, edges))
    if cycle is not None:
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_diags = topological_order(modules, edges)
    if not any(d.code == "MODULE_CYCLE" for d in diagnostics): diagnostics.extend(order_diags)
    status = "error" if any(d.severity == "error" for d in diagnostics) else "ok"
    caps = tuple(sorted({c for m in modules for c in m.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(status, tuple(m.id for m in modules), order, caps, tuple(edges), {m.id: tuple(m.requires) for m in modules}, tuple(diagnostics))
def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> dict[str, Any]:
    """Return a structured inventory of contracts, isolation, budgets, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for m in modules:
        for cap in m.capabilities: ownership.setdefault(cap, []).append(m.id)
    for owners in ownership.values(): owners.sort()
    order, _ = topological_order(modules)
    return {"count": len(modules), "order": list(order), "system_capabilities": list(SYSTEM_CAPABILITIES),
            "edges": [list(e) for e in EDGES],
            "modules": [{"id": m.id, "name": m.name, "version": m.version, "contract": m.contract, "isolation": m.isolation,
                         "budgets": m.budgets, "capabilities": list(m.capabilities), "inputs": list(m.inputs),
                         "outputs": list(m.outputs), "requires": list(m.requires)} for m in modules],
            "capabilities": dict(sorted(ownership.items()))}
@dataclass
class ManualClock:
    """Deterministic monotonic injected clock in integer milliseconds."""
    _now_ms: int = 0
    def __post_init__(self) -> None:
        if not _is_int(self._now_ms) or self._now_ms < 0: raise SystemError("clock start must be a non-negative integer")
    def __call__(self) -> int: return self._now_ms
    def now_ms(self) -> int: return self._now_ms
    def advance(self, delta_ms: int) -> int:
        if not _is_int(delta_ms) or delta_ms < 0: raise SystemError("clock advance must be a non-negative integer")
        self._now_ms += delta_ms; return self._now_ms
class _StepBudget:
    """Compute, UTF-8 output, and elapsed-time budget for one reference step."""
    def __init__(self, clock: ManualClock, timeout_ms: int, max_output_bytes: int, max_compute_units: int) -> None:
        if not all(_pos(v) for v in (timeout_ms, max_output_bytes, max_compute_units)): _fail("INVALID_BUDGET", "step budgets must be positive integers")
        self.clock, self.timeout_ms, self.max_output_bytes, self.max_compute_units = clock, timeout_ms, max_output_bytes, max_compute_units
        self.started_ms, self.compute_units, self.output_bytes, self.elapsed_ms = clock.now_ms(), 0, 0, 0
    def check_time(self) -> None:
        self.elapsed_ms = max(0, self.clock.now_ms() - self.started_ms)
        if self.elapsed_ms > self.timeout_ms: raise BudgetExceededError(f"time budget exhausted: {self.elapsed_ms}ms > {self.timeout_ms}ms")
    def charge_compute(self, units: int) -> None:
        self.compute_units += units; self.check_time()
        if self.compute_units > self.max_compute_units: raise BudgetExceededError(f"compute budget exhausted: {self.compute_units} > {self.max_compute_units}")
    def charge_output(self, nbytes: int) -> None:
        self.output_bytes += nbytes
        if self.output_bytes > self.max_output_bytes: raise BudgetExceededError(f"output budget exhausted: {self.output_bytes} > {self.max_output_bytes}")
    def settle(self) -> None: self.elapsed_ms = max(0, self.clock.now_ms() - self.started_ms)
    def spent(self) -> dict[str, int]:
        return {"compute_units": self.compute_units, "output_bytes": self.output_bytes, "elapsed_ms": self.elapsed_ms}
def enforce_budget(budget: _StepBudget, *, compute_units: int = 0, output_bytes: int = 0) -> dict[str, int]:
    """Charge costs against a step budget and raise as soon as a ceiling is crossed."""
    if compute_units: budget.charge_compute(compute_units)
    if output_bytes: budget.charge_output(output_bytes)
    budget.check_time(); return budget.spent()
class _StepContext:
    """Only channel a reference step has to payload, budget, and output capture."""
    def __init__(self, payload: Any, budget: _StepBudget) -> None:
        self.payload, self._budget, self._chunks = copy.deepcopy(payload), budget, []
    def spend(self, units: int) -> None: enforce_budget(self._budget, compute_units=units)
    def emit(self, text: str) -> None:
        enforce_budget(self._budget, output_bytes=len(text.encode("utf-8"))); self._chunks.append(text)
    @property
    def output(self) -> str: return "".join(self._chunks)
class _StepRunner:
    """In-memory reference step runner with lifecycle disposal and cumulative metrics."""
    def __init__(self, clock: ManualClock) -> None:
        self.clock, self._steps, self._disposed, self._metrics = clock, {}, set(), []
    def register(self, name: str, fn: Callable[[_StepContext], Any]) -> None:
        if name in self._steps: _fail("STEP_ALREADY_REGISTERED", f"step {name!r} is already registered")
        if not callable(fn): _fail("INVALID_HANDLER", "step handler must be callable")
        self._steps[name] = fn
    def run_step(self, name: str, payload: Any = None, timeout_ms: int = 5000, max_output_bytes: int = 65536,
                 max_compute_units: int = 10000) -> dict[str, Any]:
        if name not in self._steps: _fail("STEP_NOT_FOUND", f"no step named {name!r}")
        if name in self._disposed: _fail("STEP_DISPOSED", f"step {name!r} has been disposed")
        budget = _StepBudget(self.clock, timeout_ms, max_output_bytes, max_compute_units); ctx, value, error = _StepContext(payload, budget), None, None
        try: value = copy.deepcopy(self._steps[name](ctx)); status = "ok"
        except BudgetExceededError as exc: status, error = "budget_exceeded", str(exc)
        except Exception as exc: status, error = "failed", f"{type(exc).__name__}: {exc}"
        budget.settle(); text = ctx.output; truncated = len(text.encode("utf-8")) > max_output_bytes
        if truncated: text = text.encode("utf-8")[:max_output_bytes].decode("utf-8", "ignore")
        self._disposed.add(name); spent = budget.spent(); self._metrics.append({"name": name, "status": status, **spent})
        return {"name": name, "status": status, "value": value, "output": text, "error": error, "truncated": truncated, "spent": spent}
    def collect_metrics(self) -> list[dict[str, Any]]: return copy.deepcopy(self._metrics)
class _SandboxPool:
    """In-memory reference sandbox pool with slot leases, TTL sweep, and drain."""
    def __init__(self, name: str, clock: ManualClock, *, capacity: int = 2, default_ttl_ms: int = 30000, max_waiters: int | None = None) -> None:
        if not isinstance(name, str) or not NAME_RE.match(name): _fail("INVALID_CONFIG", "pool name has an invalid format")
        if not _pos(capacity) or not _pos(default_ttl_ms): _fail("INVALID_CONFIG", "capacity and default_ttl_ms must be positive integers")
        max_waiters = capacity * 2 if max_waiters is None else max_waiters
        if not _is_int(max_waiters) or max_waiters < 0: _fail("INVALID_CONFIG", "max_waiters must be a non-negative integer")
        self.name, self.clock, self.capacity, self.default_ttl_ms, self.max_waiters = name, clock, capacity, default_ttl_ms, max_waiters
        self.pool_id = hashlib.sha256(name.encode("utf-8")).hexdigest()[:8]; self._width = max(2, len(str(capacity)))
        self.state, self._leases, self._busy, self._waiters, self._closed = "open", {}, {}, [], {}
        self._lease_seq = self._request_seq = self._audit_seq = self._audit_dropped = 0; self._request_ids: set[str] = set()
        self._audit: list[dict[str, Any]] = []; self._counters = dict.fromkeys(("leases_granted", "leases_released", "leases_expired", "leases_revoked",
            "requests_queued", "requests_promoted", "requests_cancelled", "acquires_rejected", "drains"), 0)
    def _slot_id(self, i: int) -> str: return f"slot-{i + 1:0{self._width}d}"
    def _log(self, at_ms: int, event: str, **details: Any) -> None:
        self._audit_seq += 1; self._audit.append({"seq": self._audit_seq, "at_ms": at_ms, "event": event, "details": details})
        if len(self._audit) > 256: self._audit.pop(0); self._audit_dropped += 1
    def _free_slot(self) -> int | None: return next((i for i in range(self.capacity) if i not in self._busy), None)
    def _grant(self, owner: str, ttl_ms: int, request_id: str, now_ms: int, waiter: bool = False) -> dict[str, Any]:
        i = self._free_slot()
        if i is None: _fail("NO_FREE_SLOT", "internal invariant violated: no free slot")
        self._lease_seq += 1; gen, slot_id = self._lease_seq, self._slot_id(i)
        lease = {"lease_id": f"lease-{self.pool_id}-{gen:04d}", "request_id": request_id, "owner": owner, "slot_index": i,
                 "slot_id": slot_id, "generation": gen, "isolation_id": f"iso-{self.pool_id}-{i + 1:0{self._width}d}-{gen:04d}",
                 "acquired_at_ms": now_ms, "ttl_ms": ttl_ms, "expires_at_ms": now_ms + ttl_ms}
        self._leases[lease["lease_id"]] = lease; self._busy[i] = lease["lease_id"]; self._counters["leases_granted"] += 1
        if waiter: self._counters["requests_promoted"] += 1
        self._log(now_ms, "waiter_promoted" if waiter else "acquire_granted", lease_id=lease["lease_id"], request_id=request_id)
        return lease
    def _promote(self, now_ms: int) -> list[dict[str, Any]]:
        promoted: list[dict[str, Any]] = []
        while self.state == "open" and self._waiters and self._free_slot() is not None:
            w = self._waiters.pop(0); promoted.append(self._grant(w["owner"], w["ttl_ms"], w["request_id"], now_ms, True))
        return promoted
    def _finish_drain(self, now_ms: int) -> None:
        if self.state == "draining" and not self._leases: self.state = "drained"; self._log(now_ms, "pool_drained")
    def _sweep(self, now_ms: int) -> None:
        due = sorted((x for x in self._leases.values() if x["expires_at_ms"] <= now_ms), key=lambda x: (x["expires_at_ms"], x["slot_index"], x["lease_id"]))
        for lease in due:
            self._leases.pop(lease["lease_id"], None); self._busy.pop(lease["slot_index"], None); self._closed[lease["lease_id"]] = "expired"
            self._counters["leases_expired"] += 1; self._log(now_ms, "lease_expired", lease_id=lease["lease_id"])
        if due: self._promote(now_ms)
        self._finish_drain(now_ms)
def acquire_sandbox(pool: _SandboxPool, owner: str, *, ttl_ms: int | None = None, request_id: str | None = None, wait: bool = False) -> dict[str, Any]:
    """Acquire a slot lease immediately or enqueue a deterministic FIFO waiter."""
    if not isinstance(owner, str) or not owner.strip() or any(ord(ch) < 32 for ch in owner): _fail("INVALID_ARGUMENT", "owner must be a non-empty printable string")
    if not isinstance(wait, bool): _fail("INVALID_ARGUMENT", "wait must be a boolean")
    owner, ttl_ms = owner.strip(), pool.default_ttl_ms if ttl_ms is None else ttl_ms
    if not _pos(ttl_ms): _fail("INVALID_ARGUMENT", "ttl_ms must be a positive integer")
    if request_id is not None:
        if not isinstance(request_id, str) or not REQUEST_ID_RE.match(request_id): _fail("INVALID_ARGUMENT", "request_id has an invalid format")
        if request_id in pool._request_ids: _fail("DUPLICATE_REQUEST", f"request_id {request_id!r} was already used")
    now_ms = pool.clock.now_ms(); pool._sweep(now_ms)
    if pool.state in ("draining", "drained"): _fail(f"POOL_{pool.state.upper()}", f"pool is {pool.state} and rejects acquisitions")
    if request_id is None: pool._request_seq += 1; request_id = f"req-{pool.pool_id}-{pool._request_seq:04d}"
    if pool._free_slot() is not None:
        pool._request_ids.add(request_id)
        return {"status": "granted", "pool": pool.name, "request_id": request_id, "position": None, "lease": copy.deepcopy(pool._grant(owner, ttl_ms, request_id, now_ms))}
    if not wait: pool._counters["acquires_rejected"] += 1; _fail("POOL_EXHAUSTED", f"all {pool.capacity} sandbox slots are leased")
    if len(pool._waiters) >= pool.max_waiters: pool._counters["acquires_rejected"] += 1; _fail("QUEUE_FULL", f"waiting queue is full at {pool.max_waiters} requests")
    pool._request_ids.add(request_id); pool._waiters.append({"request_id": request_id, "owner": owner, "ttl_ms": ttl_ms, "enqueued_at_ms": now_ms})
    pool._counters["requests_queued"] += 1; pool._log(now_ms, "acquire_queued", request_id=request_id)
    return {"status": "queued", "pool": pool.name, "lease": None, "request_id": request_id, "position": len(pool._waiters)}
def release_sandbox(pool: _SandboxPool, lease_id: str, *, reason: str = "released") -> dict[str, Any]:
    """Release an active lease and promote FIFO waiters into freed slots."""
    if not isinstance(lease_id, str) or not lease_id.strip() or not isinstance(reason, str) or not reason.strip(): _fail("INVALID_ARGUMENT", "lease_id and reason must be non-empty strings")
    now_ms = pool.clock.now_ms(); pool._sweep(now_ms); lease = pool._leases.get(lease_id)
    if lease is None:
        terminal = pool._closed.get(lease_id)
        if terminal is not None: _fail("LEASE_NOT_ACTIVE", f"lease {lease_id!r} is already {terminal}")
        _fail("UNKNOWN_LEASE", f"no lease {lease_id!r} exists")
    pool._leases.pop(lease_id); pool._busy.pop(lease["slot_index"], None); pool._closed[lease_id] = "released"
    pool._counters["leases_released"] += 1; held_ms = max(0, now_ms - lease["acquired_at_ms"]); pool._log(now_ms, "lease_released", lease_id=lease_id)
    promoted = pool._promote(now_ms); pool._finish_drain(now_ms)
    return {"released": True, "lease_id": lease_id, "request_id": lease["request_id"], "slot_id": lease["slot_id"], "reason": reason.strip(),
            "held_ms": held_ms, "state": pool.state, "promoted": copy.deepcopy(promoted[0]) if promoted else None,
            "promoted_leases": copy.deepcopy(promoted), "active": len(pool._leases), "waiting": len(pool._waiters)}
def pool_status(pool: _SandboxPool, *, include_audit: bool = True, audit_limit: int = 20) -> dict[str, Any]:
    """Sweep expiry and return a copied pool snapshot with health and audit tail."""
    if not isinstance(include_audit, bool) or not _is_int(audit_limit) or audit_limit < 0: _fail("INVALID_ARGUMENT", "audit options must be valid")
    now_ms = pool.clock.now_ms(); pool._sweep(now_ms); active, waiting = len(pool._leases), len(pool._waiters)
    health = ("degraded" if waiting else "saturated" if active >= pool.capacity else "healthy") if pool.state == "open" else pool.state
    return {"pool": pool.name, "pool_id": pool.pool_id, "state": pool.state, "health": health, "capacity": pool.capacity,
            "active_count": active, "free_count": pool.capacity - active, "waiting_count": waiting, "max_waiters": pool.max_waiters,
            "default_ttl_ms": pool.default_ttl_ms, "now_ms": now_ms, "utilization_pct": round(active * 100.0 / pool.capacity, 2),
            "leases": [copy.deepcopy(x) for x in sorted(pool._leases.values(), key=lambda x: (x["slot_index"], x["lease_id"]))],
            "waiting": [dict(copy.deepcopy(x), position=i) for i, x in enumerate(pool._waiters, 1)], "counters": dict(pool._counters),
            "audit_count": pool._audit_seq, "audit_dropped": pool._audit_dropped,
            "audit": copy.deepcopy(pool._audit[-audit_limit:]) if include_audit and audit_limit > 0 else []}
def drain_pool(pool: _SandboxPool, *, force: bool = False) -> dict[str, Any]:
    """Stop acquisitions, cancel waiters, and optionally revoke active leases."""
    if not isinstance(force, bool): _fail("INVALID_ARGUMENT", "force must be a boolean")
    now_ms = pool.clock.now_ms(); cancelled, revoked = [], []
    if pool.state == "open":
        pool.state = "draining"; pool._counters["drains"] += 1; pool._log(now_ms, "pool_drain_started", force=force)
        waiters, pool._waiters = pool._waiters, []
        for w in waiters:
            cancelled.append(w["request_id"]); pool._counters["requests_cancelled"] += 1; pool._log(now_ms, "waiter_cancelled", request_id=w["request_id"])
    pool._sweep(now_ms)
    if force and pool.state == "draining":
        for lease in sorted(pool._leases.values(), key=lambda x: x["slot_index"]):
            pool._leases.pop(lease["lease_id"], None); pool._busy.pop(lease["slot_index"], None); pool._closed[lease["lease_id"]] = "revoked"
            pool._counters["leases_revoked"] += 1; revoked.append(lease["lease_id"]); pool._log(now_ms, "lease_revoked", lease_id=lease["lease_id"])
    pool._finish_drain(now_ms)
    return {"state": pool.state, "forced": force, "cancelled_requests": cancelled, "revoked_leases": revoked, "active": len(pool._leases),
            "waiting": len(pool._waiters), "status": pool_status(pool, include_audit=False, audit_limit=0)}
@dataclass(frozen=True)
class _TaskContext:
    """Input passed to a reference scheduler handler for one occurrence."""
    task_id: str
    occurrence_ms: int
    fired_at_ms: int
    run_number: int
    priority: int
    payload: Any
    @property
    def lateness_ms(self) -> int: return max(0, self.fired_at_ms - self.occurrence_ms)
class _TaskScheduler:
    """In-memory reference scheduler with deterministic due ordering and reports."""
    def __init__(self, name: str, clock: ManualClock, *, history_capacity: int = 10_000, audit_capacity: int = 512) -> None:
        if not isinstance(name, str) or not NAME_RE.match(name): _fail("INVALID_CONFIG", "scheduler name has an invalid format")
        self.name, self.clock, self.history_capacity, self.audit_capacity = name, clock, history_capacity, audit_capacity
        self._tasks: dict[str, dict[str, Any]] = {}; self._history: list[dict[str, Any]] = []; self._audit: list[dict[str, Any]] = []
        self._history_total = self._history_dropped = self._audit_seq = self._audit_dropped = 0
        self._fired: set[tuple[str, int]] = set(); self._running = False
        self._counters = dict.fromkeys(("scheduled", "runs_ok", "runs_failed", "runs_missed", "cancellations", "expirations", "completed"), 0)
    def _log(self, at_ms: int, event: str, task_id: str | None = None, **details: Any) -> None:
        self._audit_seq += 1; self._audit.append({"seq": self._audit_seq, "at_ms": at_ms, "event": event, "task_id": task_id, "details": details})
        if len(self._audit) > self.audit_capacity: self._audit.pop(0); self._audit_dropped += 1
    def _append_history(self, entry: dict[str, Any]) -> dict[str, Any]:
        self._history_total += 1; stored = dict(entry, seq=self._history_total); self._history.append(stored)
        if len(self._history) > self.history_capacity: self._history.pop(0); self._history_dropped += 1
        return stored
def _cron_next(expression: str, from_ms: int, horizon_days: int = 1830) -> int:
    """Resolve the next UTC minute matching a five-field numeric cron expression."""
    parts = expression.split() if isinstance(expression, str) else []
    if len(parts) != 5: _fail("INVALID_CRON", "cron expression needs exactly five fields")
    def field(text: str, low: int, high: int, sunday: bool = False) -> tuple[int, ...]:
        vals: set[int] = set()
        for part in text.split(","):
            step, base = 1, part
            if "/" in part:
                base, s = part.split("/", 1)
                if not s.isdigit() or int(s) <= 0: _fail("INVALID_CRON", "cron step must be positive")
                step = int(s)
            if base == "*": start, end = low, high
            elif "-" in base:
                a, _, b = base.partition("-")
                if not (a.isdigit() and b.isdigit()): _fail("INVALID_CRON", "cron range is invalid")
                start, end = int(a), int(b)
            elif base.isdigit(): start = end = int(base)
            else: _fail("INVALID_CRON", "cron field is not numeric"); start, end = 0, 0
            if start < low or end > high or start > end: _fail("INVALID_CRON", "cron field is out of range")
            vals.update(range(start, end + 1, step))
        if sunday and 7 in vals: vals.discard(7); vals.add(0)
        if not vals: _fail("INVALID_CRON", "cron field matches no values")
        return tuple(sorted(vals))
    minutes, hours = field(parts[0], 0, 59), field(parts[1], 0, 23)
    doms, months, dows = field(parts[2], 1, 31), field(parts[3], 1, 12), field(parts[4], 0, 7, True)
    dom_wild, dow_wild = parts[2] == "*", parts[4] == "*"
    candidate = ((from_ms + 59_999) // 60_000) * 60_000; start = datetime.fromtimestamp(candidate / 1000, tz=timezone.utc).date()
    for offset in range(horizon_days + 1):
        day = start + timedelta(days=offset)
        dom_match, dow_match = day.day in doms, (day.weekday() + 1) % 7 in dows
        day_ok = True if dom_wild and dow_wild else dow_match if dom_wild else dom_match if dow_wild else dom_match or dow_match
        if day.month not in months or not day_ok: continue
        for hour in hours:
            for minute in minutes:
                due = int(datetime(day.year, day.month, day.day, hour, minute, tzinfo=timezone.utc).timestamp() * 1000)
                if due >= candidate: return due
    _fail("UNUSABLE_CRON", f"no occurrence within {horizon_days} days"); return -1
def _task_view(task: Mapping[str, Any]) -> dict[str, Any]:
    keys = ("task_id", "status", "trigger", "priority", "misfire_policy", "max_runs", "runs", "failures", "next_due_ms",
            "first_due_ms", "expires_at_ms", "created_at_ms", "last_fired_at_ms", "last_occurrence_ms", "cancel_reason", "terminal_reason", "payload")
    return copy.deepcopy({key: task[key] for key in keys})
def schedule_task(scheduler: _TaskScheduler, task_id: str, *, trigger: Mapping[str, Any], handler: Callable[[_TaskContext], Any],
                  payload: Any = None, priority: int = 0, max_runs: int | None = None, expires_at_ms: int | None = None,
                  misfire_policy: str = "run_once") -> dict[str, Any]:
    """Validate and register one deterministic scheduler task."""
    if not isinstance(task_id, str) or not STEP_ID_RE.match(task_id): _fail("INVALID_ARGUMENT", "task_id must match [a-z][a-z0-9_-]{0,63}")
    if task_id in scheduler._tasks: _fail("TASK_EXISTS", f"task id {task_id!r} is already registered")
    if not callable(handler) or not isinstance(trigger, Mapping): _fail("INVALID_ARGUMENT", "handler must be callable and trigger a mapping")
    if not _is_int(priority) or abs(priority) > 1_000_000: _fail("INVALID_ARGUMENT", "priority must be a bounded integer")
    if max_runs is not None and not _pos(max_runs): _fail("INVALID_ARGUMENT", "max_runs must be a positive integer or None")
    if expires_at_ms is not None and (not _is_int(expires_at_ms) or expires_at_ms < 0): _fail("INVALID_ARGUMENT", "expires_at_ms must be a non-negative integer")
    if misfire_policy not in MISFIRE_POLICIES: _fail("INVALID_ARGUMENT", "misfire_policy must be run_once, catch_up, or skip")
    now_ms, trigger_type, interval_ms, cron_expr = scheduler.clock.now_ms(), trigger.get("type"), None, None
    if trigger_type == "once":
        if set(trigger) - {"type", "at_ms", "delay_ms"} or (("at_ms" in trigger) == ("delay_ms" in trigger)): _fail("INVALID_TRIGGER", "once trigger needs exactly one of at_ms or delay_ms")
        value = trigger.get("at_ms", trigger.get("delay_ms"))
        if not _is_int(value) or value < 0: _fail("INVALID_TRIGGER", "once trigger time must be a non-negative integer")
        first_due = value if "at_ms" in trigger else now_ms + value; view: dict[str, Any] = {"type": "once", "at_ms": first_due}
    elif trigger_type == "interval":
        if set(trigger) - {"type", "interval_ms", "at_ms", "delay_ms"} or not _pos(trigger.get("interval_ms")): _fail("INVALID_TRIGGER", "interval trigger needs a positive interval_ms")
        interval_ms = int(trigger["interval_ms"])
        if "at_ms" in trigger and "delay_ms" in trigger: _fail("INVALID_TRIGGER", "use either at_ms or delay_ms, not both")
        if "at_ms" in trigger:
            at_ms = trigger["at_ms"]
            if not _is_int(at_ms) or at_ms < 0: _fail("INVALID_TRIGGER", "at_ms must be a non-negative integer")
            first_due = at_ms
        elif "delay_ms" in trigger:
            delay_ms = trigger["delay_ms"]
            if not _is_int(delay_ms) or delay_ms < 0: _fail("INVALID_TRIGGER", "delay_ms must be a non-negative integer")
            first_due = now_ms + delay_ms
        else: first_due = now_ms + interval_ms
        view = {"type": "interval", "interval_ms": interval_ms, "first_due_ms": first_due}
    elif trigger_type == "cron":
        if set(trigger) - {"type", "expression"} or not isinstance(trigger.get("expression"), str): _fail("INVALID_TRIGGER", "cron trigger needs only an expression string")
        cron_expr = " ".join(trigger["expression"].split()); first_due = _cron_next(cron_expr, now_ms)
        view = {"type": "cron", "expression": cron_expr, "first_due_ms": first_due}
    else: _fail("INVALID_TRIGGER", f"unsupported trigger type {trigger_type!r}"); first_due, view = 0, {}
    if expires_at_ms is not None and expires_at_ms <= first_due: _fail("INVALID_EXPIRY", "expires_at_ms must be greater than the first due time")
    try: stored_payload = copy.deepcopy(payload)
    except Exception as exc: raise ReferenceFailure("INVALID_ARGUMENT", "payload must be deep-copyable") from exc
    task = {"task_id": task_id, "trigger_type": trigger_type, "trigger": view, "interval_ms": interval_ms, "cron_expr": cron_expr,
            "priority": priority, "misfire_policy": misfire_policy, "max_runs": max_runs, "expires_at_ms": expires_at_ms, "handler": handler,
            "payload": stored_payload, "created_at_ms": now_ms, "first_due_ms": first_due, "next_due_ms": first_due, "status": "active",
            "runs": 0, "failures": 0, "last_fired_at_ms": None, "last_occurrence_ms": None, "cancel_reason": None, "terminal_reason": None}
    scheduler._tasks[task_id] = task; scheduler._counters["scheduled"] += 1; scheduler._log(now_ms, "task_scheduled", task_id, trigger=copy.deepcopy(view))
    return _task_view(task)
def _next_after(task: Mapping[str, Any], occurrence_ms: int) -> int:
    return occurrence_ms + int(task["interval_ms"]) if task["trigger_type"] == "interval" else _cron_next(task["cron_expr"], occurrence_ms + 1)
def _expire_overdue(scheduler: _TaskScheduler, now_ms: int) -> None:
    for task in sorted((t for t in scheduler._tasks.values() if t["status"] == "active" and t["expires_at_ms"] is not None and t["expires_at_ms"] <= now_ms),
                       key=lambda x: (x["expires_at_ms"], x["task_id"])):
        task["status"], task["next_due_ms"], task["terminal_reason"] = "expired", None, "expiry_reached"
        scheduler._counters["expirations"] += 1; scheduler._log(now_ms, "task_expired", task["task_id"])
def _record_missed(scheduler: _TaskScheduler, task: dict[str, Any], occurrence: int, now_ms: int, count: int) -> dict[str, Any]:
    entry = scheduler._append_history({"task_id": task["task_id"], "status": "missed", "occurrence_ms": occurrence, "fired_at_ms": now_ms,
        "lateness_ms": max(0, now_ms - occurrence), "run_number": task["runs"], "priority": task["priority"], "error": None, "value": None, "missed_count": count})
    scheduler._counters["runs_missed"] += count; scheduler._log(now_ms, "occurrences_missed", task["task_id"], missed_count=count); return entry
def run_due_tasks(scheduler: _TaskScheduler, *, limit: int | None = None) -> dict[str, Any]:
    """Fire due occurrences once each and return a deterministic run report."""
    limit = 100 if limit is None else limit
    if not _pos(limit): _fail("INVALID_ARGUMENT", "limit must be a positive integer")
    if scheduler._running: _fail("SCHEDULER_BUSY", "run_due_tasks is already running")
    now_ms = scheduler.clock.now_ms(); _expire_overdue(scheduler, now_ms); occurrences: list[dict[str, Any]] = []
    executed = ok_count = failed_count = missed_count = 0; touched: set[str] = set(); limit_reached = False; scheduler._running = True
    try:
        while True:
            candidates = [t for t in scheduler._tasks.values() if t["status"] == "active" and t["next_due_ms"] is not None and t["next_due_ms"] <= now_ms]
            if not candidates: break
            candidates.sort(key=lambda x: (x["next_due_ms"], -x["priority"], x["task_id"])); task = candidates[0]; occurrence = int(task["next_due_ms"])
            if executed >= limit: limit_reached = True; break
            touched.add(task["task_id"]); overdue = occurrence < now_ms
            if task["misfire_policy"] == "skip" and overdue:
                if task["trigger_type"] == "once": skipped, next_due = 1, None
                elif task["trigger_type"] == "interval":
                    skipped = (now_ms - occurrence) // int(task["interval_ms"]) + 1; next_due = occurrence + skipped * int(task["interval_ms"])
                else: skipped, next_due = 1, _next_after(task, now_ms)
                occurrences.append(_record_missed(scheduler, task, occurrence, now_ms, skipped)); missed_count += skipped
                if task["trigger_type"] == "once": task["status"], task["next_due_ms"], task["terminal_reason"] = "missed", None, "misfire_skipped"
                else: task["next_due_ms"] = next_due
                continue
            key = (task["task_id"], occurrence)
            if key in scheduler._fired: _fail("DUPLICATE_OCCURRENCE", f"occurrence {key!r} was already processed")
            scheduler._fired.add(key); task["runs"] += 1; task["last_fired_at_ms"], task["last_occurrence_ms"] = now_ms, occurrence
            ctx = _TaskContext(task["task_id"], occurrence, now_ms, task["runs"], task["priority"], copy.deepcopy(task["payload"]))
            status, error, value = "ok", None, None
            try: value = copy.deepcopy(task["handler"](ctx))
            except Exception as exc: status, error = "failed", f"{type(exc).__name__}: {exc}"; task["failures"] += 1
            scheduler._counters["runs_ok" if status == "ok" else "runs_failed"] += 1
            entry = scheduler._append_history({"task_id": task["task_id"], "status": status, "occurrence_ms": occurrence, "fired_at_ms": now_ms,
                "lateness_ms": max(0, now_ms - occurrence), "run_number": task["runs"], "priority": task["priority"], "error": error, "value": value, "missed_count": 0})
            occurrences.append(copy.deepcopy(entry)); executed += 1; ok_count += status == "ok"; failed_count += status != "ok"
            scheduler._log(now_ms, "occurrence_fired" if status == "ok" else "occurrence_failed", task["task_id"], occurrence_ms=occurrence)
            if task["status"] != "active": continue
            reason = "one_shot_completed" if task["trigger_type"] == "once" else "max_runs_reached" if task["max_runs"] is not None and task["runs"] >= task["max_runs"] else None
            if reason is not None:
                task["status"], task["next_due_ms"], task["terminal_reason"] = "completed", None, reason
                scheduler._counters["completed"] += 1; scheduler._log(now_ms, "task_completed", task["task_id"], reason=reason); continue
            if task["misfire_policy"] == "run_once" and overdue:
                if task["trigger_type"] == "interval":
                    skipped = (now_ms - occurrence) // int(task["interval_ms"]); next_due = occurrence + (skipped + 1) * int(task["interval_ms"])
                else: skipped, next_due = 0, _next_after(task, now_ms)
                if skipped > 0:
                    occurrences.append(copy.deepcopy(_record_missed(scheduler, task, _next_after(task, occurrence), now_ms, skipped))); missed_count += skipped
            else: next_due = _next_after(task, occurrence)
            if task["expires_at_ms"] is not None and next_due >= task["expires_at_ms"]:
                task["status"], task["next_due_ms"], task["terminal_reason"] = "expired", None, "expired_before_next_run"
                scheduler._counters["expirations"] += 1; scheduler._log(now_ms, "task_expired", task["task_id"])
            else: task["next_due_ms"] = next_due
        due_remaining = sum(1 for t in scheduler._tasks.values() if t["status"] == "active" and t["next_due_ms"] is not None and t["next_due_ms"] <= now_ms)
        return {"started_at_ms": now_ms, "finished_at_ms": scheduler.clock.now_ms(), "limit": limit, "occurrences": copy.deepcopy(occurrences),
                "executed_count": executed, "ok_count": ok_count, "failed_count": failed_count, "missed_count": missed_count,
                "limit_reached": limit_reached, "due_remaining": due_remaining, "touched_tasks": sorted(touched)}
    finally: scheduler._running = False
def cancel_task(scheduler: _TaskScheduler, task_id: str, *, reason: str = "cancelled") -> dict[str, Any]:
    """Cancel an active task; repeating cancellation is idempotent."""
    if not isinstance(task_id, str) or not task_id.strip() or not isinstance(reason, str) or not reason.strip(): _fail("INVALID_ARGUMENT", "task_id and reason must be non-empty strings")
    task = scheduler._tasks.get(task_id)
    if task is None: _fail("TASK_NOT_FOUND", f"no task named {task_id!r}")
    if task["status"] == "cancelled": return {"task_id": task_id, "cancelled": True, "changed": False, "status": "cancelled", "reason": task["cancel_reason"], "next_due_ms": None}
    if task["status"] != "active": _fail("TASK_NOT_ACTIVE", f"task {task_id!r} is {task['status']}")
    now_ms, previous_due = scheduler.clock.now_ms(), task["next_due_ms"]
    task["status"], task["next_due_ms"] = "cancelled", None; task["cancel_reason"], task["terminal_reason"] = reason.strip(), "cancelled"
    scheduler._counters["cancellations"] += 1; scheduler._log(now_ms, "task_cancelled", task_id, reason=reason.strip())
    return {"task_id": task_id, "cancelled": True, "changed": True, "status": "cancelled", "reason": reason.strip(),
            "previous_next_due_ms": previous_due, "next_due_ms": None, "cancelled_at_ms": now_ms}
def schedule_report(scheduler: _TaskScheduler, *, include_tasks: bool = True, include_audit: bool = True,
                    history_limit: int = 50, audit_limit: int = 50) -> dict[str, Any]:
    """Apply expiry at the current clock time and return a copied scheduler report."""
    if not isinstance(include_tasks, bool) or not isinstance(include_audit, bool): _fail("INVALID_ARGUMENT", "include flags must be booleans")
    if not _is_int(history_limit) or history_limit < 0 or not _is_int(audit_limit) or audit_limit < 0: _fail("INVALID_ARGUMENT", "history and audit limits must be non-negative")
    now_ms = scheduler.clock.now_ms(); _expire_overdue(scheduler, now_ms); status_counts = {s: 0 for s in TASK_STATUSES}
    for task in scheduler._tasks.values(): status_counts[task["status"]] += 1
    due_count = sum(1 for t in scheduler._tasks.values() if t["status"] == "active" and t["next_due_ms"] is not None and t["next_due_ms"] <= now_ms)
    return {"scheduler": scheduler.name, "now_ms": now_ms, "running": scheduler._running, "task_count": len(scheduler._tasks), "status_counts": status_counts,
            "due_count": due_count, "counters": dict(scheduler._counters), "tasks": [_task_view(scheduler._tasks[t]) for t in sorted(scheduler._tasks)] if include_tasks else [],
            "history_count": len(scheduler._history), "history_total": scheduler._history_total, "history_dropped": scheduler._history_dropped,
            "history": copy.deepcopy(scheduler._history[-history_limit:]) if history_limit else [], "audit_appended": scheduler._audit_seq,
            "audit_dropped": scheduler._audit_dropped, "audit": copy.deepcopy(scheduler._audit[-audit_limit:]) if include_audit and audit_limit else []}
class _ArtifactStore:
    """In-memory reference content-addressed artifact store with quota and retention."""
    def __init__(self, name: str, clock: ManualClock, *, max_artifact_bytes: int = 1_048_576, max_total_bytes: int = 8_388_608,
                 default_retention_ms: int | None = None, max_metadata_bytes: int = 8192) -> None:
        if not isinstance(name, str) or not NAME_RE.match(name): _fail("INVALID_CONFIG", "store name has an invalid format")
        if not _pos(max_artifact_bytes) or not _pos(max_total_bytes) or max_total_bytes < max_artifact_bytes: _fail("INVALID_CONFIG", "quota limits must be positive and ordered")
        if default_retention_ms is not None and not _pos(default_retention_ms): _fail("INVALID_CONFIG", "default_retention_ms must be positive or None")
        self.name, self.clock, self.max_artifact_bytes, self.max_total_bytes = name, clock, max_artifact_bytes, max_total_bytes
        self.default_retention_ms, self.max_metadata_bytes, self.total_bytes = default_retention_ms, max_metadata_bytes, 0
        self._records: dict[str, dict[str, Any]] = {}; self._tombstones: dict[str, int] = {}; self._audit: list[dict[str, Any]] = []
        self._audit_seq = self._audit_dropped = 0; self._counters = dict.fromkeys(("stored", "deduplicated", "loaded", "verified", "integrity_failures", "expired", "metadata_conflicts"), 0)
    def _log(self, at_ms: int, event: str, digest: str | None = None, **details: Any) -> None:
        self._audit_seq += 1; self._audit.append({"seq": self._audit_seq, "at_ms": at_ms, "event": event, "digest": digest, "details": details})
        if len(self._audit) > 256: self._audit.pop(0); self._audit_dropped += 1
    def _sweep(self, now_ms: int) -> None:
        for r in sorted((x for x in self._records.values() if x["expires_at_ms"] is not None and x["expires_at_ms"] <= now_ms), key=lambda x: x["digest"]):
            self._records.pop(r["digest"], None); self.total_bytes -= r["size"]; self._counters["expired"] += 1; self._tombstones[r["digest"]] = now_ms
            self._log(now_ms, "artifact_expired", r["digest"])
    def _lookup(self, digest: str, now_ms: int) -> dict[str, Any]:
        self._sweep(now_ms); record = self._records.get(digest)
        if record is not None: return record
        if digest in self._tombstones: _fail("ARTIFACT_EXPIRED", f"artifact {digest} expired")
        _fail("ARTIFACT_NOT_FOUND", f"no artifact with digest {digest}"); return {}
def _normalize_metadata(metadata: Any, max_bytes: int) -> dict[str, Any]:
    if metadata is None: return {}
    if not isinstance(metadata, Mapping): _fail("INVALID_METADATA", "metadata must be a mapping or None")
    out: dict[str, Any] = {}
    for key, value in metadata.items():
        if not isinstance(key, str) or not METADATA_KEY_RE.match(key): _fail("INVALID_METADATA", f"invalid metadata key {key!r}")
        if not (value is None or isinstance(value, (bool, int, float, str))) or (isinstance(value, float) and not math.isfinite(value)):
            _fail("INVALID_METADATA", f"metadata value for {key!r} must be a finite scalar")
        out[key] = value
    if len(json.dumps(out, sort_keys=True, separators=(",", ":")).encode("utf-8")) > max_bytes: _fail("METADATA_TOO_LARGE", "metadata exceeds the byte cap")
    return {k: out[k] for k in sorted(out)}
def store_artifact(store: _ArtifactStore, data: Any, *, media_type: str = "application/octet-stream",
                   metadata: Mapping[str, Any] | None = None, retention_ms: int | None = None) -> dict[str, Any]:
    """Store bytes under their SHA-256 digest with validation and deduplication."""
    if isinstance(data, str): payload = data.encode("utf-8")
    elif isinstance(data, (bytes, bytearray, memoryview)): payload = bytes(data)
    else: _fail("INVALID_DATA", "data must be bytes-like or a string"); payload = b""
    if not isinstance(media_type, str) or not MEDIA_TYPE_RE.match(media_type): _fail("INVALID_MEDIA_TYPE", "media_type must be lowercase type/subtype")
    normalized = _normalize_metadata(metadata, store.max_metadata_bytes); retention = store.default_retention_ms if retention_ms is None else retention_ms
    if retention is not None and not _pos(retention): _fail("INVALID_RETENTION", "retention_ms must be a positive integer or None")
    now_ms = store.clock.now_ms(); store._sweep(now_ms); digest, size = hashlib.sha256(payload).hexdigest(), len(payload); existing = store._records.get(digest)
    if existing is not None:
        if existing["media_type"] != media_type or existing["metadata"] != normalized or existing["retention_ms"] != retention:
            store._counters["metadata_conflicts"] += 1; _fail("METADATA_CONFLICT", f"artifact {digest} already exists with different attributes")
        store._counters["deduplicated"] += 1; store._log(now_ms, "artifact_deduplicated", digest)
        return {"created": False, "deduplicated": True, "digest": digest, "size": size, "media_type": existing["media_type"], "metadata": dict(existing["metadata"]),
                "stored_at_ms": existing["stored_at_ms"], "retention_ms": existing["retention_ms"], "expires_at_ms": existing["expires_at_ms"],
                "total_bytes": store.total_bytes, "artifact_count": len(store._records)}
    if size > store.max_artifact_bytes: _fail("ARTIFACT_TOO_LARGE", f"artifact is {size} bytes, limit is {store.max_artifact_bytes}")
    if store.total_bytes + size > store.max_total_bytes: _fail("STORE_QUOTA_EXCEEDED", "store quota would be exceeded")
    expires_at = now_ms + retention if retention is not None else None
    store._records[digest] = {"digest": digest, "data": payload, "size": size, "media_type": media_type, "metadata": normalized,
                              "stored_at_ms": now_ms, "retention_ms": retention, "expires_at_ms": expires_at}
    store._tombstones.pop(digest, None); store.total_bytes += size; store._counters["stored"] += 1; store._log(now_ms, "artifact_stored", digest)
    return {"created": True, "deduplicated": False, "digest": digest, "size": size, "media_type": media_type, "metadata": dict(normalized),
            "stored_at_ms": now_ms, "retention_ms": retention, "expires_at_ms": expires_at, "total_bytes": store.total_bytes, "artifact_count": len(store._records)}
def _validate_digest(digest: Any) -> str:
    if not isinstance(digest, str) or not DIGEST_RE.match(digest): _fail("INVALID_DIGEST", "digest must be 64 lowercase hex characters")
    return digest
def load_artifact(store: _ArtifactStore, digest: str) -> dict[str, Any]:
    """Return exact stored bytes after recomputing their SHA-256 digest."""
    digest = _validate_digest(digest); now_ms = store.clock.now_ms(); record = store._lookup(digest, now_ms); actual = hashlib.sha256(record["data"]).hexdigest()
    if actual != digest: store._counters["integrity_failures"] += 1; _fail("INTEGRITY_MISMATCH", f"stored bytes hash to {actual}")
    store._counters["loaded"] += 1; store._log(now_ms, "artifact_loaded", digest)
    return {"digest": digest, "data": record["data"], "size": record["size"], "media_type": record["media_type"], "metadata": dict(record["metadata"]),
            "stored_at_ms": record["stored_at_ms"], "retention_ms": record["retention_ms"], "expires_at_ms": record["expires_at_ms"], "verified": True}
def verify_artifact(store: _ArtifactStore, digest: str) -> dict[str, Any]:
    """Report whether stored bytes still hash to the key and recorded size."""
    digest = _validate_digest(digest); now_ms = store.clock.now_ms(); record = store._lookup(digest, now_ms); actual = hashlib.sha256(record["data"]).hexdigest()
    valid = actual == digest and len(record["data"]) == record["size"]; store._counters["verified"] += 1
    if not valid: store._counters["integrity_failures"] += 1
    store._log(now_ms, "artifact_verified" if valid else "integrity_failed", digest)
    return {"digest": digest, "valid": valid, "expected_digest": digest, "actual_digest": actual, "size": len(record["data"]),
            "recorded_size": record["size"], "verified_at_ms": now_ms, "reason": None if valid else "content hash or size does not match the digest record"}
def artifact_manifest(store: _ArtifactStore, *, include_audit: bool = False, audit_limit: int = 20) -> dict[str, Any]:
    """Return a deterministic manifest of live artifacts sorted by digest."""
    if not isinstance(include_audit, bool) or not _is_int(audit_limit) or audit_limit < 0: _fail("INVALID_ARGUMENT", "audit options must be valid")
    now_ms = store.clock.now_ms(); store._sweep(now_ms)
    artifacts = [{"digest": d, "size": r["size"], "media_type": r["media_type"], "metadata": dict(r["metadata"]), "stored_at_ms": r["stored_at_ms"],
                  "retention_ms": r["retention_ms"], "expires_at_ms": r["expires_at_ms"]} for d, r in sorted(store._records.items())]
    return {"store": store.name, "generated_at_ms": now_ms, "artifact_count": len(artifacts), "total_bytes": store.total_bytes,
            "max_total_bytes": store.max_total_bytes, "max_artifact_bytes": store.max_artifact_bytes, "default_retention_ms": store.default_retention_ms,
            "artifacts": artifacts, "counters": dict(store._counters), "audit_count": store._audit_seq, "audit_dropped": store._audit_dropped,
            "audit": copy.deepcopy(store._audit[-audit_limit:]) if include_audit and audit_limit else []}
class _WorkflowRuntime:
    """In-memory reference workflow runtime with active state and bounded history."""
    def __init__(self, clock: ManualClock, *, history_capacity: int = 256) -> None:
        self.clock, self.history_capacity = clock, history_capacity; self.active: dict[str, Any] | None = None
        self.sequence = self.started = self.completed = self.history_dropped = 0; self.status_counts = {"ok": 0, "failed": 0, "cancelled": 0}
        self.history: list[dict[str, Any]] = []; self.last_execution: dict[str, Any] | None = None; self.last_clock_ms: int | None = None
def _read_wf_clock(runtime: _WorkflowRuntime) -> int:
    value = runtime.clock.now_ms()
    if runtime.last_clock_ms is not None and value < runtime.last_clock_ms: _fail("INVALID_CLOCK", "clock moved backwards")
    runtime.last_clock_ms = value; return value
def compile_plan(step_specs: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Validate step definitions and compile them into a deterministic DAG plan."""
    if isinstance(step_specs, (str, bytes)) or not isinstance(step_specs, Sequence) or not step_specs: _fail("EMPTY_PLAN", "a plan must be a non-empty sequence of step mappings")
    parsed: dict[str, dict[str, Any]] = {}; declared: set[str] = set()
    for spec in step_specs:
        if not isinstance(spec, Mapping): _fail("INVALID_STEP", "each step must be a mapping")
        raw_id = spec.get("id")
        if not isinstance(raw_id, str) or not STEP_ID_RE.match(raw_id): _fail("INVALID_STEP_ID", f"step id {raw_id!r} is invalid")
        declared.add(raw_id)
        if raw_id in parsed: _fail("DUPLICATE_STEP_ID", f"step id {raw_id!r} is duplicated")
        if "depends_on" in spec and "deps" in spec: _fail("AMBIGUOUS_DEPENDENCIES", "use either depends_on or deps, not both")
        raw_deps = spec.get("depends_on", spec.get("deps", []))
        if not isinstance(raw_deps, (list, tuple)): _fail("INVALID_DEPENDENCIES", "depends_on must be a list of step ids")
        deps: list[str] = []
        for dep in raw_deps:
            if not isinstance(dep, str) or not STEP_ID_RE.match(dep): _fail("INVALID_DEPENDENCY", f"dependency {dep!r} is invalid")
            if dep == raw_id: _fail("SELF_DEPENDENCY", f"step {raw_id!r} cannot depend on itself")
            if dep in deps: _fail("DUPLICATE_DEPENDENCY", f"dependency {dep!r} is repeated")
            deps.append(dep)
        budgets = {}
        for name, default in (("timeout_ms", 1000), ("max_compute_units", 1000), ("max_output_bytes", 1024)):
            value = spec.get(name, default)
            if not _pos(value): _fail("INVALID_BUDGET", f"{name} must be a positive integer")
            budgets[name] = value
        parsed[raw_id] = {"id": raw_id, "depends_on": tuple(sorted(deps)), **budgets}
    for sid in sorted(parsed):
        for dep in parsed[sid]["depends_on"]:
            if dep not in declared: _fail("UNKNOWN_DEPENDENCY", f"step {sid!r} depends on unknown step {dep!r}")
    ids = sorted(parsed); indegree = {sid: len(parsed[sid]["depends_on"]) for sid in ids}; dependents: dict[str, list[str]] = {sid: [] for sid in ids}
    for sid in ids:
        for dep in parsed[sid]["depends_on"]: dependents[dep].append(sid)
    ready = [sid for sid in ids if indegree[sid] == 0]; heapq.heapify(ready); order: list[str] = []
    while ready:
        sid = heapq.heappop(ready); order.append(sid)
        for nxt in dependents[sid]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0: heapq.heappush(ready, nxt)
    if len(order) != len(ids):
        cycle = _find_cycle({dep: dependents[dep] for dep in ids}); _fail("CYCLE_DETECTED", f"dependency cycle detected: {' -> '.join(cycle) if cycle else 'unresolved'}")
    canonical = [{"id": sid, "depends_on": list(parsed[sid]["depends_on"]), "timeout_ms": parsed[sid]["timeout_ms"],
                  "max_compute_units": parsed[sid]["max_compute_units"], "max_output_bytes": parsed[sid]["max_output_bytes"]} for sid in ids]
    plan_id = hashlib.sha256(json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest(); depth: dict[str, int] = {}
    for sid in order:
        deps = parsed[sid]["depends_on"]; depth[sid] = 0 if not deps else 1 + max(depth[dep] for dep in deps)
    levels = tuple(tuple(sorted(s for s in ids if depth[s] == level)) for level in range(max(depth.values()) + 1))
    edges = tuple(sorted((dep, sid) for sid in ids for dep in parsed[sid]["depends_on"]))
    return {"plan_id": plan_id, "order": tuple(order), "levels": levels, "edges": edges, "steps": {sid: dict(parsed[sid]) for sid in ids}}
class _WorkflowContext:
    """Only channel a workflow step handler has to inputs, budgets, and cancellation."""
    def __init__(self, step: Mapping[str, Any], payload: Any, inputs: Mapping[str, Any], runtime: _WorkflowRuntime, execution_id: str, started_ms: int) -> None:
        self.step_id, self.execution_id = step["id"], execution_id; self.payload = copy.deepcopy(payload)
        self.inputs = {k: copy.deepcopy(v) for k, v in sorted(inputs.items())}; self._step, self._runtime, self._started_ms = step, runtime, started_ms
        self._chunks: list[str] = []; self._compute_units = self._output_bytes = 0
    @property
    def output(self) -> str: return "".join(self._chunks)
    @property
    def compute_units(self) -> int: return self._compute_units
    @property
    def output_bytes(self) -> int: return self._output_bytes
    def _check(self) -> None:
        active = self._runtime.active
        if active is not None and active["cancel_requested"]: raise ExecutionCancelledError(active["cancel_reason"] or "cancelled")
        elapsed = _read_wf_clock(self._runtime) - self._started_ms
        if elapsed > self._step["timeout_ms"]: raise BudgetExceededError(f"time budget exhausted: {elapsed}ms > {self._step['timeout_ms']}ms")
    def spend(self, units: int) -> None:
        if not _is_int(units) or units < 0: raise ValueError("units must be a non-negative integer")
        self._compute_units += units; self._check()
        if self._compute_units > self._step["max_compute_units"]: raise BudgetExceededError(f"compute budget exhausted: {self._compute_units} > {self._step['max_compute_units']}")
    def emit(self, text: str) -> None:
        self._output_bytes += len(text.encode("utf-8")); self._check()
        if self._output_bytes > self._step["max_output_bytes"]: raise BudgetExceededError(f"output budget exhausted: {self._output_bytes} > {self._step['max_output_bytes']}")
        self._chunks.append(text)
    def checkpoint(self) -> None: self._check()
def cancel_execution(runtime: _WorkflowRuntime, execution_id: str, *, reason: str = "cancelled") -> dict[str, Any]:
    """Request cooperative cancellation of the active execution; idempotent."""
    if not isinstance(execution_id, str) or not execution_id.strip() or not isinstance(reason, str) or not reason.strip(): _fail("INVALID_ARGUMENT", "execution_id and reason must be non-empty strings")
    active = runtime.active
    if active is None: _fail("NO_ACTIVE_EXECUTION", "there is no active execution to cancel")
    if active["execution_id"] != execution_id: _fail("UNKNOWN_EXECUTION", f"active execution is {active['execution_id']!r}, not {execution_id!r}")
    already = bool(active["cancel_requested"])
    if not already: active["cancel_requested"], active["cancel_reason"] = True, reason.strip()
    return {"execution_id": active["execution_id"], "plan_id": active["plan_id"], "cancel_requested": True, "reason": active["cancel_reason"], "already_requested": already}
def execute_plan(plan: Mapping[str, Any], handlers: Mapping[str, Callable[[_WorkflowContext], Any]], *, payload: Any = None,
                 runtime: _WorkflowRuntime | None = None) -> dict[str, Any]:
    """Execute a compiled plan in deterministic order with budgets and trace events."""
    if not isinstance(plan, Mapping) or not {"steps", "order", "plan_id"} <= set(plan): _fail("INVALID_PLAN", "plan must be compiled by compile_plan")
    if not isinstance(handlers, Mapping): _fail("INVALID_HANDLERS", "handlers must be a mapping of step id to callable")
    missing = [sid for sid in plan["order"] if sid not in handlers or not callable(handlers[sid])]
    if missing: _fail("MISSING_HANDLER", f"no callable handler for steps: {', '.join(missing)}")
    runtime = runtime or _WorkflowRuntime(ManualClock())
    if runtime.active is not None: _fail("EXECUTION_IN_PROGRESS", "another execution is still active")
    started_ms = _read_wf_clock(runtime); runtime.sequence += 1; execution_id = f"exec-{runtime.sequence:04d}-{str(plan['plan_id'])[:8]}"
    state: dict[str, Any] = {"execution_id": execution_id, "plan_id": plan["plan_id"], "current_step": None, "cancel_requested": False, "cancel_reason": None}
    runtime.active, runtime.started = state, runtime.started + 1; trace: list[dict[str, Any]] = []; results: dict[str, dict[str, Any]] = {}
    zero = {"compute_units": 0, "output_bytes": 0, "elapsed_ms": 0}
    def record(at_ms: int, event: str, step_id: str | None = None, details: Mapping[str, Any] | None = None) -> None:
        trace.append({"seq": len(trace) + 1, "at_ms": at_ms, "event": event, "step": step_id, "details": dict(details or {})})
    def terminal(step_id: str, status: str, error: str, at_ms: int) -> dict[str, Any]:
        return {"step_id": step_id, "status": status, "value": None, "output": "", "error": error, "spent": dict(zero), "started_ms": None, "finished_ms": at_ms}
    record(started_ms, "execution_started", None, {"execution_id": execution_id, "plan_id": plan["plan_id"], "step_count": len(plan["steps"])})
    try:
        for index, sid in enumerate(plan["order"]):
            now = runtime.last_clock_ms if runtime.last_clock_ms is not None else started_ms
            if state["cancel_requested"]:
                for rest in plan["order"][index:]:
                    if rest not in results:
                        results[rest] = terminal(rest, "cancelled", f"cancelled: {state['cancel_reason']}", now); record(now, "step_cancelled", rest, {"reason": state["cancel_reason"]})
                break
            step = plan["steps"][sid]; blocked = sorted(dep for dep in step["depends_on"] if results.get(dep, {}).get("status") != "ok")
            if blocked:
                reason = "dependency not satisfied: " + ", ".join(f"{dep}={results[dep]['status']}" for dep in blocked)
                results[sid] = terminal(sid, "skipped", reason, now); record(now, "step_skipped", sid, {"blocked_by": blocked}); continue
            step_started = _read_wf_clock(runtime); inputs = {dep: results[dep]["value"] for dep in step["depends_on"]}
            ctx = _WorkflowContext(step, payload, inputs, runtime, execution_id, step_started); status, error, value = "ok", None, None
            try: raw = handlers[sid](ctx); ctx.checkpoint(); value = copy.deepcopy(raw)
            except ExecutionCancelledError as exc: status, error, value = "cancelled", f"cancelled: {exc}", None
            except BudgetExceededError as exc: status, error, value = "budget_exceeded", str(exc), None
            except Exception as exc: status, error, value = "failed", f"{type(exc).__name__}: {exc}", None
            step_finished = _read_wf_clock(runtime); spent = {"compute_units": ctx.compute_units, "output_bytes": ctx.output_bytes, "elapsed_ms": max(0, step_finished - step_started)}
            results[sid] = {"step_id": sid, "status": status, "value": value, "output": ctx.output, "error": error, "spent": spent, "started_ms": step_started, "finished_ms": step_finished}
            if status == "ok": record(step_finished, "step_completed", sid, {"spent": spent})
            elif status == "cancelled": record(step_finished, "step_cancelled", sid, {"reason": state["cancel_reason"] or error})
            elif status == "budget_exceeded": record(step_finished, "step_budget_exceeded", sid, {"error": error, "spent": spent})
            else: record(step_finished, "step_failed", sid, {"error": error})
        finished_ms = runtime.last_clock_ms if runtime.last_clock_ms is not None else started_ms
        if state["cancel_requested"]:
            exec_status, exec_error = "cancelled", f"cancelled: {state['cancel_reason']}"; record(finished_ms, "execution_cancelled", None, {"reason": state["cancel_reason"]})
        elif any(x["status"] in ("failed", "budget_exceeded") for x in results.values()):
            failed = [x for x in results.values() if x["status"] in ("failed", "budget_exceeded")]; exec_status, exec_error = "failed", f"{failed[0]['step_id']}: {failed[0]['error']}"
            record(finished_ms, "execution_completed", None, {"status": exec_status})
        else: exec_status, exec_error = "ok", None; record(finished_ms, "execution_completed", None, {"status": exec_status})
        steps = [results[sid] for sid in plan["order"]]
        summary = {"execution_id": execution_id, "plan_id": plan["plan_id"], "status": exec_status, "started_ms": started_ms, "finished_ms": finished_ms, "error": exec_error,
                   "step_counts": {n: sum(1 for x in steps if x["status"] == n) for n in ("ok", "failed", "budget_exceeded", "skipped", "cancelled")}, "trace_events": len(trace)}
        runtime.completed += 1; runtime.status_counts[exec_status] += 1; runtime.last_execution = copy.deepcopy(summary); runtime.history.append(copy.deepcopy(summary))
        if len(runtime.history) > runtime.history_capacity: runtime.history.pop(0); runtime.history_dropped += 1
        return {"execution_id": execution_id, "plan_id": plan["plan_id"], "status": exec_status, "payload": copy.deepcopy(payload), "steps": copy.deepcopy(steps),
                "trace": copy.deepcopy(trace), "started_ms": started_ms, "finished_ms": finished_ms, "error": exec_error}
    finally: runtime.active = None
def runtime_status(runtime: _WorkflowRuntime) -> dict[str, Any]:
    """Return a copied status snapshot of the reference workflow runtime."""
    return {"runtime": "workflow-runtime", "state": "running" if runtime.active is not None else "idle", "active": copy.deepcopy(runtime.active),
            "executions_started": runtime.started, "executions_completed": runtime.completed, "status_counts": dict(runtime.status_counts),
            "history_count": len(runtime.history), "history_dropped": runtime.history_dropped, "history": copy.deepcopy(runtime.history),
            "last_execution": copy.deepcopy(runtime.last_execution), "last_clock_ms": runtime.last_clock_ms}
def _run_demo(options: Mapping[str, Any]) -> dict[str, Any]:
    """Run the deterministic offline lifecycle across all five composed modules."""
    start_ms = int(options.get("clock_start", 0)); clock = ManualClock(start_ms); trace: list[dict[str, Any]] = []; diagnostics: list[Diagnostic] = []
    def step(stage: str, module: str, action: str, outcome: str, **details: Any) -> None:
        trace.append({"seq": len(trace) + 1, "at_ms": clock.now_ms(), "stage": stage, "module": module, "action": action, "outcome": outcome, "details": copy.deepcopy(details)})
    pool = _SandboxPool("runtime-demo", clock, capacity=2, default_ttl_ms=30_000); scheduler = _TaskScheduler("runtime-demo", clock)
    workflow = _WorkflowRuntime(clock); store = _ArtifactStore("runtime-demo", clock, default_retention_ms=60_000); bundle: dict[str, Any] = {}; heartbeat_runs: list[int] = []
    def pipeline_job(task_ctx: _TaskContext) -> dict[str, Any]:
        acquired = acquire_sandbox(pool, "scheduler", request_id="pipeline-1", ttl_ms=5_000); lease_id = acquired["lease"]["lease_id"]
        step("execute", "example-sandbox-pool", "acquire_sandbox", acquired["status"], lease_id=lease_id, slot_id=acquired["lease"]["slot_id"])
        runner = _StepRunner(clock)
        def normalize(ctx: _StepContext) -> dict[str, int]:
            ctx.spend(2); ctx.emit("normalized"); return {"items": len(ctx.payload["items"])}
        def greedy(ctx: _StepContext) -> str:
            for _ in range(3): ctx.spend(10)
            return "unreachable"
        runner.register("normalize", normalize); runner.register("guard", greedy)
        normalized = runner.run_step("normalize", payload=task_ctx.payload)
        step("execute", "example-runtime", "run_step", normalized["status"], step="normalize", spent=normalized["spent"])
        guarded = runner.run_step("guard", payload=task_ctx.payload, max_compute_units=25)
        step("execute", "example-runtime", "run_step", guarded["status"], step="guard", error=guarded["error"], spent=guarded["spent"])
        if guarded["status"] == "budget_exceeded": diagnostics.append(_diag("warning", "STEP_BUDGET_EXCEEDED", guarded["error"] or "step budget exceeded", "example-runtime", step="guard"))
        metrics = runner.collect_metrics(); step("execute", "example-runtime", "collect_metrics", "ok", rows=len(metrics))
        plan = compile_plan([{"id": "extract", "max_compute_units": 20, "max_output_bytes": 128, "timeout_ms": 1000},
                             {"id": "transform", "depends_on": ["extract"]}, {"id": "publish", "depends_on": ["transform"]}])
        step("execute", "example-workflow-runtime", "compile_plan", "ok", plan_id=plan["plan_id"], order=list(plan["order"])); stored: dict[str, Any] = {}
        def extract(ctx: _WorkflowContext) -> dict[str, Any]:
            ctx.spend(2); clock.advance(1); ctx.emit("extract"); return {"items": list(ctx.payload["items"]), "label": ctx.payload["label"]}
        def transform(ctx: _WorkflowContext) -> dict[str, Any]:
            ctx.spend(3); clock.advance(1); source = ctx.inputs["extract"]; return {"label": source["label"], "total": sum(source["items"])}
        def publish(ctx: _WorkflowContext) -> dict[str, Any]:
            ctx.spend(1); clock.advance(1); result = ctx.inputs["transform"]; text = json.dumps(result, sort_keys=True, separators=(",", ":"))
            envelope = store_artifact(store, text, media_type="application/json", metadata={"label": result["label"], "total": result["total"]})
            stored["envelope"] = envelope; return {"digest": envelope["digest"], "size": envelope["size"]}
        execution = execute_plan(plan, {"extract": extract, "transform": transform, "publish": publish}, payload=task_ctx.payload, runtime=workflow)
        step("execute", "example-workflow-runtime", "execute_plan", execution["status"], execution_id=execution["execution_id"], steps=[f"{x['step_id']}:{x['status']}" for x in execution["steps"]])
        for item in execution["steps"]: step("execute", "example-workflow-runtime", "step", item["status"], step_id=item["step_id"], spent=item["spent"])
        envelope = stored["envelope"]; digest = envelope["digest"]
        step("execute", "example-artifact-runtime", "store_artifact", "created", digest=digest, size=envelope["size"])
        loaded = load_artifact(store, digest); load_summary = {"digest": loaded["digest"], "text": loaded["data"].decode("utf-8"), "size": loaded["size"], "media_type": loaded["media_type"], "verified": loaded["verified"]}
        step("execute", "example-artifact-runtime", "load_artifact", "ok", digest=digest, size=loaded["size"])
        verified = verify_artifact(store, digest); step("execute", "example-artifact-runtime", "verify_artifact", "valid" if verified["valid"] else "invalid", digest=digest)
        manifest = artifact_manifest(store, include_audit=True, audit_limit=10); step("execute", "example-artifact-runtime", "artifact_manifest", "ok", artifact_count=manifest["artifact_count"])
        cancel_requests: list[dict[str, Any]] = []
        def cancel_extract(ctx: _WorkflowContext) -> dict[str, Any]:
            ctx.spend(1); clock.advance(1); return {"items": [9], "label": "cancel-demo"}
        def cancel_transform(ctx: _WorkflowContext) -> dict[str, Any]:
            ctx.spend(1); cancel_requests.append(cancel_execution(workflow, ctx.execution_id, reason="operator cancel")); cancel_requests.append(cancel_execution(workflow, ctx.execution_id, reason="operator cancel"))
            clock.advance(1); return {"cancelled": True}
        def cancel_publish(ctx: _WorkflowContext) -> str: return "unreachable"
        cancelled = execute_plan(plan, {"extract": cancel_extract, "transform": cancel_transform, "publish": cancel_publish}, payload={"items": [9], "label": "cancel-demo"}, runtime=workflow)
        step("execute", "example-workflow-runtime", "cancel_execution", "accepted", already_requested=cancel_requests[0]["already_requested"] if cancel_requests else None)
        step("execute", "example-workflow-runtime", "execute_plan", cancelled["status"], execution_id=cancelled["execution_id"], steps=[f"{x['step_id']}:{x['status']}" for x in cancelled["steps"]])
        if cancelled["status"] == "cancelled": diagnostics.append(_diag("info", "WORKFLOW_CANCELLED", "cooperative cancellation recorded", "example-workflow-runtime", execution_id=cancelled["execution_id"]))
        snapshot = runtime_status(workflow); step("execute", "example-workflow-runtime", "runtime_status", snapshot["state"], executions_completed=snapshot["executions_completed"])
        released = release_sandbox(pool, lease_id, reason="pipeline complete"); step("execute", "example-sandbox-pool", "release_sandbox", "released", lease_id=lease_id, held_ms=released["held_ms"])
        bundle.update({"lease": acquired, "steps": {"results": [normalized, guarded], "metrics": metrics},
            "workflow": {"plan": {"plan_id": plan["plan_id"], "order": list(plan["order"]), "levels": [list(l) for l in plan["levels"]], "edges": [list(e) for e in plan["edges"]]},
                         "execution": execution, "cancellation": {"execution": cancelled, "requests": cancel_requests}, "status": snapshot},
            "artifacts": {"store": envelope, "load": load_summary, "verify": verified, "manifest": manifest}, "release": released})
        return {"lease_id": lease_id, "step_statuses": [normalized["status"], guarded["status"]], "workflow_status": execution["status"], "cancelled_status": cancelled["status"],
                "artifact_digest": digest, "artifact_valid": verified["valid"], "runtime_state": snapshot["state"]}
    def heartbeat_job(task_ctx: _TaskContext) -> dict[str, int]:
        heartbeat_runs.append(task_ctx.run_number); return {"heartbeat": task_ctx.run_number}
    def obsolete_job(ctx: _TaskContext) -> dict[str, bool]: return {"unexpected": True}
    scheduled_pipeline = schedule_task(scheduler, "pipeline", trigger={"type": "once", "delay_ms": 1000}, handler=pipeline_job, payload=dict(DEFAULT_TASK_PAYLOAD), priority=5)
    step("schedule", "example-scheduler-runtime", "schedule_task", "active", task_id="pipeline", first_due_ms=scheduled_pipeline["first_due_ms"])
    scheduled_heartbeat = schedule_task(scheduler, "heartbeat", trigger={"type": "interval", "interval_ms": 500, "delay_ms": 1000}, handler=heartbeat_job, priority=1, max_runs=2, misfire_policy="catch_up")
    step("schedule", "example-scheduler-runtime", "schedule_task", "active", task_id="heartbeat", first_due_ms=scheduled_heartbeat["first_due_ms"])
    scheduled_obsolete = schedule_task(scheduler, "obsolete", trigger={"type": "once", "delay_ms": 1500}, handler=obsolete_job)
    step("schedule", "example-scheduler-runtime", "schedule_task", "active", task_id="obsolete", first_due_ms=scheduled_obsolete["first_due_ms"])
    cancelled_obsolete = cancel_task(scheduler, "obsolete", reason="superseded"); cancelled_repeat = cancel_task(scheduler, "obsolete", reason="superseded")
    step("schedule", "example-scheduler-runtime", "cancel_task", "cancelled", task_id="obsolete", changed=cancelled_obsolete["changed"], repeated_changed=cancelled_repeat["changed"])
    clock.advance(1000); first_run = run_due_tasks(scheduler); step("run", "example-scheduler-runtime", "run_due_tasks", "ok", executed=first_run["executed_count"], ok=first_run["ok_count"], due_remaining=first_run["due_remaining"])
    retention = acquire_sandbox(pool, "retention", request_id="retention-1", ttl_ms=10_000); retention_id = retention["lease"]["lease_id"]
    step("drain", "example-sandbox-pool", "acquire_sandbox", retention["status"], lease_id=retention_id); before_drain = pool_status(pool, include_audit=False)
    step("drain", "example-sandbox-pool", "pool_status", before_drain["health"], active=before_drain["active_count"], state=before_drain["state"])
    drain_started = drain_pool(pool); step("drain", "example-sandbox-pool", "drain_pool", drain_started["state"], active=drain_started["active"])
    retention_release = release_sandbox(pool, retention_id, reason="retention complete"); step("drain", "example-sandbox-pool", "release_sandbox", retention_release["state"], lease_id=retention_id)
    final_pool = pool_status(pool, include_audit=True, audit_limit=20); step("drain", "example-sandbox-pool", "pool_status", final_pool["health"], active=final_pool["active_count"], state=final_pool["state"])
    clock.advance(500); second_run = run_due_tasks(scheduler); step("run", "example-scheduler-runtime", "run_due_tasks", "ok", executed=second_run["executed_count"], ok=second_run["ok_count"], due_remaining=second_run["due_remaining"])
    report = schedule_report(scheduler, include_audit=True, history_limit=20, audit_limit=20); step("report", "example-scheduler-runtime", "schedule_report", "ok", task_count=report["task_count"], due_count=report["due_count"])
    result = {"clock": {"start_ms": start_ms, "end_ms": clock.now_ms()},
              "scheduler": {"scheduled": [scheduled_pipeline, scheduled_heartbeat, scheduled_obsolete], "cancelled": {"first": cancelled_obsolete, "repeat": cancelled_repeat},
                            "runs": [first_run, second_run], "report": report, "heartbeat_runs": list(heartbeat_runs)},
              "pool": {"acquisitions": [bundle["lease"], retention], "releases": [bundle["release"], retention_release], "status_before_drain": before_drain, "drain": drain_started, "status": final_pool},
              "step_runner": bundle["steps"], "workflow": bundle["workflow"], "artifacts": bundle["artifacts"]}
    return {"status": "ok", "result": result, "trace": trace, "diagnostics": [x.to_dict() for x in diagnostics], "errors": []}
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [x.format() for x in report.diagnostics if x.severity == "error"]; warnings = [x.format() for x in report.diagnostics if x.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges], "dependencies": {k: list(v) for k, v in report.dependencies.items()}, "diagnostics": [x.to_dict() for x in report.diagnostics],
        "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping):
        result["status"], result["reason"] = "error", "invalid payload"; result["errors"] = errors + ["INVALID_PAYLOAD: payload must be an object"]; return result
    options = dict(payload or {}); unknown = sorted(set(options) - {"clock_start"})
    if unknown:
        result["status"], result["reason"] = "error", "unknown payload keys"; result["errors"] = errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]; return result
    clock_start = options.get("clock_start", 0)
    if not _is_int(clock_start) or clock_start < 0:
        result["status"], result["reason"] = "error", "invalid options"; result["errors"] = errors + ["INVALID_OPTIONS: clock_start must be a non-negative integer"]; return result
    try: outcome = _run_demo({"clock_start": clock_start})
    except ReferenceFailure as exc:
        result["status"], result["reason"] = "error", "demo execution failed"; result["errors"] = errors + [f"{exc.code}: {exc.message}"]
        result["diagnostics"] = result["diagnostics"] + [{"severity": "error", **exc.as_dict()}]; return result
    result["status"], result["result"], result["trace"] = outcome["status"], outcome["result"], outcome["trace"]
    result["diagnostics"] = result["diagnostics"] + outcome["diagnostics"]; result["errors"] = errors + outcome["errors"]
    return result
```

## Tests

### Input

```yaml
mode: demo
clock_start: 0
```

### Expected

```yaml
status: ok
order: [example-sandbox-pool, example-scheduler-runtime, example-workflow-runtime, example-artifact-runtime, example-runtime]
workflow_status: cancelled
artifact_valid: true
pool_state: drained
```

```python
def test_runtime_composition():
    report = validate_composition()
    assert report.ok and report.modules == MODULES
    assert report.order == ("example-sandbox-pool", "example-scheduler-runtime", "example-workflow-runtime",
                            "example-artifact-runtime", "example-runtime")
    assert len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities) and set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert len(CAPABILITIES) == 23 and len(set(CAPABILITIES)) == len(CAPABILITIES)
    assert validate_composition() == report and validate_composition().to_dict()["status"] == "ok"


def test_registry_validation_errors():
    assert "DUPLICATE_MODULE_ID" in {d.code for d in validate_registry(MODULE_SPECS + (MODULE_SPECS[0],))}
    conflict = MODULE_SPECS + (ModuleSpec("example-extra", "Extra", "x", "isolated", "bounded", ("run_step",), ("i",), ("o",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    blank = (ModuleSpec("", "", "", "", "", (), (), ()),)
    assert "EMPTY_MODULE_ID" in {d.code for d in validate_registry(blank)}
    empty = (ModuleSpec("bare", "Bare", "", "", "", ("c3",), ("i",), ("o",)),)
    assert {"EMPTY_CONTRACT", "EMPTY_ISOLATION", "EMPTY_BUDGETS"} <= {d.code for d in validate_registry(empty)}
    dup_cap = (ModuleSpec("dup", "Dup", "x", "isolated", "bounded", ("c1", "c1"), ("i",), ("o",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry(dup_cap)}
    broken = (ModuleSpec("bad", "Bad", "x", "isolated", "bounded", ("c1",), ("i",), ("o",), requires=("missing",)),)
    assert "UNKNOWN_REQUIREMENT" in {d.code for d in validate_registry(broken)}
    selfish = (ModuleSpec("self", "Self", "x", "isolated", "bounded", ("c2",), ("i",), ("o",), requires=("self",)),)
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry(selfish)}


def test_graph_cycle_and_dangling_edges():
    a = ModuleSpec("a", "A", "x", "isolated", "bounded", ("a1",), ("i",), ("o",), requires=("b",))
    b = ModuleSpec("b", "B", "x", "isolated", "bounded", ("b1",), ("i",), ("o",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == () and any(d.code == "MODULE_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "MODULE_CYCLE"} <= {d.code for d in report.diagnostics}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["diagnostics"] == [] and validated["errors"] == []
    assert validated["order"] == list(MODULES) and validated["inventory"]["count"] == 5
    assert validated["inventory"]["capabilities"]["run_step"] == ["example-runtime"]
    inv = run_system("inventory")
    assert inv["mode"] == "inventory" and [item["id"] for item in inv["inventory"]["modules"]] == list(MODULES)
    assert all(item["isolation"] and item["budgets"] and item["contract"] for item in inv["inventory"]["modules"])


def test_demo_lifecycle_outcomes():
    result = run_system("demo")
    assert result["status"] == "ok" and result["errors"] == [] and result["warnings"] == []
    demo = result["result"]
    assert demo["clock"] == {"start_ms": 0, "end_ms": 1505}
    steps = demo["step_runner"]
    assert [x["status"] for x in steps["results"]] == ["ok", "budget_exceeded"]
    assert [x["name"] for x in steps["metrics"]] == ["normalize", "guard"]
    assert steps["metrics"][0]["compute_units"] == 2 and steps["metrics"][1]["compute_units"] == 30
    workflow = demo["workflow"]
    assert workflow["plan"]["order"] == ["extract", "transform", "publish"]
    assert workflow["execution"]["status"] == "ok"
    assert [x["status"] for x in workflow["execution"]["steps"]] == ["ok", "ok", "ok"]
    cancelled = workflow["cancellation"]
    assert cancelled["execution"]["status"] == "cancelled"
    assert [x["status"] for x in cancelled["execution"]["steps"]] == ["ok", "cancelled", "cancelled"]
    assert [x["already_requested"] for x in cancelled["requests"]] == [False, True]
    assert workflow["status"]["state"] == "idle"
    assert workflow["status"]["status_counts"] == {"ok": 1, "failed": 0, "cancelled": 1}
    artifacts = demo["artifacts"]
    assert artifacts["load"]["text"] == '{"label":"runtime-demo","total":6}'
    assert artifacts["verify"]["valid"] is True and artifacts["manifest"]["artifact_count"] == 1
    assert artifacts["store"]["digest"] == artifacts["load"]["digest"]
    scheduler = demo["scheduler"]
    assert scheduler["heartbeat_runs"] == [1, 2]
    assert scheduler["cancelled"]["first"]["changed"] is True and scheduler["cancelled"]["repeat"]["changed"] is False
    assert [run["executed_count"] for run in scheduler["runs"]] == [2, 1]
    assert scheduler["report"]["status_counts"]["completed"] == 2 and scheduler["report"]["status_counts"]["cancelled"] == 1
    assert scheduler["report"]["due_count"] == 0
    pool = demo["pool"]
    assert pool["drain"]["state"] == "draining" and pool["drain"]["active"] == 1
    assert pool["status"]["state"] == "drained" and pool["status"]["health"] == "drained"
    assert pool["status"]["active_count"] == 0
    assert [x["seq"] for x in result["trace"]] == list(range(1, len(result["trace"]) + 1))
    actions = {x["action"] for x in result["trace"]}
    assert {"acquire_sandbox", "release_sandbox", "drain_pool", "run_step", "compile_plan", "execute_plan",
            "cancel_execution", "runtime_status", "store_artifact", "load_artifact", "verify_artifact",
            "artifact_manifest", "schedule_task", "cancel_task", "run_due_tasks", "schedule_report"} <= actions
    assert {"STEP_BUDGET_EXCEEDED", "WORKFLOW_CANCELLED"} <= {x["code"] for x in result["diagnostics"]}


def test_demo_determinism_and_input_errors():
    assert run_system("demo") == run_system("demo")
    assert run_system("demo", {"clock_start": 5000})["result"]["clock"] == {"start_ms": 5000, "end_ms": 6505}
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", "not-an-object")["status"] == "error"
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and "INVALID_PAYLOAD" in unknown["errors"][0]
    for bad_clock in (-1, True, "10"):
        bad = run_system("demo", {"clock_start": bad_clock})
        assert bad["status"] == "error" and "INVALID_OPTIONS" in bad["errors"][0]
    for bad_plan, code in (([{"id": "a", "depends_on": ["a"]}], "SELF_DEPENDENCY"),
                           ([{"id": "a", "depends_on": ["b"]}, {"id": "b", "depends_on": ["a"]}], "CYCLE_DETECTED"),
                           ([{"id": "a"}, {"id": "a"}], "DUPLICATE_STEP_ID"),
                           ([{"id": "a", "depends_on": ["missing"]}], "UNKNOWN_DEPENDENCY")):
        try:
            compile_plan(bad_plan)
        except ReferenceFailure as exc:
            assert exc.code == code
        else:
            raise AssertionError(f"{code} must be rejected")
```

## Examples

```python
result = run_system("demo", {"clock_start": 0})
print(result["status"], result["result"]["workflow"]["execution"]["status"],
      result["result"]["scheduler"]["report"]["status_counts"])
print(result["result"]["step_runner"]["metrics"])
print(result["result"]["pool"]["status"]["state"], result["result"]["artifacts"]["verify"]["valid"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five runtime modules and declares all dependencies in frontmatter.
- Duplicate ids, duplicate local capabilities, ownership conflicts, empty fields, unknown or self
  requirements, dangling edges, self edges, duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and matches the documented lifecycle chain.
- Every module capability has exactly one owner; system capabilities add compose, inventory,
  orchestrate, and validate.
- Demo mode exercises pool lease acquire, release, status, drain; scheduler schedule, run, cancel,
  report; workflow compile, execute, cancel, status; artifact store, load, verify, manifest; and step
  runner run, budget enforcement, and metrics with one injected clock and no external side effects.
- All modes return deterministic structured output; repeated demo runs are byte-for-byte identical.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per module |
| Empty metadata field | `EMPTY_*` | Declare name, contract, isolation, budgets, inputs, outputs |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference a declared module or remove the cycle |
| Dangling or invalid edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Point edges at declared distinct module ids |
| Composition cycle | `MODULE_CYCLE` | Remove the back edge that closes the cycle |
| Invalid mode | `SystemError` | Use `demo`, `inventory`, or `validate` |
| Invalid payload or option | `INVALID_PAYLOAD` / `INVALID_OPTIONS` | Pass an object with a non-negative integer `clock_start` |

## Quick Reference

- `MODULE_SPECS`: registry with contracts, isolation, budgets, inputs, outputs, and requirements.
- `MODULES`: module ids in registry order.
- `EDGES`: directed lifecycle edges for the composition chain.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic lexicographic order with cycle diagnostics.
- `inventory()`: structured contracts, isolation, budgets, and capability ownership.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Sandbox Pool Runtime](./modules/sandbox-pool.mam)
- [Deterministic Task Scheduler Runtime](./modules/scheduler-runtime.mam)
- [DAG Workflow Runtime](./modules/workflow-runtime.mam)
- [Artifact Store Runtime](./modules/artifact-runtime.mam)
- [Sandboxed Step Runner](./modules/runtime.mam)

## References

- [runtime README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
