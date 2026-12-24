---
# MAM Metadata
id: grammar-inline
name: Inline Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Defines the MAM inline element grammar: bold, italic, strikethrough, inline
  code, links, images, auto links, footnotes, citations, math, HTML entities,
  escape sequences, and plain text.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - inline

capabilities:
  - parse
  - validate
  - summarize

permissions:
  filesystem:
    - read
---

# Inline Grammar

## Purpose

Defines and validates inline Markdown elements permitted inside MAM section
content. The reference parser recognises formatting delimiters, code spans,
links and images with titles, auto links, footnotes, citations, inline and
display math, LaTeX environments, HTML entities, optional escapes, and plain
text. It also parses footnote and citation definitions.

The implementation uses only the Python standard library, is deterministic,
and performs no network or filesystem side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | Inline text or definition lines to parse or validate |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| elements | list | Parsed inline elements in source order |
| definitions | list | Parsed footnote and citation definitions |
| valid | bool | True when no syntax or semantic diagnostics exist |
| errors | list | Rendered diagnostics |
| diagnostics | list | Structured diagnostics with stable codes and positions |
| summary | string | Deterministic summary of inline elements |

## Capabilities

### parse

Parse inline text into a sequence of `InlineElement` records. Formatting
elements keep nested children, links keep destination and optional title,
images keep alt children and destination, and code/math elements keep literal
content. Consecutive plain characters are merged into one plain text element.

### validate

Report unclosed formatting delimiters, unclosed code spans or math, invalid
link destinations, malformed definitions, duplicate footnote or citation
identifiers, unknown named HTML entities, invalid numeric entities, and
malformed citation fields. Validation never raises.

### summarize

Return element counts by kind, such as `5 inline elements: bold 1, italic 1,
link 1, plain_text 2`. Empty text summarizes as `no inline elements`.

## Rules

- Backslash escapes any documented punctuation character and emits an `escape` element.
- Code spans use backtick runs; a matching run closes the span.
- Inline math uses `$...$`; display math uses `$$...$$`; LaTeX environments use `\begin{name}...\end{name}`.
- Bold uses `**...**`, italic uses `*...*`, bold-italic uses `***...***`, and strikethrough uses `~~...~~`.
- Formatting content is parsed recursively for nested inline elements.
- Links use `[text](https://example.com)` with an optional quoted title; images use `![alt](https://example.com/image.png)`.
- Auto links use `<https://...>` or `<mailto:...>`; email addresses must contain `@`.
- Footnote references use `[^id]`; definitions use `[^id]: text`.
- Citation references use `[@key]`; definitions use `[@key]: title=..., author=..., year=...`.
- Named HTML entities are limited to the documented set; numeric entities accept decimal and hex forms.
- Math environment names are equations, align, gather, multline, and array.
- Empty or malformed delimiters are reported as diagnostics instead of raising.
- Validation and parsing never mutate external state.

## Workflow

```mermaid
flowchart TD
    A[Inline Text] --> B[Scan Next Token]
    B --> C{Escape, Code, or Math?}
    C -->|Yes| D[Emit Literal Element]
    C -->|No| E{Link, Image, or Reference?}
    E -->|Yes| F[Parse Target and Children]
    E -->|No| G{Formatting Delimiter?}
    G -->|Yes| H[Find Matching Delimiter]
    G -->|No| I[Emit Plain Text or Entity]
    H --> J{Closed?}
    J -->|No| K[Record Unclosed Diagnostic]
    J -->|Yes| L[Parse Nested Children]
    D --> M[Continue Scan]
    F --> M
    I --> M
    K --> M
    L --> M
    M --> N[Validate URLs, Entities, Definitions]
    N --> O[Summarize and Output]
```

## Python

```python
"""Reference implementation of the MAM inline element grammar."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Sequence

ESCAPABLE = frozenset("\\`*_{}[]()#+-.!|~@$\"'<>&")
NAMED_ENTITIES = frozenset({
    "amp", "lt", "gt", "quot", "apos", "nbsp", "copy", "reg", "trade",
    "mdash", "ndash",
})
MATH_ENVIRONMENTS = frozenset({"equation", "align", "gather", "multline", "array"})
CITATION_FIELDS = frozenset({"title", "author", "year", "url", "doi"})
FOOTNOTE_REF_RE = re.compile(r"^\[\^([A-Za-z0-9_]+)\]")
CITATION_REF_RE = re.compile(r"^\[@([A-Za-z0-9_.-]+)\]")
ENTITY_RE = re.compile(r"^&(?:#(\d+)|#x([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]+));")
AUTOLINK_RE = re.compile(r"^<(?P<target>(?:https?|ftps?)://[^\s<>]+|mailto:[^\s<>]+)>")
EMAIL_AUTOLINK_RE = re.compile(r"^<(?P<email>[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>")
EMAIL_RE = re.compile(r"^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
ABSOLUTE_URL_RE = re.compile(r"^(?:https?|ftps?)://[A-Za-z0-9.-]+(?::\d+)?(?:/[^\s]*)?$")
RELATIVE_URL_RE = re.compile(r"^(?:/[^\s]*|[A-Za-z0-9._~-]+(?:/[A-Za-z0-9._~-]+)*(?:\?[^\s]*)?|#[^\s]*)$")
MAILTO_RE = re.compile(r"^mailto:([A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$")
FOOTNOTE_DEF_RE = re.compile(r"^\[\^([A-Za-z0-9_]+)\]:\s*(.+?)\s*$")
CITATION_DEF_RE = re.compile(r"^\[@([A-Za-z0-9_.-]+)\]:\s*(.*?)\s*$")
TARGET_RE = re.compile(
    r"^\s*(?P<dest><[^>]*>|\S+?)(?:\s+(?P<title>\"[^\"]*\"|'[^']*'))?\s*$"
)
MATH_BLOCK_RE = re.compile(r"^\\begin\{(?P<env>[A-Za-z]+)\}")


@dataclass(frozen=True)
class Diagnostic:
    """Structured inline or definition validation finding."""

    code: str
    message: str
    position: int | None = None

    def render(self) -> str:
        return f"{self.message} (at {self.position})" if self.position is not None else self.message


@dataclass(frozen=True)
class InlineElement:
    """One parsed inline element."""

    kind: str
    raw: str
    text: str = ""
    destination: str = ""
    title: str = ""
    children: tuple["InlineElement", ...] = ()
    position: int = 0


@dataclass(frozen=True)
class Definition:
    """Parsed footnote or citation definition."""

    kind: str
    identifier: str
    details: Any
    raw: str
    line: int


@dataclass(frozen=True)
class ValidationResult:
    """Result of validating inline text and definitions."""

    valid: bool
    elements: tuple[InlineElement, ...]
    definitions: tuple[Definition, ...]
    errors: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    summary: str


def _merge_plain(elements: list[InlineElement]) -> list[InlineElement]:
    merged: list[InlineElement] = []
    for element in elements:
        if element.kind == "plain_text" and merged and merged[-1].kind == "plain_text":
            previous = merged[-1]
            merged[-1] = InlineElement(
                "plain_text",
                previous.raw + element.raw,
                previous.text + element.text,
                position=previous.position,
            )
        else:
            merged.append(element)
    return merged


def _is_escaped(text: str, index: int) -> bool:
    count = 0
    cursor = index - 1
    while cursor >= 0 and text[cursor] == "\\":
        count += 1
        cursor -= 1
    return count % 2 == 1


def _find_delimiter(text: str, needle: str, start: int, end: int) -> int:
    position = text.find(needle, start, end)
    while position != -1 and _is_escaped(text, position):
        position = text.find(needle, position + len(needle), end)
    return position


def _find_format_close(text: str, delimiter: str, start: int, end: int) -> int:
    position = _find_delimiter(text, delimiter, start, end)
    if delimiter == "**" and position != -1 and text.startswith("***", position):
        inner_stars = text[start:position].count("*")
        if inner_stars % 2 == 1 and not _is_escaped(text, position + 1):
            return position + 1
    return position


def _valid_url(value: str) -> bool:
    if ABSOLUTE_URL_RE.match(value):
        return True
    if MAILTO_RE.match(value):
        return True
    return bool(RELATIVE_URL_RE.match(value) and not value.startswith("//"))


def _parse_target(text: str, open_index: int, end: int) -> tuple[str, str, int] | None:
    if open_index >= end or text[open_index] != "(":
        return None
    depth = 0
    cursor = open_index
    while cursor < end:
        char = text[cursor]
        if char == "\\":
            cursor += 2
            continue
        if char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                inside = text[open_index + 1:cursor]
                match = TARGET_RE.match(inside)
                if not match:
                    return None
                destination = match.group("dest")
                if destination.startswith("<") and destination.endswith(">"):
                    destination = destination[1:-1]
                title = (match.group("title") or "")[1:-1]
                return destination, title, cursor + 1
        cursor += 1
    return None


class _Scanner:
    def __init__(self, text: str, diagnostics: list[Diagnostic]) -> None:
        self.text = text
        self.diagnostics = diagnostics

    def scan(self, start: int, end: int) -> list[InlineElement]:
        elements: list[InlineElement] = []
        index = start
        while index < end:
            char = self.text[index]
            if char == "\\" and index + 1 < end and self.text[index + 1] in ESCAPABLE:
                elements.append(InlineElement("escape", self.text[index:index + 2], self.text[index + 1], position=index))
                index += 2
                continue
            if char == "`":
                run = 1
                while index + run < end and self.text[index + run] == "`":
                    run += 1
                delimiter = "`" * run
                close = self.text.find(delimiter, index + run, end)
                if close == -1:
                    self.diagnostics.append(Diagnostic("UNCLOSED_CODE", "Unclosed inline code span", index))
                    elements.append(InlineElement("plain_text", delimiter, delimiter, position=index))
                    index += run
                else:
                    raw = self.text[index:close + run]
                    content = self.text[index + run:close]
                    elements.append(InlineElement("inline_code", raw, content.strip(" "), position=index))
                    index = close + run
                continue
            if char == "$":
                if self.text.startswith("$$", index):
                    close = self.text.find("$$", index + 2, end)
                    if close == -1:
                        self.diagnostics.append(Diagnostic("UNCLOSED_MATH", "Unclosed display math", index))
                        elements.append(InlineElement("plain_text", "$$", "$$", position=index))
                        index += 2
                    else:
                        elements.append(InlineElement("math_display", self.text[index:close + 2], self.text[index + 2:close], position=index))
                        index = close + 2
                    continue
                close = _find_delimiter(self.text, "$", index + 1, end)
                if close == -1:
                    self.diagnostics.append(Diagnostic("UNCLOSED_MATH", "Unclosed inline math", index))
                    elements.append(InlineElement("plain_text", "$", "$", position=index))
                    index += 1
                else:
                    elements.append(InlineElement("math_inline", self.text[index:close + 1], self.text[index + 1:close], position=index))
                    index = close + 1
                continue
            if char == "\\" and self.text.startswith("\\begin{", index):
                block_match = MATH_BLOCK_RE.match(self.text[index:end])
                if block_match:
                    environment = block_match.group("env")
                    end_marker = f"\\end{{{environment}}}"
                    close = self.text.find(end_marker, index + block_match.end(), end)
                    if environment not in MATH_ENVIRONMENTS:
                        self.diagnostics.append(Diagnostic("INVALID_MATH_ENV", f"Unknown math environment: {environment}", index))
                    if close == -1:
                        self.diagnostics.append(Diagnostic("UNCLOSED_MATH", f"Unclosed math environment: {environment}", index))
                        elements.append(InlineElement("plain_text", self.text[index:index + block_match.end()], position=index))
                        index += block_match.end()
                    else:
                        raw = self.text[index:close + len(end_marker)]
                        content = self.text[index + block_match.end():close]
                        elements.append(InlineElement("math_block", raw, content, position=index))
                        index = close + len(end_marker)
                    continue
            if char == "!" and index + 1 < end and self.text[index + 1] == "[":
                parsed = self._parse_bracket(index + 1, end, image=True)
                if parsed is not None:
                    elements.append(parsed)
                    index = parsed.position + len(parsed.raw)
                    continue
            if char == "[":
                footnote = FOOTNOTE_REF_RE.match(self.text[index:end])
                if footnote:
                    raw = footnote.group(0)
                    elements.append(InlineElement("footnote_ref", raw, footnote.group(1), position=index))
                    index += len(raw)
                    continue
                citation = CITATION_REF_RE.match(self.text[index:end])
                if citation:
                    raw = citation.group(0)
                    elements.append(InlineElement("citation_ref", raw, citation.group(1), position=index))
                    index += len(raw)
                    continue
                parsed = self._parse_bracket(index, end, image=False)
                if parsed is not None:
                    elements.append(parsed)
                    index = parsed.position + len(parsed.raw)
                    continue
            if char == "<":
                auto = AUTOLINK_RE.match(self.text[index:end])
                if auto:
                    raw = auto.group(0)
                    target = auto.group("target")
                    if target.startswith("mailto:"):
                        elements.append(InlineElement(
                            "auto_email", raw, target[7:], destination=target, position=index))
                    else:
                        elements.append(InlineElement("auto_link", raw, target, destination=target, position=index))
                    index += len(raw)
                    continue
                email = EMAIL_AUTOLINK_RE.match(self.text[index:end])
                if email:
                    raw = email.group(0)
                    address = email.group("email")
                    elements.append(InlineElement("auto_email", raw, address, destination=f"mailto:{address}", position=index))
                    index += len(raw)
                    continue
            if char == "&":
                entity = ENTITY_RE.match(self.text[index:end])
                if entity:
                    raw = entity.group(0)
                    if entity.group(1) is not None:
                        codepoint = int(entity.group(1))
                        if codepoint < 1 or codepoint > 0x10FFFF:
                            self.diagnostics.append(Diagnostic("INVALID_ENTITY", f"Invalid decimal entity: {raw}", index))
                    elif entity.group(2) is not None:
                        codepoint = int(entity.group(2), 16)
                        if codepoint < 1 or codepoint > 0x10FFFF:
                            self.diagnostics.append(Diagnostic("INVALID_ENTITY", f"Invalid hex entity: {raw}", index))
                    elif entity.group(3) not in NAMED_ENTITIES:
                        self.diagnostics.append(Diagnostic("UNKNOWN_ENTITY", f"Unknown named entity: {raw}", index))
                    elements.append(InlineElement("html_entity", raw, raw, position=index))
                    index += len(raw)
                    continue
            matched_format = False
            for delimiter, kind in (("***", "bold_italic"), ("**", "bold"), ("~~", "strikethrough"), ("*", "italic")):
                if self.text.startswith(delimiter, index):
                    close = _find_format_close(self.text, delimiter, index + len(delimiter), end)
                    if close != -1 and close > index + len(delimiter):
                        inner = self.scan(index + len(delimiter), close)
                        raw = self.text[index:close + len(delimiter)]
                        elements.append(InlineElement(
                            kind, raw, self.text[index + len(delimiter):close],
                            children=tuple(inner), position=index,
                        ))
                        index = close + len(delimiter)
                        matched_format = True
                        break
                    self.diagnostics.append(Diagnostic("UNCLOSED_DELIMITER", f"Unclosed delimiter: {delimiter}", index))
                    elements.append(InlineElement("plain_text", delimiter, delimiter, position=index))
                    index += len(delimiter)
                    matched_format = True
                    break
            if matched_format:
                continue
            elements.append(InlineElement("plain_text", char, char, position=index))
            index += 1
        return _merge_plain(elements)

    def _parse_bracket(self, index: int, end: int, image: bool) -> InlineElement | None:
        close_text = self.text.find("]", index + 1, end)
        if close_text == -1:
            return None
        target = _parse_target(self.text, close_text + 1, end)
        if target is None:
            return None
        destination, title, after = target
        inner = self.scan(index + 1, close_text)
        raw = self.text[index:after]
        kind = "image" if image else "link"
        if image:
            raw = "!" + raw
        return InlineElement(kind, raw, self.text[index + 1:close_text],
                             destination=destination, title=title,
                             children=tuple(inner), position=index - 1 if image else index)


def parse(document: str) -> list[InlineElement]:
    """Parse inline elements from *document* in source order."""
    diagnostics: list[Diagnostic] = []
    return _Scanner(document, diagnostics).scan(0, len(document))


def _parse_citation_details(details: str, line: int, diagnostics: list[Diagnostic]) -> dict[str, str]:
    parsed: dict[str, str] = {}
    for part in details.split(","):
        if "=" not in part:
            diagnostics.append(Diagnostic("INVALID_CITATION_FIELD", f"Malformed citation field: {part.strip()}", line))
            continue
        key, value = part.split("=", 1)
        key = key.strip().lower()
        value = value.strip().strip('"').strip("'")
        if key not in CITATION_FIELDS:
            diagnostics.append(Diagnostic("UNKNOWN_CITATION_FIELD", f"Unknown citation field: {key}", line))
            continue
        if key in parsed:
            diagnostics.append(Diagnostic("DUPLICATE_CITATION_FIELD", f"Duplicate citation field: {key}", line))
            continue
        parsed[key] = value
    return parsed


def parse_definitions(document: str) -> list[Definition]:
    """Parse footnote and citation definition lines."""
    definitions: list[Definition] = []
    for line_no, raw in enumerate(document.replace("\r\n", "\n").split("\n"), 1):
        stripped = raw.strip()
        footnote = FOOTNOTE_DEF_RE.match(stripped)
        if footnote:
            definitions.append(Definition("footnote_def", footnote.group(1), footnote.group(2), stripped, line_no))
            continue
        citation = CITATION_DEF_RE.match(stripped)
        if citation:
            parsed: dict[str, str] = {}
            for part in citation.group(2).split(","):
                if "=" in part:
                    key, value = part.split("=", 1)
                    parsed[key.strip().lower()] = value.strip().strip('"').strip("'")
            definitions.append(Definition("citation_def", citation.group(1), parsed, stripped, line_no))
    return definitions


def validate(document: str) -> ValidationResult:
    """Validate inline syntax, URLs, entities, and definitions."""
    diagnostics: list[Diagnostic] = []
    elements = _Scanner(document, diagnostics).scan(0, len(document))
    for element in _walk(elements):
        if element.kind in {"link", "image"}:
            if not _valid_url(element.destination):
                diagnostics.append(Diagnostic("INVALID_URL", f"Invalid link destination: {element.destination}", element.position))
            if element.title and any(ord(char) < 32 for char in element.title):
                diagnostics.append(Diagnostic("INVALID_TITLE", "Link title contains control characters", element.position))
        if element.kind == "auto_link" and not _valid_url(element.destination):
            diagnostics.append(Diagnostic("INVALID_URL", f"Invalid auto link destination: {element.destination}", element.position))
        if element.kind == "footnote_ref" and not re.fullmatch(r"[A-Za-z0-9_]+", element.text):
            diagnostics.append(Diagnostic("INVALID_FOOTNOTE", f"Invalid footnote identifier: {element.text}", element.position))
        if element.kind == "citation_ref" and not re.fullmatch(r"[A-Za-z0-9_.-]+", element.text):
            diagnostics.append(Diagnostic("INVALID_CITATION", f"Invalid citation key: {element.text}", element.position))
    definitions = parse_definitions(document)
    seen: set[tuple[str, str]] = set()
    for definition in definitions:
        marker = (definition.kind, definition.identifier)
        if marker in seen:
            diagnostics.append(Diagnostic("DUPLICATE_DEFINITION", f"Duplicate {definition.kind}: {definition.identifier}", definition.line))
        seen.add(marker)
        if definition.kind == "citation_def":
            raw_details = definition.raw.split(":", 1)[1].strip() if ":" in definition.raw else ""
            parsed = _parse_citation_details(raw_details, definition.line, diagnostics)
            if not parsed:
                diagnostics.append(Diagnostic("INVALID_CITATION_DEF", f"Citation definition has no fields: {definition.identifier}", definition.line))
    unique: list[Diagnostic] = []
    seen_diag: set[tuple[str, str, int | None]] = set()
    for diagnostic in diagnostics:
        marker = (diagnostic.code, diagnostic.message, diagnostic.position)
        if marker not in seen_diag:
            seen_diag.add(marker)
            unique.append(diagnostic)
    messages = tuple(item.render() for item in unique)
    return ValidationResult(
        valid=not unique,
        elements=tuple(elements),
        definitions=tuple(definitions),
        errors=messages,
        diagnostics=tuple(unique),
        summary=summarize(document),
    )


def _walk(elements: Sequence[InlineElement]) -> list[InlineElement]:
    result: list[InlineElement] = []
    for element in elements:
        result.append(element)
        result.extend(_walk(element.children))
    return result


def summarize(document: str) -> str:
    """Return a deterministic summary of inline element counts."""
    elements = parse(document)
    if not elements:
        return "no inline elements"
    counts: dict[str, int] = {}
    for element in _walk(elements):
        counts[element.kind] = counts.get(element.kind, 0) + 1
    ordered = ", ".join(f"{kind} {counts[kind]}" for kind in sorted(counts))
    return f"{sum(counts.values())} inline elements: {ordered}"
```

## Tests

### Input

```yaml
document: "**bold** and [link](https://example.com) with $x + y$"
```

### Expected

```yaml
valid: true
elements: bold, plain_text, link, math_inline
```

### Test Cases

```python
from __future__ import annotations


def test_parse_formatting_and_nested():
    elements = parse("plain **bold *italic*** ~~gone~~ `code`")
    kinds = [item.kind for item in elements]
    assert "bold" in kinds
    assert "strikethrough" in kinds
    assert "inline_code" in kinds
    bold = next(item for item in elements if item.kind == "bold")
    assert any(child.kind == "italic" for child in bold.children)


def test_parse_bold_italic_and_escapes():
    elements = parse("***both*** \\*literal\\*")
    assert any(item.kind == "bold_italic" for item in elements)
    assert any(item.kind == "escape" and item.text == "*" for item in elements)


def test_parse_code_spans():
    plain = parse("`simple`")
    assert plain[0].kind == "inline_code"
    assert plain[0].text == "simple"
    extended = parse("``code with ` backtick``")
    assert extended[0].kind == "inline_code"
    assert "`" in extended[0].text


def test_parse_links_images_titles_and_nested():
    elements = parse(
        '[**bold** link](https://example.com/path "Example") '
        '![alt *text*](/img/logo.png "Logo")'
    )
    link = next(item for item in elements if item.kind == "link")
    image = next(item for item in elements if item.kind == "image")
    assert link.destination == "https://example.com/path"
    assert link.title == "Example"
    assert any(child.kind == "bold" for child in link.children)
    assert image.destination == "/img/logo.png"
    assert image.title == "Logo"
    assert any(child.kind == "italic" for child in image.children)


def test_parse_auto_links_emails_and_plain():
    elements = parse("<https://example.com> <mailto:dev@example.com>")
    assert elements[0].kind == "auto_link"
    assert any(item.kind == "auto_email" for item in elements)
    email_only = parse("<dev@example.com>")
    assert email_only[0].kind == "auto_email"
    assert email_only[0].destination == "mailto:dev@example.com"


def test_parse_entities_and_math():
    elements = parse("&amp; &#65; &#x41; $x + y$ $$z$$")
    assert sum(1 for item in elements if item.kind == "html_entity") == 3
    assert any(item.kind == "math_inline" and item.text == "x + y" for item in elements)
    assert any(item.kind == "math_display" and item.text == "z" for item in elements)


def test_parse_math_block_environment():
    elements = parse("\\begin{equation}a = b\\end{equation}")
    assert elements[0].kind == "math_block"
    assert elements[0].text == "a = b"


def test_parse_references_and_definitions():
    elements = parse("See [^note] and [@knuth]")
    assert [item.kind for item in elements if item.kind != "plain_text"] == [
        "footnote_ref", "citation_ref"]
    definitions = parse_definitions(
        "[^note]: Footnote text\n"
        "[@knuth]: title=\"The Art\", author=Knuth, year=1968"
    )
    assert definitions[0].kind == "footnote_def" and definitions[0].identifier == "note"
    assert definitions[1].kind == "citation_def"
    assert definitions[1].details == {"title": "The Art", "author": "Knuth", "year": "1968"}


def test_validate_valid_document():
    result = validate(
        "**bold** [link](https://example.com \"Title\") [^n] [@cite] &amp; $x$"
    )
    assert result.valid is True
    assert result.errors == ()


def test_validate_unclosed_delimiters_and_code():
    result = validate("**bold and `code and $math")
    codes = {item.code for item in result.diagnostics}
    assert "UNCLOSED_DELIMITER" in codes
    assert "UNCLOSED_CODE" in codes
    assert "UNCLOSED_MATH" in codes
    assert result.valid is False


def test_validate_bad_urls_and_entities():
    result = validate("[bad](:::) &unknown; &#0; &bogus;")
    codes = {item.code for item in result.diagnostics}
    assert "INVALID_URL" in codes
    assert "UNKNOWN_ENTITY" in codes
    assert "INVALID_ENTITY" in codes
    assert result.valid is False


def test_validate_definitions():
    result = validate(
        "[^a]: first\n"
        "[^a]: duplicate\n"
        "[@x]: title=One, title=Two, bogus=Three\n"
        "[@empty]:"
    )
    codes = [item.code for item in result.diagnostics]
    assert "DUPLICATE_DEFINITION" in codes
    assert "DUPLICATE_CITATION_FIELD" in codes
    assert "UNKNOWN_CITATION_FIELD" in codes


def test_summarize_and_empty():
    assert summarize("") == "no inline elements"
    summary = summarize("**bold** [x](https://example.com)")
    assert summary.startswith("5 inline elements:")
    assert "bold 1" in summary
    assert "link 1" in summary


if __name__ == "__main__":
    tests = sorted(
        (name, obj) for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, test in tests:
        test()
    print(f"{len(tests)} inline tests passed")
```

## Examples

### Parse Inline Markup

```python
sample = "**bold** and [docs](https://example.com) with `code` and $x + y$"
report = validate(sample)
result = {
    "valid": report.valid,
    "summary": report.summary,
    "kinds": [element.kind for element in report.elements],
}
print(report.summary)
```

### Expected Flow

```text
Inline Text -> Scan Elements -> Parse Links/Formatting/Math -> Validate -> Summarize -> Output
```

## Conformance

- Formatting supports bold, italic, bold-italic, and strikethrough with nested inline children.
- Code spans use matching backtick runs; unclosed runs produce `UNCLOSED_CODE`.
- Inline math, display math, and LaTeX environments are recognized and validated.
- Links and images parse destinations and optional quoted titles.
- Auto links and email auto links require valid targets.
- Footnote references and citation references use the documented identifiers.
- Named HTML entities are restricted to the documented set; numeric entities must be valid.
- Escapes cover the documented punctuation characters.
- Unclosed delimiters, invalid URLs, malformed definitions, and duplicate definitions produce deterministic diagnostics.
- Parsing, validation, and summarization never perform external side effects.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| unclosed bold/italic/strike | `UNCLOSED_DELIMITER` | add the matching delimiter |
| unclosed code span | `UNCLOSED_CODE` | add matching backticks |
| unclosed math | `UNCLOSED_MATH` | close `$`, `$$`, or `\end{env}` |
| unknown math environment | `INVALID_MATH_ENV` | use equation, align, gather, multline, or array |
| invalid link destination | `INVALID_URL` | use an absolute, relative, or mailto URL |
| invalid numeric entity | `INVALID_ENTITY` | use a valid Unicode code point |
| unknown named entity | `UNKNOWN_ENTITY` | use a documented named entity |
| malformed citation field | `INVALID_CITATION_FIELD` | use `key=value` comma-separated fields |
| duplicate definition | `DUPLICATE_DEFINITION` | keep one definition per identifier |

## Quick Reference

- Formatting: `**bold**`, `*italic*`, `***both***`, `~~strike~~`, `` `code` ``.
- Links: `[text](https://example.com "title")`; images: `![alt](https://example.com/a.png "title")`.
- Auto links: `<https://example.com>`, `<user@example.com>`.
- References: `[^footnote]`, `[@citation]`.
- Math: `$inline$`, `$$display$$`, `\begin{equation}...\end{equation}`.
- Entities: `&amp;`, `&#65;`, `&#x41;`; escapes: `\*`, `` \` ``, `\[`.
- Entry points: `parse(text)`, `validate(text)`, `summarize(text)`, `parse_definitions(text)`.

## Related Modules

- `grammar-tokens`
- `grammar-section`
- `grammar-codeblock`
- `grammar-frontmatter`

## References

- `spec/grammar/inline-grammar.bnf`
- `spec/grammar/section-grammar.bnf`
- `spec/grammar/token-reference.md`
- `spec/grammar/ast-specification.md`
