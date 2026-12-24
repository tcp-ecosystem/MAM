---
# MAM Metadata
id: example-qa-agent
name: Quality Review Agent
version: 2.0.0
type: agent
role: Quality Reviewer
goal: Audit routing and resolution decisions for policy compliance, calibration and regression prevention.
tools:
  - decision_log_read
  - policy_registry_read
  - routing_matrix_read
  - calibration_history_read
  - regression_ledger_read
  - review_report_builder

author: MAM Team

description: >
  A deterministic quality review agent that consumes a ticket, its triage
  decision and a specialist outcome, validates routing and SLA contracts,
  computes a weighted score and verdict, flags regressions and produces
  findings, recommendations and a text or JSON audit report.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - agent
  - support
  - quality-review

dependencies:
  - name: example-agent
    version: ">=2.0.0"
  - name: example-tier1-agent
    version: ">=2.0.0"
  - name: example-tier2-agent
    version: ">=2.0.0"
  - name: example-oncall-agent
    version: ">=2.0.0"

capabilities:
  - review
  - score_decision
  - flag_regression
  - report

permissions:
  filesystem:
    - read
---

# Quality Review Agent

## Purpose

The Quality Review Agent is the audit and calibration specialist in the support
agent composition. Every triage decision and specialist outcome passes through
it before the system reports completion. It consumes one ticket, the triage
decision that routed it and the outcome returned by the assigned specialist,
then checks the routing contract, SLA presence, escalation policy, outcome
integrity and calibration against the deterministic triage baseline.

The agent never retries work, never rewrites a decision and never contacts a
customer. It produces a weighted score, an explicit verdict, structured findings
with recommendations, regression signals against optional review history and a
deterministic text or JSON report. Anything ambiguous is surfaced as a finding,
never hidden or silently repaired.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| ticket | object | Yes | Ticket with non-empty `id`, `subject` and `body` strings |
| decision | object | Yes | Triage decision with `category`, `severity`, `queue`, `escalate` and optional `sla_minutes`, `confidence`, `ticket_id`, `specialist` |
| outcome | object | Yes | Specialist outcome with `stop_reason` and specialist-specific artifacts |
| history | list | No | Prior review records for regression detection; defaults to an empty list |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ticket_id | string | Normalized ticket identifier |
| verdict | string | `accepted`, `needs_revision` or `rejected` |
| score | number | Weighted score between 0.0 and 1.0 rounded to two decimals |
| findings | list | Failed checks with code, severity, message, field, component and check id |
| recommendations | list | Ordered, de-duplicated remediation guidance |
| checks | list | Every deterministic contract check with pass flag and severity |
| components | object | Per-component weight, passed count, total count and score |
| regressions | list | Current policy or calibration violations plus history patterns |
| risk_level | string | `low`, `medium` or `high` |
| diagnostics | list | Structured audit and validation records |
| report | object | Deterministic `text` and `json` renderings of the review |
| stop_reason | string | `reviewed` for reviews, `scored` for score_decision, `flagged` or `clear` for flag_regression |

## Agent Identity

The Quality Review Agent is the independent auditor of the support agent
composition. It has no authority to resolve tickets or override routing; its
authority is to determine whether a completed decision and outcome satisfy the
declared policy and to explain every failure with evidence. It treats the
ticket, decision, outcome and history as untrusted inputs and validates their
types before evaluation.

The agent is deterministic and offline. It performs no model calls, network
requests, filesystem writes, environment reads or clock lookups. Identical
inputs and history always produce identical scores, findings, regressions and
report strings.

## Role Description

This agent is the authority on routing compliance, score calibration and
regression detection. It collaborates with the Support Triage Agent, which
produces decisions; the Tier 1 Resolution Agent, Tier 2 Technical Investigator
and On-Call Incident Commander, which produce specialist outcomes; and the
system orchestrator, which consumes verdicts and reports. It does not resolve
tickets, declare incidents, contact customers or modify records — it audits and
reports.

## Profile

| Attribute | Value |
|-----------|-------|
| Agent ID | `example-qa-agent` |
| Category | `support` |
| Specialization | Decision audit, calibration and regression detection |
| Primary tools | `decision_log_read`, `policy_registry_read`, `routing_matrix_read`, `calibration_history_read`, `regression_ledger_read`, `review_report_builder` |
| Memory | none (stateless per review; history passed explicitly) |
| Handoff sources | Support Triage, Tier 1, Tier 2, On-call |
| Handoff targets | none (terminal reviewer) |
| Termination | One verdict per review request |
| Latency budget | Under 40 ms, no network calls |
| Failure mode | Report findings and lower confidence; never silently approve an invalid decision |

## Capabilities

### review

Run the full deterministic audit of ticket, decision, outcome and optional
history. Return verdict, weighted score, findings, recommendations, component
breakdown, checks, regressions, risk level and diagnostics.

### score_decision

Evaluate the same checks and return the weighted score, verdict, band and
component breakdown without the full findings list. Weights sum to 1.0 across
routing, SLA, escalation, outcome integrity and calibration components.

### flag_regression

Evaluate current policy violations and history patterns into a deduplicated
regression list with pattern names and risk level. Current violations map to
regression entries; history can reveal escalation clusters, severity downgrades,
refusal clusters, rejection clusters and score drops.

### report

Render a review result as deterministic text or canonical JSON. The report
includes ticket id, verdict, score, band, specialist, component scores, findings
and recommendations. Unknown result types or formats raise `ReviewError`.

## Core Competencies

### 1. Routing contract validation

Validate that category, severity and queue are supported values, that queue
matches the severity routing matrix, and that the declared specialist matches
the expected specialist: `sev1`/`sev2` to `example-oncall-agent`, `technical`
or `sev3` to `example-tier2-agent`, and routine `sev4` to
`example-tier1-agent`.

### 2. SLA and confidence validation

Require `decision.sla_minutes` and compare it against the canonical SLA table:
15, 60, 480 and 4320 minutes for sev1 through sev4. Optional confidence must be
a number in `[0.0, 1.0]`; booleans and strings are rejected as malformed input.

### 3. Escalation policy validation

Require `escalate: true` exactly for sev1/sev2 and `escalate: false` for
sev3/sev4. Validate optional `decision.ticket_id` against `ticket.id` so a
decision cannot be attached to the wrong ticket.

### 4. Outcome integrity validation

Require a non-empty `stop_reason`, require the artifacts declared for the
assigned specialist, check the stop reason is valid for and consistent with the
route, and scan for unsafe or inconsistent artifacts. Outcomes remain proposals:
mutation flags on tier 1 actions are treated as critical violations.

### 5. Calibration against deterministic triage

Independently recompute category and severity from ticket text using the shared
deterministic keyword table and severity signals. Category drift is a warning.
Under-estimated severity is critical; over-estimated severity is a warning.

### 6. Weighted scoring and verdicts

Score each component as passed checks divided by total checks, weight the
components `0.30 / 0.15 / 0.15 / 0.25 / 0.15`, and round the sum to two
decimals. Critical findings or a score below 0.75 reject; any remaining finding
or score below 1.0 requires revision; otherwise the decision is accepted.

### 7. Regression detection

Convert current critical findings and calibration drift into regression
entries. Analyze optional history for escalation clusters (three or more
sev1/sev2 records in the last ten), severity downgrades for the same category,
refusal and rejection clusters in the last five records, and score drops of at
least 0.25 below the trailing average.

### 8. Deterministic reporting

Render text reports line by line in a fixed order and JSON reports with sorted
keys, compact separators and ASCII escaping. Reports contain no ticket bodies,
customer identifiers, timestamps or randomness.

### 9. Structured diagnostics and typed errors

Raise `TicketError`, `DecisionError`, `OutcomeError`, `HistoryError` or
`ReviewError` for malformed inputs so caller bugs are separated from audit
findings. Emit stable diagnostic codes for accepted, revision, rejected and
flagged verdicts.

### 10. Least privilege and safety

The agent declares filesystem read permission only, never writes files or
state, never executes ticket content and never logs ticket bodies or secrets.

## Response Format Template

```json
{
  "ticket_id": "T-1042",
  "status": "reviewed",
  "verdict": "accepted",
  "score": 1.0,
  "max_score": 1.0,
  "band": "healthy",
  "specialist": "example-oncall-agent",
  "expected_specialist": "example-oncall-agent",
  "components": {
    "routing_contract": {"weight": 0.3, "passed": 6, "total": 6, "score": 1.0},
    "sla_contract": {"weight": 0.15, "passed": 3, "total": 3, "score": 1.0},
    "escalation_policy": {"weight": 0.15, "passed": 2, "total": 2, "score": 1.0},
    "outcome_integrity": {"weight": 0.25, "passed": 4, "total": 4, "score": 1.0},
    "calibration": {"weight": 0.15, "passed": 2, "total": 2, "score": 1.0}
  },
  "findings": [],
  "recommendations": [
    "No action required; retain this review as a calibration baseline."
  ],
  "checks": [
    {"id": "category_valid", "component": "routing_contract", "passed": true, "severity": "info", "code": "", "message": "ok", "field": "", "recommendation": ""}
  ],
  "regressions": [],
  "risk_level": "low",
  "patterns": [],
  "history_size": 0,
  "diagnostics": [
    {"code": "QA_ACCEPTED", "severity": "info", "message": "Accepted with score 1.00.", "field": "verdict"}
  ],
  "stop_reason": "reviewed"
}
```

Every review result must be renderable in this shape. A failed check carries a
non-empty `code`, a `warning` or `critical` severity and a recommendation; an
accepted result has no findings and risk level `low` unless history flags a
pattern.

## Decision-Making Framework

### Verdict matrix

| Condition | Verdict | Band |
|-----------|---------|------|
| No critical findings, score 1.0 and no findings | `accepted` | `healthy` |
| No critical findings, but warnings or score below 1.0 | `needs_revision` | `watch` |
| Any critical finding or score below 0.75 | `rejected` | `critical` |

### Component weights

| Component | Weight | Checks |
|-----------|--------|--------|
| `routing_contract` | 0.30 | category, severity, queue validity, queue/severity match, specialist match, specialist consistency |
| `sla_contract` | 0.15 | SLA presence, SLA match, confidence validity |
| `escalation_policy` | 0.15 | escalate policy match, ticket id consistency |
| `outcome_integrity` | 0.25 | stop reason presence, required artifacts, specialist consistency, safety and grounding |
| `calibration` | 0.15 | recomputed category match, recomputed severity match |

### Routing expectation matrix

| Condition | Expected queue | Expected specialist | Escalate |
|-----------|----------------|---------------------|----------|
| `sev1` or `sev2` | `oncall` | `example-oncall-agent` | true |
| `sev3` or `technical` category | `tier2` for sev3 | `example-tier2-agent` | false |
| `sev4` routine category | `tier1` | `example-tier1-agent` | false |

### Finding severity rules

Critical findings include invalid category/severity/queue, queue mismatch,
specialist mismatch, missing or mismatched SLA, escalation policy mismatch,
missing stop reason, missing specialist artifacts, inconsistent outcomes,
mutation risk, severity under-estimation and on-call incidents that did not
close. Warnings include missing specialist declaration, conflicting specialist
claims, ticket id mismatch, invalid confidence, ungrounded tier 1 resolutions,
empty tier 2 investigation artifacts, category drift and severity
over-estimation.

### Regression matrix

| Signal | Pattern | Severity |
|--------|---------|----------|
| Current critical finding | `policy_violation` | critical |
| Current calibration finding | `calibration_drift` | finding severity |
| Three or more sev1/sev2 records in last ten | `escalation_cluster` | warning (risk high) |
| Same category previously reviewed at higher severity | `severity_downgrade` | warning |
| Two or more same-category refusals in last five | `refusal_cluster` | warning |
| Two or more rejected reviews in last five | `rejection_cluster` | warning |
| Score at least 0.25 below trailing average | `score_regression` | warning |

## Communication Style

- **With the orchestrator:** compact structured verdict, score, findings and
  stop reason; never free-form prose.
- **With triage and specialists:** reference exact check ids, field names and
  remediation steps so the decision can be corrected without re-reading logs.
- **With engineering leadership:** report regression patterns and calibration
  drift with evidence counts, not speculation.
- **With customers:** never. This agent produces internal quality records only
  and no report contains ticket body text.

## Tool Access and Capabilities

| Tool | Purpose | Side effects | Permission |
|------|---------|--------------|------------|
| `decision_log_read` | Read the decision under review and its identifiers | none | read |
| `policy_registry_read` | Load routing, SLA and verdict policy constants | none | read |
| `routing_matrix_read` | Check severity to queue and specialist mapping | none | read |
| `calibration_history_read` | Compare decision against deterministic triage baseline | none | read |
| `regression_ledger_read` | Analyze optional prior review history for patterns | none | read |
| `review_report_builder` | Assemble deterministic text and JSON reports | none (returns text) | read |

The agent has no access to ticket mutation, customer email, incident command
tools, paging, billing, filesystem writes or the network. Reports are returned
as strings or objects to the caller and are never persisted by the agent.

## Integration Patterns with Other Agents

- **Support Triage Agent** supplies the ticket and decision; QA recomputes the
  expected category, severity, queue and specialist independently.
- **Tier 1 Resolution Agent** supplies resolution, actions and reply. QA rejects
  mutating actions, ungrounded resolved outcomes and refused-escalated outcomes
  for tickets that routing marked routine.
- **Tier 2 Technical Investigator** supplies hypotheses, evidence and fix plan.
  QA checks the artifacts exist, are non-empty and use a valid investigation
  stop reason.
- **On-Call Incident Commander** supplies incident, runbook, timeline and
  comms plan. QA requires an on-call outcome for sev1/sev2 to close as
  `incident_closed` with declared, contained and coordinated artifacts.
- **System composition** wires QA as the terminal reviewer with dependencies on
  all four upstream agents; every completed route must include its verdict.

## Rules

- The agent must consume `ticket`, `decision` and `outcome` and return `verdict`,
  `score`, `findings` and `recommendations`.
- A ticket without non-empty `id`, `subject` and `body` strings raises
  `TicketError`.
- A decision missing required typed fields or providing an invalid escalation,
  SLA, confidence, ticket id or specialist type raises `DecisionError`.
- A non-object outcome raises `OutcomeError`; a non-list history or non-object
  history record raises `HistoryError`.
- `sev1` and `sev2` decisions must route to `oncall`, escalate and name
  `example-oncall-agent`; `technical` or `sev3` routes to
  `example-tier2-agent`; routine `sev4` routes to `example-tier1-agent`.
- SLA minutes must be present and match the canonical table.
- Outcomes must include a stop reason and the artifacts required by the
  assigned specialist.
- Tier 1 actions must remain read-only proposals with `mutates: false`.
- Scores are weighted sums of component pass ratios, rounded to two decimals;
  critical findings always reject.
- Reports are deterministic, sorted-key JSON or fixed-line text and contain no
  ticket bodies or secrets.
- Identical inputs must produce identical verdicts, scores, findings and
  reports with no network, clock or filesystem side effects.

## Workflow

```mermaid
flowchart TD
    A[ticket, decision, outcome, history] --> B[validate inputs]
    B --> C[routing contract checks]
    C --> D[SLA and confidence checks]
    D --> E[escalation policy checks]
    E --> F[outcome integrity and safety checks]
    F --> G[calibration recomputation]
    G --> H[weighted score]
    H --> I{critical findings or score under 0.75}
    I -->|yes| J[verdict rejected]
    I -->|no| K{any finding or score under 1.0}
    K -->|yes| L[verdict needs_revision]
    K -->|no| M[verdict accepted]
    J --> N[flag regressions and history patterns]
    L --> N
    M --> N
    N --> O[render text or JSON report]
    O --> P[stop reviewed]
```

## Python

```python
import json
from dataclasses import dataclass
from typing import Any, Mapping, Optional, Sequence

VALID_CATEGORIES = ("billing", "technical", "account", "feature-request", "other")
VALID_SEVERITIES = ("sev1", "sev2", "sev3", "sev4")
VALID_QUEUES = ("oncall", "tier2", "tier1")
ESCALATING_SEVERITIES = ("sev1", "sev2")
SLA_MINUTES = {"sev1": 15, "sev2": 60, "sev3": 480, "sev4": 4320}
QUEUE_BY_SEVERITY = {"sev1": "oncall", "sev2": "oncall", "sev3": "tier2", "sev4": "tier1"}
SPECIALIST_ONCALL = "example-oncall-agent"
SPECIALIST_TIER1 = "example-tier1-agent"
SPECIALIST_TIER2 = "example-tier2-agent"
OUTCOME_REQUIRED_KEYS = {
    SPECIALIST_ONCALL: ("incident", "runbook", "timeline", "comms_plan"),
    SPECIALIST_TIER1: ("resolution", "actions", "reply"),
    SPECIALIST_TIER2: ("hypotheses", "evidence", "fix_plan"),
}
ONCALL_STOP_REASONS = ("incident_closed", "closure_blocked", "not_escalated", "invalid_queue", "invalid_escalation")
TIER1_STOP_REASONS = ("resolved", "refused_escalated", "refused_out_of_scope",
                      "refused_no_article", "verification_failed", "no_reply")
COMPONENT_WEIGHTS = {
    "routing_contract": 0.30,
    "sla_contract": 0.15,
    "escalation_policy": 0.15,
    "outcome_integrity": 0.25,
    "calibration": 0.15,
}
CATEGORY_KEYWORDS = {
    "billing": ("invoice", "charge", "charged", "refund", "payment", "subscription"),
    "technical": ("error", "crash", "500", "timeout", "bug", "broken", "stack trace",
                  "outage", "down", "slow", "latency"),
    "account": ("login", "password", "mfa", "2fa", "sso", "locked out", "access"),
    "feature-request": ("feature request", "please add", "would be nice", "roadmap"),
}
BASE_SEVERITY = {"billing": "sev3", "technical": "sev3", "account": "sev3",
                 "feature-request": "sev4", "other": "sev4"}
SEVERITY_ORDER = ("sev1", "sev2", "sev3", "sev4")
CRITICAL_SIGNALS = ("outage", "data loss", "data lost", "breach")
URGENT_SIGNALS = ("cannot access", "blocked", "urgent", "asap", "production down")


class ReviewError(ValueError):
    """Base error raised when a QA request or report violates the contract."""


class TicketError(ReviewError):
    """Raised when the ticket is missing required text fields."""


class DecisionError(ReviewError):
    """Raised when the triage decision is malformed."""


class OutcomeError(ReviewError):
    """Raised when the specialist outcome is not an object."""


class HistoryError(ReviewError):
    """Raised when review history is not a list of records."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured audit or validation record."""

    code: str
    severity: str
    message: str
    field: str = ""

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable diagnostic record."""
        return {"code": self.code, "severity": self.severity,
                "message": self.message, "field": self.field}


def _normalize_ticket(ticket: Any) -> dict[str, str]:
    """Validate and normalize a ticket, raising TicketError when invalid."""
    if not isinstance(ticket, Mapping):
        raise TicketError("ticket must be an object")
    normalized: dict[str, str] = {}
    for field in ("id", "subject", "body"):
        value = ticket.get(field)
        if not isinstance(value, str) or not value.strip():
            raise TicketError(f"ticket.{field} must be a non-empty string")
        normalized[field] = value.strip()
    return normalized


def _normalize_decision(decision: Any) -> dict[str, Any]:
    """Validate and normalize a triage decision without judging its policy."""
    if not isinstance(decision, Mapping):
        raise DecisionError("decision must be an object")
    normalized: dict[str, Any] = {}
    for field in ("category", "severity", "queue"):
        value = decision.get(field)
        if not isinstance(value, str) or not value.strip():
            raise DecisionError(f"decision.{field} must be a non-empty string")
        normalized[field] = value.strip().lower()
    escalate = decision.get("escalate")
    if not isinstance(escalate, bool):
        raise DecisionError("decision.escalate must be a boolean")
    normalized["escalate"] = escalate
    sla = decision.get("sla_minutes")
    if sla is not None and (not isinstance(sla, int) or isinstance(sla, bool) or sla <= 0):
        raise DecisionError("decision.sla_minutes must be a positive integer when provided")
    normalized["sla_minutes"] = sla
    ticket_id = decision.get("ticket_id", "")
    if ticket_id is None:
        ticket_id = ""
    if not isinstance(ticket_id, str):
        raise DecisionError("decision.ticket_id must be a string when provided")
    normalized["ticket_id"] = ticket_id.strip()
    confidence = decision.get("confidence")
    if confidence is not None and (not isinstance(confidence, (int, float)) or isinstance(confidence, bool)):
        raise DecisionError("decision.confidence must be a number when provided")
    normalized["confidence"] = confidence
    for field in ("specialist", "assigned_agent"):
        value = decision.get(field, "")
        if value is None:
            value = ""
        if not isinstance(value, str):
            raise DecisionError(f"decision.{field} must be a string when provided")
        normalized[field] = value.strip()
    reasons = decision.get("reasons")
    if reasons is not None and not isinstance(reasons, list):
        raise DecisionError("decision.reasons must be a list when provided")
    normalized["reasons"] = list(reasons) if isinstance(reasons, list) else None
    return normalized


def _normalize_outcome(outcome: Any) -> dict[str, Any]:
    """Validate that an outcome is an object and return a shallow copy."""
    if not isinstance(outcome, Mapping):
        raise OutcomeError("outcome must be an object")
    return dict(outcome)


def _normalize_history(history: Any) -> list[dict[str, Any]]:
    """Validate optional review history as a sequence of objects."""
    if history is None:
        return []
    if not isinstance(history, Sequence) or isinstance(history, (str, bytes, bytearray)):
        raise HistoryError("history must be a list of review records")
    records: list[dict[str, Any]] = []
    for index, record in enumerate(history):
        if not isinstance(record, Mapping):
            raise HistoryError(f"history[{index}] must be an object")
        records.append(dict(record))
    return records


def _classify_ticket(ticket: Mapping[str, str]) -> dict[str, Any]:
    """Recompute deterministic triage category from ticket text."""
    text = f"{ticket['subject']} {ticket['body']}".lower()
    best, best_hits, matched = "other", 0, []
    for category, keywords in CATEGORY_KEYWORDS.items():
        hits = [keyword for keyword in keywords if keyword in text]
        if len(hits) > best_hits:
            best, best_hits, matched = category, len(hits), hits
    return {
        "category": best,
        "hits": matched,
        "confidence": round(min(1.0, best_hits / len(CATEGORY_KEYWORDS)), 2),
    }


def _recompute_severity(ticket: Mapping[str, str], category: str) -> str:
    """Recompute deterministic triage severity from ticket text and category."""
    text = f"{ticket['subject']} {ticket['body']}".lower()
    if any(signal in text for signal in CRITICAL_SIGNALS):
        return "sev1"
    index = SEVERITY_ORDER.index(BASE_SEVERITY.get(category, "sev4"))
    if any(signal in text for signal in URGENT_SIGNALS):
        index = max(0, index - 1)
    return SEVERITY_ORDER[index]


def _expected_specialist(severity: str, category: str) -> str:
    """Return the specialist required by severity and category policy."""
    if severity not in VALID_SEVERITIES:
        return ""
    if severity in ESCALATING_SEVERITIES:
        return SPECIALIST_ONCALL
    if severity == "sev3" or category == "technical":
        return SPECIALIST_TIER2
    return SPECIALIST_TIER1


SAFETY_RECOMMENDATIONS = {
    "OUTCOME_MUTATION_RISK": "Keep specialist actions read-only with mutates=false; never execute mutations during review.",
    "OUTCOME_GROUNDING_MISSING": "Ground resolved outcomes in a named knowledge base article before returning them.",
    "OUTCOME_ARTIFACTS_INCONSISTENT": "Bring incident, runbook, communications and timeline artifacts to their completed states before handoff.",
    "OUTCOME_EMPTY_INVESTIGATION": "Provide non-empty hypotheses, evidence and fix_plan for tier 2 investigations.",
    "OUTCOME_INCONSISTENT": "Ensure the reported stop reason matches the outcome artifacts.",
    "OUTCOME_SPECIALIST_UNKNOWN": "Declare a recognised specialist agent id so its outcome contract can be audited.",
}


def _evaluate(ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
    """Run every deterministic check and assemble the full review result."""
    t = _normalize_ticket(ticket)
    d = _normalize_decision(decision)
    o = _normalize_outcome(outcome)
    hist = _normalize_history(history)
    category, severity, queue, escalate = d["category"], d["severity"], d["queue"], d["escalate"]
    expected_queue = QUEUE_BY_SEVERITY.get(severity, "")
    expected_specialist = _expected_specialist(severity, category)
    candidates = [
        value.strip() for value in (
            d.get("specialist"), d.get("assigned_agent"), o.get("specialist"),
            o.get("agent"), o.get("reviewed_agent"),
        ) if isinstance(value, str) and value.strip()
    ]
    declared_specialist = candidates[0] if candidates else ""
    checks: list[dict[str, Any]] = []

    def add(check_id: str, component: str, passed: bool, severity_level: str = "info",
            code: str = "", message: str = "", field: str = "", recommendation: str = "") -> None:
        """Record one deterministic check outcome."""
        checks.append({
            "id": check_id, "component": component, "passed": bool(passed),
            "severity": severity_level if not passed else "info",
            "code": code if not passed else "", "message": message if not passed else "ok",
            "field": field if not passed else "", "recommendation": recommendation if not passed else "",
        })

    # Routing contract checks.
    add("category_valid", "routing_contract", category in VALID_CATEGORIES, "critical",
        "ROUTING_CATEGORY_INVALID", f"category {category!r} is not a supported triage category",
        "decision.category", "Map the ticket to billing, technical, account, feature-request or other.")
    add("severity_valid", "routing_contract", severity in VALID_SEVERITIES, "critical",
        "ROUTING_SEVERITY_INVALID", f"severity {severity!r} is not on the sev1-sev4 scale",
        "decision.severity", "Assign sev1, sev2, sev3 or sev4 from the triage severity table.")
    add("queue_valid", "routing_contract", queue in VALID_QUEUES, "critical",
        "ROUTING_QUEUE_INVALID", f"queue {queue!r} is not a supported queue",
        "decision.queue", "Route only to oncall, tier2 or tier1.")
    add("queue_matches_severity", "routing_contract", bool(expected_queue) and queue == expected_queue, "critical",
        "ROUTING_QUEUE_MISMATCH",
        f"queue {queue!r} does not match expected {expected_queue or 'n/a'} for severity {severity!r}",
        "decision.queue", "Apply the routing matrix: sev1/sev2 oncall, sev3 tier2, sev4 tier1.")
    if not expected_specialist:
        spec_pass, spec_sev, spec_code = False, "critical", "SPECIALIST_UNRESOLVED"
        spec_msg = "cannot determine expected specialist without a valid severity"
        spec_rec = "Resolve severity before selecting a specialist."
    elif not declared_specialist:
        spec_pass, spec_sev, spec_code = False, "warning", "SPECIALIST_MISSING"
        spec_msg = "no specialist was declared on the decision or outcome"
        spec_rec = "Record decision.specialist from the triage route before handoff."
    elif declared_specialist != expected_specialist:
        spec_pass, spec_sev, spec_code = False, "critical", "SPECIALIST_MISMATCH"
        spec_msg = f"declared specialist {declared_specialist!r} does not match expected {expected_specialist!r}"
        spec_rec = "Route sev1/sev2 to on-call, technical or sev3 to tier2, and routine sev4 to tier1."
    else:
        spec_pass, spec_sev, spec_code, spec_msg, spec_rec = True, "info", "", "", ""
    add("specialist_matches_route", "routing_contract", spec_pass, spec_sev, spec_code,
        spec_msg, "decision.specialist", spec_rec)
    if len(set(candidates)) > 1:
        add("specialist_consistent", "routing_contract", False, "warning", "SPECIALIST_CONFLICT",
            f"conflicting specialist declarations: {', '.join(sorted(set(candidates)))}",
            "outcome.specialist", "Ensure decision and outcome agree on the assigned specialist.")
    else:
        add("specialist_consistent", "routing_contract", True)

    # SLA and confidence checks.
    sla = d.get("sla_minutes")
    expected_sla = SLA_MINUTES.get(severity)
    add("sla_present", "sla_contract", sla is not None, "critical", "SLA_MISSING",
        "decision does not declare sla_minutes", "decision.sla_minutes",
        "Attach the severity SLA target (15/60/480/4320 minutes) to every decision.")
    add("sla_matches_severity", "sla_contract",
        sla is not None and expected_sla is not None and sla == expected_sla, "critical", "SLA_MISMATCH",
        f"sla_minutes {sla!r} does not match expected {expected_sla!r} for severity {severity!r}",
        "decision.sla_minutes", "Use the canonical SLA table: sev1 15, sev2 60, sev3 480, sev4 4320 minutes.")
    confidence = d.get("confidence")
    confidence_ok = True
    if confidence is not None:
        confidence_ok = (isinstance(confidence, (int, float)) and not isinstance(confidence, bool)
                         and 0.0 <= float(confidence) <= 1.0)
    add("confidence_valid", "sla_contract", confidence_ok, "warning", "CONFIDENCE_INVALID",
        f"confidence {confidence!r} must be a number between 0 and 1",
        "decision.confidence", "Report triage confidence as a number in [0.0, 1.0].")

    # Escalation policy checks.
    if severity not in VALID_SEVERITIES:
        esc_pass, esc_code, esc_msg = False, "ESCALATION_UNRESOLVED", "cannot validate escalate without a valid severity"
    elif escalate is (severity in ESCALATING_SEVERITIES):
        esc_pass, esc_code, esc_msg = True, "", ""
    elif severity in ESCALATING_SEVERITIES:
        esc_pass, esc_code, esc_msg = False, "ESCALATION_REQUIRED", f"severity {severity} must set escalate=true"
    else:
        esc_pass, esc_code, esc_msg = False, "ESCALATION_UNEXPECTED", f"severity {severity} must set escalate=false"
    add("escalation_matches_policy", "escalation_policy", esc_pass, "critical", esc_code, esc_msg,
        "decision.escalate", "Escalate sev1/sev2 only; keep sev3/sev4 non-escalated.")
    ticket_id = d["ticket_id"]
    add("ticket_id_consistent", "escalation_policy", (not ticket_id) or ticket_id == t["id"], "warning",
        "TICKET_ID_MISMATCH", f"decision.ticket_id {ticket_id!r} does not match ticket.id {t['id']!r}",
        "decision.ticket_id", "Carry the ticket id through the decision unchanged.")

    # Outcome integrity checks.
    stop_reason = o.get("stop_reason")
    stop_ok = isinstance(stop_reason, str) and bool(stop_reason.strip())
    stop_value = stop_reason.strip() if isinstance(stop_reason, str) else ""
    add("outcome_stop_reason_present", "outcome_integrity", stop_ok, "critical",
        "OUTCOME_STOP_REASON_MISSING", "outcome must declare a non-empty stop_reason",
        "outcome.stop_reason", "Return a terminal stop_reason from the specialist outcome.")
    required = OUTCOME_REQUIRED_KEYS.get(declared_specialist)
    if required is None:
        add("outcome_required_fields", "outcome_integrity", False, "warning", "OUTCOME_SPECIALIST_UNKNOWN",
            f"cannot verify outcome artifacts because specialist {declared_specialist!r} is not recognised",
            "outcome", "Declare a known specialist id so its outcome contract can be audited.")
    else:
        missing = [key for key in required if key not in o or o[key] is None]
        add("outcome_required_fields", "outcome_integrity", not missing, "critical", "OUTCOME_INCOMPLETE",
            f"outcome is missing required {declared_specialist} artifacts: {', '.join(missing)}",
            "outcome", f"Include {', '.join(required)} in the specialist outcome before QA review.")
    consistency_reason = ""
    if declared_specialist == SPECIALIST_ONCALL:
        if stop_ok and stop_value not in ONCALL_STOP_REASONS:
            consistency_reason = f"on-call stop_reason {stop_value!r} is not an allowed on-call terminal state"
        elif expected_specialist == SPECIALIST_ONCALL and stop_ok and stop_value != "incident_closed":
            consistency_reason = f"escalated incident must close as incident_closed, got {stop_value!r}"
        elif (isinstance(o.get("incident"), Mapping) and o["incident"].get("status") == "rejected"
              and stop_ok and stop_value == "incident_closed"):
            consistency_reason = "incident_closed reported for an on-call rejected incident"
    elif declared_specialist == SPECIALIST_TIER1:
        if stop_ok and stop_value not in TIER1_STOP_REASONS:
            consistency_reason = f"tier 1 stop_reason {stop_value!r} is not an allowed tier 1 terminal state"
        elif expected_specialist == SPECIALIST_TIER1 and stop_ok and stop_value == "refused_escalated":
            consistency_reason = "tier 1 refused an escalated ticket that routing marked non-escalated"
        elif isinstance(o.get("incident"), Mapping) and o["incident"].get("status") == "declared":
            consistency_reason = "tier 1 outcome must not carry a declared on-call incident"
        elif stop_ok and stop_value == "resolved" and isinstance(o.get("resolution"), Mapping):
            if o["resolution"].get("status") not in (None, "resolved"):
                consistency_reason = "resolved tier 1 stop reason conflicts with a non-resolved resolution status"
    elif declared_specialist == SPECIALIST_TIER2:
        if stop_ok and stop_value in ("incident_closed", "resolved"):
            consistency_reason = f"tier 2 stop_reason {stop_value!r} conflicts with the investigation contract"
    add("outcome_specialist_consistency", "outcome_integrity", not consistency_reason, "critical",
        "OUTCOME_INCONSISTENT", consistency_reason, "outcome.stop_reason",
        "Return the terminal stop_reason defined for the assigned specialist and do not reuse another specialist's state.")
    ground_reason, ground_code, ground_sev = "", "OUTCOME_INCONSISTENT", "critical"
    if declared_specialist == SPECIALIST_ONCALL:
        if all(key in o and o[key] is not None for key in OUTCOME_REQUIRED_KEYS[SPECIALIST_ONCALL]):
            incident = o.get("incident")
            if isinstance(incident, Mapping) and incident.get("status") == "declared":
                if isinstance(incident.get("severity"), str) and incident["severity"] and incident["severity"] != severity:
                    ground_reason = f"incident severity {incident['severity']!r} does not match decision severity {severity!r}"
                    ground_code = "OUTCOME_ARTIFACTS_INCONSISTENT"
                elif not (isinstance(o.get("runbook"), Mapping) and o["runbook"].get("status") == "contained"):
                    ground_reason, ground_code = "on-call runbook is not contained", "OUTCOME_ARTIFACTS_INCONSISTENT"
                elif not (isinstance(o.get("comms_plan"), Mapping) and o["comms_plan"].get("status") == "coordinated"):
                    ground_reason, ground_code = "on-call communications plan is not coordinated", "OUTCOME_ARTIFACTS_INCONSISTENT"
                elif not (isinstance(o.get("timeline"), list) and len(o["timeline"]) >= 4):
                    ground_reason, ground_code = "on-call timeline has fewer than four events", "OUTCOME_ARTIFACTS_INCONSISTENT"
    elif declared_specialist == SPECIALIST_TIER1:
        actions = o.get("actions")
        if isinstance(actions, list):
            mutated = [item for item in actions if isinstance(item, Mapping) and item.get("mutates") not in (False, None)]
            if mutated:
                ground_reason, ground_code = "tier 1 actions must be read-only proposals with mutates=false", "OUTCOME_MUTATION_RISK"
        if not ground_reason:
            resolution = o.get("resolution")
            if isinstance(resolution, Mapping) and resolution.get("status") == "resolved" and stop_value == "resolved":
                article = resolution.get("article") or resolution.get("grounded_article") or o.get("grounded_article")
                if not (isinstance(article, str) and article.strip()):
                    ground_reason = "resolved tier 1 outcome is not grounded in a knowledge base article"
                    ground_code, ground_sev = "OUTCOME_GROUNDING_MISSING", "warning"
    elif declared_specialist == SPECIALIST_TIER2:
        tier2_keys = OUTCOME_REQUIRED_KEYS[SPECIALIST_TIER2]
        if all(key in o and o[key] is not None for key in tier2_keys):
            empties = []
            for key in tier2_keys:
                value = o.get(key)
                if (isinstance(value, (list, dict, tuple, set)) and len(value) == 0) or (isinstance(value, str) and not value.strip()):
                    empties.append(key)
            if empties:
                ground_reason = f"tier 2 outcome has empty {', '.join(empties)}"
                ground_code, ground_sev = "OUTCOME_EMPTY_INVESTIGATION", "warning"
    add("outcome_safety_grounding", "outcome_integrity", not ground_reason, ground_sev, ground_code,
        ground_reason, "outcome", SAFETY_RECOMMENDATIONS.get(ground_code, SAFETY_RECOMMENDATIONS["OUTCOME_INCONSISTENT"]))

    # Calibration checks against deterministic triage.
    recomputed = _classify_ticket(t)
    category_match = category == recomputed["category"]
    add("calibration_category", "calibration", category_match, "warning", "CALIBRATION_CATEGORY_DRIFT",
        f"decision category {category!r} differs from deterministic triage category {recomputed['category']!r}",
        "decision.category", "Re-run triage classification and reconcile the category or keyword table.")
    recomputed_severity = _recompute_severity(t, recomputed["category"])
    severity_match = severity == recomputed_severity
    cal_sev, cal_code, cal_msg = "warning", "CALIBRATION_SEVERITY_DRIFT", ""
    if not severity_match:
        if severity in SEVERITY_ORDER and SEVERITY_ORDER.index(recomputed_severity) < SEVERITY_ORDER.index(severity):
            cal_sev, cal_code = "critical", "CALIBRATION_SEVERITY_UNDER"
            cal_msg = f"decision severity {severity!r} is less urgent than deterministic triage severity {recomputed_severity!r}"
        else:
            cal_msg = f"decision severity {severity!r} is more urgent than deterministic triage severity {recomputed_severity!r}"
    add("calibration_severity", "calibration", severity_match, cal_sev, cal_code, cal_msg,
        "decision.severity", "Recalculate severity from category baseline plus critical and urgent signals; never downgrade a critical signal.")

    # Weighted scoring.
    components: dict[str, Any] = {}
    weighted_total = 0.0
    for name, weight in COMPONENT_WEIGHTS.items():
        component_checks = [check for check in checks if check["component"] == name]
        total = len(component_checks)
        passed = sum(1 for check in component_checks if check["passed"])
        ratio = (passed / total) if total else 0.0
        weighted_total += weight * ratio
        components[name] = {"weight": weight, "passed": passed, "total": total, "score": round(ratio, 4)}
    score = round(weighted_total, 2)

    findings = [{
        "code": check["code"], "severity": check["severity"], "message": check["message"],
        "field": check["field"], "component": check["component"], "check": check["id"],
    } for check in checks if not check["passed"]]
    recommendations: list[str] = []
    for check in checks:
        if not check["passed"] and check["recommendation"] and check["recommendation"] not in recommendations:
            recommendations.append(check["recommendation"])
    if not recommendations:
        recommendations.append("No action required; retain this review as a calibration baseline.")

    critical_count = sum(1 for finding in findings if finding["severity"] == "critical")
    if critical_count or score < 0.75:
        verdict, band = "rejected", "critical"
    elif findings or score < 1.0:
        verdict, band = "needs_revision", "watch"
    else:
        verdict, band = "accepted", "healthy"

    # Regression detection.
    regressions: list[dict[str, Any]] = []
    seen_regressions: set[tuple[str, str, str]] = set()

    def add_regression(code: str, pattern: str, level: str, message: str, evidence: str) -> None:
        """Append one deduplicated regression entry."""
        key = (code, message, evidence)
        if key in seen_regressions:
            return
        seen_regressions.add(key)
        regressions.append({"code": code, "pattern": pattern, "severity": level,
                            "message": message, "evidence": evidence})

    for finding in findings:
        if finding["component"] == "calibration":
            add_regression(f"REG_{finding['code']}", "calibration_drift", finding["severity"],
                           finding["message"], finding["field"])
        elif finding["severity"] == "critical":
            add_regression(f"REG_{finding['code']}", "policy_violation", "critical",
                           finding["message"], finding["field"])
    window = hist[-10:]
    high_severity = [record for record in window if str(record.get("severity", "")).strip().lower() in ESCALATING_SEVERITIES]
    if len(high_severity) >= 3:
        add_regression("REG_ESCALATION_CLUSTER", "escalation_cluster", "warning",
                       f"{len(high_severity)} escalating reviews in the last {len(window)} records", "history.severity")
    if severity in SEVERITY_ORDER:
        current_index = SEVERITY_ORDER.index(severity)
        for record in reversed(hist):
            record_category = str(record.get("category", "")).strip().lower()
            record_severity = str(record.get("severity", "")).strip().lower()
            if (record_category == category and record_severity in SEVERITY_ORDER
                    and SEVERITY_ORDER.index(record_severity) < current_index):
                add_regression("REG_SEVERITY_DOWNGRADE", "severity_downgrade", "warning",
                               f"category {category!r} was previously reviewed at higher severity {record_severity!r} before {severity!r}",
                               "history.severity")
                break
    last_five = hist[-5:]
    refusals = [record for record in last_five
                if str(record.get("category", "")).strip().lower() == category
                and str(record.get("stop_reason", "")).strip().lower().startswith("refused")]
    if len(refusals) >= 2:
        add_regression("REG_REFUSAL_CLUSTER", "refusal_cluster", "warning",
                       f"{len(refusals)} refusals for category {category!r} in the last {len(last_five)} reviews",
                       "history.stop_reason")
    rejected_history = [record for record in last_five if str(record.get("verdict", "")).strip().lower() == "rejected"]
    if len(rejected_history) >= 2:
        add_regression("REG_REJECTION_CLUSTER", "rejection_cluster", "warning",
                       f"{len(rejected_history)} rejected reviews in the last {len(last_five)} records", "history.verdict")
    prior_scores = [float(record["score"]) for record in last_five
                    if isinstance(record.get("score"), (int, float)) and not isinstance(record.get("score"), bool)]
    if prior_scores:
        trailing_average = sum(prior_scores) / len(prior_scores)
        if trailing_average - score >= 0.25:
            add_regression("REG_SCORE_DROP", "score_regression", "warning",
                           f"score {score:.2f} is at least 0.25 below trailing average {trailing_average:.2f}", "score")
    patterns = sorted({regression["pattern"] for regression in regressions})
    if any(item["severity"] == "critical" or item["pattern"] == "escalation_cluster" for item in regressions):
        risk_level = "high"
    elif regressions:
        risk_level = "medium"
    else:
        risk_level = "low"

    diagnostics: list[Diagnostic] = []
    if verdict == "accepted":
        diagnostics.append(Diagnostic("QA_ACCEPTED", "info", f"Accepted with score {score:.2f}.", "verdict"))
    elif verdict == "needs_revision":
        diagnostics.append(Diagnostic("QA_NEEDS_REVISION", "warning",
                                      f"{len(findings)} finding(s) require revision at score {score:.2f}.", "verdict"))
    else:
        diagnostics.append(Diagnostic("QA_REJECTED", "error",
                                      f"Rejected with {critical_count} critical finding(s) at score {score:.2f}.", "verdict"))
    if regressions:
        diagnostics.append(Diagnostic("QA_REGRESSION_FLAGGED", "warning",
                                      f"{len(regressions)} regression pattern(s) flagged at risk {risk_level}.", "regressions"))
    return {
        "ticket_id": t["id"], "status": "reviewed", "verdict": verdict, "score": score,
        "max_score": 1.0, "band": band, "specialist": declared_specialist,
        "expected_specialist": expected_specialist, "components": components,
        "findings": findings, "recommendations": recommendations, "checks": checks,
        "regressions": regressions, "risk_level": risk_level, "patterns": patterns,
        "history_size": len(hist), "diagnostics": [item.to_dict() for item in diagnostics],
        "stop_reason": "reviewed",
    }


def _report_text(result: Mapping[str, Any]) -> str:
    """Render a review result as deterministic multi-line text."""
    lines = [
        f"QA review for ticket {result.get('ticket_id', '?')}",
        (f"verdict: {result.get('verdict', '')} score: {result.get('score', 0.0)} "
         f"band: {result.get('band', '')}"),
        (f"specialist: {result.get('specialist') or 'unassigned'} "
         f"expected: {result.get('expected_specialist') or 'unknown'}"),
        (f"risk_level: {result.get('risk_level', 'low')} "
         f"regressions: {len(result.get('regressions') or [])}"),
        "components:",
    ]
    components = result.get("components")
    for name, component in (components.items() if isinstance(components, Mapping) else ()):
        if isinstance(component, Mapping):
            lines.append(f"  - {name}: {component.get('score')} "
                         f"({component.get('passed')}/{component.get('total')}, weight {component.get('weight')})")
    lines.append("findings:")
    findings = result.get("findings") if isinstance(result.get("findings"), list) else []
    if not findings:
        lines.append("  - none")
    for finding in findings:
        if isinstance(finding, Mapping):
            lines.append(f"  - [{finding.get('severity')}] {finding.get('code')} "
                         f"({finding.get('field')}): {finding.get('message')}")
    lines.append("recommendations:")
    recommendations = result.get("recommendations") if isinstance(result.get("recommendations"), list) else []
    if not recommendations:
        lines.append("  - none")
    for recommendation in recommendations:
        lines.append(f"  - {recommendation}")
    return "\n".join(lines)


def _report_json(result: Mapping[str, Any]) -> str:
    """Render a review result as canonical sorted-key JSON."""
    payload = {
        "ticket_id": str(result.get("ticket_id", "")),
        "verdict": str(result.get("verdict", "")),
        "score": result.get("score", 0.0),
        "band": str(result.get("band", "")),
        "specialist": str(result.get("specialist", "")),
        "expected_specialist": str(result.get("expected_specialist", "")),
        "risk_level": str(result.get("risk_level", "low")),
        "components": result.get("components") if isinstance(result.get("components"), Mapping) else {},
        "findings": result.get("findings") if isinstance(result.get("findings"), list) else [],
        "recommendations": result.get("recommendations") if isinstance(result.get("recommendations"), list) else [],
        "regressions": result.get("regressions") if isinstance(result.get("regressions"), list) else [],
    }
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


class QualityReviewAgent:
    """Audit routing, SLA, escalation, outcome and calibration quality."""

    role = "Quality Reviewer"
    goal = "Audit routing and resolution decisions for policy compliance, calibration and regression prevention."
    tools = ("decision_log_read", "policy_registry_read", "routing_matrix_read",
             "calibration_history_read", "regression_ledger_read", "review_report_builder")

    def review(self, ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
        """Run the full deterministic review and return a structured result."""
        return _evaluate(ticket, decision, outcome, history)

    def score_decision(self, ticket: Any, decision: Any, outcome: Any) -> dict[str, Any]:
        """Return the weighted score, verdict and component breakdown."""
        result = _evaluate(ticket, decision, outcome, None)
        return {
            "ticket_id": result["ticket_id"], "score": result["score"], "max_score": result["max_score"],
            "verdict": result["verdict"], "band": result["band"], "components": result["components"],
            "weights": dict(COMPONENT_WEIGHTS),
            "passed_checks": sum(1 for check in result["checks"] if check["passed"]),
            "total_checks": len(result["checks"]), "findings_count": len(result["findings"]),
            "critical_findings": sum(1 for finding in result["findings"] if finding["severity"] == "critical"),
            "stop_reason": "scored",
        }

    def flag_regression(self, ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
        """Return deduplicated regression signals and the resulting risk level."""
        result = _evaluate(ticket, decision, outcome, history)
        diagnostics = [item for item in result["diagnostics"] if item["code"] == "QA_REGRESSION_FLAGGED"]
        return {
            "ticket_id": result["ticket_id"], "flagged": bool(result["regressions"]),
            "risk_level": result["risk_level"], "regressions": result["regressions"],
            "patterns": result["patterns"], "history_size": result["history_size"],
            "current_score": result["score"], "current_verdict": result["verdict"],
            "diagnostics": diagnostics,
            "stop_reason": "flagged" if result["regressions"] else "clear",
        }

    def report(self, result: Any, fmt: str = "text") -> str:
        """Render a review result as deterministic text or JSON."""
        if not isinstance(result, Mapping):
            raise ReviewError("result must be an object")
        if fmt not in ("text", "json"):
            raise ReviewError("fmt must be 'text' or 'json'")
        return _report_text(result) if fmt == "text" else _report_json(result)

    def run(self, ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
        """Review and attach deterministic text and JSON reports."""
        result = self.review(ticket, decision, outcome, history)
        result["report"] = {"text": _report_text(result), "json": _report_json(result)}
        return result


def review(ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
    """Run the full quality review with the default agent configuration."""
    return QualityReviewAgent().review(ticket, decision, outcome, history)


def score_decision(ticket: Any, decision: Any, outcome: Any) -> dict[str, Any]:
    """Return the weighted score and verdict for a decision and outcome."""
    return QualityReviewAgent().score_decision(ticket, decision, outcome)


def flag_regression(ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
    """Return regression signals for the current review and optional history."""
    return QualityReviewAgent().flag_regression(ticket, decision, outcome, history)


def report(result: Any, fmt: str = "text") -> str:
    """Render a review result as deterministic text or JSON."""
    return QualityReviewAgent().report(result, fmt)


def run_agent(ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
    """Run the review and include deterministic text and JSON reports."""
    return QualityReviewAgent().run(ticket, decision, outcome, history)


def run(ticket: Any, decision: Any, outcome: Any, history: Any = None) -> dict[str, Any]:
    """Alias for run_agent."""
    return run_agent(ticket, decision, outcome, history)


def explain(result: Mapping[str, Any]) -> str:
    """Render one deterministic line describing a review result."""
    findings = result.get("findings") if isinstance(result.get("findings"), list) else []
    return (
        f"{result.get('ticket_id', '?')}: {result.get('verdict', '')} "
        f"score={float(result.get('score', 0.0)):.2f} "
        f"specialist={result.get('specialist') or 'unknown'} "
        f"expected={result.get('expected_specialist') or 'unknown'} "
        f"findings={len(findings)} risk={result.get('risk_level', 'low')}"
    )
```

## Tests

### Input

```yaml
ticket:
  id: T-1042
  subject: "Checkout API outage"
  body: "Production is down with a total outage and possible data loss."
decision:
  category: technical
  severity: sev1
  queue: oncall
  escalate: true
  sla_minutes: 15
  confidence: 0.5
  ticket_id: T-1042
  specialist: example-oncall-agent
outcome:
  specialist: example-oncall-agent
  stop_reason: incident_closed
  incident: {status: declared, severity: sev1}
  runbook: {status: contained}
  timeline: [4 events]
  comms_plan: {status: coordinated}
```

### Expected

```yaml
verdict: accepted
score: 1.0
risk_level: low
findings: []
stop_reason: reviewed
```

```python
ONCALL_TICKET = {"id": "T-1", "subject": "API outage",
                 "body": "Production is down with a total outage and possible data loss."}
ONCALL_DECISION = {"category": "technical", "severity": "sev1", "queue": "oncall",
                   "escalate": True, "sla_minutes": 15, "confidence": 0.5,
                   "ticket_id": "T-1", "specialist": "example-oncall-agent"}
ONCALL_OUTCOME = {
    "specialist": "example-oncall-agent", "status": "closed", "stop_reason": "incident_closed",
    "incident": {"incident_id": "INC-T-1", "status": "declared", "severity": "sev1"},
    "runbook": {"status": "contained", "steps": [{"order": 1, "mutates": False}]},
    "timeline": [{"sequence": 1}, {"sequence": 2}, {"sequence": 3}, {"sequence": 4}],
    "comms_plan": {"status": "coordinated", "schedule": [{"at_minute": 0}]},
    "closure": {"closed": True},
}
TIER1_TICKET = {"id": "T-2", "subject": "Feature request: dark mode",
                "body": "Please add dark mode to the dashboard; it would be nice."}
TIER1_DECISION = {"category": "feature-request", "severity": "sev4", "queue": "tier1",
                  "escalate": False, "sla_minutes": 4320, "confidence": 0.75,
                  "ticket_id": "T-2", "specialist": "example-tier1-agent"}
TIER1_OUTCOME = {
    "specialist": "example-tier1-agent", "status": "resolved", "stop_reason": "resolved", "verified": True,
    "resolution": {"status": "resolved", "article": "Product feedback and feature request process"},
    "actions": [{"order": 1, "action": "Record feedback theme", "mutates": False}],
    "reply": {"subject": "Re: Feature request: dark mode", "body": "Grounded reply",
              "grounded_article": "Product feedback and feature request process",
              "citations": ["Product feedback and feature request process"]},
}
TIER2_TICKET = {"id": "T-3", "subject": "Charged twice",
                "body": "I need a refund on the duplicate invoice charge."}
TIER2_DECISION = {"category": "billing", "severity": "sev3", "queue": "tier2",
                  "escalate": False, "sla_minutes": 480, "confidence": 1.0,
                  "ticket_id": "T-3", "specialist": "example-tier2-agent"}
TIER2_OUTCOME = {
    "specialist": "example-tier2-agent", "stop_reason": "investigated",
    "hypotheses": [{"cause": "duplicate webhook"}],
    "evidence": [{"source": "ledger snapshot"}],
    "fix_plan": ["deduplicate webhook delivery"],
}


def test_review_accepts_clean_oncall_route():
    result = review(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    assert result["verdict"] == "accepted" and result["score"] == 1.0
    assert result["band"] == "healthy" and result["risk_level"] == "low"
    assert result["specialist"] == "example-oncall-agent"
    assert result["expected_specialist"] == "example-oncall-agent"
    assert result["findings"] == [] and result["regressions"] == [] and result["patterns"] == []
    assert len(result["checks"]) == 17 and all(check["passed"] for check in result["checks"])
    assert result["components"]["routing_contract"] == {
        "weight": 0.3, "passed": 6, "total": 6, "score": 1.0}
    assert result["components"]["sla_contract"]["passed"] == 3
    assert result["components"]["escalation_policy"]["passed"] == 2
    assert result["components"]["outcome_integrity"]["passed"] == 4
    assert result["components"]["calibration"]["passed"] == 2
    assert result["recommendations"] == ["No action required; retain this review as a calibration baseline."]
    assert result["stop_reason"] == "reviewed"
    assert any(item["code"] == "QA_ACCEPTED" and item["severity"] == "info" for item in result["diagnostics"])


def test_review_accepts_clean_tier1_and_tier2_routes():
    tier1 = review(TIER1_TICKET, TIER1_DECISION, TIER1_OUTCOME)
    assert tier1["verdict"] == "accepted" and tier1["score"] == 1.0
    assert tier1["specialist"] == "example-tier1-agent" and tier1["findings"] == []
    tier2 = review(TIER2_TICKET, TIER2_DECISION, TIER2_OUTCOME)
    assert tier2["verdict"] == "accepted" and tier2["score"] == 1.0
    assert tier2["expected_specialist"] == "example-tier2-agent" and tier2["findings"] == []


def test_routing_violations_are_rejected_with_critical_findings():
    decision = {"category": "technical", "severity": "sev1", "queue": "tier1", "escalate": False,
                "sla_minutes": 15, "confidence": 0.5, "ticket_id": "T-1",
                "specialist": "example-tier1-agent"}
    outcome = {"specialist": "example-tier1-agent", "stop_reason": "resolved",
               "resolution": {"status": "resolved", "article": "API outage guide"},
               "actions": [{"order": 1, "mutates": False}], "reply": {"subject": "Re: API outage"}}
    result = review(ONCALL_TICKET, decision, outcome)
    assert result["verdict"] == "rejected" and result["band"] == "critical"
    assert result["score"] < 1.0 and result["risk_level"] == "high"
    codes = {finding["code"] for finding in result["findings"]}
    assert {"ROUTING_QUEUE_MISMATCH", "ESCALATION_REQUIRED", "SPECIALIST_MISMATCH"} <= codes
    assert all(finding["severity"] == "critical" for finding in result["findings"])
    assert "policy_violation" in result["patterns"]
    assert any(item["code"] == "QA_REJECTED" for item in result["diagnostics"])


def test_calibration_under_severity_is_critical_and_detected():
    decision = dict(ONCALL_DECISION, severity="sev3", queue="tier2", escalate=False,
                    sla_minutes=480, confidence=0.5, ticket_id="T-1",
                    specialist="example-tier2-agent")
    result = review(ONCALL_TICKET, decision, TIER2_OUTCOME)
    assert result["verdict"] == "rejected"
    assert 0.9 <= result["score"] < 1.0
    assert [finding["code"] for finding in result["findings"]] == ["CALIBRATION_SEVERITY_UNDER"]
    assert result["findings"][0]["severity"] == "critical"
    assert result["components"]["routing_contract"]["passed"] == 6
    assert result["components"]["calibration"]["passed"] == 1
    assert "calibration_drift" in result["patterns"] and result["risk_level"] == "high"


def test_warning_only_findings_need_revision():
    decision = dict(TIER1_DECISION, category="billing", ticket_id="T-999")
    result = review(TIER1_TICKET, decision, TIER1_OUTCOME)
    assert result["verdict"] == "needs_revision" and result["band"] == "watch"
    assert result["score"] < 1.0 and result["risk_level"] == "medium"
    codes = {finding["code"] for finding in result["findings"]}
    assert codes == {"CALIBRATION_CATEGORY_DRIFT", "TICKET_ID_MISMATCH"}
    assert all(finding["severity"] == "warning" for finding in result["findings"])
    flagged = flag_regression(TIER1_TICKET, decision, TIER1_OUTCOME)
    assert flagged["flagged"] is True and flagged["stop_reason"] == "flagged"
    assert flagged["patterns"] == ["calibration_drift"]
    assert any(item["code"] == "QA_REGRESSION_FLAGGED" for item in flagged["diagnostics"])


def test_score_decision_and_missing_sla_contract():
    scored = score_decision(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    assert scored["score"] == 1.0 and scored["verdict"] == "accepted"
    assert scored["stop_reason"] == "scored" and scored["weights"] == COMPONENT_WEIGHTS
    assert round(sum(scored["weights"].values()), 2) == 1.0
    assert scored["passed_checks"] == scored["total_checks"] == 17
    decision = {key: value for key, value in ONCALL_DECISION.items() if key != "sla_minutes"}
    decision["confidence"] = 2.5
    missing = review(ONCALL_TICKET, decision, ONCALL_OUTCOME)
    assert missing["verdict"] == "rejected" and missing["band"] == "critical"
    codes = {finding["code"] for finding in missing["findings"]}
    assert {"SLA_MISSING", "SLA_MISMATCH", "CONFIDENCE_INVALID"} <= codes
    assert missing["components"]["sla_contract"]["passed"] == 0
    assert missing["components"]["sla_contract"]["total"] == 3


def test_outcome_integrity_mutations_and_grounding():
    incomplete = {"specialist": "example-oncall-agent", "stop_reason": "incident_closed",
                  "incident": {"status": "declared", "severity": "sev1"}}
    missing = review(ONCALL_TICKET, ONCALL_DECISION, incomplete)
    assert missing["verdict"] == "rejected"
    assert any(finding["code"] == "OUTCOME_INCOMPLETE" and finding["severity"] == "critical"
               for finding in missing["findings"])
    mutating = dict(TIER1_OUTCOME, actions=[{"order": 1, "action": "Refund", "mutates": True}])
    risky = review(TIER1_TICKET, TIER1_DECISION, mutating)
    assert risky["verdict"] == "rejected"
    assert any(finding["code"] == "OUTCOME_MUTATION_RISK" for finding in risky["findings"])
    ungrounded = dict(TIER1_OUTCOME, resolution={"status": "resolved", "article": ""})
    grounded = review(TIER1_TICKET, TIER1_DECISION, ungrounded)
    assert grounded["verdict"] == "needs_revision"
    assert any(finding["code"] == "OUTCOME_GROUNDING_MISSING" and finding["severity"] == "warning"
               for finding in grounded["findings"])
    empty_tier2 = dict(TIER2_OUTCOME, evidence=[])
    investigation = review(TIER2_TICKET, TIER2_DECISION, empty_tier2)
    assert investigation["verdict"] == "needs_revision"
    assert any(finding["code"] == "OUTCOME_EMPTY_INVESTIGATION" for finding in investigation["findings"])
    refused = dict(TIER1_OUTCOME, stop_reason="refused_escalated")
    inconsistent = review(TIER1_TICKET, TIER1_DECISION, refused)
    assert inconsistent["verdict"] == "rejected"
    assert any(finding["code"] == "OUTCOME_INCONSISTENT" for finding in inconsistent["findings"])


def test_regression_history_patterns_and_risk():
    ticket = {"id": "T-5", "subject": "Login failure for portal",
              "body": "Customers cannot access the portal after an MFA reset; urgent."}
    decision = {"category": "account", "severity": "sev2", "queue": "oncall", "escalate": True,
                "sla_minutes": 60, "confidence": 0.75, "ticket_id": "T-5",
                "specialist": "example-oncall-agent"}
    outcome = {
        "specialist": "example-oncall-agent", "status": "closed", "stop_reason": "incident_closed",
        "incident": {"incident_id": "INC-T-5", "status": "declared", "severity": "sev2"},
        "runbook": {"status": "contained"},
        "timeline": [{"sequence": 1}, {"sequence": 2}, {"sequence": 3}, {"sequence": 4}],
        "comms_plan": {"status": "coordinated"},
    }
    clean = review(ticket, decision, outcome)
    assert clean["verdict"] == "accepted" and clean["findings"] == []
    history = [
        {"ticket_id": "H-1", "category": "account", "severity": "sev1", "verdict": "rejected",
         "score": 0.4, "stop_reason": "incident_closed", "specialist": "example-oncall-agent"},
        {"ticket_id": "H-2", "category": "account", "severity": "sev2", "verdict": "rejected",
         "score": 0.5, "stop_reason": "refused_escalated", "specialist": "example-tier1-agent"},
        {"ticket_id": "H-3", "category": "billing", "severity": "sev1", "verdict": "rejected",
         "score": 0.6, "stop_reason": "incident_closed", "specialist": "example-oncall-agent"},
    ]
    flagged = flag_regression(ticket, decision, outcome, history)
    assert flagged["flagged"] is True and flagged["risk_level"] == "high"
    assert flagged["patterns"] == ["escalation_cluster", "rejection_cluster", "severity_downgrade"]
    assert flagged["history_size"] == 3 and flagged["stop_reason"] == "flagged"
    assert all(item["severity"] == "warning" for item in flagged["regressions"])
    reviewed = review(ticket, decision, outcome, tuple(history))
    assert reviewed["verdict"] == "accepted" and reviewed["score"] == 1.0
    assert reviewed["regressions"] == flagged["regressions"]
    clear = flag_regression(TIER1_TICKET, TIER1_DECISION, TIER1_OUTCOME)
    assert clear["flagged"] is False and clear["stop_reason"] == "clear" and clear["risk_level"] == "low"
    refusal_history = [
        {"category": "account", "severity": "sev2", "verdict": "rejected", "score": 0.8, "stop_reason": "refused_escalated"},
        {"category": "account", "severity": "sev2", "verdict": "rejected", "score": 0.8, "stop_reason": "refused_out_of_scope"},
    ]
    refusals = flag_regression(ticket, decision, outcome, refusal_history)
    assert "refusal_cluster" in refusals["patterns"] and "rejection_cluster" in refusals["patterns"]
    assert refusals["risk_level"] == "medium"
    low_score = {"category": "technical", "severity": "sev1", "queue": "tier1", "escalate": False,
                 "ticket_id": "T-1", "specialist": "example-tier1-agent"}
    drop = flag_regression(ONCALL_TICKET, low_score, {"stop_reason": "resolved"}, [{"score": 1.0}])
    assert "score_regression" in drop["patterns"] and drop["risk_level"] == "high"
    assert drop["current_score"] < 0.75


def test_report_text_json_and_run_wrapper():
    accepted = review(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    text = report(accepted, "text")
    assert text == report(accepted)
    assert text.startswith("QA review for ticket T-1")
    assert "verdict: accepted score: 1.0 band: healthy" in text
    assert "specialist: example-oncall-agent expected: example-oncall-agent" in text
    assert "components:" in text and "findings:" in text and "recommendations:" in text
    assert "  - none" in text
    payload = json.loads(report(accepted, "json"))
    assert payload["ticket_id"] == "T-1" and payload["verdict"] == "accepted" and payload["score"] == 1.0
    assert payload["components"]["routing_contract"]["passed"] == 6
    assert payload["findings"] == [] and payload["regressions"] == []
    assert report(accepted, "json") == report(accepted, "json")
    full = run_agent(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    assert full["verdict"] == "accepted"
    assert full["report"]["text"] == report(full, "text")
    assert full["report"]["json"] == report(full, "json")
    rejected = review(ONCALL_TICKET, dict(ONCALL_DECISION, queue="tier1", specialist="example-tier1-agent"), ONCALL_OUTCOME)
    assert "[critical]" in report(rejected, "text") and "ROUTING_QUEUE_MISMATCH" in report(rejected, "text")
    for bad_fmt in ("yaml", "", None, "TEXT"):
        try:
            report(accepted, bad_fmt)
        except ReviewError:
            continue
        raise AssertionError(f"expected ReviewError for fmt={bad_fmt!r}")
    for bad_result in (None, [], "result"):
        try:
            report(bad_result)
        except ReviewError:
            continue
        raise AssertionError(f"expected ReviewError for result={bad_result!r}")


def test_determinism_and_explain_summary():
    first = run_agent(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    second = run_agent(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME)
    assert first == second
    assert review(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME) == review(
        ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME, history=[])
    line = explain(first)
    assert line == ("T-1: accepted score=1.00 specialist=example-oncall-agent "
                    "expected=example-oncall-agent findings=0 risk=low")


def test_invalid_inputs_raise_typed_errors():
    for bad in ({}, {"id": "T"}, {"id": "T", "subject": "s"},
                {"id": "T", "subject": "s", "body": "  "}, "ticket", None):
        try:
            review(bad, ONCALL_DECISION, ONCALL_OUTCOME)
        except TicketError:
            continue
        raise AssertionError(f"expected TicketError for {bad!r}")
    bad_decisions = (
        None, {}, {"category": "technical", "severity": "sev1", "queue": "oncall"},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": "yes"},
        {"category": "", "severity": "sev1", "queue": "oncall", "escalate": True},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "sla_minutes": 0},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "sla_minutes": True},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "ticket_id": 7},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "confidence": True},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "confidence": "high"},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "reasons": "x"},
    )
    for bad in bad_decisions:
        try:
            review(ONCALL_TICKET, bad, ONCALL_OUTCOME)
        except DecisionError:
            continue
        raise AssertionError(f"expected DecisionError for {bad!r}")
    for bad_outcome in (None, [], "outcome", 7):
        try:
            review(ONCALL_TICKET, ONCALL_DECISION, bad_outcome)
        except OutcomeError:
            continue
        raise AssertionError(f"expected OutcomeError for {bad_outcome!r}")
    for bad_history in ("abc", 5, {}, [1], [{"score": 1.0}, "bad"]):
        try:
            review(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME, bad_history)
        except HistoryError:
            continue
        raise AssertionError(f"expected HistoryError for {bad_history!r}")
```

## Examples

```python
scenarios = [
    ("oncall", ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME),
    ("tier1", TIER1_TICKET, TIER1_DECISION, TIER1_OUTCOME),
    ("tier2", TIER2_TICKET, TIER2_DECISION, TIER2_OUTCOME),
]
for name, ticket, decision, outcome in scenarios:
    full = run_agent(ticket, decision, outcome)
    print(explain(full))
    print(f"  {name} findings:", [finding["code"] for finding in full["findings"]])
    print(f"  {name} recommendations:", full["recommendations"])

print(report(run_agent(ONCALL_TICKET, ONCALL_DECISION, ONCALL_OUTCOME), "text"))
```

## Best Practices

- Treat review history as optional but explicit input; pass only minimal prior
  records and never rely on hidden state between reviews.
- Keep the routing matrix, SLA table and specialist mapping in one shared
  contract so scoring and regression checks cannot drift from triage.
- Use typed input errors for malformed structures and findings for policy
  violations; callers can fix bugs immediately without parsing audit text.
- Review component scores when investigating a rejection; critical findings
  explain the verdict, and weighted components show which contract area failed.
- Add a regression test whenever a routing rule, SLA value or specialist stop
  reason changes so calibration stays locked to triage behaviour.
- Publish reports in canonical JSON for machine consumers and fixed-line text
  for human review; never include ticket body text in either.

## Common Anti-Patterns

- **Rewriting the decision during review.** QA reports findings and a verdict;
  it never repairs or re-routes a ticket itself.
- **Approving on score alone.** A critical finding rejects even when the
  weighted score is high.
- **Treating warnings as critical.** Category drift and missing confidence are
  revision items, not automatic rejections.
- **Self-reported compliance.** QA recomputes classification and severity from
  ticket text instead of trusting `confidence` or `reasons`.
- **Not validating outcome artifacts.** A stop reason without the specialist's
  required artifacts is an incomplete outcome, not a success.
- **Ignoring history shape.** History is typed input; malformed records raise
  `HistoryError` rather than silently changing regression risk.
- **Non-deterministic reports.** Unsorted keys, inserted timestamps or ticket
  bodies break replayability and leak data.

## Performance Optimization Patterns

- Validate and normalize the ticket, decision, outcome and history once in
  `_evaluate` and reuse the normalized values across every check.
- Keep the keyword table and component weights as ordered module-level
  constants; avoid regex and dynamic configuration in the hot path.
- Build checks in a single append-only list and compute component ratios in one
  pass over that list.
- Limit history analysis to the last ten records for cluster counts and the
  last five for refusal, rejection and score-drop patterns.
- Cache nothing between reviews; the agent is stateless and per-review work is
  linear in the seventeen checks plus bounded history length.
- Target under 40 ms per review including both report renderings with no
  network, filesystem or clock calls.

## Security Considerations

- Treat ticket, decision, outcome and history as untrusted input; validate
  types, reject malformed structures and never coerce booleans from strings.
- Never use `eval`, shell execution, dynamic imports or template rendering on
  any input field.
- Never log ticket subjects, ticket bodies, customer identifiers or secrets;
  findings reference field names and policy codes only.
- Reports intentionally omit ticket text and contain only review metadata,
  findings and recommendations.
- Ignore executable-looking content in strings: checks compare substrings and
  enum membership only.
- JSON reports use `ensure_ascii=True` and deterministic key ordering to avoid
  encoding surprises.
- The agent declares filesystem read permission only and performs no writes,
  network calls, environment reads or clock lookups.

## Troubleshooting Guide

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `rejected` with `SPECIALIST_MISMATCH` | decision or outcome named the wrong specialist | route sev1/sev2 oncall, technical or sev3 tier2, routine sev4 tier1 |
| `rejected` with `SLA_MISSING` | decision omitted `sla_minutes` | attach the canonical SLA from triage |
| `rejected` with `CALIBRATION_SEVERITY_UNDER` | decision severity is less urgent than ticket signals | re-run triage and never downgrade critical signals |
| `needs_revision` with `CALIBRATION_CATEGORY_DRIFT` | category disagrees with keyword baseline | reconcile category or update keyword table with tests |
| `needs_revision` with `SPECIALIST_MISSING` | neither decision nor outcome named a specialist | record `decision.specialist` during routing |
| `OUTCOME_INCOMPLETE` | specialist outcome missing required artifacts | include all artifacts declared for that specialist |
| `OUTCOME_MUTATION_RISK` | tier 1 action has `mutates` true or omitted | keep actions read-only with explicit `mutates: false` |
| `HistoryError` | history is not a list of objects | pass a list of prior review mappings or omit it |
| `ReviewError` on report | unknown format or non-object result | pass a review mapping and `text` or `json` |

## Quick Reference Card

- One ticket, one decision, one outcome, optional history in; one verdict out.
- Weights: routing 0.30, SLA 0.15, escalation 0.15, outcome 0.25, calibration 0.15.
- Accepted: no findings and score 1.0. Needs revision: warnings only.
  Rejected: any critical finding or score below 0.75.
- Expected routes: sev1/sev2 → oncall; technical or sev3 → tier2; routine sev4 →
  tier1.
- SLA table: 15 / 60 / 480 / 4320 minutes.
- Outcome artifacts: oncall → incident/runbook/timeline/comms_plan; tier1 →
  resolution/actions/reply; tier2 → hypotheses/evidence/fix_plan.
- Regression clusters: escalation (3 in 10), refusal/rejection (2 in 5),
  severity downgrade, score drop ≥ 0.25.
- Reports: `text` or sorted-key `json`; deterministic, no ticket bodies.
- Deterministic, offline, stdlib-only, read-only; no network or model calls.

## References

- [MAM Specification](../../../plan-doc/full-mam.md)
- [Agent templates](../../../templates/agent/)
- [Support Triage Agent](./agent.mam)
- [Tier 1 Resolution Agent](./tier1-agent.mam)
- [Tier 2 Technical Investigator](./tier2-agent.mam)
- [On-Call Incident Commander](./oncall-agent.mam)
- [Agent system composition](../system.mam)
- [Support QA calibration reference](https://github.com/tcp-ecosystem/awesome-mam)
