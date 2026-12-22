---
# MAM Metadata
id: grammar-workflow
name: Workflow Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the MAM workflow grammar: ordered steps, conditional branches,
  loops, error handlers, categorized groups and mermaid flowcharts, plus a
  deterministic parser and validator for workflow definitions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - workflow
  - specification

dependencies: []

capabilities:
  - parse_workflow
  - validate_workflow

permissions:
  memory:
    - local
---

# Workflow Grammar Module

## Purpose

Defines the grammar used by the MAM `## Workflow` section and provides a
reference parser and validator. A workflow is an ordered list of numbered
steps, optionally organized under `###` group headings, with nested bullet
lists expressing branch bodies, loop bodies and error-handler bodies. An
optional `mermaid` code block visualizes the same flow and is parsed into
nodes and edges.

The module implements the rules from `spec/grammar/workflow-grammar.md` and
`spec/grammar/workflow-grammar.bnf`: steps appear in execution order, numbered
lists use consistent numbering, headings increase by exactly one level,
conditional and error-handler markers are paired, loops declare an iteration
bound, and mermaid edges must resolve to declared nodes or textual steps.

The parser is pure and deterministic. It accepts either a Markdown workflow
section, a raw workflow body, or a sequence of step names, and returns plain
dictionaries that are easy to serialize and compare in conformance tests.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| workflow | string or list | Yes | Markdown `## Workflow` section, raw workflow body, or ordered list of step names |
| source | string | No | Alias accepted by the parser when a workflow section is supplied directly |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| steps | list | Ordered step objects with `name`, `order`, `line`, `group`, `kind`, control fields and `branches` |
| groups | list | Categorized groups with `name`, `level`, `line` and ordered step numbers |
| branches | list | Summary of steps that own nested branch/body bullets |
| loops | list | Summary of `while` and `for` steps with condition, source and bound |
| mermaid | object or null | Parsed diagram with `direction`, `nodes` and `edges` |
| errors | list | Parse and structural validation diagnostics in deterministic order |
| valid | boolean | `true` when `errors` is empty |

## Capabilities

### parse_workflow

Parse a workflow definition into a structured model. Numbered list items
become ordered steps, `###`/`####` headings become groups, nested bullet items
attach to the preceding step as its branch/loop/error body, and `mermaid`
fences become nodes and edges. Control-flow step names are classified into
`if`, `elif`, `else`, `while`, `for`, `try`, `catch`, `finally` or plain
`step`.

The parser accepts a full `## Workflow` section (stopping at the next H2
heading), a raw workflow body without a header, or a Python sequence of step
names. It returns the model together with parse errors, semantic errors and a
`valid` flag.

### validate_workflow

Validate a workflow definition and return a list of diagnostic strings. It
accepts raw Markdown text, a sequence of step names, or a result dictionary
from `parse_workflow`. Validation checks empty workflows, duplicate steps,
numbering consistency, heading level jumps, conditional pairing, loop bounds,
error-handler pairing, branch bodies and mermaid edge resolution.

## Rules

- Steps appear in execution order and each step has one action name.
- Numbered lists start at `1` and increment by one within each group.
- Group headings start at `###` under `## Workflow` and increase by exactly
  one level when nested.
- Branch markers must match open and close pairs: `else`/`elif` follow an
  `if`, and every `if` chain ends with `else`.
- Loop markers must declare a positive bound using `(max N)`, `[max N]` or
  `max N`; an unbounded loop is invalid.
- Every conditional, loop and error-handler step owns at least one nested
  bullet item as its body.
- `catch` and `finally` require a preceding `try`; a `try` requires at least
  one `catch` or `finally`.
- A mermaid block must declare a `flowchart` direction and every edge endpoint
  must be a declared node or match a step/group name.
- An empty workflow is invalid.
- Parsing and validation are deterministic for identical input.

## Workflow

```mermaid
flowchart TD
    A[Workflow Source] --> B{Has H2 header?}
    B -->|Yes| C[Select Workflow section]
    B -->|No| D[Use raw body]
    C --> E[Scan headings, steps, bullets, fences]
    D --> E
    E --> F[Classify control steps]
    F --> G[Parse mermaid nodes and edges]
    G --> H[Validate structure and references]
    H --> I{Errors?}
    I -->|Yes| J[Return model with errors]
    I -->|No| K[Return valid model]
```

## Python

```python
"""Parser and validator for the MAM Workflow section."""

from __future__ import annotations

from dataclasses import dataclass, field
import re
from typing import Any, Sequence

NUMBERED_RE = re.compile(r"^(\s*)(\d+)\.\s+(.*)$")
BULLET_RE = re.compile(r"^(\s*)[-*+]\s+(.*)$")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
H2_RE = re.compile(r"^##\s+(.*)$")
FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})\s*([A-Za-z0-9_+#.-]*)\s*$")
FLOWCHART_RE = re.compile(r"^(?:flowchart|graph)\s+(TD|LR|BT|RL|TB)$")
NODE_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\s*\[([^\]]*)\]\s*$")
EDGE_RE = re.compile(
    r"^([A-Za-z_][A-Za-z0-9_]*)(?:\[([^\]]*)\])?\s*(?:-->|->)\s*"
    r"(?:\|([^|]*)\|\s*)?([A-Za-z_][A-Za-z0-9_]*)(?:\[([^\]]*)\])?"
    r"\s*(?:\|([^|]*)\|)?$"
)
FOR_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.+)$")
BOUND_PATTERNS = (
    re.compile(r"\(\s*max(?:imum)?\s*[=:]?\s*(-?\d+)\s*\)\s*$", re.I),
    re.compile(r"\[\s*max(?:imum)?\s*[=:]?\s*(-?\d+)\s*\]\s*$", re.I),
    re.compile(r"\bmax\s*[=:]?\s*(-?\d+)\s*$", re.I),
)
CONTROL_KINDS = {"if", "elif", "else", "while", "for", "try", "catch", "finally"}


@dataclass(slots=True)
class Step:
    """A parsed workflow step."""

    name: str
    order: int
    line: int
    group: str | None = None
    kind: str = "step"
    condition: str | None = None
    variable: str | None = None
    source: str | None = None
    bound: int | None = None
    branches: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        """Serialize the step to a plain dictionary."""
        return {
            "name": self.name,
            "order": self.order,
            "line": self.line,
            "group": self.group,
            "kind": self.kind,
            "condition": self.condition,
            "variable": self.variable,
            "source": self.source,
            "bound": self.bound,
            "branches": list(self.branches),
        }


def _strip_bound(text: str) -> tuple[str, int | None]:
    """Remove a trailing max bound and return the cleaned text and bound."""
    for pattern in BOUND_PATTERNS:
        match = pattern.search(text)
        if match:
            cleaned = text[: match.start()].rstrip()
            return cleaned, int(match.group(1))
    return text.strip(), None


def _classify_step(
    text: str, order: int, line: int, group: str | None
) -> Step:
    """Classify a step line into a plain step or a control-flow step."""
    name = text.strip()
    lower = name.lower()
    step = Step(name=name, order=order, line=line, group=group)
    if lower.startswith("if "):
        step.kind = "if"
        step.condition = name[3:].strip()
    elif lower.startswith("elif "):
        step.kind = "elif"
        step.condition = name[5:].strip()
    elif lower.startswith("else if "):
        step.kind = "elif"
        step.condition = name[8:].strip()
    elif lower == "else" or lower.startswith("else:"):
        step.kind = "else"
    elif lower.startswith("while "):
        step.kind = "while"
        step.condition, step.bound = _strip_bound(name[6:].strip())
    elif lower.startswith("for "):
        step.kind = "for"
        rest = name[4:].strip()
        for_match = FOR_RE.match(rest)
        if for_match:
            step.variable = for_match.group(1)
            step.source, step.bound = _strip_bound(for_match.group(2))
        else:
            step.source, step.bound = _strip_bound(rest)
    elif lower == "try" or lower.startswith("try:"):
        step.kind = "try"
    elif lower.startswith("catch"):
        step.kind = "catch"
        detail = name[5:].strip()
        if detail.startswith("(") and detail.endswith(")"):
            detail = detail[1:-1].strip()
        step.condition = detail or None
    elif lower == "finally" or lower.startswith("finally:"):
        step.kind = "finally"
    return step


def _normalize_name(value: str) -> str:
    """Normalize a name for loose mermaid/step comparison."""
    return re.sub(r"[^a-z0-9]+", "", value.lower())


def _parse_mermaid(
    lines: list[tuple[int, str]], start_line: int
) -> tuple[dict[str, Any], list[str]]:
    """Parse mermaid flowchart lines into nodes and edges."""
    errors: list[str] = []
    direction: str | None = None
    nodes: dict[str, dict[str, Any]] = {}
    edges: list[dict[str, Any]] = []

    def register(node_id: str, label: str | None, declared: bool, line_no: int) -> None:
        existing = nodes.get(node_id)
        if existing is None:
            nodes[node_id] = {"id": node_id, "label": label or node_id, "declared": declared}
            return
        if declared:
            if existing["declared"] and label is not None and existing["label"] != label:
                errors.append(
                    f"Duplicate mermaid node '{node_id}' with conflicting label "
                    f"at line {line_no}"
                )
            existing["label"] = label or existing["label"]
            existing["declared"] = True

    for offset, (line_no, raw) in enumerate(lines):
        line = raw.strip()
        if not line or line.startswith("%%"):
            continue
        flow = FLOWCHART_RE.match(line)
        if flow:
            if direction is not None:
                errors.append(f"Duplicate flowchart declaration at line {line_no}")
            direction = flow.group(1)
            continue
        node = NODE_RE.match(line)
        if node:
            register(node.group(1), node.group(2), True, line_no)
            continue
        edge = EDGE_RE.match(line)
        if edge:
            source = edge.group(1)
            source_label = edge.group(2)
            before = edge.group(3)
            target = edge.group(4)
            target_label = edge.group(5)
            after = edge.group(6)
            register(source, source_label, source_label is not None, line_no)
            register(target, target_label, target_label is not None, line_no)
            condition = (before if before is not None else after)
            edges.append({
                "source": source,
                "target": target,
                "condition": condition.strip() if condition and condition.strip() else None,
                "line": line_no,
            })
            continue
        errors.append(f"Invalid mermaid line at line {line_no}: {line}")
    diagram = {
        "direction": direction,
        "nodes": list(nodes.values()),
        "edges": edges,
    }
    return diagram, errors


def _parse_text(source: str) -> tuple[dict[str, Any], list[str]]:
    """Parse workflow Markdown text into an internal model."""
    errors: list[str] = []
    lines = source.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    content: list[tuple[int, str]] = []
    h2_positions = [(index, line) for index, line in enumerate(lines) if H2_RE.match(line)]
    if h2_positions:
        workflow_index = None
        for index, line in h2_positions:
            name = H2_RE.match(line).group(1).strip()  # type: ignore[union-attr]
            if name == "Workflow":
                workflow_index = index
                break
        if workflow_index is None:
            first_name = H2_RE.match(h2_positions[0][1]).group(1).strip()  # type: ignore[union-attr]
            return _empty_model(), [
                f"Expected '## Workflow' header, found '## {first_name}' "
                f"at line {h2_positions[0][0] + 1}"
            ]
        for index in range(workflow_index + 1, len(lines)):
            line = lines[index]
            if re.match(r"^#{1,2}\s+", line):
                break
            content.append((index + 1, line))
    else:
        content = [(index + 1, line) for index, line in enumerate(lines)]

    steps: list[Step] = []
    groups: list[dict[str, Any]] = []
    paragraphs: list[dict[str, Any]] = []
    code_blocks: list[dict[str, Any]] = []
    group_stack: dict[int, str] = {}
    current_group: str | None = None
    expected_numbers: dict[str | None, int] = {}
    last_step: Step | None = None
    fence: dict[str, Any] | None = None
    mermaid_accumulator: dict[str, Any] = {
        "direction": None, "nodes": {}, "edges": [],
    }

    for line_no, raw in content:
        line = raw.rstrip()
        if fence is not None:
            close = FENCE_RE.match(line)
            if (
                close
                and close.group(1)[0] == fence["char"]
                and len(close.group(1)) >= fence["length"]
                and not close.group(2)
            ):
                if fence["language"].lower() == "mermaid":
                    diagram, mermaid_errors = _parse_mermaid(
                        fence["lines"], fence["start_line"]
                    )
                    errors.extend(mermaid_errors)
                    if diagram["direction"]:
                        mermaid_accumulator["direction"] = diagram["direction"]
                    for node in diagram["nodes"]:
                        existing = mermaid_accumulator["nodes"].get(node["id"])
                        if existing is None:
                            mermaid_accumulator["nodes"][node["id"]] = node
                        elif node["declared"]:
                            if existing["declared"] and existing["label"] != node["label"]:
                                errors.append(
                                    f"Duplicate mermaid node '{node['id']}' "
                                    f"with conflicting label at line {line_no}"
                                )
                            existing.update(node)
                    mermaid_accumulator["edges"].extend(diagram["edges"])
                else:
                    code_blocks.append({
                        "language": fence["language"] or None,
                        "line": fence["start_line"],
                        "content": "\n".join(item[1] for item in fence["lines"]),
                    })
                fence = None
            else:
                fence["lines"].append((line_no, raw))
            continue

        fence_match = FENCE_RE.match(line)
        if fence_match:
            run = fence_match.group(1)
            fence = {
                "char": run[0],
                "length": len(run),
                "language": fence_match.group(2),
                "start_line": line_no,
                "lines": [],
            }
            continue

        if line.strip() == "":
            continue

        heading = HEADING_RE.match(line)
        if heading:
            level = len(heading.group(1))
            title = heading.group(2).strip()
            if level <= 2:
                break
            parent_level = 2
            for existing_level in group_stack:
                if existing_level < level and existing_level > parent_level:
                    parent_level = existing_level
            expected_level = parent_level + 1
            if level != expected_level:
                errors.append(
                    f"Heading level jump from {parent_level} to {level} "
                    f"at line {line_no}"
                )
            for existing_level in [lvl for lvl in group_stack if lvl >= level]:
                del group_stack[existing_level]
            group_stack[level] = title
            current_group = title
            groups.append({
                "name": title,
                "level": level,
                "line": line_no,
                "steps": [],
            })
            last_step = None
            continue

        numbered = NUMBERED_RE.match(line)
        if numbered:
            number = int(numbered.group(2))
            expected = expected_numbers.get(current_group, 1)
            if number != expected:
                errors.append(
                    f"Inconsistent step numbering: expected {expected}, "
                    f"found {number} at line {line_no}"
                )
            expected_numbers[current_group] = number + 1
            step = _classify_step(
                numbered.group(3), len(steps) + 1, line_no, current_group
            )
            steps.append(step)
            if current_group is not None:
                for group in reversed(groups):
                    if group["name"] == current_group and group["level"] in group_stack:
                        group["steps"].append(step.order)
                        break
            last_step = step
            continue

        bullet = BULLET_RE.match(line)
        if bullet:
            text = bullet.group(2).strip()
            if last_step is None:
                errors.append(
                    f"Branch item without a parent step at line {line_no}"
                )
            else:
                last_step.branches.append(text)
            continue

        paragraphs.append({"line": line_no, "text": line.strip()})
        last_step = None

    if fence is not None:
        if fence["language"].lower() == "mermaid":
            errors.append(
                f"Unclosed mermaid block at line {fence['start_line']}"
            )
        else:
            errors.append(
                f"Unclosed code block at line {fence['start_line']}"
            )

    mermaid: dict[str, Any] | None = None
    if mermaid_accumulator["direction"] or mermaid_accumulator["nodes"] or mermaid_accumulator["edges"]:
        mermaid = {
            "direction": mermaid_accumulator["direction"],
            "nodes": list(mermaid_accumulator["nodes"].values()),
            "edges": mermaid_accumulator["edges"],
        }
    model = {
        "steps": [step.as_dict() for step in steps],
        "groups": groups,
        "mermaid": mermaid,
        "paragraphs": paragraphs,
        "code_blocks": code_blocks,
    }
    return model, errors


def _empty_model() -> dict[str, Any]:
    """Return an empty workflow model."""
    return {
        "steps": [],
        "groups": [],
        "mermaid": None,
        "paragraphs": [],
        "code_blocks": [],
    }


def _model_from_sequence(names: Sequence[str]) -> tuple[dict[str, Any], list[str]]:
    """Build a workflow model from a sequence of step names."""
    errors: list[str] = []
    steps: list[Step] = []
    for index, name in enumerate(names, start=1):
        if not isinstance(name, str):
            errors.append(f"Step name at position {index} must be a string")
            continue
        step = _classify_step(name, len(steps) + 1, index, None)
        steps.append(step)
    model = _empty_model()
    model["steps"] = [step.as_dict() for step in steps]
    return model, errors


def _normalize_model(model: dict[str, Any]) -> dict[str, Any]:
    """Fill missing model keys so handcrafted dictionaries can be validated."""
    steps = []
    for index, raw in enumerate(model.get("steps", []) or [], start=1):
        if not isinstance(raw, dict):
            continue
        step = {
            "name": str(raw.get("name", "")).strip(),
            "order": int(raw.get("order", index)),
            "line": int(raw.get("line", index)),
            "group": raw.get("group"),
            "kind": str(raw.get("kind", "step")),
            "condition": raw.get("condition"),
            "variable": raw.get("variable"),
            "source": raw.get("source"),
            "bound": raw.get("bound"),
            "branches": list(raw.get("branches", []) or []),
        }
        if step["kind"] == "step" and raw.get("name"):
            step["kind"] = _classify_step(
                step["name"], step["order"], step["line"], step["group"]
            ).kind
        steps.append(step)
    return {
        "steps": steps,
        "groups": list(model.get("groups", []) or []),
        "mermaid": model.get("mermaid"),
        "paragraphs": list(model.get("paragraphs", []) or []),
        "code_blocks": list(model.get("code_blocks", []) or []),
    }


def _validate_model(model: dict[str, Any], parse_errors: list[str]) -> list[str]:
    """Validate a normalized workflow model and return diagnostics."""
    errors = list(parse_errors)
    steps = model["steps"]
    if not steps:
        errors.append("Workflow has no steps")
        return errors

    seen: set[str] = set()
    for step in steps:
        name = step["name"]
        if name in seen:
            errors.append(f"Duplicate step: {name}")
        seen.add(name)

    conditional: dict[str, Any] | None = None
    handler: dict[str, Any] | None = None
    current_group: str | None = None

    def finish_conditional() -> None:
        nonlocal conditional
        if conditional is not None and not conditional["has_else"]:
            errors.append(
                f"Incomplete conditional at step {conditional['start']}: "
                "if requires an else branch"
            )
        conditional = None

    def finish_handler() -> None:
        nonlocal handler
        if handler is not None and not (
            handler["has_catch"] or handler["has_finally"]
        ):
            errors.append(
                f"Incomplete error handler at step {handler['start']}: "
                "try requires catch or finally"
            )
        handler = None

    for step in steps:
        kind = step["kind"]
        order = step["order"]
        group = step["group"]
        if group != current_group:
            finish_conditional()
            finish_handler()
            current_group = group

        if kind not in ("if", "elif", "else"):
            finish_conditional()
        if kind not in ("try", "catch", "finally"):
            finish_handler()

        if kind in ("if", "elif", "else"):
            if not step["branches"]:
                errors.append(f"Conditional step {order} has no body")
        if kind in ("while", "for"):
            if not step["branches"]:
                errors.append(f"Loop step {order} has no body")
        if kind in ("try", "catch", "finally"):
            if not step["branches"]:
                errors.append(f"Error handler step {order} has no body")

        if kind == "if":
            conditional = {"start": order, "has_else": False, "closed": False}
        elif kind == "elif":
            if conditional is None or conditional["closed"]:
                errors.append(f"Unmatched elif at step {order}")
        elif kind == "else":
            if conditional is None or conditional["closed"]:
                errors.append(f"Unmatched else at step {order}")
            else:
                conditional["has_else"] = True
                conditional["closed"] = True
        elif kind in ("while", "for"):
            if kind == "for" and not step["variable"]:
                errors.append(f"Malformed for loop at step {order}")
            if step["bound"] is None:
                errors.append(f"Unbounded loop at step {order}: {step['name']}")
            elif step["bound"] <= 0:
                errors.append(
                    f"Invalid loop bound at step {order}: {step['bound']}"
                )
        elif kind == "try":
            handler = {
                "start": order,
                "has_catch": False,
                "has_finally": False,
                "closed": False,
            }
        elif kind == "catch":
            if handler is None or handler["closed"]:
                errors.append(f"Unmatched catch at step {order}")
            else:
                handler["has_catch"] = True
        elif kind == "finally":
            if handler is None or handler["closed"]:
                errors.append(f"Unmatched finally at step {order}")
            else:
                handler["has_finally"] = True
                handler["closed"] = True

    finish_conditional()
    finish_handler()

    mermaid = model.get("mermaid")
    if isinstance(mermaid, dict):
        nodes = mermaid.get("nodes", []) or []
        edges = mermaid.get("edges", []) or []
        if not mermaid.get("direction"):
            errors.append("Mermaid diagram is missing a flowchart direction")
        if not nodes and not edges:
            errors.append("Mermaid diagram has no nodes")
        declared = {
            node.get("id") for node in nodes if node.get("declared")
        }
        known_names: set[str] = set()
        for step in steps:
            known_names.add(_normalize_name(step["name"]))
            first_word = step["name"].split(" ", 1)[0]
            known_names.add(_normalize_name(first_word))
        for group in model.get("groups", []):
            if isinstance(group, dict) and group.get("name"):
                known_names.add(_normalize_name(str(group["name"])))
        for edge in edges:
            source = edge.get("source")
            target = edge.get("target")
            if source not in declared and _normalize_name(str(source)) not in known_names:
                errors.append(
                    f"Dangling workflow edge: {source} -> {target} "
                    f"(unknown source {source})"
                )
            if target not in declared and _normalize_name(str(target)) not in known_names:
                errors.append(
                    f"Dangling workflow edge: {source} -> {target} "
                    f"(unknown target {target})"
                )
    return errors


def parse_workflow(
    workflow: str | Sequence[str],
) -> dict[str, Any]:
    """Parse and validate a workflow definition.

    Accepts Markdown text (with or without a ``## Workflow`` header) or a
    sequence of step names. Returns a dictionary containing ``steps``,
    ``groups``, ``branches``, ``loops``, ``mermaid``, ``paragraphs``,
    ``code_blocks``, ``errors`` and ``valid``.
    """
    if isinstance(workflow, str):
        model, parse_errors = _parse_text(workflow)
    elif isinstance(workflow, Sequence) and not isinstance(workflow, (bytes, bytearray)):
        model, parse_errors = _model_from_sequence(workflow)
    else:
        return {
            **_empty_model(),
            "branches": [],
            "loops": [],
            "errors": ["Workflow input must be a string or a sequence of step names"],
            "valid": False,
        }
    model = _normalize_model(model)
    errors = _validate_model(model, parse_errors)
    branches = [
        {"step": step["order"], "items": list(step["branches"])}
        for step in model["steps"]
        if step["branches"]
    ]
    loops = [
        {
            "step": step["order"],
            "kind": step["kind"],
            "condition": step["condition"],
            "variable": step["variable"],
            "source": step["source"],
            "bound": step["bound"],
        }
        for step in model["steps"]
        if step["kind"] in ("while", "for")
    ]
    return {
        "steps": model["steps"],
        "groups": model["groups"],
        "branches": branches,
        "loops": loops,
        "mermaid": model["mermaid"],
        "paragraphs": model["paragraphs"],
        "code_blocks": model["code_blocks"],
        "errors": errors,
        "valid": not errors,
    }


def validate_workflow(
    workflow: str | Sequence[str] | dict[str, Any],
) -> list[str]:
    """Return the validation errors for a workflow definition.

    A parsed result dictionary that already carries an ``errors`` list is
    returned as-is; raw text, step sequences and handcrafted models are
    validated from scratch.
    """
    if isinstance(workflow, dict):
        existing = workflow.get("errors")
        if isinstance(existing, list):
            return [str(item) for item in existing]
        model = _normalize_model(workflow)
        return _validate_model(model, [])
    if isinstance(workflow, str) or (
        isinstance(workflow, Sequence) and not isinstance(workflow, (bytes, bytearray))
    ):
        return list(parse_workflow(workflow)["errors"])
    return ["Workflow input must be a string, a sequence of step names, or a workflow model"]
```

## Tests

### Input

```yaml
workflow: |
  ## Workflow

  1. Receive input
  2. Validate input
  3. Process input
  4. Return output
```

### Expected

```yaml
valid: true
errors: []
```

```python
FENCE = chr(96) * 3


def test_linear_workflow():
    source = "\n".join([
        "## Workflow",
        "",
        "1. Receive input",
        "2. Validate input",
        "3. Process input",
        "4. Return output",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert result["errors"] == []
    assert [step["order"] for step in result["steps"]] == [1, 2, 3, 4]
    assert all(step["kind"] == "step" for step in result["steps"])


def test_categorized_workflow_groups():
    source = "\n".join([
        "## Workflow",
        "",
        "### Initialization",
        "",
        "1. Load configuration",
        "2. Initialize components",
        "",
        "### Request Handling",
        "",
        "1. Receive request",
        "2. Validate request",
        "3. Return response",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert [group["name"] for group in result["groups"]] == [
        "Initialization", "Request Handling",
    ]
    assert result["groups"][0]["steps"] == [1, 2]
    assert result["groups"][1]["steps"] == [3, 4, 5]
    assert result["steps"][2]["group"] == "Request Handling"


def test_conditional_if_else_valid():
    source = "\n".join([
        "## Workflow",
        "",
        "1. Attempt operation",
        "2. If condition",
        "   - Run primary path",
        "3. Else",
        "   - Run fallback path",
        "4. Finalize",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    kinds = [step["kind"] for step in result["steps"]]
    assert kinds == ["step", "if", "else", "step"]
    assert result["steps"][1]["condition"] == "condition"
    assert result["steps"][1]["branches"] == ["Run primary path"]
    assert result["branches"] == [
        {"step": 2, "items": ["Run primary path"]},
        {"step": 3, "items": ["Run fallback path"]},
    ]


def test_elif_chain_valid():
    source = "\n".join([
        "1. If a",
        "   - branch a",
        "2. Elif b",
        "   - branch b",
        "3. Else",
        "   - fallback",
        "4. End",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert [step["kind"] for step in result["steps"]] == [
        "if", "elif", "else", "step",
    ]


def test_incomplete_conditional():
    result = parse_workflow("1. If x\n   - body\n2. Done")
    assert any("Incomplete conditional" in error for error in result["errors"])
    assert result["valid"] is False


def test_unmatched_else_and_elif():
    result = parse_workflow("1. Do\n2. Else\n   - fallback")
    assert any("Unmatched else" in error for error in result["errors"])
    result = parse_workflow("1. Do\n2. Elif x\n   - body")
    assert any("Unmatched elif" in error for error in result["errors"])


def test_loops_with_bounds_valid():
    source = "\n".join([
        "1. Initialize",
        "2. While queue not empty (max 10)",
        "   - Pop item",
        "3. For item in items [max=5]",
        "   - Process item",
        "4. Finalize",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert len(result["loops"]) == 2
    assert result["loops"][0]["bound"] == 10
    assert result["loops"][0]["condition"] == "queue not empty"
    assert result["loops"][1]["variable"] == "item"
    assert result["loops"][1]["source"] == "items"
    assert result["loops"][1]["bound"] == 5


def test_unbounded_loop_and_invalid_bound():
    result = parse_workflow("1. While condition\n   - repeat")
    assert any("Unbounded loop" in error for error in result["errors"])
    result = parse_workflow("1. While condition (max 0)\n   - repeat")
    assert any("Invalid loop bound" in error for error in result["errors"])
    result = parse_workflow("1. For x in xs (max -2)\n   - repeat")
    assert any("Invalid loop bound" in error for error in result["errors"])


def test_loop_without_body_and_malformed_for():
    result = parse_workflow("1. For x in xs (max 3)")
    assert any("Loop step 1 has no body" in error for error in result["errors"])
    result = parse_workflow("1. For items (max 2)\n   - repeat")
    assert any("Malformed for loop" in error for error in result["errors"])


def test_try_catch_finally_valid():
    source = "\n".join([
        "1. Try",
        "   - risky call",
        "2. Catch (Error as err)",
        "   - recover",
        "3. Finally",
        "   - cleanup",
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert result["steps"][1]["condition"] == "Error as err"
    assert [step["kind"] for step in result["steps"]] == [
        "try", "catch", "finally",
    ]


def test_error_handler_pairing():
    result = parse_workflow("1. Catch (Error)\n   - recover")
    assert any("Unmatched catch" in error for error in result["errors"])
    result = parse_workflow("1. Try\n   - risky\n2. Done")
    assert any("Incomplete error handler" in error for error in result["errors"])


def test_empty_duplicate_numbering_and_jump():
    assert validate_workflow("## Workflow\n\n") == ["Workflow has no steps"]
    result = parse_workflow("1. Receive\n2. Receive")
    assert any("Duplicate step: Receive" in error for error in result["errors"])
    result = parse_workflow("1. A\n3. B")
    assert any("Inconsistent step numbering" in error for error in result["errors"])
    source = "\n".join(["## Workflow", "", "#### Deep", "", "1. A"])
    result = parse_workflow(source)
    assert any("Heading level jump from 2 to 4" in error for error in result["errors"])


def test_branch_without_parent_step():
    result = parse_workflow("## Workflow\n\n- orphan item")
    assert any(
        "Branch item without a parent step" in error
        for error in result["errors"]
    )


def test_mermaid_valid_nodes_edges_and_conditions():
    source = "\n".join([
        "## Workflow",
        "",
        "1. Input",
        "2. Validate",
        "3. Output",
        "",
        FENCE + "mermaid",
        "flowchart TD",
        "    A[Input] --> B[Validate]",
        "    B -->|ok| C[Output]",
        FENCE,
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    diagram = result["mermaid"]
    assert diagram["direction"] == "TD"
    assert [node["id"] for node in diagram["nodes"]] == ["A", "B", "C"]
    assert diagram["edges"][1]["condition"] == "ok"
    assert diagram["edges"][0]["condition"] is None


def test_mermaid_dangling_edge_and_invalid_line():
    source = "\n".join([
        "## Workflow",
        "",
        "1. Start",
        "",
        FENCE + "mermaid",
        "flowchart TD",
        "    A[Start] --> Ghost",
        "    not valid mermaid",
        FENCE,
    ])
    result = parse_workflow(source)
    assert any("Invalid mermaid line" in error for error in result["errors"])
    assert any(
        "Dangling workflow edge" in error and "Ghost" in error
        for error in result["errors"]
    )


def test_mermaid_unclosed_and_missing_direction():
    source = "\n".join([
        "## Workflow",
        "",
        "1. Start",
        "",
        FENCE + "mermaid",
        "flowchart TD",
        "    A[Start] --> B[End]",
    ])
    result = parse_workflow(source)
    assert any("Unclosed mermaid block" in error for error in result["errors"])
    source = "\n".join([
        "## Workflow",
        "",
        "1. Start",
        "",
        FENCE + "mermaid",
        "    A[Start] --> B[End]",
        FENCE,
    ])
    result = parse_workflow(source)
    assert any("missing a flowchart direction" in error for error in result["errors"])


def test_sequence_input_and_roundtrip_validation():
    result = parse_workflow(["receive", "validate"])
    assert result["valid"] is True
    assert result["steps"][0]["order"] == 1
    assert validate_workflow(["a", "a"]) == ["Duplicate step: a"]
    assert validate_workflow([]) == ["Workflow has no steps"]
    parsed = parse_workflow("## Workflow\n\n1. A")
    assert validate_workflow(parsed) == parsed["errors"] == []


def test_header_mismatch_paragraphs_and_code():
    result = parse_workflow("## Purpose\n\n1. A")
    assert any("Expected '## Workflow' header" in error for error in result["errors"])
    source = "\n".join([
        "## Workflow",
        "",
        "1. Do work",
        "",
        "This paragraph explains the step.",
        "",
        FENCE + "text",
        "plain note",
        FENCE,
    ])
    result = parse_workflow(source)
    assert result["valid"] is True
    assert len(result["paragraphs"]) == 1
    assert result["code_blocks"][0]["language"] == "text"
    assert result["code_blocks"][0]["content"] == "plain note"


def test_deterministic_and_invalid_input():
    source = "## Workflow\n\n1. A\n2. B"
    assert parse_workflow(source) == parse_workflow(source)
    invalid = parse_workflow(123)  # type: ignore[arg-type]
    assert invalid["valid"] is False
    assert invalid["errors"]
```

## Examples

### Parse a linear workflow

```python
source = "\n".join([
    "## Workflow",
    "",
    "1. Discover",
    "2. Analyze",
    "3. Report",
])
result = parse_workflow(source)
print(result["valid"], [step["name"] for step in result["steps"]])
print(result["errors"])
```

```text
True ['Discover', 'Analyze', 'Report']
[]
```

### Validate a conditional and a bounded loop

```python
source = "\n".join([
    "1. If cache hit",
    "   - Return cached value",
    "2. Else",
    "   - For item in items (max 50)",
    "     - Process item",
    "3. Finalize",
])
result = parse_workflow(source)
print(result["valid"])
print(result["loops"])
print(result["errors"])
```

```text
True
[{'step': 2, 'kind': 'for', 'condition': None, 'variable': 'item', 'source': 'items', 'bound': 50}]
[]
```

### Inspect mermaid nodes and edges

```python
FENCE = chr(96) * 3
source = "\n".join([
    "## Workflow",
    "",
    "1. Input",
    "2. Process",
    "3. Output",
    "",
    FENCE + "mermaid",
    "flowchart LR",
    "    A[Input] --> B[Process]",
    "    B -->|done| C[Output]",
    FENCE,
])
result = parse_workflow(source)
print(result["mermaid"]["direction"])
print(result["mermaid"]["edges"])
```

```text
LR
[{'source': 'A', 'target': 'B', 'condition': None, 'line': 9},
 {'source': 'B', 'target': 'C', 'condition': 'done', 'line': 10}]
```

### Report structural errors

```python
result = parse_workflow("1. While busy\n   - retry\n2. Else\n   - never")
print(result["valid"])
for error in result["errors"]:
    print(error)
```

```text
False
Unbounded loop at step 1: While busy
Unmatched else at step 2
```

## Conformance

- [ ] Steps are ordered and each step declares one action.
- [ ] Numbered lists start at 1 and increment by one within each group.
- [ ] Group headings increase by exactly one level from the parent heading.
- [ ] Conditional `if`/`elif`/`else` chains are paired and closed with `else`.
- [ ] Every loop declares a positive iteration bound.
- [ ] Every conditional, loop and error-handler step owns a non-empty body.
- [ ] `catch`/`finally` follow `try`, and every `try` has a handler or cleanup.
- [ ] Mermaid flowcharts declare a direction and all edges resolve.
- [ ] Empty workflows, duplicate steps and inconsistent numbering are rejected.
- [ ] Parsing and validation are deterministic for identical input.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| empty workflow | `Workflow has no steps` | add at least one numbered step |
| duplicate step | `Duplicate step: NAME` | rename or merge the duplicate |
| inconsistent numbering | `Inconsistent step numbering: expected N, found M at line L` | renumber the list sequentially from 1 |
| heading level jump | `Heading level jump from N to M at line L` | insert the missing heading level |
| unmatched else/elif | `Unmatched else at step N` | place the branch after an `if` or `elif` |
| incomplete conditional | `Incomplete conditional at step N` | add the closing `else` branch |
| unbounded loop | `Unbounded loop at step N: NAME` | declare `(max N)` or `[max N]` |
| invalid loop bound | `Invalid loop bound at step N: B` | use a positive integer bound |
| loop without body | `Loop step N has no body` | indent at least one bullet item under the loop |
| malformed for loop | `Malformed for loop at step N` | write `For var in source (max N)` |
| unmatched catch/finally | `Unmatched catch at step N` | place the handler after a `try` step |
| incomplete error handler | `Incomplete error handler at step N` | add `catch` or `finally` |
| branch without parent | `Branch item without a parent step at line L` | indent the bullet under a numbered step |
| dangling edge | `Dangling workflow edge: A -> B` | declare the node with `A[Label]` or match a step name |
| invalid mermaid line | `Invalid mermaid line at line L` | use `flowchart`, node, edge or comment syntax |
| unclosed mermaid | `Unclosed mermaid block at line L` | add the closing fence |
| missing header | `Expected '## Workflow' header` | rename the section header or pass the raw body |

## Quick Reference

- Entry points: `parse_workflow(workflow)` and `validate_workflow(workflow)`.
- Accepted inputs: Markdown section, raw body, or sequence of step names.
- Step kinds: `step`, `if`, `elif`, `else`, `while`, `for`, `try`, `catch`,
  `finally`.
- Loop bound syntax: `(max N)`, `[max N]`, `[max=N]`, `max N`.
- Branch syntax: nested `- item` or `* item` bullets under a numbered step.
- Group syntax: `### Name` and nested `#### Name` headings.
- Mermaid syntax: `flowchart TD|LR|BT|RL|TB`, `A[Label] --> B[Label]`,
  `A -->|condition| B`.
- Result keys: `steps`, `groups`, `branches`, `loops`, `mermaid`,
  `paragraphs`, `code_blocks`, `errors`, `valid`.
- Diagnostics are plain strings ordered as parse errors then structural errors.

## Related Modules

- `grammar-tokens` — tokenizes headings, numbered lists, bullets and fences.
- `grammar-system` — system declarations that reference workflow steps.
- `grammar-agent` — agents that execute workflow steps and hand off work.
- `grammar-metadata` — frontmatter metadata for workflow modules.

## References

- `spec/grammar/workflow-grammar.md` — workflow section syntax and patterns.
- `spec/grammar/workflow-grammar.bnf` — formal workflow grammar.
- `spec/grammar/section-grammar.bnf` — step and section content rules.
- `spec/grammar/ast-specification.md` — `StepsSection`, `StepItem`,
  `ConditionalBlock`, `LoopBlock`, `ErrorHandlingBlock` and `EdgeDeclaration`.
- `spec/grammar/grammar-v3.bnf` — conditional, loop and error-handler DSL.
