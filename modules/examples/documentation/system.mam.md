---
# MAM Metadata
id: examples-documentation
name: Documentation System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the documentation example modules — documentation index and
  ownership register, versioned API reference, release changelog, architecture
  decision records, and operational runbook — into one validated lifecycle
  system with deterministic graph checks, inventory reporting, and an
  end-to-end documentation lifecycle demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - documentation

dependencies:
  - name: example-docs-index
    version: ">=2.0.0"
  - name: example-documentation
    version: ">=2.0.0"
  - name: example-changelog
    version: ">=2.0.0"
  - name: example-adr
    version: ">=2.0.0"
  - name: example-runbook
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Documentation System

## Purpose

The Documentation System is the composition root for the `documentation` example folder. Documentation
rots when pages, owners, versions, and procedures drift apart, so this system wires five independent
modules into one auditable lifecycle:

`docs-index -> documentation -> changelog -> adr -> runbook`

The ownership register establishes what exists and who owns it, the versioned API reference indexes
and fingerprints the published surface, the changelog records what changed and how large the bump is,
decision records explain reasoning and supersession, and the runbook turns accepted decisions into an
executable, readiness-scored procedure.

The system validates its registry before doing work: unique ids, unique capability ownership,
non-empty metadata, known requirements, valid edges, and an acyclic graph. It exposes `validate`,
`inventory`, and `demo` modes through `run_system(...)` and records a trace of every lifecycle step.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options with optional `today` and `max_age_days` |
| today | string | No | Injected evaluation date as `YYYY-MM-DD`; defaults to `2025-12-01` |
| max_age_days | integer | No | Review age threshold from 1 to 3650; defaults to `180` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting module order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared requirements for each module |
| diagnostics | list | Structured validation and lifecycle diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Module contract metadata and capability ownership |
| result | object | Structured lifecycle outputs produced in demo mode |
| trace | list | Ordered lifecycle steps recorded in demo mode |

## Modules

| Module ID | Name | Capabilities | Focus |
|-----------|------|--------------|-------|
| `example-docs-index` | Documentation Index and Ownership Register | `index_documents`, `find_orphans`, `ownership_report`, `staleness_report` | Inventory, ownership, staleness |
| `example-documentation` | Versioned API Reference | `index_endpoints`, `compare_versions`, `report_drift` | Endpoint index, diff, drift |
| `example-changelog` | Release Changelog Documentation | `record_change`, `classify_change`, `group_release`, `render_changelog` | Entries, semver impact, rendering |
| `example-adr` | Architecture Decision Record Documentation | `validate_adr`, `classify_status`, `link_decisions`, `render_adr` | Records, status, supersession |
| `example-runbook` | Operational Runbook Documentation | `validate_runbook`, `build_checklist`, `render_runbook`, `readiness_report` | Procedures, checklists, readiness |

## Capabilities

### compose

Assemble the five module descriptors with contracts, guarantees, inputs, outputs, requirements, and
directed composition edges, then expose the validated graph.

### inventory

Report module count, deterministic order, contract metadata, guarantees, capabilities, requirements,
and unique capability ownership as a structured inventory.

### orchestrate

Run a deterministic end-to-end documentation lifecycle across all five modules using embedded
reference handlers, producing structured stage results and an ordered trace of every step.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, ownership conflicts,
empty metadata, unknown or self requirements, invalid versions, dangling/self/duplicate edges, cycles.

## Rules

- Every module id must be unique, stable, and non-empty; registry order defines the lifecycle chain.
- Every module declares type, contract, version, inputs, outputs, capabilities, and guarantees.
- Every capability must have exactly one owning module across the registry.
- Requirements and edges must reference declared module ids; self and duplicate entries are rejected.
- The composition graph must be acyclic and its topological order must be deterministic.
- `run_system` rejects unknown modes and malformed or unknown demo payload keys with structured errors.
- Demo mode runs offline with only the Python standard library and never reads the ambient clock.
- Equal inputs produce byte-identical results, trace entries, diagnostics, and rendered Markdown.
- Inputs to embedded reference handlers are never mutated, and failures carry stable codes and fields.
- No mode performs network access, filesystem writes, secret access, or hidden state mutation.

## Workflow

```mermaid
flowchart LR
    Index[Docs Index and Ownership] --> Docs[Versioned API Reference]
    Docs --> Changelog[Release Changelog]
    Changelog --> Adr[Architecture Decisions]
    Adr --> Runbook[Operational Runbook]
    Runbook --> Report[Lifecycle Report]
    Index --> Report
```

## Python

```python
from __future__ import annotations

import datetime as dt
import hashlib
import heapq
import re
from dataclasses import dataclass, field as dataclass_field
from typing import Any, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_TODAY = "2025-12-01"
DEFAULT_MAX_AGE_DAYS = 180
_VERSION_RE = re.compile(r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")
_DATE_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")


class SystemError(ValueError):
    """Raised when a mode or system-level input violates the contract."""


class ContractViolation(ValueError):
    """Structured embedded-handler failure with a stable code and field."""

    def __init__(self, code: str, message: str, field: str = "") -> None:
        self.code, self.detail, self.field = code, message, field
        super().__init__(f"{code}: {message}")


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or lifecycle diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-documentation"
    field: str = ""

    def format(self) -> str:
        suffix = f" [{self.field}]" if self.field else ""
        return f"[{self.severity}] {self.code} ({self.source}){suffix}: {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message,
                "source": self.source, "field": self.field}


@dataclass(frozen=True)
class ModuleSpec:
    """Declarative contract and wiring metadata for one documentation module."""

    id: str
    name: str
    module_type: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    guarantees: tuple[str, ...] = ()
    version: str = "2.0.0"


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        "example-docs-index", "Documentation Index and Ownership Register", "documentation",
        "Inventory, orphan detection, ownership coverage, and injected-clock staleness",
        ("index_documents", "find_orphans", "ownership_report", "staleness_report"),
        ("entries", "roots", "today", "max_age_days"),
        ("index", "orphan_report", "ownership", "staleness"),
        guarantees=("Reports rebuild one normalized duplicate-free index",
                    "Staleness is a pure function of the injected clock"),
    ),
    ModuleSpec(
        "example-documentation", "Versioned API Reference", "documentation",
        "Sorted endpoint index, version diff, and fingerprint-based drift report",
        ("index_endpoints", "compare_versions", "report_drift"),
        ("version", "old", "new", "code", "recorded"), ("index", "delta", "drift"),
        requires=("example-docs-index",),
        guarantees=("Endpoint keys are METHOD /path and never duplicated within a version",
                    "Every drift entry names an owner even when unassigned"),
    ),
    ModuleSpec(
        "example-changelog", "Release Changelog Documentation", "documentation",
        "Typed change entries, semantic-versioning impact, release grouping, Markdown rendering",
        ("record_change", "classify_change", "group_release", "render_changelog"),
        ("change", "version", "changes", "date", "previous_version", "releases"),
        ("entry", "classification", "release", "markdown"),
        requires=("example-documentation",),
        guarantees=("Release bumps are audited against the strongest change impact",
                    "Rendered changelogs are byte-identical for equal input"),
    ),
    ModuleSpec(
        "example-adr", "Architecture Decision Record Documentation", "documentation",
        "Validated decision records, lifecycle status, supersession link graph, Markdown rendering",
        ("validate_adr", "classify_status", "link_decisions", "render_adr"),
        ("adr", "decisions", "status"), ("report", "classification", "graph", "markdown"),
        requires=("example-changelog",),
        guarantees=("Supersession links reject missing targets, conflicts, and cycles",
                    "Decision records require explicit alternatives and consequences"),
    ),
    ModuleSpec(
        "example-runbook", "Operational Runbook Documentation", "documentation",
        "Validated procedures, ordered checklists, readiness scoring, Markdown rendering",
        ("validate_runbook", "build_checklist", "render_runbook", "readiness_report"),
        ("runbook", "steps", "rollback", "escalation"),
        ("report", "checklist", "markdown", "readiness"),
        requires=("example-adr",),
        guarantees=("Structural errors block checklist, rendering, and readiness scoring",
                    "Readiness uses deterministic integer arithmetic across seven dimensions"),
    ),
)

MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple((spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires)
MODULE_CAPABILITIES = tuple(sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse a stable MAJOR.MINOR.PATCH version."""
    if not isinstance(version, str) or _VERSION_RE.match(version) is None:
        raise SystemError(f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    match = _VERSION_RE.match(version)
    assert match is not None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata, capabilities, versions, and requirements."""
    if not modules:
        return [Diagnostic("error", "EMPTY_REGISTRY", "registry must declare at least one module")]
    diagnostics: list[Diagnostic] = []
    seen: set[str] = set()
    owners: dict[str, str] = {}
    for module in modules:
        source = module.id
        if not source.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_ID", "module id must be non-empty"))
            continue

        def bad(code: str, message: str) -> None:
            diagnostics.append(Diagnostic("error", code, message, source))

        if source in seen:
            bad("DUPLICATE_MODULE_ID", f"module id {source!r} is duplicated")
        seen.add(source)
        if not module.name.strip():
            bad("EMPTY_MODULE_NAME", f"module {source!r} must have a name")
        if not module.module_type.strip():
            bad("EMPTY_MODULE_TYPE", f"module {source!r} must declare a type")
        if not module.contract.strip():
            bad("EMPTY_CONTRACT", f"module {source!r} must declare a contract")
        try:
            parse_version(module.version)
        except SystemError as exc:
            bad("INVALID_MODULE_VERSION", f"module {source!r}: {exc}")
        for label, values in (("INPUTS", module.inputs), ("OUTPUTS", module.outputs)):
            if not values or any(not item.strip() for item in values):
                bad(f"EMPTY_{label}", f"module {source!r} must declare non-empty {label.lower()}")
        if not module.guarantees or any(not item.strip() for item in module.guarantees):
            bad("MISSING_GUARANTEES", f"module {source!r} must declare guarantees")
        if not module.capabilities:
            bad("EMPTY_CAPABILITIES", f"module {source!r} must declare capabilities")
        if len(set(module.capabilities)) != len(module.capabilities):
            bad("DUPLICATE_LOCAL_CAPABILITY", f"module {source!r} repeats a capability")
        for capability in module.capabilities:
            if not capability.strip():
                bad("EMPTY_CAPABILITY", f"module {source!r} declares a blank capability")
                continue
            owner = owners.get(capability)
            if owner is not None and owner != source:
                bad("CAPABILITY_CONFLICT", f"capability {capability!r} is owned by both {owner!r} and {source!r}")
            else:
                owners[capability] = source
        if len(set(module.requires)) != len(module.requires):
            bad("DUPLICATE_REQUIREMENT", f"module {source!r} repeats a requirement")
    known = {module.id for module in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement == module.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"module {module.id!r} cannot require itself", module.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"module {module.id!r} requires unknown {requirement!r}", module.id))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ModuleSpec],
               edges: Sequence[tuple[str, str]] | None = None) -> dict[str, set[str]]:
    known = {module.id for module in modules}
    adjacency: dict[str, set[str]] = {module.id: set() for module in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement in known and requirement != module.id:
                adjacency.setdefault(requirement, set()).add(module.id)
    for source, target in edges or ():
        if source in known and target in known and source != target:
            adjacency.setdefault(source, set()).add(target)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            return tuple(stack[stack.index(node):] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                      edges: Sequence[tuple[str, str]] | None = None
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic lexicographic topological order and diagnostics."""
    adjacency = _adjacency(modules, edges)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node = heapq.heappop(ready)
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics


@dataclass(frozen=True)
class CompositionReport:
    """Validated documentation system composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = dataclass_field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status, "modules": list(self.modules), "order": list(self.order),
            "capabilities": list(self.capabilities), "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete documentation system composition."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [module.id for module in modules]))
    order, order_diagnostics = topological_order(modules, edges)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for module in modules for capability in module.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(
        status=status, modules=tuple(module.id for module in modules), order=order,
        capabilities=capabilities, edges=tuple(edges),
        dependencies={module.id: tuple(module.requires) for module in modules},
        diagnostics=tuple(diagnostics),
    )


def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> dict[str, Any]:
    """Return a structured inventory of module contracts and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(modules)
    return {
        "count": len(modules), "order": list(order), "system_capabilities": list(SYSTEM_CAPABILITIES),
        "edges": [list(edge) for edge in EDGES],
        "modules": [
            {"id": module.id, "name": module.name, "type": module.module_type,
             "contract": module.contract, "version": module.version,
             "capabilities": list(module.capabilities), "inputs": list(module.inputs),
             "outputs": list(module.outputs), "requires": list(module.requires),
             "guarantees": list(module.guarantees)}
            for module in modules
        ],
        "capabilities": dict(sorted(ownership.items())),
    }


def _text(value: Any, field_name: str, prefix: str, max_length: int) -> str:
    if value is None:
        raise ContractViolation(f"{prefix}_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise ContractViolation(f"{prefix}_INVALID_TYPE", f"{field_name} must be a string", field_name)
    text = " ".join(value.split())
    if not text:
        raise ContractViolation(f"{prefix}_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if len(text) > max_length:
        raise ContractViolation(f"{prefix}_TEXT_TOO_LONG", f"{field_name} is too long", field_name)
    if any(ord(char) < 32 for char in text):
        raise ContractViolation(f"{prefix}_INVALID_CHARACTER", f"{field_name} has a control character", field_name)
    return text


def _date(value: Any, field_name: str, prefix: str) -> str:
    if value is None:
        raise ContractViolation(f"{prefix}_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or _DATE_RE.match(value) is None:
        raise ContractViolation(f"{prefix}_INVALID_DATE", f"{field_name} must use YYYY-MM-DD", field_name)
    try:
        return dt.date.fromisoformat(value).isoformat()
    except ValueError:
        raise ContractViolation(f"{prefix}_INVALID_DATE",
                                f"{field_name} is not a real calendar date", field_name) from None


def _semver(value: Any, field_name: str, prefix: str) -> tuple[int, int, int]:
    if not isinstance(value, str) or _VERSION_RE.match(value) is None:
        raise ContractViolation(f"{prefix}_INVALID_VERSION",
                                f"{field_name} must be stable MAJOR.MINOR.PATCH", field_name)
    match = _VERSION_RE.match(value)
    assert match is not None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


_DOC_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
_DOC_PATH_RE = re.compile(r"^[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*\.md$")


def _documents(entries: Any) -> list[dict[str, Any]]:
    if isinstance(entries, (str, bytes)) or not isinstance(entries, Sequence):
        raise ContractViolation("DOC_INVALID_ENTRIES", "entries must be a sequence", "entries")
    if not entries:
        raise ContractViolation("DOC_EMPTY_INDEX", "entries must contain at least one document", "entries")
    docs: list[dict[str, Any]] = []
    ids: set[str] = set()
    paths: set[str] = set()
    for index, raw in enumerate(entries):
        p = f"entries[{index}]"
        if not isinstance(raw, Mapping):
            raise ContractViolation("DOC_INVALID_ENTRY", f"{p} must be a mapping", p)
        doc_id, path = raw.get("id"), raw.get("path")
        if not isinstance(doc_id, str) or _DOC_ID_RE.match(doc_id.strip()) is None:
            raise ContractViolation("DOC_INVALID_ID", f"{p}.id is invalid", f"{p}.id")
        doc_id = doc_id.strip()
        if doc_id in ids:
            raise ContractViolation("DOC_DUPLICATE_ID", f"duplicate document id {doc_id}", f"{p}.id")
        if (not isinstance(path, str) or _DOC_PATH_RE.match(path.strip()) is None
                or any(part in (".", "..") for part in path.strip().split("/"))):
            raise ContractViolation("DOC_INVALID_PATH", f"{p}.path is not a relative .md path", f"{p}.path")
        path = path.strip()
        if path.casefold() in paths:
            raise ContractViolation("DOC_DUPLICATE_PATH", f"duplicate document path {path}", f"{p}.path")
        owner_raw = raw.get("owner")
        if owner_raw is not None and not isinstance(owner_raw, str):
            raise ContractViolation("DOC_INVALID_OWNER", f"{p}.owner must be a string or null", f"{p}.owner")
        version = raw.get("version")
        if not isinstance(version, str) or _VERSION_RE.match(version) is None:
            raise ContractViolation("DOC_INVALID_VERSION", f"{p}.version is invalid", f"{p}.version")
        links_raw = [] if raw.get("links") is None else raw.get("links")
        if isinstance(links_raw, (str, bytes)) or not isinstance(links_raw, Sequence):
            raise ContractViolation("DOC_INVALID_TYPE", f"{p}.links must be a list", f"{p}.links")
        links: list[str] = []
        for link_index, raw_link in enumerate(links_raw):
            if not isinstance(raw_link, str) or _DOC_ID_RE.match(raw_link.strip()) is None:
                raise ContractViolation("DOC_INVALID_ID", f"{p}.links[{link_index}] is invalid",
                                        f"{p}.links[{link_index}]")
            target = raw_link.strip()
            if target in links:
                raise ContractViolation("DOC_DUPLICATE_LINK", f"{p}.links repeats {target}",
                                        f"{p}.links[{link_index}]")
            links.append(target)
        ids.add(doc_id)
        paths.add(path.casefold())
        docs.append({
            "id": doc_id, "title": _text(raw.get("title"), f"{p}.title", "DOC", 140), "path": path,
            "owner": (" ".join(owner_raw.split()) or None) if isinstance(owner_raw, str) else None,
            "audience": _text(raw.get("audience"), f"{p}.audience", "DOC", 60), "version": version,
            "last_reviewed": _date(raw.get("last_reviewed"), f"{p}.last_reviewed", "DOC"),
            "links": sorted(links),
        })
    return sorted(docs, key=lambda doc: doc["id"])


def index_documents(entries: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Validate entries and return the canonical document index."""
    docs = _documents(entries)
    return {"count": len(docs), "documents": docs, "ids": [doc["id"] for doc in docs],
            "paths": sorted(doc["path"] for doc in docs)}


def find_orphans(entries: Sequence[Mapping[str, Any]], roots: Sequence[str] = ()) -> dict[str, Any]:
    """Report orphaned documents, broken links, and self links."""
    docs = _documents(entries)
    by_id = {doc["id"]: doc for doc in docs}
    if isinstance(roots, (str, bytes)) or not isinstance(roots, Sequence):
        raise ContractViolation("DOC_INVALID_ROOTS", "roots must be a sequence of ids", "roots")
    root_ids: list[str] = []
    for index, raw_root in enumerate(list(roots)):
        if not isinstance(raw_root, str) or _DOC_ID_RE.match(raw_root.strip()) is None:
            raise ContractViolation("DOC_INVALID_ROOT", f"roots[{index}] must be a document id", f"roots[{index}]")
        root = raw_root.strip()
        if root not in by_id:
            raise ContractViolation("DOC_ROOT_UNKNOWN", f"root {root} is not in the index", f"roots[{index}]")
        if root not in root_ids:
            root_ids.append(root)
    inbound: dict[str, set[str]] = {doc["id"]: set() for doc in docs}
    broken: list[dict[str, str]] = []
    self_links: list[str] = []
    for doc in docs:
        for target in doc["links"]:
            if target == doc["id"]:
                self_links.append(doc["id"])
            elif target in by_id:
                inbound[target].add(doc["id"])
            else:
                broken.append({"from": doc["id"], "target": target})
    root_set = set(root_ids)
    orphans = sorted(doc["id"] for doc in docs if doc["id"] not in root_set and not inbound[doc["id"]])
    broken.sort(key=lambda link: (link["from"], link["target"]))
    return {"ok": not orphans and not broken, "count": len(docs), "orphans": orphans,
            "roots": sorted(root_ids), "linked": sorted(doc["id"] for doc in docs if inbound[doc["id"]]),
            "broken_links": broken, "self_links": sorted(set(self_links))}


def ownership_report(entries: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Report ownership coverage, grouped assignments, and unowned documents."""
    docs = _documents(entries)
    unowned = [{"id": doc["id"], "title": doc["title"], "path": doc["path"]}
               for doc in docs if doc["owner"] is None]
    owners: dict[str, list[str]] = {}
    for doc in docs:
        if doc["owner"] is not None:
            owners.setdefault(doc["owner"], []).append(doc["id"])
    total, owned = len(docs), len(docs) - len(unowned)
    return {"ok": not unowned, "count": total, "owned_count": owned,
            "missing_owner_count": len(unowned), "coverage_percent": (owned * 100 + total // 2) // total,
            "owners": sorted(owners),
            "by_owner": {owner: sorted(ids) for owner, ids in sorted(owners.items())},
            "unowned": unowned}


def staleness_report(entries: Sequence[Mapping[str, Any]], *, today: str,
                     max_age_days: int = DEFAULT_MAX_AGE_DAYS) -> dict[str, Any]:
    """Classify documents as stale or fresh against an injected clock date."""
    if not isinstance(today, str) or _DATE_RE.match(today) is None:
        raise ContractViolation("DOC_INVALID_CLOCK", "today must use YYYY-MM-DD", "today")
    try:
        today_date = dt.date.fromisoformat(today)
    except ValueError:
        raise ContractViolation("DOC_INVALID_CLOCK", "today is not a real calendar date", "today") from None
    if isinstance(max_age_days, bool) or not isinstance(max_age_days, int) or not 1 <= max_age_days <= 3650:
        raise ContractViolation("DOC_INVALID_THRESHOLD",
                                "max_age_days must be an integer between 1 and 3650", "max_age_days")
    stale: list[dict[str, Any]] = []
    fresh: list[dict[str, Any]] = []
    docs = _documents(entries)
    for doc in docs:
        age = (today_date - dt.date.fromisoformat(doc["last_reviewed"])).days
        if age < 0:
            raise ContractViolation("DOC_REVIEW_IN_FUTURE",
                                    f"{doc['id']} was reviewed after {today_date.isoformat()}",
                                    f"{doc['id']}.last_reviewed")
        if age > max_age_days:
            stale.append({"id": doc["id"], "title": doc["title"], "path": doc["path"],
                          "owner": doc["owner"], "audience": doc["audience"],
                          "last_reviewed": doc["last_reviewed"], "age_days": age,
                          "overdue_days": age - max_age_days})
        else:
            fresh.append({"id": doc["id"], "last_reviewed": doc["last_reviewed"],
                          "age_days": age, "days_remaining": max_age_days - age})
    stale.sort(key=lambda item: (-item["age_days"], item["id"]))
    fresh.sort(key=lambda item: item["id"])
    return {"ok": not stale, "today": today_date.isoformat(), "max_age_days": max_age_days,
            "count": len(docs), "stale_count": len(stale), "fresh_count": len(fresh),
            "stale": stale, "fresh": fresh}


API_SPECS = {
    "1.0.0": (("GET", "/v1/users", "List users"), ("GET", "/v1/users/{id}", "Read one user"),
              ("GET", "/v1/orders", "List orders")),
    "2.0.0": (("GET", "/v1/users", "List users"),
              ("GET", "/v1/users/{id}", "Read one user, including the tenant id"),
              ("GET", "/v1/orders", "List orders"),
              ("GET", "/v2/orders", "List orders with cursor pagination"),
              ("GET", "/v2/orders/{id}", "Read one order")),
}
API_OWNERS = {"GET /v1/users": "identity", "GET /v1/users/{id}": "identity",
              "GET /v1/orders": "orders", "GET /v2/orders": "orders",
              "GET /v2/orders/{id}": "unassigned"}
API_CODE = {
    "GET /v1/users": "def list_users(tenant):\n    return store.users_of(tenant)\n",
    "GET /v1/users/{id}": "def read_user(tenant, user_id):\n    return store.user(tenant, user_id)\n",
    "GET /v1/orders": "def list_orders(tenant):\n    return store.orders_of(tenant)\n",
    "GET /v2/orders": "def list_orders_v2(tenant, cursor=None, limit=50):\n    return store.page(tenant, cursor, limit)\n",
    "GET /v2/orders/{id}": "def read_order_v2(tenant, order_id):\n    return store.order(tenant, order_id)\n",
}


def fingerprint(source: str) -> str:
    """Return the SHA-256 digest of a handler body."""
    return hashlib.sha256(source.encode("utf-8")).hexdigest()


API_RECORDED = {key: fingerprint(source) for key, source in API_CODE.items()}


def endpoint_key(method: str, path: str) -> str:
    """Validate and format one endpoint key as METHOD /path."""
    if not isinstance(method, str) or not method.isupper():
        raise ContractViolation("API_INVALID_ENDPOINT", f"method must be uppercase, got {method!r}", "method")
    if not isinstance(path, str) or not path.startswith("/"):
        raise ContractViolation("API_INVALID_ENDPOINT", f"path must start with a slash, got {path!r}", "path")
    return f"{method} {path}"


def _api_table(version: str) -> dict[str, str]:
    if version not in API_SPECS:
        raise ContractViolation("API_UNKNOWN_VERSION", f"no published reference for {version!r}", "version")
    keys = [endpoint_key(method, path) for method, path, _ in API_SPECS[version]]
    if len(set(keys)) != len(keys):
        raise ContractViolation("API_DUPLICATE_ENDPOINT", f"version {version!r} has a duplicate endpoint", "spec")
    return dict(zip(keys, (summary for _, _, summary in API_SPECS[version])))


def index_endpoints(version: str) -> list[str]:
    """Return the sorted endpoint index of one published reference version."""
    return sorted(_api_table(version))


def compare_versions(old: str, new: str) -> dict[str, list[str]]:
    """Report endpoints changed between two published versions."""
    before, after = _api_table(old), _api_table(new)
    return {"added": sorted(set(after) - set(before)), "removed": sorted(set(before) - set(after)),
            "changed": sorted(key for key in set(before) & set(after) if before[key] != after[key])}


def report_drift(version: str = "2.0.0", *, code: Mapping[str, str] | None = None,
                 recorded: Mapping[str, str] | None = None,
                 owners: Mapping[str, str] | None = None) -> dict[str, Any]:
    """Compare recorded fingerprints against live code and name an owner."""
    documented = set(_api_table(version))
    live_code = API_CODE if code is None else code
    seen = API_RECORDED if recorded is None else recorded
    owner_map = API_OWNERS if owners is None else owners
    stale: list[dict[str, str]] = []
    fresh: list[dict[str, str]] = []
    for key in sorted(documented):
        owner = owner_map.get(key, "unassigned")
        expected = seen.get(key)
        if expected is None:
            stale.append({"endpoint": key, "owner": owner, "reason": "no fingerprint recorded"})
        elif key not in live_code:
            stale.append({"endpoint": key, "owner": owner, "reason": "handler is gone"})
        elif fingerprint(live_code[key]) == expected:
            fresh.append({"endpoint": key, "owner": owner})
        else:
            stale.append({"endpoint": key, "owner": owner, "reason": "handler changed"})
    undocumented = [{"endpoint": key, "owner": owner_map.get(key, "unassigned")}
                    for key in sorted(set(live_code) - documented)]
    return {"version": version, "stale": stale, "fresh": fresh,
            "undocumented": undocumented, "ok": not stale and not undocumented}


CHANGELOG_KINDS = ("added", "changed", "deprecated", "removed", "fixed", "security")
CHANGELOG_IMPACT = {"added": "minor", "changed": "minor", "deprecated": "minor",
                    "removed": "major", "fixed": "patch", "security": "patch"}
CHANGELOG_ORDER = {"patch": 1, "minor": 2, "major": 3}
_CHANGELOG_SCOPE_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
_CHANGELOG_ISSUE_RE = re.compile(r"^(?:#[0-9]+|[A-Z][A-Z0-9]+-[0-9]+)$")
_CHANGELOG_HEADER = ("# Changelog\n\nAll notable changes to this project are documented in this file.\n\n"
                     "The format is based on Keep a Changelog and this project adheres to\nSemantic Versioning.")


def _classify_change(kind: str, breaking: bool) -> dict[str, Any]:
    impact = "major" if breaking else CHANGELOG_IMPACT[kind]
    reason = (f"explicit breaking flag overrides the default for {kind}" if breaking
              else {"added": "purely additive surface is backward compatible",
                    "changed": "non-breaking behaviour change is backward compatible",
                    "deprecated": "surface remains available during deprecation",
                    "removed": "removed functionality breaks existing callers",
                    "fixed": "defect correction without a contract change",
                    "security": "security fix without an intentional contract change"}[kind])
    return {"kind": kind, "impact": impact, "breaking": breaking,
            "compatible": impact != "major", "reason": reason}


def record_change(change: Mapping[str, Any]) -> dict[str, Any]:
    """Validate and normalize one Keep-a-Changelog entry."""
    if not isinstance(change, Mapping):
        raise ContractViolation("CHANGELOG_INVALID_CHANGE", "change must be a mapping", "change")
    kind_raw = change.get("kind")
    if not isinstance(kind_raw, str) or kind_raw.strip().lower() not in CHANGELOG_KINDS:
        raise ContractViolation("CHANGELOG_INVALID_KIND",
                                f"kind must be one of {', '.join(CHANGELOG_KINDS)}", "kind")
    kind = kind_raw.strip().lower()
    summary = _text(change.get("summary"), "summary", "CHANGELOG", 280)
    scope = None
    if change.get("scope") is not None:
        raw_scope = change.get("scope")
        if not isinstance(raw_scope, str):
            raise ContractViolation("CHANGELOG_INVALID_SCOPE", "scope must be a string", "scope")
        scope = raw_scope.strip() or None
        if scope is not None and (len(scope) > 40 or _CHANGELOG_SCOPE_RE.match(scope) is None):
            raise ContractViolation("CHANGELOG_INVALID_SCOPE", "scope must be lowercase component text", "scope")
    issue = None
    if change.get("issue") is not None:
        raw_issue = change.get("issue")
        if not isinstance(raw_issue, str):
            raise ContractViolation("CHANGELOG_INVALID_ISSUE", "issue must be a string", "issue")
        issue = raw_issue.strip() or None
        if issue is not None and _CHANGELOG_ISSUE_RE.match(issue) is None:
            raise ContractViolation("CHANGELOG_INVALID_ISSUE", "issue must look like #123 or PROJ-123", "issue")
    breaking = change.get("breaking", False)
    if not isinstance(breaking, bool):
        raise ContractViolation("CHANGELOG_INVALID_BREAKING", "breaking must be a boolean", "breaking")
    classification = _classify_change(kind, breaking)
    digest = hashlib.sha256(f"{kind}|{scope or ''}|{summary.casefold()}".encode("utf-8")).hexdigest()[:12]
    return {"id": f"chg-{digest}", "kind": kind, "summary": summary, "scope": scope,
            "issue": issue, "breaking": breaking, "impact": classification["impact"],
            "compatible": classification["compatible"], "reason": classification["reason"]}


def classify_change(change: Mapping[str, Any]) -> dict[str, Any]:
    """Classify the semantic-versioning impact of one change entry."""
    if not isinstance(change, Mapping):
        raise ContractViolation("CHANGELOG_INVALID_CHANGE", "change must be a mapping", "change")
    kind_raw = change.get("kind")
    if not isinstance(kind_raw, str) or kind_raw.strip().lower() not in CHANGELOG_KINDS:
        raise ContractViolation("CHANGELOG_INVALID_KIND",
                                f"kind must be one of {', '.join(CHANGELOG_KINDS)}", "kind")
    breaking = change.get("breaking", False)
    if not isinstance(breaking, bool):
        raise ContractViolation("CHANGELOG_INVALID_BREAKING", "breaking must be a boolean", "breaking")
    return _classify_change(kind_raw.strip().lower(), breaking)


def group_release(version: str, changes: Sequence[Mapping[str, Any]],
                  date: str | None = None, *, previous_version: str | None = None) -> dict[str, Any]:
    """Validate and group the changes of one release."""
    version_parts = _semver(version, "version", "CHANGELOG")
    release_date = None if date is None else _date(date, "date", "CHANGELOG")
    if isinstance(changes, (str, bytes)) or not isinstance(changes, Sequence):
        raise ContractViolation("CHANGELOG_INVALID_CHANGES", "changes must be a sequence", "changes")
    if not changes:
        raise ContractViolation("CHANGELOG_EMPTY_RELEASE", "a release needs at least one change", "changes")
    entries: list[dict[str, Any]] = []
    seen_exact: set[tuple[str, str, str]] = set()
    seen_summary: set[tuple[str, str]] = set()
    for index, raw in enumerate(changes):
        entry = record_change(raw)
        exact = (entry["kind"], entry["scope"] or "", entry["summary"].casefold())
        summary_key = (entry["scope"] or "", entry["summary"].casefold())
        if exact in seen_exact:
            raise ContractViolation("CHANGELOG_DUPLICATE", "duplicate entry with same kind, scope, and summary",
                                    f"changes[{index}].summary")
        if summary_key in seen_summary:
            raise ContractViolation("CHANGELOG_CONFLICT", "same summary appears under two kinds",
                                    f"changes[{index}].kind")
        seen_exact.add(exact)
        seen_summary.add(summary_key)
        entries.append(entry)
    required_bump = max((entry["impact"] for entry in entries), key=lambda impact: CHANGELOG_ORDER[impact])
    actual_bump = None
    previous_text = None
    if previous_version is not None:
        previous_parts = _semver(previous_version, "previous_version", "CHANGELOG")
        previous_text = f"{previous_parts[0]}.{previous_parts[1]}.{previous_parts[2]}"
        if version_parts <= previous_parts:
            raise ContractViolation("CHANGELOG_VERSION_NOT_ADVANCING",
                                    "version must be greater than previous_version", "version")
        actual_bump = ("major" if version_parts[0] > previous_parts[0]
                       else "minor" if version_parts[1] > previous_parts[1] else "patch")
        if CHANGELOG_ORDER[actual_bump] < CHANGELOG_ORDER[required_bump]:
            raise ContractViolation("CHANGELOG_VERSION_BUMP_INSUFFICIENT",
                                    f"release {version} is a {actual_bump} bump requiring {required_bump}", "version")
    groups: dict[str, list[dict[str, Any]]] = {kind: [] for kind in CHANGELOG_KINDS}
    for entry in entries:
        groups[entry["kind"]].append(entry)
    for kind in CHANGELOG_KINDS:
        groups[kind].sort(key=lambda entry: (entry["scope"] or "", entry["summary"].casefold(), entry["id"]))
    return {"version": f"{version_parts[0]}.{version_parts[1]}.{version_parts[2]}", "date": release_date,
            "previous_version": previous_text, "required_bump": required_bump, "actual_bump": actual_bump,
            "breaking_count": sum(1 for entry in entries if entry["breaking"]),
            "change_count": len(entries), "groups": groups,
            "counts": {kind: len(groups[kind]) for kind in CHANGELOG_KINDS}}


def render_changelog(releases: Sequence[Mapping[str, Any]]) -> str:
    """Render release records newest-first as Keep-a-Changelog Markdown."""
    if isinstance(releases, (str, bytes)) or not isinstance(releases, Sequence) or not releases:
        raise ContractViolation("CHANGELOG_INVALID_RELEASES", "releases must be a non-empty sequence", "releases")
    grouped: list[dict[str, Any]] = []
    seen_versions: set[str] = set()
    for index, release in enumerate(releases):
        if not isinstance(release, Mapping) or "version" not in release or "changes" not in release:
            raise ContractViolation("CHANGELOG_INVALID_RELEASE", f"releases[{index}] needs version and changes",
                                    f"releases[{index}]")
        grouped_release = group_release(release["version"], release["changes"], release.get("date"),
                                        previous_version=release.get("previous_version"))
        if grouped_release["version"] in seen_versions:
            raise ContractViolation("CHANGELOG_DUPLICATE_VERSION",
                                    f"release version {grouped_release['version']} appears more than once",
                                    f"releases[{index}].version")
        seen_versions.add(grouped_release["version"])
        grouped.append(grouped_release)
    grouped.sort(key=lambda item: tuple(int(part) for part in item["version"].split(".")), reverse=True)
    lines = _CHANGELOG_HEADER.splitlines()
    for release in grouped:
        heading = f"## [{release['version']}]"
        if release["date"] is not None:
            heading += f" - {release['date']}"
        lines.extend(["", heading])
        for kind in CHANGELOG_KINDS:
            entries = release["groups"][kind]
            if not entries:
                continue
            lines.extend(["", f"### {kind.capitalize()}", ""])
            for entry in entries:
                line = f"- **{entry['scope']}**: {entry['summary']}" if entry["scope"] else f"- {entry['summary']}"
                if entry["breaking"]:
                    line += " **(BREAKING)**"
                if entry["issue"]:
                    line += f" ({entry['issue']})"
                lines.append(line)
    return "\n".join(lines) + "\n"


ADR_STATUSES = ("proposed", "accepted", "rejected", "deprecated", "superseded")
ADR_PHASES = {"proposed": "draft", "accepted": "active", "rejected": "closed",
              "deprecated": "deprecated", "superseded": "historical"}
ADR_TRANSITIONS = {"proposed": ("accepted", "rejected"), "accepted": ("deprecated", "superseded"),
                   "rejected": (), "deprecated": ("superseded",), "superseded": ()}
_ADR_ID_RE = re.compile(r"^ADR-[0-9]{4}$")


def _adr_id(value: Any, field_name: str) -> str:
    if value is None:
        raise ContractViolation("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or _ADR_ID_RE.match(value.strip()) is None:
        raise ContractViolation("ADR_INVALID_ID", f"{field_name} must match ADR-NNNN", field_name)
    return value.strip()


def _adr_status(value: Any, field_name: str = "status") -> str:
    if value is None:
        raise ContractViolation("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or value.strip().lower() not in ADR_STATUSES:
        raise ContractViolation("ADR_INVALID_STATUS", f"{field_name} must be a lifecycle status", field_name)
    return value.strip().lower()


def _adr_model(adr: Any) -> tuple[dict[str, Any] | None, list[dict[str, Any]]]:
    def item(code: str, message: str, field_name: str, severity: str = "error") -> dict[str, Any]:
        return {"code": code, "message": message, "field": field_name, "severity": severity, "context": {}}

    if not isinstance(adr, Mapping):
        return None, [item("ADR_INVALID_MODEL", "adr must be a mapping", "adr")]
    values: dict[str, Any] = {}
    diagnostics: list[dict[str, Any]] = []
    checks = (("id", lambda: _adr_id(adr.get("id"), "id")),
              ("title", lambda: _text(adr.get("title"), "title", "ADR", 140)),
              ("status", lambda: _adr_status(adr.get("status"))),
              ("date", lambda: _date(adr.get("date"), "date", "ADR")),
              ("context", lambda: _text(adr.get("context"), "context", "ADR", 2000)),
              ("decision", lambda: _text(adr.get("decision"), "decision", "ADR", 2000)),
              ("consequences", lambda: _text(adr.get("consequences"), "consequences", "ADR", 2000)))
    for field_name, action in checks:
        try:
            values[field_name] = action()
        except ContractViolation as exc:
            diagnostics.append(item(exc.code, exc.detail, exc.field))
    try:
        alternatives = adr.get("alternatives")
        if not isinstance(alternatives, Sequence) or isinstance(alternatives, (str, bytes)) or not alternatives:
            raise ContractViolation("ADR_EMPTY_ALTERNATIVES", "alternatives needs at least one option",
                                    "alternatives")
        values["alternatives"] = [_text(alt, f"alternatives[{i}]", "ADR", 300)
                                  for i, alt in enumerate(alternatives[:10])]
    except ContractViolation as exc:
        diagnostics.append(item(exc.code, exc.detail, exc.field))
    owner_id = values.get("id")
    supersedes: list[str] = []
    try:
        raw_supersedes = adr.get("supersedes")
        if raw_supersedes is not None:
            if isinstance(raw_supersedes, (str, bytes)) or not isinstance(raw_supersedes, Sequence):
                raise ContractViolation("ADR_INVALID_TYPE", "supersedes must be a list", "supersedes")
            for i, raw_target in enumerate(raw_supersedes):
                target = _adr_id(raw_target, f"supersedes[{i}]")
                if owner_id is not None and target == owner_id:
                    raise ContractViolation("ADR_SELF_LINK", "a decision cannot supersede itself", f"supersedes[{i}]")
                if target in supersedes:
                    raise ContractViolation("ADR_DUPLICATE_LINK", f"supersedes repeats {target}", f"supersedes[{i}]")
                supersedes.append(target)
    except ContractViolation as exc:
        diagnostics.append(item(exc.code, exc.detail, exc.field))
    values["supersedes"] = supersedes
    successor = None
    try:
        if adr.get("superseded_by") is not None:
            successor = _adr_id(adr.get("superseded_by"), "superseded_by")
            if owner_id is not None and successor == owner_id:
                raise ContractViolation("ADR_SELF_LINK", "cannot be superseded by itself", "superseded_by")
    except ContractViolation as exc:
        diagnostics.append(item(exc.code, exc.detail, exc.field))
        successor = None
    values["superseded_by"] = successor
    if not any(entry["severity"] == "error" for entry in diagnostics):
        if values.get("status") == "superseded" and successor is None:
            diagnostics.append(item("ADR_SUPERSEDED_WITHOUT_SUCCESSOR", "superseded_by is not set",
                                    "superseded_by", "warning"))
        if values.get("status") not in (None, "superseded") and successor is not None:
            diagnostics.append(item("ADR_SUCCESSOR_WITHOUT_SUPERSEDED_STATUS", "status is not superseded",
                                    "status", "warning"))
    return values, diagnostics


def validate_adr(adr: Mapping[str, Any]) -> dict[str, Any]:
    """Validate one decision record and return every diagnostic found."""
    _, diagnostics = _adr_model(adr)
    errors = [entry for entry in diagnostics if entry["severity"] == "error"]
    return {"ok": not errors, "error_count": len(errors),
            "warning_count": len(diagnostics) - len(errors), "diagnostics": diagnostics}


def classify_status(adr: Mapping[str, Any] | str) -> dict[str, Any]:
    """Classify a lifecycle status and list the transitions allowed from it."""
    if isinstance(adr, str):
        adr_id = None
        status = _adr_status(adr)
    elif isinstance(adr, Mapping):
        raw_id = adr.get("id")
        adr_id = raw_id if isinstance(raw_id, str) else None
        status = _adr_status(adr.get("status"))
    else:
        raise ContractViolation("ADR_INVALID_MODEL", "adr must be a mapping or status string", "adr")
    return {"id": adr_id, "status": status, "phase": ADR_PHASES[status],
            "authoritative": status == "accepted", "terminal": status in ("rejected", "superseded"),
            "requires_successor": status == "superseded", "allowed_transitions": list(ADR_TRANSITIONS[status])}


def link_decisions(decisions: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Analyse supersession links, status conflicts, cycles, and timeline."""
    if isinstance(decisions, (str, bytes)) or not isinstance(decisions, Sequence):
        raise ContractViolation("ADR_INVALID_DECISIONS", "decisions must be a sequence", "decisions")
    models: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for index, raw in enumerate(decisions):
        model, diagnostics = _adr_model(raw)
        errors = [entry for entry in diagnostics if entry["severity"] == "error"]
        if model is None or errors:
            first = errors[0] if errors else diagnostics[0]
            prefix = f"decisions[{index}]"
            raise ContractViolation(first["code"], first["message"],
                                    f"{prefix}.{first['field']}" if first["field"] else prefix)
        if model["id"] in seen_ids:
            raise ContractViolation("ADR_DUPLICATE_ID", f"duplicate decision id {model['id']}", f"decisions[{index}].id")
        seen_ids.add(model["id"])
        models.append(model)
    by_id = {model["id"]: model for model in models}
    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []
    links: list[dict[str, str]] = []
    edges: set[tuple[str, str]] = set()
    replaced: set[str] = set()

    def item(code: str, message: str, field_name: str, severity: str, **context: Any) -> dict[str, Any]:
        return {"code": code, "message": message, "field": field_name, "severity": severity, "context": context}

    for model in sorted(models, key=lambda m: m["id"]):
        source = model["id"]
        for target in model["supersedes"]:
            links.append({"from": source, "to": target, "kind": "supersedes"})
            if target not in by_id:
                errors.append(item("ADR_MISSING_TARGET", f"{source} supersedes missing {target}",
                                   f"{source}.supersedes", "error", source=source, target=target))
            else:
                edges.add((source, target))
                replaced.add(target)
        successor = model["superseded_by"]
        if successor is not None:
            links.append({"from": source, "to": successor, "kind": "superseded_by"})
            if successor not in by_id:
                errors.append(item("ADR_MISSING_SUCCESSOR", f"{source} is superseded by missing {successor}",
                                   f"{source}.superseded_by", "error", source=source, target=successor))
            else:
                edges.add((successor, source))
                replaced.add(source)
        if model["status"] == "superseded" and successor is None:
            errors.append(item("ADR_LINK_STATUS_CONFLICT", f"{source} is superseded without a successor",
                               f"{source}.superseded_by", "error", id=source, issue="missing_successor"))
        if model["status"] != "superseded" and successor is not None:
            errors.append(item("ADR_LINK_STATUS_CONFLICT", f"{source} names a successor while {model['status']}",
                               f"{source}.status", "error", id=source,
                               issue="unexpected_successor", status=model["status"]))
        if successor in by_id and by_id[successor]["supersedes"] and source not in by_id[successor]["supersedes"]:
            warnings.append(item("ADR_ASYMMETRIC_SUPERSESSION", f"{successor} does not list {source}",
                                 f"{source}.superseded_by", "warning", older=source, newer=successor))
        for target in model["supersedes"]:
            if target in by_id and by_id[target]["superseded_by"] not in (None, source):
                warnings.append(item("ADR_ASYMMETRIC_SUPERSESSION", f"{target} names another successor",
                                     f"{source}.supersedes", "warning", older=target, newer=source))
    adjacency: dict[str, list[str]] = {node: [] for node in by_id}
    for newer, older in sorted(edges):
        adjacency[newer].append(older)
    state = {node: 0 for node in adjacency}
    cycles: list[list[str]] = []
    for root in sorted(adjacency):
        if state[root] != 0:
            continue
        state[root] = 1
        stack: list[tuple[str, int]] = [(root, 0)]
        path = [root]
        while stack:
            node, index = stack[-1]
            if index < len(adjacency[node]):
                stack[-1] = (node, index + 1)
                nxt = adjacency[node][index]
                if state[nxt] == 0:
                    state[nxt] = 1
                    stack.append((nxt, 0))
                    path.append(nxt)
                elif nxt in path:
                    cycle = path[path.index(nxt):]
                    pivot = min(range(len(cycle)), key=lambda position: cycle[position])
                    canonical = cycle[pivot:] + cycle[:pivot]
                    if canonical not in cycles:
                        cycles.append(canonical)
            else:
                state[node] = 2
                stack.pop()
                path.pop()
    for cycle in sorted(cycles):
        path_out = cycle + [cycle[0]]
        errors.append(item("ADR_SUPERSESSION_CYCLE", f"supersession cycle: {' -> '.join(path_out)}",
                           "supersedes", "error", cycle=path_out))
    rank = {"error": 0, "warning": 1}
    diagnostics = sorted(errors + warnings,
                         key=lambda entry: (rank.get(entry["severity"], 2), entry["field"],
                                            entry["code"], entry["message"]))
    return {"ok": not errors, "count": len(models), "diagnostics": diagnostics,
            "links": sorted(links, key=lambda link: (link["from"], link["to"], link["kind"])),
            "timeline": [{"id": m["id"], "title": m["title"], "status": m["status"], "date": m["date"]}
                         for m in sorted(models, key=lambda m: (m["date"], m["id"]))],
            "by_status": {status: sorted(m["id"] for m in models if m["status"] == status)
                          for status in ADR_STATUSES},
            "superseded": sorted(replaced)}


def render_adr(adr: Mapping[str, Any]) -> str:
    """Render one valid decision record as deterministic Markdown."""
    model, diagnostics = _adr_model(adr)
    errors = [entry for entry in diagnostics if entry["severity"] == "error"]
    if model is None or errors:
        first = errors[0] if errors else diagnostics[0]
        raise ContractViolation(first["code"], first["message"], first["field"])
    labels = {"proposed": "Proposed", "accepted": "Accepted", "rejected": "Rejected",
              "deprecated": "Deprecated", "superseded": "Superseded"}
    supersedes = ", ".join(sorted(model["supersedes"])) if model["supersedes"] else "None"
    lines = [f"# {model['id']}: {model['title']}", "",
             f"- **Status:** {labels[model['status']]}", f"- **Date:** {model['date']}",
             f"- **Supersedes:** {supersedes}", f"- **Superseded by:** {model['superseded_by'] or 'None'}", "",
             "## Context", "", model["context"], "", "## Decision", "", model["decision"], "",
             "## Consequences", "", model["consequences"], "", "## Alternatives Considered", ""]
    lines.extend(f"- {alternative}" for alternative in model["alternatives"])
    return "\n".join(lines) + "\n"


RUNBOOK_SEVERITIES = ("low", "medium", "high", "critical")
_RUNBOOK_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")
_FENCE = chr(96) * 3


def _rb_analyze(runbook: Any) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    model: dict[str, Any] = {"id": None, "title": None, "owner": None, "severity": None,
                             "triggers": [], "prerequisites": [], "steps": [], "rollback": [], "escalation": []}
    diagnostics: list[dict[str, Any]] = []

    def add(code: str, message: str, field_name: str, severity: str = "error") -> None:
        diagnostics.append({"code": code, "message": message, "field": field_name,
                            "severity": severity, "context": {}})

    if not isinstance(runbook, Mapping):
        add("RUNBOOK_INVALID_MODEL", "runbook must be a mapping", "runbook")
        return model, diagnostics
    raw_id = runbook.get("id")
    if not isinstance(raw_id, str) or _RUNBOOK_ID_RE.match(raw_id.strip()) is None:
        add("RUNBOOK_INVALID_ID", "id must be a lowercase slug", "id")
    else:
        model["id"] = raw_id.strip()
    for key in ("title", "owner"):
        try:
            model[key] = _text(runbook.get(key), key, "RUNBOOK", 120)
        except ContractViolation as exc:
            add(exc.code, exc.detail, exc.field)
    severity = runbook.get("severity")
    if not isinstance(severity, str) or severity.strip().lower() not in RUNBOOK_SEVERITIES:
        add("RUNBOOK_INVALID_SEVERITY", "severity must be low, medium, high, or critical", "severity")
    else:
        model["severity"] = severity.strip().lower()
    for key, required in (("triggers", True), ("prerequisites", False)):
        raw = runbook.get(key)
        if raw is None:
            if required:
                add("RUNBOOK_MISSING_FIELD", f"{key} is required", key)
            continue
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
            add("RUNBOOK_INVALID_TYPE", f"{key} must be a list", key)
            continue
        if required and not raw:
            add("RUNBOOK_EMPTY_LIST", f"{key} needs at least one item", key)
            continue
        values: list[str] = []
        for index, raw_item in enumerate(raw):
            try:
                values.append(_text(raw_item, f"{key}[{index}]", "RUNBOOK", 240))
            except ContractViolation as exc:
                add(exc.code, exc.detail, exc.field)
        model[key] = values
    if not model["prerequisites"]:
        add("RUNBOOK_NO_PREREQUISITES", "no prerequisites recorded", "prerequisites", "warning")
    for key in ("steps", "rollback"):
        raw = runbook.get(key)
        if raw is None:
            add("RUNBOOK_MISSING_FIELD", f"{key} is required", key)
            continue
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
            add("RUNBOOK_INVALID_TYPE", f"{key} must be a list", key)
            continue
        if not raw:
            add("RUNBOOK_EMPTY_LIST", f"{key} needs at least one item", key)
            continue
        steps: list[dict[str, Any]] = []
        for index, raw_item in enumerate(raw[:50]):
            prefix = f"{key}[{index}]"
            if not isinstance(raw_item, Mapping):
                add("RUNBOOK_INVALID_STEP", f"{prefix} must be a mapping", prefix)
                continue
            step: dict[str, Any] = {}
            valid = True
            for field_name, limit in (("title", 120), ("action", 500), ("verify", 300)):
                try:
                    step[field_name] = _text(raw_item.get(field_name), f"{prefix}.{field_name}", "RUNBOOK", limit)
                except ContractViolation as exc:
                    add(exc.code, exc.detail, exc.field)
                    valid = False
            command = raw_item.get("command")
            if command is not None and not isinstance(command, str):
                add("RUNBOOK_INVALID_TYPE", f"{prefix}.command must be a string", f"{prefix}.command")
                valid = False
            destructive = raw_item.get("destructive", False)
            if not isinstance(destructive, bool):
                add("RUNBOOK_INVALID_TYPE", f"{prefix}.destructive must be boolean", f"{prefix}.destructive")
                valid = False
            if valid:
                step["command"] = ("\n".join(line.rstrip() for line in
                                    command.replace("\r\n", "\n").replace("\r", "\n").split("\n")).strip()
                                   if isinstance(command, str) else None)
                step["destructive"] = destructive
                steps.append(step)
        model[key] = steps
    raw_escalation = runbook.get("escalation")
    if raw_escalation is None:
        add("RUNBOOK_MISSING_FIELD", "escalation is required", "escalation")
    elif isinstance(raw_escalation, (str, bytes)) or not isinstance(raw_escalation, Sequence):
        add("RUNBOOK_INVALID_TYPE", "escalation must be a list", "escalation")
    elif not raw_escalation:
        add("RUNBOOK_EMPTY_LIST", "escalation needs at least one item", "escalation")
    else:
        escalations: list[dict[str, Any]] = []
        for index, raw_item in enumerate(raw_escalation[:20]):
            prefix = f"escalation[{index}]"
            if not isinstance(raw_item, Mapping):
                add("RUNBOOK_INVALID_ESCALATION", f"{prefix} must be a mapping", prefix)
                continue
            escalation: dict[str, Any] = {}
            valid = True
            for field_name, limit in (("when", 200), ("contact", 120)):
                try:
                    escalation[field_name] = _text(raw_item.get(field_name), f"{prefix}.{field_name}",
                                                   "RUNBOOK", limit)
                except ContractViolation as exc:
                    add(exc.code, exc.detail, exc.field)
                    valid = False
            channel = raw_item.get("channel")
            escalation["channel"] = (" ".join(channel.split())
                                     if isinstance(channel, str) and channel.strip() else None)
            if valid:
                escalations.append(escalation)
                if escalation["channel"] is None:
                    add("RUNBOOK_ESCALATION_NO_CHANNEL", "escalation contact has no channel",
                        f"{prefix}.channel", "warning")
        model["escalation"] = escalations
    return model, diagnostics


def validate_runbook(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Validate a runbook and return every error and warning diagnostic."""
    _, diagnostics = _rb_analyze(runbook)
    errors = [entry for entry in diagnostics if entry["severity"] == "error"]
    return {"ok": not errors, "error_count": len(errors),
            "warning_count": len(diagnostics) - len(errors), "diagnostics": diagnostics}


def _require_runbook(runbook: Any) -> dict[str, Any]:
    model, diagnostics = _rb_analyze(runbook)
    errors = [entry for entry in diagnostics if entry["severity"] == "error"]
    if errors:
        raise ContractViolation(errors[0]["code"], errors[0]["message"], errors[0]["field"])
    return model


def build_checklist(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Build a flat ordered checklist across prepare, execute, rollback, and escalate phases."""
    model = _require_runbook(runbook)
    items: list[dict[str, Any]] = []
    for index, text in enumerate(model["prerequisites"], 1):
        items.append({"phase": "prepare", "index": index, "kind": "prerequisite",
                      "text": f"Confirm prerequisite: {text}", "command": None, "verify": None,
                      "destructive": False, "checked": False})
    for key, phase, kind, label in (("steps", "execute", "step", "Step"),
                                    ("rollback", "rollback", "rollback_step", "Rollback")):
        for index, step in enumerate(model[key], 1):
            items.append({"phase": phase, "index": index, "kind": kind,
                          "title": step["title"], "text": f"{label} {index}: {step['title']} - {step['action']}",
                          "action": step["action"], "command": step["command"], "verify": step["verify"],
                          "destructive": step["destructive"], "checked": False})
    for index, escalation in enumerate(model["escalation"], 1):
        channel = f" via {escalation['channel']}" if escalation["channel"] else ""
        items.append({"phase": "escalate", "index": index, "kind": "escalation",
                      "text": f"Escalate when {escalation['when']} to {escalation['contact']}{channel}",
                      "when": escalation["when"], "contact": escalation["contact"],
                      "channel": escalation["channel"], "checked": False})
    return {"runbook_id": model["id"], "title": model["title"], "owner": model["owner"],
            "severity": model["severity"], "items": items, "total": len(items),
            "destructive_steps": sum(1 for step in model["steps"] if step["destructive"])}


def _append_runbook_step(lines: list[str], index: int, step: Mapping[str, Any]) -> None:
    lines.append(f"{index}. **{step['title']}**")
    lines.append(f"   - Action: {step['action']}")
    if step["command"] is not None:
        lines.extend(["   - Command:", f"     {_FENCE}bash"])
        lines.extend(f"     {line}" if line else "" for line in step["command"].split("\n"))
        lines.append(f"     {_FENCE}")
    lines.append(f"   - Verify: {step['verify']}")
    if step["destructive"]:
        lines.append("   - Destructive: yes, confirm the rollback path before running")


def render_runbook(runbook: Mapping[str, Any]) -> str:
    """Render a runbook as deterministic Markdown; raises on structural errors."""
    model = _require_runbook(runbook)
    lines = [f"# Runbook: {model['title']}", "", f"- **Id:** `{model['id']}`",
             f"- **Owner:** `{model['owner']}`", f"- **Severity:** `{model['severity']}`",
             "", "## Triggers", ""]
    lines.extend(f"- {trigger}" for trigger in model["triggers"])
    lines.extend(["", "## Prerequisites", ""])
    lines.extend(f"- {item}" for item in model["prerequisites"]) if model["prerequisites"] else lines.append("None recorded.")
    lines.extend(["", "## Steps", ""])
    for index, step in enumerate(model["steps"], 1):
        _append_runbook_step(lines, index, step)
    lines.extend(["", "## Rollback", ""])
    for index, step in enumerate(model["rollback"], 1):
        _append_runbook_step(lines, index, step)
    lines.extend(["", "## Escalation", ""])
    for escalation in model["escalation"]:
        channel = f" via {escalation['channel']}" if escalation["channel"] else ""
        lines.append(f"- When {escalation['when']}: {escalation['contact']}{channel}")
    return "\n".join(lines) + "\n"


def readiness_report(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Score operational readiness from 0 to 100 with a graded breakdown."""
    model, diagnostics = _rb_analyze(runbook)
    errors = [entry for entry in diagnostics if entry["severity"] == "error"]
    warnings = [entry for entry in diagnostics if entry["severity"] == "warning"]
    if errors:
        return {"runbook_id": model.get("id"), "title": model.get("title"), "score": 0,
                "grade": "F", "ready": False, "breakdown": [], "blockers": errors, "warnings": warnings}

    def points(weight: int, good: int, total: int) -> int:
        return 0 if total <= 0 else (weight * good * 2 + total) // (2 * total)

    steps, rollback, escalation = model["steps"], model["rollback"], model["escalation"]
    breakdown = [
        {"dimension": "triggers", "earned": points(20, min(len(model["triggers"]), 2), 2), "possible": 20},
        {"dimension": "prerequisites", "earned": 15 if model["prerequisites"] else 0, "possible": 15},
        {"dimension": "step_commands", "possible": 20,
         "earned": points(20, sum(1 for s in steps if s["command"] is not None), len(steps))},
        {"dimension": "step_verification", "possible": 15,
         "earned": points(15, sum(1 for s in steps if s["verify"]), len(steps))},
        {"dimension": "rollback_commands", "possible": 10,
         "earned": points(10, sum(1 for s in rollback if s["command"] is not None), len(rollback))},
        {"dimension": "escalation_channels", "possible": 10,
         "earned": points(10, sum(1 for e in escalation if e["channel"] is not None), len(escalation))},
        {"dimension": "metadata", "possible": 10,
         "earned": 10 if model["id"] and model["title"] and model["owner"] and model["severity"] else 0},
    ]
    score = sum(entry["earned"] for entry in breakdown)
    grade = "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 70 else "D" if score >= 60 else "F"
    return {"runbook_id": model["id"], "title": model["title"], "owner": model["owner"],
            "severity": model["severity"], "score": score, "grade": grade, "ready": score >= 80,
            "breakdown": breakdown, "blockers": [], "warnings": warnings}


def _demo_documents() -> list[dict[str, Any]]:
    return [
        {"id": "docs-home", "title": "Documentation Home", "path": "docs/README.md",
         "owner": "developer-experience", "audience": "all-contributors", "version": "2.0.0",
         "last_reviewed": "2025-11-01", "links": ["api-ref", "changelog-2", "adr-0012", "runbook-db"]},
        {"id": "api-ref", "title": "Payments API Reference", "path": "docs/api/payments.md",
         "owner": "payments-platform", "audience": "integrators", "version": "2.0.0",
         "last_reviewed": "2025-11-20", "links": ["changelog-2", "adr-0012"]},
        {"id": "changelog-2", "title": "Release 2.0.0 Changelog", "path": "docs/changelog.md",
         "owner": "release-management", "audience": "integrators", "version": "2.0.0",
         "last_reviewed": "2025-11-15", "links": ["adr-0012"]},
        {"id": "adr-0012", "title": "ADR-0012 Media Type Versioning", "path": "docs/adr/0012-media-types.md",
         "owner": "architecture", "audience": "architects", "version": "1.0.0",
         "last_reviewed": "2025-10-15", "links": ["runbook-db"]},
        {"id": "runbook-db", "title": "Database Failover Runbook", "path": "docs/runbooks/db-failover.md",
         "owner": "payments-platform", "audience": "on-call-engineers", "version": "1.4.0",
         "last_reviewed": "2025-06-15", "links": ["docs-home"]},
    ]


def _demo_decisions() -> list[dict[str, Any]]:
    return [
        {"id": "ADR-0001", "title": "Adopt REST for the public API", "status": "superseded",
         "date": "2023-01-10", "context": "Clients need a stable remote interface.",
         "decision": "Expose resources over REST with JSON.", "consequences": "Clients depend on resource URLs.",
         "alternatives": ["Expose a single RPC endpoint", "Ship a client library only"],
         "supersedes": [], "superseded_by": "ADR-0004"},
        {"id": "ADR-0004", "title": "Version the public API with media types", "status": "accepted",
         "date": "2024-02-20", "context": "URL versioning forces clients to migrate paths.",
         "decision": "Version representations with vendor media types.",
         "consequences": "Routers stay stable while payload shapes evolve.",
         "alternatives": ["Keep URL versioning", "Require clients to pin a release"], "supersedes": ["ADR-0001"]},
        {"id": "ADR-0012", "title": "Adopt an Outbox for Order Events", "status": "accepted",
         "date": "2025-04-08", "context": "Order writes and event publication must not diverge.",
         "decision": "Write order events to an outbox table in the same transaction.",
         "consequences": "Consumers must tolerate at-least-once delivery.",
         "alternatives": ["Publish to the broker inside the request handler", "Use change data capture"],
         "supersedes": []},
    ]


def _demo_runbook() -> dict[str, Any]:
    return {
        "id": "db-failover", "title": "Database Failover", "owner": "payments-platform",
        "severity": "critical",
        "triggers": ["Primary database unavailable for 60 seconds", "Replication lag above 30 seconds"],
        "prerequisites": ["Pager access to the on-call rotation", "Read access to the failover dashboard"],
        "steps": [
            {"title": "Confirm the outage", "action": "Check primary health and replication lag.",
             "command": "pg_isready -h primary\npg_stat_replication",
             "verify": "Primary reports no response and replica lag is visible."},
            {"title": "Promote the replica", "action": "Promote the standby and redirect the endpoint.",
             "command": "pg_ctl promote -D /var/lib/postgresql/data",
             "verify": "The new primary accepts writes and the endpoint resolves to it.", "destructive": True},
        ],
        "rollback": [
            {"title": "Demote the new primary", "action": "Stop writes and restore the original primary.",
             "command": "pg_ctl stop -m fast", "verify": "Reads are served by the restored primary."},
        ],
        "escalation": [
            {"when": "Promotion fails twice", "contact": "Database on-call", "channel": "#inc-db"},
            {"when": "Data loss is suspected", "contact": "Incident commander", "channel": "#inc-command"},
        ],
    }


def _trace(trace: list[dict[str, Any]], module_id: str, capability: str, detail: Mapping[str, Any]) -> None:
    trace.append({"step": len(trace) + 1, "module": module_id, "capability": capability,
                  "outcome": "ok", "detail": dict(detail)})


def demo_scenario(today: str = DEFAULT_TODAY, max_age_days: int = DEFAULT_MAX_AGE_DAYS) -> dict[str, Any]:
    """Run the deterministic documentation lifecycle across all five modules."""
    trace: list[dict[str, Any]] = []
    stages: dict[str, Any] = {}
    current = ("example-docs-index", "index_documents")
    try:
        documents = _demo_documents()
        doc_index = index_documents(documents)
        _trace(trace, "example-docs-index", "index_documents", {"count": doc_index["count"]})
        current = ("example-docs-index", "find_orphans")
        orphans = find_orphans(documents, roots=["docs-home"])
        _trace(trace, "example-docs-index", "find_orphans",
               {"ok": orphans["ok"], "orphan_count": len(orphans["orphans"])})
        current = ("example-docs-index", "ownership_report")
        ownership = ownership_report(documents)
        _trace(trace, "example-docs-index", "ownership_report",
               {"coverage_percent": ownership["coverage_percent"],
                "missing_owner_count": ownership["missing_owner_count"]})
        current = ("example-docs-index", "staleness_report")
        staleness = staleness_report(documents, today=today, max_age_days=max_age_days)
        _trace(trace, "example-docs-index", "staleness_report",
               {"stale_count": staleness["stale_count"], "fresh_count": staleness["fresh_count"]})
        stages["documents"] = {"index": doc_index, "orphans": orphans,
                               "ownership": ownership, "staleness": staleness}
        current = ("example-documentation", "index_endpoints")
        api_index = index_endpoints("2.0.0")
        _trace(trace, "example-documentation", "index_endpoints", {"endpoint_count": len(api_index)})
        current = ("example-documentation", "compare_versions")
        delta = compare_versions("1.0.0", "2.0.0")
        _trace(trace, "example-documentation", "compare_versions",
               {"added": len(delta["added"]), "changed": len(delta["changed"])})
        current = ("example-documentation", "report_drift")
        drift = report_drift()
        _trace(trace, "example-documentation", "report_drift",
               {"ok": drift["ok"], "stale": len(drift["stale"]),
                "undocumented": len(drift["undocumented"])})
        stages["api"] = {"index": api_index, "delta": delta, "drift": drift}
        current = ("example-changelog", "record_change")
        changes = [{"kind": "removed", "summary": "Drop legacy token format", "scope": "auth"},
                   {"kind": "added", "summary": "Add cursor pagination", "scope": "api", "issue": "API-12"},
                   {"kind": "fixed", "summary": "Correct invoice rounding", "scope": "billing"},
                   {"kind": "security", "summary": "Rotate session keys", "scope": "auth"}]
        entry = record_change(changes[1])
        _trace(trace, "example-changelog", "record_change", {"id": entry["id"], "impact": entry["impact"]})
        current = ("example-changelog", "classify_change")
        classifications = [classify_change(change) for change in changes]
        _trace(trace, "example-changelog", "classify_change",
               {"breaking": sum(1 for item in classifications if item["breaking"]),
                "major": sum(1 for item in classifications if item["impact"] == "major")})
        current = ("example-changelog", "group_release")
        release = group_release("2.0.0", changes, "2025-11-15", previous_version="1.1.0")
        _trace(trace, "example-changelog", "group_release",
               {"required_bump": release["required_bump"], "actual_bump": release["actual_bump"],
                "change_count": release["change_count"]})
        current = ("example-changelog", "render_changelog")
        changelog_markdown = render_changelog([
            {"version": "2.0.0", "date": "2025-11-15", "changes": changes, "previous_version": "1.1.0"},
            {"version": "1.1.0", "date": "2025-09-10",
             "changes": [{"kind": "added", "summary": "Add export", "scope": "api"}]}])
        _trace(trace, "example-changelog", "render_changelog",
               {"bytes": len(changelog_markdown.encode("utf-8"))})
        stages["changelog"] = {"entry": entry, "classifications": classifications,
                               "release": release, "markdown": changelog_markdown}
        current = ("example-adr", "validate_adr")
        decisions = _demo_decisions()
        adr_validation = validate_adr(decisions[1])
        _trace(trace, "example-adr", "validate_adr", {"ok": adr_validation["ok"]})
        current = ("example-adr", "classify_status")
        adr_classification = classify_status(decisions[1])
        _trace(trace, "example-adr", "classify_status",
               {"status": adr_classification["status"], "phase": adr_classification["phase"]})
        current = ("example-adr", "link_decisions")
        adr_graph = link_decisions(decisions)
        _trace(trace, "example-adr", "link_decisions",
               {"ok": adr_graph["ok"], "count": adr_graph["count"], "links": len(adr_graph["links"])})
        current = ("example-adr", "render_adr")
        adr_markdown = render_adr(decisions[1])
        _trace(trace, "example-adr", "render_adr", {"bytes": len(adr_markdown.encode("utf-8"))})
        stages["adr"] = {"validation": adr_validation, "classification": adr_classification,
                         "graph": adr_graph, "markdown": adr_markdown}
        current = ("example-runbook", "validate_runbook")
        runbook = _demo_runbook()
        runbook_validation = validate_runbook(runbook)
        _trace(trace, "example-runbook", "validate_runbook",
               {"ok": runbook_validation["ok"], "warnings": runbook_validation["warning_count"]})
        current = ("example-runbook", "readiness_report")
        readiness = readiness_report(runbook)
        _trace(trace, "example-runbook", "readiness_report",
               {"score": readiness["score"], "grade": readiness["grade"], "ready": readiness["ready"]})
        current = ("example-runbook", "build_checklist")
        checklist = build_checklist(runbook)
        _trace(trace, "example-runbook", "build_checklist",
               {"total": checklist["total"], "destructive_steps": checklist["destructive_steps"]})
        current = ("example-runbook", "render_runbook")
        runbook_markdown = render_runbook(runbook)
        _trace(trace, "example-runbook", "render_runbook",
               {"bytes": len(runbook_markdown.encode("utf-8"))})
        stages["runbook"] = {"validation": runbook_validation, "readiness": readiness,
                             "checklist": checklist, "markdown": runbook_markdown}
    except ContractViolation as exc:
        diagnostic = Diagnostic("error", exc.code, exc.detail, current[0], exc.field)
        trace.append({"step": len(trace) + 1, "module": current[0], "capability": current[1],
                      "outcome": "error", "detail": {"code": exc.code, "field": exc.field}})
        return {"status": "error", "result": {"stages": stages, "healthy": False}, "trace": trace,
                "diagnostics": [diagnostic], "errors": [diagnostic.format()]}
    healthy = bool(orphans["ok"] and ownership["ok"] and staleness["ok"] and drift["ok"]
                   and adr_validation["ok"] and adr_graph["ok"]
                   and runbook_validation["ok"] and readiness["ready"])
    stages["healthy"] = healthy
    return {"status": "ok", "result": stages, "trace": trace, "diagnostics": [], "errors": []}


def _payload_error(result: dict[str, Any], detail: str) -> dict[str, Any]:
    result["status"] = "error"
    result["reason"] = "invalid payload"
    result["errors"] = list(result["errors"]) + [f"INVALID_PAYLOAD: {detail}"]
    return result


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors, "warnings": warnings,
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        return _payload_error(result, "payload must be an object")
    options = dict(payload or {})
    unknown = sorted(set(options) - {"today", "max_age_days"})
    if unknown:
        return _payload_error(result, f"unknown keys {', '.join(unknown)}")
    today = options.get("today", DEFAULT_TODAY)
    if not isinstance(today, str) or _DATE_RE.match(today) is None:
        return _payload_error(result, "today must use YYYY-MM-DD")
    try:
        dt.date.fromisoformat(today)
    except ValueError:
        return _payload_error(result, "today is not a real calendar date")
    max_age = options.get("max_age_days", DEFAULT_MAX_AGE_DAYS)
    if isinstance(max_age, bool) or not isinstance(max_age, int) or not 1 <= max_age <= 3650:
        return _payload_error(result, "max_age_days must be an integer between 1 and 3650")
    outcome = demo_scenario(today, max_age)
    result["result"] = outcome["result"]
    result["trace"] = outcome["trace"]
    if outcome["status"] != "ok":
        result["status"] = "error"
        result["reason"] = "lifecycle scenario failed"
        result["diagnostics"] = list(result["diagnostics"]) + [item.to_dict() for item in outcome["diagnostics"]]
        result["errors"] = errors + list(outcome["errors"])
    return result
```

## Tests

### Input

```yaml
mode: demo
today: "2025-12-01"
max_age_days: 180
```

### Expected

```yaml
status: ok
module_count: 5
healthy: true
trace_steps: 19
```

```python
def _expect_contract_error(action, code):
    try:
        action()
    except ContractViolation as exc:
        assert exc.code == code, (exc.code, code)
        assert exc.field
        return exc
    raise AssertionError(f"expected ContractViolation with code {code}")


def test_composition_is_valid_and_ordered():
    report = validate_composition()
    assert report.ok and report.status == "ok" and report.diagnostics == ()
    assert report.modules == MODULES
    assert report.order == ("example-docs-index", "example-documentation", "example-changelog",
                            "example-adr", "example-runbook")
    assert report.edges == EDGES and len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert len(CAPABILITIES) == len(MODULE_CAPABILITIES) + len(SYSTEM_CAPABILITIES)


def test_registry_validation_covers_invalid_metadata():
    duplicate = MODULE_SPECS + (MODULE_SPECS[0],)
    assert "DUPLICATE_MODULE_ID" in {item.code for item in validate_registry(duplicate)}
    conflict = MODULE_SPECS + (ModuleSpec(
        "example-extra", "Extra", "documentation", "x", ("index_documents",), ("i",), ("o",),
        requires=("example-docs-index",), guarantees=("g",)),)
    assert "CAPABILITY_CONFLICT" in {item.code for item in validate_registry(conflict)}
    local = (ModuleSpec("example-dup", "Dup", "documentation", "x", ("cap", "cap"),
                        ("i",), ("o",), guarantees=("g",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {item.code for item in validate_registry(local)}
    empty = (ModuleSpec("", "", "", "", (), (), (), version="bad"),)
    assert "EMPTY_MODULE_ID" in {item.code for item in validate_registry(empty)}
    bare = (ModuleSpec("bare", "Bare", "documentation", "x", (" ",), (), (), requires=("bare",),
                       guarantees=(), version="bad"),)
    codes = {item.code for item in validate_registry(bare)}
    assert {"EMPTY_CAPABILITY", "EMPTY_INPUTS", "EMPTY_OUTPUTS", "MISSING_GUARANTEES",
            "INVALID_MODULE_VERSION", "SELF_REQUIREMENT"} <= codes
    broken = (ModuleSpec("broken", "Broken", "documentation", "x", ("broken_cap",), ("i",), ("o",),
                         requires=("missing", "missing"), guarantees=("g",)),)
    codes = {item.code for item in validate_registry(broken)}
    assert {"UNKNOWN_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= codes
    assert validate_registry(())[0].code == "EMPTY_REGISTRY"


def test_edge_validation_and_cycle_detection():
    edge_codes = {item.code for item in validate_edges(
        (("example-docs-index", "missing"), ("example-adr", "example-adr"),
         ("example-docs-index", "example-documentation"),
         ("example-docs-index", "example-documentation")), MODULES)}
    assert {"DANGLING_EDGE_TARGET", "SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    assert "DANGLING_EDGE_SOURCE" in {item.code for item in validate_edges((("ghost", "example-adr"),), MODULES)}
    first = ModuleSpec("a", "A", "documentation", "x", ("a1",), ("i",), ("o",),
                       requires=("b",), guarantees=("g",))
    second = ModuleSpec("b", "B", "documentation", "x", ("b1",), ("i",), ("o",),
                        requires=("a",), guarantees=("g",))
    order, diagnostics = topological_order((first, second))
    assert order == ()
    assert sum(1 for item in diagnostics if item.code == "MODULE_CYCLE") == 1
    assert sum(1 for item in diagnostics if item.code == "UNORDERED_MODULE") == 2
    report = validate_composition((first, second), ())
    assert not report.ok and any(item.code == "MODULE_CYCLE" for item in report.diagnostics)
    edge_cycle = validate_composition(modules=(
        ModuleSpec("x", "X", "documentation", "c", ("x1",), ("i",), ("o",), guarantees=("g",)),
        ModuleSpec("y", "Y", "documentation", "c", ("y1",), ("i",), ("o",), guarantees=("g",)),
    ), edges=(("x", "y"), ("y", "x")))
    assert not edge_cycle.ok and any(item.code == "MODULE_CYCLE" for item in edge_cycle.diagnostics)


def test_topological_order_is_deterministic_for_diamonds():
    specs = (
        ModuleSpec("root", "Root", "documentation", "c", ("r1",), ("i",), ("o",), guarantees=("g",)),
        ModuleSpec("zeta", "Zeta", "documentation", "c", ("z1",), ("i",), ("o",), requires=("root",), guarantees=("g",)),
        ModuleSpec("alpha", "Alpha", "documentation", "c", ("a1",), ("i",), ("o",), requires=("root",), guarantees=("g",)),
        ModuleSpec("sink", "Sink", "documentation", "c", ("s1",), ("i",), ("o",), requires=("zeta", "alpha"), guarantees=("g",)),
    )
    assert topological_order(specs) == (("root", "alpha", "zeta", "sink"), [])


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["errors"] == [] and validated["warnings"] == [] and validated["diagnostics"] == []
    assert validated["modules"] == list(MODULES) and validated["order"] == list(MODULES)
    assert validated["inventory"]["count"] == 5
    assert validated["dependencies"] == {
        "example-docs-index": [], "example-documentation": ["example-docs-index"],
        "example-changelog": ["example-documentation"], "example-adr": ["example-changelog"],
        "example-runbook": ["example-adr"]}
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [item["id"] for item in inv["inventory"]["modules"]] == list(MODULES)
    assert inv["inventory"]["capabilities"]["index_endpoints"] == ["example-documentation"]
    assert inv["inventory"]["capabilities"]["render_changelog"] == ["example-changelog"]
    assert inv["inventory"]["capabilities"]["index_documents"] == ["example-docs-index"]
    assert inv["inventory"]["capabilities"]["readiness_report"] == ["example-runbook"]
    assert inv["inventory"]["capabilities"]["link_decisions"] == ["example-adr"]
    assert all(item["guarantees"] for item in inv["inventory"]["modules"])


def test_demo_lifecycle_runs_all_modules_and_is_deterministic():
    result = run_system("demo")
    assert result["status"] == "ok" and result["mode"] == "demo"
    assert result["errors"] == [] and result["warnings"] == []
    assert len(result["modules"]) == 5 and result["result"]["healthy"] is True
    trace = result["trace"]
    assert len(trace) == 19 and [step["step"] for step in trace] == list(range(1, 20))
    assert {step["module"] for step in trace} == set(MODULES)
    assert [step["module"] for step in trace[:4]] == ["example-docs-index"] * 4
    assert [step["module"] for step in trace[4:7]] == ["example-documentation"] * 3
    assert trace[0]["capability"] == "index_documents" and trace[-1]["capability"] == "render_runbook"
    assert all(step["outcome"] == "ok" for step in trace)
    documents = result["result"]["documents"]
    assert documents["index"]["count"] == 5 and documents["orphans"]["ok"] is True
    assert documents["ownership"]["coverage_percent"] == 100
    assert documents["staleness"]["stale_count"] == 0
    assert result["result"]["api"]["drift"]["ok"] is True
    assert result["result"]["changelog"]["release"]["actual_bump"] == "major"
    assert result["result"]["changelog"]["markdown"].startswith("# Changelog")
    assert result["result"]["adr"]["graph"]["ok"] is True
    assert result["result"]["adr"]["classification"]["phase"] == "active"
    assert result["result"]["runbook"]["readiness"]["score"] == 100
    assert result["result"]["runbook"]["readiness"]["ready"] is True
    assert result["result"]["runbook"]["checklist"]["total"] == 7
    assert run_system("demo") == result
    assert run_system("demo", {"today": "2025-12-01", "max_age_days": 180}) == result


def test_demo_payload_clock_threshold_and_errors():
    stale = run_system("demo", {"today": "2026-06-01", "max_age_days": 180})
    assert stale["status"] == "ok" and stale["result"]["healthy"] is False
    assert stale["result"]["documents"]["staleness"]["stale_count"] == 5
    assert stale["result"]["documents"]["staleness"]["stale"][0]["id"] == "runbook-db"
    for bad in ("deploy", "", "Demo"):
        try:
            run_system(bad)
        except SystemError as exc:
            assert "unknown mode" in str(exc)
        else:
            raise AssertionError("unknown mode must be rejected")
    assert "INVALID_PAYLOAD" in run_system("demo", "not-an-object")["errors"][0]
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and "unknown keys nope" in unknown["errors"][0]
    for bad_today in ("2025-02-30", "01/12/2025", 20251201, None):
        out = run_system("demo", {"today": bad_today})
        assert out["status"] == "error" and "INVALID_PAYLOAD" in out["errors"][0]
    for bad_threshold in (0, -1, 3651, True, "180", 1.5):
        out = run_system("demo", {"max_age_days": bad_threshold})
        assert out["status"] == "error" and "max_age_days" in out["errors"][0]


def test_docs_index_handlers_and_failures():
    docs = _demo_documents()
    index = index_documents(docs)
    assert index["ids"] == sorted(index["ids"]) and docs == _demo_documents()
    report = find_orphans(docs)
    assert report["ok"] is True and report["orphans"] == [] and report["broken_links"] == []
    unrooted = _demo_documents()
    unrooted[0]["links"], unrooted[4]["links"] = [], []
    assert find_orphans(unrooted, roots=["docs-home"])["broken_links"] == []
    _expect_contract_error(lambda: index_documents([]), "DOC_EMPTY_INDEX")
    _expect_contract_error(lambda: index_documents(docs + [dict(docs[0], path="docs/other.md")]),
                           "DOC_DUPLICATE_ID")
    _expect_contract_error(lambda: index_documents(docs + [dict(docs[0], id="other", path="docs/readme.md")]),
                           "DOC_DUPLICATE_PATH")
    _expect_contract_error(lambda: index_documents(docs + [dict(docs[0], id="other", path="../escape.md")]),
                           "DOC_INVALID_PATH")
    _expect_contract_error(lambda: find_orphans(docs, roots=["missing"]), "DOC_ROOT_UNKNOWN")
    _expect_contract_error(lambda: staleness_report(docs, today="2025-02-30"), "DOC_INVALID_CLOCK")
    _expect_contract_error(lambda: staleness_report(docs, today="2025-12-01", max_age_days=0),
                           "DOC_INVALID_THRESHOLD")
    _expect_contract_error(lambda: staleness_report(docs, today="2025-01-01"), "DOC_REVIEW_IN_FUTURE")


def test_api_handlers_and_drift_override():
    index = index_endpoints("2.0.0")
    assert index == sorted(index) and "GET /v2/orders/{id}" in index
    assert index_endpoints("1.0.0") == ["GET /v1/orders", "GET /v1/users", "GET /v1/users/{id}"]
    delta = compare_versions("1.0.0", "2.0.0")
    assert delta["added"] == ["GET /v2/orders", "GET /v2/orders/{id}"]
    assert delta["changed"] == ["GET /v1/users/{id}"]
    assert compare_versions("2.0.0", "2.0.0") == {"added": [], "removed": [], "changed": []}
    _expect_contract_error(lambda: index_endpoints("9.9.9"), "API_UNKNOWN_VERSION")
    _expect_contract_error(lambda: endpoint_key("get", "/v1/users"), "API_INVALID_ENDPOINT")
    assert report_drift()["ok"] is True
    moved = dict(API_CODE)
    moved["GET /v2/orders"] = "def list_orders_v2(tenant, cursor=None, limit=25):\n    return store.page(tenant, cursor, limit)\n"
    drift = report_drift(code=moved)
    assert drift["ok"] is False
    assert drift["stale"] == [{"endpoint": "GET /v2/orders", "owner": "orders", "reason": "handler changed"}]
    extra = dict(API_CODE, **{"DELETE /v1/users/{id}": "def delete_user():\n    return None\n"})
    assert report_drift(code=extra)["undocumented"] == [{"endpoint": "DELETE /v1/users/{id}", "owner": "unassigned"}]


def test_changelog_handlers_and_failures():
    entry = record_change({"kind": " Security ", "summary": " Rotate  keys ", "scope": "auth", "issue": "#42"})
    assert entry["kind"] == "security" and entry["impact"] == "patch" and entry["compatible"] is True
    assert entry["id"].startswith("chg-") and len(entry["id"]) == 16
    assert classify_change({"kind": "removed"})["impact"] == "major"
    assert classify_change({"kind": "added", "breaking": True})["impact"] == "major"
    release = group_release("1.2.0", [{"kind": "added", "summary": "Add export", "scope": "api"}],
                            "2025-03-04", previous_version="1.1.0")
    assert release["required_bump"] == "minor" and release["actual_bump"] == "minor"
    _expect_contract_error(lambda: group_release(
        "1.0.1", [{"kind": "removed", "summary": "Drop tokens"}], previous_version="1.0.0"),
        "CHANGELOG_VERSION_BUMP_INSUFFICIENT")
    _expect_contract_error(lambda: group_release("1.0.0", [
        {"kind": "added", "summary": "One"}, {"kind": "added", "summary": "one"}]), "CHANGELOG_DUPLICATE")
    _expect_contract_error(lambda: group_release("1.0.0", [
        {"kind": "added", "summary": "Widget"}, {"kind": "removed", "summary": "widget"}]), "CHANGELOG_CONFLICT")
    _expect_contract_error(lambda: record_change({"kind": "added", "summary": "x", "breaking": "yes"}),
                           "CHANGELOG_INVALID_BREAKING")
    releases = [
        {"version": "1.1.0", "changes": [{"kind": "fixed", "summary": "Correct rounding"}]},
        {"version": "2.0.0", "date": "2025-04-10",
         "changes": [{"kind": "removed", "summary": "Drop tokens", "breaking": True}]}]
    rendered = render_changelog(releases)
    assert rendered == render_changelog(releases)
    assert rendered.index("## [2.0.0]") < rendered.index("## [1.1.0]")
    assert "### Removed\n\n- Drop tokens **(BREAKING)**" in rendered


def test_adr_handlers_and_failures():
    decisions = _demo_decisions()
    assert validate_adr(decisions[1])["ok"] is True
    assert classify_status("accepted")["allowed_transitions"] == ["deprecated", "superseded"]
    assert classify_status("superseded")["requires_successor"] is True
    graph = link_decisions(decisions)
    assert graph["ok"] is True and graph["diagnostics"] == []
    assert graph["links"] == [
        {"from": "ADR-0001", "to": "ADR-0004", "kind": "superseded_by"},
        {"from": "ADR-0004", "to": "ADR-0001", "kind": "supersedes"}]
    rendered = render_adr(decisions[1])
    assert rendered == render_adr(decisions[1])
    assert rendered.startswith("# ADR-0004: Version the public API with media types\n")
    invalid_id = validate_adr({"id": "ADR-7"})
    assert invalid_id["ok"] is False
    assert any(item["code"] == "ADR_INVALID_ID" for item in invalid_id["diagnostics"])
    _expect_contract_error(lambda: classify_status({}), "ADR_MISSING_FIELD")
    missing = _demo_decisions()
    missing[0] = dict(missing[0], superseded_by="ADR-0099")
    graph = link_decisions(missing)
    assert graph["ok"] is False and any(item["code"] == "ADR_MISSING_SUCCESSOR" for item in graph["diagnostics"])
    cycle_a = dict(decisions[0], id="ADR-0010", status="superseded",
                   supersedes=["ADR-0020"], superseded_by="ADR-0020")
    cycle_b = dict(decisions[0], id="ADR-0020", status="superseded",
                   supersedes=["ADR-0010"], superseded_by="ADR-0010")
    graph = link_decisions([cycle_a, cycle_b])
    cycles = [item for item in graph["diagnostics"] if item["code"] == "ADR_SUPERSESSION_CYCLE"]
    assert graph["ok"] is False and cycles
    assert cycles[0]["context"]["cycle"] == ["ADR-0010", "ADR-0020", "ADR-0010"]
    _expect_contract_error(lambda: link_decisions([decisions[1], decisions[1]]), "ADR_DUPLICATE_ID")
    _expect_contract_error(lambda: render_adr(dict(decisions[1], status="maybe")), "ADR_INVALID_STATUS")


def test_runbook_handlers_and_failures():
    runbook = _demo_runbook()
    report = validate_runbook(runbook)
    assert report["ok"] is True and report["warning_count"] == 0
    readiness = readiness_report(runbook)
    assert readiness["score"] == 100 and readiness["grade"] == "A" and readiness["ready"] is True
    checklist = build_checklist(runbook)
    assert checklist["total"] == 7 and checklist["destructive_steps"] == 1
    assert [item["phase"] for item in checklist["items"]] == [
        "prepare", "prepare", "execute", "execute", "rollback", "escalate", "escalate"]
    rendered = render_runbook(runbook)
    assert rendered == render_runbook(runbook) and rendered.startswith("# Runbook: Database Failover\n")
    partial = dict(runbook, prerequisites=[])
    partial["steps"] = [dict(step) for step in runbook["steps"]]
    del partial["steps"][0]["command"]
    partial["rollback"] = [dict(step) for step in runbook["rollback"]]
    del partial["rollback"][0]["command"]
    partial_report = readiness_report(partial)
    assert partial_report["ready"] is False and partial_report["score"] == 65
    assert partial_report["grade"] == "D"
    assert partial_report["warnings"][0]["code"] == "RUNBOOK_NO_PREREQUISITES"
    broken = dict(runbook, severity="urgent", steps=[])
    assert validate_runbook(broken)["ok"] is False
    blockers = readiness_report(broken)
    assert blockers["score"] == 0 and blockers["grade"] == "F"
    assert {item["code"] for item in blockers["blockers"]} == {
        "RUNBOOK_INVALID_SEVERITY", "RUNBOOK_EMPTY_LIST"}
    _expect_contract_error(lambda: build_checklist(None), "RUNBOOK_INVALID_MODEL")
    _expect_contract_error(lambda: render_runbook({"id": "Bad ID"}), "RUNBOOK_INVALID_ID")
```

## Examples

```python
validated = run_system("validate")
print("validate:", validated["status"], len(validated["modules"]), validated["order"])
inventory_report = run_system("inventory")["inventory"]
print("inventory:", inventory_report["count"], len(inventory_report["capabilities"]))
demo = run_system("demo", {"today": "2025-12-01", "max_age_days": 180})
print("demo:", demo["status"], demo["result"]["healthy"], len(demo["trace"]))
print("runbook readiness:", demo["result"]["runbook"]["readiness"]["score"])
print("api drift ok:", demo["result"]["api"]["drift"]["ok"])
print("changelog lines:", len(demo["result"]["changelog"]["markdown"].splitlines()))
```

## Conformance

- The system composes exactly five documentation modules and declares every dependency in
  frontmatter at `>=2.0.0`.
- Registry ids, names, capabilities, and edge order match the five module files under `modules/`.
- Duplicate ids, duplicate local capabilities, ownership conflicts, empty metadata, invalid
  versions, unknown or self requirements, dangling/self/duplicate edges, and cycles are diagnosed.
- Topological order is deterministic and lexicographic: `docs-index -> documentation -> changelog -> adr -> runbook`.
- `run_system` supports `validate`, `inventory`, and `demo`; unknown modes raise `SystemError` and
  malformed payloads return structured `INVALID_PAYLOAD` errors.
- Demo mode runs 19 lifecycle steps across all five modules using embedded reference handlers and
  returns deterministic trace, results, diagnostics, and errors.
- All modes use only the Python standard library, perform no network or filesystem side effects,
  read no ambient clock beyond the injected date, and never mutate caller-owned inputs.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Empty module registry | `EMPTY_REGISTRY` | Register at least one module |
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per module |
| Duplicate local capability | `DUPLICATE_LOCAL_CAPABILITY` | Remove the repeated capability |
| Empty metadata or guarantees | `EMPTY_*` / `MISSING_GUARANTEES` | Declare name, type, contract, inputs, outputs, guarantees |
| Invalid module version | `INVALID_MODULE_VERSION` | Use stable `MAJOR.MINOR.PATCH` |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference a declared sibling module |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Fix or remove the edge |
| Composition cycle | `MODULE_CYCLE` / `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Unknown mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid demo payload | `INVALID_PAYLOAD` | Pass an object with optional valid `today` and `max_age_days` |
| Reference handler failure | Module-prefixed codes (`DOC_*`, `API_*`, `CHANGELOG_*`, `ADR_*`, `RUNBOOK_*`) | Fix the stage input or contract violation |

## Quick Reference

- `MODULE_SPECS`: registry metadata with contracts, capabilities, inputs, outputs, guarantees, requirements.
- `MODULES`, `EDGES`, `CAPABILITIES`: ids, directed edges, and the sorted capability union.
- `validate_registry`, `validate_edges`, `topological_order`: graph diagnostics.
- `validate_composition`: full registry and graph validation report.
- `inventory`: structured contract metadata and capability ownership report.
- `demo_scenario`: deterministic lifecycle run across all five modules.
- `run_system`: run the validate, inventory, or demo mode.
- Embedded reference handlers mirror the capability names listed in the inventory.

## Related Modules

- [Documentation Index and Ownership Register](./modules/docs-index.mam)
- [Versioned API Reference](./modules/documentation.mam)
- [Release Changelog Documentation](./modules/changelog.mam)
- [Architecture Decision Record Documentation](./modules/adr.mam)
- [Operational Runbook Documentation](./modules/runbook.mam)

## References

- [documentation README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
