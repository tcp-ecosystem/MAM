---
# MAM Metadata
id: example-search-tool
name: Web Search Tool
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  A deterministic offline web search tool over an in-memory document corpus
  index with query normalization, quoted phrases, exclusions, structured
  filters, reproducible ranked scoring, bounded snippets, idempotent result
  fetching with SHA-256 checksums, and citation-ready search reports.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool
  - search
  - retrieval

dependencies: []

capabilities:
  - search_index
  - fetch_result
  - rank_results
  - search_report

permissions:
  filesystem:
    - read
---

# Web Search Tool

## Purpose

This `tool` gives an agent a complete search loop over an offline corpus with
no network, no browser, no external index, and no wall-clock behavior. The
caller supplies `SearchDocument` records once when constructing a `SearchTool`;
the tool builds an in-memory inverted index with per-field term counts, then
answers queries deterministically through four capabilities: `search_index`
returns paginated ranked results with snippets, `fetch_result` returns the full
stored document by id with a checksum, `rank_results` exposes the scoring
breakdown, and `search_report` assembles a citation-ready report.

Query handling covers normalization, stopword trimming with a safe fallback,
quoted phrases, `-term` exclusions, and validated structured filters for tags,
language, publication year bounds, and domain. Ranking combines field-weighted
saturated term frequency with inverse document frequency, phrase boosts, and an
exact title bonus. Ties break by document id so repeated calls always produce
identical ordering, scores, snippets, and reports.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| tool | object | Yes | `SearchTool` target for module-level capability functions |
| documents | array | Yes | Sequence of `SearchDocument` records used to build the index |
| query | string | Yes | Search text up to 256 printable characters with optional phrases and exclusions |
| filters | object | No | Mapping with optional `tags`, `language`, `year_min`, `year_max`, `domain` |
| limit | number | No | Page size from 1 through `SearchTool.max_limit`, defaults to 10 |
| offset | number | No | Zero-based result offset, integer 0 through 1,000, defaults to 0 |
| document_id | string | Yes | Document identifier matching `[a-z0-9][a-z0-9_-]{0,63}` |
| max_chars | number | No | Optional fetch character cap from 1 through 10,000 |
| max_limit | number | No | Tool page-size ceiling, integer 1 to 100, defaults to 50 |
| snippet_length | number | No | Snippet width, integer 40 to 240, defaults to 160 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when the capability completed validation and retrieval |
| query | string | Original query text or document id echoed in the result |
| normalized_query | string | Lowercased whitespace-collapsed query text |
| terms | array | Effective positive query tokens after normalization and stopword trimming |
| phrases | array | Normalized quoted phrases used for phrase boosts |
| excluded | array | Terms prefixed with `-` that remove matching documents |
| total_matched | number | Documents matching query, exclusions, and filters before paging |
| results | array | `RankedItem` records with rank, score, breakdown, and snippet |
| count | number | Number of results returned on this page |
| limit | number | Validated page size applied |
| offset | number | Validated zero-based offset applied |
| truncated | boolean | `true` when more results exist after the returned page |
| document_id | string | Fetched document identifier |
| content | string | Full or character-capped document content |
| content_length | number | Full content length before capping |
| returned_chars | number | Number of characters returned after capping |
| checksum | string | SHA-256 hex digest of the full document content |
| citations | array | 1-based `Citation` records with document id, title, url, domain, snippet, score |
| generated_from | string | Stable generator marker `offline-corpus-v1` |
| summary | string | Deterministic plain-text report summary with ranked citations |
| diagnostics | array | Structured records with code, message, severity, field, doc_id |

## Capabilities

### search_index

Validate and normalize the query, parse filters, find candidate documents from
the inverted index, remove excluded documents and filter misses, score every
candidate with deterministic weighted term saturation, phrase boosts, and exact
title matching, sort by descending score then ascending document id, apply
pagination, and return `RankedItem` records with snippets and index metadata.

### fetch_result

Validate a document id, locate the stored document, optionally cap returned
characters with a bounded `max_chars` value, and return metadata plus the full
content checksum. Fetching is read-only and idempotent; the checksum always
covers the full stored content even when the returned text is truncated.

### rank_results

Run the same query validation, candidate selection, filtering, scoring, and
stable ordering as `search_index`, and return a `RankingResult` exposing the
score breakdown fields on each `RankedItem`: matched terms, title hits, content
hits, tag hits, and phrase boost for reproducible evaluation.

### search_report

Run a bounded search and format a deterministic report containing the query,
normalized query, match count, and numbered citations built from the ranked
results. Each citation carries a 1-based index, document id, title, url,
domain, snippet, and score suitable for grounding agent answers.

## Tool Contract

| Field | Value | Description |
|-------|-------|-------------|
| signature | `search_index(tool, query, filters=None, limit=10, offset=0)` | Paginated index search |
| signature | `fetch_result(tool, document_id, max_chars=None)` | Idempotent stored document fetch |
| signature | `rank_results(tool, query, filters=None, limit=10, offset=0)` | Ranked results with breakdown |
| signature | `search_report(tool, query, filters=None, limit=5, offset=0)` | Citation-ready report |
| corpus | `SearchIndex(documents)` via `SearchTool` | Immutable in-memory inverted index |
| side effects | None | Pure in-memory reads after corpus construction |
| idempotent | Yes | Equal inputs return equal outputs and ordering |
| failure style | Result diagnostics | Capability calls return `ok=False` with codes, no partial results |
| exceptions | Corpus and constructor setup | Invalid document setup raises `SearchError`; wrong types raise `TypeError` |

### Permissions

The module declares `filesystem: read` in frontmatter but performs no host
filesystem, network, socket, DNS, HTTP, clock, randomness, or environment
access. The corpus is supplied as Python objects and stays in memory. Standard
library use is limited to pure data modules such as `dataclasses`, `hashlib`,
`math`, `re`, and `urllib.parse` for URL validation.

### Security

- Document identifiers, titles, URLs, content, tags, language codes, and years
  are validated before indexing; malformed records raise `SearchError` with a
  stable code and document id rather than entering the index.
- Only `http` and `https` URLs with a dotted hostname are accepted; userinfo,
  whitespace, control characters, invalid ports, and overly long URLs are
  rejected so citations cannot smuggle credentials or non-web schemes.
- Query and filter inputs are bounded in length, token count, phrase count,
  and range; invalid inputs return `INVALID_QUERY`, `QUERY_TOO_LONG`,
  `TOO_MANY_TERMS`, `UNBALANCED_QUOTE`, or `INVALID_FILTER`.
- Retrieval is literal token and substring matching over stored text; there is
  no regular-expression evaluation from user input, no HTML rendering, and no
  dynamic code execution, so stored content is never interpreted as code.
- Snippets and summaries are plain text with collapsed whitespace and bounded
  width; content is not returned beyond the fetch `max_chars` ceiling.
- Reports expose deterministic citations and checksums only; there is no real
  network request, URL fetching, redirect following, or external side effect.

## Rules

- Corpus construction validates every `SearchDocument` and rejects duplicate
  identifiers with `DUPLICATE_DOCUMENT_ID`, malformed fields with typed codes,
  and corpora above 1,000 documents with `CORPUS_TOO_LARGE`.
- Document ids match `[a-z0-9][a-z0-9_-]{0,63}`; titles are 1 to 200 printable
  characters; content is 1 to 20,000 characters allowing newline and tab;
  tags are lowercase `[a-z0-9][a-z0-9_-]{0,31}` with at most 12 unique values;
  language matches a two or three letter code with optional region suffix;
  year is null or an integer in `[1900, 2100]`.
- URLs must be absolute `http` or `https` URLs with a dotted hostname, no
  userinfo, no control characters, valid optional port, and at most 2,048
  characters. The canonical domain is the lowercased hostname with one leading
  `www.` removed.
- Query normalization lowercases and collapses whitespace for
  `normalized_query`; token extraction uses lowercase alphanumeric and
  underscore runs. Quoted segments become normalized phrases and their tokens
  also join positive terms; words prefixed with `-` become excluded terms.
- Stopwords are removed from positive terms only when at least one non-stopword
  token remains; otherwise all tokens are kept, so a stopword-only query remains
  searchable. Terms and exclusions are deduplicated in first-use order.
- Empty queries, queries with control characters, unbalanced quotes, more than
  16 terms or 16 exclusions, more than 8 phrases, or queries without any
  positive term or phrase return structured query diagnostics.
- Filters accept only `tags`, `language`, `year_min`, `year_max`, and `domain`.
  Tags require all listed tags on the document; `language` matches exactly;
  year bounds are inclusive and exclude documents whose year is null; domain
  matches the canonical domain or a dot-bounded subdomain of the filter value.
- Candidate documents for a query are the union of posting lists for positive
  terms, including tokens extracted from phrases; excluded terms remove any
  candidate containing them in title, content, or tags.
- Term score contribution is `idf * (3.0 * sat(title_tf) + 1.0 * sat(content_tf)
  + 2.0 * sat(tag_tf))` where `sat(tf) = tf / (tf + 1.2)` and
  `idf = log(1 + (N - df + 0.5) / (df + 0.5))`.
- Phrase boosts add `4.0` when the normalized phrase occurs in the title, `2.0`
  when it occurs in content, and `2.0` when it occurs in the tag string; an
  exact normalized query match against the normalized title adds `5.0`. Final
  scores are rounded to six decimal places.
- Results sort by descending score and then ascending document id so ties are
  stable. `rank` is the 1-based global position including `offset`.
- `limit` must be an integer from 1 through `SearchTool.max_limit`; `offset`
  must be an integer from 0 through 1,000. Violations return `LIMIT_EXCEEDED`,
  `INVALID_LIMIT`, or `INVALID_OFFSET` without returning partial results.
- `fetch_result` uses the same id format, returns `NOT_FOUND` for unknown ids,
  and returns `FETCH_LIMIT_EXCEEDED` when `max_chars` exceeds 10,000 or
  `INVALID_ARGUMENT` when it is not a positive integer.
- `search_report` limits default to 5, validates them through the same path,
  labels citations from 1 consecutively, and uses `offline-corpus-v1` as the
  stable `generated_from` marker.
- All capabilities are pure with respect to the index and return frozen
  dataclasses, so they are idempotent and safe to repeat or cache.

## Workflow

```mermaid
flowchart TD
    A[search_index or rank_results] --> B{validate query text}
    B -->|empty or too long or control| E1[return diagnostic result]
    B -->|ok| C[parse phrases exclusions and terms]
    C -->|unbalanced quote or too many| E2[return diagnostic result]
    C --> D[parse and validate filters]
    D -->|invalid key or value| E3[return diagnostic result]
    D --> F{validate limit and offset}
    F -->|invalid| E4[return diagnostic result]
    F --> G[collect candidates from postings]
    G --> H[apply exclusions and filters]
    H --> I[score terms phrases and title bonus]
    I --> J[sort by score descending then id ascending]
    J --> K[slice offset and limit and build snippets]
    K --> L[return response or report with citations]
    M[fetch_result document_id max_chars] --> N{valid id and present}
    N -->|no| E5[return INVALID_DOCUMENT_ID or NOT_FOUND]
    N -->|yes| O{validate max_chars}
    O -->|invalid| E6[return FETCH_LIMIT_EXCEEDED or INVALID_ARGUMENT]
    O -->|valid| P[slice content compute full sha256 return]
```

## Python

```python
"""Deterministic offline web search tool over an in-memory corpus index."""
from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence
from urllib.parse import urlsplit

__all__ = [
    "Citation", "Diagnostic", "FetchedResult", "IndexStats", "QuerySpec",
    "RankedItem", "RankingResult", "SearchDocument", "SearchError",
    "SearchReport", "SearchResponse", "SearchTool", "fetch_result",
    "rank_results", "search_index", "search_report",
]

DOCUMENT_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
TAG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,31}$")
LANGUAGE_RE = re.compile(r"^[a-z]{2,3}(-[a-z0-9]{2,8})?$")
DOMAIN_RE = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$")
TOKEN_RE = re.compile(r"[a-z0-9_]+")
QUOTED_RE = re.compile(r'"([^"]*)"')
STOPWORDS = frozenset({
    "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "is", "are",
    "be", "with", "at", "by", "from", "as", "it", "this", "that",
})
MAX_QUERY_LENGTH = 256
MAX_TERMS = 16
MAX_EXCLUSIONS = 16
MAX_PHRASES = 8
MAX_LIMIT = 100
MAX_OFFSET = 1_000
MIN_SNIPPET_LENGTH = 40
MAX_SNIPPET_LENGTH = 240
MAX_FETCH_CHARS = 10_000
MAX_DOCUMENTS = 1_000
MAX_TITLE_LENGTH = 200
MAX_CONTENT_LENGTH = 20_000
MAX_URL_LENGTH = 2_048
MAX_TAGS = 12
MIN_YEAR = 1900
MAX_YEAR = 2100
TITLE_WEIGHT = 3.0
CONTENT_WEIGHT = 1.0
TAG_WEIGHT = 2.0
SATURATION_K = 1.2
PHRASE_TITLE_BOOST = 4.0
PHRASE_CONTENT_BOOST = 2.0
PHRASE_TAG_BOOST = 2.0
EXACT_TITLE_BOOST = 5.0


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic record attached to capability results."""

    code: str
    message: str
    severity: str = "error"
    field: str = ""
    doc_id: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "code": self.code, "message": self.message,
            "severity": self.severity, "field": self.field, "doc_id": self.doc_id,
        }


class SearchError(Exception):
    """Typed corpus or document setup error with a stable code."""

    def __init__(self, code: str, message: str, doc_id: str = "",
                 field: str = "document") -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.doc_id = doc_id
        self.field = field

    def diagnostic(self) -> Diagnostic:
        return Diagnostic(self.code, self.message, "error", self.field, self.doc_id)


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _has_control(text: str, allow_whitespace: bool = False) -> bool:
    for ch in text:
        code = ord(ch)
        if allow_whitespace and ch in "\n\t":
            continue
        if code < 32 or code == 127:
            return True
    return False


def _counts(text: str) -> dict[str, int]:
    counts: dict[str, int] = {}
    for token in TOKEN_RE.findall(text.lower()):
        counts[token] = counts.get(token, 0) + 1
    return counts


def _domain_from_url(url: str) -> str:
    hostname = (urlsplit(url).hostname or "").lower()
    return hostname[4:] if hostname.startswith("www.") else hostname


@dataclass(frozen=True)
class SearchDocument:
    """One stored document with metadata, body text, and optional fields."""

    id: str
    title: str
    url: str
    content: str
    tags: tuple[str, ...] = ()
    language: str = "en"
    year: int | None = None

    @property
    def domain(self) -> str:
        return _domain_from_url(self.url)


def _validate_document(document: Any) -> SearchDocument:
    if not isinstance(document, SearchDocument):
        raise SearchError("INVALID_DOCUMENT", "corpus entries must be SearchDocument",
                          field="document")
    doc_id = document.id
    if not isinstance(doc_id, str) or not DOCUMENT_ID_RE.match(doc_id):
        raise SearchError("INVALID_DOCUMENT_ID", "document id has invalid format",
                          str(doc_id), "id")
    if not isinstance(document.title, str) or not 1 <= len(document.title) <= MAX_TITLE_LENGTH \
            or not document.title.strip() or _has_control(document.title):
        raise SearchError("INVALID_TITLE", "title must be printable 1 to 200 characters",
                          doc_id, "title")
    url = document.url
    if not isinstance(url, str) or not url or len(url) > MAX_URL_LENGTH \
            or _has_control(url) or any(ch.isspace() for ch in url):
        raise SearchError("INVALID_URL", "url is malformed", doc_id, "url")
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError as exc:
        raise SearchError("INVALID_URL", "url is malformed", doc_id, "url") from exc
    if parts.scheme not in ("http", "https") or not parts.hostname \
            or "." not in parts.hostname or parts.username is not None \
            or parts.password is not None:
        raise SearchError("INVALID_URL", "url must be http or https with a dotted host",
                          doc_id, "url")
    if port is not None and not 1 <= port <= 65_535:
        raise SearchError("INVALID_URL", "url port is out of range", doc_id, "url")
    if not isinstance(document.content, str) \
            or not 1 <= len(document.content) <= MAX_CONTENT_LENGTH \
            or "\x00" in document.content or _has_control(document.content, True):
        raise SearchError("INVALID_CONTENT",
                          "content must be 1 to 20000 printable characters",
                          doc_id, "content")
    raw_tags = document.tags
    if isinstance(raw_tags, (str, bytes)) or not isinstance(raw_tags, Sequence):
        raise SearchError("INVALID_TAGS", "tags must be a sequence of strings",
                          doc_id, "tags")
    if len(raw_tags) > MAX_TAGS:
        raise SearchError("INVALID_TAGS", f"at most {MAX_TAGS} tags are allowed",
                          doc_id, "tags")
    tags: list[str] = []
    for tag in raw_tags:
        if not isinstance(tag, str) or not TAG_RE.match(tag):
            raise SearchError("INVALID_TAGS", f"invalid tag {tag!r}", doc_id, "tags")
        if tag not in tags:
            tags.append(tag)
    if not isinstance(document.language, str) \
            or not LANGUAGE_RE.match(document.language):
        raise SearchError("INVALID_LANGUAGE", "language code is malformed",
                          doc_id, "language")
    if document.year is not None:
        if not _is_int(document.year) or not MIN_YEAR <= document.year <= MAX_YEAR:
            raise SearchError("INVALID_YEAR",
                              f"year must be null or between {MIN_YEAR} and {MAX_YEAR}",
                              doc_id, "year")
    return SearchDocument(doc_id, document.title, url, document.content,
                          tuple(tags), document.language, document.year)


@dataclass(frozen=True)
class IndexStats:
    """Immutable summary of the in-memory inverted index."""

    document_count: int
    vocabulary_size: int
    posting_count: int


class SearchIndex:
    """Immutable inverted index with per-field term counts and postings."""

    def __init__(self, documents: Sequence[SearchDocument] = ()) -> None:
        if isinstance(documents, (str, bytes)) or not isinstance(documents, Sequence):
            raise TypeError("documents must be a sequence of SearchDocument")
        if len(documents) > MAX_DOCUMENTS:
            raise SearchError("CORPUS_TOO_LARGE",
                              f"at most {MAX_DOCUMENTS} documents are allowed",
                              field="documents")
        normalized: dict[str, SearchDocument] = {}
        for raw in documents:
            doc = _validate_document(raw)
            if doc.id in normalized:
                raise SearchError("DUPLICATE_DOCUMENT_ID",
                                  f"duplicate document id '{doc.id}'", doc.id, "id")
            normalized[doc.id] = doc
        self._documents: dict[str, SearchDocument] = normalized
        self._title_counts: dict[str, dict[str, int]] = {}
        self._content_counts: dict[str, dict[str, int]] = {}
        self._tag_counts: dict[str, dict[str, int]] = {}
        self._title_norm: dict[str, str] = {}
        self._content_norm: dict[str, str] = {}
        self._tag_norm: dict[str, str] = {}
        self._postings: dict[str, list[str]] = {}
        for doc_id in sorted(normalized):
            doc = normalized[doc_id]
            title_counts = _counts(doc.title)
            content_counts = _counts(doc.content)
            tag_string = " ".join(doc.tags)
            tag_counts = _counts(tag_string)
            self._title_counts[doc_id] = title_counts
            self._content_counts[doc_id] = content_counts
            self._tag_counts[doc_id] = tag_counts
            self._title_norm[doc_id] = " ".join(doc.title.lower().split())
            self._content_norm[doc_id] = " ".join(doc.content.lower().split())
            self._tag_norm[doc_id] = " ".join(tag_string.lower().split())
            terms = set(title_counts) | set(content_counts) | set(tag_counts)
            for term in terms:
                self._postings.setdefault(term, []).append(doc_id)

    @property
    def document_count(self) -> int:
        return len(self._documents)

    @property
    def documents(self) -> tuple[SearchDocument, ...]:
        return tuple(self._documents[doc_id] for doc_id in sorted(self._documents))

    @property
    def vocabulary_size(self) -> int:
        return len(self._postings)

    def posting_count(self) -> int:
        return sum(len(ids) for ids in self._postings.values())

    def stats(self) -> IndexStats:
        """Return immutable index statistics."""
        return IndexStats(self.document_count, self.vocabulary_size,
                          self.posting_count())

    def _get(self, doc_id: str) -> SearchDocument | None:
        return self._documents.get(doc_id)

    def _postings_for(self, term: str) -> tuple[str, ...]:
        return tuple(self._postings.get(term, ()))


@dataclass(frozen=True)
class QuerySpec:
    """Normalized query components parsed from raw query text."""

    raw: str
    normalized: str
    terms: tuple[str, ...]
    phrases: tuple[str, ...]
    excluded: tuple[str, ...]


@dataclass(frozen=True)
class SearchFilters:
    """Validated structured filters applied before ranking."""

    tags: tuple[str, ...] = ()
    language: str | None = None
    year_min: int | None = None
    year_max: int | None = None
    domain: str | None = None


@dataclass(frozen=True)
class RankedItem:
    """One ranked search hit with score breakdown and snippet."""

    rank: int
    document_id: str
    title: str
    url: str
    domain: str
    score: float
    matched_terms: tuple[str, ...]
    title_hits: int
    content_hits: int
    tag_hits: int
    phrase_boost: float
    snippet: str


@dataclass(frozen=True)
class SearchResponse:
    """Result of a paginated index search."""

    ok: bool
    query: str = ""
    normalized_query: str = ""
    terms: tuple[str, ...] = ()
    phrases: tuple[str, ...] = ()
    excluded: tuple[str, ...] = ()
    total_matched: int = 0
    results: tuple[RankedItem, ...] = ()
    count: int = 0
    limit: int = 0
    offset: int = 0
    truncated: bool = False
    index_document_count: int = 0
    index_vocabulary_size: int = 0
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class RankingResult:
    """Result of a query ranked with full breakdown fields."""

    ok: bool
    query: str = ""
    normalized_query: str = ""
    total_matched: int = 0
    results: tuple[RankedItem, ...] = ()
    count: int = 0
    limit: int = 0
    offset: int = 0
    truncated: bool = False
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class FetchedResult:
    """Result of fetching a stored document by id."""

    ok: bool
    document_id: str = ""
    title: str = ""
    url: str = ""
    domain: str = ""
    content: str = ""
    content_length: int = 0
    returned_chars: int = 0
    checksum: str = ""
    truncated: bool = False
    tags: tuple[str, ...] = ()
    language: str = ""
    year: int | None = None
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class Citation:
    """One numbered citation in a deterministic search report."""

    index: int
    document_id: str
    title: str
    url: str
    domain: str
    snippet: str
    score: float


@dataclass(frozen=True)
class SearchReport:
    """Deterministic citation-ready report for a query."""

    ok: bool
    query: str = ""
    normalized_query: str = ""
    generated_from: str = "offline-corpus-v1"
    summary: str = ""
    citations: tuple[Citation, ...] = ()
    result_count: int = 0
    total_matched: int = 0
    diagnostics: tuple[Diagnostic, ...] = ()


def _parse_query(raw_query: Any) -> tuple[QuerySpec | None, Diagnostic | None]:
    if not isinstance(raw_query, str):
        return None, Diagnostic("INVALID_QUERY", "query must be a string", field="query")
    if not raw_query.strip():
        return None, Diagnostic("EMPTY_QUERY", "query must not be empty", field="query")
    if len(raw_query) > MAX_QUERY_LENGTH:
        return None, Diagnostic("QUERY_TOO_LONG",
                                f"query exceeds {MAX_QUERY_LENGTH} characters",
                                field="query")
    if _has_control(raw_query):
        return None, Diagnostic("INVALID_QUERY", "query contains control characters",
                                field="query")
    if raw_query.count('"') % 2 != 0:
        return None, Diagnostic("UNBALANCED_QUOTE", "query has an unmatched quote",
                                field="query")
    normalized = " ".join(raw_query.lower().split())
    phrases: list[str] = []
    raw_terms: list[str] = []
    for match in QUOTED_RE.finditer(raw_query):
        phrase = " ".join(match.group(1).lower().split())
        if phrase:
            phrases.append(phrase)
            raw_terms.extend(TOKEN_RE.findall(phrase))
    remainder = QUOTED_RE.sub(" ", raw_query)
    excluded: list[str] = []
    for segment in remainder.split():
        lowered = segment.lower()
        if lowered.startswith("-") and len(lowered) > 1:
            tokens = TOKEN_RE.findall(lowered[1:])
            if not tokens:
                return None, Diagnostic("INVALID_QUERY",
                                        "exclusion has no searchable term",
                                        field="excluded")
            excluded.extend(tokens)
        else:
            tokens = TOKEN_RE.findall(lowered)
            if not tokens and lowered:
                return None, Diagnostic("INVALID_QUERY",
                                        f"token {segment!r} has no searchable characters",
                                        field="query")
            raw_terms.extend(tokens)
    unique_phrases = list(dict.fromkeys(phrases))
    if len(unique_phrases) > MAX_PHRASES:
        return None, Diagnostic("TOO_MANY_TERMS",
                                f"at most {MAX_PHRASES} phrases are allowed",
                                field="phrases")
    filtered = [term for term in raw_terms if term not in STOPWORDS]
    selected_terms = filtered if filtered else raw_terms
    terms = list(dict.fromkeys(selected_terms))
    exclusions = list(dict.fromkeys(excluded))
    if len(terms) > MAX_TERMS:
        return None, Diagnostic("TOO_MANY_TERMS",
                                f"at most {MAX_TERMS} terms are allowed", field="terms")
    if len(exclusions) > MAX_EXCLUSIONS:
        return None, Diagnostic("TOO_MANY_TERMS",
                                f"at most {MAX_EXCLUSIONS} exclusions are allowed",
                                field="excluded")
    if not terms and not unique_phrases:
        return None, Diagnostic("INVALID_QUERY", "query has no positive terms",
                                field="query")
    return QuerySpec(raw_query, normalized, tuple(terms), tuple(unique_phrases),
                     tuple(exclusions)), None


def _parse_filters(raw: Any) -> tuple[SearchFilters | None, Diagnostic | None]:
    if raw is None:
        return SearchFilters(), None
    if not isinstance(raw, Mapping):
        return None, Diagnostic("INVALID_FILTER", "filters must be a mapping",
                                field="filters")
    allowed = {"tags", "language", "year_min", "year_max", "domain"}
    unknown = sorted(set(raw) - allowed)
    if unknown:
        return None, Diagnostic("INVALID_FILTER",
                                f"unknown filter keys: {', '.join(map(str, unknown))}",
                                field="filters")
    tags: tuple[str, ...] = ()
    if "tags" in raw:
        value = raw["tags"]
        if isinstance(value, (str, bytes)) or not isinstance(value, Sequence):
            return None, Diagnostic("INVALID_FILTER",
                                    "tags filter must be a sequence of strings",
                                    field="tags")
        normalized_tags: list[str] = []
        for tag in value:
            if not isinstance(tag, str) or not TAG_RE.match(tag):
                return None, Diagnostic("INVALID_FILTER",
                                        f"invalid tag filter {tag!r}", field="tags")
            if tag not in normalized_tags:
                normalized_tags.append(tag)
        tags = tuple(normalized_tags)
    language: str | None = None
    if "language" in raw:
        value = raw["language"]
        if not isinstance(value, str) or not LANGUAGE_RE.match(value):
            return None, Diagnostic("INVALID_FILTER",
                                    "language filter is malformed", field="language")
        language = value
    year_min: int | None = None
    year_max: int | None = None
    for key in ("year_min", "year_max"):
        if key in raw:
            value = raw[key]
            if not _is_int(value) or not MIN_YEAR <= value <= MAX_YEAR:
                return None, Diagnostic("INVALID_FILTER",
                                        f"{key} must be between {MIN_YEAR} and {MAX_YEAR}",
                                        field=key)
            if key == "year_min":
                year_min = value
            else:
                year_max = value
    if year_min is not None and year_max is not None and year_min > year_max:
        return None, Diagnostic("INVALID_FILTER",
                                "year_min must not exceed year_max", field="year_min")
    domain: str | None = None
    if "domain" in raw:
        value = raw["domain"]
        if not isinstance(value, str):
            return None, Diagnostic("INVALID_FILTER", "domain filter must be a string",
                                    field="domain")
        normalized_domain = value.lower().strip().rstrip(".")
        if normalized_domain.startswith("www."):
            normalized_domain = normalized_domain[4:]
        if not DOMAIN_RE.match(normalized_domain):
            return None, Diagnostic("INVALID_FILTER", "domain filter is malformed",
                                    field="domain")
        domain = normalized_domain
    return SearchFilters(tags, language, year_min, year_max, domain), None


def _validate_page(limit: Any, offset: Any, max_limit: int) -> tuple[int, int, Diagnostic | None]:
    if not _is_int(limit) or limit < 1:
        return 0, 0, Diagnostic("INVALID_LIMIT",
                                "limit must be a positive integer", field="limit")
    if limit > max_limit:
        return 0, 0, Diagnostic("LIMIT_EXCEEDED",
                                f"limit cannot exceed {max_limit}", field="limit")
    if not _is_int(offset) or offset < 0 or offset > MAX_OFFSET:
        return 0, 0, Diagnostic("INVALID_OFFSET",
                                f"offset must be between 0 and {MAX_OFFSET}",
                                field="offset")
    return limit, offset, None


def _matches_filters(document: SearchDocument, filters: SearchFilters) -> bool:
    if filters.tags and not all(tag in document.tags for tag in filters.tags):
        return False
    if filters.language is not None and document.language != filters.language:
        return False
    if filters.year_min is not None or filters.year_max is not None:
        if document.year is None:
            return False
        if filters.year_min is not None and document.year < filters.year_min:
            return False
        if filters.year_max is not None and document.year > filters.year_max:
            return False
    if filters.domain is not None:
        domain = document.domain
        if domain != filters.domain and not domain.endswith("." + filters.domain):
            return False
    return True


def _saturate(tf: int) -> float:
    return tf / (tf + SATURATION_K) if tf > 0 else 0.0


def _make_snippet(index: SearchIndex, doc: SearchDocument, spec: QuerySpec,
                  width: int) -> str:
    content = doc.content
    if len(content) <= width:
        return " ".join(content.split())
    lowered = index._content_norm[doc.id]
    positions: list[int] = []
    for term in spec.terms:
        found = content.lower().find(term)
        if found >= 0:
            positions.append(found)
    for phrase in spec.phrases:
        found = content.lower().find(phrase)
        if found >= 0:
            positions.append(found)
    first = min(positions) if positions else 0
    start = max(0, first - width // 4)
    end = min(len(content), start + width)
    start = max(0, end - width)
    piece = " ".join(content[start:end].split())
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(content) else ""
    if not piece and lowered:
        piece = " ".join(content[:width].split())
    return prefix + piece + suffix


def _score_document(index: SearchIndex, doc: SearchDocument, spec: QuerySpec,
                    document_count: int) -> tuple[float, tuple[str, ...], int, int, int, float]:
    doc_id = doc.id
    title_counts = index._title_counts[doc_id]
    content_counts = index._content_counts[doc_id]
    tag_counts = index._tag_counts[doc_id]
    matched: list[str] = []
    title_hits = 0
    content_hits = 0
    tag_hits = 0
    score = 0.0
    for term in spec.terms:
        df = len(index._postings_for(term))
        title_tf = title_counts.get(term, 0)
        content_tf = content_counts.get(term, 0)
        tag_tf = tag_counts.get(term, 0)
        if title_tf + content_tf + tag_tf == 0:
            continue
        matched.append(term)
        title_hits += title_tf
        content_hits += content_tf
        tag_hits += tag_tf
        idf = math.log(1.0 + (document_count - df + 0.5) / (df + 0.5))
        score += idf * (TITLE_WEIGHT * _saturate(title_tf)
                        + CONTENT_WEIGHT * _saturate(content_tf)
                        + TAG_WEIGHT * _saturate(tag_tf))
    phrase_boost = 0.0
    title_norm = index._title_norm[doc_id]
    content_norm = index._content_norm[doc_id]
    tag_norm = index._tag_norm[doc_id]
    for phrase in spec.phrases:
        if phrase in title_norm:
            phrase_boost += PHRASE_TITLE_BOOST
        if phrase in content_norm:
            phrase_boost += PHRASE_CONTENT_BOOST
        if phrase in tag_norm:
            phrase_boost += PHRASE_TAG_BOOST
    score += phrase_boost
    if spec.normalized and spec.normalized == title_norm:
        score += EXACT_TITLE_BOOST
    return round(score, 6), tuple(matched), title_hits, content_hits, tag_hits, phrase_boost


def _search_core(index: SearchIndex, spec: QuerySpec, filters: SearchFilters,
                 limit: int, offset: int, snippet_length: int) -> tuple[int, list[RankedItem]]:
    candidates: set[str] = set()
    for term in spec.terms:
        candidates.update(index._postings_for(term))
    excluded_tokens: set[str] = set(spec.excluded)
    scored: list[tuple[float, str]] = []
    for doc_id in sorted(candidates):
        doc = index._documents[doc_id]
        if not _matches_filters(doc, filters):
            continue
        if excluded_tokens and any(
            excluded in index._title_counts[doc_id]
            or excluded in index._content_counts[doc_id]
            or excluded in index._tag_counts[doc_id]
            for excluded in excluded_tokens
        ):
            continue
        score, _, _, _, _, _ = _score_document(index, doc, spec, index.document_count)
        if score <= 0.0:
            continue
        scored.append((score, doc_id))
    scored.sort(key=lambda pair: (-pair[0], pair[1]))
    total_matched = len(scored)
    page = scored[offset:offset + limit]
    items: list[RankedItem] = []
    for position, (score, doc_id) in enumerate(page, start=offset + 1):
        doc = index._documents[doc_id]
        full_score, matched, title_hits, content_hits, tag_hits, boost = _score_document(
            index, doc, spec, index.document_count)
        items.append(RankedItem(
            position, doc_id, doc.title, doc.url, doc.domain, full_score,
            matched, title_hits, content_hits, tag_hits, boost,
            _make_snippet(index, doc, spec, snippet_length)))
    return total_matched, items


class SearchTool:
    """Deterministic offline search facade over one immutable corpus index."""

    def __init__(self, documents: Sequence[SearchDocument] | SearchIndex | None = None, *,
                 max_limit: int = 50, snippet_length: int = 160) -> None:
        if documents is None:
            index = SearchIndex(())
        elif isinstance(documents, SearchIndex):
            index = documents
        else:
            index = SearchIndex(documents)
        if not _is_int(max_limit) or not 1 <= max_limit <= MAX_LIMIT:
            raise ValueError(f"max_limit must be between 1 and {MAX_LIMIT}")
        if not _is_int(snippet_length) \
                or not MIN_SNIPPET_LENGTH <= snippet_length <= MAX_SNIPPET_LENGTH:
            raise ValueError("snippet_length is outside supported bounds")
        self.index = index
        self.max_limit = max_limit
        self.snippet_length = snippet_length

    def _prepare(self, query: Any, filters: Any, limit: Any,
                 offset: Any) -> tuple[QuerySpec | None, SearchFilters | None,
                                       int, int, Diagnostic | None]:
        spec, diagnostic = _parse_query(query)
        if diagnostic is not None:
            return None, None, 0, 0, diagnostic
        parsed_filters, filter_diag = _parse_filters(filters)
        if filter_diag is not None:
            return None, None, 0, 0, filter_diag
        valid_limit, valid_offset, page_diag = _validate_page(limit, offset, self.max_limit)
        if page_diag is not None:
            return None, None, 0, 0, page_diag
        return spec, parsed_filters, valid_limit, valid_offset, None

    def search_index(self, query: str, filters: Any = None, limit: int = 10,
                     offset: int = 0) -> SearchResponse:
        """Search the offline index with deterministic ranking and snippets."""
        spec, parsed_filters, valid_limit, valid_offset, diagnostic = self._prepare(
            query, filters, limit, offset)
        if diagnostic is not None:
            return SearchResponse(False, query=str(query), diagnostics=(diagnostic,))
        assert spec is not None and parsed_filters is not None
        total, results = _search_core(self.index, spec, parsed_filters,
                                      valid_limit, valid_offset, self.snippet_length)
        stats = self.index.stats()
        return SearchResponse(
            True, query=spec.raw, normalized_query=spec.normalized,
            terms=spec.terms, phrases=spec.phrases, excluded=spec.excluded,
            total_matched=total, results=tuple(results), count=len(results),
            limit=valid_limit, offset=valid_offset,
            truncated=valid_offset + len(results) < total,
            index_document_count=stats.document_count,
            index_vocabulary_size=stats.vocabulary_size, diagnostics=())

    def rank_results(self, query: str, filters: Any = None, limit: int = 10,
                     offset: int = 0) -> RankingResult:
        """Return ranked results with explicit scoring breakdown fields."""
        spec, parsed_filters, valid_limit, valid_offset, diagnostic = self._prepare(
            query, filters, limit, offset)
        if diagnostic is not None:
            return RankingResult(False, query=str(query), diagnostics=(diagnostic,))
        assert spec is not None and parsed_filters is not None
        total, results = _search_core(self.index, spec, parsed_filters,
                                      valid_limit, valid_offset, self.snippet_length)
        return RankingResult(
            True, query=spec.raw, normalized_query=spec.normalized,
            total_matched=total, results=tuple(results), count=len(results),
            limit=valid_limit, offset=valid_offset,
            truncated=valid_offset + len(results) < total, diagnostics=())

    def fetch_result(self, document_id: str, max_chars: int | None = None) -> FetchedResult:
        """Fetch a stored document by id with bounded content and checksum."""
        if not isinstance(document_id, str) or not DOCUMENT_ID_RE.match(document_id):
            return FetchedResult(False, document_id=str(document_id), diagnostics=(
                Diagnostic("INVALID_DOCUMENT_ID", "document id has invalid format",
                           field="document_id"),))
        doc = self.index._get(document_id)
        if doc is None:
            return FetchedResult(False, document_id=document_id, diagnostics=(
                Diagnostic("NOT_FOUND", f"document '{document_id}' does not exist",
                           field="document_id", doc_id=document_id),))
        if max_chars is not None:
            if not _is_int(max_chars) or max_chars < 1:
                return FetchedResult(False, document_id=document_id, diagnostics=(
                    Diagnostic("INVALID_ARGUMENT",
                               "max_chars must be a positive integer",
                               field="max_chars", doc_id=document_id),))
            if max_chars > MAX_FETCH_CHARS:
                return FetchedResult(False, document_id=document_id, diagnostics=(
                    Diagnostic("FETCH_LIMIT_EXCEEDED",
                               f"max_chars cannot exceed {MAX_FETCH_CHARS}",
                               field="max_chars", doc_id=document_id),))
            content = doc.content[:max_chars]
        else:
            content = doc.content
        checksum = hashlib.sha256(doc.content.encode("utf-8")).hexdigest()
        return FetchedResult(
            True, document_id=doc.id, title=doc.title, url=doc.url,
            domain=doc.domain, content=content, content_length=len(doc.content),
            returned_chars=len(content), checksum=checksum,
            truncated=len(content) < len(doc.content), tags=doc.tags,
            language=doc.language, year=doc.year, diagnostics=())

    def search_report(self, query: str, filters: Any = None, limit: int = 5,
                      offset: int = 0) -> SearchReport:
        """Build a deterministic report with numbered citations."""
        response = self.search_index(query, filters, limit, offset)
        if not response.ok:
            return SearchReport(False, query=str(query),
                                diagnostics=response.diagnostics)
        citations = tuple(
            Citation(citation_index, item.document_id, item.title, item.url,
                     item.domain, item.snippet, item.score)
            for citation_index, item in enumerate(response.results, start=1))
        terms_text = ", ".join(response.terms) if response.terms else "(none)"
        phrases_text = ", ".join(response.phrases) if response.phrases else "(none)"
        lines = [
            f"Search report for query '{response.query}'.",
            f"Normalized query: {response.normalized_query}",
            f"Terms: {terms_text}; phrases: {phrases_text}",
            f"Matched {response.total_matched} document(s); returning "
            f"{response.count} citation(s) from offset {response.offset} "
            f"with limit {response.limit}.",
        ]
        for citation in citations:
            lines.append(
                f"[{citation.index}] {citation.title} - {citation.domain} - "
                f"score {citation.score:.4f} - {citation.url}")
            lines.append(f"    {citation.snippet}")
        if not citations:
            lines.append("No matching documents were found.")
        return SearchReport(
            True, query=response.query, normalized_query=response.normalized_query,
            generated_from="offline-corpus-v1", summary="\n".join(lines),
            citations=citations, result_count=len(citations),
            total_matched=response.total_matched, diagnostics=())


def _require_tool(tool: Any) -> SearchTool:
    if not isinstance(tool, SearchTool):
        raise TypeError("tool must be a SearchTool")
    return tool


def search_index(tool: SearchTool, query: str, filters: Any = None,
                 limit: int = 10, offset: int = 0) -> SearchResponse:
    """Module-level capability for paginated offline index search."""
    return _require_tool(tool).search_index(query, filters, limit, offset)


def fetch_result(tool: SearchTool, document_id: str,
                 max_chars: int | None = None) -> FetchedResult:
    """Module-level capability for idempotent stored document fetch."""
    return _require_tool(tool).fetch_result(document_id, max_chars)


def rank_results(tool: SearchTool, query: str, filters: Any = None,
                 limit: int = 10, offset: int = 0) -> RankingResult:
    """Module-level capability for ranked results with score breakdown."""
    return _require_tool(tool).rank_results(query, filters, limit, offset)


def search_report(tool: SearchTool, query: str, filters: Any = None,
                  limit: int = 5, offset: int = 0) -> SearchReport:
    """Module-level capability for deterministic citation reports."""
    return _require_tool(tool).search_report(query, filters, limit, offset)
```

## Tests

### Input

```yaml
query: "vector index"
documents: docs with titles, content, tags, language, year, and https URLs
```

### Expected

```yaml
ok: true
normalized_query: "vector index"
terms: ["vector", "index"]
```

```python
def make_search_tool(max_limit=10, snippet_length=120):
    documents = [
        SearchDocument(
            "doc-vector-guide", "Vector Index Guide",
            "https://docs.example.com/vector-guide",
            "A vector index stores embeddings for fast similarity search "
            "and recall checks.",
            ("guide", "vectors", "vector"), "en", 2024),
        SearchDocument(
            "doc-vector-old", "Legacy Vector Notes",
            "https://legacy.example.com/vector-notes",
            "This legacy vector index uses older storage. Vector recall is low.",
            ("guide", "legacy"), "en", 2020),
        SearchDocument(
            "doc-cooking", "Cooking Pasta",
            "https://www.example.org/cooking",
            "Boil water, add pasta, and simmer. Token budgets do not apply here.",
            ("food",), "en", 2022),
        SearchDocument(
            "doc-search-intro", "Introduction to Search",
            "https://docs.example.com/search-intro",
            "An inverted index maps terms to documents. Ranked retrieval needs scoring.",
            ("guide", "search"), "en", 2023),
        SearchDocument(
            "doc-deutsch", "Suchindex Grundlagen",
            "https://de.example.com/suchindex",
            "Ein Index beschleunigt die Suche nach Dokumenten und Daten.",
            ("guide",), "de", None),
    ]
    return SearchTool(documents, max_limit=max_limit, snippet_length=snippet_length)


def expect_search_error(call, code):
    try:
        call()
    except SearchError as exc:
        assert exc.code == code, f"expected {code}, got {exc.code}"
        return
    raise AssertionError(f"expected SearchError {code}")


def test_search_index_normalization_snippet_and_repeatability():
    tool = make_search_tool()
    result = search_index(tool, "  Vector   Index ")
    assert result.ok is True
    assert result.normalized_query == "vector index"
    assert result.terms == ("vector", "index")
    assert result.phrases == () and result.excluded == ()
    assert result.total_matched == 4
    assert result.count == 4
    assert [item.document_id for item in result.results[:2]] == [
        "doc-vector-guide", "doc-vector-old"]
    assert [item.rank for item in result.results] == [1, 2, 3, 4]
    assert result.results[0].score > result.results[1].score > 0
    assert "vector" in result.results[0].snippet.lower()
    assert len(result.results[0].snippet) <= 130
    assert result.index_document_count == 5
    assert result.index_vocabulary_size > 10
    again = search_index(tool, "  Vector   Index ")
    assert again == result


def test_ranking_title_boost_phrase_and_exclusions():
    tool = make_search_tool()
    ranked = rank_results(tool, "vector")
    assert ranked.ok is True
    assert [item.document_id for item in ranked.results] == [
        "doc-vector-guide", "doc-vector-old"]
    top = ranked.results[0]
    assert top.title_hits >= 1 and top.content_hits >= 1 and top.tag_hits >= 1
    assert top.matched_terms == ("vector",)
    assert ranked.results[1].tag_hits == 0 and ranked.results[1].content_hits >= 1
    phrase = rank_results(tool, '"vector index"')
    assert phrase.results[0].document_id == "doc-vector-guide"
    assert phrase.results[0].phrase_boost >= 4.0
    assert phrase.results[0].phrase_boost > phrase.results[1].phrase_boost
    no_guide = search_index(tool, "vector -legacy")
    assert no_guide.ok is True
    assert [item.document_id for item in no_guide.results] == [
        "doc-vector-guide"]
    exact = rank_results(tool, "Vector Index Guide")
    assert exact.results[0].document_id == "doc-vector-guide"
    stop = search_index(tool, "the vector")
    assert stop.terms == ("vector",)
    only_stop = search_index(tool, "the")
    assert only_stop.ok is True and only_stop.terms == ("the",)


def test_filters_tags_language_year_and_domain():
    tool = make_search_tool()
    tagged = search_index(tool, "index", {"tags": ["guide", "search"]})
    assert tagged.ok is True
    assert [item.document_id for item in tagged.results] == ["doc-search-intro"]
    german = search_index(tool, "index", {"language": "de"})
    assert [item.document_id for item in german.results] == ["doc-deutsch"]
    recent = search_index(tool, "index", {"year_min": 2023, "year_max": 2024})
    assert {item.document_id for item in recent.results} == {
        "doc-vector-guide", "doc-search-intro"}
    subdomain = search_index(tool, "vector", {"domain": "docs.example.com"})
    assert {item.document_id for item in subdomain.results} == {"doc-vector-guide"}
    www_domain = search_index(tool, "pasta", {"domain": "example.org"})
    assert [item.document_id for item in www_domain.results] == ["doc-cooking"]
    combined = search_index(tool, "vector",
                            {"tags": ["guide"], "language": "en", "year_min": 2021})
    assert [item.document_id for item in combined.results] == ["doc-vector-guide"]
    for bad in (
        {"unknown": 1}, {"tags": "guide"}, {"tags": ["Bad Tag"]},
        {"language": "e"}, {"year_min": 1800}, {"year_min": 2024, "year_max": 2020},
        {"domain": "not a domain"}, "not-a-mapping",
    ):
        result = search_index(tool, "vector", bad)
        assert result.ok is False, bad
        assert result.diagnostics[0].code == "INVALID_FILTER"


def test_query_validation_and_page_validation():
    tool = make_search_tool(max_limit=5)
    for bad, code in (
        ("", "EMPTY_QUERY"), ("   ", "EMPTY_QUERY"),
        ('"unbalanced', "UNBALANCED_QUOTE"),
        ("x" * 300, "QUERY_TOO_LONG"),
        ("bad\x00query", "INVALID_QUERY"),
        ("!!!", "INVALID_QUERY"),
        (" ".join(f"t{i}" for i in range(30)), "TOO_MANY_TERMS"),
        ('"' + "a" * 300 + '"', "QUERY_TOO_LONG"),
    ):
        result = search_index(tool, bad)
        assert result.ok is False, bad
        assert result.diagnostics[0].code == code, (bad, result.diagnostics[0].code)
    too_many_excluded = "vector " + " ".join(f"-x{i}" for i in range(20))
    assert search_index(tool, too_many_excluded).diagnostics[0].code == "TOO_MANY_TERMS"
    too_many_phrases = "vector " + " ".join(f'"p{i}"' for i in range(9))
    assert search_index(tool, too_many_phrases).diagnostics[0].code == "TOO_MANY_TERMS"
    assert search_index(tool, "vector", limit=0).diagnostics[0].code == "INVALID_LIMIT"
    assert search_index(tool, "vector", limit=6).diagnostics[0].code == "LIMIT_EXCEEDED"
    assert search_index(tool, "vector", limit=True).diagnostics[0].code == "INVALID_LIMIT"
    assert search_index(tool, "vector", limit=1, offset=-1).diagnostics[0].code == "INVALID_OFFSET"
    assert search_index(tool, "vector", limit=1, offset=1001).diagnostics[0].code == "INVALID_OFFSET"
    assert search_index(tool, 123).diagnostics[0].code == "INVALID_QUERY"


def test_pagination_truncation_and_empty_results():
    tool = make_search_tool()
    all_hits = search_index(tool, "vector", limit=5)
    assert all_hits.count == 2 and all_hits.truncated is False
    page = search_index(tool, "vector", limit=1)
    assert page.ok is True and page.count == 1 and page.total_matched == 2
    assert page.truncated is True and page.results[0].rank == 1
    last = search_index(tool, "vector", limit=1, offset=1)
    assert last.count == 1 and last.truncated is False
    assert last.results[0].rank == 2
    assert last.results[0].document_id == all_hits.results[1].document_id
    beyond = search_index(tool, "vector", offset=10)
    assert beyond.ok is True and beyond.count == 0 and beyond.total_matched == 2
    missing = search_index(tool, "nonexistentterm")
    assert missing.ok is True and missing.total_matched == 0 and missing.results == ()
    assert missing.truncated is False


def test_fetch_result_checksum_cap_and_errors():
    tool = make_search_tool()
    fetched = fetch_result(tool, "doc-vector-guide")
    assert fetched.ok is True
    assert fetched.document_id == "doc-vector-guide"
    assert fetched.title == "Vector Index Guide"
    assert fetched.domain == "docs.example.com"
    assert fetched.content_length == len(fetched.content)
    assert fetched.returned_chars == fetched.content_length
    assert fetched.truncated is False
    assert len(fetched.checksum) == 64
    capped = fetch_result(tool, "doc-vector-guide", max_chars=12)
    assert capped.ok is True and len(capped.content) == 12
    assert capped.returned_chars == 12 and capped.content_length == fetched.content_length
    assert capped.truncated is True and capped.checksum == fetched.checksum
    assert fetch_result(tool, "doc-vector-guide", 12) == capped
    assert fetch_result(tool, "Bad ID").diagnostics[0].code == "INVALID_DOCUMENT_ID"
    assert fetch_result(tool, "missing-doc").diagnostics[0].code == "NOT_FOUND"
    assert fetch_result(tool, "doc-cooking", 0).diagnostics[0].code == "INVALID_ARGUMENT"
    assert fetch_result(tool, "doc-cooking", True).diagnostics[0].code == "INVALID_ARGUMENT"
    assert fetch_result(tool, "doc-cooking", 10001).diagnostics[0].code == "FETCH_LIMIT_EXCEEDED"


def test_search_report_citations_and_failure():
    tool = make_search_tool(max_limit=5)
    report_tool = SearchTool(tool.index, max_limit=10)
    report = search_report(report_tool, "vector index", limit=2)
    assert report.ok is True
    assert report.generated_from == "offline-corpus-v1"
    assert report.result_count == 2 and report.total_matched == 4
    assert [cite.index for cite in report.citations] == [1, 2]
    assert report.citations[0].document_id == "doc-vector-guide"
    assert report.citations[0].url.startswith("https://docs.example.com/")
    assert "vector index" in report.summary
    assert "Vector Index Guide" in report.summary
    assert "[1]" in report.summary and "[2]" in report.summary
    none_report = search_report(report_tool, "no_such_term")
    assert none_report.ok is True and none_report.citations == ()
    assert "No matching documents" in none_report.summary
    bad_report = search_report(report_tool, "", limit=2)
    assert bad_report.ok is False
    assert bad_report.diagnostics[0].code == "EMPTY_QUERY"
    bad_limit = search_report(report_tool, "vector", limit=11)
    assert bad_limit.ok is False and bad_limit.diagnostics[0].code == "LIMIT_EXCEEDED"


def test_corpus_validation_index_stats_and_constructor_guards():
    expect_search_error(lambda: SearchIndex([
        SearchDocument("dup", "A", "https://a.example.com/x", "one"),
        SearchDocument("dup", "B", "https://b.example.com/y", "two"),
    ]), "DUPLICATE_DOCUMENT_ID")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("Bad_ID", "A", "https://a.example.com/x", "one")]),
        "INVALID_DOCUMENT_ID")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "A", "ftp://a.example.com/x", "one")]),
        "INVALID_URL")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "A", "https://user:pw@a.example.com/x", "one")]),
        "INVALID_URL")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "  ", "https://a.example.com/x", "one")]),
        "INVALID_TITLE")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "A", "https://a.example.com/x", "one",
                       ("Bad Tag",))]), "INVALID_TAGS")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "A", "https://a.example.com/x", "one",
                       (), "english")]), "INVALID_LANGUAGE")
    expect_search_error(lambda: SearchIndex([
        SearchDocument("good", "A", "https://a.example.com/x", "one",
                       (), "en", 1800)]), "INVALID_YEAR")
    expect_search_error(lambda: SearchIndex(["not-a-document"]), "INVALID_DOCUMENT")
    index = SearchIndex([
        SearchDocument("b", "Beta", "https://www.example.com/b", "alpha beta gamma",
                       ("tag",), "en", 2024),
        SearchDocument("a", "Alpha", "https://example.com/a", "beta"),
    ])
    stats = index.stats()
    assert stats.document_count == 2
    assert stats.vocabulary_size >= 4
    assert stats.posting_count >= stats.vocabulary_size
    assert [doc.id for doc in index.documents] == ["a", "b"]
    assert index.documents[0].domain == "example.com"
    assert index.documents[1].domain == "example.com"
    empty_tool = SearchTool()
    empty_result = search_index(empty_tool, "anything")
    assert empty_result.ok is True and empty_result.total_matched == 0
    for bad_max in (0, 101):
        try:
            SearchTool([], max_limit=bad_max)
        except ValueError:
            pass
        else:
            raise AssertionError("expected ValueError")
    try:
        SearchTool([], snippet_length=10)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
    try:
        search_index(object(), "query")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
```

## Examples

### Basic index search with normalized query and snippet

```python
search_demo_docs = [
    SearchDocument(
        "search-demo-1", "Offline Search Design",
        "https://docs.example.com/offline-search",
        "Offline search relies on an inverted index, deterministic scoring, "
        "and bounded snippets for agent grounding.",
        ("search", "design"), "en", 2025),
    SearchDocument(
        "search-demo-2", "Agent Grounding Notes",
        "https://notes.example.com/grounding",
        "Citations from search results keep agent answers grounded and auditable.",
        ("agent",), "en", 2024),
]
search_demo_tool = SearchTool(search_demo_docs, max_limit=10, snippet_length=90)
search_demo_result = search_demo_tool.search_index("  Offline   Search ")
print("normalized:", search_demo_result.normalized_query)
print("terms:", search_demo_result.terms)
for search_demo_item in search_demo_result.results:
    print(search_demo_item.rank, search_demo_item.document_id,
          search_demo_item.score, search_demo_item.snippet)
```

### Filtered ranking with breakdown and report citations

```python
search_demo_ranked = search_demo_tool.rank_results(
    "search index", {"tags": ["search"]}, limit=2)
for search_demo_item in search_demo_ranked.results:
    print("breakdown:", search_demo_item.document_id, search_demo_item.title_hits,
          search_demo_item.content_hits, search_demo_item.tag_hits)
search_demo_report = search_demo_tool.search_report("grounding citations", limit=2)
print(search_demo_report.generated_from, search_demo_report.result_count)
print(search_demo_report.summary)
```

### Fetch result, truncation, and diagnostics

```python
search_demo_fetched = search_demo_tool.fetch_result("search-demo-1", max_chars=40)
print("fetch:", search_demo_fetched.ok, search_demo_fetched.returned_chars,
      search_demo_fetched.truncated, search_demo_fetched.checksum[:12])
search_demo_missing = search_demo_tool.fetch_result("missing-doc")
print("missing:", search_demo_missing.ok,
      search_demo_missing.diagnostics[0].code)
search_demo_bad = search_demo_tool.search_index("search", limit=99)
print("bad limit:", search_demo_bad.ok,
      search_demo_bad.diagnostics[0].code)
search_demo_index_stats = search_demo_tool.index.stats()
print("index:", search_demo_index_stats)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-search-tool`, four declared capabilities, version `2.0.0` |
| Offline corpus index | Conformant | `SearchIndex` postings, per-field counts, stats tested |
| Query normalization | Conformant | Lowercasing, whitespace collapse, stopword fallback, terms tested |
| Phrases and exclusions | Conformant | Quoted phrase boost and `-term` removal tested |
| Structured filters | Conformant | Tags, language, inclusive years, domain subdomains, invalid filters tested |
| Deterministic ranking | Conformant | Weighted IDF saturation, phrase boost, exact title boost, stable id tie-break |
| Snippets and pagination | Conformant | Bounded snippets, rank offsets, truncation, empty pages tested |
| Fetch result | Conformant | Full content, capped content, full checksum, idempotency, errors tested |
| Search report | Conformant | `offline-corpus-v1`, numbered citations, summary, empty and error reports tested |
| No external side effects | Conformant | Pure in-memory index; no network, filesystem, clock, or randomness |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Query empty, non-string, control characters, or punctuation only | `ok=False` with `EMPTY_QUERY` or `INVALID_QUERY` | Supply printable search text with at least one term or phrase |
| Query exceeds length, term, exclusion, or phrase limits | `ok=False` with `QUERY_TOO_LONG` or `TOO_MANY_TERMS` | Shorten query or split into multiple searches |
| Unmatched quote character | `ok=False` with `UNBALANCED_QUOTE` | Close every quoted phrase |
| Unknown filter key or malformed filter value | `ok=False` with `INVALID_FILTER` | Use only documented keys and valid ranges |
| Limit non-positive, non-integer, or above `max_limit` | `ok=False` with `INVALID_LIMIT` or `LIMIT_EXCEEDED` | Choose a limit from 1 through tool maximum |
| Offset negative or beyond cap | `ok=False` with `INVALID_OFFSET` | Use an offset from 0 through 1,000 |
| No documents match terms, exclusions, or filters | `ok=True`, zero results, `total_matched=0`, empty report note | Broaden terms or relax filters |
| Page offset beyond match count | `ok=True`, empty page, accurate `total_matched` | Reduce offset or return to page one |
| Document id malformed or unknown | `ok=False` with `INVALID_DOCUMENT_ID` or `NOT_FOUND` | Use ids from search results |
| Fetch `max_chars` non-positive or above cap | `ok=False` with `INVALID_ARGUMENT` or `FETCH_LIMIT_EXCEEDED` | Choose 1 through 10,000 characters |
| Corpus has duplicate ids or malformed document fields | Setup raises `SearchError` with stable code and doc id | Fix or remove the invalid source record |
| Tool constructor limit or snippet length invalid | Raises `ValueError` | Use documented integer bounds |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Document | `SearchDocument(id, title, url, content, tags=(), language="en", year=None)` | Frozen document record |
| Index | `SearchIndex(documents)` | Immutable inverted index with `stats()` |
| Tool | `SearchTool(documents=None, *, max_limit=50, snippet_length=160)` | Search facade |
| `search_index` | `search_index(tool, query, filters=None, limit=10, offset=0)` | `SearchResponse` |
| `fetch_result` | `fetch_result(tool, document_id, max_chars=None)` | `FetchedResult` |
| `rank_results` | `rank_results(tool, query, filters=None, limit=10, offset=0)` | `RankingResult` |
| `search_report` | `search_report(tool, query, filters=None, limit=5, offset=0)` | `SearchReport` |
| `SearchError` | `SearchError(code, message, doc_id="", field="document")` | Setup exception with `diagnostic()` |

## Related Modules

- [Tool System](../system.mam) — composition root for this example folder
- [Scoped File Read Tool](./file-read-tool.mam) — sibling search capability over scoped files
- [SQL Query Tool](./sql-query-tool.mam) — sibling deterministic structured query tool
- [Rate-Limited HTTP Fetcher](./tool.mam) — sibling network-capability pattern with injected transport

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Tool templates](../../../../modules/templates/tool/)
- [BM25 ranking overview](https://en.wikipedia.org/wiki/Okapi_BM25)
- [Python `hashlib` documentation](https://docs.python.org/3/library/hashlib.html)
