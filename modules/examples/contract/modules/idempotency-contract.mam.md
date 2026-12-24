---
# MAM Metadata
id: example-idempotency-contract
name: Idempotency Key Contract
version: 2.0.0
type: contract

author: MAM Team

description: >
  The producer and consumer agreement for idempotency keys on write APIs: key
  and scope grammar, canonical request fingerprinting, claim, completion,
  replay, retention expiry, conflict semantics, and compatibility rules.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - contract
  - api
  - idempotency

dependencies: []

capabilities:
  - validate_key
  - claim_request
  - complete_request
  - replay_request

permissions:
  filesystem:
    - read
---

# Idempotency Key Contract

## Purpose

A write API that accepts retries needs one shared answer: when a client sends
the same request twice, which side decides whether the second send is a new
operation, an in-flight duplicate, a replay, or a conflict? This contract fixes
that answer between producers that execute write requests and consumers that
retry them. It defines the key and scope grammar, the canonical request
fingerprint, the claim-complete-replay lifecycle, and the retention window after
which a key may be reused. The reference implementation is deterministic, takes
an injected clock, and performs no network or filesystem writes. A key alone
never identifies a request: the same key with a different method, path, or body
is a conflict, not a retry.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| key | string | Yes | Client key, 8 to 128 ASCII chars with `. _ : -` separators |
| scope | string | Yes | Namespaced owner such as `tenant:acme/charges`, up to 128 chars |
| method | string | Yes | HTTP method, 3 to 10 letters, canonicalized to uppercase |
| path | string | Yes | Path with optional query, 1 to 2048 chars, no fragment |
| body | object | Yes | JSON-serializable request body used for fingerprinting |
| response_status | integer | No | Completed HTTP status, 100 through 599 |
| response_body | object | No | JSON-serializable response body stored for replay |
| response_headers | object | No | Up to 64 string headers with single-line values |
| ttl_seconds | integer | No | Completed retention, 60 through 604800 seconds |
| clock | object | Yes | Zero-argument callable returning non-negative integer seconds |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `True` only when the requested outcome was reached |
| outcome | string | `claimed`, `pending`, `completed`, `duplicate`, `replay`, `conflict`, `missing`, or `invalid` |
| code | string | Stable code such as `CLAIMED`, `REQUEST_IN_PROGRESS`, `KEY_CONFLICT` |
| errors | list | Ordered validation or state errors, empty on success |
| fingerprint | string | Lowercase SHA-256 hex digest of the canonical request |
| response | object | Stored `status`, `body`, and `headers` in operation results |
| expires_at | integer | Clock second at which the record stops being honoured |
| retry_after_seconds | integer | Remainder of a live pending claim |
| remaining_ttl_seconds | integer | Remainder of a live completed retention window |
| diagnostics | object | Contract version, key, scope, and fingerprint on failures |

## Capabilities

### validate_key

Check key and scope grammar without touching a store. Returns `ok`, ordered
`errors`, and echoed string forms; non-strings are echoed as `null`.

### claim_request

Begin a write request under a key. No live record creates a pending claim with a
fixed 300-second lifetime. A matching pending duplicate reports `pending` with
`retry_after_seconds`; a different fingerprint reports `conflict`; a matching
completed record reports `completed` so the caller replays instead of executing.

### complete_request

Finish a live pending claim by storing status, normalized JSON body, headers,
and retention TTL. A missing or expired claim reports `missing`, a different
fingerprint reports `conflict`, and a completed record reports `duplicate` while
preserving the original response untouched.

### replay_request

Return a detached copy of the stored response, `replayed = true`, and remaining
retention for a live completed record with matching fingerprint. Pending claims
report `pending`, mismatches report `conflict`, and absent or expired records
report `missing`.

## Guarantees

- A key and scope pair identifies at most one live logical request; a second claim with a different fingerprint never overwrites it.
- The fingerprint is a pure function of uppercase method, path, and canonical JSON body with sorted keys and no insignificant whitespace.
- Each operation reads the injected clock once and never calls wall-clock, random, network, or filesystem APIs.
- A pending claim lives 300 seconds; a completed record lives its validated TTL; expiry is inclusive at `now >= expires_at`.
- Stored bodies are normalized through canonical JSON on completion and deep-copied on return, so caller mutation cannot alter replays.
- Duplicate completion is rejected and preserves the first status, body, headers, completion time, and expiry.
- A backward clock jump is clamped to the highest observed reading, so deadlines never move back into the future.
- Validation failures leave store contents unchanged and return a structured result with `ok`, `outcome`, `code`, and `errors`.

## Compatibility Window

- Published majors are `1` and `2`; producer and consumer must share a major because outcomes and replay payloads are wire contract.
- Within major `2`, a new outcome value or optional result key is a minor change; consumers ignore unknown keys they do not act upon.
- Key grammar, scope grammar, fingerprint algorithm, and expiry boundary are frozen for major `2`; changing any requires major `3`.
- Major `1` accepted 1-character keys with no scope and returned bare booleans; `2.0.0` rejects those shapes instead of upgrading stored records.

## Breaking Change Policy

- Removing or renaming a result key, outcome, or code requires a new major.
- Changing canonical JSON settings, hash algorithm, method canonicalization, path rules, or fingerprint separators requires a new major because stored fingerprints would stop matching.
- Changing TTL bounds, the pending lifetime, or the `now >= expires_at` boundary requires a new major because retries would replay or conflict at new moments.
- New optional inputs or result keys are minor changes; documentation clarifications are patches; deprecations survive at least one full major.

## Rules

- Keys are 8 to 128 ASCII letters, digits, and `. _ : -`; they start and end with a letter or digit and never contain consecutive separators.
- Scopes are 1 to 128 lowercase ASCII letters, digits, and `. _ : / -`; they start and end with a letter or digit and never repeat a separator.
- Methods are 3 to 10 ASCII letters and uppercase before fingerprinting; paths start with one `/`, contain no whitespace, control characters, or `#`, and may carry a query.
- Bodies must serialize as strict JSON with NaN and infinity disabled; non-string object keys, circular references, and arbitrary objects are rejected.
- Claims succeed only when no live record exists for the key and scope pair; expired records are purged before deciding.
- Completion needs a live pending claim with matching fingerprint, status 100 through 599, JSON-serializable body, string headers, and TTL 60 through 604800.
- Replay needs a live completed record with matching fingerprint; pending records never replay and conflicts never reveal stored bodies.
- This contract stores no secrets or credentials; headers are opaque strings.

## Workflow

```mermaid
flowchart TD
    A[client retries write] --> B[validate_key]
    B --> C{key and scope valid}
    C -->|no| D[INVALID_INPUT]
    C -->|yes| E[claim_request]
    E --> F{live record exists}
    F -->|no| G[pending claim 300s]
    F -->|yes| H{fingerprint matches}
    H -->|no| I[KEY_CONFLICT]
    H -->|yes| J{completed}
    J -->|no| K[REQUEST_IN_PROGRESS]
    J -->|yes| L[ALREADY_COMPLETED]
    G --> M[producer writes and completes]
    M --> N[complete_request]
    N --> O{live pending claim}
    O -->|no| P[NOT_CLAIMED]
    O -->|yes| Q[fingerprint matches]
    Q -->|no| I
    Q -->|yes| R[store response and TTL]
    R --> S[COMPLETED]
    K --> T[consumer retries]
    L --> T
    I --> T
    P --> T
    T --> U[replay_request]
    U --> V{live completed record}
    V -->|no| W[NOT_FOUND]
    V -->|yes| X[fingerprint matches]
    X -->|no| I
    X -->|yes| Y[return detached response]
```

## Python

```python
from __future__ import annotations

import copy
import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

CONTRACT_VERSION = "2.0.0"
KEY_MIN_LENGTH, KEY_MAX_LENGTH = 8, 128
SCOPE_MAX_LENGTH, MAX_PATH_LENGTH = 128, 2048
PENDING_CLAIM_TTL_SECONDS = 300
MIN_RETENTION_SECONDS, MAX_RETENTION_SECONDS = 60, 604800
DEFAULT_RETENTION_SECONDS = 86400
MAX_RESPONSE_HEADERS, MAX_HEADER_VALUE_LENGTH = 64, 1024
KEY_SEPARATORS, SCOPE_SEPARATORS = frozenset("._:-"), frozenset("._:/-")
KEY_ALLOWED = "ASCII letters, digits, and . _ : -"
SCOPE_ALLOWED = "lowercase ASCII letters, digits, and . _ : / -"
_METHOD_PATTERN = re.compile(r"^[A-Za-z]{3,10}$")
_HEADER_NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9-]{0,63}$")
STATE_PENDING, STATE_COMPLETED = "pending", "completed"


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_token(value: Any, label: str, min_len: int, max_len: int,
                    separators: frozenset, lowercase_only: bool, allowed: str) -> List[str]:
    """Validate length, charset, edge characters, and separator runs."""
    if not isinstance(value, str):
        return [f"{label} must be a string"]
    if not (min_len <= len(value) <= max_len):
        return [f"{label} must be between {min_len} and {max_len} characters"]
    errors: List[str] = []
    for char in value:
        letter = char.isascii() and char.isalpha() and (char.islower() or not lowercase_only)
        if not (letter or (char.isascii() and char.isdigit()) or char in separators):
            errors.append(f"{label} must contain only {allowed}")
            break
    if value[0] in separators or value[-1] in separators:
        errors.append(f"{label} must start and end with a letter or digit")
    if any(value[i] in separators and value[i + 1] in separators for i in range(len(value) - 1)):
        errors.append(f"{label} must not contain consecutive separators")
    return errors


def _validate_key_value(key: Any) -> List[str]:
    return _validate_token(key, "key", KEY_MIN_LENGTH, KEY_MAX_LENGTH, KEY_SEPARATORS, False, KEY_ALLOWED)


def _validate_scope_value(scope: Any) -> List[str]:
    return _validate_token(scope, "scope", 1, SCOPE_MAX_LENGTH, SCOPE_SEPARATORS, True, SCOPE_ALLOWED)


def validate_key(key: Any, scope: Any) -> Dict[str, Any]:
    """Validate an idempotency key and scope against the contract grammar."""
    errors = _validate_key_value(key) + _validate_scope_value(scope)
    return {"ok": not errors, "errors": errors, "key": key if isinstance(key, str) else None,
            "scope": scope if isinstance(scope, str) else None, "contract": CONTRACT_VERSION}


def _validate_json_keys(value: Any, active: Optional[set] = None) -> None:
    """Reject non-string object keys and circular references before encoding."""
    active = set() if active is None else active
    if isinstance(value, (dict, list, tuple)):
        if id(value) in active:
            raise ValueError("circular reference detected")
        active.add(id(value))
        if isinstance(value, dict):
            for item_key, item_value in value.items():
                if not isinstance(item_key, str):
                    raise TypeError("object keys must be strings")
                _validate_json_keys(item_value, active)
        else:
            for item in value:
                _validate_json_keys(item, active)
        active.remove(id(value))


def _canonical_json(value: Any) -> str:
    _validate_json_keys(value)
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def _normalise_json(value: Any) -> Any:
    return json.loads(_canonical_json(value))


def _validate_request_parts(method: Any, path: Any, body: Any) -> Tuple[List[str], Optional[str]]:
    """Validate method, path, and body and return the canonical fingerprint."""
    errors: List[str] = []
    canonical_method: Optional[str] = None
    if not isinstance(method, str) or not _METHOD_PATTERN.match(method):
        errors.append("method must be 3 to 10 ASCII letters")
    else:
        canonical_method = method.upper()
    if not isinstance(path, str):
        errors.append("path must be a string")
    elif not (1 <= len(path) <= MAX_PATH_LENGTH):
        errors.append(f"path must be between 1 and {MAX_PATH_LENGTH} characters")
    elif not path.startswith("/") or path.startswith("//"):
        errors.append("path must start with a single slash")
    elif any(ch.isspace() or ord(ch) < 32 or ord(ch) == 127 or ch == "#" for ch in path):
        errors.append("path must not contain whitespace, control characters, or fragments")
    canonical_body: Optional[str] = None
    try:
        canonical_body = _canonical_json(body)
    except (TypeError, ValueError) as exc:
        errors.append(f"body is not canonical JSON: {exc}")
    if errors or canonical_method is None or canonical_body is None:
        return errors, None
    material = f"{canonical_method}\n{path}\n{canonical_body}".encode("utf-8")
    return [], hashlib.sha256(material).hexdigest()


def fingerprint_request(method: Any, path: Any, body: Any) -> str:
    """Return the canonical SHA-256 fingerprint for a write request."""
    errors, fingerprint = _validate_request_parts(method, path, body)
    if errors or fingerprint is None:
        raise ValueError("; ".join(errors))
    return fingerprint


def _validate_response_headers(headers: Any) -> Tuple[List[str], Dict[str, str]]:
    if headers is None:
        return [], {}
    if not isinstance(headers, dict):
        return ["response_headers must be a mapping of string names to string values"], {}
    errors: List[str] = []
    cleaned: Dict[str, str] = {}
    if len(headers) > MAX_RESPONSE_HEADERS:
        errors.append(f"response_headers must contain at most {MAX_RESPONSE_HEADERS} entries")
    for name, value in headers.items():
        if not isinstance(name, str) or not _HEADER_NAME_PATTERN.match(name):
            errors.append(f"response_headers contains an invalid header name: {name!r}")
        elif not isinstance(value, str):
            errors.append(f"response_headers[{name!r}] must be a string")
        elif "\r" in value or "\n" in value:
            errors.append(f"response_headers[{name!r}] must not contain line breaks")
        elif len(value) > MAX_HEADER_VALUE_LENGTH:
            errors.append(f"response_headers[{name!r}] exceeds {MAX_HEADER_VALUE_LENGTH} characters")
        else:
            cleaned[name] = value
    return errors, cleaned


def _validate_ttl(ttl_seconds: Any) -> List[str]:
    if not _is_int(ttl_seconds):
        return ["ttl_seconds must be an integer"]
    if not (MIN_RETENTION_SECONDS <= ttl_seconds <= MAX_RETENTION_SECONDS):
        return [f"ttl_seconds must be between {MIN_RETENTION_SECONDS} and {MAX_RETENTION_SECONDS}"]
    return []


def _result(ok: bool, outcome: str, code: str, errors: Optional[List[str]] = None, **extra: Any) -> Dict[str, Any]:
    payload: Dict[str, Any] = {"ok": ok, "outcome": outcome, "code": code,
                               "errors": list(errors or []), "contract": CONTRACT_VERSION}
    payload.update(extra)
    return payload


@dataclass
class IdempotencyEntry:
    """One idempotency record held by an IdempotencyStore."""
    scope: str
    key: str
    fingerprint: str
    state: str
    created_at: int
    expires_at: int
    completed_at: Optional[int] = None
    response_status: Optional[int] = None
    response_body: Any = None
    response_headers: Dict[str, str] = field(default_factory=dict)
    ttl_seconds: Optional[int] = None


class IdempotencyStore:
    """In-memory idempotency registry driven by an injected integer clock."""

    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock):
            raise TypeError("clock must be a zero-argument callable")
        self._clock = clock
        self._entries: Dict[Tuple[str, str], IdempotencyEntry] = {}
        self._last_now = 0

    def now(self) -> int:
        """Read the clock once and clamp backwards jumps to the last reading."""
        raw = self._clock()
        if not _is_int(raw) or raw < 0:
            raise ValueError("clock must return a non-negative integer")
        if raw < self._last_now:
            return self._last_now
        self._last_now = raw
        return raw

    def size(self) -> int:
        """Return the number of tracked records, including expired entries."""
        return len(self._entries)

    def _purge(self, now: int) -> int:
        expired = [pair for pair, entry in self._entries.items() if now >= entry.expires_at]
        for pair in expired:
            del self._entries[pair]
        return len(expired)

    def _active(self, key: str, scope: str, now: int) -> Optional[IdempotencyEntry]:
        self._purge(now)
        return self._entries.get((scope, key))

    @staticmethod
    def _diagnostics(key: Any, scope: Any, fingerprint: Optional[str]) -> Dict[str, Any]:
        return {"contract": CONTRACT_VERSION, "scope": scope if isinstance(scope, str) else None,
                "key": key if isinstance(key, str) else None, "fingerprint": fingerprint}

    @staticmethod
    def _response(entry: IdempotencyEntry) -> Dict[str, Any]:
        return {"status": entry.response_status, "body": copy.deepcopy(entry.response_body),
                "headers": dict(entry.response_headers)}

    @staticmethod
    def _conflict(diagnostics: Dict[str, Any], fingerprint: str, entry: IdempotencyEntry, message: str) -> Dict[str, Any]:
        return _result(False, "conflict", "KEY_CONFLICT", [message], diagnostics=diagnostics,
                       fingerprint=fingerprint, state=entry.state, created_at=entry.created_at,
                       expires_at=entry.expires_at)

    @staticmethod
    def _pending(entry: IdempotencyEntry, now: int, diagnostics: Dict[str, Any], fingerprint: str, message: str) -> Dict[str, Any]:
        return _result(False, "pending", "REQUEST_IN_PROGRESS", [message], diagnostics=diagnostics,
                       fingerprint=fingerprint, state=entry.state, created_at=entry.created_at,
                       expires_at=entry.expires_at, retry_after_seconds=entry.expires_at - now)

    def _prepare(self, key: Any, scope: Any, method: Any, path: Any, body: Any) -> Tuple[List[str], Optional[str], Dict[str, Any]]:
        errors = _validate_key_value(key) + _validate_scope_value(scope)
        request_errors, fingerprint = _validate_request_parts(method, path, body)
        errors.extend(request_errors)
        return errors, fingerprint, self._diagnostics(key, scope, fingerprint)

    def claim_request(self, key: Any, scope: Any, method: Any, path: Any, body: Any) -> Dict[str, Any]:
        """Claim a key for a request, reporting new, pending, completed, or conflict."""
        errors, fingerprint, diagnostics = self._prepare(key, scope, method, path, body)
        if errors or fingerprint is None:
            return _result(False, "invalid", "INVALID_INPUT", errors, diagnostics=diagnostics)
        assert isinstance(key, str) and isinstance(scope, str)
        now = self.now()
        entry = self._active(key, scope, now)
        if entry is None:
            entry = IdempotencyEntry(scope=scope, key=key, fingerprint=fingerprint, state=STATE_PENDING,
                                     created_at=now, expires_at=now + PENDING_CLAIM_TTL_SECONDS)
            self._entries[(scope, key)] = entry
            return _result(True, "claimed", "CLAIMED", diagnostics=diagnostics, fingerprint=fingerprint,
                           state=STATE_PENDING, created_at=entry.created_at, expires_at=entry.expires_at)
        if entry.fingerprint != fingerprint:
            return self._conflict(diagnostics, fingerprint, entry, "idempotency key is bound to a different request fingerprint")
        if entry.state == STATE_PENDING:
            return self._pending(entry, now, diagnostics, fingerprint, "an in-flight request already holds this idempotency key")
        return _result(False, "completed", "ALREADY_COMPLETED",
                       ["request already completed; use replay_request to read the stored response"],
                       diagnostics=diagnostics, fingerprint=fingerprint, state=entry.state,
                       created_at=entry.created_at, completed_at=entry.completed_at, expires_at=entry.expires_at)

    def complete_request(self, key: Any, scope: Any, method: Any, path: Any, body: Any,
                         response_status: Any, response_body: Any, response_headers: Any = None,
                         ttl_seconds: Any = DEFAULT_RETENTION_SECONDS) -> Dict[str, Any]:
        """Store the response for a pending claim and start its retention window."""
        errors, fingerprint, diagnostics = self._prepare(key, scope, method, path, body)
        if not _is_int(response_status) or not (100 <= response_status <= 599):
            errors.append("response_status must be an integer between 100 and 599")
        normalised_body: Any = None
        try:
            normalised_body = _normalise_json(response_body)
        except (TypeError, ValueError) as exc:
            errors.append(f"response_body is not canonical JSON: {exc}")
        header_errors, cleaned_headers = _validate_response_headers(response_headers)
        errors.extend(header_errors)
        errors.extend(_validate_ttl(ttl_seconds))
        if errors or fingerprint is None:
            return _result(False, "invalid", "INVALID_INPUT", errors, diagnostics=diagnostics)
        assert isinstance(key, str) and isinstance(scope, str)
        now = self.now()
        entry = self._active(key, scope, now)
        if entry is None:
            return _result(False, "missing", "NOT_CLAIMED", ["no active claim exists for this idempotency key"],
                           diagnostics=diagnostics, fingerprint=fingerprint)
        if entry.fingerprint != fingerprint:
            return self._conflict(diagnostics, fingerprint, entry, "completion fingerprint does not match the active claim")
        if entry.state == STATE_COMPLETED:
            return _result(False, "duplicate", "ALREADY_COMPLETED",
                           ["request already completed; stored response was not replaced"],
                           diagnostics=diagnostics, fingerprint=fingerprint, state=entry.state,
                           completed_at=entry.completed_at, expires_at=entry.expires_at,
                           response=self._response(entry))
        entry.state = STATE_COMPLETED
        entry.completed_at = now
        entry.ttl_seconds = ttl_seconds
        entry.expires_at = now + ttl_seconds
        entry.response_status = response_status
        entry.response_body = normalised_body
        entry.response_headers = cleaned_headers
        return _result(True, "completed", "COMPLETED", diagnostics=diagnostics, fingerprint=fingerprint,
                       state=STATE_COMPLETED, completed_at=entry.completed_at, expires_at=entry.expires_at,
                       ttl_seconds=entry.ttl_seconds, response=self._response(entry))

    def replay_request(self, key: Any, scope: Any, method: Any, path: Any, body: Any) -> Dict[str, Any]:
        """Return the stored response for a live completed key and matching request."""
        errors, fingerprint, diagnostics = self._prepare(key, scope, method, path, body)
        if errors or fingerprint is None:
            return _result(False, "invalid", "INVALID_INPUT", errors, diagnostics=diagnostics)
        assert isinstance(key, str) and isinstance(scope, str)
        now = self.now()
        entry = self._active(key, scope, now)
        if entry is None:
            return _result(False, "missing", "NOT_FOUND", ["no active idempotency record exists for this key"],
                           diagnostics=diagnostics, fingerprint=fingerprint)
        if entry.fingerprint != fingerprint:
            return self._conflict(diagnostics, fingerprint, entry, "replay fingerprint does not match the stored request fingerprint")
        if entry.state == STATE_PENDING:
            return self._pending(entry, now, diagnostics, fingerprint, "the original request is still in flight")
        return _result(True, "replay", "REPLAYED", diagnostics=diagnostics, fingerprint=fingerprint,
                       state=entry.state, replayed=True, created_at=entry.created_at,
                       completed_at=entry.completed_at, expires_at=entry.expires_at,
                       remaining_ttl_seconds=entry.expires_at - now, response=self._response(entry))


def _require_store(store: Any) -> IdempotencyStore:
    if not isinstance(store, IdempotencyStore):
        raise TypeError("store must be an IdempotencyStore")
    return store


def claim_request(store: IdempotencyStore, key: Any, scope: Any, method: Any, path: Any, body: Any) -> Dict[str, Any]:
    """Claim a key on a store; delegates to IdempotencyStore.claim_request."""
    return _require_store(store).claim_request(key, scope, method, path, body)


def complete_request(store: IdempotencyStore, key: Any, scope: Any, method: Any, path: Any, body: Any,
                     response_status: Any, response_body: Any, response_headers: Any = None,
                     ttl_seconds: Any = DEFAULT_RETENTION_SECONDS) -> Dict[str, Any]:
    """Complete a claim on a store; delegates to IdempotencyStore.complete_request."""
    return _require_store(store).complete_request(key, scope, method, path, body,
                                                  response_status, response_body, response_headers, ttl_seconds)


def replay_request(store: IdempotencyStore, key: Any, scope: Any, method: Any, path: Any, body: Any) -> Dict[str, Any]:
    """Replay a completed request from a store; delegates to IdempotencyStore.replay_request."""
    return _require_store(store).replay_request(key, scope, method, path, body)
```

## Tests

### Input

```yaml
key: charge-2026-0001
scope: tenant:acme/charges
method: POST
path: /v2/charges
body: {amount: 4200, currency: USD, customer: cus_17}
response_status: 201
response_body: {id: ch_9001, amount: 4200, status: captured}
ttl_seconds: 3600
```

### Expected

```yaml
claimed: true
completed: true
replayed: true
response_status: 201
remaining_ttl_seconds: 3600
```

```python
def test_validate_key_and_fingerprint():
    good = validate_key("charge-2026-0001", "tenant:acme/charges")
    assert good["ok"] is True and good["errors"] == []
    assert validate_key("A1.b2_c3:d4", "payments.v1")["ok"] is True
    for bad_key in ("short", "a" * 129, "has space 1", "-leading1", "trailing-",
                    "double--sep", "unicode\u00e9key", 123, None):
        assert validate_key(bad_key, "tenant:acme")["ok"] is False, bad_key
    for bad_scope in ("", "Tenant", "tenant..acme", "/leading", "trailing/", "bad scope", 7):
        assert validate_key("charge-2026-0001", bad_scope)["ok"] is False, bad_scope
    report = validate_key("short", "BAD")
    assert len(report["errors"]) == 2 and report["errors"][1] == "scope must contain only " + SCOPE_ALLOWED
    body_a = {"currency": "USD", "amount": 4200, "nested": {"b": 2, "a": 1}}
    body_b = {"nested": {"a": 1, "b": 2}, "amount": 4200, "currency": "USD"}
    first = fingerprint_request("post", "/v2/charges", body_a)
    assert first == fingerprint_request("POST", "/v2/charges", body_b) and len(first) == 64
    assert first != fingerprint_request("PUT", "/v2/charges", body_a)
    assert first != fingerprint_request("POST", "/v2/charges", {"amount": 4201})
    assert first != fingerprint_request("POST", "/v2/charges?dry_run=true", body_a)
    circular: list = []
    circular.append(circular)
    for args in (("P0ST", "/v2/charges", {}), ("POST", "v2/charges", {}),
                 ("POST", "//v2/charges", {}), ("POST", "/v2/charges#frag", {}),
                 ("POST", "/v2/charges", {"amount": float("nan")}),
                 ("POST", "/v2/charges", {1: "non-string-key"}), ("POST", "/v2/charges", circular)):
        try:
            fingerprint_request(*args)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {args}")


def test_claim_lifecycle_scope_and_replay():
    clock = [1000]
    store = IdempotencyStore(lambda: clock[0])
    key, scope, body = "charge-2026-0001", "tenant:acme", {"amount": 4200}
    first = claim_request(store, key, scope, "POST", "/charges", body)
    assert first["ok"] is True and first["outcome"] == "claimed" and first["expires_at"] == 1300
    assert first["diagnostics"]["fingerprint"] == first["fingerprint"]
    dup = claim_request(store, key, scope, "post", "/charges", body)
    assert dup["code"] == "REQUEST_IN_PROGRESS" and dup["retry_after_seconds"] == 300
    conflict = claim_request(store, key, scope, "POST", "/charges", {"amount": 9999})
    assert conflict["outcome"] == "conflict" and conflict["code"] == "KEY_CONFLICT"
    assert replay_request(store, key, scope, "POST", "/charges", body)["outcome"] == "pending"
    assert replay_request(store, "charge-2026-0003", scope, "POST", "/charges", body)["code"] == "NOT_FOUND"
    assert claim_request(store, key, "tenant:other", "POST", "/charges", body)["ok"] is True
    done = complete_request(store, key, scope, "POST", "/charges", body, 201,
                            {"id": "ch_9001", "items": [1, 2]}, {"Content-Type": "application/json"}, 3600)
    assert done["ok"] is True and done["outcome"] == "completed" and done["expires_at"] == 4600
    again = claim_request(store, key, scope, "POST", "/charges", body)
    assert again["outcome"] == "completed" and again["code"] == "ALREADY_COMPLETED"
    clock[0] = 1060
    replay = replay_request(store, key, scope, "POST", "/charges", body)
    assert replay["ok"] is True and replay["replayed"] is True and replay["remaining_ttl_seconds"] == 3540
    assert replay["response"]["status"] == 201
    replay["response"]["body"]["items"].append(99)
    replay["response"]["headers"]["Content-Type"] = "text/plain"
    fresh = replay_request(store, key, scope, "POST", "/charges", body)
    assert fresh["response"]["body"]["items"] == [1, 2]
    assert fresh["response"]["headers"]["Content-Type"] == "application/json"
    wrong = replay_request(store, key, scope, "POST", "/charges", {"amount": 1})
    assert wrong["outcome"] == "conflict" and "response" not in wrong


def test_completion_validation_duplicate_and_missing():
    clock = [0]
    store = IdempotencyStore(lambda: clock[0])
    key, scope, body = "charge-2026-0004", "tenant:acme", {"amount": 5}
    missing = complete_request(store, key, scope, "POST", "/charges", body, 200, {})
    assert missing["outcome"] == "missing" and missing["code"] == "NOT_CLAIMED"
    claim_request(store, key, scope, "POST", "/charges", body)
    for status, response_body, headers, ttl in (
        (99, {}, None, 60), (200, {"bad": float("inf")}, None, 60),
        (200, {}, {"Bad Header": "x"}, 60), (200, {}, {"X-Test": "line\nbreak"}, 60),
        (200, {}, None, 59), (200, {}, None, 604801), (200, {}, None, True),
    ):
        result = complete_request(store, key, scope, "POST", "/charges", body, status, response_body, headers, ttl)
        assert result["outcome"] == "invalid" and result["code"] == "INVALID_INPUT"
    assert store._entries[(scope, key)].state == "pending"
    done = complete_request(store, key, scope, "POST", "/charges", body, 200, {"id": "ch_4"}, None, 600)
    assert done["expires_at"] == 600
    clock[0] = 100
    duplicate = complete_request(store, key, scope, "POST", "/charges", body, 500, {"id": "overwrite"}, None, 60)
    assert duplicate["outcome"] == "duplicate" and duplicate["expires_at"] == 600
    assert duplicate["response"] == {"status": 200, "body": {"id": "ch_4"}, "headers": {}}


def test_expiry_boundaries_and_clock_jumps():
    clock = [100]
    store = IdempotencyStore(lambda: clock[0])
    key, scope, body = "charge-2026-0005", "tenant:acme", {"amount": 1}
    claim_request(store, key, scope, "PUT", "/charges/1", body)
    clock[0] = 399
    assert claim_request(store, key, scope, "PUT", "/charges/1", body)["outcome"] == "pending"
    clock[0] = 400
    assert claim_request(store, key, scope, "PUT", "/charges/1", body)["outcome"] == "claimed"
    complete_request(store, key, scope, "PUT", "/charges/1", body, 200, {"done": True}, None, 60)
    clock[0] = 459
    assert replay_request(store, key, scope, "PUT", "/charges/1", body)["remaining_ttl_seconds"] == 1
    clock[0] = 460
    assert replay_request(store, key, scope, "PUT", "/charges/1", body)["outcome"] == "missing"
    assert store.size() == 0
    jump_clock = [500]
    jumping = IdempotencyStore(lambda: jump_clock[0])
    assert jumping.now() == 500
    claim_request(jumping, key, scope, "PUT", "/charges/1", body)
    jump_clock[0] = 200
    assert jumping.now() == 500
    done = complete_request(jumping, key, scope, "PUT", "/charges/1", body, 200, {"ok": True}, None, 120)
    assert done["expires_at"] == 620
    jump_clock[0] = 600
    assert replay_request(jumping, key, scope, "PUT", "/charges/1", body)["remaining_ttl_seconds"] == 20
    jump_clock[0] = 620
    assert replay_request(jumping, key, scope, "PUT", "/charges/1", body)["outcome"] == "missing"
    jump_clock[0] = 400
    assert jumping.now() == 620


def test_invalid_inputs_and_clock_validation():
    store = IdempotencyStore(lambda: 0)
    for result in (
        claim_request(store, "bad", "tenant:acme", "POST", "/charges", {}),
        replay_request(store, "charge-2026-0007", "tenant:acme", "GET", "charges", {}),
        complete_request(store, "charge-2026-0007", "tenant:acme", "POST", "/charges", {"x": 1}, 99, {}),
    ):
        assert result["ok"] is False and result["outcome"] == "invalid"
        assert result["code"] == "INVALID_INPUT" and result["errors"]
        assert result["diagnostics"]["contract"] == "2.0.0"
    assert store.size() == 0
    for bad_clock in (lambda: -1, lambda: True, lambda: 1.5, lambda: "10"):
        try:
            IdempotencyStore(bad_clock).now()
        except ValueError:
            continue
        raise AssertionError("invalid clock readings must be rejected")
    try:
        IdempotencyStore(None)
    except TypeError:
        return
    raise AssertionError("clock must be callable")
```

## Examples

### Example 1: Claim, Complete, and Replay a Charge

```python
CLOCK = [1_700_000_000]
store = IdempotencyStore(lambda: CLOCK[0])
KEY, SCOPE = "charge-2026-0001", "tenant:acme/charges"
BODY = {"amount": 4200, "currency": "USD", "customer": "cus_17"}
assert validate_key(KEY, SCOPE)["ok"] is True
claim = claim_request(store, KEY, SCOPE, "POST", "/v2/charges", BODY)
assert claim["outcome"] == "claimed"
print("claim", claim["code"], "expires at", claim["expires_at"])
dup = claim_request(store, KEY, SCOPE, "POST", "/v2/charges", BODY)
assert dup["code"] == "REQUEST_IN_PROGRESS"
print("duplicate", dup["code"], "retry in", dup["retry_after_seconds"])
completed = complete_request(
    store, KEY, SCOPE, "POST", "/v2/charges", BODY, response_status=201,
    response_body={"id": "ch_9001", "amount": 4200, "status": "captured"},
    response_headers={"X-Idempotency-Status": "completed"}, ttl_seconds=3600,
)
assert completed["outcome"] == "completed"
print("complete", completed["code"], "status", completed["response"]["status"])
CLOCK[0] += 90
replay = replay_request(store, KEY, SCOPE, "POST", "/v2/charges", BODY)
assert replay["ok"] is True and replay["replayed"] is True
print("replay", replay["response"]["body"]["status"], "ttl left", replay["remaining_ttl_seconds"])
# claim CLAIMED expires at 1700000300
# duplicate REQUEST_IN_PROGRESS retry in 300
# complete COMPLETED status 201
# replay captured ttl left 3510
```

### Example 2: Conflict, Expiry, and Fresh Claim

```python
conflict = replay_request(store, KEY, SCOPE, "POST", "/v2/charges", {"amount": 4300})
assert conflict["outcome"] == "conflict" and conflict["code"] == "KEY_CONFLICT"
print("conflict", conflict["code"])
CLOCK[0] += 3510
expired = replay_request(store, KEY, SCOPE, "POST", "/v2/charges", BODY)
assert expired["outcome"] == "missing" and store.size() == 0
print("expired", expired["code"], "records left", store.size())
CLOCK[0] += 1
reused = claim_request(store, KEY, SCOPE, "POST", "/v2/charges", {"amount": 4300})
assert reused["ok"] is True and reused["outcome"] == "claimed"
print("reused", reused["code"], "new expiry", reused["expires_at"])
errors = validate_key("short", "Tenant Bad")["errors"]
assert errors == ["key must be between 8 and 128 characters", "scope must contain only " + SCOPE_ALLOWED]
# conflict KEY_CONFLICT
# expired NOT_FOUND records left 0
# reused CLAIMED new expiry 1700003901
```

## Conformance

A producer conforms when it calls `claim_request` before side effects, maps
`REQUEST_IN_PROGRESS` to a retryable response exposing `retry_after_seconds`,
calls `complete_request` once on terminal completion, and serves retries through
`replay_request`. A consumer conforms when it mints keys that pass
`validate_key`, reuses the exact key, scope, method, path, and JSON body on
retries, and treats `KEY_CONFLICT`, `ALREADY_COMPLETED`, and `INVALID_INPUT` as
non-retryable client errors. The conformance suite is the `Tests` section plus
the executable `Examples` section, run in order against the reference code.

## Failure Modes

| Failure | Outcome | Code | Producer action | Consumer action |
|---------|---------|------|-----------------|-----------------|
| Malformed key or scope | `invalid` | `INVALID_INPUT` | Reject before locking | Fix request, do not retry unchanged |
| Non-canonical method, path, or body | `invalid` | `INVALID_INPUT` | Reject before claiming | Send valid request JSON |
| Duplicate while claim pending | `pending` | `REQUEST_IN_PROGRESS` | Do not execute twice | Retry after `retry_after_seconds` |
| Same key, different fingerprint | `conflict` | `KEY_CONFLICT` | Keep stored record intact | Mint new key or fix payload |
| Claim after completion | `completed` | `ALREADY_COMPLETED` | Point caller to replay | Call `replay_request` |
| Complete missing or expired claim | `missing` | `NOT_CLAIMED` | Discard stale result | Re-claim with fresh key |
| Duplicate completion | `duplicate` | `ALREADY_COMPLETED` | Keep first response | Read stored response |
| Replay missing or expired | `missing` | `NOT_FOUND` | No body available | Execute as new request |
| Invalid status, header, body, TTL | `invalid` | `INVALID_INPUT` | Claim stays pending | Fix inputs or let claim expire |
| Backward clock jump | none | none | Clamp to last reading | Deadlines stay unchanged |

## Quick Reference

```python
body = {"amount": 4200, "currency": "USD"}
validate_key("charge-2026-0001", "tenant:acme/charges")
fingerprint_request("POST", "/v2/charges", body)
store = IdempotencyStore(lambda: 1_700_000_000)
claim_request(store, "charge-2026-0001", "tenant:acme/charges", "POST", "/v2/charges", body)
complete_request(
    store, "charge-2026-0001", "tenant:acme/charges", "POST", "/v2/charges", body,
    response_status=201, response_body={"id": "ch_1"}, ttl_seconds=3600,
)
replay_request(store, "charge-2026-0001", "tenant:acme/charges", "POST", "/v2/charges", body)
```

Key bounds: 8 to 128 chars. Scope bounds: 1 to 128 chars. Pending claim TTL:
300 seconds. Completed retention TTL: 60 to 604800 seconds, default 86400.

## Related Modules

- [Cursor Pagination Contract](./contract.mam) — sibling example contract for
  page envelopes, opaque cursors, and compatibility reporting.
- [Contract system composition](../system.mam) — root module for this example
  folder and its project manifest.
- [TTL Cache Component](../../component/modules/cache.mam) — shares the same
  injected-clock discipline for deterministic state transitions.

## References

- [MAM Specification](../../plan-doc/full-mam.md)
- [Contract templates](../../templates/contract/)
- [MAM core surfaces](../../plan-doc/full-mam.md#22-mams-current-core)
- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
- [IETF draft: Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
