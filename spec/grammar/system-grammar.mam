---
# MAM Metadata
id: grammar-system
name: System Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the MAM system grammar: modules, agents, edges, memory, and policy
  declarations, plus a parser and validator for system definitions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - system
  - specification

capabilities:
  - parse_system
  - validate_system

permissions:
  memory:
    - local
---

# System Grammar Module

## Purpose

Defines the grammar for MAM system declarations and provides a complete,
deterministic reference parser and validator. A system composes modules, agents,
tools, dependencies, edges, memory, permissions, capabilities, and an optional
policy module into one executable composition.

The implementation follows `system-grammar.bnf`, `system-grammar.md`,
`grammar-v2.bnf`, and `grammar-v3.bnf`. It accepts the canonical
`system <Name>` declaration and the `module <Name>` alternative with a
`type: system` body. The parser lexes indentation-based sections, normalizes
list and map entries into immutable records, and validates structural rules
including member resolution, unique agent roles, the ten-agent limit, acyclic
edges, policy declaration, memory mode, permissions, and dependencies.

Two interface layers are provided:

1. **Object layer** - `parse_system` and `validate_system` preserve the compact
   mapping-based interface and error-string list used by existing callers.
2. **Document layer** - `parse_system_declaration` parses complete declaration
   text and returns line-addressable diagnostics with stable codes.

Everything is standard-library only and deterministic; no network or filesystem
effects occur during parsing or validation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| modules | list | Yes | Member module names; an empty list is invalid |
| agents | list | No | Agent roles contained in the system; at most ten, unique |
| edges | list | No | Directed edges as tuples, mappings, `Edge` values, or `source -> target [condition]` strings |
| policy | string | No | Policy module name; when present must be a declared module |
| memory | string | No | Memory mode `shared`, `local`, or `external` |
| tools | list | No | Tool module names referenced by the system |
| permissions | object | No | Resource permission map such as `filesystem: read` |
| capabilities | list | No | Operations exposed by the system |
| dependencies | list | No | Module dependencies with optional version details |
| name | string | No | Declaration name rendered in summaries |
| content | string | No | Full system declaration text for the document parser |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| system | object | Parsed, normalized system definition |
| errors | list | Human-readable error message strings |
| valid | bool | True when no error diagnostics exist |
| diagnostics | list | Findings with severity, stable code, message, line, and section |
| document | string | Deterministic Markdown summary of a system definition |

## Capabilities

### parse_system

Accepts object-level fields, normalizes lists and edges, and returns a mapping
with `name`, `type`, `modules`, `agents`, `tools`, `edges`, `memory`,
`memory_target`, `policy`, `permissions`, `capabilities`, and `dependencies`.
Edge inputs may be two-item sequences, mappings, `Edge` instances, or arrow
strings with an optional bracketed condition.

### validate_system

Validates modules, duplicates, agent uniqueness and count, edge endpoints,
acyclicity, policy membership, memory mode and target, permissions, and
dependencies. Returns a deterministic list of error message strings.

### Additional Helpers

`parse_system_declaration` parses full indentation-based declaration documents.
`validate_system_definition` returns a structured `ValidationReport`.
`document_system` renders a deterministic Markdown summary.

## Rules

- A declaration MUST begin with `system <Name>` or `module <Name>`.
- The `type` section, when present, MUST contain exactly `system`.
- At least one module MUST be declared; an empty system is invalid.
- Module, agent, tool, capability, and dependency names MUST be unique;
  duplicates are errors except duplicate capabilities, which are warnings.
- Agent roles MUST be unique within a system and at most 10 agents are allowed.
- Edges MUST use `->` syntax and MAY carry a condition in square brackets.
- Every edge source and target MUST resolve to a known member: a module,
  agent, or tool in the system.
- Edges MUST be acyclic; a back edge or self-loop is an error.
- Shared memory and a policy are each declared at most once per system.
- A declared policy MUST resolve to a member module.
- Memory mode MUST be `shared`, `local`, or `external`; a named memory target
  MUST resolve to a member module.
- Permissions MUST use `key: value` entries with identifier keys and non-empty
  values; duplicate keys are errors.
- Dependencies MUST use `- name` entries and MAY include a nested `version:`
  detail; malformed or orphaned detail lines are errors.
- Unknown sections produce warnings rather than silent data loss.
- Duplicate sections, malformed list entries, malformed edges, and malformed
  permission entries produce errors.
- Diagnostics MUST be deterministic, report all issues, and never depend on
  filesystem or network state.

### Declaration Sections

| Section | Form | Constraint |
|---------|------|------------|
| `type:` | scalar `system` | Optional; must equal `system` when present |
| `agents:` | `- name` list | Optional; unique, at most 10 |
| `modules:` | `- name` list | Required and non-empty |
| `tools:` | `- name` list | Optional; unique |
| `memory:` | `shared: Name`, `external: Name`, or mode | Valid mode; known target |
| `edges:` | `source -> target [condition]` | Known members, acyclic |
| `policy:` | scalar module name | Must be a declared module |
| `permissions:` | `key: value` map | Identifier keys, non-empty values |
| `capabilities:` | `- name` list | Optional; unique |
| `dependencies:` | `- name` with nested `version:` | Optional; unique names |

### Diagnostic Codes

| Code | Severity | Meaning |
|------|----------|---------|
| `SYS-EMPTY` | error | Declaration text is empty |
| `SYS-MISSING` | error | Validation received no system definition |
| `SYS-DECLARATION` | error | Missing or malformed `system`/`module` line |
| `SYS-TYPE` | error | Declaration type is not `system` |
| `SYS-SYNTAX` | error | Top-level line is not a `key: value` section |
| `SYS-INDENT` | error | Indented line appears before any section header |
| `SYS-DUPLICATE-SECTION` | error | Same section declared more than once |
| `SYS-UNKNOWN-SECTION` | warning | Unrecognized section name |
| `SYS-LIST-SYNTAX` | error | List section line is not a `- item` entry |
| `SYS-EMPTY-ITEM` | error | List entry has no value |
| `SYS-EDGE-SYNTAX` | error | Edge line lacks the `source -> target` form |
| `SYS-PERMISSION-SYNTAX` | error | Permission line is not `key: value` |
| `SYS-PERMISSION-DUPLICATE` | error | Permission key repeated |
| `SYS-PERMISSION` | error | Permission key or value is malformed |
| `SYS-DEPENDENCY-SYNTAX` | error | Dependency entry or detail is malformed |
| `SYS-DEPENDENCY-DUPLICATE` | error | Dependency name repeated |
| `SYS-DEPENDENCY-DETAIL` | error | Unsupported dependency detail key |
| `SYS-NO-MODULES` / `System has no modules` | error | System declares no modules |
| `SYS-DUPLICATE-MODULE` | error | Module name repeated |
| `SYS-DUPLICATE-AGENT` | error | Duplicate agent role |
| `SYS-AGENT-LIMIT` | error | More than ten agents declared |
| `SYS-DUPLICATE-TOOL` | error | Tool name repeated |
| `SYS-EDGE-SOURCE` | error | Unknown edge source |
| `SYS-EDGE-TARGET` | error | Unknown edge target |
| `SYS-CYCLE` | error | Cyclic system edges detected |
| `SYS-POLICY` | error | Policy is not a declared module |
| `SYS-MEMORY` | error | Invalid memory mode |
| `SYS-MEMORY-TARGET` | error | Unknown memory module |
| `SYS-CAPABILITY-DUPLICATE` | warning | Capability listed more than once |

## Workflow

```mermaid
flowchart TD
    A[System Declaration Text] --> B[Strip Fences and Headings]
    B --> C[Lex Lines and Indentation]
    C --> D{Declaration Present?}
    D -->|No| E[Report SYS-DECLARATION]
    D -->|Yes| F[Parse Sections into Blocks]
    F --> G[Build SystemDefinition]
    G --> H[Validate Members and Duplicates]
    H --> I[Validate Edges and Cycles]
    I --> J[Validate Memory Policy Permissions]
    J --> K{Errors?}
    K -->|Yes| L[Return Diagnostics]
    K -->|No| M[Return Valid System]
    E --> L
```

## Python

```python
"""Reference parser and validator for MAM system declarations (stdlib only)."""

from dataclasses import dataclass, field
import re
from typing import Any, Iterable, Mapping

IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
DECLARATION_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_-]*$")
SECTION_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$")
PERMISSION_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$")
LIST_ITEM_RE = re.compile(r"^-\s*(.*)$")
HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*$")
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
EDGE_RE = re.compile(
    r"^(?P<source>[^\[\]]+?)\s*->\s*(?P<target>[^\[\]]+?)"
    r"(?:\s*\[(?P<condition>[^\]]*)\])?\s*$"
)
MEMORY_TARGET_RE = re.compile(r"^(shared|external)\s*:\s*(.+?)\s*$", re.IGNORECASE)
VALID_MEMORY = ("shared", "local", "external")
MAX_AGENTS = 10
KNOWN_SECTIONS = frozenset({
    "type", "agents", "modules", "tools", "memory", "edges", "policy",
    "permissions", "capabilities", "dependencies",
})
LIST_SECTIONS = frozenset({"agents", "modules", "tools", "capabilities"})
SCALAR_SECTIONS = frozenset({"type", "policy"})


@dataclass(frozen=True)
class Finding:
    """A parse or validation diagnostic with severity and stable code."""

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
    if isinstance(value, Mapping):
        return tuple(_clean_text(item) for item in value if _clean_text(item))
    items: list[str] = []
    for entry in value:
        cleaned = _clean_text(entry)
        if cleaned:
            items.append(cleaned)
    return tuple(items)


@dataclass(frozen=True)
class Edge:
    """Directed system edge with an optional guard condition."""

    source: str
    target: str
    condition: str | None = None

    def __iter__(self):
        yield self.source
        yield self.target

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"source": self.source, "target": self.target}
        if self.condition is not None:
            data["condition"] = self.condition
        return data


@dataclass(frozen=True)
class Dependency:
    """Named module dependency with an optional version string."""

    name: str
    version: str | None = None

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"name": self.name}
        if self.version is not None:
            data["version"] = self.version
        return data


def normalize_edge(value: Any) -> Edge | None:
    """Convert a tuple, list, mapping, string, or Edge into an Edge."""
    if isinstance(value, Edge):
        source, target, condition = value.source, value.target, value.condition
    elif isinstance(value, Mapping):
        source = _clean_text(value.get("source", ""))
        target = _clean_text(value.get("target", ""))
        condition_raw = value.get("condition")
        condition = _clean_text(condition_raw) if condition_raw is not None else None
        if condition == "":
            condition = None
    elif isinstance(value, str):
        match = EDGE_RE.match(value.strip())
        if not match:
            return None
        source = _clean_text(match.group("source"))
        target = _clean_text(match.group("target"))
        condition_raw = match.group("condition")
        condition = _clean_text(condition_raw) if condition_raw is not None else None
        if condition == "":
            condition = None
    elif isinstance(value, (tuple, list)) and len(value) >= 2:
        source = _clean_text(value[0])
        target = _clean_text(value[1])
        condition_raw = value[2] if len(value) > 2 else None
        condition = _clean_text(condition_raw) if condition_raw is not None else None
        if condition == "":
            condition = None
    else:
        return None
    if not source or not target:
        return None
    return Edge(source, target, condition)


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
    return tuple((_clean_text(key), _clean_text(item)) for key, item in pairs)


def _clean_dependencies(value: Any) -> tuple[Dependency, ...]:
    if value is None:
        return ()
    result: list[Dependency] = []
    for entry in value:
        if isinstance(entry, Dependency):
            result.append(entry)
        elif isinstance(entry, Mapping):
            name = _clean_text(entry.get("name", ""))
            version_raw = entry.get("version")
            version = _clean_text(version_raw) if version_raw is not None else None
            if name:
                result.append(Dependency(name, version or None))
        elif isinstance(entry, (tuple, list)) and entry:
            name = _clean_text(entry[0])
            version = _clean_text(entry[1]) if len(entry) > 1 else None
            if name:
                result.append(Dependency(name, version or None))
        elif isinstance(entry, str):
            cleaned = _clean_text(entry)
            if cleaned:
                result.append(Dependency(cleaned))
    return tuple(result)


def _memory_parts(memory: Any, memory_target: Any = None) -> tuple[str | None, str | None]:
    if isinstance(memory, Mapping):
        mode = _clean_text(memory.get("mode", memory.get("type", ""))).lower()
        target_raw = memory.get("target")
        target = _clean_text(target_raw) if target_raw is not None else None
        return mode or None, target or None
    if memory is None:
        return None, None
    mode = _clean_text(memory).lower()
    target = _clean_text(memory_target) if memory_target is not None else None
    return mode or None, target or None


@dataclass(frozen=True)
class SystemDefinition:
    """Normalized system declaration model."""

    name: str = ""
    type: str = "system"
    modules: tuple[str, ...] = ()
    agents: tuple[str, ...] = ()
    tools: tuple[str, ...] = ()
    edges: tuple[Edge, ...] = ()
    memory: str | None = None
    memory_target: str | None = None
    policy: str | None = None
    permissions: tuple[tuple[str, str], ...] = ()
    capabilities: tuple[str, ...] = ()
    dependencies: tuple[Dependency, ...] = ()
    source_line: int | None = None

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "name": self.name,
            "type": self.type,
            "modules": list(self.modules),
            "agents": list(self.agents),
            "tools": list(self.tools),
            "edges": [edge.to_dict() for edge in self.edges],
            "permissions": {key: value for key, value in self.permissions},
            "capabilities": list(self.capabilities),
            "dependencies": [dependency.to_dict() for dependency in self.dependencies],
        }
        if self.memory is not None:
            data["memory"] = self.memory
        if self.memory_target is not None:
            data["memory_target"] = self.memory_target
        if self.policy is not None:
            data["policy"] = self.policy
        return data

    @classmethod
    def from_mapping(cls, data: Mapping[str, Any]) -> "SystemDefinition":
        type_raw = data.get("type", "system")
        system_type = _clean_text(type_raw).lower() if type_raw is not None else "system"
        edges: list[Edge] = []
        for raw_edge in data.get("edges", ()) or ():
            edge = normalize_edge(raw_edge)
            if edge is not None:
                edges.append(edge)
        memory_mode, memory_target = _memory_parts(
            data.get("memory"), data.get("memory_target")
        )
        policy_raw = data.get("policy")
        policy = _clean_text(policy_raw) if policy_raw is not None else None
        source_line = data.get("source_line")
        return cls(
            name=_clean_text(data.get("name", "")),
            type=system_type or "system",
            modules=_clean_list(data.get("modules")),
            agents=_clean_list(data.get("agents")),
            tools=_clean_list(data.get("tools")),
            edges=tuple(edges),
            memory=memory_mode,
            memory_target=memory_target,
            policy=policy or None,
            permissions=_clean_permissions(data.get("permissions")),
            capabilities=_clean_list(data.get("capabilities")),
            dependencies=_clean_dependencies(data.get("dependencies")),
            source_line=source_line if isinstance(source_line, int) else None,
        )


def parse_system(modules: Iterable[str], agents: Iterable[str] | None = None,
                 edges: Iterable[Any] | None = None, policy: str | None = None,
                 *, memory: str | Mapping[str, Any] | None = None,
                 memory_target: str | None = None,
                 tools: Iterable[str] | None = None,
                 permissions: Iterable[Any] | Mapping[str, str] | None = None,
                 capabilities: Iterable[str] | None = None,
                 dependencies: Iterable[Any] | None = None,
                 name: str = "") -> dict[str, Any]:
    """Normalize system fields into a mapping preserving the legacy shape."""
    edge_values: list[Edge] = []
    for raw_edge in edges or ():
        edge = normalize_edge(raw_edge)
        if edge is not None:
            edge_values.append(edge)
    memory_mode, resolved_target = _memory_parts(memory, memory_target)
    definition = SystemDefinition(
        name=_clean_text(name),
        type="system",
        modules=_clean_list(modules),
        agents=_clean_list(agents),
        tools=_clean_list(tools),
        edges=tuple(edge_values),
        memory=memory_mode,
        memory_target=resolved_target,
        policy=_clean_text(policy) or None,
        permissions=_clean_permissions(permissions),
        capabilities=_clean_list(capabilities),
        dependencies=_clean_dependencies(dependencies),
    )
    return {
        "name": definition.name,
        "type": definition.type,
        "modules": list(definition.modules),
        "agents": list(definition.agents),
        "tools": list(definition.tools),
        "edges": list(definition.edges),
        "memory": definition.memory,
        "memory_target": definition.memory_target,
        "policy": definition.policy,
        "permissions": [list(pair) for pair in definition.permissions],
        "capabilities": list(definition.capabilities),
        "dependencies": [dependency.to_dict() for dependency in definition.dependencies],
    }


def _has_cycle(nodes: set[str], edges: tuple[Edge, ...]) -> bool:
    adjacency: dict[str, list[str]] = {}
    for edge in edges:
        adjacency.setdefault(edge.source, []).append(edge.target)
    state: dict[str, int] = {}

    def visit(node: str) -> bool:
        status = state.get(node, 0)
        if status == 1:
            return True
        if status == 2:
            return False
        state[node] = 1
        for neighbor in sorted(adjacency.get(node, [])):
            if neighbor in nodes and visit(neighbor):
                return True
        state[node] = 2
        return False

    for node in sorted(nodes):
        if state.get(node, 0) == 0 and visit(node):
            return True
    return False


def validate_system_definition(system: SystemDefinition | Mapping[str, Any] | None) -> ValidationReport:
    """Validate a system definition and return structured diagnostics."""
    report = ValidationReport()
    if system is None:
        report.add("error", "SYS-MISSING", "System definition is missing")
        return report
    if isinstance(system, SystemDefinition):
        definition = system
    elif isinstance(system, Mapping):
        definition = SystemDefinition.from_mapping(system)
    else:
        report.add("error", "SYS-TYPE", "System definition must be a mapping or SystemDefinition")
        return report

    if definition.type != "system":
        report.add("error", "SYS-TYPE",
                   f"System declaration type must be 'system', got '{definition.type}'")
    if definition.name and not DECLARATION_NAME_RE.match(definition.name):
        report.add("error", "SYS-NAME", f"Invalid system name '{definition.name}'")
    if not definition.modules:
        report.add("error", "SYS-EMPTY", "System has no modules")

    seen: set[str] = set()
    for module in definition.modules:
        if module in seen:
            report.add("error", "SYS-DUPLICATE-MODULE", f"Duplicate system member: {module}")
        seen.add(module)

    seen_agents: set[str] = set()
    for role_name in definition.agents:
        if role_name in seen_agents:
            report.add("error", "SYS-DUPLICATE-AGENT", f"Duplicate agent role: {role_name}")
        seen_agents.add(role_name)
    if len(definition.agents) > MAX_AGENTS:
        report.add("error", "SYS-AGENT-LIMIT",
                   f"Too many agents: {len(definition.agents)}")

    seen_tools: set[str] = set()
    for tool in definition.tools:
        if tool in seen_tools:
            report.add("error", "SYS-DUPLICATE-TOOL", f"Duplicate tool: {tool}")
        seen_tools.add(tool)

    members = set(definition.modules) | set(definition.agents) | set(definition.tools)
    for edge in definition.edges:
        if edge.source not in members:
            report.add("error", "SYS-EDGE-SOURCE", f"Unknown edge source: {edge.source}")
        if edge.target not in members:
            report.add("error", "SYS-EDGE-TARGET", f"Unknown edge target: {edge.target}")
    if definition.edges and _has_cycle(members, definition.edges):
        report.add("error", "SYS-CYCLE", "Cyclic system edges")

    if definition.policy and definition.policy not in definition.modules:
        report.add("error", "SYS-POLICY", f"Unknown policy module: {definition.policy}")

    if definition.memory is not None:
        if definition.memory not in VALID_MEMORY:
            report.add("error", "SYS-MEMORY",
                       "Memory must be shared, local, or external")
        if definition.memory_target and definition.memory_target not in definition.modules:
            report.add("error", "SYS-MEMORY-TARGET",
                       f"Unknown memory module: {definition.memory_target}")

    seen_permissions: set[str] = set()
    for key, value in definition.permissions:
        if key in seen_permissions:
            report.add("error", "SYS-PERMISSION-DUPLICATE",
                       f"Duplicate permission key: {key}")
        seen_permissions.add(key)
        if not IDENTIFIER_RE.match(key):
            report.add("error", "SYS-PERMISSION", f"Invalid permission key: '{key}'")
        if not value:
            report.add("error", "SYS-PERMISSION",
                       f"Permission '{key}' requires a value")

    seen_dependencies: set[str] = set()
    for dependency in definition.dependencies:
        if dependency.name in seen_dependencies:
            report.add("error", "SYS-DEPENDENCY-DUPLICATE",
                       f"Duplicate dependency: {dependency.name}")
        seen_dependencies.add(dependency.name)

    seen_capabilities: set[str] = set()
    for capability in definition.capabilities:
        if capability in seen_capabilities:
            report.add("warning", "SYS-CAPABILITY-DUPLICATE",
                       f"Duplicate capability: {capability}")
        seen_capabilities.add(capability)
    return report


def validate_system(system: SystemDefinition | Mapping[str, Any] | None) -> list[str]:
    """Return deterministic error message strings for a system definition."""
    return validate_system_definition(system).messages()


@dataclass(frozen=True)
class _LexLine:
    number: int
    indent: int
    text: str


@dataclass
class SystemParseResult:
    """Result of parsing a system declaration document."""

    system: SystemDefinition | None
    diagnostics: list[Finding] = field(default_factory=list)

    @property
    def report(self) -> ValidationReport:
        return ValidationReport(list(self.diagnostics))

    @property
    def valid(self) -> bool:
        return not any(item.severity == "error" for item in self.diagnostics)

    def to_dict(self) -> dict[str, Any]:
        return {
            "system": self.system.to_dict() if self.system is not None else None,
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
            if heading.lower().startswith("system"):
                remainder = heading[6:].lstrip(": -").strip()
                if remainder and remainder.lower() != "definition":
                    return remainder
    return None


def _parse_memory_values(inline: str, children: list[_LexLine],
                         line_number: int,
                         diagnostics: list[Finding]) -> tuple[str | None, str | None]:
    raw_values: list[str] = []
    if inline:
        raw_values.append(inline)
    for child in children:
        raw_values.append(child.text)
    mode: str | None = None
    target: str | None = None
    for raw in raw_values:
        match = MEMORY_TARGET_RE.match(raw)
        if match:
            if mode is not None:
                diagnostics.append(Finding(
                    "error", "SYS-SYNTAX", "Memory section declares multiple modes",
                    line_number, "memory",
                ))
            mode = match.group(1).lower()
            target = _clean_text(match.group(2))
        else:
            cleaned = _clean_text(raw).lower()
            if not cleaned:
                continue
            if mode is not None:
                diagnostics.append(Finding(
                    "error", "SYS-SYNTAX", "Memory section declares multiple modes",
                    line_number, "memory",
                ))
            mode = cleaned
    return mode, target


def parse_system_declaration(text: str) -> SystemParseResult:
    """Parse an indentation-based system declaration and validate it."""
    diagnostics: list[Finding] = []
    if not isinstance(text, str) or not text.strip():
        diagnostics.append(Finding("error", "SYS-EMPTY", "System declaration is empty"))
        return SystemParseResult(None, diagnostics)

    raw_lines = list(enumerate(text.splitlines(), 1))
    heading_name = _extract_heading_name(raw_lines)
    filtered: list[_LexLine] = []
    for number, raw in raw_lines:
        stripped = raw.strip()
        if not stripped or FENCE_RE.match(raw) or HEADING_RE.match(raw):
            continue
        filtered.append(_LexLine(number, _indent_width(raw), stripped))

    if not filtered:
        diagnostics.append(Finding("error", "SYS-EMPTY", "System declaration is empty"))
        return SystemParseResult(None, diagnostics)

    baseline = min(line.indent for line in filtered)
    first = filtered[0]
    declaration_name = ""
    declaration_line: int | None = None
    body_start = 0
    if first.indent == baseline:
        match = re.match(r"^(system|module)\s+(.+?)\s*$", first.text)
        if match:
            declaration_name = _clean_text(match.group(2))
            declaration_line = first.number
            body_start = 1
        else:
            diagnostics.append(Finding(
                "error", "SYS-DECLARATION",
                "Expected 'system <Name>' or 'module <Name>' declaration",
                first.number,
            ))
    if not declaration_name and heading_name:
        declaration_name = _clean_text(heading_name)

    sections: list[tuple[str, int, str, list[_LexLine]]] = []
    seen_sections: set[str] = set()
    current: tuple[str, int, str, list[_LexLine]] | None = None
    for line in filtered[body_start:]:
        if line.indent <= baseline:
            match = SECTION_RE.match(line.text)
            if not match:
                diagnostics.append(Finding(
                    "error", "SYS-SYNTAX",
                    f"Expected 'key: value' section, got '{line.text}'",
                    line.number,
                ))
                current = None
                continue
            key = match.group(1).lower()
            inline = match.group(2).strip()
            if key in seen_sections:
                diagnostics.append(Finding(
                    "error", "SYS-DUPLICATE-SECTION",
                    f"Duplicate section: {key}", line.number, key,
                ))
            seen_sections.add(key)
            if key not in KNOWN_SECTIONS:
                diagnostics.append(Finding(
                    "warning", "SYS-UNKNOWN-SECTION",
                    f"Unknown system section: {key}", line.number, key,
                ))
            current = (key, line.number, inline, [])
            sections.append(current)
        else:
            if current is None:
                diagnostics.append(Finding(
                    "error", "SYS-INDENT",
                    "Indented line appears without a section header",
                    line.number,
                ))
                continue
            current[3].append(line)

    if not declaration_name and declaration_line is None and body_start == 0:
        if not any(item.code == "SYS-DECLARATION" for item in diagnostics):
            diagnostics.append(Finding(
                "error", "SYS-DECLARATION",
                "Expected 'system <Name>' or 'module <Name>' declaration",
                first.number,
            ))

    values: dict[str, Any] = {
        "type": "system", "modules": [], "agents": [], "tools": [],
        "edges": [], "memory": None, "memory_target": None, "policy": None,
        "permissions": [], "capabilities": [], "dependencies": [],
    }
    permission_seen: set[str] = set()
    for key, line_number, inline, children in sections:
        if key not in KNOWN_SECTIONS:
            continue
        if key in SCALAR_SECTIONS:
            parts: list[str] = []
            if inline:
                parts.append(inline)
            for child in children:
                parts.append(child.text)
            joined = _clean_text(" ".join(parts))
            values[key] = joined.lower() if key == "type" else joined
        elif key in LIST_SECTIONS:
            items: list[str] = list(values[key])
            if inline:
                for part in inline.split(","):
                    cleaned = _clean_text(part)
                    if cleaned:
                        items.append(cleaned)
            for child in children:
                match = LIST_ITEM_RE.match(child.text)
                if not match:
                    diagnostics.append(Finding(
                        "error", "SYS-LIST-SYNTAX",
                        f"List section '{key}' expects '- item' entries",
                        child.number, key,
                    ))
                    continue
                item = _clean_text(match.group(1))
                if not item:
                    diagnostics.append(Finding(
                        "error", "SYS-EMPTY-ITEM",
                        f"Empty item in '{key}' list",
                        child.number, key,
                    ))
                    continue
                items.append(item)
            values[key] = items
        elif key == "memory":
            values["memory"], values["memory_target"] = _parse_memory_values(
                inline, children, line_number, diagnostics
            )
        elif key == "edges":
            edges: list[Edge] = []
            if inline:
                edge = normalize_edge(inline)
                if edge is None:
                    diagnostics.append(Finding(
                        "error", "SYS-EDGE-SYNTAX",
                        "Edge must use 'source -> target' syntax",
                        line_number, key,
                    ))
                else:
                    edges.append(edge)
            for child in children:
                payload = child.text
                if payload.startswith("-"):
                    payload = payload[1:].strip()
                edge = normalize_edge(payload)
                if edge is None:
                    diagnostics.append(Finding(
                        "error", "SYS-EDGE-SYNTAX",
                        "Edge must use 'source -> target' syntax",
                        child.number, key,
                    ))
                else:
                    edges.append(edge)
            values["edges"] = edges
        elif key == "permissions":
            entries: list[tuple[str, str]] = list(values["permissions"])
            if inline:
                diagnostics.append(Finding(
                    "error", "SYS-PERMISSION-SYNTAX",
                    "Permissions require indented 'key: value' entries",
                    line_number, key,
                ))
            for child in children:
                match = PERMISSION_RE.match(child.text)
                if not match:
                    diagnostics.append(Finding(
                        "error", "SYS-PERMISSION-SYNTAX",
                        "Permission entry must be 'key: value'",
                        child.number, key,
                    ))
                    continue
                perm_key = match.group(1)
                perm_value = _clean_text(match.group(2))
                if perm_key in permission_seen:
                    diagnostics.append(Finding(
                        "error", "SYS-PERMISSION-DUPLICATE",
                        f"Duplicate permission key: {perm_key}",
                        child.number, key,
                    ))
                permission_seen.add(perm_key)
                entries.append((perm_key, perm_value))
            values["permissions"] = entries
        elif key == "dependencies":
            dependencies: list[Dependency] = []
            current_dep: dict[str, Any] | None = None
            for child in children:
                item_match = LIST_ITEM_RE.match(child.text)
                if item_match:
                    name = _clean_text(item_match.group(1))
                    if not name:
                        diagnostics.append(Finding(
                            "error", "SYS-DEPENDENCY-SYNTAX",
                            "Dependency entry requires a name",
                            child.number, key,
                        ))
                        current_dep = None
                        continue
                    current_dep = {"name": name, "version": None}
                    dependencies.append(current_dep)
                    continue
                detail = PERMISSION_RE.match(child.text)
                if not detail:
                    diagnostics.append(Finding(
                        "error", "SYS-DEPENDENCY-SYNTAX",
                        "Dependency detail must use 'version: <value>'",
                        child.number, key,
                    ))
                    continue
                detail_key = detail.group(1).lower()
                detail_value = _clean_text(detail.group(2))
                if current_dep is None:
                    diagnostics.append(Finding(
                        "error", "SYS-DEPENDENCY-SYNTAX",
                        "Dependency detail requires a preceding '- name' entry",
                        child.number, key,
                    ))
                    continue
                if detail_key != "version":
                    diagnostics.append(Finding(
                        "error", "SYS-DEPENDENCY-DETAIL",
                        f"Unsupported dependency detail: {detail_key}",
                        child.number, key,
                    ))
                    continue
                if detail_value.startswith('"') and detail_value.endswith('"') and len(detail_value) >= 2:
                    detail_value = detail_value[1:-1]
                current_dep["version"] = detail_value or None
            values["dependencies"] = tuple(
                Dependency(item["name"], item["version"]) for item in dependencies
            )

    if declaration_line is None and not declaration_name:
        return SystemParseResult(None, diagnostics)

    definition = SystemDefinition(
        name=declaration_name,
        type=values["type"],
        modules=tuple(values["modules"]),
        agents=tuple(values["agents"]),
        tools=tuple(values["tools"]),
        edges=tuple(values["edges"]),
        memory=values["memory"],
        memory_target=values["memory_target"],
        policy=values["policy"] or None,
        permissions=tuple(values["permissions"]),
        capabilities=tuple(values["capabilities"]),
        dependencies=tuple(values["dependencies"]),
        source_line=declaration_line,
    )
    validation = validate_system_definition(definition)
    diagnostics.extend(validation.diagnostics)
    return SystemParseResult(definition, diagnostics)


parse_and_validate_system = parse_system_declaration


def document_system(system: SystemDefinition | Mapping[str, Any]) -> str:
    """Render a system definition as deterministic Markdown."""
    definition = system if isinstance(system, SystemDefinition) else SystemDefinition.from_mapping(system)
    lines = ["## System Summary", ""]
    lines.append(f"- **Name**: {definition.name or 'unnamed'}")
    lines.append(f"- **Type**: `{definition.type or 'system'}`")
    lines.append(f"- **Modules**: {', '.join(f'`{m}`' for m in definition.modules) or 'none'}")
    lines.append(f"- **Agents**: {', '.join(f'`{a}`' for a in definition.agents) or 'none'}")
    lines.append(f"- **Tools**: {', '.join(f'`{t}`' for t in definition.tools) or 'none'}")
    memory = definition.memory or "unspecified"
    if definition.memory_target:
        memory = f"{memory} ({definition.memory_target})"
    lines.append(f"- **Memory**: `{memory}`")
    lines.append(f"- **Policy**: {definition.policy or 'none'}")
    lines.append("")
    lines.extend(["### Edges", ""])
    if definition.edges:
        lines.extend(["| Source | Target | Condition |", "|--------|--------|-----------|"])
        for edge in definition.edges:
            condition = edge.condition or "-"
            lines.append(f"| `{edge.source}` | `{edge.target}` | {condition} |")
    else:
        lines.append("No edges declared.")
    lines.append("")
    lines.extend(["### Permissions", ""])
    if definition.permissions:
        lines.extend(["| Resource | Access |", "|----------|--------|"])
        for key, value in definition.permissions:
            lines.append(f"| `{key}` | `{value}` |")
    else:
        lines.append("No permissions declared.")
    lines.append("")
    lines.extend(["### Dependencies", ""])
    if definition.dependencies:
        lines.extend(["| Name | Version |", "|------|---------|"])
        for dependency in definition.dependencies:
            lines.append(f"| `{dependency.name}` | {dependency.version or '-'} |")
    else:
        lines.append("No dependencies declared.")
    lines.append("")
    return "\n".join(lines).rstrip() + "\n"
```

## Tests

### Input

```yaml
modules:
  - recon
  - analyzer
  - reporter
agents:
  - Planner
edges:
  - recon -> analyzer
  - analyzer -> reporter
```

### Expected

```yaml
valid: true
errors: []
```

### Test Cases

```python
def test_parse_system_preserves_legacy_shape():
    system = parse_system(["recon", "analyzer"], agents=["Planner"])
    assert system["modules"] == ["recon", "analyzer"]
    assert system["agents"] == ["Planner"]
    assert system["type"] == "system"
    assert system["edges"] == []
    assert validate_system(system) == []


def test_validate_system_valid_edges_and_conditions():
    system = parse_system(
        ["recon", "analyzer", "reporter"],
        agents=["Planner", "Researcher"],
        tools=["search"],
        edges=[
            ("recon", "analyzer"),
            "analyzer -> reporter [confidence > 0.8]",
            {"source": "Planner", "target": "Researcher", "condition": "has_task"},
            Edge("Researcher", "search"),
        ],
        policy="recon",
        memory={"mode": "shared", "target": "analyzer"},
        permissions={"filesystem": "read", "network": "internet"},
        capabilities=["plan", "report"],
        dependencies=[{"name": "mam-spec", "version": "1.0.0"}],
        name="ResearchSystem",
    )
    report = validate_system_definition(system)
    assert report.valid and not report.warnings, report.diagnostics
    parsed_edges = SystemDefinition.from_mapping(system).edges
    assert parsed_edges[1].condition == "confidence > 0.8"
    assert parsed_edges[2].condition == "has_task"
    messages = validate_system(system)
    assert messages == []


def test_validate_system_empty_and_unknown_edges():
    assert validate_system(parse_system([])) == ["System has no modules"]
    assert validate_system(parse_system(["recon"], edges=[("recon", "ghost")])) == [
        "Unknown edge target: ghost"
    ]
    both = validate_system(parse_system(["recon"], edges=[("ghost", "phantom")]))
    assert both == ["Unknown edge source: ghost", "Unknown edge target: phantom"]
    assert validate_system(None) == ["System definition is missing"]


def test_validate_system_duplicates_agent_limit_and_cycle():
    report = validate_system_definition(parse_system(
        ["a", "a"], agents=["Planner", "Planner"], tools=["t", "t"],
        edges=[("a", "a")], capabilities=["x", "x"],
    ))
    codes = [item.code for item in report.diagnostics]
    assert "SYS-DUPLICATE-MODULE" in codes
    assert "SYS-DUPLICATE-AGENT" in codes
    assert "SYS-DUPLICATE-TOOL" in codes
    assert "SYS-CYCLE" in codes
    assert "SYS-CAPABILITY-DUPLICATE" in codes
    too_many = parse_system(["mod"], agents=[f"Agent{i}" for i in range(11)])
    assert validate_system(too_many) == ["Too many agents: 11"]
    cycle = parse_system(
        ["a", "b", "c"], edges=[("a", "b"), ("b", "c"), ("c", "a")]
    )
    assert validate_system(cycle) == ["Cyclic system edges"]
    dag = parse_system(
        ["a", "b", "c"], edges=[("a", "b"), ("a", "c"), ("b", "c")]
    )
    assert validate_system(dag) == []


def test_validate_system_policy_memory_and_permissions():
    system = parse_system(
        ["mod"], policy="MissingPolicy", memory="cloud",
        permissions=[("filesystem", "read"), ("filesystem", "write"), ("bad-key", "")],
    )
    messages = validate_system(system)
    assert "Unknown policy module: MissingPolicy" in messages
    assert "Memory must be shared, local, or external" in messages
    assert "Duplicate permission key: filesystem" in messages
    assert "Invalid permission key: 'bad-key'" in messages
    assert validate_system(parse_system(["mod"], memory={"mode": "shared", "target": "ghost"})) == [
        "Unknown memory module: ghost"
    ]
    assert validate_system(parse_system(["mod"], memory="external")) == []
    deps = parse_system(
        ["mod"], dependencies=[{"name": "spec", "version": "1.0.0"},
                                {"name": "spec", "version": "1.0.1"}]
    )
    assert validate_system(deps) == ["Duplicate dependency: spec"]


def test_parse_system_declaration_full_document():
    text = "\n".join([
        "system ResearchSystem",
        "",
        "type:",
        "    system",
        "modules:",
        "    - recon",
        "    - analyzer",
        "    - reporter",
        "agents:",
        "    - Planner",
        "    - Researcher",
        "    - Writer",
        "tools:",
        "    - search",
        "memory:",
        "    shared: analyzer",
        "edges:",
        "    - recon -> analyzer",
        "    - analyzer -> reporter [ready]",
        "    Planner -> Researcher",
        "policy:",
        "    recon",
        "permissions:",
        "    filesystem: read",
        "    network: internet",
        "    python: sandbox",
        "capabilities:",
        "    - plan",
        "    - report",
        "dependencies:",
        "    - mam-spec",
        "      version: \"1.0.0\"",
        "    - mam-runtime",
    ])
    result = parse_system_declaration(text)
    assert result.valid, result.diagnostics
    definition = result.system
    assert definition is not None and definition.name == "ResearchSystem"
    assert definition.modules == ("recon", "analyzer", "reporter")
    assert definition.agents == ("Planner", "Researcher", "Writer")
    assert definition.tools == ("search",)
    assert definition.memory == "shared" and definition.memory_target == "analyzer"
    assert definition.policy == "recon"
    assert len(definition.edges) == 3
    assert definition.edges[0] == Edge("recon", "analyzer")
    assert definition.edges[1].condition == "ready"
    assert definition.edges[2].source == "Planner"
    assert definition.permissions == (("filesystem", "read"), ("network", "internet"),
                                      ("python", "sandbox"))
    assert definition.dependencies[0].version == "1.0.0"
    assert definition.dependencies[1].version is None


def test_parse_system_declaration_missing_and_invalid_sections():
    missing = parse_system_declaration("modules:\n  - a\n")
    assert any(item.code == "SYS-DECLARATION" for item in missing.diagnostics)
    assert missing.system is None
    empty = parse_system_declaration("   \n")
    assert any(item.code == "SYS-EMPTY" for item in empty.diagnostics)
    bad_type = parse_system_declaration(
        "module Thing\ntype:\n  agent\nmodules:\n  - a\n"
    )
    codes = {item.code for item in bad_type.diagnostics}
    assert "SYS-TYPE" in codes
    no_modules = parse_system_declaration("system Empty\ntype:\n  system\n")
    assert "SYS-EMPTY" in {item.code for item in no_modules.diagnostics}


def test_parse_system_declaration_syntax_diagnostics():
    text = "\n".join([
        "system Broken",
        "modules:",
        "  - a",
        "modules:",
        "  - b",
        "agents:",
        "  not-a-list",
        "  - ",
        "edges:",
        "  - a ->",
        "  - a -> b",
        "  - a -> b [ok]",
        "permissions:",
        "  inline: value",
        "  broken line",
        "  filesystem: read",
        "  filesystem: write",
        "dependencies:",
        "  - mam-spec",
        "    version: 1.0.0",
        "    checksum: abc",
        "  - pkg",
        "  orphan",
        "mystery:",
        "  - x",
        "stray",
        "  orphan-line",
    ])
    result = parse_system_declaration(text)
    codes = {item.code for item in result.diagnostics}
    assert "SYS-DUPLICATE-SECTION" in codes
    assert "SYS-LIST-SYNTAX" in codes
    assert "SYS-EMPTY-ITEM" in codes
    assert "SYS-EDGE-SYNTAX" in codes
    assert "SYS-PERMISSION-SYNTAX" in codes
    assert "SYS-PERMISSION-DUPLICATE" in codes
    assert "SYS-DEPENDENCY-DETAIL" in codes
    assert "SYS-DEPENDENCY-SYNTAX" in codes
    assert "SYS-UNKNOWN-SECTION" in codes
    assert "SYS-SYNTAX" in codes


def test_parse_system_declaration_wrapped_and_memory_modes():
    wrapped = "\n".join([
        "## System: Demo",
        "",
        "```text",
        "module Demo",
        "type: system",
        "modules:",
        "  - core",
        "memory:",
        "  external: vault",
        "edges:",
        "  core -> core [retry]",
        "```",
    ])
    result = parse_system_declaration(wrapped)
    assert result.system is not None and result.system.name == "Demo"
    assert result.system.memory == "external"
    assert result.system.memory_target == "vault"
    assert {item.code for item in result.diagnostics} >= {"SYS-CYCLE"}
    bare = parse_system_declaration(
        "system Bare\nmodules:\n  - only\nmemory:\n  local\n"
    )
    assert bare.valid and bare.system is not None
    assert bare.system.memory == "local" and bare.system.memory_target is None
    multiple = parse_system_declaration(
        "system Multi\nmodules:\n  - only\nmemory:\n  shared: only\n  local\n"
    )
    assert any(item.code == "SYS-SYNTAX" for item in multiple.diagnostics)


def test_document_system_and_result_serialization():
    definition = SystemDefinition.from_mapping(parse_system(
        ["recon", "analyzer"], agents=["Planner"],
        edges=[{"source": "recon", "target": "analyzer", "condition": "ok"}],
        policy="recon", memory="shared", memory_target="analyzer",
        permissions={"filesystem": "read"},
        dependencies=[{"name": "mam-spec", "version": "1.0.0"}],
        name="ResearchSystem",
    ))
    document = document_system(definition)
    assert document.startswith("## System Summary")
    assert "| `recon` | `analyzer` | ok |" in document
    assert "| `mam-spec` | 1.0.0 |" in document
    assert "`ResearchSystem`" in document or "ResearchSystem" in document
    result = parse_system_declaration("system S\nmodules:\n  - a\n")
    payload = result.to_dict()
    assert payload["valid"] is True and payload["system"]["modules"] == ["a"]
    assert result.report.valid
```

## Examples

### Parse a system definition

```python
system = parse_system(
    ["recon", "analyzer", "reporter"],
    agents=["Planner", "Researcher", "Writer"],
    edges=[("recon", "analyzer"), ("analyzer", "reporter")],
)
errors = validate_system(system)
print(system, errors)
```

### Parse a complete declaration document

```python
text = """system ResearchSystem
type:
  system
modules:
  - recon
  - analyzer
  - reporter
agents:
  - Planner
  - Researcher
  - Writer
memory:
  shared: analyzer
edges:
  - recon -> analyzer
  - analyzer -> reporter [ready]
policy:
  recon
"""
result = parse_system_declaration(text)
print(result.valid, len(result.system.edges) if result.system else 0)
```

### Expected Flow

```text
Declaration -> Lex Sections -> Resolve Members -> Validate Edges and Rules -> Result
```

### Diagnose cycles and unknown references

```python
broken = parse_system(
    ["a", "b"], edges=[("a", "b"), ("b", "a"), ("a", "missing")],
    policy="ghost",
)
for message in validate_system(broken):
    print(message)
```

### Render a system summary

```python
summary = document_system(parse_system(
    ["recon", "analyzer"], agents=["Planner"],
    edges=["recon -> analyzer [valid]"],
    memory={"mode": "shared", "target": "analyzer"},
    permissions={"filesystem": "read"},
    name="ResearchSystem",
))
print(summary)
```

## Conformance

- [ ] `system <Name>` and `module <Name>` declarations are both accepted.
- [ ] Outer Markdown headings and code fences are ignored without hiding body errors.
- [ ] The `type` section is validated as `system` when present.
- [ ] An empty system produces "System has no modules" / `SYS-EMPTY`.
- [ ] Duplicate modules, tools, and agents are reported deterministically.
- [ ] Agent roles are unique and no more than ten agents are permitted.
- [ ] Edges parse tuples, mappings, `Edge` values, and arrow strings with conditions.
- [ ] Unknown edge sources and targets produce the documented messages.
- [ ] Cyclic edges, including self-loops, produce "Cyclic system edges".
- [ ] Policy and named memory targets must resolve to declared modules.
- [ ] Memory modes accept only `shared`, `local`, or `external`.
- [ ] Permission maps reject duplicate keys, malformed keys, and empty values.
- [ ] Dependency entries accept optional nested version details and reject duplicates.
- [ ] `validate_system` returns deterministic error strings for legacy callers.
- [ ] `document_system` renders modules, agents, tools, edges, permissions,
      memory, policy, and dependencies deterministically.
- [ ] Parsing and validation are pure, stdlib-only, and side-effect free.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Empty declaration | `SYS-EMPTY` | Provide a full system declaration |
| Missing declaration line | `SYS-DECLARATION` | Start with `system <Name>` or `module <Name>` |
| Wrong type | `SYS-TYPE` | Set `type:` to `system` |
| No modules | `SYS-EMPTY` / `System has no modules` | Declare at least one member module |
| Duplicate module | `SYS-DUPLICATE-MODULE` | Keep one declaration per module |
| Duplicate agent role | `SYS-DUPLICATE-AGENT` | Assign a unique role to each agent |
| Too many agents | `SYS-AGENT-LIMIT` | Split the system into smaller compositions |
| Duplicate tool | `SYS-DUPLICATE-TOOL` | Remove repeated tool names |
| Duplicate dependency | `SYS-DEPENDENCY-DUPLICATE` | Keep one entry per dependency |
| Unknown edge source | `SYS-EDGE-SOURCE` | Declare the source module, agent, or tool |
| Unknown edge target | `SYS-EDGE-TARGET` | Declare the target module, agent, or tool |
| Malformed edge | `SYS-EDGE-SYNTAX` | Use `source -> target [condition]` |
| Cycle or self-loop | `SYS-CYCLE` | Remove the back edge or redesign the flow |
| Undeclared policy | `SYS-POLICY` | Add the policy module to `modules` |
| Invalid memory mode | `SYS-MEMORY` | Choose `shared`, `local`, or `external` |
| Unknown memory module | `SYS-MEMORY-TARGET` | Declare the memory module |
| Duplicate permission | `SYS-PERMISSION-DUPLICATE` | Keep one entry per resource |
| Malformed permission | `SYS-PERMISSION` | Use identifier keys and non-empty values |
| Malformed dependency | `SYS-DEPENDENCY-SYNTAX` | Use `- name` with nested `version:` |
| Unsupported dependency detail | `SYS-DEPENDENCY-DETAIL` | Keep only `version:` details |
| Unrecognized section | `SYS-UNKNOWN-SECTION` | Remove or rename the custom section |
| Duplicate section | `SYS-DUPLICATE-SECTION` | Merge repeated sections into one block |
| Indented orphan line | `SYS-INDENT` | Move the line under a valid section header |
| Malformed top-level line | `SYS-SYNTAX` | Use `key:` section headers |

## Quick Reference

- Declaration: `system <Name>` or `module <Name>`
- Required section: non-empty `modules` list
- Agent rules: unique roles, maximum 10 agents
- Edges: `source -> target [condition]`, known members, acyclic
- Memory: `shared`, `local`, `external`, optional `shared: Module` target
- Policy: must name a declared member module
- Permissions: `key: value` with identifier keys and non-empty values
- Dependencies: `- name` plus optional nested `version: "..."`
- Sorting and diagnostics are deterministic

| Function | Purpose |
|----------|---------|
| `parse_system(...)` | Normalize object fields into a mapping |
| `validate_system(system)` | Return deterministic error message strings |
| `validate_system_definition(system)` | Return a structured `ValidationReport` |
| `parse_system_declaration(text)` | Parse and validate a declaration document |
| `normalize_edge(value)` | Convert supported edge forms into an `Edge` |
| `document_system(system)` | Render a deterministic Markdown summary |

## Related Modules

- [Agent Grammar](agent-grammar.mam) defines agents referenced by system agent lists.
- [Workflow Grammar](workflow-grammar.mam) defines step sequences executed inside systems.
- [Dependencies Grammar](dependencies-grammar.mam) defines dependency declarations.
- [Permissions Grammar](permissions-grammar.mam) defines permission maps for systems.
- [Metadata Grammar](metadata-grammar.mam) defines front matter types including systems.
- [Tokens Module](tokens.mam) defines lexical tokens shared across grammars.
- [References Section](../sections/references.mam) documents external sources for systems.

## References

- [MAM System Grammar](system-grammar.md)
- [MAM System Grammar BNF](system-grammar.bnf)
- [MAM v2 Grammar](grammar-v2.bnf)
- [MAM v3 Grammar](grammar-v3.bnf)
- [MAM Agent Grammar](agent-grammar.bnf)
- [MAM Token Reference](token-reference.md)
- [MAM AST Specification](ast-specification.md)
- [MAM Specification v2.0.0](../SPEC.md)
