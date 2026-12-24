---
# MAM Metadata
id: research-agent
name: Research Agent System
version: 2.0.0
type: system

author: MAM Team

description: >
  A coordinated multi agent system where a Planner delegates research tasks to
  a Researcher agent, which produces structured findings that a Writer agent
  compiles into a final report.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - agent
  - multi-agent
  - research
  - advanced

dependencies:
  - name: multi-agent-debate
    version: ">=1.0.0"

capabilities:
  - plan
  - research
  - write

permissions:
  filesystem:
    - read
  network:
    - internet
  python:
    - sandbox
---

# Research Agent System

## Purpose

Coordinate three deterministic agents over a shared memory and read-only
policy. The Planner decomposes a topic into focused sub-questions, the
Researcher gathers cited evidence from an in-memory corpus, and the Writer
compiles a structured report. The implementation is offline, reproducible, and
free of network or filesystem side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| topic | string | Yes | Research topic to investigate, 1-160 characters |
| depth | int | No | Number of sub-questions, from 1 to 8; defaults to 3 |
| corpus | list | No | Optional list of in-memory documents used by the Search tool |
| findings | list | No | Optional pre-collected findings passed directly to `write` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| topic | string | Normalized research topic |
| depth | int | Validated plan depth |
| plan | object | Planner output with prioritized sub-questions |
| sub_questions | list | Ordered question strings |
| findings | list | Structured findings with evidence, sources, and confidence |
| sources | list | Sorted cited source identifiers |
| report | string | Final Markdown report with citations and references |
| sections | list | Per-question report metadata |
| word_count | int | Deterministic whitespace word count of the report |
| memory | object | Shared memory snapshot with entry and namespace counts |
| policy | object | Policy allow list, deny list, and authorization check count |

## Capabilities

### plan

Decompose a research topic into focused sub-questions. Depth controls how many
templates from the deterministic PlannerTool table are used; invalid topics or
depths raise `ResearchError`.

### research

Run the full Planner, Researcher, and Writer pipeline. Each sub-question is
researched against the in-memory corpus, recorded in shared memory, and
compiled into a cited Markdown report.

### write

Compile structured findings into a final report. Findings may be `Finding`
objects or equivalent mappings; an empty or malformed list raises
`ResearchError`.

## Rules

- Topics MUST be non-empty strings of at most 160 characters after whitespace normalization.
- Depth MUST be an integer from 1 to 8; booleans, strings, and floats are rejected.
- Every finding MUST preserve citations for each piece of evidence.
- The system MUST remain offline and deterministic; repeated runs produce identical results.
- Policy denial MUST raise `PolicyViolation`; default-deny applies to unknown operations.
- Shell execution, filesystem writes, internal network access, and secret reads are denied.
- Planner, Researcher, and Writer MUST share one `ResearchMemory` instance per run.
- A topic with no corpus matches MUST report zero confidence and an explicit gap, never invented evidence.
- Tool misuse MUST raise `ToolError`; invalid inputs and workflow misuse raise `ResearchError`.

## System Definition

module ResearchSystem
type:
    system
agents:
    - Planner
    - Researcher
    - Writer
edges:
    Planner -> Researcher
    Researcher -> Writer
memory:
    shared: ResearchMemory
policy:
    ReadOnlyPolicy

## Agent: Planner

module Planner
type:
    agent
role:
    Planning
goal:
    Decompose a research topic into focused sub-questions and assign them to the Researcher with deterministic priorities
memory:
    shared
tools:
    - PlannerTool
handoff:
    - Researcher

## Agent: Researcher

module Researcher
type:
    agent
role:
    Research
goal:
    Gather information for each sub-question from available sources and return structured findings with citations and confidence scores
memory:
    shared
tools:
    - Python
    - Search
handoff:
    - Writer

## Agent: Writer

module Writer
type:
    agent
role:
    Writing
goal:
    Synthesize all findings into a coherent, well-structured, fully cited report without adding unsupported claims
memory:
    shared
tools:
    - Python

## Tool: Search

module SearchTool
type:
    tool
provider:
    search-api
permissions:
    network: internet
capabilities:
    - search
    - summarize

## Tool: PlannerTool

module PlannerTool
type:
    tool
provider:
    planner
capabilities:
    - plan
    - prioritize

## Tool: Python

module PythonRuntime
type:
    tool
provider:
    python
permissions:
    python: sandbox
capabilities:
    - execute
    - analyze

## Memory: ResearchMemory

module ResearchMemory
type:
    memory
format:
    vector
backend:
    sqlite
scope:
    workspace
ttl:
    12h

## Policy: ReadOnlyPolicy

module ReadOnlyPolicy
type:
    policy
allow:
    - search
    - summarize
    - plan
    - prioritize
    - python
    - analyze
    - write
    - memory.read
    - memory.write
deny:
    - shell.execute
    - shell.rm
    - filesystem.write
    - network.internal
    - network.post
    - secret.read
permissions:
    filesystem: read
    network: internet
    python: sandbox

## Workflow

```mermaid
flowchart TD
    Topic[Research Topic] --> Planner
    Planner --> Plan[Sub-questions and Keywords]
    Plan --> Researcher
    Researcher --> Search[SearchTool and Corpus]
    Search --> Findings[Cited Findings]
    Findings --> Memory[ResearchMemory]
    Findings --> Writer
    Writer --> Report[Final Report and References]
    Policy[ReadOnlyPolicy] -. authorizes .-> Search
    Policy -. authorizes .-> Researcher
```

## Python

### Tools, Memory, and Policy

```python
"""Deterministic offline research-agent system (standard library only)."""
from __future__ import annotations
from dataclasses import dataclass
from typing import Any, Iterable, Mapping, Sequence
import re
CORPUS: tuple[dict[str, Any], ...] = (
    {"id": "S1", "title": "Machine Agent Modules Overview", "tags": ("mam", "modules", "agents", "contracts"), "text": "Machine Agent Modules describe agents, tools, and workflows in Markdown so teams can validate and execute them deterministically."},
    {"id": "S2", "title": "Multi-Agent Coordination", "tags": ("multi-agent", "planning", "research", "handoff"), "text": "A planner decomposes a goal into sub-questions, researchers gather evidence, and a writer compiles cited findings while shared memory preserves context."},
    {"id": "S3", "title": "Deterministic Retrieval", "tags": ("search", "retrieval", "ranking", "research"), "text": "Deterministic search ranks documents by token overlap, weights titles and tags, and returns stable citations for every extracted finding."},
    {"id": "S4", "title": "Safety Policies for Agents", "tags": ("policy", "security", "permissions", "sandbox"), "text": "Read-only policies deny shell execution, filesystem writes, and internal network access while allowing search and sandboxed analysis."},
    {"id": "S5", "title": "Observability and Evaluation", "tags": ("monitoring", "metrics", "evaluation", "research"), "text": "Teams evaluate research agents with fixed corpora, deterministic plans, citation coverage, confidence scores, and reproducible reports."},
    {"id": "S6", "title": "Workflow Orchestration", "tags": ("workflow", "pipeline", "orchestration", "modules"), "text": "Workflow modules compose parallel enrichment and merge stages with explicit dependencies and structured outputs for auditing."},
)
TOKEN_RE = re.compile(r"[a-z0-9]+")
STOP_WORDS = frozenset({"the", "and", "for", "with", "that", "this", "from", "are", "was", "how", "what", "why", "into", "its", "their", "about", "does", "can"})
class ResearchError(ValueError):
    """Base error for invalid research inputs or workflow state."""
class PolicyViolation(ResearchError): pass
class ToolError(ResearchError): pass
def tokenize(text: str) -> list[str]:
    """Split text into lowercase terms, dropping short tokens and stop words."""
    return [token for token in TOKEN_RE.findall(str(text).lower()) if len(token) > 1 and token not in STOP_WORDS]
def _validate_topic(topic: Any) -> str:
    if not isinstance(topic, str) or not topic.strip(): raise ResearchError("topic must be a non-empty string")
    cleaned = " ".join(topic.split())
    if len(cleaned) > 160: raise ResearchError("topic must be at most 160 characters")
    return cleaned
def _validate_depth(depth: Any) -> int:
    if isinstance(depth, bool) or not isinstance(depth, int) or not 1 <= depth <= 8: raise ResearchError("depth must be an integer between 1 and 8")
    return depth
@dataclass(frozen=True)
class Finding:
    """One cited finding produced for a planned sub-question."""
    question_id: str
    question: str
    claim: str
    evidence: tuple[dict[str, Any], ...]
    confidence: float
    sources: tuple[str, ...]
    def as_dict(self) -> dict[str, Any]:
        return {"question_id": self.question_id, "question": self.question, "claim": self.claim, "evidence": [dict(item) for item in self.evidence], "confidence": self.confidence, "sources": list(self.sources)}
class SearchTool:
    """Deterministic in-memory search with weighted title, tag, and body scoring."""
    def __init__(self, corpus: Sequence[Mapping[str, Any]] | None = None, policy: "ReadOnlyPolicy | None" = None) -> None:
        self._corpus = tuple(dict(item) for item in (CORPUS if corpus is None else corpus))
        self.policy = policy
        self.calls = 0
    def search(self, query: str, limit: int = 3) -> list[dict[str, Any]]:
        if self.policy is not None: self.policy.authorize("search")
        if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 5: raise ToolError("limit must be an integer between 1 and 5")
        if not isinstance(query, str) or not query.strip(): raise ResearchError("query must be a non-empty string")
        terms = tokenize(query)
        if not terms: return []
        scored: list[tuple[float, str, dict[str, Any]]] = []
        for doc in self._corpus:
            title, tags = set(tokenize(str(doc.get("title", "")))), set(tokenize(" ".join(str(tag) for tag in doc.get("tags", ()))))
            body = tokenize(str(doc.get("text", "")))
            score = sum((3.0 if term in title else 0.0) + (2.0 if term in tags else 0.0) + min(body.count(term), 3) * 0.5 for term in set(terms))
            if score > 0: scored.append((-score, str(doc.get("id", "")), doc))
        scored.sort(key=lambda item: (item[0], item[1]))
        self.calls += 1
        return [{"id": str(doc["id"]), "title": str(doc.get("title", "")), "tags": list(doc.get("tags", ())), "text": str(doc.get("text", "")), "score": round(-negative, 2)} for negative, _, doc in scored[:limit]]
    def summarize(self, text: str, max_sentences: int = 2) -> str:
        """Return the first sentences of text as a deterministic extractive summary."""
        if self.policy is not None: self.policy.authorize("summarize")
        if not isinstance(text, str) or not text.strip(): raise ToolError("text must be a non-empty string")
        if isinstance(max_sentences, bool) or not isinstance(max_sentences, int) or not 1 <= max_sentences <= 5: raise ToolError("max_sentences must be an integer between 1 and 5")
        sentences = [" ".join(part.split()) for part in re.split(r"(?<=[.!?])\s+", text.strip()) if part.strip()]
        return " ".join(sentences[:max_sentences])
class PlannerTool:
    """Deterministic question templates and keyword prioritization."""
    TEMPLATES = ("What is {topic} and why does it matter?", "How does {topic} work in practice?", "What are the risks and limitations of {topic}?", "What evidence supports {topic}?", "How should teams evaluate {topic}?", "What are current trends in {topic}?", "Which metrics measure success for {topic}?", "What are common mistakes with {topic}?")
    def __init__(self, policy: "ReadOnlyPolicy | None" = None) -> None:
        self.policy = policy
    def plan(self, topic: str, depth: int = 3) -> list[str]:
        if self.policy is not None: self.policy.authorize("plan")
        topic, depth = _validate_topic(topic), _validate_depth(depth)
        return [self.TEMPLATES[index].format(topic=topic) for index in range(depth)]
    def prioritize(self, questions: Sequence[str], keywords: Sequence[str]) -> list[str]:
        if self.policy is not None: self.policy.authorize("prioritize")
        keyword_set = set(keywords)
        ranked = [(-sum(1 for token in tokenize(question) if token in keyword_set), index, question) for index, question in enumerate(questions)]
        ranked.sort(key=lambda item: (item[0], item[1]))
        return [question for _, _, question in ranked]
class PythonRuntime:
    """Read-only text analysis standing in for a sandboxed Python runtime."""
    def __init__(self, policy: "ReadOnlyPolicy | None" = None) -> None:
        self.policy = policy
        self.calls = 0
    def analyze(self, text: str) -> dict[str, Any]:
        if self.policy is not None: self.policy.authorize("analyze")
        if not isinstance(text, str): raise ToolError("text must be a string")
        words = tokenize(text)
        sentences = [part for part in re.split(r"[.!?]+", text) if part.strip()]
        self.calls += 1
        top_terms = [{"term": term, "count": words.count(term)} for term in sorted(set(words), key=lambda item: (-words.count(item), item))[:5]]
        return {"words": len(words), "sentences": len(sentences), "unique_terms": len(set(words)), "top_terms": top_terms}
    def execute(self, operation: str, payload: Any) -> Any:
        if self.policy is not None: self.policy.authorize("python")
        if operation == "analyze": return self.analyze(str(payload or ""))
        if operation == "count_terms": return len(tokenize(str(payload or "")))
        raise ToolError(f"unsupported operation: {operation!r}")
class ResearchMemory:
    """Shared in-memory record store with deterministic snapshots."""
    def __init__(self, policy: "ReadOnlyPolicy | None" = None) -> None:
        self.policy = policy
        self._store: dict[str, list[dict[str, Any]]] = {}
        self._sequence = 0
    def append(self, namespace: str, record: Any) -> int:
        if self.policy is not None: self.policy.authorize("memory.write")
        if not isinstance(namespace, str) or not namespace.strip(): raise ResearchError("namespace must be a non-empty string")
        self._sequence += 1
        self._store.setdefault(namespace, []).append({"sequence": self._sequence, "record": record})
        return self._sequence
    def get(self, namespace: str) -> list[Any]:
        if self.policy is not None: self.policy.authorize("memory.read")
        return [entry["record"] for entry in self._store.get(str(namespace), [])]
    def snapshot(self) -> dict[str, Any]:
        if self.policy is not None: self.policy.authorize("memory.read")
        return {"entries": sum(len(entries) for entries in self._store.values()), "namespaces": {name: len(self._store[name]) for name in sorted(self._store)}}
    def clear(self) -> None:
        if self.policy is not None: self.policy.authorize("memory.write")
        self._store.clear()
        self._sequence = 0
class ReadOnlyPolicy:
    """Default-deny policy with an explicit read-only allow list."""
    ALLOW = frozenset({"search", "summarize", "plan", "prioritize", "python", "analyze", "write", "memory.read", "memory.write"})
    DENY = frozenset({"shell.execute", "shell.rm", "filesystem.write", "network.internal", "network.post", "secret.read"})
    def __init__(self, allow: Iterable[str] | None = None, deny: Iterable[str] | None = None) -> None:
        self.allow = set(self.ALLOW if allow is None else allow)
        self.deny = set(self.DENY if deny is None else deny)
        self.checks: list[dict[str, str]] = []
    def authorize(self, operation: str) -> None:
        if not isinstance(operation, str) or not operation.strip(): raise PolicyViolation("operation must be a non-empty string")
        decision = "deny" if operation in self.deny or operation not in self.allow else "allow"
        self.checks.append({"operation": operation, "decision": decision})
        if decision == "deny": raise PolicyViolation(f"operation denied by policy: {operation}")
    def allows(self, operation: str) -> bool:
        return operation in self.allow and operation not in self.deny
    def as_dict(self) -> dict[str, Any]:
        return {"allow": sorted(self.allow), "deny": sorted(self.deny), "checks": len(self.checks)}
```

### Agents and Public API

```python
class Planner:
    """Decomposes a topic into prioritized research sub-questions."""
    role = "Planning"
    def __init__(self, tool: PlannerTool | None = None, memory: ResearchMemory | None = None) -> None:
        self.tool = tool or PlannerTool()
        self.memory = memory
    def create_plan(self, topic: str, depth: int = 3) -> dict[str, Any]:
        topic, depth = _validate_topic(topic), _validate_depth(depth)
        keywords = tokenize(topic)
        ordered = self.tool.prioritize(self.tool.plan(topic, depth), keywords)
        sub_questions = [{"id": f"Q{index + 1}", "question": question, "keywords": keywords} for index, question in enumerate(ordered)]
        plan = {"topic": topic, "depth": depth, "sub_questions": sub_questions, "strategy": "deterministic keyword decomposition"}
        if self.memory is not None: self.memory.append("planner", plan)
        return plan
class Researcher:
    """Gathers cited evidence for each planned sub-question."""
    role = "Research"
    def __init__(self, search: SearchTool | None = None, policy: ReadOnlyPolicy | None = None,
                 memory: ResearchMemory | None = None, runtime: PythonRuntime | None = None) -> None:
        self.policy = policy or ReadOnlyPolicy()
        self.memory = memory
        self.search = search or SearchTool(policy=self.policy)
        self.runtime = runtime or PythonRuntime(policy=self.policy)
    def investigate(self, item: Mapping[str, Any] | str, topic: str) -> Finding:
        question = str(item.get("question") if isinstance(item, Mapping) else item).strip()
        question_id = str(item.get("id", "Q?")) if isinstance(item, Mapping) else "Q?"
        if not question: raise ResearchError("question must be non-empty")
        documents = self.search.search(f"{topic} {question}", limit=2)
        evidence = [{"source_id": doc["id"], "title": doc["title"], "excerpt": self.search.summarize(doc["text"], max_sentences=1), "score": doc["score"]} for doc in documents]
        if evidence:
            claim = evidence[0]["excerpt"]
            confidence = round(min(1.0, 0.35 + 0.15 * len(evidence) + min(evidence[0]["score"], 2.0) / 10.0), 2)
        else:
            claim, confidence = f"No corpus evidence matched {question.lower()}", 0.0
        sources = tuple(dict.fromkeys(str(entry["source_id"]) for entry in evidence))
        stats = self.runtime.analyze(" ".join(entry["excerpt"] for entry in evidence)) if evidence else {"words": 0}
        finding = Finding(question_id, question, claim, tuple(evidence), confidence, sources)
        if self.memory is not None:
            self.memory.append("researcher", {"question_id": question_id, "sources": list(sources), "confidence": confidence, "words": stats["words"]})
        return finding
class Writer:
    """Compiles findings into a structured report with references."""
    role = "Writing"
    def compose(self, topic: str, findings: Sequence[Finding]) -> dict[str, Any]:
        topic = _validate_topic(topic)
        if not findings: raise ResearchError("write requires at least one finding")
        source_lookup: dict[str, str] = {}
        for finding in findings:
            for entry in finding.evidence:
                source_lookup.setdefault(str(entry["source_id"]), str(entry.get("title", entry["source_id"])))
        covered, peak = sum(1 for finding in findings if finding.evidence), max(finding.confidence for finding in findings)
        lines = [f"# Research Report: {topic}", "", f"Findings: {len(findings)} | Sources: {len(source_lookup)}",
                 "", "## Executive Summary", "",
                 f"Research on {topic} used {len(findings)} sub-questions and {covered} evidence-backed findings (peak confidence {peak:.2f})."]
        sections: list[dict[str, Any]] = []
        for finding in findings:
            lines.extend(["", f"## {finding.question_id}. {finding.question}", "", finding.claim, ""])
            if finding.evidence:
                lines.extend(f"- [{entry['source_id']}] {entry['excerpt']} (score {float(entry['score']):.2f})" for entry in finding.evidence)
            else:
                lines.append("- No supporting evidence was found in the corpus.")
            lines.append(f"- Confidence: {finding.confidence:.2f}")
            sections.append({"id": finding.question_id, "question": finding.question, "confidence": finding.confidence, "sources": list(finding.sources)})
        lines.extend(["", "## References", ""])
        if source_lookup:
            lines.extend(f"- [{source_id}] {source_lookup[source_id]}" for source_id in sorted(source_lookup))
        else:
            lines.append("- No sources consulted.")
        report = "\n".join(lines)
        return {"topic": topic, "report": report, "sections": sections, "citations": sorted(source_lookup), "citation_count": len(source_lookup), "word_count": len(report.split())}
class ResearchSystem:
    """Coordinates Planner, Researcher, Writer, memory, and policy."""
    def __init__(self, corpus: Sequence[Mapping[str, Any]] | None = None,
                 policy: ReadOnlyPolicy | None = None, memory: ResearchMemory | None = None) -> None:
        self.policy = policy or ReadOnlyPolicy()
        self.memory = memory or ResearchMemory(policy=self.policy)
        self.search = SearchTool(corpus=corpus, policy=self.policy)
        self.planner = Planner(PlannerTool(policy=self.policy), self.memory)
        self.researcher = Researcher(search=self.search, policy=self.policy, memory=self.memory, runtime=PythonRuntime(policy=self.policy))
        self.writer = Writer()
    def run(self, topic: str, depth: int = 3) -> dict[str, Any]:
        topic, depth = _validate_topic(topic), _validate_depth(depth)
        plan = self.planner.create_plan(topic, depth)
        findings = [self.researcher.investigate(item, topic) for item in plan["sub_questions"]]
        written = self.writer.compose(topic, findings)
        self.memory.append("writer", {"topic": topic, "citations": written["citations"], "word_count": written["word_count"]})
        return {"topic": topic, "depth": depth, "plan": plan, "sub_questions": [item["question"] for item in plan["sub_questions"]],
                "findings": [finding.as_dict() for finding in findings], "sources": written["citations"], "report": written["report"],
                "sections": written["sections"], "word_count": written["word_count"], "memory": self.memory.snapshot(), "policy": self.policy.as_dict()}
def _coerce_finding(item: Any) -> Finding:
    if isinstance(item, Finding): return item
    if not isinstance(item, Mapping): raise ResearchError("finding must be a Finding or mapping")
    question, claim = str(item.get("question", "")).strip(), str(item.get("claim", "")).strip()
    if not question or not claim: raise ResearchError("finding requires non-empty question and claim")
    raw_evidence = item.get("evidence", ())
    if not isinstance(raw_evidence, (list, tuple)): raise ResearchError("finding evidence must be a list")
    evidence = tuple(dict(entry) for entry in raw_evidence if isinstance(entry, Mapping))
    if len(evidence) != len(raw_evidence): raise ResearchError("every evidence item must be a mapping")
    raw_sources = item.get("sources", ())
    sources = tuple(str(source) for source in raw_sources) if isinstance(raw_sources, (list, tuple)) else ()
    try: confidence = round(float(item.get("confidence", 0.0)), 2)
    except (TypeError, ValueError) as exc: raise ResearchError("finding confidence must be numeric") from exc
    return Finding(str(item.get("question_id", "Q?")), question, claim, evidence, max(0.0, min(1.0, confidence)), sources)
def plan(topic: str, depth: int = 3, *, corpus: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Plan prioritized research sub-questions for a topic."""
    return ResearchSystem(corpus=corpus).planner.create_plan(topic, depth)
def write(topic: str, findings: Sequence[Finding | Mapping[str, Any]] | None = None, *,
          depth: int = 3, corpus: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Compile findings into a cited report, gathering them first when omitted."""
    if findings is None: return research(topic, depth=depth, corpus=corpus)
    return Writer().compose(topic, [_coerce_finding(item) for item in findings])
def research(topic: str, depth: int = 3, *, corpus: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Run the deterministic Planner/Researcher/Writer pipeline."""
    return ResearchSystem(corpus=corpus).run(topic, depth)
```

## Tests

### Input

```yaml
topic: MAM
depth: 2
```

### Expected

```yaml
report_present: true
num_findings: 2
```

```python
def _expect_raises(error, fn):
    try:
        fn()
    except error:
        return
    raise AssertionError(f"expected {error.__name__}")
def test_full_pipeline_is_deterministic_and_cited():
    first, second = research("MAM", depth=2), research("MAM", depth=2)
    assert first == second and first["topic"] == "MAM" and first["depth"] == 2
    assert len(first["sub_questions"]) == len(first["findings"]) == 2
    assert first["report"].startswith("# Research Report: MAM") and "## References" in first["report"]
    assert first["sources"] and first["word_count"] > 20 and all(f["evidence"] and f["sources"] for f in first["findings"])
    assert first["memory"]["entries"] == 4 and first["policy"]["checks"] > 0
def test_plan_returns_prioritized_sub_questions_and_validates():
    planned = plan("Machine Agent Modules", depth=4)
    assert planned["topic"] == "Machine Agent Modules" and len(planned["sub_questions"]) == 4 and [item["id"] for item in planned["sub_questions"]] == ["Q1", "Q2", "Q3", "Q4"]
    for bad in ("", "   ", None, 42, "x" * 161):
        _expect_raises(ResearchError, lambda value=bad: plan(value))
    for bad_depth in (0, 9, True, "3", 2.5):
        _expect_raises(ResearchError, lambda value=bad_depth: research("MAM", depth=value))
def test_write_compiles_findings_and_rejects_empty():
    result = research("deterministic retrieval", depth=1)
    assert write("deterministic retrieval", result["findings"])["report"] == result["report"]
    custom = write("MAM", [{"question_id": "Q1", "question": "What is MAM?", "claim": "MAM is a Markdown IR.", "evidence": [{"source_id": "C1", "title": "Custom", "excerpt": "MAM uses Markdown.", "score": 1.5}], "confidence": 0.8, "sources": ["C1"]}])
    assert custom["citations"] == ["C1"] and "[C1]" in custom["report"] and "Confidence: 0.80" in custom["report"]
    assert write("MAM", findings=None) == research("MAM")
    for bad in ([], [{"question_id": "Q1"}], ["not-a-finding"]):
        _expect_raises(ResearchError, lambda value=bad: write("MAM", value))
def test_search_tool_ranking_limits_and_empty_matches():
    tool = SearchTool(policy=ReadOnlyPolicy())
    hits = tool.search("deterministic retrieval", limit=2)
    assert len(hits) == 2 and hits[0]["id"] == "S3" and tool.calls == 1
    assert hits[0]["score"] > hits[1]["score"] and hits[0]["title"] == "Deterministic Retrieval" and tool.search("zzzz", limit=2) == []
    for bad_limit in (0, 6, True, "2"):
        _expect_raises(ToolError, lambda value=bad_limit: tool.search("MAM", limit=value))
    assert "." in tool.summarize("First sentence. Second sentence. Third one.", max_sentences=1)
    _expect_raises(ToolError, lambda: tool.summarize(""))
def test_policy_and_memory_contracts():
    policy = ReadOnlyPolicy()
    assert policy.allows("search") and not policy.allows("filesystem.write") and not policy.allows("unknown.op")
    policy.authorize("search")
    for denied in ("shell.rm", "filesystem.write", "network.internal", "secret.read", "unknown.op"):
        _expect_raises(PolicyViolation, lambda value=denied: policy.authorize(value))
    assert [check["decision"] for check in policy.checks] == ["allow", "deny", "deny", "deny", "deny", "deny"]
    memory = ResearchMemory(policy=ReadOnlyPolicy())
    assert memory.append("planner", {"a": 1}) == 1 and memory.append("planner", {"c": 3}) == 2
    memory.append("researcher", {"b": 2})
    assert memory.get("planner") == [{"a": 1}, {"c": 3}] and memory.snapshot() == {"entries": 3, "namespaces": {"planner": 2, "researcher": 1}}
    memory.clear(); assert memory.snapshot() == {"entries": 0, "namespaces": {}}
def test_runtime_and_planner_tools():
    runtime = PythonRuntime(policy=ReadOnlyPolicy())
    analysis = runtime.analyze("Alpha beta alpha. Gamma!")
    assert analysis == {"words": 4, "sentences": 2, "unique_terms": 3, "top_terms": [{"term": "alpha", "count": 2}, {"term": "beta", "count": 1}, {"term": "gamma", "count": 1}]}
    assert runtime.execute("count_terms", "one two three") == 3 and runtime.calls == 1
    _expect_raises(ToolError, lambda: runtime.execute("delete_files", "x"))
    assert PlannerTool().prioritize(["alpha beta", "gamma", "delta"], ["gamma"])[0] == "gamma" and runtime.calls == 1
    _expect_raises(ToolError, lambda: SearchTool().search("MAM", limit=9))
def test_no_evidence_and_policy_denial_in_pipeline():
    empty = research("quantum xylophone", depth=1); finding = empty["findings"][0]
    assert finding["evidence"] == [] and finding["confidence"] == 0.0 and finding["sources"] == []
    assert "No corpus evidence matched" in finding["claim"] and "No sources consulted." in empty["report"]
    blocked = ResearchSystem(policy=ReadOnlyPolicy(deny={"search"}))
    _expect_raises(PolicyViolation, lambda: blocked.run("MAM", depth=1))
    custom = [{"id": "D1", "title": "Custom MAM note", "tags": ("mam",), "text": "Custom MAM corpus evidence."}]
    assert research("MAM", depth=1, corpus=custom)["sources"] == ["D1"]
```

## Examples

### Default Research Run

```python
result = research("MAM", depth=3)
print(result["topic"], "->", len(result["findings"]), "findings")
print("sources:", ", ".join(result["sources"]))
print(result["report"])
```

### Planning, Writing, and Policy Check

```python
planned = plan("Multi-Agent Coordination", depth=2)
print([item["question"] for item in planned["sub_questions"]])
policy = ReadOnlyPolicy()
print("search allowed:", policy.allows("search"), "| write denied:", not policy.allows("filesystem.write"))
written = write("MAM", research("MAM", depth=1)["findings"])
print("citations:", written["citations"], "| words:", written["word_count"])
```

## Conformance

- [ ] Frontmatter keeps id `research-agent`, version `2.0.0`, type `system`, author, license, runtime, tags, dependency `multi-agent-debate`, capabilities `plan`, `research`, `write`, and permissions.
- [ ] The module is at least 420 lines with every required section in standard order.
- [ ] DSL sections keep System Definition, Planner, Researcher, Writer, Search, PlannerTool, Python, Memory, and Policy.
- [ ] Planner, Researcher, and Writer cooperate through shared memory and deterministic handoffs.
- [ ] Search, PlannerTool, PythonRuntime, ResearchMemory, and ReadOnlyPolicy are real in-memory implementations.
- [ ] Public functions `plan`, `research`, and `write` return structured outputs with citations and report text.
- [ ] Invalid topics, depths, findings, tool misuse, and policy denial raise documented errors.
- [ ] Empty corpus matches report zero confidence, repeated runs are identical, and tests pass.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Empty topic | Topic missing or whitespace | `ResearchError` | Pass a non-empty topic string |
| Long topic | Topic exceeds 160 characters | `ResearchError` | Shorten the topic |
| Invalid depth | Depth is 0, 9, bool, string, or float | `ResearchError` | Use an integer from 1 to 8 |
| Invalid finding | Finding mapping lacks question or claim | `ResearchError` | Supply both fields |
| Empty findings | `write` receives an empty list | `ResearchError` | Pass findings or omit to run research |
| Bad search limit | Limit is outside 1-5 or not an int | `ToolError` | Use an integer limit from 1 to 5 |
| Unsupported operation | Runtime execute receives unknown op | `ToolError` | Use `analyze` or `count_terms` |
| Denied operation | Policy blocks shell, write, internal network, or secret reads | `PolicyViolation` | Request only allowed read-only operations |
| Unknown operation | Operation not in allow list | `PolicyViolation` | Add it explicitly to a custom policy only if safe |
| No corpus match | Query terms absent from corpus | Zero confidence finding | Add documents to the corpus or accept the gap |

## Quick Reference

| Task | Function |
|------|----------|
| Plan sub-questions | `plan(topic, depth=3, corpus=None)` |
| Run full pipeline | `research(topic, depth=3, corpus=None)` |
| Compile findings | `write(topic, findings, depth=3, corpus=None)` |
| Search corpus or validate policy | `SearchTool(...).search`, `ReadOnlyPolicy.authorize` |
| Inspect shared memory | `ResearchMemory().snapshot()` |

| Capability | Produces | Key fields |
|------------|----------|------------|
| `plan` | Plan object | `topic`, `depth`, `sub_questions`, `strategy` |
| `research` | Pipeline result | `findings`, `sources`, `report`, `memory`, `policy` |
| `write` | Report object | `report`, `sections`, `citations`, `word_count` |

## Related Modules

- [Multi-Agent Debate System](multi-agent-debate.mam) provides the upstream dependency for structured verdicts.
- [Research Agent System template](../../../../modules/templates/agent/agent.mam) shows the general agent template.
- [Advanced System](../system.mam) composes this module into the full system graph.
- [Content Pipeline Workflow](workflow.mam) provides text normalization patterns reused in spirit.
- [Advanced Project README](../README.md) documents the multi-file example layout.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Agent Grammar](../../../../spec/grammar/agent-grammar.bnf)
- [System Grammar](../../../../spec/grammar/system-grammar.bnf)
- [Agent Module Example Documentation](../../../../docs/examples/agent.md)
- [Advanced System Module](../system.mam)
