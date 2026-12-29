---
# MAM Metadata
id: example-workflow-runtime
name: DAG Workflow Runtime
version: 2.0.0
type: runtime

author: MAM Team

description: >
  A deterministic in-memory DAG workflow runtime. It compiles step plans with
  dependency validation, cycle detection and a deterministic topological order,
  executes step callables inside compute, output and time budgets, supports
  cooperative cancellation, and reports per-step envelopes, trace events and a
  runtime status snapshot.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - runtime
  - workflow
  - dag

dependencies: []

capabilities:
  - compile_plan
  - execute_plan
  - cancel_execution
  - runtime_status

permissions:
  filesystem:
    - read
---

# DAG Workflow Runtime

## Purpose

A workflow is a graph, not a list. Steps declare what they depend on, and the
runtime is responsible for refusing impossible graphs before anything runs,
picking one reproducible execution order for the graphs it accepts, and handing
each step only the results of the dependencies it asked for.

This runtime is a pure in-memory model. It never spawns processes, threads or
background timers: order comes from Kahn's algorithm with a lexicographic
tie-break, elapsed time comes from an injected clock, and every state change
lands in a result envelope and a trace. Step bodies are ordinary deterministic
callables that see the runtime only through a `StepContext`, so a runaway step
can be stopped by its budget or by a cancellation request without leaving the
runtime in an inconsistent state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| step_specs | list | Yes | Step mappings with `id`, optional `depends_on` (`deps`), and budgets |
| plan | object | Yes | An `ExecutionPlan` returned by `compile_plan` |
| handlers | object | Yes | Mapping of step id to a callable taking a `StepContext` |
| payload | object | No | Read-only input copied into every step context |
| runtime | object | No | A `WorkflowRuntime`; one is created when omitted |
| clock | callable | No | Injected clock returning integer milliseconds, monotonic and non-negative |
| execution_id | string | Yes | Identifier of the active execution passed to `cancel_execution` |
| reason | string | No | Non-empty cancellation reason, defaults to `cancelled` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| plan | object | `plan_id`, `order`, `levels`, `edges` and compiled step definitions |
| result | object | Execution envelope with `execution_id`, `status`, `steps`, `trace` and timing |
| cancellation | object | `execution_id`, `plan_id`, `cancel_requested`, `reason`, `already_requested` |
| status | object | Runtime snapshot with active execution, counters, history and last execution |

## Capabilities

### compile_plan

Validate a list of step definitions, reject duplicate ids, unknown or duplicate
dependencies, self-dependencies, invalid budgets and cycles, then return an
immutable `ExecutionPlan` with a deterministic topological order, dependency
levels, edges and a content-derived `plan_id`.

### execute_plan

Run a compiled plan over a handler mapping in plan order. Each step receives the
values of its direct dependencies, is charged against its own budget, and is
recorded as `ok`, `failed`, `budget_exceeded`, `skipped` or `cancelled`. The
returned `ExecutionResult` carries every step envelope plus an ordered trace.

### cancel_execution

Request cooperative cancellation of the runtime's active execution. The call is
idempotent: the first reason wins, later calls report `already_requested`, and
steps observe the request at their next checkpoint, charge or commit.

### runtime_status

Return a deep-copied snapshot of the runtime: current state (`idle` or
`running`), active execution details, started/completed counters, per-status
counts, bounded history and the last execution summary.

## Execution Model

- `compile_plan` uses Kahn's algorithm with a min-heap over step ids. Among all
  steps whose dependencies are satisfied, the lexicographically smallest id is
  ordered next, so the order depends only on the graph and the ids.
- `levels` groups steps by longest dependency depth. Levels describe what could
  run in parallel; `order` is what this single-threaded runtime actually runs.
- Steps execute sequentially in `plan.order`. A step receives only the values
  of its direct dependencies through `ctx.inputs`, copied on hand-off.
- A failed, budget-exceeded or cancelled dependency blocks every descendant:
  descendants become `skipped` (or `cancelled` when cancellation was requested).
  Independent branches still run, and the execution ends `failed` if any step
  ended in a failure status without a cancellation request.
- The handler mapping is validated before the first step runs. Missing or
  non-callable handlers raise a request error and no step executes.
- The runtime records an ordered trace with monotonically increasing `seq`
  numbers; each event carries `at_ms`, `event`, `step` and `details`.

## Resource Limits

| Limit | Default | Enforcement |
|-------|---------|-------------|
| timeout_ms | 1000 | Checked against `clock() - started_ms` on every charge, checkpoint and step commit |
| max_compute_units | 1000 | Checked by `ctx.spend(units)` after the charge is applied |
| max_output_bytes | 1024 | Checked by `ctx.emit(text)` using UTF-8 byte length before the chunk is kept |
| history_capacity | 256 | Oldest runtime history summaries are dropped and counted |
| Cancel latency | checkpoints | Cancellation is cooperative and observed at the next checkpoint |

A charge that reaches the ceiling exactly is accepted; only a charge that pushes
the total past the ceiling raises `BudgetExceeded`. A timeout at exactly
`timeout_ms` is still within budget. The clock must return non-negative integer
milliseconds and must never move backwards during a runtime's lifetime.

## Lifecycle

1. `compiled` — `compile_plan` validates the graph and derives `plan_id`,
   `order`, `levels` and `edges`.
2. `requested` — `execute_plan` validates the runtime, clock, handlers and
   payload, then creates an execution id such as `exec-0001-1a2b3c4d`.
3. `running` — the runtime becomes active, `execution_started` is traced and
   steps execute one by one with per-step contexts and budgets.
4. `terminal` — the execution finishes as `ok`, `failed` or `cancelled`; a final
   trace event is appended and active state is cleared.
5. `recorded` — counters, `last_execution` and bounded history are updated, and
   `runtime_status` reflects the idle runtime again.

## Conformance

- Compiling the same step definitions always yields the same `plan_id`, `order`,
  `levels` and `edges`, independent of dictionary key order or dependency list
  order.
- A plan with a duplicate id, unknown dependency, self-dependency, invalid budget
  or cycle is rejected with structured diagnostics and never partially runs.
- Every step appears exactly once in `result.steps`, in `plan.order`.
- A step runs only when all its dependencies ended `ok`; otherwise it is
  `skipped` (or `cancelled` after a cancellation request).
- A step receives deep copies of `payload` and of its direct dependency values;
  mutating them cannot alter another step's inputs or the caller's objects.
- Each budget violation terminates the step with `budget_exceeded`; a handler
  exception terminates it with `failed`; neither escapes `execute_plan`.
- Once `cancel_execution` succeeds for the active execution, no further handler
  starts and the execution result is `cancelled`.
- `runtime_status` returns copies; mutating the snapshot never mutates runtime
  state.

## Failure Modes

| Failure | Detection | Outcome |
|---------|-----------|---------|
| Duplicate step id | duplicate check in `compile_plan` | `PlanValidationError`, code `DUPLICATE_STEP_ID` |
| Unknown dependency | dependency table check | `PlanValidationError`, code `UNKNOWN_DEPENDENCY` |
| Dependency cycle | remaining nodes after Kahn | `PlanValidationError`, code `CYCLE_DETECTED` with cycle path |
| Invalid step or budget | field and integer validation | `PlanValidationError`, codes `INVALID_STEP`, `INVALID_BUDGET` |
| Missing or non-callable handler | pre-flight handler scan | `ExecutionRequestError`, codes `MISSING_HANDLER`, `INVALID_HANDLER` |
| Handler exception | step boundary catch | step `failed`, error `Type: message`; descendants skipped |
| Compute/output/time budget | `StepContext` charge and checkpoint | step `budget_exceeded`; descendants skipped |
| Cancellation request | active state checked at checkpoints | step and remaining steps `cancelled`; execution `cancelled` |
| Clock moves backwards or bad return | monotonic clock guard | request error `INVALID_CLOCK` before start, or step `failed` with `ClockFault` |
| Cancel unknown execution | active id comparison | `CancellationError`, codes `NO_ACTIVE_EXECUTION` or `UNKNOWN_EXECUTION` |

## Quick Reference

| Function | Signature | Returns |
|----------|-----------|---------|
| `compile_plan` | `compile_plan(step_specs)` | `ExecutionPlan` |
| `execute_plan` | `execute_plan(plan, handlers, *, payload=None, runtime=None, clock=None)` | `ExecutionResult` |
| `cancel_execution` | `cancel_execution(runtime, execution_id, reason="cancelled")` | cancellation dict |
| `runtime_status` | `runtime_status(runtime)` | status snapshot dict |

Step statuses: `ok`, `failed`, `budget_exceeded`, `skipped`, `cancelled`.
Execution statuses: `ok`, `failed`, `cancelled`. Plan-level failures raise
`PlanValidationError`; execution request failures raise `ExecutionRequestError`;
cancellation targeting failures raise `CancellationError`.

## Rules

- Step ids are lowercase kebab/snake identifiers matching `^[a-z][a-z0-9_-]{0,63}$`.
- Each step uses `depends_on` (or its alias `deps`), never both at once.
- Dependency lists are sorted and deduplicated into the compiled step; an
  explicit duplicate entry is a validation error rather than a silent merge.
- Dependencies must be declared in the same plan; forward references are fine,
  missing targets are not.
- Step budgets are positive integers; booleans are rejected as integers.
- Steps execute in `plan.order`; there is no implicit parallelism, retry or
  background execution in this runtime.
- A step that returns a value gets a deep copy stored in the envelope; values
  that cannot be deep-copied fail the step deterministically.
- Classification of a step outcome: cancellation wins over budget, budget wins
  over a raised exception only when the budget check itself raises first.
- `execute_plan` refuses to start while another execution is active on the same
  runtime, and refuses to receive both `runtime` and `clock`.
- The runtime performs no filesystem, network, subprocess or wall-clock access.

## Workflow

```mermaid
flowchart TD
    A[step_specs] --> B[compile_plan]
    B --> C{valid DAG}
    C -->|no| D[PlanValidationError diagnostics]
    C -->|yes| E[ExecutionPlan: order levels edges plan_id]
    E --> F[execute_plan validates handlers and clock]
    F --> G[register active execution and trace start]
    G --> H{next step in order}
    H -->|dependencies not ok| I[mark skipped]
    H -->|cancellation requested| J[mark remaining cancelled]
    H -->|ready| K[StepContext with copied inputs]
    K --> L[handler charges budget and checkpoints]
    L --> M{outcome}
    M -->|ok| N[store copied value and emit trace]
    M -->|failed or budget_exceeded| O[store error and emit trace]
    M -->|cancelled| P[store cancelled and emit trace]
    N --> H
    O --> H
    P --> H
    I --> H
    J --> Q[finalize execution status]
    H -->|no steps left| Q
    Q --> R[update runtime history and last execution]
    R --> S[ExecutionResult]
```

## Python

```python
"""Deterministic in-memory DAG workflow runtime with structured diagnostics."""

from __future__ import annotations

import copy
import hashlib
import heapq
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple

STEP_ID_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")
DEFAULT_TIMEOUT_MS = 1000
DEFAULT_MAX_COMPUTE_UNITS = 1000
DEFAULT_MAX_OUTPUT_BYTES = 1024
_ALLOWED_STEP_FIELDS = frozenset(
    {"id", "depends_on", "deps", "timeout_ms", "max_compute_units", "max_output_bytes"}
)


def _is_positive_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _zero_spent() -> Dict[str, int]:
    return {"compute_units": 0, "output_bytes": 0, "elapsed_ms": 0}


@dataclass(frozen=True)
class Diagnostic:
    """A single machine-readable diagnostic produced by the runtime."""

    code: str
    message: str
    step_id: Optional[str] = None
    details: Tuple[Tuple[str, Any], ...] = ()

    def as_dict(self) -> Dict[str, Any]:
        return {
            "code": self.code,
            "message": self.message,
            "step_id": self.step_id,
            "details": dict(self.details),
        }


class WorkflowRuntimeError(Exception):
    """Structured runtime error carrying one or more diagnostics."""

    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        if not diagnostics:
            raise ValueError("at least one diagnostic is required")
        self.diagnostics: Tuple[Diagnostic, ...] = tuple(diagnostics)
        first = self.diagnostics[0]
        suffix = f" (+{len(self.diagnostics) - 1} more)" if len(self.diagnostics) > 1 else ""
        super().__init__(f"{first.code}: {first.message}{suffix}")

    @property
    def codes(self) -> Tuple[str, ...]:
        return tuple(item.code for item in self.diagnostics)

    def as_dict(self) -> Dict[str, Any]:
        return {
            "error": type(self).__name__,
            "message": str(self),
            "diagnostics": [item.as_dict() for item in self.diagnostics],
        }


class PlanValidationError(WorkflowRuntimeError):
    """Raised when compile_plan rejects a plan definition."""


class ExecutionRequestError(WorkflowRuntimeError):
    """Raised when execute_plan cannot start for a request-level reason."""


class CancellationError(WorkflowRuntimeError):
    """Raised when cancel_execution cannot target the active execution."""


class BudgetExceeded(Exception):
    """Raised inside a step the moment one of its budgets is exhausted."""


class ExecutionCancelled(Exception):
    """Raised inside a step when cooperative cancellation is observed."""


class ClockFault(Exception):
    """Raised when the injected clock violates its contract."""


class ManualClock:
    """Deterministic mutable clock used by tests and local simulations."""

    def __init__(self, now_ms: int = 0) -> None:
        if not _is_positive_int(now_ms) and not (isinstance(now_ms, int) and not isinstance(now_ms, bool) and now_ms >= 0):
            raise ValueError("now_ms must be a non-negative integer")
        self._now_ms = now_ms

    def __call__(self) -> int:
        return self._now_ms

    def now_ms(self) -> int:
        return self._now_ms

    def advance(self, delta_ms: int) -> int:
        if isinstance(delta_ms, bool) or not isinstance(delta_ms, int) or delta_ms < 0:
            raise ValueError("delta_ms must be a non-negative integer")
        self._now_ms += delta_ms
        return self._now_ms


@dataclass(frozen=True)
class StepDefinition:
    """A validated, immutable step definition."""

    step_id: str
    depends_on: Tuple[str, ...]
    timeout_ms: int
    max_compute_units: int
    max_output_bytes: int

    def as_dict(self) -> Dict[str, Any]:
        return {
            "id": self.step_id,
            "depends_on": list(self.depends_on),
            "timeout_ms": self.timeout_ms,
            "max_compute_units": self.max_compute_units,
            "max_output_bytes": self.max_output_bytes,
        }


@dataclass(frozen=True)
class ExecutionPlan:
    """A compiled DAG with one deterministic topological order."""

    plan_id: str
    steps: Mapping[str, StepDefinition]
    order: Tuple[str, ...]
    levels: Tuple[Tuple[str, ...], ...]
    edges: Tuple[Tuple[str, str], ...]

    def as_dict(self) -> Dict[str, Any]:
        return {
            "plan_id": self.plan_id,
            "order": list(self.order),
            "levels": [list(level) for level in self.levels],
            "edges": [list(edge) for edge in self.edges],
            "steps": [self.steps[sid].as_dict() for sid in sorted(self.steps)],
        }


def _find_cycle(nodes: Sequence[str], deps_map: Mapping[str, Tuple[str, ...]]) -> List[str]:
    allowed = set(nodes)
    color: Dict[str, int] = {node: 0 for node in allowed}
    stack: List[str] = []

    def visit(node: str) -> Optional[List[str]]:
        color[node] = 1
        stack.append(node)
        for dep in deps_map[node]:
            if dep not in allowed:
                continue
            if color[dep] == 1:
                start = stack.index(dep)
                return stack[start:] + [dep]
            if color[dep] == 0:
                found = visit(dep)
                if found:
                    return found
        stack.pop()
        color[node] = 2
        return None

    for node in sorted(allowed):
        if color[node] == 0:
            found = visit(node)
            if found:
                return found
    return []


def compile_plan(step_specs: Sequence[Mapping[str, Any]]) -> ExecutionPlan:
    """Validate step definitions and compile them into an ExecutionPlan."""
    if isinstance(step_specs, (str, bytes)) or not isinstance(step_specs, Sequence):
        raise PlanValidationError(
            [Diagnostic("INVALID_PLAN", "step_specs must be a sequence of step mappings")]
        )
    if not step_specs:
        raise PlanValidationError([Diagnostic("EMPTY_PLAN", "a plan must contain at least one step")])

    diagnostics: List[Diagnostic] = []
    parsed: Dict[str, StepDefinition] = {}
    declared_ids: set[str] = set()

    for index, spec in enumerate(step_specs):
        if not isinstance(spec, Mapping):
            diagnostics.append(
                Diagnostic("INVALID_STEP", "each step must be a mapping", details=(("index", index),))
            )
            continue
        for key in sorted(set(spec) - _ALLOWED_STEP_FIELDS):
            diagnostics.append(
                Diagnostic(
                    "UNKNOWN_STEP_FIELD",
                    f"unknown step field {key!r}",
                    details=(("index", index), ("field", key)),
                )
            )
        raw_id = spec.get("id")
        if not isinstance(raw_id, str) or not STEP_ID_RE.match(raw_id):
            diagnostics.append(
                Diagnostic(
                    "INVALID_STEP_ID",
                    f"step id {raw_id!r} must match {STEP_ID_RE.pattern}",
                    details=(("index", index),),
                )
            )
            continue
        declared_ids.add(raw_id)
        if raw_id in parsed:
            diagnostics.append(
                Diagnostic("DUPLICATE_STEP_ID", f"step id {raw_id!r} is defined more than once", step_id=raw_id)
            )
            continue

        if "depends_on" in spec and "deps" in spec:
            diagnostics.append(
                Diagnostic("AMBIGUOUS_DEPENDENCIES", "use either 'depends_on' or 'deps', not both", step_id=raw_id)
            )
            raw_deps: Any = []
        elif "depends_on" in spec:
            raw_deps = spec["depends_on"]
        elif "deps" in spec:
            raw_deps = spec["deps"]
        else:
            raw_deps = []

        depends_on: List[str] = []
        if not isinstance(raw_deps, (list, tuple)):
            diagnostics.append(
                Diagnostic("INVALID_DEPENDENCIES", "depends_on must be a list of step ids", step_id=raw_id)
            )
        else:
            for dep in raw_deps:
                if not isinstance(dep, str) or not STEP_ID_RE.match(dep):
                    diagnostics.append(
                        Diagnostic(
                            "INVALID_DEPENDENCY",
                            f"dependency {dep!r} is not a valid step id",
                            step_id=raw_id,
                            details=(("dependency", repr(dep)),),
                        )
                    )
                    continue
                if dep == raw_id:
                    diagnostics.append(
                        Diagnostic("SELF_DEPENDENCY", f"step {raw_id!r} cannot depend on itself", step_id=raw_id)
                    )
                    continue
                if dep in depends_on:
                    diagnostics.append(
                        Diagnostic(
                            "DUPLICATE_DEPENDENCY",
                            f"dependency {dep!r} is listed more than once",
                            step_id=raw_id,
                            details=(("dependency", dep),),
                        )
                    )
                    continue
                depends_on.append(dep)

        budgets: Dict[str, int] = {}
        for field_name, default in (
            ("timeout_ms", DEFAULT_TIMEOUT_MS),
            ("max_compute_units", DEFAULT_MAX_COMPUTE_UNITS),
            ("max_output_bytes", DEFAULT_MAX_OUTPUT_BYTES),
        ):
            value = spec.get(field_name, default)
            if not _is_positive_int(value):
                diagnostics.append(
                    Diagnostic(
                        "INVALID_BUDGET",
                        f"{field_name} must be a positive integer",
                        step_id=raw_id,
                        details=(("field", field_name), ("value", repr(value))),
                    )
                )
                budgets[field_name] = default
            else:
                budgets[field_name] = value

        parsed[raw_id] = StepDefinition(
            step_id=raw_id,
            depends_on=tuple(sorted(depends_on)),
            timeout_ms=budgets["timeout_ms"],
            max_compute_units=budgets["max_compute_units"],
            max_output_bytes=budgets["max_output_bytes"],
        )

    for step_id in sorted(parsed):
        for dep in parsed[step_id].depends_on:
            if dep not in declared_ids:
                diagnostics.append(
                    Diagnostic(
                        "UNKNOWN_DEPENDENCY",
                        f"step {step_id!r} depends on unknown step {dep!r}",
                        step_id=step_id,
                        details=(("dependency", dep),),
                    )
                )

    if diagnostics:
        raise PlanValidationError(diagnostics)

    ids = sorted(parsed)
    indegree: Dict[str, int] = {sid: len(parsed[sid].depends_on) for sid in ids}
    dependents: Dict[str, List[str]] = {sid: [] for sid in ids}
    for sid in ids:
        for dep in parsed[sid].depends_on:
            dependents[dep].append(sid)

    ready: List[str] = [sid for sid in ids if indegree[sid] == 0]
    heapq.heapify(ready)
    order: List[str] = []
    while ready:
        sid = heapq.heappop(ready)
        order.append(sid)
        for nxt in dependents[sid]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                heapq.heappush(ready, nxt)

    if len(order) != len(ids):
        remaining = [sid for sid in ids if sid not in set(order)]
        deps_map = {sid: parsed[sid].depends_on for sid in remaining}
        cycle = _find_cycle(remaining, deps_map)
        path = " -> ".join(cycle) if cycle else "unresolved cycle"
        raise PlanValidationError(
            [
                Diagnostic(
                    "CYCLE_DETECTED",
                    f"dependency cycle detected: {path}",
                    step_id=cycle[0] if cycle else None,
                    details=(("cycle", list(cycle)),),
                )
            ]
        )

    canonical = [
        {
            "id": sid,
            "depends_on": list(parsed[sid].depends_on),
            "timeout_ms": parsed[sid].timeout_ms,
            "max_compute_units": parsed[sid].max_compute_units,
            "max_output_bytes": parsed[sid].max_output_bytes,
        }
        for sid in ids
    ]
    digest = hashlib.sha256(
        json.dumps(canonical, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ).hexdigest()

    depth: Dict[str, int] = {}
    for sid in order:
        deps = parsed[sid].depends_on
        depth[sid] = 0 if not deps else 1 + max(depth[dep] for dep in deps)
    level_count = max(depth.values()) + 1
    levels = tuple(
        tuple(sorted(sid for sid in ids if depth[sid] == level)) for level in range(level_count)
    )
    edges = tuple(sorted((dep, sid) for sid in ids for dep in parsed[sid].depends_on))

    return ExecutionPlan(
        plan_id=digest,
        steps={sid: parsed[sid] for sid in ids},
        order=tuple(order),
        levels=levels,
        edges=edges,
    )


@dataclass
class _ExecutionState:
    execution_id: str
    plan_id: str
    current_step: Optional[str] = None
    cancel_requested: bool = False
    cancel_reason: Optional[str] = None


class WorkflowRuntime:
    """Holds active execution state, status counters and execution history."""

    name = "workflow-runtime"

    def __init__(
        self,
        *,
        clock: Optional[Callable[[], int]] = None,
        history_capacity: int = 256,
    ) -> None:
        if clock is not None and not callable(clock):
            raise WorkflowRuntimeError(
                [Diagnostic("INVALID_CONFIG", "clock must be callable or None")]
            )
        if not _is_positive_int(history_capacity):
            raise WorkflowRuntimeError(
                [Diagnostic("INVALID_CONFIG", "history_capacity must be a positive integer")]
            )
        self._clock: Callable[[], int] = clock if clock is not None else ManualClock()
        self.history_capacity = history_capacity
        self._active: Optional[_ExecutionState] = None
        self._last_clock_ms: Optional[int] = None
        self._sequence = 0
        self._started = 0
        self._completed = 0
        self._status_counts: Dict[str, int] = {"ok": 0, "failed": 0, "cancelled": 0}
        self._history: List[Dict[str, Any]] = []
        self._history_dropped = 0
        self._last_execution: Optional[Dict[str, Any]] = None


def _read_clock(runtime: WorkflowRuntime) -> int:
    try:
        value = runtime._clock()
    except Exception as exc:
        raise ClockFault(f"clock raised {type(exc).__name__}: {exc}") from exc
    if isinstance(value, bool) or not isinstance(value, int):
        raise ClockFault(f"clock must return integer milliseconds, got {type(value).__name__}")
    if value < 0:
        raise ClockFault(f"clock must not be negative, got {value}")
    previous = runtime._last_clock_ms
    if previous is not None and value < previous:
        raise ClockFault(f"clock moved backwards from {previous} to {value}")
    runtime._last_clock_ms = value
    return value


def _request_cancel(runtime: WorkflowRuntime, state: _ExecutionState, reason: str) -> None:
    if not state.cancel_requested:
        state.cancel_requested = True
        state.cancel_reason = reason


class StepContext:
    """The only channel a step handler has to inputs, budgets and cancellation."""

    def __init__(
        self,
        step: StepDefinition,
        payload: Any,
        inputs: Mapping[str, Any],
        runtime: WorkflowRuntime,
        state: _ExecutionState,
        started_ms: int,
    ) -> None:
        self.step_id = step.step_id
        self.payload = copy.deepcopy(payload)
        self.inputs = {name: copy.deepcopy(value) for name, value in sorted(inputs.items())}
        self._step = step
        self._runtime = runtime
        self._state = state
        self._started_ms = started_ms
        self._chunks: List[str] = []
        self._compute_units = 0
        self._output_bytes = 0

    @property
    def output(self) -> str:
        return "".join(self._chunks)

    @property
    def compute_units(self) -> int:
        return self._compute_units

    @property
    def output_bytes(self) -> int:
        return self._output_bytes

    def now_ms(self) -> int:
        """Read the injected clock through the runtime's monotonic guard."""
        return _read_clock(self._runtime)

    def spend(self, units: int) -> None:
        """Charge compute units and enforce cancellation, time and compute limits."""
        if isinstance(units, bool) or not isinstance(units, int) or units < 0:
            raise ValueError("units must be a non-negative integer")
        self._compute_units += units
        self._check()
        if self._compute_units > self._step.max_compute_units:
            raise BudgetExceeded(
                f"compute budget exhausted: {self._compute_units} > {self._step.max_compute_units}"
            )

    def emit(self, text: str) -> None:
        """Append output text after charging its UTF-8 size against the output budget."""
        if not isinstance(text, str):
            raise TypeError("emit expects a string")
        size = len(text.encode("utf-8"))
        self._output_bytes += size
        self._check()
        if self._output_bytes > self._step.max_output_bytes:
            raise BudgetExceeded(
                f"output budget exhausted: {self._output_bytes} > {self._step.max_output_bytes}"
            )
        self._chunks.append(text)

    def checkpoint(self) -> None:
        """Observe cancellation and the time budget at a cooperative yield point."""
        self._check()

    def cancel(self, reason: str = "cancelled by step") -> None:
        """Request cooperative cancellation of the active execution."""
        if not isinstance(reason, str) or not reason.strip():
            raise ValueError("cancel reason must be a non-empty string")
        _request_cancel(self._runtime, self._state, reason.strip())

    def _check(self) -> None:
        if self._state.cancel_requested:
            raise ExecutionCancelled(self._state.cancel_reason or "cancelled")
        now = _read_clock(self._runtime)
        elapsed = now - self._started_ms
        if elapsed < 0:
            raise ClockFault(f"clock moved backwards during step {self.step_id!r}")
        if elapsed > self._step.timeout_ms:
            raise BudgetExceeded(f"time budget exhausted: {elapsed}ms > {self._step.timeout_ms}ms")


@dataclass
class StepExecution:
    """Result envelope for one compiled step."""

    step_id: str
    status: str
    value: Any = None
    output: str = ""
    error: Optional[str] = None
    spent: Dict[str, int] = None  # type: ignore[assignment]
    started_ms: Optional[int] = None
    finished_ms: Optional[int] = None

    def __post_init__(self) -> None:
        if self.spent is None:
            self.spent = _zero_spent()

    def as_dict(self) -> Dict[str, Any]:
        return {
            "step_id": self.step_id,
            "status": self.status,
            "value": copy.deepcopy(self.value),
            "output": self.output,
            "error": self.error,
            "spent": dict(self.spent),
            "started_ms": self.started_ms,
            "finished_ms": self.finished_ms,
        }


@dataclass
class ExecutionResult:
    """Envelope returned by execute_plan."""

    execution_id: str
    plan_id: str
    status: str
    payload: Any
    steps: Tuple[StepExecution, ...]
    trace: Tuple[Dict[str, Any], ...]
    started_ms: int
    finished_ms: int
    error: Optional[str] = None

    def step(self, step_id: str) -> StepExecution:
        for item in self.steps:
            if item.step_id == step_id:
                return item
        raise KeyError(f"no step {step_id!r} in execution {self.execution_id}")

    def as_dict(self) -> Dict[str, Any]:
        return {
            "execution_id": self.execution_id,
            "plan_id": self.plan_id,
            "status": self.status,
            "payload": copy.deepcopy(self.payload),
            "steps": [item.as_dict() for item in self.steps],
            "trace": copy.deepcopy(list(self.trace)),
            "started_ms": self.started_ms,
            "finished_ms": self.finished_ms,
            "error": self.error,
        }


def _terminal_step(step_id: str, status: str, error: str, now_ms: int) -> StepExecution:
    return StepExecution(
        step_id=step_id,
        status=status,
        value=None,
        output="",
        error=error,
        spent=_zero_spent(),
        started_ms=None,
        finished_ms=now_ms,
    )


def cancel_execution(
    runtime: WorkflowRuntime, execution_id: str, reason: str = "cancelled"
) -> Dict[str, Any]:
    """Request cooperative cancellation of the active execution; idempotent."""
    if not isinstance(runtime, WorkflowRuntime):
        raise TypeError("runtime must be a WorkflowRuntime")
    if not isinstance(execution_id, str) or not execution_id.strip():
        raise CancellationError(
            [Diagnostic("INVALID_ARGUMENT", "execution_id must be a non-empty string")]
        )
    if not isinstance(reason, str) or not reason.strip():
        raise CancellationError([Diagnostic("INVALID_ARGUMENT", "reason must be a non-empty string")])
    active = runtime._active
    if active is None:
        raise CancellationError(
            [Diagnostic("NO_ACTIVE_EXECUTION", "there is no active execution to cancel")]
        )
    if active.execution_id != execution_id:
        raise CancellationError(
            [
                Diagnostic(
                    "UNKNOWN_EXECUTION",
                    f"active execution is {active.execution_id!r}, not {execution_id!r}",
                    details=(("requested", execution_id), ("active", active.execution_id)),
                )
            ]
        )
    already = active.cancel_requested
    if not already:
        _request_cancel(runtime, active, reason.strip())
    return {
        "execution_id": active.execution_id,
        "plan_id": active.plan_id,
        "cancel_requested": True,
        "reason": active.cancel_reason,
        "already_requested": already,
    }


def execute_plan(
    plan: ExecutionPlan,
    handlers: Mapping[str, Callable[[StepContext], Any]],
    *,
    payload: Any = None,
    runtime: Optional[WorkflowRuntime] = None,
    clock: Optional[Callable[[], int]] = None,
) -> ExecutionResult:
    """Execute a compiled plan with deterministic ordering, budgets and traces."""
    if not isinstance(plan, ExecutionPlan):
        raise ExecutionRequestError(
            [Diagnostic("INVALID_PLAN", "plan must be an ExecutionPlan returned by compile_plan")]
        )
    if runtime is not None and not isinstance(runtime, WorkflowRuntime):
        raise ExecutionRequestError(
            [Diagnostic("INVALID_RUNTIME", "runtime must be a WorkflowRuntime or None")]
        )
    if runtime is not None and clock is not None:
        raise ExecutionRequestError(
            [Diagnostic("CLOCK_CONFLICT", "pass clock to the runtime or to execute_plan, not both")]
        )
    if runtime is None and clock is not None and not callable(clock):
        raise ExecutionRequestError([Diagnostic("INVALID_CLOCK", "clock must be callable")])
    if not isinstance(handlers, Mapping):
        raise ExecutionRequestError(
            [Diagnostic("INVALID_HANDLERS", "handlers must be a mapping of step id to callable")]
        )

    diagnostics: List[Diagnostic] = []
    for sid in plan.order:
        if sid not in handlers:
            diagnostics.append(
                Diagnostic("MISSING_HANDLER", f"no handler registered for step {sid!r}", step_id=sid)
            )
        elif not callable(handlers[sid]):
            diagnostics.append(
                Diagnostic("INVALID_HANDLER", f"handler for step {sid!r} is not callable", step_id=sid)
            )
    if diagnostics:
        raise ExecutionRequestError(diagnostics)

    if runtime is None:
        runtime = WorkflowRuntime(clock=clock)
    if runtime._active is not None:
        raise ExecutionRequestError(
            [
                Diagnostic(
                    "EXECUTION_IN_PROGRESS",
                    f"execution {runtime._active.execution_id!r} is still active",
                )
            ]
        )
    try:
        started_ms = _read_clock(runtime)
    except ClockFault as exc:
        raise ExecutionRequestError([Diagnostic("INVALID_CLOCK", str(exc))]) from exc

    runtime._sequence += 1
    execution_id = f"exec-{runtime._sequence:04d}-{plan.plan_id[:8]}"
    state = _ExecutionState(execution_id=execution_id, plan_id=plan.plan_id)
    runtime._active = state
    runtime._started += 1
    trace: List[Dict[str, Any]] = []

    def record(at_ms: int, event: str, step_id: Optional[str] = None, details: Optional[Dict[str, Any]] = None) -> None:
        trace.append(
            {
                "seq": len(trace) + 1,
                "at_ms": at_ms,
                "event": event,
                "step": step_id,
                "details": dict(details or {}),
            }
        )

    record(
        started_ms,
        "execution_started",
        None,
        {"execution_id": execution_id, "plan_id": plan.plan_id, "step_count": len(plan.steps)},
    )
    results: Dict[str, StepExecution] = {}

    try:
        for index, step_id in enumerate(plan.order):
            now_ms = runtime._last_clock_ms if runtime._last_clock_ms is not None else started_ms
            if state.cancel_requested:
                for rest_id in plan.order[index:]:
                    if rest_id in results:
                        continue
                    results[rest_id] = _terminal_step(
                        rest_id, "cancelled", f"cancelled: {state.cancel_reason}", now_ms
                    )
                    record(now_ms, "step_cancelled", rest_id, {"reason": state.cancel_reason})
                break

            step = plan.steps[step_id]
            blocked = sorted(dep for dep in step.depends_on if results[dep].status != "ok")
            if blocked:
                reason = "dependency not satisfied: " + ", ".join(
                    f"{dep}={results[dep].status}" for dep in blocked
                )
                results[step_id] = _terminal_step(step_id, "skipped", reason, now_ms)
                record(now_ms, "step_skipped", step_id, {"blocked_by": blocked})
                continue

            state.current_step = step_id
            try:
                step_started = _read_clock(runtime)
            except ClockFault as exc:
                results[step_id] = _terminal_step(step_id, "failed", f"ClockFault: {exc}", now_ms)
                record(runtime._last_clock_ms if runtime._last_clock_ms is not None else now_ms,
                       "step_failed", step_id, {"error": str(exc)})
                continue

            inputs = {dep: results[dep].value for dep in step.depends_on}
            context = StepContext(step, payload, inputs, runtime, state, step_started)
            value: Any = None
            status = "ok"
            error: Optional[str] = None
            try:
                value = handlers[step_id](context)
                context.checkpoint()
                value = copy.deepcopy(value)
            except ExecutionCancelled as exc:
                status, error, value = "cancelled", f"cancelled: {exc}", None
            except BudgetExceeded as exc:
                status, error, value = "budget_exceeded", str(exc), None
            except ClockFault as exc:
                status, error, value = "failed", f"ClockFault: {exc}", None
            except Exception as exc:
                status, error, value = "failed", f"{type(exc).__name__}: {exc}", None

            try:
                step_finished = _read_clock(runtime)
            except ClockFault as exc:
                if status == "ok":
                    status, error, value = "failed", f"ClockFault: {exc}", None
                step_finished = (
                    runtime._last_clock_ms if runtime._last_clock_ms is not None else step_started
                )
            spent = {
                "compute_units": context.compute_units,
                "output_bytes": context.output_bytes,
                "elapsed_ms": max(0, step_finished - step_started),
            }
            results[step_id] = StepExecution(
                step_id=step_id,
                status=status,
                value=value,
                output=context.output,
                error=error,
                spent=spent,
                started_ms=step_started,
                finished_ms=step_finished,
            )
            state.current_step = None
            if status == "ok":
                record(step_finished, "step_completed", step_id, {"spent": dict(spent)})
            elif status == "budget_exceeded":
                record(step_finished, "step_budget_exceeded", step_id, {"error": error, "spent": dict(spent)})
            elif status == "cancelled":
                record(step_finished, "step_cancelled", step_id, {"reason": state.cancel_reason or error})
            else:
                record(step_finished, "step_failed", step_id, {"error": error})

        state.current_step = None
        finished_ms = runtime._last_clock_ms if runtime._last_clock_ms is not None else started_ms
        if state.cancel_requested:
            exec_status = "cancelled"
            exec_error: Optional[str] = f"cancelled: {state.cancel_reason}"
            record(finished_ms, "execution_cancelled", None, {"reason": state.cancel_reason})
        elif any(item.status in ("failed", "budget_exceeded") for item in results.values()):
            exec_status = "failed"
            failed = [item for item in results.values() if item.status in ("failed", "budget_exceeded")]
            exec_error = f"{failed[0].step_id}: {failed[0].error}" if failed else "one or more steps failed"
            record(finished_ms, "execution_completed", None, {"status": exec_status})
        else:
            exec_status = "ok"
            exec_error = None
            record(finished_ms, "execution_completed", None, {"status": exec_status})

        ordered_results = tuple(results[sid] for sid in plan.order)
        result = ExecutionResult(
            execution_id=execution_id,
            plan_id=plan.plan_id,
            status=exec_status,
            payload=copy.deepcopy(payload),
            steps=ordered_results,
            trace=tuple(trace),
            started_ms=started_ms,
            finished_ms=finished_ms,
            error=exec_error,
        )
        summary = {
            "execution_id": execution_id,
            "plan_id": plan.plan_id,
            "status": exec_status,
            "started_ms": started_ms,
            "finished_ms": finished_ms,
            "error": exec_error,
            "step_counts": {
                name: sum(1 for item in ordered_results if item.status == name)
                for name in ("ok", "failed", "budget_exceeded", "skipped", "cancelled")
            },
            "trace_events": len(trace),
        }
        runtime._completed += 1
        runtime._status_counts[exec_status] += 1
        runtime._last_execution = copy.deepcopy(summary)
        runtime._history.append(copy.deepcopy(summary))
        if len(runtime._history) > runtime.history_capacity:
            runtime._history.pop(0)
            runtime._history_dropped += 1
        return result
    finally:
        runtime._active = None


def runtime_status(runtime: WorkflowRuntime) -> Dict[str, Any]:
    """Return a deep-copied status snapshot of the runtime."""
    if not isinstance(runtime, WorkflowRuntime):
        raise TypeError("runtime must be a WorkflowRuntime")
    active: Optional[Dict[str, Any]] = None
    if runtime._active is not None:
        state = runtime._active
        active = {
            "execution_id": state.execution_id,
            "plan_id": state.plan_id,
            "current_step": state.current_step,
            "cancel_requested": state.cancel_requested,
            "cancel_reason": state.cancel_reason,
        }
    return {
        "runtime": runtime.name,
        "state": "running" if active is not None else "idle",
        "active": active,
        "executions_started": runtime._started,
        "executions_completed": runtime._completed,
        "status_counts": dict(runtime._status_counts),
        "history_count": len(runtime._history),
        "history_dropped": runtime._history_dropped,
        "history": copy.deepcopy(runtime._history),
        "last_execution": copy.deepcopy(runtime._last_execution),
        "last_clock_ms": runtime._last_clock_ms,
    }
```

## Tests

### Input

```yaml
plan:
  - {id: fetch, max_compute_units: 10}
  - {id: left, depends_on: [fetch]}
  - {id: right, depends_on: [fetch]}
  - {id: join, depends_on: [left, right]}
run:
  - {id: fetch, max_compute_units: 10}
  - {id: left, depends_on: [fetch]}
  - {id: right, depends_on: [fetch]}
  - {id: join, depends_on: [left, right]}
payload: {seed: 3}
```

### Expected

```yaml
status: ok
order: [fetch, left, right, join]
```

```python
def _diamond_steps():
    return [
        {"id": "fetch", "max_compute_units": 10, "max_output_bytes": 64, "timeout_ms": 100},
        {"id": "left", "depends_on": ["fetch"]},
        {"id": "right", "depends_on": ["fetch"]},
        {"id": "join", "depends_on": ["left", "right"]},
    ]


def _diamond_handlers():
    def fetch(ctx):
        ctx.spend(2)
        return {"seed": ctx.payload["seed"]}

    def left(ctx):
        ctx.spend(1)
        ctx.emit("L")
        return ctx.inputs["fetch"]["seed"] + 1

    def right(ctx):
        ctx.spend(1)
        ctx.emit("R")
        return ctx.inputs["fetch"]["seed"] * 2

    def join(ctx):
        ctx.spend(1)
        return {"left": ctx.inputs["left"], "right": ctx.inputs["right"]}

    return {"fetch": fetch, "left": left, "right": right, "join": join}


def test_compile_plan_is_deterministic_and_uses_kahn_order():
    steps = [
        {"id": "a"},
        {"id": "b", "depends_on": ["a"]},
        {"id": "c", "depends_on": ["a"]},
        {"id": "z"},
    ]
    plan = compile_plan(steps)
    assert plan.order == ("a", "b", "c", "z")
    assert plan.levels == (("a", "z"), ("b", "c"))
    assert plan.edges == (("a", "b"), ("a", "c"))
    assert compile_plan(list(reversed(steps))).plan_id == plan.plan_id


def test_compile_plan_is_independent_of_dependency_listing_order():
    first = compile_plan(
        [{"id": "a"}, {"id": "b"}, {"id": "join", "depends_on": ["a", "b"]}]
    )
    second = compile_plan(
        [{"id": "b"}, {"id": "a"}, {"id": "join", "deps": ["b", "a"]}]
    )
    assert first.plan_id == second.plan_id
    assert first.order == second.order == ("a", "b", "join")
    assert first.steps["join"].depends_on == ("a", "b")


def test_compile_plan_rejects_duplicate_ids_and_unknown_dependencies():
    try:
        compile_plan([{"id": "a"}, {"id": "a"}])
        raise AssertionError("expected duplicate id rejection")
    except PlanValidationError as exc:
        assert "DUPLICATE_STEP_ID" in exc.codes
        assert exc.as_dict()["diagnostics"][0]["code"] == "DUPLICATE_STEP_ID"

    try:
        compile_plan([{"id": "a", "depends_on": ["ghost"]}])
        raise AssertionError("expected unknown dependency rejection")
    except PlanValidationError as exc:
        assert "UNKNOWN_DEPENDENCY" in exc.codes


def test_compile_plan_detects_cycles_with_a_cycle_path():
    try:
        compile_plan(
            [
                {"id": "a", "depends_on": ["b"]},
                {"id": "b", "depends_on": ["c"]},
                {"id": "c", "depends_on": ["a"]},
            ]
        )
        raise AssertionError("expected cycle rejection")
    except PlanValidationError as exc:
        assert "CYCLE_DETECTED" in exc.codes
        cycle = exc.diagnostics[0].as_dict()["details"]["cycle"]
        assert cycle[0] == cycle[-1]
        assert set(cycle) == {"a", "b", "c"}


def test_compile_plan_rejects_malformed_steps_and_budgets():
    cases = [
        ([], "EMPTY_PLAN"),
        ([{"id": "Bad Id"}], "INVALID_STEP_ID"),
        ([{"id": "a", "depends_on": ["a"]}], "SELF_DEPENDENCY"),
        ([{"id": "a", "depends_on": ["a", "a"]}], "SELF_DEPENDENCY"),
        ([{"id": "a", "depends_on": "b"}], "INVALID_DEPENDENCIES"),
        ([{"id": "a", "timeout_ms": 0}], "INVALID_BUDGET"),
        ([{"id": "a", "max_compute_units": True}], "INVALID_BUDGET"),
        ([{"id": "a", "extra": 1}], "UNKNOWN_STEP_FIELD"),
        ([{"id": "a", "depends_on": ["b"], "deps": ["b"]}, {"id": "b"}], "AMBIGUOUS_DEPENDENCIES"),
        (["not-a-mapping"], "INVALID_STEP"),
    ]
    for steps, expected in cases:
        try:
            compile_plan(steps)
        except PlanValidationError as exc:
            assert expected in exc.codes, (steps, exc.codes)
        else:
            raise AssertionError(f"expected {expected} for {steps!r}")


def test_execute_plan_runs_diamond_in_order_with_copied_inputs():
    plan = compile_plan(_diamond_steps())
    payload = {"seed": 3}
    result = execute_plan(plan, _diamond_handlers(), payload=payload)
    assert result.status == "ok"
    assert result.error is None
    assert [item.step_id for item in result.steps] == ["fetch", "left", "right", "join"]
    assert result.step("join").value == {"left": 4, "right": 6}
    assert result.step("left").output == "L"
    assert result.step("right").output == "R"
    assert result.step("fetch").spent["compute_units"] == 2
    assert result.step("left").spent["compute_units"] == 1
    assert result.trace[0]["event"] == "execution_started"
    assert result.trace[-1]["event"] == "execution_completed"
    assert result.trace[-1]["details"]["status"] == "ok"
    assert [event["seq"] for event in result.trace] == list(range(1, len(result.trace) + 1))
    payload["seed"] = 99
    assert result.payload == {"seed": 3}


def test_step_values_and_payload_are_isolated_by_deep_copy():
    shared = [1, 2, 3]
    plan = compile_plan([{"id": "a"}, {"id": "b", "depends_on": ["a"]}])

    def first(ctx):
        ctx.payload["items"].append(4)
        return shared

    def second(ctx):
        ctx.inputs["a"].append(5)
        return len(ctx.inputs["a"])

    payload = {"items": [0]}
    result = execute_plan(plan, {"a": first, "b": second}, payload=payload)
    assert result.status == "ok"
    assert shared == [1, 2, 3]
    assert result.step("a").value == [1, 2, 3]
    assert result.step("b").value == 4
    assert payload == {"items": [0]}


def test_compute_and_output_budgets_stop_the_step_and_skip_descendants():
    steps = [
        {"id": "root", "max_compute_units": 5, "max_output_bytes": 4},
        {"id": "child", "depends_on": ["root"]},
    ]
    plan = compile_plan(steps)

    def greedy(ctx):
        ctx.spend(5)
        ctx.spend(1)
        return "unreachable"

    def noisy(ctx):
        ctx.emit("abc")
        ctx.emit("de")
        return "unreachable"

    result = execute_plan(plan, {"root": greedy, "child": lambda ctx: "never"})
    assert result.status == "failed"
    assert result.step("root").status == "budget_exceeded"
    assert "compute budget exhausted" in result.step("root").error
    assert result.step("root").spent["compute_units"] == 6
    assert result.step("child").status == "skipped"
    assert "root=budget_exceeded" in result.step("child").error
    assert any(event["event"] == "step_skipped" for event in result.trace)

    other = execute_plan(plan, {"root": noisy, "child": lambda ctx: "never"})
    assert other.step("root").status == "budget_exceeded"
    assert "output budget exhausted" in other.step("root").error
    assert other.step("root").output == "abc"
    assert other.step("root").spent["output_bytes"] == 5


def test_exact_budget_boundaries_are_accepted():
    plan = compile_plan(
        [{"id": "exact", "max_compute_units": 4, "max_output_bytes": 5, "timeout_ms": 10}]
    )
    clock = ManualClock(100)

    def exact(ctx):
        ctx.spend(4)
        ctx.emit("abcde")
        clock.advance(10)
        ctx.checkpoint()
        return "ok"

    result = execute_plan(plan, {"exact": exact}, clock=clock)
    assert result.status == "ok"
    assert result.step("exact").value == "ok"
    assert result.step("exact").spent == {
        "compute_units": 4,
        "output_bytes": 5,
        "elapsed_ms": 10,
    }


def test_time_budget_uses_injected_clock():
    plan = compile_plan([{"id": "slow", "timeout_ms": 50}, {"id": "after", "depends_on": ["slow"]}])
    clock = ManualClock(1000)

    def slow(ctx):
        clock.advance(51)
        ctx.checkpoint()
        return "unreachable"

    result = execute_plan(plan, {"slow": slow, "after": lambda ctx: "never"}, clock=clock)
    assert result.status == "failed"
    assert result.step("slow").status == "budget_exceeded"
    assert "time budget exhausted: 51ms > 50ms" in result.step("slow").error
    assert result.step("slow").spent["elapsed_ms"] == 51
    assert result.step("after").status == "skipped"
    assert result.trace[0]["at_ms"] == 1000


def test_failing_step_skips_descendants_but_independent_branch_runs():
    steps = [
        {"id": "bad"},
        {"id": "child", "depends_on": ["bad"]},
        {"id": "independent"},
        {"id": "final", "depends_on": ["child", "independent"]},
    ]
    plan = compile_plan(steps)

    def broken(ctx):
        ctx.emit("partial")
        raise ValueError("boom")

    handlers = {
        "bad": broken,
        "child": lambda ctx: "never",
        "independent": lambda ctx: "ran",
        "final": lambda ctx: "never",
    }
    result = execute_plan(plan, handlers)
    assert result.status == "failed"
    assert result.step("bad").status == "failed"
    assert result.step("bad").error == "ValueError: boom"
    assert result.step("bad").output == "partial"
    assert result.step("child").status == "skipped"
    assert result.step("independent").status == "ok"
    assert result.step("independent").value == "ran"
    assert result.step("final").status == "skipped"
    assert "child=skipped" in result.step("final").error


def test_cancellation_is_cooperative_idempotent_and_marks_remaining_cancelled():
    runtime = WorkflowRuntime()
    calls = []
    plan = compile_plan([{"id": "first"}, {"id": "second", "depends_on": ["first"]}])

    def first(ctx):
        calls.append("first")
        snapshot = runtime_status(runtime)
        assert snapshot["state"] == "running"
        assert snapshot["active"]["current_step"] == "first"
        active_id = snapshot["active"]["execution_id"]
        first_cancel = cancel_execution(runtime, active_id, "operator stop")
        second_cancel = cancel_execution(runtime, active_id, "ignored reason")
        assert first_cancel["cancel_requested"] is True
        assert first_cancel["already_requested"] is False
        assert second_cancel["already_requested"] is True
        assert second_cancel["reason"] == "operator stop"
        ctx.checkpoint()
        return "unreachable"

    def second(ctx):
        calls.append("second")
        return "never"

    result = execute_plan(plan, {"first": first, "second": second}, runtime=runtime)
    assert calls == ["first"]
    assert result.status == "cancelled"
    assert result.error == "cancelled: operator stop"
    assert [item.status for item in result.steps] == ["cancelled", "cancelled"]
    assert result.step("first").value is None
    assert result.step("second").error == "cancelled: operator stop"
    assert next(event["event"] for event in result.trace if event["step"] == "second") == "step_cancelled"
    assert result.trace[-1]["event"] == "execution_cancelled"
    final = runtime_status(runtime)
    assert final["state"] == "idle"
    assert final["active"] is None
    assert final["status_counts"]["cancelled"] == 1
    assert final["last_execution"]["status"] == "cancelled"


def test_cancel_execution_validates_active_execution():
    runtime = WorkflowRuntime()
    try:
        cancel_execution(runtime, "exec-0001-deadbeef")
        raise AssertionError("expected no-active cancellation error")
    except CancellationError as exc:
        assert exc.codes == ("NO_ACTIVE_EXECUTION",)

    plan = compile_plan([{"id": "probe"}])

    def probe(ctx):
        snapshot = runtime_status(runtime)
        try:
            cancel_execution(runtime, "wrong-id", "nope")
        except CancellationError as exc:
            return list(exc.codes)
        return ["missing error"]

    result = execute_plan(plan, {"probe": probe}, runtime=runtime)
    assert result.status == "ok"
    assert result.step("probe").value == ["UNKNOWN_EXECUTION"]


def test_missing_or_invalid_handlers_are_rejected_before_execution():
    plan = compile_plan([{"id": "a"}, {"id": "b", "depends_on": ["a"]}])
    runtime = WorkflowRuntime()
    try:
        execute_plan(plan, {"a": lambda ctx: 1}, runtime=runtime)
        raise AssertionError("expected missing handler error")
    except ExecutionRequestError as exc:
        assert "MISSING_HANDLER" in exc.codes
    try:
        execute_plan(plan, {"a": lambda ctx: 1, "b": "not callable"}, runtime=runtime)
        raise AssertionError("expected invalid handler error")
    except ExecutionRequestError as exc:
        assert "INVALID_HANDLER" in exc.codes
    assert runtime_status(runtime)["executions_started"] == 0


def test_runtime_status_is_copied_and_history_is_bounded():
    runtime = WorkflowRuntime(history_capacity=2)
    plan = compile_plan([{"id": "a"}])
    for _ in range(3):
        assert execute_plan(plan, {"a": lambda ctx: 1}, runtime=runtime).status == "ok"
    snapshot = runtime_status(runtime)
    assert snapshot["executions_started"] == 3
    assert snapshot["executions_completed"] == 3
    assert snapshot["status_counts"] == {"ok": 3, "failed": 0, "cancelled": 0}
    assert snapshot["history_count"] == 2
    assert snapshot["history_dropped"] == 1
    snapshot["history"].clear()
    snapshot["status_counts"]["ok"] = 99
    assert runtime_status(runtime)["history_count"] == 2
    assert runtime_status(runtime)["status_counts"]["ok"] == 3


def test_clock_contract_is_enforced():
    ticks = [1000]
    runtime = WorkflowRuntime(clock=lambda: ticks[0])
    plan = compile_plan([{"id": "rewind"}])

    def rewind(ctx):
        ticks[0] = 999
        ctx.checkpoint()
        return "unreachable"

    result = execute_plan(plan, {"rewind": rewind}, runtime=runtime)
    assert result.status == "failed"
    assert result.step("rewind").status == "failed"
    assert "ClockFault" in result.step("rewind").error

    bad_clock = WorkflowRuntime(clock=lambda: "tomorrow")
    try:
        execute_plan(plan, {"rewind": lambda ctx: 1}, runtime=bad_clock)
        raise AssertionError("expected invalid clock error")
    except ExecutionRequestError as exc:
        assert "INVALID_CLOCK" in exc.codes

    try:
        execute_plan(plan, {"rewind": lambda ctx: 1}, runtime=WorkflowRuntime(), clock=ManualClock())
        raise AssertionError("expected clock conflict")
    except ExecutionRequestError as exc:
        assert "CLOCK_CONFLICT" in exc.codes


def test_step_cancel_helper_and_manual_clock_validation():
    plan = compile_plan([{"id": "self_cancel"}, {"id": "after", "depends_on": ["self_cancel"]}])

    def self_cancel(ctx):
        ctx.cancel("self stop")
        ctx.checkpoint()
        return "unreachable"

    result = execute_plan(plan, {"self_cancel": self_cancel, "after": lambda ctx: 1})
    assert result.status == "cancelled"
    assert result.step("self_cancel").status == "cancelled"
    assert result.step("after").status == "cancelled"

    clock = ManualClock(5)
    assert clock.advance(7) == 12
    assert clock() == 12
    for bad in (-1, True, "10"):
        try:
            ManualClock(bad)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {bad!r}")
```

## Examples

```python
def main():
    plan = compile_plan(
        [
            {"id": "fetch", "max_compute_units": 4, "max_output_bytes": 32},
            {"id": "left", "depends_on": ["fetch"]},
            {"id": "right", "depends_on": ["fetch"]},
            {"id": "join", "depends_on": ["left", "right"]},
            {"id": "noisy", "max_compute_units": 2},
        ]
    )
    print("plan:", plan.order, "levels:", plan.levels)

    clock = ManualClock(0)
    runtime = WorkflowRuntime(clock=clock)

    def fetch(ctx):
        ctx.spend(2)
        return {"seed": ctx.payload["seed"]}

    def left(ctx):
        ctx.spend(1)
        ctx.emit("left;")
        return ctx.inputs["fetch"]["seed"] + 1

    def right(ctx):
        ctx.spend(1)
        ctx.emit("right;")
        return ctx.inputs["fetch"]["seed"] * 2

    def join(ctx):
        ctx.spend(1)
        clock.advance(5)
        ctx.checkpoint()
        return {"left": ctx.inputs["left"], "right": ctx.inputs["right"]}

    def noisy(ctx):
        for _ in range(10):
            ctx.spend(1)
        return "never"

    handlers = {"fetch": fetch, "left": left, "right": right, "join": join, "noisy": noisy}
    result = execute_plan(plan, handlers, payload={"seed": 3}, runtime=runtime)
    print("status:", result.status, "error:", result.error)
    for item in result.steps:
        print(f"  {item.step_id}: {item.status} value={item.value!r} output={item.output!r}")
    print("trace events:", [event["event"] for event in result.trace])
    snapshot = runtime_status(runtime)
    print("runtime:", snapshot["state"], snapshot["status_counts"],
          "history:", snapshot["history_count"])


main()
# plan: ('fetch', 'left', 'noisy', 'right', 'join') levels: (('fetch', 'noisy'), ('left', 'right'), ('join',))
# status: failed error: noisy: compute budget exhausted: 3 > 2
#   fetch: ok value={'seed': 3} output=''
#   left: ok value=4 output='left;'
#   noisy: budget_exceeded value=None output=''
#   right: ok value=6 output='right;'
#   join: ok value={'left': 4, 'right': 6} output=''
# trace events: ['execution_started', 'step_completed', 'step_completed', 'step_budget_exceeded', 'step_completed', 'step_completed', 'execution_completed']
# runtime: idle {'ok': 0, 'failed': 1, 'cancelled': 0} history: 1
```

## Related Modules

- [Sandboxed Step Runner](./runtime.mam) — single-step budgets, output truncation and lifecycle
- [Sandbox Pool Runtime](./sandbox-pool.mam) — bounded deterministic sandbox slots for workflow steps
- [Artifact Store Runtime](./artifact-runtime.mam) — content-addressed storage for workflow outputs
- [Deterministic Task Scheduler Runtime](./scheduler-runtime.mam) — timers and cron-like triggers driving plans
- [Runtime examples overview](../README.md)

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Runtime templates](../../templates/runtime/)
- [Workflow templates](../../templates/workflow/)
