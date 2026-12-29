---
# MAM Metadata
id: task-planner
name: Planner Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic task planner for dependency graphs with task validation,
  missing-reference and cycle detection, stable topological ordering,
  weighted critical-path calculation, and structured plan output.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - planner
  - task-management
  - decomposition
  - ai

dependencies: []

capabilities:
  - add_task
  - validate
  - topological_sort
  - critical_path
  - plan

permissions:
  filesystem:
    - read
---

# Planner Module

## Purpose

Model a goal as a directed acyclic graph of tasks where each task has a unique
identifier, description, dependency list, priority, and effort estimate. The
planner validates missing references and cycles, returns a deterministic
topological execution order, computes a weighted critical path through the
graph, and renders a structured plan with task depths and aggregate effort.

The implementation is offline and uses only the standard library. Validation
returns readable error strings for callers and UI display, while ordering and
critical-path operations raise `ValueError` on invalid graphs so callers cannot
accidentally execute a cyclic plan.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| task_id | string | Yes | Unique identifier matching `^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$` |
| description | string | Yes | Non-empty task description up to 500 characters |
| dependencies | list | No | Task identifiers that must complete before this task |
| priority | string | No | `critical`, `high`, `medium`, or `low`; defaults to `medium` |
| effort | string | No | `trivial`, `small`, `medium`, or `large`; defaults to `small` |
| goal | string | Yes | Non-empty goal description passed to `plan` |
| max_depth | integer | No | Maximum allowed dependency depth from 1 to 20; defaults to 3 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| task | Task | Created task dataclass returned by `add_task` |
| errors | list | Validation error strings; empty means the graph is valid |
| order | list | Task identifiers in deterministic dependency order |
| path | list | Task identifiers on the longest weighted dependency chain |
| ok | boolean | `true` when `plan` validated and rendered the graph |
| tasks | list | Ordered task dictionaries with depth and critical-path markers |
| total_effort | string | Human-readable aggregate effort summary |
| total_effort_units | integer | Sum of effort weights across all tasks |

## Capabilities

### add_task

Validate task metadata and insert a new task. Duplicate identifiers are
rejected, dependencies are copied and deduplicated in order, and invalid
priority or effort values raise `ValueError`.

### validate

Check every dependency reference and detect cycles using depth-first search.
Return a list of human-readable error strings without mutating the graph.

### topological_sort

Return task identifiers in a stable dependency-respecting order using Kahn's
algorithm with lexicographic tie-breaking. Raise `ValueError` when the graph
has missing references or cycles.

### critical_path

Compute the longest weighted dependency chain using effort weights
(`trivial=1`, `small=2`, `medium=4`, `large=8`). Ties are broken
lexicographically for deterministic results.

### plan

Validate the goal and graph, enforce `max_depth`, and return ordered task
records enriched with dependency depth, dependent IDs, and critical-path flags
along with aggregate effort totals.

## Rules

- Task identifiers MUST be unique and match the documented pattern.
- Dependency references MUST exist in the graph when `validate` runs.
- Circular dependencies MUST be reported by `validate` and rejected by ordering methods.
- Tasks with no dependencies are roots and receive depth 1.
- Priority MUST be one of `critical`, `high`, `medium`, `low`.
- Effort MUST be one of `trivial`, `small`, `medium`, `large`.
- `topological_sort` and `critical_path` MUST raise `ValueError` on invalid graphs.
- Tie-breaking in sorting and critical-path selection MUST be deterministic by identifier.
- `plan` MUST NOT mutate tasks; returned task records MUST be defensive copies.
- Installing or importing the module MUST NOT perform I/O or network access.

## Workflow

```mermaid
flowchart TD
    A[Receive goal and task graph] --> B[add_task validates metadata]
    B --> C[validate references and cycles]
    C --> D{Errors found}
    D -->|yes| E[plan returns ok false with errors]
    D -->|no| F[Compute depths and check max_depth]
    F --> G{Depth exceeded}
    G -->|yes| H[plan returns depth diagnostic]
    G -->|no| I[topological_sort with Kahn heap]
    I --> J[critical_path weighted longest chain]
    J --> K[Build ordered task records]
    K --> L[Return ok true plan with totals]
```

## Python

### Models and Validation

```python
"""Deterministic DAG task planner using only the standard library."""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
import heapq
import re
from typing import Any

TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
VALID_PRIORITIES = ("critical", "high", "medium", "low")
VALID_EFFORTS = ("trivial", "small", "medium", "large")
PRIORITY_SET = frozenset(VALID_PRIORITIES)
EFFORT_WEIGHTS: dict[str, int] = {
    "trivial": 1,
    "small": 2,
    "medium": 4,
    "large": 8,
}
PRIORITY_RANK: dict[str, int] = {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
}
MAX_DESCRIPTION_LENGTH = 500
MAX_GOAL_LENGTH = 500
MAX_DEPTH_LIMIT = 20


@dataclass
class Task:
    """One node in a task dependency graph."""

    id: str
    description: str
    dependencies: list[str] = field(default_factory=list)
    priority: str = "medium"
    effort: str = "small"

    @property
    def effort_units(self) -> int:
        """Return the integer effort weight for this task."""
        return EFFORT_WEIGHTS[self.effort]

    @property
    def priority_rank(self) -> int:
        """Return the numeric rank where lower is more urgent."""
        return PRIORITY_RANK[self.priority]

    def as_dict(self) -> dict[str, Any]:
        """Return a defensive dictionary representation."""
        return {
            "id": self.id,
            "description": self.description,
            "dependencies": list(self.dependencies),
            "priority": self.priority,
            "effort": self.effort,
            "effort_units": self.effort_units,
        }


def validate_task_id(task_id: Any) -> str:
    """Validate a task identifier."""
    if not isinstance(task_id, str) or not TASK_ID_PATTERN.fullmatch(task_id):
        raise ValueError("task_id must match ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
    return task_id


def validate_description(description: Any) -> str:
    """Validate a non-empty bounded task description."""
    if not isinstance(description, str):
        raise ValueError("description must be a string")
    cleaned = description.strip()
    if not cleaned:
        raise ValueError("description must not be empty")
    if len(cleaned) > MAX_DESCRIPTION_LENGTH:
        raise ValueError(f"description must be at most {MAX_DESCRIPTION_LENGTH} characters")
    return cleaned


def validate_priority(priority: Any) -> str:
    """Validate a task priority label."""
    if priority not in PRIORITY_SET:
        raise ValueError(f"priority must be one of: {', '.join(VALID_PRIORITIES)}")
    return priority


def validate_effort(effort: Any) -> str:
    """Validate a task effort label."""
    if effort not in EFFORT_WEIGHTS:
        raise ValueError(f"effort must be one of: {', '.join(VALID_EFFORTS)}")
    return effort


def _validate_dependencies(dependencies: Any) -> list[str]:
    """Validate and deduplicate a dependency sequence preserving order."""
    if dependencies is None:
        return []
    if isinstance(dependencies, (str, bytes)) or not isinstance(dependencies, Sequence):
        raise ValueError("dependencies must be a list of task identifiers")
    cleaned: list[str] = []
    for dependency in dependencies:
        checked = validate_task_id(dependency)
        if checked not in cleaned:
            cleaned.append(checked)
    return cleaned
```

### TaskPlanner Graph Operations

```python
class TaskPlanner:
    """Directed acyclic task planner with deterministic ordering."""

    def __init__(self) -> None:
        self.tasks: dict[str, Task] = {}

    def add_task(
        self,
        task_id: str,
        description: str,
        dependencies: Sequence[str] | None = None,
        priority: str = "medium",
        effort: str = "small",
    ) -> Task:
        """Create and register a validated task."""
        checked_id = validate_task_id(task_id)
        if checked_id in self.tasks:
            raise ValueError(f"task already exists: {checked_id}")
        checked_description = validate_description(description)
        checked_dependencies = _validate_dependencies(dependencies)
        checked_priority = validate_priority(priority)
        checked_effort = validate_effort(effort)
        task = Task(
            id=checked_id,
            description=checked_description,
            dependencies=checked_dependencies,
            priority=checked_priority,
            effort=checked_effort,
        )
        self.tasks[checked_id] = task
        return task

    def _known_edges(self) -> tuple[dict[str, list[str]], dict[str, int]]:
        """Build dependency adjacency lists for known tasks."""
        dependents: dict[str, list[str]] = {task_id: [] for task_id in self.tasks}
        indegree: dict[str, int] = {}
        for task_id, task in self.tasks.items():
            known_deps = [dep for dep in task.dependencies if dep in self.tasks]
            indegree[task_id] = len(known_deps)
            for dep in known_deps:
                dependents[dep].append(task_id)
        for task_id in dependents:
            dependents[task_id].sort()
        return dependents, indegree

    def validate(self) -> list[str]:
        """Return missing-reference and cycle errors without mutating tasks."""
        errors: list[str] = []
        for task in self.tasks.values():
            for dependency in task.dependencies:
                if dependency not in self.tasks:
                    errors.append(
                        f"Task '{task.id}' depends on unknown task '{dependency}'"
                    )
        color: dict[str, int] = {task_id: 0 for task_id in self.tasks}
        stack: list[str] = []
        reported_cycles: set[frozenset[str]] = set()

        def visit(task_id: str) -> None:
            color[task_id] = 1
            stack.append(task_id)
            for dependency in self.tasks[task_id].dependencies:
                if dependency not in self.tasks:
                    continue
                if color[dependency] == 0:
                    visit(dependency)
                elif color[dependency] == 1:
                    start = stack.index(dependency)
                    cycle = stack[start:] + [dependency]
                    signature = frozenset(cycle)
                    if signature not in reported_cycles:
                        reported_cycles.add(signature)
                        errors.append(
                            "Circular dependency detected: " + " -> ".join(cycle)
                        )
            stack.pop()
            color[task_id] = 2

        for task_id in self.tasks:
            if color[task_id] == 0:
                visit(task_id)
        return errors

    def _require_valid(self, operation: str) -> None:
        """Raise ValueError when the graph fails validation."""
        errors = self.validate()
        if errors:
            raise ValueError(f"{operation} requires a valid graph: " + "; ".join(errors))

    def topological_sort(self) -> list[str]:
        """Return task identifiers in deterministic dependency order."""
        self._require_valid("topological_sort")
        dependents: dict[str, list[str]] = {task_id: [] for task_id in self.tasks}
        indegree: dict[str, int] = {task_id: 0 for task_id in self.tasks}
        for task_id, task in self.tasks.items():
            for dependency in task.dependencies:
                dependents[dependency].append(task_id)
                indegree[task_id] += 1
        ready = [task_id for task_id, degree in indegree.items() if degree == 0]
        heapq.heapify(ready)
        order: list[str] = []
        while ready:
            current = heapq.heappop(ready)
            order.append(current)
            for dependent in sorted(dependents[current]):
                indegree[dependent] -= 1
                if indegree[dependent] == 0:
                    heapq.heappush(ready, dependent)
        if len(order) != len(self.tasks):
            raise ValueError("topological_sort detected a cycle")
        return order

    def critical_path(self) -> list[str]:
        """Return the longest effort-weighted dependency chain."""
        order = self.topological_sort()
        best_weight: dict[str, int] = {}
        best_path: dict[str, tuple[str, ...]] = {}
        for task_id in order:
            task = self.tasks[task_id]
            predecessor_candidates: list[tuple[int, tuple[str, ...]]] = []
            for dependency in task.dependencies:
                predecessor_candidates.append(
                    (best_weight[dependency], best_path[dependency])
                )
            if predecessor_candidates:
                predecessor_candidates.sort(key=lambda item: (-item[0], item[1]))
                pred_weight, pred_path = predecessor_candidates[0]
            else:
                pred_weight, pred_path = 0, ()
            best_weight[task_id] = pred_weight + task.effort_units
            best_path[task_id] = pred_path + (task_id,)
        if not best_weight:
            return []
        candidates = sorted(
            best_weight,
            key=lambda task_id: (-best_weight[task_id], best_path[task_id]),
        )
        return list(best_path[candidates[0]])

    def _depths(self, order: Sequence[str]) -> dict[str, int]:
        """Compute dependency depth for each task using a topological pass."""
        depths: dict[str, int] = {}
        for task_id in order:
            dependencies = self.tasks[task_id].dependencies
            depths[task_id] = 1 + max((depths[dep] for dep in dependencies), default=0)
        return depths

    def plan(self, goal: Any, max_depth: int = 3) -> dict[str, Any]:
        """Validate and render the current task graph for a goal."""
        if not isinstance(goal, str) or not goal.strip():
            raise ValueError("goal must be a non-empty string")
        cleaned_goal = goal.strip()
        if len(cleaned_goal) > MAX_GOAL_LENGTH:
            raise ValueError(f"goal must be at most {MAX_GOAL_LENGTH} characters")
        if isinstance(max_depth, bool) or not isinstance(max_depth, int):
            raise ValueError("max_depth must be an integer")
        if not (1 <= max_depth <= MAX_DEPTH_LIMIT):
            raise ValueError(f"max_depth must be between 1 and {MAX_DEPTH_LIMIT}")

        errors = self.validate()
        if errors:
            return {
                "ok": False,
                "goal": cleaned_goal,
                "tasks": [],
                "order": [],
                "critical_path": [],
                "total_effort": "0 effort units across 0 tasks",
                "total_effort_units": 0,
                "errors": errors,
            }

        order = self.topological_sort()
        depths = self._depths(order)
        deepest = max(depths.values(), default=0)
        if deepest > max_depth:
            return {
                "ok": False,
                "goal": cleaned_goal,
                "tasks": [],
                "order": [],
                "critical_path": [],
                "total_effort": "0 effort units across 0 tasks",
                "total_effort_units": 0,
                "errors": [
                    f"Plan depth {deepest} exceeds max_depth {max_depth}"
                ],
            }

        critical = self.critical_path()
        critical_set = set(critical)
        dependents: dict[str, list[str]] = defaultdict(list)
        for task_id, task in self.tasks.items():
            for dependency in task.dependencies:
                dependents[dependency].append(task_id)
        records: list[dict[str, Any]] = []
        total_units = 0
        for task_id in order:
            task = self.tasks[task_id]
            total_units += task.effort_units
            records.append(
                {
                    "id": task.id,
                    "description": task.description,
                    "dependencies": list(task.dependencies),
                    "dependents": sorted(dependents[task_id]),
                    "priority": task.priority,
                    "effort": task.effort,
                    "effort_units": task.effort_units,
                    "depth": depths[task_id],
                    "on_critical_path": task_id in critical_set,
                }
            )
        return {
            "ok": True,
            "goal": cleaned_goal,
            "tasks": records,
            "order": list(order),
            "critical_path": list(critical),
            "total_effort": f"{total_units} effort units across {len(records)} tasks",
            "total_effort_units": total_units,
            "max_depth_used": deepest,
            "errors": [],
        }
```

## Tests

### Input

```yaml
goal: Build MAM parser
tasks:
  - id: t1
    description: Define requirements
    priority: critical
  - id: t2
    description: Implement parser
    dependencies: [t1]
```

### Expected

```yaml
ok: true
order: [t1, t2]
```

```python
def build_sample_planner() -> TaskPlanner:
    planner = TaskPlanner()
    planner.add_task("t1", "Define requirements", priority="critical", effort="small")
    planner.add_task("t2", "Design architecture", ["t1"], priority="high", effort="medium")
    planner.add_task("t3", "Implement parser", ["t2"], priority="high", effort="large")
    planner.add_task("t4", "Write tests", ["t2"], priority="medium", effort="small")
    planner.add_task("t5", "Deploy", ["t3", "t4"], priority="critical", effort="medium")
    return planner


def test_add_task_defaults_and_copies_dependencies() -> None:
    planner = TaskPlanner()
    deps = ["t0"]
    planner.add_task("t0", "Root")
    task = planner.add_task("t1", "  Child task  ", dependencies=deps)
    deps.append("mutated")
    assert task.id == "t1"
    assert task.description == "Child task"
    assert task.priority == "medium"
    assert task.effort == "small"
    assert task.dependencies == ["t0"]
    assert task.effort_units == 2
    assert task.as_dict()["dependencies"] == ["t0"]


def test_add_task_validation_errors() -> None:
    planner = TaskPlanner()
    planner.add_task("t1", "First")
    try:
        planner.add_task("t1", "Duplicate")
    except ValueError as exc:
        assert "already exists" in str(exc)
    else:
        raise AssertionError("duplicate task id must be rejected")
    bad_calls = (
        ("-bad", "desc", None, "medium", "small"),
        ("", "desc", None, "medium", "small"),
        ("t2", "   ", None, "medium", "small"),
        ("t2", "x" * 501, None, "medium", "small"),
        ("t2", "desc", None, "urgent", "small"),
        ("t2", "desc", None, "medium", "huge"),
        ("t2", "desc", "t1", "medium", "small"),
        ("t2", "desc", [123], "medium", "small"),
    )
    for task_id, description, deps, priority, effort in bad_calls:
        try:
            planner.add_task(task_id, description, deps, priority, effort)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid task must be rejected: {task_id!r}")


def test_validate_missing_dependencies_and_cycles() -> None:
    planner = TaskPlanner()
    planner.add_task("t1", "Step 1", dependencies=["missing"])
    errors = planner.validate()
    assert len(errors) == 1
    assert "unknown task" in errors[0]
    assert "missing" in errors[0]

    cyclic = TaskPlanner()
    cyclic.add_task("a", "A", ["c"])
    cyclic.add_task("b", "B", ["a"])
    cyclic.add_task("c", "C", ["b"])
    cycle_errors = cyclic.validate()
    assert any("Circular dependency detected" in error for error in cycle_errors)
    try:
        cyclic.topological_sort()
    except ValueError as exc:
        assert "requires a valid graph" in str(exc)
    else:
        raise AssertionError("cyclic graph must not sort")

    self_loop = TaskPlanner()
    self_loop.add_task("a", "A", ["a"])
    assert any("Circular dependency" in error for error in self_loop.validate())


def test_topological_sort_is_stable_and_respects_dependencies() -> None:
    planner = TaskPlanner()
    planner.add_task("z", "Root Z")
    planner.add_task("b", "Root B", dependencies=["z"])
    planner.add_task("a", "Root A")
    planner.add_task("c", "Join", dependencies=["b", "a"])
    order = planner.topological_sort()
    assert order == ["a", "z", "b", "c"]
    assert order.index("z") < order.index("b") < order.index("c")
    assert order.index("a") < order.index("c")
    assert TaskPlanner().topological_sort() == []


def test_critical_path_uses_weighted_effort_and_ties() -> None:
    planner = build_sample_planner()
    assert planner.critical_path() == ["t1", "t2", "t3", "t5"]
    tie = TaskPlanner()
    tie.add_task("a", "A", effort="small")
    tie.add_task("b", "B", effort="small")
    assert tie.critical_path() == ["a"]
    branching = TaskPlanner()
    branching.add_task("root", "Root", effort="trivial")
    branching.add_task("long", "Long", ["root"], effort="large")
    branching.add_task("short", "Short", ["root"], effort="small")
    branching.add_task("join", "Join", ["long", "short"], effort="trivial")
    assert branching.critical_path() == ["root", "long", "join"]


def test_plan_returns_ordered_records_and_totals() -> None:
    planner = build_sample_planner()
    result = planner.plan("Build MAM parser", max_depth=5)
    assert result["ok"] is True
    assert result["order"] == ["t1", "t2", "t3", "t4", "t5"]
    assert result["critical_path"] == ["t1", "t2", "t3", "t5"]
    assert result["total_effort_units"] == 2 + 4 + 8 + 2 + 4
    assert result["total_effort"] == "20 effort units across 5 tasks"
    assert result["max_depth_used"] == 4
    by_id = {task["id"]: task for task in result["tasks"]}
    assert by_id["t2"]["depth"] == 2
    assert by_id["t5"]["depth"] == 4
    assert by_id["t2"]["dependents"] == ["t3", "t4"]
    assert by_id["t5"]["on_critical_path"] is True
    assert by_id["t4"]["on_critical_path"] is False
    assert result["errors"] == []


def test_plan_invalid_graph_and_depth_limit() -> None:
    planner = TaskPlanner()
    planner.add_task("a", "A", ["b"])
    planner.add_task("b", "B", ["a"])
    invalid = planner.plan("Impossible goal")
    assert invalid["ok"] is False
    assert invalid["tasks"] == []
    assert invalid["errors"]

    shallow = build_sample_planner()
    too_deep = shallow.plan("Build parser", max_depth=3)
    assert too_deep["ok"] is False
    assert "exceeds max_depth 3" in too_deep["errors"][0]


def test_plan_argument_validation_and_empty_graph() -> None:
    planner = TaskPlanner()
    empty = planner.plan("Nothing to do")
    assert empty["ok"] is True
    assert empty["tasks"] == []
    assert empty["total_effort_units"] == 0
    assert planner.critical_path() == []
    for goal in ("", "   ", 42, "x" * 501):
        try:
            planner.plan(goal)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("invalid goal must be rejected")
    for depth in (0, 21, True, "3"):
        try:
            planner.plan("Goal", max_depth=depth)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("invalid max_depth must be rejected")


def test_plan_output_is_defensive_copy() -> None:
    planner = build_sample_planner()
    first = planner.plan("Build parser", max_depth=5)
    first["tasks"][0]["dependencies"].append("hacked")
    first["order"].clear()
    second = planner.plan("Build parser", max_depth=5)
    assert second["tasks"][0]["dependencies"] == []
    assert len(second["order"]) == 5
```

## Examples

### Decompose a Goal into an Ordered Plan

```python
planner = TaskPlanner()
planner.add_task("t1", "Define requirements", priority="critical", effort="small")
planner.add_task("t2", "Design architecture", ["t1"], priority="high", effort="medium")
planner.add_task("t3", "Implement parser", ["t2"], priority="high", effort="large")
planner.add_task("t4", "Write tests", ["t2"], priority="medium", effort="small")
planner.add_task("t5", "Deploy", ["t3", "t4"], priority="critical", effort="medium")

result = planner.plan("Build MAM parser", max_depth=5)
for task in result["tasks"]:
    marker = "*" if task["on_critical_path"] else " "
    print(f"{marker} depth={task['depth']} [{task['priority']}] {task['id']}: {task['description']}")
print(result["critical_path"])
print(result["total_effort"])
```

### Handle an Invalid Dependency Graph

```python
broken = TaskPlanner()
broken.add_task("a", "First", ["b"])
broken.add_task("b", "Second", ["a"])
print(broken.validate())
try:
    broken.topological_sort()
except ValueError as exc:
    print("rejected:", exc)
```

### Compute a Critical Path

```python
planner = TaskPlanner()
planner.add_task("root", "Root", effort="trivial")
planner.add_task("long", "Long", ["root"], effort="large")
planner.add_task("short", "Short", ["root"], effort="small")
planner.add_task("join", "Join", ["long", "short"], effort="trivial")
print(planner.topological_sort())
print(planner.critical_path())
```

## Conformance

- [ ] Frontmatter preserves id `task-planner`, name `Planner Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and the module uses only the standard library.
- [ ] Task identifiers, descriptions, priorities, efforts, and dependencies are validated.
- [ ] `validate` reports unknown references and circular dependencies without raising.
- [ ] `topological_sort` returns deterministic order and raises on invalid graphs.
- [ ] `critical_path` uses effort weights and deterministic lexicographic tie-breaking.
- [ ] `plan` enforces `max_depth` and returns ordered records with defensive copies.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Result | Remedy |
|---------|-------|--------|--------|
| Duplicate task | Identifier already registered | `ValueError` | Choose a unique id |
| Invalid identifier | Empty, leading dash, or over 64 characters | `ValueError` | Use letters, digits, dot, dash, underscore |
| Empty description | Blank or whitespace description | `ValueError` | Provide task text |
| Invalid priority | Value outside four priorities | `ValueError` | Use critical, high, medium, low |
| Invalid effort | Value outside four effort labels | `ValueError` | Use trivial, small, medium, large |
| Unknown dependency | Dependency id not registered | Validation error string | Add the task or fix the reference |
| Dependency cycle | Tasks reference each other | Validation error string; ordering raises | Remove at least one edge in the cycle |
| Depth exceeded | Longest chain deeper than `max_depth` | `ok: false` plan result | Increase max_depth up to 20 or flatten graph |
| Invalid goal | Blank or oversized goal | `ValueError` | Pass a concise non-empty goal |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create planner | `TaskPlanner()` |
| Add task | `planner.add_task(task_id, description, dependencies=None, priority="medium", effort="small")` |
| Validate graph | `planner.validate()` |
| Deterministic order | `planner.topological_sort()` |
| Weighted critical path | `planner.critical_path()` |
| Build plan | `planner.plan(goal, max_depth=3)` |
| Inspect constants | `VALID_PRIORITIES`, `VALID_EFFORTS`, `EFFORT_WEIGHTS`, `PRIORITY_RANK` |
| Inspect task model | `Task`, `task.as_dict()`, `task.effort_units` |

## Related Modules

- [Workflow Module](workflow.mam) executes DAG steps with conditions and retries on top of similar ordering rules.
- [Scenarios System](../../system.mam) composes this module into the scenario workflow.
- [Memory Module](memory.mam) can persist task snapshots under namespace keys.
- [BugHunter System](bug-hunter.mam) returns a planner stage that mirrors deterministic stage ordering.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- Kahn's algorithm and critical-path method for activity-on-node networks
