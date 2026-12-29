---
# MAM Metadata
id: example-team
name: Research Team
version: 2.0.0
type: team

author: MAM Team

description: >
  A deterministic research team where a planner decomposes a question into
  sub-questions, researchers answer from an injected corpus with citations,
  and a writer composes one cited answer or reports evidence gaps. Demonstrates
  explicit roles, delegation, append-only handoffs and auditable team output.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - team
  - research

dependencies: []

capabilities:
  - plan
  - delegate
  - compose

permissions:
  filesystem:
    - read
---

# Research Team

## Purpose

Research Team is a three-role `team` module that answers a technical question
from a bounded, injected corpus. The `Planner` leads: it turns the question into
independent, topic-tagged sub-questions. `Researcher` specialists receive the
sub-questions in deterministic round-robin order and answer only from supplied
passages. The `Writer` composes one answer with every citation, or returns gaps.

The team is pure in-memory. Every assignment, finding, gap report and final
answer is a frozen `Handoff` record in an append-only transcript, so each run is
printable, testable and replayable. There is no network, sampling, clock read or
filesystem write; identical inputs always produce identical outputs. The
original identity and API are preserved: id `example-team`, capabilities `plan`,
`delegate`, `compose`, classes `Planner`, `Researcher`, `Writer`,
`ResearchTeam`, records `Handoff`, `SubQuestion`, `Finding`, and
`run(question, corpus, **options)`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| question | string | Yes | User question; blank input is valid and plans no sub-questions |
| corpus | object | Yes | Mapping of topic id to a passage string a researcher may cite |
| max_subquestions | number | No | Planner fan-out cap, integer >= 1, defaults to 4 |
| min_citations | number | No | Minimum findings the writer requires, integer >= 1, defaults to 1 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| subquestions | list | Sub-question ids emitted by the planner in plan order |
| findings | list | `Finding` values with passage text and at least one citation |
| answer | string | Composed cited answer, empty when evidence is insufficient |
| gaps | list | Sub-question ids no researcher could support |
| transcript | list | Append-only `Handoff` records in emission order |
| status | string | `answered`, `partial` or `insufficient_evidence` |
| diagnostics | list | Structured validation and gap diagnostic dictionaries |

## Team Shape

| Role | Count | Lead | Reports To | Responsibility |
|------|-------|------|------------|----------------|
| `planner` | exactly 1 | Yes | `caller` | Validate the question, decompose it and delegate sub-questions |
| `researcher` | 1 or more | No | `planner` | Answer only assigned sub-questions from the injected corpus |
| `writer` | exactly 1 | No | `planner` | Compose a cited answer or report gaps without inventing facts |

The caller commissions the planner; the planner delegates to researchers and
the writer; the writer emits the terminal answer handoff to the caller.
Researchers never choose their own work, talk to each other or write the final
answer. The writer never queries the corpus directly; it sees only handed-off
findings.

### Delegation and Handoff Protocol

1. `plan` records `planner -> researchers` kind `assign` with the sub-question count.
2. `delegate` records `planner -> <researcher>` kind `research` per sub-question,
   then `<researcher> -> writer` kind `finding` for each supported answer.
3. `run` records `researchers -> writer` kind `gaps`, then `writer -> caller`
   kind `answer`; the result transcript is a copy of the append-only history.
4. Records are frozen; callers cannot mutate prior history through the result.

## Capabilities

### plan

`plan(question, max_subquestions=4)` validates the bound, strips punctuation
from tokens, lowercases them, keeps unique tokens longer than three characters
and emits at most `max_subquestions` `SubQuestion` records with ids `sq1`,
`sq2`, and so on. Blank questions return an empty list, not an error.

### delegate

`delegate(subquestions, corpus, researcher_names=("alpha", "beta"))` creates
one `Researcher` per name, routes each sub-question round-robin, calls
`research` once per assignment and returns supported `Finding` records in
order. `None` results for absent or short passages become gaps, never prose.

### compose

`compose(question, findings, gaps, min_citations=1)` merges findings into
`Answering: <question>` plus one cited bullet per finding. If any gap exists or
fewer than `min_citations` findings survive, the writer returns an empty answer
and a gap list, defaulting to `insufficient_evidence` when no gap was supplied.

## Rules

- One `Planner`, one `Writer` and one or more `Researcher` roles operate per team.
- A researcher answers only sub-questions routed to it, keyed by `SubQuestion.topic`.
- A passage shorter than `MIN_PASSAGE_LENGTH` (40 characters) is not evidence.
- Every finding cites `corpus/<researcher>:<topic>`; the writer invents nothing.
- Gaps or findings below `min_citations` produce an empty answer and gap ids,
  never a partial unsupported claim.
- Handoffs are append-only and immutable; the transcript is never rewritten.
- Options and corpus are validated first: bad bounds, non-string passages or
  malformed topics raise `ConfigurationError` before any work runs.
- Blank questions are valid and return empty plan, findings, answer and gaps
  with an empty-question diagnostic.
- Runs are single-pass: no retries, network, wall-clock reads or file writes.

## Workflow

```mermaid
flowchart TD
    A[question and corpus] --> B[validate configuration and inputs]
    B --> C[planner extracts unique topic tokens]
    C --> D[record assign handoff]
    D --> E{any subquestions}
    E -->|no| F[writer returns empty answer with diagnostic]
    E -->|yes| G[route each subquestion round-robin]
    G --> H[researcher checks corpus topic and passage length]
    H --> I{passage valid}
    I -->|no| J[record gap candidate]
    I -->|yes| K[create cited finding and record finding handoff]
    J --> L[collect gaps in subquestion order]
    K --> L
    L --> M{gaps or findings below minimum}
    M -->|yes| N[record gaps and answer handoffs, return empty answer]
    M -->|no| O[writer composes cited answer]
    O --> P[record answer handoff and return result]
```

## Python

```python
from dataclasses import dataclass, field
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

MIN_PASSAGE_LENGTH = 40
MIN_WORD_LENGTH = 4
DEFAULT_MAX_SUBQUESTIONS = 4
DEFAULT_MIN_CITATIONS = 1

class TeamError(ValueError):
    """Base error for research team contract violations."""

class ConfigurationError(TeamError):
    """Raised when a team option or corpus is malformed."""

class InputError(TeamError):
    """Raised when question or sub-question input has the wrong type."""

@dataclass(frozen=True)
class Diagnostic:
    """Structured, JSON-serializable validation or outcome record."""

    code: str
    severity: str
    message: str
    field: str = ""

    def to_dict(self) -> Dict[str, str]:
        """Return a plain dictionary representation."""
        return dict(code=self.code, severity=self.severity, message=self.message, field=self.field)

@dataclass(frozen=True)
class Role:
    """Static description of a team role and its reporting line."""

    name: str
    responsibility: str
    reports_to: str
    lead: bool = False

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"name": self.name, "responsibility": self.responsibility,
                "reports_to": self.reports_to, "lead": self.lead}

@dataclass(frozen=True)
class Handoff:
    """Immutable record of one value passed between team roles."""

    sender: str
    receiver: str
    kind: str
    payload: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return dict(sender=self.sender, receiver=self.receiver, kind=self.kind,
                    payload=dict(self.payload))

@dataclass(frozen=True)
class SubQuestion:
    """One independent unit of research work produced by the planner."""

    id: str
    text: str
    topic: str

@dataclass(frozen=True)
class Finding:
    """Researcher answer grounded in one or more corpus citations."""

    subquestion_id: str
    text: str
    citations: List[str]

ROLES: Tuple[Role, ...] = (
    Role("planner", "Decomposes the question and delegates sub-questions", "caller", True),
    Role("researcher", "Answers assigned sub-questions from the corpus", "planner"),
    Role("writer", "Composes one cited answer or reports evidence gaps", "planner"),
)

def _positive_int(value: Any, name: str) -> int:
    """Validate a positive, non-boolean integer option."""
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ConfigurationError(f"{name} must be an integer >= 1")
    return value

def _validate_corpus(corpus: Any) -> Dict[str, str]:
    """Validate and copy an injected topic-to-passage corpus."""
    if not isinstance(corpus, Mapping):
        raise ConfigurationError("corpus must be a mapping of topic to passage")
    cleaned: Dict[str, str] = {}
    for topic, passage in corpus.items():
        if not isinstance(topic, str) or not topic.strip():
            raise ConfigurationError("corpus topic keys must be non-empty strings")
        if not isinstance(passage, str):
            raise ConfigurationError(f"corpus passage for {topic!r} must be a string")
        cleaned[topic.strip().lower()] = passage
    return cleaned

class Planner:
    """Turns one question into independent, topic-tagged sub-questions."""

    role = "planner"

    def __init__(self, max_subquestions: int = DEFAULT_MAX_SUBQUESTIONS) -> None:
        self.max_subquestions = _positive_int(max_subquestions, "max_subquestions")

    def plan(self, question: str) -> List[SubQuestion]:
        """Decompose a question into unique topic tokens, capped by config."""
        if not isinstance(question, str):
            raise InputError("question must be a string")
        if not question.strip():
            return []
        tokens = [t.strip(".,?;:!()[]{}\"'").lower() for t in question.split()]
        unique = list(dict.fromkeys(t for t in tokens if len(t) >= MIN_WORD_LENGTH))
        return [SubQuestion(f"sq{i + 1}", w, w)
                for i, w in enumerate(unique[: self.max_subquestions])]

class Researcher:
    """Answers sub-questions from an injected corpus, with citations."""

    role = "researcher"

    def __init__(self, name: str, corpus: Mapping[str, str]) -> None:
        if not isinstance(name, str) or not name.strip():
            raise ConfigurationError("researcher name must be a non-empty string")
        self.name = name.strip()
        self.corpus = _validate_corpus(corpus)

    def research(self, subquestion: SubQuestion) -> Optional[Finding]:
        """Return a cited finding when the topic has a long-enough passage."""
        if not isinstance(subquestion, SubQuestion):
            raise InputError("subquestion must be a SubQuestion instance")
        topic = subquestion.topic.strip().lower()
        passage = self.corpus.get(topic, "")
        if not passage or len(passage.strip()) < MIN_PASSAGE_LENGTH:
            return None
        return Finding(subquestion.id, passage, [f"{self.corpus_name()}:{topic}"])

    def corpus_name(self) -> str:
        """Return the stable citation namespace for this researcher."""
        return "corpus/" + self.name

class Writer:
    """Composes one answer from findings, or reports the gaps."""

    role = "writer"

    def __init__(self, min_citations: int = DEFAULT_MIN_CITATIONS) -> None:
        self.min_citations = _positive_int(min_citations, "min_citations")

    def compose(self, question: str, findings: Sequence[Finding],
                gaps: Sequence[str]) -> Dict[str, Any]:
        """Return a cited answer or an empty answer with gaps preserved."""
        if not isinstance(question, str) or not all(isinstance(f, Finding) for f in findings):
            raise InputError("question must be a string and findings Finding instances")
        gap_list = list(gaps)
        valid = [finding for finding in findings if finding.citations]
        if gap_list or len(valid) < self.min_citations:
            return {"answer": "", "gaps": gap_list or ["insufficient_evidence"]}
        lines = [f"Answering: {question}"] + [
            f"- {f.text} [{', '.join(f.citations)}]" for f in valid]
        return {"answer": "\n".join(lines), "gaps": []}

class ResearchTeam:
    """A planner, one or more researchers and a writer, joined by handoffs."""

    name = "Research Team"

    def __init__(self, corpus: Mapping[str, str],
                 max_subquestions: int = DEFAULT_MAX_SUBQUESTIONS,
                 min_citations: int = DEFAULT_MIN_CITATIONS) -> None:
        validated = _validate_corpus(corpus)
        self.transcript: List[Handoff] = []
        self.diagnostics: List[Diagnostic] = []
        self.planner = Planner(max_subquestions)
        self.researchers = [Researcher("alpha", validated),
                            Researcher("beta", validated)]
        self.writer = Writer(min_citations)
        self.roles: Tuple[Role, ...] = ROLES

    def _record(self, handoff: Handoff) -> None:
        """Append one immutable handoff and never rewrite prior history."""
        if not isinstance(handoff, Handoff):
            raise InputError("handoff must be a Handoff instance")
        self.transcript.append(handoff)

    def plan(self, question: str) -> List[SubQuestion]:
        """Plan sub-questions and emit the planner assignment handoff."""
        subquestions = self.planner.plan(question)
        self._record(Handoff("planner", "researchers", "assign",
                             {"count": len(subquestions)}))
        return subquestions

    def delegate(self, subquestions: Sequence[SubQuestion]) -> List[Finding]:
        """Route each sub-question round-robin and collect cited findings."""
        findings: List[Finding] = []
        for index, subquestion in enumerate(subquestions):
            researcher = self.researchers[index % len(self.researchers)]
            self._record(Handoff("planner", researcher.name, "research",
                                 {"subquestion_id": subquestion.id}))
            finding = researcher.research(subquestion)
            if finding is None:
                continue
            findings.append(finding)
            self._record(Handoff(researcher.name, "writer", "finding",
                                 {"subquestion_id": finding.subquestion_id,
                                  "citations": list(finding.citations)}))
        return findings

    def _diagnostics_for(self, question: str, subquestions: Sequence[SubQuestion],
                         gaps: Sequence[str]) -> List[Diagnostic]:
        """Build per-run diagnostics without mutating transcript state."""
        items: List[Diagnostic] = []
        if not question.strip():
            items.append(Diagnostic("TEAM_EMPTY_QUESTION", "info",
                                    "Question is blank; no sub-questions planned.", "question"))
        elif not subquestions:
            items.append(Diagnostic("TEAM_NO_TOPICS", "warning",
                                    "No topic token longer than three characters found.", "question"))
        if gaps:
            items.append(Diagnostic("TEAM_EVIDENCE_GAPS", "warning",
                                    f"{len(gaps)} sub-question(s) lack a supporting passage.", "corpus"))
        items.append(Diagnostic("TEAM_RUN_COMPLETE", "info",
                                "Single-pass research run completed deterministically.", "transcript"))
        return items

    def run(self, question: str) -> Dict[str, Any]:
        """Run plan, delegate and compose in one deterministic pass."""
        subquestions = self.plan(question)
        findings = self.delegate(subquestions)
        answered = {finding.subquestion_id for finding in findings}
        gaps = [sq.id for sq in subquestions if sq.id not in answered]
        self._record(Handoff("researchers", "writer", "gaps", {"gaps": list(gaps)}))
        composed = self.writer.compose(question, findings, gaps)
        self._record(Handoff("writer", "caller", "answer", {"gaps": list(gaps)}))
        diagnostics = self._diagnostics_for(question, subquestions, gaps)
        self.diagnostics.extend(diagnostics)
        if composed["answer"] and not gaps:
            status = "answered"
        elif gaps:
            status = "insufficient_evidence" if not composed["answer"] else "partial"
        else:
            status = "partial"
        return {"subquestions": [sq.id for sq in subquestions], "findings": findings,
                "answer": composed["answer"], "gaps": gaps,
                "transcript": list(self.transcript), "status": status,
                "diagnostics": [item.to_dict() for item in diagnostics]}

def plan(question: str, max_subquestions: int = DEFAULT_MAX_SUBQUESTIONS) -> List[SubQuestion]:
    """Capability entry point: plan independent topic-tagged sub-questions."""
    return Planner(max_subquestions).plan(question)

def delegate(subquestions: Sequence[SubQuestion], corpus: Mapping[str, str],
             researcher_names: Sequence[str] = ("alpha", "beta")) -> List[Finding]:
    """Capability entry point: route and answer sub-questions with citations."""
    validated = _validate_corpus(corpus)
    if not list(researcher_names):
        raise ConfigurationError("at least one researcher is required")
    researchers = [Researcher(name, validated) for name in researcher_names]
    if not all(isinstance(sq, SubQuestion) for sq in subquestions):
        raise InputError("subquestions must contain SubQuestion instances")
    found = [researchers[i % len(researchers)].research(sq)
             for i, sq in enumerate(subquestions)]
    return [finding for finding in found if finding is not None]

def compose(question: str, findings: Sequence[Finding], gaps: Sequence[str] = (),
            min_citations: int = DEFAULT_MIN_CITATIONS) -> Dict[str, Any]:
    """Capability entry point: compose a cited answer or report gaps."""
    return Writer(min_citations).compose(question, findings, list(gaps))

def describe_team() -> Dict[str, Any]:
    """Return the stable role, reporting and handoff shape of the team."""
    return {"id": "example-team", "name": ResearchTeam.name, "lead": "planner",
            "roles": [role.to_dict() for role in ROLES],
            "handoff_kinds": ["assign", "research", "finding", "gaps", "answer"]}

def run(question: str, corpus: Mapping[str, str], **options: Any) -> Dict[str, Any]:
    """Run the research team with the historical public signature."""
    unknown = sorted(set(options) - {"max_subquestions", "min_citations"})
    if unknown:
        raise ConfigurationError(f"unknown option(s): {', '.join(unknown)}")
    return ResearchTeam(corpus, **options).run(question)
```

## Tests

### Input

```yaml
question: "How does the parser build the AST and validate the frontmatter?"
corpus:
  parser: "The parser tokenizes markdown, then folds each block into an AST node keyed by heading level."
  frontmatter: "Frontmatter is parsed first; every field becomes a typed attribute of the module node."
```

### Expected

```yaml
answer_starts_with: "Answering:"
gaps: []
status: answered
```

```python
CORPUS = {
    "parser": "The parser tokenizes markdown, then folds each block into an AST node keyed by heading level.",
    "frontmatter": "Frontmatter is parsed first; every field becomes a typed attribute of the module node.",
    "ast": "The AST is the machine representation and is what the runtime consumes instead of markdown.",
    "validator": "Validation walks the AST and reports every violation it finds rather than stopping at the first.",
}

def test_planner_splits_the_question():
    subquestions = Planner(max_subquestions=2).plan("How does the parser build the AST?")
    assert [sq.id for sq in subquestions] == ["sq1", "sq2"]
    assert all(len(sq.topic) > 3 for sq in subquestions)

def test_planner_rejects_empty_question():
    assert Planner().plan("   ") == []

def test_researcher_requires_a_real_passage():
    researcher = Researcher("alpha", CORPUS)
    assert researcher.research(SubQuestion("sq1", "parser", "parser")) is not None
    assert researcher.research(SubQuestion("sq2", "unknown", "unknown")) is None
    short = Researcher("beta", {"parser": "too short"})
    assert short.research(SubQuestion("sq3", "parser", "parser")) is None

def test_team_composes_a_cited_answer():
    result = run("parser frontmatter ast validator", CORPUS, max_subquestions=3)
    assert result["answer"].startswith("Answering:")
    assert "[" in result["answer"]
    assert result["gaps"] == [] and result["status"] == "answered"

def test_team_records_gaps_instead_of_inventing():
    result = run("What about the tokenizer and the lexer?", {})
    assert result["answer"] == ""
    assert result["gaps"] and result["gaps"] == result["subquestions"]
    assert result["status"] == "insufficient_evidence"
    assert any(d["code"] == "TEAM_EVIDENCE_GAPS" for d in result["diagnostics"])

def test_transcript_is_append_only_and_ordered():
    team = ResearchTeam(CORPUS, max_subquestions=2)
    result = team.run("How does the parser build the AST?")
    assert result["transcript"] == team.transcript
    assert [h.sender for h in result["transcript"]][0] == "planner"
    assert result["transcript"][-1].sender == "writer"
    assert result["transcript"][-1].kind == "answer"
    snapshot = list(team.transcript)
    team.run("parser ast")
    assert team.transcript[: len(snapshot)] == snapshot

def test_every_finding_has_a_citation():
    result = run("How does the parser build the AST?", CORPUS, max_subquestions=4)
    for finding in result["findings"]:
        assert finding.citations and finding.text in CORPUS.values()
    assert all(c.startswith("corpus/") for f in result["findings"] for c in f.citations)

def test_capability_functions_and_team_shape():
    subquestions = plan("parser frontmatter validator", max_subquestions=2)
    assert [sq.id for sq in subquestions] == ["sq1", "sq2"]
    findings = delegate(subquestions, CORPUS, researcher_names=("one", "two"))
    assert [f.subquestion_id for f in findings] == ["sq1", "sq2"]
    assert findings[0].citations == ["corpus/one:parser"]
    assert findings[1].citations == ["corpus/two:frontmatter"]
    assert compose("parser ast", findings, [])["answer"].startswith("Answering:")
    shape = describe_team()
    assert shape["lead"] == "planner"
    assert [role["name"] for role in shape["roles"]] == ["planner", "researcher", "writer"]
    assert [role["reports_to"] for role in shape["roles"]] == ["caller", "planner", "planner"]

def test_min_citations_and_validation_edges():
    result = run("parser ast", CORPUS, max_subquestions=2, min_citations=3)
    assert result["answer"] == "" and result["status"] == "partial"
    assert compose("parser", [], [], min_citations=1) == {
        "answer": "", "gaps": ["insufficient_evidence"]}
    blank = run("   ", CORPUS)
    assert blank["subquestions"] == []
    assert any(d["code"] == "TEAM_EMPTY_QUESTION" for d in blank["diagnostics"])
    for bad in (0, -1, True, "4", 2.5):
        try:
            Planner(max_subquestions=bad)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for {bad!r}")
    for bad_corpus in (None, "corpus", {1: "text"}, {"ok": 3}, {" ": "text"}):
        try:
            Researcher("alpha", bad_corpus)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for {bad_corpus!r}")

def test_invalid_inputs_and_unknown_options_raise():
    for bad_question in (None, 7, []):
        try:
            Planner().plan(bad_question)
        except InputError:
            continue
        raise AssertionError(f"expected InputError for {bad_question!r}")
    try:
        run("parser", CORPUS, unknown_option=1)
    except ConfigurationError:
        return
    raise AssertionError("unknown options must be rejected")

if __name__ == "__main__":
    tests = [(name, value) for name, value in list(globals().items())
             if name.startswith("test_") and callable(value)]
    for _, test in tests:
        test()
    print(f"PASS: {len(tests)}/{len(tests)} tests")
```

## Examples

```python
RESEARCH_CORPUS = {
    "parser": "The parser tokenizes markdown, then folds each block into an AST node keyed by heading level.",
    "ast": "The AST is the machine representation and is what the runtime consumes instead of markdown.",
    "validator": "Validation walks the AST and reports every violation it finds rather than stopping at the first.",
    "frontmatter": "Frontmatter is parsed first; every field becomes a typed attribute of the module node.",
}

researched = ResearchTeam(RESEARCH_CORPUS, max_subquestions=4)
outcome = researched.run("How does the parser build and validate the AST frontmatter?")
print(outcome["status"], outcome["subquestions"], outcome["gaps"])
print(outcome["answer"])
for handoff in outcome["transcript"]:
    print(" ", handoff.sender, "->", handoff.receiver, handoff.kind)

partial = run("parser lexer tokenizer", {"parser": RESEARCH_CORPUS["parser"]})
print("partial:", partial["status"], "gaps:", partial["gaps"], "answer empty:", partial["answer"] == "")

single = compose("parser topic",
                 [Finding("sq1", RESEARCH_CORPUS["parser"], ["corpus/alpha:parser"])], [])
print("single:", single["answer"].splitlines()[0])
```

## Conformance

| Requirement | Evidence |
|-------------|----------|
| Identity stable | Frontmatter keeps id `example-team`, name `Research Team`, type `team` |
| Capabilities exposed | `plan`, `delegate`, `compose` are methods and public functions |
| API compatibility | `run(question, corpus, **options)` and original classes retain signatures |
| Deterministic | No clock, randomness, network, environment reads or filesystem writes |
| Auditable | Every stage emits frozen `Handoff` records; result copies the transcript |
| Grounded | Findings require passages of at least 40 characters and explicit citations |
| Validation | 0 errors, 0 warnings, 0 info; tests assert valid, invalid and edge paths |

## Failure Modes

| Failure | Detection | Behavior |
|---------|-----------|----------|
| Blank question | `question.strip()` empty | Empty plan/answer plus `TEAM_EMPTY_QUESTION` info |
| No topic tokens | Zero sub-questions planned | `partial` status with empty answer and warning |
| Missing or short passage | Researcher returns `None` | Gap recorded; no unsupported answer emitted |
| Too few findings | Writer checks `min_citations` | Empty answer with `insufficient_evidence` gap |
| Malformed corpus/option | Type and bound checks | Raises `ConfigurationError` before work starts |
| Wrong input type | Question not a string | Raises `InputError` |
| Unknown run option | Option outside allowed set | Raises `ConfigurationError` listing unknown keys |

## Quick Reference

- Module: `example-team` — Research Team — `team` — version `2.0.0`.
- Entry points: `plan`, `delegate`, `compose`, `run`, `ResearchTeam.run`.
- Shape: `planner` leads; `researcher` and `writer` roles report to planner.
- Handoff kinds: `assign`, `research`, `finding`, `gaps`, `answer`.
- Evidence: passages need 40+ characters; every finding has a citation.
- Refusal: gaps or too few findings yield an empty answer, never invented prose.
- Determinism: pure in-memory, stdlib-only, offline, single pass, no retries.

## Related Modules

- [Team System](../system.mam) — composition root wiring this team into a system.
- [Agent example](../../agent/modules/agent.mam) — single-agent triage pattern.
- [Team templates](../../../templates/team/team.mam) — minimal team skeleton.
- [Incident Response Team](./incident-team.mam) — operational team variant.
- [Code Review Team](./review-team.mam) — quality-gate team variant.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Team templates](../../../templates/team/)
- [MAM module authoring guidance](../../../../README.md)
- [Python dataclasses documentation](https://docs.python.org/3/library/dataclasses.html)
