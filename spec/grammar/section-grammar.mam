---
# MAM Metadata
id: grammar-section
name: Section Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Defines the MAM section content grammar: section headings, paragraphs,
  lists, code blocks, tables, blockquotes, horizontal rules, mermaid blocks,
  nested sections, and the typed content rules for standard module sections.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - section

capabilities:
  - parse
  - validate
  - summarize

permissions:
  filesystem:
    - read
---

# Section Grammar

## Purpose

Defines and validates MAM section structure and content. The reference parser
recognises section headings at levels two through four, builds a nested section
tree, and extracts typed content elements: paragraphs, lists, fenced code
blocks, mermaid blocks, tables, blockquotes, horizontal rules, and nested
sections. Optional strict validation checks the documented content forms for
typed sections such as `Type`, `Format`, `Scope`, `TTL`, `Edges`, and
`Permissions`.

The implementation uses only the Python standard library, is deterministic,
and performs no external side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | Markdown section content to parse or validate |
| strict | bool | No | Validate typed section payloads (default: false) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| sections | list | Parsed section tree with headings, elements, and children |
| valid | bool | True when no structural or strict content diagnostics exist |
| errors | list | Rendered diagnostics |
| diagnostics | list | Structured diagnostics with stable codes and line numbers |
| summary | string | Deterministic summary of sections and content elements |

## Capabilities

### parse

Parse section headings and content into a nested `Section` tree. Headings are
levels two to four (`##`, `###`, `####`). Level-one titles are ignored as
document titles. Content before the first section is retained in a preamble
section for validation. Fenced blocks protect embedded headings and headings in
code are never treated as sections.

### validate

Report malformed headings, content outside sections, unclosed fences,
inconsistent table columns, malformed lists, and duplicate sections. In strict
mode, validate scalar section values (`Type`, `Format`, `Scope`, `TTL`),
`Edges` arrow syntax, `Permissions` entries, and `Inputs`/`Outputs` list items.
Validation never raises.

### summarize

Return a compact summary such as `3 sections: 2 top-level, 1 nested; 5
elements`. Empty input summarizes as `no sections declared`.

## Rules

- Section headings use `##`, `###`, or `####` followed by a name and newline.
- Section names use identifier characters plus spaces and hyphens.
- A level-two heading starts a top-level section; deeper headings nest beneath the current section.
- Level-one headings are document titles and are not sections.
- Paragraphs are one or more non-blank lines not starting another content element.
- Lists use `-`, `*`, or `+` markers with optional indented continuation lines.
- Fenced code blocks use three or more backticks or tildes and preserve embedded headings.
- A `mermaid` code fence is classified as `mermaid_block`.
- Tables use pipe rows with a separator row of dashes; columns must stay consistent.
- Blockquotes use `>` prefixes and horizontal rules use three or more `-`, `*`, or `_` characters.
- Typed section validation applies when `strict` is true.
- Parsing and validation are pure, deterministic, and never raise for malformed input.

## Workflow

```mermaid
flowchart TD
    A[Document] --> B[Scan Lines]
    B --> C{Heading?}
    C -->|Level 2-4| D[Create Section and Nest]
    C -->|Level 1| E[Skip Document Title]
    C -->|No| F{Content Element?}
    F -->|Fence| G[Parse Code or Mermaid Block]
    F -->|Table| H[Parse Table Rows]
    F -->|List| I[Parse List Items]
    F -->|Quote or Rule| J[Parse Blockquote or Rule]
    F -->|Other| K[Parse Paragraph]
    D --> L[Attach Element to Current Section]
    E --> B
    G --> L
    H --> L
    I --> L
    J --> L
    K --> L
    L --> M[Validate Structure and Typed Content]
    M --> N[Summarize and Output]
```

## Python

```python
"""Reference implementation of the MAM section content grammar."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Sequence

HEADING_RE = re.compile(r"^(?P<level>#{1,4})\s+(?P<name>.+?)\s*#*\s*$")
MALFORMED_HEADING_RE = re.compile(r"^#{2,4}(?![#\s])")
SECTION_NAME_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9 _-]*$")
FENCE_OPEN_RE = re.compile(r"^ {0,3}(?P<fence>`{3,}|~{3,})(?P<info>.*)$")
HORIZONTAL_RULE_RE = re.compile(r"^\s*(?:-{3,}|\*{3,}|_{3,})\s*$")
LIST_ITEM_RE = re.compile(r"^(?P<indent> *)(?P<marker>[-*+]) +(?P<text>.+?)\s*$")
TABLE_SEPARATOR_RE = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$")
TTL_RE = re.compile(r"^\d+(?:\.\d+)?(?:h|m|s|d)$")
MODULE_TYPES = frozenset({
    "module", "agent", "tool", "memory", "workflow", "team", "policy",
    "system", "service", "component", "resource", "interface", "contract",
    "plugin", "extension", "runtime", "package", "repository", "documentation",
})
FORMATS = frozenset({"vector", "key-value", "relational", "graph", "document"})
SCOPES = frozenset({"module", "workspace", "global"})


@dataclass(frozen=True)
class Diagnostic:
    """Structured section grammar finding."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class Element:
    """One parsed section content element."""

    kind: str
    text: str
    line: int
    attrs: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class Section:
    """Parsed MAM section with nested children."""

    name: str
    level: int
    line: int
    elements: tuple[Element, ...]
    children: tuple["Section", ...] = ()
    raw: str = ""

    @property
    def is_preamble(self) -> bool:
        return self.level == 0

    def walk(self) -> list["Section"]:
        result = [self]
        for child in self.children:
            result.extend(child.walk())
        return result


@dataclass
class _SectionBuilder:
    name: str
    level: int
    line: int
    elements: list[Element] = field(default_factory=list)
    children: list["_SectionBuilder"] = field(default_factory=list)
    raw_lines: list[str] = field(default_factory=list)

    def freeze(self) -> Section:
        children = tuple(child.freeze() for child in self.children)
        return Section(
            self.name, self.level, self.line, tuple(self.elements),
            children, "\n".join(self.raw_lines).strip(),
        )


@dataclass(frozen=True)
class ValidationResult:
    """Result of parsing and validating section content."""

    valid: bool
    sections: tuple[Section, ...]
    errors: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    summary: str


def _split_table_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [cell.strip() for cell in stripped.split("|")]


def _consume_fence(lines: list[str], index: int) -> tuple[int, Element | None, Diagnostic | None]:
    match = FENCE_OPEN_RE.match(lines[index])
    if not match:
        return index, None, None
    fence = match.group("fence")
    char = fence[0]
    length = len(fence)
    info = match.group("info").strip()
    language = info.split()[0].lower() if info else ""
    start_line = index + 1
    index += 1
    body: list[str] = []
    closed = False
    while index < len(lines):
        closing = re.match(r"^ {0,3}(" + re.escape(char) + r"{" + str(length) + r",})[ \t]*$", lines[index])
        if closing:
            closed = True
            index += 1
            break
        body.append(lines[index])
        index += 1
    kind = "mermaid_block" if language == "mermaid" else "code_block"
    element = Element(
        kind, "\n".join(body), start_line,
        {"fence": fence, "language": language, "closed": closed},
    )
    diagnostic = None if closed else Diagnostic(
        "UNCLOSED_FENCE", f"Unclosed code fence for language {language or '(none)'}", start_line)
    return index, element, diagnostic


def _consume_table(lines: list[str], index: int, diagnostics: list[Diagnostic]) -> tuple[int, Element]:
    start_line = index + 1
    rows: list[list[str]] = []
    raw_lines: list[str] = []
    while index < len(lines) and lines[index].strip().startswith("|"):
        row = lines[index]
        raw_lines.append(row)
        if index == start_line and TABLE_SEPARATOR_RE.match(row):
            rows.append(_split_table_row(row))
        elif TABLE_SEPARATOR_RE.match(row):
            rows.append(_split_table_row(row))
        else:
            rows.append(_split_table_row(row))
        index += 1
    width = len(rows[0]) if rows else 0
    for offset, row in enumerate(rows):
        if width and len(row) != width:
            diagnostics.append(Diagnostic(
                "TABLE_COLUMN_MISMATCH",
                f"Table row has {len(row)} columns; expected {width}",
                start_line + offset,
            ))
    return index, Element("table", "\n".join(raw_lines), start_line, {"rows": rows})


def _consume_list(lines: list[str], index: int, diagnostics: list[Diagnostic]) -> tuple[int, Element]:
    start_line = index + 1
    items: list[str] = []
    raw_lines: list[str] = []
    while index < len(lines):
        match = LIST_ITEM_RE.match(lines[index])
        if match:
            items.append(match.group("text"))
            raw_lines.append(lines[index])
            index += 1
            continue
        if lines[index].startswith((" ", "\t")) and lines[index].strip() and items:
            if raw_lines and raw_lines[-1].strip():
                items[-1] = items[-1] + " " + lines[index].strip()
            raw_lines.append(lines[index])
            index += 1
            continue
        if not lines[index].strip():
            break
        break
    if not items:
        diagnostics.append(Diagnostic("MALFORMED_LIST", "List section has no valid items", start_line))
    return index, Element("list", "\n".join(raw_lines), start_line, {"items": items})


def _is_block_start(lines: list[str], index: int) -> bool:
    if index >= len(lines):
        return False
    line = lines[index]
    return bool(
        FENCE_OPEN_RE.match(line)
        or line.strip().startswith("|")
        or line.strip().startswith(">")
        or HORIZONTAL_RULE_RE.match(line)
        or LIST_ITEM_RE.match(line)
        or HEADING_RE.match(line)
        or MALFORMED_HEADING_RE.match(line)
    )


def _consume_paragraph(lines: list[str], index: int) -> tuple[int, Element]:
    start_line = index + 1
    parts: list[str] = []
    while index < len(lines) and lines[index].strip() and not _is_block_start(lines, index):
        parts.append(lines[index].strip())
        index += 1
    return index, Element("paragraph", "\n".join(parts), start_line)


def _consume_blockquote(lines: list[str], index: int) -> tuple[int, Element]:
    start_line = index + 1
    parts: list[str] = []
    while index < len(lines) and lines[index].lstrip().startswith(">"):
        parts.append(re.sub(r"^\s*>\s?", "", lines[index]))
        index += 1
    return index, Element("blockquote", "\n".join(parts), start_line)


def _consume_rule(lines: list[str], index: int) -> tuple[int, Element]:
    start_line = index + 1
    line = lines[index]
    return index + 1, Element("horizontal_rule", line.strip(), start_line)


def parse(document: str) -> list[Section]:
    """Parse section headings and content into a nested section tree."""
    normalized = document.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    diagnostics: list[Diagnostic] = []
    roots: list[_SectionBuilder] = []
    stack: list[_SectionBuilder] = []
    preamble: _SectionBuilder | None = None
    current: _SectionBuilder | None = None

    def target_builder() -> _SectionBuilder:
        nonlocal preamble
        if current is not None:
            return current
        if preamble is None:
            preamble = _SectionBuilder("", 0, 1)
            roots.append(preamble)
        return preamble

    index = 0
    while index < len(lines):
        line = lines[index]
        if MALFORMED_HEADING_RE.match(line):
            diagnostics.append(Diagnostic("MALFORMED_HEADING", f"Malformed section heading: {line.strip()}", index + 1))
            current_line = line
            target_builder().elements.append(Element("paragraph", current_line.strip(), index + 1))
            target_builder().raw_lines.append(line)
            index += 1
            continue
        heading = HEADING_RE.match(line)
        if heading:
            level = len(heading.group("level"))
            name = heading.group("name").strip()
            if level == 1:
                index += 1
                continue
            if not name:
                diagnostics.append(Diagnostic("EMPTY_SECTION_NAME", "Section heading has no name", index + 1))
                index += 1
                continue
            builder = _SectionBuilder(name, level, index + 1)
            while stack and stack[-1].level >= level:
                stack.pop()
            if stack:
                stack[-1].children.append(builder)
            else:
                roots.append(builder)
            stack.append(builder)
            current = builder
            builder.raw_lines.append(line)
            index += 1
            continue
        if not line.strip():
            index += 1
            continue
        if FENCE_OPEN_RE.match(line):
            index, element, diagnostic = _consume_fence(lines, index)
            if element is not None:
                target_builder().elements.append(element)
            if diagnostic is not None:
                diagnostics.append(diagnostic)
            continue
        stripped = line.lstrip()
        if stripped.startswith("|"):
            index, element = _consume_table(lines, index, diagnostics)
            target_builder().elements.append(element)
            continue
        if stripped.startswith(">"):
            index, element = _consume_blockquote(lines, index)
            target_builder().elements.append(element)
            continue
        if HORIZONTAL_RULE_RE.match(line):
            index, element = _consume_rule(lines, index)
            target_builder().elements.append(element)
            continue
        if LIST_ITEM_RE.match(line):
            index, element = _consume_list(lines, index, diagnostics)
            target_builder().elements.append(element)
            continue
        index, element = _consume_paragraph(lines, index)
        target_builder().elements.append(element)

    sections = [builder.freeze() for builder in roots]
    return sections


def _first_text(section: Section) -> str:
    for element in section.elements:
        if element.kind == "paragraph":
            return element.text.strip()
    return ""


def _validate_typed(section: Section, diagnostics: list[Diagnostic]) -> None:
    name = section.name.strip().lower()
    line = section.line
    if name == "type":
        value = _first_text(section).splitlines()[0].strip().lower() if _first_text(section) else ""
        if value not in MODULE_TYPES:
            diagnostics.append(Diagnostic("INVALID_TYPE", f"Invalid type value: {value or '(empty)'}", line))
    elif name == "format":
        value = _first_text(section).splitlines()[0].strip().lower() if _first_text(section) else ""
        if value not in FORMATS:
            diagnostics.append(Diagnostic("INVALID_FORMAT", f"Invalid format value: {value or '(empty)'}", line))
    elif name == "scope":
        value = _first_text(section).splitlines()[0].strip().lower() if _first_text(section) else ""
        if value not in SCOPES:
            diagnostics.append(Diagnostic("INVALID_SCOPE", f"Invalid scope value: {value or '(empty)'}", line))
    elif name == "ttl":
        value = _first_text(section).splitlines()[0].strip() if _first_text(section) else ""
        if not TTL_RE.match(value):
            diagnostics.append(Diagnostic("INVALID_TTL", f"Invalid TTL duration: {value or '(empty)'}", line))
    elif name in {"edges", "workflow"}:
        for element in section.elements:
            if element.kind == "list":
                for item in element.attrs.get("items", []):
                    if name == "edges" and "->" not in item:
                        diagnostics.append(Diagnostic("INVALID_EDGE", f"Edge is missing ->: {item}", element.line))
    elif name == "permissions":
        for element in section.elements:
            if element.kind == "list":
                for item in element.attrs.get("items", []):
                    if ":" not in item:
                        diagnostics.append(Diagnostic("INVALID_PERMISSION", f"Permission entry must be key: value: {item}", element.line))
    elif name in {"inputs", "outputs"}:
        for element in section.elements:
            if element.kind == "list":
                for item in element.attrs.get("items", []):
                    if ":" not in item:
                        diagnostics.append(Diagnostic("INVALID_PORT", f"{section.name} item must be name: type: {item}", element.line))


def validate(document: str, strict: bool = False) -> ValidationResult:
    """Validate section structure and optionally typed section payloads."""
    sections = parse(document)
    diagnostics: list[Diagnostic] = []
    normalized = document.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    index = 0
    while index < len(lines):
        line = lines[index]
        if MALFORMED_HEADING_RE.match(line):
            diagnostics.append(Diagnostic("MALFORMED_HEADING", f"Malformed section heading: {line.strip()}", index + 1))
            index += 1
            continue
        if FENCE_OPEN_RE.match(line):
            index, _element, fence_diag = _consume_fence(lines, index)
            if fence_diag is not None:
                diagnostics.append(fence_diag)
            continue
        heading = HEADING_RE.match(line)
        if heading:
            if heading.group("name").strip() == "":
                diagnostics.append(Diagnostic("EMPTY_SECTION_NAME", "Section heading has no name", index + 1))
            else:
                name = heading.group("name").strip()
                if not SECTION_NAME_RE.match(name):
                    diagnostics.append(Diagnostic("INVALID_SECTION_NAME", f"Invalid section name: {name}", index + 1))
            index += 1
            continue
        index += 1
    table_diagnostics: list[Diagnostic] = []
    index = 0
    while index < len(lines):
        if lines[index].lstrip().startswith("|"):
            start = index
            index += 1
            while index < len(lines) and lines[index].lstrip().startswith("|"):
                index += 1
            row_widths = [len(_split_table_row(item)) for item in lines[start:index]]
            if len(set(row_widths)) > 1:
                table_diagnostics.append(Diagnostic(
                    "TABLE_COLUMN_MISMATCH",
                    f"Table rows have inconsistent column counts: {row_widths}",
                    start + 1,
                ))
            continue
        if FENCE_OPEN_RE.match(lines[index]):
            index, _element, _diag = _consume_fence(lines, index)
            continue
        index += 1
    diagnostics.extend(table_diagnostics)
    for section in sections:
        for node in section.walk():
            if node.is_preamble and node.elements:
                diagnostics.append(Diagnostic("CONTENT_OUTSIDE_SECTION", "Content appears before the first section heading", node.line))
            if strict and not node.is_preamble:
                _validate_typed(node, diagnostics)
    if strict:
        names: dict[str, int] = {}
        for section in sections:
            for node in section.walk():
                if node.is_preamble:
                    continue
                key = node.name.strip().lower()
                if key in names:
                    diagnostics.append(Diagnostic("DUPLICATE_SECTION", f"Duplicate section: {node.name}", node.line))
                names[key] = node.line
    unique: list[Diagnostic] = []
    seen: set[tuple[str, str, int | None]] = set()
    for diagnostic in diagnostics:
        marker = (diagnostic.code, diagnostic.message, diagnostic.line)
        if marker not in seen:
            seen.add(marker)
            unique.append(diagnostic)
    messages = tuple(item.render() for item in unique)
    return ValidationResult(
        valid=not unique,
        sections=tuple(sections),
        errors=messages,
        diagnostics=tuple(unique),
        summary=summarize(document),
    )


def summarize(document: str) -> str:
    """Return a deterministic summary of sections and content elements."""
    sections = parse(document)
    if not sections:
        return "no sections declared"
    all_sections = [node for root in sections for node in root.walk() if not node.is_preamble]
    if not all_sections:
        return "no sections declared"
    top_level = sum(1 for root in sections if not root.is_preamble)
    nested = len(all_sections) - top_level
    elements = sum(len(node.elements) for node in all_sections)
    names = ", ".join(node.name for node in all_sections)
    return f"{len(all_sections)} sections: {top_level} top-level, {nested} nested; {elements} elements; {names}"
```

## Tests

### Input

```yaml
document: |
  ## Purpose

  A concise purpose paragraph.

  ## Inputs

  - name: string

  ## Workflow

  Ordered workflow steps are described here.
```

### Expected

```yaml
valid: true
sections: 3
elements: 3
```

### Test Cases

```python
from __future__ import annotations


def test_parse_basic_sections_and_elements():
    document = (
        "# Module Title\n\n"
        "## Purpose\n\n"
        "A concise purpose paragraph.\n\n"
        "## Inputs\n\n"
        "- name: string\n"
        "- count: number\n\n"
        "## Workflow\n\n"
        "```mermaid\nflowchart TD\n    A --> B\n```\n"
    )
    sections = parse(document)
    assert [section.name for section in sections] == ["Purpose", "Inputs", "Workflow"]
    assert sections[0].elements[0].kind == "paragraph"
    inputs = sections[1].elements[0]
    assert inputs.kind == "list"
    assert inputs.attrs["items"] == ["name: string", "count: number"]
    workflow = sections[2].elements[0]
    assert workflow.kind == "mermaid_block"
    assert workflow.attrs["language"] == "mermaid"
    assert "flowchart TD" in workflow.text


def test_nested_sections_and_heading_inside_fence():
    document = (
        "## Purpose\n\n"
        "Intro paragraph.\n\n"
        "### Details\n\n"
        "Nested paragraph.\n\n"
        "#### Deep\n\n"
        "Deep paragraph.\n\n"
        "## Workflow\n\n"
        "```markdown\n## Not A Section\n```\n\n"
        "After fence.\n"
    )
    sections = parse(document)
    assert [section.name for section in sections] == ["Purpose", "Workflow"]
    purpose = sections[0]
    assert [child.name for child in purpose.children] == ["Details"]
    assert purpose.children[0].children[0].name == "Deep"
    code = sections[1].elements[0]
    assert code.kind == "code_block"
    assert "## Not A Section" in code.text
    assert [element.kind for element in sections[1].elements] == ["code_block", "paragraph"]


def test_parse_table_blockquote_rule_tilde_fence():
    document = (
        "## Rules\n\n"
        "| Name | Type |\n"
        "|------|------|\n"
        "| mode | string |\n\n"
        "> Quoted line\n"
        "> second line\n\n"
        "---\n\n"
        "~~~python\nprint('ok')\n~~~\n"
    )
    section = parse(document)[0]
    kinds = [element.kind for element in section.elements]
    assert kinds == ["table", "blockquote", "horizontal_rule", "code_block"]
    table = section.elements[0]
    assert table.attrs["rows"][0] == ["Name", "Type"]
    assert table.attrs["rows"][2] == ["mode", "string"]
    assert section.elements[1].text == "Quoted line\nsecond line"
    assert section.elements[3].attrs["language"] == "python"


def test_parse_list_continuation_and_paragraphs():
    document = (
        "## Purpose\n"
        "Line one\n"
        "Line two\n\n"
        "## Items\n\n"
        "- first item\n"
        "  continued text\n"
        "* second item\n"
    )
    sections = parse(document)
    assert sections[0].elements[0].text == "Line one\nLine two"
    items = sections[1].elements[0].attrs["items"]
    assert items == ["first item continued text", "second item"]


def test_validate_valid_and_unclosed_fence():
    valid = validate("## Purpose\n\nText.\n\n## Inputs\n\n- name: string\n")
    assert valid.valid is True
    unclosed = validate("## Purpose\n\n```python\nprint(1)\n")
    assert unclosed.valid is False
    assert any(item.code == "UNCLOSED_FENCE" for item in unclosed.diagnostics)


def test_validate_malformed_heading_and_preamble():
    result = validate("Preamble text\n\n## Purpose\n\nText.\n\n##MissingSpace\n")
    codes = {item.code for item in result.diagnostics}
    assert "CONTENT_OUTSIDE_SECTION" in codes
    assert "MALFORMED_HEADING" in codes
    assert result.valid is False


def test_validate_table_column_mismatch():
    result = validate("## Inputs\n\n| Name | Type |\n|---|---|\n| only |\n")
    assert any(item.code == "TABLE_COLUMN_MISMATCH" for item in result.diagnostics)
    assert result.valid is False


def test_strict_typed_sections_valid():
    document = (
        "## Type\n\nmodule\n\n"
        "## Format\n\nvector\n\n"
        "## Scope\n\nworkspace\n\n"
        "## TTL\n\n24h\n\n"
        "## Edges\n\n- planner -> writer\n\n"
        "## Permissions\n\n- filesystem: read\n\n"
        "## Inputs\n\n- name: string\n"
    )
    result = validate(document, strict=True)
    assert result.valid is True
    assert result.errors == ()


def test_strict_typed_section_errors():
    document = (
        "## Type\n\ninvalid-type\n\n"
        "## Format\n\nunknown\n\n"
        "## Scope\n\nplanetary\n\n"
        "## TTL\n\nsoon\n\n"
        "## Edges\n\n- planner writer\n\n"
        "## Permissions\n\n- filesystem\n\n"
        "## Inputs\n\n- name\n"
    )
    result = validate(document, strict=True)
    codes = {item.code for item in result.diagnostics}
    assert "INVALID_TYPE" in codes
    assert "INVALID_FORMAT" in codes
    assert "INVALID_SCOPE" in codes
    assert "INVALID_TTL" in codes
    assert "INVALID_EDGE" in codes
    assert "INVALID_PERMISSION" in codes
    assert "INVALID_PORT" in codes
    assert result.valid is False


def test_strict_duplicate_sections():
    result = validate("## Purpose\n\nOne.\n\n## Purpose\n\nTwo.\n", strict=True)
    assert any(item.code == "DUPLICATE_SECTION" for item in result.diagnostics)


def test_summarize_and_empty():
    assert summarize("") == "no sections declared"
    summary = summarize("## Purpose\n\nText.\n\n## Inputs\n\n- x: int\n")
    assert summary.startswith("2 sections: 2 top-level, 0 nested; 2 elements;")
    assert "Purpose" in summary
    assert "Inputs" in summary


if __name__ == "__main__":
    tests = sorted(
        (name, obj) for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, test in tests:
        test()
    print(f"{len(tests)} section tests passed")
```

## Examples

### Parse and Validate Sections

```python
sample = (
    "# Demo\n\n"
    "## Purpose\n\n"
    "A concise purpose.\n\n"
    "## Inputs\n\n"
    "- name: string\n\n"
    "## Workflow\n\n"
    "```mermaid\nflowchart TD\n    A --> B\n```\n"
)
report = validate(sample, strict=True)
result = {
    "valid": report.valid,
    "summary": report.summary,
    "sections": [section.name for section in report.sections],
    "kinds": [element.kind for section in report.sections for element in section.elements],
}
print(report.summary)
```

### Expected Flow

```text
Document -> Headings and Blocks -> Nested Section Tree -> Validate -> Summarize -> Output
```

## Conformance

- Section headings use levels two through four and level-one titles are ignored as sections.
- Deeper headings nest under the current section; equal or lower headings close the current nest.
- Headings inside fenced code blocks are never treated as sections.
- Paragraphs, lists, code blocks, mermaid blocks, tables, blockquotes, and horizontal rules parse in source order.
- Table rows with inconsistent column counts produce diagnostics.
- Unclosed fences, malformed headings, invalid section names, and preamble content produce diagnostics.
- Strict mode validates Type, Format, Scope, TTL, Edges, Permissions, Inputs, Outputs, and duplicates.
- Parsing, validation, and summarization never execute code and never raise for malformed input.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| malformed heading | `MALFORMED_HEADING` | use `## Name` with a space after the marker |
| empty heading | `EMPTY_SECTION_NAME` | provide a section name |
| invalid section name | `INVALID_SECTION_NAME` | use letters, digits, underscores, spaces, and hyphens |
| content before first section | `CONTENT_OUTSIDE_SECTION` | start content under a section heading |
| unclosed code fence | `UNCLOSED_FENCE` | close the fence with the same character and length |
| inconsistent table | `TABLE_COLUMN_MISMATCH` | keep every row at the same column count |
| invalid strict value | `INVALID_TYPE`, `INVALID_FORMAT`, `INVALID_SCOPE`, `INVALID_TTL` | use a documented value |
| malformed edge/permission/port | `INVALID_EDGE`, `INVALID_PERMISSION`, `INVALID_PORT` | add `->` or `key: value` as required |
| duplicate section | `DUPLICATE_SECTION` | keep one section per heading in strict mode |

## Quick Reference

- Headings: `## Section`, `### Subsection`, `#### Detail`; `# Title` is ignored.
- Blocks: paragraphs, `-`/`*`/`+` lists, backtick/tilde code fences, mermaid fences, pipe tables, `>` quotes, and horizontal rules.
- Strict typed sections: Type, Format, Scope, TTL, Edges, Permissions, Inputs, Outputs.
- Entry points: `parse(document)`, `validate(document, strict=False)`, `summarize(document)`.

## Related Modules

- `grammar-codeblock`
- `grammar-inline`
- `grammar-frontmatter`
- `grammar-tokens`

## References

- `spec/grammar/section-grammar.bnf`
- `spec/grammar/codeblock-grammar.bnf`
- `spec/grammar/inline-grammar.bnf`
- `spec/grammar/frontmatter-grammar.bnf`
- `spec/grammar/ast-specification.md`
