---
# MAM Metadata
id: section-javascript
name: JavaScript Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the JavaScript section of the MAM source format. The section holds
  executable JavaScript and TypeScript code blocks that run in a JavaScript
  runtime environment.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - javascript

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

# JavaScript Section

## Purpose

Defines the JavaScript section of the MAM specification. A module uses this
section to carry executable JavaScript, TypeScript, JSX, and TSX code blocks
for Node.js, Deno, Bun, and browser-oriented modules. The section is analyzed
statically without executing user code or invoking a JavaScript runtime.

The analyzer determines the JavaScript section boundaries while ignoring
fenced content, tokenizes source with a comment- and string-aware scanner,
checks bracket balance, detects unsafe constructs (`eval`, `new Function`,
`with`), rejects hardcoded credentials, extracts imports and module-system
evidence, records async and TypeScript typing signals, and emits
schema-compatible code block records.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing a `## JavaScript` section |
| code | string | No | Standalone JavaScript or TypeScript source validated directly |
| strict | bool | No | Promote style and compatibility warnings to errors |
| require_section | bool | No | Emit an error when the JavaScript section is absent |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| blocks | list | Extracted `CodeBlockInfo` records in declaration order |
| valid | bool | True when no error-severity diagnostics were emitted |
| errors | list | Error diagnostics with stable codes, line numbers, and messages |
| warnings | list | Non-fatal diagnostics for style, metadata, and schema variants |
| imports | list | Module specifiers imported with `import` or `require` |
| summary | mapping | Counts of blocks, imports, async blocks, and diagnostics |

## Capabilities

### extract

Extracts the `## JavaScript` section while ignoring headings and fences inside
code blocks. Supports backtick and tilde fences, nested longer fences,
language identifiers (`javascript`, `js`, `jsx`, `node`, `nodejs`,
`typescript`, `ts`, `tsx`, plus documented runtime markers `deno` and `bun`),
fence info attributes, and `// @mam:` metadata comments.

### validate

Tokenizes JavaScript with awareness of line comments, block comments, quoted
strings, template literals, and template expressions. Validates bracket
balance, rejects unterminated strings/comments/templates, detects hardcoded
secrets, rejects `eval`, `new Function`, and `with` statements, validates
metadata and Node version constraints, and warns about `var`, mixed module
systems, and untyped TypeScript.

### document

Renders normalized JavaScript blocks into a deterministic Markdown fragment
and emits schema-compatible CodeBlock dictionaries with module-system and
async metadata.

## Rules

- Specify a recognized JavaScript or TypeScript language identifier per block.
- Code must be structurally valid with balanced delimiters and closed strings.
- Target the declared runtime (Node.js 18+ by default).
- Avoid unintended side effects; examples must not perform network or disk I/O.
- Include proper error handling in production code.
- Never embed API keys, tokens, passwords, or private keys in source code.
- Do not use `eval`, `new Function`, or `with` statements.
- Prefer `const` and `let` over `var`.
- Use `@mam:` metadata comments for runtime, timeout, memory, and dependencies.
- Declare imports with ESM or CommonJS consistently within a block.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate JavaScript Section]
    B --> C{Section Found?}
    C -->|No| D[Report Missing Section]
    C -->|Yes| E[Scan Fenced Code Blocks]
    E --> F[Parse Language Info and Metadata]
    F --> G[Tokenize Comments Strings Templates]
    G --> H[Check Brackets and Forbidden Constructs]
    H --> I[Extract Imports Secrets Async Signals]
    I --> J[Build Report and Schema Records]
    J --> K[Render Documentation Fragment]
```

## Python

```python
"""JavaScript section extractor, tokenizer, validator, and documenter."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence
import re

SCHEMA_LANGUAGES = frozenset(
    {"javascript", "js", "jsx", "node", "nodejs", "typescript", "ts", "tsx"}
)
RUNTIME_LANGUAGE_MARKERS = frozenset({"deno", "bun"})
VALID_LANGUAGES = SCHEMA_LANGUAGES | RUNTIME_LANGUAGE_MARKERS
TYPESCRIPT_LANGUAGES = frozenset({"typescript", "ts", "tsx"})
FENCE_RE = re.compile(r"^ {0,3}(?P<fence>`{3,}|~{3,})(?P<info>.*)$")
STOP_HEADING_RE = re.compile(r"^#{1,2}\s+\S")
METADATA_RE = re.compile(
    r"^\s*(?://|#)\s*@mam(?::|\.)(?P<key>[A-Za-z_][A-Za-z0-9_.-]*)"
    r"\s*=\s*(?P<value>.+?)\s*$"
)
TIMEOUT_RE = re.compile(r"^\d+(?:ms|s|m|h)$")
MEMORY_RE = re.compile(r"^\d+(?:KB|MB|GB|KiB|MiB|GiB)$", re.IGNORECASE)
NODE_VERSION_RE = re.compile(r"^(?:>=|>|=|\^|~)?\s*\d+(?:\.\d+){0,2}(?:\+)?$")
SECRET_NAME = (
    r"(?:api[_-]?key|secret|password|passwd|token|access[_-]?key|"
    r"private[_-]?key|auth[_-]?token|client[_-]?secret)"
)
SECRET_ASSIGN_RE = re.compile(
    rf"(?i)\b{SECRET_NAME}\b\s*[:=]\s*"
    r"(?P<quote>['\"])(?P<value>[^'\"\n]+)(?P=quote)"
)
TOKEN_PATTERNS = (
    re.compile(r"\bsk-[A-Za-z0-9_-]{16,}"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{16,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
)
PLACEHOLDER_VALUES = frozenset(
    {"", "changeme", "placeholder", "example", "your-key-here", "none", "null",
     "dummy", "test"}
)
TRUSTED_RUNTIMES = frozenset({"node", "nodejs", "deno", "bun", "browser", "edge"})
TYPE_SIGNAL_RE = re.compile(
    r"(?::\s*(?:string|number|boolean|any|void|unknown|never|object|symbol|"
    r"bigint|Record<|Array<|Promise<|[A-Z][A-Za-z0-9_]*))|"
    r"\b(?:interface|type)\s+[A-Za-z_]\w*|\bas\s+const\b"
)
PAIRS = {")": "(", "]": "[", "}": "{"}


@dataclass(frozen=True)
class Diagnostic:
    """A single structured diagnostic emitted by the JavaScript analyzer."""

    severity: str
    code: str
    message: str
    line: int = 0
    column: int = 0
    block: int = -1

    def format(self) -> str:
        """Return a stable single-line diagnostic representation."""

        location = f" line {self.line}" if self.line else ""
        return f"[{self.severity}] {self.code}{location}: {self.message}"


@dataclass(frozen=True)
class Token:
    """A lexical token with source location."""

    kind: str
    value: str
    line: int
    column: int


@dataclass(frozen=True)
class CodeBlockInfo:
    """A fenced JavaScript-family code block extracted from a section."""

    index: int
    language: str
    value: str
    start_line: int
    end_line: int
    metadata: tuple[tuple[str, str], ...] = ()

    def meta_values(self, key: str) -> tuple[str, ...]:
        """Return all metadata values recorded for a key."""

        return tuple(value for name, value in self.metadata if name == key)

    @property
    def title(self) -> str:
        """Return the block title from metadata, if present."""

        values = self.meta_values("title")
        return values[0] if values else ""

    @property
    def node_version(self) -> str:
        """Return the declared Node.js version or the schema default."""

        values = self.meta_values("version") or self.meta_values("node_version")
        return values[0] if values else ">=18"


@dataclass(frozen=True)
class ImportInfo:
    """An import or require statement discovered in source."""

    specifier: str
    kind: str
    line: int


@dataclass(frozen=True)
class JavaScriptReport:
    """Aggregated extraction, analysis, and validation result."""

    blocks: tuple[CodeBlockInfo, ...]
    imports: tuple[ImportInfo, ...]
    diagnostics: tuple[Diagnostic, ...]
    section_found: bool = True
    section_line: int = 0

    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        """Return error-severity diagnostics."""

        return tuple(d for d in self.diagnostics if d.severity == "error")

    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        """Return warning-severity diagnostics."""

        return tuple(d for d in self.diagnostics if d.severity == "warning")

    @property
    def valid(self) -> bool:
        """Return True when no error diagnostics were emitted."""

        return not self.errors

    @property
    def summary(self) -> dict[str, int]:
        """Return deterministic aggregate counts for reporting."""

        return {
            "blocks": len(self.blocks),
            "imports": len(self.imports),
            "errors": len(self.errors),
            "warnings": len(self.warnings),
        }


class _Lexer:
    """Comment- and string-aware scanner for JavaScript-family source."""

    def __init__(self, code: str) -> None:
        self.code = code
        self.index = 0
        self.line = 1
        self.column = 1
        self.tokens: list[Token] = []
        self.diagnostics: list[Diagnostic] = []

    def _error(self, code: str, message: str) -> None:
        self.diagnostics.append(Diagnostic("error", code, message, self.line, self.column))

    def _advance(self, count: int = 1) -> None:
        for _ in range(count):
            if self.index >= len(self.code):
                return
            if self.code[self.index] == "\n":
                self.line += 1
                self.column = 1
            else:
                self.column += 1
            self.index += 1

    def _emit(self, kind: str, value: str, line: int, column: int) -> None:
        self.tokens.append(Token(kind, value, line, column))

    def tokenize(self) -> tuple[list[Token], list[Diagnostic]]:
        """Scan the complete source and return tokens plus lexical errors."""

        code = self.code
        while self.index < len(code):
            char = code[self.index]
            if char in " \t\r\n":
                self._advance()
                continue
            if code.startswith("//", self.index):
                while self.index < len(code) and code[self.index] != "\n":
                    self._advance()
                continue
            if code.startswith("/*", self.index):
                start_line, start_col = self.line, self.column
                self._advance(2)
                closed = False
                while self.index < len(code):
                    if code.startswith("*/", self.index):
                        self._advance(2)
                        closed = True
                        break
                    self._advance()
                if not closed:
                    self.diagnostics.append(
                        Diagnostic(
                            "error",
                            "UNTERMINATED_COMMENT",
                            "Block comment is not closed with */",
                            start_line,
                            start_col,
                        )
                    )
                continue
            if char in "'\"":
                self._string(char)
                continue
            if char == "`":
                line, col = self.line, self.column
                self._advance()
                self._template(line, col)
                continue
            if char.isalpha() or char in "_$":
                self._identifier()
                continue
            if char.isdigit():
                self._number()
                continue
            line, col = self.line, self.column
            self._emit("punct", char, line, col)
            self._advance()
        return self.tokens, self.diagnostics

    def _string(self, quote: str) -> None:
        line, col = self.line, self.column
        self._advance()
        buffer: list[str] = []
        closed = False
        while self.index < len(self.code):
            char = self.code[self.index]
            if char == "\\":
                buffer.append(char)
                self._advance()
                if self.index < len(self.code):
                    buffer.append(self.code[self.index])
                    self._advance()
                continue
            if char == quote:
                self._advance()
                closed = True
                break
            if char == "\n":
                break
            buffer.append(char)
            self._advance()
        if not closed:
            self.diagnostics.append(
                Diagnostic(
                    "error",
                    "UNTERMINATED_STRING",
                    f"String literal starting with {quote} is not terminated",
                    line,
                    col,
                )
            )
        self._emit("string", "".join(buffer), line, col)

    def _template(self, line: int, col: int) -> None:
        buffer: list[str] = []
        closed = False
        while self.index < len(self.code):
            char = self.code[self.index]
            if char == "\\":
                buffer.append(char)
                self._advance()
                if self.index < len(self.code):
                    buffer.append(self.code[self.index])
                    self._advance()
                continue
            if char == "`":
                self._advance()
                closed = True
                break
            if char == "$" and self.code.startswith("${", self.index):
                expr_line, expr_col = self.line, self.column
                self._advance(2)
                self._emit("punct", "{", expr_line, expr_col)
                self._template_expression()
                buffer.append("${expr}")
                continue
            buffer.append(char)
            self._advance()
        if not closed:
            self.diagnostics.append(
                Diagnostic(
                    "error",
                    "UNTERMINATED_TEMPLATE",
                    "Template literal is not closed with a backtick",
                    line,
                    col,
                )
            )
        self._emit("template", "".join(buffer), line, col)

    def _template_expression(self) -> None:
        depth = 1
        start_line, start_col = self.line, self.column
        while self.index < len(self.code) and depth > 0:
            char = self.code[self.index]
            if char in "'\"":
                self._string(char)
                continue
            if char == "`":
                line, col = self.line, self.column
                self._advance()
                self._template(line, col)
                continue
            if self.code.startswith("//", self.index):
                while self.index < len(self.code) and self.code[self.index] != "\n":
                    self._advance()
                continue
            if self.code.startswith("/*", self.index):
                self._advance(2)
                while self.index < len(self.code) and not self.code.startswith("*/", self.index):
                    self._advance()
                if self.index < len(self.code):
                    self._advance(2)
                continue
            if char in "([":
                self._emit("punct", char, self.line, self.column)
                self._advance()
                continue
            if char in ")]":
                self._emit("punct", char, self.line, self.column)
                self._advance()
                continue
            if char == "{":
                depth += 1
                self._emit("punct", char, self.line, self.column)
                self._advance()
                continue
            if char == "}":
                depth -= 1
                self._emit("punct", char, self.line, self.column)
                self._advance()
                continue
            self._advance()
        if depth > 0:
            self.diagnostics.append(
                Diagnostic(
                    "error",
                    "UNTERMINATED_TEMPLATE_EXPRESSION",
                    "Template interpolation ${...} is not closed",
                    start_line,
                    start_col,
                )
            )

    def _identifier(self) -> None:
        line, col = self.line, self.column
        start = self.index
        while self.index < len(self.code):
            char = self.code[self.index]
            if char.isalnum() or char in "_$":
                self._advance()
            else:
                break
        self._emit("identifier", self.code[start : self.index], line, col)

    def _number(self) -> None:
        line, col = self.line, self.column
        start = self.index
        while self.index < len(self.code):
            char = self.code[self.index]
            if char.isalnum() or char in "._":
                self._advance()
            else:
                break
        self._emit("number", self.code[start : self.index], line, col)


def _extract_section(content: str, name: str) -> tuple[list[tuple[int, str]], int, bool]:
    """Collect lines of a level-two section, ignoring fenced content."""

    target = re.compile(rf"^##\s+{re.escape(name)}\s*$", re.IGNORECASE)
    lines = content.splitlines()
    collected: list[tuple[int, str]] = []
    collecting = False
    found = False
    start_line = 0
    fence_char = ""
    fence_len = 0
    for number, line in enumerate(lines, 1):
        fence = FENCE_RE.match(line)
        if fence:
            marker = fence.group("fence")
            if not collecting:
                continue
            if not fence_char:
                fence_char, fence_len = marker[0], len(marker)
            elif marker[0] == fence_char and len(marker) >= fence_len:
                if not fence.group("info").strip():
                    fence_char, fence_len = "", 0
            collected.append((number, line))
            continue
        if not collecting:
            if target.match(line.rstrip()):
                collecting = True
                found = True
                start_line = number
            continue
        if not fence_char and STOP_HEADING_RE.match(line):
            break
        collected.append((number, line))
    return collected, start_line, found


def _parse_fences(
    section_lines: Sequence[tuple[int, str]],
) -> tuple[list[CodeBlockInfo], list[Diagnostic]]:
    """Parse fenced code blocks from collected JavaScript section lines."""

    blocks: list[CodeBlockInfo] = []
    diagnostics: list[Diagnostic] = []
    in_block = False
    fence_char = ""
    fence_len = 0
    language = ""
    info_metadata: list[tuple[str, str]] = []
    start_line = 0
    buffer: list[str] = []
    for number, line in section_lines:
        fence = FENCE_RE.match(line)
        if not in_block:
            if not fence:
                continue
            marker = fence.group("fence")
            info = fence.group("info").strip()
            language = info.split()[0].lower() if info else ""
            info_metadata = []
            remainder = info[len(language) :] if language else info
            for attr in re.finditer(
                r"([A-Za-z_][A-Za-z0-9_-]*)=(?:\"([^\"]*)\"|'([^']*)'|(\S+))",
                remainder,
            ):
                value = next(
                    (group for group in attr.groups()[1:] if group is not None), ""
                )
                info_metadata.append((attr.group(1).lower(), value))
            fence_char, fence_len = marker[0], len(marker)
            in_block = True
            start_line = number
            buffer = []
            continue
        if fence and fence.group("fence")[0] == fence_char:
            marker = fence.group("fence")
            if len(marker) >= fence_len and not fence.group("info").strip():
                index = len(blocks)
                if not language:
                    diagnostics.append(
                        Diagnostic(
                            "error",
                            "MISSING_LANGUAGE",
                            "JavaScript code block has no language identifier",
                            start_line,
                            block=index,
                        )
                    )
                elif language not in VALID_LANGUAGES:
                    diagnostics.append(
                        Diagnostic(
                            "warning",
                            "NON_JAVASCRIPT_BLOCK",
                            f"Ignoring non-JavaScript block language {language!r}",
                            start_line,
                            block=index,
                        )
                    )
                else:
                    metadata = list(info_metadata)
                    for body_line in buffer:
                        match = METADATA_RE.match(body_line)
                        if match:
                            metadata.append(
                                (match.group("key").lower(), match.group("value"))
                            )
                    if language in RUNTIME_LANGUAGE_MARKERS:
                        diagnostics.append(
                            Diagnostic(
                                "warning",
                                "OUT_OF_SCHEMA_LANGUAGE",
                                f"Language marker {language!r} is documented but maps to 'node' in schema",
                                start_line,
                                block=index,
                            )
                        )
                    blocks.append(
                        CodeBlockInfo(
                            index=index,
                            language=language,
                            value="\n".join(buffer),
                            start_line=start_line,
                            end_line=number,
                            metadata=tuple(metadata),
                        )
                    )
                in_block = False
                buffer = []
                continue
        buffer.append(line)
    if in_block:
        diagnostics.append(
            Diagnostic(
                "error",
                "UNTERMINATED_BLOCK",
                "Fenced JavaScript code block is not terminated",
                start_line,
            )
        )
    return blocks, diagnostics


def extract_javascript_blocks(content: str) -> list[str]:
    """Return JavaScript source strings extracted from the JavaScript section."""

    section_lines, _, found = _extract_section(content, "JavaScript")
    if not found:
        return []
    blocks, _ = _parse_fences(section_lines)
    return [block.value for block in blocks]


def extract_js_blocks(content: str) -> list[str]:
    """Alias for extract_javascript_blocks."""

    return extract_javascript_blocks(content)


def _tokenize(code: str) -> tuple[list[Token], list[Diagnostic]]:
    """Tokenize JavaScript source with lexical diagnostics."""

    return _Lexer(code).tokenize()


def _balance_issues(tokens: Sequence[Token]) -> list[Diagnostic]:
    """Validate (), [], and {} balance across a token stream."""

    stack: list[Token] = []
    diagnostics: list[Diagnostic] = []
    for token in tokens:
        if token.kind != "punct":
            continue
        if token.value in "([{":
            stack.append(token)
        elif token.value in ")]}":
            if not stack or stack[-1].value != PAIRS[token.value]:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "UNBALANCED_DELIMITERS",
                        f"Unexpected closing delimiter {token.value!r}",
                        token.line,
                        token.column,
                    )
                )
            else:
                stack.pop()
    for token in stack:
        diagnostics.append(
            Diagnostic(
                "error",
                "UNBALANCED_DELIMITERS",
                f"Opening delimiter {token.value!r} is never closed",
                token.line,
                token.column,
            )
        )
    return diagnostics


def _collect_imports(tokens: Sequence[Token]) -> tuple[list[ImportInfo], list[Diagnostic]]:
    """Extract import and require statements from a token stream."""

    imports: list[ImportInfo] = []
    diagnostics: list[Diagnostic] = []
    stop_keywords = {"import", "export", "function", "const", "let", "var", "class"}

    def value_at(position: int) -> str:
        if 0 <= position < len(tokens):
            return tokens[position].value
        return ""

    def kind_at(position: int) -> str:
        if 0 <= position < len(tokens):
            return tokens[position].kind
        return ""

    for index, token in enumerate(tokens):
        if token.kind != "identifier":
            continue
        if token.value == "import":
            if value_at(index + 1) == "(":
                if kind_at(index + 2) == "string":
                    imports.append(ImportInfo(tokens[index + 2].value, "dynamic", token.line))
                else:
                    diagnostics.append(
                        Diagnostic(
                            "error",
                            "INVALID_IMPORT",
                            "Dynamic import() requires a string literal specifier",
                            token.line,
                            token.column,
                        )
                    )
                continue
            if value_at(index + 1) == ".":
                continue
            found: Token | None = None
            for cursor in range(index + 1, min(index + 64, len(tokens))):
                candidate = tokens[cursor]
                if candidate.kind == "string":
                    found = candidate
                    break
                if candidate.value == ";":
                    break
                if candidate.kind == "identifier" and candidate.value in stop_keywords:
                    break
            if found is None:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "INVALID_IMPORT",
                        "Import statement is missing a module specifier string",
                        token.line,
                        token.column,
                    )
                )
            else:
                imports.append(ImportInfo(found.value, "esm", token.line))
        elif token.value == "export":
            for cursor in range(index + 1, min(index + 48, len(tokens))):
                candidate = tokens[cursor]
                if candidate.kind == "identifier" and candidate.value == "from":
                    if kind_at(cursor + 1) == "string":
                        imports.append(ImportInfo(tokens[cursor + 1].value, "esm", token.line))
                    break
                if candidate.value in (
                    ";", "=", "(", "{", "function", "const", "let", "var",
                    "class", "default",
                ):
                    break
        elif token.value == "require" and value_at(index + 1) == "(":
            if kind_at(index + 2) == "string" and value_at(index + 3) == ")":
                imports.append(ImportInfo(tokens[index + 2].value, "commonjs", token.line))
            else:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "INVALID_IMPORT",
                        "require() requires a single string literal specifier",
                        token.line,
                        token.column,
                    )
                )
    for specifier in [item.specifier for item in imports]:
        if not specifier.strip():
            diagnostics.append(
                Diagnostic(
                    "error",
                    "INVALID_IMPORT",
                    "Import specifier must not be empty",
                )
            )
    return imports, diagnostics


def collect_imports(code: str) -> list[str]:
    """Return import specifiers in source order for lexically valid code."""

    tokens, _ = _tokenize(code)
    imports, _ = _collect_imports(tokens)
    seen: list[str] = []
    for item in imports:
        if item.specifier not in seen:
            seen.append(item.specifier)
    return seen


def detect_module_system(code: str) -> str:
    """Detect the dominant module system used by a code block."""

    tokens, _ = _tokenize(code)
    values = [token.value for token in tokens if token.kind in ("identifier", "punct")]
    uses_esm = False
    uses_cjs = False
    for index, value in enumerate(values):
        if value in ("import", "export") and index + 1 < len(values) and values[index + 1] != ".":
            if value == "import" and index + 1 < len(values) and values[index + 1] == "(":
                continue
            uses_esm = True
        if value in ("require",):
            uses_cjs = True
        if (
            value == "module"
            and index + 2 < len(values)
            and values[index + 1] == "."
            and values[index + 2] == "exports"
        ):
            uses_cjs = True
        if value == "exports" and index + 1 < len(values) and values[index + 1] == ".":
            uses_cjs = True
    if uses_esm and not uses_cjs:
        return "esm"
    if uses_cjs and not uses_esm:
        return "commonjs"
    if uses_esm and uses_cjs:
        return "mixed"
    return "esm"


def detect_async(code: str) -> bool:
    """Return True when source contains async/await or promise-returning async use."""

    tokens, _ = _tokenize(code)
    return any(
        token.kind == "identifier" and token.value in ("async", "await")
        for token in tokens
    )


def has_type_annotations(code: str) -> bool:
    """Return True when TypeScript-like type syntax is present."""

    return bool(TYPE_SIGNAL_RE.search(code))


def check_secrets(code: str) -> bool:
    """Return True when no hardcoded secret pattern is detected."""

    for pattern in TOKEN_PATTERNS:
        if pattern.search(code):
            return False
    for match in SECRET_ASSIGN_RE.finditer(code):
        value = match.group("value").strip()
        if value.lower() in PLACEHOLDER_VALUES:
            continue
        if value.startswith(("$", "{", "<")) or value.startswith("process.env"):
            continue
        return False
    return True


def check_no_eval(code: str) -> bool:
    """Return True when source contains no eval or new Function usage."""

    tokens, _ = _tokenize(code)
    for index, token in enumerate(tokens):
        if token.kind == "identifier" and token.value == "eval":
            if index + 1 < len(tokens) and tokens[index + 1].value == "(":
                return False
        if (
            token.kind == "identifier"
            and token.value == "new"
            and index + 1 < len(tokens)
            and tokens[index + 1].value in ("Function", "eval")
        ):
            return False
    return True


def check_no_with(code: str) -> bool:
    """Return True when source contains no with statement."""

    tokens, _ = _tokenize(code)
    for index, token in enumerate(tokens):
        if (
            token.kind == "identifier"
            and token.value == "with"
            and index + 1 < len(tokens)
            and tokens[index + 1].value == "("
        ):
            return False
    return True


def validate_js_syntax(code: str) -> bool:
    """Return True when tokenization and delimiter balance succeed."""

    if not code.strip():
        return False
    tokens, lexical = _tokenize(code)
    if lexical:
        return False
    return not _balance_issues(tokens)


def validate_js(code: str, *, language: str = "javascript", strict: bool = False) -> dict[str, Any]:
    """Validate a single JavaScript or TypeScript source string."""

    errors: list[Diagnostic] = []
    warnings: list[Diagnostic] = []
    normalized = language.lower()
    if normalized not in VALID_LANGUAGES:
        errors.append(
            Diagnostic("error", "UNSUPPORTED_LANGUAGE", f"Unsupported language identifier {language!r}")
        )
    if not code.strip():
        errors.append(Diagnostic("error", "EMPTY_CODE", "Source code is empty"))
        return {
            "valid": False,
            "errors": [d.message for d in errors],
            "warnings": [],
            "imports": [],
            "module_system": "esm",
            "async": False,
            "typed": False,
        }
    tokens, lexical = _tokenize(code)
    for diagnostic in lexical:
        (errors if diagnostic.severity == "error" else warnings).append(diagnostic)
    errors.extend(_balance_issues(tokens))
    imports, import_issues = _collect_imports(tokens)
    errors.extend(import_issues)
    for diagnostic in _secret_diagnostics(code):
        errors.append(diagnostic)
    if not check_no_eval(code):
        errors.append(Diagnostic("error", "EVAL_USAGE", "eval and new Function are forbidden"))
    if not check_no_with(code):
        errors.append(Diagnostic("error", "WITH_STATEMENT", "with statements are forbidden"))
    module_system = detect_module_system(code)
    if module_system == "mixed":
        warning = Diagnostic(
            "warning",
            "MIXED_MODULE_SYSTEMS",
            "Block mixes ES module and CommonJS syntax",
        )
        if strict:
            errors.append(Diagnostic("error", warning.code, warning.message))
        else:
            warnings.append(warning)
    for index, token in enumerate(tokens):
        if token.kind == "identifier" and token.value == "var":
            warning = Diagnostic(
                "warning",
                "VAR_DECLARATION",
                "Prefer const or let over var",
                token.line,
                token.column,
            )
            if strict:
                errors.append(Diagnostic("error", warning.code, warning.message, warning.line, warning.column))
            else:
                warnings.append(warning)
            break
    typed = has_type_annotations(code)
    if normalized in TYPESCRIPT_LANGUAGES and not typed:
        warning = Diagnostic(
            "warning",
            "UNTYPED_TYPESCRIPT",
            "TypeScript block declares no explicit type annotations",
        )
        if strict:
            errors.append(Diagnostic("error", warning.code, warning.message))
        else:
            warnings.append(warning)
    duplicates: list[str] = []
    seen: set[str] = set()
    for item in imports:
        if item.specifier in seen and item.specifier not in duplicates:
            duplicates.append(item.specifier)
        seen.add(item.specifier)
    for specifier in duplicates:
        warnings.append(
            Diagnostic(
                "warning",
                "DUPLICATE_IMPORT",
                f"Module {specifier!r} is imported more than once",
            )
        )
    return {
        "valid": not errors,
        "errors": [f"{d.code}: {d.message}" for d in errors],
        "warnings": [f"{d.code}: {d.message}" for d in warnings],
        "imports": [item.specifier for item in imports],
        "module_system": "esm" if module_system == "mixed" else module_system,
        "async": detect_async(code),
        "typed": typed,
    }


def _secret_diagnostics(code: str) -> list[Diagnostic]:
    """Return secret diagnostics for a source string."""

    issues: list[Diagnostic] = []
    for pattern in TOKEN_PATTERNS:
        match = pattern.search(code)
        if match:
            line = code.count("\n", 0, match.start()) + 1
            issues.append(
                Diagnostic(
                    "error",
                    "SECRET_DETECTED",
                    "Hardcoded credential or private key material detected",
                    line,
                )
            )
            return issues
    for match in SECRET_ASSIGN_RE.finditer(code):
        value = match.group("value").strip()
        if value.lower() in PLACEHOLDER_VALUES:
            continue
        if value.startswith(("$", "{", "<")) or value.startswith("process.env"):
            continue
        line = code.count("\n", 0, match.start()) + 1
        issues.append(
            Diagnostic(
                "error",
                "SECRET_DETECTED",
                "Hardcoded credential assigned to a sensitive name",
                line,
            )
        )
        break
    return issues


def _metadata_issues(block: CodeBlockInfo) -> list[Diagnostic]:
    """Validate metadata annotations on a JavaScript block."""

    issues: list[Diagnostic] = []
    for key, value in block.metadata:
        cleaned = value.strip().strip("'\"")
        if key == "timeout" and not TIMEOUT_RE.match(cleaned):
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_METADATA",
                    f"timeout value {value!r} must match <number><ms|s|m|h>",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key == "memory" and not MEMORY_RE.match(cleaned):
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_METADATA",
                    f"memory value {value!r} must use KB, MB, GB, KiB, MiB, or GiB",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key == "retries" and (not cleaned.isdigit() or not 0 <= int(cleaned) <= 10):
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_METADATA",
                    f"retries value {value!r} must be an integer from 0 to 10",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key in ("cache", "readonly") and cleaned.lower() not in ("true", "false"):
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_METADATA",
                    f"{key} value {value!r} must be true or false",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key in ("version", "node_version") and not NODE_VERSION_RE.match(cleaned):
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_NODE_VERSION",
                    f"Node version {value!r} must look like >=18, 20+, or 18.17.0",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key == "runtime" and cleaned.lower() not in TRUSTED_RUNTIMES:
            issues.append(
                Diagnostic(
                    "warning",
                    "UNKNOWN_RUNTIME",
                    f"Runtime {value!r} is not one of node, deno, bun, browser, edge",
                    block.start_line,
                    block=block.index,
                )
            )
        elif key == "requires" and not cleaned:
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_METADATA",
                    "requires metadata must name a package or capability",
                    block.start_line,
                    block=block.index,
                )
            )
    return issues


def _analyze_block(
    block: CodeBlockInfo,
    strict: bool,
) -> tuple[list[ImportInfo], list[Diagnostic]]:
    """Analyze a JavaScript block and return imports plus diagnostics."""

    diagnostics = list(_metadata_issues(block))
    if not block.value.strip():
        diagnostics.append(
            Diagnostic("error", "EMPTY_CODE", "Block contains no code", block.start_line, block=block.index)
        )
        return [], diagnostics
    tokens, lexical = _tokenize(block.value)
    diagnostics.extend(
        Diagnostic(d.severity, d.code, d.message, d.line + block.start_line - 1, d.column, block.index)
        for d in lexical
    )
    diagnostics.extend(
        Diagnostic(d.severity, d.code, d.message, d.line + block.start_line - 1, d.column, block.index)
        for d in _balance_issues(tokens)
    )
    imports, import_issues = _collect_imports(tokens)
    diagnostics.extend(
        Diagnostic(d.severity, d.code, d.message, d.line + block.start_line - 1, d.column, block.index)
        for d in import_issues
    )
    for diagnostic in _secret_diagnostics(block.value):
        diagnostics.append(
            Diagnostic(
                "error",
                diagnostic.code,
                diagnostic.message,
                diagnostic.line + block.start_line - 1,
                block=block.index,
            )
        )
    for index, token in enumerate(tokens):
        if token.kind != "identifier":
            continue
        if token.value == "eval" and index + 1 < len(tokens) and tokens[index + 1].value == "(":
            diagnostics.append(
                Diagnostic(
                    "error",
                    "EVAL_USAGE",
                    "eval() is forbidden",
                    token.line + block.start_line - 1,
                    token.column,
                    block.index,
                )
            )
        if (
            token.value == "new"
            and index + 2 < len(tokens)
            and tokens[index + 1].value in ("Function", "eval")
        ):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "EVAL_USAGE",
                    "new Function() is forbidden",
                    token.line + block.start_line - 1,
                    token.column,
                    block.index,
                )
            )
        if token.value == "with" and index + 1 < len(tokens) and tokens[index + 1].value == "(":
            diagnostics.append(
                Diagnostic(
                    "error",
                    "WITH_STATEMENT",
                    "with statement is forbidden",
                    token.line + block.start_line - 1,
                    token.column,
                    block.index,
                )
            )
        if token.value == "var":
            diagnostics.append(
                Diagnostic(
                    "error" if strict else "warning",
                    "VAR_DECLARATION",
                    "Prefer const or let over var",
                    token.line + block.start_line - 1,
                    token.column,
                    block.index,
                )
            )
    module_system = detect_module_system(block.value)
    if module_system == "mixed":
        diagnostics.append(
            Diagnostic(
                "error" if strict else "warning",
                "MIXED_MODULE_SYSTEMS",
                "Block mixes ES module and CommonJS syntax",
                block.start_line + len(block.value.splitlines()) - 1,
                block=block.index,
            )
        )
    typed = has_type_annotations(block.value)
    if block.language in TYPESCRIPT_LANGUAGES and not typed:
        diagnostics.append(
            Diagnostic(
                "error" if strict else "warning",
                "UNTYPED_TYPESCRIPT",
                "TypeScript block declares no explicit type annotations",
                block.start_line,
                block=block.index,
            )
        )
    seen: set[str] = set()
    reported: set[str] = set()
    for item in imports:
        if item.specifier in seen and item.specifier not in reported:
            reported.add(item.specifier)
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "DUPLICATE_IMPORT",
                    f"Module {item.specifier!r} is imported more than once",
                    item.line + block.start_line - 1,
                    block=block.index,
                )
            )
        seen.add(item.specifier)
    return imports, diagnostics


def parse_javascript_section(content: str) -> JavaScriptReport:
    """Extract and structurally parse the JavaScript section."""

    section_lines, start_line, found = _extract_section(content, "JavaScript")
    if not found:
        return JavaScriptReport(
            blocks=(),
            imports=(),
            diagnostics=(
                Diagnostic("warning", "MISSING_SECTION", "No ## JavaScript section found"),
            ),
            section_found=False,
        )
    blocks, diagnostics = _parse_fences(section_lines)
    return JavaScriptReport(
        blocks=tuple(blocks),
        imports=(),
        diagnostics=tuple(diagnostics),
        section_found=True,
        section_line=start_line,
    )


def assess_javascript(
    content: str,
    *,
    strict: bool = False,
    require_section: bool = False,
) -> JavaScriptReport:
    """Extract, analyze, and validate the JavaScript section of a MAM module."""

    section_lines, start_line, found = _extract_section(content, "JavaScript")
    if not found:
        severity = "error" if require_section else "warning"
        return JavaScriptReport(
            blocks=(),
            imports=(),
            diagnostics=(
                Diagnostic(severity, "MISSING_SECTION", "No ## JavaScript section found"),
            ),
            section_found=False,
        )
    if not any(line.strip() for _, line in section_lines):
        return JavaScriptReport(
            blocks=(),
            imports=(),
            diagnostics=(
                Diagnostic("error", "EMPTY_SECTION", "JavaScript section is empty", start_line),
            ),
            section_found=True,
            section_line=start_line,
        )
    blocks, diagnostics = _parse_fences(section_lines)
    all_imports: list[ImportInfo] = []
    for block in blocks:
        imports, issues = _analyze_block(block, strict)
        all_imports.extend(
            ImportInfo(
                item.specifier,
                item.kind,
                item.line + block.start_line - 1,
            )
            for item in imports
        )
        diagnostics.extend(issues)
    if not blocks and not any(d.severity == "error" for d in diagnostics):
        diagnostics.append(
            Diagnostic(
                "error",
                "NO_JAVASCRIPT_BLOCKS",
                "JavaScript section contains no recognized JavaScript code blocks",
                start_line,
            )
        )
    return JavaScriptReport(
        blocks=tuple(blocks),
        imports=tuple(all_imports),
        diagnostics=tuple(diagnostics),
        section_found=True,
        section_line=start_line,
    )


def document_javascript(
    source: str | Sequence[CodeBlockInfo],
    title: str = "JavaScript",
) -> str:
    """Render JavaScript blocks into a deterministic Markdown fragment."""

    if isinstance(source, str):
        section_lines, _, found = _extract_section(source, "JavaScript")
        blocks = _parse_fences(section_lines)[0] if found else []
    else:
        blocks = list(source)
    lines = [f"## {title}", ""]
    if not blocks:
        lines.extend(["No JavaScript code blocks declared.", ""])
        return "\n".join(lines)
    for block in blocks:
        heading = block.title or f"Block {block.index + 1}"
        lines.append(f"### {heading}")
        lines.append("")
        if block.metadata:
            for key, value in block.metadata:
                lines.append(f"- `{key}`: {value}")
            lines.append("")
        lines.append("```" + block.language)
        lines.append(block.value)
        lines.append("```")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def to_schema_blocks(source: str | Sequence[CodeBlockInfo]) -> list[dict[str, Any]]:
    """Convert parsed blocks into schema-compatible CodeBlock dictionaries."""

    if isinstance(source, str):
        section_lines, _, found = _extract_section(source, "JavaScript")
        blocks = _parse_fences(section_lines)[0] if found else []
    else:
        blocks = list(source)
    records: list[dict[str, Any]] = []
    for block in blocks:
        language = block.language
        if language in RUNTIME_LANGUAGE_MARKERS:
            language = "node"
        if language not in SCHEMA_LANGUAGES:
            language = "javascript"
        tags_raw = block.meta_values("tags")
        tags: list[str] = []
        for raw in tags_raw:
            cleaned = raw.strip().strip("[]")
            tags.extend(part.strip().strip("'\"") for part in cleaned.split(",") if part.strip())
        dependencies = [value.strip() for value in block.meta_values("requires") if value.strip()]
        module_system = detect_module_system(block.value)
        if module_system == "mixed":
            module_system = "esm"
        expected = block.meta_values("expected_output") + block.meta_values("expected-output")
        description = (block.meta_values("description") or [""])[0]
        record: dict[str, Any] = {
            "type": "codeblock",
            "language": language,
            "value": block.value if block.value.strip() else "\n",
            "runnable": True,
            "node_version": block.node_version,
            "async": detect_async(block.value),
            "module_system": module_system,
        }
        if block.title:
            record["title"] = block.title[:256]
        if description:
            record["description"] = description[:512]
        if dependencies:
            record["dependencies"] = dependencies
        if expected:
            record["expected_output"] = expected[0]
        if tags:
            record["tags"] = tags
        records.append(record)
    return records
```

## Tests

### Input

```yaml
content: |
  ## JavaScript

  ```javascript
  // @mam:timeout=15s
  // @mam:runtime=node

  export function greet(name) {
    return `Hello, ${name}!`;
  }
  ```
strict: false
```

### Expected

```yaml
valid: true
errors: []
warnings: []
block_count: 1
module_system: esm
```

```python
def test_javascript_extraction_and_metadata():
    sample = (
        "## JavaScript\n\n"
        "```javascript\n"
        "// @mam:timeout=15s\n"
        "// @mam:requires=node-fetch\n"
        "// @mam:tags=[esm, async]\n"
        "export function greet(name) {\n"
        "  return `Hello, ${name}!`;\n"
        "}\n"
        "```\n\n"
        "### Helper\n\n"
        "```ts title=parse\n"
        "export const parse = (input: string): number => Number(input);\n"
        "```\n\n"
        "## Rules\n\n"
        "- Ignored\n"
    )
    report = assess_javascript(sample)
    assert report.section_found is True
    assert report.valid is True
    assert len(report.blocks) == 2
    assert report.blocks[0].language == "javascript"
    assert report.blocks[0].meta_values("timeout") == ("15s",)
    assert report.blocks[0].meta_values("requires") == ("node-fetch",)
    assert report.blocks[1].title == "parse"
    assert len(extract_javascript_blocks(sample)) == 2
    assert len(extract_js_blocks(sample)) == 2
    assert report.summary["blocks"] == 2


def test_javascript_syntax_and_tokenizer_edges():
    valid = "function add(a, b) {\n  return a + b;\n}\n"
    assert validate_js_syntax(valid) is True
    assert validate_js_syntax("function broken( {") is False
    assert validate_js_syntax("const text = 'unterminated;") is False
    assert validate_js_syntax("const tpl = `value ${name};") is False
    assert validate_js_syntax("/* open comment") is False
    assert validate_js_syntax("const t = `a ${1 + (2 * 3)} b`;") is True
    assert validate_js_syntax("const r = /not-a-string/g;") is True
    result = validate_js("const x = [1, 2, 3];")
    assert result["valid"] is True
    assert result["errors"] == []
    broken = validate_js("if (ready) { run();")
    assert broken["valid"] is False
    assert any("UNBALANCED_DELIMITERS" in error for error in broken["errors"])


def test_javascript_security_rules():
    clean = "export const add = (a, b) => a + b;\n"
    assert check_secrets(clean) is True
    assert check_no_eval(clean) is True
    assert check_no_with(clean) is True
    assert validate_js(clean)["valid"] is True
    leaked = "const apiKey = 'sk-abcdefghijklmnop123456';\n"
    assert check_secrets(leaked) is False
    assert validate_js(leaked)["valid"] is False
    password = "const password = \"hunter2secret\";\n"
    assert check_secrets(password) is False
    env_safe = "const token = process.env.API_TOKEN;\n"
    assert check_secrets(env_safe) is True
    assert check_secrets("const token = \"placeholder\";\n") is True
    for bad in ("eval('1 + 1');", "const fn = new Function('return 1');"):
        assert check_no_eval(bad) is False
        result = validate_js(bad)
        assert result["valid"] is False
        assert any("EVAL_USAGE" in error for error in result["errors"])
    with_bad = "with (scope) { run(); }"
    assert check_no_with(with_bad) is False
    assert any("WITH_STATEMENT" in error for error in validate_js(with_bad)["errors"])


def test_javascript_imports_modules_async_and_types():
    esm = "import fs from 'node:fs';\nexport function read(path) { return fs.readFileSync(path, 'utf8'); }\n"
    assert collect_imports(esm) == ["node:fs"]
    assert detect_module_system(esm) == "esm"
    cjs = "const path = require('node:path');\nmodule.exports = { join: path.join };\n"
    assert collect_imports(cjs) == ["node:path"]
    assert detect_module_system(cjs) == "commonjs"
    mixed = "import a from 'a';\nconst b = require('b');\n"
    mixed_result = validate_js(mixed)
    assert mixed_result["valid"] is True
    assert any("MIXED_MODULE_SYSTEMS" in w for w in mixed_result["warnings"])
    assert validate_js(mixed, strict=True)["valid"] is False
    async_code = "export async function fetchAll(urls) {\n  return Promise.all(urls.map((u) => fetch(u)));\n}\n"
    async_result = validate_js(async_code)
    assert async_result["async"] is True
    assert async_result["valid"] is True
    typed = validate_js("const parse = (input: string): number => Number(input);", language="ts")
    assert typed["typed"] is True
    assert typed["valid"] is True
    untyped = validate_js("const parse = (input) => Number(input);", language="typescript")
    assert untyped["valid"] is True
    assert any("UNTYPED_TYPESCRIPT" in w for w in untyped["warnings"])
    var_result = validate_js("var total = 1;")
    assert any("VAR_DECLARATION" in w for w in var_result["warnings"])
    invalid_import = validate_js("import { thing } from;")
    assert invalid_import["valid"] is False
    assert any("INVALID_IMPORT" in e for e in invalid_import["errors"])


def test_javascript_schema_documentation_and_edges():
    sample = (
        "## JavaScript\n\n"
        "```javascript\n"
        "// @mam:title=Metric helper\n"
        "// @mam:tags=[util, sync]\n"
        "// @mam:version=20+\n"
        "export const sum = (values) => values.reduce((a, b) => a + b, 0);\n"
        "```\n"
    )
    docs = document_javascript(sample)
    assert "### Metric helper" in docs
    assert "## JavaScript" in docs
    records = to_schema_blocks(sample)
    assert records[0]["type"] == "codeblock"
    assert records[0]["node_version"] == "20+"
    assert records[0]["module_system"] == "esm"
    assert records[0]["tags"] == ["util", "sync"]
    assert set(records[0]) <= {
        "type", "language", "value", "title", "description", "runnable",
        "node_version", "dependencies", "expected_output", "tags", "async",
        "module_system",
    }
    deno = assess_javascript("## JavaScript\n\n```deno\nconsole.log('ok');\n```\n")
    assert deno.valid is True
    assert "OUT_OF_SCHEMA_LANGUAGE" in {d.code for d in deno.warnings}
    assert to_schema_blocks(deno.blocks)[0]["language"] == "node"
    missing = assess_javascript("## Purpose\n\nText.\n")
    assert missing.section_found is False
    assert "MISSING_SECTION" in {d.code for d in missing.warnings}
    required = assess_javascript("## Purpose\n\nText.\n", require_section=True)
    assert not required.valid
    empty = assess_javascript("## JavaScript\n\n")
    assert "EMPTY_SECTION" in {d.code for d in empty.errors}
    bad_meta = assess_javascript(
        "## JavaScript\n\n```javascript\n// @mam:timeout=soon\n// @mam:version=latest\nconst x = 1;\n```\n"
    )
    assert "INVALID_METADATA" in {d.code for d in bad_meta.errors}
    assert "INVALID_NODE_VERSION" in {d.code for d in bad_meta.errors}
    unterminated = assess_javascript("## JavaScript\n\n```javascript\nconst x = 1;\n")
    assert "UNTERMINATED_BLOCK" in {d.code for d in unterminated.errors}
```

## Examples

### Live check

```python
sample = (
    "## JavaScript\n\n"
    "```javascript\n"
    "export const double = (value) => value * 2;\n"
    "```\n"
)
report = assess_javascript(sample)
assert report.valid and len(extract_javascript_blocks(sample)) == 1
print(report.summary)
```

### Basic Function

```javascript
'use strict';

/**
 * Greet a user by name.
 * @param {string} name
 * @returns {string}
 */
function greet(name) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new TypeError('name must be a non-empty string');
  }
  return `Hello, ${name}!`;
}

module.exports = { greet };
```

### ES6 Module

```javascript
import { readFile } from 'node:fs/promises';

export async function loadConfig(path) {
  try {
    const raw = await readFile(path, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Unable to load config from ${path}: ${error.message}`);
  }
}
```

### TypeScript

```typescript
export interface User {
  id: string;
  name: string;
  active: boolean;
}

export function displayName(user: User): string {
  const label = user.active ? user.name : `${user.name} (inactive)`;
  return label.trim();
}
```

### Async and Error Handling

```javascript
export async function withRetry(task, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(`Task failed after ${attempts} attempts: ${lastError.message}`);
}
```

### Metadata Annotations

```javascript
// @mam:runtime=node
// @mam:version=20+
// @mam:timeout=30s
// @mam:memory=256MB
// @mam:requires=node:http

export function createHandler() {
  return (request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ status: 'ok' }));
  };
}
```

## Conformance

- [ ] The extractor ignores `## JavaScript` headings inside fenced blocks.
- [ ] Backtick and tilde fences with longer nested fences are supported.
- [ ] Schema language variants and documented runtime markers are accepted.
- [ ] Documented-only markers map to a schema language during conversion.
- [ ] Tokenizer handles comments, strings, templates, and nested expressions.
- [ ] Unterminated strings, comments, and templates emit errors.
- [ ] Bracket balance validates round, square, and curly delimiters.
- [ ] `eval`, `new Function`, and `with` are rejected with stable codes.
- [ ] Hardcoded credentials emit `SECRET_DETECTED`; `process.env` is allowed.
- [ ] ESM and CommonJS imports are extracted in deterministic order.
- [ ] Mixed module systems warn and become errors under `strict`.
- [ ] Schema conversion emits only documented CodeBlock keys.

## Failure Modes

| Symptom | Diagnostic Code | Cause | Remedy |
|---------|-----------------|-------|--------|
| Missing language | `MISSING_LANGUAGE` | Fence opened without a language identifier | Add `javascript`, `js`, or `ts` |
| Unterminated string | `UNTERMINATED_STRING` | Quote not closed before newline or EOF | Close the string or use a template literal |
| Unterminated template | `UNTERMINATED_TEMPLATE` | Backtick or interpolation missing | Close `` ` `` and every `${...}` expression |
| Unterminated comment | `UNTERMINATED_COMMENT` | Block comment missing terminator | Add `*/` |
| Delimiter mismatch | `UNBALANCED_DELIMITERS` | Missing or mismatched brace, bracket, or paren | Balance delimiters around the reported line |
| Forbidden eval | `EVAL_USAGE` | `eval(` or `new Function(` detected | Replace with explicit parsing or dispatch |
| Forbidden with | `WITH_STATEMENT` | `with (` statement detected | Use explicit object references |
| Credential rejected | `SECRET_DETECTED` | Literal token or password in source | Read from `process.env` or a secret store |
| Bad import | `INVALID_IMPORT` | Missing or non-literal module specifier | Use `import x from 'pkg'` or `require('pkg')` |
| Duplicate import | `DUPLICATE_IMPORT` | Same module imported twice | Consolidate imports |
| Legacy variable | `VAR_DECLARATION` | `var` declaration found | Use `const` or `let` |
| Mixed modules | `MIXED_MODULE_SYSTEMS` | `import` and `require` in one block | Choose one module system |
| Bad Node version | `INVALID_NODE_VERSION` | Metadata version unparseable | Use `>=18`, `20+`, or `18.17.0` |
| Untyped TypeScript | `UNTYPED_TYPESCRIPT` | TypeScript block has no annotations | Add parameter, return, or interface types |

## Quick Reference

| Syntax | Meaning | Example |
|--------|---------|---------|
| ` ```javascript ` | Standard JavaScript block | ` ```javascript` |
| ` ```ts ` | TypeScript shorthand | ` ```ts` |
| ` ```jsx ` | React JSX block | ` ```jsx` |
| `// @mam:runtime=node` | Runtime hint | `// @mam:runtime=node` |
| `// @mam:version=20+` | Minimum Node version | `// @mam:version=20+` |
| `// @mam:timeout=30s` | Execution timeout | `// @mam:timeout=30s` |
| `// @mam:requires=express` | Dependency or capability | `// @mam:requires=express` |
| `import x from 'pkg'` | ESM import | `import fs from 'node:fs'` |
| `const x = require('pkg')` | CommonJS import | `const path = require('node:path')` |
| `export async function f()` | Async ESM export | `export async function load()` |
| `: string` | TypeScript annotation | `(name: string): string` |

## Related Modules

- [Python Section](python.mam): Python code blocks and analysis rules
- [Tests Section](tests.mam): test declarations for JavaScript modules
- [Examples Section](examples.mam): usage demonstrations and assertions
- [Imports Section](imports.mam): structured import declarations
- [Exports Section](exports.mam): public interface declarations
- [Dependencies Section](dependencies.mam): package dependency declarations
- [Permissions Section](permissions.mam): network and filesystem grants

## References

- MAM Specification v2.0.0, JavaScript section of the canonical source format
- JavaScript section reference documentation in `spec/sections/javascript.md`
- JavaScript section schema in `spec/schema/sections/javascript.schema.json`
- ECMAScript language specification for module and syntax semantics
- Node.js documentation for runtime and version constraints
- Code block grammar in `spec/grammar/codeblock-grammar.bnf`
