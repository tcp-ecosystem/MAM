---
# MAM Metadata
id: section-python
name: Python Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Python section of the MAM source format. The section holds
  executable Python code blocks that run in a Python runtime environment.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - python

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

# Python Section

## Purpose

The Python section is the executable implementation surface of a MAM module. It
carries fenced Python blocks implementing the behavior declared by Purpose,
Inputs, Outputs, Rules, and Workflow. Consumers extract blocks, validate them
statically, and execute them in a sandboxed runtime or render them as docs.

This module defines extraction, metadata parsing, validation, normalization, and
documentation rendering for Python code blocks. Supported language identifiers
are `python`, `py`, `python3`, `py3`, `ipython`, and `jupyter`. The reference
implementation uses only the standard library, is deterministic, never executes
user code, and performs no filesystem or network side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Python section |
| code | string | No | Python source to validate directly |
| strict | boolean | No | Promote hint and docstring warnings to errors |
| require_error_handling | boolean | No | Require at least one `try` statement |
| allowed_imports | list | No | Optional allow-list of top-level module names |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| blocks | list | Extracted blocks with language, code, line, and metadata |
| valid | bool | True when validation emitted no error diagnostics |
| errors | list | Error strings with line numbers and diagnostic codes |
| warnings | list | Non-fatal quality and metadata findings |
| diagnostics | list | Structured `Diagnostic` records |
| document | string | Deterministic Markdown documentation fragment |

## Capabilities

### validate

Checks syntax via `ast.parse`, hardcoded secrets, bare `except:` handlers, type
hints, public docstrings, import policy, optional error handling, and `@mam:`
metadata values. Every finding carries a stable code and source line.

### extract

Finds the `## Python` section while ignoring headings inside fences, parses
backtick and tilde fences of three or more characters, filters to accepted
Python languages, attaches `@mam:` metadata, and raises a line-accurate error
for unclosed fences.

### document

Normalizes source and renders a Markdown fragment with heading structure, a
metadata table, and fence length chosen safely past any embedded backtick run.

## Rules

- Give every code block a supported Python language identifier.
- Code must be syntactically valid Python 3.12+ and parse with `ast`.
- Public functions and classes should have parameter and return annotations.
- Public functions and classes should have non-empty docstrings.
- Never embed secrets, tokens, passwords, or private keys as string literals.
- Catch specific exception classes; bare `except:` is a validation error.
- Keep imports at module scope; an optional allow-list can restrict them.
- Use `# @mam:key=value` metadata comments for runtime execution hints.
- Repeated keys such as `requires` accumulate as comma-separated values.
- Follow PEP 8: four-space indentation, no trailing whitespace, one final newline.
- Extraction stops at the next level-two heading and ignores fenced headings.
- Validation is offline and deterministic and never executes untrusted code.

## Workflow

```mermaid
flowchart TD
    A[Module content] --> B{Find H2 Python}
    B -- missing --> X[Report MISSING_SECTION]
    B -- found --> C[Parse fences]
    C -- unclosed --> Y[Report UNCLOSED_FENCE]
    C --> D[Filter Python languages]
    D --> E[Extract @mam metadata]
    E --> F[Validate syntax and secrets]
    F --> G[Check hints docstrings imports]
    G --> H{Errors?}
    H -- yes --> Z[Return invalid result]
    H -- no --> I[Normalize source]
    I --> J[Render documentation]
    J --> K[Blocks result document]
```

## Python

### Core models and extraction

```python
"""Models, metadata parsing, and extraction for the Python section."""

from __future__ import annotations

import re
from dataclasses import dataclass, field, replace
from typing import Sequence

ALLOWED_LANGUAGES: frozenset[str] = frozenset(
    {"python", "py", "python3", "py3", "ipython", "jupyter"}
)
METADATA_RE = re.compile(
    r"^\s*#\s*(?:@mam:|mam\.)([A-Za-z_][A-Za-z0-9_.-]*)"
    r"(?:\s*=\s*(.*?))?\s*$"
)
FENCE_OPEN_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
HEADING_RE = re.compile(r"^ {0,3}(#{1,6})\s+(.*?)\s*$")
SECRET_ASSIGN_RE = re.compile(
    r"(?i)\b(?:api[_-]?key|apikey|secret|password|passwd|pwd|token|"
    r"access[_-]?key|private[_-]?key)\b"
    r"\s*(?::\s*[^=]+)?=\s*(['\"])([^'\"]{4,})\1"
)
TIMEOUT_RE = re.compile(r"^\d+(?:\.\d+)?(?:ms|s|m|h)?$")


class UnclosedFenceError(ValueError):
    """Raised when a fenced block has no matching closing fence."""

    def __init__(self, line: int, language: str) -> None:
        self.line, self.language = line, language
        super().__init__(
            f"unclosed code fence at line {line} (language: {language or 'none'})"
        )


@dataclass(frozen=True)
class Diagnostic:
    """A single structured validation finding."""

    code: str
    message: str
    line: int = 0
    column: int = 0
    severity: str = "error"

    def to_dict(self) -> dict[str, object]:
        """Return a JSON-serializable representation."""
        return {
            "code": self.code, "message": self.message,
            "line": self.line, "column": self.column, "severity": self.severity,
        }

    def format(self) -> str:
        """Render as a deterministic single-line message."""
        prefix = f"line {self.line}: " if self.line > 0 else ""
        return f"{prefix}[{self.code}] {self.message}"


@dataclass(frozen=True)
class CodeBlock:
    """An extracted Python block with location and metadata."""

    language: str
    code: str
    line: int
    metadata: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict[str, object]:
        """Return a JSON-serializable representation."""
        return {
            "language": self.language, "code": self.code,
            "line": self.line, "metadata": dict(self.metadata),
        }


@dataclass(frozen=True)
class ValidationResult:
    """Aggregate validation outcome for one block or a section."""

    valid: bool
    errors: tuple[str, ...] = ()
    warnings: tuple[str, ...] = ()
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> dict[str, object]:
        """Return a JSON-serializable report."""
        return {
            "valid": self.valid,
            "errors": list(self.errors),
            "warnings": list(self.warnings),
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


@dataclass(frozen=True)
class ValidationOptions:
    """Configurable static validation policy."""

    strict: bool = False
    require_type_hints: bool = False
    require_docstrings: bool = False
    require_error_handling: bool = False
    allowed_imports: frozenset[str] | None = None


def _normalize_key(key: str) -> str:
    """Normalize a metadata key to lowercase snake case."""
    cleaned = key.strip().lower().replace("-", "_")
    return cleaned[4:] if cleaned.startswith("mam.") else cleaned


def _unquote(value: str) -> str:
    """Remove one layer of matching quotes."""
    stripped = value.strip()
    if len(stripped) >= 2 and stripped[0] == stripped[-1] and stripped[0] in "\"'":
        return stripped[1:-1]
    return stripped


def extract_metadata(code: str) -> dict[str, str]:
    """Extract `@mam:` metadata, accumulating repeated list-like keys."""
    metadata: dict[str, str] = {}
    for line in code.splitlines():
        match = METADATA_RE.match(line)
        if match is None:
            continue
        key = _normalize_key(match.group(1))
        raw = match.group(2) if match.group(2) is not None else "true"
        value = _unquote(raw)
        if key in {"requires", "tags"} and key in metadata and metadata[key] != value:
            metadata[key] = f"{metadata[key]}, {value}"
        else:
            metadata[key] = value
    return metadata


def _section_bounds(lines: Sequence[str], name: str) -> tuple[int, int] | None:
    """Return zero-based half-open bounds for an H2 section, ignoring fences."""
    start: int | None = None
    fence_char, fence_len = "", 0
    for index, line in enumerate(lines):
        if fence_len:
            stripped = line.strip()
            if stripped and set(stripped) == {fence_char} and len(stripped) >= fence_len:
                fence_char, fence_len = "", 0
            continue
        opening = FENCE_OPEN_RE.match(line)
        if opening is not None:
            marker = opening.group(1)
            fence_char, fence_len = marker[0], len(marker)
            continue
        heading = HEADING_RE.match(line)
        if heading is None or len(heading.group(1)) != 2:
            continue
        if start is None:
            if heading.group(2).strip() == name:
                start = index + 1
        else:
            return start, index
    return None if start is None else (start, len(lines))


def _parse_fences(lines: Sequence[str], start: int, end: int) -> list[CodeBlock]:
    """Parse every fenced block within zero-based half-open bounds."""
    blocks: list[CodeBlock] = []
    index = start
    while index < end:
        opening = FENCE_OPEN_RE.match(lines[index])
        if opening is None:
            index += 1
            continue
        marker = opening.group(1)
        info = opening.group(2).strip()
        language = info.split()[0].lower() if info else ""
        fence_line, body, index = index + 1, [], index + 1
        closed = False
        while index < end:
            stripped = lines[index].strip()
            if stripped and set(stripped) == {marker[0]} and len(stripped) >= len(marker):
                closed = True
                break
            body.append(lines[index])
            index += 1
        if not closed:
            raise UnclosedFenceError(fence_line, language)
        code = "\n".join(body)
        blocks.append(CodeBlock(language, code, fence_line, extract_metadata(code)))
        index += 1
    return blocks


def extract_python_blocks(content: str) -> list[CodeBlock]:
    """Extract Python blocks from `## Python`; absent section yields an empty list."""
    lines = content.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    bounds = _section_bounds(lines, "Python")
    if bounds is None:
        return []
    blocks = _parse_fences(lines, bounds[0], bounds[1])
    return [block for block in blocks if block.language in ALLOWED_LANGUAGES]
```

### Validation and documentation

```python
"""Static validation, normalization, and documentation for Python blocks."""

from __future__ import annotations

import ast
import re
from dataclasses import replace
from typing import Sequence

METADATA_PREFIXES = ("# @mam", "# mam.")


def _parse_tree(code: str) -> tuple[ast.Module | None, Diagnostic | None]:
    """Parse source into an AST or return a structured syntax diagnostic."""
    try:
        return ast.parse(code), None
    except SyntaxError as exc:
        line, column = exc.lineno or 0, exc.offset or 0
        return None, Diagnostic(
            "SYNTAX_ERROR",
            f"{exc.msg or 'invalid syntax'} (line {line}, column {column})",
            line,
            column,
        )
    except ValueError as exc:
        return None, Diagnostic("SYNTAX_ERROR", f"invalid Python source: {exc}")


def validate_syntax(code: str) -> bool:
    """Return True when source parses as valid Python."""
    tree, _ = _parse_tree(code)
    return tree is not None


def find_secrets(code: str) -> list[Diagnostic]:
    """Detect literal assignments to secret-like variable names."""
    findings: list[Diagnostic] = []
    for index, line in enumerate(code.splitlines(), 1):
        if line.lstrip().startswith("#"):
            continue
        for match in SECRET_ASSIGN_RE.finditer(line):
            key = match.group(0).split("=")[0].split(":")[0].strip()
            findings.append(
                Diagnostic(
                    "HARDCODED_SECRET",
                    f"possible hardcoded secret assigned to '{key}'",
                    index,
                    match.start() + 1,
                )
            )
    return findings


def check_secrets(code: str) -> bool:
    """Return True when no hardcoded secret assignment is found."""
    return not find_secrets(code)


def collect_imports(code: str) -> list[str]:
    """Return unique imported module names in source order."""
    tree, _ = _parse_tree(code)
    if tree is None:
        return []
    found: list[tuple[int, str]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.extend((node.lineno, alias.name) for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            found.append((node.lineno, "." * node.level + (node.module or "")))
    result: list[str] = []
    for _, name in sorted(found, key=lambda item: item[0]):
        if name and name not in result:
            result.append(name)
    return result


def _functions(tree: ast.Module) -> list[ast.FunctionDef | ast.AsyncFunctionDef]:
    """Return function definitions in deterministic source order."""
    nodes = [
        node for node in ast.walk(tree)
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
    ]
    return sorted(nodes, key=lambda node: (node.lineno, node.col_offset))


def collect_type_hint_issues(code: str) -> list[Diagnostic]:
    """Return diagnostics for missing parameter or return annotations."""
    tree, syntax = _parse_tree(code)
    if tree is None:
        return [syntax] if syntax is not None else []
    issues: list[Diagnostic] = []
    for node in _functions(tree):
        args = node.args
        params = list(args.posonlyargs) + list(args.args) + list(args.kwonlyargs)
        if args.vararg is not None:
            params.append(args.vararg)
        if args.kwarg is not None:
            params.append(args.kwarg)
        for parameter in params:
            if parameter.arg not in {"self", "cls"} and parameter.annotation is None:
                issues.append(
                    Diagnostic(
                        "MISSING_TYPE_HINT",
                        f"missing type annotation for '{parameter.arg}' of '{node.name}'",
                        node.lineno,
                        severity="warning",
                    )
                )
        if node.returns is None and node.name != "__init__":
            issues.append(
                Diagnostic(
                    "MISSING_RETURN_TYPE",
                    f"missing return type annotation for '{node.name}'",
                    node.lineno,
                    severity="warning",
                )
            )
    return issues


def check_type_hints(code: str) -> bool:
    """Return True when source parses and every function is annotated."""
    tree, _ = _parse_tree(code)
    return tree is not None and not collect_type_hint_issues(code)


def collect_docstring_issues(code: str) -> list[Diagnostic]:
    """Return diagnostics for public definitions without docstrings."""
    tree, syntax = _parse_tree(code)
    if tree is None:
        return [syntax] if syntax is not None else []
    issues: list[Diagnostic] = []
    nodes = sorted(
        (
            node for node in ast.walk(tree)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))
        ),
        key=lambda node: (node.lineno, node.col_offset),
    )
    for node in nodes:
        if node.name.startswith("_"):
            continue
        docstring = ast.get_docstring(node, clean=False)
        if docstring is None or not docstring.strip():
            kind = "class" if isinstance(node, ast.ClassDef) else "function"
            issues.append(
                Diagnostic(
                    "MISSING_DOCSTRING",
                    f"missing docstring for public {kind} '{node.name}'",
                    node.lineno,
                    severity="warning",
                )
            )
    return issues


def check_docstrings(code: str) -> bool:
    """Return True when source parses and public definitions are documented."""
    tree, _ = _parse_tree(code)
    return tree is not None and not collect_docstring_issues(code)


def validate_metadata(code: str) -> list[Diagnostic]:
    """Validate `@mam:` metadata syntax and timeout/retries values."""
    issues: list[Diagnostic] = []
    for index, line in enumerate(code.splitlines(), 1):
        stripped = line.strip()
        if not stripped.startswith("#"):
            continue
        match = METADATA_RE.match(line)
        if match is None:
            if stripped.startswith(METADATA_PREFIXES):
                issues.append(
                    Diagnostic(
                        "MALFORMED_METADATA",
                        "expected '# @mam:key=value'",
                        index,
                        severity="warning",
                    )
                )
            continue
        key = _normalize_key(match.group(1))
        raw = match.group(2) if match.group(2) is not None else "true"
        value = _unquote(raw)
        if key == "timeout" and not TIMEOUT_RE.match(value):
            issues.append(
                Diagnostic(
                    "INVALID_METADATA",
                    f"timeout '{value}' must look like 30s",
                    index,
                    severity="warning",
                )
            )
        elif key == "retries" and not value.isdigit():
            issues.append(
                Diagnostic(
                    "INVALID_METADATA",
                    f"retries '{value}' must be a non-negative integer",
                    index,
                    severity="warning",
                )
            )
    return issues


def _promote(diagnostics: Sequence[Diagnostic], to_error: bool) -> list[Diagnostic]:
    """Optionally promote warning diagnostics to error severity."""
    if not to_error:
        return list(diagnostics)
    return [replace(item, severity="error") for item in diagnostics]


def _result(diagnostics: Sequence[Diagnostic]) -> ValidationResult:
    """Build a ValidationResult from ordered diagnostics."""
    items = tuple(diagnostics)
    errors = tuple(item.format() for item in items if item.severity == "error")
    warnings = tuple(item.format() for item in items if item.severity != "error")
    return ValidationResult(not errors, errors, warnings, items)


def validate_python(
    code: str,
    *,
    strict: bool = False,
    require_type_hints: bool = False,
    require_docstrings: bool = False,
    require_error_handling: bool = False,
    allowed_imports: frozenset[str] | None = None,
) -> ValidationResult:
    """Validate one Python block against the section contract."""
    tree, syntax = _parse_tree(code)
    if syntax is not None:
        return _result([syntax])
    diagnostics = list(find_secrets(code))
    assert tree is not None
    for node in ast.walk(tree):
        if isinstance(node, ast.ExceptHandler) and node.type is None:
            diagnostics.append(
                Diagnostic(
                    "BARE_EXCEPT",
                    "bare except clause; catch a specific exception class",
                    node.lineno,
                )
            )
    diagnostics.extend(_promote(collect_type_hint_issues(code), strict or require_type_hints))
    diagnostics.extend(_promote(collect_docstring_issues(code), strict or require_docstrings))
    if require_error_handling and not any(isinstance(n, ast.Try) for n in ast.walk(tree)):
        diagnostics.append(
            Diagnostic("MISSING_ERROR_HANDLING", "code must contain at least one try statement")
        )
    if allowed_imports is not None:
        allowed = {name.split(".")[0] for name in allowed_imports}
        for module in collect_imports(code):
            if module.split(".")[0] not in allowed:
                diagnostics.append(
                    Diagnostic(
                        "IMPORT_NOT_ALLOWED",
                        f"import '{module}' is not in the allowed import set",
                        1,
                    )
                )
    diagnostics.extend(validate_metadata(code))
    return _result(diagnostics)


def normalize_code(code: str) -> str:
    """Normalize line endings, trailing spaces, and outer blank lines."""
    text = code.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in text.split("\n")]
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    return "\n".join(lines) + "\n" if lines else ""


def normalize_blocks(blocks: Sequence[CodeBlock]) -> list[CodeBlock]:
    """Return blocks with normalized language, source, and metadata."""
    normalized: list[CodeBlock] = []
    for block in blocks:
        extracted = extract_metadata(block.code)
        merged = {**extracted, **block.metadata}
        normalized.append(
            replace(
                block,
                language=block.language.lower(),
                code=normalize_code(block.code),
                metadata=merged,
            )
        )
    return normalized


def _fence_for(code: str) -> str:
    """Choose a backtick fence longer than any run contained in the code."""
    longest = max((len(run) for run in re.findall(r"`+", code)), default=0)
    return "`" * max(3, longest + 1)


def document_python(source: Sequence[CodeBlock] | str, title: str = "Python") -> str:
    """Render Python blocks as a deterministic Markdown fragment."""
    if isinstance(source, str):
        blocks = [CodeBlock("python", source, 1, extract_metadata(source))]
    else:
        blocks = normalize_blocks(source)
    lines = [f"## {title}", ""]
    if not blocks:
        lines.append("No Python code blocks were provided.")
        return "\n".join(lines) + "\n"
    for index, block in enumerate(blocks, 1):
        code = normalize_code(block.code)
        if len(blocks) > 1:
            lines.extend([f"### Block {index}", ""])
        if block.metadata:
            lines.extend(["| Key | Value |", "|-----|-------|"])
            for key in sorted(block.metadata):
                value = block.metadata[key].replace("|", "\\|")
                lines.append(f"| {key} | {value} |")
            lines.append("")
        fence = _fence_for(code)
        lines.extend([f"{fence}{block.language or 'python'}", code.rstrip("\n"), fence, ""])
    return "\n".join(lines).rstrip() + "\n"


def validate_section(
    content: str, *, options: ValidationOptions | None = None
) -> ValidationResult:
    """Validate the complete `## Python` section of a MAM module."""
    policy = options or ValidationOptions()
    lines = content.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    bounds = _section_bounds(lines, "Python")
    if bounds is None:
        return _result([Diagnostic("MISSING_SECTION", "module has no '## Python' section", 1)])
    try:
        raw_blocks = _parse_fences(lines, bounds[0], bounds[1])
    except UnclosedFenceError as exc:
        return _result([Diagnostic("UNCLOSED_FENCE", str(exc), exc.line)])
    diagnostics: list[Diagnostic] = []
    python_blocks = 0
    for block in raw_blocks:
        if block.language not in ALLOWED_LANGUAGES:
            label = block.language or "missing"
            diagnostics.append(
                Diagnostic(
                    "UNSUPPORTED_LANGUAGE",
                    f"code block language '{label}' is not valid in the Python section",
                    block.line,
                )
            )
            continue
        python_blocks += 1
        outcome = validate_python(
            block.code,
            strict=policy.strict,
            require_type_hints=policy.require_type_hints,
            require_docstrings=policy.require_docstrings,
            require_error_handling=policy.require_error_handling,
            allowed_imports=policy.allowed_imports,
        )
        for item in outcome.diagnostics:
            offset = item.line if item.line > 0 else 1
            diagnostics.append(
                replace(
                    item,
                    line=block.line + offset,
                    message=f"{block.language} block at line {block.line}: {item.message}",
                )
            )
    if python_blocks == 0 and not any(d.severity == "error" for d in diagnostics):
        diagnostics.append(
            Diagnostic(
                "EMPTY_SECTION",
                "Python section contains no Python code blocks",
                bounds[0],
                severity="warning",
            )
        )
    return _result(diagnostics)
```

## Tests

### Input

```yaml
content: |
  ## Python

  def greet(name: str) -> str:
      return "Hello, " + name
strict: false
```

### Expected

```yaml
valid: true
errors: []
```

### Test assertions

```python
def test_python_extraction_and_metadata() -> None:
    """Extraction respects section bounds, fence styles, and metadata lines."""
    fence = "`" * 3
    sample = (
        "## Python\n\n"
        f"{fence}python\n# @mam:timeout=30s\n# @mam:requires=network\n"
        "# @mam:requires=redis\ndef greet(name: str) -> str:\n"
        "    \"\"\"Greet.\"\"\"\n    return name\n"
        f"{fence}\n\n{fence}yaml\nkey: value\n{fence}\n\n"
        f"~~~py\nvalue = 1\n~~~\n\n## References\n- none\n"
    )
    blocks = extract_python_blocks(sample)
    assert [block.language for block in blocks] == ["python", "py"]
    assert blocks[0].line == 3
    assert blocks[0].metadata == {"timeout": "30s", "requires": "network, redis"}
    assert blocks[1].code == "value = 1"
    assert extract_python_blocks("## References\n\n- none\n") == []
    unclosed = "## Python\n\n" + fence + "python\nprint('x')\n"
    try:
        extract_python_blocks(unclosed)
    except UnclosedFenceError as exc:
        assert exc.line == 3
    else:
        raise AssertionError("expected UnclosedFenceError")


def test_python_validation_rules() -> None:
    """Validation covers syntax, secrets, typing, docs, imports, and metadata."""
    good = (
        "# @mam:timeout=30s\n"
        "def greet(name: str) -> str:\n"
        "    \"\"\"Greet a user by name.\"\"\"\n"
        "    return f'Hello, {name}!'\n"
    )
    result = validate_python(good, strict=True)
    assert result.valid is True and result.errors == ()
    assert extract_metadata(good) == {"timeout": "30s"}
    assert validate_syntax(good) and check_type_hints(good) and check_docstrings(good)
    assert check_secrets(good) is True
    assert collect_imports("import os\nfrom pathlib import Path\nimport os\n") == [
        "os", "pathlib",
    ]
    broken = "def broken(:\n    pass\n"
    assert validate_syntax(broken) is False
    assert validate_python(broken).valid is False
    leaky = "API_KEY = 'sk-live-1234567890abcdef'\n"
    assert check_secrets(leaky) is False
    assert "HARDCODED_SECRET" in validate_python(leaky).errors[0]
    assert check_secrets("# api_key = 'comment-only'\nvalue = 'safe'\n") is True
    weak = "def compute(value):\n    try:\n        return value + 1\n    except:\n        return 0\n"
    weak_result = validate_python(weak)
    assert weak_result.valid is False
    codes = {item.code for item in weak_result.diagnostics}
    assert "BARE_EXCEPT" in codes
    assert {"MISSING_TYPE_HINT", "MISSING_RETURN_TYPE", "MISSING_DOCSTRING"} <= codes
    assert validate_python(weak, strict=True).warnings == ()
    no_try = validate_python(
        "def f(x: int) -> int:\n    return x\n", require_error_handling=True
    )
    assert no_try.valid is False and "MISSING_ERROR_HANDLING" in no_try.errors[0]


def test_python_documentation_and_edges() -> None:
    """Normalization, fence safety, and section diagnostics are deterministic."""
    raw = "\r\n\r\ndef add(a: int, b: int) -> int:\r\n    return a + b   \r\n\r\n"
    assert normalize_code(raw) == "def add(a: int, b: int) -> int:\n    return a + b\n"
    assert normalize_code(" \n \n") == ""
    ticks = "`" * 3
    embedded = f"# literal {ticks} inside a string\nvalue = 1\n"
    rendered = document_python(
        [CodeBlock("python", embedded, 1, {"timeout": "30s"})], title="Python"
    )
    assert rendered.startswith("## Python\n") and "| timeout | 30s |" in rendered
    assert rendered.count("````") == 2
    missing = validate_section("## Purpose\n\nNothing here.\n")
    assert missing.valid is False and "MISSING_SECTION" in missing.errors[0]
    wrong = validate_section(
        "## Python\n\n" + ticks + "javascript\nconst x = 1;\n" + ticks + "\n"
    )
    assert wrong.valid is False and "UNSUPPORTED_LANGUAGE" in wrong.errors[0]
    blocked = validate_section(
        "## Python\n\n" + ticks + "python\nimport socket\nx: int = 1\n" + ticks + "\n",
        options=ValidationOptions(allowed_imports=frozenset({"json"})),
    )
    assert blocked.valid is False and "IMPORT_NOT_ALLOWED" in blocked.errors[0]
    malformed = validate_metadata("# @mam:timeout=soon\n# @mam broken\n")
    assert [item.code for item in malformed] == ["INVALID_METADATA", "MALFORMED_METADATA"]
```

## Examples

### Basic typed function

A minimal function with a docstring and complete annotations.

```python
def greet(name: str) -> str:
    """Greet a user by name."""
    return f"Hello, {name}!"
```

### Dataclass with metadata

Execution hints are declared as metadata comments above the implementation.

```python
# @mam:timeout=10s
# @mam:memory=128MB
# @mam:requires=memory

from dataclasses import dataclass

@dataclass(frozen=True)
class User:
    """Immutable user profile."""

    user_id: str
    name: str
    active: bool = True

    def to_dict(self) -> dict[str, object]:
        """Serialize the user to a plain dictionary."""
        return {"id": self.user_id, "name": self.name, "active": self.active}
```

### Async function

Async code is validated structurally without being executed.

```python
import asyncio
from collections.abc import Iterable

async def collect(items: Iterable[str]) -> list[str]:
    """Return normalized items using concurrent coroutines."""
    async def normalize(item: str) -> str:
        await asyncio.sleep(0)
        return item.strip().lower()

    return list(await asyncio.gather(*(normalize(item) for item in items)))
```

### Error handling

Specific exception classes keep failures predictable and pass validation.

```python
from math import isfinite

def safe_ratio(numerator: float, denominator: float) -> float:
    """Divide two finite numbers, rejecting invalid inputs explicitly."""
    if denominator == 0:
        raise ValueError("denominator must not be zero")
    if not isfinite(numerator) or not isfinite(denominator):
        raise ValueError("inputs must be finite numbers")
    try:
        return numerator / denominator
    except OverflowError as exc:
        raise ValueError("ratio overflowed") from exc
```

### Live extraction check

Extracts a block from an in-memory module and prints deterministic details.

```python
fence = "`" * 3
sample = (
    "## Python\n\n"
    f"{fence}python\n"
    "# @mam:timeout=15s\n"
    "def increment(value: int) -> int:\n"
    "    \"\"\"Return value plus one.\"\"\"\n"
    "    return value + 1\n"
    f"{fence}\n"
)
blocks = extract_python_blocks(sample)
print(len(blocks), blocks[0].language, blocks[0].line, blocks[0].metadata["timeout"])
```

## Conformance

- [x] Frontmatter preserves identity, runtime, capabilities, and permissions.
- [x] Accepted language identifiers match the Python section JSON schema.
- [x] Extraction handles backtick and tilde fences and ignores fenced headings.
- [x] Unclosed fences raise `UnclosedFenceError` with a line number.
- [x] Syntax, secrets, hints, docstrings, bare excepts, imports, and handling are checked.
- [x] `@mam:` metadata comments are parsed, accumulated, and value-checked.
- [x] Validation is deterministic, offline, and never executes user code.
- [x] Normalization produces LF endings, trimmed lines, and one final newline.
- [x] Documentation rendering grows fences past embedded backtick runs.
- [x] All Python blocks compile under Python 3.12 and all test functions pass.
- [x] Only the Python standard library is used.
- [x] Tests cover valid, invalid, boundary, and diagnostic cases.

## Failure Modes

| Failure | Symptom | Diagnostic | Remedy |
|---------|---------|------------|--------|
| Missing Python heading | Extractor returns no blocks | `MISSING_SECTION` | Add a level-two `## Python` heading |
| Unclosed code fence | Extraction raises an error | `UNCLOSED_FENCE` | Add a matching closing fence |
| Unknown language | Block rejected by validator | `UNSUPPORTED_LANGUAGE` | Use an accepted Python language identifier |
| Syntax error | Block fails parsing | `SYNTAX_ERROR` | Fix the reported line and column |
| Hardcoded credential | Secret check fails | `HARDCODED_SECRET` | Read the value from the environment |
| Bare except clause | Validation reports an error | `BARE_EXCEPT` | Catch the narrow exception class |
| Missing annotations | Warnings or strict errors | `MISSING_TYPE_HINT`, `MISSING_RETURN_TYPE` | Annotate parameters and returns |
| Missing docstring | Warnings or strict errors | `MISSING_DOCSTRING` | Document each public definition |
| Disallowed import | Validation reports an error | `IMPORT_NOT_ALLOWED` | Remove the import or extend the allow-list |
| Malformed metadata | Warning with line number | `MALFORMED_METADATA`, `INVALID_METADATA` | Use `# @mam:key=value` with valid values |

## Quick Reference

| Symbol | Signature | Purpose |
|--------|-----------|---------|
| `extract_python_blocks` | `(content: str) -> list[CodeBlock]` | Extract Python blocks |
| `extract_metadata` | `(code: str) -> dict[str, str]` | Parse `@mam:` comments |
| `validate_syntax` | `(code: str) -> bool` | Parse with `ast` |
| `validate_python` | `(code: str, **options) -> ValidationResult` | Validate one block |
| `validate_section` | `(content: str, *, options=None) -> ValidationResult` | Validate a section |
| `collect_type_hint_issues` | `(code: str) -> list[Diagnostic]` | Missing annotations |
| `collect_docstring_issues` | `(code: str) -> list[Diagnostic]` | Missing docstrings |
| `collect_imports` | `(code: str) -> list[str]` | Unique imports in order |
| `find_secrets` | `(code: str) -> list[Diagnostic]` | Literal secret assignments |
| `normalize_code` | `(code: str) -> str` | Normalize source text |
| `normalize_blocks` | `(blocks: Sequence[CodeBlock]) -> list[CodeBlock]` | Normalize blocks |
| `document_python` | `(source, title="Python") -> str` | Render Markdown fragment |

## Related Modules

- `spec/sections/javascript.mam` — JavaScript and TypeScript code blocks.
- `spec/sections/tests.mam` — Test declarations and validation metadata.
- `spec/sections/examples.mam` — Usage examples and expected output blocks.
- `spec/sections/imports.mam` — Module import declaration rules.
- `spec/sections/dependencies.mam` — External package dependency declarations.
- `spec/sections/rules.mam` — Module-level behavioral constraints.

## References

- MAM Specification v2.0.0, section grammar and code block grammar documents.
- Python 3.12 language reference and `ast`, `re`, and `dataclasses` library docs.
- PEP 8 style guide and PEP 484 / PEP 526 typing guidance.
- Python section JSON schema at `spec/schema/sections/python.schema.json`.
