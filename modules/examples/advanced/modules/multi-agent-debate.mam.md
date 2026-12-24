---
# MAM Metadata
id: multi-agent-debate
name: Multi-Agent Debate System
version: 2.0.0
type: system

author: MAM Team

description: >
  A structured debate system where an Advocate argues FOR a proposition, an
  Opponent argues AGAINST it, and a Judge evaluates both arguments to produce
  a balanced verdict.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - agent
  - multi-agent
  - debate
  - reasoning
  - advanced

dependencies:
  - name: knowledge-graph
    version: ">=1.0.0"

capabilities:
  - argue
  - rebut
  - judge

permissions:
  filesystem:
    - read
  python:
    - sandbox
---

# Multi-Agent Debate System

## Purpose

A coordinated multi-agent system that runs a deterministic, evidence-sensitive
debate protocol. The Advocate defends the proposition, the Opponent challenges
the Advocate's argument with targeted critiques and counter-evidence, and the
Judge evaluates both sides across weighted dimensions before rendering a
balanced verdict with a written rationale.

The protocol is offline and stdlib-only. Evidence items are scored for
relevance, specificity, reliability, and clarity; arguments are built from the
highest-scoring available evidence; rebuttals identify concrete weaknesses
(overclaims, causal overreach, unsupported generalizations, weak evidence, or
off-topic points) and answer them with counter-evidence; and the Judge
aggregates multi-round arguments into dimension scores, a winner or tie, a
confidence value, and an ordered rationale.

Every stage is deterministic: the same proposition, evidence, round count and
policy always produce identical transcript entries, scores, rationale, verdict
and memory snapshots. A shared `DebateMemory` records every turn in order, and
`DebatePolicy` blocks personal attacks and controls round limits and tie
thresholds.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| proposition | string | Yes | Statement to debate; maximum 1000 characters |
| advocate_evidence | list | No | Evidence supporting the proposition; strings or objects with `text`, optional `source`, and optional `reliability` in `[0, 1]` |
| opponent_evidence | list | No | Evidence opposing the proposition; same item formats as advocate evidence |
| rounds | int | No | Number of debate rounds from 1 to policy maximum (default 2) |
| max_points | int | No | Maximum argument points, attacks, and counter-points per turn (default 3, maximum 5) |
| policy | object | No | A `DebatePolicy` instance or dictionary overriding `max_rounds`, `tie_threshold`, or `banned_terms` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| winner | string | Winning side: `advocate`, `opponent`, or `tie` |
| reasoning | string | Concise explanation of the verdict and decisive factors |
| verdict | object | Full Judge evaluation with scores, dimensions, rationale, margin, confidence and policy flags |
| round_results | list | Per-round advocate argument and opponent rebuttal dictionaries |
| transcript | list | Ordered memory entries for every argument, rebuttal and verdict |
| memory | object | Snapshot of the `DebateMemory` store including entry count and entries |
| policy | object | Effective policy allow/deny lists, round limit and tie threshold |
| diagnostics | list | Deterministic diagnostic records for edge conditions |

## Capabilities

### argue

Construct a deterministic argument supporting the proposition. Evidence items
are validated against the active policy and scored on relevance (keyword
coverage of proposition concepts), specificity (numbers, quantities, length
and citation cues), reliability (explicit caller value or cue-based estimate),
and clarity (length, hedging and overclaim balance). The highest scoring
evidence becomes a point with a claim, warrant, evidence id, metric breakdown
and supporting keywords. When no evidence is supplied or all evidence was
consumed in earlier rounds, a single reasoning or rebuttal point is emitted so
the protocol always has a structured argument to evaluate. When the previous
Opponent turn contained attacks, the Advocate records the attacked point ids
in `responds_to` and gains a small consistency bonus.

### rebut

Challenge an Advocate argument point by point. Each point is inspected for
detectable weaknesses: low evidence score, absolute language, causal
overreach, unsupported generalization, off-topic relevance, and
unsubstantiated reasoning. The strongest weaknesses become targeted attacks
with stable ids, attack types, critique text and severity-derived strengths.
Available Opponent evidence is scored in the same way as Advocate evidence and
the strongest items become counter-points with claims and warrants. A rebuttal
score combines mean attack strength and mean counter-evidence score.

### judge

Evaluate one or more rounds of Advocate arguments and Opponent rebuttals.
Both sides receive weighted dimension scores for evidence quality (30%),
logical consistency (20%), rebuttal effectiveness (20%), persuasiveness (15%)
and relevance (15%). Scores are converted to a 0-100 total, compared against
the policy tie threshold, and summarized with a winner, confidence, rationale
lines, decisive factor and policy flags. When neither side supplies verifiable
evidence, the Judge returns a tie with an explicit explanation. Judge accepts
a single argument dictionary or a list of per-round dictionaries.

## Rules

- Never use personal attacks, ad hominems, or hate speech; policy violations
  on evidence or propositions raise `DebatePolicyError`.
- Evaluate evidence objectively using deterministic scoring dimensions and
  weights documented in the verdict.
- Return a balanced verdict: a tie when the margin is within the tie threshold
  or when neither side supplies verifiable evidence.
- Preserve every round in the transcript with stable sequence numbers.
- Never access the network, write files, use randomness, or import third
  party packages.
- Validate propositions, evidence containers, item types, reliability bounds,
  round limits, point limits and policy overrides with explicit errors.
- Keep Judge reasoning consistent with the computed scores and decisive factor.
- Memory entries are copies of plain dictionaries and never leak mutable
  internal state.
- Argument and rebuttal ids are deterministic (`adv-rN-pM`, `opp-rN-aM`,
  `opp-rN-cM`) and safe to reference from later rounds.

## System Definition

module DebateSystem

type:
    system

agents:
    - Advocate
    - Opponent
    - Judge

edges:
    Advocate -> Opponent
    Opponent -> Judge

memory:
    shared: DebateMemory

policy:
    DebatePolicy

## Agent: Advocate

module Advocate

type:
    agent

role:
    Debate

goal:
    Construct the strongest possible argument in favor of the given proposition using evidence, logic, and rhetorical clarity

memory:
    shared

tools:
    - Python

handoff:
    - Opponent

## Agent: Opponent

module Opponent

type:
    agent

role:
    Debate

goal:
    Challenge the Advocate's argument by identifying logical fallacies, presenting counter-evidence, and offering alternative interpretations

memory:
    shared

tools:
    - Python

handoff:
    - Judge

## Agent: Judge

module Judge

type:
    agent

role:
    Evaluation

goal:
    Objectively evaluate both arguments on evidence quality, logical consistency, and persuasiveness to render a balanced verdict

memory:
    shared

tools:
    - Python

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
    - evaluate

## Memory: DebateMemory

module DebateMemory

type:
    memory

format:
    key-value

backend:
    sqlite

scope:
    session

ttl:
    1h

## Policy: DebatePolicy

module DebatePolicy

type:
    policy

allow:
    - python
    - debate

deny:
    - personal-attacks
    - ad-hominem
    - hate-speech

permissions:
    filesystem: read
    python: sandbox

## Workflow

```mermaid
flowchart TD
    Topic[Proposition] --> Advocate
    Advocate --> Opponent
    Opponent --> Judge
    Judge --> Verdict[Balanced Verdict]
```

## Python

```python
"""Deterministic multi-agent debate protocol with scoring and verdicts."""

from __future__ import annotations

import copy
from dataclasses import dataclass, field
import re
from typing import Any, Iterable

MAX_PROPOSITION_CHARS = 1000
MAX_EVIDENCE_ITEMS = 50
MAX_EVIDENCE_CHARS = 2000
MAX_ROUNDS = 5
MAX_POINTS = 5


class DebateError(ValueError):
    """Base error for debate protocol operations."""


class DebateInputError(DebateError):
    """Raised when debate inputs are structurally invalid."""


class DebatePolicyError(DebateError):
    """Raised when content violates the active debate policy."""


STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an",
    "and", "any", "are", "as", "at", "be", "because", "been", "before",
    "being", "below", "between", "both", "but", "by", "can", "could", "did",
    "do", "does", "doing", "down", "during", "each", "few", "for", "from",
    "further", "had", "has", "have", "having", "he", "her", "here", "hers",
    "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is",
    "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no",
    "nor", "not", "now", "of", "off", "on", "once", "only", "or", "other",
    "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should",
    "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
    "themselves", "then", "there", "these", "they", "this", "those", "through",
    "to", "too", "under", "until", "up", "very", "was", "we", "were", "what",
    "when", "where", "which", "while", "who", "whom", "why", "will", "with",
    "would", "you", "your", "yours", "yourself", "yourselves",
}
TOKEN_RE = re.compile(r"[a-z0-9]+(?:'[a-z]+)?")
NUMBER_RE = re.compile(
    r"\b\d+(?:\.\d+)?(?:\s*(?:%|percent|million|billion|thousand|people|users|cases|years?|months?|days?|times?))?\b",
    re.I,
)
CITATION_RE = re.compile(
    r"\b(?:according to|study|studies|report|reports|survey|surveys|data|research|analysis|published|measured|experiment|statistics|source|evidence)\b",
    re.I,
)
ABSOLUTE_RE = re.compile(
    r"\b(?:always|never|all|none|everyone|no one|proves?|guarantees?|impossible|must|obviously)\b",
    re.I,
)
CAUSAL_RE = re.compile(
    r"\b(?:causes?|caused|leads? to|led to|results? in|proves?|because of|due to)\b",
    re.I,
)
HEDGE_RE = re.compile(
    r"\b(?:may|might|could|suggests?|likely|often|some|tends? to|indicates?)\b",
    re.I,
)
BANNED_TERMS = (
    "idiot",
    "stupid",
    "incompetent",
    "liar",
    "moron",
    "shut up",
    "worthless",
    "hate",
)
DIMENSION_WEIGHTS = {
    "evidence_quality": 0.30,
    "logical_consistency": 0.20,
    "rebuttal_effectiveness": 0.20,
    "persuasiveness": 0.15,
    "relevance": 0.15,
}


@dataclass(frozen=True, slots=True)
class EvidenceItem:
    """A normalized evidence item with stable identifier."""

    id: str
    text: str
    source: str | None = None
    reliability: float | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize the evidence item."""
        return {
            "id": self.id,
            "text": self.text,
            "source": self.source,
            "reliability": self.reliability,
        }


@dataclass(frozen=True, slots=True)
class DebatePolicy:
    """Policy configuration controlling debate conduct and verdict thresholds."""

    allow: tuple[str, ...] = ("python", "debate")
    deny: tuple[str, ...] = ("personal-attacks", "ad-hominem", "hate-speech")
    max_rounds: int = MAX_ROUNDS
    tie_threshold: float = 0.03
    banned_terms: tuple[str, ...] = BANNED_TERMS

    def validate_text(self, text: str) -> list[str]:
        """Return banned terms found in text as whole words or phrases."""
        if not isinstance(text, str):
            raise DebateInputError("policy text must be a string")
        lowered = text.casefold()
        violations: list[str] = []
        for term in self.banned_terms:
            pattern = rf"(?<![a-z]){re.escape(term.casefold())}(?![a-z])"
            if re.search(pattern, lowered):
                violations.append(term)
        return violations

    def check_text(self, text: str) -> None:
        """Raise DebatePolicyError when text violates the policy."""
        violations = self.validate_text(text)
        if violations:
            raise DebatePolicyError(
                f"debate policy violation: disallowed term '{violations[0]}'"
            )

    def to_dict(self) -> dict[str, Any]:
        """Serialize the policy configuration."""
        return {
            "allow": list(self.allow),
            "deny": list(self.deny),
            "max_rounds": self.max_rounds,
            "tie_threshold": self.tie_threshold,
            "banned_terms": list(self.banned_terms),
        }


class DebateMemory:
    """Ordered shared memory for debate turns and verdicts."""

    def __init__(self, scope: str = "session") -> None:
        if not isinstance(scope, str) or not scope.strip():
            raise DebateInputError("memory scope must be a non-empty string")
        self.scope = scope.strip()
        self._entries: list[dict[str, Any]] = []

    def record(
        self,
        *,
        speaker: str,
        stage: str,
        content: str,
        round_number: int = 0,
        score: float | None = None,
        details: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Append a transcript entry and return a copy of it."""
        if not isinstance(speaker, str) or not speaker.strip():
            raise DebateInputError("speaker must be a non-empty string")
        if not isinstance(stage, str) or not stage.strip():
            raise DebateInputError("stage must be a non-empty string")
        if not isinstance(content, str):
            raise DebateInputError("content must be a string")
        if isinstance(round_number, bool) or not isinstance(round_number, int) or round_number < 0:
            raise DebateInputError("round_number must be a non-negative integer")
        if score is not None:
            if isinstance(score, bool) or not isinstance(score, (int, float)):
                raise DebateInputError("score must be numeric or None")
            score = round(float(score), 4)
        entry = {
            "sequence": len(self._entries) + 1,
            "round": round_number,
            "speaker": speaker.strip(),
            "stage": stage.strip(),
            "content": content.strip(),
            "score": score,
            "details": copy.deepcopy(details or {}),
        }
        self._entries.append(entry)
        return copy.deepcopy(entry)

    def transcript(self) -> list[dict[str, Any]]:
        """Return a defensive copy of all transcript entries."""
        return copy.deepcopy(self._entries)

    def snapshot(self) -> dict[str, Any]:
        """Return a serializable snapshot of the memory store."""
        return {
            "scope": self.scope,
            "entry_count": len(self._entries),
            "entries": self.transcript(),
        }

    def clear(self) -> None:
        """Remove all entries from the memory store."""
        self._entries.clear()


def _validate_proposition(proposition: Any) -> str:
    """Validate and normalize a debate proposition."""
    if not isinstance(proposition, str):
        raise DebateInputError("proposition must be a string")
    cleaned = proposition.strip()
    if not cleaned:
        raise DebateInputError("proposition must not be empty")
    if len(cleaned) > MAX_PROPOSITION_CHARS:
        raise DebateInputError(
            f"proposition exceeds {MAX_PROPOSITION_CHARS} characters"
        )
    return cleaned


def _validate_bounded_int(value: Any, name: str, low: int, high: int) -> int:
    """Validate an integer parameter within inclusive bounds."""
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise DebateInputError(f"{name} must be an integer between {low} and {high}")
    return value


def _normalize_policy(
    policy: DebatePolicy | dict[str, Any] | None,
) -> DebatePolicy:
    """Normalize a policy instance, dictionary override, or None."""
    if policy is None:
        return DebatePolicy()
    if isinstance(policy, DebatePolicy):
        normalized = policy
    elif isinstance(policy, dict):
        max_rounds = policy.get("max_rounds", MAX_ROUNDS)
        tie_threshold = policy.get("tie_threshold", 0.03)
        banned = policy.get("banned_terms", BANNED_TERMS)
        allow = policy.get("allow", ("python", "debate"))
        deny = policy.get("deny", ("personal-attacks", "ad-hominem", "hate-speech"))
        max_rounds = _validate_bounded_int(max_rounds, "policy.max_rounds", 1, MAX_ROUNDS)
        if (
            isinstance(tie_threshold, bool)
            or not isinstance(tie_threshold, (int, float))
            or not 0.0 <= float(tie_threshold) <= 0.5
        ):
            raise DebateInputError("policy.tie_threshold must be between 0.0 and 0.5")
        if not isinstance(banned, (list, tuple)) or not all(
            isinstance(item, str) and item.strip() for item in banned
        ):
            raise DebateInputError("policy.banned_terms must be a sequence of non-empty strings")
        if not isinstance(allow, (list, tuple)) or not isinstance(deny, (list, tuple)):
            raise DebateInputError("policy allow and deny must be sequences")
        normalized = DebatePolicy(
            allow=tuple(str(item) for item in allow),
            deny=tuple(str(item) for item in deny),
            max_rounds=max_rounds,
            tie_threshold=round(float(tie_threshold), 4),
            banned_terms=tuple(item.strip() for item in banned),
        )
    else:
        raise DebateInputError("policy must be a DebatePolicy, dictionary, or None")
    _validate_bounded_int(normalized.max_rounds, "policy.max_rounds", 1, MAX_ROUNDS)
    if not 0.0 <= normalized.tie_threshold <= 0.5:
        raise DebateInputError("policy.tie_threshold must be between 0.0 and 0.5")
    if not normalized.banned_terms:
        raise DebateInputError("policy.banned_terms must not be empty")
    if not normalized.allow or not normalized.deny:
        raise DebateInputError("policy allow and deny lists must not be empty")
    return normalized


def _normalize_evidence(
    items: Any,
    prefix: str,
    policy: DebatePolicy,
) -> list[EvidenceItem]:
    """Validate evidence containers and return normalized evidence items."""
    if items is None:
        return []
    if not isinstance(items, (list, tuple)):
        raise DebateInputError("evidence must be a list or tuple of items")
    if len(items) > MAX_EVIDENCE_ITEMS:
        raise DebateInputError(
            f"evidence list exceeds maximum of {MAX_EVIDENCE_ITEMS} items"
        )
    normalized: list[EvidenceItem] = []
    for index, raw in enumerate(items, start=1):
        if isinstance(raw, str):
            text = raw.strip()
            source = None
            reliability = None
        elif isinstance(raw, dict):
            raw_text = raw.get("text")
            if not isinstance(raw_text, str):
                raise DebateInputError(
                    f"evidence item {index} dictionary must include a string 'text'"
                )
            text = raw_text.strip()
            source_raw = raw.get("source")
            if source_raw is not None and not isinstance(source_raw, str):
                raise DebateInputError(
                    f"evidence item {index} 'source' must be a string or None"
                )
            source = source_raw.strip() if isinstance(source_raw, str) and source_raw.strip() else None
            reliability_raw = raw.get("reliability")
            if reliability_raw is None:
                reliability = None
            elif (
                isinstance(reliability_raw, bool)
                or not isinstance(reliability_raw, (int, float))
                or not 0.0 <= float(reliability_raw) <= 1.0
            ):
                raise DebateInputError(
                    f"evidence item {index} 'reliability' must be between 0.0 and 1.0"
                )
            else:
                reliability = round(float(reliability_raw), 4)
        else:
            raise DebateInputError(
                f"evidence item {index} must be a string or dictionary"
            )
        if not text:
            raise DebateInputError(f"evidence item {index} must not be empty")
        if len(text) > MAX_EVIDENCE_CHARS:
            raise DebateInputError(
                f"evidence item {index} exceeds {MAX_EVIDENCE_CHARS} characters"
            )
        policy.check_text(text)
        normalized.append(EvidenceItem(
            id=f"{prefix}-{index}",
            text=text,
            source=source,
            reliability=reliability,
        ))
    return normalized


def _content_tokens(text: str) -> list[str]:
    """Tokenize text and drop stopwords and single characters."""
    return [
        token for token in TOKEN_RE.findall(text.lower())
        if len(token) > 1 and token not in STOPWORDS
    ]


def _keyword_relevance(text: str, proposition: str) -> tuple[float, list[str]]:
    """Measure keyword overlap between evidence text and the proposition."""
    evidence_tokens = set(_content_tokens(text))
    proposition_tokens = set(_content_tokens(proposition))
    if not evidence_tokens or not proposition_tokens:
        return 0.15, []
    shared = sorted(evidence_tokens & proposition_tokens)
    if not shared:
        return 0.15, []
    coverage = len(shared) / max(1, len(proposition_tokens))
    density = len(shared) / max(1, len(evidence_tokens))
    score = min(1.0, 0.35 + 0.45 * coverage + 0.20 * density)
    return round(score, 4), shared


def _score_evidence(item: EvidenceItem, proposition: str) -> dict[str, Any]:
    """Compute deterministic quality metrics for one evidence item."""
    text = item.text
    words = TOKEN_RE.findall(text)
    relevance, shared = _keyword_relevance(text, proposition)
    number_hits = len(NUMBER_RE.findall(text))
    citation = bool(CITATION_RE.search(text))
    specificity = 0.35
    if number_hits:
        specificity += 0.30
    if number_hits >= 2:
        specificity += 0.10
    if len(words) >= 8:
        specificity += 0.10
    if len(words) >= 15:
        specificity += 0.05
    specificity = round(min(1.0, specificity), 4)
    if item.reliability is not None:
        reliability = round(item.reliability, 4)
    else:
        raw_reliability = 0.45
        if citation:
            raw_reliability += 0.25
        if number_hits:
            raw_reliability += 0.15
        if item.source:
            raw_reliability += 0.05
        if ABSOLUTE_RE.search(text) and not citation:
            raw_reliability -= 0.10
        reliability = round(min(1.0, max(0.1, raw_reliability)), 4)
    clarity = 0.85
    if len(words) < 4:
        clarity -= 0.25
    if len(words) > 35:
        clarity -= 0.15
    if ABSOLUTE_RE.search(text) and not HEDGE_RE.search(text):
        clarity -= 0.12
    if HEDGE_RE.search(text):
        clarity += 0.05
    clarity = round(min(1.0, max(0.2, clarity)), 4)
    total = round(
        0.35 * relevance
        + 0.25 * specificity
        + 0.25 * reliability
        + 0.15 * clarity,
        4,
    )
    return {
        "relevance": relevance,
        "specificity": specificity,
        "reliability": reliability,
        "clarity": clarity,
        "total": total,
        "shared_keywords": shared,
        "flags": {
            "numeric": bool(number_hits),
            "cited": citation,
            "absolute_language": bool(ABSOLUTE_RE.search(text)),
            "causal_language": bool(CAUSAL_RE.search(text)),
            "hedged": bool(HEDGE_RE.search(text)),
        },
    }


def _mean(values: Iterable[float]) -> float:
    """Return the rounded mean of numeric values or 0.0 when empty."""
    items = [float(value) for value in values]
    if not items:
        return 0.0
    return round(sum(items) / len(items), 4)


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    """Clamp a numeric value to an inclusive interval."""
    return max(low, min(high, value))


def _validate_max_points(value: Any) -> int:
    """Validate the maximum points parameter."""
    return _validate_bounded_int(value, "max_points", 1, MAX_POINTS)


def _validate_round_number(value: Any) -> int:
    """Validate a one-based round number."""
    return _validate_bounded_int(value, "round_number", 1, 100)


def _used_ids(values: Any) -> set[str]:
    """Validate and normalize used evidence ids."""
    if values is None:
        return set()
    if isinstance(values, str) or not isinstance(values, (list, tuple, set, frozenset)):
        raise DebateInputError("used_evidence_ids must be an iterable of evidence ids")
    result: set[str] = set()
    for value in values:
        if not isinstance(value, str) or not value.strip():
            raise DebateInputError("used_evidence_ids entries must be non-empty strings")
        result.add(value.strip())
    return result


def argue(
    proposition: str,
    evidence: list[Any] | tuple[Any, ...] | None = None,
    *,
    max_points: int = 3,
    round_number: int = 1,
    previous: dict[str, Any] | None = None,
    used_evidence_ids: Iterable[str] | None = None,
    policy: DebatePolicy | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Construct a deterministic Advocate argument for the proposition."""
    prop = _validate_proposition(proposition)
    active_policy = _normalize_policy(policy)
    active_policy.check_text(prop)
    _validate_round_number(round_number)
    limit = _validate_max_points(max_points)
    if previous is not None and not isinstance(previous, dict):
        raise DebateInputError("previous must be a rebuttal dictionary or None")
    used = _used_ids(used_evidence_ids)
    items = _normalize_evidence(evidence, "adv", active_policy)
    available = [item for item in items if item.id not in used]
    scored: list[tuple[float, int, EvidenceItem, dict[str, Any]]] = []
    for index, item in enumerate(available):
        metrics = _score_evidence(item, prop)
        scored.append((float(metrics["total"]), index, item, metrics))
    scored.sort(key=lambda entry: (-entry[0], entry[1]))
    chosen = scored[:limit]
    responds_to: list[str] = []
    if isinstance(previous, dict):
        attacks = previous.get("attacks", [])
        if isinstance(attacks, list):
            for attack in attacks:
                if isinstance(attack, dict) and isinstance(attack.get("id"), str):
                    responds_to.append(attack["id"])
    points: list[dict[str, Any]] = []
    for rank, (total, _, item, metrics) in enumerate(chosen, start=1):
        shared = metrics["shared_keywords"]
        if shared:
            warrant = (
                f"Addresses key concept(s) {', '.join(shared[:3])} and supports the proposition."
            )
        else:
            warrant = "Offers a relevant supporting consideration for the proposition."
        points.append({
            "id": f"adv-r{round_number}-p{rank}",
            "kind": "evidence",
            "evidence_id": item.id,
            "claim": item.text,
            "warrant": warrant,
            "source": item.source,
            "score": total,
            "metrics": {
                "relevance": metrics["relevance"],
                "specificity": metrics["specificity"],
                "reliability": metrics["reliability"],
                "clarity": metrics["clarity"],
            },
            "shared_keywords": list(shared),
        })
    warnings: list[str] = []
    if not points:
        if responds_to:
            points.append({
                "id": f"adv-r{round_number}-p1",
                "kind": "rebuttal",
                "evidence_id": None,
                "claim": (
                    f"Maintains that {prop} despite {len(responds_to)} challenge(s); "
                    "no new evidence remains."
                ),
                "warrant": "Restates the core position and relies on the earlier evidentiary record.",
                "source": None,
                "score": 0.42,
                "metrics": {
                    "relevance": 0.30,
                    "specificity": 0.25,
                    "reliability": 0.35,
                    "clarity": 0.80,
                },
                "shared_keywords": [],
            })
        else:
            points.append({
                "id": f"adv-r{round_number}-p1",
                "kind": "reasoning",
                "evidence_id": None,
                "claim": f"Asserts that {prop} on the basis of the stated proposition.",
                "warrant": "Provides a baseline position without supplied evidence.",
                "source": None,
                "score": 0.38,
                "metrics": {
                    "relevance": 0.30,
                    "specificity": 0.25,
                    "reliability": 0.35,
                    "clarity": 0.80,
                },
                "shared_keywords": [],
            })
    if not items:
        warnings.append("no_advocate_evidence")
    elif not available:
        warnings.append("evidence_exhausted")
    mean_score = _mean(point["score"] for point in points)
    coverage = round(min(1.0, len(points) / max(1, min(limit, 2))), 4)
    consistency_bonus = 0.05 if responds_to else 0.0
    score = round(
        min(1.0, 0.80 * mean_score + 0.15 * coverage + consistency_bonus),
        4,
    )
    return {
        "side": "advocate",
        "round": round_number,
        "proposition": prop,
        "claim": (
            f"Advocate argues that {prop} using {len(points)} point(s) in round {round_number}."
        ),
        "points": points,
        "responds_to": responds_to,
        "score": score,
        "metrics": {
            "mean_point_score": mean_score,
            "coverage": coverage,
            "evidence_count": len(items),
            "available_evidence_count": len(available),
            "responds_to_count": len(responds_to),
        },
        "warnings": warnings,
    }


def _as_argument_list(value: Any, name: str) -> list[dict[str, Any]]:
    """Normalize a single argument dictionary or list of them."""
    if isinstance(value, dict):
        return [value]
    if isinstance(value, list) and value and all(isinstance(item, dict) for item in value):
        return list(value)
    raise DebateInputError(f"{name} must be a dictionary or a non-empty list of dictionaries")


def rebut(
    proposition: str,
    advocate_argument: dict[str, Any],
    evidence: list[Any] | tuple[Any, ...] | None = None,
    *,
    max_points: int = 2,
    round_number: int = 1,
    used_evidence_ids: Iterable[str] | None = None,
    policy: DebatePolicy | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Challenge an Advocate argument with targeted attacks and counter-evidence."""
    prop = _validate_proposition(proposition)
    active_policy = _normalize_policy(policy)
    active_policy.check_text(prop)
    _validate_round_number(round_number)
    limit = _validate_max_points(max_points)
    if not isinstance(advocate_argument, dict):
        raise DebateInputError("advocate_argument must be a dictionary returned by argue")
    target_points = advocate_argument.get("points")
    if not isinstance(target_points, list) or not target_points:
        raise DebateInputError("advocate_argument must contain a non-empty 'points' list")
    used = _used_ids(used_evidence_ids)
    items = _normalize_evidence(evidence, "opp", active_policy)
    available = [item for item in items if item.id not in used]
    scored: list[tuple[float, int, EvidenceItem, dict[str, Any]]] = []
    for index, item in enumerate(available):
        metrics = _score_evidence(item, prop)
        scored.append((float(metrics["total"]), index, item, metrics))
    scored.sort(key=lambda entry: (-entry[0], entry[1]))
    attacks: list[dict[str, Any]] = []
    for point_index, point in enumerate(target_points):
        if not isinstance(point, dict):
            continue
        point_id = str(point.get("id", f"adv-point-{point_index + 1}"))
        claim_text = f"{point.get('claim', '')} {point.get('warrant', '')}".strip()
        point_score_raw = point.get("score", 0.5)
        point_score = (
            float(point_score_raw)
            if not isinstance(point_score_raw, bool)
            and isinstance(point_score_raw, (int, float))
            else 0.5
        )
        metrics = point.get("metrics") if isinstance(point.get("metrics"), dict) else {}
        specificity = float(metrics.get("specificity", 0.5) or 0.0)
        reliability = float(metrics.get("reliability", 0.5) or 0.0)
        relevance = float(metrics.get("relevance", 0.5) or 0.0)
        weaknesses: list[tuple[str, str, float]] = []
        if point_score < 0.50:
            weaknesses.append((
                "weak_evidence",
                f"Point {point_index + 1} rests on weak evidence (score {point_score:.2f}).",
                round(0.85 - point_score, 4),
            ))
        if ABSOLUTE_RE.search(claim_text):
            weaknesses.append((
                "overclaim",
                f"Point {point_index + 1} uses absolute language that overstates the evidence.",
                0.78,
            ))
        if CAUSAL_RE.search(claim_text):
            weaknesses.append((
                "causal_overreach",
                f"Point {point_index + 1} implies causation without establishing a mechanism.",
                0.72,
            ))
        if specificity < 0.45 and reliability < 0.55:
            weaknesses.append((
                "unsupported_generalization",
                f"Point {point_index + 1} lacks concrete data or a verifiable source.",
                0.68,
            ))
        if relevance < 0.35:
            weaknesses.append((
                "off_topic",
                f"Point {point_index + 1} has low relevance to the proposition.",
                0.70,
            ))
        if point.get("kind") != "evidence":
            weaknesses.append((
                "unsubstantiated",
                f"Point {point_index + 1} is a reasoning statement rather than supported evidence.",
                0.62,
            ))
        if not weaknesses:
            weaknesses.append((
                "insufficient_evidence",
                f"Point {point_index + 1} is asserted with limited substantiation.",
                0.55,
            ))
        weaknesses.sort(key=lambda item: (-item[2], item[0]))
        attack_type, critique, severity = weaknesses[0]
        strength = round(
            _clamp(0.35 + 0.45 * severity + 0.20 * (1.0 - _clamp(point_score)), 0.30, 0.95),
            4,
        )
        attacks.append({
            "id": f"opp-r{round_number}-a{len(attacks) + 1}",
            "target_point_id": point_id,
            "target_round": advocate_argument.get("round", 1),
            "attack_type": attack_type,
            "critique": critique,
            "strength": strength,
            "target_score": round(_clamp(point_score), 4),
        })
    attacks.sort(key=lambda item: (-item["strength"], item["id"]))
    attacks = attacks[:limit]
    counter_points: list[dict[str, Any]] = []
    for rank, (total, _, item, metrics) in enumerate(scored[:limit], start=1):
        shared = metrics["shared_keywords"]
        if shared:
            warrant = (
                f"Counters the proposition on {', '.join(shared[:3])} with opposing evidence."
            )
        else:
            warrant = "Offers an opposing consideration that qualifies the proposition."
        counter_points.append({
            "id": f"opp-r{round_number}-c{rank}",
            "kind": "counter_evidence",
            "evidence_id": item.id,
            "claim": item.text,
            "warrant": warrant,
            "source": item.source,
            "score": total,
            "metrics": {
                "relevance": metrics["relevance"],
                "specificity": metrics["specificity"],
                "reliability": metrics["reliability"],
                "clarity": metrics["clarity"],
            },
            "shared_keywords": list(shared),
        })
    mean_attack = _mean(attack["strength"] for attack in attacks)
    mean_counter = _mean(point["score"] for point in counter_points)
    if counter_points:
        score = round(_clamp(0.65 * mean_attack + 0.35 * mean_counter), 4)
    else:
        score = round(_clamp(0.65 * mean_attack), 4)
    warnings: list[str] = []
    if not items:
        warnings.append("no_opponent_evidence")
    elif not available:
        warnings.append("evidence_exhausted")
    if not counter_points:
        warnings.append("no_counter_evidence")
    if not attacks:
        warnings.append("no_attacks")
    summary = (
        f"Opponent raises {len(attacks)} challenge(s) with mean strength "
        f"{mean_attack:.2f} and {len(counter_points)} counter-point(s)."
    )
    return {
        "side": "opponent",
        "round": round_number,
        "proposition": prop,
        "target_round": advocate_argument.get("round", 1),
        "summary": summary,
        "attacks": attacks,
        "counter_points": counter_points,
        "score": score,
        "metrics": {
            "attack_count": len(attacks),
            "counter_point_count": len(counter_points),
            "mean_attack_strength": mean_attack,
            "mean_counter_score": mean_counter,
        },
        "warnings": warnings,
    }


def _collect_policy_violations(
    texts: list[str],
    policy: DebatePolicy,
    side: str,
) -> list[dict[str, Any]]:
    """Collect policy violations from all text snippets for one side."""
    violations: list[dict[str, Any]] = []
    for text in texts:
        for term in policy.validate_text(text):
            violations.append({"side": side, "term": term})
    return violations


def judge(
    proposition: str,
    advocate_argument: dict[str, Any] | list[dict[str, Any]],
    opponent_rebuttal: dict[str, Any] | list[dict[str, Any]],
    *,
    policy: DebatePolicy | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Evaluate debate rounds and return a balanced verdict with rationale."""
    prop = _validate_proposition(proposition)
    active_policy = _normalize_policy(policy)
    advocate_list = _as_argument_list(advocate_argument, "advocate_argument")
    opponent_list = _as_argument_list(opponent_rebuttal, "opponent_rebuttal")
    for argument in advocate_list:
        if not isinstance(argument.get("points"), list) or not argument["points"]:
            raise DebateInputError(
                "each advocate argument must contain a non-empty 'points' list"
            )
    for rebuttal in opponent_list:
        if not isinstance(rebuttal.get("attacks"), list) or not isinstance(
            rebuttal.get("counter_points"), list
        ):
            raise DebateInputError(
                "each opponent rebuttal must contain 'attacks' and 'counter_points' lists"
            )
    adv_points: list[dict[str, Any]] = []
    adv_texts: list[str] = []
    for argument in advocate_list:
        for point in argument["points"]:
            if not isinstance(point, dict):
                raise DebateInputError("advocate points must be dictionaries")
            adv_points.append(point)
            adv_texts.append(str(point.get("claim", "")))
            adv_texts.append(str(point.get("warrant", "")))
    adv_evidence_points = [point for point in adv_points if point.get("kind") == "evidence"]
    opp_attacks: list[dict[str, Any]] = []
    opp_counters: list[dict[str, Any]] = []
    opp_texts: list[str] = []
    for rebuttal in opponent_list:
        for attack in rebuttal["attacks"]:
            if not isinstance(attack, dict):
                raise DebateInputError("opponent attacks must be dictionaries")
            opp_attacks.append(attack)
            opp_texts.append(str(attack.get("critique", "")))
        for counter in rebuttal["counter_points"]:
            if not isinstance(counter, dict):
                raise DebateInputError("opponent counter_points must be dictionaries")
            opp_counters.append(counter)
            opp_texts.append(str(counter.get("claim", "")))
            opp_texts.append(str(counter.get("warrant", "")))
    adv_policy = _collect_policy_violations(adv_texts, active_policy, "advocate")
    opp_policy = _collect_policy_violations(opp_texts, active_policy, "opponent")
    policy_flags = adv_policy + opp_policy

    def metric_values(points: list[dict[str, Any]], key: str) -> list[float]:
        values: list[float] = []
        for point in points:
            metrics = point.get("metrics")
            if isinstance(metrics, dict):
                raw = metrics.get(key)
                if not isinstance(raw, bool) and isinstance(raw, (int, float)):
                    values.append(float(raw))
        return values

    def point_scores(points: list[dict[str, Any]]) -> list[float]:
        values: list[float] = []
        for point in points:
            raw = point.get("score")
            if not isinstance(raw, bool) and isinstance(raw, (int, float)):
                values.append(float(raw))
        return values

    def attack_strengths(attacks: list[dict[str, Any]]) -> list[float]:
        values: list[float] = []
        for attack in attacks:
            raw = attack.get("strength")
            if not isinstance(raw, bool) and isinstance(raw, (int, float)):
                values.append(float(raw))
        return values

    adv_evidence_scores = point_scores(adv_evidence_points)
    adv_all_scores = point_scores(adv_points)
    opp_counter_scores = point_scores(opp_counters)
    opp_attack_values = attack_strengths(opp_attacks)
    mean_attack = _mean(opp_attack_values)
    mean_counter = _mean(opp_counter_scores)
    attack_coverage = min(1.0, len(opp_attacks) / max(1, len(adv_points)))
    adv_evidence_count = len(adv_evidence_points)
    opp_evidence_count = len(opp_counters)

    adv_responded = sum(
        1 for argument in advocate_list if argument.get("responds_to")
    )
    adv_response_rate = adv_responded / max(1, len(advocate_list))

    if adv_evidence_scores:
        adv_evidence_quality = _clamp(
            0.85 * _mean(adv_evidence_scores)
            + 0.15 * min(1.0, adv_evidence_count / 2.0)
        )
    else:
        adv_evidence_quality = 0.20
    adv_logical = _clamp(
        1.0
        - 0.35 * mean_attack
        - 0.15 * attack_coverage
        + 0.10 * adv_response_rate
    ) if opp_attacks else 0.85
    if adv_policy:
        adv_logical = _clamp(adv_logical - 0.10)
    if opp_attacks and len(advocate_list) > 1:
        adv_rebuttal = _clamp(0.40 + 0.45 * adv_response_rate)
    else:
        adv_rebuttal = 0.50
    adv_clarity = _mean(metric_values(adv_points, "clarity")) or 0.40
    adv_relevance = _mean(metric_values(adv_points, "relevance")) or 0.25
    adv_persuasiveness = _clamp(adv_clarity - 0.15 * min(1, len(adv_policy)))

    if opp_counter_scores:
        opp_evidence_quality = _clamp(
            0.85 * _mean(opp_counter_scores)
            + 0.15 * min(1.0, opp_evidence_count / 2.0)
        )
    else:
        opp_evidence_quality = 0.20
    opp_overclaim_rate = (
        sum(
            1 for counter in opp_counters
            if ABSOLUTE_RE.search(
                f"{counter.get('claim', '')} {counter.get('warrant', '')}"
            )
        ) / len(opp_counters)
        if opp_counters
        else 0.0
    )
    if opp_attacks:
        opp_logical = _clamp(
            0.50 + 0.30 * mean_counter - 0.25 * opp_overclaim_rate
        )
    else:
        opp_logical = 0.40
    if opp_policy:
        opp_logical = _clamp(opp_logical - 0.10)
    opp_rebuttal = _clamp(0.60 * mean_attack + 0.40 * mean_counter) if opp_attacks else 0.30
    opp_counter_clarity = _mean(metric_values(opp_counters, "clarity"))
    if opp_counter_clarity == 0.0:
        opp_counter_clarity = 0.50
    opp_persuasiveness = _clamp(
        0.50
        + 0.25 * mean_attack
        + 0.20 * opp_counter_clarity
        - 0.15 * min(1, len(opp_policy))
    )
    opp_relevance = (
        _mean(metric_values(opp_counters, "relevance"))
        if opp_counters
        else 0.35
    )

    adv_dimensions = {
        "evidence_quality": round(adv_evidence_quality, 4),
        "logical_consistency": round(adv_logical, 4),
        "rebuttal_effectiveness": round(adv_rebuttal, 4),
        "persuasiveness": round(adv_persuasiveness, 4),
        "relevance": round(adv_relevance, 4),
    }
    opp_dimensions = {
        "evidence_quality": round(opp_evidence_quality, 4),
        "logical_consistency": round(opp_logical, 4),
        "rebuttal_effectiveness": round(opp_rebuttal, 4),
        "persuasiveness": round(opp_persuasiveness, 4),
        "relevance": round(opp_relevance, 4),
    }
    adv_raw = sum(
        adv_dimensions[name] * weight for name, weight in DIMENSION_WEIGHTS.items()
    )
    opp_raw = sum(
        opp_dimensions[name] * weight for name, weight in DIMENSION_WEIGHTS.items()
    )
    adv_total = round(adv_raw * 100, 1)
    opp_total = round(opp_raw * 100, 1)
    difference = round(adv_raw - opp_raw, 6)
    margin = round(abs(difference), 4)
    both_no_evidence = adv_evidence_count == 0 and opp_evidence_count == 0
    diagnostics: list[dict[str, str]] = []
    if both_no_evidence:
        winner = "tie"
        confidence = 0.60
    elif difference > active_policy.tie_threshold:
        winner = "advocate"
        confidence = round(min(0.95, 0.55 + abs(difference) * 2.0), 2)
    elif difference < -active_policy.tie_threshold:
        winner = "opponent"
        confidence = round(min(0.95, 0.55 + abs(difference) * 2.0), 2)
    else:
        winner = "tie"
        confidence = round(
            max(0.50, 0.75 - (margin / max(active_policy.tie_threshold, 1e-9)) * 0.25),
            2,
        )
    contributions: dict[str, float] = {
        name: (adv_dimensions[name] - opp_dimensions[name]) * weight
        for name, weight in DIMENSION_WEIGHTS.items()
    }
    if winner == "advocate":
        decisive = max(contributions, key=lambda name: (contributions[name], name))
    elif winner == "opponent":
        decisive = min(contributions, key=lambda name: (contributions[name], name))
    else:
        decisive = max(contributions, key=lambda name: (abs(contributions[name]), name))
    rationale: list[str] = [
        f"Advocate total {adv_total}/100 vs Opponent total {opp_total}/100.",
    ]
    labels = {"advocate": "Advocate", "opponent": "Opponent", "tie": "tie"}
    for name in DIMENSION_WEIGHTS:
        adv_value = adv_dimensions[name]
        opp_value = opp_dimensions[name]
        if abs(adv_value - opp_value) < 0.005:
            leader = "tie"
        elif adv_value > opp_value:
            leader = "Advocate"
        else:
            leader = "Opponent"
        rationale.append(
            f"{name.replace('_', ' ').title()}: {leader} "
            f"({adv_value:.2f} vs {opp_value:.2f})."
        )
    rationale.append(
        f"Opponent raised {len(opp_attacks)} challenge(s) with mean strength "
        f"{mean_attack:.2f}; Advocate responded in {adv_responded} round(s)."
    )
    if policy_flags:
        rationale.append(
            f"Policy flags raised for {len(policy_flags)} disallowed term occurrence(s)."
        )
    if winner == "tie":
        rationale.append(f"Decisive factor: none (margin {margin:.4f}).")
    else:
        rationale.append(
            f"Decisive factor: {decisive.replace('_', ' ')} "
            f"({adv_dimensions[decisive]:.2f} vs {opp_dimensions[decisive]:.2f})."
        )
    if both_no_evidence:
        reasoning = (
            "Neither side supplied verifiable evidence; arguments are balanced "
            f"(Advocate {adv_total} vs Opponent {opp_total}). The verdict is a tie."
        )
        diagnostics.append({
            "code": "DEBATE_NO_EVIDENCE",
            "severity": "info",
            "message": "No verifiable evidence was supplied by either side; verdict defaults to tie.",
        })
    elif winner == "tie":
        reasoning = (
            f"Neither side established a decisive advantage (Advocate {adv_total} "
            f"vs Opponent {opp_total}; margin {margin:.4f} within tie threshold "
            f"{active_policy.tie_threshold:.2f}). The verdict is a tie."
        )
    else:
        winner_total = adv_total if winner == "advocate" else opp_total
        loser_total = opp_total if winner == "advocate" else adv_total
        winner_dims = adv_dimensions if winner == "advocate" else opp_dimensions
        loser_dims = opp_dimensions if winner == "advocate" else adv_dimensions
        top_dimensions = sorted(
            [
                name for name in DIMENSION_WEIGHTS
                if abs(contributions[name]) >= 0.005
                and (
                    (winner == "advocate" and contributions[name] > 0)
                    or (winner == "opponent" and contributions[name] < 0)
                )
            ],
            key=lambda name: (-abs(contributions[name]), name),
        )
        top_names = top_dimensions[:2] or [decisive]
        strengths = "; ".join(
            f"{name.replace('_', ' ')} ({winner_dims[name]:.2f} vs {loser_dims[name]:.2f})"
            for name in top_names
        )
        reasoning = (
            f"{labels[winner]} prevails with {winner_total} vs {loser_total} "
            f"(margin {margin:.4f}). Strongest factors: {strengths}."
        )
    if policy_flags:
        diagnostics.append({
            "code": "DEBATE_POLICY_FLAG",
            "severity": "warning",
            "message": f"{len(policy_flags)} policy violation(s) detected during evaluation.",
        })
    return {
        "proposition": prop,
        "winner": winner,
        "reasoning": reasoning,
        "rationale": rationale,
        "confidence": confidence,
        "margin": margin,
        "decisive_factor": decisive,
        "scores": {
            "advocate": {
                "total": adv_total,
                "raw": round(adv_raw, 4),
                "dimensions": adv_dimensions,
            },
            "opponent": {
                "total": opp_total,
                "raw": round(opp_raw, 4),
                "dimensions": opp_dimensions,
            },
        },
        "weights": dict(DIMENSION_WEIGHTS),
        "policy": {
            "allow": list(active_policy.allow),
            "deny": list(active_policy.deny),
            "max_rounds": active_policy.max_rounds,
            "tie_threshold": active_policy.tie_threshold,
            "violations": policy_flags,
        },
        "evidence_summary": {
            "advocate": {
                "points": len(adv_points),
                "evidence_points": adv_evidence_count,
            },
            "opponent": {
                "attacks": len(opp_attacks),
                "counter_points": opp_evidence_count,
            },
        },
        "diagnostics": diagnostics,
    }


def run_debate(
    proposition: str,
    advocate_evidence: list[Any] | tuple[Any, ...] | None = None,
    opponent_evidence: list[Any] | tuple[Any, ...] | None = None,
    *,
    rounds: int = 2,
    max_points: int = 3,
    policy: DebatePolicy | dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run a complete multi-round debate and return verdict, transcript and memory."""
    prop = _validate_proposition(proposition)
    active_policy = _normalize_policy(policy)
    active_policy.check_text(prop)
    round_count = _validate_bounded_int(rounds, "rounds", 1, active_policy.max_rounds)
    point_limit = _validate_max_points(max_points)
    _normalize_evidence(advocate_evidence, "adv", active_policy)
    _normalize_evidence(opponent_evidence, "opp", active_policy)
    memory = DebateMemory(scope="session")
    used_advocate: set[str] = set()
    used_opponent: set[str] = set()
    advocate_arguments: list[dict[str, Any]] = []
    opponent_rebuttals: list[dict[str, Any]] = []
    round_results: list[dict[str, Any]] = []
    last_opponent: dict[str, Any] | None = None
    for round_index in range(1, round_count + 1):
        advocate_result = argue(
            prop,
            advocate_evidence,
            max_points=point_limit,
            round_number=round_index,
            previous=last_opponent,
            used_evidence_ids=used_advocate,
            policy=active_policy,
        )
        for point in advocate_result["points"]:
            if point.get("evidence_id"):
                used_advocate.add(str(point["evidence_id"]))
        memory.record(
            speaker="Advocate",
            stage="argument",
            content=advocate_result["claim"],
            round_number=round_index,
            score=advocate_result["score"],
            details={
                "points": len(advocate_result["points"]),
                "responds_to": list(advocate_result["responds_to"]),
            },
        )
        opponent_result = rebut(
            prop,
            advocate_result,
            opponent_evidence,
            max_points=point_limit,
            round_number=round_index,
            used_evidence_ids=used_opponent,
            policy=active_policy,
        )
        for counter in opponent_result["counter_points"]:
            if counter.get("evidence_id"):
                used_opponent.add(str(counter["evidence_id"]))
        memory.record(
            speaker="Opponent",
            stage="rebuttal",
            content=opponent_result["summary"],
            round_number=round_index,
            score=opponent_result["score"],
            details={
                "attacks": len(opponent_result["attacks"]),
                "counter_points": len(opponent_result["counter_points"]),
            },
        )
        advocate_arguments.append(advocate_result)
        opponent_rebuttals.append(opponent_result)
        round_results.append({
            "round": round_index,
            "advocate": advocate_result,
            "opponent": opponent_result,
        })
        last_opponent = opponent_result
    verdict = judge(prop, advocate_arguments, opponent_rebuttals, policy=active_policy)
    memory.record(
        speaker="Judge",
        stage="verdict",
        content=verdict["reasoning"],
        round_number=round_count,
        score=verdict["confidence"],
        details={
            "winner": verdict["winner"],
            "advocate_total": verdict["scores"]["advocate"]["total"],
            "opponent_total": verdict["scores"]["opponent"]["total"],
        },
    )
    return {
        "proposition": prop,
        "rounds": round_count,
        "winner": verdict["winner"],
        "reasoning": verdict["reasoning"],
        "verdict": verdict,
        "round_results": round_results,
        "transcript": memory.transcript(),
        "memory": memory.snapshot(),
        "policy": {
            "allow": list(active_policy.allow),
            "deny": list(active_policy.deny),
            "max_rounds": active_policy.max_rounds,
            "tie_threshold": active_policy.tie_threshold,
        },
        "diagnostics": verdict["diagnostics"],
    }
```

## Tests

### Input

```yaml
proposition: AI will transform work
```

### Expected

```yaml
winner: tie
```

```python
from contextlib import contextmanager


@contextmanager
def _raises(expected: type[BaseException]):
    try:
        yield
    except expected:
        return
    raise AssertionError(f"expected {expected.__name__} to be raised")


def test_argue_ranks_evidence_and_limits_points():
    proposition = "Remote work improves productivity"
    evidence = [
        "Remote work is good.",
        {
            "text": "According to a 2023 study of 400 knowledge workers, remote work increased productivity by 18%.",
            "source": "Workplace Report",
            "reliability": 0.9,
        },
        {
            "text": "A 2022 survey of 150 managers reported that remote work improved retention by 12%.",
            "source": "Management Survey",
        },
    ]
    argument = argue(proposition, evidence, max_points=2)
    assert argument["side"] == "advocate"
    assert argument["round"] == 1
    assert len(argument["points"]) == 2
    assert argument["points"][0]["evidence_id"] == "adv-2"
    assert argument["points"][0]["score"] > argument["points"][1]["score"]
    assert argument["points"][0]["metrics"]["specificity"] > 0.7
    assert "productivity" in argument["points"][0]["shared_keywords"]
    assert argument["points"][0]["id"] == "adv-r1-p1"
    assert 0.0 <= argument["score"] <= 1.0
    assert argument["warnings"] == []


def test_argue_without_evidence_and_with_used_ids():
    empty = argue("AI will transform work")
    assert len(empty["points"]) == 1
    assert empty["points"][0]["kind"] == "reasoning"
    assert empty["warnings"] == ["no_advocate_evidence"]
    assert 0.0 < empty["score"] < 1.0
    exhausted = argue(
        "AI will transform work",
        ["A 2023 study of 200 teams found AI reduced review time by 30%."],
        round_number=2,
        used_evidence_ids=["adv-1"],
    )
    assert exhausted["points"][0]["kind"] == "reasoning"
    assert exhausted["warnings"] == ["evidence_exhausted"]
    responding = argue(
        "AI will transform work",
        ["A 2023 study of 200 teams found AI reduced review time by 30%."],
        round_number=2,
        previous={"attacks": [{"id": "opp-r1-a1"}]},
        used_evidence_ids=["adv-1"],
    )
    assert responding["points"][0]["kind"] == "rebuttal"
    assert responding["responds_to"] == ["opp-r1-a1"]


def test_rebut_attacks_and_counter_evidence():
    advocate_argument = argue(
        "Remote work improves productivity",
        ["Remote work is always perfect for everyone."],
    )
    rebuttal = rebut(
        "Remote work improves productivity",
        advocate_argument,
        [
            {
                "text": "A 2024 survey of 1,200 managers found that 32% reported collaboration challenges.",
                "source": "Annual Survey",
            }
        ],
    )
    assert rebuttal["side"] == "opponent"
    assert len(rebuttal["attacks"]) == 1
    attack = rebuttal["attacks"][0]
    assert attack["target_point_id"] == "adv-r1-p1"
    assert attack["attack_type"] in {
        "overclaim",
        "unsupported_generalization",
        "weak_evidence",
        "insufficient_evidence",
    }
    assert attack["critique"]
    assert 0.0 < attack["strength"] <= 1.0
    assert len(rebuttal["counter_points"]) == 1
    assert rebuttal["counter_points"][0]["evidence_id"] == "opp-1"
    assert 0.0 < rebuttal["score"] <= 1.0
    assert "challenge" in rebuttal["summary"].lower()


def test_rebut_validates_argument_and_evidence():
    argument = argue("Remote work improves productivity", ["A 2023 study measured 12% gains."])
    with _raises(DebateInputError):
        rebut("Remote work improves productivity", {"points": []}, ["counter"])
    with _raises(DebateInputError):
        rebut("Remote work improves productivity", "not a dict", ["counter"])  # type: ignore[arg-type]
    with _raises(DebateInputError):
        rebut("Remote work improves productivity", argument, [{"source": "missing text"}])
    no_counter = rebut("Remote work improves productivity", argument)
    assert no_counter["counter_points"] == []
    assert "no_counter_evidence" in no_counter["warnings"]


def test_judge_stronger_evidence_side_wins():
    proposition = "Remote work improves productivity"
    advocate_ev = [
        {
            "text": "A 2024 controlled study of 500 employees found remote work increased productivity by 18%.",
            "source": "Journal of Work",
            "reliability": 0.9,
        }
    ]
    opponent_ev = ["Remote work is bad."]
    adv = argue(proposition, advocate_ev)
    opp = rebut(proposition, adv, opponent_ev)
    verdict = judge(proposition, adv, opp)
    assert verdict["winner"] == "advocate"
    assert verdict["scores"]["advocate"]["total"] > verdict["scores"]["opponent"]["total"]
    assert verdict["scores"]["advocate"]["dimensions"]["evidence_quality"] > 0.5
    assert verdict["confidence"] >= 0.55
    assert verdict["rationale"]
    assert "Advocate total" in verdict["rationale"][0]
    assert set(verdict["weights"]) == {
        "evidence_quality",
        "logical_consistency",
        "rebuttal_effectiveness",
        "persuasiveness",
        "relevance",
    }

    weak_adv = argue(proposition, ["Remote work is good."])
    strong_opp = rebut(
        proposition,
        weak_adv,
        [
            {
                "text": "A 2023 report analyzed 2,000 teams and found a 25% rise in missed deadlines for fully remote teams.",
                "source": "Operations Review",
                "reliability": 0.9,
            }
        ],
    )
    opponent_verdict = judge(proposition, weak_adv, strong_opp)
    assert opponent_verdict["winner"] == "opponent"
    assert opponent_verdict["scores"]["opponent"]["total"] > opponent_verdict["scores"]["advocate"]["total"]


def test_judge_no_evidence_is_tie_and_accepts_lists():
    proposition = "AI will transform work"
    round_one = argue(proposition)
    first_rebuttal = rebut(proposition, round_one)
    tie = judge(proposition, round_one, first_rebuttal)
    assert tie["winner"] == "tie"
    assert "Neither side supplied verifiable evidence" in tie["reasoning"]
    assert tie["diagnostics"][0]["code"] == "DEBATE_NO_EVIDENCE"
    round_two = argue(proposition, round_number=2, previous=first_rebuttal)
    second_rebuttal = rebut(proposition, round_two, round_number=2)
    multi = judge(proposition, [round_one, round_two], [first_rebuttal, second_rebuttal])
    assert multi["evidence_summary"]["advocate"]["points"] == 2
    assert multi["evidence_summary"]["opponent"]["attacks"] >= 1
    assert multi["winner"] in {"advocate", "opponent", "tie"}


def test_run_debate_rounds_transcript_and_memory():
    result = run_debate(
        "Remote work improves productivity",
        ["A 2023 study of 500 employees found productivity rose 18%."],
        ["A 2024 survey of 300 managers reported a 12% decline in team cohesion."],
        rounds=2,
    )
    assert result["rounds"] == 2
    assert result["winner"] in {"advocate", "opponent", "tie"}
    assert result["reasoning"]
    assert len(result["round_results"]) == 2
    assert [entry["round"] for entry in result["round_results"]] == [1, 2]
    assert result["round_results"][1]["advocate"]["responds_to"]
    transcript = result["transcript"]
    assert [entry["speaker"] for entry in transcript] == [
        "Advocate", "Opponent", "Advocate", "Opponent", "Judge",
    ]
    assert [entry["sequence"] for entry in transcript] == [1, 2, 3, 4, 5]
    assert transcript[-1]["stage"] == "verdict"
    assert result["memory"]["entry_count"] == 5
    assert result["memory"]["entries"] == transcript
    assert result["policy"]["allow"] == ["python", "debate"]
    assert "hate-speech" in result["policy"]["deny"]


def test_run_debate_default_is_tie_and_deterministic():
    first = run_debate("AI will transform work")
    second = run_debate("AI will transform work")
    assert first["winner"] == "tie"
    assert first["reasoning"] == second["reasoning"]
    assert first == second
    single = run_debate("AI will transform work", rounds=1)
    assert single["rounds"] == 1
    assert len(single["transcript"]) == 3
    with _raises(DebateInputError):
        run_debate("AI will transform work", rounds=2, policy=DebatePolicy(max_rounds=1))


def test_policy_rejects_personal_attacks_and_memory_copies():
    policy = DebatePolicy()
    assert policy.validate_text("The opponent is an idiot.") == ["idiot"]
    assert policy.validate_text("A calm evidence-based argument.") == []
    with _raises(DebatePolicyError):
        argue("Remote work improves productivity", ["My opponent is an idiot."])
    with _raises(DebatePolicyError):
        run_debate("Remote work improves productivity", ["A study shows 20% gains."], ["Only a moron disagrees."])
    custom = DebatePolicy(max_rounds=2, tie_threshold=0.05)
    result = run_debate(
        "Remote work improves productivity",
        ["A 2023 study measured 18% productivity growth across 500 employees."],
        ["A 2024 survey of 300 managers found 12% lower cohesion."],
        rounds=2,
        policy=custom,
    )
    assert result["policy"]["tie_threshold"] == 0.05
    assert result["policy"]["max_rounds"] == 2
    memory = DebateMemory(scope="test")
    entry = memory.record(
        speaker="Advocate",
        stage="argument",
        content="Point one",
        round_number=1,
        score=0.6,
        details={"points": 1},
    )
    assert entry["sequence"] == 1
    snapshot = memory.snapshot()
    snapshot["entries"][0]["content"] = "mutated"
    assert memory.transcript()[0]["content"] == "Point one"
    memory.clear()
    assert memory.transcript() == []


def test_input_validation_ranges_and_policy_flags():
    with _raises(DebateInputError):
        argue("")
    with _raises(DebateInputError):
        argue(None)  # type: ignore[arg-type]
    with _raises(DebateInputError):
        argue("x" * 1001)
    with _raises(DebateInputError):
        argue("AI will transform work", "not a list")
    with _raises(DebateInputError):
        argue("AI will transform work", [""])
    with _raises(DebateInputError):
        argue("AI will transform work", [{"text": "evidence", "reliability": 2.0}])
    with _raises(DebateInputError):
        argue("AI will transform work", max_points=0)
    with _raises(DebateInputError):
        argue("AI will transform work", round_number=True)  # type: ignore[arg-type]
    with _raises(DebateInputError):
        judge("AI will transform work", {"points": []}, {"attacks": [], "counter_points": []})
    forged = {
        "points": [{
            "id": "adv-1",
            "kind": "evidence",
            "claim": "This is an always-true claim and a stupid remark.",
            "warrant": "warrant",
            "score": 0.7,
            "metrics": {"relevance": 0.5, "specificity": 0.5, "reliability": 0.5, "clarity": 0.8},
        }]
    }
    forged_rebuttal = {"attacks": [], "counter_points": []}
    flagged = judge("AI will transform work", forged, forged_rebuttal)
    assert flagged["policy"]["violations"]
    assert any(item["code"] == "DEBATE_POLICY_FLAG" for item in flagged["diagnostics"])
    with _raises(DebateInputError):
        _normalize_policy({"tie_threshold": 0.9})
```

## Examples

### Construct an Advocate argument

```python
argument = argue(
    "Remote work improves productivity",
    [
        {
            "text": "According to a 2023 study of 400 workers, remote work raised productivity by 18%.",
            "source": "Workplace Report",
            "reliability": 0.9,
        }
    ],
)
print(argument["points"][0]["score"], argument["points"][0]["metrics"]["specificity"])
print(argument["claim"])
```

```text
0.8266 0.85
Advocate argues that Remote work improves productivity using 1 point(s) in round 1.
```

### Rebut an argument

```python
rebuttal = rebut(
    "Remote work improves productivity",
    argue("Remote work improves productivity", ["Remote work is always perfect."]),
    ["A 2024 survey of 1,200 managers found that 32% reported collaboration challenges."],
)
print(rebuttal["attacks"][0]["attack_type"], rebuttal["attacks"][0]["strength"])
print(rebuttal["counter_points"][0]["evidence_id"], rebuttal["score"])
```

```text
overclaim 0.7968
opp-1 0.7297
```

### Run a full debate and inspect the verdict

```python
result = run_debate(
    "Remote work improves productivity",
    ["A 2023 study of 500 employees found productivity rose 18%."],
    ["A 2024 survey of 300 managers reported a 12% decline in team cohesion."],
    rounds=2,
)
print(result["winner"], result["verdict"]["scores"]["advocate"]["total"], result["verdict"]["scores"]["opponent"]["total"])
print(len(result["transcript"]), result["memory"]["entry_count"])
print(result["reasoning"])
```

```text
advocate 64.5 59.7
5 5
Advocate prevails with 64.5 vs 59.7 (margin 0.0471). Strongest factors: relevance (0.39 vs 0.15); evidence quality (0.69 vs 0.59).
```

### No evidence produces a balanced tie

```python
result = run_debate("AI will transform work")
print(result["winner"])
print(result["reasoning"])
print([entry["speaker"] for entry in result["transcript"]])
```

```text
tie
Neither side supplied verifiable evidence; arguments are balanced (Advocate 47.5 vs Opponent 42.6). The verdict is a tie.
['Advocate', 'Opponent', 'Advocate', 'Opponent', 'Judge']
```

## Conformance

- [ ] `argue` validates proposition, evidence, point limits, round numbers and policy.
- [ ] Evidence scoring uses relevance, specificity, reliability and clarity weights.
- [ ] `argue` ranks available evidence and respects `used_evidence_ids`.
- [ ] `argue` emits deterministic point ids `adv-rN-pM`.
- [ ] `rebut` identifies concrete weaknesses and produces targeted attacks.
- [ ] `rebut` pairs attacks with deterministic counter-evidence points.
- [ ] `rebut` respects `max_points` and evidence exclusion lists.
- [ ] `judge` accepts single argument dictionaries or per-round lists.
- [ ] Judge dimensions match the documented five weights and sum to 1.0.
- [ ] Judge totals are on a 0-100 scale and winner respects the tie threshold.
- [ ] No verifiable evidence on both sides always yields a tie.
- [ ] Policy violations raise `DebatePolicyError` on input and are flagged by Judge on forged arguments.
- [ ] `run_debate` records every round in order in transcript and memory.
- [ ] Transcript sequence numbers start at 1 and end with a Judge verdict entry.
- [ ] Memory snapshots are defensive copies and `clear` empties entries.
- [ ] Identical inputs reproduce identical results, scores, rationale and transcript.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| non-string or empty proposition | `DebateInputError: proposition must not be empty` / `must be a string` | pass a non-empty string |
| oversized proposition | `DebateInputError: proposition exceeds 1000 characters` | shorten the proposition |
| evidence not a list | `DebateInputError: evidence must be a list or tuple of items` | pass a list of strings or dictionaries |
| evidence item missing text | `DebateInputError: evidence item N dictionary must include a string 'text'` | add a `text` field |
| invalid reliability | `DebateInputError: evidence item N 'reliability' must be between 0.0 and 1.0` | use a value in `[0, 1]` |
| empty evidence item | `DebateInputError: evidence item N must not be empty` | provide meaningful evidence text |
| policy term in evidence | `DebatePolicyError: debate policy violation` | remove personal attacks or hate speech |
| too many rounds | `DebateInputError: rounds must be an integer between 1 and 5` | use 1 to policy max rounds |
| invalid max points | `DebateInputError: max_points must be an integer between 1 and 5` | use 1 to 5 |
| invalid rebuttal argument | `DebateInputError: advocate_argument must contain a non-empty 'points' list` | pass the dictionary returned by `argue` |
| no evidence on both sides | diagnostic `DEBATE_NO_EVIDENCE`; `winner=tie` | supply evidence for at least one side |
| forged content with banned terms | diagnostic `DEBATE_POLICY_FLAG` | remove disallowed language from arguments |
| invalid policy override | `DebateInputError: policy.tie_threshold must be between 0.0 and 0.5` | correct the policy dictionary |
| invalid used ids | `DebateInputError: used_evidence_ids must be an iterable of evidence ids` | pass a list or set of string ids |
| invalid memory record | `DebateInputError: speaker must be a non-empty string` | supply speaker, stage and content |

## Quick Reference

- Entry points: `argue`, `rebut`, `judge`, `run_debate`.
- Support types: `EvidenceItem`, `DebatePolicy`, `DebateMemory`.
- Exceptions: `DebateError`, `DebateInputError`, `DebatePolicyError`.
- Argument keys: `side`, `round`, `proposition`, `claim`, `points`, `responds_to`, `score`, `metrics`, `warnings`.
- Rebuttal keys: `side`, `round`, `proposition`, `target_round`, `summary`, `attacks`, `counter_points`, `score`, `metrics`, `warnings`.
- Verdict keys: `winner`, `reasoning`, `rationale`, `confidence`, `margin`, `decisive_factor`, `scores`, `weights`, `policy`, `evidence_summary`, `diagnostics`.
- Debate keys: `proposition`, `rounds`, `winner`, `reasoning`, `verdict`, `round_results`, `transcript`, `memory`, `policy`, `diagnostics`.
- Dimension weights: evidence quality 0.30, logical consistency 0.20, rebuttal effectiveness 0.20, persuasiveness 0.15, relevance 0.15.
- Default rounds: 2; maximum rounds: 5; default tie threshold: 0.03.
- Point id patterns: `adv-rN-pM`, `opp-rN-aM`, `opp-rN-cM`.
- Policy allow: `python`, `debate`; deny: `personal-attacks`, `ad-hominem`, `hate-speech`.

## Related Modules

- `knowledge-graph` — upstream entity and relationship extraction for structured propositions.
- `monitoring-agent` — observes system metrics and alerts; complementary evidence source.
- `research-agent` — multi-agent planning and evidence gathering pipeline.
- `system` — advanced project entry that composes the debate module.

## References

- MAM specification: `spec/SPEC.md`
- MAM system grammar: `spec/grammar/system-grammar.bnf`
- MAM full design notes: `plan-doc/full-mam.md`
- Advanced project overview: `modules/examples/advanced/README.md`
- Python standard library: `dataclasses`, `re`, `copy`, `typing`
