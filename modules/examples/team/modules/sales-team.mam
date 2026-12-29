---
# MAM Metadata
id: example-sales-team
name: Sales Deal Team
version: 2.0.0
type: team
author: MAM Team
description: >
  A deterministic sales deal team that scores and qualifies inbound leads with
  transparent budget, authority, need and timeline factors, assigns account
  executive, solutions engineer and deal desk owners, packages stage handoffs
  with required artifacts and reports weighted pipeline metrics using an
  injected clock.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - example
  - team
  - sales
dependencies: []
capabilities:
  - qualify_lead
  - assign_deal
  - handoff_deal
  - pipeline_report
permissions:
  filesystem:
    - read
---

# Sales Deal Team
## Purpose
Sales Deal Team turns an inbound lead into a qualified, assigned and handed-off
deal with an auditable pipeline record. `sales_manager` leads and owns policy
and reporting; `account_executive` owns negotiation; `solutions_engineer` owns
technical validation; `deal_desk_analyst` owns pricing and terms. Scoring is
transparent, handoffs require stage artifacts, timing uses an injected `clock`,
and no network or CRM writes occur.
## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| lead | object | Yes | Lead with `id`, `company`, `source`, `employees`, `budget`, `authority`, `need`, `timeline_days` and optional `champion`, `requested_discount_pct` |
| clock | callable | No | Zero-argument clock returning an aware `datetime` |
| qualification | object | Yes | Artifact returned by `qualify_lead` |
| assignment | object | Yes | Artifact returned by `assign_deal` |
| roster | object | No | Partial mapping of deal role to owner handle |
| threshold | number | No | Qualification score threshold from 1 to 100, defaults to 55 |
| stage | string | No | `discovery`, `proposal`, `negotiation`, `closed_won` or `closed_lost` |
| artifacts | object/list | No | Present stage artifact names or mapping with truthy values |
| recipient | string | No | Handoff recipient handle; defaults by stage |
| deals, qualifications, assignments, handoffs | list | Yes | Artifact lists for `pipeline_report` |
## Outputs
| Name | Type | Description |
|------|------|-------------|
| status | string | `qualified`, `nurture`, `disqualified`, `assigned`, `blocked`, `handed_off` or `complete` |
| score | number | Bounded 0–100 qualification score with tier and reasons |
| assignments | list | Deal role, owner, focus, reporting line and primary flag |
| handoff | object | Stage handoff with required, present and missing artifacts and record |
| report | object | Pipeline report with stage counts, weighted value, owners and overdue responses |
| diagnostics | list | Stable scoring, assignment, handoff and report records |
## Team Shape
| Role | Lead | Reports To | Responsibility |
|------|------|------------|----------------|
| `sales_manager` | Yes | `revenue_leadership` | Owns qualification policy and pipeline reporting |
| `account_executive` | No | `sales_manager` | Owns qualification, relationship and negotiation |
| `solutions_engineer` | No | `sales_manager` | Owns technical validation and integration requirements |
| `deal_desk_analyst` | No | `sales_manager` | Owns pricing, discount approval and contract terms |
`account_executive` is always primary. `solutions_engineer` joins for 200+
employees, technical need keywords or tier A; `deal_desk_analyst` joins for a
discount, budget 50,000+ or tier A. Owners must be distinct. SLA hours: A 4,
B 12, C 24, D 48.
### Delegation Order
1. `qualify_lead` scores the lead and emits `qualify_lead` to the account executive.
2. `assign_deal` validates qualification, assigns owners and emits `assign_deal`.
3. `handoff_deal` requires stage artifacts, sets stage probability and emits `handoff_deal`.
4. `pipeline_report` validates all artifacts and aggregates weighted pipeline metrics.
## Capabilities
### qualify_lead
`qualify_lead(lead, clock=None, threshold=55)` validates the lead, scores budget
(25), authority (20), need (15), timeline (15), size (10), source (10) and
champion (5), maps tiers and returns disposition, reasons and a handoff record.
### assign_deal
`assign_deal(lead, qualification, clock=None, roster=None)` verifies the
qualification artifact, blocks unqualified leads with `not_qualified`, assigns
roles with distinct owners, sets primary owner, response SLA and handoff.
### handoff_deal
`handoff_deal(lead, qualification, assignment, stage="discovery", artifacts=None,
recipient=None, clock=None)` checks stage artifacts, blocks with
`missing_artifacts` when incomplete and returns a `HandoffRecord` to the recipient.
### pipeline_report
`pipeline_report(deals, qualifications, assignments, handoffs, clock=None)`
validates artifact lists, derives stage and probability, computes pipeline,
weighted, won and lost value, stage/owner counts, average score and overdue
responses from the injected clock.
## Rules
- Lead fields are validated: non-empty `id`, `company`, `need`, valid `source`, non-negative numbers, booleans.
- Score caps at 100; tiers A 75+, B 55+, C 35+, D below; default threshold 55; only qualified leads assign.
- Assigned owners must be distinct; unknown roles or blank owners raise `ConfigurationError`.
- Stage artifacts: discovery qualification; proposal plus proposal_doc; negotiation plus pricing_approval; closed_won plus signed_order; closed_lost plus loss_reason.
- Handoff probabilities: discovery 0.2, proposal 0.45, negotiation 0.7, closed_won 1.0, closed_lost 0.0.
- Artifacts must match `lead_id` and expected status; mismatches raise `ArtifactError`.
## Workflow
```mermaid
flowchart TD
    A[lead] --> B[score budget, authority, need, timeline, size, source, champion]
    B --> C{score against threshold}
    C -->|below| D[nurture or disqualified]
    C -->|qualified| E[assign owners and response SLA]
    D --> F[blocked assignment]
    E --> G[check stage artifacts]
    G -->|missing| H[blocked handoff]
    G -->|complete| I[emit handoff with probability]
    H --> J[pipeline report]
    I --> J
    F --> J
```
## Python
```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional
SOURCES = {"referral": 10, "partner": 8, "event": 6, "inbound": 5, "outbound": 2, "other": 0}
ROLES = ("account_executive", "solutions_engineer", "deal_desk_analyst")
ROLE_FOCUS = {"sales_manager": "Owns qualification policy and pipeline reporting",
              "account_executive": "Owns qualification, relationship and negotiation",
              "solutions_engineer": "Owns technical validation and integration requirements",
              "deal_desk_analyst": "Owns pricing, discount approval and contract terms"}
DEFAULT_ROSTER = {"account_executive": "ae.oncall", "solutions_engineer": "se.oncall",
                  "deal_desk_analyst": "dealdesk.oncall"}
SLA_HOURS = {"A": 4, "B": 12, "C": 24, "D": 48}
STAGES = ("discovery", "proposal", "negotiation", "closed_won", "closed_lost")
STAGE_PROBABILITY = {"qualified": 0.1, "assigned": 0.15, "discovery": 0.2,
                     "proposal": 0.45, "negotiation": 0.7, "closed_won": 1.0, "closed_lost": 0.0}
REQUIRED_ARTIFACTS = {"discovery": ("qualification",),
                      "proposal": ("qualification", "proposal_doc"),
                      "negotiation": ("qualification", "proposal_doc", "pricing_approval"),
                      "closed_won": ("qualification", "signed_order"),
                      "closed_lost": ("qualification", "loss_reason")}
STAGE_RECIPIENT = {"discovery": "solutions_engineer", "proposal": "deal_desk",
                   "negotiation": "sales_manager", "closed_won": "delivery",
                   "closed_lost": "sales_manager"}
TECH_WORDS = ("integration", "api", "security", "technical", "migration", "sso", "data")
FIXED_EPOCH = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
class SalesError(ValueError):
    """Base error for sales deal contract violations."""
class SalesInputError(SalesError):
    """Raised when a lead, stage or artifact input is malformed."""
class ConfigurationError(SalesError):
    """Raised when roster or threshold configuration is invalid."""
class ArtifactError(SalesError):
    """Raised when a prior sales artifact is missing or inconsistent."""
@dataclass(frozen=True)
class HandoffRecord:
    """Immutable record of a deal artifact passed to another owner."""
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
        raise SalesInputError(f"{field} must be an ISO timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise SalesInputError(f"{field} is not a valid timestamp") from exc
    return (parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed).astimezone(timezone.utc)
def _diag(code: str, severity: str, message: str, field: str) -> Dict[str, str]:
    """Create a diagnostic dictionary."""
    return {"code": code, "severity": severity, "message": message, "field": field}
def _artifact(artifact: Any, name: str) -> Dict[str, Any]:
    """Ensure an artifact is a non-empty mapping."""
    if not isinstance(artifact, Mapping) or not artifact:
        raise ArtifactError(f"{name} must be a non-empty artifact mapping")
    return dict(artifact)
def validate_lead(lead: Any) -> Dict[str, Any]:
    """Validate and normalize one sales lead."""
    if not isinstance(lead, Mapping):
        raise SalesInputError("lead must be a mapping")
    for field in ("id", "company", "need"):
        value = lead.get(field)
        if not isinstance(value, str) or not value.strip():
            raise SalesInputError(f"lead.{field} must be a non-empty string")
    source = lead.get("source", "other")
    if source not in SOURCES:
        raise SalesInputError(f"lead.source must be one of {', '.join(SOURCES)}")
    employees, budget, timeline = lead.get("employees"), lead.get("budget"), lead.get("timeline_days")
    if isinstance(employees, bool) or not isinstance(employees, int) or employees < 0:
        raise SalesInputError("lead.employees must be a non-negative integer")
    if isinstance(budget, bool) or not isinstance(budget, (int, float)) or budget < 0:
        raise SalesInputError("lead.budget must be a non-negative number")
    if isinstance(timeline, bool) or not isinstance(timeline, int) or timeline < 0:
        raise SalesInputError("lead.timeline_days must be a non-negative integer")
    for field in ("authority", "champion"):
        if not isinstance(lead.get(field, False), bool):
            raise SalesInputError(f"lead.{field} must be a boolean")
    discount = lead.get("requested_discount_pct", 0)
    if isinstance(discount, bool) or not isinstance(discount, (int, float)) or not 0 <= discount <= 100:
        raise SalesInputError("lead.requested_discount_pct must be between 0 and 100")
    return {"id": lead["id"].strip(), "company": lead["company"].strip(),
            "need": lead["need"].strip(), "source": source, "employees": employees,
            "budget": float(budget), "timeline_days": timeline,
            "authority": lead.get("authority", False), "champion": lead.get("champion", False),
            "requested_discount_pct": float(discount)}
def _tier_for(score: int) -> str:
    """Map a score to a qualification tier."""
    return "A" if score >= 75 else "B" if score >= 55 else "C" if score >= 35 else "D"
def qualify_lead(lead: Mapping[str, Any], clock: Optional[Callable[[], datetime]] = None,
                 threshold: int = 55) -> Dict[str, Any]:
    """Score and qualify a lead with a transparent breakdown."""
    norm = validate_lead(lead)
    if isinstance(threshold, bool) or not isinstance(threshold, int) or not 1 <= threshold <= 100:
        raise ConfigurationError("threshold must be an integer between 1 and 100")
    budget = norm["budget"]
    budget_pts = 25 if budget >= 100000 else 20 if budget >= 50000 else 12 if budget >= 20000 else 5 if budget >= 5000 else 0
    authority_pts = 20 if norm["authority"] else 0
    need_pts = 15 if len(norm["need"]) >= 25 else 10 if len(norm["need"]) >= 10 else 5
    days, emp = norm["timeline_days"], norm["employees"]
    timeline_pts = 15 if days <= 30 else 10 if days <= 90 else 5 if days <= 180 else 0
    size_pts = 10 if emp >= 1000 else 7 if emp >= 200 else 4 if emp >= 50 else 1
    source_pts = SOURCES[norm["source"]]
    champion_pts = 5 if norm["champion"] else 0
    score = min(100, budget_pts + authority_pts + need_pts + timeline_pts + size_pts + source_pts + champion_pts)
    tier = _tier_for(score)
    disposition = "qualified" if score >= threshold else "nurture" if score >= 35 else "disqualified"
    reasons = [f"budget={budget_pts}", f"authority={authority_pts}", f"need={need_pts}",
               f"timeline={timeline_pts}", f"size={size_pts}", f"source={source_pts}",
               f"champion={champion_pts}", f"threshold={threshold}"]
    now = _now(clock)
    ts = _iso(now)
    handoff = HandoffRecord("sales_manager", "account_executive", "qualify_lead",
                            {"lead_id": norm["id"], "tier": tier, "disposition": disposition,
                             "score": score}, ts)
    breakdown = {"budget": budget_pts, "authority": authority_pts, "need": need_pts,
                 "timeline": timeline_pts, "size": size_pts, "source": source_pts,
                 "champion": champion_pts}
    code = "LEAD_QUALIFIED" if disposition == "qualified" else "LEAD_NOT_QUALIFIED"
    diagnostics = [_diag(code, "info" if disposition == "qualified" else "warning",
                         f"Lead scored {score} ({tier}) -> {disposition}.", "score")]
    return {"status": disposition, "lead_id": norm["id"], "company": norm["company"],
            "score": score, "tier": tier, "disposition": disposition, "qualified_at": ts,
            "threshold": threshold, "reasons": reasons, "breakdown": breakdown,
            "handoff": handoff.to_dict(), "diagnostics": diagnostics}
def assign_deal(lead: Mapping[str, Any], qualification: Mapping[str, Any],
                clock: Optional[Callable[[], datetime]] = None,
                roster: Optional[Mapping[str, str]] = None) -> Dict[str, Any]:
    """Assign deal owners and response SLA from a qualification artifact."""
    norm = validate_lead(lead)
    qual = _artifact(qualification, "qualification")
    if qual.get("lead_id") != norm["id"]:
        raise ArtifactError("qualification does not match the lead")
    tier = qual.get("tier")
    if qual.get("status") not in ("qualified", "nurture", "disqualified") or tier not in SLA_HOURS:
        raise ArtifactError("qualification has an invalid status or tier")
    now = _now(clock)
    if qual["status"] != "qualified":
        return {"status": "blocked", "lead_id": norm["id"], "reason": "not_qualified",
                "qualification_status": qual["status"], "assignments": [],
                "handoff": {}, "diagnostics": [_diag("DEAL_ASSIGNMENT_BLOCKED", "warning",
                                                     "Lead is not qualified for assignment.",
                                                     "qualification")]}
    merged = dict(DEFAULT_ROSTER)
    if roster is not None:
        if not isinstance(roster, Mapping):
            raise ConfigurationError("roster must be a mapping of role to owner")
        for role, owner in roster.items():
            if role not in ROLES:
                raise ConfigurationError(f"unknown deal role: {role!r}")
            if not isinstance(owner, str) or not owner.strip():
                raise ConfigurationError(f"roster owner for {role!r} must be non-empty")
            merged[role] = owner.strip()
    needed = ["account_executive"]
    need_lower = norm["need"].lower()
    if norm["employees"] >= 200 or any(word in need_lower for word in TECH_WORDS) or tier == "A":
        needed.append("solutions_engineer")
    if norm["requested_discount_pct"] > 0 or norm["budget"] >= 50000 or tier == "A":
        needed.append("deal_desk_analyst")
    owners = [merged[role] for role in needed]
    if len(set(owners)) != len(owners):
        raise ConfigurationError("assigned deal owners must be distinct")
    assignments = [{"role": role, "owner": merged[role], "focus": ROLE_FOCUS[role],
                    "reports_to": "sales_manager", "primary": role == "account_executive"}
                   for role in needed]
    hours, ts = SLA_HOURS[tier], _iso(now)
    due = _iso(now + timedelta(hours=hours))
    handoff = HandoffRecord("sales_manager", merged["account_executive"], "assign_deal",
                            {"lead_id": norm["id"], "tier": tier, "owners": owners}, ts)
    return {"status": "assigned", "lead_id": norm["id"], "tier": tier,
            "assigned_at": ts, "primary_owner": merged["account_executive"],
            "assignments": assignments, "response_sla_hours": hours, "response_due_at": due,
            "handoff": handoff.to_dict(),
            "diagnostics": [_diag("DEAL_ASSIGNED", "info",
                                  f"Assigned {len(assignments)} owner(s).", "assignments")]}
def _normalize_artifacts(artifacts: Any) -> set:
    """Return present artifact names from a list or mapping."""
    if artifacts is None:
        return set()
    if isinstance(artifacts, Mapping):
        return {str(k) for k, v in artifacts.items() if v}
    if isinstance(artifacts, (list, tuple, set, frozenset)):
        if not all(isinstance(item, str) for item in artifacts):
            raise SalesInputError("artifact names must be strings")
        return {item for item in artifacts if item}
    raise SalesInputError("artifacts must be a mapping or list of names")
def handoff_deal(lead: Mapping[str, Any], qualification: Mapping[str, Any],
                 assignment: Mapping[str, Any], stage: str = "discovery",
                 artifacts: Any = None, recipient: Optional[str] = None,
                 clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Package a stage handoff when required artifacts are present."""
    norm = validate_lead(lead)
    qual = _artifact(qualification, "qualification")
    assigned = _artifact(assignment, "assignment")
    if qual.get("lead_id") != norm["id"] or assigned.get("lead_id") != norm["id"]:
        raise ArtifactError("prior artifacts do not match the lead")
    if assigned.get("status") != "assigned":
        raise ArtifactError("assignment is not in assigned status")
    if stage not in STAGES:
        raise SalesInputError(f"stage must be one of {', '.join(STAGES)}")
    target = recipient or STAGE_RECIPIENT[stage]
    if not isinstance(target, str) or not target.strip():
        raise SalesInputError("recipient must be a non-empty string")
    present = _normalize_artifacts(artifacts)
    required = list(REQUIRED_ARTIFACTS[stage])
    missing = [name for name in required if name not in present]
    now = _now(clock)
    ts = _iso(now)
    if missing:
        return {"status": "blocked", "lead_id": norm["id"], "stage": stage,
                "reason": "missing_artifacts", "required_artifacts": required,
                "present_artifacts": sorted(present), "missing_artifacts": missing,
                "handoff": {}, "diagnostics": [_diag("DEAL_HANDOFF_BLOCKED", "warning",
                                                     f"Missing artifacts: {', '.join(missing)}.",
                                                     "artifacts")]}
    probability = STAGE_PROBABILITY[stage]
    summary = f"{norm['company']} ({qual.get('tier')}) -> {stage} at {int(probability * 100)}%"
    record = HandoffRecord("account_executive", target.strip(), "handoff_deal",
                           {"lead_id": norm["id"], "stage": stage, "probability": probability,
                            "artifacts": required}, ts)
    return {"status": "handed_off", "lead_id": norm["id"], "stage": stage,
            "probability": probability, "recipient": target.strip(),
            "handed_off_at": ts, "summary": summary, "required_artifacts": required,
            "present_artifacts": sorted(present), "missing_artifacts": [],
            "handoff": record.to_dict(),
            "diagnostics": [_diag("DEAL_HANDED_OFF", "info",
                                  f"Deal handed off at {stage}.", "stage")]}
def pipeline_report(deals: Any, qualifications: Any, assignments: Any, handoffs: Any = None,
                    clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Aggregate qualified, assigned and handed-off deals into a pipeline report."""
    def as_list(value: Any, name: str) -> List[Any]:
        if value is None:
            return []
        if not isinstance(value, (list, tuple)):
            raise ArtifactError(f"{name} must be a list")
        return list(value)
    deal_list = as_list(deals, "deals")
    qual_list = as_list(qualifications, "qualifications")
    assign_list = as_list(assignments, "assignments")
    hand_list = as_list(handoffs, "handoffs")
    normed = []
    for raw in deal_list:
        norm = validate_lead(raw)
        if any(norm["id"] == item["id"] for item in normed):
            raise SalesInputError(f"duplicate deal id: {norm['id']!r}")
        normed.append(norm)
    ids = {item["id"] for item in normed}
    quals = {}
    for item in qual_list:
        if not isinstance(item, Mapping) or item.get("lead_id") not in ids:
            raise ArtifactError("qualification artifact does not match a deal")
        quals[item["lead_id"]] = dict(item)
    assigns = {}
    for item in assign_list:
        if not isinstance(item, Mapping) or item.get("lead_id") not in ids:
            raise ArtifactError("assignment artifact does not match a deal")
        if item.get("status") not in ("assigned", "blocked"):
            raise ArtifactError("assignment artifact has invalid status")
        assigns[item["lead_id"]] = dict(item)
    handed = {}
    for item in hand_list:
        if not isinstance(item, Mapping) or item.get("lead_id") not in ids:
            raise ArtifactError("handoff artifact does not match a deal")
        if item.get("status") == "handed_off":
            if item.get("stage") not in STAGES:
                raise ArtifactError("handoff artifact has invalid stage")
            handed[item["lead_id"]] = dict(item)
    now = _now(clock)
    stages = {s: 0 for s in STAGES}
    stages.update({"qualified": 0, "assigned": 0, "nurture": 0, "disqualified": 0})
    by_owner, rows = {}, []
    pipeline_value = weighted_value = won_value = lost_value = 0.0
    scores, overdue = [], []
    for deal in normed:
        lead_id = deal["id"]
        qual = quals.get(lead_id)
        if qual is None:
            raise ArtifactError(f"missing qualification for {lead_id!r}")
        assign = assigns.get(lead_id)
        handoff = handed.get(lead_id)
        disposition = qual.get("status", "disqualified")
        if disposition != "qualified":
            stage = "nurture" if disposition == "nurture" else "disqualified"
        elif handoff is not None:
            stage = handoff["stage"]
        elif assign is not None and assign.get("status") == "assigned":
            stage = "assigned"
        else:
            stage = "qualified"
        probability = STAGE_PROBABILITY.get(stage, 0.0)
        budget = deal["budget"]
        weighted = round(budget * probability, 2)
        stages[stage] = stages.get(stage, 0) + 1
        active = stage not in ("disqualified", "nurture", "closed_lost")
        if active:
            pipeline_value += budget
            weighted_value += weighted
        if stage == "closed_won":
            won_value += budget
        if stage == "closed_lost":
            lost_value += budget
        owner = assign.get("primary_owner", "unassigned") if assign else "unassigned"
        by_owner[owner] = by_owner.get(owner, 0) + 1
        if assign and assign.get("status") == "assigned" and assign.get("response_due_at"):
            if _parse_iso(assign["response_due_at"], "assignment.response_due_at") < now:
                overdue.append(lead_id)
        score = qual.get("score")
        if isinstance(score, (int, float)) and not isinstance(score, bool):
            scores.append(score)
        rows.append({"lead_id": lead_id, "company": deal["company"], "stage": stage,
                     "tier": qual.get("tier"), "owner": owner, "budget": budget,
                     "probability": probability, "weighted_value": weighted})
    metrics = {"total_deals": len(normed), "qualified_deals": sum(1 for q in quals.values() if q.get("status") == "qualified"),
               "assigned_deals": sum(1 for a in assigns.values() if a.get("status") == "assigned"),
               "handed_off_deals": len(handed), "by_stage": stages, "by_owner": by_owner,
               "pipeline_value": round(pipeline_value, 2), "weighted_pipeline_value": round(weighted_value, 2),
               "won_value": round(won_value, 2), "lost_value": round(lost_value, 2),
               "average_score": round(sum(scores) / len(scores), 2) if scores else 0.0,
               "overdue_response_ids": sorted(overdue)}
    diagnostics = [_diag("PIPELINE_REPORT_GENERATED", "info",
                         f"Report generated for {len(normed)} deal(s).", "report")]
    if overdue:
        diagnostics.append(_diag("PIPELINE_RESPONSES_OVERDUE", "warning",
                                 f"{len(overdue)} deal response(s) past SLA.", "assignments"))
    report = {"report_id": f"PIPE-{now.strftime('%Y%m%d%H%M')}", "generated_at": _iso(now),
              "lead": "sales_manager", "metrics": metrics, "deals": rows,
              "diagnostics": diagnostics}
    return {"status": "complete", "report": report, "diagnostics": diagnostics}
def run_deal(lead: Mapping[str, Any], stage: str = "discovery", artifacts: Any = None,
             recipient: Optional[str] = None, clock: Optional[Callable[[], datetime]] = None,
             threshold: int = 55, roster: Optional[Mapping[str, str]] = None) -> Dict[str, Any]:
    """Qualify, assign and hand off one deal in order."""
    qualification = qualify_lead(lead, clock=clock, threshold=threshold)
    assignment = assign_deal(lead, qualification, clock=clock, roster=roster)
    if assignment["status"] != "assigned":
        return {"status": "blocked", "lead": validate_lead(lead),
                "qualification": qualification, "assignment": assignment, "handoff": {}}
    handoff = handoff_deal(lead, qualification, assignment, stage=stage,
                           artifacts=artifacts, recipient=recipient, clock=clock)
    status = "complete" if handoff["status"] == "handed_off" else "blocked"
    return {"status": status, "lead": validate_lead(lead), "qualification": qualification,
            "assignment": assignment, "handoff": handoff}
```
## Tests
```python
from datetime import datetime, timezone
NOW = datetime(2026, 6, 1, 9, 0, tzinfo=timezone.utc)
CLOCK = lambda: NOW
STRONG = {"id": "L-1", "company": "Northwind", "source": "referral", "employees": 500,
          "budget": 150000, "authority": True, "need": "Manual reconciliation causes compliance risk",
          "timeline_days": 30, "champion": True}
MID = {"id": "L-2", "company": "Contoso", "source": "inbound", "employees": 100,
       "budget": 25000, "authority": True, "need": "Need better reporting for the team",
       "timeline_days": 60}
WEAK = {"id": "L-3", "company": "Tiny", "source": "other", "employees": 10,
        "budget": 2000, "authority": False, "need": "maybe", "timeline_days": 365}
def _raises(exc, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except exc:
        return
    raise AssertionError(f"expected {exc.__name__}")
def test_qualify_lead_scorecard_thresholds_and_validation():
    strong = qualify_lead(STRONG, clock=CLOCK)
    assert strong["status"] == "qualified" and strong["tier"] == "A" and strong["score"] == 97
    assert strong["qualified_at"] == "2026-06-01T09:00:00Z" and strong["handoff"]["kind"] == "qualify_lead"
    assert strong["breakdown"] == {"budget": 25, "authority": 20, "need": 15,
                                   "timeline": 15, "size": 7, "source": 10, "champion": 5}
    mid = qualify_lead(MID, clock=CLOCK)
    assert mid["score"] == 66 and mid["tier"] == "B" and mid["status"] == "qualified"
    weak = qualify_lead(WEAK, clock=CLOCK)
    assert weak["score"] == 6 and weak["tier"] == "D" and weak["status"] == "disqualified"
    assert qualify_lead(MID, clock=CLOCK, threshold=70)["status"] == "nurture"
    bad_leads = [None, "lead", {}, dict(MID, id=" "), dict(MID, source="cold"),
                 dict(MID, employees=-1), dict(MID, budget=True), dict(MID, timeline_days=-2),
                 dict(MID, authority="yes"), dict(MID, requested_discount_pct=120)]
    for bad in bad_leads:
        _raises(SalesInputError, qualify_lead, bad, clock=CLOCK)
    for bad_threshold in (0, 101, True, "55"):
        _raises(ConfigurationError, qualify_lead, MID, clock=CLOCK, threshold=bad_threshold)
def test_assign_deal_roles_sla_and_blocked_disposition():
    qual = qualify_lead(STRONG, clock=CLOCK)
    assigned = assign_deal(STRONG, qual, clock=CLOCK)
    assert assigned["status"] == "assigned" and assigned["primary_owner"] == "ae.oncall"
    assert [a["role"] for a in assigned["assignments"]] == [
        "account_executive", "solutions_engineer", "deal_desk_analyst"]
    assert assigned["assignments"][0]["primary"] is True and assigned["handoff"]["kind"] == "assign_deal"
    assert assigned["response_sla_hours"] == 4 and assigned["response_due_at"] == "2026-06-01T13:00:00Z"
    mid_assigned = assign_deal(MID, qualify_lead(MID, clock=CLOCK), clock=CLOCK)
    assert [a["role"] for a in mid_assigned["assignments"]] == ["account_executive"]
    assert mid_assigned["response_sla_hours"] == 12
    blocked = assign_deal(WEAK, qualify_lead(WEAK, clock=CLOCK), clock=CLOCK)
    assert blocked["status"] == "blocked" and blocked["reason"] == "not_qualified"
    assert blocked["assignments"] == [] and blocked["handoff"] == {}
    _raises(ArtifactError, assign_deal, STRONG, dict(qual, lead_id="L-404"), clock=CLOCK)
    _raises(ArtifactError, assign_deal, STRONG, dict(qual, status="unknown"), clock=CLOCK)
    for roster in ({"account_executive": "se.oncall"}, {"unknown": "someone"}):
        _raises(ConfigurationError, assign_deal, STRONG, qual, clock=CLOCK, roster=roster)
def test_handoff_deal_requires_stage_artifacts():
    qual = qualify_lead(STRONG, clock=CLOCK)
    assigned = assign_deal(STRONG, qual, clock=CLOCK)
    blocked = handoff_deal(STRONG, qual, assigned, stage="proposal",
                           artifacts=["qualification"], clock=CLOCK)
    assert blocked["status"] == "blocked" and blocked["missing_artifacts"] == ["proposal_doc"]
    assert blocked["handoff"] == {} and any(d["code"] == "DEAL_HANDOFF_BLOCKED" for d in blocked["diagnostics"])
    proposal = handoff_deal(STRONG, qual, assigned, stage="proposal",
                            artifacts={"qualification": True, "proposal_doc": "doc-1"}, clock=CLOCK)
    assert proposal["status"] == "handed_off" and proposal["probability"] == 0.45
    assert proposal["recipient"] == "deal_desk" and proposal["handoff"]["kind"] == "handoff_deal"
    won = handoff_deal(STRONG, qual, assigned, stage="closed_won",
                       artifacts=["qualification", "signed_order"], recipient="cs_team", clock=CLOCK)
    assert won["probability"] == 1.0 and won["recipient"] == "cs_team"
    for bad_stage in ("invalid",):
        _raises(SalesInputError, handoff_deal, STRONG, qual, assigned, stage=bad_stage, clock=CLOCK)
    _raises(SalesInputError, handoff_deal, STRONG, qual, assigned, artifacts=42, clock=CLOCK)
    _raises(SalesInputError, handoff_deal, STRONG, qual, assigned, artifacts=["qualification"],
            recipient="  ", clock=CLOCK)
    _raises(ArtifactError, handoff_deal, STRONG, qual, dict(assigned, status="blocked"), clock=CLOCK)
    _raises(ArtifactError, handoff_deal, MID, qual, assigned, clock=CLOCK)
def test_pipeline_report_metrics_and_tampered_artifacts():
    outcomes = []
    for lead, stage, artifacts in (
        (STRONG, "proposal", ["qualification", "proposal_doc"]),
        (MID, "discovery", ["qualification"]),
        (WEAK, "discovery", None),
    ):
        qual = qualify_lead(lead, clock=CLOCK)
        assigned = assign_deal(lead, qual, clock=CLOCK)
        handoff = handoff_deal(lead, qual, assigned, stage=stage, artifacts=artifacts, clock=CLOCK) \
            if assigned["status"] == "assigned" else {"status": "blocked", "lead_id": lead["id"]}
        outcomes.append((lead, qual, assigned, handoff))
    later = lambda: datetime(2026, 6, 1, 14, 0, tzinfo=timezone.utc)
    report = pipeline_report([o[0] for o in outcomes], [o[1] for o in outcomes],
                             [o[2] for o in outcomes], [o[3] for o in outcomes], clock=later)
    metrics = report["report"]["metrics"]
    assert report["status"] == "complete" and report["report"]["report_id"] == "PIPE-202606011400"
    assert metrics["total_deals"] == 3 and metrics["qualified_deals"] == 2
    assert metrics["assigned_deals"] == 2 and metrics["handed_off_deals"] == 2
    assert metrics["by_stage"]["proposal"] == 1 and metrics["by_stage"]["discovery"] == 1
    assert metrics["by_stage"]["disqualified"] == 1
    assert (metrics["pipeline_value"], metrics["weighted_pipeline_value"]) == (175000.0, 72500.0)
    assert metrics["average_score"] == round((97 + 66 + 6) / 3, 2)
    assert metrics["overdue_response_ids"] == ["L-1"]
    assert metrics["by_owner"]["ae.oncall"] == 2 and metrics["by_owner"]["unassigned"] == 1
    assert any(d["code"] == "PIPELINE_RESPONSES_OVERDUE" for d in report["diagnostics"])
    assert pipeline_report([o[0] for o in outcomes], [o[1] for o in outcomes],
                           [o[2] for o in outcomes], [o[3] for o in outcomes], clock=later) == report
    _raises(ArtifactError, pipeline_report, [STRONG], [dict(qual, lead_id="L-404")], [], [], clock=later)
    _raises(ArtifactError, pipeline_report, [STRONG], [o[1] for o in outcomes],
            [dict(o[2], lead_id="L-404") for o in outcomes[:1]], [], clock=later)
def test_run_deal_valid_and_blocked_flows():
    done = run_deal(STRONG, stage="discovery", artifacts=["qualification"], clock=CLOCK)
    assert done["status"] == "complete" and done["handoff"]["status"] == "handed_off"
    assert done["qualification"]["tier"] == "A" and done["assignment"]["status"] == "assigned"
    blocked = run_deal(WEAK, clock=CLOCK)
    assert blocked["status"] == "blocked" and blocked["qualification"]["disposition"] == "disqualified"
    missing = run_deal(STRONG, stage="negotiation", artifacts=["qualification"], clock=CLOCK)
    assert missing["status"] == "blocked" and missing["handoff"]["status"] == "blocked"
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
now = datetime(2026, 6, 1, 9, 0, tzinfo=timezone.utc)
leads = [
    {"id": "L-100", "company": "Northwind", "source": "referral", "employees": 500,
     "budget": 150000, "authority": True, "need": "Manual reconciliation causes compliance risk",
     "timeline_days": 30, "champion": True},
    {"id": "L-101", "company": "Contoso", "source": "inbound", "employees": 100,
     "budget": 25000, "authority": True, "need": "Need better reporting for the team",
     "timeline_days": 60},
]
for lead in leads:
    outcome = run_deal(lead, stage="discovery", artifacts=["qualification"], clock=lambda: now)
    print(lead["id"], outcome["qualification"]["score"], outcome["qualification"]["tier"],
          [a["role"] for a in outcome["assignment"]["assignments"]],
          outcome["handoff"].get("summary", "blocked"))
qual = qualify_lead(leads[0], clock=lambda: now)
assigned = assign_deal(leads[0], qual, clock=lambda: now)
handoff = handoff_deal(leads[0], qual, assigned, stage="proposal",
                       artifacts=["qualification", "proposal_doc"], clock=lambda: now)
report = pipeline_report([leads[0]], [qual], [assigned], [handoff], clock=lambda: now)
print("pipeline:", report["report"]["metrics"])
```
## Conformance
| Requirement | Evidence |
|-------------|----------|
| Identity | id `example-sales-team`, name `Sales Deal Team`, type `team` |
| Capabilities | `qualify_lead`, `assign_deal`, `handoff_deal`, `pipeline_report` |
| Timing | Response SLAs, overdue checks and report time use the injected clock |
| Validation | 0 errors, 0 warnings, 0 info; tests cover valid, invalid and edge paths |
## Failure Modes
| Failure | Detection | Behavior |
|---------|-----------|----------|
| Bad lead field, source, number or boolean | Lead validation | Raises `SalesInputError` |
| Bad threshold, roster owner or duplicate owner | Config validation | Raises `ConfigurationError` |
| Unqualified lead assignment | Qualification status check | `blocked` with `not_qualified` |
| Missing stage artifacts | Artifact requirement check | `blocked` with `missing_artifacts` |
| Mismatched artifact chain | Lead id and status checks | Raises `ArtifactError` |
## Quick Reference
- Module: `example-sales-team` — Sales Deal Team — `team` — `2.0.0`; lead `sales_manager`.
- Scorecard 0–100: budget 25, authority 20, need 15, timeline 15, size 10, source 10, champion 5; tiers A 75+, B 55+, C 35+, D below; default threshold 55.
- Functions: `qualify_lead`, `assign_deal`, `handoff_deal`, `pipeline_report`.
- Handoff probabilities: discovery 0.2, proposal 0.45, negotiation 0.7, won 1.0, lost 0.0.
## Related Modules
- [Research Team](./team.mam) — reusable team handoff and transcript pattern.
## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Team templates](../../../templates/team/)
- [MEDDIC qualification overview](https://www.meddicc.com/meddpicc-sales-methodology-and-process)
