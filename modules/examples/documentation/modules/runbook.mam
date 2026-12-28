---
# MAM Metadata
id: example-runbook
name: Operational Runbook Documentation
version: 2.0.0
type: documentation

author: MAM Team

description: >
  Operational runbooks as a validated module: triggers, prerequisites, ordered
  steps with verification, rollback and escalation, completeness scoring,
  checklist generation, and deterministic Markdown rendering.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - documentation
  - runbook
  - operations

dependencies: []

capabilities:
  - validate_runbook
  - build_checklist
  - render_runbook
  - readiness_report

permissions:
  filesystem:
    - read
---

# Operational Runbook Documentation

## Purpose

A runbook is read under pressure by someone who did not write it, usually at
the worst moment of an incident. Missing verification steps, a skipped rollback
path, or an escalation contact nobody can reach are not editorial problems;
they are operational defects. This module treats the runbook as a validated
document with four jobs. It validates the runbook model and collects structured
diagnostics, generates an ordered checklist that an incident responder can
work through, renders a deterministic Markdown page, and scores operational
readiness from trigger coverage, prerequisites, command coverage, verification,
rollback, escalation channels, and ownership metadata.

The readiness score is the reason this is a module rather than a wiki page. A
wiki page cannot tell an author that the rollback path has no tested command.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| runbook | object | Yes | Runbook document with `id`, `title`, `owner`, `severity`, `triggers`, `prerequisites`, `steps`, `rollback`, `escalation` |
| steps | array | Yes | Ordered action records with `title`, `action`, `verify`, optional `command` and `destructive` |
| rollback | array | Yes | Ordered recovery records using the same step shape as `steps` |
| escalation | array | Yes | Contact records with `when`, `contact`, and optional `channel` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| report | object | `ok`, error and warning counts, and structured `diagnostics` |
| checklist | object | Flat ordered checklist items across prepare, execute, rollback, and escalate phases |
| markdown | string | Deterministic runbook page with sections and fenced commands |
| readiness | object | `score` from 0 to 100, `grade`, `ready` flag, `breakdown`, `blockers`, and `warnings` |

## Capabilities

### validate_runbook

Validate structure and advisory completeness, returning one report with every
error and warning diagnostic in deterministic field order.

### build_checklist

Normalize a structurally valid runbook into an ordered checklist of
prerequisites, execution steps, rollback steps, and escalation triggers.

### render_runbook

Render a structurally valid runbook as a deterministic Markdown page with
triggers, prerequisites, numbered steps, rollback, and escalation sections.

### readiness_report

Score operational readiness out of 100 across seven weighted dimensions, name
blocking errors when the runbook is invalid, and flag whether it is ready.

## Audience

- **Primary:** on-call engineers and incident commanders executing a procedure
  step by step.
- **Secondary:** service owners reviewing whether a runbook is complete enough
  to hand to another team.
- **Not the audience:** customers or executives seeking a status summary. A
  runbook is imperative, ordered, and written for the person holding the pager.

## Runbook Model

A runbook is a mapping with the following fields.

| Field | Type | Required | Rule |
|-------|------|----------|------|
| `id` | string | Yes | Lowercase slug, 2 to 64 characters, starts with a letter or digit |
| `title` | string | Yes | Non-empty, at most 120 characters after whitespace collapse |
| `owner` | string | Yes | Owning team or role, at most 120 characters |
| `severity` | string | Yes | One of `low`, `medium`, `high`, `critical` |
| `triggers` | array | Yes | One to 20 non-empty conditions that start the runbook |
| `prerequisites` | array | No | Zero to 30 access, tooling, or backup checks; empty produces a warning |
| `steps` | array | Yes | One to 50 ordered step mappings |
| `rollback` | array | Yes | One to 50 ordered step mappings describing recovery |
| `escalation` | array | Yes | One to 20 escalation mappings |

Each step mapping has `title`, `action`, and `verify` as required non-empty
strings, plus optional `command` and `destructive`. Commands preserve line
breaks and indentation so a multi-line shell procedure survives rendering; all
other prose fields have whitespace collapsed to single spaces. Each escalation
mapping has required `when` and `contact` strings and an optional `channel`.

## Readiness Scoring

A structurally invalid runbook scores 0 with grade `F`, `ready: false`, and the
error diagnostics listed as blockers. A structurally valid runbook is scored
across seven dimensions totalling 100 points.

| Dimension | Points | Rule |
|-----------|--------|------|
| `triggers` | 20 | Half credit for one trigger, full credit for two or more |
| `prerequisites` | 15 | Full credit when at least one prerequisite is recorded |
| `step_commands` | 20 | Proportional to steps that include a command |
| `step_verification` | 15 | Proportional to steps that include verification |
| `rollback_commands` | 10 | Proportional to rollback steps that include a command |
| `escalation_channels` | 10 | Proportional to escalation contacts that name a channel |
| `metadata` | 10 | Full credit when id, title, owner, and severity are present |

Scores are rounded half-up with integer arithmetic, so the result is identical
on every platform. Grades are `A` at 90 or above, `B` at 80, `C` at 70, `D` at
60, and `F` below 60. A runbook is `ready` when it has no structural errors and
scores at least 80.

## Rules

- Validation never raises for malformed input; it returns a report whose
  `ok` is false and whose `diagnostics` explain every error found.
- `build_checklist`, `render_runbook`, and `_require_runbook` raise
  `RunbookError` carrying all error diagnostics when the runbook is invalid;
  warnings alone never block them.
- An id must match `^[a-z0-9][a-z0-9-]{1,63}$`; uppercase, spaces, and
  underscores are rejected.
- Severity is matched case-insensitively and stored in lowercase.
- Steps and rollback entries are ordered as supplied; this module never
  reorders procedure steps.
- Destructive steps are allowed but flagged in both the checklist and the
  rendered Markdown so an operator pauses before running them.
- A step without `verify` or without `action` is a structural error, not a
  warning, because the operator would not know whether the step worked.
- Prerequisites, escalation channels, duplicate trigger text, duplicate step
  titles, and missing escalation channels are warnings that reduce readiness
  rather than structural errors.
- Rendering is pure: same runbook, byte-identical Markdown, trailing newline,
  no ambient clock, no filesystem access.
- Input mappings and lists are never mutated; every returned structure is
  freshly built.
- Command fences are emitted with the standard Markdown fence marker and a
  `bash` language hint; command lines keep their relative indentation.

## Workflow

```mermaid
flowchart TD
    A[runbook mapping] --> B[validate_runbook]
    B --> C{structural errors}
    C -->|yes| D[ok false with diagnostics]
    D --> E[readiness score 0 grade F]
    C -->|no| F[warnings only]
    F --> G[build_checklist]
    F --> H[render_runbook]
    F --> I[readiness_report]
    I --> J[weighted score and grade]
    J --> K{score at least 80}
    K -->|yes| L[ready true]
    K -->|no| M[ready false with breakdown]
    G --> N[prepare, execute, rollback, escalate items]
    H --> O[deterministic Markdown]
```

## Python

```python
from __future__ import annotations

import re
from dataclasses import dataclass, field as dataclass_field
from typing import Any, Callable, Mapping, Sequence

SEVERITIES: tuple[str, ...] = ("low", "medium", "high", "critical")
MAX_TITLE = 120
MAX_OWNER = 120
MAX_ITEM = 240
MAX_ACTION = 500
MAX_VERIFY = 300
MAX_COMMAND = 500
MAX_TRIGGERS = 20
MAX_PREREQUISITES = 30
MAX_STEPS = 50
MAX_ROLLBACK = 50
MAX_ESCALATION = 20
_RUNBOOK_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,63}$")
_FENCE = chr(96) * 3


@dataclass(frozen=True)
class Diagnostic:
    """One structured validation finding for a runbook."""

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


class RunbookError(ValueError):
    """Structured runbook failure carrying one or more diagnostics."""

    def __init__(self, diagnostics: Diagnostic | Sequence[Diagnostic]) -> None:
        items = [diagnostics] if isinstance(diagnostics, Diagnostic) else list(diagnostics)
        if not items:
            raise ValueError("RunbookError requires at least one diagnostic")
        self.diagnostics: tuple[Diagnostic, ...] = tuple(items)
        self.diagnostic = self.diagnostics[0]
        self.code = self.diagnostic.code
        super().__init__(f"{self.diagnostic.code}: {self.diagnostic.message}")


def _fail(code: str, message: str, field: str = "", **context: Any) -> RunbookError:
    return RunbookError(Diagnostic(code, message, field, "error", context))


def _text(mapping: Mapping[str, Any], key: str, field_name: str, max_length: int) -> str:
    value = mapping.get(key)
    if value is None:
        raise _fail("RUNBOOK_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail("RUNBOOK_INVALID_TYPE", f"{field_name} must be a string", field_name)
    text = " ".join(value.split())
    if not text:
        raise _fail("RUNBOOK_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if len(text) > max_length:
        raise _fail(
            "RUNBOOK_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    if any(ord(char) < 32 for char in text):
        raise _fail(
            "RUNBOOK_INVALID_CHARACTER",
            f"{field_name} contains a control character",
            field_name,
        )
    return text


def _optional_text(
    mapping: Mapping[str, Any],
    key: str,
    field_name: str,
    max_length: int,
) -> str | None:
    value = mapping.get(key)
    if value is None:
        return None
    if not isinstance(value, str):
        raise _fail("RUNBOOK_INVALID_TYPE", f"{field_name} must be a string or null", field_name)
    text = " ".join(value.split())
    if not text:
        raise _fail("RUNBOOK_EMPTY_TEXT", f"{field_name} must not be blank when present", field_name)
    if len(text) > max_length:
        raise _fail(
            "RUNBOOK_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    if any(ord(char) < 32 for char in text):
        raise _fail(
            "RUNBOOK_INVALID_CHARACTER",
            f"{field_name} contains a control character",
            field_name,
        )
    return text


def _command(mapping: Mapping[str, Any], key: str, field_name: str, max_length: int) -> str | None:
    value = mapping.get(key)
    if value is None:
        return None
    if not isinstance(value, str):
        raise _fail("RUNBOOK_INVALID_TYPE", f"{field_name} must be a string or null", field_name)
    text = value.replace("\r\n", "\n").replace("\r", "\n")
    if any(ord(char) < 32 and char not in "\n\t" for char in text):
        raise _fail(
            "RUNBOOK_INVALID_CHARACTER",
            f"{field_name} contains a control character",
            field_name,
        )
    lines = [line.rstrip() for line in text.split("\n")]
    cleaned = "\n".join(lines).strip()
    if not cleaned:
        raise _fail("RUNBOOK_EMPTY_TEXT", f"{field_name} must not be blank when present", field_name)
    if len(cleaned) > max_length:
        raise _fail(
            "RUNBOOK_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    return cleaned


def _flag(mapping: Mapping[str, Any], key: str, field_name: str, default: bool = False) -> bool:
    value = mapping.get(key, default)
    if not isinstance(value, bool):
        raise _fail("RUNBOOK_INVALID_TYPE", f"{field_name} must be a boolean", field_name)
    return value


def _sequence(
    mapping: Mapping[str, Any],
    key: str,
    field_name: str,
    *,
    required: bool,
    min_items: int,
    max_items: int,
) -> list[Any]:
    value = mapping.get(key)
    if value is None:
        if required:
            raise _fail("RUNBOOK_MISSING_FIELD", f"{field_name} is required", field_name)
        return []
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence):
        raise _fail("RUNBOOK_INVALID_TYPE", f"{field_name} must be a list", field_name)
    items = list(value)
    if len(items) < min_items:
        code = "RUNBOOK_EMPTY_LIST" if min_items == 1 else "RUNBOOK_TOO_FEW_ITEMS"
        raise _fail(code, f"{field_name} must contain at least {min_items} item(s)", field_name)
    if len(items) > max_items:
        raise _fail(
            "RUNBOOK_TOO_MANY_ITEMS",
            f"{field_name} must contain at most {max_items} items",
            field_name,
            max_items=max_items,
        )
    return items


def _text_list(
    mapping: Mapping[str, Any],
    key: str,
    field_name: str,
    *,
    required: bool,
    max_items: int,
    item_max: int,
) -> list[str]:
    raw_items = _sequence(
        mapping,
        key,
        field_name,
        required=required,
        min_items=0 if not required else 1,
        max_items=max_items,
    )
    items: list[str] = []
    for index, raw in enumerate(raw_items):
        item_field = f"{field_name}[{index}]"
        if not isinstance(raw, str):
            raise _fail("RUNBOOK_INVALID_TYPE", f"{item_field} must be a string", item_field)
        text = " ".join(raw.split())
        if not text:
            raise _fail("RUNBOOK_EMPTY_TEXT", f"{item_field} must not be empty", item_field)
        if len(text) > item_max:
            raise _fail(
                "RUNBOOK_TEXT_TOO_LONG",
                f"{item_field} must be at most {item_max} characters",
                item_field,
                max_length=item_max,
            )
        if any(ord(char) < 32 for char in text):
            raise _fail(
                "RUNBOOK_INVALID_CHARACTER",
                f"{item_field} contains a control character",
                item_field,
            )
        items.append(text)
    return items


def _normalize_step(raw: Any, field_name: str) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise _fail("RUNBOOK_INVALID_STEP", f"{field_name} must be a mapping", field_name)
    return {
        "title": _text(raw, "title", f"{field_name}.title", MAX_TITLE),
        "action": _text(raw, "action", f"{field_name}.action", MAX_ACTION),
        "verify": _text(raw, "verify", f"{field_name}.verify", MAX_VERIFY),
        "command": _command(raw, "command", f"{field_name}.command", MAX_COMMAND),
        "destructive": _flag(raw, "destructive", f"{field_name}.destructive", False),
    }


def _normalize_escalation(raw: Any, field_name: str) -> dict[str, Any]:
    if not isinstance(raw, Mapping):
        raise _fail("RUNBOOK_INVALID_ESCALATION", f"{field_name} must be a mapping", field_name)
    return {
        "when": _text(raw, "when", f"{field_name}.when", 200),
        "contact": _text(raw, "contact", f"{field_name}.contact", MAX_OWNER),
        "channel": _optional_text(raw, "channel", f"{field_name}.channel", 80),
    }


def _analyze(runbook: Any) -> tuple[dict[str, Any], list[Diagnostic]]:
    model: dict[str, Any] = {
        "id": None,
        "title": None,
        "owner": None,
        "severity": None,
        "triggers": [],
        "prerequisites": [],
        "steps": [],
        "rollback": [],
        "escalation": [],
    }
    diagnostics: list[Diagnostic] = []
    if not isinstance(runbook, Mapping):
        diagnostics.append(
            Diagnostic("RUNBOOK_INVALID_MODEL", "runbook must be a mapping", "runbook", "error")
        )
        return model, diagnostics

    def capture(action: Callable[[], Any]) -> Any:
        try:
            return action()
        except RunbookError as exc:
            diagnostics.extend(exc.diagnostics)
            return None

    def check_id() -> str:
        raw = runbook.get("id")
        if not isinstance(raw, str) or _RUNBOOK_ID_RE.match(raw.strip()) is None:
            raise _fail(
                "RUNBOOK_INVALID_ID",
                "id must be a lowercase slug of 2 to 64 characters",
                "id",
            )
        return raw.strip()

    def check_severity() -> str:
        raw = runbook.get("severity")
        if not isinstance(raw, str) or raw.strip().lower() not in SEVERITIES:
            raise _fail(
                "RUNBOOK_INVALID_SEVERITY",
                f"severity must be one of {', '.join(SEVERITIES)}",
                "severity",
            )
        return raw.strip().lower()

    model["id"] = capture(check_id)
    model["title"] = capture(lambda: _text(runbook, "title", "title", MAX_TITLE))
    model["owner"] = capture(lambda: _text(runbook, "owner", "owner", MAX_OWNER))
    model["severity"] = capture(check_severity)
    triggers = capture(
        lambda: _text_list(
            runbook, "triggers", "triggers", required=True, max_items=MAX_TRIGGERS, item_max=MAX_ITEM
        )
    )
    if triggers is not None:
        model["triggers"] = triggers
    prerequisites = capture(
        lambda: _text_list(
            runbook,
            "prerequisites",
            "prerequisites",
            required=False,
            max_items=MAX_PREREQUISITES,
            item_max=MAX_ITEM,
        )
    )
    if prerequisites is not None:
        model["prerequisites"] = prerequisites

    def normalize_collection(
        key: str,
        max_items: int,
        normalizer: Callable[[Any, str], dict[str, Any]],
    ) -> list[tuple[int, dict[str, Any]]]:
        raw_items = capture(
            lambda: _sequence(
                runbook, key, key, required=True, min_items=1, max_items=max_items
            )
        )
        if raw_items is None:
            return []
        normalized: list[tuple[int, dict[str, Any]]] = []
        for index, raw in enumerate(raw_items):
            item = capture(lambda index=index, raw=raw: normalizer(raw, f"{key}[{index}]"))
            if item is not None:
                normalized.append((index, item))
        return normalized

    step_pairs = normalize_collection("steps", MAX_STEPS, _normalize_step)
    rollback_pairs = normalize_collection("rollback", MAX_ROLLBACK, _normalize_step)
    escalation_pairs = normalize_collection("escalation", MAX_ESCALATION, _normalize_escalation)
    model["steps"] = [item for _, item in step_pairs]
    model["rollback"] = [item for _, item in rollback_pairs]
    model["escalation"] = [item for _, item in escalation_pairs]

    warnings: list[Diagnostic] = []
    if prerequisites is not None and not prerequisites:
        warnings.append(
            Diagnostic(
                "RUNBOOK_NO_PREREQUISITES",
                "no prerequisites recorded; confirm no access or tooling is needed",
                "prerequisites",
                "warning",
            )
        )
    if triggers:
        seen_triggers: set[str] = set()
        for index, trigger in enumerate(triggers):
            folded = trigger.casefold()
            if folded in seen_triggers:
                warnings.append(
                    Diagnostic(
                        "RUNBOOK_DUPLICATE_TRIGGER",
                        "duplicate trigger text",
                        f"triggers[{index}]",
                        "warning",
                        {"text": trigger},
                    )
                )
            seen_triggers.add(folded)
    seen_titles: dict[str, int] = {}
    for index, step in step_pairs:
        folded = step["title"].casefold()
        if folded in seen_titles:
            warnings.append(
                Diagnostic(
                    "RUNBOOK_DUPLICATE_STEP_TITLE",
                    f"step title duplicates steps[{seen_titles[folded]}]",
                    f"steps[{index}].title",
                    "warning",
                    {"title": step["title"], "first_index": seen_titles[folded]},
                )
            )
        else:
            seen_titles[folded] = index
    for index, escalation in escalation_pairs:
        if escalation["channel"] is None:
            warnings.append(
                Diagnostic(
                    "RUNBOOK_ESCALATION_NO_CHANNEL",
                    "escalation contact has no channel; add a paging, phone, or chat channel",
                    f"escalation[{index}].channel",
                    "warning",
                    {"contact": escalation["contact"]},
                )
            )
    return model, diagnostics + warnings


def _require_runbook(runbook: Any) -> dict[str, Any]:
    model, diagnostics = _analyze(runbook)
    errors = [diagnostic for diagnostic in diagnostics if diagnostic.severity == "error"]
    if errors:
        raise RunbookError(errors)
    return model


def validate_runbook(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Validate a runbook and return every error and warning diagnostic."""
    _, diagnostics = _analyze(runbook)
    errors = [diagnostic for diagnostic in diagnostics if diagnostic.severity == "error"]
    warnings = [diagnostic for diagnostic in diagnostics if diagnostic.severity == "warning"]
    return {
        "ok": not errors,
        "error_count": len(errors),
        "warning_count": len(warnings),
        "diagnostics": [diagnostic.to_dict() for diagnostic in diagnostics],
    }


def build_checklist(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Build a flat ordered checklist; raises RunbookError when invalid."""
    model = _require_runbook(runbook)
    items: list[dict[str, Any]] = []
    for index, text in enumerate(model["prerequisites"], 1):
        items.append(
            {
                "phase": "prepare",
                "index": index,
                "kind": "prerequisite",
                "text": f"Confirm prerequisite: {text}",
                "command": None,
                "verify": None,
                "destructive": False,
                "checked": False,
            }
        )
    for index, step in enumerate(model["steps"], 1):
        items.append(
            {
                "phase": "execute",
                "index": index,
                "kind": "step",
                "title": step["title"],
                "text": f"Step {index}: {step['title']} - {step['action']}",
                "action": step["action"],
                "command": step["command"],
                "verify": step["verify"],
                "destructive": step["destructive"],
                "checked": False,
            }
        )
    for index, step in enumerate(model["rollback"], 1):
        items.append(
            {
                "phase": "rollback",
                "index": index,
                "kind": "rollback_step",
                "title": step["title"],
                "text": f"Rollback {index}: {step['title']} - {step['action']}",
                "action": step["action"],
                "command": step["command"],
                "verify": step["verify"],
                "destructive": step["destructive"],
                "checked": False,
            }
        )
    for index, escalation in enumerate(model["escalation"], 1):
        channel = f" via {escalation['channel']}" if escalation["channel"] else ""
        items.append(
            {
                "phase": "escalate",
                "index": index,
                "kind": "escalation",
                "text": (
                    f"Escalate when {escalation['when']} to "
                    f"{escalation['contact']}{channel}"
                ),
                "when": escalation["when"],
                "contact": escalation["contact"],
                "channel": escalation["channel"],
                "checked": False,
            }
        )
    return {
        "runbook_id": model["id"],
        "title": model["title"],
        "owner": model["owner"],
        "severity": model["severity"],
        "items": items,
        "total": len(items),
        "destructive_steps": sum(1 for step in model["steps"] if step["destructive"]),
    }


def _append_step(lines: list[str], index: int, step: Mapping[str, Any]) -> None:
    lines.append(f"{index}. **{step['title']}**")
    lines.append(f"   - Action: {step['action']}")
    if step["command"] is not None:
        lines.append("   - Command:")
        lines.append(f"     {_FENCE}bash")
        for command_line in step["command"].split("\n"):
            lines.append(f"     {command_line}" if command_line else "")
        lines.append(f"     {_FENCE}")
    lines.append(f"   - Verify: {step['verify']}")
    if step["destructive"]:
        lines.append("   - Destructive: yes, confirm the rollback path before running")


def render_runbook(runbook: Mapping[str, Any]) -> str:
    """Render a runbook as deterministic Markdown; raises on structural errors."""
    model = _require_runbook(runbook)
    lines: list[str] = [
        f"# Runbook: {model['title']}",
        "",
        f"- **Id:** `{model['id']}`",
        f"- **Owner:** `{model['owner']}`",
        f"- **Severity:** `{model['severity']}`",
        "",
        "## Triggers",
        "",
    ]
    lines.extend(f"- {trigger}" for trigger in model["triggers"])
    lines.extend(["", "## Prerequisites", ""])
    if model["prerequisites"]:
        lines.extend(f"- {item}" for item in model["prerequisites"])
    else:
        lines.append("None recorded.")
    lines.extend(["", "## Steps", ""])
    for index, step in enumerate(model["steps"], 1):
        _append_step(lines, index, step)
    lines.extend(["", "## Rollback", ""])
    for index, step in enumerate(model["rollback"], 1):
        _append_step(lines, index, step)
    lines.extend(["", "## Escalation", ""])
    for escalation in model["escalation"]:
        channel = f" via {escalation['channel']}" if escalation["channel"] else ""
        lines.append(f"- When {escalation['when']}: {escalation['contact']}{channel}")
    return "\n".join(lines) + "\n"


def _points(weight: int, good: int, total: int) -> int:
    if total <= 0:
        return 0
    return (weight * good * 2 + total) // (2 * total)


def readiness_report(runbook: Mapping[str, Any]) -> dict[str, Any]:
    """Score operational readiness from 0 to 100 with a graded breakdown."""
    model, diagnostics = _analyze(runbook)
    errors = [diagnostic for diagnostic in diagnostics if diagnostic.severity == "error"]
    warnings = [diagnostic for diagnostic in diagnostics if diagnostic.severity == "warning"]
    if errors:
        return {
            "runbook_id": model.get("id"),
            "title": model.get("title"),
            "score": 0,
            "grade": "F",
            "ready": False,
            "breakdown": [],
            "blockers": [diagnostic.to_dict() for diagnostic in errors],
            "warnings": [diagnostic.to_dict() for diagnostic in warnings],
        }
    steps = model["steps"]
    rollback = model["rollback"]
    escalation = model["escalation"]
    breakdown = [
        {
            "dimension": "triggers",
            "earned": _points(20, min(len(model["triggers"]), 2), 2),
            "possible": 20,
        },
        {
            "dimension": "prerequisites",
            "earned": 15 if model["prerequisites"] else 0,
            "possible": 15,
        },
        {
            "dimension": "step_commands",
            "earned": _points(20, sum(1 for step in steps if step["command"] is not None), len(steps)),
            "possible": 20,
        },
        {
            "dimension": "step_verification",
            "earned": _points(15, sum(1 for step in steps if step["verify"]), len(steps)),
            "possible": 15,
        },
        {
            "dimension": "rollback_commands",
            "earned": _points(
                10, sum(1 for step in rollback if step["command"] is not None), len(rollback)
            ),
            "possible": 10,
        },
        {
            "dimension": "escalation_channels",
            "earned": _points(
                10, sum(1 for item in escalation if item["channel"] is not None), len(escalation)
            ),
            "possible": 10,
        },
        {
            "dimension": "metadata",
            "earned": 10
            if model["id"] and model["title"] and model["owner"] and model["severity"]
            else 0,
            "possible": 10,
        },
    ]
    score = sum(item["earned"] for item in breakdown)
    if score >= 90:
        grade = "A"
    elif score >= 80:
        grade = "B"
    elif score >= 70:
        grade = "C"
    elif score >= 60:
        grade = "D"
    else:
        grade = "F"
    return {
        "runbook_id": model["id"],
        "title": model["title"],
        "owner": model["owner"],
        "severity": model["severity"],
        "score": score,
        "grade": grade,
        "ready": score >= 80,
        "breakdown": breakdown,
        "blockers": [],
        "warnings": [diagnostic.to_dict() for diagnostic in warnings],
    }
```

## Tests

### Input

```yaml
runbook: db-failover
severity: critical
steps: 2
rollback: 1
escalation: 2
```

### Expected

```yaml
ok: true
error_count: 0
warning_count: 0
score: 100
grade: A
ready: true
```

```python
def _sample_runbook():
    return {
        "id": "db-failover",
        "title": "Database Failover",
        "owner": "payments-platform",
        "severity": "critical",
        "triggers": [
            "Primary database unavailable for 60 seconds",
            "Replication lag above 30 seconds",
        ],
        "prerequisites": [
            "Pager access to the on-call rotation",
            "Read access to the failover dashboard",
        ],
        "steps": [
            {
                "title": "Confirm the outage",
                "action": "Check primary health and replication lag.",
                "command": "pg_isready -h primary\npg_stat_replication",
                "verify": "Primary reports no response and replica lag is visible.",
            },
            {
                "title": "Promote the replica",
                "action": "Promote the standby and redirect the service endpoint.",
                "command": "pg_ctl promote -D /var/lib/postgresql/data",
                "verify": "The new primary accepts writes and the endpoint resolves to it.",
                "destructive": True,
            },
        ],
        "rollback": [
            {
                "title": "Demote the new primary",
                "action": "Stop writes and restore the original primary after it recovers.",
                "command": "pg_ctl stop -m fast",
                "verify": "Service reads are served by the restored primary.",
            }
        ],
        "escalation": [
            {
                "when": "Promotion fails twice",
                "contact": "Database on-call",
                "channel": "#inc-db",
            },
            {
                "when": "Data loss is suspected",
                "contact": "Incident commander",
                "channel": "#inc-command",
            },
        ],
    }


def _expect_runbook_error(action, code=None):
    try:
        action()
    except RunbookError as exc:
        if code is not None:
            assert exc.code == code, (exc.code, code)
        assert exc.diagnostics
        assert exc.diagnostic is exc.diagnostics[0]
        return exc
    raise AssertionError("expected RunbookError")


def test_validate_runbook_accepts_complete_runbook():
    runbook = _sample_runbook()
    report = validate_runbook(runbook)
    assert report["ok"] is True
    assert report["error_count"] == 0
    assert report["warning_count"] == 0
    assert report["diagnostics"] == []


def test_validate_runbook_normalizes_without_mutating_input():
    runbook = _sample_runbook()
    runbook["id"] = "  db-failover  "
    runbook["title"] = "  Database\t Failover "
    runbook["severity"] = " CRITICAL "
    before = {key: value for key, value in runbook.items()}
    assert validate_runbook(runbook)["ok"] is True
    checklist = build_checklist(runbook)
    assert checklist["runbook_id"] == "db-failover"
    assert checklist["title"] == "Database Failover"
    assert checklist["severity"] == "critical"
    assert runbook["id"] == before["id"]
    assert runbook["title"] == before["title"]


def test_validate_runbook_requires_core_fields():
    cases = [
        ("id", "RUNBOOK_INVALID_ID"),
        ("title", "RUNBOOK_MISSING_FIELD"),
        ("owner", "RUNBOOK_MISSING_FIELD"),
        ("severity", "RUNBOOK_INVALID_SEVERITY"),
        ("triggers", "RUNBOOK_MISSING_FIELD"),
        ("steps", "RUNBOOK_MISSING_FIELD"),
        ("rollback", "RUNBOOK_MISSING_FIELD"),
        ("escalation", "RUNBOOK_MISSING_FIELD"),
    ]
    for key, expected in cases:
        runbook = _sample_runbook()
        del runbook[key]
        report = validate_runbook(runbook)
        assert report["ok"] is False, key
        codes = [item["code"] for item in report["diagnostics"]]
        assert expected in codes, (key, codes)
        assert all(item["severity"] == "error" for item in report["diagnostics"])
    non_mapping = validate_runbook(None)
    assert non_mapping["ok"] is False
    assert non_mapping["diagnostics"][0]["code"] == "RUNBOOK_INVALID_MODEL"


def test_validate_runbook_collects_multiple_errors():
    runbook = _sample_runbook()
    runbook["id"] = "Bad ID"
    runbook["title"] = "   "
    del runbook["owner"]
    runbook["severity"] = "urgent"
    runbook["triggers"] = []
    report = validate_runbook(runbook)
    assert report["ok"] is False
    codes = {item["code"] for item in report["diagnostics"]}
    assert {
        "RUNBOOK_INVALID_ID",
        "RUNBOOK_EMPTY_TEXT",
        "RUNBOOK_MISSING_FIELD",
        "RUNBOOK_INVALID_SEVERITY",
        "RUNBOOK_EMPTY_LIST",
    } <= codes
    assert report["error_count"] == len(report["diagnostics"])
    assert report["warning_count"] == 0


def test_validate_runbook_prerequisites_warning_does_not_fail():
    runbook = _sample_runbook()
    runbook["prerequisites"] = []
    report = validate_runbook(runbook)
    assert report["ok"] is True
    assert report["error_count"] == 0
    assert report["warning_count"] == 1
    diagnostic = report["diagnostics"][0]
    assert diagnostic["code"] == "RUNBOOK_NO_PREREQUISITES"
    assert diagnostic["severity"] == "warning"
    assert diagnostic["field"] == "prerequisites"
    del runbook["prerequisites"]
    assert validate_runbook(runbook)["warning_count"] == 1


def test_validate_runbook_reports_advisory_warnings():
    runbook = _sample_runbook()
    runbook["triggers"] = ["Primary down", " primary   DOWN "]
    runbook["steps"][1]["title"] = "confirm the outage"
    del runbook["escalation"][0]["channel"]
    report = validate_runbook(runbook)
    assert report["ok"] is True
    assert report["error_count"] == 0
    assert report["warning_count"] == 3
    codes = [item["code"] for item in report["diagnostics"]]
    assert codes == [
        "RUNBOOK_DUPLICATE_TRIGGER",
        "RUNBOOK_DUPLICATE_STEP_TITLE",
        "RUNBOOK_ESCALATION_NO_CHANNEL",
    ]
    fields = [item["field"] for item in report["diagnostics"]]
    assert fields == ["triggers[1]", "steps[1].title", "escalation[0].channel"]


def test_validate_runbook_rejects_malformed_steps():
    cases = []
    runbook = _sample_runbook()
    runbook["steps"][0] = "not a step"
    cases.append((runbook, "RUNBOOK_INVALID_STEP", "steps[0]"))
    runbook = _sample_runbook()
    del runbook["steps"][0]["verify"]
    cases.append((runbook, "RUNBOOK_MISSING_FIELD", "steps[0].verify"))
    runbook = _sample_runbook()
    runbook["steps"][0]["action"] = "   "
    cases.append((runbook, "RUNBOOK_EMPTY_TEXT", "steps[0].action"))
    runbook = _sample_runbook()
    runbook["steps"][0]["destructive"] = "yes"
    cases.append((runbook, "RUNBOOK_INVALID_TYPE", "steps[0].destructive"))
    runbook = _sample_runbook()
    runbook["steps"][0]["command"] = 42
    cases.append((runbook, "RUNBOOK_INVALID_TYPE", "steps[0].command"))
    runbook = _sample_runbook()
    runbook["steps"] = []
    cases.append((runbook, "RUNBOOK_EMPTY_LIST", "steps"))
    for runbook, expected, field in cases:
        report = validate_runbook(runbook)
        assert report["ok"] is False
        diagnostic = report["diagnostics"][0]
        assert diagnostic["code"] == expected, (diagnostic, expected)
        assert diagnostic["field"] == field
        assert diagnostic["severity"] == "error"


def test_validate_runbook_rejects_malformed_rollback_and_escalation():
    runbook = _sample_runbook()
    runbook["rollback"] = []
    runbook["escalation"] = []
    report = validate_runbook(runbook)
    assert [item["code"] for item in report["diagnostics"]] == [
        "RUNBOOK_EMPTY_LIST",
        "RUNBOOK_EMPTY_LIST",
    ]
    assert [item["field"] for item in report["diagnostics"]] == ["rollback", "escalation"]

    runbook = _sample_runbook()
    del runbook["rollback"][0]["action"]
    del runbook["escalation"][1]["contact"]
    report = validate_runbook(runbook)
    assert report["ok"] is False
    assert [item["field"] for item in report["diagnostics"]] == [
        "rollback[0].action",
        "escalation[1].contact",
    ]

    runbook = _sample_runbook()
    runbook["escalation"][0] = "not a mapping"
    report = validate_runbook(runbook)
    assert report["diagnostics"][0]["code"] == "RUNBOOK_INVALID_ESCALATION"

    runbook = _sample_runbook()
    runbook["escalation"][0]["channel"] = "   "
    report = validate_runbook(runbook)
    assert report["diagnostics"][0]["field"] == "escalation[0].channel"
    assert report["diagnostics"][0]["code"] == "RUNBOOK_EMPTY_TEXT"


def test_build_checklist_orders_phases_and_counts():
    runbook = _sample_runbook()
    checklist = build_checklist(runbook)
    assert checklist["runbook_id"] == "db-failover"
    assert checklist["severity"] == "critical"
    assert checklist["total"] == 7
    assert checklist["destructive_steps"] == 1
    items = checklist["items"]
    assert [item["phase"] for item in items] == [
        "prepare",
        "prepare",
        "execute",
        "execute",
        "rollback",
        "escalate",
        "escalate",
    ]
    assert [item["index"] for item in items] == [1, 2, 1, 2, 1, 1, 2]
    assert items[0]["text"] == "Confirm prerequisite: Pager access to the on-call rotation"
    assert items[2]["text"] == "Step 1: Confirm the outage - Check primary health and replication lag."
    assert items[3]["destructive"] is True
    assert items[3]["command"] == "pg_ctl promote -D /var/lib/postgresql/data"
    assert items[2]["command"] == "pg_isready -h primary\npg_stat_replication"
    assert items[4]["kind"] == "rollback_step"
    assert items[5]["text"] == "Escalate when Promotion fails twice to Database on-call via #inc-db"
    assert all(item["checked"] is False for item in items)
    assert "checked" not in runbook


def test_build_checklist_raises_structured_errors():
    runbook = _sample_runbook()
    del runbook["owner"]
    del runbook["steps"][1]["verify"]
    exc = _expect_runbook_error(lambda: build_checklist(runbook))
    assert exc.code in {"RUNBOOK_MISSING_FIELD", "RUNBOOK_INVALID_ID"}
    assert len(exc.diagnostics) >= 2
    assert [item.field for item in exc.diagnostics] == ["owner", "steps[1].verify"]
    assert all(item.to_dict()["severity"] == "error" for item in exc.diagnostics)
    assert _expect_runbook_error(lambda: build_checklist(None), "RUNBOOK_INVALID_MODEL")
    assert _expect_runbook_error(lambda: render_runbook([]), "RUNBOOK_INVALID_MODEL")
    non_mapping = readiness_report("nope")
    assert non_mapping["score"] == 0
    assert non_mapping["blockers"][0]["code"] == "RUNBOOK_INVALID_MODEL"


def test_render_runbook_is_deterministic_markdown():
    runbook = _sample_runbook()
    rendered = render_runbook(runbook)
    assert rendered == render_runbook(runbook)
    assert rendered.startswith("# Runbook: Database Failover\n\n")
    assert "- **Id:** `db-failover`\n" in rendered
    assert "- **Owner:** `payments-platform`\n" in rendered
    assert "- **Severity:** `critical`\n" in rendered
    headings = [
        "## Triggers",
        "## Prerequisites",
        "## Steps",
        "## Rollback",
        "## Escalation",
    ]
    positions = [rendered.index(heading) for heading in headings]
    assert positions == sorted(positions)
    assert "- Primary database unavailable for 60 seconds\n" in rendered
    assert "1. **Confirm the outage**\n" in rendered
    assert "2. **Promote the replica**\n" in rendered
    assert "   - Verify: The new primary accepts writes" in rendered
    assert "- When Promotion fails twice: Database on-call via #inc-db\n" in rendered
    assert rendered.endswith("\n") and not rendered.endswith("\n\n")
    assert runbook == _sample_runbook()


def test_render_runbook_renders_command_fences_and_destructive_notes():
    runbook = _sample_runbook()
    rendered = render_runbook(runbook)
    assert rendered.count(_FENCE) == 6
    assert f"     {_FENCE}bash\n" in rendered
    assert "     pg_isready -h primary\n     pg_stat_replication\n" in rendered
    assert "   - Destructive: yes, confirm the rollback path before running\n" in rendered
    assert "1. **Demote the new primary**\n" in rendered
    assert "   - Command:\n" in rendered


def test_render_runbook_handles_missing_prerequisites_and_commands():
    runbook = _sample_runbook()
    runbook["prerequisites"] = []
    for step in runbook["steps"] + runbook["rollback"]:
        step.pop("command", None)
    rendered = render_runbook(runbook)
    assert "## Prerequisites\n\nNone recorded.\n" in rendered
    assert _FENCE not in rendered
    assert "   - Command:" not in rendered


def test_readiness_report_full_runbook_scores_100():
    report = readiness_report(_sample_runbook())
    assert report["score"] == 100
    assert report["grade"] == "A"
    assert report["ready"] is True
    assert report["blockers"] == []
    assert report["warnings"] == []
    assert len(report["breakdown"]) == 7
    assert sum(item["earned"] for item in report["breakdown"]) == 100
    assert sum(item["possible"] for item in report["breakdown"]) == 100
    dimensions = [item["dimension"] for item in report["breakdown"]]
    assert dimensions == [
        "triggers",
        "prerequisites",
        "step_commands",
        "step_verification",
        "rollback_commands",
        "escalation_channels",
        "metadata",
    ]


def test_readiness_report_partial_runbook_scores_proportionally():
    runbook = _sample_runbook()
    runbook["triggers"] = runbook["triggers"][:1]
    runbook["prerequisites"] = []
    del runbook["steps"][0]["command"]
    del runbook["rollback"][0]["command"]
    del runbook["escalation"][0]["channel"]
    report = readiness_report(runbook)
    earned = {item["dimension"]: item["earned"] for item in report["breakdown"]}
    assert earned == {
        "triggers": 10,
        "prerequisites": 0,
        "step_commands": 10,
        "step_verification": 15,
        "rollback_commands": 0,
        "escalation_channels": 5,
        "metadata": 10,
    }
    assert report["score"] == 50
    assert report["grade"] == "F"
    assert report["ready"] is False
    assert report["blockers"] == []
    warning_codes = [item["code"] for item in report["warnings"]]
    assert warning_codes == ["RUNBOOK_NO_PREREQUISITES", "RUNBOOK_ESCALATION_NO_CHANNEL"]


def test_readiness_report_is_ready_at_threshold_80():
    runbook = _sample_runbook()
    runbook["prerequisites"] = []
    del runbook["escalation"][0]["channel"]
    report = readiness_report(runbook)
    assert report["score"] == 80
    assert report["grade"] == "B"
    assert report["ready"] is True
    assert report["warnings"]
    assert report["blockers"] == []


def test_readiness_report_invalid_runbook_returns_blockers():
    runbook = _sample_runbook()
    del runbook["title"]
    runbook["severity"] = "urgent"
    runbook["steps"] = []
    report = readiness_report(runbook)
    assert report["score"] == 0
    assert report["grade"] == "F"
    assert report["ready"] is False
    assert report["breakdown"] == []
    blocker_codes = [item["code"] for item in report["blockers"]]
    assert blocker_codes == [
        "RUNBOOK_MISSING_FIELD",
        "RUNBOOK_INVALID_SEVERITY",
        "RUNBOOK_EMPTY_LIST",
    ]
    assert report["warnings"] == []
    non_mapping = readiness_report(42)
    assert non_mapping["score"] == 0
    assert non_mapping["blockers"][0]["code"] == "RUNBOOK_INVALID_MODEL"


def test_diagnostics_convert_to_json_friendly_dicts():
    runbook = _sample_runbook()
    runbook["triggers"] = ["Primary down", "Primary down"]
    report = validate_runbook(runbook)
    diagnostic = report["diagnostics"][0]
    assert set(diagnostic) == {"code", "message", "field", "severity", "context"}
    assert diagnostic["code"] == "RUNBOOK_DUPLICATE_TRIGGER"
    assert diagnostic["context"] == {"text": "Primary down"}
    assert isinstance(diagnostic["context"], dict)
```

## Examples

### Checklist and Readiness

```python
def main():
    runbook = {
        "id": "cache-drain",
        "title": "Drain a Stuck Cache Node",
        "owner": "platform-oncall",
        "severity": "high",
        "triggers": ["Cache node reports not-ready for 5 minutes"],
        "prerequisites": ["Access to the cache admin console"],
        "steps": [
            {
                "title": "Check node health",
                "action": "Inspect the node status and replication lag.",
                "command": "cache-cli node status cache-3",
                "verify": "Node reports not-ready and lag is under five seconds.",
            },
            {
                "title": "Drain the node",
                "action": "Move traffic away from the unhealthy node.",
                "command": "cache-cli node drain cache-3",
                "verify": "All connections are served by the remaining nodes.",
                "destructive": True,
            },
        ],
        "rollback": [
            {
                "title": "Restore the node",
                "action": "Return the node to rotation after health checks pass.",
                "verify": "Node is ready and receives traffic again.",
            },
        ],
        "escalation": [
            {"when": "Drain command fails", "contact": "Cache on-call", "channel": "#inc-cache"},
        ],
    }
    report = validate_runbook(runbook)
    print("valid:", report["ok"], "errors:", report["error_count"], "warnings:", report["warning_count"])
    readiness = readiness_report(runbook)
    print("score:", readiness["score"], "grade:", readiness["grade"], "ready:", readiness["ready"])
    checklist = build_checklist(runbook)
    for item in checklist["items"]:
        print(f"[{item['phase']}] {item['text']}")
    print("---")
    print(render_runbook(runbook), end="")


main()
# valid: True errors: 0 warnings: 0
# score: 80 grade: B ready: True
# [prepare] Confirm prerequisite: Access to the cache admin console
# [execute] Step 1: Check node health - Inspect the node status and replication lag.
# [execute] Step 2: Drain the node - Move traffic away from the unhealthy node.
# [rollback] Rollback 1: Restore the node - Return the node to rotation after health checks pass.
# [escalate] Escalate when Drain command fails to Cache on-call via #inc-cache
# ---
# # Runbook: Drain a Stuck Cache Node
#
# - **Id:** `cache-drain`
# - **Owner:** `platform-oncall`
# - **Severity:** `high`
#
# ## Triggers
#
# - Cache node reports not-ready for 5 minutes
#
# ## Prerequisites
#
# - Access to the cache admin console
#
# ## Steps
#
# 1. **Check node health**
#    - Action: Inspect the node status and replication lag.
#    - Command:
#      ```bash
#      cache-cli node status cache-3
#      ```
#    - Verify: Node reports not-ready and lag is under five seconds.
# 2. **Drain the node**
#    - Action: Move traffic away from the unhealthy node.
#    - Command:
#      ```bash
#      cache-cli node drain cache-3
#      ```
#    - Verify: All connections are served by the remaining nodes.
#    - Destructive: yes, confirm the rollback path before running
#
# ## Rollback
#
# 1. **Restore the node**
#    - Action: Return the node to rotation after health checks pass.
#    - Verify: Node is ready and receives traffic again.
#
# ## Escalation
#
# - When Drain command fails: Cache on-call via #inc-cache
```

### Rejecting an Incomplete Runbook

```python
def main():
    broken = {"id": "cache-drain", "title": "Drain a Stuck Cache Node", "owner": "oncall"}
    report = validate_runbook(broken)
    for diagnostic in report["diagnostics"]:
        print(diagnostic["code"], diagnostic["field"])
    try:
        render_runbook(broken)
    except RunbookError as exc:
        print("blocked:", exc.code, "diagnostics:", len(exc.diagnostics))


main()
# RUNBOOK_INVALID_SEVERITY severity
# RUNBOOK_MISSING_FIELD triggers
# RUNBOOK_MISSING_FIELD steps
# RUNBOOK_MISSING_FIELD rollback
# RUNBOOK_MISSING_FIELD escalation
# RUNBOOK_NO_PREREQUISITES prerequisites
# blocked: RUNBOOK_INVALID_SEVERITY diagnostics: 5
```

## Conformance

- A conforming implementation validates every field in one pass and reports
  all diagnostics it finds, not only the first.
- A conforming implementation never mutates the runbook mapping or its nested
  lists and step mappings.
- A conforming implementation treats warnings as advisory: `validate_runbook`
  keeps `ok: true` and rendering and checklist generation still succeed.
- A conforming implementation treats structural errors as blocking for
  `build_checklist`, `render_runbook`, and `readiness_report` scoring, which
  returns score 0 with blockers.
- A conforming implementation renders byte-identical Markdown for equal input
  with a trailing newline and fenced commands labelled `bash`.
- A conforming implementation computes readiness with deterministic integer
  arithmetic and no ambient clock, filesystem, or network access.
- A conforming implementation preserves command line breaks and keeps prose
  fields collapsed to single spaces.

## Failure Modes

| Code | Trigger | Handling |
|------|---------|----------|
| `RUNBOOK_INVALID_MODEL` | Runbook is not a mapping | Reject; no partial scoring |
| `RUNBOOK_INVALID_ID` | Id is uppercase, has spaces, or is too short | Use a lowercase hyphenated slug |
| `RUNBOOK_MISSING_FIELD` | Required field absent or null | Add the field before rendering |
| `RUNBOOK_EMPTY_TEXT` | Required prose or command is blank | Supply real operator guidance |
| `RUNBOOK_TEXT_TOO_LONG` | Field exceeds its character limit | Move detail to linked documentation |
| `RUNBOOK_INVALID_SEVERITY` | Severity outside low, medium, high, critical | Pick one of the four levels |
| `RUNBOOK_EMPTY_LIST` | Triggers, steps, rollback, or escalation is empty | Add at least one record |
| `RUNBOOK_TOO_MANY_ITEMS` | List exceeds its configured maximum | Split the runbook into focused procedures |
| `RUNBOOK_INVALID_STEP` | Step or rollback entry is not a mapping | Use title, action, verify, optional command |
| `RUNBOOK_INVALID_ESCALATION` | Escalation entry is not a mapping | Use when, contact, optional channel |
| `RUNBOOK_DUPLICATE_STEP_TITLE` | Two steps share a case-folded title | Rename steps so checklists are unambiguous |
| `RUNBOOK_ESCALATION_NO_CHANNEL` | Escalation has no channel | Add a paging, phone, or chat channel |

## Quick Reference

| Task | Call | Returns |
|------|------|---------|
| Validate a runbook | `validate_runbook(runbook)` | Report with all error and warning diagnostics |
| Build a checklist | `build_checklist(runbook)` | Ordered items across four phases |
| Render Markdown | `render_runbook(runbook)` | Deterministic runbook page |
| Score readiness | `readiness_report(runbook)` | Score, grade, ready flag, breakdown, blockers |
| Inspect a failure | `exc.diagnostics` / `diagnostic.to_dict()` | Structured code, field, severity, context |

## Related Modules

- [Release Changelog Documentation](changelog.mam) — records the release that introduced or changed the procedure.
- [Architecture Decision Record Documentation](adr.mam) — explains why the system needs this operational step.
- [Documentation Index and Ownership Register](docs-index.mam) — tracks the runbook owner, path, and review freshness.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Documentation templates](../../../templates/documentation/)
- [Versioned API Reference](documentation.mam)
