---
# MAM Metadata
id: example-upload-interface
name: Resumable Upload Interface
version: 2.0.0
type: interface

author: MAM Team

description: >
  A versioned resumable chunked upload contract with deterministic session
  ids, strict chunk size, offset and checksum validation, ordered acceptance,
  out-of-order, duplicate and overlap rejection, progress reporting, completion
  verification and injected-clock session expiry.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - interface
  - upload
  - chunked

dependencies: []

capabilities:
  - create_upload
  - upload_chunk
  - complete_upload
  - upload_status

permissions:
  filesystem:
    - read
---

# Resumable Upload Interface

## Purpose

Large uploads fail midway and resume later. This `interface` publishes a
versioned chunked upload contract: `create_upload` declares filename, total
size, chunk size, checksum algorithm and optional expected digest; the service
returns a deterministic session id and the number of chunks. `upload_chunk`
then accepts chunks strictly in order, verifying the offset, decoded byte
length and per-chunk digest computed with `hashlib`, while rejecting duplicate,
overlapping, out-of-order and wrong-offset writes without mutating the session.
`complete_upload` recomputes the full digest over the reassembled bytes and
either verifies it, reports a mismatch, or reports the missing next index.
`upload_status` reports progress, received chunk summaries, expiry and terminal
state. Every timestamp comes from an injected integer clock, and open sessions
expire at an inclusive deadline that refreshes on each accepted chunk.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| filename | string | Yes | 1 to 128 chars, no path separators or control characters |
| total_size | integer | Yes | Total upload bytes, 1 to 16777216 |
| chunk_size | integer | No | Bytes per chunk, 16 to 1048576, defaults to 1024 |
| content_type | string | No | Printable media type, defaults to `application/octet-stream` |
| algorithm | string | No | `sha256` or `sha512`, defaults to `sha256` |
| expected_checksum | string | No | Optional lowercase hex digest of the whole upload |
| ttl_seconds | integer | No | Open-session lifetime, 60 to 86400, defaults to 3600 |
| upload_id | string | Yes | Session id returned by `create_upload`, form `upl-000001` |
| index | integer | Yes | Zero-based chunk index for `upload_chunk` |
| offset | integer | Yes | Byte offset, must equal `index * chunk_size` |
| data | string | Yes | Strict base64 encoding of the chunk bytes |
| checksum | string | Yes | Lowercase hex digest of the decoded chunk bytes |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `True` only when the requested operation reached its goal |
| code | string | Stable code such as `UPLOAD_CREATED`, `UPLOAD_COMPLETED` or `CHECKSUM_MISMATCH` |
| contract | string | Contract version that produced the envelope |
| requested_version | string | Negotiated version used to serve the call |
| errors | list | Ordered validation or state messages, empty on success |
| session | object | Detached session snapshot, absent on unknown ids |
| session.id | string | Deterministic session id such as `upl-000001` |
| session.state | string | `open`, `completed`, `failed` or `expired` |
| session.received_chunks | list | Accepted chunk indices in ascending order |
| session.received_bytes | integer | Sum of accepted chunk byte lengths |
| session.progress_percent | integer | Floor of received bytes times 100 divided by total bytes |
| session.next_index | integer | Next expected chunk index, null when not open |
| session.chunks | list | Accepted chunk summaries with index, offset, size and checksum |
| diagnostics | object | Context such as expected index, size, offset or computed checksum |

## Capabilities

### create_upload

Validate the upload declaration and create an open session with a
deterministic id, computed chunk count and sliding expiry deadline. Rejects
unsafe filenames, out-of-range sizes, chunk counts above 4096, unsupported
algorithms, malformed digests, bad TTLs and invalid metadata.

### upload_chunk

Decode one strict base64 chunk and accept it only when the session is open,
the index equals the next expected index, the offset equals
`index * chunk_size`, the decoded byte length matches the expected chunk size,
and its digest matches `checksum`. Accepted chunks refresh the expiry deadline
and update progress.

### complete_upload

Require every chunk to be present, reassemble the bytes in index order, and
verify the full digest against the expected checksum or the checksum supplied
in the request. Success marks the session `completed`; mismatch marks it
`failed`; missing chunks return `UPLOAD_INCOMPLETE` with the next index.

### upload_status

Return session state, progress, accepted chunk summaries, checksums, timestamps
and expiry. An open session past its inclusive expiry deadline transitions to
`expired` and returns `UPLOAD_EXPIRED`.

## Rules

- Upload declarations allow only `filename`, `total_size`, `chunk_size`,
  `content_type`, `algorithm`, `expected_checksum`, `ttl_seconds`, `metadata`
  and `version`. Chunk requests allow only `upload_id`, `index`, `offset`,
  `data`, `checksum` and `version`.
- Filenames are 1 to 128 trimmed chars with no `/`, `\`, control characters
  or the values `.` and `..`. Content types are 1 to 128 printable ASCII chars.
- `total_size` is an integer from 1 to 16777216 bytes. `chunk_size` is an
  integer from 16 to 1048576 bytes and `total_chunks = ceil(total_size /
  chunk_size)` must not exceed 4096.
- Algorithms are `sha256` (64 hex chars) and `sha512` (128 hex chars).
  Checksums are lowercase hexadecimal strings of exactly that length.
- Chunk data must be strict base64; decoded bytes must equal `chunk_size` for
  every chunk except the last, which must equal `total_size - index *
  chunk_size`.
- Chunks are accepted strictly in order. A replayed accepted index returns
  `DUPLICATE_CHUNK` (`OVERLAP` if the offset differs), an index beyond the next
  expected one returns `OUT_OF_ORDER`, and a bad offset returns
  `INVALID_OFFSET`. None of these mutate the session.
- A chunk whose recomputed digest differs from `checksum` returns
  `CHECKSUM_MISMATCH`. Failed validations leave stored bytes untouched.
- Sessions are `open` until completed, failed or expired. An open session
  expires when `now >= expires_at`; accepted chunks set `expires_at = now +
  ttl_seconds`. Completed and failed sessions never expire.
- Completion with a digest mismatch stores the computed digest, sets state
  `failed` and `failure_reason`, and rejects later completions with
  `UPLOAD_FAILED`. Successful completion sets state `completed`.
- The injected clock returns a non-negative integer and is clamped to the
  highest observed reading so backward jumps never move deadlines.
- Every response is a detached copy; mutating one never changes session bytes,
  metadata or chunk records. No network, filesystem writes or wall-clock APIs
  are used.

## Workflow

```mermaid
flowchart TD
    A[create_upload] --> B{declaration valid}
    B -->|no| X[INVALID_REQUEST or UNSUPPORTED_VERSION]
    B -->|yes| C[create open session with expiry]
    C --> D[return UPLOAD_CREATED session]
    D --> E[upload_chunk]
    E --> F{session open and not expired}
    F -->|no| G[UPLOAD_NOT_FOUND, UPLOAD_EXPIRED or UPLOAD_ALREADY_COMPLETED]
    F -->|yes| H{index and offset ordered}
    H -->|duplicate| I[DUPLICATE_CHUNK or OVERLAP]
    H -->|future or gap| J[OUT_OF_ORDER or INVALID_OFFSET]
    H -->|next index| K{base64 size and digest valid}
    K -->|no| L[INVALID_REQUEST, INVALID_CHUNK_SIZE or CHECKSUM_MISMATCH]
    K -->|yes| M[store chunk, refresh expiry, advance progress]
    M --> N{more chunks}
    N -->|yes| E
    N -->|no| O[complete_upload]
    O --> P{all chunks present}
    P -->|no| Q[UPLOAD_INCOMPLETE with next index]
    P -->|yes| R{full digest matches expectation}
    R -->|yes| S[state completed]
    R -->|no| T[state failed and CHECKSUM_MISMATCH]
    D --> U[upload_status]
    M --> U
    S --> U
    T --> U
```

## Python

```python
from __future__ import annotations
import base64
import binascii
import copy
import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

CONTRACT_VERSION = "1.0"
SUPPORTED_VERSIONS = ("1.0",)
DEFAULT_CHUNK_SIZE, MIN_CHUNK_SIZE, MAX_CHUNK_SIZE = 1024, 16, 1048576
MAX_UPLOAD_BYTES, MAX_CHUNKS = 16777216, 4096
MIN_TTL_SECONDS, MAX_TTL_SECONDS, DEFAULT_TTL_SECONDS = 60, 86400, 3600
ALGORITHMS = {"sha256": 64, "sha512": 128}
MAX_METADATA_KEYS, MAX_METADATA_BYTES = 16, 2048
CREATE_FIELDS = frozenset({"filename", "total_size", "chunk_size", "content_type",
                           "algorithm", "expected_checksum", "ttl_seconds", "metadata", "version"})
CHUNK_FIELDS = frozenset({"upload_id", "index", "offset", "data", "checksum", "version"})
COMPLETE_FIELDS = frozenset({"upload_id", "checksum", "version"})
_META_KEY = re.compile(r"^[A-Za-z][A-Za-z0-9_.-]{0,63}$")
_UPLOAD_ID = re.compile(r"^upl-[0-9]{6,}$")
_HEX = re.compile(r"^[0-9a-f]+$")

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

def _envelope(ok: bool, code: str, errors: Optional[List[str]] = None,
              version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    """Build the response envelope shared by every capability."""
    payload = {"ok": ok, "code": code, "contract": CONTRACT_VERSION,
               "requested_version": version, "errors": list(errors or [])}
    payload.update(extra)
    return payload

def _fail(code: str, message: str, version: Optional[str] = CONTRACT_VERSION, **extra: Any) -> Dict[str, Any]:
    return _envelope(False, code, [message], version, **extra)

def encode_chunk(data: bytes) -> str:
    """Encode raw chunk bytes as strict base64 for upload_chunk requests."""
    if not isinstance(data, (bytes, bytearray)): raise TypeError("data must be bytes")
    return base64.b64encode(bytes(data)).decode("ascii")

def chunk_checksum(data: bytes, algorithm: str = "sha256") -> str:
    """Return the lowercase hex digest of raw bytes under a supported algorithm."""
    if algorithm not in ALGORITHMS: raise ValueError(f"unsupported checksum algorithm {algorithm!r}")
    if not isinstance(data, (bytes, bytearray)): raise TypeError("data must be bytes")
    return hashlib.new(algorithm, bytes(data)).hexdigest()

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

def _validate_filename(value: Any) -> Tuple[List[str], Optional[str]]:
    if not isinstance(value, str): return ["filename must be a string"], None
    trimmed = value.strip()
    if not 1 <= len(trimmed) <= 128: return ["filename must be 1 to 128 trimmed characters"], None
    if trimmed in (".", "..") or "/" in trimmed or "\\" in trimmed:
        return ["filename must be a plain name without path separators"], None
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in trimmed):
        return ["filename must not contain control characters"], None
    return [], trimmed

def _validate_hex(value: Any, length: int, label: str) -> List[str]:
    if not isinstance(value, str) or len(value) != length or not _HEX.match(value):
        return [f"{label} must be {length} lowercase hexadecimal characters"]
    return []

@dataclass
class UploadChunk:
    index: int
    offset: int
    size: int
    checksum: str
    data: bytes = field(repr=False)

@dataclass
class UploadSession:
    id: str
    filename: str
    content_type: str
    total_size: int
    chunk_size: int
    total_chunks: int
    algorithm: str
    expected_checksum: Optional[str]
    ttl_seconds: int
    metadata: Dict[str, Any]
    created_at: int
    updated_at: int
    expires_at: int
    state: str = "open"
    completed_at: Optional[int] = None
    failed_at: Optional[int] = None
    failure_reason: Optional[str] = None
    computed_checksum: Optional[str] = None
    chunks: List[UploadChunk] = field(default_factory=list)

class UploadRegistry:
    """In-memory upload session store driven by an injected integer clock."""

    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be a zero-argument callable")
        self._clock, self._last_now, self._sessions, self._next_id = clock, 0, {}, 1

    def now(self) -> int:
        raw = self._clock()
        if not _is_int(raw) or raw < 0: raise ValueError("clock must return a non-negative integer")
        self._last_now = max(self._last_now, raw)
        return self._last_now

    def size(self) -> int:
        return len(self._sessions)

    def _refresh(self, session: UploadSession, now: int) -> UploadSession:
        if session.state == "open" and now >= session.expires_at:
            session.state = "expired"
        return session

    @staticmethod
    def snapshot(session: UploadSession) -> Dict[str, Any]:
        """Return a detached, deterministic view of one upload session."""
        received_bytes = sum(chunk.size for chunk in session.chunks)
        next_index = len(session.chunks) if session.state == "open" and len(session.chunks) < session.total_chunks else None
        return {"id": session.id, "state": session.state, "filename": session.filename,
                "content_type": session.content_type, "total_size": session.total_size,
                "chunk_size": session.chunk_size, "total_chunks": session.total_chunks,
                "algorithm": session.algorithm, "expected_checksum": session.expected_checksum,
                "checksum": session.computed_checksum, "received_chunks": [chunk.index for chunk in session.chunks],
                "received_bytes": received_bytes,
                "progress_percent": (received_bytes * 100) // session.total_size,
                "next_index": next_index, "missing_count": session.total_chunks - len(session.chunks),
                "chunks": [{"index": chunk.index, "offset": chunk.offset, "size": chunk.size, "checksum": chunk.checksum}
                           for chunk in session.chunks],
                "created_at": session.created_at, "updated_at": session.updated_at, "expires_at": session.expires_at,
                "completed_at": session.completed_at, "failed_at": session.failed_at,
                "failure_reason": session.failure_reason, "metadata": copy.deepcopy(session.metadata)}

def _require_registry(registry: Any) -> UploadRegistry:
    if not isinstance(registry, UploadRegistry): raise TypeError("registry must be an UploadRegistry")
    return registry

def _find(registry: UploadRegistry, upload_id: Any) -> Optional[UploadSession]:
    return registry._sessions.get(upload_id) if isinstance(upload_id, str) else None

def _not_found(upload_id: Any, version: Optional[str]) -> Dict[str, Any]:
    return _fail("UPLOAD_NOT_FOUND", f"no upload session exists with id {upload_id!r}", version,
                 diagnostics={"upload_id": upload_id if isinstance(upload_id, str) else None})

def _expired(session: UploadSession, version: str) -> Dict[str, Any]:
    return _fail("UPLOAD_EXPIRED", f"upload session {session.id} expired at {session.expires_at}", version,
                 session=UploadRegistry.snapshot(session),
                 diagnostics={"upload_id": session.id, "expired_at": session.expires_at})

def create_upload(registry: UploadRegistry, request: Any) -> Dict[str, Any]:
    """Validate an upload declaration and create one open session."""
    store = _require_registry(registry)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": request.get("version")})
    errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - CREATE_FIELDS)]
    filename_errors, filename = _validate_filename(request.get("filename"))
    errors.extend(filename_errors)
    total_size = request.get("total_size")
    if not _is_int(total_size) or not 1 <= total_size <= MAX_UPLOAD_BYTES:
        errors.append(f"total_size must be an integer between 1 and {MAX_UPLOAD_BYTES}")
    chunk_size = request.get("chunk_size", DEFAULT_CHUNK_SIZE)
    if not _is_int(chunk_size) or not MIN_CHUNK_SIZE <= chunk_size <= MAX_CHUNK_SIZE:
        errors.append(f"chunk_size must be an integer between {MIN_CHUNK_SIZE} and {MAX_CHUNK_SIZE}")
    total_chunks = 0
    if _is_int(total_size) and _is_int(chunk_size) and total_size > 0 and chunk_size > 0:
        total_chunks = (total_size + chunk_size - 1) // chunk_size
        if total_chunks > MAX_CHUNKS:
            errors.append(f"upload requires {total_chunks} chunks; at most {MAX_CHUNKS} are allowed")
    content_type = request.get("content_type", "application/octet-stream")
    if not isinstance(content_type, str) or not 1 <= len(content_type) <= 128 or any(ord(c) < 32 or ord(c) == 127 for c in content_type):
        errors.append("content_type must be 1 to 128 printable ASCII characters")
    algorithm = request.get("algorithm", "sha256")
    if not isinstance(algorithm, str) or algorithm not in ALGORITHMS:
        errors.append("algorithm must be one of: " + ", ".join(sorted(ALGORITHMS)))
        algorithm = "sha256"
    expected_checksum = request.get("expected_checksum")
    if expected_checksum is not None:
        errors.extend(_validate_hex(expected_checksum, ALGORITHMS[algorithm], "expected_checksum"))
    ttl_seconds = request.get("ttl_seconds", DEFAULT_TTL_SECONDS)
    if not _is_int(ttl_seconds) or not MIN_TTL_SECONDS <= ttl_seconds <= MAX_TTL_SECONDS:
        errors.append(f"ttl_seconds must be an integer between {MIN_TTL_SECONDS} and {MAX_TTL_SECONDS}")
    metadata_errors, metadata = _validate_metadata(request.get("metadata"))
    errors.extend(metadata_errors)
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"filename": filename})
    assert isinstance(filename, str) and isinstance(algorithm, str)
    now = store.now()
    session_id = f"upl-{store._next_id:06d}"
    store._next_id += 1
    session = UploadSession(id=session_id, filename=filename, content_type=content_type, total_size=total_size,
                            chunk_size=chunk_size, total_chunks=total_chunks, algorithm=algorithm,
                            expected_checksum=expected_checksum, ttl_seconds=ttl_seconds, metadata=metadata,
                            created_at=now, updated_at=now, expires_at=now + ttl_seconds)
    store._sessions[session_id] = session
    return _envelope(True, "UPLOAD_CREATED", version=served, session=store.snapshot(session))

def upload_chunk(registry: UploadRegistry, request: Any) -> Dict[str, Any]:
    """Validate and accept the next sequential chunk for an open upload session."""
    store = _require_registry(registry)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": request.get("version")})
    upload_id = request.get("upload_id")
    errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - CHUNK_FIELDS)]
    if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
        errors.append("upload_id must match upl- followed by at least 6 digits")
    index, offset = request.get("index"), request.get("offset")
    if not _is_int(index) or index < 0: errors.append("index must be a non-negative integer")
    if not _is_int(offset) or offset < 0: errors.append("offset must be a non-negative integer")
    data = request.get("data")
    if not isinstance(data, str) or not data: errors.append("data must be a non-empty base64 string")
    checksum = request.get("checksum")
    if not isinstance(checksum, str) or not checksum: errors.append("checksum must be a lowercase hexadecimal string")
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"upload_id": upload_id if isinstance(upload_id, str) else None})
    session = _find(store, upload_id)
    if session is None: return _not_found(upload_id, served)
    now = store.now()
    store._refresh(session, now)
    if session.state == "expired": return _expired(session, served)
    snap = store.snapshot(session)
    if session.state == "completed":
        return _fail("UPLOAD_ALREADY_COMPLETED", "upload session is already completed", served,
                     session=snap, diagnostics={"upload_id": session.id})
    if session.state == "failed":
        return _fail("UPLOAD_FAILED", "upload session failed checksum verification", served,
                     session=snap, diagnostics={"upload_id": session.id, "failure_reason": session.failure_reason})
    if not _is_int(index) or not 0 <= index < session.total_chunks:
        return _fail("INVALID_INDEX", f"index must be between 0 and {session.total_chunks - 1}", served,
                     session=snap, diagnostics={"upload_id": session.id, "total_chunks": session.total_chunks})
    next_index = len(session.chunks)
    if index < next_index:
        existing = session.chunks[index]
        code = "DUPLICATE_CHUNK" if offset == existing.offset else "OVERLAP"
        message = (f"chunk {index} was already received" if code == "DUPLICATE_CHUNK"
                   else f"chunk {index} overlaps a received byte range")
        return _fail(code, message, served, session=snap,
                     diagnostics={"upload_id": session.id, "index": index, "expected_index": next_index})
    expected_offset = index * session.chunk_size
    if offset != expected_offset:
        return _fail("INVALID_OFFSET", f"offset for chunk {index} must be {expected_offset}", served,
                     session=snap, diagnostics={"upload_id": session.id, "index": index, "expected_offset": expected_offset})
    if index > next_index:
        return _fail("OUT_OF_ORDER", f"expected chunk index {next_index}, got {index}", served,
                     session=snap, diagnostics={"upload_id": session.id, "expected_index": next_index, "index": index})
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError):
        return _fail("INVALID_REQUEST", "data must be valid strict base64", served,
                     session=snap, diagnostics={"upload_id": session.id, "index": index})
    expected_size = (session.chunk_size if index < session.total_chunks - 1
                     else session.total_size - index * session.chunk_size)
    if len(raw) != expected_size:
        return _fail("INVALID_CHUNK_SIZE", f"chunk {index} must decode to {expected_size} bytes, got {len(raw)}", served,
                     session=snap, diagnostics={"upload_id": session.id, "index": index, "expected_size": expected_size})
    digest_length = ALGORITHMS[session.algorithm]
    if _validate_hex(checksum, digest_length, "checksum"):
        return _fail("INVALID_REQUEST", f"checksum must be {digest_length} lowercase hexadecimal characters", served,
                     session=snap, diagnostics={"upload_id": session.id, "index": index})
    computed = hashlib.new(session.algorithm, raw).hexdigest()
    if computed != checksum:
        return _fail("CHECKSUM_MISMATCH", f"chunk {index} checksum does not match its decoded bytes", served,
                     session=snap, diagnostics={"upload_id": session.id, "index": index, "computed_checksum": computed})
    chunk = UploadChunk(index=index, offset=offset, size=len(raw), checksum=checksum, data=raw)
    session.chunks.append(chunk)
    session.updated_at = now
    session.expires_at = now + session.ttl_seconds
    return _envelope(True, "UPLOAD_CHUNK_ACCEPTED", version=served, session=store.snapshot(session),
                     chunk={"index": chunk.index, "offset": chunk.offset, "size": chunk.size, "checksum": chunk.checksum},
                     next_index=store.snapshot(session)["next_index"])

def complete_upload(registry: UploadRegistry, request: Any) -> Dict[str, Any]:
    """Verify all chunks and finalize an open upload session."""
    store = _require_registry(registry)
    if not isinstance(request, dict):
        return _envelope(False, "INVALID_REQUEST", ["request must be a mapping"])
    served, version_errors = _negotiate_version(request.get("version", CONTRACT_VERSION))
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": request.get("version")})
    upload_id = request.get("upload_id")
    errors = [f"request contains unknown field {name!r}" for name in sorted(set(request) - COMPLETE_FIELDS)]
    if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
        errors.append("upload_id must match upl- followed by at least 6 digits")
    if errors:
        return _envelope(False, "INVALID_REQUEST", served, errors,
                         diagnostics={"upload_id": upload_id if isinstance(upload_id, str) else None})
    session = _find(store, upload_id)
    if session is None: return _not_found(upload_id, served)
    now = store.now()
    store._refresh(session, now)
    if session.state == "expired": return _expired(session, served)
    snap = store.snapshot(session)
    if session.state == "completed":
        return _fail("UPLOAD_ALREADY_COMPLETED", "upload session is already completed", served,
                     session=snap, diagnostics={"upload_id": session.id, "completed_at": session.completed_at})
    if session.state == "failed":
        return _fail("UPLOAD_FAILED", "upload session failed checksum verification", served,
                     session=snap, diagnostics={"upload_id": session.id, "failure_reason": session.failure_reason})
    supplied = request.get("checksum")
    if supplied is not None:
        length_errors = _validate_hex(supplied, ALGORITHMS[session.algorithm], "checksum")
        if length_errors:
            return _envelope(False, "INVALID_REQUEST", served, length_errors,
                             diagnostics={"upload_id": session.id})
        if session.expected_checksum is not None and supplied != session.expected_checksum:
            return _fail("INVALID_REQUEST", "checksum does not match the expected_checksum declared at creation", served,
                         session=snap, diagnostics={"upload_id": session.id})
    if len(session.chunks) < session.total_chunks:
        missing = session.total_chunks - len(session.chunks)
        return _fail("UPLOAD_INCOMPLETE", f"upload has {len(session.chunks)} of {session.total_chunks} chunks", served,
                     session=snap, diagnostics={"upload_id": session.id, "received": len(session.chunks),
                                                "total": session.total_chunks, "missing_count": missing,
                                                "next_index": len(session.chunks)})
    expected = supplied if supplied is not None else session.expected_checksum
    digest = hashlib.new(session.algorithm, b"".join(chunk.data for chunk in session.chunks)).hexdigest()
    session.computed_checksum = digest
    if expected is not None and digest != expected:
        session.state, session.failed_at, session.updated_at = "failed", now, now
        session.failure_reason = "checksum mismatch"
        return _fail("CHECKSUM_MISMATCH", "reassembled upload does not match the expected checksum", served,
                     session=store.snapshot(session),
                     diagnostics={"upload_id": session.id, "expected_checksum": expected, "computed_checksum": digest})
    session.state, session.completed_at, session.updated_at = "completed", now, now
    return _envelope(True, "UPLOAD_COMPLETED", version=served, session=store.snapshot(session),
                     checksum_verified=expected is not None, computed_checksum=digest)

def upload_status(registry: UploadRegistry, upload_id: Any,
                  version: Any = CONTRACT_VERSION) -> Dict[str, Any]:
    """Return the current snapshot for an upload session, applying expiry."""
    store = _require_registry(registry)
    served, version_errors = _negotiate_version(version)
    if version_errors or served is None:
        return _envelope(False, "UNSUPPORTED_VERSION", version_errors,
                         diagnostics={"requested_version": version})
    if not isinstance(upload_id, str) or not _UPLOAD_ID.match(upload_id):
        return _envelope(False, "INVALID_REQUEST", [f"upload_id {upload_id!r} must match upl- followed by at least 6 digits"], served)
    session = _find(store, upload_id)
    if session is None: return _not_found(upload_id, served)
    store._refresh(session, store.now())
    if session.state == "expired": return _expired(session, served)
    return _envelope(True, "UPLOAD_FOUND", version=served, session=store.snapshot(session))
```

## Tests

### Input

```yaml
filename: report.bin
total_size: 40
chunk_size: 16
algorithm: sha256
ttl_seconds: 3600
```

### Expected

```yaml
total_chunks: 3
created: true
completed: true
progress_percent: 100
```

```python
def _part(index, total=40, chunk=16):
    start = index * chunk
    return bytes((start + offset) % 251 for offset in range(min(chunk, total - start)))

def test_create_and_status_validation():
    registry = UploadRegistry(lambda: 1000)
    created = create_upload(registry, {"filename": "  report.bin  ", "total_size": 40, "chunk_size": 16,
                                       "metadata": {"owner": "ingest"}})
    assert created["ok"] is True and created["code"] == "UPLOAD_CREATED" and created["contract"] == "1.0"
    session = created["session"]
    assert session["id"] == "upl-000001" and session["state"] == "open" and session["total_chunks"] == 3
    assert session["filename"] == "report.bin" and session["content_type"] == "application/octet-stream"
    assert session["algorithm"] == "sha256" and session["expires_at"] == 4600 and session["next_index"] == 0
    assert session["received_chunks"] == [] and session["progress_percent"] == 0 and session["checksum"] is None
    status = upload_status(registry, "upl-000001")
    assert status["ok"] is True and status["code"] == "UPLOAD_FOUND" and status["session"] == session
    assert create_upload(registry, {"filename": "b.txt", "total_size": 1})["session"]["id"] == "upl-000002"
    bad = [{"filename": "../x", "total_size": 10}, {"filename": "", "total_size": 10},
           {"filename": "a/b", "total_size": 10}, {"filename": "a\\b", "total_size": 10},
           {"filename": ".", "total_size": 10}, {"filename": "a\x01b", "total_size": 10},
           {"filename": "a.bin", "total_size": 0}, {"filename": "a.bin", "total_size": MAX_UPLOAD_BYTES + 1},
           {"filename": "a.bin", "total_size": 10, "chunk_size": 15},
           {"filename": "a.bin", "total_size": 10, "chunk_size": MAX_CHUNK_SIZE + 1},
           {"filename": "a.bin", "total_size": MAX_UPLOAD_BYTES, "chunk_size": 16},
           {"filename": "a.bin", "total_size": 10, "algorithm": "md5"},
           {"filename": "a.bin", "total_size": 10, "expected_checksum": "abc"},
           {"filename": "a.bin", "total_size": 10, "expected_checksum": "A" * 64},
           {"filename": "a.bin", "total_size": 10, "ttl_seconds": 59},
           {"filename": "a.bin", "total_size": 10, "ttl_seconds": 86401},
           {"filename": "a.bin", "total_size": 10, "content_type": ""},
           {"filename": "a.bin", "total_size": 10, "unknown": 1},
           {"filename": "a.bin", "total_size": 10, "metadata": {"bad key": 1}},
           {"filename": "a.bin", "total_size": 10, "metadata": {"blob": "x" * 3000}},
           {"filename": "a.bin", "total_size": 10, "version": "2.0"}]
    for request in bad:
        response = create_upload(registry, request)
        expected = "UNSUPPORTED_VERSION" if request.get("version") == "2.0" else "INVALID_REQUEST"
        assert response["ok"] is False and response["code"] == expected, request
    assert create_upload(registry, None)["code"] == "INVALID_REQUEST"
    assert upload_status(registry, "upl-999999")["code"] == "UPLOAD_NOT_FOUND"
    assert upload_status(registry, "bad-id")["code"] == "INVALID_REQUEST"
    assert upload_status(registry, "upl-000001", version="2.0")["code"] == "UNSUPPORTED_VERSION"

def test_chunk_flow_ordering_and_completion():
    clock = [100]
    registry = UploadRegistry(lambda: clock[0])
    session_id = create_upload(registry, {"filename": "report.bin", "total_size": 40, "chunk_size": 16})["session"]["id"]
    def payload(index, data=None, **overrides):
        raw = _part(index) if data is None else data
        chunk = {"upload_id": session_id, "index": index, "offset": index * 16,
                 "data": encode_chunk(raw), "checksum": chunk_checksum(raw)}
        chunk.update(overrides)
        return chunk
    clock[0] = 110
    accepted = upload_chunk(registry, payload(0))
    assert accepted["ok"] is True and accepted["code"] == "UPLOAD_CHUNK_ACCEPTED"
    assert accepted["session"]["received_bytes"] == 16 and accepted["session"]["progress_percent"] == 40
    assert accepted["session"]["next_index"] == 1 and accepted["session"]["expires_at"] == 110 + 3600
    assert accepted["next_index"] == 1 and accepted["chunk"]["size"] == 16
    assert upload_chunk(registry, payload(0))["code"] == "DUPLICATE_CHUNK"
    assert upload_chunk(registry, payload(0, offset=8))["code"] == "OVERLAP"
    assert upload_chunk(registry, payload(2))["code"] == "OUT_OF_ORDER"
    assert upload_chunk(registry, payload(1, offset=15))["code"] == "INVALID_OFFSET"
    assert upload_chunk(registry, payload(1, data=_part(1)[:8]))["code"] == "INVALID_CHUNK_SIZE"
    assert upload_chunk(registry, payload(1, checksum="0" * 64))["code"] == "CHECKSUM_MISMATCH"
    bad_b64 = {"upload_id": session_id, "index": 1, "offset": 16, "data": "not base64!", "checksum": "0" * 64}
    assert upload_chunk(registry, bad_b64)["code"] == "INVALID_REQUEST"
    assert upload_chunk(registry, payload(1, checksum="xyz"))["code"] == "INVALID_REQUEST"
    bad_index = {"upload_id": session_id, "index": 9, "offset": 144,
                 "data": encode_chunk(_part(1)), "checksum": chunk_checksum(_part(1))}
    assert upload_chunk(registry, bad_index)["code"] == "INVALID_INDEX"
    incomplete = complete_upload(registry, {"upload_id": session_id})
    assert incomplete["code"] == "UPLOAD_INCOMPLETE" and incomplete["diagnostics"]["next_index"] == 1
    assert incomplete["diagnostics"]["missing_count"] == 2 and incomplete["session"]["next_index"] == 1
    assert upload_chunk(registry, payload(1))["code"] == "UPLOAD_CHUNK_ACCEPTED"
    clock[0] = 120
    assert upload_chunk(registry, payload(2))["ok"] is True
    assert upload_status(registry, session_id)["session"]["next_index"] is None
    full = b"".join(_part(i) for i in range(3))
    done = complete_upload(registry, {"upload_id": session_id})
    assert done["ok"] is True and done["code"] == "UPLOAD_COMPLETED"
    assert done["checksum_verified"] is False and done["computed_checksum"] == chunk_checksum(full)
    assert done["session"]["state"] == "completed" and done["session"]["progress_percent"] == 100
    assert done["session"]["received_bytes"] == 40 and done["session"]["completed_at"] == 120
    assert done["session"]["checksum"] == chunk_checksum(full)
    assert upload_chunk(registry, payload(0))["code"] == "UPLOAD_ALREADY_COMPLETED"
    assert complete_upload(registry, {"upload_id": session_id})["code"] == "UPLOAD_ALREADY_COMPLETED"

def test_sha512_checksum_failure_and_verification():
    registry = UploadRegistry(lambda: 500)
    raw = b"0123456789abcdef"
    full_sha512 = chunk_checksum(raw, "sha512")
    expected_ok = create_upload(registry, {"filename": "one.bin", "total_size": 16, "algorithm": "sha512",
                                           "expected_checksum": full_sha512})["session"]["id"]
    accepted = upload_chunk(registry, {"upload_id": expected_ok, "index": 0, "offset": 0,
                                       "data": encode_chunk(raw), "checksum": chunk_checksum(raw, "sha512")})
    assert accepted["ok"] is True and accepted["session"]["total_chunks"] == 1
    done = complete_upload(registry, {"upload_id": expected_ok})
    assert done["ok"] is True and done["checksum_verified"] is True and done["computed_checksum"] == full_sha512
    bad_expected = create_upload(registry, {"filename": "two.bin", "total_size": 16,
                                            "expected_checksum": "0" * 64})["session"]["id"]
    upload_chunk(registry, {"upload_id": bad_expected, "index": 0, "offset": 0,
                            "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
    failed = complete_upload(registry, {"upload_id": bad_expected})
    assert failed["ok"] is False and failed["code"] == "CHECKSUM_MISMATCH"
    assert failed["session"]["state"] == "failed" and failed["session"]["failure_reason"] == "checksum mismatch"
    assert failed["diagnostics"]["computed_checksum"] == chunk_checksum(raw) and failed["session"]["checksum"] == chunk_checksum(raw)
    assert upload_status(registry, bad_expected)["session"]["state"] == "failed"
    assert complete_upload(registry, {"upload_id": bad_expected})["code"] == "UPLOAD_FAILED"
    assert upload_chunk(registry, {"upload_id": bad_expected, "index": 0, "offset": 0,
                                   "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})["code"] == "UPLOAD_FAILED"
    supplied = create_upload(registry, {"filename": "three.bin", "total_size": 16})["session"]["id"]
    upload_chunk(registry, {"upload_id": supplied, "index": 0, "offset": 0,
                            "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
    assert complete_upload(registry, {"upload_id": supplied, "checksum": "f" * 64})["code"] == "CHECKSUM_MISMATCH"
    declared = create_upload(registry, {"filename": "four.bin", "total_size": 16,
                                        "expected_checksum": chunk_checksum(raw)})["session"]["id"]
    upload_chunk(registry, {"upload_id": declared, "index": 0, "offset": 0,
                            "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
    conflict = complete_upload(registry, {"upload_id": declared, "checksum": "1" * 64})
    assert conflict["code"] == "INVALID_REQUEST" and upload_status(registry, declared)["session"]["state"] == "open"
    assert complete_upload(registry, {"upload_id": declared})["code"] == "UPLOAD_COMPLETED"
    assert complete_upload(registry, {"upload_id": "upl-999999"})["code"] == "UPLOAD_NOT_FOUND"
    assert upload_chunk(registry, {"upload_id": "bad", "index": 0, "offset": 0, "data": "QQ==", "checksum": "0" * 64})["code"] == "INVALID_REQUEST"

def test_expiry_clock_and_deep_copy():
    clock = [100]
    registry = UploadRegistry(lambda: clock[0])
    session_id = create_upload(registry, {"filename": "exp.bin", "total_size": 16, "ttl_seconds": 60,
                                          "metadata": {"nested": {"tags": ["a"]}}})["session"]["id"]
    raw = _part(0, total=16)
    clock[0] = 159
    assert upload_status(registry, session_id)["session"]["state"] == "open"
    chunk = {"upload_id": session_id, "index": 0, "offset": 0, "data": encode_chunk(raw), "checksum": chunk_checksum(raw)}
    clock[0] = 160
    assert upload_status(registry, session_id)["code"] == "UPLOAD_EXPIRED"
    assert upload_chunk(registry, chunk)["code"] == "UPLOAD_EXPIRED"
    assert complete_upload(registry, {"upload_id": session_id})["code"] == "UPLOAD_EXPIRED"

    sliding = create_upload(registry, {"filename": "slide.bin", "total_size": 16, "ttl_seconds": 60})["session"]
    clock[0] = 190
    accepted = upload_chunk(registry, {"upload_id": sliding["id"], "index": 0, "offset": 0,
                                       "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
    assert accepted["session"]["expires_at"] == 250 and accepted["session"]["state"] == "open"
    clock[0] = 249
    assert upload_status(registry, sliding["id"])["session"]["state"] == "open"
    completed = complete_upload(registry, {"upload_id": sliding["id"]})
    assert completed["code"] == "UPLOAD_COMPLETED"
    clock[0] = 10_000
    assert upload_status(registry, sliding["id"])["session"]["state"] == "completed"

    copy_id = create_upload(registry, {"filename": "copy.bin", "total_size": 16,
                                       "metadata": {"nested": {"tags": ["a"]}}})["session"]["id"]
    view = upload_status(registry, copy_id)["session"]
    view["metadata"]["nested"]["tags"].append("mutated")
    assert upload_status(registry, copy_id)["session"]["metadata"]["nested"] == {"tags": ["a"]}
    clock[0] = 5
    assert registry.now() == 10_000
    for bad_clock in (lambda: -1, lambda: True, lambda: 1.5, lambda: "10"):
        try:
            UploadRegistry(bad_clock).now()
        except ValueError:
            continue
        raise AssertionError("invalid clock readings must be rejected")
    try:
        UploadRegistry(None)
    except TypeError:
        pass
    else:
        raise AssertionError("clock must be callable")
    for bad_data in ("not bytes", 5, None):
        try:
            encode_chunk(bad_data)
        except TypeError:
            continue
        raise AssertionError("encode_chunk must require bytes")
    try:
        chunk_checksum(raw, "md5")
    except ValueError:
        pass
    else:
        raise AssertionError("unsupported algorithm must raise")
```

## Examples

### Example 1: Create, Upload Three Chunks, and Complete

```python
CLOCK = [1_700_000_000]
registry = UploadRegistry(lambda: CLOCK[0])
session = create_upload(registry, {"filename": "report.bin", "total_size": 40, "chunk_size": 16,
                                    "algorithm": "sha256", "ttl_seconds": 3600})["session"]
print("created", session["id"], "chunks", session["total_chunks"], "next", session["next_index"])
for index in range(session["total_chunks"]):
    start, size = index * 16, min(16, 40 - index * 16)
    raw = bytes((start + i) % 251 for i in range(size))
    result = upload_chunk(registry, {"upload_id": session["id"], "index": index, "offset": start,
                                      "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
    assert result["ok"] is True
    print("chunk", index, "progress", result["session"]["progress_percent"])
done = complete_upload(registry, {"upload_id": session["id"]})
assert done["ok"] is True and done["session"]["state"] == "completed"
print("completed", done["code"], "checksum", done["computed_checksum"][:12], "verified", done["checksum_verified"])
# created upl-000001 chunks 3 next 0
# chunk 0 progress 40
# chunk 1 progress 80
# chunk 2 progress 100
# completed UPLOAD_COMPLETED checksum ... verified False
```

### Example 2: Reject a Duplicate Chunk and an Expired Session

```python
raw = bytes((i) % 251 for i in range(16))
again = upload_chunk(registry, {"upload_id": session["id"], "index": 0, "offset": 0,
                                 "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
assert again["code"] == "UPLOAD_ALREADY_COMPLETED"
expiring = create_upload(registry, {"filename": "exp.bin", "total_size": 16, "ttl_seconds": 60})["session"]
CLOCK[0] += 60
expired = upload_status(registry, expiring["id"])
assert expired["code"] == "UPLOAD_EXPIRED" and expired["session"]["state"] == "expired"
print("rejected", again["code"], "expired", expired["code"], "at", expired["diagnostics"]["expired_at"])
# rejected UPLOAD_ALREADY_COMPLETED expired UPLOAD_EXPIRED at 1700000060
```

## Conformance

A producer conforms when it creates sessions only through `create_upload`,
uploads strict base64 chunks with computed digests in index order, refreshes
before expiry and finalizes with `complete_upload`. A caller conforms when it
treats `INVALID_REQUEST`, `INVALID_OFFSET`, `INVALID_INDEX`, `INVALID_CHUNK_SIZE`,
`OUT_OF_ORDER` and `CHECKSUM_MISMATCH` as non-retryable for the same payload,
treats `DUPLICATE_CHUNK` and `OVERLAP` as evidence of a resent or misplaced
chunk, restarts with a new session after `UPLOAD_EXPIRED` or `UPLOAD_FAILED`,
and polls progress with `upload_status`.

## Failure Modes

| Failure | Result | Code | Caller action | Producer action |
|---------|--------|------|---------------|-----------------|
| Bad declaration or version | No session | `INVALID_REQUEST` / `UNSUPPORTED_VERSION` | Fix fields | Validate before creating |
| Too many chunks | No session | `INVALID_REQUEST` | Increase chunk size or reduce size | Enforce 4096 chunk limit |
| Unknown session id | No snapshot | `UPLOAD_NOT_FOUND` | Re-check id | Never fabricate sessions |
| Open session past deadline | State `expired` | `UPLOAD_EXPIRED` | Create a new session | Apply inclusive expiry |
| Replayed accepted chunk | Unchanged | `DUPLICATE_CHUNK` | Ignore retry | Keep first chunk bytes |
| Same index, different offset | Unchanged | `OVERLAP` | Send the original offset | Reject overlapping writes |
| Gap in chunk index | Unchanged | `OUT_OF_ORDER` | Send `expected_index` first | Report expected index |
| Offset not aligned to index | Unchanged | `INVALID_OFFSET` | Compute `index * chunk_size` | Report expected offset |
| Bad base64 or digest shape | Unchanged | `INVALID_REQUEST` | Fix encoding | Validate before decoding |
| Wrong decoded byte length | Unchanged | `INVALID_CHUNK_SIZE` | Send exact chunk size | Report expected size |
| Chunk digest differs | Unchanged | `CHECKSUM_MISMATCH` | Re-read source bytes | Report computed digest |
| Completion missing chunks | Snapshot returned | `UPLOAD_INCOMPLETE` | Upload from `next_index` | Report missing count |
| Full digest mismatch | State `failed` | `CHECKSUM_MISMATCH` | Create a new session | Store failed state and digest |
| Complete after completion | Snapshot returned | `UPLOAD_ALREADY_COMPLETED` | Stop retrying | Keep first completion |
| Backward clock reading | Deadlines unchanged | none | Keep monotonic clocks | Clamp to highest reading |

## Quick Reference

```python
clock = [1_700_000_000]
registry = UploadRegistry(lambda: clock[0])
created = create_upload(registry, {"filename": "a.bin", "total_size": 16, "chunk_size": 16})
upload_id = created["session"]["id"]
raw = b"0123456789abcdef"
upload_chunk(registry, {"upload_id": upload_id, "index": 0, "offset": 0,
                        "data": encode_chunk(raw), "checksum": chunk_checksum(raw)})
upload_status(registry, upload_id)
complete_upload(registry, {"upload_id": upload_id})
```

Bounds: total 1 to 16777216 bytes, chunk 16 to 1048576 bytes, at most 4096
chunks, TTL 60 to 86400 seconds (default 3600), metadata 16 keys and 2048 bytes.

## Related Modules

- [Paginated Search Interface](./interface.mam) — request/response sibling with
  strict validation and version negotiation.
- [Batch Operations Interface](./batch.mam) — async job sibling with injected
  clock states and structured status envelopes.
- [Streaming Events Interface](./streaming.mam) — push sibling with cursors,
  bounded buffers and injected-clock heartbeats.
- [Interface system composition](../system.mam) — root module and manifest.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Interface templates](../../../templates/interface/)
- [FIPS 180-4 Secure Hash Standard](https://csrc.nist.gov/pubs/fips/180-4/upd1/final)
- [RFC 4648 Base64 Encoding](https://www.rfc-editor.org/rfc/rfc4648)
