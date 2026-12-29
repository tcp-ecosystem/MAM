---
# MAM Metadata
id: examples-scenarios
name: Scenarios System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes ten scenario modules into one deterministic, validated lifecycle with
  shared-capability ownership, graph diagnostics, inventory reporting, and an
  offline end-to-end demo spanning authentication, memory, prompts, retrieval,
  planning, data pipelines, security, workflows, and bug-hunter assessment.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - scenarios

dependencies:
  - name: authentication
    version: ">=2.0.0"
  - name: bug-hunter
    version: ">=2.0.0"
  - name: data-pipeline
    version: ">=2.0.0"
  - name: hello
    version: ">=2.0.0"
  - name: memory-system
    version: ">=2.0.0"
  - name: task-planner
    version: ">=2.0.0"
  - name: prompt-engine
    version: ">=2.0.0"
  - name: rag-module
    version: ">=2.0.0"
  - name: security-scanner
    version: ">=2.0.0"
  - name: data-workflow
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

# Scenarios System

## Purpose

The Scenarios System is the composition root for the `scenarios` example project. It wires ten
modules into one deterministic lifecycle: a greeting sets operator context, authentication issues
signed credentials, memory stores session context, the prompt engine renders a brief, RAG
retrieves supporting knowledge, the task planner orders the work, the data pipeline prepares
records, the security scanner guards text and traffic, the workflow engine executes release steps,
and the bug-hunter runs an authorized offline assessment.

The system validates its registry and graph before doing any work: ids, descriptor fields, local
capability duplicates, requirement references, edge integrity, and cycles. Shared capabilities
(`plan`, `validate`, and `run`) are legitimate here and are reported through deterministic sorted
owner lists rather than rejected. `run_system(...)` exposes `validate`, `inventory`, and `demo`
modes with structured diagnostics, errors, results, and an ordered trace. All handlers are
embedded stdlib-only reference implementations that are deterministic, offline, and side-effect
free.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `operator`, `subject`, `target`, `goal`, `client_id`, `authorized` |
| operator | string | No | Operator name greeted by `hello`; defaults to `Ada` |
| subject | string | No | Token subject for authentication; defaults to `user-42` |
| target | string | No | Authorized assessment hostname; defaults to `scenario.example` |
| goal | string | No | Planning and prompt topic; defaults to `Release the scenario knowledge base safely` |
| client_id | string | No | Security rate-limit client; defaults to `scenario-client` |
| authorized | boolean | No | Explicit authorization for bug-hunter; defaults to `true` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, or `error`, `refused`, or `failed` for invalid or blocked steps |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting composition order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared prerequisites for each module |
| diagnostics | list | Structured validation and runtime diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Module contracts, capability ownership, shared owners, and ordering |
| result | object | Per-module structured outcomes produced in demo mode |
| trace | list | Ordered capability invocations recorded in demo mode |
| payload | object | Demo options accepted by the run |

## Modules

| Module ID | Name | Type | Contract | Capabilities |
|-----------|------|------|----------|--------------|
| `hello` | Hello | module | Validated deterministic greeting with injected timestamps | `greet` |
| `authentication` | Authentication Module | module | HMAC-SHA256 tokens and PBKDF2 password hashing | `generate_token`, `validate_token`, `refresh_access_token`, `hash_password`, `verify_password` |
| `memory-system` | Memory Module | module | Namespaced in-memory store with TTL expiry and cosine search | `store`, `retrieve`, `search`, `delete`, `list_keys` |
| `prompt-engine` | Prompt Module | module | Validated templates with interpolation, examples, and scaffolds | `register`, `render`, `interpolate`, `list_templates` |
| `rag-module` | RAG Module | module | TF-IDF retrieval over overlapping chunks with stable ranking | `index`, `query`, `chunk`, `clear` |
| `task-planner` | Planner Module | module | Task DAG planner with critical path and depth limits | `add_task`, `validate`, `topological_sort`, `critical_path`, `plan` |
| `data-pipeline` | Data Pipeline Module | module | In-memory ETL with transforms, schema checks, and dead letters | `extract`, `apply_transforms`, `validate_schema`, `run`, `register_transform` |
| `security-scanner` | Security Module | module | Secret scanning, sanitization, policy checks, and rate limits | `scan_secrets`, `sanitize`, `check_policy`, `rate_limit` |
| `data-workflow` | Workflow Module | workflow | Workflow DAG engine with handlers, conditions, and retries | `define`, `validate`, `run`, `register_handler` |
| `bug-hunter` | BugHunter System | system | Authorized offline assessment, analysis, and report rendering | `plan`, `recon`, `analyze`, `report` |

## Capabilities

### compose

Assemble the ten module descriptors with contracts, guarantees, inputs, outputs, requirements,
module types, versions, and composition edges in the documented scenario pipeline order.

### inventory

Report module count, deterministic order, descriptor metadata, capability ownership with sorted
owner lists, shared capability owners, dependencies, and edges.

### orchestrate

Validate the registry and graph, then run a deterministic lifecycle across all ten modules using
embedded reference handlers, recording per-module results, diagnostics, errors, and a trace.

### validate

Check ids, descriptor fields, local capability duplicates, requirement references, edge integrity,
and cycles without executing scenario steps. Shared capabilities are accepted and reported.

## Shared Capability Ownership

Three capabilities are intentionally owned by more than one module. Owner lists are always sorted
lexicographically so validation and inventory output stay deterministic:

| Capability | Owners | Reason |
|------------|--------|--------|
| `plan` | `bug-hunter`, `task-planner` | Assessment planning and task planning are distinct operations |
| `validate` | `data-workflow`, `task-planner` | Task graph validation and workflow validation are independent contracts |
| `run` | `data-pipeline`, `data-workflow` | Pipeline execution and workflow execution are separate engines |

## Rules

- Every module id must be unique, stable, and non-empty.
- Every module must declare a name, type, contract, guarantees, inputs, outputs, and capabilities.
- Local capability duplicates are errors; shared capabilities across modules are allowed and
  reported with sorted owner lists.
- Requirements and edges must reference declared module ids, never unknown ids or themselves.
- Edges must not be duplicated or point from a module to itself.
- The combined composition graph of requirements and edges must be acyclic.
- Topological order is deterministic, breaking ready-node ties lexicographically.
- Demo steps run in pipeline order and stop with structured errors, diagnostics, and a trace.
- Invalid modes raise `SystemError`; invalid payloads return structured errors.
- Every mode is deterministic, offline, stdlib-only, and free of network or filesystem writes.

## Workflow

```mermaid
flowchart LR
    Hello[hello] --> Auth[authentication]
    Auth --> Memory[memory-system]
    Memory --> Prompt[prompt-engine]
    Prompt --> RAG[rag-module]
    RAG --> Planner[task-planner]
    Planner --> Pipeline[data-pipeline]
    Pipeline --> Security[security-scanner]
    Security --> Workflow[data-workflow]
    Workflow --> Hunter[bug-hunter]
    Hunter --> Report[Structured result and trace]
```

## Python

```python
"""Deterministic offline composition root for the ten scenario modules."""
from __future__ import annotations

import base64
from collections import Counter, deque
from collections.abc import Callable, Mapping, Sequence
import copy
import csv
from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import heapq
import hmac
import io
import json
import math
import re
from typing import Any
import unicodedata

SYSTEM_ID = "examples-scenarios"
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
FIXED_NOW = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
FIXED_NOW_ISO = "2026-01-01T12:00:00+00:00"
DEFAULT_OPTIONS: dict[str, Any] = {
    "operator": "Ada", "subject": "user-42", "target": "scenario.example",
    "goal": "Release the scenario knowledge base safely",
    "client_id": "scenario-client", "authorized": True,
}
ALLOWED_OPTION_KEYS = frozenset(DEFAULT_OPTIONS)


class SystemError(ValueError):
    """Raised when system input, configuration, or a mode violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""

    severity: str
    code: str
    message: str
    source: str = SYSTEM_ID

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ScenarioModuleSpec:
    """Static contract, prerequisite metadata, and wiring for one scenario module."""

    id: str
    name: str
    module_type: str
    contract: str
    guarantees: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


COMPONENTS: tuple[ScenarioModuleSpec, ...] = (
    ScenarioModuleSpec(
        "hello", "Hello", "module", "Validated deterministic greeting with injected timestamps",
        ("Names and styles are validated before rendering",
         "Invalid input returns structured diagnostics instead of exceptions"),
        ("greet",), ("name", "style", "template", "now"),
        ("ok", "greeting", "timestamp", "name", "style", "template_used", "diagnostics")),
    ScenarioModuleSpec(
        "authentication", "Authentication Module", "module",
        "Offline HMAC-SHA256 tokens and PBKDF2 password hashing with injected clock",
        ("Tokens use constant-time HMAC comparison",
         "Reserved and non-JSON claims are rejected before issuance",
         "Passwords use salted PBKDF2-HMAC-SHA256 hashes"),
        ("generate_token", "validate_token", "refresh_access_token",
         "hash_password", "verify_password"),
        ("subject", "claims", "token", "expected_type", "password"),
        ("access_token", "refresh_token", "claims", "valid", "encoded_hash", "verified"),
        requires=("hello",)),
    ScenarioModuleSpec(
        "memory-system", "Memory Module", "module",
        "Namespaced in-memory store with TTL expiry, defensive copies, and cosine search",
        ("Stored values and records are defensively copied",
         "Expired entries are purged lazily using the injected clock"),
        ("store", "retrieve", "search", "delete", "list_keys"),
        ("key", "value", "namespace", "ttl", "query", "top_k"),
        ("stored", "value", "results", "deleted", "keys"), requires=("authentication",)),
    ScenarioModuleSpec(
        "prompt-engine", "Prompt Module", "module",
        "Validated prompt registry with interpolation, few-shot examples, and reasoning scaffolds",
        ("Templates are validated and copied when registered",
         "Interpolation is single-pass with scalar-only values"),
        ("register", "render", "interpolate", "list_templates"),
        ("template", "template_id", "variables", "examples", "chain_of_thought"),
        ("rendered", "token_estimate", "templates", "text"), requires=("memory-system",)),
    ScenarioModuleSpec(
        "rag-module", "RAG Module", "module",
        "In-memory TF-IDF retrieval over overlapping token chunks with deterministic ranking",
        ("Chunking validates size and overlap bounds",
         "Queries return only positive-similarity chunks in stable order"),
        ("index", "query", "chunk", "clear"),
        ("documents", "chunk_size", "overlap", "query_text", "top_k"),
        ("chunks", "results", "stats"), requires=("prompt-engine",)),
    ScenarioModuleSpec(
        "task-planner", "Planner Module", "module",
        "Task DAG planner with cycle detection, weighted critical path, and depth limits",
        ("Task ids, descriptions, priorities, and efforts are validated",
         "Cycles and missing dependencies are reported without mutation"),
        ("add_task", "validate", "topological_sort", "critical_path", "plan"),
        ("task_id", "description", "dependencies", "priority", "effort", "goal"),
        ("task", "errors", "order", "critical_path", "plan"), requires=("rag-module",)),
    ScenarioModuleSpec(
        "data-pipeline", "Data Pipeline Module", "module",
        "In-memory ETL with extraction, ordered transforms, schema checks, and dead letters",
        ("Extraction supports list, JSON, CSV, and text sources",
         "Schema violations are reported per record and field"),
        ("extract", "apply_transforms", "validate_schema", "run", "register_transform"),
        ("source_type", "source_data", "records", "transform_names", "schema"),
        ("records", "dead_letter", "valid", "errors", "summary"), requires=("task-planner",)),
    ScenarioModuleSpec(
        "security-scanner", "Security Module", "module",
        "Offline guardrails for secret scanning, sanitization, policy checks, and rate limits",
        ("Secret findings are redacted and never echo full credentials",
         "Rate limits use an injected clock and deterministic retry hints"),
        ("scan_secrets", "sanitize", "check_policy", "rate_limit"),
        ("text", "policy", "client_id", "window_sec", "max_requests"),
        ("findings", "sanitized", "violations", "allowed", "retry_after_sec"),
        requires=("data-pipeline",)),
    ScenarioModuleSpec(
        "data-workflow", "Workflow Module", "workflow",
        "Workflow DAG engine with registered handlers, conditions, retries, and recovery",
        ("Definitions enforce unique steps and registered handlers",
         "Execution order is stable and conditions skip dependents"),
        ("define", "validate", "run", "register_handler"),
        ("workflow_id", "steps", "handler_name", "handler_fn", "input_data"),
        ("status", "results", "output", "errors", "summary"), requires=("security-scanner",)),
    ScenarioModuleSpec(
        "bug-hunter", "BugHunter System", "system",
        "Authorized offline assessment from plan and recon through analysis and report",
        ("Assessment requires explicit authorization and scoped hosts",
         "Reports render deterministically from validated findings"),
        ("plan", "recon", "analyze", "report"),
        ("target", "authorized", "scope", "observations", "assets", "findings"),
        ("plan", "assets", "findings", "summary", "markdown"),
        requires=("data-workflow",)),
)

MODULES: list[str] = [component.id for component in COMPONENTS]
EDGES: list[tuple[str, str]] = [
    (component.requires[0], component.id) for component in COMPONENTS if component.requires
]
MODULE_CAPABILITIES: list[str] = sorted({
    capability for component in COMPONENTS for capability in component.capabilities
})
CAPABILITIES: list[str] = sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES))


@dataclass(frozen=True)
class CompositionReport:
    """Validated module composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules),
                "order": list(self.order), "capabilities": list(self.capabilities),
                "edges": [list(edge) for edge in self.edges],
                "dependencies": {key: list(value) for key, value in self.dependencies.items()},
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def capability_owners(modules: Sequence[ScenarioModuleSpec] = COMPONENTS
                      ) -> dict[str, tuple[str, ...]]:
    """Return capability owners with deterministic sorted owner lists."""
    owners: dict[str, set[str]] = {}
    for module in modules:
        if isinstance(module.id, str) and module.id.strip():
            for capability in module.capabilities:
                if isinstance(capability, str) and capability.strip():
                    owners.setdefault(capability, set()).add(module.id)
    return {name: tuple(sorted(names)) for name, names in sorted(owners.items())}


def shared_capabilities(modules: Sequence[ScenarioModuleSpec] = COMPONENTS
                        ) -> dict[str, tuple[str, ...]]:
    """Return only capabilities owned by more than one module, sorted by name."""
    return {name: owners for name, owners in capability_owners(modules).items() if len(owners) > 1}


def _blank(value: Any) -> bool:
    return not isinstance(value, str) or not value.strip()


def validate_registry(modules: Sequence[ScenarioModuleSpec] = COMPONENTS) -> list[Diagnostic]:
    """Validate ids, descriptor fields, local capabilities, and requirements."""
    diagnostics: list[Diagnostic] = []

    def add(code: str, message: str, source: str = SYSTEM_ID) -> None:
        diagnostics.append(Diagnostic("error", code, message, source))

    seen_ids: set[str] = set()
    for module in modules:
        if _blank(module.id):
            add("EMPTY_MODULE_ID", "module id must be a non-empty string")
            continue
        source = module.id
        if source in seen_ids:
            add("DUPLICATE_MODULE_ID", f"module id {source!r} is duplicated", source)
        seen_ids.add(source)
        for field_name, code in (("name", "EMPTY_MODULE_NAME"),
                                 ("module_type", "EMPTY_MODULE_TYPE"),
                                 ("contract", "EMPTY_CONTRACT")):
            if _blank(getattr(module, field_name)):
                add(code, f"module {source!r} has an empty {field_name}", source)
        for field_name, code in (("guarantees", "EMPTY_GUARANTEES"),
                                 ("capabilities", "EMPTY_CAPABILITIES"),
                                 ("inputs", "EMPTY_INPUTS"), ("outputs", "EMPTY_OUTPUTS")):
            values = getattr(module, field_name)
            if not values:
                add(code, f"module {source!r} must declare {field_name}", source)
            elif any(_blank(item) for item in values):
                add("EMPTY_CAPABILITY" if field_name == "capabilities" else "EMPTY_FIELD",
                    f"module {source!r} has a blank {field_name} entry", source)
        if len(set(module.capabilities)) != len(module.capabilities):
            add("DUPLICATE_LOCAL_CAPABILITY", f"module {source!r} repeats a capability", source)
    known = {module.id for module in modules if not _blank(module.id)}
    for module in modules:
        if _blank(module.id):
            continue
        done: set[str] = set()
        for requirement in module.requires:
            if requirement == module.id:
                add("SELF_REQUIREMENT", f"module {module.id!r} cannot require itself", module.id)
            elif requirement not in known:
                add("UNKNOWN_REQUIREMENT", f"module {module.id!r} requires unknown {requirement!r}",
                    module.id)
            if requirement in done:
                add("DUPLICATE_REQUIREMENT",
                    f"module {module.id!r} repeats requirement {requirement!r}", module.id)
            done.add(requirement)
    return diagnostics


def validate_edges(edges: Sequence[Any], known: Sequence[str] | set[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the known module ids."""
    diagnostics: list[Diagnostic] = []
    known_set, seen = set(known), set()
    for index, edge in enumerate(edges):
        if isinstance(edge, (str, bytes)) or not isinstance(edge, Sequence) or len(edge) != 2:
            diagnostics.append(Diagnostic("error", "MALFORMED_EDGE",
                                          f"edge at index {index} must be a source-target pair"))
            continue
        source, target = edge[0], edge[1]
        if _blank(source):
            diagnostics.append(Diagnostic("error", "EMPTY_EDGE_SOURCE", "empty edge source"))
        elif source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                          f"edge source {source!r} is unknown"))
        if _blank(target):
            diagnostics.append(Diagnostic("error", "EMPTY_EDGE_TARGET", "empty edge target"))
        elif target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                          f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                          f"edge {source!r} cannot point to itself"))
        if isinstance(source, str) and isinstance(target, str):
            if (source, target) in seen:
                diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE",
                                              f"edge {source!r} -> {target!r} is duplicated"))
            seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ScenarioModuleSpec],
               edges: Sequence[tuple[str, str]] | None = None) -> dict[str, set[str]]:
    nodes = list(dict.fromkeys(module.id for module in modules if not _blank(module.id)))
    known = set(nodes)
    adjacency: dict[str, set[str]] = {node: set() for node in nodes}
    for module in modules:
        if _blank(module.id):
            continue
        for requirement in module.requires:
            if requirement in known and requirement != module.id:
                adjacency[requirement].add(module.id)
    for source, target in edges or ():
        if source in known and target in known and source != target:
            adjacency[source].add(target)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []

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


def topological_order(modules: Sequence[ScenarioModuleSpec] = COMPONENTS,
                      edges: Sequence[tuple[str, str]] | None = EDGES
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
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
        for target in sorted(adjacency[node]):
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE",
                                      f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE",
                                          f"module {node!r} could not be ordered", node))
    return tuple(order), diagnostics


def validate_composition(modules: Sequence[ScenarioModuleSpec] = COMPONENTS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete module composition and combined composition graph."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [m.id for m in modules if not _blank(m.id)]))
    edge_list: list[tuple[str, str]] = []
    for edge in edges:
        if isinstance(edge, (str, bytes)) or not isinstance(edge, Sequence) or len(edge) != 2:
            continue
        if isinstance(edge[0], str) and isinstance(edge[1], str):
            edge_list.append((edge[0], edge[1]))
    order, order_diagnostics = topological_order(modules, edge_list)
    diagnostics.extend(order_diagnostics)
    capabilities = tuple(sorted({
        capability for module in modules for capability in module.capabilities
        if isinstance(capability, str) and capability.strip()
    } | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(
        status="error" if diagnostics else "ok",
        modules=tuple(module.id for module in modules),
        order=order,
        capabilities=capabilities,
        edges=tuple(edge_list),
        dependencies={module.id: tuple(module.requires) for module in modules
                      if not _blank(module.id)},
        diagnostics=tuple(diagnostics),
    )


def inventory(modules: Sequence[ScenarioModuleSpec] = COMPONENTS) -> dict[str, Any]:
    """Return a structured inventory of modules, capability ownership, and shared owners."""
    order, _ = topological_order(modules)
    owners = capability_owners(modules)
    shared = shared_capabilities(modules)
    return {
        "system": SYSTEM_ID, "count": len(modules), "order": list(order),
        "modules": [
            {"id": module.id, "name": module.name, "type": module.module_type,
             "contract": module.contract, "guarantees": list(module.guarantees),
             "capabilities": list(module.capabilities), "inputs": list(module.inputs),
             "outputs": list(module.outputs), "requires": list(module.requires),
             "version": module.version}
            for module in modules
        ],
        "capabilities": {name: list(names) for name, names in owners.items()},
        "capability_count": len(owners),
        "shared_capabilities": {name: list(names) for name, names in shared.items()},
        "system_capabilities": list(SYSTEM_CAPABILITIES),
        "dependencies": {module.id: list(module.requires) for module in modules},
        "edges": [[source, target] for source, target in EDGES],
    }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes | None:
    if not isinstance(segment, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", segment):
        return None
    try:
        return base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))
    except (ValueError, base64.binascii.Error):
        return None


def _json_bytes(value: Mapping[str, Any]) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=False, allow_nan=False).encode("utf-8")


_SALT_PATTERN = re.compile(r"^[0-9a-f]{16,64}$")


def _ref_hash_password(password: str, *, salt: str = "00112233445566778899aabbccddeeff",
                       iterations: int = 10_000) -> str:
    """Hash a password with salted PBKDF2-HMAC-SHA256 for deterministic demo use."""
    if not isinstance(password, str) or not 1 <= len(password) <= 1024:
        raise SystemError("password must be a string of 1-1024 characters")
    if not _is_int(iterations) or not 10_000 <= iterations <= 1_000_000:
        raise SystemError("iterations must be between 10000 and 1000000")
    if not isinstance(salt, str) or not _SALT_PATTERN.fullmatch(salt):
        raise SystemError("salt must be 16-64 lowercase hexadecimal characters")
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                                 bytes.fromhex(salt), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${digest.hex()}"


def _ref_verify_password(password: str, encoded_hash: str) -> bool:
    """Verify a password against an encoded PBKDF2 hash in constant time."""
    if not isinstance(password, str) or not isinstance(encoded_hash, str):
        return False
    if not 1 <= len(password) <= 1024:
        return False
    parts = encoded_hash.split("$")
    if len(parts) != 4:
        return False
    scheme, raw_iterations, salt, expected = parts
    if scheme != "pbkdf2_sha256" or not raw_iterations.isdigit():
        return False
    if not _SALT_PATTERN.fullmatch(salt) or not re.fullmatch(r"[0-9a-f]{64}", expected):
        return False
    iterations = int(raw_iterations)
    if not 10_000 <= iterations <= 1_000_000:
        return False
    derived = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                                  bytes.fromhex(salt), iterations)
    return hmac.compare_digest(derived.hex(), expected)


class _ReferenceAuthenticator:
    """Deterministic HMAC-SHA256 token issuer and verifier for the demo."""

    def __init__(self, secret_key: str, *, issuer: str = "mam-auth",
                 access_ttl: int = 3600, refresh_ttl: int = 2592000,
                 leeway: int = 0, clock: Callable[[], datetime] | None = None) -> None:
        if not isinstance(secret_key, str) or not 16 <= len(secret_key) <= 4096:
            raise SystemError("secret_key must be 16-4096 characters")
        if not isinstance(issuer, str) or not issuer.strip():
            raise SystemError("issuer must be a non-empty string")
        for label, value in (("access_ttl", access_ttl), ("refresh_ttl", refresh_ttl),
                             ("leeway", leeway)):
            if not _is_int(value) or value < 0:
                raise SystemError(f"{label} must be a non-negative integer")
        if access_ttl == 0 or refresh_ttl == 0:
            raise SystemError("token lifetimes must be positive")
        self._secret, self.issuer = secret_key.encode("utf-8"), issuer
        self.access_ttl, self.refresh_ttl, self.leeway = access_ttl, refresh_ttl, leeway
        self._clock = clock or (lambda: FIXED_NOW)
        self._counter = 0

    def _now(self) -> int:
        current = self._clock()
        if not isinstance(current, datetime):
            raise SystemError("clock must return a datetime")
        if current.tzinfo is None:
            current = current.replace(tzinfo=timezone.utc)
        return int(current.astimezone(timezone.utc).timestamp())

    def _issue(self, payload: dict[str, Any]) -> str:
        head = _b64url_encode(_json_bytes({"alg": "HS256", "typ": "JWT"}))
        body = _b64url_encode(_json_bytes(payload))
        signature = hmac.new(self._secret, f"{head}.{body}".encode("ascii"),
                             hashlib.sha256).digest()
        return f"{head}.{body}.{_b64url_encode(signature)}"

    def generate_token(self, subject: str, claims: Mapping[str, Any] | None = None
                       ) -> dict[str, Any]:
        """Issue a signed access/refresh token pair with deterministic identifiers."""
        if not isinstance(subject, str) or not subject.strip() or len(subject) > 256:
            raise SystemError("subject must be a non-empty string up to 256 characters")
        cleaned: dict[str, Any] = {}
        if claims is not None:
            if not isinstance(claims, Mapping):
                raise SystemError("claims must be a mapping or None")
            reserved = sorted({"sub", "iat", "exp", "nbf", "type", "iss", "jti"}
                              .intersection(claims))
            if reserved:
                raise SystemError(f"reserved claims cannot be set: {reserved}")
            for key, value in claims.items():
                if not isinstance(key, str) or not key:
                    raise SystemError("claim keys must be non-empty strings")
                cleaned[key] = value
            try:
                _json_bytes(cleaned)
            except (TypeError, ValueError) as exc:
                raise SystemError(f"claims must be JSON serializable: {exc}") from exc
        issued = self._now()
        self._counter += 1
        access = {"sub": subject.strip(), "iat": issued, "exp": issued + self.access_ttl,
                  "type": "access", "iss": self.issuer, "jti": f"jti-{self._counter:04d}",
                  **cleaned}
        self._counter += 1
        refresh = {"sub": subject.strip(), "iat": issued, "exp": issued + self.refresh_ttl,
                   "type": "refresh", "iss": self.issuer, "jti": f"jti-{self._counter:04d}"}
        return {"access_token": self._issue(access), "refresh_token": self._issue(refresh),
                "token_type": "Bearer", "expires_in": self.access_ttl,
                "refresh_expires_in": self.refresh_ttl}

    def _verify(self, token: Any) -> tuple[dict[str, Any] | None, str | None]:
        if not isinstance(token, str) or not token or len(token) > 16384:
            return None, "MALFORMED_TOKEN"
        parts = token.split(".")
        if len(parts) != 3 or any(not part for part in parts):
            return None, "MALFORMED_TOKEN"
        decoded = [_b64url_decode(part) for part in parts]
        if any(item is None for item in decoded):
            return None, "MALFORMED_TOKEN"
        head_bytes, body_bytes, signature_bytes = decoded
        try:
            head = json.loads(head_bytes.decode("utf-8"))
            payload = json.loads(body_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None, "MALFORMED_TOKEN"
        if not isinstance(head, dict) or not isinstance(payload, dict):
            return None, "MALFORMED_TOKEN"
        if head.get("alg") != "HS256" or head.get("typ", "JWT") != "JWT":
            return None, "UNSUPPORTED_ALGORITHM"
        expected = hmac.new(self._secret, f"{parts[0]}.{parts[1]}".encode("ascii"),
                            hashlib.sha256).digest()
        if not hmac.compare_digest(signature_bytes, expected):
            return None, "INVALID_SIGNATURE"
        for field_name in ("sub", "iat", "exp", "type", "iss", "jti"):
            if field_name not in payload:
                return None, "MISSING_CLAIM"
        if (not isinstance(payload["sub"], str) or not payload["sub"].strip()
                or payload["type"] not in ("access", "refresh")
                or payload["iss"] != self.issuer):
            return None, "INVALID_CLAIM"
        if (not _is_int(payload["iat"]) or not _is_int(payload["exp"])
                or payload["exp"] <= payload["iat"]):
            return None, "INVALID_CLAIM"
        current = self._now()
        if current >= payload["exp"] + self.leeway:
            return None, "TOKEN_EXPIRED"
        if current + self.leeway < payload["iat"]:
            return None, "TOKEN_NOT_YET_VALID"
        return payload, None

    def validate_token(self, token: str, *, expected_type: str | None = None
                       ) -> dict[str, Any] | None:
        """Return verified claims when the token is valid, otherwise None."""
        claims, _ = self._verify(token)
        if claims is None:
            return None
        if expected_type is not None:
            if expected_type not in ("access", "refresh"):
                raise SystemError("expected_type must be access, refresh, or None")
            if claims["type"] != expected_type:
                return None
        return dict(claims)

    def explain_token(self, token: str, *, expected_type: str | None = None) -> dict[str, Any]:
        """Return a structured validation result with an optional failure reason."""
        claims, reason = self._verify(token)
        if claims is not None and expected_type is not None:
            if expected_type not in ("access", "refresh"):
                raise SystemError("expected_type must be access, refresh, or None")
            if claims["type"] != expected_type:
                claims, reason = None, "WRONG_TOKEN_TYPE"
        return {"valid": claims is not None,
                "claims": dict(claims) if claims is not None else None, "reason": reason}

    def refresh_access_token(self, refresh_token: str) -> dict[str, Any] | None:
        """Exchange a valid refresh token for a rotated token pair."""
        claims = self.validate_token(refresh_token, expected_type="refresh")
        return None if claims is None else self.generate_token(claims["sub"])


_GREETING_STYLES: dict[str, str] = {
    "standard": "Hello, {name}!", "formal": "Dear {name}, welcome.",
    "casual": "Hey {name}!", "enthusiastic": "Hello, {name}! Great to see you!",
}


def _ref_greet(name: Any = "World", *, style: Any = "standard", now: Any = None
               ) -> dict[str, Any]:
    """Validate greeting inputs and render a deterministic greeting result."""
    diagnostics: list[dict[str, Any]] = []

    def add(code: str, message: str, field_name: str) -> None:
        diagnostics.append({"code": code, "message": message, "field": field_name})

    if not isinstance(name, str):
        add("INVALID_NAME_TYPE", "name must be a string", "name")
    else:
        if len(name) > 64:
            add("NAME_TOO_LONG", "name must be at most 64 characters", "name")
        if any(char in "\t\n\r" or unicodedata.category(char).startswith("C")
               or (char.isspace() and char != " ") for char in name):
            add("CONTROL_CHARACTER", "name must not contain control characters", "name")
        if not " ".join(name.split()):
            add("EMPTY_NAME", "name must not be empty", "name")
    if not isinstance(style, str) or style not in _GREETING_STYLES:
        add("UNKNOWN_STYLE", "style must be standard, formal, casual, or enthusiastic", "style")
    timestamp = FIXED_NOW
    if isinstance(now, datetime):
        timestamp = now
    elif isinstance(now, str):
        try:
            timestamp = datetime.fromisoformat(now.strip().replace("Z", "+00:00"))
        except ValueError:
            add("INVALID_TIMESTAMP", "timestamp must be ISO 8601", "now")
    elif now is not None:
        add("INVALID_TIMESTAMP", "timestamp must be a datetime or ISO string", "now")
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    timestamp = timestamp.astimezone(timezone.utc)
    clean_name = (" ".join(name.split()) if isinstance(name, str)
                  and not any(item["field"] == "name" for item in diagnostics) else None)
    template = _GREETING_STYLES.get(style) if isinstance(style, str) else None
    greeting = (template.format(name=clean_name)
                if template and clean_name is not None and not diagnostics else None)
    if greeting is not None and len(greeting) > 250:
        add("GREETING_TOO_LONG", "rendered greeting exceeds 250 characters", "greeting")
        greeting = None
    return {"ok": not diagnostics, "greeting": greeting, "timestamp": timestamp.isoformat(),
            "name": clean_name, "style": style if template else None,
            "template_used": template if greeting is not None else None,
            "diagnostics": diagnostics}


_WORD_PATTERN = re.compile(r"[^\W_]+", re.UNICODE)
_MEM_NAMESPACE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")


def _tokens(text: str) -> list[str]:
    return [match.casefold() for match in _WORD_PATTERN.findall(text)]


def _similarity(query_tokens: Sequence[str], entry_tokens: Sequence[str]) -> float:
    if not query_tokens or not entry_tokens:
        return 0.0
    query_counts, entry_counts = Counter(query_tokens), Counter(entry_tokens)
    common = set(query_counts) & set(entry_counts)
    if not common:
        return 0.0
    dot = sum(query_counts[token] * entry_counts[token] for token in common)
    q_norm = math.sqrt(sum(count * count for count in query_counts.values()))
    e_norm = math.sqrt(sum(count * count for count in entry_counts.values()))
    return 0.0 if q_norm == 0.0 or e_norm == 0.0 else max(0.0, min(1.0, dot / (q_norm * e_norm)))


class _ReferenceMemory:
    """Namespaced in-memory store with TTL expiry and cosine token search."""

    def __init__(self, *, clock: Callable[[], float] | None = None,
                 max_entries: int = 10_000) -> None:
        if not _is_int(max_entries) or max_entries <= 0:
            raise SystemError("max_entries must be a positive integer")
        self._clock = clock or (lambda: 0.0)
        self.max_entries = max_entries
        self._entries: dict[tuple[str, str], dict[str, Any]] = {}

    def _now(self) -> float:
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise SystemError("clock must return finite numeric seconds")
        numeric = float(value)
        if not math.isfinite(numeric):
            raise SystemError("clock must return finite numeric seconds")
        return numeric

    @staticmethod
    def _scope(key: Any, namespace: Any) -> tuple[str, str]:
        if (not isinstance(key, str) or not key or len(key) > 256 or key != key.strip()
                or any(unicodedata.category(char).startswith("C") for char in key)):
            raise SystemError("key must be a trimmed non-empty string up to 256 characters")
        if not isinstance(namespace, str) or not _MEM_NAMESPACE.fullmatch(namespace):
            raise SystemError("namespace must match ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
        return key, namespace

    def _live(self, namespace: str, now: float) -> None:
        for pair in [pair for pair, entry in self._entries.items()
                     if pair[0] == namespace and entry["expires_at"] is not None
                     and now >= entry["expires_at"]]:
            del self._entries[pair]

    def store(self, key: str, value: Any, namespace: str = "default",
              ttl: float | None = None) -> bool:
        checked_key, checked_namespace = self._scope(key, namespace)
        try:
            json.dumps(value, allow_nan=False, ensure_ascii=False)
        except (TypeError, ValueError) as exc:
            raise SystemError(f"value must be JSON serializable: {exc}") from exc
        lifetime: float | None = None
        if ttl is not None:
            if (isinstance(ttl, bool) or not isinstance(ttl, (int, float))
                    or not math.isfinite(float(ttl)) or abs(float(ttl)) > 31_536_000):
                raise SystemError("ttl must be finite and within 31536000 seconds")
            lifetime = float(ttl) if float(ttl) != 0 else None
        now = self._now()
        self._live(checked_namespace, now)
        if ((checked_namespace, checked_key) not in self._entries
                and sum(1 for pair in self._entries
                        if pair[0] == checked_namespace) >= self.max_entries):
            raise SystemError(f"namespace {checked_namespace!r} reached capacity")
        self._entries[(checked_namespace, checked_key)] = {
            "value": copy.deepcopy(value),
            "expires_at": None if lifetime is None else now + lifetime}
        return True

    def retrieve(self, key: str, namespace: str = "default") -> Any:
        checked_key, checked_namespace = self._scope(key, namespace)
        entry = self._entries.get((checked_namespace, checked_key))
        if entry is None:
            return None
        if entry["expires_at"] is not None and self._now() >= entry["expires_at"]:
            del self._entries[(checked_namespace, checked_key)]
            return None
        return copy.deepcopy(entry["value"])

    def search(self, query: str, namespace: str = "default",
               top_k: int = 5) -> list[dict[str, Any]]:
        if not isinstance(query, str) or not _tokens(query):
            raise SystemError("query must be a string with at least one word")
        _, checked_namespace = self._scope("probe", namespace)
        if not _is_int(top_k) or top_k < 0:
            raise SystemError("top_k must be a non-negative integer")
        if top_k == 0:
            return []
        self._live(checked_namespace, self._now())
        scored: list[tuple[float, str, dict[str, Any]]] = []
        for (stored_namespace, key), entry in self._entries.items():
            if stored_namespace != checked_namespace:
                continue
            value = entry["value"]
            text = value if isinstance(value, str) else json.dumps(
                value, sort_keys=True, ensure_ascii=False)
            score = round(_similarity(_tokens(query), _tokens(text)), 4)
            if score > 0.0:
                scored.append((score, key, entry))
        scored.sort(key=lambda item: (-item[0], item[1]))
        return [{"key": key, "value": copy.deepcopy(entry["value"]),
                 "namespace": checked_namespace, "score": score}
                for score, key, entry in scored[:top_k]]

    def delete(self, key: str, namespace: str = "default") -> bool:
        checked_key, checked_namespace = self._scope(key, namespace)
        entry = self._entries.pop((checked_namespace, checked_key), None)
        if entry is None:
            return False
        expires_at = entry["expires_at"]
        return expires_at is None or self._now() < expires_at

    def list_keys(self, namespace: str = "default") -> list[str]:
        _, checked_namespace = self._scope("probe", namespace)
        self._live(checked_namespace, self._now())
        return sorted(key for stored_namespace, key in self._entries
                      if stored_namespace == checked_namespace)

    def stats(self, namespace: str = "default") -> dict[str, int]:
        _, checked_namespace = self._scope("probe", namespace)
        self._live(checked_namespace, self._now())
        return {"count": sum(1 for pair in self._entries if pair[0] == checked_namespace),
                "max_entries": self.max_entries}


_TEMPLATE_ID = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
_VAR_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_PLACEHOLDER = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")


@dataclass(frozen=True)
class _PromptTemplate:
    template_id: str
    system: str = ""
    user: str = ""
    variables: tuple[str, ...] = ()
    required_variables: tuple[str, ...] = ()
    defaults: Mapping[str, Any] = field(default_factory=dict)


def _prompt_format(value: Any, name: str) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float) and math.isfinite(value):
        return str(value)
    if value is None:
        return "null"
    raise SystemError(f"variable {name!r} must be a finite scalar")


def _prompt_mapping(values: Any, label: str) -> dict[str, Any]:
    if values is None:
        return {}
    if not isinstance(values, Mapping):
        raise SystemError(f"{label} must be a mapping")
    checked: dict[str, Any] = {}
    for key, value in values.items():
        if not isinstance(key, str) or not _VAR_NAME.fullmatch(key):
            raise SystemError(f"{label} contains invalid variable name: {key!r}")
        _prompt_format(value, key)
        checked[key] = value
    return checked


def _prompt_body(text: Any, label: str, *, required: bool) -> str:
    if not isinstance(text, str):
        raise SystemError(f"{label} must be a string")
    if required and not text.strip():
        raise SystemError(f"{label} must not be empty")
    if len(text) > 10_000:
        raise SystemError(f"{label} must be at most 10000 characters")
    remainder = _PLACEHOLDER.sub("", text)
    if "{{" in remainder or "}}" in remainder:
        raise SystemError(f"{label} contains malformed placeholder braces")
    return text


def _ref_interpolate(text: str, variables: Mapping[str, Any] | None = None, *,
                     defaults: Mapping[str, Any] | None = None, strict: bool = True) -> str:
    """Substitute placeholders in one pass without recursive expansion."""
    if not isinstance(text, str):
        raise SystemError("text must be a string")
    merged = {**_prompt_mapping(defaults, "defaults"), **_prompt_mapping(variables, "variables")}
    missing: list[str] = []

    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name in merged:
            return _prompt_format(merged[name], name)
        missing.append(name)
        return match.group(0)

    result = _PLACEHOLDER.sub(replace, text)
    absent = sorted(set(missing))
    if strict and absent:
        raise SystemError(f"missing template variables: {absent}")
    return result


class _ReferencePromptEngine:
    """Registry and renderer for validated prompt templates."""

    def __init__(self) -> None:
        self._templates: dict[str, _PromptTemplate] = {}

    def register(self, template: _PromptTemplate, *, replace: bool = False) -> str:
        if not isinstance(template, _PromptTemplate):
            raise SystemError("template must be a _PromptTemplate instance")
        if not isinstance(template.template_id, str) or not _TEMPLATE_ID.fullmatch(template.template_id):
            raise SystemError("template_id must match ^[a-z0-9][a-z0-9._-]{0,63}$")
        if template.template_id in self._templates and not replace:
            raise SystemError(f"template already registered: {template.template_id}")
        system = _prompt_body(template.system, "system", required=False)
        user = _prompt_body(template.user, "user", required=True)

        def names(values: Any, label: str) -> tuple[str, ...]:
            if isinstance(values, (str, bytes)) or not isinstance(values, Sequence):
                raise SystemError(f"{label} must be a list of variable names")
            output: list[str] = []
            for value in values:
                if not isinstance(value, str) or not _VAR_NAME.fullmatch(value):
                    raise SystemError(f"{label} entries must be valid variable names")
                if value not in output:
                    output.append(value)
            return tuple(output)

        required = names(template.required_variables, "required_variables")
        declared = names(template.variables, "variables")
        defaults = _prompt_mapping(template.defaults, "defaults")
        placeholders = re.findall(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}", system + user)
        variables = tuple(dict.fromkeys([*declared, *placeholders]))
        self._templates[template.template_id] = _PromptTemplate(
            template.template_id, system, user, variables, required, dict(defaults))
        return template.template_id

    def render(self, template_id: str, variables: Mapping[str, Any] | None = None,
               examples: Sequence[Mapping[str, Any]] | None = None,
               chain_of_thought: bool = False) -> dict[str, Any]:
        if not isinstance(template_id, str) or template_id not in self._templates:
            raise SystemError(f"unknown template: {template_id!r}")
        if not isinstance(chain_of_thought, bool):
            raise SystemError("chain_of_thought must be a boolean")
        template = self._templates[template_id]
        merged = {**template.defaults, **_prompt_mapping(variables, "variables")}
        missing = [name for name in template.required_variables if name not in merged]
        if missing:
            raise SystemError(f"missing required variables: {missing}")
        system_text = _ref_interpolate(template.system, merged)
        user_text = _ref_interpolate(template.user, merged)
        extras = ""
        if examples is not None:
            if isinstance(examples, (str, bytes)) or not isinstance(examples, Sequence):
                raise SystemError("examples must be a list of mappings")
            if len(examples) > 20:
                raise SystemError("at most 20 examples are allowed")
            blocks: list[str] = []
            for index, example in enumerate(examples, start=1):
                if not isinstance(example, Mapping) or set(example) != {"input", "output"}:
                    raise SystemError(f"example {index} requires only input and output keys")
                blocks.append(f"Input: {_prompt_format(example['input'], 'example.input')}\n"
                              f"Output: {_prompt_format(example['output'], 'example.output')}")
            if blocks:
                extras = "\n\nExamples:\n\n" + "\n\n".join(blocks)
        rendered_user = user_text + extras
        if chain_of_thought:
            rendered_user += "\n\nLet me think through this step by step.\n\nStep 1:"
        rendered = f"{system_text}\n\n---\n\n{rendered_user}" if system_text else rendered_user
        tokens = 0 if not rendered else max(1, math.ceil(len(rendered) / 4))
        return {"rendered": rendered, "token_estimate": tokens, "template_id": template_id,
                "system": system_text, "user": rendered_user}

    def interpolate(self, text: str, variables: Mapping[str, Any] | None = None, *,
                    strict: bool = True) -> str:
        return _ref_interpolate(text, variables, strict=strict)

    def list_templates(self) -> list[str]:
        return sorted(self._templates)


def _ref_chunk(text: str, chunk_size: int = 200, overlap: int = 50) -> list[str]:
    """Split text into overlapping token chunks within validated bounds."""
    if not isinstance(text, str):
        raise SystemError("text must be a string")
    if not _is_int(chunk_size) or not 10 <= chunk_size <= 2000:
        raise SystemError("chunk_size must be between 10 and 2000")
    if not _is_int(overlap) or not 0 <= overlap < chunk_size:
        raise SystemError("overlap must be >= 0 and less than chunk_size")
    tokens = _tokens(text)
    if not tokens:
        return []
    if len(tokens) <= chunk_size:
        return [text.strip() or " ".join(tokens)]
    step = chunk_size - overlap
    chunks: list[str] = []
    start = 0
    while start < len(tokens):
        chunks.append(" ".join(tokens[start:start + chunk_size]))
        if start + chunk_size >= len(tokens):
            break
        start += step
    return chunks


class _ReferenceRAG:
    """In-memory chunk index with smoothed TF-IDF cosine retrieval."""

    def __init__(self) -> None:
        self.chunks: list[dict[str, Any]] = []
        self.vocab: dict[str, int] = {}
        self.idf: dict[str, float] = {}
        self.vectors: list[dict[int, float]] = []
        self._next_doc = 0

    def _vector(self, tokens: Sequence[str]) -> dict[int, float]:
        counts = Counter(token.casefold() for token in tokens)
        total = len(tokens)
        if total == 0:
            return {}
        return {self.vocab[word]: (count / total) * self.idf[word]
                for word, count in counts.items() if word in self.vocab}

    def _rebuild(self) -> None:
        if not self.chunks:
            self.vocab, self.idf, self.vectors = {}, {}, []
            return
        chunk_tokens = [_tokens(record["text"]) for record in self.chunks]
        document_frequency: Counter[str] = Counter()
        term_frequency: Counter[str] = Counter()
        for tokens in chunk_tokens:
            document_frequency.update(set(tokens))
            term_frequency.update(tokens)
        ranked = sorted(document_frequency, key=lambda word: (
            -document_frequency[word], -term_frequency[word], word))[:5000]
        self.vocab = {word: index for index, word in enumerate(ranked)}
        total = len(self.chunks)
        self.idf = {word: math.log((total + 1) / (document_frequency[word] + 1)) + 1.0
                    for word in self.vocab}
        self.vectors = [self._vector(tokens) for tokens in chunk_tokens]

    def index(self, documents: Sequence[str], chunk_size: int = 200,
              overlap: int = 50) -> int:
        if isinstance(documents, (str, bytes)) or not isinstance(documents, Sequence) or not documents:
            raise SystemError("documents must be a non-empty list of strings")
        prepared: list[list[str]] = []
        for position, document in enumerate(documents):
            if not isinstance(document, str) or not document.strip():
                raise SystemError(f"document at index {position} must be non-empty")
            pieces = _ref_chunk(document, chunk_size, overlap)
            if not pieces:
                raise SystemError(f"document at index {position} produced no chunks")
            prepared.append(pieces)
        if len(self.chunks) + sum(len(pieces) for pieces in prepared) > 100_000:
            raise SystemError("index would exceed maximum of 100000 chunks")
        for pieces in prepared:
            doc_id = self._next_doc
            self._next_doc += 1
            for chunk_id, text in enumerate(pieces):
                self.chunks.append({"doc_id": doc_id, "chunk_id": chunk_id, "text": text})
        self._rebuild()
        return len(self.chunks)

    def query(self, query_text: str, top_k: int = 3) -> list[dict[str, Any]]:
        if not isinstance(query_text, str) or not _tokens(query_text):
            raise SystemError("query_text must contain at least one token")
        if not _is_int(top_k) or top_k < 1:
            raise SystemError("top_k must be an integer >= 1")
        if not self.chunks or not self.vocab:
            return []
        query_vector = self._vector(_tokens(query_text))
        if not query_vector:
            return []
        q_norm = math.sqrt(sum(value * value for value in query_vector.values()))
        scored: list[tuple[float, int, int, dict[str, Any]]] = []
        for chunk, vector in zip(self.chunks, self.vectors):
            common = set(query_vector) & set(vector)
            if not common:
                continue
            dot = sum(query_vector[key] * vector[key] for key in common)
            v_norm = math.sqrt(sum(value * value for value in vector.values()))
            if q_norm == 0.0 or v_norm == 0.0:
                continue
            score = max(0.0, min(1.0, dot / (q_norm * v_norm)))
            score = 1.0 if score > 1.0 - 1e-12 else (0.0 if score < 1e-12 else score)
            if score > 0.0:
                scored.append((round(score, 4), chunk["doc_id"], chunk["chunk_id"], chunk))
        scored.sort(key=lambda item: (-item[0], item[1], item[2]))
        return [{"doc_id": chunk["doc_id"], "chunk_id": chunk["chunk_id"],
                 "text": chunk["text"], "score": score}
                for score, _, _, chunk in scored[:top_k]]

    def clear(self) -> None:
        self.chunks.clear()
        self.vectors.clear()
        self.vocab.clear()
        self.idf.clear()
        self._next_doc = 0

    def stats(self) -> dict[str, int]:
        return {"chunks": len(self.chunks), "vocab_size": len(self.vocab),
                "documents": self._next_doc}


_TASK_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
_PRIORITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
_EFFORT_WEIGHTS = {"trivial": 1, "small": 2, "medium": 4, "large": 8}


@dataclass
class _TaskNode:
    id: str
    description: str
    dependencies: list[str] = field(default_factory=list)
    priority: str = "medium"
    effort: str = "small"


class _ReferencePlanner:
    """Directed acyclic task planner with deterministic ordering and critical path."""

    def __init__(self) -> None:
        self.tasks: dict[str, _TaskNode] = {}

    def add_task(self, task_id: str, description: str,
                 dependencies: Sequence[str] | None = None,
                 priority: str = "medium", effort: str = "small") -> _TaskNode:
        if not isinstance(task_id, str) or not _TASK_ID.fullmatch(task_id):
            raise SystemError("task_id must match ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$")
        if task_id in self.tasks:
            raise SystemError(f"task already exists: {task_id}")
        if not isinstance(description, str) or not description.strip() or len(description.strip()) > 500:
            raise SystemError("description must be 1-500 characters")
        deps: list[str] = []
        if dependencies is not None:
            if isinstance(dependencies, (str, bytes)) or not isinstance(dependencies, Sequence):
                raise SystemError("dependencies must be a list of task identifiers")
            for dependency in dependencies:
                if not isinstance(dependency, str) or not _TASK_ID.fullmatch(dependency):
                    raise SystemError("dependencies must contain valid task identifiers")
                if dependency not in deps:
                    deps.append(dependency)
        if priority not in _PRIORITY_RANK or effort not in _EFFORT_WEIGHTS:
            raise SystemError("priority or effort value is invalid")
        task = _TaskNode(task_id, description.strip(), deps, priority, effort)
        self.tasks[task_id] = task
        return task

    def validate(self) -> list[str]:
        errors: list[str] = []
        for task in self.tasks.values():
            for dependency in task.dependencies:
                if dependency not in self.tasks:
                    errors.append(f"Task '{task.id}' depends on unknown task '{dependency}'")
        colors = {task_id: 0 for task_id in self.tasks}
        stack: list[str] = []
        reported: set[frozenset[str]] = set()

        def visit(task_id: str) -> None:
            colors[task_id] = 1
            stack.append(task_id)
            for dependency in self.tasks[task_id].dependencies:
                if dependency not in self.tasks:
                    continue
                if colors[dependency] == 0:
                    visit(dependency)
                elif colors[dependency] == 1:
                    cycle = stack[stack.index(dependency):] + [dependency]
                    signature = frozenset(cycle)
                    if signature not in reported:
                        reported.add(signature)
                        errors.append("Circular dependency detected: " + " -> ".join(cycle))
            stack.pop()
            colors[task_id] = 2

        for task_id in self.tasks:
            if colors[task_id] == 0:
                visit(task_id)
        return errors

    def topological_sort(self) -> list[str]:
        problems = self.validate()
        if problems:
            raise SystemError("invalid graph: " + "; ".join(problems))
        dependents: dict[str, list[str]] = {task_id: [] for task_id in self.tasks}
        indegree = {task_id: 0 for task_id in self.tasks}
        for task_id, task in self.tasks.items():
            for dependency in task.dependencies:
                dependents[dependency].append(task_id)
                indegree[task_id] += 1
        ready = [task_id for task_id, degree in indegree.items() if degree == 0]
        heapq.heapify(ready)
        order: list[str] = []
        while ready:
            node = heapq.heappop(ready)
            order.append(node)
            for child in sorted(dependents[node]):
                indegree[child] -= 1
                if indegree[child] == 0:
                    heapq.heappush(ready, child)
        return order

    def critical_path(self) -> list[str]:
        order = self.topological_sort()
        best_weight: dict[str, int] = {}
        best_path: dict[str, tuple[str, ...]] = {}
        for task_id in order:
            task = self.tasks[task_id]
            candidates = sorted(((best_weight[dep], best_path[dep]) for dep in task.dependencies),
                                key=lambda item: (-item[0], item[1]))
            weight, path = candidates[0] if candidates else (0, ())
            best_weight[task_id] = weight + _EFFORT_WEIGHTS[task.effort]
            best_path[task_id] = path + (task_id,)
        if not best_weight:
            return []
        chosen = sorted(best_weight, key=lambda task_id: (-best_weight[task_id],
                                                          best_path[task_id]))[0]
        return list(best_path[chosen])

    def plan(self, goal: Any, max_depth: int = 3) -> dict[str, Any]:
        if not isinstance(goal, str) or not goal.strip() or len(goal.strip()) > 500:
            raise SystemError("goal must be a non-empty string up to 500 characters")
        if not _is_int(max_depth) or not 1 <= max_depth <= 20:
            raise SystemError("max_depth must be between 1 and 20")
        cleaned_goal = goal.strip()
        failures = self.validate()
        empty = {"tasks": [], "order": [], "critical_path": [],
                 "total_effort": "0 effort units across 0 tasks", "total_effort_units": 0}
        if failures:
            return {"ok": False, "goal": cleaned_goal, **empty, "errors": failures}
        order = self.topological_sort()
        depths: dict[str, int] = {}
        for task_id in order:
            depths[task_id] = 1 + max((depths[dep] for dep in self.tasks[task_id].dependencies),
                                      default=0)
        deepest = max(depths.values(), default=0)
        if deepest > max_depth:
            return {"ok": False, "goal": cleaned_goal, **empty,
                    "errors": [f"Plan depth {deepest} exceeds max_depth {max_depth}"]}
        critical = self.critical_path()
        dependents: dict[str, list[str]] = {task_id: [] for task_id in self.tasks}
        for task in self.tasks.values():
            for dependency in task.dependencies:
                dependents[dependency].append(task.id)
        records = []
        total_units = 0
        for task_id in order:
            task = self.tasks[task_id]
            total_units += _EFFORT_WEIGHTS[task.effort]
            records.append({"id": task.id, "description": task.description,
                            "dependencies": list(task.dependencies),
                            "dependents": sorted(dependents[task_id]),
                            "priority": task.priority, "effort": task.effort,
                            "effort_units": _EFFORT_WEIGHTS[task.effort],
                            "depth": depths[task_id],
                            "on_critical_path": task_id in set(critical)})
        return {"ok": True, "goal": cleaned_goal, "tasks": records, "order": order,
                "critical_path": list(critical),
                "total_effort": f"{total_units} effort units across {len(records)} tasks",
                "total_effort_units": total_units, "max_depth_used": deepest, "errors": []}


_PIPELINE_SCHEMA_TYPES = frozenset({"str", "int", "float", "number", "bool", "list", "dict", "any"})
_PIPELINE_SCHEMA_KEYS = frozenset({"required", "types", "patterns", "min_length",
                                   "max_length", "enums"})
_TRANSFORM_NAME = re.compile(r"^[a-z][a-z0-9_]{0,63}$")
_INT_TEXT = re.compile(r"^[+-]?\d+$")
_FLOAT_TEXT = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$")


def _map_record(record: Any, fn: Callable[[str], Any]) -> Any:
    if isinstance(record, Mapping):
        return {key: fn(value) if isinstance(value, str) else copy.deepcopy(value)
                for key, value in record.items()}
    return fn(record) if isinstance(record, str) else copy.deepcopy(record)


class _ReferencePipeline:
    """In-memory ETL pipeline with ordered transforms and schema validation."""

    def __init__(self, *, clock: Callable[[], float] | None = None,
                 max_records: int = 100_000) -> None:
        if not _is_int(max_records) or max_records <= 0:
            raise SystemError("max_records must be a positive integer")
        self.max_records = max_records
        self._clock = clock or (lambda: 0.0)
        self._transforms: dict[str, Callable[[Any], Any]] = {
            "lower": lambda r: _map_record(r, str.lower),
            "upper": lambda r: _map_record(r, str.upper),
            "strip": lambda r: _map_record(r, str.strip),
            "to_int": lambda r: _map_record(
                r, lambda s: int(s.strip()) if _INT_TEXT.fullmatch(s.strip()) else s),
            "to_float": lambda r: _map_record(
                r, lambda s: float(s.strip()) if _FLOAT_TEXT.fullmatch(s.strip()) else s),
            "to_bool": lambda r: _map_record(
                r, lambda s: True if s.strip().lower() in {"true", "yes", "1"}
                else False if s.strip().lower() in {"false", "no", "0"} else s),
            "deduplicate": lambda r: r,
        }

    def register_transform(self, name: str, fn: Callable[[Any], Any]) -> None:
        if not isinstance(name, str) or not _TRANSFORM_NAME.fullmatch(name):
            raise SystemError("transform name must match ^[a-z][a-z0-9_]{0,63}$")
        if name in self._transforms:
            raise SystemError(f"transform name is reserved or already registered: {name}")
        if not callable(fn):
            raise SystemError("transform must be callable")
        self._transforms[name] = fn

    def extract(self, source_type: str, source_data: Any) -> list[Any]:
        if source_type not in {"list", "json", "csv", "text"}:
            raise SystemError(f"unsupported source_type: {source_type!r}")
        if source_data is None:
            raise SystemError("source_data must not be None")
        if source_type == "list":
            if isinstance(source_data, (str, bytes)) or not isinstance(source_data, Sequence):
                raise SystemError("list source requires a list or tuple")
            return [copy.deepcopy(dict(item)) if isinstance(item, Mapping)
                    else {"value": copy.deepcopy(item)} for item in source_data]
        if source_type == "json":
            parsed = source_data
            if isinstance(source_data, str):
                try:
                    parsed = json.loads(source_data)
                except json.JSONDecodeError as exc:
                    raise SystemError(f"malformed JSON source: {exc.msg}") from exc
            if isinstance(parsed, Mapping):
                return [copy.deepcopy(dict(parsed))]
            if isinstance(parsed, list):
                return [copy.deepcopy(dict(item)) if isinstance(item, Mapping)
                        else {"value": copy.deepcopy(item)} for item in parsed]
            return [{"value": copy.deepcopy(parsed)}]
        if source_type == "csv":
            if not isinstance(source_data, str):
                raise SystemError("csv source requires a string")
            if not source_data.strip():
                return []
            reader = csv.DictReader(io.StringIO(source_data))
            headers = [name.strip() if isinstance(name, str) else ""
                       for name in (reader.fieldnames or [])]
            if not headers:
                return []
            if any(not header for header in headers) or len(set(headers)) != len(headers):
                raise SystemError("csv header names must be non-empty and unique")
            try:
                return [{normalized: (row.get(original) or "").strip()
                         for original, normalized in zip(reader.fieldnames, headers)}
                        for row in reader]
            except csv.Error as exc:
                raise SystemError(f"malformed CSV source: {exc}") from exc
        if not isinstance(source_data, str):
            raise SystemError("text source requires a string")
        return [{"line": index, "text": line} for index, line in enumerate(source_data.splitlines())]

    def apply_transforms(self, records: Sequence[Any],
                         transform_names: Sequence[str] | None = None
                         ) -> tuple[list[Any], list[dict[str, Any]]]:
        if isinstance(records, (str, bytes)) or not isinstance(records, Sequence):
            raise SystemError("records must be a list or tuple")
        names = list(transform_names or [])
        if any(not isinstance(name, str) or not name for name in names):
            raise SystemError("transform_names must contain non-empty strings")
        transformed: list[Any] = []
        dead_letter: list[dict[str, Any]] = []
        seen: set[str] = set()
        for index, record in enumerate(records):
            original, current = copy.deepcopy(record), copy.deepcopy(record)
            failure: dict[str, Any] | None = None
            for name in names:
                if name == "deduplicate":
                    try:
                        key = json.dumps(current, sort_keys=True, separators=(",", ":"),
                                         ensure_ascii=False)
                    except (TypeError, ValueError):
                        key = repr(current)
                    if key in seen:
                        failure = {"kind": "duplicate"}
                        break
                    seen.add(key)
                    continue
                fn = self._transforms.get(name)
                if fn is None:
                    failure = {"index": index, "record": original, "stage": "transform",
                               "transform": name, "code": "UNKNOWN_TRANSFORM",
                               "error": f"unknown transform: {name}"}
                    break
                try:
                    current = fn(copy.deepcopy(current))
                except Exception as exc:
                    failure = {"index": index, "record": original, "stage": "transform",
                               "transform": name, "code": "TRANSFORM_ERROR",
                               "error": f"{type(exc).__name__}: {exc}"}
                    break
            if failure is None:
                transformed.append(current)
            elif failure.get("kind") != "duplicate":
                dead_letter.append(failure)
        return transformed, dead_letter

    def _schema_def(self, schema: Any) -> dict[str, Any]:
        if not isinstance(schema, Mapping):
            raise SystemError("schema must be a mapping")
        unknown = sorted(set(schema) - _PIPELINE_SCHEMA_KEYS)
        if unknown:
            raise SystemError(f"unknown schema keys: {unknown}")
        required = schema.get("required", [])
        if (isinstance(required, (str, bytes)) or not isinstance(required, Sequence)
                or any(not isinstance(item, str) or not item for item in required)):
            raise SystemError("schema required must be a list of field names")
        types = schema.get("types", {})
        if not isinstance(types, Mapping) or any(value not in _PIPELINE_SCHEMA_TYPES
                                                 for value in types.values()):
            raise SystemError("schema types must map fields to supported types")
        patterns = schema.get("patterns", {})
        if not isinstance(patterns, Mapping):
            raise SystemError("schema patterns must be a mapping")
        for field_name, pattern in patterns.items():
            if not isinstance(pattern, str):
                raise SystemError(f"pattern for {field_name!r} must be a string")
            try:
                re.compile(pattern)
            except re.error as exc:
                raise SystemError(f"invalid regex for {field_name!r}: {exc}") from exc
        for label in ("min_length", "max_length"):
            limits = schema.get(label, {})
            if not isinstance(limits, Mapping) or any(not _is_int(value) or value < 0
                                                      for value in limits.values()):
                raise SystemError(f"schema {label} must map fields to non-negative integers")
        enums = schema.get("enums", {})
        if (not isinstance(enums, Mapping)
                or any(isinstance(value, (str, bytes)) or not isinstance(value, Sequence)
                       for value in enums.values())):
            raise SystemError("schema enums must map fields to lists")
        return {"required": list(dict.fromkeys(required)), "types": dict(types),
                "patterns": dict(patterns), "min_length": dict(schema.get("min_length", {})),
                "max_length": dict(schema.get("max_length", {})), "enums": dict(enums)}

    @staticmethod
    def _matches(value: Any, type_name: str) -> bool:
        checks = {
            "any": lambda v: True, "bool": lambda v: isinstance(v, bool),
            "int": lambda v: isinstance(v, int) and not isinstance(v, bool),
            "float": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
            "number": lambda v: isinstance(v, (int, float)) and not isinstance(v, bool),
            "str": lambda v: isinstance(v, str), "list": lambda v: isinstance(v, list),
            "dict": lambda v: isinstance(v, Mapping),
        }
        return bool(checks[type_name](value))

    def validate_schema(self, records: Sequence[Any], schema: Mapping[str, Any]
                        ) -> tuple[list[Any], list[dict[str, Any]]]:
        if isinstance(records, (str, bytes)) or not isinstance(records, Sequence):
            raise SystemError("records must be a list or tuple")
        checked = self._schema_def(schema)
        valid: list[Any] = []
        errors: list[dict[str, Any]] = []
        for index, record in enumerate(records):
            record_errors: list[dict[str, Any]] = []
            if not isinstance(record, Mapping):
                record_errors.append({"field": None, "code": "NOT_A_RECORD",
                                      "message": "record must be a mapping"})
            else:
                for field_name in checked["required"]:
                    if field_name not in record:
                        record_errors.append({"field": field_name, "code": "REQUIRED",
                                              "message": f"missing required field: {field_name}"})
                for field_name, type_name in checked["types"].items():
                    if field_name in record and not self._matches(record[field_name], type_name):
                        record_errors.append({"field": field_name, "code": "TYPE_MISMATCH",
                                              "message": f"field {field_name!r} must be {type_name}"})
                for field_name, pattern in checked["patterns"].items():
                    if field_name in record:
                        value = record[field_name]
                        if not isinstance(value, str):
                            record_errors.append({"field": field_name, "code": "TYPE_MISMATCH",
                                                  "message": f"field {field_name!r} must be a string"})
                        elif re.fullmatch(pattern, value) is None:
                            record_errors.append({"field": field_name, "code": "PATTERN_MISMATCH",
                                                  "message": f"field {field_name!r} does not match"})
                for label, code in (("min_length", "MIN_LENGTH"), ("max_length", "MAX_LENGTH")):
                    for field_name, limit in checked[label].items():
                        if field_name in record and hasattr(record[field_name], "__len__"):
                            length = len(record[field_name])
                            if ((label == "min_length" and length < limit)
                                    or (label == "max_length" and length > limit)):
                                record_errors.append({"field": field_name, "code": code,
                                                      "message": f"field {field_name!r} violates {label}"})
                for field_name, allowed in checked["enums"].items():
                    if field_name in record and record[field_name] not in allowed:
                        record_errors.append({"field": field_name, "code": "ENUM_MISMATCH",
                                              "message": f"field {field_name!r} not allowed"})
            if record_errors:
                errors.append({"index": index, "record": copy.deepcopy(record),
                               "errors": record_errors})
            else:
                valid.append(record)
        return valid, errors

    def run(self, source_type: str, source_data: Any,
            transforms: Sequence[str] | None = None,
            schema: Mapping[str, Any] | None = None,
            target: str | None = None, *,
            max_records: int | None = None) -> dict[str, Any]:
        started = self._clock()
        limit = self.max_records if max_records is None else max_records
        if not _is_int(limit) or limit <= 0:
            raise SystemError("max_records must be a positive integer")
        if target is not None and (not isinstance(target, str) or not target.strip()):
            raise SystemError("target must be a non-empty string or None")

        def failure(stage: str, code: str, message: str, total: int = 0) -> dict[str, Any]:
            elapsed = max(0.0, (self._clock() - started) * 1000)
            return {"ok": False, "records": [], "valid": False,
                    "errors": [{"stage": stage, "code": code, "message": message}],
                    "dead_letter": [], "summary": {"total": total, "valid": 0, "errors": 1,
                                                   "dead_letter": 0, "loaded": 0,
                                                   "duration_ms": round(elapsed, 3)}}

        try:
            extracted = self.extract(source_type, source_data)
        except SystemError as exc:
            return failure("extract", "EXTRACTION_ERROR", str(exc))
        if len(extracted) > limit:
            return failure("extract", "RECORD_LIMIT_EXCEEDED", "record limit exceeded",
                           len(extracted))
        try:
            transformed, dead_letter = self.apply_transforms(extracted, transforms or [])
        except SystemError as exc:
            return failure("transform", "INVALID_TRANSFORMS", str(exc), len(extracted))
        validation_errors: list[dict[str, Any]] = []
        if schema is not None:
            try:
                valid_records, validation_errors = self.validate_schema(transformed, schema)
            except SystemError as exc:
                return failure("validate", "INVALID_SCHEMA", str(exc), len(extracted))
        else:
            valid_records = transformed
        elapsed = max(0.0, (self._clock() - started) * 1000)
        ok = not validation_errors and not dead_letter
        return {"ok": ok, "records": valid_records, "valid": ok, "errors": validation_errors,
                "dead_letter": dead_letter, "target": target,
                "summary": {"total": len(extracted), "valid": len(valid_records),
                            "errors": len(validation_errors), "dead_letter": len(dead_letter),
                            "loaded": len(valid_records), "duration_ms": round(elapsed, 3)}}


_SECRET_RULES = (
    ("AWS Access Key", re.compile(r"(?<![A-Z0-9])AKIA[0-9A-Z]{16}(?![A-Z0-9])"), "critical"),
    ("GitHub Token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,255}\b"), "critical"),
    ("Private Key Block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"), "critical"),
    ("Connection String", re.compile(r"(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)://"
                                     r"[^\s:@/]+:[^\s:@/]+@[^\s/]+", re.IGNORECASE), "critical"),
    ("Generic API Key", re.compile(r"(?i)\b(?:api[_-]?key|apikey|access[_-]?key)\b\s*[:=]\s*"
                                   r"['\"]?([A-Za-z0-9_\-]{16,})['\"]?"), "high"),
    ("Password Assignment", re.compile(r"(?i)\b(?:password|passwd|pwd)\b\s*[:=]\s*"
                                       r"['\"]?([^\s'\"]{8,})['\"]?"), "high"),
    ("JWT Token", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "medium"),
    ("Generic Secret", re.compile(r"(?i)\b(?:secret|token|credential)\b\s*[:=]\s*"
                                  r"['\"]?([A-Za-z0-9_\-]{12,})['\"]?"), "medium"),
)
_PLACEHOLDER_MARKERS = ("your_secret", "your-secret", "your_secret_here", "changeme",
                        "placeholder", "example", "sample", "dummy", "redacted", "xxxx",
                        "test_secret", "test-secret")
_SEVERITIES = ("critical", "high", "medium", "low", "info")


class _ReferenceSecurity:
    """Secret scanning, sanitization, policy checks, and sliding-window rate limiting."""

    def __init__(self, *, clock: Callable[[], float] | None = None,
                 max_clients: int = 1000) -> None:
        if not _is_int(max_clients) or max_clients <= 0:
            raise SystemError("max_clients must be a positive integer")
        self._clock = clock or (lambda: 0.0)
        self.max_clients = max_clients
        self._windows: dict[str, deque[float]] = {}

    @staticmethod
    def _text(text: Any) -> str:
        if not isinstance(text, str):
            raise SystemError("text must be a string")
        if len(text) > 1_000_000:
            raise SystemError("text exceeds maximum length")
        return text

    def scan_secrets(self, text: str) -> list[dict[str, Any]]:
        checked = self._text(text)
        findings: list[dict[str, Any]] = []
        for name, pattern, severity in _SECRET_RULES:
            for match in pattern.finditer(checked):
                matched = match.group(0)
                if any(marker in matched.lower() for marker in _PLACEHOLDER_MARKERS):
                    continue
                redacted = "****" if len(matched) <= 8 else f"{matched[:2]}****{matched[-2:]}"
                findings.append({"rule": name, "severity": severity, "start": match.start(),
                                 "end": match.end(), "length": len(matched),
                                 "redacted": redacted})
        findings.sort(key=lambda item: (item["start"], item["rule"]))
        return findings

    def sanitize(self, text: str, *, max_length: int | None = None) -> str:
        checked = self._text(text)
        if max_length is not None and (not _is_int(max_length) or max_length <= 0):
            raise SystemError("max_length must be a positive integer or None")
        normalized = checked.replace("\r\n", "\n").replace("\r", "\n")
        output = []
        for char in normalized:
            if char == "\n":
                output.append(char)
            elif char == "\t":
                output.append(" ")
            elif unicodedata.category(char) not in ("Cc", "Cf"):
                output.append(char)
        cleaned = re.sub(r"[ \f\v]+", " ", "".join(output))
        cleaned = re.sub(r"\n{3,}", "\n\n", re.sub(r" *\n *", "\n", cleaned)).strip()
        if max_length is not None and len(cleaned) > max_length:
            cleaned = cleaned[:max_length].rstrip()
        return cleaned

    def check_policy(self, text: str, policy: Mapping[str, Any]) -> list[dict[str, Any]]:
        checked = self._text(text)
        if not isinstance(policy, Mapping):
            raise SystemError("policy must be a mapping")
        unknown = set(policy) - {"deny", "allow"}
        if unknown:
            raise SystemError(f"unknown policy keys: {sorted(unknown)}")

        def compile_entries(entries: Any, label: str) -> list[tuple[re.Pattern[str], str, str, str]]:
            if entries is None:
                return []
            if isinstance(entries, (str, bytes)) or not isinstance(entries, Sequence):
                raise SystemError(f"policy {label} must be a list")
            compiled = []
            for index, entry in enumerate(entries):
                if isinstance(entry, str):
                    pattern_text, reason, severity, case_sensitive = (
                        entry, f"Matched {label} pattern", "medium", False)
                elif isinstance(entry, Mapping):
                    extra = set(entry) - {"pattern", "reason", "severity", "case_sensitive"}
                    if extra:
                        raise SystemError(f"policy {label}[{index}] has unknown keys: {sorted(extra)}")
                    pattern_text = entry.get("pattern")
                    reason = entry.get("reason", f"Matched {label} pattern")
                    severity = entry.get("severity", "medium")
                    case_sensitive = entry.get("case_sensitive", False)
                    if not isinstance(reason, str) or not reason.strip():
                        raise SystemError(f"policy {label}[{index}] reason must be non-empty")
                    if severity not in _SEVERITIES:
                        raise SystemError(f"policy {label}[{index}] has invalid severity")
                    if not isinstance(case_sensitive, bool):
                        raise SystemError(f"policy {label}[{index}] case_sensitive must be boolean")
                else:
                    raise SystemError(f"policy {label}[{index}] must be a string or mapping")
                if not isinstance(pattern_text, str) or not pattern_text:
                    raise SystemError(f"policy {label}[{index}] pattern must be non-empty")
                try:
                    regex = re.compile(pattern_text, 0 if case_sensitive else re.IGNORECASE)
                except re.error as exc:
                    raise SystemError(f"policy {label}[{index}] has invalid regex: {exc}") from exc
                compiled.append((regex, pattern_text, reason, severity))
            return compiled

        deny = compile_entries(policy.get("deny"), "deny")
        allow = compile_entries(policy.get("allow"), "allow")
        violations: list[dict[str, Any]] = []
        for regex, pattern_text, reason, severity in deny:
            match = regex.search(checked)
            if match:
                violations.append({"type": "deny", "pattern": pattern_text, "reason": reason,
                                   "severity": severity, "position": match.start()})
        if allow and not any(regex.search(checked) for regex, *_ in allow):
            violations.append({"type": "allow", "pattern": None,
                               "reason": "Text does not match any allow pattern",
                               "severity": "medium", "position": None})
        return violations

    def rate_limit(self, client_id: str, window_sec: int = 60,
                   max_requests: int = 100) -> dict[str, Any]:
        if (not isinstance(client_id, str) or not client_id.strip() or len(client_id) > 128
                or any(unicodedata.category(char).startswith("C") for char in client_id)):
            raise SystemError("client_id must be a non-empty safe string up to 128 characters")
        if not _is_int(window_sec) or not 1 <= window_sec <= 86_400:
            raise SystemError("window_sec must be between 1 and 86400")
        if not _is_int(max_requests) or not 1 <= max_requests <= 1_000_000:
            raise SystemError("max_requests must be between 1 and 1000000")
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise SystemError("clock must return finite numeric seconds")
        now = float(value)
        if not math.isfinite(now):
            raise SystemError("clock must return finite numeric seconds")
        cutoff = now - window_sec
        for key in [key for key, stamps in self._windows.items()
                    if not stamps or stamps[-1] <= cutoff]:
            del self._windows[key]
        stamps = self._windows.get(client_id)
        if stamps is None:
            if len(self._windows) >= self.max_clients:
                del self._windows[next(iter(self._windows))]
            stamps = deque()
            self._windows[client_id] = stamps
        if stamps and now < stamps[-1]:
            raise SystemError("clock moved backwards for client")
        while stamps and stamps[0] <= cutoff:
            stamps.popleft()
        allowed = len(stamps) < max_requests
        if allowed:
            stamps.append(now)
        remaining = max(0, max_requests - len(stamps))
        retry_after = 0.0 if allowed else max(0.0, stamps[0] + window_sec - now)
        return {"allowed": allowed, "remaining": remaining, "limit": max_requests,
                "window_sec": window_sec, "retry_after_sec": round(retry_after, 3)}


_WORKFLOW_ID = re.compile(r"^[a-z0-9][a-z0-9_.-]{0,63}$")
_STEP_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_.-]{0,63}$")
_BUILTIN_HANDLERS = ("passthrough", "upper", "lower", "length", "echo")


@dataclass
class _Step:
    name: str
    handler: str
    depends_on: tuple[str, ...] = ()
    condition: str | None = None
    error_handler: str | None = None
    retries: int = 0
    params: Mapping[str, Any] = field(default_factory=dict)


class _ReferenceWorkflowEngine:
    """In-memory DAG workflow registry and deterministic executor."""

    def __init__(self, *, clock: Callable[[], float] | None = None) -> None:
        self._clock = clock or (lambda: 0.0)
        self._workflows: dict[str, list[_Step]] = {}
        self._handlers: dict[str, Callable[..., Any]] = {
            "passthrough": lambda **context: context.get("input"),
            "upper": lambda **context: str(context.get("input", "")).upper(),
            "lower": lambda **context: str(context.get("input", "")).lower(),
            "length": lambda **context: (len(context["input"])
                                         if context.get("input") is not None else 0),
            "echo": lambda **context: dict(context),
        }

    def register_handler(self, name: str, fn: Callable[..., Any]) -> None:
        if not isinstance(name, str) or not _STEP_NAME.fullmatch(name):
            raise SystemError("handler_name must be a valid identifier")
        if name in _BUILTIN_HANDLERS:
            raise SystemError(f"built-in handler cannot be replaced: {name}")
        if not callable(fn):
            raise SystemError("handler must be callable")
        self._handlers[name] = fn

    def define(self, workflow_id: str, steps: Sequence[_Step], *,
               replace: bool = False) -> None:
        if not isinstance(workflow_id, str) or not _WORKFLOW_ID.fullmatch(workflow_id):
            raise SystemError("workflow_id must match ^[a-z0-9][a-z0-9_.-]{0,63}$")
        if workflow_id in self._workflows and not replace:
            raise SystemError(f"workflow already defined: {workflow_id}")
        if isinstance(steps, (str, bytes)) or not isinstance(steps, Sequence):
            raise SystemError("steps must be a list of _Step definitions")
        if not steps or len(steps) > 100:
            raise SystemError("workflow must define 1-100 steps")
        errors: list[str] = []
        stored: list[_Step] = []
        seen: set[str] = set()
        for position, step in enumerate(steps):
            if not isinstance(step, _Step):
                errors.append(f"step at index {position} must be a _Step")
                continue
            if not isinstance(step.name, str) or not _STEP_NAME.fullmatch(step.name):
                errors.append(f"step at index {position} has an invalid name")
                continue
            if step.name in seen:
                errors.append(f"duplicate step name: {step.name}")
            seen.add(step.name)
            if not isinstance(step.handler, str) or not _STEP_NAME.fullmatch(step.handler):
                errors.append(f"step {step.name!r} has an invalid handler")
            deps: list[str] = []
            if isinstance(step.depends_on, (str, bytes)) or not isinstance(step.depends_on, Sequence):
                errors.append(f"step {step.name!r}: depends_on must be a list")
            else:
                for dependency in step.depends_on:
                    if not isinstance(dependency, str) or not _STEP_NAME.fullmatch(dependency):
                        errors.append(f"step {step.name!r} has an invalid dependency")
                    elif dependency == step.name:
                        errors.append(f"step {step.name!r} cannot depend on itself")
                    elif dependency in deps:
                        errors.append(f"step {step.name!r} repeats dependency {dependency!r}")
                    else:
                        deps.append(dependency)
            for label, handler_name in (("condition", step.condition),
                                        ("error_handler", step.error_handler)):
                if handler_name is not None and (not isinstance(handler_name, str)
                                                 or not _STEP_NAME.fullmatch(handler_name)):
                    errors.append(f"step {step.name!r} has an invalid {label}")
            if not _is_int(step.retries) or not 0 <= step.retries <= 5:
                errors.append(f"step {step.name!r}: retries must be 0-5")
            if not isinstance(step.params, Mapping):
                errors.append(f"step {step.name!r}: params must be a mapping")
            elif any(not isinstance(key, str) or not key.isidentifier() for key in step.params):
                errors.append(f"step {step.name!r}: param keys must be identifiers")
            stored.append(_Step(step.name, step.handler, tuple(deps), step.condition,
                                step.error_handler, step.retries,
                                dict(step.params) if isinstance(step.params, Mapping) else {}))
        if errors:
            raise SystemError("; ".join(errors))
        self._workflows[workflow_id] = stored

    def validate(self, workflow_id: str) -> list[str]:
        if not isinstance(workflow_id, str) or workflow_id not in self._workflows:
            return [f"Workflow '{workflow_id}' not found"]
        steps = self._workflows[workflow_id]
        step_map = {step.name: step for step in steps}
        errors: list[str] = []
        for step in steps:
            for dependency in step.depends_on:
                if dependency not in step_map:
                    errors.append(f"Step '{step.name}' depends on unknown step '{dependency}'")
            for label, handler_name in (("handler", step.handler),
                                        ("condition", step.condition),
                                        ("error_handler", step.error_handler)):
                if handler_name is not None and handler_name not in self._handlers:
                    errors.append(f"Step '{step.name}' references unknown {label} '{handler_name}'")
        colors = {step.name: 0 for step in steps}
        stack: list[str] = []
        reported: set[frozenset[str]] = set()

        def visit(name: str) -> None:
            colors[name] = 1
            stack.append(name)
            for dependency in step_map[name].depends_on:
                if dependency not in step_map:
                    continue
                if colors[dependency] == 0:
                    visit(dependency)
                elif colors[dependency] == 1:
                    cycle = stack[stack.index(dependency):] + [dependency]
                    signature = frozenset(cycle)
                    if signature not in reported:
                        reported.add(signature)
                        errors.append("Circular dependency detected: " + " -> ".join(cycle))
            stack.pop()
            colors[name] = 2

        for step in steps:
            if colors[step.name] == 0:
                visit(step.name)
        return errors

    def _now(self) -> float:
        value = self._clock()
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise SystemError("clock must return finite numeric seconds")
        numeric = float(value)
        if not math.isfinite(numeric):
            raise SystemError("clock must return finite numeric seconds")
        return numeric

    def _execute(self, step: _Step, context: dict[str, Any]) -> dict[str, Any]:
        base = {"name": step.name, "status": "completed", "output": None, "error": None,
                "duration_ms": 0.0, "attempts": 0, "recovered": False, "skipped_reason": None}
        if step.condition is not None:
            try:
                met = bool(self._handlers[step.condition](**dict(context)))
            except Exception as exc:
                return {**base, "status": "failed",
                        "error": f"condition {step.condition!r} failed: {type(exc).__name__}: {exc}"}
            if not met:
                return {**base, "status": "skipped",
                        "skipped_reason": f"condition {step.condition!r} evaluated false"}
        total_attempts = step.retries + 1
        last_error = ""
        duration = 0.0
        for attempt in range(1, total_attempts + 1):
            started = self._now()
            try:
                output = self._handlers[step.handler](**dict(context))
            except Exception as exc:
                duration += max(0.0, (self._now() - started) * 1000)
                last_error = f"{type(exc).__name__}: {exc}"
                if attempt < total_attempts:
                    continue
                if step.error_handler is not None:
                    recovery_started = self._now()
                    try:
                        recovered = self._handlers[step.error_handler](
                            **{**context, "error": last_error, "step": step.name})
                    except Exception as recovery_exc:
                        duration += max(0.0, (self._now() - recovery_started) * 1000)
                        return {**base, "status": "failed",
                                "error": f"{last_error}; error handler failed: {recovery_exc}",
                                "duration_ms": round(duration, 3), "attempts": attempt}
                    duration += max(0.0, (self._now() - recovery_started) * 1000)
                    return {**base, "output": recovered, "error": last_error,
                            "duration_ms": round(duration, 3), "attempts": attempt,
                            "recovered": True}
                return {**base, "status": "failed", "error": last_error,
                        "duration_ms": round(duration, 3), "attempts": attempt}
            duration += max(0.0, (self._now() - started) * 1000)
            return {**base, "output": output, "duration_ms": round(duration, 3),
                    "attempts": attempt}
        return {**base, "status": "failed", "error": last_error or "step failed",
                "duration_ms": round(duration, 3), "attempts": total_attempts}

    def run(self, workflow_id: str, input_data: Mapping[str, Any] | None = None
            ) -> dict[str, Any]:
        problems = self.validate(workflow_id)
        empty_summary = {"total": 0, "completed": 0, "skipped": 0, "failed": 0}
        if problems:
            return {"status": "failed", "workflow_id": workflow_id, "results": {},
                    "output": None, "errors": list(problems), "summary": dict(empty_summary)}
        if input_data is None:
            input_data = {}
        if not isinstance(input_data, Mapping):
            return {"status": "failed", "workflow_id": workflow_id, "results": {},
                    "output": None, "errors": ["input_data must be a mapping"],
                    "summary": dict(empty_summary)}
        steps = self._workflows[workflow_id]
        step_map = {step.name: step for step in steps}
        order_index = {step.name: index for index, step in enumerate(steps)}
        indegree = {step.name: len(step.depends_on) for step in steps}
        dependents: dict[str, list[str]] = {step.name: [] for step in steps}
        for step in steps:
            for dependency in step.depends_on:
                dependents[dependency].append(step.name)
        ready = [(order_index[name], name) for name, degree in indegree.items() if degree == 0]
        heapq.heapify(ready)
        order: list[str] = []
        while ready:
            _, name = heapq.heappop(ready)
            order.append(name)
            for child in dependents[name]:
                indegree[child] -= 1
                if indegree[child] == 0:
                    heapq.heappush(ready, (order_index[child], child))
        results: dict[str, dict[str, Any]] = {}
        halted: str | None = None
        for name in order:
            step = step_map[name]
            unmet = [dependency for dependency in step.depends_on
                     if dependency not in results or results[dependency]["status"] != "completed"]
            if unmet:
                results[name] = {"name": name, "status": "skipped", "output": None,
                                 "error": None, "duration_ms": 0.0, "attempts": 0,
                                 "recovered": False,
                                 "skipped_reason": f"dependency not completed: {', '.join(unmet)}"}
                continue
            context = {**dict(input_data), **step.params}
            if len(step.depends_on) == 1 and "input" not in context:
                context["input"] = results[step.depends_on[0]]["output"]
            for dependency in step.depends_on:
                context[dependency] = results[dependency]["output"]
            results[name] = self._execute(step, context)
            if results[name]["status"] == "failed":
                halted = results[name]["error"] or f"step {name} failed"
                break
        completed = sum(1 for item in results.values() if item["status"] == "completed")
        skipped = sum(1 for item in results.values() if item["status"] == "skipped")
        failed = sum(1 for item in results.values() if item["status"] == "failed")
        status = "failed" if halted is not None or failed else "completed"
        output: Any = None
        if status == "completed":
            depended_on = {dependency for step in steps for dependency in step.depends_on}
            sinks = [step.name for step in steps if step.name not in depended_on]
            completed_sinks = [name for name in sinks
                               if name in results and results[name]["status"] == "completed"]
            if len(sinks) == 1:
                output = results[sinks[0]]["output"] if sinks[0] in completed_sinks else None
            elif completed_sinks:
                output = {name: results[name]["output"] for name in completed_sinks}
        return {"status": status, "workflow_id": workflow_id, "results": results,
                "output": output, "errors": [halted] if halted is not None else [],
                "summary": {"total": len(steps), "completed": completed,
                            "skipped": skipped, "failed": failed}}


_BH_STAGES = ("planner", "recon", "analyzer", "reporter")
_BH_HOST = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
                      r"(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$")
_BH_SEVERITY = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
_BH_RULES: dict[str, tuple[str, str, float, str]] = {
    "missing-auth": ("Endpoint lacks authentication", "critical", 0.92,
                     "Require authenticated sessions and deny anonymous access by default."),
    "exposed-admin": ("Administrative interface is externally reachable", "high", 0.88,
                      "Restrict administrative paths to a private network or VPN allowlist."),
    "open-directory": ("Directory listing is exposed", "high", 0.8,
                       "Disable directory indexes and serve only explicit allowlisted files."),
    "debug-mode": ("Debug mode is enabled", "medium", 0.85,
                   "Disable debug mode in deployed environments and rotate diagnostic secrets."),
    "outdated-version": ("Component version is outdated", "medium", 0.7,
                         "Upgrade to a supported release and track version advisories."),
    "cors-wildcard": ("Permissive CORS policy", "medium", 0.75,
                      "Replace wildcard origins with an explicit trusted-origin allowlist."),
    "insecure-cookie": ("Cookie missing secure attributes", "medium", 0.78,
                        "Set Secure, HttpOnly, and SameSite attributes on session cookies."),
    "verbose-error": ("Verbose error output leaked", "low", 0.8,
                      "Return generic error pages and log stack traces internally only."),
}


def _bh_diag(code: str, message: str, index: int | None = None) -> dict[str, Any]:
    return {"code": code, "message": message, "index": index}


def _bh_target(target: Any) -> tuple[str | None, list[dict[str, Any]]]:
    if not isinstance(target, str):
        return None, [_bh_diag("INVALID_TARGET", "target must be a string")]
    cleaned = target.strip().lower().rstrip(".")
    if not cleaned or len(cleaned) > 253:
        return None, [_bh_diag("INVALID_TARGET", "target must be 1-253 characters")]
    if "://" in cleaned or "/" in cleaned or any(char.isspace() for char in cleaned):
        return None, [_bh_diag("INVALID_TARGET", "target must be a bare hostname")]
    if not _BH_HOST.fullmatch(cleaned):
        return None, [_bh_diag("INVALID_TARGET", "target is not a valid hostname")]
    return cleaned, []


def _ref_bh_plan(target: Any, *, authorized: Any = True,
                 scope: Sequence[Any] | None = None) -> dict[str, Any]:
    """Validate scope and authorization and describe the assessment plan."""
    normalized, errors = _bh_target(target)
    if normalized is None:
        return {"ok": False, "status": "invalid", "target": None, "scope": [], "stages": [],
                "signal_rules": [], "diagnostics": errors,
                "reason": errors[0]["message"] if errors else None}
    if scope is None:
        hosts = [normalized]
    elif isinstance(scope, (str, bytes)) or not isinstance(scope, Sequence) or not scope:
        return {"ok": False, "status": "invalid", "target": normalized, "scope": [], "stages": [],
                "signal_rules": [],
                "diagnostics": [_bh_diag("INVALID_SCOPE", "scope must be a non-empty list")],
                "reason": "scope must be a non-empty list"}
    else:
        hosts, scope_errors = [], []
        for index, entry in enumerate(scope):
            host, host_errors = _bh_target(entry)
            if host is None:
                scope_errors.append(_bh_diag("INVALID_SCOPE_ENTRY", host_errors[0]["message"], index))
            elif host not in hosts:
                hosts.append(host)
        if scope_errors:
            return {"ok": False, "status": "invalid", "target": normalized, "scope": [],
                    "stages": [], "signal_rules": [], "diagnostics": scope_errors,
                    "reason": scope_errors[0]["message"]}
    if not isinstance(authorized, bool):
        return {"ok": False, "status": "invalid", "target": normalized, "scope": hosts,
                "stages": [], "signal_rules": [],
                "diagnostics": [_bh_diag("INVALID_AUTHORIZATION", "authorized must be a boolean")],
                "reason": "authorized must be a boolean"}
    if not authorized:
        return {"ok": False, "status": "refused", "target": normalized, "scope": hosts,
                "stages": [], "signal_rules": [],
                "diagnostics": [_bh_diag("NOT_AUTHORIZED", "target is not authorized")],
                "reason": "target is not authorized"}
    return {"ok": True, "status": "planned", "target": normalized, "authorized": True,
            "scope": hosts, "stages": list(_BH_STAGES), "signal_rules": sorted(_BH_RULES),
            "max_observations": 1000, "diagnostics": []}


def _ref_bh_recon(target: Any, observations: Any = None, *,
                  scope: Sequence[Any] | None = None, authorized: Any = True
                  ) -> dict[str, Any]:
    """Validate observations and filter them to the authorized scope."""
    planned = _ref_bh_plan(target, authorized=authorized, scope=scope)
    if not planned["ok"]:
        return {"ok": False, "status": planned["status"], "target": planned["target"],
                "assets": [], "excluded": [], "diagnostics": planned["diagnostics"],
                "reason": planned["reason"]}
    resolved, scope_hosts = planned["target"], planned["scope"]
    if observations is None:
        observations = []
    if isinstance(observations, (str, bytes)) or not isinstance(observations, Sequence):
        return {"ok": False, "status": "invalid", "target": resolved, "assets": [],
                "excluded": [],
                "diagnostics": [_bh_diag("INVALID_OBSERVATIONS", "observations must be a list")],
                "reason": "observations must be a list"}
    if len(observations) > 1000:
        return {"ok": False, "status": "invalid", "target": resolved, "assets": [],
                "excluded": [],
                "diagnostics": [_bh_diag("TOO_MANY_OBSERVATIONS", "observation limit exceeded")],
                "reason": "observation limit exceeded"}
    assets, excluded, diagnostics = [], [], []
    for index, raw in enumerate(observations):
        if not isinstance(raw, Mapping):
            diagnostics.append(_bh_diag("INVALID_OBSERVATION", "observation must be a mapping", index))
            continue
        endpoint = raw.get("endpoint")
        if not isinstance(endpoint, str) or not endpoint.strip() or len(endpoint.strip()) > 512:
            diagnostics.append(_bh_diag("INVALID_ENDPOINT", "endpoint must be a non-empty string", index))
            continue
        endpoint = endpoint.strip()
        declared = raw.get("host")
        if declared is not None:
            host, host_errors = _bh_target(declared)
        elif "://" in endpoint:
            authority = endpoint.split("://", 1)[1].split("/", 1)[0]
            host, host_errors = _bh_target(authority.split("@")[-1].split(":", 1)[0])
        else:
            host, host_errors = _bh_target(resolved if endpoint.startswith("/")
                                           else endpoint.split("/", 1)[0].split(":", 1)[0])
        if host is None:
            diagnostics.append(_bh_diag("INVALID_HOST", host_errors[0]["message"], index))
            continue
        raw_tags = raw.get("tags", [])
        if (isinstance(raw_tags, (str, bytes)) or not isinstance(raw_tags, Sequence)
                or len(raw_tags) > 20 or any(not isinstance(tag, str) or not tag.strip()
                                             for tag in raw_tags)):
            diagnostics.append(_bh_diag("INVALID_TAGS", "tags must be a list of strings", index))
            continue
        technology = raw.get("technology", "")
        if technology is not None and not isinstance(technology, str):
            diagnostics.append(_bh_diag("INVALID_TECHNOLOGY", "technology must be a string or null", index))
            continue
        normalized = {"endpoint": endpoint, "host": host,
                      "tags": sorted({tag.strip().lower() for tag in raw_tags}),
                      "technology": (technology or "").strip()[:120], "observation_index": index}
        if any(host == entry or host.endswith("." + entry) for entry in scope_hosts):
            assets.append(normalized)
        else:
            excluded.append({"endpoint": endpoint, "host": host, "index": index})
    if diagnostics:
        return {"ok": False, "status": "invalid", "target": resolved, "assets": [],
                "excluded": excluded, "diagnostics": diagnostics,
                "reason": diagnostics[0]["message"]}
    assets.sort(key=lambda item: (item["endpoint"], item["observation_index"]))
    return {"ok": True, "status": "recon_complete", "target": resolved, "assets": assets,
            "excluded": excluded, "diagnostics": []}


def _ref_bh_analyze(assets: Any) -> dict[str, Any]:
    """Convert normalized asset tags into deduplicated severity-ranked findings."""
    if isinstance(assets, (str, bytes)) or not isinstance(assets, Sequence):
        return {"ok": False, "status": "invalid", "findings": [],
                "stats": {"assets": 0, "findings": 0, "by_severity": {}},
                "diagnostics": [_bh_diag("INVALID_ASSETS", "assets must be a list")]}
    diagnostics, found = [], []
    seen: set[tuple[str, str]] = set()
    for index, asset in enumerate(assets):
        if (not isinstance(asset, Mapping) or not isinstance(asset.get("endpoint"), str)
                or not asset["endpoint"].strip()):
            diagnostics.append(_bh_diag("INVALID_ASSET", "asset requires endpoint", index))
            continue
        raw_tags = asset.get("tags", [])
        if isinstance(raw_tags, (str, bytes)) or not isinstance(raw_tags, Sequence):
            diagnostics.append(_bh_diag("INVALID_ASSET", "asset tags must be a list", index))
            continue
        for raw_tag in raw_tags:
            if not isinstance(raw_tag, str):
                diagnostics.append(_bh_diag("INVALID_ASSET", "asset tag must be a string", index))
                continue
            tag, endpoint = raw_tag.strip().lower(), asset["endpoint"].strip()
            rule = _BH_RULES.get(tag)
            if rule is None or (endpoint, tag) in seen:
                continue
            seen.add((endpoint, tag))
            title, severity, confidence, remediation = rule
            found.append({"rule": tag, "title": title, "severity": severity,
                          "confidence": confidence, "endpoint": endpoint,
                          "evidence": f"Observation tag '{tag}' matched at {endpoint}",
                          "remediation": remediation})
    if diagnostics:
        return {"ok": False, "status": "invalid", "findings": [],
                "stats": {"assets": len(assets), "findings": 0, "by_severity": {}},
                "diagnostics": diagnostics}
    found.sort(key=lambda item: (_BH_SEVERITY[item["severity"]], item["endpoint"], item["rule"]))
    findings = [{"id": f"F-{number:03d}", **finding}
                for number, finding in enumerate(found, start=1)]
    counts = {severity: 0 for severity in _BH_SEVERITY}
    for finding in findings:
        counts[finding["severity"]] += 1
    return {"ok": True, "status": "analyzed", "findings": findings,
            "stats": {"assets": len(assets), "findings": len(findings),
                      "by_severity": {key: value for key, value in counts.items() if value}},
            "diagnostics": []}


def _ref_bh_report(target: Any, findings: Any, generated_at: str | None = None
                   ) -> dict[str, Any]:
    """Aggregate findings into counts and a deterministic Markdown report."""
    normalized, target_errors = _bh_target(target)
    if normalized is None:
        return {"ok": False, "status": "invalid", "target": None,
                "summary": {"total": 0, "by_severity": {}}, "findings": [], "markdown": "",
                "diagnostics": target_errors}
    if isinstance(findings, (str, bytes)) or not isinstance(findings, Sequence):
        return {"ok": False, "status": "invalid", "target": normalized,
                "summary": {"total": 0, "by_severity": {}}, "findings": [], "markdown": "",
                "diagnostics": [_bh_diag("INVALID_FINDINGS", "findings must be a list")]}
    diagnostics, clean = [], []
    for index, finding in enumerate(findings):
        if (not isinstance(finding, Mapping) or finding.get("severity") not in _BH_SEVERITY
                or not isinstance(finding.get("title"), str) or not finding["title"].strip()
                or not isinstance(finding.get("endpoint"), str) or not finding["endpoint"].strip()):
            diagnostics.append(_bh_diag("INVALID_FINDING", "finding is malformed", index))
            continue
        clean.append(dict(finding))
    if diagnostics:
        return {"ok": False, "status": "invalid", "target": normalized,
                "summary": {"total": 0, "by_severity": {}}, "findings": [], "markdown": "",
                "diagnostics": diagnostics}
    clean.sort(key=lambda item: (_BH_SEVERITY[item["severity"]], str(item.get("endpoint", "")),
                                 str(item.get("rule", item.get("title", "")))))
    counts = {severity: 0 for severity in _BH_SEVERITY}
    for finding in clean:
        counts[finding["severity"]] += 1
    by_severity = {key: value for key, value in counts.items() if value}
    lines = [f"# Security Assessment Report: {normalized}", ""]
    if generated_at:
        lines.extend([f"Generated: {generated_at}", ""])
    lines.extend(["## Summary", "", f"- Total findings: {len(clean)}"])
    lines.extend(f"- {severity.title()}: {counts[severity]}"
                 for severity in _BH_SEVERITY if counts[severity])
    lines.extend(["", "## Findings"])
    if not clean:
        lines.extend(["", "No findings were confirmed from the supplied observations."])
    for index, finding in enumerate(clean, start=1):
        lines.extend(["", f"### {index}. [{finding['severity'].upper()}] {finding.get('title', 'Finding')}",
                      "", f"- Rule: `{finding.get('rule', 'unspecified')}`",
                      f"- Endpoint: `{finding['endpoint']}`",
                      f"- Confidence: {finding.get('confidence', 'n/a')}",
                      f"- Evidence: {finding.get('evidence', 'not provided')}",
                      f"- Remediation: {finding.get('remediation', 'review manually')}"])
    return {"ok": True, "status": "reported", "target": normalized,
            "summary": {"total": len(clean), "by_severity": by_severity},
            "findings": clean, "markdown": "\n".join(lines) + "\n", "diagnostics": []}


class _Clock:
    """Simple deterministic numeric clock for embedded handlers."""

    def __init__(self, start: float = 0.0) -> None:
        self.now = float(start)

    def __call__(self) -> float:
        return self.now


def simulate_scenario(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic ten-module scenario lifecycle and return a structured outcome."""
    if options is not None and not isinstance(options, Mapping):
        raise SystemError("options must be a mapping or None")
    supplied = dict(options or {})
    unknown = sorted(set(supplied) - ALLOWED_OPTION_KEYS)
    if unknown:
        raise SystemError(f"unknown option keys: {', '.join(unknown)}")
    settings = {**DEFAULT_OPTIONS, **supplied}
    operator, subject, target = settings["operator"], settings["subject"], settings["target"]
    goal, client_id, authorized = settings["goal"], settings["client_id"], settings["authorized"]
    outcome_result: dict[str, Any] = {}
    trace: list[dict[str, Any]] = []
    errors: list[str] = []
    runtime_diagnostics: list[dict[str, str]] = []
    current = {"module": SYSTEM_ID, "capability": "orchestrate"}

    def record(module: str, capability: str, status: str = "ok", **details: Any) -> None:
        trace.append({"step": f"{module}.{capability}", "module": module,
                      "capability": capability, "status": status, **details})

    def fail(module: str, capability: str, status: str, code: str, message: str,
             diagnostics: Sequence[Mapping[str, Any]] = ()) -> dict[str, Any]:
        record(module, capability, status, error=message, code=code)
        diagnostic = Diagnostic("error", code, message, module)
        runtime_diagnostics.append(diagnostic.to_dict())
        errors.append(diagnostic.format())
        for item in diagnostics:
            runtime_diagnostics.append(Diagnostic(
                "error", str(item.get("code", "DIAGNOSTIC")),
                str(item.get("message", "")), module).to_dict())
        return {"status": status, "settings": settings, "result": outcome_result,
                "trace": trace, "errors": errors, "diagnostics": runtime_diagnostics}

    try:
        current = {"module": "hello", "capability": "greet"}
        greeting = _ref_greet(operator, style="standard", now=FIXED_NOW)
        outcome_result["hello"] = {"greeting": greeting["greeting"],
                                   "timestamp": greeting["timestamp"], "name": greeting["name"],
                                   "style": greeting["style"], "ok": greeting["ok"]}
        if not greeting["ok"]:
            return fail("hello", "greet", "error", "HELLO_VALIDATION_FAILED",
                        "operator greeting failed validation", greeting["diagnostics"])
        record("hello", "greet", greeting=greeting["greeting"], timestamp=greeting["timestamp"])

        current = {"module": "authentication", "capability": "generate_token"}
        auth = _ReferenceAuthenticator("scenario-system-demo-signing-key-2026",
                                       clock=lambda: FIXED_NOW)
        tokens = auth.generate_token(subject, {"role": "operator"})
        auth_result: dict[str, Any] = {
            "token_type": tokens["token_type"], "expires_in": tokens["expires_in"],
            "refresh_expires_in": tokens["refresh_expires_in"],
            "access_segments": len(tokens["access_token"].split("."))}
        outcome_result["authentication"] = auth_result
        record("authentication", "generate_token", token_type=tokens["token_type"],
               expires_in=tokens["expires_in"])
        current = {"module": "authentication", "capability": "validate_token"}
        access_claims = auth.validate_token(tokens["access_token"], expected_type="access")
        if access_claims is None:
            return fail("authentication", "validate_token", "error", "TOKEN_INVALID",
                        "generated access token did not validate")
        tampered = auth.explain_token(
            tokens["access_token"][:-1] + ("x" if tokens["access_token"][-1] != "x" else "y"))
        auth_result["access"] = {"valid": True, "subject": access_claims["sub"],
                                 "type": access_claims["type"], "issuer": access_claims["iss"],
                                 "role": access_claims.get("role")}
        auth_result["tampered_rejected"] = tampered["valid"] is False
        record("authentication", "validate_token", subject=access_claims["sub"],
               type=access_claims["type"], tampered_rejected=tampered["valid"] is False)
        current = {"module": "authentication", "capability": "refresh_access_token"}
        refreshed = auth.refresh_access_token(tokens["refresh_token"])
        if refreshed is None:
            return fail("authentication", "refresh_access_token", "error", "REFRESH_INVALID",
                        "refresh token did not rotate")
        refreshed_claims = auth.validate_token(refreshed["access_token"], expected_type="access")
        auth_result["refresh"] = {"rotated": True,
                                  "subject": refreshed_claims["sub"] if refreshed_claims else None}
        record("authentication", "refresh_access_token", rotated=True,
               subject=refreshed_claims["sub"] if refreshed_claims else None)
        current = {"module": "authentication", "capability": "hash_password"}
        demo_password = "scenario-demo-passphrase-2026"
        encoded = _ref_hash_password(demo_password)
        auth_result["password"] = {"scheme": "pbkdf2_sha256", "iterations": 10_000,
                                   "salt_length": 32}
        record("authentication", "hash_password", scheme="pbkdf2_sha256", iterations=10_000)
        current = {"module": "authentication", "capability": "verify_password"}
        verified = _ref_verify_password(demo_password, encoded)
        rejected = _ref_verify_password("wrong-passphrase", encoded)
        auth_result["password"].update({"verified": verified, "wrong_password_rejected": not rejected})
        if not verified or rejected:
            return fail("authentication", "verify_password", "error", "PASSWORD_VERIFY_FAILED",
                        "password verification contract violated")
        record("authentication", "verify_password", verified=True, wrong_password_rejected=True)

        current = {"module": "memory-system", "capability": "store"}
        memory = _ReferenceMemory(clock=_Clock(1000.0))
        profile = {"name": greeting["name"], "role": "platform engineer",
                   "focus": "deterministic release checks"}
        memory.store("operator_profile", profile, namespace="scenario")
        memory.store("release_notes", {"steps": ["verify", "observe", "rollback"]},
                     namespace="scenario")
        memory_result: dict[str, Any] = {"stored_keys": ["operator_profile", "release_notes"]}
        outcome_result["memory-system"] = memory_result
        record("memory-system", "store", namespace="scenario",
               keys=["operator_profile", "release_notes"])
        current = {"module": "memory-system", "capability": "retrieve"}
        retrieved = memory.retrieve("operator_profile", namespace="scenario")
        if retrieved != profile:
            return fail("memory-system", "retrieve", "error", "MEMORY_RETRIEVE_MISMATCH",
                        "stored profile could not be retrieved")
        memory_result["retrieved"] = retrieved
        record("memory-system", "retrieve", key="operator_profile")
        current = {"module": "memory-system", "capability": "search"}
        matches = memory.search("platform engineer", namespace="scenario", top_k=3)
        if not matches:
            return fail("memory-system", "search", "error", "MEMORY_SEARCH_EMPTY",
                        "similarity search returned no matches")
        memory_result["search"] = matches
        record("memory-system", "search", query="platform engineer", hits=len(matches),
               top_key=matches[0]["key"])
        current = {"module": "memory-system", "capability": "list_keys"}
        keys_before = memory.list_keys(namespace="scenario")
        memory_result["keys_before_delete"] = keys_before
        record("memory-system", "list_keys", phase="before_delete", keys=keys_before)
        current = {"module": "memory-system", "capability": "delete"}
        deleted = memory.delete("release_notes", namespace="scenario")
        memory_result["deleted"] = deleted
        record("memory-system", "delete", key="release_notes", deleted=deleted)
        current = {"module": "memory-system", "capability": "list_keys"}
        keys_after = memory.list_keys(namespace="scenario")
        memory_result["keys_after_delete"] = keys_after
        record("memory-system", "list_keys", phase="after_delete", keys=keys_after)

        current = {"module": "prompt-engine", "capability": "register"}
        prompts = _ReferencePromptEngine()
        prompts.register(_PromptTemplate(
            "scenario.brief", system="You are a careful release assistant.",
            user="Summarize {{topic}} for {{audience}} in {{tone}} tone.",
            required_variables=("topic", "audience"), defaults={"tone": "concise"}))
        record("prompt-engine", "register", template_id="scenario.brief")
        current = {"module": "prompt-engine", "capability": "render"}
        rendered = prompts.render(
            "scenario.brief", {"topic": goal, "audience": greeting["name"]},
            examples=[{"input": "raw release notes", "output": "short risk summary"}],
            chain_of_thought=True)
        prompt_result: dict[str, Any] = {"template_id": "scenario.brief",
                                         "rendered": rendered["rendered"],
                                         "token_estimate": rendered["token_estimate"]}
        outcome_result["prompt-engine"] = prompt_result
        record("prompt-engine", "render", template_id="scenario.brief",
               token_estimate=rendered["token_estimate"])
        current = {"module": "prompt-engine", "capability": "interpolate"}
        interpolated = prompts.interpolate("Operator {{name}} is preparing {{goal}}.",
                                           {"name": greeting["name"], "goal": goal})
        prompt_result["interpolated"] = interpolated
        record("prompt-engine", "interpolate", text=interpolated)
        current = {"module": "prompt-engine", "capability": "list_templates"}
        templates = prompts.list_templates()
        prompt_result["templates"] = templates
        record("prompt-engine", "list_templates", templates=templates)

        current = {"module": "rag-module", "capability": "chunk"}
        chunk_sample = _ref_chunk(
            "scenario knowledge base supports deterministic release checks across every module",
            chunk_size=10, overlap=3)
        record("rag-module", "chunk", chunks=len(chunk_sample), chunk_size=10, overlap=3)
        current = {"module": "rag-module", "capability": "index"}
        rag = _ReferenceRAG()
        documents = [
            "Scenarios compose hello, authentication, memory, prompts, retrieval, planning, "
            "pipelines, security, and workflows into one deterministic release lifecycle.",
            "Authentication issues signed tokens and verifies passwords while security scanning "
            "redacts credentials before records reach a workflow.",
            "Memory stores operator preferences and RAG retrieves relevant release notes so "
            "prompt rendering stays grounded."]
        indexed = rag.index(documents, chunk_size=50, overlap=10)
        stats_before = rag.stats()
        record("rag-module", "index", documents=len(documents), chunks=indexed)
        current = {"module": "rag-module", "capability": "query"}
        hits = rag.query("deterministic release lifecycle", top_k=2)
        if not hits:
            return fail("rag-module", "query", "error", "RAG_QUERY_EMPTY",
                        "retrieval returned no chunks for the demo query")
        rag_result: dict[str, Any] = {
            "sample_chunks": len(chunk_sample), "indexed_chunks": indexed,
            "stats_before_clear": stats_before,
            "query": {"text": "deterministic release lifecycle", "hits": hits}}
        outcome_result["rag-module"] = rag_result
        record("rag-module", "query", query="deterministic release lifecycle", hits=len(hits),
               top_doc=hits[0]["doc_id"])
        current = {"module": "rag-module", "capability": "clear"}
        rag.clear()
        stats_after = rag.stats()
        rag_result.update({"cleared": True, "stats_after_clear": stats_after})
        record("rag-module", "clear", remaining_chunks=stats_after["chunks"])

        current = {"module": "task-planner", "capability": "add_task"}
        planner = _ReferencePlanner()
        for args in (
            ("scope", "Confirm release scope and success criteria", [], "critical", "small"),
            ("design", "Design the scenario pipeline and data contracts", ["scope"], "high", "medium"),
            ("implement", "Implement module handlers and system wiring", ["design"], "high", "large"),
            ("verify", "Run validation, tests, and security gates", ["implement"], "critical", "medium"),
            ("publish", "Publish the verified release notes", ["verify"], "medium", "small"),
        ):
            planner.add_task(*args)
        planner_result: dict[str, Any] = {"task_count": len(planner.tasks),
                                          "task_ids": sorted(planner.tasks),
                                          "validation_errors": []}
        outcome_result["task-planner"] = planner_result
        record("task-planner", "add_task", tasks=len(planner.tasks))
        current = {"module": "task-planner", "capability": "validate"}
        validation_errors = planner.validate()
        planner_result["validation_errors"] = validation_errors
        if validation_errors:
            return fail("task-planner", "validate", "error", "PLANNER_INVALID",
                        "task graph failed validation")
        record("task-planner", "validate", errors=0)
        current = {"module": "task-planner", "capability": "topological_sort"}
        order = planner.topological_sort()
        planner_result["order"] = order
        record("task-planner", "topological_sort", order=order)
        current = {"module": "task-planner", "capability": "critical_path"}
        critical = planner.critical_path()
        planner_result["critical_path"] = critical
        record("task-planner", "critical_path", path=critical)
        current = {"module": "task-planner", "capability": "plan"}
        plan_result = planner.plan(goal, max_depth=5)
        if not plan_result["ok"]:
            return fail("task-planner", "plan", "error", "PLANNER_PLAN_FAILED",
                        "; ".join(plan_result["errors"]))
        planner_result["plan"] = {key: plan_result[key] for key in (
            "ok", "goal", "order", "critical_path", "total_effort", "total_effort_units",
            "max_depth_used", "tasks")}
        record("task-planner", "plan", order=plan_result["order"],
               total_effort_units=plan_result["total_effort_units"])

        current = {"module": "data-pipeline", "capability": "extract"}
        pipeline = _ReferencePipeline(clock=iter([1.0, 1.125]).__next__)
        raw_records = [
            {"name": "  Ada Lovelace ", "email": " ADA@SCENARIO.EXAMPLE ", "age": "36"},
            {"name": " Grace Hopper ", "email": "GRACE@SCENARIO.EXAMPLE", "age": "47"},
            {"name": " Ada Lovelace ", "email": " ADA@SCENARIO.EXAMPLE ", "age": "36"}]
        extracted = pipeline.extract("list", raw_records)
        record("data-pipeline", "extract", source_type="list", records=len(extracted))
        current = {"module": "data-pipeline", "capability": "register_transform"}
        pipeline.register_transform(
            "normalize_email",
            lambda record: {**record, "email": str(record.get("email", "")).strip().lower()}
            if isinstance(record, Mapping) else record)
        record("data-pipeline", "register_transform", name="normalize_email")
        current = {"module": "data-pipeline", "capability": "apply_transforms"}
        transform_names = ["strip", "to_int", "normalize_email", "deduplicate"]
        transformed, dead_letter = pipeline.apply_transforms(extracted, transform_names)
        if not transformed or dead_letter:
            return fail("data-pipeline", "apply_transforms", "error", "PIPELINE_TRANSFORM_FAILED",
                        "transform chain produced an unexpected dead letter")
        schema = {"required": ["name", "email", "age"],
                  "types": {"name": "str", "email": "str", "age": "int"},
                  "patterns": {"email": r"^[^@\s]+@[^@\s]+\.[^@\s]+$"},
                  "min_length": {"name": 2}}
        record("data-pipeline", "apply_transforms", input_records=len(extracted),
               output_records=len(transformed), dead_letter=0)
        current = {"module": "data-pipeline", "capability": "validate_schema"}
        valid_records, schema_errors = pipeline.validate_schema(transformed, schema)
        if schema_errors or len(valid_records) != len(transformed):
            return fail("data-pipeline", "validate_schema", "error", "PIPELINE_SCHEMA_FAILED",
                        "transformed records failed schema validation")
        record("data-pipeline", "validate_schema", valid=len(valid_records), errors=0)
        current = {"module": "data-pipeline", "capability": "run"}
        run_result = pipeline.run("list", raw_records, transforms=transform_names,
                                  schema=schema, target="operator_directory")
        if not run_result["ok"]:
            return fail("data-pipeline", "run", "error", "PIPELINE_RUN_FAILED",
                        "pipeline run did not complete successfully")
        outcome_result["data-pipeline"] = {
            "extracted": len(extracted), "transformed": transformed, "dead_letter": dead_letter,
            "valid_records": len(valid_records), "schema_errors": schema_errors,
            "custom_transforms": ["normalize_email"],
            "run": {"ok": run_result["ok"], "valid": run_result["valid"],
                    "records": run_result["records"], "target": run_result["target"],
                    "summary": run_result["summary"]}}
        record("data-pipeline", "run", summary=run_result["summary"])

        current = {"module": "security-scanner", "capability": "scan_secrets"}
        security = _ReferenceSecurity(clock=_Clock(0.0))
        scan_text = f"deploy key {'AKIA' + 'Z7Q7Q7Q7Q7Q7Q7Q7'} and api_key={'Q7' * 12}"
        findings = security.scan_secrets(scan_text)
        rules = sorted({item["rule"] for item in findings})
        if rules != ["AWS Access Key", "Generic API Key"]:
            return fail("security-scanner", "scan_secrets", "error", "SECURITY_SCAN_MISSED",
                        "expected synthetic credentials were not detected")
        record("security-scanner", "scan_secrets", findings=len(findings), rules=rules)
        current = {"module": "security-scanner", "capability": "sanitize"}
        cleaned = security.sanitize("Hello\x00\x01  World\n\n\n\nNext\tline", max_length=40)
        if cleaned != "Hello World\n\nNext line":
            return fail("security-scanner", "sanitize", "error", "SECURITY_SANITIZE_FAILED",
                        "sanitizer output did not match expected normalization")
        record("security-scanner", "sanitize", sanitized=cleaned)
        current = {"module": "security-scanner", "capability": "check_policy"}
        policy = {"deny": [{"pattern": r"\bDROP\s+TABLE\b",
                            "reason": "Destructive SQL statement", "severity": "critical"}],
                  "allow": [r"^[\w\s.,:;'-]+$"]}
        violations = security.check_policy("DROP TABLE audit_log; -- should be blocked", policy)
        if not any(item["type"] == "deny" for item in violations):
            return fail("security-scanner", "check_policy", "error", "SECURITY_POLICY_MISSED",
                        "deny policy did not trigger for destructive SQL")
        record("security-scanner", "check_policy", violations=len(violations), denied=True)
        current = {"module": "security-scanner", "capability": "rate_limit"}
        limits = [security.rate_limit(client_id, window_sec=60, max_requests=2) for _ in range(3)]
        if [item["allowed"] for item in limits] != [True, True, False]:
            return fail("security-scanner", "rate_limit", "error", "SECURITY_RATE_LIMIT_FAILED",
                        "sliding-window rate limiter returned unexpected admissions")
        outcome_result["security-scanner"] = {
            "scan_findings": [{"rule": item["rule"], "severity": item["severity"],
                               "redacted": item["redacted"]} for item in findings],
            "sanitized": cleaned, "policy_violations": violations, "rate_limit": limits}
        record("security-scanner", "rate_limit", allowed=2, denied=1,
               retry_after_sec=limits[-1]["retry_after_sec"])

        current = {"module": "data-workflow", "capability": "register_handler"}
        workflows = _ReferenceWorkflowEngine(clock=lambda: 0.0)
        workflows.register_handler("wrap", lambda **context: f"[{context.get('input', '')}]")
        record("data-workflow", "register_handler", name="wrap")
        current = {"module": "data-workflow", "capability": "define"}
        steps = [
            _Step(name="draft", handler="upper", params={"input": "scenario release ready"}),
            _Step(name="decorate", handler="wrap", depends_on=("draft",)),
            _Step(name="measure", handler="length", depends_on=("decorate",))]
        workflows.define("scenario-release", steps)
        record("data-workflow", "define", workflow_id="scenario-release", steps=len(steps))
        current = {"module": "data-workflow", "capability": "validate"}
        workflow_errors = workflows.validate("scenario-release")
        if workflow_errors:
            return fail("data-workflow", "validate", "error", "WORKFLOW_INVALID",
                        "; ".join(workflow_errors))
        record("data-workflow", "validate", errors=0)
        current = {"module": "data-workflow", "capability": "run"}
        workflow_run = workflows.run("scenario-release")
        if workflow_run["status"] != "completed" or workflow_run["output"] != len("[SCENARIO RELEASE READY]"):
            return fail("data-workflow", "run", "error", "WORKFLOW_RUN_FAILED",
                        f"workflow finished with status {workflow_run['status']}")
        outcome_result["data-workflow"] = {
            "workflow_id": "scenario-release", "validation_errors": [],
            "status": workflow_run["status"], "output": workflow_run["output"],
            "summary": workflow_run["summary"],
            "steps": {name: {"status": item["status"], "output": item["output"],
                             "attempts": item["attempts"]}
                      for name, item in workflow_run["results"].items()}}
        record("data-workflow", "run", status=workflow_run["status"],
               output=workflow_run["output"], summary=workflow_run["summary"])

        current = {"module": "bug-hunter", "capability": "plan"}
        bh_plan = _ref_bh_plan(target, authorized=authorized, scope=[target])
        if not bh_plan["ok"]:
            blocked = "refused" if bh_plan["status"] == "refused" else "error"
            return fail("bug-hunter", "plan", blocked, "ASSESSMENT_BLOCKED",
                        bh_plan.get("reason") or "assessment plan failed", bh_plan["diagnostics"])
        record("bug-hunter", "plan", target=bh_plan["target"], scope=bh_plan["scope"],
               stages=bh_plan["stages"])
        current = {"module": "bug-hunter", "capability": "recon"}
        host = bh_plan["target"]
        observations = [
            {"endpoint": f"https://api.{host}/admin",
             "tags": ["exposed-admin", "missing-auth"], "technology": "nginx"},
            {"endpoint": f"https://{host}/debug",
             "tags": ["debug-mode", "verbose-error"], "technology": "python"},
            {"endpoint": "https://outside.invalid/leak",
             "tags": ["open-directory"], "technology": "unknown"}]
        recon = _ref_bh_recon(host, observations, scope=[host], authorized=True)
        if not recon["ok"]:
            return fail("bug-hunter", "recon", "error", "RECON_FAILED",
                        recon.get("reason") or "reconnaissance failed", recon["diagnostics"])
        record("bug-hunter", "recon", assets=len(recon["assets"]),
               excluded=len(recon["excluded"]))
        current = {"module": "bug-hunter", "capability": "analyze"}
        analysis = _ref_bh_analyze(recon["assets"])
        if not analysis["ok"]:
            return fail("bug-hunter", "analyze", "error", "ANALYSIS_FAILED",
                        "finding analysis failed", analysis["diagnostics"])
        record("bug-hunter", "analyze", findings=len(analysis["findings"]),
               by_severity=analysis["stats"]["by_severity"])
        current = {"module": "bug-hunter", "capability": "report"}
        assessment = _ref_bh_report(host, analysis["findings"], generated_at=FIXED_NOW_ISO)
        if not assessment["ok"]:
            return fail("bug-hunter", "report", "error", "REPORT_FAILED",
                        "assessment report failed", assessment["diagnostics"])
        record("bug-hunter", "report", findings=assessment["summary"]["total"],
               by_severity=assessment["summary"]["by_severity"],
               markdown_lines=len(assessment["markdown"].splitlines()))
        outcome_result["bug-hunter"] = {
            "plan": {"target": bh_plan["target"], "scope": bh_plan["scope"],
                     "stages": bh_plan["stages"], "signal_rules": bh_plan["signal_rules"]},
            "recon": {"assets": len(recon["assets"]), "excluded": recon["excluded"]},
            "analyze": {"stats": analysis["stats"], "findings": analysis["findings"]},
            "report": {"summary": assessment["summary"], "markdown": assessment["markdown"]}}
    except (SystemError, ValueError) as exc:
        return fail(current["module"], current["capability"], "error", "HANDLER_ERROR",
                    f"{type(exc).__name__}: {exc}")
    return {"status": "ok", "settings": settings, "result": outcome_result, "trace": trace,
            "errors": errors, "diagnostics": runtime_diagnostics}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    diagnostics = [item.to_dict() for item in report.diagnostics]
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": list(report.edges),
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": diagnostics, "errors": errors, "warnings": warnings}
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        diagnostic = Diagnostic("error", "INVALID_PAYLOAD", "payload must be an object")
        result.update({"status": "error", "reason": "invalid payload",
                       "diagnostics": diagnostics + [diagnostic.to_dict()],
                       "errors": errors + [diagnostic.format()]})
        return result
    options = dict(payload or {})
    unknown = sorted(set(options) - ALLOWED_OPTION_KEYS)
    if unknown:
        diagnostic = Diagnostic("error", "INVALID_PAYLOAD",
                                f"unknown payload keys: {', '.join(unknown)}")
        result.update({"status": "error", "reason": "unknown payload keys",
                       "diagnostics": diagnostics + [diagnostic.to_dict()],
                       "errors": errors + [diagnostic.format()], "payload": options})
        return result
    try:
        outcome = simulate_scenario(options)
    except SystemError as exc:
        diagnostic = Diagnostic("error", "INVALID_REQUEST", str(exc))
        result.update({"status": "error", "reason": "invalid demo options",
                       "diagnostics": diagnostics + [diagnostic.to_dict()],
                       "errors": errors + [diagnostic.format()], "payload": options})
        return result
    result.update({"status": outcome["status"], "result": outcome["result"],
                   "trace": outcome["trace"], "payload": options,
                   "diagnostics": diagnostics + list(outcome["diagnostics"]),
                   "errors": errors + list(outcome["errors"])})
    if outcome["status"] != "ok":
        result["reason"] = "scenario step did not complete"
    return result
```

## Tests

### Input

```yaml
mode: demo
```

### Expected

```yaml
status: ok
module_count: 10
```

```python
EXPECTED_ORDER = [
    "hello", "authentication", "memory-system", "prompt-engine", "rag-module",
    "task-planner", "data-pipeline", "security-scanner", "data-workflow", "bug-hunter",
]


def test_composition_and_modes():
    report = validate_composition()
    assert report.ok, [item.format() for item in report.diagnostics]
    assert report.modules == tuple(MODULES)
    assert list(report.order) == EXPECTED_ORDER and len(report.order) == 10
    assert len(report.edges) == 9 and list(report.capabilities) == CAPABILITIES
    assert report.dependencies["bug-hunter"] == ("data-workflow",)
    assert report.dependencies["hello"] == ()
    assert CAPABILITIES == sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES))
    assert len(CAPABILITIES) == 41 and "orchestrate" in CAPABILITIES
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["modules"] == MODULES
    assert validated["capabilities"] == CAPABILITIES
    assert validated["edges"] == EDGES
    assert validated["dependencies"]["memory-system"] == ["authentication"]
    inv = validated["inventory"]
    assert inv == inventory() and inv["count"] == 10 and inv["order"] == EXPECTED_ORDER
    assert inv["shared_capabilities"] == {
        "plan": ["bug-hunter", "task-planner"],
        "run": ["data-pipeline", "data-workflow"],
        "validate": ["data-workflow", "task-planner"]}
    assert inv["capabilities"]["plan"] == ["bug-hunter", "task-planner"]
    assert [item["id"] for item in inv["modules"]] == MODULES
    assert inv["modules"][0]["outputs"] == [
        "ok", "greeting", "timestamp", "name", "style", "template_used", "diagnostics"]
    other = run_system("inventory")
    assert other["status"] == "ok" and other["mode"] == "inventory"
    assert other["inventory"] == inv


def test_registry_and_shared_capabilities():
    duplicate = COMPONENTS + (COMPONENTS[0],)
    assert "DUPLICATE_MODULE_ID" in {item.code for item in validate_registry(duplicate)}
    broken = (ScenarioModuleSpec("broken", " ", "", "", (), (), (), ()),)
    codes = {item.code for item in validate_registry(broken)}
    assert {"EMPTY_MODULE_NAME", "EMPTY_MODULE_TYPE", "EMPTY_CONTRACT",
            "EMPTY_GUARANTEES", "EMPTY_CAPABILITIES", "EMPTY_INPUTS",
            "EMPTY_OUTPUTS"} <= codes
    blank = (ScenarioModuleSpec("blank", "B", "module", "c", (" ",), (" ",),
                                (" ",), (" ",)),)
    assert {"EMPTY_FIELD", "EMPTY_CAPABILITY"} <= {item.code for item in validate_registry(blank)}
    repeated = (ScenarioModuleSpec("r", "R", "module", "c", ("g",), ("x", "x"),
                                   ("i",), ("o",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {item.code for item in validate_registry(repeated)}
    unknown = (ScenarioModuleSpec("a", "A", "module", "c", ("g",), ("a1",), ("i",), ("o",),
                                  requires=("ghost",)),)
    assert "UNKNOWN_REQUIREMENT" in {item.code for item in validate_registry(unknown)}
    own = (ScenarioModuleSpec("self", "S", "module", "c", ("g",), ("s1",), ("i",), ("o",),
                              requires=("self", "self")),)
    assert {"SELF_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= {
        item.code for item in validate_registry(own)}
    owners = capability_owners()
    assert owners["plan"] == ("bug-hunter", "task-planner")
    assert owners["validate"] == ("data-workflow", "task-planner")
    assert owners["run"] == ("data-pipeline", "data-workflow")
    assert sorted(shared_capabilities()) == ["plan", "run", "validate"]
    assert capability_owners(tuple(reversed(COMPONENTS))) == owners
    assert validate_registry() == []
    shared = (
        ScenarioModuleSpec("alpha", "Alpha", "module", "c", ("g",),
                           ("common", "alpha_only"), ("i",), ("o",)),
        ScenarioModuleSpec("beta", "Beta", "module", "c", ("g",),
                           ("common", "beta_only"), ("i",), ("o",), requires=("alpha",)),
    )
    assert validate_registry(shared) == []
    assert capability_owners(shared)["common"] == ("alpha", "beta")
    report = validate_composition(shared, (("alpha", "beta"),))
    assert report.ok and report.order == ("alpha", "beta")


def test_graph_failure_modes_and_order():
    known = {"a", "b"}
    edge_codes = {item.code for item in validate_edges(
        (("a", "missing"), ("missing", "b"), ("a", "a"), ("a", "b"), ("a", "b")), known)}
    assert {"DANGLING_EDGE_TARGET", "DANGLING_EDGE_SOURCE", "SELF_EDGE",
            "DUPLICATE_EDGE"} <= edge_codes
    assert {item.code for item in validate_edges(("bad", ("a",)), known)} == {"MALFORMED_EDGE"}
    cyclic = (
        ScenarioModuleSpec("a", "A", "module", "c", ("g",), ("a1",), ("i",), ("o",),
                           requires=("b",)),
        ScenarioModuleSpec("b", "B", "module", "c", ("g",), ("b1",), ("i",), ("o",),
                           requires=("a",)),
    )
    order, diagnostics = topological_order(cyclic, ())
    assert order == ()
    assert {"MODULE_CYCLE", "UNORDERED_MODULE"} <= {item.code for item in diagnostics}
    report = validate_composition(cyclic, ())
    assert not report.ok and "MODULE_CYCLE" in {item.code for item in report.diagnostics}
    independent = (
        ScenarioModuleSpec("a", "A", "module", "c", ("g",), ("a1",), ("i",), ("o",)),
        ScenarioModuleSpec("b", "B", "module", "c", ("g",), ("b1",), ("i",), ("o",)),
    )
    edge_cycle = validate_composition(independent, (("a", "b"), ("b", "a")))
    assert not edge_cycle.ok and "MODULE_CYCLE" in {item.code for item in edge_cycle.diagnostics}
    self_edge = validate_composition(independent, (("a", "a"),))
    assert not self_edge.ok and "SELF_EDGE" in {item.code for item in self_edge.diagnostics}
    assert list(topological_order()[0]) == EXPECTED_ORDER
    assert topological_order() == topological_order()
    tilted = (
        ScenarioModuleSpec("charlie", "C", "module", "c", ("g",), ("c1",), ("i",), ("o",)),
        ScenarioModuleSpec("alpha", "A", "module", "c", ("g",), ("a1",), ("i",), ("o",)),
        ScenarioModuleSpec("bravo", "B", "module", "c", ("g",), ("b1",), ("i",), ("o",)),
    )
    assert list(topological_order(tilted, ())[0]) == ["alpha", "bravo", "charlie"]
    assert list(topological_order(tuple(reversed(tilted)), ())[0]) == [
        "alpha", "bravo", "charlie"]


def test_demo_end_to_end_and_determinism():
    result = run_system("demo")
    assert result["status"] == "ok" and result["errors"] == []
    assert result["diagnostics"] == [] and result["payload"] == {}
    outcome = result["result"]
    assert set(outcome) == set(MODULES)
    assert {step["module"] for step in result["trace"]} == set(MODULES)
    invoked = {(step["module"], step["capability"]) for step in result["trace"]}
    for module in COMPONENTS:
        for capability in module.capabilities:
            assert (module.id, capability) in invoked, (module.id, capability)
    assert len(result["trace"]) == 42
    assert outcome["hello"]["greeting"] == "Hello, Ada!"
    assert outcome["hello"]["timestamp"] == "2026-01-01T12:00:00+00:00"
    auth = outcome["authentication"]
    assert auth["token_type"] == "Bearer" and auth["access"]["valid"]
    assert auth["access"]["subject"] == "user-42" and auth["access"]["role"] == "operator"
    assert auth["tampered_rejected"] and auth["refresh"]["rotated"]
    assert auth["password"]["verified"] and auth["password"]["wrong_password_rejected"]
    memory = outcome["memory-system"]
    assert memory["retrieved"]["role"] == "platform engineer"
    assert memory["search"][0]["key"] == "operator_profile"
    assert memory["keys_before_delete"] == ["operator_profile", "release_notes"]
    assert memory["keys_after_delete"] == ["operator_profile"] and memory["deleted"]
    prompt = outcome["prompt-engine"]
    assert "Release the scenario knowledge base safely" in prompt["rendered"]
    assert "Examples:" in prompt["rendered"] and prompt["rendered"].endswith("Step 1:")
    assert prompt["templates"] == ["scenario.brief"]
    assert prompt["interpolated"].startswith("Operator Ada is preparing")
    rag = outcome["rag-module"]
    assert rag["indexed_chunks"] >= 3 and rag["query"]["hits"][0]["score"] > 0
    assert rag["cleared"] and rag["stats_after_clear"]["chunks"] == 0
    planner = outcome["task-planner"]
    assert planner["validation_errors"] == []
    assert planner["order"] == ["scope", "design", "implement", "verify", "publish"]
    assert planner["critical_path"] == planner["order"]
    assert planner["plan"]["ok"] and planner["plan"]["total_effort_units"] == 20
    pipeline = outcome["data-pipeline"]
    assert pipeline["extracted"] == 3 and pipeline["valid_records"] == 2
    assert pipeline["dead_letter"] == [] and pipeline["transformed"][0]["age"] == 36
    assert pipeline["transformed"][0]["email"] == "ada@scenario.example"
    assert pipeline["run"]["summary"]["total"] == 3
    assert pipeline["run"]["summary"]["valid"] == 2
    assert pipeline["run"]["summary"]["duration_ms"] == 125.0
    security = outcome["security-scanner"]
    assert {item["rule"] for item in security["scan_findings"]} == {
        "AWS Access Key", "Generic API Key"}
    assert all("****" in item["redacted"] for item in security["scan_findings"])
    assert security["sanitized"] == "Hello World\n\nNext line"
    assert security["policy_violations"][0]["type"] == "deny"
    assert [item["allowed"] for item in security["rate_limit"]] == [True, True, False]
    assert security["rate_limit"][-1]["retry_after_sec"] == 60.0
    workflow = outcome["data-workflow"]
    assert workflow["status"] == "completed" and workflow["output"] == 24
    assert workflow["summary"] == {"total": 3, "completed": 3, "skipped": 0, "failed": 0}
    hunter = outcome["bug-hunter"]
    assert hunter["plan"]["target"] == "scenario.example"
    assert hunter["recon"]["excluded"] == [
        {"endpoint": "https://outside.invalid/leak", "host": "outside.invalid", "index": 2}]
    assert hunter["analyze"]["stats"]["findings"] == 4
    assert hunter["report"]["summary"]["by_severity"] == {
        "critical": 1, "high": 1, "medium": 1, "low": 1}
    assert hunter["report"]["markdown"].startswith(
        "# Security Assessment Report: scenario.example")
    assert run_system("demo") == result
    json.dumps(result, sort_keys=True)
    payload = {"operator": "Grace", "subject": "ops-7", "target": "api.scenario.example",
               "goal": "Ship deterministic release", "client_id": "client-7"}
    custom = run_system("demo", payload)
    assert custom["status"] == "ok" and custom["payload"] == payload
    assert custom["result"]["hello"]["greeting"] == "Hello, Grace!"
    assert custom["result"]["authentication"]["access"]["subject"] == "ops-7"
    assert custom["result"]["bug-hunter"]["report"]["markdown"].startswith(
        "# Security Assessment Report: api.scenario.example")
    assert run_system("demo", payload) == custom


def test_demo_failure_and_refusal_paths():
    for bad_mode in ("deploy", "", None, 3):
        try:
            run_system(bad_mode)
        except ValueError:
            pass
        else:
            raise AssertionError(f"unknown mode must be rejected: {bad_mode!r}")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    assert "INVALID_PAYLOAD" in bad_payload["errors"][0]
    unknown = run_system("demo", {"nope": 1})
    assert unknown["status"] == "error" and unknown["reason"] == "unknown payload keys"
    assert "unknown payload keys: nope" in unknown["errors"][0]
    bad_operator = run_system("demo", {"operator": "Ada\nLovelace"})
    assert bad_operator["status"] == "error"
    assert bad_operator["errors"][0].startswith("[error] HELLO_VALIDATION_FAILED")
    assert any(item["code"] == "CONTROL_CHARACTER" for item in bad_operator["diagnostics"])
    refused = run_system("demo", {"authorized": False})
    assert refused["status"] == "refused" and "bug-hunter" not in refused["result"]
    assert refused["trace"][-1]["status"] == "refused"
    assert "ASSESSMENT_BLOCKED" in refused["errors"][0]
    bad_subject = run_system("demo", {"subject": ""})
    assert bad_subject["status"] == "error" and "HANDLER_ERROR" in bad_subject["errors"][0]
    for option, module in (("target", "bug-hunter"), ("goal", "task-planner"),
                           ("client_id", "security-scanner")):
        bad_value = "https://bad.example/path" if option == "target" else (
            "   " if option == "goal" else "bad\x00client")
        failed = run_system("demo", {option: bad_value})
        assert failed["status"] == "error" and failed["trace"][-1]["module"] == module
        assert failed["trace"][-1]["status"] == "error"


def test_reference_handlers_match_contracts():
    greeting = _ref_greet("Ada", now=FIXED_NOW)
    assert greeting["ok"] and greeting["greeting"] == "Hello, Ada!"
    assert not _ref_greet("Ada\nLovelace")["ok"] and not _ref_greet("", style="dramatic")["ok"]
    clock = {"now": FIXED_NOW}
    auth = _ReferenceAuthenticator("scenario-system-demo-signing-key-2026",
                                   access_ttl=10, clock=lambda: clock["now"])
    issued = auth.generate_token("user-1")
    assert auth.validate_token(issued["access_token"], expected_type="access")["sub"] == "user-1"
    assert auth.validate_token(issued["access_token"], expected_type="refresh") is None
    assert auth.validate_token(issued["access_token"][:-1] + "x") is None
    assert auth.explain_token(issued["refresh_token"], expected_type="access")["reason"] == "WRONG_TOKEN_TYPE"
    clock["now"] = datetime(2026, 1, 1, 12, 0, 20, tzinfo=timezone.utc)
    assert auth.explain_token(issued["access_token"])["reason"] == "TOKEN_EXPIRED"
    clock["now"] = datetime(2026, 2, 1, 12, 0, 0, tzinfo=timezone.utc)
    assert auth.refresh_access_token(issued["refresh_token"]) is None
    encoded = _ref_hash_password("demo-passphrase")
    assert _ref_verify_password("demo-passphrase", encoded)
    assert not _ref_verify_password("wrong-passphrase", encoded)
    memory = _ReferenceMemory(clock=_Clock(10.0))
    assert memory.store("k", {"text": "alpha beta"}, ttl=5)
    assert memory.retrieve("k") == {"text": "alpha beta"}
    assert memory.search("alpha", top_k=1)[0]["key"] == "k"
    assert memory.list_keys() == ["k"] and memory.delete("k") and memory.retrieve("k") is None
    memory.store("temp", "expire", ttl=-1)
    assert memory.retrieve("temp") is None
    prompts = _ReferencePromptEngine()
    template = _PromptTemplate("demo.tpl", user="Hello {{name}}", required_variables=("name",))
    assert prompts.register(template) == "demo.tpl"
    assert prompts.render("demo.tpl", {"name": "Ada"})["rendered"] == "Hello Ada"
    assert prompts.list_templates() == ["demo.tpl"]
    for call in (lambda: prompts.render("demo.tpl", {}), lambda: prompts.register(template),
                 lambda: prompts.interpolate("{{missing}}")):
        try:
            call()
        except SystemError:
            pass
        else:
            raise AssertionError("invalid prompt operation must fail")
    rag = _ReferenceRAG()
    assert len(_ref_chunk("a b c d e f g h i j k l", chunk_size=10, overlap=2)) >= 1
    assert rag.index(["alpha beta gamma", "delta epsilon zeta"], chunk_size=10, overlap=2) == 2
    assert rag.query("epsilon", top_k=1)[0]["doc_id"] == 1
    rag.clear()
    assert rag.stats() == {"chunks": 0, "vocab_size": 0, "documents": 0}
    planner = _ReferencePlanner()
    planner.add_task("a", "First", [], "high", "small")
    planner.add_task("b", "Second", ["a"], "critical", "large")
    assert planner.validate() == [] and planner.topological_sort() == ["a", "b"]
    assert planner.critical_path() == ["a", "b"] and planner.plan("goal", max_depth=2)["ok"]
    assert not planner.plan("goal", max_depth=1)["ok"]
    broken = _ReferencePlanner()
    broken.add_task("x", "X", ["y"])
    broken.add_task("y", "Y", ["x"])
    assert any("Circular" in item for item in broken.validate())
    pipeline = _ReferencePipeline()
    assert pipeline.extract("csv", "name,age\nAda,36\n") == [{"name": "Ada", "age": "36"}]
    transformed, dead = pipeline.apply_transforms([{"name": " Ada ", "age": "36"}],
                                                 ["strip", "to_int"])
    assert transformed == [{"name": "Ada", "age": 36}] and dead == []
    _, schema_errors = pipeline.validate_schema([{"name": 1}],
                                                {"required": ["name"], "types": {"name": "str"}})
    assert schema_errors and schema_errors[0]["errors"][0]["code"] == "TYPE_MISMATCH"
    try:
        pipeline.register_transform("strip", lambda record: record)
    except SystemError:
        pass
    else:
        raise AssertionError("built-in transform cannot be replaced")
    security = _ReferenceSecurity(clock=_Clock(0.0))
    assert security.sanitize("a\x00  b\n\n\n\nc") == "a b\n\nc"
    assert security.rate_limit("client", window_sec=60, max_requests=1)["allowed"]
    denied = security.rate_limit("client", window_sec=60, max_requests=1)
    assert not denied["allowed"] and denied["retry_after_sec"] == 60.0
    assert security.check_policy("bad word", {"deny": ["bad"]})[0]["type"] == "deny"
    workflows = _ReferenceWorkflowEngine(clock=lambda: 0.0)
    workflows.define("flow", [
        _Step(name="a", handler="upper", params={"input": "x"}),
        _Step(name="b", handler="length", depends_on=("a",)),
    ])
    assert workflows.validate("flow") == [] and workflows.run("flow")["output"] == 1
    try:
        workflows.register_handler("upper", lambda **kwargs: "nope")
    except SystemError:
        pass
    else:
        raise AssertionError("built-in handler cannot be replaced")
    workflows.define("cycle", [
        _Step(name="a", handler="passthrough", depends_on=("b",)),
        _Step(name="b", handler="passthrough", depends_on=("a",)),
    ])
    assert any("Circular" in item for item in workflows.validate("cycle"))
    assert not _ref_bh_plan("example.com", authorized=False)["ok"]
    recon = _ref_bh_recon("example.com", [
        {"endpoint": "https://example.com/a", "tags": ["debug-mode"]},
        {"endpoint": "https://other.invalid/b", "tags": ["open-directory"]},
    ], scope=["example.com"])
    assert recon["ok"] and len(recon["assets"]) == 1 and len(recon["excluded"]) == 1
    analyzed = _ref_bh_analyze(recon["assets"])
    assert analyzed["findings"][0]["id"] == "F-001"
    reported = _ref_bh_report("example.com", analyzed["findings"])
    assert reported["ok"] and "Debug mode is enabled" in reported["markdown"]
```

## Examples

```python
result = run_system("demo")
print(result["status"], len(result["modules"]), len(result["trace"]))
print(result["result"]["hello"]["greeting"], result["result"]["data-workflow"]["output"])
print(result["result"]["bug-hunter"]["report"]["summary"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["shared_capabilities"])
```

## Conformance

- The system composes exactly ten scenario modules and declares all dependencies in frontmatter.
- Descriptors carry contracts, guarantees, inputs, outputs, requirements, types, and versions.
- Duplicate ids, duplicate local capabilities, empty fields, unknown or self requirements,
  dangling, self, or duplicate edges, and cycles are diagnosed.
- Legitimate shared capabilities (`plan`, `validate`, `run`) are accepted and reported with
  deterministic sorted owner lists in ownership maps and inventory output.
- Topological order is deterministic and matches the documented scenario pipeline order.
- Demo mode exercises every module capability through embedded reference handlers with structured
  results, diagnostics, errors, and an ordered trace.
- Invalid modes raise `SystemError`; invalid payloads and blocked steps return structured errors.
- Every mode is deterministic, offline, stdlib-only, and free of network or filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Duplicate local capability | `DUPLICATE_LOCAL_CAPABILITY` | Remove the repeated capability |
| Empty descriptor field | `EMPTY_MODULE_ID` / `EMPTY_CONTRACT` / `EMPTY_FIELD` | Fill in required metadata |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference declared modules only |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Fix the edge source or target |
| Requirement or edge cycle | `MODULE_CYCLE` | Remove the edge closing the cycle |
| Invalid mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid payload or option | `INVALID_PAYLOAD` / `INVALID_REQUEST` | Provide supported keys and values |
| Invalid operator name | `HELLO_VALIDATION_FAILED` | Use a safe 1-64 character name |
| Unauthorized assessment | `ASSESSMENT_BLOCKED` | Set `authorized` to true for approved targets |
| Handler contract violation | `HANDLER_ERROR` | Inspect the trace and payload values |

## Quick Reference

- `MODULES`: module ids in registry (pipeline) order.
- `COMPONENTS`: descriptor metadata with contracts, guarantees, capabilities, inputs,
  outputs, requirements, types, and versions.
- `EDGES`: directed composition edges derived from module prerequisites.
- `CAPABILITIES`: sorted union of module and system capabilities.
- `capability_owners()` / `shared_capabilities()`: deterministic ownership maps.
- `validate_registry()` / `validate_edges()`: registry and edge diagnostics.
- `topological_order()` / `validate_composition()`: deterministic order and composition report.
- `inventory()`: module, capability, shared-owner, and order report.
- `simulate_scenario(options)` / `run_system(mode, payload)`: deterministic demo lifecycle.

## Related Modules

- [Hello](./modules/hello.mam)
- [Authentication Module](./modules/authentication.mam)
- [Memory Module](./modules/memory.mam)
- [Prompt Module](./modules/prompt.mam)
- [RAG Module](./modules/rag.mam)
- [Planner Module](./modules/planner.mam)
- [Data Pipeline Module](./modules/data_pipeline.mam)
- [Security Module](./modules/security.mam)
- [Workflow Module](./modules/workflow.mam)
- [BugHunter System](./modules/bug-hunter.mam)

## References

- [scenarios README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../../spec/SPEC.md)
- [MAM specification composition guide](../../../../plan-doc/full-mam.md)
