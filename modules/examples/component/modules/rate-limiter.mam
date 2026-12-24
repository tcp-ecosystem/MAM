---
# MAM Metadata
id: example-rate-limiter
name: Token Bucket Rate Limiter
version: 2.0.0
type: component

author: MAM Team

description: >
  Deterministic token-bucket rate limiter component with an injected clock,
  fractional token accounting, burst capacity, atomic try_acquire and acquire
  decisions, accurate retry_after hints, and snapshot metrics. Invalid
  configuration, clock regressions, and impossible requests are reported with
  structured diagnostics and no network or filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - component
  - resilience
  - rate-limiting

dependencies: []

capabilities:
  - acquire
  - try_acquire
  - retry_after
  - bucket_state

permissions:
  filesystem:
    - read
---

# Token Bucket Rate Limiter

## Purpose

A `component` is a reusable part of a larger system with a stable contract,
explicit failure modes, and no opinion about what it guards. This token bucket
holds at most `capacity` tokens, starts with `initial_tokens`, and refills at
`refill_rate` tokens per second through an injected clock. Bursts up to the
current balance pass immediately; excess traffic is refused by `try_acquire` or
rejected by `acquire` with typed `RateLimitExceeded` and an accurate
`retry_after`. Everything is deterministic, stdlib-only, and side-effect free.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| limiter | object | Yes | `TokenBucketLimiter` target for module-level capability functions |
| tokens | number | No | Tokens to consume, finite in `(0, capacity]`; defaults to `1.0` |
| capacity | number | No | Maximum burst size, finite in `(0, 2**53]`; defaults to `10.0` |
| refill_rate | number | No | Tokens added per second, finite and positive; defaults to `1.0` |
| initial_tokens | number | No | Starting balance in `[0, capacity]`; defaults to `capacity` |
| clock | object | Yes | Zero-argument callable returning finite monotonic seconds; inject `FakeClock` in tests |
| name | string | No | Non-empty label in receipts, rejections, and snapshots; defaults to `bucket` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| acquire | object | `AcquireResult` with `granted`, `remaining`, `timestamp`, `name`; raises when exhausted |
| try_acquire | boolean | `true` when tokens were deducted, `false` when refused without consuming tokens |
| retry_after | number | Seconds until the request succeeds, `0.0` when available; never consumes tokens |
| bucket_state | object | Snapshot of configuration, tokens, utilization, flags, counters, timestamps |
| errors | object | `RateLimitExceeded` or `RateLimiterError` subclasses with stable code, field, and `as_dict()` |

## Capabilities

### acquire
Consume tokens atomically or raise `RateLimitExceeded` with the exact retry hint; returns an immutable receipt.
### try_acquire
Atomically consume tokens and return a boolean verdict; refusals are counted but never raise or deduct.
### retry_after
Compute seconds until tokens become available, refilling to the current clock time without consuming or counting.
### bucket_state
Refill to the current clock time and return a deterministic snapshot of configuration, balance, and metrics.

## Rules

- The bucket starts at `initial_tokens` (default `capacity`), stays in `[0, capacity]`, and refills `min(capacity, tokens + elapsed * refill_rate)` using only the injected clock.
- `try_acquire` and `acquire` run under one lock: read clock, refill, check, deduct; a request is granted when `tokens + 1e-12 >= requested`, clamping residue at or below `1e-12` to `0.0`.
- `try_acquire` returns `False` on refusal without raising; `acquire` raises `RateLimitExceeded`; `retry_after` returns the wait without consuming or counting.
- `capacity` is finite in `(0, 2**53]`, `refill_rate` is finite and positive, and `initial_tokens` is in `[0, capacity]`.
- `tokens` is finite in `(0, capacity]`; booleans, strings, `None`, NaN, and infinity are rejected with structured diagnostics.
- A clock moving backwards raises `ClockError` (`CLOCK_REGRESSION`) before any mutation; a clock that raises or returns non-numeric or non-finite data raises `ClockError` (`CLOCK_INVALID`).
- A wait beyond the finite float range raises `RateLimiterError` (`RETRY_AFTER_OVERFLOW`) instead of returning infinity.
- The component uses only the Python standard library, has no secrets, and performs no network or disk I/O.

## Workflow

```mermaid
flowchart TD
    A[Request tokens] --> B{tokens valid and within capacity}
    B -->|no| C[Raise InvalidRequestError]
    B -->|yes| D[Lock bucket and read injected clock]
    D --> E{clock valid and monotonic}
    E -->|no| F[Raise ClockError without mutation]
    E -->|yes| G[Refill balance capped at capacity]
    G --> H{balance plus tolerance covers request}
    H -->|yes| I[Deduct and return receipt or True]
    H -->|no| J[Compute retry_after from deficit and rate]
    J --> K{wait finite}
    K -->|no| L[Raise RETRY_AFTER_OVERFLOW]
    K -->|yes| M[try_acquire returns False or acquire raises RateLimitExceeded; bucket_state and retry_after never consume]
```

## Python

```python
"""Deterministic token-bucket rate limiter with an injected monotonic clock."""
from __future__ import annotations
from dataclasses import dataclass
import math
import threading
import time
from typing import Any, Callable
MAX_CAPACITY = float(2**53)
_EPSILON = 1e-12
class RateLimiterError(ValueError):
    """Base validation error carrying a stable code, message, and field."""
    def __init__(self, code: str, message: str, field: str | None = None) -> None:
        super().__init__(message)
        self.code, self.message, self.field = code, message, field
    def as_dict(self) -> dict[str, Any]:
        """Serialize the error into a structured diagnostic mapping."""
        return {"code": self.code, "message": self.message, "field": self.field, "severity": "error"}
class ConfigurationError(RateLimiterError):
    """Raised when constructor or module-level arguments are invalid."""
class InvalidRequestError(RateLimiterError):
    """Raised when a token request cannot be satisfied by the configuration."""
class ClockError(RateLimiterError):
    """Raised when the injected clock is unusable or moves backwards."""
class RateLimitExceeded(RuntimeError):
    """Raised by acquire when the bucket cannot grant the requested tokens."""
    def __init__(self, *, name: str, requested: float, available: float,
                 retry_after: float, capacity: float, refill_rate: float) -> None:
        self.name, self.requested, self.available = name, requested, available
        self.retry_after, self.capacity, self.refill_rate = retry_after, capacity, refill_rate
        super().__init__(f"{name} rate limit exceeded: requested {requested:g} token(s), "
                         f"{available:g} available; retry after {retry_after:.6g}s")
    def as_dict(self) -> dict[str, Any]:
        """Serialize the rejection for logs, metrics, or HTTP headers."""
        return {"code": "RATE_LIMIT_EXCEEDED", "name": self.name,
                "requested": _clean_number(self.requested), "available": _clean_number(self.available),
                "retry_after": _clean_number(self.retry_after), "capacity": _clean_number(self.capacity),
                "refill_rate": _clean_number(self.refill_rate)}
@dataclass(frozen=True)
class AcquireResult:
    """Immutable receipt returned by acquire after tokens were deducted."""
    granted: float
    remaining: float
    timestamp: float
    name: str
    def as_dict(self) -> dict[str, Any]:
        """Return the receipt as a JSON-compatible mapping."""
        return {"granted": self.granted, "remaining": self.remaining,
                "timestamp": self.timestamp, "name": self.name}
def _clean_number(value: float, places: int = 9) -> float:
    """Round deterministic outputs and normalize negative zero."""
    rounded = round(float(value), places)
    return 0.0 if rounded == 0.0 else rounded
def _number_field(value: Any, code: str, field: str, error_type: type[RateLimiterError]) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise error_type(code, f"{field} must be a finite number", field)
    number = float(value)
    if not math.isfinite(number):
        raise error_type(code, f"{field} must be finite", field)
    return number
def _validate_capacity(value: Any) -> float:
    number = _number_field(value, "INVALID_CAPACITY", "capacity", ConfigurationError)
    if number <= 0.0:
        raise ConfigurationError("INVALID_CAPACITY", "capacity must be positive", "capacity")
    if number > MAX_CAPACITY:
        raise ConfigurationError("CAPACITY_OUT_OF_RANGE", f"capacity must not exceed {MAX_CAPACITY:g}", "capacity")
    return number
def _validate_refill_rate(value: Any) -> float:
    number = _number_field(value, "INVALID_REFILL_RATE", "refill_rate", ConfigurationError)
    if number <= 0.0:
        raise ConfigurationError("INVALID_REFILL_RATE", "refill_rate must be positive", "refill_rate")
    return number
def _validate_initial_tokens(value: Any, capacity: float) -> float:
    number = _number_field(value, "INVALID_INITIAL_TOKENS", "initial_tokens", ConfigurationError)
    if number < 0.0 or number > capacity:
        raise ConfigurationError("INVALID_INITIAL_TOKENS",
                                 f"initial_tokens must be in [0, {capacity:g}]", "initial_tokens")
    return number
def _monotonic_clock() -> float:
    """Default clock used only when the caller omits one."""
    return time.monotonic()
class TokenBucketLimiter:
    """Thread-safe token bucket with fractional tokens and an injected clock."""
    def __init__(self, capacity: float = 10.0, refill_rate: float = 1.0,
                 initial_tokens: float | None = None,
                 clock: Callable[[], float] | None = None,
                 name: str = "bucket") -> None:
        self._capacity = _validate_capacity(capacity)
        self._refill_rate = _validate_refill_rate(refill_rate)
        self._initial_tokens = (self._capacity if initial_tokens is None
                                else _validate_initial_tokens(initial_tokens, self._capacity))
        if not isinstance(name, str) or not name.strip():
            raise ConfigurationError("INVALID_NAME", "name must be a non-empty string", "name")
        resolved = _monotonic_clock if clock is None else clock
        if not callable(resolved):
            raise ConfigurationError("INVALID_CLOCK", "clock must be callable", "clock")
        self._clock, self._name, self._lock = resolved, name.strip(), threading.Lock()
        self._tokens = self._initial_tokens
        self._started_at = self._read_clock()
        self._last_refill = self._started_at
        self._requests = self._acquired = self._rejected = 0
        self._tokens_granted = self._total_retry_after = self._last_retry_after = 0.0
        self._last_acquired_at = self._last_rejected_at = None
    def _read_clock(self) -> float:
        try:
            reading = self._clock()
        except Exception as exc:
            raise ClockError("CLOCK_INVALID", f"clock raised {type(exc).__name__}: {exc}", "clock") from exc
        if isinstance(reading, bool) or not isinstance(reading, (int, float)):
            raise ClockError("CLOCK_INVALID", f"clock returned {type(reading).__name__}", "clock")
        value = float(reading)
        if not math.isfinite(value):
            raise ClockError("CLOCK_INVALID", "clock returned non-finite value", "clock")
        return value
    def _refill_locked(self, now: float) -> None:
        if now < self._last_refill:
            raise ClockError("CLOCK_REGRESSION", f"clock moved backwards by {self._last_refill - now:g}s", "clock")
        elapsed = now - self._last_refill
        if elapsed > 0.0:
            refill = elapsed * self._refill_rate
            self._tokens = min(self._capacity, self._tokens + refill) if math.isfinite(refill) else self._capacity
            self._last_refill = now
        self._tokens = min(self._capacity, max(0.0, self._tokens))
    def _validate_request(self, tokens: Any) -> float:
        if isinstance(tokens, bool) or not isinstance(tokens, (int, float)):
            raise InvalidRequestError("INVALID_TOKENS", "tokens must be a finite number > 0", "tokens")
        amount = float(tokens)
        if not math.isfinite(amount) or amount <= 0.0:
            raise InvalidRequestError("INVALID_TOKENS", "tokens must be finite and > 0", "tokens")
        if amount > self._capacity:
            raise InvalidRequestError("REQUEST_EXCEEDS_CAPACITY",
                                      f"requested {amount:g} > capacity {self._capacity:g}", "tokens")
        return amount
    def _wait_locked(self, amount: float) -> float:
        deficit = amount - self._tokens
        if deficit <= _EPSILON:
            return 0.0
        try:
            wait = deficit / self._refill_rate
        except OverflowError as exc:
            raise RateLimiterError("RETRY_AFTER_OVERFLOW", "retry_after overflow", "refill_rate") from exc
        if not math.isfinite(wait):
            raise RateLimiterError("RETRY_AFTER_OVERFLOW", "retry_after overflow", "refill_rate")
        return wait
    def _grant_locked(self, amount: float, now: float) -> AcquireResult:
        remaining = self._tokens - amount
        self._tokens = 0.0 if remaining <= _EPSILON else remaining
        self._requests, self._acquired = self._requests + 1, self._acquired + 1
        self._tokens_granted, self._last_retry_after = self._tokens_granted + amount, 0.0
        self._last_acquired_at = now
        return AcquireResult(_clean_number(amount), _clean_number(self._tokens), _clean_number(now), self._name)
    def _deny_locked(self, amount: float, now: float) -> RateLimitExceeded:
        wait = self._wait_locked(amount)
        self._requests, self._rejected = self._requests + 1, self._rejected + 1
        self._total_retry_after, self._last_retry_after = self._total_retry_after + wait, wait
        self._last_rejected_at = now
        return RateLimitExceeded(name=self._name, requested=_clean_number(amount),
                                 available=_clean_number(self._tokens), retry_after=_clean_number(wait),
                                 capacity=_clean_number(self._capacity),
                                 refill_rate=_clean_number(self._refill_rate))
    def try_acquire(self, tokens: float = 1.0) -> bool:
        """Atomically attempt to consume tokens; return False when insufficient."""
        amount = self._validate_request(tokens)
        with self._lock:
            now = self._read_clock()
            self._refill_locked(now)
            if self._tokens + _EPSILON >= amount:
                self._grant_locked(amount, now)
                return True
            self._deny_locked(amount, now)
            return False
    def acquire(self, tokens: float = 1.0) -> AcquireResult:
        """Consume tokens or raise RateLimitExceeded with a retry_after hint."""
        amount = self._validate_request(tokens)
        with self._lock:
            now = self._read_clock()
            self._refill_locked(now)
            if self._tokens + _EPSILON >= amount:
                return self._grant_locked(amount, now)
            raise self._deny_locked(amount, now)
    def retry_after(self, tokens: float = 1.0) -> float:
        """Return seconds until tokens can be granted without consuming any."""
        amount = self._validate_request(tokens)
        with self._lock:
            now = self._read_clock()
            self._refill_locked(now)
            return _clean_number(self._wait_locked(amount))
    def bucket_state(self) -> dict[str, Any]:
        """Return a deterministic snapshot of configuration, balance, and metrics."""
        with self._lock:
            now = self._read_clock()
            self._refill_locked(now)
            return {
                "name": self._name, "capacity": _clean_number(self._capacity),
                "refill_rate": _clean_number(self._refill_rate), "initial_tokens": _clean_number(self._initial_tokens),
                "tokens": _clean_number(self._tokens), "utilization": _clean_number(self._tokens / self._capacity),
                "full": self._tokens >= self._capacity - _EPSILON, "empty": self._tokens <= _EPSILON,
                "requests": self._requests, "acquired": self._acquired, "rejected": self._rejected,
                "tokens_granted": _clean_number(self._tokens_granted),
                "total_retry_after": _clean_number(self._total_retry_after),
                "last_retry_after": _clean_number(self._last_retry_after),
                "last_refill": _clean_number(self._last_refill),
                "last_acquired_at": None if self._last_acquired_at is None else _clean_number(self._last_acquired_at),
                "last_rejected_at": None if self._last_rejected_at is None else _clean_number(self._last_rejected_at),
                "started_at": _clean_number(self._started_at), "now": _clean_number(now),
            }
def _require_limiter(limiter: Any) -> TokenBucketLimiter:
    if not isinstance(limiter, TokenBucketLimiter):
        raise InvalidRequestError("INVALID_LIMITER",
                                  f"limiter must be a TokenBucketLimiter, got {type(limiter).__name__}", "limiter")
    return limiter
def acquire(limiter: TokenBucketLimiter, tokens: float = 1.0) -> AcquireResult:
    """Capability function equivalent to TokenBucketLimiter.acquire."""
    return _require_limiter(limiter).acquire(tokens)
def try_acquire(limiter: TokenBucketLimiter, tokens: float = 1.0) -> bool:
    """Capability function equivalent to TokenBucketLimiter.try_acquire."""
    return _require_limiter(limiter).try_acquire(tokens)
def retry_after(limiter: TokenBucketLimiter, tokens: float = 1.0) -> float:
    """Capability function equivalent to TokenBucketLimiter.retry_after."""
    return _require_limiter(limiter).retry_after(tokens)
def bucket_state(limiter: TokenBucketLimiter) -> dict[str, Any]:
    """Capability function equivalent to TokenBucketLimiter.bucket_state."""
    return _require_limiter(limiter).bucket_state()
class FakeClock:
    """Deterministic manual clock for tests and examples; never sleeps."""
    def __init__(self, start: float = 0.0) -> None:
        if isinstance(start, bool) or not isinstance(start, (int, float)) or not math.isfinite(float(start)):
            raise ValueError("start must be a finite number")
        self._now = float(start)
    @property
    def now(self) -> float:
        """Current clock value in seconds."""
        return self._now
    def __call__(self) -> float:
        return self._now
    @staticmethod
    def _seconds(seconds: float) -> float:
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or not math.isfinite(float(seconds)) or seconds < 0:
            raise ValueError("seconds must be finite and non-negative")
        return float(seconds)
    def _apply(self, delta: float) -> float:
        updated = self._now + delta
        if not math.isfinite(updated):
            raise ValueError("clock value would become non-finite")
        self._now = updated
        return self._now
    def advance(self, seconds: float) -> float:
        """Move the clock forward by a finite non-negative amount."""
        return self._apply(self._seconds(seconds))
    def rewind(self, seconds: float) -> float:
        """Move the clock backward to exercise regression handling."""
        return self._apply(-self._seconds(seconds))
```

## Tests

### Input

```yaml
capacity: 3
refill_rate: 0.5
initial_tokens: 3
tokens: 1
clock: FakeClock
```

### Expected

```yaml
try_acquire: true
remaining: 2
rejected: 0
```

```python
def expect_error(error_type, code, callback):
    try:
        callback()
    except error_type as exc:
        assert exc.code == code, (exc.code, code)
        return exc
    raise AssertionError(f"expected {error_type.__name__} with code {code}")

def make_limiter(**kwargs):
    kwargs.setdefault("clock", FakeClock())
    return TokenBucketLimiter(**kwargs)

def test_refill_snapshot_shape_and_defaults():
    clock = FakeClock(100.0)
    limiter = TokenBucketLimiter(capacity=5.0, refill_rate=2.0, initial_tokens=1.0, clock=clock, name="api")
    state = limiter.bucket_state()
    assert set(state) == {"name", "capacity", "refill_rate", "initial_tokens", "tokens", "utilization",
                          "full", "empty", "requests", "acquired", "rejected", "tokens_granted",
                          "total_retry_after", "last_retry_after", "last_refill", "last_acquired_at",
                          "last_rejected_at", "started_at", "now"}
    assert (state["name"], state["tokens"], state["full"], state["utilization"]) == ("api", 1.0, False, 0.2)
    clock.advance(1.0)
    assert bucket_state(limiter)["tokens"] == 3.0
    clock.advance(10.0)
    refilled = limiter.bucket_state()
    assert (refilled["tokens"], refilled["full"], refilled["utilization"]) == (5.0, True, 1.0)
    assert make_limiter(capacity=3.0, refill_rate=0.5).bucket_state()["initial_tokens"] == 3.0

def test_try_acquire_burst_and_metrics():
    limiter = TokenBucketLimiter(capacity=3.0, refill_rate=0.5, clock=FakeClock())
    assert limiter.try_acquire() is True and limiter.try_acquire(2.0) is True
    state = limiter.bucket_state()
    assert (state["tokens"], state["empty"], state["requests"], state["acquired"]) == (0.0, True, 2, 2)
    assert (state["rejected"], state["tokens_granted"]) == (0, 3.0)
    assert limiter.try_acquire() is False
    denied = limiter.bucket_state()
    assert (denied["requests"], denied["acquired"], denied["rejected"], denied["last_retry_after"]) == (3, 2, 1, 2.0)
    clock = FakeClock()
    burst = TokenBucketLimiter(capacity=5.0, refill_rate=1.0, clock=clock)
    assert [burst.try_acquire() for _ in range(6)] == [True] * 5 + [False]
    assert burst.retry_after() == 1.0
    clock.advance(0.5)
    assert burst.retry_after() == 0.5
    clock.advance(0.5)
    assert burst.acquire().remaining == 0.0

def test_acquire_receipt_rejection_and_recovery():
    clock = FakeClock(5.0)
    limiter = TokenBucketLimiter(capacity=2.0, refill_rate=1.0, clock=clock, name="search")
    receipt = limiter.acquire(1.5)
    assert isinstance(receipt, AcquireResult)
    assert receipt.as_dict() == {"granted": 1.5, "remaining": 0.5, "timestamp": 5.0, "name": "search"}
    try:
        limiter.acquire(1.0)
    except RateLimitExceeded as exc:
        assert (exc.requested, exc.available, exc.retry_after) == (1.0, 0.5, 0.5)
        assert exc.as_dict()["code"] == "RATE_LIMIT_EXCEEDED" and exc.name == "search"
    else:
        raise AssertionError("expected RateLimitExceeded")
    clock.advance(0.25)
    assert limiter.try_acquire(1.0) is False
    clock.advance(0.25)
    assert limiter.acquire(1.0).remaining == 0.0 and limiter.bucket_state()["rejected"] == 2

def test_retry_after_and_rejection_metrics():
    clock = FakeClock()
    limiter = TokenBucketLimiter(capacity=10.0, refill_rate=2.0, initial_tokens=3.0, clock=clock)
    assert (limiter.retry_after(4.0), limiter.retry_after(1.0)) == (0.5, 0.0)
    assert limiter.bucket_state()["tokens"] == 3.0 and limiter.bucket_state()["requests"] == 0
    clock.advance(0.5)
    assert limiter.retry_after(4.0) == 0.0 and limiter.bucket_state()["tokens"] == 4.0
    limiter.acquire(4.0)
    assert limiter.try_acquire(1.0) is False and limiter.retry_after(1.0) == 0.5
    clock.advance(0.25)
    assert limiter.try_acquire(1.0) is False
    state = limiter.bucket_state()
    assert (state["rejected"], state["total_retry_after"], state["last_retry_after"]) == (2, 0.75, 0.25)
    clock.advance(0.25)
    assert limiter.acquire(1.0).remaining == 0.0 and limiter.bucket_state()["last_retry_after"] == 0.0

def test_fractional_tokens_and_clock_regression():
    limiter = make_limiter(capacity=1.0, refill_rate=1.0)
    assert [limiter.acquire(t).remaining for t in (0.1, 0.2, 0.4)] == [0.9, 0.7, 0.3]
    final = limiter.acquire(0.3)
    assert final.granted == 0.3 and final.remaining == 0.0 and limiter.bucket_state()["empty"] is True
    clock = FakeClock(10.0)
    guarded = TokenBucketLimiter(capacity=4.0, refill_rate=1.0, initial_tokens=2.0, clock=clock)
    guarded.acquire(1.0)
    clock.rewind(2.0)
    exc = expect_error(ClockError, "CLOCK_REGRESSION", lambda: guarded.try_acquire(1.0))
    assert exc.as_dict()["field"] == "clock"
    clock.advance(2.0)
    assert guarded.bucket_state()["tokens"] == 1.0 and guarded.bucket_state()["requests"] == 1
    clock.advance(1.0)
    assert guarded.acquire(1.0).remaining == 1.0

def test_validation_capacity_bounds_and_requests():
    nan, inf = float("nan"), float("inf")
    cases = (("capacity", "INVALID_CAPACITY", (0, -1, True, "3", nan, inf)),
             ("refill_rate", "INVALID_REFILL_RATE", (0, 0.0, -1, True, "1", nan, inf)),
             ("initial_tokens", "INVALID_INITIAL_TOKENS", (-0.1, 21.0, True, "1", nan)),
             ("name", "INVALID_NAME", ("", "   ", 7)))
    for field, code, values in cases:
        for value in values:
            kwargs = {"capacity": 20.0, field: value} if field == "initial_tokens" else {field: value}
            expect_error(ConfigurationError, code, lambda kw=kwargs: TokenBucketLimiter(**kw))
    expect_error(ConfigurationError, "CAPACITY_OUT_OF_RANGE", lambda: TokenBucketLimiter(capacity=MAX_CAPACITY * 2.0))
    boundary = make_limiter(capacity=MAX_CAPACITY, refill_rate=1.0)
    assert boundary.acquire(MAX_CAPACITY).remaining == 0.0 and boundary.bucket_state()["empty"] is True
    limiter = make_limiter(capacity=5.0, refill_rate=1.0)
    for bad in (0, -1, True, "1", None, nan, inf):
        expect_error(InvalidRequestError, "INVALID_TOKENS", lambda value=bad: limiter.try_acquire(value))
    exc = expect_error(InvalidRequestError, "REQUEST_EXCEEDS_CAPACITY", lambda: limiter.acquire(5.001))
    assert exc.as_dict()["field"] == "tokens" and limiter.bucket_state()["requests"] == 0
    expect_error(InvalidRequestError, "INVALID_LIMITER", lambda: try_acquire(object()))

def test_invalid_clocks_large_waits_and_module_functions():
    def raising_clock():
        raise RuntimeError("clock failed")
    for bad_clock in (lambda: True, lambda: float("nan"), lambda: "1.0", raising_clock):
        exc = expect_error(ClockError, "CLOCK_INVALID", lambda clock=bad_clock: TokenBucketLimiter(clock=clock))
        assert exc.as_dict()["field"] == "clock"
    expect_error(ConfigurationError, "INVALID_CLOCK", lambda: TokenBucketLimiter(clock="not-callable"))
    readings = iter([0.0, float("inf")])
    late_failure = TokenBucketLimiter(clock=lambda: next(readings))
    expect_error(ClockError, "CLOCK_INVALID", lambda: late_failure.try_acquire())
    limiter = TokenBucketLimiter(capacity=1_000_000.0, refill_rate=0.001, initial_tokens=0.0, clock=FakeClock())
    assert limiter.retry_after(1_000_000.0) == 1_000_000_000.0
    try:
        limiter.acquire(1_000_000.0)
    except RateLimitExceeded as exc:
        assert exc.retry_after == 1_000_000_000.0
    else:
        raise AssertionError("expected RateLimitExceeded with large retry_after")
    extreme = TokenBucketLimiter(capacity=1_000_000_000.0, refill_rate=1e-300, initial_tokens=0.0, clock=FakeClock())
    expect_error(RateLimiterError, "RETRY_AFTER_OVERFLOW", lambda: extreme.retry_after(1_000_000_000.0))
    api = make_limiter(capacity=2.0, refill_rate=1.0)
    assert try_acquire(api, 1.0) is True and acquire(api).remaining == 0.0
    try:
        acquire(api, 1.0)
    except RateLimitExceeded:
        pass
    else:
        raise AssertionError("expected module-level acquire to raise")
    assert retry_after(api, 1.0) == 1.0
    api_state = bucket_state(api)
    assert (api_state["requests"], api_state["acquired"], api_state["rejected"]) == (3, 2, 1)

def test_fake_clock_and_atomic_threads():
    clock = FakeClock(2.0)
    assert clock.now == 2.0 and clock() == 2.0 and clock.advance(1.5) == 3.5 and clock.rewind(0.5) == 3.0
    for bad in (-1, True, "1", float("nan")):
        try:
            clock.advance(bad)
        except ValueError:
            pass
        else:
            raise AssertionError(f"expected ValueError for advance({bad!r})")
    try:
        FakeClock(float("inf"))
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError for non-finite start")
    limiter = TokenBucketLimiter(capacity=10.0, refill_rate=1.0, initial_tokens=10.0, clock=FakeClock())
    outcomes, guard, start = [], threading.Lock(), threading.Barrier(20)
    def worker():
        start.wait()
        granted = limiter.try_acquire(1.0)
        with guard:
            outcomes.append(granted)
    threads = [threading.Thread(target=worker) for _ in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert outcomes.count(True) == 10 and outcomes.count(False) == 10
    state = limiter.bucket_state()
    assert (state["requests"], state["acquired"], state["rejected"]) == (20, 10, 10)
    assert state["tokens"] == 0.0 and state["tokens_granted"] == 10.0
```

## Examples

### Burst Capacity and Typed Rejection

```python
clock = FakeClock()
limiter = TokenBucketLimiter(capacity=3.0, refill_rate=0.5, clock=clock, name="checkout")
for request in range(5):
    try:
        print(request, "granted, remaining", limiter.acquire().remaining)
    except RateLimitExceeded as exc:
        print(request, "rejected, retry after", exc.retry_after, "seconds")
print("snapshot tokens:", limiter.bucket_state()["tokens"])
```

### Retry-After, Fractional Budget, and Metrics

```python
clock = FakeClock(50.0)
limiter = TokenBucketLimiter(capacity=2.0, refill_rate=1.5, initial_tokens=0.5, clock=clock, name="export")
print("retry after:", retry_after(limiter, 1.0), "seconds")
print("grants:", limiter.try_acquire(0.25), limiter.try_acquire(0.5), limiter.try_acquire(2.0))
clock.advance(1.0)
state = bucket_state(limiter)
print("receipt:", acquire(limiter, 1.0).as_dict(), "state:", {k: state[k] for k in ("requests", "tokens", "utilization")})
```

## Conformance

- [ ] Frontmatter preserves id `example-rate-limiter`, name, version `2.0.0`, type `component`, author, license, runtime, tags, empty dependencies, four capabilities, and filesystem read permission.
- [ ] Four capabilities exist as methods and module functions; `acquire` returns a receipt or raises `RateLimitExceeded`; `try_acquire` returns a bool without raising.
- [ ] Refill uses only the injected clock, fractional accounting clamps residue within `1e-12`, and no code sleeps or performs network or disk I/O.
- [ ] Invalid capacity, refill rate, initial tokens, name, clock, and token requests raise coded diagnostics; clock regression raises CLOCK_REGRESSION; overflow raises RETRY_AFTER_OVERFLOW.
- [ ] `retry_after` never consumes or counts, and `bucket_state` reports configuration, tokens, utilization, flags, counters, and timestamps in a stable shape.
- [ ] All Python compiles under Python 3.12+ and every test passes when fences run in document order.

## Failure Modes

| Failure | Cause | Diagnostic / Error | Remedy |
|---------|-------|--------------------|--------|
| Non-positive or non-finite capacity | Zero, negative, boolean, string, NaN, or infinity | `INVALID_CAPACITY` | Pass a finite number greater than zero |
| Capacity above precision bound | Capacity exceeds `2**53` | `CAPACITY_OUT_OF_RANGE` | Keep capacity at or below `2**53` tokens |
| Zero or negative refill rate | Rate is zero, negative, boolean, NaN, or infinity | `INVALID_REFILL_RATE` | Pass a finite rate greater than zero |
| Invalid initial balance | Negative, above capacity, boolean, or non-finite | `INVALID_INITIAL_TOKENS` | Use a value in `[0, capacity]` or omit it |
| Empty or non-string name | Blank string or non-string label | `INVALID_NAME` | Provide a non-empty label |
| Unusable clock | Not callable, raises, or returns non-numeric or non-finite data | `INVALID_CLOCK`, `CLOCK_INVALID` | Inject a callable returning finite monotonic seconds |
| Clock regression | Reading below the previous refill timestamp | `CLOCK_REGRESSION` | Use a monotonic clock and surface the diagnostic |
| Invalid token request | Zero, negative, boolean, non-numeric, or non-finite tokens | `INVALID_TOKENS` | Request a finite amount greater than zero |
| Request larger than bucket | Tokens exceed configured capacity | `REQUEST_EXCEEDS_CAPACITY` | Increase capacity or split the request |
| Wrong module-level target | Capability function gets a non-limiter object | `INVALID_LIMITER` | Pass a `TokenBucketLimiter` instance |
| Bucket exhausted | `acquire` lacks enough tokens | `RATE_LIMIT_EXCEEDED` with `retry_after` | Wait `retry_after` seconds or use `try_acquire` |
| Wait out of float range | Tiny rate overflows deficit divided by rate | `RETRY_AFTER_OVERFLOW` | Raise refill rate or lower capacity and request size |

## Quick Reference

| Task | Function or Type |
|------|------------------|
| Construct a bucket | `TokenBucketLimiter(capacity, refill_rate, initial_tokens, clock, name)` |
| Consume tokens or raise | `limiter.acquire(tokens=1.0)` or `acquire(limiter, tokens)` |
| Atomic non-raising check | `limiter.try_acquire(tokens=1.0)` or `try_acquire(limiter, tokens)` |
| Compute wait without consuming | `limiter.retry_after(tokens=1.0)` or `retry_after(limiter, tokens)` |
| Inspect metrics and balance | `limiter.bucket_state()` or `bucket_state(limiter)` |
| Receipt, rejection, and error types | `AcquireResult`, `RateLimitExceeded`, `RateLimiterError` subclasses with `as_dict()` |
| Deterministic test clock | `FakeClock(start)` with `advance(seconds)` and `rewind(seconds)` |

## Related Modules

- [Circuit Breaker](component.mam) pairs with this limiter to reject overload before upstream calls fail.
- [Component Template Advanced](../../../templates/component/component-advanced.mam) shows versioned contracts and stable outcome codes.
- [API Gateway](../../advanced/modules/api-gateway.mam) applies token-bucket limiting at the request ingress layer.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Tests Section Specification](../../../../spec/sections/tests.md)
