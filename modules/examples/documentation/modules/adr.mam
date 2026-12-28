---
# MAM Metadata
id: example-adr
name: Architecture Decision Record Documentation
version: 2.0.0
type: documentation

author: MAM Team

description: >
  Architecture decision records as a validated module: context, decision,
  consequences, alternatives and lifecycle status, supersession link analysis
  with cycle and missing-target detection, deterministic timeline and Markdown
  rendering.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - documentation
  - adr
  - architecture

dependencies: []

capabilities:
  - validate_adr
  - classify_status
  - link_decisions
  - render_adr

permissions:
  filesystem:
    - read
---

# Architecture Decision Record Documentation

## Purpose

An architecture decision record is the paper trail for a choice that is
expensive to reverse. Six months later the only useful question is not "what
did we pick" but "what did we know, what else did we consider, and what did it
cost us". This module treats an ADR as a validated document with four jobs. It
validates one record and collects structured diagnostics, classifies the
lifecycle state of a status and the transitions allowed from it, links a set
of decisions through their supersession relationships while detecting missing
targets, cycles, asymmetric links, and status conflicts, and renders a record
as deterministic Markdown.

The link analysis is the reason this is a module rather than a folder of
Markdown. A folder cannot tell an author that two decisions supersede each
other in a loop.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| adr | object | Yes | Single record with `id`, `title`, `status`, `date`, `context`, `decision`, `consequences`, `alternatives`, optional `supersedes` and `superseded_by` |
| decisions | array | Yes | Register of ADR mappings analysed for links, conflicts, and timeline |
| status | string | No | Plain lifecycle status accepted by `classify_status` as shorthand |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| report | object | `ok`, error and warning counts, and structured `diagnostics` for one record |
| classification | object | `status`, `phase`, `authoritative`, `terminal`, `requires_successor`, `allowed_transitions` |
| graph | object | `ok`, `count`, `diagnostics`, `links`, `timeline`, `by_status`, `superseded` |
| markdown | string | Deterministic ADR page with metadata and four body sections |

## Capabilities

### validate_adr

Validate one decision record, normalize its fields, and return a report with
every structural error and advisory warning diagnostic.

### classify_status

Classify a lifecycle status into its phase, authority, terminality, successor
requirement, and the transitions it may move to next.

### link_decisions

Validate a register, resolve supersession links both ways, detect missing
targets, duplicate ids, cycles, status conflicts, and asymmetric links, and
return a sorted link list with a chronological timeline.

### render_adr

Render a structurally valid decision record as deterministic Markdown with a
fixed metadata block and the Context, Decision, Consequences, and Alternatives
Considered sections.

## Audience

- **Primary:** architects and reviewers who need to understand why a system is
  shaped the way it is before proposing a change.
- **Secondary:** engineers onboarding to a service who trace a current design
  back through the decisions that replaced earlier ones.
- **Not the audience:** external API consumers looking for usage help. An ADR
  records internal reasoning; a reference guide explains the public contract.

## Decision Model

Every decision record is a mapping with the following fields.

| Field | Type | Required | Rule |
|-------|------|----------|------|
| `id` | string | Yes | Matches `ADR-` followed by four digits, for example `ADR-0007` |
| `title` | string | Yes | Non-empty, at most 140 characters after whitespace collapse |
| `status` | string | Yes | One of `proposed`, `accepted`, `rejected`, `deprecated`, `superseded` |
| `date` | string | Yes | Real calendar date as `YYYY-MM-DD`, the day the record was written |
| `context` | string | Yes | Non-empty, at most 2000 characters, paragraphs separated by blank lines |
| `decision` | string | Yes | Non-empty, at most 2000 characters, states the choice in the active voice |
| `consequences` | string | Yes | Non-empty, at most 2000 characters, names costs as well as benefits |
| `alternatives` | array | Yes | One to ten non-empty options, each at most 300 characters, with why each was not chosen |
| `supersedes` | array | No | Up to twenty ADR ids this decision replaces; defaults to empty |
| `superseded_by` | string | No | ADR id that replaces this decision, or null |

Prose fields preserve paragraph breaks: lines inside one paragraph are joined
with single spaces, and blank-line separated blocks remain separate paragraphs.
Titles, alternatives, and ids have whitespace collapsed or trimmed.

## Status Lifecycle

Statuses are matched case-insensitively, stored lowercase, and rendered in
title case. `classify_status` exposes the lifecycle table below.

| Status | Phase | Authoritative | Terminal | Requires successor | Allowed transitions |
|--------|-------|---------------|----------|--------------------|---------------------|
| `proposed` | `draft` | no | no | no | `accepted`, `rejected` |
| `accepted` | `active` | yes | no | no | `deprecated`, `superseded` |
| `rejected` | `closed` | no | yes | no | none |
| `deprecated` | `deprecated` | no | no | no | `superseded` |
| `superseded` | `historical` | no | yes | yes | none |

A superseded record names the decision that replaced it in `superseded_by`,
and the replacement lists the old id in `supersedes`. Deprecated means the
decision is discouraged but not yet replaced; superseded means a named record
has taken its place. Rejected decisions stay in the log permanently so the
same option is not re-debated from scratch.

## Linking and Supersession

Both directions of a supersession are expressed explicitly because each
answers a different reader question: `superseded_by` lets a reader of the old
page jump forward, and `supersedes` lets a reader of the new page see what it
replaced. `link_decisions` checks the pair for consistency.

- A link to an id absent from the register is an error: `ADR_MISSING_TARGET`
  for `supersedes`, `ADR_MISSING_SUCCESSOR` for `superseded_by`.
- A superseded record without `superseded_by`, or any other status that names
  a successor, is an error in the register: `ADR_LINK_STATUS_CONFLICT`.
- If the two sides of a replacement disagree, the register is still usable but
  the report carries `ADR_ASYMMETRIC_SUPERSESSION` warnings naming both ids.
- A cycle in the replacement relation is always an error,
  `ADR_SUPERSESSION_CYCLE`, with the canonical cycle path in the diagnostic
  context. Cycles are detected iteratively on the canonical newer-to-older
  edge set so large registers do not hit recursion limits.
- An accepted record that supersedes a target still marked accepted gets an
  `ADR_SUPERSEDED_TARGET_STILL_ACCEPTED` warning so the old status is retired.
- A missing link target is reported once; the cycle finder ignores edges to
  unknown ids so a typo does not fabricate a cycle.
- The returned `links` list contains every declared link sorted by source,
  target, and kind. The `timeline` is sorted by date then id. Both are pure
  projections of the register.

## Rules

- `validate_adr` never raises for malformed input; it returns a report whose
  `ok` is false and whose `diagnostics` list every error found.
- `render_adr` and `link_decisions` raise `AdrError` carrying structured
  diagnostics when the record or register has structural errors or duplicate
  ids; warnings never block either operation.
- Ids match `^ADR-[0-9]{4}$`; self references are rejected with
  `ADR_SELF_LINK` and repeated ids inside `supersedes` with
  `ADR_DUPLICATE_LINK`.
- `alternatives` must contain at least one option; an ADR with no considered
  alternatives is incomplete.
- Status is one of the five lifecycle values, matched case-insensitively.
- Dates are real calendar dates in `YYYY-MM-DD` form; the module does not read
  the ambient clock and accepts any year that `date.fromisoformat` accepts.
- Validation warnings are advisory in the single-record report and become
  register errors only where the register can prove a conflict, with distinct
  codes documented above.
- Rendering is pure and deterministic: fixed metadata order, fixed section
  order, sorted `supersedes` ids, trailing newline, no timestamps.
- Inputs are never mutated; every returned structure is freshly built.
- All diagnostics expose `code`, `message`, `field`, `severity`, and `context`
  through `to_dict()`.

## Workflow

```mermaid
flowchart TD
    A[ADR mapping] --> B[validate_adr]
    B --> C{structural errors}
    C -->|yes| D[ok false with diagnostics]
    C -->|no| E[classify_status]
    E --> F[phase and allowed transitions]
    B --> G[render_adr]
    G --> H[deterministic Markdown page]
    I[register of ADRs] --> J[link_decisions]
    J --> K{structural or duplicate id errors}
    K -->|yes| L[AdrError with diagnostics]
    K -->|no| M[resolve supersedes and superseded_by]
    M --> N{missing targets or cycles}
    N -->|yes| O[errors and ok false]
    N -->|no| P{status conflicts}
    P -->|yes| O
    P -->|no| Q[warnings only and ok true]
    O --> R[timeline and links sorted deterministically]
    Q --> R
```

## Python

```python
from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass, field as dataclass_field
from typing import Any, Callable, Mapping, Sequence

STATUSES: tuple[str, ...] = (
    "proposed",
    "accepted",
    "rejected",
    "deprecated",
    "superseded",
)
STATUS_LABELS: dict[str, str] = {
    "proposed": "Proposed",
    "accepted": "Accepted",
    "rejected": "Rejected",
    "deprecated": "Deprecated",
    "superseded": "Superseded",
}
STATUS_PHASES: dict[str, str] = {
    "proposed": "draft",
    "accepted": "active",
    "rejected": "closed",
    "deprecated": "deprecated",
    "superseded": "historical",
}
ALLOWED_TRANSITIONS: dict[str, tuple[str, ...]] = {
    "proposed": ("accepted", "rejected"),
    "accepted": ("deprecated", "superseded"),
    "rejected": (),
    "deprecated": ("superseded",),
    "superseded": (),
}
_ID_RE = re.compile(r"^ADR-[0-9]{4}$")
_DATE_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
MAX_TITLE = 140
MAX_BODY = 2000
MAX_ALTERNATIVE = 300
MAX_ALTERNATIVES = 10
MAX_LINKS = 20


@dataclass(frozen=True)
class Diagnostic:
    """One structured validation finding for an ADR or register."""

    code: str
    message: str
    field: str = ""
    severity: str = "error"
    context: Mapping[str, Any] = dataclass_field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly dictionary representation."""
        return {
            "code": self.code,
            "message": self.message,
            "field": self.field,
            "severity": self.severity,
            "context": dict(self.context),
        }


class AdrError(ValueError):
    """Structured ADR failure carrying one or more diagnostics."""

    def __init__(self, diagnostics: Diagnostic | Sequence[Diagnostic]) -> None:
        items = [diagnostics] if isinstance(diagnostics, Diagnostic) else list(diagnostics)
        if not items:
            raise ValueError("AdrError requires at least one diagnostic")
        self.diagnostics: tuple[Diagnostic, ...] = tuple(items)
        self.diagnostic = self.diagnostics[0]
        self.code = self.diagnostic.code
        super().__init__(f"{self.diagnostic.code}: {self.diagnostic.message}")


def _fail(code: str, message: str, field: str = "", **context: Any) -> AdrError:
    return AdrError(Diagnostic(code, message, field, "error", context))


def _text(mapping: Mapping[str, Any], key: str, field_name: str, max_length: int) -> str:
    value = mapping.get(key)
    if value is None:
        raise _fail("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail("ADR_INVALID_TYPE", f"{field_name} must be a string", field_name)
    text = " ".join(value.split())
    if not text:
        raise _fail("ADR_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if len(text) > max_length:
        raise _fail(
            "ADR_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    if any(ord(char) < 32 for char in text):
        raise _fail("ADR_INVALID_CHARACTER", f"{field_name} contains a control character", field_name)
    return text


def _prose(value: Any, field_name: str, max_length: int) -> str:
    if value is None:
        raise _fail("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail("ADR_INVALID_TYPE", f"{field_name} must be a string", field_name)
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    if any(ord(char) < 32 and char not in "\n\t" for char in text):
        raise _fail("ADR_INVALID_CHARACTER", f"{field_name} contains a control character", field_name)
    paragraphs: list[str] = []
    for block in re.split(r"\n[ \t]*\n", text):
        words = " ".join(block.split())
        if words:
            paragraphs.append(words)
    normalized = "\n\n".join(paragraphs)
    if not normalized:
        raise _fail("ADR_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if len(normalized) > max_length:
        raise _fail(
            "ADR_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    return normalized


def _adr_id(value: Any, field_name: str) -> str:
    if value is None:
        raise _fail("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail("ADR_INVALID_ID", f"{field_name} must be an ADR id such as ADR-0007", field_name)
    identifier = value.strip()
    if _ID_RE.match(identifier) is None:
        raise _fail("ADR_INVALID_ID", f"{field_name} must match ADR-NNNN", field_name)
    return identifier


def _status(value: Any, field_name: str = "status") -> str:
    if value is None:
        raise _fail("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or value.strip().lower() not in STATUSES:
        raise _fail(
            "ADR_INVALID_STATUS",
            f"{field_name} must be one of {', '.join(STATUSES)}",
            field_name,
        )
    return value.strip().lower()


def _date(value: Any, field_name: str = "date") -> str:
    if value is None:
        raise _fail("ADR_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or _DATE_RE.match(value) is None:
        raise _fail("ADR_INVALID_DATE", f"{field_name} must use YYYY-MM-DD", field_name)
    try:
        parsed = dt.date.fromisoformat(value)
    except ValueError as exc:
        raise _fail(
            "ADR_INVALID_DATE",
            f"{field_name} is not a real calendar date",
            field_name,
        ) from exc
    return parsed.isoformat()


def _alternatives(adr: Mapping[str, Any]) -> list[str]:
    raw = adr.get("alternatives")
    if raw is None:
        raise _fail("ADR_MISSING_FIELD", "alternatives is required", "alternatives")
    if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
        raise _fail("ADR_INVALID_TYPE", "alternatives must be a list of strings", "alternatives")
    items = list(raw)
    if not items:
        raise _fail("ADR_EMPTY_ALTERNATIVES", "alternatives must contain at least one option", "alternatives")
    if len(items) > MAX_ALTERNATIVES:
        raise _fail(
            "ADR_TOO_MANY_ALTERNATIVES",
            f"alternatives must contain at most {MAX_ALTERNATIVES} options",
            "alternatives",
            max_items=MAX_ALTERNATIVES,
        )
    result: list[str] = []
    for index, raw_item in enumerate(items):
        field_name = f"alternatives[{index}]"
        if not isinstance(raw_item, str):
            raise _fail("ADR_INVALID_TYPE", f"{field_name} must be a string", field_name)
        text = " ".join(raw_item.split())
        if not text:
            raise _fail("ADR_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
        if len(text) > MAX_ALTERNATIVE:
            raise _fail(
                "ADR_TEXT_TOO_LONG",
                f"{field_name} must be at most {MAX_ALTERNATIVE} characters",
                field_name,
                max_length=MAX_ALTERNATIVE,
            )
        if any(ord(char) < 32 for char in text):
            raise _fail(
                "ADR_INVALID_CHARACTER",
                f"{field_name} contains a control character",
                field_name,
            )
        result.append(text)
    return result


def _supersedes(adr: Mapping[str, Any], owner_id: str | None) -> list[str]:
    raw = adr.get("supersedes")
    if raw is None:
        return []
    if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
        raise _fail("ADR_INVALID_TYPE", "supersedes must be a list of ADR ids", "supersedes")
    items = list(raw)
    if len(items) > MAX_LINKS:
        raise _fail(
            "ADR_TOO_MANY_LINKS",
            f"supersedes must contain at most {MAX_LINKS} ids",
            "supersedes",
            max_items=MAX_LINKS,
        )
    result: list[str] = []
    for index, raw_item in enumerate(items):
        target = _adr_id(raw_item, f"supersedes[{index}]")
        if owner_id is not None and target == owner_id:
            raise _fail("ADR_SELF_LINK", "a decision cannot supersede itself", f"supersedes[{index}]")
        if target in result:
            raise _fail(
                "ADR_DUPLICATE_LINK",
                f"supersedes lists {target} more than once",
                f"supersedes[{index}]",
                target=target,
            )
        result.append(target)
    return result


def _superseded_by(adr: Mapping[str, Any], owner_id: str | None) -> str | None:
    raw = adr.get("superseded_by")
    if raw is None:
        return None
    successor = _adr_id(raw, "superseded_by")
    if owner_id is not None and successor == owner_id:
        raise _fail("ADR_SELF_LINK", "a decision cannot be superseded by itself", "superseded_by")
    return successor


def _analyze_adr(adr: Any) -> tuple[dict[str, Any], list[Diagnostic]]:
    model: dict[str, Any] = {
        "id": None,
        "title": None,
        "status": None,
        "date": None,
        "context": None,
        "decision": None,
        "consequences": None,
        "alternatives": [],
        "supersedes": [],
        "superseded_by": None,
    }
    diagnostics: list[Diagnostic] = []
    if not isinstance(adr, Mapping):
        diagnostics.append(
            Diagnostic("ADR_INVALID_MODEL", "adr must be a mapping", "adr", "error")
        )
        return model, diagnostics

    def capture(action: Callable[[], Any]) -> Any:
        try:
            return action()
        except AdrError as exc:
            diagnostics.extend(exc.diagnostics)
            return None

    def check_id() -> str:
        if adr.get("id") is None:
            raise _fail("ADR_MISSING_FIELD", "id is required", "id")
        return _adr_id(adr.get("id"), "id")

    owner_id = capture(check_id)
    model["id"] = owner_id
    model["title"] = capture(lambda: _text(adr, "title", "title", MAX_TITLE))
    model["status"] = capture(lambda: _status(adr.get("status"), "status"))
    model["date"] = capture(lambda: _date(adr.get("date"), "date"))
    model["context"] = capture(lambda: _prose(adr.get("context"), "context", MAX_BODY))
    model["decision"] = capture(lambda: _prose(adr.get("decision"), "decision", MAX_BODY))
    model["consequences"] = capture(lambda: _prose(adr.get("consequences"), "consequences", MAX_BODY))
    alternatives = capture(lambda: _alternatives(adr))
    if alternatives is not None:
        model["alternatives"] = alternatives
    supersedes = capture(lambda: _supersedes(adr, owner_id))
    if supersedes is not None:
        model["supersedes"] = supersedes
    model["superseded_by"] = capture(lambda: _superseded_by(adr, owner_id))

    warnings: list[Diagnostic] = []
    successor_field_failed = any(item.field == "superseded_by" for item in diagnostics)
    if (
        model["status"] == "superseded"
        and model["superseded_by"] is None
        and not successor_field_failed
    ):
        warnings.append(
            Diagnostic(
                "ADR_SUPERSEDED_WITHOUT_SUCCESSOR",
                "status is superseded but superseded_by is not set",
                "superseded_by",
                "warning",
            )
        )
    if (
        model["status"] is not None
        and model["status"] != "superseded"
        and model["superseded_by"] is not None
    ):
        warnings.append(
            Diagnostic(
                "ADR_SUCCESSOR_WITHOUT_SUPERSEDED_STATUS",
                "superseded_by is set while status is not superseded",
                "status",
                "warning",
                {"status": model["status"], "superseded_by": model["superseded_by"]},
            )
        )
    return model, diagnostics + warnings


def _require_adr(adr: Any) -> dict[str, Any]:
    model, diagnostics = _analyze_adr(adr)
    errors = [item for item in diagnostics if item.severity == "error"]
    if errors:
        raise AdrError(errors)
    return model


def validate_adr(adr: Mapping[str, Any]) -> dict[str, Any]:
    """Validate one decision record and return every diagnostic found."""
    _, diagnostics = _analyze_adr(adr)
    errors = [item for item in diagnostics if item.severity == "error"]
    warnings = [item for item in diagnostics if item.severity == "warning"]
    return {
        "ok": not errors,
        "error_count": len(errors),
        "warning_count": len(warnings),
        "diagnostics": [item.to_dict() for item in diagnostics],
    }


def classify_status(adr: Mapping[str, Any] | str) -> dict[str, Any]:
    """Classify a lifecycle status and list the transitions allowed from it."""
    if isinstance(adr, str):
        adr_id = None
        status = _status(adr, "status")
    elif isinstance(adr, Mapping):
        raw_id = adr.get("id")
        adr_id = raw_id if isinstance(raw_id, str) else None
        status = _status(adr.get("status"), "status")
    else:
        raise _fail("ADR_INVALID_MODEL", "adr must be a mapping or a status string", "adr")
    return {
        "id": adr_id,
        "status": status,
        "phase": STATUS_PHASES[status],
        "authoritative": status == "accepted",
        "terminal": status in ("rejected", "superseded"),
        "requires_successor": status == "superseded",
        "allowed_transitions": list(ALLOWED_TRANSITIONS[status]),
    }


def _normalize_register(
    decisions: Any,
) -> tuple[list[dict[str, Any]], list[Diagnostic]]:
    if isinstance(decisions, (str, bytes)) or not isinstance(decisions, Sequence):
        raise _fail(
            "ADR_INVALID_DECISIONS",
            "decisions must be a sequence of ADR mappings",
            "decisions",
        )
    models: list[dict[str, Any]] = []
    errors: list[Diagnostic] = []
    warnings: list[Diagnostic] = []
    seen: dict[str, int] = {}
    for index, adr in enumerate(decisions):
        prefix = f"decisions[{index}]"
        if not isinstance(adr, Mapping):
            errors.append(
                Diagnostic(
                    "ADR_INVALID_MODEL",
                    f"{prefix} must be a mapping",
                    prefix,
                    "error",
                )
            )
            continue
        model, diagnostics = _analyze_adr(adr)
        record_errors = [item for item in diagnostics if item.severity == "error"]
        record_warnings = [item for item in diagnostics if item.severity == "warning"]
        if record_errors:
            for item in record_errors:
                errors.append(
                    Diagnostic(
                        item.code,
                        item.message,
                        f"{prefix}.{item.field}" if item.field else prefix,
                        item.severity,
                        item.context,
                    )
                )
            continue
        if model["id"] in seen:
            errors.append(
                Diagnostic(
                    "ADR_DUPLICATE_ID",
                    f"duplicate decision id {model['id']}",
                    f"{prefix}.id",
                    "error",
                    {"id": model["id"], "first_index": seen[model["id"]], "index": index},
                )
            )
            continue
        seen[model["id"]] = index
        models.append(model)
        for item in record_warnings:
            warnings.append(
                Diagnostic(
                    item.code,
                    item.message,
                    f"{prefix}.{item.field}" if item.field else prefix,
                    item.severity,
                    item.context,
                )
            )
    if errors:
        raise AdrError(errors)
    return models, warnings


def _dedupe(diagnostics: Sequence[Diagnostic]) -> list[Diagnostic]:
    seen: set[tuple[str, str, str]] = set()
    unique: list[Diagnostic] = []
    for item in diagnostics:
        key = (item.code, item.field, item.message)
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique


def _sort_diagnostics(diagnostics: Sequence[Diagnostic]) -> list[Diagnostic]:
    rank = {"error": 0, "warning": 1}
    return sorted(
        _dedupe(diagnostics),
        key=lambda item: (rank.get(item.severity, 2), item.field, item.code, item.message),
    )


def _find_cycles(adjacency: Mapping[str, Sequence[str]]) -> list[list[str]]:
    state: dict[str, int] = {node: 0 for node in adjacency}
    cycles: list[list[str]] = []
    seen_cycles: set[tuple[str, ...]] = set()
    for root in sorted(adjacency):
        if state[root] != 0:
            continue
        state[root] = 1
        stack: list[tuple[str, int]] = [(root, 0)]
        path: list[str] = [root]
        on_path: set[str] = {root}
        while stack:
            node, index = stack[-1]
            neighbors = adjacency[node]
            if index < len(neighbors):
                stack[-1] = (node, index + 1)
                neighbor = neighbors[index]
                if state[neighbor] == 0:
                    state[neighbor] = 1
                    stack.append((neighbor, 0))
                    path.append(neighbor)
                    on_path.add(neighbor)
                elif neighbor in on_path:
                    start = path.index(neighbor)
                    cycle = path[start:]
                    pivot = min(range(len(cycle)), key=lambda position: cycle[position])
                    canonical = cycle[pivot:] + cycle[:pivot]
                    key = tuple(canonical)
                    if key not in seen_cycles:
                        seen_cycles.add(key)
                        cycles.append(canonical)
            else:
                state[node] = 2
                stack.pop()
                path.pop()
                on_path.discard(node)
    return sorted(cycles)


def link_decisions(decisions: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Analyse supersession links, status conflicts, cycles, and timeline."""
    models, validation_warnings = _normalize_register(decisions)
    by_id = {model["id"]: model for model in models}
    ordered = sorted(models, key=lambda model: model["id"])
    errors: list[Diagnostic] = []
    warnings: list[Diagnostic] = []
    for item in validation_warnings:
        if item.code not in (
            "ADR_SUPERSEDED_WITHOUT_SUCCESSOR",
            "ADR_SUCCESSOR_WITHOUT_SUPERSEDED_STATUS",
        ):
            warnings.append(item)

    links: list[dict[str, str]] = []
    canonical_edges: set[tuple[str, str]] = set()
    replaced: set[str] = set()
    for model in ordered:
        source = model["id"]
        for target in model["supersedes"]:
            links.append({"from": source, "to": target, "kind": "supersedes"})
            if target not in by_id:
                errors.append(
                    Diagnostic(
                        "ADR_MISSING_TARGET",
                        f"{source} supersedes missing decision {target}",
                        f"{source}.supersedes",
                        "error",
                        {"source": source, "target": target, "relation": "supersedes"},
                    )
                )
            else:
                canonical_edges.add((source, target))
                replaced.add(target)
        successor = model["superseded_by"]
        if successor is not None:
            links.append({"from": source, "to": successor, "kind": "superseded_by"})
            if successor not in by_id:
                errors.append(
                    Diagnostic(
                        "ADR_MISSING_SUCCESSOR",
                        f"{source} is superseded by missing decision {successor}",
                        f"{source}.superseded_by",
                        "error",
                        {"source": source, "target": successor, "relation": "superseded_by"},
                    )
                )
            else:
                canonical_edges.add((successor, source))
                replaced.add(source)

    for model in ordered:
        source = model["id"]
        if model["status"] == "superseded" and model["superseded_by"] is None:
            errors.append(
                Diagnostic(
                    "ADR_LINK_STATUS_CONFLICT",
                    f"{source} is superseded but names no successor",
                    f"{source}.superseded_by",
                    "error",
                    {"id": source, "issue": "missing_successor"},
                )
            )
        if model["status"] != "superseded" and model["superseded_by"] is not None:
            errors.append(
                Diagnostic(
                    "ADR_LINK_STATUS_CONFLICT",
                    f"{source} names a successor while status is {model['status']}",
                    f"{source}.status",
                    "error",
                    {
                        "id": source,
                        "issue": "unexpected_successor",
                        "status": model["status"],
                    },
                )
            )

    for model in ordered:
        source = model["id"]
        successor = model["superseded_by"]
        if successor is not None and successor in by_id:
            if source not in by_id[successor]["supersedes"]:
                warnings.append(
                    Diagnostic(
                        "ADR_ASYMMETRIC_SUPERSESSION",
                        f"{successor} does not list {source} in supersedes",
                        f"{source}.superseded_by",
                        "warning",
                        {"older": source, "newer": successor},
                    )
                )
        for target in model["supersedes"]:
            if target not in by_id:
                continue
            if by_id[target]["superseded_by"] != source:
                warnings.append(
                    Diagnostic(
                        "ADR_ASYMMETRIC_SUPERSESSION",
                        f"{target} does not name {source} as its successor",
                        f"{source}.supersedes",
                        "warning",
                        {"older": target, "newer": source},
                    )
                )
            if model["status"] == "accepted" and by_id[target]["status"] == "accepted":
                warnings.append(
                    Diagnostic(
                        "ADR_SUPERSEDED_TARGET_STILL_ACCEPTED",
                        f"{target} is still accepted although {source} supersedes it",
                        f"{source}.supersedes",
                        "warning",
                        {"source": source, "target": target},
                    )
                )

    adjacency: dict[str, list[str]] = {node: [] for node in by_id}
    for newer, older in sorted(canonical_edges):
        adjacency[newer].append(older)
    for node in adjacency:
        adjacency[node].sort()
    for cycle in _find_cycles(adjacency):
        path = " -> ".join(cycle + [cycle[0]])
        errors.append(
            Diagnostic(
                "ADR_SUPERSESSION_CYCLE",
                f"supersession cycle: {path}",
                "supersedes",
                "error",
                {"cycle": cycle + [cycle[0]]},
            )
        )

    diagnostics = _sort_diagnostics(errors + warnings)
    timeline = [
        {
            "id": model["id"],
            "title": model["title"],
            "status": model["status"],
            "date": model["date"],
        }
        for model in sorted(models, key=lambda model: (model["date"], model["id"]))
    ]
    by_status = {
        status: sorted(model["id"] for model in models if model["status"] == status)
        for status in STATUSES
    }
    return {
        "ok": not errors,
        "count": len(models),
        "diagnostics": [item.to_dict() for item in diagnostics],
        "links": sorted(links, key=lambda link: (link["from"], link["to"], link["kind"])),
        "timeline": timeline,
        "by_status": by_status,
        "superseded": sorted(replaced),
    }


def _append_paragraphs(lines: list[str], text: str) -> None:
    for index, paragraph in enumerate(text.split("\n\n")):
        if index:
            lines.append("")
        lines.append(paragraph)


def render_adr(adr: Mapping[str, Any]) -> str:
    """Render one valid decision record as deterministic Markdown."""
    model = _require_adr(adr)
    supersedes = ", ".join(sorted(model["supersedes"])) if model["supersedes"] else "None"
    successor = model["superseded_by"] or "None"
    lines: list[str] = [
        f"# {model['id']}: {model['title']}",
        "",
        f"- **Status:** {STATUS_LABELS[model['status']]}",
        f"- **Date:** {model['date']}",
        f"- **Supersedes:** {supersedes}",
        f"- **Superseded by:** {successor}",
        "",
        "## Context",
        "",
    ]
    _append_paragraphs(lines, model["context"])
    lines.extend(["", "## Decision", ""])
    _append_paragraphs(lines, model["decision"])
    lines.extend(["", "## Consequences", ""])
    _append_paragraphs(lines, model["consequences"])
    lines.extend(["", "## Alternatives Considered", ""])
    lines.extend(f"- {alternative}" for alternative in model["alternatives"])
    return "\n".join(lines) + "\n"
```

## Tests

### Input

```yaml
id: ADR-0007
status: accepted
date: 2024-03-18
alternatives: 2
supersedes: []
superseded_by: null
```

### Expected

```yaml
valid: true
phase: active
authoritative: true
terminal: false
```

```python
def _sample_adr():
    return {
        "id": "ADR-0007",
        "title": "Adopt Event Sourcing for the Ledger",
        "status": "accepted",
        "date": "2024-03-18",
        "context": (
            "The ledger needs an audit trail that can rebuild any balance.\n\n"
            "Current tables overwrite history in place."
        ),
        "decision": "Persist ledger movements as append-only events and project balances.",
        "consequences": (
            "Rebuilds become deterministic.\n\n"
            "Projection code must be versioned alongside the event schema."
        ),
        "alternatives": [
            "Keep mutable rows and add an audit table",
            "Use periodic database snapshots",
        ],
        "supersedes": [],
        "superseded_by": None,
    }


def _sample_register():
    return [
        {
            "id": "ADR-0001",
            "title": "Adopt REST for the public API",
            "status": "superseded",
            "date": "2023-01-10",
            "context": "Clients need a stable remote interface.",
            "decision": "Expose resources over REST with JSON.",
            "consequences": "Clients depend on resource URLs.",
            "alternatives": ["Expose a single RPC endpoint", "Ship a client library only"],
            "supersedes": [],
            "superseded_by": "ADR-0004",
        },
        {
            "id": "ADR-0002",
            "title": "Use Postgres for the order store",
            "status": "accepted",
            "date": "2023-04-02",
            "context": "Orders need transactional storage.",
            "decision": "Use Postgres with one schema per service.",
            "consequences": "Operations must manage backups and failover.",
            "alternatives": ["Use a managed document store", "Use an event log only"],
        },
        {
            "id": "ADR-0003",
            "title": "Move billing to a separate service",
            "status": "rejected",
            "date": "2023-06-15",
            "context": "Billing changes couple to order deploys.",
            "decision": "Split billing into its own deployable service.",
            "consequences": "Deployments would be independent.",
            "alternatives": ["Keep billing in the order service", "Extract only invoice rendering"],
        },
        {
            "id": "ADR-0004",
            "title": "Version the public API with media types",
            "status": "accepted",
            "date": "2024-02-20",
            "context": "URL versioning forces clients to migrate paths.",
            "decision": "Version representations with vendor media types.",
            "consequences": "Routers stay stable while payload shapes evolve.",
            "alternatives": ["Keep URL versioning", "Require clients to pin a release"],
            "supersedes": ["ADR-0001"],
        },
        {
            "id": "ADR-0005",
            "title": "Run nightly reconciliation against the ledger",
            "status": "deprecated",
            "date": "2023-02-01",
            "context": "Some payments settle asynchronously.",
            "decision": "Run a nightly batch reconciliation job.",
            "consequences": "Discrepancies appear up to a day late.",
            "alternatives": ["Reconcile every hour", "Reconcile on each settlement webhook"],
        },
    ]


def _expect_adr_error(action, code=None):
    try:
        action()
    except AdrError as exc:
        if code is not None:
            assert exc.code == code, (exc.code, code)
        assert exc.diagnostics
        assert exc.diagnostic is exc.diagnostics[0]
        return exc
    raise AssertionError("expected AdrError")


def test_validate_adr_accepts_complete_record():
    report = validate_adr(_sample_adr())
    assert report["ok"] is True
    assert report["error_count"] == 0
    assert report["warning_count"] == 0
    assert report["diagnostics"] == []


def test_validate_adr_normalizes_prose_and_status():
    adr = _sample_adr()
    adr["title"] = "  Adopt\t Event   Sourcing "
    adr["status"] = " ACCEPTED "
    adr["context"] = "First paragraph\nwraps over two lines.\n\n\nSecond paragraph.  "
    rendered = render_adr(adr)
    assert rendered.startswith("# ADR-0007: Adopt Event Sourcing\n")
    assert "- **Status:** Accepted\n" in rendered
    assert "First paragraph wraps over two lines.\n\nSecond paragraph.\n" in rendered
    assert adr["title"] == "  Adopt\t Event   Sourcing "


def test_validate_adr_requires_core_fields():
    for key in (
        "id",
        "title",
        "status",
        "date",
        "context",
        "decision",
        "consequences",
        "alternatives",
    ):
        adr = _sample_adr()
        del adr[key]
        report = validate_adr(adr)
        assert report["ok"] is False, key
        codes = [item["code"] for item in report["diagnostics"]]
        assert "ADR_MISSING_FIELD" in codes, (key, codes)
        assert all(item["severity"] == "error" for item in report["diagnostics"])
    non_mapping = validate_adr(None)
    assert non_mapping["ok"] is False
    assert non_mapping["diagnostics"][0]["code"] == "ADR_INVALID_MODEL"


def test_validate_adr_rejects_malformed_fields():
    cases = [
        ({"id": "ADR-7"}, "ADR_INVALID_ID", "id"),
        ({"title": "   "}, "ADR_EMPTY_TEXT", "title"),
        ({"title": "x" * 141}, "ADR_TEXT_TOO_LONG", "title"),
        ({"status": "approved"}, "ADR_INVALID_STATUS", "status"),
        ({"date": "2024-02-30"}, "ADR_INVALID_DATE", "date"),
        ({"date": "18-03-2024"}, "ADR_INVALID_DATE", "date"),
        ({"context": "x" * 2001}, "ADR_TEXT_TOO_LONG", "context"),
        ({"decision": 12}, "ADR_INVALID_TYPE", "decision"),
        ({"consequences": "bad\x00text"}, "ADR_INVALID_CHARACTER", "consequences"),
        ({"alternatives": []}, "ADR_EMPTY_ALTERNATIVES", "alternatives"),
        ({"alternatives": "only one"}, "ADR_INVALID_TYPE", "alternatives"),
        ({"alternatives": ["ok", "   "]}, "ADR_EMPTY_TEXT", "alternatives[1]"),
        ({"alternatives": ["x" * 301]}, "ADR_TEXT_TOO_LONG", "alternatives[0]"),
        ({"supersedes": "ADR-0001"}, "ADR_INVALID_TYPE", "supersedes"),
        ({"supersedes": ["ADR-1"]}, "ADR_INVALID_ID", "supersedes[0]"),
        ({"supersedes": ["ADR-0001", "ADR-0001"]}, "ADR_DUPLICATE_LINK", "supersedes[1]"),
        ({"supersedes": ["ADR-0007"]}, "ADR_SELF_LINK", "supersedes[0]"),
        ({"superseded_by": "ADR-0007"}, "ADR_SELF_LINK", "superseded_by"),
        ({"superseded_by": "draft-1"}, "ADR_INVALID_ID", "superseded_by"),
    ]
    for overrides, expected, field in cases:
        adr = _sample_adr()
        adr.update(overrides)
        report = validate_adr(adr)
        assert report["ok"] is False, overrides
        matching = [item for item in report["diagnostics"] if item["code"] == expected]
        assert matching, (overrides, report["diagnostics"])
        assert matching[0]["field"] == field, (overrides, matching[0])


def test_validate_adr_collects_multiple_errors():
    adr = _sample_adr()
    adr["title"] = "   "
    adr["status"] = "pending"
    adr["alternatives"] = []
    adr["supersedes"] = ["ADR-0007"]
    report = validate_adr(adr)
    assert report["ok"] is False
    fields = [item["field"] for item in report["diagnostics"]]
    assert fields == ["title", "status", "alternatives", "supersedes[0]"]
    assert report["error_count"] == 4
    assert report["warning_count"] == 0


def test_validate_adr_warns_on_status_link_mismatch():
    adr = _sample_adr()
    adr["superseded_by"] = "ADR-0009"
    report = validate_adr(adr)
    assert report["ok"] is True
    assert report["warning_count"] == 1
    assert report["diagnostics"][0]["code"] == "ADR_SUCCESSOR_WITHOUT_SUPERSEDED_STATUS"
    assert report["diagnostics"][0]["severity"] == "warning"

    adr = _sample_adr()
    adr["status"] = "superseded"
    report = validate_adr(adr)
    assert report["ok"] is True
    assert report["warning_count"] == 1
    assert report["diagnostics"][0]["code"] == "ADR_SUPERSEDED_WITHOUT_SUCCESSOR"

    adr["superseded_by"] = "ADR-0009"
    assert validate_adr(adr)["warning_count"] == 0


def test_classify_status_covers_lifecycle():
    expected = {
        "proposed": ("draft", False, False, False, ["accepted", "rejected"]),
        "accepted": ("active", True, False, False, ["deprecated", "superseded"]),
        "rejected": ("closed", False, True, False, []),
        "deprecated": ("deprecated", False, False, False, ["superseded"]),
        "superseded": ("historical", False, True, True, []),
    }
    for status, (phase, authoritative, terminal, requires, transitions) in expected.items():
        by_string = classify_status(f"  {status.upper()} ")
        assert by_string["status"] == status
        assert by_string["phase"] == phase
        assert by_string["authoritative"] is authoritative
        assert by_string["terminal"] is terminal
        assert by_string["requires_successor"] is requires
        assert by_string["allowed_transitions"] == transitions
        assert by_string["id"] is None
        by_mapping = classify_status({"id": "ADR-0007", "status": status})
        assert by_mapping["id"] == "ADR-0007"
        assert by_mapping["phase"] == phase
    first = classify_status("accepted")
    first["allowed_transitions"].append("rejected")
    assert classify_status("accepted")["allowed_transitions"] == ["deprecated", "superseded"]
    _expect_adr_error(lambda: classify_status("approved"), "ADR_INVALID_STATUS")
    _expect_adr_error(lambda: classify_status({}), "ADR_MISSING_FIELD")
    _expect_adr_error(lambda: classify_status(7), "ADR_INVALID_MODEL")


def test_link_decisions_builds_links_and_timeline():
    register = _sample_register()
    report = link_decisions(register)
    assert report["ok"] is True
    assert report["count"] == 5
    assert report["diagnostics"] == []
    assert report["links"] == [
        {"from": "ADR-0001", "to": "ADR-0004", "kind": "superseded_by"},
        {"from": "ADR-0004", "to": "ADR-0001", "kind": "supersedes"},
    ]
    assert [entry["id"] for entry in report["timeline"]] == [
        "ADR-0001",
        "ADR-0005",
        "ADR-0002",
        "ADR-0003",
        "ADR-0004",
    ]
    assert [entry["date"] for entry in report["timeline"]] == sorted(
        entry["date"] for entry in report["timeline"]
    )
    assert report["by_status"] == {
        "proposed": [],
        "accepted": ["ADR-0002", "ADR-0004"],
        "rejected": ["ADR-0003"],
        "deprecated": ["ADR-0005"],
        "superseded": ["ADR-0001"],
    }
    assert report["superseded"] == ["ADR-0001"]
    assert report == link_decisions(register)
    assert len(register) == 5


def test_link_decisions_detects_missing_targets():
    adr = _sample_adr()
    adr["id"] = "ADR-0006"
    adr["status"] = "proposed"
    adr["supersedes"] = ["ADR-0099"]
    report = link_decisions(_sample_register() + [adr])
    assert report["ok"] is False
    errors = [item for item in report["diagnostics"] if item["severity"] == "error"]
    assert [item["code"] for item in errors] == ["ADR_MISSING_TARGET"]
    assert errors[0]["field"] == "ADR-0006.supersedes"
    assert errors[0]["context"]["target"] == "ADR-0099"
    assert {"from": "ADR-0006", "to": "ADR-0099", "kind": "supersedes"} in report["links"]

    orphan = _sample_adr()
    orphan["id"] = "ADR-0008"
    orphan["status"] = "superseded"
    orphan["superseded_by"] = "ADR-0099"
    report = link_decisions([orphan])
    assert report["ok"] is False
    errors = [item for item in report["diagnostics"] if item["severity"] == "error"]
    assert [item["code"] for item in errors] == ["ADR_MISSING_SUCCESSOR"]
    assert errors[0]["field"] == "ADR-0008.superseded_by"
    assert errors[0]["context"]["target"] == "ADR-0099"


def test_link_decisions_detects_supersession_cycles():
    first = _sample_adr()
    first["id"] = "ADR-0010"
    first["status"] = "superseded"
    first["supersedes"] = ["ADR-0020"]
    first["superseded_by"] = "ADR-0020"
    second = _sample_adr()
    second["id"] = "ADR-0020"
    second["status"] = "superseded"
    second["supersedes"] = ["ADR-0010"]
    second["superseded_by"] = "ADR-0010"
    report = link_decisions([second, first])
    assert report["ok"] is False
    assert len(report["diagnostics"]) == 1
    diagnostic = report["diagnostics"][0]
    assert diagnostic["code"] == "ADR_SUPERSESSION_CYCLE"
    assert diagnostic["context"]["cycle"] == ["ADR-0010", "ADR-0020", "ADR-0010"]
    assert "ADR-0010 -> ADR-0020 -> ADR-0010" in diagnostic["message"]


def test_link_decisions_detects_longer_cycle():
    pairs = [
        ("ADR-0001", "ADR-0002"),
        ("ADR-0002", "ADR-0003"),
        ("ADR-0003", "ADR-0001"),
    ]
    successor_of = {older: newer for newer, older in pairs}
    records = []
    for newer, older in pairs:
        adr = _sample_adr()
        adr["id"] = newer
        adr["status"] = "superseded"
        adr["supersedes"] = [older]
        adr["superseded_by"] = successor_of[newer]
        records.append(adr)
    report = link_decisions(records)
    assert report["ok"] is False
    cycles = [item for item in report["diagnostics"] if item["code"] == "ADR_SUPERSESSION_CYCLE"]
    assert len(cycles) == 1
    assert cycles[0]["context"]["cycle"] == ["ADR-0001", "ADR-0002", "ADR-0003", "ADR-0001"]


def test_link_decisions_reports_status_conflicts():
    older = _sample_adr()
    older["id"] = "ADR-0007"
    older["superseded_by"] = "ADR-0008"
    newer = _sample_adr()
    newer["id"] = "ADR-0008"
    newer["status"] = "proposed"
    newer["supersedes"] = ["ADR-0007"]
    report = link_decisions([older, newer])
    assert report["ok"] is False
    errors = [item for item in report["diagnostics"] if item["severity"] == "error"]
    assert len(errors) == 1
    assert errors[0]["code"] == "ADR_LINK_STATUS_CONFLICT"
    assert errors[0]["context"] == {
        "id": "ADR-0007",
        "issue": "unexpected_successor",
        "status": "accepted",
    }

    missing = _sample_adr()
    missing["status"] = "superseded"
    report = link_decisions([missing])
    assert report["ok"] is False
    errors = [item for item in report["diagnostics"] if item["severity"] == "error"]
    assert [item["code"] for item in errors] == ["ADR_LINK_STATUS_CONFLICT"]
    assert errors[0]["context"] == {"id": "ADR-0007", "issue": "missing_successor"}
    assert not any(item["code"] == "ADR_SUPERSEDED_WITHOUT_SUCCESSOR" for item in report["diagnostics"])


def test_link_decisions_warns_on_asymmetry_and_active_target():
    older = _sample_adr()
    older["id"] = "ADR-0007"
    newer = _sample_adr()
    newer["id"] = "ADR-0008"
    newer["title"] = "Replace ledger storage"
    newer["supersedes"] = ["ADR-0007"]
    report = link_decisions([older, newer])
    assert report["ok"] is True
    warnings = report["diagnostics"]
    codes = sorted(item["code"] for item in warnings)
    assert codes == [
        "ADR_ASYMMETRIC_SUPERSESSION",
        "ADR_SUPERSEDED_TARGET_STILL_ACCEPTED",
    ]
    assert all(item["severity"] == "warning" for item in warnings)
    asymmetric = next(item for item in warnings if item["code"] == "ADR_ASYMMETRIC_SUPERSESSION")
    assert asymmetric["field"] == "ADR-0008.supersedes"
    assert asymmetric["context"] == {"older": "ADR-0007", "newer": "ADR-0008"}


def test_link_decisions_validates_register_and_raises():
    _expect_adr_error(lambda: link_decisions("not a list"), "ADR_INVALID_DECISIONS")
    _expect_adr_error(lambda: link_decisions({"id": "ADR-0007"}), "ADR_INVALID_DECISIONS")
    duplicate = [_sample_adr(), _sample_adr()]
    exc = _expect_adr_error(lambda: link_decisions(duplicate), "ADR_DUPLICATE_ID")
    assert exc.diagnostic.context["index"] == 1
    assert exc.diagnostic.field == "decisions[1].id"
    invalid = _sample_adr()
    invalid["title"] = ""
    exc = _expect_adr_error(lambda: link_decisions([invalid]))
    assert exc.diagnostics[0].field == "decisions[0].title"
    self_link = _sample_adr()
    self_link["supersedes"] = ["ADR-0007"]
    _expect_adr_error(lambda: link_decisions([self_link]), "ADR_SELF_LINK")


def test_link_decisions_allows_empty_register():
    report = link_decisions([])
    assert report["ok"] is True
    assert report["count"] == 0
    assert report["diagnostics"] == []
    assert report["links"] == []
    assert report["timeline"] == []
    assert report["superseded"] == []
    assert all(ids == [] for ids in report["by_status"].values())


def test_render_adr_is_deterministic_markdown():
    adr = _sample_adr()
    rendered = render_adr(adr)
    assert rendered == render_adr(adr)
    assert rendered.startswith("# ADR-0007: Adopt Event Sourcing for the Ledger\n\n")
    assert "- **Status:** Accepted\n" in rendered
    assert "- **Date:** 2024-03-18\n" in rendered
    assert "- **Supersedes:** None\n" in rendered
    assert "- **Superseded by:** None\n" in rendered
    headings = [
        "## Context",
        "## Decision",
        "## Consequences",
        "## Alternatives Considered",
    ]
    positions = [rendered.index(heading) for heading in headings]
    assert positions == sorted(positions)
    assert "## Context\n\nThe ledger needs an audit trail that can rebuild any balance.\n\nCurrent tables overwrite history in place.\n" in rendered
    assert "- Keep mutable rows and add an audit table\n" in rendered
    assert "- Use periodic database snapshots\n" in rendered
    assert rendered.endswith("\n") and not rendered.endswith("\n\n")
    assert adr == _sample_adr()


def test_render_adr_renders_sorted_links_and_status_label():
    adr = _sample_adr()
    adr["status"] = "superseded"
    adr["supersedes"] = ["ADR-0003", "ADR-0001"]
    adr["superseded_by"] = "ADR-0011"
    rendered = render_adr(adr)
    assert "- **Status:** Superseded\n" in rendered
    assert "- **Supersedes:** ADR-0001, ADR-0003\n" in rendered
    assert "- **Superseded by:** ADR-0011\n" in rendered


def test_render_adr_rejects_invalid_record():
    adr = _sample_adr()
    adr["status"] = "maybe"
    del adr["decision"]
    exc = _expect_adr_error(lambda: render_adr(adr))
    assert len(exc.diagnostics) == 2
    assert [item.field for item in exc.diagnostics] == ["status", "decision"]
    _expect_adr_error(lambda: render_adr(None), "ADR_INVALID_MODEL")


def test_adr_diagnostics_are_json_friendly():
    adr = _sample_adr()
    adr["status"] = "accepted"
    adr["superseded_by"] = "ADR-0009"
    diagnostic = validate_adr(adr)["diagnostics"][0]
    assert set(diagnostic) == {"code", "message", "field", "severity", "context"}
    assert diagnostic["code"] == "ADR_SUCCESSOR_WITHOUT_SUPERSEDED_STATUS"
    assert diagnostic["context"] == {
        "status": "accepted",
        "superseded_by": "ADR-0009",
    }
    assert isinstance(diagnostic["context"], dict)
```

## Examples

### Rendering a Decision Record

```python
def main():
    adr = {
        "id": "ADR-0012",
        "title": "Adopt an Outbox for Order Events",
        "status": "accepted",
        "date": "2025-04-08",
        "context": (
            "Order writes and event publication must not diverge.\n\n"
            "Dual writes to the database and broker lose events on crash."
        ),
        "decision": (
            "Write order events to an outbox table in the same transaction "
            "and relay them to the broker asynchronously."
        ),
        "consequences": (
            "Order commits never lose an event.\n\n"
            "Consumers must tolerate at-least-once delivery and deduplicate by event id."
        ),
        "alternatives": [
            "Publish to the broker inside the request handler",
            "Use a change data capture pipeline",
        ],
        "supersedes": ["ADR-0009"],
    }
    classification = classify_status(adr)
    print("phase:", classification["phase"], "authoritative:", classification["authoritative"])
    print("next:", classification["allowed_transitions"])
    print("---")
    print(render_adr(adr), end="")


main()
# phase: active authoritative: True
# next: ['deprecated', 'superseded']
# ---
# # ADR-0012: Adopt an Outbox for Order Events
#
# - **Status:** Accepted
# - **Date:** 2025-04-08
# - **Supersedes:** ADR-0009
# - **Superseded by:** None
#
# ## Context
#
# Order writes and event publication must not diverge.
#
# Dual writes to the database and broker lose events on crash.
#
# ## Decision
#
# Write order events to an outbox table in the same transaction and relay them to the broker asynchronously.
#
# ## Consequences
#
# Order commits never lose an event.
#
# Consumers must tolerate at-least-once delivery and deduplicate by event id.
#
# ## Alternatives Considered
#
# - Publish to the broker inside the request handler
# - Use a change data capture pipeline
```

### Detecting a Broken Supersession Link

```python
def main():
    older = {
        "id": "ADR-0020",
        "title": "Use URL Versioning",
        "status": "superseded",
        "date": "2024-01-15",
        "context": "Clients need versioned endpoints.",
        "decision": "Put the major version in the URL path.",
        "consequences": "Paths change at every major release.",
        "alternatives": ["Use vendor media types"],
        "supersedes": [],
        "superseded_by": "ADR-0021",
    }
    newer = {
        "id": "ADR-0021",
        "title": "Use Media Type Versioning",
        "status": "accepted",
        "date": "2024-09-02",
        "context": "URL churn breaks saved links.",
        "decision": "Version representations with vendor media types.",
        "consequences": "URLs remain stable across major versions.",
        "alternatives": ["Keep URL versioning", "Run two URL trees"],
        "supersedes": ["ADR-0020"],
    }
    report = link_decisions([older, newer])
    print("ok:", report["ok"], "links:", len(report["links"]))
    print("diagnostics:", [(item["code"], item["severity"]) for item in report["diagnostics"]])
    for entry in report["timeline"]:
        print(entry["date"], entry["id"], entry["status"])


main()
# ok: True links: 2
# diagnostics: []
# 2024-01-15 ADR-0020 superseded
# 2024-09-02 ADR-0021 accepted
```

## Conformance

- A conforming implementation validates every field of a record in one pass and
  returns all diagnostics rather than stopping at the first bad field.
- A conforming implementation never mutates caller-owned mappings or lists.
- A conforming implementation renders byte-identical Markdown for equal input
  with a fixed metadata order, section order, and trailing newline.
- A conforming implementation rejects self links, duplicate supersedes entries,
  and duplicate ids with structured diagnostics.
- A conforming implementation detects missing link targets, supersession cycles
  of any length, status conflicts, asymmetry, and accepted targets still marked
  accepted with the documented codes and severities.
- A conforming implementation produces a timeline sorted by date then id and a
  link list sorted by source, target, and kind.
- A conforming implementation uses only the Python standard library, performs no
  filesystem or network access, and reads no ambient clock.

## Failure Modes

| Code | Trigger | Handling |
|------|---------|----------|
| `ADR_INVALID_MODEL` | Record or register item is not a mapping | Reject with structured diagnostic |
| `ADR_MISSING_FIELD` | Required field absent or null | Add the field before rendering |
| `ADR_INVALID_ID` | Id is not `ADR-NNNN` | Renumber with four digits |
| `ADR_INVALID_STATUS` | Status outside the five lifecycle values | Pick a documented status |
| `ADR_INVALID_DATE` | Malformed or impossible calendar date | Use the real record date |
| `ADR_EMPTY_ALTERNATIVES` | Alternatives list is empty | Record at least one rejected option |
| `ADR_SELF_LINK` | Record supersedes or is superseded by itself | Point at another ADR id |
| `ADR_DUPLICATE_LINK` | Same target listed twice in supersedes | Keep one reference |
| `ADR_MISSING_TARGET` | `supersedes` names an id absent from the register | Add the old record or fix the id |
| `ADR_MISSING_SUCCESSOR` | `superseded_by` names an id absent from the register | Add the replacement record or fix the id |
| `ADR_LINK_STATUS_CONFLICT` | Status and successor link disagree | Set status to superseded or clear the successor |
| `ADR_ASYMMETRIC_SUPERSESSION` | One side of a replacement does not name the other | Add the reciprocal link |
| `ADR_SUPERSESSION_CYCLE` | Replacement links form a loop | Break the cycle by choosing the current decision |
| `ADR_DUPLICATE_ID` | Two records share an id | Assign a new id to one record |

## Quick Reference

| Task | Call | Returns |
|------|------|---------|
| Validate one record | `validate_adr(adr)` | Report with all error and warning diagnostics |
| Classify a status | `classify_status(adr_or_status)` | Phase, authority, terminality, transitions |
| Analyse a register | `link_decisions(decisions)` | Links, timeline, status buckets, diagnostics |
| Render a record | `render_adr(adr)` | Deterministic Markdown page |
| Inspect a failure | `exc.diagnostics` / `diagnostic.to_dict()` | Structured code, field, severity, context |

## Related Modules

- [Release Changelog Documentation](changelog.mam) — records the releases in which accepted decisions ship.
- [Operational Runbook Documentation](runbook.mam) — procedures that implement operational consequences of a decision.
- [Documentation Index and Ownership Register](docs-index.mam) — tracks ADR owners, paths, links, and review dates.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Documentation templates](../../../templates/documentation/)
- [Versioned API Reference](documentation.mam)
