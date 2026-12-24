---
# MAM Metadata
id: system
name: Advanced System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the advanced modules into one executable system that demonstrates
  multi agent coordination, API gateway behavior, data pipelines, knowledge
  graphs, monitoring, and structured debate.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - system
  - advanced

dependencies:
  - name: research-agent
    version: ">=1.0.0"
  - name: api-gateway
    version: ">=1.0.0"
  - name: data-pipeline
    version: ">=1.0.0"
  - name: knowledge-graph
    version: ">=1.0.0"
  - name: monitoring-agent
    version: ">=1.0.0"
  - name: multi-agent-debate
    version: ">=1.0.0"
  - name: content-pipeline
    version: ">=1.0.0"

capabilities:
  - orchestrate

permissions:
  filesystem:
    - read
  network:
    - internet
  python:
    - sandbox
---

# Advanced System

## Purpose

Compose the seven advanced modules into one executable system. The orchestrator
loads a typed registry, validates dependency wiring, rejects duplicate, dangling,
and cyclic graphs, computes a deterministic order and layers, and runs an offline
in-memory demonstration with a structured trace.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `demo`, `run`, `plan`, or `validate`; defaults to `demo` |
| payload | object | No | Optional input object forwarded to module handlers |
| registry | list | No | Optional custom `ModuleSpec` sequence for planner tests |
| edges | list | No | Optional explicit edges added to the dependency graph |
| module_nodes | object | No | Optional mapping of module id to handler overrides |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when validation and execution succeed, otherwise `error` |
| mode | string | Validated execution mode |
| modules | list | Composed module ids in deterministic dependency order |
| capabilities | list | System-level capabilities declared by this module |
| module_capabilities | object | Capability name mapped to module ids that provide it |
| edges | list | Normalized directed edges `{source, target}` from dependency to dependent |
| layers | list | Execution waves `{layer, modules}` derived from dependency depth |
| permissions | object | Union of module permission values by permission key |
| registry | list | Serialized module metadata: capabilities, inputs, outputs, permissions |
| diagnostics | list | Structured diagnostics with code, severity, message, and module |
| reason | string | First diagnostic message when `status` is `error`, otherwise null |
| trace | list | Ordered per-module execution records for `demo` and `run` modes |
| payload | object | Caller-supplied payload, preserved unchanged for auditability |

## Capabilities

### orchestrate

Validate the registry and dependency graph, compute a deterministic plan,
execute handlers in dependency order, and return an auditable result. Validation
modes stop before execution; execution modes skip dependents of a failed module
while independent branches finish.

## Rules

- Module ids MUST be unique and match the lowercase hyphenated id format.
- Dependencies MUST reference registered modules; dangling edges are errors.
- Graphs MUST be acyclic; self-dependencies and cycles are reported as `CYCLE`.
- Topological order MUST be deterministic, using registry order as tie-break.
- Unknown modes raise `InvalidModeError`; non-object payloads raise `InvalidPayloadError`.
- Validation and planning MUST NOT execute handlers or perform I/O.
- Execution runs each module once and skips dependents of failed modules.
- Handler failures become diagnostics; handlers stay offline and deterministic.

## Modules

| Module id | Name | Type | Version |
|-----------|------|------|---------|
| `content-pipeline` | Content Pipeline Workflow | workflow | 2.0.0 |
| `data-pipeline` | ETL Data Pipeline | workflow | 2.0.0 |
| `knowledge-graph` | Knowledge Graph Builder | workflow | 2.0.0 |
| `monitoring-agent` | System Monitoring Agent | system | 2.0.0 |
| `multi-agent-debate` | Multi-Agent Debate System | system | 2.0.0 |
| `api-gateway` | API Gateway with Rate Limiting | system | 2.0.0 |
| `research-agent` | Research Agent System | system | 2.0.0 |

## System Definition

module AdvancedSystem
type:
    system
modules:
    - ContentPipeline
    - DataPipeline
    - KnowledgeGraph
    - MonitoringAgent
    - MultiAgentDebate
    - APIGateway
    - ResearchAgent
edges:
    ContentPipeline -> DataPipeline
    ContentPipeline -> KnowledgeGraph
    DataPipeline -> MonitoringAgent
    MonitoringAgent -> APIGateway
    KnowledgeGraph -> MultiAgentDebate
    MultiAgentDebate -> ResearchAgent
policy:
    AdvancedSystemPolicy

## Module Registry Metadata

| Module id | Depends on | Capabilities | Inputs | Outputs |
|-----------|------------|--------------|--------|---------|
| `content-pipeline` | none | ingest, classify, summarize, analyze-sentiment, merge | text, max_sentences | content_type, summary, sentiment |
| `data-pipeline` | `content-pipeline` | extract, transform, validate, load, report | source, transform_rules | report |
| `knowledge-graph` | `content-pipeline` | ingest, extract-entities, build-graph, query, respond | text, query_name | entity_count, relationship_count |
| `monitoring-agent` | `data-pipeline` | collect, detect-anomalies, send-alert | metric_name, value, thresholds | summary, alerts |
| `multi-agent-debate` | `knowledge-graph` | argue, rebut, judge | proposition, advocate_evidence, opponent_evidence | winner, reasoning |
| `api-gateway` | `monitoring-agent` | receive-request, check-limit, validate-token, match-route | method, path, token | status, body |
| `research-agent` | `multi-agent-debate` | plan, research, write | topic, depth | report |

Aggregated permissions: filesystem `read`, `write`; network `internet`, `inbound`, `internal`, `outbound`; python `sandbox`; exec `allowed`.

## Workflow

```mermaid
flowchart LR
    Content[Content Pipeline] --> Data[Data Pipeline]
    Content --> Knowledge[Knowledge Graph]
    Data --> Monitor[Monitoring Agent]
    Monitor --> Gateway[API Gateway]
    Knowledge --> Debate[Multi-Agent Debate]
    Debate --> Research[Research Agent]
    Data --> Plan[Composition Plan] --> Report[Structured Report]
```

## Python

### Registry Model and Defaults

```python
"""Deterministic advanced-system orchestrator (standard library only)."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping, Sequence
import re
VALID_MODES = ("demo", "plan", "run", "validate")
ALLOWED_TYPES = frozenset({"system", "workflow", "agent", "tool", "service"})
ID_PATTERN = re.compile(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")
VERSION_PATTERN = re.compile(r"^\d+\.\d+\.\d+$")
class OrchestrationError(ValueError):
    """Base error for invalid orchestrator usage."""
class InvalidModeError(OrchestrationError): pass
class InvalidPayloadError(OrchestrationError): pass
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""
    code: str
    severity: str
    message: str
    module: str | None = None
    def as_dict(self) -> dict[str, Any]:
        return {"code": self.code, "severity": self.severity, "message": self.message, "module": self.module}
@dataclass(frozen=True)
class ModuleSpec:
    """Registry metadata for one composed module."""
    id: str
    name: str
    type: str
    version: str = "2.0.0"
    dependencies: tuple[str, ...] = ()
    capabilities: tuple[str, ...] = ()
    inputs: tuple[str, ...] = ()
    outputs: tuple[str, ...] = ()
    permissions: dict[str, tuple[str, ...]] = field(default_factory=dict)
    def as_dict(self) -> dict[str, Any]:
        return {"id": self.id, "name": self.name, "type": self.type, "version": self.version, "dependencies": list(self.dependencies), "capabilities": list(self.capabilities), "inputs": list(self.inputs), "outputs": list(self.outputs), "permissions": {k: list(self.permissions[k]) for k in sorted(self.permissions)}}
def _spec(module_id: str, name: str, kind: str, deps: tuple[str, ...] = (), caps: tuple[str, ...] = (), inputs: tuple[str, ...] = (), outputs: tuple[str, ...] = (), perms: dict[str, tuple[str, ...]] | None = None) -> ModuleSpec:
    return ModuleSpec(module_id, name, kind, "2.0.0", deps, caps, inputs, outputs, dict(perms or {}))
DEFAULT_REGISTRY: tuple[ModuleSpec, ...] = (
    _spec("content-pipeline", "Content Pipeline Workflow", "workflow", caps=("ingest", "classify", "summarize", "analyze-sentiment", "merge"), inputs=("text", "max_sentences"), outputs=("content_type", "summary", "sentiment"), perms={"filesystem": ("read",), "python": ("sandbox",)}),
    _spec("data-pipeline", "ETL Data Pipeline", "workflow", ("content-pipeline",), ("extract", "transform", "validate", "load", "report"), ("source", "transform_rules"), ("report",), {"filesystem": ("read", "write")}),
    _spec("knowledge-graph", "Knowledge Graph Builder", "workflow", ("content-pipeline",), ("ingest", "extract-entities", "build-graph", "query", "respond"), ("text", "query_name"), ("entity_count", "relationship_count"), {"filesystem": ("read",), "python": ("sandbox",)}),
    _spec("monitoring-agent", "System Monitoring Agent", "system", ("data-pipeline",), ("collect", "detect-anomalies", "send-alert"), ("metric_name", "value", "thresholds"), ("summary", "alerts"), {"filesystem": ("read",), "network": ("outbound",), "python": ("sandbox",)}),
    _spec("multi-agent-debate", "Multi-Agent Debate System", "system", ("knowledge-graph",), ("argue", "rebut", "judge"), ("proposition", "advocate_evidence", "opponent_evidence"), ("winner", "reasoning"), {"filesystem": ("read",), "python": ("sandbox",)}),
    _spec("api-gateway", "API Gateway with Rate Limiting", "system", ("monitoring-agent",), ("receive-request", "check-limit", "validate-token", "match-route"), ("method", "path", "token"), ("status", "body"), {"filesystem": ("read",), "network": ("inbound", "internal"), "exec": ("allowed",)}),
    _spec("research-agent", "Research Agent System", "system", ("multi-agent-debate",), ("plan", "research", "write"), ("topic", "depth"), ("report",), {"filesystem": ("read",), "network": ("internet",), "python": ("sandbox",)}))
MODULES: list[str] = [spec.id for spec in DEFAULT_REGISTRY]; CAPABILITIES: list[str] = ["orchestrate"]
EDGES: list[tuple[str, str]] = [("content-pipeline", "data-pipeline"), ("content-pipeline", "knowledge-graph"),
    ("data-pipeline", "monitoring-agent"), ("knowledge-graph", "multi-agent-debate"),
    ("monitoring-agent", "api-gateway"), ("multi-agent-debate", "research-agent")]
DEFAULT_PAYLOAD: dict[str, Any] = {
    "topic": "Machine Agent Modules", "method": "GET", "path": "/api/status", "token": "workspace-demo",
    "metric_name": "records_processed", "proposition": "Deterministic orchestration improves system reliability",
    "text": "Machine Agent Modules coordinate reliable multi-agent workflows with structured contracts."}
```

### Validation and Planning

```python
def validate_mode(mode: str) -> str:
    """Return a supported mode or raise InvalidModeError."""
    if not isinstance(mode, str) or mode not in VALID_MODES: raise InvalidModeError(f"unknown mode: {mode!r}; expected one of {', '.join(VALID_MODES)}")
    return mode
def normalize_payload(payload: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """Validate a payload and return an isolated shallow copy."""
    if payload is not None and not isinstance(payload, Mapping): raise InvalidPayloadError(f"payload must be an object or null, got {type(payload).__name__}")
    return None if payload is None else dict(payload)
def validate_registry(specs: Sequence[Any]) -> list[Diagnostic]:
    """Validate ids, metadata, and dependency references."""
    if not specs: return [Diagnostic("EMPTY_REGISTRY", "error", "registry must contain at least one module")]
    out: list[Diagnostic] = []; seen: set[str] = set(); known: set[str] = set()
    rules = (
        ("INVALID_METADATA", lambda s: all(isinstance(v, str) and v.strip() for v in (s.name, s.type, s.version)), "name, type, and version must be non-empty"),
        ("INVALID_TYPE", lambda s: s.type in ALLOWED_TYPES, "unsupported module type"),
        ("INVALID_VERSION", lambda s: isinstance(s.version, str) and bool(VERSION_PATTERN.fullmatch(s.version)), "invalid semantic version"),
        ("MISSING_CAPABILITIES", lambda s: bool(s.capabilities), "at least one capability is required"),
        ("MISSING_IO_METADATA", lambda s: bool(s.inputs and s.outputs), "inputs and outputs must be non-empty"),
        ("INVALID_PERMISSIONS", lambda s: isinstance(s.permissions, Mapping), "permissions must be a mapping"),
    )
    for spec in specs:
        if not isinstance(spec, ModuleSpec):
            out.append(Diagnostic("INVALID_MODULE_SPEC", "error", f"expected ModuleSpec, got {type(spec).__name__}")); continue
        if not isinstance(spec.id, str) or not ID_PATTERN.fullmatch(spec.id):
            out.append(Diagnostic("INVALID_MODULE_ID", "error", f"invalid module id: {spec.id!r}", str(spec.id)))
        if spec.id in seen:
            out.append(Diagnostic("DUPLICATE_MODULE", "error", f"duplicate module id: {spec.id!r}", spec.id)); continue
        seen.add(spec.id); known.add(spec.id)
        out.extend(Diagnostic(code, "error", msg, spec.id) for code, check, msg in rules if not check(spec))
        out.extend(Diagnostic("DUPLICATE_DEPENDENCY", "error", f"duplicate dependency: {dep!r}", spec.id) for dep in sorted({d for d in spec.dependencies if spec.dependencies.count(d) > 1}))
    for spec in specs:
        if isinstance(spec, ModuleSpec):
            out.extend(Diagnostic("UNKNOWN_DEPENDENCY", "error", f"{spec.id!r} depends on unknown module {dep!r}", spec.id) for dep in spec.dependencies if dep not in known)
    return out
def _unique_specs(specs: Sequence[Any]) -> list[ModuleSpec]:
    unique: dict[str, ModuleSpec] = {}
    for spec in specs:
        if isinstance(spec, ModuleSpec): unique.setdefault(spec.id, spec)
    return list(unique.values())
def _find_cycle(ids: list[str], adjacency: Mapping[str, Sequence[str]]) -> list[str]:
    state, stack = {node: 0 for node in ids}, []
    def visit(node: str) -> list[str]:
        state[node] = 1; stack.append(node)
        for nxt in adjacency.get(node, ()):
            if state[nxt] == 1:
                return stack[stack.index(nxt):] + [nxt]
            if state[nxt] == 0 and (found := visit(nxt)):
                return found
        stack.pop(); state[node] = 2
        return []
    for node in ids:
        if state[node] == 0 and (found := visit(node)):
            return found
    return []
def plan_system(registry: Sequence[ModuleSpec] | None = None, edges: Sequence[Sequence[str]] | None = None) -> dict[str, Any]:
    """Validate the registry and graph, then compute a deterministic plan."""
    specs = tuple(DEFAULT_REGISTRY if registry is None else registry)
    diagnostics, unique = validate_registry(specs), _unique_specs(specs); known = {spec.id for spec in unique}
    graph = list(dict.fromkeys((dep, spec.id) for spec in unique for dep in spec.dependencies if dep in known))
    for edge in edges or ():
        if not isinstance(edge, (list, tuple)) or len(edge) != 2:
            diagnostics.append(Diagnostic("INVALID_EDGE", "error", f"invalid edge: {edge!r}")); continue
        source, target = str(edge[0]), str(edge[1])
        if source not in known or target not in known:
            missing = source if source not in known else target; diagnostics.append(Diagnostic("DANGLING_EDGE", "error", f"edge {source!r} -> {target!r} references unknown {missing!r}", missing))
        elif (source, target) not in graph: graph.append((source, target))
    ids = [spec.id for spec in unique]; adjacency = {module_id: [] for module_id in ids}; indegree = {module_id: 0 for module_id in ids}
    for source, target in graph:
        if source in adjacency and target in indegree:
            adjacency[source].append(target); indegree[target] += 1
    positions = {module_id: index for index, module_id in enumerate(ids)}
    ready, order = [m for m in ids if indegree[m] == 0], []
    while ready:
        ready.sort(key=positions.__getitem__)
        node = ready.pop(0); order.append(node)
        for nxt in adjacency[node]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0: ready.append(nxt)
    if len(order) < len(ids):
        cycle = _find_cycle(ids, adjacency)
        if cycle and not any(item.code == "CYCLE" for item in diagnostics):
            diagnostics.append(Diagnostic("CYCLE", "error", "dependency cycle detected: " + " -> ".join(cycle), cycle[0]))
    layers: list[dict[str, Any]] = []
    if len(order) == len(ids):
        layer_of: dict[str, int] = {}
        for node in order:
            deps = [src for src, tgt in graph if tgt == node]; layer_of[node] = 1 + max((layer_of[d] for d in deps if d in layer_of), default=0)
        layers = [{"layer": n, "modules": [m for m in order if layer_of[m] == n]} for n in sorted(set(layer_of.values()))]
    caps: dict[str, list[str]] = {}; perms: dict[str, list[str]] = {}
    for spec in unique:
        for capability in spec.capabilities:
            caps.setdefault(capability, [])
            if spec.id not in caps[capability]: caps[capability].append(spec.id)
        if isinstance(spec.permissions, Mapping):
            for key, values in spec.permissions.items():
                items = [str(v) for v in values] if isinstance(values, (list, tuple)) else [str(values)]
                bucket = perms.setdefault(key, []); bucket.extend(item for item in items if item not in bucket)
    return {"ok": not diagnostics, "modules": order if len(order) == len(ids) else [], "layers": layers,
            "edges": [{"source": s, "target": t} for s, t in graph], "capabilities": list(CAPABILITIES),
            "module_capabilities": {k: caps[k] for k in sorted(caps)}, "permissions": {k: sorted(perms[k]) for k in sorted(perms)},
            "registry": [spec.as_dict() for spec in unique], "diagnostics": [item.as_dict() for item in diagnostics]}
```

### In-Memory Module Handlers

```python
def _clean_word(word: str) -> str:
    return word.strip(".,;:!?()[]{}\"'").lower()
def _effective_text(payload: Mapping[str, Any], context: Mapping[str, Any]) -> str:
    for key in ("text", "topic"):
        value = payload.get(key)
        if isinstance(value, str) and value.strip(): return value.strip()
    outputs = context.get("outputs", {}); summary = outputs.get("content-pipeline", {}).get("summary") if isinstance(outputs, Mapping) else None
    return summary.strip() if isinstance(summary, str) and summary.strip() else "Machine Agent Modules."
def _handle_content_pipeline(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    raw = payload.get("text") or payload.get("topic")
    if not isinstance(raw, str): return {"ok": False, "reason": "text or topic must be a string"}
    text = " ".join(raw.split())
    sentences = [p.strip() for p in text.replace("!", ".").replace("?", ".").split(".") if p.strip()]
    words = [w for w in (_clean_word(i) for i in text.split()) if w]
    try:
        limit = max(1, min(int(payload.get("max_sentences", 2)), len(sentences) or 1))
    except (TypeError, ValueError):
        limit = 2
    lower = text.lower(); kind = "api" if any(k in lower for k in ("api", "endpoint", "gateway")) else "report" if any(k in lower for k in ("report", "research", "study")) else "document"
    pos, neg = sum(w in {"good", "great", "reliable", "fast", "secure", "stable"} for w in words), sum(w in {"bad", "slow", "broken", "risky", "unsafe", "fail"} for w in words)
    sentiment = "positive" if pos > neg else "negative" if neg > pos else "neutral"
    return {"ok": True, "outputs": {"content_type": kind, "summary": ". ".join(sentences[:limit]) + ".",
            "sentiment": sentiment, "word_count": len(words), "sentence_count": len(sentences)}}
def _handle_data_pipeline(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    raw = payload.get("records")
    if isinstance(raw, list) and raw:
        records, origin = [str(i).strip() for i in raw if str(i).strip()], "payload"
    else:
        records, origin = [w for w in (_clean_word(i) for i in _effective_text(payload, context).split()) if len(w) >= 4][:12], "content"
    if not records: return {"ok": False, "reason": "no records available after extraction"}
    transformed = [r.upper() if payload.get("uppercase") is True else r.title() for r in records]
    valid = [r for r in transformed if len(r) >= 3]
    return {"ok": True, "outputs": {"report": {"origin": origin, "extracted": len(records), "transformed": len(transformed), "valid": len(valid), "loaded": len(valid)}, "loaded_records": valid[:8]}}
def _handle_knowledge_graph(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    stop = {"machine", "agent", "modules", "system", "deterministic", "workflows"}; entities: list[str] = []
    for item in _effective_text(payload, context).split():
        word = _clean_word(item)
        if len(word) >= 5 and word not in stop and word not in entities:
            entities.append(word)
    entities = sorted(entities[:10]) if entities else []
    pairs = [[entities[i], entities[i + 1]] for i in range(min(len(entities) - 1, 6))]
    query = str(payload.get("query_name", "")).strip().lower()
    return {"ok": True, "outputs": {"entity_count": len(entities), "relationship_count": len(pairs), "entities": entities,
            "relationships": [{"source": s, "target": t} for s, t in pairs], "query_matches": [e for e in entities if query and query in e]}}
def _handle_monitoring_agent(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    report = context.get("outputs", {}).get("data-pipeline", {}).get("report", {}); metric = str(payload.get("metric_name") or "records_processed")
    try: value = float(payload.get("value", report.get("loaded", 0)))
    except (TypeError, ValueError): return {"ok": False, "reason": "metric value must be numeric"}
    limits = payload.get("thresholds") if isinstance(payload.get("thresholds"), Mapping) else {}
    warning, critical = float(limits.get("warning", 100.0)), float(limits.get("critical", 200.0))
    status = "critical" if value >= critical else "warning" if value >= warning else "ok"
    alerts = [] if status == "ok" else [{"severity": status, "metric": metric, "value": value, "threshold": critical if status == "critical" else warning}]
    return {"ok": True, "outputs": {"summary": {"metric": metric, "value": value, "status": status, "pipeline_loaded": report.get("loaded", 0)}, "alerts": alerts}}
def _handle_multi_agent_debate(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    proposition = str(payload.get("proposition") or payload.get("topic") or "Deterministic orchestration helps"); graph = context.get("outputs", {}).get("knowledge-graph", {})
    entities = graph.get("entities", []) if isinstance(graph, Mapping) else []
    adv = payload.get("advocate_evidence") if isinstance(payload.get("advocate_evidence"), list) else None
    opp = payload.get("opponent_evidence") if isinstance(payload.get("opponent_evidence"), list) else None
    advocate = [str(i) for i in (adv or list(entities[:2]) or ["deterministic repeatability"]) if str(i).strip()]
    opponent = [str(i) for i in (opp or ["integration overhead", "design cost"]) if str(i).strip()]
    winner = "advocate" if len(advocate) > len(opponent) else "opponent" if len(opponent) > len(advocate) else "tie"
    reasoning = f"advocate {len(advocate)} vs opponent {len(opponent)} items" if winner != "tie" else "both sides supplied equal evidence"
    return {"ok": True, "outputs": {"proposition": proposition, "winner": winner, "reasoning": reasoning, "advocate_evidence": advocate, "opponent_evidence": opponent}}
def _handle_api_gateway(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    method, path = str(payload.get("method", "GET")).upper(), str(payload.get("path", "/api/status"))
    credential = payload.get("token") or payload.get("credential")
    if not isinstance(credential, str) or not credential.strip(): return {"ok": True, "outputs": {"status": 401, "body": {"error": "unauthorized", "method": method, "path": path}}}
    if method not in {"GET", "POST", "PUT", "DELETE"}:
        return {"ok": True, "outputs": {"status": 405, "body": {"error": "method_not_allowed", "method": method}}}
    if not path.startswith("/api/"):
        return {"ok": True, "outputs": {"status": 404, "body": {"error": "not_found", "path": path}}}
    parts = [part for part in path.split("/") if part]
    return {"ok": True, "outputs": {"status": 200, "body": {"method": method, "path": path, "route": parts[1] if len(parts) > 1 else "root", "authenticated": True}}}
def _handle_research_agent(payload: Mapping[str, Any], context: Mapping[str, Any]) -> dict[str, Any]:
    topic = str(payload.get("topic") or _effective_text(payload, context)).strip()
    debate = context.get("outputs", {}).get("multi-agent-debate", {}); graph = context.get("outputs", {}).get("knowledge-graph", {})
    entities = graph.get("entities", []) if isinstance(graph, Mapping) else []
    questions = [f"What is {topic}?", f"How does {topic} work in practice?", f"What are the risks and limits of {topic}?"]
    findings = [f"{topic} is decomposed into {len(questions)} focused sub-questions.",
                f"Debate verdict: {debate.get('winner', 'tie')} ({debate.get('reasoning', 'balanced evidence')}).",
                f"Knowledge graph entities: {', '.join(entities[:5]) or 'none'}."]
    report = "\n".join([f"# Research Report: {topic}", "", "## Findings", *[f"- {f}" for f in findings],
                        "", "## Sources", "- content-pipeline", "- knowledge-graph", "- multi-agent-debate"])
    return {"ok": True, "outputs": {"report": report, "sub_questions": questions, "findings": findings, "sources": ["content-pipeline", "knowledge-graph", "multi-agent-debate"]}}
DEFAULT_HANDLERS: dict[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]] = {
    "content-pipeline": _handle_content_pipeline, "data-pipeline": _handle_data_pipeline, "knowledge-graph": _handle_knowledge_graph,
    "monitoring-agent": _handle_monitoring_agent, "multi-agent-debate": _handle_multi_agent_debate,
    "api-gateway": _handle_api_gateway, "research-agent": _handle_research_agent}
```

### Orchestrator API and Reporting

```python
def _execute_plan(plan: Mapping[str, Any], payload: Mapping[str, Any],
                  handlers: Mapping[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]],
                  specs: Mapping[str, ModuleSpec]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], str]:
    order = list(plan["modules"])
    deps: dict[str, list[str]] = {module_id: [] for module_id in order}
    for edge in plan["edges"]:
        if edge["target"] in deps:
            deps[edge["target"]].append(edge["source"])
    outputs: dict[str, Any] = {}
    trace: list[dict[str, Any]] = []
    diagnostics: list[Diagnostic] = []
    failed: set[str] = set()
    def record(seq: int, mid: str, status: str, reason: str | None = None, code: str | None = None) -> None:
        entry: dict[str, Any] = {"sequence": seq, "module": mid, "status": status}
        if reason is not None: entry["reason"] = reason
        trace.append(entry)
        if code and reason is not None: diagnostics.append(Diagnostic(code, "error", f"{mid!r} {status}: {reason}", mid))
    for seq, mid in enumerate(order, start=1):
        blocked = [dep for dep in deps.get(mid, []) if dep in failed]
        if blocked:
            failed.add(mid); record(seq, mid, "skipped", f"dependency failed: {', '.join(blocked)}", "DEPENDENCY_SKIPPED"); continue
        handler = handlers.get(mid)
        if handler is None: failed.add(mid); record(seq, mid, "failed", "no handler registered", "MISSING_HANDLER"); continue
        try: raw = handler(payload, {"outputs": outputs, "sequence": seq})
        except Exception as exc: failed.add(mid); record(seq, mid, "failed", f"{type(exc).__name__}: {exc}", "HANDLER_ERROR"); continue
        code, reason = None, None
        if not isinstance(raw, Mapping): code, reason = "INVALID_HANDLER_RESULT", f"handler returned {type(raw).__name__}"
        elif raw.get("ok") is not True: code, reason = ("MODULE_FAILED" if "ok" in raw else "INVALID_HANDLER_RESULT"), str(raw.get("reason") or "handler returned ok=false")
        elif not isinstance(raw.get("outputs", {}), Mapping): code, reason = "INVALID_HANDLER_RESULT", "handler outputs must be a mapping"
        if code:
            failed.add(mid); record(seq, mid, "failed", reason, code); continue
        outputs[mid] = dict(raw.get("outputs", {}))
        spec = specs.get(mid)
        trace.append({"sequence": seq, "module": mid, "status": "ok", "capabilities": list(spec.capabilities) if spec else [],
                      "notes": [str(note) for note in raw.get("notes", [])], "outputs": outputs[mid]})
    return trace, [item.as_dict() for item in diagnostics], "ok" if not failed else "error"
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None, *,
               registry: Sequence[ModuleSpec] | None = None, edges: Sequence[Sequence[str]] | None = None,
               module_nodes: Mapping[str, Callable[[Mapping[str, Any], Mapping[str, Any]], dict[str, Any]]] | None = None) -> dict[str, Any]:
    """Validate, plan, and optionally execute the composed advanced system."""
    checked_mode, checked_payload = validate_mode(mode), normalize_payload(payload)
    plan = plan_system(registry=registry, edges=edges)
    specs = {spec.id: spec for spec in (DEFAULT_REGISTRY if registry is None else _unique_specs(registry))}
    result: dict[str, Any] = {
        "status": "ok" if plan["ok"] else "error", "mode": checked_mode, "modules": list(plan["modules"]),
        "capabilities": list(CAPABILITIES), "module_capabilities": plan["module_capabilities"], "edges": plan["edges"],
        "layers": plan["layers"], "permissions": plan["permissions"], "registry": plan["registry"],
        "payload": checked_payload, "diagnostics": list(plan["diagnostics"]), "reason": plan["diagnostics"][0]["message"] if plan["diagnostics"] else None, "trace": []}
    if not plan["ok"] or checked_mode in ("validate", "plan"):
        return result
    overrides = dict(module_nodes or {})
    unknown = sorted(set(overrides) - set(plan["modules"]))
    if unknown:
        diagnostics = result["diagnostics"] + [Diagnostic("UNKNOWN_HANDLER", "error", f"unknown handler override: {mid!r}", mid).as_dict() for mid in unknown]
        result.update({"status": "error", "diagnostics": diagnostics, "reason": diagnostics[0]["message"]})
        return result
    trace, run_diagnostics, status = _execute_plan(plan, {**DEFAULT_PAYLOAD, **(checked_payload or {})}, {**DEFAULT_HANDLERS, **overrides}, specs)
    combined = result["diagnostics"] + run_diagnostics
    result.update({"status": status, "diagnostics": combined, "trace": trace, "reason": combined[0]["message"] if combined else None})
    return result
def render_report(result: Mapping[str, Any]) -> str:
    """Render a deterministic human-readable report for a run_system result."""
    lines = [f"STATUS: {result.get('status')}", f"MODE: {result.get('mode')}"]
    modules = list(result.get("modules", []))
    lines.append(f"MODULES ({len(modules)}): " + (" -> ".join(modules) if modules else "none"))
    lines.extend(f"LAYER {layer['layer']}: " + ", ".join(layer["modules"]) for layer in result.get("layers", []))
    lines.append("CAPABILITIES: " + ", ".join(result.get("capabilities", [])))
    bits = [f"{name}={','.join(values)}" for name, values in sorted(result.get("module_capabilities", {}).items())]
    lines.append("MODULE CAPABILITIES: " + ("; ".join(bits) if bits else "none"))
    diagnostics = result.get("diagnostics", [])
    if diagnostics:
        lines.append("DIAGNOSTICS:")
        for item in diagnostics:
            module = f" [{item['module']}]" if item.get("module") else ""
            lines.append(f"  - {item['code']} ({item['severity']}){module}: {item['message']}")
    else:
        lines.append("DIAGNOSTICS: none")
    trace = result.get("trace", [])
    if trace:
        lines.append("TRACE:")
        for step in trace:
            detail = f" ({step['reason']})" if step.get("reason") else ""
            lines.append(f"  {step['sequence']}. {step['module']} [{step['status']}]{detail}")
    return "\n".join(lines)
def run_demo(verbose: bool = True) -> dict[str, Any]:
    """Run the end-to-end demonstration and optionally print its report."""
    result = run_system("demo", DEFAULT_PAYLOAD)
    if verbose:
        print(render_report(result))
    return result
```

## Tests

### Input

```yaml
mode: demo
payload:
  topic: Machine Agent Modules
```

### Expected

```yaml
status: ok
trace_modules: 7
first_layer:
  - content-pipeline
```

```python
def _expect_raises(error, fn):
    try:
        fn()
    except error:
        return
    raise AssertionError(f"expected {error.__name__}")
def test_default_plan_is_valid_and_dependency_ordered():
    result = run_system("validate")
    assert result["status"] == "ok" and result["modules"] == MODULES and result["diagnostics"] == []
    assert result["capabilities"] == CAPABILITIES and result["trace"] == []
    assert result["layers"][0] == {"layer": 1, "modules": ["content-pipeline"]}
    assert result["layers"][-1] == {"layer": 4, "modules": ["api-gateway", "research-agent"]}
def test_registry_metadata_is_complete():
    registry = {item["id"]: item for item in run_system("plan")["registry"]}
    assert set(registry) == set(MODULES)
    for module_id in MODULES:
        entry = registry[module_id]
        assert entry["capabilities"] and entry["inputs"] and entry["outputs"] and entry["permissions"]
    result = run_system("plan")
    assert result["module_capabilities"]["judge"] == ["multi-agent-debate"] and "allowed" in result["permissions"]["exec"]
def test_demo_runs_every_module_and_is_deterministic():
    first, second = run_system("demo"), run_system("demo")
    assert first == second and first["status"] == "ok" and len(first["trace"]) == 7
    assert [step["status"] for step in first["trace"]] == ["ok"] * 7
    outputs = {step["module"]: step["outputs"] for step in first["trace"]}
    assert outputs["api-gateway"]["status"] == 200 and outputs["data-pipeline"]["report"]["loaded"] > 0
    assert "Research Report" in outputs["research-agent"]["report"] and outputs["knowledge-graph"]["entity_count"] > 0
def test_invalid_mode_and_payload_are_rejected():
    for bad in ("preview", "", None, 3):
        _expect_raises(InvalidModeError, lambda value=bad: run_system(value))
    for bad_payload in ([], "text", 42):
        _expect_raises(InvalidPayloadError, lambda value=bad_payload: run_system("validate", value))
def test_graph_diagnostics_and_empty_registry():
    dup = plan_system((DEFAULT_REGISTRY[0], DEFAULT_REGISTRY[0]))
    assert not dup["ok"] and any(d["code"] == "DUPLICATE_MODULE" for d in dup["diagnostics"])
    orphan = ModuleSpec("orphan", "Orphan", "tool", dependencies=("ghost",), capabilities=("run",), inputs=("x",), outputs=("y",))
    assert any(d["code"] == "UNKNOWN_DEPENDENCY" for d in plan_system((orphan,))["diagnostics"])
    cycle = (ModuleSpec("alpha", "Alpha", "tool", dependencies=("beta",), capabilities=("a",), inputs=("i",), outputs=("o",)),
             ModuleSpec("beta", "Beta", "tool", dependencies=("alpha",), capabilities=("b",), inputs=("i",), outputs=("o",)))
    cyclic = plan_system(cycle)
    assert not cyclic["ok"] and any(d["code"] == "CYCLE" for d in cyclic["diagnostics"])
    dangling = plan_system(DEFAULT_REGISTRY, edges=[("content-pipeline", "nowhere")])
    assert any(d["code"] == "DANGLING_EDGE" for d in dangling["diagnostics"]) and plan_system(())["diagnostics"][0]["code"] == "EMPTY_REGISTRY"
def test_failure_skips_dependents_and_surfaces_handler_errors():
    broken = lambda payload, context: {"ok": False, "reason": "schema drift"}
    result = run_system("run", module_nodes={"data-pipeline": broken})
    steps = {step["module"]: step for step in result["trace"]}
    assert result["status"] == "error" and [steps[m]["status"] for m in ("data-pipeline", "monitoring-agent", "api-gateway", "research-agent")] == ["failed", "skipped", "skipped", "ok"]
    assert [d["code"] for d in result["diagnostics"]] == ["MODULE_FAILED", "DEPENDENCY_SKIPPED", "DEPENDENCY_SKIPPED"]
    def raises(payload, context):
        raise RuntimeError("boom")
    assert run_system("run", module_nodes={"content-pipeline": raises})["diagnostics"][0]["code"] == "HANDLER_ERROR"
    assert run_system("run", module_nodes={"not-a-module": broken})["diagnostics"][0]["code"] == "UNKNOWN_HANDLER"
def test_payload_variants_and_report_rendering():
    gateway = run_system("demo", {"path": "/api/users", "method": "POST"})
    outputs = {step["module"]: step["outputs"] for step in gateway["trace"]}
    assert outputs["api-gateway"]["status"] == 200 and outputs["api-gateway"]["body"]["route"] == "users"
    missing = run_system("demo", {"path": "/other"})
    assert {s["module"]: s["outputs"] for s in missing["trace"]}["api-gateway"]["status"] == 404
    report = render_report(run_system("demo"))
    assert report == render_report(run_system("demo")) and report.startswith("STATUS: ok")
    assert "MODULES (7): content-pipeline -> data-pipeline" in report and "TRACE:" in report
    assert render_report(run_system("validate", registry=())).startswith("STATUS: error")
```

## Examples

### Deterministic End-to-End Demo

```python
result = run_demo(verbose=False)
print(render_report(result))
print("validated modules:", len(run_system("validate")["modules"]))
```

### Custom Registry and Failure Injection

```python
custom = (
    ModuleSpec("ingest", "Ingest", "tool", capabilities=("read",), inputs=("raw",), outputs=("clean",)),
    ModuleSpec("publish", "Publish", "tool", dependencies=("ingest",), capabilities=("write",), inputs=("clean",), outputs=("status",)),
)
assert plan_system(custom)["modules"] == ["ingest", "publish"]
report = run_system("run", module_nodes={"knowledge-graph": lambda p, c: {"ok": False, "reason": "mismatch"}})
print(report["status"], report["reason"])
```

## Conformance

- [ ] Frontmatter preserves id `system`, version `2.0.0`, type `system`, author, license, runtime, tags, seven dependencies, capability `orchestrate`, and permissions.
- [ ] The module is at least 420 lines with every required section in standard order.
- [ ] Registry metadata covers all seven modules with capabilities, inputs, outputs, and permissions.
- [ ] Duplicate ids, unknown dependencies, dangling edges, empty registries, and cycles yield documented diagnostics.
- [ ] Topological order, layers, validation-only modes, and deterministic reports match documented behavior.
- [ ] Unknown modes raise `InvalidModeError`; non-object payloads raise `InvalidPayloadError`.
- [ ] Demo execution runs all seven modules, records seven trace entries, and repeats identically.
- [ ] Handler failures skip dependents while independent branches finish and report diagnostics.
- [ ] All Python tests pass when code fences are executed in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Empty registry | Custom registry is empty | `EMPTY_REGISTRY` | Supply at least one `ModuleSpec` |
| Duplicate module | Two specs share an id | `DUPLICATE_MODULE` | Keep one spec per unique id |
| Invalid spec or id | Wrong type or malformed id | `INVALID_MODULE_SPEC`, `INVALID_MODULE_ID` | Use typed specs and lowercase-hyphenated ids |
| Unknown dependency | Dependency id is not registered | `UNKNOWN_DEPENDENCY` | Register the dependency or remove it |
| Dangling edge | Explicit edge points to unknown module | `DANGLING_EDGE` | Point edges at registered module ids |
| Dependency cycle | Modules depend on each other recursively | `CYCLE` | Extract shared logic to break the cycle |
| Missing metadata | Capabilities, inputs, or outputs empty | `MISSING_CAPABILITIES`, `MISSING_IO_METADATA` | Complete registry metadata |
| Invalid mode or payload | Bad mode or non-object payload | `InvalidModeError`, `InvalidPayloadError` | Pass a documented mode and object payload |
| Unknown handler | Override key is not a planned module | `UNKNOWN_HANDLER` | Use module ids from the plan |
| Handler exception | Handler raises during execution | `HANDLER_ERROR` | Fix handler or inspect trace reason |
| Handler contract break | Non-mapping result or missing `ok`/`outputs` | `INVALID_HANDLER_RESULT` | Return `{ok, outputs, notes}` |
| Module refusal | Handler returns `ok: false` | `MODULE_FAILED` | Inspect trace reason and retry inputs |
| Skipped dependent | Upstream dependency failed | `DEPENDENCY_SKIPPED` | Fix upstream failure before rerun |

## Quick Reference

| Task | Function or Constant |
|------|----------------------|
| Inspect default module ids and edges | `MODULES`, `EDGES` |
| Validate registry metadata | `validate_registry(specs)` |
| Build dependency plan | `plan_system(registry=None, edges=None)` |
| Validate, plan, and execute | `run_system(mode, payload, ...)` |
| Render report and run demo | `render_report(result)`, `run_demo(verbose=True)` |

| Mode | Executes handlers | Returns trace | Purpose |
|------|-------------------|---------------|---------|
| `validate` / `plan` | no | no | Validate metadata, topology, layers, permissions |
| `demo` / `run` | yes | yes | Execute offline with defaults or custom overrides |

## Related Modules

- [Research Agent System](modules/agent.mam) plans, researches, and writes reports over the shared corpus.
- [API Gateway with Rate Limiting](modules/api-gateway.mam) routes requests after monitoring checks.
- [ETL Data Pipeline](modules/data-pipeline.mam) transforms and validates extracted records.
- [Knowledge Graph Builder](modules/knowledge-graph.mam) builds entities and relationships from text.
- [System Monitoring Agent](modules/monitoring-agent.mam) evaluates metrics and emits alerts.
- [Multi-Agent Debate System](modules/multi-agent-debate.mam) produces a balanced verdict from evidence.
- [Content Pipeline Workflow](modules/workflow.mam) normalizes and classifies raw text.
- [Advanced Project Manifest](mam.toml) declares the multi-file project entry point.

## References

- [MAM Specification v2.0.0](../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../plan-doc/full-mam.md)
- [System Grammar](../../../spec/grammar/system-grammar.bnf)
- [Agent Grammar](../../../spec/grammar/agent-grammar.bnf)
- [Advanced Project README](README.md)
- [CLI validation command](../../../cli/src/commands/validate.ts)
