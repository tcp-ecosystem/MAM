---
# MAM Metadata
id: example-incident-team
name: Incident Response Team
version: 2.0.0
type: team

author: MAM Team

description: >
  An incident response team that assigns commander, triage, communications
  and scribe roles by severity, builds a clock-injected response plan with SLA
  checkpoints and read-only actions, packages an incident handoff and produces
  an auditable post-incident report with structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - team
  - incident

dependencies: []

capabilities:
  - assign_roles
  - handoff_incident
  - coordinate_response
  - incident_report

permissions:
  filesystem:
    - read
---

# Incident Response Team

## Purpose

Incident Response Team turns a declared incident into an auditable response
package. The `incident_commander` leads and owns severity, handoff and report;
`triage_engineer` diagnoses impact and proposes read-only actions;
`communications_lead` owns updates and cadence; `scribe` records evidence.
Smaller incidents use fewer roles, chosen by severity rather than preference.

All timing derives from an injected `clock`, so SLA targets, due timestamps and
overdue checks are reproducible and never read the wall clock. There are no
network calls, paging, infrastructure changes or filesystem writes; every stage
emits a frozen `HandoffRecord` and stable diagnostic codes for replay.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| incident | object | Yes | Declared incident with `id`, `title`, `service`, `summary`, `severity` and optional `detected_at`, `category`, `signals` |
| clock | callable | No | Injected zero-argument clock returning an aware `datetime`; defaults to a fixed UTC epoch |
| roster | object | No | Partial mapping of response role to owner handle; overrides default owners |
| recipient | string | No | Handoff recipient handle, defaults to `oncall_leadership` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `assigned`, `coordinated`, `handed_off` or `complete` |
| assignments | list | Role records with owner, responsibility, reporting line and lead flag |
| checkpoints | list | Ordered response checkpoints with phase, offset, owner and due timestamp |
| actions | list | Read-only response actions derived from severity and signals |
| handoff | object | Structured `HandoffRecord` with sender, receiver, kind, payload and timestamp |
| report | object | Final report with metrics, timeline, roles, handoff summary and diagnostics |
| diagnostics | list | Stable validation, SLA and outcome records |

## Team Shape

| Role | Lead | Reports To | Responsibility |
|------|------|------------|----------------|
| `incident_commander` | Yes | `engineering_leadership` | Owns severity validation, coordination, handoff and report |
| `triage_engineer` | No | `incident_commander` | Diagnoses impact, selects containment and runs checkpoints |
| `communications_lead` | No | `incident_commander` | Owns audience updates and severity-based status cadence |
| `scribe` | No | `incident_commander` | Records timeline, decisions, actions and handoff evidence |

Severity determines role count: `sev1` four roles, `sev2` three (`incident_commander`,
`triage_engineer`, `communications_lead`), `sev3` two, `sev4` commander only.
Owners must be distinct non-empty handles; handoffs travel to an explicit recipient.

### Delegation Order

1. `assign_roles` validates severity and roster, then emits `assign_roles` to the response team.
2. `coordinate_response` consumes the role artifact and emits `coordinate_response`.
3. `handoff_incident` verifies both artifacts and emits `incident_handoff` to the recipient.
4. `incident_report` validates the full chain and returns metrics and diagnostics.

## Capabilities

### assign_roles

`assign_roles(incident, clock=None, roster=None)` validates fields and severity,
merges roster overrides, checks required roles have distinct owners and returns
ordered `RoleAssignment` records, reporting lines and a handoff. Bad incidents
raise `IncidentInputError`; bad roster or duplicate owners raise `ConfigurationError`.

### coordinate_response

`coordinate_response(incident, role_result, clock=None)` rejects mismatched or
incomplete role artifacts, then builds severity checkpoints (`due_at = now +
offset`), a status cadence and read-only actions. Signals add evidence
preservation, access restriction, credential protection, billing pause or
stabilization steps; returns checkpoints, actions, communications and handoff.

### handoff_incident

`handoff_incident(incident, role_result, response_result, clock=None,
recipient="oncall_leadership")` verifies artifact identity and status, builds a
summary with open actions and overdue count, and returns a `HandoffRecord` from
`incident_commander` to the recipient. Blank recipients raise
`IncidentInputError`; tampered artifacts raise `ArtifactError`.

### incident_report

`incident_report(incident, role_result, response_result, handoff_result,
clock=None)` verifies the full chain, computes elapsed minutes from
`detected_at` or the clock, marks overdue checkpoints (`due_at < now`), counts
roles and actions, and returns the report plus SLA diagnostics.

## Rules

- `severity` must be `sev1`, `sev2`, `sev3` or `sev4`; otherwise raise `IncidentInputError`.
- Required roles are fixed by severity; missing or duplicate owners raise `ConfigurationError`.
- Every checkpoint and action is read-only with an owner and injected-clock due timestamp.
- Artifacts must agree on `incident_id`, severity and status; mismatches raise `ArtifactError`.
- Handoff recipients must be non-empty; payloads carry no customer bodies or secrets.
- Reports mark checkpoints overdue when `due_at < now` and clamp elapsed at zero.
- No capability reads the wall clock, network, environment or filesystem.

## Workflow

```mermaid
flowchart TD
    A[incident] --> B[validate fields and severity]
    B --> C[assign required roles from roster]
    C --> D{owners distinct and complete}
    D -->|no| E[raise configuration error]
    D -->|yes| F[emit assign_roles handoff]
    F --> G[build clock checkpoints and signal actions]
    G --> H[emit coordinate_response handoff]
    H --> I[verify artifacts and package handoff]
    I --> J[verify chain, compute metrics, return report]
```

## Python

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional, Tuple
SEVERITIES = ("sev1", "sev2", "sev3", "sev4")
SLA_MINUTES = {"sev1": 15, "sev2": 60, "sev3": 240, "sev4": 1440}
CHECKPOINT_OFFSETS = {
    "sev1": (("ack", 0), ("status", 15), ("mitigate", 60), ("review", 1440)),
    "sev2": (("ack", 0), ("status", 30), ("mitigate", 120), ("review", 1440)),
    "sev3": (("ack", 0), ("status", 120), ("mitigate", 480), ("review", 2880)),
    "sev4": (("ack", 0), ("status", 480), ("mitigate", 1440), ("review", 4320)),
}
REQUIRED_ROLES = {
    "sev1": ("incident_commander", "triage_engineer", "communications_lead", "scribe"),
    "sev2": ("incident_commander", "triage_engineer", "communications_lead"),
    "sev3": ("incident_commander", "triage_engineer"),
    "sev4": ("incident_commander",),
}
ROLE_DETAILS = {
    "incident_commander": ("Owns severity validation, coordination, handoff and report", "engineering_leadership"),
    "triage_engineer": ("Diagnoses impact, selects containment and runs checkpoints", "incident_commander"),
    "communications_lead": ("Owns audience updates and status cadence", "incident_commander"),
    "scribe": ("Records timeline, decisions and handoff evidence", "incident_commander"),
}
DEFAULT_ROSTER = {"incident_commander": "ic.oncall", "triage_engineer": "triage.oncall",
                  "communications_lead": "comms.oncall", "scribe": "scribe.oncall"}
PHASE_OWNER = {"ack": "triage_engineer", "status": "communications_lead",
               "mitigate": "triage_engineer", "review": "incident_commander"}
FIXED_EPOCH = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
class IncidentError(ValueError):
    """Base error for incident response contract violations."""
class IncidentInputError(IncidentError):
    """Raised when the incident or recipient input is malformed."""
class ConfigurationError(IncidentError):
    """Raised when roster or role configuration is invalid."""
class ArtifactError(IncidentError):
    """Raised when a prior incident artifact is missing or inconsistent."""
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation, SLA or outcome record."""
    code: str
    severity: str
    message: str
    field: str = ""
    def to_dict(self) -> Dict[str, str]:
        """Return a plain dictionary representation."""
        return {"code": self.code, "severity": self.severity,
                "message": self.message, "field": self.field}
@dataclass(frozen=True)
class RoleAssignment:
    """One responder role bound to a unique owner handle."""
    role: str
    owner: str
    responsibility: str
    reports_to: str
    lead: bool = False
    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return dict(role=self.role, owner=self.owner, responsibility=self.responsibility,
                    reports_to=self.reports_to, lead=self.lead)
@dataclass(frozen=True)
class HandoffRecord:
    """Immutable record of an artifact passed to another owner."""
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
    """Resolve an injected clock to an aware UTC timestamp."""
    value = (clock or (lambda: FIXED_EPOCH))()
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ConfigurationError("clock must return a timezone-aware datetime")
    return value.astimezone(timezone.utc)
def _iso(value: datetime) -> str:
    """Format an aware UTC datetime deterministically."""
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
def _parse_iso(value: Any, field: str) -> datetime:
    """Parse an ISO-8601 timestamp into aware UTC."""
    if not isinstance(value, str) or not value.strip():
        raise IncidentInputError(f"{field} must be a non-empty ISO timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise IncidentInputError(f"{field} is not a valid ISO timestamp") from exc
    return (parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None
            else parsed).astimezone(timezone.utc)
def validate_incident(incident: Any) -> Dict[str, Any]:
    """Validate and normalize an incident mapping."""
    if not isinstance(incident, Mapping):
        raise IncidentInputError("incident must be a mapping")
    for field in ("id", "title", "service", "summary", "severity"):
        value = incident.get(field)
        if not isinstance(value, str) or not value.strip():
            raise IncidentInputError(f"incident.{field} must be a non-empty string")
    severity = incident["severity"].strip().lower()
    if severity not in SEVERITIES:
        raise IncidentInputError(f"incident.severity must be one of {', '.join(SEVERITIES)}")
    signals_raw = incident.get("signals", [])
    if not isinstance(signals_raw, (list, tuple)) or not all(isinstance(s, str) for s in signals_raw):
        raise IncidentInputError("incident.signals must be a list of strings")
    detected = incident.get("detected_at")
    detected_iso = _iso(_parse_iso(detected, "incident.detected_at")) if detected is not None else ""
    category = incident.get("category", "general")
    if not isinstance(category, str) or not category.strip():
        raise IncidentInputError("incident.category must be a non-empty string")
    return {"id": incident["id"].strip(), "title": incident["title"].strip(),
            "service": incident["service"].strip(), "summary": incident["summary"].strip(),
            "severity": severity, "category": category.strip().lower(),
            "signals": [s.strip().lower() for s in signals_raw if s.strip()],
            "detected_at": detected_iso}
def _require_artifact(artifact: Any, name: str) -> Dict[str, Any]:
    """Ensure an artifact is a non-empty mapping."""
    if not isinstance(artifact, Mapping) or not artifact:
        raise ArtifactError(f"{name} must be a non-empty artifact mapping")
    return dict(artifact)
def _diag(code: str, severity: str, message: str, field: str) -> Dict[str, str]:
    """Create a diagnostic dictionary."""
    return Diagnostic(code, severity, message, field).to_dict()
def assign_roles(incident: Mapping[str, Any],
                 clock: Optional[Callable[[], datetime]] = None,
                 roster: Optional[Mapping[str, str]] = None) -> Dict[str, Any]:
    """Assign severity-required roles with unique owners and a handoff."""
    norm = validate_incident(incident)
    now = _now(clock)
    merged = dict(DEFAULT_ROSTER)
    if roster is not None:
        if not isinstance(roster, Mapping):
            raise ConfigurationError("roster must be a mapping of role to owner")
        for role, owner in roster.items():
            if role not in ROLE_DETAILS:
                raise ConfigurationError(f"unknown roster role: {role!r}")
            if not isinstance(owner, str) or not owner.strip():
                raise ConfigurationError(f"roster owner for {role!r} must be non-empty")
            merged[role] = owner.strip()
    required = REQUIRED_ROLES[norm["severity"]]
    owners = [merged.get(role, "") for role in required]
    missing = [role for role, owner in zip(required, owners) if not owner]
    if missing:
        raise ConfigurationError(f"missing owners for roles: {', '.join(missing)}")
    if len(set(owners)) != len(owners):
        raise ConfigurationError("required roles must have distinct owners")
    assignments = []
    for role, owner in zip(required, owners):
        responsibility, reports_to = ROLE_DETAILS[role]
        assignments.append(RoleAssignment(role, owner, responsibility,
                                          reports_to, lead=(role == "incident_commander")))
    ts = _iso(now)
    handoff = HandoffRecord("incident_commander", "response_team", "assign_roles",
                            {"incident_id": norm["id"], "roles": list(required)}, ts)
    return {"status": "assigned", "incident_id": norm["id"], "severity": norm["severity"],
            "assigned_at": ts, "lead": "incident_commander",
            "assignments": [item.to_dict() for item in assignments],
            "reporting_lines": [f"{a.role} -> {a.reports_to}" for a in assignments],
            "required_roles": list(required), "handoff": handoff.to_dict(),
            "diagnostics": [_diag("INCIDENT_ROLES_ASSIGNED", "info",
                                  f"Assigned {len(assignments)} role(s).", "assignments")]}
def _action_plan(norm: Dict[str, Any], now: datetime) -> List[Dict[str, Any]]:
    """Build read-only response actions from severity, category and signals."""
    specs: List[Tuple[str, str, str, int]] = [
        ("confirm_impact", "triage_engineer", f"Confirm impact on {norm['service']}", 0),
        ("draft_status_update", "communications_lead", "Draft an initial status note", 10),
    ]
    signals = set(norm["signals"])
    if signals & {"data_loss", "breach", "leak", "corruption"}:
        specs.append(("preserve_evidence", "scribe", "Preserve logs and evidence", 5))
        specs.append(("restrict_access", "triage_engineer", "Propose access restriction", 15))
    if norm["category"] in ("security", "account") or "breach" in signals:
        specs.append(("protect_credentials", "triage_engineer", "Rotate exposed credentials", 20))
    if norm["category"] == "billing" or "billing_error" in signals:
        specs.append(("pause_billing", "triage_engineer", "Pause billing mutations", 15))
    if norm["severity"] in ("sev1", "sev2"):
        specs.append(("stabilize_service", "triage_engineer", "Apply stabilization runbook", 30))
    specs.append(("record_checkpoint", "scribe", "Record decisions and evidence", 45))
    return [{"order": i + 1, "action_id": aid, "owner": owner, "detail": detail,
             "due_at": _iso(now + timedelta(minutes=offset)), "mutates": False,
             "status": "pending"} for i, (aid, owner, detail, offset) in enumerate(specs)]
def coordinate_response(incident: Mapping[str, Any], role_result: Mapping[str, Any],
                        clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Build clock-based checkpoints, communications and read-only actions."""
    norm = validate_incident(incident)
    roles = _require_artifact(role_result, "role_result")
    if (roles.get("incident_id") != norm["id"] or roles.get("status") != "assigned"
            or roles.get("severity") != norm["severity"]):
        raise ArtifactError("role_result does not match the incident or is not assigned")
    if not isinstance(roles.get("assignments"), list) or not roles["assignments"]:
        raise ArtifactError("role_result must contain role assignments")
    now = _now(clock)
    severity = norm["severity"]
    checkpoints = []
    for index, (phase, offset) in enumerate(CHECKPOINT_OFFSETS[severity]):
        checkpoints.append({"sequence": index + 1, "phase": phase, "offset_minutes": offset,
                            "owner": PHASE_OWNER[phase],
                            "due_at": _iso(now + timedelta(minutes=offset)),
                            "status": "pending"})
    next_checkpoint = next((c for c in checkpoints if c["offset_minutes"] > 0), checkpoints[-1])
    status_offsets = [off for phase, off in CHECKPOINT_OFFSETS[severity] if phase == "status"]
    cadence = status_offsets[0] if status_offsets else SLA_MINUTES[severity]
    actions = _action_plan(norm, now)
    ts = _iso(now)
    handoff = HandoffRecord("incident_commander", "response_team", "coordinate_response",
                            {"incident_id": norm["id"], "checkpoint_count": len(checkpoints),
                             "action_count": len(actions)}, ts)
    communications = {"cadence_minutes": cadence, "owner": "communications_lead",
                      "audiences": ["engineering", "support", "customers"],
                      "initial_update_due_at": _iso(now + timedelta(minutes=10))}
    return {"status": "coordinated", "incident_id": norm["id"], "severity": severity,
            "coordinated_at": ts, "sla_minutes": SLA_MINUTES[severity],
            "checkpoints": checkpoints, "actions": actions, "communications": communications,
            "next_checkpoint": next_checkpoint, "handoff": handoff.to_dict(),
            "diagnostics": [_diag("INCIDENT_RESPONSE_COORDINATED", "info",
                                  "Response plan coordinated.", "checkpoints")]}
def handoff_incident(incident: Mapping[str, Any], role_result: Mapping[str, Any],
                     response_result: Mapping[str, Any],
                     clock: Optional[Callable[[], datetime]] = None,
                     recipient: str = "oncall_leadership") -> Dict[str, Any]:
    """Verify artifacts and package a structured incident handoff."""
    norm = validate_incident(incident)
    if not isinstance(recipient, str) or not recipient.strip():
        raise IncidentInputError("recipient must be a non-empty string")
    roles = _require_artifact(role_result, "role_result")
    response = _require_artifact(response_result, "response_result")
    if roles.get("incident_id") != norm["id"] or roles.get("status") != "assigned":
        raise ArtifactError("role_result does not match the incident")
    if response.get("incident_id") != norm["id"] or response.get("status") != "coordinated":
        raise ArtifactError("response_result does not match the incident")
    checkpoints, actions = response.get("checkpoints"), response.get("actions")
    if not isinstance(checkpoints, list) or not checkpoints or not isinstance(actions, list):
        raise ArtifactError("response_result is missing checkpoints or actions")
    now = _now(clock)
    ts = _iso(now)
    overdue = sum(1 for item in checkpoints
                  if _parse_iso(item.get("due_at"), "checkpoint.due_at") < now)
    open_actions = [a.get("action_id") for a in actions if a.get("status") == "pending"]
    summary = (f"{norm['severity'].upper()} {norm['id']} on {norm['service']}: "
               f"{len(roles.get('assignments', []))} roles, {len(open_actions)} open actions, "
               f"{overdue} checkpoint(s) overdue")
    record = HandoffRecord("incident_commander", recipient.strip(), "incident_handoff",
                           {"incident_id": norm["id"], "severity": norm["severity"],
                            "service": norm["service"], "summary": summary,
                            "open_actions": open_actions, "overdue_checkpoints": overdue,
                            "artifacts": ["role_result", "response_result"]}, ts)
    return {"status": "handed_off", "incident_id": norm["id"], "recipient": recipient.strip(),
            "handed_off_at": ts, "summary": summary, "open_actions": open_actions,
            "overdue_checkpoints": overdue, "handoff": record.to_dict(),
            "diagnostics": [_diag("INCIDENT_HANDED_OFF", "info",
                                  f"Incident handed off to {recipient.strip()}.", "recipient")]}
def incident_report(incident: Mapping[str, Any], role_result: Mapping[str, Any],
                    response_result: Mapping[str, Any], handoff_result: Mapping[str, Any],
                    clock: Optional[Callable[[], datetime]] = None) -> Dict[str, Any]:
    """Validate the artifact chain and build the final incident report."""
    norm = validate_incident(incident)
    roles = _require_artifact(role_result, "role_result")
    response = _require_artifact(response_result, "response_result")
    handoff = _require_artifact(handoff_result, "handoff_result")
    if roles.get("incident_id") != norm["id"] or roles.get("status") != "assigned":
        raise ArtifactError("role_result does not match the incident")
    if response.get("incident_id") != norm["id"] or response.get("status") != "coordinated":
        raise ArtifactError("response_result does not match the incident")
    if handoff.get("incident_id") != norm["id"] or handoff.get("status") != "handed_off":
        raise ArtifactError("handoff_result does not match the incident")
    checkpoints, actions = response.get("checkpoints"), response.get("actions")
    if not isinstance(checkpoints, list) or not checkpoints or not isinstance(actions, list):
        raise ArtifactError("response_result is missing checkpoints or actions")
    now = _now(clock)
    detected = _parse_iso(norm["detected_at"], "incident.detected_at") if norm["detected_at"] else now
    elapsed = max(0, int((now - detected).total_seconds() // 60))
    timeline, overdue = [], 0
    for item in checkpoints:
        is_overdue = _parse_iso(item.get("due_at"), "checkpoint.due_at") < now
        overdue += 1 if is_overdue else 0
        timeline.append({"sequence": item.get("sequence"), "phase": item.get("phase"),
                         "owner": item.get("owner"), "due_at": item.get("due_at"),
                         "overdue": is_overdue})
    within_sla = elapsed <= SLA_MINUTES[norm["severity"]]
    diagnostics = [_diag("INCIDENT_REPORT_GENERATED", "info",
                         f"Report generated for {norm['id']}.", "report")]
    if not within_sla:
        diagnostics.append(_diag("INCIDENT_SLA_BREACHED", "warning",
                                 f"Elapsed {elapsed} minutes exceeds SLA target.", "elapsed_minutes"))
    if overdue:
        diagnostics.append(_diag("INCIDENT_CHECKPOINTS_OVERDUE", "warning",
                                 f"{overdue} checkpoint(s) are past due.", "checkpoints"))
    metrics = {"elapsed_minutes": elapsed, "sla_minutes": SLA_MINUTES[norm["severity"]],
               "within_sla": within_sla, "overdue_checkpoints": overdue,
               "role_count": len(roles.get("assignments", [])),
               "checkpoint_count": len(checkpoints), "action_count": len(actions)}
    report = {"report_id": f"RPT-{norm['id']}", "incident_id": norm["id"],
              "title": norm["title"], "service": norm["service"], "severity": norm["severity"],
              "generated_at": _iso(now), "lead": roles.get("lead", "incident_commander"),
              "recipient": handoff.get("recipient", ""), "metrics": metrics,
              "timeline": timeline, "summary": handoff.get("summary", ""),
              "diagnostics": diagnostics}
    return {"status": "complete", "incident_id": norm["id"], "report": report,
            "diagnostics": diagnostics}
def run_incident_response(incident: Mapping[str, Any],
                          clock: Optional[Callable[[], datetime]] = None,
                          roster: Optional[Mapping[str, str]] = None,
                          recipient: str = "oncall_leadership") -> Dict[str, Any]:
    """Run role assignment, coordination, handoff and reporting in order."""
    roles = assign_roles(incident, clock=clock, roster=roster)
    response = coordinate_response(incident, roles, clock=clock)
    handoff = handoff_incident(incident, roles, response, clock=clock, recipient=recipient)
    report = incident_report(incident, roles, response, handoff, clock=clock)
    return {"status": "complete", "incident": validate_incident(incident), "roles": roles,
            "response": response, "handoff": handoff, "report": report,
            "diagnostics": report["diagnostics"]}
```

## Tests

```python
from datetime import datetime, timezone
SEV1 = {"id": "INC-100", "title": "Checkout outage", "service": "checkout",
        "summary": "Checkout requests fail with 503 errors for all customers.",
        "severity": "sev1", "category": "technical", "signals": ["data_loss"],
        "detected_at": "2026-02-01T10:00:00Z"}
SEV4 = {"id": "INC-404", "title": "Docs typo", "service": "docs",
        "summary": "A documentation page has a broken link.", "severity": "sev4"}
def test_assign_roles_scales_with_severity_and_reporting():
    now = datetime(2026, 2, 1, 10, 5, tzinfo=timezone.utc)
    result = assign_roles(SEV1, clock=lambda: now)
    assert result["status"] == "assigned" and result["lead"] == "incident_commander"
    roles = [item["role"] for item in result["assignments"]]
    assert roles == ["incident_commander", "triage_engineer", "communications_lead", "scribe"]
    assert result["assignments"][0]["reports_to"] == "engineering_leadership"
    assert all(i["reports_to"] == "incident_commander" for i in result["assignments"][1:])
    assert result["assigned_at"] == "2026-02-01T10:05:00Z"
    assert result["handoff"]["kind"] == "assign_roles"
    small = assign_roles(SEV4, clock=lambda: now)
    assert [i["role"] for i in small["assignments"]] == ["incident_commander"]
    assert any(d["code"] == "INCIDENT_ROLES_ASSIGNED" for d in result["diagnostics"])
def test_invalid_incident_and_configuration_errors():
    bad_incidents = [None, "incident", {}, {"id": "I", "title": "t", "service": "s",
                                             "summary": "x", "severity": "sev9"},
                     dict(SEV4, id=" "), dict(SEV4, signals="data_loss"),
                     dict(SEV4, detected_at="not-a-timestamp")]
    for bad in bad_incidents:
        try:
            assign_roles(bad)
        except IncidentInputError:
            continue
        raise AssertionError(f"expected IncidentInputError for {bad!r}")
    for roster, clock in (({"scribe": "ic.oncall"}, None),
                          ({"unknown_role": "someone"}, None),
                          (None, lambda: datetime(2026, 1, 1, 0, 0))):
        try:
            assign_roles(SEV1, clock=clock, roster=roster)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for {roster!r}")
def test_coordinate_uses_injected_clock_and_signal_actions():
    now = datetime(2026, 2, 1, 10, 5, tzinfo=timezone.utc)
    roles = assign_roles(SEV1, clock=lambda: now)
    response = coordinate_response(SEV1, roles, clock=lambda: now)
    assert response["status"] == "coordinated" and response["sla_minutes"] == 15
    assert [c["phase"] for c in response["checkpoints"]] == ["ack", "status", "mitigate", "review"]
    assert [c["due_at"] for c in response["checkpoints"][:2]] == [
        "2026-02-01T10:05:00Z", "2026-02-01T10:20:00Z"]
    assert response["next_checkpoint"]["offset_minutes"] == 15
    assert response["communications"]["cadence_minutes"] == 15
    action_ids = [a["action_id"] for a in response["actions"]]
    assert "preserve_evidence" in action_ids and "restrict_access" in action_ids
    assert "protect_credentials" not in action_ids
    assert all(a["mutates"] is False for a in response["actions"])
    assert [a["order"] for a in response["actions"]] == list(range(1, len(action_ids) + 1))
    assert response["handoff"]["kind"] == "coordinate_response"
def test_artifact_mismatches_raise_and_handoff_validates_recipient():
    now = datetime(2026, 2, 1, 10, 5, tzinfo=timezone.utc)
    roles = assign_roles(SEV1, clock=lambda: now)
    response = coordinate_response(SEV1, roles, clock=lambda: now)
    for bad_roles, bad_response in ((dict(roles, status="new"), response),
                                    (roles, dict(response, incident_id="INC-999")),
                                    (roles, dict(response, checkpoints=[]))):
        try:
            handoff_incident(SEV1, bad_roles, bad_response, clock=lambda: now)
        except ArtifactError:
            continue
        raise AssertionError("artifact mismatch must raise ArtifactError")
    for call in (lambda: coordinate_response(SEV1, dict(roles, severity="sev2"), clock=lambda: now),
                 lambda: handoff_incident(SEV1, roles, response, clock=lambda: now, recipient="  ")):
        try:
            call()
        except (ArtifactError, IncidentInputError):
            continue
        raise AssertionError("invalid artifact or recipient must raise")
def test_handoff_and_report_metrics_with_clock_advance():
    start = datetime(2026, 2, 1, 10, 5, tzinfo=timezone.utc)
    roles = assign_roles(SEV1, clock=lambda: start)
    response = coordinate_response(SEV1, roles, clock=lambda: start)
    handoff = handoff_incident(SEV1, roles, response, clock=lambda: start,
                               recipient="day_shift_lead")
    assert handoff["status"] == "handed_off"
    assert handoff["handoff"]["sender"] == "incident_commander"
    assert handoff["handoff"]["receiver"] == "day_shift_lead"
    assert handoff["handoff"]["kind"] == "incident_handoff"
    assert "INC-100" in handoff["summary"] and handoff["overdue_checkpoints"] == 0
    later = datetime(2026, 2, 1, 10, 35, tzinfo=timezone.utc)
    report = incident_report(SEV1, roles, response, handoff, clock=lambda: later)
    metrics = report["report"]["metrics"]
    assert report["status"] == "complete" and report["report"]["report_id"] == "RPT-INC-100"
    assert metrics["elapsed_minutes"] == 35 and metrics["within_sla"] is False
    assert metrics["overdue_checkpoints"] == 2
    assert metrics["role_count"] == 4 and metrics["action_count"] == len(response["actions"])
    codes = {d["code"] for d in report["diagnostics"]}
    assert {"INCIDENT_REPORT_GENERATED", "INCIDENT_SLA_BREACHED",
            "INCIDENT_CHECKPOINTS_OVERDUE"} <= codes
    assert [e["overdue"] for e in report["report"]["timeline"]][:2] == [True, True]
    try:
        incident_report(SEV1, roles, response, dict(handoff, status="draft"),
                        clock=lambda: later)
    except ArtifactError:
        return
    raise AssertionError("tampered handoff must be rejected")
def test_full_run_is_deterministic_and_sev4_is_lightweight():
    clock = lambda: datetime(2026, 2, 1, 10, 5, tzinfo=timezone.utc)
    first = run_incident_response(SEV1, clock=clock)
    assert first == run_incident_response(SEV1, clock=clock)
    assert set(first) >= {"roles", "response", "handoff", "report"}
    small = run_incident_response(SEV4, clock=clock)
    assert len(small["roles"]["assignments"]) == 1
    assert small["response"]["sla_minutes"] == 1440
    assert small["response"]["communications"]["cadence_minutes"] == 480
    assert small["handoff"]["handoff"]["receiver"] == "oncall_leadership"
    assert small["report"]["report"]["metrics"]["within_sla"] is True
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
SEV1_EXAMPLE = {"id": "INC-2001", "title": "Payments unavailable", "service": "payments",
    "summary": "Payment authorization is failing across regions.", "severity": "sev1",
    "category": "technical", "signals": ["data_loss"], "detected_at": "2026-03-10T08:00:00Z"}
SEV3_EXAMPLE = {"id": "INC-2002", "title": "Search latency elevated", "service": "search",
    "summary": "Search p95 latency is three times the baseline.", "severity": "sev3",
    "category": "performance", "signals": [], "detected_at": "2026-03-10T08:00:00Z"}
start = datetime(2026, 3, 10, 8, 5, tzinfo=timezone.utc)
for incident in (SEV1_EXAMPLE, SEV3_EXAMPLE):
    outcome = run_incident_response(incident, clock=lambda: start)
    print(outcome["status"], incident["id"], outcome["roles"]["required_roles"])
    print("  actions:", [a["action_id"] for a in outcome["response"]["actions"]])
    print("  handoff:", outcome["handoff"]["summary"], "| sla:", outcome["report"]["report"]["metrics"])
roles = assign_roles(SEV1_EXAMPLE, clock=lambda: start)
response = coordinate_response(SEV1_EXAMPLE, roles, clock=lambda: start)
handoff = handoff_incident(SEV1_EXAMPLE, roles, response, clock=lambda: start,
                           recipient="incident_review")
print("report:", incident_report(SEV1_EXAMPLE, roles, response, handoff,
                                 clock=lambda: start)["report"]["report_id"])
```

## Conformance

| Requirement | Evidence |
|-------------|----------|
| Identity | id `example-incident-team`, name `Incident Response Team`, type `team` |
| Capabilities | `assign_roles`, `handoff_incident`, `coordinate_response`, `incident_report` |
| Team shape | Explicit lead, reporting lines, severity roles and handoff sender |
| Timing | Checkpoints and SLA checks use only the injected clock |
| Pure execution | Stdlib-only, offline, read-only, no filesystem or network side effects |
| Validation | 0 errors, 0 warnings, 0 info; tests cover valid, invalid and tampered inputs |

## Failure Modes

| Failure | Detection | Behavior |
|---------|-----------|----------|
| Missing field, bad severity or timestamp | Input validation | Raises `IncidentInputError` |
| Duplicate or missing owners, bad clock, bad artifact | Roster, clock and artifact checks | Raises `ConfigurationError` or `ArtifactError` |
| SLA or checkpoint breach | Report metric comparison | Warning diagnostics, report still complete |

## Quick Reference

- Module: `example-incident-team` — Incident Response Team — `team` — `2.0.0`; lead `incident_commander`.
- Roles: sev1 four, sev2 three, sev3 two, sev4 one; owners must be distinct.
- SLA: sev1 15m, sev2 60m, sev3 240m, sev4 1440m; `assign_roles`, `coordinate_response`, `handoff_incident`, `incident_report`.

## Related Modules

- [Research Team](./team.mam) — reusable team handoff and transcript pattern.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Incident Command System overview](https://www.fema.gov/emergency-managers/nims/components)
