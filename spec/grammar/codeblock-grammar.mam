---
# MAM Metadata
id: grammar-codeblock
name: Code Block Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Defines the MAM code block grammar: fenced containers, language identifiers,
  metadata annotations, nested fences, multi-language blocks, and the special
  diff, output, and result block kinds.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - codeblock

capabilities:
  - parse
  - validate
  - summarize

permissions:
  filesystem:
    - read
---

# Code Block Grammar

## Purpose

Defines the complete grammar for fenced code blocks in MAM modules. The module
parses backtick and tilde fences, extracts language identifiers and MAM
metadata comments, detects nested fences, records special `diff`, `output`, and
`result` blocks, and validates block structure without executing the code.

The reference implementation uses only the Python standard library and performs
no network, filesystem, or process side effects. It is the executable
companion to `codeblock-grammar.bnf`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | Markdown text containing fenced code blocks |
| strict | bool | No | Reject languages outside the documented names and aliases (default: false) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| blocks | list | Parsed code blocks with fence, language, metadata, body, and locations |
| valid | bool | True when every block is closed and well formed |
| errors | list | Rendered diagnostics for invalid blocks |
| diagnostics | list | Structured diagnostics with stable codes and line numbers |
| summary | string | Deterministic summary of parsed code blocks |

## Capabilities

### parse

Parse fenced code blocks in document order. Each `CodeBlock` preserves the
opening fence character and length, raw and normalized language identifiers,
leading MAM metadata annotations, body text, opening and closing line numbers,
closure state, and block kind.

### validate

Check missing and malformed language identifiers, unclosed fences, malformed
metadata annotations, duplicate metadata keys, invalid standard metadata
values, diff line prefixes, and optionally undocumented languages in strict
mode. Validation never raises and always returns deterministic diagnostics.

### summarize

Produce a compact summary of block counts, normalized languages, metadata
entries, special block kinds, and closure state. An empty document summarizes
as `no code blocks declared`.

## Rules

- Open fences use three or more backticks (`) or tildes (~), with up to three spaces of indentation.
- A closing fence uses the same character and at least the opening length.
- A fence with a different character or shorter length is content, not a close.
- The first token after the opening fence is the language identifier.
- Unknown well-formed language identifiers are accepted as custom languages unless `strict` is true.
- Aliases normalize to canonical language names such as `py` to `python`, `js` to `javascript`, `ts` to `typescript`, `rs` to `rust`, and `sh` to `shell`.
- Known language names, aliases, and custom identifiers are accepted.
- Special languages `diff`, `output`, and `result` classify typed blocks.
- Metadata annotations use `@mam.<key>=<value>` or `@mam:<key>=<value>`.
- Metadata comments accept `#`, `//`, `--`, `/*`, `<!--`, and `;` prefixes.
- Metadata values support strings, numbers, booleans, null, and bracketed lists.
- Standard metadata keys include title, author, version, description, tags, export, import, requires, timeout, retries, cache, and readonly.
- Standard metadata values validate timeout, retries, and readonly forms.
- Diff blocks require every non-empty body line to begin with `+`, `-`, ` `, or `@@`.
- Nested fences are represented by a longer outer fence; shorter inner fences remain body text.
- Parsing and validation never execute code and never raise for malformed input.

## Workflow

```mermaid
flowchart TD
    A[Document] --> B[Scan Fence Lines]
    B --> C{Opening Fence?}
    C -->|No| D[Skip Content Line]
    C -->|Yes| E[Read Language and Metadata]
    E --> F[Find Matching Closing Fence]
    F --> G{Closed?}
    G -->|No| H[Record Unclosed Diagnostic]
    G -->|Yes| I[Classify Block Kind]
    H --> J[Validate Metadata and Language]
    I --> J
    J --> K{Errors?}
    K -->|Yes| L[Return Invalid Report]
    K -->|No| M[Return Valid Report]
    L --> N[Summarize]
    M --> N
    N --> O[Output]
```

## Python

```python
"""Reference implementation of the MAM code block grammar."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Iterable

KNOWN_LANGUAGES = frozenset({
    "python", "javascript", "typescript", "rust", "go", "shell", "powershell",
    "bash", "yaml", "json", "mermaid", "markdown", "html", "css", "sql",
    "ruby", "java", "c", "cpp", "csharp", "php", "swift", "kotlin", "dart",
    "lua", "r", "perl", "toml", "xml", "dockerfile", "makefile", "graphql",
    "proto", "text",
})
LANGUAGE_ALIASES = {
    "py": "python", "js": "javascript", "ts": "typescript", "rs": "rust",
    "sh": "shell", "bash": "shell", "yml": "yaml", "md": "markdown",
    "cs": "csharp", "kt": "kotlin", "objc": "objective-c",
}
SPECIAL_LANGUAGES = frozenset({"diff", "output", "result"})
STANDARD_METADATA = frozenset({
    "title", "author", "version", "description", "tags", "export", "import",
    "requires", "timeout", "retries", "cache", "readonly",
})
LANGUAGE_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_-]*$")
FENCE_OPEN = re.compile(r"^(?P<indent> {0,3})(?P<fence>`{3,}|~{3,})(?P<info>.*)$")
FENCE_CLOSE = re.compile(r"^ {0,3}(?P<fence>`{3,}|~{3,})[ \t]*$")
METADATA_LINE = re.compile(
    r"^\s*(?P<prefix>#|//|--|/\*|<!--|;)\s*@mam(?P<sep>[.:])"
    r"(?P<key>[A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(?P<value>.+?)\s*"
    r"(?:\*/|-->)?\s*$"
)
METADATA_HINT = re.compile(r"^\s*(?:#|//|--|/\*|<!--|;)\s*@mam\b")
MULTI_OPEN = re.compile(
    r"^(?P<indent> {0,3})(?P<fence>`{3,}|~{3,})\s*"
    r"(?P<langs>[A-Za-z_][A-Za-z0-9_-]*(?:\s*=\s*[A-Za-z_][A-Za-z0-9_-]*)?"
    r"(?:\s*,\s*[A-Za-z_][A-Za-z0-9_-]*(?:\s*=\s*[A-Za-z_][A-Za-z0-9_-]*)?)+)\s*$"
)
TIMEOUT_PATTERN = re.compile(r"^\d+(?:ms|s|m|h)$")
RETRIES_PATTERN = re.compile(r"^\d+$")
DIFF_PREFIXES = ("+", "-", " ", "@@")


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation finding."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class CodeMetadata:
    """One parsed @mam metadata annotation."""

    key: str
    value: Any
    raw: str
    line: int


@dataclass(frozen=True)
class CodeBlock:
    """Parsed fenced code block."""

    fence: str
    fence_length: int
    language: str
    raw_language: str
    info: str
    metadata: tuple[CodeMetadata, ...]
    body: str
    line: int
    end_line: int
    closed: bool
    kind: str
    metadata_errors: tuple[Diagnostic, ...] = ()

    @property
    def canonical_language(self) -> str:
        lowered = self.language.lower()
        return LANGUAGE_ALIASES.get(lowered, lowered)

    @property
    def has_metadata(self) -> bool:
        return bool(self.metadata)


@dataclass(frozen=True)
class MultiLanguageBlock:
    """Parsed multi-language block declaration."""

    fence: str
    fence_length: int
    languages: tuple[str, ...]
    sections: tuple[tuple[str, str], ...]
    line: int
    end_line: int
    closed: bool


@dataclass(frozen=True)
class ValidationResult:
    """Result of validating code block syntax."""

    valid: bool
    blocks: tuple[CodeBlock, ...]
    errors: tuple[str, ...]
    diagnostics: tuple[Diagnostic, ...]
    summary: str


def _parse_scalar(raw: str) -> Any:
    value = raw.strip()
    if not value:
        return ""
    if value.startswith('"') and value.endswith('"'):
        try:
            return json.loads(value)
        except ValueError:
            return value[1:-1]
    if value.startswith("'") and value.endswith("'"):
        return value[1:-1].replace("\\'", "'")
    lowered = value.lower()
    if lowered == "true":
        return True
    if lowered == "false":
        return False
    if lowered in {"null", "~"}:
        return None
    if re.fullmatch(r"-?(?:0|[1-9]\d*)", value):
        return int(value)
    if re.fullmatch(r"-?\d+\.\d+", value):
        return float(value)
    return value


def _split_flow_items(raw: str) -> list[str]:
    inner = raw.strip()[1:-1]
    items: list[str] = []
    current: list[str] = []
    quote: str | None = None
    escaped = False
    for char in inner:
        if escaped:
            current.append(char)
            escaped = False
            continue
        if char == "\\" and quote:
            current.append(char)
            escaped = True
            continue
        if quote:
            current.append(char)
            if char == quote:
                quote = None
            continue
        if char in {'"', "'"}:
            quote = char
            current.append(char)
        elif char == ",":
            items.append("".join(current).strip())
            current = []
        else:
            current.append(char)
    if current or inner.strip():
        items.append("".join(current).strip())
    return items


def _parse_metadata_value(raw: str) -> Any:
    value = raw.strip()
    if value.startswith("[") and value.endswith("]"):
        return [_parse_scalar(item) for item in _split_flow_items(value) if item != ""]
    return _parse_scalar(value)


def _leading_metadata(lines: list[str], start_line: int) -> tuple[tuple[CodeMetadata, ...], tuple[Diagnostic, ...], int]:
    metadata: list[CodeMetadata] = []
    errors: list[Diagnostic] = []
    seen: set[str] = set()
    index = 0
    while index < len(lines):
        raw = lines[index]
        line_no = start_line + index
        match = METADATA_LINE.match(raw)
        if match:
            key = match.group("key").lower()
            value = _parse_metadata_value(match.group("value"))
            if key in seen:
                errors.append(Diagnostic("DUPLICATE_METADATA", f"Duplicate code metadata key: {key}", line_no))
            else:
                seen.add(key)
                metadata.append(CodeMetadata(key, value, raw.strip(), line_no))
            index += 1
            continue
        if raw.strip() == "" and index + 1 < len(lines) and METADATA_LINE.match(lines[index + 1]):
            index += 1
            continue
        if METADATA_HINT.match(raw):
            errors.append(Diagnostic("INVALID_METADATA", f"Malformed MAM metadata line: {raw.strip()}", line_no))
            index += 1
            continue
        break
    return tuple(metadata), tuple(errors), index


def parse(document: str, strict: bool = False) -> list[CodeBlock]:
    """Parse fenced code blocks from *document* in source order."""
    lines = document.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    blocks: list[CodeBlock] = []
    index = 0
    while index < len(lines):
        match = FENCE_OPEN.match(lines[index])
        if not match:
            index += 1
            continue
        fence = match.group("fence")
        char = fence[0]
        length = len(fence)
        info = match.group("info").strip()
        raw_language = info.split()[0] if info else ""
        language = LANGUAGE_ALIASES.get(raw_language.lower(), raw_language.lower())
        start_line = index + 1
        index += 1
        body_lines: list[str] = []
        closed = False
        end_line = len(lines)
        while index < len(lines):
            close_match = FENCE_CLOSE.match(lines[index])
            if close_match and close_match.group("fence")[0] == char and len(close_match.group("fence")) >= length:
                closed = True
                end_line = index + 1
                index += 1
                break
            body_lines.append(lines[index])
            index += 1
        metadata, metadata_errors, body_start = _leading_metadata(body_lines, start_line + 1)
        body = "\n".join(body_lines[body_start:])
        kind = language if language in SPECIAL_LANGUAGES else "code"
        blocks.append(CodeBlock(
            fence=fence, fence_length=length, language=language, raw_language=raw_language,
            info=info, metadata=metadata, body=body, line=start_line, end_line=end_line,
            closed=closed, kind=kind, metadata_errors=metadata_errors,
        ))
        if not closed:
            break
    return blocks


def parse_multi_language(document: str) -> list[MultiLanguageBlock]:
    """Parse the documented multi-language block container form."""
    lines = document.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    blocks: list[MultiLanguageBlock] = []
    index = 0
    while index < len(lines):
        match = MULTI_OPEN.match(lines[index])
        if not match:
            index += 1
            continue
        fence = match.group("fence")
        char = fence[0]
        length = len(fence)
        languages = tuple(
            part.split("=")[0].strip().lower()
            for part in match.group("langs").split(",")
        )
        start = index + 1
        index += 1
        sections: list[tuple[str, str]] = []
        current_lang: str | None = None
        current_lines: list[str] = []
        closed = False
        end_line = len(lines)
        header = re.compile(r"^ {0,3}(?P<fence>" + re.escape(char) + r"{" + str(length) + r",})\s*(?P<lang>[A-Za-z_][A-Za-z0-9_-]*)\s*$")
        close = re.compile(r"^ {0,3}" + re.escape(char) + r"{" + str(length) + r",}[ \t]*$")
        while index < len(lines):
            line = lines[index]
            if close.match(line):
                closed = True
                end_line = index + 1
                index += 1
                break
            header_match = header.match(line)
            if header_match:
                if current_lang is not None:
                    sections.append((current_lang, "\n".join(current_lines)))
                current_lang = header_match.group("lang").lower()
                current_lines = []
            elif current_lang is not None:
                current_lines.append(line)
            index += 1
        if current_lang is not None:
            sections.append((current_lang, "\n".join(current_lines)))
        blocks.append(MultiLanguageBlock(fence, length, languages, tuple(sections), start, end_line, closed))
        if not closed:
            break
    return blocks


def validate(document: str, strict: bool = False) -> ValidationResult:
    """Validate code block syntax without executing any code."""
    blocks = parse(document, strict=strict)
    diagnostics: list[Diagnostic] = []
    for block in blocks:
        if block.raw_language == "":
            diagnostics.append(Diagnostic("MISSING_LANGUAGE", "Code block is missing a language identifier", block.line))
        elif not LANGUAGE_PATTERN.match(block.raw_language):
            diagnostics.append(Diagnostic("INVALID_LANGUAGE", f"Invalid code block language: {block.raw_language}", block.line))
        elif strict and block.raw_language.lower() not in KNOWN_LANGUAGES and block.raw_language.lower() not in LANGUAGE_ALIASES and block.language not in SPECIAL_LANGUAGES:
            diagnostics.append(Diagnostic("UNKNOWN_LANGUAGE", f"Unknown code block language: {block.raw_language}", block.line))
        if not block.closed:
            diagnostics.append(Diagnostic("UNCLOSED_FENCE", f"Unclosed code block for language {block.raw_language or '(missing)'}", block.line))
        diagnostics.extend(block.metadata_errors)
        seen_keys: set[str] = set()
        for item in block.metadata:
            if item.key in seen_keys:
                diagnostics.append(Diagnostic("DUPLICATE_METADATA", f"Duplicate code metadata key: {item.key}", item.line))
            seen_keys.add(item.key)
            if item.key == "timeout" and not (isinstance(item.value, str) and TIMEOUT_PATTERN.match(item.value)):
                diagnostics.append(Diagnostic("INVALID_METADATA_VALUE", f"Invalid timeout metadata: {item.value!r}", item.line))
            if item.key == "retries" and not (isinstance(item.value, int) and item.value >= 0):
                diagnostics.append(Diagnostic("INVALID_METADATA_VALUE", f"Invalid retries metadata: {item.value!r}", item.line))
            if item.key == "readonly" and not isinstance(item.value, bool):
                diagnostics.append(Diagnostic("INVALID_METADATA_VALUE", f"Invalid readonly metadata: {item.value!r}", item.line))
            if item.key not in STANDARD_METADATA and not re.fullmatch(r"[a-z_][a-z0-9_]*", item.key):
                diagnostics.append(Diagnostic("INVALID_METADATA_KEY", f"Invalid metadata key: {item.key}", item.line))
        if block.kind == "diff":
            for offset, line in enumerate(block.body.split("\n")):
                if line and not line.startswith(DIFF_PREFIXES):
                    diagnostics.append(Diagnostic(
                        "INVALID_DIFF_LINE",
                        f"Invalid diff line prefix: {line[:1]!r}",
                        block.line + 1 + offset,
                    ))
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
        blocks=tuple(blocks),
        errors=messages,
        diagnostics=tuple(unique),
        summary=summarize(document),
    )


def summarize(document: str) -> str:
    """Return a deterministic summary of parsed code blocks."""
    blocks = parse(document)
    if not blocks:
        return "no code blocks declared"
    languages = sorted({block.canonical_language or "(missing)" for block in blocks})
    metadata_count = sum(len(block.metadata) for block in blocks)
    special = sorted({block.kind for block in blocks if block.kind != "code"})
    closed = sum(1 for block in blocks if block.closed)
    parts = [
        f"{len(blocks)} code block{'s' if len(blocks) != 1 else ''}",
        f"{len(languages)} language{'s' if len(languages) != 1 else ''} ({', '.join(languages)})",
        f"{metadata_count} metadata",
        f"{closed}/{len(blocks)} closed",
    ]
    if special:
        parts.append("special: " + ", ".join(special))
    return "; ".join(parts)
```

## Tests

### Input

```yaml
document: |
  ```python
  # @mam:timeout=30s
  # @mam:retries=2
  print("hello")
  ```
```

### Expected

```yaml
valid: true
languages: ["python"]
metadata: 2
```

### Test Cases

```python
from __future__ import annotations


def test_parse_basic_block():
    document = "```python\nprint('hi')\n```\n"
    blocks = parse(document)
    assert len(blocks) == 1
    block = blocks[0]
    assert block.language == "python"
    assert block.canonical_language == "python"
    assert block.body == "print('hi')"
    assert block.closed is True
    assert block.line == 1
    assert block.end_line == 3


def test_parse_tilde_fence_and_alias():
    blocks = parse("~~~py\nresult = 1\n~~~\n")
    assert len(blocks) == 1
    assert blocks[0].fence == "~~~"
    assert blocks[0].raw_language == "py"
    assert blocks[0].canonical_language == "python"


def test_parse_metadata_and_values():
    document = (
        "```python\n"
        "# @mam:timeout=30s\n"
        '# @mam.title="Tokenizer"\n'
        "// @mam.retries=3\n"
        "<!-- @mam.requires=[\"python\",\"json\"] -->\n"
        "print('ok')\n"
        "```\n"
    )
    block = parse(document)[0]
    values = {item.key: item.value for item in block.metadata}
    assert values["timeout"] == "30s"
    assert values["title"] == "Tokenizer"
    assert values["retries"] == 3
    assert values["requires"] == ["python", "json"]
    assert block.body == "print('ok')"


def test_nested_fence_and_longer_outer_fence():
    document = "````markdown\n```python\nprint('inner')\n```\n````\n"
    block = parse(document)[0]
    assert block.language == "markdown"
    assert block.closed is True
    assert "```python" in block.body
    assert block.fence_length == 4


def test_multiple_blocks_and_positions():
    document = "```js\nconst a = 1;\n```\n\ntext\n\n```ts\nconst b: number = 2;\n```\n"
    blocks = parse(document)
    assert [block.canonical_language for block in blocks] == ["javascript", "typescript"]
    assert [block.line for block in blocks] == [1, 7]


def test_special_block_kinds():
    document = "```diff\n+ added\n- removed\n```\n```output\nok\n```\n```result\n42\n```\n"
    blocks = parse(document)
    assert [block.kind for block in blocks] == ["diff", "output", "result"]


def test_unclosed_and_invalid_language_validation():
    result = validate("```123 bad\nprint(1)\n")
    codes = {item.code for item in result.diagnostics}
    assert "INVALID_LANGUAGE" in codes
    assert "UNCLOSED_FENCE" in codes
    assert result.valid is False


def test_missing_language_and_strict_unknown_language():
    missing = validate("```\nplain\n```\n")
    assert any(item.code == "MISSING_LANGUAGE" for item in missing.diagnostics)
    custom = validate("```custom-lang\nbody\n```\n")
    assert custom.valid is True
    strict = validate("```custom-lang\nbody\n```\n", strict=True)
    assert any(item.code == "UNKNOWN_LANGUAGE" for item in strict.diagnostics)


def test_metadata_validation_errors():
    result = validate(
        "```python\n"
        "# @mam:timeout=forever\n"
        "# @mam:retries=-1\n"
        "# @mam:readonly=yes\n"
        "# @mam:timeout=1s\n"
        "# @mam:not valid\n"
        "pass\n"
        "```\n"
    )
    codes = [item.code for item in result.diagnostics]
    assert "INVALID_METADATA_VALUE" in codes
    assert "DUPLICATE_METADATA" in codes
    assert "INVALID_METADATA" in codes
    assert result.valid is False


def test_diff_prefix_validation():
    good = validate("```diff\n@@ -1 +1 @@\n-old\n+new\n```\n")
    assert good.valid is True
    bad = validate("```diff\nnot a diff line\n```\n")
    assert any(item.code == "INVALID_DIFF_LINE" for item in bad.diagnostics)


def test_multi_language_block():
    document = "```python, javascript\n```python\nprint(1)\n```javascript\nconsole.log(2)\n```\n"
    blocks = parse_multi_language(document)
    assert len(blocks) == 1
    assert blocks[0].languages == ("python", "javascript")
    assert blocks[0].sections[0][0] == "python"
    assert blocks[0].sections[1][0] == "javascript"
    assert blocks[0].closed is True


def test_summarize_and_empty():
    assert summarize("") == "no code blocks declared"
    summary = summarize("```python\n# @mam:timeout=1s\npass\n```\n")
    assert "1 code block" in summary
    assert "python" in summary
    assert "1 metadata" in summary
    assert "1/1 closed" in summary


if __name__ == "__main__":
    tests = sorted(
        (name, obj) for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, test in tests:
        test()
    print(f"{len(tests)} codeblock tests passed")
```

## Examples

### Parse and Validate Blocks

```python
sample = (
    "```python\n"
    "# @mam:timeout=30s\n"
    "print('hello')\n"
    "```\n"
    "```diff\n"
    "+ added\n"
    "- removed\n"
    "```\n"
)
report = validate(sample)
result = {
    "valid": report.valid,
    "summary": report.summary,
    "languages": [block.canonical_language for block in report.blocks],
    "metadata": {item.key: item.value for item in report.blocks[0].metadata},
}
print(result["summary"])
```

### Expected Flow

```text
Document -> Scan Fences -> Extract Language/Metadata -> Parse Body -> Validate -> Summarize -> Output
```

## Conformance

- Open and closing fences use the same fence character with at least three characters.
- Closing fences are at least as long as the opening fence and contain only trailing whitespace.
- Nested shorter fences remain in block body text.
- The first token after the fence is the language identifier.
- Language aliases map to canonical names.
- Metadata annotations support `@mam.` and `@mam:` forms across documented comment prefixes.
- Standard metadata values validate timeout, retries, and readonly forms.
- Diff blocks validate line prefixes.
- Unclosed blocks, missing or invalid languages, and malformed metadata produce deterministic diagnostics.
- Multi-language containers parse language lists and nested language sections.
- Parsing, validation, and summarization never execute code or mutate external state.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| missing language | `MISSING_LANGUAGE` | add a language identifier after the opening fence |
| malformed language | `INVALID_LANGUAGE` | use letters, digits, underscores, and hyphens starting with a letter |
| unknown language in strict mode | `UNKNOWN_LANGUAGE` | use a documented language or disable strict mode |
| unclosed block | `UNCLOSED_FENCE` | add a matching closing fence |
| malformed metadata | `INVALID_METADATA` | use `@mam.<key>=<value>` or `@mam:<key>=<value>` |
| duplicate metadata | `DUPLICATE_METADATA` | keep one annotation per key |
| invalid standard value | `INVALID_METADATA_VALUE` | use a valid timeout, retry count, or boolean |
| bad diff line | `INVALID_DIFF_LINE` | prefix every diff line with `+`, `-`, ` `, or `@@` |

## Quick Reference

- Fences: three or more backticks or tildes, up to three leading spaces.
- Languages: documented names, aliases, or custom identifier pattern.
- Special kinds: `diff`, `output`, `result`.
- Metadata: `@mam:timeout=30s`, `@mam.retries=2`, `@mam.requires=["json"]`.
- Entry points: `parse(document)`, `parse_multi_language(document)`, `validate(document, strict=False)`, `summarize(document)`.
- Diagnostic codes: `MISSING_LANGUAGE`, `INVALID_LANGUAGE`,
  `UNKNOWN_LANGUAGE`, `UNCLOSED_FENCE`, `INVALID_METADATA`,
  `DUPLICATE_METADATA`, `INVALID_METADATA_VALUE`, `INVALID_METADATA_KEY`,
  `INVALID_DIFF_LINE`.

## Related Modules

- `grammar-tokens`
- `grammar-section`
- `grammar-frontmatter`
- `grammar-inline`

## References

- `spec/grammar/codeblock-grammar.bnf`
- `spec/sections/javascript.mam`
- `spec/sections/python.mam`
- `docs/guides/codeblocks.md`
