---
# MAM Metadata
id: examples-interface
name: Interface System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five versioned API interface contracts — paginated search,
  streaming events, resumable upload, batch operations, and command execution —
  into one validated system with registry metadata, deterministic graph checks,
  inventory reporting, and an end-to-end interface lifecycle demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - interface

dependencies:
  - name: example-interface
    version: ">=2.0.0"
  - name: example-batch-interface
    version: ">=2.0.0"
  - name: example-streaming-interface
    version: ">=2.0.0"
  - name: example-upload-interface
    version: ">=2.0.0"
  - name: example-command-interface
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

# Interface System

## Purpose

The Interface System is the composition root for the `interface` example folder. It wires five
independently useful API contracts into one deterministic lifecycle: paginated search for
request/response discovery, streaming events for ordered push delivery with resume cursors,
resumable upload for chunked transfer, batch operations for asynchronous item aggregation, and
command execution for idempotent long-running work.

Each module owns a distinct capability set and depends on the previous contract in the API
interface lifecycle chain (`command -> batch -> upload -> streaming -> interface`). The system
validates ids, unique capability ownership, contract metadata, version policy, requirements, and
an acyclic graph before exposing `validate`, `inventory`, and `demo` modes through `run_system(...)`.
The demo uses embedded reference handlers that follow the published contracts and records an
ordered trace of every lifecycle step with an injected deterministic clock.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options with optional `query` and `documents` |
| query | string | No | Non-empty search query; defaults to `interface` |
| documents | list | No | Search documents, each a mapping with `id` and `title` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when the composition and requested mode succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared interface ids in registry order |
| order | list | Deterministic dependency-respecting interface order |
| capabilities | list | Sorted union of interface and system capabilities |
| edges | list | Directed composition edges between interfaces |
| dependencies | object | Declared requirements for each interface |
| diagnostics | list | Structured validation and payload diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Contract metadata, guarantees, and capability ownership report |
| result | object | Structured end-to-end lifecycle result for demo mode |
| trace | list | Ordered lifecycle steps recorded in demo mode |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-interface` | Paginated Search Interface | Opaque cursors, version negotiation, strict validation | `search`, `describe`, `negotiate_version` |
| `example-streaming-interface` | Streaming Events Interface | Bounded buffers, cursor resume, injected-clock heartbeats | `open_stream`, `next_events`, `resume_stream`, `describe_stream` |
| `example-upload-interface` | Resumable Upload Interface | Ordered chunks, digests, completion verification, expiry | `create_upload`, `upload_chunk`, `complete_upload`, `upload_status` |
| `example-batch-interface` | Batch Operations Interface | Injected-clock states, item aggregation, reasoned cancellation | `submit_batch`, `batch_status`, `cancel_batch`, `describe_batch` |
| `example-command-interface` | Command Execution Interface | Request-id idempotency, derived clock state, cancellation | `execute_command`, `command_status`, `cancel_command`, `describe_commands` |

## Capabilities

### compose

Assemble the five interface descriptors with contracts, compatibility policies, guarantees, inputs,
outputs, requirements, and explicit lifecycle edges.

### inventory

Report interface count, deterministic order, contract metadata, guarantees, version policy, and
unique capability ownership as a structured inventory.

### orchestrate

Run a deterministic end-to-end API interface lifecycle across all five contracts with embedded
reference handlers, recording a numbered trace and structured per-interface results.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, capability ownership
conflicts, empty fields, invalid versions, unknown requirements, dangling/self/duplicate edges, and
cycles without running handlers.

## Rules

- Every interface id must be unique, stable, and non-empty.
- Every capability must have exactly one owning interface across the family.
- Every descriptor must declare a non-empty contract, valid semantic contract version, published
  majors, compatibility policy, at least one guarantee, capabilities, inputs, and outputs.
- Requirements and edges must reference declared interface ids, never unknown ids.
- An interface may not require itself and an edge may not target its own source.
- The composition graph must be acyclic and its topological order deterministic.
- The lifecycle dependency chain is `command -> batch -> upload -> streaming -> interface`; build
  order is the reverse: interface, streaming, upload, batch, command.
- Unsupported or malformed versions, unknown payload keys, and invalid demo inputs return
  structured errors, never partial results.
- Every mode is deterministic, offline, stdlib-only, and free of network or filesystem side effects.

## Workflow

```mermaid
flowchart LR
    Search[Paginated Search Interface] --> Stream[Streaming Events Interface]
    Stream --> Upload[Resumable Upload Interface]
    Upload --> Batch[Batch Operations Interface]
    Batch --> Command[Command Execution Interface]
    Command --> Trace[Lifecycle Demo and Trace]
```

## Python

```python
from __future__ import annotations

import base64
import binascii
import copy
import hashlib
import heapq
import json
import re
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Deque, Iterable, Mapping, Sequence

SYSTEM_ID = "examples-interface"
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_QUERY = "interface"
DEFAULT_DOCUMENTS = (
    {"id": "doc-01", "title": "Interface contract overview"},
    {"id": "doc-02", "title": "Streaming events interface"},
    {"id": "doc-03", "title": "Batch operations guide"},
    {"id": "doc-04", "title": "Runtime scheduling notes"},
    {"id": "doc-05", "title": "Upload interface reference"},
    {"id": "doc-06", "title": "Command execution interface"},
)


class SystemError(ValueError):
    """Raised when system input, mode, metadata, or a handler contract is violated."""


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def parse_version(version: Any) -> tuple[int, int, int]:
    """Parse MAJOR.MINOR.PATCH with non-negative integer parts."""
    if not isinstance(version, str):
        raise SystemError("version must be a string in MAJOR.MINOR.PATCH form")
    parts = version.strip().split(".")
    if len(parts) != 3 or not all(part.isdigit() for part in parts):
        raise SystemError(f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    return int(parts[0]), int(parts[1]), int(parts[2])


def _negotiate_version(requested: Any, supported: tuple[str, ...] = ("1.0",)) -> tuple[str | None, list[str]]:
    """Resolve a requested version to a supported major or return structured errors."""
    if not isinstance(requested, str) or not requested.strip():
        return None, ["version must be a non-empty string"]
    try:
        major = int(requested.strip().split(".")[0])
    except ValueError:
        return None, [f"malformed version {requested!r}"]
    served = next((value for value in supported if int(value.split(".")[0]) == major), None)
    return (served, []) if served else (None, [f"unsupported major version {major}"])


def _canonical_json(value: Any) -> str:
    """Validate strict JSON values and render canonical key-sorted JSON."""
    def check(item: Any) -> None:
        if isinstance(item, dict):
            for key, nested in item.items():
                if not isinstance(key, str):
                    raise SystemError("object keys must be strings")
                check(nested)
        elif isinstance(item, (list, tuple)):
            for nested in item:
                check(nested)
        elif not isinstance(item, (str, int, float, bool, type(None))):
            raise SystemError("value is not JSON-serializable")
    check(value)
    try:
        return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise SystemError(f"value is not strict JSON: {exc}") from exc


def _normalise_json(value: Any) -> Any:
    return json.loads(_canonical_json(value))


TOKEN_SEPARATORS = frozenset("._:-")
_META_KEY = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")


def _validate_token(value: Any, label: str, min_len: int, max_len: int) -> list[str]:
    """Validate an ASCII identifier with optional isolated separators."""
    if not isinstance(value, str):
        return [f"{label} must be a string"]
    if not min_len <= len(value) <= max_len:
        return [f"{label} must be between {min_len} and {max_len} characters"]
    errors: list[str] = []
    if any(not ((ch.isascii() and ch.isalnum()) or ch in TOKEN_SEPARATORS) for ch in value):
        errors.append(f"{label} allows only ASCII letters, digits, and . _ : -")
    if value[0] in TOKEN_SEPARATORS or value[-1] in TOKEN_SEPARATORS:
        errors.append(f"{label} must start and end with a letter or digit")
    if any(a in TOKEN_SEPARATORS and b in TOKEN_SEPARATORS for a, b in zip(value, value[1:])):
        errors.append(f"{label} must not contain consecutive separators")
    return errors


def _validate_metadata(metadata: Any, max_bytes: int = 2048) -> tuple[list[str], dict[str, Any]]:
    """Validate optional JSON metadata with at most 16 keys and a canonical byte bound."""
    if metadata is None:
        return [], {}
    if not isinstance(metadata, dict):
        return ["metadata must be a mapping"], {}
    errors: list[str] = []
    cleaned: dict[str, Any] = {}
    if len(metadata) > 16:
        errors.append("metadata allows at most 16 keys")
    for key, value in metadata.items():
        if not isinstance(key, str) or not _META_KEY.match(key):
            errors.append(f"metadata contains an invalid key: {key!r}")
            continue
        try:
            cleaned[key] = _normalise_json(value)
        except SystemError as exc:
            errors.append(f"metadata[{key!r}] is not strict JSON: {exc}")
    if not errors and len(_canonical_json(cleaned).encode("utf-8")) > max_bytes:
        errors.append(f"metadata canonical JSON allows at most {max_bytes} bytes")
    return errors, cleaned


def _envelope(ok: bool, code: str, errors: list[str] | None = None,
              version: str | None = "1.0", **extra: Any) -> dict[str, Any]:
    """Build the shared reference-handler response envelope."""
    payload: dict[str, Any] = {"ok": ok, "code": code, "contract": "1.0",
                               "requested_version": version, "errors": list(errors or [])}
    payload.update(extra)
    return payload


def _fail(code: str, message: str, version: str | None = "1.0", **extra: Any) -> dict[str, Any]:
    return _envelope(False, code, [message], version, **extra)


@dataclass
class DeterministicClock:
    """Monotonic deterministic clock in whole seconds for reference handlers."""

    current: int = 1_700_000_000

    def now(self) -> int:
        return self.current

    def advance(self, seconds: int = 1) -> int:
        if not _is_int(seconds) or seconds < 0:
            raise SystemError("advance seconds must be a non-negative integer")
        self.current += seconds
        return self.current


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or payload diagnostic."""

    severity: str
    code: str
    message: str
    source: str = SYSTEM_ID

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}


@dataclass(frozen=True)
class InterfaceSpec:
    """Static contract and wiring metadata for one composed interface module."""

    id: str
    name: str
    contract: str
    contract_version: str
    published_majors: tuple[int, ...]
    compatibility: str
    guarantees: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"


INTERFACES: tuple[InterfaceSpec, ...] = (
    InterfaceSpec(
        "example-interface", "Paginated Search Interface",
        "Versioned search contract with opaque cursor pagination and strict validation", "1.0.0", (1,),
        "Additive fields within major 1; breaking changes require a new major",
        ("Search responses carry items, next_cursor, total, page_size, version and has_more",
         "Cursors are opaque, validated before use and null only on the last page"),
        ("search", "describe", "negotiate_version"),
        ("query", "documents", "page_size", "cursor", "version"),
        ("items", "next_cursor", "total", "page_size", "version", "has_more"),
    ),
    InterfaceSpec(
        "example-streaming-interface", "Streaming Events Interface",
        "Versioned SSE contract with bounded buffers, cursor resume and injected-clock heartbeats", "1.0.0", (1,),
        "Additive frames and subscription fields within major 1; breaking changes bump major",
        ("Published frames receive monotonic server-assigned ids and validated data",
         "Expired cursors report first_available_id and resume_from without mutating state"),
        ("open_stream", "next_events", "resume_stream", "describe_stream"),
        ("stream", "buffer_size", "heartbeat_interval_seconds", "last_event_id", "event", "data", "retry", "version"),
        ("subscription", "events", "cursor", "pending_events", "backpressure", "heartbeat"),
        requires=("example-interface",),
    ),
    InterfaceSpec(
        "example-upload-interface", "Resumable Upload Interface",
        "Versioned chunked upload contract with ordered chunks, digests and sliding expiry", "1.0.0", (1,),
        "Additive session metadata within major 1; chunk contract changes bump major",
        ("Chunk offsets, sizes and digests are validated before stored bytes change",
         "Completion verifies the reassembled digest and reports missing chunk indexes"),
        ("create_upload", "upload_chunk", "complete_upload", "upload_status"),
        ("filename", "total_size", "chunk_size", "content_type", "algorithm", "expected_checksum",
         "ttl_seconds", "upload_id", "index", "offset", "data", "checksum", "version"),
        ("session", "chunk", "next_index", "computed_checksum", "checksum_verified", "diagnostics"),
        requires=("example-streaming-interface",),
    ),
    InterfaceSpec(
        "example-batch-interface", "Batch Operations Interface",
        "Versioned asynchronous batch contract with clock states, item aggregation and cancellation", "1.0.0", (1,),
        "Additive batch snapshot fields within major 1; state changes bump major",
        ("Batch ids identify one immutable request and duplicates return BATCH_EXISTS",
         "Cancellation records a required reason and keeps recorded results visible"),
        ("submit_batch", "batch_status", "cancel_batch", "describe_batch"),
        ("id", "items", "max_concurrency", "metadata", "reason", "version"),
        ("batch", "batch.state", "batch.status_description", "batch.results", "batch.cancellation", "code"),
        requires=("example-upload-interface",),
    ),
    InterfaceSpec(
        "example-command-interface", "Command Execution Interface",
        "Versioned long-running command contract with request-id idempotency and derived clock state", "1.0.0", (1,),
        "Additive command result fields within major 1; fingerprint rules bump major",
        ("The same request_id with the same fingerprint replays the original command",
         "Command state is derived from the injected clock and terminal states never change"),
        ("execute_command", "command_status", "cancel_command", "describe_commands"),
        ("request_id", "command", "parameters", "metadata", "command_id", "reason", "version"),
        ("command", "command.state", "command.result", "command.error", "command.cancellation", "replayed"),
        requires=("example-batch-interface",),
    ),
)

MODULES = tuple(spec.id for spec in INTERFACES)
EDGES = tuple((spec.requires[0], spec.id) for spec in INTERFACES if spec.requires)
INTERFACE_CAPABILITIES = tuple(sorted({cap for spec in INTERFACES for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(INTERFACE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated interface composition."""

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
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order),
                "capabilities": list(self.capabilities), "edges": [list(edge) for edge in self.edges],
                "dependencies": {key: list(value) for key, value in self.dependencies.items()},
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


def validate_registry(interfaces: Sequence[InterfaceSpec] = INTERFACES) -> list[Diagnostic]:
    """Validate ids, metadata, capabilities, ownership, and requirement references."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for spec in interfaces:
        if not isinstance(spec.id, str) or not spec.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_INTERFACE_ID", "interface id must be non-empty"))
            continue
        if spec.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_INTERFACE_ID", f"interface id {spec.id!r} is duplicated", spec.id))
        seen_ids.add(spec.id)
        if not isinstance(spec.name, str) or not spec.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_INTERFACE_NAME", f"interface {spec.id!r} must have a name", spec.id))
        if not isinstance(spec.contract, str) or not spec.contract.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT", f"interface {spec.id!r} must declare a contract", spec.id))
        try:
            major, _, _ = parse_version(spec.contract_version)
        except SystemError as exc:
            major = None
            diagnostics.append(Diagnostic("error", "INVALID_CONTRACT_VERSION", f"interface {spec.id!r}: {exc}", spec.id))
        if not spec.published_majors or any(not _is_int(item) or item < 0 for item in spec.published_majors):
            diagnostics.append(Diagnostic("error", "INVALID_PUBLISHED_MAJORS", f"interface {spec.id!r} has invalid published majors", spec.id))
        elif major is not None and major not in spec.published_majors:
            diagnostics.append(Diagnostic("error", "UNPUBLISHED_MAJOR", f"interface {spec.id!r} version major {major} is not published", spec.id))
        if not isinstance(spec.compatibility, str) or not spec.compatibility.strip():
            diagnostics.append(Diagnostic("error", "MISSING_COMPATIBILITY", f"interface {spec.id!r} must declare a compatibility policy", spec.id))
        if not spec.guarantees or any(not isinstance(item, str) or not item.strip() for item in spec.guarantees):
            diagnostics.append(Diagnostic("error", "MISSING_GUARANTEES", f"interface {spec.id!r} must declare guarantees", spec.id))
        if not spec.inputs or any(not isinstance(item, str) or not item.strip() for item in spec.inputs):
            diagnostics.append(Diagnostic("error", "EMPTY_INPUTS", f"interface {spec.id!r} must declare inputs", spec.id))
        if not spec.outputs or any(not isinstance(item, str) or not item.strip() for item in spec.outputs):
            diagnostics.append(Diagnostic("error", "EMPTY_OUTPUTS", f"interface {spec.id!r} must declare outputs", spec.id))
        if not spec.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES", f"interface {spec.id!r} must declare capabilities", spec.id))
        if len(set(spec.capabilities)) != len(spec.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY", f"interface {spec.id!r} repeats a capability", spec.id))
        for capability in spec.capabilities:
            owner = owners.get(capability)
            if owner is not None and owner != spec.id:
                diagnostics.append(Diagnostic("error", "CAPABILITY_CONFLICT",
                                               f"capability {capability!r} is owned by both {owner!r} and {spec.id!r}", spec.id))
            else:
                owners[capability] = spec.id
    known = {spec.id for spec in interfaces}
    for spec in interfaces:
        for requirement in spec.requires:
            if requirement == spec.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT", f"interface {spec.id!r} cannot require itself", spec.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"interface {spec.id!r} requires unknown {requirement!r}", spec.id))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known interface ids."""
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


def _adjacency(interfaces: Sequence[InterfaceSpec]) -> dict[str, set[str]]:
    known = {spec.id for spec in interfaces}
    adjacency: dict[str, set[str]] = {spec.id: set() for spec in interfaces}
    for spec in interfaces:
        for requirement in spec.requires:
            if requirement in known and requirement != spec.id:
                adjacency.setdefault(requirement, set()).add(spec.id)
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


def topological_order(interfaces: Sequence[InterfaceSpec] = INTERFACES) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic lexicographic topological order and cycle diagnostics."""
    adjacency = _adjacency(interfaces)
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
        diagnostics.append(Diagnostic("error", "INTERFACE_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_INTERFACE", f"interface {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(interfaces: Sequence[InterfaceSpec] = INTERFACES,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete interface composition and dependency graph."""
    diagnostics = validate_registry(interfaces)
    diagnostics.extend(validate_edges(edges, [spec.id for spec in interfaces]))
    order, order_diagnostics = topological_order(interfaces)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({cap for spec in interfaces for cap in spec.capabilities} | set(SYSTEM_CAPABILITIES)))
    dependencies = {spec.id: tuple(spec.requires) for spec in interfaces}
    return CompositionReport(status, tuple(spec.id for spec in interfaces), order, capabilities,
                             tuple(edges), dependencies, tuple(diagnostics))


def inventory(interfaces: Sequence[InterfaceSpec] = INTERFACES) -> dict[str, Any]:
    """Return a structured inventory of interface metadata and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for spec in interfaces:
        for capability in spec.capabilities:
            ownership.setdefault(capability, []).append(spec.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(interfaces)
    return {"count": len(interfaces), "order": list(order), "edges": [list(edge) for edge in EDGES],
            "interfaces": [{"id": spec.id, "name": spec.name, "contract": spec.contract,
                            "contract_version": spec.contract_version,
                            "published_majors": list(spec.published_majors),
                            "compatibility": spec.compatibility, "guarantees": list(spec.guarantees),
                            "capabilities": list(spec.capabilities), "inputs": list(spec.inputs),
                            "outputs": list(spec.outputs), "requires": list(spec.requires),
                            "version": spec.version} for spec in interfaces],
            "capabilities": dict(sorted(ownership.items()))}


class ReferenceSearch:
    """Stateless reference implementation of the paginated search contract."""

    def negotiate_version(self, requested: Any) -> str:
        served, errors = _negotiate_version(requested)
        if errors or served is None:
            raise SystemError(errors[0] if errors else "unsupported version")
        return served

    def describe(self) -> dict[str, Any]:
        return {"interface": "paginated-search", "current_version": "1.0", "supported_versions": ["1.0"],
                "defaults": {"page_size": 20, "cursor": None},
                "limits": {"min_page_size": 1, "max_page_size": 100},
                "response_fields": {"items": "list", "next_cursor": "string|null", "total": "number",
                                    "page_size": "number", "version": "string", "has_more": "boolean"},
                "compatibility": "additive within a major version; breaking changes bump the major"}

    def search(self, query: Any, documents: Any, page_size: Any = 20, cursor: Any = None,
               version: Any = "1.0") -> dict[str, Any]:
        served = self.negotiate_version(version)
        if not isinstance(query, str) or not query.strip():
            raise SystemError("query must be a non-empty string")
        if not _is_int(page_size) or not 1 <= page_size <= 100:
            raise SystemError("page_size must be an integer between 1 and 100")
        if not isinstance(documents, (list, tuple)):
            raise SystemError("documents must be a list of mappings")
        offset = 0
        if cursor is not None:
            if not isinstance(cursor, str) or not cursor.startswith("c1:"):
                raise SystemError("cursor is not a cursor issued by this interface")
            try:
                offset = int(cursor[3:])
            except ValueError as exc:
                raise SystemError("cursor does not encode a valid offset") from exc
            if offset < 0:
                raise SystemError("cursor offset must be non-negative")
        needle = query.strip().lower()
        matched = sorted(
            ({"id": item.get("id"), "title": item.get("title", "")}
             for item in documents
             if isinstance(item, Mapping) and isinstance(item.get("title", ""), str)
             and needle in item.get("title", "").lower()),
            key=lambda item: str(item["id"]),
        )
        page = [dict(item) for item in matched[offset: offset + page_size]]
        next_offset = offset + len(page)
        has_more = next_offset < len(matched)
        return {"items": page, "next_cursor": f"c1:{next_offset}" if has_more else None,
                "total": len(matched), "page_size": page_size, "version": served, "has_more": has_more}


STREAM_HEADERS = {"Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Contract-Version": "1.0"}
_EVENT_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")


@dataclass
class StreamState:
    """Retained history and monotonic id counter for one stream."""

    events: Deque[dict[str, Any]] = field(default_factory=lambda: deque(maxlen=1024))
    first_available_id: int = 1
    next_id: int = 1


@dataclass
class StreamSubscription:
    """Cursor, buffer bound and heartbeat timers for one active subscription."""

    id: str
    stream_id: str
    buffer_size: int
    heartbeat_interval_seconds: int
    cursor: int
    created_at: int
    last_activity_at: int
    last_heartbeat_at: int


class ReferenceStream:
    """In-memory reference broker for streaming events, resume cursors and heartbeats."""

    def __init__(self, clock: DeterministicClock) -> None:
        self.clock = clock
        self._streams: dict[str, StreamState] = {}
        self._subs: dict[str, StreamSubscription] = {}
        self._next_sub_id = 1

    @staticmethod
    def _parse_cursor(value: Any) -> tuple[int | None, str | None]:
        if not isinstance(value, str) or not value.isdigit() or (len(value) > 1 and value[0] == "0") or len(value) > 18:
            return None, "last_event_id must be a canonical non-negative integer string"
        return int(value), None

    def _resolve(self, stream: StreamState, value: Any) -> tuple[int | None, str | None, list[str]]:
        cursor, error = self._parse_cursor(value)
        if error:
            return None, "INVALID_CURSOR", [error]
        first, latest = stream.first_available_id, stream.next_id - 1
        if cursor < first - 1:
            return None, "CURSOR_EXPIRED", ["last_event_id is older than retained history"]
        if cursor > latest:
            return None, "INVALID_CURSOR", ["last_event_id is ahead of the latest event"]
        return cursor, None, []

    @staticmethod
    def _snapshot(sub: StreamSubscription, stream: StreamState) -> dict[str, Any]:
        pending = max(0, stream.next_id - 1 - sub.cursor)
        return {"id": sub.id, "stream": sub.stream_id, "state": "active", "cursor": str(sub.cursor),
                "last_event_id": str(sub.cursor) if sub.cursor > 0 else None, "buffer_size": sub.buffer_size,
                "heartbeat_interval_seconds": sub.heartbeat_interval_seconds, "created_at": sub.created_at,
                "last_activity_at": sub.last_activity_at, "pending_events": pending,
                "backpressure": pending > sub.buffer_size}

    def publish(self, stream_id: Any, frame_spec: Any) -> dict[str, Any]:
        """Validate and append one frame with a server-assigned monotonic id."""
        errors = _validate_token(stream_id, "stream", 3, 64)
        if errors:
            return _envelope(False, "INVALID_REQUEST", errors)
        if not isinstance(frame_spec, dict):
            return _envelope(False, "INVALID_FRAME", ["frame must be a mapping"])
        errors = [f"frame contains unknown field {key!r}" for key in sorted(set(frame_spec) - {"event", "data", "retry"})]
        event = frame_spec.get("event", "message")
        if not isinstance(event, str) or not _EVENT_NAME.match(event):
            errors.append("event must match [A-Za-z][A-Za-z0-9_.-]{0,63}")
        data: Any = None
        if "data" not in frame_spec:
            errors.append("data is required; use null for empty data")
        else:
            try:
                data = _normalise_json(frame_spec["data"])
            except SystemError as exc:
                errors.append(f"data is not strict JSON: {exc}")
        retry = frame_spec.get("retry")
        if retry is not None and (not _is_int(retry) or not 0 <= retry <= 300000):
            errors.append("retry must be null or an integer from 0 to 300000")
        if errors:
            return _envelope(False, "INVALID_FRAME", errors, diagnostics={"stream": stream_id})
        stream = self._streams.setdefault(stream_id, StreamState())
        if len(stream.events) == 1024:
            stream.first_available_id += 1
        frame = {"id": str(stream.next_id), "event": event, "data": data, "retry": retry}
        stream.events.append(frame)
        stream.next_id += 1
        return _envelope(True, "EVENT_PUBLISHED", event=copy.deepcopy(frame), stream=stream_id,
                         latest_id=frame["id"], first_available_id=str(stream.first_available_id),
                         history_size=len(stream.events))

    def open_stream(self, request: Any) -> dict[str, Any]:
        """Validate a subscription request and open an active stream subscription."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        allowed = {"stream", "buffer_size", "heartbeat_interval_seconds", "last_event_id", "version"}
        errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - allowed)]
        stream_id = request.get("stream")
        errors.extend(_validate_token(stream_id, "stream", 3, 64))
        buffer_size = request.get("buffer_size", 16)
        if not _is_int(buffer_size) or not 1 <= buffer_size <= 256:
            errors.append("buffer_size must be an integer between 1 and 256")
        heartbeat = request.get("heartbeat_interval_seconds", 15)
        if not _is_int(heartbeat) or not 1 <= heartbeat <= 300:
            errors.append("heartbeat_interval_seconds must be an integer between 1 and 300")
        if errors:
            return _envelope(False, "INVALID_REQUEST", errors, served)
        assert isinstance(stream_id, str)
        stream = self._streams.setdefault(stream_id, StreamState())
        last_event_id = request.get("last_event_id")
        if last_event_id is None:
            cursor = stream.first_available_id - 1
        else:
            cursor_value, code, cursor_errors = self._resolve(stream, last_event_id)
            if code or cursor_value is None:
                return _envelope(False, code or "INVALID_CURSOR", cursor_errors, served)
            cursor = cursor_value
        now = self.clock.now()
        sub_id = f"sub-{self._next_sub_id:04d}"
        self._next_sub_id += 1
        sub = StreamSubscription(sub_id, stream_id, buffer_size, heartbeat, cursor, now, now, now)
        self._subs[sub_id] = sub
        return _envelope(True, "STREAM_OPENED", version=served, subscription=self._snapshot(sub, stream),
                         headers=dict(STREAM_HEADERS))

    def _get_sub(self, subscription_id: Any, version: str) -> tuple[StreamSubscription | None, dict[str, Any] | None]:
        sub = self._subs.get(subscription_id) if isinstance(subscription_id, str) else None
        if sub is None:
            return None, _fail("SUBSCRIPTION_NOT_FOUND", f"no subscription exists with id {subscription_id!r}", version)
        return sub, None

    def next_events(self, subscription_id: Any, max_events: Any = None, version: Any = "1.0") -> dict[str, Any]:
        """Deliver up to max_events pending frames or one due heartbeat."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors, diagnostics={"requested_version": version})
        sub, failure = self._get_sub(subscription_id, served)
        if failure is not None:
            return failure
        assert sub is not None
        stream = self._streams[sub.stream_id]
        if sub.cursor < stream.first_available_id - 1:
            return _fail("CURSOR_EXPIRED", f"cursor {sub.cursor} is older than retained history", served,
                         diagnostics={"first_available_id": str(stream.first_available_id),
                                      "resume_from": str(stream.first_available_id - 1)})
        limit = sub.buffer_size if max_events is None else max_events
        if not _is_int(limit) or not 1 <= limit <= sub.buffer_size:
            return _envelope(False, "INVALID_REQUEST", [f"max_events must be an integer between 1 and {sub.buffer_size}"], served)
        now = self.clock.now()
        pending = [frame for frame in stream.events if int(frame["id"]) > sub.cursor]
        frames = [copy.deepcopy(frame) for frame in pending[:limit]]
        if frames:
            sub.cursor = int(frames[-1]["id"])
            sub.last_activity_at = sub.last_heartbeat_at = now
            remaining = max(0, stream.next_id - 1 - sub.cursor)
            return _envelope(True, "EVENTS", version=served, events=frames, cursor=str(sub.cursor),
                             pending_events=remaining, backpressure=remaining > sub.buffer_size,
                             heartbeat=False, retry_ms=None)
        if now - sub.last_heartbeat_at >= sub.heartbeat_interval_seconds:
            sub.last_activity_at = sub.last_heartbeat_at = now
            frame = {"id": str(sub.cursor), "event": "heartbeat", "retry": None,
                     "data": {"stream": sub.stream_id, "cursor": str(sub.cursor)}}
            return _envelope(True, "HEARTBEAT", version=served, events=[frame], cursor=str(sub.cursor),
                             pending_events=0, backpressure=False, heartbeat=True, retry_ms=None)
        return _envelope(True, "NO_EVENTS", version=served, events=[], cursor=str(sub.cursor), pending_events=0,
                         backpressure=False, heartbeat=False, retry_ms=None,
                         next_heartbeat_in_seconds=sub.heartbeat_interval_seconds - (now - sub.last_heartbeat_at))

    def resume_stream(self, subscription_id: Any, last_event_id: Any, buffer_size: Any = None,
                      heartbeat_interval_seconds: Any = None, version: Any = "1.0") -> dict[str, Any]:
        """Reposition an active subscription to a retained cursor and reset its timers."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        sub, failure = self._get_sub(subscription_id, served)
        if failure is not None:
            return failure
        assert sub is not None
        errors: list[str] = []
        new_buffer = sub.buffer_size if buffer_size is None else buffer_size
        if not _is_int(new_buffer) or not 1 <= new_buffer <= 256:
            errors.append("buffer_size must be an integer between 1 and 256")
        new_heartbeat = sub.heartbeat_interval_seconds if heartbeat_interval_seconds is None else heartbeat_interval_seconds
        if not _is_int(new_heartbeat) or not 1 <= new_heartbeat <= 300:
            errors.append("heartbeat_interval_seconds must be an integer between 1 and 300")
        if errors:
            return _envelope(False, "INVALID_REQUEST", errors, served)
        stream = self._streams[sub.stream_id]
        cursor, code, cursor_errors = self._resolve(stream, last_event_id)
        if code or cursor is None:
            return _envelope(False, code or "INVALID_CURSOR", cursor_errors, served)
        sub.cursor, sub.buffer_size, sub.heartbeat_interval_seconds = cursor, new_buffer, new_heartbeat
        now = self.clock.now()
        sub.last_activity_at = sub.last_heartbeat_at = now
        pending = max(0, stream.next_id - 1 - sub.cursor)
        return _envelope(True, "STREAM_RESUMED", version=served, subscription=self._snapshot(sub, stream),
                         resumed_from=str(sub.cursor), replayed_available=pending)


UPLOAD_ALGORITHMS = {"sha256": 64, "sha512": 128}
_UPLOAD_ID = re.compile(r"^upl-[0-9]{6,}$")
_HEX = re.compile(r"^[0-9a-f]+$")


def encode_chunk(data: bytes) -> str:
    """Encode raw bytes as strict base64 for reference upload chunks."""
    if not isinstance(data, (bytes, bytearray)):
        raise SystemError("data must be bytes")
    return base64.b64encode(bytes(data)).decode("ascii")


def chunk_checksum(data: bytes, algorithm: str = "sha256") -> str:
    """Return the lowercase hex digest of raw bytes under a supported algorithm."""
    if algorithm not in UPLOAD_ALGORITHMS:
        raise SystemError(f"unsupported checksum algorithm {algorithm!r}")
    if not isinstance(data, (bytes, bytearray)):
        raise SystemError("data must be bytes")
    return hashlib.new(algorithm, bytes(data)).hexdigest()


@dataclass
class UploadSession:
    id: str
    filename: str
    total_size: int
    chunk_size: int
    total_chunks: int
    algorithm: str
    expected_checksum: str | None
    ttl_seconds: int
    metadata: dict[str, Any]
    created_at: int
    updated_at: int
    expires_at: int
    state: str = "open"
    completed_at: int | None = None
    failed_at: int | None = None
    failure_reason: str | None = None
    computed_checksum: str | None = None
    chunks: list[dict[str, Any]] = field(default_factory=list)


class ReferenceUpload:
    """In-memory reference store for ordered, digest-checked, expiring upload sessions."""

    def __init__(self, clock: DeterministicClock) -> None:
        self.clock = clock
        self._sessions: dict[str, UploadSession] = {}
        self._next_id = 1

    def _refresh(self, session: UploadSession, now: int) -> None:
        if session.state == "open" and now >= session.expires_at:
            session.state = "expired"

    @staticmethod
    def _snapshot(session: UploadSession) -> dict[str, Any]:
        received = sum(chunk["size"] for chunk in session.chunks)
        next_index = len(session.chunks) if session.state == "open" and len(session.chunks) < session.total_chunks else None
        return {"id": session.id, "state": session.state, "filename": session.filename,
                "total_size": session.total_size, "chunk_size": session.chunk_size,
                "total_chunks": session.total_chunks, "algorithm": session.algorithm,
                "expected_checksum": session.expected_checksum, "checksum": session.computed_checksum,
                "received_chunks": [chunk["index"] for chunk in session.chunks],
                "received_bytes": received, "progress_percent": (received * 100) // session.total_size,
                "next_index": next_index, "missing_count": session.total_chunks - len(session.chunks),
                "chunks": [{"index": c["index"], "offset": c["offset"], "size": c["size"], "checksum": c["checksum"]}
                           for c in session.chunks],
                "created_at": session.created_at, "updated_at": session.updated_at,
                "expires_at": session.expires_at, "completed_at": session.completed_at,
                "failed_at": session.failed_at, "failure_reason": session.failure_reason,
                "metadata": copy.deepcopy(session.metadata)}

    @staticmethod
    def _hex_errors(value: Any, length: int, label: str) -> list[str]:
        if not isinstance(value, str) or len(value) != length or not _HEX.match(value):
            return [f"{label} must be {length} lowercase hexadecimal characters"]
        return []

    def _expired(self, session: UploadSession, version: str) -> dict[str, Any]:
        return _fail("UPLOAD_EXPIRED", f"upload session {session.id} expired at {session.expires_at}", version,
                     session=self._snapshot(session), diagnostics={"upload_id": session.id, "expired_at": session.expires_at})

    def create_upload(self, request: Any) -> dict[str, Any]:
        """Validate an upload declaration and create one open session."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        allowed = {"filename", "total_size", "chunk_size", "content_type", "algorithm",
                   "expected_checksum", "ttl_seconds", "metadata", "version"}
        errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - allowed)]
        filename: str | None = None
        if isinstance(request.get("filename"), str):
            trimmed = request["filename"].strip()
            if trimmed in (".", "..") or "/" in trimmed or "\\" in trimmed or not 1 <= len(trimmed) <= 128 or any(ord(c) < 32 or ord(c) == 127 for c in trimmed):
                errors.append("filename must be a plain name of 1 to 128 printable characters")
            else:
                filename = trimmed
        else:
            errors.append("filename must be a string")
        total_size, chunk_size = request.get("total_size"), request.get("chunk_size", 1024)
        if not _is_int(total_size) or not 1 <= total_size <= 16777216:
            errors.append("total_size must be an integer between 1 and 16777216")
        if not _is_int(chunk_size) or not 16 <= chunk_size <= 1048576:
            errors.append("chunk_size must be an integer between 16 and 1048576")
        total_chunks = 0
        if _is_int(total_size) and _is_int(chunk_size) and total_size > 0 and chunk_size > 0:
            total_chunks = (total_size + chunk_size - 1) // chunk_size
            if total_chunks > 4096:
                errors.append(f"upload requires {total_chunks} chunks; at most 4096 are allowed")
        algorithm = request.get("algorithm", "sha256")
        if algorithm not in UPLOAD_ALGORITHMS:
            errors.append("algorithm must be one of: sha256, sha512")
            algorithm = "sha256"
        expected_checksum = request.get("expected_checksum")
        if expected_checksum is not None:
            errors.extend(self._hex_errors(expected_checksum, UPLOAD_ALGORITHMS[algorithm], "expected_checksum"))
        ttl_seconds = request.get("ttl_seconds", 3600)
        if not _is_int(ttl_seconds) or not 60 <= ttl_seconds <= 86400:
            errors.append("ttl_seconds must be an integer between 60 and 86400")
        metadata_errors, metadata = _validate_metadata(request.get("metadata"))
        errors.extend(metadata_errors)
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        assert isinstance(filename, str) and _is_int(total_size) and _is_int(chunk_size) and _is_int(ttl_seconds)
        now = self.clock.now()
        session_id = f"upl-{self._next_id:06d}"
        self._next_id += 1
        session = UploadSession(session_id, filename, total_size, chunk_size, total_chunks, algorithm,
                                expected_checksum, ttl_seconds, metadata, now, now, now + ttl_seconds)
        self._sessions[session_id] = session
        return _envelope(True, "UPLOAD_CREATED", version=served, session=self._snapshot(session))

    def upload_chunk(self, request: Any) -> dict[str, Any]:
        """Validate and accept the next sequential chunk for an open session."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        upload_id = request.get("upload_id")
        errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - {"upload_id", "index", "offset", "data", "checksum", "version"})]
        if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
            errors.append("upload_id must match upl- followed by at least 6 digits")
        index, offset = request.get("index"), request.get("offset")
        if not _is_int(index) or index < 0:
            errors.append("index must be a non-negative integer")
        if not _is_int(offset) or offset < 0:
            errors.append("offset must be a non-negative integer")
        data, checksum = request.get("data"), request.get("checksum")
        if not isinstance(data, str) or not data:
            errors.append("data must be a non-empty base64 string")
        if not isinstance(checksum, str) or not checksum:
            errors.append("checksum must be a lowercase hexadecimal string")
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        assert isinstance(upload_id, str) and isinstance(data, str) and isinstance(checksum, str)
        session = self._sessions.get(upload_id)
        if session is None:
            return _fail("UPLOAD_NOT_FOUND", f"no upload session exists with id {upload_id!r}", served)
        now = self.clock.now()
        self._refresh(session, now)
        if session.state == "expired":
            return self._expired(session, served)
        snap = self._snapshot(session)
        if session.state == "completed":
            return _fail("UPLOAD_ALREADY_COMPLETED", "upload session is already completed", served, session=snap)
        if session.state == "failed":
            return _fail("UPLOAD_FAILED", "upload session failed checksum verification", served, session=snap)
        if not 0 <= index < session.total_chunks:
            return _fail("INVALID_INDEX", f"index must be between 0 and {session.total_chunks - 1}", served, session=snap)
        next_index = len(session.chunks)
        if index < next_index:
            existing = session.chunks[index]
            return _fail("DUPLICATE_CHUNK" if offset == existing["offset"] else "OVERLAP",
                         f"chunk {index} was already received" if offset == existing["offset"] else f"chunk {index} overlaps a received range",
                         served, session=snap)
        expected_offset = index * session.chunk_size
        if offset != expected_offset:
            return _fail("INVALID_OFFSET", f"offset for chunk {index} must be {expected_offset}", served, session=snap)
        if index > next_index:
            return _fail("OUT_OF_ORDER", f"expected chunk index {next_index}, got {index}", served, session=snap)
        try:
            raw = base64.b64decode(data, validate=True)
        except (binascii.Error, ValueError):
            return _fail("INVALID_REQUEST", "data must be valid strict base64", served, session=snap)
        expected_size = session.chunk_size if index < session.total_chunks - 1 else session.total_size - index * session.chunk_size
        if len(raw) != expected_size:
            return _fail("INVALID_CHUNK_SIZE", f"chunk {index} must decode to {expected_size} bytes, got {len(raw)}", served, session=snap)
        if self._hex_errors(checksum, UPLOAD_ALGORITHMS[session.algorithm], "checksum"):
            return _fail("INVALID_REQUEST", f"checksum must be {UPLOAD_ALGORITHMS[session.algorithm]} lowercase hexadecimal characters", served, session=snap)
        computed = hashlib.new(session.algorithm, raw).hexdigest()
        if computed != checksum:
            return _fail("CHECKSUM_MISMATCH", f"chunk {index} checksum does not match its decoded bytes", served,
                         session=snap, diagnostics={"computed_checksum": computed})
        session.chunks.append({"index": index, "offset": offset, "size": len(raw), "checksum": checksum, "data": raw})
        session.updated_at = now
        session.expires_at = now + session.ttl_seconds
        updated = self._snapshot(session)
        return _envelope(True, "UPLOAD_CHUNK_ACCEPTED", version=served, session=updated,
                         chunk={"index": index, "offset": offset, "size": len(raw), "checksum": checksum},
                         next_index=updated["next_index"])

    def complete_upload(self, request: Any) -> dict[str, Any]:
        """Verify all chunks and finalize an open upload session."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        upload_id = request.get("upload_id")
        errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - {"upload_id", "checksum", "version"})]
        if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
            errors.append("upload_id must match upl- followed by at least 6 digits")
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        assert isinstance(upload_id, str)
        session = self._sessions.get(upload_id)
        if session is None:
            return _fail("UPLOAD_NOT_FOUND", f"no upload session exists with id {upload_id!r}", served)
        now = self.clock.now()
        self._refresh(session, now)
        if session.state == "expired":
            return self._expired(session, served)
        snap = self._snapshot(session)
        if session.state == "completed":
            return _fail("UPLOAD_ALREADY_COMPLETED", "upload session is already completed", served, session=snap)
        if session.state == "failed":
            return _fail("UPLOAD_FAILED", "upload session failed checksum verification", served, session=snap)
        supplied = request.get("checksum")
        if supplied is not None:
            length_errors = self._hex_errors(supplied, UPLOAD_ALGORITHMS[session.algorithm], "checksum")
            if length_errors:
                return _envelope(False, "INVALID_REQUEST", served, length_errors)
            if session.expected_checksum is not None and supplied != session.expected_checksum:
                return _fail("INVALID_REQUEST", "checksum does not match the expected_checksum declared at creation", served, session=snap)
        if len(session.chunks) < session.total_chunks:
            missing = session.total_chunks - len(session.chunks)
            return _fail("UPLOAD_INCOMPLETE", f"upload has {len(session.chunks)} of {session.total_chunks} chunks", served,
                         session=snap, diagnostics={"missing_count": missing, "next_index": len(session.chunks)})
        expected = supplied if supplied is not None else session.expected_checksum
        digest = hashlib.new(session.algorithm, b"".join(chunk["data"] for chunk in session.chunks)).hexdigest()
        session.computed_checksum = digest
        if expected is not None and digest != expected:
            session.state, session.failed_at, session.updated_at = "failed", now, now
            session.failure_reason = "checksum mismatch"
            return _fail("CHECKSUM_MISMATCH", "reassembled upload does not match the expected checksum", served,
                         session=self._snapshot(session), diagnostics={"expected_checksum": expected, "computed_checksum": digest})
        session.state, session.completed_at, session.updated_at = "completed", now, now
        return _envelope(True, "UPLOAD_COMPLETED", version=served, session=self._snapshot(session),
                         checksum_verified=expected is not None, computed_checksum=digest)

    def upload_status(self, upload_id: Any, version: Any = "1.0") -> dict[str, Any]:
        """Return the current snapshot for an upload session, applying expiry."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
            return _envelope(False, "INVALID_REQUEST", [f"upload_id {upload_id!r} must match upl- followed by at least 6 digits"], served)
        session = self._sessions.get(upload_id)
        if session is None:
            return _fail("UPLOAD_NOT_FOUND", f"no upload session exists with id {upload_id!r}", served)
        self._refresh(session, self.clock.now())
        if session.state == "expired":
            return self._expired(session, served)
        return _envelope(True, "UPLOAD_FOUND", version=served, session=self._snapshot(session))


BATCH_TERMINAL = frozenset({"partial", "succeeded", "failed", "cancelled"})
BATCH_DESCRIPTIONS = {"queued": "Batch accepted and waiting for a worker.", "running": "Batch is executing items.",
                      "partial": "Batch finished with both succeeded and failed items.", "succeeded": "All batch items completed successfully.",
                      "failed": "Batch finished without any successful items.", "cancelled": "Batch was cancelled before completion."}


@dataclass
class BatchRecord:
    id: str
    items: list[dict[str, Any]]
    max_concurrency: int
    metadata: dict[str, Any]
    fingerprint: str
    created_at: int
    updated_at: int
    state: str = "queued"
    started_at: int | None = None
    finished_at: int | None = None
    cancelled_at: int | None = None
    cancellation_reason: str | None = None


class ReferenceBatch:
    """In-memory reference batch store with worker transitions and reasoned cancellation."""

    def __init__(self, clock: DeterministicClock) -> None:
        self.clock = clock
        self._batches: dict[str, BatchRecord] = {}

    @staticmethod
    def _snapshot(record: BatchRecord) -> dict[str, Any]:
        counts = {"pending": 0, "succeeded": 0, "failed": 0}
        results = []
        for item in record.items:
            counts[item["status"]] += 1
            results.append({"item_id": item["id"], "offset": item["offset"], "status": item["status"],
                            "output": copy.deepcopy(item["output"]), "error": copy.deepcopy(item["error"])})
        cancellation = ({"reason": record.cancellation_reason, "at": record.cancelled_at}
                        if record.cancelled_at is not None else None)
        return {"id": record.id, "state": record.state, "status_description": BATCH_DESCRIPTIONS[record.state],
                "fingerprint": record.fingerprint, "max_concurrency": record.max_concurrency,
                "metadata": copy.deepcopy(record.metadata), "created_at": record.created_at,
                "updated_at": record.updated_at, "started_at": record.started_at,
                "finished_at": record.finished_at, "items_total": len(record.items),
                "items_recorded": counts["succeeded"] + counts["failed"], "items_succeeded": counts["succeeded"],
                "items_failed": counts["failed"], "counts": counts, "results": results, "cancellation": cancellation}

    def submit_batch(self, request: Any) -> dict[str, Any]:
        """Validate a batch request envelope and enqueue one new batch."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        errors = [f"unknown request field {name!r}" for name in sorted(set(request) - {"id", "items", "max_concurrency", "metadata", "version"})]
        batch_id = request.get("id")
        errors.extend(_validate_token(batch_id, "id", 4, 64))
        items_value = request.get("items")
        parsed: list[dict[str, Any]] = []
        if not isinstance(items_value, list) or not 1 <= len(items_value) <= 500:
            errors.append("items must be a list of 1 to 500 entries")
        else:
            seen: set[str] = set()
            for index, entry in enumerate(items_value):
                if not isinstance(entry, dict):
                    errors.append(f"items[{index}] must be a mapping")
                    continue
                item_id = entry.get("id")
                errors.extend(_validate_token(item_id, f"items[{index}].id", 1, 64))
                errors.extend(f"items[{index}] has unknown field {key!r}" for key in sorted(set(entry) - {"id", "payload"}))
                if isinstance(item_id, str):
                    if item_id in seen:
                        errors.append(f"items[{index}].id duplicates {item_id!r}")
                    seen.add(item_id)
                payload: Any = None
                if "payload" in entry:
                    try:
                        payload = _normalise_json(entry["payload"])
                    except SystemError as exc:
                        errors.append(f"items[{index}].payload is not strict JSON: {exc}")
                parsed.append({"id": item_id, "offset": index, "payload": payload, "status": "pending", "output": None, "error": None})
        max_concurrency = request.get("max_concurrency", 4)
        if not _is_int(max_concurrency) or not 1 <= max_concurrency <= 32:
            errors.append("max_concurrency must be an integer between 1 and 32")
        metadata_errors, metadata = _validate_metadata(request.get("metadata"), 4096)
        errors.extend(metadata_errors)
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        assert isinstance(batch_id, str) and _is_int(max_concurrency)
        if batch_id in self._batches:
            return _fail("BATCH_EXISTS", f"a batch with id {batch_id!r} already exists", served)
        material = {"id": batch_id, "max_concurrency": max_concurrency, "metadata": metadata,
                    "items": [{"id": item["id"], "payload": item["payload"]} for item in parsed]}
        now = self.clock.now()
        record = BatchRecord(batch_id, parsed, max_concurrency, metadata,
                             hashlib.sha256(_canonical_json(material).encode("utf-8")).hexdigest(), now, now)
        self._batches[batch_id] = record
        return _envelope(True, "BATCH_ACCEPTED", version=served, batch=self._snapshot(record))

    def batch_status(self, batch_id: Any, version: Any = "1.0") -> dict[str, Any]:
        """Return the deterministic snapshot for one batch."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        errors = _validate_token(batch_id, "batch_id", 4, 64)
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        record = self._batches.get(batch_id)
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", served)
        return _envelope(True, "BATCH_FOUND", version=served, batch=self._snapshot(record))

    def cancel_batch(self, batch_id: Any, reason: Any, version: Any = "1.0") -> dict[str, Any]:
        """Cancel a queued or running batch with a required reason."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        errors = _validate_token(batch_id, "batch_id", 4, 64)
        cleaned: str | None = None
        if not isinstance(reason, str) or not reason.strip():
            errors.append("reason must be a non-empty string")
        elif len(reason.strip()) > 200:
            errors.append("reason allows at most 200 characters")
        else:
            cleaned = reason.strip()
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        record = self._batches.get(batch_id)
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", served)
        if record.state in BATCH_TERMINAL:
            return _fail("BATCH_ALREADY_TERMINAL", f"cannot cancel a batch in terminal state {record.state}", served,
                         batch=self._snapshot(record))
        now = self.clock.now()
        previous = record.state
        record.state, record.cancelled_at, record.finished_at = "cancelled", now, now
        record.updated_at, record.cancellation_reason = now, cleaned
        return _envelope(True, "BATCH_CANCELLED", version=served, batch=self._snapshot(record), previous_state=previous)

    def start_batch(self, batch_id: Any) -> dict[str, Any]:
        """Transition a queued batch to running on behalf of a worker."""
        record = self._batches.get(batch_id) if isinstance(batch_id, str) else None
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}")
        if record.state != "queued":
            return _fail("INVALID_TRANSITION", f"cannot start a batch in state {record.state}", batch=self._snapshot(record))
        now = self.clock.now()
        record.state, record.started_at, record.updated_at = "running", now, now
        return _envelope(True, "BATCH_STARTED", batch=self._snapshot(record))

    def record_item_result(self, batch_id: Any, item_id: Any, succeeded: Any,
                           output: Any = None, error: Any = None) -> dict[str, Any]:
        """Record one succeeded or failed item result while a batch is running."""
        record = self._batches.get(batch_id) if isinstance(batch_id, str) else None
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}")
        snap = self._snapshot(record)
        if record.state != "running":
            return _fail("INVALID_TRANSITION", f"cannot record items in state {record.state}", batch=snap)
        item = next((candidate for candidate in record.items if candidate["id"] == item_id), None)
        if item is None:
            return _fail("ITEM_NOT_FOUND", f"no item exists with id {item_id!r}")
        if item["status"] != "pending":
            return _fail("ITEM_ALREADY_RECORDED", f"item {item_id!r} already has status {item['status']}")
        if not isinstance(succeeded, bool):
            return _fail("INVALID_REQUEST", "succeeded must be a boolean", batch=snap)
        if succeeded:
            if error is not None:
                return _fail("INVALID_REQUEST", "error must be omitted for a succeeded item", batch=snap)
            try:
                item["output"] = _normalise_json(output)
            except SystemError as exc:
                return _fail("INVALID_REQUEST", f"output is not strict JSON: {exc}", batch=snap)
            item["status"], item["error"] = "succeeded", None
        else:
            if output is not None or not isinstance(error, str) or not error.strip() or len(error.strip()) > 500:
                return _fail("INVALID_REQUEST", "failed items need no output and an error string of 1 to 500 chars", batch=snap)
            item["status"], item["output"] = "failed", None
            item["error"] = {"code": "ITEM_FAILED", "message": error.strip()}
        record.updated_at = self.clock.now()
        return _envelope(True, "ITEM_RECORDED", batch=self._snapshot(record))

    def finalize_batch(self, batch_id: Any) -> dict[str, Any]:
        """Close a running batch, treating unreported items as failed."""
        record = self._batches.get(batch_id) if isinstance(batch_id, str) else None
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}")
        if record.state != "running":
            return _fail("INVALID_TRANSITION", f"cannot finalize a batch in state {record.state}", batch=self._snapshot(record))
        missing = 0
        for item in record.items:
            if item["status"] == "pending":
                missing += 1
                item["status"], item["output"] = "failed", None
                item["error"] = {"code": "ITEM_NOT_RECORDED", "message": "item produced no result before finalization"}
        succeeded = sum(1 for item in record.items if item["status"] == "succeeded")
        record.state = "succeeded" if succeeded == len(record.items) else "failed" if succeeded == 0 else "partial"
        record.finished_at = record.updated_at = self.clock.now()
        return _envelope(True, "BATCH_FINALIZED", batch=self._snapshot(record), missing_items=missing)


COMMAND_DESCRIPTIONS = {"queued": "Command accepted and waiting to start.", "running": "Command is executing.",
                        "succeeded": "Command completed successfully.", "failed": "Command completed with an error.",
                        "cancelled": "Command was cancelled before completion."}
COMMAND_OPEN = {"queued": ["running", "cancelled"], "running": ["succeeded", "failed", "cancelled"]}
COMMAND_SPECS = {"math.sum": ("values", 1, 3), "math.divide": ("numerator,denominator", 1, 3),
                 "text.count": ("text,needle", 1, 2), "text.normalize": ("text", 1, 2),
                 "data.hash": ("text,algorithm?", 1, 1)}
_COMMAND_ID = re.compile(r"^cmd-[0-9]{6,}$")


@dataclass
class CommandRecord:
    id: str
    request_id: str
    command: str
    parameters: dict[str, Any]
    metadata: dict[str, Any]
    fingerprint: str
    created_at: int
    started_at: int
    finish_at: int
    outcome: str
    result: dict[str, Any] | None = None
    error: dict[str, str] | None = None
    cancelled_at: int | None = None
    cancellation_reason: str | None = None


class ReferenceCommand:
    """In-memory reference command store with idempotency and clock-derived states."""

    def __init__(self, clock: DeterministicClock) -> None:
        self.clock = clock
        self._records: dict[str, CommandRecord] = {}
        self._by_request: dict[str, CommandRecord] = {}
        self._next_id = 1

    @staticmethod
    def state_at(record: CommandRecord, now: int) -> str:
        if record.cancelled_at is not None:
            return "cancelled"
        if now < record.started_at:
            return "queued"
        if now < record.finish_at:
            return "running"
        return record.outcome

    @classmethod
    def _snapshot(cls, record: CommandRecord, now: int) -> dict[str, Any]:
        state = cls.state_at(record, now)
        finished = record.cancelled_at if state == "cancelled" else (record.finish_at if state in ("succeeded", "failed") else None)
        cancellation = ({"reason": record.cancellation_reason, "at": record.cancelled_at}
                        if record.cancelled_at is not None else None)
        return {"id": record.id, "request_id": record.request_id, "command": record.command, "state": state,
                "state_description": COMMAND_DESCRIPTIONS[state], "parameters": copy.deepcopy(record.parameters),
                "metadata": copy.deepcopy(record.metadata), "fingerprint": record.fingerprint,
                "created_at": record.created_at, "started_at": record.started_at, "finish_at": record.finish_at,
                "finished_at": finished, "result": copy.deepcopy(record.result) if state == "succeeded" else None,
                "error": copy.deepcopy(record.error) if state == "failed" else None, "cancellation": cancellation}

    @staticmethod
    def _validate_parameters(command: str, parameters: Any) -> tuple[list[str], dict[str, Any]]:
        if not isinstance(parameters, dict):
            return ["parameters must be a mapping"], {}
        required = {"math.sum": ("values",), "math.divide": ("numerator", "denominator"),
                    "text.count": ("text", "needle"), "text.normalize": ("text",), "data.hash": ("text",)}[command]
        optional = ("algorithm",) if command == "data.hash" else ()
        errors = [f"unknown parameter {key!r}" for key in sorted(set(parameters) - set(required) - set(optional))]
        errors.extend(f"missing required parameter {key!r}" for key in required if key not in parameters)
        cleaned: dict[str, Any] = {}
        for key, value in parameters.items():
            if key == "text" and (not isinstance(value, str) or len(value) > 10000 or (command != "text.count" and not value)):
                errors.append("text must be a string of 1 to 10000 characters")
            elif key == "needle" and (not isinstance(value, str) or not 1 <= len(value) <= 64):
                errors.append("needle must be 1 to 64 characters")
            elif key == "algorithm" and value not in ("sha256", "sha512"):
                errors.append("algorithm must be sha256 or sha512")
            elif key in ("numerator", "denominator") and (isinstance(value, bool) or not isinstance(value, (int, float)) or abs(value) > 1e12):
                errors.append(f"{key} must be a finite number with magnitude at most 1e12")
            elif key == "values" and (not isinstance(value, list) or not 1 <= len(value) <= 1000 or any(isinstance(v, bool) or not isinstance(v, (int, float)) or abs(v) > 1e12 for v in value)):
                errors.append("values must be a list of 1 to 1000 finite numbers with magnitude at most 1e12")
            else:
                cleaned[key] = list(value) if key == "values" else value
        return errors, cleaned

    @staticmethod
    def _run_handler(command: str, params: dict[str, Any]) -> tuple[str, dict[str, Any] | None, dict[str, str] | None]:
        if command == "data.hash":
            algorithm = params.get("algorithm", "sha256")
            return "succeeded", {"algorithm": algorithm, "digest": hashlib.new(algorithm, params["text"].encode("utf-8")).hexdigest()}, None
        if command == "math.divide":
            if params["denominator"] == 0:
                return "failed", None, {"code": "COMMAND_FAILED", "message": "division by zero"}
            return "succeeded", {"value": round(params["numerator"] / params["denominator"], 6)}, None
        if command == "math.sum":
            return "succeeded", {"sum": sum(params["values"]), "count": len(params["values"])}, None
        if command == "text.count":
            return "succeeded", {"count": params["text"].count(params["needle"]), "needle": params["needle"]}, None
        words = params["text"].split()
        return "succeeded", {"text": " ".join(words), "words": len(words), "original_length": len(params["text"])}, None

    def execute_command(self, request: Any) -> dict[str, Any]:
        """Validate a command request, replay a known request_id or execute once."""
        if not isinstance(request, dict):
            return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
        served, version_errors = _negotiate_version(request.get("version", "1.0"))
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - {"request_id", "command", "parameters", "metadata", "version"})]
        request_id = request.get("request_id")
        errors.extend(_validate_token(request_id, "request_id", 8, 128))
        command_name = request.get("command")
        if not isinstance(command_name, str) or not command_name:
            errors.append("command must be a non-empty string")
        elif command_name not in COMMAND_SPECS:
            errors.append(f"unknown command {command_name!r}")
        normalized: dict[str, Any] = {}
        if isinstance(command_name, str) and command_name in COMMAND_SPECS:
            param_errors, normalized = self._validate_parameters(command_name, request.get("parameters", {}))
            errors.extend(param_errors)
        metadata_errors, metadata = _validate_metadata(request.get("metadata"))
        errors.extend(metadata_errors)
        if errors:
            return _envelope(False, "INVALID_REQUEST", served, errors)
        assert isinstance(request_id, str) and isinstance(command_name, str)
        canonical_params = _normalise_json(normalized)
        fingerprint = hashlib.sha256(_canonical_json({"command": command_name, "parameters": canonical_params}).encode("utf-8")).hexdigest()
        existing = self._by_request.get(request_id)
        if existing is not None:
            if existing.fingerprint != fingerprint:
                return _fail("IDEMPOTENCY_CONFLICT", f"request_id {request_id!r} is bound to a different command request", served,
                             diagnostics={"request_id": request_id, "command_id": existing.id})
            return _envelope(True, "COMMAND_REPLAYED", version=served, replayed=True,
                             command=self._snapshot(existing, self.clock.now()))
        outcome, result, failure = self._run_handler(command_name, canonical_params)
        now = self.clock.now()
        _, queue_delay, duration = COMMAND_SPECS[command_name]
        record = CommandRecord(f"cmd-{self._next_id:06d}", request_id, command_name, canonical_params, metadata,
                               fingerprint, now, now + queue_delay, now + queue_delay + duration, outcome, result, failure)
        self._next_id += 1
        self._records[record.id] = record
        self._by_request[request_id] = record
        return _envelope(True, "COMMAND_ACCEPTED", version=served, replayed=False, command=self._snapshot(record, now))

    def _find(self, command_id: Any, version: str) -> tuple[CommandRecord | None, dict[str, Any] | None]:
        if not isinstance(command_id, str) or not _COMMAND_ID.match(command_id):
            return None, _fail("INVALID_REQUEST", f"command_id {command_id!r} must match cmd- followed by at least 6 digits", version)
        record = self._records.get(command_id)
        if record is None:
            return None, _fail("COMMAND_NOT_FOUND", f"no command exists with id {command_id!r}", version)
        return record, None

    def command_status(self, command_id: Any, version: Any = "1.0") -> dict[str, Any]:
        """Return the clock-derived snapshot for one command id."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        record, failure = self._find(command_id, served)
        if failure is not None:
            return failure
        assert record is not None
        return _envelope(True, "COMMAND_FOUND", version=served, command=self._snapshot(record, self.clock.now()))

    def cancel_command(self, command_id: Any, reason: Any, version: Any = "1.0") -> dict[str, Any]:
        """Cancel a queued or running command with a required trimmed reason."""
        served, version_errors = _negotiate_version(version)
        if version_errors or served is None:
            return _envelope(False, "UNSUPPORTED_VERSION", version_errors)
        record, failure = self._find(command_id, served)
        if failure is not None:
            return failure
        assert record is not None
        errors: list[str] = []
        cleaned: str | None = None
        if not isinstance(reason, str) or not reason.strip():
            errors.append("reason must be a non-empty string")
        elif len(reason.strip()) > 200:
            errors.append("reason allows at most 200 characters")
        else:
            cleaned = reason.strip()
        if errors:
            return _envelope(False, "INVALID_REQUEST", errors, served)
        now = self.clock.now()
        state = self.state_at(record, now)
        if state in ("succeeded", "failed", "cancelled"):
            return _fail("COMMAND_ALREADY_TERMINAL", f"cannot cancel a command in terminal state {state}", served,
                         command=self._snapshot(record, now))
        record.cancelled_at, record.cancellation_reason = now, cleaned
        return _envelope(True, "COMMAND_CANCELLED", version=served, previous_state=state, command=self._snapshot(record, now))


def _trace_step(trace: list[dict[str, Any]], interface_id: str, action: str, ok: bool, detail: str) -> None:
    trace.append({"step": len(trace) + 1, "interface": interface_id, "action": action, "ok": ok, "detail": detail})


def _require_ok(response: Mapping[str, Any], label: str, errors: list[str]) -> None:
    if response.get("ok") is not True:
        code = response.get("code", "UNKNOWN")
        message = "; ".join(str(item) for item in response.get("errors", [])) or "operation failed"
        errors.append(f"{label}: {code}: {message}")


def run_lifecycle(query: str = DEFAULT_QUERY, documents: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Run one deterministic lifecycle scenario across all five interface contracts."""
    docs = [dict(item) for item in (DEFAULT_DOCUMENTS if documents is None else documents)]
    clock = DeterministicClock()
    trace: list[dict[str, Any]] = []
    errors: list[str] = []
    interfaces: dict[str, Any] = {}

    search = ReferenceSearch()
    served = search.negotiate_version("1.4")
    contract = search.describe()
    first_page = search.search(query, docs, page_size=2)
    second_page = (search.search(query, docs, page_size=2, cursor=first_page["next_cursor"])
                   if first_page["has_more"] else {"items": [], "next_cursor": None, "has_more": False})
    for action, detail in (("negotiate_version", served), ("describe", contract["interface"]),
                           ("search", f"total={first_page['total']}"), ("search", f"cursor={first_page['next_cursor']}")):
        _trace_step(trace, "example-interface", action, True, detail)
    interfaces["example-interface"] = {
        "version": served, "contract_interface": contract["interface"], "total": first_page["total"],
        "first_page": [item["id"] for item in first_page["items"]],
        "second_page": [item["id"] for item in second_page["items"]], "has_more": first_page["has_more"],
        "next_cursor": first_page["next_cursor"], "response_fields": sorted(contract["response_fields"])}

    stream = ReferenceStream(clock)
    opened = stream.open_stream({"stream": "demo.events", "buffer_size": 2, "heartbeat_interval_seconds": 10})
    _require_ok(opened, "open_stream", errors)
    sub_id = opened["subscription"]["id"]
    for event, seq in (("interface.opened", 1), ("interface.progress", 2), ("interface.closed", 3)):
        _require_ok(stream.publish("demo.events", {"event": event, "data": {"seq": seq}}), f"publish:{event}", errors)
    first_delivery = stream.next_events(sub_id)
    _require_ok(first_delivery, "next_events", errors)
    resumed = stream.resume_stream(sub_id, "1", buffer_size=3)
    _require_ok(resumed, "resume_stream", errors)
    replay = stream.next_events(sub_id)
    _require_ok(replay, "next_events", errors)
    clock.advance(10)
    beat = stream.next_events(sub_id)
    _require_ok(beat, "next_events", errors)
    for action, detail in (("open_stream", sub_id), ("publish", "3 frames"),
                           ("next_events", f"ids={[f['id'] for f in first_delivery['events']]}"),
                           ("resume_stream", f"cursor={resumed['resumed_from']}"),
                           ("next_events", f"ids={[f['id'] for f in replay['events']]}"),
                           ("next_events", beat["code"])):
        _trace_step(trace, "example-streaming-interface", action, True, detail)
    interfaces["example-streaming-interface"] = {
        "subscription_id": sub_id, "content_type": opened["headers"]["Content-Type"],
        "first_delivery": [frame["id"] for frame in first_delivery["events"]],
        "first_pending": first_delivery["pending_events"], "resumed_from": resumed["resumed_from"],
        "replay": [frame["id"] for frame in replay["events"]], "heartbeat_code": beat["code"],
        "heartbeat_event": beat["events"][0]["event"] if beat["events"] else None, "cursor": beat["cursor"]}

    upload = ReferenceUpload(clock)
    payloads = (b"chunk-0000000000", b"chunk-0100000000", b"chunk-0200000000")
    full_digest = chunk_checksum(b"".join(payloads))
    created = upload.create_upload({"filename": "interface-demo.bin", "total_size": 48, "chunk_size": 16,
                                    "algorithm": "sha256", "expected_checksum": full_digest, "ttl_seconds": 600,
                                    "metadata": {"owner": "interface-demo"}})
    _require_ok(created, "create_upload", errors)
    session_id = created["session"]["id"]
    chunk_sizes: list[int] = []
    for index, payload in enumerate(payloads):
        accepted = upload.upload_chunk({"upload_id": session_id, "index": index, "offset": index * 16,
                                        "data": encode_chunk(payload), "checksum": chunk_checksum(payload)})
        _require_ok(accepted, f"upload_chunk:{index}", errors)
        chunk_sizes.append(accepted["chunk"]["size"])
        if index == 0:
            progress_status = upload.upload_status(session_id)
            _require_ok(progress_status, "upload_status", errors)
    completed = upload.complete_upload({"upload_id": session_id})
    _require_ok(completed, "complete_upload", errors)
    final_upload = upload.upload_status(session_id)
    _require_ok(final_upload, "upload_status", errors)
    for action, detail in (("create_upload", session_id), ("upload_chunk", f"chunks={len(chunk_sizes)}"),
                           ("upload_status", f"progress={progress_status['session']['progress_percent']}"),
                           ("complete_upload", completed["code"]), ("upload_status", final_upload["session"]["state"])):
        _trace_step(trace, "example-upload-interface", action, True, detail)
    interfaces["example-upload-interface"] = {
        "session_id": session_id, "total_chunks": created["session"]["total_chunks"], "chunk_sizes": chunk_sizes,
        "progress_after_first": progress_status["session"]["progress_percent"], "completed": completed["ok"],
        "state": final_upload["session"]["state"], "progress": final_upload["session"]["progress_percent"],
        "checksum_verified": completed["checksum_verified"], "computed_checksum": completed["computed_checksum"]}

    batch = ReferenceBatch(clock)
    submitted = batch.submit_batch({"id": "batch-demo-0001", "max_concurrency": 2, "metadata": {"owner": "interface-demo"},
                                    "items": [{"id": "item-a", "payload": {"record": 1}},
                                              {"id": "item-b", "payload": {"record": 2}},
                                              {"id": "item-c", "payload": {"record": 3}}]})
    _require_ok(submitted, "submit_batch", errors)
    polled = batch.batch_status("batch-demo-0001")
    _require_ok(polled, "batch_status", errors)
    clock.advance(1)
    _require_ok(batch.start_batch("batch-demo-0001"), "start_batch", errors)
    _require_ok(batch.record_item_result("batch-demo-0001", "item-a", True, output={"rows": 12}), "record_item_result:item-a", errors)
    _require_ok(batch.record_item_result("batch-demo-0001", "item-b", False, error="payload failed validation"), "record_item_result:item-b", errors)
    _require_ok(batch.record_item_result("batch-demo-0001", "item-c", True, output={"rows": 7}), "record_item_result:item-c", errors)
    clock.advance(1)
    finished = batch.finalize_batch("batch-demo-0001")
    _require_ok(finished, "finalize_batch", errors)
    _require_ok(batch.submit_batch({"id": "batch-demo-0002", "items": [{"id": "item-a"}]}), "submit_batch:second", errors)
    cancelled_batch = batch.cancel_batch("batch-demo-0002", "  superseded by newer batch  ")
    _require_ok(cancelled_batch, "cancel_batch", errors)
    for action, detail in (("submit_batch", "batch-demo-0001"), ("batch_status", polled["batch"]["state"]),
                           ("start_batch", "running"), ("record_item_result", "2 succeeded, 1 failed"),
                           ("finalize_batch", finished["batch"]["state"]), ("submit_batch", "batch-demo-0002"),
                           ("cancel_batch", cancelled_batch["batch"]["state"])):
        _trace_step(trace, "example-batch-interface", action, True, detail)
    interfaces["example-batch-interface"] = {
        "batch_id": "batch-demo-0001", "initial_state": submitted["batch"]["state"],
        "polled_state": polled["batch"]["state"], "final_state": finished["batch"]["state"],
        "counts": finished["batch"]["counts"], "items_succeeded": finished["batch"]["items_succeeded"],
        "items_failed": finished["batch"]["items_failed"], "cancelled_state": cancelled_batch["batch"]["state"],
        "cancellation_reason": cancelled_batch["batch"]["cancellation"]["reason"]}

    command = ReferenceCommand(clock)
    sum_request = {"request_id": "req-demo-0001", "command": "math.sum", "parameters": {"values": [2, 4, 6]},
                   "metadata": {"owner": "interface-demo"}}
    accepted = command.execute_command(sum_request)
    _require_ok(accepted, "execute_command", errors)
    command_id = accepted["command"]["id"]
    clock.advance(1)
    running = command.command_status(command_id)
    _require_ok(running, "command_status:running", errors)
    clock.advance(3)
    done = command.command_status(command_id)
    _require_ok(done, "command_status:succeeded", errors)
    replay_command = command.execute_command({**sum_request, "metadata": {"owner": "replay", "trace": "demo"}})
    _require_ok(replay_command, "execute_command:replay", errors)
    pending = command.execute_command({"request_id": "req-demo-0002", "command": "text.count",
                                       "parameters": {"text": "banana", "needle": "na"}})
    _require_ok(pending, "execute_command:cancel-target", errors)
    cancelled_command = command.cancel_command(pending["command"]["id"], "superseded by demo")
    _require_ok(cancelled_command, "cancel_command", errors)
    failing = command.execute_command({"request_id": "req-demo-0003", "command": "math.divide",
                                       "parameters": {"numerator": 1, "denominator": 0}})
    _require_ok(failing, "execute_command:failure", errors)
    clock.advance(4)
    failed_status = command.command_status(failing["command"]["id"])
    _require_ok(failed_status, "command_status:failed", errors)
    for action, detail in (("execute_command", accepted["code"]), ("command_status", running["command"]["state"]),
                           ("command_status", done["command"]["state"]), ("execute_command", replay_command["code"]),
                           ("execute_command", "cancel target"), ("cancel_command", cancelled_command["command"]["state"]),
                           ("execute_command", "failure target"), ("command_status", failed_status["command"]["state"])):
        _trace_step(trace, "example-command-interface", action, True, detail)
    interfaces["example-command-interface"] = {
        "command_id": command_id, "accepted_code": accepted["code"], "accepted_state": accepted["command"]["state"],
        "running_state": running["command"]["state"], "final_state": done["command"]["state"],
        "result": done["command"]["result"], "replay_code": replay_command["code"],
        "replayed": replay_command["replayed"], "cancelled_state": cancelled_command["command"]["state"],
        "cancellation_reason": cancelled_command["command"]["cancellation"]["reason"],
        "failed_state": failed_status["command"]["state"], "failed_error": failed_status["command"]["error"]}

    return {"status": "ok" if not errors else "error", "query": query,
            "interfaces": interfaces, "trace": trace, "errors": errors}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo lifecycle mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    diagnostics = [item.to_dict() for item in report.diagnostics]
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order),
        "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": diagnostics, "errors": errors, "warnings": warnings}
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result

    def reject(reason: str, code: str, message: str) -> dict[str, Any]:
        result["status"] = "error"
        result["reason"] = reason
        result["errors"] = errors + [message]
        diagnostics.append(Diagnostic("error", code, message).to_dict())
        return result

    if payload is not None and not isinstance(payload, Mapping):
        return reject("invalid payload", "INVALID_PAYLOAD", "INVALID_PAYLOAD: payload must be an object")
    options = dict(payload or {})
    unknown = sorted(set(options) - {"query", "documents"})
    if unknown:
        return reject("unknown payload keys", "INVALID_PAYLOAD", f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}")
    query = options.get("query", DEFAULT_QUERY)
    if not isinstance(query, str) or not query.strip():
        return reject("invalid demo query", "INVALID_QUERY", "INVALID_REQUEST: query must be a non-empty string")
    documents = options.get("documents", list(DEFAULT_DOCUMENTS))
    if not isinstance(documents, (list, tuple)) or any(
            not isinstance(item, Mapping) or not isinstance(item.get("id"), str) or not item["id"].strip()
            or not isinstance(item.get("title"), str) for item in documents):
        return reject("invalid demo documents", "INVALID_DOCUMENTS",
                      "INVALID_REQUEST: documents must be mappings with string id and title")
    lifecycle = run_lifecycle(query.strip(), documents)
    result["result"] = lifecycle
    result["trace"] = lifecycle["trace"]
    if lifecycle["status"] != "ok":
        result["status"] = "error"
        result["reason"] = "lifecycle failed"
        result["errors"] = errors + lifecycle["errors"]
        for message in lifecycle["errors"]:
            diagnostics.append(Diagnostic("error", "LIFECYCLE_FAILURE", message).to_dict())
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
module_count: 5
order: [example-interface, example-streaming-interface, example-upload-interface, example-batch-interface, example-command-interface]
```

```python
def test_interface_composition_and_descriptors():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-interface",
        "example-streaming-interface",
        "example-upload-interface",
        "example-batch-interface",
        "example-command-interface",
    )
    assert report.edges == EDGES
    assert len(report.edges) == 4
    assert {spec.id for spec in INTERFACES} == set(MODULES)
    assert all(spec.guarantees and spec.capabilities and spec.inputs and spec.outputs for spec in INTERFACES)
    assert tuple(sorted(set(CAPABILITIES))) == CAPABILITIES
    assert set(SYSTEM_CAPABILITIES) <= set(CAPABILITIES)
    owners = inventory()["capabilities"]
    assert owners["search"] == ["example-interface"]
    assert owners["open_stream"] == ["example-streaming-interface"]
    assert owners["create_upload"] == ["example-upload-interface"]
    assert owners["submit_batch"] == ["example-batch-interface"]
    assert owners["execute_command"] == ["example-command-interface"]
    assert len(owners) == 19


def test_registry_validation_covers_invalid_metadata():
    duplicate = INTERFACES + (INTERFACES[0],)
    assert "DUPLICATE_INTERFACE_ID" in {d.code for d in validate_registry(duplicate)}
    empty = (InterfaceSpec("", "", "", "", (), "", (), (), (), ()),)
    assert {d.code for d in validate_registry(empty)} == {"EMPTY_INTERFACE_ID"}
    bare = (InterfaceSpec(
        id="example-bare", name="", contract="", contract_version="bad",
        published_majors=(), compatibility="", guarantees=(),
        capabilities=(), inputs=(), outputs=()),)
    codes = {d.code for d in validate_registry(bare)}
    assert {
        "EMPTY_INTERFACE_NAME", "EMPTY_CONTRACT", "INVALID_CONTRACT_VERSION",
        "INVALID_PUBLISHED_MAJORS", "MISSING_COMPATIBILITY", "MISSING_GUARANTEES",
        "EMPTY_CAPABILITIES", "EMPTY_INPUTS", "EMPTY_OUTPUTS",
    } <= codes
    unpublished = (InterfaceSpec("x", "X", "c", "2.0.0", (1,), "compat", ("g",), ("cap",), ("i",), ("o",)),)
    assert "UNPUBLISHED_MAJOR" in {d.code for d in validate_registry(unpublished)}
    local_duplicate = (InterfaceSpec("y", "Y", "c", "1.0.0", (1,), "compat", ("g",), ("same", "same"), ("i",), ("o",)),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry(local_duplicate)}
    conflict = INTERFACES + (InterfaceSpec("example-extra", "Extra", "c", "1.0.0", (1,), "compat", ("g",), ("search",), ("i",), ("o",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    unknown = (InterfaceSpec("z", "Z", "c", "1.0.0", (1,), "compat", ("g",), ("z1",), ("i",), ("o",), requires=("missing",)),)
    assert "UNKNOWN_REQUIREMENT" in {d.code for d in validate_registry(unknown)}
    own = (InterfaceSpec("self", "S", "c", "1.0.0", (1,), "compat", ("g",), ("s1",), ("i",), ("o",), requires=("self",)),)
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry(own)}


def test_graph_edges_cycles_and_ordering():
    a = InterfaceSpec("a", "A", "contract", "1.0.0", (1,), "compatible", ("g",), ("a1",), ("i",), ("o",), requires=("b",))
    b = InterfaceSpec("b", "B", "contract", "1.0.0", (1,), "compatible", ("g",), ("b1",), ("i",), ("o",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(d.code == "INTERFACE_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {d.code for d in report.diagnostics}
    assert not report.ok
    assert {"DANGLING_EDGE_TARGET", "INTERFACE_CYCLE", "UNORDERED_INTERFACE"} <= codes
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b"), ("missing", "a")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE"} <= edge_codes
    c = InterfaceSpec("c", "C", "contract", "1.0.0", (1,), "compatible", ("g",), ("c1",), ("i",), ("o",))
    d = InterfaceSpec("d", "D", "contract", "1.0.0", (1,), "compatible", ("g",), ("d1",), ("i",), ("o",))
    e = InterfaceSpec("e", "E", "contract", "1.0.0", (1,), "compatible", ("g",), ("e1",), ("i",), ("o",), requires=("c", "d"))
    ordered, order_diagnostics = topological_order((e, d, c))
    assert order_diagnostics == []
    assert ordered == ("c", "d", "e")


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["modules"] == list(MODULES)
    assert validated["order"] == list(validate_composition().order)
    assert validated["inventory"]["count"] == 5
    assert validated["inventory"]["capabilities"]["negotiate_version"] == ["example-interface"]
    report = run_system("inventory")
    assert report["status"] == "ok" and report["mode"] == "inventory"
    assert [item["id"] for item in report["inventory"]["interfaces"]] == list(MODULES)
    assert report["edges"] == [list(edge) for edge in EDGES]
    assert report["warnings"] == []


def test_demo_lifecycle_across_all_five_interfaces():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["errors"] == []
    lifecycle = result["result"]
    assert lifecycle["status"] == "ok"
    assert set(lifecycle["interfaces"]) == set(MODULES)
    assert [step["step"] for step in result["trace"]] == list(range(1, len(result["trace"]) + 1))
    assert {step["interface"] for step in result["trace"]} == set(MODULES)
    search = lifecycle["interfaces"]["example-interface"]
    assert search["version"] == "1.0" and search["total"] == 4
    assert search["first_page"] == ["doc-01", "doc-02"]
    assert search["second_page"] == ["doc-05", "doc-06"]
    assert search["has_more"] is True and search["next_cursor"] == "c1:2"
    streaming = lifecycle["interfaces"]["example-streaming-interface"]
    assert streaming["first_delivery"] == ["1", "2"] and streaming["first_pending"] == 1
    assert streaming["resumed_from"] == "1" and streaming["replay"] == ["2", "3"]
    assert streaming["heartbeat_event"] == "heartbeat"
    upload = lifecycle["interfaces"]["example-upload-interface"]
    assert upload["total_chunks"] == 3 and upload["chunk_sizes"] == [16, 16, 16]
    assert upload["progress_after_first"] == 33 and upload["progress"] == 100
    assert upload["state"] == "completed" and upload["checksum_verified"] is True
    batch = lifecycle["interfaces"]["example-batch-interface"]
    assert batch["initial_state"] == "queued" and batch["final_state"] == "partial"
    assert batch["counts"] == {"pending": 0, "succeeded": 2, "failed": 1}
    assert batch["cancelled_state"] == "cancelled"
    command = lifecycle["interfaces"]["example-command-interface"]
    assert command["accepted_state"] == "queued" and command["running_state"] == "running"
    assert command["final_state"] == "succeeded" and command["result"] == {"sum": 12, "count": 3}
    assert command["replay_code"] == "COMMAND_REPLAYED" and command["replayed"] is True
    assert command["cancelled_state"] == "cancelled" and command["failed_state"] == "failed"
    assert command["failed_error"] == {"code": "COMMAND_FAILED", "message": "division by zero"}


def test_demo_payload_options_and_determinism():
    assert run_system("demo") == run_system("demo")
    custom = run_system("demo", {"query": "upload", "documents": [
        {"id": "u2", "title": "Upload retry"},
        {"id": "u1", "title": "Upload overview"},
        {"id": "x1", "title": "Other"},
    ]})
    assert custom["status"] == "ok"
    search = custom["result"]["interfaces"]["example-interface"]
    assert search["total"] == 2 and search["first_page"] == ["u1", "u2"]
    assert search["second_page"] == [] and search["has_more"] is False
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", "not-an-object")["status"] == "error"
    assert "INVALID_PAYLOAD" in run_system("demo", "not-an-object")["errors"][0]
    bad_keys = run_system("demo", {"unknown": 1})
    assert bad_keys["status"] == "error" and "unknown" in bad_keys["errors"][0]
    bad_query = run_system("demo", {"query": "  "})
    assert bad_query["status"] == "error" and "INVALID_REQUEST" in bad_query["errors"][0]
    bad_docs = run_system("demo", {"documents": "not-a-list"})
    assert bad_docs["status"] == "error" and "INVALID_REQUEST" in bad_docs["errors"][0]


def test_reference_interface_and_streaming_edges():
    search = ReferenceSearch()
    assert search.negotiate_version("1.4") == "1.0"
    for bad_version in ("2.0", "", "abc", None):
        try:
            search.negotiate_version(bad_version)
        except SystemError:
            continue
        raise AssertionError(f"expected SystemError for {bad_version!r}")
    docs = [{"id": "b", "title": "Parser overview"}, {"id": "a", "title": "Parser internals"}]
    rejected = 0
    for kwargs in ({"query": "", "documents": docs}, {"query": "p", "documents": docs, "page_size": 0},
                   {"query": "p", "documents": docs, "page_size": 101},
                   {"query": "p", "documents": docs, "cursor": "bad"},
                   {"query": "p", "documents": docs, "cursor": "c1:-1"}):
        try:
            search.search(**kwargs)
        except SystemError:
            rejected += 1
    assert rejected == 5
    page = search.search("parser", docs, page_size=1)
    assert page["items"][0]["id"] == "a" and page["has_more"] is True
    assert search.describe()["limits"]["max_page_size"] == 100
    clock = DeterministicClock(10)
    stream = ReferenceStream(clock)
    opened = stream.open_stream({"stream": "orders.events", "buffer_size": 2, "heartbeat_interval_seconds": 5})
    assert opened["code"] == "STREAM_OPENED"
    sub_id = opened["subscription"]["id"]
    stream.publish("orders.events", {"event": "order.created", "data": {"id": 1}})
    stream.publish("orders.events", {"event": "order.created", "data": {"id": 2}})
    stream.publish("orders.events", {"event": "order.created", "data": {"id": 3}})
    delivered = stream.next_events(sub_id)
    assert [frame["id"] for frame in delivered["events"]] == ["1", "2"]
    assert delivered["pending_events"] == 1 and delivered["backpressure"] is False
    assert stream.publish("orders.events", {"id": "9", "data": 1})["code"] == "INVALID_FRAME"
    assert stream.next_events("sub-9999")["code"] == "SUBSCRIPTION_NOT_FOUND"
    resumed = stream.resume_stream(sub_id, "0", buffer_size=4)
    assert resumed["code"] == "STREAM_RESUMED" and resumed["replayed_available"] == 3
    clock.advance(5)
    replay = stream.next_events(sub_id)
    assert [frame["id"] for frame in replay["events"]] == ["1", "2", "3"]
    clock.advance(5)
    beat = stream.next_events(sub_id)
    assert beat["code"] == "HEARTBEAT" and beat["events"][0]["event"] == "heartbeat"


def test_reference_upload_batch_and_command_edges():
    clock = DeterministicClock(100)
    upload = ReferenceUpload(clock)
    raw = b"0123456789abcdef"
    created = upload.create_upload({"filename": "a.bin", "total_size": 16, "expected_checksum": chunk_checksum(raw)})
    assert created["code"] == "UPLOAD_CREATED"
    session_id = created["session"]["id"]
    chunk = {"upload_id": session_id, "index": 0, "offset": 0, "data": encode_chunk(raw), "checksum": chunk_checksum(raw)}
    assert upload.upload_chunk(chunk)["code"] == "UPLOAD_CHUNK_ACCEPTED"
    assert upload.upload_chunk(chunk)["code"] == "DUPLICATE_CHUNK"
    assert upload.upload_chunk({**chunk, "offset": 8})["code"] == "OVERLAP"
    assert upload.complete_upload({"upload_id": session_id, "checksum": "0" * 64})["code"] == "INVALID_REQUEST"
    done = upload.complete_upload({"upload_id": session_id})
    assert done["code"] == "UPLOAD_COMPLETED" and done["checksum_verified"] is True
    assert upload.upload_status(session_id)["session"]["state"] == "completed"
    expiring = upload.create_upload({"filename": "b.bin", "total_size": 16, "ttl_seconds": 60})["session"]["id"]
    clock.advance(60)
    assert upload.upload_status(expiring)["code"] == "UPLOAD_EXPIRED"
    batch = ReferenceBatch(clock)
    request = {"id": "batch-2026-0001", "max_concurrency": 2, "items": [{"id": "item-a"}, {"id": "item-b"}]}
    assert batch.submit_batch(request)["code"] == "BATCH_ACCEPTED"
    assert batch.submit_batch(request)["code"] == "BATCH_EXISTS"
    assert batch.batch_status("batch-2026-0001")["batch"]["state"] == "queued"
    assert batch.start_batch("batch-2026-0001")["code"] == "BATCH_STARTED"
    assert batch.record_item_result("batch-2026-0001", "item-a", True, output={"ok": 1})["code"] == "ITEM_RECORDED"
    assert batch.record_item_result("batch-2026-0001", "item-a", True, output={"ok": 2})["code"] == "ITEM_ALREADY_RECORDED"
    finished = batch.finalize_batch("batch-2026-0001")
    assert finished["batch"]["state"] == "partial"
    assert finished["batch"]["results"][1]["error"]["code"] == "ITEM_NOT_RECORDED"
    assert batch.cancel_batch("batch-2026-0001", "late")["code"] == "BATCH_ALREADY_TERMINAL"
    assert batch.cancel_batch("batch-missing", "x")["code"] == "BATCH_NOT_FOUND"
    command = ReferenceCommand(clock)
    sum_request = {"request_id": "req-2026-0001", "command": "math.sum", "parameters": {"values": [1, 2, 3]}}
    accepted = command.execute_command(sum_request)
    assert accepted["code"] == "COMMAND_ACCEPTED" and accepted["command"]["state"] == "queued"
    assert command.execute_command({**sum_request, "metadata": {"trace": "replay"}})["code"] == "COMMAND_REPLAYED"
    assert command.execute_command({**sum_request, "parameters": {"values": [9]}})["code"] == "IDEMPOTENCY_CONFLICT"
    command_id = accepted["command"]["id"]
    clock.advance(1)
    assert command.command_status(command_id)["command"]["state"] == "running"
    cancelled = command.cancel_command(command_id, "  stop now  ")
    assert cancelled["code"] == "COMMAND_CANCELLED"
    assert cancelled["command"]["cancellation"]["reason"] == "stop now"
    assert command.cancel_command(command_id, "again")["code"] == "COMMAND_ALREADY_TERMINAL"
    failed = command.execute_command({"request_id": "req-2026-0002", "command": "math.divide",
                                      "parameters": {"numerator": 1, "denominator": 0}})
    clock.advance(4)
    failed_view = command.command_status(failed["command"]["id"])["command"]
    assert failed_view["state"] == "failed" and failed_view["error"]["message"] == "division by zero"
```

## Examples

```python
report = run_system("demo")
print("status:", report["status"], "order:", report["order"])
print("interfaces:", sorted(report["result"]["interfaces"]))
print("trace steps:", len(report["trace"]))
summary = report["result"]["interfaces"]
print("search:", summary["example-interface"]["first_page"], summary["example-interface"]["total"])
print("stream:", summary["example-streaming-interface"]["first_delivery"],
      summary["example-streaming-interface"]["heartbeat_event"])
print("upload:", summary["example-upload-interface"]["state"], summary["example-upload-interface"]["progress"])
print("batch:", summary["example-batch-interface"]["final_state"], summary["example-batch-interface"]["counts"])
print("command:", summary["example-command-interface"]["final_state"],
      summary["example-command-interface"]["result"])
inventory_report = run_system("inventory")["inventory"]
print("inventory:", inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five interface modules and declares every dependency in frontmatter.
- Duplicate ids, duplicate local capabilities, capability ownership conflicts, empty fields, invalid
  contract versions, unknown requirements, dangling edges, self edges, duplicate edges, and cycles
  are diagnosed with stable diagnostic codes.
- Topological order is deterministic and matches
  `interface -> streaming -> upload -> batch -> command`.
- Demo mode exercises every interface capability family with embedded reference handlers,
  deterministic clocks, and an ordered trace, returning `status`, `result`, `errors`, `diagnostics`,
  and `trace`.
- All modes are deterministic, offline, stdlib-only Python 3.12+, and never perform network or
  filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate interface id | `DUPLICATE_INTERFACE_ID` | Remove or rename the duplicate interface |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per interface |
| Empty metadata field | `EMPTY_*` / `MISSING_*` | Declare contract, policy, guarantees, inputs, outputs |
| Invalid contract version | `INVALID_CONTRACT_VERSION` / `UNPUBLISHED_MAJOR` | Use a published MAJOR.MINOR.PATCH version |
| Unknown requirement or edge | `UNKNOWN_REQUIREMENT` / `DANGLING_EDGE_*` | Declare the interface or fix the id |
| Self requirement or edge | `SELF_REQUIREMENT` / `SELF_EDGE` | Remove the self reference |
| Duplicate edge | `DUPLICATE_EDGE` | Declare each directed edge once |
| Dependency or edge cycle | `INTERFACE_CYCLE` | Remove the back edge that closes the cycle |
| Invalid mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid demo payload | `INVALID_PAYLOAD` / `INVALID_QUERY` / `INVALID_DOCUMENTS` | Provide supported keys and valid documents |
| Handler rejection | Trace step `ok=false` | Inspect `result.errors` and the contract code |

## Quick Reference

- `INTERFACES`: five descriptors with contracts, versions, policies, guarantees, inputs, outputs, requirements.
- `MODULES`: interface ids in registry order.
- `EDGES`: directed lifecycle edges from prerequisite to dependent interface.
- `validate_registry()` / `validate_edges()` / `validate_composition()`: structured graph checks.
- `topological_order()`: deterministic lexicographic order with cycle diagnostics.
- `inventory()`: contract metadata and capability ownership report.
- `run_lifecycle(query, documents)`: deterministic five-interface lifecycle run.
- `run_system(mode="demo", payload=None)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Paginated Search Interface](./modules/interface.mam)
- [Streaming Events Interface](./modules/streaming.mam)
- [Resumable Upload Interface](./modules/upload.mam)
- [Batch Operations Interface](./modules/batch.mam)
- [Command Execution Interface](./modules/command.mam)

## References

- [interface README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM full specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
