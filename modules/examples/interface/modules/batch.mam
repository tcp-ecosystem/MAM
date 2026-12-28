---
# MAM Metadata
id: example-batch-interface
name: Batch Operations Interface
version: 2.0.0
type: interface

author: MAM Team

description: >
  A versioned asynchronous batch contract with a request envelope, strict
  validation, an injected-clock state machine, item aggregation, partial
  failure reporting and reasoned cancellation. Callers submit work once, poll
  deterministic status envelopes and cancel before completion.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interface
  - batch
  - async

dependencies: []

capabilities:
  - submit_batch
  - batch_status
  - cancel_batch
  - describe_batch

permissions:
  filesystem:
    - read
---

# Batch Operations Interface

## Purpose

A caller submits a request envelope with a batch id, ordered items, a
concurrency ceiling and optional metadata; the service returns a versioned
envelope with lifecycle state and a fixed status description. A batch starts
`queued`, moves to `running` when a worker claims it, and ends `succeeded`,
`partial`, `failed` or `cancelled`. Results aggregate in submission order,
unreported items become failures at finalization, timestamps come from an
injected integer clock, and validation failures never mutate a batch.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| id | string | Yes | Batch id, 4 to 64 ASCII chars, starts and ends alphanumeric |
| items | list | Yes | 1 to 500 mappings with unique `id` and optional JSON `payload` |
| max_concurrency | integer | No | Worker concurrency ceiling, 1 to 32, defaults to 4 |
| metadata | object | No | Up to 16 JSON keys with at most 4096 canonical bytes |
| version | string | No | Requested contract version, defaults to `1.0` |
| reason | string | Yes | Cancellation reason for `cancel_batch`, 1 to 200 trimmed chars |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `True` only when the requested operation reached its goal |
| code | string | Stable code such as `BATCH_ACCEPTED` or `BATCH_NOT_FOUND` |
| contract | string | Contract version that produced the envelope |
| requested_version | string | Negotiated version used to serve the call |
| errors | list | Ordered validation or state messages, empty on success |
| batch | object | Deterministic snapshot, absent on validation or lookup failures |
| batch.state | string | `queued`, `running`, `partial`, `succeeded`, `failed` or `cancelled` |
| batch.status_description | string | Fixed sentence describing the current state |
| batch.results | list | Per-item entries with `item_id`, `status`, `output`, `error` |
| batch.cancellation | object | `reason` and clock second, or null when not cancelled |

## Capabilities

### submit_batch

Validate the envelope and enqueue the batch as `queued`. Malformed ids, item
lists, payloads, metadata, concurrency or versions return structured errors;
an existing batch id is rejected untouched.

### batch_status

Return the deterministic snapshot with state, fixed status description,
timestamps, item counts, ordered results and cancellation details. Reading
never changes the batch.

### cancel_batch

Cancel a `queued` or `running` batch with a required trimmed reason. Recorded
results stay visible, `cancellation` records reason and clock second, and
terminal batches reject cancellation and worker transitions.

### describe_batch

Return contract metadata: interface name, versions, states, transitions,
status descriptions, defaults, limits, field lists and compatibility promise.

## Rules

- Envelopes allow only `id`, `items`, `max_concurrency`, `metadata` and
  `version`; unknown fields are errors.
- Ids use ASCII letters, digits or `. _ : -`, start and end alphanumeric and
  never repeat a separator: batch ids are 4 to 64 chars and item ids 1 to 64
  chars, unique within a batch.
- Payloads and metadata must be strict JSON: string keys only, no circular
  references, no `NaN` or infinity. `max_concurrency` is an integer from 1 to
  32 and booleans are not integers.
- `metadata` has at most 16 keys matching `[A-Za-z][A-Za-z0-9_.-]{0,63}` and at
  most 4096 UTF-8 bytes of canonical JSON.
- A batch id identifies one batch forever; re-submitting it returns
  `BATCH_EXISTS` without overwriting the original record.
- Transitions are `queued -> running`, `queued -> cancelled` and
  `running -> partial | succeeded | failed | cancelled`; terminal states stay
  terminal. Worker calls (`start_batch`, `record_item_result`,
  `finalize_batch`) require the state they name.
- Finalization marks unreported items failed with `ITEM_NOT_RECORDED`; the
  result is `succeeded` when all items succeeded, `failed` when none did and
  `partial` otherwise.
- The injected clock returns a non-negative integer, clamped to the highest
  reading so backward jumps never move timestamps. Responses are detached
  copies; mutating one never changes stored state.

## Workflow

```mermaid
flowchart TD
    A[submit_batch] --> B{valid envelope and unique id}
    B -->|no| X[INVALID_REQUEST, UNSUPPORTED_VERSION or BATCH_EXISTS]
    B -->|yes| C[enqueue queued and return BATCH_ACCEPTED]
    C --> D[batch_status]
    C --> E[worker start_batch to running]
    C --> F[cancel_batch queued]
    E --> G[record_item_result per item]
    G --> H[finalize_batch]
    H --> I{success count}
    I -->|all| J[state succeeded]
    I -->|none| K[state failed]
    I -->|some| L[state partial]
    E --> M[cancel_batch running]
    F --> N[state cancelled with reason]
    M --> N
    J --> O[batch_status returns snapshot]
    K --> O
    L --> O
    N --> O
```

## Python

```python
from __future__ import annotations
import copy
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple
CONTRACT_VERSION = "1.0"
SUPPORTED_VERSIONS = ("1.0",)
STATE_QUEUED, STATE_RUNNING, STATE_PARTIAL = "queued", "running", "partial"
STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED = "succeeded", "failed", "cancelled"
ALL_STATES = (STATE_QUEUED, STATE_RUNNING, STATE_PARTIAL, STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED)
TERMINAL_STATES = frozenset({STATE_PARTIAL, STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED})
TRANSITIONS = {STATE_QUEUED: [STATE_RUNNING, STATE_CANCELLED],
               STATE_RUNNING: [STATE_PARTIAL, STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED],
               STATE_PARTIAL: [], STATE_SUCCEEDED: [], STATE_FAILED: [], STATE_CANCELLED: []}
STATUS_DESCRIPTIONS = {"queued": "Batch accepted and waiting for a worker.",
                       "running": "Batch is executing items.",
                       "partial": "Batch finished with both succeeded and failed items.",
                       "succeeded": "All batch items completed successfully.",
                       "failed": "Batch finished without any successful items.",
                       "cancelled": "Batch was cancelled before completion."}
MAX_ITEMS, MIN_CONCURRENCY, MAX_CONCURRENCY, DEFAULT_CONCURRENCY = 500, 1, 32, 4
MAX_METADATA_KEYS, MAX_METADATA_BYTES, MAX_REASON_LENGTH = 16, 4096, 200
REQUEST_FIELDS = frozenset({"id", "items", "max_concurrency", "metadata", "version"})
ITEM_FIELDS, SEPARATORS = frozenset({"id", "payload"}), frozenset("._:-")
_META_KEY = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)
def _check_json(value: Any, active: Optional[set] = None) -> None:
    """Reject non-JSON values, non-string keys and circular references."""
    active = set() if active is None else active
    if isinstance(value, (dict, list, tuple)):
        if id(value) in active: raise ValueError("circular reference detected")
        active.add(id(value))
        for key, item in (value.items() if isinstance(value, dict) else enumerate(value)):
            if isinstance(value, dict) and not isinstance(key, str): raise TypeError("object keys must be strings")
            _check_json(item, active)
        active.remove(id(value))
    elif not isinstance(value, (str, int, float, bool, type(None))):
        raise TypeError("value is not JSON-serializable")
def _canonical_json(value: Any) -> str:
    _check_json(value)
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
def _normalise_json(value: Any) -> Any:
    return json.loads(_canonical_json(value))
def _validate_token(value: Any, label: str, min_len: int, max_len: int) -> List[str]:
    """Validate an identifier with dot, underscore, colon and dash separators."""
    if not isinstance(value, str): return [f"{label} must be a string"]
    if not min_len <= len(value) <= max_len: return [f"{label} must be between {min_len} and {max_len} characters"]
    errors = []
    if any(not ((c.isascii() and c.isalnum()) or c in SEPARATORS) for c in value):
        errors.append(f"{label} allows only ASCII letters, digits, and . _ : -")
    if value[0] in SEPARATORS or value[-1] in SEPARATORS: errors.append(f"{label} must start and end with a letter or digit")
    if any(a in SEPARATORS and b in SEPARATORS for a, b in zip(value, value[1:])):
        errors.append(f"{label} must not contain consecutive separators")
    return errors
def _negotiate_version(requested: Any) -> Tuple[Optional[str], List[str]]:
    if not isinstance(requested, str) or not requested.strip(): return None, ["version must be a non-empty string"]
    try: major = int(requested.strip().split(".")[0])
    except ValueError: return None, [f"malformed version {requested!r}"]
    served = next((v for v in SUPPORTED_VERSIONS if int(v.split(".")[0]) == major), None)
    return (served, []) if served else (None, [f"unsupported major version {major}"])
def _validate_metadata(metadata: Any) -> Tuple[List[str], Dict[str, Any]]:
    if metadata is None: return [], {}
    if not isinstance(metadata, dict): return ["metadata must be a mapping"], {}
    errors, cleaned = [], {}
    if len(metadata) > MAX_METADATA_KEYS: errors.append(f"metadata allows at most {MAX_METADATA_KEYS} keys")
    for key, value in metadata.items():
        if not isinstance(key, str) or not _META_KEY.match(key):
            errors.append(f"metadata contains an invalid key: {key!r}"); continue
        try: cleaned[key] = _normalise_json(value)
        except (TypeError, ValueError) as exc: errors.append(f"metadata[{key!r}] is not strict JSON: {exc}")
    if not errors and len(_canonical_json(cleaned).encode("utf-8")) > MAX_METADATA_BYTES:
        errors.append(f"metadata canonical JSON allows at most {MAX_METADATA_BYTES} bytes")
    return errors, cleaned
@dataclass
class BatchRecord:
    """One batch: request material, timestamps and lifecycle state."""
    id: str
    items: List[Dict[str, Any]]
    max_concurrency: int
    metadata: Dict[str, Any]
    fingerprint: str = ""
    version: str = CONTRACT_VERSION
    created_at: int = 0
    updated_at: int = 0
    state: str = STATE_QUEUED
    started_at: Optional[int] = None
    finished_at: Optional[int] = None
    cancelled_at: Optional[int] = None
    cancellation_reason: Optional[str] = None
def _envelope(ok: bool, code: str, version: Optional[str], errors: Optional[List[str]] = None,
              batch: Optional[Dict[str, Any]] = None, **extra: Any) -> Dict[str, Any]:
    """Build the response envelope shared by every capability."""
    payload = {"ok": ok, "code": code, "contract": CONTRACT_VERSION,
               "requested_version": version, "errors": list(errors or [])}
    if batch is not None: payload["batch"] = batch
    payload.update(extra)
    return payload
def _fail(code: str, message: str, version: Optional[str] = CONTRACT_VERSION,
          batch: Optional[Dict[str, Any]] = None, **extra: Any) -> Dict[str, Any]:
    return _envelope(False, code, version, [message], batch, **extra)
class BatchRegistry:
    """In-memory batch store driven by an injected non-negative integer clock."""
    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be a zero-argument callable")
        self._clock, self._last_now, self._batches = clock, 0, {}
    def now(self) -> int:
        raw = self._clock()
        if not _is_int(raw) or raw < 0: raise ValueError("clock must return a non-negative integer")
        self._last_now = max(self._last_now, raw)
        return self._last_now
    def size(self) -> int:
        return len(self._batches)
    def get(self, batch_id: str) -> Optional[BatchRecord]:
        return self._batches.get(batch_id)
    @staticmethod
    def snapshot(record: BatchRecord) -> Dict[str, Any]:
        """Return a detached, deterministic view of one batch."""
        counts = {"pending": 0, "succeeded": 0, "failed": 0}
        results = []
        for item in record.items:
            counts[item["status"]] += 1
            results.append({"item_id": item["id"], "offset": item["offset"], "status": item["status"],
                            "output": copy.deepcopy(item["output"]), "error": copy.deepcopy(item["error"])})
        cancellation = ({"reason": record.cancellation_reason, "at": record.cancelled_at}
                        if record.cancelled_at is not None else None)
        return {"id": record.id, "state": record.state, "status_description": STATUS_DESCRIPTIONS[record.state],
                "version": record.version, "fingerprint": record.fingerprint, "max_concurrency": record.max_concurrency,
                "metadata": copy.deepcopy(record.metadata), "created_at": record.created_at,
                "updated_at": record.updated_at, "started_at": record.started_at, "finished_at": record.finished_at,
                "cancelled_at": record.cancelled_at, "cancellation_reason": record.cancellation_reason,
                "items_total": len(record.items), "items_recorded": counts["succeeded"] + counts["failed"],
                "items_succeeded": counts["succeeded"], "items_failed": counts["failed"],
                "counts": counts, "results": results, "cancellation": cancellation}
    def start_batch(self, batch_id: Any) -> Dict[str, Any]:
        """Transition a queued batch to running on behalf of a worker."""
        errors = _validate_token(batch_id, "batch_id", 4, 64)
        if errors: return _envelope(False, "INVALID_REQUEST", CONTRACT_VERSION, errors)
        record = self._batches.get(batch_id)
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", diagnostics={"batch_id": batch_id})
        if record.state != STATE_QUEUED:
            return _fail("INVALID_TRANSITION", f"cannot start a batch in state {record.state}",
                         batch=self.snapshot(record), diagnostics={"batch_id": batch_id, "state": record.state})
        now = self.now()
        record.state, record.started_at, record.updated_at = STATE_RUNNING, now, now
        return _envelope(True, "BATCH_STARTED", CONTRACT_VERSION, batch=self.snapshot(record))
    def record_item_result(self, batch_id: Any, item_id: Any, succeeded: Any,
                           output: Any = None, error: Any = None) -> Dict[str, Any]:
        """Record one succeeded or failed item result while a batch is running."""
        record = self._batches.get(batch_id) if isinstance(batch_id, str) else None
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", diagnostics={"batch_id": batch_id})
        snap = self.snapshot(record)
        if record.state != STATE_RUNNING:
            return _fail("INVALID_TRANSITION", f"cannot record items in state {record.state}",
                         batch=snap, diagnostics={"batch_id": batch_id, "state": record.state})
        item = next((candidate for candidate in record.items if candidate["id"] == item_id), None)
        if item is None:
            return _fail("ITEM_NOT_FOUND", f"no item exists with id {item_id!r}", diagnostics={"batch_id": batch_id, "item_id": item_id})
        if item["status"] != "pending":
            return _fail("ITEM_ALREADY_RECORDED", f"item {item_id!r} already has status {item['status']}",
                         diagnostics={"batch_id": batch_id, "item_id": item_id, "item_state": item["status"]})
        if not isinstance(succeeded, bool): return _fail("INVALID_REQUEST", "succeeded must be a boolean", batch=snap)
        if succeeded:
            if error is not None: return _fail("INVALID_REQUEST", "error must be omitted for a succeeded item", batch=snap)
            try: item["output"] = _normalise_json(output)
            except (TypeError, ValueError) as exc: return _fail("INVALID_REQUEST", f"output is not strict JSON: {exc}", batch=snap)
            item.update(status="succeeded", error=None)
        else:
            if output is not None or not isinstance(error, str) or not error.strip() or len(error.strip()) > 500:
                return _fail("INVALID_REQUEST", "failed items need no output and an error string of 1 to 500 chars", batch=snap)
            item.update(status="failed", output=None, error={"code": "ITEM_FAILED", "message": error.strip()})
        record.updated_at = self.now()
        return _envelope(True, "ITEM_RECORDED", CONTRACT_VERSION, batch=self.snapshot(record))
    def finalize_batch(self, batch_id: Any) -> Dict[str, Any]:
        """Close a running batch, treating unreported items as failed."""
        record = self._batches.get(batch_id) if isinstance(batch_id, str) else None
        if record is None:
            return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", diagnostics={"batch_id": batch_id})
        if record.state != STATE_RUNNING:
            return _fail("INVALID_TRANSITION", f"cannot finalize a batch in state {record.state}",
                         batch=self.snapshot(record), diagnostics={"batch_id": batch_id, "state": record.state})
        missing = 0
        for item in record.items:
            if item["status"] == "pending":
                missing += 1
                item.update(status="failed", output=None,
                            error={"code": "ITEM_NOT_RECORDED", "message": "item produced no result before finalization"})
        succeeded = sum(1 for item in record.items if item["status"] == "succeeded")
        record.state = (STATE_SUCCEEDED if succeeded == len(record.items)
                        else STATE_FAILED if succeeded == 0 else STATE_PARTIAL)
        record.finished_at = record.updated_at = self.now()
        return _envelope(True, "BATCH_FINALIZED", CONTRACT_VERSION, batch=self.snapshot(record), missing_items=missing)
def _require_registry(registry: Any) -> BatchRegistry:
    if not isinstance(registry, BatchRegistry): raise TypeError("registry must be a BatchRegistry")
    return registry
def submit_batch(registry: BatchRegistry, request: Any) -> Dict[str, Any]:
    """Validate a batch request envelope and enqueue one new batch."""
    store = _require_registry(registry)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", CONTRACT_VERSION, ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", CONTRACT_VERSION, version_errors,
                         diagnostics={"requested_version": request.get("version")})
    errors = [f"unknown request field {name!r}" for name in sorted(set(request) - REQUEST_FIELDS)]
    batch_id = request.get("id")
    errors.extend(_validate_token(batch_id, "id", 4, 64))
    items_value = request.get("items")
    parsed_items: List[Dict[str, Any]] = []
    if not isinstance(items_value, list) or not 1 <= len(items_value) <= MAX_ITEMS:
        errors.append(f"items must be a list of 1 to {MAX_ITEMS} entries")
    else:
        seen: set = set()
        for index, entry in enumerate(items_value):
            prefix = f"items[{index}]"
            if not isinstance(entry, dict):
                errors.append(f"{prefix} must be a mapping"); continue
            errors.extend(f"{prefix} has unknown field {key!r}" for key in sorted(set(entry) - ITEM_FIELDS))
            item_id = entry.get("id")
            errors.extend(_validate_token(item_id, f"{prefix}.id", 1, 64))
            if isinstance(item_id, str):
                if item_id in seen: errors.append(f"{prefix}.id duplicates {item_id!r}")
                seen.add(item_id)
            payload: Any = None
            if "payload" in entry:
                try: payload = _normalise_json(entry["payload"])
                except (TypeError, ValueError) as exc: errors.append(f"{prefix}.payload is not strict JSON: {exc}")
            parsed_items.append({"id": item_id, "offset": index, "payload": payload,
                                 "status": "pending", "output": None, "error": None})
    max_concurrency = request.get("max_concurrency", DEFAULT_CONCURRENCY)
    if not _is_int(max_concurrency) or not MIN_CONCURRENCY <= max_concurrency <= MAX_CONCURRENCY:
        errors.append(f"max_concurrency must be an integer between {MIN_CONCURRENCY} and {MAX_CONCURRENCY}")
    metadata_errors, metadata = _validate_metadata(request.get("metadata"))
    errors.extend(metadata_errors)
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"id": batch_id if isinstance(batch_id, str) else None})
    assert isinstance(batch_id, str)
    if batch_id in store._batches:
        return _fail("BATCH_EXISTS", f"a batch with id {batch_id!r} already exists", served, diagnostics={"id": batch_id})
    material = {"id": batch_id, "max_concurrency": max_concurrency, "metadata": metadata,
                "items": [{"id": item["id"], "payload": item["payload"]} for item in parsed_items]}
    now = store.now()
    store._batches[batch_id] = BatchRecord(id=batch_id, items=parsed_items, max_concurrency=max_concurrency,
                                           metadata=metadata, version=served, created_at=now, updated_at=now,
                                           fingerprint=hashlib.sha256(_canonical_json(material).encode("utf-8")).hexdigest())
    return _envelope(True, "BATCH_ACCEPTED", served, batch=store.snapshot(store._batches[batch_id]))
def batch_status(registry: BatchRegistry, batch_id: Any, version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Return the deterministic snapshot for one batch."""
    store = _require_registry(registry)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", CONTRACT_VERSION, version_errors,
                         diagnostics={"requested_version": version})
    errors = _validate_token(batch_id, "batch_id", 4, 64)
    if errors: return _envelope(False, "INVALID_REQUEST", served, errors)
    record = store.get(batch_id)
    if record is None:
        return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", served, diagnostics={"batch_id": batch_id})
    return _envelope(True, "BATCH_FOUND", served, batch=store.snapshot(record))
def cancel_batch(registry: BatchRegistry, batch_id: Any, reason: Any,
                 version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Cancel a queued or running batch with a required reason."""
    store = _require_registry(registry)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", CONTRACT_VERSION, version_errors,
                         diagnostics={"requested_version": version})
    errors = _validate_token(batch_id, "batch_id", 4, 64)
    cleaned_reason: Optional[str] = None
    if not isinstance(reason, str): errors.append("reason must be a string")
    elif not reason.strip(): errors.append("reason must be a non-empty string")
    elif len(reason.strip()) > MAX_REASON_LENGTH: errors.append(f"reason allows at most {MAX_REASON_LENGTH} characters")
    else: cleaned_reason = reason.strip()
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"batch_id": batch_id if isinstance(batch_id, str) else None})
    record = store.get(batch_id)
    if record is None:
        return _fail("BATCH_NOT_FOUND", f"no batch exists with id {batch_id!r}", served, diagnostics={"batch_id": batch_id})
    if record.state in TERMINAL_STATES:
        return _fail("BATCH_ALREADY_TERMINAL", f"cannot cancel a batch in terminal state {record.state}", served,
                     store.snapshot(record), diagnostics={"batch_id": batch_id, "state": record.state})
    now = store.now()
    previous = record.state
    record.state, record.cancelled_at, record.finished_at = STATE_CANCELLED, now, now
    record.updated_at, record.cancellation_reason = now, cleaned_reason
    return _envelope(True, "BATCH_CANCELLED", served, batch=store.snapshot(record), previous_state=previous)
def describe_batch(version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Return the published batch contract metadata."""
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", CONTRACT_VERSION, version_errors,
                         diagnostics={"requested_version": version})
    return {"ok": True, "code": "CONTRACT", "contract": CONTRACT_VERSION, "requested_version": served,
            "errors": [], "interface": "batch-operations", "current_version": CONTRACT_VERSION,
            "supported_versions": list(SUPPORTED_VERSIONS), "states": list(ALL_STATES),
            "terminal_states": sorted(TERMINAL_STATES), "transitions": copy.deepcopy(TRANSITIONS),
            "status_descriptions": dict(STATUS_DESCRIPTIONS),
            "defaults": {"max_concurrency": DEFAULT_CONCURRENCY, "metadata": {}, "version": CONTRACT_VERSION},
            "limits": {"min_items": 1, "max_items": MAX_ITEMS, "min_concurrency": MIN_CONCURRENCY,
                       "max_concurrency": MAX_CONCURRENCY, "max_metadata_keys": MAX_METADATA_KEYS,
                       "max_metadata_bytes": MAX_METADATA_BYTES, "max_reason_length": MAX_REASON_LENGTH},
            "request_fields": ["id", "items", "max_concurrency", "metadata", "version"],
            "response_fields": ["ok", "code", "contract", "requested_version", "errors", "batch"],
            "compatibility": "additive within a major version; breaking changes bump the major"}
```

## Tests

### Input

```yaml
id: batch-2026-0001
max_concurrency: 2
items: [{id: item-a, payload: {record: 1}}, {id: item-b, payload: {record: 2}}]
```

### Expected

```yaml
accepted: true
terminal_state: partial
succeeded: 1
failed: 1
```

```python
def _sample(batch_id="batch-2026-0001", count=3):
    return {"id": batch_id, "max_concurrency": 2, "metadata": {"owner": "ingest"},
            "items": [{"id": f"item-{chr(97 + i)}", "payload": {"record": i + 1}} for i in range(count)]}

def test_describe_and_submit_queued():
    contract = describe_batch()
    assert contract["ok"] is True and contract["interface"] == "batch-operations"
    assert contract["states"] == list(ALL_STATES) and contract["transitions"][STATE_QUEUED] == [STATE_RUNNING, STATE_CANCELLED]
    assert contract["transitions"][STATE_CANCELLED] == [] and describe_batch("2.0")["code"] == "UNSUPPORTED_VERSION"
    registry = BatchRegistry(lambda: 100)
    accepted = submit_batch(registry, _sample())
    batch = accepted["batch"]
    assert accepted["ok"] is True and accepted["code"] == "BATCH_ACCEPTED" and accepted["contract"] == "1.0"
    assert batch["state"] == "queued" and batch["status_description"] == STATUS_DESCRIPTIONS["queued"]
    assert batch["items_total"] == 3 and batch["counts"] == {"pending": 3, "succeeded": 0, "failed": 0}
    assert [r["item_id"] for r in batch["results"]] == ["item-a", "item-b", "item-c"] and len(batch["fingerprint"]) == 64
    assert batch_status(registry, "batch-2026-0001")["batch"] == batch and registry.size() == 1

def test_submit_validation_and_duplicates():
    registry = BatchRegistry(lambda: 0)
    assert submit_batch(registry, None)["code"] == "INVALID_REQUEST"
    base = {"id": "batch-2026-0001", "items": [{"id": "i1"}]}
    bad = [{**base, "id": "ab"}, {**base, "id": "-bad-id-"}, {**base, "id": "batch..bad"}, {**base, "items": []},
           {**base, "items": [{"id": "i1"}, {"id": "i1"}]}, {**base, "items": [{"id": "bad id"}]},
           {**base, "items": [{"id": "i1", "extra": True}]}, {**base, "items": [{"id": "i1", "payload": {"x": float("nan")}}]},
           {**base, "max_concurrency": 33}, {**base, "max_concurrency": True}, {**base, "unknown": 1},
           {**base, "metadata": {"9bad": 1}}, {**base, "metadata": {"blob": "x" * 5000}},
           {**base, "items": [{"id": {"bad": True}}]}]
    for request in bad:
        response = submit_batch(registry, request)
        assert response["ok"] is False and response["code"] == "INVALID_REQUEST" and response["errors"], request
    circular: list = []
    circular.append(circular)
    assert submit_batch(registry, {**base, "items": [{"id": "i1", "payload": circular}]})["code"] == "INVALID_REQUEST"
    assert submit_batch(registry, {**base, "items": [{"id": f"i{i}"} for i in range(MAX_ITEMS + 1)]})["code"] == "INVALID_REQUEST"
    assert submit_batch(registry, {**base, "metadata": {f"k{i}": i for i in range(MAX_METADATA_KEYS + 1)}})["code"] == "INVALID_REQUEST"
    assert submit_batch(registry, {**base, "version": "2.0"})["code"] == "UNSUPPORTED_VERSION" and registry.size() == 0
    first = submit_batch(registry, _sample())
    assert submit_batch(registry, _sample(count=1))["code"] == "BATCH_EXISTS"
    assert batch_status(registry, "batch-2026-0001")["batch"] == first["batch"] and registry.size() == 1

def test_lifecycle_partial_success_and_missing():
    clock = [1000]
    registry = BatchRegistry(lambda: clock[0])
    submit_batch(registry, _sample())
    started = registry.start_batch("batch-2026-0001")
    assert started["ok"] is True and started["batch"]["state"] == "running" and started["batch"]["started_at"] == 1000
    clock[0] = 1005
    recorded = registry.record_item_result("batch-2026-0001", "item-a", True, output={"rows": [1, 2]})
    assert recorded["ok"] is True and recorded["batch"]["updated_at"] == 1005
    recorded = registry.record_item_result("batch-2026-0001", "item-b", False, error="value out of range")
    assert recorded["batch"]["counts"] == {"pending": 1, "succeeded": 1, "failed": 1}
    registry.record_item_result("batch-2026-0001", "item-c", True, output={"rows": [3]})
    finalized = registry.finalize_batch("batch-2026-0001")
    batch = finalized["batch"]
    assert finalized["ok"] is True and batch["state"] == "partial" and batch["finished_at"] == 1005
    assert batch["status_description"] == STATUS_DESCRIPTIONS["partial"] and batch["items_succeeded"] == 2
    assert batch["results"][0]["output"] == {"rows": [1, 2]} and batch["results"][1]["error"] == {
        "code": "ITEM_FAILED", "message": "value out of range"} and batch["results"][1]["output"] is None
    submit_batch(registry, _sample("batch-2026-0002", count=2))
    registry.start_batch("batch-2026-0002")
    registry.record_item_result("batch-2026-0002", "item-a", True, output=1)
    registry.record_item_result("batch-2026-0002", "item-b", True, output=2)
    assert registry.finalize_batch("batch-2026-0002")["batch"]["state"] == "succeeded"
    submit_batch(registry, _sample("batch-2026-0003"))
    registry.start_batch("batch-2026-0003")
    registry.record_item_result("batch-2026-0003", "item-b", True, output={"ok": True})
    clock[0] = 2005
    missing = registry.finalize_batch("batch-2026-0003")
    assert missing["missing_items"] == 2 and missing["batch"]["state"] == "partial"
    assert missing["batch"]["results"][0]["error"]["code"] == "ITEM_NOT_RECORDED"
    registry2 = BatchRegistry(lambda: 5)
    submit_batch(registry2, _sample("batch-2026-0004", count=1))
    registry2.start_batch("batch-2026-0004")
    assert registry2.finalize_batch("batch-2026-0004")["batch"]["state"] == "failed"

def test_cancel_and_terminal_rejection():
    registry = BatchRegistry(lambda: 200)
    submit_batch(registry, _sample())
    cancelled = cancel_batch(registry, "batch-2026-0001", "  caller aborted  ")
    assert cancelled["ok"] is True and cancelled["previous_state"] == "queued"
    assert cancelled["batch"]["state"] == "cancelled" and cancelled["batch"]["finished_at"] == 200
    assert cancelled["batch"]["cancellation"] == {"reason": "caller aborted", "at": 200}
    again = cancel_batch(registry, "batch-2026-0001", "second attempt")
    assert again["ok"] is False and again["code"] == "BATCH_ALREADY_TERMINAL"
    assert again["batch"]["cancellation"]["reason"] == "caller aborted"
    assert registry.start_batch("batch-2026-0001")["code"] == "INVALID_TRANSITION"
    for reason in ("", "   ", None, 42, "x" * (MAX_REASON_LENGTH + 1)):
        assert cancel_batch(registry, "batch-2026-0001", reason)["code"] == "INVALID_REQUEST", reason
    assert cancel_batch(registry, "batch-2099-9999", "missing")["code"] == "BATCH_NOT_FOUND"
    submit_batch(registry, _sample("batch-2026-0002"))
    registry.start_batch("batch-2026-0002")
    registry.record_item_result("batch-2026-0002", "item-a", True, output="first")
    running_cancel = cancel_batch(registry, "batch-2026-0002", "no longer needed")
    assert running_cancel["ok"] is True and running_cancel["previous_state"] == "running"
    assert running_cancel["batch"]["results"][0]["output"] == "first"
    assert registry.finalize_batch("batch-2026-0002")["code"] == "INVALID_TRANSITION"

def test_recording_validation_guards_and_copy_clock():
    registry = BatchRegistry(lambda: 300)
    submit_batch(registry, _sample())
    assert registry.record_item_result("batch-2026-0001", "item-a", True)["code"] == "INVALID_TRANSITION"
    registry.start_batch("batch-2026-0001")
    bad_calls = [("missing", True, {}), ("item-a", "yes", {}), ("item-a", True, {"error": "x"}),
                 ("item-a", False, {"output": 1}), ("item-a", False, {"error": None}),
                 ("item-a", False, {"error": "   "}), ("item-a", False, {"error": "x" * 501}),
                 ("item-a", True, {"output": {"bad": float("nan")}})]
    for item_id, succeeded, kwargs in bad_calls:
        response = registry.record_item_result("batch-2026-0001", item_id, succeeded, **kwargs)
        assert response["ok"] is False and response["code"] in ("ITEM_NOT_FOUND", "INVALID_REQUEST"), kwargs
    assert registry.snapshot(registry.get("batch-2026-0001"))["items_recorded"] == 0
    assert registry.record_item_result("batch-2026-0001", "item-a", True, output={"n": 1})["ok"] is True
    duplicate = registry.record_item_result("batch-2026-0001", "item-a", True, output={"n": 2})
    assert duplicate["code"] == "ITEM_ALREADY_RECORDED" and duplicate["diagnostics"]["item_state"] == "succeeded"
    assert registry.start_batch("batch-2099-9999")["code"] == "BATCH_NOT_FOUND"
    assert registry.start_batch("bad")["code"] == "INVALID_REQUEST"
    assert registry.finalize_batch("batch-2099-9999")["code"] == "BATCH_NOT_FOUND"
    assert registry.finalize_batch("batch-2026-0001")["code"] == "BATCH_FINALIZED"
    assert registry.finalize_batch("batch-2026-0001")["code"] == "INVALID_TRANSITION"
    clock = [600]
    registry = BatchRegistry(lambda: clock[0])
    request = _sample()
    request["metadata"]["nested"] = {"tags": ["a"]}
    request["items"][0]["payload"] = {"values": [1, 2]}
    accepted = submit_batch(registry, request)
    request["metadata"]["nested"]["tags"].append("mutated")
    request["items"][0]["payload"]["values"].append(99)
    assert accepted["batch"]["metadata"]["nested"] == {"tags": ["a"]}
    registry.start_batch("batch-2026-0001")
    recorded = registry.record_item_result("batch-2026-0001", "item-a", True, output={"cells": [1]})
    recorded["batch"]["results"][0]["output"]["cells"].append(9)
    fresh = batch_status(registry, "batch-2026-0001")["batch"]
    assert fresh["results"][0]["output"] == {"cells": [1]} and fresh["metadata"]["owner"] == "ingest"
    assert registry.get("batch-2026-0001").items[0]["payload"] == {"values": [1, 2]}
    clock[0] = 100
    assert registry.now() == 600
    for bad_clock in (lambda: -1, lambda: True, lambda: 1.5, lambda: "10"):
        try:
            BatchRegistry(bad_clock).now()
        except ValueError:
            continue
        raise AssertionError("invalid clock readings must be rejected")
    try:
        BatchRegistry(None)
    except TypeError:
        pass
    else:
        raise AssertionError("clock must be callable")
    missing = batch_status(registry, "batch-2099-0001")
    assert missing["code"] == "BATCH_NOT_FOUND" and "batch" not in missing
    assert batch_status(registry, "no")["code"] == "INVALID_REQUEST"
    assert batch_status(registry, "batch-2099-0001", version="2.0")["code"] == "UNSUPPORTED_VERSION"
    assert cancel_batch(registry, "batch-2099-0001", "x", version="9")["code"] == "UNSUPPORTED_VERSION"
```

## Examples

### Example 1: Submit, Run, and Aggregate a Partial Batch

```python
CLOCK = [1_700_000_000]
registry = BatchRegistry(lambda: CLOCK[0])
print("contract:", describe_batch()["interface"], "states:", len(describe_batch()["states"]))
request = {"id": "batch-2026-0101", "max_concurrency": 2,
           "items": [{"id": "item-a", "payload": {"record": 1}}, {"id": "item-b", "payload": {"record": 2}},
                     {"id": "item-c", "payload": {"record": 3}}]}
accepted = submit_batch(registry, request)
assert accepted["batch"]["state"] == "queued"
registry.start_batch("batch-2026-0101")
registry.record_item_result("batch-2026-0101", "item-a", True, output={"rows": 12})
registry.record_item_result("batch-2026-0101", "item-b", False, error="payload failed validation")
registry.record_item_result("batch-2026-0101", "item-c", True, output={"rows": 7})
finished = registry.finalize_batch("batch-2026-0101")
assert finished["batch"]["state"] == "partial" and finished["batch"]["items_succeeded"] == 2
print("finalized", finished["code"], finished["batch"]["state"], "failed", finished["batch"]["items_failed"])
# contract: batch-operations states: 6
# finalized BATCH_FINALIZED partial failed 1
```

### Example 2: Cancel a Queued Batch and Surface Validation Errors

```python
missing = cancel_batch(registry, "batch-2026-0102", "unused")
assert missing["code"] == "BATCH_NOT_FOUND"
submit_batch(registry, {**request, "id": "batch-2026-0102", "items": request["items"][:1]})
stopped = cancel_batch(registry, "batch-2026-0102", "  superseded by newer batch  ")
assert stopped["ok"] is True and stopped["batch"]["cancellation"]["reason"] == "superseded by newer batch"
assert submit_batch(registry, request)["code"] == "BATCH_EXISTS"
bad = submit_batch(registry, {"id": "x", "items": [], "max_concurrency": 99})
assert bad["code"] == "INVALID_REQUEST"
print("cancelled", stopped["code"], "invalid errors:", len(bad["errors"]))
# cancelled BATCH_CANCELLED invalid errors: 3
```

## Conformance

A producer conforms when it creates batches through `submit_batch`, starts
them with `start_batch`, reports each item once with `record_item_result`, and
closes with `finalize_batch`. A caller conforms when it treats `BATCH_EXISTS`,
`INVALID_REQUEST`, `UNSUPPORTED_VERSION` and `BATCH_ALREADY_TERMINAL` as
non-retryable, polls with `batch_status`, reads `results` in submission order,
and accepts that cancellation requires a reason and keeps recorded results.

## Failure Modes

| Failure | Result | Code | Caller action | Producer action |
|---------|--------|------|---------------|-----------------|
| Malformed envelope or id | No batch created | `INVALID_REQUEST` | Fix request fields | Reject before enqueueing |
| Unsupported version | No batch created | `UNSUPPORTED_VERSION` | Request a published major | Publish supported versions |
| Batch id already exists | Original untouched | `BATCH_EXISTS` | Reuse original id for status | Report conflict without overwrite |
| Cancel with blank reason | State unchanged | `INVALID_REQUEST` | Supply 1 to 200 trimmed chars | Validate before mutation |
| Cancel terminal batch | Snapshot returned | `BATCH_ALREADY_TERMINAL` | Stop retrying cancellation | Keep terminal state intact |
| Unknown batch id | No snapshot | `BATCH_NOT_FOUND` | Re-check the id | Never fabricate a batch |
| Wrong worker state | Snapshot returned | `INVALID_TRANSITION` | Follow the transition table | Enforce guarded transitions |
| Duplicate item report | First result kept | `ITEM_ALREADY_RECORDED` | Treat as duplicate delivery | Ignore conflicting retry |
| Non-JSON output or error | Batch unchanged | `INVALID_REQUEST` | Send strict JSON values | Record nothing on failure |
| Item never reported | Item marked failed | `ITEM_NOT_RECORDED` | Inspect `results` errors | Finalize expired work |
| Backward clock reading | Clamped to last value | none | Keep monotonic clocks | Preserve timestamps |

## Quick Reference

```python
clock = [1_700_000_000]
registry = BatchRegistry(lambda: clock[0])
describe_batch()
submit_batch(registry, {"id": "batch-2026-0001", "items": [{"id": "item-a", "payload": {"record": 1}}]})
batch_status(registry, "batch-2026-0001")
registry.start_batch("batch-2026-0001")
registry.record_item_result("batch-2026-0001", "item-a", True, output={"ok": True})
registry.finalize_batch("batch-2026-0001")
cancel_batch(registry, "batch-2026-0001", "reason")
```

Bounds: batch id 4 to 64 chars, 1 to 500 items, item id 1 to 64 chars,
concurrency 1 to 32 (default 4), metadata 16 keys and 4096 bytes, reason 1 to
200 chars.

## Related Modules

- [Paginated Search Interface](./interface.mam) — sibling contract with cursor
  pagination, envelope validation and version negotiation.
- [Streaming Events Interface](./streaming.mam) — push sibling for ordered
  events, bounded buffers and cursor resume.
- [Command Execution Interface](./command.mam) — idempotent sibling for
  long-running commands with registry descriptions.
- [Interface system composition](../system.mam) — root module and manifest.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Interface templates](../../../templates/interface/)
- [Data Access Policy](../../policy/modules/policy.mam)
- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
