---
# MAM Metadata
id: example-changelog
name: Release Changelog Documentation
version: 2.0.0
type: documentation

author: MAM Team

description: >
  Keep-a-Changelog documentation as a validated module: typed change entries,
  semantic-versioning impact classification, release grouping with duplicate,
  conflict, and version-bump diagnostics, and deterministic Markdown rendering.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - documentation
  - changelog
  - release

dependencies: []

capabilities:
  - record_change
  - classify_change
  - group_release
  - render_changelog

permissions:
  filesystem:
    - read
---

# Release Changelog Documentation

## Purpose

A changelog is the contract between a release and the people who upgrade to it.
When it is hand-edited it drifts: entries disappear during merge conflicts,
breaking changes hide under "Changed", and two releases end up claiming the
same version. This module treats the changelog as a typed document with four
jobs. It records and normalizes one change, classifies that change's semantic
versioning impact, groups a release with duplicate, conflict, and version-bump
checks, and renders the whole history as deterministic Keep-a-Changelog
Markdown.

The classification is the reason this is a module rather than a template. A
template cannot tell a reviewer that a `removed` entry published as a patch
release is an error.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| change | object | Yes | One entry with `kind`, `summary`, and optional `scope`, `issue`, `breaking` |
| version | string | Yes | Stable semantic version `MAJOR.MINOR.PATCH` of the release being grouped |
| changes | array | Yes | Change entries belonging to one release, in any order |
| date | string | No | Release date as `YYYY-MM-DD`; omitted headings carry no date |
| previous_version | string | No | Earlier release version used to audit the size of the bump |
| releases | array | Yes | Release records with `version`, `changes`, optional `date` and `previous_version` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| entry | object | Normalized change with derived `id`, `impact`, `compatible`, and `reason` |
| classification | object | `kind`, `impact`, `breaking`, `compatible` and the reason for the impact |
| release | object | Grouped release with `groups`, `counts`, `required_bump`, and diagnostics |
| markdown | string | Rendered changelog with releases newest-first and fixed section order |

## Capabilities

### record_change

Validate one change entry, normalize its text and identifiers, and attach a
stable content-derived id plus its semantic-versioning classification.

### classify_change

Classify the impact of a change as `patch`, `minor`, or `major` from its kind
and explicit `breaking` flag, and report whether it is backward compatible.

### group_release

Build one release record: validate the version and date, reject duplicate and
conflicting entries, group changes by kind, and audit the bump against an
optional previous version.

### render_changelog

Validate a sequence of releases, reject duplicate versions, sort releases
newest-first, and render the complete changelog as deterministic Markdown.

## Audience

- **Primary:** release managers who assemble the notes for a version and need
  a consistent structure before publishing.
- **Secondary:** reviewers who check that a breaking change is not shipped as a
  patch, and maintainers who diff rendered changelogs between builds.
- **Not the audience:** end users looking for migration instructions. The
  changelog says what changed and how large the change is; guides explain how
  to adopt it.

## Entry Model

Every entry has a `kind`, a one-line `summary`, and three optional fields.

| Kind | Default impact | Why |
|------|----------------|-----|
| `added` | minor | New capability is additive and backward compatible |
| `changed` | minor | Existing behaviour changed, or changes only within minor version rules |
| `deprecated` | minor | Surface still works and is on a retirement path |
| `removed` | major | Callers relying on the surface will break |
| `fixed` | patch | Defect corrected without changing the promised contract |
| `security` | patch | Vulnerability closed without an intentional contract change |

`breaking: true` overrides the default and makes any entry `major`. The
normalized entry id is the first twelve hex characters of the SHA-256 digest
of `kind|scope|summary` (with the summary case-folded). The id is a content
identity, not a database key: editing the summary mints a new id on purpose.

Scope is an optional lowercase component name such as `api` or `billing`.
Issue references are either `#123` or an uppercase tracker key such as
`PAY-42`. Summaries are collapsed to a single line so no entry can inject a
heading or list item into the rendered document.

## Compatibility and Versioning

- Release versions are stable `MAJOR.MINOR.PATCH` triples. Pre-release and
  build identifiers are rejected because a changelog entry names a published
  release, not a candidate.
- The required bump of a release is the strongest impact among its entries:
  `major` beats `minor` beats `patch`.
- When `previous_version` is supplied, the published version must be greater
  and its actual bump must be at least the required bump.
- A changelog is append-only. Editing an old release is a new release; this
  module never mutates the release records passed to it.
- Rendering is a pure function of the releases: same input, byte-identical
  output, no timestamps and no locale-sensitive formatting.

## Rules

- `kind` is one of `added`, `changed`, `deprecated`, `removed`, `fixed`,
  `security`, matched case-insensitively and stored in lowercase.
- A summary is required, at most 280 characters, and its whitespace is
  collapsed to single spaces; control characters are rejected.
- A scope is optional, at most 40 characters, and matches
  `^[a-z0-9][a-z0-9._-]*$` when present.
- An issue reference is optional and matches either `#<digits>` or
  `<KEY>-<digits>` with an uppercase key.
- `breaking` must be a boolean, never a truthy string or number.
- Two entries in one release with the same kind, scope, and case-folded summary
  are a duplicate, even when their issue references differ.
- Two entries in one release with the same scope and case-folded summary but
  different kinds are a conflict: one change cannot be both `added` and
  `removed`.
- A release must contain at least one change. Empty releases are rejected so
  the changelog never announces a version with nothing to say.
- Release dates, when supplied, must be real `YYYY-MM-DD` calendar dates.
- Rendered section order is fixed: Added, Changed, Deprecated, Removed, Fixed,
  Security. Entries inside a section sort by scope, summary, then id.
- All validation failures raise `ChangelogError` carrying one or more
  structured `Diagnostic` records with a stable code and field.

## Workflow

```mermaid
flowchart TD
    A[change mapping] --> B[record_change]
    B --> C{kind, text, scope, issue valid}
    C -->|no| D[ChangelogError with structured diagnostic]
    C -->|yes| E[classify_change]
    E --> F[impact and compatibility]
    B --> G[group_release]
    F --> G
    H[release entries] --> G
    G --> I{duplicates or conflicts}
    I -->|yes| D
    I -->|no| J{version advances by required bump}
    J -->|no| D
    J -->|yes| K[grouped release]
    K --> L[render_changelog]
    M[other releases] --> L
    L --> N{duplicate version}
    N -->|yes| D
    N -->|no| O[deterministic Markdown newest-first]
```

## Python

```python
from __future__ import annotations

import datetime as dt
import hashlib
import re
from dataclasses import dataclass, field as dataclass_field
from typing import Any, Mapping, Sequence

KINDS: tuple[str, ...] = (
    "added",
    "changed",
    "deprecated",
    "removed",
    "fixed",
    "security",
)
IMPACT_BY_KIND: dict[str, str] = {
    "added": "minor",
    "changed": "minor",
    "deprecated": "minor",
    "removed": "major",
    "fixed": "patch",
    "security": "patch",
}
IMPACT_ORDER: dict[str, int] = {"patch": 1, "minor": 2, "major": 3}
MAX_SUMMARY = 280
MAX_SCOPE = 40

_SEMVER_RE = re.compile(r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")
_SCOPE_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
_ISSUE_RE = re.compile(r"^(?:#[0-9]+|[A-Z][A-Z0-9]+-[0-9]+)$")
_DATE_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")

_CHANGELOG_HEADER = (
    "# Changelog\n\n"
    "All notable changes to this project are documented in this file.\n\n"
    "The format is based on Keep a Changelog and this project adheres to\n"
    "Semantic Versioning."
)


@dataclass(frozen=True)
class Diagnostic:
    """One structured validation finding with a stable machine-readable code."""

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


class ChangelogError(ValueError):
    """Structured changelog failure carrying every diagnostic in the batch."""

    def __init__(self, diagnostics: Diagnostic | Sequence[Diagnostic]) -> None:
        items = [diagnostics] if isinstance(diagnostics, Diagnostic) else list(diagnostics)
        if not items:
            raise ValueError("ChangelogError requires at least one diagnostic")
        self.diagnostics: tuple[Diagnostic, ...] = tuple(items)
        self.diagnostic = self.diagnostics[0]
        self.code = self.diagnostic.code
        super().__init__(f"{self.diagnostic.code}: {self.diagnostic.message}")


def _fail(code: str, message: str, field: str = "", **context: Any) -> ChangelogError:
    return ChangelogError(Diagnostic(code, message, field, "error", context))


def _clean_text(value: Any, field_name: str, max_length: int) -> str:
    if not isinstance(value, str):
        raise _fail("CHANGELOG_INVALID_TEXT", f"{field_name} must be a string", field_name)
    text = " ".join(value.split())
    if not text:
        raise _fail("CHANGELOG_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if any(ord(char) < 32 for char in text):
        raise _fail(
            "CHANGELOG_INVALID_CHARACTER",
            f"{field_name} contains a control character",
            field_name,
        )
    if len(text) > max_length:
        raise _fail(
            "CHANGELOG_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    return text


def _validate_kind(value: Any) -> str:
    if not isinstance(value, str) or value.strip().lower() not in KINDS:
        raise _fail(
            "CHANGELOG_INVALID_KIND",
            f"kind must be one of {', '.join(KINDS)}",
            "kind",
        )
    return value.strip().lower()


def _validate_scope(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise _fail("CHANGELOG_INVALID_SCOPE", "scope must be a string or null", "scope")
    scope = value.strip()
    if not scope:
        return None
    if len(scope) > MAX_SCOPE or _SCOPE_RE.match(scope) is None:
        raise _fail(
            "CHANGELOG_INVALID_SCOPE",
            f"scope must be lowercase component text of at most {MAX_SCOPE} characters",
            "scope",
        )
    return scope


def _validate_issue(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise _fail("CHANGELOG_INVALID_ISSUE", "issue must be a string or null", "issue")
    issue = value.strip()
    if not issue:
        return None
    if _ISSUE_RE.match(issue) is None:
        raise _fail(
            "CHANGELOG_INVALID_ISSUE",
            "issue must look like #123 or PROJ-123 with an uppercase key",
            "issue",
        )
    return issue


def _validate_breaking(value: Any) -> bool:
    if not isinstance(value, bool):
        raise _fail("CHANGELOG_INVALID_BREAKING", "breaking must be a boolean", "breaking")
    return value


def _classify(kind: str, breaking: bool) -> dict[str, Any]:
    if breaking:
        impact = "major"
        reason = f"explicit breaking flag overrides the default for {kind}"
    elif kind == "removed":
        impact = "major"
        reason = "removed functionality breaks existing callers"
    elif kind == "added":
        impact = "minor"
        reason = "purely additive surface is backward compatible"
    elif kind == "changed":
        impact = "minor"
        reason = "non-breaking behaviour change is backward compatible"
    elif kind == "deprecated":
        impact = "minor"
        reason = "surface remains available during the deprecation window"
    elif kind == "fixed":
        impact = "patch"
        reason = "defect correction without a contract change"
    else:
        impact = "patch"
        reason = "security fix without an intentional contract change"
    return {
        "kind": kind,
        "impact": impact,
        "breaking": breaking,
        "compatible": impact != "major",
        "reason": reason,
    }


def record_change(change: Mapping[str, Any]) -> dict[str, Any]:
    """Validate and normalize one Keep-a-Changelog entry.

    Raises ChangelogError with a structured diagnostic when the mapping is not
    an entry, a required field is missing, or any field is malformed.
    """
    if not isinstance(change, Mapping):
        raise _fail("CHANGELOG_INVALID_CHANGE", "change must be a mapping", "change")
    for required in ("kind", "summary"):
        if required not in change or change[required] is None:
            raise _fail(
                "CHANGELOG_MISSING_FIELD",
                f"change requires {required}",
                required,
            )
    kind = _validate_kind(change["kind"])
    summary = _clean_text(change["summary"], "summary", MAX_SUMMARY)
    scope = _validate_scope(change.get("scope"))
    issue = _validate_issue(change.get("issue"))
    breaking = _validate_breaking(change.get("breaking", False))
    classification = _classify(kind, breaking)
    identity = f"{kind}|{scope or ''}|{summary.casefold()}"
    digest = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:12]
    return {
        "id": f"chg-{digest}",
        "kind": kind,
        "summary": summary,
        "scope": scope,
        "issue": issue,
        "breaking": breaking,
        "impact": classification["impact"],
        "compatible": classification["compatible"],
        "reason": classification["reason"],
    }


def classify_change(change: Mapping[str, Any]) -> dict[str, Any]:
    """Classify the semantic-versioning impact of one change entry."""
    if not isinstance(change, Mapping):
        raise _fail("CHANGELOG_INVALID_CHANGE", "change must be a mapping", "change")
    if "kind" not in change or change["kind"] is None:
        raise _fail("CHANGELOG_MISSING_FIELD", "change requires kind", "kind")
    kind = _validate_kind(change["kind"])
    breaking = _validate_breaking(change.get("breaking", False))
    return _classify(kind, breaking)


def _parse_version(value: Any, field_name: str = "version") -> tuple[int, int, int]:
    if not isinstance(value, str) or _SEMVER_RE.match(value) is None:
        raise _fail(
            "CHANGELOG_INVALID_VERSION",
            f"{field_name} must be a stable MAJOR.MINOR.PATCH version",
            field_name,
        )
    match = _SEMVER_RE.match(value)
    assert match is not None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def _format_version(parts: tuple[int, int, int]) -> str:
    return f"{parts[0]}.{parts[1]}.{parts[2]}"


def _validate_date(value: Any, field_name: str = "date") -> str:
    if not isinstance(value, str) or _DATE_RE.match(value) is None:
        raise _fail(
            "CHANGELOG_INVALID_DATE",
            f"{field_name} must use YYYY-MM-DD",
            field_name,
        )
    try:
        parsed = dt.date.fromisoformat(value)
    except ValueError as exc:
        raise _fail(
            "CHANGELOG_INVALID_DATE",
            f"{field_name} is not a real calendar date",
            field_name,
        ) from exc
    return parsed.isoformat()


def _actual_bump(
    previous: tuple[int, int, int],
    current: tuple[int, int, int],
) -> str:
    if current <= previous:
        raise _fail(
            "CHANGELOG_VERSION_NOT_ADVANCING",
            "version must be greater than previous_version",
            "version",
            previous=_format_version(previous),
            current=_format_version(current),
        )
    if current[0] > previous[0]:
        return "major"
    if current[1] > previous[1]:
        return "minor"
    return "patch"


def _entry_sort_key(entry: Mapping[str, Any]) -> tuple[str, str, str]:
    return (entry["scope"] or "", entry["summary"].casefold(), entry["id"])


def group_release(
    version: str,
    changes: Sequence[Mapping[str, Any]],
    date: str | None = None,
    *,
    previous_version: str | None = None,
) -> dict[str, Any]:
    """Validate and group the changes of one release.

    Raises ChangelogError with every diagnostic discovered when entries are
    duplicated or conflicting, when the version or date is malformed, or when
    the version does not carry the bump required by its strongest change.
    """
    version_parts = _parse_version(version)
    release_date = None if date is None else _validate_date(date)
    if isinstance(changes, (str, bytes)) or not isinstance(changes, Sequence):
        raise _fail(
            "CHANGELOG_INVALID_CHANGES",
            "changes must be a sequence of change mappings",
            "changes",
        )
    if not changes:
        raise _fail(
            "CHANGELOG_EMPTY_RELEASE",
            "a release must contain at least one change",
            "changes",
        )
    records: list[dict[str, Any]] = []
    diagnostics: list[Diagnostic] = []
    seen_exact: dict[tuple[str, str, str], int] = {}
    seen_summary: dict[tuple[str, str], tuple[str, int]] = {}
    for index, raw in enumerate(changes):
        prefix = f"changes[{index}]"
        if not isinstance(raw, Mapping):
            raise _fail(
                "CHANGELOG_INVALID_CHANGE",
                f"{prefix} must be a mapping",
                prefix,
            )
        try:
            entry = record_change(raw)
        except ChangelogError as exc:
            diagnostics.extend(
                Diagnostic(
                    diagnostic.code,
                    diagnostic.message,
                    f"{prefix}.{diagnostic.field}" if diagnostic.field else prefix,
                    diagnostic.severity,
                    diagnostic.context,
                )
                for diagnostic in exc.diagnostics
            )
            continue
        exact_key = (entry["kind"], entry["scope"] or "", entry["summary"].casefold())
        summary_key = (entry["scope"] or "", entry["summary"].casefold())
        if exact_key in seen_exact:
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_DUPLICATE",
                    "duplicate entry: same kind, scope, and summary",
                    f"{prefix}.summary",
                    "error",
                    {
                        "first_index": seen_exact[exact_key],
                        "index": index,
                        "kind": entry["kind"],
                    },
                )
            )
            continue
        if summary_key in seen_summary:
            other_kind, other_index = seen_summary[summary_key]
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_CONFLICT",
                    "conflicting entry: same scope and summary with a different kind",
                    f"{prefix}.kind",
                    "error",
                    {
                        "first_index": other_index,
                        "first_kind": other_kind,
                        "index": index,
                        "kind": entry["kind"],
                    },
                )
            )
            continue
        seen_exact[exact_key] = index
        seen_summary[summary_key] = (entry["kind"], index)
        records.append(entry)
    if diagnostics:
        raise ChangelogError(diagnostics)

    required_bump = max(
        (entry["impact"] for entry in records),
        key=lambda impact: IMPACT_ORDER[impact],
    )
    actual_bump: str | None = None
    previous_formatted: str | None = None
    if previous_version is not None:
        previous_parts = _parse_version(previous_version, "previous_version")
        previous_formatted = _format_version(previous_parts)
        actual_bump = _actual_bump(previous_parts, version_parts)
        if IMPACT_ORDER[actual_bump] < IMPACT_ORDER[required_bump]:
            raise _fail(
                "CHANGELOG_VERSION_BUMP_INSUFFICIENT",
                f"release {version} is a {actual_bump} bump but its changes require {required_bump}",
                "version",
                required_bump=required_bump,
                actual_bump=actual_bump,
                previous_version=previous_formatted,
            )

    groups: dict[str, list[dict[str, Any]]] = {kind: [] for kind in KINDS}
    for entry in records:
        groups[entry["kind"]].append(entry)
    for kind in KINDS:
        groups[kind].sort(key=_entry_sort_key)
    counts = {kind: len(groups[kind]) for kind in KINDS}
    return {
        "version": _format_version(version_parts),
        "date": release_date,
        "previous_version": previous_formatted,
        "required_bump": required_bump,
        "actual_bump": actual_bump,
        "breaking_count": sum(1 for entry in records if entry["breaking"]),
        "change_count": len(records),
        "groups": groups,
        "counts": counts,
    }


def _render_entry(entry: Mapping[str, Any]) -> str:
    if entry["scope"]:
        line = f"- **{entry['scope']}**: {entry['summary']}"
    else:
        line = f"- {entry['summary']}"
    if entry["breaking"]:
        line += " **(BREAKING)**"
    if entry["issue"]:
        line += f" ({entry['issue']})"
    return line


def render_changelog(releases: Sequence[Mapping[str, Any]]) -> str:
    """Render release records newest-first as Keep-a-Changelog Markdown.

    Every release is validated through group_release. All diagnostics from all
    releases are collected, so one call reports duplicate versions and bad
    entries together instead of stopping at the first bad release.
    """
    if isinstance(releases, (str, bytes)) or not isinstance(releases, Sequence):
        raise _fail(
            "CHANGELOG_INVALID_RELEASES",
            "releases must be a non-empty sequence of release mappings",
            "releases",
        )
    if not releases:
        raise _fail(
            "CHANGELOG_INVALID_RELEASES",
            "releases must contain at least one release",
            "releases",
        )
    grouped: list[dict[str, Any]] = []
    diagnostics: list[Diagnostic] = []
    seen_versions: set[str] = set()
    for index, release in enumerate(releases):
        prefix = f"releases[{index}]"
        if not isinstance(release, Mapping):
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_INVALID_RELEASE",
                    f"{prefix} must be a mapping",
                    prefix,
                    "error",
                )
            )
            continue
        if "version" not in release:
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_MISSING_FIELD",
                    f"{prefix} requires version",
                    f"{prefix}.version",
                    "error",
                )
            )
            continue
        if "changes" not in release:
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_MISSING_FIELD",
                    f"{prefix} requires changes",
                    f"{prefix}.changes",
                    "error",
                )
            )
            continue
        try:
            grouped_release = group_release(
                release["version"],
                release["changes"],
                release.get("date"),
                previous_version=release.get("previous_version"),
            )
        except ChangelogError as exc:
            diagnostics.extend(
                Diagnostic(
                    diagnostic.code,
                    diagnostic.message,
                    f"{prefix}.{diagnostic.field}" if diagnostic.field else prefix,
                    diagnostic.severity,
                    diagnostic.context,
                )
                for diagnostic in exc.diagnostics
            )
            continue
        version_text = grouped_release["version"]
        if version_text in seen_versions:
            diagnostics.append(
                Diagnostic(
                    "CHANGELOG_DUPLICATE_VERSION",
                    f"release version {version_text} appears more than once",
                    f"{prefix}.version",
                    "error",
                    {"version": version_text},
                )
            )
            continue
        seen_versions.add(version_text)
        grouped.append(grouped_release)
    if diagnostics:
        raise ChangelogError(diagnostics)

    grouped.sort(key=lambda item: _parse_version(item["version"]), reverse=True)
    lines = _CHANGELOG_HEADER.splitlines()
    for release in grouped:
        heading = f"## [{release['version']}]"
        if release["date"] is not None:
            heading += f" - {release['date']}"
        lines.append("")
        lines.append(heading)
        for kind in KINDS:
            entries = release["groups"][kind]
            if not entries:
                continue
            lines.append("")
            lines.append(f"### {kind.capitalize()}")
            lines.append("")
            lines.extend(_render_entry(entry) for entry in entries)
    return "\n".join(lines) + "\n"
```

## Tests

### Input

```yaml
version: 1.2.0
previous_version: 1.1.0
date: 2025-03-04
changes:
  - kind: added
    summary: Add cursor pagination to the orders endpoint
    scope: api
    issue: ORD-118
```

### Expected

```yaml
required_bump: minor
actual_bump: minor
change_count: 1
breaking_count: 0
```

```python
def _expect_changelog_error(action, code):
    try:
        action()
    except ChangelogError as exc:
        assert exc.code == code, (exc.code, code)
        assert exc.diagnostics
        assert exc.diagnostic.code == exc.code
        return exc
    raise AssertionError(f"expected ChangelogError with code {code}")


def test_record_change_normalizes_and_derives_stable_id():
    raw = {
        "kind": "  Security ",
        "summary": "  Rotate\t signing\nkeys  ",
        "scope": "auth",
        "issue": "#42",
    }
    before = dict(raw)
    entry = record_change(raw)
    assert raw == before
    assert entry["kind"] == "security"
    assert entry["summary"] == "Rotate signing keys"
    assert entry["scope"] == "auth"
    assert entry["issue"] == "#42"
    assert entry["breaking"] is False
    assert entry["impact"] == "patch"
    assert entry["compatible"] is True
    assert entry["id"] == record_change(raw)["id"]
    assert len(entry["id"]) == 16 and entry["id"].startswith("chg-")
    changed = record_change({**raw, "summary": "Rotate signing keys now"})
    assert changed["id"] != entry["id"]


def test_record_change_rejects_malformed_fields():
    cases = [
        ("not a mapping", "CHANGELOG_INVALID_CHANGE"),
        ({"summary": "Missing kind"}, "CHANGELOG_MISSING_FIELD"),
        ({"kind": "added"}, "CHANGELOG_MISSING_FIELD"),
        ({"kind": "improved", "summary": "Unknown"}, "CHANGELOG_INVALID_KIND"),
        ({"kind": "added", "summary": "   "}, "CHANGELOG_EMPTY_TEXT"),
        ({"kind": "added", "summary": 7}, "CHANGELOG_INVALID_TEXT"),
        ({"kind": "added", "summary": "x" * 281}, "CHANGELOG_TEXT_TOO_LONG"),
        ({"kind": "added", "summary": "bad\x00text"}, "CHANGELOG_INVALID_CHARACTER"),
        ({"kind": "added", "summary": "ok", "scope": "API"}, "CHANGELOG_INVALID_SCOPE"),
        ({"kind": "added", "summary": "ok", "scope": "x" * 41}, "CHANGELOG_INVALID_SCOPE"),
        ({"kind": "added", "summary": "ok", "issue": "not an issue"}, "CHANGELOG_INVALID_ISSUE"),
        ({"kind": "added", "summary": "ok", "breaking": "yes"}, "CHANGELOG_INVALID_BREAKING"),
    ]
    for raw, expected in cases:
        _expect_changelog_error(lambda raw=raw: record_change(raw), expected)


def test_record_change_normalizes_optional_scope_and_issue():
    entry = record_change({"kind": "fixed", "summary": "Correct total", "scope": "  ", "issue": ""})
    assert entry["scope"] is None
    assert entry["issue"] is None
    entry = record_change({"kind": "removed", "summary": "Drop v1 tokens", "issue": "PAY-9"})
    assert entry["impact"] == "major"
    assert entry["compatible"] is False


def test_classify_change_covers_every_kind_and_breaking_override():
    expected = {
        "added": ("minor", False),
        "changed": ("minor", False),
        "deprecated": ("minor", False),
        "removed": ("major", True),
        "fixed": ("patch", False),
        "security": ("patch", False),
    }
    for kind, (impact, incompatible) in expected.items():
        result = classify_change({"kind": kind.upper()})
        assert result["kind"] == kind
        assert result["impact"] == impact
        assert result["breaking"] is False
        assert result["compatible"] is (not incompatible)
        assert result["reason"]
    for kind in expected:
        overridden = classify_change({"kind": kind, "breaking": True})
        assert overridden["impact"] == "major"
        assert overridden["compatible"] is False
        assert "breaking" in overridden["reason"]
    _expect_changelog_error(lambda: classify_change({"kind": "other"}), "CHANGELOG_INVALID_KIND")
    _expect_changelog_error(lambda: classify_change([]), "CHANGELOG_INVALID_CHANGE")


def test_group_release_groups_sorts_and_counts():
    changes = [
        {"kind": "fixed", "summary": "Correct rounding", "scope": "billing", "issue": "#8"},
        {"kind": "added", "summary": "Add invoices export", "scope": "api", "issue": "INV-3"},
        {"kind": "added", "summary": "Add audit trail", "scope": "api"},
        {"kind": "security", "summary": "Rotate session keys", "scope": "auth"},
    ]
    release = group_release("1.2.0", changes, "2025-03-04", previous_version="1.1.0")
    assert release["version"] == "1.2.0"
    assert release["date"] == "2025-03-04"
    assert release["previous_version"] == "1.1.0"
    assert release["required_bump"] == "minor"
    assert release["actual_bump"] == "minor"
    assert release["change_count"] == 4
    assert release["breaking_count"] == 0
    assert list(release["groups"]) == list(KINDS)
    assert [e["summary"] for e in release["groups"]["added"]] == [
        "Add audit trail",
        "Add invoices export",
    ]
    assert release["counts"] == {
        "added": 2,
        "changed": 0,
        "deprecated": 0,
        "removed": 0,
        "fixed": 1,
        "security": 1,
    }
    assert len(changes) == 4 and "id" not in changes[0]


def test_group_release_audits_version_bumps():
    major_changes = [{"kind": "removed", "summary": "Drop legacy tokens"}]
    release = group_release("2.0.0", major_changes, previous_version="1.9.0")
    assert release["required_bump"] == "major"
    assert release["actual_bump"] == "major"
    assert release["breaking_count"] == 0

    breaking_change = [{"kind": "changed", "summary": "Change token format", "breaking": True}]
    release = group_release("2.0.0", breaking_change, previous_version="1.9.0")
    assert release["required_bump"] == "major"
    assert release["breaking_count"] == 1

    exc = _expect_changelog_error(
        lambda: group_release("1.9.1", major_changes, previous_version="1.9.0"),
        "CHANGELOG_VERSION_BUMP_INSUFFICIENT",
    )
    assert exc.diagnostic.context["required_bump"] == "major"
    assert exc.diagnostic.context["actual_bump"] == "patch"

    _expect_changelog_error(
        lambda: group_release("1.2.0", [{"kind": "added", "summary": "Same version"}], previous_version="1.2.0"),
        "CHANGELOG_VERSION_NOT_ADVANCING",
    )
    _expect_changelog_error(
        lambda: group_release("1.0.0", [{"kind": "added", "summary": "Older"}], previous_version="1.1.0"),
        "CHANGELOG_VERSION_NOT_ADVANCING",
    )


def test_group_release_validates_versions_and_dates():
    for version in ("v1.0.0", "1.0", "01.2.3", "1.2.3-rc.1", "1.2.3+build", "1.2", 1):
        _expect_changelog_error(
            lambda version=version: group_release(version, [{"kind": "fixed", "summary": "x"}]),
            "CHANGELOG_INVALID_VERSION",
        )
    _expect_changelog_error(
        lambda: group_release("1.0.0", [{"kind": "fixed", "summary": "x"}], "2025-02-30"),
        "CHANGELOG_INVALID_DATE",
    )
    _expect_changelog_error(
        lambda: group_release("1.0.0", [{"kind": "fixed", "summary": "x"}], "04/03/2025"),
        "CHANGELOG_INVALID_DATE",
    )
    leap = group_release("1.0.0", [{"kind": "fixed", "summary": "Leap day"}], "2024-02-29")
    assert leap["date"] == "2024-02-29"
    undated = group_release("1.0.0", [{"kind": "fixed", "summary": "No date"}])
    assert undated["date"] is None


def test_group_release_rejects_duplicates_and_conflicts():
    duplicate = [
        {"kind": "fixed", "summary": "Correct rounding", "scope": "billing", "issue": "#1"},
        {"kind": "FIXED", "summary": "  correct   rounding ", "scope": "billing", "issue": "#2"},
    ]
    exc = _expect_changelog_error(
        lambda: group_release("1.0.1", duplicate),
        "CHANGELOG_DUPLICATE",
    )
    assert exc.diagnostic.field == "changes[1].summary"
    assert exc.diagnostic.context["first_index"] == 0
    assert exc.diagnostic.context["index"] == 1

    conflict = [
        {"kind": "added", "summary": "Add widget", "scope": "ui"},
        {"kind": "removed", "summary": "add widget", "scope": "ui"},
    ]
    exc = _expect_changelog_error(
        lambda: group_release("1.0.0", conflict),
        "CHANGELOG_CONFLICT",
    )
    assert exc.diagnostic.context["first_kind"] == "added"
    assert exc.diagnostic.context["kind"] == "removed"


def test_group_release_collects_bad_entry_diagnostics():
    changes = [
        {"kind": "added", "summary": "Fine entry"},
        {"kind": "nonsense", "summary": "Bad kind"},
        {"kind": "fixed", "summary": "   "},
    ]
    exc = _expect_changelog_error(
        lambda: group_release("1.0.0", changes),
        "CHANGELOG_INVALID_KIND",
    )
    assert len(exc.diagnostics) == 2
    assert [d.field for d in exc.diagnostics] == ["changes[1].kind", "changes[2].summary"]
    assert all(d.to_dict()["severity"] == "error" for d in exc.diagnostics)
    _expect_changelog_error(lambda: group_release("1.0.0", []), "CHANGELOG_EMPTY_RELEASE")
    _expect_changelog_error(lambda: group_release("1.0.0", "not a list"), "CHANGELOG_INVALID_CHANGES")


def test_render_changelog_is_deterministic_and_ordered():
    releases = [
        {
            "version": "1.1.0",
            "date": "2025-02-01",
            "changes": [
                {"kind": "added", "summary": "Add export", "scope": "api", "issue": "API-7"},
                {"kind": "fixed", "summary": "Correct rounding", "scope": "billing"},
            ],
        },
        {
            "version": "2.0.0",
            "date": "2025-04-10",
            "changes": [
                {"kind": "removed", "summary": "Drop v1 tokens", "scope": "auth", "breaking": True},
            ],
            "previous_version": "1.1.0",
        },
        {
            "version": "1.0.1",
            "changes": [{"kind": "security", "summary": "Rotate signing keys"}],
        },
    ]
    rendered = render_changelog(releases)
    assert rendered == render_changelog(releases)
    assert rendered.startswith("# Changelog\n\nAll notable changes")
    assert rendered.endswith("\n") and not rendered.endswith("\n\n")
    positions = [rendered.index(f"## [{v}]") for v in ("2.0.0", "1.1.0", "1.0.1")]
    assert positions == sorted(positions)
    assert "## [1.0.1]\n\n### Security\n\n- Rotate signing keys\n" in rendered
    assert "### Added\n\n- **api**: Add export (API-7)" in rendered
    assert "### Removed\n\n- **auth**: Drop v1 tokens **(BREAKING)**" in rendered
    assert rendered.index("### Added") < rendered.index("### Fixed")
    assert [r["version"] for r in releases] == ["1.1.0", "2.0.0", "1.0.1"]


def test_render_changelog_reports_duplicate_versions():
    releases = [
        {"version": "1.0.0", "changes": [{"kind": "added", "summary": "One"}]},
        {"version": "1.0.0", "changes": [{"kind": "fixed", "summary": "Two"}]},
    ]
    exc = _expect_changelog_error(
        lambda: render_changelog(releases),
        "CHANGELOG_DUPLICATE_VERSION",
    )
    assert exc.diagnostic.context["version"] == "1.0.0"
    assert exc.diagnostic.field == "releases[1].version"


def test_render_changelog_collects_errors_across_releases():
    releases = [
        {"version": "bad", "changes": [{"kind": "added", "summary": "One"}]},
        {"changes": [{"kind": "added", "summary": "No version"}]},
        "not a mapping",
    ]
    exc = _expect_changelog_error(
        lambda: render_changelog(releases),
        "CHANGELOG_INVALID_VERSION",
    )
    codes = [d.code for d in exc.diagnostics]
    assert codes == [
        "CHANGELOG_INVALID_VERSION",
        "CHANGELOG_MISSING_FIELD",
        "CHANGELOG_INVALID_RELEASE",
    ]
    _expect_changelog_error(lambda: render_changelog([]), "CHANGELOG_INVALID_RELEASES")
    _expect_changelog_error(lambda: render_changelog("nope"), "CHANGELOG_INVALID_RELEASES")


def test_render_changelog_uses_dated_and_undated_headings():
    releases = [
        {"version": "1.0.0", "date": "2025-01-01", "changes": [{"kind": "added", "summary": "Start"}]},
        {"version": "0.1.0", "changes": [{"kind": "added", "summary": "Prototype", "scope": "core"}]},
    ]
    rendered = render_changelog(releases)
    assert "## [1.0.0] - 2025-01-01\n" in rendered
    assert "## [0.1.0]\n" in rendered
    assert "- **core**: Prototype" in rendered
```

## Examples

### Rendering a Release

```python
def main():
    changes = [
        {"kind": "added", "summary": "Add cursor pagination", "scope": "api", "issue": "API-12"},
        {"kind": "changed", "summary": "Return ISO dates", "scope": "api", "breaking": True},
        {"kind": "fixed", "summary": "Correct invoice rounding", "scope": "billing"},
        {"kind": "security", "summary": "Rotate session keys", "scope": "auth"},
    ]
    for change in changes:
        classification = classify_change(change)
        print(classification["kind"], "->", classification["impact"], classification["compatible"])
    release = group_release("2.0.0", changes, "2025-05-14", previous_version="1.4.2")
    print("required bump:", release["required_bump"], "actual bump:", release["actual_bump"])
    print("breaking:", release["breaking_count"], "total:", release["change_count"])
    print("---")
    raw_release = {
        "version": "2.0.0",
        "date": "2025-05-14",
        "changes": changes,
        "previous_version": "1.4.2",
    }
    print(render_changelog([raw_release]), end="")


main()
# added -> minor True
# changed -> major False
# fixed -> patch True
# security -> patch True
# required bump: major actual bump: major
# breaking: 1 total: 4
# ---
# # Changelog
#
# All notable changes to this project are documented in this file.
#
# The format is based on Keep a Changelog and this project adheres to
# Semantic Versioning.
#
# ## [2.0.0] - 2025-05-14
#
# ### Added
#
# - **api**: Add cursor pagination (API-12)
#
# ### Changed
#
# - **api**: Return ISO dates **(BREAKING)**
#
# ### Fixed
#
# - **billing**: Correct invoice rounding
#
# ### Security
#
# - **auth**: Rotate session keys
```

### Rejecting an Unsafe Bump

```python
def main():
    try:
        group_release(
            "1.0.1",
            [{"kind": "removed", "summary": "Drop legacy tokens"}],
            previous_version="1.0.0",
        )
    except ChangelogError as exc:
        for diagnostic in exc.diagnostics:
            print(diagnostic.to_dict())


main()
# {'code': 'CHANGELOG_VERSION_BUMP_INSUFFICIENT', 'message': 'release 1.0.1 is a patch bump but its changes require major', 'field': 'version', 'severity': 'error', 'context': {'required_bump': 'major', 'actual_bump': 'patch', 'previous_version': '1.0.0'}}
```

## Conformance

- A conforming implementation validates every entry through the same rules
  whether it is recorded alone or as part of a release.
- A conforming implementation never mutates caller-owned mappings or lists.
- A conforming implementation renders byte-identical Markdown for equal input,
  with fixed section order and trailing newline.
- A conforming implementation reports all diagnostics collected for one call
  rather than stopping at the first invalid entry.
- A conforming implementation uses only the Python standard library, performs
  no filesystem or network access, and reads no ambient clock.
- A conforming implementation accepts both `#123` and `KEY-123` issue forms
  and rejects lowercase tracker keys.

## Failure Modes

| Code | Trigger | Handling |
|------|---------|----------|
| `CHANGELOG_INVALID_KIND` | Kind outside the six Keep-a-Changelog kinds | Reject entry; list allowed kinds |
| `CHANGELOG_TEXT_TOO_LONG` | Summary over 280 characters or scope over 40 | Shorten prose; move detail to linked docs |
| `CHANGELOG_DUPLICATE` | Same kind, scope, and case-folded summary twice | Remove one entry or change its kind |
| `CHANGELOG_CONFLICT` | Same scope and summary under two different kinds | Decide which kind describes the change |
| `CHANGELOG_VERSION_BUMP_INSUFFICIENT` | Release bump smaller than strongest change impact | Raise the version or mark the change non-breaking |
| `CHANGELOG_VERSION_NOT_ADVANCING` | Version not greater than previous version | Publish a new version number |
| `CHANGELOG_INVALID_DATE` | Malformed or impossible calendar date | Use the real release date as `YYYY-MM-DD` |
| `CHANGELOG_DUPLICATE_VERSION` | Same version in two releases | Merge the releases or rename one version |
| `CHANGELOG_EMPTY_RELEASE` | Release with no changes | Do not publish an empty release |

## Quick Reference

| Task | Call | Returns |
|------|------|---------|
| Validate one entry | `record_change(change)` | Normalized entry with id and impact |
| Check impact only | `classify_change(change)` | Impact, compatibility, and reason |
| Group a release | `group_release(version, changes, date, previous_version=...)` | Grouped release with counts |
| Render history | `render_changelog(releases)` | Deterministic Markdown string |
| Inspect a failure | `exc.diagnostics` / `diagnostic.to_dict()` | Structured code, field, context |

## Related Modules

- [Operational Runbook Documentation](runbook.mam) — release and incident procedures that reference the version being shipped.
- [Architecture Decision Record Documentation](adr.mam) — the decisions behind breaking changes recorded here.
- [Documentation Index and Ownership Register](docs-index.mam) — inventory and freshness tracking for this changelog page.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Documentation templates](../../../templates/documentation/)
- [Versioned API Reference](documentation.mam)
