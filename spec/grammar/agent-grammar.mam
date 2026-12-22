---
# MAM Metadata
id: grammar-agent
name: Agent Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the MAM agent grammar: role, goal, tools, memory, and handoff
  declarations, plus a parser and validator for agent definitions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - agent
  - specification

capabilities:
  - parse_agent
  - validate_agent

permissions:
  memory:
    - local
---

# Agent Grammar Module

## Purpose

Defines the grammar for MAM agent declarations and provides a complete,
deterministic reference parser and validator. An agent is a goal-directed unit
that declares a role, a goal, a set of tools, an optional memory mode, optional
handoff targets, resource permissions, and capabilities.

The grammar follows the indentation-based declaration format documented in
`agent-grammar.bnf`, `agent-grammar.md`, `grammar-v2.bnf`, and `grammar-v3.bnf`.
The parser accepts both the canonical `module <Name>` declaration and the
`agent <Name>` shorthand, normalizes every section into an `AgentDefinition`,
and returns line-addressable diagnostics with stable codes. The module is
standard-library only, never touches the network or filesystem, and produces
identical output for identical input.

The implementation supports two layers of use:

1. **Object layer** - callers assemble fields directly with `parse_agent` and
   inspect error strings with `validate_agent`, matching the original compact
   module interface.
2. **Document layer** - callers provide the full declaration text to
   `parse_agent_declaration`, which lexes indentation, parses each section,
   validates the resulting definition, and returns structured diagnostics.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| role | string | Yes | Function the agent performs; must be non-empty |
| goal | string | Yes | Objective the agent pursues; must be non-empty |
| tools | list | No | Names of tool modules the agent may invoke |
| handoff | list | No | Names of agents that may receive control |
| memory | string | No | Memory mode: `local` (default), `shared`, or `external` |
| name | string | No | Declaration name; used for self-handoff detection and rendering |
| permissions | object | No | Resource permission map such as `filesystem: read` |
| capabilities | list | No | Operations exposed by the agent |
| content | string | No | Full agent declaration text for the document parser |
| known_tools | list | No | Declared tool names used to check tool references |
| known_agents | list | No | Declared agent names used to check handoff targets |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| agent | object | Parsed agent definition with normalized field values |
| errors | list | Human-readable error messages extracted from diagnostics |
| valid | bool | True when the validation report contains no error diagnostics |
| diagnostics | list | Findings carrying severity, stable code, message, and line |
| document | string | Deterministic Markdown rendering of an agent definition |

## Capabilities

### parse_agent

Accepts declarative fields, trims and normalizes scalar values, deduplicates
nothing implicitly, removes blank list entries, lowercases the memory mode, and
returns a JSON-serializable mapping with the keys `name`, `type`, `role`,
`goal`, `tools`, `handoff`, `memory`, `permissions`, and `capabilities`.

### validate_agent

Checks required fields, memory mode membership, name syntax, duplicate list
entries, self-handoff, permission syntax, and optional references against
`known_tools` and `known_agents`. Returns a deterministic list of error
messages, preserving the compact interface used by callers.

### Additional Helpers

`parse_agent_declaration` parses full indentation-based declarations including
`type`, `role`, `goal`, `memory`, `tools`, `handoff`, `permissions`, and
`capabilities` sections. `validate_agent_definition` returns a rich
`ValidationReport`. `document_agent` renders a concise Markdown summary.

## Rules

- A declaration MUST begin with `module <Name>` or `agent <Name>`.
- The `type` section, when present, MUST contain exactly `agent`.
- The `role` section is mandatory and MUST contain non-empty text.
- The `goal` section is mandatory and MUST contain non-empty text.
- Memory MUST be `shared`, `local`, or `external`; the default is `local`.
- Tool and handoff lists MUST use one `- item` entry per line.
- Tools MUST be unique and SHOULD reference declared tool modules.
- Handoff targets MUST be unique, MUST NOT name the agent itself, and SHOULD
  reference known agents; handoffs are one-way delegation edges.
- Permissions MUST be `key: value` entries using identifier keys and non-empty
  values such as `read`, `write`, `none`, `internet`, `sandbox`, or `full`.
- Capability lists MUST use `- item` entries and MUST NOT contain duplicates.
- Unknown sections produce warnings rather than silent data loss.
- Duplicate sections and malformed list or permission entries produce errors.
- Markdown headings and outer code fences around a declaration are ignored so
  that declarations can be embedded in documentation blocks.
- Indentation MUST use spaces or tabs consistently within a block; both are
  accepted for compatibility with the documented BNF token `INDENT`.
- Diagnostics MUST be deterministic and report every issue, not only the first.

### Declaration Sections

| Section | Form | Constraint |
|---------|------|------------|
| `type:` | scalar `agent` | Optional; must equal `agent` when present |
| `role:` | scalar text | Required; non-empty |
| `goal:` | scalar text | Required; non-empty |
| `memory:` | scalar mode | `shared`, `local`, or `external` |
| `tools:` | `- name` list | Optional; unique tool names |
| `handoff:` | `- name` list | Optional; unique, not self |
| `permissions:` | `key: value` map | Identifier keys, non-empty values |
| `capabilities:` | `- name` list | Optional; unique entries |

### Memory Modes

| Mode | Meaning |
|------|---------|
| `local` | State is private to the agent instance |
| `shared` | State is shared through a declared system memory module |
| `external` | State lives in an external memory backend |

### Diagnostic Codes

| Code | Severity | Meaning |
|------|----------|---------|
| `AGENT-EMPTY` | error | Declaration text is empty |
| `AGENT-DECLARATION` | error | Missing or malformed `module`/`agent` line |
| `AGENT-TYPE` | error | Declaration type is not `agent` |
| `AGENT-NAME` | error | Declaration name is not a valid identifier |
| `AGENT-ROLE` | error | Required role is missing |
| `AGENT-GOAL` | error | Required goal is missing |
| `AGENT-MEMORY` | error | Memory mode is not shared, local, or external |
| `AGENT-SYNTAX` | error | Top-level line is not a `key: value` section |
| `AGENT-INDENT` | error | Indented line appears before any section header |
| `AGENT-DUPLICATE-SECTION` | error | Same section declared more than once |
| `AGENT-LIST-SYNTAX` | error | List section line is not a `- item` entry |
| `AGENT-EMPTY-ITEM` | error | List entry has no value |
| `AGENT-PERMISSION-SYNTAX` | error | Permission line is not `key: value` |
| `AGENT-PERMISSION-DUPLICATE` | error | Permission key repeated |
| `AGENT-UNKNOWN-SECTION` | warning | Section name is not recognized by the grammar |
| `AGENT-CAPABILITY-DUPLICATE` | warning | Capability listed more than once |
| `AGENT-TOOL-DUPLICATE` | error | Tool listed more than once |
| `AGENT-TOOL-UNKNOWN` | error | Tool not present in known tools |
| `AGENT-HANDOFF-DUPLICATE` | error | Handoff target listed more than once |
| `AGENT-HANDOFF-SELF` | error | Agent hands off to itself |
| `AGENT-HANDOFF-UNKNOWN` | error | Handoff target not present in known agents |
| `AGENT-PERMISSION` | error | Permission key or value is empty or malformed |

## Workflow

```mermaid
flowchart TD
    A[Agent Declaration Text] --> B[Strip Outer Fences and Headings]
    B --> C[Lex Lines and Indentation]
    C --> D{Declaration Line Present?}
    D -->|No| E[Report AGENT-DECLARATION]
    D -->|Yes| F[Parse Section Blocks]
    F --> G[Build AgentDefinition]
    G --> H[Validate Required Fields]
    H --> I[Validate Lists and Permissions]
    I --> J[Validate Known References]
    J --> K{Errors?}
    K -->|Yes| L[Return Diagnostics]
    K -->|No| M[Return Valid Agent]
    E --> L
```

## Python

```python
"""Reference parser and validator for MAM agent declarations (stdlib only)."""

from dataclasses import dataclass, field
import re
from typing import Any, Iterable, Mapping

IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
DECLARATION_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_-]*$")
SECTION_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$")
PERMISSION_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$")
LIST_ITEM_RE = re.compile(r"^-\s+(.*)$")
HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*$")
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
VALID_MEMORY = ("local", "shared", "external")
KNOWN_SECTIONS = frozenset({
    "type", "role", "goal", "memory", "tools", "handoff",
    "permissions", "capabilities",
})
LIST_SECTIONS = frozenset({"tools", "handoff", "capabilities"})
SCALAR_SECTIONS = frozenset({"type", "role", "goal", "memory"})


@dataclass(frozen=True)
class Finding:
    """A single parse or validation diagnostic with a stable code."""

    severity: str
    code: str
    message: str
    line: int | None = None
    section: str | None = None

    def __str__(self) -> str:
        location = f"line {self.line}: " if self.line is not None else ""
        section = f" [{self.section}]" if self.section else ""
        return f"{self.severity}: {self.code}{section}: {location}{self.message}"

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "severity": self.severity,
            "code": self.code,
            "message": self.message,
        }
        if self.line is not None:
            data["line"] = self.line
        if self.section is not None:
            data["section"] = self.section
        return data


@dataclass
class ValidationReport:
    """Collection of diagnostics with filtered views."""

    diagnostics: list[Finding] = field(default_factory=list)

    def add(self, severity: str, code: str, message: str,
            line: int | None = None, section: str | None = None) -> None:
        self.diagnostics.append(Finding(severity, code, message, line, section))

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


def _clean_text(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).split())


def _clean_list(value: Any) -> tuple[str, ...]:
    if value is None:
        return ()
    if isinstance(value, str):
        cleaned = _clean_text(value)
        return (cleaned,) if cleaned else ()
    items: list[str] = []
    for entry in value:
        cleaned = _clean_text(entry)
        if cleaned:
            items.append(cleaned)
    return tuple(items)


def _clean_permissions(value: Any) -> tuple[tuple[str, str], ...]:
    if value is None:
        return ()
    if isinstance(value, Mapping):
        pairs = value.items()
    elif isinstance(value, Iterable) and not isinstance(value, (str, bytes)):
        pairs = []
        for entry in value:
            if isinstance(entry, (tuple, list)) and len(entry) == 2:
                pairs.append((entry[0], entry[1]))
    else:
        return ()
    normalized: list[tuple[str, str]] = []
    for key, item in pairs:
        normalized.append((_clean_text(key), _clean_text(item)))
    return tuple(normalized)


@dataclass(frozen=True)
class AgentDefinition:
    """Normalized agent declaration model."""

    name: str = ""
    type: str = "agent"
    role: str = ""
    goal: str = ""
    tools: tuple[str, ...] = ()
    handoff: tuple[str, ...] = ()
    memory: str = "local"
    permissions: tuple[tuple[str, str], ...] = ()
    capabilities: tuple[str, ...] = ()
    source_line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "type": self.type,
            "role": self.role,
            "goal": self.goal,
            "tools": list(self.tools),
            "handoff": list(self.handoff),
            "memory": self.memory,
            "permissions": {key: value for key, value in self.permissions},
            "capabilities": list(self.capabilities),
        }

    @classmethod
    def from_mapping(cls, data: Mapping[str, Any]) -> "AgentDefinition":
        memory_raw = data.get("memory", "local")
        memory = _clean_text(memory_raw).lower() if memory_raw is not None else "local"
        type_raw = data.get("type", "agent")
        agent_type = _clean_text(type_raw).lower() if type_raw is not None else "agent"
        source_line = data.get("source_line")
        return cls(
            name=_clean_text(data.get("name", "")),
            type=agent_type or "agent",
            role=_clean_text(data.get("role", "")),
            goal=_clean_text(data.get("goal", "")),
            tools=_clean_list(data.get("tools")),
            handoff=_clean_list(data.get("handoff")),
            memory=memory,
            permissions=_clean_permissions(data.get("permissions")),
            capabilities=_clean_list(data.get("capabilities")),
            source_line=source_line if isinstance(source_line, int) else None,
        )


def parse_agent(role: str, goal: str, tools: Iterable[str] | None = None,
                handoff: Iterable[str] | None = None, memory: str = "local",
                *, name: str = "", permissions: Mapping[str, str] | None = None,
                capabilities: Iterable[str] | None = None) -> dict[str, Any]:
    """Normalize agent fields into a JSON-serializable mapping."""
    definition = AgentDefinition(
        name=_clean_text(name),
        type="agent",
        role=_clean_text(role),
        goal=_clean_text(goal),
        tools=_clean_list(tools),
        handoff=_clean_list(handoff),
        memory=_clean_text(memory).lower(),
        permissions=_clean_permissions(permissions),
        capabilities=_clean_list(capabilities),
    )
    return definition.to_dict()


def validate_agent_definition(agent: AgentDefinition | Mapping[str, Any] | None, *,
                              known_tools: Iterable[str] | None = None,
                              known_agents: Iterable[str] | None = None) -> ValidationReport:
    """Validate an agent definition and return structured diagnostics."""
    report = ValidationReport()
    if agent is None:
        report.add("error", "AGENT-MISSING", "Agent definition is missing")
        return report
    if isinstance(agent, AgentDefinition):
        definition = agent
    elif isinstance(agent, Mapping):
        definition = AgentDefinition.from_mapping(agent)
    else:
        report.add("error", "AGENT-TYPE", "Agent definition must be a mapping or AgentDefinition")
        return report

    if definition.type != "agent":
        report.add("error", "AGENT-TYPE",
                   f"Agent declaration type must be 'agent', got '{definition.type}'")
    if definition.name and not DECLARATION_NAME_RE.match(definition.name):
        report.add("error", "AGENT-NAME",
                   f"Invalid agent name '{definition.name}'")
    if not definition.role:
        report.add("error", "AGENT-ROLE", "Agent requires a role")
    if not definition.goal:
        report.add("error", "AGENT-GOAL", "Agent requires a goal")
    if definition.memory not in VALID_MEMORY:
        report.add("error", "AGENT-MEMORY",
                   "Memory must be shared, local, or external")

    known_tool_set = {_clean_text(item) for item in known_tools} if known_tools is not None else None
    known_agent_set = {_clean_text(item) for item in known_agents} if known_agents is not None else None

    seen_tools: set[str] = set()
    for tool in definition.tools:
        if tool in seen_tools:
            report.add("error", "AGENT-TOOL-DUPLICATE", f"Duplicate tool: {tool}")
        seen_tools.add(tool)
        if known_tool_set is not None and tool not in known_tool_set:
            report.add("error", "AGENT-TOOL-UNKNOWN", f"Tool not declared: {tool}")

    seen_handoffs: set[str] = set()
    for target in definition.handoff:
        if target in seen_handoffs:
            report.add("error", "AGENT-HANDOFF-DUPLICATE", f"Duplicate handoff target: {target}")
        seen_handoffs.add(target)
        if definition.name and target.lower() == definition.name.lower():
            report.add("error", "AGENT-HANDOFF-SELF",
                       f"Agent cannot hand off to itself: {target}")
        if known_agent_set is not None and target not in known_agent_set:
            report.add("error", "AGENT-HANDOFF-UNKNOWN", f"Unknown handoff target: {target}")

    seen_permissions: set[str] = set()
    for key, value in definition.permissions:
        if key in seen_permissions:
            report.add("error", "AGENT-PERMISSION-DUPLICATE",
                       f"Duplicate permission key: {key}")
        seen_permissions.add(key)
        if not IDENTIFIER_RE.match(key):
            report.add("error", "AGENT-PERMISSION", f"Invalid permission key: '{key}'")
        if not value:
            report.add("error", "AGENT-PERMISSION",
                       f"Permission '{key}' requires a value")

    seen_capabilities: set[str] = set()
    for capability in definition.capabilities:
        if capability in seen_capabilities:
            report.add("warning", "AGENT-CAPABILITY-DUPLICATE",
                       f"Duplicate capability: {capability}")
        seen_capabilities.add(capability)
    return report


def validate_agent(agent: AgentDefinition | Mapping[str, Any] | None, *,
                   known_tools: Iterable[str] | None = None,
                   known_agents: Iterable[str] | None = None) -> list[str]:
    """Return deterministic error message strings for an agent definition."""
    return validate_agent_definition(
        agent, known_tools=known_tools, known_agents=known_agents
    ).messages()


@dataclass(frozen=True)
class _LexLine:
    number: int
    indent: int
    text: str


@dataclass
class AgentParseResult:
    """Result of parsing an agent declaration document."""

    agent: AgentDefinition | None
    diagnostics: list[Finding] = field(default_factory=list)

    @property
    def report(self) -> ValidationReport:
        return ValidationReport(list(self.diagnostics))

    @property
    def valid(self) -> bool:
        return not any(item.severity == "error" for item in self.diagnostics)

    def to_dict(self) -> dict[str, Any]:
        return {
            "agent": self.agent.to_dict() if self.agent is not None else None,
            "valid": self.valid,
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def _indent_width(line: str) -> int:
    width = 0
    for char in line:
        if char == " ":
            width += 1
        elif char == "\t":
            width += 2
        else:
            break
    return width


def _extract_heading_name(raw_lines: list[tuple[int, str]]) -> str | None:
    for _, raw in raw_lines:
        match = HEADING_RE.match(raw)
        if match:
            heading = match.group(1).strip()
            if heading.lower().startswith("agent"):
                remainder = heading[5:].lstrip(": -").strip()
                if remainder:
                    return remainder
    return None


def parse_agent_declaration(text: str, *,
                            known_tools: Iterable[str] | None = None,
                            known_agents: Iterable[str] | None = None) -> AgentParseResult:
    """Parse an indentation-based agent declaration and validate it."""
    diagnostics: list[Finding] = []
    if not isinstance(text, str) or not text.strip():
        diagnostics.append(Finding("error", "AGENT-EMPTY", "Agent declaration is empty"))
        return AgentParseResult(None, diagnostics)

    raw_lines = list(enumerate(text.splitlines(), 1))
    heading_name = _extract_heading_name(raw_lines)
    filtered: list[_LexLine] = []
    for number, raw in raw_lines:
        stripped = raw.strip()
        if not stripped or FENCE_RE.match(raw) or HEADING_RE.match(raw):
            continue
        filtered.append(_LexLine(number, _indent_width(raw), stripped))

    if not filtered:
        diagnostics.append(Finding("error", "AGENT-EMPTY", "Agent declaration is empty"))
        return AgentParseResult(None, diagnostics)

    baseline = min(line.indent for line in filtered)
    first = filtered[0]
    declaration_name = ""
    declaration_line: int | None = None
    body_start = 0
    if first.indent == baseline:
        match = re.match(r"^(agent|module)\s+(.+?)\s*$", first.text)
        if match:
            declaration_name = _clean_text(match.group(2))
            declaration_line = first.number
            body_start = 1
        else:
            diagnostics.append(Finding(
                "error", "AGENT-DECLARATION",
                "Expected 'agent <Name>' or 'module <Name>' declaration",
                first.number,
            ))
    if not declaration_name and heading_name:
        declaration_name = _clean_text(heading_name)

    section_order: list[tuple[str, int, str, list[_LexLine]]] = []
    seen_sections: set[str] = set()
    current: tuple[str, int, str, list[_LexLine]] | None = None
    for line in filtered[body_start:]:
        if line.indent <= baseline:
            match = SECTION_RE.match(line.text)
            if not match:
                diagnostics.append(Finding(
                    "error", "AGENT-SYNTAX",
                    f"Expected 'key: value' section, got '{line.text}'",
                    line.number,
                ))
                current = None
                continue
            key = match.group(1).lower()
            inline = match.group(2).strip()
            if key in seen_sections:
                diagnostics.append(Finding(
                    "error", "AGENT-DUPLICATE-SECTION",
                    f"Duplicate section: {key}",
                    line.number, key,
                ))
            seen_sections.add(key)
            if key not in KNOWN_SECTIONS:
                diagnostics.append(Finding(
                    "warning", "AGENT-UNKNOWN-SECTION",
                    f"Unknown agent section: {key}",
                    line.number, key,
                ))
            current = (key, line.number, inline, [])
            section_order.append(current)
        else:
            if current is None:
                diagnostics.append(Finding(
                    "error", "AGENT-INDENT",
                    "Indented line appears without a section header",
                    line.number,
                ))
                continue
            current[3].append(line)

    if not declaration_name and declaration_line is None and body_start == 0:
        if not any(item.code == "AGENT-DECLARATION" for item in diagnostics):
            diagnostics.append(Finding(
                "error", "AGENT-DECLARATION",
                "Expected 'agent <Name>' or 'module <Name>' declaration",
                first.number,
            ))

    values: dict[str, Any] = {
        "type": "agent", "role": "", "goal": "", "memory": "local",
        "tools": [], "handoff": [], "permissions": [], "capabilities": [],
    }
    permission_seen: set[str] = set()
    for key, line_number, inline, children in section_order:
        if key not in KNOWN_SECTIONS:
            continue
        if key in SCALAR_SECTIONS:
            parts: list[str] = []
            if inline:
                parts.append(inline)
            for child in children:
                if child.text:
                    parts.append(child.text)
            joined = " ".join(parts).strip()
            if key in ("role", "goal"):
                values[key] = joined
            elif key == "type":
                values[key] = joined.lower() if joined else ""
            elif key == "memory":
                values[key] = joined.lower()
        elif key in LIST_SECTIONS:
            items: list[str] = list(values[key])
            if inline:
                for part in inline.split(","):
                    cleaned = _clean_text(part)
                    if cleaned:
                        items.append(cleaned)
            for child in children:
                match = re.match(r"^-\s*(.*)$", child.text)
                if not match:
                    diagnostics.append(Finding(
                        "error", "AGENT-LIST-SYNTAX",
                        f"List section '{key}' expects '- item' entries",
                        child.number, key,
                    ))
                    continue
                item = _clean_text(match.group(1))
                if not item:
                    diagnostics.append(Finding(
                        "error", "AGENT-EMPTY-ITEM",
                        f"Empty item in '{key}' list",
                        child.number, key,
                    ))
                    continue
                items.append(item)
            values[key] = items
        elif key == "permissions":
            entries: list[tuple[str, str]] = list(values["permissions"])
            if inline:
                diagnostics.append(Finding(
                    "error", "AGENT-PERMISSION-SYNTAX",
                    "Permissions require indented 'key: value' entries",
                    line_number, key,
                ))
            for child in children:
                match = PERMISSION_RE.match(child.text)
                if not match:
                    diagnostics.append(Finding(
                        "error", "AGENT-PERMISSION-SYNTAX",
                        "Permission entry must be 'key: value'",
                        child.number, key,
                    ))
                    continue
                perm_key = match.group(1)
                perm_value = match.group(2).strip()
                if perm_key in permission_seen:
                    diagnostics.append(Finding(
                        "error", "AGENT-PERMISSION-DUPLICATE",
                        f"Duplicate permission key: {perm_key}",
                        child.number, key,
                    ))
                permission_seen.add(perm_key)
                entries.append((perm_key, perm_value))
            values["permissions"] = entries

    if declaration_line is None and not declaration_name:
        return AgentParseResult(None, diagnostics)

    definition = AgentDefinition(
        name=declaration_name,
        type=values["type"],
        role=values["role"],
        goal=values["goal"],
        tools=tuple(values["tools"]),
        handoff=tuple(values["handoff"]),
        memory=values["memory"],
        permissions=tuple(values["permissions"]),
        capabilities=tuple(values["capabilities"]),
        source_line=declaration_line,
    )
    validation = validate_agent_definition(
        definition, known_tools=known_tools, known_agents=known_agents
    )
    diagnostics.extend(validation.diagnostics)
    return AgentParseResult(definition, diagnostics)


parse_and_validate_agent = parse_agent_declaration


def document_agent(agent: AgentDefinition | Mapping[str, Any]) -> str:
    """Render an agent definition as deterministic Markdown."""
    definition = agent if isinstance(agent, AgentDefinition) else AgentDefinition.from_mapping(agent)
    lines = ["## Agent Summary", ""]
    lines.append(f"- **Name**: {definition.name or 'unnamed'}")
    lines.append(f"- **Type**: `{definition.type or 'agent'}`")
    lines.append(f"- **Role**: `{definition.role or 'unspecified'}`")
    lines.append(f"- **Goal**: `{definition.goal or 'unspecified'}`")
    lines.append(f"- **Memory**: `{definition.memory or 'unspecified'}`")
    lines.append("")
    lines.extend(["### Tools", ""])
    if definition.tools:
        lines.extend(f"- `{tool}`" for tool in definition.tools)
    else:
        lines.append("No tools declared.")
    lines.append("")
    lines.extend(["### Handoff", ""])
    if definition.handoff:
        lines.extend(f"- `{target}`" for target in definition.handoff)
    else:
        lines.append("No handoff targets declared.")
    lines.append("")
    lines.extend(["### Permissions", ""])
    if definition.permissions:
        lines.extend(["| Resource | Access |", "|----------|--------|"])
        for key, value in definition.permissions:
            lines.append(f"| `{key}` | `{value}` |")
    else:
        lines.append("No permissions declared.")
    lines.append("")
    lines.extend(["### Capabilities", ""])
    if definition.capabilities:
        lines.extend(f"- {capability}" for capability in definition.capabilities)
    else:
        lines.append("No capabilities declared.")
    lines.append("")
    return "\n".join(lines).rstrip() + "\n"
```

## Tests

### Input

```yaml
role: Research
goal: Gather findings
tools:
  - Search
memory: shared
```

### Expected

```yaml
valid: true
errors: []
```

### Test Cases

```python
def test_parse_agent_normalizes_fields():
    agent = parse_agent(
        "  Research  ", " Gather findings ",
        tools=[" Search ", ""], handoff=["Writer"],
        memory=" SHARED ", name="Researcher",
        permissions={"filesystem": " read "},
        capabilities=["summarize"],
    )
    assert agent["role"] == "Research"
    assert agent["goal"] == "Gather findings"
    assert agent["tools"] == ["Search"]
    assert agent["handoff"] == ["Writer"]
    assert agent["memory"] == "shared"
    assert agent["permissions"] == {"filesystem": "read"}
    assert agent["capabilities"] == ["summarize"]
    assert agent["type"] == "agent" and agent["name"] == "Researcher"


def test_validate_agent_compatibility_errors():
    assert validate_agent(parse_agent("Research", "Gather findings", memory="shared")) == []
    assert validate_agent(parse_agent("", "Gather findings")) == ["Agent requires a role"]
    assert validate_agent(parse_agent("Research", "")) == ["Agent requires a goal"]
    assert validate_agent(parse_agent("Research", "Gather", memory="cloud")) == [
        "Memory must be shared, local, or external"
    ]
    assert validate_agent(None) == ["Agent definition is missing"]


def test_validate_agent_known_references_and_duplicates():
    agent = parse_agent(
        "Research", "Gather", tools=["Search", "Search", "Shell"],
        handoff=["Writer", "Writer", "Researcher"],
        name="Researcher",
    )
    messages = validate_agent(
        agent, known_tools=["Search"], known_agents=["Writer"]
    )
    assert "Duplicate tool: Search" in messages
    assert "Tool not declared: Shell" in messages
    assert "Duplicate handoff target: Writer" in messages
    assert "Unknown handoff target: Researcher" in messages or "Agent cannot hand off to itself: Researcher" in messages
    assert messages.count("Duplicate handoff target: Writer") == 1
    self_only = validate_agent(parse_agent("R", "G", handoff=["me"], name="Me"))
    assert self_only == ["Agent cannot hand off to itself: me"]


def test_validate_agent_permissions_and_capabilities():
    agent = parse_agent(
        "R", "G", permissions={"filesystem": "read", "": ""},
        capabilities=["plan", "plan"],
    )
    report = validate_agent_definition(agent)
    codes = [item.code for item in report.diagnostics]
    assert "AGENT-PERMISSION" in codes
    assert "AGENT-CAPABILITY-DUPLICATE" in codes
    assert report.valid is False
    ok = validate_agent_definition(parse_agent(
        "R", "G", memory="external", permissions={"python": "sandbox"}
    ))
    assert ok.valid and not ok.warnings


def test_parse_agent_declaration_valid_document():
    text = "\n".join([
        "module ResearchAgent",
        "",
        "type:",
        "    agent",
        "role:",
        "    Research",
        "goal:",
        "    Gather structured findings for each sub question",
        "memory:",
        "    shared",
        "tools:",
        "    - Search",
        "    - Python",
        "handoff:",
        "    - Writer",
        "permissions:",
        "    filesystem: read",
        "    network: internet",
        "capabilities:",
        "    - search",
        "    - summarize",
    ])
    result = parse_agent_declaration(
        text, known_tools=["Search", "Python"], known_agents=["Writer"]
    )
    assert result.valid and result.agent is not None, result.diagnostics
    assert result.agent.name == "ResearchAgent"
    assert result.agent.role == "Research"
    assert result.agent.memory == "shared"
    assert result.agent.tools == ("Search", "Python")
    assert result.agent.handoff == ("Writer",)
    assert result.agent.permissions == (("filesystem", "read"), ("network", "internet"))
    assert result.agent.capabilities == ("search", "summarize")


def test_parse_agent_declaration_missing_and_bad_sections():
    result = parse_agent_declaration("agent Nightly\n\ntype:\n  tool\nrole:\n  Ops\n")
    codes = {item.code for item in result.diagnostics}
    assert {"AGENT-TYPE", "AGENT-GOAL"} <= codes
    assert result.agent is not None and result.agent.type == "tool"
    bad_memory = parse_agent_declaration(
        "module Planner\nrole: Plan\ngoal: Coordinate\nmemory: cloud\n"
    )
    assert any(item.code == "AGENT-MEMORY" for item in bad_memory.diagnostics)
    missing_decl = parse_agent_declaration("role:\n  Research\ngoal:\n  Find\n")
    assert any(item.code == "AGENT-DECLARATION" for item in missing_decl.diagnostics)
    assert missing_decl.agent is None


def test_parse_agent_declaration_duplicate_unknown_and_syntax():
    text = "\n".join([
        "module Probe",
        "role: Research",
        "role: Again",
        "goal: Find facts",
        "limits:",
        "  - one",
        "tools:",
        "  Search, Shell",
        "  not-a-list",
        "  - ",
        "permissions:",
        "  filesystem read",
        "  filesystem: read",
        "  filesystem: write",
        "stray",
        "  orphan",
    ])
    result = parse_agent_declaration(text)
    codes = {item.code for item in result.diagnostics}
    assert "AGENT-DUPLICATE-SECTION" in codes
    assert "AGENT-UNKNOWN-SECTION" in codes
    assert "AGENT-LIST-SYNTAX" in codes
    assert "AGENT-EMPTY-ITEM" in codes
    assert "AGENT-PERMISSION-SYNTAX" in codes
    assert "AGENT-PERMISSION-DUPLICATE" in codes
    assert "AGENT-SYNTAX" in codes
    assert any(item.severity == "warning" and item.code == "AGENT-UNKNOWN-SECTION"
               for item in result.diagnostics)


def test_parse_agent_declaration_fences_headings_and_errors():
    wrapped = "\n".join([
        "## Agent: Writer",
        "",
        "```text",
        "module Writer",
        "type:",
        "  agent",
        "role:",
        "  Writing",
        "goal:",
        "  Produce a concise report",
        "memory:",
        "  local",
        "```",
    ])
    result = parse_agent_declaration(wrapped)
    assert result.valid and result.agent is not None, result.diagnostics
    assert result.agent.name == "Writer"
    assert result.agent.memory == "local"
    empty = parse_agent_declaration("   \n")
    assert any(item.code == "AGENT-EMPTY" for item in empty.diagnostics)
    inline = parse_agent_declaration(
        "agent Inline\nrole: Audit\ngoal: Check controls\nmemory: external\n"
        "capabilities: verify, report\n"
    )
    assert inline.valid and inline.agent is not None, inline.diagnostics
    assert inline.agent.capabilities == ("verify", "report")
    assert inline.agent.memory == "external"


def test_document_agent_and_result_serialization():
    agent = AgentDefinition.from_mapping(parse_agent(
        "Research", "Gather findings", tools=["Search"], handoff=["Writer"],
        memory="shared", name="Researcher",
        permissions={"filesystem": "read"}, capabilities=["summarize"],
    ))
    document = document_agent(agent)
    assert document.startswith("## Agent Summary")
    assert "`Research`" in document and "`Search`" in document
    assert "| `filesystem` | `read` |" in document
    result = parse_agent_declaration("module M\nrole: R\ngoal: G\n")
    payload = result.to_dict()
    assert payload["valid"] is True and payload["agent"]["name"] == "M"
    assert result.report.valid
```

## Examples

### Parse and validate an agent definition

```python
agent = parse_agent("Research", "Gather findings", tools=["Search"], memory="shared")
errors = validate_agent(agent)
print(agent, errors)
```

### Parse a complete declaration document

```python
text = """module Researcher
type:
  agent
role:
  Research
goal:
  Gather structured findings for each sub question
memory:
  shared
tools:
  - Search
  - Python
handoff:
  - Writer
"""
result = parse_agent_declaration(text, known_tools=["Search", "Python"], known_agents=["Writer"])
print(result.valid, result.agent.tools if result.agent else None)
```

### Expected Flow

```text
Definition -> Lex Indentation -> Parse Sections -> Validate Rules -> Result
```

### Diagnose a malformed declaration

```python
bad = "agent Scout\ntype:\n  tool\nrole:\n  Search\ngoal:\n  Find\nmemory:\n  cloud\n"
result = parse_agent_declaration(bad)
for finding in result.diagnostics:
    print(finding.code, finding.message)
```

### Render an agent summary

```python
summary = document_agent(parse_agent(
    "Research", "Gather findings", name="Researcher",
    tools=["Search"], handoff=["Writer"],
    permissions={"filesystem": "read"}, memory="shared",
))
print(summary)
```

## Conformance

- [ ] `agent <Name>` and `module <Name>` declarations are both accepted.
- [ ] Outer Markdown headings and code fences are ignored without hiding body errors.
- [ ] The `type` section is validated as `agent` when present.
- [ ] Missing `role` produces `AGENT-ROLE`; missing `goal` produces `AGENT-GOAL`.
- [ ] Memory accepts only `shared`, `local`, or `external`; default is `local`.
- [ ] Tool, handoff, and capability lists require `- item` entries.
- [ ] Duplicate tools, handoffs, permissions, and sections are reported.
- [ ] Self-handoff produces `AGENT-HANDOFF-SELF`.
- [ ] Known tool and agent references are checked when reference sets are supplied.
- [ ] Permission entries require identifier keys and non-empty values.
- [ ] Unknown sections produce warnings without discarding other diagnostics.
- [ ] `validate_agent` returns deterministic message strings for legacy callers.
- [ ] `document_agent` renders name, role, goal, memory, tools, handoffs,
      permissions, and capabilities deterministically.
- [ ] All operations are pure, stdlib-only, and produce no network or filesystem effects.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Empty declaration | `AGENT-EMPTY` | Provide a full declaration body |
| Missing declaration line | `AGENT-DECLARATION` | Start with `agent <Name>` or `module <Name>` |
| Wrong type | `AGENT-TYPE` | Set `type:` to `agent` |
| Invalid declaration name | `AGENT-NAME` | Use an identifier without spaces or punctuation |
| Missing role | `AGENT-ROLE` / `Agent requires a role` | Add a non-empty `role` section |
| Missing goal | `AGENT-GOAL` / `Agent requires a goal` | Add a non-empty `goal` section |
| Unknown memory mode | `AGENT-MEMORY` | Choose `shared`, `local`, or `external` |
| Duplicate section | `AGENT-DUPLICATE-SECTION` | Merge the repeated section into one block |
| Unrecognized section | `AGENT-UNKNOWN-SECTION` | Remove or rename the custom section |
| Malformed list entry | `AGENT-LIST-SYNTAX` | Use one `- item` entry per line |
| Empty list item | `AGENT-EMPTY-ITEM` | Give the entry a value or remove it |
| Malformed permission | `AGENT-PERMISSION-SYNTAX` | Use `key: value` under `permissions:` |
| Duplicate permission | `AGENT-PERMISSION-DUPLICATE` | Keep one entry per resource key |
| Duplicate tool | `AGENT-TOOL-DUPLICATE` | Remove repeated tool names |
| Undeclared tool | `AGENT-TOOL-UNKNOWN` | Add a Tool module or remove the tool |
| Duplicate handoff | `AGENT-HANDOFF-DUPLICATE` | Keep one handoff target per agent |
| Self-handoff | `AGENT-HANDOFF-SELF` | Remove the agent from its own handoff list |
| Unknown handoff | `AGENT-HANDOFF-UNKNOWN` | Declare the target agent in the system |
| Indented orphan line | `AGENT-INDENT` | Move the line beneath a valid section header |
| Malformed top-level line | `AGENT-SYNTAX` | Use `key:` on its own line |

## Quick Reference

- Declaration: `agent <Name>` or `module <Name>`
- Required sections: `role`, `goal`
- Optional scalar: `type: agent`, `memory: local|shared|external`
- List sections: `tools`, `handoff`, `capabilities` with `- item` lines
- Map section: `permissions` with `key: value` lines
- One-way handoffs; self-handoff forbidden
- Duplicate tools and handoffs are errors
- Stable diagnostic codes and line numbers from document parsing

| Function | Purpose |
|----------|---------|
| `parse_agent(...)` | Normalize fields into a mapping |
| `validate_agent(agent, known_tools=..., known_agents=...)` | Return error message strings |
| `validate_agent_definition(agent, ...)` | Return a structured `ValidationReport` |
| `parse_agent_declaration(text, ...)` | Parse and validate a declaration document |
| `document_agent(agent)` | Render a deterministic Markdown summary |

## Related Modules

- [System Grammar](../grammar/system-grammar.mam) declares systems of agents, modules, and edges.
- [Workflow Grammar](../grammar/workflow-grammar.mam) describes execution steps that agents perform.
- [Tokens Module](../grammar/tokens.mam) defines the lexical tokens used by MAM grammars.
- [Capabilities Section](../sections/capabilities.mam) documents the operations an agent exposes.
- [Permissions Section](../sections/permissions.mam) documents resource constraints for agents.
- [Tests Section](../sections/tests.mam) provides validation fixtures and assertions.

## References

- [MAM Agent Grammar](agent-grammar.md)
- [MAM Agent Grammar BNF](agent-grammar.bnf)
- [MAM v2 Grammar](grammar-v2.bnf)
- [MAM v3 Grammar](grammar-v3.bnf)
- [MAM Token Reference](token-reference.md)
- [MAM AST Specification](ast-specification.md)
- [MAM Specification v2.0.0](../SPEC.md)
