---
# MAM Metadata
id: example-support-team
name: Support Escalation Team
version: 2.0.0
type: team
author: MAM Team
description: >
  A deterministic support escalation team that triages an inbound case queue
  with injected-clock SLA scoring, escalates cases across tier1, tier2 and
  escalation queues with priority bumps, packages redacted structured case
  handoffs and produces a support operations report with diagnostics.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - example
  - team
  - support
dependencies: []
capabilities:
  - triage_queue
  - escalate_case
  - handoff_case
  - support_report
permissions:
  filesystem:
    - read
---

# Support Escalation Team
## Purpose
Support Escalation Team turns an inbound support queue into a prioritized,
routed and auditable operation. The `support_lead` leads and owns policy,
escalation approval and reporting. A `triage_agent` classifies each case and
assigns priority, queue and SLA. A `tier1_resolver` handles routine cases, a
`tier2_specialist` investigates escalated technical cases and an
`escalation_manager` owns highest-tier incidents.
All timing uses an injected `clock`, so age, SLA deadlines and overdue flags are
reproducible and never read the wall clock. The team is pure in-memory: no
ticket writes, network calls, notifications or filesystem side effects.
Handoffs are frozen `HandoffRecord` values, and handoff payloads omit customer
message bodies so sensitive text does not leak downstream.
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| cases | list | Yes | Cases with unique `id`, non-empty `subject`, optional `body`, `customer_tier`, `channel`, `tags`, `created_at` |
| clock | callable | No | Zero-argument clock returning an aware `datetime` |
| case / triage / escalation | object | Yes | Case mapping and prior artifact records passed between capabilities |
| reason | string | Yes | Non-empty escalation reason |
| target_tier | string | No | `tier2` or `escalation`; defaults to the next tier above current queue |
| recipient | string | No | Handoff recipient handle, defaults to `tier2_inbox` |
| escalation_requests | list | No | Optional `{case_id, reason, target_tier}` requests for the flow entry point |
## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `triaged`, `escalated`, `handed_off` or `complete` |
| triaged | list | Ordered triage records with score, priority, queue, SLA, owner and due time |
| summary | object | Counts by priority, queue and overdue flag |
| escalation | object | Escalation record with from/to queue and priority, owner, reason and new SLA |
| handoff | object | Frozen `HandoffRecord` with redacted summary and context |
| report | object | Operations report with queue, escalation and handoff metrics |
| diagnostics | list | Stable queue, SLA, escalation, handoff and report records |
## Team Shape

| Role | Lead | Reports To | Responsibility |
|------|------|------------|----------------|
| `support_lead` | Yes | `support_management` | Owns queue policy, escalation approval and reporting |
| `triage_agent` | No | `support_lead` | Classifies cases, assigns priority, queue and SLA |
| `tier1_resolver` | No | `support_lead` | Resolves routine P3/P4 cases from the tier1 queue |
| `tier2_specialist` | No | `support_lead` | Investigates escalated P2 cases on the tier2 queue |
| `escalation_manager` | No | `support_lead` | Owns P1 and highest-tier escalation queue cases |
Priority maps to queue and owner deterministically: P1 goes to `escalation` and
`escalation_manager`, P2 to `tier2` and `tier2_specialist`, P3/P4 to `tier1`
and `tier1_resolver`. Escalation only moves upward: `tier1` to `tier2`,
`tier2` to `escalation`, or `tier1` directly to `escalation` for severe risk.
Tier bumps priority one level, and escalation always sets P1.
### Delegation Order
1. `triage_queue` validates the queue, scores cases and emits grounded triage records.
2. `escalate_case` validates a triage record, applies tier rules and emits `escalate_case`.
3. `handoff_case` verifies artifacts and emits a redacted `handoff_case` record.
4. `support_report` aggregates queue, escalation and handoff metrics.
## Capabilities
### triage_queue
`triage_queue(cases, clock=None)` validates unique case ids and fields, scores
each case from tier, urgent keywords, tags and injected-clock age against SLA,
assigns priority, queue, owner role, SLA minutes, due timestamp and overdue
flag, and returns cases sorted by descending score then id with summary counts.
### escalate_case
`escalate_case(case, triage, reason, target_tier=None, clock=None)` rejects
mismatched triage artifacts, blank reasons and downgrades, resolves the target
queue (next tier by default), bumps priority, recalculates SLA from the injected
clock and returns an escalation record and handoff. Already-highest cases raise
`SupportInputError`.
### handoff_case
`handoff_case(case, triage, escalation=None, recipient="tier2_inbox",
clock=None)` verifies artifact identity, builds a redacted summary with subject
truncated to 80 characters and no body text, includes triage and escalation
context, and returns a `HandoffRecord` from `support_lead` to the recipient.
### support_report
`support_report(queue_result, escalations, handoffs, clock=None)` validates the
queue result and artifact case ids, computes totals by priority, queue and
overdue state, counts escalations and handoffs, and returns a report with stable
diagnostics. Malformed or mismatched artifacts raise `ArtifactError`.
## Rules
- Case ids must be unique non-empty strings; subjects non-empty; tiers among `standard`, `premium`, `enterprise`, `vip`.
- Priority thresholds: P1 score 60+, P2 35+, P3 15+, P4 below 15; scores cap at 100.
- SLA minutes: P1 15, P2 60, P3 480, P4 2880; age from `created_at` to injected `clock`.
- Overdue adds 10 score points before final priority mapping and a warning diagnostic.
- Escalation requires a non-empty reason and only moves upward; priority bumps one level.
- Handoffs omit case body text, truncate subject to 80 characters and require a non-empty recipient.
- Artifacts must agree on `case_id` and expected status; mismatches raise `ArtifactError`.
- All behavior is stdlib-only, offline, read-only and deterministic with an injected clock.
## Workflow

```mermaid
flowchart TD
    A[cases] --> B[validate ids, fields and timestamps]
    B --> C[score tier, signals, tags and age]
    C --> D[map priority, queue, owner and SLA]
    D --> E[emit ordered triage records]
    E --> F{escalation requested}
    F -->|no| G[handoff or report]
    F -->|yes| H[validate reason and target tier]
    H --> I[bump priority and recalculate SLA]
    I --> J[emit escalation handoff]
    J --> K[redacted case handoff]
    K --> L[support operations report]
    G --> L
```
## Python

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional
TIERS = ("standard", "premium", "enterprise", "vip")
TIER_WEIGHT = {"standard": 0, "premium": 15, "enterprise": 25, "vip": 35}
SLA_MINUTES = {"P1": 15, "P2": 60, "P3": 480, "P4": 2880}
PRIORITY_ORDER = ("P1", "P2", "P3", "P4")
QUEUE_BY_PRIORITY = {"P1": "escalation", "P2": "tier2", "P3": "tier1", "P4": "tier1"}
OWNER_BY_QUEUE = {"tier1": "tier1_resolver", "tier2": "tier2_specialist", "escalation": "escalation_manager"}
NEXT_TIER = {"tier1": "tier2", "tier2": "escalation"}
CRITICAL_WORDS = ("outage", "data loss", "breach", "security", "down", "compromised")
HIGH_WORDS = ("cannot access", "blocked", "urgent", "failed", "error", "login", "refund", "charged")
MEDIUM_WORDS = ("slow", "timeout", "question", "how", "issue", "bug")
TIER_RANK = {"tier1": 0, "tier2": 1, "escalation": 2}
FIXED_EPOCH = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
class SupportError(ValueError):
    """Base error for support escalation contract violations."""
class SupportInputError(SupportError):
    """Raised when a case, reason or tier input is malformed."""
class ArtifactError(SupportError):
    """Raised when a prior support artifact is missing or inconsistent."""
@dataclass(frozen=True)
class HandoffRecord:
    """Immutable record of a case passed to another owner."""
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
        raise SupportInputError("clock must return aware datetime")
    return value.astimezone(timezone.utc)
def _iso(value: datetime) -> str:
    """Format an aware datetime deterministically."""
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
def _parse_iso(value: Any, field: str) -> datetime:
    """Parse an ISO-8601 timestamp into aware UTC."""
    if not isinstance(value, str) or not value.strip():
        raise SupportInputError(f"{field} must be an ISO timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise SupportInputError(f"{field} is not a valid timestamp") from exc
    return (parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed).astimezone(timezone.utc)
def _diag(code: str, severity: str, message: str, field: str) -> Dict[str, str]:
    """Create a diagnostic dictionary."""
    return {"code": code, "severity": severity, "message": message, "field": field}
def validate_case(case: Any) -> Dict[str, Any]:
    """Validate and normalize one support case."""
    if not isinstance(case, Mapping):
        raise SupportInputError("case must be a mapping")
    case_id, subject = case.get("id"), case.get("subject")
    if not isinstance(case_id, str) or not case_id.strip():
        raise SupportInputError("case.id must be a non-empty string")
    if not isinstance(subject, str) or not subject.strip():
        raise SupportInputError("case.subject must be a non-empty string")
    body = case.get("body", "")
    if not isinstance(body, str):
        raise SupportInputError("case.body must be a string")
    tier = case.get("customer_tier", "standard")
    if tier not in TIERS:
        raise SupportInputError(f"case.customer_tier must be one of {', '.join(TIERS)}")
    channel = case.get("channel", "email")
    if not isinstance(channel, str) or not channel.strip():
        raise SupportInputError("case.channel must be a non-empty string")
    tags = case.get("tags", [])
    if not isinstance(tags, (list, tuple)) or not all(isinstance(t, str) for t in tags):
        raise SupportInputError("case.tags must be a list of strings")
    created = case.get("created_at")
    created_iso = _iso(_parse_iso(created, "case.created_at")) if created is not None else ""
    return {"id": case_id.strip(), "subject": subject.strip(), "body": body.strip(),
            "customer_tier": tier, "channel": channel.strip().lower(),
            "tags": sorted({t.strip().lower() for t in tags if t.strip()}),
            "created_at": created_iso}
def _priority_for(score: int) -> str:
    """Map a bounded score to a priority band."""
    return "P1" if score >= 60 else "P2" if score >= 35 else "P3" if score >= 15 else "P4"
def _bump(priority: str) -> str:
    """Raise a priority one level, capped at P1."""
    index = PRIORITY_ORDER.index(priority)
    return PRIORITY_ORDER[max(0, index - 1)]
def triage_queue(cases: Any, clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Validate, score and order a support case queue."""
    if not isinstance(cases, (list, tuple)):
        raise SupportInputError("cases must be a list of case mappings")
    now = _now(clock)
    normed, seen = [], set()
    for raw in cases:
        case = validate_case(raw)
        if case["id"] in seen:
            raise SupportInputError(f"duplicate case id: {case['id']!r}")
        seen.add(case["id"])
        normed.append(case)
    triaged, diagnostic_records = [], []
    for case in normed:
        text = f"{case['subject']} {case['body']}".lower()
        tags = set(case["tags"])
        points = TIER_WEIGHT[case["customer_tier"]]
        if any(word in text for word in CRITICAL_WORDS) or tags & {"outage", "security", "breach"}:
            points += 50
        elif any(word in text for word in HIGH_WORDS) or tags & {"urgent", "escalated"}:
            points += 20
        elif any(word in text for word in MEDIUM_WORDS) or "question" in tags:
            points += 10
        if "enterprise" in tags or "vip" in tags:
            points += 10
        created = _parse_iso(case["created_at"], "case.created_at") if case["created_at"] else now
        age = max(0, int((now - created).total_seconds() // 60))
        base_priority = _priority_for(min(100, points))
        overdue = bool(case["created_at"]) and age > SLA_MINUTES[base_priority]
        score = min(100, points + (10 if overdue else 0))
        priority = _priority_for(score)
        queue = QUEUE_BY_PRIORITY[priority]
        sla = SLA_MINUTES[priority]
        owner = OWNER_BY_QUEUE[queue]
        triaged.append({"case_id": case["id"], "subject": case["subject"],
                        "customer_tier": case["customer_tier"], "channel": case["channel"],
                        "tags": case["tags"], "score": score, "priority": priority,
                        "queue": queue, "owner_role": owner, "sla_minutes": sla,
                        "age_minutes": age, "overdue": overdue,
                        "due_at": _iso(now + timedelta(minutes=sla))})
        if overdue:
            diagnostic_records.append(_diag("SUPPORT_SLA_BREACHED", "warning",
                                            f"Case {case['id']} exceeded SLA before triage.", "cases"))
    triaged.sort(key=lambda item: (-item["score"], item["case_id"]))
    summary = {
        "total": len(triaged),
        "by_priority": {p: sum(1 for i in triaged if i["priority"] == p) for p in PRIORITY_ORDER},
        "by_queue": {q: sum(1 for i in triaged if i["queue"] == q) for q in ("tier1", "tier2", "escalation")},
        "overdue": sum(1 for i in triaged if i["overdue"]),
    }
    diagnostics = [_diag("SUPPORT_QUEUE_TRIAGED", "info",
                         f"Triaged {len(triaged)} case(s).", "cases")] + diagnostic_records
    if not triaged:
        diagnostics.append(_diag("SUPPORT_QUEUE_EMPTY", "info", "No cases supplied.", "cases"))
    return {"status": "triaged", "triaged_at": _iso(now), "triaged": triaged,
            "summary": summary, "diagnostics": diagnostics}
def escalate_case(case: Mapping[str, Any], triage: Mapping[str, Any], reason: str,
                  target_tier: Optional[str] = None,
                  clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Escalate a triaged case upward with a priority bump and new SLA."""
    norm = validate_case(case)
    if not isinstance(triage, Mapping) or triage.get("case_id") != norm["id"]:
        raise ArtifactError("triage record does not match the case")
    if not isinstance(triage.get("queue"), str) or triage["queue"] not in TIER_RANK:
        raise ArtifactError("triage record has no valid queue")
    if triage["queue"] not in NEXT_TIER:
        raise SupportInputError("case is already at the highest tier")
    if not isinstance(reason, str) or not reason.strip():
        raise SupportInputError("reason must be a non-empty string")
    current = triage["queue"]
    target = target_tier or NEXT_TIER[current]
    if target not in TIER_RANK:
        raise SupportInputError("target_tier must be tier2 or escalation")
    if TIER_RANK[target] <= TIER_RANK[current]:
        raise SupportInputError("escalation must move to a higher tier")
    from_priority = triage.get("priority")
    if from_priority not in PRIORITY_ORDER:
        raise ArtifactError("triage record has an invalid priority")
    priority = "P1" if target == "escalation" else _bump(from_priority)
    now = _now(clock)
    sla = SLA_MINUTES[priority]
    owner = OWNER_BY_QUEUE[target]
    ts = _iso(now)
    handoff = HandoffRecord("support_lead", owner, "escalate_case",
                            {"case_id": norm["id"], "from_queue": current, "to_queue": target,
                             "priority": priority, "reason": reason.strip()}, ts)
    return {"status": "escalated", "case_id": norm["id"], "escalated_at": ts,
            "from_queue": current, "to_queue": target, "from_priority": from_priority,
            "priority": priority, "owner_role": owner, "reason": reason.strip(),
            "sla_minutes": sla, "due_at": _iso(now + timedelta(minutes=sla)),
            "handoff": handoff.to_dict(),
            "diagnostics": [_diag("SUPPORT_CASE_ESCALATED", "info",
                                  f"Case {norm['id']} escalated to {target}.", "target_tier")]}
def handoff_case(case: Mapping[str, Any], triage: Mapping[str, Any],
                 escalation: Optional[Mapping[str, Any]] = None,
                 recipient: str = "tier2_inbox",
                 clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Package a redacted structured handoff for another support owner."""
    norm = validate_case(case)
    if not isinstance(triage, Mapping) or triage.get("case_id") != norm["id"]:
        raise ArtifactError("triage record does not match the case")
    if not isinstance(recipient, str) or not recipient.strip():
        raise SupportInputError("recipient must be a non-empty string")
    if escalation is not None:
        if not isinstance(escalation, Mapping) or escalation.get("case_id") != norm["id"] \
                or escalation.get("status") != "escalated":
            raise ArtifactError("escalation record does not match the case")
    now = _now(clock)
    ts = _iso(now)
    subject = norm["subject"][:80]
    summary = f"{triage.get('priority', 'P4')} {norm['id']} [{triage.get('queue', 'tier1')}]: {subject}"
    context = {"priority": triage.get("priority"), "queue": triage.get("queue"),
               "sla_minutes": triage.get("sla_minutes"), "due_at": triage.get("due_at"),
               "customer_tier": norm["customer_tier"], "tags": norm["tags"],
               "escalated_to": escalation.get("to_queue") if escalation else None,
               "escalation_reason": escalation.get("reason") if escalation else None}
    record = HandoffRecord("support_lead", recipient.strip(), "handoff_case",
                           {"case_id": norm["id"], "summary": summary,
                            "context": context, "redacted": True}, ts)
    return {"status": "handed_off", "case_id": norm["id"], "recipient": recipient.strip(),
            "handed_off_at": ts, "summary": summary, "context": context, "redacted": True,
            "handoff": record.to_dict(),
            "diagnostics": [_diag("SUPPORT_CASE_HANDED_OFF", "info",
                                  f"Case {norm['id']} handed off to {recipient.strip()}.", "recipient")]}
def support_report(queue_result: Mapping[str, Any], escalations: Any = None,
                   handoffs: Any = None,
                   clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Aggregate queue, escalation and handoff metrics into a report."""
    if not isinstance(queue_result, Mapping) or queue_result.get("status") != "triaged":
        raise ArtifactError("queue_result must be a triaged queue artifact")
    triaged = queue_result.get("triaged")
    if not isinstance(triaged, list):
        raise ArtifactError("queue_result is missing triaged records")
    case_ids = {item.get("case_id") for item in triaged if isinstance(item, Mapping)}
    escalations = [] if escalations is None else escalations
    handoffs = [] if handoffs is None else handoffs
    if not isinstance(escalations, (list, tuple)) or not isinstance(handoffs, (list, tuple)):
        raise ArtifactError("escalations and handoffs must be lists")
    escalated_ids = set()
    for item in escalations:
        if not isinstance(item, Mapping) or item.get("case_id") not in case_ids \
                or item.get("status") != "escalated":
            raise ArtifactError("escalation artifact does not match the queue")
        escalated_ids.add(item["case_id"])
    handed_ids = set()
    for item in handoffs:
        if not isinstance(item, Mapping) or item.get("case_id") not in case_ids \
                or item.get("status") != "handed_off":
            raise ArtifactError("handoff artifact does not match the queue")
        handed_ids.add(item["case_id"])
    now = _now(clock)
    triaged_ids = [i.get("case_id") for i in triaged if isinstance(i, Mapping)]
    metrics = {
        "total_cases": len(triaged_ids),
        "by_priority": {p: sum(1 for i in triaged if i.get("priority") == p) for p in PRIORITY_ORDER},
        "by_queue": {q: sum(1 for i in triaged if i.get("queue") == q)
                     for q in ("tier1", "tier2", "escalation")},
        "overdue_cases": sum(1 for i in triaged if i.get("overdue") is True),
        "escalated_cases": len(escalated_ids),
        "handed_off_cases": len(handed_ids),
        "pending_handoff": len(set(triaged_ids) - handed_ids),
    }
    diagnostics = [_diag("SUPPORT_REPORT_GENERATED", "info",
                         f"Report generated for {len(triaged_ids)} case(s).", "report")]
    if metrics["pending_handoff"]:
        diagnostics.append(_diag("SUPPORT_CASES_UNHANDED", "info",
                                 f"{metrics['pending_handoff']} case(s) lack a handoff record.",
                                 "handoffs"))
    report = {"report_id": f"SUP-RPT-{now.strftime('%Y%m%d%H%M')}",
              "generated_at": _iso(now), "triaged_at": queue_result.get("triaged_at"),
              "lead": "support_lead", "metrics": metrics,
              "case_ids": sorted(triaged_ids), "escalated_case_ids": sorted(escalated_ids),
              "handed_off_case_ids": sorted(handed_ids), "diagnostics": diagnostics}
    return {"status": "complete", "report": report, "diagnostics": diagnostics}
def run_support_flow(cases: Any, escalation_requests: Any = None,
                     clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Triage, escalate requested (or P1) cases, hand off and report."""
    queue = triage_queue(cases, clock=clock)
    original = {}
    for raw in cases:
        original[validate_case(raw)["id"]] = raw
    records = {item["case_id"]: item for item in queue["triaged"]}
    requests = escalation_requests
    if requests is None:
        requests = [{"case_id": item["case_id"], "reason": "Automatic tier2 escalation",
                     "target_tier": "escalation"}
                    for item in queue["triaged"] if item["queue"] == "tier2"]
    if not isinstance(requests, (list, tuple)):
        raise SupportInputError("escalation_requests must be a list")
    escalations, handoffs = [], []
    for request in requests:
        if not isinstance(request, Mapping):
            raise SupportInputError("each escalation request must be a mapping")
        case_id = request.get("case_id")
        if case_id not in records:
            raise SupportInputError(f"unknown case_id in escalation request: {case_id!r}")
        escalation = escalate_case(original[case_id], records[case_id],
                                   request.get("reason", ""), request.get("target_tier"),
                                   clock=clock)
        escalations.append(escalation)
        recipient = request.get("recipient", OWNER_BY_QUEUE[escalation["to_queue"]] + "_inbox")
        handoffs.append(handoff_case(original[case_id], records[case_id], escalation,
                                     recipient=recipient, clock=clock))
    report = support_report(queue, escalations, handoffs, clock=clock)
    return {"status": "complete", "queue": queue, "escalations": escalations,
            "handoffs": handoffs, "report": report, "diagnostics": report["diagnostics"]}
```
## Tests

```python
from datetime import datetime, timezone
NOW = datetime(2026, 5, 1, 10, 0, tzinfo=timezone.utc)
CLOCK = lambda: NOW
CASES = [
    {"id": "S-2", "subject": "Invoice question", "body": "How do I update billing?",
     "customer_tier": "standard", "tags": ["question"]},
    {"id": "S-1", "subject": "Production outage", "body": "Checkout is down for all users.",
     "customer_tier": "enterprise", "tags": ["outage"], "created_at": "2026-05-01T08:00:00Z"},
    {"id": "S-3", "subject": "Login blocked", "body": "Cannot access account after reset.",
     "customer_tier": "vip", "tags": ["urgent"]},
]
def _raises(exc, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except exc:
        return
    raise AssertionError(f"expected {exc.__name__}")
def test_triage_queue_scores_orders_and_maps_sla():
    result = triage_queue(CASES, clock=CLOCK)
    assert result["status"] == "triaged" and result["summary"]["total"] == 3
    ids = [item["case_id"] for item in result["triaged"]]
    assert ids[0] == "S-1"
    first = result["triaged"][0]
    assert first["priority"] == "P1" and first["queue"] == "escalation"
    assert first["owner_role"] == "escalation_manager" and first["sla_minutes"] == 15
    assert first["overdue"] is True and first["age_minutes"] == 120
    assert first["due_at"] == "2026-05-01T10:15:00Z"
    assert any(d["code"] == "SUPPORT_SLA_BREACHED" for d in result["diagnostics"])
    assert result["summary"]["overdue"] == 1
    assert set(result["summary"]["by_queue"]) == {"tier1", "tier2", "escalation"}
    empty = triage_queue([], clock=CLOCK)
    assert empty["triaged"] == [] and empty["summary"]["total"] == 0
    assert any(d["code"] == "SUPPORT_QUEUE_EMPTY" for d in empty["diagnostics"])
def test_invalid_cases_and_duplicates_raise():
    bad_cases = ["nope", [None], [{"id": "", "subject": "s"}],
                 [{"id": "S", "subject": " "}], [dict(CASES[0], customer_tier="gold")],
                 [dict(CASES[0], tags="urgent")], [dict(CASES[0], body=5)],
                 [dict(CASES[0], created_at="bad-date")], [CASES[0], CASES[0]]]
    for bad in bad_cases:
        _raises(SupportInputError, triage_queue, bad, clock=CLOCK)
    _raises(SupportInputError, triage_queue, CASES, clock=lambda: datetime(2026, 5, 1, 10, 0))
def test_escalate_case_moves_up_only_and_bumps_priority():
    queue = triage_queue(CASES, clock=CLOCK)
    records = {item["case_id"]: item for item in queue["triaged"]}
    p3 = next(item for item in queue["triaged"] if item["priority"] in ("P3", "P4"))
    case = next(c for c in CASES if c["id"] == p3["case_id"])
    escalated = escalate_case(case, p3, "Needs specialist review", clock=CLOCK)
    assert escalated["status"] == "escalated" and escalated["to_queue"] == "tier2"
    assert escalated["priority"] == "P3" and escalated["sla_minutes"] == 480
    assert escalated["handoff"]["kind"] == "escalate_case"
    direct = escalate_case(case, p3, "Security risk", target_tier="escalation", clock=CLOCK)
    assert direct["priority"] == "P1" and direct["to_queue"] == "escalation"
    highest = records["S-1"]
    _raises(SupportInputError, escalate_case, next(c for c in CASES if c["id"] == "S-1"),
            highest, "More urgent", clock=CLOCK)
    _raises(SupportInputError, escalate_case, case, p3, " ", clock=CLOCK)
    _raises(SupportInputError, escalate_case, case, p3, "ok", target_tier="tier1", clock=CLOCK)
    _raises(SupportInputError, escalate_case, case, p3, "ok", target_tier="vip", clock=CLOCK)
    _raises(ArtifactError, escalate_case, CASES[1], p3, "mismatch", clock=CLOCK)
def test_handoff_redacts_body_and_validates_artifacts():
    queue = triage_queue(CASES, clock=CLOCK)
    record = next(item for item in queue["triaged"] if item["queue"] == "tier2")
    case = next(c for c in CASES if c["id"] == record["case_id"])
    escalation = escalate_case(case, record, "Needs commander", clock=CLOCK)
    handoff = handoff_case(case, record, escalation, recipient="night_shift", clock=CLOCK)
    assert handoff["status"] == "handed_off" and handoff["redacted"] is True
    payload = handoff["handoff"]
    assert payload["sender"] == "support_lead" and payload["receiver"] == "night_shift"
    assert payload["kind"] == "handoff_case" and "body" not in str(payload["payload"])
    assert handoff["context"]["escalated_to"] == escalation["to_queue"]
    assert len(handoff["summary"]) <= 100
    long_case = dict(CASES[1], id="S-9", subject="x" * 120)
    long_queue = triage_queue([long_case], clock=CLOCK)
    long_handoff = handoff_case(long_case, long_queue["triaged"][0], clock=CLOCK)
    assert long_handoff["summary"].endswith("x" * 80)
    _raises(SupportInputError, handoff_case, case, record, recipient=" ", clock=CLOCK)
    _raises(ArtifactError, handoff_case, case, record, dict(escalation, case_id="S-404"), clock=CLOCK)
def test_support_report_and_full_flow_are_deterministic():
    first = run_support_flow(CASES, clock=CLOCK)
    assert first == run_support_flow(CASES, clock=CLOCK)
    metrics = first["report"]["report"]["metrics"]
    assert metrics["total_cases"] == 3 and metrics["escalated_cases"] == 1
    assert metrics["handed_off_cases"] == 1 and metrics["pending_handoff"] == 2
    assert metrics["by_priority"]["P1"] == 1
    assert first["report"]["report"]["report_id"] == "SUP-RPT-202605011000"
    assert any(d["code"] == "SUPPORT_CASES_UNHANDED" for d in first["report"]["diagnostics"])
    manual = run_support_flow(CASES, escalation_requests=[
        {"case_id": "S-3", "reason": "VIP blocked", "target_tier": "escalation"}
    ], clock=CLOCK)
    assert len(manual["escalations"]) == 1 and manual["escalations"][0]["priority"] == "P1"
    _raises(SupportInputError, run_support_flow, CASES,
            escalation_requests=[{"case_id": "S-404", "reason": "x"}], clock=CLOCK)
    _raises(ArtifactError, support_report, dict(first["queue"], status="draft"),
            first["escalations"], first["handoffs"], clock=CLOCK)
    _raises(ArtifactError, support_report, first["queue"],
            [dict(first["escalations"][0], case_id="S-404")], first["handoffs"], clock=CLOCK)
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
now = datetime(2026, 5, 1, 10, 0, tzinfo=timezone.utc)
cases = [
    {"id": "CASE-1", "subject": "API outage", "body": "All requests fail with 503.",
     "customer_tier": "enterprise", "tags": ["outage"], "created_at": "2026-05-01T09:45:00Z"},
    {"id": "CASE-2", "subject": "How do I export data?", "body": "Looking for CSV export.",
     "customer_tier": "standard", "tags": ["question"]},
]
outcome = run_support_flow(cases, clock=lambda: now)
for item in outcome["queue"]["triaged"]:
    print(item["case_id"], item["priority"], item["queue"], item["sla_minutes"], item["owner_role"])
for escalation in outcome["escalations"]:
    print("escalated:", escalation["case_id"], escalation["from_queue"], "->",
          escalation["to_queue"], escalation["priority"])
for handoff in outcome["handoffs"]:
    print("handoff:", handoff["recipient"], "|", handoff["summary"])
print("metrics:", outcome["report"]["report"]["metrics"])
```
## Conformance

| Requirement | Evidence |
|-------------|----------|
| Identity | id `example-support-team`, name `Support Escalation Team`, type `team` |
| Capabilities | `triage_queue`, `escalate_case`, `handoff_case`, `support_report` |
| Team shape | Explicit lead, reporting lines, queue owners and handoff records |
| Timing | Aging, SLA deadlines and report time use only the injected clock |
| Validation | 0 errors, 0 warnings, 0 info; tests cover valid, invalid and edge paths |
## Failure Modes

| Failure | Detection | Behavior |
|---------|-----------|----------|
| Bad case, duplicate id, bad tier or timestamp | Case validation | Raises `SupportInputError` |
| Blank reason, invalid target or downgrade | Escalation rules | Raises `SupportInputError` |
| Mismatched triage or escalation artifact | Artifact checks | Raises `ArtifactError` |
| Blank handoff recipient | Recipient validation | Raises `SupportInputError` |
| Missing handoffs | Report metrics | Info diagnostic and pending count |
## Quick Reference
- Module: `example-support-team` — Support Escalation Team — `team` — `2.0.0`.
- Lead: `support_lead`; triage, tier1, tier2 and escalation manager report to lead.
- Queues: P1 escalation, P2 tier2, P3/P4 tier1; SLA 15/60/480/2880 minutes.
- Escalation moves upward only and bumps priority one level; escalation sets P1.
- Functions: `triage_queue`, `escalate_case`, `handoff_case`, `support_report`.
- Handoffs are redacted: no body, subject capped at 80 characters; clock injected.
## Related Modules
- [Research Team](./team.mam) — reusable team handoff and transcript pattern.
- [Incident Response Team](./incident-team.mam) — downstream incident response team.
- [Support Triage Agent](../../agent/modules/agent.mam) — single-agent triage alternative.
## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Team templates](../../../templates/team/)
- [ITIL 4 incident and service request practices](https://www.axelos.com/certifications/itil-service-management)
