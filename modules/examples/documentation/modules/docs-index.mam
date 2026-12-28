---
# MAM Metadata
id: example-docs-index
name: Documentation Index and Ownership Register
version: 2.0.0
type: documentation

author: MAM Team

description: >
  A validated documentation inventory and ownership register: indexed entries
  with owners, audiences, versions, review dates and links, orphan and broken
  link detection, ownership coverage, and staleness computed from an injected
  clock with deterministic reports.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - documentation
  - index
  - ownership

dependencies: []

capabilities:
  - index_documents
  - find_orphans
  - ownership_report
  - staleness_report

permissions:
  filesystem:
    - read
---

# Documentation Index and Ownership Register

## Purpose

Documentation rots in three quiet ways: a page nobody links to is never found,
a page nobody owns is never reviewed, and a page reviewed two years ago is
still served as if it were current. This module is the inventory that makes
those failures visible. It validates and indexes document entries, finds
orphans and broken links in the cross-reference graph, reports ownership
coverage with named gaps, and computes review staleness against an injected
clock so every report is reproducible.

The injected clock is the reason this is a module rather than a report script.
Staleness is a pure function of the inventory and a supplied date, so a test
can prove the boundary at exactly the review threshold without sleeping,
freezing time, or reading the wall clock.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| entries | array | Yes | Non-empty list of document mappings; each needs `id`, `title`, `path`, `audience`, `version`, `last_reviewed` |
| owner | string | No | Owning team or role; missing, null, or blank makes the document unowned |
| links | array | No | Document ids this page links to; defaults to empty |
| roots | array | No | Document ids exempt from orphan reporting, such as top-level entry points |
| today | string | Yes | Injected clock date as `YYYY-MM-DD` for `staleness_report` |
| max_age_days | number | No | Review age threshold in days, integer from 1 to 3650, default 180 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| index | object | `count`, normalized `documents` sorted by id, `ids`, and `paths` |
| orphan_report | object | `ok`, `orphans`, `roots`, `linked`, `broken_links`, `self_links`, `count` |
| ownership | object | `ok`, coverage percentage, owned and missing counts, sorted `by_owner`, `unowned` entries |
| staleness | object | `ok`, `today`, threshold, stale entries with ages and overdue days, fresh entries with days remaining |

## Capabilities

### index_documents

Validate every inventory entry, normalize text and links, reject duplicate ids
or paths, and return the canonical document index sorted by id.

### find_orphans

Build the cross-reference graph, return documents with no inbound link from any
other document, report broken link targets, and honor explicit root ids.

### ownership_report

Group documents by owner, list every unowned document with its path, and
compute integer ownership coverage as a rounded percentage.

### staleness_report

Compare each document's last review date with the injected clock, classify
documents as stale or fresh using the configured age threshold, and list ages,
overdue days, and days remaining.

## Audience

- **Primary:** documentation owners and engineering managers deciding which
  pages need an owner or a review next.
- **Secondary:** contributors who add a page and need to wire it into the
  cross-reference graph and assign an owner.
- **Not the audience:** readers searching for the content of a specific page.
  The register stores metadata and links; each entry's `path` points to the
  page itself.

## Inventory Model

Every entry is a mapping with the following fields.

| Field | Type | Required | Rule |
|-------|------|----------|------|
| `id` | string | Yes | Lowercase id matching `^[a-z0-9][a-z0-9._-]{0,63}$`, unique in the register |
| `title` | string | Yes | Non-empty, at most 140 characters after whitespace collapse |
| `path` | string | Yes | Relative POSIX path ending in `.md`, at most 240 characters, no `.` or `..` segments, unique case-insensitively |
| `owner` | string | No | Owning team or role, at most 80 characters; blank or null is stored as null and reported as unowned |
| `audience` | string | Yes | Intended reader group, non-empty, at most 60 characters |
| `version` | string | Yes | Stable `MAJOR.MINOR.PATCH` version of the page |
| `last_reviewed` | string | Yes | Real calendar date `YYYY-MM-DD` when a human last confirmed the page is accurate |
| `links` | array | No | Up to fifty target document ids; duplicates rejected; stored sorted |

Paths reject leading slashes, backslashes, drive letters, spaces, empty
segments, `.` and `..` segments, and anything not ending in `.md`. Path
uniqueness is case-insensitive because the register must behave the same on
case-insensitive and case-sensitive filesystems.

## Link Graph and Orphans

Links are stored as target document ids, not file paths, so moving a file only
changes its own `path` field. The graph is directed from the linking page to
the target page.

- A document is **orphaned** when no other document links to it and its id is
  not listed in `roots`. Self-links do not count as inbound links.
- A link to an id absent from the register is a **broken link** reported as
  `{"from": source, "target": target}` in sorted order. Broken links make the
  report `ok: false` because the target page is unreachable by link.
- A self-link is recorded once in `self_links` and ignored for orphan
  detection; an otherwise unreferenced page that only links to itself remains
  orphaned.
- Root ids are resolved against the index. An unknown or malformed root id
  raises `DocsIndexError` with `DOC_ROOT_UNKNOWN` or `DOC_INVALID_ROOT`; roots
  do not need to be unique and are returned sorted and deduplicated.
- Orphan reports are `ok` only when both `orphans` and `broken_links` are
  empty.

## Freshness Clock and Ownership

`staleness_report` never reads the wall clock. The caller supplies `today` as a
`YYYY-MM-DD` date, and the module computes `age_days` as the calendar-day
difference from `last_reviewed`.

- A document is stale when `age_days > max_age_days`. At exactly the threshold
  it is still fresh with zero days remaining; one day later it is stale with one
  overdue day. This strict comparison is fixed and tested at the boundary.
- A `last_reviewed` date after `today` is invalid: the report raises
  `DocsIndexError` with `DOC_REVIEW_IN_FUTURE` for every offending document
  instead of producing negative ages.
- Stale entries sort worst first by age descending, then id ascending. Fresh
  entries sort by id ascending and carry `days_remaining`.
- Ownership is independent of staleness. Missing owners are reported by
  `ownership_report` rather than rejected by the index so the gap is visible in
  the register instead of blocking the whole inventory.
- Coverage is an integer percentage rounded half-up with
  `(owned * 100 + total // 2) // total`. Owners and assignments are sorted so
  reports diff cleanly.
- `index_documents`, `find_orphans`, `ownership_report`, and `staleness_report`
  all rebuild the normalized index, so every report validates the same rules.

## Rules

- `entries` must be a non-empty sequence of mappings; strings, mappings, and
  empty lists are rejected with structured diagnostics.
- Ids match `^[a-z0-9][a-z0-9._-]{0,63}$` and are unique across the register.
- Paths must be normalized relative POSIX Markdown paths; duplicates by
  case-folded path are rejected.
- Titles, audiences, and owners have whitespace collapsed to single spaces;
  control characters are rejected in every text field.
- Versions require stable `MAJOR.MINOR.PATCH`; pre-release suffixes and a
  leading `v` are rejected.
- `last_reviewed` and `today` must be real calendar dates; the module performs
  no implicit date parsing.
- Structural validation collects every diagnostic across all entries before
  raising `DocsIndexError`. Reports never mutate caller-owned lists or
  mappings.
- `find_orphans` raises on malformed entries or invalid roots before building
  the graph.
- `staleness_report` validates the clock and threshold before validating
  entries, and raises on future review dates.
- All reports are deterministic and JSON-friendly: no sets, no datetime
  objects, no unstable ordering, and no filesystem or network access.

## Workflow

```mermaid
flowchart TD
    A[entries] --> B[index_documents]
    B --> C{duplicate id or path}
    C -->|yes| D[DocsIndexError with diagnostics]
    C -->|no| E[normalized document index]
    E --> F[find_orphans]
    E --> G[ownership_report]
    E --> H[staleness_report]
    I[roots] --> F
    J[today and max_age_days] --> H
    F --> K[orphans, broken links, self links]
    G --> L[owners, unowned, coverage]
    H --> M{review date after today}
    M -->|yes| D
    M -->|no| N[stale worst first, fresh with days remaining]
    B --> O[count, ids, paths, documents]
```

## Python

```python
from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass, field as dataclass_field
from typing import Any, Callable, Mapping, Sequence

MAX_TITLE = 140
MAX_OWNER = 80
MAX_AUDIENCE = 60
MAX_PATH = 240
MAX_LINKS = 50
MIN_THRESHOLD = 1
MAX_THRESHOLD = 3650
DEFAULT_MAX_AGE_DAYS = 180

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
_PATH_RE = re.compile(r"^[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*\.md$")
_VERSION_RE = re.compile(r"^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$")
_DATE_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")


@dataclass(frozen=True)
class Diagnostic:
    """One structured validation finding for the documentation register."""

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


class DocsIndexError(ValueError):
    """Structured register failure carrying one or more diagnostics."""

    def __init__(self, diagnostics: Diagnostic | Sequence[Diagnostic]) -> None:
        items = [diagnostics] if isinstance(diagnostics, Diagnostic) else list(diagnostics)
        if not items:
            raise ValueError("DocsIndexError requires at least one diagnostic")
        self.diagnostics: tuple[Diagnostic, ...] = tuple(items)
        self.diagnostic = self.diagnostics[0]
        self.code = self.diagnostic.code
        super().__init__(f"{self.diagnostic.code}: {self.diagnostic.message}")


@dataclass(frozen=True)
class DocumentEntry:
    """Normalized inventory entry used by every report."""

    id: str
    title: str
    path: str
    owner: str | None
    audience: str
    version: str
    last_reviewed: str
    links: tuple[str, ...]

    def to_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly dictionary representation."""
        return {
            "id": self.id,
            "title": self.title,
            "path": self.path,
            "owner": self.owner,
            "audience": self.audience,
            "version": self.version,
            "last_reviewed": self.last_reviewed,
            "links": list(self.links),
        }


def _fail(code: str, message: str, field: str = "", **context: Any) -> DocsIndexError:
    return DocsIndexError(Diagnostic(code, message, field, "error", context))


def _clean_text(value: Any, field_name: str, max_length: int) -> str:
    if value is None:
        raise _fail("DOC_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail("DOC_INVALID_TYPE", f"{field_name} must be a string", field_name)
    text = " ".join(value.split())
    if not text:
        raise _fail("DOC_EMPTY_TEXT", f"{field_name} must not be empty", field_name)
    if len(text) > max_length:
        raise _fail(
            "DOC_TEXT_TOO_LONG",
            f"{field_name} must be at most {max_length} characters",
            field_name,
            max_length=max_length,
        )
    if any(ord(char) < 32 for char in text):
        raise _fail(
            "DOC_INVALID_CHARACTER",
            f"{field_name} contains a control character",
            field_name,
        )
    return text


def _doc_id(value: Any, field_name: str) -> str:
    if value is None:
        raise _fail("DOC_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str):
        raise _fail(
            "DOC_INVALID_ID",
            f"{field_name} must be a lowercase document id",
            field_name,
        )
    identifier = value.strip()
    if _ID_RE.match(identifier) is None:
        raise _fail(
            "DOC_INVALID_ID",
            f"{field_name} must start with a letter or digit and use lowercase letters, digits, dots, underscores, or hyphens",
            field_name,
        )
    return identifier


def _relative_path(value: Any) -> str:
    if value is None:
        raise _fail("DOC_MISSING_FIELD", "path is required", "path")
    if not isinstance(value, str):
        raise _fail("DOC_INVALID_TYPE", "path must be a string", "path")
    path = value.strip()
    if len(path) > MAX_PATH:
        raise _fail(
            "DOC_PATH_TOO_LONG",
            f"path must be at most {MAX_PATH} characters",
            "path",
            max_length=MAX_PATH,
        )
    if not path or _PATH_RE.match(path) is None:
        raise _fail(
            "DOC_INVALID_PATH",
            "path must be a relative POSIX path ending in .md without spaces",
            "path",
        )
    segments = path.split("/")
    if any(segment in (".", "..") for segment in segments):
        raise _fail("DOC_INVALID_PATH", "path must not contain dot segments", "path")
    return path


def _semver_value(value: Any, field_name: str = "version") -> str:
    if value is None:
        raise _fail("DOC_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or _VERSION_RE.match(value) is None:
        raise _fail(
            "DOC_INVALID_VERSION",
            f"{field_name} must be a stable MAJOR.MINOR.PATCH version",
            field_name,
        )
    return value


def _calendar_date(value: Any, field_name: str) -> str:
    if value is None:
        raise _fail("DOC_MISSING_FIELD", f"{field_name} is required", field_name)
    if not isinstance(value, str) or _DATE_RE.match(value) is None:
        raise _fail("DOC_INVALID_DATE", f"{field_name} must use YYYY-MM-DD", field_name)
    try:
        parsed = dt.date.fromisoformat(value)
    except ValueError as exc:
        raise _fail(
            "DOC_INVALID_DATE",
            f"{field_name} is not a real calendar date",
            field_name,
        ) from exc
    return parsed.isoformat()


def _owner_value(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise _fail("DOC_INVALID_OWNER", "owner must be a string or null", "owner")
    text = " ".join(value.split())
    if not text:
        return None
    if len(text) > MAX_OWNER:
        raise _fail(
            "DOC_TEXT_TOO_LONG",
            f"owner must be at most {MAX_OWNER} characters",
            "owner",
            max_length=MAX_OWNER,
        )
    if any(ord(char) < 32 for char in text):
        raise _fail("DOC_INVALID_CHARACTER", "owner contains a control character", "owner")
    return text


def _links_value(raw: Any) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence):
        raise _fail("DOC_INVALID_TYPE", "links must be a list of document ids", "links")
    items = list(raw)
    if len(items) > MAX_LINKS:
        raise _fail(
            "DOC_TOO_MANY_LINKS",
            f"links must contain at most {MAX_LINKS} targets",
            "links",
            max_links=MAX_LINKS,
        )
    result: list[str] = []
    for index, raw_target in enumerate(items):
        target = _doc_id(raw_target, f"links[{index}]")
        if target in result:
            raise _fail(
                "DOC_DUPLICATE_LINK",
                f"links lists {target} more than once",
                f"links[{index}]",
                target=target,
            )
        result.append(target)
    result.sort()
    return result


def _analyze_entry(raw: Any, prefix: str) -> tuple[dict[str, Any], list[Diagnostic]]:
    fields: dict[str, Any] = {
        "id": None,
        "title": None,
        "path": None,
        "owner": None,
        "audience": None,
        "version": None,
        "last_reviewed": None,
        "links": [],
    }
    diagnostics: list[Diagnostic] = []
    if not isinstance(raw, Mapping):
        diagnostics.append(
            Diagnostic("DOC_INVALID_ENTRY", f"{prefix} must be a mapping", prefix, "error")
        )
        return fields, diagnostics

    def capture(action: Callable[[], Any]) -> Any:
        try:
            return action()
        except DocsIndexError as exc:
            for item in exc.diagnostics:
                diagnostics.append(
                    Diagnostic(
                        item.code,
                        item.message,
                        f"{prefix}.{item.field}" if item.field else prefix,
                        item.severity,
                        item.context,
                    )
                )
            return None

    fields["id"] = capture(lambda: _doc_id(raw.get("id"), "id"))
    fields["title"] = capture(lambda: _clean_text(raw.get("title"), "title", MAX_TITLE))
    fields["path"] = capture(lambda: _relative_path(raw.get("path")))
    fields["owner"] = capture(lambda: _owner_value(raw.get("owner")))
    fields["audience"] = capture(lambda: _clean_text(raw.get("audience"), "audience", MAX_AUDIENCE))
    fields["version"] = capture(lambda: _semver_value(raw.get("version"), "version"))
    fields["last_reviewed"] = capture(lambda: _calendar_date(raw.get("last_reviewed"), "last_reviewed"))
    links = capture(lambda: _links_value(raw.get("links")))
    if links is not None:
        fields["links"] = links
    return fields, diagnostics


def _normalize_register(entries: Any) -> list[DocumentEntry]:
    if isinstance(entries, (str, bytes)) or not isinstance(entries, Sequence):
        raise _fail(
            "DOC_INVALID_ENTRIES",
            "entries must be a sequence of document mappings",
            "entries",
        )
    raw_entries = list(entries)
    if not raw_entries:
        raise _fail("DOC_EMPTY_INDEX", "entries must contain at least one document", "entries")
    docs: list[DocumentEntry] = []
    errors: list[Diagnostic] = []
    seen_ids: dict[str, int] = {}
    seen_paths: dict[str, int] = {}
    for index, raw in enumerate(raw_entries):
        prefix = f"entries[{index}]"
        fields, diagnostics = _analyze_entry(raw, prefix)
        if diagnostics:
            errors.extend(diagnostics)
            continue
        identifier = fields["id"]
        path = fields["path"]
        if identifier in seen_ids:
            errors.append(
                Diagnostic(
                    "DOC_DUPLICATE_ID",
                    f"duplicate document id {identifier}",
                    f"{prefix}.id",
                    "error",
                    {"id": identifier, "first_index": seen_ids[identifier], "index": index},
                )
            )
            continue
        path_key = path.casefold()
        if path_key in seen_paths:
            errors.append(
                Diagnostic(
                    "DOC_DUPLICATE_PATH",
                    f"duplicate document path {path}",
                    f"{prefix}.path",
                    "error",
                    {"path": path, "first_index": seen_paths[path_key], "index": index},
                )
            )
            continue
        seen_ids[identifier] = index
        seen_paths[path_key] = index
        docs.append(
            DocumentEntry(
                id=identifier,
                title=fields["title"],
                path=path,
                owner=fields["owner"],
                audience=fields["audience"],
                version=fields["version"],
                last_reviewed=fields["last_reviewed"],
                links=tuple(fields["links"]),
            )
        )
    if errors:
        raise DocsIndexError(errors)
    docs.sort(key=lambda doc: doc.id)
    return docs


def index_documents(entries: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Validate entries and return the canonical document index."""
    docs = _normalize_register(entries)
    return {
        "count": len(docs),
        "documents": [doc.to_dict() for doc in docs],
        "ids": [doc.id for doc in docs],
        "paths": sorted(doc.path for doc in docs),
    }


def find_orphans(
    entries: Sequence[Mapping[str, Any]],
    roots: Sequence[str] = (),
) -> dict[str, Any]:
    """Report orphaned documents, broken links, and self links."""
    docs = _normalize_register(entries)
    by_id = {doc.id: doc for doc in docs}
    if isinstance(roots, (str, bytes)) or not isinstance(roots, Sequence):
        raise _fail("DOC_INVALID_ROOTS", "roots must be a sequence of document ids", "roots")
    root_ids: list[str] = []
    root_errors: list[Diagnostic] = []
    for index, raw_root in enumerate(list(roots)):
        if not isinstance(raw_root, str) or _ID_RE.match(raw_root.strip()) is None:
            root_errors.append(
                Diagnostic(
                    "DOC_INVALID_ROOT",
                    f"roots[{index}] must be a document id",
                    f"roots[{index}]",
                    "error",
                )
            )
            continue
        root = raw_root.strip()
        if root not in by_id:
            root_errors.append(
                Diagnostic(
                    "DOC_ROOT_UNKNOWN",
                    f"root {root} is not in the document index",
                    f"roots[{index}]",
                    "error",
                    {"root": root},
                )
            )
            continue
        if root not in root_ids:
            root_ids.append(root)
    if root_errors:
        raise DocsIndexError(root_errors)

    inbound: dict[str, set[str]] = {doc.id: set() for doc in docs}
    broken_links: list[dict[str, str]] = []
    self_links: list[str] = []
    for doc in docs:
        for target in doc.links:
            if target == doc.id:
                self_links.append(doc.id)
            elif target in by_id:
                inbound[target].add(doc.id)
            else:
                broken_links.append({"from": doc.id, "target": target})
    root_set = set(root_ids)
    orphans = sorted(
        doc.id for doc in docs if doc.id not in root_set and not inbound[doc.id]
    )
    linked = sorted(doc.id for doc in docs if inbound[doc.id])
    broken_links.sort(key=lambda link: (link["from"], link["target"]))
    return {
        "ok": not orphans and not broken_links,
        "count": len(docs),
        "orphans": orphans,
        "roots": sorted(root_ids),
        "linked": linked,
        "broken_links": broken_links,
        "self_links": sorted(set(self_links)),
    }


def ownership_report(entries: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Report ownership coverage, grouped assignments, and unowned documents."""
    docs = _normalize_register(entries)
    unowned = [
        {"id": doc.id, "title": doc.title, "path": doc.path}
        for doc in docs
        if doc.owner is None
    ]
    owners: dict[str, list[str]] = {}
    for doc in docs:
        if doc.owner is not None:
            owners.setdefault(doc.owner, []).append(doc.id)
    by_owner = {owner: sorted(ids) for owner, ids in sorted(owners.items())}
    total = len(docs)
    owned = total - len(unowned)
    coverage_percent = (owned * 100 + total // 2) // total
    return {
        "ok": not unowned,
        "count": total,
        "owned_count": owned,
        "missing_owner_count": len(unowned),
        "coverage_percent": coverage_percent,
        "owners": sorted(owners),
        "by_owner": by_owner,
        "unowned": unowned,
    }


def _clock_date(value: Any) -> dt.date:
    if not isinstance(value, str) or _DATE_RE.match(value) is None:
        raise _fail("DOC_INVALID_CLOCK", "today must use YYYY-MM-DD", "today")
    try:
        return dt.date.fromisoformat(value)
    except ValueError as exc:
        raise _fail(
            "DOC_INVALID_CLOCK",
            "today is not a real calendar date",
            "today",
        ) from exc


def _threshold(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise _fail(
            "DOC_INVALID_THRESHOLD",
            "max_age_days must be an integer",
            "max_age_days",
        )
    if value < MIN_THRESHOLD or value > MAX_THRESHOLD:
        raise _fail(
            "DOC_INVALID_THRESHOLD",
            f"max_age_days must be between {MIN_THRESHOLD} and {MAX_THRESHOLD}",
            "max_age_days",
            minimum=MIN_THRESHOLD,
            maximum=MAX_THRESHOLD,
        )
    return value


def staleness_report(
    entries: Sequence[Mapping[str, Any]],
    *,
    today: str,
    max_age_days: int = DEFAULT_MAX_AGE_DAYS,
) -> dict[str, Any]:
    """Classify documents as stale or fresh against an injected clock date."""
    today_date = _clock_date(today)
    threshold = _threshold(max_age_days)
    docs = _normalize_register(entries)
    future_errors: list[Diagnostic] = []
    records: list[tuple[DocumentEntry, int]] = []
    for doc in docs:
        reviewed = dt.date.fromisoformat(doc.last_reviewed)
        age_days = (today_date - reviewed).days
        if age_days < 0:
            future_errors.append(
                Diagnostic(
                    "DOC_REVIEW_IN_FUTURE",
                    f"{doc.id} was last reviewed after {today_date.isoformat()}",
                    f"{doc.id}.last_reviewed",
                    "error",
                    {
                        "id": doc.id,
                        "last_reviewed": doc.last_reviewed,
                        "today": today_date.isoformat(),
                    },
                )
            )
        else:
            records.append((doc, age_days))
    if future_errors:
        raise DocsIndexError(future_errors)
    stale: list[dict[str, Any]] = []
    fresh: list[dict[str, Any]] = []
    for doc, age_days in records:
        if age_days > threshold:
            stale.append(
                {
                    "id": doc.id,
                    "title": doc.title,
                    "path": doc.path,
                    "owner": doc.owner,
                    "audience": doc.audience,
                    "last_reviewed": doc.last_reviewed,
                    "age_days": age_days,
                    "overdue_days": age_days - threshold,
                }
            )
        else:
            fresh.append(
                {
                    "id": doc.id,
                    "last_reviewed": doc.last_reviewed,
                    "age_days": age_days,
                    "days_remaining": threshold - age_days,
                }
            )
    stale.sort(key=lambda item: (-item["age_days"], item["id"]))
    fresh.sort(key=lambda item: item["id"])
    return {
        "ok": not stale,
        "today": today_date.isoformat(),
        "max_age_days": threshold,
        "count": len(docs),
        "stale_count": len(stale),
        "fresh_count": len(fresh),
        "stale": stale,
        "fresh": fresh,
    }
```

## Tests

### Input

```yaml
documents: 5
links: 7
roots: []
today: 2025-12-01
max_age_days: 180
```

### Expected

```yaml
unowned: 1
orphans: 2
broken_links: 1
stale: 2
```

```python
def _sample_docs():
    return [
        {
            "id": "docs-home",
            "title": "Documentation Home",
            "path": "docs/README.md",
            "owner": "developer-experience",
            "audience": "all-contributors",
            "version": "2.0.0",
            "last_reviewed": "2025-11-01",
            "links": ["runbook-db", "adr-log"],
        },
        {
            "id": "runbook-db",
            "title": "Database Failover Runbook",
            "path": "docs/runbooks/db-failover.md",
            "owner": "payments-platform",
            "audience": "on-call-engineers",
            "version": "1.4.0",
            "last_reviewed": "2025-06-15",
            "links": ["adr-log"],
        },
        {
            "id": "adr-log",
            "title": "Architecture Decision Log",
            "path": "docs/adr/README.md",
            "owner": None,
            "audience": "architects",
            "version": "1.0.0",
            "last_reviewed": "2024-12-01",
            "links": ["docs-home"],
        },
        {
            "id": "api-ref",
            "title": "Payments API Reference",
            "path": "docs/api/payments.md",
            "owner": "payments-platform",
            "audience": "integrators",
            "version": "3.1.0",
            "last_reviewed": "2025-11-20",
            "links": ["docs-home", "missing-guide"],
        },
        {
            "id": "old-notes",
            "title": "Legacy Migration Notes",
            "path": "docs/legacy/notes.md",
            "owner": "platform-team",
            "audience": "maintainers",
            "version": "0.9.0",
            "last_reviewed": "2024-01-10",
            "links": [],
        },
    ]


def _expect_doc_error(action, code=None, field=None):
    try:
        action()
    except DocsIndexError as exc:
        if code is not None:
            assert exc.code == code, (exc.code, code)
        if field is not None:
            assert exc.diagnostic.field == field, (exc.diagnostic.field, field)
        assert exc.diagnostics
        assert exc.diagnostic is exc.diagnostics[0]
        return exc
    raise AssertionError("expected DocsIndexError")


def test_index_documents_normalizes_and_sorts():
    records = _sample_docs()
    index = index_documents(records)
    assert index["count"] == 5
    assert index["ids"] == ["adr-log", "api-ref", "docs-home", "old-notes", "runbook-db"]
    assert [doc["id"] for doc in index["documents"]] == index["ids"]
    assert index["paths"] == sorted(doc["path"] for doc in records)
    first = index["documents"][0]
    assert first == {
        "id": "adr-log",
        "title": "Architecture Decision Log",
        "path": "docs/adr/README.md",
        "owner": None,
        "audience": "architects",
        "version": "1.0.0",
        "last_reviewed": "2024-12-01",
        "links": ["docs-home"],
    }
    assert _sample_docs() == records

    unsorted = {
        "id": "zeta",
        "title": "  Zeta\t Guide ",
        "path": "docs/zeta.md",
        "owner": "  Platform\tTeam ",
        "audience": " Maintainers ",
        "version": "1.2.3",
        "last_reviewed": "2025-01-05",
        "links": ["beta", "alpha"],
    }
    single = index_documents([unsorted])["documents"][0]
    assert single["title"] == "Zeta Guide"
    assert single["owner"] == "Platform Team"
    assert single["audience"] == "Maintainers"
    assert single["links"] == ["alpha", "beta"]
    assert unsorted["links"] == ["beta", "alpha"]
    assert unsorted["title"] == "  Zeta\t Guide "


def test_index_documents_rejects_malformed_entries():
    base = {
        "id": "guide",
        "title": "Guide",
        "path": "docs/guide.md",
        "owner": "docs-team",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
        "links": [],
    }
    cases = []
    for bad in (None, "docs", {"id": "guide"}):
        cases.append((lambda bad=bad: index_documents(bad), "DOC_INVALID_ENTRIES", "entries"))
    cases.append((lambda: index_documents([]), "DOC_EMPTY_INDEX", "entries"))
    cases.append((lambda: index_documents(["not a mapping"]), "DOC_INVALID_ENTRY", "entries[0]"))
    cases.append(
        (
            lambda: index_documents([{"id": "guide"}]),
            "DOC_MISSING_FIELD",
            "entries[0].title",
        )
    )
    overrides = [
        ({"id": "Guide Page"}, "DOC_INVALID_ID", "entries[0].id"),
        ({"id": "x" * 65}, "DOC_INVALID_ID", "entries[0].id"),
        ({"title": "   "}, "DOC_EMPTY_TEXT", "entries[0].title"),
        ({"title": "x" * 141}, "DOC_TEXT_TOO_LONG", "entries[0].title"),
        ({"path": "/docs/guide.md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs\\guide.md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs/../guide.md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs/guide.txt"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs//guide.md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs/guide page.md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": ".md"}, "DOC_INVALID_PATH", "entries[0].path"),
        ({"path": "docs/" + "a" * 236 + ".md"}, "DOC_PATH_TOO_LONG", "entries[0].path"),
        ({"owner": 42}, "DOC_INVALID_OWNER", "entries[0].owner"),
        ({"audience": ""}, "DOC_EMPTY_TEXT", "entries[0].audience"),
        ({"version": "v1.0.0"}, "DOC_INVALID_VERSION", "entries[0].version"),
        ({"version": "1.0"}, "DOC_INVALID_VERSION", "entries[0].version"),
        ({"version": "1.0.0-rc.1"}, "DOC_INVALID_VERSION", "entries[0].version"),
        ({"last_reviewed": "2025-02-30"}, "DOC_INVALID_DATE", "entries[0].last_reviewed"),
        ({"last_reviewed": "01-01-2025"}, "DOC_INVALID_DATE", "entries[0].last_reviewed"),
        ({"links": "guide"}, "DOC_INVALID_TYPE", "entries[0].links"),
        ({"links": ["Bad Link"]}, "DOC_INVALID_ID", "entries[0].links[0]"),
        ({"links": ["guide", "guide"]}, "DOC_DUPLICATE_LINK", "entries[0].links[1]"),
        ({"links": [f"doc-{i}" for i in range(51)]}, "DOC_TOO_MANY_LINKS", "entries[0].links"),
    ]
    for override, code, field in overrides:
        record = dict(base)
        record.update(override)
        cases.append((lambda record=record: index_documents([record]), code, field))
    for action, code, field in cases:
        _expect_doc_error(action, code, field)


def test_index_documents_accepts_missing_or_blank_owner():
    for owner_spec in ("missing", "null", "blank"):
        record = {
            "id": "guide",
            "title": "Guide",
            "path": "docs/guide.md",
            "audience": "engineers",
            "version": "1.0.0",
            "last_reviewed": "2025-01-01",
        }
        if owner_spec == "null":
            record["owner"] = None
        elif owner_spec == "blank":
            record["owner"] = "   "
        index = index_documents([record])
        assert index["documents"][0]["owner"] is None
        assert ownership_report([record])["ok"] is False


def test_index_documents_rejects_duplicate_ids_and_paths():
    record = {
        "id": "guide",
        "title": "Guide",
        "path": "docs/guide.md",
        "owner": "docs-team",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
    }
    duplicate_id = dict(record, path="docs/other.md")
    exc = _expect_doc_error(lambda: index_documents([record, duplicate_id]), "DOC_DUPLICATE_ID")
    assert exc.diagnostic.field == "entries[1].id"
    assert exc.diagnostic.context == {"id": "guide", "first_index": 0, "index": 1}

    duplicate_path_same = dict(record, id="other")
    exc = _expect_doc_error(
        lambda: index_documents([record, duplicate_path_same]),
        "DOC_DUPLICATE_PATH",
    )
    assert exc.diagnostic.field == "entries[1].path"
    duplicate_path_case = dict(record, id="other", path="docs/GUIDE.md")
    exc = _expect_doc_error(
        lambda: index_documents([record, duplicate_path_case]),
        "DOC_DUPLICATE_PATH",
    )
    assert exc.diagnostic.context["path"] == "docs/GUIDE.md"
    assert exc.diagnostic.context["first_index"] == 0


def test_index_documents_collects_errors_across_entries():
    first = {
        "id": "one",
        "title": "   ",
        "path": "docs/one.md",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
    }
    del first["path"]
    second = {
        "id": "two",
        "title": "Two",
        "path": "docs/two.md",
        "audience": "engineers",
        "version": "bad",
        "last_reviewed": "2025-02-30",
    }
    exc = _expect_doc_error(lambda: index_documents([first, second]))
    assert [item.field for item in exc.diagnostics] == [
        "entries[0].title",
        "entries[0].path",
        "entries[1].version",
        "entries[1].last_reviewed",
    ]
    assert [item.code for item in exc.diagnostics] == [
        "DOC_EMPTY_TEXT",
        "DOC_MISSING_FIELD",
        "DOC_INVALID_VERSION",
        "DOC_INVALID_DATE",
    ]


def test_find_orphans_detects_orphans_and_broken_links():
    report = find_orphans(_sample_docs())
    assert report["ok"] is False
    assert report["count"] == 5
    assert report["orphans"] == ["api-ref", "old-notes"]
    assert report["roots"] == []
    assert report["linked"] == ["adr-log", "docs-home", "runbook-db"]
    assert report["broken_links"] == [{"from": "api-ref", "target": "missing-guide"}]
    assert report["self_links"] == []
    assert report == find_orphans(_sample_docs())


def test_find_orphans_roots_and_clean_graph():
    report = find_orphans(_sample_docs(), roots=["old-notes", "api-ref"])
    assert report["orphans"] == []
    assert report["roots"] == ["api-ref", "old-notes"]
    assert report["ok"] is False  # broken link remains
    assert report["broken_links"] == [{"from": "api-ref", "target": "missing-guide"}]

    clean = _sample_docs()
    clean[3]["links"] = ["docs-home"]  # api-ref broken link removed
    report = find_orphans(clean)
    assert report["orphans"] == ["api-ref", "old-notes"]
    assert report["broken_links"] == []
    assert report["ok"] is False
    report = find_orphans(clean, roots=["api-ref", "old-notes", "old-notes"])
    assert report["ok"] is True
    assert report["orphans"] == []
    assert report["roots"] == ["api-ref", "old-notes"]


def test_find_orphans_validates_roots():
    docs = _sample_docs()
    exc = _expect_doc_error(
        lambda: find_orphans(docs, roots=["missing-doc"]),
        "DOC_ROOT_UNKNOWN",
        "roots[0]",
    )
    assert exc.diagnostic.context == {"root": "missing-doc"}
    exc = _expect_doc_error(
        lambda: find_orphans(docs, roots=[42]),
        "DOC_INVALID_ROOT",
        "roots[0]",
    )
    _expect_doc_error(lambda: find_orphans(docs, roots="docs-home"), "DOC_INVALID_ROOTS")
    _expect_doc_error(
        lambda: find_orphans(docs, roots=["nope", "docs-home", "still-nope"]),
        "DOC_ROOT_UNKNOWN",
    )
    exc = _expect_doc_error(lambda: find_orphans(docs, roots=["nope", "docs-home"]))
    assert [item.field for item in exc.diagnostics] == ["roots[0]"]


def test_find_orphans_ignores_self_links():
    record = {
        "id": "lonely",
        "title": "Lonely Page",
        "path": "docs/lonely.md",
        "owner": "docs-team",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
        "links": ["lonely"],
    }
    report = find_orphans([record])
    assert report["ok"] is False
    assert report["orphans"] == ["lonely"]
    assert report["linked"] == []
    assert report["self_links"] == ["lonely"]
    assert report["broken_links"] == []
    assert find_orphans([record], roots=["lonely"])["ok"] is True


def test_ownership_report_identifies_missing_owner():
    report = ownership_report(_sample_docs())
    assert report["ok"] is False
    assert report["count"] == 5
    assert report["owned_count"] == 4
    assert report["missing_owner_count"] == 1
    assert report["coverage_percent"] == 80
    assert report["owners"] == [
        "developer-experience",
        "payments-platform",
        "platform-team",
    ]
    assert report["by_owner"] == {
        "developer-experience": ["docs-home"],
        "payments-platform": ["api-ref", "runbook-db"],
        "platform-team": ["old-notes"],
    }
    assert list(report["by_owner"]) == [
        "developer-experience",
        "payments-platform",
        "platform-team",
    ]
    assert report["unowned"] == [
        {
            "id": "adr-log",
            "title": "Architecture Decision Log",
            "path": "docs/adr/README.md",
        }
    ]


def test_ownership_report_all_owned_and_rounding():
    docs = _sample_docs()
    docs[2]["owner"] = "docs-team"
    report = ownership_report(docs)
    assert report["ok"] is True
    assert report["owned_count"] == 5
    assert report["missing_owner_count"] == 0
    assert report["coverage_percent"] == 100
    assert report["unowned"] == []
    assert report["owners"] == [
        "developer-experience",
        "docs-team",
        "payments-platform",
        "platform-team",
    ]
    assert report["by_owner"]["docs-team"] == ["adr-log"]

    docs[2]["owner"] = None
    docs[4]["owner"] = "   "
    report = ownership_report(docs)
    assert report["coverage_percent"] == 60
    assert report["missing_owner_count"] == 2
    assert [item["id"] for item in report["unowned"]] == ["adr-log", "old-notes"]

    three = _sample_docs()[:3]
    report = ownership_report(three)
    assert report["coverage_percent"] == 67


def test_ownership_report_normalizes_owner_text():
    docs = _sample_docs()[:1]
    docs[0]["owner"] = "  Payments   Platform "
    report = ownership_report(docs)
    assert report["ok"] is True
    assert report["by_owner"] == {"Payments Platform": ["docs-home"]}
    assert docs[0]["owner"] == "  Payments   Platform "


def test_staleness_report_uses_injected_clock_and_sorts():
    report = staleness_report(_sample_docs(), today="2025-12-01", max_age_days=180)
    assert report["ok"] is False
    assert report["today"] == "2025-12-01"
    assert report["max_age_days"] == 180
    assert report["count"] == 5
    assert report["stale_count"] == 2
    assert report["fresh_count"] == 3
    assert [item["id"] for item in report["stale"]] == ["old-notes", "adr-log"]
    assert [item["age_days"] for item in report["stale"]] == [691, 365]
    assert [item["overdue_days"] for item in report["stale"]] == [511, 185]
    assert report["stale"][0] == {
        "id": "old-notes",
        "title": "Legacy Migration Notes",
        "path": "docs/legacy/notes.md",
        "owner": "platform-team",
        "audience": "maintainers",
        "last_reviewed": "2024-01-10",
        "age_days": 691,
        "overdue_days": 511,
    }
    assert [item["id"] for item in report["fresh"]] == ["api-ref", "docs-home", "runbook-db"]
    assert [item["age_days"] for item in report["fresh"]] == [11, 30, 169]
    assert [item["days_remaining"] for item in report["fresh"]] == [169, 150, 11]
    assert report == staleness_report(_sample_docs(), today="2025-12-01", max_age_days=180)

    later = staleness_report(_sample_docs(), today="2025-12-15", max_age_days=180)
    assert [item["id"] for item in later["stale"]] == ["old-notes", "adr-log", "runbook-db"]
    assert later["stale"][2]["age_days"] == 183
    assert later["stale"][2]["overdue_days"] == 3
    assert [item["id"] for item in later["fresh"]] == ["api-ref", "docs-home"]


def test_staleness_report_boundary_ages():
    record = {
        "id": "boundary",
        "title": "Boundary Page",
        "path": "docs/boundary.md",
        "owner": "docs-team",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
    }
    at_limit = staleness_report([record], today="2025-06-30", max_age_days=180)
    assert at_limit["ok"] is True
    assert at_limit["stale"] == []
    assert at_limit["stale_count"] == 0
    assert at_limit["fresh"] == [
        {
            "id": "boundary",
            "last_reviewed": "2025-01-01",
            "age_days": 180,
            "days_remaining": 0,
        }
    ]
    over_limit = staleness_report([record], today="2025-07-01", max_age_days=180)
    assert over_limit["ok"] is False
    assert over_limit["stale_count"] == 1
    assert over_limit["stale"][0]["age_days"] == 181
    assert over_limit["stale"][0]["overdue_days"] == 1
    assert over_limit["fresh"] == []

    short_limit = staleness_report([record], today="2025-01-31", max_age_days=30)
    assert short_limit["ok"] is True
    assert short_limit["fresh"][0]["days_remaining"] == 0
    short_stale = staleness_report([record], today="2025-02-01", max_age_days=30)
    assert short_stale["ok"] is False
    assert short_stale["stale"][0]["overdue_days"] == 1


def test_staleness_report_rejects_future_review_dates():
    exc = _expect_doc_error(
        lambda: staleness_report(_sample_docs(), today="2025-10-01"),
        "DOC_REVIEW_IN_FUTURE",
    )
    assert [item.context["id"] for item in exc.diagnostics] == ["api-ref", "docs-home"]
    assert [item.field for item in exc.diagnostics] == [
        "api-ref.last_reviewed",
        "docs-home.last_reviewed",
    ]
    assert all(item.severity == "error" for item in exc.diagnostics)
    assert all(item.context["today"] == "2025-10-01" for item in exc.diagnostics)


def test_staleness_report_validates_clock_and_threshold():
    docs = _sample_docs()
    for bad_today in ("2025-02-30", "01/12/2025", "2025-12-1", "", None, 20251201):
        _expect_doc_error(
            lambda bad_today=bad_today: staleness_report(docs, today=bad_today),
            "DOC_INVALID_CLOCK",
            "today",
        )
    for bad_threshold in (0, -1, 3651, True, False, 1.5, "180", None):
        _expect_doc_error(
            lambda bad_threshold=bad_threshold: staleness_report(
                docs, today="2025-12-01", max_age_days=bad_threshold
            ),
            "DOC_INVALID_THRESHOLD",
            "max_age_days",
        )
    assert staleness_report(docs, today="2025-12-01")["max_age_days"] == 180


def test_reports_do_not_mutate_inputs():
    docs = _sample_docs()
    snapshot = _sample_docs()
    index_documents(docs)
    find_orphans(docs, roots=["old-notes"])
    ownership_report(docs)
    staleness_report(docs, today="2025-12-01")
    assert docs == snapshot
    assert docs[3]["links"] == ["docs-home", "missing-guide"]


def test_docs_diagnostics_are_json_friendly():
    record = {
        "id": "guide",
        "title": "Guide",
        "path": "docs/guide.md",
        "audience": "engineers",
        "version": "1.0.0",
        "last_reviewed": "2025-01-01",
        "links": ["a", "a"],
    }
    exc = _expect_doc_error(lambda: index_documents([record]))
    diagnostic = exc.diagnostic.to_dict()
    assert set(diagnostic) == {"code", "message", "field", "severity", "context"}
    assert diagnostic["code"] == "DOC_DUPLICATE_LINK"
    assert diagnostic["field"] == "entries[0].links[1]"
    assert diagnostic["severity"] == "error"
    assert diagnostic["context"] == {"target": "a"}
    assert isinstance(diagnostic["context"], dict)
```

## Examples

### Register Health Snapshot

```python
def main():
    entries = [
        {
            "id": "docs-home",
            "title": "Documentation Home",
            "path": "docs/README.md",
            "owner": "developer-experience",
            "audience": "all-contributors",
            "version": "2.0.0",
            "last_reviewed": "2025-11-01",
            "links": ["runbook-db", "adr-log"],
        },
        {
            "id": "runbook-db",
            "title": "Database Failover Runbook",
            "path": "docs/runbooks/db-failover.md",
            "owner": "payments-platform",
            "audience": "on-call-engineers",
            "version": "1.4.0",
            "last_reviewed": "2025-06-15",
            "links": ["adr-log"],
        },
        {
            "id": "adr-log",
            "title": "Architecture Decision Log",
            "path": "docs/adr/README.md",
            "owner": None,
            "audience": "architects",
            "version": "1.0.0",
            "last_reviewed": "2024-12-01",
            "links": ["docs-home"],
        },
    ]
    index = index_documents(entries)
    print("indexed:", index["count"], index["ids"])
    ownership = ownership_report(entries)
    print("coverage:", ownership["coverage_percent"], "unowned:", [u["id"] for u in ownership["unowned"]])
    orphans = find_orphans(entries, roots=["adr-log"])
    print("orphans:", orphans["orphans"], "broken:", orphans["broken_links"])
    stale = staleness_report(entries, today="2025-12-01")
    for item in stale["stale"]:
        print("stale:", item["id"], item["age_days"], "days,", item["overdue_days"], "overdue")
    for item in stale["fresh"]:
        print("fresh:", item["id"], item["days_remaining"], "days remaining")


main()
# indexed: 3 ['adr-log', 'docs-home', 'runbook-db']
# coverage: 67 unowned: ['adr-log']
# orphans: [] broken: []
# stale: adr-log 365 days, 185 overdue
# fresh: docs-home 150 days remaining
# fresh: runbook-db 11 days remaining
```

### Catching a Broken Link and an Unowned Page

```python
def main():
    entries = [
        {
            "id": "guide",
            "title": "Operator Guide",
            "path": "docs/guide.md",
            "owner": "platform-team",
            "audience": "on-call-engineers",
            "version": "1.0.0",
            "last_reviewed": "2025-11-10",
            "links": ["missing-page"],
        },
        {
            "id": "notes",
            "title": "Release Notes",
            "path": "docs/notes.md",
            "owner": "",
            "audience": "all-contributors",
            "version": "1.0.0",
            "last_reviewed": "2025-11-10",
        },
    ]
    report = find_orphans(entries)
    print("ok:", report["ok"], "orphans:", report["orphans"])
    print("broken:", report["broken_links"])
    ownership = ownership_report(entries)
    print("ok:", ownership["ok"], "missing owner:", [u["id"] for u in ownership["unowned"]])
    try:
        staleness_report(entries, today="2025-11-01", max_age_days=30)
    except DocsIndexError as exc:
        print("blocked:", exc.code, [item.context["id"] for item in exc.diagnostics])


main()
# ok: False orphans: ['guide', 'notes']
# broken: [{'from': 'guide', 'target': 'missing-page'}]
# ok: False missing owner: ['notes']
# blocked: DOC_REVIEW_IN_FUTURE ['guide', 'notes']
```

## Conformance

- A conforming implementation validates every field of every entry in one pass
  and reports all diagnostics, prefixed with the entry index and field path.
- A conforming implementation rejects empty inventories, duplicate ids,
  duplicate paths, malformed paths, and invalid dates with the documented
  codes before producing any report.
- A conforming implementation treats missing, null, or blank owners as unowned
  rather than as structural errors, and surfaces them in `ownership_report`.
- A conforming implementation detects orphans, broken links, self links, and
  honors root exemptions exactly as specified.
- A conforming implementation computes staleness only from the supplied `today`
  date, treats age equal to the threshold as fresh, and rejects review dates
  after `today`.
- A conforming implementation returns deterministic JSON-friendly structures,
  never mutates inputs, and performs no filesystem, network, or clock access.

## Failure Modes

| Code | Trigger | Handling |
|------|---------|----------|
| `DOC_INVALID_ENTRIES` | Entries is not a sequence or is a string or mapping | Pass a list of mappings |
| `DOC_EMPTY_INDEX` | Entries list is empty | Add at least one document entry |
| `DOC_INVALID_ENTRY` | Entry is not a mapping | Supply a document mapping |
| `DOC_MISSING_FIELD` | Required id, title, path, audience, version, or date absent | Add the field |
| `DOC_INVALID_ID` | Id or link target violates the id pattern | Use lowercase ids with no spaces |
| `DOC_INVALID_PATH` | Path is absolute, has backslashes, dot segments, spaces, or non-Markdown suffix | Use a relative POSIX `.md` path |
| `DOC_PATH_TOO_LONG` | Path exceeds 240 characters | Shorten directory nesting |
| `DOC_INVALID_VERSION` | Version is not stable `MAJOR.MINOR.PATCH` | Drop the leading `v` and pre-release suffix |
| `DOC_INVALID_DATE` | Last reviewed date is malformed or impossible | Use the real review date |
| `DOC_DUPLICATE_ID` | Two entries share an id | Assign a unique id |
| `DOC_DUPLICATE_PATH` | Two entries resolve to the same path ignoring case | Keep one entry per page |
| `DOC_DUPLICATE_LINK` | Same target listed twice in links | Keep one link |
| `DOC_TOO_MANY_LINKS` | More than fifty links on one page | Link a hub page instead |
| `DOC_ROOT_UNKNOWN` | Root id is not present in the index | Use an indexed document id or remove the root |
| `DOC_INVALID_CLOCK` | `today` is malformed or impossible | Pass the evaluation date as `YYYY-MM-DD` |
| `DOC_INVALID_THRESHOLD` | `max_age_days` is not an integer from 1 to 3650 | Pass an integer day threshold |
| `DOC_REVIEW_IN_FUTURE` | `last_reviewed` is after `today` | Fix the review date or the clock date |

## Quick Reference

| Task | Call | Returns |
|------|------|---------|
| Validate and index | `index_documents(entries)` | Count, documents, ids, paths |
| Find orphans and broken links | `find_orphans(entries, roots=())` | Orphans, linked, broken links, self links |
| Report ownership | `ownership_report(entries)` | Coverage, owners, assignments, unowned pages |
| Report staleness | `staleness_report(entries, today=..., max_age_days=...)` | Stale and fresh lists with ages |
| Inspect a failure | `exc.diagnostics` / `diagnostic.to_dict()` | Structured code, field, severity, context |

## Related Modules

- [Release Changelog Documentation](changelog.mam) — release notes that should be linked and reviewed alongside the index.
- [Operational Runbook Documentation](runbook.mam) — runbooks that appear in this register with owners and review dates.
- [Architecture Decision Record Documentation](adr.mam) — decision records tracked through links and supersession.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Documentation templates](../../../templates/documentation/)
- [Versioned API Reference](documentation.mam)
