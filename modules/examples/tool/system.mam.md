---
# MAM Metadata
id: examples-tool
name: Tool System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes fetch, SQL query, scoped file read, search, and email send tools into
  one validated system with typed tool envelopes, permission checks,
  idempotency, deterministic graph validation, inventory reporting, and an
  offline end-to-end lifecycle demo over injected in-memory providers.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - tool

dependencies:
  - name: example-tool
    version: ">=2.0.0"
  - name: example-sql-query-tool
    version: ">=2.0.0"
  - name: example-file-read-tool
    version: ">=2.0.0"
  - name: example-search-tool
    version: ">=2.0.0"
  - name: example-email-send-tool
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

# Tool System

## Purpose

The Tool System is the composition root for the `tool` example folder. It composes five narrow,
independently useful tools into one deterministic pipeline: a rate-limited HTTP fetcher retrieves
the document catalog, the search tool indexes and ranks it, the scoped file tool reads the selected
source file, the SQL tool queries a read-only table, and the email tool composes and queues a
summary notification. The system validates its registry before work, wraps every capability call
in a typed envelope with permission checks and idempotency, and records an ordered trace. All modes
are deterministic, offline, and free of network, host filesystem, email, and wall-clock effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `url`, `query`, `sql`, `recipient`, `idempotency_key`, `advance_seconds` |
| url | string | No | Catalog URL fetched by `example-tool`; defaults to the offline catalog endpoint |
| query | string | No | Search query forwarded to `example-search-tool`; defaults to `offline search` |
| sql | string | No | Read-only SELECT executed by `example-sql-query-tool` |
| recipient | string | No | Notification address validated and used by `example-email-send-tool` |
| idempotency_key | string | No | Key used for repeatable fetch and email send calls |
| advance_seconds | number | No | Non-negative logical clock advance applied before the lifecycle |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when healthy, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared tool ids in registry order |
| order | list | Deterministic dependency-respecting tool order |
| capabilities | list | Sorted union of tool and system capabilities |
| edges | list | Directed composition edges between tools |
| dependencies | object | Declared requirements per tool |
| diagnostics | list | Structured validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| inventory | object | Tool metadata and capability ownership report |
| result | object | Demo lifecycle summary, artifacts, envelopes, and trace |
| trace | list | Ordered capability invocations recorded in demo mode |

## Modules

| Module ID | Name | Contract | Capabilities |
|-----------|------|----------|--------------|
| `example-tool` | Rate-Limited HTTP Fetcher | Deterministic HTTP fetch with token bucket, retries, URL cache | `fetch`, `acquire_token` |
| `example-search-tool` | Web Search Tool | Offline inverted index with deterministic ranking and citations | `search_index`, `fetch_result`, `rank_results`, `search_report` |
| `example-file-read-tool` | Scoped File Read Tool | Read-only virtual filesystem with containment and size guards | `list_files`, `read_file`, `stat_file`, `search_text` |
| `example-sql-query-tool` | SQL Query Tool | Read-only SELECT subset over an in-memory database | `validate_query`, `execute_query`, `explain_query`, `query_schema` |
| `example-email-send-tool` | Email Send Tool | Validated templates, idempotent queue send, delivery lookup | `validate_email`, `compose_email`, `send_email`, `delivery_status` |

## Capabilities

### compose

Assemble the five tool descriptors with contracts, I/O, permissions, guarantees, requirements, and edges.

### inventory

Report tool count, contracts, permissions, guarantees, I/O, requirements, ownership, and order.

### orchestrate

Run fetch, search, file read, SQL, and email steps with typed envelopes and a trace.

### validate

Diagnose empty fields, duplicate ids and local capabilities, ownership conflicts, bad permissions,
unknown or self requirements, dangling, self, or duplicate edges, and cycles.

## Rules

- Every tool id must be unique and non-empty; contracts, inputs, outputs, and guarantees are required.
- Every capability has exactly one owning tool; only read-only `filesystem:read` is permitted.
- Requirements and edges must reference declared tools; the graph must be acyclic and deterministically ordered.
- Every capability call passes a permission check and returns a typed `ToolEnvelope`.
- Equal idempotency key and arguments replay the first result; different arguments conflict.
- Fetch uses a token bucket, capped retry backoff, and injected clock; URL cache replays successes.
- SQL execution is read-only, schema-resolved, parameter-bound, and row-capped.
- File access stays inside the virtual root and rejects traversal; email is queued in memory and redacted.
- All modes are deterministic, offline, and free of network, host filesystem, or email effects.

## Workflow

```mermaid
flowchart LR
    Fetcher[Rate-Limited HTTP Fetcher] --> Search[Web Search Tool]
    Search --> Files[Scoped File Read Tool]
    Files --> SQL[SQL Query Tool]
    SQL --> Email[Email Send Tool]
    Email --> Report[Delivery Report]
```

## Python

```python
from collections import deque
from dataclasses import dataclass, field
import fnmatch, hashlib, json, re
from typing import Any, Callable, Iterable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
READ = "filesystem:read"
DEFAULT_URL = "https://catalog.example.test/v1/documents?query=offline+search"
DEFAULT_QUERY, DEFAULT_SQL = "offline search", "SELECT id, title FROM documents WHERE published >= :year ORDER BY title ASC"
DEFAULT_RECIPIENT, DEFAULT_KEY = "ops@example.test", "tool-demo-0001"
DOCS = (
    {"id": "doc-overview", "title": "Offline Search Overview", "url": "https://docs.example.test/overview", "path": "/workspace/notes/overview.md",
     "tags": ["search", "offline"], "language": "en", "published": 2025,
     "content": "Offline search ranks local documents with deterministic scoring and citations. Search tools fetch stored results without network access."},
    {"id": "doc-runbook", "title": "Tool System Runbook", "url": "https://docs.example.test/runbook", "path": "/workspace/notes/runbook.md",
     "tags": ["tool", "operations"], "language": "en", "published": 2026,
     "content": "The tool system composes fetch, search, file read, sql query, and email send tools with permission checks and idempotent envelopes."},
    {"id": "doc-email", "title": "Email Delivery Notes", "url": "https://docs.example.test/email", "path": "/workspace/notes/email.md",
     "tags": ["email", "operations"], "language": "en", "published": 2026,
     "content": "Email tools validate addresses, compose templates, send through injected providers, and report delivery status with redacted recipients."},
)
FILES = {
    "notes/overview.md": "Offline search overview\n\nOffline search ranks local documents with deterministic scoring and citations.\nSearch tools fetch stored results without network access.\n",
    "notes/runbook.md": "Tool System Runbook\n\nThe tool system composes fetch, search, file read, sql query, and email send tools.\nEvery call carries a permission check and an idempotent envelope.\n",
    "notes/email.md": "Email Delivery Notes\n\nEmail tools validate addresses, compose templates, and report delivery status.\n",
}
TABLES = {"documents": {"columns": ("id", "title", "status", "published"), "rows": [
    ("doc-email", "Email Delivery Notes", "published", 2026), ("doc-overview", "Offline Search Overview", "published", 2025),
    ("doc-runbook", "Tool System Runbook", "published", 2026)]}}
class SystemError(ValueError):
    """Raised when system input, options, or a mode violates the contract."""
class ToolError(RuntimeError):
    """Raised by embedded tools; converted into typed envelope diagnostics."""
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message); self.code, self.message = code, message
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation, permission, or runtime diagnostic."""
    severity: str; code: str; message: str; source: str = "examples-tool"
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class ToolSpec:
    """Descriptor with contract, capabilities, I/O, permissions, guarantees, requirements."""
    id: str; name: str; contract: str; capabilities: tuple[str, ...]; inputs: tuple[str, ...]
    outputs: tuple[str, ...]; permissions: tuple[str, ...]; guarantees: tuple[str, ...]
    requires: tuple[str, ...] = (); version: str = "2.0.0"
TOOLS = (
    ToolSpec("example-tool", "Rate-Limited HTTP Fetcher", "Deterministic HTTP fetch with token bucket, retries, and URL cache",
             ("fetch", "acquire_token"), ("url", "transport", "capacity"), ("url", "ok", "status", "body", "attempts", "granted"),
             (READ,), ("Only http(s) URLs", "Token bucket guards attempts", "Deterministic capped backoff", "Injected offline transport")),
    ToolSpec("example-search-tool", "Web Search Tool", "Offline inverted index with deterministic ranking and citations",
             ("search_index", "fetch_result", "rank_results", "search_report"), ("query", "limit", "offset", "document_id"),
             ("results", "total_matched", "content", "checksum", "citations", "summary"), (READ,),
             ("Deterministic id tie-breaks", "Bounded snippets", "SHA-256 checksums", "Numbered citations"), ("example-tool",)),
    ToolSpec("example-file-read-tool", "Scoped File Read Tool", "Read-only virtual filesystem with containment and size guards",
             ("list_files", "read_file", "stat_file", "search_text"), ("path", "pattern", "recursive", "limit", "query"),
             ("entries", "content", "sha256", "matches", "files_scanned"), (READ,),
             ("Virtual root containment", "Traversal rejected", "Byte caps and SHA-256 digests", "No host filesystem access"), ("example-search-tool",)),
    ToolSpec("example-sql-query-tool", "SQL Query Tool", "Read-only SELECT subset over an in-memory database",
             ("validate_query", "execute_query", "explain_query", "query_schema"), ("sql", "params", "row_limit", "table"),
             ("columns", "rows", "row_count", "plan", "tables"), (READ,),
             ("SELECT only", "Schema allowlist", "Parameters bind as data", "Row caps enforced"), ("example-file-read-tool",)),
    ToolSpec("example-email-send-tool", "Email Send Tool", "Validated templates, idempotent queue send, and delivery lookup",
             ("validate_email", "compose_email", "send_email", "delivery_status"), ("recipient", "template", "variables", "idempotency_key"),
             ("normalized", "redacted", "subject", "message_id", "status", "duplicate"), (READ,),
             ("Header control rejection", "Strict template variables", "Idempotent replay or conflict", "Recipient redaction"), ("example-sql-query-tool",)),
)
MODULES = tuple(t.id for t in TOOLS)
EDGES = tuple((t.requires[0], t.id) for t in TOOLS if t.requires)
TOOL_CAPABILITIES = tuple(sorted({c for t in TOOLS for c in t.capabilities}))
CAPABILITIES = tuple(sorted(set(TOOL_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
TOOL_BY_ID = {t.id: t for t in TOOLS}
@dataclass(frozen=True)
class CompositionReport:
    """Validated tool composition with ordering and diagnostics."""
    status: str; modules: tuple[str, ...]; order: tuple[str, ...]; capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]; dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)
    @property
    def ok(self) -> bool:
        return self.status == "ok"
def validate_registry(tools: Sequence[ToolSpec] = TOOLS) -> list[Diagnostic]:
    """Validate ids, metadata, permissions, capabilities, and requirements."""
    out: list[Diagnostic] = []; seen: set[str] = set(); owners: dict[str, str] = {}
    for t in tools:
        if not t.id.strip():
            out.append(Diagnostic("error", "EMPTY_TOOL_ID", "tool id must be non-empty")); continue
        if t.id in seen:
            out.append(Diagnostic("error", "DUPLICATE_TOOL_ID", f"tool {t.id!r} is duplicated", t.id))
        seen.add(t.id)
        for label, values, code in (("name", (t.name,), "EMPTY_TOOL_NAME"), ("contract", (t.contract,), "EMPTY_CONTRACT"),
                                    ("inputs", t.inputs, "EMPTY_INPUTS"), ("outputs", t.outputs, "EMPTY_OUTPUTS"),
                                    ("guarantees", t.guarantees, "MISSING_GUARANTEES"), ("capabilities", t.capabilities, "EMPTY_CAPABILITIES")):
            if not values or any(not str(v).strip() for v in values):
                out.append(Diagnostic("error", code, f"tool {t.id!r} must declare {label}", t.id))
        if len(set(t.capabilities)) != len(t.capabilities):
            out.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY", f"tool {t.id!r} repeats a capability", t.id))
        if READ not in t.permissions:
            out.append(Diagnostic("error", "MISSING_PERMISSION", f"tool {t.id!r} must declare {READ}", t.id))
        out.extend(Diagnostic("error", "UNSUPPORTED_PERMISSION", f"tool {t.id!r} requests {p!r}", t.id) for p in t.permissions if p != READ)
        for c in t.capabilities:
            owner = owners.get(c)
            if owner is not None and owner != t.id:
                out.append(Diagnostic("error", "CAPABILITY_CONFLICT", f"capability {c!r} owned by {owner!r} and {t.id!r}", t.id))
            owners.setdefault(c, t.id)
    known = {t.id for t in tools}
    for t in tools:
        for req in t.requires:
            if req == t.id:
                out.append(Diagnostic("error", "SELF_REQUIREMENT", f"tool {t.id!r} cannot require itself", t.id))
            elif req not in known:
                out.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"tool {t.id!r} requires unknown {req!r}", t.id))
    return out
def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against declared tool ids."""
    out: list[Diagnostic] = []; known_set, seen = set(known), set()
    for source, target in edges:
        if source not in known_set:
            out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set:
            out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target:
            out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} points to itself"))
        if (source, target) in seen:
            out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out
def _adjacency(tools: Sequence[ToolSpec], edges: Sequence[tuple[str, str]]) -> dict[str, set[str]]:
    known = {t.id for t in tools}; graph: dict[str, set[str]] = {t.id: set() for t in tools if t.id.strip()}
    for t in tools:
        for req in t.requires:
            if req in graph and req != t.id:
                graph[req].add(t.id)
    for source, target in edges:
        if source in known and target in known and source != target:
            graph.setdefault(source, set()).add(target)
    return graph
def _find_cycle(graph: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set(); done: set[str] = set(); stack: list[str] = []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            return tuple(stack[stack.index(node):] + [node])
        if node in done:
            return None
        visiting.add(node); stack.append(node)
        for nxt in sorted(graph.get(node, ())):
            found = visit(nxt)
            if found is not None:
                return found
        stack.pop(); visiting.remove(node); done.add(node); return None
    for node in sorted(graph):
        found = visit(node)
        if found is not None:
            return found
    return None
def topological_order(tools: Sequence[ToolSpec] = TOOLS, edges: Sequence[tuple[str, str]] = EDGES) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    graph = _adjacency(tools, edges); indegree = {node: 0 for node in graph}
    for targets in graph.values():
        for target in targets:
            indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0)); order: list[str] = []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(graph.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(graph):
        cycle = _find_cycle(graph)
        diagnostics.append(Diagnostic("error", "TOOL_CYCLE", "cycle detected: " + (" -> ".join(cycle) if cycle else "unknown")))
        diagnostics.extend(Diagnostic("error", "UNORDERED_TOOL", f"tool {n!r} could not be ordered") for n in sorted(set(graph) - set(order)))
    return tuple(order), diagnostics
def validate_composition(tools: Sequence[ToolSpec] = TOOLS, edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete tool composition and dependency graph."""
    diagnostics = validate_registry(tools) + validate_edges(edges, [t.id for t in tools])
    order, order_diagnostics = topological_order(tools, edges); diagnostics += order_diagnostics
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    caps = tuple(sorted({c for t in tools for c in t.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport(status, tuple(t.id for t in tools), order, caps, tuple(edges), {t.id: tuple(t.requires) for t in tools}, tuple(diagnostics))
def inventory(tools: Sequence[ToolSpec] = TOOLS) -> dict[str, Any]:
    """Return tool metadata, ordering, edges, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for t in tools:
        for c in t.capabilities:
            ownership.setdefault(c, []).append(t.id)
    order, _ = topological_order(tools)
    return {"count": len(tools), "order": list(order), "edges": [list(e) for e in EDGES],
            "capabilities": {k: sorted(v) for k, v in sorted(ownership.items())},
            "tools": [{"id": t.id, "name": t.name, "contract": t.contract, "version": t.version, "capabilities": list(t.capabilities),
                       "inputs": list(t.inputs), "outputs": list(t.outputs), "permissions": list(t.permissions),
                       "guarantees": list(t.guarantees), "requires": list(t.requires)} for t in tools]}
@dataclass(frozen=True)
class ToolEnvelope:
    """Typed result wrapper for every capability invocation."""
    tool_id: str; capability: str; ok: bool; data: dict[str, Any] = field(default_factory=dict)
    diagnostics: tuple[Diagnostic, ...] = (); attempts: int = 1; idempotent_replay: bool = False
    def to_dict(self) -> dict[str, Any]:
        return {"tool": self.tool_id, "capability": self.capability, "ok": self.ok, "data": dict(self.data),
                "diagnostics": [d.to_dict() for d in self.diagnostics], "attempts": self.attempts, "idempotent_replay": self.idempotent_replay}
class LogicalClock:
    """Injected deterministic clock advanced only by explicit steps."""
    def __init__(self) -> None:
        self.now = 0.0
    def __call__(self) -> float:
        return self.now
    def advance(self, seconds: float) -> None:
        if seconds < 0:
            raise SystemError("clock cannot move backwards")
        self.now = round(self.now + float(seconds), 6)
class PermissionPolicy:
    """Checks a tool's declared permissions against the system grant."""
    def __init__(self, granted: Iterable[str] = (READ,)) -> None:
        self.granted = frozenset(granted)
    def check(self, spec: ToolSpec, capability: str) -> str:
        if capability not in spec.capabilities:
            raise ToolError("UNKNOWN_CAPABILITY", f"tool {spec.id!r} does not own {capability!r}")
        if not spec.permissions or any(p not in self.granted for p in spec.permissions):
            raise ToolError("PERMISSION_DENIED", f"tool {spec.id!r} lacks {READ}")
        return READ
class IdempotencyStore:
    """Idempotency map keyed by tool id, capability, and caller key."""
    def __init__(self) -> None:
        self._records: dict[tuple[str, str, str], tuple[str, dict[str, Any]]] = {}
    @staticmethod
    def _fingerprint(arguments: Any) -> str:
        return hashlib.sha256(json.dumps(arguments, sort_keys=True, separators=(",", ":"), default=str).encode()).hexdigest()
    def resolve(self, tool_id: str, capability: str, key: str | None, arguments: Any) -> dict[str, Any] | None:
        if key is None:
            return None
        record = self._records.get((tool_id, capability, key))
        if record is None:
            return None
        if record[0] != self._fingerprint(arguments):
            raise ToolError("IDEMPOTENCY_CONFLICT", f"key {key!r} was used with different arguments")
        return dict(record[1])
    def record(self, tool_id: str, capability: str, key: str, arguments: Any, data: Mapping[str, Any]) -> None:
        self._records[(tool_id, capability, key)] = (self._fingerprint(arguments), dict(data))
def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())
def catalog_transport(url: str) -> dict[str, Any]:
    """Deterministic offline transport for the catalog endpoint."""
    if url.startswith("https://catalog.example.test/v1/documents"):
        return {"status": 200, "body": json.dumps({"documents": list(DOCS)}, sort_keys=True)}
    return {"status": 404, "body": "not found"}
class LocalFetcher:
    """Embedded rate-limited fetcher with token bucket, retry, and URL cache."""
    def __init__(self, transport: Callable[[str], Mapping[str, Any]], clock: Callable[[], float], capacity: int = 4) -> None:
        self.transport, self.clock, self.capacity, self.tokens, self._last, self.cache = transport, clock, float(capacity), float(capacity), float(clock()), {}
    def acquire_token(self) -> dict[str, Any]:
        now = float(self.clock()); self.tokens = min(self.capacity, self.tokens + max(0.0, now - self._last)); self._last = now
        if self.tokens >= 1.0:
            self.tokens -= 1.0; return {"granted": True, "tokens_remaining": round(self.tokens, 6)}
        return {"granted": False, "tokens_remaining": 0.0}
    def fetch(self, url: str) -> dict[str, Any]:
        if not isinstance(url, str) or any(ord(c) <= 32 for c in url):
            raise ToolError("INVALID_URL", "url must be clean text")
        if not url.startswith(("http://", "https://")):
            raise ToolError("UNSUPPORTED_SCHEME", "only http and https URLs are accepted")
        if "@" in url.split("://", 1)[1].split("/", 1)[0]:
            raise ToolError("INVALID_URL", "url must not contain credentials")
        if url in self.cache:
            return {**self.cache[url], "cached": True}
        for attempt in (1, 2):
            if not self.acquire_token()["granted"]:
                raise ToolError("RATE_LIMITED", "token bucket is empty")
            try:
                response = self.transport(url); status, body = int(response.get("status", 0)), response.get("body", "")
            except Exception:
                status, body = 0, ""
            if 200 <= status < 300:
                text = body if isinstance(body, str) else json.dumps(body, sort_keys=True)
                self.cache[url] = {"url": url, "ok": True, "status": status, "body": text, "attempts": attempt, "cached": False}
                return dict(self.cache[url])
            if status in (408, 425, 429, 500, 502, 503, 504) and attempt == 1:
                self.clock.advance(0.5); continue
            raise ToolError("FETCH_FAILED", f"fetch failed with status {status}")
        raise ToolError("FETCH_FAILED", "fetch attempts exhausted")
STOPWORDS = frozenset({"the", "a", "an", "and", "or", "of", "to", "in", "for", "with", "on"})
class LocalSearch:
    """Embedded offline search tool with deterministic scoring and citations."""
    def __init__(self) -> None:
        self.docs: dict[str, dict[str, Any]] = {}
    def load(self, documents: Sequence[Mapping[str, Any]]) -> None:
        self.docs = {str(d.get("id")): dict(d) for d in documents if isinstance(d, Mapping)}
        if len(self.docs) != len(documents) or any(not str(k).strip() for k in self.docs):
            raise ToolError("INVALID_DOCUMENT", "documents need unique non-empty ids")
    def _run(self, query: Any, limit: Any = 5, offset: Any = 0) -> dict[str, Any]:
        if not isinstance(query, str) or not query.strip():
            raise ToolError("INVALID_QUERY", "query must be non-empty")
        if not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= 20:
            raise ToolError("INVALID_LIMIT", "limit must be an integer from 1 to 20")
        words = re.findall(r"-?[a-z0-9]+", query.lower())
        terms = list(dict.fromkeys(t for t in words if not t.startswith("-") and t not in STOPWORDS))
        excluded = [t[1:] for t in words if t.startswith("-") and len(t) > 1]
        if not terms:
            raise ToolError("INVALID_QUERY", "query has no searchable terms")
        scored = []
        for doc_id in sorted(self.docs):
            doc = self.docs[doc_id]; title, content, tags = _tokens(doc["title"]), _tokens(doc["content"]), _tokens(" ".join(doc.get("tags", [])))
            if any(term in title or term in content or term in tags for term in excluded):
                continue
            score = sum(weight * n / (n + 1.0) for term in terms for words_in, weight in ((title, 3.0), (content, 1.0), (tags, 2.0)) if (n := words_in.count(term)))
            if score > 0:
                scored.append({"document_id": doc_id, "title": doc["title"], "url": doc["url"], "path": doc.get("path", ""), "score": round(score, 4), "snippet": doc["content"][:160]})
        scored.sort(key=lambda item: (-item["score"], item["document_id"]))
        page = [{"rank": offset + i + 1, **item} for i, item in enumerate(scored[offset:offset + limit])]
        return {"ok": True, "query": query, "terms": terms, "excluded": excluded, "total_matched": len(scored), "results": page, "count": len(page)}
    def search_index(self, query: str, limit: int = 10, offset: int = 0) -> dict[str, Any]:
        return self._run(query, limit, offset)
    def rank_results(self, query: str, limit: int = 10, offset: int = 0) -> dict[str, Any]:
        return {**self._run(query, limit, offset), "ranking": "weighted-saturation-v1"}
    def fetch_result(self, document_id: str) -> dict[str, Any]:
        if document_id not in self.docs:
            raise ToolError("NOT_FOUND", f"document {document_id!r} was not found")
        doc = self.docs[document_id]
        return {"ok": True, "document_id": document_id, "title": doc["title"], "url": doc["url"], "path": doc.get("path", ""), "content": doc["content"], "checksum": _sha(doc["content"])}
    def search_report(self, query: str, limit: int = 3) -> dict[str, Any]:
        result = self._run(query, limit, 0)
        citations = [{"index": i, "document_id": r["document_id"], "title": r["title"], "url": r["url"], "snippet": r["snippet"], "score": r["score"]} for i, r in enumerate(result["results"], 1)]
        return {"ok": True, "query": query, "citations": citations, "summary": "\n".join([f"Search report for {query!r}: {result['total_matched']} match(es)"] + [f"[{c['index']}] {c['title']} score={c['score']}" for c in citations])}
class LocalFiles:
    """Embedded scoped read-only file tool over a virtual filesystem."""
    def __init__(self, files: Mapping[str, str], root: str = "/workspace") -> None:
        self.root, self.files = root.rstrip("/"), {}
        self.files = {self._path(k): v for k, v in files.items()}
    def _path(self, raw: Any) -> str:
        if not isinstance(raw, str) or not raw.strip():
            raise ToolError("INVALID_PATH", "path must be non-empty text")
        text = raw.replace("\\", "/").strip()
        if text == self.root or text.startswith(self.root + "/"):
            text = text[len(self.root):]
        elif text.startswith("/"):
            raise ToolError("PATH_OUTSIDE_SCOPE", f"path must stay inside {self.root}")
        if ".." in text.split("/"):
            raise ToolError("PATH_OUTSIDE_SCOPE", "path must not contain '..'")
        return "/".join(part for part in text.split("/") if part not in ("", ".")) or "."
    def _file(self, raw: Any) -> str:
        rel = self._path(raw)
        if rel not in self.files:
            raise ToolError("NOT_FOUND", f"file {raw!r} was not found")
        return rel
    def list_files(self, path: str = ".", pattern: str | None = None, recursive: bool = True, limit: int = 50) -> dict[str, Any]:
        base = self._path(path)
        if base in self.files:
            raise ToolError("NOT_A_DIRECTORY", f"{path!r} is a file")
        prefix = "" if base == "." else base + "/"
        entries = [{"path": rel, "virtual_path": f"{self.root}/{rel}", "kind": "file", "size": len(self.files[rel].encode())}
                   for rel in sorted(self.files) if rel.startswith(prefix) and (recursive or "/" not in rel[len(prefix):])
                   and (not pattern or fnmatch.fnmatch(rel, pattern) or fnmatch.fnmatch(rel.rsplit("/", 1)[-1], pattern))]
        return {"ok": True, "entries": entries[:limit], "count": len(entries[:limit]), "total_matched": len(entries), "truncated": len(entries) > limit}
    def read_file(self, path: str, start_line: int | None = 1, end_line: int | None = None) -> dict[str, Any]:
        rel = self._file(path); content = self.files[rel]
        if "\x00" in content:
            raise ToolError("BINARY_FILE", f"file {rel!r} is binary")
        lines = content.splitlines(keepends=True); total = len(lines); start = 1 if start_line is None else start_line; end = total if end_line is None else end_line
        if not isinstance(start, int) or isinstance(start, bool) or not isinstance(end, int) or isinstance(end, bool) or start < 1 or end < start or start > max(total, 1):
            raise ToolError("INVALID_RANGE", "line range must be positive with 1 <= start <= end")
        end = min(end, total) if total else 0; selected = "".join(lines[start - 1:end])
        return {"ok": True, "path": rel, "content": selected, "total_lines": total, "line_count": max(0, end - start + 1), "start_line": start, "end_line": end, "byte_size": len(content.encode()), "returned_bytes": len(selected.encode()), "sha256": _sha(content)}
    def stat_file(self, path: str) -> dict[str, Any]:
        rel = self._file(path); content = self.files[rel]
        return {"ok": True, "path": rel, "kind": "file", "is_text": "\x00" not in content, "byte_size": len(content.encode()), "total_lines": len(content.splitlines()), "sha256": _sha(content)}
    def search_text(self, query: str, path: str = ".", case_sensitive: bool = False, limit: int = 50) -> dict[str, Any]:
        if not isinstance(query, str) or not query.strip():
            raise ToolError("INVALID_QUERY", "query must be non-empty")
        base = self._path(path); prefix = "" if base == "." else base + "/"; needle = query if case_sensitive else query.lower(); matches, scanned = [], 0
        for rel in sorted(self.files):
            if not (base == "." or rel == base or rel.startswith(prefix)) or "\x00" in self.files[rel]:
                continue
            scanned += 1
            for number, line in enumerate(self.files[rel].splitlines(), 1):
                index = (line if case_sensitive else line.lower()).find(needle)
                if index >= 0 and len(matches) < limit:
                    matches.append({"path": rel, "line": number, "column": index + 1, "text": line.strip()[:160]})
            if len(matches) >= limit:
                break
        return {"ok": True, "matches": matches, "match_count": len(matches), "files_scanned": scanned, "truncated": len(matches) >= limit}
SQL_RE = re.compile(
    r"SELECT\s+(?P<cols>\*|[A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+FROM\s+(?P<table>[A-Za-z_]\w*)"
    r"(?:\s+WHERE\s+(?P<col>[A-Za-z_]\w*)\s*(?P<op>=|!=|<>|<=|>=|<|>)\s*(?P<rhs>:[A-Za-z_]\w*|\?|\d+|'[^']*'))?"
    r"(?:\s+ORDER\s+BY\s+(?P<order>[A-Za-z_]\w*)(?:\s+(?P<dir>ASC|DESC))?)?(?:\s+LIMIT\s+(?P<limit>\d+))?$", re.IGNORECASE)
SQL_WRITE_RE = re.compile(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|PRAGMA|REPLACE|TRUNCATE)\b", re.IGNORECASE)
class LocalSql:
    """Embedded read-only SQL tool over in-memory tables."""
    def __init__(self, tables: Mapping[str, Mapping[str, Any]], hard_row_limit: int = 50) -> None:
        self.hard_row_limit = hard_row_limit
        self.tables = {name: (tuple(table["columns"]), [tuple(row) for row in table["rows"]]) for name, table in tables.items()}
    def _parse(self, sql: Any, params: Any = None) -> dict[str, Any]:
        if not isinstance(sql, str) or not sql.strip() or len(sql) > 4096:
            raise ToolError("INVALID_SQL", "sql must be non-empty text up to 4096 chars")
        if any(token in sql for token in (";", "--", "/*")):
            raise ToolError("INJECTION_PATTERN", "comments and multiple statements are rejected")
        if SQL_WRITE_RE.search(sql):
            raise ToolError("WRITE_FORBIDDEN", "only read-only SELECT statements are allowed")
        match = SQL_RE.fullmatch(" ".join(sql.split()))
        if match is None:
            raise ToolError("INVALID_SQL", "statement does not match the SELECT subset")
        table = match.group("table")
        if table not in self.tables:
            raise ToolError("UNKNOWN_TABLE", f"table {table!r} is not in the schema")
        columns = self.tables[table][0]
        selected = list(columns) if match.group("cols") == "*" else [c.strip() for c in match.group("cols").split(",")]
        if any(column not in columns for column in selected):
            raise ToolError("UNKNOWN_COLUMN", "selected column is not in the schema")
        where = None
        if match.group("col"):
            col, op, rhs = match.group("col"), match.group("op"), match.group("rhs")
            if col not in columns:
                raise ToolError("UNKNOWN_COLUMN", f"unknown column {col!r}")
            if rhs.startswith(":"):
                if not isinstance(params, Mapping) or rhs[1:] not in params:
                    raise ToolError("MISSING_PARAMETER", f"missing parameter {rhs}")
                value = params[rhs[1:]]
            elif rhs == "?":
                if not isinstance(params, Sequence) or isinstance(params, (str, bytes)) or len(params) != 1:
                    raise ToolError("INVALID_PARAMS", "? requires a one-item sequence")
                value = params[0]
            else:
                value = rhs[1:-1] if rhs.startswith("'") else int(rhs) if rhs.isdigit() else rhs
            where = (columns.index(col), op, value)
        order = None
        if match.group("order"):
            if match.group("order") not in columns:
                raise ToolError("UNKNOWN_COLUMN", f"unknown column {match.group('order')!r}")
            order = (columns.index(match.group("order")), (match.group("dir") or "ASC").upper() == "DESC")
        return {"table": table, "cols": selected, "where": where, "order": order, "limit": int(match.group("limit")) if match.group("limit") else None}
    def _matched(self, spec: Mapping[str, Any]) -> list[tuple[Any, ...]]:
        rows = list(self.tables[spec["table"]][1])
        if spec["where"] is not None:
            index, op, value = spec["where"]
            def accept(row: tuple[Any, ...]) -> bool:
                left = row[index]
                if left is None or value is None:
                    return False
                if isinstance(left, bool) != isinstance(value, bool) or isinstance(left, str) != isinstance(value, str):
                    raise ToolError("TYPE_MISMATCH", "incompatible comparison types")
                return {"=": left == value, "!=": left != value, "<>": left != value, "<": left < value, "<=": left <= value, ">": left > value, ">=": left >= value}[op]
            rows = [row for row in rows if accept(row)]
        if spec["order"] is not None:
            index, desc = spec["order"]
            rows.sort(key=lambda row: (row[index] is not None, row[index]), reverse=desc)
        return rows
    def _limit(self, spec: Mapping[str, Any], requested: Any) -> int:
        value = 10 if requested is None else requested
        if not isinstance(value, int) or isinstance(value, bool) or value < 1:
            raise ToolError("INVALID_LIMIT", "row_limit must be a positive integer")
        return min(value, self.hard_row_limit, spec["limit"] or self.hard_row_limit)
    def validate_query(self, sql: str, params: Any = None) -> dict[str, Any]:
        spec = self._parse(sql, params); rhs = SQL_RE.fullmatch(" ".join(sql.split())).group("rhs")
        return {"ok": True, "valid": True, "columns": spec["cols"], "parameters": [rhs] if rhs and rhs.startswith((":", "?")) else []}
    def execute_query(self, sql: str, params: Any = None, row_limit: int | None = None) -> dict[str, Any]:
        spec = self._parse(sql, params); matched = self._matched(spec); columns = self.tables[spec["table"]][0]; indexes = [columns.index(c) for c in spec["cols"]]
        rows = [[row[i] for i in indexes] for row in matched[:self._limit(spec, row_limit)]]
        return {"ok": True, "columns": list(spec["cols"]), "rows": rows, "row_count": len(rows), "total_matched": len(matched), "truncated": len(matched) > len(rows)}
    def explain_query(self, sql: str, params: Any = None) -> dict[str, Any]:
        spec = self._parse(sql, params); matched = self._matched(spec); table_rows = len(self.tables[spec["table"]][1])
        plan = [{"step": "scan", "table": spec["table"], "rows": table_rows, "cost": round(table_rows * 1.0, 4)}]
        if spec["where"] is not None:
            plan.append({"step": "filter", "rows": len(matched), "cost": round(table_rows * 0.25, 4)})
        if spec["order"] is not None:
            plan.append({"step": "sort", "rows": len(matched), "cost": round(len(matched) * 0.5, 4)})
        estimated = min(len(matched), self._limit(spec, None)); plan.append({"step": "limit", "rows": estimated, "cost": 0.0})
        return {"ok": True, "plan": plan, "estimated_rows": estimated, "estimated_cost": round(sum(s["cost"] for s in plan), 4)}
    def query_schema(self, table: str | None = None) -> dict[str, Any]:
        if table is not None and table not in self.tables:
            raise ToolError("UNKNOWN_TABLE", f"table {table!r} is not in the schema")
        tables = []
        for name in ([table] if table is not None else sorted(self.tables)):
            columns, rows = self.tables[name]; metadata = []
            for index, column in enumerate(columns):
                sample = next((row[index] for row in rows if row[index] is not None), None)
                metadata.append({"name": column, "type": "boolean" if isinstance(sample, bool) else "integer" if isinstance(sample, int) else "number" if isinstance(sample, float) else "string" if isinstance(sample, str) else "null" if sample is None else type(sample).__name__})
            tables.append({"name": name, "columns": metadata, "row_count": len(rows)})
        return {"ok": True, "tables": tables}
EMAIL_LOCAL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$")
EMAIL_LABEL_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")
EMAIL_TLD_RE = re.compile(r"^[A-Za-z]{2,63}$")
MARKER_RE = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
KEY_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
MSG_RE = re.compile(r"^msg-\d{6,}$")
SUBJECT_TPL = "Tool system report: {{ title }}"
BODY_TPL = "Hello {{ name }},\n\n{{ summary }}\n\nQuery: {{ query }}\nRows: {{ row_count }}\nFile: {{ file_path }}\n\nRegards,\nTool System"
class LocalEmail:
    """Embedded offline email tool with templates, idempotency, and queue."""
    def __init__(self, max_queue_size: int = 100) -> None:
        self.max_queue_size, self.queue, self.records, self.idempotent, self.counter = max_queue_size, [], {}, {}, 0
    @staticmethod
    def validate_email(address: Any) -> dict[str, Any]:
        if not isinstance(address, str) or not address or len(address) > 254 or address != address.strip() or any(ord(c) < 33 or ord(c) == 127 for c in address) or address.count("@") != 1:
            raise ToolError("INVALID_EMAIL", "address must be clean text with one @")
        local, domain = address.rsplit("@", 1); labels = domain.split(".")
        if not local or len(local) > 64 or local.startswith(".") or local.endswith(".") or ".." in local or EMAIL_LOCAL_RE.fullmatch(local) is None or len(labels) < 2 or any(not label or len(label) > 63 or EMAIL_LABEL_RE.fullmatch(label) is None for label in labels) or EMAIL_TLD_RE.fullmatch(labels[-1]) is None:
            raise ToolError("INVALID_EMAIL", "address syntax is not valid")
        lowered = domain.lower()
        return {"ok": True, "normalized": f"{local}@{lowered}", "local": local, "domain": lowered, "redacted": f"{local[0]}***@{lowered}"}
    def compose_email(self, recipient: Any, *, template: str | None = None, variables: Mapping[str, Any] | None = None,
                      subject: str | None = None, body: str | None = None) -> dict[str, Any]:
        address = self.validate_email(recipient); template_name = None
        if template is not None:
            if subject is not None or body is not None:
                raise ToolError("MIXED_TEMPLATE_FIELDS", "use a template or explicit fields")
            if template != "release_summary":
                raise ToolError("UNKNOWN_TEMPLATE", f"template {template!r} is not registered")
            if not isinstance(variables, Mapping) or set(MARKER_RE.findall(SUBJECT_TPL + BODY_TPL)) != set(variables):
                raise ToolError("TEMPLATE_VARIABLES", "template variables do not match markers")
            rendered = {name: ("true" if value else "false") if isinstance(value, bool) else str(value) if isinstance(value, (str, int, float)) else None for name, value in variables.items()}
            if any(value is None for value in rendered.values()):
                raise ToolError("INVALID_VARIABLE", "template variables must be scalar")
            subject = MARKER_RE.sub(lambda m: rendered[m.group(1)], SUBJECT_TPL); body = MARKER_RE.sub(lambda m: rendered[m.group(1)], BODY_TPL); template_name = template
        elif variables is not None:
            raise ToolError("INVALID_VARIABLES", "variables require a template")
        if not isinstance(subject, str) or not subject.strip() or len(subject) > 200 or any(ord(c) < 32 or ord(c) == 127 for c in subject):
            raise ToolError("INVALID_SUBJECT", "subject is not valid")
        if not isinstance(body, str) or not body.strip() or len(body) > 20_000 or any(ord(c) < 32 and c not in "\n\t" for c in body):
            raise ToolError("INVALID_BODY", "body is not valid")
        clean = subject.strip()
        return {"ok": True, "recipient": address["normalized"], "recipient_redacted": address["redacted"], "subject": clean, "body": body, "template": template_name, "checksum": _sha(f"{address['normalized']}\n{clean}\n{body}")}
    def send_email(self, recipient: Any, idempotency_key: Any, *, template: str | None = None, variables: Mapping[str, Any] | None = None,
                   subject: str | None = None, body: str | None = None) -> dict[str, Any]:
        if not isinstance(idempotency_key, str) or KEY_RE.fullmatch(idempotency_key) is None:
            raise ToolError("INVALID_IDEMPOTENCY_KEY", "idempotency key format is invalid")
        composed = self.compose_email(recipient, template=template, variables=variables, subject=subject, body=body)
        existing = self.idempotent.get(idempotency_key)
        if existing is not None:
            if existing[0] != composed["checksum"]:
                raise ToolError("IDEMPOTENCY_CONFLICT", f"key {idempotency_key!r} used for another payload")
            return {**existing[1], "duplicate": True}
        if len(self.queue) >= self.max_queue_size:
            raise ToolError("QUEUE_FULL", "email provider queue is at capacity")
        self.counter += 1; message_id = f"msg-{self.counter:06d}"
        result = {"ok": True, "message_id": message_id, "idempotency_key": idempotency_key, "status": "queued", "attempts": 1, "duplicate": False, "recipient_redacted": composed["recipient_redacted"], "accepted_count": 1, "queue_position": len(self.queue) + 1}
        self.queue.append(message_id); self.records[message_id] = {"status": "queued", "attempts": 1, "recipient_redacted": composed["recipient_redacted"]}; self.idempotent[idempotency_key] = (composed["checksum"], dict(result)); return result
    def delivery_status(self, message_id: Any) -> dict[str, Any]:
        if not isinstance(message_id, str) or MSG_RE.fullmatch(message_id) is None:
            raise ToolError("INVALID_MESSAGE_ID", "message id must match msg-NNNNNN")
        record = self.records.get(message_id)
        if record is None:
            raise ToolError("NOT_FOUND", f"message {message_id!r} was not found")
        return {"ok": True, "message_id": message_id, "status": record["status"], "recipient_redacted": record["recipient_redacted"], "attempts": record["attempts"], "queue_position": self.queue.index(message_id) + 1 if message_id in self.queue else None}
class ToolRuntime:
    """Wires embedded tools behind permission checks, idempotency, and tracing."""
    def __init__(self, *, granted: Iterable[str] = (READ,), transport: Callable[[str], Mapping[str, Any]] = catalog_transport) -> None:
        self.clock, self.permissions, self.idempotency, self.trace = LogicalClock(), PermissionPolicy(granted), IdempotencyStore(), []
        self.fetcher, self.search = LocalFetcher(transport, self.clock), LocalSearch()
        self.files, self.sql, self.email = LocalFiles(FILES), LocalSql(TABLES), LocalEmail()
    def invoke(self, tool_id: str, capability: str, arguments: Mapping[str, Any], handler: Callable[[], Mapping[str, Any]],
               idempotency_key: str | None = None) -> ToolEnvelope:
        authorized = False
        try:
            spec = TOOL_BY_ID.get(tool_id)
            if spec is None:
                raise ToolError("UNKNOWN_TOOL", f"tool {tool_id!r} is not registered")
            self.permissions.check(spec, capability); authorized = True
            replay = self.idempotency.resolve(tool_id, capability, idempotency_key, arguments)
            if replay is not None:
                envelope = ToolEnvelope(tool_id, capability, True, replay, (), 0, True)
            else:
                data = handler()
                if not isinstance(data, Mapping):
                    raise ToolError("INVALID_HANDLER_RESULT", "handler must return a mapping")
                payload = dict(data)
                if idempotency_key is not None:
                    self.idempotency.record(tool_id, capability, idempotency_key, arguments, payload)
                envelope = ToolEnvelope(tool_id, capability, True, payload)
        except ToolError as exc:
            envelope = ToolEnvelope(tool_id, capability, False, {}, (Diagnostic("error", exc.code, exc.message, tool_id),))
        except Exception as exc:
            envelope = ToolEnvelope(tool_id, capability, False, {}, (Diagnostic("error", "INTERNAL_ERROR", f"{type(exc).__name__}: {exc}", tool_id),))
        self.trace.append({"step": len(self.trace) + 1, "tool": tool_id, "capability": capability, "ok": envelope.ok,
                           "authorized": authorized, "idempotent_replay": envelope.idempotent_replay})
        return envelope
class LifecycleError(RuntimeError):
    """Raised inside the demo lifecycle to stop at the first failed step."""
def _failed(message: str, envelopes: list[dict[str, Any]], runtime: ToolRuntime) -> dict[str, Any]:
    return {"status": "error", "errors": [message], "diagnostics": [d for e in envelopes for d in e["diagnostics"]], "envelopes": envelopes, "trace": list(runtime.trace)}
def run_lifecycle(options: Mapping[str, Any]) -> dict[str, Any]:
    """Run the deterministic lifecycle across all five embedded tools."""
    url, query = options.get("url", DEFAULT_URL), options.get("query", DEFAULT_QUERY)
    sql, recipient = options.get("sql", DEFAULT_SQL), options.get("recipient", DEFAULT_RECIPIENT)
    key, advance = options.get("idempotency_key", DEFAULT_KEY), options.get("advance_seconds", 0)
    for label, value in (("url", url), ("query", query), ("sql", sql), ("recipient", recipient), ("idempotency_key", key)):
        if not isinstance(value, str) or not value.strip():
            raise SystemError(f"{label} must be a non-empty string")
    if isinstance(advance, bool) or not isinstance(advance, (int, float)) or advance != advance or not 0 <= advance <= 3600:
        raise SystemError("advance_seconds must be a finite number between 0 and 3600")
    runtime = ToolRuntime()
    if advance:
        runtime.clock.advance(float(advance))
    envelopes: list[dict[str, Any]] = []
    def call(tool_id: str, capability: str, arguments: Mapping[str, Any], handler: Callable[[], Mapping[str, Any]], idem: str | None = None) -> dict[str, Any]:
        envelope = runtime.invoke(tool_id, capability, arguments, handler, idem); envelopes.append(envelope.to_dict())
        if not envelope.ok:
            raise LifecycleError(f"{tool_id}.{capability}: " + (envelope.diagnostics[0].format() if envelope.diagnostics else "unknown error"))
        return envelope.data
    try:
        fetch_args = {"url": url}
        fetched = call("example-tool", "fetch", fetch_args, lambda: runtime.fetcher.fetch(url), "fetch:" + url)
        call("example-tool", "fetch", fetch_args, lambda: runtime.fetcher.fetch(url), "fetch:" + url)
        token = call("example-tool", "acquire_token", {"bucket": "default"}, runtime.fetcher.acquire_token)
        documents = json.loads(fetched["body"])["documents"]; runtime.search.load(documents)
        search_data = call("example-search-tool", "search_index", {"query": query, "limit": 3}, lambda: runtime.search.search_index(query, limit=3))
        if not search_data["results"]:
            raise LifecycleError(f"NO_SEARCH_RESULTS: query {query!r} matched no documents")
        document_id = search_data["results"][0]["document_id"]
        fetched_doc = call("example-search-tool", "fetch_result", {"document_id": document_id}, lambda: runtime.search.fetch_result(document_id))
        path = fetched_doc["path"]
        call("example-search-tool", "rank_results", {"query": query, "limit": 3}, lambda: runtime.search.rank_results(query, limit=3))
        report = call("example-search-tool", "search_report", {"query": query, "limit": 2}, lambda: runtime.search.search_report(query, limit=2))
        call("example-file-read-tool", "stat_file", {"path": path}, lambda: runtime.files.stat_file(path))
        read_data = call("example-file-read-tool", "read_file", {"path": path, "start_line": 1, "end_line": 3}, lambda: runtime.files.read_file(path, 1, 3))
        call("example-file-read-tool", "list_files", {"path": "/workspace", "recursive": True, "limit": 20}, lambda: runtime.files.list_files("/workspace", recursive=True, limit=20))
        text_query = search_data["terms"][0] if search_data["terms"] else query
        call("example-file-read-tool", "search_text", {"query": text_query, "path": "/workspace"}, lambda: runtime.files.search_text(text_query, "/workspace"))
        params = {"year": 2025}
        validation = call("example-sql-query-tool", "validate_query", {"sql": sql, "params": params}, lambda: runtime.sql.validate_query(sql, params))
        executed = call("example-sql-query-tool", "execute_query", {"sql": sql, "params": params, "row_limit": 10}, lambda: runtime.sql.execute_query(sql, params, row_limit=10))
        explained = call("example-sql-query-tool", "explain_query", {"sql": sql, "params": params}, lambda: runtime.sql.explain_query(sql, params))
        schema = call("example-sql-query-tool", "query_schema", {"table": "documents"}, lambda: runtime.sql.query_schema("documents"))
        address = call("example-email-send-tool", "validate_email", {"address": recipient}, lambda: runtime.email.validate_email(recipient))
        variables = {"name": "Operations Team", "title": fetched_doc["title"],
                     "summary": f"{search_data['total_matched']} search match(es); {read_data['total_lines']} file line(s); {executed['row_count']} SQL row(s).",
                     "query": query, "row_count": str(executed["row_count"]), "file_path": path}
        composed = call("example-email-send-tool", "compose_email", {"recipient": recipient, "template": "release_summary", "variables": variables},
                        lambda: runtime.email.compose_email(recipient, template="release_summary", variables=variables))
        send_args = {"recipient": recipient, "template": "release_summary", "variables": variables}
        sent = call("example-email-send-tool", "send_email", send_args, lambda: runtime.email.send_email(recipient, key, template="release_summary", variables=variables), key)
        call("example-email-send-tool", "send_email", send_args, lambda: runtime.email.send_email(recipient, key, template="release_summary", variables=variables), key)
        status = call("example-email-send-tool", "delivery_status", {"message_id": sent["message_id"]}, lambda: runtime.email.delivery_status(sent["message_id"]))
    except LifecycleError as exc:
        return _failed(str(exc), envelopes, runtime)
    except (ToolError, ValueError) as exc:
        return _failed(f"{type(exc).__name__}: {exc}", envelopes, runtime)
    return {"status": "ok", "clock": round(float(runtime.clock()), 6), "corpus_size": len(documents), "steps": len(envelopes),
            "idempotent_replays": sum(1 for e in envelopes if e["idempotent_replay"]), "permission_checks": len(runtime.trace),
            "summary": {"document_id": document_id, "document_path": path, "search_matches": search_data["total_matched"], "sql_rows": executed["row_count"],
                        "message_id": sent["message_id"], "delivery_status": status["status"], "recipient_redacted": address["redacted"],
                        "token_granted": token["granted"], "query": query, "clock_advanced": advance},
            "artifacts": {"search_summary": report["summary"], "sql_columns": list(validation["columns"]), "sql_plan_cost": explained["estimated_cost"],
                          "schema_tables": [table["name"] for table in schema["tables"]], "file_sha256": read_data["sha256"],
                          "email_subject": composed["subject"], "email_checksum": composed["checksum"]},
            "diagnostics": [d for e in envelopes for d in e["diagnostics"]], "envelopes": envelopes, "trace": list(runtime.trace)}
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order),
                              "capabilities": list(report.capabilities), "edges": [list(e) for e in report.edges],
                              "dependencies": {k: list(v) for k, v in report.dependencies.items()},
                              "diagnostics": [item.to_dict() for item in report.diagnostics], "errors": errors, "warnings": []}
    if not report.ok:
        result["reason"] = "invalid composition"; return result
    result["inventory"] = inventory()
    if mode in ("validate", "inventory"):
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update(status="error", reason="invalid payload", errors=errors + ["INVALID_PAYLOAD: payload must be an object"]); return result
    options = dict(payload or {}); unknown = sorted(set(options) - {"url", "query", "sql", "recipient", "idempotency_key", "advance_seconds"})
    if unknown:
        result.update(status="error", reason="unknown payload keys", errors=errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]); return result
    try:
        outcome = run_lifecycle(options)
    except SystemError as exc:
        result.update(status="error", reason="invalid demo payload", errors=errors + [f"INVALID_PAYLOAD: {exc}"]); return result
    result["result"], result["trace"] = outcome, outcome["trace"]
    if outcome["status"] != "ok":
        result.update(status="error", reason="demo lifecycle failed", errors=errors + outcome["errors"])
    return result
```

## Tests

### Input

```yaml
mode: demo
query: offline search
```

### Expected

```yaml
status: ok
steps: 20
idempotent_replays: 2
```

```python
def _spec(**changes):
    base = {"id": "tool-a", "name": "Tool A", "contract": "contract-a", "capabilities": ("cap_a",), "inputs": ("input",),
            "outputs": ("output",), "permissions": (READ,), "guarantees": ("guarantee",), "requires": ()}
    return ToolSpec(**{**base, **changes})
def _expect(code, call):
    try:
        call()
    except ToolError as exc:
        assert exc.code == code, (exc.code, code)
    else:
        raise AssertionError(f"expected {code}")
def test_composition_inventory_and_modes():
    report = validate_composition()
    assert report.ok and not report.diagnostics and report.modules == MODULES
    assert report.order == ("example-tool", "example-search-tool", "example-file-read-tool", "example-sql-query-tool", "example-email-send-tool")
    assert len(report.edges) == 4 and set(TOOL_CAPABILITIES) <= set(report.capabilities)
    inv = inventory()
    assert inv["count"] == 5 and inv["order"] == list(report.order) and inv["capabilities"]["fetch"] == ["example-tool"]
    assert inv["capabilities"]["send_email"] == ["example-email-send-tool"] and inv["capabilities"]["query_schema"] == ["example-sql-query-tool"]
    assert run_system("validate")["inventory"]["count"] == 5 and "result" not in run_system("inventory")
    try:
        run_system("deploy")
    except SystemError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
def test_registry_edges_graph_validation():
    codes = lambda tools: {d.code for d in validate_registry(tools)}
    assert "DUPLICATE_TOOL_ID" in codes(TOOLS + (TOOLS[0],))
    for tool, code in ((_spec(id=" "), "EMPTY_TOOL_ID"), (_spec(name=" "), "EMPTY_TOOL_NAME"), (_spec(contract=""), "EMPTY_CONTRACT"),
                       (_spec(inputs=()), "EMPTY_INPUTS"), (_spec(outputs=()), "EMPTY_OUTPUTS"), (_spec(guarantees=()), "MISSING_GUARANTEES"),
                       (_spec(capabilities=()), "EMPTY_CAPABILITIES"), (_spec(capabilities=("cap_a", "cap_a")), "DUPLICATE_LOCAL_CAPABILITY"),
                       (_spec(permissions=()), "MISSING_PERMISSION"), (_spec(permissions=(READ, "filesystem:write")), "UNSUPPORTED_PERMISSION"),
                       (_spec(requires=("tool-a",)), "SELF_REQUIREMENT"), (_spec(requires=("missing",)), "UNKNOWN_REQUIREMENT")):
        assert code in codes((tool,)), code
    assert "CAPABILITY_CONFLICT" in codes((_spec(id="a", capabilities=("shared",)), _spec(id="b", capabilities=("shared",))))
    edge_codes = {d.code for d in validate_edges((("missing", "a"), ("a", "missing"), ("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET", "SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes
    cycle = (_spec(id="a", capabilities=("a1",), requires=("b",)), _spec(id="b", capabilities=("b1",), requires=("a",)))
    order, diagnostics = topological_order(cycle, edges=())
    assert order == () and "TOOL_CYCLE" in {d.code for d in diagnostics}
    edge_cycle = validate_composition((_spec(id="a", capabilities=("a1",)), _spec(id="b", capabilities=("b1",))), (("a", "b"), ("b", "a")))
    broken = validate_composition((_spec(id="a", requires=("missing",)),), (("a", "ghost"),))
    assert not edge_cycle.ok and "TOOL_CYCLE" in {d.code for d in edge_cycle.diagnostics}
    assert not broken.ok and {"UNKNOWN_REQUIREMENT", "DANGLING_EDGE_TARGET"} <= {d.code for d in broken.diagnostics}
def test_demo_lifecycle_options_and_errors():
    first, second = run_system("demo"), run_system("demo")
    assert first == second and first["status"] == "ok", first["errors"]
    outcome = first["result"]
    assert outcome["steps"] == 20 and outcome["idempotent_replays"] == 2 and outcome["permission_checks"] == 20 and not outcome["diagnostics"]
    expected = {("example-tool", "fetch"), ("example-tool", "acquire_token"), ("example-search-tool", "search_index"),
                ("example-search-tool", "fetch_result"), ("example-search-tool", "rank_results"), ("example-search-tool", "search_report"),
                ("example-file-read-tool", "list_files"), ("example-file-read-tool", "read_file"), ("example-file-read-tool", "stat_file"),
                ("example-file-read-tool", "search_text"), ("example-sql-query-tool", "validate_query"), ("example-sql-query-tool", "execute_query"),
                ("example-sql-query-tool", "explain_query"), ("example-sql-query-tool", "query_schema"), ("example-email-send-tool", "validate_email"),
                ("example-email-send-tool", "compose_email"), ("example-email-send-tool", "send_email"), ("example-email-send-tool", "delivery_status")}
    assert {(e["tool"], e["capability"]) for e in outcome["envelopes"]} == expected
    assert all(e["ok"] and not e["diagnostics"] for e in outcome["envelopes"]) and all(s["ok"] and s["authorized"] for s in first["trace"])
    assert outcome["summary"]["document_id"] == "doc-overview" and outcome["summary"]["sql_rows"] == 3 and outcome["summary"]["token_granted"]
    assert outcome["summary"]["delivery_status"] == "queued" and outcome["summary"]["message_id"] == "msg-000001"
    assert outcome["artifacts"]["email_subject"] == "Tool system report: Offline Search Overview" and len(outcome["artifacts"]["file_sha256"]) == 64
    custom = run_system("demo", {"query": "tool", "advance_seconds": 2.5})
    assert custom["status"] == "ok" and custom["result"]["clock"] == 2.5 and custom["result"]["summary"]["document_id"] == "doc-runbook"
    assert run_system("demo", "bad")["status"] == "error" and "unknown keys" in run_system("demo", {"nope": 1})["errors"][0]
    assert run_system("demo", {"query": 7})["reason"] == "invalid demo payload" and run_system("demo", {"advance_seconds": -1})["status"] == "error"
    assert "UNSUPPORTED_SCHEME" in run_system("demo", {"url": "ftp://catalog.example.test/v1/documents"})["errors"][0]
    assert "INVALID_EMAIL" in run_system("demo", {"recipient": "not-an-address"})["errors"][0]
    assert "NO_SEARCH_RESULTS" in run_system("demo", {"query": "zzzz-not-found"})["errors"][0]
def test_envelopes_permissions_idempotency_and_embedded_guards():
    runtime = ToolRuntime(); args = {"url": DEFAULT_URL}
    first = runtime.invoke("example-tool", "fetch", args, lambda: runtime.fetcher.fetch(DEFAULT_URL), "key-1")
    second = runtime.invoke("example-tool", "fetch", args, lambda: runtime.fetcher.fetch(DEFAULT_URL), "key-1")
    assert first.ok and not first.idempotent_replay and second.idempotent_replay and second.data == first.data and second.attempts == 0
    assert runtime.invoke("example-tool", "fetch", {"url": "https://catalog.example.test/other"}, lambda: runtime.fetcher.fetch("https://catalog.example.test/other"), "key-1").diagnostics[0].code == "IDEMPOTENCY_CONFLICT"
    assert runtime.invoke("example-tool", "search_index", {}, lambda: {}).diagnostics[0].code == "UNKNOWN_CAPABILITY"
    assert runtime.invoke("example-missing", "fetch", {}, lambda: {}).diagnostics[0].code == "UNKNOWN_TOOL"
    assert ToolRuntime(granted=()).invoke("example-tool", "fetch", args, lambda: runtime.fetcher.fetch(DEFAULT_URL)).diagnostics[0].code == "PERMISSION_DENIED"
    assert runtime.invoke("example-tool", "fetch", args, lambda: runtime.fetcher.fetch(DEFAULT_URL)).data["cached"] is True
    limited = ToolRuntime().fetcher; limited.capacity, limited.tokens = 1.0, 1.0
    assert limited.acquire_token()["granted"] is True
    _expect("RATE_LIMITED", lambda: limited.fetch(DEFAULT_URL)); _expect("INVALID_URL", lambda: limited.fetch("https://user:pass@example.test/x"))
    _expect("INVALID_URL", lambda: limited.fetch("https://example.test/a b"))
    search = LocalSearch(); search.load(DOCS)
    assert search.search_index("offline search", limit=2)["results"][0]["document_id"] == "doc-overview"
    assert search.search_index("search -offline")["results"][0]["document_id"] == "doc-runbook"
    assert search.rank_results("offline", limit=1)["ranking"] == "weighted-saturation-v1" and search.search_report("tool", limit=1)["citations"][0]["index"] == 1
    _expect("NOT_FOUND", lambda: search.fetch_result("missing")); _expect("INVALID_QUERY", lambda: search.search_index("")); _expect("INVALID_LIMIT", lambda: search.search_index("x", limit=99))
    files = LocalFiles(FILES)
    assert files.list_files("/workspace", recursive=True)["total_matched"] == 3 and files.read_file("/workspace/notes/overview.md", 1, 2)["line_count"] == 2
    assert files.stat_file("notes/overview.md")["is_text"] and len(files.stat_file("notes/overview.md")["sha256"]) == 64
    assert files.search_text("deterministic", path="notes")["matches"][0]["line"] == 3
    _expect("PATH_OUTSIDE_SCOPE", lambda: files.read_file("../secret")); _expect("PATH_OUTSIDE_SCOPE", lambda: files.read_file("/etc/passwd"))
    _expect("NOT_FOUND", lambda: files.read_file("notes/missing.md")); _expect("INVALID_RANGE", lambda: files.read_file("notes/overview.md", 5, 2)); _expect("NOT_A_DIRECTORY", lambda: files.list_files("notes/overview.md"))
    sql = LocalSql(TABLES); validated = sql.validate_query(DEFAULT_SQL, {"year": 2026}); executed = sql.execute_query(DEFAULT_SQL, {"year": 2026})
    assert validated["columns"] == ["id", "title"] and validated["parameters"] == [":year"] and executed["row_count"] == 2 and executed["rows"][0] == ["doc-email", "Email Delivery Notes"]
    assert sql.execute_query("SELECT id FROM documents LIMIT 1")["rows"] == [["doc-email"]] and sql.explain_query(DEFAULT_SQL, {"year": 2025})["estimated_rows"] == 3
    assert sql.query_schema()["tables"][0]["columns"][0] == {"name": "id", "type": "string"}
    _expect("INJECTION_PATTERN", lambda: sql.execute_query("SELECT * FROM documents; DELETE FROM documents")); _expect("WRITE_FORBIDDEN", lambda: sql.execute_query("DELETE FROM documents"))
    _expect("UNKNOWN_COLUMN", lambda: sql.execute_query("SELECT nope FROM documents")); _expect("UNKNOWN_TABLE", lambda: sql.execute_query("SELECT id FROM missing"))
    _expect("MISSING_PARAMETER", lambda: sql.execute_query(DEFAULT_SQL, {})); _expect("MISSING_PARAMETER", lambda: sql.execute_query(DEFAULT_SQL)); _expect("TYPE_MISMATCH", lambda: sql.execute_query(DEFAULT_SQL, {"year": "2026"}))
    email = LocalEmail(max_queue_size=2)
    assert email.validate_email("Ada@Example.COM")["normalized"] == "Ada@example.com"
    variables = {"name": "Ada", "title": "Report", "summary": "All good.", "query": "tool", "row_count": "3", "file_path": "/workspace/notes/overview.md"}
    composed = email.compose_email("ada@example.com", template="release_summary", variables=variables)
    assert composed["subject"] == "Tool system report: Report" and composed["recipient_redacted"] == "a***@example.com"
    sent = email.send_email("ada@example.com", "key-1", template="release_summary", variables=variables)
    assert sent["message_id"] == "msg-000001" and sent["status"] == "queued" and sent["queue_position"] == 1
    assert email.send_email("ada@example.com", "key-1", template="release_summary", variables=variables)["duplicate"] is True and email.delivery_status(sent["message_id"])["queue_position"] == 1
    _expect("INVALID_EMAIL", lambda: email.validate_email("user\r\nBcc: x@example.com")); _expect("TEMPLATE_VARIABLES", lambda: email.compose_email("ada@example.com", template="release_summary", variables={"name": "Ada"}))
    _expect("UNKNOWN_TEMPLATE", lambda: email.compose_email("ada@example.com", template="ghost")); _expect("IDEMPOTENCY_CONFLICT", lambda: email.send_email("ada@example.com", "key-1", subject="Changed", body="Diff"))
    _expect("INVALID_IDEMPOTENCY_KEY", lambda: email.send_email("ada@example.com", "bad key", subject="Hi", body="Body")); _expect("INVALID_MESSAGE_ID", lambda: email.delivery_status("bad")); _expect("NOT_FOUND", lambda: email.delivery_status("msg-999999"))
    overflow = LocalEmail(max_queue_size=1); overflow.send_email("ada@example.com", "one", subject="Hi", body="Body")
    _expect("QUEUE_FULL", lambda: overflow.send_email("ada@example.com", "two", subject="Hi", body="Body"))
```

## Examples

```python
demo = run_system("demo")
print(demo["status"], demo["result"]["steps"], demo["result"]["summary"]["message_id"])
print(demo["result"]["artifacts"]["email_subject"], demo["order"])
report = validate_composition()
print(report.status, len(report.modules), len(report.edges))
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["capabilities"]["execute_query"])
custom = run_system("demo", {"query": "tool", "advance_seconds": 1.5})
print(custom["status"], custom["result"]["summary"]["document_id"], custom["result"]["clock"])
```

## Conformance

- Frontmatter declares the five composed tool ids as `>=2.0.0` dependencies and four system capabilities.
- Registry and edge validation diagnose empty fields, duplicates, conflicts, bad permissions, unknown
  or self requirements, dangling, self, and duplicate edges, and cycles.
- Topological order is deterministic: fetch -> search -> file -> sql -> email.
- Demo mode invokes all 18 tool capabilities across five tools with typed envelopes and an ordered trace.
- Every invocation records an authorized read permission check; fetch and send replay idempotently.
- Invalid payloads, options, URLs, recipients, and empty searches return structured errors.
- All modes are deterministic, offline, and free of network, host filesystem, or email effects.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate or empty tool id | `DUPLICATE_TOOL_ID` / `EMPTY_TOOL_ID` | Use unique non-empty ids |
| Capability conflict or local repeat | `CAPABILITY_CONFLICT` / `DUPLICATE_LOCAL_CAPABILITY` | Keep ownership unique |
| Empty metadata or permission | `EMPTY_*` / `MISSING_PERMISSION` | Declare contract, I/O, guarantees, read permission |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference another declared tool |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Use distinct declared tool ids |
| Dependency or edge cycle | `TOOL_CYCLE` | Remove the back edge that closes the loop |
| Invalid mode, payload, or option | `SystemError` / `INVALID_PAYLOAD` | Use supported modes and payload keys |
| Invalid URL or rate limit | `UNSUPPORTED_SCHEME` / `RATE_LIMITED` | Use http(s) URLs and refill tokens |
| Path traversal or missing file | `PATH_OUTSIDE_SCOPE` / `NOT_FOUND` | Stay inside `/workspace` and use listed paths |
| SQL injection or write attempt | `INJECTION_PATTERN` / `WRITE_FORBIDDEN` | Submit one read-only SELECT with bound params |
| Email or idempotency conflict | `INVALID_EMAIL` / `IDEMPOTENCY_CONFLICT` | Fix address, variables, or key reuse |
| Permission or capability error | `PERMISSION_DENIED` / `UNKNOWN_CAPABILITY` | Grant read access and call owned capabilities |

## Quick Reference

- `MODULES`, `TOOLS`, `EDGES`: tool ids, descriptors, and composition edges.
- `validate_composition()`, `topological_order()`: registry, edge, and cycle checks.
- `inventory()`: tool metadata and capability ownership report.
- `ToolRuntime.invoke(...)`: typed envelope with permission check, idempotency, trace.
- `run_lifecycle(options)`: deterministic end-to-end demo over embedded handlers.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Rate-Limited HTTP Fetcher](./modules/tool.mam)
- [SQL Query Tool](./modules/sql-query-tool.mam)
- [Scoped File Read Tool](./modules/file-read-tool.mam)
- [Web Search Tool](./modules/search-tool.mam)
- [Email Send Tool](./modules/email-send-tool.mam)

## References

- [tool README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec](../../../spec/SPEC.mam)
