---
# MAM Metadata
id: workflow
name: Core Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic, offline workflow engine for MAM modules: typed step
  definitions, dependency ordering with cycle and missing-dependency
  diagnostics, conditional branching, bounded retries, failure policies
  and structured execution traces.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - core
  - workflow

dependencies: []

capabilities:
  - run
  - evaluate

permissions:
  memory:
    - local
---

# Core Workflow

## Purpose

The Core Workflow module is the production reference implementation of the MAM
workflow core: a deterministic engine that executes a DAG of typed steps,
resolves dependencies, supports conditions and branch gates, applies bounded
retries and failure policies, and returns a structured trace with outputs and
diagnostics. It uses only the Python 3.12 standard library with no network,
filesystem, environment, randomness or clock access; actions receive a fresh
context with inputs, prior outputs, the active branch and step name.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| steps | list | Yes | Sequence of `StepSpec` instances or mapping definitions |
| inputs | object | No | String-keyed mapping copied into each step context (default: `{}`) |

Mapping definitions accept the same keys as `StepSpec`; unknown keys fail validation.
| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `name` | string | required | Unique non-empty trimmed step identifier |
| `action` | callable | required | Receives a context dict and returns the step output |
| `depends_on` | list | `[]` | Names of steps that must finish before this step runs |
| `condition` | callable | `None` | Predicate over context; falsy skips the step |
| `branch` | callable | `None` | Selector over context plus `output`; returns a branch label |
| `on_branch` | string | `None` | Runs the step only when the active branch matches |
| `retry` | `RetryPolicy` | `None` | Bounded retry policy for action failures |
| `on_failure` | string | `halt` | `halt` stops scheduling; `continue` runs independent steps |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `completed`, `failed` or `empty` |
| steps | list | Per-step results in planned order, including `not_run` steps |
| trace | list | Ordered partial trace of processed steps (succeeded, skipped, failed, blocked) |
| outputs | object | Mapping of succeeded step names to outputs |
| final | any | Output of the last succeeded step when completed; otherwise `None` |
| branch | string | Active branch label at the end of the run, or `None` |
| failed_step | string | First failed step name, or `None` |
| failed_steps | list | All failed step names in execution order |
| order | list | Deterministic planned execution order |
| levels | list | Topological levels preserving declaration order within each level |
| inputs | object | Copy of the caller inputs supplied to the run |
| summary | object | Counts for total, succeeded, skipped, failed, blocked and not_run |
| diagnostics | list | Records with code, severity, message and step |

## Capabilities

### run

Validate step definitions, compute deterministic execution levels, execute steps
in order, honor conditions, branch gates, retries and failure policies, and
return trace, outputs, final output and diagnostics. Raises `WorkflowValidationError`
for invalid definitions and `WorkflowInputError` for malformed inputs.

### evaluate

Classify a finite number against a threshold: `low` when strictly below and
`high` otherwise. Rejects booleans, strings and non-finite values; `run_values`
retains the original value-classification result shape.

## Rules

- Step names are unique, non-empty, trimmed, single-line strings; duplicates fail with `WF_STEP_DUPLICATE`.
- Every step requires a callable `action`; unknown mapping keys fail with `WF_UNKNOWN_FIELD`.
- Unknown, self and repeated dependencies fail validation; cycles report the path in `WF_DEPENDENCY_CYCLE`.
- Independent steps run in declaration order, keeping diamond graphs stable.
- An empty workflow is valid and returns `status: empty` with `WF_EMPTY_WORKFLOW`.
- A falsy condition or mismatched `on_branch` skips the step; skipped steps satisfy dependencies.
- Failed or blocked dependencies mark downstream steps `blocked`; skipped dependencies do not.
- With `on_failure: halt`, remaining steps are `not_run`; with `continue`, independent steps still run.
- Retries are immediate, bounded by `max_attempts` (1-10), and apply only to exceptions in `retry_on`.
- Actions receive fresh context copies; mutating them cannot alter engine state or returned inputs.
- Results contain plain data for deterministic JSON; no network, filesystem, clock, randomness or environment access.

## Workflow

```mermaid
flowchart TD
    A[steps, inputs] --> B[validate inputs]
    B --> C[validate step definitions and dependency graph]
    C --> D{graph valid?}
    D -->|no| E[raise WorkflowValidationError with diagnostics]
    D -->|yes| F[build deterministic levels and execution order]
    F --> G{steps empty?}
    G -->|yes| H[return status empty]
    G -->|no| I[execute steps with condition, branch, retry and failure policies]
    I --> J[assemble outputs, final, summary and diagnostics]
    J --> S[return result]
    H --> S
```

## Python

```python
"""Deterministic offline workflow engine for MAM modules."""
from __future__ import annotations
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
import math
from typing import Any
MAX_ATTEMPTS = 10
ON_FAILURE_MODES = ("halt", "continue")
STEP_FIELDS = frozenset({"name", "action", "depends_on", "condition", "branch",
                         "on_branch", "retry", "on_failure"})
class WorkflowError(ValueError):
    """Base error for workflow validation and runtime failures."""
class WorkflowValidationError(WorkflowError):
    """Raised when step definitions or the dependency graph are invalid."""

    def __init__(self, diagnostics: Sequence["Diagnostic"]) -> None:
        self.diagnostics = [item.to_dict() for item in diagnostics]
        super().__init__("; ".join(item.message for item in diagnostics) or "invalid workflow")
class WorkflowInputError(WorkflowError):
    """Raised when runtime inputs or helper arguments are malformed."""
class BranchSelectionError(WorkflowError):
    """Raised when a branch selector returns an invalid branch label."""
@dataclass(frozen=True, slots=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""
    code: str
    severity: str
    message: str
    step: str = ""

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "severity": self.severity, "message": self.message, "step": self.step}
@dataclass(frozen=True, slots=True)
class RetryPolicy:
    """Bounded immediate retry policy for a step action."""
    max_attempts: int = 1
    retry_on: tuple[type[BaseException], ...] = (Exception,)

    def __post_init__(self) -> None:
        if (isinstance(self.max_attempts, bool) or not isinstance(self.max_attempts, int)
                or not 1 <= self.max_attempts <= MAX_ATTEMPTS):
            raise ValueError(f"max_attempts must be an integer between 1 and {MAX_ATTEMPTS}")
        if (not isinstance(self.retry_on, tuple) or not self.retry_on or not all(
                isinstance(item, type) and issubclass(item, BaseException) for item in self.retry_on)):
            raise ValueError("retry_on must be a non-empty tuple of exception classes")
@dataclass(frozen=True, slots=True)
class StepSpec:
    """Typed workflow step declaration."""
    name: str
    action: Callable[[dict[str, Any]], Any]
    depends_on: tuple[str, ...] = ()
    condition: Callable[[dict[str, Any]], bool] | None = None
    branch: Callable[[dict[str, Any]], str] | None = None
    on_branch: str | None = None
    retry: RetryPolicy | None = None
    on_failure: str = "halt"
@dataclass(frozen=True, slots=True)
class StepResult:
    """Immutable result record for one step."""
    name: str
    status: str
    attempts: int = 0
    output: Any = None
    error: str = ""
    error_type: str = ""
    branch: str | None = None
    skipped_reason: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {"name": self.name, "status": self.status, "attempts": self.attempts,
                "output": self.output, "error": self.error, "error_type": self.error_type,
                "branch": self.branch, "skipped_reason": self.skipped_reason}
def _error(diags: list[Diagnostic], code: str, message: str, step: str = "") -> None:
    diags.append(Diagnostic(code, "error", message, step))
def _is_dep_sequence(value: Any) -> bool:
    return not isinstance(value, (str, bytes, bytearray)) and isinstance(value, Sequence)
def _collect_steps(raw: Any, diags: list[Diagnostic]) -> list[StepSpec]:
    if isinstance(raw, (str, bytes, bytearray, Mapping)):
        _error(diags, "WF_STEPS_INVALID", "workflow steps must be a sequence of step definitions")
        return []
    try:
        items = list(raw)
    except TypeError:
        _error(diags, "WF_STEPS_INVALID", "workflow steps must be an iterable sequence")
        return []
    specs: list[StepSpec] = []
    for index, item in enumerate(items):
        if isinstance(item, StepSpec):
            specs.append(item)
        elif isinstance(item, Mapping):
            name = item.get("name")
            ref = name if isinstance(name, str) and name.strip() else f"#{index}"
            for key in item:
                if not isinstance(key, str) or key not in STEP_FIELDS:
                    _error(diags, "WF_UNKNOWN_FIELD", f"step {ref} declares unknown field {key!r}", ref)
            specs.append(StepSpec(
                name=name if isinstance(name, str) else "", action=item.get("action"),
                depends_on=item.get("depends_on", ()), condition=item.get("condition"),
                branch=item.get("branch"), on_branch=item.get("on_branch"),
                retry=item.get("retry"), on_failure=item.get("on_failure", "halt")))
        else:
            _error(diags, "WF_STEP_TYPE", f"step #{index} must be a StepSpec or mapping", f"#{index}")
    return specs
def _validate_spec(spec: StepSpec, index: int, first: dict[str, int],
                   by_name: dict[str, StepSpec], diags: list[Diagnostic]) -> None:
    name = spec.name
    ok = (isinstance(name, str) and bool(name) and name == name.strip()
          and "\n" not in name and "\r" not in name)
    ref = name if ok else f"#{index}"
    if not ok:
        _error(diags, "WF_STEP_NAME_INVALID", f"step #{index} name must be trimmed single-line text", ref)
    elif name in first:
        _error(diags, "WF_STEP_DUPLICATE", f"duplicate step name {name!r} at index {index}", name)
    else:
        first[name], by_name[name] = index, spec
    on_branch_bad = spec.on_branch is not None and (
        not isinstance(spec.on_branch, str) or not spec.on_branch
        or spec.on_branch != spec.on_branch.strip())
    deps_ok = _is_dep_sequence(spec.depends_on)
    checks = (
        (not callable(spec.action), "WF_ACTION_INVALID", "action must be callable"),
        (not deps_ok, "WF_DEPENDS_INVALID", "depends_on must be a sequence of names"),
        (spec.condition is not None and not callable(spec.condition), "WF_CONDITION_INVALID", "condition must be callable or None"),
        (spec.branch is not None and not callable(spec.branch), "WF_BRANCH_INVALID", "branch must be callable or None"),
        (on_branch_bad, "WF_ON_BRANCH_INVALID", "on_branch must be trimmed non-empty text"),
        (spec.retry is not None and not isinstance(spec.retry, RetryPolicy), "WF_RETRY_INVALID", "retry must be a RetryPolicy or None"),
        (spec.on_failure not in ON_FAILURE_MODES, "WF_ON_FAILURE_INVALID", f"on_failure must be one of {ON_FAILURE_MODES}"),
    )
    for failed, code, message in checks:
        if failed:
            _error(diags, code, f"step {ref} {message}", ref)
    if deps_ok and any(not isinstance(d, str) or not d or d != d.strip() for d in spec.depends_on):
        _error(diags, "WF_DEPENDS_INVALID", f"step {ref} depends_on has an invalid dependency", ref)
def _find_cycle(names: list[str], deps: Mapping[str, tuple[str, ...]]) -> list[str]:
    state: dict[str, int] = {}
    stack: list[str] = []

    def visit(node: str) -> list[str] | None:
        state[node] = 1
        stack.append(node)
        for dep in deps.get(node, ()):
            if state.get(dep, 0) == 0:
                found = visit(dep)
                if found:
                    return found
            elif state.get(dep) == 1:
                return stack[stack.index(dep):] + [dep]
        stack.pop()
        state[node] = 2
        return None

    for name in names:
        if state.get(name, 0) == 0 and (found := visit(name)):
            return found
    return []
def _execution_levels(names: list[str], deps: Mapping[str, tuple[str, ...]]) -> list[list[str]]:
    remaining, done, levels = list(names), set(), []
    while remaining:
        ready = [name for name in remaining if all(dep in done for dep in deps[name])]
        if not ready:
            break
        levels.append(ready)
        done.update(ready)
        remaining = [name for name in remaining if name not in done]
    return levels
def _plan(raw: Any) -> dict[str, Any]:
    diags: list[Diagnostic] = []
    specs = _collect_steps(raw, diags)
    first: dict[str, int] = {}
    by_name: dict[str, StepSpec] = {}
    for index, spec in enumerate(specs):
        _validate_spec(spec, index, first, by_name, diags)
    names, known = list(by_name), set(by_name)
    deps: dict[str, tuple[str, ...]] = {}
    for name, spec in by_name.items():
        if not _is_dep_sequence(spec.depends_on):
            deps[name] = ()
            continue
        cleaned: list[str] = []
        seen_deps: set[str] = set()
        for dep in spec.depends_on:
            if not isinstance(dep, str) or not dep or dep != dep.strip():
                continue
            if dep == name:
                _error(diags, "WF_DEPENDENCY_SELF", f"step {name!r} cannot depend on itself", name)
            elif dep in seen_deps:
                _error(diags, "WF_DEPENDENCY_DUPLICATE", f"step {name!r} repeats dependency {dep!r}", name)
            elif dep not in known:
                _error(diags, "WF_DEPENDENCY_UNKNOWN", f"step {name!r} depends on unknown step {dep!r}", name)
            else:
                cleaned.append(dep)
            seen_deps.add(dep)
        deps[name] = tuple(cleaned)
    if any(s.on_branch is not None for s in by_name.values()) and not any(
            callable(s.branch) for s in by_name.values()):
        _error(diags, "WF_BRANCH_SELECTOR_MISSING", "on_branch gating requires a branch selector")
    if not any(item.code in ("WF_STEP_DUPLICATE", "WF_STEP_NAME_INVALID") for item in diags):
        cycle = _find_cycle(names, deps)
        if cycle:
            _error(diags, "WF_DEPENDENCY_CYCLE", "dependency cycle detected: " + " -> ".join(cycle), cycle[0])
    valid = not any(item.severity == "error" for item in diags)
    levels = [] if not valid else _execution_levels(names, deps)
    return {"specs": by_name, "deps": deps, "order": [n for level in levels for n in level],
            "levels": levels, "diagnostics": diags, "valid": valid, "count": len(specs)}
def validate_workflow(steps: Any) -> dict[str, Any]:
    """Validate step definitions and return the plan without executing actions."""
    plan = _plan(steps)
    return {"valid": plan["valid"], "step_count": plan["count"], "order": plan["order"],
            "levels": plan["levels"], "diagnostics": [item.to_dict() for item in plan["diagnostics"]]}
def _summary(statuses: Mapping[str, str]) -> dict[str, int]:
    counts = {"total": len(statuses), "succeeded": 0, "skipped": 0, "failed": 0, "blocked": 0, "not_run": 0}
    for status in statuses.values():
        if status in counts:
            counts[status] += 1
    return counts
def run(steps: Any, inputs: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Execute a workflow deterministically and return trace, outputs and diagnostics."""
    if inputs is None:
        input_map: dict[str, Any] = {}
    elif isinstance(inputs, Mapping):
        if any(not isinstance(key, str) for key in inputs):
            raise WorkflowInputError("inputs keys must be strings")
        input_map = dict(inputs)
    else:
        raise WorkflowInputError("inputs must be a mapping or None")
    plan = _plan(steps)
    if not plan["valid"]:
        raise WorkflowValidationError(plan["diagnostics"])
    specs, deps, order, levels = plan["specs"], plan["deps"], plan["order"], plan["levels"]
    diags: list[Diagnostic] = list(plan["diagnostics"])
    if not order:
        diags.append(Diagnostic("WF_EMPTY_WORKFLOW", "info", "Workflow declared no steps."))
        return {"status": "empty", "steps": [], "trace": [], "outputs": {}, "final": None, "branch": None,
                "failed_step": None, "failed_steps": [], "order": [], "levels": [],
                "inputs": dict(input_map), "summary": _summary({}),
                "diagnostics": [item.to_dict() for item in diags]}

    outputs: dict[str, Any] = {}
    results: dict[str, StepResult] = {}
    trace: list[dict[str, Any]] = []
    statuses: dict[str, str] = {}
    failed: list[str] = []
    branch: str | None = None
    halted = False

    def failed_result(exc: Exception, attempts: int = 0) -> StepResult:
        message = str(exc).strip() or type(exc).__name__
        return StepResult(name, "failed", attempts=attempts, error=f"{type(exc).__name__}: {message}",
                          error_type=type(exc).__name__)

    def record_failure(spec: StepSpec, result: StepResult) -> None:
        nonlocal halted
        results[result.name], statuses[result.name] = result, result.status
        trace.append(result.to_dict())
        failed.append(result.name)
        diags.append(Diagnostic("WF_STEP_FAILED", "error", f"step {result.name} failed: {result.error}", result.name))
        if spec.on_failure == "halt":
            halted = True

    def skip(name: str, status: str, reason: str) -> StepResult:
        result = StepResult(name, status, skipped_reason=reason)
        results[name], statuses[name] = result, status
        trace.append(result.to_dict())
        return result

    for name in order:
        spec = specs[name]
        if halted:
            results[name], statuses[name] = StepResult(name, "not_run", skipped_reason="halted"), "not_run"
            continue
        failed_deps = [dep for dep in deps[name] if statuses.get(dep) in ("failed", "blocked")]
        if failed_deps:
            skip(name, "blocked", "failed dependencies: " + ", ".join(failed_deps))
            diags.append(Diagnostic("WF_STEP_BLOCKED", "warning",
                                    f"step {name} blocked by failed dependencies: {', '.join(failed_deps)}", name))
            continue
        context: dict[str, Any] = {"inputs": dict(input_map), "outputs": dict(outputs),
                                   "branch": branch, "step": name}
        if spec.on_branch is not None and branch != spec.on_branch:
            skip(name, "skipped", f"branch {branch!r} != {spec.on_branch!r}")
            diags.append(Diagnostic("WF_BRANCH_SKIPPED", "info",
                                    f"step {name} skipped; active branch {branch!r} != {spec.on_branch!r}", name))
            continue
        if spec.condition is not None:
            try:
                allowed = spec.condition(context)
            except Exception as exc:
                record_failure(spec, failed_result(exc))
                continue
            if not allowed:
                skip(name, "skipped", "condition evaluated false")
                diags.append(Diagnostic("WF_CONDITION_FALSE", "info", f"step {name} skipped by condition", name))
                continue
        retry, attempt, output, last_error = spec.retry or RetryPolicy(), 0, None, None
        while attempt < retry.max_attempts:
            attempt += 1
            try:
                output = spec.action(context)
            except Exception as exc:
                last_error = exc
                if attempt >= retry.max_attempts or not isinstance(exc, retry.retry_on):
                    break
                diags.append(Diagnostic("WF_STEP_RETRY", "warning",
                                        f"step {name} attempt {attempt} failed: {exc}; retrying", name))
                continue
            last_error = None
            break
        if last_error is not None:
            record_failure(spec, failed_result(last_error, attempt))
            continue
        selected: str | None = None
        if spec.branch is not None:
            branch_context = {**context, "outputs": {**context["outputs"], name: output}, "output": output}
            try:
                candidate = spec.branch(branch_context)
            except Exception as exc:
                record_failure(spec, failed_result(exc, attempt))
                continue
            if not isinstance(candidate, str) or not candidate.strip():
                record_failure(spec, StepResult(name, "failed", attempts=attempt,
                                                error="BranchSelectionError: empty branch label",
                                                error_type="BranchSelectionError"))
                continue
            selected = candidate.strip()
            branch = selected
            diags.append(Diagnostic("WF_BRANCH_SELECTED", "info", f"step {name} selected {selected!r}", name))
        outputs[name] = output
        result = StepResult(name, "succeeded", attempts=attempt, output=output, branch=selected)
        results[name], statuses[name] = result, "succeeded"
        trace.append(result.to_dict())

    status = "failed" if failed else "completed"
    succeeded = [name for name in order if statuses.get(name) == "succeeded"]
    final = outputs[succeeded[-1]] if status == "completed" and succeeded else None
    if status == "failed":
        not_run = sum(1 for value in statuses.values() if value == "not_run")
        diags.append(Diagnostic("WF_WORKFLOW_FAILED", "error",
                                f"Workflow failed at step {failed[0]!r}; {not_run} step(s) not run.", failed[0]))
    else:
        skipped = sum(1 for value in statuses.values() if value == "skipped")
        diags.append(Diagnostic("WF_WORKFLOW_COMPLETED", "info",
                                f"Workflow completed with {len(succeeded)} succeeded, {skipped} skipped."))
    return {"status": status, "steps": [results[name].to_dict() for name in order], "trace": trace,
            "outputs": outputs, "final": final, "branch": branch, "failed_step": failed[0] if failed else None,
            "failed_steps": failed, "order": order, "levels": levels, "inputs": dict(input_map),
            "summary": _summary(statuses), "diagnostics": [item.to_dict() for item in diags]}
def evaluate(value: Any, threshold: Any = 5) -> str:
    """Classify a finite number as 'low' below threshold, otherwise 'high'."""
    for label, candidate in (("value", value), ("threshold", threshold)):
        if (isinstance(candidate, bool) or not isinstance(candidate, (int, float))
                or not math.isfinite(float(candidate))):
            raise WorkflowInputError(f"{label} must be a finite number")
    return "low" if float(value) < float(threshold) else "high"
def run_values(values: Any, threshold: Any = 5) -> dict[str, Any]:
    """Compatibility helper returning the original value-classification shape."""
    if isinstance(values, (str, bytes, bytearray)) or not isinstance(values, Sequence):
        raise WorkflowInputError("values must be a sequence of numeric values")
    results = [{"value": value, "branch": evaluate(value, threshold)} for value in values]
    return {"steps": results, "final": results}
```

## Tests

### Input

```yaml
steps:
  - name: load
    action: strip input text
  - name: upper
    action: uppercase prior output
    depends_on: [load]
inputs:
  text: "  hello world  "
```

### Expected

```yaml
status: completed
order: [load, upper]
final: HELLO WORLD
```

```python
def _expect_error(error_type, callback):
    try:
        callback()
    except error_type as exc:
        return exc
    raise AssertionError(f"expected {error_type.__name__} to be raised")
def _statuses(result):
    return {entry["name"]: entry["status"] for entry in result["steps"]}
def test_evaluate_empty_and_linear_workflow():
    assert (evaluate(1), evaluate(9), evaluate(5, 5), evaluate(-2.5, 0)) == ("low", "high", "high", "low")
    for bad in (True, "5", None, float("nan"), float("inf")):
        _expect_error(WorkflowInputError, lambda bad=bad: evaluate(bad))
    _expect_error(WorkflowInputError, lambda: evaluate(1, False))
    assert validate_workflow([]) == {"valid": True, "step_count": 0, "order": [], "levels": [], "diagnostics": []}
    empty = run([])
    assert (empty["status"], empty["steps"], empty["trace"], empty["outputs"], empty["final"], empty["branch"]) == ("empty", [], [], {}, None, None)
    assert empty["summary"] == {"total": 0, "succeeded": 0, "skipped": 0, "failed": 0, "blocked": 0, "not_run": 0}
    assert [d["code"] for d in empty["diagnostics"]] == ["WF_EMPTY_WORKFLOW"]
    steps = [StepSpec("load", lambda ctx: ctx["inputs"]["text"].strip()),
             StepSpec("upper", lambda ctx: ctx["outputs"]["load"].upper(), depends_on=("load",)),
             StepSpec("exclaim", lambda ctx: ctx["outputs"]["upper"] + "!", depends_on=("upper",))]
    result = run(steps, {"text": "  hello world  "})
    assert (result["status"], result["order"], result["levels"]) == ("completed", ["load", "upper", "exclaim"], [["load"], ["upper"], ["exclaim"]])
    assert (result["outputs"]["exclaim"], result["final"], result["inputs"]) == ("HELLO WORLD!", "HELLO WORLD!", {"text": "  hello world  "})
    assert result["diagnostics"][-1]["code"] == "WF_WORKFLOW_COMPLETED" and run(steps, {"text": "  hello world  "}) == result
def test_diamond_and_validation_diagnostics():
    diamond = [{"name": "a", "action": lambda ctx: 1},
               {"name": "c", "action": lambda ctx: ctx["outputs"]["a"] + 3, "depends_on": ["a"]},
               {"name": "b", "action": lambda ctx: ctx["outputs"]["a"] + 2, "depends_on": ["a"]},
               {"name": "d", "action": lambda ctx: ctx["outputs"]["b"] + ctx["outputs"]["c"], "depends_on": ["b", "c"]}]
    merged = run(diamond)
    assert (merged["order"], merged["levels"], merged["outputs"], merged["final"]) == (["a", "c", "b", "d"], [["a"], ["c", "b"], ["d"]], {"a": 1, "c": 4, "b": 3, "d": 7}, 7)
    assert validate_workflow(diamond)["valid"] is True
    duplicate = _expect_error(WorkflowValidationError, lambda: run([{"name": "a", "action": lambda ctx: 1}, {"name": "a", "action": lambda ctx: 2}]))
    assert any(d["code"] == "WF_STEP_DUPLICATE" for d in duplicate.diagnostics)
    unknown = validate_workflow([{"name": "a", "action": lambda ctx: 1, "depends_on": ["missing"]}])
    assert unknown["valid"] is False and unknown["order"] == [] and any(d["code"] == "WF_DEPENDENCY_UNKNOWN" for d in unknown["diagnostics"])
    self_error = _expect_error(WorkflowValidationError, lambda: run([StepSpec("solo", lambda ctx: 1, depends_on=("solo",))]))
    assert self_error.diagnostics[0]["code"] == "WF_DEPENDENCY_SELF"
    cycle_error = _expect_error(WorkflowValidationError, lambda: run([{"name": "a", "action": lambda ctx: 1, "depends_on": ["b"]}, {"name": "b", "action": lambda ctx: 1, "depends_on": ["c"]}, {"name": "c", "action": lambda ctx: 1, "depends_on": ["a"]}]))
    assert "a -> b -> c -> a" in str(cycle_error) and any(d["code"] == "WF_DEPENDENCY_CYCLE" for d in cycle_error.diagnostics)
    report = validate_workflow([{"name": " ", "action": None, "condition": 1, "branch": 2, "on_branch": 3, "retry": "yes", "unknown": 1, "on_failure": "explode"}])
    codes = {d["code"] for d in report["diagnostics"]}
    assert {"WF_STEP_NAME_INVALID", "WF_ACTION_INVALID", "WF_CONDITION_INVALID", "WF_BRANCH_INVALID", "WF_ON_BRANCH_INVALID", "WF_RETRY_INVALID", "WF_UNKNOWN_FIELD", "WF_ON_FAILURE_INVALID"} <= codes
def test_branch_conditions_and_selector_failures():
    seen = []
    steps = [StepSpec("route", lambda ctx: ctx["inputs"]["score"], branch=lambda ctx: "fast" if ctx["output"] >= 5 else "slow"),
             StepSpec("fast_path", lambda ctx: seen.append("fast") or ctx["outputs"]["route"] * 2, depends_on=("route",), on_branch="fast"),
             StepSpec("slow_path", lambda ctx: seen.append("slow") or ctx["outputs"]["route"] + 1, depends_on=("route",), on_branch="slow"),
             StepSpec("guarded", lambda ctx: "guarded", depends_on=("slow_path",), condition=lambda ctx: ctx["inputs"].get("flag", False)),
             StepSpec("merge", lambda ctx: sorted(ctx["outputs"]), depends_on=("fast_path", "slow_path", "guarded"))]
    result = run(steps, {"score": 7, "flag": False})
    assert result["status"] == "completed" and result["branch"] == "fast" and seen == ["fast"]
    assert result["outputs"] == {"route": 7, "fast_path": 14, "merge": ["fast_path", "route"]}
    assert _statuses(result) == {"route": "succeeded", "fast_path": "succeeded", "slow_path": "skipped", "guarded": "skipped", "merge": "succeeded"}
    assert {"WF_BRANCH_SELECTED", "WF_BRANCH_SKIPPED", "WF_CONDITION_FALSE"} <= {d["code"] for d in result["diagnostics"]}
    second = run(steps, {"score": 2, "flag": True})
    assert second["branch"] == "slow" and seen == ["fast", "slow"]
    assert second["outputs"] == {"route": 2, "slow_path": 3, "guarded": "guarded", "merge": ["guarded", "route", "slow_path"]}
    failed = run([StepSpec("route", lambda ctx: 1, branch=lambda ctx: ""), StepSpec("after", lambda ctx: 2, depends_on=("route",))])
    assert (failed["status"], failed["failed_step"], failed["outputs"]) == ("failed", "route", {})
    assert failed["steps"][0]["error_type"] == "BranchSelectionError" and _statuses(failed)["after"] == "not_run"
    missing = validate_workflow([StepSpec("gated", lambda ctx: 1, on_branch="fast")])
    assert missing["valid"] is False and missing["diagnostics"][0]["code"] == "WF_BRANCH_SELECTOR_MISSING"
def test_failure_policies_retry_and_condition_error():
    def explode(ctx):
        raise RuntimeError("boom")
    halted = run([{"name": "first", "action": lambda ctx: 1}, {"name": "second", "action": explode, "depends_on": ["first"]},
                  {"name": "third", "action": lambda ctx: 3, "depends_on": ["second"]}, {"name": "fourth", "action": lambda ctx: 4, "depends_on": ["first"]}])
    assert (halted["status"], halted["failed_step"], halted["failed_steps"], halted["final"]) == ("failed", "second", ["second"], None)
    assert [e["name"] for e in halted["trace"]] == ["first", "second"] and halted["outputs"] == {"first": 1}
    assert _statuses(halted) == {"first": "succeeded", "second": "failed", "third": "not_run", "fourth": "not_run"}
    assert (halted["steps"][1]["error"], halted["steps"][1]["error_type"]) == ("RuntimeError: boom", "RuntimeError")
    assert [d["code"] for d in halted["diagnostics"]][-1] == "WF_WORKFLOW_FAILED"
    continued = run([{"name": "a", "action": lambda ctx: 1}, {"name": "bad", "action": explode, "on_failure": "continue"},
                     {"name": "dep", "action": lambda ctx: 3, "depends_on": ["bad"]}, {"name": "independent", "action": lambda ctx: 4, "depends_on": ["a"]}])
    assert continued["status"] == "failed" and continued["failed_step"] == "bad"
    assert _statuses(continued) == {"a": "succeeded", "bad": "failed", "dep": "blocked", "independent": "succeeded"}
    assert continued["outputs"] == {"a": 1, "independent": 4}
    assert any(d["code"] == "WF_STEP_BLOCKED" and d["step"] == "dep" for d in continued["diagnostics"])
    def bad_condition(ctx):
        raise ValueError("condition exploded")
    condition = run([{"name": "a", "action": lambda ctx: 1, "condition": bad_condition}, {"name": "b", "action": lambda ctx: 2}])
    assert (condition["status"], condition["failed_step"], condition["steps"][0]["attempts"]) == ("failed", "a", 0)
    assert condition["steps"][0]["error"] == "ValueError: condition exploded" and _statuses(condition)["b"] == "not_run"
    calls = {"count": 0}
    def flaky(ctx):
        calls["count"] += 1
        if calls["count"] < 3:
            raise ConnectionError("transient")
        return "ok"
    retried = run([StepSpec("fetch", flaky, retry=RetryPolicy(max_attempts=3, retry_on=(ConnectionError,)))])
    assert (retried["status"], retried["outputs"], retried["steps"][0]["attempts"]) == ("completed", {"fetch": "ok"}, 3)
    assert sum(1 for d in retried["diagnostics"] if d["code"] == "WF_STEP_RETRY") == 2
    def key_error(ctx):
        calls["count"] += 1
        raise KeyError("not retryable")
    mismatch = run([StepSpec("fetch", key_error, retry=RetryPolicy(max_attempts=3, retry_on=(ConnectionError,)))])
    assert (mismatch["status"], mismatch["steps"][0]["attempts"], mismatch["steps"][0]["error_type"]) == ("failed", 1, "KeyError")
    for bad in (0, 11, True, "2"):
        _expect_error(ValueError, lambda bad=bad: RetryPolicy(max_attempts=bad))
    _expect_error(ValueError, lambda: RetryPolicy(retry_on=()))
    _expect_error(ValueError, lambda: RetryPolicy(retry_on=(int,)))
def test_inputs_context_helpers_and_json():
    received = {}
    def inspect(ctx):
        received.update({"inputs": dict(ctx["inputs"]), "outputs": dict(ctx["outputs"]), "branch": ctx["branch"], "step": ctx["step"]})
        ctx["outputs"]["a"] = "tampered"
        ctx["inputs"]["x"] = "tampered"
        return "value"
    result = run([{"name": "a", "action": inspect}, {"name": "b", "action": lambda ctx: ctx["outputs"]["a"], "depends_on": ["a"]}], {"x": "original"})
    assert result["outputs"] == {"a": "value", "b": "value"} and result["inputs"] == {"x": "original"}
    assert received == {"inputs": {"x": "original"}, "outputs": {}, "branch": None, "step": "a"}
    for bad_inputs in ([], "text", 5, {1: "bad"}):
        _expect_error(WorkflowInputError, lambda bad=bad_inputs: run([], bad))
    for bad_steps in ("abc", 5, {"name": "a"}, [None], [123]):
        _expect_error(WorkflowValidationError, lambda bad=bad_steps: run(bad))
    _expect_error(WorkflowInputError, lambda: run_values("abc"))
    expected = [{"value": 1, "branch": "low"}, {"value": 5, "branch": "high"}, {"value": 9, "branch": "high"}]
    assert run_values([1, 5, 9], 5) == {"steps": expected, "final": expected}
    import json
    encoded = json.dumps(run([{"name": "a", "action": lambda ctx: {"ok": True}}]), sort_keys=True)
    assert '"status": "completed"' in encoded and '"WF_WORKFLOW_COMPLETED"' in encoded
```

## Examples

### Diamond dependencies and branch gate

```python
steps = [
    {"name": "parse", "action": lambda ctx: int(ctx["inputs"]["raw"])},
    {"name": "double", "action": lambda ctx: ctx["outputs"]["parse"] * 2, "depends_on": ["parse"]},
    {"name": "square", "action": lambda ctx: ctx["outputs"]["parse"] ** 2, "depends_on": ["parse"]},
    {"name": "route", "action": lambda ctx: ctx["outputs"]["double"] + ctx["outputs"]["square"],
     "depends_on": ["double", "square"], "branch": lambda ctx: "high" if ctx["output"] >= 15 else "low"},
    {"name": "notice", "action": lambda ctx: "large result", "depends_on": ["route"], "on_branch": "high"},
]
result = run(steps, {"raw": "3"})
print(result["levels"])
print(result["order"], result["branch"], result["outputs"]["notice"])
```

```text
[['parse'], ['double', 'square'], ['route'], ['notice']]
['parse', 'double', 'square', 'route', 'notice'] high large result
```

### Retry, partial trace and failure reporting

```python
attempts = {"count": 0}
def flaky(ctx):
    attempts["count"] += 1
    if attempts["count"] < 2:
        raise ConnectionError("temporary")
    return "recovered"
def boom(ctx):
    raise RuntimeError("downstream failure")
steps = [StepSpec("fetch", flaky, retry=RetryPolicy(max_attempts=2, retry_on=(ConnectionError,))),
         StepSpec("boom", boom, depends_on=("fetch",)),
         StepSpec("tail", lambda ctx: "never", depends_on=("boom",))]
result = run(steps)
print(result["status"], result["failed_step"], result["summary"]["not_run"])
print([e["name"] + ":" + e["status"] for e in result["trace"]])
```

```text
failed boom 1
['fetch:succeeded', 'boom:failed']
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `workflow`, version `2.0.0`, capabilities `run` and `evaluate` |
| Typed step definitions | Conformant | Frozen `StepSpec`, `RetryPolicy`, `StepResult`, `Diagnostic` |
| Deterministic ordering | Conformant | Topological levels keep declaration order for diamonds |
| Graph diagnostics | Conformant | Duplicate, unknown, self, repeated, cycle and field errors tested |
| Empty workflow | Conformant | Returns `status: empty` with `WF_EMPTY_WORKFLOW` |
| Conditions and branching | Conformant | Skipped steps satisfy dependencies; selector failures fail steps |
| Retries and failure policies | Conformant | Bounded retries; `halt` partial trace and `continue` blocking |
| Input validation and isolation | Conformant | Typed errors for malformed inputs; fresh action contexts |
| Deterministic offline execution | Conformant | Stdlib only; repeated calls return identical JSON-compatible results |
| Legacy helpers | Conformant | `evaluate` and `run_values` preserve value-classification behavior |

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| Duplicate step name | `WorkflowValidationError` with `WF_STEP_DUPLICATE` | Give each step a unique trimmed name |
| Missing, self or repeated dependency | `WorkflowValidationError` with dependency code | Declare the step once and reference valid names |
| Dependency cycle | `WorkflowValidationError` with `WF_DEPENDENCY_CYCLE` | Break the cycle reported in the diagnostic path |
| Invalid action or step field | `WorkflowValidationError` with typed code | Provide a callable action and supported fields |
| Branch gate without selector | `WorkflowValidationError` with `WF_BRANCH_SELECTOR_MISSING` | Add a `branch` selector or remove `on_branch` |
| Action fails after retries | Status `failed`, `WF_STEP_FAILED`, attempts and `error_type` | Inspect error, adjust retry policy or inputs |
| Condition or branch selector raises | Status `failed`, partial trace returned | Make predicates total or validate inputs first |
| Failure with `on_failure: halt` | Remaining steps `not_run` | Read trace and outputs, then retry corrected workflow |
| Failure with `on_failure: continue` | Dependents `blocked`; independent steps continue | Fix blocked dependencies and inspect `failed_steps` |
| Malformed inputs or invalid `evaluate` value | `WorkflowInputError` | Pass a string-keyed mapping; use finite numbers |
| Invalid `RetryPolicy` bounds | `ValueError` at construction | Use `max_attempts` from 1 to 10 and exception classes |

## Quick Reference

- Entry points: `run(steps, inputs=None)`, `evaluate(value, threshold=5)`.
- Helpers: `validate_workflow(steps)`, `run_values(values, threshold=5)`.
- Types and errors: `StepSpec`, `RetryPolicy`, `StepResult`, `Diagnostic`, `WorkflowError`, `WorkflowValidationError`, `WorkflowInputError`, `BranchSelectionError`.
- Statuses: step `succeeded`, `skipped`, `failed`, `blocked`, `not_run`; workflow `completed`, `failed`, `empty`.
- Result keys: `status`, `steps`, `trace`, `outputs`, `final`, `branch`, `failed_step`, `failed_steps`, `order`, `levels`, `inputs`, `summary`, `diagnostics`.
- Action context keys: `inputs`, `outputs`, `branch`, `step`; branch selectors also receive `output`.
- Retry bounds: `max_attempts` 1-10 with immediate deterministic retries in `retry_on`.
- Failure policies: `halt` (default) stops scheduling; `continue` runs independent steps.

## Related Modules

- [Metadata](./metadata.mam) — front matter identity and validation core.
- [Configuration](./configuration.mam) — defaults, overrides and validation core.
- [Module](./module.mam) — reusable module anatomy and capabilities core.
- [Core System](../system.mam) — composition root wiring the core modules.
- [Content Pipeline Workflow](../../advanced/modules/workflow.mam) — advanced workflow example.

## References

- MAM specification: `spec/SPEC.md`
- MAM workflow section: `spec/sections/workflow.md`
- MAM full design notes: `plan-doc/full-mam.md`
- Core anatomy project: `modules/examples/core/README.md`
- Python standard library: `collections.abc`, `dataclasses`, `math`, `typing`
