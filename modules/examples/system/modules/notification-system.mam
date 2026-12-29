---
# MAM Metadata
id: example-notification-system
name: Notification Dispatch System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes safe message template rendering, preference and category channel
  routing, and deterministic provider delivery with retries, backoff timestamps,
  and deduplication into one notification system with structured reporting.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - notification
  - composition

dependencies: []

capabilities:
  - compose_message
  - route_notification
  - deliver_notification
  - notification_report

permissions:
  filesystem:
    - read
---

# Notification Dispatch System

## Purpose

Notifications fail in quiet ways: a malformed template leaks a placeholder, an opted-out recipient still
receives a message, a provider times out and the same alert is sent twice. This system wires four parts into one
deterministic pipeline to make those failures visible and testable: `compose_message` validates and renders
templates safely, `route_notification` selects channels from category defaults, explicit requests, and recipient
preferences, `deliver_notification` runs deterministic provider attempts with retry backoff and deduplication,
and `notification_report` aggregates outcomes and diagnostics.

The system owns ordering, run records, and the stop-at-first-invalid-stage rule; delivery outcomes such as
partial or failed are reported as data with diagnostics rather than hidden exceptions. The delivery center is a
pure in-memory provider simulation configured by deterministic failure counts; no network, filesystem, process,
sleeping, or random source is used, and timestamps come from an injected clock.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| notification_id | string | Yes | Unique notification identifier and default deduplication key |
| recipient | string | Yes | Recipient key used for preferences |
| category | string | Yes | `security`, `transactional`, `marketing`, or `reminder` |
| template | string | Yes | Body template up to 2000 characters using plain `{name}` placeholders |
| variables | mapping | No | String or integer placeholder values; defaults to empty |
| subject | string or null | No | Optional subject template up to 200 characters |
| channels | list | No | Optional non-empty subset of `email`, `sms`, `push` overriding category defaults |
| dedup_key | string | No | Optional non-empty deduplication key; defaults to `notification_id` |
| preferences | mapping | No | Recipient to channel boolean map; missing flags fall back to category defaults |
| provider_policy | mapping | No | Channel to `fail_attempts` count for deterministic provider behavior |
| max_attempts / retry_backoff_seconds | integer | No | Positive attempts cap and non-negative simulated delay; defaults `3` and `60` |
| clock | callable | No | Zero-argument callable returning a `datetime`; injected attempt timestamps |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `composed`, `routed`, `suppressed`, `delivered`, `partial`, `failed`, `duplicate`, `reported`, `rejected`, or `completed` |
| body / subject | string or null | Rendered message body and optional rendered subject |
| variables_used | list | Sorted placeholder names used by body and subject templates |
| template_hash | string | Deterministic hash of the body and subject templates |
| channels | list | Routed channel payloads with channel, recipient, subject, and body |
| route_id / dedup_key | string | Deterministic route identity and effective deduplication key |
| deliveries | list | Per-channel status, attempts, provider reference, timestamp, and error code |
| duplicate | boolean | True when delivery was suppressed as an idempotent duplicate |
| summary | object | Report counts by status and channel, attempts, retries, and diagnostics |
| notifications | list | Per-run compact rows returned by `notification_report` |
| diagnostics | list | Structured `code`/`severity`/`message`/`field` findings |

## Capabilities

### compose_message

Validate the body and optional subject templates with `string.Formatter`, accepting only plain identifier
placeholders and escaped braces while rejecting positional, attribute, index, conversion, and format-spec
syntax. Validate variables as strings or integers, render deterministically, enforce template and rendered
length limits, and return structured diagnostics for every missing or invalid element.

### route_notification

Validate the notification envelope and recipient preferences, resolve candidate channels from explicit channels
or category defaults ordered `email`, `sms`, `push`, and keep only enabled channels. Missing preference flags
fall back to per-category opt-in defaults; if no channel remains, routing succeeds with status `suppressed` and
a warning diagnostic. The route carries a deterministic `route_id` and effective `dedup_key`.

### deliver_notification

Deliver a routed notification channel by channel in route order using a `DeliveryCenter` configuration of
deterministic failure counts. Each channel attempts up to `max_attempts` times with attempt timestamps spaced by
`retry_backoff_seconds`; success mints a deterministic provider reference. The first processed payload for a
deduplication key is stored; identical replays return `duplicate`, changed payloads return `DEDUP_CONFLICT`, and
suppressed routes perform no provider work.

### notification_report

Aggregate system run records into deterministic totals: run count, status histogram, duplicate count, delivered
and failed counts per channel, total attempts, retries beyond the first attempt per channel, diagnostic code
counts, and per-notification rows. Invalid run sequences return structured diagnostics.

## Modules

| Module | Owns | Depends on | Capability |
|--------|------|------------|------------|
| `composing` | Safe template validation, placeholder substitution, message rendering | nothing | `compose_message` |
| `routing` | Category defaults, preference filtering, priority ordering, route identity | `composing` | `route_notification` |
| `delivery` | Deterministic provider attempts, retries, backoff timestamps, deduplication | `routing` | `deliver_notification` |
| `reporting` | Delivery, retry, duplicate, and diagnostic reporting | `delivery` | `notification_report` |

`PART_SPECS` declares the same names, capabilities, and dependency chain. `build_notification_system` installs
all four parts; `validate_wiring` returns `ok`, `installed`, `missing`, and declared parts. `install` rejects
duplicates, empty names, and non-callables.

## System Definition

- The system runs `compose_message -> route_notification -> deliver_notification` in order and records every
  outcome as a run entry with `status`, `failed_stage`, `duplicate`, stage results, and combined diagnostics.
- Invalid composition or routing stops the run with `status = rejected` and a named `failed_stage`; delivery
  outcomes `delivered`, `partial`, `failed`, `suppressed`, and `duplicate` are processed results with
  `failed_stage = null`.
- The delivery center owns deduplication and provider policy; its state holds records and keys only for processed routed deliveries, never for suppressed or refused-clock attempts.
- Deduplication keys are checked before the clock is resolved, so replays do not read the clock and clock failures do not consume a key.
- Provider behavior is fully deterministic: attempt `n` fails when `n <= fail_attempts`, otherwise succeeds with `retry_backoff_seconds * (n - 1)` added to the injected clock time.
- A failure of one channel does not stop later channels; overall status is `delivered` when all succeed, `partial` when some succeed, and `failed` when none succeed.
- Request, preference, route, and result mappings are never mutated and are returned as defensive copies.
- Configuration misuse raises `NotificationError`; capability refusals return structured diagnostics with `ok = false`.

## Rules

- Channel names are exactly `email`, `sms`, and `push`; candidate channels are always ordered `email`, `sms`, `push` regardless of request order.
- Category defaults: `security` selects email and push; `transactional` selects email; `marketing` selects
  email, sms, and push; `reminder` selects sms and push. Default opt-in when preferences omit a flag: security
  email and push, transactional email, marketing sms, reminder push.
- Explicit channel lists must be non-empty lists of known channels; duplicate names are collapsed, unknown names are refused with `UNKNOWN_CHANNEL`.
- Templates allow only identifiers matching `[A-Za-z_][A-Za-z0-9_]*`; format specs, conversions, attribute
  access, indexing, positional fields, and unbalanced braces are refused with `INVALID_TEMPLATE`.
- Variable values must be strings or non-boolean integers; booleans, floats, lists, and other objects are refused with `INVALID_VARIABLE`.
- Body templates are limited to 2000 characters and 4000 rendered characters; subject templates and rendered subjects are limited to 200 characters.
- A suppressed route is a valid routing outcome with a warning diagnostic `NO_ELIGIBLE_CHANNEL`; delivery of a suppressed route returns `suppressed` without touching the center.
- Duplicate route payload comparison covers notification id, dedup key, and every channel recipient, subject, and body; changed payloads sharing a key are refused with `DEDUP_CONFLICT`.
- Provider references are deterministic hashes of the route fingerprint, channel, and successful attempt number; timestamps are ISO 8601 UTC strings from the injected clock.
- Report `retries_total` counts attempts beyond the first per channel delivery; duplicate runs carry no deliveries and add zero attempts.

## Workflow

```mermaid
flowchart TD
    A[notification request] --> B[compose_message]
    B --> C{template and variables valid}
    C -->|no| R1[rejected at compose_message]
    C -->|yes| D[rendered subject and body]
    D --> E[route_notification]
    E --> F{notification and preferences valid}
    F -->|no| R2[rejected at route_notification]
    F -->|yes| G{eligible channels}
    G -->|none| S[suppressed with warning]
    G -->|some| H[route with dedup key and priority channels]
    H --> I[deliver_notification]
    I --> J{dedup key known}
    J -->|same payload| P[duplicate outcome]
    J -->|different payload| R3[rejected DEDUP_CONFLICT]
    J -->|new| K[resolve injected clock]
    K -->|fails| R4[rejected CLOCK_ERROR]
    K -->|ok| L[attempt channels with retries]
    L --> M{all, some, or none delivered}
    M --> N[delivered, partial, or failed]
    R1 --> O[run recorded]
    R2 --> O
    R3 --> O
    R4 --> O
    S --> O
    P --> O
    N --> O
    O --> Q[notification_report]
```

## Python

```python
"""Notification Dispatch System: templates, preference routing, deterministic delivery, and reports."""
from __future__ import annotations

import copy
import hashlib
import json
import re
import string
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

Clock = Callable[[], datetime]

CHANNELS = ("email", "sms", "push")
CATEGORY_CHANNELS: dict[str, tuple[str, ...]] = {
    "security": ("email", "push"),
    "transactional": ("email",),
    "marketing": ("email", "sms", "push"),
    "reminder": ("sms", "push"),
}
CATEGORY_DEFAULT_OPT_IN: dict[str, tuple[str, ...]] = {
    "security": ("email", "push"),
    "transactional": ("email",),
    "marketing": ("sms",),
    "reminder": ("push",),
}
RUN_STATUSES = ("delivered", "partial", "failed", "suppressed", "duplicate", "rejected")
PLACEHOLDER_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
MAX_TEMPLATE_LENGTH = 2000
MAX_SUBJECT_LENGTH = 200
MAX_MESSAGE_LENGTH = 4000
FORMATTER = string.Formatter()
PART_SPECS: tuple[dict[str, Any], ...] = (
    {
        "name": "composing",
        "capability": "compose_message",
        "requires": (),
        "owns": "safe template validation, placeholder substitution, and message rendering",
    },
    {
        "name": "routing",
        "capability": "route_notification",
        "requires": ("composing",),
        "owns": "category defaults, preference filtering, priority ordering, and route identity",
    },
    {
        "name": "delivery",
        "capability": "deliver_notification",
        "requires": ("routing",),
        "owns": "deterministic provider attempts, retries, backoff timestamps, and deduplication",
    },
    {
        "name": "reporting",
        "capability": "notification_report",
        "requires": ("delivery",),
        "owns": "delivery, retry, duplicate, and diagnostic reporting",
    },
)


class NotificationError(Exception):
    """Raised for invalid system configuration or wiring, never for a refused notification."""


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


def _parse_template(
    template: str,
    field_name: str,
    diagnostics: list[Diagnostic],
) -> tuple[list[tuple[str, str | None, str | None, str | None]], list[str]]:
    parts: list[tuple[str, str | None, str | None, str | None]] = []
    names: list[str] = []
    try:
        parsed = list(FORMATTER.parse(template))
    except ValueError as exc:
        diagnostics.append(_diag("INVALID_TEMPLATE", f"template is malformed: {exc}", field_name))
        return parts, names
    for literal, placeholder, format_spec, conversion in parsed:
        parts.append((literal, placeholder, format_spec, conversion))
        if placeholder is None:
            continue
        if not PLACEHOLDER_PATTERN.match(placeholder):
            diagnostics.append(
                _diag(
                    "INVALID_TEMPLATE",
                    f"placeholder {placeholder!r} must be a plain identifier",
                    field_name,
                )
            )
            continue
        if format_spec:
            diagnostics.append(
                _diag("INVALID_TEMPLATE", "format specifications are not supported", field_name)
            )
            continue
        if conversion:
            diagnostics.append(_diag("INVALID_TEMPLATE", "conversions are not supported", field_name))
            continue
        names.append(placeholder)
    return parts, names


def _render_parts(
    parts: Sequence[tuple[str, str | None, str | None, str | None]],
    variables: Mapping[str, Any],
) -> str:
    pieces: list[str] = []
    for literal, placeholder, _format_spec, _conversion in parts:
        pieces.append(literal)
        if placeholder is not None:
            pieces.append(str(variables[placeholder]))
    return "".join(pieces)


def compose_message(message: Mapping[str, Any]) -> dict[str, Any]:
    """Validate a template and variables, then render a deterministic subject and body."""
    stage = "compose_message"
    diagnostics: list[Diagnostic] = []
    if not isinstance(message, Mapping):
        return _refusal(
            stage,
            [_diag("INVALID_MESSAGE", "message must be a mapping", "message")],
            subject=None,
            body=None,
            variables_used=[],
            template_hash=None,
        )
    template = message.get("template")
    template_parts: list[tuple[str, str | None, str | None, str | None]] = []
    template_names: list[str] = []
    if not isinstance(template, str) or not template.strip():
        diagnostics.append(_diag("INVALID_TEMPLATE", "template must be a non-empty string", "template"))
    elif len(template) > MAX_TEMPLATE_LENGTH:
        diagnostics.append(
            _diag("TEMPLATE_TOO_LONG", f"template exceeds {MAX_TEMPLATE_LENGTH} characters", "template")
        )
    else:
        template_parts, template_names = _parse_template(template, "template", diagnostics)

    raw_subject = message.get("subject")
    subject_parts: list[tuple[str, str | None, str | None, str | None]] | None = None
    subject_names: list[str] = []
    if raw_subject is not None:
        if not isinstance(raw_subject, str) or not raw_subject.strip():
            diagnostics.append(_diag("INVALID_TEMPLATE", "subject must be a non-empty string", "subject"))
        elif len(raw_subject) > MAX_SUBJECT_LENGTH:
            diagnostics.append(
                _diag("SUBJECT_TOO_LONG", f"subject template exceeds {MAX_SUBJECT_LENGTH} characters", "subject")
            )
        else:
            subject_parts, subject_names = _parse_template(raw_subject, "subject", diagnostics)

    raw_variables = message.get("variables", {})
    variables: dict[str, str | int] = {}
    if not isinstance(raw_variables, Mapping):
        diagnostics.append(_diag("INVALID_VARIABLES", "variables must be a mapping", "variables"))
    else:
        for key, value in raw_variables.items():
            if not isinstance(key, str):
                diagnostics.append(_diag("INVALID_VARIABLE", "variable keys must be strings", "variables"))
                continue
            if not isinstance(value, (str, int)) or isinstance(value, bool):
                diagnostics.append(
                    _diag("INVALID_VARIABLE", "variable values must be strings or integers", f"variables.{key}")
                )
                continue
            variables[key] = value

    all_names = list(dict.fromkeys([*template_names, *subject_names]))
    for name in all_names:
        if name not in variables:
            diagnostics.append(
                _diag("MISSING_VARIABLE", f"missing template variable {name!r}", "variables")
            )
    if diagnostics:
        return _refusal(
            stage,
            diagnostics,
            subject=None,
            body=None,
            variables_used=[],
            template_hash=None,
        )
    body = _render_parts(template_parts, variables)
    subject = _render_parts(subject_parts, variables) if subject_parts is not None else None
    if len(body) > MAX_MESSAGE_LENGTH:
        diagnostics.append(
            _diag("MESSAGE_TOO_LONG", f"rendered body exceeds {MAX_MESSAGE_LENGTH} characters", "template")
        )
    if subject is not None and len(subject) > MAX_SUBJECT_LENGTH:
        diagnostics.append(
            _diag("SUBJECT_TOO_LONG", f"rendered subject exceeds {MAX_SUBJECT_LENGTH} characters", "subject")
        )
    if diagnostics:
        return _refusal(
            stage,
            diagnostics,
            subject=None,
            body=None,
            variables_used=[],
            template_hash=None,
        )
    template_hash = hashlib.sha256(
        f"{template}\x00{raw_subject or ''}".encode("utf-8")
    ).hexdigest()[:16]
    return {
        "ok": True,
        "stage": stage,
        "status": "composed",
        "subject": subject,
        "body": body,
        "variables_used": sorted(all_names),
        "template_hash": template_hash,
        "diagnostics": [],
    }


def route_notification(
    notification: Mapping[str, Any],
    preferences: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Select eligible channels by category, explicit request, and recipient preferences."""
    stage = "route_notification"
    diagnostics: list[Diagnostic] = []
    if not isinstance(notification, Mapping):
        return _refusal(
            stage,
            [_diag("INVALID_NOTIFICATION", "notification must be a mapping", "notification")],
            notification_id=None,
            channels=[],
            candidate_channels=[],
            suppressed_channels=[],
            dedup_key=None,
            route_id=None,
        )
    notification_id = _clean_text(notification.get("notification_id"))
    if notification_id is None:
        diagnostics.append(
            _diag("INVALID_NOTIFICATION_ID", "notification_id must be a non-empty string", "notification_id")
        )
    recipient = _clean_text(notification.get("recipient"))
    if recipient is None:
        diagnostics.append(_diag("INVALID_RECIPIENT", "recipient must be a non-empty string", "recipient"))
    category = notification.get("category")
    if not isinstance(category, str) or category not in CATEGORY_CHANNELS:
        diagnostics.append(
            _diag(
                "UNKNOWN_CATEGORY",
                f"category must be one of {sorted(CATEGORY_CHANNELS)}",
                "category",
            )
        )
        category = None
    body = notification.get("body")
    if not isinstance(body, str) or not body.strip():
        diagnostics.append(_diag("INVALID_BODY", "body must be a non-empty string", "body"))
    subject = notification.get("subject")
    if subject is not None and not isinstance(subject, str):
        diagnostics.append(_diag("INVALID_SUBJECT", "subject must be a string or null", "subject"))

    requested_channels: list[str] | None = None
    raw_channels = notification.get("channels")
    if raw_channels is not None:
        if not isinstance(raw_channels, (list, tuple)) or not raw_channels:
            diagnostics.append(
                _diag("INVALID_CHANNELS", "channels must be a non-empty list of channel names", "channels")
            )
        else:
            collected: list[str] = []
            for index, item in enumerate(raw_channels):
                if not isinstance(item, str) or item not in CHANNELS:
                    diagnostics.append(
                        _diag(
                            "UNKNOWN_CHANNEL",
                            f"channel must be one of {list(CHANNELS)}",
                            f"channels[{index}]",
                        )
                    )
                    continue
                if item not in collected:
                    collected.append(item)
            if collected:
                requested_channels = collected

    raw_dedup = notification.get("dedup_key")
    dedup_key: str | None
    if raw_dedup is None:
        dedup_key = notification_id
    else:
        dedup_key = _clean_text(raw_dedup)
        if dedup_key is None:
            diagnostics.append(
                _diag("INVALID_DEDUP_KEY", "dedup_key must be a non-empty string", "dedup_key")
            )

    prefs_for_recipient: dict[str, bool] = {}
    if preferences is not None:
        if not isinstance(preferences, Mapping):
            diagnostics.append(_diag("INVALID_PREFERENCES", "preferences must be a mapping", "preferences"))
        elif recipient is not None and recipient in preferences:
            raw_pref = preferences[recipient]
            if not isinstance(raw_pref, Mapping):
                diagnostics.append(
                    _diag("INVALID_PREFERENCES", "recipient preferences must be a mapping", "preferences")
                )
            else:
                for key, flag in raw_pref.items():
                    if not isinstance(key, str) or key not in CHANNELS:
                        diagnostics.append(
                            _diag(
                                "INVALID_PREFERENCE",
                                f"preference key must be one of {list(CHANNELS)}",
                                "preferences",
                            )
                        )
                        continue
                    if not isinstance(flag, bool):
                        diagnostics.append(
                            _diag(
                                "INVALID_PREFERENCE",
                                f"preference for {key!r} must be a boolean",
                                f"preferences.{key}",
                            )
                        )
                        continue
                    prefs_for_recipient[key] = flag
    if diagnostics:
        return _refusal(
            stage,
            diagnostics,
            notification_id=notification_id,
            channels=[],
            candidate_channels=[],
            suppressed_channels=[],
            dedup_key=dedup_key,
            route_id=None,
        )
    assert notification_id is not None and recipient is not None and category is not None
    assert isinstance(body, str) and dedup_key is not None

    candidate_set = set(requested_channels) if requested_channels is not None else set(CATEGORY_CHANNELS[category])
    candidates = [channel for channel in CHANNELS if channel in candidate_set]
    defaults = set(CATEGORY_DEFAULT_OPT_IN[category])
    selected: list[str] = []
    suppressed_channels: list[str] = []
    for channel in candidates:
        enabled = prefs_for_recipient[channel] if channel in prefs_for_recipient else channel in defaults
        if enabled:
            selected.append(channel)
        else:
            suppressed_channels.append(channel)
    routes = [
        {"channel": channel, "recipient": recipient, "subject": subject, "body": body}
        for channel in selected
    ]
    route_payload = {
        "notification_id": notification_id,
        "recipient": recipient,
        "category": category,
        "dedup_key": dedup_key,
        "channels": selected,
    }
    route_id = "RTE-" + hashlib.sha256(_canonical_json(route_payload).encode("utf-8")).hexdigest()[:16].upper()
    if not selected:
        warning = _diag(
            "NO_ELIGIBLE_CHANNEL",
            "no requested channel is enabled for this recipient",
            "preferences",
            severity="warning",
        )
        return {
            "ok": True,
            "stage": stage,
            "status": "suppressed",
            "notification_id": notification_id,
            "recipient": recipient,
            "category": category,
            "subject": subject,
            "dedup_key": dedup_key,
            "route_id": route_id,
            "channels": [],
            "candidate_channels": candidates,
            "suppressed_channels": suppressed_channels,
            "diagnostics": _serialize([warning]),
        }
    return {
        "ok": True,
        "stage": stage,
        "status": "routed",
        "notification_id": notification_id,
        "recipient": recipient,
        "category": category,
        "dedup_key": dedup_key,
        "route_id": route_id,
        "channels": routes,
        "candidate_channels": candidates,
        "suppressed_channels": suppressed_channels,
        "diagnostics": [],
    }


class DeliveryCenter:
    """Pure in-memory delivery state: deterministic provider policy, retries, and dedup records."""

    def __init__(
        self,
        provider_policy: Mapping[str, Any] | None = None,
        max_attempts: int = 3,
        retry_backoff_seconds: int = 60,
    ) -> None:
        if not _is_int(max_attempts) or max_attempts < 1:
            raise NotificationError("max_attempts must be a positive integer")
        if not _is_int(retry_backoff_seconds) or retry_backoff_seconds < 0:
            raise NotificationError("retry_backoff_seconds must be a non-negative integer")
        self.max_attempts = max_attempts
        self.retry_backoff_seconds = retry_backoff_seconds
        self.provider_policy: dict[str, dict[str, int]] = {}
        if provider_policy is not None:
            if not isinstance(provider_policy, Mapping):
                raise NotificationError("provider_policy must be a mapping")
            for channel, spec in provider_policy.items():
                if channel not in CHANNELS:
                    raise NotificationError(f"provider_policy channel {channel!r} is unknown")
                if not isinstance(spec, Mapping):
                    raise NotificationError(f"provider_policy for {channel!r} must be a mapping")
                fail_attempts = spec.get("fail_attempts", 0)
                if not _is_int(fail_attempts) or fail_attempts < 0:
                    raise NotificationError(
                        f"fail_attempts for {channel!r} must be a non-negative integer"
                    )
                self.provider_policy[channel] = {"fail_attempts": fail_attempts}
        self._dedup: dict[str, dict[str, Any]] = {}
        self._records: list[dict[str, Any]] = []

    def fail_attempts_for(self, channel: str) -> int:
        """Return how many initial attempts the deterministic provider fails for a channel."""
        return self.provider_policy.get(channel, {}).get("fail_attempts", 0)

    def records(self) -> list[dict[str, Any]]:
        """Return defensive copies of every stored non-duplicate delivery result."""
        return copy.deepcopy(self._records)

    def dedup_keys(self) -> list[str]:
        """Return sorted deduplication keys currently recorded."""
        return sorted(self._dedup)

    def snapshot(self) -> dict[str, Any]:
        """Return a deterministic copy of delivery center configuration and records."""
        return {
            "max_attempts": self.max_attempts,
            "retry_backoff_seconds": self.retry_backoff_seconds,
            "provider_policy": copy.deepcopy(self.provider_policy),
            "dedup_keys": self.dedup_keys(),
            "records": self.records(),
        }


def _route_fingerprint(
    notification_id: str,
    dedup_key: str,
    channels: Sequence[Mapping[str, Any]],
) -> str:
    payload = {
        "notification_id": notification_id,
        "dedup_key": dedup_key,
        "channels": [
            {
                "channel": item["channel"],
                "recipient": item["recipient"],
                "subject": item.get("subject"),
                "body": item["body"],
            }
            for item in channels
        ],
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


def deliver_notification(
    route: Mapping[str, Any],
    center: DeliveryCenter,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Deliver a routed notification with deterministic retries and deduplication by key."""
    stage = "deliver_notification"
    diagnostics: list[Diagnostic] = []
    base = {
        "duplicate": False,
        "deliveries": [],
        "channels_delivered": [],
        "channels_failed": [],
        "attempt_count": 0,
    }
    if not isinstance(center, DeliveryCenter):
        diagnostics.append(_diag("INVALID_CENTER", "center must be a DeliveryCenter", "center"))
    if not isinstance(route, Mapping):
        diagnostics.append(_diag("INVALID_ROUTE", "route must be a mapping", "route"))
        return _refusal(stage, diagnostics, **base)
    if route.get("ok") is not True or route.get("stage") != "route_notification":
        diagnostics.append(_diag("INVALID_ROUTE", "route was not produced by route_notification", "route"))
    notification_id = _clean_text(route.get("notification_id"))
    if notification_id is None:
        diagnostics.append(_diag("INVALID_ROUTE", "route needs a notification_id", "notification_id"))
    dedup_key = _clean_text(route.get("dedup_key"))
    if dedup_key is None:
        diagnostics.append(_diag("INVALID_ROUTE", "route needs a dedup_key", "dedup_key"))
    route_status = route.get("status")
    if route_status not in ("routed", "suppressed"):
        diagnostics.append(_diag("INVALID_ROUTE", "route status must be 'routed' or 'suppressed'", "status"))
    raw_channels = route.get("channels")
    channels: list[dict[str, Any]] = []
    if route_status == "routed":
        if not isinstance(raw_channels, (list, tuple)) or not raw_channels:
            diagnostics.append(_diag("INVALID_ROUTE", "routed notification needs at least one channel", "channels"))
        else:
            seen: set[str] = set()
            for index, item in enumerate(raw_channels):
                field = f"channels[{index}]"
                if not isinstance(item, Mapping):
                    diagnostics.append(_diag("INVALID_ROUTE", "each routed channel must be a mapping", field))
                    continue
                channel = item.get("channel")
                if channel not in CHANNELS:
                    diagnostics.append(
                        _diag("INVALID_ROUTE", f"channel must be one of {list(CHANNELS)}", f"{field}.channel")
                    )
                    continue
                if channel in seen:
                    diagnostics.append(_diag("INVALID_ROUTE", f"channel {channel!r} is repeated", f"{field}.channel"))
                    continue
                seen.add(channel)
                recipient = _clean_text(item.get("recipient"))
                body = item.get("body")
                subject = item.get("subject")
                if recipient is None:
                    diagnostics.append(
                        _diag("INVALID_ROUTE", "channel needs a recipient", f"{field}.recipient")
                    )
                    continue
                if not isinstance(body, str) or not body.strip():
                    diagnostics.append(_diag("INVALID_ROUTE", "channel needs a body", f"{field}.body"))
                    continue
                if subject is not None and not isinstance(subject, str):
                    diagnostics.append(
                        _diag("INVALID_ROUTE", "channel subject must be a string or null", f"{field}.subject")
                    )
                    continue
                channels.append(
                    {"channel": channel, "recipient": recipient, "subject": subject, "body": body}
                )
    elif raw_channels is not None and not isinstance(raw_channels, (list, tuple)):
        diagnostics.append(_diag("INVALID_ROUTE", "route channels must be a list", "channels"))
    if diagnostics:
        return _refusal(stage, diagnostics, **base)
    assert notification_id is not None and dedup_key is not None and route_status in ("routed", "suppressed")

    if route_status == "suppressed":
        return {
            "ok": True,
            "stage": stage,
            "status": "suppressed",
            "duplicate": False,
            "notification_id": notification_id,
            "dedup_key": dedup_key,
            "deliveries": [],
            "channels_delivered": [],
            "channels_failed": [],
            "attempt_count": 0,
            "diagnostics": [],
        }

    fingerprint = _route_fingerprint(notification_id, dedup_key, channels)
    existing = center._dedup.get(dedup_key)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            return {
                "ok": True,
                "stage": stage,
                "status": "duplicate",
                "duplicate": True,
                "notification_id": notification_id,
                "dedup_key": dedup_key,
                "original_status": existing["result"]["status"],
                "deliveries": [],
                "channels_delivered": [],
                "channels_failed": [],
                "attempt_count": 0,
                "diagnostics": [],
            }
        return _refusal(
            stage,
            [_diag("DEDUP_CONFLICT", "dedup_key already exists with different content", "dedup_key")],
            **base,
        )

    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            **base,
        )

    deliveries: list[dict[str, Any]] = []
    delivered_channels: list[str] = []
    failed_channels: list[str] = []
    delivery_diagnostics: list[Diagnostic] = []
    total_attempts = 0
    for entry in channels:
        channel = entry["channel"]
        fail_attempts = center.fail_attempts_for(channel)
        attempts: list[dict[str, Any]] = []
        provider_ref: str | None = None
        delivered_at: str | None = None
        final_status = "failed"
        error_code: str | None = "PROVIDER_EXHAUSTED"
        for attempt_number in range(1, center.max_attempts + 1):
            attempt_time = moment + timedelta(seconds=center.retry_backoff_seconds * (attempt_number - 1))
            if attempt_number > fail_attempts:
                provider_ref = "MSG-" + hashlib.sha256(
                    f"{fingerprint}:{channel}:{attempt_number}".encode("utf-8")
                ).hexdigest()[:12].upper()
                attempts.append(
                    {
                        "attempt": attempt_number,
                        "ok": True,
                        "at": attempt_time.isoformat(),
                        "provider_ref": provider_ref,
                    }
                )
                final_status = "delivered"
                error_code = None
                delivered_at = attempt_time.isoformat()
                break
            attempts.append(
                {
                    "attempt": attempt_number,
                    "ok": False,
                    "at": attempt_time.isoformat(),
                    "error_code": "PROVIDER_UNAVAILABLE",
                }
            )
        total_attempts += len(attempts)
        if final_status == "delivered":
            delivered_channels.append(channel)
        else:
            failed_channels.append(channel)
            delivery_diagnostics.append(
                _diag(
                    "DELIVERY_FAILED",
                    f"channel {channel!r} exhausted {center.max_attempts} attempts",
                    "channels",
                )
            )
        deliveries.append(
            {
                "channel": channel,
                "recipient": entry["recipient"],
                "status": final_status,
                "attempts": attempts,
                "attempt_count": len(attempts),
                "provider_ref": provider_ref,
                "delivered_at": delivered_at,
                "error_code": error_code,
            }
        )
    if delivered_channels and not failed_channels:
        overall = "delivered"
    elif delivered_channels:
        overall = "partial"
    else:
        overall = "failed"
    result = {
        "ok": True,
        "stage": stage,
        "status": overall,
        "duplicate": False,
        "notification_id": notification_id,
        "dedup_key": dedup_key,
        "deliveries": deliveries,
        "channels_delivered": delivered_channels,
        "channels_failed": failed_channels,
        "attempt_count": total_attempts,
        "diagnostics": _serialize(delivery_diagnostics),
    }
    center._dedup[dedup_key] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    center._records.append(copy.deepcopy(result))
    return copy.deepcopy(result)


def notification_report(runs: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Aggregate system run records into deterministic delivery, retry, and diagnostic counters."""
    stage = "notification_report"
    if not isinstance(runs, Sequence) or isinstance(runs, (str, bytes)):
        return _refusal(
            stage,
            [_diag("INVALID_RUNS", "runs must be a list or tuple of run records", "runs")],
            summary={},
            notifications=[],
        )
    diagnostics: list[Diagnostic] = []
    normalized: list[Mapping[str, Any]] = []
    for index, entry in enumerate(runs):
        if not isinstance(entry, Mapping):
            diagnostics.append(_diag("INVALID_RUN", "each run must be a mapping", f"runs[{index}]"))
            continue
        if entry.get("status") not in RUN_STATUSES:
            diagnostics.append(
                _diag("INVALID_RUN", f"run status must be one of {list(RUN_STATUSES)}", f"runs[{index}].status")
            )
            continue
        normalized.append(entry)
    if diagnostics:
        return _refusal(stage, diagnostics, summary={}, notifications=[])

    by_status = {status: 0 for status in RUN_STATUSES}
    channels_delivered = {channel: 0 for channel in CHANNELS}
    channels_failed = {channel: 0 for channel in CHANNELS}
    attempts_total = 0
    retries_total = 0
    diagnostic_counts: dict[str, int] = {}
    notifications: list[dict[str, Any]] = []
    for entry in normalized:
        status = entry["status"]
        by_status[status] = by_status.get(status, 0) + 1
        delivery = entry.get("delivery")
        delivery_map = delivery if isinstance(delivery, Mapping) else {}
        attempts_for_run = 0
        delivered_list: list[str] = []
        raw_deliveries = delivery_map.get("deliveries")
        if isinstance(raw_deliveries, Sequence) and not isinstance(raw_deliveries, (str, bytes)):
            for item in raw_deliveries:
                if not isinstance(item, Mapping):
                    continue
                channel = item.get("channel")
                if channel not in CHANNELS:
                    continue
                raw_attempts = item.get("attempts")
                attempt_count = item.get("attempt_count")
                if not _is_int(attempt_count) or attempt_count < 0:
                    attempt_count = (
                        len(raw_attempts)
                        if isinstance(raw_attempts, Sequence) and not isinstance(raw_attempts, (str, bytes))
                        else 0
                    )
                attempts_for_run += attempt_count
                attempts_total += attempt_count
                retries_total += max(0, attempt_count - 1)
                if item.get("status") == "delivered":
                    channels_delivered[channel] += 1
                    delivered_list.append(channel)
                elif item.get("status") == "failed":
                    channels_failed[channel] += 1
        entry_diagnostics = entry.get("diagnostics")
        if isinstance(entry_diagnostics, Sequence) and not isinstance(entry_diagnostics, (str, bytes)):
            for item in entry_diagnostics:
                if isinstance(item, Mapping) and isinstance(item.get("code"), str):
                    code = item["code"]
                    diagnostic_counts[code] = diagnostic_counts.get(code, 0) + 1
        notifications.append(
            {
                "notification_id": entry.get("notification_id"),
                "status": status,
                "failed_stage": entry.get("failed_stage"),
                "duplicate": bool(entry.get("duplicate", False)),
                "channels_delivered": delivered_list,
                "attempt_count": attempts_for_run,
            }
        )
    summary = {
        "total_runs": len(notifications),
        "by_status": by_status,
        "duplicates": by_status["duplicate"],
        "channels_delivered": channels_delivered,
        "channels_failed": channels_failed,
        "attempts_total": attempts_total,
        "retries_total": retries_total,
        "diagnostic_counts": {key: diagnostic_counts[key] for key in sorted(diagnostic_counts)},
    }
    return {
        "ok": True,
        "stage": stage,
        "status": "reported",
        "summary": summary,
        "notifications": notifications,
        "diagnostics": [],
    }


def _run_diagnostics(*results: Mapping[str, Any]) -> list[dict[str, Any]]:
    collected: list[dict[str, Any]] = []
    for result in results:
        raw = result.get("diagnostics") if isinstance(result, Mapping) else None
        if isinstance(raw, list):
            collected.extend(copy.deepcopy(raw))
    return collected


class NotificationDispatchSystem:
    """Composition root: wires compose, route, deliver, and report over one delivery center."""

    ALL_PARTS = ("composing", "routing", "delivery", "reporting")

    def __init__(
        self,
        preferences: Mapping[str, Any] | None = None,
        provider_policy: Mapping[str, Any] | None = None,
        clock: Clock | None = None,
        max_attempts: int = 3,
        retry_backoff_seconds: int = 60,
    ) -> None:
        if preferences is None:
            self.preferences: dict[str, Any] = {}
        elif isinstance(preferences, Mapping):
            self.preferences = copy.deepcopy(dict(preferences))
        else:
            raise NotificationError("preferences must be a mapping")
        if clock is not None and not callable(clock):
            raise NotificationError("clock must be a zero-argument callable")
        self.clock = clock
        self.center = DeliveryCenter(
            provider_policy=provider_policy,
            max_attempts=max_attempts,
            retry_backoff_seconds=retry_backoff_seconds,
        )
        self.modules: list[dict[str, Any]] = []
        self.runs: list[dict[str, Any]] = []

    def install(self, name: str, fn: Callable[..., dict[str, Any]]) -> None:
        """Install one named part, rejecting duplicates and non-callables."""
        clean_name = _clean_text(name)
        if clean_name is None:
            raise NotificationError("module name must be a non-empty string")
        if not callable(fn):
            raise NotificationError(f"module {clean_name!r} is not callable")
        if any(module["name"] == clean_name for module in self.modules):
            raise NotificationError(f"module {clean_name!r} is already installed")
        self.modules.append({"name": clean_name, "fn": fn})

    def _installed(self) -> dict[str, Callable[..., dict[str, Any]]]:
        return {module["name"]: module["fn"] for module in self.modules}

    def _require(self, names: Sequence[str]) -> dict[str, Callable[..., dict[str, Any]]]:
        installed = self._installed()
        missing = [name for name in names if name not in installed]
        if missing:
            raise NotificationError(f"modules not installed: {', '.join(missing)}")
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
        """Compose -> route -> deliver one notification request and record the outcome."""
        installed = self._require(("composing", "routing", "delivery"))
        if not isinstance(request, Mapping):
            diagnostics = [_diag("INVALID_NOTIFICATION", "notification request must be a mapping", "notification").as_dict()]
            record = {
                "notification_id": None,
                "status": "rejected",
                "failed_stage": "compose_message",
                "duplicate": False,
                "compose": {},
                "route": {},
                "delivery": {},
                "diagnostics": diagnostics,
            }
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)
        message_input = {
            "template": request.get("template"),
            "variables": request.get("variables", {}),
            "subject": request.get("subject"),
        }
        compose = installed["composing"](message_input)
        if not compose.get("ok"):
            record = {
                "notification_id": request.get("notification_id"),
                "status": "rejected",
                "failed_stage": "compose_message",
                "duplicate": False,
                "compose": copy.deepcopy(compose),
                "route": {},
                "delivery": {},
                "diagnostics": _run_diagnostics(compose),
            }
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        route_input: dict[str, Any] = {
            "notification_id": request.get("notification_id"),
            "recipient": request.get("recipient"),
            "category": request.get("category"),
            "subject": compose["subject"],
            "body": compose["body"],
        }
        if "channels" in request:
            route_input["channels"] = request["channels"]
        if "dedup_key" in request:
            route_input["dedup_key"] = request["dedup_key"]
        route = installed["routing"](route_input, preferences=self.preferences)
        if not route.get("ok"):
            record = {
                "notification_id": request.get("notification_id"),
                "status": "rejected",
                "failed_stage": "route_notification",
                "duplicate": False,
                "compose": copy.deepcopy(compose),
                "route": copy.deepcopy(route),
                "delivery": {},
                "diagnostics": _run_diagnostics(compose, route),
            }
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        delivery = installed["delivery"](route, center=self.center, clock=self.clock)
        if not delivery.get("ok"):
            record = {
                "notification_id": request.get("notification_id"),
                "status": "rejected",
                "failed_stage": "deliver_notification",
                "duplicate": False,
                "compose": copy.deepcopy(compose),
                "route": copy.deepcopy(route),
                "delivery": copy.deepcopy(delivery),
                "diagnostics": _run_diagnostics(compose, route, delivery),
            }
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)
        record = {
            "notification_id": request.get("notification_id"),
            "status": delivery["status"],
            "failed_stage": None,
            "duplicate": bool(delivery.get("duplicate", False)),
            "compose": copy.deepcopy(compose),
            "route": copy.deepcopy(route),
            "delivery": copy.deepcopy(delivery),
            "diagnostics": _run_diagnostics(compose, route, delivery),
        }
        self.runs.append(copy.deepcopy(record))
        return copy.deepcopy(record)

    def report(self) -> dict[str, Any]:
        """Build the notification report through the installed reporting part."""
        installed = self._require(("reporting",))
        return installed["reporting"](self.runs)


def describe_parts() -> list[dict[str, Any]]:
    """Return defensive copies of the declared part wiring in dependency order."""
    return [copy.deepcopy(spec) for spec in PART_SPECS]


def build_notification_system(
    preferences: Mapping[str, Any] | None = None,
    provider_policy: Mapping[str, Any] | None = None,
    clock: Clock | None = None,
    max_attempts: int = 3,
    retry_backoff_seconds: int = 60,
) -> NotificationDispatchSystem:
    """Build the canonical system with all four parts installed."""
    system = NotificationDispatchSystem(
        preferences=preferences,
        provider_policy=provider_policy,
        clock=clock,
        max_attempts=max_attempts,
        retry_backoff_seconds=retry_backoff_seconds,
    )
    system.install("composing", compose_message)
    system.install("routing", route_notification)
    system.install("delivery", deliver_notification)
    system.install("reporting", notification_report)
    return system
```

## Tests

### Input

```yaml
notification_id: NTF-1001
recipient: ada
category: transactional
template: "Hello {name}, your order {order} shipped."
subject: "Update for {name}"
variables:
  name: Ada
  order: ORD-1
preferences:
  ada:
    email: true
    sms: true
    push: false
```

### Expected

```yaml
status: delivered
failed_stage: null
channels_delivered:
  - email
attempt_count: 1
```

```python
from datetime import datetime, timedelta, timezone

NOW = datetime(2026, 6, 1, 10, 0, tzinfo=timezone.utc)


class FakeClock:
    def __init__(self, moment):
        self.moment = moment

    def __call__(self):
        return self.moment

    def advance(self, **kwargs):
        self.moment = self.moment + timedelta(**kwargs)


def _prefs():
    return {"ada": {"email": True, "sms": True, "push": False}}


def _message(**overrides):
    message = {
        "template": "Hello {name}, your order {order} shipped.",
        "subject": "Update for {name}",
        "variables": {"name": "Ada", "order": "ORD-1"},
    }
    message.update(overrides)
    return message


def _notification(**overrides):
    request = {
        "notification_id": "NTF-1001",
        "recipient": "ada",
        "category": "transactional",
        "template": "Hello {name}, your order {order} shipped.",
        "subject": "Update for {name}",
        "variables": {"name": "Ada", "order": "ORD-1"},
    }
    request.update(overrides)
    return request


def _routed(notification=None, preferences=None):
    request = _notification() if notification is None else notification
    composed = compose_message(
        {
            "template": request.get("template"),
            "variables": request.get("variables", {}),
            "subject": request.get("subject"),
        }
    )
    assert composed["ok"] is True, composed["diagnostics"]
    payload = {
        "notification_id": request.get("notification_id"),
        "recipient": request.get("recipient"),
        "category": request.get("category"),
        "subject": composed["subject"],
        "body": composed["body"],
    }
    for key in ("channels", "dedup_key"):
        if key in request:
            payload[key] = request[key]
    return route_notification(payload, _prefs() if preferences is None else preferences)


def test_compose_renders_subject_body_and_escaped_braces():
    result = compose_message(_message())
    assert result["ok"] is True
    assert result["stage"] == "compose_message"
    assert result["status"] == "composed"
    assert result["subject"] == "Update for Ada"
    assert result["body"] == "Hello Ada, your order ORD-1 shipped."
    assert result["variables_used"] == ["name", "order"]
    assert len(result["template_hash"]) == 16
    assert result["diagnostics"] == []
    escaped = compose_message({"template": "Hi {{team}} {name}!", "variables": {"name": "Ada"}})
    assert escaped["ok"] is True
    assert escaped["body"] == "Hi {team} Ada!"
    assert escaped["subject"] is None
    assert escaped["variables_used"] == ["name"]
    numeric = compose_message({"template": "You have {count} items", "variables": {"count": 3}})
    assert numeric["ok"] is True and numeric["body"] == "You have 3 items"


def test_compose_validation_errors():
    assert compose_message("nope")["diagnostics"][0]["code"] == "INVALID_MESSAGE"
    cases = (
        ({}, "INVALID_TEMPLATE"),
        ({"template": "   "}, "INVALID_TEMPLATE"),
        ({"template": "x" * (MAX_TEMPLATE_LENGTH + 1)}, "TEMPLATE_TOO_LONG"),
        ({"template": "Hello {name"}, "INVALID_TEMPLATE"),
        ({"template": "Hello {0}", "variables": {"name": "Ada"}}, "INVALID_TEMPLATE"),
        ({"template": "Hello {user.name}", "variables": {"user": "Ada"}}, "INVALID_TEMPLATE"),
        ({"template": "Hello {x[0]}", "variables": {"x": "Ada"}}, "INVALID_TEMPLATE"),
        ({"template": "Hello {name!r}", "variables": {"name": "Ada"}}, "INVALID_TEMPLATE"),
        ({"template": "Hello {name:>10}", "variables": {"name": "Ada"}}, "INVALID_TEMPLATE"),
        ({"template": "Hello {name}"}, "MISSING_VARIABLE"),
        ({"template": "Hello", "variables": "not-a-map"}, "INVALID_VARIABLES"),
        ({"template": "Hello {name}", "variables": {"name": True}}, "INVALID_VARIABLE"),
        ({"template": "Hello {name}", "variables": {"name": 1.5}}, "INVALID_VARIABLE"),
        ({"template": "Hello {name}", "variables": {1: "Ada"}}, "INVALID_VARIABLE"),
        ({"template": "Hello", "subject": ""}, "INVALID_TEMPLATE"),
        ({"template": "Hello", "subject": 5}, "INVALID_TEMPLATE"),
        ({"template": "Hello", "subject": "s" * (MAX_SUBJECT_LENGTH + 1)}, "SUBJECT_TOO_LONG"),
        ({"template": "Hello {name}", "variables": {"name": "A" * 4500}}, "MESSAGE_TOO_LONG"),
        ({"template": "Hello", "subject": "{name}", "variables": {"name": "A" * 201}}, "SUBJECT_TOO_LONG"),
    )
    for message, expected in cases:
        result = compose_message(message)
        assert result["ok"] is False
        assert result["status"] == "rejected"
        assert expected in {item["code"] for item in result["diagnostics"]}, (message, result)
        assert result["body"] is None and result["subject"] is None
    multiple = compose_message({"template": "Hi {missing}", "subject": "For {other}"})
    codes = {item["code"] for item in multiple["diagnostics"]}
    assert codes == {"MISSING_VARIABLE"}


def test_route_category_defaults_and_priority_order():
    base = {"notification_id": "NTF-1", "recipient": "ada", "body": "Body text", "subject": "Subject"}
    security = route_notification({**base, "category": "security"}, None)
    assert security["ok"] is True and security["status"] == "routed"
    assert [item["channel"] for item in security["channels"]] == ["email", "push"]
    assert security["candidate_channels"] == ["email", "push"]
    assert security["suppressed_channels"] == []
    assert security["dedup_key"] == "NTF-1"
    assert security["route_id"].startswith("RTE-")
    assert all(item["recipient"] == "ada" and item["body"] == "Body text" for item in security["channels"])
    defaults = {
        "transactional": ["email"],
        "marketing": ["sms"],
        "reminder": ["push"],
        "security": ["email", "push"],
    }
    for category, expected in defaults.items():
        result = route_notification({**base, "category": category}, None)
        assert [item["channel"] for item in result["channels"]] == expected
    explicit = route_notification(
        {**base, "category": "security", "channels": ["push", "email"]},
        {"ada": {"email": False, "push": True}},
    )
    assert [item["channel"] for item in explicit["channels"]] == ["push"]
    assert explicit["candidate_channels"] == ["email", "push"]
    assert explicit["suppressed_channels"] == ["email"]
    sms_only = route_notification(
        {**base, "category": "transactional", "channels": ["sms"]},
        {"ada": {"sms": True}},
    )
    assert sms_only["status"] == "routed"
    assert [item["channel"] for item in sms_only["channels"]] == ["sms"]
    assert sms_only["channels"][0]["subject"] == "Subject"


def test_route_suppression_warning_and_validation():
    base = {"notification_id": "NTF-1", "recipient": "ada", "category": "transactional", "body": "Body"}
    suppressed = route_notification(base, {"ada": {"email": False}})
    assert suppressed["ok"] is True
    assert suppressed["status"] == "suppressed"
    assert suppressed["channels"] == []
    assert suppressed["candidate_channels"] == ["email"]
    assert suppressed["suppressed_channels"] == ["email"]
    assert suppressed["route_id"].startswith("RTE-")
    assert suppressed["diagnostics"][0]["code"] == "NO_ELIGIBLE_CHANNEL"
    assert suppressed["diagnostics"][0]["severity"] == "warning"
    assert route_notification("nope", None)["diagnostics"][0]["code"] == "INVALID_NOTIFICATION"
    cases = (
        ({**base, "notification_id": ""}, "INVALID_NOTIFICATION_ID"),
        ({**base, "recipient": " "}, "INVALID_RECIPIENT"),
        ({**base, "category": "urgent"}, "UNKNOWN_CATEGORY"),
        ({**base, "body": "  "}, "INVALID_BODY"),
        ({**base, "subject": 5}, "INVALID_SUBJECT"),
        ({**base, "channels": "email"}, "INVALID_CHANNELS"),
        ({**base, "channels": []}, "INVALID_CHANNELS"),
        ({**base, "channels": ["fax"]}, "UNKNOWN_CHANNEL"),
        ({**base, "dedup_key": " "}, "INVALID_DEDUP_KEY"),
    )
    for notification, expected in cases:
        result = route_notification(notification, None)
        assert result["ok"] is False and result["status"] == "rejected"
        assert expected in {item["code"] for item in result["diagnostics"]}, (notification, result)
    assert route_notification(base, "prefs")["diagnostics"][0]["code"] == "INVALID_PREFERENCES"
    assert route_notification(base, {"ada": "email"})["diagnostics"][0]["code"] == "INVALID_PREFERENCES"
    bad_key = route_notification(base, {"ada": {"fax": True}})
    assert bad_key["diagnostics"][0]["code"] == "INVALID_PREFERENCE"
    bad_flag = route_notification(base, {"ada": {"email": "yes"}})
    assert bad_flag["diagnostics"][0]["code"] == "INVALID_PREFERENCE"


def test_route_dedup_key_override_and_determinism():
    notification = {
        "notification_id": "NTF-7",
        "recipient": "ada",
        "category": "reminder",
        "body": "Body",
        "dedup_key": "custom-key",
    }
    first = route_notification(notification, None)
    second = route_notification(notification, None)
    assert first == second
    assert first["dedup_key"] == "custom-key"
    assert [item["channel"] for item in first["channels"]] == ["push"]
    changed = route_notification({**notification, "channels": ["email"]}, None)
    assert changed["route_id"] != first["route_id"]


def test_delivery_success_and_deterministic_reference():
    route = _routed()
    center = DeliveryCenter()
    result = deliver_notification(route, center, FakeClock(NOW))
    assert result["ok"] is True
    assert result["status"] == "delivered"
    assert result["duplicate"] is False
    assert result["notification_id"] == "NTF-1001"
    assert result["dedup_key"] == "NTF-1001"
    assert result["channels_delivered"] == ["email"]
    assert result["channels_failed"] == []
    assert result["attempt_count"] == 1
    assert result["diagnostics"] == []
    delivery = result["deliveries"][0]
    assert delivery["channel"] == "email"
    assert delivery["status"] == "delivered"
    assert delivery["attempt_count"] == 1
    assert delivery["delivered_at"] == "2026-06-01T10:00:00+00:00"
    assert delivery["error_code"] is None
    assert delivery["provider_ref"].startswith("MSG-")
    attempt = delivery["attempts"][0]
    assert attempt == {
        "attempt": 1,
        "ok": True,
        "at": "2026-06-01T10:00:00+00:00",
        "provider_ref": delivery["provider_ref"],
    }
    assert center.records() == [result]
    assert center.dedup_keys() == ["NTF-1001"]
    fresh = deliver_notification(route, DeliveryCenter(), FakeClock(NOW))
    assert fresh == result


def test_delivery_retries_with_deterministic_backoff():
    route = _routed()
    center = DeliveryCenter(
        provider_policy={"email": {"fail_attempts": 1}},
        max_attempts=3,
        retry_backoff_seconds=60,
    )
    result = deliver_notification(route, center, FakeClock(NOW))
    assert result["ok"] is True
    assert result["status"] == "delivered"
    assert result["attempt_count"] == 2
    delivery = result["deliveries"][0]
    assert delivery["attempt_count"] == 2
    first, second = delivery["attempts"]
    assert first["ok"] is False
    assert first["error_code"] == "PROVIDER_UNAVAILABLE"
    assert first["at"] == "2026-06-01T10:00:00+00:00"
    assert second["ok"] is True
    assert second["at"] == "2026-06-01T10:01:00+00:00"
    assert delivery["delivered_at"] == "2026-06-01T10:01:00+00:00"
    assert delivery["provider_ref"] == second["provider_ref"]
    assert result["diagnostics"] == []


def test_delivery_permanent_failure_and_partial_delivery():
    route = _routed(
        _notification(category="marketing", channels=["email", "sms"]),
        {"ada": {"email": True, "sms": True}},
    )
    assert [item["channel"] for item in route["channels"]] == ["email", "sms"]
    center = DeliveryCenter(
        provider_policy={"sms": {"fail_attempts": 5}},
        max_attempts=3,
        retry_backoff_seconds=30,
    )
    partial = deliver_notification(route, center, FakeClock(NOW))
    assert partial["ok"] is True
    assert partial["status"] == "partial"
    assert partial["channels_delivered"] == ["email"]
    assert partial["channels_failed"] == ["sms"]
    assert partial["attempt_count"] == 4
    email_result, sms_result = partial["deliveries"]
    assert email_result["status"] == "delivered" and email_result["attempt_count"] == 1
    assert sms_result["status"] == "failed" and sms_result["attempt_count"] == 3
    assert sms_result["provider_ref"] is None
    assert sms_result["delivered_at"] is None
    assert sms_result["error_code"] == "PROVIDER_EXHAUSTED"
    assert [item["at"] for item in sms_result["attempts"]] == [
        "2026-06-01T10:00:00+00:00",
        "2026-06-01T10:00:30+00:00",
        "2026-06-01T10:01:00+00:00",
    ]
    assert [item["ok"] for item in sms_result["attempts"]] == [False, False, False]
    assert partial["diagnostics"][0]["code"] == "DELIVERY_FAILED"
    assert partial["diagnostics"][0]["severity"] == "error"
    failed_route = _routed(
        _notification(notification_id="NTF-1002", category="transactional", channels=["sms"]),
        {"ada": {"sms": True}},
    )
    failed = deliver_notification(failed_route, DeliveryCenter(provider_policy={"sms": {"fail_attempts": 5}}), FakeClock(NOW))
    assert failed["ok"] is True
    assert failed["status"] == "failed"
    assert failed["channels_delivered"] == []
    assert failed["channels_failed"] == ["sms"]
    assert failed["attempt_count"] == 3
    assert failed["diagnostics"][0]["code"] == "DELIVERY_FAILED"


def test_delivery_dedup_replay_conflict_and_suppressed_route():
    route = _routed()
    center = DeliveryCenter()
    clock = FakeClock(NOW)
    first = deliver_notification(route, center, clock)
    assert first["status"] == "delivered"
    clock.advance(minutes=30)
    replay = deliver_notification(route, center, clock)
    assert replay["ok"] is True
    assert replay["status"] == "duplicate"
    assert replay["duplicate"] is True
    assert replay["original_status"] == "delivered"
    assert replay["deliveries"] == []
    assert replay["attempt_count"] == 0
    assert len(center.records()) == 1
    assert center.dedup_keys() == ["NTF-1001"]
    changed_route = _routed(_notification(template="Completely different {name}"), {"ada": {"email": True}})
    conflict = deliver_notification(changed_route, center, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "DEDUP_CONFLICT"
    assert len(center.records()) == 1
    suppressed_route = _routed(_notification(notification_id="NTF-2001"), {"ada": {"email": False}})
    assert suppressed_route["status"] == "suppressed"
    suppressed = deliver_notification(suppressed_route, center, clock)
    assert suppressed["ok"] is True
    assert suppressed["status"] == "suppressed"
    assert suppressed["duplicate"] is False
    assert suppressed["deliveries"] == []
    assert center.dedup_keys() == ["NTF-1001"]


def test_delivery_validation_and_clock_error_does_not_consume_key():
    route = _routed()
    center = DeliveryCenter()
    assert deliver_notification("nope", center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    assert deliver_notification(route, "center", FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_CENTER"
    assert deliver_notification({**route, "ok": False}, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    assert deliver_notification({**route, "stage": "other"}, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    assert deliver_notification({**route, "status": "weird"}, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    assert deliver_notification({**route, "dedup_key": ""}, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    assert deliver_notification({**route, "channels": []}, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    bad_channel = {**route, "channels": [{**route["channels"][0], "channel": "fax"}]}
    assert deliver_notification(bad_channel, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    duplicate_channel = {**route, "channels": route["channels"] + route["channels"]}
    assert deliver_notification(duplicate_channel, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"
    bad_body = {**route, "channels": [{**route["channels"][0], "body": ""}]}
    assert deliver_notification(bad_body, center, FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_ROUTE"

    def broken_clock():
        raise RuntimeError("offline")

    failed = deliver_notification(route, center, broken_clock)
    assert failed["ok"] is False
    assert failed["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert center.dedup_keys() == []
    invalid_clock = deliver_notification(route, center, lambda: "soon")
    assert invalid_clock["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert center.dedup_keys() == []
    naive = deliver_notification(route, center, lambda: datetime(2026, 6, 1, 10, 0))
    assert naive["ok"] is True
    assert naive["deliveries"][0]["delivered_at"] == "2026-06-01T10:00:00+00:00"


def test_delivery_center_configuration_validation():
    bad_configs = (
        {"max_attempts": 0},
        {"max_attempts": True},
        {"retry_backoff_seconds": -1},
        {"retry_backoff_seconds": True},
        {"provider_policy": "email"},
        {"provider_policy": {"fax": {}}},
        {"provider_policy": {"email": "always"}},
        {"provider_policy": {"email": {"fail_attempts": -1}}},
        {"provider_policy": {"email": {"fail_attempts": True}}},
    )
    for kwargs in bad_configs:
        try:
            DeliveryCenter(**kwargs)
        except NotificationError:
            continue
        raise AssertionError(f"expected NotificationError for {kwargs}")
    center = DeliveryCenter()
    assert center.max_attempts == 3
    assert center.retry_backoff_seconds == 60
    assert center.fail_attempts_for("email") == 0
    snapshot = center.snapshot()
    assert snapshot["dedup_keys"] == [] and snapshot["records"] == []
    assert snapshot["provider_policy"] == {}
    source = {"email": {"fail_attempts": 2}}
    configured = DeliveryCenter(provider_policy=source)
    source["email"]["fail_attempts"] = 9
    assert configured.fail_attempts_for("email") == 2


def test_system_run_success_suppressed_and_rejections():
    system = build_notification_system(preferences=_prefs(), clock=FakeClock(NOW))
    result = system.run(_notification())
    assert result["status"] == "delivered"
    assert result["failed_stage"] is None
    assert result["duplicate"] is False
    assert result["notification_id"] == "NTF-1001"
    assert result["compose"]["status"] == "composed"
    assert result["route"]["status"] == "routed"
    assert result["delivery"]["status"] == "delivered"
    assert result["diagnostics"] == []
    assert len(system.runs) == 1

    suppressed_system = build_notification_system(preferences={"ada": {"email": False}}, clock=FakeClock(NOW))
    suppressed = suppressed_system.run(_notification())
    assert suppressed["status"] == "suppressed"
    assert suppressed["failed_stage"] is None
    assert suppressed["delivery"]["status"] == "suppressed"
    assert suppressed["diagnostics"][0]["code"] == "NO_ELIGIBLE_CHANNEL"
    assert suppressed_system.report()["summary"]["by_status"]["suppressed"] == 1

    compose_failure = system.run(_notification(notification_id="NTF-3001", template="Hello {missing}"))
    assert compose_failure["status"] == "rejected"
    assert compose_failure["failed_stage"] == "compose_message"
    assert compose_failure["route"] == {} and compose_failure["delivery"] == {}
    assert compose_failure["diagnostics"][0]["code"] == "MISSING_VARIABLE"

    route_failure = system.run(_notification(notification_id="NTF-3002", category="urgent"))
    assert route_failure["status"] == "rejected"
    assert route_failure["failed_stage"] == "route_notification"
    assert route_failure["compose"]["status"] == "composed"
    assert route_failure["delivery"] == {}
    assert route_failure["diagnostics"][-1]["code"] == "UNKNOWN_CATEGORY"


def test_system_run_delivery_failure_dedup_and_clock_recovery():
    failing_system = build_notification_system(
        preferences=_prefs(),
        provider_policy={"email": {"fail_attempts": 9}},
        clock=FakeClock(NOW),
        max_attempts=2,
        retry_backoff_seconds=10,
    )
    failed = failing_system.run(_notification())
    assert failed["status"] == "failed"
    assert failed["failed_stage"] is None
    assert failed["delivery"]["ok"] is True
    assert failed["delivery"]["attempt_count"] == 2
    assert failed["diagnostics"][0]["code"] == "DELIVERY_FAILED"
    assert failing_system.report()["summary"]["channels_failed"]["email"] == 1

    system = build_notification_system(preferences=_prefs(), clock=FakeClock(NOW))
    first = system.run(_notification())
    assert first["status"] == "delivered"
    replay = system.run(_notification())
    assert replay["status"] == "duplicate"
    assert replay["duplicate"] is True
    assert replay["failed_stage"] is None
    assert replay["delivery"]["attempt_count"] == 0
    conflict = system.run(_notification(template="Changed body for {name}"))
    assert conflict["status"] == "rejected"
    assert conflict["failed_stage"] == "deliver_notification"
    assert conflict["diagnostics"][0]["code"] == "DEDUP_CONFLICT"
    report = system.report()
    assert report["summary"]["by_status"]["delivered"] == 1
    assert report["summary"]["by_status"]["duplicate"] == 1
    assert report["summary"]["by_status"]["rejected"] == 1
    assert report["summary"]["attempts_total"] == 1

    def broken_clock():
        raise RuntimeError("offline")

    flaky_system = build_notification_system(preferences=_prefs(), clock=broken_clock)
    clock_failed = flaky_system.run(_notification(notification_id="NTF-4001"))
    assert clock_failed["status"] == "rejected"
    assert clock_failed["failed_stage"] == "deliver_notification"
    assert clock_failed["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert flaky_system.center.dedup_keys() == []
    flaky_system.clock = FakeClock(NOW)
    recovered = flaky_system.run(_notification(notification_id="NTF-4001"))
    assert recovered["status"] == "delivered"


def test_system_invalid_request_wiring_and_constructor_validation():
    system = build_notification_system(preferences=_prefs(), clock=FakeClock(NOW))
    invalid = system.run("not a request")
    assert invalid["status"] == "rejected"
    assert invalid["failed_stage"] == "compose_message"
    assert invalid["diagnostics"][0]["code"] == "INVALID_NOTIFICATION"
    assert system.report()["summary"]["by_status"]["rejected"] == 1
    parts = describe_parts()
    assert [part["name"] for part in parts] == ["composing", "routing", "delivery", "reporting"]
    assert [part["capability"] for part in parts] == [
        "compose_message",
        "route_notification",
        "deliver_notification",
        "notification_report",
    ]
    assert parts[1]["requires"] == ("composing",)
    assert parts[3]["requires"] == ("delivery",)
    assert system.validate_wiring()["ok"] is True
    partial = NotificationDispatchSystem(preferences=_prefs(), clock=FakeClock(NOW))
    partial.install("composing", compose_message)
    assert partial.validate_wiring()["missing"] == ["routing", "delivery", "reporting"]
    try:
        partial.run(_notification())
    except NotificationError as exc:
        assert "routing" in str(exc)
    else:
        raise AssertionError("expected NotificationError for missing routing part")
    for name, fn in (("composing", compose_message), ("other", "not callable"), ("", compose_message)):
        try:
            partial.install(name, fn)
        except NotificationError:
            continue
        raise AssertionError(f"expected NotificationError for {name!r}")
    for kwargs in (
        {"preferences": "not a mapping"},
        {"clock": 5},
        {"max_attempts": 0},
        {"provider_policy": {"fax": {}}},
    ):
        try:
            NotificationDispatchSystem(**kwargs)
        except NotificationError:
            continue
        raise AssertionError(f"expected NotificationError for {kwargs}")
    parts[0]["name"] = "mutated"
    assert describe_parts()[0]["name"] == "composing"


def test_report_aggregates_mixed_runs():
    system = build_notification_system(
        preferences=_prefs(),
        provider_policy={"email": {"fail_attempts": 1}, "sms": {"fail_attempts": 5}},
        clock=FakeClock(NOW),
        max_attempts=3,
        retry_backoff_seconds=20,
    )
    a = system.run(_notification(notification_id="NTF-A"))
    assert a["status"] == "delivered" and a["delivery"]["attempt_count"] == 2
    b = system.run(_notification(notification_id="NTF-B", channels=["email", "sms"]))
    assert b["status"] == "partial" and b["delivery"]["attempt_count"] == 5
    c = system.run(_notification(notification_id="NTF-C", channels=["sms"]))
    assert c["status"] == "failed" and c["delivery"]["attempt_count"] == 3
    d = system.run(_notification(notification_id="NTF-D", channels=["push"]))
    assert d["status"] == "suppressed"
    replay = system.run(_notification(notification_id="NTF-A"))
    assert replay["status"] == "duplicate"
    e = system.run(_notification(notification_id="NTF-E", template="Hi {missing}"))
    assert e["status"] == "rejected"
    report = notification_report(system.runs)
    assert report["ok"] is True
    assert report == system.report()
    summary = report["summary"]
    assert summary["total_runs"] == 6
    assert summary["by_status"] == {
        "delivered": 1,
        "partial": 1,
        "failed": 1,
        "suppressed": 1,
        "duplicate": 1,
        "rejected": 1,
    }
    assert summary["duplicates"] == 1
    assert summary["channels_delivered"] == {"email": 2, "sms": 0, "push": 0}
    assert summary["channels_failed"] == {"email": 0, "sms": 2, "push": 0}
    assert summary["attempts_total"] == 10
    assert summary["retries_total"] == 6
    assert summary["diagnostic_counts"] == {
        "DELIVERY_FAILED": 2,
        "MISSING_VARIABLE": 1,
        "NO_ELIGIBLE_CHANNEL": 1,
    }
    assert len(report["notifications"]) == 6
    first_row = report["notifications"][0]
    assert first_row["notification_id"] == "NTF-A"
    assert first_row["status"] == "delivered"
    assert first_row["channels_delivered"] == ["email"]
    assert first_row["attempt_count"] == 2
    by_id = {item["notification_id"]: item for item in report["notifications"]}
    assert by_id["NTF-A"]["status"] == "duplicate"
    assert by_id["NTF-A"]["attempt_count"] == 0
    assert by_id["NTF-D"]["status"] == "suppressed"
    assert by_id["NTF-D"]["attempt_count"] == 0
    assert by_id["NTF-E"]["failed_stage"] == "compose_message"


def test_report_validation_and_empty_runs():
    assert notification_report("runs")["diagnostics"][0]["code"] == "INVALID_RUNS"
    assert notification_report([1])["diagnostics"][0]["code"] == "INVALID_RUN"
    assert notification_report([{"status": "mystery"}])["diagnostics"][0]["code"] == "INVALID_RUN"
    empty = notification_report([])
    assert empty["ok"] is True
    assert empty["summary"]["total_runs"] == 0
    assert empty["summary"]["attempts_total"] == 0
    assert empty["summary"]["retries_total"] == 0
    assert empty["summary"]["diagnostic_counts"] == {}
    assert empty["notifications"] == []


def test_results_are_defensive_copies_and_pipeline_is_deterministic():
    prefs = _prefs()
    prefs_before = str(prefs)
    system = build_notification_system(
        preferences=prefs,
        provider_policy={"email": {"fail_attempts": 1}},
        clock=FakeClock(NOW),
    )
    request = _notification()
    request_before = str(request)
    result = system.run(request)
    assert str(request) == request_before
    assert str(prefs) == prefs_before
    baseline = build_notification_system(
        preferences=_prefs(),
        provider_policy={"email": {"fail_attempts": 1}},
        clock=FakeClock(NOW),
    )
    other = build_notification_system(
        preferences=_prefs(),
        provider_policy={"email": {"fail_attempts": 1}},
        clock=FakeClock(NOW),
    )
    assert other.run(_notification()) == baseline.run(_notification())
    assert other.report() == baseline.report()
    result["delivery"]["deliveries"][0]["provider_ref"] = "TAMPERED"
    result["delivery"]["deliveries"][0]["attempts"].clear()
    assert system.report()["summary"]["attempts_total"] == 2
    records = system.center.records()
    records[0]["status"] = "tampered"
    assert system.center.records()[0]["status"] == "delivered"
    snap = system.center.snapshot()
    snap["records"].clear()
    assert len(system.center.snapshot()["records"]) == 1
```

## Examples

```python
# Example 1: compose a template, route by preference, and deliver.
from datetime import datetime, timezone

fixed_clock = lambda: datetime(2026, 6, 1, 10, 0, tzinfo=timezone.utc)
composed = compose_message(
    {
        "subject": "Update for {name}",
        "template": "Hello {name}, your order {order} shipped.",
        "variables": {"name": "Ada", "order": "ORD-1"},
    }
)
print(composed["subject"], "|", composed["body"], composed["variables_used"])
route = route_notification(
    {
        "notification_id": "NTF-1001",
        "recipient": "ada",
        "category": "transactional",
        "subject": composed["subject"],
        "body": composed["body"],
    },
    {"ada": {"email": True, "sms": True, "push": False}},
)
print(route["status"], [item["channel"] for item in route["channels"]], route["route_id"])
center = DeliveryCenter()
delivery = deliver_notification(route, center, fixed_clock)
print(delivery["status"], delivery["deliveries"][0]["provider_ref"], center.dedup_keys())

# Example 2: retries with deterministic backoff timestamps.
retry_route = route_notification(
    {
        "notification_id": "NTF-2001",
        "recipient": "ada",
        "category": "reminder",
        "channels": ["email"],
        "body": "Appointment tomorrow at 09:00",
    },
    {"ada": {"email": True}},
)
retry_center = DeliveryCenter(
    {"email": {"fail_attempts": 1}}, max_attempts=3, retry_backoff_seconds=60
)
retried = deliver_notification(retry_route, retry_center, fixed_clock)
attempts = retried["deliveries"][0]["attempts"]
print(retried["status"], [(a["attempt"], a["ok"], a["at"]) for a in attempts])

# Example 3: partial delivery and suppression.
partial_route = route_notification(
    {
        "notification_id": "NTF-3001",
        "recipient": "ada",
        "category": "marketing",
        "channels": ["email", "sms"],
        "body": "Spring release notes",
    },
    {"ada": {"email": True, "sms": True}},
)
partial_center = DeliveryCenter({"sms": {"fail_attempts": 5}}, max_attempts=3, retry_backoff_seconds=30)
partial = deliver_notification(partial_route, partial_center, fixed_clock)
print(partial["status"], partial["channels_delivered"], partial["channels_failed"], partial["attempt_count"])
suppressed_route = route_notification(
    {
        "notification_id": "NTF-3002",
        "recipient": "ada",
        "category": "transactional",
        "body": "Receipt copy",
    },
    {"ada": {"email": False}},
)
print(suppressed_route["status"], suppressed_route["diagnostics"][0]["code"])
invalid = compose_message({"template": "Hello {name}", "variables": {"name": True}})
print(invalid["diagnostics"][0]["code"])

# Example 4: the wired system, duplicate suppression, and the report.
system = build_notification_system(
    preferences={"ada": {"email": True, "sms": True, "push": False}},
    provider_policy={"email": {"fail_attempts": 1}},
    clock=fixed_clock,
    max_attempts=3,
    retry_backoff_seconds=20,
)
request = {
    "notification_id": "NTF-4001",
    "recipient": "ada",
    "category": "transactional",
    "template": "Hello {name}, your order {order} shipped.",
    "subject": "Update for {name}",
    "variables": {"name": "Ada", "order": "ORD-9"},
}
first = system.run(request)
duplicate = system.run(request)
print(first["status"], duplicate["status"], duplicate["duplicate"])
print(system.report()["summary"])
```

## Conformance

- [ ] Frontmatter preserves id `example-notification-system`, name `Notification Dispatch System`, type
      `system`, version `2.0.0`, author, MIT license, Python `>=3.12`, tags, empty dependencies, the four
      capabilities, and filesystem read permission.
- [ ] `compose_message` accepts only plain identifier placeholders and escaped braces, renders deterministically, and reports missing or invalid variables.
- [ ] `route_notification` applies category defaults, explicit channels, preference overrides, priority order, deduplication keys, and suppression warnings.
- [ ] `deliver_notification` performs deterministic retries with simulated backoff timestamps, reports per-channel outcomes, and never consumes keys on clock errors.
- [ ] Deduplication returns `duplicate` for identical payloads and `DEDUP_CONFLICT` for changed payloads sharing a key.
- [ ] `notification_report` aggregates statuses, channel counts, attempts, retries, diagnostic counts, and per-notification rows deterministically.
- [ ] `build_notification_system` installs all parts, validates wiring, and records rejected, suppressed, duplicate, and processed runs.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Invalid message | Message is not a mapping | `INVALID_MESSAGE` | Pass a message mapping |
| Bad template | Empty, unbalanced, positional, attribute, format, or conversion syntax | `INVALID_TEMPLATE`, `TEMPLATE_TOO_LONG` | Use plain `{name}` placeholders |
| Missing variable | Placeholder absent from variables | `MISSING_VARIABLE` | Supply every referenced variable |
| Bad variables | Non-mapping variables or unsupported value type | `INVALID_VARIABLES`, `INVALID_VARIABLE` | Use string or integer values |
| Rendered too long | Body exceeds 4000 or subject exceeds 200 characters | `MESSAGE_TOO_LONG`, `SUBJECT_TOO_LONG` | Shorten template or variable values |
| Invalid notification | Not a mapping or bad id, recipient, or category | `INVALID_NOTIFICATION`, `INVALID_NOTIFICATION_ID`, `INVALID_RECIPIENT`, `UNKNOWN_CATEGORY` | Fix fields |
| Invalid content | Missing body or non-string subject | `INVALID_BODY`, `INVALID_SUBJECT` | Provide body text |
| Bad channels | Empty, non-list, or unknown channel names | `INVALID_CHANNELS`, `UNKNOWN_CHANNEL` | Use known channel names |
| Bad preferences | Non-mapping preferences, unknown key, or non-boolean flag | `INVALID_PREFERENCES`, `INVALID_PREFERENCE` | Use recipient to channel booleans |
| No eligible channel | Every candidate is disabled | `NO_ELIGIBLE_CHANNEL` warning | Enable a channel for the recipient |
| Invalid route | Route missing fields, channels, body, or wrong stage | `INVALID_ROUTE` | Deliver a result from `route_notification` |
| Dedup conflict | Same dedup key with changed content | `DEDUP_CONFLICT` | Use a new dedup key for new content |
| Channel failure | Provider failed every allowed attempt | `DELIVERY_FAILED` | Inspect provider policy or use another channel |
| Clock failure | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return an aware `datetime` |
| Bad center config | Invalid attempts, backoff, policy, channel, or fail count | Configuration raises `NotificationError` | Fix `DeliveryCenter` arguments |
| Bad report input | Runs not a sequence or unknown status | `INVALID_RUNS`, `INVALID_RUN` | Pass recorded run mappings |

## Quick Reference

| Task | Function or Class |
|------|-------------------|
| Render template | `compose_message(message)` |
| Route notification | `route_notification(notification, preferences=None)` |
| Deliver route | `deliver_notification(route, center, clock=None)` |
| Build report | `notification_report(runs)` |
| Build wired system | `build_notification_system(preferences=None, provider_policy=None, clock=None, max_attempts=3, retry_backoff_seconds=60)` |
| Run pipeline | `NotificationDispatchSystem.run(request)` |
| Inspect wiring | `describe_parts()`, `system.validate_wiring()`, `PART_SPECS` |
| Delivery state | `DeliveryCenter`, `records()`, `dedup_keys()`, `snapshot()`, `fail_attempts_for()` |
| Constants | `CHANNELS`, `CATEGORY_CHANNELS`, `CATEGORY_DEFAULT_OPT_IN`, `RUN_STATUSES` |
| Diagnostics | `Diagnostic.as_dict()`, `NotificationError` |

## Related Modules

- [Order Processing System](system.mam) shows the original validate-charge-fulfil wiring style.
- [Fulfillment Pipeline System](fulfillment-system.mam) shares deterministic run records and replay semantics.
- [Billing and Invoice System](billing-system.mam) shares idempotency keys, conflict codes, and injected clocks for notices.
- [Approval Workflow System](approval-system.mam) shares audit-oriented reporting and threshold-driven behavior.

## References

- [MAM Specification](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [System Example](../../system.mam)
- Python `string.Formatter`, `hashlib`, and `datetime` standard library documentation
