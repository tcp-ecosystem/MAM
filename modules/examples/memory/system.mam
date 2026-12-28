---
# MAM Metadata
id: examples-memory
name: Memory System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes session, working, episodic, preference, and semantic fact memory
  modules into one validated offline system with registry contracts, graph
  checks, inventory reporting, and a deterministic end-to-end memory lifecycle
  demo across all five modules.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - memory

dependencies:
  - name: example-working-memory
    version: ">=2.0.0"
  - name: example-episodic-memory
    version: ">=2.0.0"
  - name: example-preference-memory
    version: ">=2.0.0"
  - name: example-fact-memory
    version: ">=2.0.0"
  - name: example-memory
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

# Memory System

## Purpose

The Memory System is the composition root for the `memory` example folder. It wires five memory
modules into one deterministic lifecycle chain: a disposable working buffer for active context, an
append-only episodic log, a revisioned preference store, a confidence-scored fact store, and a
durable session store for conversation turns. It validates ids, capability ownership, contract
metadata, retention and sensitive key policies, requirements, and acyclic edges, exposes
`validate`, `inventory`, and `demo` through `run_system(...)`, and records an auditable trace.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `session_id`, `other_session_id`, `clock_start` |
| session_id | string | No | Primary demo session, non-empty up to 128 chars, default `mem-demo` |
| other_session_id | string | No | Isolation probe session, must differ from `session_id` |
| clock_start | number | No | Finite starting value for the injected clock, default `1000.0` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when validation and the requested mode succeed, else `error` |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting lifecycle order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared requirements for each module |
| diagnostics | list | Structured validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Contracts, retention policies, and capability ownership |
| trace | list | Ordered lifecycle steps recorded in demo mode |
| result | object | Lifecycle outcome, checks, and snapshots for demo mode |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-working-memory` | Working Memory Buffer | Bounded per-session FIFO scratchpad with lazy TTL expiry | `push_item`, `peek_recent`, `clear_session`, `buffer_stats` |
| `example-episodic-memory` | Episodic Memory Log | Append-only per-session event timeline with FIFO retention | `append_event`, `read_timeline`, `search_events`, `prune_events` |
| `example-preference-memory` | Preference Memory Store | Revisioned per-session JSON preference store with TTL | `set_preference`, `get_preference`, `clear_preference`, `preference_snapshot` |
| `example-fact-memory` | Semantic Fact Memory | Confidence-scored per-session subject-predicate-value store | `assert_fact`, `query_facts`, `retract_fact`, `confidence_report` |
| `example-memory` | Session Memory | Durable per-session conversation turns with TTL and purge | `write`, `recall`, `forget`, `purge_expired` |

## Capabilities

### compose

Assemble the five descriptors with contracts, scopes, guarantees, retention policies, sensitive keys, inputs, outputs, and lifecycle edges.

### inventory

Report counts, lifecycle order, contracts, scopes, guarantees, retention, sensitive keys, dependencies, edges, and unique capability ownership.

### orchestrate

Validate the registry and run a deterministic lifecycle across all five reference handlers:
context, timeline, preferences, facts, and session turns with refusal, isolation, expiry,
eviction, and idempotent maintenance recorded in a trace.

### validate

Diagnose duplicate ids, duplicate local capabilities, capability conflicts, empty metadata,
invalid retention, missing sensitive keys, unknown or self requirements, dangling, self, or
duplicate edges, and cycles.

## Rules

- Module ids must be unique and non-empty; each capability has one owner and never reuses a system capability.
- Every module declares a contract, scope, guarantees, retention policy, sensitive keys, inputs, and outputs.
- Requirements and edges reference declared ids, never unknown or self references.
- The lifecycle graph is acyclic with deterministic order `working -> episodic -> preference -> fact -> session`.
- Reference handlers are session-scoped, share one injected clock, and refuse sensitive substrings (`password`, `token`, `api_key`, `secret`) before reading the clock.
- Expiry is absolute and strict; maintenance calls are idempotent.
- Every mode is deterministic, offline, stdlib-only, and free of network or filesystem writes.

## Workflow

```mermaid
flowchart LR
    Working[Working Memory] --> Episodic[Episodic Log]
    Episodic --> Preference[Preferences]
    Preference --> Fact[Semantic Facts]
    Fact --> Session[Session Memory]
    Session --> Report[Lifecycle Report]
    Report --> Trace[System Trace]
```

## Python

```python
"""Deterministic offline composition root for the memory example system."""

import copy
import json
import math
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
SENSITIVE_KEYS = ("password", "token", "api_key", "secret")
ALLOWED_ROLES = ("user", "assistant", "system", "tool")
DEFAULT_SESSION_ID, DEFAULT_OTHER_SESSION_ID, DEFAULT_CLOCK_START = "mem-demo", "mem-other", 1000.0

class SystemError(ValueError):
    """Raised when system input, options, or a mode violates the contract."""

def _blocked_key(*texts: str) -> str | None:
    lowered = [text.lower() for text in texts]
    for key in SENSITIVE_KEYS:
        if any(key in text for text in lowered): return key
    return None

@dataclass(frozen=True)
class Diagnostic:
    """Structured validation diagnostic."""
    severity: str
    code: str
    message: str
    source: str = "examples-memory"
    def format(self) -> str: return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]: return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}

@dataclass(frozen=True)
class RetentionPolicy:
    """Bounded retention metadata for one memory module."""
    default_ttl: float
    ttl_cap: float
    capacity: int
    eviction: str

@dataclass(frozen=True)
class ModuleSpec:
    """Static contract and wiring metadata for one composed memory module."""
    id: str
    name: str
    contract: str
    scope: str
    guarantees: tuple[str, ...]
    retention: RetentionPolicy
    sensitive_keys: tuple[str, ...]
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"
    kind: str = "memory"

_SPEC_ROWS = (
    ("example-working-memory", "Working Memory Buffer", "Bounded per-session FIFO scratchpad with lazy TTL expiry",
     ("Each item belongs to exactly one session", "Expired items are purged before reads and eviction", "Sensitive substrings are refused before the clock is read"),
     (900.0, 86_400.0, 32, "fifo"), ("push_item", "peek_recent", "clear_session", "buffer_stats"),
     ("session_id", "content", "role", "tags", "ttl", "limit"), ("stored", "item_id", "buffered", "items", "live_count", "stats"), ()),
    ("example-episodic-memory", "Episodic Memory Log", "Append-only per-session event timeline with FIFO retention",
     ("Events are ordered by monotonic event id", "Reads and searches never cross session boundaries", "Expired events are removed lazily by reads and pruning"),
     (86_400.0, 31_536_000.0, 256, "fifo"), ("append_event", "read_timeline", "search_events", "prune_events"),
     ("session_id", "kind", "summary", "actor", "importance", "tags", "ttl", "query", "limit"), ("stored", "event_id", "occurred_at", "expires_at", "events", "matches", "removed"), ("example-working-memory",)),
    ("example-preference-memory", "Preference Memory Store", "Revisioned per-session JSON preference store with TTL",
     ("Keys are normalized to lowercase and revisioned per session", "Values are canonical JSON returned as fresh copies", "Updating a live key increments revision and resets expiry"),
     (2_592_000.0, 31_536_000.0, 128, "least_recently_updated"), ("set_preference", "get_preference", "clear_preference", "preference_snapshot"),
     ("session_id", "key", "value", "ttl"), ("stored", "key", "revision", "replaced", "value", "found", "preferences"), ("example-episodic-memory",)),
    ("example-fact-memory", "Semantic Fact Memory", "Confidence-scored per-session subject-predicate-value store",
     ("Triples are normalized and deduplicated by revision", "Scalar value types stay distinct in stored facts", "Capacity eviction prefers lowest confidence then oldest update"),
     (2_592_000.0, 31_536_000.0, 512, "lowest_confidence"), ("assert_fact", "query_facts", "retract_fact", "confidence_report"),
     ("session_id", "subject", "predicate", "value", "confidence", "source", "ttl", "limit", "fact_id"), ("stored", "fact_id", "revision", "replaced", "matches", "retracted", "total_facts"), ("example-preference-memory",)),
    ("example-memory", "Session Memory", "Durable per-session conversation turns with TTL and purge",
     ("Every entry is scoped to one session and ordered by entry id", "Expiry is absolute and evaluated against the injected clock", "Sensitive substrings are refused without reading the clock"),
     (1800.0, 31_536_000.0, 64, "oldest_live"), ("write", "recall", "forget", "purge_expired"),
     ("session_id", "role", "content", "ttl"), ("stored", "entry_id", "expires_at", "entries", "removed", "reason"), ("example-fact-memory",)),
)
MODULE_SPECS: tuple[ModuleSpec, ...] = tuple(ModuleSpec(id=mid, name=name, contract=contract, scope="session", guarantees=guarantees, retention=RetentionPolicy(*retention), sensitive_keys=SENSITIVE_KEYS, capabilities=caps, inputs=inputs, outputs=outputs, requires=requires) for mid, name, contract, guarantees, retention, caps, inputs, outputs, requires in _SPEC_ROWS)
MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple((spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires)
MODULE_CAPABILITIES = tuple(sorted({c for spec in MODULE_SPECS for c in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))

@dataclass(frozen=True)
class CompositionReport:
    """Validated memory system composition."""
    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)
    @property
    def ok(self) -> bool: return self.status == "ok"
    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities), "edges": [list(e) for e in self.edges], "dependencies": {k: list(v) for k, v in self.dependencies.items()}, "diagnostics": [d.to_dict() for d in self.diagnostics]}

def _err(code: str, message: str, source: str = "examples-memory") -> Diagnostic:
    """Build an error diagnostic."""
    return Diagnostic("error", code, message, source)

def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata, retention policies, capabilities, and requirements."""
    diagnostics: list[Diagnostic] = []; seen: set[str] = set(); owners: dict[str, str] = {}
    for module in modules:
        mid = module.id
        if not mid.strip():
            diagnostics.append(_err("EMPTY_MODULE_ID", "module id must be non-empty")); continue
        if mid in seen: diagnostics.append(_err("DUPLICATE_MODULE_ID", f"module id {mid!r} is duplicated", mid))
        seen.add(mid)
        for failed, code, label in (
            (not module.name.strip(), "EMPTY_MODULE_NAME", "name"),
            (not module.contract.strip(), "EMPTY_CONTRACT", "contract"),
            (not module.scope.strip(), "EMPTY_SCOPE", "scope"),
            (not module.guarantees or any(not g.strip() for g in module.guarantees), "MISSING_GUARANTEES", "guarantees"),
            (not module.sensitive_keys or any(not k.strip() for k in module.sensitive_keys), "MISSING_SENSITIVE_KEYS", "sensitive keys"),
            (not module.capabilities, "EMPTY_CAPABILITIES", "capabilities"),
            (not module.inputs or any(not i.strip() for i in module.inputs), "EMPTY_INPUTS", "inputs"),
            (not module.outputs or any(not o.strip() for o in module.outputs), "EMPTY_OUTPUTS", "outputs"),
        ):
            if failed: diagnostics.append(_err(code, f"module {mid!r} must declare {label}", mid))
        p = module.retention; numbers_ok = (not isinstance(p.default_ttl, bool) and isinstance(p.default_ttl, (int, float)) and not isinstance(p.ttl_cap, bool) and isinstance(p.ttl_cap, (int, float)) and math.isfinite(float(p.default_ttl)) and math.isfinite(float(p.ttl_cap)))
        if not numbers_ok or p.default_ttl <= 0 or p.ttl_cap < p.default_ttl or isinstance(p.capacity, bool) or not isinstance(p.capacity, int) or p.capacity < 1 or not p.eviction.strip():
            diagnostics.append(_err("INVALID_RETENTION", f"module {mid!r} has an invalid retention policy", mid))
        if len(set(module.capabilities)) != len(module.capabilities):
            diagnostics.append(_err("DUPLICATE_LOCAL_CAPABILITY", f"module {mid!r} repeats a capability", mid))
        for capability in module.capabilities:
            if capability in SYSTEM_CAPABILITIES: diagnostics.append(_err("CAPABILITY_CONFLICT", f"module {mid!r} reuses system capability {capability!r}", mid))
            elif capability in owners and owners[capability] != mid: diagnostics.append(_err("CAPABILITY_CONFLICT", f"capability {capability!r} is owned by both {owners[capability]!r} and {mid!r}", mid))
            else: owners[capability] = mid
    known = {m.id for m in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement == module.id: diagnostics.append(_err("SELF_REQUIREMENT", f"module {module.id!r} cannot require itself", module.id))
            elif requirement not in known: diagnostics.append(_err("UNKNOWN_REQUIREMENT", f"module {module.id!r} requires unknown {requirement!r}", module.id))
    return diagnostics

def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed lifecycle edges against the known module ids."""
    diagnostics: list[Diagnostic] = []; known_set, seen = set(known), set()
    for source, target in edges:
        if source not in known_set: diagnostics.append(_err("DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: diagnostics.append(_err("DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: diagnostics.append(_err("SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: diagnostics.append(_err("DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics

def _adjacency(modules: Sequence[ModuleSpec]) -> dict[str, set[str]]:
    known = {m.id for m in modules}; adjacency: dict[str, set[str]] = {m.id: set() for m in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement in known and requirement != module.id: adjacency.setdefault(requirement, set()).add(module.id)
    return adjacency

def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set(); visited: set[str] = set(); stack: list[str] = []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node)
        return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None

def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules); indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets: indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0)); order: list[str] = []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency); path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(_err("MEMORY_CYCLE", f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(_err("UNORDERED_MODULE", f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics

def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS, edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete memory system composition."""
    diagnostics = validate_registry(modules); diagnostics.extend(validate_edges(edges, [m.id for m in modules]))
    order, order_diagnostics = topological_order(modules); diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({c for m in modules for c in m.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(status=status, modules=tuple(m.id for m in modules), order=order, capabilities=capabilities, edges=tuple(edges), dependencies={m.id: tuple(m.requires) for m in modules}, diagnostics=tuple(diagnostics))

def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> dict[str, Any]:
    """Return a structured inventory of module contracts and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities: ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values(): owners.sort()
    order, _ = topological_order(modules)
    return {
        "count": len(modules), "order": list(order),
        "modules": [{"id": m.id, "name": m.name, "kind": m.kind, "version": m.version, "contract": m.contract, "scope": m.scope, "guarantees": list(m.guarantees), "retention": {"default_ttl": m.retention.default_ttl, "ttl_cap": m.retention.ttl_cap, "capacity": m.retention.capacity, "eviction": m.retention.eviction}, "sensitive_keys": list(m.sensitive_keys), "capabilities": list(m.capabilities), "inputs": list(m.inputs), "outputs": list(m.outputs), "requires": list(m.requires)} for m in modules],
        "capabilities": dict(sorted(ownership.items())), "system_capabilities": list(SYSTEM_CAPABILITIES),
        "edges": [list(edge) for edge in EDGES], "dependencies": {m.id: list(m.requires) for m in modules},
    }

class InjectedClock:
    """Deterministic clock advanced only by explicit test or demo steps."""
    def __init__(self, start: float = 0.0) -> None:
        if isinstance(start, bool) or not isinstance(start, (int, float)) or not math.isfinite(float(start)): raise SystemError("clock start must be a finite number")
        self.now = float(start)
    def __call__(self) -> float: return self.now
    def advance(self, seconds: float) -> None:
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or not math.isfinite(float(seconds)): raise SystemError("seconds must be a finite number")
        self.now += float(seconds)

class _ReferenceBase:
    """Shared injected-clock access and lazy list-session purge."""
    def __init__(self, clock: Callable[[], float]) -> None: self.clock = clock
    def _now(self) -> float: return float(self.clock())
    def _purge_list(self, session_id: str, now: float) -> int:
        entries = self._sessions.get(session_id, []); kept = [item for item in entries if item["expires_at"] > now]
        if kept: self._sessions[session_id] = kept
        else: self._sessions.pop(session_id, None)
        return len(entries) - len(kept)

class ReferenceWorkingMemory(_ReferenceBase):
    """Reference handler for example-working-memory with FIFO retention."""
    def __init__(self, clock: Callable[[], float], capacity: int = 4, ttl: float = 900.0) -> None:
        super().__init__(clock); self.capacity, self.ttl = capacity, float(ttl); self._sessions: dict[str, list[dict[str, Any]]] = {}; self._next_id = 1; self.pushes = self.refusals = self.evictions = 0
    def push_item(self, session_id: str, content: str, role: str = "user", tags: Iterable[str] = (), ttl: float | None = None) -> dict[str, Any]:
        """Buffer one item with sensitive refusal, lazy purge, and FIFO eviction."""
        blocked = _blocked_key(content, *tags); lifetime = self.ttl if ttl is None else float(ttl)
        if blocked is not None:
            self.refusals += 1; return {"stored": False, "item_id": 0, "buffered": None, "evicted_ids": [], "expired_removed": 0, "reason": f"blocked_key:{blocked}"}
        now = self._now(); expired = self._purge_list(session_id, now); entries = list(self._sessions.get(session_id, [])); evicted: list[int] = []
        if len(entries) >= self.capacity:
            overflow = len(entries) - self.capacity + 1; evicted = [i["item_id"] for i in entries[:overflow]]; entries = entries[overflow:]; self.evictions += len(evicted)
        item = {"item_id": self._next_id, "session_id": session_id, "role": role, "content": content, "tags": tuple(tags), "expires_at": now + lifetime}; self._next_id += 1; entries.append(item); self._sessions[session_id] = entries; self.pushes += 1
        return {"stored": True, "item_id": item["item_id"], "buffered": len(entries), "evicted_ids": evicted, "expired_removed": expired, "reason": ""}
    def peek_recent(self, session_id: str, limit: int = 10) -> dict[str, Any]:
        """Return the newest live items for one session in chronological order."""
        now = self._now(); expired = self._purge_list(session_id, now); live = self._sessions.get(session_id, []); truncated = len(live) > limit
        return {"items": [dict(i) for i in (live[-limit:] if truncated else live)], "live_count": len(live), "expired_removed": expired, "truncated": truncated}
    def clear_session(self, session_id: str) -> dict[str, Any]:
        """Remove every buffered item for one session."""
        entries = self._sessions.pop(session_id, None)
        if entries is None: return {"removed": 0, "expired_included": 0, "remaining_sessions": len(self._sessions)}
        now = self._now(); expired = sum(1 for i in entries if i["expires_at"] <= now)
        return {"removed": len(entries), "expired_included": expired, "remaining_sessions": len(self._sessions)}
    def buffer_stats(self, session_id: str | None = None) -> dict[str, Any]:
        """Return global or session-scoped buffer statistics."""
        now = self._now(); scopes = list(self._sessions.values()) if session_id is None else [self._sessions.get(session_id, [])]; total = sum(len(v) for v in scopes); live = sum(1 for v in scopes for i in v if i["expires_at"] > now)
        return {"scope": "all" if session_id is None else session_id, "sessions": sum(1 for v in scopes if v), "items": total, "live_items": live, "expired_items": total - live, "pushes_total": self.pushes, "refusals_total": self.refusals, "evictions_total": self.evictions}

class ReferenceEpisodicLog(_ReferenceBase):
    """Reference handler for example-episodic-memory with FIFO retention."""
    def __init__(self, clock: Callable[[], float], max_events: int = 16, ttl: float = 86_400.0) -> None:
        super().__init__(clock); self.max_events, self.ttl = max_events, float(ttl); self._sessions: dict[str, list[dict[str, Any]]] = {}; self._next_id = 1; self.refusals = 0
    def append_event(self, session_id: str, kind: str, summary: str, actor: str = "user", importance: int = 3, tags: Iterable[str] = (), ttl: float | None = None) -> dict[str, Any]:
        """Append one event with sensitive refusal and FIFO capacity eviction."""
        kind_value, actor_value = kind.strip().lower(), actor.strip().lower(); blocked = _blocked_key(kind_value, actor_value, summary, *tags)
        if blocked is not None:
            self.refusals += 1; return {"stored": False, "event_id": 0, "occurred_at": 0.0, "expires_at": 0.0, "retained": 0, "evicted_ids": [], "expired_removed": 0, "reason": f"blocked_key:{blocked}"}
        now = self._now(); expired = self._purge_list(session_id, now); entries = list(self._sessions.get(session_id, [])); evicted: list[int] = []
        if len(entries) >= self.max_events:
            overflow = len(entries) - self.max_events + 1; evicted = [e["event_id"] for e in entries[:overflow]]; entries = entries[overflow:]
        event = {"event_id": self._next_id, "session_id": session_id, "kind": kind_value, "summary": summary, "actor": actor_value, "importance": importance, "tags": tuple(tags), "occurred_at": now, "expires_at": now + (self.ttl if ttl is None else float(ttl))}; self._next_id += 1; entries.append(event); self._sessions[session_id] = entries
        return {"stored": True, "event_id": event["event_id"], "occurred_at": now, "expires_at": event["expires_at"], "retained": len(entries), "evicted_ids": evicted, "expired_removed": expired, "reason": ""}
    def read_timeline(self, session_id: str, limit: int | None = None, since: float | None = None, until: float | None = None) -> dict[str, Any]:
        """Return live events for one session in chronological order."""
        now = self._now(); expired = self._purge_list(session_id, now); live = self._sessions.get(session_id, []); selected = [e for e in live if (since is None or e["occurred_at"] >= since) and (until is None or e["occurred_at"] <= until)]; truncated = limit is not None and len(selected) > limit
        if truncated: selected = selected[-limit:]
        return {"session_id": session_id, "events": [dict(e) for e in selected], "total_live": len(live), "expired_removed": expired, "truncated": truncated}
    def search_events(self, session_id: str, query: str = "", kinds: Iterable[str] = (), min_importance: int = 1, limit: int | None = None) -> dict[str, Any]:
        """Search live events by text, kind, and importance."""
        now = self._now(); expired = self._purge_list(session_id, now); live = self._sessions.get(session_id, []); needle, kind_filter = query.lower(), {k.lower() for k in kinds}; matches: list[dict[str, Any]] = []
        for event in live:
            if event["importance"] < min_importance or (kind_filter and event["kind"] not in kind_filter): continue
            if needle and not any(needle in text for text in (event["summary"].lower(), event["kind"], event["actor"], *(t.lower() for t in event["tags"]))): continue
            matches.append(event)
        truncated = limit is not None and len(matches) > limit
        if truncated: matches = matches[-limit:]
        return {"session_id": session_id, "query": query, "matches": [dict(e) for e in matches], "searched_live": len(live), "expired_removed": expired, "truncated": truncated}
    def prune_events(self, session_id: str | None = None) -> dict[str, Any]:
        """Remove expired events globally or within one session."""
        now = self._now()
        if session_id is not None:
            existed = session_id in self._sessions; removed = self._purge_list(session_id, now); remaining = len(self._sessions.get(session_id, []))
            return {"scope": session_id, "removed": removed, "sessions_scanned": 1 if existed else 0, "sessions_removed": 1 if existed and remaining == 0 and removed > 0 else 0, "remaining_live": remaining}
        scanned = len(self._sessions); removed_total = removed_sessions = 0
        for key in list(self._sessions):
            kept = [e for e in self._sessions[key] if e["expires_at"] > now]; removed_total += len(self._sessions[key]) - len(kept)
            if kept: self._sessions[key] = kept
            else: del self._sessions[key]; removed_sessions += 1
        return {"scope": "all", "removed": removed_total, "sessions_scanned": scanned, "sessions_removed": removed_sessions, "remaining_live": sum(len(v) for v in self._sessions.values())}

class ReferencePreferenceStore(_ReferenceBase):
    """Reference handler for example-preference-memory with revisioned JSON."""
    def __init__(self, clock: Callable[[], float], max_preferences: int = 8, ttl: float = 2_592_000.0) -> None:
        super().__init__(clock); self.max_preferences, self.ttl = max_preferences, float(ttl); self._sessions: dict[str, dict[str, dict[str, Any]]] = {}; self.refusals = 0
    def _purge_store(self, session_id: str, now: float) -> int:
        store = self._sessions.get(session_id)
        if not store: return 0
        expired = [k for k, r in store.items() if r["expires_at"] <= now]
        for key in expired: del store[key]
        if not store: del self._sessions[session_id]
        return len(expired)
    def set_preference(self, session_id: str, key: str, value: Any, ttl: float | None = None) -> dict[str, Any]:
        """Store a canonical JSON value with revisioning and sensitive refusal."""
        lifetime = self.ttl if ttl is None else float(ttl); normalized = key.strip().lower(); canonical = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False); blocked = _blocked_key(normalized, canonical)
        if blocked is not None:
            self.refusals += 1; return {"stored": False, "key": normalized, "revision": 0, "replaced": False, "updated_at": 0.0, "expires_at": 0.0, "evicted_keys": [], "expired_removed": 0, "reason": f"blocked_key:{blocked}"}
        now = self._now(); expired = self._purge_store(session_id, now); store = self._sessions.setdefault(session_id, {}); existing = store.get(normalized); evicted: list[str] = []
        if existing is None:
            if len(store) >= self.max_preferences:
                victim = min(store, key=lambda c: (store[c]["updated_at"], c)); del store[victim]; evicted.append(victim)
            revision, replaced = 1, False
        else: revision, replaced = existing["revision"] + 1, True
        store[normalized] = {"value_json": canonical, "revision": revision, "updated_at": now, "expires_at": now + lifetime}
        return {"stored": True, "key": normalized, "revision": revision, "replaced": replaced, "updated_at": now, "expires_at": now + lifetime, "evicted_keys": evicted, "expired_removed": expired, "reason": ""}
    def get_preference(self, session_id: str, key: str) -> dict[str, Any]:
        """Return a fresh copy of a live preference or a structured miss."""
        normalized, now = key.strip().lower(), self._now(); store = self._sessions.get(session_id); record = None if store is None else store.get(normalized)
        if record is None: return {"key": normalized, "found": False, "value": None, "revision": 0, "expired": False, "reason": "not_found"}
        if record["expires_at"] <= now:
            del store[normalized]
            if not store: del self._sessions[session_id]
            return {"key": normalized, "found": False, "value": None, "revision": 0, "expired": True, "reason": "expired"}
        return {"key": normalized, "found": True, "value": copy.deepcopy(json.loads(record["value_json"])), "revision": record["revision"], "expired": False, "reason": ""}
    def clear_preference(self, session_id: str, key: str) -> dict[str, Any]:
        """Remove one preference and report whether it was live or expired."""
        normalized = key.strip().lower(); store = self._sessions.get(session_id); record = None if store is None else store.get(normalized)
        if record is None: return {"key": normalized, "cleared": False, "expired": False, "reason": "not_found"}
        expired = record["expires_at"] <= self._now(); del store[normalized]
        if not store: del self._sessions[session_id]
        return {"key": normalized, "cleared": not expired, "expired": expired, "reason": "expired" if expired else ""}
    def preference_snapshot(self, session_id: str) -> dict[str, Any]:
        """Return sorted live preferences for one session."""
        expired = self._purge_store(session_id, self._now()); store = self._sessions.get(session_id, {}); items = [{"key": k, "value": copy.deepcopy(json.loads(store[k]["value_json"])), "revision": store[k]["revision"], "updated_at": store[k]["updated_at"], "expires_at": store[k]["expires_at"]} for k in sorted(store)]
        return {"session_id": session_id, "preferences": items, "total": len(items), "expired_removed": expired}

class ReferenceFactStore(_ReferenceBase):
    """Reference handler for example-fact-memory with confidence retention."""
    def __init__(self, clock: Callable[[], float], max_facts: int = 8, ttl: float = 2_592_000.0) -> None:
        super().__init__(clock); self.max_facts, self.ttl = max_facts, float(ttl); self._sessions: dict[str, list[dict[str, Any]]] = {}; self._next_id = 1; self.refusals = 0
    @staticmethod
    def _canonical_value(value: Any) -> str:
        return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    def assert_fact(self, session_id: str, subject: str, predicate: str, value: Any, confidence: float = 1.0, source: str = "user", ttl: float | None = None) -> dict[str, Any]:
        """Assert or update a subject-predicate-value fact with confidence."""
        lifetime = self.ttl if ttl is None else float(ttl); subject_value, predicate_value, source_value = subject.strip().lower(), predicate.strip().lower(), source.strip().lower(); canonical = self._canonical_value(value); blocked = _blocked_key(subject_value, predicate_value, source_value, canonical)
        if blocked is not None:
            self.refusals += 1; return {"stored": False, "fact_id": 0, "revision": 0, "replaced": False, "confidence": 0.0, "updated_at": 0.0, "expires_at": 0.0, "evicted_ids": [], "expired_removed": 0, "reason": f"blocked_key:{blocked}"}
        now = self._now(); expired = self._purge_list(session_id, now); entries = list(self._sessions.get(session_id, [])); index = next((pos for pos, fact in enumerate(entries) if fact["subject"] == subject_value and fact["predicate"] == predicate_value and self._canonical_value(fact["value"]) == canonical), None); evicted: list[int] = []
        if index is not None:
            old = entries[index]; fact = {"fact_id": old["fact_id"], "session_id": session_id, "subject": subject_value, "predicate": predicate_value, "value": value, "confidence": float(confidence), "source": source_value, "revision": old["revision"] + 1, "asserted_at": old["asserted_at"], "updated_at": now, "expires_at": now + lifetime}; entries[index] = fact; replaced = True
        else:
            if len(entries) >= self.max_facts:
                victim = min(entries, key=lambda i: (i["confidence"], i["updated_at"], i["fact_id"])); entries.remove(victim); evicted.append(victim["fact_id"])
            fact = {"fact_id": self._next_id, "session_id": session_id, "subject": subject_value, "predicate": predicate_value, "value": value, "confidence": float(confidence), "source": source_value, "revision": 1, "asserted_at": now, "updated_at": now, "expires_at": now + lifetime}; self._next_id += 1; entries.append(fact); replaced = False
        self._sessions[session_id] = entries
        return {"stored": True, "fact_id": fact["fact_id"], "revision": fact["revision"], "replaced": replaced, "confidence": fact["confidence"], "updated_at": now, "expires_at": fact["expires_at"], "evicted_ids": evicted, "expired_removed": expired, "reason": ""}
    def query_facts(self, session_id: str, subject: str | None = None, predicate: str | None = None, min_confidence: float = 0.0, limit: int | None = None) -> dict[str, Any]:
        """Query live facts in one session with deterministic ranking."""
        expired = self._purge_list(session_id, self._now()); live = self._sessions.get(session_id, []); subject_filter = None if subject is None else subject.strip().lower(); predicate_filter = None if predicate is None else predicate.strip().lower(); filtered = [f for f in live if (subject_filter is None or f["subject"] == subject_filter) and (predicate_filter is None or f["predicate"] == predicate_filter) and f["confidence"] >= min_confidence]; ordered = sorted(filtered, key=lambda f: (f["subject"], f["predicate"], -f["confidence"], f["fact_id"])); matched_total = len(ordered); truncated = limit is not None and matched_total > limit
        if truncated: ordered = ordered[:limit]
        return {"session_id": session_id, "matches": [dict(f) for f in ordered], "total_live": len(live), "matched_total": matched_total, "truncated": truncated, "expired_removed": expired}
    def retract_fact(self, session_id: str, fact_id: int) -> dict[str, Any]:
        """Retract one fact, reporting live, expired, or missing."""
        now = self._now(); entries = self._sessions.get(session_id); target = None if entries is None else next((f for f in entries if f["fact_id"] == fact_id), None)
        if entries is None or target is None: return {"fact_id": fact_id, "retracted": False, "expired": False, "reason": "not_found"}
        expired = target["expires_at"] <= now; entries.remove(target)
        if not entries: del self._sessions[session_id]
        return {"fact_id": fact_id, "retracted": not expired, "expired": expired, "reason": "expired" if expired else ""}
    def confidence_report(self, session_id: str) -> dict[str, Any]:
        """Summarize the confidence distribution of live facts."""
        expired = self._purge_list(session_id, self._now()); values = [f["confidence"] for f in self._sessions.get(session_id, [])]
        if not values: return {"total_facts": 0, "mean_confidence": None, "min_confidence": None, "max_confidence": None, "high_confidence": 0, "medium_confidence": 0, "low_confidence": 0, "expired_removed": expired}
        return {"total_facts": len(values), "mean_confidence": sum(values) / len(values), "min_confidence": min(values), "max_confidence": max(values), "high_confidence": sum(1 for v in values if v >= 0.8), "medium_confidence": sum(1 for v in values if 0.5 <= v < 0.8), "low_confidence": sum(1 for v in values if v < 0.5), "expired_removed": expired}

class ReferenceSessionMemory(_ReferenceBase):
    """Reference handler for example-memory with per-session TTL and purge."""
    def __init__(self, clock: Callable[[], float], ttl: float = 1800.0, max_entries: int = 64) -> None:
        super().__init__(clock); self.ttl, self.max_entries = float(ttl), max_entries; self._sessions: dict[str, list[dict[str, Any]]] = {}; self._next_id = 1; self.accepted = self.refused = self.evictions = self.purged = self.forgets = 0
    def write(self, session_id: str, role: str, content: str, ttl: float | None = None) -> dict[str, Any]:
        """Append one validated turn, refusing sensitive content before the clock."""
        lifetime = self.ttl if ttl is None else float(ttl)
        if role not in ALLOWED_ROLES: raise SystemError(f"role must be one of {ALLOWED_ROLES}")
        blocked = _blocked_key(content)
        if blocked is not None:
            self.refused += 1; return {"session_id": session_id, "entry_id": 0, "expires_at": 0.0, "stored": False, "reason": f"blocked_key:{blocked}"}
        now = self._now(); entries = self._sessions.setdefault(session_id, []); live = [e for e in entries if e["expires_at"] > now]; evicted: list[int] = []
        if len(live) >= self.max_entries:
            overflow = len(live) - self.max_entries + 1
            for victim in live[:overflow]: entries.remove(victim); evicted.append(victim["entry_id"])
            self.evictions += len(evicted)
        entry = {"session_id": session_id, "entry_id": self._next_id, "role": role, "content": content, "created_at": now, "expires_at": now + lifetime}; self._next_id += 1; entries.append(entry); self.accepted += 1
        return {"session_id": session_id, "entry_id": entry["entry_id"], "expires_at": entry["expires_at"], "stored": True, "reason": "", "evicted_ids": evicted}
    def recall(self, session_id: str) -> list[dict[str, Any]]:
        """Return live entries for one session in insertion order."""
        now = self._now(); return [{"session_id": i["session_id"], "entry_id": i["entry_id"], "role": i["role"], "content": i["content"], "expires_at": i["expires_at"]} for i in self._sessions.get(session_id, []) if i["expires_at"] > now]
    def forget(self, session_id: str) -> int:
        """Remove every stored entry for one session and return the count."""
        entries = self._sessions.pop(session_id, None); self.forgets += 1; return 0 if entries is None else len(entries)
    def purge_expired(self) -> int:
        """Remove every expired entry across sessions and return the count."""
        now = self._now(); removed = 0
        for session_id in list(self._sessions):
            entries = self._sessions[session_id]; kept = [e for e in entries if e["expires_at"] > now]; removed += len(entries) - len(kept)
            if kept: self._sessions[session_id] = kept
            else: del self._sessions[session_id]
        self.purged += removed; return removed
    def stats(self) -> dict[str, Any]:
        """Return live counts and lifetime counters for the session store."""
        now = self._now(); total = sum(len(v) for v in self._sessions.values()); live = sum(1 for v in self._sessions.values() for e in v if e["expires_at"] > now)
        return {"sessions": len(self._sessions), "live_entries": live, "expired_entries": total - live, "writes_accepted": self.accepted, "writes_refused": self.refused, "evictions": self.evictions, "purges_expired": self.purged, "forgets": self.forgets, "next_entry_id": self._next_id}

def simulate_lifecycle(session_id: str = DEFAULT_SESSION_ID, other_session_id: str = DEFAULT_OTHER_SESSION_ID, clock_start: float = DEFAULT_CLOCK_START) -> dict[str, Any]:
    """Run a deterministic end-to-end memory lifecycle across all five handlers."""
    for label, value in (("session_id", session_id), ("other_session_id", other_session_id)):
        if not isinstance(value, str) or not value.strip() or "\x00" in value or len(value) > 128: raise SystemError(f"{label} must be a non-empty string up to 128 characters without NUL")
    if session_id == other_session_id: raise SystemError("session_id and other_session_id must differ")
    if isinstance(clock_start, bool) or not isinstance(clock_start, (int, float)) or not math.isfinite(float(clock_start)): raise SystemError("clock_start must be a finite number")
    clock = InjectedClock(float(clock_start)); working = ReferenceWorkingMemory(clock, capacity=4, ttl=900.0); episodic = ReferenceEpisodicLog(clock, max_events=16, ttl=86_400.0); preferences = ReferencePreferenceStore(clock, max_preferences=8, ttl=2_592_000.0); facts = ReferenceFactStore(clock, max_facts=8, ttl=2_592_000.0); session = ReferenceSessionMemory(clock, ttl=1800.0, max_entries=64); trace: list[dict[str, Any]] = []; w, e, p, f, s = MODULES
    def call(step: str, module: str, capability: str, func: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
        outcome = func(*args, **kwargs); trace.append({"step": step, "module": module, "capability": capability, "outcome": outcome}); return outcome
    for content, role, tags in (("Customer reports duplicate charge", "user", ("billing",)), ("Ledger shows two pending authorizations", "tool", ("billing", "ledger")), ("Draft refund reply", "assistant", ("draft",))):
        call("working.push_item", w, "push_item", working.push_item, session_id, content, role=role, tags=tags)
    working_denied = call("working.push_item", w, "push_item", working.push_item, session_id, "api_key=sk-demo-value"); working_other = call("working.push_item", w, "push_item", working.push_item, other_session_id, "Isolated scratch note")
    call("working.push_item", w, "push_item", working.push_item, session_id, "Temporary checkout note", role="assistant", ttl=50.0); call("working.peek_recent", w, "peek_recent", working.peek_recent, session_id, limit=2)
    cleared_other = call("working.clear_session", w, "clear_session", working.clear_session, other_session_id); cleared_again = call("working.clear_session", w, "clear_session", working.clear_session, other_session_id); call("working.buffer_stats", w, "buffer_stats", working.buffer_stats, session_id)
    for kind, summary, actor, importance, tags in (("contact", "Customer reported duplicate charge on invoice 1042", "user", 4, ("billing",)), ("tool_check", "Ledger confirmed two pending authorizations", "tools.ledger", 3, ("billing", "ledger")), ("refund_drafted", "Refund draft prepared for manager approval", "assistant", 5, ("billing", "draft"))):
        call("episodic.append_event", e, "append_event", episodic.append_event, session_id, kind, summary, actor=actor, importance=importance, tags=tags)
    event_denied = call("episodic.append_event", e, "append_event", episodic.append_event, session_id, "note", "token=do-not-store"); event_other = call("episodic.append_event", e, "append_event", episodic.append_event, other_session_id, "note", "Other session event", importance=2); call("episodic.append_event", e, "append_event", episodic.append_event, session_id, "checkout", "Temporary checkout event", importance=1, ttl=50.0)
    call("episodic.read_timeline", e, "read_timeline", episodic.read_timeline, session_id, limit=2); call("episodic.search_events", e, "search_events", episodic.search_events, session_id, query="billing", kinds=("contact", "tool_check", "refund_drafted"), min_importance=4); call("episodic.prune_events", e, "prune_events", episodic.prune_events, other_session_id)
    for key, value, ttl in (("reply.tone", "concise", 3600.0), ("locale", "en-GB", 3600.0), ("reply.tone", "friendly", 3600.0)):
        call("preference.set_preference", p, "set_preference", preferences.set_preference, session_id, key, value, ttl=ttl)
    pref_denied = call("preference.set_preference", p, "set_preference", preferences.set_preference, session_id, "api_key", "sk-demo-value"); call("preference.set_preference", p, "set_preference", preferences.set_preference, session_id, "digest.frequency", "daily", ttl=50.0); pref_other = call("preference.set_preference", p, "set_preference", preferences.set_preference, other_session_id, "reply.tone", "formal")
    call("preference.get_preference", p, "get_preference", preferences.get_preference, session_id, "reply.tone"); call("preference.get_preference", p, "get_preference", preferences.get_preference, session_id, "missing.key"); call("preference.preference_snapshot", p, "preference_snapshot", preferences.preference_snapshot, session_id); call("preference.clear_preference", p, "clear_preference", preferences.clear_preference, other_session_id, "reply.tone"); call("preference.clear_preference", p, "clear_preference", preferences.clear_preference, other_session_id, "reply.tone")
    call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "plan", "gold", confidence=0.95, source="crm"); call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "refund_pending", True, confidence=0.8, source="ledger"); call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "risk_score", 0.35, confidence=0.55, source="model")
    fact_updated = call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "plan", "gold", confidence=0.97, source="crm"); fact_denied = call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "note", "password=hunter2", confidence=0.9); fact_other = call("fact.assert_fact", f, "assert_fact", facts.assert_fact, other_session_id, "customer:1042", "plan", "silver", confidence=0.6)
    call("fact.assert_fact", f, "assert_fact", facts.assert_fact, session_id, "customer:1042", "temporary_flag", "promo", confidence=0.4, ttl=50.0); call("fact.assert_fact", f, "assert_fact", facts.assert_fact, other_session_id, "customer:1042", "promo", "spring", confidence=0.5, ttl=50.0); call("fact.query_facts", f, "query_facts", facts.query_facts, session_id, subject="customer:1042", min_confidence=0.5); call("fact.query_facts", f, "query_facts", facts.query_facts, session_id, limit=2)
    report = call("fact.confidence_report", f, "confidence_report", facts.confidence_report, session_id); call("fact.retract_fact", f, "retract_fact", facts.retract_fact, session_id, 3); call("fact.retract_fact", f, "retract_fact", facts.retract_fact, session_id, 3)
    call("session.write", s, "write", session.write, session_id, "user", "My invoice shows two charges for order 1042"); call("session.write", s, "write", session.write, session_id, "assistant", "I can help verify the duplicate charge"); call("session.write", s, "write", session.write, session_id, "tool", "Ledger lookup returned two pending authorizations", ttl=50.0)
    entry_denied = call("session.write", s, "write", session.write, session_id, "user", "My password is hunter2"); entry_other = call("session.write", s, "write", session.write, other_session_id, "user", "Unrelated session turn"); call("session.recall", s, "recall", session.recall, session_id); call("session.recall", s, "recall", session.recall, other_session_id); call("session.forget", s, "forget", session.forget, other_session_id); forgotten_other_again = call("session.forget", s, "forget", session.forget, other_session_id)
    clock.advance(60.0)
    peek_later = call("working.peek_recent", w, "peek_recent", working.peek_recent, session_id, limit=10); call("working.push_item", w, "push_item", working.push_item, session_id, "Follow-up scheduled for tomorrow", role="assistant", tags=("follow-up",)); overflow = call("working.push_item", w, "push_item", working.push_item, session_id, "Overflow note replacing oldest context"); stats_later = call("working.buffer_stats", w, "buffer_stats", working.buffer_stats); call("working.clear_session", w, "clear_session", working.clear_session, session_id)
    pruned_global = call("episodic.prune_events", e, "prune_events", episodic.prune_events); timeline_later = call("episodic.read_timeline", e, "read_timeline", episodic.read_timeline, session_id, since=float(clock_start), until=clock()); call("episodic.search_events", e, "search_events", episodic.search_events, session_id, query="refund", min_importance=5); pruned_again = call("episodic.prune_events", e, "prune_events", episodic.prune_events, session_id)
    call("preference.get_preference", p, "get_preference", preferences.get_preference, session_id, "digest.frequency"); call("preference.preference_snapshot", p, "preference_snapshot", preferences.preference_snapshot, session_id); call("preference.clear_preference", p, "clear_preference", preferences.clear_preference, session_id, "locale"); snapshot_final = call("preference.preference_snapshot", p, "preference_snapshot", preferences.preference_snapshot, session_id)
    retract_expired = call("fact.retract_fact", f, "retract_fact", facts.retract_fact, session_id, 5); call("fact.query_facts", f, "query_facts", facts.query_facts, other_session_id); session_query = call("fact.query_facts", f, "query_facts", facts.query_facts, session_id); final_report = call("fact.confidence_report", f, "confidence_report", facts.confidence_report, session_id)
    recalled_later = call("session.recall", s, "recall", session.recall, session_id); call("session.purge_expired", s, "purge_expired", session.purge_expired); purged_again = call("session.purge_expired", s, "purge_expired", session.purge_expired); call("session.forget", s, "forget", session.forget, session_id); call("session.recall", s, "recall", session.recall, session_id)
    capabilities_exercised = sorted({entry["capability"] for entry in trace})
    checks = {
        "all_capabilities_exercised": capabilities_exercised == sorted(MODULE_CAPABILITIES),
        "session_isolation": bool(working_other["stored"] and cleared_other["removed"] == 1 and event_other["stored"] and pref_other["stored"] and fact_other["stored"] and entry_other["stored"]),
        "sensitive_refusals": [working_denied["reason"], event_denied["reason"], pref_denied["reason"], fact_denied["reason"], entry_denied["reason"]] == ["blocked_key:api_key", "blocked_key:token", "blocked_key:api_key", "blocked_key:password", "blocked_key:password"],
        "ttl_expiry": bool(peek_later["expired_removed"] == 1 and pruned_global["removed"] == 1 and retract_expired["expired"] is True and len(recalled_later) == 2),
        "retention_eviction": bool(overflow["evicted_ids"] == [1] and stats_later["evictions_total"] == 1),
        "idempotent_maintenance": bool(cleared_again["removed"] == 0 and pruned_again["removed"] == 0 and forgotten_other_again == 0 and purged_again == 0),
        "revision_and_confidence": bool(fact_updated["revision"] == 2 and fact_updated["replaced"] is True and snapshot_final["preferences"][0]["revision"] == 2 and report["total_facts"] == 4),
    }
    return {"session_id": session_id, "other_session_id": other_session_id, "clock_start": float(clock_start), "clock_end": clock(), "modules_exercised": list(MODULES), "capabilities_exercised": capabilities_exercised, "checks": checks, "working_memory": {"stats": working.buffer_stats()}, "episodic_memory": {"session_timeline_ids": [event["event_id"] for event in timeline_later["events"]], "remaining_live_after_prune": pruned_global["remaining_live"]}, "preferences": {"snapshot_keys": [item["key"] for item in snapshot_final["preferences"]], "snapshot_total": snapshot_final["total"]}, "facts": {"total_facts": final_report["total_facts"], "mean_confidence": final_report["mean_confidence"], "high_confidence": final_report["high_confidence"], "matching_ids": [fact["fact_id"] for fact in session_query["matches"]]}, "session_memory": {"stats": session.stats(), "recalled_ids": [item["entry_id"] for item in recalled_later]}, "trace": trace}

def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [d.format() for d in report.diagnostics if d.severity == "error"]; warnings = [d.format() for d in report.diagnostics if d.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges], "dependencies": {k: list(v) for k, v in report.dependencies.items()}, "diagnostics": [d.to_dict() for d in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping): result.update(status="error", reason="invalid payload", errors=errors + ["INVALID_PAYLOAD: payload must be an object"]); return result
    options = dict(payload or {}); unknown = sorted(set(options) - {"session_id", "other_session_id", "clock_start"})
    if unknown: result.update(status="error", reason="unknown payload keys", errors=errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]); return result
    try:
        scenario = simulate_lifecycle(options.get("session_id", DEFAULT_SESSION_ID), options.get("other_session_id", DEFAULT_OTHER_SESSION_ID), options.get("clock_start", DEFAULT_CLOCK_START))
    except SystemError as exc:
        result.update(status="error", reason="invalid demo options", errors=errors + [f"INVALID_OPTIONS: {exc}"]); return result
    failed = sorted(name for name, passed in scenario["checks"].items() if not passed); result["result"] = scenario; result["trace"] = scenario["trace"]
    if failed: result.update(status="error", reason="lifecycle checks failed", errors=errors + [f"LIFECYCLE_CHECK_FAILED: {', '.join(failed)}"])
    return result
```

## Tests

### Input

```yaml
mode: demo
session_id: mem-demo
clock_start: 1000.0
```

### Expected

```yaml
status: ok
module_count: 5
capability_count: 24
checks_passed: true
```

```python
def _spec(module_id, caps, requires=(), **overrides):
    base = {"id": module_id, "name": module_id.title(), "contract": "contract", "scope": "session", "guarantees": ("guarantee",), "retention": RetentionPolicy(60.0, 3600.0, 8, "fifo"), "sensitive_keys": SENSITIVE_KEYS, "capabilities": caps, "inputs": ("session_id",), "outputs": ("result",), "requires": requires}
    base.update(overrides)
    return ModuleSpec(**base)

def test_memory_composition():
    report = validate_composition()
    assert report.ok and report.modules == MODULES
    assert report.order == ("example-working-memory", "example-episodic-memory", "example-preference-memory", "example-fact-memory", "example-memory")
    assert report.edges == tuple((MODULES[i], MODULES[i + 1]) for i in range(4))
    assert len(MODULE_CAPABILITIES) == 20 and len(set(MODULE_CAPABILITIES)) == 20 and len(CAPABILITIES) == 24
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities) and report.dependencies["example-memory"] == ("example-fact-memory",)

def test_registry_validation_errors():
    codes = lambda modules: {d.code for d in validate_registry(modules)}
    assert "DUPLICATE_MODULE_ID" in codes(MODULE_SPECS + (MODULE_SPECS[0],))
    assert "CAPABILITY_CONFLICT" in codes(MODULE_SPECS + (_spec("extra", ("write",)),)) and "CAPABILITY_CONFLICT" in codes((_spec("reserved", ("validate",)),))
    assert "DUPLICATE_LOCAL_CAPABILITY" in codes((_spec("local", ("cap", "cap")),))
    empty = (_spec("empty", ("only",), name=" ", contract="", scope="", guarantees=(), sensitive_keys=(), inputs=(), outputs=()),)
    assert {"EMPTY_MODULE_NAME", "EMPTY_CONTRACT", "EMPTY_SCOPE", "MISSING_GUARANTEES", "MISSING_SENSITIVE_KEYS", "EMPTY_INPUTS", "EMPTY_OUTPUTS"} <= codes(empty)
    assert "EMPTY_CAPABILITIES" in codes((_spec("nocaps", ()),)) and "INVALID_RETENTION" in codes((_spec("ret", ("rc",), retention=RetentionPolicy(0.0, 10.0, 0, "")),))
    assert "UNKNOWN_REQUIREMENT" in codes((_spec("broken", ("b1",), requires=("missing",)),)) and "SELF_REQUIREMENT" in codes((_spec("own", ("o1",), requires=("own",)),))
    assert "EMPTY_MODULE_ID" in codes((_spec(" ", ("e1",)),))

def test_graph_cycle_and_edges():
    a, b = _spec("a", ("a1",), requires=("b",)), _spec("b", ("b1",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == () and any(d.code == "MEMORY_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "MEMORY_CYCLE", "UNORDERED_MODULE"} <= {d.code for d in report.diagnostics}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE"} <= {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b"), ("missing", "a")), ("a", "b"))}
    chain = (_spec("third", ("c3",), requires=("second",)), _spec("first", ("c1",)), _spec("second", ("c2",), requires=("first",)))
    order, diagnostics = topological_order(chain)
    assert order == ("first", "second", "third") and diagnostics == []

def test_validate_and_inventory_modes():
    validated = run_system("validate"); inv = run_system("inventory"); modules = inv["inventory"]["modules"]
    assert validated["status"] == "ok" and validated["mode"] == "validate" and validated["errors"] == [] and validated["warnings"] == []
    assert validated["inventory"]["count"] == 5 and validated["inventory"]["order"] == list(MODULES) and validated["inventory"]["capabilities"]["write"] == ["example-memory"]
    assert inv["status"] == "ok" and inv["mode"] == "inventory" and [m["id"] for m in modules] == list(MODULES)
    assert all(m["guarantees"] and m["retention"]["capacity"] > 0 and m["sensitive_keys"] == list(SENSITIVE_KEYS) for m in modules)
    assert inv["inventory"]["edges"] == [list(edge) for edge in EDGES] and inv["inventory"]["dependencies"]["example-working-memory"] == []

def _outcomes(trace, step):
    return [entry["outcome"] for entry in trace if entry["step"] == step]

def test_demo_lifecycle_success():
    result = run_system("demo"); scenario = result["result"]
    assert result["status"] == "ok" and result["errors"] == [] and result["modules"] == list(MODULES) and result["order"] == list(MODULES)
    assert result["trace"] == scenario["trace"] and len(result["trace"]) >= 60
    assert scenario["modules_exercised"] == list(MODULES) and scenario["capabilities_exercised"] == sorted(MODULE_CAPABILITIES)
    assert all(scenario["checks"].values()) and len(scenario["checks"]) == 7
    assert scenario["clock_start"] == 1000.0 and scenario["clock_end"] == 1060.0 and scenario["working_memory"]["stats"]["sessions"] == 0
    assert scenario["preferences"]["snapshot_keys"] == ["reply.tone"] and scenario["facts"]["total_facts"] == 2 and scenario["facts"]["high_confidence"] == 2
    assert scenario["facts"]["matching_ids"] == [1, 2] and scenario["session_memory"]["stats"]["sessions"] == 0 and scenario["session_memory"]["recalled_ids"] == [1, 2]

def test_demo_lifecycle_details():
    trace = run_system("demo")["result"]["trace"]
    outcomes = [e["outcome"] for e in trace if isinstance(e["outcome"], dict)]
    denied = [o["reason"] for o in outcomes if o.get("stored") is False and "reason" in o]
    assert len(denied) == 5 and denied.count("blocked_key:api_key") == 2 and denied.count("blocked_key:token") == 1 and denied.count("blocked_key:password") == 2
    assert any(o.get("evicted_ids") == [1] for o in outcomes) and len([o for o in outcomes if o.get("revision") == 2]) >= 2
    assert {"fact.retract_fact", "preference.get_preference"} <= {e["step"] for e in trace if isinstance(e["outcome"], dict) and e["outcome"].get("expired") is True}
    timelines = _outcomes(trace, "episodic.read_timeline"); searches = _outcomes(trace, "episodic.search_events"); prunes = _outcomes(trace, "episodic.prune_events")
    assert [e["event_id"] for e in timelines[0]["events"]] == [3, 5] and timelines[0]["total_live"] == 4 and timelines[0]["truncated"] is True
    assert [e["event_id"] for e in timelines[1]["events"]] == [1, 2, 3] and timelines[1]["truncated"] is False
    assert [e["event_id"] for e in searches[0]["matches"]] == [1, 3] and [e["event_id"] for e in searches[1]["matches"]] == [3]
    assert prunes[1]["removed"] == 1 and prunes[1]["sessions_scanned"] == 2 and prunes[2]["removed"] == 0
    pref_gets = _outcomes(trace, "preference.get_preference")
    assert pref_gets[0]["found"] is True and pref_gets[0]["value"] == "friendly" and pref_gets[0]["revision"] == 2 and pref_gets[1]["reason"] == "not_found" and pref_gets[2]["reason"] == "expired"
    reports = _outcomes(trace, "fact.confidence_report")
    assert reports[0]["total_facts"] == 4 and round(reports[0]["mean_confidence"], 6) == 0.68 and (reports[0]["high_confidence"], reports[0]["medium_confidence"], reports[0]["low_confidence"]) == (2, 1, 1)
    assert reports[1]["total_facts"] == 2 and reports[1]["high_confidence"] == 2

def test_demo_custom_options_and_errors():
    custom = run_system("demo", {"session_id": "ticket-9", "other_session_id": "ticket-10", "clock_start": 50.0})
    assert custom["status"] == "ok" and custom["result"]["session_id"] == "ticket-9" and custom["result"]["clock_end"] == 110.0 and all(custom["result"]["checks"].values())
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert "INVALID_PAYLOAD" in run_system("demo", "not-an-object")["errors"][0] and "INVALID_PAYLOAD" in run_system("demo", {"nope": 1})["errors"][0]
    for options in ({"session_id": ""}, {"session_id": "   "}, {"session_id": "a\x00b"}, {"session_id": "x" * 129}, {"clock_start": "now"}, {"clock_start": float("nan")}, {"clock_start": True}, {"session_id": "same", "other_session_id": "same"}):
        failed = run_system("demo", options)
        assert failed["status"] == "error" and any("INVALID_OPTIONS" in error for error in failed["errors"])
    assert run_system("demo") == run_system("demo")

def test_reference_handlers_contracts():
    clock = InjectedClock(0.0); working = ReferenceWorkingMemory(clock, capacity=2, ttl=10.0)
    assert working.push_item("s", "first")["stored"] is True and working.push_item("s", "second")["stored"] is True and working.push_item("s", "third")["evicted_ids"] == [1]
    working.push_item("other", "isolated", ttl=50.0); clock.advance(10.0); peek = working.peek_recent("s")
    assert peek["items"] == [] and peek["expired_removed"] == 2 and working.buffer_stats("other")["live_items"] == 1
    episodic = ReferenceEpisodicLog(clock, max_events=2, ttl=10.0)
    episodic.append_event("s", "one", "first event"); episodic.append_event("s", "two", "second event"); third = episodic.append_event("s", "three", "third event")
    assert third["evicted_ids"] == [1] and third["retained"] == 2
    clock.advance(10.0); assert episodic.read_timeline("s")["events"] == []
    prefs = ReferencePreferenceStore(clock, max_preferences=1, ttl=10.0)
    assert prefs.set_preference("s", "tone", {"name": "calm"})["revision"] == 1 and prefs.set_preference("s", "tone", {"name": "warm"})["revision"] == 2
    read_value = prefs.get_preference("s", "tone")["value"]; read_value["name"] = "mutated"
    assert prefs.get_preference("s", "tone")["value"] == {"name": "warm"}
    facts = ReferenceFactStore(clock, max_facts=2, ttl=10.0)
    first_fact = facts.assert_fact("s", "customer:1", "plan", "gold", confidence=0.9); second_fact = facts.assert_fact("s", "customer:1", "risk", 0.5, confidence=0.4)
    assert facts.assert_fact("s", "customer:1", "verified", True, confidence=0.8)["evicted_ids"] == [second_fact["fact_id"]] and first_fact["fact_id"] == 1
    session = ReferenceSessionMemory(clock, ttl=10.0, max_entries=2)
    assert session.write("s", "user", "hello")["entry_id"] == 1 and session.write("s", "assistant", "hi")["entry_id"] == 2 and session.write("s", "user", "overflow")["evicted_ids"] == [1]
    clock.advance(10.0); assert session.recall("s") == [] and session.purge_expired() == 2 and session.purge_expired() == 0
    refused = session.write("s", "user", "my token is gone")
    assert refused["stored"] is False and refused["reason"] == "blocked_key:token"
    try:
        session.write("s", "wizard", "hello")
    except SystemError:
        pass
    else:
        raise AssertionError("invalid role must be rejected")

def test_sensitive_refusal_precedes_clock_read():
    ticks = []; clock = InjectedClock(0.0)
    def counted():
        ticks.append(1); return clock()
    assert ReferenceWorkingMemory(counted).push_item("s", "token=abc")["stored"] is False
    assert ReferenceSessionMemory(counted).write("s", "user", "password=abc")["stored"] is False
    assert ReferencePreferenceStore(counted).set_preference("s", "api_key", "x")["stored"] is False
    assert ReferenceFactStore(counted).assert_fact("s", "s", "p", "secret")["stored"] is False
    assert ReferenceEpisodicLog(counted).append_event("s", "note", "token=abc")["stored"] is False
    assert ticks == []
```

## Examples

```python
result = run_system("demo")
print(result["status"], len(result["modules"]), len(result["trace"]), result["result"]["checks"])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
```

## Conformance

- The system composes exactly five memory modules and declares every dependency in frontmatter.
- Duplicate ids, local capabilities, capability conflicts, empty metadata, invalid retention,
  missing sensitive keys, unknown or self requirements, dangling, self, or duplicate edges, and
  cycles are diagnosed.
- Topological order is deterministic and matches the documented lifecycle chain.
- Inventory reports contracts, scopes, guarantees, retention, sensitive keys, inputs, outputs, dependencies, edges, and unique capability ownership.
- The demo exercises all twenty module capabilities through reference handlers backed by one
  injected clock, verifying isolation, refusal, expiry, eviction, revisioning, confidence, and
  idempotent maintenance.
- All modes return deterministic structured output and never perform network or filesystem writes.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice, reserved, or local duplicate | `CAPABILITY_CONFLICT` / `DUPLICATE_LOCAL_CAPABILITY` | Keep capability names unique per module |
| Empty metadata, inputs, or outputs | `EMPTY_*` / `MISSING_GUARANTEES` | Declare complete contract metadata |
| Invalid retention or missing sensitive keys | `INVALID_RETENTION` / `MISSING_SENSITIVE_KEYS` | Fix TTL, capacity, eviction, and key lists |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference declared modules only |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Point edges at two distinct declared modules |
| Dependency cycle | `MEMORY_CYCLE` / `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Invalid mode, payload, or demo options | `SystemError` / `INVALID_PAYLOAD` / `INVALID_OPTIONS` | Use valid modes, keys, session ids, and clock values |

## Quick Reference

- `MODULES`, `MODULE_SPECS`, `EDGES`, `CAPABILITIES`: registry ids, contracts, lifecycle edges, and capability union.
- `validate_registry()`, `validate_edges()`, `validate_composition()`: registry, edge, and full composition validation.
- `topological_order()`, `inventory()`: deterministic order with cycle diagnostics and capability ownership report.
- `simulate_lifecycle(session_id, other_session_id, clock_start)`: deterministic five-module demo.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Working Memory Buffer](./modules/working-memory.mam)
- [Episodic Memory Log](./modules/episodic-memory.mam)
- [Preference Memory Store](./modules/preference-memory.mam)
- [Semantic Fact Memory](./modules/fact-memory.mam)
- [Session Memory](./modules/memory.mam)

## References

- [memory README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
