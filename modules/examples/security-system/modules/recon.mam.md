---
# MAM Metadata
id: recon
name: Recon
version: 2.0.0
type: module

author: MAM Team

description: >
  Performs deterministic, scope-validated asset discovery from declared inputs
  and allowlisted provider stubs, returning normalized deduplicated assets with
  provenance metadata and structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - security
  - recon

dependencies: []

capabilities:
  - discover

permissions:
  network:
    - internet
  filesystem:
    - read
---

# Recon

## Purpose

Recon is the first stage of the authorized-scope security pipeline. It accepts a
single authorized domain scope and a bounded depth, validates every candidate
against that scope, and emits a normalized, deduplicated, deterministically
ordered asset inventory for the analyzer.

The module works entirely offline. Discovery inputs come from four explicit
sources: the normalized scope root, caller-supplied seeds, declared asset
records, and an optional host-supplied provider stub. The provider is a plain
callable that returns candidate records; this reference implementation never
opens sockets, resolves DNS, reads files, or spawns processes even though the
frontmatter declares the permissions a host adapter would require.

Every candidate passes through the same validation pipeline: DNS label
normalization, scope containment, optional allowlist containment, depth
filtering, metadata sanitization, and provenance-aware deduplication. Refused
seeds are reported in the compatibility `skipped` list, while every other
rejection or truncation becomes a structured diagnostic with a stable code,
field, asset, and message. Results are sorted by asset name and carry no
wall-clock timestamps, so repeated runs over identical inputs produce identical
output dictionaries.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| scope | string | Yes | - | Authorized apex domain such as `example.com` |
| depth | integer | No | `1` | Maximum discovery depth from `1` to `5` |
| seeds | list of strings | No | `[]` | Extra starting hosts that must be inside scope |
| declared_assets | list of strings or objects | No | `[]` | Pre-declared assets with optional kind, depth, metadata |
| provider | callable | No | `None` | Stub invoked as `provider(scope, depth)` returning candidates |
| allowlist | list of strings | No | `None` | Optional domain allowlist restricting accepted hosts |
| strict | boolean | No | `False` | Raise `OutOfScopeError` on refused seeds or allowlist misses |

A declared asset object recognizes `asset` or `host` for the name, optional
`kind`, optional positive integer `depth`, and optional `metadata` mapping.
Provider candidates accept the same string or mapping shape. Metadata scalars
may be strings, numbers, booleans, or `None`; lists of scalars up to 32 entries
are accepted. Scope values must be bare ASCII DNS names with at least two
labels, no scheme, port, path, wildcard, or whitespace.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| scope | string | Normalized apex scope used for validation |
| depth | integer | Validated maximum depth used for filtering |
| assets | list | Sorted asset objects with provenance and metadata |
| skipped | list of strings | Refused seed values in input order |
| diagnostics | list | Sorted diagnostic objects with stable codes |
| stats | object | Counters for candidates, assets, duplicates, skipped, diagnostics |

Each asset object contains `asset`, `kind`, `depth`, `source`, `parent`,
`labels`, and `metadata`. The `asset` value is lowercase with any trailing dot
removed. `kind` defaults to `host` for the apex and `subdomain` for descendants,
but declared or provider records may supply another valid lowercase token such
as `service`. `source` is one of `root`, `seed`, `declared`, or `provider`.
`parent` is the immediate in-scope parent host or `None` for the apex. `labels`
is the tuple of subdomain labels below the scope, rendered as a list, and
`metadata` is a sanitized mapping with sorted keys.

Each diagnostic object contains `code`, `severity`, `message`, `field`, and
`asset`. Diagnostics are sorted by code, field, asset, and message so consumers
can compare runs byte-for-byte. The `stats` object reports the candidate count
before merging, final asset count, duplicate merges, refused seed count, and
final diagnostic count.

## Capabilities

### discover

Validate the authorized scope, depth, seed list, allowlist, declared assets,
and optional provider stub. Normalize candidate host names, reject out-of-scope
or out-of-allowlist candidates, enforce the depth limit, sanitize metadata,
merge duplicate hosts by lower depth then stronger source priority, and return
the sorted asset inventory with skipped seeds, structured diagnostics, and
statistics.

## Rules

- Operate only within the declared scope; never fabricate or scan outside it.
- Treat the scope root as always authorized and always present at depth 1.
- Refuse out-of-scope, out-of-allowlist, malformed, over-depth, and oversized
  candidates deterministically rather than silently including them.
- Deduplicate by normalized host, preferring lower depth and then source
  priority `root`, `seed`, `declared`, `provider`; merge metadata keys.
- Keep output deterministic: sorted assets, sorted diagnostics, sorted metadata
  keys, and no timestamps, randomness, network calls, or filesystem access.
- Return structured diagnostics for recoverable problems; raise exceptions only
  for invalid top-level configuration or malformed provider callables.
- Preserve input collections without mutation and never echo provider exception
  messages that could contain sensitive values.

## Workflow

```mermaid
flowchart TD
    A[Caller inputs] --> B[Validate scope, depth, allowlist]
    B --> C[Build root candidate]
    C --> D[Filter seeds and declared assets]
    D --> E[Invoke provider stub safely]
    E --> F[Normalize and scope-check candidates]
    F --> G[Enforce depth and allowlist]
    G --> H[Sanitize metadata]
    H --> I[Merge duplicates by depth and source priority]
    I --> J[Sort assets and diagnostics]
    J --> K[Return discovery result]
```

## Python

The reference implementation is split into three ordered fences. The first
fence defines constants, data models, and normalization helpers. The second
fence defines candidate extraction and validation. The third fence defines the
public `discover` function. All fences share one module namespace when executed
in document order.

```python
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence

MAX_DEPTH = 5
MAX_SEEDS = 256
MAX_ASSETS = 1000
MAX_METADATA_ITEMS = 32
MAX_METADATA_TEXT = 200
_SOURCE_PRIORITY = {"root": 0, "seed": 1, "declared": 2, "provider": 3}
_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_KIND_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
MetadataScalar = str | int | float | bool | None


class OutOfScopeError(ValueError):
    """Raised when a target is outside the authorized scope or malformed."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured deterministic diagnostic emitted during discovery."""

    code: str
    message: str
    field: str = ""
    asset: str = ""
    severity: str = "warning"

    def to_dict(self) -> dict[str, str]:
        return {
            "code": self.code, "severity": self.severity, "message": self.message,
            "field": self.field, "asset": self.asset,
        }


@dataclass(frozen=True)
class Asset:
    """Normalized in-scope asset with provenance and metadata."""

    asset: str
    kind: str
    depth: int
    source: str
    parent: str | None
    labels: tuple[str, ...]
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "asset": self.asset, "kind": self.kind, "depth": self.depth,
            "source": self.source, "parent": self.parent,
            "labels": list(self.labels),
            "metadata": dict(sorted(self.metadata.items())),
        }


def _normalize_host(value: str) -> str:
    """Validate and normalize a bare ASCII DNS host name."""
    if not isinstance(value, str):
        raise OutOfScopeError("host must be a string")
    host = value.strip().lower()
    if host.endswith("."):
        host = host[:-1]
    if not host or len(host) > 253:
        raise OutOfScopeError("host must be a non-empty name of at most 253 characters")
    if any(ch.isspace() or ord(ch) > 127 for ch in host):
        raise OutOfScopeError("host must contain ASCII DNS characters only")
    if any(token in host for token in ("://", "/", ":", "@", "*")):
        raise OutOfScopeError("host must be a bare domain without scheme, port, path, or wildcard")
    labels = host.split(".")
    if len(labels) < 2 or any(not _LABEL_RE.match(label) for label in labels):
        raise OutOfScopeError("host must contain at least two valid DNS labels")
    return host


def _in_scope(host: str, scope: str) -> bool:
    """Return True when host equals scope or is a subdomain of scope."""
    if not isinstance(host, str) or not isinstance(scope, str):
        return False
    try:
        normalized_host = _normalize_host(host)
        normalized_scope = _normalize_host(scope)
    except OutOfScopeError:
        return False
    return normalized_host == normalized_scope or normalized_host.endswith("." + normalized_scope)


def _validate_scope(scope: str) -> str:
    if not isinstance(scope, str):
        raise OutOfScopeError("scope must be a string")
    if not scope.strip():
        raise OutOfScopeError("scope must not be empty")
    return _normalize_host(scope)


def _validate_depth(depth: int) -> int:
    if isinstance(depth, bool) or not isinstance(depth, int):
        raise ValueError(f"depth must be an integer between 1 and {MAX_DEPTH}")
    if not 1 <= depth <= MAX_DEPTH:
        raise ValueError(f"depth must be between 1 and {MAX_DEPTH}")
    return depth


def _parent_of(host: str, scope: str) -> str | None:
    if host == scope:
        return None
    labels = host[: -(len(scope) + 1)].split(".")
    return scope if len(labels) == 1 else ".".join(labels[1:]) + "." + scope


def _labels_of(host: str, scope: str) -> tuple[str, ...]:
    return () if host == scope else tuple(host[: -(len(scope) + 1)].split("."))


def _infer_kind(host: str, scope: str) -> str:
    return "host" if host == scope else "subdomain"


def _normalize_allowlist(allowlist: Sequence[str] | None) -> tuple[str, ...] | None:
    if allowlist is None:
        return None
    if isinstance(allowlist, (str, bytes)) or not isinstance(allowlist, Sequence):
        raise OutOfScopeError("allowlist must be a sequence of domain names")
    if len(allowlist) > MAX_SEEDS:
        raise OutOfScopeError(f"allowlist must contain at most {MAX_SEEDS} entries")
    normalized: list[str] = []
    for entry in allowlist:
        if not isinstance(entry, str):
            raise OutOfScopeError("allowlist entries must be strings")
        normalized.append(_validate_scope(entry))
    return tuple(sorted(set(normalized)))


def _matches_allowlist(host: str, allowlist: tuple[str, ...] | None) -> bool:
    if allowlist is None:
        return True
    return any(host == entry or host.endswith("." + entry) for entry in allowlist)


def _sanitize_scalar(value: Any) -> MetadataScalar:
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        cleaned = "".join(ch if 32 <= ord(ch) < 127 else " " for ch in value).strip()
        return cleaned[:MAX_METADATA_TEXT]
    raise TypeError("unsupported metadata value")


def _sanitize_metadata(raw: Any, field_name: str, diagnostics: list[Diagnostic]) -> dict[str, Any]:
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        diagnostics.append(Diagnostic("METADATA_INVALID", "metadata must be a mapping; ignored", field_name))
        return {}
    result: dict[str, Any] = {}
    for key in sorted(raw, key=lambda item: str(item)):
        if not isinstance(key, str) or not key.strip():
            diagnostics.append(Diagnostic("METADATA_KEY_INVALID", "metadata keys must be non-empty strings", field_name))
            continue
        clean_key = key.strip().lower()[:64]
        value = raw[key]
        try:
            if isinstance(value, (list, tuple)):
                if len(value) > MAX_METADATA_ITEMS:
                    diagnostics.append(Diagnostic("METADATA_TRUNCATED", f"list '{clean_key}' was truncated", field_name))
                result[clean_key] = [_sanitize_scalar(item) for item in value[:MAX_METADATA_ITEMS]]
            else:
                result[clean_key] = _sanitize_scalar(value)
        except TypeError:
            diagnostics.append(Diagnostic("METADATA_VALUE_INVALID", f"value for '{clean_key}' has an unsupported type", field_name))
    return result
```

```python
def _extract_entry(
    raw: Any, field_name: str, diagnostics: list[Diagnostic]
) -> tuple[str, str | None, int, dict[str, Any]] | None:
    """Normalize one string or mapping candidate into an extraction tuple."""
    if isinstance(raw, str):
        return raw, None, 1, {}
    if not isinstance(raw, Mapping):
        diagnostics.append(Diagnostic("CANDIDATE_INVALID", "candidate must be a host string or mapping", field_name))
        return None
    host = raw.get("asset", raw.get("host"))
    if not isinstance(host, str):
        diagnostics.append(Diagnostic("CANDIDATE_INVALID", "candidate needs an 'asset' or 'host' string", field_name))
        return None
    kind_value = raw.get("kind")
    if kind_value is not None and (
        not isinstance(kind_value, str) or not _KIND_RE.match(kind_value.strip().lower())
    ):
        diagnostics.append(Diagnostic("CANDIDATE_KIND_INVALID", "kind is invalid; inferred from name", field_name))
        kind_value = None
    kind = kind_value.strip().lower() if isinstance(kind_value, str) else None
    depth_value = raw.get("depth", 1)
    if isinstance(depth_value, bool) or not isinstance(depth_value, int) or depth_value < 1:
        diagnostics.append(Diagnostic("CANDIDATE_DEPTH_INVALID", "depth must be a positive integer; using 1", field_name))
        depth_value = 1
    return host, kind, min(depth_value, MAX_DEPTH), _sanitize_metadata(raw.get("metadata"), field_name, diagnostics)


def _validated_candidate(
    raw_host: str,
    kind: str | None,
    item_depth: int,
    source: str,
    metadata: dict[str, Any],
    field_name: str,
    scope: str,
    allowlist: tuple[str, ...] | None,
    diagnostics: list[Diagnostic],
) -> tuple[str, str, int, str, dict[str, Any]] | None:
    prefix = source.upper()
    try:
        host = _normalize_host(raw_host)
    except OutOfScopeError:
        diagnostics.append(Diagnostic(f"{prefix}_INVALID", "asset is not a valid host name", field_name))
        return None
    if not _in_scope(host, scope):
        diagnostics.append(Diagnostic(f"{prefix}_OUT_OF_SCOPE", "asset is outside the authorized scope", field_name, host))
        return None
    if not _matches_allowlist(host, allowlist):
        diagnostics.append(Diagnostic(f"{prefix}_NOT_ALLOWLISTED", "asset is outside the configured allowlist", field_name, host))
        return None
    return host, kind or _infer_kind(host, scope), item_depth, source, metadata
```

```python
def discover(
    scope: str,
    depth: int = 1,
    seeds: Sequence[str] | None = None,
    *,
    declared_assets: Sequence[Any] | None = None,
    provider: Callable[[str, int], Iterable[Any]] | None = None,
    allowlist: Sequence[str] | None = None,
    strict: bool = False,
) -> dict[str, Any]:
    """Discover in-scope assets from declared inputs and an optional provider stub."""
    normalized_scope = _validate_scope(scope)
    max_depth = _validate_depth(depth)
    normalized_allowlist = _normalize_allowlist(allowlist)
    if not isinstance(strict, bool):
        raise TypeError("strict must be a boolean")
    if seeds is not None and (isinstance(seeds, (str, bytes)) or not isinstance(seeds, Sequence)):
        raise TypeError("seeds must be a sequence of host names")
    if seeds is not None and len(seeds) > MAX_SEEDS:
        raise ValueError(f"seeds must contain at most {MAX_SEEDS} entries")
    if declared_assets is not None and (
        isinstance(declared_assets, (str, bytes, Mapping)) or not isinstance(declared_assets, Sequence)
    ):
        raise TypeError("declared_assets must be a sequence")
    if declared_assets is not None and len(declared_assets) > MAX_ASSETS:
        raise ValueError(f"declared_assets must contain at most {MAX_ASSETS} entries")
    if provider is not None and not callable(provider):
        raise TypeError("provider must be callable")

    diagnostics: list[Diagnostic] = []
    skipped: list[str] = []
    candidates: list[tuple[str, str, int, str, dict[str, Any]]] = [
        (normalized_scope, "host", 1, "root", {})
    ]

    for index, seed in enumerate(seeds or []):
        field_name = f"seeds[{index}]"
        if not isinstance(seed, str):
            diagnostics.append(Diagnostic("SEED_INVALID", "seed must be a string", field_name))
            skipped.append(f"<invalid:{type(seed).__name__}>")
            continue
        try:
            host = _normalize_host(seed)
        except OutOfScopeError:
            diagnostics.append(Diagnostic("SEED_INVALID", "seed is not a valid host name", field_name))
            skipped.append(seed)
            continue
        if not _in_scope(host, normalized_scope):
            if strict:
                raise OutOfScopeError(f"seed '{seed}' is outside authorized scope '{normalized_scope}'")
            diagnostics.append(Diagnostic("SEED_OUT_OF_SCOPE", "seed is outside the authorized scope", field_name, host))
            skipped.append(seed)
            continue
        if not _matches_allowlist(host, normalized_allowlist):
            if strict:
                raise OutOfScopeError(f"seed '{seed}' is outside the configured allowlist")
            diagnostics.append(Diagnostic("SEED_NOT_ALLOWLISTED", "seed is outside the configured allowlist", field_name, host))
            skipped.append(seed)
            continue
        candidates.append((host, _infer_kind(host, normalized_scope), 1, "seed", {}))

    for index, raw in enumerate(declared_assets or []):
        field_name = f"declared_assets[{index}]"
        extracted = _extract_entry(raw, field_name, diagnostics)
        if extracted is None:
            continue
        raw_host, kind, item_depth, metadata = extracted
        candidate = _validated_candidate(
            raw_host, kind, item_depth, "declared", metadata,
            field_name, normalized_scope, normalized_allowlist, diagnostics,
        )
        if candidate is not None:
            candidates.append(candidate)

    if provider is not None:
        try:
            provided = provider(normalized_scope, max_depth)
        except Exception as error:
            diagnostics.append(Diagnostic(
                "PROVIDER_ERROR",
                f"provider raised {type(error).__name__}; continuing without provider data",
                "provider",
            ))
            provided = []
        if provided is None:
            provided = []
        if isinstance(provided, (str, bytes, Mapping)) or not isinstance(provided, Iterable):
            diagnostics.append(Diagnostic("PROVIDER_INVALID", "provider must return an iterable of candidates", "provider"))
            provided = []
        provider_entries: list[tuple[str, str, int, str, dict[str, Any]]] = []
        for index, raw in enumerate(provided):
            if index >= MAX_ASSETS:
                diagnostics.append(Diagnostic("PROVIDER_TRUNCATED", f"provider output limited to {MAX_ASSETS} entries", "provider"))
                break
            field_name = f"provider[{index}]"
            extracted = _extract_entry(raw, field_name, diagnostics)
            if extracted is None:
                continue
            raw_host, kind, item_depth, metadata = extracted
            candidate = _validated_candidate(
                raw_host, kind, item_depth, "provider", metadata,
                field_name, normalized_scope, normalized_allowlist, diagnostics,
            )
            if candidate is not None:
                provider_entries.append(candidate)
        provider_entries.sort(key=lambda item: (item[0], item[1], item[2], sorted(item[4].items())))
        candidates.extend(provider_entries)

    merged: dict[str, Asset] = {}
    duplicates = 0
    for host, kind, item_depth, source, metadata in candidates:
        if not _in_scope(host, normalized_scope):
            diagnostics.append(Diagnostic("CANDIDATE_OUT_OF_SCOPE", "candidate rejected after scope validation", source, host))
            continue
        if item_depth > max_depth:
            diagnostics.append(Diagnostic(
                "CANDIDATE_DEPTH_EXCEEDED",
                f"candidate depth {item_depth} exceeds requested depth {max_depth}",
                source, host,
            ))
            continue
        existing = merged.get(host)
        if existing is None:
            merged[host] = Asset(
                host, kind, item_depth, source, _parent_of(host, normalized_scope),
                _labels_of(host, normalized_scope), metadata,
            )
            continue
        duplicates += 1
        combined_metadata = {**existing.metadata, **metadata}
        if (item_depth, _SOURCE_PRIORITY[source]) < (existing.depth, _SOURCE_PRIORITY[existing.source]):
            merged[host] = Asset(
                host, kind, item_depth, source, _parent_of(host, normalized_scope),
                _labels_of(host, normalized_scope), combined_metadata,
            )
        else:
            merged[host] = Asset(
                existing.asset, existing.kind, existing.depth, existing.source,
                existing.parent, existing.labels, combined_metadata,
            )

    ordered_assets = sorted(merged.values(), key=lambda item: item.asset)
    if len(ordered_assets) > MAX_ASSETS:
        ordered_assets = ordered_assets[:MAX_ASSETS]
        diagnostics.append(Diagnostic("ASSET_LIMIT_REACHED", f"result truncated to {MAX_ASSETS} assets", "assets"))
    diagnostic_dicts = [
        item.to_dict()
        for item in sorted(diagnostics, key=lambda item: (item.code, item.field, item.asset, item.message))
    ]
    return {
        "scope": normalized_scope,
        "depth": max_depth,
        "assets": [item.to_dict() for item in ordered_assets],
        "skipped": skipped,
        "diagnostics": diagnostic_dicts,
        "stats": {
            "candidates": len(candidates), "assets": len(ordered_assets),
            "duplicates": duplicates, "skipped": len(skipped),
            "diagnostics": len(diagnostic_dicts),
        },
    }
```

## Tests

### Input

```yaml
scope: example.com
depth: 1
seeds:
  - api.example.com
  - outside.test
```

### Expected

```yaml
assets: [api.example.com, example.com]
skipped: [outside.test]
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


def test_discover_scope_only() -> None:
    result = discover("Example.COM.", depth=1, seeds=["evil.test", "example.com", "www.example.com"])
    assert result["scope"] == "example.com"
    assert result["skipped"] == ["evil.test"]
    assert [asset["asset"] for asset in result["assets"]] == ["example.com", "www.example.com"]
    assert all(
        asset["asset"] == "example.com" or asset["asset"].endswith(".example.com")
        for asset in result["assets"]
    )
    assert result["stats"]["duplicates"] == 1
    assert result["stats"]["assets"] == 2


def test_discover_metadata_and_provenance() -> None:
    declared = [
        {"asset": "ADMIN.Example.com", "metadata": {"ports": [443, 22], "tls": True}},
        {"asset": "example.com", "kind": "host"},
    ]
    result = discover("example.com", declared_assets=declared)
    assets = {item["asset"]: item for item in result["assets"]}
    admin = assets["admin.example.com"]
    assert admin["kind"] == "subdomain"
    assert admin["source"] == "declared"
    assert admin["parent"] == "example.com"
    assert admin["labels"] == ["admin"]
    assert admin["metadata"] == {"ports": [443, 22], "tls": True}
    assert assets["example.com"]["source"] == "root"
    assert assets["example.com"]["parent"] is None
    assert result["diagnostics"] == []


def test_depth_filters_candidates_and_validates_bounds() -> None:
    result = discover(
        "example.com", depth=2,
        declared_assets=[
            {"asset": "a.b.example.com", "depth": 3},
            {"asset": "b.example.com", "depth": 2},
        ],
    )
    assert [asset["asset"] for asset in result["assets"]] == ["b.example.com", "example.com"]
    assert any(item["code"] == "CANDIDATE_DEPTH_EXCEEDED" for item in result["diagnostics"])
    with _raises(ValueError):
        discover("example.com", depth=0)
    with _raises(ValueError):
        discover("example.com", depth=MAX_DEPTH + 1)
    with _raises(ValueError):
        discover("example.com", depth=True)  # type: ignore[arg-type]


def test_allowlist_and_strict_mode() -> None:
    result = discover(
        "example.com",
        seeds=["api.example.com", "dev.example.com"],
        allowlist=["api.example.com"],
    )
    assert [asset["asset"] for asset in result["assets"]] == ["api.example.com", "example.com"]
    assert result["skipped"] == ["dev.example.com"]
    assert any(item["code"] == "SEED_NOT_ALLOWLISTED" for item in result["diagnostics"])
    with _raises(OutOfScopeError):
        discover("example.com", seeds=["evil.test"], strict=True)
    with _raises(OutOfScopeError):
        discover("example.com", seeds=["dev.example.com"], allowlist=["api.example.com"], strict=True)


def test_invalid_scope_values() -> None:
    invalid_scopes = [
        "", "   ", "https://example.com", "example.com/path",
        "example.com:443", "*.example.com", "single", "bad_label.example.com",
    ]
    for bad in invalid_scopes:
        with _raises(OutOfScopeError):
            discover(bad)
    with _raises(OutOfScopeError):
        discover(123)  # type: ignore[arg-type]


def test_provider_stub_is_deterministic() -> None:
    calls: list[tuple[str, int]] = []

    def provider(scope: str, depth: int) -> list[object]:
        calls.append((scope, depth))
        return [
            {"asset": "zeta.example.com", "metadata": {"ports": [443]}},
            "alpha.example.com",
            {"asset": "outside.test"},
            {"asset": "services.example.com", "kind": "service", "metadata": {"ports": [8080]}},
        ]

    first = discover("example.com", depth=2, provider=provider)
    second = discover("example.com", depth=2, provider=provider)
    assert first == second
    assert calls == [("example.com", 2), ("example.com", 2)]
    assert [asset["asset"] for asset in first["assets"]] == [
        "alpha.example.com", "example.com", "services.example.com", "zeta.example.com",
    ]
    services = next(asset for asset in first["assets"] if asset["asset"] == "services.example.com")
    assert services["kind"] == "service"
    assert any(item["code"] == "PROVIDER_OUT_OF_SCOPE" for item in first["diagnostics"])


def test_provider_errors_and_invalid_candidates() -> None:
    def broken(scope: str, depth: int) -> list[str]:
        raise RuntimeError("provider unavailable")

    result = discover(
        "example.com", provider=broken,
        declared_assets=[{"asset": "bad host"}, "example.com", 42],
    )
    assert [asset["asset"] for asset in result["assets"]] == ["example.com"]
    codes = {item["code"] for item in result["diagnostics"]}
    assert {"PROVIDER_ERROR", "DECLARED_INVALID", "CANDIDATE_INVALID"} <= codes
    assert result["stats"]["diagnostics"] == len(result["diagnostics"])
    with _raises(TypeError):
        discover("example.com", provider="not-callable")  # type: ignore[arg-type]
    with _raises(TypeError):
        discover("example.com", seeds="example.com")  # type: ignore[arg-type]


def test_metadata_sanitization_and_invalid_seeds() -> None:
    result = discover(
        "example.com",
        seeds=["bad host", 99, "ok.example.com"],
        declared_assets=[{
            "asset": "meta.example.com",
            "metadata": {"ports": [22, True], "bad": {"nested": 1}, "text": "a\nb"},
        }],
    )
    assert result["skipped"] == ["bad host", "<invalid:int>"]
    codes = {item["code"] for item in result["diagnostics"]}
    assert {"SEED_INVALID", "METADATA_VALUE_INVALID"} <= codes
    meta = next(asset for asset in result["assets"] if asset["asset"] == "meta.example.com")["metadata"]
    assert meta["ports"] == [22, True]
    assert meta["text"] == "a b"
    assert "bad" not in meta
```

## Examples

### Example 1: Scope-filtered seed discovery

```python
result = discover("example.com", seeds=["api.example.com", "outside.test"])
print([asset["asset"] for asset in result["assets"]])
print(result["skipped"], result["stats"]["duplicates"])
```

```text
['api.example.com', 'example.com']
['outside.test'] 0
```

### Example 2: Provider stub with metadata

```python
def stub(scope: str, depth: int) -> list[dict[str, object]]:
    return [{"asset": "admin.example.com", "metadata": {"ports": [22, 443]}}]


result = discover("example.com", depth=2, provider=stub)
admin = next(asset for asset in result["assets"] if asset["asset"] == "admin.example.com")
print(admin["asset"], admin["kind"], admin["depth"], admin["labels"])
print(admin["metadata"])
```

```text
admin.example.com subdomain 1 ['admin']
{'ports': [22, 443]}
```

### Example 3: Declared assets and diagnostics

```python
result = discover(
    "Example.COM",
    depth=1,
    declared_assets=[{"asset": "WWW.Example.com"}, {"asset": "evil.test"}],
)
print([asset["asset"] for asset in result["assets"]])
print([item["code"] for item in result["diagnostics"]])
```

```text
['example.com', 'www.example.com']
['DECLARED_OUT_OF_SCOPE']
```

## Conformance

- [ ] `discover` returns the scope root at depth 1 and normalizes scope case and trailing dots.
- [ ] Scope validation rejects empty strings, schemes, ports, paths, wildcards, non-ASCII names, and invalid labels.
- [ ] `depth` accepts integers from 1 to 5 and rejects booleans, strings, zero, negatives, and values above 5.
- [ ] Seeds outside scope are listed in `skipped` with a diagnostic unless `strict` raises `OutOfScopeError`.
- [ ] Allowlist entries restrict seeds, declared assets, and provider candidates by exact or subdomain match.
- [ ] Declared assets and provider candidates are normalized, scope-checked, allowlist-checked, and depth-filtered.
- [ ] Provider exceptions become a `PROVIDER_ERROR` diagnostic without propagating exception text.
- [ ] Provider output order does not affect results because provider candidates are sorted before merging.
- [ ] Duplicate hosts merge metadata and prefer lower depth, then source priority root, seed, declared, provider.
- [ ] Metadata scalars are sanitized, keys sorted, lists capped at 32 entries, and invalid values dropped with diagnostics.
- [ ] Assets sort by name, diagnostics by code/field/asset/message, and metadata keys alphabetically.
- [ ] Output includes `scope`, `depth`, `assets`, `skipped`, `diagnostics`, and `stats` with exact counters.
- [ ] Repeated calls with identical inputs return equal dictionaries and do not mutate caller inputs.
- [ ] No network, filesystem, process, randomness, clock, or third-party library is used by the reference code.

## Failure Modes

| Condition | Diagnostic or Exception | Remedy |
|-----------|-------------------------|--------|
| empty or malformed scope | `OutOfScopeError` | pass a bare authorized domain such as `example.com` |
| scope with scheme, port, path, or wildcard | `OutOfScopeError` | strip scheme, path, wildcard, and port before calling |
| non-string scope | `OutOfScopeError` | pass a Python string |
| non-integer, boolean, or out-of-range depth | `ValueError` | pass an integer from 1 to 5 |
| seeds not a sequence or a bare string | `TypeError` | pass a list or tuple of seed strings |
| more than 256 seeds | `ValueError` | split discovery into bounded batches |
| malformed seed string or non-string seed | `SEED_INVALID` diagnostic and `skipped` entry | correct the seed value |
| seed outside scope | `SEED_OUT_OF_SCOPE` or `OutOfScopeError` in strict mode | remove the seed or widen the authorized scope |
| seed outside allowlist | `SEED_NOT_ALLOWLISTED` or `OutOfScopeError` in strict mode | add the host to allowlist or remove it |
| malformed declared or provider candidate | `CANDIDATE_INVALID` or `DECLARED_INVALID` diagnostic | supply a host string or mapping with `asset` |
| candidate deeper than requested depth | `CANDIDATE_DEPTH_EXCEEDED` diagnostic | raise `depth` or lower candidate depth |
| provider raises an exception | `PROVIDER_ERROR` diagnostic | fix the stub; discovery continues with other sources |
| provider returns a non-iterable | `PROVIDER_INVALID` diagnostic | return a list or tuple of candidates |
| unsupported metadata value or structure | `METADATA_INVALID`, `METADATA_VALUE_INVALID`, or `METADATA_KEY_INVALID` | use scalar values or scalar lists |
| result exceeds 1000 assets | `ASSET_LIMIT_REACHED` diagnostic | narrow scope or split declared inputs |

## Quick Reference

- Entry point: `discover(scope, depth=1, seeds=None, *, declared_assets=None, provider=None, allowlist=None, strict=False)`.
- Models: `Diagnostic`, `Asset`, `OutOfScopeError`; helpers: `_normalize_host`, `_in_scope`, `_validate_scope`, `_validate_depth`, `_sanitize_metadata`, `_extract_entry`.
- Limits: depth 1-5, 256 seeds or allowlist entries, 1000 assets, 4 input sources, 32 metadata list items, 200 metadata characters.
- Source priority: `root`, `seed`, `declared`, `provider`; duplicates prefer lower depth before source priority.
- Asset keys: `asset`, `kind`, `depth`, `source`, `parent`, `labels`, `metadata`; result keys: `scope`, `depth`, `assets`, `skipped`, `diagnostics`, `stats`.
- Common diagnostics: `SEED_OUT_OF_SCOPE`, `SEED_INVALID`, `SEED_NOT_ALLOWLISTED`, `DECLARED_OUT_OF_SCOPE`, `PROVIDER_ERROR`, `CANDIDATE_DEPTH_EXCEEDED`, `ASSET_LIMIT_REACHED`.

## Related Modules

- `analyzer` consumes the `assets` list and emits ranked findings with evidence and confidence.
- `reporter` renders ranked findings into deterministic markdown and JSON reports.
- `system` composes `recon`, `analyzer`, and `reporter` into the security pipeline.

## References

- MAM specification and validation rules in `spec/SPEC.md`
- Full MAM design notes in `plan-doc/full-mam.md`
- Security system overview in `modules/examples/security-system/README.md`
- Python standard library modules: `dataclasses`, `re`, `typing`
