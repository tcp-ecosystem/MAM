---
# MAM Metadata
id: grammar-tokens
name: Token Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Defines the token inventory of the MAM lexer and ships a reference tokenizer
  that classifies headings, fences, lists, tables, YAML and whitespace with
  line and column positions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - tokens
  - specification

dependencies: []

capabilities:
  - tokenize
  - classify

permissions:
  memory:
    - local
---

# Token Grammar Module

## Purpose

Defines every token the MAM lexer emits and ships a deterministic reference
lexer that turns MAM source into a positioned token stream. The lexer models the
state machine documented in `spec/grammar/token-reference.md`: a normal state
for Markdown block structure, a YAML front matter state, a fenced code state
that preserves raw content, table states that distinguish header, alignment and
body rows, and an inline scanner for formatting, links, footnotes, citations,
math and HTML entities.

Every token carries a stable `type`, its exact source `value`, and a 1-based
`line` and `column`. Diagnostics use stable codes so editors, parsers, linters
and formatters report identical positions for identical input. Unknown control
characters are emitted as `ERROR` tokens rather than dropped, and an unclosed
fence or front matter block is always reported as an error.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| source | string | Yes | MAM module text or Markdown fragment to tokenize |
| include_whitespace | boolean | No | Emit NEWLINE and leading INDENT tokens (default: false) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| tokens | list | Token records `{type, value, line, column}` in source order, ending with EOF |
| counts | object | Number of tokens emitted per token type |
| errors | list | Error messages for unclosed fences, front matter and invalid characters |
| warnings | list | Non-fatal diagnostics such as unknown code fence languages |
| diagnostics | list | Structured diagnostics `{severity, code, message, line, column}` |
| valid | boolean | True when no error-severity diagnostic was emitted |

## Capabilities

### tokenize

Scans source text and returns the ordered token stream, per-type counts, error
and warning lists, structured diagnostics and a validity flag. The scanner is
pure, deterministic and never performs I/O.

### classify

Reports the stable token inventory, the token count per category and per type,
encountered fence languages and any diagnostics produced while classifying a
source document.

## Rules

- Token types are stable and documented in `spec/grammar/token-reference.md`.
- Positions are 1-based lines and columns; a UTF-8 BOM is stripped before scanning.
- CRLF and CR line endings are normalized to LF before line splitting.
- Front matter is recognized only when the first line is exactly `---` and is
  terminated by the next `---` line.
- Backtick and tilde code fences of three or more characters are supported;
  a closing fence must use the same character and be at least as long.
- A line matching `# @mam:key=value` inside a fence emits `CODE_METADATA`.
- Unclosed code fences and unclosed front matter are errors, never silent tokens.
- Control characters other than tab and newline become `ERROR` tokens and emit
  an `INVALID_CHARACTER` diagnostic at the offending column.
- The token stream always ends with an `EOF` token and is deterministic for
  identical input and options.

## Workflow

```mermaid
flowchart TD
    A[Source Text] --> B[Strip BOM and Normalize Newlines]
    B --> C{Opening Frontmatter?}
    C -->|Yes| D[Lex YAML Until Closing Separator]
    C -->|No| E[Scan Normal Lines]
    D --> E
    E --> F{Inside Code Fence?}
    F -->|Yes| G[Lex Metadata or Raw Content]
    F -->|No| H[Lex Block Construct]
    H --> I[Heading Rule List Table Quote Text]
    G --> J[Emit Positioned Token]
    I --> J
    J --> K{More Lines?}
    K -->|Yes| E
    K -->|No| L[Close Open Constructs and Diagnose]
    L --> M[Append EOF and Build Counts]
```

## Python

```python
"""Deterministic reference lexer for the MAM token grammar."""
from __future__ import annotations
from dataclasses import dataclass
import re
from typing import Any
VALID_LANGUAGES = frozenset("""python py javascript js typescript ts rust rs go shell bash sh zsh yaml yml json mermaid markdown md html css sql ruby java c cpp csharp cs php swift kotlin dart lua r perl toml xml dockerfile makefile""".split())
INVENTORY = """EOF ERROR NEWLINE INDENT WHITESPACE FRONTMATTER_SEPARATOR YAML_KEY YAML_COLON YAML_VALUE YAML_LIST_MARKER YAML_LIST_ITEM YAML_COMMENT HEADING_1 HEADING_2 HEADING_3 HEADING_4 HEADING_5 HEADING_6 HEADING_TEXT CODE_FENCE_BACKTICK CODE_FENCE_TILDE CODE_FENCE_END CODE_LANGUAGE CODE_METADATA CODE_CONTENT BULLET_LIST NUMBERED_LIST TASK_CHECKED TASK_UNCHECKED TABLE_ROW TABLE_SEPARATOR TABLE_HEADER_CELL TABLE_ROW_CELL TABLE_HYPHEN TABLE_ALIGN_LEFT TABLE_ALIGN_RIGHT TABLE_ALIGN_CENTER BLOCKQUOTE HORIZONTAL_RULE BOLD_OPEN BOLD_CLOSE BOLD_ITALIC_OPEN BOLD_ITALIC_CLOSE ITALIC_OPEN ITALIC_CLOSE STRIKETHROUGH_OPEN STRIKETHROUGH_CLOSE INLINE_CODE_OPEN INLINE_CODE_CONTENT INLINE_CODE_CLOSE LINK_OPEN LINK_CLOSE LINK_URL_OPEN LINK_URL_CLOSE URL IMAGE_MARKER FOOTNOTE_REF_OPEN FOOTNOTE_REF_CLOSE CITATION_REF_OPEN CITATION_REF_CLOSE MATH_INLINE_OPEN MATH_INLINE_CLOSE MATH_DISPLAY_OPEN MATH_DISPLAY_CLOSE MATH_CONTENT ESCAPE HTML_ENTITY HTML_DECIMAL HTML_HEX TEXT""".split()
FENCE_OPEN = re.compile(r"^(?P<indent>[ \t]*)(?P<fence>`{3,}|~{3,})(?P<info>.*)$")
FENCE_CLOSE = re.compile(r"^[ \t]*(?P<fence>`{3,}|~{3,})[ \t]*$")
HEADING = re.compile(r"^(?P<hashes>#{1,6})[ \t]+(?P<text>.*?)[ \t]*$")
HORIZONTAL_RULE = re.compile(r"^[ ]{0,3}(?P<ch>[-*_])(?:[ ]*(?P=ch)){2,}[ ]*$")
BULLET = re.compile(r"^(?P<indent>[ \t]*)(?P<marker>[-*+])[ \t]+(?P<body>.*)$")
NUMBERED = re.compile(r"^(?P<indent>[ \t]*)(?P<marker>\d+\.)[ \t]+(?P<body>.*)$")
TASK_BOX = re.compile(r"^\[(?P<state>[ xX])\][ \t]*")
BLOCKQUOTE = re.compile(r"^(?P<indent>[ \t]*)>[ \t]?(?P<body>.*)$")
YAML_KEY = re.compile(r"^(?P<indent>[ \t]*)(?P<key>[A-Za-z_][\w-]*):(?:[ \t]+(?P<value>.*))?$")
YAML_ITEM = re.compile(r"^(?P<indent>[ \t]*)-[ \t]+(?P<value>.*)$")
TABLE_SEPARATOR_CELL = re.compile(r"^:?-{3,}:?$")
CODE_METADATA = re.compile(r"^[ \t]*#\s*@mam:(?P<key>[A-Za-z_][\w.-]*)\s*=\s*(?P<value>.*?)\s*$")
LANGUAGE_TOKEN = re.compile(r"^[A-Za-z0-9_+#.-]+$")
HTML_ENTITY = re.compile(r"&(?:[A-Za-z]+|#\d+|#x[0-9A-Fa-f]+);")
ESCAPABLE = frozenset("\\`*_{}[]()#+-.!|~>")
PAIRED = (("***", "BOLD_ITALIC_OPEN", "BOLD_ITALIC_CLOSE"), ("**", "BOLD_OPEN", "BOLD_CLOSE"), ("~~", "STRIKETHROUGH_OPEN", "STRIKETHROUGH_CLOSE"))
@dataclass(frozen=True)
class Token:
    """One positioned lexeme produced by the MAM lexer."""
    type: str
    value: str
    line: int
    column: int
    offset: int
    def to_dict(self) -> dict[str, Any]:
        return {"type": self.type, "value": self.value, "line": self.line, "column": self.column}
@dataclass(frozen=True)
class Diagnostic:
    """A structured lexer diagnostic with a stable code and position."""
    severity: str
    code: str
    message: str
    line: int
    column: int
    def to_dict(self) -> dict[str, Any]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "line": self.line, "column": self.column}
@dataclass(frozen=True)
class LexResult:
    """Immutable result of lexing a MAM source string."""
    tokens: tuple[Token, ...]
    diagnostics: tuple[Diagnostic, ...]
    @property
    def errors(self) -> tuple[str, ...]: return tuple(d.message for d in self.diagnostics if d.severity == "error")
    @property
    def warnings(self) -> tuple[Diagnostic, ...]: return tuple(d for d in self.diagnostics if d.severity == "warning")
    @property
    def valid(self) -> bool: return not self.errors
    @property
    def counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for token in self.tokens:
            counts[token.type] = counts.get(token.type, 0) + 1
        return counts
    def to_dict(self) -> dict[str, Any]:
        return {"tokens": [t.to_dict() for t in self.tokens], "counts": self.counts, "errors": list(self.errors),
                "warnings": [d.to_dict() for d in self.warnings],
                "diagnostics": [d.to_dict() for d in self.diagnostics], "valid": self.valid}
def validate_language(language: str) -> bool:
    """Return True when a fence language is in the documented language set."""
    return language.strip().lower() in VALID_LANGUAGES
def token_category(kind: str) -> str:
    """Map a token type to its documented token category."""
    if kind in {"EOF", "ERROR"}: return "special"
    if kind in {"NEWLINE", "INDENT", "WHITESPACE"}: return "whitespace"
    if kind == "FRONTMATTER_SEPARATOR" or kind.startswith("YAML_"): return "frontmatter"
    if kind.startswith("HEADING_"): return "heading"
    if kind.startswith("CODE_"): return "code"
    if kind in {"BULLET_LIST", "NUMBERED_LIST", "TASK_CHECKED", "TASK_UNCHECKED"}: return "list"
    if kind.startswith("TABLE_"): return "table"
    if kind in {"BLOCKQUOTE", "HORIZONTAL_RULE"}: return "block"
    return "text" if kind == "TEXT" else "inline"
def _table_cells(raw: str, start_col: int) -> list[tuple[str, int]]:
    """Split a pipe table row into stripped cells with 1-based columns."""
    pipes = [index for index, char in enumerate(raw) if char == "|"]
    cells: list[tuple[str, int]] = []
    for position, left in enumerate(pipes):
        last = position == len(pipes) - 1
        right = len(raw) if last else pipes[position + 1]
        if last and right <= left + 1:
            continue
        segment = raw[left + 1:right]
        leading = len(segment) - len(segment.lstrip())
        cells.append((segment.strip(), start_col + left + 1 + leading))
    return cells
def lex(source: str, include_whitespace: bool = False) -> LexResult:
    """Lex MAM source into positioned tokens and structured diagnostics."""
    source = source[1:] if source.startswith("\ufeff") else source
    normalized = source.replace("\r\n", "\n").replace("\r", "\n")
    lines = [] if normalized == "" else (normalized[:-1].split("\n") if normalized.endswith("\n") else normalized.split("\n"))
    offsets: list[int] = []
    cursor = 0
    for line in lines:
        offsets.append(cursor)
        cursor += len(line) + 1
    tokens: list[Token] = []
    diagnostics: list[Diagnostic] = []
    def emit(kind: str, value: str, line: int, column: int, offset: int = 0) -> None:
        tokens.append(Token(kind, value, line, column, offset))
    def scan_inline(raw: str, line: int, start_col: int, base_offset: int) -> None:
        length, index, plain = len(raw), 0, 0
        def flush(end: int) -> None:
            nonlocal plain
            if end > plain:
                emit("TEXT", raw[plain:end], line, start_col + plain, base_offset + plain)
            plain = end
        def part(kind: str, value: str, position: int) -> None:
            emit(kind, value, line, start_col + position, base_offset + position)
        while index < length:
            char = raw[index]
            if char == "\\" and index + 1 < length and raw[index + 1] in ESCAPABLE:
                flush(index); part("ESCAPE", raw[index:index + 2], index); index += 2; plain = index; continue
            match = HTML_ENTITY.match(raw, index) if char == "&" else None
            if match:
                flush(index); entity = match.group(0); lowered = entity.lower()
                kind = "HTML_HEX" if lowered.startswith("&#x") else "HTML_DECIMAL" if lowered.startswith("&#") else "HTML_ENTITY"
                part(kind, entity, index); index = match.end(); plain = index; continue
            if (char == "!" and index + 1 < length and raw[index + 1] == "[") or char == "[":
                image = char == "!"; start = index + 1 if image else index
                if not image and start + 1 < length and raw[start + 1] in "^@":
                    close = raw.find("]", start + 2)
                    if close != -1:
                        flush(index); mark = raw[start + 1]; kind = "FOOTNOTE" if mark == "^" else "CITATION"
                        part(kind + "_REF_OPEN", raw[start:start + 2], start)
                        if close > start + 2:
                            part("TEXT", raw[start + 2:close], start + 2)
                        part(kind + "_REF_CLOSE", "]", close); index = close + 1; plain = index; continue
                close = raw.find("](", start + 1)
                end = raw.find(")", close + 2) if close != -1 else -1
                if close != -1 and end != -1:
                    flush(index)
                    if image:
                        part("IMAGE_MARKER", "!", index)
                    part("LINK_OPEN", "[", start)
                    if close > start + 1:
                        part("TEXT", raw[start + 1:close], start + 1)
                    part("LINK_CLOSE", "]", close); part("LINK_URL_OPEN", "(", close + 1)
                    if end > close + 2:
                        part("URL", raw[close + 2:end], close + 2)
                    part("LINK_URL_CLOSE", ")", end); index = end + 1; plain = index; continue
            if char == "$":
                delimiter = "$$" if raw.startswith("$$", index) else "$"
                close = raw.find(delimiter, index + len(delimiter))
                if close != -1:
                    flush(index); tag = "MATH_DISPLAY" if delimiter == "$$" else "MATH_INLINE"
                    part(tag + "_OPEN", delimiter, index)
                    if close > index + len(delimiter):
                        part("MATH_CONTENT", raw[index + len(delimiter):close], index + len(delimiter))
                    part(tag + "_CLOSE", delimiter, close); index = close + len(delimiter); plain = index; continue
            if char == "`":
                run = 1
                while index + run < length and raw[index + run] == "`":
                    run += 1
                delimiter = "`" * run; close = raw.find(delimiter, index + run)
                if close != -1:
                    flush(index); part("INLINE_CODE_OPEN", delimiter, index)
                    if close > index + run:
                        part("INLINE_CODE_CONTENT", raw[index + run:close], index + run)
                    part("INLINE_CODE_CLOSE", delimiter, close); index = close + run; plain = index; continue
            handled = False
            for delimiter, open_kind, close_kind in PAIRED:
                if raw.startswith(delimiter, index):
                    close = raw.find(delimiter, index + len(delimiter))
                    if close != -1:
                        flush(index); part(open_kind, delimiter, index)
                        if close > index + len(delimiter):
                            part("TEXT", raw[index + len(delimiter):close], index + len(delimiter))
                        part(close_kind, delimiter, close); index = close + len(delimiter); plain = index; handled = True
                    break
            if handled:
                continue
            if char == "*" and not raw.startswith("**", index):
                close = raw.find("*", index + 1)
                if close != -1 and not raw.startswith("**", close):
                    flush(index); part("ITALIC_OPEN", "*", index)
                    if close > index + 1:
                        part("TEXT", raw[index + 1:close], index + 1)
                    part("ITALIC_CLOSE", "*", close); index = close + 1; plain = index; continue
            index += 1
        flush(length)
    def emit_controls(raw: str, line: int, offset: int) -> bool:
        bad = [(pos, ch) for pos, ch in enumerate(raw) if (ord(ch) < 32 and ch != "\t") or ord(ch) == 127]
        if not bad:
            return False
        cursor_index = 0
        for position, char in bad:
            if position > cursor_index:
                emit("TEXT", raw[cursor_index:position], line, cursor_index + 1, offset + cursor_index)
            emit("ERROR", char, line, position + 1, offset + position)
            diagnostics.append(Diagnostic("error", "INVALID_CHARACTER", f"Unexpected control character U+{ord(char):04X}", line, position + 1))
            cursor_index = position + 1
        if cursor_index < len(raw):
            emit("TEXT", raw[cursor_index:], line, cursor_index + 1, offset + cursor_index)
        return True
    def emit_prefix(raw: str, line: int, offset: int) -> None:
        leading = raw[:len(raw) - len(raw.lstrip(" \t"))]
        if include_whitespace and leading: emit("INDENT", leading, line, 1, offset)
    def emit_newline(raw: str, line: int, offset: int) -> None:
        if include_whitespace: emit("NEWLINE", "\n", line, len(raw) + 1, offset + len(raw))
    def lex_yaml(raw: str, line: int, offset: int) -> None:
        stripped = raw.strip()
        if not stripped:
            return
        hash_index = raw.find("#")
        if stripped.startswith("#"):
            emit("YAML_COMMENT", raw[hash_index:].strip(), line, hash_index + 1, offset + hash_index); return
        match = YAML_ITEM.match(raw)
        if match:
            indent = len(match.group("indent")); emit("YAML_LIST_MARKER", "-", line, indent + 1, offset + indent)
            value = match.group("value").rstrip(); value_index = match.start("value"); leading = len(value) - len(value.lstrip())
            emit("YAML_LIST_ITEM", value.strip(), line, value_index + leading + 1, offset + value_index + leading); return
        match = YAML_KEY.match(raw)
        if match:
            indent = len(match.group("indent")); key = match.group("key")
            emit("YAML_KEY", key, line, indent + 1, offset + indent)
            colon = raw.find(":", indent + len(key)); emit("YAML_COLON", ":", line, colon + 1, offset + colon)
            value = match.group("value")
            if value is not None and value.strip():
                value_index = match.start("value"); leading = len(value) - len(value.lstrip())
                emit("YAML_VALUE", value.strip(), line, value_index + leading + 1, offset + value_index + leading)
            return
        leading = len(raw) - len(raw.lstrip(" \t"))
        emit("YAML_VALUE", stripped, line, leading + 1, offset + leading)
    def lex_table(raw: str, line: int, offset: int, state: dict[str, str | None]) -> None:
        cells = _table_cells(raw, 1); trimmed = raw.strip()
        leading = len(raw) - len(raw.lstrip(" \t")); row_col = leading + 1
        separator = bool(cells) and all(cell and TABLE_SEPARATOR_CELL.match(cell) for cell, _ in cells)
        mode = state["mode"]
        if mode == "header" and not separator:
            diagnostics.append(Diagnostic("warning", "TABLE_SEPARATOR_MISSING", "Table header is not followed by a separator row", line, row_col))
        if separator and mode in (None, "header"):
            if mode is None:
                diagnostics.append(Diagnostic("warning", "TABLE_HEADER_MISSING", "Table starts with a separator row", line, row_col))
            emit("TABLE_SEPARATOR", trimmed, line, row_col, offset + leading)
            for cell, column in cells:
                kind = "TABLE_ALIGN_CENTER" if cell.startswith(":") and cell.endswith(":") else "TABLE_ALIGN_RIGHT" if cell.endswith(":") else "TABLE_ALIGN_LEFT" if cell.startswith(":") else "TABLE_HYPHEN"
                emit(kind, cell, line, column, offset + column - 1)
            state["mode"] = "body"; return
        if mode is None:
            emit("TABLE_ROW", trimmed, line, row_col, offset + leading)
            for cell, column in cells:
                emit("TABLE_HEADER_CELL", cell, line, column, offset + column - 1)
            state["mode"] = "header"; return
        emit("TABLE_ROW", trimmed, line, row_col, offset + leading)
        for cell, column in cells:
            emit("TABLE_ROW_CELL", cell, line, column, offset + column - 1)
        state["mode"] = "body"
    index = 0
    if lines and lines[0].strip() == "---":
        emit("FRONTMATTER_SEPARATOR", "---", 1, 1, 0); index = 1; closed = False
        while index < len(lines):
            raw, line, offset = lines[index], index + 1, offsets[index]
            emit_prefix(raw, line, offset)
            if raw.strip() == "---":
                emit("FRONTMATTER_SEPARATOR", "---", line, 1, offset); closed = True
                emit_newline(raw, line, offset); index += 1; break
            if not emit_controls(raw, line, offset):
                lex_yaml(raw, line, offset)
            emit_newline(raw, line, offset); index += 1
        if not closed:
            diagnostics.append(Diagnostic("error", "UNCLOSED_FRONTMATTER", "Unclosed frontmatter", 1, 1))
    fence: tuple[str, int, int, int] | None = None
    table_state: dict[str, str | None] = {"mode": None}
    while index < len(lines):
        raw, line, offset = lines[index], index + 1, offsets[index]
        emit_prefix(raw, line, offset)
        if emit_controls(raw, line, offset):
            emit_newline(raw, line, offset); index += 1; continue
        if fence is not None:
            fence_char, fence_length, open_line, open_col = fence
            close_match = FENCE_CLOSE.match(raw)
            if close_match and close_match.group("fence")[0] == fence_char and len(close_match.group("fence")) >= fence_length:
                value = close_match.group("fence"); indent = raw.find(value)
                emit("CODE_FENCE_END", value, line, indent + 1, offset + indent); fence = None
            elif CODE_METADATA.match(raw):
                emit("CODE_METADATA", raw.strip(), line, 1, offset)
            else:
                emit("CODE_CONTENT", raw, line, 1, offset)
            emit_newline(raw, line, offset); index += 1; continue
        if raw.strip() == "":
            table_state["mode"] = None; emit_newline(raw, line, offset); index += 1; continue
        fence_match = FENCE_OPEN.match(raw)
        if fence_match:
            table_state["mode"] = None
            indent = len(fence_match.group("indent")); fence_value = fence_match.group("fence")
            fence_char = fence_value[0]
            emit("CODE_FENCE_BACKTICK" if fence_char == "`" else "CODE_FENCE_TILDE", fence_value, line, indent + 1, offset + indent)
            info = fence_match.group("info")
            if info.strip():
                info_start = fence_match.start("info"); stripped_info = info.strip()
                language_index = info_start + info.find(stripped_info); language = stripped_info.split()[0]
                emit("CODE_LANGUAGE", language, line, language_index + 1, offset + language_index)
                if not LANGUAGE_TOKEN.match(language):
                    diagnostics.append(Diagnostic("warning", "INVALID_LANGUAGE", f"Invalid code fence language {language!r}", line, language_index + 1))
                elif not validate_language(language):
                    diagnostics.append(Diagnostic("warning", "UNKNOWN_LANGUAGE", f"Unknown code fence language {language!r}", line, language_index + 1))
            fence = (fence_char, len(fence_value), line, indent + 1)
            emit_newline(raw, line, offset); index += 1; continue
        heading_match = HEADING.match(raw)
        if heading_match:
            table_state["mode"] = None; hashes = heading_match.group("hashes")
            emit(f"HEADING_{len(hashes)}", hashes, line, 1, offset)
            text_value = heading_match.group("text").strip()
            if text_value:
                text_index = heading_match.start("text") + heading_match.group("text").find(text_value)
                emit("HEADING_TEXT", text_value, line, text_index + 1, offset + text_index)
            emit_newline(raw, line, offset); index += 1; continue
        if HORIZONTAL_RULE.match(raw):
            table_state["mode"] = None; leading = len(raw) - len(raw.lstrip(" "))
            emit("HORIZONTAL_RULE", raw.strip(), line, leading + 1, offset + leading)
            emit_newline(raw, line, offset); index += 1; continue
        if raw.strip().startswith("|"):
            lex_table(raw, line, offset, table_state); emit_newline(raw, line, offset); index += 1; continue
        table_state["mode"] = None
        quote_match = BLOCKQUOTE.match(raw)
        if quote_match:
            indent = len(quote_match.group("indent")); emit("BLOCKQUOTE", ">", line, indent + 1, offset + indent)
            body = quote_match.group("body")
            if body.strip():
                body_index = quote_match.start("body")
                scan_inline(raw[body_index:], line, body_index + 1, offset + body_index)
            emit_newline(raw, line, offset); index += 1; continue
        bullet_match = BULLET.match(raw)
        if bullet_match:
            indent = len(bullet_match.group("indent")); marker = bullet_match.group("marker")
            emit("BULLET_LIST", marker, line, indent + 1, offset + indent)
            body = bullet_match.group("body"); body_index = bullet_match.start("body")
            task_match = TASK_BOX.match(body)
            if task_match:
                box_kind = "TASK_CHECKED" if task_match.group("state").lower() == "x" else "TASK_UNCHECKED"
                emit(box_kind, task_match.group(0).strip()[:3], line, body_index + 1, offset + body_index)
                rest = body[task_match.end():]; rest_index = body_index + task_match.end()
                if rest.strip():
                    scan_inline(rest, line, rest_index + 1, offset + rest_index)
            elif body.strip():
                scan_inline(body, line, body_index + 1, offset + body_index)
            emit_newline(raw, line, offset); index += 1; continue
        number_match = NUMBERED.match(raw)
        if number_match:
            indent = len(number_match.group("indent")); marker = number_match.group("marker")
            emit("NUMBERED_LIST", marker, line, indent + 1, offset + indent)
            body = number_match.group("body"); body_index = number_match.start("body")
            if body.strip():
                scan_inline(body, line, body_index + 1, offset + body_index)
            emit_newline(raw, line, offset); index += 1; continue
        scan_inline(raw, line, 1, offset); emit_newline(raw, line, offset); index += 1
    if fence is not None:
        _, _, open_line, open_col = fence
        diagnostics.append(Diagnostic("error", "UNCLOSED_CODE_FENCE", "Unclosed code fence", open_line, open_col))
    eof_line, eof_column = (len(lines), len(lines[-1]) + 1) if lines else (1, 1)
    emit("EOF", "", eof_line, eof_column, len(normalized))
    return LexResult(tokens=tuple(tokens), diagnostics=tuple(diagnostics))
def tokenize(source: str, include_whitespace: bool = False) -> dict[str, Any]:
    """Tokenize MAM source and return a JSON-serializable result mapping."""
    return lex(source, include_whitespace=include_whitespace).to_dict()
def classify(source: str, include_whitespace: bool = False) -> dict[str, Any]:
    """Report the token inventory, category counts and per-type counts."""
    result = lex(source, include_whitespace=include_whitespace)
    categories: dict[str, int] = {}
    for token in result.tokens:
        category = token_category(token.type)
        categories[category] = categories.get(category, 0) + 1
    languages = sorted({t.value.lower() for t in result.tokens if t.type == "CODE_LANGUAGE"})
    return {"inventory": sorted(INVENTORY), "counts": result.counts, "categories": categories,
            "token_count": len(result.tokens), "languages": languages, "errors": list(result.errors),
            "warnings": [d.to_dict() for d in result.warnings], "valid": result.valid}
```

## Tests

### Input

```yaml
source: |
  ---
  id: sample
  tags:
    - grammar
    - tokens
  ---

  # Sample

  ## Purpose

  Explain the sample.

  ```python
  # @mam:version=1
  print("ok")
  ```
include_whitespace: false
```

### Expected

```yaml
errors: []
warnings: []
valid: true
counts:
  FRONTMATTER_SEPARATOR: 2
  YAML_KEY: 2
  YAML_COLON: 2
  YAML_LIST_ITEM: 2
  HEADING_1: 1
  HEADING_2: 1
  CODE_FENCE_BACKTICK: 1
  CODE_LANGUAGE: 1
  CODE_METADATA: 1
  CODE_CONTENT: 1
  CODE_FENCE_END: 1
  EOF: 1
```

```python
SAMPLE = "---\nid: sample\ntags:\n  - grammar\n  - tokens\n---\n\n# Sample\n\n## Purpose\n\nExplain the sample.\n\n```python\n# @mam:version=1\nprint(\"ok\")\n```"


def test_frontmatter_and_headings():
    result = tokenize(SAMPLE)
    assert result["errors"] == [] and result["warnings"] == []
    kinds = [token["type"] for token in result["tokens"]]
    assert kinds[0] == "FRONTMATTER_SEPARATOR" and kinds.count("FRONTMATTER_SEPARATOR") == 2
    assert result["counts"]["YAML_KEY"] == 2 and result["counts"]["YAML_COLON"] == 2
    assert result["counts"]["YAML_LIST_ITEM"] == 2
    heading = next(token for token in result["tokens"] if token["type"] == "HEADING_1")
    assert (heading["line"], heading["column"], heading["value"]) == (8, 1, "#")
    texts = [token["value"] for token in result["tokens"] if token["type"] == "HEADING_TEXT"]
    assert texts == ["Sample", "Purpose"]


def test_fences_metadata_and_languages():
    result = tokenize(SAMPLE)
    assert result["counts"]["CODE_FENCE_BACKTICK"] == 1 and result["counts"]["CODE_LANGUAGE"] == 1
    assert result["counts"]["CODE_METADATA"] == 1 and result["counts"]["CODE_CONTENT"] == 1
    assert result["counts"]["CODE_FENCE_END"] == 1
    tilde = tokenize("~~~brainfuck\n+++\n~~~")
    assert tilde["errors"] == [] and tilde["counts"]["CODE_FENCE_TILDE"] == 1
    assert any(item["code"] == "UNKNOWN_LANGUAGE" for item in tilde["warnings"])
    assert validate_language("PYTHON") and not validate_language("brainfuck")


def test_unclosed_constructs_and_controls():
    fence = tokenize("```python\nprint('x')")
    assert fence["errors"] == ["Unclosed code fence"] and fence["valid"] is False
    assert any(item["code"] == "UNCLOSED_CODE_FENCE" for item in fence["diagnostics"])
    front = tokenize("---\nid: sample\nname: Sample\n")
    assert front["errors"] == ["Unclosed frontmatter"] and front["valid"] is False
    control = tokenize("ok\x00bad")
    error = next(token for token in control["tokens"] if token["type"] == "ERROR")
    assert (error["line"], error["column"]) == (1, 3)
    assert control["errors"] == ["Unexpected control character U+0000"]


def test_lists_tables_and_quotes():
    listed = tokenize("- item\n  - nested\n1. first\n- [x] done\n- [ ] todo\n> quoted\n---\n")
    assert listed["counts"]["BULLET_LIST"] == 4 and listed["counts"]["NUMBERED_LIST"] == 1
    assert listed["counts"]["TASK_CHECKED"] == 1 and listed["counts"]["TASK_UNCHECKED"] == 1
    assert listed["counts"]["BLOCKQUOTE"] == 1 and listed["counts"]["HORIZONTAL_RULE"] == 1
    table = tokenize("| Name | Type | Score |\n| --- | :---: | ---: |\n| x | y | 10 |\n")
    assert table["counts"]["TABLE_HEADER_CELL"] == 3 and table["counts"]["TABLE_ROW_CELL"] == 3
    assert table["counts"]["TABLE_SEPARATOR"] == 1 and table["errors"] == []
    types = [token["type"] for token in table["tokens"]]
    assert {"TABLE_HYPHEN", "TABLE_ALIGN_CENTER", "TABLE_ALIGN_RIGHT"} <= set(types)


def test_inline_positions_and_classification():
    source = "Use **bold** and *italic* and ~~gone~~ with `code`, [docs](https://example.com), $x$, \\* and &amp;."
    result = tokenize(source)
    types = {token["type"] for token in result["tokens"]}
    assert {"BOLD_OPEN", "BOLD_CLOSE", "ITALIC_OPEN", "ITALIC_CLOSE", "STRIKETHROUGH_OPEN",
            "INLINE_CODE_OPEN", "LINK_OPEN", "URL", "MATH_INLINE_OPEN", "ESCAPE",
            "HTML_ENTITY"} <= types
    assert result["tokens"][-1]["type"] == "EOF" and result["errors"] == []
    whitespace = tokenize("\ufeff# Title\r\n\r\nText", include_whitespace=True)
    heading = next(token for token in whitespace["tokens"] if token["type"] == "HEADING_1")
    text = next(token for token in whitespace["tokens"] if token["type"] == "TEXT")
    assert (heading["line"], heading["column"], text["line"], text["column"]) == (1, 1, 3, 1)
    assert whitespace["counts"]["NEWLINE"] == 3
    summary = classify("---\nid: demo\n---\n\n# Demo\n\n```yaml\na: b\n```\n")
    assert summary["valid"] and summary["languages"] == ["yaml"]
    assert summary["counts"]["EOF"] == 1 and summary["categories"]["code"] >= 4
    assert "BULLET_LIST" in summary["inventory"] and token_category("CODE_CONTENT") == "code"
    assert tokenize(SAMPLE) == tokenize(SAMPLE)
```

## Examples

### Tokenize a module and inspect counts

```python
result = tokenize("# Sample\n\n## Purpose\n\n1. First\n2. Second\n")
assert result["counts"]["HEADING_1"] == 1 and result["counts"]["NUMBERED_LIST"] == 2
print(result["counts"])
```

### Inspect front matter tokens

```python
result = tokenize("---\nid: sample\nname: Sample\ntags:\n  - demo\n---\n")
sequence = [(token["type"], token["value"]) for token in result["tokens"]]
assert sequence[0] == ("FRONTMATTER_SEPARATOR", "---")
assert ("YAML_KEY", "id") in sequence and ("YAML_LIST_ITEM", "demo") in sequence
print(sequence)
```

### Tokenize a fenced snippet with metadata

```python
fenced = "```python\n# @mam:level=core\nvalue = 1\n```\n"
result = tokenize(fenced)
assert result["counts"]["CODE_METADATA"] == 1 and result["errors"] == []
print([token["type"] for token in result["tokens"]])
```

### Build a classification report

```python
report = classify("| Key | Value |\n| --- | :---: |\n| a | b |\n")
assert report["counts"]["TABLE_HEADER_CELL"] == 2 and report["counts"]["TABLE_ALIGN_CENTER"] == 1
print(report["categories"])
```

## Conformance

- [ ] Token types and category names match `spec/grammar/token-reference.md`.
- [ ] Every token includes a 1-based line and column and appears in source order.
- [ ] Front matter opens only on a leading `---` line and closes on the next `---`.
- [ ] Backtick and tilde fences of three or more characters are supported and matched.
- [ ] Closing fences use the same character and are at least as long as the opener.
- [ ] `# @mam:key=value` lines inside fences emit `CODE_METADATA`.
- [ ] Headings emit `HEADING_1` through `HEADING_6` plus `HEADING_TEXT`.
- [ ] Bullet, numbered and task list markers are classified distinctly.
- [ ] Table header, separator, alignment and body cells emit distinct tokens.
- [ ] Blockquotes, horizontal rules and inline formatting are tokenized.
- [ ] Control characters become `ERROR` tokens with `INVALID_CHARACTER` diagnostics.
- [ ] Unclosed fences and unclosed front matter fail validation with stable codes.
- [ ] Unknown fence languages produce warnings, never errors.
- [ ] Tokenization is deterministic and always terminates with an `EOF` token.
- [ ] BOM stripping and CRLF normalization preserve 1-based positions.

## Failure Modes

| Symptom | Diagnostic Code | Cause | Remedy |
|---------|-----------------|-------|--------|
| Missing closing fence | `UNCLOSED_CODE_FENCE` | Fence opened and source ended | Add a matching fence line of the same character |
| Missing front matter end | `UNCLOSED_FRONTMATTER` | Leading `---` with no closing `---` | Add the closing separator line or remove the opener |
| Unexplained error token | `INVALID_CHARACTER` | Null byte or control character in source | Remove or escape the control character |
| Warning on fence language | `UNKNOWN_LANGUAGE` | Language outside the documented list | Use a documented language or extend the vocabulary |
| Malformed fence info | `INVALID_LANGUAGE` | Non-identifier text directly after the fence | Put a valid language token after the fence |
| Table parsed as plain text | `TABLE_HEADER_MISSING` | Separator row appears before any header row | Place header cells before the alignment row |
| Header row mismatch | `TABLE_SEPARATOR_MISSING` | Header not followed by `---` cells | Insert a valid separator row under the header |
| Wrong token column | Position off by indentation | Indented list marker or quote | Use returned 1-based column values unchanged |
| Unexpected headings tokenized | Front matter not detected | File does not start with `---` | Move front matter to line one before any blank line |

## Quick Reference

| Syntax | Token Type | Notes |
|--------|------------|-------|
| `---` at line one | `FRONTMATTER_SEPARATOR` | Opens and closes YAML front matter |
| `key: value` in front matter | `YAML_KEY`, `YAML_COLON`, `YAML_VALUE` | List items emit `YAML_LIST_ITEM` |
| `# Heading` | `HEADING_1`, `HEADING_TEXT` | Levels one through six supported |
| Backtick fence line | `CODE_FENCE_BACKTICK`, `CODE_LANGUAGE` | Tilde fences use `CODE_FENCE_TILDE` |
| `# @mam:key=value` in fence | `CODE_METADATA` | Parsed only inside active fence |
| Closing fence line | `CODE_FENCE_END` | Must match character and minimum length |
| `- item` | `BULLET_LIST` | Task boxes emit `TASK_CHECKED` or `TASK_UNCHECKED` |
| `1. item` | `NUMBERED_LIST` | Marker preserves its digits and dot |
| `> quote` | `BLOCKQUOTE` | Body is scanned for inline tokens |
| `---` outside front matter | `HORIZONTAL_RULE` | Three or more rule characters |
| Pipe table row | `TABLE_ROW`, `TABLE_HEADER_CELL`, `TABLE_ROW_CELL` | Separator row emits `TABLE_SEPARATOR` |
| `**strong**` | `BOLD_OPEN`, `BOLD_CLOSE` | Inline content emitted as text |
| Link with label and URL | `LINK_OPEN`, `URL`, `LINK_URL_CLOSE` | Images prefix with `IMAGE_MARKER` |
| End of input | `EOF` | Always the final token |

## Related Modules

- [Metadata Grammar](metadata-grammar.mam): front matter structure and metadata keys
- [Workflow Grammar](workflow-grammar.mam): consumes heading, list and mermaid tokens
- [System Grammar](system-grammar.mam): DSL declarations built from identifiers and arrows
- [Agent Grammar](agent-grammar.mam): agent declarations built from section keywords
- [Capabilities Grammar](capabilities-grammar.mam): list-based capability declarations
- [Permissions Grammar](permissions-grammar.mam): permission mapping declarations

## References

- `spec/grammar/token-reference.md` for the complete token table and lexer states
- `spec/grammar/tokens.md` for the compact token inventory and valid languages
- `spec/grammar/grammar-v3.bnf` for the grammar that consumes these tokens
- `spec/grammar/ast-specification.md` for source location conventions
- `spec/grammar/section-grammar.bnf` for section content tokens and inline elements
