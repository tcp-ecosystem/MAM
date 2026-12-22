---
# MAM Metadata
id: section-mermaid
name: Mermaid Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Mermaid section of the MAM source format. The section holds
  visual diagrams for architecture, workflows, data models, and reasoning.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - mermaid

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

# Mermaid Section

## Purpose

Defines the Mermaid section of the MAM specification. A module uses this
section to carry visual documentation expressed in the Mermaid diagramming
language: flowcharts, sequence diagrams, class diagrams, state machines,
entity-relationship models, Gantt charts, pie charts, mind maps, timelines,
and user journeys. Diagrams must remain consistent with the architecture and
workflow described elsewhere in the module rather than forming a second,
contradictory source of truth.

The reference implementation extracts fenced Mermaid blocks with source line
numbers, parses diagram kind, direction, title, nodes, edges, and comments,
and validates diagram type, meaningful size, flowchart direction, labels,
subgraph balance, credential-like secrets, and style class references. It
also normalizes whitespace and renders deterministic Markdown documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Mermaid section |
| code | string | No | Single Mermaid diagram source supplied to validators |
| diagram | object or string | No | Parsed Diagram or raw source supplied to analysis functions |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| diagrams | tuple | Parsed Diagram records with kind, direction, title, nodes, and edges |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when the report contains no error-severity diagnostic |
| normalized | string | Trimmed diagram source with collapsed blank runs and final newline |
| markdown | string | Deterministic Markdown fragment with titled mermaid fences |

## Capabilities

### extract

Extracts fenced Mermaid diagrams from the Mermaid section, tracks opening and
closing fence lines, reports unclosed fences, and falls back to whole-content
scanning for standalone diagram snippets.

### validate

Validates supported diagram types, minimum meaningful line count, flowchart
directions, empty and unlabeled nodes, balanced subgraph blocks, secret-like
data patterns, and undefined style classes.

### normalize

Trims trailing whitespace from each diagram line, collapses repeated blank
lines, and ensures a trailing newline so rendering is deterministic.

### document

Renders diagrams as deterministic Markdown headings with normalized mermaid
code fences, using explicit diagram titles or a readable default heading.

## Rules

- Code must be valid Mermaid with a recognized diagram type on the first meaningful line.
- Diagrams must contain at least three meaningful lines excluding comments and front matter.
- Flowchart directions must be TD, TB, BT, LR, or RL.
- All flowchart nodes should have clear labels; empty labels are errors.
- Keep labels descriptive and avoid single-letter node names when meaning is unclear.
- Use consistent styling; every referenced classDef style must be defined.
- Close every subgraph with a matching end keyword.
- Never include secrets, credentials, or sensitive data in diagrams.
- Document assumptions and non-obvious conditions with Mermaid comment lines.
- Group related elements with subgraphs instead of producing unreadable flat graphs.
- Show both success and error paths when a flow includes failure handling.
- Prefer one focused diagram per concept and split very large diagrams into smaller ones.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Mermaid Fences]
    B --> C[Parse Kind Direction Title and Graph Facts]
    C --> D[Validate Type Size Labels Subgraphs Styles]
    D --> E[Check Secret Patterns]
    E --> F{Errors Found}
    F -->|Yes| G[Emit Diagnostics]
    F -->|No| H[Normalize Whitespace]
    G --> H
    H --> I[Render Diagram Documentation]
```

## Python

The reference implementation uses two contiguous standard-library blocks:
models, parsing, and extraction first, validation, normalization, and
documentation second.

```python
"""Mermaid section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import re
from dataclasses import dataclass
SECTION_HEADING = re.compile(r"^##\s+Mermaid\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
FENCE_OPEN = re.compile(r"^\s*```mermaid\b.*$", re.I)
FENCE_CLOSE = re.compile(r"^\s*```\s*$")
DIAGRAM_TYPES = (
    "flowchart", "graph", "sequenceDiagram", "classDiagram", "stateDiagram", "stateDiagram-v2",
    "erDiagram", "gantt", "pie", "mindmap", "timeline", "journey", "gitGraph", "quadrantChart",
    "requirementDiagram", "C4Context", "sankey-beta", "xychart-beta", "block-beta",
    "packet-beta", "architecture-beta",
)
FLOW_KINDS = frozenset({"flowchart", "graph"})
DIRECTIONS = frozenset({"TD", "TB", "BT", "LR", "RL"})
RESERVED = frozenset({"subgraph", "end", "direction", "classDef", "class", "style", "linkStyle",
                      "click", "flowchart", "graph", "default", "set", "title"})
DISPLAY = {"flowchart": "Flowchart", "graph": "Graph", "sequenceDiagram": "Sequence",
           "classDiagram": "Class", "stateDiagram": "State", "stateDiagram-v2": "State",
           "erDiagram": "Entity Relationship", "gantt": "Gantt", "pie": "Pie",
           "mindmap": "Mindmap", "timeline": "Timeline", "journey": "User Journey"}
ARROW_RE = re.compile(r"\s*(?:--+>|--+x|--+o|-\.+->|-\.+-|==+>|~~~)\s*(?:\|[^|]*\|)?\s*")
SEQ_ARROW_RE = re.compile(r"--?>>|--?>|--?x|--?\)")
NODE_LABEL_RE = re.compile(r"([A-Za-z_][\w-]*)\s*(?:\[\[?|\(\(|\(|\{\{|\{|\[/|\[\\|>)")
EMPTY_LABEL_RE = re.compile(r"[A-Za-z_][\w-]*\s*(?:\[\s*\]|\(\s*\)|\{\s*\})")
CLASS_DEF_RE = re.compile(r"^\s*classDef\s+([A-Za-z_][\w-]*)")
CLASS_USE_RE = re.compile(r":::([A-Za-z_][\w-]*)")
CLASS_STMT_RE = re.compile(r"^\s*class\s+[\w,\s]+\s+([A-Za-z_][\w-]*)\s*$")
SENSITIVE_RE = re.compile(
    r"(?:password|passwd|secret|token|api[_-]?key|private[_\s]?key)\s*[:=]\s*[\"']?[A-Za-z0-9_\-]{3,}"
    r"|(?:ghp_|sk-|xox[bpas]-)[A-Za-z0-9-]{8,}|bearer\s+[A-Za-z0-9+/=]{16,}|-----BEGIN [A-Z ]+-----",
    re.I,
)
@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str
    severity: str
    message: str
    line: int = 0
@dataclass(frozen=True)
class Diagram:
    """A parsed Mermaid diagram with kind, direction, title, and graph facts."""
    source: str
    kind: str
    direction: str = ""
    title: str = ""
    nodes: tuple[str, ...] = ()
    edges: int = 0
    comments: tuple[str, ...] = ()
    line: int = 0
@dataclass(frozen=True)
class MermaidReport:
    """Aggregate result for a Mermaid section analysis."""
    diagrams: tuple[Diagram, ...]
    diagnostics: tuple[Diagnostic, ...]
    @property
    def valid(self) -> bool:
        return not any(d.severity == "error" for d in self.diagnostics)
    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "error")
    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "warning")
def _section_lines(content: str, heading: str = "Mermaid") -> list[tuple[int, str]] | None:
    pattern = re.compile(r"^##\s+" + re.escape(heading) + r"\s*$", re.I)
    collected: list[tuple[int, str]] = []
    found, inside = False, False
    for lineno, line in enumerate(content.splitlines(), start=1):
        if ANY_H2.match(line):
            if inside:
                break
            if pattern.match(line):
                inside, found = True, True
            continue
        if inside:
            collected.append((lineno, line))
    return collected if found else None
def _meaningful(source: str) -> list[str]:
    lines: list[str] = []
    in_frontmatter = False
    for raw in source.splitlines():
        stripped = raw.strip()
        if stripped == "---":
            in_frontmatter = not in_frontmatter
            continue
        if in_frontmatter or not stripped or stripped.startswith("%%"):
            continue
        lines.append(stripped)
    return lines
def parse_diagram(source: str, line: int = 0) -> Diagram:
    """Parse a Mermaid diagram source into kind, direction, title, and graph facts."""
    cleaned = source.strip("\n")
    meaningful = _meaningful(cleaned)
    lines = [raw.rstrip() for raw in cleaned.splitlines()]
    comments = tuple(raw.strip()[2:].strip() for raw in lines if raw.strip().startswith("%%"))
    title = ""
    for raw in lines:
        match = re.match(r"^\s*title(?:\s*:\s*|\s+)(.+?)\s*$", raw)
        if match:
            title = match.group(1).strip()
    tokens = meaningful[0].split() if meaningful else []
    kind = tokens[0] if tokens else ""
    if kind in ("stateDiagram",) and len(tokens) > 1 and tokens[1] == "v2":
        kind = "stateDiagram-v2"
    direction = tokens[1] if kind in FLOW_KINDS and len(tokens) > 1 else ""
    nodes: list[str] = []
    edge_count = 0
    if kind in FLOW_KINDS:
        for statement in meaningful[1:]:
            for match in NODE_LABEL_RE.finditer(statement):
                node_id = match.group(1)
                if node_id not in RESERVED and node_id not in nodes:
                    nodes.append(node_id)
            for segment in ARROW_RE.split(statement):
                match = re.match(r"^\s*&?\s*([A-Za-z_][\w-]*)", segment)
                if match and match.group(1) not in RESERVED and match.group(1) not in nodes:
                    nodes.append(match.group(1))
            edge_count += len(ARROW_RE.findall(statement))
    elif kind == "sequenceDiagram":
        for statement in meaningful[1:]:
            match = re.match(r"^(?:participant|actor)\s+([A-Za-z_][\w-]*)", statement)
            if match:
                if match.group(1) not in nodes:
                    nodes.append(match.group(1))
                continue
            for segment in SEQ_ARROW_RE.split(statement):
                endpoint = re.match(r"^\s*([A-Za-z_][\w-]*)", segment)
                if endpoint and endpoint.group(1) not in RESERVED and endpoint.group(1) not in nodes:
                    nodes.append(endpoint.group(1))
            edge_count += len(SEQ_ARROW_RE.findall(statement))
    return Diagram(cleaned, kind, direction, title, tuple(nodes), edge_count, comments, line)
def _scan_fences(numbered: list[tuple[int, str]]) -> tuple[list[Diagram], list[Diagnostic]]:
    diagrams: list[Diagram] = []
    diagnostics: list[Diagnostic] = []
    in_mermaid, start_line = False, 0
    current: list[str] = []
    for lineno, line in numbered:
        if not in_mermaid and FENCE_OPEN.match(line):
            in_mermaid, start_line, current = True, lineno, []
            continue
        if in_mermaid and FENCE_CLOSE.match(line):
            diagrams.append(parse_diagram("\n".join(current), start_line))
            in_mermaid = False
            continue
        if in_mermaid:
            current.append(line)
    if in_mermaid:
        diagnostics.append(Diagnostic("E_UNCLOSED", "error", "Unclosed mermaid code fence", start_line))
        if any(line.strip() for line in current):
            diagrams.append(parse_diagram("\n".join(current), start_line))
    return diagrams, diagnostics
def extract_mermaid(content: str) -> list[Diagram]:
    """Extract Mermaid diagrams from the Mermaid section, or from content if absent."""
    numbered = _section_lines(content)
    if numbered is None:
        numbered = list(enumerate(content.splitlines(), start=1))
    diagrams, _ = _scan_fences(numbered)
    return diagrams
```

```python
def _coerce(diagram: Diagram | str, line: int = 0) -> Diagram:
    return parse_diagram(diagram, line) if isinstance(diagram, str) else diagram
def check_secrets(code: str) -> bool:
    """Return True when no credential-like secret pattern is present."""
    return SENSITIVE_RE.search(code) is None
def style_diagnostics(diagram: Diagram) -> list[Diagnostic]:
    """Return diagnostics for class styling that references undefined classDef names."""
    defined = set()
    used: list[str] = []
    for raw in diagram.source.splitlines():
        definition = CLASS_DEF_RE.match(raw)
        if definition:
            defined.add(definition.group(1))
            continue
        used.extend(CLASS_USE_RE.findall(raw))
        statement = CLASS_STMT_RE.match(raw)
        if statement:
            used.append(statement.group(1))
    out: list[Diagnostic] = []
    for name in sorted(set(used)):
        if name not in defined and name != "default":
            out.append(Diagnostic("W_UNKNOWN_CLASS", "warning", f"Undefined style class: {name}", diagram.line))
    return out
def check_styling_consistency(code: str) -> bool:
    """Return True when every referenced style class is defined."""
    return not style_diagnostics(parse_diagram(code))
def check_labels(code: str) -> bool:
    """Return True when flowchart nodes have labels and no empty labels exist."""
    diagram = parse_diagram(code)
    if diagram.kind in FLOW_KINDS:
        diagnostics = validate_diagram(diagram)
        if any(d.code in ("E_EMPTY_LABEL", "W_UNLABELED_NODE") for d in diagnostics):
            return False
    return not EMPTY_LABEL_RE.search(code)
def validate_diagram(diagram: Diagram | str, line: int = 0) -> list[Diagnostic]:
    """Validate diagram type, size, direction, labels, subgraphs, secrets, and styling."""
    item = _coerce(diagram, line)
    out: list[Diagnostic] = []
    meaningful = _meaningful(item.source)
    if not meaningful:
        return [Diagnostic("E_EMPTY", "error", "Diagram source is empty", item.line)]
    kind_tokens = meaningful[0].split()
    kind = kind_tokens[0] if kind_tokens else ""
    if kind == "stateDiagram" and len(kind_tokens) > 1 and kind_tokens[1] == "v2":
        kind = "stateDiagram-v2"
    if kind not in DIAGRAM_TYPES:
        out.append(Diagnostic("E_TYPE", "error", f"Invalid or unsupported diagram type: {kind or '(empty)'}", item.line))
    if len(meaningful) < 3:
        out.append(Diagnostic("E_TOO_SHORT", "error", "Diagram has fewer than three meaningful lines", item.line))
    if kind in FLOW_KINDS:
        if len(kind_tokens) < 2:
            out.append(Diagnostic("W_DIRECTION", "warning", "Flowchart omits an explicit direction", item.line))
        elif kind_tokens[1] not in DIRECTIONS:
            out.append(Diagnostic("E_DIRECTION", "error", f"Invalid flowchart direction: {kind_tokens[1]}", item.line))
        for raw in item.source.splitlines():
            if EMPTY_LABEL_RE.search(raw):
                out.append(Diagnostic("E_EMPTY_LABEL", "error", "Flowchart node has an empty label", item.line))
                break
        labeled = set()
        referenced = set()
        for statement in meaningful[1:]:
            for match in NODE_LABEL_RE.finditer(statement):
                labeled.add(match.group(1))
            for segment in ARROW_RE.split(statement):
                match = re.match(r"^\s*&?\s*([A-Za-z_][\w-]*)", segment)
                if match and match.group(1) not in RESERVED:
                    referenced.add(match.group(1))
        for node_id in sorted(referenced - labeled):
            out.append(Diagnostic("W_UNLABELED_NODE", "warning", f"Flowchart node has no label: {node_id}", item.line))
        opens = sum(1 for raw in item.source.splitlines() if raw.strip().startswith("subgraph "))
        closes = sum(1 for raw in item.source.splitlines() if raw.strip() == "end")
        if opens != closes:
            out.append(Diagnostic("E_SUBGRAPH", "error", f"Unbalanced subgraph blocks: {opens} open, {closes} close", item.line))
    if not check_secrets(item.source):
        out.append(Diagnostic("E_SECRET", "error", "Diagram contains secret-like data", item.line))
    out.extend(style_diagnostics(item))
    return out
def validate_mermaid_diagram(code: str) -> dict[str, object]:
    """Return a legacy-friendly validation dictionary for one diagram source."""
    diagnostics = validate_diagram(code)
    return {
        "valid": not any(d.severity == "error" for d in diagnostics),
        "errors": [d.message for d in diagnostics if d.severity == "error"],
        "warnings": [d.message for d in diagnostics if d.severity == "warning"],
    }
def validate_section(content: str) -> MermaidReport:
    """Extract and validate every Mermaid diagram in the Mermaid section."""
    numbered = _section_lines(content)
    diagnostics: list[Diagnostic] = []
    if numbered is None:
        diagnostics.append(Diagnostic("E_MISSING_SECTION", "error", "Module has no Mermaid section"))
        diagnostics.append(Diagnostic("E_NO_DIAGRAMS", "error", "No Mermaid diagrams found"))
        return MermaidReport((), tuple(diagnostics))
    diagrams, scan_diagnostics = _scan_fences(numbered)
    diagnostics.extend(scan_diagnostics)
    if not diagrams:
        diagnostics.append(Diagnostic("E_NO_DIAGRAMS", "error", "Mermaid section contains no mermaid code block"))
    for diagram in diagrams:
        diagnostics.extend(validate_diagram(diagram))
    return MermaidReport(tuple(diagrams), tuple(diagnostics))
def normalize_diagram(source: str) -> str:
    """Trim trailing whitespace, collapse blank runs, and ensure a final newline."""
    lines = [raw.rstrip() for raw in source.strip("\n").splitlines()]
    collapsed: list[str] = []
    for line in lines:
        if line == "" and collapsed and collapsed[-1] == "":
            continue
        collapsed.append(line)
    return "\n".join(collapsed) + "\n"
def document_diagram(diagram: Diagram | str, line: int = 0) -> str:
    """Render one diagram as deterministic Markdown with a mermaid fence."""
    item = _coerce(diagram, line)
    heading = item.title or f"{DISPLAY.get(item.kind, item.kind.title())} Diagram"
    return f"## {heading}\n\n```mermaid\n{normalize_diagram(item.source).rstrip()}\n```\n"
def document_diagrams(diagrams: list[Diagram] | list[str]) -> str:
    """Render multiple diagrams as a deterministic Markdown fragment."""
    return "\n".join(document_diagram(diagram).rstrip() + "\n" for diagram in diagrams)
def analyze_mermaid(content: str) -> MermaidReport:
    """Alias for validate_section for report-oriented callers."""
    return validate_section(content)
```

## Tests

### Input

```yaml
content: |
  ## Mermaid

  fenced mermaid block containing:
  flowchart TD
      A[Start] --> B[Process]
      B --> C[End]
```

### Expected

```yaml
valid: true
diagram_count: 1
kind: flowchart
direction: TD
errors: []
```

```python
def test_parse_and_extract_diagrams():
    code = ("flowchart TD\n"
            "    %% Assumes database is available\n"
            "    A[Start] --> B{Valid?}\n"
            "    B -->|Yes| C[Process]\n"
            "    B -->|No| D[Error]\n")
    diagram = parse_diagram(code, line=7)
    assert diagram.kind == "flowchart" and diagram.direction == "TD"
    assert diagram.nodes == ("A", "B", "C", "D") and diagram.edges == 3
    assert diagram.comments == ("Assumes database is available",)
    content = ("# M\n## Mermaid\n\n```mermaid\nflowchart LR\n    A[Input] --> B[Output]\n```\n\n"
               "```mermaid\nsequenceDiagram\n    participant U as User\n    U->>A: Request\n    A-->>U: Response\n```\n")
    diagrams = extract_mermaid(content)
    assert [d.kind for d in diagrams] == ["flowchart", "sequenceDiagram"]
    assert diagrams[1].nodes == ("U", "A") and diagrams[1].edges == 2
def test_validation_success_and_failures():
    good = "flowchart TD\n    A[Start] --> B[Process]\n    B --> C[End]"
    assert validate_mermaid_diagram(good)["valid"] is True
    assert check_labels(good) and check_secrets(good)
    bad_type = validate_mermaid_diagram("unknownDiagram\n    A --> B\n    B --> C")
    assert any("diagram type" in message for message in bad_type["errors"])
    bad_dir = validate_diagram("flowchart XX\n    A[Start] --> B[End]\n    B --> C[Finish]")
    assert any(d.code == "E_DIRECTION" for d in bad_dir)
    short = validate_diagram("flowchart TD\n    A[Start] --> B[End]")
    assert any(d.code == "E_TOO_SHORT" for d in short)
    empty_label = validate_diagram("flowchart TD\n    A[] --> B[End]\n    B --> C[End]")
    assert any(d.code == "E_EMPTY_LABEL" for d in empty_label)
    unlabeled = validate_diagram("flowchart TD\n    A --> B\n    B --> C\n    C --> D")
    assert sum(1 for d in unlabeled if d.code == "W_UNLABELED_NODE") == 4
    unbalanced = validate_diagram("flowchart TD\n    subgraph Group\n        A[One] --> B[Two]\n    B --> C[Three]")
    assert any(d.code == "E_SUBGRAPH" for d in unbalanced)
def test_secrets_styles_and_normalization():
    safe = "flowchart TD\n    A[Start] --> B[Process]\n    B --> C[End]"
    risky = "flowchart TD\n    A[Set password=hunter2] --> B[Process]\n    B --> C[End]"
    assert check_secrets(safe) and not check_secrets(risky)
    assert any(d.code == "E_SECRET" for d in validate_diagram(risky))
    styled = "flowchart TD\n    classDef error fill:#f00\n    A[Start] --> B[Fail]:::error\n    B --> C[End]"
    assert check_styling_consistency(styled)
    unknown = "flowchart TD\n    A[Start]:::missing --> B[End]\n    B --> C[Done]"
    assert not check_styling_consistency(unknown)
    assert any(d.code == "W_UNKNOWN_CLASS" for d in validate_diagram(unknown))
    normalized = normalize_diagram("flowchart TD   \n\n\n    A[Start] --> B[End]   \n")
    assert "   \n" not in normalized and "\n\n\n" not in normalized and normalized.endswith("\n")
def test_section_report_and_documentation():
    content = ("## Mermaid\n\n```mermaid\nflowchart TD\n    A[Start] --> B[Process]\n"
               "    B --> C[End]\n```\n")
    report = validate_section(content)
    assert report.valid and len(report.diagrams) == 1
    doc = document_diagram(report.diagrams[0])
    assert doc.startswith("## Flowchart Diagram") and "```mermaid" in doc
    titled = document_diagram("gantt\n    title Release Plan\n    section Build\n    Compile :a1, 2026-01-01, 5d")
    assert "## Release Plan" in titled
    unclosed = validate_section("## Mermaid\n\n```mermaid\nflowchart TD\n    A[Start] --> B[End]\n")
    assert not unclosed.valid and any(d.code == "E_UNCLOSED" for d in unclosed.diagnostics)
    missing = validate_section("# M\n\n## Purpose\n\nText.\n")
    assert not missing.valid and missing.diagnostics[0].code == "E_MISSING_SECTION"
    no_diagram = validate_section("## Mermaid\n\nNo diagrams here.\n")
    assert not no_diagram.valid and any(d.code == "E_NO_DIAGRAMS" for d in no_diagram.diagnostics)
    assert document_diagrams(report.diagrams).count("```mermaid") == 1
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} mermaid tests passed")
```

## Examples

### Architecture diagram

```mermaid
flowchart TB
    subgraph Frontend
        A[Web App] --> B[API Client]
    end
    subgraph Backend
        C[API Gateway] --> D[Auth Service]
        C --> E[Data Service]
        D --> F[(Database)]
        E --> F
    end
    B --> C
```

### Sequence diagram

```mermaid
sequenceDiagram
    participant U as User
    participant C as Client
    participant A as API
    participant D as Database
    U->>C: Login Request
    C->>A: POST /auth/login
    A->>D: Query User
    D-->>A: User Record
    A-->>C: Session Grant
    C-->>U: Login Success
```

### State machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Processing: Start
    Processing --> Success: Complete
    Processing --> Error: Fail
    Success --> Idle: Reset
    Error --> Idle: Reset
    Error --> Processing: Retry
```

### Entity relationship model

```mermaid
erDiagram
    USER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : includes
    USER {
        string id PK
        string name
        string email
    }
    ORDER {
        string id PK
        string user_id FK
        date created_at
    }
```

### Styled flow with assumptions

```mermaid
flowchart TD
    %% Assumes database is available
    classDef error fill:#f00,stroke:#333,color:#fff
    classDef success fill:#0f0,stroke:#333
    A[Receive Request] --> B{Validate Input}
    B -->|Valid| C[Process Request]:::success
    B -->|Invalid| D[Return Error]:::error
    C --> E[Return Result]
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Extract fenced diagrams and parse kind, direction, nodes, and edges | test_parse_and_extract_diagrams | Required |
| Standard | Validate diagram type, size, direction, labels, and subgraphs | test_validation_success_and_failures | Required |
| Strict | Detect secret-like data and undefined style classes; normalize whitespace | test_secrets_styles_and_normalization | Required |
| Extended | Report section completeness, titles, and rendered documentation | test_section_report_and_documentation | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Unsupported diagram type | Misspelled or unknown first token | `E_TYPE` diagnostic | Use a supported type listed in the Quick Reference |
| Diagram too short | Fewer than three meaningful lines | `E_TOO_SHORT` diagnostic | Add nodes, edges, participants, or events |
| Invalid direction | Flowchart direction outside TD, TB, BT, LR, RL | `E_DIRECTION` diagnostic | Correct the direction token |
| Empty node label | Node shape contains no text | `E_EMPTY_LABEL` diagnostic | Provide a descriptive label inside the shape |
| Unlabeled node | Edge references a node never given a label | `W_UNLABELED_NODE` warning | Declare the node with a label at least once |
| Unbalanced subgraph | Missing end for a subgraph block | `E_SUBGRAPH` diagnostic | Add the matching end line |
| Secret-like data | Credential assignment or token pattern in source | `E_SECRET` diagnostic | Remove sensitive values and use a placeholder label |
| Undefined style class | Node references a class never defined by classDef | `W_UNKNOWN_CLASS` warning | Define the classDef entry or remove the reference |
| Unclosed fence | Opening mermaid fence lacks a closing fence | `E_UNCLOSED` diagnostic | Add the closing triple backtick line |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Fenced block | triple backticks followed by `mermaid` | Extracted only inside the Mermaid section when present |
| Flowchart | `flowchart TD` or `graph LR` | Directions: TD, TB, BT, LR, RL |
| Sequence | `sequenceDiagram` | Participants declared with participant or actor |
| State | `stateDiagram-v2` | Transition labels follow a colon |
| ER model | `erDiagram` | Relationship cardinality uses crow's foot notation |
| Node shapes | `[rect]`, `(round)`, `((circle))`, `{diamond}`, `[(database)]` | Label all flowchart nodes |
| Comments | `%% assumption text` | Comments are not counted as meaningful lines |
| Styling | `classDef name ...` plus `:::name` | Every referenced class must be defined |
| Secret detection | Credential assignment, bearer literal, token prefix, key block | Produces `E_SECRET` error |
| Key diagnostics | E_TYPE, E_TOO_SHORT, E_DIRECTION, E_EMPTY_LABEL, E_SUBGRAPH, E_SECRET, E_UNCLOSED | Stable codes with source line numbers |

## Related Modules

- [Workflow](./workflow.mam): Numbered process steps paired with Mermaid diagrams.
- [Python](./python.mam): Implementation layer for module behavior.
- [Tests](./tests.mam): Test documentation and verification patterns.
- [Examples](./examples.mam): Usage examples across module types.
- [References](./references.mam): External documentation links.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Mermaid Section Reference](./mermaid.md): Detailed syntax, examples, and FAQ.
- [Mermaid JSON Schema](../schema/sections/mermaid.schema.json): Structured diagram and configuration schema.
- [MAM Section Grammar](../grammar/section-grammar.bnf): Section content grammar.
- [Mermaid Documentation](https://mermaid.js.org/): Official diagram syntax reference.
