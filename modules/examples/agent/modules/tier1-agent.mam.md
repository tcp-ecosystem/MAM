---
# MAM Metadata
id: example-tier1-agent
name: Tier 1 Resolution Agent
version: 2.0.0
type: agent
role: Tier 1 Resolution
goal: Resolve routine support tickets with a bounded, auditable, knowledge-base-grounded playbook.
tools:
  - knowledge_base_search
  - customer_context
  - billing_ledger_read
  - product_feedback_read
  - draft_customer_reply

author: MAM Team

description: >
  A deterministic tier 1 support agent that consumes a ticket and a triage
  decision, resolves routine billing, account, feature and other tickets with
  knowledge-base-grounded playbooks, drafts a scoped reply, verifies its own
  resolution and refuses out-of-scope or escalated tickets with an explicit
  stop reason.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - agent
  - support
  - tier1

dependencies:
  - name: example-agent
    version: ">=2.0.0"

capabilities:
  - resolve
  - draft_reply
  - verify_resolution

permissions:
  filesystem:
    - read
---

# Tier 1 Resolution Agent

## Purpose

The Tier 1 Resolution Agent is the routine resolution specialist in the support composition. It consumes one ticket and the triage decision that routed it,
enforces the tier 1 scope gate, selects a knowledge-base-grounded playbook, builds a bounded action plan, drafts a reply citing the matched article and
verifies its own output before returning a terminal `stop_reason`.

The agent never improvises policy, invents an article, writes to a ticket store or contacts a customer directly. Its reply is a draft object, its actions are
deterministic read-only proposals and every refusal is explicit.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| ticket | object | Yes | Ticket with non-empty `id`, `subject` and `body` strings |
| decision | object | Yes | Triage decision with `category`, `severity`, `queue` and `escalate` |
| knowledge_base | object | No | Category-to-article mapping; defaults to the local knowledge base snapshot |
| max_steps | number | No | Bounded playbook action limit between 1 and 6; defaults to 6 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ticket_id | string | Normalized ticket identifier |
| status | string | `resolved`, `refused` or `failed_verification` |
| resolution | object | Status, article, summary, steps, confidence and reasons |
| actions | list | Ordered read-only proposed actions with tool and mutation flag |
| reply | object | Draft with subject, body, grounding article and citations |
| grounded_article | string | Knowledge base article used to ground the resolution |
| verified | boolean | True when `verify_resolution` passes every contract check |
| diagnostics | list | Structured audit and validation records |
| stop_reason | string | `resolved`, `refused_escalated`, `refused_out_of_scope`, `refused_no_article` or `verification_failed` |

## Agent Identity

The Tier 1 Resolution Agent is a narrow, auditable front-line resolver for routine requests. It owns one bounded playbook execution per ticket and treats
the triage decision as a read-only routing contract rather than a suggestion it can override. Its authority comes from the local knowledge base and declared
read-only tools; anything outside those boundaries is refused clearly.

The agent is deterministic: equal inputs and configuration produce identical outputs. There are no model calls, network requests, clocks, randomness or
filesystem writes in the execution path.

## Role Description

This agent is the authority on routine billing, account, feature-request and other resolutions. It collaborates with the Support Triage Agent, which supplies
the decision; the Tier 2 Technical Investigator, which owns technical investigations; the On-Call Incident Commander, which owns escalated incidents;
and the Quality Review Agent, which audits specialist outcomes. It does not diagnose failures, approve refunds, change account state or send email — it
returns a grounded resolution, a draft reply and a verification verdict.

## Profile

| Attribute | Value |
|-----------|-------|
| Agent ID | `example-tier1-agent` |
| Category | `support` |
| Specialization | Routine ticket resolution with knowledge-base playbooks |
| Primary tools | `knowledge_base_search`, `customer_context`, `billing_ledger_read`, `product_feedback_read`, `draft_customer_reply` |
| Memory | none (stateless per ticket) |
| Handoff sources | Support Triage Agent |
| Handoff targets | Quality Review Agent, On-Call Incident Commander, Tier 2 Technical Investigator |
| Termination | One verified resolution or explicit refusal per ticket |
| Failure mode | Refuse and escalate; never guess policy or invent an article |

## Capabilities

### resolve

Validate ticket and decision, enforce the scope gate, select the knowledge base article and triggered playbook steps, and return resolution, ordered actions, diagnostics and stop reason.

### draft_reply

Build a customer-facing reply draft from a resolved outcome using only the matched article, playbook guidance and ticket identifier. Refusals return an
empty reply with `stop_reason: no_reply`.

### verify_resolution

Independently audit an outcome and optional reply: refusal integrity, scope, article grounding, sequential read-only actions, reply citations and forbidden promise phrases.

## Core Competencies

### 1. Scope gating

Accept only non-escalated billing, account, feature-request and other tickets with a supported routine severity and mapped article. Refuse `sev1`, `sev2`,
`escalate: true` or queue `oncall` as escalated; refuse technical or unsupported categories and severities as out of scope; refuse missing articles.

### 2. Knowledge base grounding

Every resolved outcome names one article from the active mapping. A custom mapping replaces the built-in snapshot entirely; the agent never falls back to a
default article or fabricates a title.

### 3. Deterministic playbook selection

Each category has a fixed ordered playbook with optional lowercase signals checked against subject and body. Triggered steps keep declaration order and
never depend on hashing, randomness or arrival order.

### 4. Bounded action planning

`max_steps` defaults to six and must be an integer between one and six. When the cap is exceeded, the final draft step is preserved and earlier steps are trimmed.

### 5. Customer reply drafting

Replies use only playbook-owned sentences, the article title and the ticket identifier. They avoid guarantees, invented timelines and promises outside the
article, and are length-capped before return.

### 6. Self-verification

Verification re-checks scope, validates action structure, tool allowlists and ordering, confirms citations and scans for forbidden promise phrases.

### 7. Explicit refusal

Escalated, out-of-scope and article-missing tickets return `status: refused`, zero actions, zero confidence, an empty reply and a refusal stop reason. Refusal
is a valid, verifiable terminal state rather than an internal error.

### 8. Diagnostics and least privilege

Diagnostics use stable codes, severity, field and message without leaking ticket bodies. All actions are proposals restricted to declared local read-only tools
with `mutates: false`; there are no refunds, deletions, updates or emails.

## Response Format Template

```json
{
  "ticket_id": "T-1042",
  "status": "resolved",
  "category": "billing",
  "severity": "sev4",
  "grounded_article": "Billing: invoices, payments and duplicate charges",
  "resolution": {
    "status": "resolved",
    "category": "billing",
    "article": "Billing: invoices, payments and duplicate charges",
    "playbook": "billing",
    "summary": "Resolve routine billing questions from the billing ledger and knowledge base.",
    "steps": ["Review billing ledger", "Confirm duplicate charge", "Draft grounded reply"],
    "confidence": 0.8,
    "reasons": ["category billing is handled by the billing playbook"]
  },
  "actions": [
    {"order": 1, "action": "Review billing ledger", "detail": "Compare invoice and payment records.", "tool": "billing_ledger_read", "mutates": false}
  ],
  "reply": {
    "subject": "Re: Charged twice for October",
    "body": "Hello, ...",
    "grounded_article": "Billing: invoices, payments and duplicate charges",
    "citations": ["Billing: invoices, payments and duplicate charges"],
    "stop_reason": "drafted"
  },
  "verified": true,
  "diagnostics": [{"code": "T1_RESOLVED", "severity": "info", "message": "Resolved with 3 bounded action(s).", "field": "stop_reason"}],
  "stop_reason": "resolved"
}
```

Every outcome must be renderable as this object; a refused outcome carrying actions or a reply is a contract violation.

## Decision-Making Framework

### Scope gate matrix

| Condition | Status | Stop reason | Reply |
|-----------|--------|-------------|-------|
| `escalate: true`, `sev1`, `sev2` or queue `oncall` | refused | `refused_escalated` | empty |
| Category is `technical` or unsupported | refused | `refused_out_of_scope` | empty |
| Severity is not `sev3` or `sev4` | refused | `refused_out_of_scope` | empty |
| No article mapped for category | refused | `refused_no_article` | empty |
| Supported routine ticket with article | resolved | `resolved` | drafted |

### Playbook trigger matrix

| Category | Base steps | Signal-triggered steps |
|----------|------------|------------------------|
| `billing` | Ledger review, draft | Duplicate charge, refund policy, payment update, invoice history |
| `account` | Context check, draft | Password reset, MFA recovery, SSO guidance, email verification |
| `feature-request` | Context check, draft | Feedback recording, roadmap guidance, capability capture |
| `other` | Article match, draft | Account context when plan or history is mentioned |

## Communication Style

- **With customers:** only through the offline reply draft, with one article citation and no promises beyond the article.
- **With the orchestrator:** structured fields and stable `stop_reason` values.
- **With quality review:** include diagnostics, verification passes and failures, action order and article identity for a reproducible audit.
- **With tier 2 and on-call:** concise refusal reasons explaining the handoff.

## Tool Access and Capabilities

| Tool | Purpose | Side effects | Permission |
|------|---------|--------------|------------|
| `knowledge_base_search` | Resolve the category article and guidance | none | read |
| `customer_context` | Read plan tier and account status | none | read |
| `billing_ledger_read` | Compare invoice and payment records | none | read |
| `product_feedback_read` | Check existing feedback themes | none | read |
| `draft_customer_reply` | Assemble the offline reply draft | none (returns text) | read |

The agent has no access to refunds, billing mutations, ticket deletion, customer email, account updates or any network resource.

## Integration Patterns with Other Agents

- **Support Triage Agent** supplies the ticket and decision; Tier 1 expects a non-escalated routine decision with a supported category and mapped article.
- **Tier 2 Technical Investigator** receives technical tickets; Tier 1 refuses `category: technical` without attempting diagnostics.
- **On-Call Incident Commander** receives `sev1`, `sev2` and `escalate: true` tickets; Tier 1 returns `refused_escalated` for orchestrator handoff.
- **Quality Review Agent** audits resolution, actions, reply draft and verdict.

## Rules

- Consume `ticket` and `decision` and return `resolution`, `actions`, `reply` and `stop_reason`.
- A ticket without non-empty `id`, `subject` and `body` raises `TicketError`.
- A decision without non-empty `category` and `severity`, or with a non-boolean `escalate`, raises `DecisionError`.
- Escalated tickets are refused with `refused_escalated` and an empty reply even when the category is otherwise supported.
- Technical or unsupported categories are refused with `refused_out_of_scope`.
- Resolved outcomes cite exactly one article from the active mapping; missing articles produce `refused_no_article`.
- Actions are capped by `max_steps`, ordered from one and restricted to declared local tools with `mutates: false`.
- Reply drafts are empty for refusals and cite the grounded article for resolutions.
- Verification must run before an outcome reports `verified: true`.
- Identical inputs produce identical outputs with no network, clock, randomness, environment or filesystem side effects.

## Workflow

```mermaid
flowchart TD
    A[ticket and decision] --> B[validate inputs]
    B --> C[scope gate]
    C -->|escalated| D[refuse escalated]
    C -->|out of scope| E[refuse out of scope]
    C -->|no article| F[refuse no article]
    C -->|routine supported| G[select playbook steps]
    G --> H[cap actions at max_steps]
    H --> I[resolve with grounded article]
    I --> J[draft reply]
    J --> K[verify resolution]
    K -->|pass| L[stop resolved]
    K -->|fail| M[stop verification_failed]
    D --> L2[stop refused_escalated]
    E --> L3[stop refused_out_of_scope]
    F --> L4[stop refused_no_article]
```

## Python

```python
from dataclasses import dataclass
from typing import Any, Mapping, Optional

SUPPORTED_CATEGORIES = ("billing", "account", "feature-request", "other")
ALLOWED_SEVERITIES = ("sev3", "sev4")
ESCALATING_SEVERITIES = ("sev1", "sev2")
ROUTINE_QUEUES = ("tier1", "tier2")
ALLOWED_TOOLS = ("knowledge_base_search", "customer_context", "billing_ledger_read", "product_feedback_read", "draft_customer_reply")
MAX_ACTIONS, MAX_REPLY_CHARS = 6, 1200
FORBIDDEN_REPLY_PHRASES = ("guaranteed", "instant refund", "100% refund", "we will definitely", "risk-free")
REFUSAL_STOP_REASONS = ("refused_escalated", "refused_out_of_scope", "refused_no_article")
DEFAULT_KNOWLEDGE_BASE = {
    "billing": "Billing: invoices, payments and duplicate charges",
    "account": "Account: sign-in, password and MFA recovery",
    "feature-request": "Product feedback and feature request process",
    "other": "Support help center: general contact and follow-up",
}


class Tier1Error(ValueError):
    """Raised when a tier 1 request or configuration violates the contract."""


class TicketError(Tier1Error):
    """Raised when the ticket is missing required text fields."""


class DecisionError(Tier1Error):
    """Raised when the triage decision is malformed."""


class ConfigurationError(Tier1Error):
    """Raised when knowledge base or agent configuration is invalid."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured audit or validation record."""
    code: str
    severity: str
    message: str
    field: str = ""

    def to_dict(self) -> dict[str, str]:
        """Return a JSON-serializable diagnostic record."""
        return {"code": self.code, "severity": self.severity, "message": self.message, "field": self.field}


@dataclass(frozen=True)
class PlaybookStep:
    """One bounded deterministic resolution step with optional reply guidance."""
    action: str
    detail: str
    tool: str
    signals: tuple[str, ...] = ()
    reply: str = ""

    def triggered(self, text: str) -> bool:
        """Return True when the step has no signals or one signal matches."""
        return not self.signals or any(signal in text for signal in self.signals)


@dataclass(frozen=True)
class Playbook:
    """Category playbook with ordered steps and a grounded reply base."""
    category: str
    summary: str
    steps: tuple[PlaybookStep, ...]
    reply_base: str


PLAYBOOKS: dict[str, Playbook] = {
    "billing": Playbook(
        "billing", "Resolve routine billing questions from the billing ledger and knowledge base.", (
            PlaybookStep("Review billing ledger", "Compare the ticket against invoice and payment records.", "billing_ledger_read"),
            PlaybookStep("Confirm duplicate charge", "Identify repeated charges for the same invoice reference.", "billing_ledger_read", ("duplicate", "charged twice", "double charge", "two charges"), "For duplicate charges, the article explains how repeated invoice entries are reviewed before any refund is issued."),
            PlaybookStep("Explain refund policy", "Quote refund eligibility and timing from the billing article only.", "knowledge_base_search", ("refund", "money back", "reimburse", "charged twice", "duplicate"), "Refund eligibility and the usual processing timeline are described in the article."),
            PlaybookStep("Share payment update steps", "Provide payment method update steps from the article.", "knowledge_base_search", ("payment failed", "declined", "card", "update payment", "expired"), "If a payment failed, the article lists the steps to update the payment method and retry the charge."),
            PlaybookStep("Point to invoice history", "Point the customer to invoice history and download steps.", "knowledge_base_search", ("invoice", "receipt", "billing history", "statement"), "Invoices and receipts can be downloaded from billing history as described in the article."),
            PlaybookStep("Draft grounded reply", "Draft the reply from the matched article and confirmed ledger facts.", "draft_customer_reply"),
        ), "You can review invoices, payment records and billing history from the billing section of the article."),
    "account": Playbook(
        "account", "Resolve routine account access questions using read-only account context and the article.", (
            PlaybookStep("Verify account context", "Check plan and account status with the read-only customer context tool.", "customer_context"),
            PlaybookStep("Share password reset steps", "Provide password reset and locked account recovery steps.", "knowledge_base_search", ("password", "reset", "locked out", "locked", "sign in", "login"), "The password reset and account recovery steps are listed in the article."),
            PlaybookStep("Share MFA recovery steps", "Provide multi-factor recovery steps from the article.", "knowledge_base_search", ("mfa", "2fa", "two-factor", "authenticator", "verification code"), "The multi-factor recovery steps are described in the article."),
            PlaybookStep("Explain SSO admin steps", "Explain identity provider checks described in the article.", "knowledge_base_search", ("sso", "saml", "identity provider", "idp"), "The single sign-on checks that require an administrator are explained in the article."),
            PlaybookStep("Share email verification steps", "Provide verified email change steps from the article.", "knowledge_base_search", ("email change", "change email", "verify email", "email address"), "The verified email change steps are described in the article."),
            PlaybookStep("Draft grounded reply", "Draft the customer reply using only the matched account article.", "draft_customer_reply"),
        ), "The account article covers sign-in, security settings and profile changes."),
    "feature-request": Playbook(
        "feature-request", "Acknowledge routine feature requests and ground expectations in the feedback article.", (
            PlaybookStep("Confirm request context", "Read plan tier and account history before acknowledging the request.", "customer_context"),
            PlaybookStep("Record feedback theme", "Read existing feedback themes to avoid duplicating an existing item.", "product_feedback_read"),
            PlaybookStep("Link roadmap guidance", "Explain how roadmap items are shared after review.", "knowledge_base_search", ("roadmap", "status", "when will", "timeline", "planned"), "The article explains how roadmap items are shared once a request is reviewed."),
            PlaybookStep("Capture requested capability", "Capture the requested capability and use case for product review.", "product_feedback_read", ("please add", "would be nice", "feature request", "can you add", "support for", "dark mode", "integration", "export"), "Your requested capability will be summarized for product review as described in the article."),
            PlaybookStep("Draft acknowledgement reply", "Acknowledge the request without promising a delivery date.", "draft_customer_reply"),
        ), "The feature request article explains how feedback is recorded and reviewed; it does not promise a delivery date."),
    "other": Playbook(
        "other", "Answer routine general questions by grounding the reply in the mapped help center article.", (
            PlaybookStep("Match general guidance", "Search the local knowledge base for the article mapped to the other category.", "knowledge_base_search"),
            PlaybookStep("Check account context", "Read customer context only when the request references account history or plan details.", "customer_context", ("account", "plan", "subscription", "profile", "history")),
            PlaybookStep("Draft grounded reply", "Draft a short reply that points to the article and invites a follow-up when needed.", "draft_customer_reply"),
        ), "The help center article covers general support contact options and how to send a follow-up question."),
}
```

```python
class Tier1ResolutionAgent:
    """Resolve routine tickets with deterministic, knowledge-base-grounded playbooks."""
    role = "Tier 1 Resolution"
    goal = "Resolve routine support tickets with a bounded, auditable, knowledge-base-grounded playbook."
    tools = ALLOWED_TOOLS
    max_steps = MAX_ACTIONS

    def __init__(self, knowledge_base: Optional[Mapping[str, str]] = None, max_steps: int = MAX_ACTIONS) -> None:
        if not isinstance(max_steps, int) or isinstance(max_steps, bool) or not 1 <= max_steps <= MAX_ACTIONS:
            raise ConfigurationError(f"max_steps must be an integer between 1 and {MAX_ACTIONS}")
        self.max_steps = max_steps
        if knowledge_base is None:
            self.knowledge_base = dict(DEFAULT_KNOWLEDGE_BASE)
            return
        if not isinstance(knowledge_base, Mapping):
            raise ConfigurationError("knowledge_base must be a mapping of category to article title")
        cleaned: dict[str, str] = {}
        for key, value in knowledge_base.items():
            if not isinstance(key, str) or not isinstance(value, str):
                raise ConfigurationError("knowledge_base keys and values must be strings")
            cleaned[key.strip().lower()] = value.strip()
        self.knowledge_base = cleaned

    @staticmethod
    def _normalize_ticket(ticket: Any) -> dict[str, str]:
        if not isinstance(ticket, Mapping):
            raise TicketError("ticket must be an object")
        result: dict[str, str] = {}
        for field in ("id", "subject", "body"):
            value = ticket.get(field)
            if not isinstance(value, str) or not value.strip():
                raise TicketError(f"ticket.{field} must be a non-empty string")
            result[field] = value.strip()
        return result

    @staticmethod
    def _normalize_decision(decision: Any) -> dict[str, Any]:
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

    def _gate(self, ticket: Mapping[str, str], decision: Mapping[str, Any]) -> tuple[Optional[str], list[str], list[Diagnostic]]:
        category, severity, queue = str(decision["category"]), str(decision["severity"]), str(decision["queue"])
        if bool(decision["escalate"]) or severity in ESCALATING_SEVERITIES or queue == "oncall":
            return ("refused_escalated", [f"ticket is escalated (severity={severity}, queue={queue or 'unspecified'})"],
                    [Diagnostic("T1_REFUSED_ESCALATED", "warning", "Escalated tickets go to on-call or tier 2.", "decision")])
        if category not in SUPPORTED_CATEGORIES:
            return ("refused_out_of_scope", [f"category {category!r} is outside tier 1 playbooks"],
                    [Diagnostic("T1_REFUSED_OUT_OF_SCOPE", "warning", "Out-of-scope category refused.", "decision.category")])
        if severity not in ALLOWED_SEVERITIES:
            return ("refused_out_of_scope", [f"severity {severity!r} is outside routine tier 1 scope"],
                    [Diagnostic("T1_REFUSED_OUT_OF_SCOPE", "warning", "Unsupported severity refused.", "decision.severity")])
        if not self.knowledge_base.get(category, ""):
            return ("refused_no_article", [f"no knowledge base article is mapped for category {category!r}"],
                    [Diagnostic("T1_REFUSED_NO_ARTICLE", "warning", "No article available; refusing to improvise.", "knowledge_base")])
        diagnostics: list[Diagnostic] = []
        if decision["ticket_id"] and decision["ticket_id"] != ticket["id"]:
            diagnostics.append(Diagnostic("T1_TICKET_MISMATCH", "warning", "decision.ticket_id does not match ticket.id.", "decision.ticket_id"))
        if queue and queue not in ROUTINE_QUEUES:
            diagnostics.append(Diagnostic("T1_QUEUE_NOTE", "info", f"queue {queue!r} is not a routine tier 1 queue.", "decision.queue"))
        return None, [], diagnostics

    def _matched_steps(self, playbook: Playbook, text: str) -> list[PlaybookStep]:
        triggered = [step for step in playbook.steps if step.triggered(text)]
        if len(triggered) <= self.max_steps:
            return triggered
        drafts = [step for step in triggered if step.tool == "draft_customer_reply"]
        others = [step for step in triggered if step.tool != "draft_customer_reply"]
        head = others[: max(0, self.max_steps - len(drafts))]
        return head + drafts[: max(0, self.max_steps - len(head))]

    def resolve(self, ticket: Any, decision: Any) -> dict[str, Any]:
        """Resolve one ticket using the triage decision and grounding playbook."""
        t, d = self._normalize_ticket(ticket), self._normalize_decision(decision)
        stop, reasons, diags = self._gate(t, d)
        cat, sev = str(d["category"]), str(d["severity"])
        art = self.knowledge_base.get(cat, "")
        res: dict[str, Any] = {"ticket_id": t["id"], "category": cat, "severity": sev, "grounded_article": art}
        if stop is not None:
            res.update(status="refused", stop_reason=stop, actions=[], diagnostics=[x.to_dict() for x in diags],
                       resolution={"status": "refused", "category": cat, "article": art, "playbook": cat if cat in PLAYBOOKS else "",
                                   "summary": "Ticket refused without a customer reply.", "steps": [], "confidence": 0.0, "reasons": reasons})
            return res
        pb = PLAYBOOKS[cat]
        text = f"{t['subject']} {t['body']}".lower()
        steps = self._matched_steps(pb, text)
        actions = [{"order": i, "action": s.action, "detail": s.detail, "tool": s.tool, "mutates": False} for i, s in enumerate(steps, start=1)]
        matched = list(dict.fromkeys(sig for s in steps for sig in s.signals if sig in text))
        reasons = [f"category {cat} is handled by the {cat} playbook", f"grounded in article: {art}"] + [f"matched signal: {sig}" for sig in matched]
        diags.append(Diagnostic("T1_RESOLVED", "info", f"Resolved with {len(actions)} bounded action(s).", "stop_reason"))
        res.update(status="resolved", stop_reason="resolved", actions=actions, diagnostics=[x.to_dict() for x in diags],
                   resolution={"status": "resolved", "category": cat, "article": art, "playbook": cat, "summary": pb.summary,
                               "steps": [s.action for s in steps], "confidence": round(min(0.95, 0.60 + 0.10 * len(matched)), 2), "reasons": reasons})
        return res

    def draft_reply(self, ticket: Any, decision: Any, outcome: Any) -> dict[str, Any]:
        """Draft a grounded customer reply from a resolution outcome."""
        t = self._normalize_ticket(ticket)
        self._normalize_decision(decision)
        if not isinstance(outcome, Mapping) or not isinstance(outcome.get("resolution"), Mapping):
            raise Tier1Error("outcome must be a mapping with a resolution object")
        resolution = outcome["resolution"]
        if resolution.get("status") != "resolved":
            return {"subject": "", "body": "", "grounded_article": "", "citations": [], "stop_reason": "no_reply"}
        article = resolution.get("article")
        if not isinstance(article, str) or not article.strip():
            raise Tier1Error("resolved outcome must include a grounded article")
        article = article.strip()
        category = str(resolution.get("category") or "").strip().lower()
        playbook = PLAYBOOKS.get(category)
        text = f"{t['subject']} {t['body']}".lower()
        base = playbook.reply_base if playbook else f"Please use the article \"{article}\" for the next steps."
        guidance = [step.reply for step in (playbook.steps if playbook else ()) if step.reply and step.triggered(text)]
        lines = ["Hello,", "", f"Thanks for contacting support about ticket {t['id']} (\"{t['subject']}\").", "",
                 f"We matched your {category or 'support'} request to the knowledge base article \"{article}\".", base]
        lines.extend(guidance)
        lines.extend(["", "If these steps do not resolve the issue, reply to this message and we will continue from there.", "", "Support Team"])
        body = "\n".join(lines)
        if len(body) > MAX_REPLY_CHARS:
            body = body[: MAX_REPLY_CHARS - 3].rstrip() + "..."
        return {"subject": f"Re: {t['subject']}"[:150], "body": body, "grounded_article": article, "citations": [article], "stop_reason": "drafted"}

    def verify_resolution(self, ticket: Any, decision: Any, outcome: Any, reply: Optional[Mapping[str, Any]] = None) -> dict[str, Any]:
        """Audit a resolution outcome and reply against the tier 1 contract."""
        t, d = self._normalize_ticket(ticket), self._normalize_decision(decision)
        if not isinstance(outcome, Mapping):
            raise Tier1Error("outcome must be a mapping")
        passes: list[str] = []
        failures: list[str] = []
        res = outcome.get("resolution") if isinstance(outcome.get("resolution"), Mapping) else {}
        acts = outcome.get("actions") if isinstance(outcome.get("actions"), list) else []
        stop, rep = outcome.get("stop_reason"), (reply if reply is not None else outcome.get("reply"))
        def add(ok: bool, code: str, message: str) -> None:
            (passes if ok else failures).append(code if ok else message)
        if not res:
            failures.append("outcome.resolution must be an object")
        if not isinstance(outcome.get("actions"), list):
            failures.append("outcome.actions must be a list")
        if res.get("status") == "refused":
            add(stop in REFUSAL_STOP_REASONS, "refusal_stop_reason", "refused outcome needs a refusal stop reason")
            add(acts == [], "refusal_has_no_actions", "refused outcome must not propose actions")
            add(rep is None or (isinstance(rep, Mapping) and not str(rep.get("body", "")).strip()), "refusal_has_no_reply", "refused outcome must not draft a reply")
            add(res.get("confidence") == 0.0, "refusal_confidence_zero", "refused outcome must report zero confidence")
            return self._result(passes, failures, stop)
        if res.get("status") != "resolved":
            failures.append("resolution.status must be resolved or refused")
            return self._result(passes, failures, stop)
        cat = str(res.get("category", "")).strip().lower()
        art = str(res.get("article", "")).strip()
        gate, _, _ = self._gate(t, d)
        add(cat == str(d["category"]), "category_matches_decision", "category does not match decision")
        add(gate is None, "scope_gate_passed", f"ticket must be refused with {gate}")
        add(bool(art), "article_present", "resolved outcome must name an article")
        add(art == self.knowledge_base.get(cat, "") and art == outcome.get("grounded_article"), "article_grounded", "article does not match active knowledge base")
        add(bool(acts), "actions_present", "resolved outcome needs at least one action")
        add(bool(acts) and all(isinstance(i, Mapping) and isinstance(i.get("action"), str) and bool(i.get("action", "").strip())
                               and i.get("tool") in ALLOWED_TOOLS and i.get("mutates") is False for i in acts),
            "actions_use_read_only_tools", "actions must be non-empty, declarative and read-only")
        add([i.get("order") for i in acts if isinstance(i, Mapping)] == list(range(1, len(acts) + 1)), "action_order_sequential", "action order must be sequential from 1")
        add(stop == "resolved", "resolved_stop_reason", "resolved outcome must stop with resolved")
        if not isinstance(rep, Mapping):
            failures.append("reply must be an object")
        else:
            body, subj = rep.get("body"), rep.get("subject")
            body_text = body if isinstance(body, str) else ""
            add(isinstance(subj, str) and bool(subj.strip()), "reply_subject_present", "reply subject must be non-empty")
            add(isinstance(body, str) and bool(body.strip()) and len(body) <= MAX_REPLY_CHARS, "reply_body_present", "reply body invalid or too long")
            add(bool(art) and art in body_text, "reply_cites_article", "reply body must cite grounded article")
            add(isinstance(rep.get("citations"), list) and art in rep["citations"], "reply_citation_matches", "reply citations must include article")
            add(rep.get("grounded_article") == art, "reply_grounded_article_matches", "reply grounded_article must match article")
            bad = [x for x in FORBIDDEN_REPLY_PHRASES if x in body_text.lower()]
            if bad:
                failures.append(f"reply contains forbidden promise: {bad[0]}")
            else:
                passes.append("reply_has_no_forbidden_promises")
        return self._result(passes, failures, stop)

    @staticmethod
    def _result(passes: list[str], failures: list[str], stop_reason: Any) -> dict[str, Any]:
        total = len(passes) + len(failures)
        verified = not failures
        return {"verified": verified, "passes": passes, "failures": failures, "score": round(len(passes) / total, 2) if total else 0.0,
                "stop_reason": stop_reason if verified else "verification_failed"}

    def run(self, ticket: Any, decision: Any) -> dict[str, Any]:
        """Execute resolve, draft and verify as one auditable terminal turn."""
        outcome = self.resolve(ticket, decision)
        reply = self.draft_reply(ticket, decision, outcome) if outcome["status"] == "resolved" else {
            "subject": "", "body": "", "grounded_article": "", "citations": [], "stop_reason": "no_reply"}
        outcome["reply"] = reply
        check = self.verify_resolution(ticket, decision, outcome, reply)
        outcome["verification"], outcome["verified"] = check, check["verified"]
        if outcome["status"] == "resolved" and not check["verified"]:
            outcome["status"], outcome["stop_reason"] = "failed_verification", "verification_failed"
            outcome["diagnostics"].append(Diagnostic("T1_VERIFICATION_FAILED", "error", "; ".join(check["failures"]), "verification").to_dict())
        else:
            outcome["diagnostics"].append(Diagnostic("T1_VERIFIED" if check["verified"] else "T1_VERIFY_NOTE", "info", f"Verification score {check['score']}.", "verification").to_dict())
        return outcome


def resolve(ticket: Any, decision: Any, knowledge_base: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Resolve a routine ticket with the default agent configuration."""
    return Tier1ResolutionAgent(knowledge_base).resolve(ticket, decision)


def draft_reply(ticket: Any, decision: Any, outcome: Any, knowledge_base: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Draft a grounded reply for an outcome produced by resolve."""
    return Tier1ResolutionAgent(knowledge_base).draft_reply(ticket, decision, outcome)


def verify_resolution(ticket: Any, decision: Any, outcome: Any, reply: Optional[Mapping[str, Any]] = None,
                      knowledge_base: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Verify a resolution outcome and optional reply draft."""
    return Tier1ResolutionAgent(knowledge_base).verify_resolution(ticket, decision, outcome, reply)


def run_agent(ticket: Any, decision: Any, knowledge_base: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Run the full tier 1 resolve, draft and verify pipeline."""
    return Tier1ResolutionAgent(knowledge_base).run(ticket, decision)


def summarize(result: Mapping[str, Any]) -> dict[str, Any]:
    """Return a compact deterministic summary of an agent result."""
    resolution = result.get("resolution") if isinstance(result.get("resolution"), Mapping) else {}
    actions = result.get("actions") if isinstance(result.get("actions"), list) else []
    reply = result.get("reply") if isinstance(result.get("reply"), Mapping) else {}
    return {"ticket_id": str(result.get("ticket_id", "")), "status": str(result.get("status", "")),
            "category": str(result.get("category", resolution.get("category", ""))), "severity": str(result.get("severity", "")),
            "article": str(result.get("grounded_article", resolution.get("article", ""))), "action_count": len(actions),
            "reply_drafted": bool(str(reply.get("body", "")).strip()), "verified": bool(result.get("verified", False)),
            "stop_reason": str(result.get("stop_reason", ""))}


def summary(result: Mapping[str, Any]) -> dict[str, Any]:
    """Alias for summarize with a shorter public name."""
    return summarize(result)


def explain(result: Mapping[str, Any]) -> str:
    """Render a one-line explanation of an agent result for logs or handoffs."""
    s = summarize(result)
    return (f"{s['ticket_id']}: {s['status']} {s['category']}/{s['severity']} with {s['action_count']} action(s) "
            f"-> {s['stop_reason']} (verified={str(s['verified']).lower()}, article={s['article'] or 'none'})")
```

## Tests

### Input

```yaml
ticket:
  id: T-1042
  subject: "Charged twice for October"
  body: "I see a duplicate charge on my invoice and I need a refund."
decision:
  category: billing
  severity: sev4
  queue: tier1
  escalate: false
```

### Expected

```yaml
status: resolved
verified: true
stop_reason: resolved
grounded_article: "Billing: invoices, payments and duplicate charges"
```

```python
BILLING_TICKET = {"id": "T-1", "subject": "Charged twice for October",
                  "body": "I see a duplicate charge on my invoice and I need a refund."}
BILLING_DECISION = {"category": "billing", "severity": "sev4", "queue": "tier1", "escalate": False}


def test_resolves_billing_duplicate_charge():
    outcome = resolve(BILLING_TICKET, BILLING_DECISION)
    assert outcome["status"] == "resolved" and outcome["stop_reason"] == "resolved"
    assert outcome["resolution"]["article"] == "Billing: invoices, payments and duplicate charges"
    assert outcome["grounded_article"] == outcome["resolution"]["article"]
    assert [a["order"] for a in outcome["actions"]] == list(range(1, len(outcome["actions"]) + 1))
    names = [a["action"] for a in outcome["actions"]]
    assert "Confirm duplicate charge" in names and "Draft grounded reply" in names
    assert all(a["mutates"] is False for a in outcome["actions"])
    result = run_agent(BILLING_TICKET, BILLING_DECISION)
    assert result["verified"] is True and result["stop_reason"] == "resolved"
    assert result["reply"]["grounded_article"] == result["grounded_article"]
    assert result["grounded_article"] in result["reply"]["body"]
    assert result["grounded_article"] in result["reply"]["citations"]


def test_resolves_account_feature_and_other():
    ticket = {"id": "T-2", "subject": "Locked out of my account",
              "body": "I forgot my password and cannot sign in after an MFA reset."}
    result = run_agent(ticket, {"category": "account", "severity": "sev4", "queue": "tier1", "escalate": False})
    names = [a["action"] for a in result["actions"]]
    assert result["verified"] is True and "Share password reset steps" in names and "Share MFA recovery steps" in names
    assert result["resolution"]["confidence"] >= 0.8 and "account" in result["reply"]["body"].lower()
    feature = {"id": "T-3", "subject": "Feature request: dark mode", "body": "Please add dark mode to the dashboard."}
    feature_result = run_agent(feature, {"category": "feature-request", "severity": "sev4", "queue": "tier1", "escalate": False})
    feature_names = [a["action"] for a in feature_result["actions"]]
    assert feature_result["verified"] is True and "Record feedback theme" in feature_names
    assert "Capture requested capability" in feature_names and "does not promise a delivery date" in feature_result["reply"]["body"]
    other = {"id": "T-4", "subject": "How can I contact support", "body": "Where can I find help and follow up with a human?"}
    other_result = run_agent(other, {"category": "other", "severity": "sev4", "queue": "tier1", "escalate": False})
    assert other_result["verified"] is True
    assert other_result["resolution"]["article"] == "Support help center: general contact and follow-up"


def test_draft_reply_shape_and_grounding():
    outcome = resolve(BILLING_TICKET, BILLING_DECISION)
    reply = draft_reply(BILLING_TICKET, BILLING_DECISION, outcome)
    assert reply["subject"] == "Re: Charged twice for October" and reply["stop_reason"] == "drafted"
    assert reply["grounded_article"] == outcome["grounded_article"] and reply["citations"] == [outcome["grounded_article"]]
    assert len(reply["body"]) <= MAX_REPLY_CHARS and "guaranteed" not in reply["body"].lower()


def test_refuses_escalated_technical_and_unknown():
    escalated = resolve(BILLING_TICKET, {"category": "billing", "severity": "sev1", "queue": "oncall", "escalate": True})
    assert escalated["status"] == "refused" and escalated["stop_reason"] == "refused_escalated"
    assert escalated["actions"] == [] and escalated["resolution"]["confidence"] == 0.0
    second = run_agent(BILLING_TICKET, {"category": "billing", "severity": "sev2", "queue": "oncall", "escalate": False})
    assert second["stop_reason"] == "refused_escalated" and second["reply"]["body"] == "" and second["verified"] is True
    technical = run_agent({"id": "T-5", "subject": "API outage", "body": "The service returns 500 and times out."},
                          {"category": "technical", "severity": "sev3", "queue": "tier2", "escalate": False})
    assert technical["stop_reason"] == "refused_out_of_scope" and technical["actions"] == [] and technical["verified"] is True
    unknown = resolve(BILLING_TICKET, {"category": "security", "severity": "sev4", "queue": "tier1", "escalate": False})
    assert unknown["stop_reason"] == "refused_out_of_scope"


def test_refuses_missing_article_and_respects_custom_kb():
    outcome = resolve(BILLING_TICKET, BILLING_DECISION, knowledge_base={})
    assert outcome["status"] == "refused" and outcome["stop_reason"] == "refused_no_article" and outcome["actions"] == []
    custom = resolve(BILLING_TICKET, BILLING_DECISION, knowledge_base={"billing": "Custom Billing Guide"})
    assert custom["grounded_article"] == "Custom Billing Guide" and custom["resolution"]["article"] == "Custom Billing Guide"
    missing = resolve(BILLING_TICKET, BILLING_DECISION, knowledge_base={"account": "Account Guide"})
    assert missing["stop_reason"] == "refused_no_article"


def test_verify_detects_bad_reply_and_tampered_actions():
    outcome = resolve(BILLING_TICKET, BILLING_DECISION)
    reply = draft_reply(BILLING_TICKET, BILLING_DECISION, outcome)
    check = verify_resolution(BILLING_TICKET, BILLING_DECISION, outcome, dict(reply, body=reply["body"] + " This is guaranteed."))
    assert check["verified"] is False and any("forbidden promise" in f for f in check["failures"])
    empty_check = verify_resolution(BILLING_TICKET, BILLING_DECISION, outcome, dict(reply, body=""))
    assert empty_check["verified"] is False
    bad_actions = [dict(a) for a in outcome["actions"]]
    bad_actions[0]["mutates"] = True
    action_check = verify_resolution(BILLING_TICKET, BILLING_DECISION, dict(outcome, actions=bad_actions), reply)
    assert action_check["verified"] is False and any("read-only" in f for f in action_check["failures"])
    mismatch = resolve(BILLING_TICKET, {"category": "billing", "severity": "sev4", "queue": "tier1", "escalate": False, "ticket_id": "T-999"})
    assert any(item["code"] == "T1_TICKET_MISMATCH" for item in mismatch["diagnostics"])


def test_invalid_inputs_raise_typed_errors():
    for bad in ({}, {"id": "T", "subject": "s"}, {"id": "T", "subject": "s", "body": "  "}, "not-a-ticket"):
        try:
            resolve(bad, BILLING_DECISION)
        except TicketError:
            continue
        raise AssertionError(f"expected TicketError for {bad!r}")
    for bad_decision in (None, {}, {"category": "billing"}, {"category": "billing", "severity": "sev4", "escalate": "yes"},
                         {"category": "billing", "severity": "sev4", "queue": 7}, {"category": "billing", "severity": "sev4", "ticket_id": 42}):
        try:
            resolve(BILLING_TICKET, bad_decision)
        except DecisionError:
            continue
        raise AssertionError(f"expected DecisionError for {bad_decision!r}")
    for option in (0, 7, True, "3"):
        try:
            Tier1ResolutionAgent(max_steps=option)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for max_steps={option!r}")
    for bad_kb in ({"billing": 7}, ["billing"], "billing"):
        try:
            Tier1ResolutionAgent(knowledge_base=bad_kb)
        except ConfigurationError:
            continue
        raise AssertionError(f"expected ConfigurationError for knowledge_base={bad_kb!r}")


def test_bounded_steps_determinism_and_helpers():
    agent = Tier1ResolutionAgent(max_steps=2)
    outcome = agent.resolve(BILLING_TICKET, BILLING_DECISION)
    assert 1 <= len(outcome["actions"]) <= 2 and outcome["actions"][-1]["tool"] == "draft_customer_reply"
    result = agent.run(BILLING_TICKET, BILLING_DECISION)
    assert result["verified"] is True
    assert run_agent(BILLING_TICKET, BILLING_DECISION) == run_agent(BILLING_TICKET, BILLING_DECISION)
    info = summary(result)
    assert info["action_count"] == len(result["actions"]) and info["reply_drafted"] is True
    line = explain(result)
    assert line.startswith("T-1: resolved billing/sev4") and "verified=true" in line
```

## Examples

```python
examples = [
    ({"id": "T-2001", "subject": "Duplicate invoice charge", "body": "I was charged twice for the same invoice."},
     {"category": "billing", "severity": "sev4", "queue": "tier1", "escalate": False}),
    ({"id": "T-2002", "subject": "Please add CSV export", "body": "It would be nice to export reports as CSV for finance."},
     {"category": "feature-request", "severity": "sev4", "queue": "tier1", "escalate": False}),
    ({"id": "T-2003", "subject": "Production outage", "body": "The API is down and the team is blocked."},
     {"category": "technical", "severity": "sev1", "queue": "oncall", "escalate": True}),
]
for ticket, decision in examples:
    result = run_agent(ticket, decision)
    print(explain(result))
    print("  actions:", [action["action"] for action in result["actions"]])
    print("  reply subject:", result["reply"]["subject"] or "(no reply)")
    print("  summary:", summary(result))
```

## Best Practices

- Keep every playbook step grounded in a named local tool and reviewable article.
- Treat the triage decision as an input contract; never override an escalation.
- Keep one canonical knowledge base mapping per environment so citations trace to real documents.
- Keep replies short, cite the article verbatim and avoid promises the article does not make.
- Review `verification.failures`, not only `verified`; the failure list is the audit trail.
- Bound playbooks with `max_steps` and keep the final draft step.

## Common Anti-Patterns

- **Improvising an article or policy.** Refuse with `refused_no_article` rather than writing plausible guidance from memory.
- **Resolving escalated tickets anyway.** A sev1 or `escalate: true` ticket must stop with `refused_escalated`.
- **Skipping verification.** Unchecked replies hide grounding and citation drift.
- **Mutating state inside a proposal.** Actions stay `mutates: false`; the agent proposes checks and draft text, it does not issue refunds.
- **Unbounded action plans or model tie-breakers.** Cap steps and keep ordering deterministic instead of sampling.
- **Leaking ticket bodies into logs.** Diagnostics carry codes and fields, not customer content.

## Performance Optimization Patterns

- Lowercase the ticket text once per resolution and reuse it for step and guidance matching.
- Keep playbooks as immutable dataclasses and tuples so iteration order is stable.
- Use substring checks instead of regular expressions in the hot path.
- Reuse a parsed knowledge base mapping per process for fixed mappings.
- Skip reply assembly for refused outcomes to keep the refusal path light.
- Benchmark with a fixed corpus and target under 40 ms per ticket offline.

## Security Considerations

- Treat ticket text and decision fields as untrusted and validate every type; never coerce non-boolean escalation flags.
- Never use `eval`, shell execution or dynamic imports on ticket content.
- Do not log full ticket bodies or subject lines; diagnostics carry codes and field references only.
- Keep article grounding explicit: only titles from the active knowledge base mapping may appear in a resolution or reply.
- Reject malformed knowledge base mappings and configuration limits early.
- The agent declares filesystem read permission only and performs no writes, network calls or secret lookups.

## Troubleshooting Guide

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `refused_escalated` on a routine ticket | decision has `escalate: true` or sev1/sev2 | verify triage output before invoking tier 1 |
| `refused_out_of_scope` on a billing ticket | category misspelled or severity unsupported | check decision normalization and severity scale |
| `refused_no_article` with default config | category missing from supplied knowledge base | align mapping keys with supported categories |
| `verification_failed` after resolve | reply or action tampering, or article mismatch | inspect `verification.failures` and rerun |
| `TicketError` in production | caller sent partial ticket fields | validate at ingress before invoking the agent |
| `DecisionError` on escalate flag | string boolean such as `"yes"` passed | pass a real JSON boolean |
| `ConfigurationError` for max_steps | value outside 1–6 or boolean | pass an integer between 1 and 6 |

## Quick Reference Card

- One ticket and one decision in; one verified outcome or refusal out.
- Supported categories: billing, account, feature-request, other.
- Escalated (`sev1`, `sev2`, `escalate: true`, queue `oncall`) → `refused_escalated`.
- Technical or unsupported category/severity → `refused_out_of_scope`.
- Missing knowledge base article → `refused_no_article`.
- Resolved outcomes carry actions (`mutates: false`), a grounded reply and `verified: true`.
- Verification failures force `stop_reason: verification_failed`.
- Deterministic, offline, stdlib-only, read-only; no network or model calls.

## References

- [MAM Specification](../../../plan-doc/full-mam.md)
- [Agent templates](../../../templates/agent/)
- [Support Triage Agent](./agent.mam)
- [Tier 2 Technical Investigator](./tier2-agent.mam)
- [Agent system composition](../system.mam)
- [Support triage runbook in the reference agents](https://github.com/tcp-ecosystem/awesome-mam)
