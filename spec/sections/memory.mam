---
# MAM Metadata
id: section-memory
name: Memory Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Memory section of the MAM source format. The section defines
  the persistent state and knowledge that a module keeps across runs.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - memory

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

# Memory Section

## Purpose

Defines the Memory section of the MAM specification. A module declares persistent state, caches,
sessions, queues, counters, context, and locks that survive across runs, plus the storage backend policy
for isolation, expiry, eviction, persistence, and serialization.

The parser accepts legacy bold key entries such as `- **state**: idle  # Current state`, structured
entries in JSON, TOML, flat YAML, or tables, and config records with backend, scope, TTL, max size,
format, eviction, persistence, encryption, and compression fields. JSON blocks without config keys are
validated as state samples for JSON syntax, array type consistency, and sensitive keys. The reference
implementation validates keys, reserved words, secrets, TTLs, scopes, enums, duplicates, size limits, and
circular references, then normalizes entries and renders documentation matching the memory JSON schema.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Memory section |
| data | object or list | No | Memory mapping, entries, or configs validated directly |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| entries | tuple | Parsed MemoryEntry records in declaration order |
| configs | tuple | Parsed MemoryConfig records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when the report contains no error-severity diagnostic |
| markdown | string | Deterministic Markdown fragment rendered by the documenter |

## Capabilities

### validate

Checks snake_case keys, reserved words, sensitive key patterns, JSON validity, TTL durations, scopes,
backend and policy enums, max size notation, description limits, duplicates, mixed arrays, and cycles.

### extract

Parses bold key entries with values and comments, typed table rows, JSON, TOML, and flat YAML config
blocks, structured entry lists, and plain config lines; infers legacy entry types from key names.

### document

Normalizes keys, descriptions, TTL defaults, and scopes, deduplicates entries stable-first, and renders
configuration and entry Markdown with type, TTL, scope, values, and descriptions.

## Rules

- Use snake_case keys of at most 64 characters and avoid Python reserved words.
- Give every entry a clear description and document nested JSON structures for objects.
- Never store passwords, secrets, tokens, credentials, or private keys in memory.
- Use TTL values such as `30s`, `5m`, `2h`, `1d`, `1w`, integer seconds, `-1`, or null for no expiry.
- Use entry scopes request, session, module, global, or user; configs also accept tenant and isolated.
- Set size limits for collections and document overflow and eviction strategies.
- Keep JSON values valid and arrays homogeneous, and document concurrent access patterns.
- Declare a backend and policy values from the memory JSON schema enums.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Memory Section]
    B --> C[Parse Entries Tables Config Blocks and Samples]
    C --> D[Build MemoryEntry and MemoryConfig Records]
    D --> E[Validate Keys Secrets TTL Scopes Enums and Duplicates]
    E --> F{Errors Found}
    F -->|Yes| G[Emit Diagnostics]
    F -->|No| H[Check Size Limits and JSON Samples]
    G --> H
    H --> I[Normalize and Render Documentation]
```

## Python

The reference implementation uses two contiguous standard-library blocks.

```python
"""Memory section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import json, keyword, re, tomllib
from dataclasses import dataclass, replace

SECTION_HEADING = re.compile(r"^##\s+Memory\s*$", re.I | re.M)
ANY_H2 = re.compile(r"^##\s+")
FENCE_OPEN = re.compile(r"^\s*```(?P<lang>[A-Za-z0-9_+-]*)\s*$")
BOLD_ENTRY = re.compile(r"^-\s+\*\*(?P<key>[^*]+)\*\*\s*:\s*(?P<rest>.*)$")
TABLE_SEPARATOR = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$")
KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
DURATION_RE = re.compile(r"^\d+(?:s|m|h|d|w)$")
MAX_SIZE_RE = re.compile(r"^\d+\s*(?:B|KB|MB|GB|TB|entries|items)$", re.I)
CONFIG_LINE = re.compile(r"^\s*(?:backend|scope|ttl|max_size|format|eviction|persistence|encryption|compression|description)\s*:\s*(?P<value>.+?)\s*$")
BACKENDS = ("memory", "redis", "memcached", "sqlite", "postgresql", "file", "s3", "gcs", "azure-blob", "dynamodb", "elasticsearch", "none")
CONFIG_SCOPES = ("request", "session", "module", "global", "user", "tenant", "isolated")
ENTRY_TYPES = ("cache", "state", "session", "context", "queue", "counter", "lock")
ENTRY_SCOPES = ("request", "session", "module", "global", "user")
FORMATS = ("json", "pickle", "msgpack", "protobuf", "raw", "parquet")
EVICTIONS = ("lru", "lfu", "fifo", "random", "ttl", "none")
PERSISTENCE = ("none", "write-through", "write-behind", "write-around")
COMPRESSIONS = ("none", "gzip", "lz4", "zstd", "snappy")
SECRET_WORDS = ("password", "passwd", "pwd", "secret", "token", "key", "credential", "private")
CONFIG_FIELDS = ("type", "backend", "scope", "ttl", "max_size", "format", "eviction", "persistence", "encryption", "compression", "description")
ENTRY_FIELDS = ("key", "type", "ttl", "scope", "description")

@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str; severity: str; message: str; line: int = 0

@dataclass(frozen=True)
class MemoryConfig:
    """A memory storage backend policy aligned with the schema MemoryConfig."""
    backend: str = ""; scope: str = "module"; ttl: object = None; max_size: str = ""
    format: str = "json"; eviction: str = "lru"; persistence: str = "none"
    encryption: bool = False; compression: str = "none"; description: str = ""; line: int = 0

@dataclass(frozen=True)
class MemoryEntry:
    """A memory declaration with schema fields plus an optional legacy value."""
    key: str; type: str = "state"; ttl: object = "5m"; scope: str = "module"
    description: str = ""; value: str = ""; line: int = 0

@dataclass(frozen=True)
class MemoryReport:
    """Aggregate result for a Memory section analysis."""
    entries: tuple[MemoryEntry, ...]; configs: tuple[MemoryConfig, ...]
    diagnostics: tuple[Diagnostic, ...]
    @property
    def valid(self) -> bool: return not any(d.severity == "error" for d in self.diagnostics)

def validate_key(key: str) -> bool:
    """Return True when a memory key is snake_case and not a Python keyword."""
    return bool(key and len(key) <= 64 and KEY_RE.match(key) and not keyword.iskeyword(key))

def validate_json(data: str | bytes | dict | list) -> bool:
    """Return True when the value is valid JSON text or a JSON-compatible object."""
    if not isinstance(data, (str, bytes)):
        try:
            json.dumps(data)
            return True
        except (TypeError, ValueError):
            return False
    try:
        json.loads(data)
        return True
    except (TypeError, ValueError):
        return False

def check_secrets(data: object) -> list[str]:
    """Return sensitive keys found recursively in mappings or entry sequences."""
    found: list[str] = []
    def visit(value: object) -> None:
        if isinstance(value, dict):
            for key, item in value.items():
                if any(word in str(key).lower() for word in SECRET_WORDS):
                    if str(key) not in found: found.append(str(key))
                visit(item)
        elif isinstance(value, MemoryEntry):
            if any(word in value.key.lower() for word in SECRET_WORDS) and value.key not in found:
                found.append(value.key)
        elif isinstance(value, (list, tuple)):
            for item in value: visit(item)
    visit(data)
    return found

def validate_type_consistency(values: list[object]) -> bool:
    """Return True when all list items share the same runtime type."""
    return not values or all(type(value) is type(values[0]) for value in values)

def validate_size(data: object, max_size: int) -> bool:
    """Return True when a sized collection does not exceed its limit."""
    return len(data) <= max_size  # type: ignore[arg-type]

def validate_required_fields(data: dict[str, object], required: list[str]) -> bool:
    """Return True when every required key exists in a mapping."""
    return all(field in data for field in required)

def validate_default(value: object, expected_type: type) -> bool:
    """Return True when a default value satisfies its expected type."""
    return isinstance(value, expected_type)

def check_circular_refs(data: object, seen: set[int] | None = None) -> bool:
    """Return True when nested mappings and sequences contain no reference cycles."""
    active = set() if seen is None else set(seen)
    def visit(value: object) -> bool:
        if isinstance(value, (dict, list, tuple, set)):
            ident = id(value)
            if ident in active: return False
            active.add(ident)
            items = value.values() if isinstance(value, dict) else value
            ok = all(visit(item) for item in items)
            active.remove(ident)
            return ok
        return True
    return visit(data)

def validate_ttl(ttl: object) -> bool:
    """Return True for duration strings, integer seconds >= -1, or null."""
    if ttl is None: return True
    if isinstance(ttl, bool): return False
    if isinstance(ttl, int): return ttl >= -1
    return isinstance(ttl, str) and bool(DURATION_RE.match(ttl))

def infer_entry_type(key: str, value: str = "") -> str:
    """Infer a MemoryEntry usage type from its legacy key and value."""
    lower = key.lower()
    if "cache" in lower: return "cache"
    if "session" in lower: return "session"
    if "queue" in lower: return "queue"
    if "lock" in lower: return "lock"
    if "context" in lower: return "context"
    if lower.endswith(("count", "hits", "misses", "_total")) or "counter" in lower: return "counter"
    return "state"

def parse_memory_value(raw: str) -> tuple[object, str]:
    """Parse a legacy value literal and return the value plus its JSON type name."""
    text = raw.strip()
    if text in ("true", "false"): return text == "true", "bool"
    if text == "null": return None, "null"
    if re.fullmatch(r"-?\d+", text): return int(text), "int"
    if re.fullmatch(r"-?\d+\.\d+", text): return float(text), "float"
    if text.startswith(("{", "[", '"')):
        try: value = json.loads(text); return value, type(value).__name__
        except ValueError:
            if text.startswith(("{", "[")): raise ValueError("invalid JSON literal")
    if len(text) > 1 and text[0] == text[-1] == "'": return text[1:-1], "str"
    return text, "str"

def parse_memory_line(line: str, line_no: int = 0) -> MemoryEntry | None:
    """Parse one legacy bold key bullet into a MemoryEntry."""
    match = BOLD_ENTRY.match(line.strip())
    if not match: return None
    key = match.group("key").strip(); rest = match.group("rest").strip(); description = ""
    comment = re.search(r"\s+#\s*(.*)$", rest)
    if comment:
        description = comment.group(1).strip(); rest = rest[:comment.start()].strip()
    else:
        split = re.search(r"\s{2,}", rest)
        if split:
            description = rest[split.end():].strip().lstrip("#").strip(); rest = rest[:split.start()].strip()
    return MemoryEntry(key=key, type=infer_entry_type(key, rest), ttl="5m", scope="module",
                       description=description, value=rest, line=line_no)

def _entry_from_mapping(data: dict[str, object], line: int) -> tuple[MemoryEntry | None, list[Diagnostic]]:
    diagnostics = [Diagnostic("E_ENTRY_FIELD", "error", f"Unknown memory entry field: {key}", line)
                   for key in sorted(set(data) - set(ENTRY_FIELDS))]
    if "key" not in data:
        diagnostics.append(Diagnostic("E_REQUIRED", "error", "Memory entry is missing a key", line))
        return None, diagnostics
    entry = MemoryEntry(key=str(data.get("key", "")).strip(), type=str(data.get("type", "state")).lower() or "state",
                        ttl=data.get("ttl", "5m"), scope=str(data.get("scope", "module")).lower(),
                        description=str(data.get("description", "")), line=line)
    return entry, diagnostics

def _config_from_mapping(data: dict[str, object], line: int) -> tuple[MemoryConfig, list[Diagnostic]]:
    diagnostics = [Diagnostic("E_CONFIG_FIELD", "error", f"Unknown memory config field: {key}", line)
                   for key in sorted(set(data) - set(CONFIG_FIELDS))]
    if data.get("type") not in (None, "memory-config"):
        diagnostics.append(Diagnostic("E_CONFIG_TYPE", "error", f"Invalid memory config type: {data.get('type')}", line))
    encryption = data.get("encryption", False)
    if isinstance(encryption, str): encryption = encryption.lower() in ("true", "yes", "1")
    config = MemoryConfig(backend=str(data.get("backend", "")).lower(), scope=str(data.get("scope", "module")).lower(),
                          ttl=data.get("ttl"), max_size=str(data.get("max_size", "")), format=str(data.get("format", "json")).lower(),
                          eviction=str(data.get("eviction", "lru")).lower(), persistence=str(data.get("persistence", "none")).lower(),
                          encryption=bool(encryption), compression=str(data.get("compression", "none")).lower(),
                          description=str(data.get("description", "")), line=line)
    return config, diagnostics

def _yaml_scalar(value: str) -> object:
    text = value.strip()
    if text in ("true", "false"): return text == "true"
    if text in ("null", "~", ""): return None
    if len(text) > 1 and text[0] == text[-1] and text[0] in "\"'": return text[1:-1]
    if re.fullmatch(r"-?\d+", text): return int(text)
    if re.fullmatch(r"-?\d+\.\d+", text): return float(text)
    if text.startswith(("[", "{")): return json.loads(text)
    return text

def _parse_flat_yaml(text: str) -> dict[str, object]:
    data: dict[str, object] = {}
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line: continue
        if ":" not in line or line.startswith("- "): raise ValueError("flat mapping expected")
        key, _, value = line.partition(":"); data[key.strip()] = _yaml_scalar(value)
    return data

def _load_structured(language: str, text: str, line: int) -> tuple[object, list[Diagnostic]]:
    try:
        if language == "json": return json.loads(text), []
        if language == "toml": return tomllib.loads(text), []
        if language == "yaml": return _parse_flat_yaml(text), []
    except (ValueError, TypeError) as error:
        return None, [Diagnostic("E_JSON" if language == "json" else "E_STRUCT", "error", f"Invalid {language} block: {error}", line)]
    return None, [Diagnostic("E_STRUCT", "error", f"Unsupported structured language: {language or '(none)'}", line)]

def _json_diagnostics(data: object, line: int) -> list[Diagnostic]:
    diagnostics = [Diagnostic("E_SECRET", "error", f"Sensitive key in JSON sample: {key}", line) for key in check_secrets(data)]
    def walk(value: object) -> None:
        if isinstance(value, list):
            if value and not validate_type_consistency(value):
                diagnostics.append(Diagnostic("E_TYPE_CONSISTENCY", "error", "JSON array has mixed element types", line))
            for item in value: walk(item)
        elif isinstance(value, dict):
            for item in value.values(): walk(item)
    walk(data)
    return diagnostics

def parse_memory_table(headers: list[str], rows: list[tuple[int, list[str]]]) -> tuple[list[MemoryEntry], list[MemoryConfig], list[Diagnostic]]:
    """Parse a memory table as entries or configuration records."""
    index = {name.strip().lower(): pos for pos, name in enumerate(headers)}
    entries: list[MemoryEntry] = []; configs: list[MemoryConfig] = []; diagnostics: list[Diagnostic] = []
    is_config = "backend" in index or {"setting", "value"} <= set(index)
    if not is_config and "key" not in index:
        return [], [], [Diagnostic("E_TABLE", "error", "Memory table requires Key, Backend, or Setting/Value columns", 0)]
    for line_no, cells in rows:
        if len(cells) != len(headers) or not any(cells):
            diagnostics.append(Diagnostic("E_TABLE_ROW", "error", "Memory table row column count mismatch", line_no)); continue
        record = {headers[pos].strip().lower(): cells[pos].strip() for pos in range(len(headers))}
        if is_config:
            if "setting" in record: record = {record["setting"].lower(): record.get("value", "")}
            config, diags = _config_from_mapping(record, line_no); configs.append(config); diagnostics.extend(diags)
        else:
            entry, diags = _entry_from_mapping({key: value for key, value in record.items() if key in ENTRY_FIELDS}, line_no)
            diagnostics.extend(diags)
            if entry is not None: entries.append(entry)
    return entries, configs, diagnostics
```

```python
def _validate_memory_entry(entry: MemoryEntry) -> list[Diagnostic]:
    out: list[Diagnostic] = []; line = entry.line
    if not validate_key(entry.key):
        code = "E_RESERVED" if keyword.iskeyword(entry.key) else "E_KEY"
        out.append(Diagnostic(code, "error", f"Invalid memory key: {entry.key!r}", line))
    if any(word in entry.key.lower() for word in SECRET_WORDS):
        out.append(Diagnostic("E_SECRET", "error", f"Sensitive key must not be stored in memory: {entry.key}", line))
    if entry.type not in ENTRY_TYPES: out.append(Diagnostic("E_ENTRY_TYPE", "error", f"Invalid memory entry type: {entry.type}", line))
    if not validate_ttl(entry.ttl): out.append(Diagnostic("E_TTL", "error", f"Invalid TTL: {entry.ttl!r}", line))
    if entry.scope not in ENTRY_SCOPES: out.append(Diagnostic("E_SCOPE", "error", f"Invalid memory entry scope: {entry.scope}", line))
    if not entry.description.strip(): out.append(Diagnostic("W_DESCRIPTION", "warning", f"Memory entry {entry.key} has no description", line))
    elif len(entry.description) > 256: out.append(Diagnostic("E_DESCRIPTION", "error", f"Description for {entry.key} exceeds 256 characters", line))
    if entry.value and entry.value.strip().startswith(("{", "[")) and not validate_json(entry.value):
        out.append(Diagnostic("E_JSON", "error", f"Invalid JSON literal for {entry.key}", line))
    if entry.type in ("cache", "session") and entry.ttl is None:
        out.append(Diagnostic("W_NO_TTL", "warning", f"{entry.type} entry {entry.key} has no expiry", line))
    return out

def _validate_config(config: MemoryConfig) -> list[Diagnostic]:
    out: list[Diagnostic] = []; line = config.line
    if config.backend not in BACKENDS: out.append(Diagnostic("E_BACKEND", "error", f"Invalid memory backend: {config.backend!r}", line))
    if config.scope not in CONFIG_SCOPES: out.append(Diagnostic("E_SCOPE", "error", f"Invalid memory config scope: {config.scope}", line))
    if not validate_ttl(config.ttl): out.append(Diagnostic("E_TTL", "error", f"Invalid config TTL: {config.ttl!r}", line))
    if config.max_size and not MAX_SIZE_RE.match(config.max_size): out.append(Diagnostic("E_MAX_SIZE", "error", f"Invalid max_size: {config.max_size}", line))
    if config.format not in FORMATS: out.append(Diagnostic("E_FORMAT", "error", f"Invalid memory format: {config.format}", line))
    if config.eviction not in EVICTIONS: out.append(Diagnostic("E_EVICTION", "error", f"Invalid eviction policy: {config.eviction}", line))
    if config.persistence not in PERSISTENCE: out.append(Diagnostic("E_PERSISTENCE", "error", f"Invalid persistence mode: {config.persistence}", line))
    if config.compression not in COMPRESSIONS: out.append(Diagnostic("E_COMPRESSION", "error", f"Invalid compression: {config.compression}", line))
    if not isinstance(config.encryption, bool): out.append(Diagnostic("E_ENCRYPTION", "error", "Encryption flag must be boolean", line))
    if len(config.description) > 256: out.append(Diagnostic("E_DESCRIPTION", "error", "Config description exceeds 256 characters", line))
    return out

def validate_memory(memory: dict[str, object] | list[MemoryEntry] | tuple[MemoryEntry, ...]) -> list[Diagnostic]:
    """Validate a legacy memory mapping or a sequence of MemoryEntry records."""
    if isinstance(memory, dict):
        diagnostics: list[Diagnostic] = []
        for key in memory:
            if not validate_key(key):
                code = "E_RESERVED" if keyword.iskeyword(key) else "E_KEY"
                diagnostics.append(Diagnostic(code, "error", f"Invalid memory key: {key!r}"))
        for key in check_secrets(memory):
            diagnostics.append(Diagnostic("E_SECRET", "error", f"Sensitive key must not be stored in memory: {key}"))
        for key, value in memory.items():
            if isinstance(value, list) and not validate_type_consistency(value):
                diagnostics.append(Diagnostic("E_TYPE_CONSISTENCY", "error", f"Mixed element types in {key}"))
            if isinstance(value, (dict, list)) and not check_circular_refs(value):
                diagnostics.append(Diagnostic("E_CIRCULAR", "error", f"Circular reference in {key}"))
        return diagnostics
    return validate_memory_records(list(memory))

def validate_memory_configs(configs: list[MemoryConfig]) -> list[Diagnostic]:
    """Validate MemoryConfig records."""
    diagnostics: list[Diagnostic] = []
    for config in configs: diagnostics.extend(_validate_config(config))
    return diagnostics

def validate_memory_records(entries: list[MemoryEntry], configs: list[MemoryConfig] | None = None) -> list[Diagnostic]:
    """Validate memory entries, duplicates, size-limit hints, and configs."""
    diagnostics: list[Diagnostic] = []; seen: set[str] = set(); keys = {entry.key for entry in entries}
    config_list = configs or []
    for entry in entries:
        diagnostics.extend(_validate_memory_entry(entry))
        if entry.key in seen: diagnostics.append(Diagnostic("E_DUPLICATE", "error", f"Duplicate memory key: {entry.key}", entry.line))
        seen.add(entry.key)
    for config in config_list: diagnostics.extend(_validate_config(config))
    has_limit = any(config.max_size for config in config_list) or any(key.startswith("max_") or key.endswith("_limit") for key in keys)
    if entries and not has_limit:
        for entry in entries:
            if entry.type in ("cache", "queue") or entry.value.strip() in ("{}", "[]"):
                diagnostics.append(Diagnostic("W_SIZE_LIMIT", "warning", f"Collection {entry.key} has no documented size limit", entry.line))
    return diagnostics

def normalize_memory(entries: list[MemoryEntry] | dict[str, object]) -> list[MemoryEntry]:
    """Trim, default, and deduplicate memory entries in declaration order."""
    items = [MemoryEntry(key=str(key), type=infer_entry_type(str(key), str(value)), value=str(value)) for key, value in entries.items()] if isinstance(entries, dict) else entries
    result: list[MemoryEntry] = []; seen: set[str] = set()
    for entry in items:
        clean = replace(entry, key=entry.key.strip(), type=(entry.type or "state").strip().lower(),
                        ttl="5m" if entry.ttl in ("", None) and entry.type not in ("cache",) else entry.ttl,
                        scope=(entry.scope or "module").strip().lower(), description=" ".join(entry.description.split()).strip(),
                        value=entry.value.strip())
        if clean.key not in seen:
            seen.add(clean.key); result.append(clean)
    return result

def document_memory(memory: dict[str, object] | list[MemoryEntry], configs: list[MemoryConfig] | None = None) -> str:
    """Render deterministic Markdown documentation for memory config and entries."""
    entries = normalize_memory(memory); lines = ["# Persistent Memory", ""]
    for config in configs or []:
        ttl = config.ttl if config.ttl is not None else "none"
        lines += ["## Configuration", "", f"- **backend**: {config.backend or 'unspecified'}", f"- **scope**: {config.scope}",
                  f"- **ttl**: {ttl}", f"- **max_size**: {config.max_size or 'unspecified'}", f"- **format**: {config.format}",
                  f"- **eviction**: {config.eviction}", f"- **persistence**: {config.persistence}",
                  f"- **encryption**: {str(config.encryption).lower()}", f"- **compression**: {config.compression}", ""]
    if entries:
        lines += ["## Entries", ""]
        for entry in entries:
            value = f" = {entry.value}" if entry.value else ""; desc = f" - {entry.description}" if entry.description else ""
            lines.append(f"- **{entry.key}** (type={entry.type}, ttl={entry.ttl}, scope={entry.scope}){value}{desc}")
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

def _parse_section(lines: list[tuple[int, str]]) -> tuple[list[MemoryEntry], list[MemoryConfig], list[Diagnostic]]:
    entries: list[MemoryEntry] = []; configs: list[MemoryConfig] = []; diagnostics: list[Diagnostic] = []
    inline_config: dict[str, object] = {}; inline_line = 0
    def flush_inline() -> None:
        nonlocal inline_config
        if inline_config:
            config, diags = _config_from_mapping(dict(inline_config), inline_line)
            configs.append(config); diagnostics.extend(diags); inline_config = {}
    index, fence_lang, fence_start, fence_lines = 0, None, 0, []
    while index < len(lines):
        lineno, line = lines[index]; stripped = line.strip()
        if fence_lang is not None:
            if not stripped.startswith("```"):
                fence_lines.append(line); index += 1; continue
            payload, diags = _load_structured(fence_lang, "\n".join(fence_lines), fence_start); diagnostics.extend(diags)
            if isinstance(payload, dict) and isinstance(payload.get("memory"), dict) and "backend" in payload["memory"]:
                payload = payload["memory"]
            if isinstance(payload, dict) and ("backend" in payload or payload.get("type") == "memory-config"):
                config, cdiags = _config_from_mapping(payload, fence_start); configs.append(config); diagnostics.extend(cdiags)
            elif isinstance(payload, dict) and "entries" in payload:
                items = payload.get("entries") if isinstance(payload.get("entries"), list) else []
                for item in items:
                    if isinstance(item, dict):
                        entry, ediags = _entry_from_mapping(item, fence_start); diagnostics.extend(ediags)
                        if entry is not None: entries.append(entry)
            elif isinstance(payload, list) and all(isinstance(item, dict) for item in payload):
                for item in payload:
                    entry, ediags = _entry_from_mapping(item, fence_start); diagnostics.extend(ediags)
                    if entry is not None: entries.append(entry)
            elif payload is not None: diagnostics.extend(_json_diagnostics(payload, fence_start))
            fence_lang = None
        elif stripped.startswith("```"):
            opening = FENCE_OPEN.match(line); fence_lang, fence_start, fence_lines = (opening.group("lang") if opening else ""), lineno, []
        elif stripped.startswith("|") and index + 1 < len(lines) and TABLE_SEPARATOR.match(lines[index + 1][1]):
            headers, rows, index = [cell.strip() for cell in line.strip().strip("|").split("|")], [], index + 2
            while index < len(lines) and lines[index][1].strip().startswith("|"):
                rows.append((lines[index][0], [cell.strip() for cell in lines[index][1].strip().strip("|").split("|")])); index += 1
            tentries, tconfigs, tdiags = parse_memory_table(headers, rows)
            entries.extend(tentries); configs.extend(tconfigs); diagnostics.extend(tdiags); continue
        elif stripped:
            config_match = CONFIG_LINE.match(line)
            entry = parse_memory_line(line, lineno)
            if config_match:
                flush_inline(); inline_config[config_match.group(0).split(":", 1)[0].strip()] = _yaml_scalar(config_match.group("value")); inline_line = lineno
            elif entry is not None:
                flush_inline(); entries.append(entry)
        index += 1
    flush_inline()
    return entries, configs, diagnostics

def extract_memory(content: str) -> list[MemoryEntry]:
    """Extract memory entries from the Memory section of a module."""
    return _parse_section(_extract_section(content))[0]

def analyze_memory(content: str) -> MemoryReport:
    """Extract and validate the Memory section of a module."""
    if SECTION_HEADING.search(content) is None:
        return MemoryReport((), (), (Diagnostic("E_MISSING_SECTION", "error", "Module has no Memory section"),))
    entries, configs, parse_diagnostics = _parse_section(_extract_section(content))
    diagnostics = list(parse_diagnostics)
    if not entries and not configs:
        diagnostics.append(Diagnostic("E_EMPTY", "error", "Memory section declares no entries or configuration"))
    diagnostics.extend(validate_memory_records(entries, configs))
    return MemoryReport(tuple(entries), tuple(configs), tuple(diagnostics))
```

## Tests

### Input

```yaml
content: |
  ## Memory

  - **state**: idle  # Current module state
  - **request_count**: 0  # Total requests processed
  - **max_history**: 1000  # Maximum history entries
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

```python
def test_keys_json_secrets_and_helpers():
    assert validate_key("user_count") and not validate_key("userCount") and not validate_key("class")
    assert validate_json('{"a": 1}') and validate_json([1, 2]) and not validate_json("{bad")
    assert check_secrets({"state": 1, "api_key": "x", "nested": {"refresh_token": 2}}) == ["api_key", "refresh_token"]
    assert validate_type_consistency([1, 2, 3]) and not validate_type_consistency([1, "2"])
    assert validate_size([1, 2], 2) and validate_required_fields({"a": 1}, ["a"])
    assert validate_default(0, int) and not validate_default("0", int)
    cycle: dict[str, object] = {}; cycle["self"] = cycle
    assert not check_circular_refs(cycle) and check_circular_refs({"a": [1, {"b": 2}]})
def test_parse_legacy_entries_and_values():
    entry = parse_memory_line("- **cache**: {}  # Response cache", 3)
    assert entry.key == "cache" and entry.type == "cache" and entry.value == "{}" and entry.description == "Response cache"
    state = parse_memory_line("- **state**: idle  Current module state", 4)
    assert state.type == "state" and state.value == "idle" and state.description == "Current module state"
    assert parse_memory_value("true") == (True, "bool") and parse_memory_value("0") == (0, "int")
    assert parse_memory_value("null") == (None, "null") and parse_memory_value('{"a": 1}')[1] == "dict"
    assert validate_ttl("5m") and validate_ttl("1w") and validate_ttl(-1) and validate_ttl(None)
    assert not validate_ttl("5x") and not validate_ttl(-2)
def test_extract_blocks_tables_and_config():
    content = ("## Memory\n\n- **state**: idle  # Current state\n- **max_items**: 10  # Limit\n\n"
               "```json\n{\"type\": \"memory-config\", \"backend\": \"redis\", \"scope\": \"session\", "
               "\"ttl\": \"30m\", \"max_size\": \"256MB\", \"format\": \"json\", \"eviction\": \"lru\", "
               "\"encryption\": true, \"description\": \"Session cache\"}\n```\n\n"
               "| Key | Type | TTL | Scope | Description |\n|-----|------|-----|-------|-------------|\n"
               "| search_results | cache | 5m | request | Cached results |\n\n"
               "```toml\n[memory]\nbackend = \"file\"\n```\n")
    report = analyze_memory(content)
    assert report.valid and len(report.entries) == 3 and report.configs[0].backend == "redis"
    assert report.configs[0].encryption is True and report.entries[2].scope == "request"
    assert report.configs[1].backend == "file" and report.configs[1].scope == "module"
    yaml_report = analyze_memory("## Memory\n\n```yaml\nbackend: memory\nscope: tenant\nttl: 1h\nmax_size: 10MB\n```\n")
    assert yaml_report.valid and yaml_report.configs[0].scope == "tenant"
def test_validation_diagnostics():
    bad = ("## Memory\n\n- **Bad-Key**: 1  # Bad\n- **password**: hidden  # Secret\n"
           "- **class**: 1  # Reserved\n- **cache**: {bad  # Broken JSON\n")
    codes = {item.code for item in analyze_memory(bad).diagnostics}
    assert {"E_KEY", "E_SECRET", "E_RESERVED", "E_JSON"} <= codes
    config = MemoryConfig(backend="ftp", scope="galaxy", ttl="5x", max_size="lots", format="xml", eviction="mru", persistence="sometimes", compression="zip")
    assert {"E_BACKEND", "E_SCOPE", "E_TTL", "E_MAX_SIZE", "E_FORMAT", "E_EVICTION", "E_PERSISTENCE", "E_COMPRESSION"} <= {item.code for item in validate_memory_configs([config])}
    jbad = analyze_memory("## Memory\n\n```json\n{\"items\": [1, \"two\"], \"api_token\": 1}\n```\n")
    assert {"E_TYPE_CONSISTENCY", "E_SECRET"} <= {item.code for item in jbad.diagnostics}
    assert {"E_DUPLICATE"} <= {item.code for item in validate_memory_records([MemoryEntry("count", description="a"), MemoryEntry("count", description="b")])}
def test_normalize_document_and_analysis():
    content = "## Memory\n\n- **state**: idle  # Current state\n- **max_items**: 10  # Limit\n- **request_count**: 0  # Counter\n"
    report = analyze_memory(content)
    assert report.valid and report.diagnostics == ()
    entries = normalize_memory(list(report.entries) + [report.entries[0]])
    assert [entry.key for entry in entries] == ["state", "max_items", "request_count"]
    docs = document_memory(entries, [MemoryConfig(backend="redis", scope="session", ttl="30m", max_size="256MB", encryption=True)])
    assert "Persistent Memory" in docs and "**backend**: redis" in docs and "**state**" in docs
    assert validate_memory({"state": "idle", "count": 0}) == [] and validate_memory({"Bad": 1})[0].code == "E_KEY"
    assert not analyze_memory("# Module\n\n## Purpose\n\nText.\n").valid
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} memory tests passed")
```

## Examples

### Simple state and cache

```markdown
## Memory

- **state**: idle  # Current module state
- **request_count**: 0  # Total requests processed
- **cache**: {}  # Response cache
- **cache_ttl**: 300  # Cache TTL in seconds
- **max_cache_entries**: 1000  # Maximum cached responses
```

### Structured configuration and entry table

```json
{
  "type": "memory-config",
  "backend": "redis",
  "scope": "session",
  "ttl": "30m",
  "max_size": "256MB",
  "format": "json",
  "eviction": "lru",
  "persistence": "write-through",
  "encryption": true,
  "compression": "gzip"
}
```

```markdown
## Memory

| Key | Type | TTL | Scope | Description |
|-----|------|-----|-------|-------------|
| search_results | cache | 5m | request | Cached search results |
| user_context | session | 1h | user | Per-user session state |
| request_count | counter | 1d | module | Total requests processed |
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse legacy bold keys, values, comments, and JSON samples | test_parse_legacy_entries_and_values | Required |
| Standard | Validate keys, secrets, TTLs, JSON, duplicates, and enums | test_validation_diagnostics | Required |
| Strict | Parse config and entry tables, JSON, TOML, and YAML blocks | test_extract_blocks_tables_and_config | Required |
| Extended | Normalize entries, merge duplicates, and render documentation | test_normalize_document_and_analysis | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Invalid key | CamelCase, hyphen, or reserved Python word | `E_KEY` or `E_RESERVED` diagnostic | Rename with snake_case and avoid language keywords |
| Secret in memory | Key contains password, secret, token, key, credential, or private | `E_SECRET` diagnostic | Store a reference or vault identifier instead of the value |
| Broken JSON value | Legacy object or array literal is malformed | `E_JSON` diagnostic | Fix quoting, commas, or use an empty object or array |
| Invalid TTL | Bad duration unit or integer below -1 | `E_TTL` diagnostic | Use `30s`, `5m`, `2h`, `1d`, `1w`, `-1`, or null |
| Bad config enum | Unknown backend, scope, format, eviction, persistence, compression | E_BACKEND, E_SCOPE, E_FORMAT, E_EVICTION, E_PERSISTENCE, E_COMPRESSION | Use schema enums |
| Mixed array types | JSON array combines primitives of different types | `E_TYPE_CONSISTENCY` diagnostic | Normalize elements to one type or document tuple objects |
| Missing size limit | Collection has no max key or config max_size | `W_SIZE_LIMIT` warning | Add a max_ key, limit key, or config max_size value |
| Missing section | Module lacks an `## Memory` heading | `E_MISSING_SECTION` diagnostic | Add the section or remove stateful declarations |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Legacy entry | `- **key**: value  # Description` | Bold key, value literal, optional comment or two-space description |
| Structured entry | Markdown table with a Key column | Entry types: cache, state, session, context, queue, counter, lock |
| Config block | JSON, TOML, or flat YAML mapping | Backend, scope, ttl, max_size, format, eviction, persistence, encryption, compression |
| Config scopes | request, session, module, global, user, tenant, isolated | Entry scopes exclude tenant and isolated |
| TTL forms | `30s`, `5m`, `2h`, `1d`, `1w`, integer seconds, `-1`, `null` | Null means no expiry |
| Backends | memory, redis, memcached, sqlite, postgresql, file, s3, gcs, azure-blob, dynamodb, elasticsearch, none | Matches schema enum |
| Policies | lru, lfu, fifo, random, ttl, none; none, write-through, write-behind, write-around | Eviction and persistence enums |
| Key diagnostics | E_KEY, E_RESERVED, E_SECRET, E_JSON, E_TTL, E_DUPLICATE | Stable codes with source line numbers |

## Related Modules

- [Inputs](./inputs.mam): Input values validated before memory updates.
- [Outputs](./outputs.mam): Outputs derived from persisted state.
- [Permissions](./permissions.mam): Memory permission grants for storage access.
- [Tests](./tests.mam): Test section conventions for memory scenarios.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Memory Section Reference](./memory.md): Detailed syntax, examples, and FAQ.
- [Memory JSON Schema](../schema/sections/memory.schema.json): Structured section schema.
- [MAM Section Grammar](../grammar/section-grammar.bnf): Section grammar overview.
