---
# MAM Metadata
id: example-streaming-interface
name: Streaming Events Interface
version: 2.0.0
type: interface

author: MAM Team

description: >
  A versioned server-sent event stream contract with subscription envelopes,
  bounded delivery buffers, validated event frames, Last-Event-ID cursor resume,
  heartbeat timing on an injected clock and deterministic ordering. No network
  or wall-clock access is required to exercise the contract.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interface
  - streaming
  - sse

dependencies: []

capabilities:
  - open_stream
  - next_events
  - resume_stream
  - describe_stream

permissions:
  filesystem:
    - read
---

# Streaming Events Interface

## Purpose

Push delivery needs a contract for what a subscriber receives, in what order,
and what happens when a slow consumer falls behind. This `interface` publishes
a versioned server-sent events (SSE) contract: a subscriber opens a stream with
a bounded buffer size, a heartbeat interval and an optional `Last-Event-ID`
cursor; a producer publishes validated frames with server-assigned monotonic
ids; and `next_events` returns at most the buffer size in ascending id order.
Heartbeats are emitted from an injected integer clock when no events are due,
so nothing depends on wall time or sockets.

The broker keeps a bounded event history. A cursor older than retained history
fails with `CURSOR_EXPIRED` and a suggested resume point, while a cursor ahead
of the latest event fails with `INVALID_CURSOR`. `resume_stream` repositions a
subscription from any still-retained event id, optionally resizing the buffer
or heartbeat interval, and `open_stream` opens at an explicit cursor or at the
oldest retained event. Frames, snapshots and headers are detached copies so a
caller cannot mutate broker state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| stream | string | Yes | Stream id, 3 to 64 ASCII chars, starts and ends alphanumeric |
| buffer_size | integer | No | Maximum events delivered per call, 1 to 256, defaults to 16 |
| heartbeat_interval_seconds | integer | No | Idle seconds before a heartbeat, 1 to 300, defaults to 15 |
| last_event_id | string | No | Canonical non-negative integer cursor from a prior frame |
| event | string | No | Event name for `publish`, default `message`, max 64 chars |
| data | JSON value | Yes | Strict JSON payload for `publish`; `null` represents empty data |
| retry | integer | No | Reconnection hint in milliseconds, 0 to 300000 |
| version | string | No | Requested contract version, defaults to `1.0` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `True` only when the requested operation reached its goal |
| code | string | Stable code such as `STREAM_OPENED`, `EVENTS`, `HEARTBEAT` or `CURSOR_EXPIRED` |
| contract | string | Contract version that produced the envelope |
| requested_version | string | Negotiated version used to serve the call |
| errors | list | Ordered validation or state messages, empty on success |
| subscription | object | Subscription snapshot with id, stream, cursor, buffer, heartbeat and state |
| events | list | Zero or more frames with `id`, `event`, `data` and `retry` |
| cursor | string | Cursor after the call; equals the last delivered frame id |
| pending_events | integer | Retained events with id greater than the cursor |
| backpressure | boolean | True when pending events exceed the subscription buffer size |
| heartbeat | boolean | True when the call emitted a heartbeat frame |
| next_heartbeat_in_seconds | integer | Idle seconds remaining before the next heartbeat |

## Capabilities

### open_stream

Validate a subscription request and open an active subscription, returning its
id, cursor, headers and defaults. An omitted or null `last_event_id` starts at
the oldest retained event. A malformed, expired or future cursor is rejected
with a structured error and diagnostics.

### next_events

Return up to `max_events` (default and maximum: the subscription buffer size)
pending frames in ascending id order, advancing the cursor and resetting the
heartbeat timer. When idle, emit a heartbeat frame once the interval has
elapsed on the injected clock or report `NO_EVENTS` with the seconds remaining.

### resume_stream

Reposition an active subscription to a still-retained `last_event_id`,
optionally changing `buffer_size` and `heartbeat_interval_seconds`, and reset
both activity and heartbeat timers. Expired or future cursors and invalid
settings fail without changing the subscription.

### describe_stream

Return the stream contract metadata: interface name, versions, SSE headers,
event and subscription fields, defaults, limits, history size, resume semantics
and the additive compatibility promise.

## Rules

- Subscription requests allow only `stream`, `buffer_size`,
  `heartbeat_interval_seconds`, `last_event_id` and `version`.
- Stream ids are 3 to 64 ASCII letters, digits or `. _ : -`, start and end with
  a letter or digit and never repeat a separator.
- `buffer_size` is an integer from 1 to 256 (default 16) and also bounds the
  `max_events` argument of `next_events`; heartbeats use integers 1 to 300.
- Event names match `[A-Za-z][A-Za-z0-9_.-]{0,63}` and default to `message`.
  Frame ids are assigned by the broker as decimal strings `1`, `2`, `3`, ... in
  publication order.
- Frame `data` is required and must be strict JSON: string object keys only,
  no circular references, no `NaN` or infinity. `retry` is null or an integer
  from 0 to 300000 milliseconds; producers cannot supply a frame `id`.
- History retains at most 1024 frames. Cursors use canonical non-negative
  integers without leading zeros; a cursor is valid from `first_available - 1`
  through the latest id inclusive.
- A cursor below `first_available - 1` returns `CURSOR_EXPIRED` with
  `first_available_id` and `resume_from`; a cursor above the latest id returns
  `INVALID_CURSOR`. Neither mutates a subscription.
- `next_events` returns frames with ids greater than the cursor, never more
  than the buffer size, and `backpressure` is true when pending events exceed
  the buffer size.
- When no event is pending, a heartbeat frame is emitted exactly when
  `now - last_heartbeat_at >= heartbeat_interval_seconds`. Delivered events and
  heartbeats reset the heartbeat timer.
- The injected clock returns a non-negative integer and is clamped to the
  highest observed reading so backward jumps never move timers.
- Every response is a detached copy; mutating it never changes stored frames or
  subscription state. No sockets, files or wall-clock APIs are used.

## Workflow

```mermaid
flowchart TD
    A[open_stream] --> B{request valid and cursor retained}
    B -->|no| X[INVALID_REQUEST, INVALID_CURSOR or CURSOR_EXPIRED]
    B -->|yes| C[create active subscription]
    C --> D[return STREAM_OPENED with subscription and headers]
    C --> E[next_events]
    E --> F{frames after cursor}
    F -->|yes| G[deliver up to buffer_size frames ascending]
    F -->|no| H{heartbeat interval elapsed}
    H -->|yes| I[emit HEARTBEAT frame]
    H -->|no| J[return NO_EVENTS with countdown]
    G --> K[publish assigns next monotonic id]
    I --> K
    K --> L{history exceeds 1024 frames}
    L -->|yes| M[evict oldest and advance first_available_id]
    L -->|no| N[retain frame]
    E --> O[cursor behind retained history]
    O --> P[CURSOR_EXPIRED with resume_from]
    C --> Q[resume_stream with retained last_event_id]
    Q --> R[reposition cursor and timers, return STREAM_RESUMED]
```

## Python

```python
from __future__ import annotations
import copy
import json
import re
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Deque, Dict, List, Optional, Tuple

CONTRACT_VERSION = "1.0"
SUPPORTED_VERSIONS = ("1.0",)
DEFAULT_BUFFER_SIZE, MIN_BUFFER_SIZE, MAX_BUFFER_SIZE = 16, 1, 256
DEFAULT_HEARTBEAT_SECONDS, MIN_HEARTBEAT_SECONDS, MAX_HEARTBEAT_SECONDS = 15, 1, 300
MIN_RETRY_MS, MAX_RETRY_MS = 0, 300000
HISTORY_LIMIT = 1024
SEPARATORS = frozenset("._:-")
EVENT_FIELDS = frozenset({"event", "data", "retry"})
REQUEST_FIELDS = frozenset({"stream", "buffer_size", "heartbeat_interval_seconds", "last_event_id", "version"})
_EVENT_NAME = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
SSE_HEADERS = {"Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Contract-Version": CONTRACT_VERSION}

def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)

def _check_json(value: Any, active: Optional[set] = None) -> None:
    """Reject non-JSON values, non-string object keys and circular references."""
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
    """Validate a stream identifier with dot, underscore, colon and dash separators."""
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

def _envelope(ok: bool, code: str, errors: Optional[List[str]] = None,
              version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    """Build the response envelope shared by every capability."""
    payload = {"ok": ok, "code": code, "contract": CONTRACT_VERSION,
               "requested_version": version, "errors": list(errors or [])}
    payload.update(extra)
    return payload

def _fail(code: str, message: str, version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    return _envelope(False, code, [message], version, **extra)

def _parse_cursor(value: Any, label: str = "last_event_id") -> Tuple[Optional[int], Optional[str]]:
    if not isinstance(value, str) or not value.isdigit() or (len(value) > 1 and value[0] == "0"):
        return None, f"{label} must be a canonical non-negative integer string"
    if len(value) > 18: return None, f"{label} is too long"
    return int(value), None

@dataclass
class StreamState:
    """Retained history and id counter for one stream."""
    stream_id: str
    events: Deque[Dict[str, Any]] = field(default_factory=lambda: deque(maxlen=HISTORY_LIMIT))
    first_available_id: int = 1
    next_id: int = 1

@dataclass
class Subscription:
    """One subscriber's cursor, buffer bound and heartbeat timers."""
    id: str
    stream_id: str
    buffer_size: int
    heartbeat_interval_seconds: int
    cursor: int
    created_at: int
    last_activity_at: int
    last_heartbeat_at: int
    state: str = "active"

class StreamBroker:
    """In-memory event-stream broker driven by an injected integer clock."""

    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be a zero-argument callable")
        self._clock, self._last_now = clock, 0
        self._streams: Dict[str, StreamState] = {}
        self._subs: Dict[str, Subscription] = {}
        self._next_sub_id = 1

    def now(self) -> int:
        raw = self._clock()
        if not _is_int(raw) or raw < 0: raise ValueError("clock must return a non-negative integer")
        self._last_now = max(self._last_now, raw)
        return self._last_now

    def _stream(self, stream_id: str) -> StreamState:
        if stream_id not in self._streams: self._streams[stream_id] = StreamState(stream_id=stream_id)
        return self._streams[stream_id]

    def _resolve_cursor(self, stream: StreamState, value: Any) -> Tuple[Optional[int], Optional[str], List[str]]:
        cursor, error = _parse_cursor(value)
        if error: return None, "INVALID_CURSOR", [error]
        first, latest = stream.first_available_id, stream.next_id - 1
        if cursor < first - 1:
            return None, "CURSOR_EXPIRED", [f"last_event_id {cursor} is older than retained history"]
        if cursor > latest:
            return None, "INVALID_CURSOR", [f"last_event_id {cursor} is ahead of latest event {latest}"]
        return cursor, None, []

    def _cursor_diagnostics(self, stream: StreamState, sub: Subscription) -> Dict[str, Any]:
        return {"subscription_id": sub.id, "stream": sub.stream_id,
                "first_available_id": str(stream.first_available_id), "latest_id": str(stream.next_id - 1),
                "resume_from": str(stream.first_available_id - 1)}

    @staticmethod
    def snapshot(sub: Subscription, stream: StreamState) -> Dict[str, Any]:
        """Return a detached view of one subscription and its backlog."""
        pending = max(0, stream.next_id - 1 - sub.cursor)
        return {"id": sub.id, "stream": sub.stream_id, "state": sub.state, "cursor": str(sub.cursor),
                "last_event_id": str(sub.cursor) if sub.cursor > 0 else None,
                "buffer_size": sub.buffer_size, "heartbeat_interval_seconds": sub.heartbeat_interval_seconds,
                "created_at": sub.created_at, "last_activity_at": sub.last_activity_at,
                "pending_events": pending, "backpressure": pending > sub.buffer_size}

    def publish(self, stream_id: Any, frame_spec: Any) -> Dict[str, Any]:
        """Validate and append one event frame with a server-assigned monotonic id."""
        errors = _validate_token(stream_id, "stream", 3, 64)
        if errors: return _envelope(False, "INVALID_REQUEST", errors)
        if not isinstance(frame_spec, dict):
            return _envelope(False, "INVALID_FRAME", ["frame must be a mapping"])
        errors = [f"frame contains server-owned or unknown field {key!r}"
                  for key in sorted(set(frame_spec) - EVENT_FIELDS)]
        event = frame_spec.get("event", "message")
        if not isinstance(event, str) or not _EVENT_NAME.match(event):
            errors.append("event must match [A-Za-z][A-Za-z0-9_.-]{0,63}")
        data: Any = None
        if "data" not in frame_spec:
            errors.append("data is required; use null for empty data")
        else:
            try: data = _normalise_json(frame_spec["data"])
            except (TypeError, ValueError) as exc: errors.append(f"data is not strict JSON: {exc}")
        retry = frame_spec.get("retry")
        if retry is not None and (not _is_int(retry) or not MIN_RETRY_MS <= retry <= MAX_RETRY_MS):
            errors.append(f"retry must be null or an integer from {MIN_RETRY_MS} to {MAX_RETRY_MS}")
        if errors:
            return _envelope(False, "INVALID_FRAME", errors, diagnostics={"stream": stream_id})
        stream = self._stream(stream_id)
        if len(stream.events) == HISTORY_LIMIT: stream.first_available_id += 1
        frame = {"id": str(stream.next_id), "event": event, "data": data, "retry": retry}
        stream.events.append(frame)
        stream.next_id += 1
        return _envelope(True, "EVENT_PUBLISHED", event=copy.deepcopy(frame), stream=stream_id,
                         latest_id=frame["id"], first_available_id=str(stream.first_available_id),
                         history_size=len(stream.events))

def _require_broker(broker: Any) -> StreamBroker:
    if not isinstance(broker, StreamBroker): raise TypeError("broker must be a StreamBroker")
    return broker

def _get_sub(broker: StreamBroker, subscription_id: Any, version: str) -> Tuple[Optional[Subscription], Optional[Dict[str, Any]]]:
    sub = broker._subs.get(subscription_id) if isinstance(subscription_id, str) else None
    if sub is None:
        return None, _fail("SUBSCRIPTION_NOT_FOUND", f"no subscription exists with id {subscription_id!r}", version,
                           diagnostics={"subscription_id": subscription_id})
    if sub.state != "active":
        return None, _fail("SUBSCRIPTION_CLOSED", f"subscription {sub.id} is {sub.state}", version,
                           diagnostics={"subscription_id": sub.id, "state": sub.state})
    return sub, None

def open_stream(broker: StreamBroker, request: Any) -> Dict[str, Any]:
    """Validate a subscription request and open an active stream subscription."""
    store = _require_broker(broker)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": request.get("version")})
    errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - REQUEST_FIELDS)]
    stream_id = request.get("stream")
    errors.extend(_validate_token(stream_id, "stream", 3, 64))
    buffer_size = request.get("buffer_size", DEFAULT_BUFFER_SIZE)
    if not _is_int(buffer_size) or not MIN_BUFFER_SIZE <= buffer_size <= MAX_BUFFER_SIZE:
        errors.append(f"buffer_size must be an integer between {MIN_BUFFER_SIZE} and {MAX_BUFFER_SIZE}")
    heartbeat = request.get("heartbeat_interval_seconds", DEFAULT_HEARTBEAT_SECONDS)
    if not _is_int(heartbeat) or not MIN_HEARTBEAT_SECONDS <= heartbeat <= MAX_HEARTBEAT_SECONDS:
        errors.append(f"heartbeat_interval_seconds must be an integer between {MIN_HEARTBEAT_SECONDS} and {MAX_HEARTBEAT_SECONDS}")
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"stream": stream_id if isinstance(stream_id, str) else None})
    assert isinstance(stream_id, str)
    stream = store._stream(stream_id)
    last_event_id = request.get("last_event_id")
    if last_event_id is None:
        cursor = stream.first_available_id - 1
    else:
        cursor_value, code, cursor_errors = store._resolve_cursor(stream, last_event_id)
        if code or cursor_value is None:
            return _envelope(False, code or "INVALID_CURSOR", cursor_errors, served,
                             diagnostics={"stream": stream_id, "first_available_id": str(stream.first_available_id),
                                          "latest_id": str(stream.next_id - 1),
                                          "resume_from": str(stream.first_available_id - 1)})
        cursor = cursor_value
    now = store.now()
    sub_id = f"sub-{store._next_sub_id:04d}"
    store._next_sub_id += 1
    sub = Subscription(id=sub_id, stream_id=stream_id, buffer_size=buffer_size,
                       heartbeat_interval_seconds=heartbeat, cursor=cursor, created_at=now,
                       last_activity_at=now, last_heartbeat_at=now)
    store._subs[sub_id] = sub
    return _envelope(True, "STREAM_OPENED", version=served, subscription=store.snapshot(sub, stream),
                     headers=dict(SSE_HEADERS))

def next_events(broker: StreamBroker, subscription_id: Any, max_events: Any = None,
                version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Deliver up to max_events pending frames or one due heartbeat."""
    store = _require_broker(broker)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    sub, failure = _get_sub(store, subscription_id, served)
    if failure is not None: return failure
    assert sub is not None
    stream = store._streams[sub.stream_id]
    if sub.cursor < stream.first_available_id - 1:
        return _fail("CURSOR_EXPIRED", f"cursor {sub.cursor} is older than retained history", served,
                     diagnostics=store._cursor_diagnostics(stream, sub))
    limit = sub.buffer_size if max_events is None else max_events
    if not _is_int(limit) or not 1 <= limit <= sub.buffer_size:
        return _envelope(False, "INVALID_REQUEST", [f"max_events must be an integer between 1 and {sub.buffer_size}"], served)
    now = store.now()
    pending = [frame for frame in stream.events if int(frame["id"]) > sub.cursor]
    frames = [copy.deepcopy(frame) for frame in pending[:limit]]
    if frames:
        sub.cursor = int(frames[-1]["id"])
        sub.last_activity_at = sub.last_heartbeat_at = now
        remaining = max(0, stream.next_id - 1 - sub.cursor)
        return _envelope(True, "EVENTS", version=served, events=frames, cursor=str(sub.cursor),
                         pending_events=remaining, backpressure=remaining > sub.buffer_size,
                         heartbeat=False, retry_ms=None)
    if now - sub.last_heartbeat_at >= sub.heartbeat_interval_seconds:
        sub.last_activity_at = sub.last_heartbeat_at = now
        cursor_text = str(sub.cursor) if sub.cursor > 0 else "0"
        frame = {"id": cursor_text, "event": "heartbeat", "retry": None,
                 "data": {"stream": sub.stream_id, "cursor": cursor_text}}
        return _envelope(True, "HEARTBEAT", version=served, events=[frame], cursor=str(sub.cursor),
                         pending_events=0, backpressure=False, heartbeat=True, retry_ms=None)
    return _envelope(True, "NO_EVENTS", version=served, events=[], cursor=str(sub.cursor),
                     pending_events=0, backpressure=False, heartbeat=False, retry_ms=None,
                     next_heartbeat_in_seconds=sub.heartbeat_interval_seconds - (now - sub.last_heartbeat_at))

def resume_stream(broker: StreamBroker, subscription_id: Any, last_event_id: Any,
                  buffer_size: Any = None, heartbeat_interval_seconds: Any = None,
                  version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Reposition an active subscription to a retained cursor and reset timers."""
    store = _require_broker(broker)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    sub, failure = _get_sub(store, subscription_id, served)
    if failure is not None: return failure
    assert sub is not None
    errors = []
    new_buffer = sub.buffer_size if buffer_size is None else buffer_size
    if not _is_int(new_buffer) or not MIN_BUFFER_SIZE <= new_buffer <= MAX_BUFFER_SIZE:
        errors.append(f"buffer_size must be an integer between {MIN_BUFFER_SIZE} and {MAX_BUFFER_SIZE}")
    new_heartbeat = sub.heartbeat_interval_seconds if heartbeat_interval_seconds is None else heartbeat_interval_seconds
    if not _is_int(new_heartbeat) or not MIN_HEARTBEAT_SECONDS <= new_heartbeat <= MAX_HEARTBEAT_SECONDS:
        errors.append(f"heartbeat_interval_seconds must be an integer between {MIN_HEARTBEAT_SECONDS} and {MAX_HEARTBEAT_SECONDS}")
    if errors:
        return _envelope(False, "INVALID_REQUEST", errors, served, diagnostics={"subscription_id": sub.id})
    stream = store._streams[sub.stream_id]
    cursor_value, code, cursor_errors = store._resolve_cursor(stream, last_event_id)
    if code or cursor_value is None:
        return _envelope(False, code or "INVALID_CURSOR", cursor_errors, served,
                         diagnostics=store._cursor_diagnostics(stream, sub))
    sub.cursor, sub.buffer_size, sub.heartbeat_interval_seconds = cursor_value, new_buffer, new_heartbeat
    now = store.now()
    sub.last_activity_at = sub.last_heartbeat_at = now
    pending = max(0, stream.next_id - 1 - sub.cursor)
    return _envelope(True, "STREAM_RESUMED", version=served, subscription=store.snapshot(sub, stream),
                     resumed_from=str(sub.cursor), replayed_available=pending)

def describe_stream(version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Return the published streaming event contract metadata."""
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    return _envelope(True, "CONTRACT", version=served, interface="streaming-events",
                     current_version=CONTRACT_VERSION, supported_versions=list(SUPPORTED_VERSIONS),
                     headers=dict(SSE_HEADERS),
                     event_fields={"id": "server-assigned monotonic decimal string",
                                   "event": "validated name, default message", "data": "strict JSON value",
                                   "retry": "integer milliseconds 0 to 300000, or null"},
                     subscription_fields=["id", "stream", "state", "cursor", "last_event_id", "buffer_size",
                                          "heartbeat_interval_seconds", "created_at", "last_activity_at",
                                          "pending_events", "backpressure"],
                     defaults={"buffer_size": DEFAULT_BUFFER_SIZE, "heartbeat_interval_seconds": DEFAULT_HEARTBEAT_SECONDS,
                               "last_event_id": None, "version": CONTRACT_VERSION},
                     limits={"min_buffer_size": MIN_BUFFER_SIZE, "max_buffer_size": MAX_BUFFER_SIZE,
                             "min_heartbeat_seconds": MIN_HEARTBEAT_SECONDS, "max_heartbeat_seconds": MAX_HEARTBEAT_SECONDS,
                             "min_retry_ms": MIN_RETRY_MS, "max_retry_ms": MAX_RETRY_MS, "history_limit": HISTORY_LIMIT},
                     resume_semantics="valid cursors span first_available_id - 1 through latest_id inclusive",
                     compatibility="additive within a major version; breaking changes bump the major")

def format_sse(frame: Any) -> str:
    """Render a frame as a single server-sent events block."""
    if not isinstance(frame, dict): raise ValueError("frame must be a mapping")
    event = frame.get("event", "message")
    if not isinstance(event, str) or not _EVENT_NAME.match(event): raise ValueError("event name is invalid")
    frame_id = frame.get("id")
    if not isinstance(frame_id, str) or not frame_id.isdigit(): raise ValueError("frame id must be a decimal string")
    if "data" not in frame: raise ValueError("frame data is required")
    lines = [f"id: {frame_id}", f"event: {event}", f"data: {_canonical_json(frame['data'])}"]
    retry = frame.get("retry")
    if retry is not None:
        if not _is_int(retry) or not MIN_RETRY_MS <= retry <= MAX_RETRY_MS:
            raise ValueError(f"retry must be an integer from {MIN_RETRY_MS} to {MAX_RETRY_MS}")
        lines.append(f"retry: {retry}")
    return "\n".join(lines) + "\n\n"
```

## Tests

### Input

```yaml
stream: orders.events
buffer_size: 2
heartbeat_interval_seconds: 10
```

### Expected

```yaml
opened: true
first_delivery: 2
heartbeat_event: heartbeat
resumed_cursor: "1"
```

```python
def _open(broker, stream="orders.events", **overrides):
    return open_stream(broker, {"stream": stream, **overrides})

def test_describe_open_and_validation():
    contract = describe_stream()
    assert contract["ok"] is True and contract["interface"] == "streaming-events"
    assert contract["headers"]["Content-Type"] == "text/event-stream"
    assert contract["limits"]["history_limit"] == HISTORY_LIMIT and contract["defaults"]["buffer_size"] == DEFAULT_BUFFER_SIZE
    assert describe_stream("2.0")["code"] == "UNSUPPORTED_VERSION" and describe_stream("1.4")["requested_version"] == "1.0"
    broker = StreamBroker(lambda: 100)
    opened = _open(broker)
    assert opened["ok"] is True and opened["code"] == "STREAM_OPENED"
    sub = opened["subscription"]
    assert sub["id"] == "sub-0001" and sub["state"] == "active" and sub["cursor"] == "0"
    assert sub["buffer_size"] == DEFAULT_BUFFER_SIZE and sub["heartbeat_interval_seconds"] == DEFAULT_HEARTBEAT_SECONDS
    assert opened["headers"] == SSE_HEADERS and sub["pending_events"] == 0 and sub["backpressure"] is False
    assert _open(broker)["subscription"]["id"] == "sub-0002"
    assert open_stream(broker, None)["code"] == "INVALID_REQUEST"
    assert _open(broker, stream="x")["code"] == "INVALID_REQUEST"
    assert _open(broker, stream="-bad-")["code"] == "INVALID_REQUEST"
    assert _open(broker, buffer_size=0)["code"] == "INVALID_REQUEST"
    assert _open(broker, buffer_size=257)["code"] == "INVALID_REQUEST"
    assert _open(broker, buffer_size=True)["code"] == "INVALID_REQUEST"
    assert _open(broker, heartbeat_interval_seconds=0)["code"] == "INVALID_REQUEST"
    assert _open(broker, heartbeat_interval_seconds=301)["code"] == "INVALID_REQUEST"
    assert _open(broker, unknown=1)["code"] == "INVALID_REQUEST"
    assert _open(broker, version="2.0")["code"] == "UNSUPPORTED_VERSION"
    assert _open(broker, last_event_id="1")["code"] == "INVALID_CURSOR"
    for bad_cursor in ("abc", "-1", "01", "", 5, "1" * 19):
        assert _open(broker, last_event_id=bad_cursor)["code"] == "INVALID_CURSOR", bad_cursor

def test_publish_order_pagination_and_backpressure():
    broker = StreamBroker(lambda: 500)
    opened = _open(broker, buffer_size=2)
    sub_id = opened["subscription"]["id"]
    first = broker.publish("orders.events", {"event": "order.created", "data": {"id": 1}, "retry": 1500})
    assert first["ok"] is True and first["code"] == "EVENT_PUBLISHED" and first["event"]["id"] == "1"
    second = broker.publish("orders.events", {"data": {"id": 2}})
    third = broker.publish("orders.events", {"data": {"id": 3}, "retry": 0})
    assert second["event"]["id"] == "2" and second["event"]["event"] == "message" and third["event"]["id"] == "3"
    snapshot = open_stream(broker, {"stream": "orders.events", "buffer_size": 2})["subscription"]
    assert snapshot["pending_events"] == 3 and snapshot["backpressure"] is True
    batch = next_events(broker, sub_id)
    assert batch["ok"] is True and batch["code"] == "EVENTS" and batch["heartbeat"] is False
    assert [frame["id"] for frame in batch["events"]] == ["1", "2"]
    assert batch["events"][0]["event"] == "order.created" and batch["events"][0]["retry"] == 1500
    assert batch["cursor"] == "2" and batch["pending_events"] == 1 and batch["backpressure"] is False
    rest = next_events(broker, sub_id, max_events=1)
    assert [frame["id"] for frame in rest["events"]] == ["3"] and rest["pending_events"] == 0
    assert next_events(broker, sub_id, max_events=2)["code"] == "NO_EVENTS"
    assert next_events(broker, sub_id, max_events=3)["code"] == "INVALID_REQUEST"
    assert next_events(broker, sub_id, max_events=0)["code"] == "INVALID_REQUEST"
    assert next_events(broker, sub_id, max_events=True)["code"] == "INVALID_REQUEST"
    for bad_frame in ({"event": "bad name", "data": 1}, {"event": "x"}, {"event": "ok", "data": {"x": float("nan")}},
                      {"event": "ok", "data": 1, "retry": -1}, {"event": "ok", "data": 1, "retry": 300001},
                      {"event": "ok", "data": 1, "retry": True}, {"id": "9", "data": 1}, "not-a-frame"):
        assert broker.publish("orders.events", bad_frame)["code"] == "INVALID_FRAME", bad_frame
    assert broker.publish("-bad-", {"data": 1})["code"] == "INVALID_REQUEST"
    assert broker.publish("orders.events", {"data": None})["event"]["data"] is None
    assert next_events(broker, "sub-9999")["code"] == "SUBSCRIPTION_NOT_FOUND"
    assert next_events(broker, None)["code"] == "SUBSCRIPTION_NOT_FOUND"
    assert next_events(broker, sub_id, version="2.0")["code"] == "UNSUPPORTED_VERSION"
    moved = next_events(broker, sub_id)
    assert [frame["id"] for frame in moved["events"]] == ["4"] and moved["events"][0]["data"] is None

def test_heartbeat_with_injected_clock():
    clock = [100]
    broker = StreamBroker(lambda: clock[0])
    sub_id = _open(broker, heartbeat_interval_seconds=10)["subscription"]["id"]
    idle = next_events(broker, sub_id)
    assert idle["code"] == "NO_EVENTS" and idle["heartbeat"] is False and idle["next_heartbeat_in_seconds"] == 10
    clock[0] = 109
    assert next_events(broker, sub_id)["next_heartbeat_in_seconds"] == 1
    clock[0] = 110
    beat = next_events(broker, sub_id)
    assert beat["ok"] is True and beat["code"] == "HEARTBEAT" and beat["heartbeat"] is True
    assert beat["events"] == [{"id": "0", "event": "heartbeat", "data": {"stream": "orders.events", "cursor": "0"}, "retry": None}]
    clock[0] = 111
    assert next_events(broker, sub_id)["next_heartbeat_in_seconds"] == 9
    broker.publish("orders.events", {"data": {"id": 1}})
    clock[0] = 112
    delivered = next_events(broker, sub_id)
    assert delivered["code"] == "EVENTS" and delivered["cursor"] == "1"
    clock[0] = 121
    assert next_events(broker, sub_id)["code"] == "NO_EVENTS"
    clock[0] = 122
    beat = next_events(broker, sub_id)
    assert beat["code"] == "HEARTBEAT" and beat["events"][0]["id"] == "1" and beat["events"][0]["data"]["cursor"] == "1"
    clock[0] = 50
    assert broker.now() == 122
    assert next_events(broker, sub_id)["next_heartbeat_in_seconds"] == 10
    for bad_clock in (lambda: -1, lambda: True, lambda: 1.5, lambda: "10"):
        try:
            StreamBroker(bad_clock).now()
        except ValueError:
            continue
        raise AssertionError("invalid clock readings must be rejected")
    try:
        StreamBroker(None)
    except TypeError:
        pass
    else:
        raise AssertionError("clock must be callable")

def test_resume_and_cursor_errors():
    clock = [10]
    broker = StreamBroker(lambda: clock[0])
    for index in range(1, 6):
        broker.publish("orders.events", {"data": {"index": index}})
    opened = _open(broker, buffer_size=2, last_event_id="2")
    sub = opened["subscription"]
    assert opened["code"] == "STREAM_OPENED" and sub["cursor"] == "2" and sub["pending_events"] == 3
    assert sub["last_event_id"] == "2" and sub["backpressure"] is True
    delivered = next_events(broker, sub["id"], max_events=1)
    assert [frame["id"] for frame in delivered["events"]] == ["3"]
    resumed = resume_stream(broker, sub["id"], "1", buffer_size=4, heartbeat_interval_seconds=30)
    assert resumed["ok"] is True and resumed["code"] == "STREAM_RESUMED"
    assert resumed["subscription"]["cursor"] == "1" and resumed["subscription"]["buffer_size"] == 4
    assert resumed["subscription"]["heartbeat_interval_seconds"] == 30
    assert resumed["replayed_available"] == 4 and resumed["resumed_from"] == "1"
    replay = next_events(broker, sub["id"])
    assert [frame["id"] for frame in replay["events"]] == ["2", "3", "4", "5"] and replay["pending_events"] == 0
    clock[0] = 39
    assert next_events(broker, sub["id"])["next_heartbeat_in_seconds"] == 1
    clock[0] = 40
    assert next_events(broker, sub["id"])["code"] == "HEARTBEAT"
    future = resume_stream(broker, sub["id"], "6")
    assert future["ok"] is False and future["code"] == "INVALID_CURSOR"
    assert future["diagnostics"]["latest_id"] == "5" and future["diagnostics"]["resume_from"] == "0"
    for bad_cursor in ("abc", "-2", "02", "", None, 3):
        assert resume_stream(broker, sub["id"], bad_cursor)["code"] == "INVALID_CURSOR", bad_cursor
    assert resume_stream(broker, sub["id"], "1", buffer_size=0)["code"] == "INVALID_REQUEST"
    assert resume_stream(broker, sub["id"], "1", buffer_size=257)["code"] == "INVALID_REQUEST"
    assert resume_stream(broker, sub["id"], "1", heartbeat_interval_seconds=301)["code"] == "INVALID_REQUEST"
    assert resume_stream(broker, sub["id"], "1", version="2.0")["code"] == "UNSUPPORTED_VERSION"
    assert resume_stream(broker, "sub-9999", "1")["code"] == "SUBSCRIPTION_NOT_FOUND"
    assert resume_stream(broker, sub["id"], "5")["subscription"]["cursor"] == "5"
    fresh = _open(broker, last_event_id="0")["subscription"]
    assert fresh["cursor"] == "0" and fresh["pending_events"] == 5
    default_open = _open(broker)["subscription"]
    assert default_open["cursor"] == "0"

def test_history_eviction_copy_and_sse_format():
    clock = [1]
    broker = StreamBroker(lambda: clock[0])
    sub_id = _open(broker, buffer_size=4)["subscription"]["id"]
    for index in range(HISTORY_LIMIT + 3):
        published = broker.publish("orders.events", {"data": {"index": index}})
    assert published["latest_id"] == str(HISTORY_LIMIT + 3)
    assert published["first_available_id"] == "4" and published["history_size"] == HISTORY_LIMIT
    expired = next_events(broker, sub_id)
    assert expired["ok"] is False and expired["code"] == "CURSOR_EXPIRED"
    assert expired["diagnostics"]["resume_from"] == "3" and expired["diagnostics"]["first_available_id"] == "4"
    assert _open(broker, last_event_id="0")["code"] == "CURSOR_EXPIRED"
    assert _open(broker, last_event_id="3")["subscription"]["pending_events"] == HISTORY_LIMIT + 0
    resumed = resume_stream(broker, sub_id, "3", buffer_size=4)
    assert resumed["ok"] is True and resumed["replayed_available"] == HISTORY_LIMIT
    chunk = next_events(broker, sub_id)
    assert [frame["id"] for frame in chunk["events"]] == ["4", "5", "6", "7"]
    assert chunk["events"][0]["data"] == {"index": 3}
    chunk["events"][0]["data"]["index"] = 999
    again = next_events(broker, sub_id, max_events=1)
    assert again["events"][0]["data"] == {"index": 7}
    resumed_again = resume_stream(broker, sub_id, "3")
    fresh = next_events(broker, sub_id, max_events=1)
    assert fresh["events"][0]["data"] == {"index": 3}
    frame = {"id": "7", "event": "order.created", "data": {"id": 7, "note": "line1\nline2"}, "retry": 1500}
    rendered = format_sse(frame)
    assert rendered.startswith("id: 7\nevent: order.created\n")
    assert rendered.endswith("\n\n") and "retry: 1500" in rendered
    assert rendered.count("\n\n") == 1 and '"note":"line1\\nline2"' in rendered
    assert format_sse({"id": "8", "data": None}) == 'id: 8\nevent: message\ndata: null\n\n'
    for bad_frame in (None, {"data": 1}, {"id": "x", "data": 1}, {"id": "1"}, {"id": "1", "data": 1, "event": "bad name"},
                      {"id": "1", "data": 1, "retry": -1}, {"id": "1", "data": float("nan")}):
        try:
            format_sse(bad_frame)
        except ValueError:
            continue
        raise AssertionError(f"expected ValueError for {bad_frame!r}")
```

## Examples

### Example 1: Open, Publish, and Deliver with Backpressure

```python
CLOCK = [1_700_000_000]
broker = StreamBroker(lambda: CLOCK[0])
opened = open_stream(broker, {"stream": "orders.events", "buffer_size": 2, "heartbeat_interval_seconds": 10})
sub_id = opened["subscription"]["id"]
print("opened", opened["code"], sub_id, "headers", opened["headers"]["Content-Type"])
broker.publish("orders.events", {"event": "order.created", "data": {"id": 101}, "retry": 2000})
broker.publish("orders.events", {"event": "order.paid", "data": {"id": 101}})
broker.publish("orders.events", {"event": "order.shipped", "data": {"id": 101}})
first = next_events(broker, sub_id)
print("delivered", [frame["id"] for frame in first["events"]], "pending", first["pending_events"])
second = next_events(broker, sub_id)
print("next", [frame["id"] for frame in second["events"]], "cursor", second["cursor"])
assert first["backpressure"] is False and first["pending_events"] == 1
# opened STREAM_OPENED sub-0001 headers text/event-stream
# delivered ['1', '2'] pending 1
# next ['3'] cursor 3
```

### Example 2: Heartbeat, Resume, and SSE Rendering

```python
CLOCK[0] += 10
beat = next_events(broker, sub_id)
assert beat["code"] == "HEARTBEAT" and beat["heartbeat"] is True
print("heartbeat", beat["events"][0]["event"], "cursor", beat["events"][0]["id"])
resumed = resume_stream(broker, sub_id, "1", buffer_size=4)
assert resumed["ok"] is True and resumed["subscription"]["cursor"] == "1"
print("resumed", resumed["code"], "available", resumed["replayed_available"])
replay = next_events(broker, sub_id)
frame = replay["events"][0]
print(format_sse(frame).strip().replace("\n", " | "))
# heartbeat heartbeat cursor 3
# resumed STREAM_RESUMED available 2
# id: 2 | event: order.paid | data: {"id":101}
```

## Conformance

A producer conforms when it publishes only validated frames through
`StreamBroker.publish`, lets the broker own frame ids, and treats frame `data`
as strict JSON. A subscriber conforms when it opens with `open_stream`, consumes
at most its buffer size through `next_events`, stores the last delivered frame
id as its cursor, resets with `resume_stream` on reconnect or after
`CURSOR_EXPIRED`, and treats `INVALID_CURSOR`, `INVALID_REQUEST` and
`UNSUPPORTED_VERSION` as non-retryable. A heartbeat is conforming only when it
arises from injected clock time with no pending events.

## Failure Modes

| Failure | Result | Code | Caller action | Producer action |
|---------|--------|------|---------------|-----------------|
| Malformed request or stream id | Nothing created | `INVALID_REQUEST` | Fix subscription fields | Validate before allocating |
| Unsupported version | Nothing created | `UNSUPPORTED_VERSION` | Request a published major | Publish supported majors |
| Malformed or future cursor | Subscription unchanged | `INVALID_CURSOR` | Use a retained frame id | Report latest id and resume point |
| Cursor behind history | Subscription unchanged | `CURSOR_EXPIRED` | Resume from `resume_from` | Report first available id |
| Invalid frame or retry | Frame not stored | `INVALID_FRAME` | Send valid event, data, retry | Reject before assigning id |
| max_events over buffer | No events consumed | `INVALID_REQUEST` | Request 1 to `buffer_size` | Enforce bounded delivery |
| Unknown subscription | No events | `SUBSCRIPTION_NOT_FOUND` | Re-open the stream | Never fabricate a subscription |
| Idle before interval | Empty events list | `NO_EVENTS` | Wait the countdown or poll again | Advance only via injected clock |
| Backward clock reading | Timers unchanged | none | Keep monotonic clocks | Clamp to highest reading |
| History beyond 1024 frames | Oldest frames evicted | none | Resume from a retained id | Track `first_available_id` |

## Quick Reference

```python
clock = [1_700_000_000]
broker = StreamBroker(lambda: clock[0])
describe_stream()
opened = open_stream(broker, {"stream": "orders.events", "buffer_size": 4, "last_event_id": "0"})
broker.publish("orders.events", {"event": "order.created", "data": {"id": 1}, "retry": 1500})
batch = next_events(broker, opened["subscription"]["id"], max_events=2)
resume_stream(broker, opened["subscription"]["id"], "0")
format_sse({"id": "1", "event": "order.created", "data": {"id": 1}})
```

Bounds: stream id 3 to 64 chars, buffer 1 to 256 (default 16), heartbeat 1 to
300 seconds (default 15), retry 0 to 300000 ms, history 1024 frames.

## Related Modules

- [Paginated Search Interface](./interface.mam) — request/response sibling for
  cursor pagination and version negotiation.
- [Batch Operations Interface](./batch.mam) — async job sibling with injected
  clock state and structured status envelopes.
- [Command Execution Interface](./command.mam) — long-running command sibling
  with idempotent request ids.
- [Interface system composition](../system.mam) — root module and manifest.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Interface templates](../../../templates/interface/)
- [WHATWG Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
