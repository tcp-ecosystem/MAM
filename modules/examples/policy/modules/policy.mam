---
# MAM Metadata
id: example-policy
name: Data Access Policy
version: 2.0.0
type: policy

author: MAM Team

description: >
  A declarative allow and deny policy evaluated before execution, deciding
  whether an actor may read a record based on role and data classification.
  Demonstrates the policy type with ordered rules, explained verdicts,
  field-level redaction, and deterministic audit summaries.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - policy
  - access-control
  - compliance

dependencies: []

capabilities:
  - evaluate
  - explain
  - redact

permissions:
  filesystem:
    - read
---

# Data Access Policy

## Purpose

A `policy` module runs *before* the thing it governs. It answers one question —
may this actor touch this record? — and it must answer with a reason, because a
deny a human cannot explain is a deny a human will route around.

This policy is a small RBAC plus classification lattice. Records are labelled
`public`, `internal`, `confidential`, or `restricted`; actors hold roles with a
clearance rank. The evaluator walks an ordered rule list, the first match wins,
and every rule that matched is reported so each decision can be explained and
audited. The final rule is `default-allow` for requests that passed the deny
guards, while malformed envelopes and unknown actions fail closed with an
explicit rule name. Deletes are always denied, contractors may never export,
and a role may only touch a record at or below its clearance.

The original public API is preserved: `CLASSIFICATIONS`, `CLASSIFICATION_RANK`,
`ROLE_CLEARANCE`, `ALLOWED_ACTIONS`, `MASK`, `RULES`, `DENY_RULES`, `evaluate`,
`explain`, and `redact` keep their names, result keys, and verdict semantics.
Additive helpers `evaluate_request`, `redact_with_report`, and `audit_requests`
provide request-shaped evaluation, redaction diagnostics, and deterministic
batch summaries without changing the original functions. The module uses only
the standard library, performs no network or filesystem operations, reads no
environment variables, and mutates no global state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| actor | object | Yes | Mapping with `id` and `role`; role determines clearance |
| actor.id | string | No | Actor identifier copied into explanations and audits |
| actor.role | string | Yes | One of `intern`, `support`, `analyst`, `engineer`, `auditor`, `contractor` |
| record | object | Yes | Mapping with `id` and `classification` |
| record.id | string | No | Record identifier copied into explanations and audits |
| record.classification | string | Yes | One of `public`, `internal`, `confidential`, `restricted` |
| action | string | Yes | One of `read`, `write`, `delete`, `export` |
| region | string | No | Optional two-letter ASCII region code, recorded by callers and validated |
| requests | array | Yes for audit | Sequence of request mappings, each with actor, record, action, optional region |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| allowed | boolean | True only when the rule list produced an allow |
| decision | string | `allow` or `deny` |
| reason | string | Human-readable explanation of the verdict |
| matched_rule | string | Identifier of the deciding rule |
| evaluated | array | Every rule identifier that was tried, in order |
| masked (redact report) | object | Deep-copied record with fields above clearance replaced by `MASK` |
| redacted_fields | array | Sorted keys whose classified value was masked |
| retained_fields | array | Sorted keys left intact |
| clearance | integer | Numeric clearance used for the operation, `-1` for unknown roles |
| items | array | Per-request verdicts with actor, record, and action context |
| total | integer | Number of requests audited |
| decision_counts | object | Counts of `allow` and `deny` verdicts |
| rule_counts | object | Counts by `matched_rule` |
| action_counts | object | Counts by requested action |
| role_counts | object | Counts by actor role, or `unknown` when absent |
| reasons | array | Ordered explanation lines |
| diagnostics | array | Ordered machine-readable tags for logs and audit |

## Capabilities

### evaluate

Decide allow or deny for an actor, record, and action by running the ordered
rule list until one rule returns a reason. Returns `allowed`, `decision`,
`reason`, `matched_rule`, and `evaluated` with the original keys and semantics.
Invalid actor or record envelopes fail closed as `invalid-request`; unknown
actions fail closed as `unknown-action`; invalid optional region codes fail
closed as `invalid-region`. Valid region codes are accepted for auditing and
do not widen authorization.

### explain

Run `evaluate` and return the decision together with the actor id, role, record
id, action, matched rule, reason, and ordered evaluated rule trace. An optional
`region` argument follows the same validation as `evaluate`. The result keeps
the original seven keys and is a fresh dictionary safe for logging.

### redact

Produce a deep-copied record where every top-level field whose mapping value
carries a `classification` above the actor's clearance is replaced with the
`[redacted]` mask. Unclassified fields and fields at or below clearance are
copied intact. The caller's record is never mutated, including nested mappings,
and unknown roles have clearance `-1`, which masks every classified field.

## Rules

- Classifications are ordered `public` (0), `internal` (1), `confidential`
  (2), and `restricted` (3). Roles map to fixed clearance ranks: `intern` 0,
  `support` 1, `analyst` 2, `engineer` 3, `auditor` 3, and `contractor` 1.
- Rules are evaluated in the fixed order `no-delete`, `export-restricted`,
  `clearance-insufficient`, then `default-allow`. The first rule returning a
  reason decides; later rules are not called and do not appear in `evaluated`.
- `delete` is always denied for every role and classification by `no-delete`.
- `export` is denied for the `contractor` role regardless of classification by
  `export-restricted`, unless the earlier `no-delete` rule already denied it.
- Unknown roles have no clearance and are denied with `unknown role` in the
  reason; unknown classifications are denied as not governed by the
  `clearance-insufficient` rule. Both keep the original rule identifier.
- A role may read or write a record whose classification rank is at or below its
  clearance rank. Requests that pass the deny rules match `default-allow`.
- Unknown actions are denied before the rule list as `unknown-action` with an
  empty `evaluated` trace. Invalid non-mapping actor or record envelopes are
  denied as `invalid-request` with an empty trace.
- `region` is optional. When supplied it must be a two-letter ASCII string;
  lowercase codes are accepted and case is ignored for validation. Invalid
  region values are denied as `invalid-region` with an empty trace. Region
  validation does not grant or remove access on its own.
- Every verdict carries a non-empty reason and a matched rule identifier.
- `redact` only inspects top-level field values that are mappings containing a
  known `classification`; fields above the actor clearance become `[redacted]`,
  all other values are deep-copied unchanged. Redaction never mutates input.
- `evaluate_request` reads `actor`, `record`, `action`, and optional `region`
  from a mapping and delegates to `evaluate`; non-mappings raise `TypeError`.
- `audit_requests` accepts up to 10,000 request mappings, evaluates each in
  input order, and returns per-item verdicts plus deterministic sorted counts.
  It never mutates the request list or nested mappings.
- All operations are pure and offline: no network, filesystem writes,
  environment reads, randomness, wall-clock reads, or global mutable state.

## Workflow

```mermaid
flowchart TD
    A[actor record action region] --> B{actor and record mappings}
    B -->|no| X[deny invalid-request empty trace]
    B -->|yes| C{action governed}
    C -->|no| Y[deny unknown-action empty trace]
    C -->|yes| D{region absent or valid}
    D -->|no| Z[deny invalid-region empty trace]
    D -->|yes| E{action is delete}
    E -->|yes| F[deny no-delete]
    E -->|no| G{role contractor and action export}
    G -->|yes| H[deny export-restricted]
    G -->|no| I{role and classification known and clearance sufficient}
    I -->|no| J[deny clearance-insufficient]
    I -->|yes| K[allow default-allow]
    F --> L[first match wins with reason and trace]
    H --> L
    J --> L
    K --> L
    M[explain] --> N[evaluate then return actor record action and trace]
    O[redact] --> P[deep copy record]
    P --> Q{field classification above clearance}
    Q -->|yes| R[replace field with mask]
    Q -->|no| S[keep copied field]
    R --> T[return masked copy]
    S --> T
```

## Python

```python
"""Deterministic data access policy evaluation (stdlib only)."""

from __future__ import annotations

import copy
from collections.abc import Mapping, Sequence
from typing import Any

CLASSIFICATIONS = ("public", "internal", "confidential", "restricted")
CLASSIFICATION_RANK = {name: index for index, name in enumerate(CLASSIFICATIONS)}

ROLE_CLEARANCE = {
    "intern": 0,
    "support": 1,
    "analyst": 2,
    "engineer": 3,
    "auditor": 3,
    "contractor": 1,
}

ALLOWED_ACTIONS = ("read", "write", "delete", "export")
MASK = "[redacted]"
MAX_AUDIT_REQUESTS = 10_000


def _rule_delete_denied(actor: Mapping[str, Any], record: Mapping[str, Any],
                        action: str) -> str | None:
    """Deny every destructive delete request before any other rule runs."""
    if action == "delete":
        return "destructive deletes are never permitted by policy"
    return None


def _rule_export_restricted(actor: Mapping[str, Any], record: Mapping[str, Any],
                            action: str) -> str | None:
    """Deny exports requested by contractor accounts."""
    if actor.get("role") == "contractor" and action == "export":
        return "contractors may not export records"
    return None


def _rule_clearance(actor: Mapping[str, Any], record: Mapping[str, Any],
                    action: str) -> str | None:
    """Deny unknown roles or classifications and records above clearance."""
    role = actor.get("role")
    classification = record.get("classification")
    if not isinstance(role, str) or role not in ROLE_CLEARANCE:
        return f"unknown role {role!r} has no clearance"
    if not isinstance(classification, str) or classification not in CLASSIFICATION_RANK:
        return f"unknown classification {classification!r} is not governed"
    if CLASSIFICATION_RANK[classification] > ROLE_CLEARANCE[role]:
        return f"{role} clearance {ROLE_CLEARANCE[role]} is below {classification}"
    return None


def _rule_default_allow(actor: Mapping[str, Any], record: Mapping[str, Any],
                        action: str) -> str | None:
    """Allow requests that reached the end of the deny guards."""
    return (
        f"{actor.get('role')} may {action} "
        f"{record.get('classification')} records"
    )


RULES: list[tuple[str, Any]] = [
    ("no-delete", _rule_delete_denied),
    ("export-restricted", _rule_export_restricted),
    ("clearance-insufficient", _rule_clearance),
    ("default-allow", _rule_default_allow),
]

DENY_RULES = ("no-delete", "export-restricted", "clearance-insufficient")


def _deny(reason: str, matched_rule: str) -> dict[str, Any]:
    return {
        "allowed": False,
        "decision": "deny",
        "reason": reason,
        "matched_rule": matched_rule,
        "evaluated": [],
    }


def _region_valid(region: Any) -> bool:
    if not isinstance(region, str):
        return False
    return (
        len(region) == 2
        and region.isascii()
        and region.isalpha()
    )


def evaluate(actor: Mapping[str, Any], record: Mapping[str, Any], action: str,
             region: str | None = None) -> dict[str, Any]:
    """Evaluate an access request and return the first matching rule verdict."""
    if not isinstance(actor, Mapping) or not isinstance(record, Mapping):
        return _deny("actor and record must be mapping envelopes", "invalid-request")
    if not isinstance(action, str) or action not in ALLOWED_ACTIONS:
        return _deny(f"action {action!r} is not a governed action", "unknown-action")
    if region is not None and not _region_valid(region):
        return _deny(
            f"region {region!r} is not a two-letter ASCII region code",
            "invalid-region",
        )
    evaluated: list[str] = []
    for name, rule in RULES:
        reason = rule(actor, record, action)
        evaluated.append(name)
        if reason is None:
            continue
        allowed = name not in DENY_RULES
        return {
            "allowed": allowed,
            "decision": "allow" if allowed else "deny",
            "reason": reason,
            "matched_rule": name,
            "evaluated": evaluated,
        }
    return {
        "allowed": False,
        "decision": "deny",
        "reason": "no rule matched",
        "matched_rule": "default-deny",
        "evaluated": evaluated,
    }


def explain(actor: Mapping[str, Any], record: Mapping[str, Any], action: str,
            region: str | None = None) -> dict[str, Any]:
    """Return the verdict with actor, record, action, rule, and trace context."""
    verdict = evaluate(actor, record, action, region)
    actor_map = actor if isinstance(actor, Mapping) else {}
    record_map = record if isinstance(record, Mapping) else {}
    return {
        "actor": actor_map.get("id"),
        "role": actor_map.get("role"),
        "record": record_map.get("id"),
        "action": action,
        "decision": verdict["decision"],
        "matched_rule": verdict["matched_rule"],
        "reason": verdict["reason"],
        "evaluated": verdict["evaluated"],
    }


def evaluate_request(request: Mapping[str, Any]) -> dict[str, Any]:
    """Evaluate a request mapping with actor, record, action, and optional region."""
    if not isinstance(request, Mapping):
        raise TypeError("request must be a mapping")
    return evaluate(
        request.get("actor"),
        request.get("record"),
        request.get("action"),
        request.get("region"),
    )


def redact(actor: Mapping[str, Any], record: Mapping[str, Any]) -> dict[str, Any]:
    """Mask every top-level field whose own classification outranks the actor."""
    if not isinstance(actor, Mapping) or not isinstance(record, Mapping):
        raise TypeError("actor and record must be mappings")
    clearance = ROLE_CLEARANCE.get(actor.get("role"), -1)
    masked = copy.deepcopy(dict(record))
    for key, value in masked.items():
        label = value.get("classification") if isinstance(value, Mapping) else None
        if not isinstance(label, str) or label not in CLASSIFICATION_RANK:
            continue
        if CLASSIFICATION_RANK[label] > clearance:
            masked[key] = MASK
    return masked


def redact_with_report(actor: Mapping[str, Any],
                       record: Mapping[str, Any]) -> dict[str, Any]:
    """Return the masked record plus field-level redaction diagnostics."""
    if not isinstance(actor, Mapping) or not isinstance(record, Mapping):
        raise TypeError("actor and record must be mappings")
    role = actor.get("role")
    clearance = ROLE_CLEARANCE.get(role, -1) if isinstance(role, str) else -1
    masked = redact(actor, record)
    redacted_fields: list[str] = []
    retained_fields: list[str] = []
    for key in sorted(record, key=str):
        value = record[key]
        label = value.get("classification") if isinstance(value, Mapping) else None
        if (isinstance(label, str) and label in CLASSIFICATION_RANK
                and CLASSIFICATION_RANK[label] > clearance):
            redacted_fields.append(str(key))
        else:
            retained_fields.append(str(key))
    diagnostics = ["redaction:applied"] if redacted_fields else ["redaction:noop"]
    return {
        "masked": masked,
        "redacted_fields": redacted_fields,
        "retained_fields": retained_fields,
        "clearance": clearance,
        "reasons": [
            f"masked {len(redacted_fields)} field(s) above clearance {clearance}"
        ],
        "diagnostics": diagnostics,
    }


def audit_requests(requests: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Evaluate a bounded request batch into a deterministic audit summary."""
    if isinstance(requests, (str, bytes, bytearray)) or not isinstance(requests, Sequence):
        raise TypeError("requests must be a sequence of mappings")
    if len(requests) > MAX_AUDIT_REQUESTS:
        raise ValueError(f"requests must contain at most {MAX_AUDIT_REQUESTS} entries")
    items: list[dict[str, Any]] = []
    decision_counts = {"allow": 0, "deny": 0}
    rule_counts: dict[str, int] = {}
    action_counts: dict[str, int] = {}
    role_counts: dict[str, int] = {}
    for index, request in enumerate(requests):
        if not isinstance(request, Mapping):
            raise TypeError(f"requests[{index}] must be a mapping")
        actor = request.get("actor")
        record = request.get("record")
        action = request.get("action")
        region = request.get("region")
        verdict = evaluate(actor, record, action, region)
        actor_map = actor if isinstance(actor, Mapping) else {}
        record_map = record if isinstance(record, Mapping) else {}
        role = actor_map.get("role")
        role_key = role if isinstance(role, str) and role else "unknown"
        action_key = action if isinstance(action, str) and action else "unknown"
        entry = {
            "index": index,
            "actor_id": actor_map.get("id"),
            "role": role_key,
            "record_id": record_map.get("id"),
            "classification": record_map.get("classification"),
            "action": action_key,
            "region": region,
            **verdict,
        }
        items.append(entry)
        decision_counts[verdict["decision"]] += 1
        rule = verdict["matched_rule"]
        rule_counts[rule] = rule_counts.get(rule, 0) + 1
        action_counts[action_key] = action_counts.get(action_key, 0) + 1
        role_counts[role_key] = role_counts.get(role_key, 0) + 1
    return {
        "total": len(items),
        "allowed_count": decision_counts["allow"],
        "denied_count": decision_counts["deny"],
        "decision_counts": decision_counts,
        "rule_counts": {key: rule_counts[key] for key in sorted(rule_counts)},
        "action_counts": {key: action_counts[key] for key in sorted(action_counts)},
        "role_counts": {key: role_counts[key] for key in sorted(role_counts)},
        "items": items,
        "reasons": [
            f"audited {len(items)} requests: {decision_counts['allow']} allow, "
            f"{decision_counts['deny']} deny"
        ],
        "diagnostics": [f"audit_total:{len(items)}"],
    }
```

## Tests

### Input

```yaml
actor:
  id: u-77
  role: support
record:
  id: r-12
  classification: confidential
action: read
```

### Expected

```yaml
allowed: false
decision: deny
matched_rule: clearance-insufficient
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_allows_within_clearance():
    verdict = evaluate({"id": "u-1", "role": "engineer"},
                       {"id": "r-1", "classification": "confidential"}, "read")
    assert verdict["allowed"] is True
    assert verdict["decision"] == "allow"
    assert verdict["matched_rule"] == "default-allow"
    assert verdict["reason"]
    assert verdict["evaluated"] == [
        "no-delete", "export-restricted", "clearance-insufficient", "default-allow",
    ]


def test_denies_above_clearance():
    verdict = evaluate({"id": "u-2", "role": "support"},
                       {"id": "r-2", "classification": "confidential"}, "read")
    assert verdict["allowed"] is False
    assert verdict["matched_rule"] == "clearance-insufficient"
    assert "below confidential" in verdict["reason"]


def test_delete_is_always_denied():
    for role in ROLE_CLEARANCE:
        verdict = evaluate({"id": "u", "role": role},
                           {"id": "r", "classification": "public"}, "delete")
        assert verdict["decision"] == "deny"
        assert verdict["matched_rule"] == "no-delete"


def test_contractors_cannot_export():
    verdict = evaluate({"id": "u-3", "role": "contractor"},
                       {"id": "r-3", "classification": "public"}, "export")
    assert verdict["allowed"] is False
    assert verdict["matched_rule"] == "export-restricted"


def test_unknown_role_denies():
    verdict = evaluate({"id": "u-4", "role": "wizard"},
                       {"id": "r-4", "classification": "public"}, "read")
    assert verdict["allowed"] is False
    assert "unknown role" in verdict["reason"]
    assert verdict["matched_rule"] == "clearance-insufficient"


def test_unknown_action_denies():
    verdict = evaluate({"id": "u-5", "role": "intern"},
                       {"id": "r-5", "classification": "public"}, "teleport")
    assert verdict["allowed"] is False
    assert verdict["matched_rule"] == "unknown-action"
    assert verdict["evaluated"] == []


def test_first_match_wins_and_records_trace():
    verdict = evaluate({"id": "u-6", "role": "intern"},
                       {"id": "r-6", "classification": "restricted"}, "delete")
    assert verdict["evaluated"] == ["no-delete"]
    assert verdict["matched_rule"] == "no-delete"


def test_explain_reports_the_whole_evaluation():
    trace = explain({"id": "u-7", "role": "analyst"},
                    {"id": "r-7", "classification": "internal"}, "write")
    assert trace["decision"] == "allow"
    assert trace["evaluated"][-1] == "default-allow"
    assert trace["record"] == "r-7"
    assert trace["actor"] == "u-7"
    assert trace["role"] == "analyst"
    assert trace["action"] == "write"
    assert trace["reason"]


def test_redact_masks_above_clearance_without_mutating():
    actor = {"id": "u-8", "role": "intern"}
    record = {"id": "r-8", "name": "Ada",
              "ssn": {"classification": "restricted", "value": "000-00-0000"},
              "team": {"classification": "public", "value": "support"}}
    masked = redact(actor, record)
    assert masked["ssn"] == "[redacted]"
    assert masked["team"] == {"classification": "public", "value": "support"}
    assert masked["name"] == "Ada"
    assert record["ssn"]["value"] == "000-00-0000"
    masked["team"]["value"] = "changed"
    assert record["team"]["value"] == "support"


def test_region_validation_and_request_helper():
    base_actor = {"id": "u-9", "role": "analyst"}
    base_record = {"id": "r-9", "classification": "internal"}
    allowed = evaluate(base_actor, base_record, "read", "EU")
    assert allowed["allowed"] is True
    assert allowed["matched_rule"] == "default-allow"
    lower = evaluate(base_actor, base_record, "read", "eu")
    assert lower["allowed"] is True
    for bad in ("E", "EUU", "E1", 42, ""):
        denied = evaluate(base_actor, base_record, "read", bad)
        assert denied["allowed"] is False
        assert denied["matched_rule"] == "invalid-region"
        assert denied["evaluated"] == []
    request = {"actor": base_actor, "record": base_record,
               "action": "write", "region": "US"}
    assert evaluate_request(request)["allowed"] is True
    invalid_envelope = evaluate(None, base_record, "read")
    assert invalid_envelope["matched_rule"] == "invalid-request"
    unknown_class = evaluate(base_actor, {"id": "r", "classification": "secret"}, "read")
    assert unknown_class["matched_rule"] == "clearance-insufficient"
    assert "unknown classification" in unknown_class["reason"]
    expect_error(TypeError, lambda: evaluate_request(["not", "a", "mapping"]))


def test_redaction_report_unknown_role_and_errors():
    actor = {"id": "u-10", "role": "wizard"}
    record = {
        "id": "r-10",
        "note": {"classification": "internal", "value": "plain"},
        "label": "unclassified",
        "raw": {"owner": "team"},
    }
    report = redact_with_report(actor, record)
    assert report["clearance"] == -1
    assert report["masked"]["note"] == "[redacted]"
    assert report["masked"]["label"] == "unclassified"
    assert report["masked"]["raw"] == {"owner": "team"}
    assert report["redacted_fields"] == ["note"]
    assert report["retained_fields"] == ["id", "label", "raw"]
    assert report["diagnostics"] == ["redaction:applied"]
    clean = redact_with_report({"role": "engineer"}, {"id": "r", "name": "Ada"})
    assert clean["redacted_fields"] == []
    assert clean["diagnostics"] == ["redaction:noop"]
    expect_error(TypeError, lambda: redact(None, record))
    expect_error(TypeError, lambda: redact(actor, None))
    expect_error(TypeError, lambda: redact_with_report(None, record))


def test_audit_requests_summary_and_determinism():
    requests = [
        {"actor": {"id": "a", "role": "engineer"},
         "record": {"id": "r1", "classification": "confidential"}, "action": "read"},
        {"actor": {"id": "b", "role": "support"},
         "record": {"id": "r2", "classification": "restricted"}, "action": "read"},
        {"actor": {"id": "c", "role": "contractor"},
         "record": {"id": "r3", "classification": "public"}, "action": "export"},
        {"actor": {"id": "d", "role": "intern"},
         "record": {"id": "r4", "classification": "public"}, "action": "delete"},
        {"actor": {"id": "e", "role": "analyst"},
         "record": {"id": "r5", "classification": "internal"}, "action": "write",
         "region": "EU"},
        {"actor": {"id": "f", "role": "engineer"},
         "record": {"id": "r6", "classification": "public"}, "action": "read",
         "region": "invalid"},
    ]
    snapshot = [dict(item) for item in requests]
    report = audit_requests(requests)
    assert requests == snapshot
    assert report["total"] == 6
    assert report["allowed_count"] == 2
    assert report["denied_count"] == 4
    assert report["decision_counts"] == {"allow": 2, "deny": 4}
    assert report["rule_counts"] == {
        "clearance-insufficient": 1,
        "default-allow": 2,
        "export-restricted": 1,
        "invalid-region": 1,
        "no-delete": 1,
    }
    assert report["action_counts"] == {
        "delete": 1, "export": 1, "read": 3, "write": 1,
    }
    assert report["role_counts"]["engineer"] == 2
    assert report["items"][5]["matched_rule"] == "invalid-region"
    assert report["items"][0]["actor_id"] == "a"
    assert report["items"][0]["record_id"] == "r1"
    assert audit_requests(requests) == report
    expect_error(TypeError, lambda: audit_requests("nope"))
    expect_error(TypeError, lambda: audit_requests(["bad"]))
    expect_error(TypeError, lambda: audit_requests([42]))


TESTS = [
    test_allows_within_clearance,
    test_denies_above_clearance,
    test_delete_is_always_denied,
    test_contractors_cannot_export,
    test_unknown_role_denies,
    test_unknown_action_denies,
    test_first_match_wins_and_records_trace,
    test_explain_reports_the_whole_evaluation,
    test_redact_masks_above_clearance_without_mutating,
    test_region_validation_and_request_helper,
    test_redaction_report_unknown_role_and_errors,
    test_audit_requests_summary_and_determinism,
]


def _run_tests():
    for test in TESTS:
        test()
        print(f"PASS {test.__name__}")
    print(f"PASS {len(TESTS)} data access policy tests")


_run_tests()
```

## Examples

```python
REQUESTS = [
    ({"id": "u-1", "role": "intern"}, {"id": "r-1", "classification": "public"}, "read"),
    ({"id": "u-2", "role": "support"}, {"id": "r-2", "classification": "restricted"}, "read"),
    ({"id": "u-3", "role": "engineer"}, {"id": "r-3", "classification": "internal"}, "write"),
    ({"id": "u-4", "role": "engineer"}, {"id": "r-4", "classification": "public"}, "delete"),
    ({"id": "u-5", "role": "contractor"}, {"id": "r-5", "classification": "public"}, "export"),
]

for actor, record, action in REQUESTS:
    verdict = evaluate(actor, record, action)
    print(f"{actor['role']:>10} {action:>6} {record['classification']:>12} -> "
          f"{verdict['decision']} via {verdict['matched_rule']}")

print(explain({"id": "u-2", "role": "support"},
              {"id": "r-2", "classification": "restricted"}, "read"))

record = {
    "id": "r-9",
    "name": "Ada",
    "ssn": {"classification": "restricted", "value": "synthetic-value"},
    "team": {"classification": "public", "value": "support"},
}
report = redact_with_report({"id": "u-9", "role": "intern"}, record)
print("masked:", report["masked"])
print("redacted fields:", report["redacted_fields"])

requests = [
    {"actor": {"id": "u-1", "role": "engineer"},
     "record": {"id": "r-1", "classification": "internal"}, "action": "write"},
    {"actor": {"id": "u-2", "role": "support"},
     "record": {"id": "r-2", "classification": "restricted"}, "action": "read"},
    {"actor": {"id": "u-3", "role": "contractor"},
     "record": {"id": "r-3", "classification": "public"}, "action": "export"},
]
audit = audit_requests(requests)
print("audit:", audit["decision_counts"], audit["rule_counts"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-policy`, `Data Access Policy`, `evaluate`, `explain`, `redact` |
| Preserved public API | Conformant | Original constants, rule names, functions, and result keys retained |
| Ordered rule evaluation | Conformant | First matching rule decides and trace records only rules tried |
| Deny guards | Conformant | Delete forbidden, contractor export denied, clearance enforced |
| Fail-closed validation | Conformant | Invalid envelopes, actions, regions denied with explicit rule names |
| Explainable verdicts | Conformant | Every verdict carries reason and matched rule identifier |
| Non-mutating redaction | Conformant | Deep-copied record, field-level masking, input verified unchanged |
| Batch audit summary | Conformant | Deterministic ordered items and sorted counts without mutation |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Actor or record is not a mapping | Returns deny with `invalid-request` and empty trace | Pass mapping envelopes |
| Unknown or non-string action | Returns deny with `unknown-action` and empty trace | Use `read`, `write`, `delete`, or `export` |
| Invalid optional region | Returns deny with `invalid-region` and empty trace | Omit region or pass two ASCII letters |
| Unsupported role | Denied by `clearance-insufficient` with unknown-role reason | Use a role from `ROLE_CLEARANCE` |
| Unsupported classification | Denied by `clearance-insufficient` as not governed | Use a classification from `CLASSIFICATIONS` |
| Classification above role clearance | Denied by `clearance-insufficient` with rank comparison | Raise clearance or lower record label |
| Delete requested by any role | Always denied by `no-delete` | Use a governed non-destructive action |
| Contractor requests export | Denied by `export-restricted` | Use an internal role or avoid export |
| Actor record contains classified fields above clearance | `redact` masks those fields in a copy | Use `redact_with_report` to list masked keys |
| Caller mutates returned masked record | Original input and nested mappings are unaffected by deep copy | No action required |
| Audit batch exceeds 10,000 requests | Raises `ValueError` | Split into smaller batches |
| Non-mapping entry passed to `audit_requests` | Raises `TypeError` | Supply request mappings only |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `evaluate` | `evaluate(actor, record, action, region=None)` | Verdict with allowed, decision, reason, matched_rule, evaluated |
| `explain` | `explain(actor, record, action, region=None)` | Verdict plus actor, role, record, action context |
| `redact` | `redact(actor, record)` | Deep-copied record with above-clearance fields masked |
| `evaluate_request` | `evaluate_request(request)` | Verdict from a request mapping |
| `redact_with_report` | `redact_with_report(actor, record)` | Masked record, redacted and retained field lists, diagnostics |
| `audit_requests` | `audit_requests(requests)` | Deterministic batch summary with items and counts |
| Constants | `CLASSIFICATIONS`, `ROLE_CLEARANCE`, `RULES`, `DENY_RULES`, `MASK` | Fixed policy tables |
| Default verdict | Clearing deny guards | `default-allow` with role, action, classification reason |

## Related Modules

- [Data Retention Policy](./retention-policy.mam) - retention deadlines and disposal verdicts
- [Rate and Quota Policy](./rate-policy.mam) - deterministic quota verdicts
- [Content Safety Policy](./content-policy.mam) - text risk scanning and sanitization
- [Role Based Access Policy](./access-policy.mam) - RBAC authorization and reports
- [Policy System](../system.mam) - composition root for this example folder
- [Policy Template](../../../templates/policy/policy.mam) - canonical policy pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Policy templates](../../../templates/policy/)
- [Rate-Limited HTTP Fetcher](../tool/tool.mam)
