---
# MAM Metadata
id: knowledge-graph
name: Knowledge Graph Builder
version: 2.0.0
type: workflow

author: MAM Team

description: >
  A multi step workflow that ingests text, extracts entities and relationships,
  builds a knowledge graph, and supports natural language queries.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - knowledge-graph
  - workflow
  - nlp
  - entity-extraction
  - advanced

dependencies:
  - name: content-pipeline
    version: ">=1.0.0"

capabilities:
  - ingest
  - extract-entities
  - build-graph
  - query
  - respond

permissions:
  filesystem:
    - read
  python:
    - sandbox
---

# Knowledge Graph Builder

## Purpose

A deterministic, offline workflow that turns raw unstructured text into a
queryable knowledge graph. The pipeline is split into five explicit stages:
ingestion normalizes and segments text, extraction identifies entity mentions
and relations with rule-based patterns, graph construction deduplicates
entities and edges into indexed nodes and relationships, query resolves
entities and traverses the graph, and respond renders a structured answer for
the caller.

The implementation is pure Python 3.12 using only the standard library. It
performs no network access and no filesystem writes. All outputs are plain
dictionaries or dataclasses serializable to JSON-compatible structures, and
every stage is deterministic for identical input: the same text always yields
the same node ids, edge ids, diagnostics, traversal order, and answer text.

The graph model supports canonical entity keys, alias indexes, outgoing and
incoming edge indexes, kind indexes, breadth-first traversal, shortest paths,
serialization round-trips, and actionable diagnostics for empty input, missing
entities, ambiguous queries, and duplicate merges.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Raw text to process; normalized before extraction |
| query_name | string | No | Entity name, alias, or node id to look up after building the graph |
| max_depth | int | No | Maximum traversal depth for query expansion (0-5, default 2) |
| relation | string | No | Optional relation predicate filter for query traversal |
| chunk_size | int | No | Optional character budget per ingest chunk (default 1000) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| entity_count | int | Number of deduplicated entity nodes in the graph |
| relationship_count | int | Number of deduplicated relationship edges in the graph |
| entities | list | Entity records with `id`, `name`, `kind`, aliases and mention statistics |
| relationships | list | Edge records with source, predicate, target, confidence and evidence |
| document | object | Ingestion statistics: sentences, paragraphs, tokens, chunks |
| query_result | object | Structured query response plus rendered `answer` when `query_name` is supplied |
| diagnostics | list | Deterministic diagnostic records with `code`, `severity` and `message` |

## Capabilities

### ingest

Normalize raw text into a clean document model. Collapses whitespace, maps
typographic quotes and dashes to ASCII equivalents, preserves paragraph
boundaries, splits sentences with abbreviation-aware boundaries, tokenizes
words, and packs sentences into chunks without splitting a sentence unless it
exceeds the chunk budget on its own.

### extract-entities

Detect named entity mentions with deterministic capitalization and suffix
rules, classify them as person, organization, location, or generic entity,
extract curated and fallback relations from the text between adjacent
mentions, apply passive-voice reversal, propagate coordinated subjects, and
merge mentions that share a canonical entity key. Emits one candidate entity
per canonical key with merged aliases and sentence references.

### build-graph

Construct an indexed `KnowledgeGraph` from raw text, an ingested document, or
an extraction result. Entities are deduplicated by canonical key (including
organization suffix normalization such as `Corp` to `Corporation`), edges are
merged by `(source, predicate, target)`, confidence is retained as the maximum
observed value, support counts accumulate, and evidence sentence indices are
unioned. Unresolved relation endpoints are added as implicit entities with a
diagnostic instead of silently dropping data.

### query

Resolve an entity by node id, canonical key, alias, or unique substring match,
collect incident relationships, summarize neighbors, and optionally traverse
the graph to a bounded depth with an optional relation filter and direction
(`out`, `in`, or `both`). Ambiguous and missing lookups return structured
diagnostics and candidate lists rather than raising.

### respond

Format the structured query result into a stable human-readable answer. The
response includes the entity summary, the number of relationships, and a
deterministic clause list; missing entities produce an explicit not-found
message. The structured fields from `query` are preserved alongside `answer`.

## Rules

- Operate only on the provided text and never perform network or write access.
- Normalize text before segmentation and never mutate caller-owned inputs.
- Deduplicate entities by canonical key and merge duplicate relationships.
- Preserve deterministic ordering for entities, edges, indexes, diagnostics,
  traversals, and rendered answers.
- Validate types, bounds, and graph structure at every public entry point and
  raise `InputValidationError` for invalid input.
- Reject empty or whitespace-only text with a clear validation error.
- Never invent relationships that are not supported by an extracted pattern.
- Keep diagnostics explicit: missing or ambiguous queries are reported, not
  silently converted into empty successful results.
- Treat confidence as a bounded value in the closed interval `[0.0, 1.0]`.
- Serialize only JSON-compatible primitives from public result dictionaries.

## Workflow Definition

module KnowledgeGraphPipeline

type:
    workflow

steps:
    - Ingest
    - ExtractEntities
    - BuildGraph
    - Query
    - Respond

## Step: Ingest

module Ingest

type:
    tool

provider:
    python

capabilities:
    - read
    - normalize
    - chunk

## Step: ExtractEntities

module ExtractEntities

type:
    tool

provider:
    python

capabilities:
    - named-entity-recognition
    - relation-detection

## Step: BuildGraph

module BuildGraph

type:
    tool

provider:
    python

capabilities:
    - create-nodes
    - create-edges
    - deduplicate

## Step: Query

module Query

type:
    tool

provider:
    python

capabilities:
    - search
    - traverse
    - filter

## Step: Respond

module Respond

type:
    tool

provider:
    python

capabilities:
    - format
    - summarize

## Memory: KnowledgeMemory

module KnowledgeMemory

type:
    memory

format:
    vector

backend:
    sqlite

scope:
    workspace

ttl:
    24h

## Policy: ReadOnlyPolicy

module ReadOnlyPolicy

type:
    policy

allow:
    - python
    - knowledge-query

deny:
    - shell.rm
    - filesystem.write

permissions:
    filesystem: read
    python: sandbox

## Workflow

```mermaid
flowchart TD
    Text[Raw Text] --> Ingest
    Ingest --> Extract[Extract Entities]
    Extract --> Build[Build Graph]
    Build --> Query
    Query --> Respond
    Respond --> Result[Query Result]
```

## Python

```python
"""Deterministic knowledge graph builder and query engine."""

from __future__ import annotations

from dataclasses import dataclass, field
import re
import unicodedata
from typing import Any, Iterable

MAX_INPUT_CHARS = 1_000_000
MAX_CHUNK_SIZE = 100_000
MAX_QUERY_DEPTH = 5

KIND_PRIORITY = {
    "person": 0,
    "organization": 1,
    "location": 2,
    "date": 3,
    "entity": 4,
}


class KnowledgeGraphError(ValueError):
    """Base error for knowledge graph operations."""


class InputValidationError(KnowledgeGraphError):
    """Raised when text, query, or graph input is invalid."""


_QUOTE_MAP = str.maketrans({
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u00a0": " ",
})
_SPACE_RE = re.compile(r"\s+")
_WORD_RE = re.compile(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)?")
_TOKEN_RE = re.compile(r"[a-z0-9]+(?:['’][a-z0-9]+)?")
_ENTITY_RE = re.compile(
    r"(?<![A-Za-z0-9])("
    r"(?:(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr)\.|[A-Z]\.|[A-Z][A-Za-z0-9'’-]*)"
    r"(?:(?:\s+(?:of|de|del|van|von|da|la|le|du|the)\s+|\s+)"
    r"(?:(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr)\.|[A-Z]\.|[A-Z][A-Za-z0-9'’-]*))*"
    r")"
)
_SENTENCE_START_STOPWORDS = {
    "a", "an", "and", "after", "although", "as", "at", "because", "before",
    "but", "by", "for", "from", "he", "her", "here", "his", "however", "i",
    "if", "in", "into", "is", "it", "its", "meanwhile", "my", "of", "on",
    "or", "our", "she", "since", "so", "that", "the", "their", "then",
    "there", "these", "they", "this", "those", "though", "to", "was", "we",
    "when", "where", "while", "with", "you", "your",
}
_HONORIFICS = {"mr", "mrs", "ms", "dr", "prof", "sr", "jr", "sir", "lady"}
_ARTICLES = {"the", "a", "an"}
_ABBREVIATIONS = {
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "no", "fig",
    "e.g", "i.e", "u.s", "u.k",
}
_ORG_SUFFIXES = {
    "corp", "corporation", "inc", "incorporated", "ltd", "limited", "llc",
    "llp", "company", "co", "group", "labs", "lab", "university", "institute",
    "bank", "foundation", "association", "agency", "department", "ministry",
    "systems", "technologies", "technology", "solutions", "enterprises",
    "holdings", "partners", "studio", "studios", "press", "times", "news",
    "airlines", "motors", "energy", "health", "hospital", "school", "college",
    "council", "committee", "center", "centre", "network", "networks",
    "services", "industries", "works", "ventures", "capital", "media",
}
_LOCATION_SUFFIXES = {
    "city", "state", "country", "province", "region", "county", "district",
    "river", "mount", "lake", "street", "avenue", "road", "park", "valley",
    "island", "peninsula", "republic", "kingdom", "bay", "coast",
}
_KNOWN_LOCATIONS = {
    "africa", "america", "asia", "australia", "berlin", "boston", "brazil",
    "california", "canada", "chicago", "china", "europe", "france",
    "germany", "india", "japan", "london", "los angeles", "madrid",
    "new york", "paris", "rome", "san francisco", "seattle", "spain",
    "texas", "tokyo", "united kingdom", "united states", "washington",
}
_ORG_CANONICAL_SUFFIX = {
    "corp": "corporation",
    "inc": "incorporated",
    "ltd": "limited",
    "co": "company",
}
_KIND_HINT_WEIGHTS = {"person": 1.0, "organization": 1.0, "location": 1.0}


@dataclass(slots=True)
class Entity:
    """A deduplicated entity node in the knowledge graph."""

    id: str
    name: str
    kind: str = "entity"
    aliases: list[str] = field(default_factory=list)
    mention_count: int = 1
    sentence_indices: list[int] = field(default_factory=list)
    confidence: float = 0.6

    def to_dict(self) -> dict[str, Any]:
        """Serialize the entity to a JSON-compatible dictionary."""
        return {
            "id": self.id,
            "name": self.name,
            "kind": self.kind,
            "aliases": list(self.aliases),
            "mention_count": self.mention_count,
            "sentence_indices": list(self.sentence_indices),
            "confidence": round(self.confidence, 4),
        }


@dataclass(slots=True)
class Edge:
    """A deduplicated relation edge between two entity nodes."""

    id: str
    source: str
    predicate: str
    target: str
    confidence: float = 0.6
    support_count: int = 1
    sentence_indices: list[int] = field(default_factory=list)

    @property
    def weight(self) -> float:
        """Return a bounded support-weighted confidence score."""
        return round(min(1.0, self.confidence + 0.05 * (self.support_count - 1)), 4)


@dataclass(slots=True)
class _Mention:
    """An entity mention located in one sentence."""

    name: str
    key: str
    sentence_index: int
    start: int
    end: int
    structural_kind: str
    confidence: float
    order: int


@dataclass(frozen=True, slots=True)
class _RelationCue:
    """A compiled relation cue with direction and entity-kind hints."""

    pattern: re.Pattern[str]
    predicate: str
    confidence: float
    reverse: bool
    subject_kind: str | None = None
    object_kind: str | None = None


def _diagnostic(code: str, severity: str, message: str) -> dict[str, str]:
    """Create a diagnostic record."""
    return {"code": code, "severity": severity, "message": message}


def normalize_text(text: str) -> str:
    """Normalize whitespace, quotes and paragraph layout deterministically."""
    if not isinstance(text, str):
        raise InputValidationError("text must be a string")
    cleaned = unicodedata.normalize("NFKC", text).translate(_QUOTE_MAP)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    paragraphs: list[str] = []
    current: list[str] = []
    for raw_line in cleaned.split("\n"):
        line = _SPACE_RE.sub(" ", raw_line).strip()
        if line:
            current.append(line)
        elif current:
            paragraphs.append(" ".join(current))
            current = []
    if current:
        paragraphs.append(" ".join(current))
    return "\n\n".join(paragraphs).strip()


def _split_sentences(paragraph: str) -> list[str]:
    """Split a paragraph into sentences with abbreviation-aware boundaries."""
    sentences: list[str] = []
    start = 0
    index = 0
    length = len(paragraph)
    while index < length:
        char = paragraph[index]
        if char not in ".!?":
            index += 1
            continue
        cursor = index + 1
        while cursor < length and paragraph[cursor] in ".!?\"'":
            cursor += 1
        if cursor >= length:
            candidate = paragraph[start:cursor].strip()
            if candidate:
                sentences.append(candidate)
            return sentences
        if not paragraph[cursor].isspace():
            index = cursor
            continue
        token_source = paragraph[start:index + 1].lstrip("\"'(").rstrip()
        token = token_source.split()[-1].rstrip(".!?\"'").lower() if token_source else ""
        is_abbreviation = char == "." and (
            token in _ABBREVIATIONS or (len(token) == 1 and token.isalpha())
        )
        next_non_space = cursor
        while next_non_space < length and paragraph[next_non_space].isspace():
            next_non_space += 1
        next_char = paragraph[next_non_space] if next_non_space < length else ""
        if not is_abbreviation and (
            next_char.isupper() or next_char.isdigit() or next_char in "\"'"
        ):
            candidate = paragraph[start:index + 1].strip()
            if candidate:
                sentences.append(candidate)
            start = next_non_space
            index = next_non_space
            continue
        index = cursor
    tail = paragraph[start:].strip()
    if tail:
        sentences.append(tail)
    return sentences


def _build_chunks(
    sentences: list[str], chunk_size: int
) -> list[dict[str, Any]]:
    """Pack sentences into character-budget chunks without splitting normally."""
    chunks: list[dict[str, Any]] = []
    current: list[str] = []
    current_start = 0
    current_length = 0
    for index, sentence in enumerate(sentences):
        projected = len(sentence) + (1 if current else 0)
        if current and current_length + projected > chunk_size:
            chunks.append({
                "index": len(chunks),
                "text": " ".join(current),
                "sentence_start": current_start,
                "sentence_end": index - 1,
            })
            current = []
            current_length = 0
            current_start = index
        if len(sentence) > chunk_size:
            if current:
                chunks.append({
                    "index": len(chunks),
                    "text": " ".join(current),
                    "sentence_start": current_start,
                    "sentence_end": index - 1,
                })
                current = []
                current_length = 0
            offset = 0
            while offset < len(sentence):
                part = sentence[offset:offset + chunk_size].strip()
                if part:
                    chunks.append({
                        "index": len(chunks),
                        "text": part,
                        "sentence_start": index,
                        "sentence_end": index,
                    })
                offset += chunk_size
            current_start = index + 1
            continue
        if not current:
            current_start = index
        current.append(sentence)
        current_length = len(" ".join(current))
    if current:
        chunks.append({
            "index": len(chunks),
            "text": " ".join(current),
            "sentence_start": current_start,
            "sentence_end": len(sentences) - 1,
        })
    return chunks


def ingest(text: str, *, chunk_size: int = 1000) -> dict[str, Any]:
    """Normalize raw text and return sentences, tokens, chunks and statistics."""
    if not isinstance(text, str):
        raise InputValidationError("text must be a string")
    if (
        isinstance(chunk_size, bool)
        or not isinstance(chunk_size, int)
        or not 1 <= chunk_size <= MAX_CHUNK_SIZE
    ):
        raise InputValidationError(
            f"chunk_size must be an integer between 1 and {MAX_CHUNK_SIZE}"
        )
    normalized = normalize_text(text)
    if not normalized:
        raise InputValidationError("text must contain at least one non-whitespace character")
    if len(normalized) > MAX_INPUT_CHARS:
        raise InputValidationError(
            f"text exceeds the maximum length of {MAX_INPUT_CHARS} characters"
        )
    paragraphs = normalized.split("\n\n") if normalized else []
    sentences: list[str] = []
    for paragraph in paragraphs:
        sentences.extend(_split_sentences(paragraph))
    words = _WORD_RE.findall(normalized)
    tokens = [word.lower() for word in words]
    chunks = _build_chunks(sentences, chunk_size)
    diagnostics: list[dict[str, str]] = []
    if len(sentences) <= 1:
        diagnostics.append(_diagnostic(
            "KG_SINGLE_SENTENCE",
            "info",
            "The input contains a single sentence; relation extraction has limited context.",
        ))
    return {
        "text": normalized,
        "paragraphs": paragraphs,
        "sentences": sentences,
        "words": words,
        "tokens": tokens,
        "chunks": chunks,
        "stats": {
            "char_count": len(normalized),
            "word_count": len(words),
            "sentence_count": len(sentences),
            "paragraph_count": len(paragraphs),
            "chunk_count": len(chunks),
        },
        "diagnostics": diagnostics,
    }


def _clean_entity_name(raw: str) -> tuple[str, str | None]:
    """Strip punctuation, articles and honorifics from a raw entity surface."""
    text = _SPACE_RE.sub(" ", raw.strip()).strip(" \t.,;:!?\"'()[]{}")
    text = re.sub(r"['’]s\b", "", text)
    tokens = [token for token in text.split() if token]
    title: str | None = None
    if len(tokens) > 1 and tokens[0].lower().rstrip(".") in _HONORIFICS:
        title = tokens[0].lower().rstrip(".")
        tokens = tokens[1:]
    while len(tokens) > 1 and tokens[0].lower() in _ARTICLES:
        tokens = tokens[1:]
    cleaned_tokens = [token.strip(".,;:!?\"'()[]{}") for token in tokens]
    cleaned = " ".join(token for token in cleaned_tokens if token).strip()
    return cleaned, title


def _canonical_tokens(name: str) -> list[str]:
    """Return lowercase alphanumeric tokens for canonical comparison."""
    normalized = unicodedata.normalize("NFKC", name).casefold()
    tokens = re.findall(r"[a-z0-9]+", normalized)
    while len(tokens) > 1 and tokens[0] in _ARTICLES:
        tokens = tokens[1:]
    if len(tokens) > 1 and tokens[-1] in _ORG_CANONICAL_SUFFIX:
        tokens[-1] = _ORG_CANONICAL_SUFFIX[tokens[-1]]
    return tokens


def canonical_entity_key(name: str) -> str:
    """Return a canonical deduplication key for an entity name."""
    return " ".join(_canonical_tokens(name))


def _slugify(value: str) -> str:
    """Create a stable lowercase slug for node identifiers."""
    normalized = unicodedata.normalize("NFKC", value).casefold()
    slug = re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")
    return slug or "entity"


def _structural_kind(name: str, title: str | None) -> tuple[str, float]:
    """Classify an entity from honorifics, suffixes and a small gazetteer."""
    tokens = [token.lower().strip(".,") for token in name.split()]
    if title in _HONORIFICS:
        return "person", 0.92
    if tokens and tokens[-1] in _ORG_SUFFIXES:
        return "organization", 0.9
    lowered = " ".join(tokens)
    if lowered in _KNOWN_LOCATIONS:
        return "location", 0.9
    if tokens and tokens[-1] in _LOCATION_SUFFIXES:
        return "location", 0.85
    if len(tokens) >= 2 and all(token[:1].isupper() for token in name.split()):
        return "person", 0.72
    return "entity", 0.6


def _is_ignorable_name(name: str) -> bool:
    """Return true when a cleaned surface is a non-entity stopword."""
    lowered = name.casefold()
    if len(name) < 2 or lowered in _SENTENCE_START_STOPWORDS:
        return True
    tokens = [token.casefold() for token in name.split()]
    if all(token in _SENTENCE_START_STOPWORDS for token in tokens):
        return True
    return False


def _relation_cues() -> tuple[_RelationCue, ...]:
    """Build the deterministic relation cue table."""
    entries: list[tuple[str, str, float, bool, str | None, str | None]] = [
        (r"(?:works|worked|is working|was working)\s+(?:at|for)", "WORKS_AT", 0.95, False, "person", "organization"),
        (r"(?:founded|co-founded|cofounded|established)", "FOUNDED", 0.92, False, "person", "organization"),
        (r"(?:leads|led|is leading|heads|headed|runs|ran|manages|managed)", "LEADS", 0.9, False, "person", "organization"),
        (r"(?:joined)", "JOINED", 0.88, False, "person", "organization"),
        (r"(?:lives|lived|resides|resided)\s+in", "LIVES_IN", 0.9, False, "person", "location"),
        (r"(?:is|was)\s+(?:located|headquartered|based|situated)\s+in", "LOCATED_IN", 0.9, False, None, "location"),
        (r"(?:acquired|bought|purchased)", "ACQUIRED", 0.9, False, "organization", "organization"),
        (r"(?:owns|owned)", "OWNS", 0.88, False, None, None),
        (r"(?:partnered|partners)\s+with", "PARTNERED_WITH", 0.86, False, "organization", "organization"),
        (r"(?:collaborates|collaborated|works|worked)\s+with", "COLLABORATES_WITH", 0.85, False, "person", "organization"),
        (r"(?:reports|reported)\s+to", "REPORTS_TO", 0.86, False, "person", "person"),
        (r"(?:created|built|developed|designed|wrote|authored|produced)", "CREATED", 0.85, False, None, None),
        (r"(?:mentors|mentored)", "MENTORS", 0.85, False, "person", "person"),
        (r"(?:advises|advised)", "ADVISES", 0.85, False, "person", "organization"),
        (r"(?:invested|invests)\s+in", "INVESTED_IN", 0.85, False, "organization", "organization"),
        (r"(?:supplies|supplied|provides|provided)", "SUPPLIES", 0.8, False, "organization", None),
        (r"(?:is|was)\s+(?:a|an)", "IS_A", 0.75, False, None, None),
        (r"(?:is|was)\s+part\s+of", "PART_OF", 0.86, False, None, "organization"),
        (r"(?:is|was)\s+a\s+member\s+of", "MEMBER_OF", 0.86, False, "person", "organization"),
        (r"(?:studied|studies)\s+at", "STUDIED_AT", 0.86, False, "person", "organization"),
        (r"(?:attended)", "ATTENDED", 0.85, False, "person", "organization"),
        (r"(?:was|is|were|are)\s+(?:founded|co-founded|established)\s+by", "FOUNDED", 0.92, True, "person", "organization"),
        (r"(?:was|is|were|are)\s+(?:acquired|purchased|bought)\s+by", "ACQUIRED", 0.9, True, "organization", "organization"),
        (r"(?:was|is|were|are)\s+(?:led|managed|headed)\s+by", "LEADS", 0.9, True, "person", "organization"),
        (r"(?:was|is|were|are)\s+(?:created|built|developed|designed)\s+by", "CREATED", 0.86, True, None, None),
    ]
    return tuple(
        _RelationCue(re.compile(rf"^{pattern}$"), predicate, confidence, reverse, subject_kind, object_kind)
        for pattern, predicate, confidence, reverse, subject_kind, object_kind in entries
    )


_RELATION_CUES = _relation_cues()
_GENERIC_GAP_RE = re.compile(r"^[a-z][a-z'-]*(?:\s+[a-z][a-z'-]*){0,3}$")
_CONNECTORS = {"and", "or", "but", "of", "in", "at", "on", "to", "from", "by", "for", "the", "a", "an", "with"}


def _clean_gap(gap: str) -> str:
    """Normalize the text between two mentions for relation matching."""
    text = _SPACE_RE.sub(" ", gap.strip().lower())
    return text.strip(" ,;:-")


def _match_relation(gap: str) -> tuple[str, float, bool, str | None, str | None] | None:
    """Match a gap against curated cues or a conservative verb fallback."""
    cleaned = _clean_gap(gap)
    if not cleaned:
        return None
    for cue in _RELATION_CUES:
        if cue.pattern.match(cleaned):
            return (
                cue.predicate,
                cue.confidence,
                cue.reverse,
                cue.subject_kind,
                cue.object_kind,
            )
    if not _GENERIC_GAP_RE.match(cleaned):
        return None
    parts = cleaned.split()
    if any(part in _CONNECTORS for part in parts):
        if not any(part.endswith(("s", "ed", "es")) and part not in _CONNECTORS for part in parts):
            return None
    verb = next(
        (part for part in parts if part.endswith(("s", "ed", "es")) and part not in _CONNECTORS),
        None,
    )
    if verb is None or "not" in parts:
        return None
    predicate = re.sub(r"[^A-Z0-9]+", "_", cleaned.upper()).strip("_")
    if not predicate:
        return None
    return predicate, 0.6, False, None, None


def _is_conjunction_gap(gap: str) -> bool:
    """Return true when the gap is a simple subject coordination marker."""
    return _clean_gap(gap) in {"and", "&"}


def _extract_mentions(sentence: str, sentence_index: int) -> list[_Mention]:
    """Extract raw entity mentions from one sentence."""
    mentions: list[_Mention] = []
    order = 0
    for match in _ENTITY_RE.finditer(sentence):
        raw = match.group(1)
        cleaned, title = _clean_entity_name(raw)
        if not cleaned or _is_ignorable_name(cleaned):
            continue
        key = canonical_entity_key(cleaned)
        if not key:
            continue
        kind, confidence = _structural_kind(cleaned, title)
        mentions.append(_Mention(
            name=cleaned,
            key=key,
            sentence_index=sentence_index,
            start=match.start(1),
            end=match.end(1),
            structural_kind=kind,
            confidence=confidence,
            order=order,
        ))
        order += 1
    return mentions


def _choose_kind(kind_scores: dict[str, float]) -> str:
    """Choose the highest scoring kind with a stable priority tie-break."""
    if not kind_scores:
        return "entity"
    return min(
        kind_scores,
        key=lambda kind: (-kind_scores[kind], KIND_PRIORITY.get(kind, 99), kind),
    )


def extract_entities(source: str | dict[str, Any]) -> dict[str, Any]:
    """Extract deduplicated entities and relation candidates from text or a document."""
    if isinstance(source, str):
        document = ingest(source)
    elif isinstance(source, dict) and isinstance(source.get("sentences"), list):
        document = source
        if not isinstance(document.get("text"), str):
            raise InputValidationError("document dictionary must include a string 'text'")
    elif isinstance(source, dict) and isinstance(source.get("text"), str):
        document = ingest(source["text"])
    else:
        raise InputValidationError(
            "extract_entities expects text or an ingested document dictionary"
        )
    sentences = [str(item) for item in document["sentences"]]
    diagnostics: list[dict[str, str]] = []
    surface_counts: dict[str, dict[str, int]] = {}
    surface_first: dict[str, dict[str, int]] = {}
    first_order: dict[str, int] = {}
    kind_scores: dict[str, dict[str, float]] = {}
    confidences: dict[str, float] = {}
    sentence_refs: dict[str, set[int]] = {}
    mention_counts: dict[str, int] = {}
    running_order = 0
    mentions_by_sentence: list[list[_Mention]] = []

    for sentence_index, sentence in enumerate(sentences):
        mentions = _extract_mentions(sentence, sentence_index)
        mentions_by_sentence.append(mentions)
        for mention in mentions:
            running_order += 1
            mention_counts[mention.key] = mention_counts.get(mention.key, 0) + 1
            first_order.setdefault(mention.key, running_order)
            surfaces = surface_counts.setdefault(mention.key, {})
            surfaces[mention.name] = surfaces.get(mention.name, 0) + 1
            firsts = surface_first.setdefault(mention.key, {})
            firsts.setdefault(mention.name, running_order)
            scores = kind_scores.setdefault(mention.key, {})
            if mention.structural_kind != "entity":
                scores[mention.structural_kind] = scores.get(
                    mention.structural_kind, 0.0
                ) + 2.0
            confidences[mention.key] = max(
                confidences.get(mention.key, 0.0), mention.confidence
            )
            sentence_refs.setdefault(mention.key, set()).add(sentence_index)

    relation_records: list[dict[str, Any]] = []
    relation_index: dict[tuple[str, str, str], dict[str, Any]] = {}

    def add_relation(
        source_key: str,
        predicate: str,
        target_key: str,
        confidence: float,
        sentence_index: int,
    ) -> None:
        triple = (source_key, predicate, target_key)
        record = relation_index.get(triple)
        if record is None:
            record = {
                "source_key": source_key,
                "predicate": predicate,
                "target_key": target_key,
                "confidence": confidence,
                "evidence_sentence_indices": {sentence_index},
                "support_count": 1,
            }
            relation_index[triple] = record
            relation_records.append(record)
        else:
            record["confidence"] = max(record["confidence"], confidence)
            record["evidence_sentence_indices"].add(sentence_index)
            record["support_count"] += 1

    def add_hint(key: str, hint: str | None) -> None:
        if hint is None:
            return
        scores = kind_scores.setdefault(key, {})
        scores[hint] = scores.get(hint, 0.0) + _KIND_HINT_WEIGHTS.get(hint, 1.0)

    for sentence_index, sentence in enumerate(sentences):
        mentions = mentions_by_sentence[sentence_index]
        used_mentions: set[int] = set()
        for index in range(len(mentions) - 1):
            left = mentions[index]
            right = mentions[index + 1]
            gap = sentence[left.end:right.start]
            matched = _match_relation(gap)
            if matched is None:
                continue
            predicate, confidence, reverse, subject_hint, object_hint = matched
            if reverse:
                source, target = right, left
                source_index, target_index = index + 1, index
            else:
                source, target = left, right
                source_index, target_index = index, index + 1
            add_hint(source.key, subject_hint)
            add_hint(target.key, object_hint)
            add_relation(source.key, predicate, target.key, confidence, sentence_index)
            used_mentions.update({source_index, target_index})
            if (
                index > 0
                and index - 1 not in used_mentions
                and _is_conjunction_gap(sentence[mentions[index - 1].end:left.start])
            ):
                previous = mentions[index - 1]
                add_hint(previous.key, subject_hint)
                add_relation(
                    previous.key, predicate, target.key, confidence, sentence_index
                )
                used_mentions.add(index - 1)

    ordered_keys = sorted(
        surface_counts,
        key=lambda key: (first_order.get(key, 10**9), key),
    )
    entities: list[Entity] = []
    key_to_entity: dict[str, Entity] = {}
    used_ids: set[str] = set()
    merged_surfaces = 0
    for key in ordered_keys:
        surfaces = surface_counts[key]
        firsts = surface_first[key]
        display_name = sorted(
            surfaces,
            key=lambda name: (-surfaces[name], firsts[name], name),
        )[0]
        aliases = sorted(name for name in surfaces if name != display_name)
        merged_surfaces += max(0, len(surfaces) - 1)
        base_id = _slugify(display_name)
        node_id = base_id
        suffix = 2
        while node_id in used_ids:
            node_id = f"{base_id}-{suffix}"
            suffix += 1
        used_ids.add(node_id)
        entity = Entity(
            id=node_id,
            name=display_name,
            kind=_choose_kind(kind_scores.get(key, {})),
            aliases=aliases,
            mention_count=mention_counts.get(key, 1),
            sentence_indices=sorted(sentence_refs.get(key, set())),
            confidence=round(confidences.get(key, 0.6), 4),
        )
        entities.append(entity)
        key_to_entity[key] = entity

    relations: list[dict[str, Any]] = []
    for record in relation_records:
        source_entity = key_to_entity.get(record["source_key"])
        target_entity = key_to_entity.get(record["target_key"])
        if source_entity is None or target_entity is None:
            continue
        relations.append({
            "source": source_entity.id,
            "source_name": source_entity.name,
            "predicate": record["predicate"],
            "target": target_entity.id,
            "target_name": target_entity.name,
            "confidence": round(float(record["confidence"]), 4),
            "support_count": int(record["support_count"]),
            "evidence_sentence_indices": sorted(record["evidence_sentence_indices"]),
        })

    if not entities:
        diagnostics.append(_diagnostic(
            "KG_NO_ENTITIES",
            "warning",
            "No named entities were detected in the supplied text.",
        ))
    if merged_surfaces:
        diagnostics.append(_diagnostic(
            "KG_ENTITY_DEDUPLICATED",
            "info",
            f"Merged {merged_surfaces} surface variant(s) into canonical entities.",
        ))
    return {
        "entities": [entity.to_dict() for entity in entities],
        "relations": relations,
        "diagnostics": diagnostics,
    }


def _prefer_kind(current: str, candidate: str) -> str:
    """Choose the more specific of two entity kinds."""
    if candidate == "entity":
        return current
    if current == "entity":
        return candidate
    if KIND_PRIORITY.get(candidate, 99) < KIND_PRIORITY.get(current, 99):
        return candidate
    return current


def _coerce_confidence(value: Any, default: float = 0.6) -> float:
    """Clamp a confidence value into the closed interval [0.0, 1.0]."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if number != number:
        return default
    return max(0.0, min(1.0, number))


def _normalize_predicate(predicate: Any) -> str:
    """Normalize a relation predicate to uppercase underscore form."""
    if not isinstance(predicate, str):
        return ""
    return re.sub(r"[^A-Z0-9]+", "_", predicate.strip().upper()).strip("_")


class KnowledgeGraph:
    """Indexed in-memory knowledge graph with deterministic query helpers."""

    def __init__(self) -> None:
        self.nodes: dict[str, Entity] = {}
        self.edges: dict[str, Edge] = {}
        self.out_index: dict[str, list[str]] = {}
        self.in_index: dict[str, list[str]] = {}
        self.kind_index: dict[str, list[str]] = {}
        self.alias_index: dict[str, str] = {}
        self.diagnostics: list[dict[str, str]] = []
        self._key_to_id: dict[str, str] = {}

    @property
    def entity_count(self) -> int:
        """Return the number of entity nodes."""
        return len(self.nodes)

    @property
    def relationship_count(self) -> int:
        """Return the number of relationship edges."""
        return len(self.edges)

    def __len__(self) -> int:
        return len(self.nodes)

    def entities(self) -> list[Entity]:
        """Return entity nodes in deterministic insertion order."""
        return list(self.nodes.values())

    def edges_list(self) -> list[Edge]:
        """Return edges in deterministic insertion order."""
        return list(self.edges.values())

    def _add_alias(self, alias: str, node_id: str) -> None:
        key = canonical_entity_key(alias)
        if key:
            self.alias_index.setdefault(key, node_id)

    def _unique_id(self, name: str) -> str:
        base = _slugify(name)
        candidate = base
        suffix = 2
        while candidate in self.nodes:
            candidate = f"{base}-{suffix}"
            suffix += 1
        return candidate

    def add_entity(
        self,
        name: str,
        *,
        kind: str = "entity",
        aliases: Iterable[str] = (),
        mention_count: int = 1,
        sentence_indices: Iterable[int] = (),
        confidence: float = 0.6,
        preferred_id: str | None = None,
    ) -> tuple[str, bool]:
        """Add or merge an entity node, returning (node_id, merged_existing)."""
        if not isinstance(name, str) or not name.strip():
            raise InputValidationError("entity name must be a non-empty string")
        cleaned, _ = _clean_entity_name(name)
        if not cleaned:
            raise InputValidationError("entity name must contain alphanumeric text")
        key = canonical_entity_key(cleaned)
        if not key:
            raise InputValidationError("entity name must contain alphanumeric text")
        existing_id = self._key_to_id.get(key)
        safe_kind = kind if isinstance(kind, str) and kind.strip() else "entity"
        safe_kind = safe_kind.strip().lower()
        safe_sentences = {
            int(index) for index in sentence_indices
            if isinstance(index, int) and not isinstance(index, bool)
        }
        safe_mentions = max(1, int(mention_count)) if isinstance(mention_count, int) else 1
        safe_confidence = _coerce_confidence(confidence)
        if existing_id is not None:
            entity = self.nodes[existing_id]
            if cleaned != entity.name and cleaned not in entity.aliases:
                entity.aliases.append(cleaned)
                entity.aliases.sort()
            for alias in aliases:
                if (
                    isinstance(alias, str)
                    and alias.strip()
                    and alias != entity.name
                    and alias not in entity.aliases
                ):
                    entity.aliases.append(alias)
            entity.aliases.sort()
            entity.kind = _prefer_kind(entity.kind, safe_kind)
            entity.mention_count += safe_mentions
            entity.sentence_indices = sorted(
                set(entity.sentence_indices) | safe_sentences
            )
            entity.confidence = max(entity.confidence, safe_confidence)
            self._add_alias(cleaned, existing_id)
            for alias in aliases:
                if isinstance(alias, str):
                    self._add_alias(alias, existing_id)
            return existing_id, True
        candidate_id = preferred_id.strip() if isinstance(preferred_id, str) and preferred_id.strip() else ""
        if not candidate_id or candidate_id in self.nodes:
            candidate_id = self._unique_id(cleaned)
        entity = Entity(
            id=candidate_id,
            name=cleaned,
            kind=safe_kind,
            aliases=sorted({
                alias for alias in aliases if isinstance(alias, str) and alias and alias != cleaned
            }),
            mention_count=safe_mentions,
            sentence_indices=sorted(safe_sentences),
            confidence=safe_confidence,
        )
        self.nodes[candidate_id] = entity
        self._key_to_id[key] = candidate_id
        self.alias_index[key] = candidate_id
        self._add_alias(cleaned, candidate_id)
        for alias in entity.aliases:
            self._add_alias(alias, candidate_id)
        self.kind_index.setdefault(entity.kind, []).append(candidate_id)
        self.out_index.setdefault(candidate_id, [])
        self.in_index.setdefault(candidate_id, [])
        return candidate_id, False

    def add_edge(
        self,
        source: str,
        predicate: str,
        target: str,
        *,
        confidence: float = 0.6,
        support_count: int = 1,
        sentence_indices: Iterable[int] = (),
    ) -> tuple[str, bool]:
        """Add or merge a directed relationship edge."""
        if source not in self.nodes:
            raise InputValidationError(f"unknown source entity: {source}")
        if target not in self.nodes:
            raise InputValidationError(f"unknown target entity: {target}")
        normalized = _normalize_predicate(predicate)
        if not normalized:
            raise InputValidationError("relation predicate must be a non-empty string")
        edge_id = f"{source}|{normalized}|{target}"
        safe_sentences = {
            int(index) for index in sentence_indices
            if isinstance(index, int) and not isinstance(index, bool)
        }
        safe_support = max(1, int(support_count)) if isinstance(support_count, int) else 1
        safe_confidence = _coerce_confidence(confidence)
        existing = self.edges.get(edge_id)
        if existing is not None:
            existing.confidence = max(existing.confidence, safe_confidence)
            existing.support_count += safe_support
            existing.sentence_indices = sorted(
                set(existing.sentence_indices) | safe_sentences
            )
            return edge_id, True
        edge = Edge(
            id=edge_id,
            source=source,
            predicate=normalized,
            target=target,
            confidence=safe_confidence,
            support_count=safe_support,
            sentence_indices=sorted(safe_sentences),
        )
        self.edges[edge_id] = edge
        self.out_index.setdefault(source, []).append(edge_id)
        self.in_index.setdefault(target, []).append(edge_id)
        return edge_id, False

    def edge_to_dict(self, edge: Edge) -> dict[str, Any]:
        """Serialize an edge with resolved endpoint names and derived weight."""
        source = self.nodes[edge.source]
        target = self.nodes[edge.target]
        return {
            "id": edge.id,
            "source": edge.source,
            "source_name": source.name,
            "predicate": edge.predicate,
            "target": edge.target,
            "target_name": target.name,
            "confidence": round(edge.confidence, 4),
            "support_count": edge.support_count,
            "weight": edge.weight,
            "sentence_indices": list(edge.sentence_indices),
        }

    def resolve(
        self, name: str
    ) -> tuple[Entity | None, str, list[dict[str, str]]]:
        """Resolve an entity by id, key, alias, or unique substring."""
        if not isinstance(name, str) or not name.strip():
            raise InputValidationError("query name must be a non-empty string")
        query = name.strip()
        if query in self.nodes:
            return self.nodes[query], "id", []
        cleaned, _ = _clean_entity_name(query)
        key = canonical_entity_key(cleaned or query)
        if key in self.alias_index:
            node_id = self.alias_index[key]
            entity = self.nodes[node_id]
            match_type = "exact" if canonical_entity_key(entity.name) == key else "alias"
            return entity, match_type, []
        if key:
            matches = sorted(
                [
                    entity
                    for entity in self.nodes.values()
                    if key in canonical_entity_key(entity.name)
                    or any(key in canonical_entity_key(alias) for alias in entity.aliases)
                ],
                key=lambda item: item.id,
            )
            if len(matches) == 1:
                return matches[0], "partial", []
            if len(matches) > 1:
                return None, "none", [
                    {"id": item.id, "name": item.name, "kind": item.kind}
                    for item in matches
                ]
        return None, "none", []

    def outgoing(
        self, node_id: str, predicate: str | None = None
    ) -> list[Edge]:
        """Return outgoing edges from a node, optionally filtered by predicate."""
        if node_id not in self.nodes:
            raise InputValidationError(f"unknown entity id: {node_id}")
        wanted = _normalize_predicate(predicate) if predicate is not None else None
        edges = [self.edges[edge_id] for edge_id in self.out_index.get(node_id, [])]
        if wanted:
            edges = [edge for edge in edges if edge.predicate == wanted]
        return edges

    def incoming(
        self, node_id: str, predicate: str | None = None
    ) -> list[Edge]:
        """Return incoming edges to a node, optionally filtered by predicate."""
        if node_id not in self.nodes:
            raise InputValidationError(f"unknown entity id: {node_id}")
        wanted = _normalize_predicate(predicate) if predicate is not None else None
        edges = [self.edges[edge_id] for edge_id in self.in_index.get(node_id, [])]
        if wanted:
            edges = [edge for edge in edges if edge.predicate == wanted]
        return edges

    def incident(
        self,
        node_id: str,
        predicate: str | None = None,
        direction: str = "both",
    ) -> list[Edge]:
        """Return incident edges for a node in a requested direction."""
        if node_id not in self.nodes:
            raise InputValidationError(f"unknown entity id: {node_id}")
        if direction not in {"out", "in", "both"}:
            raise InputValidationError("direction must be 'out', 'in', or 'both'")
        edges: list[Edge] = []
        if direction in {"out", "both"}:
            edges.extend(self.outgoing(node_id, predicate))
        if direction in {"in", "both"}:
            edges.extend(self.incoming(node_id, predicate))
        seen: set[str] = set()
        unique: list[Edge] = []
        for edge in edges:
            if edge.id not in seen:
                seen.add(edge.id)
                unique.append(edge)
        return sorted(
            unique,
            key=lambda edge: (
                self.nodes[edge.source].name,
                edge.predicate,
                self.nodes[edge.target].name,
                edge.id,
            ),
        )

    def neighbors(
        self,
        node_id: str,
        predicate: str | None = None,
        direction: str = "both",
    ) -> list[dict[str, Any]]:
        """Return neighbor summaries reachable from a node."""
        if node_id not in self.nodes:
            raise InputValidationError(f"unknown entity id: {node_id}")
        result: list[dict[str, Any]] = []
        for edge in self.incident(node_id, predicate, direction):
            if edge.source == node_id:
                other = self.nodes[edge.target]
                edge_direction = "out"
            else:
                other = self.nodes[edge.source]
                edge_direction = "in"
            result.append({
                "id": other.id,
                "name": other.name,
                "kind": other.kind,
                "predicate": edge.predicate,
                "direction": edge_direction,
                "confidence": round(edge.confidence, 4),
                "support_count": edge.support_count,
            })
        return result

    def traverse(
        self,
        start: str,
        *,
        depth: int = 2,
        predicate: str | None = None,
        direction: str = "both",
    ) -> dict[str, Any]:
        """Breadth-first traversal returning bounded nodes and edges."""
        if isinstance(depth, bool) or not isinstance(depth, int) or not 0 <= depth <= MAX_QUERY_DEPTH:
            raise InputValidationError(f"depth must be an integer between 0 and {MAX_QUERY_DEPTH}")
        if direction not in {"out", "in", "both"}:
            raise InputValidationError("direction must be 'out', 'in', or 'both'")
        if start not in self.nodes:
            raise InputValidationError(f"unknown entity id: {start}")
        distances: dict[str, int] = {start: 0}
        queue: list[str] = [start]
        traversal_edges: dict[str, Edge] = {}
        head = 0
        while head < len(queue):
            current = queue[head]
            head += 1
            current_distance = distances[current]
            if current_distance >= depth:
                continue
            for edge in self.incident(current, predicate, direction):
                if edge.source == current:
                    other = edge.target
                elif edge.target == current:
                    other = edge.source
                else:
                    continue
                traversal_edges[edge.id] = edge
                if other not in distances:
                    distances[other] = current_distance + 1
                    queue.append(other)
        nodes = [
            {
                "id": node_id,
                "name": self.nodes[node_id].name,
                "kind": self.nodes[node_id].kind,
                "distance": distance,
            }
            for node_id, distance in sorted(
                distances.items(), key=lambda item: (item[1], item[0])
            )
        ]
        edges = [
            self.edge_to_dict(edge)
            for edge in sorted(
                traversal_edges.values(),
                key=lambda item: (item.source, item.predicate, item.target),
            )
        ]
        return {
            "root": start,
            "depth": depth,
            "direction": direction,
            "nodes": nodes,
            "edges": edges,
        }

    def shortest_path(
        self,
        source: str,
        target: str,
        *,
        max_depth: int = 4,
        predicate: str | None = None,
        direction: str = "both",
    ) -> list[str] | None:
        """Return node ids along the shortest path, or None when unreachable."""
        if isinstance(max_depth, bool) or not isinstance(max_depth, int) or not 0 <= max_depth <= MAX_QUERY_DEPTH:
            raise InputValidationError(f"max_depth must be an integer between 0 and {MAX_QUERY_DEPTH}")
        source_entity = self.nodes.get(source)
        if source_entity is None:
            source_entity, _, _ = self.resolve(source)
        target_entity = self.nodes.get(target)
        if target_entity is None:
            target_entity, _, _ = self.resolve(target)
        if source_entity is None or target_entity is None:
            return None
        if source_entity.id == target_entity.id:
            return [source_entity.id]
        parents: dict[str, str | None] = {source_entity.id: None}
        frontier: list[str] = [source_entity.id]
        for _ in range(max_depth):
            next_frontier: list[str] = []
            for current in frontier:
                for edge in self.incident(current, predicate, direction):
                    other = edge.target if edge.source == current else edge.source
                    if other in parents:
                        continue
                    parents[other] = current
                    if other == target_entity.id:
                        path: list[str] = []
                        cursor: str | None = other
                        while cursor is not None:
                            path.append(cursor)
                            cursor = parents[cursor]
                        return list(reversed(path))
                    next_frontier.append(other)
            if not next_frontier:
                break
            frontier = next_frontier
        return None

    def to_dict(self) -> dict[str, Any]:
        """Serialize the graph, indexes and diagnostics deterministically."""
        return {
            "nodes": [entity.to_dict() for entity in self.nodes.values()],
            "edges": [self.edge_to_dict(edge) for edge in self.edges.values()],
            "indexes": {
                "out": {
                    key: sorted(value)
                    for key, value in sorted(self.out_index.items())
                    if value
                },
                "in": {
                    key: sorted(value)
                    for key, value in sorted(self.in_index.items())
                    if value
                },
                "kind": {
                    key: sorted(value)
                    for key, value in sorted(self.kind_index.items())
                    if value
                },
                "alias": dict(sorted(self.alias_index.items())),
            },
            "diagnostics": [dict(item) for item in self.diagnostics],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "KnowledgeGraph":
        """Rebuild a graph from a serialized dictionary."""
        if not isinstance(data, dict):
            raise InputValidationError("serialized graph must be a dictionary")
        raw_nodes = data.get("nodes")
        raw_edges = data.get("edges", [])
        if not isinstance(raw_nodes, list) or not isinstance(raw_edges, list):
            raise InputValidationError("serialized graph must include 'nodes' and 'edges' lists")
        graph = cls()
        id_map: dict[str, str] = {}
        for raw in raw_nodes:
            if not isinstance(raw, dict) or not isinstance(raw.get("name"), str):
                raise InputValidationError("each serialized node must be a dictionary with a name")
            aliases = raw.get("aliases", [])
            if not isinstance(aliases, list):
                raise InputValidationError("serialized node aliases must be a list")
            sentences = raw.get("sentence_indices", [])
            if not isinstance(sentences, list):
                raise InputValidationError("serialized node sentence_indices must be a list")
            node_id, _ = graph.add_entity(
                raw["name"],
                kind=str(raw.get("kind", "entity")),
                aliases=[str(alias) for alias in aliases],
                mention_count=int(raw.get("mention_count", 1)),
                sentence_indices=sentences,
                confidence=_coerce_confidence(raw.get("confidence", 0.6)),
                preferred_id=str(raw["id"]) if isinstance(raw.get("id"), str) else None,
            )
            if isinstance(raw.get("id"), str):
                id_map[raw["id"]] = node_id
        for raw in raw_edges:
            if not isinstance(raw, dict):
                raise InputValidationError("each serialized edge must be a dictionary")
            source_ref = id_map.get(str(raw.get("source", "")), str(raw.get("source", "")))
            target_ref = id_map.get(str(raw.get("target", "")), str(raw.get("target", "")))
            sentences = raw.get("sentence_indices", [])
            if not isinstance(sentences, list):
                raise InputValidationError("serialized edge sentence_indices must be a list")
            graph.add_edge(
                source_ref,
                str(raw.get("predicate", "")),
                target_ref,
                confidence=_coerce_confidence(raw.get("confidence", 0.6)),
                support_count=int(raw.get("support_count", 1)),
                sentence_indices=sentences,
            )
        raw_diagnostics = data.get("diagnostics", [])
        if isinstance(raw_diagnostics, list):
            graph.diagnostics = [
                dict(item) for item in raw_diagnostics if isinstance(item, dict)
            ]
        return graph


def build_graph(source: str | dict[str, Any]) -> KnowledgeGraph:
    """Build an indexed knowledge graph from text, a document, or extraction data."""
    if (
        isinstance(source, dict)
        and isinstance(source.get("entities"), list)
        and isinstance(source.get("relations"), list)
    ):
        extraction = source
    else:
        extraction = extract_entities(source)
    if not isinstance(extraction.get("entities"), list) or not isinstance(
        extraction.get("relations"), list
    ):
        raise InputValidationError(
            "extraction data must include 'entities' and 'relations' lists"
        )
    graph = KnowledgeGraph()
    extraction_id_to_node: dict[str, str] = {}
    key_to_node: dict[str, str] = {}
    merged_entities = 0
    for raw_entity in extraction["entities"]:
        if not isinstance(raw_entity, dict) or not isinstance(raw_entity.get("name"), str):
            raise InputValidationError("each extracted entity must be a dictionary with a name")
        aliases = raw_entity.get("aliases", [])
        if not isinstance(aliases, list):
            aliases = []
        sentences = raw_entity.get("sentence_indices", [])
        if not isinstance(sentences, list):
            sentences = []
        node_id, merged = graph.add_entity(
            raw_entity["name"],
            kind=str(raw_entity.get("kind", "entity")),
            aliases=[str(alias) for alias in aliases],
            mention_count=int(raw_entity.get("mention_count", 1)),
            sentence_indices=sentences,
            confidence=_coerce_confidence(raw_entity.get("confidence", 0.6)),
        )
        if merged:
            merged_entities += 1
        if isinstance(raw_entity.get("id"), str):
            extraction_id_to_node[raw_entity["id"]] = node_id
        key = canonical_entity_key(raw_entity["name"])
        if key:
            key_to_node[key] = node_id
    merged_edges = 0
    implicit_entities = 0
    invalid_relations = 0

    def resolve_ref(identifier: Any, name: Any) -> str | None:
        nonlocal implicit_entities
        if isinstance(identifier, str) and identifier in extraction_id_to_node:
            return extraction_id_to_node[identifier]
        if isinstance(identifier, str) and identifier in graph.nodes:
            return identifier
        if isinstance(name, str) and name.strip():
            entity, _, _ = graph.resolve(name)
            if entity is not None:
                return entity.id
            node_id, _ = graph.add_entity(name, kind="entity")
            implicit_entities += 1
            return node_id
        return None

    for raw_relation in extraction["relations"]:
        if not isinstance(raw_relation, dict):
            invalid_relations += 1
            continue
        source_id = resolve_ref(raw_relation.get("source"), raw_relation.get("source_name"))
        target_id = resolve_ref(raw_relation.get("target"), raw_relation.get("target_name"))
        predicate = raw_relation.get("predicate")
        if source_id is None or target_id is None or not _normalize_predicate(predicate):
            invalid_relations += 1
            continue
        evidence = raw_relation.get("evidence_sentence_indices", [])
        if not isinstance(evidence, list):
            evidence = []
        support = raw_relation.get("support_count", max(1, len(evidence)))
        _, merged = graph.add_edge(
            source_id,
            str(predicate),
            target_id,
            confidence=_coerce_confidence(raw_relation.get("confidence", 0.6)),
            support_count=int(support) if isinstance(support, int) else 1,
            sentence_indices=evidence,
        )
        if merged:
            merged_edges += 1

    if not graph.nodes:
        graph.diagnostics.append(_diagnostic(
            "KG_EMPTY_GRAPH",
            "warning",
            "The resulting knowledge graph contains no entities.",
        ))
    if merged_entities:
        graph.diagnostics.append(_diagnostic(
            "KG_DUPLICATE_ENTITIES_MERGED",
            "info",
            f"Merged {merged_entities} duplicate entity record(s) during graph build.",
        ))
    if merged_edges:
        graph.diagnostics.append(_diagnostic(
            "KG_DUPLICATE_EDGES_MERGED",
            "info",
            f"Merged {merged_edges} duplicate relationship record(s) during graph build.",
        ))
    if implicit_entities:
        graph.diagnostics.append(_diagnostic(
            "KG_IMPLICIT_ENTITY_ADDED",
            "warning",
            f"Added {implicit_entities} implicit endpoint entity record(s).",
        ))
    if invalid_relations:
        graph.diagnostics.append(_diagnostic(
            "KG_INVALID_RELATION_SKIPPED",
            "warning",
            f"Skipped {invalid_relations} malformed relationship record(s).",
        ))
    return graph


def _coerce_graph(graph: KnowledgeGraph | dict[str, Any]) -> KnowledgeGraph:
    """Validate and coerce a graph argument."""
    if isinstance(graph, KnowledgeGraph):
        return graph
    if isinstance(graph, dict):
        return KnowledgeGraph.from_dict(graph)
    raise InputValidationError("graph must be a KnowledgeGraph or serialized graph dictionary")


def query(
    graph: KnowledgeGraph | dict[str, Any],
    query_name: str,
    *,
    depth: int = 2,
    relation: str | None = None,
    direction: str = "both",
) -> dict[str, Any]:
    """Resolve an entity and return incident relationships with traversal data."""
    if not isinstance(query_name, str) or not query_name.strip():
        raise InputValidationError("query name must be a non-empty string")
    if isinstance(depth, bool) or not isinstance(depth, int) or not 0 <= depth <= MAX_QUERY_DEPTH:
        raise InputValidationError(f"depth must be an integer between 0 and {MAX_QUERY_DEPTH}")
    if direction not in {"out", "in", "both"}:
        raise InputValidationError("direction must be 'out', 'in', or 'both'")
    predicate: str | None = None
    if relation is not None:
        if not isinstance(relation, str) or not relation.strip():
            raise InputValidationError("relation filter must be a non-empty string")
        predicate = _normalize_predicate(relation)
        if not predicate:
            raise InputValidationError("relation filter must contain alphanumeric characters")
    active_graph = _coerce_graph(graph)
    entity, match_type, candidates = active_graph.resolve(query_name)
    diagnostics: list[dict[str, str]] = []
    if entity is None:
        if candidates:
            names = ", ".join(candidate["name"] for candidate in candidates[:5])
            diagnostics.append(_diagnostic(
                "KG_AMBIGUOUS_ENTITY",
                "warning",
                f"Query '{query_name}' matched {len(candidates)} entities: {names}.",
            ))
        else:
            diagnostics.append(_diagnostic(
                "KG_UNKNOWN_ENTITY",
                "warning",
                f"No entity matching '{query_name}' was found.",
            ))
        return {
            "query": query_name,
            "found": False,
            "match_type": "none",
            "entity": None,
            "relations": [],
            "neighbors": [],
            "traversal": None,
            "candidates": candidates,
            "diagnostics": diagnostics,
        }
    edge_ids = [edge.id for edge in active_graph.incident(entity.id, predicate, direction)]
    if depth > 0:
        traversal = active_graph.traverse(
            entity.id, depth=depth, predicate=predicate, direction=direction
        )
    else:
        traversal = {
            "root": entity.id,
            "depth": 0,
            "direction": direction,
            "nodes": [{
                "id": entity.id,
                "name": entity.name,
                "kind": entity.kind,
                "distance": 0,
            }],
            "edges": [],
        }
    relations = [
        active_graph.edge_to_dict(active_graph.edges[edge_id]) for edge_id in edge_ids
    ]
    neighbors = active_graph.neighbors(entity.id, predicate, direction)
    if not relations:
        diagnostics.append(_diagnostic(
            "KG_NO_RELATIONS",
            "info",
            f"Entity '{entity.name}' has no relationships matching the query filters.",
        ))
    return {
        "query": query_name,
        "found": True,
        "match_type": match_type,
        "entity": entity.to_dict(),
        "relations": relations,
        "neighbors": neighbors,
        "traversal": traversal,
        "candidates": [],
        "diagnostics": diagnostics,
    }


def respond(
    graph: KnowledgeGraph | dict[str, Any],
    query_name: str,
    *,
    depth: int = 2,
    relation: str | None = None,
    direction: str = "both",
) -> dict[str, Any]:
    """Return a structured query response augmented with a readable answer."""
    result = query(
        graph,
        query_name,
        depth=depth,
        relation=relation,
        direction=direction,
    )
    entity = result.get("entity")
    if not result["found"] or entity is None:
        result["answer"] = f"No entity matching '{query_name}' was found in the knowledge graph."
        return result
    relations = result["relations"]
    if not relations:
        result["answer"] = (
            f"{entity['name']} is recorded as a {entity['kind']} with no known relationships."
        )
        return result
    clauses: list[str] = []
    for edge in relations:
        predicate = edge["predicate"].replace("_", " ").lower()
        clauses.append(f"{edge['source_name']} {predicate} {edge['target_name']}")
    shown = clauses[:6]
    suffix = "" if len(clauses) <= len(shown) else f"; plus {len(clauses) - len(shown)} more"
    result["answer"] = (
        f"{entity['name']} ({entity['kind']}) has {len(relations)} relationship(s): "
        + "; ".join(shown)
        + suffix
        + "."
    )
    return result


def run_pipeline(
    text: str,
    query_name: str | None = None,
    *,
    max_depth: int = 2,
    relation: str | None = None,
    chunk_size: int = 1000,
) -> dict[str, Any]:
    """Ingest, extract, build, and optionally query a knowledge graph."""
    if query_name is not None and (
        not isinstance(query_name, str) or not query_name.strip()
    ):
        raise InputValidationError("query_name must be a non-empty string when provided")
    document = ingest(text, chunk_size=chunk_size)
    extraction = extract_entities(document)
    graph = build_graph(extraction)
    diagnostics: list[dict[str, str]] = []
    diagnostics.extend(document.get("diagnostics", []))
    diagnostics.extend(extraction.get("diagnostics", []))
    diagnostics.extend(graph.diagnostics)
    result: dict[str, Any] = {
        "entity_count": graph.entity_count,
        "relationship_count": graph.relationship_count,
        "entities": [entity.to_dict() for entity in graph.entities()],
        "relationships": [graph.edge_to_dict(edge) for edge in graph.edges_list()],
        "document": {
            "sentence_count": document["stats"]["sentence_count"],
            "paragraph_count": document["stats"]["paragraph_count"],
            "word_count": document["stats"]["word_count"],
            "chunk_count": document["stats"]["chunk_count"],
            "sentences": list(document["sentences"]),
        },
        "diagnostics": diagnostics,
    }
    if query_name is not None:
        result["query_result"] = respond(
            graph,
            query_name,
            depth=max_depth,
            relation=relation,
        )
    return result
```

## Tests

### Input

```yaml
text: Alice works at Acme Corp.
```

### Expected

```yaml
entity_count: 2
relationship_count: 1
```

```python
from contextlib import contextmanager


@contextmanager
def _raises(expected: type[BaseException]):
    try:
        yield
    except expected:
        return
    raise AssertionError(f"expected {expected.__name__} to be raised")


def test_ingest_normalizes_and_segments():
    document = ingest("  Alice   works at Acme Corp. She lives in Paris.\n\nSecond paragraph here.  ", chunk_size=60)
    assert document["text"].startswith("Alice works at Acme Corp.")
    assert document["stats"]["sentence_count"] == 3
    assert document["stats"]["paragraph_count"] == 2
    assert document["stats"]["word_count"] == 12
    assert len(document["chunks"]) >= 2
    assert all("  " not in sentence for sentence in document["sentences"])
    assert document["tokens"][0] == "alice"


def test_ingest_rejects_invalid_input():
    with _raises(InputValidationError):
        ingest("   ")
    with _raises(InputValidationError):
        ingest(None)  # type: ignore[arg-type]
    with _raises(InputValidationError):
        ingest("valid text", chunk_size=0)
    with _raises(InputValidationError):
        ingest("valid text", chunk_size=True)  # type: ignore[arg-type]


def test_extract_entities_and_kinds():
    extraction = extract_entities(
        "Alice works at Acme Corp. Acme Corporation acquired Beta Labs."
    )
    names = {entity["name"]: entity for entity in extraction["entities"]}
    assert set(names) == {"Alice", "Acme Corp", "Beta Labs"}
    assert names["Alice"]["kind"] == "person"
    assert names["Acme Corp"]["kind"] == "organization"
    assert names["Beta Labs"]["kind"] == "organization"
    assert "Acme Corporation" in names["Acme Corp"]["aliases"]
    assert names["Acme Corp"]["mention_count"] == 2
    predicates = {(rel["source_name"], rel["predicate"], rel["target_name"]) for rel in extraction["relations"]}
    assert ("Alice", "WORKS_AT", "Acme Corp") in predicates
    assert ("Acme Corp", "ACQUIRED", "Beta Labs") in predicates


def test_passive_reversal_and_relation_dedup():
    text = (
        "Alice founded Acme Corp. Acme Corp was founded by Alice. "
        "Alice works at Acme Corp and Alice lives in Paris."
    )
    extraction = extract_entities(text)
    graph = build_graph(extraction)
    alice, _, _ = graph.resolve("Alice")
    acme, _, _ = graph.resolve("Acme Corp")
    paris, _, _ = graph.resolve("Paris")
    assert alice and acme and paris
    assert paris.kind == "location"
    founded_edges = [
        edge for edge in graph.edges_list()
        if edge.source == alice.id and edge.predicate == "FOUNDED" and edge.target == acme.id
    ]
    assert len(founded_edges) == 1
    assert founded_edges[0].support_count == 2
    assert founded_edges[0].sentence_indices == [0, 1]
    predicates = {edge.predicate for edge in graph.edges_list()}
    assert predicates == {"FOUNDED", "WORKS_AT", "LIVES_IN"}


def test_coordinated_subject_and_generic_relation():
    extraction = extract_entities("Alice and Bob founded Gamma Labs. Bob mentors Carol.")
    graph = build_graph(extraction)
    alice, _, _ = graph.resolve("Alice")
    bob, _, _ = graph.resolve("Bob")
    gamma, _, _ = graph.resolve("Gamma Labs")
    carol, _, _ = graph.resolve("Carol")
    assert alice and bob and gamma and carol
    founded = {
        edge.source for edge in graph.edges_list()
        if edge.predicate == "FOUNDED" and edge.target == gamma.id
    }
    assert founded == {alice.id, bob.id}
    assert any(edge.predicate == "MENTORS" for edge in graph.edges_list())
    assert carol.kind == "person"


def test_graph_indexes():
    graph = build_graph(
        "Alice works at Acme Corp. Acme Corp acquired Beta Labs. Alice lives in Paris."
    )
    assert graph.entity_count == 4
    assert graph.relationship_count == 3
    alice, _, _ = graph.resolve("Alice")
    acme, _, _ = graph.resolve("Acme Corp")
    beta, _, _ = graph.resolve("Beta Labs")
    assert alice and acme and beta
    assert len(graph.out_index[alice.id]) == 2
    assert len(graph.in_index[acme.id]) == 1
    assert set(graph.kind_index["organization"]) == {acme.id, beta.id}
    assert graph.alias_index["acme corporation"] == acme.id
    assert {neighbor["name"] for neighbor in graph.neighbors(alice.id)} == {"Acme Corp", "Paris"}
    assert graph.neighbors(alice.id, predicate="WORKS_AT")[0]["name"] == "Acme Corp"


def test_traversal_and_shortest_path():
    graph = build_graph(
        "Alice works at Acme Corp. Acme Corp acquired Beta Labs. Beta Labs supplies Widget Co."
    )
    alice, _, _ = graph.resolve("Alice")
    acme, _, _ = graph.resolve("Acme Corp")
    beta, _, _ = graph.resolve("Beta Labs")
    widget, _, _ = graph.resolve("Widget Co")
    assert alice and acme and beta and widget
    traversal = graph.traverse(alice.id, depth=3)
    distances = {node["name"]: node["distance"] for node in traversal["nodes"]}
    assert distances == {"Alice": 0, "Acme Corp": 1, "Beta Labs": 2, "Widget Co": 3}
    shallow = graph.traverse(alice.id, depth=1)
    assert {node["name"] for node in shallow["nodes"]} == {"Alice", "Acme Corp"}
    path = graph.shortest_path(alice.id, widget.id, max_depth=3)
    assert path == [alice.id, acme.id, beta.id, widget.id]
    filtered = graph.traverse(acme.id, depth=1, predicate="ACQUIRED", direction="out")
    assert [node["name"] for node in filtered["nodes"]] == ["Acme Corp", "Beta Labs"]


def test_query_and_respond():
    graph = build_graph("Alice works at Acme Corp. Alice lives in Paris.")
    result = query(graph, "Acme Corp")
    assert result["found"] is True
    assert result["match_type"] in {"exact", "alias"}
    assert result["entity"]["name"] == "Acme Corp"
    assert len(result["relations"]) == 1
    assert result["relations"][0]["predicate"] == "WORKS_AT"
    assert result["neighbors"][0]["name"] == "Alice"
    response = respond(graph, "Alice")
    assert response["found"] is True
    assert "Alice (person)" in response["answer"]
    assert "works at Acme Corp" in response["answer"]
    assert "lives in Paris" in response["answer"]
    partial = query(graph, "Acm")
    assert partial["found"] is True
    assert partial["match_type"] == "partial"


def test_unknown_and_ambiguous_queries():
    graph = build_graph("Alice works at Acme Corp. Acme Labs works at Beta Corp.")
    ambiguous = query(graph, "Acme")
    assert ambiguous["found"] is False
    assert ambiguous["diagnostics"][0]["code"] == "KG_AMBIGUOUS_ENTITY"
    assert len(ambiguous["candidates"]) == 2
    missing = respond(graph, "Nobody")
    assert missing["found"] is False
    assert missing["diagnostics"][0]["code"] == "KG_UNKNOWN_ENTITY"
    assert missing["answer"].startswith("No entity matching")
    lonely = build_graph("Alice founded Acme Corp.")
    empty = query(lonely, "Alice", relation="ACQUIRED")
    assert empty["found"] is True
    assert empty["relations"] == []
    assert empty["diagnostics"][0]["code"] == "KG_NO_RELATIONS"


def test_run_pipeline_is_compatible_and_extended():
    result = run_pipeline("Alice works at Acme Corp.", query_name="Alice")
    assert result["entity_count"] == 2
    assert result["relationship_count"] == 1
    assert result["query_result"]["found"] is True
    assert result["query_result"]["entity"]["name"] == "Alice"
    assert result["document"]["sentence_count"] == 1
    assert isinstance(result["diagnostics"], list)
    without_query = run_pipeline("Alice works at Acme Corp.")
    assert "query_result" not in without_query
    filtered = run_pipeline("Alice works at Acme Corp. Alice lives in Paris.", "Alice", relation="LIVES_IN")
    assert len(filtered["query_result"]["relations"]) == 1
    assert filtered["query_result"]["relations"][0]["predicate"] == "LIVES_IN"
    with _raises(InputValidationError):
        run_pipeline("Alice works at Acme Corp.", query_name="")
    with _raises(InputValidationError):
        run_pipeline(42)  # type: ignore[arg-type]


def test_serialization_round_trip_and_determinism():
    text = "Alice works at Acme Corp. Acme Corp acquired Beta Labs. Alice lives in Paris."
    first = build_graph(text)
    second = build_graph(text)
    assert first.to_dict() == second.to_dict()
    restored = KnowledgeGraph.from_dict(first.to_dict())
    assert restored.entity_count == first.entity_count
    assert restored.relationship_count == first.relationship_count
    assert restored.to_dict()["indexes"] == first.to_dict()["indexes"]
    assert query(restored, "Alice")["found"] is True
    assert respond(restored, "Alice")["answer"] == respond(first, "Alice")["answer"]
    with _raises(InputValidationError):
        KnowledgeGraph.from_dict({"nodes": "bad"})
    with _raises(InputValidationError):
        query(first, "Alice", depth=99)
    with _raises(InputValidationError):
        query(first, "Alice", direction="sideways")
    with _raises(InputValidationError):
        build_graph(123)  # type: ignore[arg-type]


def test_empty_graph_and_invalid_extraction_inputs():
    result = run_pipeline("the quick brown fox jumps over the lazy dog")
    assert result["entity_count"] == 0
    assert result["relationship_count"] == 0
    codes = {item["code"] for item in result["diagnostics"]}
    assert "KG_NO_ENTITIES" in codes
    assert "KG_EMPTY_GRAPH" in codes
    graph = build_graph({
        "entities": [],
        "relations": [{"source": "missing", "predicate": "", "target": "missing"}],
    })
    assert graph.entity_count == 0
    assert any(item["code"] == "KG_INVALID_RELATION_SKIPPED" for item in graph.diagnostics)
    with _raises(InputValidationError):
        extract_entities({"invalid": True})
```

## Examples

### Build a graph and inspect its summary

```python
result = run_pipeline(
    "Alice works at Acme Corp. Acme Corp acquired Beta Labs. Alice lives in Paris."
)
print(result["entity_count"], result["relationship_count"])
print([entity["name"] for entity in result["entities"]])
```

```text
4 3
['Alice', 'Acme Corp', 'Beta Labs', 'Paris']
```

### Ask a natural language style query

```python
graph = build_graph("Alice works at Acme Corp. Alice lives in Paris.")
response = respond(graph, "Alice", depth=2)
print(response["answer"])
print(response["traversal"]["nodes"])
```

```text
Alice (person) has 2 relationship(s): Alice lives in Paris; Alice works at Acme Corp.
[{'id': 'alice', 'name': 'Alice', 'kind': 'person', 'distance': 0}, {'id': 'acme-corp', 'name': 'Acme Corp', 'kind': 'organization', 'distance': 1}, {'id': 'paris', 'name': 'Paris', 'kind': 'location', 'distance': 1}]
```

### Filter relationships and traverse

```python
graph = build_graph(
    "Alice works at Acme Corp. Acme Corp acquired Beta Labs. Beta Labs supplies Widget Co."
)
alice = graph.resolve("Alice")[0]
widget = graph.resolve("Widget Co")[0]
print(graph.shortest_path(alice.id, widget.id, max_depth=3))
print(graph.traverse(alice.id, depth=2, direction="out")["nodes"])
```

```text
['alice', 'acme-corp', 'beta-labs', 'widget-co']
[{'id': 'alice', 'name': 'Alice', 'kind': 'person', 'distance': 0}, {'id': 'acme-corp', 'name': 'Acme Corp', 'kind': 'organization', 'distance': 1}, {'id': 'beta-labs', 'name': 'Beta Labs', 'kind': 'organization', 'distance': 2}]
```

### Handle an unknown query

```python
graph = build_graph("Alice works at Acme Corp.")
response = respond(graph, "Unknown Entity")
print(response["found"], response["answer"])
print(response["diagnostics"][0]["code"])
```

```text
False No entity matching 'Unknown Entity' was found in the knowledge graph.
KG_UNKNOWN_ENTITY
```

## Conformance

- [ ] `ingest` normalizes quotes, whitespace, paragraphs and sentence boundaries.
- [ ] `ingest` rejects empty text, non-string input and out-of-range chunk sizes.
- [ ] `extract_entities` produces deterministic entity and relation dictionaries.
- [ ] Curated relations cover employment, founding, acquisition, location and leadership cues.
- [ ] Passive constructions reverse relation direction correctly.
- [ ] Coordinated subjects propagate the shared predicate to each subject.
- [ ] Canonical keys merge `Corp`/`Corporation`, `Inc`/`Incorporated`, `Ltd`/`Limited`, and `Co`/`Company`.
- [ ] `build_graph` exposes node, edge, outgoing, incoming, kind and alias indexes.
- [ ] Duplicate edges merge support counts, confidence and evidence sentence indices.
- [ ] `query` resolves ids, exact names, aliases and unique substrings.
- [ ] Ambiguous and unknown queries return diagnostics and candidate lists.
- [ ] Traversal respects depth, direction and predicate filters.
- [ ] `shortest_path` returns the deterministic shortest node path or `None`.
- [ ] `respond` preserves structured fields and adds a readable `answer`.
- [ ] `run_pipeline` remains compatible with `entity_count`, `relationship_count`, and `query_result`.
- [ ] Graph serialization round-trips nodes, edges and indexes deterministically.
- [ ] No network calls, filesystem writes, randomness or third-party imports are used.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| non-string text | `InputValidationError: text must be a string` | pass a Python string |
| empty or whitespace text | `InputValidationError: text must contain at least one non-whitespace character` | supply at least one sentence |
| oversized text | `InputValidationError: text exceeds the maximum length` | split the input into chunks below 1,000,000 characters |
| invalid chunk size | `InputValidationError: chunk_size must be an integer between 1 and 100000` | pass a positive integer within bounds |
| no detectible entities | diagnostic `KG_NO_ENTITIES` and `KG_EMPTY_GRAPH` | use capitalized names or relation cues |
| duplicate surface forms | diagnostic `KG_ENTITY_DEDUPLICATED` or `KG_DUPLICATE_ENTITIES_MERGED` | inspect `aliases` and `mention_count` on the node |
| duplicate relations | diagnostic `KG_DUPLICATE_EDGES_MERGED` | inspect `support_count` and `sentence_indices` |
| malformed relation record | diagnostic `KG_INVALID_RELATION_SKIPPED` | provide source, predicate and target fields |
| missing relation endpoint | diagnostic `KG_IMPLICIT_ENTITY_ADDED` | include the endpoint entity in extraction output |
| unknown query entity | diagnostic `KG_UNKNOWN_ENTITY` with `found=False` | check spelling or query a known alias |
| ambiguous partial query | diagnostic `KG_AMBIGUOUS_ENTITY` with `candidates` | query the full entity name or id |
| empty filtered relations | diagnostic `KG_NO_RELATIONS` | relax the predicate filter or direction |
| invalid query depth | `InputValidationError: depth must be an integer between 0 and 5` | pass depth from 0 to 5 |
| invalid direction | `InputValidationError: direction must be 'out', 'in', or 'both'` | use a supported direction value |
| malformed serialized graph | `InputValidationError: serialized graph must include 'nodes' and 'edges' lists` | pass output from `to_dict()` |

## Quick Reference

- Entry points: `ingest`, `extract_entities`, `build_graph`, `query`, `respond`, `run_pipeline`.
- Graph class: `KnowledgeGraph` with `add_entity`, `add_edge`, `resolve`, `outgoing`, `incoming`, `incident`, `neighbors`, `traverse`, `shortest_path`, `to_dict`, `from_dict`.
- Document keys: `text`, `paragraphs`, `sentences`, `words`, `tokens`, `chunks`, `stats`, `diagnostics`.
- Extraction keys: `entities`, `relations`, `diagnostics`.
- Entity keys: `id`, `name`, `kind`, `aliases`, `mention_count`, `sentence_indices`, `confidence`.
- Edge keys: `id`, `source`, `source_name`, `predicate`, `target`, `target_name`, `confidence`, `support_count`, `weight`, `sentence_indices`.
- Query keys: `query`, `found`, `match_type`, `entity`, `relations`, `neighbors`, `traversal`, `candidates`, `diagnostics`.
- Answer keys: all query keys plus `answer`.
- Pipeline keys: `entity_count`, `relationship_count`, `entities`, `relationships`, `document`, `diagnostics`, optional `query_result`.
- Validation errors derive from `KnowledgeGraphError`, which subclasses `ValueError`.
- Maximum query and traversal depth: `MAX_QUERY_DEPTH = 5`.

## Related Modules

- `content-pipeline` — upstream text ingestion, classification and summarization stages.
- `multi-agent-debate` — consumes graph evidence and structured propositions for debate.
- `data-pipeline` — ETL workflow patterns with parallel validation stages.
- `system` — advanced project entry that composes the knowledge graph module.

## References

- MAM specification: `spec/SPEC.md`
- MAM workflow grammar: `spec/grammar/workflow-grammar.bnf`
- MAM full design notes: `plan-doc/full-mam.md`
- Advanced project overview: `modules/examples/advanced/README.md`
- Python standard library: `dataclasses`, `re`, `unicodedata`, `typing`
