---
# MAM Metadata
id: example-rate-policy
name: Rate and Quota Policy
version: 2.0.0
type: policy

author: MAM Team

description: >
  Deterministic quota policy for tenants and plans with fixed windows, soft and
  hard limits, scoped overrides, and explainable allow or deny verdicts. It
  evaluates caller-supplied usage against configured limits; it is a policy
  decision engine, not a stateful rate limiter or traffic counter.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - policy
  - rate
  - quota

dependencies: []

capabilities:
  - check_quota
  - quota_status
  - apply_override
  - policy_report

permissions:
  filesystem:
    - read
---

# Rate and Quota Policy

## Purpose

Rate and Quota Policy decides whether a tenant's planned consumption fits the
limits of its plan. It is deliberately *not* a rate limiter: it keeps no
counters, no token buckets, and no request history. The caller supplies the
usage already observed, the amount about to be consumed, and an injected clock
only for override expiry and window boundaries, so the same inputs always
produce the same verdict.

The policy is organized around plans and tenants. A plan maps metric names such
as `requests` or `tokens` to a quota with a fixed window in seconds, a soft
limit, and a hard limit. Soft limits permit the request but raise a warning;
hard limits deny it. Tenants are bound to one plan, with unknown tenants
falling back to the declared default plan and recording a diagnostic. An
override registry lets operators tighten or loosen a quota for one tenant, one
plan, one metric, or any wildcard combination until an optional expiry.

Every verdict names the deciding rule, reports projected usage, remaining
allowance, the aligned window reset time, applied override, reasons, and
diagnostics. Override selection is deterministic: active overrides are ranked
by specificity (exact tenant, then exact plan, then exact metric) and then by
`override_id`, and the first match wins. Expired overrides are ignored. The
module is standard-library only, performs no network or filesystem writes, and
returns fresh dictionaries so callers cannot corrupt policy state through
results.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| plans | object | Yes | Plan name to metric name to `{window_seconds, soft_limit, hard_limit}` |
| tenants | object | No | Tenant name to plan name; unknown tenants use `default_plan` |
| overrides | array | No | Initial override mappings, validated like `apply_override` |
| default_plan | string | No | Plan for unknown tenants, defaults to `free` and must exist |
| clock | function | No | Default zero-argument callable returning finite epoch seconds |
| policy | object | Yes | A `RatePolicy` instance for module-level capability functions |
| tenant | string | Yes | Non-empty tenant identifier up to 128 characters |
| metric | string | Yes | Metric name such as `requests`, `tokens`, or `storage_mb` |
| amount | number | Yes | Non-negative finite units about to be consumed |
| usage | number or object | Yes | Used units in the current window, or metric-to-used mapping for status |
| override | object | Yes | Override mapping with `override_id`, `reason`, selectors, and at least one limit field |
| clock override | function | No | Per-call clock that takes precedence over the policy clock |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| allowed | boolean | True when the hard limit is not exceeded |
| decision | string | `allow` or `deny` |
| matched_rule | string | Rule that decided: hard, soft, within, override, or unknown metric |
| reason | string | Primary human-readable explanation |
| reasons | array | Ordered explanation lines |
| projected | number | `used + amount` evaluated against the quota |
| soft_limit | number or null | Effective soft limit after override resolution |
| hard_limit | number or null | Effective hard limit after override resolution |
| remaining_soft | number or null | Non-negative soft allowance left after projection |
| remaining_hard | number or null | Non-negative hard allowance left after projection |
| soft_exceeded | boolean | True when projected usage is above the soft limit |
| hard_exceeded | boolean | True when projected usage is above the hard limit |
| warning | string | Soft-limit warning, empty otherwise |
| window_seconds | integer or null | Effective quota window duration |
| reset_at | number or null | Next aligned window boundary after the evaluation time |
| override_id | string or null | Identifier of the override that was applied |
| diagnostics | array | Ordered machine-readable decision tags |
| metrics | object | Per-metric status entries for `quota_status` |
| applied | boolean | True when `apply_override` registered a new override |

## Capabilities

### check_quota

Validate the tenant, metric, amount, usage, and clock, then resolve the
tenant's plan and the most specific active override. Project usage plus amount
against the effective limits: above the hard limit returns `decision=deny`;
above the soft limit returns `decision=allow` with `soft_exceeded=true` and a
warning; otherwise returns `decision=allow` with `matched_rule=within-quota`.
The call never mutates usage or policy configuration.

### quota_status

Report all configured metrics for a tenant's plan, or one metric when
requested, using the supplied usage mapping. Missing metrics default to zero
usage. Each metric entry reports remaining soft and hard allowance, exceeded
flags, effective limits, reset time, and applied override. The result also
carries aggregate `any_soft_exceeded` and `any_hard_exceeded` flags.

### apply_override

Validate and register a new quota override in the policy's override registry.
Overrides may target `*` wildcards for tenant, plan, or metric and may adjust
`soft_limit`, `hard_limit`, or `window_seconds`, optionally expiring at an
exclusive `expires_at` clock value. Invalid or duplicate overrides raise before
the registry is changed; a successful call returns the normalized override and
new count.

### policy_report

Return a deterministic snapshot of the configured plans, tenant bindings, and
override registry annotated with active or expired status at one clock value.
When `tenant` is supplied, also include the full quota status for that tenant
using optional usage. The report is read-only and suitable for audit logs or
configuration review.

## Rules

- Plan names, metric names, tenant names, override identifiers, and plan
  bindings must be non-empty strings of at most 128 characters with no NUL.
- Every metric quota requires `window_seconds` (integer from 1 through
  31,536,000), `soft_limit` (non-negative finite number), and `hard_limit`
  (non-negative finite number) with `soft_limit <= hard_limit`.
- Limits and usage are non-negative finite numbers; booleans are rejected
  everywhere a number is expected. The amount may be zero to test a boundary.
- A hard limit denies only when `projected > hard_limit`; equality is allowed.
  A soft limit warns only when `projected > soft_limit`; equality is not a
  warning. Exact boundaries are therefore deterministic and predictable.
- Unknown tenants resolve to `default_plan` and emit
  `tenant_defaulted:<tenant>-><plan>`. Unknown metrics are denied with
  `matched_rule=unknown-metric`; they are never assigned a default quota.
- Overrides match when `tenant` is exact or `*`, `plan` is exact or `*`, and
  `metric` is exact or `*`; omitted selectors become `*`.
- An override is active while `now < expires_at`; when `now == expires_at` it
  is expired and ignored. Overrides without `expires_at` never expire.
- Active matching overrides are ordered by specificity: exact tenant before
  wildcard, exact plan before wildcard, exact metric before wildcard, then
  `override_id` ascending. The first override supplies any fields it defines;
  omitted fields inherit from the plan quota.
- If a merge yields `soft_limit > hard_limit`, the soft limit is clamped down to
  the hard limit and `soft_clamped_to_hard` is added to diagnostics.
- `apply_override` requires a non-empty `reason` of at most 500 characters and
  at least one of `soft_limit`, `hard_limit`, or `window_seconds`. Duplicate
  `override_id` values are rejected, including duplicates supplied at
  construction.
- The reset time is the next aligned boundary:
  `(floor(now / window_seconds) + 1) * window_seconds`, computed from the
  injected clock only.
- Each public evaluation reads the clock once. `policy_report` reads it once
  even when it embeds a tenant status. The registry is mutated only by a
  successful `apply_override`; no counters are stored.

## Workflow

```mermaid
flowchart TD
    A[check_quota tenant metric amount usage clock] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C[read injected clock once]
    C --> D[resolve tenant plan or default]
    D --> E{metric configured}
    E -->|no| F[deny unknown-metric]
    E -->|yes| G[find active matching overrides]
    G --> H[sort by specificity then override_id]
    H --> I[merge first override with plan quota]
    I --> J{soft exceeds hard}
    J -->|yes| K[clamp soft to hard and diagnose]
    J -->|no| L[compute projected usage]
    K --> L
    L --> M{projected above hard}
    M -->|yes| N[deny hard-limit or override-hard-limit]
    M -->|no| O{projected above soft}
    O -->|yes| P[allow soft-limit warning]
    O -->|no| Q[allow within-quota]
    N --> R[return verdict with reasons and diagnostics]
    F --> R
    P --> R
    Q --> R
```

## Python

```python
"""Deterministic rate and quota policy evaluation (stdlib only)."""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping, Sequence
from typing import Any

MAX_ID_LENGTH = 128
MAX_PLANS = 256
MAX_OVERRIDES = 1_024
MAX_WINDOW_SECONDS = 31_536_000
MAX_REASON_LENGTH = 500
DEFAULT_PLAN_NAME = "free"
LIMIT_KEYS = ("window_seconds", "soft_limit", "hard_limit")
OVERRIDE_KEYS = frozenset({
    "override_id", "tenant", "plan", "metric", "soft_limit", "hard_limit",
    "window_seconds", "expires_at", "reason",
})


def _validate_text(value: Any, label: str, max_length: int = MAX_ID_LENGTH) -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if value.strip() == "":
        raise ValueError(f"{label} must be non-empty")
    if "\x00" in value:
        raise ValueError(f"{label} must not contain NUL characters")
    if len(value) > max_length:
        raise ValueError(f"{label} must be at most {max_length} characters")
    return value


def _validate_number(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    numeric = float(value)
    if not math.isfinite(numeric):
        raise ValueError(f"{label} must be finite")
    if numeric < 0.0:
        raise ValueError(f"{label} must be non-negative")
    return numeric


def _validate_window(value: Any, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an integer")
    if not 1 <= value <= MAX_WINDOW_SECONDS:
        raise ValueError(f"{label} must be between 1 and {MAX_WINDOW_SECONDS}")
    return value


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


def _normalize_limits(raw: Any, label: str) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise TypeError(f"{label} must be a mapping")
    unknown = set(raw) - set(LIMIT_KEYS)
    if unknown:
        raise ValueError(f"{label} has unknown fields: {sorted(unknown)}")
    for key in LIMIT_KEYS:
        if key not in raw:
            raise ValueError(f"{label} is missing {key}")
    window = _validate_window(raw["window_seconds"], f"{label}.window_seconds")
    soft = _validate_number(raw["soft_limit"], f"{label}.soft_limit")
    hard = _validate_number(raw["hard_limit"], f"{label}.hard_limit")
    if soft > hard:
        raise ValueError(f"{label} soft_limit must not exceed hard_limit")
    return {"window_seconds": window, "soft_limit": soft, "hard_limit": hard}


def _normalize_override(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise TypeError("override must be a mapping")
    unknown = set(raw) - OVERRIDE_KEYS
    if unknown:
        raise ValueError(f"override has unknown fields: {sorted(unknown)}")
    override_id = _validate_text(raw.get("override_id"), "override.override_id")
    reason = _validate_text(raw.get("reason"), "override.reason", MAX_REASON_LENGTH)
    normalized: dict[str, Any] = {
        "override_id": override_id,
        "tenant": _validate_text(raw.get("tenant", "*"), "override.tenant"),
        "plan": _validate_text(raw.get("plan", "*"), "override.plan"),
        "metric": _validate_text(raw.get("metric", "*"), "override.metric"),
        "soft_limit": None,
        "hard_limit": None,
        "window_seconds": None,
        "expires_at": None,
        "reason": reason,
    }
    provided = False
    for key in ("soft_limit", "hard_limit"):
        if raw.get(key) is not None:
            normalized[key] = _validate_number(raw[key], f"override.{key}")
            provided = True
    if raw.get("window_seconds") is not None:
        normalized["window_seconds"] = _validate_window(
            raw["window_seconds"], "override.window_seconds"
        )
        provided = True
    if raw.get("expires_at") is not None:
        normalized["expires_at"] = _validate_number(raw["expires_at"], "override.expires_at")
    if not provided:
        raise ValueError("override must set soft_limit, hard_limit, or window_seconds")
    soft, hard = normalized["soft_limit"], normalized["hard_limit"]
    if soft is not None and hard is not None and soft > hard:
        raise ValueError("override.soft_limit must not exceed override.hard_limit")
    return normalized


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


class RatePolicy:
    """Immutable plan catalogue plus an override registry and injected clock."""

    def __init__(self, plans: Mapping[str, Mapping[str, Mapping[str, Any]]],
                 tenants: Mapping[str, str] | None = None,
                 overrides: Sequence[Mapping[str, Any]] | None = None,
                 default_plan: str = DEFAULT_PLAN_NAME,
                 clock: Callable[[], float] | None = None) -> None:
        if not isinstance(plans, Mapping):
            raise TypeError("plans must be a mapping")
        if not plans:
            raise ValueError("plans must not be empty")
        if len(plans) > MAX_PLANS:
            raise ValueError(f"plans must contain at most {MAX_PLANS} entries")
        normalized_plans: dict[str, dict[str, dict[str, Any]]] = {}
        for raw_plan, raw_metrics in plans.items():
            plan_name = _validate_text(raw_plan, "plan name")
            if not isinstance(raw_metrics, Mapping) or not raw_metrics:
                raise ValueError(f"plan {plan_name!r} must define at least one metric")
            metrics: dict[str, dict[str, Any]] = {}
            for raw_metric, raw_quota in raw_metrics.items():
                metric = _validate_text(raw_metric, "metric name")
                metrics[metric] = _normalize_limits(raw_quota, f"plans.{plan_name}.{metric}")
            normalized_plans[plan_name] = metrics
        default = _validate_text(default_plan, "default_plan")
        if default not in normalized_plans:
            raise ValueError(f"default_plan {default!r} is not defined in plans")
        normalized_tenants: dict[str, str] = {}
        if tenants is not None:
            if not isinstance(tenants, Mapping):
                raise TypeError("tenants must be a mapping")
            for raw_tenant, raw_plan in tenants.items():
                tenant = _validate_text(raw_tenant, "tenant")
                plan = _validate_text(raw_plan, f"tenants.{tenant}")
                if plan not in normalized_plans:
                    raise ValueError(f"tenant {tenant!r} references unknown plan {plan!r}")
                normalized_tenants[tenant] = plan
        self._plans = normalized_plans
        self._tenants = normalized_tenants
        self._default_plan = default
        self._clock = clock
        self._overrides: list[dict[str, Any]] = []
        if overrides is not None:
            if isinstance(overrides, (str, bytes)) or not isinstance(overrides, Sequence):
                raise TypeError("overrides must be a sequence of mappings")
            if len(overrides) > MAX_OVERRIDES:
                raise ValueError(f"overrides must contain at most {MAX_OVERRIDES} entries")
            seen: set[str] = set()
            for raw in overrides:
                override = _normalize_override(raw)
                if override["override_id"] in seen:
                    raise ValueError(f"duplicate override_id {override['override_id']!r}")
                seen.add(override["override_id"])
                self._overrides.append(override)

    def _resolve_clock(self, clock: Callable[[], float] | None) -> float:
        return _read_clock(clock if clock is not None else self._clock)

    def _resolve_plan(self, tenant: str, diagnostics: list[str]) -> str:
        plan = self._tenants.get(tenant)
        if plan is None:
            plan = self._default_plan
            diagnostics.append(f"tenant_defaulted:{tenant}->{plan}")
        else:
            diagnostics.append(f"tenant_plan:{plan}")
        return plan

    def _resolve_quota(self, tenant: str, plan: str, metric: str, now: float,
                       diagnostics: list[str]) -> tuple[dict[str, Any], str | None]:
        base = self._plans[plan][metric]
        effective = dict(base)
        override_id: str | None = None
        matching: list[dict[str, Any]] = []
        for override in self._overrides:
            expires = override["expires_at"]
            if expires is not None and now >= expires:
                continue
            if override["tenant"] not in ("*", tenant):
                continue
            if override["plan"] not in ("*", plan):
                continue
            if override["metric"] not in ("*", metric):
                continue
            matching.append(override)
        matching.sort(key=lambda item: (
            -(item["tenant"] != "*"),
            -(item["plan"] != "*"),
            -(item["metric"] != "*"),
            item["override_id"],
        ))
        if matching:
            chosen = matching[0]
            override_id = chosen["override_id"]
            for key in LIMIT_KEYS:
                if chosen[key] is not None:
                    effective[key] = chosen[key]
            diagnostics.append(f"override_applied:{override_id}")
            if len(matching) > 1:
                diagnostics.append(f"override_candidates:{len(matching)}")
        if effective["soft_limit"] > effective["hard_limit"]:
            effective["soft_limit"] = effective["hard_limit"]
            diagnostics.append("soft_clamped_to_hard")
        return effective, override_id

    def check_quota(self, tenant: str, metric: str, amount: float, usage: float = 0.0,
                    clock: Callable[[], float] | None = None) -> dict[str, Any]:
        tenant = _validate_text(tenant, "tenant")
        metric = _validate_text(metric, "metric")
        amount_value = _validate_number(amount, "amount")
        used_value = _validate_number(usage, "usage")
        now = self._resolve_clock(clock)
        diagnostics: list[str] = []
        plan = self._resolve_plan(tenant, diagnostics)
        projected = used_value + amount_value
        if metric not in self._plans[plan]:
            reason = f"metric {metric!r} is not governed by plan {plan!r}"
            return {
                "allowed": False, "decision": "deny", "matched_rule": "unknown-metric",
                "reason": reason, "reasons": [reason],
                "tenant": tenant, "plan": plan, "metric": metric,
                "amount": amount_value, "used": used_value, "projected": projected,
                "window_seconds": None, "soft_limit": None, "hard_limit": None,
                "remaining_soft": None, "remaining_hard": None,
                "soft_exceeded": False, "hard_exceeded": False, "warning": "",
                "reset_at": None, "override_applied": False, "override_id": None,
                "evaluated_at": now,
                "diagnostics": diagnostics + [f"unknown_metric:{metric}"],
            }
        effective, override_id = self._resolve_quota(tenant, plan, metric, now, diagnostics)
        soft = effective["soft_limit"]
        hard = effective["hard_limit"]
        window = effective["window_seconds"]
        reset_at = (math.floor(now / window) + 1) * window
        soft_exceeded = projected > soft
        hard_exceeded = projected > hard
        prefix = "override-" if override_id is not None else ""
        if hard_exceeded:
            allowed = False
            decision = "deny"
            matched_rule = f"{prefix}hard-limit"
            reason = (f"projected usage {projected:g} exceeds hard limit {hard:g} "
                      f"for {metric} in window {window}s")
            warning = ""
        elif soft_exceeded:
            allowed = True
            decision = "allow"
            matched_rule = f"{prefix}soft-limit"
            reason = (f"projected usage {projected:g} exceeds soft limit {soft:g} "
                      f"but remains within hard limit {hard:g}")
            warning = f"soft limit exceeded for {metric}: {projected:g} > {soft:g}"
        else:
            allowed = True
            decision = "allow"
            matched_rule = f"{prefix}within-quota"
            reason = (f"projected usage {projected:g} is within soft limit {soft:g} "
                      f"and hard limit {hard:g}")
            warning = ""
        reasons = [reason]
        if override_id is not None:
            reasons.append(f"override {override_id!r} applied to {tenant}/{metric}")
        if not allowed:
            diagnostics.append(f"hard_exceeded:{metric}")
        elif soft_exceeded:
            diagnostics.append(f"soft_exceeded:{metric}")
        else:
            diagnostics.append(f"within_quota:{metric}")
        return {
            "allowed": allowed, "decision": decision, "matched_rule": matched_rule,
            "reason": reason, "reasons": reasons,
            "tenant": tenant, "plan": plan, "metric": metric,
            "amount": amount_value, "used": used_value, "projected": projected,
            "window_seconds": window, "soft_limit": soft, "hard_limit": hard,
            "remaining_soft": max(0.0, soft - projected),
            "remaining_hard": max(0.0, hard - projected),
            "soft_exceeded": soft_exceeded, "hard_exceeded": hard_exceeded,
            "warning": warning, "reset_at": reset_at,
            "override_applied": override_id is not None, "override_id": override_id,
            "evaluated_at": now, "diagnostics": diagnostics,
        }

    def _quota_status_at(self, tenant: str, usage: Mapping[str, Any] | None,
                         now: float, metric: str | None = None) -> dict[str, Any]:
        if usage is None:
            usage = {}
        if not isinstance(usage, Mapping):
            raise TypeError("usage must be a mapping of metric to used units")
        validated_usage: dict[str, float] = {}
        for raw_metric, raw_used in usage.items():
            name = _validate_text(raw_metric, "usage metric")
            validated_usage[name] = _validate_number(raw_used, f"usage.{name}")
        diagnostics: list[str] = []
        plan = self._resolve_plan(tenant, diagnostics)
        metrics_config = self._plans[plan]
        if metric is not None:
            metric = _validate_text(metric, "metric")
        names = [metric] if metric is not None else sorted(metrics_config)
        entries: dict[str, dict[str, Any]] = {}
        for name in names:
            if name not in metrics_config:
                diagnostics.append(f"unknown_metric:{name}")
                continue
            used = validated_usage.get(name, 0.0)
            effective, override_id = self._resolve_quota(tenant, plan, name, now, diagnostics)
            soft = effective["soft_limit"]
            hard = effective["hard_limit"]
            window = effective["window_seconds"]
            if used > hard:
                status = "hard-exceeded"
            elif used > soft:
                status = "soft-exceeded"
            else:
                status = "ok"
            reset_at = (math.floor(now / window) + 1) * window
            entries[name] = {
                "used": used, "window_seconds": window,
                "soft_limit": soft, "hard_limit": hard,
                "remaining_soft": max(0.0, soft - used),
                "remaining_hard": max(0.0, hard - used),
                "soft_exceeded": used > soft, "hard_exceeded": used > hard,
                "status": status, "reset_at": reset_at,
                "override_applied": override_id is not None,
                "override_id": override_id,
            }
        known_metric = metric in metrics_config if metric is not None else True
        any_soft = any(entry["soft_exceeded"] for entry in entries.values())
        any_hard = any(entry["hard_exceeded"] for entry in entries.values())
        reasons = [
            f"{name}: {entry['status']} at {entry['used']:g}/{entry['hard_limit']:g}"
            for name, entry in entries.items()
        ]
        if not reasons:
            reasons = [f"metric {metric!r} is not governed by plan {plan!r}"]
        return {
            "tenant": tenant, "plan": plan, "evaluated_at": now,
            "known_metric": known_metric, "metrics": entries,
            "any_soft_exceeded": any_soft, "any_hard_exceeded": any_hard,
            "reasons": reasons, "diagnostics": diagnostics,
        }

    def quota_status(self, tenant: str, usage: Mapping[str, Any] | None = None,
                     clock: Callable[[], float] | None = None,
                     metric: str | None = None) -> dict[str, Any]:
        tenant = _validate_text(tenant, "tenant")
        now = self._resolve_clock(clock)
        return self._quota_status_at(tenant, usage, now, metric)

    def apply_override(self, override: Mapping[str, Any]) -> dict[str, Any]:
        normalized = _normalize_override(override)
        if len(self._overrides) >= MAX_OVERRIDES:
            raise ValueError(f"override registry is limited to {MAX_OVERRIDES} entries")
        if any(item["override_id"] == normalized["override_id"] for item in self._overrides):
            raise ValueError(f"duplicate override_id {normalized['override_id']!r}")
        self._overrides.append(normalized)
        return {
            "applied": True,
            "override_id": normalized["override_id"],
            "override": dict(normalized),
            "override_count": len(self._overrides),
            "diagnostics": [f"override_registered:{normalized['override_id']}"],
        }

    def policy_report(self, clock: Callable[[], float] | None = None,
                      tenant: str | None = None,
                      usage: Mapping[str, Any] | None = None) -> dict[str, Any]:
        now = self._resolve_clock(clock)
        if tenant is None and usage is not None:
            raise ValueError("usage requires a tenant")
        plans_snapshot = {
            plan: {
                metric: dict(quota)
                for metric, quota in sorted(metrics.items())
            }
            for plan, metrics in sorted(self._plans.items())
        }
        overrides_snapshot = []
        active_count = 0
        for override in sorted(self._overrides, key=lambda item: item["override_id"]):
            expires = override["expires_at"]
            active = expires is None or now < expires
            active_count += int(active)
            entry = dict(override)
            entry["active"] = active
            entry["expired"] = expires is not None and now >= expires
            overrides_snapshot.append(entry)
        tenant_report = None
        if tenant is not None:
            tenant = _validate_text(tenant, "tenant")
            tenant_report = self._quota_status_at(tenant, usage, now)
        return {
            "evaluated_at": now,
            "default_plan": self._default_plan,
            "plans": plans_snapshot,
            "tenants": dict(sorted(self._tenants.items())),
            "overrides": overrides_snapshot,
            "plan_count": len(plans_snapshot),
            "tenant_count": len(self._tenants),
            "override_count": len(overrides_snapshot),
            "active_override_count": active_count,
            "expired_override_count": len(overrides_snapshot) - active_count,
            "tenant_report": tenant_report,
            "diagnostics": ["report_generated", f"clock:{now:.3f}"],
        }


def check_quota(policy: RatePolicy, tenant: str, metric: str, amount: float,
                usage: float = 0.0,
                clock: Callable[[], float] | None = None) -> dict[str, Any]:
    """Evaluate a quota request against a configured RatePolicy."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.check_quota(tenant, metric, amount, usage, clock)


def quota_status(policy: RatePolicy, tenant: str,
                 usage: Mapping[str, Any] | None = None,
                 clock: Callable[[], float] | None = None,
                 metric: str | None = None) -> dict[str, Any]:
    """Return per-metric quota status for a tenant at one clock value."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.quota_status(tenant, usage, clock, metric)


def apply_override(policy: RatePolicy, override: Mapping[str, Any]) -> dict[str, Any]:
    """Register a quota override and return the registration result."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.apply_override(override)


def policy_report(policy: RatePolicy, clock: Callable[[], float] | None = None,
                  tenant: str | None = None,
                  usage: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Return a deterministic configuration and override report."""
    if not isinstance(policy, RatePolicy):
        raise TypeError("policy must be a RatePolicy")
    return policy.policy_report(clock, tenant, usage)
```

## Tests

### Input

```yaml
tenant: tenant-a
metric: requests
amount: 80
usage: 25
clock: 120
plan: free
window_seconds: 60
soft_limit: 50
hard_limit: 100
```

### Expected

```yaml
allowed: false
decision: deny
matched_rule: hard-limit
projected: 105
reset_at: 180
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def make_policy(clock=None):
    plans = {
        "free": {
            "requests": {"window_seconds": 60, "soft_limit": 50, "hard_limit": 100},
            "tokens": {"window_seconds": 3600, "soft_limit": 5000, "hard_limit": 10000},
        },
        "pro": {
            "requests": {"window_seconds": 60, "soft_limit": 500, "hard_limit": 1000},
            "tokens": {"window_seconds": 3600, "soft_limit": 50000, "hard_limit": 100000},
        },
    }
    tenants = {"tenant-a": "free", "tenant-b": "pro"}
    return RatePolicy(plans, tenants=tenants, clock=clock)


def test_within_quota_allows_and_reports_reset():
    clock = FakeClock(120.0)
    policy = make_policy(clock)
    result = check_quota(policy, "tenant-a", "requests", 10, 5)
    assert result["allowed"] is True
    assert result["decision"] == "allow"
    assert result["matched_rule"] == "within-quota"
    assert result["projected"] == 15.0
    assert result["remaining_soft"] == 35.0
    assert result["remaining_hard"] == 85.0
    assert result["soft_exceeded"] is False
    assert result["hard_exceeded"] is False
    assert result["warning"] == ""
    assert result["window_seconds"] == 60
    assert result["reset_at"] == 180
    assert result["override_applied"] is False
    assert result["diagnostics"] == ["tenant_plan:free", "within_quota:requests"]


def test_soft_limit_warns_but_allows_and_boundaries_are_strict():
    clock = FakeClock(0.0)
    policy = make_policy(clock)
    at_soft = policy.check_quota("tenant-a", "requests", 50, 0)
    assert at_soft["allowed"] is True
    assert at_soft["soft_exceeded"] is False
    assert at_soft["matched_rule"] == "within-quota"
    above_soft = policy.check_quota("tenant-a", "requests", 51, 0)
    assert above_soft["allowed"] is True
    assert above_soft["decision"] == "allow"
    assert above_soft["matched_rule"] == "soft-limit"
    assert above_soft["soft_exceeded"] is True
    assert above_soft["hard_exceeded"] is False
    assert "soft limit exceeded" in above_soft["warning"]
    at_hard = policy.check_quota("tenant-a", "requests", 100, 0)
    assert at_hard["allowed"] is True
    assert at_hard["soft_exceeded"] is True
    assert at_hard["hard_exceeded"] is False
    above_hard = policy.check_quota("tenant-a", "requests", 80, 25)
    assert above_hard["allowed"] is False
    assert above_hard["decision"] == "deny"
    assert above_hard["matched_rule"] == "hard-limit"
    assert above_hard["projected"] == 105.0
    assert above_hard["hard_exceeded"] is True
    assert above_hard["reset_at"] == 60


def test_unknown_metric_denies_and_unknown_tenant_uses_default_plan():
    clock = FakeClock(0.0)
    policy = make_policy(clock)
    unknown = policy.check_quota("tenant-a", "bandwidth", 1, 0)
    assert unknown["allowed"] is False
    assert unknown["decision"] == "deny"
    assert unknown["matched_rule"] == "unknown-metric"
    assert unknown["soft_limit"] is None
    assert unknown["diagnostics"][-1] == "unknown_metric:bandwidth"
    fallback = policy.check_quota("tenant-z", "requests", 10, 0)
    assert fallback["allowed"] is True
    assert fallback["plan"] == "free"
    assert "tenant_defaulted:tenant-z->free" in fallback["diagnostics"]


def test_apply_override_tightens_and_expands_quota_with_expiry_boundary():
    clock = FakeClock(500.0)
    policy = make_policy(clock)
    registration = apply_override(policy, {
        "override_id": "ov-tight",
        "tenant": "tenant-a",
        "metric": "requests",
        "hard_limit": 20,
        "reason": "incident containment",
        "expires_at": 1000.0,
    })
    assert registration["applied"] is True
    assert registration["override_id"] == "ov-tight"
    assert registration["override_count"] == 1
    verdict = policy.check_quota("tenant-a", "requests", 15, 10)
    assert verdict["allowed"] is False
    assert verdict["matched_rule"] == "override-hard-limit"
    assert verdict["override_id"] == "ov-tight"
    assert verdict["soft_limit"] == 20.0
    assert verdict["hard_limit"] == 20.0
    assert "soft_clamped_to_hard" in verdict["diagnostics"]
    clock.advance(499.999)
    still_active = policy.check_quota("tenant-a", "requests", 5, 0)
    assert still_active["override_id"] == "ov-tight"
    clock.advance(0.001)
    expired = policy.check_quota("tenant-a", "requests", 51, 0)
    assert expired["override_id"] is None
    assert expired["matched_rule"] == "soft-limit"
    report = policy.policy_report()
    assert report["active_override_count"] == 0
    assert report["expired_override_count"] == 1
    assert report["overrides"][0]["expired"] is True


def test_override_specificity_prefers_exact_fields_then_identifier():
    clock = FakeClock(0.0)
    policy = RatePolicy(
        {
            "free": {"requests": {"window_seconds": 60, "soft_limit": 50, "hard_limit": 100}},
            "pro": {"requests": {"window_seconds": 60, "soft_limit": 500, "hard_limit": 1000}},
        },
        tenants={"a": "free", "b": "pro"},
        overrides=[
            {"override_id": "wild", "tenant": "*", "metric": "requests",
             "hard_limit": 30, "reason": "global baseline"},
            {"override_id": "plan", "plan": "free", "metric": "requests",
             "hard_limit": 40, "reason": "free plan baseline"},
            {"override_id": "tenant-b", "tenant": "b", "metric": "requests",
             "hard_limit": 600, "reason": "enterprise exception"},
        ],
        clock=clock,
    )
    free = policy.check_quota("a", "requests", 35, 0)
    assert free["override_id"] == "plan"
    assert free["hard_limit"] == 40.0
    assert free["allowed"] is True
    assert "override_candidates:2" in free["diagnostics"]
    pro = policy.check_quota("b", "requests", 700, 0)
    assert pro["override_id"] == "tenant-b"
    assert pro["hard_limit"] == 600.0
    assert pro["allowed"] is False
    assert pro["matched_rule"] == "override-hard-limit"
    unknown = policy.check_quota("c", "requests", 31, 0)
    assert unknown["plan"] == "free"
    assert unknown["override_id"] == "plan"
    policy.apply_override({
        "override_id": "exact-c", "tenant": "c", "metric": "requests",
        "hard_limit": 25, "reason": "specific tenant",
    })
    exact = policy.check_quota("c", "requests", 26, 0)
    assert exact["override_id"] == "exact-c"
    assert exact["matched_rule"] == "override-hard-limit"


def test_override_can_change_window_and_loosen_limits():
    clock = FakeClock(90.0)
    policy = make_policy(clock)
    policy.apply_override({
        "override_id": "ov-window", "tenant": "tenant-b", "metric": "requests",
        "window_seconds": 300, "soft_limit": 2000, "hard_limit": 3000,
        "reason": "burst campaign",
    })
    result = policy.check_quota("tenant-b", "requests", 2500, 0)
    assert result["allowed"] is True
    assert result["matched_rule"] == "override-soft-limit"
    assert result["window_seconds"] == 300
    assert result["reset_at"] == 300


def test_invalid_override_leaves_registry_unchanged():
    policy = make_policy(FakeClock(0.0))
    policy.apply_override({"override_id": "ov-1", "metric": "requests",
                           "hard_limit": 60, "reason": "temporary cap"})
    expect_error(ValueError, lambda: policy.apply_override({
        "override_id": "ov-1", "metric": "requests", "hard_limit": 70,
        "reason": "duplicate id"}))
    expect_error(ValueError, lambda: policy.apply_override({
        "override_id": "ov-2", "metric": "requests", "reason": "no limits"}))
    expect_error(ValueError, lambda: policy.apply_override({
        "override_id": "ov-3", "metric": "requests", "soft_limit": 90,
        "hard_limit": 70, "reason": "inverted limits"}))
    expect_error(TypeError, lambda: policy.apply_override({
        "override_id": 7, "metric": "requests", "hard_limit": 10, "reason": "bad id"}))
    expect_error(ValueError, lambda: policy.apply_override({
        "override_id": "ov-5", "metric": "requests", "hard_limit": 10,
        "reason": "unknown key", "banana": 1}))
    report = policy.policy_report()
    assert report["override_count"] == 1
    assert report["overrides"][0]["override_id"] == "ov-1"


def test_quota_status_and_policy_report_are_deterministic():
    clock = FakeClock(120.0)
    policy = make_policy(clock)
    policy.apply_override({"override_id": "ov-status", "tenant": "tenant-a",
                           "metric": "tokens", "hard_limit": 4000,
                           "reason": "lower token ceiling"})
    status = quota_status(policy, "tenant-a", {"requests": 55, "tokens": 4500})
    assert status["tenant"] == "tenant-a"
    assert status["plan"] == "free"
    assert status["any_soft_exceeded"] is True
    assert status["any_hard_exceeded"] is True
    assert status["metrics"]["requests"]["status"] == "soft-exceeded"
    assert status["metrics"]["requests"]["remaining_hard"] == 45.0
    assert status["metrics"]["tokens"]["status"] == "hard-exceeded"
    assert status["metrics"]["tokens"]["override_id"] == "ov-status"
    assert status["metrics"]["tokens"]["hard_limit"] == 4000.0
    only = policy.quota_status("tenant-a", {"requests": 10}, metric="requests")
    assert list(only["metrics"]) == ["requests"]
    missing = policy.quota_status("tenant-a", {}, metric="bandwidth")
    assert missing["known_metric"] is False
    assert missing["metrics"] == {}
    report = policy.policy_report(tenant="tenant-a", usage={"requests": 10})
    assert report["plan_count"] == 2
    assert report["tenant_count"] == 2
    assert report["default_plan"] == "free"
    assert report["tenant_report"]["metrics"]["requests"]["used"] == 10.0
    assert report == policy.policy_report(tenant="tenant-a", usage={"requests": 10})


def test_clock_is_read_once_per_call_and_validation_rejects_bad_inputs():
    calls = []

    def clock():
        calls.append(1)
        return 30.0

    policy = make_policy(clock)
    policy.check_quota("tenant-a", "requests", 1, 0)
    assert len(calls) == 1
    policy.quota_status("tenant-a", {})
    assert len(calls) == 2
    policy.policy_report(tenant="tenant-a")
    assert len(calls) == 3
    expect_error(TypeError, lambda: policy.check_quota("tenant-a", "requests", True, 0))
    expect_error(ValueError, lambda: policy.check_quota("tenant-a", "requests", -1, 0))
    expect_error(ValueError, lambda: policy.check_quota("tenant-a", "requests", 1, float("nan")))
    expect_error(ValueError, lambda: policy.check_quota("", "requests", 1, 0))
    expect_error(TypeError, lambda: policy.quota_status("tenant-a", []))
    expect_error(ValueError, lambda: policy.quota_status("tenant-a", {"requests": -1}))
    expect_error(ValueError, lambda: policy.policy_report(usage={"requests": 1}))
    expect_error(TypeError, lambda: policy.policy_report(clock="noon", tenant="tenant-a"))
    expect_error(TypeError, lambda: policy.policy_report(clock=lambda: "now", tenant="tenant-a"))
    expect_error(ValueError, lambda: policy.policy_report(clock=lambda: float("inf")))
    expect_error(TypeError, lambda: check_quota({}, "tenant-a", "requests", 1, 0))
    expect_error(TypeError, lambda: apply_override("policy", {}))
    expect_error(TypeError, lambda: policy.apply_override([]))


def test_policy_configuration_validation_and_initial_overrides():
    valid_quota = {"window_seconds": 60, "soft_limit": 10, "hard_limit": 20}
    expect_error(TypeError, lambda: RatePolicy([]))
    expect_error(ValueError, lambda: RatePolicy({}))
    expect_error(ValueError, lambda: RatePolicy({"free": {}}))
    expect_error(ValueError, lambda: RatePolicy({"free": {"m": {
        "window_seconds": 60, "soft_limit": 30, "hard_limit": 20}}}))
    expect_error(ValueError, lambda: RatePolicy({"free": {"m": {
        "window_seconds": 0, "soft_limit": 1, "hard_limit": 2}}}))
    expect_error(TypeError, lambda: RatePolicy({"free": {"m": {
        "window_seconds": True, "soft_limit": 1, "hard_limit": 2}}}))
    expect_error(ValueError, lambda: RatePolicy({"free": {"m": {
        "window_seconds": 60, "soft_limit": 1}}}))
    expect_error(ValueError, lambda: RatePolicy({"free": {"m": valid_quota}},
                                                default_plan="missing"))
    expect_error(ValueError, lambda: RatePolicy({"free": {"m": valid_quota}},
                                                tenants={"t": "missing"}))
    policy = RatePolicy(
        {"free": {"requests": valid_quota}},
        default_plan="free",
        overrides=[{
            "override_id": "seed", "tenant": "*", "metric": "requests",
            "soft_limit": 5, "reason": "seed override",
        }],
    )
    assert policy.policy_report(clock=FakeClock(0.0))["override_count"] == 1
    expect_error(ValueError, lambda: RatePolicy(
        {"free": {"requests": valid_quota}},
        default_plan="free",
        overrides=[
            {"override_id": "dup", "metric": "requests", "hard_limit": 5, "reason": "one"},
            {"override_id": "dup", "metric": "requests", "hard_limit": 6, "reason": "two"},
        ],
    ))
    expect_error(TypeError, lambda: policy.apply_override({"override_id": "x",
        "metric": "requests", "hard_limit": True, "reason": "bad bool"}))


TESTS = [
    test_within_quota_allows_and_reports_reset,
    test_soft_limit_warns_but_allows_and_boundaries_are_strict,
    test_unknown_metric_denies_and_unknown_tenant_uses_default_plan,
    test_apply_override_tightens_and_expands_quota_with_expiry_boundary,
    test_override_specificity_prefers_exact_fields_then_identifier,
    test_override_can_change_window_and_loosen_limits,
    test_invalid_override_leaves_registry_unchanged,
    test_quota_status_and_policy_report_are_deterministic,
    test_clock_is_read_once_per_call_and_validation_rejects_bad_inputs,
    test_policy_configuration_validation_and_initial_overrides,
]


def _run_tests():
    for test in TESTS:
        test()
        print(f"PASS {test.__name__}")
    print(f"PASS {len(TESTS)} rate policy tests")


_run_tests()
```

## Examples

```python
clock = FakeClock(120.0)
policy = RatePolicy(
    plans={
        "free": {
            "requests": {"window_seconds": 60, "soft_limit": 50, "hard_limit": 100},
            "tokens": {"window_seconds": 3600, "soft_limit": 5000, "hard_limit": 10000},
        },
        "pro": {
            "requests": {"window_seconds": 60, "soft_limit": 500, "hard_limit": 1000},
            "tokens": {"window_seconds": 3600, "soft_limit": 50000, "hard_limit": 100000},
        },
    },
    tenants={"acme": "free", "globex": "pro"},
    clock=clock,
)

policy.apply_override({
    "override_id": "acme-burst",
    "tenant": "acme",
    "metric": "requests",
    "soft_limit": 150,
    "hard_limit": 250,
    "window_seconds": 60,
    "reason": "approved launch window",
})

for tenant, metric, amount, used in [
    ("acme", "requests", 20, 100),
    ("acme", "requests", 120, 150),
    ("acme", "requests", 200, 80),
    ("globex", "tokens", 20000, 10000),
]:
    verdict = policy.check_quota(tenant, metric, amount, used)
    print(f"{tenant:>6} {metric:>8} +{amount:<6} used={used:<6} "
          f"-> {verdict['decision']} via {verdict['matched_rule']} "
          f"projected={verdict['projected']:g}")

status = policy.quota_status("acme", {"requests": 160, "tokens": 6000})
print("status:", {name: entry["status"] for name, entry in status["metrics"].items()})
report = policy.policy_report(tenant="acme")
print("active overrides:", report["active_override_count"],
      "expired overrides:", report["expired_override_count"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-rate-policy`, `Rate and Quota Policy`, four capabilities |
| Tenant and plan quota resolution | Conformant | Plan lookup, unknown tenant fallback diagnostic |
| Fixed windows and reset calculation | Conformant | Aligned reset computed from injected clock and effective window |
| Soft and hard limit semantics | Conformant | Soft warns and allows, hard denies, strict boundaries tested |
| Deterministic override selection | Conformant | Specificity tuple then `override_id`, expiry at exact boundary |
| Override administration | Conformant | Validated registration, duplicate rejection, immutable plans |
| Status and policy reports | Conformant | Per-metric status, aggregate flags, configuration and override snapshot |
| Policy not limiter | Conformant | No counters, buckets, or implicit usage mutation |
| Structured reasons and diagnostics | Conformant | Every verdict and report includes ordered explanations |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Malformed plans or missing quota fields | Raises `TypeError` or `ValueError` at construction | Supply all three limit fields with valid types |
| `soft_limit` greater than `hard_limit` | Raises `ValueError` at construction or override application | Order limits correctly |
| Default plan not defined or tenant references missing plan | Raises `ValueError` | Declare referenced plans and default plan |
| Unknown tenant | Uses default plan and adds `tenant_defaulted` diagnostic | Add explicit tenant binding if intended |
| Unknown metric | Returns deny with `unknown-metric`; no default quota | Use configured metric or extend plan |
| Projected usage above soft but not hard | Allows with warning and `soft-limit` rule | Throttle client or raise limits |
| Projected usage above hard | Denies with `hard-limit` rule and zero remaining | Retry after `reset_at` or apply justified override |
| Override missing id, reason, or limits | Raises `ValueError`; registry unchanged | Fix fields and retry |
| Duplicate override identifier | Raises `ValueError`; existing override retained | Use a new identifier |
| Override merged soft above hard | Soft clamps to hard with `soft_clamped_to_hard` diagnostic | Set consistent override limits |
| Override expires exactly at current clock | Override is inactive and ignored | Register a new override if still required |
| Invalid usage, amount, or clock | Raises `TypeError` or `ValueError` before decision | Pass finite non-negative numbers and callable clock |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `RatePolicy` | `RatePolicy(plans, tenants=None, overrides=None, default_plan="free", clock=None)` | Configured policy instance |
| `check_quota` | `check_quota(policy, tenant, metric, amount, usage=0.0, clock=None)` | Allow or deny verdict with limits, reset, override, diagnostics |
| `quota_status` | `quota_status(policy, tenant, usage=None, clock=None, metric=None)` | Per-metric status and aggregate exceeded flags |
| `apply_override` | `apply_override(policy, override)` | Registration result with normalized override and count |
| `policy_report` | `policy_report(policy, clock=None, tenant=None, usage=None)` | Plans, tenants, overrides, optional tenant status |
| Instance methods | `policy.check_quota(...)`, `policy.quota_status(...)`, `policy.apply_override(...)`, `policy.policy_report(...)` | Same results as module-level functions |
| `FakeClock` | `FakeClock(start=0.0)` with `.advance(seconds)` | Deterministic callable clock |

## Related Modules

- [Data Access Policy](./policy.mam) - role and classification access checks
- [Data Retention Policy](./retention-policy.mam) - retention deadlines and disposal verdicts
- [Content Safety Policy](./content-policy.mam) - text risk scanning and sanitization
- [Role Based Access Policy](./access-policy.mam) - RBAC authorization and reports
- [Policy System](../system.mam) - composition root for this example folder
- [Policy Template](../../../templates/policy/policy.mam) - canonical policy pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Policy templates](../../../templates/policy/)
- [Data Access Policy](./policy.mam)
