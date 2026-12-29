---
# MAM Metadata
id: data-workflow
name: Workflow Module
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic in-memory DAG workflow engine with validated workflow
  definitions, dependency ordering, conditional steps, bounded retries,
  error-handler recovery, handler registration, and injectable timing.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - workflow
  - orchestration
  - pipeline
  - automation

dependencies: []

capabilities:
  - define
  - validate
  - run
  - register_handler

permissions:
  filesystem:
    - read
  memory:
    - local
---

# Workflow Module

## Purpose

Execute multi-step workflows modeled as directed acyclic graphs. Each step has
a unique name, a registered handler, optional dependencies, an optional
condition handler, bounded retries, an optional error handler, and static
parameters. Definitions are validated before execution for duplicate names,
missing dependencies, cycles, unknown handlers, and limits.

The engine is pure in-memory and offline. Handlers receive keyword arguments
built from workflow input, step parameters, and dependency outputs; the engine
never spawns threads, subprocesses, or network calls. Timing uses an injectable
clock so durations and retry behavior are deterministic in tests.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| workflow_id | string | Yes | Workflow identifier matching `^[a-z0-9][a-z0-9_.-]{0,63}$` |
| steps | list | Yes | One to 100 `Step` definitions with unique names |
| handler_name | string | Yes | Handler identifier for steps, conditions, or error handlers |
| handler_fn | callable | Yes | Callable invoked with keyword context arguments |
| input_data | dict | No | Workflow input mapping passed to every step context |
| step_overrides | dict | No | Reserved for callers; step parameters are set in definitions |
| replace | boolean | No | Allow replacing an existing workflow id when true |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `completed` or `failed` |
| results | dict | Step name to result mapping with output, status, attempts, duration |
| output | any | Single sink output or mapping of multiple sink outputs |
| errors | list | Validation or runtime error strings; empty on success |
| summary | dict | Counts of total, completed, skipped, and failed steps |
| validation | list | Error strings returned by `validate` |

## Capabilities

### define

Validate and store a workflow definition. Reject duplicate step names,
self-references, invalid retry counts, malformed handlers, empty step lists,
limits over 100 steps, and duplicate workflow identifiers unless `replace=True`.
Step definitions are copied defensively.

### validate

Check that the workflow exists, dependencies exist and form a DAG, handler
references resolve to registered handlers, and step definitions remain valid.
Return error strings; an empty list means the workflow can run.

### run

Validate the workflow, compute a stable topological order, execute steps one by
one, evaluate conditions, apply retries, route failures to error handlers, skip
steps when conditions or dependencies are not met, halt on unrecovered failure,
and return structured step results plus final output.

### register_handler

Register a custom handler callable under a validated name. Built-in handler
names (`passthrough`, `upper`, `lower`, `length`, `echo`) are reserved and
cannot be replaced; custom names may be added or updated by calling again.

## Rules

- Workflow identifiers MUST match lowercase identifier syntax and be unique unless `replace=True`.
- Workflow definitions MUST contain 1-100 Steps with unique valid names.
- `retries` MUST be an integer from 0 to 5 excluding booleans.
- Dependencies MUST reference existing step names and MUST NOT form cycles.
- Every step handler, condition, and error handler MUST be registered before validation succeeds.
- Context precedence is workflow input, then step params, then dependency outputs by step name.
- A single-dependency step without an explicit `input` value receives that dependency output as `input`.
- Conditions are evaluated once before attempts; falsy conditions skip the step and mark dependents skipped.
- Handler exceptions are retried up to `retries` extra times; error handlers run after final failure.
- Unrecovered step failure MUST halt the workflow with `status: failed` and `output: null`.
- The engine MUST perform no sleeping, I/O, threading, or subprocess execution.

## Workflow

```mermaid
flowchart TD
    A[define workflow and register handlers] --> B[run called]
    B --> C[validate workflow id graph and handlers]
    C --> D{Validation errors}
    D -->|yes| E[Return failed with validation errors]
    D -->|no| F[Compute stable topological order]
    F --> G[Take next step]
    G --> H{All dependencies completed}
    H -->|no| I[Mark step skipped]
    H -->|yes| J[Build context input params deps]
    J --> K{Condition registered}
    K -->|yes| L[Evaluate condition]
    L --> M{Condition truthy}
    M -->|no| I
    M -->|yes| N[Execute handler with retries]
    K -->|no| N
    N --> O{Attempt succeeded}
    O -->|yes| P[Mark step completed with output]
    O -->|no| Q{Attempts remain}
    Q -->|yes| N
    Q -->|no| R{Error handler registered}
    R -->|yes| S[Invoke error handler]
    S --> T{Recovered}
    T -->|yes| P
    T -->|no| U[Halt workflow failed]
    R -->|no| U
    I --> V{More steps}
    P --> V
    V -->|yes| G
    V -->|no| W[Compute sink output and return completed]
```

## Python

### Models, Validation, and Handler Registration

```python
"""Deterministic in-memory DAG workflow engine (standard library only)."""
from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
import heapq
import re
import time
from typing import Any

WORKFLOW_ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_.-]{0,63}$")
STEP_NAME_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
HANDLER_NAME_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
MAX_STEPS = 100
MAX_RETRIES = 5
BUILTIN_HANDLER_NAMES = ("passthrough", "upper", "lower", "length", "echo")


@dataclass
class Step:
    """Atomic workflow operation definition."""

    name: str
    handler: str
    depends_on: list[str] = field(default_factory=list)
    condition: str | None = None
    error_handler: str | None = None
    retries: int = 0
    params: dict[str, Any] = field(default_factory=dict)


@dataclass
class StepResult:
    """Outcome of executing or skipping one workflow step."""

    name: str
    status: str
    output: Any = None
    error: str | None = None
    duration_ms: float = 0.0
    attempts: int = 0
    recovered: bool = False
    skipped_reason: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Serialize the result with stable keys."""
        return {
            "name": self.name,
            "status": self.status,
            "output": self.output,
            "error": self.error,
            "duration_ms": self.duration_ms,
            "attempts": self.attempts,
            "recovered": self.recovered,
            "skipped_reason": self.skipped_reason,
        }


def _validate_workflow_id(workflow_id: Any) -> str:
    """Validate a workflow identifier."""
    if not isinstance(workflow_id, str) or not WORKFLOW_ID_PATTERN.fullmatch(workflow_id):
        raise ValueError("workflow_id must match ^[a-z0-9][a-z0-9_.-]{0,63}$")
    return workflow_id


def _validate_step_name(name: Any) -> str:
    """Validate a step name."""
    if not isinstance(name, str) or not STEP_NAME_PATTERN.fullmatch(name):
        raise ValueError("step name must match ^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
    return name


def _validate_handler_name(name: Any, field_name: str = "handler") -> str:
    """Validate a handler reference name."""
    if not isinstance(name, str) or not HANDLER_NAME_PATTERN.fullmatch(name):
        raise ValueError(f"{field_name} must match ^[A-Za-z_][A-Za-z0-9_.-]{{0,63}}$")
    return name


def validate_retries(value: Any) -> int:
    """Validate retry count within 0-5 excluding booleans."""
    if isinstance(value, bool) or not isinstance(value, int) or not (0 <= value <= MAX_RETRIES):
        raise ValueError(f"retries must be an integer between 0 and {MAX_RETRIES}")
    return value


def _copy_step(step: Step) -> Step:
    """Return a defensive copy of a Step."""
    return Step(
        name=step.name,
        handler=step.handler,
        depends_on=list(step.depends_on),
        condition=step.condition,
        error_handler=step.error_handler,
        retries=step.retries,
        params=dict(step.params),
    )


class WorkflowEngine:
    """In-memory DAG workflow registry and executor."""

    def __init__(self, *, clock: Callable[[], float] | None = None) -> None:
        if clock is not None and not callable(clock):
            raise ValueError("clock must be a callable or None")
        self._clock = clock or time.perf_counter
        self._workflows: dict[str, list[Step]] = {}
        self._handlers: dict[str, Callable[..., Any]] = {}
        self._register_builtins()

    def _register_builtins(self) -> None:
        """Install deterministic built-in handlers."""
        self._handlers["passthrough"] = lambda **context: context.get("input")
        self._handlers["upper"] = lambda **context: str(context.get("input", "")).upper()
        self._handlers["lower"] = lambda **context: str(context.get("input", "")).lower()
        self._handlers["length"] = self._builtin_length
        self._handlers["echo"] = lambda **context: dict(context)

    @staticmethod
    def _builtin_length(**context: Any) -> int:
        """Return length of input text, or explicit length of sized values."""
        value = context.get("input")
        if value is None:
            return 0
        try:
            return len(value)
        except TypeError:
            return len(str(value))

    def register_handler(self, name: str, fn: Callable[..., Any]) -> None:
        """Register or replace a custom non-built-in handler."""
        checked = _validate_handler_name(name, "handler_name")
        if checked in BUILTIN_HANDLER_NAMES:
            raise ValueError(f"built-in handler cannot be replaced: {checked}")
        if not callable(fn):
            raise ValueError("handler must be callable")
        self._handlers[checked] = fn

    def _validate_step_structure(self, step: Any, position: int) -> tuple[Step | None, list[str]]:
        """Validate a Step object before storing a definition."""
        if not isinstance(step, Step):
            return None, [f"step at index {position} must be a Step instance"]
        errors: list[str] = []
        try:
            _validate_step_name(step.name)
        except ValueError as exc:
            errors.append(f"step at index {position}: {exc}")
        try:
            _validate_handler_name(step.handler, "handler")
        except ValueError as exc:
            errors.append(f"step '{step.name}': {exc}")
        if step.depends_on is None or isinstance(step.depends_on, (str, bytes)) or not isinstance(step.depends_on, Sequence):
            errors.append(f"step '{step.name}': depends_on must be a list of step names")
            dependencies: list[str] = []
        else:
            dependencies = []
            for dep in step.depends_on:
                try:
                    checked_dep = _validate_step_name(dep)
                except ValueError as exc:
                    errors.append(f"step '{step.name}': {exc}")
                else:
                    if checked_dep == step.name:
                        errors.append(f"step '{step.name}': step cannot depend on itself")
                    elif checked_dep in dependencies:
                        errors.append(f"step '{step.name}': duplicate dependency '{checked_dep}'")
                    else:
                        dependencies.append(checked_dep)
        if step.condition is not None:
            try:
                _validate_handler_name(step.condition, "condition")
            except ValueError as exc:
                errors.append(f"step '{step.name}': {exc}")
        if step.error_handler is not None:
            try:
                _validate_handler_name(step.error_handler, "error_handler")
            except ValueError as exc:
                errors.append(f"step '{step.name}': {exc}")
        try:
            validate_retries(step.retries)
        except ValueError as exc:
            errors.append(f"step '{step.name}': {exc}")
        if not isinstance(step.params, Mapping):
            errors.append(f"step '{step.name}': params must be a mapping")
            params: dict[str, Any] = {}
        else:
            params = {}
            for key, value in step.params.items():
                if not isinstance(key, str) or not key.isidentifier():
                    errors.append(f"step '{step.name}': param keys must be valid identifiers")
                else:
                    params[key] = value
        if errors:
            return None, errors
        return _copy_step(
            Step(
                name=step.name,
                handler=step.handler,
                depends_on=dependencies,
                condition=step.condition,
                error_handler=step.error_handler,
                retries=step.retries,
                params=params,
            )
        ), []

    def define(
        self,
        workflow_id: str,
        steps: Sequence[Step],
        *,
        replace: bool = False,
    ) -> None:
        """Validate and store a workflow definition with defensive copies."""
        checked_id = _validate_workflow_id(workflow_id)
        if checked_id in self._workflows and not replace:
            raise ValueError(f"workflow already defined: {checked_id}")
        if isinstance(steps, (str, bytes)) or not isinstance(steps, Sequence):
            raise ValueError("steps must be a list or tuple of Step definitions")
        if not steps:
            raise ValueError("workflow must define at least one step")
        if len(steps) > MAX_STEPS:
            raise ValueError(f"workflow exceeds maximum of {MAX_STEPS} steps")
        errors: list[str] = []
        stored: list[Step] = []
        seen_names: set[str] = set()
        for position, step in enumerate(steps):
            checked_step, step_errors = self._validate_step_structure(step, position)
            errors.extend(step_errors)
            if checked_step is not None:
                if checked_step.name in seen_names:
                    errors.append(f"duplicate step name: {checked_step.name}")
                seen_names.add(checked_step.name)
                stored.append(checked_step)
        if errors:
            raise ValueError("; ".join(errors))
        self._workflows[checked_id] = stored

    def validate(self, workflow_id: str) -> list[str]:
        """Return validation errors for a workflow definition."""
        if not isinstance(workflow_id, str) or workflow_id not in self._workflows:
            return [f"Workflow '{workflow_id}' not found"]
        steps = self._workflows[workflow_id]
        errors: list[str] = []
        names = [step.name for step in steps]
        if len(set(names)) != len(names):
            errors.append("duplicate step names detected")
        step_map = {step.name: step for step in steps}
        for step in steps:
            for dependency in step.depends_on:
                if dependency not in step_map:
                    errors.append(
                        f"Step '{step.name}' depends on unknown step '{dependency}'"
                    )
            for field_name, handler_name in (
                ("handler", step.handler),
                ("condition", step.condition),
                ("error_handler", step.error_handler),
            ):
                if handler_name is not None and handler_name not in self._handlers:
                    errors.append(
                        f"Step '{step.name}' references unknown {field_name} '{handler_name}'"
                    )
            try:
                validate_retries(step.retries)
            except ValueError as exc:
                errors.append(f"Step '{step.name}': {exc}")
        colors: dict[str, int] = {name: 0 for name in names}
        stack: list[str] = []
        reported: set[frozenset[str]] = set()

        def visit(name: str) -> None:
            colors[name] = 1
            stack.append(name)
            for dependency in step_map[name].depends_on:
                if dependency not in step_map:
                    continue
                if colors[dependency] == 0:
                    visit(dependency)
                elif colors[dependency] == 1:
                    start = stack.index(dependency)
                    cycle = stack[start:] + [dependency]
                    signature = frozenset(cycle)
                    if signature not in reported:
                        reported.add(signature)
                        errors.append(
                            "Circular dependency detected: " + " -> ".join(cycle)
                        )
            stack.pop()
            colors[name] = 2

        for name in names:
            if colors[name] == 0:
                visit(name)
        return errors

    def _topological_order(self, steps: Sequence[Step]) -> list[str]:
        """Compute a stable order preserving definition order for ready steps."""
        order_index = {step.name: index for index, step in enumerate(steps)}
        step_map = {step.name: step for step in steps}
        indegree = {step.name: len(step.depends_on) for step in steps}
        dependents: dict[str, list[str]] = {step.name: [] for step in steps}
        for step in steps:
            for dependency in step.depends_on:
                dependents[dependency].append(step.name)
        ready = [
            (order_index[name], name)
            for name, degree in indegree.items()
            if degree == 0
        ]
        heapq.heapify(ready)
        order: list[str] = []
        while ready:
            _, name = heapq.heappop(ready)
            order.append(name)
            for dependent in dependents[name]:
                indegree[dependent] -= 1
                if indegree[dependent] == 0:
                    heapq.heappush(ready, (order_index[dependent], dependent))
        if len(order) != len(step_map):
            raise ValueError("workflow graph contains a cycle")
        return order

    def _now(self) -> float:
        """Read a finite timestamp from the injected clock."""
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError("clock must return numeric seconds")
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError("clock must return finite seconds")
        return float(value)

    def _invoke(
        self,
        name: str,
        context: Mapping[str, Any],
    ) -> Any:
        """Invoke a registered handler with keyword context."""
        handler = self._handlers[name]
        return handler(**dict(context))

    def _build_context(
        self,
        step: Step,
        input_data: Mapping[str, Any],
        results: Mapping[str, StepResult],
    ) -> dict[str, Any]:
        """Assemble keyword context for a step from input, params, and deps."""
        base: dict[str, Any] = dict(input_data)
        base.update(step.params)
        if len(step.depends_on) == 1 and "input" not in base:
            base["input"] = results[step.depends_on[0]].output
        for dependency in step.depends_on:
            base[dependency] = results[dependency].output
        return base

    def _execute_step(
        self,
        step: Step,
        context: dict[str, Any],
    ) -> StepResult:
        """Execute a step with condition evaluation, retries, and recovery."""
        if step.condition is not None:
            try:
                condition_met = bool(self._invoke(step.condition, context))
            except Exception as exc:
                return StepResult(
                    name=step.name,
                    status="failed",
                    error=f"condition {step.condition!r} failed: {type(exc).__name__}: {exc}",
                    attempts=0,
                )
            if not condition_met:
                return StepResult(
                    name=step.name,
                    status="skipped",
                    skipped_reason=f"condition {step.condition!r} evaluated false",
                    attempts=0,
                )

        total_attempts = step.retries + 1
        last_error = ""
        duration_total = 0.0
        for attempt in range(1, total_attempts + 1):
            started = self._now()
            try:
                output = self._invoke(step.handler, context)
            except Exception as exc:
                elapsed = max(0.0, (self._now() - started) * 1000.0)
                duration_total += elapsed
                last_error = f"{type(exc).__name__}: {exc}"
                if attempt < total_attempts:
                    continue
                if step.error_handler is not None:
                    handler_started = self._now()
                    try:
                        error_context = dict(context)
                        error_context["error"] = last_error
                        error_context["step"] = step.name
                        recovered_output = self._invoke(step.error_handler, error_context)
                    except Exception as recovery_exc:
                        recovery_elapsed = max(0.0, (self._now() - handler_started) * 1000.0)
                        duration_total += recovery_elapsed
                        return StepResult(
                            name=step.name,
                            status="failed",
                            error=(
                                f"{last_error}; error handler {step.error_handler!r} "
                                f"failed: {type(recovery_exc).__name__}: {recovery_exc}"
                            ),
                            duration_ms=round(duration_total, 3),
                            attempts=attempt,
                        )
                    recovery_elapsed = max(0.0, (self._now() - handler_started) * 1000.0)
                    duration_total += recovery_elapsed
                    return StepResult(
                        name=step.name,
                        status="completed",
                        output=recovered_output,
                        error=last_error,
                        duration_ms=round(duration_total, 3),
                        attempts=attempt,
                        recovered=True,
                    )
                return StepResult(
                    name=step.name,
                    status="failed",
                    error=last_error,
                    duration_ms=round(duration_total, 3),
                    attempts=attempt,
                )
            else:
                elapsed = max(0.0, (self._now() - started) * 1000.0)
                duration_total += elapsed
                return StepResult(
                    name=step.name,
                    status="completed",
                    output=output,
                    duration_ms=round(duration_total, 3),
                    attempts=attempt,
                )
        return StepResult(
            name=step.name,
            status="failed",
            error=last_error or "step failed",
            duration_ms=round(duration_total, 3),
            attempts=total_attempts,
        )

    def run(
        self,
        workflow_id: str,
        input_data: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Validate and execute a workflow in deterministic dependency order."""
        validation_errors = self.validate(workflow_id)
        if validation_errors:
            return {
                "status": "failed",
                "workflow_id": workflow_id,
                "results": {},
                "output": None,
                "errors": list(validation_errors),
                "summary": {"total": 0, "completed": 0, "skipped": 0, "failed": 0},
            }
        if input_data is None:
            input_data = {}
        if not isinstance(input_data, Mapping):
            return {
                "status": "failed",
                "workflow_id": workflow_id,
                "results": {},
                "output": None,
                "errors": ["input_data must be a mapping"],
                "summary": {"total": 0, "completed": 0, "skipped": 0, "failed": 0},
            }
        steps = self._workflows[workflow_id]
        step_map = {step.name: step for step in steps}
        order = self._topological_order(steps)
        results: dict[str, StepResult] = {}
        halted_error: str | None = None
        for name in order:
            step = step_map[name]
            unmet = [
                dependency
                for dependency in step.depends_on
                if dependency not in results or results[dependency].status != "completed"
            ]
            if unmet:
                results[name] = StepResult(
                    name=name,
                    status="skipped",
                    skipped_reason=f"dependency not completed: {', '.join(unmet)}",
                    attempts=0,
                )
                continue
            context = self._build_context(step, input_data, results)
            result = self._execute_step(step, context)
            results[name] = result
            if result.status == "failed":
                halted_error = result.error or f"step {name} failed"
                break
        completed = sum(1 for item in results.values() if item.status == "completed")
        skipped = sum(1 for item in results.values() if item.status == "skipped")
        failed = sum(1 for item in results.values() if item.status == "failed")
        status = "failed" if halted_error is not None or failed else "completed"
        output: Any = None
        if status == "completed":
            depended_on = {
                dependency for step in steps for dependency in step.depends_on
            }
            sinks = [step.name for step in steps if step.name not in depended_on]
            completed_sinks = [
                name for name in sinks if name in results and results[name].status == "completed"
            ]
            if len(sinks) == 1:
                output = results[sinks[0]].output if sinks[0] in completed_sinks else None
            elif completed_sinks:
                output = {name: results[name].output for name in completed_sinks}
        return {
            "status": status,
            "workflow_id": workflow_id,
            "results": {name: result.as_dict() for name, result in results.items()},
            "output": output,
            "errors": [halted_error] if halted_error is not None else [],
            "summary": {
                "total": len(steps),
                "completed": completed,
                "skipped": skipped,
                "failed": failed,
            },
        }
```

## Tests

### Input

```yaml
action: run
workflow_id: simple
```

### Expected

```yaml
status: completed
output: TEST
```

```python
class FakeClock:
    def __init__(self, start: float = 0.0, step: float = 0.001) -> None:
        self.now = start
        self.step = step

    def __call__(self) -> float:
        self.now += self.step
        return self.now


def test_validate_missing_workflow_and_unknown_handler() -> None:
    engine = WorkflowEngine()
    errors = engine.validate("nonexistent")
    assert len(errors) == 1
    assert "not found" in errors[0]
    engine.define("wf", [Step(name="s1", handler="missing_handler")])
    errors = engine.validate("wf")
    assert len(errors) == 1
    assert "unknown handler" in errors[0]


def test_define_validation_rules() -> None:
    engine = WorkflowEngine()
    engine.define("wf", [Step(name="s1", handler="upper")])
    try:
        engine.define("wf", [Step(name="s2", handler="upper")])
    except ValueError:
        pass
    else:
        raise AssertionError("duplicate workflow id must be rejected unless replace")
    engine.define("wf", [Step(name="s2", handler="upper")], replace=True)
    assert engine.validate("wf") == []

    bad_definitions = (
        ("Bad_ID", [Step(name="s1", handler="upper")]),
        ("wf2", []),
        ("wf2", [Step(name="s1", handler="upper")] * 2),
        ("wf2", [Step(name="bad name", handler="upper")]),
        ("wf2", [Step(name="s1", handler="upper", retries=6)]),
        ("wf2", [Step(name="s1", handler="upper", retries=True)]),
        ("wf2", [Step(name="s1", handler="upper", depends_on=["s1"])]),
        ("wf2", [Step(name="s1", handler="upper", params={"bad key": 1})]),
        ("wf2", ["not-a-step"]),
        ("wf2", [Step(name="s1", handler="upper", depends_on="s2")]),
    )
    for workflow_id, steps in bad_definitions:
        try:
            WorkflowEngine().define(workflow_id, steps)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid definition must fail: {workflow_id!r}")


def test_validate_missing_dependencies_and_cycles() -> None:
    engine = WorkflowEngine()
    engine.define("missing", [Step(name="a", handler="upper", depends_on=["ghost"])])
    errors = engine.validate("missing")
    assert any("unknown step 'ghost'" in error for error in errors)
    engine.define(
        "cycle",
        [
            Step(name="a", handler="passthrough", depends_on=["b"]),
            Step(name="b", handler="passthrough", depends_on=["c"]),
            Step(name="c", handler="passthrough", depends_on=["a"]),
        ],
    )
    cycle_errors = engine.validate("cycle")
    assert any("Circular dependency" in error for error in cycle_errors)
    failed = engine.run("cycle")
    assert failed["status"] == "failed"
    assert failed["results"] == {}


def test_simple_run_and_dependency_chain_auto_input() -> None:
    engine = WorkflowEngine(clock=FakeClock())
    engine.define(
        "simple",
        [Step(name="s1", handler="upper", params={"input": "test"})],
    )
    result = engine.run("simple")
    assert result["status"] == "completed"
    assert result["output"] == "TEST"
    assert result["summary"] == {"total": 1, "completed": 1, "skipped": 0, "failed": 0}
    assert result["results"]["s1"]["attempts"] == 1
    assert result["results"]["s1"]["duration_ms"] == 1.0

    engine.define(
        "chain",
        [
            Step(name="s1", handler="upper", params={"input": "hello"}),
            Step(name="s2", handler="length", depends_on=["s1"]),
        ],
    )
    chained = engine.run("chain")
    assert chained["status"] == "completed"
    assert chained["output"] == 5
    assert chained["results"]["s2"]["output"] == 5


def test_context_precedence_and_branching_dependency_names() -> None:
    engine = WorkflowEngine()
    engine.register_handler("combine", lambda **kw: f"{kw.get('left')}+{kw.get('right')}")
    engine.register_handler("constant", lambda **kw: kw.get("value"))
    engine.define(
        "branch",
        [
            Step(name="root", handler="passthrough", params={"input": "base"}),
            Step(name="left", handler="upper", depends_on=["root"], params={"input": "local"}),
            Step(name="right", handler="lower", depends_on=["root"]),
            Step(name="combine", handler="combine", depends_on=["left", "right"]),
        ],
    )
    result = engine.run("branch")
    assert result["status"] == "completed"
    assert result["results"]["left"]["output"] == "LOCAL"
    assert result["results"]["right"]["output"] == "base"
    assert result["results"]["combine"]["output"] == "LOCAL+base"
    assert result["output"] == "LOCAL+base"


def test_conditions_skip_steps_and_dependents() -> None:
    engine = WorkflowEngine()
    engine.register_handler("is_enabled", lambda **kw: kw.get("enabled") is True)
    engine.define(
        "conditional",
        [
            Step(name="gate", handler="upper", condition="is_enabled", params={"input": "on"}),
            Step(name="child", handler="length", depends_on=["gate"]),
            Step(name="always", handler="upper", depends_on=["child"], params={"input": "done"}),
        ],
    )
    skipped = engine.run("conditional", {"enabled": False})
    assert skipped["status"] == "completed"
    assert skipped["results"]["gate"]["status"] == "skipped"
    assert "condition" in skipped["results"]["gate"]["skipped_reason"]
    assert skipped["results"]["child"]["status"] == "skipped"
    assert "dependency not completed" in skipped["results"]["child"]["skipped_reason"]
    assert skipped["results"]["always"]["status"] == "skipped"
    assert skipped["summary"] == {"total": 3, "completed": 0, "skipped": 3, "failed": 0}
    assert skipped["output"] is None

    ran = engine.run("conditional", {"enabled": True})
    assert ran["status"] == "completed"
    assert ran["results"]["gate"]["output"] == "ON"
    assert ran["results"]["child"]["output"] == 2
    assert ran["output"] == "DONE"


def test_retries_succeed_and_exhaust_with_error_handler() -> None:
    engine = WorkflowEngine()
    attempts = {"count": 0}

    def flaky(**kwargs: Any) -> str:
        attempts["count"] += 1
        if attempts["count"] < 3:
            raise RuntimeError("temporary")
        return f"ok-{attempts['count']}"

    engine.register_handler("flaky", flaky)
    engine.register_handler(
        "recover",
        lambda **kwargs: f"recovered:{kwargs.get('error', '').split(':')[0]}",
    )
    engine.define(
        "retry_ok",
        [Step(name="s1", handler="flaky", retries=2)],
    )
    result = engine.run("retry_ok")
    assert result["status"] == "completed"
    assert result["output"] == "ok-3"
    assert result["results"]["s1"]["attempts"] == 3

    def always_fail(**kwargs: Any) -> Any:
        raise ValueError("broken")

    engine.register_handler("always_fail", always_fail)
    engine.define(
        "recoverable",
        [Step(name="s1", handler="always_fail", retries=1, error_handler="recover")],
    )
    recovered = engine.run("recoverable")
    assert recovered["status"] == "completed"
    assert recovered["output"] == "recovered:ValueError"
    assert recovered["results"]["s1"]["recovered"] is True
    assert recovered["results"]["s1"]["attempts"] == 2
    assert "broken" in recovered["results"]["s1"]["error"]

    engine.define("fatal", [Step(name="s1", handler="always_fail", retries=1)])
    fatal = engine.run("fatal")
    assert fatal["status"] == "failed"
    assert fatal["summary"]["failed"] == 1
    assert "broken" in fatal["errors"][0]
    assert fatal["output"] is None


def test_failure_halts_workflow_and_error_handler_failure() -> None:
    engine = WorkflowEngine()
    engine.register_handler("boom", lambda **kw: 1 / 0)
    engine.register_handler("also_boom", lambda **kw: 1 / 0)
    engine.define(
        "halt",
        [
            Step(name="first", handler="upper", params={"input": "ok"}),
            Step(name="broken", handler="boom", depends_on=["first"]),
            Step(name="never", handler="upper", depends_on=["broken"], params={"input": "x"}),
        ],
    )
    result = engine.run("halt")
    assert result["status"] == "failed"
    assert set(result["results"]) == {"first", "broken"}
    assert result["results"]["first"]["status"] == "completed"
    assert result["results"]["broken"]["status"] == "failed"
    assert result["summary"] == {"total": 3, "completed": 1, "skipped": 0, "failed": 1}

    engine.define(
        "double_fault",
        [Step(name="s1", handler="boom", error_handler="also_boom")],
    )
    double = engine.run("double_fault")
    assert double["status"] == "failed"
    assert "error handler" in double["results"]["s1"]["error"]


def test_multiple_sinks_and_handler_registration_rules() -> None:
    engine = WorkflowEngine()
    engine.register_handler("identity", lambda **kw: kw.get("input"))
    engine.register_handler("identity", lambda **kw: f"v2:{kw.get('input')}")
    engine.define(
        "multi",
        [
            Step(name="a", handler="identity", params={"input": "one"}),
            Step(name="b", handler="upper", params={"input": "two"}),
        ],
    )
    result = engine.run("multi")
    assert result["status"] == "completed"
    assert result["output"] == {"a": "v2:one", "b": "TWO"}
    for name, fn in (("bad name", str), ("", str), ("upper", str), ("ok", "not-callable")):
        try:
            engine.register_handler(name, fn)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid handler registration must fail: {name!r}")
    bad_input = engine.run("multi", "not-a-mapping")  # type: ignore[arg-type]
    assert bad_input["status"] == "failed"
    assert "input_data" in bad_input["errors"][0]
```

## Examples

### Run a Three-Step Workflow

```python
engine = WorkflowEngine()
engine.define(
    "etl",
    [
        Step(name="extract", handler="passthrough", params={"input": "raw-data"}),
        Step(name="transform", handler="upper", depends_on=["extract"]),
        Step(name="load", handler="length", depends_on=["transform"]),
    ],
)
result = engine.run("etl")
print(result["status"], result["output"], result["summary"])
print(result["results"]["transform"]["output"])
```

### Conditional Step and Error Recovery

```python
engine = WorkflowEngine()
engine.register_handler("is_prod", lambda **kw: kw.get("env") == "prod")
engine.register_handler("fail_once", lambda **kw: (_ for _ in ()).throw(RuntimeError("boom")))
engine.register_handler("fallback", lambda **kw: f"fallback after {kw['error']}")
engine.define(
    "deploy",
    [
        Step(name="check", handler="is_prod", condition="is_prod"),
        Step(name="release", handler="upper", depends_on=["check"], params={"input": "release"}),
        Step(name="notify", handler="fail_once", depends_on=["release"], error_handler="fallback"),
    ],
)
print(engine.run("deploy", {"env": "prod"})["results"]["notify"])
print(engine.run("deploy", {"env": "dev"})["summary"])
```

### Inspect Validation Errors

```python
broken = WorkflowEngine()
broken.define("bad", [Step(name="a", handler="missing_handler")])
errors = broken.validate("bad")
print(errors)
print(broken.run("bad")["status"], broken.run("bad")["errors"])
```

## Conformance

- [ ] Frontmatter preserves id `data-workflow`, name `Workflow Module`, type `workflow`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and execution is in-memory with no sleeping or external side effects.
- [ ] Definitions enforce workflow ids, unique steps, limits, retry bounds, and defensive copies.
- [ ] Validation detects missing dependencies, cycles, and unknown handlers or conditions.
- [ ] Execution order is deterministic and respects dependencies and definition-order tie-breaking.
- [ ] Context precedence and single-dependency `input` binding are implemented as documented.
- [ ] Conditions skip steps and propagate skips to dependents while completing the workflow.
- [ ] Retries, error-handler recovery, and failure halting behave deterministically with injected timing.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Result | Remedy |
|---------|-------|--------|--------|
| Duplicate workflow | Id already defined without replace | `ValueError` | Choose a new id or pass `replace=True` |
| Empty or oversized workflow | No steps or more than 100 | `ValueError` | Provide 1-100 steps |
| Duplicate step name | Two steps share a name | `ValueError` | Rename one step |
| Invalid retries | Outside 0-5 or boolean | `ValueError` | Use an integer in range |
| Unknown dependency | Depends on missing step | Validation error | Add the step or fix reference |
| Dependency cycle | Steps reference in a loop | Validation error; run fails | Remove one edge in the cycle |
| Unknown handler | Handler not registered | Validation error | Register handler before running |
| Condition false | Condition handler returns falsy | Step skipped | Adjust condition input |
| Unmet dependency | Dependency skipped or failed | Step skipped or halted | Fix upstream dependency |
| Retries exhausted | Handler keeps raising | Failed result or recovery | Increase retries up to 5 or add error handler |
| Error handler failure | Recovery handler raises | Failed result with combined error | Fix error handler logic |
| Invalid input data | Non-mapping passed to run | Failed result | Pass a mapping or None |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create engine | `WorkflowEngine(clock=None)` |
| Define workflow | `engine.define(workflow_id, steps, replace=False)` |
| Validate workflow | `engine.validate(workflow_id)` |
| Register handler | `engine.register_handler(name, fn)` |
| Run workflow | `engine.run(workflow_id, input_data=None)` |
| Step model | `Step(name, handler, depends_on=[], condition=None, error_handler=None, retries=0, params={})` |
| Result model | `StepResult.as_dict()` |
| Inspect limits | `MAX_STEPS`, `MAX_RETRIES`, `BUILTIN_HANDLER_NAMES` |

## Related Modules

- [Planner Module](planner.mam) computes topological orders and critical paths for task DAGs.
- [Data Pipeline Module](data_pipeline.mam) provides record-level transforms suitable for workflow handlers.
- [Scenarios System](../../system.mam) composes this workflow module into the scenario system.
- [Security Module](security.mam) can be invoked as a guardrail handler inside workflow steps.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- Directed acyclic graph execution and structured recovery patterns
