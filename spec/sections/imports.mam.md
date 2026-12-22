---
# MAM Metadata
id: section-imports
name: Imports Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Imports section of the MAM source format. The section declares
  the modules, packages, and symbols that the code blocks of the module need
  in order to run.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - imports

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

# Imports Section

## Purpose

Defines the Imports section of the MAM specification. The section lists the standard library modules,
third-party packages, local modules, MAM modules, and symbols that fenced code blocks rely on. It is
distinct from Dependencies, which declares package-level requirements, and Exports, which defines the
public API of the module.

The parser accepts fenced Python import blocks (including conditional, lazy, optional `try`/`except
ImportError`, and `TYPE_CHECKING` imports), fenced JavaScript and TypeScript import blocks, bullet entries
such as `- import os`, and structured tables with Module, Symbol, Alias, Source, and Condition columns.
Metadata directives such as `# @mam:install=requests>=2.28.0`, `# @mam:optional=redis`, and
`# @mam:platform=win32` enrich extracted records. The reference implementation validates syntax, duplicates,
wildcards, aliases, ordering, and version constraints, merges entries, verifies missing imports against
module code, and renders deterministic documentation matching the imports JSON schema.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Imports section |
| code | string | No | Module code checked for missing or unbound names |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| imports | tuple | Parsed ImportEntry records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| missing | tuple | Unbound names detected when module code is supplied |
| valid | bool | True when the report contains no error-severity diagnostic |
| markdown | string | Deterministic Markdown fragment rendered by the documenter |

## Capabilities

### validate

Checks Python import syntax, wildcard imports, duplicate declarations, module and alias shapes, source and
style enum values, version constraints, symbol kinds, description limits, and source ordering.

### extract

Parses fenced Python blocks with the standard library AST, capturing conditionals, optional error handlers,
lazy imports in functions, relative imports, aliases, metadata directives, bullet lines, tables, and
JavaScript or TypeScript `import` and `require` statements.

### document

Canonicalizes sources, styles, and symbols, merges compatible from-imports, drops exact duplicates, sorts
by source group and module, and renders grouped Markdown with optional markers, conditions, versions, and
descriptions.

## Rules

- List only imports that module code uses and include every required one.
- Order imports by source: standard library, third-party packages, then local and MAM modules.
- Group related imports with blank lines and prefer specific symbol imports over wildcards.
- Never use wildcard imports such as `from module import *`.
- Use aliases for long names or conflicts and keep alias identifiers unique.
- Use metadata directives for version requirements, optional packages, and platform guards.
- Handle optional dependencies with `try`/`except ImportError` and availability flags.
- Use `if TYPE_CHECKING:` for imports needed only by type annotations, and relative imports for siblings.
- Validate that every import statement is syntactically correct before loading code.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Imports Section]
    B --> C[Parse Code Blocks Lists Tables and Metadata]
    C --> D[Classify Sources and Build ImportEntry Records]
    D --> E[Validate Syntax Duplicates Wildcards Aliases and Order]
    E --> F{Errors Found}
    F -->|Yes| G[Emit Diagnostics]
    F -->|No| H[Check Missing Names Against Code]
    G --> H
    H --> I[Normalize Merge and Render Documentation]
```

## Python

The reference implementation uses two contiguous standard-library blocks.

```python
"""Imports section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import ast, builtins, re, sys
from dataclasses import dataclass, replace

SECTION_HEADING = re.compile(r"^##\s+Imports\s*$", re.I | re.M)
ANY_H2 = re.compile(r"^##\s+")
BULLET = re.compile(r"^(?P<indent>\s*)[-*+]\s+(?P<body>.+?)\s*$")
FENCE_OPEN = re.compile(r"^\s*```(?P<lang>[A-Za-z0-9_+-]*)\s*$")
TABLE_SEPARATOR = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$")
META_RE = re.compile(r"@mam:(?P<key>install|optional|platform|condition|version|source)=(?P<value>[^\s#]+)")
ALIAS_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
MODULE_RE = re.compile(r"^\.{0,2}[A-Za-z_@][A-Za-z0-9_./@-]*$")
VERSION_RE = re.compile(r"^[~^<>=!*0-9A-Za-z.,+\-\s]+$")
JS_FROM = re.compile(r"""^\s*import\s+(?:(?P<default>[A-Za-z_$][\w$]*)\s*,?\s*)?(?:\{(?P<named>[^}]*)\}|(?:\*\s+as\s+(?P<star>[A-Za-z_$][\w$]*)))?\s*from\s+['"](?P<module>[^'"]+)['"]""")
JS_REQUIRE = re.compile(r"""^\s*(?:const|let|var)\s+(?:(?P<default>[A-Za-z_$][\w$]*)|(?:\{(?P<named>[^}]*)\}))\s*=\s*require\(\s*['"](?P<module>[^'"]+)['"]\s*\)""")
SOURCES = ("stdlib", "pypi", "npm", "local", "mam-module", "system")
STYLES = ("absolute", "relative", "dynamic", "lazy", "type-only")
SYMBOL_KINDS = ("value", "type", "function", "class", "module")
SOURCE_ORDER = {"stdlib": 0, "pypi": 1, "npm": 1, "local": 2, "mam-module": 2, "system": 3}
STDLIB = frozenset(getattr(sys, "stdlib_module_names", ()))
PYTHON_LANGS = ("python", "py")
JS_LANGS = ("javascript", "js", "typescript", "ts")

@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str; severity: str; message: str; line: int = 0

@dataclass(frozen=True)
class ImportSymbol:
    """One imported symbol with an optional alias and kind."""
    name: str; alias: str = ""; kind: str = ""

@dataclass(frozen=True)
class ImportEntry:
    """A parsed import declaration with schema-aligned metadata."""
    module: str; symbols: tuple[ImportSymbol, ...] = (); alias: str = ""
    source: str = "stdlib"; style: str = "absolute"; condition: str = ""
    optional: bool = False; version: str = ""; description: str = ""
    line: int = 0
    def statement(self) -> str:
        """Render the declaration as canonical Python syntax."""
        if self.symbols:
            names = ", ".join(s.name + (f" as {s.alias}" if s.alias else "") for s in self.symbols)
            return f"from {self.module} import {names}"
        return f"import {self.module}" + (f" as {self.alias}" if self.alias else "")

@dataclass(frozen=True)
class ImportReport:
    """Aggregate result for an Imports section analysis."""
    imports: tuple[ImportEntry, ...]; diagnostics: tuple[Diagnostic, ...]; missing: tuple[str, ...] = ()
    @property
    def valid(self) -> bool: return not any(d.severity == "error" for d in self.diagnostics)

def classify_source(module: str, explicit: str = "") -> str:
    """Classify an import source as stdlib, pypi, local, or explicit metadata."""
    if explicit in SOURCES: return explicit
    if module.startswith("."): return "local"
    root = module.split(".")[0].lower()
    if root in STDLIB: return "stdlib"
    if root in ("mam", "mam_runtime"): return "mam-module"
    return "pypi"

def _meta_directives(code: str) -> dict[int, dict[str, str]]:
    """Map import statement line numbers to preceding @mam metadata directives."""
    result: dict[int, dict[str, str]] = {}; pending: dict[str, str] = {}
    for lineno, line in enumerate(code.splitlines(), start=1):
        match = META_RE.search(line)
        if match:
            pending[match.group("key")] = match.group("value"); result[lineno] = dict(pending)
            if line.strip().startswith(("import ", "from ")): pending = {}
            continue
        stripped = line.strip()
        if stripped.startswith(("import ", "from ")):
            if pending: result[lineno] = dict(pending); pending = {}
        elif stripped and not stripped.startswith(("#", ")", ",", "try:", "except", "else:", "if ", "elif ", "def ", "async def ", "class ")):
            pending = {}
    return result

def _apply_meta(entry: ImportEntry, meta: dict[str, str], base_line: int) -> ImportEntry:
    root = entry.module.lstrip(".").split(".")[0]
    updates: dict[str, object] = {"line": base_line}
    if "source" in meta: updates["source"] = classify_source(entry.module, meta["source"])
    if "version" in meta and VERSION_RE.match(meta["version"]): updates["version"] = meta["version"]
    if "install" in meta:
        raw = meta["install"]; spec = re.match(r"^([A-Za-z0-9_.-]+)\s*(.*)$", raw)
        if spec and spec.group(1).replace("-", "_").lower() == root.replace("-", "_").lower() and spec.group(2):
            updates["version"] = spec.group(2).strip()
    if "optional" in meta:
        value = meta["optional"].strip().lower()
        if value in ("true", "1", "*", "yes") or value == root.lower() or value == entry.module.lower():
            updates["optional"] = True
    if "condition" in meta: updates["condition"] = meta["condition"]
    if "platform" in meta:
        guard = f'sys.platform == "{meta["platform"]}"'
        updates["condition"] = f'({entry.condition}) and ({guard})' if entry.condition else guard
    return replace(entry, **updates)

def _make_entry(module: str, symbols: tuple[ImportSymbol, ...], alias: str, ctx: dict[str, object],
                lineno: int, meta_by_line: dict[int, dict[str, str]], start_line: int) -> ImportEntry:
    source = classify_source(module, str(ctx.get("source", "")))
    style = str(ctx.get("style", "absolute"))
    if module.startswith(".") and style == "absolute": style = "relative"
    entry = ImportEntry(module=module, symbols=symbols, alias=alias, source=source, style=style,
                        condition=str(ctx.get("condition", "")), optional=bool(ctx.get("optional", False)),
                        version=str(ctx.get("version", "")), description=str(ctx.get("description", "")),
                        line=start_line + lineno - 1)
    meta = meta_by_line.get(lineno, {})
    return _apply_meta(entry, meta, entry.line) if meta else entry

def _catches_import_error(handler: ast.ExceptHandler) -> bool:
    if handler.type is None: return True
    text = ast.unparse(handler.type)
    return any(name in text for name in ("ImportError", "ModuleNotFoundError", "Exception"))

def _walk_imports(node: ast.AST, ctx: dict[str, object], out: list[ImportEntry],
                  meta_by_line: dict[int, dict[str, str]], start_line: int) -> None:
    if isinstance(node, ast.Import):
        for alias in node.names:
            out.append(_make_entry(alias.name, (), alias.asname or "", ctx, node.lineno, meta_by_line, start_line))
    elif isinstance(node, ast.ImportFrom):
        module = "." * node.level + (node.module or "")
        symbols = tuple(ImportSymbol(alias.name, alias.asname or "") for alias in node.names)
        out.append(_make_entry(module, symbols, "", ctx, node.lineno, meta_by_line, start_line))
    elif isinstance(node, ast.If):
        condition = ast.unparse(node.test)
        merged = condition if not ctx.get("condition") else f'({ctx["condition"]}) and ({condition})'
        body_ctx = {**ctx, "condition": merged, "style": "type-only" if "TYPE_CHECKING" in condition else ctx.get("style", "absolute")}
        for child in node.body: _walk_imports(child, body_ctx, out, meta_by_line, start_line)
        for child in node.orelse: _walk_imports(child, ctx, out, meta_by_line, start_line)
    elif isinstance(node, (ast.Try, getattr(ast, "TryStar", ast.Try))):
        optional = any(_catches_import_error(handler) for handler in node.handlers)
        for child in node.body: _walk_imports(child, {**ctx, "optional": optional or bool(ctx.get("optional"))}, out, meta_by_line, start_line)
        for handler in node.handlers:
            for child in handler.body: _walk_imports(child, ctx, out, meta_by_line, start_line)
        for child in list(node.orelse) + list(node.finalbody): _walk_imports(child, ctx, out, meta_by_line, start_line)
    elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        lazy = {**ctx, "style": "lazy" if ctx.get("style") != "type-only" else "type-only"}
        for child in node.body: _walk_imports(child, lazy, out, meta_by_line, start_line)
    else:
        for child in ast.iter_child_nodes(node): _walk_imports(child, ctx, out, meta_by_line, start_line)

def parse_python_imports(code: str, start_line: int = 0, description: str = "") -> tuple[list[ImportEntry], list[Diagnostic]]:
    """Parse Python import statements from source text using the AST."""
    try: tree = ast.parse(code)
    except SyntaxError as error:
        return [], [Diagnostic("E_SYNTAX", "error", f"Invalid import syntax: {error.msg}", start_line + (error.lineno or 1))]
    entries: list[ImportEntry] = []
    _walk_imports(tree, {"description": description}, entries, _meta_directives(code), start_line)
    return entries, []

def parse_js_imports(code: str, start_line: int = 0) -> tuple[list[ImportEntry], list[Diagnostic]]:
    """Parse ES module and CommonJS imports from JavaScript or TypeScript text."""
    entries: list[ImportEntry] = []
    for offset, line in enumerate(code.splitlines()):
        for pattern in (JS_FROM, JS_REQUIRE):
            match = pattern.match(line)
            if not match: continue
            symbols: list[ImportSymbol] = []
            if match.group("default"): symbols.append(ImportSymbol(match.group("default")))
            for part in (match.group("named") or "").split(","):
                bits = [bit.strip() for bit in re.split(r"\s+as\s+", part.strip()) if bit.strip()]
                if bits: symbols.append(ImportSymbol(bits[0], bits[1] if len(bits) > 1 else ""))
            entries.append(ImportEntry(module=match.group("module"), symbols=tuple(symbols), source="npm", line=start_line + offset))
            break
    return entries, []

def parse_import_block(language: str, code: str, start_line: int = 0) -> tuple[list[ImportEntry], list[Diagnostic]]:
    """Dispatch import extraction for a fenced code block language."""
    lang = language.strip().lower()
    if lang in PYTHON_LANGS: return parse_python_imports(code, start_line)
    if lang in JS_LANGS: return parse_js_imports(code, start_line)
    return [], [Diagnostic("W_CODE_LANG", "warning", f"Unsupported import code language: {language or '(none)'}", start_line + 1)]

def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]

def parse_import_table(headers: list[str], rows: list[tuple[int, list[str]]]) -> tuple[list[ImportEntry], list[Diagnostic]]:
    """Parse a structured imports table into records."""
    index = {name.strip().lower(): pos for pos, name in enumerate(headers)}
    if "module" not in index:
        return [], [Diagnostic("E_TABLE", "error", "Imports table requires a Module column", 0)]
    entries: list[ImportEntry] = []; diagnostics: list[Diagnostic] = []
    for line_no, cells in rows:
        if len(cells) != len(headers) or not any(cells):
            diagnostics.append(Diagnostic("E_TABLE_ROW", "error", "Imports table row column count mismatch", line_no)); continue
        cell = lambda *keys, default="": next((cells[index[k]].strip() for k in keys if k in index and index[k] < len(cells)), default)
        module = cell("module").strip("`")
        raw_symbols = cell("symbol", cell("symbols"))
        symbols = tuple(ImportSymbol(part.strip().strip("`").split(" as ")[0], part.strip().split(" as ")[1].strip() if " as " in part.strip() else "")
                        for part in raw_symbols.split(",") if part.strip())
        alias = cell("alias").strip("`")
        if alias and len(symbols) == 1 and not symbols[0].alias:
            symbols = (ImportSymbol(symbols[0].name, alias, symbols[0].kind),)
        source = cell("source").lower()
        entries.append(ImportEntry(module=module, symbols=symbols, alias=alias if not symbols else "",
            source=classify_source(module, source) if source else classify_source(module), style=cell("style", default="absolute").lower() or "absolute",
            condition=cell("condition"), optional=cell("optional").lower() in ("true", "yes", "1", "optional"),
            version=cell("version"), description=cell("description"), line=line_no))
    return entries, diagnostics

def validate_import_syntax(code: str) -> bool:
    """Return True when Python import source parses cleanly."""
    try:
        ast.parse(code)
        return True
    except SyntaxError:
        return False

def _entry_key(entry: ImportEntry) -> tuple[object, ...]:
    symbols = tuple((symbol.name, symbol.alias) for symbol in entry.symbols)
    return (entry.module, symbols, entry.alias, entry.source, entry.style, entry.condition, entry.optional, entry.version)

def check_duplicate_imports(code: str) -> list[str]:
    """Return duplicate import statements found in source text."""
    entries, _ = parse_python_imports(code)
    seen: set[tuple[object, ...]] = set(); duplicates: list[str] = []
    for entry in entries:
        key = _entry_key(entry)
        if key in seen: duplicates.append(entry.statement())
        seen.add(key)
    return duplicates

def check_wildcard_imports(code: str) -> list[str]:
    """Return wildcard import statements found in source text."""
    entries, _ = parse_python_imports(code)
    return [entry.statement() for entry in entries if any(symbol.name == "*" for symbol in entry.symbols)]

def _bound_names(entries: list[ImportEntry]) -> set[str]:
    names: set[str] = set()
    for entry in entries:
        if entry.symbols:
            names.update(symbol.alias or symbol.name for symbol in entry.symbols if symbol.name != "*")
        else:
            names.add(entry.alias or entry.module.split(".")[-1])
    return names

def find_unbound_names(code: str, provided: set[str] | list[str] | tuple[str, ...] = ()) -> list[str]:
    """Return loaded names in Python code that are not defined, imported, or built in."""
    try: tree = ast.parse(code)
    except SyntaxError: return []
    if any(isinstance(node, ast.ImportFrom) and any(alias.name == "*" for alias in node.names) for node in ast.walk(tree)):
        return []
    bound = set(dir(builtins)) | set(provided)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names: bound.add(alias.asname or alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom):
            for alias in node.names:
                if alias.name != "*": bound.add(alias.asname or alias.name)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)): bound.add(node.name)
        elif isinstance(node, ast.arg): bound.add(node.arg)
        elif isinstance(node, ast.Name) and isinstance(node.ctx, (ast.Store, ast.Del)): bound.add(node.id)
        elif isinstance(node, ast.ExceptHandler) and node.name: bound.add(node.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)): bound.update(node.names)
        elif isinstance(node, ast.MatchAs) and node.name: bound.add(node.name)
    loads = {node.id for node in ast.walk(tree) if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load)}
    return sorted(loads - bound)

def check_missing_imports(code: str, imports: list[ImportEntry] | None = None) -> list[str]:
    """Return names used by code that the supplied or inline imports do not bind."""
    entries = imports if imports is not None else parse_python_imports(code)[0]
    return find_unbound_names(code, _bound_names(entries))

def _validate_import(entry: ImportEntry) -> list[Diagnostic]:
    out: list[Diagnostic] = []; line = entry.line
    if not entry.module or len(entry.module) > 256 or not MODULE_RE.match(entry.module):
        out.append(Diagnostic("E_MODULE", "error", f"Invalid module name: {entry.module!r}", line))
    if entry.source not in SOURCES: out.append(Diagnostic("E_SOURCE", "error", f"Invalid import source: {entry.source}", line))
    if entry.style not in STYLES: out.append(Diagnostic("E_STYLE", "error", f"Invalid import style: {entry.style}", line))
    if entry.alias and not ALIAS_RE.match(entry.alias): out.append(Diagnostic("E_ALIAS", "error", f"Invalid module alias: {entry.alias}", line))
    if entry.version and not VERSION_RE.match(entry.version): out.append(Diagnostic("E_VERSION", "error", f"Invalid version constraint: {entry.version}", line))
    if len(entry.description) > 256: out.append(Diagnostic("E_DESCRIPTION", "error", "Import description exceeds 256 characters", line))
    for symbol in entry.symbols:
        if symbol.name == "*": out.append(Diagnostic("E_WILDCARD", "error", f"Wildcard import is forbidden: {entry.statement()}", line))
        if symbol.alias and not ALIAS_RE.match(symbol.alias): out.append(Diagnostic("E_ALIAS", "error", f"Invalid symbol alias: {symbol.alias}", line))
        if symbol.kind and symbol.kind not in SYMBOL_KINDS: out.append(Diagnostic("E_SYMBOL_KIND", "error", f"Invalid symbol kind: {symbol.kind}", line))
    return out

def validate_imports_list(entries: list[ImportEntry]) -> list[Diagnostic]:
    """Validate import records, duplicates, wildcards, and source ordering."""
    diagnostics: list[Diagnostic] = []
    for entry in entries: diagnostics.extend(_validate_import(entry))
    seen: set[tuple[object, ...]] = set(); bindings: dict[tuple[str, str], int] = {}
    previous_rank = -1
    for entry in entries:
        key = _entry_key(entry)
        if key in seen: diagnostics.append(Diagnostic("E_DUPLICATE", "error", f"Duplicate import: {entry.statement()}", entry.line))
        seen.add(key)
        bindings_here = [(entry.module, symbol.name) for symbol in entry.symbols if symbol.name != "*"] if entry.symbols else [(entry.module, entry.alias or entry.module.split(".")[0])]
        for binding in bindings_here:
            if binding in bindings and bindings[binding] != entry.line:
                diagnostics.append(Diagnostic("E_DUPLICATE", "error", f"Duplicate imported symbol: {binding[0]}:{binding[1]}", entry.line))
            bindings[binding] = entry.line
        rank = SOURCE_ORDER.get(entry.source, 9)
        if rank < previous_rank:
            diagnostics.append(Diagnostic("W_ORDER", "warning", f"Import {entry.module} is out of source order", entry.line))
        previous_rank = max(previous_rank, rank)
    return diagnostics

def validate_imports(code: str) -> list[Diagnostic]:
    """Validate Python import source text for syntax, duplicates, wildcards, and order."""
    entries, diagnostics = parse_python_imports(code)
    diagnostics = list(diagnostics)
    if not diagnostics:
        diagnostics.extend(validate_imports_list(entries))
    return diagnostics

def normalize_imports(entries: list[ImportEntry]) -> list[ImportEntry]:
    """Merge compatible entries, sort by source group and module, and deduplicate."""
    merged: dict[tuple[object, ...], ImportEntry] = {}
    for entry in entries:
        key = (entry.module, entry.source, entry.style, entry.condition, entry.optional, entry.alias, entry.version, entry.description)
        symbols = tuple(sorted((s for s in entry.symbols if s.name != "*"), key=lambda s: (s.name, s.alias, s.kind)))
        clean = replace(entry, module=entry.module.strip(), symbols=symbols, alias=entry.alias.strip(), version=entry.version.strip(), description=" ".join(entry.description.split()))
        if key in merged:
            existing = merged[key]; combined = list(existing.symbols)
            combined += [symbol for symbol in clean.symbols if symbol not in combined]
            merged[key] = replace(existing, symbols=tuple(sorted(combined, key=lambda s: (s.name, s.alias, s.kind))))
        else: merged[key] = clean
    return sorted(merged.values(), key=lambda e: (SOURCE_ORDER.get(e.source, 9), e.module.lower(), e.style, e.condition, 0 if e.optional else 1))

SOURCE_TITLES = {"stdlib": "Standard Library", "pypi": "Third-Party Packages", "npm": "Third-Party Packages", "local": "Local Modules", "mam-module": "MAM Modules", "system": "System Imports"}

def document_imports(imports: list[ImportEntry]) -> str:
    """Render a deterministic Markdown fragment grouped by import source."""
    entries = normalize_imports(imports); lines = ["# Required Imports", ""]
    if not entries: return "\n".join(lines + ["_No imports declared._", ""])
    grouped: dict[str, list[ImportEntry]] = {}
    for entry in entries: grouped.setdefault(SOURCE_TITLES.get(entry.source, entry.source), []).append(entry)
    for title in ("Standard Library", "Third-Party Packages", "Local Modules", "MAM Modules", "System Imports"):
        if title not in grouped: continue
        lines.extend([f"## {title}", ""])
        for entry in grouped[title]:
            notes = [note for note in ("optional" if entry.optional else "", f"when {entry.condition}" if entry.condition else "", f"version {entry.version}" if entry.version else "") if note]
            suffix = f" ({'; '.join(notes)})" if notes else ""
            desc = f" - {entry.description}" if entry.description else ""
            lines.append(f"- `{entry.statement()}`{suffix}{desc}")
        lines.append("")
    return "\n".join(lines)

def _extract_section(content: str) -> list[tuple[int, str]]:
    collected: list[tuple[int, str]] = []; inside = False
    for lineno, line in enumerate(content.splitlines(), start=1):
        if ANY_H2.match(line):
            if inside: break
            inside = bool(SECTION_HEADING.match(line))
        elif inside: collected.append((lineno, line))
    return collected

def _parse_bullet_import(line: str, lineno: int) -> tuple[list[ImportEntry], list[Diagnostic]]:
    bullet = BULLET.match(line)
    if not bullet: return [], []
    body = bullet.group("body").strip(); description = ""
    if "  #" in body:
        body, description = body.split("  #", 1); description = description.strip(); body = body.strip()
    code = body.strip("`").strip()
    if not code.startswith(("import ", "from ")):
        return [], [Diagnostic("E_FORMAT", "error", "Import bullet must contain an import or from statement", lineno)]
    entries, diagnostics = parse_python_imports(code, lineno, description)
    return entries, diagnostics

def _parse_section(lines: list[tuple[int, str]]) -> tuple[list[ImportEntry], list[Diagnostic]]:
    entries: list[ImportEntry] = []; diagnostics: list[Diagnostic] = []
    index, fence_lang, fence_start, fence_lines = 0, None, 0, []
    while index < len(lines):
        lineno, line = lines[index]; stripped = line.strip()
        if fence_lang is not None:
            if stripped.startswith("```"):
                block_entries, block_diags = parse_import_block(fence_lang, "\n".join(fence_lines), fence_start)
                entries.extend(block_entries); diagnostics.extend(block_diags); fence_lang = None
            else: fence_lines.append(line)
            index += 1; continue
        if stripped.startswith("```"):
            opening = FENCE_OPEN.match(line); fence_lang, fence_start, fence_lines = (opening.group("lang") if opening else ""), lineno, []
        elif stripped.startswith("|") and index + 1 < len(lines) and TABLE_SEPARATOR.match(lines[index + 1][1]):
            headers, rows, index = _split_cells(line), [], index + 2
            while index < len(lines) and lines[index][1].strip().startswith("|"):
                rows.append((lines[index][0], _split_cells(lines[index][1]))); index += 1
            table_entries, table_diags = parse_import_table(headers, rows)
            entries.extend(table_entries); diagnostics.extend(table_diags); continue
        elif stripped.startswith(("- ", "* ", "+ ")):
            bullet_entries, bullet_diags = _parse_bullet_import(line, lineno)
            entries.extend(bullet_entries); diagnostics.extend(bullet_diags)
        index += 1
    return entries, diagnostics

def extract_imports(content: str) -> list[ImportEntry]:
    """Extract import declarations from the Imports section of a module."""
    return _parse_section(_extract_section(content))[0]

def analyze_imports(content: str, code: str | None = None) -> ImportReport:
    """Extract, validate, and optionally check imports against module code."""
    if SECTION_HEADING.search(content) is None:
        return ImportReport((), (Diagnostic("E_MISSING_SECTION", "error", "Module has no Imports section"),))
    entries, parse_diagnostics = _parse_section(_extract_section(content))
    diagnostics = list(parse_diagnostics)
    if not entries: diagnostics.append(Diagnostic("E_EMPTY", "error", "Imports section declares no entries"))
    diagnostics.extend(validate_imports_list(entries))
    missing = check_missing_imports(code, entries) if code is not None else []
    if code is not None:
        diagnostics.extend(Diagnostic("E_MISSING_IMPORT", "error", f"Name is used but not imported: {name}") for name in missing)
    return ImportReport(tuple(entries), tuple(diagnostics), tuple(missing))
```

## Tests

### Input

```yaml
content: |
  ## Imports

  - import os
  - import sys
  - from typing import Optional
```

### Expected

```yaml
valid: true
errors: []
missing: []
```

```python
def test_source_classification_and_parsing():
    assert classify_source("os") == "stdlib" and classify_source("requests") == "pypi"
    assert classify_source(".utils") == "local" and classify_source("mam.core") == "mam-module"
    entries, diags = parse_python_imports("import os\nimport numpy as np\nfrom typing import Optional, Dict")
    assert diags == [] and [entry.module for entry in entries] == ["os", "numpy", "typing"]
    assert entries[1].alias == "np" and entries[2].symbols == (ImportSymbol("Optional"), ImportSymbol("Dict"))
    assert entries[2].source == "stdlib"
def test_conditional_optional_lazy_and_metadata():
    code = ("import sys\n\nif sys.platform == 'win32':\n    import winreg\n\n"
            "try:\n    import redis\nexcept ImportError:\n    redis = None\n\n"
            "from typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    from .models import User\n\n"
            "def load():\n    import json\n    return json\n\n"
            "# @mam:install=requests>=2.28.0\nimport requests\n")
    entries, diags = parse_python_imports(code)
    assert diags == [] and len(entries) == 7
    assert entries[1].module == "winreg" and "win32" in entries[1].condition
    assert entries[2].optional and entries[2].source == "pypi"
    assert entries[4].style == "type-only" and entries[4].source == "local"
    assert entries[5].module == "json" and entries[5].style == "lazy" and entries[6].version == ">=2.28.0"
    meta_entries, _ = parse_python_imports("# @mam:optional=redis\n# @mam:platform=linux\nimport redis")
    assert meta_entries[0].optional and "linux" in meta_entries[0].condition
def test_extract_bullets_tables_and_js():
    content = ("## Imports\n\n- import os\n- from typing import Optional\n\n"
               "| Module | Symbol | Alias | Source | Condition |\n|--------|--------|-------|--------|-----------|\n"
               "| requests | Session | s | pypi | yes |\n\n"
               "```javascript\nimport { useState } from 'react';\nconst fs = require('fs');\n```\n")
    entries = extract_imports(content)
    assert [entry.module for entry in entries] == ["os", "typing", "requests", "react", "fs"]
    assert entries[2].symbols[0] == ImportSymbol("Session", "s") and entries[2].source == "pypi"
    assert entries[3].source == "npm" and entries[3].symbols[0].name == "useState"
def test_validation_duplicates_wildcards_and_order():
    code = "import os\nimport os\nfrom sys import *\n"
    assert validate_import_syntax(code)
    assert check_duplicate_imports("import os\nimport os") == ["import os"]
    assert check_wildcard_imports("from sys import *") == ["from sys import *"]
    assert {"E_DUPLICATE", "E_WILDCARD"} <= {item.code for item in validate_imports(code)}
    assert any(item.code == "W_ORDER" for item in validate_imports("import requests\nimport os\n"))
    assert check_missing_imports("def f():\n    return json.dumps({})\n") == ["json"]
    assert check_missing_imports("import json\ndef f():\n    return json.dumps({})\n") == []
def test_normalize_document_and_analysis():
    content = ("## Imports\n\n```python\nimport os\nimport requests\nfrom typing import Optional\n"
               "from typing import Dict\n```\n")
    report = analyze_imports(content, "import os\nimport requests\nfrom typing import Dict, Optional\ndef f(): return Optional[Dict]\n")
    assert report.valid and report.missing == ()
    normalized = normalize_imports(list(report.imports))
    assert [entry.module for entry in normalized] == ["os", "typing", "requests"]
    assert [symbol.name for symbol in normalized[1].symbols] == ["Dict", "Optional"]
    docs = document_imports(normalized)
    assert "## Standard Library" in docs and "## Third-Party Packages" in docs and "from typing import Dict, Optional" in docs
    missing_report = analyze_imports("## Imports\n\n- import os\n", "print(json.dumps({}))")
    assert not missing_report.valid and missing_report.missing == ("json",)
    assert not analyze_imports("# Module\n\n## Purpose\n\nText.\n").valid
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} imports tests passed")
```

## Examples

### Standard library, third-party, and local imports

```text
import os
import json
from typing import Dict, Any
import requests
from pydantic import BaseModel
from . import config
from .utils import validate_response
```

### Conditional, optional, and metadata directives

```text
import sys
if sys.platform == "win32":
    import winreg
try:
    import redis
    REDIS_AVAILABLE = True
except ImportError:
    REDIS_AVAILABLE = False
# @mam:install=requests>=2.28.0
import requests
```

### Structured table form

```markdown
## Imports

| Module | Symbol | Alias | Source | Condition |
|--------|--------|-------|--------|-----------|
| os |  |  | stdlib |  |
| numpy |  | np | pypi |  |
| ./utils | helper_func |  | local |  |
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse fenced Python import blocks and classify sources | test_source_classification_and_parsing | Required |
| Standard | Detect duplicates, wildcards, bad order, and missing names | test_validation_duplicates_wildcards_and_order | Required |
| Strict | Parse conditionals, optional handlers, lazy, and metadata | test_conditional_optional_lazy_and_metadata | Required |
| Extended | Support bullets, tables, JavaScript imports, merge, and docs | test_extract_bullets_tables_and_js | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Syntax error | Malformed import statement in a fenced block | `E_SYNTAX` diagnostic | Correct the Python syntax and keep one statement per line |
| Wildcard import | `from module import *` appears | `E_WILDCARD` diagnostic | Replace with explicit symbol names |
| Duplicate binding | Same module or symbol imported twice | `E_DUPLICATE` diagnostic | Remove the redundant import or merge symbols |
| Out-of-order group | Third-party import precedes a standard library import | `W_ORDER` warning | Move standard library imports to the first group |
| Missing import | Code loads a name not bound by imports or builtins | `E_MISSING_IMPORT` diagnostic | Add the import to the section and code block |
| Invalid metadata | Unsupported source, style, alias, or version syntax | `E_SOURCE`, `E_STYLE`, `E_ALIAS`, or `E_VERSION` | Use schema enums and valid version operators |
| Missing section | Module lacks an `## Imports` heading | `E_MISSING_SECTION` diagnostic | Add the section or omit it for dependency-free modules |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Python block | `import os` / `from typing import Optional` | Fenced block inside the Imports section |
| Bullet entry | `- import os` | Single import statement per bullet |
| Table columns | Module, Symbol, Alias, Source, Condition | Module is required |
| Sources | stdlib, pypi, npm, local, mam-module, system | Inferred for Python when omitted |
| Styles | absolute, relative, dynamic, lazy, type-only | Inferred from context |
| Metadata | `# @mam:install=requests>=2.28.0` | Supports install, optional, platform, condition, version, source |
| Key diagnostics | E_SYNTAX, E_DUPLICATE, E_WILDCARD, E_MISSING_IMPORT | Stable codes with source line numbers |

## Related Modules

- [Exports](./exports.mam): Public symbols provided by this module.
- [Dependencies](./dependencies.mam): Package-level requirements behind imports.
- [Python](./python.mam): Code block semantics where imports are used.
- [Capabilities](./capabilities.mam): Runtime prerequisites for imported packages.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Imports Section Reference](./imports.md): Detailed syntax, examples, and FAQ.
- [Imports JSON Schema](../schema/sections/imports.schema.json): Structured section schema.
- [PEP 8 Imports](https://peps.python.org/pep-0008/#imports): Standard import ordering guidance.
