---
# MAM Metadata
id: content-pipeline
name: Content Pipeline Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Multi step content pipeline with branching and parallel execution.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - workflow
  - pipeline
  - content
  - advanced

dependencies: []

capabilities:
  - ingest
  - classify
  - summarize
  - analyze-sentiment
  - merge

permissions:
  filesystem:
    - read
  python:
    - sandbox
---

# Content Pipeline Workflow

## Purpose

A deterministic, offline content analysis workflow that ingests raw text,
classifies its content type, runs parallel enrichment stages for extractive
summarization and lexicon-based sentiment analysis, and merges the results
into a structured output document. The pipeline is represented as an explicit
parallel-capable plan: stages declare dependencies, `Summarize` and
`SentimentAnalysis` share the `enrich` parallel group and execute at the same
topological level, and execution records each stage, level and group.

The implementation is pure Python 3.12 using only the standard library. It
performs no network access and no filesystem writes. Every stage accepts raw
text or an ingested document and returns plain dictionaries with stable keys,
deterministic ordering and diagnosable edge cases. Classification uses
weighted keyword lexicons plus structural signals with an explicit fallback;
summarization ranks sentences by keyword frequency, position and cue phrases
without randomness; sentiment analysis uses tuned positive and negative
lexicons with negation windows and intensifier scaling; merging validates all
stage outputs before emitting the final structure.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| text | string | Yes | Raw content to process; normalized, segmented and analyzed |
| max_sentences | int | No | Maximum sentences in the extractive summary (1-20, default 3) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| content_type | string | Detected content type: `article`, `news`, `technical`, `documentation`, `email`, `review`, or `social` |
| summary | string | Extractive summary composed of the highest-scoring sentences |
| sentiment | string | Detected sentiment label: `positive`, `negative`, or `neutral` |
| word_count | int | Normalized word count from the ingestion stage |
| sentence_count | int | Number of sentences in the normalized input |
| keywords | list | Highest-frequency content keywords extracted for summarization |
| classification | object | Classifier confidence, full category scores and signals |
| sentiment_details | object | Compound score, raw score, polarity hits and token matches |
| summary_details | object | Selected sentence count, total sentence count and compression ratio |
| plan | object | Serialized parallel-capable pipeline plan with levels and groups |
| execution | object | Execution levels, stage log, parallel groups and completion count |
| diagnostics | list | Deterministic diagnostic records with `code`, `severity` and `message` |

## Capabilities

### ingest

Validate and normalize raw text. Maps typographic quotes and dashes to ASCII,
collapses whitespace while preserving blank-line paragraph boundaries, splits
sentences with abbreviation and decimal awareness, tokenizes words and
produces statistics (character count, word count, sentence count, paragraph
count, average sentence length and estimated reading time). Emits
`CP_SHORT_TEXT` for inputs under five words.

### classify

Assign one of seven content types using weighted keyword lexicons for `news`,
`email`, `technical`, `review`, `social`, `documentation` and `article`.
Structural signals add weight for Markdown headings and code fences, email
greetings or addresses, hashtags and mentions, and short expressive posts.
Categories are ranked by score with a fixed tie-break order; when no signal is
present the classifier falls back to `article` with lower confidence and a
`CP_FALLBACK_CLASSIFICATION` diagnostic. Returns all category scores, the top
signals and a bounded confidence value.

### summarize

Produce a deterministic extractive summary. Content tokens are counted to
build keyword frequencies; each sentence is scored from keyword coverage,
density normalization, position (opening and closing sentence bonuses), cue
phrases such as `summary` or `result`, and length sanity penalties. The top
`max_sentences` sentences are selected with stable tie-breaking and returned
in their original document order, preserving punctuation. Also reports
compression ratio, top keywords and a `CP_SUMMARY_TRUNCATED` diagnostic when
sentences were omitted.

### analyze-sentiment

Score text with a built-in positive and negative sentiment lexicon. Each match
is adjusted by up to three preceding tokens: negators flip polarity and
intensifiers scale magnitude (for example `very` increases weight, `slightly`
decreases it). The raw sum is squashed with `tanh(raw / 4)` into the `[-1, 1]`
compound range; labels are `positive` at `compound >= 0.25`, `negative` at
`compound <= -0.25`, and `neutral` otherwise. Returns hit counts, the ordered
match list and a `CP_NO_SENTIMENT_CUES` diagnostic when no lexicon terms match.

### merge

Validate the outputs of ingestion, classification, summarization and
sentiment analysis, then combine them into a single structured result. Missing
or malformed stage dictionaries, invalid labels or invalid plans raise
`InputValidationError` or `PipelineError`. The merged result includes the
compatibility fields `content_type`, `summary`, `sentiment`, and `word_count`
plus rich nested details, the serialized plan and collected diagnostics.

## Rules

- Normalize input before analysis and reject empty or non-string input.
- Run enrichment stages in parallel according to `PipelinePlan.execution_levels()`.
- Keep extraction, classification, summarization and sentiment deterministic:
  identical input produces identical output dictionaries.
- Return structured output only; all public results use JSON-compatible values.
- Validate requirements at every public entry point and raise explicit errors
  for invalid types, bounds, document shapes and stage payloads.
- Never access the network, write files, read environment secrets, use
  randomness, or import third-party packages.
- Preserve sentence order in summaries even when sentence scores are non-monotonic.
- Preserve compatibility with `run_pipeline(text, max_sentences=3)` and its
  `content_type`, `summary`, `sentiment`, and `word_count` keys.
- Treat the pipeline plan as the single source of truth for stage dependencies,
  parallel groups and execution levels.

## Workflow Definition

module ContentPipeline

type:
    workflow

steps:
    - Ingest
    - Classify
    - Branch:
        parallel:
            - Summarize
            - SentimentAnalysis
    - Merge
    - Output

## Step: Ingest

module Ingest

type:
    tool

provider:
    python

capabilities:
    - read
    - normalize

## Step: Classify

module Classify

type:
    tool

provider:
    python

capabilities:
    - classify
    - tag

## Step: Summarize

module Summarize

type:
    tool

provider:
    python

capabilities:
    - summarize
    - extract-key-points

## Step: SentimentAnalysis

module SentimentAnalysis

type:
    tool

provider:
    python

capabilities:
    - analyze-sentiment
    - score

## Step: Merge

module Merge

type:
    tool

provider:
    python

capabilities:
    - merge
    - format

## Step: Output

module Output

type:
    tool

provider:
    python

capabilities:
    - write
    - export

## Workflow

```mermaid
flowchart TD
    Text[Raw Text] --> Ingest
    Ingest --> Classify
    Classify --> Summarize
    Classify --> Sentiment[Sentiment Analysis]
    Summarize --> Merge
    Sentiment --> Merge
    Merge --> Output
    Output --> Result[Structured Output]
```

## Python

```python
"""Deterministic content analysis pipeline with parallel-capable plan."""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
import math
import re
import unicodedata
from typing import Any, Iterable

MAX_INPUT_CHARS = 1_000_000
MAX_SENTENCES = 20
MAX_KEYWORDS = 8


class PipelineError(ValueError):
    """Base error for content pipeline operations."""


class InputValidationError(PipelineError):
    """Raised when stage inputs or structured payloads are invalid."""


class PipelineExecutionError(PipelineError):
    """Raised when a pipeline plan cannot be executed."""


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
_CONTENT_TOKEN_RE = re.compile(r"[a-z0-9]+")
_SENTIMENT_TOKEN_RE = re.compile(r"[a-z]+(?:'[a-z]+)?")
_ABBREVIATIONS = {
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "no", "fig",
    "e.g", "i.e", "u.s", "u.k", "etc",
}
_STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "also", "am",
    "an", "and", "any", "are", "as", "at", "be", "because", "been", "before",
    "being", "below", "between", "both", "but", "by", "can", "could", "did",
    "do", "does", "doing", "down", "during", "each", "few", "for", "from",
    "further", "had", "has", "have", "having", "he", "her", "here", "hers",
    "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is",
    "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no",
    "nor", "not", "now", "of", "off", "on", "once", "only", "or", "other",
    "our", "ours", "ourselves", "out", "over", "own", "same", "she", "should",
    "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
    "themselves", "then", "there", "these", "they", "this", "those", "through",
    "to", "too", "under", "until", "up", "very", "was", "we", "were", "what",
    "when", "where", "which", "while", "who", "whom", "why", "will", "with",
    "would", "you", "your", "yours", "yourself", "yourselves",
}
_CATEGORY_ORDER = (
    "article", "news", "technical", "documentation", "email", "review", "social",
)
_CATEGORY_KEYWORDS: dict[str, dict[str, float]] = {
    "article": {
        "analysis": 2.0, "research": 2.0, "study": 2.0, "article": 2.5,
        "report": 1.0, "explains": 2.0, "discusses": 2.0, "argues": 2.0,
        "evidence": 1.0, "perspective": 2.0, "overview": 1.0,
    },
    "news": {
        "breaking": 3.0, "reported": 2.0, "report": 1.0, "according": 2.0,
        "press": 2.0, "journalist": 3.0, "correspondent": 3.0, "official": 2.0,
        "government": 2.0, "minister": 2.0, "police": 2.0, "today": 1.0,
        "yesterday": 1.0, "announced": 2.0, "statement": 2.0, "headline": 3.0,
    },
    "technical": {
        "api": 3.0, "function": 2.0, "class": 2.0, "install": 2.0,
        "configuration": 2.5, "config": 2.0, "code": 2.0, "algorithm": 3.0,
        "system": 1.0, "module": 2.0, "architecture": 2.0, "database": 2.0,
        "server": 2.0, "deployment": 2.0, "specification": 2.0, "python": 2.0,
        "endpoint": 2.0, "runtime": 2.0, "parameter": 2.0, "compile": 2.0,
        "software": 1.0,
    },
    "documentation": {
        "usage": 3.0, "example": 2.0, "parameter": 2.0, "returns": 2.0,
        "reference": 2.0, "guide": 3.0, "chapter": 3.0, "section": 2.0,
        "overview": 2.0, "purpose": 2.0, "summary": 1.0, "introduction": 2.0,
        "note": 1.0,
    },
    "email": {
        "dear": 3.0, "hello": 2.0, "hi": 1.0, "regards": 2.0,
        "sincerely": 3.0, "subject": 2.0, "attached": 2.0, "please": 1.0,
        "thanks": 2.0, "meeting": 1.0,
    },
    "review": {
        "review": 3.0, "rating": 3.0, "stars": 2.0, "recommend": 3.0,
        "recommended": 3.0, "pros": 2.0, "cons": 2.0, "loved": 2.0,
        "disappointed": 2.0, "product": 2.0, "purchase": 2.0, "quality": 2.0,
        "battery": 1.0,
    },
    "social": {
        "lol": 3.0, "omg": 3.0, "excited": 2.0, "loving": 2.0,
        "awesome": 2.0, "share": 2.0, "follow": 2.0, "post": 2.0,
        "thread": 2.0, "update": 1.0, "just": 1.0,
    },
}
_POSITIVE_LEXICON: dict[str, float] = {
    "amazing": 2.6, "awesome": 2.4, "benefit": 1.4, "benefits": 1.4,
    "best": 2.5, "better": 1.5, "clean": 1.2, "clear": 1.4, "delighted": 2.4,
    "effective": 1.8, "efficient": 1.8, "enjoy": 1.8, "enjoyed": 2.0,
    "excellent": 2.8, "favorite": 2.0, "fast": 1.0,
    "good": 2.0, "grateful": 2.0, "great": 2.4, "happy": 2.0, "helpful": 1.8,
    "impressive": 2.2, "improve": 1.5, "improved": 1.7, "improves": 1.6,
    "innovative": 2.0, "love": 2.5, "loved": 2.3, "nice": 1.5,
    "optimistic": 1.8, "perfect": 2.5, "pleasant": 1.8, "positive": 1.5,
    "recommend": 2.2, "recommended": 2.2, "reliable": 1.8, "robust": 1.8,
    "secure": 1.5, "stable": 1.5, "strong": 1.6, "success": 2.0,
    "successful": 2.2, "valuable": 2.0, "win": 1.6, "wins": 1.6,
}
_NEGATIVE_LEXICON: dict[str, float] = {
    "angry": 2.0, "annoying": 1.8, "awful": 2.8, "bad": 2.0, "broken": 2.2,
    "bug": 1.2, "bugs": 1.5, "confusing": 1.8, "complex": 1.0, "crash": 2.2,
    "crashed": 2.3, "damage": 2.0, "danger": 1.9, "dangerous": 2.2,
    "difficult": 1.2, "disappointed": 2.2, "disappointing": 2.3,
    "error": 1.4, "errors": 1.5, "expensive": 1.3, "fail": 2.0,
    "failed": 2.2, "failure": 2.2, "frustrated": 2.0, "frustrating": 2.0,
    "hard": 1.2, "harmful": 2.2, "hate": 2.5, "hated": 2.5, "issue": 1.1,
    "issues": 1.2, "loss": 1.8, "lost": 1.5, "messy": 1.5, "negative": 1.5,
    "poor": 2.0, "problem": 1.5, "problems": 1.7, "risk": 1.3, "risky": 1.6,
    "sad": 1.8, "slow": 1.3, "terrible": 3.0, "unreliable": 2.2,
    "unsafe": 2.2, "unstable": 2.0, "useless": 2.4, "weak": 1.6,
    "worst": 2.8, "worse": 2.2, "wrong": 1.5, "inaccurate": 1.8,
}
_NEGATORS = {
    "not", "no", "never", "hardly", "barely", "rarely", "without",
    "cannot", "can't", "won't", "don't", "doesn't", "didn't", "isn't",
    "aren't", "wasn't", "weren't",
}
_INTENSIFIERS: dict[str, float] = {
    "very": 1.5, "extremely": 1.8, "really": 1.4, "so": 1.3,
    "highly": 1.5, "incredibly": 1.8, "slightly": 0.7, "somewhat": 0.8,
    "quite": 1.2,
}
_CUE_RE = re.compile(
    r"\b(?:summary|key|important|result|results|conclusion|therefore|overall|finally)\b",
    re.I,
)
_HEADING_RE = re.compile(r"(?m)^#{1,6}\s+")
_CODE_FENCE_RE = re.compile(r"```")
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_GREETING_RE = re.compile(r"^\s*(?:dear|hello|hi|hey)\b", re.I)
_HASHTAG_RE = re.compile(r"(?<!\w)#[A-Za-z0-9_]+")
_MENTION_RE = re.compile(r"(?<!\w)@[A-Za-z0-9_]+")


@dataclass(frozen=True, slots=True)
class StageSpec:
    """A stage declaration inside a pipeline plan."""

    name: str
    stage_type: str
    depends_on: tuple[str, ...] = ()
    parallel_group: str | None = None
    description: str = ""

    def to_dict(self) -> dict[str, Any]:
        """Serialize the stage declaration."""
        return {
            "name": self.name,
            "stage_type": self.stage_type,
            "depends_on": list(self.depends_on),
            "parallel_group": self.parallel_group,
            "description": self.description,
        }


@dataclass(frozen=True, slots=True)
class PipelinePlan:
    """A dependency-ordered plan capable of representing parallel stages."""

    stages: tuple[StageSpec, ...]

    def stage_names(self) -> list[str]:
        """Return stage names in declaration order."""
        return [stage.name for stage in self.stages]

    def validate(self) -> list[str]:
        """Validate stage declarations, dependencies, parallel groups and cycles."""
        errors: list[str] = []
        if not self.stages:
            errors.append("plan must declare at least one stage")
            return errors
        seen: set[str] = set()
        for stage in self.stages:
            if not isinstance(stage, StageSpec):
                errors.append("plan stages must be StageSpec instances")
                continue
            if not stage.name or not stage.name.strip():
                errors.append("stage name must be non-empty")
            elif stage.name in seen:
                errors.append(f"duplicate stage: {stage.name}")
            else:
                seen.add(stage.name)
        names = {stage.name for stage in self.stages if isinstance(stage, StageSpec)}
        groups: dict[str, list[str]] = {}
        for stage in self.stages:
            if not isinstance(stage, StageSpec):
                continue
            for dependency in stage.depends_on:
                if dependency == stage.name:
                    errors.append(f"stage {stage.name} depends on itself")
                elif dependency not in names:
                    errors.append(
                        f"stage {stage.name} has unknown dependency {dependency}"
                    )
            if stage.parallel_group:
                groups.setdefault(stage.parallel_group, []).append(stage.name)
        for group, members in sorted(groups.items()):
            if len(members) < 2:
                errors.append(
                    f"parallel group {group} must contain at least two stages"
                )
        if not errors and self._has_cycle():
            errors.append("plan contains a dependency cycle")
        return errors

    def _has_cycle(self) -> bool:
        """Return true when the dependency graph contains a cycle."""
        dependencies = {stage.name: set(stage.depends_on) for stage in self.stages}
        visited: set[str] = set()
        active: set[str] = set()

        def visit(name: str) -> bool:
            if name in active:
                return True
            if name in visited:
                return False
            visited.add(name)
            active.add(name)
            for dependency in dependencies.get(name, set()):
                if dependency in dependencies and visit(dependency):
                    return True
            active.remove(name)
            return False

        return any(visit(stage.name) for stage in self.stages)

    def execution_levels(self) -> list[list[str]]:
        """Return topological execution levels preserving declaration order."""
        errors = self.validate()
        if errors:
            raise PipelineExecutionError(
                "invalid pipeline plan: " + "; ".join(errors)
            )
        remaining = {stage.name for stage in self.stages}
        order = {stage.name: index for index, stage in enumerate(self.stages)}
        dependencies = {
            stage.name: set(stage.depends_on) for stage in self.stages
        }
        levels: list[list[str]] = []
        completed: set[str] = set()
        while remaining:
            ready = [
                stage.name for stage in self.stages
                if stage.name in remaining
                and dependencies[stage.name] <= completed
            ]
            if not ready:
                raise PipelineExecutionError("plan contains a dependency cycle")
            ready.sort(key=lambda name: order[name])
            levels.append(ready)
            completed.update(ready)
            remaining.difference_update(ready)
        return levels

    def parallel_groups(self) -> dict[str, list[str]]:
        """Return parallel group names mapped to sorted member stage names."""
        groups: dict[str, list[str]] = {}
        for stage in self.stages:
            if stage.parallel_group:
                groups.setdefault(stage.parallel_group, []).append(stage.name)
        return {
            name: sorted(members)
            for name, members in sorted(groups.items())
        }

    def to_dict(self) -> dict[str, Any]:
        """Serialize the plan with levels, groups and validation status."""
        errors = self.validate()
        return {
            "stages": [stage.to_dict() for stage in self.stages],
            "levels": [] if errors else self.execution_levels(),
            "parallel_groups": self.parallel_groups(),
            "valid": not errors,
            "errors": errors,
        }


def build_plan() -> PipelinePlan:
    """Build the canonical content pipeline plan."""
    return PipelinePlan(stages=(
        StageSpec(
            "Ingest", "stage", (), None,
            "Normalize and segment raw text",
        ),
        StageSpec(
            "Classify", "stage", ("Ingest",), None,
            "Detect content type from weighted lexicons and structure",
        ),
        StageSpec(
            "Summarize", "parallel", ("Classify",), "enrich",
            "Produce a deterministic extractive summary",
        ),
        StageSpec(
            "SentimentAnalysis", "parallel", ("Classify",), "enrich",
            "Score sentiment with lexicon, negation and intensifiers",
        ),
        StageSpec(
            "Merge", "merge", ("Summarize", "SentimentAnalysis"), None,
            "Validate and combine stage outputs",
        ),
        StageSpec(
            "Output", "output", ("Merge",), None,
            "Emit the structured pipeline result",
        ),
    ))


def normalize_text(text: str) -> str:
    """Normalize whitespace, quotes and paragraph boundaries."""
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
        token = (
            token_source.split()[-1].rstrip(".!?\"'").lower()
            if token_source
            else ""
        )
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


def _diagnostic(code: str, severity: str, message: str) -> dict[str, str]:
    """Create a diagnostic record."""
    return {"code": code, "severity": severity, "message": message}


def ingest(text: str) -> dict[str, Any]:
    """Normalize raw text into sentences, tokens, words and statistics."""
    normalized = normalize_text(text)
    if not normalized:
        raise InputValidationError(
            "text must contain at least one non-whitespace character"
        )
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
    sentence_count = len(sentences)
    word_count = len(words)
    reading_time = 0 if word_count == 0 else max(1, round(word_count / 200.0 * 60.0))
    diagnostics: list[dict[str, str]] = []
    if word_count < 5:
        diagnostics.append(_diagnostic(
            "CP_SHORT_TEXT",
            "info",
            "Input contains fewer than five words; analysis confidence is limited.",
        ))
    return {
        "text": normalized,
        "paragraphs": paragraphs,
        "sentences": sentences,
        "words": words,
        "tokens": tokens,
        "stats": {
            "char_count": len(normalized),
            "word_count": word_count,
            "sentence_count": sentence_count,
            "paragraph_count": len(paragraphs),
            "avg_sentence_length": (
                round(word_count / sentence_count, 1) if sentence_count else 0.0
            ),
            "reading_time_seconds": reading_time,
        },
        "diagnostics": diagnostics,
    }


def _ensure_document(source: str | dict[str, Any]) -> dict[str, Any]:
    """Coerce raw text or an ingested document into a validated document."""
    if isinstance(source, str):
        return ingest(source)
    if isinstance(source, dict):
        sentences = source.get("sentences")
        stats = source.get("stats")
        tokens = source.get("tokens")
        if (
            isinstance(source.get("text"), str)
            and isinstance(sentences, list)
            and sentences
            and all(isinstance(sentence, str) for sentence in sentences)
            and isinstance(stats, dict)
            and isinstance(tokens, list)
        ):
            return source
        if isinstance(source.get("text"), str):
            return ingest(source["text"])
    raise InputValidationError(
        "source must be text or an ingested document dictionary"
    )


def classify(source: str | dict[str, Any]) -> dict[str, Any]:
    """Classify content type using weighted keywords and structural signals."""
    document = _ensure_document(source)
    tokens = [str(token) for token in document["tokens"]]
    scores: dict[str, float] = {category: 0.0 for category in _CATEGORY_ORDER}
    term_signals: dict[str, dict[str, float]] = {
        category: {} for category in _CATEGORY_ORDER
    }
    for token in tokens:
        for category, lexicon in _CATEGORY_KEYWORDS.items():
            weight = lexicon.get(token)
            if weight is not None:
                scores[category] += weight
                term_signals[category][token] = (
                    term_signals[category].get(token, 0.0) + weight
                )
    structural: list[tuple[str, str, float]] = []
    raw_text = document["text"]
    if _HEADING_RE.search(raw_text):
        scores["documentation"] += 2.5
        structural.append(("documentation", "markdown_heading", 2.5))
    if _CODE_FENCE_RE.search(raw_text):
        scores["technical"] += 3.0
        structural.append(("technical", "code_fence", 3.0))
    has_email = bool(_EMAIL_RE.search(raw_text))
    if has_email:
        scores["email"] += 2.0
        structural.append(("email", "email_address", 2.0))
    if _GREETING_RE.search(raw_text):
        scores["email"] += 2.5
        structural.append(("email", "greeting", 2.5))
    hashtags = _HASHTAG_RE.findall(raw_text)
    if hashtags:
        bonus = min(6.0, 2.0 * len(hashtags))
        scores["social"] += bonus
        structural.append(("social", "hashtags", bonus))
    if not has_email and _MENTION_RE.search(raw_text):
        scores["social"] += 1.5
        structural.append(("social", "mention", 1.5))
    if (
        document["stats"].get("word_count", 0) <= 25
        and ("!" in raw_text or hashtags)
    ):
        scores["social"] += 1.0
        structural.append(("social", "short_expressive", 1.0))
    ranked = sorted(
        _CATEGORY_ORDER,
        key=lambda category: (-scores[category], _CATEGORY_ORDER.index(category)),
    )
    top = ranked[0]
    top_score = scores[top]
    second = ranked[1]
    second_score = scores[second]
    diagnostics: list[dict[str, str]] = []
    if top_score <= 0:
        content_type = "article"
        confidence = 0.30
        signals = [{
            "type": "fallback",
            "value": "no strong lexical cues",
            "weight": 0.0,
        }]
        runner_up = None
        diagnostics.append(_diagnostic(
            "CP_FALLBACK_CLASSIFICATION",
            "info",
            "No strong content-type cues were detected; defaulted to article.",
        ))
    else:
        content_type = top
        if top_score + second_score > 0:
            confidence = round(
                min(0.99, 0.35 + 0.55 * (top_score / (top_score + max(second_score, 0.001)))),
                4,
            )
        else:
            confidence = 0.35
        signals = [
            {
                "type": "keyword",
                "value": term,
                "weight": round(weight, 2),
            }
            for term, weight in sorted(
                term_signals[top].items(),
                key=lambda item: (-item[1], item[0]),
            )
        ]
        signals.extend(
            {
                "type": "structure",
                "value": value,
                "weight": round(weight, 2),
            }
            for category, value, weight in structural
            if category == top
        )
        signals.sort(key=lambda item: (-item["weight"], item["type"], item["value"]))
        signals = signals[:10]
        runner_up = second if second_score > 0 else None
    return {
        "content_type": content_type,
        "confidence": confidence,
        "runner_up": runner_up,
        "scores": {
            category: round(scores[category], 2) for category in _CATEGORY_ORDER
        },
        "signals": signals,
        "matched_terms": sorted(term_signals.get(top, {})) if top_score > 0 else [],
        "diagnostics": diagnostics,
    }


def _content_tokens(text: str) -> list[str]:
    """Tokenize text into lowercase content tokens."""
    return [
        token for token in _CONTENT_TOKEN_RE.findall(text.lower())
        if len(token) > 2 and token not in _STOPWORDS
    ]


def summarize(
    source: str | dict[str, Any],
    max_sentences: int = 3,
) -> dict[str, Any]:
    """Produce a deterministic extractive summary of the input text."""
    if (
        isinstance(max_sentences, bool)
        or not isinstance(max_sentences, int)
        or not 1 <= max_sentences <= MAX_SENTENCES
    ):
        raise InputValidationError(
            f"max_sentences must be an integer between 1 and {MAX_SENTENCES}"
        )
    document = _ensure_document(source)
    sentences = [str(sentence) for sentence in document["sentences"]]
    if not sentences:
        raise InputValidationError("document must contain at least one sentence")
    tokens = _content_tokens(document["text"])
    frequencies = Counter(tokens)
    keywords = [
        token for token, _ in sorted(
            frequencies.items(), key=lambda item: (-item[1], item[0])
        )[:MAX_KEYWORDS]
    ]
    keyword_weights = {token: float(frequencies[token]) for token in keywords}
    total = len(sentences)
    scored: list[tuple[int, str, float]] = []
    for index, sentence in enumerate(sentences):
        sentence_tokens = _content_tokens(sentence)
        unique_tokens = set(sentence_tokens)
        if unique_tokens:
            raw_score = sum(keyword_weights.get(token, 0.0) for token in unique_tokens)
            score = raw_score / math.sqrt(len(sentence_tokens))
        else:
            score = 0.0
        if index == 0:
            score += 0.15
        elif index == 1:
            score += 0.07
        if total > 2 and index == total - 1:
            score += 0.05
        if _CUE_RE.search(sentence):
            score += 0.10
        word_count = len(_WORD_RE.findall(sentence))
        if word_count < 4:
            score -= 0.05
        elif word_count > 40:
            score -= 0.10
        scored.append((index, sentence, round(score, 4)))
    if total <= max_sentences:
        selected_entries = list(scored)
    else:
        top_entries = sorted(
            scored, key=lambda entry: (-entry[2], entry[0])
        )[:max_sentences]
        top_indices = {entry[0] for entry in top_entries}
        selected_entries = [
            entry for entry in scored if entry[0] in top_indices
        ]
    selected = [
        {"index": index, "text": sentence, "score": score}
        for index, sentence, score in selected_entries
    ]
    summary = " ".join(item["text"] for item in selected)
    normalized_text = document["text"]
    compression_ratio = (
        round(len(summary) / len(normalized_text), 4)
        if normalized_text
        else 0.0
    )
    diagnostics: list[dict[str, str]] = []
    if len(selected) < total:
        diagnostics.append(_diagnostic(
            "CP_SUMMARY_TRUNCATED",
            "info",
            f"Extracted {len(selected)} of {total} sentence(s) into the summary.",
        ))
    return {
        "summary": summary,
        "selected": selected,
        "sentence_count": len(selected),
        "total_sentences": total,
        "compression_ratio": compression_ratio,
        "keywords": keywords,
        "diagnostics": diagnostics,
    }


def analyze_sentiment(source: str | dict[str, Any]) -> dict[str, Any]:
    """Score sentiment with lexicon, negation and intensifier rules."""
    document = _ensure_document(source)
    tokens = _SENTIMENT_TOKEN_RE.findall(document["text"].lower())
    total_score = 0.0
    matches: list[dict[str, Any]] = []
    positive_hits = 0
    negative_hits = 0
    for index, token in enumerate(tokens):
        base = _POSITIVE_LEXICON.get(token, 0.0)
        if base:
            polarity = "positive"
        else:
            negative_weight = _NEGATIVE_LEXICON.get(token, 0.0)
            if not negative_weight:
                continue
            base = -negative_weight
            polarity = "negative"
        window = tokens[max(0, index - 3):index]
        negated = any(word in _NEGATORS for word in window)
        multiplier = 1.0
        for word in window:
            if word in _INTENSIFIERS:
                multiplier *= _INTENSIFIERS[word]
        signed = base * multiplier * (-1.0 if negated else 1.0)
        weight = round(signed, 4)
        total_score += signed
        if weight > 0:
            positive_hits += 1
        elif weight < 0:
            negative_hits += 1
        matches.append({
            "token": token,
            "polarity": polarity,
            "base": round(base, 2),
            "weight": weight,
            "negated": negated,
            "intensifier": round(multiplier, 4),
        })
    compound = round(math.tanh(total_score / 4.0), 4)
    if compound >= 0.25:
        label = "positive"
    elif compound <= -0.25:
        label = "negative"
    else:
        label = "neutral"
    diagnostics: list[dict[str, str]] = []
    if not matches:
        diagnostics.append(_diagnostic(
            "CP_NO_SENTIMENT_CUES",
            "info",
            "No sentiment lexicon terms were found in the input.",
        ))
    return {
        "sentiment": label,
        "compound": compound,
        "raw_score": round(total_score, 4),
        "positive_hits": positive_hits,
        "negative_hits": negative_hits,
        "matches": matches,
        "lexicon_size": {
            "positive": len(_POSITIVE_LEXICON),
            "negative": len(_NEGATIVE_LEXICON),
        },
        "diagnostics": diagnostics,
    }


def _collect_diagnostics(value: dict[str, Any]) -> list[dict[str, str]]:
    """Return validated diagnostic copies from a stage result."""
    raw = value.get("diagnostics", [])
    if not isinstance(raw, list):
        return []
    return [
        dict(item) for item in raw
        if isinstance(item, dict)
        and isinstance(item.get("code"), str)
        and isinstance(item.get("message"), str)
    ]


def merge(
    ingested: dict[str, Any],
    classification: dict[str, Any],
    summary_result: dict[str, Any],
    sentiment_result: dict[str, Any],
    *,
    plan: PipelinePlan | None = None,
) -> dict[str, Any]:
    """Validate and merge all stage outputs into one structured result."""
    if not isinstance(ingested, dict):
        raise InputValidationError("ingested document must be a dictionary")
    stats = ingested.get("stats")
    if not isinstance(stats, dict):
        raise InputValidationError("ingested document must include a 'stats' dictionary")
    word_count = stats.get("word_count")
    sentence_count = stats.get("sentence_count")
    if (
        isinstance(word_count, bool)
        or not isinstance(word_count, int)
        or word_count < 0
    ):
        raise InputValidationError("ingested stats must include a non-negative integer word_count")
    if (
        isinstance(sentence_count, bool)
        or not isinstance(sentence_count, int)
        or sentence_count < 0
    ):
        raise InputValidationError("ingested stats must include a non-negative integer sentence_count")
    if not isinstance(classification, dict):
        raise InputValidationError("classification result must be a dictionary")
    content_type = classification.get("content_type")
    if not isinstance(content_type, str) or not content_type.strip():
        raise InputValidationError("classification must include a non-empty content_type")
    confidence = classification.get("confidence", 0.0)
    if (
        isinstance(confidence, bool)
        or not isinstance(confidence, (int, float))
        or not 0.0 <= float(confidence) <= 1.0
    ):
        raise InputValidationError("classification confidence must be between 0.0 and 1.0")
    if not isinstance(summary_result, dict):
        raise InputValidationError("summary result must be a dictionary")
    summary = summary_result.get("summary")
    if not isinstance(summary, str):
        raise InputValidationError("summary result must include a string 'summary'")
    if not isinstance(sentiment_result, dict):
        raise InputValidationError("sentiment result must be a dictionary")
    sentiment = sentiment_result.get("sentiment")
    if sentiment not in {"positive", "negative", "neutral"}:
        raise InputValidationError(
            "sentiment must be one of 'positive', 'negative', or 'neutral'"
        )
    compound = sentiment_result.get("compound", 0.0)
    if (
        isinstance(compound, bool)
        or not isinstance(compound, (int, float))
        or not -1.0 <= float(compound) <= 1.0
    ):
        raise InputValidationError("sentiment compound must be between -1.0 and 1.0")
    if plan is None:
        active_plan = build_plan()
    elif isinstance(plan, PipelinePlan):
        active_plan = plan
    else:
        raise InputValidationError("plan must be a PipelinePlan or None")
    plan_errors = active_plan.validate()
    if plan_errors:
        raise PipelineExecutionError(
            "invalid pipeline plan: " + "; ".join(plan_errors)
        )
    diagnostics: list[dict[str, str]] = []
    for stage_result in (ingested, classification, summary_result, sentiment_result):
        diagnostics.extend(_collect_diagnostics(stage_result))
    keywords = summary_result.get("keywords", [])
    if not isinstance(keywords, list):
        keywords = []
    return {
        "content_type": content_type.strip(),
        "summary": summary,
        "sentiment": sentiment,
        "sentiment_score": round(float(compound), 4),
        "word_count": word_count,
        "sentence_count": sentence_count,
        "keywords": [str(keyword) for keyword in keywords],
        "classification": {
            "confidence": round(float(confidence), 4),
            "scores": (
                dict(classification.get("scores", {}))
                if isinstance(classification.get("scores"), dict)
                else {}
            ),
        },
        "sentiment_details": {
            "compound": round(float(compound), 4),
            "positive_hits": sentiment_result.get("positive_hits", 0),
            "negative_hits": sentiment_result.get("negative_hits", 0),
        },
        "summary_details": {
            "selected_sentences": summary_result.get("sentence_count", 0),
            "total_sentences": summary_result.get("total_sentences", 0),
            "compression_ratio": summary_result.get("compression_ratio", 0.0),
        },
        "plan": active_plan.to_dict(),
        "diagnostics": diagnostics,
        "metadata": {
            "pipeline": "content-pipeline",
            "version": "2.0.0",
            "stages": active_plan.stage_names(),
        },
    }


def run_pipeline(text: str, max_sentences: int = 3) -> dict[str, Any]:
    """Ingest, classify, enrich in parallel and merge content analysis."""
    if (
        isinstance(max_sentences, bool)
        or not isinstance(max_sentences, int)
        or not 1 <= max_sentences <= MAX_SENTENCES
    ):
        raise InputValidationError(
            f"max_sentences must be an integer between 1 and {MAX_SENTENCES}"
        )
    plan = build_plan()
    plan_errors = plan.validate()
    if plan_errors:
        raise PipelineExecutionError(
            "pipeline plan is invalid: " + "; ".join(plan_errors)
        )
    document = ingest(text)
    levels = plan.execution_levels()
    spec_by_name = {stage.name: stage for stage in plan.stages}
    stage_state: dict[str, Any] = {}
    execution_log: list[dict[str, Any]] = []
    for level_index, level in enumerate(levels):
        for stage_name in level:
            spec = spec_by_name[stage_name]
            if stage_name == "Ingest":
                stage_value = document
            elif stage_name == "Classify":
                stage_value = classify(stage_state["Ingest"])
            elif stage_name == "Summarize":
                stage_value = summarize(
                    stage_state["Ingest"], max_sentences=max_sentences
                )
            elif stage_name == "SentimentAnalysis":
                stage_value = analyze_sentiment(stage_state["Ingest"])
            elif stage_name == "Merge":
                stage_value = merge(
                    stage_state["Ingest"],
                    stage_state["Classify"],
                    stage_state["Summarize"],
                    stage_state["SentimentAnalysis"],
                    plan=plan,
                )
            elif stage_name == "Output":
                stage_value = dict(stage_state["Merge"])
            else:
                raise PipelineExecutionError(f"unknown pipeline stage: {stage_name}")
            stage_state[stage_name] = stage_value
            execution_log.append({
                "stage": stage_name,
                "level": level_index,
                "parallel_group": spec.parallel_group,
                "status": "ok",
            })
    result = dict(stage_state["Output"])
    result["execution"] = {
        "levels": levels,
        "stages": execution_log,
        "parallel_groups": plan.parallel_groups(),
        "stages_completed": len(execution_log),
    }
    return result
```

## Tests

### Input

```yaml
text: This is a good test document.
```

### Expected

```yaml
content_type: article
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


def test_ingest_normalizes_and_counts():
    text = '  MAM   is a specification-first project. It has "quoted" text.\n\nSecond paragraph here.  '
    document = ingest(text)
    assert document["text"].startswith("MAM is a specification-first project.")
    assert document["stats"]["word_count"] == 13
    assert document["stats"]["sentence_count"] == 3
    assert document["stats"]["paragraph_count"] == 2
    assert document["stats"]["char_count"] == len(document["text"])
    assert document["stats"]["reading_time_seconds"] >= 1
    assert document["tokens"][0] == "mam"
    assert "quoted" in document["tokens"]
    assert "\n\n" in document["text"]
    split_document = ingest("Dr. Alice works at Acme Corp. She is happy.")
    assert split_document["stats"]["sentence_count"] == 2


def test_ingest_rejects_invalid_input():
    with _raises(InputValidationError):
        ingest("")
    with _raises(InputValidationError):
        ingest("   \n\t ")
    with _raises(InputValidationError):
        ingest(None)  # type: ignore[arg-type]
    with _raises(InputValidationError):
        ingest(123)  # type: ignore[arg-type]
    with _raises(InputValidationError):
        ingest("a" * (MAX_INPUT_CHARS + 1))


def test_classify_categories_and_fallback():
    technical = classify(
        "The API endpoint requires configuration. Install the module and call the function to compile the runtime."
    )
    assert technical["content_type"] == "technical"
    assert technical["confidence"] > 0.5
    assert "api" in technical["matched_terms"]
    assert technical["runner_up"] in {"documentation", "article", None}

    email = classify("Dear team, please review the attached report before the meeting. Regards, Alex")
    assert email["content_type"] == "email"
    assert any(signal["value"] == "greeting" for signal in email["signals"])

    review = classify(
        "I bought this product and loved it. My review: five stars, I recommend it. Pros: quality. Cons: none."
    )
    assert review["content_type"] == "review"
    assert "review" in review["matched_terms"]

    documentation = classify(
        "## Usage\n\nThis guide covers the parameter and returns values with an example."
    )
    assert documentation["content_type"] == "documentation"
    assert any(signal["value"] == "markdown_heading" for signal in documentation["signals"])

    news = classify(
        "Breaking news: according to officials, the government announced a new policy today."
    )
    assert news["content_type"] == "news"
    assert "breaking" in news["matched_terms"]

    social = classify("OMG I just got my new phone and I'm so excited! #tech #awesome lol")
    assert social["content_type"] == "social"
    assert any(signal["value"] == "hashtags" for signal in social["signals"])

    fallback = classify("This is a good test document.")
    assert fallback["content_type"] == "article"
    assert fallback["confidence"] == 0.30
    assert fallback["runner_up"] is None
    assert fallback["diagnostics"][0]["code"] == "CP_FALLBACK_CLASSIFICATION"


def test_summarize_extractive_structure_and_bounds():
    text = (
        "MAM is a specification-first format for AI modules. "
        "It combines Markdown documentation with machine-readable metadata. "
        "Teams use MAM to define workflows, agents, and tools. "
        "A summary should keep the most informative sentences. "
        "This final sentence is short."
    )
    result = summarize(text, max_sentences=2)
    assert result["sentence_count"] == 2
    assert result["total_sentences"] == 5
    indices = [item["index"] for item in result["selected"]]
    assert indices == sorted(indices)
    assert result["summary"] == " ".join(item["text"] for item in result["selected"])
    assert result["compression_ratio"] < 1.0
    assert result["keywords"]
    assert result["diagnostics"][0]["code"] == "CP_SUMMARY_TRUNCATED"
    full = summarize(text, max_sentences=5)
    assert full["sentence_count"] == 5
    assert full["diagnostics"] == []
    assert full["summary"] == text
    with _raises(InputValidationError):
        summarize(text, max_sentences=0)
    with _raises(InputValidationError):
        summarize(text, max_sentences=MAX_SENTENCES + 1)
    with _raises(InputValidationError):
        summarize(text, max_sentences=True)  # type: ignore[arg-type]


def test_summarize_prefers_keyword_rich_sentence_and_is_deterministic():
    text = (
        "The weather was mild. "
        "Database indexes accelerate graph queries by reducing lookup time. "
        "The park was quiet. "
        "Children played outside."
    )
    first = summarize(text, max_sentences=1)
    second = summarize(text, max_sentences=1)
    assert first == second
    assert len(first["selected"]) == 1
    assert first["selected"][0]["index"] == 1
    assert "database" in first["summary"].lower()


def test_sentiment_positive_negative_neutral_and_negation():
    positive = analyze_sentiment("This is a good and reliable product. I love it.")
    assert positive["sentiment"] == "positive"
    assert positive["compound"] >= 0.25
    assert positive["positive_hits"] >= 3
    assert positive["negative_hits"] == 0

    negative = analyze_sentiment("The service was terrible and unreliable. I hate the bugs.")
    assert negative["sentiment"] == "negative"
    assert negative["compound"] <= -0.25
    assert negative["negative_hits"] >= 3

    neutral = analyze_sentiment("The meeting is scheduled for Tuesday in room four.")
    assert neutral["sentiment"] == "neutral"
    assert neutral["compound"] == 0.0
    assert neutral["matches"] == []
    assert neutral["diagnostics"][0]["code"] == "CP_NO_SENTIMENT_CUES"

    negated = analyze_sentiment("The update is not good.")
    assert negated["sentiment"] == "negative"
    assert negated["matches"][0]["negated"] is True

    plain = analyze_sentiment("This is good.")
    intensified = analyze_sentiment("This is very good.")
    assert intensified["compound"] > plain["compound"]
    assert intensified["matches"][0]["intensifier"] > 1.0


def test_plan_levels_parallel_groups_and_validation():
    plan = build_plan()
    assert plan.validate() == []
    assert plan.execution_levels() == [
        ["Ingest"],
        ["Classify"],
        ["Summarize", "SentimentAnalysis"],
        ["Merge"],
        ["Output"],
    ]
    data = plan.to_dict()
    assert data["valid"] is True
    assert data["errors"] == []
    assert data["parallel_groups"] == {"enrich": ["SentimentAnalysis", "Summarize"]}
    summarize_spec = next(
        stage for stage in data["stages"] if stage["name"] == "Summarize"
    )
    assert summarize_spec["stage_type"] == "parallel"
    assert summarize_spec["depends_on"] == ["Classify"]
    assert summarize_spec["parallel_group"] == "enrich"
    cyclic = PipelinePlan(stages=(
        StageSpec("A", "stage", ("B",)),
        StageSpec("B", "stage", ("A",)),
    ))
    assert any("cycle" in error.lower() for error in cyclic.validate())
    with _raises(PipelineExecutionError):
        cyclic.execution_levels()
    missing = PipelinePlan(stages=(StageSpec("A", "stage", ("Missing",)),))
    assert any("unknown dependency" in error.lower() for error in missing.validate())
    lonely_group = PipelinePlan(stages=(
        StageSpec("A", "parallel", (), "solo"),
        StageSpec("B", "stage", ("A",)),
    ))
    assert any("at least two stages" in error for error in lonely_group.validate())


def test_merge_structured_output_and_validation():
    text = "The API module is reliable and efficient. The documentation is clear and helpful."
    document = ingest(text)
    classification = classify(document)
    summary_result = summarize(document, max_sentences=2)
    sentiment_result = analyze_sentiment(document)
    merged = merge(document, classification, summary_result, sentiment_result)
    assert merged["content_type"] == classification["content_type"]
    assert merged["summary"] == summary_result["summary"]
    assert merged["sentiment"] == sentiment_result["sentiment"]
    assert merged["sentiment_score"] == sentiment_result["compound"]
    assert merged["word_count"] == document["stats"]["word_count"]
    assert merged["sentence_count"] == 2
    assert merged["keywords"] == summary_result["keywords"]
    assert merged["plan"]["valid"] is True
    assert merged["metadata"]["pipeline"] == "content-pipeline"
    assert merged["metadata"]["stages"] == build_plan().stage_names()
    assert merged["sentiment_details"]["positive_hits"] >= 2
    with _raises(InputValidationError):
        merge({}, classification, summary_result, sentiment_result)
    with _raises(InputValidationError):
        merge(document, {"content_type": ""}, summary_result, sentiment_result)
    with _raises(InputValidationError):
        merge(document, classification, {"summary": 123}, sentiment_result)
    with _raises(InputValidationError):
        merge(document, classification, summary_result, {"sentiment": "unknown"})
    invalid_plan = PipelinePlan(stages=(StageSpec("A", "stage", ("B",)),))
    with _raises(PipelineExecutionError):
        merge(document, classification, summary_result, sentiment_result, plan=invalid_plan)
    with _raises(InputValidationError):
        merge(document, classification, summary_result, sentiment_result, plan="bad")  # type: ignore[arg-type]


def test_helpers_accept_documents_and_run_pipeline_compat():
    text = "The API module is reliable and efficient. The documentation is clear and helpful."
    document = ingest(text)
    assert classify(document) == classify(text)
    assert summarize(document, max_sentences=2) == summarize(text, max_sentences=2)
    assert analyze_sentiment(document) == analyze_sentiment(text)
    result = run_pipeline(text, max_sentences=1)
    assert result["content_type"] == "technical"
    assert result["sentiment"] == "positive"
    assert result["summary"]
    assert result["word_count"] > 0
    assert result["sentence_count"] == 2
    assert result["execution"]["stages_completed"] == 6
    assert result["execution"]["levels"] == build_plan().execution_levels()
    assert [entry["stage"] for entry in result["execution"]["stages"]] == [
        "Ingest", "Classify", "Summarize", "SentimentAnalysis", "Merge", "Output",
    ]
    assert result["execution"]["parallel_groups"] == {
        "enrich": ["SentimentAnalysis", "Summarize"]
    }
    assert result["plan"]["valid"] is True
    assert run_pipeline(text, max_sentences=1) == result
    legacy = run_pipeline("This is a good test document.")
    assert legacy["content_type"] == "article"
    assert "word_count" in legacy and "summary" in legacy and "sentiment" in legacy
    with _raises(InputValidationError):
        run_pipeline(text, max_sentences=0)
    with _raises(InputValidationError):
        run_pipeline(123)  # type: ignore[arg-type]
    with _raises(InputValidationError):
        classify({"bad": "document"})
    with _raises(InputValidationError):
        analyze_sentiment({"text": ""})


def test_empty_and_edge_documents():
    short = run_pipeline("Good.")
    assert short["word_count"] == 1
    assert short["content_type"] == "article"
    assert any(item["code"] == "CP_SHORT_TEXT" for item in short["diagnostics"])
    single = summarize("A single good sentence exists here.", max_sentences=3)
    assert single["sentence_count"] == 1
    assert single["summary"] == "A single good sentence exists here."
    assert single["diagnostics"] == []
    technical = classify("```python\nprint('hello')\n```")
    assert technical["content_type"] == "technical"
    assert any(signal["value"] == "code_fence" for signal in technical["signals"])
    no_cues = analyze_sentiment("The report is on the table.")
    assert no_cues["sentiment"] == "neutral"
    assert no_cues["positive_hits"] == 0 and no_cues["negative_hits"] == 0
```

## Examples

### Inspect ingestion statistics and sentences

```python
document = ingest("MAM is a specification-first project. It helps teams build reliable agents.")
print(document["stats"])
print(document["sentences"])
```

```text
{'char_count': 75, 'word_count': 12, 'sentence_count': 2, 'paragraph_count': 1, 'avg_sentence_length': 6.0, 'reading_time_seconds': 4}
['MAM is a specification-first project.', 'It helps teams build reliable agents.']
```

### Classify and enrich a technical document

```python
result = run_pipeline(
    "The API module is reliable and efficient. The documentation is clear and helpful.",
    max_sentences=1,
)
print(result["content_type"], result["sentiment"], result["sentiment_score"])
print(result["summary"])
print(result["execution"]["levels"])
```

```text
technical positive 0.9354
The API module is reliable and efficient.
[['Ingest'], ['Classify'], ['Summarize', 'SentimentAnalysis'], ['Merge'], ['Output']]
```

### Compare negation and intensifiers

```python
print(analyze_sentiment("This is good.")["compound"])
print(analyze_sentiment("This is very good.")["compound"])
print(analyze_sentiment("This is not good.")["compound"])
```

```text
0.4621
0.6351
-0.4621
```

### Inspect the parallel plan

```python
plan = build_plan().to_dict()
print(plan["parallel_groups"])
print([stage["name"] for stage in plan["stages"]])
print(plan["valid"], plan["errors"])
```

```text
{'enrich': ['SentimentAnalysis', 'Summarize']}
['Ingest', 'Classify', 'Summarize', 'SentimentAnalysis', 'Merge', 'Output']
True []
```

## Conformance

- [ ] `ingest` normalizes whitespace, quotes, paragraphs and sentence boundaries.
- [ ] `ingest` rejects empty text, non-string values and oversized input.
- [ ] `classify` scores all seven categories deterministically and reports signals.
- [ ] `classify` applies structural signals for headings, code fences, greetings, email addresses, hashtags and mentions.
- [ ] `classify` falls back to `article` with `CP_FALLBACK_CLASSIFICATION` when no cues match.
- [ ] `summarize` produces an extractive summary in original sentence order.
- [ ] `summarize` respects `max_sentences` bounds from 1 to 20.
- [ ] `summarize` reports compression ratio, keywords and truncation diagnostics.
- [ ] `analyze_sentiment` labels positive, negative and neutral cases with compound bounds.
- [ ] `analyze_sentiment` applies negation inversion and intensifier scaling.
- [ ] `PipelinePlan.validate` detects duplicates, unknown dependencies, lonely parallel groups and cycles.
- [ ] `PipelinePlan.execution_levels` places parallel branches on the same level.
- [ ] `merge` validates all stage payloads and preserves compatibility output keys.
- [ ] `run_pipeline` executes stages according to the plan and records execution metadata.
- [ ] Deterministic repeated calls return identical dictionaries.
- [ ] No network, filesystem writes, randomness or third-party imports are used.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| non-string text | `InputValidationError: text must be a string` | pass a Python string |
| empty or whitespace text | `InputValidationError: text must contain at least one non-whitespace character` | provide content |
| oversized text | `InputValidationError: text exceeds the maximum length of 1000000 characters` | split input into smaller documents |
| short input | diagnostic `CP_SHORT_TEXT` | expect lower-confidence analysis |
| no lexical category cues | diagnostic `CP_FALLBACK_CLASSIFICATION` | add domain cues or accept `article` fallback |
| invalid sentence limit | `InputValidationError: max_sentences must be an integer between 1 and 20` | pass 1-20, not bool |
| summary truncated | diagnostic `CP_SUMMARY_TRUNCATED` | increase `max_sentences` or accept compression |
| no sentiment cues | diagnostic `CP_NO_SENTIMENT_CUES` | neutral label is returned |
| invalid document dictionary | `InputValidationError: source must be text or an ingested document dictionary` | pass raw text or output of `ingest` |
| malformed ingested stage | `InputValidationError: ingested document must include a 'stats' dictionary` | pass the `ingest` result |
| missing content type | `InputValidationError: classification must include a non-empty content_type` | pass the `classify` result |
| invalid sentiment label | `InputValidationError: sentiment must be one of 'positive', 'negative', or 'neutral'` | pass the `analyze_sentiment` result |
| cyclic or incomplete plan | `PipelineExecutionError: invalid pipeline plan` | fix dependencies and parallel groups |
| unknown stage in execution | `PipelineExecutionError: unknown pipeline stage` | declare stage handlers for the plan |

## Quick Reference

- Entry points: `ingest`, `classify`, `summarize`, `analyze_sentiment`, `merge`, `run_pipeline`.
- Plan types: `StageSpec`, `PipelinePlan`, `build_plan`.
- Exceptions: `PipelineError`, `InputValidationError`, `PipelineExecutionError`.
- Document keys: `text`, `paragraphs`, `sentences`, `words`, `tokens`, `stats`, `diagnostics`.
- Classification keys: `content_type`, `confidence`, `runner_up`, `scores`, `signals`, `matched_terms`, `diagnostics`.
- Summary keys: `summary`, `selected`, `sentence_count`, `total_sentences`, `compression_ratio`, `keywords`, `diagnostics`.
- Sentiment keys: `sentiment`, `compound`, `raw_score`, `positive_hits`, `negative_hits`, `matches`, `lexicon_size`, `diagnostics`.
- Merged keys: `content_type`, `summary`, `sentiment`, `sentiment_score`, `word_count`, `sentence_count`, `keywords`, detail objects, `plan`, `diagnostics`, `metadata`.
- Pipeline keys: merged keys plus `execution` with `levels`, `stages`, `parallel_groups`, `stages_completed`.
- Categories: `article`, `news`, `technical`, `documentation`, `email`, `review`, `social`.
- Sentiment thresholds: positive at `>= 0.25`, negative at `<= -0.25`, otherwise neutral.

## Related Modules

- `knowledge-graph` — consumes extracted entities and relationships from processed text.
- `data-pipeline` — ETL workflow with parallel transform and validation stages.
- `multi-agent-debate` — evidence-based debate downstream of content analysis.
- `system` — advanced project entry that composes the content pipeline.

## References

- MAM specification: `spec/SPEC.md`
- MAM workflow grammar: `spec/grammar/workflow-grammar.bnf`
- MAM full design notes: `plan-doc/full-mam.md`
- Advanced project overview: `modules/examples/advanced/README.md`
- Python standard library: `collections`, `dataclasses`, `math`, `re`, `unicodedata`
