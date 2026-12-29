---
# MAM Metadata
id: example-tool
name: Rate-Limited HTTP Fetcher
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  A deterministic, transport-injected HTTP fetcher tool that enforces a token
  bucket rate limit, bounded exponential backoff retries, URL validation,
  response size limits, structured diagnostics, and a bounded idempotency cache
  keyed by URL, with no real network access in tests or examples.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool
  - http
  - rate-limit

dependencies: []

capabilities:
  - fetch
  - acquire_token

permissions:
  filesystem:
    - read
---

# Rate-Limited HTTP Fetcher

## Purpose

A `tool` is something an agent calls with arguments and gets a typed result
back. This module keeps the original `example-tool` identity and public API
while hardening it for production: a URL fetcher wrapped in a token bucket, a
bounded exponential backoff, strict URL validation, response normalization,
structured diagnostics, and a bounded idempotency cache.

The transport is injected as a callable. That is what makes the tool fully
deterministic and testable: examples and tests pass a virtual transport and
never touch the network, while a deployment can inject a transport backed by
`urllib` without changing the contract. The tool is side-effecting in the sense
that a real transport performs outbound requests, yet it is idempotent from the
caller's point of view because a successful URL is cached and repeated calls
return an equal result without consuming another token.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| url | string | Yes | Absolute `http` or `https` URL, at most `max_url_length` characters |
| transport | object | Yes | Callable taking a URL string and returning a `Response` or raising |
| capacity | number | No | Token bucket capacity, integer from 1 to 10,000, defaults to 3 |
| refill_per_second | number | No | Positive finite tokens added per elapsed second, defaults to 1.0 |
| max_attempts | number | No | Total attempts including the first, integer 1 to 10, defaults to 3 |
| max_cache_entries | number | No | Bounded cached URL count, integer 1 to 10,000, defaults to 256 |
| max_url_length | number | No | Maximum accepted URL length, integer 16 to 8,192, defaults to 2,048 |
| max_body_chars | number | No | Maximum retained response body characters, defaults to 1,000,000 |
| seconds | number | No | Non-negative finite elapsed seconds passed to `TokenBucket.advance` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| url | string | URL exactly as supplied by the caller |
| ok | boolean | `true` when the transport returned a 2xx response within body limits |
| status | number | HTTP status code, `0` when no response was received |
| body | string | Response body, truncated to `max_body_chars`, empty on failure |
| attempts | number | Number of transport attempts actually made |
| reason | string | Stable failure reason, empty on success |
| truncated | boolean | `true` when the retained body was truncated to `max_body_chars` |
| diagnostics | array | Structured diagnostic records with code, message, severity, field |
| granted | boolean | Result of `acquire_token`: `true` when one token was consumed |
| stats | object | `CacheStats` snapshot with entries, capacity, hits, misses, evictions |

## Capabilities

### fetch

Validate the URL, consult the bounded idempotency cache, consume one token per
attempt from the token bucket, call the injected transport, normalize the
response, retry only retryable failures with deterministic exponential backoff,
cache successful results, and return a plain dictionary with stable keys. The
capability never raises for caller or transport errors; every failure is
encoded in the result and its diagnostics.

### acquire_token

Consume exactly one token from the bucket when available and return `true`;
return `false` without mutating the bucket when the bucket is empty. The
module-level function `acquire_token(fetcher)` delegates to the method of the
same name so every capability has a public functional entry point.

## Tool Contract

| Field | Value | Description |
|-------|-------|-------------|
| signature | `fetch(url, transport, **options) -> dict` | Module-level capability entry point |
| class | `RateLimitedFetcher(transport, capacity, refill_per_second, max_attempts, ...)` | Stateful caller with cache and bucket |
| primary return | `dict` with `url`, `ok`, `status`, `body`, `attempts`, `reason` | Existing keys preserved for compatibility |
| additive fields | `truncated`, `diagnostics` | New structured fields, safe for older callers |
| side effects | Injected transport only | No socket, DNS, filesystem, environment, or clock access |
| idempotent | Per URL after success | Cached result returned verbatim without another token or call |
| retryable | Transport errors and retryable statuses | Bounded by `max_attempts` with capped backoff advance |
| non-retryable | Client errors, unsupported schemes, invalid URLs | Returns immediately after one attempt or zero attempts |

### Permissions

The module runs with `filesystem: read` declared in frontmatter and uses only
Python standard-library modules. It performs no filesystem reads, writes, or
imports of dynamic modules; the permission exists because the MAM tool
contract requires an explicit read-only baseline for example tools.

### Security

- Only `http` and `https` schemes are accepted; `file`, `ftp`, `data`,
  `javascript`, and any other scheme return `reason: unsupported_scheme`.
- URLs containing userinfo (`user:password@host`) are rejected as
  `invalid_url` so credentials cannot leak into logs or cache keys.
- Control characters, whitespace, and lengths above `max_url_length` are
  rejected before the transport is called.
- Response bodies are bounded by `max_body_chars` and marked `truncated` so a
  hostile endpoint cannot exhaust memory through the tool contract.
- Transport exceptions are wrapped into `transport_error:<Type>` without
  including arbitrary exception messages in the result.

## Rules

- The tool is idempotent per successful URL: repeating a call with the same URL
  returns an equal result and performs no additional transport call or token
  deduction.
- The tool is side-effecting against the injected transport and mutates the
  token bucket, so a caller must not add an outer retry loop for 5xx responses.
- Only `http` and `https` schemes are accepted; other schemes return
  `reason: unsupported_scheme` without calling the transport.
- A transport exception is retryable up to `max_attempts`; invalid response
  objects are treated as transport errors and never stored in the cache.
- Retry backoff is `min(0.5 * 2 ** (attempt - 1), 2.0)` seconds, applied to the
  bucket through deterministic `advance` so refill behavior is reproducible.
- A 4xx response other than 408, 425, and 429 is never retried because it will
  not become a 2xx; it returns `reason: client_error` after one attempt.
- Responses with a 5xx status or 408, 425, or 429 are retried until attempts
  are exhausted; a final 5xx returns `reason: server_error`.
- Non-2xx, non-4xx, non-retryable statuses return `reason: unexpected_status`
  without retrying and without caching.
- A success body longer than `max_body_chars` is sliced deterministically and
  returned with `truncated: true` and a `body_truncated` warning diagnostic.
- Validation precedes any bucket mutation or transport call; rejected
  configurations and URLs leave the cache and token bucket unchanged.
- The capability functions never raise for malformed URLs, transport errors,
  or unexpected status codes; configuration errors in the constructor raise
  `TypeError` or `ValueError` with descriptive messages.
- Cache capacity is bounded; inserting a new successful URL at capacity evicts
  the least-recently used URL and records one eviction in `cache_stats`.

## Workflow

```mermaid
flowchart TD
    A[fetch url] --> B{valid string and http scheme}
    B -->|no| E1[return unsupported_scheme or invalid_url]
    B -->|yes| C{success cached}
    C -->|yes| E2[promote cache entry and return copy]
    C -->|no| D[acquire token]
    D -->|refused| E3[return rate_limited with attempts made]
    D -->|granted| F[call injected transport]
    F --> G{transport raised or response invalid}
    G -->|yes| H[record transport_error diagnostic]
    G -->|no| I{status 2xx}
    I -->|yes| J[truncate body if needed cache and return ok]
    I -->|no| K{retryable status}
    K -->|no| L[return client_error or unexpected_status]
    K -->|yes| M{status at least 500}
    M -->|yes| H
    M -->|no| N[record retryable_status diagnostic]
    H --> O{attempt under max_attempts}
    N --> O
    O -->|yes| P[advance bucket by backoff delay]
    P --> D
    O -->|no| E4[return last failure with attempts exhausted]
```

## Python

```python
"""Deterministic rate-limited HTTP fetcher tool with injected transport."""
from __future__ import annotations

import math
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable, Mapping
from urllib.parse import urlsplit

__all__ = [
    "CacheStats", "Diagnostic", "RateLimitedFetcher", "Response",
    "TokenBucket", "TokenBucketState", "acquire_token", "backoff_delay",
    "fetch",
]

ALLOWED_SCHEMES = ("http://", "https://")
RETRYABLE_STATUSES = (408, 425, 429, 500, 502, 503, 504)
CLIENT_ERROR_STATUSES = (400, 401, 403, 404, 405, 409, 410, 413, 415, 422)
BACKOFF_BASE_SECONDS = 0.5
MAX_BACKOFF_SECONDS = 2.0
MIN_CAPACITY = 1
MAX_CAPACITY = 10_000
MIN_ATTEMPTS = 1
MAX_ATTEMPTS = 10
MIN_CACHE_ENTRIES = 1
MAX_CACHE_ENTRIES = 10_000
MIN_URL_LENGTH = 16
MAX_URL_LENGTH = 8_192
MAX_BODY_CHARS = 10_000_000


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic record attached to results and exceptions."""

    code: str
    message: str
    severity: str = "error"
    field: str = ""

    def as_dict(self) -> dict[str, Any]:
        """Return a JSON-friendly dictionary representation."""
        return {
            "code": self.code,
            "message": self.message,
            "severity": self.severity,
            "field": self.field,
        }


@dataclass(frozen=True)
class Response:
    """Transport response normalized to a status code and text body."""

    status: int
    body: str
    headers: Mapping[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class TokenBucketState:
    """Immutable token bucket snapshot."""

    capacity: int
    refill_per_second: float
    tokens: float
    elapsed: float


@dataclass(frozen=True)
class CacheStats:
    """Immutable idempotency cache statistics."""

    entries: int
    capacity: int
    hits: int
    misses: int
    evictions: int


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _bounded_int(value: Any, label: str, low: int, high: int) -> int:
    if not _is_int(value):
        raise TypeError(f"{label} must be an integer")
    if not low <= value <= high:
        raise ValueError(f"{label} must be between {low} and {high}")
    return value


def _positive_finite(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise TypeError(f"{label} must be a number")
    number = float(value)
    if not math.isfinite(number) or number <= 0.0:
        raise ValueError(f"{label} must be a positive finite number")
    return number


def _diagnostic(code: str, message: str, severity: str = "error",
                field_name: str = "") -> dict[str, Any]:
    return Diagnostic(code, message, severity, field_name).as_dict()


def backoff_delay(attempt: int) -> float:
    """Return deterministic capped exponential backoff for a 1-based attempt."""
    if not _is_int(attempt) or attempt < 1:
        raise ValueError("attempt must be a positive integer")
    return min(BACKOFF_BASE_SECONDS * (2 ** (attempt - 1)), MAX_BACKOFF_SECONDS)


class TokenBucket:
    """Deterministic token bucket with explicit logical time advancement."""

    def __init__(self, capacity: int = 3,
                 refill_per_second: float = 1.0) -> None:
        self.capacity = _bounded_int(capacity, "capacity", MIN_CAPACITY, MAX_CAPACITY)
        self.refill_per_second = _positive_finite(refill_per_second,
                                                  "refill_per_second")
        self.tokens = float(self.capacity)
        self.elapsed = 0.0

    def acquire(self) -> bool:
        """Consume one token when available without blocking."""
        if self.tokens + 1e-12 >= 1.0:
            self.tokens = max(0.0, self.tokens - 1.0)
            return True
        return False

    def advance(self, seconds: float) -> None:
        """Advance logical time and refill tokens up to capacity."""
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
            raise TypeError("seconds must be a number")
        value = float(seconds)
        if not math.isfinite(value) or value < 0.0:
            raise ValueError("seconds must be a non-negative finite number")
        self.elapsed += value
        self.tokens = min(float(self.capacity),
                          self.tokens + self.refill_per_second * value)

    def snapshot(self) -> TokenBucketState:
        """Return an immutable snapshot of bucket configuration and state."""
        return TokenBucketState(self.capacity, self.refill_per_second,
                                self.tokens, self.elapsed)


def _normalize_url(url: Any, max_url_length: int) -> tuple[str, str]:
    """Return (normalized_url, error_code) without contacting any network."""
    if not isinstance(url, str) or not url.startswith(ALLOWED_SCHEMES):
        return "", "unsupported_scheme"
    if len(url) > max_url_length:
        return "", "invalid_url"
    if any(ord(ch) < 33 or ord(ch) == 127 for ch in url):
        return "", "invalid_url"
    try:
        parts = urlsplit(url)
    except ValueError:
        return "", "invalid_url"
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return "", "invalid_url"
    if parts.username is not None or parts.password is not None:
        return "", "invalid_url"
    try:
        hostname = parts.hostname
        port = parts.port
    except ValueError:
        return "", "invalid_url"
    if not hostname or "." not in hostname or hostname.startswith(".") \
            or hostname.endswith(".") or ".." in hostname:
        return "", "invalid_url"
    if port is not None and not 1 <= port <= 65_535:
        return "", "invalid_url"
    return url, ""


class RateLimitedFetcher:
    """Fetch URLs through a token bucket, retry policy, and bounded cache."""

    def __init__(self, transport: Callable[[str], Response],
                 capacity: int = 3, refill_per_second: float = 1.0,
                 max_attempts: int = 3, *,
                 max_cache_entries: int = 256,
                 max_url_length: int = 2_048,
                 max_body_chars: int = 1_000_000) -> None:
        if not callable(transport):
            raise TypeError("transport must be callable")
        self.bucket = TokenBucket(capacity, refill_per_second)
        self.max_attempts = _bounded_int(max_attempts, "max_attempts",
                                         MIN_ATTEMPTS, MAX_ATTEMPTS)
        self.max_cache_entries = _bounded_int(
            max_cache_entries, "max_cache_entries",
            MIN_CACHE_ENTRIES, MAX_CACHE_ENTRIES)
        self.max_url_length = _bounded_int(max_url_length, "max_url_length",
                                           MIN_URL_LENGTH, MAX_URL_LENGTH)
        self.max_body_chars = _bounded_int(max_body_chars, "max_body_chars",
                                           0, MAX_BODY_CHARS)
        self.transport = transport
        self._cache: OrderedDict[str, dict[str, Any]] = OrderedDict()
        self._hits = 0
        self._misses = 0
        self._evictions = 0

    def acquire_token(self) -> bool:
        """Consume one token from the internal bucket when available."""
        return self.bucket.acquire()

    def cache_stats(self) -> CacheStats:
        """Return a deterministic snapshot of cache usage and counters."""
        return CacheStats(len(self._cache), self.max_cache_entries,
                          self._hits, self._misses, self._evictions)

    def _failure(self, url: str, status: int, reason: str, attempts: int,
                 diagnostics: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        records = list(diagnostics or [])
        if not records:
            records.append(_diagnostic(reason, f"fetch failed: {reason}"))
        return {
            "url": url,
            "ok": False,
            "status": status,
            "body": "",
            "attempts": attempts,
            "reason": reason,
            "truncated": False,
            "diagnostics": records,
        }

    def _copy_cached(self, url: str) -> dict[str, Any]:
        self._hits += 1
        self._cache.move_to_end(url)
        stored = self._cache[url]
        return {**stored, "diagnostics": [dict(item) for item in stored["diagnostics"]]}

    def _store_cache(self, url: str, result: dict[str, Any]) -> None:
        if len(self._cache) >= self.max_cache_entries:
            self._cache.popitem(last=False)
            self._evictions += 1
        self._cache[url] = {**result, "diagnostics": [dict(d) for d in result["diagnostics"]]}
        self._cache.move_to_end(url)

    def _success(self, url: str, response: Response, attempt: int,
                 diagnostics: list[dict[str, Any]]) -> dict[str, Any]:
        body = response.body
        truncated = False
        if len(body) > self.max_body_chars:
            body = body[:self.max_body_chars]
            truncated = True
            diagnostics.append(_diagnostic(
                "body_truncated",
                f"response body truncated to {self.max_body_chars} characters",
                "warning", "body"))
        return {
            "url": url,
            "ok": True,
            "status": response.status,
            "body": body,
            "attempts": attempt,
            "reason": "",
            "truncated": truncated,
            "diagnostics": diagnostics,
        }

    def fetch(self, url: str) -> dict[str, Any]:
        """Fetch a URL with validation, caching, rate limiting, and retries."""
        normalized, error_code = _normalize_url(url, self.max_url_length)
        if error_code:
            message = ("only http and https URLs are supported"
                       if error_code == "unsupported_scheme"
                       else "URL failed validation")
            return self._failure(str(url), 0, error_code, 0,
                                 [_diagnostic(error_code, message, "error", "url")])
        if normalized in self._cache:
            return self._copy_cached(normalized)
        self._misses += 1

        diagnostics: list[dict[str, Any]] = []
        last_failure: dict[str, Any] | None = None
        for attempt in range(1, self.max_attempts + 1):
            if not self.acquire_token():
                rate_diag = diagnostics + [_diagnostic(
                    "rate_limited", "token bucket is empty", "error", "bucket")]
                return self._failure(normalized, 429, "rate_limited",
                                     attempt - 1, rate_diag)
            try:
                response = self.transport(normalized)
            except Exception as exc:  # transport failures are retryable
                code = f"transport_error:{type(exc).__name__}"
                diagnostics.append(_diagnostic(
                    code, "transport raised an exception", "warning", "transport"))
                last_failure = self._failure(normalized, 0, code, attempt,
                                             list(diagnostics))
                retryable = True
            else:
                if not isinstance(response, Response) or not _is_int(response.status) \
                        or not 100 <= response.status <= 599 \
                        or not isinstance(response.body, str):
                    diagnostics.append(_diagnostic(
                        "transport_error:InvalidResponse",
                        "transport returned a malformed response", "warning",
                        "transport"))
                    last_failure = self._failure(
                        normalized, 0, "transport_error:InvalidResponse", attempt,
                        list(diagnostics))
                    retryable = True
                elif 200 <= response.status < 300:
                    result = self._success(normalized, response, attempt, diagnostics)
                    self._store_cache(normalized, result)
                    return result
                elif response.status in CLIENT_ERROR_STATUSES:
                    diagnostics.append(_diagnostic(
                        "client_error", f"HTTP {response.status} is not retryable",
                        "error", "status"))
                    result = self._failure(normalized, response.status,
                                           "client_error", attempt, diagnostics)
                    return result
                elif response.status in RETRYABLE_STATUSES:
                    reason = "server_error" if response.status >= 500 else "retryable_status"
                    diagnostics.append(_diagnostic(
                        reason, f"HTTP {response.status} is retryable",
                        "warning", "status"))
                    last_failure = self._failure(normalized, response.status,
                                                 reason, attempt, list(diagnostics))
                    retryable = True
                else:
                    diagnostics.append(_diagnostic(
                        "unexpected_status",
                        f"HTTP {response.status} is neither success nor retryable",
                        "error", "status"))
                    return self._failure(normalized, response.status,
                                         "unexpected_status", attempt, diagnostics)

            if not retryable or attempt == self.max_attempts:
                return last_failure or self._failure(
                    normalized, 0, "attempts_exhausted", attempt, diagnostics)
            self.bucket.advance(backoff_delay(attempt))

        return last_failure or self._failure(
            normalized, 0, "attempts_exhausted", self.max_attempts, diagnostics)

    def fetch_and_cache(self, url: str) -> dict[str, Any]:
        """Alias for `fetch` that makes the caching behavior explicit."""
        return self.fetch(url)


def fetch(url: str, transport: Callable[[str], Response],
          **options: Any) -> dict[str, Any]:
    """Module-level fetch capability preserving the original signature."""
    return RateLimitedFetcher(transport, **options).fetch(url)


def acquire_token(fetcher: RateLimitedFetcher) -> bool:
    """Module-level capability delegating to `fetcher.acquire_token`."""
    if not isinstance(fetcher, RateLimitedFetcher):
        raise TypeError("fetcher must be a RateLimitedFetcher")
    return fetcher.acquire_token()
```

## Tests

### Input

```yaml
url: "https://api.example.com/status"
transport: returns 200 with body "ok"
```

### Expected

```yaml
ok: true
status: 200
attempts: 1
```

```python
class RecordingTransport:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def __call__(self, url):
        self.calls.append(url)
        item = self.responses.pop(0) if self.responses else Response(200, "ok")
        if isinstance(item, Exception):
            raise item
        return item


def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def test_fetch_returns_ok_result():
    transport = RecordingTransport([Response(200, "ok")])
    result = fetch("https://api.example.com/status", transport)
    assert result["ok"] is True
    assert result["status"] == 200
    assert result["body"] == "ok"
    assert result["attempts"] == 1
    assert result["reason"] == ""
    assert result["truncated"] is False
    assert transport.calls == ["https://api.example.com/status"]


def test_unsupported_scheme_and_invalid_urls():
    transport = RecordingTransport([])
    bad_scheme = fetch("file:///etc/passwd", transport)
    assert bad_scheme["reason"] == "unsupported_scheme"
    assert bad_scheme["attempts"] == 0
    for bad in ("https://user:pw@example.com/x", "https://example.com/a b",
                "https://localhost/path", "not-a-url", ""):
        result = fetch(bad, transport)
        assert result["ok"] is False
        assert result["reason"] in ("unsupported_scheme", "invalid_url")
    assert transport.calls == []


def test_cache_is_idempotent_and_bounded_lru():
    transport = RecordingTransport([Response(200, "a"), Response(200, "b"),
                                    Response(200, "c")])
    tool = RateLimitedFetcher(transport, capacity=5, max_cache_entries=2)
    first = tool.fetch("https://api.example.com/a")
    second = tool.fetch("https://api.example.com/a")
    assert first == second
    assert len(transport.calls) == 1
    tool.fetch("https://api.example.com/b")
    tool.fetch("https://api.example.com/a")
    tool.fetch("https://api.example.com/c")
    stats = tool.cache_stats()
    assert stats.entries == 2
    assert stats.capacity == 2
    assert stats.evictions == 1
    assert stats.hits >= 2


def test_client_error_is_not_retried():
    transport = RecordingTransport([Response(404, "missing")])
    result = fetch("https://api.example.com/nope", transport, max_attempts=3)
    assert result["reason"] == "client_error"
    assert result["attempts"] == 1
    assert result["ok"] is False
    assert len(transport.calls) == 1


def test_server_error_retries_then_exhausts():
    transport = RecordingTransport([Response(503, "down"), Response(503, "down")])
    result = fetch("https://api.example.com/flaky", transport, max_attempts=2)
    assert result["ok"] is False
    assert result["reason"] == "server_error"
    assert result["attempts"] == 2
    assert len(transport.calls) == 2
    assert any(d["code"] == "server_error" for d in result["diagnostics"])


def test_rate_limit_is_reported_and_module_acquire_token():
    transport = RecordingTransport([Response(200, "a"), Response(200, "b")])
    tool = RateLimitedFetcher(transport, capacity=1, max_attempts=1)
    assert tool.fetch("https://api.example.com/a")["ok"] is True
    denied = tool.fetch("https://api.example.com/b")
    assert denied["reason"] == "rate_limited"
    assert denied["status"] == 429
    assert denied["attempts"] == 0
    assert len(transport.calls) == 1
    assert acquire_token(tool) is False
    tool.bucket.advance(1.0)
    assert acquire_token(tool) is True
    assert acquire_token(tool) is False
    expect_error(TypeError, lambda: acquire_token(object()))


def test_transport_exception_retry_then_success():
    transport = RecordingTransport([TimeoutError("slow"), Response(200, "ok")])
    result = fetch("https://api.example.com/slow", transport, max_attempts=2)
    assert result["ok"] is True
    assert result["attempts"] == 2
    assert result["body"] == "ok"
    assert any(d["code"] == "transport_error:TimeoutError"
               for d in result["diagnostics"])


def test_retryable_status_and_unexpected_status():
    transport = RecordingTransport([Response(429, "slow down"), Response(200, "ok")])
    result = fetch("https://api.example.com/limit", transport, max_attempts=2)
    assert result["ok"] is True and result["attempts"] == 2
    redirect = RecordingTransport([Response(302, "moved")])
    result2 = fetch("https://api.example.com/redirect", redirect)
    assert result2["reason"] == "unexpected_status"
    assert result2["attempts"] == 1 and len(redirect.calls) == 1


def test_body_truncation_and_invalid_response():
    huge = "x" * 32
    transport = RecordingTransport([Response(200, huge)])
    result = fetch("https://api.example.com/big", transport, max_body_chars=8)
    assert result["ok"] is True
    assert result["body"] == "x" * 8
    assert result["truncated"] is True
    assert any(d["code"] == "body_truncated" for d in result["diagnostics"])
    malformed = RecordingTransport(["not a response", Response(200, "fixed")])
    result2 = fetch("https://api.example.com/malformed", malformed, max_attempts=2)
    assert result2["ok"] is True and result2["attempts"] == 2


def test_backoff_bucket_and_configuration_validation():
    assert backoff_delay(1) == 0.5
    assert backoff_delay(2) == 1.0
    assert backoff_delay(9) == 2.0
    expect_error(ValueError, lambda: backoff_delay(0))
    bucket = TokenBucket(capacity=2, refill_per_second=0.5)
    assert bucket.acquire() is True and bucket.acquire() is True
    assert bucket.acquire() is False
    bucket.advance(4.0)
    assert bucket.snapshot().tokens == 2.0
    expect_error(ValueError, lambda: bucket.advance(-1.0))
    expect_error(ValueError, lambda: TokenBucket(capacity=0))
    expect_error(TypeError, lambda: TokenBucket(capacity=True))
    expect_error(ValueError, lambda: TokenBucket(refill_per_second=0))
    expect_error(TypeError, lambda: RateLimitedFetcher(None))
    expect_error(ValueError, lambda: RateLimitedFetcher(lambda u: Response(200, "ok"),
                                                        max_attempts=0))
    expect_error(ValueError, lambda: RateLimitedFetcher(lambda u: Response(200, "ok"),
                                                        max_cache_entries=0))
```

## Examples

### Successful fetch, cache hit, and client error

```python
def demo_transport(url):
    if "missing" in url:
        return Response(404, "not found")
    if "flaky" in url:
        return Response(503, "unavailable")
    return Response(200, "hello from " + url)


demo_tool = RateLimitedFetcher(demo_transport, capacity=5, max_attempts=2)
first_result = demo_tool.fetch("https://api.example.com/health")
second_result = demo_tool.fetch("https://api.example.com/health")
print("first:", first_result["status"], first_result["attempts"], first_result["body"])
print("cached_equal:", first_result == second_result)
print("missing:", demo_tool.fetch("https://api.example.com/missing")["reason"])
print("flaky:", demo_tool.fetch("https://api.example.com/flaky")["reason"])
print("scheme:", demo_tool.fetch("ftp://api.example.com/thing")["reason"])
print("stats:", demo_tool.cache_stats())
```

### Rate limiting with explicit logical clock advancement

```python
limited_transport = RecordingTransport([Response(200, "one"), Response(200, "two")])
limited_tool = RateLimitedFetcher(limited_transport, capacity=1,
                                  refill_per_second=1.0, max_attempts=1)
print("first:", limited_tool.fetch("https://api.example.com/one")["ok"])
print("blocked:", limited_tool.fetch("https://api.example.com/two")["reason"])
limited_tool.bucket.advance(1.0)
print("after_refill:", limited_tool.acquire_token())
print("state:", limited_tool.bucket.snapshot())
```

### Backoff diagnostics and body guard

```python
retry_transport = RecordingTransport([Response(502, "bad gateway"), Response(200, "fixed")])
retry_result = fetch("https://api.example.com/retry", retry_transport, max_attempts=3)
print("attempts:", retry_result["attempts"], "ok:", retry_result["ok"])
print("codes:", [item["code"] for item in retry_result["diagnostics"]])
for attempt in range(1, 5):
    print("delay", attempt, backoff_delay(attempt))
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity preserved | Conformant | `example-tool`, version `2.0.0`, type `tool`, name unchanged |
| Capabilities preserved and public | Conformant | `fetch` function and method, `acquire_token` function and method |
| Backward-compatible result keys | Conformant | Original `url`, `ok`, `status`, `body`, `attempts`, `reason` retained |
| Idempotent per successful URL | Conformant | Cache test proves equality and single transport call |
| Bounded deterministic retries | Conformant | Backoff and 503/429 retry/exhaustion tests |
| Client errors never retried | Conformant | 404 test proves one attempt |
| Token bucket rate limiting | Conformant | Capacity one denial, refill, and snapshot tests |
| URL and response validation | Conformant | Scheme, userinfo, whitespace, malformed response tests |
| Deterministic offline execution | Conformant | Injected transport only, no network or filesystem access |
| Additive diagnostics and size guard | Conformant | Diagnostic records and truncation test |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Non-string URL or non-http(s) scheme | `ok=False`, `reason=unsupported_scheme`, zero attempts | Supply an absolute `http` or `https` URL |
| Userinfo, whitespace, control characters, bad host, long URL | `ok=False`, `reason=invalid_url`, zero attempts | Normalize and sanitize the URL before calling |
| Bucket empty before an attempt | `ok=False`, `status=429`, `reason=rate_limited` | Advance logical time or raise bucket capacity |
| Transport raises an exception | Retried as `transport_error:<Type>` until attempts exhausted | Inject a stable transport or increase `max_attempts` |
| Transport returns non-`Response` or non-string body | Treated as `transport_error:InvalidResponse` and retried | Fix the transport response shape |
| 4xx client error (except 408, 425, 429) | Not retried; `reason=client_error` | Fix the request or resource path |
| 5xx or retryable status persists | Retried, then returns last `reason` with attempts exhausted | Surface the failure; do not add an outer retry loop |
| Unexpected 1xx/2xx/3xx status | Not retried; `reason=unexpected_status` | Handle redirects in the injected transport if desired |
| Body exceeds `max_body_chars` | Truncated with warning diagnostic and `truncated=True` | Increase `max_body_chars` within constructor bounds |
| Cache at capacity | Least-recently used entry evicted, eviction counted | Increase `max_cache_entries` within bounds |
| Invalid constructor options | Raises `TypeError` or `ValueError` before any call | Pass integer bounds and positive finite refill rate |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `fetch` | `fetch(url, transport, capacity=3, refill_per_second=1.0, max_attempts=3, ...)` | Result dictionary |
| `acquire_token` | `acquire_token(fetcher)` | `bool` |
| Constructor | `RateLimitedFetcher(transport, capacity=3, refill_per_second=1.0, max_attempts=3, *, max_cache_entries=256, max_url_length=2048, max_body_chars=1000000)` | Stateful fetcher |
| `fetcher.fetch` | `fetcher.fetch(url)` | Result dictionary |
| `fetcher.acquire_token` | `fetcher.acquire_token()` | `bool` |
| `fetcher.cache_stats` | `fetcher.cache_stats()` | `CacheStats` |
| `TokenBucket` | `TokenBucket(capacity=3, refill_per_second=1.0)` | Bucket with `acquire`, `advance`, `snapshot` |
| `backoff_delay` | `backoff_delay(attempt)` | Seconds capped at `2.0` |
| `Response` | `Response(status, body, headers={})` | Frozen response record |

## Related Modules

- [Tool System](../system.mam) — composition root for this example folder
- [Tool Template (Advanced)](../../../templates/tool/tool-advanced.mam) — reusable tool pattern with error taxonomy
- [Token Bucket Rate Limiter](../../component/modules/rate-limiter.mam) — standalone rate-limiter component
- [Circuit Breaker Component](../../component/modules/component.mam) — sibling resilience example

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Tool templates](../../../../modules/templates/tool/)
- [Tool README](../README.md)
- [Python `urllib.parse` documentation](https://docs.python.org/3/library/urllib.parse.html)
