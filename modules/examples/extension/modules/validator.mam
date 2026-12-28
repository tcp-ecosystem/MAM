---
# MAM Metadata
id: example-validator-extension
name: Document Validator Extension Point
version: 2.0.0
type: extension

author: MAM Team

description: >
  Extension point for document validators. Extensions register descriptors
  with an id, phase, supported severities, media types, priority, and host API
  range. The host discovers validators deterministically, rejects duplicates
  and conflicts, runs every matching validator over an isolated document copy,
  skips incompatible host versions, and aggregates sorted structured
  diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - extension
  - validator
  - validation

dependencies: []

capabilities:
  - register_validator
  - unregister_validator
  - run_validators
  - list_validators

permissions:
  filesystem:
    - read
---

# Document Validator Extension Point

## Purpose

Documents pass through several gates before they are stored, approved, or
published. A host cannot anticipate every rule a team needs, so it exposes this
extension point: validators declare when they apply, which media types they
understand, what severities they may emit, and which host API range they
support. The host decides ordering, isolation, and aggregation.

A validator is a pure function from a document to findings. The host runs every
matching validator regardless of another validator's failure, normalizes each
finding into a structured diagnostic, and sorts the aggregate deterministically.
Incompatible validators stay registered but are skipped and reported, never
silently dropped and never loaded against an unsupported host.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| validator_id | string | Yes | Unique identifier matching `[a-z][a-z0-9_.-]*` |
| extension_id | string | Yes | Stable identifier of the providing extension |
| phase | string | Yes | One of `draft`, `review`, or `publish` |
| severities | list | Yes | Non-empty subset of `error`, `warning`, `info` |
| media_types | list | Yes | Non-empty list of patterns such as `text/*` or `*/*` |
| host_api_range | string | Yes | Comparator range the validator supports |
| handler | callable | Yes | Function from document and context to findings |
| priority | integer | No | Ordering weight in `[-1000, 1000]`, default `0` |
| description | string | No | Human-readable summary of the rule |
| document | object | Yes | Mapping with optional `id`, `media_type`, and content keys |
| phase | string | No | Gate to run in `run_validators`, default `publish` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| registration | object | Public validator descriptor without the handler |
| removed | boolean | `true` when `unregister_validator` removed a record |
| validators | list | Catalogue ordered by phase, priority, and validator id |
| result | object | Aggregated diagnostics, counts, executed, skipped, failed, trace |

## Capabilities

### register_validator

Validate a descriptor and store it after checking identifier naming, phase,
severities, media type patterns, host API range syntax, handler callability,
priority bounds, and global identifier uniqueness.

### unregister_validator

Remove a validator by identifier and return whether a record existed; unknown
identifiers are idempotent and return `false`.

### run_validators

Select matching validators for a phase and media type, skip incompatible host
versions, invoke each with an isolated document copy, normalize findings,
isolate validator failures, and return sorted diagnostics.

### list_validators

Return copied descriptors, optionally filtered by phase and media type, with a
`compatible` flag and an option to include incompatible registrations.

## Hook Contract

A validator handler has the signature `handler(document, context)` where
`document` is a deep copy of the input mapping and `context` is:

```text
{
  "validator_id": "core.required-title",
  "extension_id": "mam.core.docs",
  "phase": "draft",
  "media_type": "text/markdown",
  "host_api": "1.4.0",
  "document_id": "release-notes"
}
```

The host guarantees that:

- each matching validator runs once per gate with its own document copy;
- every validator runs even when an earlier validator raised an exception;
- findings are normalized, attributed to the declaring validator, sorted, and
  returned as immutable diagnostics;
- a handler may return `None`, a single finding mapping, or an iterable of
  finding mappings;
- a validator failure becomes an error diagnostic and marks the result invalid.

A handler guarantees that:

- it performs no network or filesystem I/O and returns deterministic findings;
- every finding has a `code`, a declared `severity`, and a non-empty `message`;
- optional `path`, `line`, and `context` keys use string, positive integer, and
  mapping values respectively;
- it emits only severities declared in its own descriptor.

## Discovery and Compatibility

- Validators register explicitly; the host never imports third-party modules.
- `host_api_range` is parsed strictly from comparators `>=`, `>`, `<=`, `<`,
  `=` applied to `MAJOR.MINOR.PATCH` versions. Malformed ranges fail at
  registration with `invalid_host_api_range`.
- A validator is compatible when its `host_api_range` contains the registry's
  `host_api`, default `1.4.0`. Registration accepts any syntactically valid
  range; incompatible validators are skipped at run time with reason
  `incompatible_host_api` and listed with `compatible: false`.
- A validator matches a run when its `phase` equals the requested phase and at
  least one of its media type patterns matches. Patterns support exact types,
  `type/*`, and `*/*`.
- Identifier conflicts are global: two extensions may not register the same
  `validator_id`, and registering an existing id fails with
  `duplicate_validator` while leaving the existing descriptor active.

## Rules

- `validator_id` matches `^[a-z][a-z0-9_.-]*$`; `extension_id` matches
  `^[a-z0-9][a-z0-9._-]*$`; extension ids are metadata only.
- Severities must be a non-empty sequence with no duplicates; they are stored
  in canonical order `error`, `warning`, `info`.
- Media types must be a non-empty sequence of `type/subtype` patterns with no
  duplicates; matching is case-insensitive and canonical storage is lowercase.
- Priority is an integer in `[-1000, 1000]`; booleans are rejected.
- Validators execute in descending priority order then ascending
  `validator_id`; registration order never affects execution or results.
- Diagnostics sort by severity rank, path, line, code, validator id, message.
- A finding with an undeclared severity yields `undeclared_severity`; a
  malformed finding yields `invalid_finding`; both are error diagnostics.
- A rejected registration leaves the registry unchanged, and catalogue entries
  are copies without handler references.
- No filesystem, network, clock, or environment access occurs in any capability.

## Workflow

```mermaid
flowchart TD
    A[extension declares validator] --> B[register_validator]
    B --> C{descriptor valid}
    C -->|no| R[reject atomically]
    C -->|yes| D{validator_id unique}
    D -->|no| R
    D -->|yes| E[store descriptor]
    E --> F[run_validators document phase]
    F --> G[sort by priority desc then validator_id]
    G --> H{phase matches}
    H -->|no| S[skip phase_mismatch recorded]
    H -->|yes| I{media type matches}
    I -->|no| S2[skip media_type_mismatch recorded]
    I -->|yes| J{host_api_range contains host}
    J -->|no| S3[skip incompatible_host_api recorded]
    J -->|yes| K[invoke with copied document]
    K --> L{validator raised or finding invalid}
    L -->|yes| M[record validator_failed or invalid_finding]
    L -->|no| N[normalize and collect findings]
    M --> O[continue with remaining validators]
    N --> O
    O --> P[sort diagnostics and return result]
    E --> Q[list_validators or unregister_validator]
```

## Python

```python
from __future__ import annotations

import copy
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

HOST_API = "1.4.0"
HOST_API_RANGE = ">=1.0.0 <2.0.0"
PHASES = ("draft", "review", "publish")
SEVERITIES = ("error", "warning", "info")
SEVERITY_RANK = {"error": 0, "warning": 1, "info": 2}
IDENTIFIER = re.compile(r"^[a-z][a-z0-9_.-]*$")
EXTENSION_ID = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
MEDIA_PATTERN = re.compile(r"^(\*|[a-z0-9!#$&^_.+-]+)/(\*|[a-z0-9!#$&^_.+-]+)$")
VERSION = re.compile(r"^\d+\.\d+\.\d+$")
CONSTRAINT = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")


@dataclass(frozen=True)
class Finding:
    """Structured diagnostic emitted by a validator or synthesized by the host."""

    validator_id: str
    extension_id: str
    phase: str
    code: str
    severity: str
    message: str
    path: str = "$"
    line: Optional[int] = None
    context: Mapping[str, Any] = field(default_factory=dict)

    def sort_key(self) -> Tuple[int, str, int, str, str, str]:
        """Deterministic ordering key for aggregated diagnostics."""
        return (SEVERITY_RANK[self.severity], self.path, self.line or 0,
                self.code, self.validator_id, self.message)

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"validator_id": self.validator_id, "extension_id": self.extension_id,
                "phase": self.phase, "code": self.code, "severity": self.severity,
                "message": self.message, "path": self.path, "line": self.line,
                "context": dict(self.context)}


class ValidatorError(ValueError):
    """Structured error for invalid validator operations."""

    def __init__(self, code: str, message: str, diagnostics: Iterable[Finding] = ()) -> None:
        super().__init__(message)
        self.code = code
        self.diagnostics: Tuple[Finding, ...] = tuple(diagnostics)

    def to_dict(self) -> Dict[str, Any]:
        """Return a serialisable error description."""
        return {"code": self.code, "message": str(self),
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


class _FindingRejected(ValueError):
    """Internal signal for a malformed finding returned by a validator."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class ValidatorDescriptor:
    """Registration record; the handler stays private to the host."""

    validator_id: str
    extension_id: str
    phase: str
    severities: Tuple[str, ...]
    media_types: Tuple[str, ...]
    host_api_range: str
    priority: int
    handler: Callable[[Mapping[str, Any], Dict[str, Any]], Any]
    description: str = ""

    def public(self, host_api: str) -> Dict[str, Any]:
        """Return the public descriptor including live compatibility."""
        return {"validator_id": self.validator_id, "extension_id": self.extension_id,
                "phase": self.phase, "severities": list(self.severities),
                "media_types": list(self.media_types), "host_api_range": self.host_api_range,
                "priority": self.priority, "description": self.description,
                "compatible": _range_contains(self.host_api_range, host_api)}


@dataclass(frozen=True)
class RunResult:
    """Immutable outcome of one validation gate."""

    document_id: str
    phase: str
    media_type: str
    host_api: str
    diagnostics: Tuple[Finding, ...]
    executed: Tuple[str, ...]
    skipped: Tuple[Dict[str, Any], ...]
    failed: Tuple[str, ...]
    trace: Tuple[Dict[str, Any], ...]

    @property
    def valid(self) -> bool:
        """True when no validator failed and no error diagnostic was emitted."""
        return not self.failed and not any(item.severity == "error" for item in self.diagnostics)

    @property
    def counts(self) -> Dict[str, int]:
        """Severity histogram for the aggregated diagnostics."""
        return {severity: sum(1 for item in self.diagnostics if item.severity == severity)
                for severity in SEVERITIES}

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary suitable for reporting."""
        return {"document_id": self.document_id, "phase": self.phase, "media_type": self.media_type,
                "host_api": self.host_api, "valid": self.valid, "counts": self.counts,
                "diagnostics": [item.to_dict() for item in self.diagnostics],
                "executed": list(self.executed), "skipped": [dict(item) for item in self.skipped],
                "failed": list(self.failed), "trace": [dict(item) for item in self.trace]}


def _version_tuple(version: str, code: str = "invalid_host_api") -> Tuple[int, int, int]:
    """Parse a strict MAJOR.MINOR.PATCH version string."""
    if not isinstance(version, str) or not VERSION.match(version):
        raise ValidatorError(code, f"version must be MAJOR.MINOR.PATCH, got {version!r}")
    major, minor, patch = (int(part) for part in version.split("."))
    return major, minor, patch


def _parse_range(spec: str) -> List[Tuple[str, Tuple[int, int, int]]]:
    """Parse a comparator range string strictly."""
    if not isinstance(spec, str) or not spec.strip():
        raise _error("invalid_host_api_range", "host_api_range must be a non-empty string")
    constraints: List[Tuple[str, Tuple[int, int, int]]] = []
    position = 0
    for match in CONSTRAINT.finditer(spec):
        if spec[position:match.start()].strip():
            raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
        constraints.append((match.group(1), _version_tuple(match.group(2), "invalid_host_api_range")))
        position = match.end()
    if spec[position:].strip() or not constraints:
        raise _error("invalid_host_api_range", f"cannot parse host API range {spec!r}")
    return constraints


def _range_contains(spec: str, version: str) -> bool:
    """Return True when version satisfies every comparator in spec."""
    current = _version_tuple(version)
    for operator, target in _parse_range(spec):
        order = (current > target) - (current < target)
        if operator == ">=" and order < 0 or operator == ">" and order <= 0:
            return False
        if operator == "<=" and order > 0 or operator == "<" and order >= 0 or operator == "=" and order != 0:
            return False
    return True


def _media_matches(patterns: Sequence[str], media_type: str) -> bool:
    """Return True when any pattern matches the concrete media type."""
    kind, subtype = media_type.split("/", 1)
    for pattern in patterns:
        p_kind, p_subtype = pattern.split("/", 1)
        if (p_kind == "*" or p_kind == kind) and (p_subtype == "*" or p_subtype == subtype):
            return True
    return False


def _error(code: str, message: str, **context: Any) -> ValidatorError:
    """Build a structured registry error with one host diagnostic."""
    finding = Finding("host", "mam.host", "registry", code, "error", message, "$", None, context)
    return ValidatorError(code, message, [finding])


def _normalize_finding(item: Any, entry: ValidatorDescriptor) -> Finding:
    """Validate and normalize one finding returned by a validator."""
    if not isinstance(item, Mapping):
        raise _FindingRejected("invalid_finding", "finding must be a mapping")
    code = item.get("code")
    if not isinstance(code, str) or not IDENTIFIER.match(code):
        raise _FindingRejected("invalid_finding", f"finding code {code!r} must match [a-z][a-z0-9_.-]*")
    severity = item.get("severity")
    if severity not in SEVERITIES:
        raise _FindingRejected("invalid_finding", f"finding severity {severity!r} is not recognised")
    if severity not in entry.severities:
        raise _FindingRejected("undeclared_severity",
                               f"validator {entry.validator_id} returned severity {severity!r} "
                               f"outside declared {list(entry.severities)}")
    message = item.get("message")
    if not isinstance(message, str) or not message.strip():
        raise _FindingRejected("invalid_finding", "finding message must be a non-empty string")
    path = item.get("path", "$")
    if not isinstance(path, str) or not path:
        raise _FindingRejected("invalid_finding", "finding path must be a non-empty string")
    line = item.get("line")
    if line is not None and (isinstance(line, bool) or not isinstance(line, int) or line < 1):
        raise _FindingRejected("invalid_finding", "finding line must be a positive integer or None")
    extra = item.get("context", {})
    if not isinstance(extra, Mapping):
        raise _FindingRejected("invalid_finding", "finding context must be a mapping")
    return Finding(entry.validator_id, entry.extension_id, entry.phase, code, severity,
                   message.strip(), path, line, dict(extra))


class ValidatorRegistry:
    """Host-side registry and runner for document validator extensions."""

    def __init__(self, host_api: str = HOST_API) -> None:
        _version_tuple(host_api)
        self.host_api = host_api
        self._entries: Dict[str, ValidatorDescriptor] = {}

    def register_validator(self, validator_id: str, extension_id: str, phase: str,
                           severities: Sequence[str], media_types: Sequence[str],
                           host_api_range: str,
                           handler: Callable[[Mapping[str, Any], Dict[str, Any]], Any],
                           priority: int = 0, description: str = "") -> Dict[str, Any]:
        """Register a validator descriptor after full contract validation."""
        if not isinstance(validator_id, str) or not IDENTIFIER.match(validator_id):
            raise _error("invalid_validator_id", f"validator_id {validator_id!r} must match [a-z][a-z0-9_.-]*")
        if not isinstance(extension_id, str) or not EXTENSION_ID.match(extension_id):
            raise _error("invalid_extension_id", f"extension_id {extension_id!r} must match [a-z0-9][a-z0-9._-]*")
        if phase not in PHASES:
            raise _error("invalid_phase", f"phase must be one of {PHASES}, got {phase!r}")
        if isinstance(severities, (str, bytes)) or not isinstance(severities, Sequence) or not severities:
            raise _error("invalid_severities", "severities must be a non-empty sequence")
        if len(set(severities)) != len(severities) or any(item not in SEVERITIES for item in severities):
            raise _error("invalid_severities", f"severities must be unique values from {SEVERITIES}")
        canonical_severities = tuple(item for item in SEVERITIES if item in severities)
        if isinstance(media_types, (str, bytes)) or not isinstance(media_types, Sequence) or not media_types:
            raise _error("invalid_media_types", "media_types must be a non-empty sequence")
        canonical_media = tuple(str(item).lower() for item in media_types)
        if len(set(canonical_media)) != len(canonical_media) or any(
                not isinstance(item, str) or not MEDIA_PATTERN.match(item) for item in canonical_media):
            raise _error("invalid_media_types", "media_types must be unique type/subtype patterns")
        _parse_range(host_api_range)
        if not callable(handler):
            raise _error("invalid_handler", "handler must be callable")
        if isinstance(priority, bool) or not isinstance(priority, int) or not -1000 <= priority <= 1000:
            raise _error("invalid_priority", "priority must be an integer within [-1000, 1000]")
        if not isinstance(description, str):
            raise _error("invalid_description", "description must be a string")
        if validator_id in self._entries:
            existing = self._entries[validator_id]
            raise _error("duplicate_validator",
                         f"validator {validator_id!r} is already provided by {existing.extension_id}",
                         existing_extension=existing.extension_id, phase=existing.phase)
        entry = ValidatorDescriptor(validator_id, extension_id, phase, canonical_severities,
                                    canonical_media, host_api_range, priority, handler, description)
        self._entries[validator_id] = entry
        return entry.public(self.host_api)

    def unregister_validator(self, validator_id: str) -> bool:
        """Remove a validator by id, returning False when unknown."""
        if not isinstance(validator_id, str) or not IDENTIFIER.match(validator_id):
            raise _error("invalid_validator_id", f"validator_id {validator_id!r} must match [a-z][a-z0-9_.-]*")
        return self._entries.pop(validator_id, None) is not None

    def list_validators(self, phase: Optional[str] = None, media_type: Optional[str] = None,
                        include_incompatible: bool = False) -> List[Dict[str, Any]]:
        """Return public descriptors in deterministic catalogue order."""
        if phase is not None and phase not in PHASES:
            raise _error("invalid_phase", f"phase must be one of {PHASES}, got {phase!r}")
        if media_type is not None:
            if not isinstance(media_type, str) or not MEDIA_PATTERN.match(media_type.lower()) or "*" in media_type:
                raise _error("invalid_media_type", f"media_type must be a concrete type/subtype, got {media_type!r}")
            media_type = media_type.lower()
        ordered = sorted(self._entries.values(),
                         key=lambda entry: (PHASES.index(entry.phase), -entry.priority, entry.validator_id))
        catalogue: List[Dict[str, Any]] = []
        for entry in ordered:
            if phase is not None and entry.phase != phase:
                continue
            if media_type is not None and not _media_matches(entry.media_types, media_type):
                continue
            public = entry.public(self.host_api)
            if public["compatible"] or include_incompatible:
                catalogue.append(public)
        return catalogue

    def run_validators(self, document: Mapping[str, Any], phase: str = "publish",
                       media_type: Optional[str] = None) -> RunResult:
        """Run every matching validator over an isolated document copy."""
        if phase not in PHASES:
            raise _error("invalid_phase", f"phase must be one of {PHASES}, got {phase!r}")
        if not isinstance(document, Mapping):
            raise _error("invalid_document", "document must be a mapping")
        document_id = document.get("id", "anonymous")
        if not isinstance(document_id, str) or not document_id.strip():
            raise _error("invalid_document", "document id must be a non-empty string")
        media_type = media_type if media_type is not None else document.get("media_type", "text/plain")
        if not isinstance(media_type, str) or "*" in media_type or not MEDIA_PATTERN.match(media_type.lower()):
            raise _error("invalid_media_type", f"media_type must be a concrete type/subtype, got {media_type!r}")
        media_type = media_type.lower()
        try:
            copy.deepcopy(dict(document))
        except Exception as exc:
            raise _error("invalid_document", f"document must be deep-copyable: {exc}") from exc
        ordered = sorted(self._entries.values(), key=lambda entry: (-entry.priority, entry.validator_id))
        collected: List[Finding] = []
        executed: List[str] = []
        skipped: List[Dict[str, Any]] = []
        failed: List[str] = []
        trace: List[Dict[str, Any]] = []
        for entry in ordered:
            reasons: List[str] = []
            if entry.phase != phase:
                reasons.append("phase_mismatch")
            if not _media_matches(entry.media_types, media_type):
                reasons.append("media_type_mismatch")
            if not _range_contains(entry.host_api_range, self.host_api):
                reasons.append("incompatible_host_api")
            if reasons:
                skipped.append({"validator_id": entry.validator_id, "reasons": reasons})
                trace.append({"validator_id": entry.validator_id, "priority": entry.priority,
                              "outcome": "skipped", "reasons": reasons})
                continue
            executed.append(entry.validator_id)
            context = {"validator_id": entry.validator_id, "extension_id": entry.extension_id,
                       "phase": entry.phase, "media_type": media_type,
                       "host_api": self.host_api, "document_id": document_id}
            try:
                raw = entry.handler(copy.deepcopy(dict(document)), context)
            except Exception as exc:
                diagnostic = Finding(entry.validator_id, entry.extension_id, entry.phase,
                                     "validator_failed", "error",
                                     f"validator {entry.validator_id} failed: {type(exc).__name__}: {exc}",
                                     "$", None, {"exception": type(exc).__name__})
                collected.append(diagnostic)
                failed.append(entry.validator_id)
                trace.append({"validator_id": entry.validator_id, "priority": entry.priority,
                              "outcome": "error", "code": "validator_failed"})
                continue
            if raw is None:
                items: List[Any] = []
            elif isinstance(raw, Mapping):
                items = [raw]
            else:
                try:
                    items = list(raw)
                except TypeError:
                    items = None  # type: ignore[assignment]
            try:
                if items is None:
                    raise _FindingRejected("invalid_finding",
                                           "validator must return None, a mapping, or an iterable of mappings")
                produced = [_normalize_finding(item, entry) for item in items]
            except _FindingRejected as exc:
                diagnostic = Finding(entry.validator_id, entry.extension_id, entry.phase,
                                     exc.code, "error", f"validator {entry.validator_id}: {exc}",
                                     "$", None, {"validator_id": entry.validator_id})
                collected.append(diagnostic)
                failed.append(entry.validator_id)
                trace.append({"validator_id": entry.validator_id, "priority": entry.priority,
                              "outcome": "error", "code": exc.code})
                continue
            collected.extend(produced)
            trace.append({"validator_id": entry.validator_id, "priority": entry.priority,
                          "outcome": "success", "findings": len(produced)})
        diagnostics = tuple(sorted(collected, key=lambda item: item.sort_key()))
        return RunResult(document_id, phase, media_type, self.host_api, diagnostics,
                         tuple(executed), tuple(skipped), tuple(failed), tuple(trace))


def _check_title(document: Mapping[str, Any], context: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Draft gate: require a non-empty title."""
    title = document.get("title")
    if isinstance(title, str) and title.strip():
        return []
    return [{"code": "missing_title", "severity": "error", "path": "title",
             "message": "document title must be a non-empty string"}]


def _check_word_budget(document: Mapping[str, Any], context: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Review gate: warn when the document exceeds twelve words."""
    content = document.get("content", "")
    words = content.split() if isinstance(content, str) else []
    if len(words) <= 12:
        return []
    return [{"code": "long_document", "severity": "warning", "path": "content",
             "message": f"document has {len(words)} words, budget is 12",
             "context": {"words": len(words)}}]


def _check_tags(document: Mapping[str, Any], context: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Publish gate: require at least one non-empty tag."""
    tags = document.get("tags")
    if isinstance(tags, list) and any(isinstance(tag, str) and tag.strip() for tag in tags):
        return []
    return [{"code": "missing_tags", "severity": "error", "path": "tags",
             "message": "document must carry at least one tag"}]


def build_host() -> ValidatorRegistry:
    """Build a host with draft, review, and publish built-in validators."""
    registry = ValidatorRegistry()
    registry.register_validator("core.required-title", "mam.core.docs", "draft", ["error"],
                                ["text/markdown"], ">=1.0.0 <2.0.0", _check_title, priority=10,
                                description="Requires a non-empty title")
    registry.register_validator("core.word-budget", "mam.core.docs", "review", ["warning"],
                                ["text/*"], ">=1.0.0 <2.0.0", _check_word_budget, priority=5,
                                description="Warns above twelve words")
    registry.register_validator("core.required-tags", "mam.core.docs", "publish", ["error"],
                                ["text/markdown"], ">=1.0.0 <2.0.0", _check_tags, priority=1,
                                description="Requires at least one tag")
    return registry
```

## Tests

### Input

```yaml
validator_id: acme.no-banned-words
extension_id: com.acme.docs
phase: publish
severities: [error, warning]
media_types: [text/markdown]
host_api_range: ">=1.0.0 <2.0.0"
priority: 20
```

### Expected

```yaml
accepted: true
compatible: true
listed_first_in_publish: true
```

```python
def test_builtin_host_catalogue_is_ordered_and_filtered():
    host = build_host()
    listed = host.list_validators()
    assert [item["validator_id"] for item in listed] == [
        "core.required-title", "core.word-budget", "core.required-tags"]
    assert [item["phase"] for item in listed] == ["draft", "review", "publish"]
    assert all("handler" not in item and item["compatible"] is True for item in listed)
    assert [item["validator_id"] for item in host.list_validators(phase="draft")] == ["core.required-title"]
    assert [item["validator_id"] for item in host.list_validators(media_type="application/json")] == []


def test_register_duplicate_is_atomic_and_keeps_existing():
    host = build_host()
    before = host.list_validators()
    try:
        host.register_validator("core.required-title", "com.other", "publish", ["warning"],
                                ["*/*"], ">=1.0.0 <2.0.0", lambda doc, ctx: [])
    except ValidatorError as exc:
        assert exc.code == "duplicate_validator"
        assert exc.diagnostics[0].context["existing_extension"] == "mam.core.docs"
    else:
        raise AssertionError("expected duplicate_validator")
    assert host.list_validators() == before


def test_invalid_descriptors_are_rejected_with_stable_codes():
    host = ValidatorRegistry()
    ok = lambda doc, ctx: []
    cases = [
        ("invalid_validator_id", dict(validator_id="Bad.Id", extension_id="com.acme", phase="draft",
                                      severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_extension_id", dict(validator_id="acme.rule", extension_id="Com.Acme", phase="draft",
                                      severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_phase", dict(validator_id="acme.rule", extension_id="com.acme", phase="final",
                               severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_severities", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                    severities=[], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_severities", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                    severities=["error", "fatal"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_severities", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                    severities=["error", "error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_media_types", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                     severities=["error"], media_types=[], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_media_types", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                     severities=["error"], media_types=["markdown"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_media_types", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                     severities=["error"], media_types=["text/*", "TEXT/*"], host_api_range=">=1.0.0 <2.0.0")),
        ("invalid_host_api_range", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                        severities=["error"], media_types=["*/*"], host_api_range="~1.2.0")),
        ("invalid_handler", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                 severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0",
                                 handler="nope")),
        ("invalid_priority", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                  severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0",
                                  priority=True)),
        ("invalid_description", dict(validator_id="acme.rule", extension_id="com.acme", phase="draft",
                                     severities=["error"], media_types=["*/*"], host_api_range=">=1.0.0 <2.0.0",
                                     description=42)),
    ]
    for expected_code, kwargs in cases:
        if "handler" not in kwargs:
            kwargs["handler"] = ok
        try:
            host.register_validator(**kwargs)
        except ValidatorError as exc:
            assert exc.code == expected_code, (expected_code, exc.code)
            assert exc.diagnostics[0].severity == "error"
        else:
            raise AssertionError(f"expected {expected_code} for {kwargs}")
    assert host.list_validators() == []


def test_run_aggregates_and_sorts_diagnostics_deterministically():
    host = ValidatorRegistry()
    doc = {"id": "guide", "media_type": "text/markdown", "title": "", "tags": []}

    def alpha(document, context):
        return [
            {"code": "zeta.issue", "severity": "warning", "message": "warning z", "path": "b", "line": 2},
            {"code": "alpha.issue", "severity": "error", "message": "error a", "path": "a", "line": 5},
        ]

    def beta(document, context):
        return {"code": "beta.issue", "severity": "error", "message": "error b", "path": "a", "line": 3}

    def gamma(document, context):
        return [{"code": "info.issue", "severity": "info", "message": "note", "path": "a"}]

    host.register_validator("acme.alpha", "com.acme", "publish", ["error", "warning"],
                            ["text/markdown"], ">=1.0.0 <2.0.0", alpha, priority=10)
    host.register_validator("acme.beta", "com.acme", "publish", ["error"],
                            ["text/*"], ">=1.0.0 <2.0.0", beta, priority=10)
    host.register_validator("acme.gamma", "com.other", "publish", ["info"],
                            ["*/*"], ">=1.0.0 <2.0.0", gamma, priority=1)
    result = host.run_validators(doc, phase="publish")
    assert result.valid is False
    assert result.executed == ("acme.alpha", "acme.beta", "acme.gamma")
    ordered = [(item.severity, item.path, item.line, item.code, item.validator_id)
               for item in result.diagnostics]
    assert ordered == [
        ("error", "a", 3, "beta.issue", "acme.beta"),
        ("error", "a", 5, "alpha.issue", "acme.alpha"),
        ("warning", "b", 2, "zeta.issue", "acme.alpha"),
        ("info", "a", None, "info.issue", "acme.gamma"),
    ]
    assert result.counts == {"error": 2, "warning": 1, "info": 1}
    assert result.to_dict()["counts"] == result.counts
    assert all(item.extension_id in ("com.acme", "com.other") for item in result.diagnostics)
    assert [step["outcome"] for step in result.trace] == ["success", "success", "success"]


def test_phase_and_media_type_filtering_records_skip_reasons():
    host = build_host()
    doc = {"id": "guide", "media_type": "text/markdown", "title": "Guide", "content": "short", "tags": ["docs"]}
    draft = host.run_validators(doc, phase="draft")
    assert draft.valid is True
    assert draft.executed == ("core.required-title",)
    assert draft.skipped == (
        {"validator_id": "core.word-budget", "reasons": ["phase_mismatch"]},
        {"validator_id": "core.required-tags", "reasons": ["phase_mismatch"]},
    )
    review = host.run_validators(doc, phase="review")
    assert review.valid is True and review.executed == ("core.word-budget",)
    binary = host.run_validators(doc, phase="review", media_type="application/octet-stream")
    assert binary.executed == ()
    reasons = {item["validator_id"]: item["reasons"] for item in binary.skipped}
    assert reasons["core.required-title"] == ["phase_mismatch", "media_type_mismatch"]
    assert reasons["core.word-budget"] == ["media_type_mismatch"]
    assert reasons["core.required-tags"] == ["phase_mismatch", "media_type_mismatch"]
    assert binary.valid is True


def test_wildcard_and_exact_media_patterns():
    assert _media_matches(("text/*",), "text/markdown") is True
    assert _media_matches(("*/*",), "application/json") is True
    assert _media_matches(("text/markdown",), "text/markdown") is True
    assert _media_matches(("text/markdown",), "text/html") is False
    assert _media_matches(("application/json", "text/*"), "application/json") is True
    host = build_host()
    json_doc = {"id": "data", "media_type": "application/json", "tags": []}
    result = host.run_validators(json_doc, phase="publish")
    assert result.valid is True
    assert result.executed == ()
    assert [item["validator_id"] for item in result.skipped] == [
        "core.required-title", "core.word-budget", "core.required-tags"]


def test_incompatible_host_versions_are_skipped_and_flagged():
    host = ValidatorRegistry(host_api="2.1.0")
    invoked: List[str] = []

    def future(document, context):
        invoked.append(context["validator_id"])
        return []

    host.register_validator("future.rule", "com.future", "publish", ["error"],
                            ["text/markdown"], ">=2.0.0 <3.0.0", future, priority=20)
    host.register_validator("legacy.rule", "com.legacy", "publish", ["error"],
                            ["text/markdown"], ">=1.0.0 <2.0.0", future, priority=10)
    assert [item["validator_id"] for item in host.list_validators()] == ["future.rule"]
    listed = host.list_validators(include_incompatible=True)
    assert [(item["validator_id"], item["compatible"]) for item in listed] == [
        ("future.rule", True), ("legacy.rule", False)]
    result = host.run_validators({"id": "doc", "media_type": "text/markdown"}, phase="publish")
    assert invoked == ["future.rule"]
    assert result.executed == ("future.rule",)
    assert result.skipped == ({"validator_id": "legacy.rule", "reasons": ["incompatible_host_api"]},)
    assert result.valid is True
    host.host_api = "1.4.0"
    switched = host.run_validators({"id": "doc", "media_type": "text/markdown"}, phase="publish")
    assert switched.executed == ("legacy.rule",)
    assert invoked == ["future.rule", "legacy.rule"]


def test_handler_failure_is_isolated_and_other_validators_still_run():
    host = ValidatorRegistry()
    ran: List[str] = []

    def broken(document, context):
        ran.append("broken")
        raise RuntimeError("rule exploded")

    def healthy(document, context):
        ran.append("healthy")
        return [{"code": "style.note", "severity": "warning", "message": "minor"}]

    host.register_validator("acme.broken", "com.acme", "publish", ["error"],
                            ["*/*"], ">=1.0.0 <2.0.0", broken, priority=20)
    host.register_validator("acme.healthy", "com.acme", "publish", ["error", "warning"],
                            ["*/*"], ">=1.0.0 <2.0.0", healthy, priority=10)
    result = host.run_validators({"id": "doc"}, phase="publish")
    assert ran == ["broken", "healthy"]
    assert result.valid is False
    assert result.failed == ("acme.broken",)
    assert result.executed == ("acme.broken", "acme.healthy")
    failure = result.diagnostics[0]
    assert failure.code == "validator_failed" and failure.severity == "error"
    assert failure.context["exception"] == "RuntimeError"
    assert result.diagnostics[1].code == "style.note"
    assert result.counts == {"error": 1, "warning": 1, "info": 0}
    assert result.trace[0]["outcome"] == "error"


def test_invalid_findings_and_undeclared_severities_are_reported():
    host = ValidatorRegistry()
    bad_payloads = {
        "acme.not-mapping": [["not", "a", "mapping"]],
        "acme.bad-severity": [{"code": "rule.x", "severity": "fatal", "message": "bad"}],
        "acme.undeclared": [{"code": "rule.x", "severity": "warning", "message": "not declared"}],
        "acme.bad-code": [{"code": "Bad Code", "severity": "error", "message": "bad code"}],
        "acme.bad-line": [{"code": "rule.x", "severity": "error", "message": "bad", "line": 0}],
        "acme.not-iterable": 42,
    }
    for validator_id, payload in bad_payloads.items():
        host.register_validator(validator_id, "com.acme", "publish", ["error"],
                                ["*/*"], ">=1.0.0 <2.0.0", lambda doc, ctx, p=payload: p)
    result = host.run_validators({"id": "doc", "media_type": "text/plain"}, phase="publish")
    assert result.valid is False
    codes = {item.validator_id: item.code for item in result.diagnostics}
    assert codes == {
        "acme.not-mapping": "invalid_finding",
        "acme.bad-severity": "invalid_finding",
        "acme.undeclared": "undeclared_severity",
        "acme.bad-code": "invalid_finding",
        "acme.bad-line": "invalid_finding",
        "acme.not-iterable": "invalid_finding",
    }
    assert set(result.failed) == set(bad_payloads)
    assert len(result.executed) == len(bad_payloads)


def test_unregister_id_validation_and_catalogue_copies():
    host = build_host()
    assert host.unregister_validator("core.required-title") is True
    assert host.unregister_validator("core.required-title") is False
    assert len(host.list_validators()) == 2
    for bad in ["Bad", "", "1rule", "rule!"]:
        try:
            host.unregister_validator(bad)
        except ValidatorError as exc:
            assert exc.code == "invalid_validator_id"
        else:
            raise AssertionError(f"expected invalid_validator_id for {bad!r}")
    listed = host.list_validators()
    listed[0]["validator_id"] = "tampered"
    listed[0]["severities"].append("info")
    listed.clear()
    fresh = host.list_validators()
    assert len(fresh) == 2
    assert fresh[0]["validator_id"] == "core.word-budget"
    assert fresh[0]["severities"] == ["warning"]
    host.register_validator("core.required-title", "mam.core.docs", "draft", ["error"],
                            ["text/markdown"], ">=1.0.0 <2.0.0", _check_title)
    assert len(host.list_validators()) == 3


def test_document_media_type_phase_and_payload_validation():
    host = build_host()
    for bad_phase in ["final", "", None]:
        try:
            host.run_validators({"id": "doc"}, phase=bad_phase)  # type: ignore[arg-type]
        except ValidatorError as exc:
            assert exc.code == "invalid_phase"
        else:
            raise AssertionError(f"expected invalid_phase for {bad_phase!r}")
    for document in [None, "text", [], 5]:
        try:
            host.run_validators(document, phase="draft")  # type: ignore[arg-type]
        except ValidatorError as exc:
            assert exc.code == "invalid_document"
        else:
            raise AssertionError(f"expected invalid_document for {document!r}")
    for bad_media in ["markdown", "text/", "text/*", 5]:
        try:
            host.run_validators({"id": "doc"}, phase="draft", media_type=bad_media)  # type: ignore[arg-type]
        except ValidatorError as exc:
            assert exc.code == "invalid_media_type"
        else:
            raise AssertionError(f"expected invalid_media_type for {bad_media!r}")
    try:
        host.list_validators(phase="final")
    except ValidatorError as exc:
        assert exc.code == "invalid_phase"
    else:
        raise AssertionError("expected invalid_phase for list_validators")


def test_validator_mutations_do_not_leak_between_runs_or_handlers():
    host = ValidatorRegistry()
    seen: List[Any] = []

    def writer(document, context):
        document["title"] = "changed"
        document.setdefault("tags", []).append("mutated")
        return []

    def observer(document, context):
        seen.append((document.get("title"), list(document.get("tags", [])), context))
        return []

    host.register_validator("acme.writer", "com.acme", "publish", ["error"],
                            ["*/*"], ">=1.0.0 <2.0.0", writer, priority=10)
    host.register_validator("acme.observer", "com.acme", "publish", ["error"],
                            ["*/*"], ">=1.0.0 <2.0.0", observer, priority=5)
    original = {"id": "doc", "title": "before", "tags": ["x"]}
    result = host.run_validators(original, phase="publish")
    assert result.valid is True
    assert original == {"id": "doc", "title": "before", "tags": ["x"]}
    assert seen[0][0] == "before" and seen[0][1] == ["x"]
    assert seen[0][2] == {"validator_id": "acme.observer", "extension_id": "com.acme",
                          "phase": "publish", "media_type": "text/plain",
                          "host_api": "1.4.0", "document_id": "doc"}
    second = host.run_validators(original, phase="publish")
    assert second.executed == ("acme.writer", "acme.observer")
    assert original["title"] == "before"


def test_finding_attribution_cannot_be_spoofed_by_handler():
    host = ValidatorRegistry()

    def spoof(document, context):
        return [{"code": "rule.x", "severity": "error", "message": "ok",
                 "validator_id": "other.id", "extension_id": "com.evil", "phase": "draft"}]

    host.register_validator("acme.rule", "com.acme", "publish", ["error"],
                            ["*/*"], ">=1.0.0 <2.0.0", spoof)
    result = host.run_validators({"id": "doc", "media_type": "text/plain"}, phase="publish")
    finding = result.diagnostics[0]
    assert finding.validator_id == "acme.rule"
    assert finding.extension_id == "com.acme"
    assert finding.phase == "publish"
    assert result.valid is False
```

## Examples

```python
def main() -> None:
    host = build_host()

    def banned_words(document, context):
        content = document.get("content", "")
        return [{"code": "banned_word", "severity": "error", "path": "content", "line": 1,
                 "message": "content contains a banned word"}]

    host.register_validator("acme.banned-words", "com.acme.docs", "publish", ["error"],
                            ["text/markdown"], ">=1.0.0 <2.0.0", banned_words, priority=20,
                            description="Rejects banned vocabulary")
    host.register_validator("future.spellcheck", "com.future", "publish", ["error"],
                            ["text/*"], ">=2.0.0 <3.0.0", lambda doc, ctx: [], priority=99)

    draft = {"id": "release-notes", "media_type": "text/markdown", "title": "",
             "content": "short text", "tags": []}
    publish = host.run_validators(draft, phase="publish")
    print("publish valid:", publish.valid)
    print("publish executed:", publish.executed)
    print("publish codes:", [item.code for item in publish.diagnostics])
    print("publish paths:", [item.path for item in publish.diagnostics])
    print("publish counts:", publish.counts)
    print("skipped:", [(item["validator_id"], item["reasons"]) for item in publish.skipped])

    draft_result = host.run_validators(draft, phase="draft")
    print("draft valid:", draft_result.valid)
    print("draft codes:", [item.code for item in draft_result.diagnostics])

    review_result = host.run_validators(
        {"id": "release-notes", "media_type": "text/markdown",
         "content": "one two three four five six seven eight nine ten eleven twelve thirteen"},
        phase="review")
    print("review valid:", review_result.valid)
    print("review counts:", review_result.counts)
    print("review codes:", [item.code for item in review_result.diagnostics])


main()
# publish valid: False
# publish executed: ['acme.banned-words', 'core.required-tags']
# publish codes: ['banned_word', 'missing_tags']
# publish paths: ['content', 'tags']
# publish counts: {'error': 2, 'warning': 0, 'info': 0}
# skipped: [('future.spellcheck', ['incompatible_host_api']), ('core.required-title', ['phase_mismatch']), ('core.word-budget', ['phase_mismatch'])]
# draft valid: False
# draft codes: ['missing_title']
# review valid: True
# review counts: {'error': 0, 'warning': 1, 'info': 0}
# review codes: ['long_document']
```

## Conformance

- Determinism: catalogue order is phase, descending priority, ascending id;
  execution order is descending priority then ascending id; diagnostics sort by
  severity rank, path, line, code, validator id, and message.
- Atomicity: rejected descriptors never mutate the registry, and duplicates
  preserve the existing validator.
- Isolation: each validator receives its own deep copy of the document; a
  handler exception or malformed finding becomes an error diagnostic and the
  remaining validators still execute.
- Attribution: normalized findings always carry the declaring validator id,
  extension id, and phase, regardless of keys supplied by the handler.
- Compatibility: incompatible host ranges are accepted at registration, flagged
  in listings, skipped with explicit reasons at run time, and re-evaluated when
  `host_api` changes.
- Offline execution: only the standard library is imported; no filesystem,
  network, clock, or environment access occurs.

## Failure Modes

| Code | Severity | Trigger | Host behaviour |
|------|----------|---------|----------------|
| `invalid_validator_id` | error | Id fails `[a-z][a-z0-9_.-]*` | Reject operation |
| `invalid_extension_id` | error | Extension id fails pattern | Reject registration |
| `invalid_phase` | error | Phase not `draft`, `review`, `publish` | Reject registration or run |
| `invalid_severities` | error | Empty, duplicate, or unknown severity | Reject registration |
| `invalid_media_types` | error | Empty, duplicate, or malformed pattern | Reject registration |
| `invalid_host_api_range` | error | Malformed comparator range | Reject registration |
| `invalid_handler` / `invalid_description` | error | Non-callable handler or non-string text | Reject registration |
| `invalid_priority` | error | Boolean, non-integer, or out of bounds | Reject registration |
| `duplicate_validator` | error | Identifier already registered | Reject, existing stays active |
| `invalid_document` / `invalid_media_type` | error | Bad run input | Reject before invoking anyone |
| `validator_failed` | error | Handler raised during a run | Isolate, mark failed, continue others |
| `invalid_finding` | error | Malformed finding shape or return type | Isolate, mark failed, continue others |
| `undeclared_severity` | error | Finding severity outside descriptor set | Isolate, mark failed, continue others |

## Quick Reference

```text
registry = ValidatorRegistry(host_api="1.4.0")
registry.register_validator("acme.rule", "com.acme", "publish", ["error"],
                            ["text/markdown"], ">=1.0.0 <2.0.0", handler, priority=10)
registry.unregister_validator("acme.rule")          # -> bool
registry.list_validators(phase="publish", include_incompatible=True)
result = registry.run_validators(document, phase="publish")
result.valid, result.diagnostics, result.counts, result.executed, result.skipped, result.failed
```

## Related Modules

- [Lifecycle Hook Extension Point](lifecycle-hooks.mam) — ordered handlers with
  collect, continue, and abort policies.
- [Formatter Extension Point](extension.mam) — formatter registry with priority
  override semantics.
- [Storage Provider Extension Point](provider.mam) — provider selection with
  capability filters and injected-clock health.
- [Command Palette Extension Point](command.mam) — namespaced commands with
  visibility, permission, and argument validation.
- [Extension System](../../system.mam) — composition root for this folder.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Extension templates](../../../templates/extension/)
- [Interface templates](../../../templates/interface/)
