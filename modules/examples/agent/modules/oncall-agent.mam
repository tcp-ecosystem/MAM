---
# MAM Metadata
id: example-oncall-agent
name: On-Call Incident Commander
version: 2.0.0
type: agent
role: Incident Commander
goal: Coordinate sev1 and sev2 incidents from declaration through containment, communication, timeline and verified closure.
tools:
  - incident_registry_read
  - paging_directory
  - runbook_library
  - status_page_draft
  - timeline_recorder
  - war_room_scheduler

author: MAM Team

description: >
  A deterministic on-call incident commander that consumes an inbound ticket
  and triage decision, declares sev1 and sev2 incidents, builds containment
  runbooks, coordinates roles and communications, records a timeline and
  verifies closure criteria before handing off to quality review.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - agent
  - support
  - oncall

dependencies:
  - name: example-agent
    version: ">=2.0.0"

capabilities:
  - declare_incident
  - contain
  - coordinate
  - close_incident

permissions:
  filesystem:
    - read
---

# On-Call Incident Commander

## Purpose

The On-Call Incident Commander is the escalation specialist in the support agent
composition. It receives one inbound ticket together with the triage decision
that escalated it, confirms that the decision really is a sev1 or sev2 incident
on the oncall queue, and then runs a bounded, deterministic incident lifecycle:
declaration, containment runbook, coordination and communications plan, recorded
timeline, closure verification and a structured handoff to the Quality Review
Agent.

The agent never sends pages itself, never writes a status page, never modifies
customer state and never contacts a customer. Its outputs are reviewable plans,
timeline records and criteria evidence. Refusals are explicit: a sev3/sev4
decision is not an incident and is rejected with `not_escalated`; an escalating
severity on the wrong queue or without escalation is rejected with a specific
stop reason instead of being quietly promoted.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| ticket | object | Yes | Ticket with non-empty `id`, `subject` and `body` strings |
| decision | object | Yes | Triage decision with `category`, `severity`, `queue`, `escalate` and optional `sla_minutes`, `ticket_id`, `specialist` |
| max_steps | number | No | Optional runbook cap between 3 and 9; defaults to 9 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ticket_id | string | Normalized ticket identifier |
| status | string | `closed`, `blocked` or `rejected` |
| incident | object | Declared or rejected incident with roles, severity, queue, SLA and closure criteria |
| runbook | object | Ordered, bounded, read-only containment steps with owners and exit criteria |
| timeline | list | Deterministically sequenced declaration, containment, communication and closure events |
| comms_plan | object | Roles, channels, stakeholders, update schedule and escalation path |
| closure | object | Closure criteria results, verification summary and QA handoff |
| qa_handoff | object | Structured handoff payload for `example-qa-agent` |
| diagnostics | list | Stable structured audit and validation records |
| stop_reason | string | `incident_closed`, `closure_blocked`, `not_escalated`, `invalid_queue`, `invalid_escalation` or `incident_not_declared` |

## Agent Identity

The On-Call Incident Commander owns incident declaration, containment planning,
coordination and closure verification for escalating support tickets. It treats
the triage decision as a read-only routing contract: severity, queue and the
escalation flag are checked, never rewritten. Its sole authority is to turn a
valid sev1/sev2 escalation into a bounded incident record with clear owners,
timeline checkpoints and evidence that closure criteria were met.

The agent is deterministic and offline. It uses no wall clock, no network calls,
no model sampling and no filesystem writes. Relative `at_minute` offsets keep
the timeline reproducible across runs and environments.

## Role Description

This agent is the incident authority between triage and post-incident review. It
collaborates with the Support Triage Agent, which supplies the ticket and
decision; the Tier 1 Resolution Agent, which owns routine tickets; the Tier 2
Technical Investigator, which owns non-escalated investigations; and the Quality
Review Agent, which audits the completed incident record. It does not resolve
customer tickets, authorise refunds, change infrastructure or publish status
updates — it declares, plans, coordinates, records and verifies.

## Profile

| Attribute | Value |
|-----------|-------|
| Agent ID | `example-oncall-agent` |
| Category | `support` |
| Specialization | Sev1/sev2 incident command and closure verification |
| Primary tools | `incident_registry_read`, `paging_directory`, `runbook_library`, `status_page_draft`, `timeline_recorder`, `war_room_scheduler` |
| Memory | none (stateless per incident) |
| Handoff sources | Support Triage Agent |
| Handoff targets | Quality Review Agent |
| Termination | One verified closure, blocked closure or explicit rejection per decision |
| Latency budget | Under 50 ms, no network calls |
| Failure mode | Reject non-incidents or mismatched escalations; never invent an incident or a containment action |

## Capabilities

### declare_incident

Validate the ticket and decision, enforce the sev1/sev2, oncall-queue and
escalation contract, and return a declared incident with response roles,
closure criteria, initial timeline events and diagnostics. Ineligible decisions
return a rejected incident with a specific stop reason.

### contain

Select the severity, category and signal-driven containment runbook, cap it at
`max_steps` while preserving the closing steps, and return ordered read-only
steps with owners, tools and exit criteria plus containment timeline events.

### coordinate

Build the communications plan for a declared incident: response roles, channels,
stakeholder audiences, severity cadence, status update schedule and escalation
path, plus coordination timeline events.

### close_incident

Check the incident, runbook, communications plan and timeline against every
closure criterion, produce verification evidence, append closure timeline
events and emit a structured QA handoff. Missing or inconsistent artifacts
block closure with `closure_blocked` instead of reporting success.

## Core Competencies

### 1. Incident eligibility validation

Only `sev1` and `sev2` decisions with queue `oncall` and `escalate: true` may
declare an incident. Any other combination is rejected in a fixed order:
severity first (`not_escalated`), then queue (`invalid_queue`), then escalation
flag (`invalid_escalation`). A rejected decision never produces a timeline,
runbook or communications plan.

### 2. Severity and queue integrity

The canonical SLA target is 15 minutes for `sev1` and 60 minutes for `sev2`.
The canonical communications cadence is every 15 minutes for `sev1` and every
30 minutes for `sev2`. Decision overrides are noted in diagnostics but never
replace the canonical targets.

### 3. Context-driven containment runbook

Every runbook starts with severity confirmation and role assignment, adds one
severity-specific containment step, then adds signal and category steps such as
evidence preservation, data protection, billing pause, authentication
protection or recent-change review. Three closing steps always finish the plan:
initial status update, next update checkpoint and containment checkpoint.

### 4. Bounded action planning

The default cap is nine steps, configurable between three and nine. When a
runbook exceeds the cap, the first `max_steps - 3` steps and the final three
closing steps are preserved so the outcome remains executable and verifiable.
Every step is a proposal with `mutates: false` and a declared read-only tool.

### 5. Coordination planning

The communications plan names six response roles, three channels, three
stakeholder audiences and a deterministic schedule starting at minute zero.
Escalation paths differ for `sev1` (Engineering Leadership) and `sev2` (Support
Manager) so coordination matches the declared severity.

### 6. Timeline recording

All timeline events use relative `elapsed` minutes with no wall clock reads.
Declaration occupies minutes 0–3, containment minutes 5 onward, coordination
minutes 20–23 and closure minutes 45–60. The merged timeline is sorted by minute
and stable original order, then numbered sequentially from one.

### 7. Closure criteria verification

Closure is verified against five explicit criteria: declared incident, valid
contained runbook, complete communications plan, complete pre-closure timeline
and a ready QA handoff. Any unmet criterion blocks closure, reports the failure
list and sets the handoff payload's `closed` flag to false.

### 8. QA handoff packaging

A closed or blocked incident produces a structured handoff addressed to
`example-qa-agent` with the incident id, ticket id, specialist id, artifact
names, closure state and one-line summary. The handoff carries no secrets, no
customer bodies and no prose outside the deterministic contract.

### 9. Diagnostics and explainability

Every outcome carries stable diagnostic codes with severity, field and message.
`reasons` on the incident and evidence strings on closure criteria explain each
decision without exposing ticket bodies or subject lines in logs.

### 10. Determinism and least privilege

Identical ticket, decision and configuration always produce identical outputs.
The agent declares filesystem read permission only, performs no writes, no
network calls, no environment reads and no subprocess execution.

## Response Format Template

```json
{
  "ticket_id": "T-1042",
  "status": "closed",
  "incident": {
    "incident_id": "INC-T-1042",
    "status": "declared",
    "severity": "sev1",
    "queue": "oncall",
    "escalate": true,
    "sla_minutes": 15,
    "declared_by": "example-oncall-agent",
    "commander": "Incident Commander",
    "roles": [
      {"role": "Incident Commander", "responsibility": "Owns declaration, containment decisions, closure verification and QA handoff", "owner": "on-call incident commander"}
    ],
    "closure_criteria": [
      {"criterion": "incident_declared", "description": "Incident has a declared id, sev1/sev2 severity and oncall queue"}
    ],
    "reasons": [
      "severity sev1 requires on-call incident declaration",
      "queue oncall and escalate=true satisfy escalation contract",
      "communications cadence is every 15 minutes"
    ]
  },
  "runbook": {
    "status": "contained",
    "runbook_id": "RB-INC-T-1042",
    "severity": "sev1",
    "steps": [
      {
        "order": 1,
        "step_id": "confirm_severity",
        "action": "Confirm incident severity",
        "detail": "Re-check the triage severity and oncall queue against the incident registry snapshot.",
        "tool": "incident_registry_read",
        "owner": "Incident Commander",
        "exit_criterion": "severity, queue and escalation flag are confirmed and recorded",
        "status": "proposed",
        "mutates": false
      }
    ],
    "verification": {
      "step_count": 6,
      "bounded": true,
      "all_read_only": true,
      "tools_allowed": true,
      "exit_criteria_complete": true
    }
  },
  "comms_plan": {
    "status": "coordinated",
    "cadence_minutes": 15,
    "roles": [{"role": "Communications Lead", "owner": "support communications"}],
    "channels": [{"channel": "status_page", "purpose": "Customer-facing status updates and resolution notice"}],
    "stakeholders": [{"audience": "customers", "channel": "status_page", "cadence_minutes": 15}],
    "schedule": [
      {"at_minute": 0, "audience": "customers_and_support", "channel": "status_page", "message_type": "initial_status", "owner": "Communications Lead"}
    ],
    "escalation_path": [
      "Incident Commander -> Engineering Leadership",
      "Operations Lead -> Service Owner",
      "QA Liaison -> example-qa-agent"
    ]
  },
  "timeline": [
    {"sequence": 1, "phase": "declare", "at_minute": 0, "event": "Incident INC-T-1042 declared as sev1 for ticket T-1042", "owner": "Incident Commander"}
  ],
  "closure": {
    "status": "closed",
    "closed": true,
    "verification": {"passed": 5, "total": 5, "failures": [], "verified": true, "score": 1.0},
    "qa_handoff": {
      "target": "example-qa-agent",
      "required": true,
      "incident_id": "INC-T-1042",
      "ticket_id": "T-1042",
      "specialist": "example-oncall-agent",
      "artifacts": ["incident", "runbook", "timeline", "comms_plan", "closure"],
      "closed": true
    }
  },
  "diagnostics": [
    {"code": "ONCALL_CLOSED", "severity": "info", "message": "Incident closed with 5/5 closure criteria verified.", "field": "closure"}
  ],
  "stop_reason": "incident_closed"
}
```

Every declared, blocked and rejected outcome must be renderable in this shape;
a rejected outcome carries empty runbook steps, schedule and timeline events and
a rejection stop reason rather than fabricated artifacts.

## Decision-Making Framework

### Eligibility gate

| Decision shape | Outcome | Stop reason |
|----------------|---------|-------------|
| `severity` is `sev3` or `sev4` | Rejected incident, empty artifacts | `not_escalated` |
| `severity` is `sev1`/`sev2`, queue is not `oncall` | Rejected incident, empty artifacts | `invalid_queue` |
| `severity` is `sev1`/`sev2`, `escalate` is `false` | Rejected incident, empty artifacts | `invalid_escalation` |
| `sev1`/`sev2`, queue `oncall`, `escalate: true` | Declared incident, lifecycle runs | `incident_closed` or `closure_blocked` |

### Severity matrix

| Severity | SLA | Cadence | Queue | Escalate | Escalation path |
|----------|-----|---------|-------|----------|-----------------|
| `sev1` | 15 min | 15 min | `oncall` | true | Incident Commander → Engineering Leadership |
| `sev2` | 60 min | 30 min | `oncall` | true | Incident Commander → Support Manager |

### Runbook selection matrix

| Condition | Step added |
|-----------|------------|
| Always | Confirm severity, assign roles |
| `sev1` | Contain blast radius |
| `sev2` | Stabilize degraded path |
| `sev1`, `technical` category, or critical signal | Preserve evidence and freeze changes |
| Data loss, data lost, breach, leak or corrupt signal | Restrict access and protect data |
| `billing` category | Pause billing mutations |
| `account` category | Protect authentication path |
| Other non-billing, non-account categories | Review recent changes |
| Always | Draft initial status update, schedule next update, record containment checkpoint |

### Closure criteria matrix

| Criterion | Met when |
|-----------|----------|
| `incident_declared` | Incident status is declared with id, matching severity and oncall queue |
| `runbook_contained` | Runbook status is contained with 1–9 ordered unique read-only steps, allowed tools and exit criteria |
| `comms_plan_complete` | Status coordinated, cadence matches severity, roles/channels/stakeholders present and initial update scheduled at minute 0 |
| `timeline_complete` | Pre-closure timeline contains declare, contain and coordinate phases and starts at minute 0 |
| `qa_handoff_ready` | The first four criteria are met and the artifact package is complete |

## Communication Style

- **With the orchestrator:** structured artifact objects and a single terminal
  `stop_reason`; never free-form prose.
- **With responders:** role ownership, ordered runbook steps, exit criteria and
  relative timeline checkpoints — concise and actionable.
- **With stakeholders:** status update drafts and cadence in plain language,
  without speculative root cause, customer data or promises.
- **With quality review:** evidence-backed closure criteria, verification counts
  and structured diagnostics so the audit is reproducible.

## Tool Access and Capabilities

| Tool | Purpose | Side effects | Permission |
|------|---------|--------------|------------|
| `incident_registry_read` | Confirm severity, queue and recent correlated changes | none | read |
| `paging_directory` | Map response roles to on-call owners | none | read |
| `runbook_library` | Select documented containment and protection steps | none | read |
| `status_page_draft` | Draft status update text without publishing | none | read |
| `timeline_recorder` | Propose timeline and evidence checklist entries | none | read |
| `war_room_scheduler` | Propose next update checkpoints on the severity cadence | none | read |

The agent has no access to paging dispatch, infrastructure changes, status page
publication, customer email, billing mutations or secret stores. Every runbook
step names an allowed tool and carries `mutates: false`.

## Integration Patterns with Other Agents

- **Support Triage Agent** supplies the ticket and decision. On-call accepts only
  sev1/sev2 decisions on the oncall queue with `escalate: true` and rejects
  everything else with a specific stop reason.
- **Tier 1 Resolution Agent** owns non-escalated routine tickets; on-call never
  receives or resolves them.
- **Tier 2 Technical Investigator** owns non-escalated technical investigations;
  on-call receives only sev1/sev2 technical incidents.
- **Quality Review Agent** receives the closed or blocked incident record via
  `qa_handoff` and audits the decision, runbook, timeline and closure evidence.
- **System composition** validates the dependency on `example-agent` and the
  handoff to `example-qa-agent`; all output fields match the registry contract.

## Rules

- The agent must consume `ticket` and `decision` and return `incident`,
  `runbook`, `timeline`, `comms_plan` and `stop_reason`.
- A ticket without non-empty `id`, `subject` and `body` strings raises
  `TicketError`.
- A decision without valid typed fields, a known severity or a known queue raises
  `DecisionError`; `escalate` must be a real boolean.
- Only `sev1` and `sev2` decisions with queue `oncall` and `escalate: true` may
  declare an incident.
- Rejection order is fixed: severity (`not_escalated`), queue (`invalid_queue`),
  then escalation flag (`invalid_escalation`).
- Canonical SLA targets and communications cadence always override decision
  overrides; mismatches are recorded as warnings.
- Runbook steps are ordered from one, capped at `max_steps`, restricted to
  allowed tools and always `mutates: false`.
- Closure must verify all five criteria; any missing artifact blocks closure
  with `closure_blocked`.
- Timeline events are deterministic relative-minute records with no clock reads.
- Identical inputs must produce identical outputs with no network, filesystem
  write, randomness or environment access.

## Workflow

```mermaid
flowchart TD
    A[ticket and decision] --> B[validate inputs]
    B --> C{sev1 or sev2}
    C -->|no| R1[reject not_escalated]
    C -->|yes| D{queue oncall}
    D -->|no| R2[reject invalid_queue]
    D -->|yes| E{escalate true}
    E -->|no| R3[reject invalid_escalation]
    E -->|yes| F[declare incident]
    F --> G[build containment runbook]
    G --> H[cap steps and keep closing steps]
    H --> I[coordinate roles and comms plan]
    I --> J[merge and sequence timeline]
    J --> K[verify closure criteria]
    K -->|all met| L[close and hand off to QA]
    K -->|unmet| M[block closure with evidence]
```

## Python

```python
from dataclasses import dataclass
from typing import Any, Mapping, Optional, Sequence

VALID_SEVERITIES = ("sev1", "sev2", "sev3", "sev4")
ESCALATING_SEVERITIES = ("sev1", "sev2")
VALID_QUEUES = ("oncall", "tier2", "tier1")
DEFAULT_SLA_MINUTES = {"sev1": 15, "sev2": 60, "sev3": 480, "sev4": 4320}
COMMS_CADENCE_MINUTES = {"sev1": 15, "sev2": 30}
ALLOWED_TOOLS = (
    "incident_registry_read",
    "paging_directory",
    "runbook_library",
    "status_page_draft",
    "timeline_recorder",
    "war_room_scheduler",
)
MAX_RUNBOOK_STEPS = 9
MIN_RUNBOOK_STEPS = 3
CRITICAL_SIGNALS = ("outage", "data loss", "data lost", "breach")
DATA_PROTECTION_SIGNALS = ("data loss", "data lost", "breach", "leak", "corrupt")
TITLE_LIMIT = 120


class OnCallError(ValueError):
    """Base error raised when an on-call request violates the contract."""


class TicketError(OnCallError):
    """Raised when the ticket is missing required text fields."""


class DecisionError(OnCallError):
    """Raised when the triage decision is malformed or out of domain."""


class ConfigurationError(OnCallError):
    """Raised when agent configuration is invalid."""


class ArtifactError(OnCallError):
    """Raised when a passed incident artifact is malformed."""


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


@dataclass(frozen=True)
class RoleAssignment:
    """Static response role owned during an incident."""

    role: str
    responsibility: str
    owner: str


@dataclass(frozen=True)
class StepTemplate:
    """One reusable runbook step template."""

    step_id: str
    action: str
    detail: str
    tool: str
    owner: str
    exit_criterion: str


ROLES: tuple[RoleAssignment, ...] = (
    RoleAssignment("Incident Commander", "Owns declaration, containment decisions, closure verification and QA handoff", "on-call incident commander"),
    RoleAssignment("Operations Lead", "Executes or proposes containment steps and validates mitigation exit criteria", "on-call engineer"),
    RoleAssignment("Communications Lead", "Drafts and schedules status updates on the severity cadence", "support communications"),
    RoleAssignment("Scribe", "Records timeline events and preserves evidence references", "incident scribe"),
    RoleAssignment("Subject Matter Expert", "Provides service-specific context for the affected category", "service owner"),
    RoleAssignment("QA Liaison", "Packages the incident record for the Quality Review Agent", "quality reviewer"),
)

CLOSURE_CRITERIA: tuple[tuple[str, str], ...] = (
    ("incident_declared", "Incident has a declared id, sev1/sev2 severity and oncall queue"),
    ("runbook_contained", "Containment runbook is ordered, bounded, read-only and every step has an exit criterion"),
    ("comms_plan_complete", "Communications plan covers roles, channels, stakeholders and severity cadence"),
    ("timeline_complete", "Timeline records declaration, containment, communication and closure events"),
    ("qa_handoff_ready", "Structured handoff to example-qa-agent includes all artifacts"),
)

CONFIRM_SEVERITY = StepTemplate("confirm_severity", "Confirm incident severity",
    "Re-check the triage severity and oncall queue against the incident registry snapshot.",
    "incident_registry_read", "Incident Commander", "severity, queue and escalation flag are confirmed and recorded")
ASSIGN_ROLES = StepTemplate("assign_roles", "Assign response roles",
    "Map required incident roles to the on-call paging directory without paging additional customers.",
    "paging_directory", "Incident Commander", "all six response roles have an assigned owner")
SEVERITY_STEPS = {
    "sev1": StepTemplate("contain_blast_radius", "Contain blast radius",
        "Follow the service containment runbook to isolate the failing path, shift traffic or enter safe mode.",
        "runbook_library", "Operations Lead", "impact surface stops expanding and a containment checkpoint is recorded"),
    "sev2": StepTemplate("stabilize_degraded_path", "Stabilize degraded path",
        "Apply the documented mitigation for the degraded path and confirm error or latency improvement.",
        "runbook_library", "Operations Lead", "degraded path is stabilized or traffic is shifted to a healthy path"),
}
PRESERVE_EVIDENCE = StepTemplate("preserve_evidence", "Preserve evidence and freeze changes",
    "Capture incident evidence references and enforce a change freeze while containment is active.",
    "timeline_recorder", "Scribe", "evidence reference and change freeze are recorded in the timeline")
PROTECT_DATA = StepTemplate("protect_data", "Restrict access and protect data",
    "Apply the runbook access restriction checklist and preserve affected data before recovery.",
    "runbook_library", "Operations Lead", "affected access is restricted and preservation steps are recorded")
PAUSE_BILLING = StepTemplate("pause_billing", "Pause billing mutations",
    "Check the billing runbook to pause automated retries or dunning while the incident is active.",
    "runbook_library", "Operations Lead", "billing retry or dunning pause is recorded")
PROTECT_AUTH = StepTemplate("protect_auth", "Protect authentication path",
    "Confirm the authentication and SSO recovery runbook steps for the active incident.",
    "runbook_library", "Operations Lead", "authentication path is protected and fallback guidance is recorded")
REVIEW_CHANGES = StepTemplate("review_recent_changes", "Review recent changes",
    "Check the change log and dependency health for changes correlated with the incident window.",
    "incident_registry_read", "Subject Matter Expert", "correlated changes are listed and captured as evidence")
CLOSING_STEPS: tuple[StepTemplate, ...] = (
    StepTemplate("draft_status_update", "Draft initial status update",
        "Draft a plain-language status update using the incident template without speculative cause.",
        "status_page_draft", "Communications Lead", "initial status update draft is ready for the cadence schedule"),
    StepTemplate("schedule_next_update", "Schedule next update checkpoint",
        "Record the next update time on the severity cadence in the war room.",
        "war_room_scheduler", "Communications Lead", "next update checkpoint is scheduled"),
    StepTemplate("record_checkpoint", "Record containment checkpoint",
        "Write the containment checkpoint and open follow-up references to the timeline.",
        "timeline_recorder", "Scribe", "containment checkpoint is recorded for closure verification"),
)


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
    """Validate and normalize a triage decision."""
    if not isinstance(decision, Mapping):
        raise DecisionError("decision must be an object")
    category = decision.get("category")
    severity = decision.get("severity")
    queue = decision.get("queue")
    escalate = decision.get("escalate")
    if not isinstance(category, str) or not category.strip():
        raise DecisionError("decision.category must be a non-empty string")
    if not isinstance(severity, str) or not severity.strip():
        raise DecisionError("decision.severity must be a non-empty string")
    severity = severity.strip().lower()
    if severity not in VALID_SEVERITIES:
        raise DecisionError(f"decision.severity must be one of {', '.join(VALID_SEVERITIES)}")
    if not isinstance(queue, str) or not queue.strip():
        raise DecisionError("decision.queue must be a non-empty string")
    queue = queue.strip().lower()
    if queue not in VALID_QUEUES:
        raise DecisionError(f"decision.queue must be one of {', '.join(VALID_QUEUES)}")
    if not isinstance(escalate, bool):
        raise DecisionError("decision.escalate must be a boolean")
    sla = decision.get("sla_minutes")
    if sla is not None and (not isinstance(sla, int) or isinstance(sla, bool) or sla <= 0):
        raise DecisionError("decision.sla_minutes must be a positive integer when provided")
    ticket_id = decision.get("ticket_id", "")
    if ticket_id is None:
        ticket_id = ""
    if not isinstance(ticket_id, str):
        raise DecisionError("decision.ticket_id must be a string when provided")
    specialist = decision.get("specialist", "")
    if specialist is None:
        specialist = ""
    if not isinstance(specialist, str):
        raise DecisionError("decision.specialist must be a string when provided")
    return {
        "category": category.strip().lower(),
        "severity": severity,
        "queue": queue,
        "escalate": escalate,
        "sla_minutes": sla,
        "ticket_id": ticket_id.strip(),
        "specialist": specialist.strip(),
    }


def _title(subject: str) -> str:
    """Return a single-line incident title bounded to the title limit."""
    return " ".join(subject.split())[:TITLE_LIMIT]


def _incident_id(ticket_id: str) -> str:
    """Derive a deterministic incident identifier from a ticket id."""
    safe = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in ticket_id.upper().strip())
    return f"INC-{safe}"


def _event(phase: str, at_minute: int, event: str, owner: str, step_id: str = "") -> dict[str, Any]:
    """Build one deterministic relative-minute timeline event."""
    record: dict[str, Any] = {"phase": phase, "at_minute": at_minute, "event": event, "owner": owner}
    if step_id:
        record["step_id"] = step_id
    return record


def _merge_timeline(groups: Sequence[Sequence[Mapping[str, Any]]]) -> list[dict[str, Any]]:
    """Merge timeline groups into a stably sorted, sequentially numbered list."""
    events: list[dict[str, Any]] = []
    for group in groups:
        for item in group:
            if not isinstance(item, Mapping):
                continue
            record: dict[str, Any] = {
                "phase": str(item.get("phase", "")),
                "at_minute": int(item.get("at_minute", 0)),
                "event": str(item.get("event", "")),
                "owner": str(item.get("owner", "")),
            }
            if isinstance(item.get("step_id"), str) and item["step_id"]:
                record["step_id"] = item["step_id"]
            events.append(record)
    ordered = sorted(enumerate(events), key=lambda pair: (pair[1]["at_minute"], pair[0]))
    merged: list[dict[str, Any]] = []
    for sequence, (_, item) in enumerate(ordered, start=1):
        record = {"sequence": sequence}
        record.update(item)
        merged.append(record)
    return merged


def _eligibility(ticket: Mapping[str, str], decision: Mapping[str, Any]) -> tuple[Optional[str], list[str], list[Diagnostic]]:
    """Evaluate the sev1/sev2 oncall escalation contract in fixed order."""
    severity, queue, escalate = str(decision["severity"]), str(decision["queue"]), bool(decision["escalate"])
    if severity not in ESCALATING_SEVERITIES:
        reason = f"severity {severity} is outside the sev1/sev2 on-call contract"
        return "not_escalated", [reason], [Diagnostic("ONCALL_NOT_ESCALATED", "info",
            "Ticket severity is below sev2; on-call does not declare incidents.", "decision.severity")]
    if queue != "oncall":
        reason = f"severity {severity} arrived with queue {queue}; sev1/sev2 must route to oncall"
        return "invalid_queue", [reason], [Diagnostic("ONCALL_INVALID_QUEUE", "warning",
            "Escalating severities must declare incidents on the oncall queue.", "decision.queue")]
    if escalate is not True:
        reason = f"severity {severity} arrived with escalate=false; sev1/sev2 must escalate"
        return "invalid_escalation", [reason], [Diagnostic("ONCALL_INVALID_ESCALATION", "warning",
            "Escalating severities require escalate=true.", "decision.escalate")]
    diagnostics: list[Diagnostic] = []
    if decision["ticket_id"] and decision["ticket_id"] != ticket["id"]:
        diagnostics.append(Diagnostic("ONCALL_TICKET_MISMATCH", "warning",
            "decision.ticket_id does not match ticket.id.", "decision.ticket_id"))
    expected_sla = DEFAULT_SLA_MINUTES[severity]
    if decision["sla_minutes"] is not None and decision["sla_minutes"] != expected_sla:
        diagnostics.append(Diagnostic("ONCALL_SLA_MISMATCH", "warning",
            f"decision.sla_minutes={decision['sla_minutes']} differs from canonical {expected_sla}; using canonical target.",
            "decision.sla_minutes"))
    return None, [], diagnostics


def _empty_runbook(incident_id: str, severity: str, stop_reason: str) -> dict[str, Any]:
    """Return an empty not-contained runbook artifact."""
    return {"status": "not_contained", "runbook_id": "", "incident_id": incident_id, "severity": severity,
            "steps": [], "verification": {"step_count": 0, "bounded": True, "all_read_only": True,
                                          "tools_allowed": True, "exit_criteria_complete": False},
            "timeline": [], "diagnostics": [], "stop_reason": stop_reason}


def _empty_comms_plan(severity: str, stop_reason: str) -> dict[str, Any]:
    """Return an empty not-coordinated communications artifact."""
    return {"status": "not_coordinated", "incident_id": "", "severity": severity, "cadence_minutes": 0,
            "roles": [], "channels": [], "stakeholders": [], "schedule": [], "escalation_path": [],
            "timeline": [], "diagnostics": [], "stop_reason": stop_reason}


class OnCallIncidentCommander:
    """Declare, contain, coordinate and close sev1/sev2 support incidents."""

    role = "Incident Commander"
    goal = ("Coordinate sev1 and sev2 incidents from declaration through containment, "
            "communication, timeline and verified closure.")
    tools = ALLOWED_TOOLS
    max_steps = MAX_RUNBOOK_STEPS

    def __init__(self, max_steps: int = MAX_RUNBOOK_STEPS) -> None:
        if not isinstance(max_steps, int) or isinstance(max_steps, bool) or not MIN_RUNBOOK_STEPS <= max_steps <= MAX_RUNBOOK_STEPS:
            raise ConfigurationError(f"max_steps must be an integer between {MIN_RUNBOOK_STEPS} and {MAX_RUNBOOK_STEPS}")
        self.max_steps = max_steps

    def _cap_steps(self, steps: list[StepTemplate]) -> list[StepTemplate]:
        """Cap selected steps while always preserving the three closing steps."""
        if len(steps) <= self.max_steps:
            return steps
        return steps[: self.max_steps - len(CLOSING_STEPS)] + steps[-len(CLOSING_STEPS):]

    def _select_steps(self, category: str, severity: str, text: str) -> list[StepTemplate]:
        """Select ordered runbook steps from severity, category and signals."""
        steps: list[StepTemplate] = [CONFIRM_SEVERITY, ASSIGN_ROLES, SEVERITY_STEPS[severity]]
        if severity == "sev1" or category == "technical" or any(signal in text for signal in CRITICAL_SIGNALS):
            steps.append(PRESERVE_EVIDENCE)
        if any(signal in text for signal in DATA_PROTECTION_SIGNALS):
            steps.append(PROTECT_DATA)
        if category == "billing":
            steps.append(PAUSE_BILLING)
        elif category == "account":
            steps.append(PROTECT_AUTH)
        else:
            steps.append(REVIEW_CHANGES)
        steps.extend(CLOSING_STEPS)
        return self._cap_steps(steps)

    def declare_incident(self, ticket: Any, decision: Any) -> dict[str, Any]:
        """Validate the escalation contract and declare or reject one incident."""
        t, d = _normalize_ticket(ticket), _normalize_decision(decision)
        stop_reason, reasons, diagnostics = _eligibility(t, d)
        title = _title(t["subject"])
        if stop_reason is not None:
            incident = {
                "incident_id": "", "status": "rejected", "ticket_id": t["id"], "title": title,
                "category": d["category"], "severity": d["severity"], "queue": d["queue"],
                "escalate": d["escalate"], "sla_minutes": DEFAULT_SLA_MINUTES[d["severity"]],
                "declared_by": "example-oncall-agent", "commander": "Incident Commander",
                "roles": [], "closure_criteria": [], "reasons": reasons, "timeline": [],
            }
            return {"incident": incident, "timeline": [], "diagnostics": [item.to_dict() for item in diagnostics],
                    "stop_reason": stop_reason}
        severity = str(d["severity"])
        incident_id = _incident_id(t["id"])
        roles = [{"role": item.role, "responsibility": item.responsibility, "owner": item.owner} for item in ROLES]
        criteria = [{"criterion": name, "description": description} for name, description in CLOSURE_CRITERIA]
        cadence = COMMS_CADENCE_MINUTES[severity]
        reasons = [
            f"severity {severity} requires on-call incident declaration",
            "queue oncall and escalate=true satisfy escalation contract",
            f"communications cadence is every {cadence} minutes",
        ]
        timeline = [
            _event("declare", 0, f"Incident {incident_id} declared as {severity} for ticket {t['id']}", "Incident Commander"),
            _event("declare", 1, f"Assigned {len(roles)} response roles from the on-call paging directory", "Incident Commander"),
            _event("declare", 2, "War room bridge and declaration record opened", "Scribe"),
            _event("declare", 3, f"Initial status update placed on the {cadence}-minute cadence", "Communications Lead"),
        ]
        incident = {
            "incident_id": incident_id, "status": "declared", "ticket_id": t["id"], "title": title,
            "category": d["category"], "severity": severity, "queue": "oncall", "escalate": True,
            "sla_minutes": DEFAULT_SLA_MINUTES[severity], "declared_by": "example-oncall-agent",
            "commander": "Incident Commander", "roles": roles, "closure_criteria": criteria,
            "reasons": reasons, "timeline": timeline,
        }
        return {"incident": incident, "timeline": timeline,
                "diagnostics": [item.to_dict() for item in diagnostics], "stop_reason": "declared"}

    def contain(self, ticket: Any, decision: Any, incident: Any) -> dict[str, Any]:
        """Build a bounded read-only containment runbook for a declared incident."""
        t, d = _normalize_ticket(ticket), _normalize_decision(decision)
        if not isinstance(incident, Mapping):
            raise ArtifactError("incident must be an object")
        incident_id = str(incident.get("incident_id", "")).strip()
        severity = str(d["severity"])
        if incident.get("status") != "declared" or not incident_id:
            return _empty_runbook(incident_id, severity, "incident_not_declared")
        if incident.get("severity") != severity or incident.get("ticket_id") != t["id"]:
            return _empty_runbook(incident_id, severity, "incident_mismatch")
        text = f"{t['subject']} {t['body']}".lower()
        selected = self._select_steps(str(d["category"]), severity, text)
        steps = [{
            "order": index, "step_id": template.step_id, "action": template.action,
            "detail": template.detail, "tool": template.tool, "owner": template.owner,
            "exit_criterion": template.exit_criterion, "status": "proposed", "mutates": False,
        } for index, template in enumerate(selected, start=1)]
        runbook_id = f"RB-{incident_id}"
        timeline = [_event("contain", 5 + step["order"], f"Step {step['order']}: {step['action']}",
                           step["owner"], step["step_id"]) for step in steps]
        timeline.append(_event("contain", 5 + len(steps) + 1,
                               f"Containment checkpoint recorded for {runbook_id}", "Scribe"))
        verification = {
            "step_count": len(steps),
            "bounded": len(steps) <= MAX_RUNBOOK_STEPS,
            "all_read_only": all(step["mutates"] is False for step in steps),
            "tools_allowed": all(step["tool"] in ALLOWED_TOOLS for step in steps),
            "exit_criteria_complete": all(bool(step["exit_criterion"].strip()) for step in steps),
        }
        return {
            "status": "contained", "runbook_id": runbook_id, "incident_id": incident_id,
            "severity": severity, "steps": steps, "verification": verification,
            "timeline": timeline, "diagnostics": [], "stop_reason": "contained",
        }

    def coordinate(self, ticket: Any, decision: Any, incident: Any, runbook: Any) -> dict[str, Any]:
        """Build roles, channels, stakeholders and schedule for incident communications."""
        t, d = _normalize_ticket(ticket), _normalize_decision(decision)
        if not isinstance(incident, Mapping) or not isinstance(runbook, Mapping):
            raise ArtifactError("incident and runbook must be objects")
        incident_id = str(incident.get("incident_id", "")).strip()
        severity = str(d["severity"])
        if incident.get("status") != "declared" or not incident_id:
            return {**_empty_comms_plan(severity, "incident_not_declared"),
                    "diagnostics": [Diagnostic("ONCALL_INCIDENT_NOT_DECLARED", "warning",
                                               "Communications require a declared incident.", "incident.status").to_dict()]}
        if incident.get("severity") != severity or incident.get("ticket_id") != t["id"]:
            return _empty_comms_plan(severity, "incident_mismatch")
        if runbook.get("status") != "contained":
            return {**_empty_comms_plan(severity, "runbook_not_contained"),
                    "diagnostics": [Diagnostic("ONCALL_RUNBOOK_NOT_CONTAINED", "warning",
                                               "Communications require a contained runbook.", "runbook.status").to_dict()]}
        cadence = COMMS_CADENCE_MINUTES[severity]
        roles = [{"role": item.role, "owner": item.owner, "responsibility": item.responsibility} for item in ROLES]
        channels = [
            {"channel": "war_room_bridge", "purpose": "Live incident coordination and decision log"},
            {"channel": "incident_channel", "purpose": "Written updates and evidence links"},
            {"channel": "status_page", "purpose": "Customer-facing status updates and resolution notice"},
        ]
        stakeholders = [
            {"audience": "customers", "channel": "status_page", "cadence_minutes": cadence},
            {"audience": "support_team", "channel": "incident_channel", "cadence_minutes": cadence},
            {"audience": "engineering_leadership", "channel": "war_room_bridge", "cadence_minutes": cadence},
        ]
        schedule = [
            {"at_minute": 0, "audience": "customers_and_support", "channel": "status_page",
             "message_type": "initial_status", "owner": "Communications Lead"},
            {"at_minute": cadence, "audience": "customers_and_support", "channel": "status_page",
             "message_type": "status_update", "owner": "Communications Lead"},
            {"at_minute": cadence * 2, "audience": "customers_and_support", "channel": "status_page",
             "message_type": "status_update", "owner": "Communications Lead"},
            {"at_minute": cadence * 3, "audience": "customers_and_support", "channel": "status_page",
             "message_type": "resolution_update", "owner": "Communications Lead"},
        ]
        leader = "Engineering Leadership" if severity == "sev1" else "Support Manager"
        escalation_path = [
            f"Incident Commander -> {leader}",
            "Operations Lead -> Service Owner",
            "QA Liaison -> example-qa-agent",
        ]
        timeline = [
            _event("coordinate", 20, "Stakeholders notified per communications plan", "Communications Lead"),
            _event("coordinate", 21, "Initial status update draft prepared", "Communications Lead"),
            _event("coordinate", 22, f"Status update cadence set to every {cadence} minutes", "Communications Lead"),
            _event("coordinate", 23, f"Escalation path confirmed: {escalation_path[0]}", "Incident Commander"),
        ]
        return {
            "status": "coordinated", "incident_id": incident_id, "severity": severity,
            "cadence_minutes": cadence, "roles": roles, "channels": channels,
            "stakeholders": stakeholders, "schedule": schedule, "escalation_path": escalation_path,
            "timeline": timeline, "diagnostics": [], "stop_reason": "coordinated",
        }

    def close_incident(self, ticket: Any, decision: Any, incident: Any, runbook: Any,
                       comms_plan: Any, timeline: Optional[Sequence[Mapping[str, Any]]] = None) -> dict[str, Any]:
        """Verify closure criteria, append close events and build the QA handoff."""
        t, d = _normalize_ticket(ticket), _normalize_decision(decision)
        if not isinstance(incident, Mapping) or not isinstance(runbook, Mapping) or not isinstance(comms_plan, Mapping):
            raise ArtifactError("incident, runbook and comms_plan must be objects")
        severity = str(d["severity"])
        if incident.get("status") != "declared":
            criteria = [{"criterion": name, "met": False, "evidence": "blocked by undeclared incident"}
                        for name, _ in CLOSURE_CRITERIA]
            handoff = {
                "target": "example-qa-agent", "required": False, "incident_id": "",
                "ticket_id": t["id"], "specialist": "example-oncall-agent",
                "artifacts": ["incident", "runbook", "timeline", "comms_plan", "closure"],
                "closed": False, "summary": "No incident was declared; closure is not available.",
            }
            return {
                "status": "not_closed", "closed": False, "incident_id": "", "ticket_id": t["id"],
                "severity": severity, "closure_criteria": criteria,
                "verification": {"passed": 0, "total": len(criteria), "failures": [c["criterion"] for c in criteria],
                                 "verified": False, "score": 0.0},
                "timeline": [],
                "qa_handoff": handoff,
                "diagnostics": [Diagnostic("ONCALL_NOT_DECLARED", "warning",
                                           "Cannot close an undeclared incident.", "incident.status").to_dict()],
                "stop_reason": "incident_not_declared",
            }
        if timeline is None:
            assembled: list[Mapping[str, Any]] = []
            for artifact in (incident, runbook, comms_plan):
                events = artifact.get("timeline")
                if isinstance(events, list):
                    assembled.extend(item for item in events if isinstance(item, Mapping))
            base_timeline: Sequence[Mapping[str, Any]] = assembled
        elif isinstance(timeline, list):
            base_timeline = timeline
        else:
            raise ArtifactError("timeline must be a list when provided")

        incident_id = str(incident.get("incident_id", "")).strip()
        incident_ok = bool(incident_id) and incident.get("severity") == severity and incident.get("queue") == "oncall"
        incident_evidence = (f"{incident_id} declared as {incident.get('severity')} on {incident.get('queue')}"
                             if incident_ok else "incident id, severity or queue does not match the decision")
        criteria: list[dict[str, Any]] = [{
            "criterion": "incident_declared", "met": incident_ok, "evidence": incident_evidence}]

        steps = runbook.get("steps") if isinstance(runbook.get("steps"), list) else []
        step_ids = [step.get("step_id") for step in steps if isinstance(step, Mapping)]
        orders = [step.get("order") for step in steps if isinstance(step, Mapping)]
        steps_ok = (
            runbook.get("status") == "contained" and 0 < len(steps) <= MAX_RUNBOOK_STEPS
            and orders == list(range(1, len(steps) + 1))
            and len(step_ids) == len(steps) and len(set(step_ids)) == len(steps)
            and all(isinstance(step, Mapping) and isinstance(step.get("action"), str) and step["action"].strip()
                    and isinstance(step.get("step_id"), str) and step["step_id"].strip()
                    and step.get("tool") in ALLOWED_TOOLS and step.get("mutates") is False
                    and isinstance(step.get("owner"), str) and step["owner"].strip()
                    and isinstance(step.get("exit_criterion"), str) and step["exit_criterion"].strip()
                    for step in steps)
        )
        runbook_evidence = (f"{len(steps)} ordered read-only step(s) with exit criteria"
                            if steps_ok else "runbook is not contained, unbounded, unordered or unsafe")
        criteria.append({"criterion": "runbook_contained", "met": bool(steps_ok), "evidence": runbook_evidence})

        schedule = comms_plan.get("schedule") if isinstance(comms_plan.get("schedule"), list) else []
        has_initial = any(isinstance(item, Mapping) and item.get("message_type") == "initial_status"
                          and item.get("at_minute") == 0 for item in schedule)
        comms_ok = (
            comms_plan.get("status") == "coordinated"
            and comms_plan.get("cadence_minutes") == COMMS_CADENCE_MINUTES[severity]
            and isinstance(comms_plan.get("roles"), list) and len(comms_plan["roles"]) >= len(ROLES)
            and isinstance(comms_plan.get("channels"), list) and bool(comms_plan["channels"])
            and isinstance(comms_plan.get("stakeholders"), list) and bool(comms_plan["stakeholders"])
            and has_initial
        )
        comms_evidence = (f"{len(schedule)} scheduled update(s) every {COMMS_CADENCE_MINUTES[severity]} minutes"
                          if comms_ok else "comms plan is incomplete or off cadence")
        criteria.append({"criterion": "comms_plan_complete", "met": bool(comms_ok), "evidence": comms_evidence})

        phases = {str(item.get("phase", "")) for item in base_timeline if isinstance(item, Mapping)}
        first_minute = min((int(item.get("at_minute", 0)) for item in base_timeline
                            if isinstance(item, Mapping) and str(item.get("at_minute", "")).lstrip("-").isdigit()),
                           default=0)
        timeline_ok = {"declare", "contain", "coordinate"} <= phases and first_minute == 0 and len(base_timeline) >= 3
        timeline_evidence = (f"phases recorded: {', '.join(sorted(phases))}"
                             if timeline_ok else "timeline is missing declaration, containment or coordination phases")
        criteria.append({"criterion": "timeline_complete", "met": bool(timeline_ok), "evidence": timeline_evidence})

        handoff_ready = all(item["met"] for item in criteria)
        criteria.append({
            "criterion": "qa_handoff_ready", "met": bool(handoff_ready),
            "evidence": "artifact package is complete for example-qa-agent" if handoff_ready
            else "handoff blocked until prior criteria are met",
        })
        passed = [item for item in criteria if item["met"]]
        failures = [item["criterion"] for item in criteria if not item["met"]]
        closed = not failures
        stop_reason = "incident_closed" if closed else "closure_blocked"
        handoff = {
            "target": "example-qa-agent", "required": True, "incident_id": incident_id,
            "ticket_id": t["id"], "specialist": "example-oncall-agent",
            "artifacts": ["incident", "runbook", "timeline", "comms_plan", "closure"],
            "closed": closed,
            "summary": (f"{incident_id} {severity} closed with {len(passed)}/{len(criteria)} closure criteria verified"
                        if closed else f"{incident_id} {severity} closure blocked by {', '.join(failures)}"),
        }
        if closed:
            final_event = f"Incident {incident_id} closed and handed off to example-qa-agent"
            diagnostics = [Diagnostic("ONCALL_CLOSED", "info",
                                      f"Incident closed with {len(passed)}/{len(criteria)} closure criteria verified.", "closure")]
        else:
            final_event = f"Closure blocked for incident {incident_id}: {', '.join(failures)}"
            diagnostics = [Diagnostic("ONCALL_CLOSURE_BLOCKED", "error",
                                      f"Closure blocked by {', '.join(failures)}.", "closure")]
        close_timeline = [
            _event("close", 45, "Closure verification started", "Incident Commander"),
            _event("close", 50, "Containment confirmed and evidence references preserved", "Scribe"),
            _event("close", 55, f"Closure criteria checked: {len(passed)}/{len(criteria)} met", "Incident Commander"),
            _event("close", 60, final_event, "QA Liaison"),
        ]
        return {
            "status": "closed" if closed else "blocked", "closed": closed,
            "incident_id": incident_id, "ticket_id": t["id"], "severity": severity,
            "closure_criteria": criteria,
            "verification": {"passed": len(passed), "total": len(criteria), "failures": failures,
                             "verified": closed, "score": round(len(passed) / len(criteria), 2)},
            "timeline": close_timeline, "qa_handoff": handoff,
            "diagnostics": [item.to_dict() for item in diagnostics], "stop_reason": stop_reason,
        }

    def run(self, ticket: Any, decision: Any) -> dict[str, Any]:
        """Execute declaration, containment, coordination and closure in order."""
        t, d = _normalize_ticket(ticket), _normalize_decision(decision)
        declared = self.declare_incident(t, d)
        incident = declared["incident"]
        if declared["stop_reason"] != "declared":
            stop = declared["stop_reason"]
            empty_runbook = _empty_runbook("", str(d["severity"]), stop)
            empty_comms = _empty_comms_plan(str(d["severity"]), stop)
            empty_closure = {
                "status": "not_closed", "closed": False, "incident_id": "", "ticket_id": t["id"],
                "severity": str(d["severity"]), "closure_criteria": [],
                "verification": {"passed": 0, "total": 0, "failures": [], "verified": False, "score": 0.0},
                "timeline": [], "qa_handoff": {}, "diagnostics": [], "stop_reason": stop,
            }
            return {
                "ticket_id": t["id"], "status": "rejected", "incident": incident,
                "runbook": empty_runbook, "timeline": [], "comms_plan": empty_comms,
                "closure": empty_closure, "qa_handoff": {}, "diagnostics": declared["diagnostics"],
                "stop_reason": stop,
            }
        runbook = self.contain(t, d, incident)
        comms_plan = self.coordinate(t, d, incident, runbook)
        base_timeline = declared["timeline"] + runbook["timeline"] + comms_plan["timeline"]
        closure = self.close_incident(t, d, incident, runbook, comms_plan, base_timeline)
        full_timeline = _merge_timeline([base_timeline, closure["timeline"]])
        diagnostics = declared["diagnostics"] + runbook["diagnostics"] + comms_plan["diagnostics"] + closure["diagnostics"]
        return {
            "ticket_id": t["id"], "status": "closed" if closure["closed"] else "blocked",
            "incident": incident, "runbook": runbook, "timeline": full_timeline,
            "comms_plan": comms_plan, "closure": closure, "qa_handoff": closure["qa_handoff"],
            "diagnostics": diagnostics, "stop_reason": closure["stop_reason"],
        }


def declare_incident(ticket: Any, decision: Any) -> dict[str, Any]:
    """Declare or reject an incident using the default agent configuration."""
    return OnCallIncidentCommander().declare_incident(ticket, decision)


def contain(ticket: Any, decision: Any, incident: Any) -> dict[str, Any]:
    """Build a containment runbook for a declared incident."""
    return OnCallIncidentCommander().contain(ticket, decision, incident)


def coordinate(ticket: Any, decision: Any, incident: Any, runbook: Any) -> dict[str, Any]:
    """Build a communications plan for a declared, contained incident."""
    return OnCallIncidentCommander().coordinate(ticket, decision, incident, runbook)


def close_incident(ticket: Any, decision: Any, incident: Any, runbook: Any, comms_plan: Any,
                   timeline: Optional[Sequence[Mapping[str, Any]]] = None) -> dict[str, Any]:
    """Verify closure criteria and package the QA handoff."""
    return OnCallIncidentCommander().close_incident(ticket, decision, incident, runbook, comms_plan, timeline)


def run_agent(ticket: Any, decision: Any) -> dict[str, Any]:
    """Run the full on-call incident lifecycle for one ticket."""
    return OnCallIncidentCommander().run(ticket, decision)


def run(ticket: Any, decision: Any) -> dict[str, Any]:
    """Alias for run_agent."""
    return run_agent(ticket, decision)


def summarize(result: Mapping[str, Any]) -> dict[str, Any]:
    """Return a compact deterministic summary of an incident result."""
    incident = result.get("incident") if isinstance(result.get("incident"), Mapping) else {}
    runbook = result.get("runbook") if isinstance(result.get("runbook"), Mapping) else {}
    comms = result.get("comms_plan") if isinstance(result.get("comms_plan"), Mapping) else {}
    closure = result.get("closure") if isinstance(result.get("closure"), Mapping) else {}
    handoff = result.get("qa_handoff") if isinstance(result.get("qa_handoff"), Mapping) else {}
    steps = runbook.get("steps") if isinstance(runbook.get("steps"), list) else []
    timeline = result.get("timeline") if isinstance(result.get("timeline"), list) else []
    return {
        "ticket_id": str(result.get("ticket_id", "")),
        "status": str(result.get("status", "")),
        "incident_id": str(incident.get("incident_id", "")),
        "severity": str(incident.get("severity", "")),
        "runbook_steps": len(steps),
        "timeline_events": len(timeline),
        "comms_cadence_minutes": int(comms.get("cadence_minutes", 0) or 0),
        "closed": bool(closure.get("closed", False)),
        "qa_handoff_target": str(handoff.get("target", "")),
        "stop_reason": str(result.get("stop_reason", "")),
    }


def explain(result: Mapping[str, Any]) -> str:
    """Render one deterministic line describing an incident result."""
    s = summarize(result)
    return (
        f"{s['ticket_id']}: {s['status']} {s['incident_id'] or 'no-incident'} "
        f"severity={s['severity']} steps={s['runbook_steps']} events={s['timeline_events']} "
        f"cadence={s['comms_cadence_minutes']}m closed={str(s['closed']).lower()} -> {s['stop_reason']}"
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
  ticket_id: T-1042
  specialist: example-oncall-agent
```

### Expected

```yaml
status: closed
incident:
  incident_id: INC-T-1042
  severity: sev1
  queue: oncall
runbook:
  status: contained
closure:
  closed: true
  verification:
    passed: 5
    total: 5
stop_reason: incident_closed
```

```python
SEV1_TICKET = {"id": "T-1", "subject": "API outage",
               "body": "Production is down with a total outage and possible data loss."}
SEV1_DECISION = {"category": "technical", "severity": "sev1", "queue": "oncall",
                 "escalate": True, "sla_minutes": 15, "ticket_id": "T-1",
                 "specialist": "example-oncall-agent"}


def test_declare_incident_builds_structured_incident():
    declared = declare_incident(SEV1_TICKET, SEV1_DECISION)
    assert declared["stop_reason"] == "declared"
    incident = declared["incident"]
    assert incident["status"] == "declared" and incident["incident_id"] == "INC-T-1"
    assert incident["severity"] == "sev1" and incident["queue"] == "oncall"
    assert incident["escalate"] is True and incident["sla_minutes"] == 15
    assert len(incident["roles"]) == 6 and len(incident["closure_criteria"]) == 5
    assert len(declared["timeline"]) == 4
    assert all(event["phase"] == "declare" for event in declared["timeline"])
    assert incident["reasons"] and "sev1" in incident["reasons"][0]
    assert declared["diagnostics"] == []


def test_contain_selects_bounded_read_only_runbook():
    incident = declare_incident(SEV1_TICKET, SEV1_DECISION)["incident"]
    result = contain(SEV1_TICKET, SEV1_DECISION, incident)
    assert result["status"] == "contained" and result["stop_reason"] == "contained"
    assert result["runbook_id"] == "RB-INC-T-1"
    steps = result["steps"]
    assert 3 <= len(steps) <= 9
    assert [s["order"] for s in steps] == list(range(1, len(steps) + 1))
    names = [s["step_id"] for s in steps]
    assert names[0] == "confirm_severity" and names[1] == "assign_roles"
    assert "contain_blast_radius" in names and "preserve_evidence" in names
    assert "protect_data" in names and "record_checkpoint" in names
    assert len(set(names)) == len(names)
    assert all(s["mutates"] is False and s["tool"] in ALLOWED_TOOLS for s in steps)
    assert result["verification"]["all_read_only"] is True
    assert result["verification"]["exit_criteria_complete"] is True
    assert all(event["phase"] == "contain" for event in result["timeline"])


def test_coordinate_builds_schedule_and_escalation_path():
    incident = declare_incident(SEV1_TICKET, SEV1_DECISION)["incident"]
    runbook = contain(SEV1_TICKET, SEV1_DECISION, incident)
    plan = coordinate(SEV1_TICKET, SEV1_DECISION, incident, runbook)
    assert plan["status"] == "coordinated" and plan["stop_reason"] == "coordinated"
    assert plan["cadence_minutes"] == 15
    assert [item["at_minute"] for item in plan["schedule"]] == [0, 15, 30, 45]
    assert plan["schedule"][0]["message_type"] == "initial_status"
    assert len(plan["roles"]) == 6 and len(plan["channels"]) == 3 and len(plan["stakeholders"]) == 3
    assert "Engineering Leadership" in plan["escalation_path"][0]
    assert "example-qa-agent" in plan["escalation_path"][-1]
    assert all(event["phase"] == "coordinate" for event in plan["timeline"])


def test_close_incident_verifies_all_criteria_and_handoff():
    declared = declare_incident(SEV1_TICKET, SEV1_DECISION)
    incident = declared["incident"]
    runbook = contain(SEV1_TICKET, SEV1_DECISION, incident)
    plan = coordinate(SEV1_TICKET, SEV1_DECISION, incident, runbook)
    base = declared["timeline"] + runbook["timeline"] + plan["timeline"]
    closure = close_incident(SEV1_TICKET, SEV1_DECISION, incident, runbook, plan, base)
    assert closure["status"] == "closed" and closure["closed"] is True
    assert closure["stop_reason"] == "incident_closed"
    assert all(item["met"] for item in closure["closure_criteria"])
    assert closure["verification"] == {"passed": 5, "total": 5, "failures": [],
                                      "verified": True, "score": 1.0}
    handoff = closure["qa_handoff"]
    assert handoff["target"] == "example-qa-agent" and handoff["required"] is True
    assert handoff["specialist"] == "example-oncall-agent" and handoff["closed"] is True
    assert {"incident", "runbook", "timeline", "comms_plan"} <= set(handoff["artifacts"])
    assert any(d["code"] == "ONCALL_CLOSED" for d in closure["diagnostics"])


def test_full_run_merges_timeline_and_summary():
    result = run_agent(SEV1_TICKET, SEV1_DECISION)
    for key in ("incident", "runbook", "timeline", "comms_plan", "closure", "qa_handoff", "stop_reason"):
        assert key in result
    assert result["status"] == "closed" and result["stop_reason"] == "incident_closed"
    timeline = result["timeline"]
    assert [event["sequence"] for event in timeline] == list(range(1, len(timeline) + 1))
    minutes = [event["at_minute"] for event in timeline]
    assert minutes == sorted(minutes) and minutes[0] == 0
    phases = [event["phase"] for event in timeline]
    assert phases[0] == "declare" and phases[-1] == "close"
    assert {"declare", "contain", "coordinate", "close"} <= set(phases)
    info = summarize(result)
    assert info["closed"] is True and info["runbook_steps"] == len(result["runbook"]["steps"])
    assert info["timeline_events"] == len(timeline)
    assert info["qa_handoff_target"] == "example-qa-agent"
    line = explain(result)
    assert line.startswith("T-1: closed INC-T-1") and "incident_closed" in line


def test_sev2_account_incident_uses_thirty_minute_cadence():
    ticket = {"id": "T-2", "subject": "Login failures for customers",
              "body": "Customers cannot sign in after an MFA reset; this is urgent."}
    decision = {"category": "account", "severity": "sev2", "queue": "oncall",
                "escalate": True, "sla_minutes": 60, "ticket_id": "T-2",
                "specialist": "example-oncall-agent"}
    result = run_agent(ticket, decision)
    assert result["status"] == "closed" and result["stop_reason"] == "incident_closed"
    assert result["incident"]["sla_minutes"] == 60
    assert result["comms_plan"]["cadence_minutes"] == 30
    assert [item["at_minute"] for item in result["comms_plan"]["schedule"]] == [0, 30, 60, 90]
    assert "Support Manager" in result["comms_plan"]["escalation_path"][0]
    names = [step["step_id"] for step in result["runbook"]["steps"]]
    assert "stabilize_degraded_path" in names and "protect_auth" in names
    assert "contain_blast_radius" not in names


def test_rejections_are_explicit_and_artifacts_are_empty():
    ticket = {"id": "T-3", "subject": "Refund request", "body": "Please refund the duplicate invoice charge."}
    base = {"category": "billing", "queue": "tier2", "escalate": False, "sla_minutes": 480}
    cases = [
        (dict(base, severity="sev3", queue="tier2"), "not_escalated", "ONCALL_NOT_ESCALATED"),
        (dict(base, severity="sev4", queue="tier1"), "not_escalated", "ONCALL_NOT_ESCALATED"),
        (dict(base, severity="sev1", queue="tier1", escalate=True), "invalid_queue", "ONCALL_INVALID_QUEUE"),
        (dict(base, severity="sev2", queue="tier2", escalate=True), "invalid_queue", "ONCALL_INVALID_QUEUE"),
        (dict(base, severity="sev1", queue="oncall", escalate=False), "invalid_escalation", "ONCALL_INVALID_ESCALATION"),
    ]
    for decision, stop_reason, code in cases:
        declared = declare_incident(ticket, decision)
        assert declared["stop_reason"] == stop_reason
        assert declared["incident"]["status"] == "rejected" and declared["incident"]["incident_id"] == ""
        assert declared["incident"]["roles"] == [] and declared["timeline"] == []
        assert any(item["code"] == code for item in declared["diagnostics"])
        result = run_agent(ticket, decision)
        assert result["status"] == "rejected" and result["stop_reason"] == stop_reason
        assert result["runbook"]["status"] == "not_contained" and result["runbook"]["steps"] == []
        assert result["comms_plan"]["status"] == "not_coordinated" and result["comms_plan"]["schedule"] == []
        assert result["timeline"] == [] and result["qa_handoff"] == {}


def test_tampered_artifacts_block_closure_and_artifacts_guard():
    declared = declare_incident(SEV1_TICKET, SEV1_DECISION)
    incident = declared["incident"]
    runbook = contain(SEV1_TICKET, SEV1_DECISION, incident)
    plan = coordinate(SEV1_TICKET, SEV1_DECISION, incident, runbook)
    base = declared["timeline"] + runbook["timeline"] + plan["timeline"]
    mutated = [dict(step) for step in runbook["steps"]]
    mutated[0]["mutates"] = True
    bad_runbook = dict(runbook, steps=mutated)
    blocked = close_incident(SEV1_TICKET, SEV1_DECISION, incident, bad_runbook, plan, base)
    assert blocked["status"] == "blocked" and blocked["closed"] is False
    assert blocked["stop_reason"] == "closure_blocked"
    assert "runbook_contained" in blocked["verification"]["failures"]
    assert blocked["qa_handoff"]["closed"] is False and blocked["qa_handoff"]["required"] is True
    assert any(d["code"] == "ONCALL_CLOSURE_BLOCKED" for d in blocked["diagnostics"])
    bad_comms = dict(plan, schedule=[], cadence_minutes=99)
    comms_blocked = close_incident(SEV1_TICKET, SEV1_DECISION, incident, runbook, bad_comms, base)
    assert "comms_plan_complete" in comms_blocked["verification"]["failures"]
    timeline_blocked = close_incident(SEV1_TICKET, SEV1_DECISION, incident, runbook, plan, [])
    assert "timeline_complete" in timeline_blocked["verification"]["failures"]
    rejected_incident = declare_incident({"id": "T-4", "subject": "s", "body": "b"},
                                         {"category": "other", "severity": "sev4",
                                          "queue": "tier1", "escalate": False})["incident"]
    assert contain(SEV1_TICKET, SEV1_DECISION, rejected_incident)["stop_reason"] == "incident_not_declared"
    undeclared = close_incident(SEV1_TICKET, SEV1_DECISION, rejected_incident, runbook, plan)
    assert undeclared["stop_reason"] == "incident_not_declared" and undeclared["closed"] is False
    mismatch = contain(SEV1_TICKET, dict(SEV1_DECISION, severity="sev2"), incident)
    assert mismatch["status"] == "not_contained" and mismatch["stop_reason"] == "incident_mismatch"
    assert coordinate(SEV1_TICKET, SEV1_DECISION, incident, rejected_incident)["stop_reason"] == "runbook_not_contained"


def test_diagnostics_for_overrides_and_mismatches():
    decision = dict(SEV1_DECISION, sla_minutes=99, ticket_id="T-999")
    declared = declare_incident(SEV1_TICKET, decision)
    codes = {item["code"] for item in declared["diagnostics"]}
    assert {"ONCALL_SLA_MISMATCH", "ONCALL_TICKET_MISMATCH"} <= codes
    assert declared["incident"]["sla_minutes"] == 15
    assert declared["stop_reason"] == "declared"


def test_configuration_bounds_and_step_cap():
    for option in (0, 2, 10, True, "5", 3.5):
        try:
            OnCallIncidentCommander(max_steps=option)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for max_steps={option!r}")
    agent = OnCallIncidentCommander(max_steps=5)
    result = agent.run(SEV1_TICKET, SEV1_DECISION)
    steps = result["runbook"]["steps"]
    assert len(steps) == 5
    assert [step["step_id"] for step in steps] == [
        "confirm_severity", "assign_roles", "draft_status_update", "schedule_next_update", "record_checkpoint"]
    assert result["status"] == "closed"
    assert run_agent(SEV1_TICKET, SEV1_DECISION) == run_agent(SEV1_TICKET, SEV1_DECISION)


def test_invalid_ticket_and_decision_raise_typed_errors():
    for bad in ({}, {"id": "T"}, {"id": "T", "subject": "s"}, {"id": "T", "subject": "s", "body": "  "}, "ticket", None):
        try:
            run_agent(bad, SEV1_DECISION)
        except TicketError:
            continue
        raise AssertionError(f"expected TicketError for {bad!r}")
    bad_decisions = (
        None, {}, {"category": "technical"}, {"category": "", "severity": "sev1", "queue": "oncall", "escalate": True},
        {"category": "technical", "severity": "sev9", "queue": "oncall", "escalate": True},
        {"category": "technical", "severity": "sev1", "queue": "vip", "escalate": True},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": "yes"},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "sla_minutes": 0},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "sla_minutes": True},
        {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True, "ticket_id": 7},
    )
    for bad in bad_decisions:
        try:
            declare_incident(SEV1_TICKET, bad)
        except DecisionError:
            continue
        raise AssertionError(f"expected DecisionError for {bad!r}")
    for bad_artifact in (None, "incident", []):
        try:
            contain(SEV1_TICKET, SEV1_DECISION, bad_artifact)
        except ArtifactError:
            continue
        raise AssertionError(f"expected ArtifactError for {bad_artifact!r}")
```

## Examples

```python
examples = [
    ({"id": "T-2001", "subject": "Checkout API outage",
      "body": "Production is down with a total outage and possible data loss."},
     {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True,
      "sla_minutes": 15, "ticket_id": "T-2001", "specialist": "example-oncall-agent"}),
    ({"id": "T-2002", "subject": "SSO login blocked",
      "body": "Customers cannot access the portal after an SSO change; urgent."},
     {"category": "account", "severity": "sev2", "queue": "oncall", "escalate": True,
      "sla_minutes": 60, "ticket_id": "T-2002", "specialist": "example-oncall-agent"}),
    ({"id": "T-2003", "subject": "Feature request", "body": "Please add dark mode."},
     {"category": "feature-request", "severity": "sev4", "queue": "tier1", "escalate": False,
      "sla_minutes": 4320, "ticket_id": "T-2003", "specialist": "example-tier1-agent"}),
]

for ticket, decision in examples:
    result = run_agent(ticket, decision)
    print(explain(result))
    print("  steps:", [step["action"] for step in result["runbook"]["steps"]])
    print("  comms:", [item["at_minute"] for item in result["comms_plan"]["schedule"]])
    print("  handoff:", result["qa_handoff"].get("summary", "(none)"))
```

## Best Practices

- Run triage first and pass its decision unchanged; the incident agent validates
  the escalation contract instead of repairing a malformed route.
- Keep runbook templates short, tool-bound and exit-criterion driven. Every new
  step needs a declared read-only tool and a test proving it stays read-only.
- Express cadence, SLA and timeline offsets as relative constants so incident
  records remain reproducible in tests, replays and audits.
- Preserve the closing steps when capping runbooks so capped incidents still
  produce a status update, checkpoint and verifiable closure.
- Verify closure from artifact contents, never from the fact that `run()` was
  called; tampered runbooks, cadences or timelines must block closure.
- Hand quality review the full incident record and closure evidence rather than
  a prose summary so every finding can be reproduced.

## Common Anti-Patterns

- **Declaring an incident from a sev3/sev4 ticket.** On-call steps in only for
  sev1/sev2 escalations; routine tickets belong to tier 1 or tier 2.
- **Promoting a mismatched route.** A sev1 on `tier1` or `escalate: false` is a
  contract violation and must be rejected, not silently fixed.
- **Mutating production during planning.** Runbook steps are proposals with
  `mutates: false`; incident command never executes infrastructure changes.
- **Publishing status updates directly.** The agent drafts update text and
  schedules checkpoints; it does not publish or page customers.
- **Skipping closure verification.** Declaring success without checking runbook,
  communications and timeline evidence hides incomplete incidents.
- **Using wall-clock timestamps.** Absolute timestamps make replays
  non-deterministic and uncomparable across environments.
- **Inventing responders or root cause.** Roles use on-call functions, and
  status drafts avoid speculative cause.

## Performance Optimization Patterns

- Normalize the ticket and decision once per call and pass normalized mappings
  through validation helpers rather than re-parsing fields in each capability.
- Keep role, criteria and step templates as immutable module-level tuples so
  iteration order is stable and cheap to share.
- Select runbook steps with simple membership and substring checks; avoid
  regular expressions in the hot path.
- Cap steps before building event records so oversized runbooks never allocate
  unused timeline entries.
- Merge and sort the short timeline once in `run()` instead of sorting in each
  capability.
- Target under 50 ms per incident with no network, filesystem or clock calls;
  benchmark with a fixed corpus of sev1/sev2 tickets.

## Security Considerations

- Treat ticket text and decision fields as untrusted input; validate types and
  reject partial or malformed objects with typed errors.
- Never use `eval`, shell execution, dynamic imports or template rendering on
  ticket content or decision fields.
- Do not log ticket bodies or subject lines; diagnostics carry stable codes,
  field names and bounded incident titles only.
- Redact or omit customer identifiers other than the ticket id from timeline
  events and handoff payloads.
- Restrict runbook steps to the six declared read-only tools and enforce
  `mutates: false` both when building and when verifying closure.
- The agent declares filesystem read permission only and performs no writes,
  network calls, secret lookups or environment access.
- Re-validate artifact mappings in closure verification so tampered or stale
  artifacts cannot be reported as closed.

## Troubleshooting Guide

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `not_escalated` on a sev1 ticket | decision severity malformed or downgraded | re-run triage and pass sev1/sev2 on oncall |
| `invalid_queue` for sev1/sev2 | triage routed to tier1/tier2 or wrong queue string | apply the routing matrix: sev1/sev2 → oncall |
| `invalid_escalation` for sev1/sev2 | `escalate` is false or not a real boolean | pass a JSON boolean from triage |
| `DecisionError` | missing category/severity/queue or invalid SLA type | validate decision shape before handoff |
| `closure_blocked` after run | closure criteria were checked against tampered artifacts | inspect `closure.verification.failures` |
| `incident_mismatch` in contain/coordinate | incident artifact belongs to a different ticket or severity | pass the incident returned by `declare_incident` |
| `ConfigurationError` for max_steps | cap outside 3–9 or boolean | pass an integer between 3 and 9 |
| Unexpected `TicketError` | caller sent an empty or partial ticket | validate ticket `id`, `subject`, `body` at ingress |

## Quick Reference Card

- One ticket and one decision in; one incident record or explicit rejection out.
- Eligible only when `severity` is `sev1`/`sev2`, `queue` is `oncall` and
  `escalate` is `true`.
- Rejection order: `not_escalated` → `invalid_queue` → `invalid_escalation`.
- SLA: 15 min sev1, 60 min sev2. Comms cadence: 15 min sev1, 30 min sev2.
- Runbook steps are ordered, capped 3–9, read-only, with owners and exit criteria.
- Closure requires five criteria; failures return `closure_blocked`.
- Handoff target is `example-qa-agent` with incident, runbook, timeline,
  comms plan and closure evidence.
- Deterministic, offline, stdlib-only, read-only; no network or model calls.

## References

- [MAM Specification](../../../plan-doc/full-mam.md)
- [Agent templates](../../../templates/agent/)
- [Support Triage Agent](./agent.mam)
- [Tier 1 Resolution Agent](./tier1-agent.mam)
- [Tier 2 Technical Investigator](./tier2-agent.mam)
- [Quality Review Agent](./qa-agent.mam)
- [Agent system composition](../system.mam)
- [Support incident command reference](https://github.com/tcp-ecosystem/awesome-mam)
