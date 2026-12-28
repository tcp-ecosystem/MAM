---
# MAM Metadata
id: custom-section
name: Custom Section
version: 2.0.0
type: plugin

author: MAM Examples

description: >
  Adds a custom diagram section type for Mermaid content with deterministic
  registration, structural validation, host API compatibility checks, and
  markdown or HTML rendering.

license: MIT

runtime:
  language: typescript
  version: ">=5.0"

tags:
  - plugin
  - section
  - diagram
  - mermaid
  - renderer
  - example

dependencies: []

capabilities:
  - register-section
  - validate-section
  - render-section

permissions:
  filesystem:
    - read
---

# Custom Section

## Purpose

MAM modules are markdown documents with a typed section model. This plugin
extends that model with a custom diagram section that accepts Mermaid source,
validates it before any renderer sees it, and produces deterministic markdown or
HTML-like output.

The plugin maintains an isolated section type registry. Each registered type
declares a canonical lowercase name, optional aliases, a human description, an
owner, a host API compatibility range, and the Mermaid diagram kinds it accepts.
Registration is atomic: duplicate names, alias collisions, reserved headings,
unknown diagram kinds, or malformed host ranges leave the registry unchanged.
Validation reports stable diagnostics with codes, severities, and source
positions instead of raising on bad content. Rendering first runs validation and
refuses to emit output for invalid content, guaranteeing that downstream
renderers receive only normalized Mermaid source.

The reference implementation below is pure Python 3.12 standard library code.
It performs no network or filesystem I/O, reads no environment variables, and is
deterministic for identical registry state and inputs.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| name | string | No | `diagram` | Canonical section name matching `[a-z][a-z0-9-]*` |
| aliases | list | No | `[]` | Alternative lowercase names resolving to the canonical section |
| description | string | No | empty | Single-line summary, at most 200 characters |
| owner | string | No | `custom-section` | Plugin or extension identifier that owns the section |
| host_api_range | string | No | `>=1.0.0 <2.0.0` | Comparator range for host API compatibility |
| diagram_kinds | list | No | all known kinds | Allowed Mermaid diagram kinds for this section |
| content | string | Yes | - | Mermaid source to validate or render |
| output_format | string | No | `markdown` | Render format, either `markdown` or `html` |
| host_api_version | string | No | `1.4.0` | Host API version used for compatibility checks |

All list inputs must be lists or tuples of strings. Boolean, numeric, or null
values are rejected with a structured error.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `registered` after successful registration |
| section | object | Stored descriptor with aliases, kinds, and compatibility flag |
| registry_size | int | Number of canonical sections after a mutation |
| valid | boolean | `true` when no error-severity diagnostic was produced |
| diagnostics | list | Ordered objects with code, severity, message, line, column |
| diagram_kind | string or null | Detected Mermaid kind, null when no header was found |
| node_count | int | Deterministic count of nodes or sequence participants |
| edge_count | int | Deterministic count of edges or interactions |
| line_count | int | Number of normalized content lines |
| format | string | Confirmed render format |
| output | string | Deterministic markdown or HTML-like rendering |
| digest | string | `sha256:` prefixed digest of normalized Mermaid content |

Errors raised by the plugin carry `code`, `message`, `field`, and optional
`details`; `to_dict()` returns a JSON-serializable representation.

## Capabilities

### register-section

Register a custom section type with a canonical name, optional aliases,
description, owner, host API range, and allowed diagram kinds. Validation runs
in full before any registry entry is written. The returned descriptor is a
defensive copy and reports whether the current host API satisfies the range.

### validate-section

Resolve a section name or alias, check host compatibility, detect the Mermaid
diagram header, verify the kind is allowed, scan for control characters, tabs,
unsafe markup, and unbalanced delimiters, compute node and edge statistics, and
return a structured result without mutating the registry or input.

### render-section

Validate the content and render it to deterministic markdown or HTML-like
output. Markdown output wraps the normalized Mermaid source in a fenced
`mermaid` block preceded by a metadata comment. HTML-like output escapes all
content and attributes. Invalid content raises `SectionPluginError` with code
`invalid_section` and the collected diagnostics in `details`.

## Section Definition Model

A stored `SectionType` is immutable and contains `name`, sorted unique `aliases`,
trimmed single-line `description`, `owner`, `host_api_range`, and sorted
`diagram_kinds`. The known diagram kinds are `flowchart`, `sequence`, `class`,
`state`, `er`, `gantt`, `pie`, `journey`, `gitgraph`, `mindmap`, `timeline`,
`quadrant`, `xychart`, `block`, and `c4`.

## Discovery and Hook Contract

The host discovers the plugin through its declared capabilities. At load time the
host calls `register-section` for the default `diagram` section and binds the
descriptor to the section pipeline. The plugin hooks into three lifecycle
points: registration returns a descriptor or structured error; validation
receives raw content and returns diagnostics plus statistics; rendering runs
only after validation succeeds and returns output with its content digest.

Validation and rendering resolve aliases to the canonical name. An alias is
removed only together with its canonical section. Removing the last section in a
registry leaves the alias index empty and permits clean re-registration.

## Host Compatibility and Permissions

Every section declares a comparator range over `MAJOR.MINOR.PATCH` versions.
Supported comparators are `>=`, `>`, `<=`, `<`, and `=`. Range syntax is checked
at registration; compatibility with a concrete host version is evaluated during
registration reporting, listing, validation, and rendering. An incompatible
host produces a diagnostic with code `host_incompatible` and severity `error`
rather than running a renderer.

Declared plugin permissions are `filesystem: read` for discovering module
content. The reference implementation does not touch the filesystem. It never
writes files, opens sockets, reads environment variables, or spawns processes.

## Rules

- Canonical names and aliases match `^[a-z][a-z0-9-]*$` and cannot reuse
  reserved built-in headings such as `purpose`, `rules`, or `workflow`.
- Re-registering an existing canonical name raises `duplicate_section`.
- An alias matching an existing canonical name or alias raises `alias_conflict`.
- A new canonical name matching an existing alias raises `name_conflicts_with_alias`.
- Duplicate aliases within one registration, or an alias equal to its own
  canonical name, raise `duplicate_alias`.
- Host ranges accept only version comparators with three-part versions. Empty
  ranges, missing versions, or stray tokens raise `invalid_host_api_range`.
- Content normalization converts CRLF and CR to LF, strips trailing whitespace
  per line, and trims leading and trailing blank lines.
- The first non-blank, non-comment line must be a recognized Mermaid header;
  otherwise validation reports `missing_diagram_header`.
- Tabs, control characters, and lines longer than 300 characters produce error
  diagnostics with source positions.
- Markup containing `<script`, `javascript:`, `onerror=`, or `onload=` is
  rejected with `unsafe_content` so unsafe HTML is never emitted.
- Delimiters must balance outside quoted labels; ER diagrams treat crow's foot
  braces as syntax. Flowcharts with statements but no edges yield a warning.
- Diagnostics are sorted by line, column, code, and message. `valid` is true
  only when no diagnostic has severity `error`.
- Rendering is deterministic and never bypasses validation. No capability
  performs network, filesystem, clock, random, or environment access.

## Workflow

```mermaid
flowchart TD
    A[Host loads plugin] --> B[register_section]
    B --> C{name alias range kinds valid}
    C -->|no| X[raise SectionPluginError atomically]
    C -->|yes| D[store SectionType and alias index]
    D --> E[validate_section]
    E --> F{section resolved}
    F -->|no| Y[raise unknown_section]
    F -->|yes| G[check host range and scan content]
    G --> H[detect Mermaid header and kind]
    H --> I{header found and kind allowed}
    I -->|no| K[record error diagnostic]
    I -->|yes| L[check delimiters and safety and stats]
    K --> M[sort diagnostics and compute digest]
    L --> M
    M --> N{any error severity}
    N -->|no| O[valid true]
    N -->|yes| P[valid false]
    O --> Q[render_section]
    Q --> R{format supported and validation valid}
    R -->|no| Z[raise invalid_section or unsupported_format]
    R -->|yes| S[emit markdown or escaped HTML and digest]
```

## Python

```python
from __future__ import annotations

import hashlib
import html
import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

PLUGIN_ID = "custom-section"
PLUGIN_CAPABILITIES = ("register-section", "validate-section", "render-section")
HOST_API_VERSION, DEFAULT_HOST_API_RANGE = "1.4.0", ">=1.0.0 <2.0.0"
SUPPORTED_FORMATS = ("markdown", "html")
FENCE = chr(96) * 3
MAX_CONTENT_CHARS, MAX_LINE_CHARS, MAX_DESCRIPTION_CHARS = 20000, 300, 200

SECTION_NAME_RE = re.compile(r"^[a-z][a-z0-9-]*$")
OWNER_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
CONSTRAINT_RE = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")
RESERVED_SECTIONS = frozenset({
    "purpose", "inputs", "outputs", "capabilities", "rules", "workflow",
    "python", "tests", "examples", "conformance", "failure-modes",
    "quick-reference", "related-modules", "references", "metadata",
})
KNOWN_DIAGRAM_KINDS = (
    "block", "c4", "class", "er", "flowchart", "gantt", "gitgraph", "journey",
    "mindmap", "pie", "quadrant", "sequence", "state", "timeline", "xychart",
)
HEADER_PATTERNS: Tuple[Tuple[str, re.Pattern[str]], ...] = (
    ("flowchart", re.compile(r"^(?:flowchart|graph)\s+(?:TD|TB|BT|RL|LR)$")),
    ("sequence", re.compile(r"^sequenceDiagram$")),
    ("class", re.compile(r"^classDiagram(?:-v2)?$")),
    ("state", re.compile(r"^stateDiagram(?:-v2)?$")),
    ("er", re.compile(r"^erDiagram$")),
    ("gantt", re.compile(r"^gantt$")),
    ("pie", re.compile(r"^pie(?:\s+showData)?$")),
    ("journey", re.compile(r"^journey$")),
    ("gitgraph", re.compile(r"^gitGraph$")),
    ("mindmap", re.compile(r"^mindmap$")),
    ("timeline", re.compile(r"^timeline$")),
    ("quadrant", re.compile(r"^quadrantChart$")),
    ("xychart", re.compile(r"^xychart-beta$")),
    ("block", re.compile(r"^block-beta$")),
    ("c4", re.compile(r"^C4(?:Context|Container|Component|Dynamic|Deployment)$")),
)
UNSAFE_MARKERS = ("<script", "javascript:", "onerror=", "onload=")
FLOW_EDGE_RE = re.compile(r"<-->|-->|---|-\.->|==>|--o|--x|~~~")
FLOW_ID_RE = re.compile(r"\b[A-Za-z_][A-Za-z0-9_-]*\b")
FLOW_LABEL_RE = re.compile(r"\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|\|[^|]*\|")
FLOW_KEYWORDS = frozenset({
    "flowchart", "graph", "subgraph", "end", "style", "classDef", "class",
    "click", "linkStyle", "direction", "TD", "TB", "BT", "RL", "LR",
})
SEQ_MSG_RE = re.compile(
    r"^\s*([A-Za-z0-9_]+)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*([A-Za-z0-9_]+)\s*:"
)
SEQ_PARTICIPANT_RE = re.compile(r"^\s*(?:participant|actor)\s+([A-Za-z0-9_]+)\b")
BRACKET_PAIRS = {")": "(", "]": "[", "}": "{"}


class SectionPluginError(ValueError):
    """Structured plugin error with a stable code and optional details."""

    def __init__(self, code: str, message: str, *, field: Optional[str] = None,
                 details: Optional[Dict[str, Any]] = None) -> None:
        self.code, self.message, self.field = code, message, field
        self.details = dict(details or {})
        super().__init__(f"{code}: {message}")

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "field": self.field,
                "details": dict(self.details)}


@dataclass(frozen=True)
class Diagnostic:
    """A single validation finding with a stable code and severity."""

    code: str
    severity: str
    message: str
    line: int = 0
    column: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "severity": self.severity, "message": self.message,
                "line": self.line, "column": self.column}


def parse_version(version: str) -> Tuple[int, int, int]:
    if not isinstance(version, str):
        raise SectionPluginError("invalid_version", "version must be a string", field="version")
    match = VERSION_RE.fullmatch(version.strip())
    if not match:
        raise SectionPluginError("invalid_version", f"invalid semantic version: {version!r}", field="version")
    major, minor, patch = (int(part) for part in match.groups())
    return major, minor, patch


def parse_host_range(expression: str) -> Tuple[Tuple[str, Tuple[int, int, int]], ...]:
    if not isinstance(expression, str) or not expression.strip():
        raise SectionPluginError("invalid_host_api_range", "host API range must be non-empty", field="host_api_range")
    text, position, constraints = expression.strip(), 0, []
    for match in CONSTRAINT_RE.finditer(text):
        gap = text[position:match.start()].strip(" ,")
        if gap:
            raise SectionPluginError("invalid_host_api_range", f"unexpected token: {gap!r}", field="host_api_range")
        constraints.append((match.group(1), parse_version(match.group(2))))
        position = match.end()
    if not constraints or text[position:].strip(" ,"):
        raise SectionPluginError("invalid_host_api_range", f"malformed host API range: {expression!r}", field="host_api_range")
    return tuple(constraints)


def host_range_allows(expression: str, version: str = HOST_API_VERSION) -> bool:
    current = parse_version(version)
    for operator, target in parse_host_range(expression):
        allowed = {
            ">=": current >= target, ">": current > target, "<=": current <= target,
            "<": current < target, "=": current == target,
        }[operator]
        if not allowed:
            return False
    return True


@dataclass(frozen=True)
class SectionType:
    """Immutable registered section definition."""

    name: str
    aliases: Tuple[str, ...]
    description: str
    host_api_range: str
    owner: str
    diagram_kinds: Tuple[str, ...]

    def to_dict(self, host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        return {"name": self.name, "aliases": list(self.aliases), "description": self.description,
                "host_api_range": self.host_api_range, "owner": self.owner,
                "diagram_kinds": list(self.diagram_kinds),
                "host_compatible": host_range_allows(self.host_api_range, host_api_version)}


def _validate_name(value: Any, field: str, code: str) -> str:
    if not isinstance(value, str) or not SECTION_NAME_RE.fullmatch(value):
        raise SectionPluginError(code, f"{field} must match [a-z][a-z0-9-]*", field=field)
    if value in RESERVED_SECTIONS:
        raise SectionPluginError("reserved_name", f"{field} uses reserved name {value!r}", field=field)
    return value


def _string_list(value: Any, field: str, code: str) -> List[str]:
    if value is None:
        return []
    if isinstance(value, (str, bytes)) or not isinstance(value, (list, tuple)):
        raise SectionPluginError(code, f"{field} must be a list of strings", field=field)
    for item in value:
        if not isinstance(item, str):
            raise SectionPluginError(code, f"{field} entries must be strings", field=field)
    return list(value)


def normalize_content(content: str) -> Tuple[str, List[str]]:
    if not isinstance(content, str):
        raise SectionPluginError("invalid_content", "content must be a string", field="content")
    if len(content) > MAX_CONTENT_CHARS:
        raise SectionPluginError("content_too_large", f"content exceeds {MAX_CONTENT_CHARS} characters", field="content")
    lines = [line.rstrip() for line in content.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    return "\n".join(lines), lines


def content_digest(normalized: str) -> str:
    return "sha256:" + hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def detect_diagram_kind(header: str) -> Optional[str]:
    for kind, pattern in HEADER_PATTERNS:
        if pattern.fullmatch(header):
            return kind
    return None


def _bracket_diagnostics(kind: str, lines: Sequence[str], start: int) -> List[Diagnostic]:
    diagnostics: List[Diagnostic] = []
    for index in range(start, len(lines)):
        line, line_no = lines[index], index + 1
        if not line.strip() or line.lstrip().startswith("%%"):
            continue
        stack: List[Tuple[str, int]] = []
        in_quote = False
        for column, char in enumerate(line, start=1):
            if char == '"':
                in_quote = not in_quote
            elif in_quote or (kind == "er" and char in "{}"):
                continue
            elif char in "([{":
                stack.append((char, column))
            elif char in ")]}":
                if not stack or stack[-1][0] != BRACKET_PAIRS[char]:
                    diagnostics.append(Diagnostic("unbalanced_brackets", "error",
                        f"unexpected {char!r} at line {line_no}", line_no, column))
                    stack = []
                    break
                stack.pop()
        if in_quote:
            diagnostics.append(Diagnostic("unterminated_string", "error",
                f"unterminated quoted label at line {line_no}", line_no, len(line)))
        elif stack:
            opener, column = stack[-1]
            diagnostics.append(Diagnostic("unbalanced_brackets", "error",
                f"unclosed {opener!r} at line {line_no}", line_no, column))
    return diagnostics


def _flowchart_stats(body_lines: Sequence[Tuple[int, str]]) -> Tuple[int, int]:
    nodes: set[str] = set()
    edges = 0
    for _line_no, raw in body_lines:
        line = FLOW_LABEL_RE.sub(" ", raw).strip()
        if not line or line.startswith("%%"):
            continue
        edges += len(FLOW_EDGE_RE.findall(line))
        nodes.update(token for token in FLOW_ID_RE.findall(line) if token not in FLOW_KEYWORDS)
    return len(nodes), edges


def _sequence_stats(body_lines: Sequence[Tuple[int, str]]) -> Tuple[int, int]:
    nodes: set[str] = set()
    edges = 0
    for _line_no, raw in body_lines:
        line = raw.strip()
        if not line or line.startswith("%%"):
            continue
        participant = SEQ_PARTICIPANT_RE.match(line)
        if participant:
            nodes.add(participant.group(1))
            continue
        message = SEQ_MSG_RE.match(line)
        if message:
            nodes.update(message.groups())
            edges += 1
    return len(nodes), edges


class SectionRegistry:
    """In-memory registry of custom section types and alias resolution."""

    def __init__(self) -> None:
        self._sections: Dict[str, SectionType] = {}
        self._aliases: Dict[str, str] = {}

    def size(self) -> int:
        return len(self._sections)

    def resolve(self, name: Any) -> Optional[str]:
        if not isinstance(name, str):
            return None
        return name if name in self._sections else self._aliases.get(name)

    def get(self, name: str) -> Optional[SectionType]:
        canonical = self.resolve(name)
        return None if canonical is None else self._sections[canonical]

    def register(self, name: str = "diagram", aliases: Optional[Sequence[str]] = None, *,
                 description: str = "", host_api_range: str = DEFAULT_HOST_API_RANGE,
                 owner: str = PLUGIN_ID,
                 diagram_kinds: Optional[Sequence[str]] = None) -> SectionType:
        canonical = _validate_name(name, "name", "invalid_section_name")
        alias_values = _string_list(aliases, "aliases", "invalid_alias")
        if not isinstance(owner, str) or not OWNER_RE.fullmatch(owner):
            raise SectionPluginError("invalid_owner", "owner must match [a-z0-9][a-z0-9._-]*", field="owner")
        if not isinstance(description, str):
            raise SectionPluginError("invalid_description", "description must be a string", field="description")
        clean_description = description.strip()
        if len(clean_description) > MAX_DESCRIPTION_CHARS or any(ord(ch) < 32 for ch in clean_description):
            raise SectionPluginError("invalid_description",
                f"description must be a single line of at most {MAX_DESCRIPTION_CHARS} characters", field="description")
        parse_host_range(host_api_range)

        if diagram_kinds is None:
            kinds = KNOWN_DIAGRAM_KINDS
        else:
            kinds = _string_list(diagram_kinds, "diagram_kinds", "invalid_diagram_kind")
            if not kinds:
                raise SectionPluginError("empty_diagram_kinds", "diagram_kinds must not be empty", field="diagram_kinds")
        kind_set: set[str] = set()
        for kind in kinds:
            if kind not in KNOWN_DIAGRAM_KINDS:
                raise SectionPluginError("invalid_diagram_kind", f"unknown diagram kind: {kind!r}", field="diagram_kinds")
            if kind in kind_set:
                raise SectionPluginError("duplicate_diagram_kind", f"duplicate diagram kind: {kind!r}", field="diagram_kinds")
            kind_set.add(kind)

        seen: set[str] = set()
        for alias in alias_values:
            _validate_name(alias, "aliases", "invalid_alias")
            if alias == canonical or alias in seen:
                raise SectionPluginError("duplicate_alias", f"alias cannot repeat: {alias!r}", field="aliases")
            seen.add(alias)
        if canonical in self._sections:
            raise SectionPluginError("duplicate_section", f"section already registered: {canonical!r}", field="name")
        if canonical in self._aliases:
            raise SectionPluginError("name_conflicts_with_alias", f"name collides with alias: {canonical!r}", field="name")
        for alias in seen:
            if alias in self._sections or alias in self._aliases:
                raise SectionPluginError("alias_conflict", f"alias already in use: {alias!r}", field="aliases")

        section = SectionType(canonical, tuple(sorted(seen)), clean_description, host_api_range, owner, tuple(sorted(kind_set)))
        self._sections[canonical] = section
        self._aliases.update({alias: canonical for alias in section.aliases})
        return section

    def unregister(self, name: str) -> Dict[str, Any]:
        canonical = self.resolve(name)
        if canonical is None:
            raise SectionPluginError("unknown_section", f"section is not registered: {name!r}", field="name")
        section = self._sections.pop(canonical)
        for alias in section.aliases:
            self._aliases.pop(alias, None)
        return {"name": canonical, "removed": True, "aliases": list(section.aliases),
                "registry_size": len(self._sections)}

    def list_sections(self, host_api_version: str = HOST_API_VERSION) -> List[Dict[str, Any]]:
        parse_version(host_api_version)
        return [self._sections[name].to_dict(host_api_version) for name in sorted(self._sections)]

    def validate(self, name: str, content: str, *,
                 host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        parse_version(host_api_version)
        canonical = self.resolve(name)
        if canonical is None:
            raise SectionPluginError("unknown_section", f"section is not registered: {name!r}", field="name")
        section = self._sections[canonical]
        normalized, lines = normalize_content(content)
        diagnostics: List[Diagnostic] = []
        if not host_range_allows(section.host_api_range, host_api_version):
            diagnostics.append(Diagnostic("host_incompatible", "error",
                f"host API {host_api_version} is outside {section.host_api_range}", 0, 0))
        for index, line in enumerate(lines, start=1):
            if "\t" in line:
                diagnostics.append(Diagnostic("tab_character", "error",
                    f"tab character at line {index}", index, line.index("\t") + 1))
            if len(line) > MAX_LINE_CHARS:
                diagnostics.append(Diagnostic("line_too_long", "error",
                    f"line {index} exceeds {MAX_LINE_CHARS} characters", index, MAX_LINE_CHARS + 1))
            lowered = line.lower()
            for marker in UNSAFE_MARKERS:
                if marker in lowered:
                    diagnostics.append(Diagnostic("unsafe_content", "error",
                        f"unsafe marker {marker!r} at line {index}", index, lowered.index(marker) + 1))
            for column, char in enumerate(line, start=1):
                if ord(char) < 32 and char != "\t":
                    diagnostics.append(Diagnostic("control_character", "error",
                        f"control character at line {index}", index, column))

        header_index, kind = None, None
        for index, line in enumerate(lines):
            stripped = line.strip()
            if stripped and not stripped.startswith("%%"):
                header_index, kind = index, detect_diagram_kind(stripped)
                break
        if header_index is None:
            diagnostics.append(Diagnostic("empty_content", "error", "section content is empty", 0, 0))
        elif kind is None:
            diagnostics.append(Diagnostic("missing_diagram_header", "error",
                "first statement must be a recognized Mermaid diagram header", header_index + 1, 1))
        elif kind not in section.diagram_kinds:
            diagnostics.append(Diagnostic("diagram_kind_not_allowed", "error",
                f"diagram kind {kind!r} is not allowed by section {section.name!r}", header_index + 1, 1))

        node_count = edge_count = 0
        if header_index is not None and kind is not None:
            body = [(index + 1, lines[index].strip()) for index in range(header_index + 1, len(lines))
                    if lines[index].strip() and not lines[index].strip().startswith("%%")]
            diagnostics.extend(_bracket_diagnostics(kind, lines, header_index + 1))
            if not body:
                diagnostics.append(Diagnostic("empty_diagram", "error",
                    "diagram header must be followed by at least one statement", header_index + 1, 1))
            elif kind == "flowchart":
                node_count, edge_count = _flowchart_stats(body)
                if edge_count == 0:
                    diagnostics.append(Diagnostic("no_edges", "warning", "flowchart contains no recognized edges", header_index + 1, 1))
            elif kind == "sequence":
                node_count, edge_count = _sequence_stats(body)
                if edge_count == 0:
                    diagnostics.append(Diagnostic("no_interactions", "warning", "sequence diagram contains no messages", header_index + 1, 1))
            else:
                node_count = len(body)

        unique = {item: item for item in diagnostics}
        ordered = [unique[key] for key in sorted(unique, key=lambda d: (d.line, d.column, d.code, d.message))]
        return {"section": name, "canonical": canonical,
                "valid": not any(item.severity == "error" for item in ordered),
                "diagram_kind": kind, "diagnostics": [item.to_dict() for item in ordered],
                "node_count": node_count, "edge_count": edge_count, "line_count": len(lines),
                "host_api_version": host_api_version, "digest": content_digest(normalized),
                "normalized": normalized}

    def render(self, name: str, content: str, *, output_format: str = "markdown",
               host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        if output_format not in SUPPORTED_FORMATS:
            raise SectionPluginError("unsupported_format",
                f"render format must be one of {SUPPORTED_FORMATS}", field="output_format")
        result = self.validate(name, content, host_api_version=host_api_version)
        if not result["valid"]:
            raise SectionPluginError("invalid_section", f"section {result['canonical']!r} failed validation",
                field="content", details={"diagnostics": result["diagnostics"]})
        section = self._sections[result["canonical"]]
        normalized, digest, kind = result["normalized"], result["digest"], result["diagram_kind"]
        if output_format == "markdown":
            header = f'<!-- mam:section name="{section.name}" kind="{kind}" digest="{digest}" -->'
            output = header + "\n" + FENCE + "mermaid\n" + normalized + "\n" + FENCE
        else:
            output = (
                f'<section class="mam-section" data-section="{html.escape(section.name, quote=True)}" '
                f'data-kind="{html.escape(str(kind), quote=True)}" data-digest="{html.escape(digest, quote=True)}">'
                f'<pre class="mermaid">{html.escape(normalized)}</pre></section>'
            )
        return {"section": name, "canonical": result["canonical"], "format": output_format,
                "valid": True, "diagram_kind": kind, "node_count": result["node_count"],
                "edge_count": result["edge_count"], "output": output, "digest": digest}


_DEFAULT_REGISTRY = SectionRegistry()


def default_registry() -> SectionRegistry:
    return _DEFAULT_REGISTRY


def reset_default_registry() -> SectionRegistry:
    global _DEFAULT_REGISTRY
    _DEFAULT_REGISTRY = SectionRegistry()
    return _DEFAULT_REGISTRY


def register_section(name: str = "diagram", aliases: Optional[Sequence[str]] = None, *,
                     description: str = "", host_api_range: str = DEFAULT_HOST_API_RANGE,
                     owner: str = PLUGIN_ID, diagram_kinds: Optional[Sequence[str]] = None,
                     host_api_version: str = HOST_API_VERSION,
                     registry: Optional[SectionRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_REGISTRY if registry is None else registry
    section = target.register(name, aliases, description=description, host_api_range=host_api_range,
                              owner=owner, diagram_kinds=diagram_kinds)
    return {"status": "registered", "section": section.to_dict(host_api_version),
            "registry_size": target.size()}


def validate_section(name: str = "diagram", content: str = "", *,
                     host_api_version: str = HOST_API_VERSION,
                     registry: Optional[SectionRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_REGISTRY if registry is None else registry
    return target.validate(name, content, host_api_version=host_api_version)


def render_section(name: str = "diagram", content: str = "", *,
                   output_format: str = "markdown", host_api_version: str = HOST_API_VERSION,
                   registry: Optional[SectionRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_REGISTRY if registry is None else registry
    return target.render(name, content, output_format=output_format, host_api_version=host_api_version)
```

## Tests

```python
def _expect_error(code, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except SectionPluginError as error:
        assert error.code == code, f"expected {code}, got {error.code}"
        assert isinstance(error.to_dict(), dict)
        return error
    raise AssertionError(f"expected SectionPluginError {code}")


def test_register_resolve_and_list():
    registry = SectionRegistry()
    receipt = register_section("diagram", ["flow", "chart"], description="Flowchart section",
                               diagram_kinds=["flowchart", "sequence"], registry=registry)
    assert receipt["status"] == "registered" and receipt["registry_size"] == 1
    section = receipt["section"]
    assert section["aliases"] == ["chart", "flow"]
    assert section["diagram_kinds"] == ["flowchart", "sequence"]
    assert section["host_compatible"] is True
    assert registry.resolve("flow") == "diagram" and registry.get("flow").name == "diagram"
    assert registry.resolve("missing") is None
    assert register_section("sequence", owner="acme.docs", registry=registry)["registry_size"] == 2
    assert [item["name"] for item in registry.list_sections()] == ["diagram", "sequence"]


def test_register_conflicts_are_atomic():
    registry = SectionRegistry()
    registry.register("diagram", ["flow"])
    _expect_error("duplicate_section", registry.register, "diagram")
    _expect_error("alias_conflict", registry.register, "other", ["flow"])
    _expect_error("alias_conflict", registry.register, "other", ["diagram"])
    _expect_error("name_conflicts_with_alias", registry.register, "flow")
    _expect_error("duplicate_alias", registry.register, "other", ["x", "x"])
    _expect_error("duplicate_alias", registry.register, "other", ["other"])
    assert registry.size() == 1


def test_register_validation_errors():
    registry = SectionRegistry()
    _expect_error("invalid_section_name", registry.register, "Bad_Name")
    _expect_error("reserved_name", registry.register, "purpose")
    _expect_error("invalid_owner", registry.register, "diagram", owner="Bad Owner")
    _expect_error("invalid_description", registry.register, "diagram", description="x" * 201)
    _expect_error("invalid_description", registry.register, "diagram", description="a\nb")
    _expect_error("invalid_host_api_range", registry.register, "diagram", host_api_range=">=1.0")
    _expect_error("invalid_host_api_range", registry.register, "diagram", host_api_range="~1.2.3")
    _expect_error("invalid_diagram_kind", registry.register, "diagram", diagram_kinds=["spiral"])
    _expect_error("empty_diagram_kinds", registry.register, "diagram", diagram_kinds=[])
    _expect_error("duplicate_diagram_kind", registry.register, "diagram", diagram_kinds=["flowchart", "flowchart"])
    _expect_error("invalid_alias", registry.register, "diagram", aliases="flow")
    assert registry.size() == 0


def test_host_range_helpers():
    assert parse_version("1.4.0") == (1, 4, 0)
    assert parse_host_range(">=1.0.0, <2.0.0") == ((">=", (1, 0, 0)), ("<", (2, 0, 0)))
    assert host_range_allows(">=1.0.0 <2.0.0", "1.4.0") is True
    assert host_range_allows(">=1.0.0 <2.0.0", "2.0.0") is False
    assert host_range_allows("=1.4.0", "1.4.0") is True
    assert host_range_allows(">1.4.0", "1.4.0") is False
    _expect_error("invalid_version", parse_version, "1.4")
    _expect_error("invalid_host_api_range", parse_host_range, ">=1.0.0 banana")
    _expect_error("invalid_host_api_range", parse_host_range, "between 1 and 2")


def test_validate_valid_flowchart_and_alias():
    registry = SectionRegistry()
    registry.register("diagram", ["flow"], diagram_kinds=["flowchart"])
    content = ("%% sample\r\nflowchart TD\r\n    A[Start] --> B{Valid?}\r\n"
               "    B -->|yes| C[Render]\r\n    B -->|no| D[Reject]\r\n")
    result = validate_section("flow", content, registry=registry)
    assert result["valid"] is True and result["canonical"] == "diagram"
    assert result["diagram_kind"] == "flowchart"
    assert (result["node_count"], result["edge_count"], result["line_count"]) == (4, 3, 5)
    assert result["diagnostics"] == [] and result["digest"].startswith("sha256:")


def test_validate_structural_and_content_errors():
    registry = SectionRegistry()
    registry.register("diagram", diagram_kinds=["flowchart", "sequence"])
    missing = registry.validate("diagram", "not a header\nA --> B")
    assert missing["valid"] is False and missing["diagram_kind"] is None
    assert missing["diagnostics"][0]["code"] == "missing_diagram_header"
    unbalanced = registry.validate("diagram", "flowchart TD\n    A[Start --> B[End]")
    assert unbalanced["valid"] is False
    assert "unbalanced_brackets" in [item["code"] for item in unbalanced["diagnostics"]]
    unsafe = registry.validate("diagram", "flowchart TD\n    A[<script>x</script>] --> B[End]")
    assert any(item["code"] == "unsafe_content" for item in unsafe["diagnostics"])
    tabbed = registry.validate("diagram", "flowchart TD\n\tA --> B")
    assert any(item["code"] == "tab_character" for item in tabbed["diagnostics"])
    assert registry.validate("diagram", "\n\n")["diagnostics"][0]["code"] == "empty_content"
    body_missing = registry.validate("diagram", "flowchart TD\n")
    assert any(item["code"] == "empty_diagram" for item in body_missing["diagnostics"])
    long_line = registry.validate("diagram", "flowchart TD\n    A[" + "x" * 320 + "] --> B")
    assert any(item["code"] == "line_too_long" for item in long_line["diagnostics"])
    _expect_error("content_too_large", registry.validate, "diagram", "x" * 20001)


def test_validate_kind_restriction_warning_and_compat():
    registry = SectionRegistry()
    registry.register("flow", diagram_kinds=["flowchart"], host_api_range=">=2.0.0")
    incompatible = registry.validate("flow", "flowchart TD\n    A[Start] --> B[End]", host_api_version="1.4.0")
    assert incompatible["valid"] is False
    assert any(item["code"] == "host_incompatible" for item in incompatible["diagnostics"])
    assert registry.validate("flow", "flowchart TD\n    A[Start] --> B[End]", host_api_version="2.1.0")["valid"] is True
    registry.register("seq", diagram_kinds=["sequence"], host_api_range=">=1.0.0")
    disallowed = registry.validate("seq", "flowchart TD\n    A --> B")
    assert any(item["code"] == "diagram_kind_not_allowed" for item in disallowed["diagnostics"])
    sequence = registry.validate("seq", "sequenceDiagram\n    participant Alice\n    Alice->>Bob: Hello\n    Bob-->>Alice: Hi")
    assert sequence["valid"] is True and (sequence["node_count"], sequence["edge_count"]) == (2, 2)
    warning = registry.validate("seq", "sequenceDiagram\n    participant Solo")
    assert warning["valid"] is True and warning["diagnostics"][0]["code"] == "no_interactions"
    registry.register("solo", diagram_kinds=["flowchart"])
    single = registry.validate("solo", "flowchart TD\n    A[Only]")
    assert single["valid"] is True and single["diagnostics"][0]["severity"] == "warning"
    _expect_error("unknown_section", registry.validate, "nope", "flowchart TD\n A-->B")


def test_render_markdown_html_and_rejections():
    registry = SectionRegistry()
    registry.register("diagram", ["flow"], diagram_kinds=["flowchart"])
    content = "flowchart TD\n    A[Start] --> B[End]"
    md = registry.render("flow", content, output_format="markdown")
    assert md["output"] == render_section("diagram", content, registry=registry)["output"]
    assert md["format"] == "markdown" and md["valid"] is True
    assert FENCE + "mermaid\nflowchart TD\n    A[Start] --> B[End]\n" + FENCE in md["output"]
    assert 'name="diagram" kind="flowchart"' in md["output"] and md["digest"] in md["output"]
    html_out = registry.render("diagram", "flowchart TD\n    A[<b>x</b>] --> B[End]", output_format="html")
    assert '<section class="mam-section" data-section="diagram"' in html_out["output"]
    assert "&lt;b&gt;x&lt;/b&gt;" in html_out["output"] and "<b>" not in html_out["output"]
    assert html_out["digest"] in html_out["output"]
    _expect_error("unsupported_format", registry.render, "diagram", content, output_format="pdf")
    invalid = _expect_error("invalid_section", registry.render, "diagram", "not mermaid")
    assert invalid.details["diagnostics"][0]["code"] == "missing_diagram_header"


def test_unregister_and_default_registry():
    registry = SectionRegistry()
    registry.register("diagram", ["flow"])
    assert registry.unregister("flow") == {"name": "diagram", "removed": True, "aliases": ["flow"], "registry_size": 0}
    assert registry.resolve("flow") is None
    _expect_error("unknown_section", registry.unregister, "flow")
    assert registry.register("flow").name == "flow"
    reset_default_registry()
    assert register_section("diagram", ["flow"], diagram_kinds=["flowchart"])["status"] == "registered"
    assert validate_section("diagram", "flowchart TD\n    A --> B")["valid"] is True
    assert render_section("diagram", "flowchart TD\n    A --> B", output_format="html")["valid"] is True
    assert [item["name"] for item in default_registry().list_sections()] == ["diagram"]


def _run_plugin_tests():
    executed = []
    for name, value in sorted(list(globals().items())):
        if name.startswith("test_") and callable(value):
            value()
            executed.append(name)
    assert len(executed) >= 8
    return executed


_PASSED = _run_plugin_tests()
print(f"custom-section tests passed: {len(_PASSED)}")
```

## Examples

Register a diagram section with aliases, validate valid and invalid Mermaid
content, and render deterministic markdown and HTML-like output.

```python
registry = SectionRegistry()
receipt = register_section("diagram", aliases=["flow", "chart"],
                           description="Mermaid flowchart section",
                           diagram_kinds=["flowchart", "sequence"], registry=registry)
print(receipt["status"], receipt["section"]["aliases"])

content = ("flowchart TD\n    A[Parse module] --> B{Valid section?}\n"
           "    B -->|yes| C[Render]\n    B -->|no| D[Report diagnostics]")
validation = validate_section("flow", content, registry=registry)
print(validation["valid"], validation["node_count"], validation["edge_count"])

rendered = render_section("diagram", content, output_format="markdown", registry=registry)
print(rendered["digest"])
print(rendered["output"].splitlines()[0])

broken = validate_section("chart", "flowchart TD\n    A[Start --> B[End]", registry=registry)
print(broken["valid"], [item["code"] for item in broken["diagnostics"]])
```

The rendered markdown starts with a metadata comment carrying the section name,
diagram kind, and content digest, followed by a fenced `mermaid` block. The HTML
variant emits one `<section>` element with escaped attributes and content.

## Conformance

- Declares exactly `register-section`, `validate-section`, and `render-section`,
  and exposes a public callable for each.
- Preserves `id: custom-section`, `name: Custom Section`, `type: plugin`,
  `version: 2.0.0`, `license: MIT`, and runtime TypeScript `>=5.0`.
- Rejects duplicate names, alias collisions, duplicate aliases, reserved names,
  unknown diagram kinds, and malformed host ranges without partial writes.
- Resolves aliases for validation, rendering, and removal.
- Returns stable diagnostics with positions and `valid: false` on any error.
- Reports host incompatibility as `host_incompatible` and `host_compatible`.
- Emits deterministic markdown and HTML-like output with content digests.
- Uses only the Python standard library with no external side effects.

## Failure Modes

| Failure | Code | Behavior |
|---------|------|----------|
| Duplicate section name | `duplicate_section` | Registration rejected, registry unchanged |
| Alias already claimed | `alias_conflict` | Registration rejected before writes |
| Name matches existing alias | `name_conflicts_with_alias` | Registration rejected |
| Alias repeated in request | `duplicate_alias` | Registration rejected |
| Reserved built-in heading | `reserved_name` | Registration rejected |
| Bad range syntax | `invalid_host_api_range` | Registration or validation raises |
| Unknown section on validate | `unknown_section` | Structured error raised |
| Missing Mermaid header | `missing_diagram_header` | Diagnostic, `valid: false` |
| Disallowed diagram kind | `diagram_kind_not_allowed` | Diagnostic, `valid: false` |
| Unbalanced delimiter | `unbalanced_brackets` | Diagnostic with line and column |
| Unsafe markup marker | `unsafe_content` | Diagnostic, HTML never emitted |
| Invalid render content | `invalid_section` | Render raises with diagnostics |
| Unknown render format | `unsupported_format` | Render raises before validation |

## Quick Reference

| Capability | Public Function | Key Result |
|------------|-----------------|------------|
| `register-section` | `register_section` | `status`, `section`, `registry_size` |
| `validate-section` | `validate_section` | `valid`, `diagnostics`, counts, digest |
| `render-section` | `render_section` | `format`, `output`, `digest` |
| Registry | `SectionRegistry` | `register`, `unregister`, `validate`, `render` |
| Errors | `SectionPluginError` | `code`, `message`, `field`, `details` |

## Related Modules

- `export-plugin` consumes rendered section output for HTML, PDF, and DOCX.
- `validation-plugin` can fold diagram findings into project validation.
- `runtime-plugin` routes executable code fences and shares host API checks.
- The composed `system` module wires all five plugins in dependency order.

## References

- MAM Plugin API documentation
- MAM module specification
- Mermaid syntax reference
- Python 3.12 standard library documentation
