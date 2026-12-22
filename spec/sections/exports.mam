---
# MAM Metadata
id: section-exports
name: Exports Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Exports section of the MAM source format. The section defines
  the public interface of a module and declares what consumers can import and
  use.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - exports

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

# Exports Section

## Purpose

Defines the Exports section of the MAM specification. A module declares its public API surface here: classes,
functions, constants, type aliases, interfaces, enums, variables, modules, and exceptions. The section separates
supported surface area from private implementation and gives documentation tooling, static analysis, and editors
stable declarations.

The parser accepts grouped bullet entries such as `- \`verify_token(token: str) -> bool\` - Verify token`, group
headings such as `### Classes`, structured tables with Name, Type, Visibility, Signature, and Description
columns, and fenced Python source blocks. The reference implementation validates names, signatures, type
expressions, metadata, and duplicates, then normalizes records and renders deterministic API documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Exports section |
| exports | list | No | Parsed ExportEntry records or raw export lines checked directly |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| exports | tuple | Parsed ExportEntry records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when the report contains no error-severity diagnostic |
| markdown | string | Deterministic API documentation fragment rendered by the documenter |

## Capabilities

### validate

Checks kind-specific naming conventions, rejects private symbols, validates signatures and type expressions,
and enforces visibility, category, semantic-version `since` markers, description limits, example limits,
duplicate declarations, class/constructor pairs, replacement references, and deprecation hints.

### extract

Extracts the Exports section and parses canonical and legacy bullet entries, metadata such as `(deprecated)`,
group headings that imply kinds, structured tables, and fenced Python source blocks using the standard AST
for functions, classes, public methods, assignments, annotations, type aliases, and docstrings.

### document

Normalizes entries by trimming text, collapsing whitespace, canonicalizing kinds and flags, deduplicating
stable-first, then renders grouped Markdown sections for each export kind with signatures and annotations.

## Rules

- Export only the public API; never export internal implementation symbols.
- Use backticked symbols in bullet entries: `- \`name\` - Description`.
- Give every export a clear description after the ` - ` separator.
- Use PascalCase for classes, interfaces, enums, and types; snake_case for functions, methods, variables, and
  modules; UPPER_SNAKE_CASE for constants. Prefix methods with their PascalCase class name.
- List each export at most once, allowing one constructor entry beside its class.
- Use visibility values public, restricted, or experimental and categories api, utility, config, model, schema,
  helper, factory, or decorator.
- Use semantic versions for `since` markers such as `1.4.0`, mark retired entries deprecated, and document a
  replacement when present.
- Supply at most three usage examples per export entry.
- Use tables with Name, Type, Visibility, Signature, and Description columns; Name and Type are required.
- Use fenced Python source blocks with docstrings so extracted exports carry descriptions.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Exports Section]
    B --> C[Parse Groups Lists Tables and Code Blocks]
    C --> D[Build ExportEntry Records]
    D --> E[Validate Names Signatures Metadata and Duplicates]
    E --> F{Errors Found}
    F -->|Yes| G[Emit Diagnostics]
    F -->|No| H[Normalize and Deduplicate]
    G --> H
    H --> I[Render API Documentation]
```

## Python

The reference implementation uses two contiguous standard-library blocks.

```python
"""Exports section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import ast, re
from dataclasses import dataclass, replace

SECTION_HEADING = re.compile(r"^##\s+Exports\s*$", re.I | re.M)
ANY_H2 = re.compile(r"^##\s+")
GROUP_HEADING = re.compile(r"^#{1,6}\s+(.+?)\s*$")
BULLET = re.compile(r"^(?P<indent>\s*)[-*+]\s+(?P<body>.+?)\s*$")
FENCE_OPEN = re.compile(r"^\s*```(?P<lang>[A-Za-z0-9_+-]*)\s*$")
BACKTICK_ENTRY = re.compile(r"^`(?P<code>[^`]+)`\s*(?:\((?P<meta>[^)]*)\))?\s*(?:(?:--?|—|–)\s*(?P<desc>.*))?$")
DOTTED_RE = re.compile(r"^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$")
SNAKE_RE = re.compile(r"^[a-z][a-z0-9_]*$")
PASCAL_RE = re.compile(r"^[A-Z][A-Za-z0-9]*$")
CONST_RE = re.compile(r"^[A-Z][A-Z0-9_]*$")
SEMVER_RE = re.compile(r"^\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?(?:\+[A-Za-z0-9.]+)?$")
TABLE_SEPARATOR = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$")
KINDS = ("function", "class", "constant", "type", "interface", "enum", "variable", "module", "default")
VISIBILITIES = ("public", "restricted", "experimental")
CATEGORIES = ("api", "utility", "config", "model", "schema", "helper", "factory", "decorator")
GROUP_KIND = {word: kind for kind, words in {
    "class": ("class", "classes", "exception", "exceptions"), "function": ("function", "functions", "method", "methods"),
    "constant": ("constant", "constants"), "type": ("type", "types", "alias", "aliases"),
    "interface": ("interface", "interfaces"), "enum": ("enum", "enums"), "variable": ("variable", "variables"),
    "module": ("module", "modules"), "default": ("default",)}.items() for word in words}
KIND_LABELS = {"class": "Classes", "function": "Functions", "constant": "Constants", "type": "Types",
               "interface": "Interfaces", "enum": "Enums", "variable": "Variables", "module": "Modules", "default": "Other"}
DESCRIPTION_LIMIT = 512

@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str; severity: str; message: str; line: int = 0

@dataclass(frozen=True)
class ExportEntry:
    """A parsed public API declaration with schema-aligned metadata."""
    name: str; kind: str = "function"; signature: str = ""; description: str = ""
    visibility: str = "public"; category: str = ""; deprecated: bool = False; since: str = ""
    replaces: str = ""; examples: tuple[str, ...] = (); group: str = ""
    assignment: bool = False; details: tuple[str, ...] = (); line: int = 0

@dataclass(frozen=True)
class ExportReport:
    """Aggregate result for an Exports section analysis."""
    exports: tuple[ExportEntry, ...]; diagnostics: tuple[Diagnostic, ...]
    @property
    def valid(self) -> bool: return not any(d.severity == "error" for d in self.diagnostics)

def _split_top_level(text: str, separator: str = ",") -> list[str]:
    """Split on a separator while ignoring quoted and bracketed regions."""
    parts, current, depth, quote, i = [], "", 0, "", 0
    while i < len(text):
        c = text[i]
        if c == "\\" and quote: current += text[i:i + 2]; i += 2; continue
        if quote: quote = "" if c == quote else quote
        elif c in "\"'": quote = c
        elif c in "([{": depth += 1
        elif c in ")]}": depth = max(0, depth - 1)
        elif c == separator and depth == 0: parts.append(current); current = ""; i += 1; continue
        current += c; i += 1
    return parts + [current]

def _strip_top_level(text: str, separator: str) -> tuple[str, str]:
    parts = _split_top_level(text, separator)
    return (parts[0], separator.join(parts[1:])) if len(parts) > 1 else (text, "")

def _balanced(text: str) -> bool:
    pairs, stack, quote, i = {")": "(", "]": "[", "}": "{"}, [], "", 0
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\": i += 2; continue
            if c == quote: quote = ""
        elif c in "\"'": quote = c
        elif c in "([{": stack.append(c)
        elif c in ")]}" and (not stack or stack.pop() != pairs[c]): return False
        i += 1
    return not stack and not quote

def validate_type_annotation(annotation: str) -> bool:
    """Return True when a type expression is syntactically well formed."""
    text = annotation.strip().lstrip("=").strip()
    left, right = _strip_top_level(text, "=")
    if right: text = left.strip()
    if not text or not _balanced(text) or not re.fullmatch(r'[A-Za-z0-9_\s.,\[\]()|*?~<>"\'-]+', text): return False
    cleaned = re.sub(r'"[^"]*"|\'[^\']*\'', "S", text)
    bad = r'(\[|\()\s*([,\]\)])|,\s*([,\]\)])|\w\s+\w|\|\s*([,\]\)|]|$)|^\s*[,\|]|[,\|]\s*$'
    return not re.search(bad, cleaned)

def _valid_default(default: str) -> bool:
    return bool(default.strip() and _balanced(default) and re.fullmatch(r"[A-Za-z_][\w.]*|\d+(?:\.\d+)?|'[^']*'|\"[^\"]*\"|\[\]|\{\}|\(\)", default.strip()))

def validate_signature(signature: str) -> bool:
    """Return True when a callable signature, constructor, or base list is valid."""
    text = signature.strip()
    if not text.startswith("(") or not _balanced(text): return False
    depth, close = 0, -1
    for i, c in enumerate(text):
        if c == "(": depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0: close = i; break
    if close < 0: return False
    inner, rest = text[1:close].strip(), text[close + 1:].strip()
    if rest: return rest.startswith("->") and validate_type_annotation(rest[2:].strip())
    for part in _split_top_level(inner):
        head, default = _strip_top_level(part.strip(), "=")
        match = re.match(r"^\*{0,2}(?P<name>[A-Za-z_]\w*)\s*(?::\s*(?P<type>.+))?$", head.strip())
        if not part.strip() or (default and not _valid_default(default)) or not match: return False
        if match.group("type") and not validate_type_annotation(match.group("type").strip()): return False
    return True

def validate_export_name(name: str, export_type: str = "function") -> bool:
    """Return True when a public export name follows its kind conventions."""
    if not name or name.startswith("_") or not DOTTED_RE.match(name): return False
    kind = {"method": "function", "constructor": "function"}.get(export_type.lower().strip(), export_type.lower().strip())
    if kind in ("function", "variable", "module"):
        parts = name.split(".")
        return (kind != "function" or len(parts) == 1 or all(PASCAL_RE.match(p) for p in parts[:-1])) and bool(SNAKE_RE.match(parts[-1]))
    if kind in ("class", "interface", "enum", "type"): return bool(PASCAL_RE.match(name))
    if kind == "constant": return bool(CONST_RE.match(name))
    return bool(re.fullmatch(r"[A-Za-z_]\w*", name)) if kind == "default" else False

def _parse_metadata(text: str) -> dict[str, object]:
    data: dict[str, object] = {}
    for token in (t.strip() for t in text.split(",") if t.strip()):
        low = token.lower()
        if low in KINDS: data["kind"] = low
        elif low in VISIBILITIES: data["visibility"] = low
        elif low in CATEGORIES: data["category"] = low
        elif low == "deprecated": data["deprecated"] = True
        elif "=" in token:
            key, _, value = token.partition("="); key, value = key.strip().lower(), value.strip().strip("`")
            if key in ("since", "category", "visibility", "kind", "replaces"): data[key] = value.lower() if key in ("category", "visibility", "kind") else value
    return data

def _description_metadata(description: str) -> dict[str, object]:
    data: dict[str, object] = {}; text = description.strip()
    while text.endswith(")"):
        start = text.rfind("(")
        if start < 0: break
        inner = text[start + 1:-1]
        if not re.search(r"\b(deprecated|platform|since|category|replaces|experimental|restricted)\b", inner, re.I): break
        data.update(_parse_metadata(inner)); text = text[:start].rstrip()
    return data

def parse_entry_code(code: str, group_kind: str = "", description: str = "") -> tuple[str, str, str, bool]:
    """Split an export code fragment into name, kind, signature, and assignment flag."""
    group_kind = GROUP_KIND.get(group_kind.strip().lower(), group_kind.strip().lower() if group_kind.strip().lower() in KINDS else "")
    raw = code.strip().strip("`")
    left, right = _strip_top_level(raw, "=")
    if right and DOTTED_RE.match(left.strip()):
        name, signature = left.strip(), right.strip()
        kind = group_kind or ("constant" if CONST_RE.match(name) else "type" if name[:1].isupper() else "variable")
        return name, kind, signature, True
    match = re.match(r"^(?P<name>[A-Za-z_][A-Za-z0-9_.]*)\s*(?P<sig>\(.*)$", raw)
    if match:
        name, signature = match.group("name"), match.group("sig").strip()
        inner = signature[1:signature.rfind(")")].strip() if signature.endswith(")") else ""
        is_base = bool(signature.endswith(")") and PASCAL_RE.match(inner or "") and ":" not in inner and "," not in inner)
        kind = "class" if group_kind in ("class", "interface") or (PASCAL_RE.match(name) and is_base) else (group_kind or "function")
        return name, kind, signature, False
    name, kind = raw, group_kind or ""
    if DOTTED_RE.match(raw) and not kind:
        kind = "constant" if CONST_RE.match(raw) else "enum" if PASCAL_RE.match(raw) and "enum" in description.lower() else "class" if PASCAL_RE.match(raw) else "function" if SNAKE_RE.match(raw) else "default"
    return name, kind or "default", "", False

def parse_export_line(line: str, group_kind: str = "", group_label: str = "", line_no: int = 0) -> tuple[ExportEntry | None, list[Diagnostic]]:
    """Parse one bullet line into an ExportEntry plus format diagnostics."""
    diagnostics: list[Diagnostic] = []; bullet = BULLET.match(line)
    if not bullet: return None, diagnostics
    body = bullet.group("body").strip(); backticked = BACKTICK_ENTRY.match(body)
    if backticked:
        code, meta_text, description = backticked.group("code").strip(), backticked.group("meta") or "", (backticked.group("desc") or "").strip()
    else:
        meta_text = ""
        diagnostics.append(Diagnostic("E_FORMAT", "error", "Export entry must wrap the symbol in backticks", line_no))
        code, description = (body.split(" - ", 1) + [""])[:2] if " - " in body else (body.strip("`"), "")
        code = re.sub(r"\s*\([^)]*\)\s*$", "", code.strip().strip("`")).strip()
    merged = {**_description_metadata(description), **_parse_metadata(meta_text)}
    name, kind, signature, assignment = parse_entry_code(code, str(merged.get("kind") or group_kind), description)
    return ExportEntry(name=name, kind=kind, signature=signature, description=description.strip(),
                       visibility=str(merged.get("visibility", "public")), category=str(merged.get("category", "")),
                       deprecated=bool(merged.get("deprecated", False)), since=str(merged.get("since", "")),
                       replaces=str(merged.get("replaces", "")), group=group_label, assignment=assignment,
                       line=line_no), diagnostics
```

```python
def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]

def parse_export_table(headers: list[str], rows: list[tuple[int, list[str]]]) -> tuple[list[ExportEntry], list[Diagnostic]]:
    """Parse a structured exports table into records."""
    index = {name.strip().lower(): pos for pos, name in enumerate(headers)}
    aliases = {"exception": "class", "exceptions": "class", "struct": "class", "method": "function", "constructor": "function", "func": "function", "alias": "type", "typedef": "type"}
    if not any(k in index for k in ("name", "export", "symbol")) or not any(k in index for k in ("type", "kind")):
        return [], [Diagnostic("E_TABLE", "error", "Exports table requires Name and Type columns", 0)]
    entries: list[ExportEntry] = []; diagnostics: list[Diagnostic] = []
    for line_no, cells in rows:
        if len(cells) != len(headers) or not any(cells):
            diagnostics.append(Diagnostic("E_TABLE_ROW", "error", "Exports table row column count mismatch", line_no)); continue
        cell = lambda *keys, default="": next((cells[index[k]].strip() for k in keys if k in index and index[k] < len(cells)), default)
        kind = cell("type", "kind").strip("`").lower(); kind = aliases.get(kind, kind if kind in KINDS else "default")
        signature = cell("signature")
        assignment = bool(signature) and kind in ("type", "variable") and not signature.startswith("(")
        if kind == "constant" and signature.startswith("="): signature, assignment = signature.lstrip("= ").strip(), True
        entries.append(ExportEntry(name=cell("name", "export", "symbol").strip("`"), kind=kind, signature=signature,
            description=cell("description"), visibility=cell("visibility", default="public").lower() or "public",
            category=cell("category").lower(), since=cell("since"), assignment=assignment,
            deprecated=cell("deprecated").lower() in ("true", "yes", "1", "deprecated"), line=line_no))
    return entries, diagnostics

def _format_arguments(args: ast.arguments, drop_first: bool = False) -> str:
    positional = list(getattr(args, "posonlyargs", [])) + list(args.args)
    defaults = [None] * (len(positional) - len(args.defaults)) + list(args.defaults)
    def render(arg: ast.arg, default: ast.expr | None) -> str:
        return arg.arg + (f": {ast.unparse(arg.annotation)}" if arg.annotation else "") + (f" = {ast.unparse(default)}" if default is not None else "")
    out = [render(arg, default) for arg, default in zip(positional, defaults)]
    if drop_first and out and out[0].split(":", 1)[0].strip() in ("self", "cls"): out = out[1:]
    out += (["*" + render(args.vararg, None)] if args.vararg else []) + [render(arg, default) for arg, default in zip(args.kwonlyargs, args.kw_defaults)]
    if args.kwarg: out.append("**" + render(args.kwarg, None))
    return "(" + ", ".join(out) + ")"

def _doc_line(node: ast.AST) -> str:
    doc = (ast.get_docstring(node) or "").strip()
    return doc.splitlines()[0].strip() if doc else ""

def _parse_python_code(code: str, start_line: int = 0) -> tuple[list[ExportEntry], list[Diagnostic]]:
    """Extract public declarations from a Python source block using the AST."""
    try: tree = ast.parse(code)
    except SyntaxError as error:
        return [], [Diagnostic("E_CODE_SYNTAX", "error", f"Python export block is invalid: {error.msg}", start_line + (error.lineno or 1))]
    entries: list[ExportEntry] = []
    def add(name: str, kind: str, signature: str = "", description: str = "", assignment: bool = False, line: int = 0, group: str = "") -> None:
        entries.append(ExportEntry(name=name, kind=kind, signature=signature, description=description, assignment=assignment, line=line, group=group))
    def add_function(node: ast.FunctionDef | ast.AsyncFunctionDef, prefix: str = "", drop_self: bool = False) -> None:
        if not node.name.startswith("_"):
            suffix = f" -> {ast.unparse(node.returns)}" if node.returns else ""
            add(prefix + node.name, "function", _format_arguments(node.args, drop_self) + suffix, _doc_line(node), line=start_line + node.lineno, group=prefix.rstrip("."))
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)): add_function(node)
        elif isinstance(node, ast.ClassDef) and not node.name.startswith("_"):
            bases = [ast.unparse(base) for base in node.bases]
            add(node.name, "enum" if any(b.split(".")[-1].endswith("Enum") for b in bases) else "class",
                "(" + ", ".join(bases) + ")" if bases else "", _doc_line(node), line=start_line + node.lineno)
            for child in node.body:
                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)): add_function(child, node.name + ".", True)
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and not target.id.startswith("_"):
                    add(target.id, "constant" if CONST_RE.match(target.id) else "variable", ast.unparse(node.value), assignment=True, line=start_line + node.lineno)
        elif isinstance(node, (ast.AnnAssign, getattr(ast, "TypeAlias", ast.Pass))) and isinstance(getattr(node, "target", getattr(node, "name", None)), ast.Name):
            target = getattr(node, "target", getattr(node, "name", None)); value = getattr(node, "value", None); annotation = getattr(node, "annotation", None)
            if not target.id.startswith("_"):
                kind = "type" if type(node).__name__ == "TypeAlias" else "constant" if CONST_RE.match(target.id) else "variable"
                signature = ast.unparse(annotation if annotation is not None else value) + (f" = {ast.unparse(value)}" if annotation is not None and value is not None else "")
                add(target.id, kind, signature, assignment=kind == "type", line=start_line + node.lineno)
    return entries, []

def _parse_source_block(language: str, code: str, start_line: int = 0) -> tuple[list[ExportEntry], list[Diagnostic]]:
    """Extract exports from a fenced source block; Python uses the AST."""
    if language.strip().lower() in ("python", "py"):
        return _parse_python_code(code, start_line)
    return [], [Diagnostic("W_CODE_LANG", "warning", f"Unsupported export code language: {language or '(none)'}", start_line + 1)]

def _extract_section(content: str, heading: str = "Exports") -> list[tuple[int, str]]:
    pattern = re.compile(r"^##\s+" + re.escape(heading) + r"\s*$", re.I)
    collected, inside = [], False
    for lineno, line in enumerate(content.splitlines(), start=1):
        if ANY_H2.match(line):
            if inside: break
            inside = bool(pattern.match(line))
        elif inside: collected.append((lineno, line))
    return collected

def _parse_section(lines: list[tuple[int, str]]) -> tuple[list[ExportEntry], list[Diagnostic]]:
    entries: list[ExportEntry] = []; diagnostics: list[Diagnostic] = []
    group_kind, group_label, current_indent = "", "", 0
    index, fence_lang, fence_start, fence_lines = 0, None, 0, []
    while index < len(lines):
        lineno, line = lines[index]; stripped = line.strip()
        if fence_lang is not None:
            if stripped.startswith("```"):
                block_entries, block_diags = _parse_source_block(fence_lang, "\n".join(fence_lines), fence_start)
                entries.extend(block_entries); diagnostics.extend(block_diags); fence_lang = None
            else: fence_lines.append(line)
            index += 1; continue
        if stripped.startswith("```"):
            opening = FENCE_OPEN.match(line)
            fence_lang, fence_start, fence_lines = (opening.group("lang") if opening else ""), lineno, []
        elif stripped.startswith("|") and index + 1 < len(lines) and TABLE_SEPARATOR.match(lines[index + 1][1]):
            headers, rows, index = _split_cells(line), [], index + 2
            while index < len(lines) and lines[index][1].strip().startswith("|"):
                rows.append((lines[index][0], _split_cells(lines[index][1]))); index += 1
            table_entries, table_diags = parse_export_table(headers, rows)
            entries.extend(table_entries); diagnostics.extend(table_diags); continue
        elif stripped:
            heading, bullet = GROUP_HEADING.match(line), BULLET.match(line)
            if heading and not line.startswith("####"):
                title = heading.group(1).strip().strip(":")
                words = re.sub(r"[^a-z ]+", " ", title.lower()).split()
                group_label, group_kind = title, GROUP_KIND.get(words[0], "") if words else ""
                if title.lower().startswith("v") and len(title) > 1 and title[1].isdigit(): group_kind = ""
            elif bullet:
                indent = len(bullet.group("indent").expandtabs(4))
                if entries and indent > current_indent:
                    entries[-1] = replace(entries[-1], details=entries[-1].details + (bullet.group("body").strip(),))
                else:
                    entry, diags = parse_export_line(line, group_kind, group_label, lineno)
                    diagnostics.extend(diags)
                    if entry is not None: entries.append(entry)
                    current_indent = indent
        index += 1
    return entries, diagnostics

def extract_exports(content: str) -> list[ExportEntry]:
    """Extract public API declarations from the Exports section of a module."""
    return _parse_section(_extract_section(content))[0]

def _validate_entry(entry: ExportEntry) -> list[Diagnostic]:
    out, line = [], entry.line
    if not entry.name: return [Diagnostic("E_NAME", "error", "Export entry has no name", line)]
    if entry.name.startswith("_"): out.append(Diagnostic("E_PRIVATE", "error", f"Private symbol must not be exported: {entry.name}", line))
    elif not DOTTED_RE.match(entry.name): out.append(Diagnostic("E_NAME", "error", f"Invalid export name: {entry.name!r}", line))
    elif not validate_export_name(entry.name, entry.kind): out.append(Diagnostic("W_NAMING", "warning", f"{entry.name} does not follow {entry.kind} naming conventions", line))
    if entry.kind not in KINDS: out.append(Diagnostic("E_KIND", "error", f"Unknown export kind: {entry.kind}", line))
    if not entry.description.strip(): out.append(Diagnostic("E_DESCRIPTION", "error", f"Export {entry.name} is missing a description", line))
    elif len(entry.description) > DESCRIPTION_LIMIT: out.append(Diagnostic("E_DESCRIPTION_LENGTH", "error", f"Description for {entry.name} exceeds {DESCRIPTION_LIMIT} characters", line))
    if entry.signature:
        valid = validate_signature(entry.signature) if entry.kind == "function" or entry.signature.startswith("(") else validate_type_annotation(entry.signature)
        if not valid: out.append(Diagnostic("E_SIGNATURE", "error", f"Invalid signature or type for {entry.name}: {entry.signature}", line))
    if entry.visibility not in VISIBILITIES: out.append(Diagnostic("E_VISIBILITY", "error", f"Invalid visibility: {entry.visibility}", line))
    if entry.category and entry.category not in CATEGORIES: out.append(Diagnostic("E_CATEGORY", "error", f"Invalid export category: {entry.category}", line))
    if entry.since and not SEMVER_RE.match(entry.since): out.append(Diagnostic("E_SINCE", "error", f"Invalid since version for {entry.name}: {entry.since}", line))
    if entry.replaces and entry.replaces == entry.name: out.append(Diagnostic("E_REPLACES", "error", f"Export {entry.name} cannot replace itself", line))
    if entry.deprecated and not entry.replaces and "use " not in entry.description.lower(): out.append(Diagnostic("W_DEPRECATED", "warning", f"Deprecated export {entry.name} names no replacement", line))
    if len(entry.examples) > 3: out.append(Diagnostic("E_EXAMPLES", "error", f"Export {entry.name} has more than three examples", line))
    return out

def _coerce_entries(items: list[ExportEntry] | list[str]) -> list[ExportEntry]:
    entries: list[ExportEntry] = []
    for item in items:
        if isinstance(item, ExportEntry): entries.append(item)
        else:
            entry, _ = parse_export_line(str(item), "", "", 0)
            if entry is not None: entries.append(entry)
    return entries

def validate_exports(exports: list[ExportEntry] | list[str]) -> list[Diagnostic]:
    """Validate export records, conventions, metadata, and duplicates."""
    entries, diagnostics, seen = _coerce_entries(exports), [], {}
    for entry in entries: diagnostics.extend(_validate_entry(entry))
    for entry in entries:
        key, previous = entry.name.lower(), seen.get(entry.name.lower())
        if previous is not None:
            pair = (previous.kind, entry.kind)
            ctor = (pair == ("class", "function") and entry.signature.startswith("(")) or (pair == ("function", "class") and previous.signature.startswith("("))
            if not ctor: diagnostics.append(Diagnostic("E_DUPLICATE", "error", f"Duplicate export: {entry.name}", entry.line))
        else: seen[key] = entry
    return diagnostics

def normalize_exports(exports: list[ExportEntry] | list[str]) -> list[ExportEntry]:
    """Trim, canonicalize, and deduplicate export declarations in stable order."""
    result: list[ExportEntry] = []; seen: set[tuple[str, str]] = set()
    for entry in _coerce_entries(exports):
        canonical = replace(entry, name=entry.name.strip().strip("`"), kind=entry.kind.strip().lower(),
            description=re.sub(r"\s+", " ", entry.description).strip(),
            visibility=entry.visibility.strip().lower() or "public", category=entry.category.strip().lower(),
            since=entry.since.strip(), replaces=entry.replaces.strip().strip("`"), signature=entry.signature.strip(),
            group=entry.group.strip(), examples=tuple(i.strip() for i in entry.examples if i.strip()),
            details=tuple(i.strip() for i in entry.details if i.strip()))
        key = (canonical.name.lower(), canonical.kind)
        if key not in seen: seen.add(key); result.append(canonical)
    return result

def _render_signature(entry: ExportEntry) -> str:
    if not entry.signature: return entry.name
    if entry.assignment: return f"{entry.name} = {entry.signature}"
    if entry.kind in ("function", "class") and entry.signature.startswith("("): return f"{entry.name}{entry.signature}"
    if entry.kind == "type": return f"{entry.name} = {entry.signature}"
    return f"{entry.name}: {entry.signature}"

def document_exports(exports: list[ExportEntry] | list[str]) -> str:
    """Render a deterministic Markdown API reference grouped by export kind."""
    entries = normalize_exports(exports); lines = ["# Public API", ""]
    if not entries: return "\n".join(lines + ["_No exports declared._", ""])
    grouped: dict[str, list[ExportEntry]] = {}
    for entry in entries: grouped.setdefault(entry.kind, []).append(entry)
    for kind in [name for name in KINDS if name in grouped]:
        lines.extend([f"## {KIND_LABELS.get(kind, kind.title())}", ""])
        for entry in grouped[kind]:
            marks = [v for v in (entry.visibility if entry.visibility != "public" else "", "deprecated" if entry.deprecated else "", f"since {entry.since}" if entry.since else "", f"category: {entry.category}" if entry.category else "", f"replaces {entry.replaces}" if entry.replaces else "") if v]
            lines.append(f"- `{_render_signature(entry)}` - {entry.description}" + (f" _{'; '.join(marks)}_" if marks else ""))
            if entry.group: lines.append(f"  - Group: {entry.group}")
            lines += [f"  - {item}" for item in entry.details] + [f"  - Example: `{item}`" for item in entry.examples]
        lines.append("")
    return "\n".join(lines)

def analyze_exports(content: str) -> ExportReport:
    """Extract and validate the Exports section of a module."""
    if SECTION_HEADING.search(content) is None:
        return ExportReport((), (Diagnostic("E_MISSING_SECTION", "error", "Module has no Exports section"),))
    entries, parse_diagnostics = _parse_section(_extract_section(content))
    diagnostics = list(parse_diagnostics)
    if not entries: diagnostics.append(Diagnostic("E_EMPTY", "error", "Exports section declares no entries"))
    diagnostics.extend(validate_exports(entries))
    return ExportReport(tuple(entries), tuple(diagnostics))
```

## Tests

### Input

```yaml
content: |
  ## Exports

  ### Functions
  - `verify_token(token: str) -> bool` - Verify token validity
  - `hash_password(password: str) -> str` - Hash a password with salt
  - `DEFAULT_TIMEOUT` - Default timeout in seconds
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

```python
def test_names_and_type_expressions():
    pairs = [("TokenManager", "class"), ("verify_token", "function"), ("Client.get", "function"),
             ("DEFAULT_TIMEOUT", "constant"), ("UserDict", "type")]
    assert all(validate_export_name(n, k) for n, k in pairs)
    assert not validate_export_name("verifyToken", "function") and not validate_export_name("_internal", "function")
    types = ["Dict[str, Any]", "Callable[[Event], None]", "tuple[int, ...] | None", 'Literal["GET", "POST"]']
    assert all(validate_type_annotation(t) for t in types)
    assert not validate_type_annotation("Dict[str, ]") and not validate_type_annotation("int int")
    assert validate_signature("(token: str, secret: str = None) -> bool") and validate_signature("(base_url: str)")
    assert not validate_signature("(token: str -> bool")
def test_parse_entries_and_metadata():
    entry, diags = parse_export_line("- `UserID = str` - User identifier type", "Types", "Types", 3)
    assert diags == [] and entry.kind == "type" and entry.assignment and entry.signature == "str"
    alias, _ = parse_export_line("- `AuthenticationError(APIError)` - Authentication failure")
    assert alias.kind == "class" and alias.signature == "(APIError)"
    method, _ = parse_export_line("- `Client.get(path: str) -> dict` - GET request")
    assert method.name == "Client.get" and method.kind == "function"
    old, _ = parse_export_line("- `old_function` - Old helper (deprecated, use new_function)")
    assert old.deprecated and "use new_function" in old.description
    meta, _ = parse_export_line("- `stream` (function, experimental, since=2.1.0, category=api) - Stream data")
    assert (meta.visibility, meta.since, meta.category) == ("experimental", "2.1.0", "api")
    loose, loose_diags = parse_export_line("- verify(data) - Verify data")
    assert loose and loose_diags[0].code == "E_FORMAT"
def test_extract_groups_tables_and_code_blocks():
    content = ("## Exports\n\n### Classes\n- `Cache` - Cache facade\n"
               "- `Cache.get(key: str) -> Any` - Read a value\n\n### Constants\n- `DEFAULT_TTL` - Default expiry\n\n"
               "| Name | Type | Visibility | Signature | Description |\n|------|------|------------|-----------|-------------|\n"
               "| `load` | function | public | (path: str) -> dict | Load config |\n"
               "| `ConfigError` | class | public | (Error) | Configuration failure |\n\n"
               "```python\ndef parse(text: str) -> list[str]:\n    \"\"\"Split text into tokens.\"\"\"\n"
               "    return text.split()\nVERSION = \"2.0.0\"\n```\n")
    entries = extract_exports(content)
    assert [entry.name for entry in entries] == ["Cache", "Cache.get", "DEFAULT_TTL", "load", "ConfigError", "parse", "VERSION"]
    assert entries[3].signature == "(path: str) -> dict" and entries[5].description == "Split text into tokens."
    assert entries[5].signature == "(text: str) -> list[str]" and entries[6].signature == "'2.0.0'"
def test_validation_and_analysis():
    report = analyze_exports("## Exports\n\n### Functions\n- `run_job(data: dict) -> bool` - Run a job\n"
                             "- `run_job(data: dict) -> bool` - Run a job again\n- `_secret_helper` - Internal helper\n")
    assert {"E_DUPLICATE", "E_PRIVATE"} <= {item.code for item in report.diagnostics}
    entry = ExportEntry(name="fetch", kind="function", signature="(url: str", description="Fetch a URL", visibility="hidden", category="magic", since="v1")
    assert {"E_SIGNATURE", "E_VISIBILITY", "E_CATEGORY", "E_SINCE"} <= {item.code for item in validate_exports([entry])}
    missing = analyze_exports("# Module\n\n## Purpose\n\nText.\n")
    assert not missing.valid and missing.diagnostics[0].code == "E_MISSING_SECTION"
def test_normalize_document_and_valid_fixture():
    valid = ("## Exports\n\n### Classes\n- `Authenticator` - Authenticate callers\n\n"
             "### Functions\n- `verify_token(token: str) -> bool` - Verify token validity\n"
             "- `hash_password(password: str) -> str` - Hash a password with salt\n\n"
             "### Constants\n- `DEFAULT_TIMEOUT` - Default timeout in seconds\n")
    report = analyze_exports(valid)
    assert report.valid and report.diagnostics == ()
    normalized = normalize_exports(list(report.exports) + [report.exports[0]])
    assert [item.name for item in normalized] == ["Authenticator", "verify_token", "hash_password", "DEFAULT_TIMEOUT"]
    docs = document_exports(normalized)
    assert "## Classes" in docs and "## Functions" in docs and "verify_token(token: str) -> bool" in docs
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} exports tests passed")
```

## Examples

### Grouped authentication API

```markdown
## Exports

### Classes
- `Authenticator` - Main authentication class
- `TokenManager` - Token lifecycle manager

### Functions
- `verify_token(token: str, secret: str) -> bool` - Verify a token signature
- `generate_salt(length: int = 32) -> bytes` - Generate a random salt

### Types
- `Claims = Dict[str, Any]` - Decoded token claims
- `TokenExpiredError(AuthenticationError)` - Token has expired
```

### Structured table and deprecated entries

```markdown
## Exports

| Name | Type | Visibility | Signature | Description |
|------|------|------------|-----------|-------------|
| `process_data` | function | public | (DataFrame, dict) -> DataFrame | Main processing pipeline |
| `Config` | class | public |  | Module configuration class |
| `VERSION` | constant | public | str | Module version string |

- `old_function` - Old entry point (deprecated, use new_function)
- `WindowsClient` - Windows-specific client (platform=win32)
- `Client.get(path: str) -> dict` - Fetch a resource by path
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse backticked entries, group headings, and descriptions | test_parse_entries_and_metadata | Required |
| Standard | Reject private, malformed, duplicate, and unnamed exports | test_validation_and_analysis | Required |
| Strict | Validate signatures, type expressions, metadata, and naming | test_names_and_type_expressions | Required |
| Extended | Support tables, Python code blocks, normalization, and docs | test_extract_groups_tables_and_code_blocks | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Missing backticks | Entry written as `- verify(x) - Check` | `E_FORMAT` diagnostic | Wrap the symbol in backticks and keep a spaced dash before the description |
| Private export | Internal helper starts with underscore | `E_PRIVATE` diagnostic | Remove the entry or expose a public wrapper |
| Naming drift | Function uses camelCase or class uses snake_case | `W_NAMING` warning | Rename to the kind convention or fix the group heading |
| Broken signature | Unbalanced parentheses or malformed parameter type | `E_SIGNATURE` diagnostic | Rewrite using `name: type` parameters and a valid return type |
| Duplicate symbol | Same name and kind declared twice | `E_DUPLICATE` diagnostic | Remove the duplicate or keep one class and one constructor entry |
| Invalid metadata | Unknown visibility, category, or `since` value | `E_VISIBILITY`, `E_CATEGORY`, or `E_SINCE` | Use schema enums and semantic versions such as `2.1.0` |
| Missing section | Module lacks an `## Exports` heading | `E_MISSING_SECTION` diagnostic | Add the section or omit exports for private modules |
| Unsupported block | Fenced export block uses a non-Python language | `W_CODE_LANG` warning | Use a Python source block or declare entries in lists or tables |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Canonical entry | `- \`name\` - Description` | Symbol wrapped in backticks, spaced dash, description |
| Signature entry | `- \`verify(token: str) -> bool\` - Verify` | Callable name and parameter list in backticks |
| Type alias | `- \`UserID = str\` - User identifier` | Assignment form infers type kind or follows group |
| Metadata suffix | `(function, experimental, since=2.0.0)` | Kind, visibility, category, `since`, `replaces`, flags |
| Group headings | `### Classes`, `### Functions`, `### Constants` | Recognized kinds or descriptive labels |
| Table columns | Name, Type, Visibility, Signature, Description | Name and Type are required |
| Kinds | function, class, constant, type, interface, enum, variable, module, default | Matches the exports schema enum |
| Key diagnostics | E_FORMAT, E_PRIVATE, E_SIGNATURE, E_DUPLICATE | Stable codes with source line numbers |

## Related Modules

- [Imports](./imports.mam): Symbols this module consumes from other modules.
- [Capabilities](./capabilities.mam): Runtime features exposed alongside the API.
- [Python](./python.mam): Code block semantics referenced by native export blocks.
- [Tests](./tests.mam): Test section conventions for API conformance checks.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Exports Section Reference](./exports.md): Detailed syntax, examples, and FAQ.
- [Exports JSON Schema](../schema/sections/exports.schema.json): Structured section schema.
- [MAM Section Grammar](../grammar/section-grammar.bnf): Section grammar overview.
