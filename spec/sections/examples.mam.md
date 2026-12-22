---
# MAM Metadata
id: section-examples
name: Examples Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Examples section of the MAM source format. The section carries
  usage demonstrations, sample code, and practical illustrations of how a
  module works.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - examples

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

# Examples Section

## Purpose

Defines the Examples section of the MAM specification and provides a complete,
standard-library reference implementation for extracting, validating, and
documenting it. The section carries usage demonstrations, sample code, expected
outputs, assertions, and schema-shaped content blocks that show how a module
works in practice.

The implementation aligns with `examples.md` and
`examples.schema.json`. It extracts fenced code examples from the exact
`## Examples` section while ignoring headings inside fences, associates
subheadings and prose with each example, captures expected output blocks,
validates syntax and missing imports for Python examples, reports placeholder
data as warnings, validates structured assertion and content-block mappings,
and renders deterministic Markdown documentation. It never executes example
code, never accesses the network, and never mutates the filesystem.

The module offers both Markdown-level and schema-level entry points:

1. **Section layer** - `extract_examples`, `parse_examples_section`,
   `validate_examples_section`, `validate_examples`, and `document_examples`
   operate on Markdown source or extracted code blocks.
2. **Schema layer** - `validate_assertion`, `validate_code_block`, and
   `validate_section_document` validate mappings that follow the JSON Schema
   definitions for Examples content blocks, assertions, and groups.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing an Examples section |
| examples | list | No | Example code blocks (strings, mappings, or ExampleCodeBlock records) to validate or document directly |
| code | string | No | Single source snippet for syntax, import, or error-handling checks |
| language | string | No | Language identifier used for syntax validation; defaults to `python` |
| block | object | No | Schema-shaped code block mapping for structural validation |
| document | object | No | Schema-shaped Examples section mapping with content blocks |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| examples | list | Extracted example code blocks with language, title, description, and output |
| valid | bool | True when the validation report contains no errors |
| errors | list | Error message strings or structured error diagnostics |
| warnings | list | Non-fatal diagnostics such as placeholders or duplicate blocks |
| diagnostics | list | Findings with severity, stable code, message, and line number |
| document | string | Deterministic Markdown documentation fragment rendered from examples |

## Capabilities

### extract

Finds the exact `## Examples` section outside fenced code, ignores outer
markdown headings and nested fences, extracts fenced code blocks, binds the
nearest subheading as the title, binds the preceding prose paragraph as the
description, captures expected output fences or inline output labels, and
records source line numbers. Unlabeled and output-only fences are not treated
as examples unless they carry an invalid missing language.

### validate

Validates Python and JSON/TOML syntax, checks balanced delimiters for other
languages, detects undefined names as missing imports, identifies error
handling, validates assertion types and regular expressions, checks schema
shapes for content blocks and example groups, reports placeholder text and
duplicate blocks as warnings, and emits stable diagnostic codes. Equivalent to
the original `validate_syntax`, `check_imports`, `has_error_handling`, and
`validate_examples` operations plus structured section validation.

### document

Renders extracted examples into a deterministic Markdown fragment with
subheadings, descriptions, fenced code, expected output blocks, and an
assertion summary. Output order is preserved and content is not executed.

## Rules

- The section MUST use the exact heading `## Examples` and appear at most once.
- Headings inside fenced code blocks MUST NOT terminate the section.
- Every example MUST use a fenced code block with a non-empty language in the
  schema enum: python, py, javascript, js, typescript, ts, rust, go, shell,
  bash, zsh, powershell, yaml, json, toml, sql, ruby, java, c, or cpp.
- Example code MUST be syntactically valid for its language.
- Python examples MUST include all necessary imports or top-level definitions.
- Expected output SHOULD be shown in a fenced block after an `Output:` or
  `Expected output:` label, or as inline text after that label.
- Examples SHOULD start simple and progress to advanced usage.
- Examples MUST use realistic data and SHOULD NOT contain placeholder tokens
  such as `foo`, `bar`, `baz`, `lorem`, `ipsum`, `TODO`, `FIXME`, or `xxx`.
- Each example SHOULD explain what it demonstrates through its subheading or
  description paragraph.
- Assertions MUST use one of the schema types: `equals`, `contains`, `matches`,
  `throws`, `exit_code`, `output_contains`, or `output_matches`.
- Regular-expression assertions MUST contain valid patterns.
- Code block mappings MUST include `type: codeblock`, `language`, and a
  non-empty `value`; optional fields MUST have schema-compatible types.
- Section document mappings MUST include `type: section`, `name: Examples`, and
  a non-empty `content` array of valid content blocks.
- Validation MUST NOT execute example code and MUST NOT access the network or
  modify files.
- Diagnostics and rendered documentation MUST be deterministic for identical
  input.

### Content Block Types

| Block Type | Required Fields | Purpose |
|------------|-----------------|---------|
| `heading` | `type`, `value` | Subheading inside the section; level 1-6 |
| `paragraph` | `type`, `value` | Explanatory prose with non-empty text |
| `list` | `type`, `items` | Non-empty list of strings or item objects |
| `table` | `type`, `headers`, `rows` | Table with non-empty headers and rows |
| `codeblock` | `type`, `language`, `value` | Example code with optional metadata |
| `example-group` | `type`, `title`, `examples` | Related examples with optional setup and teardown |

### Diagnostic Codes

| Code | Severity | Meaning |
|------|----------|---------|
| `EX-MISSING` | error | No exact `## Examples` heading found |
| `EX-HEADING` | error | Near-miss heading such as `## Example` |
| `EX-DUPLICATE` | error | More than one Examples section |
| `EX-EMPTY` | error | Section contains no examples or code block is empty |
| `EX-LANGUAGE` | error | Missing or unsupported example language |
| `EX-SYNTAX` | error | Invalid syntax or unbalanced delimiters |
| `EX-IMPORT` | error | Python name used without import or definition |
| `EX-ASSERTION-TYPE` | error | Unknown assertion type |
| `EX-ASSERTION-EXPECTED` | error | Required assertion expected value missing |
| `EX-ASSERTION-REGEX` | error | Invalid regular expression in assertion |
| `EX-ASSERTION-DESCRIPTION` | error | Assertion description is not a string |
| `EX-REQUIRED` | error | Required schema field missing |
| `EX-TYPE` | error | Schema field has wrong type or value |
| `EX-BLOCK-TYPE` | error | Unsupported schema content block type |
| `EX-TABLE-ROW` | error | Table row width differs from header width |
| `EX-GROUP` | error | Example group missing examples or has non-code children |
| `EX-PLACEHOLDER` | warning | Example contains placeholder-style text |
| `EX-DUPLICATE-BLOCK` | warning | Same language and code appear more than once |

## Workflow

```mermaid
flowchart TD
    A[MAM Content or Schema Mapping] --> B[Locate Examples Section]
    B --> C{Heading Exact and Unique}
    C -->|No| D[Report EX-MISSING or EX-HEADING or EX-DUPLICATE]
    C -->|Yes| E[Scan Outside Fences]
    E --> F[Extract Fenced Blocks and Context]
    F --> G{Build ExampleCodeBlock List}
    G -->|None| H[Report EX-EMPTY]
    G -->|Yes| I[Validate Languages and Syntax]
    I --> J[Check Python Imports and Placeholders]
    J --> K[Validate Assertions and Schema Shapes]
    K --> L[Render Documentation Fragment]
    L --> M[Return Report and Output]
    D --> M
    H --> M
```

## Python

```python
"""Reference implementation for the MAM Examples section (stdlib only)."""

import ast
import builtins
from dataclasses import dataclass, field, replace
import json
import re
import symtable
import tomllib
from typing import Any, Iterable, Mapping

SCHEMA_LANGUAGES = frozenset({
    "python", "py", "javascript", "js", "typescript", "ts", "rust", "go",
    "shell", "bash", "zsh", "powershell", "yaml", "json", "toml", "sql",
    "ruby", "java", "c", "cpp",
})
OUTPUT_LANGUAGES = frozenset({"", "text", "output", "console", "plaintext"})
PYTHON_LANGUAGES = frozenset({"python", "py"})
ASSERTION_TYPES = frozenset({
    "equals", "contains", "matches", "throws", "exit_code",
    "output_contains", "output_matches",
})
REGEX_ASSERTIONS = frozenset({"matches", "output_matches"})
EXPECTED_REQUIRED = frozenset({
    "equals", "contains", "matches", "exit_code",
    "output_contains", "output_matches",
})
BUILTIN_NAMES = frozenset(dir(builtins)) | frozenset({
    "__name__", "__file__", "__doc__", "__package__", "__spec__",
    "__annotations__", "__builtins__",
})
PLACEHOLDER_RE = re.compile(
    r"(?i)\b(foo|bar|baz|qux|lorem|ipsum|todo|fixme|xxx)\b"
)
OUTPUT_LABEL_RE = re.compile(
    r"(?i)^(?:expected\s+output|output|result)\s*:?\s*(.*)$"
)
HEADING_RE = re.compile(r"^\s{0,3}(#{1,6})\s+(.*?)\s*$")
FENCE_OPEN_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})\s*(.*)$")


@dataclass(frozen=True)
class Finding:
    """A parse or validation diagnostic with a stable code."""

    severity: str
    code: str
    message: str
    line: int | None = None
    block_index: int | None = None

    def __str__(self) -> str:
        where: list[str] = []
        if self.line is not None:
            where.append(f"line {self.line}")
        if self.block_index is not None:
            where.append(f"example {self.block_index + 1}")
        prefix = f" ({', '.join(where)})" if where else ""
        return f"{self.severity}: {self.code}{prefix}: {self.message}"

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "severity": self.severity,
            "code": self.code,
            "message": self.message,
        }
        if self.line is not None:
            data["line"] = self.line
        if self.block_index is not None:
            data["block_index"] = self.block_index
        return data


@dataclass
class ValidationReport:
    """Collection of diagnostics with filtered views."""

    diagnostics: list[Finding] = field(default_factory=list)

    def add(self, severity: str, code: str, message: str,
            line: int | None = None, block_index: int | None = None) -> None:
        self.diagnostics.append(Finding(severity, code, message, line, block_index))

    @property
    def errors(self) -> list[Finding]:
        return [item for item in self.diagnostics if item.severity == "error"]

    @property
    def warnings(self) -> list[Finding]:
        return [item for item in self.diagnostics if item.severity == "warning"]

    @property
    def valid(self) -> bool:
        return not self.errors

    def messages(self, include_warnings: bool = False) -> list[str]:
        selected = self.diagnostics if include_warnings else self.errors
        return [item.message for item in selected]

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "errors": [item.to_dict() for item in self.errors],
            "warnings": [item.to_dict() for item in self.warnings],
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


@dataclass(frozen=True)
class ExampleAssertion:
    """Structured assertion attached to an example code block."""

    type: str
    expected: str | None = None
    description: str | None = None

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"type": self.type}
        if self.expected is not None:
            data["expected"] = self.expected
        if self.description is not None:
            data["description"] = self.description
        return data


@dataclass(frozen=True)
class ExampleCodeBlock:
    """Extracted or supplied example code block with context metadata."""

    language: str
    value: str
    title: str | None = None
    description: str | None = None
    expected_output: str | None = None
    runnable: bool = True
    tags: tuple[str, ...] = ()
    assertions: tuple[ExampleAssertion, ...] = ()
    line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "type": "codeblock",
            "language": self.language,
            "value": self.value,
        }
        if self.title is not None:
            data["title"] = self.title
        if self.description is not None:
            data["description"] = self.description
        if self.expected_output is not None:
            data["expected_output"] = self.expected_output
        data["runnable"] = self.runnable
        if self.tags:
            data["tags"] = list(self.tags)
        if self.assertions:
            data["assertions"] = [item.to_dict() for item in self.assertions]
        return data


@dataclass
class ExamplesSection:
    """Extracted Examples section state with diagnostics."""

    present: bool = False
    heading_line: int | None = None
    examples: list[ExampleCodeBlock] = field(default_factory=list)
    diagnostics: list[Finding] = field(default_factory=list)

    @property
    def report(self) -> ValidationReport:
        return ValidationReport(list(self.diagnostics))

    @property
    def valid(self) -> bool:
        return not any(item.severity == "error" for item in self.diagnostics)

    def to_dict(self) -> dict[str, Any]:
        return {
            "present": self.present,
            "heading_line": self.heading_line,
            "valid": self.valid,
            "examples": [item.to_dict() for item in self.examples],
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def _clean(text: Any) -> str:
    if text is None:
        return ""
    return " ".join(str(text).split())


def _balanced_delimiters(code: str) -> bool:
    """Heuristically check bracket balance outside strings and line comments."""
    pairs = {")": "(", "]": "[", "}": "{"}
    stack: list[str] = []
    quote: str | None = None
    escaped = False
    index = 0
    length = len(code)
    while index < length:
        char = code[index]
        nxt = code[index + 1] if index + 1 < length else ""
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            elif char == "\n" and quote != "`":
                quote = None
            index += 1
            continue
        if char in ("'", '"', "`"):
            quote = char
            index += 1
            continue
        if char == "/" and nxt == "/":
            end = code.find("\n", index)
            index = length if end == -1 else end
            continue
        if char == "#":
            end = code.find("\n", index)
            index = length if end == -1 else end
            continue
        if char in "([{":
            stack.append(char)
        elif char in pairs:
            if not stack or stack[-1] != pairs[char]:
                return False
            stack.pop()
        index += 1
    return not stack and quote is None


def _ast_parse_error(code: str) -> str | None:
    try:
        ast.parse(code)
    except SyntaxError as exc:
        return f"{exc.msg} (line {exc.lineno})"
    return None


def validate_syntax(code: str, language: str = "python") -> bool:
    """Return True when code is syntactically valid for the given language."""
    if not isinstance(code, str) or not code.strip():
        return False
    lang = _clean(language).lower() or "python"
    if lang in PYTHON_LANGUAGES:
        return _ast_parse_error(code) is None
    if lang == "json":
        try:
            json.loads(code)
            return True
        except (json.JSONDecodeError, ValueError):
            return False
    if lang == "toml":
        try:
            tomllib.loads(code)
            return True
        except (tomllib.TOMLDecodeError, ValueError):
            return False
    if lang in SCHEMA_LANGUAGES:
        return _balanced_delimiters(code)
    return _balanced_delimiters(code)


def check_imports(code: str) -> list[str]:
    """Return sorted module-level or global names not imported, defined, or built in."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return []
    del tree
    table = symtable.symtable(code, "<example>", "exec")
    module_bound: set[str] = set()
    for symbol in table.get_symbols():
        if (symbol.is_assigned() or symbol.is_imported() or symbol.is_namespace()
                or symbol.is_parameter()):
            module_bound.add(symbol.get_name())
    missing: set[str] = set()

    def visit(current: symtable.SymbolTable, is_module: bool) -> None:
        for symbol in current.get_symbols():
            name = symbol.get_name()
            if not symbol.is_referenced():
                continue
            if name in BUILTIN_NAMES or name in module_bound:
                continue
            if is_module:
                if not (symbol.is_assigned() or symbol.is_imported()
                        or symbol.is_namespace() or symbol.is_parameter()):
                    missing.add(name)
            elif symbol.is_global():
                missing.add(name)
        for child in current.get_children():
            visit(child, False)

    visit(table, True)
    return sorted(missing)


def has_error_handling(code: str) -> bool:
    """Return True when code contains a try statement with an exception handler."""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return False
    for node in ast.walk(tree):
        if isinstance(node, ast.Try) and node.handlers:
            return True
        try_star = getattr(ast, "TryStar", None)
        if try_star is not None and isinstance(node, try_star) and node.handlers:
            return True
    return False


def _coerce_assertion(value: Any) -> ExampleAssertion:
    if isinstance(value, ExampleAssertion):
        return value
    if isinstance(value, Mapping):
        expected_raw = value.get("expected")
        description_raw = value.get("description")
        return ExampleAssertion(
            type=_clean(value.get("type", "")),
            expected=None if expected_raw is None else _clean(expected_raw),
            description=None if description_raw is None else _clean(description_raw),
        )
    return ExampleAssertion(type=_clean(value))


def _coerce_example(value: Any) -> ExampleCodeBlock | None:
    if isinstance(value, ExampleCodeBlock):
        return value
    if isinstance(value, str):
        return ExampleCodeBlock(language="python", value=value)
    if isinstance(value, Mapping):
        language = _clean(value.get("language", "python")).lower()
        code_raw = value.get("value", value.get("code", ""))
        tags_raw = value.get("tags", ()) or ()
        tags = tuple(_clean(tag) for tag in tags_raw if _clean(tag)) \
            if isinstance(tags_raw, (list, tuple)) else ()
        assertions_raw = value.get("assertions", ()) or ()
        assertions = tuple(_coerce_assertion(item) for item in assertions_raw) \
            if isinstance(assertions_raw, (list, tuple)) else ()
        runnable_raw = value.get("runnable", True)
        runnable = runnable_raw if isinstance(runnable_raw, bool) else bool(runnable_raw)
        title = value.get("title")
        description = value.get("description")
        expected = value.get("expected_output")
        return ExampleCodeBlock(
            language=language,
            value="" if code_raw is None else str(code_raw),
            title=_clean(title) if title is not None else None,
            description=_clean(description) if description is not None else None,
            expected_output=None if expected is None else str(expected),
            runnable=runnable,
            tags=tags,
            assertions=assertions,
        )
    return None


def _sections(content: str) -> list[dict[str, Any]]:
    sections: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    fence_char: str | None = None
    fence_len = 0
    for number, line in enumerate(content.splitlines(), 1):
        if fence_char is not None:
            if current is not None:
                current["lines"].append((number, line))
            stripped = line.strip()
            if stripped.startswith(fence_char * fence_len) and \
                    set(stripped) <= {fence_char, " "}:
                fence_char = None
                fence_len = 0
            continue
        opening = FENCE_OPEN_RE.match(line)
        if opening:
            marker = opening.group(1)
            fence_char = marker[0]
            fence_len = len(marker)
            if current is not None:
                current["lines"].append((number, line))
            continue
        heading = HEADING_RE.match(line)
        if heading and len(heading.group(1)) <= 2:
            if current is not None:
                sections.append(current)
            current = {
                "level": len(heading.group(1)),
                "name": heading.group(2).strip(),
                "line": number,
                "lines": [],
            }
            continue
        if current is not None:
            current["lines"].append((number, line))
    if current is not None:
        sections.append(current)
    return sections


def _scan_fences(lines: list[tuple[int, str]]) -> list[tuple[int, str, str, str]]:
    blocks: list[tuple[int, str, str, str]] = []
    index = 0
    while index < len(lines):
        number, raw = lines[index]
        opening = FENCE_OPEN_RE.match(raw)
        if not opening:
            index += 1
            continue
        marker = opening.group(1)
        info = opening.group(2).strip()
        language = info.split()[0].lower() if info else ""
        char = marker[0]
        body: list[str] = []
        index += 1
        while index < len(lines):
            _, candidate = lines[index]
            stripped = candidate.strip()
            if stripped.startswith(char * len(marker)) and \
                    set(stripped) <= {char, " "}:
                index += 1
                break
            body.append(candidate)
            index += 1
        blocks.append((number, language, info, "\n".join(body)))
    return blocks


def extract_examples(content: str) -> list[ExampleCodeBlock]:
    """Extract fenced example code blocks from the exact Examples section."""
    section = next(
        (item for item in _sections(content)
         if item["level"] == 2 and item["name"] == "Examples"),
        None,
    )
    if section is None:
        return []
    lines: list[tuple[int, str]] = section["lines"]
    examples: list[ExampleCodeBlock] = []
    current_heading: str | None = None
    paragraph_lines: list[str] = []
    last_paragraph = ""
    index = 0
    while index < len(lines):
        number, raw = lines[index]
        opening = FENCE_OPEN_RE.match(raw)
        if opening:
            if paragraph_lines:
                last_paragraph = _clean(" ".join(paragraph_lines))
                paragraph_lines = []
                label = OUTPUT_LABEL_RE.match(last_paragraph)
                if label and label.group(1).strip() and examples:
                    inline_value = label.group(1).strip()
                    examples[-1] = replace(examples[-1], expected_output=inline_value)
            marker = opening.group(1)
            info = opening.group(2).strip()
            language = info.split()[0].lower() if info else ""
            char = marker[0]
            body: list[str] = []
            index += 1
            while index < len(lines):
                _, candidate = lines[index]
                stripped = candidate.strip()
                if stripped.startswith(char * len(marker)) and \
                        set(stripped) <= {char, " "}:
                    index += 1
                    break
                body.append(candidate)
                index += 1
            code = "\n".join(body).rstrip("\n")
            is_output_label = bool(OUTPUT_LABEL_RE.match(last_paragraph or ""))
            if is_output_label and language in OUTPUT_LANGUAGES:
                if examples:
                    examples[-1] = replace(examples[-1], expected_output=code)
            elif language in OUTPUT_LANGUAGES and language != "":
                if examples and examples[-1].expected_output is None:
                    examples[-1] = replace(examples[-1], expected_output=code)
            elif language == "" and not is_output_label:
                block = ExampleCodeBlock(
                    language="",
                    value=code,
                    title=current_heading,
                    description=last_paragraph or None,
                    line=number,
                )
                examples.append(block)
            elif language not in OUTPUT_LANGUAGES:
                description = None
                if last_paragraph and not is_output_label:
                    description = last_paragraph
                block = ExampleCodeBlock(
                    language=language,
                    value=code,
                    title=current_heading,
                    description=description,
                    line=number,
                )
                examples.append(block)
            last_paragraph = ""
            paragraph_lines = []
            continue
        heading = HEADING_RE.match(raw)
        if heading and len(heading.group(1)) >= 3:
            current_heading = heading.group(2).strip()
            paragraph_lines = []
            last_paragraph = ""
            index += 1
            continue
        stripped = raw.strip()
        if not stripped:
            if paragraph_lines:
                last_paragraph = _clean(" ".join(paragraph_lines))
                paragraph_lines = []
                label = OUTPUT_LABEL_RE.match(last_paragraph)
                if label and label.group(1).strip() and examples:
                    examples[-1] = replace(examples[-1],
                                           expected_output=label.group(1).strip())
                last_paragraph = last_paragraph
            index += 1
            continue
        if stripped.startswith(("- ", "* ", "+ ", "|", ">")):
            index += 1
            continue
        paragraph_lines.append(stripped)
        index += 1
    return examples


def validate_assertion(assertion: ExampleAssertion | Mapping[str, Any] | str) -> ValidationReport:
    """Validate one assertion against the Examples schema assertion definition."""
    report = ValidationReport()
    if isinstance(assertion, str):
        assertion = ExampleAssertion(type=assertion)
    elif isinstance(assertion, Mapping):
        assertion_type = assertion.get("type")
        if not isinstance(assertion_type, str):
            report.add("error", "EX-ASSERTION-TYPE",
                       "Assertion type must be a string")
            return report
        expected_raw = assertion.get("expected")
        description_raw = assertion.get("description")
        if expected_raw is not None and not isinstance(expected_raw, str):
            report.add("error", "EX-TYPE", "Assertion expected value must be a string")
        if description_raw is not None and not isinstance(description_raw, str):
            report.add("error", "EX-ASSERTION-DESCRIPTION",
                       "Assertion description must be a string")
        assertion = _coerce_assertion(assertion)
    elif not isinstance(assertion, ExampleAssertion):
        report.add("error", "EX-TYPE", "Assertion must be an object or string")
        return report
    if assertion.type not in ASSERTION_TYPES:
        report.add("error", "EX-ASSERTION-TYPE",
                   f"Unsupported assertion type: '{assertion.type}'")
        return report
    if assertion.type in EXPECTED_REQUIRED and not (assertion.expected or "").strip():
        report.add("error", "EX-ASSERTION-EXPECTED",
                   f"Assertion '{assertion.type}' requires a non-empty expected value")
    if assertion.type in REGEX_ASSERTIONS and assertion.expected:
        try:
            re.compile(assertion.expected)
        except re.error as exc:
            report.add("error", "EX-ASSERTION-REGEX",
                       f"Invalid regular expression '{assertion.expected}': {exc}")
    return report


def validate_example_block(example: Any, index: int = 0) -> ValidationReport:
    """Validate one example code block including syntax, imports, and assertions."""
    report = ValidationReport()
    block = _coerce_example(example)
    if block is None:
        report.add("error", "EX-BLOCK-TYPE",
                   "Example must be a string, mapping, or ExampleCodeBlock", None, index)
        return report
    language = block.language
    if not language:
        report.add("error", "EX-LANGUAGE", "Example language is missing",
                   block.line, index)
    elif language not in SCHEMA_LANGUAGES:
        report.add("error", "EX-LANGUAGE",
                   f"Unsupported example language: '{language}'", block.line, index)
    code = block.value
    if not isinstance(code, str) or not code.strip():
        report.add("error", "EX-EMPTY", "Example code block is empty",
                   block.line, index)
    else:
        if language in PYTHON_LANGUAGES:
            error = _ast_parse_error(code)
            if error:
                report.add("error", "EX-SYNTAX",
                           f"Syntax error in python example: {error}", block.line, index)
            else:
                for missing in check_imports(code):
                    report.add("error", "EX-IMPORT",
                               f"Missing import or definition: {missing}",
                               block.line, index)
        elif language == "json":
            try:
                json.loads(code)
            except (json.JSONDecodeError, ValueError) as exc:
                report.add("error", "EX-SYNTAX", f"Invalid JSON example: {exc}",
                           block.line, index)
        elif language == "toml":
            try:
                tomllib.loads(code)
            except (tomllib.TOMLDecodeError, ValueError) as exc:
                report.add("error", "EX-SYNTAX", f"Invalid TOML example: {exc}",
                           block.line, index)
        elif language in SCHEMA_LANGUAGES:
            if not _balanced_delimiters(code):
                report.add("error", "EX-SYNTAX",
                           f"Unbalanced delimiters in {language} example",
                           block.line, index)
        for match in sorted({item.lower() for item in PLACEHOLDER_RE.findall(code)}):
            report.add("warning", "EX-PLACEHOLDER",
                       f"Example contains placeholder-style text: '{match}'",
                       block.line, index)
    for assertion in block.assertions:
        assertion_report = validate_assertion(assertion)
        for finding in assertion_report.diagnostics:
            report.diagnostics.append(Finding(
                finding.severity, finding.code, finding.message,
                block.line, index,
            ))
    return report


def validate_examples(examples: Iterable[Any]) -> list[str]:
    """Validate example blocks and return deterministic error message strings."""
    report = ValidationReport()
    for index, example in enumerate(examples):
        report.diagnostics.extend(validate_example_block(example, index).diagnostics)
    return report.messages()


def parse_examples_section(content: str) -> ExamplesSection:
    """Locate, extract, and validate the Examples section in MAM content."""
    sections = _sections(content)
    exact = [item for item in sections
             if item["level"] == 2 and item["name"] == "Examples"]
    diagnostics: list[Finding] = []
    if not exact:
        near = next(
            (item for item in sections
             if item["level"] == 2 and item["name"].lower().startswith("example")),
            None,
        )
        if near is not None:
            diagnostics.append(Finding(
                "error", "EX-HEADING",
                f"Found heading '{near['name']}' but expected 'Examples'",
                near["line"],
            ))
        else:
            diagnostics.append(Finding(
                "error", "EX-MISSING", "Missing required '## Examples' section"
            ))
        return ExamplesSection(False, None, [], diagnostics)
    if len(exact) > 1:
        diagnostics.append(Finding(
            "error", "EX-DUPLICATE",
            f"Found {len(exact)} Examples sections; keep exactly one",
            exact[1]["line"],
        ))
    heading = exact[0]
    examples = extract_examples(content)
    if not examples:
        diagnostics.append(Finding(
            "error", "EX-EMPTY",
            "Examples section contains no fenced code examples",
            heading["line"],
        ))
    seen_blocks: dict[tuple[str, str], int] = {}
    for index, block in enumerate(examples):
        report = validate_example_block(block, index)
        diagnostics.extend(report.diagnostics)
        key = (block.language, block.value)
        if key in seen_blocks:
            diagnostics.append(Finding(
                "warning", "EX-DUPLICATE-BLOCK",
                f"Duplicate example code block also appears at line "
                f"{examples[seen_blocks[key]].line}",
                block.line, index,
            ))
        else:
            seen_blocks[key] = index
    return ExamplesSection(True, heading["line"], examples, diagnostics)


def validate_examples_section(content: str) -> ValidationReport:
    """Run full Examples section extraction and validation."""
    return parse_examples_section(content).report


def document_examples(examples: Iterable[Any]) -> str:
    """Render examples into a deterministic Markdown documentation fragment."""
    blocks: list[ExampleCodeBlock] = []
    for item in examples:
        block = _coerce_example(item)
        if block is not None:
            blocks.append(block)
    lines = ["## Usage Examples", ""]
    if not blocks:
        lines.extend(["No examples provided.", ""])
        return "\n".join(lines)
    for index, block in enumerate(blocks, 1):
        title = block.title or f"Example {index}"
        lines.extend([f"### {title}", ""])
        if block.description:
            lines.extend([block.description, ""])
        fence = "`" * 3
        lines.extend([fence + block.language, block.value.rstrip("\n"), fence, ""])
        if block.expected_output is not None:
            lines.extend(["**Expected output**", "", "```text",
                          block.expected_output.rstrip("\n"), "```", ""])
        if block.assertions:
            lines.extend(["**Assertions**", ""])
            for assertion in block.assertions:
                detail = assertion.type
                if assertion.expected is not None:
                    detail += f" ({assertion.expected})"
                if assertion.description:
                    detail += f": {assertion.description}"
                lines.append(f"- {detail}")
            lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def validate_code_block(block: Any) -> ValidationReport:
    """Validate a schema-shaped codeblock mapping."""
    report = ValidationReport()
    if not isinstance(block, Mapping):
        report.add("error", "EX-TYPE", "Code block must be a mapping")
        return report
    if block.get("type") != "codeblock":
        report.add("error", "EX-TYPE", "Code block type must be 'codeblock'")
    language = block.get("language")
    if not isinstance(language, str) or not language:
        report.add("error", "EX-REQUIRED", "Code block requires a language string")
    elif language not in SCHEMA_LANGUAGES:
        report.add("error", "EX-LANGUAGE",
                   f"Unsupported example language: '{language}'")
    value = block.get("value")
    if not isinstance(value, str) or not value:
        report.add("error", "EX-REQUIRED",
                   "Code block requires a non-empty value string")
    for key in ("title", "description", "expected_output"):
        if key in block and not isinstance(block[key], str):
            report.add("error", "EX-TYPE", f"Code block '{key}' must be a string")
    if "runnable" in block and not isinstance(block["runnable"], bool):
        report.add("error", "EX-TYPE", "Code block 'runnable' must be a boolean")
    if "tags" in block:
        tags = block["tags"]
        if not isinstance(tags, list) or not all(isinstance(tag, str) for tag in tags):
            report.add("error", "EX-TYPE", "Code block 'tags' must be a list of strings")
    if "assertions" in block:
        assertions = block["assertions"]
        if not isinstance(assertions, list):
            report.add("error", "EX-TYPE", "Code block 'assertions' must be a list")
        else:
            for assertion in assertions:
                report.diagnostics.extend(validate_assertion(assertion).diagnostics)
    return report


def _validate_content_block(block: Any, index: int) -> list[Finding]:
    findings: list[Finding] = []

    def add(code: str, message: str) -> None:
        findings.append(Finding("error", code, message, None, index))

    if not isinstance(block, Mapping):
        add("EX-TYPE", "Content block must be a mapping")
        return findings
    block_type = block.get("type")
    if block_type == "heading":
        value = block.get("value")
        if not isinstance(value, str) or not value.strip():
            add("EX-REQUIRED", "Heading requires a non-empty value string")
        level = block.get("level")
        if level is not None and (not isinstance(level, int) or isinstance(level, bool)
                                  or not 1 <= level <= 6):
            add("EX-TYPE", "Heading level must be an integer between 1 and 6")
    elif block_type == "paragraph":
        value = block.get("value")
        if not isinstance(value, str) or not value.strip():
            add("EX-REQUIRED", "Paragraph requires a non-empty value string")
    elif block_type == "list":
        items = block.get("items")
        if not isinstance(items, list) or not items:
            add("EX-REQUIRED", "List requires a non-empty items array")
        else:
            for item in items:
                if isinstance(item, str):
                    if not item.strip():
                        add("EX-TYPE", "List string items must be non-empty")
                elif isinstance(item, Mapping):
                    if not isinstance(item.get("value"), str) or not item["value"].strip():
                        add("EX-REQUIRED", "List item objects require a value string")
                    for key in ("description", "link"):
                        if key in item and not isinstance(item[key], str):
                            add("EX-TYPE", f"List item '{key}' must be a string")
                else:
                    add("EX-TYPE", "List items must be strings or objects")
    elif block_type == "table":
        headers = block.get("headers")
        rows = block.get("rows")
        if not isinstance(headers, list) or not headers or \
                not all(isinstance(header, str) for header in headers):
            add("EX-REQUIRED", "Table requires a non-empty headers array of strings")
        if not isinstance(rows, list) or not rows:
            add("EX-REQUIRED", "Table requires a non-empty rows array")
        elif isinstance(headers, list):
            for row_index, row in enumerate(rows):
                if not isinstance(row, list) or not all(isinstance(cell, str) for cell in row):
                    add("EX-TYPE", f"Table row {row_index} must be an array of strings")
                elif len(row) != len(headers):
                    add("EX-TABLE-ROW",
                        f"Table row {row_index} has {len(row)} cells; expected {len(headers)}")
    elif block_type == "codeblock":
        report = validate_code_block(block)
        for finding in report.diagnostics:
            findings.append(Finding(finding.severity, finding.code,
                                    finding.message, None, index))
    elif block_type == "example-group":
        title = block.get("title")
        if not isinstance(title, str) or not title.strip():
            add("EX-REQUIRED", "Example group requires a non-empty title")
        for key in ("description", "setup", "teardown"):
            if key in block and not isinstance(block[key], str):
                add("EX-TYPE", f"Example group '{key}' must be a string")
        group_examples = block.get("examples")
        if not isinstance(group_examples, list) or not group_examples:
            add("EX-GROUP", "Example group requires a non-empty examples array")
        else:
            for member in group_examples:
                if not isinstance(member, Mapping) or member.get("type") != "codeblock":
                    add("EX-GROUP", "Example group entries must be codeblock mappings")
                    continue
                report = validate_code_block(member)
                for finding in report.diagnostics:
                    findings.append(Finding(finding.severity, finding.code,
                                            finding.message, None, index))
    else:
        add("EX-BLOCK-TYPE", f"Unsupported content block type: '{block_type}'")
    return findings


def validate_section_document(document: Any) -> ValidationReport:
    """Validate a schema-shaped Examples section mapping."""
    report = ValidationReport()
    if not isinstance(document, Mapping):
        report.add("error", "EX-TYPE", "Examples section document must be a mapping")
        return report
    if document.get("type") != "section":
        report.add("error", "EX-TYPE", "Section document type must be 'section'")
    if document.get("name") != "Examples":
        report.add("error", "EX-TYPE", "Section document name must be 'Examples'")
    content = document.get("content")
    if not isinstance(content, list) or not content:
        report.add("error", "EX-REQUIRED",
                   "Section document requires a non-empty content array")
        return report
    for index, block in enumerate(content):
        report.diagnostics.extend(_validate_content_block(block, index))
    return report
```

## Tests

### Input

```yaml
content: |
  ## Examples

  ### Greeting

  Prints a greeting.

  ```python
  def greet(name):
      return "Hello, " + name

  print(greet("World"))
  ```
```

### Expected

```yaml
valid: true
errors: []
```

### Test Cases

```python
def _fenced_examples_content():
    fence = chr(96) * 3
    return "\n".join([
        "## Examples",
        "",
        "Introductory text.",
        "",
        "### Greeting",
        "",
        "Prints a greeting.",
        "",
        fence + "python",
        "def greet(name):",
        "    return 'Hello, ' + name",
        "",
        "print(greet('World'))",
        fence,
        "",
        "Output:",
        "",
        fence + "text",
        "Hello, World!",
        fence,
        "",
        "### Configuration",
        "",
        fence + "json",
        '{"retries": 3, "timeout": 30}',
        fence,
    ])


def test_syntax_imports_and_error_handling():
    code = "def greet(name):\n    return 'Hello, ' + name\n"
    assert validate_syntax(code)
    assert not validate_syntax("def broken(:\n    pass\n")
    assert validate_syntax('{"retries": 3}', "json")
    assert not validate_syntax('{"retries": }', "json")
    assert validate_syntax("timeout = 30\n", "toml")
    assert validate_syntax("const x = {a: [1, 2]};", "javascript")
    assert not validate_syntax("const x = {a: [1, 2};", "javascript")
    assert check_imports(code) == []
    assert check_imports("result = add(2, 3)\n") == ["add"]
    assert check_imports("import math\nvalue = math.sqrt(16)\n") == []
    assert check_imports("from pathlib import Path\np = Path('data.txt')\n") == []
    assert check_imports("def f(x):\n    return helper(x) + x\n") == ["helper"]
    assert check_imports("def broken(:\n") == []
    assert has_error_handling("try:\n    risky()\nexcept ValueError:\n    pass\n")
    assert not has_error_handling("value = 1\n")
    assert not has_error_handling("try:\n    risky()\nfinally:\n    cleanup()\n")
    assert has_error_handling(
        "def run():\n    try:\n        return work()\n    except Exception:\n        return None\n"
    )


def test_extract_examples_context_and_output():
    content = _fenced_examples_content()
    examples = extract_examples(content)
    assert len(examples) == 2
    first, second = examples
    assert first.language == "python"
    assert first.title == "Greeting"
    assert first.description == "Prints a greeting."
    assert first.expected_output == "Hello, World!"
    assert first.line is not None
    assert "def greet(name):" in first.value
    assert second.language == "json"
    assert second.title == "Configuration"
    assert second.description is None
    assert second.expected_output is None
    assert extract_examples("## Examples\n\nNo code here.\n") == []
    assert extract_examples("## Outputs\n\n```python\nprint(1)\n```\n") == []


def test_extract_ignores_headings_inside_fences_and_handles_tildes():
    fence = chr(96) * 3
    content = "\n".join([
        "## Examples",
        "",
        "### Nested Markdown",
        "",
        fence + "markdown",
        "## Not A Section",
        fence,
        "",
        "~~~python",
        "print('tilde fence')",
        "~~~",
        "",
        "### After",
        "",
        fence + "python",
        "print('after')",
        fence,
    ])
    examples = extract_examples(content)
    assert [item.language for item in examples] == ["markdown", "python", "python"]
    assert examples[0].title == "Nested Markdown"
    assert examples[1].title == "Nested Markdown"
    assert examples[2].title == "After"


def test_validate_examples_section_valid_and_direct():
    content = _fenced_examples_content()
    report = validate_examples_section(content)
    assert report.valid and not report.warnings, report.diagnostics
    section = parse_examples_section(content)
    assert section.present and section.valid and len(section.examples) == 2
    assert section.heading_line == 1
    simple = "def double(value):\n    return value * 2\n"
    assert validate_examples([simple]) == []
    assert validate_syntax(simple)
    assert "Usage Examples" in document_examples([simple])


def test_section_structural_failures():
    missing = validate_examples_section("# Module\n\n## Outputs\n")
    assert any(item.code == "EX-MISSING" for item in missing.errors)
    near = validate_examples_section("## Example\n\n```python\nprint(1)\n```\n")
    assert any(item.code == "EX-HEADING" for item in near.errors)
    fence = chr(96) * 3
    duplicate = validate_examples_section(
        "## Examples\n\n" + fence + "python\nprint(1)\n" + fence + "\n\n"
        "## Examples\n\n" + fence + "python\nprint(2)\n" + fence + "\n"
    )
    assert any(item.code == "EX-DUPLICATE" for item in duplicate.errors)
    empty = validate_examples_section("## Examples\n\nOnly prose.\n")
    assert any(item.code == "EX-EMPTY" for item in empty.errors)


def test_example_block_diagnostics_and_warnings():
    fence = chr(96) * 3
    content = "\n".join([
        "## Examples",
        "",
        "### Broken",
        "",
        fence + "python",
        "result = missing_function(1)",
        fence,
        "",
        "### Syntax",
        "",
        fence + "python",
        "def broken(:",
        fence,
        "",
        "### Unknown",
        "",
        fence + "brainfuck",
        "+++",
        fence,
        "",
        "### Placeholder",
        "",
        fence + "python",
        "def compute(value):",
        "    return value  # TODO replace placeholder",
        fence,
        "",
        "### Duplicate",
        "",
        fence + "python",
        "def compute(value):",
        "    return value  # TODO replace placeholder",
        fence,
        "",
        "### Unlabeled",
        "",
        fence,
        "plain output",
        fence,
        "",
        "### Empty",
        "",
        fence + "json",
        fence,
    ])
    report = validate_examples_section(content)
    codes = [item.code for item in report.diagnostics]
    assert "EX-IMPORT" in codes
    assert "EX-SYNTAX" in codes
    assert "EX-LANGUAGE" in codes
    assert "EX-PLACEHOLDER" in codes
    assert "EX-DUPLICATE-BLOCK" in codes
    assert "EX-EMPTY" in codes
    assert not report.valid
    assert all(item.severity == "error" for item in report.errors)
    messages = validate_examples([
        "def broken(:\n",
        {"language": "python", "value": "x = missing_name\n"},
    ])
    assert any("Syntax error" in message for message in messages)
    assert any("Missing import" in message for message in messages)


def test_assertions_and_code_block_schema():
    assert validate_assertion(
        {"type": "equals", "expected": "Hello", "description": "greeting"}
    ).valid
    assert validate_assertion({"type": "matches", "expected": r"^Hello,\s+\w+$"}).valid
    assert validate_assertion({"type": "throws"}).valid
    assert not validate_assertion({"type": "unknown", "expected": "x"}).valid
    bad_regex = validate_assertion({"type": "output_matches", "expected": "["})
    assert any(item.code == "EX-ASSERTION-REGEX" for item in bad_regex.errors)
    missing_expected = validate_assertion({"type": "equals"})
    assert any(item.code == "EX-ASSERTION-EXPECTED" for item in missing_expected.errors)
    bad_desc = validate_assertion({"type": "equals", "expected": "x", "description": 4})
    assert any(item.code == "EX-ASSERTION-DESCRIPTION" for item in bad_desc.errors)
    block = {
        "type": "codeblock",
        "language": "python",
        "value": "from mam_module import greet\nresult = greet('World')\nprint(result)",
        "expected_output": "Hello, World!",
        "assertions": [
            {"type": "equals", "expected": "Hello, World!"},
            {"type": "exit_code", "expected": "0"},
        ],
    }
    assert validate_code_block(block).valid
    assert not validate_code_block({**block, "language": "brainfuck"}).valid
    assert not validate_code_block({**block, "value": ""}).valid
    assert not validate_code_block({**block, "type": "paragraph"}).valid
    assert not validate_code_block({**block, "runnable": "yes"}).valid
    assert not validate_code_block({**block, "tags": "basic"}).valid
    assert not validate_code_block({**block, "assertions": "equals"}).valid


def test_section_document_schema():
    document = {
        "type": "section",
        "name": "Examples",
        "content": [
            {"type": "heading", "level": 3, "value": "Basic Usage"},
            {"type": "paragraph", "value": "Demonstrates greeting output."},
            {"type": "list", "items": ["Basic", {"value": "Advanced", "description": "More"}]},
            {"type": "table", "headers": ["Case", "Result"], "rows": [["Valid", "Pass"]]},
            {
                "type": "codeblock",
                "language": "python",
                "value": "from mam_module import greet\nprint(greet('World'))",
                "expected_output": "Hello, World!",
                "tags": ["basic"],
                "assertions": [{"type": "equals", "expected": "Hello, World!"}],
            },
            {
                "type": "example-group",
                "title": "Advanced",
                "description": "More cases",
                "setup": "from mam_module import greet",
                "examples": [
                    {"type": "codeblock", "language": "python",
                     "value": "print(greet('MAM'))"}
                ],
            },
        ],
    }
    report = validate_section_document(document)
    assert report.valid, report.diagnostics
    assert not validate_section_document({**document, "type": "module"}).valid
    assert not validate_section_document({**document, "name": "Example"}).valid
    assert not validate_section_document({**document, "content": []}).valid
    invalid_blocks = [
        {"type": "heading", "level": 9, "value": "Bad"},
        {"type": "paragraph", "value": ""},
        {"type": "list", "items": []},
        {"type": "table", "headers": ["A", "B"], "rows": [["only-one"]]},
        {"type": "mystery", "value": "x"},
        {"type": "example-group", "title": "Empty", "examples": []},
        {"type": "example-group", "title": "Bad", "examples": [{"type": "paragraph"}]},
    ]
    codes = set()
    for block in invalid_blocks:
        result = validate_section_document({
            "type": "section", "name": "Examples", "content": [block]
        })
        codes.update(item.code for item in result.errors)
    assert {"EX-TYPE", "EX-REQUIRED", "EX-TABLE-ROW", "EX-BLOCK-TYPE", "EX-GROUP"} <= codes


def test_document_examples_deterministic_rendering():
    block = ExampleCodeBlock(
        language="python",
        value="import math\nprint(math.sqrt(16))",
        title="Square Root",
        description="Computes a square root safely.",
        expected_output="4.0",
        assertions=(ExampleAssertion("equals", "4.0", "prints four"),),
    )
    rendered = document_examples([block])
    assert rendered.startswith("## Usage Examples")
    assert "### Square Root" in rendered
    assert "Computes a square root safely." in rendered
    assert "```python" in rendered and "**Expected output**" in rendered
    assert "- equals (4.0): prints four" in rendered
    assert rendered == document_examples([block])
    mapping = block.to_dict()
    assert mapping["type"] == "codeblock"
    assert mapping["assertions"][0]["type"] == "equals"
    assert validate_examples([mapping]) == []
    assert document_examples([]).startswith("## Usage Examples")
    assert "No examples provided." in document_examples([])
```

## Examples

### Extract examples with context

```python
fence = chr(96) * 3
content = "\n".join([
    "## Examples",
    "",
    "### Greeting",
    "",
    "Prints a greeting.",
    "",
    fence + "python",
    "def greet(name):",
    "    return 'Hello, ' + name",
    "print(greet('World'))",
    fence,
    "",
    "Output:",
    "",
    fence + "text",
    "Hello, World!",
    fence,
])
examples = extract_examples(content)
print([(item.title, item.language, item.expected_output) for item in examples])
```

### Validate an Examples section

```python
report = validate_examples_section(content)
print(report.valid, report.valid and not report.warnings)
for finding in report.diagnostics:
    print(finding.code, finding.message)
```

### Diagnose a malformed example

```python
broken = "## Examples\n\n" + fence + "python\nresult = missing_function(1)\n" + fence + "\n"
report = validate_examples_section(broken)
print([item.code for item in report.diagnostics])
```

### Validate structured schema content

```python
document = {
    "type": "section",
    "name": "Examples",
    "content": [
        {
            "type": "codeblock",
            "language": "python",
            "value": "import math\nprint(math.sqrt(16))",
            "expected_output": "4.0",
            "assertions": [{"type": "equals", "expected": "4.0"}],
        }
    ],
}
report = validate_section_document(document)
print(report.valid)
```

### Render documentation output

```python
block = {
    "language": "python",
    "value": "import math\nprint(math.sqrt(16))",
    "title": "Square Root",
    "description": "Computes a square root.",
    "expected_output": "4.0",
}
print(document_examples([block]))
```

### Expected Flow

```text
Content -> Extract Section -> Extract Blocks -> Validate Syntax and Imports -> Validate Assertions -> Document Fragment
```

## Conformance

- [ ] The exact `## Examples` heading is located outside fenced code blocks.
- [ ] Near-miss headings produce `EX-HEADING`; missing headings produce `EX-MISSING`.
- [ ] Multiple Examples sections produce `EX-DUPLICATE`.
- [ ] Empty sections or sections without code blocks produce `EX-EMPTY`.
- [ ] Subheadings inside code fences never split the section or become titles.
- [ ] Both backtick and tilde fences, including fences longer than three markers, are supported.
- [ ] Nearest subheading becomes the title; preceding prose becomes the description.
- [ ] Expected output fences or inline labels attach to the preceding example.
- [ ] Unsupported or missing example languages produce `EX-LANGUAGE`.
- [ ] Python syntax errors produce `EX-SYNTAX` with line information.
- [ ] Missing Python imports or global definitions produce `EX-IMPORT`.
- [ ] JSON and TOML examples are parsed; other languages check balanced delimiters.
- [ ] Placeholder tokens and duplicate code blocks produce warnings.
- [ ] Assertion types, required expected values, and regular expressions are validated.
- [ ] Schema code blocks and section content blocks validate required fields and types.
- [ ] Example groups validate non-empty codeblock children, setup, and teardown types.
- [ ] Documentation output is deterministic, ordered, and never executes examples.
- [ ] All functions are stdlib-only and produce no network or filesystem side effects.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Missing Examples heading | `EX-MISSING` | Add an exact `## Examples` section |
| Near-miss heading | `EX-HEADING` | Rename `## Example` or similar to `## Examples` |
| Duplicate section | `EX-DUPLICATE` | Merge examples under one `## Examples` heading |
| Empty section | `EX-EMPTY` | Add at least one fenced code example |
| Missing language | `EX-LANGUAGE` | Add a schema language after the opening fence |
| Unsupported language | `EX-LANGUAGE` | Use python, json, yaml, bash, or another schema language |
| Python syntax error | `EX-SYNTAX` | Fix the code shown in the diagnostic line |
| Invalid JSON or TOML | `EX-SYNTAX` | Repair quoting, braces, or key-value syntax |
| Unbalanced delimiters | `EX-SYNTAX` | Close every bracket, brace, and parenthesis |
| Undefined Python name | `EX-IMPORT` | Import the symbol or define it in the example |
| Missing assertion expected value | `EX-ASSERTION-EXPECTED` | Add the non-empty `expected` field |
| Unknown assertion type | `EX-ASSERTION-TYPE` | Use one of the documented assertion types |
| Invalid regular expression | `EX-ASSERTION-REGEX` | Escape regex meta characters or fix the pattern |
| Placeholder text | `EX-PLACEHOLDER` | Replace `foo`, `TODO`, or similar with realistic data |
| Duplicate code block | `EX-DUPLICATE-BLOCK` | Remove or differentiate the repeated example |
| Missing schema field | `EX-REQUIRED` | Add `type`, `language`, `value`, or required content fields |
| Wrong schema value type | `EX-TYPE` | Use strings, booleans, arrays, and levels as defined |
| Unsupported content block | `EX-BLOCK-TYPE` | Use a documented schema block type |
| Table row width mismatch | `EX-TABLE-ROW` | Match every row cell count to the header count |
| Empty example group | `EX-GROUP` | Add at least one codeblock to the group |
| Section document not an object | `EX-TYPE` | Pass a mapping with type, name, and content |

## Quick Reference

- Section heading: exact `## Examples`, at most once
- Example fences: backticks or tildes with a schema language
- Context: nearest `###` heading is title; preceding paragraph is description
- Output: `Output:` or `Expected output:` followed by a fence or inline text
- Python checks: syntax via `ast`, imports via `symtable`, error handling via `ast`
- Other languages: JSON and TOML parse; remaining languages check delimiter balance
- Assertions: equals, contains, matches, throws, exit_code, output_contains, output_matches
- Warnings: placeholder tokens and duplicate code blocks
- Rendering: deterministic `## Usage Examples` fragment without execution

| Function | Purpose |
|----------|---------|
| `extract_examples(content)` | Return `ExampleCodeBlock` list from the Examples section |
| `parse_examples_section(content)` | Return section state, examples, and diagnostics |
| `validate_examples_section(content)` | Return the full `ValidationReport` |
| `validate_examples(examples)` | Return error message strings for supplied blocks |
| `validate_syntax(code, language)` | Check syntax for Python, JSON, TOML, or delimiters |
| `check_imports(code)` | Return undefined global names as missing imports |
| `has_error_handling(code)` | Detect try blocks with exception handlers |
| `validate_assertion(assertion)` | Validate one schema assertion |
| `validate_code_block(block)` | Validate a schema-shaped code block |
| `validate_section_document(document)` | Validate a schema-shaped section document |
| `document_examples(examples)` | Render deterministic Markdown documentation |

## Related Modules

- [Examples Documentation](examples.md) provides the narrative guide for this section.
- [Tests Section](tests.mam) complements examples with executable assertions and fixtures.
- [Python Section](python.mam) declares code blocks that examples demonstrate.
- [JavaScript Section](javascript.mam) declares JavaScript code blocks and examples.
- [Purpose Section](purpose.mam) states the objective examples illustrate.
- [References Section](references.mam) documents external sources cited by examples.
- [Section Grammar](../grammar/section-grammar.bnf) defines heading and fence structure.

## References

- [MAM Examples Section Documentation](examples.md)
- [Examples Section JSON Schema](../schema/sections/examples.schema.json)
- [MAM Specification v2.0.0](../SPEC.md)
- [Python ast documentation](https://docs.python.org/3/library/ast.html)
- [Python symtable documentation](https://docs.python.org/3/library/symtable.html)
- [JSON Schema](https://json-schema.org/)
