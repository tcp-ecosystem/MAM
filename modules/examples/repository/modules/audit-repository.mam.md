---
# MAM Metadata
id: example-audit-repository
name: Repository Audit Log
version: 2.0.0
type: repository

author: MAM Team

description: >
  Append-only hash-chained audit log of repository events: validated commit,
  checkout, ref update, and tag records chain prev-hashes into SHA-256 event
  hashes using an injected clock, verification detects tampering, truncation,
  and invalid chains against stored or external anchors, and queries and
  summaries provide deterministic filtered, paginated, and period-bounded
  results without network or filesystem access.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - repository
  - audit
  - log

dependencies: []

capabilities:
  - append_audit
  - query_audit
  - verify_chain
  - audit_summary

permissions:
  filesystem:
    - read
---

# Repository Audit Log
## Purpose
An audit log is useful only when entries cannot be quietly changed, removed,
or reordered. This module models an append-only chain where each event carries
sequence, kind, actor, target, sorted detail, timestamp, previous hash, and
event hash. `append_audit` validates fields, reads an injected clock, enforces
non-decreasing time, and anchors head and length; `verify_chain` recomputes
hashes and checks links and anchors, while `query_audit` and `audit_summary`
filter and aggregate.

## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| log | object | Yes | `AuditLog` with injected zero-argument clock callable |
| kind | string | Yes | One of `commit`, `checkout`, `ref_update`, `tag` |
| actor, target | string | Yes | Actor identifier and commit id, ref name, or tag name |
| detail | object | No | String-to-string map with lowercase snake_case keys |
| timestamp | integer | No | Non-negative epoch seconds; defaults to injected clock |
| filters | values | No | `kinds`, `actor`, `target`, inclusive `since`/`until` |
| page, page_size | integer | No | One-based page and size 1..1000, defaults 1 and 20 |
| expected_head, expected_length | anchor | No | Optional external chain head and length |

## Outputs
| Name | Type | Description |
|------|------|-------------|
| event | object | `AuditEvent` with sequence, fields, prev_hash, event_hash |
| chain | object | `ChainVerification` with ok, length, head_hash, problems |
| page | object | `AuditPage` with items, total, page, page_size, pages, flags |
| summary | object | `AuditSummary` with counts, unique counts, period bounds |

## Capabilities
### append_audit
Validate fields and timestamp, reject clock or explicit regression, build the
next hash-chained event, append it, and update anchored head and length.

### verify_chain
Check sequence continuity, previous-hash links, field validity, event hashes,
non-decreasing timestamps, stored anchors, and optional expected head/length.

### query_audit
Filter by kind set, exact actor and target, and inclusive bounds; order by
sequence or newest first; paginate with one-based pages and navigation flags.

### audit_summary
Aggregate total and period-matched counts, per-kind and per-actor rows, unique
actor and target totals, and matched timestamp bounds.

## Contents
- `GENESIS` is 64 zero hex characters used as the first `prev_hash`.
- Event hash is SHA-256 over compact sorted-key JSON of `sequence`, `kind`,
  `actor`, `target`, `detail`, `timestamp`, and `prev_hash`.
- `AuditEvent.detail` is a sorted tuple of `(key, value)` pairs; `to_dict()`
  returns a JSON-friendly dictionary with sorted detail.
- `AuditLog` stores `events`, `clock`, `anchored_head`, and `anchored_length`.

## Layout
- Actors match `[a-z0-9][a-z0-9._-]{0,31}`; targets match
  `[A-Za-z0-9][A-Za-z0-9._/@:-]{0,127}`; detail keys match `[a-z][a-z0-9_]{0,31}`
  and detail values are strings up to 256 characters.
- Event sequences start at 1 and increase by exactly one per appended event.
- Filters compare exact kind, actor, and target; time bounds are inclusive.

## Versioning Strategy
- Events are immutable frozen dataclasses; the log only appends and stores
  `anchored_head` and `anchored_length` updated on each accepted append.
- Sequence numbers expose deletion and reordering; hash links expose field
  edits; stored anchors expose tail truncation and forged chains.
- External `expected_head` and `expected_length` detect consistent rewrites.
- This version is in-memory only; persistence and signatures are out of scope.

## Contribution Rules
- Append only through `append_audit`; direct mutation of `events` is detected
  by `verify_chain` through stored anchors and hash checks.
- Timestamps must be non-negative integers and non-decreasing along the chain;
  rejected appends leave the log untouched.
- Detail maps are sorted on construction so dictionary order never changes a
  hash; queries and summaries validate filters and never mutate the log.

## Integrity
- Hash comparisons use `hmac.compare_digest`; hashes are lowercase SHA-256.
- `verify_chain` checks per event: sequence gap, previous-hash mismatch, field
  validation, event-hash mismatch, timestamp regression, then anchor length
  and head mismatches.
- Verified chains return the computed head hash and event count even when
  problems are reported, so callers can inspect the observed state.

## Rules
- Raise `TypeError` for wrong types and `AuditError` with frozen
  `Diagnostic(code, sequence, message)` items for semantic failures.
- Allowed kinds are exactly `commit`, `checkout`, `ref_update`, and `tag`.
- `AuditLog(clock)` requires a callable returning a non-negative integer;
  `append_audit` uses it only when explicit `timestamp` is omitted.
- `verify_chain` raises `TypeError` for wrong anchors or non-event items and
  returns diagnostics for damaged events without raising `AuditError`.
- `query_audit` validates page/size/bounds; `audit_summary` shares bounds.

## Workflow
```mermaid
flowchart TD
    A[append_audit validates fields] --> B{timestamp provided}
    B -->|no| C[read injected clock]
    B -->|yes| D[validate explicit timestamp]
    C --> E{timestamp regressed}
    D --> E
    E -->|yes| F[AuditError, log unchanged]
    E -->|no| G[compute event hash from prev_hash, append, update anchors]
    G --> H[verify_chain checks sequence, links, hashes, anchors]
    H --> I[query_audit filters and paginates; audit_summary aggregates]
```

## Python
```python
"""Deterministic hash-chained repository audit log with injected clock."""
import hashlib
import hmac
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Mapping, NamedTuple
GENESIS = "0" * 64
KINDS = ("commit", "checkout", "ref_update", "tag")
KIND_NAMES = set(KINDS)
HEX64 = re.compile(r"^[0-9a-f]{64}$")
ACTOR_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
TARGET_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/@:-]{0,127}$")
DETAIL_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,31}$")
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem emitted by an audit operation."""
    code: str
    sequence: int
    message: str
class AuditError(ValueError):
    """Semantic audit failure carrying immutable diagnostics."""
    def __init__(self, diagnostics: Iterable[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))
@dataclass(frozen=True)
class AuditEvent:
    """Immutable hash-chained audit event."""
    sequence: int
    kind: str
    actor: str
    target: str
    detail: tuple[tuple[str, str], ...]
    timestamp: int
    prev_hash: str
    event_hash: str
    def to_dict(self) -> dict[str, Any]:
        return {"sequence": self.sequence, "kind": self.kind, "actor": self.actor,
                "target": self.target, "detail": dict(self.detail), "timestamp": self.timestamp,
                "prev_hash": self.prev_hash, "event_hash": self.event_hash}
class ChainVerification(NamedTuple):
    ok: bool
    length: int
    head_hash: str
    problems: tuple[Diagnostic, ...]
class AuditPage(NamedTuple):
    items: tuple[AuditEvent, ...]
    total: int
    page: int
    page_size: int
    pages: int
    has_next: bool
    has_previous: bool
class AuditSummary(NamedTuple):
    total: int
    matched: int
    counts_by_kind: tuple[tuple[str, int], ...]
    counts_by_actor: tuple[tuple[str, int], ...]
    unique_actors: int
    unique_targets: int
    period_start: int | None
    period_end: int | None
    since: int | None
    until: int | None
def _diag(code: str, sequence: int, message: str) -> Diagnostic:
    return Diagnostic(code, sequence, message)
def _repo(value: Any) -> "AuditLog":
    if not isinstance(value, AuditLog): raise TypeError("log must be an AuditLog")
    return value
def _sequence(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int): raise TypeError("sequence must be an integer")
    if value < 1: raise AuditError([_diag("invalid_sequence", 0, "sequence must be positive")])
    return value
def _timestamp(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int): raise TypeError("timestamp must be an integer")
    if value < 0: raise AuditError([_diag("invalid_timestamp", 0, "timestamp must be non-negative")])
    return value
def _kind(value: Any) -> str:
    if not isinstance(value, str): raise TypeError("kind must be a string")
    if value not in KIND_NAMES: raise AuditError([_diag("unknown_kind", 0, f"unknown event kind {value!r}")])
    return value
def _actor(value: Any) -> str:
    if not isinstance(value, str): raise TypeError("actor must be a string")
    if not ACTOR_RE.match(value): raise AuditError([_diag("invalid_actor", 0, f"invalid actor {value!r}")])
    return value
def _target(value: Any) -> str:
    if not isinstance(value, str): raise TypeError("target must be a string")
    if not TARGET_RE.match(value): raise AuditError([_diag("invalid_target", 0, f"invalid target {value!r}")])
    return value
def _detail(value: Any) -> tuple[tuple[str, str], ...]:
    if value is None:
        return ()
    if isinstance(value, Mapping):
        items = list(value.items())
    elif isinstance(value, (tuple, list)) and all(
            isinstance(item, (tuple, list)) and len(item) == 2 for item in value):
        items = list(value)
    else:
        raise TypeError("detail must be a mapping or sequence of pairs")
    clean: dict[str, str] = {}
    for key, item in items:
        if not isinstance(key, str): raise TypeError("detail keys must be strings")
        if not DETAIL_KEY_RE.match(key): raise AuditError([_diag("invalid_detail", 0, f"invalid detail key {key!r}")])
        if not isinstance(item, str): raise TypeError("detail values must be strings")
        if len(item) > 256: raise AuditError([_diag("invalid_detail", 0, f"detail value for {key!r} is too long")])
        clean[key] = item
    return tuple((key, clean[key]) for key in sorted(clean))
def event_hash(sequence: int, kind: str, actor: str, target: str,
               detail: Mapping[str, str], timestamp: int, prev_hash: str) -> str:
    """Compute the canonical SHA-256 hash of an audit event payload."""
    payload = {"sequence": sequence, "kind": kind, "actor": actor, "target": target,
               "detail": {key: detail[key] for key in sorted(detail)},
               "timestamp": timestamp, "prev_hash": prev_hash}
    return hashlib.sha256(json.dumps(payload, separators=(",", ":"), sort_keys=True, ensure_ascii=True).encode("utf-8")).hexdigest()
def build_event(sequence: Any, kind: Any, actor: Any, target: Any, detail: Any,
                timestamp: Any, prev_hash: Any) -> AuditEvent:
    """Build a validated hash-consistent event for a given previous hash."""
    seq = _sequence(sequence)
    clean_kind, clean_actor, clean_target = _kind(kind), _actor(actor), _target(target)
    clean_detail = _detail(detail)
    clean_ts = _timestamp(timestamp)
    if not isinstance(prev_hash, str): raise TypeError("prev_hash must be a string")
    if not HEX64.match(prev_hash): raise AuditError([_diag("invalid_hash", seq, "prev_hash must be a SHA-256 id")])
    digest = event_hash(seq, clean_kind, clean_actor, clean_target, dict(clean_detail), clean_ts, prev_hash)
    return AuditEvent(seq, clean_kind, clean_actor, clean_target, clean_detail, clean_ts, prev_hash, digest)
class AuditLog:
    """Append-only log with injected clock and stored anchor head and length."""
    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be a callable returning an integer")
        self.clock = clock
        self.events: list[AuditEvent] = []
        self.anchored_head: str = GENESIS
        self.anchored_length: int = 0
def append_audit(log: AuditLog, kind: str, actor: str, target: str,
                 detail: Mapping[str, str] | None = None,
                 timestamp: int | None = None) -> AuditEvent:
    """Append one validated event and update the stored chain anchor."""
    log = _repo(log)
    clean_kind, clean_actor, clean_target = _kind(kind), _actor(actor), _target(target)
    clean_detail = _detail(detail)
    clean_ts = _timestamp(log.clock()) if timestamp is None else _timestamp(timestamp)
    if log.events:
        last = log.events[-1]
        seq = last.sequence + 1
        prev = last.event_hash
        if clean_ts < last.timestamp: raise AuditError([_diag("timestamp_regression", seq, "timestamp precedes the last event")])
    else:
        seq, prev = 1, GENESIS
    event = build_event(seq, clean_kind, clean_actor, clean_target, clean_detail, clean_ts, prev)
    log.events.append(event)
    log.anchored_head = event.event_hash
    log.anchored_length = len(log.events)
    return event
def _events(source: Any) -> list[AuditEvent]:
    if isinstance(source, AuditLog):
        return list(source.events)
    if isinstance(source, (str, bytes)) or not isinstance(source, Iterable): raise TypeError("source must be an AuditLog or iterable of AuditEvent")
    events = list(source)
    if not all(isinstance(event, AuditEvent) for event in events): raise TypeError("source must contain only AuditEvent instances")
    return events
def _bounds(since: Any, until: Any) -> tuple[int | None, int | None]:
    for value, role in ((since, "since"), (until, "until")):
        if value is None:
            continue
        if isinstance(value, bool) or not isinstance(value, int): raise TypeError(f"{role} must be an integer or None")
        if value < 0: raise AuditError([_diag("invalid_range", 0, f"{role} must be non-negative")])
    if since is not None and until is not None and since > until: raise AuditError([_diag("invalid_range", 0, "since must not exceed until")])
    return since, until
def verify_chain(source: Any, expected_head: str | None = None,
                 expected_length: int | None = None) -> ChainVerification:
    """Verify hash chain integrity against stored and optional anchors."""
    if expected_head is not None and not isinstance(expected_head, str): raise TypeError("expected_head must be a string or None")
    if expected_length is not None:
        if isinstance(expected_length, bool) or not isinstance(expected_length, int): raise TypeError("expected_length must be an integer or None")
        if expected_length < 0: raise AuditError([_diag("invalid_length", 0, "expected_length must be non-negative")])
    anchored_head = anchored_length = None
    if isinstance(source, AuditLog):
        events, anchored_head, anchored_length = list(source.events), source.anchored_head, source.anchored_length
    else:
        events = _events(source)
    problems: list[Diagnostic] = []
    expected_prev, expected_seq, last_ts, computed_head = GENESIS, 1, None, GENESIS
    for index, event in enumerate(events, 1):
        if event.sequence != expected_seq:
            problems.append(_diag("sequence_gap", index, f"expected sequence {expected_seq}"))
        expected_seq = event.sequence + 1 if isinstance(event.sequence, int) and not isinstance(event.sequence, bool) else expected_seq + 1
        if event.prev_hash != expected_prev:
            problems.append(_diag("prev_hash_mismatch", index, "previous hash does not match chain"))
        clean_ts = None
        try:
            clean_kind, clean_actor, clean_target = _kind(event.kind), _actor(event.actor), _target(event.target)
            clean_detail, clean_ts = _detail(event.detail), _timestamp(event.timestamp)
            _sequence(event.sequence)
            digest = event_hash(event.sequence, clean_kind, clean_actor, clean_target,
                                dict(clean_detail), clean_ts, event.prev_hash)
        except (AuditError, TypeError) as exc:
            problems.append(_diag("invalid_event", index, str(exc)))
            digest = None
        if digest is not None:
            if not isinstance(event.event_hash, str) or not HEX64.match(event.event_hash) or not hmac.compare_digest(event.event_hash, digest):
                problems.append(_diag("event_hash_mismatch", index, "event hash does not match payload"))
            if last_ts is not None and clean_ts is not None and clean_ts < last_ts:
                problems.append(_diag("timestamp_regression", index, "event timestamp goes backwards"))
        if clean_ts is not None:
            last_ts = clean_ts
        expected_prev = event.event_hash if isinstance(event.event_hash, str) else expected_prev
        computed_head = event.event_hash if isinstance(event.event_hash, str) else computed_head
    length = len(events)
    if anchored_length is not None and length != anchored_length:
        problems.append(_diag("length_mismatch", length, f"expected length {anchored_length}"))
    if anchored_head is not None and computed_head != anchored_head:
        problems.append(_diag("head_mismatch", length, "computed head differs from anchored head"))
    if expected_length is not None and length != expected_length:
        problems.append(_diag("length_mismatch", length, f"expected length {expected_length}"))
    if expected_head is not None and computed_head != expected_head:
        problems.append(_diag("head_mismatch", length, "computed head differs from expected head"))
    return ChainVerification(not problems, length, computed_head, tuple(problems))
def query_audit(source: Any, kinds: Iterable[str] | None = None, actor: str | None = None,
                target: str | None = None, since: int | None = None, until: int | None = None,
                page: int = 1, page_size: int = 20, newest_first: bool = False) -> AuditPage:
    """Filter, order, and paginate audit events deterministically."""
    events = _events(source)
    if kinds is not None:
        if isinstance(kinds, (str, bytes)) or not isinstance(kinds, Iterable): raise TypeError("kinds must be an iterable of event kinds or None")
        kind_filter: set[str] | None = {_kind(kind) for kind in kinds}
    else:
        kind_filter = None
    clean_actor = _actor(actor) if actor is not None else None
    clean_target = _target(target) if target is not None else None
    since, until = _bounds(since, until)
    if isinstance(page, bool) or not isinstance(page, int): raise TypeError("page must be an integer")
    if page < 1: raise AuditError([_diag("invalid_page", 0, "page must be at least 1")])
    if isinstance(page_size, bool) or not isinstance(page_size, int): raise TypeError("page_size must be an integer")
    if page_size < 1 or page_size > 1000: raise AuditError([_diag("invalid_page_size", 0, "page_size must be between 1 and 1000")])
    if not isinstance(newest_first, bool): raise TypeError("newest_first must be a boolean")
    filtered = [event for event in events
                if (kind_filter is None or event.kind in kind_filter)
                and (clean_actor is None or event.actor == clean_actor)
                and (clean_target is None or event.target == clean_target)
                and (since is None or event.timestamp >= since)
                and (until is None or event.timestamp <= until)]
    ordered = sorted(filtered, key=lambda event: event.sequence, reverse=newest_first)
    total = len(ordered)
    pages = (total + page_size - 1) // page_size if total else 0
    start = (page - 1) * page_size
    items = tuple(ordered[start:start + page_size])
    return AuditPage(items, total, page, page_size, pages,
                     start + page_size < total, page > 1 and total > 0)
def audit_summary(source: Any, since: int | None = None, until: int | None = None) -> AuditSummary:
    """Summarize counts, actors, targets, and period bounds for events."""
    events = _events(source)
    since, until = _bounds(since, until)
    matched = [event for event in events
               if (since is None or event.timestamp >= since)
               and (until is None or event.timestamp <= until)]
    kind_names = sorted({event.kind for event in matched})
    actor_names = sorted({event.actor for event in matched})
    by_kind = tuple((name, sum(1 for event in matched if event.kind == name)) for name in kind_names)
    by_actor = tuple((name, sum(1 for event in matched if event.actor == name)) for name in actor_names)
    stamps = [event.timestamp for event in matched]
    return AuditSummary(len(events), len(matched), by_kind, by_actor, len(actor_names),
                        len({event.target for event in matched}),
                        min(stamps) if stamps else None, max(stamps) if stamps else None, since, until)
def seed_audit_log() -> AuditLog:
    """Build a four-event audit log using a deterministic injected clock."""
    ticks = iter([1000, 1010, 1020, 1030, 1040])
    log = AuditLog(lambda: next(ticks))
    commit = "a" * 64
    append_audit(log, "commit", "alice", commit, {"path": "docs/a.md"})
    append_audit(log, "checkout", "bob", "refs/heads/trunk")
    append_audit(log, "ref_update", "alice", "refs/heads/trunk", {"from": "0" * 64, "to": commit})
    append_audit(log, "tag", "release-bot", "v1.0.0", {"target": commit})
    return log
```
## Tests
### Input
```yaml
kind: ref_update
actor: alice
target: refs/heads/trunk
detail:
  from: "0000000000000000000000000000000000000000000000000000000000000000"
  to: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
```
### Expected
```yaml
sequence: 1
prev_hash_length: 64
event_hash_length: 64
clock_timestamp: 1000
```
```python
from dataclasses import replace
def _err(kind, fn):
    try:
        fn()
    except kind as exc:
        return exc
    raise AssertionError(f"expected {kind.__name__}")
def test_append_audit_clock_and_validation():
    ticks = iter([100, 120, 130])
    log = AuditLog(lambda: next(ticks))
    first = append_audit(log, "commit", "alice", "a" * 64, {"z": "1", "a": "2"})
    assert first == build_event(1, "commit", "alice", "a" * 64, {"a": "2", "z": "1"}, 100, GENESIS)
    assert first.sequence == 1 and first.timestamp == 100 and first.prev_hash == GENESIS
    assert first.detail == (("a", "2"), ("z", "1")) and len(first.event_hash) == 64
    assert (log.anchored_head, log.anchored_length) == (first.event_hash, 1)
    second = append_audit(log, "tag", "bob", "v1.0.0", timestamp=115)
    assert (second.sequence, second.timestamp, second.prev_hash) == (2, 115, first.event_hash)
    assert second.detail == () and second.to_dict()["detail"] == {}
    third = append_audit(log, "checkout", "carol", "refs/heads/main")
    assert (third.sequence, third.timestamp, third.prev_hash) == (3, 120, second.event_hash)
    assert (log.anchored_head, log.anchored_length) == (third.event_hash, 3)
    before = (list(log.events), log.anchored_head, log.anchored_length)
    assert _err(AuditError, lambda: append_audit(log, "tag", "bob", "v2.0.0", timestamp=90)).diagnostics[0].code == "timestamp_regression"
    assert (list(log.events), log.anchored_head, log.anchored_length) == before
    assert _err(AuditError, lambda: append_audit(log, "push", "bob", "v1.0.0")).diagnostics[0].code == "unknown_kind"
    assert _err(AuditError, lambda: append_audit(log, "tag", "Bad Name", "v1.0.0")).diagnostics[0].code == "invalid_actor"
    assert _err(AuditError, lambda: append_audit(log, "tag", "bob", "bad target!")).diagnostics[0].code == "invalid_target"
    assert _err(AuditError, lambda: append_audit(log, "tag", "bob", "v1.0.0", {"BadKey": "x"})).diagnostics[0].code == "invalid_detail"
    assert _err(AuditError, lambda: append_audit(log, "tag", "bob", "v1.0.0", {"ok": "x" * 257})).diagnostics[0].code == "invalid_detail"
    assert _err(AuditError, lambda: append_audit(log, "tag", "bob", "v1.0.0", timestamp=-1)).diagnostics[0].code == "invalid_timestamp"
    for bad in (lambda: append_audit(log, 5, "bob", "v1.0.0"), lambda: append_audit(log, "tag", 5, "v1.0.0"),
                lambda: append_audit(log, "tag", "bob", 5), lambda: append_audit(log, "tag", "bob", "v1.0.0", {"ok": 5}),
                lambda: append_audit(log, "tag", "bob", "v1.0.0", timestamp=True),
                lambda: append_audit(log, "tag", "bob", "v1.0.0", [("ok",)]), lambda: append_audit(object(), "tag", "bob", "v1.0.0")):
        _err(TypeError, bad)
    _err(TypeError, lambda: AuditLog("not-callable"))
    _err(TypeError, lambda: append_audit(AuditLog(lambda: "soon"), "tag", "bob", "v1.0.0"))
    regress = AuditLog(lambda: 50)
    regress.events.append(seed_audit_log().events[0])
    regress.anchored_head, regress.anchored_length = regress.events[0].event_hash, 1
    assert _err(AuditError, lambda: append_audit(regress, "tag", "bob", "v1.0.0", timestamp=40)).diagnostics[0].code == "timestamp_regression"
    _err(AuditError, lambda: build_event(0, "tag", "bob", "v1.0.0", None, 1, GENESIS))
    _err(AuditError, lambda: build_event(1, "tag", "bob", "v1.0.0", None, 1, "bad"))
def test_verify_chain_integrity_and_tampering():
    log = seed_audit_log()
    good = verify_chain(log)
    assert good.ok is True and good.length == 4 and good.head_hash == log.anchored_head and good.problems == ()
    assert verify_chain(log.events).ok is True and verify_chain(log.events, expected_head=log.anchored_head, expected_length=4).ok is True
    events = list(log.events)
    bad_actor = verify_chain([events[0], replace(events[1], actor="mallory"), events[2], events[3]])
    assert bad_actor.ok is False and "event_hash_mismatch" in [d.code for d in bad_actor.problems]
    bad_seq = verify_chain([events[0], replace(events[1], sequence=9), events[2], events[3]])
    assert {"sequence_gap", "event_hash_mismatch"} <= {d.code for d in bad_seq.problems}
    bad_prev = verify_chain([events[0], events[1], events[2], replace(events[3], prev_hash="f" * 64)])
    assert {"prev_hash_mismatch", "event_hash_mismatch"} <= {d.code for d in bad_prev.problems}
    bad_time = verify_chain([events[0], events[1], events[2], replace(events[3], timestamp=10)])
    assert "timestamp_regression" in [d.code for d in bad_time.problems]
    assert "invalid_event" in [d.code for d in verify_chain([replace(events[0], kind="push")] + events[1:]).problems]
    truncated = seed_audit_log()
    original_head = truncated.anchored_head
    truncated.events.pop()
    report = verify_chain(truncated)
    assert report.ok is False and {"length_mismatch", "head_mismatch"} <= {d.code for d in report.problems}
    external = verify_chain(events[:3], expected_head=original_head, expected_length=4)
    assert {"length_mismatch", "head_mismatch"} <= {d.code for d in external.problems}
    first = build_event(1, "commit", "alice", "a" * 64, {"path": "x"}, 100, GENESIS)
    second = build_event(2, "tag", "bob", "v1.0.0", None, 110, first.event_hash)
    assert verify_chain([first, second]).ok is True
    assert [d.code for d in verify_chain([first, second], expected_head=first.event_hash).problems] == ["head_mismatch"]
    assert [d.code for d in verify_chain([first, second], expected_length=3).problems] == ["length_mismatch"]
    for bad in (lambda: verify_chain("bad"), lambda: verify_chain([first, object()]),
                lambda: verify_chain([first], expected_head=5), lambda: verify_chain([first], expected_length="4")):
        _err(TypeError, bad)
    assert _err(AuditError, lambda: verify_chain([first], expected_length=-1)).diagnostics[0].code == "invalid_length"
def test_query_and_summary():
    log = seed_audit_log()
    everything = query_audit(log)
    assert everything.total == 4 and [e.sequence for e in everything.items] == [1, 2, 3, 4]
    assert (everything.pages, everything.has_next, everything.has_previous) == (1, False, False)
    assert [e.sequence for e in query_audit(log, kinds=["commit", "tag"]).items] == [1, 4]
    assert [e.sequence for e in query_audit(log, actor="alice").items] == [1, 3]
    assert [e.sequence for e in query_audit(log, target="refs/heads/trunk").items] == [2, 3]
    assert [e.sequence for e in query_audit(log, since=1010, until=1020).items] == [2, 3]
    assert query_audit(log, kinds=["tag"], actor="alice").items == ()
    assert query_audit(log, kinds=[]).total == 0 and query_audit(log, kinds=[]).pages == 0
    page1, page2 = query_audit(log, page_size=2), query_audit(log, page=2, page_size=2)
    assert [e.sequence for e in page1.items] == [1, 2] and page1.pages == 2 and page1.has_next and not page1.has_previous
    assert [e.sequence for e in page2.items] == [3, 4] and not page2.has_next and page2.has_previous
    assert query_audit(log, page=3, page_size=2).items == ()
    assert [e.sequence for e in query_audit(log, newest_first=True).items] == [4, 3, 2, 1]
    assert [e.sequence for e in query_audit(log.events, page=1, page_size=3).items] == [1, 2, 3]
    for code, bad in (("unknown_kind", lambda: query_audit(log, kinds=["push"])),
                      ("invalid_page", lambda: query_audit(log, page=0)),
                      ("invalid_page_size", lambda: query_audit(log, page_size=0)),
                      ("invalid_page_size", lambda: query_audit(log, page_size=1001)),
                      ("invalid_range", lambda: query_audit(log, since=1100, until=1000)),
                      ("invalid_range", lambda: query_audit(log, since=-1)),
                      ("invalid_actor", lambda: query_audit(log, actor="Bad Name")),
                      ("invalid_target", lambda: query_audit(log, target="bad target!"))):
        assert _err(AuditError, bad).diagnostics[0].code == code
    for bad in (lambda: query_audit(log, kinds="commit"), lambda: query_audit(log, page=True),
                lambda: query_audit(log, page_size="2"), lambda: query_audit(log, newest_first=1),
                lambda: query_audit(log, since="1000"), lambda: query_audit([object()])):
        _err(TypeError, bad)
    summary = audit_summary(log)
    assert summary.total == 4 and summary.matched == 4
    assert summary.counts_by_kind == (("checkout", 1), ("commit", 1), ("ref_update", 1), ("tag", 1))
    assert summary.counts_by_actor == (("alice", 2), ("bob", 1), ("release-bot", 1))
    assert (summary.unique_actors, summary.unique_targets) == (3, 3)
    assert (summary.period_start, summary.period_end) == (1000, 1030)
    assert (summary.since, summary.until) == (None, None)
    window = audit_summary(log, since=1010, until=1020)
    assert (window.total, window.matched) == (4, 2)
    assert window.counts_by_kind == (("checkout", 1), ("ref_update", 1))
    assert window.counts_by_actor == (("alice", 1), ("bob", 1))
    assert (window.unique_actors, window.unique_targets) == (2, 1)
    assert (window.period_start, window.period_end) == (1010, 1020)
    assert (window.since, window.until) == (1010, 1020)
    empty = audit_summary(log.events, since=2000)
    assert (empty.total, empty.matched, empty.counts_by_kind, empty.counts_by_actor) == (4, 0, (), ())
    assert (empty.unique_actors, empty.unique_targets, empty.period_start, empty.period_end) == (0, 0, None, None)
    _err(AuditError, lambda: audit_summary(log, since=1100, until=1000))
    _err(TypeError, lambda: audit_summary(log, since="1000"))
    _err(TypeError, lambda: audit_summary(None))
def _run_tests():
    tests = [test_append_audit_clock_and_validation, test_verify_chain_integrity_and_tampering,
             test_query_and_summary]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} audit repository tests")
_run_tests()
```
## Examples
### Append events with an injected clock
```python
ticks = iter([100, 110, 120])
log = AuditLog(lambda: next(ticks))
append_audit(log, "commit", "alice", "a" * 64, {"path": "docs/a.md"})
append_audit(log, "checkout", "bob", "refs/heads/trunk")
append_audit(log, "tag", "release-bot", "v1.0.0", {"target": "a" * 64})
for event in log.events:
    print(event.sequence, event.kind, event.actor, event.timestamp, event.event_hash[:12])
print("verified:", verify_chain(log).ok, "head:", log.anchored_head[:12])
```
### Query, paginate, and summarize
```python
log = seed_audit_log()
page = query_audit(log, actor="alice", page_size=1, newest_first=True)
summary = audit_summary(log, since=1010, until=1020)
print("total:", page.total, "pages:", page.pages, "seqs:", [e.sequence for e in page.items])
print("matched:", summary.matched, "kinds:", summary.counts_by_kind, "period:", summary.period_start, summary.period_end)
```
### Detect tampering and truncation
```python
from dataclasses import replace
log = seed_audit_log()
tampered = verify_chain([replace(log.events[0], actor="mallory")] + log.events[1:])
print("tamper ok:", tampered.ok, "codes:", sorted({d.code for d in tampered.problems}))
truncated_log = seed_audit_log()
truncated_log.events.pop()
report = verify_chain(truncated_log, expected_head=log.anchored_head, expected_length=4)
print("truncation ok:", report.ok, "codes:", sorted({d.code for d in report.problems}))
```
## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-audit-repository`, version `2.0.0`, four capabilities |
| Append-only hash chain with injected clock | Conformant | Prev hash, event hash, clock and timestamp regression tested |
| Tamper and truncation verification | Conformant | Sequence, prev, hash, actor, kind, timestamp, anchor tests |
| Filtered paginated queries | Conformant | Kind, actor, target, bounds, pages, ordering, errors tested |
| Summary counts and period bounds | Conformant | Kind/actor counts, unique counts, window and empty range tested |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Unknown kind or bad actor/target/detail | `AuditError` with `unknown_kind`, `invalid_actor`, `invalid_target`, `invalid_detail` | Use allowed kinds, lowercase actors, safe targets, snake_case keys |
| Clock or timestamp regression | `AuditError` with `timestamp_regression`; log unchanged | Use a monotonic clock or larger explicit timestamp |
| Negative timestamp or non-integer value | `AuditError` `invalid_timestamp` or `TypeError` | Supply a non-negative integer epoch |
| Event field edited after append | `verify_chain` reports `event_hash_mismatch` | Restore the original event or rebuild the log |
| Event removed or reordered | `verify_chain` reports `sequence_gap` and/or `prev_hash_mismatch` | Restore missing events in order |
| Tail truncated or forged chain | `verify_chain` reports `length_mismatch`, `head_mismatch` against anchors | Compare against trusted `expected_head` and `expected_length` |
| Invalid page or bound filters | `AuditError` `invalid_page`, `invalid_page_size`, `invalid_range` | Use page >= 1, size 1..1000, and ordered non-negative bounds |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `append_audit` | `append_audit(log, kind, actor, target, detail=None, timestamp=None)` | `AuditEvent` |
| `query_audit` | `query_audit(source, kinds=None, actor=None, target=None, since=None, until=None, page=1, page_size=20, newest_first=False)` | `AuditPage` |
| `verify_chain` | `verify_chain(source, expected_head=None, expected_length=None)` | `ChainVerification` |
| `audit_summary` | `audit_summary(source, since=None, until=None)` | `AuditSummary` |
| `event_hash` | `event_hash(sequence, kind, actor, target, detail, timestamp, prev_hash)` | SHA-256 hex digest |
| `build_event` | `build_event(sequence, kind, actor, target, detail, timestamp, prev_hash)` | `AuditEvent` |

## Related Modules
- [Document Store Repository](./repository.mam) — blob, commit, and checkout basics
- [Branch and Merge Repository](./branch-repository.mam) — commits, merges, and ref updates
- [Release Tag Repository](./tag-repository.mam) — immutable annotated release tags
- [Repository System](../system.mam) — composition root for this example folder

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Repository templates](../../../templates/repository/)
- [Document Store Repository](./repository.mam)
- [Tag Repository](./tag-repository.mam)
