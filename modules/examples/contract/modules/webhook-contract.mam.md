---
# MAM Metadata
id: example-webhook-contract
name: Webhook Delivery Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  Producer/consumer agreement for webhook delivery: deterministic event
  envelopes, HMAC-SHA256 signatures with replay protection, exponential retry
  schedules, ordering, deduplication by event id, and at-least-once
  acknowledgement classification.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - contract
  - api
  - webhooks

dependencies: []

capabilities:
  - build_event
  - verify_event
  - delivery_schedule
  - assess_delivery

permissions:
  filesystem:
    - read
---

# Webhook Delivery Contract

## Purpose

A webhook is an at-least-once message with a signature, a clock, and a retry
budget. This contract fixes the agreement between a producer that emits events
and a consumer that acknowledges, retries, deduplicates, or dead-letters them:
the envelope, canonical JSON, HMAC-SHA256 header, replay window, exponential
backoff, and receipt decision table. The reference implementation is pure:
secrets are caller-provided, clocks are injected, and there are no side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| event_type | string | Yes | Lowercase dot/underscore/hyphen name such as `order.created` |
| data | object | Yes | JSON-serializable payload normalized through canonical JSON |
| created_at | integer | Yes | Producer clock in Unix seconds; injected, never read from host |
| event_id | string | No | Stable id matching `[A-Za-z0-9][A-Za-z0-9._:-]{0,127}`; derived if omitted |
| event_version | string | No | Event schema `MAJOR.MINOR.PATCH`; defaults to `1.0.0` |
| attempt | integer | Yes | Delivery attempt starting at `1`; retries increment it |
| envelope | object | Yes | Seven-key envelope under verification or assessment |
| signature | string | Yes | Header value `v1.<unix-seconds>.<64-lowercase-hex>` |
| secret | string | Yes | Caller-provided HMAC key, at least 16 non-blank characters |
| now | integer | Yes | Consumer clock in Unix seconds; injected for determinism |
| tolerance | integer | No | Replay window in seconds, default `300`, applied both ways |
| status | string | Yes | Receipt outcome: `ack`, `retryable`, or `permanent` |
| seen | list | No | Already-processed event ids used for duplicate suppression |
| max_attempts | integer | No | Retry budget, default `5`, valid range `1..100` |
| base_delay | integer | No | First retry delay in seconds, default `30` |
| max_delay | integer | No | Retry delay cap in seconds, default `3600` |
| jitter | number | No | Deterministic jitter fraction in `[0.0, 1.0]`, default `0.0` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| envelope | object | `contract`, `id`, `type`, `version`, `created_at`, `data`, `attempt` |
| signature | string | Self-describing HMAC-SHA256 header `v1.<timestamp>.<hex>` |
| verification | object | `ok`, `code`, `errors`, `signed_at`, `age_seconds`, identity fields |
| schedule | object | `retryable`, `exhausted`, `delay_seconds`, `next_at`, `remaining_attempts`, `plan` |
| decision | object | `action`, `process`, `duplicate`, `reason`, `errors`, delay fields, event identity |
| ledger | class | `DeliveryLedger` exposing processed ids, records, and snapshots |

## Capabilities

### build_event

Build a deterministic envelope from event type, payload, and injected `created_at`; an omitted `event_id` is derived from canonical JSON of type, version, timestamp, and data.

### verify_event

Validate envelope shape and event version, check the signed timestamp against the replay window, and compare the HMAC-SHA256 digest in constant time; every outcome has the same shape.

### delivery_schedule

Compute the deterministic exponential retry delay and remaining plan; delays grow as `base_delay * 2 ** (attempt - 1)`, cap at `max_delay`, and jitter is seeded from SHA-256 of event id and attempt.

### assess_delivery

Classify a receipt as `ack`, `retry`, `drop`, or `dlq`; processed event ids become an idempotent duplicate `ack`, acks after retries process, and retryable failures at the budget become `dlq`.

## Guarantees

- `build_event` emits exactly the seven contract keys; retries reuse the event id and only increment `attempt`.
- Canonical JSON sorts keys, strips whitespace, preserves UTF-8, and rejects non-finite numbers, non-string object keys, and non-JSON values.
- Signatures are `v1.<unix>.<hex>` over `v1.<unix>.<canonical-envelope>` with HMAC-SHA256 and the caller's UTF-8 secret; comparison uses `hmac.compare_digest`.
- Secrets are never embedded, stored, returned, or logged; signing and verification are pure and offline.
- Signed timestamps stay within `tolerance` seconds of `now` both ways, and `created_at` may not be in the future beyond `tolerance`.
- Retry delays are deterministic, positive, capped at `max_delay`, and independent of randomness or wall-clock time.
- `process` is `true` only for a first-seen acknowledged event, never for duplicates, `retry`, `drop`, or `dlq`.
- Invalid untrusted envelopes return structured failures; invalid caller configuration raises `ValueError`.

## Compatibility Window

- Published module majors are `1` and `2`; event versions with major `1` or `2` are accepted with any minor and patch number.
- A consumer may be at most `COMPATIBILITY_WINDOW` (1) major behind its producer and may never be ahead of its producer.
- Unknown majors such as event version `3.0.0` are rejected, never guessed.
- Envelopes declare contract `2.0.0`; `verify_event` accepts contract majors `1` and `2` and covers extra keys when verifying the signature.
- `DEPRECATED_FIELDS` is empty in v2; v1's `payload` key was renamed to `data`.

## Breaking Change Policy

- Removing an envelope key, changing canonical JSON, changing the signature scheme or signed message, or changing replay-window semantics requires a new major.
- Changing retry formula, cap behavior, jitter seeding, deduplication identity, or delivery action meanings requires a new major.
- Adding an optional envelope or result field is minor; consumers ignore unknown keys, and optional envelope keys stay covered by the signature.
- Deprecation lists the field in `DEPRECATED_FIELDS`, documents a replacement, and survives at least one full major before removal.
- Unknown signature schemes are rejected explicitly, never downgraded.

## Rules

- Clocks and timestamps are non-negative Unix-second integers; booleans are never accepted as integers.
- Event types are lowercase segments separated by `.`, `_`, or `-`; event ids are stable opaque strings of at most 128 characters.
- Versions are strict `MAJOR.MINOR.PATCH` without leading zeros.
- Retries keep the event id, increment `attempt`, and are re-signed with a fresh timestamp while `created_at` and `data` stay unchanged.
- Consumers verify signature, envelope, and replay window before acting, and deduplicate only after acknowledgement.
- `retryable` schedules a retry while `attempt < max_attempts` and routes to `dlq` at the budget; `permanent` maps to `drop`; `ack` processes first-seen.
- Jitter requires a valid `event_id`; blank secrets or secrets under 16 characters are rejected before any HMAC operation.

## Workflow

```mermaid
flowchart TD
    A[producer event] --> B[build_event]
    B --> C[sign_event with injected timestamp]
    C --> D[deliver envelope and signature]
    D --> E[verify_event]
    E --> F{ok}
    F -->|no| G[reject with code and errors]
    F -->|yes| H[assess_delivery]
    H --> I{event id already processed}
    I -->|yes| J[ack duplicate, process false]
    I -->|no| K{receipt status}
    K -->|ack| L[ack, process true]
    K -->|permanent| M[drop]
    K -->|retryable| N[delivery_schedule]
    N --> O{attempt under max_attempts}
    O -->|yes| P[retry at next_at]
    O -->|no| Q[dlq]
    L --> R[ledger records ack]
    P --> S[increment attempt and re-sign]
    S --> D
```

## Python

```python
import hashlib, hmac, json, math, re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

CONTRACT_VERSION = "2.0.0"
PUBLISHED_MAJORS = (1, 2)
SUPPORTED_EVENT_MAJORS = (1, 2)
COMPATIBILITY_WINDOW = 1
SIGNATURE_SCHEME = "v1"
DEFAULT_MAX_ATTEMPTS = 5
MAX_ATTEMPTS_LIMIT = 100
BASE_RETRY_SECONDS = 30
MAX_RETRY_SECONDS = 3600
MAX_CONFIGURED_DELAY = 604800
REPLAY_WINDOW_SECONDS = 300
MIN_SECRET_LENGTH = 16
ENVELOPE_KEYS = ("contract", "id", "type", "version", "created_at", "data", "attempt")
DEPRECATED_FIELDS: Tuple[str, ...] = ()
RECEIPT_STATUSES = ("ack", "retryable", "permanent")
_SEMVER_RE = re.compile(r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")
_EVENT_TYPE_RE = re.compile(r"^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$")
_EVENT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _require_int(name: str, value: Any, minimum: Optional[int] = None, maximum: Optional[int] = None) -> int:
    if not _is_int(value):
        raise ValueError(f"{name} must be an integer")
    if minimum is not None and value < minimum:
        raise ValueError(f"{name} must be >= {minimum}")
    if maximum is not None and value > maximum:
        raise ValueError(f"{name} must be <= {maximum}")
    return value


def _parse_semver(version: Any, name: str = "version") -> Tuple[int, int, int]:
    match = _SEMVER_RE.fullmatch(version) if isinstance(version, str) else None
    if match is None:
        raise ValueError(f"{name} must be strict MAJOR.MINOR.PATCH, got {version!r}")
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def _check_keys(value: Any) -> None:
    if isinstance(value, list):
        for item in value:
            _check_keys(item)
    elif isinstance(value, dict):
        for key, item in value.items():
            if not isinstance(key, str):
                raise ValueError("object keys must be strings")
            _check_keys(item)


def canonical_json(value: Any) -> str:
    """Serialize JSON deterministically: sorted keys, no whitespace, strict numbers."""
    try:
        _check_keys(value)
        return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"value is not canonical JSON: {exc}") from exc


def _normalize_object(data: Any, name: str = "data") -> Dict[str, Any]:
    if not isinstance(data, Mapping):
        raise ValueError(f"{name} must be a JSON object")
    candidate = dict(data)
    _check_keys(candidate)
    return json.loads(canonical_json(candidate))


def _secret_bytes(secret: Any) -> bytes:
    if not isinstance(secret, str) or len(secret) < MIN_SECRET_LENGTH or not secret.strip():
        raise ValueError(f"secret must be a non-blank string of at least {MIN_SECRET_LENGTH} characters")
    return secret.encode("utf-8")


@dataclass(frozen=True)
class WebhookEnvelope:
    """Immutable view of the canonical webhook envelope signed on the wire."""
    contract: str
    id: str
    type: str
    version: str
    created_at: int
    data: Dict[str, Any]
    attempt: int

    def to_dict(self) -> Dict[str, Any]:
        """Return the envelope as a plain dictionary in contract key order."""
        return {key: getattr(self, key) for key in ENVELOPE_KEYS}

    def canonical(self) -> str:
        """Return the canonical JSON string covered by signatures."""
        return canonical_json(self.to_dict())

    def with_attempt(self, attempt: int) -> "WebhookEnvelope":
        """Return a retry copy with the same identity and a new attempt number."""
        _require_int("attempt", attempt, 1)
        return WebhookEnvelope(self.contract, self.id, self.type, self.version, self.created_at, self.data, attempt)


def build_event(event_type: str, data: Mapping[str, Any], created_at: int, *,
                event_id: Optional[str] = None, event_version: str = "1.0.0",
                attempt: int = 1) -> Dict[str, Any]:
    """Build a deterministic webhook envelope; retries reuse the id and bump attempt."""
    if not isinstance(event_type, str) or len(event_type) > 128 or _EVENT_TYPE_RE.fullmatch(event_type) is None:
        raise ValueError("event_type must be lowercase dot/underscore/hyphen segments (max 128)")
    normalized = _normalize_object(data, "data")
    _require_int("created_at", created_at, 0)
    major, _, _ = _parse_semver(event_version, "event_version")
    if major not in SUPPORTED_EVENT_MAJORS:
        raise ValueError(f"unsupported event_version major {major}; supported majors are {SUPPORTED_EVENT_MAJORS}")
    _require_int("attempt", attempt, 1)
    if event_id is None:
        seed = canonical_json({"data": normalized, "created_at": created_at, "type": event_type, "version": event_version})
        event_id = "evt_" + hashlib.sha256(seed.encode("utf-8")).hexdigest()[:24]
    elif not isinstance(event_id, str) or _EVENT_ID_RE.fullmatch(event_id) is None:
        raise ValueError("event_id must match [A-Za-z0-9][A-Za-z0-9._:-]{0,127}")
    return WebhookEnvelope(CONTRACT_VERSION, event_id, event_type, event_version, created_at, normalized, attempt).to_dict()


def _envelope_errors(envelope: Any) -> List[str]:
    if not isinstance(envelope, Mapping):
        return ["envelope must be an object"]
    errors = [f"envelope is missing key {key!r}" for key in ENVELOPE_KEYS if key not in envelope]
    if errors:
        return errors
    candidate = dict(envelope)
    try:
        canonical_json(candidate)
    except ValueError as exc:
        errors.append(str(exc))
    for field, published in (("contract", PUBLISHED_MAJORS), ("version", SUPPORTED_EVENT_MAJORS)):
        try:
            major, _, _ = _parse_semver(candidate[field], f"envelope.{field}")
            if major not in published:
                errors.append(f"unsupported {field} major {major}")
        except ValueError as exc:
            errors.append(str(exc))
    if not isinstance(candidate["id"], str) or _EVENT_ID_RE.fullmatch(candidate["id"]) is None:
        errors.append("envelope.id is not a valid event id")
    if not isinstance(candidate["type"], str) or len(candidate["type"]) > 128 or _EVENT_TYPE_RE.fullmatch(candidate["type"]) is None:
        errors.append("envelope.type is not a valid event type")
    if not _is_int(candidate["created_at"]) or candidate["created_at"] < 0:
        errors.append("envelope.created_at must be a non-negative integer")
    if not isinstance(candidate["data"], dict):
        errors.append("envelope.data must be a JSON object")
    if not _is_int(candidate["attempt"]) or candidate["attempt"] < 1:
        errors.append("envelope.attempt must be an integer >= 1")
    return errors


def _signature_message(timestamp: int, envelope: Mapping[str, Any]) -> bytes:
    return f"{SIGNATURE_SCHEME}.{timestamp}.".encode("ascii") + canonical_json(dict(envelope)).encode("utf-8")


def sign_event(envelope: Mapping[str, Any], secret: str, *, timestamp: Optional[int] = None) -> str:
    """Mint a self-describing `v1.<unix>.<hex>` HMAC-SHA256 header for an envelope."""
    key = _secret_bytes(secret)
    errors = _envelope_errors(envelope)
    if errors:
        raise ValueError("cannot sign an invalid envelope: " + "; ".join(errors))
    signed_at = envelope["created_at"] if timestamp is None else timestamp
    _require_int("timestamp", signed_at, 0)
    digest = hmac.new(key, _signature_message(signed_at, envelope), hashlib.sha256).hexdigest()
    return f"{SIGNATURE_SCHEME}.{signed_at}.{digest}"


def _verification(ok: bool, code: str, errors: List[str], envelope: Optional[Mapping[str, Any]] = None,
                  signed_at: Optional[int] = None, age_seconds: Optional[int] = None) -> Dict[str, Any]:
    safe = envelope if isinstance(envelope, Mapping) else {}
    return {"ok": ok, "code": code, "errors": errors, "signed_at": signed_at, "age_seconds": age_seconds,
            "event_id": safe.get("id"), "event_version": safe.get("version"),
            "contract": safe.get("contract"), "attempt": safe.get("attempt")}


def verify_event(envelope: Mapping[str, Any], signature: str, secret: str, *,
                 now: int, tolerance: int = REPLAY_WINDOW_SECONDS) -> Dict[str, Any]:
    """Verify envelope shape, HMAC-SHA256 signature and replay window."""
    key = _secret_bytes(secret)
    _require_int("now", now, 0)
    _require_int("tolerance", tolerance, 0)
    errors = _envelope_errors(envelope)
    if errors:
        return _verification(False, "invalid_envelope", errors, envelope)
    if envelope["created_at"] > now + tolerance:
        return _verification(False, "invalid_envelope", ["envelope.created_at is in the future beyond tolerance"], envelope)
    if not isinstance(signature, str) or not signature:
        return _verification(False, "invalid_signature", ["signature must be a non-empty string"], envelope)
    parts = signature.split(".")
    if len(parts) != 3:
        return _verification(False, "invalid_signature", ["signature must have the form v1.<timestamp>.<hex>"], envelope)
    scheme, raw_timestamp, provided = parts
    if scheme != SIGNATURE_SCHEME:
        return _verification(False, "unsupported_scheme", [f"unsupported signature scheme {scheme!r}"], envelope)
    if not raw_timestamp.isascii() or not raw_timestamp.isdigit():
        return _verification(False, "invalid_signature", ["signature timestamp must be an unsigned integer"], envelope)
    signed_at = int(raw_timestamp)
    if len(provided) != 64 or any(ch not in "0123456789abcdef" for ch in provided):
        return _verification(False, "invalid_signature", ["signature digest must be 64 lowercase hex characters"], envelope, signed_at)
    expected = hmac.new(key, _signature_message(signed_at, envelope), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, provided):
        return _verification(False, "invalid_signature", ["signature does not match envelope, timestamp and secret"], envelope, signed_at)
    age = now - signed_at
    if signed_at > now + tolerance:
        return _verification(False, "future_timestamp", [f"signed timestamp is {signed_at - now}s in the future; tolerance is {tolerance}s"], envelope, signed_at, age)
    if age > tolerance:
        return _verification(False, "stale_timestamp", [f"signed timestamp is {age}s old; tolerance is {tolerance}s"], envelope, signed_at, age)
    return _verification(True, "ok", [], envelope, signed_at, age)


def _validate_schedule_config(max_attempts: Any, base_delay: Any, max_delay: Any, jitter: Any) -> None:
    _require_int("max_attempts", max_attempts, 1, MAX_ATTEMPTS_LIMIT)
    _require_int("base_delay", base_delay, 1, MAX_CONFIGURED_DELAY)
    _require_int("max_delay", max_delay, base_delay, MAX_CONFIGURED_DELAY)
    if isinstance(jitter, bool) or not isinstance(jitter, (int, float)) or not math.isfinite(jitter) or not 0.0 <= float(jitter) <= 1.0:
        raise ValueError("jitter must be a finite number between 0.0 and 1.0")


def _retry_delay(attempt: int, base_delay: int, max_delay: int, jitter: float, event_id: Optional[str]) -> int:
    raw = min(max_delay, base_delay * (2 ** (attempt - 1)))
    if jitter > 0.0:
        digest = hashlib.sha256(f"{event_id}:{attempt}".encode("utf-8")).digest()
        unit = int.from_bytes(digest[:8], "big") / float(1 << 64)
        raw = int(round(raw * (1.0 + jitter * unit)))
    return max(1, min(max_delay, raw))


def delivery_schedule(attempt: int, *, max_attempts: int = DEFAULT_MAX_ATTEMPTS,
                      base_delay: int = BASE_RETRY_SECONDS, max_delay: int = MAX_RETRY_SECONDS,
                      jitter: float = 0.0, event_id: Optional[str] = None,
                      now: Optional[int] = None) -> Dict[str, Any]:
    """Return the deterministic exponential backoff decision and remaining plan."""
    _require_int("attempt", attempt, 1)
    _validate_schedule_config(max_attempts, base_delay, max_delay, jitter)
    if now is not None:
        _require_int("now", now, 0)
    if jitter > 0.0 and (not isinstance(event_id, str) or _EVENT_ID_RE.fullmatch(event_id) is None):
        raise ValueError("jitter > 0 requires a valid event_id for deterministic seeding")
    retryable = attempt < max_attempts
    delay = _retry_delay(attempt, base_delay, max_delay, float(jitter), event_id) if retryable else None
    next_at = now + delay if retryable and now is not None and delay is not None else None
    plan: List[Dict[str, Any]] = []
    if retryable:
        elapsed = 0
        for future_attempt in range(attempt + 1, max_attempts + 1):
            future_delay = _retry_delay(future_attempt - 1, base_delay, max_delay, float(jitter), event_id)
            elapsed += future_delay
            plan.append({"attempt": future_attempt, "delay_seconds": future_delay,
                         "at": now + elapsed if now is not None else None})
    return {"attempt": attempt, "max_attempts": max_attempts, "retryable": retryable,
            "exhausted": not retryable, "remaining_attempts": max(0, max_attempts - attempt),
            "delay_seconds": delay, "next_at": next_at, "plan": plan, "jitter": float(jitter)}


def _delivery_result(envelope: Optional[Mapping[str, Any]], action: str, process: bool, duplicate: bool,
                     max_attempts: int, reason: str, delay_seconds: Optional[int] = None,
                     next_at: Optional[int] = None, errors: Optional[List[str]] = None) -> Dict[str, Any]:
    safe = envelope if isinstance(envelope, Mapping) else {}
    valid = not errors
    return {"event_id": safe.get("id") if valid else None, "action": action, "process": process,
            "duplicate": duplicate, "attempt": safe.get("attempt") if valid else None,
            "max_attempts": max_attempts, "reason": reason, "delay_seconds": delay_seconds,
            "next_at": next_at, "errors": list(errors or [])}


def assess_delivery(envelope: Mapping[str, Any], receipt: Mapping[str, Any], *, now: int,
                    seen: Optional[Iterable[str]] = None, max_attempts: int = DEFAULT_MAX_ATTEMPTS,
                    base_delay: int = BASE_RETRY_SECONDS, max_delay: int = MAX_RETRY_SECONDS,
                    jitter: float = 0.0) -> Dict[str, Any]:
    """Classify one at-least-once delivery outcome as ack, retry, drop or dlq."""
    _require_int("now", now, 0)
    _validate_schedule_config(max_attempts, base_delay, max_delay, jitter)
    errors = _envelope_errors(envelope)
    if errors:
        return _delivery_result(envelope, "drop", False, False, max_attempts, "invalid envelope; reject delivery", errors=errors)
    if not isinstance(receipt, Mapping) or receipt.get("status") not in RECEIPT_STATUSES:
        raise ValueError(f"receipt must be a mapping with status in {RECEIPT_STATUSES}")
    status = receipt["status"]
    seen_ids: set[str] = set()
    if seen is not None:
        if isinstance(seen, (str, bytes)):
            raise ValueError("seen must be an iterable of event ids, not a string")
        for item in seen:
            if not isinstance(item, str) or not item:
                raise ValueError("seen must contain non-empty event id strings")
            seen_ids.add(item)
    event_id, attempt = envelope["id"], envelope["attempt"]
    if event_id in seen_ids:
        return _delivery_result(envelope, "ack", False, True, max_attempts, "duplicate delivery suppressed by event id")
    if status == "ack":
        return _delivery_result(envelope, "ack", True, False, max_attempts, "consumer acknowledged delivery")
    if status == "permanent":
        return _delivery_result(envelope, "drop", False, False, max_attempts, "permanent failure; do not retry")
    schedule = delivery_schedule(attempt, max_attempts=max_attempts, base_delay=base_delay,
                                 max_delay=max_delay, jitter=jitter, event_id=event_id, now=now)
    if schedule["retryable"]:
        return _delivery_result(envelope, "retry", False, False, max_attempts, "transient failure; retry scheduled",
                                delay_seconds=schedule["delay_seconds"], next_at=schedule["next_at"])
    return _delivery_result(envelope, "dlq", False, False, max_attempts, "retry budget exhausted; route to dead-letter queue")


class DeliveryLedger:
    """In-memory deduplication ledger keyed by event id for at-least-once consumers."""
    def __init__(self) -> None:
        self._records: Dict[str, Dict[str, Any]] = {}

    def is_processed(self, event_id: str) -> bool:
        """True when the event id was acknowledged and must not be processed again."""
        record = self._records.get(event_id)
        return bool(record and record["status"] == "acked")

    def processed_ids(self) -> List[str]:
        """Return acknowledged event ids in sorted order for `seen` injection."""
        return sorted(key for key, record in self._records.items() if record["status"] == "acked")

    def get(self, event_id: str) -> Optional[Dict[str, Any]]:
        """Return a defensive copy of one event record, or None when unseen."""
        record = self._records.get(event_id)
        return dict(record) if record is not None else None

    def snapshot(self) -> List[Dict[str, Any]]:
        """Return defensive copies of every event record ordered by event id."""
        return [dict(self._records[key]) for key in sorted(self._records)]

    def apply(self, envelope: Mapping[str, Any], receipt: Mapping[str, Any], *, now: int,
              max_attempts: int = DEFAULT_MAX_ATTEMPTS, base_delay: int = BASE_RETRY_SECONDS,
              max_delay: int = MAX_RETRY_SECONDS, jitter: float = 0.0) -> Dict[str, Any]:
        """Assess a receipt against processed ids, update state, and return the decision."""
        decision = assess_delivery(envelope, receipt, now=now, seen=self.processed_ids(),
                                   max_attempts=max_attempts, base_delay=base_delay,
                                   max_delay=max_delay, jitter=jitter)
        if decision["duplicate"] or (decision["action"] == "drop" and decision["errors"]):
            return decision
        event_id = decision["event_id"]
        previous = self._records.get(event_id)
        status = {"ack": "acked", "retry": "retry_pending", "drop": "dropped", "dlq": "dead_letter"}
        self._records[event_id] = {"id": event_id, "deliveries": (previous["deliveries"] if previous else 0) + 1,
                                   "last_attempt": decision["attempt"], "status": status[decision["action"]],
                                   "last_action": decision["action"], "updated_at": now}
        return decision
```

## Tests

### Input

```yaml
event_type: order.created
data: {order_id: 42, items: [a, b]}
created_at: 1800000000
receipt: {status: ack}
now: 1800000000
```

### Expected

```yaml
ok: true
action: ack
process: true
duplicate: false
contract: 2.0.0
```

```python
NOW = 1_800_000_000
SECRET = "whsec_test_fixture_0001_not_a_real_secret"


def _expect_value_error(call):
    try:
        call()
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def test_build_event_determinism_overrides_and_validation():
    first = build_event("order.created", {"order_id": 42, "items": ["a"]}, NOW)
    second = build_event("order.created", {"items": ["a"], "order_id": 42}, NOW)
    assert first == second and list(first) == list(ENVELOPE_KEYS)
    assert first["contract"] == "2.0.0" and first["id"].startswith("evt_") and len(first["id"]) == 28
    assert (first["type"], first["version"], first["created_at"], first["attempt"]) == ("order.created", "1.0.0", NOW, 1)
    explicit = build_event("order.created", {"order_id": 42, "items": ["a"]}, NOW,
                           event_id="evt_custom-1", event_version="2.3.0", attempt=3)
    assert explicit["id"] == "evt_custom-1" and explicit["version"] == "2.3.0" and explicit["attempt"] == 3
    other_version = build_event("order.created", {"order_id": 42, "items": ["a"]}, NOW, event_version="2.3.0")
    assert other_version["id"] != first["id"]
    envelope = WebhookEnvelope("2.0.0", first["id"], "order.created", "1.0.0", NOW, {"order_id": 42, "items": ["a"]}, 1)
    assert envelope.canonical() == canonical_json(first) and envelope.with_attempt(2).attempt == 2
    for call in (
        lambda: build_event("Order Created", {}, NOW),
        lambda: build_event("order.created", ["not", "an", "object"], NOW),
        lambda: build_event("order.created", {"bad": float("nan")}, NOW),
        lambda: build_event("order.created", {1: "x"}, NOW),
        lambda: build_event("order.created", {}, -1),
        lambda: build_event("order.created", {}, True),
        lambda: build_event("order.created", {}, NOW, event_version="3.0.0"),
        lambda: build_event("order.created", {}, NOW, event_version="01.0.0"),
        lambda: build_event("order.created", {}, NOW, attempt=0),
        lambda: build_event("order.created", {}, NOW, event_id="bad id!"),
    ):
        _expect_value_error(call)


def test_sign_verify_round_trip_resigned_retry_and_secret_validation():
    envelope = build_event("invoice.paid", {"invoice_id": "inv_9", "amount": 1200}, NOW)
    signature = sign_event(envelope, SECRET)
    assert signature.startswith(f"v1.{NOW}.") and len(signature) == 78
    report = verify_event(envelope, signature, SECRET, now=NOW + 10)
    assert report["ok"] is True and report["code"] == "ok" and report["errors"] == []
    assert report["signed_at"] == NOW and report["age_seconds"] == 10 and report["attempt"] == 1
    assert report["event_id"] == envelope["id"] and report["event_version"] == "1.0.0"
    assert verify_event(envelope, signature, SECRET, now=NOW + REPLAY_WINDOW_SECONDS)["ok"] is True
    retry = dict(envelope, attempt=2)
    retry_signature = sign_event(retry, SECRET, timestamp=NOW + 3600)
    retry_report = verify_event(retry, retry_signature, SECRET, now=NOW + 3610)
    assert retry_report["ok"] is True and retry_report["attempt"] == 2 and retry_report["age_seconds"] == 10
    for bad_secret in ("", "short", "                    ", None, 123):
        _expect_value_error(lambda secret=bad_secret: sign_event(envelope, secret))
    _expect_value_error(lambda: verify_event(envelope, "v1.0." + "0" * 64, "short", now=NOW))
    _expect_value_error(lambda: sign_event(dict(envelope, attempt=0), SECRET))
    _expect_value_error(lambda: verify_event(envelope, "v1.0." + "0" * 64, SECRET, now=-1))
    _expect_value_error(lambda: verify_event(envelope, "v1.0." + "0" * 64, SECRET, now=NOW, tolerance=-1))


def test_verify_rejects_tampering_timestamps_malformed_and_unknown_versions():
    envelope = build_event("invoice.paid", {"invoice_id": "inv_9", "amount": 1200}, NOW)
    signature = sign_event(envelope, SECRET)
    tampered = dict(envelope, data={"invoice_id": "inv_9", "amount": 1})
    assert verify_event(tampered, signature, SECRET, now=NOW)["code"] == "invalid_signature"
    bad_header = signature[:-1] + ("0" if signature[-1] != "0" else "1")
    assert verify_event(envelope, bad_header, SECRET, now=NOW)["code"] == "invalid_signature"
    wrong_secret = "whsec_other_fixture_0002_not_a_real_secret"
    assert verify_event(envelope, signature, wrong_secret, now=NOW)["code"] == "invalid_signature"
    stale = verify_event(envelope, signature, SECRET, now=NOW + REPLAY_WINDOW_SECONDS + 1)
    assert stale["ok"] is False and stale["code"] == "stale_timestamp"
    assert stale["age_seconds"] == REPLAY_WINDOW_SECONDS + 1
    future_signature = sign_event(envelope, SECRET, timestamp=NOW + REPLAY_WINDOW_SECONDS + 1)
    assert verify_event(envelope, future_signature, SECRET, now=NOW)["code"] == "future_timestamp"
    future_envelope = build_event("order.created", {"order_id": 7}, NOW + REPLAY_WINDOW_SECONDS + 1)
    future_created = verify_event(future_envelope, sign_event(future_envelope, SECRET, timestamp=NOW), SECRET, now=NOW)
    assert future_created["code"] == "invalid_envelope" and "created_at" in future_created["errors"][0]
    for candidate, code in (("", "invalid_signature"), ("v2.100." + "0" * 64, "unsupported_scheme"),
                            ("v1.abc." + "0" * 64, "invalid_signature"), ("v1.100." + "0" * 63, "invalid_signature"),
                            ("v1.100." + "A" * 64, "invalid_signature"), ("v1.100.too.many.parts", "invalid_signature")):
        report = verify_event(envelope, candidate, SECRET, now=NOW)
        assert report["ok"] is False and report["code"] == code, (candidate, report)
    versioned = build_event("order.created", {}, NOW, event_version="2.0.0")
    versioned_signature = sign_event(versioned, SECRET)
    unknown = verify_event(dict(versioned, version="3.0.0"), versioned_signature, SECRET, now=NOW)
    assert unknown["code"] == "invalid_envelope" and any("version major 3" in error for error in unknown["errors"])
    missing = {key: value for key, value in versioned.items() if key != "data"}
    assert verify_event(missing, versioned_signature, SECRET, now=NOW)["errors"] == ["envelope is missing key 'data'"]


def test_delivery_schedule_exponential_cap_exhaustion_and_jitter():
    report = delivery_schedule(1, max_attempts=6, base_delay=30, max_delay=500, now=1000)
    assert report["retryable"] is True and report["exhausted"] is False
    assert report["delay_seconds"] == 30 and report["next_at"] == 1030 and report["remaining_attempts"] == 5
    assert [entry["attempt"] for entry in report["plan"]] == [2, 3, 4, 5, 6]
    assert [entry["delay_seconds"] for entry in report["plan"]] == [30, 60, 120, 240, 480]
    assert [entry["at"] for entry in report["plan"]] == [1030, 1090, 1210, 1450, 1930]
    assert delivery_schedule(6, max_attempts=8, base_delay=30, max_delay=500)["delay_seconds"] == 500
    capped = delivery_schedule(6, max_attempts=8, base_delay=30, max_delay=500)
    assert [entry["delay_seconds"] for entry in capped["plan"]] == [500, 500]
    exhausted = delivery_schedule(5, max_attempts=5, now=1000)
    assert exhausted["retryable"] is False and exhausted["exhausted"] is True
    assert exhausted["delay_seconds"] is None and exhausted["next_at"] is None
    assert exhausted["plan"] == [] and exhausted["remaining_attempts"] == 0
    assert delivery_schedule(9, max_attempts=5)["exhausted"] is True
    first = delivery_schedule(1, base_delay=100, max_delay=1000, jitter=0.5, event_id="evt_a", now=50)
    second = delivery_schedule(1, base_delay=100, max_delay=1000, jitter=0.5, event_id="evt_a", now=50)
    other = delivery_schedule(1, base_delay=100, max_delay=1000, jitter=0.5, event_id="evt_b", now=50)
    assert first == second and 100 <= first["delay_seconds"] <= 150
    assert 100 <= other["delay_seconds"] <= 150 and first["delay_seconds"] != other["delay_seconds"]
    assert first["plan"][0]["delay_seconds"] >= first["delay_seconds"]
    for call in (
        lambda: delivery_schedule(0), lambda: delivery_schedule(True),
        lambda: delivery_schedule(1, max_attempts=0),
        lambda: delivery_schedule(1, max_attempts=MAX_ATTEMPTS_LIMIT + 1),
        lambda: delivery_schedule(1, base_delay=0),
        lambda: delivery_schedule(1, base_delay=100, max_delay=50),
        lambda: delivery_schedule(1, jitter=1.5),
        lambda: delivery_schedule(1, jitter=float("nan")),
        lambda: delivery_schedule(1, jitter=0.2),
        lambda: delivery_schedule(1, jitter=0.2, event_id="bad id!"),
        lambda: delivery_schedule(1, now=-1), lambda: delivery_schedule(1, base_delay=True),
    ):
        _expect_value_error(call)


def test_assess_delivery_decisions_and_validation():
    first = build_event("order.created", {"order_id": 7}, NOW)
    acked = assess_delivery(first, {"status": "ack"}, now=NOW + 1)
    assert acked["action"] == "ack" and acked["process"] is True and acked["duplicate"] is False
    assert acked["errors"] == [] and acked["delay_seconds"] is None and acked["next_at"] is None
    assert acked["event_id"] == first["id"] and acked["attempt"] == 1
    retry = assess_delivery(first, {"status": "retryable"}, now=NOW, base_delay=30, max_attempts=3)
    assert retry["action"] == "retry" and retry["process"] is False
    assert retry["delay_seconds"] == 30 and retry["next_at"] == NOW + 30
    second = dict(first, attempt=2)
    late_ack = assess_delivery(second, {"status": "ack"}, now=NOW + 30, base_delay=30, max_attempts=3)
    assert late_ack["action"] == "ack" and late_ack["process"] is True and late_ack["attempt"] == 2
    dropped = assess_delivery(first, {"status": "permanent"}, now=NOW)
    assert dropped["action"] == "drop" and dropped["process"] is False and "permanent" in dropped["reason"]
    exhausted = build_event("order.created", {}, NOW, attempt=3)
    dlq = assess_delivery(exhausted, {"status": "retryable"}, now=NOW, max_attempts=3)
    assert dlq["action"] == "dlq" and dlq["process"] is False and "dead-letter" in dlq["reason"]
    assert dlq["delay_seconds"] is None and dlq["next_at"] is None
    duplicate = assess_delivery(first, {"status": "ack"}, now=NOW, seen=[first["id"]])
    assert duplicate["action"] == "ack" and duplicate["duplicate"] is True and duplicate["process"] is False
    assert "duplicate" in duplicate["reason"]
    again = assess_delivery(first, {"status": "retryable"}, now=NOW, seen={first["id"]})
    assert again["duplicate"] is True and again["action"] == "ack" and again["delay_seconds"] is None
    broken = dict(first, version="9.0.0")
    rejected = assess_delivery(broken, {"status": "ack"}, now=NOW)
    assert rejected["action"] == "drop" and rejected["errors"] and rejected["event_id"] is None
    for bad_receipt in ({}, {"status": "maybe"}, None, "ack"):
        _expect_value_error(lambda receipt=bad_receipt: assess_delivery(first, receipt, now=NOW))
    for bad_seen in ("evt_string", [""], [123]):
        _expect_value_error(lambda seen=bad_seen: assess_delivery(first, {"status": "ack"}, now=NOW, seen=seen))
    _expect_value_error(lambda: assess_delivery(first, {"status": "ack"}, now=-1))
    _expect_value_error(lambda: assess_delivery(first, {"status": "ack"}, now=NOW, max_attempts=0))
    _expect_value_error(lambda: assess_delivery(first, {"status": "ack"}, now=NOW, jitter=2.0))


def test_delivery_ledger_full_lifecycle():
    ledger = DeliveryLedger()
    first = build_event("order.created", {"order_id": 7}, NOW)
    step1 = ledger.apply(first, {"status": "retryable"}, now=NOW, base_delay=30, max_attempts=3)
    assert step1["action"] == "retry" and ledger.is_processed(first["id"]) is False
    assert ledger.processed_ids() == []
    second = dict(first, attempt=2)
    step2 = ledger.apply(second, {"status": "ack"}, now=NOW + 30, base_delay=30, max_attempts=3)
    assert step2["action"] == "ack" and step2["process"] is True
    assert ledger.is_processed(first["id"]) is True and ledger.processed_ids() == [first["id"]]
    step3 = ledger.apply(second, {"status": "ack"}, now=NOW + 31)
    assert step3["action"] == "ack" and step3["duplicate"] is True and step3["process"] is False
    record = ledger.get(first["id"])
    assert record is not None and record["deliveries"] == 2 and record["last_attempt"] == 2
    assert record["status"] == "acked" and record["updated_at"] == NOW + 30
    dropped = build_event("order.created", {"order_id": 1}, NOW)
    assert ledger.apply(dropped, {"status": "permanent"}, now=NOW)["action"] == "drop"
    dead = build_event("order.created", {"order_id": 2}, NOW, attempt=3)
    assert ledger.apply(dead, {"status": "retryable"}, now=NOW, max_attempts=3)["action"] == "dlq"
    snapshot = {entry["id"]: entry for entry in ledger.snapshot()}
    assert snapshot[dropped["id"]]["status"] == "dropped"
    assert snapshot[dead["id"]]["status"] == "dead_letter" and snapshot[dead["id"]]["deliveries"] == 1
    assert ledger.get("evt_missing") is None
    broken = dict(dropped, version="9.0.0")
    rejected = ledger.apply(broken, {"status": "ack"}, now=NOW)
    assert rejected["action"] == "drop" and rejected["errors"] and len(ledger.snapshot()) == 3
```

## Examples

```python
PRODUCER_SECRET = "example_secret_for_demo_only_not_a_real_key"


def example_lifecycle():
    envelope = build_event("order.created", {"order_id": 42, "total": 1999}, 1_800_000_000)
    signature = sign_event(envelope, PRODUCER_SECRET)
    assert verify_event(envelope, signature, PRODUCER_SECRET, now=1_800_000_010)["ok"] is True
    ledger = DeliveryLedger()
    retry = ledger.apply(envelope, {"status": "retryable"}, now=1_800_000_010)
    retry_envelope = dict(envelope, attempt=2)
    retry_signature = sign_event(retry_envelope, PRODUCER_SECRET, timestamp=1_800_000_040)
    assert verify_event(retry_envelope, retry_signature, PRODUCER_SECRET, now=1_800_000_045)["ok"]
    acked = ledger.apply(retry_envelope, {"status": "ack"}, now=1_800_000_045)
    duplicate = ledger.apply(retry_envelope, {"status": "ack"}, now=1_800_000_046)
    assert retry["action"] == "retry" and retry["delay_seconds"] == 30
    assert acked["action"] == "ack" and acked["process"] is True
    assert duplicate["duplicate"] is True and duplicate["process"] is False
    return envelope, retry, acked, duplicate


def example_rejections():
    envelope = build_event("order.created", {"order_id": 42}, 1_800_000_000)
    signature = sign_event(envelope, PRODUCER_SECRET)
    tamper = verify_event(dict(envelope, data={"order_id": 43}), signature, PRODUCER_SECRET, now=1_800_000_000)
    stale = verify_event(envelope, signature, PRODUCER_SECRET, now=1_800_000_400)
    exhausted = build_event("order.created", {"order_id": 42}, 1_800_000_000, attempt=5)
    dlq = assess_delivery(exhausted, {"status": "retryable"}, now=1_800_000_000)
    schedule = delivery_schedule(1, max_attempts=5, jitter=0.25, event_id=envelope["id"], now=1_800_000_000)
    assert tamper["code"] == "invalid_signature" and stale["code"] == "stale_timestamp"
    assert dlq["action"] == "dlq" and schedule["retryable"] is True
    assert 30 <= schedule["delay_seconds"] <= 38
    return tamper, stale, dlq, schedule


def main():
    envelope, retry, acked, duplicate = example_lifecycle()
    tamper, stale, dlq, schedule = example_rejections()
    header = sign_event(envelope, PRODUCER_SECRET)
    print("event", envelope["id"], "contract", envelope["contract"])
    print("signature prefix", header[:9], "length", len(header))
    print("retry", retry["action"], retry["delay_seconds"], "ack", acked["action"])
    print("duplicate", duplicate["duplicate"], "process", duplicate["process"])
    print("tamper", tamper["code"], "stale", stale["code"], "dlq", dlq["action"])
    print("jittered first delay", schedule["delay_seconds"])


main()
# event evt_76ca9d9a9ddd15d7b3d66e02 contract 2.0.0
# signature prefix v1.180000 length 78
# retry retry 30 ack ack
# duplicate True process False
# tamper invalid_signature stale stale_timestamp dlq dlq
# jittered first delay 32
```

## Conformance

- [x] `build_event` emits seven keys in stable order and derives deterministic ids.
- [x] `sign_event` signs `v1.<timestamp>.<canonical-envelope>` with HMAC-SHA256.
- [x] `verify_event` rejects tampering, wrong secrets, malformed or unsupported headers, stale or future timestamps, invalid envelopes, and unknown versions.
- [x] `verify_event` uses `hmac.compare_digest` and accepts fresh re-signatures for retried envelopes with older `created_at` values.
- [x] `delivery_schedule` grows exponentially, caps delays, reports exhaustion, and seeds optional jitter deterministically from event id and attempt.
- [x] `assess_delivery` returns `ack`, `retry`, `drop`, or `dlq`, acknowledges after retry, and suppresses duplicate event ids.
- [x] `DeliveryLedger` records deliveries, acks, drops, and dead letters purely.

## Failure Modes

| Condition | Detection | Result |
|-----------|-----------|--------|
| Missing key or non-object envelope | `_envelope_errors` | `invalid_envelope` or `drop` with `errors` |
| Unknown contract or event major | strict semver check | `build_event` raises; `verify_event` reports `invalid_envelope` |
| `created_at` beyond future tolerance | envelope clock check | `verify_event` reports `invalid_envelope` |
| Tampered payload, signature, timestamp, or secret | `hmac.compare_digest` | `verify_event` reports `invalid_signature` |
| Scheme is not `v1` or header is malformed | header parser | `unsupported_scheme` or `invalid_signature` |
| Signed timestamp stale or future | replay-window check | `stale_timestamp` or `future_timestamp` |
| Retryable receipt below attempt cap | `delivery_schedule` | decision `retry` with delay and `next_at` |
| Retryable receipt at or beyond cap | `delivery_schedule` | decision `dlq` with no delay |
| Permanent receipt | status mapping | decision `drop` with no delay |
| Event id already acknowledged | `seen` or `DeliveryLedger` | `ack`, `duplicate: true`, `process: false` |
| Invalid secret, clock, receipt, or schedule config | input validation | `ValueError` before state change |
| Untrusted envelope invalid in `assess_delivery` | `_envelope_errors` | decision `drop`, `process: false`, populated `errors` |

## Quick Reference

| Symbol | Kind | Purpose |
|--------|------|---------|
| `CONTRACT_VERSION` | constant | Published contract version `2.0.0` |
| `REPLAY_WINDOW_SECONDS` | constant | Default signed-timestamp tolerance, `300` |
| `canonical_json` | function | Deterministic JSON serialization covered by signatures |
| `WebhookEnvelope` | dataclass | Immutable envelope view with `to_dict`, `canonical`, `with_attempt` |
| `build_event` | capability | Build a deterministic seven-key event envelope |
| `sign_event` | function | Mint `v1.<timestamp>.<hex>` HMAC-SHA256 signature header |
| `verify_event` | capability | Validate envelope, signature, freshness, and event version |
| `delivery_schedule` | capability | Compute exponential backoff and remaining retry plan |
| `assess_delivery` | capability | Classify a receipt as `ack`, `retry`, `drop`, or `dlq` |
| `DeliveryLedger` | class | Deduplication store for acknowledged ids and attempts |

```python
event = build_event("order.created", {"order_id": 42}, 1_800_000_000)
header = sign_event(event, "caller_supplied_secret_at_least_16_chars")
assert verify_event(event, header, "caller_supplied_secret_at_least_16_chars", now=1_800_000_001)["ok"]
assert delivery_schedule(1)["delay_seconds"] == 30
assert assess_delivery(event, {"status": "ack"}, now=1_800_000_001)["action"] == "ack"
```

## Related Modules

- [Cursor Pagination Contract](./contract.mam) — sibling contract example using the same agreement-first style for pagination envelopes and compatibility.
- [Contract templates](../../templates/contract/) — starting point for other producer/consumer contract modules.
- [Examples index](../README.md) — catalogue of runnable example systems.
- [MAM Specification](../../plan-doc/full-mam.md) — normative layout, metadata, workflow, and testing conventions.

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Contract templates](../../templates/contract/)
- [MAM core surfaces](../../plan-doc/full-mam.md#22-mams-current-core)
- [RFC 2104 — HMAC: Keyed-Hashing for Message Authentication](https://www.rfc-editor.org/rfc/rfc2104)
- [RFC 9110 — HTTP Semantics, status code classes](https://www.rfc-editor.org/rfc/rfc9110)
