---
# MAM Metadata
id: example-fact-memory
name: Semantic Fact Memory
version: 2.0.0
type: memory

author: MAM Team

description: >
  Deterministic semantic fact store for scoped subject-predicate-value
  assertions: normalized identifiers, typed scalar values, confidence scores,
  revisioned deduplication, absolute TTL expiry, bounded retention with
  confidence-first eviction, sensitive-key refusal, filtered queries, explicit
  retraction, and confidence reporting under an injected clock offline.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - memory
  - semantic
  - facts
  - confidence

dependencies: []

capabilities:
  - assert_fact
  - query_facts
  - retract_fact
  - confidence_report

permissions:
  filesystem:
    - read
---

# Semantic Fact Memory

## Purpose

Semantic Fact Memory stores what is believed to be true about entities in a
session as `(subject, predicate, value)` facts with a calibrated confidence
score between `0.0` and `1.0`. It supports knowledge captured from users,
tools, or documents, deduplicates repeated assertions of the same triple by
updating the existing fact in place with a higher revision, and exposes
filtered queries plus aggregate confidence reporting so callers can reason
about how reliable their knowledge is.

The store is deterministic and offline. A zero-argument clock callable is
injected at construction, and every time-dependent capability reads only that
callable. Facts are immutable frozen dataclasses, values are restricted to
immutable JSON scalars (`str`, `bool`, `int`, finite `float`), sensitive
substrings are refused before the clock is read, and expiry is absolute.
Retention is bounded per session: when full, the store evicts expired facts
first and then the lowest-confidence fact, breaking ties by oldest update time
and lowest fact identifier. No filesystem writes, network calls, environment
reads, or global mutable state are used.

Identifiers and values are normalized deterministically: subjects, predicates,
and sources are stripped and lowercased; value types are preserved so `True`,
`1`, `1.0`, `"1"`, and `"true"` remain distinct facts. The module never
interprets fact values as instructions and never guesses transitive
relationships.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| session_id | string | Yes | Non-empty session identifier up to 128 characters, no NUL |
| subject | string | Yes | Entity identifier normalized to lowercase, `[a-z][a-z0-9_.:-]{0,127}` |
| predicate | string | Yes | Relation identifier normalized to lowercase, same pattern as subject |
| value | any | Yes | Non-empty string up to 512 chars, boolean, integer, or finite float |
| confidence | number | No | Finite number from 0.0 through 1.0, defaults to 1.0 |
| source | string | No | Origin label normalized to lowercase, defaults to `user`, max 64 chars |
| ttl | number | No | Positive finite seconds up to one year, defaults to 2,592,000 |
| clock | object | Yes | Zero-argument callable returning a finite number of seconds |
| max_facts | number | No | Per-session live cap, integer from 1 through 100,000, defaults to 512 |
| min_confidence | number | No | Query threshold from 0.0 through 1.0, defaults to 0.0 |
| limit | number | No | Optional positive integer cap on returned facts |
| fact_id | number | No | Monotonic identifier targeted by `retract_fact` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| stored | boolean | `True` only when the fact was asserted or updated |
| fact_id | number | Monotonic fact identifier, `0` on refusal or missing retraction |
| revision | number | Per-fact revision starting at 1, `0` on refusal |
| replaced | boolean | `True` when an identical triple updated an existing live fact |
| evicted_ids | array | Fact identifiers evicted on capacity overflow, in order |
| expired_removed | number | Expired facts lazily removed by the operation |
| reason | string | Empty on success, otherwise `blocked_key:<key>`, `not_found`, or `expired` |
| diagnostics | array | Structured trace strings for the assertion decision |
| matches | array | Frozen `Fact` records matching a query, ranked deterministic order |
| total_live | number | Live facts in the session after lazy expiration |
| matched_total | number | Facts matching filters before the optional limit slice |
| truncated | boolean | `True` when `limit` hid additional matching facts |
| retracted | boolean | `True` when `retract_fact` removed a live fact |
| expired | boolean | `True` when the targeted fact was expired and removed |
| total_facts | number | Live facts counted by `confidence_report` |
| mean_confidence | number | Arithmetic mean confidence or `None` when empty |
| min_confidence | number | Minimum confidence or `None` when empty |
| max_confidence | number | Maximum confidence or `None` when empty |
| high_confidence | number | Count of facts with confidence at least 0.8 |
| medium_confidence | number | Count of facts from 0.5 through 0.8 exclusive |
| low_confidence | number | Count of facts below 0.5 |

## Capabilities

### assert_fact

Validate session, subject, predicate, scalar value, confidence, TTL, and
source; refuse blocked sensitive substrings before reading the clock; lazily
purge expired facts in the target session; then either update an existing live
fact with the same normalized triple by incrementing its revision, replacing
confidence and source, and resetting its deadline, or insert a new fact after
evicting a victim when the session is at capacity. New and updated facts return
`stored=True` with a structured `AssertFactResult`.

### query_facts

Lazily purge expired facts in one session and return live facts filtered by
optional normalized `subject`, optional normalized `predicate`, and
`min_confidence`, where matches require `confidence >= min_confidence`. Results
are sorted by subject, predicate, confidence descending, then fact id; an
optional limit returns the first `limit` ranked matches and sets `truncated`.
Reports total live facts, matched count before truncation, and expired count.

### retract_fact

Validate the session and positive integer fact identifier, read the clock, and
remove the matching fact if it belongs to that session. A live fact returns
`retracted=True, expired=False`; an expired fact is removed and returns
`retracted=False, expired=True, reason="expired"`; an unknown identifier or one
owned by another session returns both flags false with `reason="not_found"`.
Other facts in the session are untouched.

### confidence_report

Lazily purge expired facts in one session and return a frozen
`ConfidenceReport` summarizing live facts: total count, arithmetic mean, minimum
and maximum confidence (all `None` or zero when empty), counts in high
(`>= 0.8`), medium (`>= 0.5` and `< 0.8`), and low (`< 0.5`) buckets, plus the
number of expired facts removed by the call.

## Rules

- `session_id` is a non-empty, non-whitespace string without NUL bytes and at
  most 128 characters; sessions are matched exactly.
- `subject` and `predicate` are stripped and lowercased, then must match
  `^[a-z][a-z0-9_.:-]{0,127}$`; non-strings raise `TypeError` and malformed
  identifiers raise `ValueError`.
- `source` is stripped and lowercased, then must match
  `^[a-z0-9][a-z0-9_.:-]{0,63}$`; the default is `user`.
- `value` must be a non-empty string up to 512 characters, a boolean, an
  integer, or a finite float. Lists, dicts, tuples, sets, `None`, and arbitrary
  objects raise `TypeError`; NaN, infinity, empty strings, and overlong strings
  raise `ValueError`. Values are stored by value and never mutated.
- `confidence`, `min_confidence`, and report inputs must be finite numbers from
  `0.0` through `1.0`, excluding booleans; wrong types raise `TypeError` and
  out-of-range values raise `ValueError`.
- Sensitive blocking scans the fixed order `password`, `token`, `api_key`,
  `secret` case-insensitively across normalized subject, predicate, source, and
  the canonical JSON text of the value. Refusal returns `stored=False`,
  `reason=blocked_key:<key>`, omits the sensitive value from the result,
  performs no clock read, and leaves state and identifiers unchanged.
- Deduplication is exact on `(session_id, subject, predicate, canonical value)`;
  an identical live triple updates in place with `replaced=True`, preserves
  `fact_id` and `asserted_at`, increments `revision`, replaces confidence and
  source, and resets `expires_at` from the current clock.
- Default TTL is 2,592,000 seconds (30 days); per-assert `ttl` overrides it. TTL
  must be finite, greater than zero, and at most 31,536,000 seconds.
- Expiry is absolute: a fact is live strictly while `now < expires_at`; reads,
  retractions, and reports remove expired facts lazily and report counts.
- Capacity defaults to 512 live facts per session. Inserting a new triple at
  capacity evicts the live fact with the lowest confidence, then oldest
  `updated_at`, then lowest `fact_id`. Updates never evict.
- Fact identifiers increase monotonically across all sessions and are never
  reused. Query ordering is `(subject, predicate, -confidence, fact_id)`.
- Confidence buckets are exact: high `c >= 0.8`, medium `0.5 <= c < 0.8`, low
  `c < 0.5`; report mean is `sum(confidences) / total_facts`.
- No network access, filesystem writes, environment reads, global mutable
  state, or interpretation of fact values as instructions occurs.

## Workflow

```mermaid
flowchart TD
    A[assert_fact session subject predicate value confidence ttl source] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C{blocked substring in identifiers or value}
    C -->|yes| R[return stored false reason blocked_key]
    C -->|no| D[read injected clock]
    D --> E[purge expired facts in target session]
    E --> F{identical live triple exists}
    F -->|yes| G[update in place increment revision reset deadline]
    F -->|no| H{at max_facts}
    H -->|yes| I[evict lowest confidence oldest update lowest id]
    H -->|no| J[allocate next fact_id revision 1]
    I --> J
    G --> K[return AssertFactResult]
    J --> K
    L[query_facts session filters] --> M[read clock purge expired filter rank slice]
    M --> N[return QueryFactsResult]
    O[retract_fact session fact_id] --> P[read clock remove live or expired return flags]
    Q[confidence_report session] --> S[read clock purge expired compute summary buckets]
    S --> T[return ConfidenceReport]
```

## Python

```python
"""Deterministic semantic fact memory with confidence (stdlib only)."""

import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable

BLOCKED_KEYS = ("password", "token", "api_key", "secret")
DEFAULT_TTL_SECONDS = 2_592_000.0
MAX_TTL_SECONDS = 31_536_000.0
DEFAULT_MAX_FACTS = 512
MIN_MAX_FACTS = 1
MAX_FACTS_LIMIT = 100_000
MAX_SESSION_LENGTH = 128
MAX_STRING_VALUE_LENGTH = 512
IDENTIFIER_PATTERN = re.compile(r"^[a-z][a-z0-9_.:-]{0,127}$")
SOURCE_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_.:-]{0,63}$")
HIGH_CONFIDENCE = 0.8
MEDIUM_CONFIDENCE = 0.5


def _validate_session_id(session_id: Any) -> str:
    if not isinstance(session_id, str):
        raise TypeError("session_id must be a string")
    if session_id.strip() == "":
        raise ValueError("session_id must be a non-empty string")
    if "\x00" in session_id:
        raise ValueError("session_id must not contain NUL characters")
    if len(session_id) > MAX_SESSION_LENGTH:
        raise ValueError(
            f"session_id must be at most {MAX_SESSION_LENGTH} characters"
        )
    return session_id


def _validate_identifier(raw: Any, label: str) -> str:
    if not isinstance(raw, str):
        raise TypeError(f"{label} must be a string")
    normalized = raw.strip().lower()
    if not IDENTIFIER_PATTERN.fullmatch(normalized):
        raise ValueError(
            f"{label} must match ^[a-z][a-z0-9_.:-]{{0,127}}$ "
            "after normalization"
        )
    return normalized


def _validate_source(raw: Any) -> str:
    if not isinstance(raw, str):
        raise TypeError("source must be a string")
    normalized = raw.strip().lower()
    if not SOURCE_PATTERN.fullmatch(normalized):
        raise ValueError(
            "source must match ^[a-z0-9][a-z0-9_.:-]{0,63}$ "
            "after normalization"
        )
    return normalized


def _validate_value(value: Any) -> Any:
    if isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError("float values must be finite")
        return value
    if isinstance(value, str):
        if value.strip() == "":
            raise ValueError("string values must not be empty or whitespace-only")
        if len(value) > MAX_STRING_VALUE_LENGTH:
            raise ValueError(
                "string values must be at most "
                f"{MAX_STRING_VALUE_LENGTH} characters"
            )
        return value
    raise TypeError(
        "value must be a string, bool, int, or finite float"
    )


def _canonical_value(value: Any) -> str:
    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    )


def _validate_confidence(value: Any, label: str = "confidence") -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    result = float(value)
    if not math.isfinite(result):
        raise ValueError(f"{label} must be finite")
    if not 0.0 <= result <= 1.0:
        raise ValueError(f"{label} must be between 0.0 and 1.0")
    return result


def _validate_ttl(ttl: Any, label: str = "ttl") -> float:
    if isinstance(ttl, bool) or not isinstance(ttl, (int, float)):
        raise TypeError(f"{label} must be a number")
    value = float(ttl)
    if not math.isfinite(value):
        raise ValueError(f"{label} must be finite")
    if value <= 0.0 or value > MAX_TTL_SECONDS:
        raise ValueError(f"{label} must be > 0 and <= {MAX_TTL_SECONDS}")
    return value


def _validate_max_facts(max_facts: Any) -> int:
    if isinstance(max_facts, bool) or not isinstance(max_facts, int):
        raise TypeError("max_facts must be an integer")
    if not MIN_MAX_FACTS <= max_facts <= MAX_FACTS_LIMIT:
        raise ValueError(
            f"max_facts must be between {MIN_MAX_FACTS} and {MAX_FACTS_LIMIT}"
        )
    return max_facts


def _validate_limit(limit: Any) -> int | None:
    if limit is None:
        return None
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise TypeError("limit must be an integer")
    if not 1 <= limit <= MAX_FACTS_LIMIT:
        raise ValueError(f"limit must be between 1 and {MAX_FACTS_LIMIT}")
    return limit


def _validate_fact_id(fact_id: Any) -> int:
    if isinstance(fact_id, bool) or not isinstance(fact_id, int):
        raise TypeError("fact_id must be an integer")
    if fact_id < 1:
        raise ValueError("fact_id must be at least 1")
    return fact_id


def _blocked_key(texts: tuple[str, ...]) -> str | None:
    lowered = [text.lower() for text in texts]
    for key in BLOCKED_KEYS:
        if any(key in text for text in lowered):
            return key
    return None


@dataclass(frozen=True, slots=True)
class Fact:
    """Immutable semantic fact scoped to one session."""

    fact_id: int
    session_id: str
    subject: str
    predicate: str
    value: Any
    confidence: float
    source: str
    revision: int
    asserted_at: float
    updated_at: float
    expires_at: float


@dataclass(frozen=True, slots=True)
class AssertFactResult:
    """Structured outcome of assert_fact."""

    session_id: str
    subject: str
    predicate: str
    value: Any
    stored: bool
    fact_id: int
    revision: int
    replaced: bool
    confidence: float
    updated_at: float
    expires_at: float
    evicted_ids: tuple[int, ...] = ()
    expired_removed: int = 0
    reason: str = ""
    diagnostics: tuple[str, ...] = ()


@dataclass(frozen=True, slots=True)
class QueryFactsResult:
    """Structured result of query_facts."""

    session_id: str
    subject: str | None
    predicate: str | None
    min_confidence: float
    matches: tuple[Fact, ...]
    total_live: int
    matched_total: int
    truncated: bool
    expired_removed: int


@dataclass(frozen=True, slots=True)
class RetractFactResult:
    """Structured outcome of retract_fact."""

    session_id: str
    fact_id: int
    retracted: bool
    expired: bool
    reason: str


@dataclass(frozen=True, slots=True)
class ConfidenceReport:
    """Immutable confidence summary for one session's live facts."""

    session_id: str
    total_facts: int
    mean_confidence: float | None
    min_confidence: float | None
    max_confidence: float | None
    high_confidence: int
    medium_confidence: int
    low_confidence: int
    expired_removed: int


class SemanticFactMemory:
    """Per-session semantic fact store with confidence and bounded retention."""

    def __init__(
        self,
        clock: Callable[[], float],
        ttl: float | None = None,
        max_facts: int = DEFAULT_MAX_FACTS,
    ) -> None:
        if not callable(clock):
            raise TypeError("clock must be callable")
        self.clock = clock
        self.ttl = (
            DEFAULT_TTL_SECONDS if ttl is None else _validate_ttl(ttl, "ttl")
        )
        self.max_facts = _validate_max_facts(max_facts)
        self._sessions: dict[str, list[Fact]] = {}
        self._next_id = 1

    def _now(self) -> float:
        raw = self.clock()
        if isinstance(raw, bool) or not isinstance(raw, (int, float)):
            raise TypeError("clock must return a number")
        now = float(raw)
        if not math.isfinite(now):
            raise ValueError("clock must return a finite number")
        return now

    def _purge_at(self, session_id: str, now: float) -> int:
        entries = self._sessions.get(session_id)
        if not entries:
            return 0
        kept = [fact for fact in entries if fact.expires_at > now]
        removed = len(entries) - len(kept)
        if kept:
            self._sessions[session_id] = kept
        else:
            del self._sessions[session_id]
        return removed

    def assert_fact(
        self,
        session_id: str,
        subject: str,
        predicate: str,
        value: Any,
        confidence: float = 1.0,
        ttl: float | None = None,
        source: str = "user",
    ) -> AssertFactResult:
        """Assert or update a scoped subject-predicate-value fact."""
        session_id = _validate_session_id(session_id)
        normalized_subject = _validate_identifier(subject, "subject")
        normalized_predicate = _validate_identifier(predicate, "predicate")
        normalized_value = _validate_value(value)
        confidence_value = _validate_confidence(confidence, "confidence")
        lifetime = self.ttl if ttl is None else _validate_ttl(ttl, "ttl")
        normalized_source = _validate_source(source)
        canonical = _canonical_value(normalized_value)
        blocked = _blocked_key(
            (
                normalized_subject,
                normalized_predicate,
                normalized_source,
                canonical,
            )
        )
        if blocked is not None:
            reason = f"blocked_key:{blocked}"
            return AssertFactResult(
                session_id=session_id,
                subject=normalized_subject,
                predicate=normalized_predicate,
                value=None,
                stored=False,
                fact_id=0,
                revision=0,
                replaced=False,
                confidence=0.0,
                updated_at=0.0,
                expires_at=0.0,
                reason=reason,
                diagnostics=(f"refused:{reason}",),
            )
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        entries = list(self._sessions.get(session_id, []))
        match_index = None
        for index, existing in enumerate(entries):
            if (
                existing.subject == normalized_subject
                and existing.predicate == normalized_predicate
                and _canonical_value(existing.value) == canonical
            ):
                match_index = index
                break
        evicted_ids: list[int] = []
        if match_index is not None:
            old = entries[match_index]
            fact = Fact(
                fact_id=old.fact_id,
                session_id=session_id,
                subject=normalized_subject,
                predicate=normalized_predicate,
                value=normalized_value,
                confidence=confidence_value,
                source=normalized_source,
                revision=old.revision + 1,
                asserted_at=old.asserted_at,
                updated_at=now,
                expires_at=now + lifetime,
            )
            entries[match_index] = fact
            replaced = True
        else:
            if len(entries) >= self.max_facts:
                victim = min(
                    entries,
                    key=lambda item: (
                        item.confidence,
                        item.updated_at,
                        item.fact_id,
                    ),
                )
                entries.remove(victim)
                evicted_ids.append(victim.fact_id)
            fact = Fact(
                fact_id=self._next_id,
                session_id=session_id,
                subject=normalized_subject,
                predicate=normalized_predicate,
                value=normalized_value,
                confidence=confidence_value,
                source=normalized_source,
                revision=1,
                asserted_at=now,
                updated_at=now,
                expires_at=now + lifetime,
            )
            self._next_id += 1
            entries.append(fact)
            replaced = False
        self._sessions[session_id] = entries
        diagnostics = [
            f"asserted:fact:{fact.fact_id}",
            f"revision:{fact.revision}",
            f"replaced:{str(replaced).lower()}",
        ]
        if expired_removed:
            diagnostics.append(f"expired_removed:{expired_removed}")
        if evicted_ids:
            diagnostics.append(
                "evicted:" + ",".join(str(value_id) for value_id in evicted_ids)
            )
        return AssertFactResult(
            session_id=session_id,
            subject=normalized_subject,
            predicate=normalized_predicate,
            value=normalized_value,
            stored=True,
            fact_id=fact.fact_id,
            revision=fact.revision,
            replaced=replaced,
            confidence=fact.confidence,
            updated_at=fact.updated_at,
            expires_at=fact.expires_at,
            evicted_ids=tuple(evicted_ids),
            expired_removed=expired_removed,
            reason="",
            diagnostics=tuple(diagnostics),
        )

    def query_facts(
        self,
        session_id: str,
        subject: str | None = None,
        predicate: str | None = None,
        min_confidence: float = 0.0,
        limit: int | None = None,
    ) -> QueryFactsResult:
        """Query live facts in one session with deterministic ranking."""
        session_id = _validate_session_id(session_id)
        normalized_subject = (
            None if subject is None else _validate_identifier(subject, "subject")
        )
        normalized_predicate = (
            None
            if predicate is None
            else _validate_identifier(predicate, "predicate")
        )
        threshold = _validate_confidence(min_confidence, "min_confidence")
        limit = _validate_limit(limit)
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        live = self._sessions.get(session_id, [])
        filtered = [
            fact
            for fact in live
            if (normalized_subject is None or fact.subject == normalized_subject)
            and (
                normalized_predicate is None
                or fact.predicate == normalized_predicate
            )
            and fact.confidence >= threshold
        ]
        ordered = sorted(
            filtered,
            key=lambda fact: (
                fact.subject,
                fact.predicate,
                -fact.confidence,
                fact.fact_id,
            ),
        )
        matched_total = len(ordered)
        truncated = limit is not None and matched_total > limit
        if truncated:
            ordered = ordered[:limit]
        return QueryFactsResult(
            session_id=session_id,
            subject=normalized_subject,
            predicate=normalized_predicate,
            min_confidence=threshold,
            matches=tuple(ordered),
            total_live=len(live),
            matched_total=matched_total,
            truncated=truncated,
            expired_removed=expired_removed,
        )

    def retract_fact(
        self,
        session_id: str,
        fact_id: int,
    ) -> RetractFactResult:
        """Retract one fact from a session, reporting live, expired, or missing."""
        session_id = _validate_session_id(session_id)
        fact_id = _validate_fact_id(fact_id)
        now = self._now()
        entries = self._sessions.get(session_id)
        target = None if entries is None else next(
            (fact for fact in entries if fact.fact_id == fact_id), None
        )
        if entries is None or target is None:
            return RetractFactResult(
                session_id=session_id,
                fact_id=fact_id,
                retracted=False,
                expired=False,
                reason="not_found",
            )
        expired = target.expires_at <= now
        entries.remove(target)
        if not entries:
            del self._sessions[session_id]
        return RetractFactResult(
            session_id=session_id,
            fact_id=fact_id,
            retracted=not expired,
            expired=expired,
            reason="expired" if expired else "",
        )

    def confidence_report(self, session_id: str) -> ConfidenceReport:
        """Summarize confidence distribution for one session's live facts."""
        session_id = _validate_session_id(session_id)
        now = self._now()
        expired_removed = self._purge_at(session_id, now)
        live = self._sessions.get(session_id, [])
        total = len(live)
        if total == 0:
            return ConfidenceReport(
                session_id=session_id,
                total_facts=0,
                mean_confidence=None,
                min_confidence=None,
                max_confidence=None,
                high_confidence=0,
                medium_confidence=0,
                low_confidence=0,
                expired_removed=expired_removed,
            )
        confidences = [fact.confidence for fact in live]
        high = sum(1 for value in confidences if value >= HIGH_CONFIDENCE)
        medium = sum(
            1
            for value in confidences
            if MEDIUM_CONFIDENCE <= value < HIGH_CONFIDENCE
        )
        low = sum(1 for value in confidences if value < MEDIUM_CONFIDENCE)
        return ConfidenceReport(
            session_id=session_id,
            total_facts=total,
            mean_confidence=sum(confidences) / total,
            min_confidence=min(confidences),
            max_confidence=max(confidences),
            high_confidence=high,
            medium_confidence=medium,
            low_confidence=low,
            expired_removed=expired_removed,
        )


def _require_memory(memory: Any) -> SemanticFactMemory:
    if not isinstance(memory, SemanticFactMemory):
        raise TypeError("memory must be a SemanticFactMemory")
    return memory


def assert_fact(
    memory: SemanticFactMemory,
    session_id: str,
    subject: str,
    predicate: str,
    value: Any,
    confidence: float = 1.0,
    ttl: float | None = None,
    source: str = "user",
) -> AssertFactResult:
    """Capability function delegating to memory.assert_fact."""
    return _require_memory(memory).assert_fact(
        session_id, subject, predicate, value, confidence, ttl, source
    )


def query_facts(
    memory: SemanticFactMemory,
    session_id: str,
    subject: str | None = None,
    predicate: str | None = None,
    min_confidence: float = 0.0,
    limit: int | None = None,
) -> QueryFactsResult:
    """Capability function delegating to memory.query_facts."""
    return _require_memory(memory).query_facts(
        session_id, subject, predicate, min_confidence, limit
    )


def retract_fact(
    memory: SemanticFactMemory,
    session_id: str,
    fact_id: int,
) -> RetractFactResult:
    """Capability function delegating to memory.retract_fact."""
    return _require_memory(memory).retract_fact(session_id, fact_id)


def confidence_report(
    memory: SemanticFactMemory,
    session_id: str,
) -> ConfidenceReport:
    """Capability function delegating to memory.confidence_report."""
    return _require_memory(memory).confidence_report(session_id)
```

## Tests

### Input

```yaml
session_id: fact-4
subject: "Customer:42"
predicate: "Plan.Tier"
value: enterprise
confidence: 0.9
source: crm
clock: starts at 500
ttl: 86400
```

### Expected

```yaml
stored: true
subject: customer:42
predicate: plan.tier
value: enterprise
fact_id: 1
revision: 1
replaced: false
confidence: 0.9
expires_at: 86900
reason: ""
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


class TestClock:
    def __init__(self, start=0.0):
        self.now = float(start)

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


def test_assert_and_query_round_trip_with_normalization():
    clock = TestClock(500.0)
    memory = SemanticFactMemory(clock, ttl=86_400)
    result = memory.assert_fact(
        "fact-4",
        "Customer:42",
        "Plan.Tier",
        "enterprise",
        confidence=0.9,
        source="CRM",
    )
    assert result.stored is True
    assert (result.subject, result.predicate) == ("customer:42", "plan.tier")
    assert result.value == "enterprise"
    assert result.fact_id == 1
    assert result.revision == 1
    assert result.replaced is False
    assert result.confidence == 0.9
    assert result.updated_at == 500.0
    assert result.expires_at == 86_900.0
    assert result.reason == ""
    assert result.diagnostics == (
        "asserted:fact:1",
        "revision:1",
        "replaced:false",
    )
    query = memory.query_facts("fact-4")
    assert query.total_live == 1
    assert query.matched_total == 1
    fact = query.matches[0]
    assert fact.source == "crm"
    assert fact.asserted_at == 500.0
    assert fact.updated_at == 500.0
    expect_error(AttributeError, lambda: setattr(fact, "confidence", 0.1))


def test_duplicate_assertion_updates_revision_and_resets_deadline():
    clock = TestClock(10.0)
    memory = SemanticFactMemory(clock, ttl=100)
    first = memory.assert_fact(
        "s-1", "alice", "role", "admin", confidence=0.6, ttl=20, source="chat"
    )
    clock.advance(5.0)
    second = memory.assert_fact(
        "s-1", "ALICE", "Role", "admin", confidence=0.95, ttl=50, source="audit"
    )
    assert second.stored is True
    assert second.replaced is True
    assert second.fact_id == first.fact_id
    assert second.revision == 2
    assert second.updated_at == 15.0
    assert second.expires_at == 65.0
    assert second.confidence == 0.95
    assert second.diagnostics[:3] == (
        "asserted:fact:1",
        "revision:2",
        "replaced:true",
    )
    query = memory.query_facts("s-1")
    assert query.total_live == 1
    fact = query.matches[0]
    assert fact.asserted_at == 10.0
    assert fact.updated_at == 15.0
    assert fact.source == "audit"
    assert fact.confidence == 0.95


def test_typed_values_remain_distinct_facts():
    clock = TestClock()
    memory = SemanticFactMemory(clock, ttl=60)
    values = [True, 1, 1.0, "1", "true", 2.5]
    ids = set()
    for value in values:
        result = memory.assert_fact("s-1", "item", "code", value)
        assert result.stored is True
        assert result.replaced is False
        ids.add(result.fact_id)
    assert len(ids) == len(values)
    query = memory.query_facts("s-1", subject="item", predicate="code")
    assert query.total_live == len(values)
    assert {type(fact.value) for fact in query.matches} >= {bool, int, float, str}
    duplicate = memory.assert_fact("s-1", "item", "code", 1.0)
    assert duplicate.replaced is True
    assert duplicate.fact_id in ids
    assert memory.query_facts("s-1", subject="item").total_live == len(values)


def test_query_filters_ranking_limit_and_session_isolation():
    clock = TestClock()
    memory = SemanticFactMemory(clock, ttl=100)
    memory.assert_fact("s-1", "bob", "role", "viewer", confidence=0.9)
    memory.assert_fact("s-1", "alice", "role", "admin", confidence=0.5)
    memory.assert_fact("s-1", "alice", "city", "paris", confidence=0.8)
    memory.assert_fact("s-2", "alice", "role", "admin", confidence=1.0)
    ranked = memory.query_facts("s-1")
    assert [(f.subject, f.predicate) for f in ranked.matches] == [
        ("alice", "city"),
        ("alice", "role"),
        ("bob", "role"),
    ]
    by_subject = memory.query_facts("s-1", subject="Alice")
    assert [f.predicate for f in by_subject.matches] == ["city", "role"]
    by_predicate = memory.query_facts("s-1", predicate="role")
    assert [f.subject for f in by_predicate.matches] == ["alice", "bob"]
    confident = memory.query_facts("s-1", predicate="role", min_confidence=0.8)
    assert [f.value for f in confident.matches] == ["viewer"]
    limited = memory.query_facts("s-1", limit=2)
    assert limited.total_live == 3
    assert limited.matched_total == 3
    assert limited.truncated is True
    assert len(limited.matches) == 2
    assert memory.query_facts("s-1", limit=5).truncated is False
    assert memory.query_facts("s-2").total_live == 1
    assert memory.query_facts("missing").matches == ()


def test_expiry_boundary_query_report_and_retract_expired():
    clock = TestClock(0.0)
    memory = SemanticFactMemory(clock, ttl=10)
    memory.assert_fact("s-1", "a", "state", "short", ttl=5)
    memory.assert_fact("s-1", "a", "state", "long", ttl=10)
    clock.advance(5.0)
    expired_retract = memory.retract_fact("s-1", 1)
    assert (expired_retract.retracted, expired_retract.expired) == (False, True)
    assert expired_retract.reason == "expired"
    assert memory.retract_fact("s-1", 1).reason == "not_found"
    clock.advance(5.0)
    query = memory.query_facts("s-1")
    assert query.matches == ()
    assert query.total_live == 0
    assert query.expired_removed == 1
    report = memory.confidence_report("s-1")
    assert report.total_facts == 0
    assert report.mean_confidence is None
    assert report.min_confidence is None
    assert report.max_confidence is None
    assert report.expired_removed == 0


def test_retract_live_missing_and_cross_session_isolation():
    clock = TestClock()
    memory = SemanticFactMemory(clock, ttl=60)
    first = memory.assert_fact("s-1", "alice", "role", "admin")
    second = memory.assert_fact("s-1", "alice", "city", "paris")
    other = memory.assert_fact("s-2", "bob", "role", "viewer")
    cross = memory.retract_fact("s-2", first.fact_id)
    assert (cross.retracted, cross.expired, cross.reason) == (
        False,
        False,
        "not_found",
    )
    removed = memory.retract_fact("s-1", first.fact_id)
    assert (removed.retracted, removed.expired, removed.reason) == (
        True,
        False,
        "",
    )
    assert memory.retract_fact("s-1", first.fact_id).reason == "not_found"
    remaining = memory.query_facts("s-1")
    assert [f.fact_id for f in remaining.matches] == [second.fact_id]
    assert memory.query_facts("s-2").matches[0].fact_id == other.fact_id
    assert memory.retract_fact("empty", 999).reason == "not_found"


def test_capacity_evicts_lowest_confidence_then_oldest_then_lowest_id():
    clock = TestClock(0.0)
    memory = SemanticFactMemory(clock, ttl=100, max_facts=2)
    first = memory.assert_fact("s-1", "a", "p", 1, confidence=0.4)
    clock.advance(1.0)
    second = memory.assert_fact("s-1", "b", "p", 2, confidence=0.4)
    third = memory.assert_fact("s-1", "c", "p", 3, confidence=0.9)
    assert third.evicted_ids == (first.fact_id,)
    assert third.diagnostics[-1] == f"evicted:{first.fact_id}"
    assert memory.query_facts("s-1").total_live == 2
    clock.advance(1.0)
    fourth = memory.assert_fact("s-1", "b", "p", 2, confidence=1.0)
    assert fourth.replaced is True
    assert fourth.evicted_ids == ()
    clock.advance(1.0)
    fifth = memory.assert_fact("s-1", "d", "p", 4, confidence=0.95)
    assert fifth.evicted_ids == (third.fact_id,)
    ids = [fact.fact_id for fact in memory.query_facts("s-1").matches]
    assert sorted(ids) == sorted([second.fact_id, fifth.fact_id])
    other = memory.assert_fact("s-2", "x", "p", 9, confidence=0.1)
    assert other.evicted_ids == ()
    temp = SemanticFactMemory(clock, ttl=100, max_facts=2)
    temp.assert_fact("s-1", "a", "p", 1, ttl=1)
    temp.assert_fact("s-1", "b", "p", 2)
    clock.advance(1.0)
    fresh = temp.assert_fact("s-1", "c", "p", 3)
    assert fresh.expired_removed == 1
    assert fresh.evicted_ids == ()


def test_confidence_report_buckets_and_mean():
    clock = TestClock()
    memory = SemanticFactMemory(clock, ttl=60)
    memory.assert_fact("s-1", "a", "p", 1, confidence=0.8)
    memory.assert_fact("s-1", "b", "p", 2, confidence=0.5)
    memory.assert_fact("s-1", "c", "p", 3, confidence=0.2)
    memory.assert_fact("s-1", "d", "p", 4, confidence=1.0)
    report = memory.confidence_report("s-1")
    assert report.total_facts == 4
    assert report.high_confidence == 2
    assert report.medium_confidence == 1
    assert report.low_confidence == 1
    assert abs(report.mean_confidence - 0.625) < 1e-12
    assert report.min_confidence == 0.2
    assert report.max_confidence == 1.0
    empty = memory.confidence_report("s-2")
    assert empty.total_facts == 0
    assert empty.mean_confidence is None
    assert (empty.high_confidence, empty.medium_confidence, empty.low_confidence) == (
        0,
        0,
        0,
    )


def test_sensitive_text_refused_before_clock_read():
    calls = []

    def clock():
        calls.append(1)
        return 0.0

    memory = SemanticFactMemory(clock)
    subject_blocked = memory.assert_fact("s-1", "api_key", "value", "abc")
    assert subject_blocked.stored is False
    assert subject_blocked.value is None
    assert subject_blocked.reason == "blocked_key:api_key"
    assert subject_blocked.diagnostics == ("refused:blocked_key:api_key",)
    value_blocked = memory.assert_fact("s-1", "alice", "note", "my password is x")
    assert value_blocked.reason == "blocked_key:password"
    predicate_blocked = memory.assert_fact("s-1", "alice", "secret", "x")
    assert predicate_blocked.reason == "blocked_key:secret"
    source_blocked = memory.assert_fact(
        "s-1", "alice", "role", "admin", source="token-bot"
    )
    assert source_blocked.reason == "blocked_key:token"
    assert calls == []
    assert memory.query_facts("s-1").total_live == 0
    assert calls != []


def test_validation_for_inputs_configuration_and_wrappers():
    clock = TestClock()
    memory = SemanticFactMemory(clock, ttl=30, max_facts=4)
    memory.assert_fact("kept", "alice", "role", "admin")
    for bad_session in ("", "   ", "a\x00b", "x" * 129, None, 42):
        expected = TypeError if not isinstance(bad_session, str) else ValueError
        expect_error(expected, lambda v=bad_session: memory.assert_fact(v, "a", "p", 1))
    for bad_ident in ("", "1bad", "has space", "bad/slash", "x" * 129):
        expect_error(ValueError, lambda v=bad_ident: memory.assert_fact("s", v, "p", 1))
        expect_error(ValueError, lambda v=bad_ident: memory.assert_fact("s", "a", v, 1))
    expect_error(TypeError, lambda: memory.assert_fact("s", None, "p", 1))
    expect_error(TypeError, lambda: memory.assert_fact("s", "a", None, 1))
    for bad_value in (None, [1], {"a": 1}, (1,), {1}, b"x", object()):
        expect_error(TypeError, lambda v=bad_value: memory.assert_fact("s", "a", "p", v))
    expect_error(ValueError, lambda: memory.assert_fact("s", "a", "p", ""))
    expect_error(ValueError, lambda: memory.assert_fact("s", "a", "p", "  "))
    expect_error(ValueError, lambda: memory.assert_fact("s", "a", "p", "x" * 513))
    expect_error(ValueError, lambda: memory.assert_fact("s", "a", "p", float("nan")))
    expect_error(ValueError, lambda: memory.assert_fact("s", "a", "p", float("inf")))
    for bad_conf in (-0.1, 1.1, float("nan"), float("inf")):
        expect_error(ValueError, lambda v=bad_conf: memory.assert_fact("s", "a", "p", 1, confidence=v))
    for bad_conf in (True, "0.5", None, []):
        expect_error(TypeError, lambda v=bad_conf: memory.assert_fact("s", "a", "p", 1, confidence=v))
    for bad_source in ("", "has space", "bad/slash", "x" * 65):
        expect_error(ValueError, lambda v=bad_source: memory.assert_fact("s", "a", "p", 1, source=v))
    expect_error(TypeError, lambda: memory.assert_fact("s", "a", "p", 1, source=1))
    for bad_ttl in (0, -1, float("inf"), float("nan"), 31_536_001.0):
        expect_error(ValueError, lambda v=bad_ttl: memory.assert_fact("s", "a", "p", 1, ttl=v))
    for bad_ttl in (True, "5", []):
        expect_error(TypeError, lambda v=bad_ttl: memory.assert_fact("s", "a", "p", 1, ttl=v))
    expect_error(ValueError, lambda: memory.query_facts("s", min_confidence=1.5))
    expect_error(TypeError, lambda: memory.query_facts("s", min_confidence="1"))
    expect_error(ValueError, lambda: memory.query_facts("s", limit=0))
    expect_error(TypeError, lambda: memory.query_facts("s", limit=True))
    expect_error(TypeError, lambda: memory.retract_fact("s", True))
    expect_error(ValueError, lambda: memory.retract_fact("s", 0))
    for bad_cap in (0, -1, 100_001):
        expect_error(ValueError, lambda v=bad_cap: SemanticFactMemory(clock, max_facts=v))
    for bad_cap in (True, 1.5, "2"):
        expect_error(TypeError, lambda v=bad_cap: SemanticFactMemory(clock, max_facts=v))
    expect_error(TypeError, lambda: SemanticFactMemory("clock"))
    broken = SemanticFactMemory(lambda: float("nan"))
    expect_error(ValueError, lambda: broken.confidence_report("s"))
    assert memory.query_facts("kept").matches[0].value == "admin"
    wrapped = assert_fact(memory, "wrapped", "Bob", "Role", "viewer", confidence=0.7)
    assert wrapped.stored is True and wrapped.subject == "bob"
    assert query_facts(memory, "wrapped", subject="bob").total_live == 1
    assert confidence_report(memory, "wrapped").total_facts == 1
    assert retract_fact(memory, "wrapped", wrapped.fact_id).retracted is True
    assert memory.query_facts("wrapped").total_live == 0
    for call in (
        lambda: assert_fact(object(), "s", "a", "p", 1),
        lambda: query_facts(object(), "s"),
        lambda: retract_fact(object(), "s", 1),
        lambda: confidence_report(object(), "s"),
    ):
        expect_error(TypeError, call)
    assert memory.ttl == 30.0 and memory.max_facts == 4
```

## Examples

### Building a scoped knowledge base

```python
class ExampleClock:
    def __init__(self, start=0.0):
        self.now = start

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


clock = ExampleClock(1000.0)
memory = SemanticFactMemory(clock, ttl=86_400)
memory.assert_fact("case-7", "customer:42", "plan.tier", "enterprise", confidence=0.95, source="crm")
memory.assert_fact("case-7", "customer:42", "region", "emea", confidence=0.8, source="crm")
memory.assert_fact("case-7", "customer:42", "plan.tier", "enterprise", confidence=0.99, source="audit")
query = memory.query_facts("case-7", subject="customer:42", min_confidence=0.9)
print("facts:", [(f.predicate, f.value, f.confidence, f.revision) for f in query.matches])
print("report:", memory.confidence_report("case-7"))
```

### Deduplication, retraction, and isolation

```python
clock = ExampleClock()
memory = SemanticFactMemory(clock, ttl=600)
first = memory.assert_fact("s-2", "alice", "role", "admin", confidence=0.6)
second = memory.assert_fact("s-2", "alice", "role", "admin", confidence=0.9)
print("same id:", first.fact_id == second.fact_id, "revision:", second.revision)
print("retract:", memory.retract_fact("s-2", first.fact_id))
print("retract again:", memory.retract_fact("s-2", first.fact_id))
print("empty report:", memory.confidence_report("s-2"))
```

### Expiry, sensitivity, and confidence-first eviction

```python
clock = ExampleClock()
memory = SemanticFactMemory(clock, ttl=100, max_facts=2)
print("blocked:", memory.assert_fact("s-3", "user", "api_key", "abc").reason)
memory.assert_fact("s-3", "a", "status", 1, confidence=0.3)
memory.assert_fact("s-3", "b", "status", 2, confidence=0.9)
evicted = memory.assert_fact("s-3", "c", "status", 3, confidence=0.8)
print("evicted ids:", evicted.evicted_ids)
print("remaining:", [(f.subject, f.value) for f in memory.query_facts("s-3").matches])
clock.advance(101)
report = memory.confidence_report("s-3")
print("after expiry:", report.total_facts, "purged:", report.expired_removed)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-fact-memory`, version `2.0.0`, four declared capabilities |
| Deterministic injected clock | Conformant | All time-dependent calls read only the supplied callable once |
| Session scoping | Conformant | Assert, query, retract, report, and capacity are per session |
| Typed value fidelity | Conformant | Canonical JSON distinguishes bool, int, float, and string facts |
| Deduplication and revisions | Conformant | Identical triples update in place preserving id and asserted time |
| TTL and lazy expiry | Conformant | Exact boundary, query purge, report purge, and retract expired tests |
| Bounded retention | Conformant | Lowest confidence, oldest update, lowest id eviction tested |
| Confidence reporting | Conformant | Mean, min, max, and exact bucket boundary tests |
| Sensitive-key blocking | Conformant | Subject, predicate, source, and value refusal before clock read |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid session, subject, predicate, or source | Raises `TypeError` or `ValueError` before mutation | Normalize identifiers and retry |
| Unsupported value type or non-finite float | Raises `TypeError` or `ValueError`; state unchanged | Pass string, bool, int, or finite float |
| Confidence outside `[0.0, 1.0]` or boolean | Raises `ValueError` or `TypeError`; nothing asserted | Supply a finite numeric confidence in range |
| Sensitive substring in identifiers or value | Returns `stored=False` with `blocked_key:<key>`; value omitted | Remove sensitive content before asserting |
| Identical triple asserted again | Existing fact updated in place; revision increments; TTL resets | Use `replaced=True` and revision for change tracking |
| Session reaches `max_facts` | Lowest confidence, then oldest update, then lowest id evicted | Adjust retention or retract stale low-confidence facts |
| Retract targets expired fact | Removed lazily; returns `retracted=False, expired=True` | Treat as no longer believed |
| Retract targets id owned by another session | Returns `not_found`; owner session untouched | Use the fact id from the correct session |
| Query or report after TTL elapsed | Expired facts removed lazily; result may be empty | Treat as no current knowledge |
| Clock not callable or returns non-finite value | Raises `TypeError` or `ValueError` without mutation | Fix the clock source and retry |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Constructor | `SemanticFactMemory(clock, ttl=None, max_facts=512)` | Configured memory instance |
| `assert_fact` | `memory.assert_fact(session_id, subject, predicate, value, confidence=1.0, ttl=None, source="user")` | `AssertFactResult` |
| `query_facts` | `memory.query_facts(session_id, subject=None, predicate=None, min_confidence=0.0, limit=None)` | `QueryFactsResult` |
| `retract_fact` | `memory.retract_fact(session_id, fact_id)` | `RetractFactResult` |
| `confidence_report` | `memory.confidence_report(session_id)` | `ConfidenceReport` |
| Module wrappers | `assert_fact`, `query_facts`, `retract_fact`, `confidence_report` | Same result types with memory validation |

## Related Modules

- [Session Memory](./memory.mam) â€” durable session-scoped conversation memory
- [Working Memory Buffer](./working-memory.mam) â€” short-lived bounded turn buffer
- [Episodic Memory Log](./episodic-memory.mam) â€” append-only event timeline
- [Preference Memory Store](./preference-memory.mam) â€” scoped preference key-value store
- [Memory System](../system.mam) â€” composition root for this example folder
- [Memory Template](../../../templates/memory/memory.mam) â€” canonical memory pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Memory templates](../../../templates/memory/)
- [Support Triage Agent](../agent/agent.mam)
