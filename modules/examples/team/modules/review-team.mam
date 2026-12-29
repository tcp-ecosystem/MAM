---
# MAM Metadata
id: example-review-team
name: Code Review Team
version: 2.0.0
type: team
author: MAM Team
description: >
  A deterministic code review team that scores change risk, assigns code owner,
  security and test reviewers, collects structured reviews, resolves approval
  with required checks and lead override rules, and emits an auditable review
  report with injected-clock deadlines and diagnostics.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - example
  - team
  - review
dependencies: []
capabilities:
  - assign_reviewers
  - collect_reviews
  - resolve_review
  - review_report
permissions:
  filesystem:
    - read
---

# Code Review Team
## Purpose
Code Review Team turns a change request into a review decision. The `review_lead`
leads and owns assignment, conflict resolution and reporting. `code_owner` owns
correctness and maintainability, `security_reviewer` owns auth, secrets,
dependencies and data exposure, and `test_reviewer` verifies regression
coverage. Reviewers are assigned from declared risk, not availability.
Every stage is a pure in-memory artifact with an explicit `HandoffRecord`.
Deadlines and timestamps come from an injected `clock`, so repeated runs produce
identical reports with no wall-clock reads, network calls or repository writes.
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| change | object | Yes | Change with `id`, `title`, `author`, `files` and optional `lines_added`, `risk_tags` |
| clock | callable | No | Zero-argument clock returning an aware `datetime` |
| roster | object | No | Partial mapping of reviewer role to owner handle |
| max_reviewers | number | No | Reviewer cap from 1 to 3, defaults to 3 |
| reviews | list | Yes | Reviews with `reviewer`, `verdict` and optional `blocking_issues`, `notes` |
| checks | object | No | Required check results as booleans or `passed`/`failed` |
| override | object | No | `{by, rationale}`; `by` must be `review_lead`, rationale 10+ chars |
## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `assigned`, `collected`, `incomplete`, `resolved`, `blocked` or `complete` |
| assignments | list | Reviewer role, owner, focus and reporting line |
| collected | list | Normalized reviews with verdicts and blocking counts |
| decision | string | `approved`, `changes_requested` or `blocked` |
| report | object | Final risk, metrics, checks, decision and diagnostics |
| diagnostics | list | Risk, cap, deadline, resolution and report records |
## Team Shape

| Role | Lead | Reports To | Focus |
|------|------|------------|-------|
| `review_lead` | Yes | `engineering_management` | Assignment, resolution and reporting |
| `code_owner` | No | `review_lead` | Correctness, maintainability and API compatibility |
| `security_reviewer` | No | `review_lead` | Auth, secrets, dependencies and data exposure |
| `test_reviewer` | No | `review_lead` | Regression coverage, edge cases and test quality |
The lead coordinates and decides but is not a reviewer. `code_owner` is always
assigned; `security_reviewer` joins for high/critical risk, security areas or
security tags; `test_reviewer` joins for tests, 50+ lines or medium+ risk. If
`max_reviewers` truncates roles, priority is code owner, security, then test.
### Delegation Order
1. `assign_reviewers` scores risk, selects roles and emits `assign_reviewers`.
2. `collect_reviews` validates reviews and emits `collect_reviews`.
3. `resolve_review` checks required checks, applies override rules, emits `resolve_review`.
4. `review_report` validates the chain and returns the report.
## Capabilities
### assign_reviewers
`assign_reviewers(change, clock=None, roster=None, max_reviewers=3)` validates
the change, classifies areas, computes a 0–100 risk score and level, selects
roles in priority order, enforces distinct owners and sets a clock-based
deadline. Returns assignments, required checks, risk, deadline and handoff.
### collect_reviews
`collect_reviews(change, assignment_result, reviews, clock=None)` verifies the
assignment, rejects malformed, duplicate or unassigned reviewers, normalizes
verdicts and blocking counts, reports missing reviewers as `incomplete` and
warns when the deadline has passed.
### resolve_review
`resolve_review(change, assignment_result, collection_result, checks=None,
override=None, clock=None)` blocks incomplete reviews or failed checks, returns
`changes_requested` for blocking verdicts and approves clean runs. A valid lead
override may approve non-blocking feedback when checks pass; it never bypasses
failed checks or blocking issues.
### review_report
`review_report(change, assignment_result, collection_result, resolution_result,
clock=None)` verifies artifact identity and status, computes turnaround minutes,
compiles risk, reviewer, check and decision metrics, and returns the report.
Tampered artifacts raise `ArtifactError`.
## Rules
- Change inputs require non-empty `id`, `title`, `author` and `files` list.
- Risk capped at 100: critical 70+, high 45+, medium 20+, low below 20.
- Deadlines from assignment: low 24h, medium 12h, high 4h, critical 1h.
- Reviewer owners must be distinct; unknown roles raise `ConfigurationError`.
- Reviews target assigned reviewers; duplicates and bad verdicts raise `ReviewInputError`.
- Required checks must pass before approval; overrides never bypass checks.
- Overrides require `by == review_lead` and rationale of at least 10 characters.
- Artifacts must agree on `change_id` and status; mismatches raise `ArtifactError`.
## Workflow

```mermaid
flowchart TD
    A[change request] --> B[validate and classify files]
    B --> C[compute risk score and level]
    C --> D[select required reviewer roles]
    D --> E[assign distinct owners and deadline]
    E --> F[collect submitted reviews]
    F --> G{all submitted and checks passed}
    G -->|no| H[blocked with reasons]
    G -->|yes| I{blocking request changes}
    I -->|no| J[approved]
    I -->|yes| K{valid lead override}
    K -->|yes| J
    K -->|no| L[changes requested]
    H --> M[build review report]
    J --> M
    L --> M
```
## Python
```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional
ROLES = ("code_owner", "security_reviewer", "test_reviewer")
ROLE_FOCUS = {"review_lead": "Assigns reviewers, resolves conflicts and owns the report",
              "code_owner": "Reviews correctness, maintainability and API compatibility",
              "security_reviewer": "Reviews auth, secrets, dependencies and data exposure",
              "test_reviewer": "Reviews regression coverage, edge cases and test quality"}
DEFAULT_ROSTER = {"code_owner": "maintainer.oncall", "security_reviewer": "security.oncall",
                  "test_reviewer": "test.oncall"}
DEADLINE_HOURS = {"low": 24, "medium": 12, "high": 4, "critical": 1}
VERDICTS = ("approve", "request_changes", "comment")
TAG_WEIGHTS = {"breaking": 20, "security": 15, "migration": 15,
               "hotfix": 10, "dependency": 10, "regression": 10}
FIXED_EPOCH = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
class ReviewError(ValueError):
    """Base error for code review contract violations."""
class ReviewInputError(ReviewError):
    """Raised when a change, review or override input is malformed."""
class ConfigurationError(ReviewError):
    """Raised when roster or reviewer configuration is invalid."""
class ArtifactError(ReviewError):
    """Raised when a prior review artifact is missing or inconsistent."""
@dataclass(frozen=True)
class HandoffRecord:
    """Immutable record of an artifact passed between team roles."""
    sender: str
    receiver: str
    kind: str
    payload: Dict[str, Any]
    created_at: str
    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return dict(sender=self.sender, receiver=self.receiver, kind=self.kind,
                    payload=dict(self.payload), created_at=self.created_at)
def _now(clock: Optional[Callable[[], datetime]]) -> datetime:
    """Resolve an injected clock to aware UTC."""
    value = (clock or (lambda: FIXED_EPOCH))()
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ConfigurationError("clock must return aware datetime")
    return value.astimezone(timezone.utc)
def _iso(value: datetime) -> str:
    """Format an aware datetime deterministically."""
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
def _parse_iso(value: Any, field: str) -> datetime:
    """Parse an ISO-8601 timestamp into aware UTC."""
    if not isinstance(value, str) or not value.strip():
        raise ReviewInputError(f"{field} must be an ISO timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise ReviewInputError(f"{field} is not a valid timestamp") from exc
    return (parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed).astimezone(timezone.utc)
def _diag(code: str, severity: str, message: str, field: str) -> Dict[str, str]:
    """Create a diagnostic dictionary."""
    return {"code": code, "severity": severity, "message": message, "field": field}
def _artifact(artifact: Any, name: str) -> Dict[str, Any]:
    """Ensure an artifact is a non-empty mapping."""
    if not isinstance(artifact, Mapping) or not artifact:
        raise ArtifactError(f"{name} must be a non-empty artifact mapping")
    return dict(artifact)
def validate_change(change: Any) -> Dict[str, Any]:
    """Validate and normalize a change request."""
    if not isinstance(change, Mapping):
        raise ReviewInputError("change must be a mapping")
    for field in ("id", "title", "author"):
        if not isinstance(change.get(field), str) or not change[field].strip():
            raise ReviewInputError(f"change.{field} must be a non-empty string")
    files = change.get("files")
    if not isinstance(files, (list, tuple)) or not files or not all(
            isinstance(p, str) and p.strip() for p in files):
        raise ReviewInputError("change.files must be a non-empty list of paths")
    lines = change.get("lines_added", 0)
    if isinstance(lines, bool) or not isinstance(lines, int) or lines < 0:
        raise ReviewInputError("change.lines_added must be a non-negative integer")
    tags = change.get("risk_tags", [])
    if not isinstance(tags, (list, tuple)) or not all(isinstance(t, str) for t in tags):
        raise ReviewInputError("change.risk_tags must be a list of strings")
    return {"id": change["id"].strip(), "title": change["title"].strip(),
            "author": change["author"].strip(), "lines_added": lines,
            "files": [p.strip().replace("\\", "/") for p in files],
            "risk_tags": sorted({t.strip().lower() for t in tags if t.strip()})}
def classify_areas(files: List[str]) -> List[str]:
    """Classify touched files into review areas."""
    areas = set()
    for raw in files:
        p, n = raw.lower(), raw.lower().rsplit("/", 1)[-1]
        if any(t in p for t in ("auth", "security", "crypto", "secret", "token")):
            areas.add("security")
        if "test" in p or p.startswith("tests/"):
            areas.add("tests")
        if n.endswith((".md", ".rst", ".txt")):
            areas.add("docs")
        if n.endswith((".sql", ".csv")) or "migration" in p:
            areas.add("data")
        if n in ("dockerfile", "makefile") or n.endswith((".yml", ".yaml", ".tf")) \
                or p.startswith(("deploy/", "infra/")):
            areas.add("infra")
        if n.endswith((".py", ".ts", ".tsx", ".js", ".go", ".rs", ".java")):
            areas.add("api")
    return sorted(areas) or ["general"]
def score_risk(norm: Dict[str, Any], areas: List[str]) -> Dict[str, Any]:
    """Compute a bounded risk score, level and contributors."""
    lines = norm["lines_added"]
    size = 30 if lines > 400 else 20 if lines > 150 else 10 if lines > 50 else 0
    files = 15 if len(norm["files"]) > 10 else 8 if len(norm["files"]) > 4 else 0
    area = 30 if "security" in areas else 15 if {"data", "infra"} & set(areas) else 0
    tags = min(40, sum(TAG_WEIGHTS.get(t, 0) for t in norm["risk_tags"]))
    score = min(100, size + files + area + tags)
    level = "critical" if score >= 70 else "high" if score >= 45 else "medium" if score >= 20 else "low"
    return {"score": score, "level": level, "areas": areas,
            "contributors": {"size": size, "files": files, "areas": area, "tags": tags}}
def assign_reviewers(change: Mapping[str, Any], clock: Optional[Callable[[], datetime]] = None,
                     roster: Optional[Mapping[str, str]] = None, max_reviewers: int = 3) -> Dict[str, Any]:
    """Score risk, assign reviewer roles and emit the assignment handoff."""
    norm = validate_change(change)
    if isinstance(max_reviewers, bool) or not isinstance(max_reviewers, int) or not 1 <= max_reviewers <= 3:
        raise ConfigurationError("max_reviewers must be an integer between 1 and 3")
    now, merged = _now(clock), dict(DEFAULT_ROSTER)
    if roster is not None:
        if not isinstance(roster, Mapping):
            raise ConfigurationError("roster must be a mapping of role to owner")
        for role, owner in roster.items():
            if role not in ROLES:
                raise ConfigurationError(f"unknown reviewer role: {role!r}")
            if not isinstance(owner, str) or not owner.strip():
                raise ConfigurationError(f"roster owner for {role!r} must be non-empty")
            merged[role] = owner.strip()
    risk = score_risk(norm, classify_areas(norm["files"]))
    needed = ["code_owner"]
    if risk["level"] in ("high", "critical") or "security" in risk["areas"] or "security" in norm["risk_tags"]:
        needed.append("security_reviewer")
    if "tests" in risk["areas"] or norm["lines_added"] >= 50 or risk["level"] != "low" \
            or "regression" in norm["risk_tags"]:
        needed.append("test_reviewer")
    selected = needed[:max_reviewers]
    owners = [merged[role] for role in selected]
    if len(set(owners)) != len(owners):
        raise ConfigurationError("assigned reviewers must have distinct owners")
    assignments = [{"role": role, "owner": merged[role], "focus": ROLE_FOCUS[role],
                    "reports_to": "review_lead", "lead": False} for role in selected]
    checks = ["ci_tests"] + (["security_scan"] if "security_reviewer" in selected else []) \
        + (["coverage_check"] if "test_reviewer" in selected else [])
    ts = _iso(now)
    diagnostics = [_diag("REVIEWERS_ASSIGNED", "info",
                         f"Assigned {len(assignments)} reviewer(s).", "assignments")]
    if len(selected) < len(needed):
        diagnostics.append(_diag("REVIEWER_CAP_APPLIED", "warning",
                                 f"Reviewer cap {max_reviewers} truncated roles.", "max_reviewers"))
    handoff = HandoffRecord("review_lead", "reviewers", "assign_reviewers",
                            {"change_id": norm["id"], "reviewers": owners}, ts)
    return {"status": "assigned", "change_id": norm["id"], "lead": "review_lead", "assigned_at": ts,
            "deadline_hours": DEADLINE_HOURS[risk["level"]], "risk": risk,
            "deadline_at": _iso(now + timedelta(hours=DEADLINE_HOURS[risk["level"]])),
            "assignments": assignments, "required_checks": checks,
            "handoff": handoff.to_dict(), "diagnostics": diagnostics}
def collect_reviews(change: Mapping[str, Any], assignment_result: Mapping[str, Any], reviews: Any,
                    clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Validate reviews and report completeness against the deadline."""
    norm = validate_change(change)
    assignment = _artifact(assignment_result, "assignment_result")
    if assignment.get("change_id") != norm["id"] or assignment.get("status") != "assigned":
        raise ArtifactError("assignment_result does not match the change")
    if not isinstance(reviews, (list, tuple)):
        raise ReviewInputError("reviews must be a list of review mappings")
    assigned = {i.get("owner"): i.get("role") for i in assignment.get("assignments", [])
                if isinstance(i, Mapping)}
    if not assigned:
        raise ArtifactError("assignment_result has no reviewers")
    collected, seen, counts, blocking = [], set(), {v: 0 for v in VERDICTS}, 0
    for raw in reviews:
        if not isinstance(raw, Mapping):
            raise ReviewInputError("each review must be a mapping")
        reviewer = raw.get("reviewer")
        if not isinstance(reviewer, str) or not reviewer.strip():
            raise ReviewInputError("review.reviewer must be a non-empty string")
        reviewer = reviewer.strip()
        if reviewer not in assigned:
            raise ReviewInputError(f"reviewer {reviewer!r} is not assigned")
        if reviewer in seen:
            raise ReviewInputError(f"duplicate review from {reviewer!r}")
        verdict = raw.get("verdict")
        if verdict not in VERDICTS:
            raise ReviewInputError(f"review.verdict must be one of {', '.join(VERDICTS)}")
        issues = raw.get("blocking_issues", 0)
        if isinstance(issues, bool) or not isinstance(issues, int) or issues < 0:
            raise ReviewInputError("review.blocking_issues must be a non-negative integer")
        notes = raw.get("notes", "")
        if not isinstance(notes, str):
            raise ReviewInputError("review.notes must be a string")
        seen.add(reviewer)
        counts[verdict] += 1
        blocking += issues
        collected.append({"reviewer": reviewer, "role": assigned[reviewer], "verdict": verdict,
                          "blocking_issues": issues, "notes": notes.strip()})
    now = _now(clock)
    deadline = _parse_iso(assignment.get("deadline_at"), "assignment.deadline_at")
    missing = [owner for owner in assigned if owner not in seen]
    complete = not missing
    diagnostics = [_diag("REVIEWS_COLLECTED" if complete else "REVIEWS_INCOMPLETE",
                         "info" if complete else "warning",
                         f"Collected {len(collected)}/{len(assigned)} review(s).", "reviews")]
    if now > deadline:
        diagnostics.append(_diag("REVIEW_DEADLINE_PASSED", "warning",
                                 "Collection occurred after deadline.", "deadline_at"))
    ts = _iso(now)
    handoff = HandoffRecord("reviewers", "review_lead", "collect_reviews",
                            {"change_id": norm["id"], "submitted": len(collected)}, ts)
    return {"status": "collected" if complete else "incomplete", "change_id": norm["id"],
            "collected_at": ts, "collected": collected, "counts": counts,
            "blocking_issues": blocking, "missing_reviewers": missing,
            "deadline_at": _iso(deadline), "deadline_passed": now > deadline,
            "handoff": handoff.to_dict(), "diagnostics": diagnostics}
def _normalize_checks(checks: Any) -> Dict[str, bool]:
    """Normalize check results to booleans."""
    if checks is None:
        return {}
    if not isinstance(checks, Mapping):
        raise ReviewInputError("checks must be a mapping")
    normalized: Dict[str, bool] = {}
    for name, status in checks.items():
        if not isinstance(name, str) or not name.strip():
            raise ReviewInputError("check names must be non-empty strings")
        if isinstance(status, bool):
            normalized[name.strip()] = status
        elif status in ("passed", "failed"):
            normalized[name.strip()] = status == "passed"
        else:
            raise ReviewInputError(f"invalid status for check {name!r}")
    return normalized
def _validate_override(override: Any) -> Optional[Dict[str, str]]:
    """Validate an optional lead override."""
    if override is None:
        return None
    if not isinstance(override, Mapping):
        raise ReviewInputError("override must be a mapping")
    by, rationale = override.get("by"), override.get("rationale")
    if by != "review_lead":
        raise ReviewInputError("override.by must be review_lead")
    if not isinstance(rationale, str) or len(rationale.strip()) < 10:
        raise ReviewInputError("override.rationale must be at least 10 characters")
    return {"by": by, "rationale": rationale.strip()}
def resolve_review(change: Mapping[str, Any], assignment_result: Mapping[str, Any],
                   collection_result: Mapping[str, Any], checks: Any = None, override: Any = None,
                   clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Resolve the decision from reviews, checks and optional override."""
    norm = validate_change(change)
    assignment = _artifact(assignment_result, "assignment_result")
    collection = _artifact(collection_result, "collection_result")
    if assignment.get("change_id") != norm["id"] or assignment.get("status") != "assigned":
        raise ArtifactError("assignment_result does not match the change")
    if collection.get("change_id") != norm["id"]:
        raise ArtifactError("collection_result does not match the change")
    required = assignment.get("required_checks")
    if not isinstance(required, list):
        raise ArtifactError("assignment_result is missing required_checks")
    check_results = _normalize_checks(checks)
    failed = [name for name in required if not check_results.get(name, False)]
    parsed_override = _validate_override(override)
    reasons: List[str] = []
    requested = collection.get("counts", {}).get("request_changes", 0)
    blocking, override_applied = collection.get("blocking_issues", 0), False
    if collection.get("status") != "collected":
        decision, reasons = "blocked", ["reviews_incomplete"]
    elif failed:
        decision, reasons = "blocked", ["checks_failed"]
    elif requested > 0:
        if parsed_override and blocking == 0:
            decision, override_applied = "approved", True
        else:
            decision, reasons = "changes_requested", ["blocking_review_comments"]
    else:
        decision = "approved"
    now = _now(clock)
    ts = _iso(now)
    diagnostics = []
    if decision == "approved":
        diagnostics.append(_diag("REVIEW_APPROVED", "info", "Review approved.", "decision"))
    elif decision == "changes_requested":
        diagnostics.append(_diag("REVIEW_CHANGES_REQUESTED", "warning",
                                 "Review requested changes before merge.", "decision"))
    else:
        diagnostics.append(_diag("REVIEW_BLOCKED", "warning",
                                 f"Review blocked: {', '.join(reasons)}.", "decision"))
    if override_applied:
        diagnostics.append(_diag("REVIEW_OVERRIDE_APPLIED", "warning",
                                 "Lead override approved non-blocking feedback.", "override"))
    handoff = HandoffRecord("review_lead", norm["author"], "resolve_review",
                            {"change_id": norm["id"], "decision": decision}, ts)
    return {"status": "resolved", "change_id": norm["id"], "decision": decision,
            "reasons": reasons, "resolved_at": ts, "required_checks": list(required),
            "check_results": check_results, "failed_checks": failed, "blocking_issues": blocking,
            "override_applied": override_applied, "override": parsed_override,
            "handoff": handoff.to_dict(), "diagnostics": diagnostics}
def review_report(change: Mapping[str, Any], assignment_result: Mapping[str, Any],
                  collection_result: Mapping[str, Any], resolution_result: Mapping[str, Any],
                  clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Validate the review chain and build the final report."""
    norm = validate_change(change)
    assignment = _artifact(assignment_result, "assignment_result")
    collection = _artifact(collection_result, "collection_result")
    resolution = _artifact(resolution_result, "resolution_result")
    if assignment.get("change_id") != norm["id"] or assignment.get("status") != "assigned":
        raise ArtifactError("assignment_result does not match the change")
    if collection.get("change_id") != norm["id"] or collection.get("status") not in ("collected", "incomplete"):
        raise ArtifactError("collection_result does not match the change")
    if resolution.get("change_id") != norm["id"] or resolution.get("status") != "resolved":
        raise ArtifactError("resolution_result does not match the change")
    now = _now(clock)
    assigned = _parse_iso(assignment.get("assigned_at"), "assignment.assigned_at")
    turnaround = max(0, int((now - assigned).total_seconds() // 60))
    counts, assignments = collection.get("counts", {}), assignment.get("assignments", [])
    check_results, required = resolution.get("check_results", {}), resolution.get("required_checks", [])
    passed = sum(1 for name in required if check_results.get(name, False))
    risk = assignment.get("risk", {})
    metrics = {"risk_score": risk.get("score", 0), "risk_level": risk.get("level", "low"),
               "reviewer_count": len(assignments), "submitted_count": len(collection.get("collected", [])),
               "approvals": counts.get("approve", 0), "changes_requested": counts.get("request_changes", 0),
               "comments": counts.get("comment", 0), "blocking_issues": collection.get("blocking_issues", 0),
               "checks_passed": passed, "checks_required": len(required), "turnaround_minutes": turnaround,
               "override_applied": bool(resolution.get("override_applied"))}
    diagnostics = [_diag("REVIEW_REPORT_GENERATED", "info", f"Report generated for {norm['id']}.", "report")]
    if collection.get("deadline_passed"):
        diagnostics.append(_diag("REVIEW_DEADLINE_PASSED", "warning", "Review exceeded its deadline.", "deadline_at"))
    report = {"report_id": f"REV-{norm['id']}", "change_id": norm["id"], "title": norm["title"],
              "author": norm["author"], "risk": risk, "lead": assignment.get("lead", "review_lead"),
              "decision": resolution.get("decision"), "status": resolution.get("status"),
              "reasons": list(resolution.get("reasons", [])),
              "reviewers": [i.get("owner") for i in assignments], "required_checks": list(required),
              "failed_checks": list(resolution.get("failed_checks", [])), "generated_at": _iso(now),
              "metrics": metrics, "diagnostics": diagnostics,
              "summary": (f"{norm['id']}: {resolution.get('decision')} by "
                          f"{len(assignments)} reviewer(s) in {turnaround} minute(s)")}
    return {"status": "complete", "change_id": norm["id"], "report": report, "diagnostics": diagnostics}
def run_review(change: Mapping[str, Any], reviews: Any, checks: Any = None, override: Any = None,
               clock: Optional[Callable[[], datetime]] = None,
               roster: Optional[Mapping[str, str]] = None, max_reviewers: int = 3) -> Dict[str, Any]:
    """Run assignment, collection, resolution and reporting in order."""
    assignment = assign_reviewers(change, clock=clock, roster=roster, max_reviewers=max_reviewers)
    collection = collect_reviews(change, assignment, reviews, clock=clock)
    resolution = resolve_review(change, assignment, collection, checks=checks, override=override, clock=clock)
    report = review_report(change, assignment, collection, resolution, clock=clock)
    return {"status": "complete", "change": validate_change(change), "assignment": assignment,
            "collection": collection, "resolution": resolution, "report": report,
            "diagnostics": report["diagnostics"]}
```
## Tests
```python
from datetime import datetime, timezone
START = datetime(2026, 4, 1, 9, 0, tzinfo=timezone.utc)
CLOCK = lambda: START
LOW = {"id": "PR-1", "title": "Fix typo in README", "author": "dev.a",
       "files": ["README.md"], "lines_added": 3}
HIGH = {"id": "PR-2", "title": "Update auth token validation", "author": "dev.b",
        "files": ["src/auth/token.py", "tests/test_token.py"], "lines_added": 120,
        "risk_tags": ["security", "breaking"]}
REVIEWERS = ("maintainer.oncall", "security.oncall", "test.oncall")
ALL_PASS = {"ci_tests": True, "security_scan": "passed", "coverage_check": True}
OVERRIDE = {"by": "review_lead", "rationale": "Security confirmed accepted risk ahead of release."}
def _raises(exc, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except exc:
        return
    raise AssertionError(f"expected {exc.__name__}")
def test_assign_reviewers_risk_selection_and_deadline():
    low = assign_reviewers(LOW, clock=CLOCK)
    assert low["status"] == "assigned" and low["lead"] == "review_lead"
    assert [a["role"] for a in low["assignments"]] == ["code_owner"]
    assert low["required_checks"] == ["ci_tests"] and low["handoff"]["kind"] == "assign_reviewers"
    assert low["deadline_at"] == "2026-04-02T09:00:00Z"
    high = assign_reviewers(HIGH, clock=CLOCK)
    assert high["risk"]["level"] == "critical" and high["risk"]["score"] == 75
    assert [a["role"] for a in high["assignments"]] == ["code_owner", "security_reviewer", "test_reviewer"]
    assert high["required_checks"] == ["ci_tests", "security_scan", "coverage_check"]
    assert high["deadline_at"] == "2026-04-01T10:00:00Z"
    assert all(a["owner"] != "review_lead" for a in high["assignments"])
    capped = assign_reviewers(HIGH, clock=CLOCK, max_reviewers=1)
    assert [a["role"] for a in capped["assignments"]] == ["code_owner"]
    assert any(d["code"] == "REVIEWER_CAP_APPLIED" for d in capped["diagnostics"])
def test_invalid_change_and_configuration_errors():
    bad_changes = [None, "PR", {}, {"id": "P", "title": "t", "author": "a", "files": []},
                   {"id": "P", "title": "t", "author": "a", "files": [1]},
                   dict(LOW, lines_added=-1), dict(LOW, lines_added=True), dict(LOW, risk_tags="security")]
    for bad in bad_changes:
        _raises(ReviewInputError, assign_reviewers, bad, clock=CLOCK)
    cases = [(LOW, {"max_reviewers": 0}), (LOW, {"max_reviewers": 4}), (LOW, {"max_reviewers": True}),
             (LOW, {"roster": {"unknown": "x"}}),
             (HIGH, {"roster": {"code_owner": "security.oncall"}, "max_reviewers": 2})]
    for change, kwargs in cases:
        _raises(ConfigurationError, assign_reviewers, change, clock=CLOCK, **kwargs)
def test_collect_reviews_complete_incomplete_and_deadline():
    assignment = assign_reviewers(HIGH, clock=CLOCK)
    partial = collect_reviews(HIGH, assignment, [
        {"reviewer": "maintainer.oncall", "verdict": "approve"}], clock=CLOCK)
    assert partial["status"] == "incomplete" and partial["deadline_passed"] is False
    assert set(partial["missing_reviewers"]) == {"security.oncall", "test.oncall"}
    assert any(d["code"] == "REVIEWS_INCOMPLETE" for d in partial["diagnostics"])
    reviews = [{"reviewer": "maintainer.oncall", "verdict": "approve", "notes": "ok"},
               {"reviewer": "security.oncall", "verdict": "comment", "blocking_issues": 0},
               {"reviewer": "test.oncall", "verdict": "request_changes", "blocking_issues": 1}]
    complete = collect_reviews(HIGH, assignment, reviews, clock=CLOCK)
    assert complete["status"] == "collected" and complete["missing_reviewers"] == []
    assert complete["counts"] == {"approve": 1, "request_changes": 1, "comment": 1}
    assert complete["blocking_issues"] == 1
    late = collect_reviews(HIGH, assignment, reviews,
                           clock=lambda: datetime(2026, 4, 1, 11, 0, tzinfo=timezone.utc))
    assert late["deadline_passed"] is True
    assert any(d["code"] == "REVIEW_DEADLINE_PASSED" for d in late["diagnostics"])
    bad_reviews = [[{"reviewer": "outsider", "verdict": "approve"}], [reviews[0], reviews[0]],
                   [{"reviewer": "maintainer.oncall", "verdict": "lgtm"}],
                   [{"reviewer": "maintainer.oncall", "verdict": "approve", "blocking_issues": -1}], "nope"]
    for bad in bad_reviews:
        _raises(ReviewInputError, collect_reviews, HIGH, assignment, bad, clock=CLOCK)
def test_resolve_review_decisions_and_override_rules():
    assignment = assign_reviewers(HIGH, clock=CLOCK)
    approving = [{"reviewer": owner, "verdict": "approve"} for owner in REVIEWERS]
    collected = collect_reviews(HIGH, assignment, approving, clock=CLOCK)
    approved = resolve_review(HIGH, assignment, collected, checks=ALL_PASS, clock=CLOCK)
    assert approved["decision"] == "approved" and approved["override_applied"] is False
    assert any(d["code"] == "REVIEW_APPROVED" for d in approved["diagnostics"])
    asking = [{"reviewer": "maintainer.oncall", "verdict": "approve"},
              {"reviewer": "security.oncall", "verdict": "request_changes", "blocking_issues": 0},
              {"reviewer": "test.oncall", "verdict": "approve"}]
    ask = collect_reviews(HIGH, assignment, asking, clock=CLOCK)
    changes = resolve_review(HIGH, assignment, ask, checks=ALL_PASS, clock=CLOCK)
    assert changes["decision"] == "changes_requested" and changes["reasons"] == ["blocking_review_comments"]
    overridden = resolve_review(HIGH, assignment, ask, checks=ALL_PASS, override=OVERRIDE, clock=CLOCK)
    assert overridden["decision"] == "approved" and overridden["override_applied"] is True
    blocking = [dict(i, blocking_issues=2 if i["verdict"] == "request_changes" else 0) for i in asking]
    blocked_override = resolve_review(HIGH, assignment, collect_reviews(HIGH, assignment, blocking, clock=CLOCK),
                                      checks=ALL_PASS, override=OVERRIDE, clock=CLOCK)
    assert blocked_override["decision"] == "changes_requested" and blocked_override["override_applied"] is False
    failed = resolve_review(HIGH, assignment, ask, checks=dict(ALL_PASS, coverage_check=False),
                            override=OVERRIDE, clock=CLOCK)
    assert failed["decision"] == "blocked" and failed["failed_checks"] == ["coverage_check"]
    blocked = resolve_review(HIGH, assignment, collect_reviews(HIGH, assignment, approving[:1], clock=CLOCK),
                             checks=ALL_PASS, clock=CLOCK)
    assert blocked["decision"] == "blocked" and blocked["reasons"] == ["reviews_incomplete"]
    for bad_over in ({"by": "author", "rationale": "long enough rationale"},
                     {"by": "review_lead", "rationale": "short"},
                     {"by": "review_lead", "rationale": "            "}, "yes"):
        _raises(ReviewInputError, resolve_review, HIGH, assignment, ask,
                checks=ALL_PASS, override=bad_over, clock=CLOCK)
def test_report_full_run_and_tampered_artifacts():
    reviews = [{"reviewer": owner, "verdict": "approve"} for owner in REVIEWERS]
    checks = {"ci_tests": True, "security_scan": True, "coverage_check": True}
    first = run_review(HIGH, reviews, checks=checks, clock=CLOCK)
    assert first == run_review(HIGH, reviews, checks=checks, clock=CLOCK)
    report = first["report"]["report"]
    assert first["status"] == "complete" and report["report_id"] == "REV-PR-2"
    assert report["decision"] == "approved" and report["reviewers"] == list(REVIEWERS)
    late = lambda: datetime(2026, 4, 1, 9, 30, tzinfo=timezone.utc)
    later = review_report(HIGH, first["assignment"], first["collection"], first["resolution"], clock=late)
    metrics = later["report"]["metrics"]
    assert metrics["risk_level"] == "critical" and metrics["reviewer_count"] == 3
    assert metrics["submitted_count"] == 3 and metrics["approvals"] == 3
    assert metrics["checks_passed"] == 3 and metrics["turnaround_minutes"] == 30
    tampered = dict(first["collection"], change_id="PR-999")
    _raises(ArtifactError, review_report, HIGH, first["assignment"], tampered,
            first["resolution"], clock=late)
if __name__ == "__main__":
    tests = [(n, f) for n, f in list(globals().items())
             if n.startswith("test_") and callable(f)]
    for _, test in tests:
        test()
    print(f"PASS: {len(tests)}/{len(tests)} tests")
```
## Examples

```python
from datetime import datetime, timezone
now = datetime(2026, 4, 1, 9, 0, tzinfo=timezone.utc)
changes = [
    {"id": "PR-100", "title": "Fix README heading", "author": "dev.a",
     "files": ["README.md"], "lines_added": 2},
    {"id": "PR-101", "title": "Add login token rotation", "author": "dev.b",
     "files": ["src/auth/login.py", "tests/test_login.py"], "lines_added": 200,
     "risk_tags": ["security", "breaking"]},
]
for change in changes:
    assignment = assign_reviewers(change, clock=lambda: now)
    reviews = [{"reviewer": a["owner"], "verdict": "approve"} for a in assignment["assignments"]]
    outcome = run_review(change, reviews, checks={c: True for c in assignment["required_checks"]},
                         clock=lambda: now)
    print(change["id"], assignment["risk"]["level"], assignment["risk"]["score"],
          [a["role"] for a in assignment["assignments"]], outcome["resolution"]["decision"])
```
## Conformance

| Requirement | Evidence |
|-------------|----------|
| Identity | id `example-review-team`, name `Code Review Team`, type `team` |
| Capabilities | `assign_reviewers`, `collect_reviews`, `resolve_review`, `review_report` |
| Team shape | Explicit lead, reporting lines, risk roles and handoffs |
| Timing | Deadlines and turnaround use only the injected clock |
| Validation | 0 errors, 0 warnings, 0 info; valid, invalid and edge tests pass |
## Failure Modes

| Failure | Detection | Behavior |
|---------|-----------|----------|
| Bad change field, files or review | Input validation | Raises `ReviewInputError` |
| Bad cap, roster owner or duplicate owner | Config validation | Raises `ConfigurationError` |
| Incomplete reviews or failed checks | Resolution rules | `decision: blocked` with reasons |
| Bad override or tampered artifact | Override and artifact checks | Raises `ReviewInputError` or `ArtifactError` |
## Quick Reference
- Module: `example-review-team` — Code Review Team — `team` — `2.0.0`.
- Lead: `review_lead`; code owner, security and test reviewers report to lead.
- Risk: critical 70+, high 45+, medium 20+, low below 20; deadlines 1/4/12/24h.
- Functions: `assign_reviewers`, `collect_reviews`, `resolve_review`, `review_report`.
- Decisions: `approved`, `changes_requested`, `blocked`; overrides never bypass checks.
## Related Modules
- [Research Team](./team.mam) — reusable team handoff and transcript pattern.
## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Team templates](../../../templates/team/)
- [Google Engineering Practices code review](https://google.github.io/eng-practices/review/)
