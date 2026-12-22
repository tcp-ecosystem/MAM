---
# MAM Metadata
id: section-purpose
name: Purpose Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Purpose section of the MAM source format. The Purpose section
  is the only required section and carries a concise description of what a
  module does for its users.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - purpose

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

# Purpose Section

## Purpose

Extract, validate, normalize, and document the required Purpose section of a MAM module.
The module verifies presence, exact heading syntax, narrative constraints, and optional
structured purpose metadata.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing a `## Purpose` section |
| block | object | No | Structured purpose-block mapping to validate directly |
| module | string | No | Optional module name used in documentation output |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| purpose | string | Extracted purpose text between the heading and next H1/H2 section |
| nodes | list | Parsed content nodes: paragraphs, lists, tables, headings, code blocks |
| valid | bool | True when validation diagnostics contain no errors |
| errors | list | Error diagnostics with stable codes and line numbers |
| warnings | list | Style warnings for length, tone, action verbs, and links |
| document | string | Deterministic Markdown documentation fragment |
| block | object | Validated structured purpose-block mapping when supplied |

## Capabilities

### validate

Checks that the section exists exactly as `## Purpose`, contains content, avoids code blocks
and subsections, stays concise, and uses clear action-oriented language. Also validates
structured purpose-block fields against the schema.

### extract

Scans headings outside fenced code blocks, isolates the Purpose section body, and parses it into structured nodes with source line numbers.

### document

Renders the purpose narrative and optional structured metadata as a stable Markdown fragment with section headings and bullet lists.

## Rules

- Every module MUST contain exactly one Purpose section headed `## Purpose`.
- Content MUST follow the heading and MUST NOT be empty or whitespace only.
- Purpose MUST NOT contain fenced or indented code blocks; code belongs in Python, JavaScript, or Examples.
- Purpose MUST NOT contain subsections (`###` or deeper headings).
- Purpose SHOULD be one to three sentences; longer prose triggers a conciseness warning.
- Each paragraph MUST NOT exceed 2048 characters.
- Purpose SHOULD start with an action verb and SHOULD avoid vague or marketing language.
- Markdown links SHOULD be moved to References to keep the Purpose self-contained.
- Bullet lists and tables MAY appear as allowed by the section schema.
- A structured `purpose-block` MAY accompany the narrative and MUST use schema field names and enums.
- Headings inside fenced code blocks MUST be ignored when locating sections.
- Extraction and validation MUST be deterministic and MUST NOT read files or use the network.

### Structured Purpose Block Fields

| Field | Type | Constraint |
|-------|------|------------|
| type | string | Must equal `purpose-block` |
| statement | string | Required, 1-1024 characters, one-sentence summary |
| problem | string | Optional, maximum 1024 characters |
| audience | string[] | Optional list of target audiences |
| success_criteria | string[] | Optional non-empty list of success conditions |
| non_goals | string[] | Optional list of explicit exclusions |
| keywords | string[] | Optional unique discovery keywords |
| category | enum | One of the fifteen module categories |
| complexity | enum | trivial, simple, moderate, complex, advanced |
| stability | enum | experimental, beta, stable, mature, deprecated |
| example_use_cases | string[] | Optional list of 1-10 concrete use cases |

### Validation Codes

| Code | Severity | Meaning |
|------|----------|---------|
| PURPOSE-MISSING | error | No `## Purpose` heading was found |
| PURPOSE-HEADING | error | A near-miss second-level heading was found instead |
| PURPOSE-DUPLICATE | error | More than one Purpose section exists |
| PURPOSE-EMPTY | error | Section contains no meaningful content |
| PURPOSE-CODE | error | Section contains a fenced code block |
| PURPOSE-SUBSECTION | error | Section contains a third-level or deeper heading |
| PURPOSE-LENGTH | error | A paragraph exceeds the schema maximum |
| PURPOSE-SHORT | error | Section has no complete sentence |
| PURPOSE-CONCISE | warning | Section exceeds the recommended three sentences |
| PURPOSE-ACTION | warning | Section does not begin with an action-oriented phrase |
| PURPOSE-VAGUE | warning | Section contains vague filler terms |
| PURPOSE-MARKETING | warning | Section contains promotional language |
| PURPOSE-LINK | warning | Section embeds a Markdown link |

## Workflow

```mermaid
flowchart TD
    A[Module Content] --> B[Scan Headings Outside Fences]
    B --> C{Exact ## Purpose}
    C -->|Missing| D[Report PURPOSE-MISSING]
    C -->|Near Miss| E[Report PURPOSE-HEADING]
    C -->|Found| F[Parse Section Nodes]
    F --> G[Validate Narrative Rules]
    G --> H[Validate Optional Block]
    H --> I[Normalize and Document]
    D --> J[Return Report]
    E --> J
    I --> J
```

## Python

### Section Extraction and Node Parser

```python
"""Reference implementation for the MAM Purpose section (stdlib only)."""
from __future__ import annotations
from dataclasses import dataclass, field
import re
from typing import Any

CATEGORIES = ("data-processing", "api-client", "cli-tool", "library", "framework",
              "middleware", "adapter", "generator", "analyzer", "transformer",
              "validator", "orchestrator", "utility", "integration", "infrastructure")
COMPLEXITIES = ("trivial", "simple", "moderate", "complex", "advanced")
STABILITIES = ("experimental", "beta", "stable", "mature", "deprecated")
ACTION_VERBS = frozenset("""validate process provide generate create manage support handle
parse convert transform analyze authenticate encrypt decrypt integrate send collect wrap
build render execute verify ensure offer implement scan monitor cache format clean
normalize extract load store index query route orchestrate enforce compare compile lint
test document specify describe define evaluate discover calculate compute schedule
stream synchronize migrate deploy configure inspect audit protect secure authorize
serialize deserialize encode decode translate summarize classify detect predict rank
search sort filter merge split aggregate publish subscribe notify export import read
write open close copy move delete update insert replace remove register login logout
serve expose act as bridge secure""".split())
NOUN_STARTS = frozenset({"a", "an", "the", "this", "cli", "python", "library", "tool", "module", "reference"})
VAGUE_TERMS = ("stuff", "things", "something", "anything", "misc", "etc")
MARKETING_TERMS = ("best", "amazing", "revolutionary", "world-class", "ultimate", "cutting-edge")
BLOCK_ALLOWED_KEYS = frozenset({"type", "statement", "problem", "audience", "success_criteria",
                                "non_goals", "keywords", "category", "complexity", "stability",
                                "example_use_cases"})
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
LIST_RE = re.compile(r"^\s*[-*+]\s+(.*)$")
LINK_RE = re.compile(r"!?\[[^\]]+\]\([^)]+\)")
SENTENCE_RE = re.compile(r"[.!?](?:\s|$)")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


@dataclass(frozen=True)
class Finding:
    """A validation or parsing diagnostic with severity and stable code."""
    severity: str
    code: str
    message: str
    line: int | None = None

    def __str__(self) -> str:
        loc = f"line {self.line}: " if self.line else ""
        return f"{self.severity}: {self.code}: {loc}{self.message}"


@dataclass
class PurposeNode:
    """A parsed content node inside the Purpose section."""
    kind: str
    line: int
    value: str = ""
    language: str | None = None
    items: tuple[str, ...] = ()
    headers: tuple[str, ...] = ()
    rows: tuple[tuple[str, ...], ...] = ()


@dataclass
class PurposeDocument:
    """Extracted Purpose section with parsed nodes and raw text."""
    present: bool = False
    heading_line: int | None = None
    text: str = ""
    nodes: list[PurposeNode] = field(default_factory=list)
    near_miss: str | None = None

    @property
    def paragraphs(self) -> list[str]:
        return [n.value for n in self.nodes if n.kind == "paragraph"]

    @property
    def has_code(self) -> bool:
        return any(n.kind == "code" for n in self.nodes)

    @property
    def has_subsection(self) -> bool:
        return any(n.kind == "heading" for n in self.nodes)


@dataclass
class ValidationReport:
    """Collection of validation findings."""
    diagnostics: list[Finding] = field(default_factory=list)

    @property
    def errors(self) -> list[Finding]:
        return [d for d in self.diagnostics if d.severity == "error"]

    @property
    def warnings(self) -> list[Finding]:
        return [d for d in self.diagnostics if d.severity == "warning"]

    @property
    def valid(self) -> bool:
        return not self.errors


def _sections(content: str) -> list[dict[str, Any]]:
    """Split content into H1/H2 sections while ignoring headings inside fences."""
    sections: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    fence: str | None = None
    for index, line in enumerate(content.splitlines(), 1):
        stripped = line.strip()
        if fence:
            if current is not None:
                current["lines"].append((index, line))
            if stripped.startswith(fence):
                fence = None
            continue
        match = FENCE_RE.match(line)
        if match:
            fence = match.group(1)
            if current is not None:
                current["lines"].append((index, line))
            continue
        heading = HEADING_RE.match(line)
        if heading and len(heading.group(1)) <= 2:
            if current is not None:
                sections.append(current)
            current = {"level": len(heading.group(1)), "name": heading.group(2).strip(),
                       "line": index, "lines": []}
            continue
        if current is not None:
            current["lines"].append((index, line))
    if current is not None:
        sections.append(current)
    return sections


def _parse_nodes(section: dict[str, Any]) -> list[PurposeNode]:
    """Parse section body lines into PurposeNode records."""
    nodes: list[PurposeNode] = []
    lines: list[tuple[int, str]] = section["lines"]
    i = 0
    while i < len(lines):
        lineno, raw = lines[i]
        stripped = raw.strip()
        if not stripped:
            i += 1
            continue
        fence_match = FENCE_RE.match(raw)
        if fence_match:
            marker = fence_match.group(1)
            language = stripped[len(marker):].strip() or None
            body: list[str] = []
            i += 1
            while i < len(lines):
                if lines[i][1].strip().startswith(marker):
                    i += 1
                    break
                body.append(lines[i][1])
                i += 1
            nodes.append(PurposeNode("code", lineno, "\n".join(body), language=language))
            continue
        heading = HEADING_RE.match(raw)
        if heading:
            nodes.append(PurposeNode("heading", lineno, heading.group(2).strip()))
            i += 1
            continue
        if stripped.startswith("|"):
            table_lines: list[tuple[int, str]] = []
            while i < len(lines) and lines[i][1].strip().startswith("|"):
                table_lines.append(lines[i])
                i += 1
            cells = [[c.strip() for c in row.strip().strip("|").split("|")] for _, row in table_lines]
            if len(cells) >= 2 and all(re.fullmatch(r":?-{3,}:?", c) for c in cells[1]):
                headers, rows = tuple(cells[0]), tuple(tuple(r) for r in cells[2:])
            else:
                headers, rows = tuple(cells[0]), tuple(tuple(r) for r in cells[1:])
            nodes.append(PurposeNode("table", lineno, headers=headers, rows=rows))
            continue
        list_match = LIST_RE.match(raw)
        if list_match:
            items: list[str] = []
            while i < len(lines):
                item_match = LIST_RE.match(lines[i][1])
                if not item_match:
                    break
                items.append(item_match.group(1).strip())
                i += 1
            nodes.append(PurposeNode("list", lineno, items=tuple(items)))
            continue
        paragraph: list[str] = []
        while i < len(lines):
            cur = lines[i][1]
            if not cur.strip() or HEADING_RE.match(cur) or FENCE_RE.match(cur):
                break
            if cur.strip().startswith("|") or LIST_RE.match(cur):
                break
            paragraph.append(cur.strip())
            i += 1
        nodes.append(PurposeNode("paragraph", lineno, " ".join(paragraph)))
    return nodes


def extract_purpose_document(content: str) -> PurposeDocument:
    """Extract the Purpose section and parse its content nodes."""
    sections = _sections(content)
    exact = [s for s in sections if s["level"] == 2 and s["name"] == "Purpose"]
    if not exact:
        near = next((s["name"] for s in sections if s["level"] == 2 and s["name"].lower().startswith("purpose")), None)
        return PurposeDocument(near_miss=near)
    section = exact[0]
    nodes = _parse_nodes(section)
    text = "\n".join(line for _, line in section["lines"]).strip()
    return PurposeDocument(True, section["line"], text, nodes)


def extract_purpose(content: str) -> str:
    """Return normalized text of the Purpose section, or an empty string."""
    return normalize_purpose(extract_purpose_document(content).text)
```

### Validation, Structured Block, and Documentation

```python
def _count_purpose_sections(content: str) -> int:
    return sum(1 for s in _sections(content) if s["level"] == 2 and s["name"] == "Purpose")


def normalize_purpose(text: str) -> str:
    """Normalize line endings, trailing spaces, and excess blank lines."""
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    output: list[str] = []
    for line in lines:
        if not line.strip():
            if output and output[-1] == "":
                continue
            output.append("")
        else:
            output.append(line)
    while output and output[0] == "":
        output.pop(0)
    while output and output[-1] == "":
        output.pop()
    return "\n".join(output)


def validate_prose(text: str) -> list[Finding]:
    """Validate narrative rules for extracted Purpose prose."""
    findings: list[Finding] = []
    if not text.strip():
        return [Finding("error", "PURPOSE-SHORT", "Purpose has no narrative content")]
    sentences = len(SENTENCE_RE.findall(text))
    if sentences == 0:
        findings.append(Finding("error", "PURPOSE-SHORT", "Purpose must contain at least one complete sentence"))
    elif sentences > 3:
        findings.append(Finding("warning", "PURPOSE-CONCISE", f"Purpose has {sentences} sentences; aim for 1-3"))
    first_match = re.search(r"[A-Za-z][A-Za-z-]*", text)
    if first_match:
        first_word = first_match.group(0).lower()
        if first_word not in ACTION_VERBS and first_word not in NOUN_STARTS:
            findings.append(Finding("warning", "PURPOSE-ACTION", f"Consider starting with an action verb instead of '{first_word}'"))
    lower = text.lower()
    for term in VAGUE_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", lower):
            findings.append(Finding("warning", "PURPOSE-VAGUE", f"Avoid vague term '{term}'"))
    for term in MARKETING_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", lower):
            findings.append(Finding("warning", "PURPOSE-MARKETING", f"Avoid promotional term '{term}'"))
    if LINK_RE.search(text):
        findings.append(Finding("warning", "PURPOSE-LINK", "Move Markdown links to the References section"))
    return findings


def validate_purpose(content: str) -> ValidationReport:
    """Validate the Purpose section and its narrative rules."""
    findings: list[Finding] = []
    count = _count_purpose_sections(content)
    document = extract_purpose_document(content)
    if count == 0:
        if document.near_miss:
            findings.append(Finding("error", "PURPOSE-HEADING", f"Found heading '{document.near_miss}' but expected exact heading 'Purpose'"))
        else:
            findings.append(Finding("error", "PURPOSE-MISSING", "Missing required '## Purpose' section"))
        return ValidationReport(findings)
    if count > 1:
        findings.append(Finding("error", "PURPOSE-DUPLICATE", f"Found {count} Purpose sections; keep exactly one"))
    if not document.text.strip() or not document.nodes:
        findings.append(Finding("error", "PURPOSE-EMPTY", "Purpose section is empty"))
        return ValidationReport(findings)
    for node in document.nodes:
        if node.kind == "code":
            findings.append(Finding("error", "PURPOSE-CODE", "Purpose must not contain code blocks", node.line))
        elif node.kind == "heading":
            findings.append(Finding("error", "PURPOSE-SUBSECTION", "Purpose must not contain subsections", node.line))
        elif node.kind == "paragraph" and len(node.value) > 2048:
            findings.append(Finding("error", "PURPOSE-LENGTH", "Purpose paragraph exceeds 2048 characters", node.line))
    prose = "\n".join([n.value for n in document.nodes if n.kind == "paragraph"]
                      + [item for n in document.nodes if n.kind == "list" for item in n.items])
    findings.extend(validate_prose(prose))
    if sum(1 for n in document.nodes if n.kind == "paragraph") > 3:
        findings.append(Finding("warning", "PURPOSE-CONCISE", "Purpose contains more than three paragraphs"))
    return ValidationReport(findings)


def validate_purpose_block(block: Any) -> ValidationReport:
    """Validate a structured purpose-block mapping against the section schema."""
    findings: list[Finding] = []
    if not isinstance(block, dict):
        return ValidationReport([Finding("error", "BLOCK-TYPE", "Purpose block must be a mapping")])
    for key in sorted(set(block) - BLOCK_ALLOWED_KEYS):
        findings.append(Finding("error", "BLOCK-UNKNOWN", f"Unknown purpose-block field '{key}'"))
    if block.get("type") != "purpose-block":
        findings.append(Finding("error", "BLOCK-TYPE", "Field 'type' must be 'purpose-block'"))
    statement = block.get("statement")
    if not isinstance(statement, str) or not (1 <= len(statement) <= 1024):
        findings.append(Finding("error", "BLOCK-STATEMENT", "Field 'statement' must be a 1-1024 character string"))
    if "problem" in block and (not isinstance(block["problem"], str) or len(block["problem"]) > 1024):
        findings.append(Finding("error", "BLOCK-PROBLEM", "Field 'problem' must be at most 1024 characters"))
    for key in ("audience", "non_goals", "keywords"):
        if key in block and (not isinstance(block[key], list) or not all(isinstance(v, str) for v in block[key])):
            findings.append(Finding("error", "BLOCK-LIST", f"Field '{key}' must be a list of strings"))
    if "keywords" in block and isinstance(block["keywords"], list) and len(set(block["keywords"])) != len(block["keywords"]):
        findings.append(Finding("error", "BLOCK-KEYWORD-DUP", "Field 'keywords' must contain unique values"))
    for key, maximum in (("success_criteria", None), ("example_use_cases", 10)):
        if key in block:
            value = block[key]
            if not isinstance(value, list) or not value or not all(isinstance(v, str) and v for v in value):
                findings.append(Finding("error", "BLOCK-LIST", f"Field '{key}' must be a non-empty list of strings"))
            elif maximum is not None and len(value) > maximum:
                findings.append(Finding("error", "BLOCK-LIST", f"Field '{key}' allows at most {maximum} entries"))
    if "category" in block and block["category"] not in CATEGORIES:
        findings.append(Finding("error", "BLOCK-CATEGORY", f"Invalid category '{block['category']}'"))
    if "complexity" in block and block["complexity"] not in COMPLEXITIES:
        findings.append(Finding("error", "BLOCK-COMPLEXITY", f"Invalid complexity '{block['complexity']}'"))
    if "stability" in block and block["stability"] not in STABILITIES:
        findings.append(Finding("error", "BLOCK-STABILITY", f"Invalid stability '{block['stability']}'"))
    return ValidationReport(findings)


def build_purpose_block(statement: str, *, problem: str | None = None,
                        audience: tuple[str, ...] | list[str] = (),
                        success_criteria: tuple[str, ...] | list[str] = (),
                        non_goals: tuple[str, ...] | list[str] = (),
                        keywords: tuple[str, ...] | list[str] = (),
                        category: str | None = None, complexity: str = "moderate",
                        stability: str = "stable",
                        example_use_cases: tuple[str, ...] | list[str] = ()) -> dict[str, Any]:
    """Build a schema-shaped purpose-block dictionary from narrative fields."""
    block: dict[str, Any] = {"type": "purpose-block", "statement": statement,
                             "complexity": complexity, "stability": stability}
    if problem is not None:
        block["problem"] = problem
    if audience:
        block["audience"] = list(audience)
    if success_criteria:
        block["success_criteria"] = list(success_criteria)
    if non_goals:
        block["non_goals"] = list(non_goals)
    if keywords:
        block["keywords"] = list(dict.fromkeys(keywords))
    if category is not None:
        block["category"] = category
    if example_use_cases:
        block["example_use_cases"] = list(example_use_cases)
    return block


def document_purpose(purpose: str, *, module_name: str | None = None,
                     block: dict[str, Any] | None = None) -> str:
    """Render purpose narrative and optional structured metadata as Markdown."""
    text = normalize_purpose(purpose)
    lines = ["## Module Purpose", ""]
    if module_name:
        lines.extend([f"**Module:** {module_name}", ""])
    if text:
        lines.extend([text, ""])
    if block is not None:
        report = validate_purpose_block(block)
        if not report.valid:
            messages = "; ".join(f"{d.code}: {d.message}" for d in report.errors)
            raise ValueError(f"Invalid purpose block: {messages}")
        statement = block.get("statement", "")
        lines.extend(["### Purpose Statement", "", statement, ""])
        optional_rows = [
            ("Problem", block.get("problem")),
            ("Category", block.get("category")),
            ("Complexity", block.get("complexity")),
            ("Stability", block.get("stability")),
        ]
        rows = [(k, v) for k, v in optional_rows if v is not None]
        if rows:
            lines.extend(["| Attribute | Value |", "|-----------|-------|"])
            lines.extend(f"| {k} | {v} |" for k, v in rows)
            lines.append("")
        for key, title in (("audience", "Audience"), ("success_criteria", "Success Criteria"),
                           ("non_goals", "Non-Goals"), ("keywords", "Keywords"),
                           ("example_use_cases", "Example Use Cases")):
            if block.get(key):
                lines.extend([f"### {title}", ""])
                lines.extend(f"- {item}" for item in block[key])
                lines.append("")
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines) + "\n"
```

## Tests

### Input

```yaml
content: |
  ## Purpose

  Validate email addresses using standard RFC checks.
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

### Test Cases

```python
def test_extract_and_validate_valid_purpose():
    content = "## Purpose\n\nValidate email addresses using standard RFC checks.\n\n## Inputs\n\n| Name | Type |\n|---|---|\n| email | string |\n"
    doc = extract_purpose_document(content)
    assert doc.present and doc.heading_line == 1
    assert extract_purpose(content) == "Validate email addresses using standard RFC checks."
    assert doc.has_code is False and doc.has_subsection is False
    report = validate_purpose(content)
    assert report.valid and not report.warnings, report.diagnostics
    docs = document_purpose(extract_purpose(content), module_name="Email Validator")
    assert docs.startswith("## Module Purpose")
    assert "**Module:** Email Validator" in docs


def test_missing_heading_and_duplicate():
    missing = validate_purpose("# Module\n\n## Inputs\n\n| Name |\n|---|\n| x |\n")
    assert any(d.code == "PURPOSE-MISSING" for d in missing.errors)
    near = validate_purpose("## Purpose and Scope\n\nValidate data.\n")
    assert any(d.code == "PURPOSE-HEADING" for d in near.errors)
    duplicate = validate_purpose("## Purpose\n\nValidate data.\n\n## Purpose\n\nProcess data.\n")
    assert any(d.code == "PURPOSE-DUPLICATE" for d in duplicate.errors)


def test_invalid_content_nodes_and_style():
    empty = validate_purpose("## Purpose\n\n")
    assert any(d.code == "PURPOSE-EMPTY" for d in empty.errors)
    code = validate_purpose("## Purpose\n\nValidate data.\n\n```python\nprint(1)\n```\n")
    assert any(d.code == "PURPOSE-CODE" for d in code.errors)
    subsection = validate_purpose("## Purpose\n\nValidate data.\n\n### Features\n\n- fast\n")
    assert any(d.code == "PURPOSE-SUBSECTION" for d in subsection.errors)
    short = validate_purpose("## Purpose\n\nValidate data\n")
    assert any(d.code == "PURPOSE-SHORT" for d in short.errors)
    long_text = "Validate data. " * 4
    concise = validate_purpose(f"## Purpose\n\n{long_text}\n")
    assert concise.valid and any(d.code == "PURPOSE-CONCISE" for d in concise.warnings)
    style = validate_purpose("## Purpose\n\nHelp with stuff using the amazing best tool [docs](https://example.com).\n")
    codes = {d.code for d in style.warnings}
    assert {"PURPOSE-ACTION", "PURPOSE-VAGUE", "PURPOSE-MARKETING", "PURPOSE-LINK"} <= codes
    paragraph = validate_purpose("## Purpose\n\n" + "a" * 2049 + ".\n")
    assert any(d.code == "PURPOSE-LENGTH" for d in paragraph.errors)


def test_fences_lists_tables_and_headings_in_code():
    content = "## Purpose\n\nParse log files.\n\nKey features:\n- streaming\n- filtering\n\n| Name | Type |\n|---|---|\n| input | file |\n\n## Python\n\n```markdown\n## Purpose\nThis heading is inside a fence.\n```\n"
    doc = extract_purpose_document(content)
    assert doc.present and not doc.has_code
    kinds = [node.kind for node in doc.nodes]
    assert "paragraph" in kinds and "list" in kinds and "table" in kinds
    report = validate_purpose(content)
    assert report.valid, report.diagnostics


def test_structured_purpose_block():
    block = build_purpose_block(
        "Validate email addresses with RFC checks.",
        problem="User forms accept malformed addresses.",
        audience=["developers", "qa-engineers"],
        success_criteria=["Rejects malformed addresses", "Accepts international domains"],
        non_goals=["Does not deliver email"],
        keywords=["email", "validation", "email"],
        category="validator",
        complexity="simple",
        example_use_cases=["Form submission checks"],
    )
    assert block["keywords"] == ["email", "validation"]
    report = validate_purpose_block(block)
    assert report.valid, report.diagnostics
    docs = document_purpose("Validate email addresses.", block=block)
    assert "### Success Criteria" in docs and "### Non-Goals" in docs
    assert "| Category | validator |" in docs
    assert any(d.code == "BLOCK-TYPE" for d in validate_purpose_block({"type": "wrong", "statement": "x"}).errors)
    assert any(d.code == "BLOCK-UNKNOWN" for d in validate_purpose_block({**block, "extra": 1}).errors)
    assert any(d.code == "BLOCK-CATEGORY" for d in validate_purpose_block({**block, "category": "nope"}).errors)
    assert any(d.code == "BLOCK-LIST" for d in validate_purpose_block({**block, "success_criteria": []}).errors)
    assert any(d.code == "BLOCK-KEYWORD-DUP" for d in validate_purpose_block({**block, "keywords": ["a", "a"]}).errors)
```

## Examples

### Minimal Purpose

```markdown
## Purpose

Convert XML documents to JSON while preserving attributes and namespaces.
```

### Detailed Purpose with Bullets

```markdown
## Purpose

Manage user authentication and authorization for web applications.

Supports token-based sessions, password reset flows, and role-based access control.

Key features:
- Password hashing with bcrypt
- JWT generation and verification
- OAuth2 provider integration
- Session revocation
```

### Structured Purpose Block

```yaml
type: purpose-block
statement: Orchestrate resilient ETL pipelines across distributed workers.
problem: Teams need reliable retries and observability without custom glue code.
audience:
  - data-engineers
  - platform-teams
success_criteria:
  - Pipelines retry transient failures automatically
  - Runs expose structured progress metrics
non_goals:
  - Does not provide a graphical dashboard
keywords:
  - etl
  - pipeline
  - orchestration
category: orchestrator
complexity: complex
stability: stable
example_use_cases:
  - Nightly warehouse synchronization
  - Event fan-out processing
```

### Invalid Purpose Cases

```text
Missing section          -> PURPOSE-MISSING
Heading "## Purpose and Scope" -> PURPOSE-HEADING
Empty body               -> PURPOSE-EMPTY
Fenced code block        -> PURPOSE-CODE
"### Features" heading   -> PURPOSE-SUBSECTION
"Help with stuff."       -> PURPOSE-ACTION and PURPOSE-VAGUE warnings
"best amazing platform"  -> PURPOSE-MARKETING warning
```

### Python Live Check

```python
purpose_sample = "## Purpose\n\nValidate configuration files before deployment.\n"
purpose_report = validate_purpose(purpose_sample)
assert purpose_report.valid and not purpose_report.warnings
assert document_purpose(extract_purpose(purpose_sample)).startswith("## Module Purpose")
```

## Conformance

- [ ] Exactly one `## Purpose` section exists and is headed with the exact name.
- [ ] Section content is non-empty and contains at least one complete sentence.
- [ ] No fenced code blocks appear inside the Purpose section.
- [ ] No subsection headings appear inside the Purpose section.
- [ ] Headings inside fenced code blocks are ignored during section discovery.
- [ ] Paragraphs stay within the 2048-character schema limit.
- [ ] Narrative length warnings appear when more than three sentences are used.
- [ ] Action, vague-language, marketing, and link warnings use documented codes.
- [ ] Bullet lists and tables parse into structured content nodes with line numbers.
- [ ] Structured purpose-block validation enforces all schema fields and enums.
- [ ] Normalization is deterministic and preserves narrative meaning.
- [ ] Documentation rendering is deterministic and rejects invalid blocks.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Missing section | Module omits Purpose | `PURPOSE-MISSING` | Add `## Purpose` before other sections |
| Near-miss heading | Heading is `Purpose and Scope` | `PURPOSE-HEADING` | Rename the heading to exactly `Purpose` |
| Duplicate section | Two Purpose headings | `PURPOSE-DUPLICATE` | Merge content under one heading |
| Empty section | Heading followed by blank lines | `PURPOSE-EMPTY` | Add a concise action-oriented sentence |
| Code in Purpose | Fenced block inside section | `PURPOSE-CODE` | Move code to Python, JavaScript, or Examples |
| Subsections | `###` headings inside Purpose | `PURPOSE-SUBSECTION` | Convert details into bullets or separate sections |
| Oversized paragraph | Paragraph exceeds 2048 characters | `PURPOSE-LENGTH` | Split or shorten the narrative |
| Missing sentence | Text lacks terminal punctuation | `PURPOSE-SHORT` | Write at least one complete sentence |
| Verbose purpose | More than three sentences | `PURPOSE-CONCISE` | Move feature detail into Capabilities |
| Weak opening | Starts with vague phrasing | `PURPOSE-ACTION` | Start with a verb such as Validate or Provide |
| Vague wording | Terms such as stuff or misc | `PURPOSE-VAGUE` | Replace with concrete capabilities |
| Promotional wording | Superlatives such as amazing | `PURPOSE-MARKETING` | Describe observable behavior instead |
| Embedded links | Markdown link inside Purpose | `PURPOSE-LINK` | Move the link to References |
| Invalid block | Wrong fields or enum values | `BLOCK-*` | Align keys and values with the purpose schema |

## Quick Reference

| Task | Function |
|------|----------|
| Locate and parse the section | `extract_purpose_document(content)` |
| Read normalized text | `extract_purpose(content)` |
| Validate narrative rules | `validate_purpose(content)` |
| Validate structured metadata | `validate_purpose_block(block)` |
| Create a valid block | `build_purpose_block(statement, ...)` |
| Render documentation | `document_purpose(text, module_name=..., block=...)` |

| Content Type | Allowed | Notes |
|--------------|---------|-------|
| Paragraph | Yes | Maximum 2048 characters per paragraph |
| Bullet list | Yes | Useful for key features |
| Table | Yes | Use for compact capability summaries |
| Code block | No | Triggers `PURPOSE-CODE` |
| Subsection heading | No | Triggers `PURPOSE-SUBSECTION` |
| Markdown link | Warning | Move to References |

## Related Modules

- [Metadata Section](metadata.mam) defines front matter fields such as name, description, and category.
- [Inputs Section](inputs.mam) declares parameters accepted by the module.
- [Outputs Section](outputs.mam) declares values produced by the module.
- [Capabilities Section](capabilities.mam) expands on features summarized in Purpose.
- [Workflow Section](workflow.mam) describes how the purpose is achieved step by step.
- [Examples Section](examples.mam) shows concrete usage and expected outputs.

## References

- [MAM Specification v2.0.0](../SPEC.md)
- [Purpose Section Schema](../schema/sections/purpose.schema.json)
- [Purpose Grammar](../grammar/section-grammar.bnf)
- [Reference Purpose Section Documentation](purpose.md)
- [Divio Documentation System](https://documentation.divio.com/)
- [Write the Docs Guide](https://www.writethedocs.org/guide/writing/docs-purpose/)
