---
# MAM Metadata
id: example-approval-system
name: Approval Workflow System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes request submission, threshold-selected multi-stage decisions, SLA
  escalation, and audit reporting into one deterministic approval workflow with
  role authorization, injected clock deadlines, idempotent decisions, and an
  append-only audit log.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - approval
  - composition

dependencies: []

capabilities:
  - submit_request
  - decide_request
  - escalate_request
  - approval_report

permissions:
  filesystem:
    - read
---

# Approval Workflow System

## Purpose

Approval is a sequence of timed, authorized decisions rather than a single yes or no. This system wires four
cooperating parts around one in-memory `ApprovalLedger`: `submit_request` validates a request, selects stages by
amount threshold, and activates the first stage with an SLA deadline, `decide_request` enforces stage and role
authorization before advancing or closing the request, `escalate_request` handles overdue stages by switching
the role and extending the deadline, and `approval_report` summarizes statuses, amounts, overdue work,
escalations, and the audit log.

The system owns the policy-to-stage wiring, ordering, and the append-only audit trail. Deadlines are computed
exclusively from the injected clock, never from wall time, so SLA boundaries, late decisions, and escalation
rules are reproducible in tests. All state is pure in-memory data with no network, filesystem, process, or
random side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| request_id | string | Yes | Unique request identifier; drives submission idempotency |
| requester | string | Yes | Non-empty requester label, recorded as audit actor |
| title | string | No | Non-empty title; defaults to the request id |
| category | string | No | Non-empty category label; defaults to `general` |
| amount_cents | integer | Yes | Non-negative integer amount used for threshold stage selection |
| policy | object | Ledger config | Stages with `name`, `role`, `min_amount_cents`, `sla_hours`, optional `escalation_role`; plus escalation defaults |
| decision_id | string | Decision only | Unique decision identifier; drives decision idempotency |
| stage | string | Decision only | Name of the stage being decided, must match the current stage |
| actor / role | string | Decision only | Non-empty actor label and role that must match the stage role |
| outcome | string | Decision only | `approve` or `reject` |
| comment | string | Reject only | Required non-empty reason for rejection; optional for approval |
| reason | string | Escalation only | Non-empty escalation reason |
| requested_by | string | Escalation no | Optional non-empty actor label for audit |
| clock | callable | No | Zero-argument callable returning a `datetime`; injected deadlines |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when submitted, recorded, escalated, or reported; false on refusal |
| status | string | `submitted`, `recorded`, `escalated`, `reported`, replay variants, or `rejected` |
| replayed | boolean | True when an idempotent submission or decision replay returned stored state |
| request | object | Request snapshot with status, current stage and role, stage states, deadlines, and decision ids |
| outcome | string | Decision outcome recorded by `decide_request` |
| from_role / to_role | string | Roles before and after an escalation |
| due_at | string or null | Extended deadline returned by escalation, or current stage deadline in the report |
| escalation_count | integer | Escalations applied to the escalated stage or request |
| ledger_sequence | integer or null | Audit sequence number produced by the accepted action |
| summary | object | Report counts, amount totals, overdue count, decision count, and audit size |
| requests / audit | list | Report rows per request and the append-only audit entries |

## Capabilities

### submit_request

Validate request fields, select every policy stage whose `min_amount_cents` is at or below the request amount,
activate the first selected stage with a deadline of `now + sla_hours`, and mark later stages as waiting.
Submissions are idempotent by request content; identical replays return `already_submitted`, while changed
content for the same id returns `REQUEST_CONFLICT`.

### decide_request

Validate the decision payload and authorize the actor role against the current pending stage, then record an
approval or rejection in the audit log. Approvals activate the next stage with a fresh deadline from the
injected clock or complete the request; rejections require a comment and close the request. Decisions are
idempotent by `decision_id`; identical replays return `already_recorded` without new audit entries, and changed
payloads return `DECISION_CONFLICT`.

### escalate_request

Escalate the current stage only when the injected clock has reached or passed its deadline and the stage
escalation budget is not exhausted. Escalation records the previous and new role, switches the stage role to its
escalation role, extends the deadline by `escalation_sla_hours`, increments counters, and appends an `escalated`
audit entry before a new authorized decision can be recorded.

### approval_report

Aggregate requests and audit data at a clock instant into deterministic totals: request count, status counts,
pending/approved/rejected amounts, escalated requests, escalation events, overdue pending count, decision count,
audit event count, per-request summaries, and the full audit log. Invalid ledgers or clocks return structured
diagnostics.

## Modules

| Module | Owns | Depends on | Capability |
|--------|------|------------|------------|
| `submission` | Request validation, threshold stage selection, first-stage activation, submit idempotency | nothing | `submit_request` |
| `decision` | Stage-role authorization, decisions, stage advancement, decision idempotency | `submission` | `decide_request` |
| `escalation` | Overdue SLA checks, role escalation, deadline extension, escalation limits | `decision` | `escalate_request` |
| `reporting` | Status, amount, overdue, escalation, and audit reporting | `escalation` | `approval_report` |

`PART_SPECS` declares the same names, capabilities, and requires chain. `build_approval_system` installs all
four parts; `validate_wiring` reports `ok`, `installed`, `missing`, and declared parts. `install` rejects
duplicate names, empty names, and non-callables.

## System Definition

- The system wires `submit_request -> decide_request -> escalate_request -> approval_report` over a single `ApprovalLedger`; the policy is validated and normalized once when the ledger is created.
- Stages are selected at submission time by `amount_cents >= min_amount_cents` in policy order; if no stage applies, submission is refused with `NO_APPLICABLE_STAGE`.
- Only one stage is pending at a time; all later stages are `waiting` with no deadline until the previous stage is approved and activates them.
- Stage deadlines are computed from the injected clock at activation: `activated_at + sla_hours`; after escalation the deadline becomes `escalated_at + escalation_sla_hours`.
- Every transition appends an audit entry with a strictly increasing `sequence`, type, request id, timestamp, actor, and details; replays and refusals never append audit entries.
- Decisions are allowed after the deadline but are marked `on_time = false`; escalation requires `now >= due_at` and is refused before the deadline with `NOT_OVERDUE`.
- Escalation switches the stage role permanently for that stage and is capped per stage by `max_escalations`; exceeding the cap returns `MAX_ESCALATIONS`.
- Request and ledger reads return defensive copies; caller input dictionaries and the original policy mapping are never mutated.
- Configuration misuse raises `ApprovalError`; request, decision, escalation, and report refusals return structured diagnostics with `ok = false`.

## Rules

- Policy validation requires at least one stage, unique non-empty stage names, non-empty roles, non-negative
  integer thresholds, positive integer stage SLAs, positive integer escalation SLA, non-negative integer
  escalation limit, and a non-empty escalation role; errors are reported as `INVALID_POLICY`, `INVALID_STAGES`,
  `INVALID_STAGE`, `INVALID_STAGE_NAME`, `DUPLICATE_STAGE`, `INVALID_ROLE`, `INVALID_THRESHOLD`, `INVALID_SLA`,
  or `INVALID_MAX_ESCALATIONS`.
- Requests require non-empty ids, requester, title, and category, and a non-negative integer amount; booleans are not accepted as amounts or thresholds.
- Decisions require a unique `decision_id`, matching request, current stage name, non-empty actor and role, and an outcome of `approve` or `reject`; rejection requires a non-empty comment.
- Role authorization compares the decision role with the current stage role after any escalation; stale roles and later-stage decisions are refused with `ROLE_NOT_AUTHORIZED` and `STAGE_MISMATCH`.
- A closed or completed request refuses further decisions and escalations with `REQUEST_CLOSED`; a wrong-stage decision does not consume its `decision_id`.
- Escalation at exactly the deadline is overdue; a decision at exactly the deadline is still on time. Both comparisons use the injected clock.
- Report overdue detection uses `now >= current_due_at` for pending requests and reports the exact `generated_at` clock instant.
- All amounts are integer cents; no float is used and no wall clock is read when a clock is injected.

## Workflow

```mermaid
flowchart TD
    A[request arrives] --> B[submit_request]
    B --> C{valid, unique, applicable stage}
    C -->|no| R1[rejected at submit_request]
    C -->|yes| D[activate first stage with SLA deadline]
    D --> E{deadline reached}
    E -->|yes| F[escalate_request]
    F --> G{budget available}
    G -->|no| R2[rejected MAX_ESCALATIONS]
    G -->|yes| H[switch role and extend deadline]
    H --> E
    E -->|no| I[decide_request]
    I --> J{authorized and valid}
    J -->|no| R3[rejected with diagnostic]
    J -->|reject| K[request rejected and closed]
    J -->|approve| L{more stages waiting}
    L -->|yes| M[activate next stage with new deadline]
    M --> E
    L -->|no| N[request approved and closed]
    K --> O[append audit entry]
    N --> O
    O --> P[approval_report]
```

## Python

```python
"""Approval Workflow System: multi-stage approvals with thresholds, SLAs, escalation, and audit."""
from __future__ import annotations

import copy
import hashlib
import json
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

Clock = Callable[[], datetime]

REQUEST_STATUSES = ("pending", "approved", "rejected")
OUTCOMES = ("approve", "reject")
PART_SPECS: tuple[dict[str, Any], ...] = (
    {
        "name": "submission",
        "capability": "submit_request",
        "requires": (),
        "owns": "request validation, threshold stage selection, first-stage activation, and submit idempotency",
    },
    {
        "name": "decision",
        "capability": "decide_request",
        "requires": ("submission",),
        "owns": "stage-role authorization, decisions, stage advancement, and decision idempotency",
    },
    {
        "name": "escalation",
        "capability": "escalate_request",
        "requires": ("decision",),
        "owns": "overdue SLA checks, role escalation, deadline extension, and escalation limits",
    },
    {
        "name": "reporting",
        "capability": "approval_report",
        "requires": ("escalation",),
        "owns": "status, amount, overdue, escalation, and audit reporting",
    },
)


class ApprovalError(Exception):
    """Raised for invalid policy, ledger, or wiring configuration, never for a refused request."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured finding returned to callers instead of leaking exceptions."""

    code: str
    severity: str
    message: str
    field: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
        }


def _diag(code: str, message: str, field: str | None = None, severity: str = "error") -> Diagnostic:
    return Diagnostic(code=code, severity=severity, message=message, field=field)


def _serialize(diagnostics: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    return [item.as_dict() for item in diagnostics]


def _refusal(stage: str, diagnostics: Sequence[Diagnostic], **extra: Any) -> dict[str, Any]:
    return {
        "ok": False,
        "stage": stage,
        "status": "rejected",
        "diagnostics": _serialize(diagnostics),
        **extra,
    }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _clean_text(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _resolve_clock(clock: Clock | None) -> tuple[datetime | None, Diagnostic | None]:
    source: Any = clock if clock is not None else (lambda: datetime.now(timezone.utc))
    if not callable(source):
        return None, _diag("INVALID_CLOCK", "clock must be a zero-argument callable", "clock")
    try:
        moment = source()
    except Exception:
        return None, _diag("CLOCK_ERROR", "clock raised while resolving the current time", "clock")
    if not isinstance(moment, datetime):
        return None, _diag("INVALID_CLOCK", "clock must return a datetime", "clock")
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc), None


def _parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value)


def default_policy() -> dict[str, Any]:
    """Return a fresh copy of the two-stage example policy."""
    return {
        "stages": [
            {"name": "manager", "role": "manager", "min_amount_cents": 0, "sla_hours": 24},
            {"name": "finance", "role": "finance", "min_amount_cents": 50_000, "sla_hours": 48},
        ],
        "escalation_role": "director",
        "escalation_sla_hours": 12,
        "max_escalations": 1,
    }


def validate_policy(policy: Any) -> list[Diagnostic]:
    """Validate a policy mapping and return all structured diagnostics it produces."""
    diagnostics: list[Diagnostic] = []
    if not isinstance(policy, Mapping):
        diagnostics.append(_diag("INVALID_POLICY", "policy must be a mapping", "policy"))
        return diagnostics
    stages = policy.get("stages")
    if not isinstance(stages, (list, tuple)) or not stages:
        diagnostics.append(_diag("INVALID_STAGES", "policy needs at least one stage", "stages"))
    else:
        seen: set[str] = set()
        for index, stage in enumerate(stages):
            field = f"stages[{index}]"
            if not isinstance(stage, Mapping):
                diagnostics.append(_diag("INVALID_STAGE", "each stage must be a mapping", field))
                continue
            name = _clean_text(stage.get("name"))
            if name is None:
                diagnostics.append(_diag("INVALID_STAGE_NAME", "stage name must be a non-empty string", f"{field}.name"))
            elif name in seen:
                diagnostics.append(_diag("DUPLICATE_STAGE", f"stage name {name!r} is repeated", f"{field}.name"))
            else:
                seen.add(name)
            if _clean_text(stage.get("role")) is None:
                diagnostics.append(_diag("INVALID_ROLE", "stage role must be a non-empty string", f"{field}.role"))
            if "escalation_role" in stage and stage.get("escalation_role") is not None:
                if _clean_text(stage.get("escalation_role")) is None:
                    diagnostics.append(
                        _diag(
                            "INVALID_ROLE",
                            "stage escalation_role must be a non-empty string",
                            f"{field}.escalation_role",
                        )
                    )
            min_amount = stage.get("min_amount_cents", 0)
            if not _is_int(min_amount) or min_amount < 0:
                diagnostics.append(
                    _diag(
                        "INVALID_THRESHOLD",
                        "min_amount_cents must be a non-negative integer",
                        f"{field}.min_amount_cents",
                    )
                )
            sla_hours = stage.get("sla_hours")
            if not _is_int(sla_hours) or sla_hours <= 0:
                diagnostics.append(
                    _diag("INVALID_SLA", "sla_hours must be a positive integer", f"{field}.sla_hours")
                )
    escalation_role = policy.get("escalation_role", "director")
    if _clean_text(escalation_role) is None:
        diagnostics.append(_diag("INVALID_ROLE", "escalation_role must be a non-empty string", "escalation_role"))
    escalation_sla = policy.get("escalation_sla_hours", 12)
    if not _is_int(escalation_sla) or escalation_sla <= 0:
        diagnostics.append(
            _diag("INVALID_SLA", "escalation_sla_hours must be a positive integer", "escalation_sla_hours")
        )
    max_escalations = policy.get("max_escalations", 1)
    if not _is_int(max_escalations) or max_escalations < 0:
        diagnostics.append(
            _diag("INVALID_MAX_ESCALATIONS", "max_escalations must be a non-negative integer", "max_escalations")
        )
    return diagnostics


def _normalize_policy(policy: Mapping[str, Any]) -> dict[str, Any]:
    default_escalation = _clean_text(policy.get("escalation_role", "director"))
    stages: list[dict[str, Any]] = []
    for stage in policy["stages"]:
        stage_escalation = _clean_text(stage.get("escalation_role")) if stage.get("escalation_role") is not None else None
        stages.append(
            {
                "name": _clean_text(stage["name"]),
                "role": _clean_text(stage["role"]),
                "min_amount_cents": int(stage.get("min_amount_cents", 0)),
                "sla_hours": int(stage["sla_hours"]),
                "escalation_role": stage_escalation or default_escalation,
            }
        )
    return {
        "stages": stages,
        "escalation_role": default_escalation,
        "escalation_sla_hours": int(policy.get("escalation_sla_hours", 12)),
        "max_escalations": int(policy.get("max_escalations", 1)),
    }


def _request_fingerprint(normalized: Mapping[str, Any]) -> str:
    payload = {
        "request_id": normalized["request_id"],
        "requester": normalized["requester"],
        "title": normalized["title"],
        "category": normalized["category"],
        "amount_cents": normalized["amount_cents"],
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


def _decision_fingerprint(
    decision_id: str,
    request_id: str,
    stage: str,
    actor: str,
    role: str,
    outcome: str,
    comment: str | None,
) -> str:
    payload = {
        "decision_id": decision_id,
        "request_id": request_id,
        "stage": stage,
        "actor": actor,
        "role": role,
        "outcome": outcome,
        "comment": comment,
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


class ApprovalLedger:
    """Pure in-memory approval store with policy, requests, decisions, and an append-only audit log."""

    def __init__(self, policy: Mapping[str, Any] | None = None) -> None:
        raw_policy = default_policy() if policy is None else policy
        diagnostics = validate_policy(raw_policy)
        if diagnostics:
            message = "; ".join(f"{item.code}: {item.message}" for item in diagnostics)
            raise ApprovalError(f"invalid approval policy: {message}")
        assert isinstance(raw_policy, Mapping)
        self.policy: dict[str, Any] = _normalize_policy(raw_policy)
        self._requests: dict[str, dict[str, Any]] = {}
        self._decisions: dict[str, dict[str, Any]] = {}
        self._audit: list[dict[str, Any]] = []
        self._sequence = 0

    def request(self, request_id: str) -> dict[str, Any] | None:
        """Return a defensive copy of one request, or None when unknown."""
        record = self._requests.get(request_id)
        return copy.deepcopy(record) if record is not None else None

    def requests(self) -> list[dict[str, Any]]:
        """Return defensive copies of every request ordered by request id."""
        return [copy.deepcopy(self._requests[key]) for key in sorted(self._requests)]

    def audit_log(self) -> list[dict[str, Any]]:
        """Return defensive copies of every audit entry in sequence order."""
        return copy.deepcopy(self._audit)

    def decision(self, decision_id: str) -> dict[str, Any] | None:
        """Return the stored result for a decision id, or None."""
        record = self._decisions.get(decision_id)
        return copy.deepcopy(record["result"]) if record is not None else None

    def snapshot(self) -> dict[str, Any]:
        """Return a deterministic copy of ledger state for inspection and tests."""
        return {
            "policy": copy.deepcopy(self.policy),
            "requests": self.requests(),
            "audit": self.audit_log(),
            "decision_ids": sorted(self._decisions),
            "next_audit_sequence": self._sequence + 1,
        }

    def _append_audit(
        self,
        entry_type: str,
        request_id: str,
        at: str,
        actor: str | None,
        details: Mapping[str, Any],
    ) -> dict[str, Any]:
        self._sequence += 1
        entry = {
            "sequence": self._sequence,
            "type": entry_type,
            "request_id": request_id,
            "at": at,
            "actor": actor,
            "details": copy.deepcopy(dict(details)),
        }
        self._audit.append(entry)
        return copy.deepcopy(entry)


def submit_request(
    request: Mapping[str, Any],
    ledger: ApprovalLedger,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Validate a request, select applicable threshold stages, and activate the first stage."""
    stage_name = "submit_request"
    diagnostics: list[Diagnostic] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(request, Mapping):
        diagnostics.append(_diag("INVALID_REQUEST", "request must be a mapping", "request"))
        return _refusal(stage_name, diagnostics, replayed=False, request={})
    request_id = _clean_text(request.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    requester = _clean_text(request.get("requester"))
    if requester is None:
        diagnostics.append(_diag("INVALID_REQUESTER", "requester must be a non-empty string", "requester"))
    raw_title = request.get("title", request_id)
    title = _clean_text(raw_title) if raw_title is not None else None
    if title is None:
        diagnostics.append(_diag("INVALID_TITLE", "title must be a non-empty string", "title"))
    raw_category = request.get("category", "general")
    category = _clean_text(raw_category) if raw_category is not None else None
    if category is None:
        diagnostics.append(_diag("INVALID_CATEGORY", "category must be a non-empty string", "category"))
    amount = request.get("amount_cents")
    if not _is_int(amount) or amount < 0:
        diagnostics.append(_diag("INVALID_AMOUNT", "amount_cents must be a non-negative integer", "amount_cents"))
    if diagnostics:
        return _refusal(stage_name, diagnostics, replayed=False, request={})
    assert request_id is not None and requester is not None and title is not None and category is not None
    assert isinstance(amount, int)

    normalized = {
        "request_id": request_id,
        "requester": requester,
        "title": title,
        "category": category,
        "amount_cents": amount,
    }
    fingerprint = _request_fingerprint(normalized)
    existing = ledger._requests.get(request_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            return {
                "ok": True,
                "stage": stage_name,
                "status": "already_submitted",
                "replayed": True,
                "ledger_sequence": None,
                "request": copy.deepcopy(existing),
                "diagnostics": [],
            }
        return _refusal(
            stage_name,
            [_diag("REQUEST_CONFLICT", "request_id already exists with different content", "request_id")],
            replayed=False,
            request={},
        )

    applicable = [spec for spec in ledger.policy["stages"] if amount >= spec["min_amount_cents"]]
    if not applicable:
        return _refusal(
            stage_name,
            [_diag("NO_APPLICABLE_STAGE", "no policy stage applies to this amount", "amount_cents")],
            replayed=False,
            request={},
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage_name,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            replayed=False,
            request={},
        )
    submitted_at = moment.isoformat()
    stages: list[dict[str, Any]] = []
    for index, spec in enumerate(applicable):
        is_first = index == 0
        due_at = (moment + timedelta(hours=spec["sla_hours"])).isoformat() if is_first else None
        stages.append(
            {
                "name": spec["name"],
                "role": spec["role"],
                "original_role": spec["role"],
                "min_amount_cents": spec["min_amount_cents"],
                "sla_hours": spec["sla_hours"],
                "escalation_role": spec["escalation_role"],
                "status": "pending" if is_first else "waiting",
                "activated_at": submitted_at if is_first else None,
                "due_at": due_at,
                "decided_at": None,
                "decided_by": None,
                "decided_role": None,
                "outcome": None,
                "comment": None,
                "on_time": None,
                "escalated": False,
                "escalated_at": None,
                "escalation_count": 0,
                "escalations": [],
            }
        )
    record = {
        **normalized,
        "fingerprint": fingerprint,
        "status": "pending",
        "current_stage": stages[0]["name"],
        "current_role": stages[0]["role"],
        "stage_index": 0,
        "stages": stages,
        "submitted_at": submitted_at,
        "updated_at": submitted_at,
        "completed_at": None,
        "escalation_count": 0,
        "decision_ids": [],
    }
    ledger._requests[request_id] = copy.deepcopy(record)
    audit_entry = ledger._append_audit(
        "submitted",
        request_id,
        submitted_at,
        requester,
        {
            "amount_cents": amount,
            "stage_names": [item["name"] for item in stages],
            "first_stage": stages[0]["name"],
            "first_role": stages[0]["role"],
            "due_at": stages[0]["due_at"],
        },
    )
    return {
        "ok": True,
        "stage": stage_name,
        "status": "submitted",
        "replayed": False,
        "ledger_sequence": audit_entry["sequence"],
        "request": copy.deepcopy(record),
        "diagnostics": [],
    }


def decide_request(
    decision: Mapping[str, Any],
    ledger: ApprovalLedger,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Record an authorized approve/reject decision for the current stage, idempotently by decision id."""
    stage_name = "decide_request"
    diagnostics: list[Diagnostic] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(decision, Mapping):
        diagnostics.append(_diag("INVALID_DECISION", "decision must be a mapping", "decision"))
        return _refusal(stage_name, diagnostics, replayed=False, request={})
    decision_id = _clean_text(decision.get("decision_id"))
    if decision_id is None:
        diagnostics.append(_diag("INVALID_DECISION_ID", "decision_id must be a non-empty string", "decision_id"))
    request_id = _clean_text(decision.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    target_stage = _clean_text(decision.get("stage"))
    if target_stage is None:
        diagnostics.append(_diag("INVALID_STAGE", "stage must be a non-empty string", "stage"))
    actor = _clean_text(decision.get("actor"))
    if actor is None:
        diagnostics.append(_diag("INVALID_ACTOR", "actor must be a non-empty string", "actor"))
    role = _clean_text(decision.get("role"))
    if role is None:
        diagnostics.append(_diag("INVALID_ROLE", "role must be a non-empty string", "role"))
    outcome = decision.get("outcome")
    if outcome not in OUTCOMES:
        diagnostics.append(_diag("INVALID_OUTCOME", "outcome must be 'approve' or 'reject'", "outcome"))
    raw_comment = decision.get("comment")
    comment: str | None = None
    if raw_comment is not None:
        if not isinstance(raw_comment, str):
            diagnostics.append(_diag("INVALID_COMMENT", "comment must be a string", "comment"))
        else:
            comment = raw_comment.strip() or None
    if outcome == "reject" and comment is None:
        diagnostics.append(_diag("MISSING_COMMENT", "a rejection requires a non-empty comment", "comment"))
    if diagnostics:
        return _refusal(stage_name, diagnostics, replayed=False, request={})
    assert decision_id is not None and request_id is not None and target_stage is not None
    assert actor is not None and role is not None and outcome in OUTCOMES

    fingerprint = _decision_fingerprint(decision_id, request_id, target_stage, actor, role, outcome, comment)
    existing = ledger._decisions.get(decision_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay["status"] = "already_recorded"
            replay["replayed"] = True
            replay["request"] = copy.deepcopy(ledger._requests[request_id])
            return replay
        return _refusal(
            stage_name,
            [_diag("DECISION_CONFLICT", "decision_id already exists with different content", "decision_id")],
            replayed=False,
            request={},
        )

    record = ledger._requests.get(request_id)
    if record is None:
        return _refusal(
            stage_name,
            [_diag("UNKNOWN_REQUEST", f"request {request_id!r} does not exist", "request_id")],
            replayed=False,
            request={},
        )
    if record["status"] != "pending" or record["stage_index"] is None:
        return _refusal(
            stage_name,
            [_diag("REQUEST_CLOSED", "request has no pending stage", "request_id")],
            replayed=False,
            request=copy.deepcopy(record),
        )
    index = record["stage_index"]
    current = record["stages"][index]
    if current["name"] != target_stage:
        return _refusal(
            stage_name,
            [
                _diag(
                    "STAGE_MISMATCH",
                    f"request is waiting on stage {current['name']!r}, not {target_stage!r}",
                    "stage",
                )
            ],
            replayed=False,
            request=copy.deepcopy(record),
        )
    if current["status"] != "pending":
        return _refusal(
            stage_name,
            [_diag("STAGE_NOT_PENDING", "current stage is not awaiting a decision", "stage")],
            replayed=False,
            request=copy.deepcopy(record),
        )
    if role != current["role"]:
        return _refusal(
            stage_name,
            [
                _diag(
                    "ROLE_NOT_AUTHORIZED",
                    f"role {role!r} cannot decide stage {current['name']!r}; requires {current['role']!r}",
                    "role",
                )
            ],
            replayed=False,
            request=copy.deepcopy(record),
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage_name,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            replayed=False,
            request=copy.deepcopy(record),
        )
    decided_at = moment.isoformat()
    due_at = _parse_iso(current["due_at"])
    on_time = moment <= due_at
    current["decided_at"] = decided_at
    current["decided_by"] = actor
    current["decided_role"] = role
    current["outcome"] = outcome
    current["comment"] = comment
    current["on_time"] = on_time
    record["updated_at"] = decided_at
    record["decision_ids"].append(decision_id)

    if outcome == "reject":
        current["status"] = "rejected"
        record["status"] = "rejected"
        record["current_stage"] = None
        record["current_role"] = None
        record["stage_index"] = None
        record["completed_at"] = decided_at
        audit_entry = ledger._append_audit(
            "stage_rejected",
            request_id,
            decided_at,
            actor,
            {
                "stage": current["name"],
                "role": role,
                "comment": comment,
                "on_time": on_time,
                "amount_cents": record["amount_cents"],
            },
        )
    else:
        current["status"] = "approved"
        next_stage: dict[str, Any] | None = None
        if index + 1 < len(record["stages"]):
            next_stage = record["stages"][index + 1]
            next_due = (moment + timedelta(hours=next_stage["sla_hours"])).isoformat()
            next_stage["status"] = "pending"
            next_stage["activated_at"] = decided_at
            next_stage["due_at"] = next_due
            record["stage_index"] = index + 1
            record["current_stage"] = next_stage["name"]
            record["current_role"] = next_stage["role"]
            record["status"] = "pending"
            record["completed_at"] = None
        else:
            record["status"] = "approved"
            record["current_stage"] = None
            record["current_role"] = None
            record["stage_index"] = None
            record["completed_at"] = decided_at
        audit_entry = ledger._append_audit(
            "stage_approved",
            request_id,
            decided_at,
            actor,
            {
                "stage": current["name"],
                "role": role,
                "comment": comment,
                "on_time": on_time,
                "amount_cents": record["amount_cents"],
                "final": next_stage is None,
                "next_stage": next_stage["name"] if next_stage is not None else None,
                "next_role": next_stage["role"] if next_stage is not None else None,
                "next_due_at": next_stage["due_at"] if next_stage is not None else None,
            },
        )
    result = {
        "ok": True,
        "stage": stage_name,
        "status": "recorded",
        "outcome": outcome,
        "replayed": False,
        "decision_id": decision_id,
        "request_id": request_id,
        "stage_decided": target_stage,
        "ledger_sequence": audit_entry["sequence"],
        "request": copy.deepcopy(record),
        "diagnostics": [],
    }
    ledger._decisions[decision_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def escalate_request(
    escalation: Mapping[str, Any],
    ledger: ApprovalLedger,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Escalate an overdue pending stage to its escalation role and extend its SLA deadline."""
    stage_name = "escalate_request"
    diagnostics: list[Diagnostic] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(escalation, Mapping):
        diagnostics.append(_diag("INVALID_ESCALATION", "escalation must be a mapping", "escalation"))
        return _refusal(stage_name, diagnostics, request={})
    request_id = _clean_text(escalation.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    reason = _clean_text(escalation.get("reason"))
    if reason is None:
        diagnostics.append(_diag("MISSING_REASON", "escalation reason must be a non-empty string", "reason"))
    requested_by: str | None = None
    if escalation.get("requested_by") is not None:
        requested_by = _clean_text(escalation.get("requested_by"))
        if requested_by is None:
            diagnostics.append(
                _diag("INVALID_REQUESTED_BY", "requested_by must be a non-empty string", "requested_by")
            )
    if diagnostics:
        return _refusal(stage_name, diagnostics, request={})
    assert request_id is not None and reason is not None

    record = ledger._requests.get(request_id)
    if record is None:
        return _refusal(
            stage_name,
            [_diag("UNKNOWN_REQUEST", f"request {request_id!r} does not exist", "request_id")],
            request={},
        )
    if record["status"] != "pending" or record["stage_index"] is None:
        return _refusal(
            stage_name,
            [_diag("REQUEST_CLOSED", "request has no pending stage", "request_id")],
            request=copy.deepcopy(record),
        )
    index = record["stage_index"]
    current = record["stages"][index]
    max_escalations = ledger.policy["max_escalations"]
    if current["escalation_count"] >= max_escalations:
        return _refusal(
            stage_name,
            [
                _diag(
                    "MAX_ESCALATIONS",
                    f"stage {current['name']!r} already reached its escalation limit",
                    "request_id",
                )
            ],
            request=copy.deepcopy(record),
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage_name,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            request=copy.deepcopy(record),
        )
    due_at = _parse_iso(current["due_at"])
    if moment < due_at:
        return _refusal(
            stage_name,
            [_diag("NOT_OVERDUE", "stage has not reached its SLA deadline", "request_id")],
            due_at=current["due_at"],
            request=copy.deepcopy(record),
        )
    escalated_at = moment.isoformat()
    previous_role = current["role"]
    new_role = current["escalation_role"]
    next_due = (moment + timedelta(hours=ledger.policy["escalation_sla_hours"])).isoformat()
    current["escalated"] = True
    current["escalated_at"] = escalated_at
    current["escalation_count"] += 1
    current["role"] = new_role
    current["due_at"] = next_due
    current["escalations"].append(
        {
            "escalation_number": current["escalation_count"],
            "at": escalated_at,
            "reason": reason,
            "requested_by": requested_by,
            "from_role": previous_role,
            "to_role": new_role,
            "due_at": next_due,
        }
    )
    record["current_role"] = new_role
    record["escalation_count"] += 1
    record["updated_at"] = escalated_at
    audit_entry = ledger._append_audit(
        "escalated",
        request_id,
        escalated_at,
        requested_by,
        {
            "stage": current["name"],
            "reason": reason,
            "from_role": previous_role,
            "to_role": new_role,
            "due_at": next_due,
            "escalation_number": current["escalation_count"],
        },
    )
    return {
        "ok": True,
        "stage": stage_name,
        "status": "escalated",
        "request_id": request_id,
        "stage_escalated": current["name"],
        "from_role": previous_role,
        "to_role": new_role,
        "due_at": next_due,
        "escalation_count": current["escalation_count"],
        "ledger_sequence": audit_entry["sequence"],
        "request": copy.deepcopy(record),
        "diagnostics": [],
    }


def approval_report(ledger: ApprovalLedger, clock: Clock | None = None) -> dict[str, Any]:
    """Aggregate request statuses, amounts, overdue work, decisions, escalations, and audit."""
    stage_name = "approval_report"
    if not isinstance(ledger, ApprovalLedger):
        return _refusal(
            stage_name,
            [_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger")],
            summary={},
            requests=[],
            audit=[],
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage_name,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            summary={},
            requests=[],
            audit=[],
        )
    status_counts = {status: 0 for status in REQUEST_STATUSES}
    total_amount = 0
    approved_amount = 0
    rejected_amount = 0
    pending_amount = 0
    escalated_requests = 0
    overdue_pending = 0
    total_escalations = 0
    requests_summary: list[dict[str, Any]] = []
    for record in ledger.requests():
        status = record["status"]
        status_counts[status] = status_counts.get(status, 0) + 1
        amount = record["amount_cents"]
        total_amount += amount
        if status == "approved":
            approved_amount += amount
        elif status == "rejected":
            rejected_amount += amount
        else:
            pending_amount += amount
        escalation_count = record["escalation_count"]
        total_escalations += escalation_count
        escalated = escalation_count > 0
        if escalated:
            escalated_requests += 1
        current_stage = record["current_stage"]
        current_due_at: str | None = None
        overdue = False
        if status == "pending" and current_stage is not None and record["stage_index"] is not None:
            current = record["stages"][record["stage_index"]]
            current_due_at = current["due_at"]
            if current_due_at is not None and moment >= _parse_iso(current_due_at):
                overdue = True
                overdue_pending += 1
        requests_summary.append(
            {
                "request_id": record["request_id"],
                "requester": record["requester"],
                "status": status,
                "current_stage": current_stage,
                "current_role": record["current_role"],
                "amount_cents": amount,
                "stage_count": len(record["stages"]),
                "stages_approved": sum(1 for item in record["stages"] if item["status"] == "approved"),
                "overdue": overdue,
                "escalated": escalated,
                "escalation_count": escalation_count,
                "submitted_at": record["submitted_at"],
                "due_at": current_due_at,
                "completed_at": record["completed_at"],
            }
        )
    summary = {
        "total_requests": len(requests_summary),
        "pending": status_counts["pending"],
        "approved": status_counts["approved"],
        "rejected": status_counts["rejected"],
        "total_amount_cents": total_amount,
        "pending_amount_cents": pending_amount,
        "approved_amount_cents": approved_amount,
        "rejected_amount_cents": rejected_amount,
        "escalated_requests": escalated_requests,
        "escalation_events": total_escalations,
        "overdue_pending": overdue_pending,
        "decision_count": len(ledger._decisions),
        "audit_event_count": len(ledger._audit),
    }
    return {
        "ok": True,
        "stage": stage_name,
        "status": "reported",
        "generated_at": moment.isoformat(),
        "summary": summary,
        "requests": requests_summary,
        "audit": ledger.audit_log(),
        "diagnostics": [],
    }


class ApprovalSystem:
    """Composition root: wires submission, decisions, escalation, and reporting over one ledger."""

    ALL_PARTS = ("submission", "decision", "escalation", "reporting")

    def __init__(
        self,
        policy: Mapping[str, Any] | None = None,
        ledger: ApprovalLedger | None = None,
        clock: Clock | None = None,
    ) -> None:
        if ledger is not None:
            if not isinstance(ledger, ApprovalLedger):
                raise ApprovalError("ledger must be an ApprovalLedger")
            if policy is not None:
                raise ApprovalError("supply either policy or ledger, not both")
            self.ledger = ledger
        else:
            self.ledger = ApprovalLedger(policy)
        if clock is not None and not callable(clock):
            raise ApprovalError("clock must be a zero-argument callable")
        self.clock = clock
        self.modules: list[dict[str, Any]] = []

    def install(self, name: str, fn: Callable[..., dict[str, Any]]) -> None:
        """Install one named part, rejecting duplicates and non-callables."""
        clean_name = _clean_text(name)
        if clean_name is None:
            raise ApprovalError("module name must be a non-empty string")
        if not callable(fn):
            raise ApprovalError(f"module {clean_name!r} is not callable")
        if any(module["name"] == clean_name for module in self.modules):
            raise ApprovalError(f"module {clean_name!r} is already installed")
        self.modules.append({"name": clean_name, "fn": fn})

    def _installed(self) -> dict[str, Callable[..., dict[str, Any]]]:
        return {module["name"]: module["fn"] for module in self.modules}

    def _require(self, names: Sequence[str]) -> dict[str, Callable[..., dict[str, Any]]]:
        installed = self._installed()
        missing = [name for name in names if name not in installed]
        if missing:
            raise ApprovalError(f"modules not installed: {', '.join(missing)}")
        return installed

    def validate_wiring(self) -> dict[str, Any]:
        """Report whether every declared part is installed."""
        installed = self._installed()
        missing = [name for name in self.ALL_PARTS if name not in installed]
        return {
            "ok": not missing,
            "installed": [module["name"] for module in self.modules],
            "missing": missing,
            "parts": [copy.deepcopy(spec) for spec in PART_SPECS],
        }

    def run(self, request: Mapping[str, Any]) -> dict[str, Any]:
        """Submit one request through the installed submission part."""
        installed = self._require(("submission",))
        return installed["submission"](request, ledger=self.ledger, clock=self.clock)

    def decide(self, decision: Mapping[str, Any]) -> dict[str, Any]:
        """Record one decision through the installed decision part."""
        installed = self._require(("decision",))
        return installed["decision"](decision, ledger=self.ledger, clock=self.clock)

    def escalate(self, escalation: Mapping[str, Any]) -> dict[str, Any]:
        """Escalate one overdue stage through the installed escalation part."""
        installed = self._require(("escalation",))
        return installed["escalation"](escalation, ledger=self.ledger, clock=self.clock)

    def report(self) -> dict[str, Any]:
        """Build the approval report through the installed reporting part."""
        installed = self._require(("reporting",))
        return installed["reporting"](self.ledger, clock=self.clock)


def describe_parts() -> list[dict[str, Any]]:
    """Return defensive copies of the declared part wiring in dependency order."""
    return [copy.deepcopy(spec) for spec in PART_SPECS]


def build_approval_system(
    policy: Mapping[str, Any] | None = None,
    ledger: ApprovalLedger | None = None,
    clock: Clock | None = None,
) -> ApprovalSystem:
    """Build the canonical system with all four parts installed."""
    system = ApprovalSystem(policy=policy, ledger=ledger, clock=clock)
    system.install("submission", submit_request)
    system.install("decision", decide_request)
    system.install("escalation", escalate_request)
    system.install("reporting", approval_report)
    return system
```

## Tests

### Input

```yaml
request_id: REQ-2001
requester: alice
title: Analytics platform
category: software
amount_cents: 75000
```

### Expected

```yaml
ok: true
status: submitted
request:
  status: pending
  current_stage: manager
  stages:
    - name: manager
    - name: finance
```

```python
from datetime import datetime, timedelta, timezone

NOW = datetime(2026, 5, 1, 8, 0, tzinfo=timezone.utc)


class FakeClock:
    def __init__(self, moment):
        self.moment = moment

    def __call__(self):
        return self.moment

    def advance(self, **kwargs):
        self.moment = self.moment + timedelta(**kwargs)


def _policy(**overrides):
    policy = {
        "stages": [
            {"name": "manager", "role": "manager", "min_amount_cents": 0, "sla_hours": 24},
            {"name": "finance", "role": "finance", "min_amount_cents": 50_000, "sla_hours": 48},
        ],
        "escalation_role": "director",
        "escalation_sla_hours": 12,
        "max_escalations": 1,
    }
    policy.update(overrides)
    return policy


def _request(**overrides):
    request = {
        "request_id": "REQ-1001",
        "requester": "alice",
        "title": "New laptop",
        "category": "hardware",
        "amount_cents": 10_000,
    }
    request.update(overrides)
    return request


def _decision(**overrides):
    decision = {
        "decision_id": "DEC-1",
        "request_id": "REQ-1001",
        "stage": "manager",
        "actor": "mark",
        "role": "manager",
        "outcome": "approve",
    }
    decision.update(overrides)
    return decision


def _escalation(**overrides):
    escalation = {"request_id": "REQ-1001", "reason": "sla breached", "requested_by": "ops"}
    escalation.update(overrides)
    return escalation


def test_policy_validation_defaults_and_constructor_errors():
    assert validate_policy(_policy()) == []
    assert validate_policy(default_policy()) == []
    assert validate_policy("policy")[0].code == "INVALID_POLICY"
    assert validate_policy({"stages": []})[0].code == "INVALID_STAGES"
    dup = _policy(stages=[{"name": "a", "role": "r", "sla_hours": 1}, {"name": "a", "role": "r", "sla_hours": 2}])
    assert "DUPLICATE_STAGE" in {item.code for item in validate_policy(dup)}
    bad_stage = _policy(
        stages=[
            {"name": "", "role": "", "min_amount_cents": -1, "sla_hours": 0},
            "not a stage",
        ],
        escalation_role="",
        escalation_sla_hours=0,
        max_escalations=-1,
    )
    codes = {item.code for item in validate_policy(bad_stage)}
    assert {
        "INVALID_STAGE_NAME",
        "INVALID_ROLE",
        "INVALID_THRESHOLD",
        "INVALID_SLA",
        "INVALID_STAGE",
        "INVALID_MAX_ESCALATIONS",
    } <= codes
    bool_threshold = _policy(stages=[{"name": "a", "role": "r", "min_amount_cents": True, "sla_hours": 1}])
    assert "INVALID_THRESHOLD" in {item.code for item in validate_policy(bool_threshold)}
    for bad in ("policy", {"stages": []}, bad_stage, bad_stage):
        try:
            ApprovalLedger(bad)
        except ApprovalError as exc:
            assert "invalid approval policy" in str(exc)
        else:
            raise AssertionError("expected ApprovalError for invalid policy")
    policy = _policy(stages=[{"name": "manager", "role": "manager", "min_amount_cents": 0, "sla_hours": 24, "escalation_role": "vp"}])
    ledger = ApprovalLedger(policy)
    policy["stages"][0]["role"] = "tampered"
    assert ledger.policy["stages"][0]["role"] == "manager"
    assert ledger.policy["stages"][0]["escalation_role"] == "vp"
    default_ledger = ApprovalLedger()
    assert default_ledger.policy["stages"][1]["escalation_role"] == "director"
    assert default_ledger.policy["escalation_sla_hours"] == 12
    assert default_ledger.policy["max_escalations"] == 1


def test_submit_selects_threshold_stages_and_sets_first_deadline():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    small = submit_request(_request(), ledger, clock)
    assert small["ok"] is True
    assert small["status"] == "submitted" and small["replayed"] is False
    assert small["ledger_sequence"] == 1
    record = small["request"]
    assert record["status"] == "pending"
    assert record["current_stage"] == "manager"
    assert record["current_role"] == "manager"
    assert len(record["stages"]) == 1
    assert record["stages"][0]["due_at"] == "2026-05-02T08:00:00+00:00"
    assert record["stages"][0]["activated_at"] == "2026-05-01T08:00:00+00:00"
    assert record["stages"][0]["status"] == "pending"
    assert record["completed_at"] is None
    audit = ledger.audit_log()
    assert len(audit) == 1
    assert audit[0]["type"] == "submitted"
    assert audit[0]["actor"] == "alice"
    assert audit[0]["details"]["stage_names"] == ["manager"]
    assert audit[0]["details"]["due_at"] == "2026-05-02T08:00:00+00:00"
    large = submit_request(
        _request(request_id="REQ-2001", amount_cents=75_000, title="", category=""), ledger, clock
    )
    assert large["ok"] is False
    assert {"INVALID_TITLE", "INVALID_CATEGORY"} <= {item["code"] for item in large["diagnostics"]}
    large = submit_request(
        _request(request_id="REQ-2001", amount_cents=75_000),
        ledger,
        clock,
    )
    assert large["ok"] is True
    stages = large["request"]["stages"]
    assert [item["name"] for item in stages] == ["manager", "finance"]
    assert stages[0]["status"] == "pending" and stages[0]["due_at"] == "2026-05-02T08:00:00+00:00"
    assert stages[1]["status"] == "waiting" and stages[1]["due_at"] is None and stages[1]["activated_at"] is None
    zero = submit_request(_request(request_id="REQ-0001", amount_cents=0, title="Free sample"), ledger, clock)
    assert zero["ok"] is True
    assert [item["name"] for item in zero["request"]["stages"]] == ["manager"]


def test_submit_validation_idempotency_and_conflicts():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    assert submit_request("nope", ledger, clock)["diagnostics"][0]["code"] == "INVALID_REQUEST"
    assert submit_request(_request(), "ledger", clock)["diagnostics"][0]["code"] == "INVALID_LEDGER"
    cases = (
        (_request(request_id=""), "INVALID_REQUEST_ID"),
        (_request(requester="  "), "INVALID_REQUESTER"),
        (_request(title=""), "INVALID_TITLE"),
        (_request(category=""), "INVALID_CATEGORY"),
        (_request(amount_cents=-1), "INVALID_AMOUNT"),
        (_request(amount_cents=True), "INVALID_AMOUNT"),
    )
    for request, expected in cases:
        result = submit_request(request, ledger, clock)
        assert result["ok"] is False
        assert expected in {item["code"] for item in result["diagnostics"]}
    assert ledger.requests() == [] and ledger.audit_log() == []
    high_only = ApprovalLedger(_policy(stages=[{"name": "finance", "role": "finance", "min_amount_cents": 50_000, "sla_hours": 24}]))
    no_stage = submit_request(_request(), high_only, clock)
    assert no_stage["diagnostics"][0]["code"] == "NO_APPLICABLE_STAGE"
    assert high_only.requests() == []
    first = submit_request(_request(), ledger, clock)
    second = submit_request(_request(), ledger, clock)
    assert first["ok"] is True and second["ok"] is True
    assert second["status"] == "already_submitted"
    assert second["replayed"] is True
    assert second["request"]["request_id"] == "REQ-1001"
    assert len(ledger.audit_log()) == 1
    conflict = submit_request(_request(amount_cents=11_000), ledger, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "REQUEST_CONFLICT"
    assert len(ledger.requests()) == 1 and len(ledger.audit_log()) == 1
    assert len(ledger.decision("DEC-MISSING") or {}) == 0


def test_submit_clock_errors_leave_no_request_or_audit():
    ledger = ApprovalLedger(_policy())

    def broken_clock():
        raise RuntimeError("offline")

    failed = submit_request(_request(), ledger, broken_clock)
    assert failed["ok"] is False
    assert failed["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert submit_request(_request(), ledger, lambda: 5)["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert ledger.requests() == [] and ledger.audit_log() == []
    naive = submit_request(_request(), ledger, lambda: datetime(2026, 5, 1, 8, 0))
    assert naive["request"]["submitted_at"] == "2026-05-01T08:00:00+00:00"


def test_full_approval_sequence_advances_stages_in_order():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submitted = submit_request(_request(request_id="REQ-2001", amount_cents=75_000), ledger, clock)
    assert submitted["ok"] is True
    clock.advance(hours=2)
    first = decide_request(
        _decision(request_id="REQ-2001", decision_id="D1", actor="alice-mgr", comment="approved"),
        ledger,
        clock,
    )
    assert first["ok"] is True
    assert first["status"] == "recorded"
    assert first["outcome"] == "approve"
    assert first["replayed"] is False
    assert first["stage_decided"] == "manager"
    assert first["ledger_sequence"] == 2
    record = first["request"]
    assert record["status"] == "pending"
    assert record["current_stage"] == "finance" and record["current_role"] == "finance"
    manager_stage = record["stages"][0]
    assert manager_stage["status"] == "approved"
    assert manager_stage["decided_at"] == "2026-05-01T10:00:00+00:00"
    assert manager_stage["decided_by"] == "alice-mgr"
    assert manager_stage["on_time"] is True
    assert manager_stage["comment"] == "approved"
    finance_stage = record["stages"][1]
    assert finance_stage["status"] == "pending"
    assert finance_stage["activated_at"] == "2026-05-01T10:00:00+00:00"
    assert finance_stage["due_at"] == "2026-05-03T10:00:00+00:00"
    audit = ledger.audit_log()
    assert [entry["type"] for entry in audit] == ["submitted", "stage_approved"]
    assert audit[1]["details"]["next_stage"] == "finance"
    assert audit[1]["details"]["final"] is False
    clock.advance(hours=5)
    second = decide_request(
        _decision(request_id="REQ-2001", decision_id="D2", stage="finance", actor="bob-fin", role="finance"),
        ledger,
        clock,
    )
    assert second["ok"] is True
    assert second["outcome"] == "approve"
    assert second["ledger_sequence"] == 3
    final = second["request"]
    assert final["status"] == "approved"
    assert final["current_stage"] is None and final["current_role"] is None
    assert final["completed_at"] == "2026-05-01T15:00:00+00:00"
    assert final["decision_ids"] == ["D1", "D2"]
    assert final["stages"][1]["status"] == "approved"
    audit = ledger.audit_log()
    assert [entry["type"] for entry in audit] == ["submitted", "stage_approved", "stage_approved"]
    assert audit[2]["details"]["final"] is True
    assert audit[2]["details"]["next_stage"] is None


def test_reject_requires_comment_and_closes_request():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    missing = decide_request(_decision(outcome="reject"), ledger, clock)
    assert missing["ok"] is False
    assert missing["diagnostics"][0]["code"] == "MISSING_COMMENT"
    blank = decide_request(_decision(outcome="reject", comment="   "), ledger, clock)
    assert blank["diagnostics"][0]["code"] == "MISSING_COMMENT"
    bad_type = decide_request(_decision(outcome="reject", comment=42), ledger, clock)
    assert "INVALID_COMMENT" in {item["code"] for item in bad_type["diagnostics"]}
    assert ledger.request("REQ-1001")["status"] == "pending"
    assert len(ledger.audit_log()) == 1
    clock.advance(hours=1)
    rejected = decide_request(_decision(outcome="reject", comment="over budget"), ledger, clock)
    assert rejected["ok"] is True
    assert rejected["outcome"] == "reject"
    assert rejected["request"]["status"] == "rejected"
    assert rejected["request"]["current_stage"] is None
    assert rejected["request"]["completed_at"] == "2026-05-01T09:00:00+00:00"
    stage = rejected["request"]["stages"][0]
    assert stage["status"] == "rejected" and stage["comment"] == "over budget"
    audit = ledger.audit_log()
    assert [entry["type"] for entry in audit] == ["submitted", "stage_rejected"]
    assert audit[1]["details"]["comment"] == "over budget"
    closed = decide_request(_decision(decision_id="DEC-2"), ledger, clock)
    assert closed["ok"] is False
    assert closed["diagnostics"][0]["code"] == "REQUEST_CLOSED"
    closed_escalation = escalate_request(_escalation(), ledger, clock)
    assert closed_escalation["diagnostics"][0]["code"] == "REQUEST_CLOSED"


def test_decision_validation_authorization_and_clock_errors():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(request_id="REQ-2001", amount_cents=75_000), ledger, clock)
    assert decide_request("nope", ledger, clock)["diagnostics"][0]["code"] == "INVALID_DECISION"
    assert decide_request(_decision(), "ledger", clock)["diagnostics"][0]["code"] == "INVALID_LEDGER"
    incomplete = decide_request({}, ledger, clock)
    codes = {item["code"] for item in incomplete["diagnostics"]}
    assert {
        "INVALID_DECISION_ID",
        "INVALID_REQUEST_ID",
        "INVALID_STAGE",
        "INVALID_ACTOR",
        "INVALID_ROLE",
        "INVALID_OUTCOME",
    } <= codes
    unknown = decide_request(_decision(request_id="REQ-NOPE"), ledger, clock)
    assert unknown["diagnostics"][0]["code"] == "UNKNOWN_REQUEST"
    wrong_stage = decide_request(_decision(request_id="REQ-2001", stage="finance", role="finance"), ledger, clock)
    assert wrong_stage["diagnostics"][0]["code"] == "STAGE_MISMATCH"
    wrong_role = decide_request(_decision(request_id="REQ-2001", actor="bob", role="finance"), ledger, clock)
    assert wrong_role["diagnostics"][0]["code"] == "ROLE_NOT_AUTHORIZED"
    bad_outcome = decide_request(_decision(request_id="REQ-2001", outcome="maybe"), ledger, clock)
    assert bad_outcome["diagnostics"][0]["code"] == "INVALID_OUTCOME"

    def broken_clock():
        raise RuntimeError("offline")

    failed_clock = decide_request(_decision(request_id="REQ-2001", decision_id="D1"), ledger, broken_clock)
    assert failed_clock["diagnostics"][0]["code"] == "CLOCK_ERROR"
    bad_clock = decide_request(_decision(request_id="REQ-2001", decision_id="D1"), ledger, lambda: "now")
    assert bad_clock["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert ledger.request("REQ-2001")["status"] == "pending"
    assert len(ledger.audit_log()) == 1
    retried = decide_request(_decision(request_id="REQ-2001", decision_id="D1"), ledger, clock)
    assert retried["ok"] is True
    assert retried["decision_id"] == "D1"


def test_decision_idempotency_replays_and_conflicts():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    first = decide_request(_decision(comment="looks good"), ledger, clock)
    assert first["ok"] is True

    def broken_clock():
        raise RuntimeError("replay must not read the clock")

    replay = decide_request(_decision(comment="looks good"), ledger, broken_clock)
    assert replay["ok"] is True
    assert replay["status"] == "already_recorded"
    assert replay["replayed"] is True
    assert replay["outcome"] == "approve"
    assert replay["ledger_sequence"] == 2
    assert replay["request"]["status"] == "approved"
    assert len(ledger.audit_log()) == 2
    assert ledger.request("REQ-1001")["stages"][0]["decided_at"] == "2026-05-01T08:00:00+00:00"
    conflict = decide_request(_decision(outcome="reject", comment="changed mind"), ledger, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "DECISION_CONFLICT"
    stored = ledger.decision("DEC-1")
    assert stored["replayed"] is False and stored["status"] == "recorded"
    assert ledger.decision("DEC-MISSING") is None


def test_late_decision_is_allowed_but_flagged():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    clock.advance(hours=25)
    late = decide_request(_decision(), ledger, clock)
    assert late["ok"] is True
    assert late["request"]["status"] == "approved"
    stage = late["request"]["stages"][0]
    assert stage["on_time"] is False
    assert stage["decided_at"] == "2026-05-02T09:00:00+00:00"
    assert ledger.audit_log()[-1]["details"]["on_time"] is False


def test_escalation_requires_overdue_and_switches_role():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    assert escalate_request("nope", ledger, clock)["diagnostics"][0]["code"] == "INVALID_ESCALATION"
    assert escalate_request(_escalation(), "ledger", clock)["diagnostics"][0]["code"] == "INVALID_LEDGER"
    assert escalate_request(_escalation(request_id=""), ledger, clock)["diagnostics"][0]["code"] == "INVALID_REQUEST_ID"
    assert escalate_request(_escalation(reason=" "), ledger, clock)["diagnostics"][0]["code"] == "MISSING_REASON"
    assert escalate_request(_escalation(requested_by=""), ledger, clock)["diagnostics"][0]["code"] == "INVALID_REQUESTED_BY"
    assert escalate_request(_escalation(request_id="REQ-NOPE"), ledger, clock)["diagnostics"][0]["code"] == "UNKNOWN_REQUEST"
    clock.advance(hours=23)
    early = escalate_request(_escalation(), ledger, clock)
    assert early["ok"] is False
    assert early["diagnostics"][0]["code"] == "NOT_OVERDUE"
    assert early["due_at"] == "2026-05-02T08:00:00+00:00"
    assert len(ledger.audit_log()) == 1
    clock.advance(hours=1)
    escalated = escalate_request(_escalation(), ledger, clock)
    assert escalated["ok"] is True
    assert escalated["status"] == "escalated"
    assert escalated["stage_escalated"] == "manager"
    assert escalated["from_role"] == "manager" and escalated["to_role"] == "director"
    assert escalated["due_at"] == "2026-05-02T20:00:00+00:00"
    assert escalated["escalation_count"] == 1
    assert escalated["ledger_sequence"] == 2
    record = escalated["request"]
    assert record["current_role"] == "director"
    stage = record["stages"][0]
    assert stage["role"] == "director"
    assert stage["escalated"] is True
    assert stage["escalated_at"] == "2026-05-02T08:00:00+00:00"
    assert stage["escalations"][0]["reason"] == "sla breached"
    assert stage["escalations"][0]["requested_by"] == "ops"
    audit = ledger.audit_log()
    assert [entry["type"] for entry in audit] == ["submitted", "escalated"]
    assert audit[1]["details"]["from_role"] == "manager"
    assert audit[1]["details"]["to_role"] == "director"
    old_role = decide_request(_decision(decision_id="D-OLD", role="manager"), ledger, clock)
    assert old_role["ok"] is False
    assert old_role["diagnostics"][0]["code"] == "ROLE_NOT_AUTHORIZED"
    director = decide_request(
        _decision(decision_id="D-NEW", actor="dana", role="director"), ledger, clock
    )
    assert director["ok"] is True
    assert director["request"]["status"] == "approved"
    assert director["request"]["stages"][0]["on_time"] is True


def test_escalation_limit_reaescalation_and_zero_budget():
    policy = _policy(escalation_sla_hours=6, max_escalations=2)
    ledger = ApprovalLedger(policy)
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    clock.advance(hours=24)
    first = escalate_request(_escalation(), ledger, clock)
    assert first["ok"] is True and first["escalation_count"] == 1
    assert first["due_at"] == "2026-05-02T14:00:00+00:00"
    clock.advance(hours=5)
    early = escalate_request(_escalation(), ledger, clock)
    assert early["diagnostics"][0]["code"] == "NOT_OVERDUE"
    clock.advance(hours=1)
    second = escalate_request(_escalation(requested_by="lead"), ledger, clock)
    assert second["ok"] is True and second["escalation_count"] == 2
    assert second["due_at"] == "2026-05-02T20:00:00+00:00"
    assert second["request"]["stages"][0]["escalations"][1]["requested_by"] == "lead"
    clock.advance(hours=6)
    third = escalate_request(_escalation(), ledger, clock)
    assert third["ok"] is False
    assert third["diagnostics"][0]["code"] == "MAX_ESCALATIONS"
    approved = decide_request(_decision(actor="dana", role="director", decision_id="D-2"), ledger, clock)
    assert approved["ok"] is True
    assert approved["request"]["status"] == "approved"
    zero_ledger = ApprovalLedger(_policy(max_escalations=0))
    zero_clock = FakeClock(NOW)
    submit_request(_request(), zero_ledger, zero_clock)
    zero_clock.advance(hours=24)
    blocked = escalate_request(_escalation(), zero_ledger, zero_clock)
    assert blocked["diagnostics"][0]["code"] == "MAX_ESCALATIONS"


def test_stage_specific_escalation_role_override():
    policy = _policy(
        stages=[
            {
                "name": "manager",
                "role": "manager",
                "min_amount_cents": 0,
                "sla_hours": 24,
                "escalation_role": "vp",
            }
        ]
    )
    ledger = ApprovalLedger(policy)
    clock = FakeClock(NOW)
    submit_request(_request(), ledger, clock)
    clock.advance(hours=24)
    escalated = escalate_request(_escalation(), ledger, clock)
    assert escalated["ok"] is True
    assert escalated["from_role"] == "manager" and escalated["to_role"] == "vp"
    assert escalated["request"]["current_role"] == "vp"
    wrong = decide_request(_decision(actor="mark", role="manager"), ledger, clock)
    assert wrong["diagnostics"][0]["code"] == "ROLE_NOT_AUTHORIZED"
    right = decide_request(_decision(decision_id="D-2", actor="vera", role="vp"), ledger, clock)
    assert right["ok"] is True
    assert right["request"]["status"] == "approved"


def test_report_counts_statuses_amounts_overdue_escalations_and_audit():
    ledger = ApprovalLedger(_policy())
    clock = FakeClock(NOW)
    submit_request(_request(request_id="REQ-1", amount_cents=10_000), ledger, clock)
    submit_request(_request(request_id="REQ-2", amount_cents=20_000), ledger, clock)
    submit_request(_request(request_id="REQ-3", amount_cents=75_000), ledger, clock)
    submit_request(_request(request_id="REQ-4", amount_cents=30_000), ledger, clock)
    submit_request(_request(request_id="REQ-5", amount_cents=5_000), ledger, clock)
    clock.advance(hours=1)
    decide_request(_decision(decision_id="D-R1", request_id="REQ-1"), ledger, clock)
    decide_request(_decision(decision_id="D-R3", request_id="REQ-3", actor="mgr3"), ledger, clock)
    clock.advance(hours=1)
    decide_request(
        _decision(decision_id="D-R2", request_id="REQ-2", actor="mgr2", outcome="reject", comment="duplicate"),
        ledger,
        clock,
    )
    clock.advance(hours=23)
    escalated = escalate_request(_escalation(request_id="REQ-4"), ledger, clock)
    assert escalated["ok"] is True
    report = approval_report(ledger, clock)
    assert report["ok"] is True
    assert report["generated_at"] == "2026-05-02T09:00:00+00:00"
    summary = report["summary"]
    assert summary["total_requests"] == 5
    assert summary["pending"] == 3
    assert summary["approved"] == 1
    assert summary["rejected"] == 1
    assert summary["total_amount_cents"] == 140_000
    assert summary["pending_amount_cents"] == 110_000
    assert summary["approved_amount_cents"] == 10_000
    assert summary["rejected_amount_cents"] == 20_000
    assert summary["escalated_requests"] == 1
    assert summary["escalation_events"] == 1
    assert summary["overdue_pending"] == 1
    assert summary["decision_count"] == 3
    assert summary["audit_event_count"] == 9
    assert [item["request_id"] for item in report["requests"]] == ["REQ-1", "REQ-2", "REQ-3", "REQ-4", "REQ-5"]
    by_id = {item["request_id"]: item for item in report["requests"]}
    assert by_id["REQ-1"]["status"] == "approved"
    assert by_id["REQ-1"]["completed_at"] == "2026-05-01T09:00:00+00:00"
    assert by_id["REQ-2"]["status"] == "rejected"
    assert by_id["REQ-3"]["stage_count"] == 2
    assert by_id["REQ-3"]["stages_approved"] == 1
    assert by_id["REQ-3"]["current_stage"] == "finance"
    assert by_id["REQ-3"]["due_at"] == "2026-05-03T09:00:00+00:00"
    assert by_id["REQ-3"]["overdue"] is False
    assert by_id["REQ-4"]["escalated"] is True
    assert by_id["REQ-4"]["escalation_count"] == 1
    assert by_id["REQ-4"]["current_role"] == "director"
    assert by_id["REQ-4"]["due_at"] == "2026-05-02T21:00:00+00:00"
    assert by_id["REQ-4"]["overdue"] is False
    assert by_id["REQ-5"]["overdue"] is True
    assert by_id["REQ-5"]["due_at"] == "2026-05-02T08:00:00+00:00"
    assert len(report["audit"]) == 9
    assert ledger.request("REQ-4")["stage_index"] == 0


def test_report_validation_errors():
    ledger = ApprovalLedger(_policy())
    assert approval_report("ledger", FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_LEDGER"

    def broken_clock():
        raise RuntimeError("offline")

    assert approval_report(ledger, broken_clock)["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert approval_report(ledger, lambda: None)["diagnostics"][0]["code"] == "INVALID_CLOCK"
    empty = approval_report(ledger, FakeClock(NOW))
    assert empty["ok"] is True
    assert empty["summary"]["total_requests"] == 0
    assert empty["summary"]["audit_event_count"] == 0
    assert empty["requests"] == [] and empty["audit"] == []


def test_system_run_decide_escalate_report_and_wiring():
    parts = describe_parts()
    assert [part["name"] for part in parts] == ["submission", "decision", "escalation", "reporting"]
    assert [part["capability"] for part in parts] == [
        "submit_request",
        "decide_request",
        "escalate_request",
        "approval_report",
    ]
    assert parts[1]["requires"] == ("submission",)
    assert parts[3]["requires"] == ("escalation",)
    clock = FakeClock(NOW)
    system = build_approval_system(policy=_policy(), clock=clock)
    assert system.validate_wiring()["ok"] is True
    submitted = system.run(_request())
    assert submitted["ok"] is True
    replayed = system.run(_request())
    assert replayed["replayed"] is True
    decided = system.decide(_decision())
    assert decided["ok"] is True
    report = system.report()
    assert report["summary"]["approved"] == 1
    assert report["summary"]["decision_count"] == 1
    second = build_approval_system(policy=_policy(), clock=clock)
    second.run(_request(request_id="REQ-2", amount_cents=20_000))
    clock.advance(hours=25)
    escalated = second.escalate(_escalation(request_id="REQ-2"))
    assert escalated["ok"] is True
    assert escalated["to_role"] == "director"
    assert second.report()["summary"]["overdue_pending"] == 0
    assert second.report()["summary"]["escalated_requests"] == 1
    partial = ApprovalSystem(clock=clock)
    partial.install("submission", submit_request)
    assert partial.validate_wiring()["missing"] == ["decision", "escalation", "reporting"]
    try:
        partial.decide(_decision())
    except ApprovalError as exc:
        assert "decision" in str(exc)
    else:
        raise AssertionError("expected ApprovalError for missing decision part")
    for name, fn in (("submission", submit_request), ("weird", "not callable"), ("", submit_request)):
        try:
            partial.install(name, fn)
        except ApprovalError:
            continue
        raise AssertionError(f"expected ApprovalError for {name!r}")
    for kwargs in (
        {"policy": {"stages": []}},
        {"ledger": "ledger"},
        {"ledger": ApprovalLedger(), "policy": _policy()},
        {"clock": 5},
    ):
        try:
            ApprovalSystem(**kwargs)
        except ApprovalError:
            continue
        raise AssertionError(f"expected ApprovalError for {kwargs}")
    ledger = ApprovalLedger(_policy())
    from_ledger = build_approval_system(ledger=ledger, clock=clock)
    assert from_ledger.ledger is ledger
    parts[0]["name"] = "mutated"
    assert describe_parts()[0]["name"] == "submission"


def test_results_and_ledger_are_defensive_copies_and_deterministic():
    policy = _policy()
    ledger = ApprovalLedger(policy)
    clock = FakeClock(NOW)
    submitted = submit_request(_request(), ledger, clock)
    submitted["request"]["stages"][0]["role"] = "tampered"
    submitted["request"]["stages"][0]["due_at"] = "1999-01-01T00:00:00+00:00"
    assert ledger.request("REQ-1001")["stages"][0]["role"] == "manager"
    assert ledger.request("REQ-1001")["stages"][0]["due_at"] == "2026-05-02T08:00:00+00:00"
    record = _request()
    snapshot = str(record)
    submit_request(record, ApprovalLedger(_policy()), clock)
    assert str(record) == snapshot
    decided = decide_request(_decision(), ledger, clock)
    decided["request"]["status"] = "tampered"
    assert ledger.request("REQ-1001")["status"] == "approved"
    audit = ledger.audit_log()
    audit[0]["details"]["stage_names"].append("tampered")
    assert ledger.audit_log()[0]["details"]["stage_names"] == ["manager"]
    report = approval_report(ledger, clock)
    assert len(report["audit"]) == 2
    report["requests"][0]["status"] = "tampered"
    assert ledger.request("REQ-1001")["status"] == "approved"
    snap = ledger.snapshot()
    snap["requests"].clear()
    assert len(ledger.snapshot()["requests"]) == 1
    clock_a = FakeClock(NOW)
    clock_b = FakeClock(NOW)
    ledger_a = ApprovalLedger(_policy())
    ledger_b = ApprovalLedger(_policy())
    submit_request(_request(), ledger_a, clock_a)
    submit_request(_request(), ledger_b, clock_b)
    assert decide_request(_decision(), ledger_a, clock_a) == decide_request(_decision(), ledger_b, clock_b)
    assert approval_report(ledger_a, clock_a) == approval_report(ledger_b, clock_b)
```

## Examples

```python
# Example 1: a two-stage approval selected by amount threshold.
from datetime import datetime, timedelta, timezone

demo_now = [datetime(2026, 5, 1, 8, 0, tzinfo=timezone.utc)]


def demo_clock():
    return demo_now[0]


demo_policy = {
    "stages": [
        {"name": "manager", "role": "manager", "min_amount_cents": 0, "sla_hours": 24},
        {"name": "finance", "role": "finance", "min_amount_cents": 50_000, "sla_hours": 48},
    ],
    "escalation_role": "director",
    "escalation_sla_hours": 12,
    "max_escalations": 1,
}
system = build_approval_system(policy=demo_policy, clock=demo_clock)
submitted = system.run(
    {
        "request_id": "REQ-2001",
        "requester": "alice",
        "title": "Analytics platform",
        "category": "software",
        "amount_cents": 75_000,
    }
)
print(submitted["request"]["status"], [s["name"] for s in submitted["request"]["stages"]])
print(submitted["request"]["stages"][0]["due_at"])

# Example 2: approve the first stage, observe activation, then approve the second.
demo_now[0] += timedelta(hours=2)
first = system.decide(
    {
        "decision_id": "DEC-1",
        "request_id": "REQ-2001",
        "stage": "manager",
        "actor": "mark",
        "role": "manager",
        "outcome": "approve",
        "comment": "within team budget",
    }
)
print(first["request"]["current_stage"], first["request"]["stages"][1]["due_at"])
demo_now[0] += timedelta(hours=5)
second = system.decide(
    {
        "decision_id": "DEC-2",
        "request_id": "REQ-2001",
        "stage": "finance",
        "actor": "bob",
        "role": "finance",
        "outcome": "approve",
    }
)
print(second["request"]["status"], second["request"]["completed_at"])

# Example 3: overdue escalation changes the required role.
escalation_system = build_approval_system(policy=demo_policy, clock=demo_clock)
escalation_system.run(
    {"request_id": "REQ-3001", "requester": "carol", "amount_cents": 10_000, "category": "travel"}
)
early = escalation_system.escalate({"request_id": "REQ-3001", "reason": "sla breached"})
print(early["diagnostics"][0]["code"])
demo_now[0] += timedelta(hours=25)
escalated = escalation_system.escalate(
    {"request_id": "REQ-3001", "reason": "sla breached", "requested_by": "ops"}
)
print(escalated["status"], escalated["from_role"], escalated["to_role"], escalated["due_at"])
done = escalation_system.decide(
    {
        "decision_id": "DEC-3",
        "request_id": "REQ-3001",
        "stage": "manager",
        "actor": "dana",
        "role": "director",
        "outcome": "approve",
    }
)
print(done["request"]["status"])

# Example 4: rejection needs a comment and closes the request.
reject_system = build_approval_system(policy=demo_policy, clock=demo_clock)
reject_system.run(
    {"request_id": "REQ-4001", "requester": "erin", "amount_cents": 5_000, "category": "office"}
)
missing = reject_system.decide(
    {"decision_id": "DEC-4", "request_id": "REQ-4001", "stage": "manager", "actor": "mark", "role": "manager", "outcome": "reject"}
)
print(missing["diagnostics"][0]["code"])
rejected = reject_system.decide(
    {
        "decision_id": "DEC-5",
        "request_id": "REQ-4001",
        "stage": "manager",
        "actor": "mark",
        "role": "manager",
        "outcome": "reject",
        "comment": "not budgeted",
    }
)
print(rejected["request"]["status"], rejected["request"]["completed_at"])
report = reject_system.report()
print(report["summary"])
print([entry["type"] for entry in report["audit"]])
```

## Conformance

- [ ] Frontmatter preserves id `example-approval-system`, name `Approval Workflow System`, type `system`,
      version `2.0.0`, author, MIT license, Python `>=3.12`, tags, empty dependencies, the four capabilities,
      and filesystem read permission.
- [ ] Policy validation reports structured diagnostics and the ledger constructor raises `ApprovalError` for invalid policies.
- [ ] `submit_request` selects stages by threshold, computes the first deadline from the injected clock, is idempotent, and detects conflicts.
- [ ] `decide_request` enforces current stage, role authorization, rejection comments, clock time, and idempotent decision ids.
- [ ] `escalate_request` requires an overdue stage, switches the role, extends the deadline, respects `max_escalations`, and records audit details.
- [ ] `approval_report` reports statuses, amounts, overdue pending requests, escalation counts, decisions, and audit entries at the clock instant.
- [ ] `build_approval_system` installs all parts, validates wiring, and rejects missing or duplicate parts with `ApprovalError`.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Invalid policy shape | Missing stages or bad stage name, role, or duplicate | `INVALID_POLICY`, `INVALID_STAGES`, `INVALID_STAGE*`, `DUPLICATE_STAGE`, `INVALID_ROLE` | Fix policy |
| Invalid policy limits | Bad threshold, stage or escalation SLA, or escalation limit | `INVALID_THRESHOLD`, `INVALID_SLA`, `INVALID_MAX_ESCALATIONS` | Use non-negative or positive integers |
| Invalid request | Bad id, requester, title, category, or amount | `INVALID_REQUEST`, `INVALID_REQUEST_ID`, `INVALID_REQUESTER`, `INVALID_TITLE`, `INVALID_CATEGORY`, `INVALID_AMOUNT` | Fix fields |
| No stage applies | Amount below every stage threshold | `NO_APPLICABLE_STAGE` | Lower a threshold or adjust amount |
| Request conflict | Same request id with changed content | `REQUEST_CONFLICT` | Use a new request id |
| Invalid decision | Missing decision fields or bad outcome | `INVALID_DECISION`, `INVALID_DECISION_ID`, `INVALID_STAGE`, `INVALID_ACTOR`, `INVALID_ROLE`, `INVALID_OUTCOME` | Provide decision fields |
| Rejection without comment | Reject decision has blank or missing comment | `MISSING_COMMENT`, `INVALID_COMMENT` | Add a non-empty rejection reason |
| Wrong stage or role | Decision targets a non-current stage or unauthorized role | `STAGE_MISMATCH`, `ROLE_NOT_AUTHORIZED`, `STAGE_NOT_PENDING` | Decide the current stage with its current role |
| Closed request | Request already approved or rejected | `REQUEST_CLOSED` | Open a new request |
| Decision conflict | Same decision id with changed payload | `DECISION_CONFLICT` | Use a new decision id |
| Escalation early | Clock has not reached the deadline | `NOT_OVERDUE` | Wait until `due_at` |
| Escalation exhausted | Stage already at `max_escalations` | `MAX_ESCALATIONS` | Decide the stage or raise the policy limit |
| Missing escalation reason | Blank reason or invalid requested_by | `MISSING_REASON`, `INVALID_REQUESTED_BY` | Provide a reason and valid optional actor |
| Clock failure | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return an aware `datetime` |
| Bad ledger or report clock | Wrong ledger type or broken report clock | `INVALID_LEDGER`, `CLOCK_ERROR` | Pass an `ApprovalLedger` and valid clock |

## Quick Reference

| Task | Function or Class |
|------|-------------------|
| Submit request | `submit_request(request, ledger, clock=None)` |
| Record decision | `decide_request(decision, ledger, clock=None)` |
| Escalate overdue stage | `escalate_request(escalation, ledger, clock=None)` |
| Build report | `approval_report(ledger, clock=None)` |
| Build wired system | `build_approval_system(policy=None, ledger=None, clock=None)` |
| System calls | `system.run(request)`, `system.decide(decision)`, `system.escalate(escalation)`, `system.report()` |
| Inspect wiring | `describe_parts()`, `system.validate_wiring()`, `PART_SPECS` |
| Policy helpers | `default_policy()`, `validate_policy(policy)` |
| Ledger state | `ApprovalLedger.snapshot()`, `requests()`, `request()`, `audit_log()`, `decision()` |
| Constants | `REQUEST_STATUSES`, `OUTCOMES` |
| Diagnostics | `Diagnostic.as_dict()`, `ApprovalError` |

## Related Modules

- [Order Processing System](system.mam) shows the original validate-charge-fulfil system wiring style.
- [Billing and Invoice System](billing-system.mam) uses the same idempotent identifiers, conflict codes, and injected clocks.
- [Fulfillment Pipeline System](fulfillment-system.mam) shares explicit compensation and deterministic run records.
- [Notification Dispatch System](notification-system.mam) can deliver approval reminders with deterministic retry and dedup behavior.

## References

- [MAM Specification](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [System Example](../../system.mam)
- Python `datetime`, `hashlib`, and `json` standard library documentation
