---
# MAM Metadata
id: rag-module
name: RAG Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Offline retrieval-augmented generation indexer that chunks documents with
  configurable overlap, builds smoothed TF-IDF sparse vectors, ranks chunks
  with cosine similarity, and exposes deterministic index and clear operations.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - rag
  - retrieval-augmented-generation
  - embeddings
  - ai

dependencies: []

capabilities:
  - index
  - query
  - chunk
  - clear

permissions:
  filesystem:
    - read
  memory:
    - local
---

# RAG Module

## Purpose

Implement a deterministic in-memory retrieval-augmented generation pipeline
using only the Python standard library. Documents are tokenized with Unicode
word matching, split into overlapping token windows, and represented as
smoothed TF-IDF sparse vectors. Queries are scored against every chunk with
cosine similarity and ranked with deterministic tie-breaking.

The module is fully offline: callers supply document strings and receive scored
chunks. There are no external embeddings, model downloads, network requests, or
filesystem writes. All validation errors raise clear `ValueError` exceptions so
invalid configuration fails fast at the API boundary.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| documents | list | Yes | Non-empty list of non-empty document strings for `index` |
| query_text | string | Yes | Query text containing at least one token for `query` |
| top_k | integer | No | Maximum chunks to return, defaults to 3 and must be at least 1 |
| chunk_size | integer | No | Tokens per chunk from 10 to 2000, defaults to 200 |
| overlap | integer | No | Overlapping tokens between chunks, defaults to 50 and must be below chunk_size |
| text | string | Yes | Raw text supplied to `chunk` or `chunk_text` |
| tokens | list | Yes | Token list passed to `tfidf_vector` |
| vocab | dict | Yes | Mapping from token string to integer dimension index |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| total_indexed | integer | Total chunks currently stored in the index after indexing |
| chunks | list | Ranked matches with doc_id, chunk_id, text, and score |
| score | float | Cosine similarity rounded to four decimals in `[0.0, 1.0]` |
| vector | dict | Sparse mapping from dimension index to TF-IDF weight |
| similarity | float | Cosine similarity for two sparse vectors |

## Capabilities

### index

Validate documents and chunking parameters, chunk each document into
overlapping windows, assign sequential document and chunk identifiers, and
rebuild the TF-IDF vocabulary, inverse document frequencies, and vectors over
all stored chunks. Returns the total number of indexed chunks.

### query

Tokenize the query, build its sparse TF-IDF vector over the current vocabulary,
score chunks with positive cosine similarity, sort by descending score then
ascending document and chunk ids, and return up to `top_k` matches.

### chunk

Split text into overlapping token chunks. Short inputs up to `chunk_size`
tokens are returned as a single trimmed chunk; longer inputs are joined token
windows separated by single spaces.

### clear

Reset stored chunks, vectors, vocabulary, inverse document frequencies, and
document numbering so the index can be reused from a clean state.

## Rules

- Documents MUST be a non-empty list of non-empty strings.
- Tokenization MUST be case-insensitive Unicode alphanumeric matching with underscores excluded.
- `chunk_size` MUST be an integer between 10 and 2000 inclusive.
- `overlap` MUST be an integer between 0 and `chunk_size - 1` inclusive.
- Chunks for documents within `chunk_size` tokens MUST preserve trimmed original text.
- TF-IDF weights MUST use smoothed IDF `log((N + 1) / (df + 1)) + 1` over chunks.
- Similarity MUST return `0.0` for zero vectors and be clamped to `[0.0, 1.0]`.
- Query results MUST omit zero-score chunks and break ties by document then chunk id.
- Indexing additional documents MUST preserve previous chunks and rebuild vectors consistently.
- Index operations MUST be deterministic, offline, and free of external dependencies.

## Workflow

```mermaid
flowchart TD
    A[index called] --> B[Validate documents and chunk parameters]
    B --> C[Chunk each document into overlapping token windows]
    C --> D[Append chunks with doc_id and chunk_id]
    D --> E[Compute term frequencies across all chunks]
    E --> F[Build vocabulary sorted by frequency then term]
    F --> G[Compute smoothed IDF per term]
    G --> H[Build sparse TF-IDF vector per chunk]
    H --> I[Return total indexed chunk count]
    J[query called] --> K{Index empty}
    K -->|yes| L[Return empty list]
    K -->|no| M[Tokenize query and build query vector]
    M --> N{Query vector empty}
    N -->|yes| L
    N -->|no| O[Score every chunk with cosine similarity]
    O --> P[Filter positive scores and sort deterministically]
    P --> Q[Return top_k ranked chunks]
```

## Python

### Tokenization, Chunking, and Sparse Math

```python
"""Deterministic in-memory TF-IDF retrieval module (standard library only)."""
from __future__ import annotations

from collections import Counter
from collections.abc import Mapping, Sequence
import math
import re
from typing import Any

TOKEN_PATTERN = re.compile(r"[^\W_]+", re.UNICODE)
MIN_CHUNK_SIZE = 10
MAX_CHUNK_SIZE = 2000
DEFAULT_CHUNK_SIZE = 200
DEFAULT_OVERLAP = 50
MAX_VOCAB_SIZE = 5000
MAX_CHUNKS = 100_000


def tokenize(text: str) -> list[str]:
    """Tokenize text into lowercase Unicode word tokens."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    return [match.group(0).casefold() for match in TOKEN_PATTERN.finditer(text)]


def _validate_chunk_parameters(chunk_size: Any, overlap: Any) -> tuple[int, int]:
    """Validate chunk size and overlap bounds."""
    if isinstance(chunk_size, bool) or not isinstance(chunk_size, int):
        raise ValueError("chunk_size must be an integer")
    if not (MIN_CHUNK_SIZE <= chunk_size <= MAX_CHUNK_SIZE):
        raise ValueError(
            f"chunk_size must be between {MIN_CHUNK_SIZE} and {MAX_CHUNK_SIZE}"
        )
    if isinstance(overlap, bool) or not isinstance(overlap, int):
        raise ValueError("overlap must be an integer")
    if not (0 <= overlap < chunk_size):
        raise ValueError("overlap must be >= 0 and less than chunk_size")
    return chunk_size, overlap


def chunk_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_OVERLAP,
) -> list[str]:
    """Split text into overlapping token chunks."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    checked_size, checked_overlap = _validate_chunk_parameters(chunk_size, overlap)
    tokens = tokenize(text)
    if not tokens:
        return []
    if len(tokens) <= checked_size:
        stripped = text.strip()
        return [stripped] if stripped else [" ".join(tokens)]
    step = checked_size - checked_overlap
    chunks: list[str] = []
    start = 0
    total = len(tokens)
    while start < total:
        window = tokens[start:start + checked_size]
        if not window:
            break
        chunks.append(" ".join(window))
        if start + checked_size >= total:
            break
        start += step
    return chunks


def chunk(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_OVERLAP,
) -> list[str]:
    """Capability alias for `chunk_text`."""
    return chunk_text(text, chunk_size=chunk_size, overlap=overlap)


def tfidf_vector(
    tokens: Sequence[str],
    vocab: Mapping[str, int],
    idf: Mapping[str, float] | None = None,
) -> dict[int, float]:
    """Compute a sparse TF-IDF vector for tokens against a vocabulary."""
    if isinstance(tokens, (str, bytes)) or not isinstance(tokens, Sequence):
        raise ValueError("tokens must be a list or tuple of strings")
    if not isinstance(vocab, Mapping):
        raise ValueError("vocab must be a mapping from terms to indices")
    if idf is not None and not isinstance(idf, Mapping):
        raise ValueError("idf must be a mapping or None")
    normalized_tokens: list[str] = []
    for token in tokens:
        if not isinstance(token, str) or not token:
            raise ValueError("tokens must contain non-empty strings")
        normalized_tokens.append(token.casefold())
    counts = Counter(normalized_tokens)
    total = len(normalized_tokens)
    if total == 0:
        return {}
    vector: dict[int, float] = {}
    for word, index in vocab.items():
        if not isinstance(word, str) or not isinstance(index, int) or isinstance(index, bool):
            raise ValueError("vocab must map strings to integer indices")
        count = counts.get(word, 0)
        if count == 0:
            continue
        weight = (count / total) * (1.0 if idf is None else float(idf.get(word, 1.0)))
        if weight != 0.0 and math.isfinite(weight):
            vector[index] = weight
    return vector


def cosine_similarity(
    a: Mapping[int, float],
    b: Mapping[int, float],
) -> float:
    """Compute cosine similarity between two sparse vectors clamped to [0, 1]."""
    if not isinstance(a, Mapping) or not isinstance(b, Mapping):
        raise ValueError("vectors must be mappings from dimensions to weights")
    for vector in (a, b):
        for key, value in vector.items():
            if not isinstance(key, (int, str)) or isinstance(key, bool):
                raise ValueError("vector keys must be integers or strings")
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise ValueError("vector weights must be numbers")
            if not math.isfinite(float(value)):
                raise ValueError("vector weights must be finite")
    common = set(a).intersection(b)
    if not common:
        return 0.0
    dot = sum(float(a[key]) * float(b[key]) for key in common)
    norm_a = math.sqrt(sum(float(value) * float(value) for value in a.values()))
    norm_b = math.sqrt(sum(float(value) * float(value) for value in b.values()))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    similarity = dot / (norm_a * norm_b)
    clamped = max(0.0, min(1.0, similarity))
    if clamped > 1.0 - 1e-12:
        return 1.0
    return 0.0 if clamped < 1e-12 else clamped
```

### RAGIndex

```python
class RAGIndex:
    """In-memory chunk index with smoothed TF-IDF cosine retrieval."""

    def __init__(self) -> None:
        self.chunks: list[dict[str, Any]] = []
        self.vocab: dict[str, int] = {}
        self.idf: dict[str, float] = {}
        self.vectors: list[dict[int, float]] = []
        self._next_doc_id = 0

    def _rebuild(self) -> None:
        """Recompute vocabulary, IDF, and vectors from stored chunks."""
        if not self.chunks:
            self.vocab = {}
            self.idf = {}
            self.vectors = []
            return
        chunk_tokens: list[list[str]] = [tokenize(record["text"]) for record in self.chunks]
        doc_freq: Counter[str] = Counter()
        term_freq: Counter[str] = Counter()
        for tokens in chunk_tokens:
            unique = set(tokens)
            doc_freq.update(unique)
            term_freq.update(tokens)
        ranked_terms = sorted(
            doc_freq,
            key=lambda word: (-doc_freq[word], -term_freq[word], word),
        )[:MAX_VOCAB_SIZE]
        self.vocab = {word: index for index, word in enumerate(ranked_terms)}
        total = len(self.chunks)
        self.idf = {
            word: math.log((total + 1) / (doc_freq[word] + 1)) + 1.0
            for word in self.vocab
        }
        self.vectors = [
            tfidf_vector(tokens, self.vocab, self.idf) for tokens in chunk_tokens
        ]

    def index(
        self,
        documents: Sequence[str],
        chunk_size: int = DEFAULT_CHUNK_SIZE,
        overlap: int = DEFAULT_OVERLAP,
    ) -> int:
        """Chunk and index documents, returning total chunks in the index."""
        checked_size, checked_overlap = _validate_chunk_parameters(chunk_size, overlap)
        if isinstance(documents, (str, bytes)) or not isinstance(documents, Sequence):
            raise ValueError("documents must be a list or tuple of strings")
        if not documents:
            raise ValueError("documents must be a non-empty list")
        prepared: list[tuple[int, list[str]]] = []
        for position, document in enumerate(documents):
            if not isinstance(document, str) or not document.strip():
                raise ValueError(f"document at index {position} must be a non-empty string")
            document_chunks = chunk_text(document, checked_size, checked_overlap)
            if not document_chunks:
                raise ValueError(f"document at index {position} produced no chunks")
            prepared.append((position, document_chunks))
        additional = sum(len(chunks) for _, chunks in prepared)
        if len(self.chunks) + additional > MAX_CHUNKS:
            raise ValueError(f"index would exceed maximum of {MAX_CHUNKS} chunks")
        for _, document_chunks in prepared:
            doc_id = self._next_doc_id
            self._next_doc_id += 1
            for chunk_id, text in enumerate(document_chunks):
                self.chunks.append(
                    {"doc_id": doc_id, "chunk_id": chunk_id, "text": text}
                )
        self._rebuild()
        return len(self.chunks)

    def query(self, query_text: str, top_k: int = 3) -> list[dict[str, Any]]:
        """Return top_k most similar chunks with positive cosine similarity."""
        if not isinstance(query_text, str):
            raise ValueError("query_text must be a string")
        query_tokens = tokenize(query_text)
        if not query_tokens:
            raise ValueError("query_text must contain at least one token")
        if isinstance(top_k, bool) or not isinstance(top_k, int) or top_k < 1:
            raise ValueError("top_k must be an integer >= 1")
        if not self.chunks or not self.vocab:
            return []
        query_vector = tfidf_vector(query_tokens, self.vocab, self.idf)
        if not query_vector:
            return []
        scored: list[tuple[float, int, int, dict[str, Any]]] = []
        for chunk, vector in zip(self.chunks, self.vectors):
            score = cosine_similarity(query_vector, vector)
            if score > 0.0:
                scored.append(
                    (
                        round(score, 4),
                        chunk["doc_id"],
                        chunk["chunk_id"],
                        chunk,
                    )
                )
        scored.sort(key=lambda item: (-item[0], item[1], item[2]))
        return [
            {
                "doc_id": chunk["doc_id"],
                "chunk_id": chunk["chunk_id"],
                "text": chunk["text"],
                "score": score,
            }
            for score, _, _, chunk in scored[:top_k]
        ]

    def clear(self) -> None:
        """Clear all stored chunks, vectors, vocabulary, and counters."""
        self.chunks.clear()
        self.vectors.clear()
        self.vocab.clear()
        self.idf.clear()
        self._next_doc_id = 0

    def stats(self) -> dict[str, int]:
        """Return deterministic index statistics."""
        return {
            "chunks": len(self.chunks),
            "vocab_size": len(self.vocab),
            "documents": self._next_doc_id,
        }
```

## Tests

### Input

```yaml
documents:
  - "alpha beta gamma"
  - "delta epsilon zeta"
query_text: alpha
```

### Expected

```yaml
top_result: doc_id 0 chunk_id 0
score_positive: true
```

```python
def test_tokenize_handles_punctuation_case_and_unicode() -> None:
    assert tokenize("Hello, World! hello_world") == ["hello", "world", "hello", "world"]
    assert tokenize("Café 42") == ["café", "42"]
    assert tokenize("...") == []
    try:
        tokenize(42)  # type: ignore[arg-type]
    except ValueError:
        pass
    else:
        raise AssertionError("non-string text must be rejected")


def test_chunk_text_overlap_and_short_input() -> None:
    short = "  Keep punctuation: yes!  "
    assert chunk_text(short, chunk_size=20, overlap=5) == ["Keep punctuation: yes!"]
    text = " ".join(f"w{i}" for i in range(25))
    chunks = chunk_text(text, chunk_size=10, overlap=3)
    assert len(chunks) == 4
    assert chunks[0] == " ".join(f"w{i}" for i in range(10))
    assert chunks[1].startswith("w7")
    assert chunks[-1].endswith("w24")
    assert chunk_text("   ", chunk_size=10, overlap=2) == []
    assert chunk("a " * 10, chunk_size=10, overlap=2) == chunk_text("a " * 10, chunk_size=10, overlap=2)


def test_chunk_parameter_validation() -> None:
    for size, overlap in (
        (9, 0),
        (2001, 0),
        (True, 0),
        ("20", 0),
        (10, 10),
        (10, -1),
        (10, True),
        (10, 1.5),
    ):
        try:
            chunk_text("some text", size, overlap)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid chunk params must fail: {size!r}, {overlap!r}")


def test_tfidf_vector_and_cosine_similarity() -> None:
    vector = tfidf_vector(["a", "a", "b"], {"a": 0, "b": 1, "c": 2})
    assert vector == {0: 2 / 3, 1: 1 / 3}
    weighted = tfidf_vector(["a", "b"], {"a": 0, "b": 1}, {"a": 2.0, "b": 0.5})
    assert weighted == {0: 1.0, 1: 0.25}
    assert tfidf_vector([], {"a": 0}) == {}
    assert cosine_similarity({0: 1.0, 1: 2.0}, {0: 1.0, 1: 2.0}) == 1.0
    assert cosine_similarity({0: 1.0}, {1: 1.0}) == 0.0
    assert cosine_similarity({}, {0: 1.0}) == 0.0
    assert 0.0 <= cosine_similarity({0: 1.0, 1: 1.0}, {0: 1.0}) <= 1.0
    try:
        cosine_similarity({0: float("nan")}, {0: 1.0})
    except ValueError:
        pass
    else:
        raise AssertionError("non-finite weights must be rejected")


def test_index_query_ranking_and_scores() -> None:
    index = RAGIndex()
    docs = [
        "MAM parses markdown into a structured module.",
        "Workflow engines execute directed acyclic graphs with retries.",
        "Prompt templates interpolate variables and inject examples.",
    ]
    total = index.index(docs, chunk_size=50, overlap=10)
    assert total == 3
    assert index.stats() == {"chunks": 3, "vocab_size": 22, "documents": 3}
    results = index.query("module graphs", top_k=2)
    assert len(results) == 2
    assert results[0]["doc_id"] == 0
    assert results[0]["chunk_id"] == 0
    assert 0.0 < results[0]["score"] <= 1.0
    assert results[0]["score"] > results[1]["score"]
    assert index.query("workflow graphs", top_k=1)[0]["doc_id"] == 1
    assert index.query("unknownterm", top_k=3) == []
    assert len(index.query("module graphs prompt", top_k=10)) <= 3


def test_index_validation_errors() -> None:
    index = RAGIndex()
    for documents in ([], ["valid", ""], ["valid", 42], "single string"):
        try:
            index.index(documents)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid documents must fail: {documents!r}")
    try:
        index.index(["ok"], chunk_size=5)
    except ValueError:
        pass
    else:
        raise AssertionError("invalid chunk size must fail")
    index.index(["alpha beta gamma"])
    for query_text, top_k in (("", 3), ("...", 3), ("alpha", 0), ("alpha", True)):
        try:
            index.query(query_text, top_k)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("invalid query arguments must fail")


def test_incremental_index_and_clear() -> None:
    index = RAGIndex()
    assert index.index(["alpha beta gamma"], chunk_size=10, overlap=2) == 1
    assert index.index(["delta epsilon zeta"], chunk_size=10, overlap=2) == 2
    assert index.stats()["documents"] == 2
    assert index.query("alpha", top_k=1)[0]["doc_id"] == 0
    assert index.query("delta", top_k=1)[0]["doc_id"] == 1
    index.clear()
    assert index.chunks == []
    assert index.vectors == []
    assert index.vocab == {}
    assert index.idf == {}
    assert index.stats() == {"chunks": 0, "vocab_size": 0, "documents": 0}
    assert index.query("alpha") == []
    assert index.index(["fresh text"], chunk_size=10, overlap=2) == 1
    assert index.query("fresh")[0]["doc_id"] == 0


def test_long_document_chunks_are_searchable() -> None:
    index = RAGIndex()
    words = [f"topic{i % 5}" for i in range(40)] + ["needle"]
    text = " ".join(words)
    total = index.index([text], chunk_size=10, overlap=0)
    assert total == 5
    results = index.query("needle", top_k=1)
    assert len(results) == 1
    assert results[0]["doc_id"] == 0
    assert results[0]["chunk_id"] == 4
    assert "needle" in results[0]["text"]
    assert 0.0 < results[0]["score"] <= 1.0
```

## Examples

### Index and Query a Small Knowledge Base

```python
index = RAGIndex()
docs = [
    "MAM is a specification-first project that transforms Markdown into a universal IR.",
    "The parser reads Markdown and produces a structured AST that agents can reason about.",
    "Plugins extend MAM with custom section types, validators, and runtime contexts.",
]
total = index.index(docs, chunk_size=50, overlap=10)
print(f"Indexed {total} chunks", index.stats())
for match in index.query("How does the parser work?", top_k=2):
    print(f"[{match['score']}] doc={match['doc_id']} chunk={match['chunk_id']}: {match['text'][:70]}")
```

### Chunk a Long Document with Overlap

```python
text = " ".join(f"token{i}" for i in range(24))
chunks = chunk(text, chunk_size=10, overlap=4)
print(len(chunks))
for position, segment in enumerate(chunks):
    print(position, segment)
```

### Inspect Vectors and Clear the Index

```python
index = RAGIndex()
index.index(["alpha beta beta", "gamma delta"], chunk_size=10, overlap=2)
print(index.vocab)
first = index.query("beta", top_k=1)[0]
print(first["score"], first["text"])
index.clear()
print(index.stats())
```

## Conformance

- [ ] Frontmatter preserves id `rag-module`, name `RAG Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and retrieval uses only the standard library.
- [ ] Chunking validates sizes and overlap and produces overlapping token windows.
- [ ] TF-IDF uses smoothed IDF over chunks and deterministic vocabulary ranking.
- [ ] Cosine similarity clamps to `[0.0, 1.0]` and handles zero and mismatched vectors.
- [ ] Indexing rebuilds vectors consistently and appends to existing chunks.
- [ ] Query filters zero-score chunks and sorts by score, document id, chunk id.
- [ ] Clear resets all index state including document numbering.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Error or Result | Remedy |
|---------|-------|-----------------|--------|
| Empty document list | `documents=[]` | `ValueError` | Pass at least one non-empty string |
| Blank document | Document whitespace only at index | `ValueError` | Remove or replace blank documents |
| Invalid chunk size | Outside 10-2000 or boolean | `ValueError` | Use an integer in range |
| Invalid overlap | Negative or >= chunk size | `ValueError` | Use `0 <= overlap < chunk_size` |
| Chunk limit exceeded | Index would exceed 100,000 chunks | `ValueError` | Clear index or split workload |
| Empty query | Query has no tokens | `ValueError` | Provide query containing a word |
| Invalid top_k | Zero, negative, boolean, or non-integer | `ValueError` | Pass an integer >= 1 |
| Unknown query terms | No query token exists in vocabulary | Empty result list | Use terms present in indexed text |
| Non-finite vector weights | NaN or Infinity supplied to similarity | `ValueError` | Supply finite numeric weights |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Tokenize text | `tokenize(text)` |
| Chunk text | `chunk_text(text, chunk_size=200, overlap=50)`, `chunk(...)` |
| Sparse TF-IDF vector | `tfidf_vector(tokens, vocab, idf=None)` |
| Cosine similarity | `cosine_similarity(a, b)` |
| Create index | `RAGIndex()` |
| Index documents | `index.index(documents, chunk_size=200, overlap=50)` |
| Query index | `index.query(query_text, top_k=3)` |
| Clear index | `index.clear()` |
| Inspect counts | `index.stats()`, `index.chunks`, `index.vocab`, `index.idf` |

## Related Modules

- [Memory Module](memory.mam) shares token-frequency cosine similarity for simpler search.
- [Prompt Module](prompt.mam) can embed retrieved chunks into prompt variables.
- [Scenarios System](../../system.mam) composes this module into the scenario graph.
- [Data Pipeline Module](data_pipeline.mam) can prepare and validate source documents before indexing.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- TF-IDF weighting and cosine similarity for information retrieval
