---
# MAM Metadata
id: mam-spec
name: MAM Specification
version: 2.0.0
type: system

author: MAM Team

description: >
  Entry system for the MAM v2 specification. Composes all 33 grammar and
  section modules, validates ids, groups, manifest membership and the dependency
  graph, reports inventories, and renders deterministic Markdown documentation.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - system
  - specification

dependencies:
  - name: grammar-tokens
    version: ">=2.0.0"
  - name: grammar-frontmatter
    version: ">=2.0.0"
  - name: grammar-codeblock
    version: ">=2.0.0"
  - name: grammar-inline
    version: ">=2.0.0"
  - name: grammar-section
    version: ">=2.0.0"
  - name: grammar-agent
    version: ">=2.0.0"
  - name: grammar-capabilities
    version: ">=2.0.0"
  - name: grammar-dependencies
    version: ">=2.0.0"
  - name: grammar-metadata
    version: ">=2.0.0"
  - name: grammar-permissions
    version: ">=2.0.0"
  - name: grammar-prompt
    version: ">=2.0.0"
  - name: grammar-system
    version: ">=2.0.0"
  - name: grammar-workflow
    version: ">=2.0.0"
  - name: section-purpose
    version: ">=2.0.0"
  - name: section-metadata
    version: ">=2.0.0"
  - name: section-inputs
    version: ">=2.0.0"
  - name: section-outputs
    version: ">=2.0.0"
  - name: section-capabilities
    version: ">=2.0.0"
  - name: section-rules
    version: ">=2.0.0"
  - name: section-workflow
    version: ">=2.0.0"
  - name: section-mermaid
    version: ">=2.0.0"
  - name: section-python
    version: ">=2.0.0"
  - name: section-javascript
    version: ">=2.0.0"
  - name: section-prompt
    version: ">=2.0.0"
  - name: section-memory
    version: ">=2.0.0"
  - name: section-tests
    version: ">=2.0.0"
  - name: section-examples
    version: ">=2.0.0"
  - name: section-references
    version: ">=2.0.0"
  - name: section-dependencies
    version: ">=2.0.0"
  - name: section-permissions
    version: ">=2.0.0"
  - name: section-imports
    version: ">=2.0.0"
  - name: section-exports
    version: ">=2.0.0"
  - name: section-plugins
    version: ">=2.0.0"

capabilities:
  - compose
  - validate
  - inventory

permissions:
  filesystem:
    - read
---

# MAM Specification

## Purpose

Entry system for the MAM v2 specification. It composes the 13 grammar modules and
20 section modules into one validated registry, then answers mechanically which
modules exist, which group each belongs to, and whether the declared dependency
graph is internally consistent. Validation covers request parameters, id syntax
and uniqueness, groups, manifest completeness, dangling references, and cycles;
rendering emits deterministic Markdown for documentation builds.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | Report mode: `inventory` (default), `validate`, or `render` |
| group | string | No | Optional group filter: `grammar` or `sections` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when no error diagnostics exist, otherwise `error` |
| mode | string | Requested report mode, normalized for serialization |
| group | string or null | Requested group filter, if any |
| groups | object | Selected module ids grouped by `grammar` and `sections` |
| count | integer | Number of modules in the selected groups |
| inventory | object | Full registry counts for `grammar`, `sections`, and `total` |
| diagnostics | list | Sorted diagnostics with `code`, `severity`, `message`, and optional `module_id` |
| errors | list | Diagnostic messages for error-severity findings |
| graph | object | `acyclic`, topological `order`, `unknown_dependencies`, and `cycles` |
| markdown | string | Present only in valid `render` mode; deterministic Markdown output |

## Modules

### Grammar

- **Token Grammar** (`grammar-tokens`) — lexical tokens, precedence rules, and lexer states
- **Frontmatter Grammar** (`grammar-frontmatter`) — YAML front matter containers, keys, values, collections, and multiline strings
- **Code Block Grammar** (`grammar-codeblock`) — fenced code blocks, languages, metadata, nested fences, and special block kinds
- **Inline Grammar** (`grammar-inline`) — inline formatting, links, images, references, math, entities, and escapes
- **Section Grammar** (`grammar-section`) — section containers and typed content elements
- **Agent Grammar** (`grammar-agent`) — role, goal, tools, memory, and handoff declarations
- **Capabilities Grammar** (`grammar-capabilities`) — capability declarations exposed by modules
- **Dependencies Grammar** (`grammar-dependencies`) — dependency references and version constraints
- **Metadata Grammar** (`grammar-metadata`) — front matter keys, constraints, and identity fields
- **Permissions Grammar** (`grammar-permissions`) — permission keys and resource access values
- **Prompt Grammar** (`grammar-prompt`) — prompt blocks, templates, and variable placeholders
- **System Grammar** (`grammar-system`) — system members, agents, edges, and policy composition
- **Workflow Grammar** (`grammar-workflow`) — workflow steps, edges, conditions, and control flow

### Sections

- **Purpose Section** (`section-purpose`) — required statement of what a module does
- **Metadata Section** (`section-metadata`) — front matter contract for module identity
- **Inputs Section** (`section-inputs`) — typed inputs consumed by a module
- **Outputs Section** (`section-outputs`) — typed outputs produced by a module
- **Capabilities Section** (`section-capabilities`) — capabilities a module exposes
- **Rules Section** (`section-rules`) — behavioral constraints every execution must honor
- **Workflow Section** (`section-workflow`) — ordered stages and transitions of a module
- **Mermaid Section** (`section-mermaid`) — Mermaid diagrams documenting processes
- **Python Section** (`section-python`) — Python reference code for execution and testing
- **JavaScript Section** (`section-javascript`) — JavaScript reference code for inspection and testing
- **Prompt Section** (`section-prompt`) — instructions and templates for a language model
- **Memory Section** (`section-memory`) — state retention scope, backend, and lifetime
- **Tests Section** (`section-tests`) — executable checks that verify module behavior
- **Examples Section** (`section-examples`) — runnable and illustrative usage examples
- **References Section** (`section-references`) — authoritative specifications and related resources
- **Dependencies Section** (`section-dependencies`) — modules and packages required at runtime
- **Permissions Section** (`section-permissions`) — resource access required by a module
- **Imports Section** (`section-imports`) — symbols and modules imported into a module
- **Exports Section** (`section-exports`) — public interface a module exposes
- **Plugins Section** (`section-plugins`) — plugin hooks and extension requirements

## Capabilities

### compose

Build an immutable registry of all 33 module descriptors with group, category,
title, summary, and internal dependency metadata, then compose the grammar and
section modules into a single report in deterministic order.

### validate

Validate request parameters, descriptor structure, unique and well-formed ids,
known groups, exact manifest membership, dangling dependency references, and
cycles. Return sorted structured diagnostics with stable codes.

### inventory

Count composed modules per group and in total, support optional group filtering
for documentation generators, and produce deterministic Markdown indexes and
sorted-key JSON reports.

## Rules

- The composition contains exactly 33 modules: 13 grammar ids and 20 section ids.
- Module ids are unique across the specification and match `^[a-z][a-z0-9-]{0,63}$`.
- Every module belongs to exactly one group: `grammar` or `sections`.
- The registry must contain every required manifest id and no unexpected ids.
- Dependency edges must reference only composed modules and must form no cycles.
- Topological order places every dependency before its dependent module.
- Reports are deterministic, JSON-serializable, and free of timestamps or randomness.
- The implementation uses only the standard library and performs no I/O.
- Invalid requests return structured diagnostics instead of raising exceptions.
- `render` mode emits Markdown only for valid requests and never mutates the registry.
- A specification change updates the BNF, section module, schema, and this entry together.

## Workflow

```mermaid
flowchart TD
    Request[Validate mode and group] --> Registry[Load 33 module descriptors]
    Registry --> Structure[Validate ids, uniqueness, groups, manifest]
    Structure --> Graph[Build dependency graph]
    Graph --> Unknown{Unknown or cyclic edges?}
    Unknown -->|Yes| Diagnostics[Emit sorted diagnostics]
    Unknown -->|No| Inventory[Compute inventory counts]
    Inventory --> Mode{Requested mode}
    Mode -->|inventory| Report[Return JSON-serializable report]
    Mode -->|validate| Report
    Mode -->|render| Render[Render deterministic Markdown]
    Render --> Report
    Diagnostics --> Error[Return error report]
```

## Python

```python
from __future__ import annotations

import heapq
import json
import re
from dataclasses import dataclass, replace
from typing import Any, Iterable, Mapping, Sequence

SPEC_ID = "mam-spec"
SPEC_VERSION = "2.0.0"
MODULE_GROUPS = ("grammar", "sections")
REPORT_MODES = ("inventory", "validate", "render")
GROUP_TITLES = {"grammar": "Grammar", "sections": "Sections"}
MODULE_ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]{0,63}$")


@dataclass(frozen=True, slots=True)
class ModuleSpec:
    """Descriptor for one module composed into the MAM specification."""

    id: str
    group: str
    category: str
    title: str
    summary: str
    dependencies: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id, "group": self.group, "category": self.category,
            "title": self.title, "summary": self.summary,
            "dependencies": list(self.dependencies),
        }


@dataclass(frozen=True, slots=True)
class Diagnostic:
    """Machine-readable validation finding with a stable diagnostic code."""

    code: str
    message: str
    module_id: str | None = None
    severity: str = "error"

    def to_dict(self) -> dict[str, Any]:
        data = {"code": self.code, "message": self.message, "severity": self.severity}
        if self.module_id is not None:
            data["module_id"] = self.module_id
        return data


@dataclass(frozen=True, slots=True)
class GraphAnalysis:
    """Deterministic dependency graph analysis for a module registry."""

    order: tuple[str, ...]
    unknown_dependencies: tuple[tuple[str, str], ...]
    cycles: tuple[tuple[str, ...], ...]

    @property
    def acyclic(self) -> bool:
        return not self.cycles

    def to_dict(self) -> dict[str, Any]:
        return {
            "acyclic": self.acyclic,
            "order": list(self.order),
            "unknown_dependencies": [
                {"module": mid, "dependency": dep} for mid, dep in self.unknown_dependencies
            ],
            "cycles": [list(cycle) for cycle in self.cycles],
        }


GRAMMAR_MODULES: tuple[ModuleSpec, ...] = (
    ModuleSpec("grammar-tokens", "grammar", "lexical", "Token Grammar", "Defines lexical tokens, precedence rules, and lexer states."),
    ModuleSpec("grammar-frontmatter", "grammar", "frontmatter", "Frontmatter Grammar", "Defines YAML front matter containers, keys, values, collections, and multiline strings.", ("grammar-tokens",)),
    ModuleSpec("grammar-codeblock", "grammar", "codeblock", "Code Block Grammar", "Defines fenced code blocks, languages, metadata, nested fences, and special block kinds.", ("grammar-tokens",)),
    ModuleSpec("grammar-inline", "grammar", "inline", "Inline Grammar", "Defines inline formatting, links, images, references, math, entities, and escapes.", ("grammar-tokens",)),
    ModuleSpec("grammar-section", "grammar", "section", "Section Grammar", "Defines section containers and typed content elements for MAM sections.", ("grammar-frontmatter", "grammar-codeblock", "grammar-inline", "grammar-tokens")),
    ModuleSpec("grammar-agent", "grammar", "agent", "Agent Grammar", "Defines agent role, goal, tools, memory, and handoff declarations.", ("grammar-metadata", "grammar-tokens")),
    ModuleSpec("grammar-capabilities", "grammar", "capability", "Capabilities Grammar", "Defines capability declarations exposed by modules and systems.", ("grammar-metadata",)),
    ModuleSpec("grammar-dependencies", "grammar", "dependency", "Dependencies Grammar", "Defines dependency references and version constraints.", ("grammar-metadata",)),
    ModuleSpec("grammar-metadata", "grammar", "metadata", "Metadata Grammar", "Defines YAML front matter keys, constraints, and identity fields.", ("grammar-tokens",)),
    ModuleSpec("grammar-permissions", "grammar", "security", "Permissions Grammar", "Defines permission keys and resource access values.", ("grammar-metadata",)),
    ModuleSpec("grammar-prompt", "grammar", "prompt", "Prompt Grammar", "Defines prompt blocks, templates, and variable placeholders.", ("grammar-tokens",)),
    ModuleSpec("grammar-system", "grammar", "system", "System Grammar", "Defines system members, agents, edges, and policy composition.", ("grammar-agent", "grammar-dependencies", "grammar-permissions", "grammar-workflow")),
    ModuleSpec("grammar-workflow", "grammar", "workflow", "Workflow Grammar", "Defines workflow steps, edges, conditions, and control flow.", ("grammar-dependencies", "grammar-tokens")),
)

SECTION_MODULES: tuple[ModuleSpec, ...] = (
    ModuleSpec("section-purpose", "sections", "documentation", "Purpose Section", "Carries the required statement of what a module does.", ("grammar-metadata",)),
    ModuleSpec("section-metadata", "sections", "metadata", "Metadata Section", "Documents the front matter contract for module identity.", ("grammar-metadata",)),
    ModuleSpec("section-inputs", "sections", "interface", "Inputs Section", "Declares typed inputs consumed by a module.", ("grammar-metadata",)),
    ModuleSpec("section-outputs", "sections", "interface", "Outputs Section", "Declares typed outputs produced by a module.", ("grammar-metadata",)),
    ModuleSpec("section-capabilities", "sections", "capability", "Capabilities Section", "Describes the capabilities a module exposes.", ("grammar-capabilities",)),
    ModuleSpec("section-rules", "sections", "policy", "Rules Section", "Declares behavioral constraints that every execution must honor.", ("grammar-metadata",)),
    ModuleSpec("section-workflow", "sections", "orchestration", "Workflow Section", "Describes the ordered stages and transitions of a module.", ("grammar-workflow",)),
    ModuleSpec("section-mermaid", "sections", "visualization", "Mermaid Section", "Embeds deterministic Mermaid diagrams for process documentation.", ("grammar-workflow",)),
    ModuleSpec("section-python", "sections", "runtime", "Python Section", "Holds Python reference code fenced for inspection and testing.", ("grammar-tokens",)),
    ModuleSpec("section-javascript", "sections", "runtime", "JavaScript Section", "Holds JavaScript reference code fenced for inspection and testing.", ("grammar-tokens",)),
    ModuleSpec("section-prompt", "sections", "prompt", "Prompt Section", "Holds instructions and templates addressed to a language model.", ("grammar-prompt",)),
    ModuleSpec("section-memory", "sections", "state", "Memory Section", "Declares state retention scope, backend, and lifetime.", ("grammar-metadata",)),
    ModuleSpec("section-tests", "sections", "verification", "Tests Section", "Defines executable checks that verify module behavior.", ("section-javascript", "section-python")),
    ModuleSpec("section-examples", "sections", "documentation", "Examples Section", "Provides runnable and illustrative usage examples.", ("section-python",)),
    ModuleSpec("section-references", "sections", "reference", "References Section", "Lists authoritative specifications and related resources."),
    ModuleSpec("section-dependencies", "sections", "composition", "Dependencies Section", "Declares modules and external packages required at runtime.", ("grammar-dependencies",)),
    ModuleSpec("section-permissions", "sections", "security", "Permissions Section", "Declares resource access required by a module.", ("grammar-permissions",)),
    ModuleSpec("section-imports", "sections", "composition", "Imports Section", "Declares symbols and modules imported into a module.", ("grammar-dependencies",)),
    ModuleSpec("section-exports", "sections", "interface", "Exports Section", "Declares the public interface a module exposes.", ("grammar-dependencies",)),
    ModuleSpec("section-plugins", "sections", "extension", "Plugins Section", "Declares plugin hooks and extension requirements.", ("grammar-capabilities",)),
)

SPEC_REGISTRY: tuple[ModuleSpec, ...] = GRAMMAR_MODULES + SECTION_MODULES
REQUIRED_MODULE_GROUPS: dict[str, str] = {module.id: module.group for module in SPEC_REGISTRY}


def _sorted_diagnostics(diagnostics: Iterable[Diagnostic]) -> list[Diagnostic]:
    """Return diagnostics in deterministic order."""
    return sorted(diagnostics, key=lambda d: (d.code, d.module_id or "", d.message))


def _entries(modules: Sequence[Any] | None) -> tuple[Any, ...]:
    """Normalize an optional custom registry to a tuple of entries."""
    return SPEC_REGISTRY if modules is None else tuple(modules)


def validate_request(mode: Any = "inventory", group: Any = None) -> list[Diagnostic]:
    """Validate request mode and group values without raising exceptions."""
    out: list[Diagnostic] = []
    if not isinstance(mode, str) or mode not in REPORT_MODES:
        out.append(Diagnostic("REQ_INVALID_MODE", f"Unsupported mode {mode!r}; expected one of: {', '.join(REPORT_MODES)}."))
    if group is not None and (not isinstance(group, str) or group not in MODULE_GROUPS):
        out.append(Diagnostic("REQ_INVALID_GROUP", f"Unknown group {group!r}; expected one of: {', '.join(MODULE_GROUPS)}."))
    return _sorted_diagnostics(out)


def validate_registry(modules: Sequence[Any] | None = None, *, require_manifest: bool = True) -> list[Diagnostic]:
    """Validate descriptor structure, ids, groups, and manifest membership."""
    items = _entries(modules)
    out: list[Diagnostic] = []
    seen: set[str] = set()
    valid: list[ModuleSpec] = []
    for position, module in enumerate(items):
        if not isinstance(module, ModuleSpec):
            out.append(Diagnostic("REG_INVALID_MODULE", f"Registry entry at index {position} is not a ModuleSpec."))
            continue
        valid.append(module)
        mid = module.id if isinstance(module.id, str) else repr(module.id)
        owner = module.id if isinstance(module.id, str) else None
        if not isinstance(module.id, str) or not MODULE_ID_PATTERN.fullmatch(module.id):
            out.append(Diagnostic("REG_INVALID_ID", f"Invalid module id {module.id!r}.", owner))
        if isinstance(module.id, str):
            if module.id in seen:
                out.append(Diagnostic("REG_DUPLICATE_ID", f"Duplicate module id {module.id!r}.", module.id))
            seen.add(module.id)
        if module.group not in MODULE_GROUPS:
            out.append(Diagnostic("REG_UNKNOWN_GROUP", f"Module {mid} uses unknown group {module.group!r}.", owner))
        checks = (("REG_EMPTY_TITLE", "title", module.title), ("REG_EMPTY_SUMMARY", "summary", module.summary), ("REG_EMPTY_CATEGORY", "category", module.category))
        for code, field, value in checks:
            if not isinstance(value, str) or not value.strip():
                out.append(Diagnostic(code, f"Module {mid} has an empty {field}.", owner))
        deps = module.dependencies
        if not isinstance(deps, (tuple, list)):
            out.append(Diagnostic("REG_INVALID_DEPENDENCY", f"Module {mid} dependencies must be a sequence.", owner))
        else:
            for dep in deps:
                if not isinstance(dep, str) or not dep.strip():
                    out.append(Diagnostic("REG_INVALID_DEPENDENCY", f"Module {mid} has invalid dependency {dep!r}.", owner))
    if require_manifest:
        for expected_id, expected_group in REQUIRED_MODULE_GROUPS.items():
            matches = [m for m in valid if m.id == expected_id]
            if not matches:
                out.append(Diagnostic("REG_MISSING_ID", f"Required module {expected_id!r} is missing.", expected_id))
            for module in matches:
                if module.group != expected_group:
                    out.append(Diagnostic("REG_GROUP_MISMATCH", f"Module {expected_id!r} belongs to {expected_group!r}, not {module.group!r}.", expected_id))
        unexpected = sorted({m.id for m in valid if isinstance(m.id, str) and m.id not in REQUIRED_MODULE_GROUPS})
        out.extend(Diagnostic("REG_UNEXPECTED_ID", f"Unexpected module id {mid!r}.", mid) for mid in unexpected)
    return _sorted_diagnostics(out)


def _canonical_cycle(path: tuple[str, ...]) -> tuple[str, ...]:
    """Rotate a closed cycle path to begin at its smallest module id."""
    core = path[:-1]
    if not core:
        return path
    start = min(range(len(core)), key=lambda index: core[index])
    rotated = core[start:] + core[:start]
    return rotated + (rotated[0],)


def analyze_graph(modules: Sequence[Any] | None = None) -> GraphAnalysis:
    """Analyze dependencies for unknown targets, cycles, and topological order."""
    nodes: dict[str, ModuleSpec] = {}
    for item in _entries(modules):
        if isinstance(item, ModuleSpec) and isinstance(item.id, str) and item.id not in nodes:
            nodes[item.id] = item
    known = set(nodes)
    adjacency: dict[str, list[str]] = {node_id: [] for node_id in nodes}
    unknown: set[tuple[str, str]] = set()
    for module_id in sorted(nodes):
        deps = nodes[module_id].dependencies
        deps = deps if isinstance(deps, (tuple, list)) else ()
        seen: set[str] = set()
        for dep in deps:
            if not isinstance(dep, str) or not dep:
                continue
            if dep not in known:
                unknown.add((module_id, dep))
            elif dep not in seen:
                seen.add(dep)
                adjacency[module_id].append(dep)
        adjacency[module_id].sort()
    dependents: dict[str, list[str]] = {node_id: [] for node_id in nodes}
    indegree: dict[str, int] = {node_id: len(adjacency[node_id]) for node_id in nodes}
    for module_id, deps in adjacency.items():
        for dep in deps:
            dependents[dep].append(module_id)
    for deps in dependents.values():
        deps.sort()
    ready = [node_id for node_id, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node_id = heapq.heappop(ready)
        order.append(node_id)
        for dependent in dependents[node_id]:
            indegree[dependent] -= 1
            if indegree[dependent] == 0:
                heapq.heappush(ready, dependent)
    state = {node_id: 0 for node_id in nodes}
    cycles: set[tuple[str, ...]] = set()
    for root in sorted(nodes):
        if state[root] != 0:
            continue
        state[root] = 1
        stack = [root]
        frames: list[tuple[str, int]] = [(root, 0)]
        while frames:
            node_id, edge_index = frames[-1]
            if edge_index < len(adjacency[node_id]):
                dep = adjacency[node_id][edge_index]
                frames[-1] = (node_id, edge_index + 1)
                if state[dep] == 0:
                    state[dep] = 1
                    stack.append(dep)
                    frames.append((dep, 0))
                elif state[dep] == 1:
                    cycles.add(_canonical_cycle(tuple(stack[stack.index(dep):] + [dep])))
            else:
                frames.pop()
                state[node_id] = 2
                stack.pop()
    return GraphAnalysis(tuple(order), tuple(sorted(unknown)), tuple(sorted(cycles)))


def _graph_diagnostics(analysis: GraphAnalysis) -> list[Diagnostic]:
    """Convert graph analysis findings into sorted diagnostics."""
    out = [Diagnostic("GRAPH_UNKNOWN_DEPENDENCY", f"Module {mid!r} depends on unknown module {dep!r}.", mid) for mid, dep in analysis.unknown_dependencies]
    for cycle in analysis.cycles:
        out.append(Diagnostic("GRAPH_CYCLE", f"Dependency cycle detected: {' -> '.join(cycle)}.", cycle[0] if cycle else None))
    return _sorted_diagnostics(out)


def validate_graph(modules: Sequence[Any] | None = None) -> list[Diagnostic]:
    """Validate that dependencies resolve to composed modules without cycles."""
    return _graph_diagnostics(analyze_graph(modules))


def build_inventory(modules: Sequence[Any] | None = None) -> dict[str, int]:
    """Return module counts per group and in total."""
    counts = {group: 0 for group in MODULE_GROUPS}
    for item in _entries(modules):
        if isinstance(item, ModuleSpec) and item.group in counts:
            counts[item.group] += 1
    counts["total"] = sum(counts[group] for group in MODULE_GROUPS)
    return counts


def _escape_table_cell(value: str) -> str:
    """Normalize whitespace and escape pipe characters for Markdown tables."""
    return " ".join(value.split()).replace("|", "\\|")


def render_markdown(modules: Sequence[Any] | None = None, group: str | None = None) -> str:
    """Render deterministic Markdown documentation for a registry selection."""
    if group is not None and group not in MODULE_GROUPS:
        raise ValueError(f"Unknown group: {group!r}")
    items = _entries(modules)
    selected_groups = (group,) if group is not None else MODULE_GROUPS
    modules_list = tuple(m for m in items if isinstance(m, ModuleSpec) and m.group in MODULE_GROUPS)
    filtered = tuple(m for m in modules_list if group is None or m.group == group)
    lines = ["# MAM Specification Composition", "", f"Generated from `{SPEC_ID}` version `{SPEC_VERSION}`.", "", f"Selected modules: **{len(filtered)}**"]
    for group_name in selected_groups:
        group_modules = [m for m in filtered if m.group == group_name]
        lines.extend(["", f"## {GROUP_TITLES[group_name]}", "", f"Count: **{len(group_modules)}**", ""])
        if not group_modules:
            lines.append("No modules in this group.")
            continue
        lines.extend(["| Module | Category | Title | Summary |", "|--------|----------|-------|---------|"])
        for module in group_modules:
            lines.append(f"| `{module.id}` | {_escape_table_cell(module.category)} | {_escape_table_cell(module.title)} | {_escape_table_cell(module.summary)} |")
    return "\n".join(lines) + "\n"


@dataclass(frozen=True, slots=True)
class SpecReport:
    """Immutable, JSON-serializable result of composing the specification."""

    mode: str
    group: str | None
    status: str
    groups: Mapping[str, tuple[str, ...]]
    count: int
    inventory: Mapping[str, int]
    diagnostics: tuple[Diagnostic, ...]
    graph: GraphAnalysis
    markdown: str | None = None

    @property
    def errors(self) -> tuple[str, ...]:
        return tuple(d.message for d in self.diagnostics if d.severity == "error")

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {
            "status": self.status, "mode": self.mode, "group": self.group,
            "groups": {name: list(ids) for name, ids in self.groups.items()},
            "count": self.count, "inventory": dict(self.inventory),
            "errors": list(self.errors),
            "diagnostics": [d.to_dict() for d in self.diagnostics],
            "graph": self.graph.to_dict(),
        }
        if self.markdown is not None:
            data["markdown"] = self.markdown
        return data

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), indent=2, sort_keys=True, ensure_ascii=False)


def validate_composition(mode: Any = "inventory", group: Any = None, modules: Sequence[Any] | None = None, *, require_manifest: bool = True) -> list[Diagnostic]:
    """Combine request, registry, and graph validation diagnostics."""
    diagnostics = [*validate_request(mode, group), *validate_registry(modules, require_manifest=require_manifest), *validate_graph(modules)]
    return _sorted_diagnostics(diagnostics)


def compose_spec(mode: Any = "inventory", group: Any = None, modules: Sequence[Any] | None = None, *, require_manifest: bool = True) -> SpecReport:
    """Validate and compose the specification into a deterministic report."""
    items = _entries(modules)
    request_diagnostics = validate_request(mode, group)
    registry_diagnostics = validate_registry(modules, require_manifest=require_manifest)
    graph = analyze_graph(modules)
    diagnostics = _sorted_diagnostics((*request_diagnostics, *registry_diagnostics, *_graph_diagnostics(graph)))
    mode_label = mode if isinstance(mode, str) else repr(mode)
    group_label = group if isinstance(group, str) else (None if group is None else repr(group))
    selected_groups = MODULE_GROUPS if group is None else ((group,) if isinstance(group, str) and group in MODULE_GROUPS else ())
    groups = {
        group_name: tuple(item.id for item in items if isinstance(item, ModuleSpec) and item.group == group_name and isinstance(item.id, str))
        for group_name in selected_groups
    }
    count = sum(len(ids) for ids in groups.values())
    status = "error" if any(d.severity == "error" for d in diagnostics) else "ok"
    markdown = None
    if mode == "render" and not request_diagnostics:
        markdown = render_markdown(items, group if isinstance(group, str) else None)
    return SpecReport(mode_label, group_label, status, groups, count, build_inventory(items), tuple(diagnostics), graph, markdown)


def run_spec(mode: Any = "inventory", group: Any = None, modules: Sequence[Any] | None = None, *, require_manifest: bool = True) -> dict[str, Any]:
    """Compose the specification and return a JSON-serializable report."""
    return compose_spec(mode, group, modules, require_manifest=require_manifest).to_dict()


def run_spec_json(mode: Any = "inventory", group: Any = None, modules: Sequence[Any] | None = None, *, require_manifest: bool = True) -> str:
    """Compose the specification and return deterministic sorted-key JSON."""
    return compose_spec(mode, group, modules, require_manifest=require_manifest).to_json()
```

## Tests

### Input

```yaml
mode: inventory
group: null
```

### Expected

```yaml
status: ok
count: 33
inventory:
  grammar: 13
  sections: 20
  total: 33
errors: []
```

```python
EXPECTED_GRAMMAR = {
    "grammar-tokens", "grammar-frontmatter", "grammar-codeblock", "grammar-inline", "grammar-section",
    "grammar-agent", "grammar-capabilities", "grammar-dependencies",
    "grammar-metadata", "grammar-permissions", "grammar-prompt", "grammar-system", "grammar-workflow",
}
EXPECTED_SECTIONS = {
    "section-purpose", "section-metadata", "section-inputs", "section-outputs", "section-capabilities",
    "section-rules", "section-workflow", "section-mermaid", "section-python", "section-javascript",
    "section-prompt", "section-memory", "section-tests", "section-examples", "section-references",
    "section-dependencies", "section-permissions", "section-imports", "section-exports", "section-plugins",
}


def test_exact_manifest() -> None:
    assert len(SPEC_REGISTRY) == 33 and len(GRAMMAR_MODULES) == 13 and len(SECTION_MODULES) == 20
    ids = [module.id for module in SPEC_REGISTRY]
    assert len(ids) == len(set(ids))
    assert {module.id for module in GRAMMAR_MODULES} == EXPECTED_GRAMMAR
    assert {module.id for module in SECTION_MODULES} == EXPECTED_SECTIONS
    assert all(MODULE_ID_PATTERN.fullmatch(module.id) for module in SPEC_REGISTRY)
    assert all(module.category and module.title and module.summary for module in SPEC_REGISTRY)


def test_inventory_and_filters() -> None:
    report = run_spec("inventory")
    assert report["status"] == "ok" and report["errors"] == [] and report["diagnostics"] == []
    assert report["count"] == 33
    assert report["inventory"] == {"grammar": 13, "sections": 20, "total": 33}
    assert len(report["groups"]["grammar"]) == 13 and len(report["groups"]["sections"]) == 20
    assert "markdown" not in report
    grammar = run_spec("inventory", group="grammar")
    assert list(grammar["groups"]) == ["grammar"] and grammar["count"] == 13
    sections = run_spec("inventory", group="sections")
    assert list(sections["groups"]) == ["sections"] and sections["count"] == 20
    assert build_inventory() == {"grammar": 13, "sections": 20, "total": 33}


def test_validate_graph_order() -> None:
    report = run_spec("validate")
    assert report["status"] == "ok" and report["graph"]["acyclic"] is True
    assert report["graph"]["cycles"] == [] and report["graph"]["unknown_dependencies"] == []
    order = report["graph"]["order"]
    assert len(order) == 33
    positions = {module_id: index for index, module_id in enumerate(order)}
    for module in SPEC_REGISTRY:
        for dependency in module.dependencies:
            assert positions[dependency] < positions[module.id]


def test_invalid_requests() -> None:
    bad_mode = run_spec("publish")
    assert bad_mode["status"] == "error"
    assert [item["code"] for item in bad_mode["diagnostics"]] == ["REQ_INVALID_MODE"]
    assert bad_mode["errors"] == [bad_mode["diagnostics"][0]["message"]]
    assert "markdown" not in bad_mode
    bad_group = run_spec("inventory", group="runtime")
    assert bad_group["status"] == "error" and bad_group["groups"] == {} and bad_group["count"] == 0
    assert [item["code"] for item in bad_group["diagnostics"]] == ["REQ_INVALID_GROUP"]
    weird = run_spec(None, 7)  # type: ignore[arg-type]
    assert [item["code"] for item in weird["diagnostics"]] == ["REQ_INVALID_GROUP", "REQ_INVALID_MODE"]
    assert json.loads(json.dumps(weird)) == weird


def test_render_determinism() -> None:
    first, second = run_spec("render"), run_spec("render")
    assert first["status"] == "ok" and first["markdown"] == second["markdown"]
    markdown = first["markdown"]
    assert markdown.startswith("# MAM Specification Composition\n")
    assert "| `grammar-tokens` | lexical | Token Grammar |" in markdown
    assert "| `section-purpose` | documentation | Purpose Section |" in markdown
    assert "## Grammar" in markdown and "## Sections" in markdown and markdown.endswith("\n")
    filtered = run_spec("render", group="sections")
    assert "## Grammar" not in filtered["markdown"] and "`grammar-tokens`" not in filtered["markdown"]
    assert "`section-purpose`" in filtered["markdown"]
    try:
        render_markdown(group="runtime")
    except ValueError as error:
        assert "runtime" in str(error)
    else:
        raise AssertionError("unknown group was accepted")


def test_json_round_trip() -> None:
    payload = run_spec_json("inventory")
    assert payload == run_spec_json("inventory")
    assert json.loads(payload) == run_spec("inventory")


def test_registry_validation() -> None:
    bad = (
        ModuleSpec("grammar-tokens", "grammar", "lexical", "Token", "Valid entry."),
        ModuleSpec("grammar-tokens", "grammar", "lexical", "Token", "Duplicate entry."),
        ModuleSpec("Bad_ID", "grammar", "misc", "Bad Id", "Invalid id."),
        ModuleSpec("section-unknown", "runtime", "", "Unknown", "Unknown group."),
        "not-a-module",
    )
    codes = {item.code for item in validate_registry(bad, require_manifest=False)}
    assert {"REG_DUPLICATE_ID", "REG_INVALID_ID", "REG_UNKNOWN_GROUP", "REG_EMPTY_CATEGORY", "REG_INVALID_MODULE"} <= codes
    empty = (ModuleSpec("grammar-tokens", "grammar", "lexical", " ", " "),)
    empty_codes = {item.code for item in validate_registry(empty, require_manifest=False)}
    assert {"REG_EMPTY_TITLE", "REG_EMPTY_SUMMARY"} <= empty_codes
    bad_dependency = (ModuleSpec("grammar-tokens", "grammar", "lexical", "Token", "Summary.", ("",)),)
    assert "REG_INVALID_DEPENDENCY" in {item.code for item in validate_registry(bad_dependency, require_manifest=False)}


def test_manifest_validation() -> None:
    missing = validate_registry(SPEC_REGISTRY[:-1], require_manifest=True)
    assert ("REG_MISSING_ID", "section-plugins") in {(item.code, item.module_id) for item in missing}
    extra = SPEC_REGISTRY + (ModuleSpec("section-extra", "sections", "documentation", "Extra", "Extra module."),)
    assert ("REG_UNEXPECTED_ID", "section-extra") in {(item.code, item.module_id) for item in validate_registry(extra, require_manifest=True)}
    swapped = tuple(replace(module, group="sections") if module.id == "grammar-tokens" else module for module in SPEC_REGISTRY)
    assert ("REG_GROUP_MISMATCH", "grammar-tokens") in {(item.code, item.module_id) for item in validate_registry(swapped, require_manifest=True)}


def test_graph_diagnostics() -> None:
    unknown = (ModuleSpec("module-a", "grammar", "test", "Module A", "Missing.", ("module-missing",)),)
    analysis = analyze_graph(unknown)
    assert analysis.unknown_dependencies == (("module-a", "module-missing"),) and analysis.order == ("module-a",)
    assert [item.code for item in validate_graph(unknown)] == ["GRAPH_UNKNOWN_DEPENDENCY"]
    cycle = (
        ModuleSpec("module-a", "grammar", "test", "Module A", "Depends on b.", ("module-b",)),
        ModuleSpec("module-b", "grammar", "test", "Module B", "Depends on a.", ("module-a",)),
    )
    cycle_analysis = analyze_graph(cycle)
    assert cycle_analysis.cycles == (("module-a", "module-b", "module-a"),)
    assert cycle_analysis.acyclic is False and cycle_analysis.order == ()
    assert [item.code for item in validate_graph(cycle)] == ["GRAPH_CYCLE"]
    self_loop = (ModuleSpec("module-a", "grammar", "test", "Module A", "Self.", ("module-a",)),)
    self_diagnostics = validate_graph(self_loop)
    assert [item.code for item in self_diagnostics] == ["GRAPH_CYCLE"]
    assert "module-a -> module-a" in self_diagnostics[0].message


def test_topological_order_and_composition() -> None:
    modules = (
        ModuleSpec("module-c", "grammar", "test", "Module C", "Depends on a.", ("module-a",)),
        ModuleSpec("module-b", "grammar", "test", "Module B", "Depends on a.", ("module-a",)),
        ModuleSpec("module-a", "grammar", "test", "Module A", "Root."),
    )
    first = analyze_graph(modules)
    assert first == analyze_graph(modules) and first.order == ("module-a", "module-b", "module-c")
    assert validate_graph(modules) == []
    assert validate_composition("inventory") == []
    assert validate_composition("validate") == []
    assert validate_composition("render", "sections") == []
    custom = (ModuleSpec("module-a", "grammar", "test", "Module A", "Self.", ("module-a", "module-missing")),)
    diagnostics = validate_composition("publish", "runtime", custom, require_manifest=False)
    codes = [item.code for item in diagnostics]
    assert codes == ["GRAPH_CYCLE", "GRAPH_UNKNOWN_DEPENDENCY", "REQ_INVALID_GROUP", "REQ_INVALID_MODE"]
    assert codes == sorted(codes)
    report = compose_spec("inventory", modules=custom, require_manifest=False)
    assert report.status == "error" and report.count == 1
    assert report.groups == {"grammar": ("module-a",), "sections": ()}
```

## Examples

### Inventory totals

```python
report = run_spec("inventory")
print(report["inventory"]["grammar"], report["inventory"]["sections"], report["count"])
```

### Validate the dependency graph

```python
report = run_spec("validate")
print(report["graph"]["acyclic"], report["graph"]["order"][:3])
```

### Render one group index

```python
report = run_spec("render", group="grammar")
print(report["markdown"].splitlines()[0])
```

### Round-trip the JSON report

```python
payload = run_spec_json("validate", group="sections")
assert json.loads(payload) == run_spec("validate", group="sections")
print(json.loads(payload)["status"])
```

### Inspect a rejected request

```python
report = run_spec("inventory", group="runtime")
print(report["status"], [item["code"] for item in report["diagnostics"]])
```

### Detect a cycle in a custom registry

```python
custom = (
    ModuleSpec("alpha", "grammar", "test", "Alpha", "Depends on beta.", ("beta",)),
    ModuleSpec("beta", "grammar", "test", "Beta", "Depends on alpha.", ("alpha",)),
)
print(validate_graph(custom)[0].code)
```

## Conformance

- The composition contains exactly 33 modules: 13 grammar ids and 20 section ids.
- Module ids are unique, match `^[a-z][a-z0-9-]{0,63}$`, and use only `grammar` or `sections`.
- Manifest validation reports `REG_MISSING_ID`, `REG_UNEXPECTED_ID`, and `REG_GROUP_MISMATCH`.
- Every dependency edge resolves to a composed module, otherwise `GRAPH_UNKNOWN_DEPENDENCY` is emitted.
- The dependency graph is acyclic; cycles and self-loops emit `GRAPH_CYCLE` with a closed path.
- Topological order is deterministic and places every dependency before its dependent.
- Inventory reports grammar 13, sections 20, total 33, and group filters limit selection only.
- Invalid mode or group values emit `REQ_INVALID_MODE` or `REQ_INVALID_GROUP` without raising.
- Render output is deterministic Markdown containing every selected module id.
- Reports are JSON-serializable, sorted-key serializable, and round-trip through `json.loads`.
- The implementation imports only the standard library and performs no filesystem, network, or environment access.
- Every Python test in this module compiles and passes against the reference implementation.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Unsupported report mode | `REQ_INVALID_MODE` | Pass `inventory`, `validate`, or `render` |
| Unknown group filter | `REQ_INVALID_GROUP` | Omit `group` or pass `grammar` or `sections` |
| Duplicate module id | `REG_DUPLICATE_ID` | Remove or rename the duplicate descriptor |
| Malformed module id | `REG_INVALID_ID` | Use lowercase kebab-case starting with a letter |
| Unknown module group | `REG_UNKNOWN_GROUP` | Assign the module to `grammar` or `sections` |
| Empty descriptor field | `REG_EMPTY_TITLE`, `REG_EMPTY_SUMMARY`, `REG_EMPTY_CATEGORY` | Provide non-empty title, summary, and category |
| Invalid dependency entry | `REG_INVALID_DEPENDENCY` | Use non-empty string module ids in `dependencies` |
| Non-`ModuleSpec` registry entry | `REG_INVALID_MODULE` | Register only `ModuleSpec` instances |
| Required module missing | `REG_MISSING_ID` | Restore the omitted manifest module |
| Unexpected module id | `REG_UNEXPECTED_ID` | Remove the extra module or update the manifest |
| Module in wrong group | `REG_GROUP_MISMATCH` | Move the module to its manifest group |
| Dangling dependency reference | `GRAPH_UNKNOWN_DEPENDENCY` | Point the edge at a composed module or remove it |
| Dependency cycle or self-loop | `GRAPH_CYCLE` | Remove or invert one edge in the reported cycle |

## Quick Reference

| Function | Purpose |
|----------|---------|
| `run_spec(mode, group)` | Compose and return a JSON-serializable report dictionary |
| `run_spec_json(mode, group)` | Compose and return deterministic sorted-key JSON |
| `compose_spec(mode, group)` | Compose and return an immutable `SpecReport` |
| `validate_request(mode, group)` | Validate request parameters only |
| `validate_registry(modules)` | Validate descriptors, ids, groups, and manifest membership |
| `analyze_graph(modules)` | Return topological order, unknown dependencies, and cycles |
| `validate_graph(modules)` | Emit graph diagnostics for dangling edges and cycles |
| `validate_composition(...)` | Combine request, registry, and graph diagnostics |
| `build_inventory(modules)` | Count modules per group and in total |
| `render_markdown(modules, group)` | Render deterministic Markdown for a selection |

| Constant | Value |
|----------|-------|
| Specification version | `2.0.0` |
| System id | `mam-spec` |
| Grammar modules | 13 |
| Section modules | 20 |
| Composed modules | 33 |
| Valid modes | `inventory`, `validate`, `render` |
| Valid groups | `grammar`, `sections` |
| Module id pattern | `^[a-z][a-z0-9-]{0,63}$` |

## Related Modules

- `grammar-frontmatter` — YAML front matter grammar and validation
- `grammar-codeblock` — fenced code block grammar and validation
- `grammar-inline` — inline element grammar and validation
- `grammar-section` — section content grammar and validation
- `grammar-system` — system composition grammar and validation
- `grammar-dependencies` — dependency declaration and resolution grammar
- `grammar-metadata` — front matter identity and version rules
- `grammar-capabilities` — capability declaration grammar
- `section-metadata` — metadata section contract
- `section-dependencies` — dependency section contract
- `section-tests` — runnable assertion contract used to verify this module

## References

- `spec/README.md` — specification package overview
- `spec/SPEC.md` — prose specification
- `spec/grammar/grammar-v2.bnf` — v2 grammar
- `spec/grammar/grammar-v3.bnf` — consolidated grammar
- `spec/grammar/section-grammar.bnf` — section content grammar
- `spec/grammar/ast-specification.md` — AST node reference
- `spec/grammar/token-reference.md` — token and lexer reference
- `spec/schema/mam.schema.json` — JSON Schema for modules
- `plan-doc/full-mam.md` — canonical source format
