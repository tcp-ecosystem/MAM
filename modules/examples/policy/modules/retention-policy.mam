---
# MAM Metadata
id: example-retention-policy
name: Data Retention Policy
version: 2.0.0
type: policy

author: MAM Team

description: >
  Deterministic records-retention policy that classifies records, computes
  retention deadlines and TTLs from an injected clock, evaluates legal holds
  and disposal eligibility, and produces auditable retention reports with
  structured diagnostics and no side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - policy
  - retention
  - compliance

dependencies: []

capabilities:
  - classify_record
  - retention_deadline
  - assess_disposal
  - audit_retention

permissions:
  filesystem:
    - read
---

# Data Retention Policy

## Purpose

Data Retention Policy answers two operational questions before a storage or
privacy job touches a record: how long must this record be kept, and may it be
disposed of now? It is a policy, not a deletion worker. It never deletes,
moves, or rewrites data and it never reads wall-clock time. Every decision is
computed from the supplied record, the declared retention catalogue, and an
injected zero-argument clock, so the same inputs always produce the same
verdict and the same audit trail.

The policy classifies a record into a governed category such as
`support_ticket` or `financial_record`. Each category fixes a retention period
in days, a disposal action (`purge`, `anonymize`, `delete`, or `archive`), and
a sensitivity label. Records on legal hold are never eligible for disposal,
even after their retention deadline has passed. Unknown categories are never
guessed: they are routed to manual review with an explicit diagnostic so a new
data class cannot be silently deleted by an old rule.

The module exposes four capabilities: `classify_record`, `retention_deadline`,
`assess_disposal`, and `audit_retention`. All returned dictionaries are fresh
values; callers may mutate them without affecting later evaluations. The
implementation is offline, standard-library only, and free of environment
reads, filesystem writes, and global mutable state. `FakeClock` is included so
examples and tests can advance time deterministically.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| record | object | Yes | Mapping with `id`, `category`, `created_at`, and optional `legal_hold` |
| record.id | string | Yes | Non-empty identifier up to 128 characters, no NUL |
| record.category | string | Yes | Catalogue category, matched case-insensitively with `-` and spaces folded to `_` |
| record.created_at | number | Yes for deadline and disposal | Finite non-negative epoch seconds when the record was created |
| record.legal_hold | boolean | No | When true, disposal is blocked regardless of elapsed time; defaults to false |
| clock | function | Yes | Zero-argument callable returning finite epoch seconds |
| records | array | Yes for audit | Sequence of record mappings, at most 10,000 entries |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| known | boolean | True when the category exists in the retention catalogue |
| retention_days | integer | Calendar-day retention period for the category, `0` when unknown |
| disposal_action | string | `purge`, `anonymize`, `delete`, `archive`, or `review` |
| deadline | number or null | Absolute epoch second when retention ends, null when unclassified |
| ttl_seconds | number or null | Seconds remaining until `deadline`, clamped at zero |
| expired | boolean | True when the clock is at or past the retention deadline |
| status | string | `active`, `expired`, `held`, or `unclassified` |
| decision | string | Disposal verdict: `retain`, `hold`, `dispose`, or `review` |
| eligible | boolean | True only when the record may be disposed of at this clock value |
| action | string | Concrete disposal action to perform, or `none` / `review` |
| reasons | array | Ordered human-readable explanation of the verdict |
| diagnostics | array | Ordered machine-readable tags for logs and audit summaries |
| items | array | Per-record assessments in input order for `audit_retention` |
| decision_counts | object | Counts of `retain`, `hold`, `dispose`, and `review` decisions |

## Capabilities

### classify_record

Validate a record envelope and map its declared category onto the retention
catalogue. The returned dictionary reports the normalized category, whether it
is known, the retention period, the disposal action, the sensitivity label,
and the legal-hold flag. Unknown categories return `known=false` and route to
`review`; malformed envelope fields raise `TypeError` or `ValueError`.

### retention_deadline

Read the injected clock exactly once and compute the absolute epoch deadline
`created_at + retention_days * 86400`. Return remaining TTL, overdue seconds,
expiry boundary, and a status that distinguishes active, expired, held, and
unclassified records. A deadline equal to the clock value is already expired.

### assess_disposal

Combine classification, deadline, legal hold, and clock checks into a single
disposal verdict. Legal holds block disposal with `decision=hold`; active
retention periods return `retain`; elapsed deadlines return `dispose` with the
category action; future-dated or unknown records return `review`. Every
verdict carries ordered reasons and diagnostics.

### audit_retention

Evaluate a bounded list of records against one clock reading and return a
deterministic report with per-record assessments, decision/action/category
counts, eligible count, held count, and diagnostics. Malformed entries are
reported as `review` instead of aborting the whole audit; the input list is
never mutated.

## Rules

- The retention catalogue is fixed and versioned in code: `ephemeral_session`
  keeps 1 day and is purged, `operational_log` keeps 30 days and is purged,
  `marketing_contact` keeps 180 days and is deleted, `support_ticket` keeps
  365 days and is anonymized, `customer_profile` keeps 730 days and is deleted,
  `security_event` keeps 1,095 days and is archived, `financial_record` keeps
  2,555 days and is archived, and `legal_matter` keeps 3,650 days and is
  reviewed.
- Categories are normalized by trimming surrounding whitespace, lowercasing,
  and replacing hyphens and spaces with underscores. Unknown categories are
  never mapped to a default retention period.
- `record.id` must be a non-empty string of at most 128 characters with no NUL;
  `record.category` must be a non-empty string of at most 64 characters.
- `record.created_at` must be a finite, non-boolean number greater than or
  equal to zero for `retention_deadline` and `assess_disposal`.
- `record.legal_hold` defaults to false and must be a boolean when supplied.
- Expiry is inclusive: a record is expired when `now >= deadline`; exactly at
  the deadline it is eligible for disposal unless held.
- Legal hold always overrides expiry: held records retain `expired=true` when
  the deadline has passed but `decision=hold`, `eligible=false`, and
  `action=none`.
- A record whose `created_at` is later than the injected clock is never
  disposed of; it returns `decision=review` with `clock_before_creation`.
- Each public call reads the injected clock at most once; `audit_retention`
  reads it exactly once for the whole batch so every item shares one instant.
- `audit_retention` accepts sequences of at most 10,000 records. Malformed
  entries become `review` items with an `invalid_record` diagnostic; they do
  not stop valid entries from being audited.
- All functions are pure with respect to inputs, return fresh dictionaries and
  lists, and perform no network, filesystem, environment, or global mutation.

## Workflow

```mermaid
flowchart TD
    A[record and clock] --> B{record envelope valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C[classify category]
    C --> D{category known}
    D -->|no| E[review unknown category]
    D -->|yes| F{created_at valid}
    F -->|no| X
    F -->|yes| G[read injected clock once]
    G --> H[compute deadline created_at plus days]
    H --> I{legal hold true}
    I -->|yes| J[decision hold eligible false]
    I -->|no| K{created_at after now}
    K -->|yes| L[decision review future record]
    K -->|no| M{now at or past deadline}
    M -->|no| N[decision retain action none]
    M -->|yes| O[decision dispose with category action]
    E --> P[return structured verdict and diagnostics]
    J --> P
    L --> P
    N --> P
    O --> P
    Q[audit_retention batch] --> R[read clock once]
    R --> S[evaluate each entry or record review on invalid]
    S --> T[aggregate counts and return report]
```

## Python

```python
"""Deterministic data retention policy evaluation (stdlib only)."""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

SECONDS_PER_DAY = 86_400.0
MAX_RECORD_ID_LENGTH = 128
MAX_CATEGORY_LENGTH = 64
MAX_AUDIT_RECORDS = 10_000

DISPOSAL_ACTIONS = ("purge", "anonymize", "delete", "archive", "review")
SENSITIVITIES = ("public", "internal", "confidential", "restricted")


@dataclass(frozen=True, slots=True)
class RetentionRule:
    """Immutable catalogue entry describing how one category is retained."""

    category: str
    retention_days: int
    disposal_action: str
    sensitivity: str
    description: str


CATEGORY_POLICIES: dict[str, RetentionRule] = {
    "ephemeral_session": RetentionRule(
        "ephemeral_session", 1, "purge", "internal",
        "Short-lived session state discarded after one day",
    ),
    "operational_log": RetentionRule(
        "operational_log", 30, "purge", "internal",
        "Routine service logs kept for thirty days",
    ),
    "marketing_contact": RetentionRule(
        "marketing_contact", 180, "delete", "confidential",
        "Marketing contact preferences kept for six months",
    ),
    "support_ticket": RetentionRule(
        "support_ticket", 365, "anonymize", "confidential",
        "Support conversations anonymized after one year",
    ),
    "customer_profile": RetentionRule(
        "customer_profile", 730, "delete", "confidential",
        "Customer profile data removed after two years",
    ),
    "security_event": RetentionRule(
        "security_event", 1_095, "archive", "restricted",
        "Security event evidence archived for three years",
    ),
    "financial_record": RetentionRule(
        "financial_record", 2_555, "archive", "restricted",
        "Financial records archived for seven years",
    ),
    "legal_matter": RetentionRule(
        "legal_matter", 3_650, "review", "restricted",
        "Legal matter files reviewed after ten years",
    ),
}


class FakeClock:
    """Deterministic callable clock for tests and examples."""

    def __init__(self, start: float = 0.0) -> None:
        if isinstance(start, bool) or not isinstance(start, (int, float)):
            raise TypeError("start must be a number")
        value = float(start)
        if not math.isfinite(value):
            raise ValueError("start must be finite")
        self._now = value

    def __call__(self) -> float:
        return self._now

    def advance(self, seconds: float) -> float:
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
            raise TypeError("seconds must be a number")
        delta = float(seconds)
        if not math.isfinite(delta):
            raise ValueError("seconds must be finite")
        if delta < 0.0:
            raise ValueError("seconds must be non-negative")
        self._now += delta
        return self._now


def _read_clock(clock: Any) -> float:
    if not callable(clock):
        raise TypeError("clock must be callable")
    value = clock()
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError("clock must return a number")
    numeric = float(value)
    if not math.isfinite(numeric):
        raise ValueError("clock must return a finite number")
    return numeric


def _validate_record_id(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("record.id must be a string")
    if value.strip() == "":
        raise ValueError("record.id must be non-empty")
    if "\x00" in value:
        raise ValueError("record.id must not contain NUL characters")
    if len(value) > MAX_RECORD_ID_LENGTH:
        raise ValueError(f"record.id must be at most {MAX_RECORD_ID_LENGTH} characters")
    return value


def _validate_category(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("record.category must be a string")
    if value.strip() == "":
        raise ValueError("record.category must be non-empty")
    if "\x00" in value:
        raise ValueError("record.category must not contain NUL characters")
    if len(value) > MAX_CATEGORY_LENGTH:
        raise ValueError(f"record.category must be at most {MAX_CATEGORY_LENGTH} characters")
    return value.strip().lower().replace("-", "_").replace(" ", "_")


def _validate_created_at(value: Any) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError("record.created_at must be a number")
    created = float(value)
    if not math.isfinite(created):
        raise ValueError("record.created_at must be finite")
    if created < 0.0:
        raise ValueError("record.created_at must be non-negative")
    return created


def _validate_legal_hold(value: Any) -> bool:
    if not isinstance(value, bool):
        raise TypeError("record.legal_hold must be a boolean")
    return value


def _envelope(record: Any) -> tuple[str, str, bool]:
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    record_id = _validate_record_id(record.get("id"))
    category = _validate_category(record.get("category"))
    legal_hold = _validate_legal_hold(record.get("legal_hold", False))
    return record_id, category, legal_hold


def classify_record(record: Mapping[str, Any]) -> dict[str, Any]:
    """Classify a record against the fixed retention catalogue."""
    record_id, category, legal_hold = _envelope(record)
    rule = CATEGORY_POLICIES.get(category)
    if rule is None:
        return {
            "record_id": record_id,
            "declared_category": record.get("category"),
            "category": category,
            "known": False,
            "retention_days": 0,
            "retention_seconds": 0.0,
            "disposal_action": "review",
            "sensitivity": "unknown",
            "legal_hold": legal_hold,
            "reasons": [f"category {category!r} is not in the retention catalogue"],
            "diagnostics": [f"unknown_category:{category}"],
        }
    return {
        "record_id": record_id,
        "declared_category": record.get("category"),
        "category": rule.category,
        "known": True,
        "retention_days": rule.retention_days,
        "retention_seconds": rule.retention_days * SECONDS_PER_DAY,
        "disposal_action": rule.disposal_action,
        "sensitivity": rule.sensitivity,
        "legal_hold": legal_hold,
        "reasons": [
            f"category {rule.category!r} retains for {rule.retention_days} days "
            f"then {rule.disposal_action}"
        ],
        "diagnostics": [f"classified:{rule.category}"],
    }


def _deadline_from(classification: Mapping[str, Any], created_at: float, now: float,
                   legal_hold: bool) -> dict[str, Any]:
    if not classification["known"]:
        return {
            "record_id": classification["record_id"],
            "category": classification["category"],
            "known": False,
            "created_at": created_at,
            "retention_days": 0,
            "retention_seconds": 0.0,
            "deadline": None,
            "ttl_seconds": None,
            "overdue_seconds": None,
            "expired": False,
            "legal_hold": legal_hold,
            "status": "unclassified",
            "evaluated_at": now,
            "reasons": ["unknown categories have no computed deadline"],
            "diagnostics": [
                f"unknown_category:{classification['category']}",
                "unclassified_deadline",
            ],
        }
    deadline = created_at + float(classification["retention_seconds"])
    expired = now >= deadline
    remaining = max(0.0, deadline - now)
    overdue = max(0.0, now - deadline)
    if legal_hold:
        status = "held"
        reasons = [
            f"legal hold is active; retention deadline {deadline} is not "
            "sufficient grounds for disposal"
        ]
    elif expired:
        status = "expired"
        reasons = [f"retention deadline {deadline} has elapsed by {overdue:.3f} seconds"]
    else:
        status = "active"
        reasons = [f"retention period is active with {remaining:.3f} seconds remaining"]
    diagnostics = [f"deadline:{deadline:.3f}", f"status:{status}"]
    if expired:
        diagnostics.append("deadline_elapsed")
    if legal_hold:
        diagnostics.append("legal_hold_active")
    return {
        "record_id": classification["record_id"],
        "category": classification["category"],
        "known": True,
        "created_at": created_at,
        "retention_days": classification["retention_days"],
        "retention_seconds": classification["retention_seconds"],
        "deadline": deadline,
        "ttl_seconds": remaining,
        "overdue_seconds": overdue,
        "expired": expired,
        "legal_hold": legal_hold,
        "status": status,
        "evaluated_at": now,
        "reasons": reasons,
        "diagnostics": diagnostics,
    }


def retention_deadline(record: Mapping[str, Any], clock: Callable[[], float]) -> dict[str, Any]:
    """Compute the absolute retention deadline and remaining TTL for a record."""
    classification = classify_record(record)
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    created_at = _validate_created_at(record.get("created_at"))
    now = _read_clock(clock)
    return _deadline_from(
        classification, created_at, now, bool(classification["legal_hold"])
    )


def _assess(record: Mapping[str, Any], now: float) -> dict[str, Any]:
    classification = classify_record(record)
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    created_at = _validate_created_at(record.get("created_at"))
    legal_hold = bool(classification["legal_hold"])
    deadline = _deadline_from(classification, created_at, now, legal_hold)
    base = {
        "record_id": classification["record_id"],
        "category": classification["category"],
        "known": classification["known"],
        "created_at": created_at,
        "deadline": deadline["deadline"],
        "ttl_seconds": deadline["ttl_seconds"],
        "overdue_seconds": deadline["overdue_seconds"],
        "expired": deadline["expired"],
        "legal_hold": legal_hold,
        "evaluated_at": now,
        "sensitivity": classification["sensitivity"],
    }
    if not classification["known"]:
        return {
            **base,
            "decision": "review",
            "eligible": False,
            "action": "review",
            "reasons": [
                f"category {classification['category']!r} is unclassified; "
                "manual review is required before disposal"
            ],
            "diagnostics": [
                f"unknown_category:{classification['category']}",
                "manual_review_required",
            ],
        }
    if created_at > now:
        return {
            **base,
            "decision": "review",
            "eligible": False,
            "action": "review",
            "reasons": [
                f"record created_at {created_at} is later than clock {now}; "
                "disposal is not evaluated on future-dated records"
            ],
            "diagnostics": ["clock_before_creation", "manual_review_required"],
        }
    if legal_hold:
        return {
            **base,
            "decision": "hold",
            "eligible": False,
            "action": "none",
            "reasons": [
                "legal hold is active; disposal is denied regardless of the "
                "retention deadline"
            ],
            "diagnostics": [
                f"category:{classification['category']}",
                "legal_hold_active",
                "disposal_blocked",
            ],
        }
    if not deadline["expired"]:
        return {
            **base,
            "decision": "retain",
            "eligible": False,
            "action": "none",
            "reasons": [
                f"retention period for {classification['category']!r} is active; "
                f"{deadline['ttl_seconds']:.3f} seconds remain until "
                f"{deadline['deadline']}"
            ],
            "diagnostics": [
                f"category:{classification['category']}",
                "retention_active",
            ],
        }
    action = classification["disposal_action"]
    return {
        **base,
        "decision": "dispose",
        "eligible": True,
        "action": action,
        "reasons": [
            f"retention deadline {deadline['deadline']} has elapsed; record is "
            f"eligible for {action}"
        ],
        "diagnostics": [
            f"category:{classification['category']}",
            "deadline_elapsed",
            f"disposal_due:{action}",
        ],
    }


def assess_disposal(record: Mapping[str, Any], clock: Callable[[], float]) -> dict[str, Any]:
    """Decide whether a record may be disposed of at the injected clock value."""
    classification = classify_record(record)
    if not isinstance(record, Mapping):
        raise TypeError("record must be a mapping")
    _validate_created_at(record.get("created_at"))
    now = _read_clock(clock)
    return _assess(record, now)


def audit_retention(records: Sequence[Mapping[str, Any]],
                    clock: Callable[[], float]) -> dict[str, Any]:
    """Audit a bounded batch of records using one injected clock reading."""
    if isinstance(records, (str, bytes, bytearray)) or not isinstance(records, Sequence):
        raise TypeError("records must be a sequence of mappings")
    if len(records) > MAX_AUDIT_RECORDS:
        raise ValueError(f"records must contain at most {MAX_AUDIT_RECORDS} entries")
    now = _read_clock(clock)
    items: list[dict[str, Any]] = []
    decision_counts = {name: 0 for name in ("retain", "hold", "dispose", "review")}
    action_counts: dict[str, int] = {}
    category_counts: dict[str, int] = {}
    held_ids: list[str] = []
    disposal_queue: list[dict[str, Any]] = []
    invalid_count = 0
    for index, record in enumerate(records):
        try:
            assessed = _assess(record, now)
            item = {"index": index, **assessed}
        except (TypeError, ValueError) as error:
            invalid_count += 1
            record_id = None
            if isinstance(record, Mapping) and isinstance(record.get("id"), str):
                record_id = record.get("id")
            item = {
                "index": index,
                "record_id": record_id,
                "category": "unknown",
                "known": False,
                "decision": "review",
                "eligible": False,
                "action": "review",
                "deadline": None,
                "ttl_seconds": None,
                "overdue_seconds": None,
                "expired": False,
                "legal_hold": False,
                "evaluated_at": now,
                "sensitivity": "unknown",
                "reasons": [f"record at index {index} is invalid: {error}"],
                "diagnostics": ["invalid_record", "manual_review_required"],
            }
        items.append(item)
        decision = item["decision"]
        decision_counts[decision] = decision_counts.get(decision, 0) + 1
        action = item["action"]
        action_counts[action] = action_counts.get(action, 0) + 1
        category = item["category"]
        category_counts[category] = category_counts.get(category, 0) + 1
        if item["decision"] == "hold" and item["record_id"] is not None:
            held_ids.append(item["record_id"])
        if item["eligible"]:
            disposal_queue.append({
                "index": index,
                "record_id": item["record_id"],
                "category": item["category"],
                "action": item["action"],
                "deadline": item["deadline"],
            })
    return {
        "evaluated_at": now,
        "total": len(items),
        "decision_counts": decision_counts,
        "action_counts": {key: action_counts[key] for key in sorted(action_counts)},
        "category_counts": {key: category_counts[key] for key in sorted(category_counts)},
        "eligible_count": len(disposal_queue),
        "held_count": len(held_ids),
        "held_ids": held_ids,
        "invalid_count": invalid_count,
        "disposal_queue": disposal_queue,
        "items": items,
        "reasons": [
            f"audited {len(items)} records at clock {now}: "
            f"{decision_counts['dispose']} eligible, {decision_counts['hold']} held, "
            f"{decision_counts['review']} review, {decision_counts['retain']} retained"
        ],
        "diagnostics": [
            f"audit_total:{len(items)}",
            f"audit_invalid:{invalid_count}",
            f"clock:{now:.3f}",
        ],
    }
```

## Tests

### Input

```yaml
record:
  id: r-100
  category: support_ticket
  created_at: 0
  legal_hold: false
clock: starts at 31_536_000 seconds (365 days)
```

### Expected

```yaml
known: true
decision: dispose
eligible: true
action: anonymize
status: expired in deadline result
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_classify_known_and_normalized_categories():
    result = classify_record({"id": "r-1", "category": "  Support-Ticket "})
    assert result["known"] is True
    assert result["category"] == "support_ticket"
    assert result["retention_days"] == 365
    assert result["retention_seconds"] == 365 * 86_400.0
    assert result["disposal_action"] == "anonymize"
    assert result["sensitivity"] == "confidential"
    assert result["diagnostics"] == ["classified:support_ticket"]
    assert result["reasons"]


def test_classify_unknown_category_routes_to_review():
    result = classify_record({"id": "r-2", "category": "unsorted_scans"})
    assert result["known"] is False
    assert result["retention_days"] == 0
    assert result["disposal_action"] == "review"
    assert result["sensitivity"] == "unknown"
    assert result["diagnostics"] == ["unknown_category:unsorted_scans"]
    verdict = assess_disposal(
        {"id": "r-2", "category": "unsorted_scans", "created_at": 0},
        FakeClock(10),
    )
    assert verdict["decision"] == "review"
    assert verdict["eligible"] is False
    assert verdict["action"] == "review"
    assert "manual_review_required" in verdict["diagnostics"]


def test_deadline_is_active_then_expired_at_exact_boundary():
    clock = FakeClock(1_000.0)
    record = {"id": "r-3", "category": "operational_log", "created_at": 1_000.0}
    active = retention_deadline(record, clock)
    assert active["deadline"] == 1_000.0 + 30 * 86_400.0
    assert active["ttl_seconds"] == 30 * 86_400.0
    assert active["expired"] is False
    assert active["status"] == "active"
    clock.advance(30 * 86_400.0 - 0.001)
    still_active = retention_deadline(record, clock)
    assert still_active["expired"] is False
    assert still_active["status"] == "active"
    clock.advance(0.001)
    at_deadline = retention_deadline(record, clock)
    assert at_deadline["expired"] is True
    assert at_deadline["status"] == "expired"
    assert at_deadline["ttl_seconds"] == 0.0
    assert at_deadline["overdue_seconds"] == 0.0
    verdict = assess_disposal(record, clock)
    assert verdict["decision"] == "dispose"
    assert verdict["eligible"] is True
    assert verdict["action"] == "purge"


def test_legal_hold_blocks_disposal_even_after_deadline():
    clock = FakeClock(0.0)
    record = {
        "id": "r-4",
        "category": "financial_record",
        "created_at": 0.0,
        "legal_hold": True,
    }
    clock.advance(10_000 * 86_400.0)
    deadline = retention_deadline(record, clock)
    assert deadline["expired"] is True
    assert deadline["status"] == "held"
    verdict = assess_disposal(record, clock)
    assert verdict["decision"] == "hold"
    assert verdict["eligible"] is False
    assert verdict["action"] == "none"
    assert verdict["expired"] is True
    assert "legal_hold_active" in verdict["diagnostics"]


def test_retain_before_deadline_and_future_record_review():
    clock = FakeClock(500.0)
    live = {"id": "r-5", "category": "customer_profile", "created_at": 500.0}
    verdict = assess_disposal(live, clock)
    assert verdict["decision"] == "retain"
    assert verdict["eligible"] is False
    assert verdict["action"] == "none"
    assert "retention_active" in verdict["diagnostics"]
    future = {"id": "r-6", "category": "customer_profile", "created_at": 900.0}
    future_verdict = assess_disposal(future, clock)
    assert future_verdict["decision"] == "review"
    assert future_verdict["eligible"] is False
    assert "clock_before_creation" in future_verdict["diagnostics"]


def test_each_public_operation_reads_clock_once():
    calls = []

    def clock():
        calls.append(1)
        return 86_400.0

    record = {"id": "r-7", "category": "ephemeral_session", "created_at": 0.0}
    retention_deadline(record, clock)
    assert len(calls) == 1
    assess_disposal(record, clock)
    assert len(calls) == 2
    audit_retention([record, record, record], clock)
    assert len(calls) == 3


def test_audit_report_counts_and_input_immutability():
    clock = FakeClock(2_000_000.0)
    records = [
        {"id": "a", "category": "operational_log", "created_at": 0.0},
        {"id": "b", "category": "support_ticket", "created_at": 0.0},
        {"id": "c", "category": "operational_log", "created_at": 0.0, "legal_hold": True},
        {"id": "d", "category": "mystery_data", "created_at": 0.0},
        {"id": "e", "category": "operational_log", "created_at": 3_000_000.0},
        {"id": "f", "category": "operational_log"},
        {"id": "g", "category": "ephemeral_session", "created_at": 0.0},
    ]
    snapshot = [dict(item) for item in records]
    report = audit_retention(records, clock)
    assert records == snapshot
    assert report["total"] == 7
    assert report["evaluated_at"] == 2_000_000.0
    assert report["decision_counts"] == {
        "retain": 2, "hold": 1, "dispose": 1, "review": 3,
    }
    assert report["eligible_count"] == 1
    assert report["held_count"] == 1
    assert report["held_ids"] == ["c"]
    assert report["invalid_count"] == 1
    assert report["disposal_queue"][0]["record_id"] == "g"
    assert report["action_counts"] == {"none": 3, "purge": 1, "review": 3}
    assert report["category_counts"]["operational_log"] == 3
    assert report["items"][5]["record_id"] == "f"
    assert report["items"][5]["decision"] == "review"
    assert report["items"][5]["diagnostics"][0] == "invalid_record"
    assert report["items"][6]["action"] == "purge"
    second = audit_retention(records, clock)
    assert second == report


def test_invalid_envelopes_clocks_and_records_are_rejected():
    record = {"id": "r-8", "category": "operational_log", "created_at": 0.0}
    expect_error(TypeError, lambda: classify_record([]))
    expect_error(TypeError, lambda: classify_record({"id": 1, "category": "x"}))
    expect_error(ValueError, lambda: classify_record({"id": "", "category": "x"}))
    expect_error(ValueError, lambda: classify_record({"id": "a\x00b", "category": "x"}))
    expect_error(ValueError, lambda: classify_record({"id": "x" * 129, "category": "x"}))
    expect_error(TypeError, lambda: classify_record({"id": "r", "category": 3}))
    expect_error(ValueError, lambda: classify_record({"id": "r", "category": "  "}))
    expect_error(TypeError, lambda: classify_record({"id": "r", "category": "x", "legal_hold": 1}))
    expect_error(TypeError, lambda: retention_deadline(record, "noon"))
    expect_error(TypeError, lambda: retention_deadline(record, lambda: "now"))
    expect_error(ValueError, lambda: retention_deadline(record, lambda: float("inf")))
    expect_error(ValueError, lambda: retention_deadline(record, lambda: float("nan")))
    for bad in (-1, float("inf"), float("nan"), True, "0"):
        expect_error((ValueError, TypeError),
                     lambda v=bad: retention_deadline({**record, "created_at": v}, FakeClock()))
    missing = {"id": "r-9", "category": "operational_log"}
    expect_error((TypeError, ValueError), lambda: assess_disposal(missing, FakeClock()))
    expect_error(TypeError, lambda: audit_retention("not-a-list", FakeClock()))
    expect_error(TypeError, lambda: audit_retention([record], None))
    expect_error(TypeError, lambda: FakeClock(True))
    expect_error(ValueError, lambda: FakeClock(float("inf")))
    expect_error(TypeError, lambda: FakeClock().advance("1"))
    expect_error(ValueError, lambda: FakeClock().advance(-1))


TESTS = [
    test_classify_known_and_normalized_categories,
    test_classify_unknown_category_routes_to_review,
    test_deadline_is_active_then_expired_at_exact_boundary,
    test_legal_hold_blocks_disposal_even_after_deadline,
    test_retain_before_deadline_and_future_record_review,
    test_each_public_operation_reads_clock_once,
    test_audit_report_counts_and_input_immutability,
    test_invalid_envelopes_clocks_and_records_are_rejected,
]


def _run_tests():
    for test in TESTS:
        test()
        print(f"PASS {test.__name__}")
    print(f"PASS {len(TESTS)} retention policy tests")


_run_tests()
```

## Examples

```python
clock = FakeClock(1_700_000_000.0)
records = [
    {"id": "session-1", "category": "ephemeral_session",
     "created_at": 1_700_000_000.0 - 2 * 86_400.0},
    {"id": "ticket-7", "category": "support-ticket",
     "created_at": 1_700_000_000.0 - 400 * 86_400.0},
    {"id": "ledger-9", "category": "financial_record",
     "created_at": 1_700_000_000.0 - 3_000 * 86_400.0, "legal_hold": True},
    {"id": "misc-3", "category": "legacy_export",
     "created_at": 1_700_000_000.0 - 9_000 * 86_400.0},
]

for record in records:
    classification = classify_record(record)
    verdict = assess_disposal(record, clock)
    print(f"{record['id']:>10} {classification['category']:>18} "
          f"{verdict['decision']:>8} {verdict['action']:>10} "
          f"eligible={verdict['eligible']}")

report = audit_retention(records, clock)
print("audit total:", report["total"])
print("decisions:", report["decision_counts"])
print("disposal queue:", [item["record_id"] for item in report["disposal_queue"]])
print("held:", report["held_ids"])
print("diagnostics:", report["diagnostics"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-retention-policy`, `Data Retention Policy`, four capabilities |
| Fixed classification catalogue | Conformant | Eight categories with days, disposal action, sensitivity |
| Deterministic injected clock | Conformant | Every operation reads the supplied callable at most once |
| Deadline and TTL computation | Conformant | Absolute deadline plus remaining and overdue seconds |
| Legal hold precedence | Conformant | Hold overrides expired deadline and blocks disposal |
| Disposal assessment | Conformant | Retain, hold, dispose, and review verdicts with actions |
| Audit report | Conformant | Counts, queue, held ids, per-item items, invalid entry isolation |
| Structured diagnostics and reasons | Conformant | Every public result carries `reasons` and `diagnostics` |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Record is not a mapping | Raises `TypeError` before mutation | Pass a mapping envelope |
| Missing, blank, NUL, or oversized `id` | Raises `TypeError` or `ValueError` | Supply a valid identifier up to 128 characters |
| Missing, blank, non-string, or oversized category | Raises `TypeError` or `ValueError` | Supply a category string up to 64 characters |
| Unknown category | Returns unclassified review verdict; never guesses a deadline | Add the category to the catalogue or review manually |
| Missing, non-finite, negative, or boolean `created_at` | Raises `TypeError` or `ValueError` | Pass finite non-negative epoch seconds |
| Non-boolean `legal_hold` | Raises `TypeError` | Use `true` or `false` |
| Clock not callable or returns non-finite value | Raises `TypeError` or `ValueError` before verdict | Fix the clock source and retry |
| Record is on legal hold past deadline | `decision=hold`, `eligible=false`, `action=none` | Release the hold through the legal process, then re-assess |
| Record timestamp is later than clock | `decision=review` with `clock_before_creation` | Verify clock skew and record creation time |
| Audit batch exceeds 10,000 entries | Raises `ValueError` | Split the batch into bounded audits |
| One malformed entry inside an audit | Entry becomes `review` with `invalid_record`; valid entries continue | Fix the reported entry and rerun |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `classify_record` | `classify_record(record)` | Category policy, retention days, action, sensitivity, diagnostics |
| `retention_deadline` | `retention_deadline(record, clock)` | Deadline, TTL, overdue seconds, status, expired flag |
| `assess_disposal` | `assess_disposal(record, clock)` | Decision, eligibility, action, reasons, diagnostics |
| `audit_retention` | `audit_retention(records, clock)` | Batch report with items, counts, queue, and diagnostics |
| `FakeClock` | `FakeClock(start=0.0)` with `.advance(seconds)` | Deterministic callable clock |
| `CATEGORY_POLICIES` | Mapping of category to `RetentionRule` | Immutable retention catalogue |

## Related Modules

- [Data Access Policy](./policy.mam) - role and classification access checks
- [Rate and Quota Policy](./rate-policy.mam) - deterministic quota verdicts
- [Content Safety Policy](./content-policy.mam) - text risk scanning and sanitization
- [Role Based Access Policy](./access-policy.mam) - RBAC authorization and reports
- [Policy System](../system.mam) - composition root for this example folder
- [Policy Template](../../../templates/policy/policy.mam) - canonical policy pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Policy templates](../../../templates/policy/)
- [Data Access Policy](./policy.mam)
