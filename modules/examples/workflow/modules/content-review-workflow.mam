---
# MAM Metadata
id: example-content-review-workflow
name: Content Review Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic content review workflow with an injected clock and SLA policy.
  It validates content and reviewers, assigns each submission round to the
  least-loaded eligible reviewer, records approve or reject decisions, manages
  change requests across revision rounds, and summarises status counts, open
  change requests, SLA breaches, and overdue open reviews. All state lives in a
  pure in-memory review board.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - workflow
  - review
  - content

dependencies: []

capabilities:
  - assign_review
  - record_decision
  - request_changes
  - review_summary

permissions:
  filesystem:
    - read
---

# Content Review Workflow
## Purpose
Content review is a small state machine with deadlines. A submission must be
assigned to an eligible reviewer, who approves, rejects, or requests changes;
change requests open a new round, and the summary shows open work, decisions,
and SLA slips. In-memory `ReviewBoard` state uses deterministic assignment, an
injected clock, and validated policy values. Approval and rejection close an
assignment; change requests keep content open until resubmission.

## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| board | object | Yes | `ReviewBoard` with registered reviewers, policy, and injected clock |
| content | object | Yes | Submission with `content_id`, `title`, `author`, `kind`, and `risk` |
| reviewer | object | Yes | `Reviewer` with id, skill kinds, capacity, and active flag |
| content_id | string | Yes | Identifier of an existing submission on the board |
| reviewer_id | string | Yes | Identifier of the assigned reviewer |
| decision | string | Yes | Final decision `approve` or `reject` |
| note | string | No | Reviewer note; required and non-empty when rejecting |
| instructions | string | Yes | Non-empty change instructions up to the policy limit |
| priority | string | No | Change request priority `normal` or `urgent`, defaults to `normal` |

## Outputs
| Name | Type | Description |
|------|------|-------------|
| assignment | object | `Assignment` with reviewer, round, status, assignment and due times |
| decision | object | `Decision` with note, round, decided time, due time, and SLA flag |
| change_request | object | `ChangeRequest` with request id, instructions, priority, due time, resolution |
| summary | object | `ReviewSummary` with counts, breaches, overdue open items, rounds, and `to_dict()` |

## Capabilities
### assign_review
Validate content, pick the eligible active reviewer with matching skill and
capacity by lowest open load then reviewer id, and create the next round.
Resubmission resolves open change requests and starts a new round up to the limit.

### record_decision
Record `approve` or `reject` from the assigned reviewer on an active assignment,
close it at the current clock time, and flag whether the due time was met.

### request_changes
Record instructions, create a numbered change request with a normal or urgent
deadline, mark the assignment `changes_requested`, and refuse a final round.

### review_summary
Read the clock once and aggregate statuses, decisions, change requests, SLA
breaches, overdue items, and rounds; `to_dict()` returns JSON data.

## Workflow Definition
| Step | Reads | Writes | Failure policy | Diagnostic codes |
|------|-------|--------|----------------|------------------|
| `register_reviewer` | reviewer | reviewer registry | reject invalid or duplicate | `invalid_reviewer_id`, `invalid_skills`, `invalid_capacity`, `invalid_active`, `duplicate_reviewer` |
| `assign_review` | content, reviewers | assignment | reject invalid or no candidate | content diagnostics, `assignment_exists`, `already_decided`, `max_rounds_exceeded`, `no_eligible_reviewer` |
| `request_changes` | request fields | change request, assignment | reject invalid or final round | `invalid_instructions`, `invalid_priority`, `no_active_assignment`, `max_rounds_exceeded` |
| `record_decision` | decision fields | decision, assignment | reject invalid or inactive | id diagnostics, `invalid_decision`, `invalid_note`, `unknown_content`, `no_active_assignment` |
| `review_summary` | board state, clock | summary | raise on clock violation | `invalid_clock` |

- Resubmission resolves open change requests at assignment time before the new
  round starts; only the assigned reviewer may decide or request changes.
- Change deadlines are `now + revision_sla_seconds`, halved by integer floor
  division for `urgent`. Overdue means `as_of > due_at`; a slip means
  `completed_at > due_at`.

### Step: assign_review
Rounds start at 1 and rise after each change request. Eligible reviewers are
active, have the content `kind` in `skills`, are not the author, and carry fewer
than `capacity` open items; minimum `(open_load, reviewer_id)` wins and due time
is assignment time plus risk SLA.

### Step: request_changes
Requires an `assigned` round below `max_rounds`. Creates a sequential `CR-0001`
id, stores instructions and priority, marks the assignment `changes_requested`,
and sets `on_time` from the assignment due time.

### Step: record_decision
Requires an `assigned` round. Approval accepts an optional note; rejection needs
a non-empty note up to 500 characters. Closes the assignment and records
whether `now` is at or before the due time.

### Step: review_summary
Counts always include all four statuses and both decision kinds. Breaches are
sorted unique content ids completed past due; overdue items are open `assigned`
entries past due at `as_of`.

## Rules
- Content ids match `^[A-Z][A-Z0-9-]{2,31}$`; reviewer ids match
  `^[a-z][a-z0-9._-]{1,31}$`; titles are 1..`max_title_length`; authors are
  1..64; kinds are `article`, `video`, `post`, `guide`; risks are `low`,
  `medium`, `high`.
- Policy SLAs define exactly `low`, `medium`, `high` positive seconds plus
  positive `revision_sla_seconds`; `max_rounds` is 1..10; text limits are bounded.
- Reviewer skills are a non-empty tuple of unique kinds; capacity is 1..20;
  active is boolean; duplicate reviewer ids are refused.
- Clock values are non-negative integers that never decrease; violations raise
  `ReviewError` with `invalid_clock`. Closed assignments cannot be decided again.
- All state is in memory with no network, filesystem, sleeping, randomness, or
  wall clock. Wrong types raise `TypeError`; semantic refusals raise `ReviewError`.

## Workflow
```mermaid
flowchart TD
    A[register_reviewer] --> B[assign_review round 1]
    B --> C{eligible reviewer}
    C -->|no| D[ReviewError no_eligible_reviewer]
    C -->|yes| E[assignment assigned with SLA due time]
    E --> F{reviewer action}
    F -->|approve or reject| G[record_decision closes assignment]
    F -->|request changes| H{round below max}
    H -->|no| I[ReviewError max_rounds_exceeded]
    H -->|yes| J[ChangeRequest and assignment changes_requested]
    J --> K[author resubmits and assign_review]
    K --> L[resolve open change requests, round plus one]
    L --> E
    G --> M[review_summary]
    J --> M
    E --> M
    D --> M
    I --> M
```

## Python
```python
"""Deterministic content review workflow with injected clock and SLA tracking."""
from __future__ import annotations
import re
from dataclasses import dataclass, replace
from typing import Any, Callable, Mapping, Sequence
CONTENT_ID_RE = re.compile(r"^[A-Z][A-Z0-9-]{2,31}$")
REVIEWER_ID_RE = re.compile(r"^[a-z][a-z0-9._-]{1,31}$")
KINDS = ("article", "video", "post", "guide"); RISKS = ("low", "medium", "high")
DECISIONS = ("approve", "reject"); PRIORITIES = ("normal", "urgent")
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem attached to a review exception."""
    code: str; subject: str; message: str
class ReviewError(ValueError):
    """Semantic review refusal carrying immutable diagnostics."""
    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))
@dataclass(frozen=True)
class ReviewPolicy:
    """Signed SLA seconds by risk, revision deadline, and round limits."""
    sla_seconds: tuple[tuple[str, int], ...] = (("low", 259200), ("medium", 86400), ("high", 28800))
    revision_sla_seconds: int = 86400; max_rounds: int = 3
    max_title_length: int = 120; max_instructions_length: int = 500
@dataclass(frozen=True)
class Reviewer:
    """Reviewer with skill kinds, open assignment capacity, and active flag."""
    reviewer_id: str; skills: tuple[str, ...]; capacity: int = 2; active: bool = True
@dataclass(frozen=True)
class Assignment:
    """One review round assigned to one reviewer."""
    content_id: str; reviewer_id: str; round: int; assigned_at: int; due_at: int
    status: str; completed_at: int | None = None
@dataclass(frozen=True)
class Decision:
    """Final approve or reject decision for one assignment round."""
    content_id: str; reviewer_id: str; decision: str; note: str | None; round: int
    decided_at: int; due_at: int; sla_met: bool
@dataclass(frozen=True)
class ChangeRequest:
    """Revision request created when a reviewer asks for changes."""
    request_id: str; content_id: str; reviewer_id: str; round: int
    instructions: str; priority: str; requested_at: int; due_at: int; on_time: bool
    resolved: bool = False; resolved_at: int | None = None
@dataclass(frozen=True)
class ReviewSummary:
    """Aggregated board state as of one clock reading."""
    as_of: int; total_contents: int; by_status: tuple[tuple[str, int], ...]
    decisions: tuple[tuple[str, int], ...]; change_requests_total: int
    open_change_requests: int; sla_breaches: tuple[str, ...]
    overdue_open: tuple[str, ...]; rounds_by_content: tuple[tuple[str, int], ...]
    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly dictionary of the summary."""
        return {"as_of": self.as_of, "total_contents": self.total_contents,
                "by_status": dict(self.by_status), "decisions": dict(self.decisions),
                "change_requests_total": self.change_requests_total,
                "open_change_requests": self.open_change_requests,
                "sla_breaches": list(self.sla_breaches), "overdue_open": list(self.overdue_open),
                "rounds_by_content": dict(self.rounds_by_content)}
def _validate_policy(policy: ReviewPolicy) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    slas = policy.sla_seconds
    valid_slas = isinstance(slas, tuple) and len(slas) == 3
    seen: list[str] = []
    if valid_slas:
        for item in slas:
            if not isinstance(item, tuple) or len(item) != 2:
                valid_slas = False; break
            risk, seconds = item
            if risk not in RISKS or risk in seen or isinstance(seconds, bool) or not isinstance(seconds, int) or seconds <= 0:
                valid_slas = False; break
            seen.append(risk)
        valid_slas = valid_slas and set(seen) == set(RISKS)
    if not valid_slas:
        out.append(Diagnostic("invalid_policy", "sla_seconds", "must define positive low, medium, high seconds"))
    for name, low, high in (("revision_sla_seconds", 1, 10**9), ("max_rounds", 1, 10),
                            ("max_title_length", 1, 200), ("max_instructions_length", 1, 1000)):
        value = getattr(policy, name)
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            out.append(Diagnostic("invalid_policy", name, f"{name} must be integer {low}..{high}"))
    return out
def _coerce_policy(policy: ReviewPolicy | None) -> ReviewPolicy:
    if policy is None: return ReviewPolicy()
    if not isinstance(policy, ReviewPolicy): raise TypeError("policy must be a ReviewPolicy or None")
    problems = _validate_policy(policy)
    if problems: raise ReviewError(problems)
    return policy
def _validate_reviewer(reviewer: Reviewer) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    if not isinstance(reviewer.reviewer_id, str) or not REVIEWER_ID_RE.match(reviewer.reviewer_id):
        out.append(Diagnostic("invalid_reviewer_id", "reviewer_id", "reviewer_id must match lowercase id rules"))
    if not isinstance(reviewer.skills, tuple) or not reviewer.skills:
        out.append(Diagnostic("invalid_skills", "skills", "skills must be a non-empty tuple"))
    elif any(skill not in KINDS for skill in reviewer.skills) or len(set(reviewer.skills)) != len(reviewer.skills):
        out.append(Diagnostic("invalid_skills", "skills", "skills must be unique content kinds"))
    if isinstance(reviewer.capacity, bool) or not isinstance(reviewer.capacity, int) or not 1 <= reviewer.capacity <= 20:
        out.append(Diagnostic("invalid_capacity", "capacity", "capacity must be integer 1..20"))
    if not isinstance(reviewer.active, bool):
        out.append(Diagnostic("invalid_active", "active", "active must be a boolean"))
    return out
def _validate_content(content: Any, policy: ReviewPolicy) -> list[Diagnostic]:
    if not isinstance(content, Mapping):
        return [Diagnostic("invalid_content", "content", "content must be a mapping")]
    out: list[Diagnostic] = []
    content_id = content.get("content_id")
    if not isinstance(content_id, str) or not CONTENT_ID_RE.match(content_id):
        out.append(Diagnostic("invalid_content_id", "content_id", "content_id must match uppercase id rules"))
    title = content.get("title")
    if not isinstance(title, str) or not title.strip() or len(title) > policy.max_title_length:
        out.append(Diagnostic("invalid_title", "title", f"title must be 1..{policy.max_title_length} characters"))
    author = content.get("author")
    if not isinstance(author, str) or not author.strip() or len(author) > 64:
        out.append(Diagnostic("invalid_author", "author", "author must be 1..64 characters"))
    if content.get("kind") not in KINDS:
        out.append(Diagnostic("invalid_kind", "kind", "kind must be article, video, post, or guide"))
    if content.get("risk") not in RISKS:
        out.append(Diagnostic("invalid_risk", "risk", "risk must be low, medium, or high"))
    return out
def _normalise_content(content: Mapping[str, Any]) -> dict[str, str]:
    return {key: str(content[key]).strip() for key in ("content_id", "title", "author", "kind", "risk")}
def _read_clock(clock: Callable[[], int], last: int | None = None) -> int:
    value = clock()
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ReviewError((Diagnostic("invalid_clock", "clock", "clock must return a non-negative integer"),))
    if last is not None and value < last:
        raise ReviewError((Diagnostic("invalid_clock", "clock", "clock must be non-decreasing"),))
    return value
class ReviewBoard:
    """Pure in-memory review board with injected clock and validated policy."""
    def __init__(self, clock: Callable[[], int], policy: ReviewPolicy | None = None) -> None:
        if not callable(clock): raise TypeError("clock must be callable")
        self.clock = clock; self.policy = _coerce_policy(policy)
        self.reviewers: dict[str, Reviewer] = {}; self.contents: dict[str, dict[str, str]] = {}
        self.history: list[Assignment] = []; self.current: dict[str, Assignment] = {}
        self.decisions: list[Decision] = []; self.change_requests: list[ChangeRequest] = []
        self._last_time: int | None = None
    def _now(self) -> int:
        self._last_time = _read_clock(self.clock, self._last_time)
        return self._last_time
    def register_reviewer(self, reviewer: Reviewer) -> None:
        """Register a validated reviewer once."""
        if not isinstance(reviewer, Reviewer): raise TypeError("reviewer must be a Reviewer")
        problems = _validate_reviewer(reviewer)
        if problems: raise ReviewError(problems)
        if reviewer.reviewer_id in self.reviewers:
            raise ReviewError((Diagnostic("duplicate_reviewer", reviewer.reviewer_id, "reviewer is already registered"),))
        self.reviewers[reviewer.reviewer_id] = reviewer
    def open_load(self, reviewer_id: str) -> int:
        """Count current assigned items for a reviewer."""
        return sum(1 for item in self.current.values() if item.reviewer_id == reviewer_id and item.status == "assigned")
def _replace_assignment(board: ReviewBoard, updated: Assignment) -> None:
    board.current[updated.content_id] = updated
    for index in range(len(board.history) - 1, -1, -1):
        item = board.history[index]
        if item.content_id == updated.content_id and item.round == updated.round:
            board.history[index] = updated; return
def _require_id(value: Any, subject: str, pattern: re.Pattern[str], code: str) -> None:
    if not isinstance(value, str) or not pattern.match(value):
        raise ReviewError((Diagnostic(code, subject, f"{subject} is not a valid identifier"),))
def assign_review(board: ReviewBoard, content: Mapping[str, Any]) -> Assignment:
    """Assign the next review round to the deterministic best eligible reviewer."""
    if not isinstance(board, ReviewBoard): raise TypeError("board must be a ReviewBoard")
    problems = _validate_content(content, board.policy)
    if problems: raise ReviewError(problems)
    normalized = _normalise_content(content); content_id = normalized["content_id"]
    previous = board.current.get(content_id); next_round = 1
    if previous is not None:
        if previous.status == "assigned":
            raise ReviewError((Diagnostic("assignment_exists", content_id, "content already has an active assignment"),))
        if previous.status in ("approved", "rejected"):
            raise ReviewError((Diagnostic("already_decided", content_id, "content already has a final decision"),))
        if previous.status != "changes_requested":
            raise ReviewError((Diagnostic("invalid_state", content_id, "assignment state cannot be reassigned"),))
        if previous.round >= board.policy.max_rounds:
            raise ReviewError((Diagnostic("max_rounds_exceeded", content_id, "content reached the round limit"),))
        next_round = previous.round + 1
    eligible: list[tuple[int, str]] = []
    for reviewer in board.reviewers.values():
        if not reviewer.active or normalized["kind"] not in reviewer.skills: continue
        if reviewer.reviewer_id == normalized["author"]: continue
        load = board.open_load(reviewer.reviewer_id)
        if load < reviewer.capacity: eligible.append((load, reviewer.reviewer_id))
    if not eligible:
        raise ReviewError((Diagnostic("no_eligible_reviewer", content_id, "no active reviewer with skill and capacity"),))
    _, reviewer_id = min(eligible); assigned_at = board._now()
    if previous is not None:
        board.change_requests = [replace(cr, resolved=True, resolved_at=assigned_at)
                                 if cr.content_id == content_id and not cr.resolved else cr
                                 for cr in board.change_requests]
    sla = dict(board.policy.sla_seconds)[normalized["risk"]]
    assignment = Assignment(content_id, reviewer_id, next_round, assigned_at, assigned_at + sla, "assigned")
    board.contents[content_id] = normalized; board.current[content_id] = assignment
    board.history.append(assignment)
    return assignment
def record_decision(board: ReviewBoard, content_id: str, reviewer_id: str, decision: str,
                    note: str | None = None) -> Decision:
    """Record a final approve or reject decision on an active assignment."""
    if not isinstance(board, ReviewBoard): raise TypeError("board must be a ReviewBoard")
    _require_id(content_id, "content_id", CONTENT_ID_RE, "invalid_content_id")
    _require_id(reviewer_id, "reviewer_id", REVIEWER_ID_RE, "invalid_reviewer_id")
    if decision not in DECISIONS:
        raise ReviewError((Diagnostic("invalid_decision", content_id, "decision must be approve or reject"),))
    if note is not None and (not isinstance(note, str) or len(note) > 500):
        raise ReviewError((Diagnostic("invalid_note", content_id, "note must be a string up to 500 characters"),))
    cleaned_note = note.strip() if isinstance(note, str) else None
    if decision == "reject" and not cleaned_note:
        raise ReviewError((Diagnostic("invalid_note", content_id, "rejection requires a non-empty note"),))
    assignment = board.current.get(content_id)
    if assignment is None:
        raise ReviewError((Diagnostic("unknown_content", content_id, "content has no assignment"),))
    if assignment.reviewer_id != reviewer_id:
        raise ReviewError((Diagnostic("reviewer_mismatch", content_id, "only the assigned reviewer may decide"),))
    if assignment.status != "assigned":
        raise ReviewError((Diagnostic("no_active_assignment", content_id, f"assignment is {assignment.status}"),))
    now = board._now(); status = "approved" if decision == "approve" else "rejected"
    _replace_assignment(board, replace(assignment, status=status, completed_at=now))
    record = Decision(content_id, reviewer_id, decision, cleaned_note, assignment.round,
                      now, assignment.due_at, now <= assignment.due_at)
    board.decisions.append(record)
    return record
def request_changes(board: ReviewBoard, content_id: str, reviewer_id: str, instructions: str,
                    priority: str = "normal") -> ChangeRequest:
    """Open a change request and move the active assignment to changes_requested."""
    if not isinstance(board, ReviewBoard): raise TypeError("board must be a ReviewBoard")
    _require_id(content_id, "content_id", CONTENT_ID_RE, "invalid_content_id")
    _require_id(reviewer_id, "reviewer_id", REVIEWER_ID_RE, "invalid_reviewer_id")
    if not isinstance(instructions, str) or not instructions.strip() or len(instructions.strip()) > board.policy.max_instructions_length:
        raise ReviewError((Diagnostic("invalid_instructions", content_id, "instructions must be non-empty and within the policy limit"),))
    if priority not in PRIORITIES:
        raise ReviewError((Diagnostic("invalid_priority", content_id, "priority must be normal or urgent"),))
    assignment = board.current.get(content_id)
    if assignment is None:
        raise ReviewError((Diagnostic("unknown_content", content_id, "content has no assignment"),))
    if assignment.reviewer_id != reviewer_id:
        raise ReviewError((Diagnostic("reviewer_mismatch", content_id, "only the assigned reviewer may request changes"),))
    if assignment.status != "assigned":
        raise ReviewError((Diagnostic("no_active_assignment", content_id, f"assignment is {assignment.status}"),))
    if assignment.round >= board.policy.max_rounds:
        raise ReviewError((Diagnostic("max_rounds_exceeded", content_id, "final round requires approve or reject"),))
    now = board._now()
    _replace_assignment(board, replace(assignment, status="changes_requested", completed_at=now))
    seconds = board.policy.revision_sla_seconds // 2 if priority == "urgent" else board.policy.revision_sla_seconds
    request = ChangeRequest(f"CR-{len(board.change_requests) + 1:04d}", content_id, reviewer_id,
                            assignment.round, instructions.strip(), priority, now, now + seconds,
                            now <= assignment.due_at)
    board.change_requests.append(request)
    return request
def review_summary(board: ReviewBoard) -> ReviewSummary:
    """Aggregate board state using one reading of the injected clock."""
    if not isinstance(board, ReviewBoard): raise TypeError("board must be a ReviewBoard")
    as_of = board._now()
    status_counts = {name: 0 for name in ("assigned", "changes_requested", "approved", "rejected")}
    for item in board.current.values(): status_counts[item.status] = status_counts.get(item.status, 0) + 1
    decision_counts = {name: 0 for name in DECISIONS}
    for item in board.decisions: decision_counts[item.decision] = decision_counts.get(item.decision, 0) + 1
    breaches = sorted({item.content_id for item in board.history
                       if item.completed_at is not None and item.completed_at > item.due_at})
    overdue = sorted(cid for cid, item in board.current.items()
                     if item.status == "assigned" and as_of > item.due_at)
    rounds = tuple(sorted((cid, item.round) for cid, item in board.current.items()))
    return ReviewSummary(as_of, len(board.current), tuple(status_counts.items()),
                         tuple(decision_counts.items()), len(board.change_requests),
                         sum(1 for cr in board.change_requests if not cr.resolved),
                         tuple(breaches), tuple(overdue), rounds)
```

## Tests
### Input
```yaml
content: {content_id: ART-001, title: Delivery notes, author: alice, kind: article, risk: medium}
policy: {revision_sla_seconds: 86400, max_rounds: 3}
reviewers:
  - {reviewer_id: r1, skills: [article, guide], capacity: 2}
  - {reviewer_id: r2, skills: [article, video], capacity: 1}
```
### Expected
```yaml
assigned_round: 1
assigned_reviewer: r1
due_at: 87400
decision_status: approved
summary_statuses: {assigned: 0, changes_requested: 0, approved: 1, rejected: 0}
```
```python
class _Clock:
    def __init__(self, value=1000): self.value = value
    def __call__(self): return self.value
def _content(**overrides):
    content = {"content_id": "ART-001", "title": "Delivery notes", "author": "alice",
               "kind": "article", "risk": "medium"}
    content.update(overrides); return content
def _board(clock=None, policy=None):
    board = ReviewBoard(clock or _Clock(1000), policy)
    board.register_reviewer(Reviewer("r1", ("article", "guide"), 2, True))
    board.register_reviewer(Reviewer("r2", ("article", "video"), 1, True))
    board.register_reviewer(Reviewer("r3", ("video",), 2, True))
    board.register_reviewer(Reviewer("r4", ("article",), 2, False))
    return board
def _expect_error(fn, code, label="refusal"):
    try: fn()
    except ReviewError as exc: assert exc.diagnostics[0].code == code, (exc.diagnostics, code)
    else: raise AssertionError(f"{label} must raise ReviewError {code}")
def _expect_type_error(fn):
    try: fn()
    except TypeError: pass
    else: raise AssertionError("wrong type must raise TypeError")
def test_assign_review_is_deterministic_and_validates():
    board = _board()
    first = assign_review(board, _content())
    assert (first.reviewer_id, first.round, first.status, first.assigned_at, first.due_at) == ("r1", 1, "assigned", 1000, 87400)
    second = assign_review(board, _content(content_id="ART-002")); third = assign_review(board, _content(content_id="ART-003"))
    assert second.reviewer_id == "r2" and board.open_load("r2") == 1
    assert third.reviewer_id == "r1" and board.open_load("r1") == 2
    _expect_error(lambda: assign_review(board, _content(content_id="ART-004")), "no_eligible_reviewer")
    assert assign_review(board, _content(content_id="VID-001", kind="video")).reviewer_id == "r3"
    _expect_error(lambda: assign_review(board, _content()), "assignment_exists")
    self_board = ReviewBoard(_Clock(1000)); self_board.register_reviewer(Reviewer("alice", ("article",), 5, True))
    _expect_error(lambda: assign_review(self_board, _content()), "no_eligible_reviewer")
    bad = _content(content_id="x", title="", author="", kind="podcast", risk="extreme")
    try: assign_review(board, bad)
    except ReviewError as exc:
        assert {d.code for d in exc.diagnostics} == {"invalid_content_id", "invalid_title", "invalid_author", "invalid_kind", "invalid_risk"}
    else: raise AssertionError("invalid content must be refused")
    _expect_error(lambda: assign_review(board, "content"), "invalid_content")
    _expect_error(lambda: board.register_reviewer(Reviewer("r1", ("article",), 1, True)), "duplicate_reviewer")
    for reviewer, code in ((Reviewer("Bad", ("article",), 1, True), "invalid_reviewer_id"),
                           (Reviewer("r9", (), 1, True), "invalid_skills"),
                           (Reviewer("r9", ("article",), 0, True), "invalid_capacity"),
                           (Reviewer("r9", ("article",), 1, "yes"), "invalid_active")):
        _expect_error(lambda r=reviewer: board.register_reviewer(r), code)
def test_record_decision_validation_approve_and_reject():
    clock = _Clock(1000); board = _board(clock); assign_review(board, _content())
    _expect_error(lambda: record_decision(board, "ART-001", "r2", "approve"), "reviewer_mismatch")
    _expect_error(lambda: record_decision(board, "ART-001", "r1", "maybe"), "invalid_decision")
    _expect_error(lambda: record_decision(board, "ART-001", "r1", "reject"), "invalid_note")
    decision = record_decision(board, "ART-001", "r1", "approve", "Looks good")
    assert (decision.decision, decision.note, decision.decided_at, decision.due_at, decision.round) == ("approve", "Looks good", 1000, 87400, 1)
    assert decision.sla_met and board.current["ART-001"].status == "approved" and board.current["ART-001"].completed_at == 1000
    _expect_error(lambda: record_decision(board, "ART-001", "r1", "approve"), "no_active_assignment")
    _expect_error(lambda: record_decision(board, "VID-999", "r1", "approve"), "unknown_content")
    clock.value = 2000; assign_review(board, _content(content_id="ART-002", risk="high")); clock.value = 40000
    late = record_decision(board, "ART-002", "r1", "reject", "Off topic")
    assert late.decision == "reject" and late.note == "Off topic" and late.sla_met is False
    assert board.current["ART-002"].status == "rejected"
def test_request_changes_rounds_resolution_and_limits():
    clock = _Clock(1000); policy = ReviewPolicy(revision_sla_seconds=86400, max_rounds=2); board = _board(clock, policy)
    assign_review(board, _content())
    cr = request_changes(board, "ART-001", "r1", "Tighten the intro", priority="urgent")
    assert (cr.request_id, cr.round, cr.priority, cr.requested_at, cr.due_at, cr.on_time, cr.resolved) == ("CR-0001", 1, "urgent", 1000, 44200, True, False)
    assert board.current["ART-001"].status == "changes_requested" and board.current["ART-001"].completed_at == 1000
    for call, code in ((lambda: request_changes(board, "ART-001", "r1", "again"), "no_active_assignment"),
                       (lambda: request_changes(board, "ART-001", "r2", "again"), "reviewer_mismatch"),
                       (lambda: request_changes(board, "ART-002", "r1", "x"), "unknown_content"),
                       (lambda: request_changes(board, "ART-001", "r1", " "), "invalid_instructions"),
                       (lambda: request_changes(board, "ART-001", "r1", "x", "later"), "invalid_priority")):
        _expect_error(call, code)
    clock.value = 2000
    second = assign_review(board, _content(title="Delivery notes v2"))
    assert (second.round, second.reviewer_id, second.assigned_at, second.due_at) == (2, "r1", 2000, 88400)
    assert board.change_requests[0].resolved and board.change_requests[0].resolved_at == 2000
    assert board.contents["ART-001"]["title"] == "Delivery notes v2"
    _expect_error(lambda: request_changes(board, "ART-001", "r1", "One more round"), "max_rounds_exceeded")
    final = record_decision(board, "ART-001", "r1", "approve")
    assert final.round == 2 and board.current["ART-001"].status == "approved"
    clock.value = 3000; assign_review(board, _content(content_id="ART-003"))
    normal = request_changes(board, "ART-003", "r1", "Normal revision")
    assert (normal.request_id, normal.due_at, normal.priority) == ("CR-0002", 89400, "normal")
    strict = _board(_Clock(1000), ReviewPolicy(max_rounds=1)); assign_review(strict, _content())
    _expect_error(lambda: request_changes(strict, "ART-001", "r1", "No rounds left"), "max_rounds_exceeded")
def test_review_summary_counts_breaches_overdue_and_dict():
    clock = _Clock(1000)
    policy = ReviewPolicy(sla_seconds=(("low", 1000), ("medium", 500), ("high", 100)), revision_sla_seconds=200, max_rounds=3)
    board = ReviewBoard(clock, policy); board.register_reviewer(Reviewer("r1", KINDS, 5, True))
    assign_review(board, _content(content_id="ART-001", risk="high"))
    assign_review(board, _content(content_id="ART-002", risk="medium"))
    clock.value = 1200; record_decision(board, "ART-002", "r1", "approve")
    clock.value = 1200; assign_review(board, _content(content_id="ART-003", risk="high")); clock.value = 1250
    request_changes(board, "ART-003", "r1", "Fix title")
    clock.value = 1300; assign_review(board, _content(content_id="ART-003", title="Fixed", risk="high"))
    clock.value = 1401; record_decision(board, "ART-003", "r1", "reject", "Still unclear")
    summary = review_summary(board)
    assert summary.as_of == 1401 and summary.total_contents == 3
    assert dict(summary.by_status) == {"assigned": 1, "changes_requested": 0, "approved": 1, "rejected": 1}
    assert dict(summary.decisions) == {"approve": 1, "reject": 1} and (summary.change_requests_total, summary.open_change_requests) == (1, 0)
    assert summary.sla_breaches == ("ART-003",) and summary.overdue_open == ("ART-001",)
    assert dict(summary.rounds_by_content) == {"ART-001": 1, "ART-002": 1, "ART-003": 2}
    as_dict = summary.to_dict()
    assert as_dict["sla_breaches"] == ["ART-003"] and as_dict["overdue_open"] == ["ART-001"] and as_dict["rounds_by_content"]["ART-003"] == 2
    assign_review(board, _content(content_id="ART-004", risk="low")); open_cr = request_changes(board, "ART-004", "r1", "More detail")
    assert (open_cr.request_id, open_cr.resolved, open_cr.on_time) == ("CR-0002", False, True)
    later = review_summary(board)
    assert later.total_contents == 4 and later.open_change_requests == 1
    assert dict(later.by_status) == {"assigned": 1, "changes_requested": 1, "approved": 1, "rejected": 1} and dict(later.rounds_by_content)["ART-004"] == 1
def test_policy_clock_and_type_contracts():
    for policy in (ReviewPolicy(sla_seconds=(("low", 1), ("medium", 1))),
                   ReviewPolicy(sla_seconds=(("low", 1), ("medium", 1), ("high", True))),
                   ReviewPolicy(revision_sla_seconds=0), ReviewPolicy(max_rounds=11),
                   ReviewPolicy(max_title_length=0), ReviewPolicy(max_instructions_length=0)):
        _expect_error(lambda p=policy: ReviewBoard(_Clock(1000), p), "invalid_policy")
    clock = _Clock(1000); board = _board(clock); assign_review(board, _content()); clock.value = 900
    _expect_error(lambda: record_decision(board, "ART-001", "r1", "approve"), "invalid_clock")
    for bad_clock in (lambda: True, lambda: -1, lambda: "now"):
        bad_board = ReviewBoard(bad_clock); bad_board.register_reviewer(Reviewer("r1", ("article",), 1, True))
        _expect_error(lambda b=bad_board: assign_review(b, _content()), "invalid_clock")
    for call in (lambda: ReviewBoard(5), lambda: assign_review("board", _content()),
                 lambda: record_decision("board", "ART-001", "r1", "approve"),
                 lambda: request_changes("board", "ART-001", "r1", "fix"), lambda: review_summary("board")):
        _expect_type_error(call)
def _run_tests():
    tests = [test_assign_review_is_deterministic_and_validates,
             test_record_decision_validation_approve_and_reject,
             test_request_changes_rounds_resolution_and_limits,
             test_review_summary_counts_breaches_overdue_and_dict,
             test_policy_clock_and_type_contracts]
    for test in tests: test()
    print(f"PASS: {len(tests)} content review workflow tests")
_run_tests()
```

## Examples
### Assign, approve, and summarise
```python
clock = _Clock(1700000000); board = _board(clock)
assignment = assign_review(board, _content(content_id="ART-010", title="Launch plan", author="bob", risk="high"))
decision = record_decision(board, "ART-010", assignment.reviewer_id, "approve", "Ready to publish")
print("assigned:", assignment.reviewer_id, "round:", assignment.round, "due:", assignment.due_at)
print("decision:", decision.decision, "sla_met:", decision.sla_met, "summary:", review_summary(board).to_dict())
```
### Request changes, resubmit, and inspect the revision loop
```python
clock = _Clock(1700000000); board = _board(clock); assign_review(board, _content(content_id="ART-020", title="Draft"))
request = request_changes(board, "ART-020", "r1", "Add sources", priority="urgent")
print("request:", request.request_id, "due at:", request.due_at, "on time:", request.on_time)
clock.value += 3600; second = assign_review(board, _content(content_id="ART-020", title="Draft with sources"))
print("round:", second.round, "resolved:", board.change_requests[0].resolved, "open:", review_summary(board).open_change_requests)
```
### Inspect validation diagnostics
```python
board = ReviewBoard(_Clock(1000)); board.register_reviewer(Reviewer("r1", ("article",), 1, True))
assign_review(board, _content(content_id="ART-030"))
try: record_decision(board, "ART-030", "r1", "reject")
except ReviewError as exc:
    for item in exc.diagnostics: print(item.code, item.subject, "-", item.message)
```
## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity, workflow type, capabilities | Conformant | `example-content-review-workflow`, version `2.0.0`, four capabilities |
| Deterministic assignment and eligibility | Conformant | Load, lexicographic, skill, capacity, active, author-exclusion tests |
| Final decision handling and validation | Conformant | Approve, reject note requirement, wrong reviewer, closed and unknown content |
| Change request lifecycle and rounds | Conformant | Urgent and normal deadlines, resolution on resubmit, round limit tests |
| SLA, summary, clock, and policy validation | Conformant | Breach, overdue, open request, clock regression, invalid policy and type tests |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid content, reviewer, or duplicate id | `ReviewError` field diagnostics or `duplicate_reviewer` | Fix ids, fields, or register each reviewer once |
| No eligible reviewer | `ReviewError` `no_eligible_reviewer` | Add active reviewer with skill, capacity, or change author |
| Assignment active, decided, or round limit reached | `assignment_exists`, `already_decided`, or `max_rounds_exceeded` | Wait for decision, new content id, or decide final round |
| Wrong reviewer or inactive assignment | `reviewer_mismatch` or `no_active_assignment` | Act only as assigned reviewer on an assigned round |
| Invalid note, instructions, or priority | `invalid_note`, `invalid_instructions`, or `invalid_priority` | Supply valid text and normal or urgent priority |
| Clock regression, invalid clock, or wrong type | `ReviewError` `invalid_clock` or `TypeError` | Inject monotonic seconds and pass documented classes |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `assign_review` | `assign_review(board, content)` | `Assignment` |
| `record_decision` | `record_decision(board, content_id, reviewer_id, decision, note=None)` | `Decision` |
| `request_changes` | `request_changes(board, content_id, reviewer_id, instructions, priority="normal")` | `ChangeRequest` |
| `review_summary` | `review_summary(board)` | `ReviewSummary` |
| `ReviewBoard` | `ReviewBoard(clock, policy=None)` | Stateful in-memory board |
| `ReviewPolicy` | `ReviewPolicy(sla_seconds=..., revision_sla_seconds=86400, max_rounds=3, ...)` | Immutable policy |

## Related Modules
- [Ledger Extract Transform Load](./workflow.mam) - reference three-step pipeline with retry-safe loads
- [Order Fulfillment Workflow](./order-workflow.mam) - ordered steps, bounded retries, reverse compensation
- [Data Sync Workflow](./data-sync-workflow.mam) - snapshot diff, conflict rules, resumable checkpoints
- [Release Pipeline Workflow](./release-workflow.mam) - version planning, checksums, gates, publish plan
- [Workflow System](../system.mam) - composition root for the workflow example folder

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Workflow templates](../../../templates/workflow/)
- [Ledger Extract Transform Load](./workflow.mam)
- [Runtime templates](../../../templates/runtime/)
