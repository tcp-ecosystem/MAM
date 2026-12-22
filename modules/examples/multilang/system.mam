---
# MAM Metadata
id: multilang-demo
name: Multilang Demo
version: 1.0.0
type: system

author: MAM Team

description: >
  A production-shaped example that executes Python and JavaScript code blocks
  embedded in one MAM system description and returns both normalized results.

license: MIT

runtime:
  language: python
  version: ">=3.10"

tags:
  - example
  - code-blocks
  - python
  - javascript
  - multilang
---

# Multilang Demo

This system demonstrates native code-block execution: the Python and JavaScript
sections live in the `.mam` document and are run by `mam run` in their own
runtimes.

## Purpose

Normalize a list of labels and compute a weighted total in Python, then compute
the same aggregation independently in JavaScript. The run returns one
`output.execution` block per language and includes every result in
`output.executions`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| labels | list | Yes | Labels to normalize and count |
| weight | int | No | Weight applied per label (default: 1) |

## Outputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| pythonTotal | int | Yes | Weighted total produced by Python |
| normalizedLabels | list | Yes | Lowercase, sorted labels produced by Python |
| labels | list | Yes | Uppercase labels produced by JavaScript |
| labelCount | int | Yes | Number of labels produced by JavaScript |
| weightedTotal | int | Yes | Weighted total produced by JavaScript |

## Rules

- Python and JavaScript run in separate subprocesses and do not share variables.
- Each runtime receives `INPUTS` as a parsed JSON object.
- `## Tests` blocks run before `## Examples` blocks in the same language process.
- A failing test or runtime exception must fail the whole `mam run`.
- Results are JSON values; functions, symbols, `BigInt`, `NaN`, and `Infinity`
  are rejected.
- Code blocks are trusted module code. `mam run` uses filtered environments,
  timeouts, and output caps, but it is not an OS sandbox.

## Python

```python
def weighted_total(payload):
    labels = payload.get("labels") or []
    weight = int(payload.get("weight") or 1)
    return len(labels) * weight


def normalized_labels(payload):
    labels = payload.get("labels") or []
    return sorted(
        str(label).strip().lower()
        for label in labels
        if str(label).strip()
    )
```

## JavaScript

```javascript
function summarize(payload) {
  const labels = Array.isArray(payload.labels)
    ? payload.labels
        .map((label) => String(label).trim().toUpperCase())
        .filter(Boolean)
    : [];
  const weight = Number(payload.weight ?? 1);
  return {
    labels,
    labelCount: labels.length,
    weightedTotal: labels.length * weight,
  };
}
```

## Tests

```python
assert weighted_total({"labels": ["bug", "docs"], "weight": 3}) == 6
assert normalized_labels({"labels": ["Docs", " bug "]}) == ["bug", "docs"]
```

```javascript
import assert from "node:assert";

const sample = summarize({ labels: ["bug", "docs"], weight: 3 });
assert.equal(sample.labelCount, 2);
assert.deepEqual(sample.labels, ["BUG", "DOCS"]);
assert.equal(sample.weightedTotal, 6);
```

## Examples

```python
result = {
    "pythonTotal": weighted_total(INPUTS),
    "normalizedLabels": normalized_labels(INPUTS),
}
```

```javascript
const result = summarize(INPUTS);
console.log("javascript summary:", JSON.stringify(result));
```
