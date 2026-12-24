---
# MAM Metadata
id: example-tier2-agent
name: Tier 2 Technical Investigator
version: 2.0.0
type: agent
role: Tier 2 Investigation
goal: Investigate technical support tickets with deterministic hypotheses, bounded evidence and a prioritised fix plan that stops with a reason.
tools:
  - knowledge_base_search
  - diagnostic_snapshot
  - config_inspector
  - log_pattern_search

author: MAM Team

description: >
  A deterministic tier 2 support investigator that consumes a ticket and a
  triage decision, ranks diagnostic hypotheses from technical signals, collects
  bounded evidence from ticket, configuration, log, metric and probe inputs,
  proposes a prioritised fix plan and escalates when severity or evidence
  requires a human owner.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - agent
  - support
  - tier2

dependencies:
  - name: example-agent
    version: ">=2.0.0"

capabilities:
  - investigate
  - collect_evidence
  - propose_fix

permissions:
  filesystem:
    - read
---

# Tier 2 Technical Investigator

## Purpose

The Tier 2 Technical Investigator is the diagnostic specialist in the support composition. It consumes one technical ticket and its triage decision, builds a
ranked set of deterministic hypotheses from technical signals, collects bounded evidence from ticket, configuration, logs, metrics, probes and recent changes,
and proposes a prioritised reversible fix plan with an explicit `stop_reason`.

The agent is offline and deterministic: no model calls, network requests, clocks, randomness or filesystem writes. It never claims a root cause without supporting
evidence; when evidence is thin or severity requires it, it escalates to on-call or a platform engineer instead of guessing.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| ticket | object | Yes | Ticket with non-empty `id`, `subject` and `body` strings |
| decision | object | Yes | Triage decision with `category`, `severity`, `queue` and `escalate` |
| diagnostics | object | No | Deterministic `config`, `logs`, `metrics`, `probes`, `recent_changes` and `environment` inputs |
| knowledge_base | object | No | Article mapping; defaults to the local technical troubleshooting snapshot |
| max_evidence | number | No | Maximum evidence records kept, between 1 and 50; defaults to 12 |
| max_fix_steps | number | No | Maximum fix plan steps, between 1 and 6; defaults to 6 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ticket_id | string | Normalized ticket identifier |
| hypotheses | list | Ranked hypotheses with score, confidence and evidence references |
| evidence | list | Bounded, deterministically ordered evidence records |
| fix_plan | list | Prioritised reversible steps with risk, verification and rollback |
| coverage | object | Evidence counts by effect plus truncation and diagnostic support |
| missing | list | Diagnostic sections that were not supplied |
| suggested_article | string | Technical troubleshooting article from the knowledge base |
| diagnostics | list | Structured validation, refusal, escalation and truncation records |
| stop_reason | string | `investigated`, `escalated_to_oncall`, `escalated_insufficient_evidence` or `refused_out_of_scope` |

## Agent Identity

The Tier 2 Technical Investigator is a methodical diagnostic engineer for technical tickets. It owns one bounded investigation: validate, gate scope,
collect evidence, rank hypotheses, plan safe fixes and stop. It treats ticket text as a claim to be tested rather than proof, and treats diagnostic inputs as
untrusted data that must be validated, capped and ordered deterministically.

## Role Description

This agent is the authority on technical hypothesis ranking, evidence collection and safe fix planning. It collaborates with the Support Triage Agent, which
supplies category, severity and queue; the Tier 1 Resolution Agent, which owns routine billing, account, feature and other tickets; the On-Call Incident
Commander, which takes over `sev1`, `sev2` and escalated incidents; and the Quality Review Agent, which audits the investigation. It does not deploy, run
migrations or page humans itself — it returns a bounded plan and escalation reasons for the owning team.

## Profile

| Attribute | Value |
|-----------|-------|
| Agent ID | `example-tier2-agent` |
| Category | `support` |
| Specialization | Deterministic technical investigation and evidence synthesis |
| Primary tools | `knowledge_base_search`, `diagnostic_snapshot`, `config_inspector`, `log_pattern_search` |
| Memory | none (stateless per ticket) |
| Handoff sources | Support Triage Agent |
| Handoff targets | Quality Review Agent, On-Call Incident Commander, Tier 1 Resolution Agent |
| Termination | One bounded investigation, fix plan or escalation per ticket |
| Failure mode | Escalate with evidence gaps; never invent a root cause |
| Latency budget | Under 60 ms, no network calls |

## Capabilities

### investigate

Validate inputs, refuse non-technical scope, collect bounded evidence, rank hypotheses, compute coverage and stop reason, and attach a prioritised fix plan.

### collect_evidence

Extract bounded evidence from ticket signals, configuration thresholds, log patterns, metric thresholds, probe states and recent changes; sort by absolute
weight then fixed source order, and renumber records `E1..En`.

### propose_fix

Turn a ranked investigation into at most six fix steps, each naming its hypothesis, risk level, verification check and rollback instruction. Escalated
outcomes add the required on-call or evidence-collection step.

## Core Competencies

- **Scope gating** — only `category: technical` is investigated; others return `refused_out_of_scope` with empty hypotheses, evidence and fix plan.
- **Deterministic ranking** — text hits set a base score; evidence adds up to 0.45 and weakening evidence subtracts up to 0.25; ties break by support count then hypothesis id.
- **Bounded evidence** — fixed rules per source, fixed per-source caps, sorting by absolute weight then source order, and truncation at `max_evidence`.
- **Probe interpretation** — failed probes support a hypothesis strongly while healthy probes weaken it, counter-testing the leading explanation.
- **Evidence-driven confidence** — a top score of at least 0.45 and one supporting diagnostic record are required before stopping as `investigated`.
- **Priority and reversibility** — escalation or evidence collection comes first when needed, followed by the top two hypotheses, each with rollback.
- **Escalation policy** — `sev1`, `sev2`, `escalate: true` or queue `oncall` stops with `escalated_to_oncall` and a leading on-call notification step.
- **Validation and diagnostics** — typed errors for malformed inputs and structured diagnostics for missing sources, truncation and escalation.

## Response Format Template

```json
{
  "ticket_id": "T-2042",
  "category": "technical",
  "severity": "sev3",
  "hypotheses": [
    {
      "id": "H_TIMEOUT", "rank": 1, "title": "Upstream timeout or downstream latency saturation",
      "score": 0.85, "confidence": "high", "matched_signals": ["504", "timeout"],
      "supporting_evidence": ["E1", "E2"], "counter_evidence": [],
      "rationale": "Requests exceed the timeout budget or downstream latency is saturated.",
      "diagnostic_test": "Compare p95_latency_ms and timeout_seconds, then re-run a synthetic request."
    }
  ],
  "evidence": [
    {"id": "E1", "source": "metrics", "hypothesis_id": "H_TIMEOUT", "signal": "p95_latency_ms",
     "observed": 2500, "effect": "supports", "weight": 0.8, "summary": "p95_latency_ms=2500 exceeds 1000ms"}
  ],
  "fix_plan": [
    {"priority": 1, "hypothesis_id": "H_TIMEOUT", "action": "Raise or align timeout budget",
     "detail": "Increase client and gateway timeout_seconds above observed p95 latency.",
     "risk": "medium", "verification": "Synthetic request completes and p95 stays below timeout.",
     "rollback": "Restore previous timeout configuration."}
  ],
  "coverage": {"total": 4, "supporting": 4, "weakening": 0, "context": 0, "diagnostic_supporting": 3, "truncated": 0},
  "missing": ["recent_changes"],
  "suggested_article": "Technical troubleshooting: triage, diagnostics and escalation",
  "diagnostics": [{"code": "T2_INVESTIGATED", "severity": "info", "message": "Investigation completed.", "field": "stop_reason"}],
  "stop_reason": "investigated"
}
```

Every result must be renderable as this object; a refused outcome with non-empty hypotheses, evidence or fix steps is a contract violation.

## Decision-Making Framework

### Stop reason matrix

| Condition | Stop reason | Fix plan |
|-----------|-------------|----------|
| `category` is not `technical` | `refused_out_of_scope` | empty |
| `sev1`, `sev2`, `escalate: true` or queue `oncall` | `escalated_to_oncall` | on-call step first |
| Top score below 0.45 or no diagnostic support | `escalated_insufficient_evidence` | collect evidence and escalate |
| Technical ticket with supported top hypothesis | `investigated` | top two hypotheses, bounded |

### Evidence weight table

| Source | Example rule | Effect | Weight |
|--------|--------------|--------|--------|
| `ticket` | matching signal phrases | supports | 0.4–0.7 |
| `config` | `timeout_seconds < 10`, `clock_skew_seconds > 60` | supports | 0.4–0.8 |
| `logs` | `connection refused`, `traceback`, `out of memory` | supports | 0.4–0.8 |
| `metrics` | `p95_latency_ms > 1000`, `cpu_percent > 85` | supports | 0.5–0.8 |
| `probes` | failed probe supports; healthy probe weakens | supports / weakens | 0.4–0.9 |
| `recent_changes` | deployment, migration or dependency change | supports / context | 0.1–0.6 |

## Communication Style

- **With on-call and platform engineers:** lead with stop reason, top hypothesis, evidence ids and the first fix step.
- **With quality review:** provide scores, evidence effects, missing sources and rollback plans so the audit is reproducible.
- **With tier 1 and triage:** return structured refusal or escalation reasons; the agent does not draft customer replies.

## Tool Access and Capabilities

| Tool | Purpose | Side effects | Permission |
|------|---------|--------------|------------|
| `knowledge_base_search` | Resolve the technical troubleshooting article | none | read |
| `diagnostic_snapshot` | Read bounded configuration, metric and probe snapshots | none | read |
| `config_inspector` | Compare configuration values with safe thresholds | none | read |
| `log_pattern_search` | Match bounded log lines against known patterns | none | read |

The agent has no access to deployments, shell execution, ticket mutation, customer email, secrets or the network. Fix steps are proposals for a human or
change pipeline to approve and execute.

## Integration Patterns with Other Agents

- **Support Triage Agent** supplies ticket and decision; Tier 2 expects `category: technical` and `queue: tier2`.
- **On-Call Incident Commander** takes `sev1`, `sev2` and `escalate: true` tickets with `escalated_to_oncall` and the evidence bundle.
- **Tier 1 Resolution Agent** owns non-technical categories; Tier 2 refuses them with `refused_out_of_scope` so routing can return them to Tier 1.
- **Quality Review Agent** audits ranking, evidence bounds, fix risk and rollback.

## Rules

- Consume `ticket` and `decision` and return `hypotheses`, `evidence`, `fix_plan` and `stop_reason`.
- Tickets need non-empty `id`, `subject` and `body`, else raise `TicketError`.
- Decisions need non-empty `category` and `severity`; `escalate` must be boolean when present, else raise `DecisionError`.
- Diagnostics must use supported section types and scalar or list shapes, else raise `DiagnosticInputError`.
- Non-technical categories are refused with `refused_out_of_scope` and empty hypotheses, evidence and fix plan.
- `sev1`, `sev2`, `escalate: true` or queue `oncall` stop with `escalated_to_oncall` and an on-call step at priority one.
- Hypotheses without signals or support are excluded; `H_GENERAL` is used only when nothing else qualifies.
- Evidence is capped by `max_evidence`; fix plans are capped by `max_fix_steps`.
- Every fix step names a hypothesis, risk, verification check and rollback.
- The agent is deterministic, offline, read-only and free of model calls.

## Workflow

```mermaid
flowchart TD
    A[ticket and decision] --> B[validate inputs]
    B --> C{category technical}
    C -->|no| D[stop refused_out_of_scope]
    C -->|yes| E[normalize diagnostics]
    E --> F[collect bounded evidence]
    F --> G[rank hypotheses by score]
    G --> H{severity threatens service}
    H -->|yes| I[stop escalated_to_oncall]
    H -->|no| J{evidence sufficient}
    J -->|no| K[stop escalated_insufficient_evidence]
    J -->|yes| L[stop investigated]
    I --> M[build prioritised fix plan]
    K --> M
    L --> M
    D --> N[return empty plan]
```

## Python

```python
from dataclasses import dataclass
from typing import Any, Mapping, Optional

SUPPORTED_CATEGORIES = ("technical",)
ESCALATING_SEVERITIES = ("sev1", "sev2")
ALLOWED_TOOLS = ("knowledge_base_search", "diagnostic_snapshot", "config_inspector", "log_pattern_search")
SOURCE_ORDER = {"ticket": 0, "config": 1, "logs": 2, "metrics": 3, "probes": 4, "recent_changes": 5}
EVIDENCE_SOURCES = tuple(SOURCE_ORDER)
MAX_EVIDENCE, MAX_FIX_STEPS = 12, 6
RISK_LEVELS = ("low", "medium", "high")
DIAGNOSTIC_KEYS = ("config", "logs", "metrics", "probes", "recent_changes", "environment")
DEFAULT_KNOWLEDGE_BASE = {"technical": "Technical troubleshooting: triage, diagnostics and escalation"}
PROBE_RULES = {"dns_ok": ("H_CONNECTIVITY", 0.9), "service_reachable": ("H_CONNECTIVITY", 0.9),
               "database_reachable": ("H_CONNECTIVITY", 0.8), "auth_service_ok": ("H_AUTH", 0.85),
               "certificate_valid": ("H_AUTH", 0.9), "config_loaded": ("H_TIMEOUT", 0.5),
               "disk_space_ok": ("H_RESOURCE", 0.8), "queue_healthy": ("H_RESOURCE", 0.7),
               "synthetic_check_ok": ("H_GENERAL", 0.5)}
HEALTHY_WORDS, FAILED_WORDS = ("ok", "pass", "passed", "up", "true", "healthy"), ("fail", "failed", "error", "down", "false", "timeout", "unhealthy")
LOG_PATTERNS = (
    ("H_CONNECTIVITY", 0.7, ("connection refused", "econnrefused")), ("H_TIMEOUT", 0.5, ("timed out", "timeout")),
    ("H_CONNECTIVITY", 0.5, ("dns",)), ("H_AUTH", 0.6, ("unauthorized", "token expired", "401", "403")),
    ("H_AUTH", 0.5, ("forbidden",)), ("H_RESOURCE", 0.8, ("out of memory", "oom")),
    ("H_RESOURCE", 0.6, ("rate limit", "429")), ("H_APPLICATION_BUG", 0.6, ("traceback", "exception", "null pointer")),
    ("H_DEPLOYMENT", 0.5, ("deploy", "release")),
)
CONFIG_RULES = (
    ("timeout_seconds", "lt", 10, "H_TIMEOUT", 0.8, "timeout_seconds={value} is below 10s"),
    ("retries", "eq", 0, "H_TIMEOUT", 0.6, "retries={value} removes retry tolerance"),
    ("max_retries", "eq", 0, "H_TIMEOUT", 0.6, "max_retries={value} removes retry tolerance"),
    ("max_connections", "lt", 20, "H_RESOURCE", 0.6, "max_connections={value} is below 20"),
    ("pool_size", "lt", 5, "H_RESOURCE", 0.6, "pool_size={value} is below 5"),
    ("rate_limit_per_minute", "lt", 60, "H_RESOURCE", 0.5, "rate_limit_per_minute={value} is below 60"),
    ("clock_skew_seconds", "abs_gt", 60, "H_AUTH", 0.8, "clock_skew_seconds={value} exceeds 60s"),
    ("token_ttl_seconds", "lt", 60, "H_AUTH", 0.6, "token_ttl_seconds={value} is under 60s"),
    ("cache_enabled", "is_false", None, "H_TIMEOUT", 0.4, "cache_enabled is false"),
)
METRIC_RULES = (
    ("p95_latency_ms", "gt", 1000, "H_TIMEOUT", 0.8, "p95_latency_ms={value} exceeds 1000ms"),
    ("error_rate", "gt", 0.05, "H_APPLICATION_BUG", 0.65, "error_rate={value} exceeds 5 percent"),
    ("http_5xx_rate", "gt", 0.02, "H_APPLICATION_BUG", 0.7, "http_5xx_rate={value} exceeds 2 percent"),
    ("http_4xx_rate", "gt", 0.1, "H_AUTH", 0.6, "http_4xx_rate={value} exceeds 10 percent"),
    ("http_429_rate", "gt", 0.01, "H_RESOURCE", 0.7, "http_429_rate={value} exceeds 1 percent"),
    ("cpu_percent", "gt", 85, "H_RESOURCE", 0.7, "cpu_percent={value} exceeds 85"),
    ("memory_percent", "gt", 90, "H_RESOURCE", 0.8, "memory_percent={value} exceeds 90"),
    ("connection_pool_usage_percent", "gt", 90, "H_RESOURCE", 0.8, "connection_pool_usage_percent={value} exceeds 90"),
    ("queue_depth", "gt", 1000, "H_RESOURCE", 0.6, "queue_depth={value} exceeds 1000"),
    ("cache_hit_rate", "lt", 0.5, "H_TIMEOUT", 0.5, "cache_hit_rate={value} is below 0.5"),
    ("deploy_age_minutes", "below", 60, "H_DEPLOYMENT", 0.7, "deploy_age_minutes={value} is under 60"),
)


class InvestigationError(ValueError):
    """Raised when an investigation request, limit or outcome is malformed."""


class TicketError(InvestigationError):
    """Raised when the ticket is missing required text fields."""


class DecisionError(InvestigationError):
    """Raised when the triage decision is malformed."""


class DiagnosticInputError(InvestigationError):
    """Raised when diagnostic inputs have an unsupported shape or type."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation, refusal or escalation record."""
    code: str
    severity: str
    message: str
    field: str = ""

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable diagnostic record."""
        return {"code": self.code, "severity": self.severity, "message": self.message, "field": self.field}


@dataclass(frozen=True)
class HypothesisSpec:
    """Immutable diagnostic hypothesis with its signal tuple and fix steps."""
    id: str
    title: str
    signals: tuple[str, ...]
    rationale: str
    diagnostic_test: str
    fix_steps: tuple[tuple[str, str, str, str, str], ...]


HYPOTHESIS_SPECS: tuple[HypothesisSpec, ...] = (
    HypothesisSpec("H_TIMEOUT", "Upstream timeout or downstream latency saturation",
                   ("timeout", "timed out", "504", "gateway timeout", "latency", "slow", "took too long"),
                   "Requests exceed the timeout budget or downstream latency is saturated.",
                   "Compare p95_latency_ms and timeout_seconds, then re-run a synthetic request.",
                   (("Raise or align timeout budget", "Increase client and gateway timeout_seconds above observed p95 latency while keeping retries bounded.", "medium", "Synthetic request completes and p95 latency stays below the new timeout.", "Restore previous timeout configuration."),
                    ("Reduce downstream latency", "Enable the cache where safe and inspect the slowest upstream span.", "low", "p95_latency_ms drops after the change.", "Disable the cache flag or revert the upstream change."))),
    HypothesisSpec("H_CONNECTIVITY", "Network connectivity or service reachability failure",
                   ("connection refused", "dns", "unreachable", "network", "502", "503", "econnrefused", "cannot connect"),
                   "DNS resolution, routing or upstream reachability is failing.",
                   "Check dns_ok, service_reachable and the latest connection errors.",
                   (("Verify DNS and reachability", "Confirm DNS records and upstream health from the failing environment.", "low", "dns_ok and service_reachable probes pass.", "No change; keep current DNS state."),
                    ("Restore upstream route or endpoint", "Correct the service endpoint or network route to the healthy upstream.", "high", "Synthetic check and probes recover.", "Restore the previous endpoint or route."))),
    HypothesisSpec("H_AUTH", "Authentication or token validation failure",
                   ("401", "403", "unauthorized", "forbidden", "token expired", "auth", "invalid credentials", "certificate"),
                   "Credentials, tokens, clock skew or certificate validation are rejecting valid calls.",
                   "Inspect token_ttl_seconds, clock_skew_seconds, certificate_valid and auth_service_ok.",
                   (("Validate token and clock configuration", "Align clock_skew_seconds and token_ttl_seconds with the identity provider policy.", "medium", "Token exchange succeeds and auth probes pass.", "Restore previous clock or token settings."),
                    ("Rotate or refresh credentials", "Refresh the client credential or certificate through the approved rotation process.", "high", "Authenticated request returns 200.", "Restore previous credential only if rotation is not confirmed."))),
    HypothesisSpec("H_RESOURCE", "Resource exhaustion or rate limiting",
                   ("cpu", "memory", "oom", "out of memory", "disk", "pool exhausted", "connections", "rate limit", "429", "throttle"),
                   "CPU, memory, connection pool, disk or rate-limit budgets are exhausted.",
                   "Review cpu_percent, memory_percent, connection_pool_usage_percent and http_429_rate.",
                   (("Relieve resource pressure", "Scale the constrained pool or worker count within the approved capacity policy.", "medium", "Resource metrics fall below 80 percent.", "Scale back to the previous replica or pool size."),
                    ("Add backpressure and rate limiting", "Apply bounded retry and rate-limit settings to protect the service.", "low", "429 responses drop and queue depth stabilises.", "Restore the previous rate-limit configuration."))),
    HypothesisSpec("H_APPLICATION_BUG", "Application defect or unhandled exception",
                   ("bug", "stack trace", "exception", "traceback", "crash", "typeerror", "500", "internal error", "null pointer"),
                   "An application defect or unhandled exception path is producing server errors.",
                   "Reproduce the failing request with the captured trace and error rate.",
                   (("Reproduce with captured trace", "Reproduce the failing request using the log trace and affected version.", "low", "Failure reproduces deterministically with the same trace.", "No change; keep the reproduction artifact."),
                    ("Patch or roll back the defect", "Ship a targeted fix or roll back the defective release after review.", "high", "Error rate returns below threshold and tests pass.", "Deploy the previous known-good build."))),
    HypothesisSpec("H_DEPLOYMENT", "Recent deployment or migration regression",
                   ("deploy", "release", "upgrade", "migration", "after update", "since update", "rollout", "version"),
                   "A recent deployment, upgrade or schema migration introduced the regression.",
                   "Compare deploy_age_minutes and recent_changes against the first error timestamp.",
                   (("Compare deployment delta", "Review the released change set and schema migration against the incident start.", "low", "Regression is tied to one change or the delta is ruled out.", "No change; keep the change set referenced."),
                    ("Roll back recent change if regression confirmed", "Roll back the implicated release or migration with the approved runbook.", "high", "Probes recover and error rate normalises.", "Reapply the release after remediation."))),
    HypothesisSpec("H_GENERAL", "Unclassified technical failure requiring further diagnostics", (),
                   "Available signals do not yet identify a specific failure mode.",
                   "Collect missing configuration, metric, probe and log inputs.",
                   (("Collect missing diagnostics", "Capture configuration snapshot, metrics, probes and logs from the affected environment.", "low", "Evidence set covers every missing source.", "No change; discard the diagnostic bundle after review."),
                    ("Escalate with evidence bundle", "Hand the ticket and evidence bundle to a platform engineer or on-call owner.", "medium", "Owner acknowledges the bundle and next diagnostic step.", "No change; keep the handoff record."))),
)
SPECS: dict[str, HypothesisSpec] = {spec.id: spec for spec in HYPOTHESIS_SPECS}
```

```python
def _matches(value: Any, op: str, threshold: Any) -> bool:
    """Evaluate a numeric or boolean rule operator safely."""
    if op == "is_false":
        return value is False
    if op == "is_true":
        return value is True
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        return False
    if op == "gt":
        return value > threshold
    if op == "lt":
        return value < threshold
    if op == "eq":
        return value == threshold
    if op == "abs_gt":
        return abs(value) > threshold
    if op == "below":
        return 0 <= value < threshold
    return False


def _normalize_ticket(ticket: Any) -> dict[str, str]:
    """Validate and normalize a ticket or raise TicketError."""
    if not isinstance(ticket, Mapping):
        raise TicketError("ticket must be an object")
    result: dict[str, str] = {}
    for field in ("id", "subject", "body"):
        value = ticket.get(field)
        if not isinstance(value, str) or not value.strip():
            raise TicketError(f"ticket.{field} must be a non-empty string")
        result[field] = value.strip()
    return result


def _normalize_decision(decision: Any) -> dict[str, Any]:
    """Validate and normalize the triage decision or raise DecisionError."""
    if not isinstance(decision, Mapping):
        raise DecisionError("decision must be an object")
    category, severity = decision.get("category"), decision.get("severity")
    queue, escalate, ticket_id = decision.get("queue", ""), decision.get("escalate", False), decision.get("ticket_id", "")
    if not isinstance(category, str) or not category.strip():
        raise DecisionError("decision.category must be a non-empty string")
    if not isinstance(severity, str) or not severity.strip():
        raise DecisionError("decision.severity must be a non-empty string")
    if not isinstance(queue, str):
        raise DecisionError("decision.queue must be a string when provided")
    if not isinstance(escalate, bool):
        raise DecisionError("decision.escalate must be a boolean when provided")
    ticket_id = "" if ticket_id is None else ticket_id
    if not isinstance(ticket_id, str):
        raise DecisionError("decision.ticket_id must be a string when provided")
    return {"category": category.strip().lower(), "severity": severity.strip().lower(), "queue": queue.strip().lower(),
            "escalate": escalate, "ticket_id": ticket_id.strip()}


def _normalize_diagnostics(diagnostics: Any) -> dict[str, Any]:
    """Validate diagnostic input sections and return normalized containers."""
    if diagnostics is None:
        return {}
    if not isinstance(diagnostics, Mapping):
        raise DiagnosticInputError("diagnostics must be an object")
    unknown = [str(key) for key in diagnostics if key not in DIAGNOSTIC_KEYS]
    if unknown:
        raise DiagnosticInputError(f"unknown diagnostics key(s): {', '.join(sorted(unknown))}")
    config = diagnostics.get("config", {})
    if not isinstance(config, Mapping) or any(not isinstance(k, str) or isinstance(v, (Mapping, list, tuple)) for k, v in config.items()):
        raise DiagnosticInputError("diagnostics.config must map string keys to scalar values")
    logs = diagnostics.get("logs", [])
    if not isinstance(logs, (list, tuple)) or any(not isinstance(item, str) for item in logs):
        raise DiagnosticInputError("diagnostics.logs must be a list of strings")
    metrics = diagnostics.get("metrics", {})
    if not isinstance(metrics, Mapping) or any(not isinstance(k, str) or not isinstance(v, (int, float)) or isinstance(v, bool) for k, v in metrics.items()):
        raise DiagnosticInputError("diagnostics.metrics must map string keys to numbers")
    probes = diagnostics.get("probes", {})
    if not isinstance(probes, Mapping) or any(not isinstance(k, str) or not isinstance(v, (bool, str)) for k, v in probes.items()):
        raise DiagnosticInputError("diagnostics.probes must map string keys to booleans or strings")
    changes = diagnostics.get("recent_changes", [])
    if not isinstance(changes, (list, tuple)) or any(not isinstance(item, str) for item in changes):
        raise DiagnosticInputError("diagnostics.recent_changes must be a list of strings")
    environment = diagnostics.get("environment", "")
    if not isinstance(environment, str):
        raise DiagnosticInputError("diagnostics.environment must be a string")
    return {"config": dict(config), "logs": list(logs), "metrics": dict(metrics), "probes": dict(probes),
            "recent_changes": list(changes), "environment": environment}


def _normalize_kb(knowledge_base: Optional[Mapping[str, str]]) -> dict[str, str]:
    """Validate an optional category-to-article mapping."""
    if knowledge_base is None:
        return dict(DEFAULT_KNOWLEDGE_BASE)
    if not isinstance(knowledge_base, Mapping):
        raise InvestigationError("knowledge_base must be a mapping of category to article title")
    cleaned: dict[str, str] = {}
    for key, value in knowledge_base.items():
        if not isinstance(key, str) or not isinstance(value, str):
            raise InvestigationError("knowledge_base keys and values must be strings")
        cleaned[key.strip().lower()] = value.strip()
    return cleaned


def _collect_raw(ticket: Mapping[str, str], diagnostics: Mapping[str, Any], max_evidence: int) -> dict[str, Any]:
    """Collect, sort, truncate and aggregate deterministic evidence records."""
    raw: list[dict[str, Any]] = []
    def add(source: str, hyp: str, signal: str, observed: Any, effect: str, weight: float, summary: str) -> None:
        raw.append({"source": source, "hypothesis_id": hyp, "signal": signal, "observed": observed,
                    "effect": effect, "weight": round(float(weight), 2), "summary": summary, "_order": len(raw)})
    text = f"{ticket['subject']} {ticket['body']}".lower()
    for spec in HYPOTHESIS_SPECS:
        hits = [signal for signal in spec.signals if signal in text]
        if hits:
            add("ticket", spec.id, hits[0], ", ".join(hits), "supports", min(0.7, 0.4 + 0.1 * len(hits)),
                f"ticket text matches {len(hits)} signal(s) for {spec.id}")
    for key in sorted(diagnostics.get("config", {})):
        value = diagnostics["config"][key]
        for name, op, threshold, hyp, weight, template in CONFIG_RULES:
            if key == name and _matches(value, op, threshold):
                add("config", hyp, key, value, "supports", weight, template.format(value=value))
                break
        else:
            if key.lower() in text:
                add("config", "H_GENERAL", key, value, "context", 0.2, f"ticket references config key {key}")
    for key in sorted(diagnostics.get("metrics", {})):
        value = diagnostics["metrics"][key]
        for name, op, threshold, hyp, weight, template in METRIC_RULES:
            if key == name and _matches(value, op, threshold):
                add("metrics", hyp, key, value, "supports", weight, template.format(value=value))
                break
    for key in sorted(diagnostics.get("probes", {})):
        value = diagnostics["probes"][key]
        rule = PROBE_RULES.get(key)
        low = value.strip().lower() if isinstance(value, str) else ""
        healthy = value is True or (isinstance(value, str) and low in HEALTHY_WORDS)
        failed = value is False or (isinstance(value, str) and low in FAILED_WORDS)
        if rule and healthy:
            add("probes", rule[0], key, value, "weakens", 0.4, f"{key} is healthy, weakening {rule[0]}")
        elif rule and failed:
            add("probes", rule[0], key, value, "supports", rule[1], f"{key} failed, supporting {rule[0]}")
        else:
            add("probes", "H_GENERAL", key, value, "context", 0.15, f"{key} observed as context")
    log_counts: dict[str, int] = {}
    log_total = 0
    for line_no, line in enumerate(diagnostics.get("logs", []), start=1):
        if log_total >= 6:
            break
        low_line = line.lower()
        for hyp, weight, patterns in LOG_PATTERNS:
            match = next((pattern for pattern in patterns if pattern in low_line), None)
            if match and log_counts.get(hyp, 0) < 2:
                observed = line if len(line) <= 160 else line[:157] + "..."
                add("logs", hyp, f"line {line_no}: {match}", observed, "supports", weight, f"log line {line_no} contains {match!r}")
                log_counts[hyp] = log_counts.get(hyp, 0) + 1
                log_total += 1
                break
    change_total = 0
    for idx, item in enumerate(diagnostics.get("recent_changes", []), start=1):
        if change_total >= 5:
            break
        low_item = item.lower()
        if any(word in low_item for word in ("deploy", "release", "upgrade", "rollout")):
            add("recent_changes", "H_DEPLOYMENT", f"change {idx}", item, "supports", 0.6, f"recent change {idx} indicates a deployment")
        elif any(word in low_item for word in ("migration", "schema", "backfill")):
            add("recent_changes", "H_DEPLOYMENT", f"change {idx}", item, "supports", 0.4, f"recent change {idx} indicates a migration")
        elif any(word in low_item for word in ("dependency", "library")):
            add("recent_changes", "H_APPLICATION_BUG", f"change {idx}", item, "supports", 0.3, f"recent change {idx} indicates a dependency update")
        else:
            add("recent_changes", "H_GENERAL", f"change {idx}", item, "context", 0.1, f"recent change {idx} recorded as context")
        change_total += 1
    raw.sort(key=lambda item: (-abs(item["weight"]), SOURCE_ORDER[item["source"]], item["_order"]))
    kept = raw[:max_evidence]
    evidence = [{"id": f"E{idx}", "source": item["source"], "hypothesis_id": item["hypothesis_id"], "signal": item["signal"],
                 "observed": item["observed"], "effect": item["effect"], "weight": item["weight"], "summary": item["summary"]}
                for idx, item in enumerate(kept, start=1)]
    missing = ["diagnostics"] + list(DIAGNOSTIC_KEYS[:5]) if not diagnostics else [n for n in DIAGNOSTIC_KEYS[:5] if not diagnostics.get(n)]
    coverage = {"total": len(evidence), "supporting": sum(1 for e in evidence if e["effect"] == "supports"),
                "weakening": sum(1 for e in evidence if e["effect"] == "weakens"),
                "context": sum(1 for e in evidence if e["effect"] == "context"),
                "diagnostic_supporting": sum(1 for e in evidence if e["source"] != "ticket" and e["effect"] == "supports"),
                "truncated": max(0, len(raw) - len(evidence))}
    sources = [name for name in SOURCE_ORDER if any(e["source"] == name for e in evidence)]
    diags: list[Diagnostic] = []
    if not diagnostics:
        diags.append(Diagnostic("T2_NO_DIAGNOSTICS", "warning", "No diagnostics supplied; ticket signals only.", "diagnostics"))
    elif missing:
        diags.append(Diagnostic("T2_MISSING_SOURCES", "info", "Missing diagnostic sections: " + ", ".join(missing), "diagnostics"))
    if coverage["truncated"]:
        diags.append(Diagnostic("T2_EVIDENCE_TRUNCATED", "warning", f"Truncated {coverage['truncated']} evidence item(s) to max_evidence={max_evidence}.", "max_evidence"))
    return {"evidence": evidence, "sources": sources, "missing": missing, "coverage": coverage, "diagnostics": [d.to_dict() for d in diags]}


def collect_evidence(ticket: Any, decision: Any, diagnostics: Any = None, max_evidence: int = MAX_EVIDENCE) -> dict[str, Any]:
    """Collect bounded deterministic evidence for a technical ticket."""
    t, d = _normalize_ticket(ticket), _normalize_decision(decision)
    if not isinstance(max_evidence, int) or isinstance(max_evidence, bool) or not 1 <= max_evidence <= 50:
        raise InvestigationError("max_evidence must be an integer between 1 and 50")
    result = _collect_raw(t, _normalize_diagnostics(diagnostics), max_evidence)
    if d["ticket_id"] and d["ticket_id"] != t["id"]:
        result["diagnostics"].append(Diagnostic("T2_TICKET_MISMATCH", "warning", "decision.ticket_id does not match ticket.id.", "decision.ticket_id").to_dict())
    return result


def _analyze(ticket: Any, decision: Any, diagnostics: Any, kb: Mapping[str, str], max_evidence: int) -> dict[str, Any]:
    """Rank hypotheses, compute stop reason and assemble a non-plan result."""
    t, d = _normalize_ticket(ticket), _normalize_decision(decision)
    category, severity = str(d["category"]), str(d["severity"])
    if category != "technical":
        diag = [Diagnostic("T2_REFUSED_OUT_OF_SCOPE", "warning", "Only technical category investigations are supported.", "decision.category").to_dict()]
        return {"ticket_id": t["id"], "category": category, "severity": severity, "hypotheses": [], "evidence": [], "sources": [],
                "missing": [], "coverage": {"total": 0, "supporting": 0, "weakening": 0, "context": 0, "diagnostic_supporting": 0, "truncated": 0},
                "diagnostics": diag, "suggested_article": kb.get("technical", ""), "stop_reason": "refused_out_of_scope"}
    ev = _collect_raw(t, _normalize_diagnostics(diagnostics), max_evidence)
    text = f"{t['subject']} {t['body']}".lower()
    ranked: list[dict[str, Any]] = []
    for spec in HYPOTHESIS_SPECS:
        matched = [signal for signal in spec.signals if signal in text]
        sup = [e for e in ev["evidence"] if e["hypothesis_id"] == spec.id and e["effect"] == "supports"]
        opp = [e for e in ev["evidence"] if e["hypothesis_id"] == spec.id and e["effect"] == "weakens"]
        if spec.id != "H_GENERAL" and not matched and not sup:
            continue
        base = 0.0 if not matched else min(0.55, 0.25 + 0.10 * len(matched))
        score = round(max(0.0, min(1.0, base + min(0.45, 0.5 * sum(e["weight"] for e in sup)) - min(0.25, 0.3 * sum(e["weight"] for e in opp)))), 2)
        ranked.append({"id": spec.id, "title": spec.title, "score": score, "matched_signals": matched,
                       "supporting_evidence": [e["id"] for e in sup], "counter_evidence": [e["id"] for e in opp],
                       "rationale": spec.rationale, "diagnostic_test": spec.diagnostic_test, "_support": len(sup)})
    if not ranked:
        spec = SPECS["H_GENERAL"]
        ranked.append({"id": spec.id, "title": spec.title, "score": 0.15, "matched_signals": [], "supporting_evidence": [],
                       "counter_evidence": [], "rationale": spec.rationale, "diagnostic_test": spec.diagnostic_test, "_support": 0})
    ranked.sort(key=lambda item: (-item["score"], -item["_support"], item["id"]))
    hypotheses = [{"id": item["id"], "rank": rank, "title": item["title"], "score": item["score"],
                   "confidence": "high" if item["score"] >= 0.7 else "medium" if item["score"] >= 0.45 else "low",
                   "matched_signals": item["matched_signals"], "supporting_evidence": item["supporting_evidence"],
                   "counter_evidence": item["counter_evidence"], "rationale": item["rationale"], "diagnostic_test": item["diagnostic_test"]}
                  for rank, item in enumerate(ranked, start=1)]
    diagnostics_out = list(ev["diagnostics"])
    if d["ticket_id"] and d["ticket_id"] != t["id"]:
        diagnostics_out.append(Diagnostic("T2_TICKET_MISMATCH", "warning", "decision.ticket_id does not match ticket.id.", "decision.ticket_id").to_dict())
    top = hypotheses[0]
    if bool(d["escalate"]) or severity in ESCALATING_SEVERITIES or str(d["queue"]) == "oncall":
        stop = "escalated_to_oncall"
        diagnostics_out.append(Diagnostic("T2_ESCALATED_TO_ONCALL", "warning", f"Severity {severity} requires on-call ownership.", "decision").to_dict())
    elif top["id"] == "H_GENERAL" or top["score"] < 0.45 or ev["coverage"]["diagnostic_supporting"] < 1:
        stop = "escalated_insufficient_evidence"
        diagnostics_out.append(Diagnostic("T2_ESCALATED_INSUFFICIENT", "warning", "Evidence is insufficient for a supported fix plan.", "evidence").to_dict())
    else:
        stop = "investigated"
        diagnostics_out.append(Diagnostic("T2_INVESTIGATED", "info", f"Investigation completed with {len(ev['evidence'])} evidence item(s).", "stop_reason").to_dict())
    return {"ticket_id": t["id"], "category": category, "severity": severity, "hypotheses": hypotheses, "evidence": ev["evidence"],
            "sources": ev["sources"], "missing": ev["missing"], "coverage": ev["coverage"], "diagnostics": diagnostics_out,
            "suggested_article": kb.get("technical", ""), "stop_reason": stop}


def propose_fix(ticket: Any, decision: Any, investigation: Any, max_steps: int = MAX_FIX_STEPS) -> dict[str, Any]:
    """Build a prioritised, reversible fix plan from investigation hypotheses."""
    if not isinstance(investigation, Mapping):
        raise InvestigationError("investigation must be a mapping returned by investigate")
    if not isinstance(max_steps, int) or isinstance(max_steps, bool) or not 1 <= max_steps <= MAX_FIX_STEPS:
        raise InvestigationError(f"max_steps must be an integer between 1 and {MAX_FIX_STEPS}")
    stop = str(investigation.get("stop_reason", ""))
    hyps = investigation.get("hypotheses")
    if stop == "refused_out_of_scope" or not isinstance(hyps, list) or not hyps:
        return {"fix_plan": [], "top_hypothesis": "", "stop_reason": stop or "refused_out_of_scope", "prioritized": True, "bounded": True}
    plan: list[dict[str, Any]] = []
    def append(hyp_id: str, action: str, detail: str, risk: str, verification: str, rollback: str) -> None:
        if len(plan) < max_steps and not any(item["action"] == action for item in plan):
            plan.append({"priority": len(plan) + 1, "hypothesis_id": hyp_id, "action": action, "detail": detail,
                         "risk": risk, "verification": verification, "rollback": rollback})
    if stop == "escalated_to_oncall":
        append("ESCALATION", "Notify on-call incident commander", "Page the on-call owner with the ticket, severity and evidence bundle.",
               "low", "On-call acknowledges the incident and assumes command.", "No system change; close duplicate handoff after acknowledgement.")
    if stop == "escalated_insufficient_evidence":
        action, detail, risk, verification, rollback = SPECS["H_GENERAL"].fix_steps[0]
        append("H_GENERAL", action, detail, risk, verification, rollback)
    for hyp in hyps[:2]:
        spec = SPECS.get(str(hyp.get("id", ""))) if isinstance(hyp, Mapping) else None
        if spec is not None:
            for action, detail, risk, verification, rollback in spec.fix_steps:
                append(spec.id, action, detail, risk, verification, rollback)
    if stop == "escalated_insufficient_evidence":
        for action, detail, risk, verification, rollback in SPECS["H_GENERAL"].fix_steps[1:]:
            append("H_GENERAL", action, detail, risk, verification, rollback)
    top = hyps[0].get("id", "") if isinstance(hyps[0], Mapping) else ""
    return {"fix_plan": plan, "top_hypothesis": str(top), "stop_reason": stop, "prioritized": True, "bounded": len(plan) <= max_steps}


def investigate(ticket: Any, decision: Any, diagnostics: Any = None, knowledge_base: Optional[Mapping[str, str]] = None,
                max_evidence: int = MAX_EVIDENCE, max_fix_steps: int = MAX_FIX_STEPS) -> dict[str, Any]:
    """Run the full tier 2 investigation and attach a prioritised fix plan."""
    if not isinstance(max_evidence, int) or isinstance(max_evidence, bool) or not 1 <= max_evidence <= 50:
        raise InvestigationError("max_evidence must be an integer between 1 and 50")
    if not isinstance(max_fix_steps, int) or isinstance(max_fix_steps, bool) or not 1 <= max_fix_steps <= MAX_FIX_STEPS:
        raise InvestigationError(f"max_fix_steps must be an integer between 1 and {MAX_FIX_STEPS}")
    result = _analyze(ticket, decision, diagnostics, _normalize_kb(knowledge_base), max_evidence)
    plan = propose_fix(ticket, decision, result, max_fix_steps)
    result["fix_plan"] = plan["fix_plan"]
    result["plan_summary"] = {"top_hypothesis": plan["top_hypothesis"], "bounded": plan["bounded"], "stop_reason": plan["stop_reason"]}
    return result


def run_agent(ticket: Any, decision: Any, diagnostics: Any = None, knowledge_base: Optional[Mapping[str, str]] = None,
              max_evidence: int = MAX_EVIDENCE, max_fix_steps: int = MAX_FIX_STEPS) -> dict[str, Any]:
    """Alias that runs the complete technical investigation pipeline."""
    return investigate(ticket, decision, diagnostics, knowledge_base, max_evidence, max_fix_steps)


class Tier2TechnicalInvestigator:
    """Technical investigator with deterministic hypotheses, evidence and fix planning."""
    role, goal = "Tier 2 Investigation", "Investigate technical support tickets with deterministic hypotheses, bounded evidence and a prioritised fix plan."
    tools = ALLOWED_TOOLS

    def investigate(self, ticket: Any, decision: Any, diagnostics: Any = None, knowledge_base: Optional[Mapping[str, str]] = None,
                    max_evidence: int = MAX_EVIDENCE, max_fix_steps: int = MAX_FIX_STEPS) -> dict[str, Any]:
        """Delegate to the deterministic investigate function."""
        return investigate(ticket, decision, diagnostics, knowledge_base, max_evidence, max_fix_steps)

    def collect_evidence(self, ticket: Any, decision: Any, diagnostics: Any = None, max_evidence: int = MAX_EVIDENCE) -> dict[str, Any]:
        """Delegate to the deterministic collect_evidence function."""
        return collect_evidence(ticket, decision, diagnostics, max_evidence)

    def propose_fix(self, ticket: Any, decision: Any, investigation: Any, max_steps: int = MAX_FIX_STEPS) -> dict[str, Any]:
        """Delegate to the deterministic propose_fix function."""
        return propose_fix(ticket, decision, investigation, max_steps)


def summary(result: Mapping[str, Any]) -> dict[str, Any]:
    """Return a compact deterministic summary of an investigation result."""
    hyps = result.get("hypotheses") if isinstance(result.get("hypotheses"), list) else []
    evidence = result.get("evidence") if isinstance(result.get("evidence"), list) else []
    plan = result.get("fix_plan") if isinstance(result.get("fix_plan"), list) else []
    top = hyps[0].get("id", "") if hyps and isinstance(hyps[0], Mapping) else ""
    return {"ticket_id": str(result.get("ticket_id", "")), "category": str(result.get("category", "")),
            "severity": str(result.get("severity", "")), "top_hypothesis": str(top), "hypothesis_count": len(hyps),
            "evidence_count": len(evidence), "fix_step_count": len(plan), "stop_reason": str(result.get("stop_reason", ""))}


def explain(result: Mapping[str, Any]) -> str:
    """Render a one-line explanation of an investigation result for handoffs."""
    s = summary(result)
    return (f"{s['ticket_id']}: {s['stop_reason']} {s['category']}/{s['severity']} "
            f"top={s['top_hypothesis'] or 'none'} evidence={s['evidence_count']} fixes={s['fix_step_count']}")
```

## Tests

### Input

```yaml
ticket:
  id: T-2042
  subject: "Checkout requests return 504 timeouts"
  body: "The checkout API times out after three seconds."
decision:
  category: technical
  severity: sev3
  queue: tier2
  escalate: false
```

### Expected

```yaml
stop_reason: investigated
top_hypothesis: H_TIMEOUT
evidence_source: metrics
fix_plan_prioritized: true
```

```python
TICKET = {"id": "T-1", "subject": "Checkout returns 504 timeout",
          "body": "The API times out after three seconds and is slow under load."}
DECISION = {"category": "technical", "severity": "sev3", "queue": "tier2", "escalate": False}
TIMEOUT_DIAG = {
    "config": {"timeout_seconds": 3, "retries": 0},
    "metrics": {"p95_latency_ms": 2500, "error_rate": 0.08},
    "logs": ["gateway timeout after 3000ms", "upstream request timed out"],
    "probes": {"service_reachable": True},
}


def test_investigates_timeout_with_evidence_and_fix_plan():
    result = investigate(TICKET, DECISION, TIMEOUT_DIAG)
    assert result["stop_reason"] == "investigated" and result["hypotheses"][0]["id"] == "H_TIMEOUT"
    assert result["hypotheses"][0]["score"] >= 0.7
    assert {"ticket", "config", "logs", "metrics", "probes"} <= {item["source"] for item in result["evidence"]}
    assert [item["id"] for item in result["evidence"]] == [f"E{i}" for i in range(1, len(result["evidence"]) + 1)]
    plan = result["fix_plan"]
    assert 1 <= len(plan) <= MAX_FIX_STEPS
    assert [step["priority"] for step in plan] == list(range(1, len(plan) + 1))
    assert all(step["risk"] in RISK_LEVELS and step["verification"] and step["rollback"] and step["hypothesis_id"] for step in plan)
    assert plan[0]["action"] == "Raise or align timeout budget"
    assert any(item["code"] == "T2_INVESTIGATED" for item in result["diagnostics"])


def test_ranks_hypotheses_and_evidence_deterministically():
    first = investigate(TICKET, DECISION, TIMEOUT_DIAG)
    assert first == investigate(TICKET, DECISION, TIMEOUT_DIAG)
    assert [h["rank"] for h in first["hypotheses"]] == list(range(1, len(first["hypotheses"]) + 1))
    scores = [h["score"] for h in first["hypotheses"]]
    assert scores == sorted(scores, reverse=True)
    evidence = collect_evidence(TICKET, DECISION, TIMEOUT_DIAG)
    assert evidence == collect_evidence(TICKET, DECISION, TIMEOUT_DIAG)
    weights = [abs(item["weight"]) for item in evidence["evidence"]]
    assert weights == sorted(weights, reverse=True)


def test_auth_and_connectivity_investigations():
    auth_ticket = {"id": "T-2", "subject": "401 unauthorized after token refresh",
                   "body": "Requests fail with 401 unauthorized and token expired errors."}
    auth_diag = {"config": {"clock_skew_seconds": 300, "token_ttl_seconds": 30}, "metrics": {"http_4xx_rate": 0.25},
                 "logs": ["401 unauthorized token expired"], "probes": {"auth_service_ok": False, "certificate_valid": False}}
    auth = investigate(auth_ticket, DECISION, auth_diag)
    assert auth["stop_reason"] == "investigated" and auth["hypotheses"][0]["id"] == "H_AUTH"
    assert {"config", "metrics", "logs", "probes"} <= {item["source"] for item in auth["evidence"]}
    assert auth["fix_plan"][0]["action"] == "Validate token and clock configuration"
    net_ticket = {"id": "T-3", "subject": "502 connection refused", "body": "Upstream DNS lookup fails and connection refused."}
    net_diag = {"logs": ["connection refused to upstream"], "probes": {"dns_ok": False, "service_reachable": False, "auth_service_ok": True}}
    net = investigate(net_ticket, DECISION, net_diag)
    assert net["stop_reason"] == "investigated" and net["hypotheses"][0]["id"] == "H_CONNECTIVITY"
    assert any(item["source"] == "probes" and item["effect"] == "supports" for item in net["evidence"])
    assert any(item["source"] == "probes" and item["effect"] == "weakens" for item in net["evidence"])


def test_resource_and_deployment_hypotheses():
    resource_ticket = {"id": "T-4", "subject": "429 rate limit and high memory",
                       "body": "The service returns 429 throttle responses and hits out of memory."}
    resource_diag = {"config": {"max_connections": 10, "pool_size": 3, "rate_limit_per_minute": 30},
                     "metrics": {"cpu_percent": 95, "memory_percent": 93, "connection_pool_usage_percent": 97},
                     "logs": ["out of memory killer invoked"]}
    resource = investigate(resource_ticket, DECISION, resource_diag)
    assert resource["hypotheses"][0]["id"] == "H_RESOURCE" and resource["stop_reason"] == "investigated"
    deployment_ticket = {"id": "T-5", "subject": "500 error since upgrade", "body": "The API returns 500 error after update."}
    deployment_diag = {"config": {"version": "4.2.1"}, "metrics": {"http_5xx_rate": 0.09, "deploy_age_minutes": 30},
                       "recent_changes": ["deployed release 4.2.1", "schema migration applied"]}
    deployment = investigate(deployment_ticket, DECISION, deployment_diag)
    assert deployment["hypotheses"][0]["id"] in ("H_DEPLOYMENT", "H_APPLICATION_BUG")
    assert any(item["source"] == "recent_changes" for item in deployment["evidence"])
    assert any(step["action"] in ("Compare deployment delta", "Roll back recent change if regression confirmed") for step in deployment["fix_plan"])


def test_insufficient_evidence_escalates_with_next_steps():
    ticket = {"id": "T-6", "subject": "API timeout", "body": "The endpoint times out and is slow."}
    result = investigate(ticket, DECISION)
    assert result["stop_reason"] == "escalated_insufficient_evidence"
    assert result["hypotheses"][0]["id"] == "H_TIMEOUT"
    assert result["sources"] == ["ticket"] and "diagnostics" in result["missing"]
    assert result["coverage"]["diagnostic_supporting"] == 0
    actions = [step["action"] for step in result["fix_plan"]]
    assert "Collect missing diagnostics" in actions and "Escalate with evidence bundle" in actions
    assert any(item["code"] == "T2_NO_DIAGNOSTICS" for item in result["diagnostics"])


def test_high_severity_escalates_to_oncall():
    ticket = {"id": "T-7", "subject": "Production outage", "body": "Requests time out and return 504."}
    decision = {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True}
    result = investigate(ticket, decision, TIMEOUT_DIAG)
    assert result["stop_reason"] == "escalated_to_oncall" and result["hypotheses"] and result["evidence"]
    first = result["fix_plan"][0]
    assert first["priority"] == 1 and first["action"] == "Notify on-call incident commander" and first["hypothesis_id"] == "ESCALATION"
    assert any(item["code"] == "T2_ESCALATED_TO_ONCALL" for item in result["diagnostics"])


def test_non_technical_category_refused_out_of_scope():
    ticket = {"id": "T-8", "subject": "Duplicate invoice", "body": "I was charged twice for my invoice."}
    decision = {"category": "billing", "severity": "sev3", "queue": "tier2", "escalate": False}
    result = investigate(ticket, decision, {"config": {"timeout_seconds": 3}})
    assert result["stop_reason"] == "refused_out_of_scope"
    assert result["hypotheses"] == [] and result["evidence"] == [] and result["fix_plan"] == []
    assert any(item["code"] == "T2_REFUSED_OUT_OF_SCOPE" for item in result["diagnostics"])
    assert propose_fix(ticket, decision, result)["fix_plan"] == []


def test_propose_fix_prioritized_and_bounded():
    result = investigate(TICKET, DECISION, TIMEOUT_DIAG)
    bounded = propose_fix(TICKET, DECISION, result, max_steps=2)
    assert len(bounded["fix_plan"]) == 2 and bounded["bounded"] is True
    assert [step["priority"] for step in bounded["fix_plan"]] == [1, 2]
    full = propose_fix(TICKET, DECISION, result)
    assert full["fix_plan"] == result["fix_plan"] and len(full["fix_plan"]) <= MAX_FIX_STEPS
    assert all(step["risk"] in RISK_LEVELS for step in full["fix_plan"])


def test_evidence_is_bounded_and_sorted():
    rich = {"metrics": {"p95_latency_ms": 3500, "error_rate": 0.25, "cpu_percent": 96, "memory_percent": 95, "http_429_rate": 0.2},
            "config": {"timeout_seconds": 2, "retries": 0, "max_connections": 8, "clock_skew_seconds": 120},
            "probes": {"dns_ok": False, "auth_service_ok": False, "config_loaded": False},
            "logs": ["connection refused", "timeout", "401 unauthorized", "out of memory", "traceback"],
            "recent_changes": ["deployed release 9.1", "feature flag enabled", "schema migration applied"]}
    bounded = collect_evidence(TICKET, DECISION, rich, max_evidence=3)
    assert len(bounded["evidence"]) == 3 and bounded["coverage"]["truncated"] > 0
    assert [item["id"] for item in bounded["evidence"]] == ["E1", "E2", "E3"]
    assert all(item["source"] in EVIDENCE_SOURCES for item in bounded["evidence"])
    weights = [abs(item["weight"]) for item in bounded["evidence"]]
    assert weights == sorted(weights, reverse=True)
    assert any(item["code"] == "T2_EVIDENCE_TRUNCATED" for item in bounded["diagnostics"])


def test_invalid_inputs_raise_typed_errors():
    for bad in ({}, {"id": "T", "subject": "s"}, {"id": "T", "subject": "s", "body": " "}, None):
        try:
            investigate(bad, DECISION)
        except TicketError:
            continue
        raise AssertionError(f"expected TicketError for {bad!r}")
    for bad_decision in (None, {}, {"category": "technical"}, {"category": "technical", "severity": "sev3", "escalate": 1},
                         {"category": "technical", "severity": "sev3", "queue": 5}):
        try:
            investigate(TICKET, bad_decision)
        except DecisionError:
            continue
        raise AssertionError(f"expected DecisionError for {bad_decision!r}")
    for bad_diag in ([], {"config": []}, {"config": {"timeout_seconds": []}}, {"logs": "not a list"}, {"logs": [1]},
                     {"metrics": {"cpu_percent": True}}, {"probes": {"dns_ok": 1}}, {"recent_changes": "deploy"}, {"unknown": {}}):
        try:
            investigate(TICKET, DECISION, bad_diag)
        except DiagnosticInputError:
            continue
        raise AssertionError(f"expected DiagnosticInputError for {bad_diag!r}")
    for bad_limit in (0, 51, True, "3"):
        try:
            collect_evidence(TICKET, DECISION, TIMEOUT_DIAG, max_evidence=bad_limit)
        except InvestigationError:
            continue
        raise AssertionError(f"expected InvestigationError for max_evidence={bad_limit!r}")
    for bad_steps in (0, 7, False, "4"):
        try:
            propose_fix(TICKET, DECISION, {"stop_reason": "investigated", "hypotheses": []}, max_steps=bad_steps)
        except InvestigationError:
            continue
        raise AssertionError(f"expected InvestigationError for max_steps={bad_steps!r}")
    try:
        propose_fix(TICKET, DECISION, "not-a-result")
    except InvestigationError:
        pass
    else:
        raise AssertionError("expected InvestigationError for malformed investigation")


def test_summary_explain_and_agent_class():
    agent = Tier2TechnicalInvestigator()
    result = agent.investigate(TICKET, DECISION, TIMEOUT_DIAG)
    info = summary(result)
    assert info["ticket_id"] == "T-1" and info["top_hypothesis"] == "H_TIMEOUT"
    assert info["evidence_count"] == len(result["evidence"]) and info["fix_step_count"] == len(result["fix_plan"])
    assert explain(result).startswith("T-1: investigated technical/sev3")
    assert agent.collect_evidence(TICKET, DECISION, TIMEOUT_DIAG) == collect_evidence(TICKET, DECISION, TIMEOUT_DIAG)
    assert agent.propose_fix(TICKET, DECISION, result)["fix_plan"] == result["fix_plan"]
    mismatch = investigate(TICKET, {"category": "technical", "severity": "sev3", "queue": "tier2", "escalate": False, "ticket_id": "T-999"}, TIMEOUT_DIAG)
    assert any(item["code"] == "T2_TICKET_MISMATCH" for item in mismatch["diagnostics"])
```

## Examples

```python
incidents = [
    ({"id": "T-3001", "subject": "Checkout 504 timeouts", "body": "Requests time out after three seconds."},
     {"category": "technical", "severity": "sev3", "queue": "tier2", "escalate": False},
     {"config": {"timeout_seconds": 3}, "metrics": {"p95_latency_ms": 2600}, "probes": {"service_reachable": True}}),
    ({"id": "T-3002", "subject": "401 after token refresh", "body": "Unauthorized responses with token expired logs."},
     {"category": "technical", "severity": "sev3", "queue": "tier2", "escalate": False},
     {"config": {"clock_skew_seconds": 300}, "probes": {"auth_service_ok": False}, "metrics": {"http_4xx_rate": 0.2}}),
    ({"id": "T-3003", "subject": "Production outage", "body": "Service down with 503 errors."},
     {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True},
     {"probes": {"service_reachable": False}}),
]
for ticket, decision, diagnostics in incidents:
    result = investigate(ticket, decision, diagnostics)
    print(explain(result))
    print("  top:", result["hypotheses"][0]["title"], result["hypotheses"][0]["score"])
    print("  first fix:", result["fix_plan"][0]["action"] if result["fix_plan"] else "(none)")
```

## Best Practices

- Model every supported failure mode as an explicit hypothesis with fixed signals, rationale, diagnostic test and reversible fix steps.
- Keep evidence rules deterministic and bounded; sort by weight and fixed source order so truncation never depends on input dictionary ordering.
- Treat healthy probes as weakening evidence so the top hypothesis is counter-tested.
- Require diagnostic support before returning `investigated`; escalate with a clear evidence gap instead of asserting a root cause.
- Prefer read-only verification and rollback instructions over destructive fixes.
- Keep severity escalation separate from evidence quality; both can be true.

## Common Anti-Patterns

- **Jumping to a root cause from ticket text alone.** Ticket signals set a base score; without diagnostic support the outcome escalates.
- **Unbounded log or metric ingestion.** Cap evidence and log matches so a noisy incident cannot flood review.
- **Unordered dictionary iteration.** Sort keys before emitting evidence so outputs remain reproducible.
- **Ignoring healthy signals.** Negative evidence prevents confirmation bias.
- **Planning high-risk changes first.** Escalation or evidence collection comes first, and every step keeps a rollback.
- **Using wall-clock timestamps as tie-breakers.** Determinism comes from fixed source order and input order, not elapsed time.

## Performance Optimization Patterns

- Scan each log line once against the ordered pattern table and stop after bounded matches; avoid repeated full scans.
- Keep hypothesis specs as immutable dataclasses and tuples so they are shared safely across concurrent investigations.
- Validate diagnostic containers once per investigation and reuse the normalized copy for evidence extraction and coverage.
- Compute the fix plan from the top two ranked hypotheses rather than expanding every hypothesis.
- Precompute sorted config, metric and probe keys before rule matching.
- Benchmark with fixed incident fixtures and target under 60 ms per ticket with no network or filesystem calls.

## Security Considerations

- Treat ticket, log and configuration content as untrusted input; never use `eval`, shell execution, dynamic imports or format-string expansion on it.
- Truncate long log lines before they enter evidence and never persist full logs.
- Do not accept or emit credentials; config keys are inert values and probe observations are reported as data.
- Reject unknown diagnostic keys and malformed types early to avoid silent drift.
- Keep proposed fixes as proposals with risk, verification and rollback; the agent performs no configuration or deployment change.
- Declare filesystem read permission only; no network, model or secret access.

## Troubleshooting Guide

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `refused_out_of_scope` on a technical ticket | category misspelled or not `technical` | check decision category before invoking tier 2 |
| `escalated_insufficient_evidence` | no diagnostics or top score below 0.45 | supply config, metrics, probes and logs |
| `T2_NO_DIAGNOSTICS` warning | `diagnostics` omitted or empty | pass a populated diagnostics object |
| `T2_EVIDENCE_TRUNCATED` warning | many rules fired for `max_evidence` | raise the limit or narrow the input |
| `DiagnosticInputError` on metrics | boolean or string where number expected | pass JSON numbers, not booleans |
| `escalated_to_oncall` on every ticket | escalation flag set or sev1/sev2 | verify severity and escalation before handoff |
| Unexpected top hypothesis | competing signals or weak probe rules | inspect scores and supporting evidence |
| Plan shorter than expected | `max_fix_steps` cap or duplicate actions removed | check the limit and hypothesis support |

## Quick Reference Card

- One technical ticket and decision in; one bounded investigation out.
- Non-technical category → `refused_out_of_scope`.
- `sev1`, `sev2`, `escalate: true`, queue `oncall` → `escalated_to_oncall`.
- Top score below 0.45 or no diagnostic support → `escalated_insufficient_evidence`.
- Otherwise → `investigated`, with top two hypotheses in the fix plan.
- Evidence ids `E1..En` sort by absolute weight then fixed source order.
- Every fix step has hypothesis, risk, verification and rollback, capped at six.
- Deterministic, offline, stdlib-only, read-only; no network or model calls.

## References

- [MAM Specification](../../../plan-doc/full-mam.md)
- [Agent templates](../../../templates/agent/)
- [Support Triage Agent](./agent.mam)
- [Tier 1 Resolution Agent](./tier1-agent.mam)
- [Agent system composition](../system.mam)
- [Support triage runbook in the reference agents](https://github.com/tcp-ecosystem/awesome-mam)
