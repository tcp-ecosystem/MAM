---
# MAM Metadata
id: examples-agent
name: Agent System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the five concrete support agents into one deterministic system: a
  support triage agent, tier 1 resolver, tier 2 investigator, on-call incident
  commander, and quality reviewer. Provides dependency graph validation,
  routing, handoff planning, an execution trace, and structured QA reports.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - agent
  - orchestration

dependencies:
  - name: example-agent
    version: ">=2.0.0"
  - name: example-tier1-agent
    version: ">=2.0.0"
  - name: example-tier2-agent
    version: ">=2.0.0"
  - name: example-oncall-agent
    version: ">=2.0.0"
  - name: example-qa-agent
    version: ">=2.0.0"

capabilities:
  - classify
  - assess_urgency
  - plan
  - orchestrate

permissions:
  filesystem:
    - read
---

# Agent System

## Purpose

The Agent System is the composition root for the `agent` example folder. It wires five concrete
agents into a single deterministic support pipeline: Support Triage Agent classifies an inbound
ticket, then routes it to Tier 1 Resolution, Tier 2 Technical Investigation, or On-Call Incident
Command depending on category and severity. Every specialist hands its outcome to the Quality
Review Agent, which audits the decision before the system returns a final report.

The system never performs hidden reasoning. It validates the declared dependency and handoff graph,
applies an explicit routing contract, records a step-by-step execution trace, and returns a
structured object whose fields can be asserted in tests or rendered for documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `demo`, `validate`, or `route`; defaults to `demo` |
| payload | object | No | Ticket object, or wrapper with a `ticket` key, for demo mode |
| decision | object | No | Precomputed triage decision for route mode |
| include_trace | boolean | No | Include the step-by-step trace in the result; defaults to true |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when the composition and request are valid, else `error` |
| mode | string | The requested execution mode |
| modules | list | Ordered module ids that compose the system |
| order | list | Deterministic topological execution order |
| capabilities | list | Sorted union of agent capabilities plus `orchestrate` |
| edges | list | Directed handoff pairs between composed agents |
| dependencies | object | Declared dependency ids for each composed agent |
| decision | object | Triage decision for the ticket when available |
| specialist | string | Specialist agent selected for the route |
| qa_review | object | Quality Review Agent's verdict and checks |
| trace | list | Ordered execution steps for the request |
| diagnostics | list | Structured error and warning records |
| errors | list | Formatted error strings, empty on success |
| warnings | list | Formatted warning strings, empty on success |
| ticket | object | Normalized ticket used in demo mode |

## Modules

| Module ID | Name | Role | Primary Output |
|-----------|------|------|----------------|
| `example-agent` | Support Triage Agent | Support Triage | Category, severity, queue, SLA |
| `example-tier1-agent` | Tier 1 Resolution Agent | Tier 1 Resolution | Resolution plan and reply |
| `example-tier2-agent` | Tier 2 Technical Investigator | Tier 2 Investigation | Hypotheses and evidence |
| `example-oncall-agent` | On-Call Incident Commander | Incident Commander | Incident declaration and timeline |
| `example-qa-agent` | Quality Review Agent | Quality Reviewer | Verdict, score, findings |

## Capabilities

### classify

Classify a ticket into exactly one of `billing`, `technical`, `account`, `feature-request`, or
`other`, using deterministic ordered keyword matching shared with the Support Triage Agent.

### assess_urgency

Assign `sev1` through `sev4` from the category baseline and critical or urgent signals in the
ticket text, never lowering a severity because a ticket is short.

### plan

Produce the full routing decision: category, severity, queue, escalation flag, SLA minutes,
confidence, reasons, and selected specialist agent.

### orchestrate

Validate the composition graph, execute the demo pipeline in dependency order, invoke QA review,
and return the structured system report with trace and diagnostics.

## Rules

- Every composed module id must be unique and declared in the system manifest.
- Dependency ids and handoff targets must refer to known modules, never to missing ids.
- The composition graph must be acyclic; cycles are reported before any request is processed.
- Triage always runs first; the specialist is chosen from severity, queue, escalation, and category.
- `sev1` and `sev2` tickets always escalate and route to the On-Call Incident Commander.
- A `sev3` ticket routes to Tier 2 Technical Investigation; a `sev4` ticket routes to Tier 1 Resolution.
- Every specialist outcome must be reviewed by the Quality Review Agent before completion.
- The system must never invent knowledge base articles or secret values.
- All behavior is deterministic: no network calls, random sampling, or wall-clock dependencies.
- Invalid mode, composition, or ticket input produces structured diagnostics, not silent failure.

## Workflow

```mermaid
flowchart TD
    Ticket[Inbound Ticket] --> Triage[Support Triage Agent]
    Triage -->|sev1 or sev2| OnCall[On-Call Incident Commander]
    Triage -->|sev3 or technical| Tier2[Tier 2 Technical Investigator]
    Triage -->|sev4 routine| Tier1[Tier 1 Resolution Agent]
    OnCall --> QA[Quality Review Agent]
    Tier2 --> QA
    Tier1 --> QA
    QA --> Report[Final System Report]
```

## Python

```python
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping, Optional, Sequence

CATEGORY_KEYWORDS = {
    "billing": ("invoice", "charge", "charged", "refund", "payment", "subscription"),
    "technical": ("error", "crash", "500", "timeout", "bug", "broken", "stack trace",
                  "outage", "down", "slow", "latency"),
    "account": ("login", "password", "mfa", "2fa", "sso", "locked out", "access"),
    "feature-request": ("feature request", "please add", "would be nice", "roadmap"),
}

BASE_SEVERITY = {
    "billing": "sev3",
    "technical": "sev3",
    "account": "sev3",
    "feature-request": "sev4",
    "other": "sev4",
}

SEVERITY_ORDER = ("sev1", "sev2", "sev3", "sev4")
CRITICAL_SIGNALS = ("outage", "data loss", "data lost", "breach")
URGENT_SIGNALS = ("cannot access", "blocked", "urgent", "asap", "production down")
QUEUE_BY_SEVERITY = {"sev1": "oncall", "sev2": "oncall", "sev3": "tier2", "sev4": "tier1"}
SLA_MINUTES = {"sev1": 15, "sev2": 60, "sev3": 480, "sev4": 4320}
ESCALATING_SEVERITIES = ("sev1", "sev2")
DEFAULT_TICKET = {
    "id": "T-1000",
    "subject": "Production down after outage",
    "body": "The service is down and the team is blocked; this is urgent and production down.",
}


class SystemError(ValueError):
    """Raised when a system request violates the input contract."""


@dataclass(frozen=True)
class AgentSpec:
    """Static description of one composed agent module."""

    id: str
    name: str
    role: str
    capabilities: tuple[str, ...]
    consumes: tuple[str, ...]
    produces: tuple[str, ...]
    depends_on: tuple[str, ...] = ()
    handoffs: tuple[str, ...] = ()


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""

    severity: str
    code: str
    message: str
    source: str = "examples-agent"

    def format(self) -> str:
        """Render a stable single-line diagnostic string."""
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable representation."""
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


AGENTS = (
    AgentSpec(
        id="example-agent",
        name="Support Triage Agent",
        role="Support Triage",
        capabilities=("classify", "assess_urgency", "plan", "explain"),
        consumes=("ticket",),
        produces=("category", "severity", "queue", "escalate", "sla_minutes"),
        depends_on=(),
        handoffs=("example-tier1-agent", "example-tier2-agent", "example-oncall-agent"),
    ),
    AgentSpec(
        id="example-tier1-agent",
        name="Tier 1 Resolution Agent",
        role="Tier 1 Resolution",
        capabilities=("resolve", "draft_reply", "verify_resolution"),
        consumes=("ticket", "decision"),
        produces=("resolution", "actions", "reply", "stop_reason"),
        depends_on=("example-agent",),
        handoffs=("example-qa-agent",),
    ),
    AgentSpec(
        id="example-tier2-agent",
        name="Tier 2 Technical Investigator",
        role="Tier 2 Investigation",
        capabilities=("investigate", "collect_evidence", "propose_fix"),
        consumes=("ticket", "decision"),
        produces=("hypotheses", "evidence", "fix_plan", "stop_reason"),
        depends_on=("example-agent",),
        handoffs=("example-qa-agent",),
    ),
    AgentSpec(
        id="example-oncall-agent",
        name="On-Call Incident Commander",
        role="Incident Commander",
        capabilities=("declare_incident", "contain", "coordinate", "close_incident"),
        consumes=("ticket", "decision"),
        produces=("incident", "runbook", "timeline", "comms_plan", "stop_reason"),
        depends_on=("example-agent",),
        handoffs=("example-qa-agent",),
    ),
    AgentSpec(
        id="example-qa-agent",
        name="Quality Review Agent",
        role="Quality Reviewer",
        capabilities=("review", "score_decision", "flag_regression", "report"),
        consumes=("ticket", "decision", "outcome"),
        produces=("verdict", "score", "findings", "recommendations"),
        depends_on=(
            "example-agent",
            "example-tier1-agent",
            "example-tier2-agent",
            "example-oncall-agent",
        ),
        handoffs=(),
    ),
)

MODULES = tuple(agent.id for agent in AGENTS)
EDGES = (
    ("example-agent", "example-tier1-agent"),
    ("example-agent", "example-tier2-agent"),
    ("example-agent", "example-oncall-agent"),
    ("example-tier1-agent", "example-qa-agent"),
    ("example-tier2-agent", "example-qa-agent"),
    ("example-oncall-agent", "example-qa-agent"),
)
CAPABILITIES = tuple(sorted({cap for agent in AGENTS for cap in agent.capabilities} | {"orchestrate"}))


@dataclass(frozen=True)
class CompositionReport:
    """Validated system composition."""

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
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def _sorted_unique(values: Iterable[str]) -> tuple[str, ...]:
    return tuple(sorted(set(values)))


def validate_registry(agents: Sequence[AgentSpec] = AGENTS) -> list[Diagnostic]:
    """Validate agent ids, capabilities, dependencies, and handoff targets."""
    diagnostics: list[Diagnostic] = []
    seen: set[str] = set()
    for agent in agents:
        if not agent.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_AGENT_ID", "agent id must be non-empty"))
            continue
        if agent.id in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_AGENT_ID",
                                           f"agent id {agent.id!r} is declared more than once", agent.id))
        seen.add(agent.id)
    known = {agent.id for agent in agents}
    for agent in agents:
        if not agent.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"agent {agent.id!r} must declare capabilities", agent.id))
        if len(set(agent.capabilities)) != len(agent.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_CAPABILITY",
                                           f"agent {agent.id!r} repeats a capability", agent.id))
        for dependency in agent.depends_on:
            if dependency == agent.id:
                diagnostics.append(Diagnostic("error", "SELF_DEPENDENCY",
                                               f"agent {agent.id!r} cannot depend on itself", agent.id))
            elif dependency not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_DEPENDENCY",
                                               f"agent {agent.id!r} depends on unknown {dependency!r}", agent.id))
        for target in agent.handoffs:
            if target == agent.id:
                diagnostics.append(Diagnostic("error", "SELF_HANDOFF",
                                               f"agent {agent.id!r} cannot hand off to itself", agent.id))
            elif target not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_HANDOFF",
                                               f"agent {agent.id!r} hands off to unknown {target!r}", agent.id))
    return diagnostics


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> Optional[tuple[str, ...]]:
    """Return one deterministic cycle path if the graph is cyclic."""
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> Optional[tuple[str, ...]]:
        if node in visiting:
            index = stack.index(node)
            return tuple(stack[index:] + [node])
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


def _dependency_adjacency(agents: Sequence[AgentSpec]) -> dict[str, set[str]]:
    known = {agent.id for agent in agents}
    adjacency: dict[str, set[str]] = {agent.id: set() for agent in agents}
    for agent in agents:
        for dependency in agent.depends_on:
            if dependency in known and dependency != agent.id:
                adjacency.setdefault(dependency, set()).add(agent.id)
    return adjacency


def _flow_adjacency(agents: Sequence[AgentSpec]) -> dict[str, set[str]]:
    known = {agent.id for agent in agents}
    adjacency: dict[str, set[str]] = {agent.id: set() for agent in agents}
    for agent in agents:
        for target in agent.handoffs:
            if target in known and target != agent.id:
                adjacency.setdefault(agent.id, set()).add(target)
    return adjacency


def topological_order(agents: Sequence[AgentSpec] = AGENTS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order of agents and cycle diagnostics."""
    adjacency = _dependency_adjacency(agents)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] = indegree.get(target, 0) + 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft()
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "DEPENDENCY_CYCLE",
                                       f"dependency graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_AGENT",
                                           f"agent {node!r} could not be ordered because of a cycle"))
    return tuple(order), diagnostics


def validate_composition(agents: Sequence[AgentSpec] = AGENTS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the full composition graph and return a structured report."""
    diagnostics = validate_registry(agents)
    known = {agent.id for agent in agents}
    for source, target in edges:
        if source not in known:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                           f"edge source {source!r} is not a composed agent"))
        if target not in known:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                           f"edge target {target!r} is not a composed agent"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                           f"edge {source!r} cannot point to itself"))
    cycle = _find_cycle(_flow_adjacency(agents))
    if cycle is not None:
        diagnostics.append(Diagnostic("error", "FLOW_CYCLE",
                                       f"handoff graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_diagnostics = topological_order(agents)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({cap for agent in agents for cap in agent.capabilities} | {"orchestrate"}))
    dependencies = {agent.id: tuple(agent.depends_on) for agent in agents}
    return CompositionReport(
        status=status,
        modules=tuple(agent.id for agent in agents),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )
```

```python
def validate_ticket(ticket: Any) -> dict[str, str]:
    """Validate and normalize a ticket, raising SystemError when invalid."""
    if not isinstance(ticket, Mapping):
        raise SystemError("ticket must be an object")
    normalized: dict[str, str] = {}
    for field_name in ("id", "subject", "body"):
        value = ticket.get(field_name)
        if not isinstance(value, str) or not value.strip():
            raise SystemError(f"ticket.{field_name} must be a non-empty string")
        normalized[field_name] = value.strip()
    return normalized


def classify(ticket: Mapping[str, Any]) -> dict[str, Any]:
    """Classify a ticket using deterministic ordered keyword matching."""
    text = f"{ticket.get('subject', '')} {ticket.get('body', '')}".lower()
    best_category, best_hits, matched = "other", 0, []
    for category, keywords in CATEGORY_KEYWORDS.items():
        hits = [keyword for keyword in keywords if keyword in text]
        if len(hits) > best_hits:
            best_category, best_hits, matched = category, len(hits), hits
    return {
        "category": best_category,
        "hits": matched,
        "confidence": round(min(1.0, best_hits / len(CATEGORY_KEYWORDS)), 2),
    }


def assess_urgency(ticket: Mapping[str, Any], category: str) -> dict[str, Any]:
    """Score urgency from category baseline plus critical and urgent signals."""
    text = f"{ticket.get('subject', '')} {ticket.get('body', '')}".lower()
    critical = [signal for signal in CRITICAL_SIGNALS if signal in text]
    if critical:
        return {"severity": "sev1", "reasons": [f"critical signal: {critical[0]}"]}
    urgent = [signal for signal in URGENT_SIGNALS if signal in text]
    index = SEVERITY_ORDER.index(BASE_SEVERITY.get(category, "sev4"))
    if urgent:
        index = max(0, index - 1)
    reason = f"urgent signal: {urgent[0]}" if urgent else "category baseline"
    return {"severity": SEVERITY_ORDER[index], "reasons": [reason]}


def select_specialist(decision: Mapping[str, Any]) -> str:
    """Select the specialist agent from a triage decision."""
    severity = decision.get("severity")
    queue = decision.get("queue")
    escalate = bool(decision.get("escalate"))
    if severity in ESCALATING_SEVERITIES or escalate or queue == "oncall":
        return "example-oncall-agent"
    if queue == "tier2" or decision.get("category") == "technical":
        return "example-tier2-agent"
    return "example-tier1-agent"


def plan_route(ticket: Mapping[str, Any], knowledge_base: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Run triage and produce a complete route decision for one ticket."""
    normalized = validate_ticket(ticket)
    classification = classify(normalized)
    urgency = assess_urgency(normalized, classification["category"])
    severity = urgency["severity"]
    decision: dict[str, Any] = {
        "category": classification["category"],
        "severity": severity,
        "queue": QUEUE_BY_SEVERITY[severity],
        "escalate": severity in ESCALATING_SEVERITIES,
        "sla_minutes": SLA_MINUTES[severity],
        "confidence": classification["confidence"],
        "reasons": (
            ([f"matched {classification['category']} keywords: {', '.join(classification['hits'])}"]
             if classification["hits"] else ["no category keywords matched"])
            + urgency["reasons"]
        ),
    }
    decision["suggested_article"] = (knowledge_base or {}).get(classification["category"], "")
    decision["specialist"] = select_specialist(decision)
    decision["qa_required"] = True
    decision["stop_reason"] = "classified"
    decision["ticket_id"] = normalized["id"]
    return decision


def build_qa_review(ticket: Mapping[str, str], decision: Mapping[str, Any], specialist: str) -> dict[str, Any]:
    """Simulate the Quality Review Agent's deterministic audit of a route."""
    findings: list[str] = []
    score = 1.0
    if decision.get("specialist") != specialist:
        findings.append("selected specialist does not match decision.specialist")
        score -= 0.4
    if not decision.get("sla_minutes"):
        findings.append("missing SLA target")
        score -= 0.2
    if decision.get("severity") in ESCALATING_SEVERITIES and specialist != "example-oncall-agent":
        findings.append("escalating severity must route to on-call")
        score -= 0.4
    if not ticket.get("subject") or not ticket.get("body"):
        findings.append("ticket text incomplete")
        score -= 0.2
    score = round(max(0.0, score), 2)
    return {
        "agent": "example-qa-agent",
        "reviewed_agent": specialist,
        "score": score,
        "verdict": "accepted" if not findings else "needs_revision",
        "findings": findings,
        "checks": ["routing_matches_contract", "sla_present", "escalation_policy", "ticket_complete"],
    }


def inventory(agents: Sequence[AgentSpec] = AGENTS) -> dict[str, Any]:
    """Return a deterministic inventory of composed agents and capabilities."""
    capability_index: dict[str, list[str]] = {}
    for agent in agents:
        for capability in agent.capabilities:
            capability_index.setdefault(capability, []).append(agent.id)
    for owners in capability_index.values():
        owners.sort()
    return {
        "count": len(agents),
        "modules": [agent.id for agent in agents],
        "roles": {agent.id: agent.role for agent in agents},
        "capabilities": {key: value for key, value in sorted(capability_index.items())},
        "dependencies": {agent.id: list(agent.depends_on) for agent in agents},
        "handoffs": {agent.id: list(agent.handoffs) for agent in agents},
    }


def run_system(mode: str = "demo", payload: Optional[Mapping[str, Any]] = None,
               decision: Optional[Mapping[str, Any]] = None,
               include_trace: bool = True) -> dict[str, Any]:
    """Validate the composition and run the requested system mode."""
    if mode not in ("demo", "validate", "route"):
        raise SystemError(f"unknown mode: {mode}")
    if not isinstance(include_trace, bool):
        raise SystemError("include_trace must be a boolean")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status,
        "mode": mode,
        "modules": list(report.modules),
        "order": list(report.order),
        "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "errors": errors,
        "warnings": warnings,
        "diagnostics": [item.to_dict() for item in report.diagnostics],
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode == "validate":
        result["inventory"] = inventory()
        return result
    if mode == "route":
        if decision is None:
            result["status"] = "error"
            result["reason"] = "route mode requires a decision object"
            result["errors"] = result["errors"] + ["route mode requires a decision object"]
            return result
        specialist = select_specialist(decision)
        result["decision"] = dict(decision)
        result["specialist"] = specialist
        result["trace"] = [
            {"step": 1, "agent": "example-agent", "action": "triage", "output": dict(decision)},
            {"step": 2, "agent": specialist, "action": "handoff", "queue": decision.get("queue")},
        ] if include_trace else []
        return result
    raw_ticket: Any = DEFAULT_TICKET
    if isinstance(payload, Mapping):
        raw_ticket = payload.get("ticket", payload)
    try:
        ticket = validate_ticket(raw_ticket)
    except SystemError as exc:
        result["status"] = "error"
        result["reason"] = "invalid ticket"
        result["errors"] = result["errors"] + [f"INVALID_TICKET: {exc}"]
        return result
    route = plan_route(ticket)
    specialist = route["specialist"]
    qa_review = build_qa_review(ticket, route, specialist)
    trace = [
        {"step": 1, "agent": "example-agent", "action": "triage",
         "output": {"category": route["category"], "severity": route["severity"], "queue": route["queue"]}},
        {"step": 2, "agent": specialist, "action": "resolve_or_investigate",
         "input": {"ticket_id": ticket["id"], "queue": route["queue"], "severity": route["severity"]}},
        {"step": 3, "agent": "example-qa-agent", "action": "review",
         "output": {"verdict": qa_review["verdict"], "score": qa_review["score"]}},
    ]
    result.update({
        "ticket": ticket,
        "decision": route,
        "specialist": specialist,
        "qa_review": qa_review,
        "trace": trace if include_trace else [],
        "stop_reason": "reviewed" if qa_review["verdict"] == "accepted" else "qa_rejected",
    })
    if qa_review["verdict"] != "accepted":
        result["status"] = "error"
        result["reason"] = "qa review rejected the route"
        result["errors"] = result["errors"] + ["QA_REJECTED: route failed quality review"]
    return result
```

## Tests

### Input

```yaml
mode: demo
ticket:
  id: T-1042
  subject: "Charged twice for September"
  body: "I was charged twice for the same invoice and need a refund."
```

### Expected

```yaml
status: ok
specialist: example-tier2-agent
qa_verdict: accepted
module_count: 5
```

```python
def test_system_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert "orchestrate" in report.capabilities
    assert "classify" in report.capabilities and "review" in report.capabilities
    assert report.order[-1] == "example-qa-agent"
    assert report.order[0] == "example-agent"
    assert len(report.order) == 5
    assert dict(report.dependencies)["example-qa-agent"] == (
        "example-agent", "example-tier1-agent", "example-tier2-agent", "example-oncall-agent"
    )


def test_system_detects_duplicate_and_unknown_agent():
    duplicate = AGENTS + (AGENTS[0],)
    codes = {d.code for d in validate_registry(duplicate)}
    assert "DUPLICATE_AGENT_ID" in codes
    broken = (AgentSpec(
        id="broken", name="Broken", role="Broken", capabilities=("x",),
        consumes=("ticket",), produces=("y",), depends_on=("missing-agent",),
        handoffs=("also-missing",),
    ),)
    codes = {d.code for d in validate_registry(broken)}
    assert {"UNKNOWN_DEPENDENCY", "UNKNOWN_HANDOFF"} <= codes


def test_system_detects_cycle_and_dangling_edges():
    a = AgentSpec("a", "A", "r", ("c1",), ("i",), ("o",), depends_on=("b",))
    b = AgentSpec("b", "B", "r", ("c2",), ("i",), ("o",), depends_on=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(d.code == "DEPENDENCY_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    codes = {d.code for d in report.diagnostics}
    assert not report.ok
    assert "DANGLING_EDGE_TARGET" in codes and "DEPENDENCY_CYCLE" in codes


def test_system_triage_routing_matrix():
    billing = {"id": "T-1", "subject": "Refund request", "body": "Please refund the duplicate invoice charge."}
    result = run_system("demo", {"ticket": billing})
    assert result["status"] == "ok"
    assert result["specialist"] == "example-tier2-agent"
    assert result["decision"]["category"] == "billing"
    assert result["decision"]["severity"] == "sev3"
    assert result["decision"]["queue"] == "tier2"
    assert result["qa_review"]["verdict"] == "accepted"
    assert [step["agent"] for step in result["trace"]] == [
        "example-agent", "example-tier2-agent", "example-qa-agent"
    ]
    feature = {"id": "T-9", "subject": "Feature request", "body": "Please add dark mode to the roadmap."}
    assert run_system("demo", {"ticket": feature})["specialist"] == "example-tier1-agent"
    technical = {"id": "T-2", "subject": "API error 500", "body": "Requests crash with a stack trace and timeout."}
    assert run_system("demo", {"ticket": technical})["specialist"] == "example-tier2-agent"
    outage = {"id": "T-3", "subject": "Outage", "body": "Production down with data loss; urgent."}
    emergency = run_system("demo", {"ticket": outage})
    assert emergency["decision"]["severity"] == "sev1"
    assert emergency["specialist"] == "example-oncall-agent"
    assert emergency["decision"]["escalate"] is True
    assert emergency["decision"]["sla_minutes"] == 15


def test_system_modes_and_errors():
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["inventory"]["count"] == 5
    decision = {"category": "technical", "severity": "sev2", "queue": "oncall", "escalate": True}
    routed = run_system("route", decision=decision)
    assert routed["specialist"] == "example-oncall-agent"
    assert run_system("route")["status"] == "error"
    bad = run_system("demo", {"ticket": {"id": "", "subject": "x", "body": "y"}})
    assert bad["status"] == "error" and "INVALID_TICKET" in bad["errors"][0]
    demo = run_system("demo", include_trace=False)
    assert demo["status"] == "ok" and demo["trace"] == []
    assert run_system("demo") == run_system("demo")
```

## Examples

```python
report = run_system("demo", {"ticket": {"id": "T-2001", "subject": "Login failure",
                                        "body": "I am locked out after the MFA reset and cannot access the portal."}})
print(report["status"], report["specialist"], report["qa_review"]["verdict"])
print(report["decision"]["category"], report["decision"]["severity"], report["decision"]["queue"])
```

## Conformance

- The system composes exactly five agents and declares every dependency in frontmatter.
- Duplicate ids, unknown dependencies, unknown handoffs, dangling edges, and cycles are diagnosed.
- Topological ordering is deterministic and places Triage first and Quality Review last.
- Every routing path selects the specialist required by the severity and category matrix.
- Every completed demo run includes a structured QA review and trace.
- Invalid modes, decisions, tickets, and payloads return errors instead of raising unexpectedly.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate agent id | `DUPLICATE_AGENT_ID` | Remove or rename the duplicate specification |
| Unknown dependency or handoff | `UNKNOWN_DEPENDENCY` / `UNKNOWN_HANDOFF` | Add the missing agent or fix the id |
| Dependency or handoff cycle | `DEPENDENCY_CYCLE` / `FLOW_CYCLE` | Remove the back edge that closes the cycle |
| Edge to missing module | `DANGLING_EDGE_TARGET` | Point the edge at a declared agent id |
| Unsupported mode | `SystemError` | Use `demo`, `validate`, or `route` |
| Invalid ticket | `INVALID_TICKET` | Provide non-empty `id`, `subject`, and `body` strings |
| Route mode without decision | Structured error result | Pass a `decision` mapping to `run_system` |

## Quick Reference

- `MODULES`: the five composed agent ids in declaration order.
- `CAPABILITIES`: sorted union of agent capabilities plus `orchestrate`.
- `EDGES`: the directed triage, specialist, and QA handoff pairs.
- `validate_composition()`: graph and registry validation report.
- `topological_order()`: deterministic dependency order with cycle diagnostics.
- `plan_route(ticket)`: deterministic triage decision and specialist selection.
- `run_system(mode, payload, decision, include_trace)`: execute the system.
- `inventory()`: module, role, capability, dependency, and handoff summary.

## Related Modules

- [Support Triage Agent](./modules/agent.mam)
- [Tier 1 Resolution Agent](./modules/tier1-agent.mam)
- [Tier 2 Technical Investigator](./modules/tier2-agent.mam)
- [On-Call Incident Commander](./modules/oncall-agent.mam)
- [Quality Review Agent](./modules/qa-agent.mam)

## References

- [Agent example README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
