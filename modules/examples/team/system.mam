---
# MAM Metadata
id: examples-team
name: Team System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes the five team examples — research, incident response, code review,
  support escalation, and sales — into one validated lifecycle with registry
  contracts, explicit roles and handoff guarantees, deterministic graph checks,
  inventory reporting, and an offline end-to-end demo trace.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - team

dependencies:
  - name: example-team
    version: ">=2.0.0"
  - name: example-incident-team
    version: ">=2.0.0"
  - name: example-review-team
    version: ">=2.0.0"
  - name: example-support-team
    version: ">=2.0.0"
  - name: example-sales-team
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# Team System

## Purpose

The Team System is the composition root for the `team` example folder. It composes five
independently useful `team` modules into one deterministic, offline lifecycle: **Research Team**
plans, delegates, and composes a cited answer; **Incident Response Team** assigns severity-based
roles, coordinates an injected-clock response, hands off the incident, and reports; **Code Review
Team** scores change risk, assigns reviewers, collects reviews, resolves the decision, and reports;
**Support Escalation Team** triages cases, escalates by tier, hands off redacted context, and
reports; **Sales Deal Team** qualifies a lead, assigns deal owners, hands off stage artifacts, and
reports the pipeline.

The system validates its declared registry before doing any work: unique module ids, unique local
capabilities, single capability ownership, complete names, contracts, versions, inputs, outputs,
team shapes, role reporting lines, handoff kinds, handoff guarantees, known requirements, and an
acyclic lifecycle graph. It exposes structured `validate`, `inventory`, and `demo` modes through
`run_system(...)`, returns formatted `errors`, `warnings`, and structured `diagnostics`, and records
an ordered `trace` of every embedded handler so behavior is auditable without hidden state.

Every embedded handler is pure in-memory Python 3.12+ using only the standard library. All timing
comes from a deterministic lifecycle clock that starts at a fixed UTC epoch (or an injected
`payload.start`) and advances one minute per stage, so identical inputs always produce identical
outputs. There is no network access, filesystem write, environment lookup, random sampling, or
secret material anywhere in the system.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options object; unknown keys are rejected with `INVALID_PAYLOAD` |
| payload.start | string | No | Aware ISO-8601 lifecycle start timestamp; defaults to `2026-01-01T09:00:00Z` |
| payload.question | string | No | Research question planned into topic tokens |
| payload.corpus | object | No | Topic-to-passage mapping; passages shorter than 40 characters are gaps |
| payload.max_subquestions | integer | No | Planner token cap, integer >= 1, defaults to 4 |
| payload.min_citations | integer | No | Minimum cited findings required by the writer, defaults to 1 |
| payload.incident | object | No | Incident mapping with `id`, `title`, `service`, `summary`, `severity` |
| payload.change | object | No | Change mapping with `id`, `title`, `author`, `files`, `lines_added`, `risk_tags` |
| payload.reviews | list | No | Reviewer verdict mappings or mappings yielding verdicts for assigned reviewers |
| payload.checks | object | No | Required check results as booleans or `passed`/`failed` |
| payload.override | object | No | Lead override with `by: review_lead` and a rationale of at least 10 characters |
| payload.cases | list | No | Support case mappings with `id`, `subject`, optional `body`, tier, channel, tags |
| payload.escalation_requests | list | No | Escalation requests with `case_id`, `reason`, optional `target_tier`, `recipient` |
| payload.lead | object | No | Sales lead mapping with `id`, `company`, `need`, `source`, size, budget, timeline |
| payload.stage | string | No | Sales handoff stage: `discovery`, `proposal`, `negotiation`, `closed_won`, `closed_lost` |
| payload.artifacts | object or list | No | Present deal artifacts; defaults to the artifacts required by `payload.stage` |

> Note: `payload.reviews` is optional; when omitted the demo derives one deterministic review per
> assigned reviewer from the computed assignment, so customized changes always collect valid reviews.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` when the composition and requested mode succeed, otherwise `error` |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting topological order |
| capabilities | list | Sorted union of module capabilities and system capabilities |
| edges | list | Directed composition edges between teams |
| dependencies | object | Declared requirements for each composed module |
| diagnostics | list | Structured validation and execution diagnostic dictionaries |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| reason | string | Present on error results; summarizes the failure category |
| inventory | object | Module, team shape, guarantee, and capability ownership report |
| result | object | Demo outcome with per-stage artifacts, handoff chain, and summary |
| trace | list | Ordered embedded-handler steps recorded in demo mode |

## Modules

| Module ID | Name | Lead | Capabilities | Requires |
|-----------|------|------|--------------|----------|
| `example-team` | Research Team | `planner` | `plan`, `delegate`, `compose` | — |
| `example-incident-team` | Incident Response Team | `incident_commander` | `assign_roles`, `handoff_incident`, `coordinate_response`, `incident_report` | `example-team` |
| `example-review-team` | Code Review Team | `review_lead` | `assign_reviewers`, `collect_reviews`, `resolve_review`, `review_report` | `example-incident-team` |
| `example-support-team` | Support Escalation Team | `support_lead` | `triage_queue`, `escalate_case`, `handoff_case`, `support_report` | `example-review-team` |
| `example-sales-team` | Sales Deal Team | `sales_manager` | `qualify_lead`, `assign_deal`, `handoff_deal`, `pipeline_report` | `example-support-team` |

## Team Shapes

| Module ID | Lead Role and Reporting Line | Member Roles and Reporting Line |
|-----------|------------------------------|---------------------------------|
| `example-team` | `planner` (lead) -> `caller` | `researcher`, `writer` -> `planner` |
| `example-incident-team` | `incident_commander` (lead) -> `engineering_leadership` | `triage_engineer`, `communications_lead`, `scribe` -> `incident_commander` |
| `example-review-team` | `review_lead` (lead) -> `engineering_leadership` | `code_owner`, `security_reviewer`, `test_reviewer` -> `review_lead` |
| `example-support-team` | `support_lead` (lead) -> `support_manager` | `tier1_resolver`, `tier2_specialist`, `escalation_manager` -> `support_lead` |
| `example-sales-team` | `sales_manager` (lead) -> `revenue_leadership` | `account_executive`, `solutions_engineer`, `deal_desk_analyst` -> `sales_manager` |

| Module ID | Declared Handoff Kinds |
|-----------|------------------------|
| `example-team` | `assign`, `research`, `finding`, `gaps`, `answer` |
| `example-incident-team` | `assign_roles`, `coordinate_response`, `incident_handoff` |
| `example-review-team` | `assign_reviewers`, `collect_reviews`, `resolve_review` |
| `example-support-team` | `escalate_case`, `handoff_case` |
| `example-sales-team` | `qualify_lead`, `assign_deal`, `handoff_deal` |

### Handoff Guarantees

- **Research Team** — one planner and one writer lead every run; every finding carries at least
  one corpus citation or becomes a gap; the writer emits an empty answer when evidence is
  insufficient; the transcript is append-only and never rewritten.
- **Incident Response Team** — severity fixes the required roles and reporting lines; every
  checkpoint and action carries an injected-clock due timestamp and is read-only; owners are
  distinct handles; artifact ids and severity must agree; no payload carries customer bodies or
  secrets.
- **Code Review Team** — risk score fixes reviewer roles, required checks, and deadline; only
  assigned reviewers may submit one review each; incomplete collections and failed checks can
  never be overridden; every decision emits a handoff and a report.
- **Support Escalation Team** — priority derives from tier, urgency language, tags, and SLA age;
  escalation only moves upward and bumps priority; handoffs redact customer bodies and carry only
  structured context; a case already at the escalation tier cannot escalate again.
- **Sales Deal Team** — qualification is a transparent scorecard against an explicit threshold;
  unqualified leads are blocked from assignment and handoff; each stage requires declared
  artifacts; every pipeline row carries owner, stage probability, and weighted value.

## Composition and Lifecycle

The registry is a single directed chain with unique capability ownership:

```mermaid
flowchart LR
    Research[Research Team<br/>example-team] -->|answer| Incident[Incident Response Team<br/>example-incident-team]
    Incident -->|incident_handoff| Review[Code Review Team<br/>example-review-team]
    Review -->|resolve_review| Support[Support Escalation Team<br/>example-support-team]
    Support -->|handoff_case / support_report| Sales[Sales Deal Team<br/>example-sales-team]
```

Each stage runs every capability owned by its module in lifecycle order, then hands its terminal
handoff to the next team's lead:

| Stage | Module | Handler Order | Outbound Handoff |
|-------|--------|---------------|------------------|
| 1 | `example-team` | `plan` -> `delegate` -> `compose` | `writer` -> `incident_commander`, kind `answer` |
| 2 | `example-incident-team` | `assign_roles` -> `coordinate_response` -> `handoff_incident` -> `incident_report` | `incident_commander` -> `review_lead`, kind `incident_handoff` |
| 3 | `example-review-team` | `assign_reviewers` -> `collect_reviews` -> `resolve_review` -> `review_report` | `review_lead` -> `support_lead`, kind `resolve_review` |
| 4 | `example-support-team` | `triage_queue` -> `escalate_case` -> `handoff_case` -> `support_report` | `support_lead` -> `sales_manager`, kind `handoff_case` or `support_report` |
| 5 | `example-sales-team` | `qualify_lead` -> `assign_deal` -> `handoff_deal` -> `pipeline_report` | `account_executive` -> stage recipient, kind `handoff_deal` (when handed off) |

The support stage forwards its last case handoff to the sales manager so enterprise renewal risk
from the escalation is visible to the deal team; when no case was handed off, it emits a
`support_report` handoff with the queue total. Each inter-stage handoff wraps its native payload
with `received`, naming the handoff kind that arrived at that stage, which makes the chain
traceable without mutating the native module artifacts.

## Capabilities

### compose

Register all five team descriptors with ids, names, contracts, versions, inputs, outputs,
capabilities, team shapes, handoff kinds, handoff guarantees, and requirements; assemble the
acyclic lifecycle edges and deterministic topological order.

### inventory

Report module count, deterministic order, system capabilities, per-module descriptors and team
shapes, unique capability ownership, role counts, leads, and the union of handoff kinds.

### orchestrate

Validate the registry and run the deterministic end-to-end lifecycle through all 19 embedded
handlers across the five teams, recording stage artifacts, five inter-team handoffs, a structured
summary, and an ordered handler trace.

### validate

Check the registry, team shapes, handoff guarantees, handler coverage, stage pipelines, and
composition graph for duplicate ids, duplicate local capabilities, ownership conflicts, empty
fields, unknown or self requirements, dangling or duplicate edges, self edges, stage mismatches,
and cycles without executing handlers.

## Rules

- Every module id must be unique, trimmed, non-empty, and paired with a semantic `x.y.z` version.
- Every capability must have exactly one owning module across the registry and an embedded handler.
- Every module must declare a non-empty name, contract, inputs, outputs, guarantees, team shape,
  handoff kinds, and at least one capability.
- A team shape has exactly one lead role; the lead role name must equal the declared team lead and
  report outside the team; every other role must report to the lead.
- Roles and handoff kinds must be non-empty, unique within a module, and guarantees non-empty.
- Requirements and edges must reference declared module ids; self requirements, self edges,
  duplicate requirements, duplicate edges, dangling edges, and cycles are diagnosed.
- The topological order is deterministic with lexicographic tie-breaking; the declared chain must
  order as `example-team -> example-incident-team -> example-review-team -> example-support-team
  -> example-sales-team`.
- Each module appears in exactly one lifecycle stage and each stage runs exactly the module's
  declared capabilities; every capability has one handler and every handler is owned.
- Demo runs are single-pass and deterministic: no wall-clock reads, network, environment, or file
  writes; clocks are injected and advance one minute between stages.
- Unsupported modes raise `SystemError`; invalid payload shapes return `status: error` with
  `errors`, structured diagnostics, and a `reason`.

## Workflow

```mermaid
flowchart TD
    A[run_system] --> B{known mode}
    B -->|no| C[raise SystemError]
    B -->|yes| D[validate_composition]
    D --> E{registry healthy}
    E -->|no| F[return status error with diagnostics]
    E -->|yes| G{mode}
    G -->|validate| H[return validation report and inventory]
    G -->|inventory| H
    G -->|demo| I[validate payload and keys]
    I -->|invalid| J[return INVALID_PAYLOAD error]
    I -->|valid| K[execute_lifecycle with injected clock]
    K --> L[research: plan delegate compose]
    L --> M[incident: roles coordinate handoff report]
    M --> N[review: assign collect resolve report]
    N --> O[support: triage escalate handoff report]
    O --> P[sales: qualify assign handoff pipeline report]
    P --> Q[return status ok with result trace diagnostics]
```

## Python

```python
from __future__ import annotations

import heapq
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Mapping, Sequence

SYSTEM_ID = "examples-team"
SYSTEM_CAPABILITIES: tuple[str, ...] = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES: tuple[str, ...] = ("demo", "inventory", "validate")
FIXED_EPOCH = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
SEMVER = re.compile(r"^\d+\.\d+\.\d+$")


class SystemError(ValueError):
    """Raised when system input, a mode, or a handler contract is violated."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or execution diagnostic."""

    severity: str
    code: str
    message: str
    source: str = SYSTEM_ID

    def format(self) -> str:
        """Return one stable human-readable diagnostic line."""
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable diagnostic record."""
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class RoleSpec:
    """Static description of one team role and its reporting line."""

    name: str
    reports_to: str
    responsibility: str
    lead: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"name": self.name, "reports_to": self.reports_to,
                "responsibility": self.responsibility, "lead": self.lead}


@dataclass(frozen=True)
class TeamShape:
    """Explicit lead, role table, and handoff kinds for one team."""

    lead: str
    roles: tuple[RoleSpec, ...]
    handoff_kinds: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"lead": self.lead, "roles": [role.to_dict() for role in self.roles],
                "handoff_kinds": list(self.handoff_kinds)}


@dataclass(frozen=True)
class ModuleSpec:
    """Static contract, wiring metadata, and team guarantees for one module."""

    id: str
    name: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    team: TeamShape
    guarantees: tuple[str, ...] = ()
    requires: tuple[str, ...] = ()
    version: str = "2.0.0"

    def to_dict(self) -> dict[str, Any]:
        """Return a plain dictionary representation."""
        return {
            "id": self.id,
            "name": self.name,
            "version": self.version,
            "contract": self.contract,
            "capabilities": list(self.capabilities),
            "inputs": list(self.inputs),
            "outputs": list(self.outputs),
            "team": self.team.to_dict(),
            "guarantees": list(self.guarantees),
            "requires": list(self.requires),
        }


MODULES_SPEC: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        id="example-team",
        name="Research Team",
        contract="Planner-led research with cited findings, append-only handoffs and gap reporting",
        capabilities=("plan", "delegate", "compose"),
        inputs=("question", "corpus", "max_subquestions", "min_citations"),
        outputs=("subquestions", "findings", "answer", "gaps", "status", "handoff"),
        team=TeamShape(
            lead="planner",
            roles=(
                RoleSpec("planner", "caller",
                         "Decomposes the question, assigns sub-questions and owns the answer handoff", True),
                RoleSpec("researcher", "planner",
                         "Answers only assigned sub-questions from the injected corpus"),
                RoleSpec("writer", "planner",
                         "Composes one cited answer or reports evidence gaps"),
            ),
            handoff_kinds=("assign", "research", "finding", "gaps", "answer"),
        ),
        guarantees=(
            "One planner and one writer lead every run; researchers report to the planner.",
            "Every finding carries at least one corpus citation or becomes a gap.",
            "The writer never invents facts and emits an empty answer when evidence is insufficient.",
            "The transcript is append-only and immutable after each handoff.",
        ),
    ),
    ModuleSpec(
        id="example-incident-team",
        name="Incident Response Team",
        contract="Severity-scaled incident roles, injected-clock checkpoints, handoff and report",
        capabilities=("assign_roles", "handoff_incident", "coordinate_response", "incident_report"),
        inputs=("incident", "clock", "roster", "recipient"),
        outputs=("assignments", "checkpoints", "actions", "handoff", "report", "diagnostics"),
        team=TeamShape(
            lead="incident_commander",
            roles=(
                RoleSpec("incident_commander", "engineering_leadership",
                         "Owns severity validation, coordination, handoff and report", True),
                RoleSpec("triage_engineer", "incident_commander",
                         "Diagnoses impact, selects read-only containment and runs checkpoints"),
                RoleSpec("communications_lead", "incident_commander",
                         "Owns audience updates and severity-based status cadence"),
                RoleSpec("scribe", "incident_commander",
                         "Records timeline, decisions, actions and handoff evidence"),
            ),
            handoff_kinds=("assign_roles", "coordinate_response", "incident_handoff"),
        ),
        guarantees=(
            "Severity fixes the required roles and their reporting lines.",
            "Every checkpoint and action carries an injected-clock due timestamp and is read-only.",
            "Owners are distinct handles and artifacts must agree on incident id and severity.",
            "No handoff payload carries customer bodies or secrets.",
        ),
        requires=("example-team",),
    ),
    ModuleSpec(
        id="example-review-team",
        name="Code Review Team",
        contract="Risk-scored reviewer assignment, review collection, decision resolution and report",
        capabilities=("assign_reviewers", "collect_reviews", "resolve_review", "review_report"),
        inputs=("change", "reviews", "checks", "override", "clock", "roster"),
        outputs=("assignments", "collection", "resolution", "report", "diagnostics"),
        team=TeamShape(
            lead="review_lead",
            roles=(
                RoleSpec("review_lead", "engineering_leadership",
                         "Assigns reviewers, resolves conflicts and owns the review report", True),
                RoleSpec("code_owner", "review_lead",
                         "Reviews correctness, maintainability and API compatibility"),
                RoleSpec("security_reviewer", "review_lead",
                         "Reviews auth, secrets, dependencies and data exposure"),
                RoleSpec("test_reviewer", "review_lead",
                         "Reviews regression coverage, edge cases and test quality"),
            ),
            handoff_kinds=("assign_reviewers", "collect_reviews", "resolve_review"),
        ),
        guarantees=(
            "Risk score determines reviewer roles, required checks and deadline.",
            "Only assigned reviewers may submit one review each.",
            "Incomplete collections and failed checks can never be overridden.",
            "Every decision emits a handoff and a report.",
        ),
        requires=("example-incident-team",),
    ),
    ModuleSpec(
        id="example-support-team",
        name="Support Escalation Team",
        contract="Tiered support triage, upward escalation, redacted handoff and report",
        capabilities=("triage_queue", "escalate_case", "handoff_case", "support_report"),
        inputs=("cases", "escalation_requests", "clock"),
        outputs=("triaged", "escalations", "handoffs", "report", "diagnostics"),
        team=TeamShape(
            lead="support_lead",
            roles=(
                RoleSpec("support_lead", "support_manager",
                         "Owns triage policy, escalation approvals and the support report", True),
                RoleSpec("tier1_resolver", "support_lead",
                         "Resolves P3 and P4 cases in the tier1 queue"),
                RoleSpec("tier2_specialist", "support_lead",
                         "Owns escalated tier2 cases and specialist follow-up"),
                RoleSpec("escalation_manager", "support_lead",
                         "Owns P1 escalation queue cases and recovery coordination"),
            ),
            handoff_kinds=("escalate_case", "handoff_case"),
        ),
        guarantees=(
            "Priority derives from tier, urgency language, tags and SLA age.",
            "Escalation only moves upward and bumps priority, capped at P1 for escalation.",
            "Handoffs redact customer bodies and carry only structured context.",
            "A case already at the escalation tier cannot be escalated again.",
        ),
        requires=("example-review-team",),
    ),
    ModuleSpec(
        id="example-sales-team",
        name="Sales Deal Team",
        contract="Scorecard qualification, owner assignment, stage artifact handoff and pipeline report",
        capabilities=("qualify_lead", "assign_deal", "handoff_deal", "pipeline_report"),
        inputs=("lead", "stage", "artifacts", "clock", "threshold", "roster"),
        outputs=("qualification", "assignment", "handoff", "report", "diagnostics"),
        team=TeamShape(
            lead="sales_manager",
            roles=(
                RoleSpec("sales_manager", "revenue_leadership",
                         "Owns qualification policy and pipeline reporting", True),
                RoleSpec("account_executive", "sales_manager",
                         "Owns qualification, relationship and negotiation"),
                RoleSpec("solutions_engineer", "sales_manager",
                         "Owns technical validation and integration requirements"),
                RoleSpec("deal_desk_analyst", "sales_manager",
                         "Owns pricing, discount approval and contract terms"),
            ),
            handoff_kinds=("qualify_lead", "assign_deal", "handoff_deal"),
        ),
        guarantees=(
            "Qualification is a transparent scorecard with an explicit threshold.",
            "Unqualified leads are blocked from deal assignment and pipeline handoff.",
            "Each stage requires declared artifacts before handoff.",
            "Every pipeline row carries owner, stage probability and weighted value.",
        ),
        requires=("example-support-team",),
    ),
)

MODULES: tuple[str, ...] = tuple(module.id for module in MODULES_SPEC)
EDGES: tuple[tuple[str, str], ...] = tuple(
    (module.requires[0], module.id) for module in MODULES_SPEC if module.requires
)
MODULE_CAPABILITIES: tuple[str, ...] = tuple(sorted(
    {capability for module in MODULES_SPEC for capability in module.capabilities}
))
CAPABILITIES: tuple[str, ...] = tuple(sorted(
    set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)
))


@dataclass(frozen=True)
class CompositionReport:
    """Validated module composition with deterministic ordering."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        """Return True when no error diagnostic was recorded."""
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        """Return a plain dictionary representation."""
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def _check_names(names: Sequence[str], kind: str, module_id: str,
                 diagnostics: list[Diagnostic]) -> None:
    """Validate a module's input or output name tuple."""
    label = kind.upper()
    if not names:
        diagnostics.append(Diagnostic("error", f"EMPTY_{label}S",
                                      f"module {module_id!r} must declare {kind}s", module_id))
        return
    if any(not isinstance(name, str) or not name.strip() for name in names):
        diagnostics.append(Diagnostic("error", f"EMPTY_{label}_NAME",
                                      f"module {module_id!r} has an empty {kind} name", module_id))
    if len(set(names)) != len(names):
        diagnostics.append(Diagnostic("error", f"DUPLICATE_{label}",
                                      f"module {module_id!r} repeats a {kind} name", module_id))


def validate_registry(modules: Sequence[ModuleSpec] = MODULES_SPEC) -> list[Diagnostic]:
    """Validate ids, contracts, team shapes, guarantees, capabilities, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for module in modules:
        if not isinstance(module.id, str) or not module.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_ID", "module id must be non-empty"))
            continue
        module_id = module.id
        if module_id != module_id.strip():
            diagnostics.append(Diagnostic("error", "UNTRIMMED_MODULE_ID",
                                          f"module id {module_id!r} has surrounding whitespace", module_id))
        if module_id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_MODULE_ID",
                                          f"module id {module_id!r} is duplicated", module_id))
        seen_ids.add(module_id)
        if not isinstance(module.name, str) or not module.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_NAME",
                                          f"module {module_id!r} must have a name", module_id))
        if not isinstance(module.contract, str) or not module.contract.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT",
                                          f"module {module_id!r} must declare a contract", module_id))
        if not isinstance(module.version, str) or not SEMVER.match(module.version):
            diagnostics.append(Diagnostic("error", "INVALID_VERSION",
                                          f"module {module_id!r} version {module.version!r} must be x.y.z", module_id))
        if not module.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                          f"module {module_id!r} must declare capabilities", module_id))
        if len(set(module.capabilities)) != len(module.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                          f"module {module_id!r} repeats a capability", module_id))
        for capability in module.capabilities:
            if not isinstance(capability, str) or not capability.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITY",
                                              f"module {module_id!r} has an empty capability", module_id))
                continue
            owner = owners.get(capability)
            if owner is not None and owner != module_id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} is owned by both {owner!r} and {module_id!r}", module_id))
            elif owner is None:
                owners[capability] = module_id
        _check_names(module.inputs, "input", module_id, diagnostics)
        _check_names(module.outputs, "output", module_id, diagnostics)
        team = module.team
        if not isinstance(team.lead, str) or not team.lead.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_TEAM_LEAD",
                                          f"module {module_id!r} must declare a team lead", module_id))
        if not team.roles:
            diagnostics.append(Diagnostic("error", "EMPTY_TEAM_ROLES",
                                          f"module {module_id!r} must declare team roles", module_id))
        if not team.handoff_kinds:
            diagnostics.append(Diagnostic("error", "EMPTY_HANDOFF_KINDS",
                                          f"module {module_id!r} must declare handoff kinds", module_id))
        if len(set(team.handoff_kinds)) != len(team.handoff_kinds):
            diagnostics.append(Diagnostic("error", "DUPLICATE_HANDOFF_KIND",
                                          f"module {module_id!r} repeats a handoff kind", module_id))
        if any(not isinstance(kind, str) or not kind.strip() for kind in team.handoff_kinds):
            diagnostics.append(Diagnostic("error", "EMPTY_HANDOFF_KIND",
                                          f"module {module_id!r} has an empty handoff kind", module_id))
        role_names: list[str] = []
        for role in team.roles:
            if not isinstance(role.name, str) or not role.name.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_ROLE_NAME",
                                              f"module {module_id!r} has an unnamed role", module_id))
                continue
            if role.name in role_names:
                diagnostics.append(Diagnostic("error", "DUPLICATE_ROLE",
                                              f"module {module_id!r} repeats role {role.name!r}", module_id))
            role_names.append(role.name)
            if not isinstance(role.responsibility, str) or not role.responsibility.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_ROLE_RESPONSIBILITY",
                                              f"role {role.name!r} must declare a responsibility", module_id))
            if not isinstance(role.reports_to, str) or not role.reports_to.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_ROLE_REPORTING",
                                              f"role {role.name!r} must declare reports_to", module_id))
        if team.roles:
            role_set = set(role_names)
            leads = [role for role in team.roles if role.lead]
            if not leads:
                diagnostics.append(Diagnostic("error", "MISSING_LEAD_ROLE",
                                              f"module {module_id!r} must mark one lead role", module_id))
            elif len(leads) > 1:
                diagnostics.append(Diagnostic("error", "MULTIPLE_LEAD_ROLES",
                                              f"module {module_id!r} marks {len(leads)} lead roles", module_id))
            else:
                lead_role = leads[0]
                if lead_role.name != team.lead:
                    diagnostics.append(Diagnostic(
                        "error", "LEAD_MISMATCH",
                        f"module {module_id!r} lead {team.lead!r} does not match role {lead_role.name!r}", module_id))
                if lead_role.reports_to in role_set:
                    diagnostics.append(Diagnostic(
                        "error", "LEAD_REPORTING_CYCLE",
                        f"lead role {lead_role.name!r} must report outside the team", module_id))
                for role in team.roles:
                    if role is lead_role or not isinstance(role.name, str) or not role.name.strip():
                        continue
                    if role.reports_to != team.lead:
                        diagnostics.append(Diagnostic(
                            "error", "INVALID_REPORTING_LINE",
                            f"role {role.name!r} must report to lead {team.lead!r}", module_id))
        if not module.guarantees:
            diagnostics.append(Diagnostic("error", "EMPTY_GUARANTEES",
                                          f"module {module_id!r} must declare handoff guarantees", module_id))
        else:
            if any(not isinstance(item, str) or not item.strip() for item in module.guarantees):
                diagnostics.append(Diagnostic("error", "EMPTY_GUARANTEE",
                                              f"module {module_id!r} has an empty guarantee", module_id))
            if len(set(module.guarantees)) != len(module.guarantees):
                diagnostics.append(Diagnostic("error", "DUPLICATE_GUARANTEE",
                                              f"module {module_id!r} repeats a guarantee", module_id))
    known = {module.id for module in modules if isinstance(module.id, str) and module.id.strip()}
    for module in modules:
        if not isinstance(module.id, str) or not module.id.strip():
            continue
        seen_requirements: set[str] = set()
        for requirement in module.requires:
            if requirement == module.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                              f"module {module.id!r} cannot require itself", module.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                              f"module {module.id!r} requires unknown {requirement!r}", module.id))
            if requirement in seen_requirements:
                diagnostics.append(Diagnostic("error", "DUPLICATE_REQUIREMENT",
                                              f"module {module.id!r} repeats requirement {requirement!r}", module.id))
            seen_requirements.add(requirement)
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Sequence[str]) -> list[Diagnostic]:
    """Validate directed composition edges against the declared module ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                          f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                          f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                          f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE",
                                          f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ModuleSpec],
               edges: Sequence[tuple[str, str]] = ()) -> dict[str, set[str]]:
    """Build a deterministic adjacency map from requirements and edges."""
    known = {module.id for module in modules}
    adjacency: dict[str, set[str]] = {module.id: set() for module in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement in known and requirement != module.id:
                adjacency.setdefault(requirement, set()).add(module.id)
    for source, target in edges:
        if source in known and target in known and source != target:
            adjacency.setdefault(source, set()).add(target)
    return adjacency


def _find_cycle(adjacency: Mapping[str, set[str]]) -> tuple[str, ...] | None:
    """Return one deterministic cycle path when the graph is cyclic."""
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            index = stack.index(node)
            return tuple(stack[index:] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(modules: Sequence[ModuleSpec] = MODULES_SPEC,
                      edges: Sequence[tuple[str, str]] = EDGES
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a lexicographically deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules, edges)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    heapq.heapify(ready)
    order: list[str] = []
    while ready:
        node = heapq.heappop(ready)
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                heapq.heappush(ready, target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE",
                                      f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE",
                                          f"module {node!r} could not be ordered", node))
    return tuple(order), diagnostics


def validate_handlers(modules: Sequence[ModuleSpec] = MODULES_SPEC,
                      handlers: Mapping[str, "Handler"] | None = None) -> list[Diagnostic]:
    """Ensure every declared capability has exactly one embedded handler."""
    registry = HANDLERS if handlers is None else handlers
    declared = {capability for module in modules for capability in module.capabilities}
    provided = set(registry)
    diagnostics: list[Diagnostic] = []
    for capability in sorted(declared - provided):
        diagnostics.append(Diagnostic("error", "MISSING_HANDLER",
                                      f"capability {capability!r} has no embedded handler"))
    for capability in sorted(provided - declared):
        diagnostics.append(Diagnostic("error", "ORPHAN_HANDLER",
                                      f"handler {capability!r} is not owned by any module"))
    return diagnostics


STAGE_PIPELINES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("example-team", ("plan", "delegate", "compose")),
    ("example-incident-team",
     ("assign_roles", "coordinate_response", "handoff_incident", "incident_report")),
    ("example-review-team",
     ("assign_reviewers", "collect_reviews", "resolve_review", "review_report")),
    ("example-support-team",
     ("triage_queue", "escalate_case", "handoff_case", "support_report")),
    ("example-sales-team",
     ("qualify_lead", "assign_deal", "handoff_deal", "pipeline_report")),
)


def validate_stages(modules: Sequence[ModuleSpec] = MODULES_SPEC,
                    pipelines: Sequence[tuple[str, Sequence[str]]] = STAGE_PIPELINES
                    ) -> list[Diagnostic]:
    """Ensure each module runs exactly one stage with exactly its declared capabilities."""
    by_id = {module.id: module for module in modules}
    seen: set[str] = set()
    diagnostics: list[Diagnostic] = []
    for module_id, capabilities in pipelines:
        if module_id not in by_id:
            diagnostics.append(Diagnostic("error", "STAGE_UNKNOWN_MODULE",
                                          f"stage {module_id!r} is not a declared module", module_id))
            continue
        if module_id in seen:
            diagnostics.append(Diagnostic("error", "STAGE_DUPLICATE_MODULE",
                                          f"module {module_id!r} appears in more than one stage", module_id))
        seen.add(module_id)
        declared = list(by_id[module_id].capabilities)
        if len(set(capabilities)) != len(capabilities):
            diagnostics.append(Diagnostic("error", "STAGE_DUPLICATE_CAPABILITY",
                                          f"stage {module_id!r} repeats a capability", module_id))
        if sorted(capabilities) != sorted(declared):
            diagnostics.append(Diagnostic(
                "error", "STAGE_CAPABILITY_MISMATCH",
                f"stage {module_id!r} must run exactly {sorted(declared)}", module_id))
    for module_id in sorted(set(by_id) - seen):
        diagnostics.append(Diagnostic("error", "STAGE_MISSING_MODULE",
                                      f"module {module_id!r} has no lifecycle stage", module_id))
    return diagnostics


def validate_composition(modules: Sequence[ModuleSpec] = MODULES_SPEC,
                         edges: Sequence[tuple[str, str]] = EDGES,
                         pipelines: Sequence[tuple[str, Sequence[str]]] = STAGE_PIPELINES,
                         handlers: Mapping[str, "Handler"] | None = None) -> CompositionReport:
    """Validate the complete module, team, handler, stage, and graph composition."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [module.id for module in modules]))
    diagnostics.extend(validate_handlers(modules, handlers))
    diagnostics.extend(validate_stages(modules, pipelines))
    order, order_diagnostics = topological_order(modules, edges)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    module_caps = {capability for module in modules for capability in module.capabilities}
    capabilities = tuple(sorted(module_caps | set(SYSTEM_CAPABILITIES)))
    dependencies = {module.id: tuple(module.requires) for module in modules}
    return CompositionReport(
        status=status,
        modules=tuple(module.id for module in modules),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(modules: Sequence[ModuleSpec] = MODULES_SPEC) -> dict[str, Any]:
    """Return a structured inventory of modules, teams, guarantees, and capability ownership."""
    order, _ = topological_order(modules)
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    return {
        "count": len(modules),
        "order": list(order),
        "system": {"id": SYSTEM_ID, "capabilities": list(SYSTEM_CAPABILITIES)},
        "modules": [module.to_dict() for module in modules],
        "capabilities": dict(sorted(ownership.items())),
        "team_summary": {
            "teams": len(modules),
            "roles": sum(len(module.team.roles) for module in modules),
            "leads": [module.team.lead for module in modules],
            "handoff_kinds": sorted({kind for module in modules for kind in module.team.handoff_kinds}),
        },
    }


# ---------------------------------------------------------------------------
# Deterministic demo: embedded handlers for all five teams
# ---------------------------------------------------------------------------

MIN_PASSAGE_LENGTH = 40
RESEARCHERS: tuple[str, ...] = ("alpha", "beta")

DEFAULT_QUESTION = "Authentication outage: sessions and key rotation?"
DEFAULT_CORPUS: dict[str, str] = {
    "authentication": (
        "Authentication failed for enterprise sessions because the rotated signing key was "
        "deployed before every edge node reloaded it."
    ),
    "outage": (
        "The January authentication outage lasted 38 minutes and ended after a controlled reload "
        "restored consistent session validation across all edge nodes."
    ),
    "sessions": (
        "Existing user sessions stayed valid on edge nodes holding the previous key, so requests "
        "validated on one node could be rejected on another."
    ),
    "rotation": (
        "Rotation now runs as an overlap: the new signing key is published everywhere for 24 "
        "hours before the previous key is retired."
    ),
}

INCIDENT_SEVERITIES: tuple[str, ...] = ("sev1", "sev2", "sev3", "sev4")
INCIDENT_SLA_MINUTES: dict[str, int] = {"sev1": 15, "sev2": 60, "sev3": 240, "sev4": 1440}
INCIDENT_CHECKPOINT_OFFSETS: dict[str, tuple[tuple[str, int], ...]] = {
    "sev1": (("ack", 0), ("status", 15), ("mitigate", 60), ("review", 1440)),
    "sev2": (("ack", 0), ("status", 30), ("mitigate", 120), ("review", 1440)),
    "sev3": (("ack", 0), ("status", 120), ("mitigate", 480), ("review", 2880)),
    "sev4": (("ack", 0), ("status", 480), ("mitigate", 1440), ("review", 4320)),
}
INCIDENT_REQUIRED_ROLES: dict[str, tuple[str, ...]] = {
    "sev1": ("incident_commander", "triage_engineer", "communications_lead", "scribe"),
    "sev2": ("incident_commander", "triage_engineer", "communications_lead"),
    "sev3": ("incident_commander", "triage_engineer"),
    "sev4": ("incident_commander",),
}
INCIDENT_ROLE_DETAILS: dict[str, tuple[str, str]] = {
    "incident_commander": ("Owns severity validation, coordination, handoff and report",
                           "engineering_leadership"),
    "triage_engineer": ("Diagnoses impact, selects containment and runs checkpoints",
                        "incident_commander"),
    "communications_lead": ("Owns audience updates and status cadence", "incident_commander"),
    "scribe": ("Records timeline, decisions and handoff evidence", "incident_commander"),
}
INCIDENT_DEFAULT_ROSTER: dict[str, str] = {
    "incident_commander": "ic.oncall", "triage_engineer": "triage.oncall",
    "communications_lead": "comms.oncall", "scribe": "scribe.oncall",
}
INCIDENT_PHASE_OWNER: dict[str, str] = {
    "ack": "triage_engineer", "status": "communications_lead",
    "mitigate": "triage_engineer", "review": "incident_commander",
}
DEFAULT_INCIDENT: dict[str, Any] = {
    "id": "INC-1042",
    "title": "Authentication outage after session key rotation",
    "service": "auth-api",
    "summary": (
        "Session validation failed for enterprise tenants after a rotated signing key was "
        "deployed without overlap."
    ),
    "severity": "sev2",
    "category": "security",
    "signals": ["breach", "customer_impact"],
    "detected_at": "2026-01-01T08:45:00Z",
}

REVIEW_ROLES: tuple[str, ...] = ("code_owner", "security_reviewer", "test_reviewer")
REVIEW_ROLE_FOCUS: dict[str, str] = {
    "code_owner": "Reviews correctness, maintainability and API compatibility",
    "security_reviewer": "Reviews auth, secrets, dependencies and data exposure",
    "test_reviewer": "Reviews regression coverage, edge cases and test quality",
}
REVIEW_DEFAULT_ROSTER: dict[str, str] = {
    "code_owner": "maintainer.oncall", "security_reviewer": "security.oncall",
    "test_reviewer": "test.oncall",
}
REVIEW_DEADLINE_HOURS: dict[str, int] = {"low": 24, "medium": 12, "high": 4, "critical": 1}
REVIEW_VERDICTS: tuple[str, ...] = ("approve", "request_changes", "comment")
REVIEW_TAG_WEIGHTS: dict[str, int] = {
    "breaking": 20, "security": 15, "migration": 15,
    "hotfix": 10, "dependency": 10, "regression": 10,
}
DEFAULT_CHANGE: dict[str, Any] = {
    "id": "CHG-2077",
    "title": "Add overlapping session key rotation",
    "author": "dev.ada",
    "files": ["src/auth/session.py", "tests/test_session.py", "docs/runbooks/auth.md"],
    "lines_added": 180,
    "risk_tags": ["security", "regression"],
}

SUPPORT_TIERS: tuple[str, ...] = ("standard", "premium", "enterprise", "vip")
SUPPORT_TIER_WEIGHT: dict[str, int] = {"standard": 0, "premium": 15, "enterprise": 25, "vip": 35}
SUPPORT_SLA_MINUTES: dict[str, int] = {"P1": 15, "P2": 60, "P3": 480, "P4": 2880}
SUPPORT_PRIORITY_ORDER: tuple[str, ...] = ("P1", "P2", "P3", "P4")
SUPPORT_QUEUE_BY_PRIORITY: dict[str, str] = {"P1": "escalation", "P2": "tier2", "P3": "tier1", "P4": "tier1"}
SUPPORT_OWNER_BY_QUEUE: dict[str, str] = {
    "tier1": "tier1_resolver", "tier2": "tier2_specialist", "escalation": "escalation_manager",
}
SUPPORT_NEXT_TIER: dict[str, str] = {"tier1": "tier2", "tier2": "escalation"}
SUPPORT_TIER_RANK: dict[str, int] = {"tier1": 0, "tier2": 1, "escalation": 2}
SUPPORT_CRITICAL_WORDS: tuple[str, ...] = (
    "outage", "data loss", "breach", "security", "down", "compromised",
)
SUPPORT_HIGH_WORDS: tuple[str, ...] = (
    "cannot access", "blocked", "urgent", "failed", "error", "login", "refund", "charged",
)
SUPPORT_MEDIUM_WORDS: tuple[str, ...] = ("slow", "timeout", "question", "how", "issue", "bug")
DEFAULT_SUPPORT_CASES: list[dict[str, Any]] = [
    {
        "id": "CASE-3001",
        "subject": "Cannot access dashboard after sign-in outage",
        "body": "Enterprise users are blocked and see login errors since the authentication outage.",
        "customer_tier": "enterprise",
        "channel": "email",
        "tags": ["escalated"],
        "created_at": "2026-01-01T08:30:00Z",
    },
    {
        "id": "CASE-3002",
        "subject": "How do I rotate API tokens?",
        "body": "Question about rotating API tokens for our integration.",
        "customer_tier": "premium",
        "channel": "chat",
        "tags": ["question"],
        "created_at": "2026-01-01T08:55:00Z",
    },
    {
        "id": "CASE-3003",
        "subject": "Refund requested for duplicate charge",
        "body": "We were charged twice and need a refund.",
        "customer_tier": "standard",
        "channel": "email",
        "tags": ["billing"],
        "created_at": "2026-01-01T08:50:00Z",
    },
]
DEFAULT_ESCALATION_REQUESTS: list[dict[str, Any]] = [
    {
        "case_id": "CASE-3002",
        "reason": "Premium integration blocked pending session key rotation guidance.",
        "target_tier": "tier2",
        "recipient": "tier2_specialist_inbox",
    },
]

SALES_SOURCES: dict[str, int] = {
    "referral": 10, "partner": 8, "event": 6, "inbound": 5, "outbound": 2, "other": 0,
}
SALES_ROLE_FOCUS: dict[str, str] = {
    "account_executive": "Owns qualification, relationship and negotiation",
    "solutions_engineer": "Owns technical validation and integration requirements",
    "deal_desk_analyst": "Owns pricing, discount approval and contract terms",
}
SALES_DEFAULT_ROSTER: dict[str, str] = {
    "account_executive": "ae.oncall", "solutions_engineer": "se.oncall",
    "deal_desk_analyst": "dealdesk.oncall",
}
SALES_SLA_HOURS: dict[str, int] = {"A": 4, "B": 12, "C": 24, "D": 48}
SALES_STAGES: tuple[str, ...] = ("discovery", "proposal", "negotiation", "closed_won", "closed_lost")
SALES_STAGE_PROBABILITY: dict[str, float] = {
    "qualified": 0.1, "assigned": 0.15, "discovery": 0.2, "proposal": 0.45,
    "negotiation": 0.7, "closed_won": 1.0, "closed_lost": 0.0,
}
SALES_REQUIRED_ARTIFACTS: dict[str, tuple[str, ...]] = {
    "discovery": ("qualification",),
    "proposal": ("qualification", "proposal_doc"),
    "negotiation": ("qualification", "proposal_doc", "pricing_approval"),
    "closed_won": ("qualification", "signed_order"),
    "closed_lost": ("qualification", "loss_reason"),
}
SALES_STAGE_RECIPIENT: dict[str, str] = {
    "discovery": "solutions_engineer", "proposal": "deal_desk", "negotiation": "sales_manager",
    "closed_won": "delivery", "closed_lost": "sales_manager",
}
SALES_TECH_WORDS: tuple[str, ...] = (
    "integration", "api", "security", "technical", "migration", "sso", "data",
)
DEFAULT_LEAD: dict[str, Any] = {
    "id": "LEAD-4100",
    "company": "Northwind Robotics",
    "need": "Replace manual session key rotation with automated API and SSO integration",
    "source": "referral",
    "employees": 450,
    "budget": 85000,
    "timeline_days": 45,
    "authority": True,
    "champion": True,
    "requested_discount_pct": 10,
}
DEFAULT_DEAL_STAGE = "proposal"

DEMO_OPTIONS: tuple[str, ...] = (
    "start", "question", "corpus", "max_subquestions", "min_citations", "incident", "change",
    "reviews", "checks", "override", "cases", "escalation_requests", "lead", "stage", "artifacts",
)


def _iso(value: datetime) -> str:
    """Format an aware datetime as deterministic UTC ISO-8601."""
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _parse_iso(value: Any, name: str) -> datetime:
    """Parse an ISO-8601 string into an aware UTC datetime."""
    if not isinstance(value, str) or not value.strip():
        raise SystemError(f"{name} must be a non-empty ISO timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise SystemError(f"{name} is not a valid ISO timestamp") from exc
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _require_text(value: Any, name: str) -> str:
    """Return a trimmed non-empty string or raise SystemError."""
    if not isinstance(value, str) or not value.strip():
        raise SystemError(f"{name} must be a non-empty string")
    return value.strip()


def _require_mapping(value: Any, name: str) -> Mapping[str, Any]:
    """Ensure a value is a mapping or raise SystemError."""
    if not isinstance(value, Mapping):
        raise SystemError(f"{name} must be a mapping")
    return value


def _require_artifact(state: Mapping[str, Any], key: str, name: str) -> dict[str, Any]:
    """Return a prior stage artifact required by the current handler."""
    artifact = state.get(key)
    if not isinstance(artifact, Mapping) or not artifact:
        raise SystemError(f"{name} artifact is required before this handler")
    return dict(artifact)


def _make_handoff(sender: str, receiver: str, kind: str, payload: Mapping[str, Any],
                  created_at: str) -> dict[str, Any]:
    """Create one validated immutable-style handoff record."""
    for name, value in (("sender", sender), ("receiver", receiver),
                        ("kind", kind), ("created_at", created_at)):
        if not isinstance(value, str) or not value.strip():
            raise SystemError(f"handoff {name} must be a non-empty string")
    if not isinstance(payload, Mapping):
        raise SystemError("handoff payload must be a mapping")
    return {"sender": sender.strip(), "receiver": receiver.strip(), "kind": kind.strip(),
            "payload": dict(payload), "created_at": created_at}


class _LifecycleClock:
    """Deterministic clock that advances one minute between lifecycle stages."""

    def __init__(self, start: datetime) -> None:
        if not isinstance(start, datetime) or start.tzinfo is None:
            raise SystemError("start must be a timezone-aware datetime")
        self._now = start.astimezone(timezone.utc)

    def now(self) -> datetime:
        """Return the current deterministic UTC time."""
        return self._now

    def advance(self, minutes: int = 1) -> datetime:
        """Advance the clock by a non-negative number of minutes."""
        if minutes < 0:
            raise SystemError("clock advance must be non-negative")
        self._now = self._now + timedelta(minutes=minutes)
        return self._now


@dataclass
class DemoContext:
    """Mutable per-run demo state, clock, options, and handler trace."""

    clock: _LifecycleClock
    options: Mapping[str, Any]
    artifacts: dict[str, dict[str, Any]] = field(default_factory=dict)
    inbound_handoff: dict[str, Any] | None = None
    trace: list[dict[str, Any]] = field(default_factory=list)

    @property
    def now(self) -> datetime:
        """Return the current injected clock value."""
        return self.clock.now()

    def timestamp(self) -> str:
        """Return the current injected clock formatted as UTC ISO-8601."""
        return _iso(self.now)

    def state(self, module_id: str) -> dict[str, Any]:
        """Return the mutable artifact store for one module stage."""
        return self.artifacts.setdefault(module_id, {})

    def emit(self, module_id: str, capability: str, outcome: str, **details: Any) -> None:
        """Append one ordered trace entry for a completed handler."""
        entry: dict[str, Any] = {"step": len(self.trace) + 1, "module": module_id,
                                 "capability": capability, "outcome": outcome,
                                 "at": self.timestamp()}
        entry.update(details)
        self.trace.append(entry)


Handler = Callable[[DemoContext, str], None]


def _option_question(ctx: DemoContext) -> str:
    """Return the validated research question option."""
    question = ctx.options.get("question", DEFAULT_QUESTION)
    if not isinstance(question, str):
        raise SystemError("payload.question must be a string")
    return question


def _option_positive_int(ctx: DemoContext, key: str, default: int) -> int:
    """Return a validated positive integer option."""
    value = ctx.options.get(key, default)
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise SystemError(f"payload.{key} must be an integer >= 1")
    return value


def _validate_corpus(value: Any) -> dict[str, str]:
    """Validate a topic-to-passage corpus mapping."""
    mapping = _require_mapping(value, "payload.corpus")
    cleaned: dict[str, str] = {}
    for topic, passage in mapping.items():
        if not isinstance(topic, str) or not topic.strip():
            raise SystemError("corpus topic keys must be non-empty strings")
        if not isinstance(passage, str):
            raise SystemError(f"corpus passage for {topic!r} must be a string")
        cleaned[topic.strip().lower()] = passage
    return cleaned


def _handle_plan(ctx: DemoContext, module_id: str) -> None:
    """Plan topic sub-questions from the research question."""
    state = ctx.state(module_id)
    question = _option_question(ctx)
    cap = _option_positive_int(ctx, "max_subquestions", 4)
    tokens = [token.strip(".,?;:!()[]{}\"'").lower() for token in question.split()]
    topics = list(dict.fromkeys(token for token in tokens if len(token) >= 4))[:cap]
    subquestions = [{"id": f"sq{index + 1}", "topic": topic, "text": topic}
                    for index, topic in enumerate(topics)]
    state["subquestions"] = subquestions
    ctx.emit(module_id, "plan", "planned", subquestions=len(subquestions),
             topics=[item["topic"] for item in subquestions])


def _handle_delegate(ctx: DemoContext, module_id: str) -> None:
    """Route sub-questions round-robin to researchers and collect cited findings."""
    state = ctx.state(module_id)
    subquestions = state.get("subquestions")
    if not isinstance(subquestions, list):
        raise SystemError("plan must run before delegate")
    corpus = _validate_corpus(ctx.options.get("corpus", DEFAULT_CORPUS))
    findings: list[dict[str, Any]] = []
    gaps: list[str] = []
    routes: list[dict[str, str]] = []
    for index, item in enumerate(subquestions):
        researcher = RESEARCHERS[index % len(RESEARCHERS)]
        topic = str(item["topic"])
        routes.append({"subquestion_id": str(item["id"]), "researcher": researcher})
        passage = corpus.get(topic, "")
        if not passage or len(passage.strip()) < MIN_PASSAGE_LENGTH:
            gaps.append(str(item["id"]))
            continue
        findings.append({
            "subquestion_id": str(item["id"]),
            "researcher": researcher,
            "topic": topic,
            "text": passage.strip(),
            "citations": [f"corpus/{researcher}:{topic}"],
        })
    state["findings"] = findings
    state["gaps"] = gaps
    state["routes"] = routes
    ctx.emit(module_id, "delegate", "delegated", findings=len(findings), gaps=len(gaps),
             researchers=list(RESEARCHERS))


def _handle_compose(ctx: DemoContext, module_id: str) -> None:
    """Compose one cited answer or report evidence gaps, then emit the answer handoff."""
    state = ctx.state(module_id)
    question = _option_question(ctx)
    findings = state.get("findings")
    gaps = state.get("gaps")
    if not isinstance(findings, list) or not isinstance(gaps, list):
        raise SystemError("delegate must run before compose")
    min_citations = _option_positive_int(ctx, "min_citations", 1)
    valid = [item for item in findings if item.get("citations")]
    citations = sorted({citation for item in valid for citation in item["citations"]})
    if gaps or len(valid) < min_citations:
        answer, gap_ids, status = "", list(gaps) or ["insufficient_evidence"], "insufficient_evidence"
    else:
        lines = [f"Answering: {question}"] + [
            f"- {item['text']} [{', '.join(item['citations'])}]" for item in valid
        ]
        answer, gap_ids, status = "\n".join(lines), [], "answered"
    handoff = _make_handoff(
        "writer", "incident_commander", "answer",
        {"question": question, "status": status, "finding_count": len(valid),
         "gap_count": len(gap_ids), "citations": citations},
        ctx.timestamp(),
    )
    state["compose"] = {"status": status, "question": question, "answer": answer, "gaps": gap_ids,
                        "citations": citations, "handoff": handoff}
    ctx.emit(module_id, "compose", status, citations=len(citations), gaps=len(gap_ids))


def _validate_incident(value: Any) -> dict[str, Any]:
    """Validate and normalize an incident mapping for the embedded handler."""
    incident = _require_mapping(value, "payload.incident")
    for key in ("id", "title", "service", "summary", "severity"):
        _require_text(incident.get(key), f"incident.{key}")
    severity = str(incident["severity"]).strip().lower()
    if severity not in INCIDENT_SLA_MINUTES:
        raise SystemError(f"incident.severity must be one of {', '.join(INCIDENT_SEVERITIES)}")
    signals_raw = incident.get("signals", [])
    if not isinstance(signals_raw, (list, tuple)) or not all(isinstance(item, str) for item in signals_raw):
        raise SystemError("incident.signals must be a list of strings")
    category = _require_text(incident.get("category", "general"), "incident.category").lower()
    detected = incident.get("detected_at")
    detected_iso = _iso(_parse_iso(detected, "incident.detected_at")) if detected is not None else ""
    return {
        "id": str(incident["id"]).strip(),
        "title": str(incident["title"]).strip(),
        "service": str(incident["service"]).strip(),
        "summary": str(incident["summary"]).strip(),
        "severity": severity,
        "category": category,
        "signals": [item.strip().lower() for item in signals_raw if item.strip()],
        "detected_at": detected_iso,
    }


def _handle_assign_roles(ctx: DemoContext, module_id: str) -> None:
    """Assign severity-required incident roles with explicit reporting lines."""
    state = ctx.state(module_id)
    incident = _validate_incident(ctx.options.get("incident", DEFAULT_INCIDENT))
    required = INCIDENT_REQUIRED_ROLES[incident["severity"]]
    assignments: list[dict[str, Any]] = []
    for role in required:
        owner = INCIDENT_DEFAULT_ROSTER[role]
        responsibility, reports_to = INCIDENT_ROLE_DETAILS[role]
        assignments.append({"role": role, "owner": owner, "responsibility": responsibility,
                            "reports_to": reports_to, "lead": role == "incident_commander"})
    ts = ctx.timestamp()
    record = _make_handoff("incident_commander", "response_team", "assign_roles",
                           {"incident_id": incident["id"], "roles": list(required)}, ts)
    state["incident"] = incident
    state["roles"] = {
        "status": "assigned", "incident_id": incident["id"], "severity": incident["severity"],
        "assigned_at": ts, "lead": "incident_commander", "assignments": assignments,
        "reporting_lines": [f"{item['role']} -> {item['reports_to']}" for item in assignments],
        "required_roles": list(required), "handoff": record,
    }
    ctx.emit(module_id, "assign_roles", "assigned", roles=len(assignments),
             severity=incident["severity"], owners=[item["owner"] for item in assignments])


def _incident_actions(incident: Mapping[str, Any], now: datetime) -> list[dict[str, Any]]:
    """Build read-only response actions from severity, category, and signals."""
    specs: list[tuple[str, str, str, int]] = [
        ("confirm_impact", "triage_engineer", f"Confirm impact on {incident['service']}", 0),
        ("draft_status_update", "communications_lead", "Draft an initial status update", 10),
    ]
    signals = set(incident["signals"])
    if signals & {"data_loss", "breach", "leak", "corruption"}:
        specs.append(("preserve_evidence", "scribe", "Preserve logs and evidence", 5))
        specs.append(("restrict_access", "triage_engineer", "Propose access restriction", 15))
    if incident["category"] in ("security", "account") or "breach" in signals:
        specs.append(("protect_credentials", "triage_engineer", "Rotate exposed credentials", 20))
    if incident["category"] == "billing" or "billing_error" in signals:
        specs.append(("pause_billing", "triage_engineer", "Pause billing mutations", 15))
    if incident["severity"] in ("sev1", "sev2"):
        specs.append(("stabilize_service", "triage_engineer", "Apply stabilization runbook", 30))
    specs.append(("record_checkpoint", "scribe", "Record decisions and evidence", 45))
    return [{"order": index + 1, "action_id": action_id, "owner": owner, "detail": detail,
             "due_at": _iso(now + timedelta(minutes=offset)), "mutates": False, "status": "pending"}
            for index, (action_id, owner, detail, offset) in enumerate(specs)]


def _handle_coordinate_response(ctx: DemoContext, module_id: str) -> None:
    """Build injected-clock checkpoints, communications, and read-only actions."""
    state = ctx.state(module_id)
    incident = _validate_incident(state.get("incident"))
    roles = _require_artifact(state, "roles", "role")
    if (roles.get("incident_id") != incident["id"] or roles.get("status") != "assigned"
            or roles.get("severity") != incident["severity"]):
        raise SystemError("role artifact does not match the incident or is not assigned")
    if not isinstance(roles.get("assignments"), list) or not roles["assignments"]:
        raise SystemError("role artifact must contain assignments")
    now = ctx.now
    severity = incident["severity"]
    checkpoints = [{
        "sequence": index + 1, "phase": phase, "offset_minutes": offset,
        "owner": INCIDENT_PHASE_OWNER[phase],
        "due_at": _iso(now + timedelta(minutes=offset)), "status": "pending",
    } for index, (phase, offset) in enumerate(INCIDENT_CHECKPOINT_OFFSETS[severity])]
    next_checkpoint = next((item for item in checkpoints if item["offset_minutes"] > 0),
                           checkpoints[-1])
    status_offsets = [offset for phase, offset in INCIDENT_CHECKPOINT_OFFSETS[severity]
                      if phase == "status"]
    cadence = status_offsets[0] if status_offsets else INCIDENT_SLA_MINUTES[severity]
    actions = _incident_actions(incident, now)
    ts = ctx.timestamp()
    record = _make_handoff(
        "incident_commander", "response_team", "coordinate_response",
        {"incident_id": incident["id"], "checkpoint_count": len(checkpoints),
         "action_count": len(actions)}, ts,
    )
    communications = {"cadence_minutes": cadence, "owner": "communications_lead",
                      "audiences": ["engineering", "support", "customers"],
                      "initial_update_due_at": _iso(now + timedelta(minutes=10))}
    state["response"] = {
        "status": "coordinated", "incident_id": incident["id"], "severity": severity,
        "coordinated_at": ts, "sla_minutes": INCIDENT_SLA_MINUTES[severity],
        "checkpoints": checkpoints, "actions": actions, "communications": communications,
        "next_checkpoint": next_checkpoint, "handoff": record,
    }
    ctx.emit(module_id, "coordinate_response", "coordinated", checkpoints=len(checkpoints),
             actions=len(actions), cadence_minutes=cadence)


def _handle_handoff_incident(ctx: DemoContext, module_id: str) -> None:
    """Package and hand off the incident response to the review lead."""
    state = ctx.state(module_id)
    incident = _validate_incident(state.get("incident"))
    roles = _require_artifact(state, "roles", "role")
    response = _require_artifact(state, "response", "response")
    if roles.get("incident_id") != incident["id"] or roles.get("status") != "assigned":
        raise SystemError("role artifact does not match the incident")
    if response.get("incident_id") != incident["id"] or response.get("status") != "coordinated":
        raise SystemError("response artifact does not match the incident")
    checkpoints, actions = response.get("checkpoints"), response.get("actions")
    if not isinstance(checkpoints, list) or not checkpoints or not isinstance(actions, list):
        raise SystemError("response artifact is missing checkpoints or actions")
    now = ctx.now
    overdue = sum(1 for item in checkpoints
                  if _parse_iso(item.get("due_at"), "checkpoint.due_at") < now)
    open_actions = [item.get("action_id") for item in actions if item.get("status") == "pending"]
    summary = (f"{incident['severity'].upper()} {incident['id']} on {incident['service']}: "
               f"{len(roles.get('assignments', []))} roles, {len(open_actions)} open actions, "
               f"{overdue} checkpoint(s) overdue")
    ts = ctx.timestamp()
    recipient = "review_lead"
    record = _make_handoff(
        "incident_commander", recipient, "incident_handoff",
        {"incident_id": incident["id"], "severity": incident["severity"],
         "service": incident["service"], "summary": summary, "open_actions": open_actions,
         "overdue_checkpoints": overdue, "artifacts": ["role_result", "response_result"]}, ts,
    )
    state["handoff"] = {
        "status": "handed_off", "incident_id": incident["id"], "recipient": recipient,
        "handed_off_at": ts, "summary": summary, "open_actions": open_actions,
        "overdue_checkpoints": overdue, "handoff": record,
    }
    ctx.emit(module_id, "handoff_incident", "handed_off", recipient=recipient,
             open_actions=len(open_actions), overdue_checkpoints=overdue)


def _handle_incident_report(ctx: DemoContext, module_id: str) -> None:
    """Validate the incident artifact chain and build the final report."""
    state = ctx.state(module_id)
    incident = _validate_incident(state.get("incident"))
    roles = _require_artifact(state, "roles", "role")
    response = _require_artifact(state, "response", "response")
    handoff = _require_artifact(state, "handoff", "handoff")
    if roles.get("incident_id") != incident["id"] or roles.get("status") != "assigned":
        raise SystemError("role artifact does not match the incident")
    if response.get("incident_id") != incident["id"] or response.get("status") != "coordinated":
        raise SystemError("response artifact does not match the incident")
    if handoff.get("incident_id") != incident["id"] or handoff.get("status") != "handed_off":
        raise SystemError("handoff artifact does not match the incident")
    checkpoints, actions = response.get("checkpoints"), response.get("actions")
    if not isinstance(checkpoints, list) or not checkpoints or not isinstance(actions, list):
        raise SystemError("response artifact is missing checkpoints or actions")
    now = ctx.now
    detected = (_parse_iso(incident["detected_at"], "incident.detected_at")
                if incident["detected_at"] else now)
    elapsed = max(0, int((now - detected).total_seconds() // 60))
    timeline, overdue = [], 0
    for item in checkpoints:
        is_overdue = _parse_iso(item.get("due_at"), "checkpoint.due_at") < now
        overdue += 1 if is_overdue else 0
        timeline.append({"sequence": item.get("sequence"), "phase": item.get("phase"),
                         "owner": item.get("owner"), "due_at": item.get("due_at"),
                         "overdue": is_overdue})
    within_sla = elapsed <= INCIDENT_SLA_MINUTES[incident["severity"]]
    diagnostics = [{"code": "INCIDENT_REPORT_GENERATED", "severity": "info",
                    "message": f"Report generated for {incident['id']}.", "field": "report"}]
    if not within_sla:
        diagnostics.append({"code": "INCIDENT_SLA_BREACHED", "severity": "warning",
                            "message": f"Elapsed {elapsed} minutes exceeds SLA target.",
                            "field": "elapsed_minutes"})
    if overdue:
        diagnostics.append({"code": "INCIDENT_CHECKPOINTS_OVERDUE", "severity": "warning",
                            "message": f"{overdue} checkpoint(s) are past due.",
                            "field": "checkpoints"})
    metrics = {"elapsed_minutes": elapsed, "sla_minutes": INCIDENT_SLA_MINUTES[incident["severity"]],
               "within_sla": within_sla, "overdue_checkpoints": overdue,
               "role_count": len(roles.get("assignments", [])),
               "checkpoint_count": len(checkpoints), "action_count": len(actions)}
    report = {"report_id": f"RPT-{incident['id']}", "incident_id": incident["id"],
              "title": incident["title"], "service": incident["service"],
              "severity": incident["severity"], "generated_at": ctx.timestamp(),
              "lead": roles.get("lead", "incident_commander"),
              "recipient": handoff.get("recipient", ""), "metrics": metrics,
              "timeline": timeline, "summary": handoff.get("summary", ""),
              "diagnostics": diagnostics}
    state["report"] = {"status": "complete", "incident_id": incident["id"],
                       "report": report, "diagnostics": diagnostics}
    ctx.emit(module_id, "incident_report", "complete", elapsed_minutes=elapsed,
             within_sla=within_sla, overdue_checkpoints=overdue)


def _validate_change(value: Any) -> dict[str, Any]:
    """Validate and normalize a code change mapping for the embedded handler."""
    change = _require_mapping(value, "payload.change")
    for key in ("id", "title", "author"):
        _require_text(change.get(key), f"change.{key}")
    files = change.get("files")
    if not isinstance(files, (list, tuple)) or not files or not all(
            isinstance(path, str) and path.strip() for path in files):
        raise SystemError("change.files must be a non-empty list of paths")
    lines = change.get("lines_added", 0)
    if isinstance(lines, bool) or not isinstance(lines, int) or lines < 0:
        raise SystemError("change.lines_added must be a non-negative integer")
    tags = change.get("risk_tags", [])
    if not isinstance(tags, (list, tuple)) or not all(isinstance(tag, str) for tag in tags):
        raise SystemError("change.risk_tags must be a list of strings")
    return {"id": str(change["id"]).strip(), "title": str(change["title"]).strip(),
            "author": str(change["author"]).strip(), "lines_added": lines,
            "files": [path.strip().replace("\\", "/") for path in files],
            "risk_tags": sorted({tag.strip().lower() for tag in tags if tag.strip()})}


def _classify_areas(files: Sequence[str]) -> list[str]:
    """Classify touched files into review areas."""
    areas: set[str] = set()
    for raw in files:
        path, name = raw.lower(), raw.lower().rsplit("/", 1)[-1]
        if any(token in path for token in ("auth", "security", "crypto", "secret", "token")):
            areas.add("security")
        if "test" in path or path.startswith("tests/"):
            areas.add("tests")
        if name.endswith((".md", ".rst", ".txt")):
            areas.add("docs")
        if name.endswith((".sql", ".csv")) or "migration" in path:
            areas.add("data")
        if name in ("dockerfile", "makefile") or name.endswith((".yml", ".yaml", ".tf")) \
                or path.startswith(("deploy/", "infra/")):
            areas.add("infra")
        if name.endswith((".py", ".ts", ".tsx", ".js", ".go", ".rs", ".java")):
            areas.add("api")
    return sorted(areas) or ["general"]


def _score_risk(change: Mapping[str, Any], areas: Sequence[str]) -> dict[str, Any]:
    """Compute a bounded risk score, level, and contributors."""
    lines = int(change["lines_added"])
    size = 30 if lines > 400 else 20 if lines > 150 else 10 if lines > 50 else 0
    files = 15 if len(change["files"]) > 10 else 8 if len(change["files"]) > 4 else 0
    area = 30 if "security" in areas else 15 if {"data", "infra"} & set(areas) else 0
    tags = min(40, sum(REVIEW_TAG_WEIGHTS.get(tag, 0) for tag in change["risk_tags"]))
    score = min(100, size + files + area + tags)
    level = "critical" if score >= 70 else "high" if score >= 45 else "medium" if score >= 20 else "low"
    return {"score": score, "level": level, "areas": list(areas),
            "contributors": {"size": size, "files": files, "areas": area, "tags": tags}}


def _handle_assign_reviewers(ctx: DemoContext, module_id: str) -> None:
    """Score change risk and assign reviewer roles with a deadline."""
    state = ctx.state(module_id)
    change = _validate_change(ctx.options.get("change", DEFAULT_CHANGE))
    risk = _score_risk(change, _classify_areas(change["files"]))
    needed = ["code_owner"]
    if risk["level"] in ("high", "critical") or "security" in risk["areas"] \
            or "security" in change["risk_tags"]:
        needed.append("security_reviewer")
    if "tests" in risk["areas"] or change["lines_added"] >= 50 or risk["level"] != "low" \
            or "regression" in change["risk_tags"]:
        needed.append("test_reviewer")
    selected = needed[:len(REVIEW_ROLES)]
    owners = [REVIEW_DEFAULT_ROSTER[role] for role in selected]
    assignments = [{"role": role, "owner": REVIEW_DEFAULT_ROSTER[role],
                    "focus": REVIEW_ROLE_FOCUS[role], "reports_to": "review_lead",
                    "lead": False} for role in selected]
    checks = ["ci_tests"] + (["security_scan"] if "security_reviewer" in selected else []) \
        + (["coverage_check"] if "test_reviewer" in selected else [])
    now = ctx.now
    ts = ctx.timestamp()
    hours = REVIEW_DEADLINE_HOURS[risk["level"]]
    deadline_at = _iso(now + timedelta(hours=hours))
    record = _make_handoff("review_lead", "reviewers", "assign_reviewers",
                           {"change_id": change["id"], "reviewers": owners}, ts)
    state["change"] = change
    state["assignment"] = {
        "status": "assigned", "change_id": change["id"], "lead": "review_lead",
        "assigned_at": ts, "deadline_hours": hours, "deadline_at": deadline_at,
        "risk": risk, "assignments": assignments, "required_checks": checks, "handoff": record,
    }
    ctx.emit(module_id, "assign_reviewers", "assigned", reviewers=len(assignments),
             risk_score=risk["score"], risk_level=risk["level"], deadline_at=deadline_at)


def _default_reviews(assignments: Sequence[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Derive deterministic valid reviews for the computed reviewer assignments."""
    reviews: list[dict[str, Any]] = []
    for item in assignments:
        role = item["role"]
        if role == "test_reviewer":
            reviews.append({"reviewer": item["owner"], "verdict": "comment", "blocking_issues": 0,
                            "notes": "Add a regression test covering the old-key overlap window."})
        elif role == "security_reviewer":
            reviews.append({"reviewer": item["owner"], "verdict": "approve", "blocking_issues": 0,
                            "notes": "Key overlap satisfies the rotation policy."})
        else:
            reviews.append({"reviewer": item["owner"], "verdict": "approve", "blocking_issues": 0,
                            "notes": "Session validation path is clear and compatible."})
    return reviews


def _handle_collect_reviews(ctx: DemoContext, module_id: str) -> None:
    """Validate assigned reviews and report completeness against the deadline."""
    state = ctx.state(module_id)
    change = _validate_change(state.get("change", ctx.options.get("change", DEFAULT_CHANGE)))
    assignment = _require_artifact(state, "assignment", "assignment")
    if assignment.get("change_id") != change["id"] or assignment.get("status") != "assigned":
        raise SystemError("assignment artifact does not match the change")
    assigned = {item.get("owner"): item.get("role") for item in assignment.get("assignments", [])
                if isinstance(item, Mapping)}
    if not assigned:
        raise SystemError("assignment artifact has no reviewers")
    raw_reviews = ctx.options.get("reviews")
    if raw_reviews is None:
        raw_reviews = _default_reviews(assignment["assignments"])
    if not isinstance(raw_reviews, (list, tuple)):
        raise SystemError("payload.reviews must be a list")
    collected: list[dict[str, Any]] = []
    seen: set[str] = set()
    counts = {verdict: 0 for verdict in REVIEW_VERDICTS}
    blocking = 0
    for raw in raw_reviews:
        if not isinstance(raw, Mapping):
            raise SystemError("each review must be a mapping")
        reviewer = raw.get("reviewer")
        if not isinstance(reviewer, str) or not reviewer.strip():
            raise SystemError("review.reviewer must be a non-empty string")
        reviewer = reviewer.strip()
        if reviewer not in assigned:
            raise SystemError(f"reviewer {reviewer!r} is not assigned")
        if reviewer in seen:
            raise SystemError(f"duplicate review from {reviewer!r}")
        verdict = raw.get("verdict")
        if verdict not in REVIEW_VERDICTS:
            raise SystemError(f"review.verdict must be one of {', '.join(REVIEW_VERDICTS)}")
        issues = raw.get("blocking_issues", 0)
        if isinstance(issues, bool) or not isinstance(issues, int) or issues < 0:
            raise SystemError("review.blocking_issues must be a non-negative integer")
        notes = raw.get("notes", "")
        if not isinstance(notes, str):
            raise SystemError("review.notes must be a string")
        seen.add(reviewer)
        counts[verdict] += 1
        blocking += issues
        collected.append({"reviewer": reviewer, "role": assigned[reviewer], "verdict": verdict,
                          "blocking_issues": issues, "notes": notes.strip()})
    now = ctx.now
    deadline = _parse_iso(assignment.get("deadline_at"), "assignment.deadline_at")
    missing = [owner for owner in assigned if owner not in seen]
    complete = not missing
    ts = ctx.timestamp()
    record = _make_handoff("reviewers", "review_lead", "collect_reviews",
                           {"change_id": change["id"], "submitted": len(collected)}, ts)
    state["collection"] = {
        "status": "collected" if complete else "incomplete", "change_id": change["id"],
        "collected_at": ts, "collected": collected, "counts": counts,
        "blocking_issues": blocking, "missing_reviewers": missing,
        "deadline_at": _iso(deadline), "deadline_passed": now > deadline, "handoff": record,
    }
    ctx.emit(module_id, "collect_reviews", "collected" if complete else "incomplete",
             submitted=len(collected), missing=len(missing), deadline_passed=now > deadline)


def _normalize_checks(value: Any) -> dict[str, bool]:
    """Normalize check results supplied as booleans or passed/failed strings."""
    mapping = _require_mapping(value, "payload.checks")
    normalized: dict[str, bool] = {}
    for name, status in mapping.items():
        if not isinstance(name, str) or not name.strip():
            raise SystemError("check names must be non-empty strings")
        if isinstance(status, bool):
            normalized[name.strip()] = status
        elif status in ("passed", "failed"):
            normalized[name.strip()] = status == "passed"
        else:
            raise SystemError(f"invalid status for check {name!r}")
    return normalized


def _validate_override(value: Any) -> dict[str, str] | None:
    """Validate an optional review lead override."""
    if value is None:
        return None
    override = _require_mapping(value, "payload.override")
    if override.get("by") != "review_lead":
        raise SystemError("override.by must be review_lead")
    rationale = override.get("rationale")
    if not isinstance(rationale, str) or len(rationale.strip()) < 10:
        raise SystemError("override.rationale must be at least 10 characters")
    return {"by": "review_lead", "rationale": rationale.strip()}


def _handle_resolve_review(ctx: DemoContext, module_id: str) -> None:
    """Resolve the review decision from reviews, checks, and optional override."""
    state = ctx.state(module_id)
    change = _validate_change(state.get("change"))
    assignment = _require_artifact(state, "assignment", "assignment")
    collection = _require_artifact(state, "collection", "collection")
    if assignment.get("change_id") != change["id"] or assignment.get("status") != "assigned":
        raise SystemError("assignment artifact does not match the change")
    if collection.get("change_id") != change["id"]:
        raise SystemError("collection artifact does not match the change")
    required = assignment.get("required_checks")
    if not isinstance(required, list):
        raise SystemError("assignment artifact is missing required_checks")
    raw_checks = ctx.options.get("checks")
    checks = ({name: True for name in required} if raw_checks is None
              else _normalize_checks(raw_checks))
    failed = [name for name in required if not checks.get(name, False)]
    override = _validate_override(ctx.options.get("override"))
    requested = collection.get("counts", {}).get("request_changes", 0)
    blocking = collection.get("blocking_issues", 0)
    override_applied = False
    if collection.get("status") != "collected":
        decision, reasons = "blocked", ["reviews_incomplete"]
    elif failed:
        decision, reasons = "blocked", ["checks_failed"]
    elif requested > 0:
        if override is not None and blocking == 0:
            decision, reasons, override_applied = "approved", [], True
        else:
            decision, reasons = "changes_requested", ["blocking_review_comments"]
    else:
        decision, reasons = "approved", []
    ts = ctx.timestamp()
    record = _make_handoff("review_lead", "support_lead", "resolve_review",
                           {"change_id": change["id"], "decision": decision}, ts)
    state["resolution"] = {
        "status": "resolved", "change_id": change["id"], "decision": decision,
        "reasons": reasons, "resolved_at": ts, "required_checks": list(required),
        "check_results": checks, "failed_checks": failed, "blocking_issues": blocking,
        "override_applied": override_applied, "override": override, "handoff": record,
    }
    ctx.emit(module_id, "resolve_review", decision, reasons=list(reasons),
             failed_checks=len(failed), override_applied=override_applied)


def _handle_review_report(ctx: DemoContext, module_id: str) -> None:
    """Validate the review artifact chain and build the final review report."""
    state = ctx.state(module_id)
    change = _validate_change(state.get("change"))
    assignment = _require_artifact(state, "assignment", "assignment")
    collection = _require_artifact(state, "collection", "collection")
    resolution = _require_artifact(state, "resolution", "resolution")
    if assignment.get("change_id") != change["id"] or assignment.get("status") != "assigned":
        raise SystemError("assignment artifact does not match the change")
    if collection.get("change_id") != change["id"] \
            or collection.get("status") not in ("collected", "incomplete"):
        raise SystemError("collection artifact does not match the change")
    if resolution.get("change_id") != change["id"] or resolution.get("status") != "resolved":
        raise SystemError("resolution artifact does not match the change")
    now = ctx.now
    assigned_at = _parse_iso(assignment.get("assigned_at"), "assignment.assigned_at")
    turnaround = max(0, int((now - assigned_at).total_seconds() // 60))
    counts = collection.get("counts", {})
    assignments = assignment.get("assignments", [])
    check_results = resolution.get("check_results", {})
    required = resolution.get("required_checks", [])
    passed = sum(1 for name in required if check_results.get(name, False))
    risk = assignment.get("risk", {})
    metrics = {
        "risk_score": risk.get("score", 0), "risk_level": risk.get("level", "low"),
        "reviewer_count": len(assignments), "submitted_count": len(collection.get("collected", [])),
        "approvals": counts.get("approve", 0), "changes_requested": counts.get("request_changes", 0),
        "comments": counts.get("comment", 0), "blocking_issues": collection.get("blocking_issues", 0),
        "checks_passed": passed, "checks_required": len(required),
        "turnaround_minutes": turnaround, "override_applied": bool(resolution.get("override_applied")),
    }
    diagnostics = [{"code": "REVIEW_REPORT_GENERATED", "severity": "info",
                    "message": f"Report generated for {change['id']}.", "field": "report"}]
    if collection.get("deadline_passed"):
        diagnostics.append({"code": "REVIEW_DEADLINE_PASSED", "severity": "warning",
                            "message": "Review exceeded its deadline.", "field": "deadline_at"})
    report = {
        "report_id": f"REV-{change['id']}", "change_id": change["id"], "title": change["title"],
        "author": change["author"], "risk": risk, "lead": assignment.get("lead", "review_lead"),
        "decision": resolution.get("decision"), "status": resolution.get("status"),
        "reasons": list(resolution.get("reasons", [])),
        "reviewers": [item.get("owner") for item in assignments],
        "required_checks": list(required), "failed_checks": list(resolution.get("failed_checks", [])),
        "generated_at": ctx.timestamp(), "metrics": metrics, "diagnostics": diagnostics,
        "summary": (f"{change['id']}: {resolution.get('decision')} by "
                    f"{len(assignments)} reviewer(s) in {turnaround} minute(s)"),
    }
    state["report"] = {"status": "complete", "change_id": change["id"],
                       "report": report, "diagnostics": diagnostics}
    ctx.emit(module_id, "review_report", "complete", decision=resolution.get("decision"),
             turnaround_minutes=turnaround)


def _validate_case(value: Any) -> dict[str, Any]:
    """Validate and normalize one support case mapping."""
    case = _require_mapping(value, "payload case")
    case_id = _require_text(case.get("id"), "case.id")
    subject = _require_text(case.get("subject"), "case.subject")
    body = case.get("body", "")
    if not isinstance(body, str):
        raise SystemError("case.body must be a string")
    tier = case.get("customer_tier", "standard")
    if tier not in SUPPORT_TIERS:
        raise SystemError(f"case.customer_tier must be one of {', '.join(SUPPORT_TIERS)}")
    channel = _require_text(case.get("channel", "email"), "case.channel").lower()
    tags = case.get("tags", [])
    if not isinstance(tags, (list, tuple)) or not all(isinstance(tag, str) for tag in tags):
        raise SystemError("case.tags must be a list of strings")
    created = case.get("created_at")
    created_iso = _iso(_parse_iso(created, "case.created_at")) if created is not None else ""
    return {"id": case_id, "subject": subject, "body": body.strip(), "customer_tier": tier,
            "channel": channel, "tags": sorted({tag.strip().lower() for tag in tags if tag.strip()}),
            "created_at": created_iso}


def _priority_for(score: int) -> str:
    """Map a bounded support score to a priority band."""
    return "P1" if score >= 60 else "P2" if score >= 35 else "P3" if score >= 15 else "P4"


def _bump_priority(priority: str) -> str:
    """Raise a support priority one level, capped at P1."""
    return SUPPORT_PRIORITY_ORDER[max(0, SUPPORT_PRIORITY_ORDER.index(priority) - 1)]


def _handle_triage_queue(ctx: DemoContext, module_id: str) -> None:
    """Validate, score, order, and summarize a support case queue."""
    state = ctx.state(module_id)
    raw_cases = ctx.options.get("cases", DEFAULT_SUPPORT_CASES)
    if not isinstance(raw_cases, (list, tuple)):
        raise SystemError("payload.cases must be a list of case mappings")
    now = ctx.now
    normed: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in raw_cases:
        case = _validate_case(raw)
        if case["id"] in seen:
            raise SystemError(f"duplicate case id: {case['id']!r}")
        seen.add(case["id"])
        normed.append(case)
    triaged: list[dict[str, Any]] = []
    for case in normed:
        text = f"{case['subject']} {case['body']}".lower()
        tags = set(case["tags"])
        points = SUPPORT_TIER_WEIGHT[case["customer_tier"]]
        if any(word in text for word in SUPPORT_CRITICAL_WORDS) or tags & {"outage", "security", "breach"}:
            points += 50
        elif any(word in text for word in SUPPORT_HIGH_WORDS) or tags & {"urgent", "escalated"}:
            points += 20
        elif any(word in text for word in SUPPORT_MEDIUM_WORDS) or "question" in tags:
            points += 10
        if "enterprise" in tags or "vip" in tags:
            points += 10
        created = (_parse_iso(case["created_at"], "case.created_at")
                   if case["created_at"] else now)
        age = max(0, int((now - created).total_seconds() // 60))
        base_priority = _priority_for(min(100, points))
        overdue = bool(case["created_at"]) and age > SUPPORT_SLA_MINUTES[base_priority]
        score = min(100, points + (10 if overdue else 0))
        priority = _priority_for(score)
        queue = SUPPORT_QUEUE_BY_PRIORITY[priority]
        triaged.append({
            "case_id": case["id"], "subject": case["subject"],
            "customer_tier": case["customer_tier"], "channel": case["channel"],
            "tags": case["tags"], "score": score, "priority": priority, "queue": queue,
            "owner_role": SUPPORT_OWNER_BY_QUEUE[queue],
            "sla_minutes": SUPPORT_SLA_MINUTES[priority], "age_minutes": age,
            "overdue": overdue,
            "due_at": _iso(now + timedelta(minutes=SUPPORT_SLA_MINUTES[priority])),
        })
    triaged.sort(key=lambda item: (-item["score"], item["case_id"]))
    summary = {
        "total": len(triaged),
        "by_priority": {priority: sum(1 for item in triaged if item["priority"] == priority)
                        for priority in SUPPORT_PRIORITY_ORDER},
        "by_queue": {queue: sum(1 for item in triaged if item["queue"] == queue)
                     for queue in ("tier1", "tier2", "escalation")},
        "overdue": sum(1 for item in triaged if item["overdue"]),
    }
    state["cases"] = {case["id"]: case for case in normed}
    state["queue"] = {"status": "triaged", "triaged_at": ctx.timestamp(),
                      "triaged": triaged, "summary": summary}
    ctx.emit(module_id, "triage_queue", "triaged", cases=len(triaged),
             overdue=summary["overdue"], by_priority=summary["by_priority"])


def _handle_escalate_case(ctx: DemoContext, module_id: str) -> None:
    """Escalate requested triaged cases upward with a priority bump and new SLA."""
    state = ctx.state(module_id)
    queue = _require_artifact(state, "queue", "queue")
    triaged = queue.get("triaged")
    cases = state.get("cases")
    if not isinstance(triaged, list) or not isinstance(cases, Mapping):
        raise SystemError("queue artifact is malformed")
    records = {item["case_id"]: item for item in triaged}
    raw_requests = ctx.options.get("escalation_requests", DEFAULT_ESCALATION_REQUESTS)
    if not isinstance(raw_requests, (list, tuple)):
        raise SystemError("payload.escalation_requests must be a list")
    escalations: list[dict[str, Any]] = []
    normalized_requests: list[dict[str, str]] = []
    for raw in raw_requests:
        if not isinstance(raw, Mapping):
            raise SystemError("each escalation request must be a mapping")
        case_id = raw.get("case_id")
        if case_id not in records or case_id not in cases:
            raise SystemError(f"unknown case_id in escalation request: {case_id!r}")
        reason = raw.get("reason", "")
        if not isinstance(reason, str) or not reason.strip():
            raise SystemError("escalation reason must be a non-empty string")
        triage = records[case_id]
        current = triage["queue"]
        if current not in SUPPORT_NEXT_TIER:
            raise SystemError(f"case {case_id!r} is already at the highest tier")
        target = raw.get("target_tier") or SUPPORT_NEXT_TIER[current]
        if target not in SUPPORT_TIER_RANK:
            raise SystemError("target_tier must be tier2 or escalation")
        if SUPPORT_TIER_RANK[target] <= SUPPORT_TIER_RANK[current]:
            raise SystemError("escalation must move to a higher tier")
        from_priority = triage["priority"]
        priority = "P1" if target == "escalation" else _bump_priority(from_priority)
        owner = SUPPORT_OWNER_BY_QUEUE[target]
        ts = ctx.timestamp()
        record = _make_handoff(
            "support_lead", owner, "escalate_case",
            {"case_id": case_id, "from_queue": current, "to_queue": target,
             "priority": priority, "reason": reason.strip()}, ts,
        )
        escalations.append({
            "status": "escalated", "case_id": case_id, "escalated_at": ts,
            "from_queue": current, "to_queue": target, "from_priority": from_priority,
            "priority": priority, "owner_role": owner, "reason": reason.strip(),
            "sla_minutes": SUPPORT_SLA_MINUTES[priority],
            "due_at": _iso(ctx.now + timedelta(minutes=SUPPORT_SLA_MINUTES[priority])),
            "handoff": record,
        })
        recipient = _require_text(raw.get("recipient", owner + "_inbox"),
                                  "escalation recipient")
        normalized_requests.append({"case_id": str(case_id), "recipient": recipient})
    state["escalations"] = escalations
    state["escalation_requests"] = normalized_requests
    ctx.emit(module_id, "escalate_case", "escalated" if escalations else "none",
             escalations=len(escalations), targets=[item["to_queue"] for item in escalations])


def _handle_handoff_case(ctx: DemoContext, module_id: str) -> None:
    """Package redacted structured case handoffs for escalated cases."""
    state = ctx.state(module_id)
    queue = _require_artifact(state, "queue", "queue")
    triaged = queue.get("triaged")
    cases = state.get("cases")
    if not isinstance(triaged, list) or not isinstance(cases, Mapping):
        raise SystemError("queue artifact is malformed")
    records = {item["case_id"]: item for item in triaged}
    escalations = state.get("escalations", [])
    requests = state.get("escalation_requests", [])
    if not isinstance(escalations, list) or not isinstance(requests, list):
        raise SystemError("escalation artifacts are malformed")
    handoffs: list[dict[str, Any]] = []
    for escalation, request in zip(escalations, requests):
        case_id = escalation["case_id"]
        case, triage = cases[case_id], records[case_id]
        ts = ctx.timestamp()
        subject = case["subject"][:80]
        summary = f"{triage['priority']} {case_id} [{triage['queue']}]: {subject}"
        context = {
            "priority": triage["priority"], "queue": triage["queue"],
            "sla_minutes": triage["sla_minutes"], "due_at": triage["due_at"],
            "customer_tier": case["customer_tier"], "tags": case["tags"],
            "escalated_to": escalation["to_queue"],
            "escalation_reason": escalation["reason"],
        }
        record = _make_handoff(
            "support_lead", request["recipient"], "handoff_case",
            {"case_id": case_id, "summary": summary, "context": context, "redacted": True}, ts,
        )
        handoffs.append({
            "status": "handed_off", "case_id": case_id, "recipient": request["recipient"],
            "handed_off_at": ts, "summary": summary, "context": context, "redacted": True,
            "handoff": record,
        })
    state["handoffs"] = handoffs
    ctx.emit(module_id, "handoff_case", "handed_off" if handoffs else "none",
             handoffs=len(handoffs), recipients=sorted({item["recipient"] for item in handoffs}))


def _handle_support_report(ctx: DemoContext, module_id: str) -> None:
    """Aggregate queue, escalation, and handoff metrics into a support report."""
    state = ctx.state(module_id)
    queue = _require_artifact(state, "queue", "queue")
    if queue.get("status") != "triaged" or not isinstance(queue.get("triaged"), list):
        raise SystemError("queue artifact must be a triaged queue artifact")
    triaged = queue["triaged"]
    case_ids = {item.get("case_id") for item in triaged if isinstance(item, Mapping)}
    escalations = state.get("escalations", [])
    handoffs = state.get("handoffs", [])
    if not isinstance(escalations, list) or not isinstance(handoffs, list):
        raise SystemError("escalation and handoff artifacts must be lists")
    escalated_ids: set[str] = set()
    for item in escalations:
        if not isinstance(item, Mapping) or item.get("case_id") not in case_ids \
                or item.get("status") != "escalated":
            raise SystemError("escalation artifact does not match the queue")
        escalated_ids.add(str(item["case_id"]))
    handed_ids: set[str] = set()
    for item in handoffs:
        if not isinstance(item, Mapping) or item.get("case_id") not in case_ids \
                or item.get("status") != "handed_off":
            raise SystemError("handoff artifact does not match the queue")
        handed_ids.add(str(item["case_id"]))
    now = ctx.now
    triaged_ids = [item.get("case_id") for item in triaged if isinstance(item, Mapping)]
    metrics = {
        "total_cases": len(triaged_ids),
        "by_priority": {priority: sum(1 for item in triaged if item.get("priority") == priority)
                        for priority in SUPPORT_PRIORITY_ORDER},
        "by_queue": {queue_name: sum(1 for item in triaged if item.get("queue") == queue_name)
                     for queue_name in ("tier1", "tier2", "escalation")},
        "overdue_cases": sum(1 for item in triaged if item.get("overdue") is True),
        "escalated_cases": len(escalated_ids),
        "handed_off_cases": len(handed_ids),
        "pending_handoff": len(set(triaged_ids) - handed_ids),
    }
    diagnostics = [{"code": "SUPPORT_REPORT_GENERATED", "severity": "info",
                    "message": f"Report generated for {len(triaged_ids)} case(s).",
                    "field": "report"}]
    if metrics["pending_handoff"]:
        diagnostics.append({"code": "SUPPORT_CASES_UNHANDED", "severity": "info",
                            "message": f"{metrics['pending_handoff']} case(s) lack a handoff record.",
                            "field": "handoffs"})
    report = {
        "report_id": f"SUP-RPT-{now.strftime('%Y%m%dT%H%MZ')}",
        "generated_at": ctx.timestamp(), "triaged_at": queue.get("triaged_at"),
        "lead": "support_lead", "metrics": metrics, "case_ids": sorted(str(i) for i in triaged_ids),
        "escalated_case_ids": sorted(escalated_ids), "handed_off_case_ids": sorted(handed_ids),
        "diagnostics": diagnostics,
    }
    state["report"] = {"status": "complete", "report": report, "diagnostics": diagnostics}
    ctx.emit(module_id, "support_report", "complete", cases=metrics["total_cases"],
             escalated=metrics["escalated_cases"], pending_handoff=metrics["pending_handoff"])


def _validate_lead(value: Any) -> dict[str, Any]:
    """Validate and normalize one sales lead mapping."""
    lead = _require_mapping(value, "payload.lead")
    for key in ("id", "company", "need"):
        _require_text(lead.get(key), f"lead.{key}")
    source = lead.get("source", "other")
    if source not in SALES_SOURCES:
        raise SystemError(f"lead.source must be one of {', '.join(SALES_SOURCES)}")
    employees, budget, timeline = (lead.get("employees"), lead.get("budget"),
                                   lead.get("timeline_days"))
    if isinstance(employees, bool) or not isinstance(employees, int) or employees < 0:
        raise SystemError("lead.employees must be a non-negative integer")
    if isinstance(budget, bool) or not isinstance(budget, (int, float)) or budget < 0:
        raise SystemError("lead.budget must be a non-negative number")
    if isinstance(timeline, bool) or not isinstance(timeline, int) or timeline < 0:
        raise SystemError("lead.timeline_days must be a non-negative integer")
    for key in ("authority", "champion"):
        if not isinstance(lead.get(key, False), bool):
            raise SystemError(f"lead.{key} must be a boolean")
    discount = lead.get("requested_discount_pct", 0)
    if isinstance(discount, bool) or not isinstance(discount, (int, float)) or not 0 <= discount <= 100:
        raise SystemError("lead.requested_discount_pct must be between 0 and 100")
    return {
        "id": str(lead["id"]).strip(), "company": str(lead["company"]).strip(),
        "need": str(lead["need"]).strip(), "source": source, "employees": employees,
        "budget": float(budget), "timeline_days": timeline,
        "authority": bool(lead.get("authority", False)),
        "champion": bool(lead.get("champion", False)),
        "requested_discount_pct": float(discount),
    }


def _sales_tier_for(score: int) -> str:
    """Map a sales qualification score to a tier."""
    return "A" if score >= 75 else "B" if score >= 55 else "C" if score >= 35 else "D"


def _handle_qualify_lead(ctx: DemoContext, module_id: str) -> None:
    """Score and qualify a sales lead with a transparent breakdown."""
    state = ctx.state(module_id)
    lead = _validate_lead(ctx.options.get("lead", DEFAULT_LEAD))
    threshold = 55
    budget = lead["budget"]
    budget_pts = (25 if budget >= 100000 else 20 if budget >= 50000 else 12 if budget >= 20000
                  else 5 if budget >= 5000 else 0)
    authority_pts = 20 if lead["authority"] else 0
    need_pts = 15 if len(lead["need"]) >= 25 else 10 if len(lead["need"]) >= 10 else 5
    days, employees = lead["timeline_days"], lead["employees"]
    timeline_pts = 15 if days <= 30 else 10 if days <= 90 else 5 if days <= 180 else 0
    size_pts = 10 if employees >= 1000 else 7 if employees >= 200 else 4 if employees >= 50 else 1
    source_pts = SALES_SOURCES[lead["source"]]
    champion_pts = 5 if lead["champion"] else 0
    breakdown = {"budget": budget_pts, "authority": authority_pts, "need": need_pts,
                 "timeline": timeline_pts, "size": size_pts, "source": source_pts,
                 "champion": champion_pts}
    score = min(100, sum(breakdown.values()))
    tier = _sales_tier_for(score)
    disposition = "qualified" if score >= threshold else "nurture" if score >= 35 else "disqualified"
    ts = ctx.timestamp()
    record = _make_handoff(
        "sales_manager", "account_executive", "qualify_lead",
        {"lead_id": lead["id"], "tier": tier, "disposition": disposition, "score": score}, ts,
    )
    state["lead"] = lead
    state["qualification"] = {
        "status": disposition, "lead_id": lead["id"], "company": lead["company"],
        "score": score, "tier": tier, "disposition": disposition, "qualified_at": ts,
        "threshold": threshold, "breakdown": breakdown, "handoff": record,
    }
    ctx.emit(module_id, "qualify_lead", disposition, score=score, tier=tier)


def _handle_assign_deal(ctx: DemoContext, module_id: str) -> None:
    """Assign deal owners and a response SLA from the qualification artifact."""
    state = ctx.state(module_id)
    lead = _validate_lead(state.get("lead", ctx.options.get("lead", DEFAULT_LEAD)))
    qualification = _require_artifact(state, "qualification", "qualification")
    if qualification.get("lead_id") != lead["id"]:
        raise SystemError("qualification artifact does not match the lead")
    tier = qualification.get("tier")
    if qualification.get("status") not in ("qualified", "nurture", "disqualified") \
            or tier not in SALES_SLA_HOURS:
        raise SystemError("qualification artifact has an invalid status or tier")
    if qualification["status"] != "qualified":
        state["assignment"] = {
            "status": "blocked", "lead_id": lead["id"], "reason": "not_qualified",
            "qualification_status": qualification["status"], "assignments": [], "handoff": {},
        }
        ctx.emit(module_id, "assign_deal", "blocked", reason="not_qualified",
                 qualification_status=qualification["status"])
        return
    needed = ["account_executive"]
    need_lower = lead["need"].lower()
    if lead["employees"] >= 200 or any(word in need_lower for word in SALES_TECH_WORDS) or tier == "A":
        needed.append("solutions_engineer")
    if lead["requested_discount_pct"] > 0 or lead["budget"] >= 50000 or tier == "A":
        needed.append("deal_desk_analyst")
    assignments = [{"role": role, "owner": SALES_DEFAULT_ROSTER[role],
                    "focus": SALES_ROLE_FOCUS[role], "reports_to": "sales_manager",
                    "primary": role == "account_executive"} for role in needed]
    hours = SALES_SLA_HOURS[tier]
    ts = ctx.timestamp()
    record = _make_handoff(
        "sales_manager", SALES_DEFAULT_ROSTER["account_executive"], "assign_deal",
        {"lead_id": lead["id"], "tier": tier,
         "owners": [item["owner"] for item in assignments]}, ts,
    )
    state["assignment"] = {
        "status": "assigned", "lead_id": lead["id"], "tier": tier, "assigned_at": ts,
        "primary_owner": SALES_DEFAULT_ROSTER["account_executive"], "assignments": assignments,
        "response_sla_hours": hours,
        "response_due_at": _iso(ctx.now + timedelta(hours=hours)), "handoff": record,
    }
    ctx.emit(module_id, "assign_deal", "assigned", owners=len(assignments),
             tier=tier, response_due_at=state["assignment"]["response_due_at"])


def _handle_handoff_deal(ctx: DemoContext, module_id: str) -> None:
    """Package a stage handoff when all required deal artifacts are present."""
    state = ctx.state(module_id)
    lead = _validate_lead(state.get("lead", ctx.options.get("lead", DEFAULT_LEAD)))
    qualification = _require_artifact(state, "qualification", "qualification")
    assignment = _require_artifact(state, "assignment", "assignment")
    if qualification.get("lead_id") != lead["id"] or assignment.get("lead_id") != lead["id"]:
        raise SystemError("prior deal artifacts do not match the lead")
    stage = ctx.options.get("stage", DEFAULT_DEAL_STAGE)
    if stage not in SALES_STAGES:
        raise SystemError(f"payload.stage must be one of {', '.join(SALES_STAGES)}")
    if assignment.get("status") != "assigned":
        state["handoff"] = {"status": "blocked", "lead_id": lead["id"], "stage": stage,
                            "reason": "assignment_blocked", "handoff": {}}
        ctx.emit(module_id, "handoff_deal", "blocked", reason="assignment_blocked", stage=stage)
        return
    raw_artifacts = ctx.options.get("artifacts")
    if raw_artifacts is None:
        present = set(SALES_REQUIRED_ARTIFACTS[stage])
    elif isinstance(raw_artifacts, Mapping):
        present = {str(name) for name, value in raw_artifacts.items() if value}
    elif isinstance(raw_artifacts, (list, tuple, set, frozenset)):
        if not all(isinstance(name, str) for name in raw_artifacts):
            raise SystemError("artifact names must be strings")
        present = {name for name in raw_artifacts if name}
    else:
        raise SystemError("payload.artifacts must be a mapping or list of names")
    required = list(SALES_REQUIRED_ARTIFACTS[stage])
    missing = [name for name in required if name not in present]
    if missing:
        state["handoff"] = {
            "status": "blocked", "lead_id": lead["id"], "stage": stage,
            "reason": "missing_artifacts", "required_artifacts": required,
            "present_artifacts": sorted(present), "missing_artifacts": missing, "handoff": {},
        }
        ctx.emit(module_id, "handoff_deal", "blocked", reason="missing_artifacts",
                 stage=stage, missing=len(missing))
        return
    probability = SALES_STAGE_PROBABILITY[stage]
    recipient = SALES_STAGE_RECIPIENT[stage]
    ts = ctx.timestamp()
    summary = f"{lead['company']} ({qualification.get('tier')}) -> {stage} at {int(probability * 100)}%"
    record = _make_handoff(
        "account_executive", recipient, "handoff_deal",
        {"lead_id": lead["id"], "stage": stage, "probability": probability,
         "artifacts": required}, ts,
    )
    state["handoff"] = {
        "status": "handed_off", "lead_id": lead["id"], "stage": stage,
        "probability": probability, "recipient": recipient, "handed_off_at": ts,
        "summary": summary, "required_artifacts": required,
        "present_artifacts": sorted(present), "missing_artifacts": [], "handoff": record,
    }
    ctx.emit(module_id, "handoff_deal", "handed_off", stage=stage, recipient=recipient,
             probability=probability)


def _handle_pipeline_report(ctx: DemoContext, module_id: str) -> None:
    """Aggregate one qualified, assigned, and handed-off deal into a pipeline report."""
    state = ctx.state(module_id)
    lead = _validate_lead(state.get("lead", ctx.options.get("lead", DEFAULT_LEAD)))
    qualification = _require_artifact(state, "qualification", "qualification")
    assignment = _require_artifact(state, "assignment", "assignment")
    handoff = _require_artifact(state, "handoff", "handoff")
    for name, artifact in (("qualification", qualification), ("assignment", assignment),
                           ("handoff", handoff)):
        if artifact.get("lead_id") != lead["id"]:
            raise SystemError(f"{name} artifact does not match the lead")
    if assignment.get("status") not in ("assigned", "blocked"):
        raise SystemError("assignment artifact has invalid status")
    if handoff.get("status") not in ("handed_off", "blocked"):
        raise SystemError("handoff artifact has invalid status")
    now = ctx.now
    disposition = qualification.get("status", "disqualified")
    if disposition != "qualified":
        stage = "nurture" if disposition == "nurture" else "disqualified"
    elif handoff.get("status") == "handed_off":
        stage = str(handoff["stage"])
    elif assignment.get("status") == "assigned":
        stage = "assigned"
    else:
        stage = "qualified"
    probability = SALES_STAGE_PROBABILITY.get(stage, 0.0)
    budget = lead["budget"]
    weighted = round(budget * probability, 2)
    active = stage not in ("disqualified", "nurture", "closed_lost")
    owner = assignment.get("primary_owner", "unassigned") if assignment else "unassigned"
    overdue: list[str] = []
    if assignment.get("status") == "assigned" and assignment.get("response_due_at"):
        if _parse_iso(assignment["response_due_at"], "assignment.response_due_at") < now:
            overdue.append(lead["id"])
    by_stage = {name: 0 for name in SALES_STAGES}
    by_stage.update({"qualified": 0, "assigned": 0, "nurture": 0, "disqualified": 0})
    by_stage[stage] = 1
    metrics = {
        "total_deals": 1,
        "qualified_deals": 1 if disposition == "qualified" else 0,
        "assigned_deals": 1 if assignment.get("status") == "assigned" else 0,
        "handed_off_deals": 1 if handoff.get("status") == "handed_off" else 0,
        "by_stage": by_stage, "by_owner": {owner: 1},
        "pipeline_value": round(budget if active else 0.0, 2),
        "weighted_pipeline_value": round(weighted if active else 0.0, 2),
        "won_value": round(budget if stage == "closed_won" else 0.0, 2),
        "lost_value": round(budget if stage == "closed_lost" else 0.0, 2),
        "average_score": round(float(qualification.get("score", 0)), 2),
        "overdue_response_ids": sorted(overdue),
    }
    diagnostics = [{"code": "PIPELINE_REPORT_GENERATED", "severity": "info",
                    "message": "Report generated for 1 deal(s).", "field": "report"}]
    if overdue:
        diagnostics.append({"code": "PIPELINE_RESPONSES_OVERDUE", "severity": "warning",
                            "message": "1 deal response(s) past SLA.", "field": "assignments"})
    row = {"lead_id": lead["id"], "company": lead["company"], "stage": stage,
           "tier": qualification.get("tier"), "owner": owner, "budget": budget,
           "probability": probability, "weighted_value": weighted}
    report = {
        "report_id": f"PIPE-{now.strftime('%Y%m%dT%H%MZ')}",
        "generated_at": ctx.timestamp(), "lead": "sales_manager", "metrics": metrics,
        "deals": [row], "diagnostics": diagnostics,
    }
    state["report"] = {"status": "complete", "report": report, "diagnostics": diagnostics}
    ctx.emit(module_id, "pipeline_report", "complete", stage=stage,
             pipeline_value=metrics["pipeline_value"],
             weighted_value=metrics["weighted_pipeline_value"])


HANDLERS: dict[str, Handler] = {
    "plan": _handle_plan,
    "delegate": _handle_delegate,
    "compose": _handle_compose,
    "assign_roles": _handle_assign_roles,
    "coordinate_response": _handle_coordinate_response,
    "handoff_incident": _handle_handoff_incident,
    "incident_report": _handle_incident_report,
    "assign_reviewers": _handle_assign_reviewers,
    "collect_reviews": _handle_collect_reviews,
    "resolve_review": _handle_resolve_review,
    "review_report": _handle_review_report,
    "triage_queue": _handle_triage_queue,
    "escalate_case": _handle_escalate_case,
    "handoff_case": _handle_handoff_case,
    "support_report": _handle_support_report,
    "qualify_lead": _handle_qualify_lead,
    "assign_deal": _handle_assign_deal,
    "handoff_deal": _handle_handoff_deal,
    "pipeline_report": _handle_pipeline_report,
}


def _stage_status(module_id: str, state: Mapping[str, Any]) -> str:
    """Return the terminal domain status for a completed lifecycle stage."""
    if module_id == "example-team":
        return str(state["compose"]["status"])
    if module_id == "example-incident-team":
        return str(state["report"]["status"])
    if module_id == "example-review-team":
        return str(state["resolution"]["decision"])
    if module_id == "example-support-team":
        return str(state["report"]["status"])
    if module_id == "example-sales-team":
        return str(state["handoff"]["status"])
    raise SystemError(f"no terminal status rule for module {module_id!r}")


def _stage_outbound(module_id: str, ctx: DemoContext,
                    state: Mapping[str, Any]) -> dict[str, Any] | None:
    """Return the terminal handoff a stage sends to the next team's lead."""
    if module_id == "example-team":
        return dict(state["compose"]["handoff"])
    if module_id == "example-incident-team":
        return dict(state["handoff"]["handoff"])
    if module_id == "example-review-team":
        return dict(state["resolution"]["handoff"])
    if module_id == "example-support-team":
        handoffs = state.get("handoffs") or []
        if handoffs:
            record = dict(handoffs[-1]["handoff"])
            record["receiver"] = "sales_manager"
            return record
        report_metrics = state["report"]["report"]["metrics"]
        return _make_handoff(
            "support_lead", "sales_manager", "support_report",
            {"status": "complete", "case_count": report_metrics["total_cases"],
             "overdue_cases": report_metrics["overdue_cases"]}, ctx.timestamp(),
        )
    if module_id == "example-sales-team":
        handoff = state.get("handoff", {})
        if handoff.get("status") == "handed_off":
            return dict(handoff["handoff"])
        return None
    raise SystemError(f"no outbound handoff builder for module {module_id!r}")


def execute_lifecycle(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run all five team stages with embedded handlers and a deterministic clock."""
    opts = dict(options or {})
    start_raw = opts.get("start")
    start = _parse_iso(start_raw, "payload.start") if start_raw is not None else FIXED_EPOCH
    clock = _LifecycleClock(start)
    ctx = DemoContext(clock=clock, options=opts)
    module_by_id = {module.id: module for module in MODULES_SPEC}
    stages: list[dict[str, Any]] = []
    handoffs: list[dict[str, Any]] = []
    for stage_index, (module_id, capabilities) in enumerate(STAGE_PIPELINES):
        module = module_by_id[module_id]
        if stage_index > 0:
            clock.advance(1)
        inbound = handoffs[-1] if handoffs else None
        ctx.inbound_handoff = inbound
        state: dict[str, Any] = {}
        ctx.artifacts[module_id] = state
        for capability in capabilities:
            handler = HANDLERS[capability]
            try:
                handler(ctx, module_id)
            except SystemError as exc:
                raise SystemError(f"{module_id}.{capability}: {exc}") from exc
        outbound = _stage_outbound(module_id, ctx, state)
        if outbound is not None:
            if inbound is not None:
                payload = dict(outbound.get("payload", {}))
                payload["received"] = inbound.get("kind")
                outbound = {**outbound, "payload": payload}
            handoffs.append(outbound)
        stages.append({
            "index": stage_index + 1, "module": module.id, "name": module.name,
            "lead": module.team.lead, "status": _stage_status(module_id, state),
            "capabilities": list(capabilities), "started_at": ctx.timestamp(),
            "inbound_handoff": (None if inbound is None else
                                {"kind": inbound["kind"], "sender": inbound["sender"]}),
            "outbound_handoff": (None if outbound is None else
                                 {"kind": outbound["kind"], "receiver": outbound["receiver"]}),
            "artifacts": dict(state),
        })
    incident_report = ctx.artifacts["example-incident-team"]["report"]["report"]
    review_resolution = ctx.artifacts["example-review-team"]["resolution"]
    support_report = ctx.artifacts["example-support-team"]["report"]["report"]
    sales_report = ctx.artifacts["example-sales-team"]["report"]["report"]
    summary = {
        "stages": len(stages),
        "handlers": len(ctx.trace),
        "handoffs": len(handoffs),
        "stage_statuses": {stage["module"]: stage["status"] for stage in stages},
        "incident_severity": incident_report["severity"],
        "incident_within_sla": incident_report["metrics"]["within_sla"],
        "review_decision": review_resolution["decision"],
        "support_cases": support_report["metrics"]["total_cases"],
        "pipeline_weighted_value": sales_report["metrics"]["weighted_pipeline_value"],
    }
    return {"status": "ok", "stages": stages, "handoffs": handoffs,
            "trace": list(ctx.trace), "summary": summary}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}; expected one of {', '.join(VALID_MODES)}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status,
        "mode": mode,
        "modules": list(report.modules),
        "order": list(report.order),
        "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors,
        "warnings": warnings,
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    base_diagnostics = [item.to_dict() for item in report.diagnostics]
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result["status"] = "error"
        result["reason"] = "invalid payload"
        result["errors"] = errors + ["INVALID_PAYLOAD: payload must be an object"]
        result["diagnostics"] = base_diagnostics + [
            Diagnostic("error", "INVALID_PAYLOAD", "payload must be an object").to_dict()]
        return result
    options = dict(payload or {})
    unknown = sorted(set(options) - set(DEMO_OPTIONS))
    if unknown:
        message = f"unknown payload keys: {', '.join(unknown)}"
        result["status"] = "error"
        result["reason"] = "unknown payload keys"
        result["errors"] = errors + [f"INVALID_PAYLOAD: {message}"]
        result["diagnostics"] = base_diagnostics + [
            Diagnostic("error", "INVALID_PAYLOAD", message).to_dict()]
        return result
    try:
        outcome = execute_lifecycle(options)
    except SystemError as exc:
        message = str(exc)
        result["status"] = "error"
        result["reason"] = "demo execution failed"
        result["errors"] = errors + [f"DEMO_ERROR: {message}"]
        result["diagnostics"] = base_diagnostics + [
            Diagnostic("error", "DEMO_ERROR", message).to_dict()]
        return result
    result["status"] = "ok"
    result["result"] = {"stages": outcome["stages"], "handoffs": outcome["handoffs"],
                        "summary": outcome["summary"]}
    result["trace"] = outcome["trace"]
    result["diagnostics"] = base_diagnostics + [Diagnostic(
        "info", "LIFECYCLE_COMPLETE",
        f"Completed {outcome['summary']['handlers']} handlers across "
        f"{outcome['summary']['stages']} teams.").to_dict()]
    return result
```

## Tests

### Input

```yaml
mode: demo
question: "Authentication outage: sessions and key rotation?"
```

### Expected

```yaml
status: ok
module_count: 5
stage_count: 5
handoff_count: 5
```

```python
def _make_spec(**overrides):
    fields = {
        "id": "example-custom",
        "name": "Custom Team",
        "contract": "Custom team contract",
        "capabilities": ("custom_action",),
        "inputs": ("input",),
        "outputs": ("output",),
        "team": TeamShape(lead="lead", roles=(RoleSpec("lead", "caller", "Leads the team", True),),
                          handoff_kinds=("brief",)),
        "guarantees": ("Deterministic output.",),
        "requires": (),
        "version": "2.0.0",
    }
    fields.update(overrides)
    return ModuleSpec(**fields)


def test_registry_composition_matches_declared_chain():
    assert MODULES == (
        "example-team", "example-incident-team", "example-review-team",
        "example-support-team", "example-sales-team",
    )
    assert EDGES == (
        ("example-team", "example-incident-team"),
        ("example-incident-team", "example-review-team"),
        ("example-review-team", "example-support-team"),
        ("example-support-team", "example-sales-team"),
    )
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == MODULES
    assert report.diagnostics == ()
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert "plan" in report.capabilities and "pipeline_report" in report.capabilities
    assert sorted(MODULE_CAPABILITIES) == sorted(set(MODULE_CAPABILITIES))
    assert report.dependencies["example-sales-team"] == ("example-support-team",)
    assert report.dependencies["example-team"] == ()


def test_team_shapes_have_single_lead_and_valid_reporting():
    expected_leads = {
        "example-team": "planner", "example-incident-team": "incident_commander",
        "example-review-team": "review_lead", "example-support-team": "support_lead",
        "example-sales-team": "sales_manager",
    }
    for module in MODULES_SPEC:
        team = module.team
        assert team.lead == expected_leads[module.id]
        leads = [role for role in team.roles if role.lead]
        assert len(leads) == 1 and leads[0].name == team.lead
        assert leads[0].reports_to not in {role.name for role in team.roles}
        for role in team.roles:
            assert role.responsibility.strip()
            if not role.lead:
                assert role.reports_to == team.lead
        assert team.handoff_kinds and len(set(team.handoff_kinds)) == len(team.handoff_kinds)
        assert module.guarantees and module.inputs and module.outputs
        assert module.to_dict()["team"]["lead"] == team.lead


def test_registry_validation_reports_structural_errors():
    assert "EMPTY_MODULE_ID" in {d.code for d in validate_registry((_make_spec(id=""),))}
    codes = {d.code for d in validate_registry((_make_spec(name=""),))}
    assert "EMPTY_MODULE_NAME" in codes
    codes = {d.code for d in validate_registry((_make_spec(contract=" "),))}
    assert "EMPTY_CONTRACT" in codes
    codes = {d.code for d in validate_registry((_make_spec(version="2.0"),))}
    assert "INVALID_VERSION" in codes
    codes = {d.code for d in validate_registry((_make_spec(capabilities=()),))}
    assert "EMPTY_CAPABILITIES" in codes
    codes = {d.code for d in validate_registry((_make_spec(capabilities=("a", "a")),))}
    assert "DUPLICATE_LOCAL_CAPABILITY" in codes
    codes = {d.code for d in validate_registry((_make_spec(capabilities=("",)),))}
    assert "EMPTY_CAPABILITY" in codes
    codes = {d.code for d in validate_registry((_make_spec(inputs=(), outputs=("", "")),))}
    assert {"EMPTY_INPUTS", "EMPTY_OUTPUT_NAME"} <= codes
    duplicate = MODULES_SPEC + (MODULES_SPEC[0],)
    assert "DUPLICATE_MODULE_ID" in {d.code for d in validate_registry(duplicate)}
    conflict = (_make_spec(id="one", capabilities=("shared", "a")),
                _make_spec(id="two", capabilities=("shared", "b")))
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}


def test_registry_validation_reports_team_and_requirement_errors():
    lead = RoleSpec("lead", "caller", "Leads the team", True)
    codes = {d.code for d in validate_registry((_make_spec(team=TeamShape("lead", (), ("brief",))),))}
    assert "EMPTY_TEAM_ROLES" in codes
    no_lead = TeamShape("lead", (RoleSpec("worker", "lead", "Works"),), ("brief",))
    assert "MISSING_LEAD_ROLE" in {d.code for d in validate_registry((_make_spec(team=no_lead),))}
    two_leads = TeamShape("lead", (lead, RoleSpec("other", "caller", "Also leads", True)), ("brief",))
    assert "MULTIPLE_LEAD_ROLES" in {d.code for d in validate_registry((_make_spec(team=two_leads),))}
    mismatch = TeamShape("captain", (lead,), ("brief",))
    assert "LEAD_MISMATCH" in {d.code for d in validate_registry((_make_spec(team=mismatch),))}
    bad_line = TeamShape("lead", (lead, RoleSpec("worker", "customer", "Works")), ("brief",))
    assert "INVALID_REPORTING_LINE" in {d.code for d in validate_registry((_make_spec(team=bad_line),))}
    lead_cycle = TeamShape("lead", (RoleSpec("lead", "worker", "Leads", True),
                                    RoleSpec("worker", "lead", "Works")), ("brief",))
    assert "LEAD_REPORTING_CYCLE" in {d.code for d in validate_registry((_make_spec(team=lead_cycle),))}
    dup_role = TeamShape("lead", (lead, RoleSpec("lead", "caller", "Repeats", False)), ("brief",))
    assert "DUPLICATE_ROLE" in {d.code for d in validate_registry((_make_spec(team=dup_role),))}
    codes = {d.code for d in validate_registry((_make_spec(team=TeamShape("lead", (lead,), ())),))}
    assert "EMPTY_HANDOFF_KINDS" in codes
    codes = {d.code for d in validate_registry((_make_spec(team=TeamShape("lead", (lead,), ("a", "a"))),))}
    assert "DUPLICATE_HANDOFF_KIND" in codes
    codes = {d.code for d in validate_registry((_make_spec(team=TeamShape("lead", (lead,), ("",))),))}
    assert "EMPTY_HANDOFF_KIND" in codes
    codes = {d.code for d in validate_registry((_make_spec(guarantees=()),))}
    assert "EMPTY_GUARANTEES" in codes
    codes = {d.code for d in validate_registry((_make_spec(guarantees=("",)),))}
    assert "EMPTY_GUARANTEE" in codes
    codes = {d.code for d in validate_registry((_make_spec(requires=("example-custom",)),))}
    assert "SELF_REQUIREMENT" in codes
    codes = {d.code for d in validate_registry((_make_spec(requires=("missing", "missing")),))}
    assert {"UNKNOWN_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= codes


def test_graph_validation_edges_cycles_and_order():
    known = ("a", "b", "c")
    assert validate_edges((("a", "b"),), known) == []
    codes = {d.code for d in validate_edges(
        (("missing", "a"), ("a", "missing"), ("a", "a"), ("a", "b"), ("a", "b")), known)}
    assert {"DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET", "SELF_EDGE", "DUPLICATE_EDGE"} <= codes
    a = _make_spec(id="a", capabilities=("a1",), requires=("b",))
    b = _make_spec(id="b", capabilities=("b1",), requires=("a",))
    order, diagnostics = topological_order((a, b), ())
    assert order == ()
    codes = [d.code for d in diagnostics]
    assert "MODULE_CYCLE" in codes and "UNORDERED_MODULE" in codes
    report = validate_composition((a, b), (), pipelines=(("a", ("a1",)), ("b", ("b1",))))
    assert not report.ok
    assert sum(1 for d in report.diagnostics if d.code == "MODULE_CYCLE") == 1
    independent = (_make_spec(id="z", capabilities=("z1",)),
                   _make_spec(id="m", capabilities=("m1",)),
                   _make_spec(id="a", capabilities=("a1",)))
    assert topological_order(independent, ())[0] == ("a", "m", "z")
    assert topological_order(independent, (("z", "a"),))[0] == ("m", "z", "a")


def test_handler_and_stage_validation():
    assert validate_handlers() == []
    assert validate_stages() == []
    missing = {name: handler for name, handler in HANDLERS.items() if name != "compose"}
    assert "MISSING_HANDLER" in {d.code for d in validate_handlers(MODULES_SPEC, missing)}
    orphan = dict(HANDLERS)
    orphan["extra_capability"] = _handle_plan
    assert "ORPHAN_HANDLER" in {d.code for d in validate_handlers(MODULES_SPEC, orphan)}
    bad_pipeline = (("example-team", ("plan", "delegate")),
                    ("example-incident-team", STAGE_PIPELINES[1][1]),
                    ("example-review-team", STAGE_PIPELINES[2][1]),
                    ("example-support-team", STAGE_PIPELINES[3][1]),
                    ("example-sales-team", STAGE_PIPELINES[4][1]))
    codes = {d.code for d in validate_stages(MODULES_SPEC, bad_pipeline)}
    assert "STAGE_CAPABILITY_MISMATCH" in codes
    codes = {d.code for d in validate_stages(MODULES_SPEC, bad_pipeline[:4])}
    assert "STAGE_MISSING_MODULE" in codes
    dup = STAGE_PIPELINES + (("example-team", ("plan", "delegate", "compose")),)
    assert "STAGE_DUPLICATE_MODULE" in {d.code for d in validate_stages(MODULES_SPEC, dup)}
    unknown = STAGE_PIPELINES + (("example-missing", ("plan",)),)
    assert "STAGE_UNKNOWN_MODULE" in {d.code for d in validate_stages(MODULES_SPEC, unknown)}


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["mode"] == "validate"
    assert validated["modules"] == list(MODULES)
    assert validated["order"] == list(MODULES)
    assert validated["diagnostics"] == [] and validated["errors"] == []
    assert validated["warnings"] == []
    inv = run_system("inventory")["inventory"]
    assert inv["count"] == 5 and inv["order"] == list(MODULES)
    assert inv["system"] == {"id": "examples-team", "capabilities": list(SYSTEM_CAPABILITIES)}
    assert inv["team_summary"]["teams"] == 5
    assert inv["team_summary"]["roles"] == 3 + 4 + 4 + 4 + 4
    assert inv["team_summary"]["leads"] == [m.team.lead for m in MODULES_SPEC]
    for capability, owners in inv["capabilities"].items():
        assert len(owners) == 1, capability
    assert inv["capabilities"]["plan"] == ["example-team"]
    assert inv["capabilities"]["compose"] == ["example-team"]
    assert inv["modules"][0]["guarantees"] == list(MODULES_SPEC[0].guarantees)
    assert run_system("inventory")["inventory"] == inv


def test_demo_lifecycle_end_to_end():
    result = run_system("demo")
    assert result["status"] == "ok" and result["mode"] == "demo"
    assert result["errors"] == [] and result["warnings"] == []
    assert result["diagnostics"][-1]["code"] == "LIFECYCLE_COMPLETE"
    outcome = result["result"]
    stages = outcome["stages"]
    assert [stage["module"] for stage in stages] == list(MODULES)
    assert [stage["status"] for stage in stages] == [
        "answered", "complete", "approved", "complete", "handed_off",
    ]
    assert len(result["trace"]) == 19
    expected_caps = [cap for _, caps in STAGE_PIPELINES for cap in caps]
    assert [step["capability"] for step in result["trace"]] == expected_caps
    assert [step["step"] for step in result["trace"]] == list(range(1, 20))
    handoffs = outcome["handoffs"]
    assert len(handoffs) == 5
    assert [h["kind"] for h in handoffs] == [
        "answer", "incident_handoff", "resolve_review", "handoff_case", "handoff_deal",
    ]
    assert [h["receiver"] for h in handoffs] == [
        "incident_commander", "review_lead", "support_lead", "sales_manager", "deal_desk",
    ]
    assert handoffs[0]["sender"] == "writer"
    assert handoffs[1]["payload"]["received"] == "answer"
    assert handoffs[2]["payload"]["received"] == "incident_handoff"
    assert handoffs[3]["payload"]["received"] == "resolve_review"
    assert handoffs[4]["payload"]["received"] == "handoff_case"
    summary = outcome["summary"]
    assert summary["stages"] == 5 and summary["handlers"] == 19 and summary["handoffs"] == 5
    assert summary["incident_severity"] == "sev2" and summary["incident_within_sla"] is True
    assert summary["review_decision"] == "approved"
    assert summary["support_cases"] == 3
    assert summary["pipeline_weighted_value"] == 38250.0
    research = stages[0]["artifacts"]
    assert len(research["findings"]) == 4 and research["gaps"] == []
    assert "Answering:" in research["compose"]["answer"]
    assert "corpus/alpha:authentication" in research["compose"]["citations"]
    incident = stages[1]["artifacts"]
    assert incident["report"]["report"]["metrics"] == {
        "elapsed_minutes": 16, "sla_minutes": 60, "within_sla": True,
        "overdue_checkpoints": 0, "role_count": 3, "checkpoint_count": 4, "action_count": 7,
    }
    assert incident["report"]["report"]["recipient"] == "review_lead"
    review = stages[2]["artifacts"]
    assert review["assignment"]["risk"]["score"] == 75
    assert review["assignment"]["risk"]["level"] == "critical"
    assert review["resolution"]["decision"] == "approved"
    assert review["report"]["report"]["metrics"]["checks_passed"] == 3
    support = stages[3]["artifacts"]
    assert support["queue"]["summary"] == {
        "total": 3, "by_priority": {"P1": 1, "P2": 0, "P3": 2, "P4": 0},
        "by_queue": {"tier1": 2, "tier2": 0, "escalation": 1}, "overdue": 1,
    }
    assert support["escalations"][0]["to_queue"] == "tier2"
    assert support["escalations"][0]["priority"] == "P2"
    assert support["handoffs"][0]["redacted"] is True
    assert support["report"]["report"]["metrics"]["pending_handoff"] == 2
    sales = stages[4]["artifacts"]
    assert sales["qualification"]["score"] == 87
    assert sales["qualification"]["tier"] == "A"
    assert sales["assignment"]["status"] == "assigned"
    assert len(sales["assignment"]["assignments"]) == 3
    assert sales["handoff"]["status"] == "handed_off"
    assert sales["handoff"]["recipient"] == "deal_desk"
    metrics = sales["report"]["report"]["metrics"]
    assert metrics["pipeline_value"] == 85000.0
    assert metrics["weighted_pipeline_value"] == 38250.0
    assert metrics["by_stage"]["proposal"] == 1
    assert result == run_system("demo")


def test_demo_evidence_gaps_and_review_decision_branches():
    gaps = run_system("demo", {
        "question": "Authentication outage: mystery topic",
        "corpus": {"authentication": DEFAULT_CORPUS["authentication"]},
    })
    assert gaps["status"] == "ok"
    research = gaps["result"]["stages"][0]
    assert research["status"] == "insufficient_evidence"
    assert research["artifacts"]["compose"]["answer"] == ""
    assert research["artifacts"]["compose"]["gaps"] == ["sq2", "sq3", "sq4"]
    changes = run_system("demo", {"reviews": [
        {"reviewer": "maintainer.oncall", "verdict": "request_changes", "blocking_issues": 0},
        {"reviewer": "security.oncall", "verdict": "approve", "blocking_issues": 0},
        {"reviewer": "test.oncall", "verdict": "comment", "blocking_issues": 0},
    ]})
    assert changes["result"]["summary"]["review_decision"] == "changes_requested"
    overridden = run_system("demo", {
        "reviews": [
            {"reviewer": "maintainer.oncall", "verdict": "request_changes", "blocking_issues": 0},
            {"reviewer": "security.oncall", "verdict": "approve", "blocking_issues": 0},
            {"reviewer": "test.oncall", "verdict": "comment", "blocking_issues": 0},
        ],
        "override": {"by": "review_lead", "rationale": "Follow-up tracked in CHG-2078."},
    })
    resolution = overridden["result"]["stages"][2]["artifacts"]["resolution"]
    assert resolution["decision"] == "approved" and resolution["override_applied"] is True
    incomplete = run_system("demo", {"reviews": [
        {"reviewer": "maintainer.oncall", "verdict": "approve", "blocking_issues": 0},
    ]})
    assert incomplete["result"]["stages"][2]["status"] == "blocked"
    blocked = run_system("demo", {"checks": {
        "ci_tests": "failed", "security_scan": "passed", "coverage_check": True,
    }})
    assert blocked["result"]["stages"][2]["status"] == "blocked"
    assert blocked["result"]["stages"][2]["artifacts"]["resolution"]["failed_checks"] == ["ci_tests"]
    blocking = run_system("demo", {
        "reviews": [
            {"reviewer": "maintainer.oncall", "verdict": "request_changes", "blocking_issues": 2},
            {"reviewer": "security.oncall", "verdict": "approve", "blocking_issues": 0},
            {"reviewer": "test.oncall", "verdict": "comment", "blocking_issues": 0},
        ],
        "override": {"by": "review_lead", "rationale": "Attempting override with blockers."},
    })
    assert blocking["result"]["stages"][2]["status"] == "changes_requested"


def test_demo_support_and_sales_branches():
    no_escalation = run_system("demo", {"escalation_requests": []})
    support = no_escalation["result"]["stages"][3]["artifacts"]
    assert support["report"]["report"]["metrics"]["pending_handoff"] == 3
    assert no_escalation["result"]["handoffs"][3]["kind"] == "support_report"
    assert no_escalation["result"]["handoffs"][4]["payload"]["received"] == "support_report"
    unqualified = run_system("demo", {"lead": {
        "id": "LEAD-5000", "company": "Solo Bakery", "need": "help",
        "source": "other", "employees": 5, "budget": 1000, "timeline_days": 365,
        "authority": False, "champion": False, "requested_discount_pct": 0,
    }})
    assert unqualified["status"] == "ok"
    sales = unqualified["result"]["stages"][4]
    assert sales["status"] == "blocked"
    assert sales["artifacts"]["qualification"]["disposition"] == "disqualified"
    assert sales["artifacts"]["assignment"]["status"] == "blocked"
    assert sales["artifacts"]["report"]["report"]["metrics"]["by_stage"]["disqualified"] == 1
    assert sales["outbound_handoff"] is None
    assert len(unqualified["result"]["handoffs"]) == 4
    missing_artifacts = run_system("demo", {"stage": "negotiation", "artifacts": []})
    assert missing_artifacts["status"] == "ok"
    deal = missing_artifacts["result"]["stages"][4]
    assert deal["status"] == "blocked"
    assert deal["artifacts"]["handoff"]["reason"] == "missing_artifacts"
    assert deal["artifacts"]["handoff"]["missing_artifacts"] == [
        "qualification", "proposal_doc", "pricing_approval",
    ]
    assert deal["artifacts"]["report"]["report"]["metrics"]["by_stage"]["assigned"] == 1
    default_negotiation = run_system("demo", {"stage": "negotiation"})
    assert default_negotiation["result"]["stages"][4]["status"] == "handed_off"
    assert default_negotiation["result"]["handoffs"][4]["receiver"] == "sales_manager"
    explicit = run_system("demo", {
        "stage": "negotiation",
        "artifacts": ["qualification", "proposal_doc", "pricing_approval", "extra_note"],
    })
    deal = explicit["result"]["stages"][4]
    assert deal["status"] == "handed_off"
    assert deal["artifacts"]["handoff"]["recipient"] == "sales_manager"
    assert deal["artifacts"]["report"]["report"]["metrics"]["by_stage"]["negotiation"] == 1
    partial = run_system("demo", {"stage": "negotiation", "artifacts": ["qualification"]})
    assert partial["result"]["stages"][4]["artifacts"]["handoff"]["missing_artifacts"] == [
        "proposal_doc", "pricing_approval",
    ]
    sev1 = run_system("demo", {"incident": {
        "id": "INC-2000", "title": "Total authentication outage", "service": "auth-api",
        "summary": "All tenants cannot authenticate.", "severity": "sev1",
        "category": "security", "signals": ["breach", "data_loss"],
        "detected_at": "2026-01-01T08:59:00Z",
    }})
    roles = sev1["result"]["stages"][1]["artifacts"]["roles"]
    assert len(roles["assignments"]) == 4
    assert roles["reporting_lines"] == [
        "incident_commander -> engineering_leadership",
        "triage_engineer -> incident_commander",
        "communications_lead -> incident_commander",
        "scribe -> incident_commander",
    ]


def test_demo_payload_and_mode_errors():
    try:
        run_system("deploy")
    except ValueError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", None)["status"] == "ok"
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    assert bad_payload["reason"] == "invalid payload"
    assert bad_payload["errors"][0].startswith("INVALID_PAYLOAD:")
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and bad_keys["reason"] == "unknown payload keys"
    assert "nope" in bad_keys["errors"][0]
    bad_question = run_system("demo", {"question": 5})
    assert bad_question["status"] == "error"
    assert bad_question["reason"] == "demo execution failed"
    assert "example-team.plan" in bad_question["errors"][0]
    bad_start = run_system("demo", {"start": "not-a-date"})
    assert bad_start["status"] == "error"
    assert "payload.start" in bad_start["errors"][0]
    bad_severity = run_system("demo", {"incident": {"id": "I", "title": "T", "service": "S",
                                                    "summary": "X", "severity": "sev9"}})
    assert bad_severity["status"] == "error"
    assert "example-incident-team.assign_roles" in bad_severity["errors"][0]
    no_tier = run_system("demo", {"escalation_requests": [
        {"case_id": "CASE-3001", "reason": "Already highest tier."},
    ]})
    assert no_tier["status"] == "error"
    assert "highest tier" in no_tier["errors"][0]
    unknown_case = run_system("demo", {"escalation_requests": [
        {"case_id": "CASE-9999", "reason": "Missing."},
    ]})
    assert unknown_case["status"] == "error"
    assert "unknown case_id" in unknown_case["errors"][0]
    bad_stage = run_system("demo", {"stage": "onboarding"})
    assert bad_stage["status"] == "error"
    assert "payload.stage" in bad_stage["errors"][0]
    bad_review = run_system("demo", {"reviews": [
        {"reviewer": "stranger", "verdict": "approve", "blocking_issues": 0},
    ]})
    assert bad_review["status"] == "error" and "not assigned" in bad_review["errors"][0]
    bad_check = run_system("demo", {"checks": {"ci_tests": "maybe"}})
    assert bad_check["status"] == "error"
    late = run_system("demo", {"start": "2026-01-01T12:00:00Z"})
    assert late["status"] == "ok"
    assert late["result"]["summary"]["incident_within_sla"] is False
    assert late["result"]["stages"][0]["started_at"] == "2026-01-01T12:00:00Z"
    assert late["result"]["stages"][1]["started_at"] == "2026-01-01T12:01:00Z"
```

## Examples

```python
result = run_system("demo")
print(result["status"], result["result"]["summary"]["handlers"], len(result["trace"]))
print(result["result"]["summary"]["stage_statuses"])
answer = result["result"]["stages"][0]["artifacts"]["compose"]["answer"]
print(answer.splitlines()[0])
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
print(inventory_report["team_summary"])
validation = run_system("validate")
print(validation["status"], validation["diagnostics"])
gap_demo = run_system("demo", {"question": "Authentication outage: unknown topic"})
print(gap_demo["result"]["stages"][0]["status"])
```

## Conformance

- The system composes exactly five team modules and declares all five dependencies in frontmatter.
- Registry ids, capability ownership, team leads, reporting lines, handoff kinds, and guarantees
  match the five module twins under `modules/`.
- Duplicate ids, duplicate local capabilities, capability ownership conflicts, empty fields, unknown
  or self requirements, dangling edges, self edges, duplicate edges, handler gaps, stage
  mismatches, and cycles are diagnosed with stable codes.
- Topological order is deterministic with lexicographic tie-breaking and matches the declared chain.
- `validate` and `inventory` modes are pure reporting; `demo` advances an injected clock one minute
  per stage and records 19 handler trace entries and five inter-team handoffs.
- Identical inputs always produce identical results; no clock, network, environment, or filesystem
  side effects exist.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_MODULE_ID` | Remove or rename the duplicate module |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per module |
| Duplicate local capability | `DUPLICATE_LOCAL_CAPABILITY` | List each capability once per module |
| Empty team lead, roles, or handoff kinds | `EMPTY_TEAM_LEAD` / `EMPTY_TEAM_ROLES` / `EMPTY_HANDOFF_KINDS` | Complete the team shape descriptor |
| Missing, multiple, or mismatched lead role | `MISSING_LEAD_ROLE` / `MULTIPLE_LEAD_ROLES` / `LEAD_MISMATCH` | Mark exactly one role as lead and match the team lead |
| Member reports to non-lead or lead reports inward | `INVALID_REPORTING_LINE` / `LEAD_REPORTING_CYCLE` | Report members to the lead and the lead outside the team |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Reference a declared module or remove the requirement |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_SOURCE` / `DANGLING_EDGE_TARGET` / `SELF_EDGE` / `DUPLICATE_EDGE` | Point each edge at declared modules exactly once |
| Dependency or edge cycle | `MODULE_CYCLE` / `UNORDERED_MODULE` | Remove the back edge that closes the cycle |
| Missing or orphan handler | `MISSING_HANDLER` / `ORPHAN_HANDLER` | Implement or remove the capability handler |
| Stage mismatch or coverage gap | `STAGE_CAPABILITY_MISMATCH` / `STAGE_MISSING_MODULE` / `STAGE_DUPLICATE_MODULE` | Run each module once with exactly its capabilities |
| Invalid mode | `SystemError` | Use `validate`, `inventory`, or `demo` |
| Invalid payload or unknown keys | `INVALID_PAYLOAD` | Pass an object using documented demo keys |
| Handler contract violation | `DEMO_ERROR` | Inspect the prefixed stage, capability, and message in `errors` |

## Quick Reference

- `MODULES_SPEC`: five module descriptors with contracts, team shapes, guarantees, and requirements.
- `MODULES`: module ids in registry order; `CAPABILITIES`: sorted module plus system capabilities.
- `EDGES`: directed composition chain; `STAGE_PIPELINES`: ordered handlers per lifecycle stage.
- `HANDLERS`: embedded handler for each of the 19 module capabilities.
- `validate_registry()`, `validate_edges()`, `validate_handlers()`, `validate_stages()`: focused checks.
- `topological_order()`: deterministic order and cycle diagnostics.
- `validate_composition()`: full composition report with structured diagnostics.
- `inventory()`: modules, team shapes, guarantees, and capability ownership.
- `execute_lifecycle(options)`: deterministic five-stage lifecycle with trace and handoffs.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Research Team](./modules/team.mam)
- [Incident Response Team](./modules/incident-team.mam)
- [Code Review Team](./modules/review-team.mam)
- [Support Escalation Team](./modules/support-team.mam)
- [Sales Deal Team](./modules/sales-team.mam)

## References

- [team README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
