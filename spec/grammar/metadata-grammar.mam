---
# MAM Metadata
id: grammar-metadata
name: Metadata Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Describes the grammar of the MAM metadata layer: the YAML front matter
  block that carries identity, versioning, authorship, and configuration.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - metadata

capabilities:
  - parse
  - validate
  - describe

permissions:
  filesystem:
    - read
---

# Metadata Grammar

## Purpose

Defines the grammar of the MAM metadata layer: the YAML front matter block at
the top of every module. The metadata block is the first syntactic element of
a MAM document and is delimited by lines containing exactly three hyphens. It
carries machine-readable identity (`id`, `name`, `version`, `type`, `author`),
licensing and discovery fields (`description`, `license`, `tags`), runtime
requirements, declared capabilities, requested permissions, and dependencies.

This module ships a deterministic reference parser and validator for that YAML
subset. It understands plain and quoted scalars, booleans, null, integers and
floats, flow lists and maps, block lists, nested objects, folded (`>`) and
literal (`|`) text blocks, comments, and blank lines. Unknown fields are
preserved verbatim rather than dropped, so forward-compatible metadata never
loses information during a parse/validate cycle.

Validation never raises on malformed input. Every structural or semantic
problem is reported as a `Diagnostic` with a stable code, severity, line, and
column so editors and CI tools can present precise feedback. The parser is
purely functional: it performs no filesystem, network, or process operations.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| document | string | Yes | Complete front matter block, including opening and closing `---` lines |
| strict | boolean | No | Enforce format and semantic rules in addition to mandatory fields (default: true) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| parsed | object | Mapping of metadata keys to parsed Python values |
| valid | boolean | True when there are no error diagnostics and no missing mandatory fields |
| missing | list | Names of mandatory fields that are absent or empty |
| errors | list | Human-readable messages for every error diagnostic |
| warnings | list | Human-readable messages for every non-fatal diagnostic |
| diagnostics | list | Structured diagnostics with severity, code, message, line, and column |
| summary | string | Short human-readable description of the metadata identity |

## Capabilities

### parse

Parses a metadata block into a Python dictionary while recording syntax
diagnostics and preserving unknown fields. Supports the scalar, list, object,
and folded-block forms declared in `metadata-grammar.bnf`.

### validate

Checks mandatory identity fields, identifier syntax, semantic versions,
module types, runtime declarations, tags, capabilities, permissions,
dependencies, description length, and accidental credential material.

### describe

Produces a deterministic one-line summary of the module identity, suitable
for logs, module indexes, and CLI listings.

## Rules

- The metadata block must be the first content in the document and must be
  enclosed by lines containing exactly `---`.
- Mandatory fields are `id`, `name`, `version`, `author`, and `runtime`.
- `id` must match `^[a-z][a-z0-9-]{0,63}$`.
- `version` must be semantic versioning: `MAJOR.MINOR.PATCH` with optional
  prerelease and build metadata.
- `type`, when present, must be a declared MAM module type.
- `runtime` accepts either a supported language string or an object with
  `language` and `version` keys.
- `description` may be a plain string or a folded/literal block; it should not
  exceed 500 characters in front matter.
- `tags` is a list of lowercase hyphenated identifiers.
- `capabilities` is a list of capability names following the capability
  naming pattern.
- `permissions` is either a mapping of permission keys to string or list
  values, or a list of permission names.
- `dependencies` is a list of non-empty dependency strings.
- Unknown top-level keys are preserved and are never fatal.
- Credential-like keys such as password, secret, token, or private key must
  not carry values in metadata; secrets belong in a secret manager.
- Parsing and validation never raise for malformed input and never mutate
  their arguments.

## Workflow

```mermaid
flowchart TD
    A[Front matter text] --> B{Opening delimiter?}
    B -->|No| E[Report delimiter diagnostic]
    B -->|Yes| C[Find closing delimiter]
    C --> D{Closed?}
    D -->|No| E
    D -->|Yes| F[Parse inner YAML subset]
    F --> G[Collect parse diagnostics]
    G --> H[Validate identity and fields]
    H --> I[Describe identity]
    I --> J[Structured result]
    E --> J
```

## Python

```python
import re
from dataclasses import dataclass, field
from typing import Any, Mapping
MANDATORY_FIELDS = ("id", "name", "version", "author", "runtime")
MODULE_TYPES = frozenset("module agent tool memory workflow team policy system service component resource interface contract plugin extension runtime package repository documentation".split())
RUNTIME_LANGUAGES = frozenset("python javascript typescript rust go shell bash mixed".split())
SECRET_KEYS = frozenset("password passwd secret token api_key apikey private_key access_key client_secret credentials".split())
ID_RE = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
SEMVER_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$")
TAG_RE = re.compile(r"^[a-z][a-z0-9-]*$")
CAPABILITY_RE = re.compile(r"^[a-z][a-z0-9:-]{0,127}$")
PERMISSION_KEY_RE = re.compile(r"^[a-z][a-z0-9:]{0,31}$")
KEY_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$")
@dataclass(frozen=True)
class Diagnostic:
    """A parser or validator finding with stable machine-readable code."""
    severity: str
    code: str
    message: str
    line: int = 0
    column: int = 1
    def as_dict(self) -> dict[str, Any]:
        """Return a JSON-serialisable diagnostic."""
        return {"severity": self.severity, "code": self.code, "message": self.message, "line": self.line, "column": self.column}
@dataclass
class MetadataDocument:
    """Parsed metadata values plus syntax diagnostics."""
    parsed: dict[str, Any] = field(default_factory=dict)
    diagnostics: list[Diagnostic] = field(default_factory=list)
    closed: bool = False
    def add(self, severity: str, code: str, message: str, line: int = 0, column: int = 1) -> None:
        """Append a diagnostic to this document."""
        self.diagnostics.append(Diagnostic(severity, code, message, line, column))
def _indent(raw: str) -> int:
    expanded = raw.expandtabs(2)
    return len(expanded) - len(expanded.lstrip(" "))
def _ignorable(raw: str) -> bool:
    stripped = raw.strip()
    return stripped == "" or stripped.startswith("#")
def _strip_comment(text: str) -> str:
    quote, escaped = None, False
    for index, char in enumerate(text):
        if escaped:
            escaped = False
        elif char == "\\" and quote == '"':
            escaped = True
        elif quote:
            quote = None if char == quote else quote
        elif char in "'\"":
            quote = char
        elif char == "#" and (index == 0 or text[index - 1].isspace()):
            return text[:index].rstrip()
    return text.rstrip()
def _split_top(text: str, separator: str = ",") -> list[str]:
    parts, buffer, depth, quote, escaped = [], [], 0, None, False
    for char in text:
        if escaped:
            buffer.append(char); escaped = False
        elif char == "\\" and quote == '"':
            buffer.append(char); escaped = True
        elif quote:
            buffer.append(char); quote = None if char == quote else quote
        elif char in "'\"":
            quote = char; buffer.append(char)
        elif char in "[{(":
            depth += 1; buffer.append(char)
        elif char in "]})":
            depth = max(0, depth - 1); buffer.append(char)
        elif char == separator and depth == 0:
            parts.append("".join(buffer).strip()); buffer = []
        else:
            buffer.append(char)
    tail = "".join(buffer).strip()
    if tail or parts:
        parts.append(tail)
    return parts
def _parse_scalar(text: str) -> Any:
    value = text.strip()
    if value == "":
        return None
    if len(value) >= 2 and value[0] == value[-1] == '"':
        return value[1:-1].replace('\\"', '"').replace("\\n", "\n").replace("\\t", "\t").replace("\\\\", "\\")
    if len(value) >= 2 and value[0] == value[-1] == "'":
        return value[1:-1].replace("''", "'")
    if value.startswith("[") and value.endswith("]"):
        body = value[1:-1].strip()
        return [] if not body else [_parse_scalar(item) for item in _split_top(body)]
    if value.startswith("{") and value.endswith("}"):
        result: dict[str, Any] = {}
        for pair in _split_top(value[1:-1].strip()):
            if ":" in pair:
                key, item = pair.split(":", 1)
                result[key.strip().strip("\"'")] = _parse_scalar(item)
        return result
    lowered = value.lower()
    if lowered in ("true", "yes", "on"):
        return True
    if lowered in ("false", "no", "off"):
        return False
    if lowered in ("null", "~"):
        return None
    if re.fullmatch(r"[+-]?\d+", value):
        return int(value)
    if re.fullmatch(r"[+-]?\d+\.\d+", value):
        return float(value)
    return value
def _collect_block(lines: list[tuple[int, str]], start: int, parent_indent: int) -> tuple[list[str], int]:
    block, index = [], start
    while index < len(lines):
        expanded = lines[index][1].expandtabs(2)
        if expanded.strip() == "":
            block.append("")
        elif _indent(lines[index][1]) <= parent_indent:
            break
        else:
            block.append(expanded)
        index += 1
    while block and block[-1] == "":
        block.pop()
    return block, index
def _dedent(block: list[str]) -> list[str]:
    non_blank = [line for line in block if line.strip()]
    if not non_blank:
        return []
    minimum = min(len(line) - len(line.lstrip(" ")) for line in non_blank)
    return [line[minimum:] if len(line) >= minimum else line for line in block]
def _fold(block: list[str]) -> str:
    paragraphs, current = [], []
    for line in _dedent(block):
        if line.strip() == "":
            if current:
                paragraphs.append(" ".join(current)); current = []
        else:
            current.append(line.strip())
    if current:
        paragraphs.append(" ".join(current))
    return "\n".join(paragraphs)
def _parse_block(lines: list[tuple[int, str]], start: int, parent_indent: int, document: MetadataDocument) -> tuple[Any, int]:
    index = start
    while index < len(lines) and _ignorable(lines[index][1]):
        index += 1
    if index >= len(lines) or _indent(lines[index][1]) <= parent_indent:
        return None, index
    base = _indent(lines[index][1])
    first = lines[index][1].expandtabs(2).strip()
    if first == "-" or first.startswith("- "):
        items: list[Any] = []
        while index < len(lines):
            number, raw = lines[index]
            if _ignorable(raw):
                index += 1; continue
            indentation = _indent(raw)
            if indentation < base:
                break
            if indentation > base:
                document.add("warning", "UNEXPECTED_INDENT", "Unexpected indentation inside metadata list", number, indentation + 1)
                index += 1; continue
            text = raw.expandtabs(2).strip()
            if not (text == "-" or text.startswith("- ")):
                break
            payload = text[1:].strip()
            if payload:
                items.append(_parse_scalar(_strip_comment(payload))); index += 1
            else:
                child, next_index = _parse_block(lines, index + 1, base, document)
                items.append(child); index = max(next_index, index + 1)
        return items, index
    mapping: dict[str, Any] = {}
    seen: set[str] = set()
    while index < len(lines):
        number, raw = lines[index]
        if _ignorable(raw):
            index += 1; continue
        indentation = _indent(raw)
        if indentation < base:
            break
        if indentation > base:
            document.add("warning", "UNEXPECTED_INDENT", "Unexpected indentation inside metadata mapping", number, indentation + 1)
            index += 1; continue
        match = KEY_RE.match(raw.expandtabs(2).strip())
        if not match:
            document.add("error", "INVALID_LINE", "Expected 'key: value' metadata entry", number, indentation + 1)
            index += 1; continue
        key, remainder = match.group(1), match.group(2).strip()
        if remainder in (">", ">-", "|", "|-"):
            block, next_index = _collect_block(lines, index + 1, base)
            value: Any = _fold(block) if remainder.startswith(">") else "\n".join(_dedent(block)).rstrip("\n")
            if remainder.endswith("-"):
                value = value.rstrip("\n")
            index = next_index
        elif remainder == "":
            child, next_index = _parse_block(lines, index + 1, base, document)
            value = child; index = max(next_index, index + 1)
        else:
            value = _parse_scalar(_strip_comment(remainder)); index += 1
        if key in seen:
            document.add("error", "DUPLICATE_FIELD", f"Duplicate metadata field: {key}", number, indentation + 1)
        seen.add(key); mapping[key] = value
    return mapping, index
def parse_metadata(document: str) -> MetadataDocument:
    """Parse a complete front matter block into a MetadataDocument."""
    result = MetadataDocument()
    lines = document.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        result.add("error", "FRONTMATTER_OPEN", "Front matter must be the first content and open with ---", 1, 1)
        return result
    closing = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if closing is None:
        result.add("error", "FRONTMATTER_CLOSE", "Unclosed metadata block: missing closing ---", 1, 1)
        return result
    result.closed = True
    parsed, _ = _parse_block([(i + 1, lines[i]) for i in range(1, closing)], 0, -1, result)
    if isinstance(parsed, dict):
        result.parsed = parsed
    elif parsed is not None:
        result.add("error", "INVALID_ROOT", "Metadata block must contain a mapping", 2, 1)
    return result
def parse(document: str) -> dict[str, Any]:
    """Parse a metadata block and return only the resulting mapping."""
    return parse_metadata(document).parsed
def _empty(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return value.strip() == ""
    return isinstance(value, (list, dict)) and len(value) == 0
def _scan_secrets(value: Any, path: str, diagnostics: list[Diagnostic]) -> None:
    if isinstance(value, Mapping):
        for key, child in value.items():
            name = str(key).strip().lower().replace("-", "_")
            child_path = f"{path}.{name}" if path else name
            if name in SECRET_KEYS and not _empty(child):
                diagnostics.append(Diagnostic("error", "SECRET_IN_METADATA", f"Metadata must not contain credential field: {child_path}"))
            _scan_secrets(child, child_path, diagnostics)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            _scan_secrets(child, f"{path}[{index}]", diagnostics)
@dataclass
class MetadataValidation:
    """Structured outcome of validating a metadata block."""
    parsed: dict[str, Any]
    missing: list[str]
    diagnostics: list[Diagnostic]
    @property
    def valid(self) -> bool:
        return not any(item.severity == "error" for item in self.diagnostics)
    @property
    def errors(self) -> list[str]:
        return [item.message for item in self.diagnostics if item.severity == "error"]
    @property
    def warnings(self) -> list[str]:
        return [item.message for item in self.diagnostics if item.severity != "error"]
    def as_dict(self) -> dict[str, Any]:
        return {"parsed": self.parsed, "valid": self.valid, "missing": list(self.missing), "errors": self.errors,
                "warnings": self.warnings, "diagnostics": [item.as_dict() for item in self.diagnostics]}
def validate_metadata(document: str, strict: bool = True) -> MetadataValidation:
    """Validate a metadata block; never raises on malformed input."""
    parsed_document = parse_metadata(document)
    diagnostics, data, missing = list(parsed_document.diagnostics), parsed_document.parsed, []
    for field_name in MANDATORY_FIELDS:
        if _empty(data.get(field_name)):
            missing.append(field_name)
            diagnostics.append(Diagnostic("error", "MISSING_FIELD", f"Missing required metadata field: {field_name}"))
    if not strict:
        return MetadataValidation(data, missing, diagnostics)
    def err(code: str, message: str) -> None:
        diagnostics.append(Diagnostic("error", code, message))
    identifier = data.get("id")
    if not _empty(identifier) and (not isinstance(identifier, str) or not ID_RE.match(identifier)):
        err("INVALID_ID", "Invalid id: expected lowercase letters, digits, and hyphens (max 64)")
    name = data.get("name")
    if not _empty(name) and (not isinstance(name, str) or len(name) > 128):
        err("INVALID_NAME", "Field name must be a string of at most 128 characters")
    version = data.get("version")
    if not _empty(version) and (not isinstance(version, str) or not SEMVER_RE.match(version)):
        err("INVALID_VERSION", "Invalid version: expected semantic versioning MAJOR.MINOR.PATCH")
    author = data.get("author")
    if not _empty(author) and not isinstance(author, str):
        err("INVALID_AUTHOR", "Field author must be a string")
    module_type = data.get("type")
    if module_type is not None and (not isinstance(module_type, str) or module_type not in MODULE_TYPES):
        err("INVALID_TYPE", f"Unknown module type: {module_type!r}")
    description = data.get("description")
    if description is not None and not isinstance(description, str):
        err("INVALID_DESCRIPTION", "Field description must be a string or text block")
    elif isinstance(description, str) and len(description) > 500:
        err("DESCRIPTION_TOO_LONG", "Field description must not exceed 500 characters")
    elif isinstance(description, str) and not description.strip():
        diagnostics.append(Diagnostic("warning", "EMPTY_DESCRIPTION", "Field description is present but empty"))
    license_value = data.get("license")
    if license_value is not None and (not isinstance(license_value, str) or not license_value.strip()):
        err("INVALID_LICENSE", "Field license must be a non-empty SPDX identifier")
    runtime = data.get("runtime")
    if not _empty(runtime):
        if isinstance(runtime, str) and runtime not in RUNTIME_LANGUAGES:
            err("INVALID_RUNTIME", f"Unsupported runtime language: {runtime}")
        elif isinstance(runtime, dict):
            language, runtime_version = runtime.get("language"), runtime.get("version")
            if not isinstance(language, str) or language not in RUNTIME_LANGUAGES:
                err("INVALID_RUNTIME", f"Invalid runtime.language: {language!r}")
            if not isinstance(runtime_version, str) or not runtime_version.strip():
                err("INVALID_RUNTIME", "runtime.version must be a non-empty string")
        elif not isinstance(runtime, str):
            err("INVALID_RUNTIME", "Field runtime must be a language string or {language, version} object")
    tags = data.get("tags")
    if tags is not None and not isinstance(tags, list):
        err("INVALID_TAGS", "Field tags must be a list")
    elif isinstance(tags, list):
        for tag in tags:
            if not isinstance(tag, str) or not TAG_RE.match(tag):
                err("INVALID_TAG", f"Invalid tag: {tag!r}; expected lowercase hyphenated identifier")
    capabilities = data.get("capabilities")
    if capabilities is not None and not isinstance(capabilities, list):
        err("INVALID_CAPABILITIES", "Field capabilities must be a list")
    elif isinstance(capabilities, list):
        seen_caps: set[str] = set()
        for capability in capabilities:
            if not isinstance(capability, str) or not CAPABILITY_RE.match(capability):
                err("INVALID_CAPABILITY", f"Invalid capability name: {capability!r}")
            elif capability in seen_caps:
                err("DUPLICATE_CAPABILITY", f"Duplicate capability: {capability}")
            else:
                seen_caps.add(capability)
    permissions = data.get("permissions")
    if isinstance(permissions, dict):
        for key, value in permissions.items():
            if not isinstance(key, str) or not PERMISSION_KEY_RE.match(key):
                err("INVALID_PERMISSION", f"Invalid permission key: {key!r}")
            if not (isinstance(value, str) or (isinstance(value, list) and all(isinstance(item, str) and item for item in value))):
                err("INVALID_PERMISSION", f"Permission {key!r} must be a string or list of strings")
    elif isinstance(permissions, list):
        for entry in permissions:
            if not isinstance(entry, str) or not PERMISSION_KEY_RE.match(entry):
                err("INVALID_PERMISSION", f"Invalid permission entry: {entry!r}")
    elif permissions is not None:
        err("INVALID_PERMISSION", "Field permissions must be a mapping or list")
    dependencies = data.get("dependencies")
    if dependencies is not None and (not isinstance(dependencies, list) or not all(isinstance(item, str) and item.strip() for item in dependencies)):
        err("INVALID_DEPENDENCIES", "Field dependencies must be a list of non-empty strings")
    _scan_secrets(data, "", diagnostics)
    return MetadataValidation(data, missing, diagnostics)
def validate(document: str, strict: bool = True) -> dict[str, Any]:
    """Validate metadata and return a plain dictionary result."""
    return validate_metadata(document, strict).as_dict()
def describe(document: str) -> str:
    """Return a compact identity summary for a metadata block."""
    data = parse(document)
    return f"{data.get('name') or 'unnamed'} v{data.get('version') or '?'} by {data.get('author') or 'unknown'}"
def extract_metadata_block(source: str) -> str:
    """Extract the raw front matter block from a full MAM document."""
    lines = source.lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        return ""
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            return "\n".join(lines[: index + 1]) + "\n"
    return ""
```

## Tests

### Input

```yaml
document: |
  ---
  id: hello
  name: Hello
  version: 2.0.0
  type: module
  author: MAM Team
  runtime:
    language: python
    version: ">=3.12"
  ---
```

### Expected

```yaml
valid: true
missing: []
```

```python
VALID_DOC = """---
id: hello
name: Hello
version: 2.0.0
type: module
author: MAM Team
runtime:
  language: python
  version: ">=3.12"
---"""
def test_parse_scalars_and_nested_object():
    doc = "---\nid: a\nenabled: true\ncount: 3\nratio: 1.5\nquoted: 'x: y'\n---"
    data = parse(doc)
    assert data["id"] == "a"
    assert data["enabled"] is True
    assert data["count"] == 3
    assert data["ratio"] == 1.5
    assert data["quoted"] == "x: y"
def test_parse_block_list_and_inline_list():
    doc = "---\ntags:\n  - grammar\n  - metadata\naliases: [one, two, 3]\n---"
    data = parse(doc)
    assert data["tags"] == ["grammar", "metadata"]
    assert data["aliases"] == ["one", "two", 3]
def test_parse_folded_description():
    doc = "---\ndescription: >\n  First line\n  second line.\n---"
    parsed = parse(doc)
    assert parsed["description"] == "First line second line."
def test_parse_literal_block_and_comments():
    doc = "---\n# comment\nscript: |\n  line one\n  line two\n---"
    assert parse(doc)["script"] == "line one\nline two"
def test_parse_preserves_unknown_fields():
    doc = "---\nid: a\nx_custom: keep-me\nnested:\n  inner: 1\n---"
    parsed = parse(doc)
    assert parsed["x_custom"] == "keep-me"
    assert parsed["nested"] == {"inner": 1}
def test_validate_ok():
    result = validate(VALID_DOC)
    assert result["valid"] is True
    assert result["missing"] == []
    assert result["errors"] == []
def test_validate_missing_fields():
    result = validate("---\nname: Only Name\n---")
    assert result["valid"] is False
    assert result["missing"] == ["id", "version", "author", "runtime"]
def test_validate_bad_id_and_version():
    doc = "---\nid: Bad ID\nname: A\nversion: v1\nauthor: x\nruntime: python\n---"
    result = validate(doc)
    codes = {item["code"] for item in result["diagnostics"]}
    assert result["valid"] is False
    assert "INVALID_ID" in codes
    assert "INVALID_VERSION" in codes
def test_validate_type_and_runtime():
    doc = ("---\nid: a\nname: A\nversion: 2.0.0\ntype: spaceship\n"
           "author: x\nruntime:\n  language: cobol\n---")
    codes = {item["code"] for item in validate(doc)["diagnostics"]}
    assert "INVALID_TYPE" in codes
    assert "INVALID_RUNTIME" in codes
def test_validate_duplicate_field_and_unclosed_block():
    duplicate = "---\nid: a\nid: b\n---"
    assert any(item["code"] == "DUPLICATE_FIELD"
               for item in validate(duplicate)["diagnostics"])
    unclosed = "---\nid: a\nname: A\n"
    assert validate(unclosed)["diagnostics"][0]["code"] == "FRONTMATTER_CLOSE"
def test_validate_tags_capabilities_permissions():
    doc = ("---\n" + VALID_DOC.strip("-\n") + "\ntags:\n  - Bad Tag\n"
           "capabilities: [parse, parse]\npermissions:\n  Bad: read\n---")
    result = validate(doc)
    codes = {item["code"] for item in result["diagnostics"]}
    assert result["valid"] is False
    assert {"INVALID_TAG", "DUPLICATE_CAPABILITY", "INVALID_PERMISSION"} <= codes
def test_validate_rejects_secret_and_long_description():
    doc = ("---\nid: a\nname: A\nversion: 2.0.0\nauthor: x\nruntime: python\n"
           "password: hunter2\n" + "description: " + "x" * 501 + "\n---")
    codes = {item["code"] for item in validate(doc)["diagnostics"]}
    assert "SECRET_IN_METADATA" in codes
    assert "DESCRIPTION_TOO_LONG" in codes
def test_validate_non_strict_skips_format_rules():
    doc = "---\nid: BAD ID\nname: A\nversion: v1\nauthor: x\nruntime: cobol\n---"
    result = validate(doc, strict=False)
    assert result["valid"] is True
    assert result["missing"] == []
def test_describe_and_extract():
    assert describe(VALID_DOC) == "Hello v2.0.0 by MAM Team"
    full = VALID_DOC + "\n# Hello\n\nBody text.\n"
    block = extract_metadata_block(full)
    assert block.startswith("---\n") and block.rstrip().endswith("---")
    assert "Body text" not in block
```

## Examples

### Parse module metadata

```python
block = """---
id: api-client
name: API Client
version: 2.1.0
type: module
author: MAM Team <team@example.com>
description: >
  A client for REST services with retry and logging.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - api
  - client
capabilities:
  - request
permissions:
  network:
    - internet
  filesystem:
    - read
---"""
data = parse(block)
print(data["id"], data["tags"], data["runtime"]["language"])
```

### Validate valid metadata

```python
result = validate(VALID_DOC)
print(result["valid"], result["missing"], len(result["errors"]))
assert result["valid"] is True
```

### Report precise diagnostics

```python
bad = "---\nid: API Client\nname: Demo\nversion: 2.0.0\nauthor: MAM Team\nruntime: python\n---"
report = validate(bad)
for entry in report["diagnostics"]:
    print(entry["severity"], entry["code"], entry["message"])
assert report["valid"] is False
```

### Folded text and unknown fields

```python
sample = "---\nid: demo\nx_status: experimental\ndescription: >\n  Line one\n  line two.\n---"
parsed = parse(sample)
print(parsed["description"], parsed["x_status"])
```

### Expected Flow

```text
Document → Delimiters → YAML subset parser → Validator → Describe → Result
```

## Conformance

| Requirement | Rule | Implementation |
|-------------|------|----------------|
| Identity fields | `id`, `name`, `version`, `author`, `runtime` required | Missing fields reported with `MISSING_FIELD` |
| Identifier | `^[a-z][a-z0-9-]{0,63}$` | `ID_RE` check with `INVALID_ID` |
| Version | Semantic versioning | `SEMVER_RE` check with `INVALID_VERSION` |
| Module type | Declared MAM module type | `MODULE_TYPES` membership check |
| Runtime | Language string or `{language, version}` | Shape and language checks |
| Tags | Lowercase hyphenated list | `TAG_RE` per entry |
| Preservation | Unknown fields retained | Parser stores all keys verbatim |
| Safety | No credentials in metadata | Recursive `SECRET_IN_METADATA` scan |
| Robustness | Never raise on malformed input | Parser and validator return diagnostics |

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Missing opening delimiter | `FRONTMATTER_OPEN` | Put `---` on the first line of the document |
| Unclosed metadata block | `FRONTMATTER_CLOSE` | Add the closing `---` before module content |
| Missing required field | `MISSING_FIELD` | Add the named field to front matter |
| Duplicate top-level key | `DUPLICATE_FIELD` | Keep a single definition for the key |
| Invalid identifier | `INVALID_ID` | Use lowercase letters, digits, and hyphens |
| Invalid version | `INVALID_VERSION` | Use `MAJOR.MINOR.PATCH` with optional prerelease |
| Unknown module type | `INVALID_TYPE` | Use one of the declared MAM module types |
| Invalid runtime | `INVALID_RUNTIME` | Use a supported language and non-empty version |
| Invalid tag | `INVALID_TAG` | Use lowercase hyphenated tag names |
| Duplicate capability | `DUPLICATE_CAPABILITY` | Declare each capability once |
| Invalid permission | `INVALID_PERMISSION` | Use declared permission keys and string values |
| Credential in metadata | `SECRET_IN_METADATA` | Remove the value and use a secret manager |
| Oversized description | `DESCRIPTION_TOO_LONG` | Keep front matter description within 500 characters |

## Quick Reference

- Delimiters: `---` on their own lines at the top of the module.
- Mandatory: `id`, `name`, `version`, `author`, `runtime`.
- Identifier: `^[a-z][a-z0-9-]{0,63}$`.
- Version: `MAJOR.MINOR.PATCH[-prerelease][+build]`.
- Types: module, agent, tool, memory, workflow, team, policy, system, service,
  component, resource, interface, contract, plugin, extension, runtime,
  package, repository, documentation.
- Runtime languages: python, javascript, typescript, rust, go, shell, bash,
  mixed.
- Values: plain or quoted scalar, boolean, null, number, flow list/map, block
  list, nested map, folded `>`, literal `|`.
- Unknown keys are preserved; credentials are forbidden.

## Related Modules

- `grammar-capabilities`
- `grammar-permissions`
- `grammar-dependencies`
- `grammar-tokens`

## References

- `spec/grammar/metadata-grammar.md`
- `spec/grammar/metadata-grammar.bnf`
- `spec/grammar/frontmatter-grammar.bnf`
- `spec/grammar/token-reference.md`
- `spec/grammar/ast-specification.md`
- `plan-doc/full-mam.md`
