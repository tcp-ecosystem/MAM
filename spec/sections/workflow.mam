---
# MAM Metadata
id: section-workflow
name: Workflow Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Workflow section of the MAM source format. The section defines
  the process flow of a module and specifies how inputs are processed into
  outputs.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - workflow

dependencies:
  - name: mam-spec
    version: "1.0.0"

capabilities:
  - validate
  - extract
  - document

permissions:
  filesystem:
    - read
---

# Workflow Section

## Purpose

Defines the Workflow section of the MAM specification. A module uses this
section to describe how work progresses from inputs to outputs: sequential
steps, categorized phase groups, conditional branches, retry and recovery
paths, and optional Mermaid diagrams that visualize the process. The section
supports ordered lists, heading groups, nested branch bullets or lettered
sub-steps, plain bullet steps, and fenced Mermaid blocks.

The reference implementation extracts steps with group and line metadata,
infers schema step types and error policies from wording, validates sequential
numbering, completeness, error handling, testability, documentation quality,
and duplicate steps, then normalizes and renders deterministic documentation,
including a linear Mermaid flowchart generated from the main step sequence.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Workflow section |
| steps | list | No | Step records or strings supplied directly to validators |
| required_steps | list | No | Step names that must appear in the workflow text or branches |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| steps | tuple | Parsed Step records with group, branches, type, and error policy |
| diagrams | tuple | Raw Mermaid diagram sources extracted from the Workflow section |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when the report contains no error-severity diagnostic |
| normalized | list | Renumbered canonical steps with normalized spacing and metadata |
| markdown | string | Deterministic Markdown process documentation with groups and branches |

## Capabilities

### extract

Extracts numbered steps, heading groups, nested branch bullets, lettered
sub-steps, plain bullet steps, and fenced Mermaid diagrams from the Workflow
section while preserving source line numbers.

### validate

Validates non-empty workflows, minimum step description length, per-group
sequential numbering, schema step types and error policies, duplicate steps,
step counts, error handling, testability, and documentation quality.

### normalize

Normalizes whitespace, infers canonical step types and error policies, and
renumbers each heading group consecutively starting at one.

### document

Renders deterministic Markdown with group headings, numbered steps, and
indented branch bullets, and generates a linear Mermaid flowchart from steps.

## Rules

- Number steps in process order starting at one within each heading group.
- Cover all essential operations; keep workflows focused and maintainable.
- Use clear, descriptive action phrases of at least five characters.
- Include explicit validation or verification steps where outcomes are checked.
- Handle errors with branches or steps that describe retry, rollback, or recovery.
- Use heading groups such as Initialization, Request Handling, or Shutdown for long flows.
- Nest branch bullets beneath the step they qualify; lettered sub-steps are also accepted.
- Keep Mermaid diagrams consistent with the numbered workflow rather than contradictory.
- Make workflows observable and configurable through explicit logging and configuration steps.
- Include timeouts for long-running operations and cleanup or rollback steps for critical work.
- Review normal workflows of roughly 5 to 20 steps; split or group larger flows.
- Do not duplicate identical step descriptions within the same group.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Workflow Body]
    B --> C[Parse Groups Steps and Branches]
    C --> D[Capture Mermaid Diagrams]
    D --> E[Infer Step Types and Error Policies]
    E --> F[Validate Ordering Coverage and Advisories]
    F --> G{Errors Found}
    G -->|Yes| H[Emit Diagnostics]
    G -->|No| I[Normalize and Renumber Steps]
    H --> I
    I --> J[Render Markdown and Flowchart]
```

## Python

The reference implementation uses two contiguous standard-library blocks:
models, parsing, and extraction first, validation, normalization, and rendering
second.

```python
"""Workflow section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import re
from dataclasses import dataclass, replace
SECTION_HEADING = re.compile(r"^##\s+Workflow\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
H3 = re.compile(r"^###\s+(.+?)\s*$")
ORDERED = re.compile(r"^(?P<indent>\s*)(?P<num>\d+)[.)]\s+(?P<text>.+?)\s*$")
BRANCH = re.compile(r"^\s+(?:[-*+]|[a-z][.)])\s+(?P<text>.+?)\s*$")
BULLET = re.compile(r"^(?P<indent>\s*)[-*+]\s+(?P<text>.+?)\s*$")
FENCE = re.compile(r"^\s*```(\w*)")
STEP_TYPES = ("action", "condition", "parallel", "loop", "sub-workflow", "wait", "notification", "transform", "validate", "compensate")
ON_ERROR = ("fail", "skip", "retry", "compensate", "abort")
TYPE_HINTS = (
    ("condition", ("if ", "else", "when ", "whether", "branch", "decide", "?")),
    ("loop", ("loop", "while ", "repeat", "for each", "iterate")),
    ("parallel", ("parallel", "concurrently", "fork", "spawn")),
    ("wait", ("wait", "delay", "sleep", "pause", "debounce")),
    ("notification", ("notify", "alert", "email", "send message", "webhook")),
    ("compensate", ("rollback", "compensate", "cleanup", "revert", "undo")),
    ("sub-workflow", ("sub-workflow", "call workflow", "run workflow", "delegate")),
    ("validate", ("validate", "check", "verify", "confirm", "test")),
    ("transform", ("transform", "parse", "format", "normalize", "enrich", "convert", "merge", "aggregate", "serialize", "deserialize")),
)
@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str
    severity: str
    message: str
    line: int = 0
@dataclass(frozen=True)
class Step:
    """A workflow step with group, branch, type, and error-policy metadata."""
    text: str
    number: int | None = None
    group: str = ""
    branches: tuple[str, ...] = ()
    step_type: str = "action"
    on_error: str = "fail"
    line: int = 0
@dataclass(frozen=True)
class WorkflowReport:
    """Aggregate result for a Workflow section analysis."""
    steps: tuple[Step, ...]
    diagrams: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    @property
    def valid(self) -> bool:
        return not any(d.severity == "error" for d in self.diagnostics)
def infer_step_type(text: str) -> str:
    """Infer the schema step type from a step description."""
    lowered = text.strip().lower()
    if lowered.endswith("?"):
        return "condition"
    for step_type, hints in TYPE_HINTS:
        if any(hint in lowered for hint in hints):
            return step_type
    return "action"
def infer_on_error(branches: tuple[str, ...]) -> str:
    """Infer a step error policy from branch wording."""
    joined = " ".join(branches).lower()
    for policy, hints in (
        ("retry", ("retry", "backoff", "again")),
        ("compensate", ("rollback", "compensate", "revert", "cleanup")),
        ("skip", ("skip", "ignore", "continue")),
        ("abort", ("abort", "cancel", "stop")),
    ):
        if any(hint in joined for hint in hints):
            return policy
    return "fail"
def parse_step(text: str, number: int | None = None, group: str = "",
               branches: tuple[str, ...] = (), line: int = 0) -> Step:
    """Parse a step statement and infer type and error policy."""
    cleaned = re.sub(r"\s+", " ", text.strip())
    step_type = infer_step_type(cleaned)
    return Step(cleaned, number, group, tuple(b.strip() for b in branches if b.strip()),
                step_type, infer_on_error(branches), line)
def _extract_body(content: str) -> tuple[list[tuple[int, str]], list[str]]:
    pattern = re.compile(r"^##\s+Workflow\s*$", re.I)
    lines: list[tuple[int, str]] = []
    diagrams: list[str] = []
    inside, in_fence, fence_lang, current = False, False, "", []
    for lineno, line in enumerate(content.splitlines(), start=1):
        if ANY_H2.match(line):
            if inside:
                break
            inside = bool(pattern.match(line))
            continue
        if not inside:
            continue
        fence = FENCE.match(line)
        if fence:
            if not in_fence:
                in_fence, fence_lang, current = True, fence.group(1).lower(), []
            else:
                if fence_lang == "mermaid":
                    diagrams.append("\n".join(current))
                in_fence, fence_lang, current = False, "", []
            continue
        if in_fence:
            current.append(line)
            continue
        lines.append((lineno, line))
    return lines, diagrams
def parse_workflow_content(content: str) -> tuple[list[Step], list[str]]:
    """Parse Workflow section text into ordered steps and Mermaid diagrams."""
    numbered, diagrams = _extract_body(content)
    steps: list[Step] = []
    group = ""
    current_index = -1
    step_indent = 0
    for lineno, line in numbered:
        stripped = line.strip()
        if not stripped:
            continue
        h3 = H3.match(line)
        if h3:
            group = h3.group(1).strip()
            current_index = -1
            continue
        ordered = ORDERED.match(line)
        if ordered:
            indent = len(ordered.group("indent").expandtabs(2))
            if indent <= step_indent or current_index < 0 or indent == 0:
                steps.append(parse_step(ordered.group("text"), int(ordered.group("num")), group, (), lineno))
                current_index = len(steps) - 1
                step_indent = indent
            else:
                step = steps[current_index]
                steps[current_index] = replace(step, branches=step.branches + (ordered.group("text").strip(),))
            continue
        branch = BRANCH.match(line)
        if branch and current_index >= 0 and len(line) - len(line.lstrip()) > step_indent:
            step = steps[current_index]
            steps[current_index] = replace(step, branches=step.branches + (branch.group("text").strip(),))
            continue
        bullet = BULLET.match(line)
        if bullet:
            indent = len(bullet.group("indent").expandtabs(2))
            if current_index >= 0 and indent > step_indent:
                step = steps[current_index]
                steps[current_index] = replace(step, branches=step.branches + (bullet.group("text").strip(),))
            else:
                steps.append(parse_step(bullet.group("text"), None, group, (), lineno))
                current_index = len(steps) - 1
                step_indent = indent
    final: list[Step] = []
    for step in steps:
        step_type = infer_step_type(step.text)
        final.append(replace(step, step_type=step_type, on_error=infer_on_error(step.branches)))
    return final, diagrams
def extract_workflow(content: str) -> list[Step]:
    """Extract workflow steps from the Workflow section of a module."""
    steps, _ = parse_workflow_content(content)
    return steps
def extract_diagrams(content: str) -> list[str]:
    """Extract Mermaid diagram sources found inside the Workflow section."""
    _, diagrams = parse_workflow_content(content)
    return diagrams
```

```python
def _coerce_steps(steps: list[Step] | list[str]) -> list[Step]:
    if not steps:
        return []
    if isinstance(steps[0], Step):
        return list(steps)  # type: ignore[arg-type]
    result = []
    for item in steps:
        text = str(item)
        match = re.match(r"^\s*(\d+)[.)]\s+(.+)$", text)
        result.append(parse_step(match.group(2), int(match.group(1))) if match else parse_step(text))
    return result
def validate_sequential(steps: list[Step] | list[str]) -> bool:
    """Return True when numbered steps restart at 1 and increase by one per group."""
    expected: dict[str, int] = {}
    for step in _coerce_steps(steps):
        if step.number is None:
            continue
        key = step.group
        want = expected.get(key, 1)
        if step.number != want:
            return False
        expected[key] = want + 1
    return True
def validate_completeness(steps: list[Step] | list[str], required_steps: list[str]) -> list[str]:
    """Return required step names not covered by any step text or branch."""
    combined = " ".join(
        " ".join((step.text, *step.branches)) for step in _coerce_steps(steps)
    ).lower()
    return [f"Missing step: {required}" for required in required_steps if required.lower() not in combined]
def validate_error_handling(steps: list[Step] | list[str]) -> bool:
    """Return True when a step or branch describes an error or recovery path."""
    combined = " ".join(
        " ".join((step.text, *step.branches)) for step in _coerce_steps(steps)
    ).lower()
    keywords = ("error", "exception", "fail", "timeout", "retry", "fallback", "rollback", "compensate", "abort", "recover")
    return any(keyword in combined for keyword in keywords)
def validate_documentation(steps: list[Step] | list[str]) -> bool:
    """Return True when every step has a substantive description."""
    items = _coerce_steps(steps)
    return bool(items) and all(len(step.text.strip()) >= 5 for step in items)
def validate_testable(steps: list[Step] | list[str]) -> bool:
    """Return True when at least one step describes a check or verification."""
    combined = " ".join(" ".join((step.text, *step.branches)) for step in _coerce_steps(steps)).lower()
    keywords = ("validate", "check", "verify", "test", "confirm", "assert", "measure")
    return any(keyword in combined for keyword in keywords)
def validate_workflow(steps: list[Step] | list[str]) -> list[Diagnostic]:
    """Validate structure, ordering, coverage, duplicates, and advisories."""
    items = _coerce_steps(steps)
    diagnostics: list[Diagnostic] = []
    if not items:
        return [Diagnostic("E_EMPTY", "error", "Workflow has no steps")]
    seen_lines: dict[tuple[str, str], int] = {}
    for index, step in enumerate(items, start=1):
        label = f"step {step.number}" if step.number is not None else f"position {index}"
        if not step.text:
            diagnostics.append(Diagnostic("E_EMPTY_STEP", "error", f"Empty step at {label}", step.line))
        if len(step.text) < 5:
            diagnostics.append(Diagnostic("E_TOO_SHORT", "error", f"Step too short at {label}: {step.text}", step.line))
        if step.step_type not in STEP_TYPES:
            diagnostics.append(Diagnostic("E_TYPE", "error", f"Unknown step type: {step.step_type}", step.line))
        if step.on_error not in ON_ERROR:
            diagnostics.append(Diagnostic("E_ON_ERROR", "error", f"Unknown error policy: {step.on_error}", step.line))
        key = (step.group.lower(), step.text.lower())
        if key in seen_lines:
            diagnostics.append(Diagnostic("W_DUPLICATE", "warning", f"Duplicate step at {label}", step.line))
        seen_lines.setdefault(key, index)
    if not validate_sequential(items):
        diagnostics.append(Diagnostic("E_SEQUENCE", "error", "Steps are not consecutively numbered within their group"))
    if not validate_documentation(items):
        diagnostics.append(Diagnostic("W_DOCUMENTATION", "warning", "Some steps are too terse to document intent"))
    if not validate_testable(items):
        diagnostics.append(Diagnostic("W_TESTABLE", "warning", "Workflow has no validation or verification step"))
    if not validate_error_handling(items):
        diagnostics.append(Diagnostic("W_ERROR_HANDLING", "warning", "Workflow has no explicit error or recovery path"))
    if len(items) == 1:
        diagnostics.append(Diagnostic("W_FEW_STEPS", "warning", "Workflow contains only one step"))
    if len(items) > 20:
        diagnostics.append(Diagnostic("W_MANY_STEPS", "warning", "Workflow exceeds 20 steps; consider grouping or decomposition"))
    return diagnostics
def normalize_workflow(steps: list[Step] | list[str]) -> list[Step]:
    """Normalize text, branches, inferred metadata, and per-group numbering."""
    normalized: list[Step] = []
    counters: dict[str, int] = {}
    for step in _coerce_steps(steps):
        key = step.group
        counters[key] = counters.get(key, 0) + 1
        branches = tuple(re.sub(r"\s+", " ", b.strip()) for b in step.branches if b.strip())
        normalized.append(replace(
            step,
            text=re.sub(r"\s+", " ", step.text.strip()),
            number=counters[key],
            branches=branches,
            step_type=step.step_type if step.step_type in STEP_TYPES else infer_step_type(step.text),
            on_error=step.on_error if step.on_error in ON_ERROR else infer_on_error(branches),
        ))
    return normalized
def document_workflow(steps: list[Step] | list[str]) -> str:
    """Render deterministic Markdown with optional grouping and branch bullets."""
    items = _coerce_steps(steps)
    lines = ["# Workflow", ""]
    if not items:
        return "\n".join(lines + ["_No workflow steps declared._", ""])
    current_group = None
    counters: dict[str, int] = {}
    for step in items:
        group = step.group or ""
        if group != current_group:
            if group:
                lines.extend([f"### {group}", ""])
            current_group = group
        counters[group] = counters.get(group, 0) + 1
        number = step.number if step.number is not None else counters[group]
        lines.append(f"{number}. {step.text}")
        for branch in step.branches:
            lines.append(f"   - {branch}")
    return "\n".join(lines) + "\n"
def to_mermaid(steps: list[Step] | list[str]) -> str:
    """Generate a linear Mermaid flowchart for the main step sequence."""
    items = _coerce_steps(steps)
    lines = ["flowchart TD"]
    ids = [f"S{i}" for i in range(1, len(items) + 1)]
    for node_id, step in zip(ids, items):
        label = step.text.replace('"', "'")
        lines.append(f'    {node_id}["{label}"]')
    for first, second in zip(ids, ids[1:]):
        lines.append(f"    {first} --> {second}")
    return "\n".join(lines)
def analyze_workflow(content: str) -> WorkflowReport:
    """Extract and validate the Workflow section of a module."""
    steps, diagrams = parse_workflow_content(content)
    diagnostics: list[Diagnostic] = []
    if not steps and not diagrams and SECTION_HEADING.search(content) is None:
        diagnostics.append(Diagnostic("E_MISSING_SECTION", "error", "Module has no Workflow section"))
    diagnostics.extend(validate_workflow(steps))
    if not steps and diagrams:
        diagnostics.append(Diagnostic("E_NO_STEPS", "error", "Workflow has diagrams but no numbered steps"))
    return WorkflowReport(tuple(steps), tuple(diagrams), tuple(diagnostics))
```

## Tests

### Input

```yaml
content: |
  ## Workflow

  1. Receive request
  2. Validate request
  3. Process payload
  4. On failure retry once
  5. Return response
```

### Expected

```yaml
valid: true
errors: []
step_count: 5
types: [action, validate, action, action, action]
```

```python
def test_extract_groups_branches_and_diagrams():
    content = ("# Module\n## Workflow\n\n```mermaid\nflowchart TD\n    A[Input] --> B[Output]\n```\n\n"
               "### Initialization\n1. Load configuration\n2. Validate configuration\n\n"
               "### Request Handling\n1. Receive request\n2. Validate request\n"
               "   - If invalid, return error\n   - If retryable, retry with backoff\n3. Return response\n")
    steps, diagrams = parse_workflow_content(content)
    assert [s.group for s in steps] == ["Initialization", "Initialization", "Request Handling", "Request Handling", "Request Handling"]
    assert [s.number for s in steps] == [1, 2, 1, 2, 3]
    assert steps[1].step_type == "validate" and steps[3].branches == ("If invalid, return error", "If retryable, retry with backoff")
    assert steps[3].on_error == "retry" and len(diagrams) == 1
    assert extract_workflow(content) == steps and extract_diagrams(content) == diagrams
def test_inference_and_predicates():
    assert infer_step_type("If token is expired, refresh it?") == "condition"
    assert infer_step_type("Wait for queue") == "wait" and infer_step_type("Rollback database changes") == "compensate"
    assert infer_step_type("Send notification email") == "notification"
    inf = parse_workflow_content("## Workflow\n\n1. Receive input\n3. Validate input\n5. Return output\n")[0]
    assert not validate_sequential(inf)
    grouped = parse_workflow_content(
        "## Workflow\n\n### A\n1. Receive input\n2. Validate input\n\n### B\n1. Process data\n2. Return output\n")[0]
    assert validate_sequential(grouped)
    assert validate_completeness(grouped, ["validate input", "process", "missing!"]) == ["Missing step: missing!"]
    assert validate_error_handling(grouped) is False
    assert validate_testable(grouped) and validate_documentation(grouped)
    error_steps = grouped + [parse_step("Handle error with retry", branches=("Retry with backoff",))]
    assert validate_error_handling(error_steps) and not validate_documentation([parse_step("Do", 1)])
def test_validation_diagnostics():
    good = parse_workflow_content(
        "## Workflow\n\n1. Receive input\n2. Validate request\n3. Process payload\n"
        "4. Handle error with retry\n   - Retry with backoff\n5. Return output\n")[0]
    assert not any(d.severity == "error" for d in validate_workflow(good))
    assert "W_DUPLICATE" in {d.code for d in validate_workflow(good + [good[1]])}
    short = validate_workflow([parse_step("Do", 1)])
    assert {"E_TOO_SHORT", "W_FEW_STEPS"} <= {d.code for d in short}
    bad_seq = validate_workflow([parse_step("Receive input", 1), parse_step("Process data", 3)])
    assert any(d.code == "E_SEQUENCE" for d in bad_seq)
    assert validate_workflow([])[0].code == "E_EMPTY"
    noisy = validate_workflow([parse_step("Receive input", 1), parse_step("Process input", 2), parse_step("Return output", 3)])
    assert {"W_ERROR_HANDLING", "W_TESTABLE"} <= {d.code for d in noisy}
def test_normalize_document_mermaid_and_report():
    steps = parse_workflow_content(
        "## Workflow\n\n### Setup\n2. Load configuration\n5. Validate configuration\n"
        "6. Process request\n   - On error rollback changes\n")[0]
    normalized = normalize_workflow(steps)
    assert [s.number for s in normalized] == [1, 2, 3] and normalized[2].on_error == "compensate"
    doc = document_workflow(normalized)
    assert "### Setup" in doc and "1. Load configuration" in doc and "   - On error rollback changes" in doc
    mermaid = to_mermaid(normalized)
    assert mermaid.startswith("flowchart TD") and "S1 --> S2" in mermaid
    report = analyze_workflow(
        "## Workflow\n\n1. Receive input\n2. Validate input\n3. Process data\n4. On failure retry once\n5. Return output\n")
    assert report.valid and not report.diagnostics and len(report.steps) == 5
    missing = analyze_workflow("# M\n\n## Purpose\n\nText.\n")
    assert not missing.valid and missing.diagnostics[0].code == "E_MISSING_SECTION"
    diagram_only = analyze_workflow("## Workflow\n\n```mermaid\nflowchart TD\n    A[Input] --> B[Output]\n```\n")
    assert not diagram_only.valid and any(d.code == "E_NO_STEPS" for d in diagram_only.diagnostics)
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} workflow tests passed")
```

## Examples

### Linear workflow

```markdown
## Workflow

1. Receive input
2. Validate input
3. Process input
4. Return output
```

### Categorized request workflow

```markdown
## Workflow

### Initialization
1. Load configuration
2. Initialize components
3. Start services

### Request Handling
1. Receive request
2. Validate request
3. Process request
4. Return response

### Shutdown
1. Stop services
2. Cleanup resources
3. Close connections
```

### Conditional and error branches

```markdown
## Workflow

1. Receive login request
2. Validate credentials format
3. If credentials invalid, return generic error
   - Log authentication failure
4. Verify credential hash
5. If hash mismatch, increment failure counter
   - Lock account after five failures
6. Generate session token
7. Return session response
```

### Visualized workflow

The numbered steps and their Mermaid diagram for the same flow:

```markdown
## Workflow

1. Receive target input
2. Validate target input
3. Discover assets
4. Analyze findings
5. Return findings
```

```mermaid
flowchart TD
    A[Input Target] --> B[Discovery]
    B --> C[Analysis]
    C --> D[Validation]
    D --> E[Findings]
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse numbered steps, heading groups, and branches | test_extract_groups_branches_and_diagrams | Required |
| Standard | Validate ordering, completeness, documentation, and testability predicates | test_inference_and_predicates | Required |
| Strict | Enforce structural diagnostics, duplicate detection, and advisories | test_validation_diagnostics | Required |
| Extended | Support Mermaid extraction, normalization, Markdown rendering, and flowchart generation | test_normalize_document_mermaid_and_report | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Empty workflow | Section has no steps or diagrams | `E_EMPTY` diagnostic | Add ordered steps describing the process |
| Diagram without steps | Mermaid block present but no numbered steps | `E_NO_STEPS` diagnostic | Add the step list that the diagram visualizes |
| Non-sequential numbering | Number gap, reorder, or duplicate number in a group | `E_SEQUENCE` diagnostic | Renumber consecutively from one per group |
| Short step | Step text is shorter than five characters | `E_TOO_SHORT` diagnostic | Replace with a descriptive action phrase |
| Duplicate step | Same text repeated within one group | `W_DUPLICATE` warning | Merge or rename the duplicate step |
| Missing error path | No step or branch mentions failure or recovery | `W_ERROR_HANDLING` warning | Add explicit error, retry, or rollback branches |
| Missing verification | No validation or check step appears | `W_TESTABLE` warning | Add a validation or confirmation step |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Numbered step | `1. Receive request` | Numbering restarts at one per heading group |
| Group heading | `### Initialization` | Sets the group for following steps |
| Branch bullet | `   - If invalid, return error` | Indented under its parent step |
| Lettered sub-step | `   a. Run migration` | Accepted as a branch alternative |
| Plain bullet step | `- Receive input` | Number inferred as absent and normalized later |
| Mermaid block | fenced `mermaid` block inside Workflow | Captured separately from step parsing |
| Step types | action, condition, parallel, loop, sub-workflow, wait, notification, transform, validate, compensate | Inferred from step wording |
| Error policies | fail, skip, retry, compensate, abort | Inferred from branch wording |

## Related Modules

- [Rules](./rules.mam): Behavioral constraints that steps must respect.
- [Mermaid](./mermaid.mam): Standalone visual diagrams and validation rules.
- [Python](./python.mam): Runtime implementation guidance for workflow logic.
- [Tests](./tests.mam): Verification patterns for workflow behavior.
- [Outputs](./outputs.mam): Output contracts produced by final steps.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Workflow Section Reference](./workflow.md): Detailed syntax, examples, and FAQ.
- [Workflow JSON Schema](../schema/sections/workflow.schema.json): Step and workflow definition schema.
- [Workflow Grammar](../grammar/workflow-grammar.bnf): Workflow section BNF grammar.
- [Workflow Patterns](https://www.workflowpatterns.com/): Process modeling pattern catalog.
