---
# MAM Metadata
id: example-command-interface
name: Command Execution Interface
version: 2.0.0
type: interface

author: MAM Team

description: >
  A versioned long-running command contract with request-id idempotency,
  command registry descriptions, queued, running, succeeded, failed and
  cancelled states driven by an injected clock, structured result and error
  envelopes, reasoned cancellation and version negotiation.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interface
  - command
  - rpc

dependencies: []

capabilities:
  - execute_command
  - command_status
  - cancel_command
  - describe_commands

permissions:
  filesystem:
    - read
---

# Command Execution Interface

## Purpose

Remote commands can run for seconds and clients retry. This `interface`
publishes a versioned long-running command contract built around an idempotent
request envelope: `request_id`, registered `command`, validated `parameters`
and optional `metadata`. Executing a command validates parameters against the
command registry, fingerprints `command + parameters`, records the outcome once
and returns a deterministic command id. Replaying the same `request_id` with
the same fingerprint returns the existing command instead of re-executing;
reusing it with a different fingerprint returns `IDEMPOTENCY_CONFLICT`.

State is derived from the injected integer clock. A command is `queued` until
`started_at`, `running` until `finish_at`, then `succeeded` or `failed` from
its recorded outcome; cancellation while `queued` or `running` makes it
`cancelled` with a required reason. Results are exposed only after success and
structured errors only after failure. Built-in commands cover text, math and
hashing; the registry can register more pure offline commands, and
`describe_commands` publishes their parameters, queue delay and duration.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| request_id | string | Yes | Idempotency key, 8 to 128 ASCII chars with `. _ : -` separators |
| command | string | Yes | Registered command name such as `math.sum` |
| parameters | object | No | Command parameters, validated against the registry, default `{}` |
| metadata | object | No | Up to 16 JSON keys with at most 2048 canonical bytes |
| version | string | No | Requested contract version, defaults to `1.0` |
| command_id | string | Yes | Returned id of the form `cmd-000001` for status and cancel |
| reason | string | Yes | Cancellation reason for `cancel_command`, 1 to 200 trimmed chars |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `True` only when the requested operation reached its goal |
| code | string | Stable code such as `COMMAND_ACCEPTED`, `COMMAND_REPLAYED` or `COMMAND_CANCELLED` |
| contract | string | Contract version that produced the envelope |
| requested_version | string | Negotiated version used to serve the call |
| errors | list | Ordered validation or state messages, empty on success |
| replayed | boolean | True when `execute_command` returned an existing request_id record |
| command | object | Deterministic snapshot, absent on validation, conflict or unknown id errors |
| command.state | string | `queued`, `running`, `succeeded`, `failed` or `cancelled` |
| command.state_description | string | Fixed sentence describing the current state |
| command.result | object | Recorded result when state is `succeeded`, otherwise null |
| command.error | object | `code` and `message` when state is `failed`, otherwise null |
| command.cancellation | object | `reason` and clock second, or null when not cancelled |

## Capabilities

### execute_command

Validate the envelope, command name, parameters and metadata, compute the
request fingerprint and either replay an existing `request_id` with the same
fingerprint or execute the pure handler once and enqueue a new command. A
handler failure is recorded as the command outcome rather than raising.

### command_status

Return the deterministic snapshot for a command id at the current injected
clock reading: derived state, fixed description, schedule timestamps, result or
error, cancellation details and fingerprint. Reading never changes a command.

### cancel_command

Cancel a `queued` or `running` command with a required trimmed reason, stamping
`cancelled_at` and a `cancellation` object. Terminal commands return
`COMMAND_ALREADY_TERMINAL` with the snapshot and stay unchanged.

### describe_commands

Return the contract metadata and registered command descriptions, optionally
filtered to one command: name, description, required and optional parameters,
queue delay and duration, plus states, transitions, defaults, limits and the
compatibility promise.

## Rules

- Execute envelopes allow only `request_id`, `command`, `parameters`,
  `metadata` and `version`; unknown fields are validation errors.
- `request_id` is 8 to 128 ASCII letters, digits or `. _ : -`, starts and ends
  alphanumeric and never repeats a separator. It identifies one logical
  request forever; a matching fingerprint replays, a mismatch returns
  `IDEMPOTENCY_CONFLICT`.
- Fingerprints are SHA-256 over canonical JSON of the command name and
  normalized parameters; metadata is excluded so annotations may vary.
- Parameters must be a mapping that passes the registered command validator:
  no unknown keys, all required keys present, strict types. Numbers reject
  booleans, non-finite values and magnitudes above `1e12`.
- Built-in commands are `data.hash` (`text`, optional `algorithm` sha256 or
  sha512), `math.divide` (`numerator`, `denominator`; zero fails at runtime),
  `math.sum` (`values`: 1 to 1000 finite numbers), `text.count` (`text`,
  `needle`) and `text.normalize` (`text`).
- Command ids are deterministic `cmd-` plus six or more digits. Timestamps are
  `started_at = created_at + queue_delay_seconds` and `finish_at = started_at
  + duration_seconds`; state is derived from `now` at each read.
- A command is cancellable only while derived state is `queued` or `running`.
  Cancellation preserves recorded outcome internally but exposes no result or
  error. Terminal states (`succeeded`, `failed`, `cancelled`) never change.
- `describe_commands` accepts an optional command filter; an unknown filter
  returns `COMMAND_NOT_FOUND`. Unsupported or malformed versions return
  `UNSUPPORTED_VERSION`.
- `register` validates descriptors at setup time and raises `ValueError` for
  bad names, duplicates, invalid bounds or missing fields; it is registry
  setup, not a caller capability.
- The injected clock returns a non-negative integer and is clamped to the
  highest observed reading so backward jumps never move command states.
- Responses are detached copies; mutating one never changes stored parameters,
  metadata, results or errors. No network, filesystem writes or wall-clock
  APIs are used.

## Workflow

```mermaid
flowchart TD
    A[execute_command] --> B{version, envelope and parameters valid}
    B -->|no| X[INVALID_REQUEST or UNSUPPORTED_VERSION]
    B -->|yes| C[compute request fingerprint]
    C --> D{request_id already known}
    D -->|different fingerprint| E[IDEMPOTENCY_CONFLICT]
    D -->|same fingerprint| F[return COMMAND_REPLAYED with snapshot]
    D -->|new| G[run handler once and record outcome]
    G --> H[create command with queued state and schedule]
    H --> I[return COMMAND_ACCEPTED]
    H --> J[command_status derives state from clock]
    J --> K[queued before started_at]
    J --> L[running between started_at and finish_at]
    J --> M[succeeded or failed at finish_at]
    H --> N[cancel_command while queued or running]
    K --> N
    L --> N
    N --> O[state cancelled with reason]
    M --> P[cancel_command returns COMMAND_ALREADY_TERMINAL]
    J --> Q[describe_commands returns registry metadata]
```

## Python

```python
from __future__ import annotations
import copy
import hashlib
import json
import math
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple

CONTRACT_VERSION = "1.0"
SUPPORTED_VERSIONS = ("1.0",)
STATE_QUEUED, STATE_RUNNING, STATE_SUCCEEDED = "queued", "running", "succeeded"
STATE_FAILED, STATE_CANCELLED = "failed", "cancelled"
ALL_STATES = (STATE_QUEUED, STATE_RUNNING, STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED)
TERMINAL_STATES = frozenset({STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED})
TRANSITIONS = {STATE_QUEUED: [STATE_RUNNING, STATE_CANCELLED],
               STATE_RUNNING: [STATE_SUCCEEDED, STATE_FAILED, STATE_CANCELLED],
               STATE_SUCCEEDED: [], STATE_FAILED: [], STATE_CANCELLED: []}
STATE_DESCRIPTIONS = {"queued": "Command accepted and waiting to start.",
                      "running": "Command is executing.",
                      "succeeded": "Command completed successfully.",
                      "failed": "Command completed with an error.",
                      "cancelled": "Command was cancelled before completion."}
EXECUTE_FIELDS = frozenset({"request_id", "command", "parameters", "metadata", "version"})
SEPARATORS = frozenset("._:-")
MAX_METADATA_KEYS, MAX_METADATA_BYTES, MAX_REASON_LENGTH = 16, 2048, 200
MAX_NUMBER_MAGNITUDE = 1e12
_META_KEY = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
_COMMAND_NAME = re.compile(r"^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$")
_COMMAND_ID = re.compile(r"^cmd-[0-9]{6,}$")

class CommandExecutionError(ValueError):
    """Raised by a command handler for a deterministic runtime failure."""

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

def _negotiate_version(requested: Any) -> Tuple[Optional[str], List[str]]:
    if not isinstance(requested, str) or not requested.strip(): return None, ["version must be a non-empty string"]
    try: major = int(requested.strip().split(".")[0])
    except ValueError: return None, [f"malformed version {requested!r}"]
    served = next((v for v in SUPPORTED_VERSIONS if int(v.split(".")[0]) == major), None)
    return (served, []) if served else (None, [f"unsupported major version {major}"])

def _validate_token(value: Any, label: str, min_len: int, max_len: int) -> List[str]:
    """Validate a request id with dot, underscore, colon and dash separators."""
    if not isinstance(value, str): return [f"{label} must be a string"]
    if not min_len <= len(value) <= max_len: return [f"{label} must be between {min_len} and {max_len} characters"]
    errors = []
    if any(not ((c.isascii() and c.isalnum()) or c in SEPARATORS) for c in value):
        errors.append(f"{label} allows only ASCII letters, digits, and . _ : -")
    if value[0] in SEPARATORS or value[-1] in SEPARATORS: errors.append(f"{label} must start and end with a letter or digit")
    if any(a in SEPARATORS and b in SEPARATORS for a, b in zip(value, value[1:])):
        errors.append(f"{label} must not contain consecutive separators")
    return errors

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

def _envelope(ok: bool, code: str, errors: Optional[List[str]] = None,
              version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    """Build the response envelope shared by every capability."""
    payload = {"ok": ok, "code": code, "contract": CONTRACT_VERSION,
               "requested_version": version, "errors": list(errors or [])}
    payload.update(extra)
    return payload

def _fail(code: str, message: str, version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    return _envelope(False, code, [message], version, **extra)

def _text_field(min_len: int = 0, max_len: int = 10000) -> Callable[[Any], Tuple[Optional[str], Any]]:
    def validate(value: Any) -> Tuple[Optional[str], Any]:
        if not isinstance(value, str): return "text must be a string", None
        if not min_len <= len(value) <= max_len: return f"text must be {min_len} to {max_len} characters", None
        return None, value
    return validate

def _needle_field(value: Any) -> Tuple[Optional[str], Any]:
    if not isinstance(value, str) or not 1 <= len(value) <= 64: return "needle must be 1 to 64 characters", None
    return None, value

def _number_field(label: str) -> Callable[[Any], Tuple[Optional[str], Any]]:
    def validate(value: Any) -> Tuple[Optional[str], Any]:
        if isinstance(value, bool) or not isinstance(value, (int, float)): return f"{label} must be a number", None
        if not math.isfinite(value): return f"{label} must be finite", None
        if abs(value) > MAX_NUMBER_MAGNITUDE: return f"{label} must have magnitude at most 1e12", None
        return None, value
    return validate

def _values_field(value: Any) -> Tuple[Optional[str], Any]:
    if not isinstance(value, list) or not 1 <= len(value) <= 1000:
        return "values must be a list of 1 to 1000 numbers", None
    cleaned = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, (int, float)) or not math.isfinite(item):
            return "values must contain only finite numbers", None
        if abs(item) > MAX_NUMBER_MAGNITUDE: return "values entries must have magnitude at most 1e12", None
        cleaned.append(item)
    return None, cleaned

def _algorithm_field(value: Any) -> Tuple[Optional[str], Any]:
    if value not in ("sha256", "sha512"): return "algorithm must be sha256 or sha512", None
    return None, value

@dataclass
class CommandSpec:
    """Descriptor for one pure offline command in the registry."""
    name: str
    description: str
    fields: Dict[str, Callable[[Any], Tuple[Optional[str], Any]]]
    required: Tuple[str, ...]
    handler: Callable[[Dict[str, Any]], Dict[str, Any]]
    queue_delay_seconds: int = 1
    duration_seconds: int = 2

@dataclass
class CommandRecord:
    id: str
    request_id: str
    command: str
    parameters: Dict[str, Any]
    metadata: Dict[str, Any]
    fingerprint: str
    created_at: int
    started_at: int
    finish_at: int
    outcome: str
    result: Optional[Dict[str, Any]] = None
    error: Optional[Dict[str, str]] = None
    cancelled_at: Optional[int] = None
    cancellation_reason: Optional[str] = None

def _builtin_specs() -> List[CommandSpec]:
    def normalize(params: Dict[str, Any]) -> Dict[str, Any]:
        words = params["text"].split()
        return {"text": " ".join(words), "words": len(words), "original_length": len(params["text"])}
    def count(params: Dict[str, Any]) -> Dict[str, Any]:
        return {"count": params["text"].count(params["needle"]), "needle": params["needle"]}
    def total(params: Dict[str, Any]) -> Dict[str, Any]:
        return {"sum": sum(params["values"]), "count": len(params["values"])}
    def divide(params: Dict[str, Any]) -> Dict[str, Any]:
        if params["denominator"] == 0: raise CommandExecutionError("division by zero")
        return {"value": round(params["numerator"] / params["denominator"], 6)}
    def digest(params: Dict[str, Any]) -> Dict[str, Any]:
        algorithm = params.get("algorithm", "sha256")
        return {"algorithm": algorithm, "digest": hashlib.new(algorithm, params["text"].encode("utf-8")).hexdigest()}
    return [
        CommandSpec("data.hash", "Hash UTF-8 text with sha256 or sha512.", {"text": _text_field(1, 10000), "algorithm": _algorithm_field}, ("text",), digest, 1, 1),
        CommandSpec("math.divide", "Divide two finite numbers, failing on zero divisor.", {"numerator": _number_field("numerator"), "denominator": _number_field("denominator")}, ("numerator", "denominator"), divide, 1, 3),
        CommandSpec("math.sum", "Sum 1 to 1000 finite numbers.", {"values": _values_field}, ("values",), total, 1, 3),
        CommandSpec("text.count", "Count non-overlapping occurrences of a needle.", {"text": _text_field(0, 10000), "needle": _needle_field}, ("text", "needle"), count, 1, 2),
        CommandSpec("text.normalize", "Collapse whitespace and report word statistics.", {"text": _text_field(1, 10000)}, ("text",), normalize, 1, 2),
    ]

def _validate_parameters(parameters: Any, spec: CommandSpec) -> Tuple[List[str], Dict[str, Any]]:
    if not isinstance(parameters, dict): return ["parameters must be a mapping"], {}
    errors = [f"unknown parameter {key!r}" for key in sorted(set(parameters) - set(spec.fields))]
    errors.extend(f"missing required parameter {key!r}" for key in spec.required if key not in parameters)
    cleaned: Dict[str, Any] = {}
    for key, value in parameters.items():
        if key not in spec.fields: continue
        error, normalized = spec.fields[key](value)
        if error: errors.append(error)
        else: cleaned[key] = normalized
    return errors, cleaned

def _describe_spec(spec: CommandSpec) -> Dict[str, Any]:
    return {"name": spec.name, "description": spec.description,
            "parameters": {"required": list(spec.required),
                           "optional": sorted(set(spec.fields) - set(spec.required))},
            "queue_delay_seconds": spec.queue_delay_seconds, "duration_seconds": spec.duration_seconds}

class CommandRegistry:
    """In-memory command registry and store driven by an injected integer clock."""

    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be a zero-argument callable")
        self._clock, self._last_now = clock, 0
        self._commands: Dict[str, CommandSpec] = {}
        self._records: Dict[str, CommandRecord] = {}
        self._by_request: Dict[str, CommandRecord] = {}
        self._next_id = 1
        for spec in _builtin_specs(): self.register(spec)

    def now(self) -> int:
        raw = self._clock()
        if not _is_int(raw) or raw < 0: raise ValueError("clock must return a non-negative integer")
        self._last_now = max(self._last_now, raw)
        return self._last_now

    def size(self) -> int:
        return len(self._records)

    def register(self, spec: Any) -> None:
        """Register a command descriptor; raises ValueError when the spec is invalid."""
        if not isinstance(spec, CommandSpec): raise ValueError("spec must be a CommandSpec")
        errors = []
        if not isinstance(spec.name, str) or len(spec.name) > 64 or not _COMMAND_NAME.match(spec.name):
            errors.append("name must be lowercase dot-separated segments of letters, digits and dashes")
        elif spec.name in self._commands:
            errors.append(f"command {spec.name!r} is already registered")
        if not isinstance(spec.description, str) or not spec.description.strip() or len(spec.description) > 200:
            errors.append("description must be 1 to 200 characters")
        if not isinstance(spec.fields, dict) or not spec.fields or any(not callable(v) for v in spec.fields.values()):
            errors.append("fields must be a non-empty mapping of validators")
        if not isinstance(spec.required, tuple) or any(key not in spec.fields for key in spec.required):
            errors.append("required must be a tuple of parameter names present in fields")
        if not callable(spec.handler): errors.append("handler must be callable")
        if not _is_int(spec.queue_delay_seconds) or not 0 <= spec.queue_delay_seconds <= 60:
            errors.append("queue_delay_seconds must be an integer from 0 to 60")
        if not _is_int(spec.duration_seconds) or not 0 <= spec.duration_seconds <= 3600:
            errors.append("duration_seconds must be an integer from 0 to 3600")
        if errors: raise ValueError("; ".join(errors))
        self._commands[spec.name] = spec

    @staticmethod
    def state_at(record: CommandRecord, now: int) -> str:
        if record.cancelled_at is not None: return STATE_CANCELLED
        if now < record.started_at: return STATE_QUEUED
        if now < record.finish_at: return STATE_RUNNING
        return record.outcome

    @classmethod
    def snapshot(cls, record: CommandRecord, now: int) -> Dict[str, Any]:
        """Return a detached snapshot whose state is derived from the clock."""
        state = cls.state_at(record, now)
        finished = record.cancelled_at if state == STATE_CANCELLED else (record.finish_at if state in (STATE_SUCCEEDED, STATE_FAILED) else None)
        cancellation = ({"reason": record.cancellation_reason, "at": record.cancelled_at}
                        if record.cancelled_at is not None else None)
        return {"id": record.id, "request_id": record.request_id, "command": record.command,
                "state": state, "state_description": STATE_DESCRIPTIONS[state],
                "parameters": copy.deepcopy(record.parameters), "metadata": copy.deepcopy(record.metadata),
                "fingerprint": record.fingerprint, "created_at": record.created_at,
                "started_at": record.started_at, "finish_at": record.finish_at, "finished_at": finished,
                "result": copy.deepcopy(record.result) if state == STATE_SUCCEEDED else None,
                "error": copy.deepcopy(record.error) if state == STATE_FAILED else None,
                "cancellation": cancellation}

def _require_registry(registry: Any) -> CommandRegistry:
    if not isinstance(registry, CommandRegistry): raise TypeError("registry must be a CommandRegistry")
    return registry

def _find_command(registry: CommandRegistry, command_id: Any, version: str) -> Tuple[Optional[CommandRecord], Optional[Dict[str, Any]]]:
    if not isinstance(command_id, str) or not _COMMAND_ID.match(command_id):
        return None, _fail("INVALID_REQUEST", f"command_id {command_id!r} must match cmd- followed by at least 6 digits", version)
    record = registry._records.get(command_id)
    if record is None:
        return None, _fail("COMMAND_NOT_FOUND", f"no command exists with id {command_id!r}", version,
                           diagnostics={"command_id": command_id})
    return record, None

def execute_command(registry: CommandRegistry, request: Any) -> Dict[str, Any]:
    """Validate a command request, replay a known request_id or execute once."""
    store = _require_registry(registry)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": request.get("version")})
    errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - EXECUTE_FIELDS)]
    request_id = request.get("request_id")
    errors.extend(_validate_token(request_id, "request_id", 8, 128))
    command_name = request.get("command")
    spec = store._commands.get(command_name) if isinstance(command_name, str) else None
    if not isinstance(command_name, str) or not command_name:
        errors.append("command must be a non-empty string")
    elif spec is None:
        errors.append(f"unknown command {command_name!r}")
    normalized_params: Dict[str, Any] = {}
    if spec is not None:
        param_errors, normalized_params = _validate_parameters(request.get("parameters", {}), spec)
        errors.extend(param_errors)
    metadata_errors, metadata = _validate_metadata(request.get("metadata"))
    errors.extend(metadata_errors)
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"request_id": request_id if isinstance(request_id, str) else None,
                                      "command": command_name if isinstance(command_name, str) else None})
    assert isinstance(request_id, str) and spec is not None
    canonical_params = _normalise_json(normalized_params)
    material = {"command": spec.name, "parameters": canonical_params}
    fingerprint = hashlib.sha256(_canonical_json(material).encode("utf-8")).hexdigest()
    existing = store._by_request.get(request_id)
    if existing is not None:
        if existing.fingerprint != fingerprint:
            return _fail("IDEMPOTENCY_CONFLICT", f"request_id {request_id!r} is bound to a different command request", served,
                         diagnostics={"request_id": request_id, "command_id": existing.id, "fingerprint": fingerprint})
        return _envelope(True, "COMMAND_REPLAYED", version=served, replayed=True,
                         command=store.snapshot(existing, store.now()))
    outcome, result, failure = STATE_SUCCEEDED, None, None
    try:
        result = _normalise_json(spec.handler(canonical_params))
    except CommandExecutionError as exc:
        outcome, failure = STATE_FAILED, {"code": "COMMAND_FAILED", "message": str(exc)}
    except Exception as exc:
        outcome, failure = STATE_FAILED, {"code": "COMMAND_FAILED", "message": f"{type(exc).__name__}: {exc}"}
    now = store.now()
    record = CommandRecord(id=f"cmd-{store._next_id:06d}", request_id=request_id, command=spec.name,
                           parameters=canonical_params, metadata=metadata, fingerprint=fingerprint,
                           created_at=now, started_at=now + spec.queue_delay_seconds,
                           finish_at=now + spec.queue_delay_seconds + spec.duration_seconds,
                           outcome=outcome, result=result, error=failure)
    store._next_id += 1
    store._records[record.id] = record
    store._by_request[request_id] = record
    return _envelope(True, "COMMAND_ACCEPTED", version=served, replayed=False, command=store.snapshot(record, now))

def command_status(registry: CommandRegistry, command_id: Any,
                   version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Return the clock-derived snapshot for one command id."""
    store = _require_registry(registry)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    record, failure = _find_command(store, command_id, served)
    if failure is not None: return failure
    assert record is not None
    return _envelope(True, "COMMAND_FOUND", version=served, command=store.snapshot(record, store.now()))

def cancel_command(registry: CommandRegistry, command_id: Any, reason: Any,
                   version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Cancel a queued or running command with a required trimmed reason."""
    store = _require_registry(registry)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    record, failure = _find_command(store, command_id, served)
    if failure is not None: return failure
    assert record is not None
    errors = []
    cleaned_reason: Optional[str] = None
    if not isinstance(reason, str): errors.append("reason must be a string")
    elif not reason.strip(): errors.append("reason must be a non-empty string")
    elif len(reason.strip()) > MAX_REASON_LENGTH: errors.append(f"reason allows at most {MAX_REASON_LENGTH} characters")
    else: cleaned_reason = reason.strip()
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"command_id": record.id, "state": store.state_at(record, store.now())})
    now = store.now()
    state = store.state_at(record, now)
    if state in TERMINAL_STATES:
        return _fail("COMMAND_ALREADY_TERMINAL", f"cannot cancel a command in terminal state {state}", served,
                     command=store.snapshot(record, now),
                     diagnostics={"command_id": record.id, "state": state})
    record.cancelled_at, record.cancellation_reason = now, cleaned_reason
    return _envelope(True, "COMMAND_CANCELLED", version=served, previous_state=state,
                     command=store.snapshot(record, now))

def describe_commands(version: Any = CONTRACT_VERSION, command: Any = None) -> Dict[str, Any]:
    """Return contract metadata and registered command descriptions."""
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    if command is None:
        registry_check = CommandRegistry(lambda: 0)
        specs = [registry_check._commands[name] for name in sorted(registry_check._commands)]
    else:
        registry_check = CommandRegistry(lambda: 0)
        if not isinstance(command, str) or command not in registry_check._commands:
            return _fail("COMMAND_NOT_FOUND", f"unknown command {command!r}", served,
                         diagnostics={"command": command if isinstance(command, str) else None})
        specs = [registry_check._commands[command]]
    assert specs is not None
    return _envelope(True, "CONTRACT", version=served, interface="command-execution",
                     current_version=CONTRACT_VERSION, supported_versions=list(SUPPORTED_VERSIONS),
                     states=list(ALL_STATES), terminal_states=sorted(TERMINAL_STATES),
                     transitions=copy.deepcopy(TRANSITIONS), state_descriptions=dict(STATE_DESCRIPTIONS),
                     defaults={"parameters": {}, "metadata": {}, "version": CONTRACT_VERSION},
                     limits={"request_id_min": 8, "request_id_max": 128, "max_metadata_keys": MAX_METADATA_KEYS,
                             "max_metadata_bytes": MAX_METADATA_BYTES, "max_reason_length": MAX_REASON_LENGTH,
                             "queue_delay_seconds_max": 60, "duration_seconds_max": 3600},
                     commands=[_describe_spec(spec) for spec in specs],
                     compatibility="additive within a major version; breaking changes bump the major")
```

## Tests

### Input

```yaml
request_id: req-2026-0001
command: math.sum
parameters: {values: [1, 2, 3]}
metadata: {owner: analytics}
```

### Expected

```yaml
accepted: true
initial_state: queued
final_state: succeeded
result: {sum: 6, count: 3}
```

```python
def _request(request_id="req-2026-0001", command="math.sum", parameters=None, **extra):
    return {"request_id": request_id, "command": command,
            "parameters": {"values": [1, 2, 3]} if parameters is None else parameters, **extra}

def test_describe_commands_and_registry():
    contract = describe_commands()
    assert contract["ok"] is True and contract["interface"] == "command-execution"
    names = [entry["name"] for entry in contract["commands"]]
    assert names == ["data.hash", "math.divide", "math.sum", "text.count", "text.normalize"]
    summary = next(entry for entry in contract["commands"] if entry["name"] == "math.sum")
    assert summary["parameters"] == {"required": ["values"], "optional": []}
    assert summary["queue_delay_seconds"] == 1 and summary["duration_seconds"] == 3
    hashed = describe_commands(command="data.hash")["commands"]
    assert len(hashed) == 1 and hashed[0]["parameters"]["optional"] == ["algorithm"]
    assert describe_commands(command="nope")["code"] == "COMMAND_NOT_FOUND"
    assert describe_commands("2.0")["code"] == "UNSUPPORTED_VERSION"
    assert describe_commands("1.4")["requested_version"] == "1.0"
    assert contract["states"] == list(ALL_STATES) and contract["terminal_states"] == sorted(TERMINAL_STATES)
    assert contract["transitions"]["queued"] == ["running", "cancelled"]

def test_execute_state_machine_and_status():
    clock = [100]
    registry = CommandRegistry(lambda: clock[0])
    accepted = execute_command(registry, _request(metadata={"owner": "analytics"}))
    assert accepted["ok"] is True and accepted["code"] == "COMMAND_ACCEPTED" and accepted["replayed"] is False
    command = accepted["command"]
    assert command["id"] == "cmd-000001" and command["state"] == "queued"
    assert command["state_description"] == "Command accepted and waiting to start."
    assert command["created_at"] == 100 and command["started_at"] == 101 and command["finish_at"] == 104
    assert command["result"] is None and command["error"] is None and command["finished_at"] is None
    assert command["parameters"] == {"values": [1, 2, 3]} and len(command["fingerprint"]) == 64
    clock[0] = 100
    assert command_status(registry, "cmd-000001")["command"]["state"] == "queued"
    clock[0] = 101
    running = command_status(registry, "cmd-000001")["command"]
    assert running["state"] == "running" and running["state_description"] == "Command is executing."
    assert running["result"] is None and running["finished_at"] is None
    clock[0] = 103
    assert command_status(registry, "cmd-000001")["command"]["state"] == "running"
    clock[0] = 104
    done = command_status(registry, "cmd-000001")["command"]
    assert done["state"] == "succeeded" and done["finished_at"] == 104
    assert done["state_description"] == "Command completed successfully."
    assert done["result"] == {"sum": 6, "count": 3} and done["error"] is None and done["cancellation"] is None
    assert command_status(registry, "cmd-000001")["code"] == "COMMAND_FOUND"
    assert command_status(registry, "cmd-999999")["code"] == "COMMAND_NOT_FOUND"
    assert command_status(registry, "bad")["code"] == "INVALID_REQUEST"
    assert command_status(registry, "cmd-000001", version="2.0")["code"] == "UNSUPPORTED_VERSION"

def test_idempotency_replay_and_conflict():
    clock = [500]
    registry = CommandRegistry(lambda: clock[0])
    first = execute_command(registry, _request(metadata={"owner": "analytics"}))
    assert first["command"]["id"] == "cmd-000001"
    replay_req = _request(metadata={"owner": "other", "trace": "abc"})
    clock[0] = 503
    replay = execute_command(registry, replay_req)
    assert replay["ok"] is True and replay["code"] == "COMMAND_REPLAYED" and replay["replayed"] is True
    assert replay["command"]["id"] == "cmd-000001" and replay["command"]["state"] == "running"
    conflict = execute_command(registry, _request(parameters={"values": [1, 2, 4]}))
    assert conflict["ok"] is False and conflict["code"] == "IDEMPOTENCY_CONFLICT" and "command" not in conflict
    assert conflict["diagnostics"]["command_id"] == "cmd-000001"
    other_command = execute_command(registry, _request(command="text.count", parameters={"text": "a", "needle": "a"}))
    assert other_command["code"] == "IDEMPOTENCY_CONFLICT"
    second = execute_command(registry, _request("req-2026-0002", parameters={"values": [10]}))
    assert second["ok"] is True and second["command"]["id"] == "cmd-000002"
    clock[0] = 504
    done_replay = execute_command(registry, _request())
    assert done_replay["command"]["state"] == "succeeded" and done_replay["command"]["result"] == {"sum": 6, "count": 3}
    done_replay["command"]["result"]["sum"] = 999
    done_replay["command"]["metadata"]["owner"] = "tampered"
    fresh = command_status(registry, "cmd-000001")["command"]
    assert fresh["result"]["sum"] == 6 and fresh["metadata"]["owner"] == "analytics"
    assert registry.size() == 2

def test_validation_errors_and_version_negotiation():
    registry = CommandRegistry(lambda: 0)
    assert execute_command(registry, None)["code"] == "INVALID_REQUEST"
    assert execute_command(registry, [])["code"] == "INVALID_REQUEST"
    base = {"request_id": "req-2026-0009", "command": "math.sum", "parameters": {"values": [1]}}
    bad = [{**base, "request_id": "short"}, {**base, "request_id": "-bad-id-"}, {**base, "request_id": "req..bad"},
           {**base, "command": "missing.command"}, {**base, "command": ""}, {**base, "parameters": None},
           {**base, "parameters": []}, {**base, "parameters": {}}, {**base, "parameters": {"values": []}},
           {**base, "parameters": {"values": [1], "extra": 2}}, {**base, "parameters": {"values": [True]}},
           {**base, "parameters": {"values": [float("nan")]}}, {**base, "parameters": {"values": [1e13]}},
           {**base, "parameters": {"values": list(range(1001))}}, {**base, "unknown": 1},
           {**base, "metadata": []}, {**base, "metadata": {"9bad": 1}}, {**base, "metadata": {"blob": "x" * 3000}},
           {"request_id": "req-2026-0009", "command": "text.count", "parameters": {"text": 5, "needle": "a"}},
           {"request_id": "req-2026-0009", "command": "text.count", "parameters": {"text": "abc"}},
           {"request_id": "req-2026-0009", "command": "text.normalize", "parameters": {"text": ""}},
           {"request_id": "req-2026-0009", "command": "data.hash", "parameters": {"text": "x", "algorithm": "md5"}},
           {"request_id": "req-2026-0009", "command": "math.divide", "parameters": {"numerator": True, "denominator": 2}}]
    for request in bad:
        response = execute_command(registry, request)
        assert response["ok"] is False and response["code"] == "INVALID_REQUEST" and response["errors"], request
        assert "command" not in response
    assert execute_command(registry, {**base, "version": "2.0"})["code"] == "UNSUPPORTED_VERSION"
    assert execute_command(registry, {**base, "version": ""})["code"] == "UNSUPPORTED_VERSION"
    assert registry.size() == 0
    digest = execute_command(registry, {"request_id": "req-2026-0010", "command": "data.hash",
                                        "parameters": {"text": "hello", "algorithm": "sha512"}})
    assert digest["ok"] is True
    import hashlib as _hashlib
    expected = _hashlib.sha512(b"hello").hexdigest()
    clock = [10]
    registry2 = CommandRegistry(lambda: clock[0])
    data = execute_command(registry2, {"request_id": "req-2026-0011", "command": "data.hash",
                                       "parameters": {"text": "hello", "algorithm": "sha512"}})
    clock[0] = 12
    assert command_status(registry2, data["command"]["id"])["command"]["result"] == {"algorithm": "sha512", "digest": expected}

def test_failure_cancellation_and_custom_registration():
    clock = [10]
    registry = CommandRegistry(lambda: clock[0])
    failed_cmd = execute_command(registry, {"request_id": "req-2026-0020", "command": "math.divide",
                                            "parameters": {"numerator": 1, "denominator": 0}})
    assert failed_cmd["ok"] is True and failed_cmd["command"]["state"] == "queued"
    command_id = failed_cmd["command"]["id"]
    clock[0] = 10
    assert command_status(registry, command_id)["command"]["state"] == "queued"
    clock[0] = 14
    failed = command_status(registry, command_id)["command"]
    assert failed["state"] == "failed" and failed["result"] is None
    assert failed["error"] == {"code": "COMMAND_FAILED", "message": "division by zero"}
    assert failed["state_description"] == "Command completed with an error."
    terminal = cancel_command(registry, command_id, "too late")
    assert terminal["ok"] is False and terminal["code"] == "COMMAND_ALREADY_TERMINAL"
    assert terminal["command"]["state"] == "failed"

    queued = execute_command(registry, _request("req-2026-0021", parameters={"values": [5]}))["command"]
    cancelled = cancel_command(registry, queued["id"], "  superseded  ")
    assert cancelled["ok"] is True and cancelled["code"] == "COMMAND_CANCELLED"
    assert cancelled["previous_state"] == "queued"
    assert cancelled["command"]["state"] == "cancelled" and cancelled["command"]["finished_at"] == 14
    assert cancelled["command"]["cancellation"] == {"reason": "superseded", "at": 14}
    assert cancelled["command"]["result"] is None and cancelled["command"]["error"] is None
    assert command_status(registry, queued["id"])["command"]["state"] == "cancelled"
    replay = execute_command(registry, _request("req-2026-0021", parameters={"values": [5]}))
    assert replay["code"] == "COMMAND_REPLAYED" and replay["command"]["state"] == "cancelled"
    clock[0] = 20
    assert command_status(registry, queued["id"])["command"]["state"] == "cancelled"
    for reason in ("", "   ", None, 42, "x" * (MAX_REASON_LENGTH + 1)):
        assert cancel_command(registry, queued["id"], reason)["code"] == "INVALID_REQUEST", reason
    assert cancel_command(registry, "cmd-999999", "missing")["code"] == "COMMAND_NOT_FOUND"
    assert cancel_command(registry, "bad", "x")["code"] == "INVALID_REQUEST"

    running = execute_command(registry, _request("req-2026-0022", parameters={"values": [7]}))["command"]
    clock[0] = 22
    assert command_status(registry, running["id"])["command"]["state"] == "running"
    stopped = cancel_command(registry, running["id"], "no longer needed")
    assert stopped["ok"] is True and stopped["previous_state"] == "running"

    def custom_handler(params):
        return {"echo": params["value"]}
    def bad_handler(params):
        raise RuntimeError("boom")
    registry.register(CommandSpec("custom.echo", "Echo one value.", {"value": _number_field("value")}, ("value",), custom_handler, 0, 0))
    registry.register(CommandSpec("custom.bad", "Fail at runtime.", {"value": _number_field("value")}, ("value",), bad_handler, 0, 0))
    assert "custom.echo" in registry._commands and "custom.bad" in registry._commands
    immediate = execute_command(registry, {"request_id": "req-2026-0023", "command": "custom.echo", "parameters": {"value": 4}})
    assert immediate["command"]["state"] == "succeeded" and immediate["command"]["result"] == {"echo": 4}
    broken = execute_command(registry, {"request_id": "req-2026-0024", "command": "custom.bad", "parameters": {"value": 1}})
    assert broken["command"]["state"] == "failed" and "RuntimeError: boom" in broken["command"]["error"]["message"]
    for spec in (CommandSpec("Bad Name", "x", {"v": _number_field("v")}, ("v",), custom_handler),
                 CommandSpec("custom.echo", "dup", {"v": _number_field("v")}, ("v",), custom_handler),
                 CommandSpec("custom.neg", "x", {"v": _number_field("v")}, ("v",), custom_handler, -1, 1),
                 CommandSpec("custom.long", "x", {"v": _number_field("v")}, ("v",), custom_handler, 1, 3601)):
        try:
            registry.register(spec)
        except ValueError:
            continue
        raise AssertionError(f"invalid spec accepted: {spec.name}")
    try:
        registry.register("not-a-spec")
    except ValueError:
        pass
    else:
        raise AssertionError("non-spec registration must fail")

def test_clock_validation_backward_jump_and_copy():
    clock = [100]
    registry = CommandRegistry(lambda: clock[0])
    accepted = execute_command(registry, _request(metadata={"nested": {"tags": ["a"]}}))
    clock[0] = 50
    assert registry.now() == 100
    assert command_status(registry, accepted["command"]["id"])["command"]["state"] == "queued"
    clock[0] = 500
    assert registry.now() == 500
    assert command_status(registry, accepted["command"]["id"])["command"]["state"] == "succeeded"
    for bad_clock in (lambda: -1, lambda: True, lambda: 1.5, lambda: "10"):
        try:
            CommandRegistry(bad_clock).now()
        except ValueError:
            continue
        raise AssertionError("invalid clock readings must be rejected")
    try:
        CommandRegistry(None)
    except TypeError:
        pass
    else:
        raise AssertionError("clock must be callable")
```

## Examples

### Example 1: Execute, Poll, and Replay a Sum Command

```python
CLOCK = [1_700_000_000]
registry = CommandRegistry(lambda: CLOCK[0])
contract = describe_commands()
print("commands:", [entry["name"] for entry in contract["commands"]])
accepted = execute_command(registry, {"request_id": "req-2026-0101", "command": "math.sum",
                                      "parameters": {"values": [2, 4, 6]}, "metadata": {"owner": "analytics"}})
command_id = accepted["command"]["id"]
print("accepted", accepted["code"], command_id, accepted["command"]["state"])
CLOCK[0] += 1
print("running", command_status(registry, command_id)["command"]["state"])
CLOCK[0] += 3
finished = command_status(registry, command_id)["command"]
assert finished["state"] == "succeeded" and finished["result"] == {"sum": 12, "count": 3}
print("finished", finished["state"], finished["result"])
replay = execute_command(registry, {"request_id": "req-2026-0101", "command": "math.sum", "parameters": {"values": [2, 4, 6]}})
assert replay["replayed"] is True and replay["command"]["id"] == command_id
print("replay", replay["code"], replay["command"]["state"])
# commands: ['data.hash', 'math.divide', 'math.sum', 'text.count', 'text.normalize']
# accepted COMMAND_ACCEPTED cmd-000001 queued
# running running
# finished succeeded {'sum': 12, 'count': 3}
# replay COMMAND_REPLAYED succeeded
```

### Example 2: Runtime Failure, Cancellation, and Conflict

```python
bad = execute_command(registry, {"request_id": "req-2026-0102", "command": "math.divide",
                                 "parameters": {"numerator": 1, "denominator": 0}})["command"]
CLOCK[0] += 4
failure = command_status(registry, bad["id"])["command"]
assert failure["state"] == "failed" and failure["error"]["message"] == "division by zero"
pending = execute_command(registry, {"request_id": "req-2026-0103", "command": "text.count",
                                     "parameters": {"text": "banana", "needle": "na"}})["command"]
stopped = cancel_command(registry, pending["id"], "caller aborted")
assert stopped["command"]["state"] == "cancelled" and stopped["command"]["cancellation"]["reason"] == "caller aborted"
conflict = execute_command(registry, {"request_id": "req-2026-0101", "command": "math.sum", "parameters": {"values": [1]}})
assert conflict["code"] == "IDEMPOTENCY_CONFLICT"
print("failure", failure["error"]["code"], "| cancelled", stopped["command"]["cancellation"]["reason"], "| conflict", conflict["code"])
# failure COMMAND_FAILED | cancelled caller aborted | conflict IDEMPOTENCY_CONFLICT
```

## Conformance

A caller conforms when it sends only registered commands with validated
parameters, mints a fresh request_id per logical request, retries with the same
request_id and identical command parameters, and treats `IDEMPOTENCY_CONFLICT`,
`INVALID_REQUEST`, `UNSUPPORTED_VERSION` and `COMMAND_ALREADY_TERMINAL` as
non-retryable. It polls `command_status` with the returned command id, reads
`result` only when state is `succeeded` and `error` only when state is
`failed`, and cancels with a non-empty reason before the finish time. A
producer conforms when handlers are pure and offline, failures surface as the
command's `error` outcome, and state is derived solely from the injected clock.

## Failure Modes

| Failure | Result | Code | Caller action | Producer action |
|---------|--------|------|---------------|-----------------|
| Malformed envelope, id or parameters | No command created | `INVALID_REQUEST` | Fix fields | Validate before executing |
| Unsupported version | No command created | `UNSUPPORTED_VERSION` | Request a published major | Publish supported majors |
| Unknown command name | No command created | `INVALID_REQUEST` | Call `describe_commands` | List registered commands |
| Same request_id, different fingerprint | Existing untouched | `IDEMPOTENCY_CONFLICT` | Mint a new request_id | Never reveal stored result |
| Same request_id, same fingerprint | Existing snapshot | `COMMAND_REPLAYED` | Continue polling same id | Do not execute twice |
| Handler runtime failure | State becomes `failed` | `COMMAND_FAILED` | Read `error`, do not expect result | Record outcome once |
| Cancel with blank or long reason | State unchanged | `INVALID_REQUEST` | Supply 1 to 200 trimmed chars | Validate before mutating |
| Cancel terminal command | Snapshot returned | `COMMAND_ALREADY_TERMINAL` | Stop retrying cancellation | Keep terminal state intact |
| Unknown or malformed command id | No snapshot | `COMMAND_NOT_FOUND` / `INVALID_REQUEST` | Use returned `cmd-...` id | Report diagnostics |
| Unknown describe filter | No command list | `COMMAND_NOT_FOUND` | Use a registered name | List valid names |
| Backward clock reading | States unchanged | none | Keep monotonic clocks | Clamp to highest reading |
| Invalid registry descriptor | Registration refused | raises `ValueError` | Fix descriptor | Validate name, bounds, fields |

## Quick Reference

```python
clock = [1_700_000_000]
registry = CommandRegistry(lambda: clock[0])
describe_commands()
created = execute_command(registry, {"request_id": "req-2026-0001", "command": "math.sum",
                                     "parameters": {"values": [1, 2, 3]}})
command_id = created["command"]["id"]
command_status(registry, command_id)
cancel_command(registry, command_id, "reason")
execute_command(registry, {"request_id": "req-2026-0002", "command": "data.hash",
                           "parameters": {"text": "hello", "algorithm": "sha256"}})
```

Bounds: request_id 8 to 128 chars, metadata 16 keys and 2048 bytes, reason 1 to
200 chars, queue delay 0 to 60 seconds, duration 0 to 3600 seconds.

## Related Modules

- [Paginated Search Interface](./interface.mam) — request/response sibling with
  strict validation and version negotiation.
- [Batch Operations Interface](./batch.mam) — multi-item async sibling whose
  state machine shares the injected-clock discipline.
- [Streaming Events Interface](./streaming.mam) — push sibling with cursors,
  bounded buffers and injected-clock heartbeats.
- [Interface system composition](../system.mam) — root module and manifest.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Interface templates](../../../templates/interface/)
- [IETF draft: Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- [RFC 9110 HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
