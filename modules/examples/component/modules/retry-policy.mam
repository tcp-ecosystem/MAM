---
# MAM Metadata
id: example-retry-policy
name: Retry Policy Component
version: 2.0.0
type: component

author: MAM Team

description: >
  A deterministic retry policy component with exponential backoff, caps on
  delay and elapsed time, optional bounded jitter, retryable-error predicates,
  and injected clock, sleeper, and random source. Exposes execute, should_retry,
  backoff_delay, and retry_plan with structured diagnostics and typed errors.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - component
  - resilience
  - retry

dependencies: []

capabilities:
  - execute
  - should_retry
  - backoff_delay
  - retry_plan

permissions:
  filesystem:
    - read
---

# Retry Policy Component

## Purpose

A retry policy is the decision layer underneath resilient clients: it decides
whether a failed attempt may be repeated, how long to wait, and when to stop.
This component packages that logic as a deterministic, offline contract with no
network or filesystem side effects. Time, waiting, and randomness are injected
as callables, so tests advance a fake clock instead of sleeping and jitter is
reproducible. `RetryPolicy` validates configuration up front and exposes
`execute`, `should_retry`, `backoff_delay`, and `retry_plan` as methods and
module-level functions. Failures are retryable exceptions, non-retryable
exceptions, or failure results (`FAILURE` sentinel or `is_failure` predicate).
Exhaustion raises `RetryExhaustedError`; invalid configuration or inputs raise
`RetryPolicyValidationError` with a stable code and field name.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| operation | callable | Yes | - | Zero-argument callable executed by `execute` |
| max_attempts | int | No | 3 | Total attempts including the first; 1 to 100,000, booleans rejected |
| base_delay | number | No | 0.5 | Delay in seconds after the first failure; finite and >= 0 |
| multiplier | number | No | 2.0 | Exponential growth factor; finite and >= 1.0 |
| max_delay | number | No | 30.0 | Cap for each individual delay; finite and >= 0 |
| max_elapsed | number | No | 60.0 | Budget for elapsed time plus the next delay; finite and >= 0 |
| jitter | number | No | 0.0 | Downward jitter fraction in [0, 1]; factor `1 - jitter * (1 - u)` |
| clock, sleep, random_source | callable | No | time functions | Injected clock, sleeper, and `[0, 1]` random source |
| retryable | callable | No | `isinstance(exc, Exception)` | Predicate over `BaseException` returning bool |
| is_failure | callable | No | `None` | Optional predicate over return values returning bool |
| attempt | int | Yes | - | 1-based failed-attempt index for delay and decision |
| error | BaseException | No | `None` | Exception that caused a failed attempt |
| elapsed | number | No | 0.0 | Elapsed seconds already consumed; finite and >= 0 |
| failure | bool | No | `False` | Marks a failed-result decision in `should_retry` |

All numeric inputs reject booleans, non-finite values, and out-of-range values.

## Outputs

| Name | Type | Description |
|------|------|-------------|
| value | any | Return value of the first attempt that completes without failure |
| attempts | int | Number of attempts actually made, starting at 1 |
| attempt_history | tuple | Immutable `AttemptRecord` entries in attempt order |
| elapsed, slept | number | Clamped elapsed time and sum of delays passed to the sleeper |
| retry, reason | bool, string | Whether `should_retry` permits a retry and its stable reason |
| remaining_attempts | int | Attempt budget left after the evaluated attempt |
| next_delay | number or null | Delay before the next attempt; null when not retrying |
| delays | tuple | Planned retry delays from `retry_plan` within the budget |
| attempts_planned, total_delay | int, number | Scheduled attempts (`len(delays) + 1`) and their delay sum |
| budget_limited | bool | True when `max_elapsed` cut the plan short of `max_attempts` |

`AttemptRecord` stores `attempt`, `delay_before`, `started_at`, `duration`,
`outcome` (`success`, `error`, `failure_result`), `error_type`, `error_message`,
and `delay_after`. Results, decisions, plans, records, and `RetryExhaustedError`
expose `to_dict()`; the error also carries `reason`, `attempts`,
`attempt_history`, `elapsed`, `slept`, `last_error`, and `last_value`.

## Capabilities

### execute

Run a zero-argument callable and return an `ExecutionResult`. After an exception
or failure result, consult `should_retry`; when retrying is allowed, call the
injected sleeper for positive delays and try again. When refused, raise
`RetryExhaustedError` with full history and the last failure.

### should_retry

Return a `RetryDecision` for one failed attempt, checking attempt budget,
non-retryable exception predicate, then `elapsed + delay` against `max_elapsed`.
The decision records `retry`, `reason`, `remaining_attempts`, `next_delay`,
`attempt`, and `elapsed`.

### backoff_delay

Compute the 1-based delay `min(max_delay, base_delay * multiplier ** (attempt - 1))`.
When `jitter` and the capped delay are positive, draw `u` from the random source
and multiply by `1 - jitter * (1 - u)`, staying in `[capped * (1 - jitter), capped]`.

### retry_plan

Return an immutable `RetryPlan` for a run starting at elapsed zero with
zero-duration calls. Delays for failed attempts `1` through `max_attempts - 1`
are included while `elapsed + delay <= max_elapsed`; the first delay that would
exceed the budget stops the schedule and sets `budget_limited`.

## Rules

- The first attempt is always made; `max_attempts = 1` permits no retries.
- Delays grow exponentially from `base_delay` with `multiplier`, capped at
  `max_delay` before jitter; jitter never exceeds the cap.
- A zero delay is never passed to the sleeper, and zero-delay retries are
  allowed even when `max_elapsed` is zero.
- `max_elapsed` gates each retry with `elapsed + next_delay > max_elapsed`;
  equality is accepted.
- Non-retryable exceptions stop immediately with `non_retryable_error` and
  never reach the sleeper; `BaseException` subclasses are never caught.
- `FAILURE` results and values matched by `is_failure` count as failed attempts,
  retry on the same schedule, and surface `last_value` on exhaustion.
- Jitter draws exactly one sample per computed delay only when jitter and the
  capped delay are positive; otherwise the random source is untouched.
- Backwards clock drift never lowers elapsed time below its prior high-water
  mark, and elapsed is always non-negative.
- Validation failures use `RetryPolicyValidationError` with `code`, `field`,
  `message`, and `to_dict()`; the component imports only the standard library.

## Workflow

```mermaid
flowchart TD
    A[execute policy operation] --> B[read clock and start attempt]
    B --> C{operation outcome}
    C -->|returns value| D{failure sentinel or is_failure}
    D -->|no| E[append success and return ExecutionResult]
    D -->|yes| F[append failure_result, then should_retry]
    C -->|raises Exception| G[append error record, then should_retry]
    F --> H{attempt, predicate, and elapsed checks pass}
    G --> H
    H -->|attempt limit| X[raise RetryExhaustedError max_attempts_exhausted]
    H -->|non-retryable error| Y[raise RetryExhaustedError non_retryable_error]
    H -->|elapsed budget| Z[raise RetryExhaustedError max_elapsed_exceeded]
    H -->|retry_scheduled| M[record delay_after]
    M --> N{delay positive}
    N -->|yes| O[call injected sleep, then retry]
    N -->|no| P[skip sleep, then retry]
    O --> B
    P --> B
```

## Python

```python
import math
import random
import time
from dataclasses import dataclass, replace
from typing import Any, Callable, Optional

FAILURE = object()
SUCCESS, ERROR, FAILURE_RESULT = "success", "error", "failure_result"
REASON_RETRY = "retry_scheduled"
REASON_ATTEMPTS = "max_attempts_exhausted"
REASON_NON_RETRYABLE = "non_retryable_error"
REASON_ELAPSED = "max_elapsed_exceeded"


class RetryPolicyValidationError(ValueError):
    """Structured validation failure with a stable code and field name."""

    def __init__(self, code: str, field: str, message: str) -> None:
        self.code, self.field, self.message = code, field, message
        super().__init__(f"{field}: {message} ({code})")

    def to_dict(self) -> dict[str, str]:
        return {"code": self.code, "field": self.field, "message": self.message}


@dataclass(frozen=True)
class AttemptRecord:
    """One attempt in an execution history."""
    attempt: int
    delay_before: float
    started_at: float
    duration: float
    outcome: str
    error_type: Optional[str] = None
    error_message: Optional[str] = None
    delay_after: Optional[float] = None

    def to_dict(self) -> dict[str, Any]:
        return {"attempt": self.attempt, "delay_before": self.delay_before,
                "started_at": self.started_at, "duration": self.duration, "outcome": self.outcome,
                "error_type": self.error_type, "error_message": self.error_message,
                "delay_after": self.delay_after}


@dataclass(frozen=True)
class RetryDecision:
    """Decision for one failed attempt: retry flag, reason, delay, and budget."""
    retry: bool
    reason: str
    attempt: int
    remaining_attempts: int
    next_delay: Optional[float]
    elapsed: float

    def to_dict(self) -> dict[str, Any]:
        return {"retry": self.retry, "reason": self.reason, "attempt": self.attempt,
                "remaining_attempts": self.remaining_attempts,
                "next_delay": self.next_delay, "elapsed": self.elapsed}


@dataclass(frozen=True)
class RetryPlan:
    """Delay schedule for a full run within the attempt and elapsed budgets."""
    max_attempts: int
    delays: tuple[float, ...]
    attempts_planned: int
    total_delay: float
    budget_limited: bool

    def to_dict(self) -> dict[str, Any]:
        return {"max_attempts": self.max_attempts, "delays": list(self.delays),
                "attempts_planned": self.attempts_planned, "total_delay": self.total_delay,
                "budget_limited": self.budget_limited}


@dataclass(frozen=True)
class ExecutionResult:
    """Outcome of a successful ``execute`` call."""
    value: Any
    attempts: int
    attempt_history: tuple[AttemptRecord, ...]
    elapsed: float
    slept: float

    @property
    def retries(self) -> int:
        return self.attempts - 1

    def to_dict(self) -> dict[str, Any]:
        return {"value": self.value, "attempts": self.attempts, "elapsed": self.elapsed,
                "slept": self.slept, "attempt_history": [r.to_dict() for r in self.attempt_history]}


class RetryExhaustedError(RuntimeError):
    """Typed error raised when the policy refuses another attempt."""

    def __init__(self, *, reason: str, attempts: int, attempt_history: tuple[AttemptRecord, ...],
                 elapsed: float, slept: float, last_error: Optional[BaseException] = None,
                 last_value: Any = None) -> None:
        self.reason, self.attempts = reason, attempts
        self.attempt_history, self.elapsed, self.slept = attempt_history, elapsed, slept
        self.last_error, self.last_value = last_error, last_value
        detail = (f"{type(last_error).__name__}: {last_error}" if last_error is not None
                  else "operation produced a failure result")
        super().__init__(f"retry exhausted after {attempts} attempt(s): {reason}; {detail}")

    @property
    def history(self) -> tuple[AttemptRecord, ...]:
        return self.attempt_history

    def to_dict(self) -> dict[str, Any]:
        return {"error": type(self).__name__, "reason": self.reason, "attempts": self.attempts,
                "elapsed": self.elapsed, "slept": self.slept,
                "attempt_history": [r.to_dict() for r in self.attempt_history],
                "last_error_type": (type(self.last_error).__name__
                                    if self.last_error is not None else None),
                "last_error_message": (str(self.last_error)
                                       if self.last_error is not None else None),
                "last_value": self.last_value}


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _validate_int(field: str, value: Any, minimum: int, maximum: Optional[int] = None) -> int:
    if not isinstance(value, int) or isinstance(value, bool):
        raise RetryPolicyValidationError("INVALID_TYPE", field, f"{field} must be an integer")
    if value < minimum or (maximum is not None and value > maximum):
        bounds = f"[{minimum}, {maximum}]" if maximum is not None else f">= {minimum}"
        raise RetryPolicyValidationError("OUT_OF_RANGE", field, f"{field} must be in {bounds}, got {value}")
    return value


def _validate_real(field: str, value: Any, *, minimum: float = 0.0, maximum: Optional[float] = None) -> float:
    if not _is_number(value):
        raise RetryPolicyValidationError("INVALID_TYPE", field, f"{field} must be a number")
    result = float(value)
    if not math.isfinite(result):
        raise RetryPolicyValidationError("NON_FINITE", field, f"{field} must be finite, got {value!r}")
    if result < minimum or (maximum is not None and result > maximum):
        bounds = f"[{minimum}, {maximum}]" if maximum is not None else f">= {minimum}"
        raise RetryPolicyValidationError("OUT_OF_RANGE", field, f"{field} must be in {bounds}, got {result!r}")
    return result


def _validate_callable(name: str, value: Any, default: Callable[..., Any]) -> Callable[..., Any]:
    if value is None:
        return default
    if not callable(value):
        raise RetryPolicyValidationError("NOT_CALLABLE", name, f"{name} must be callable")
    return value


def _monotonic_clock() -> float:
    return time.monotonic()


def _default_sleep(seconds: float) -> None:
    time.sleep(seconds)


def _default_random() -> float:
    return random.random()


def _default_retryable(error: BaseException) -> bool:
    return isinstance(error, Exception)


def _require_policy(policy: Any) -> "RetryPolicy":
    if not isinstance(policy, RetryPolicy):
        raise RetryPolicyValidationError("INVALID_POLICY", "policy", "policy must be a RetryPolicy")
    return policy


def _read_clock(clock: Callable[[], float]) -> float:
    raw = clock()
    if not _is_number(raw) or not math.isfinite(float(raw)):
        raise RetryPolicyValidationError("INVALID_CLOCK_VALUE", "clock", f"clock returned {raw!r}")
    return float(raw)


def _measure_elapsed(clock: Callable[[], float], started: float, floor: float) -> float:
    return max(floor, _read_clock(clock) - started, 0.0)


class RetryPolicy:
    """Validated retry configuration with injected time and randomness."""
    MAX_ATTEMPTS_LIMIT = 100_000

    def __init__(self, max_attempts: int = 3, base_delay: float = 0.5, multiplier: float = 2.0,
                 max_delay: float = 30.0, max_elapsed: float = 60.0, jitter: float = 0.0,
                 clock: Optional[Callable[[], float]] = None,
                 sleep: Optional[Callable[[float], None]] = None,
                 random_source: Optional[Callable[[], float]] = None,
                 retryable: Optional[Callable[[BaseException], bool]] = None,
                 is_failure: Optional[Callable[[Any], bool]] = None) -> None:
        self.max_attempts = _validate_int("max_attempts", max_attempts, 1, self.MAX_ATTEMPTS_LIMIT)
        self.base_delay = _validate_real("base_delay", base_delay)
        self.multiplier = _validate_real("multiplier", multiplier, minimum=1.0)
        self.max_delay = _validate_real("max_delay", max_delay)
        self.max_elapsed = _validate_real("max_elapsed", max_elapsed)
        self.jitter = _validate_real("jitter", jitter, maximum=1.0)
        self.clock = _validate_callable("clock", clock, _monotonic_clock)
        self.sleep = _validate_callable("sleep", sleep, _default_sleep)
        self.random_source = _validate_callable("random_source", random_source, _default_random)
        self.retryable = _validate_callable("retryable", retryable, _default_retryable)
        if is_failure is not None and not callable(is_failure):
            raise RetryPolicyValidationError("NOT_CALLABLE", "is_failure", "is_failure must be callable")
        self.is_failure = is_failure

    def backoff_delay(self, attempt: int, *, random_source: Optional[Callable[[], float]] = None) -> float:
        return backoff_delay(self, attempt, random_source=random_source)

    def should_retry(self, *, attempt: int, error: Optional[BaseException] = None,
                     elapsed: float = 0.0, failure: bool = False) -> RetryDecision:
        return should_retry(self, attempt=attempt, error=error, elapsed=elapsed, failure=failure)

    def retry_plan(self) -> RetryPlan:
        return retry_plan(self)

    def execute(self, operation: Callable[[], Any]) -> ExecutionResult:
        return execute(self, operation)


def backoff_delay(policy: RetryPolicy, attempt: int, *,
                  random_source: Optional[Callable[[], float]] = None) -> float:
    """Return the capped, optionally jittered delay after a failed attempt."""
    policy = _require_policy(policy)
    attempt = _validate_int("attempt", attempt, 1)
    if random_source is not None and not callable(random_source):
        raise RetryPolicyValidationError("NOT_CALLABLE", "random_source", "random_source must be callable")
    if policy.base_delay == 0.0 or policy.max_delay == 0.0:
        return 0.0
    try:
        raw = policy.base_delay * (policy.multiplier ** (attempt - 1))
    except OverflowError:
        raw = math.inf
    capped = policy.max_delay if not math.isfinite(raw) or raw > policy.max_delay else raw
    if capped <= 0.0:
        return 0.0
    if policy.jitter == 0.0:
        return capped
    sample = (random_source or policy.random_source)()
    if not _is_number(sample) or not math.isfinite(float(sample)) or not 0.0 <= float(sample) <= 1.0:
        raise RetryPolicyValidationError(
            "INVALID_RANDOM_VALUE", "random_source",
            f"random_source must return a finite number in [0, 1], got {sample!r}")
    delay = capped * (1.0 - policy.jitter * (1.0 - float(sample)))
    return 0.0 if delay <= 0.0 else delay


def should_retry(policy: RetryPolicy, *, attempt: int, error: Optional[BaseException] = None,
                 elapsed: float = 0.0, failure: bool = False) -> RetryDecision:
    """Evaluate one failed attempt against attempt, error, and time budgets."""
    policy = _require_policy(policy)
    attempt = _validate_int("attempt", attempt, 1)
    elapsed = _validate_real("elapsed", elapsed)
    if not isinstance(failure, bool):
        raise RetryPolicyValidationError("INVALID_TYPE", "failure", "failure must be a boolean")
    if error is not None and not isinstance(error, BaseException):
        raise RetryPolicyValidationError("INVALID_TYPE", "error", "error must be a BaseException")
    if failure and error is not None:
        raise RetryPolicyValidationError("INVALID_ARGUMENT", "failure", "failure and error conflict")
    remaining = max(0, policy.max_attempts - attempt)
    if attempt >= policy.max_attempts:
        return RetryDecision(False, REASON_ATTEMPTS, attempt, 0, None, elapsed)
    if error is not None:
        verdict = policy.retryable(error)
        if not isinstance(verdict, bool):
            raise RetryPolicyValidationError("INVALID_PREDICATE_RESULT", "retryable",
                                             "retryable predicate must return bool")
        if not verdict:
            return RetryDecision(False, REASON_NON_RETRYABLE, attempt, remaining, None, elapsed)
    delay = policy.backoff_delay(attempt)
    if elapsed + delay > policy.max_elapsed:
        return RetryDecision(False, REASON_ELAPSED, attempt, remaining, None, elapsed)
    return RetryDecision(True, REASON_RETRY, attempt, remaining, delay, elapsed)


def retry_plan(policy: RetryPolicy) -> RetryPlan:
    """Build the delay schedule for a full run within the elapsed budget."""
    policy = _require_policy(policy)
    delays: list[float] = []
    elapsed, budget_limited = 0.0, False
    for failed_attempt in range(1, policy.max_attempts):
        delay = policy.backoff_delay(failed_attempt)
        if elapsed + delay > policy.max_elapsed:
            budget_limited = True
            break
        delays.append(delay)
        elapsed += delay
    return RetryPlan(policy.max_attempts, tuple(delays), len(delays) + 1, elapsed, budget_limited)


def execute(policy: RetryPolicy, operation: Callable[[], Any]) -> ExecutionResult:
    """Execute a zero-argument callable until it succeeds or the policy stops."""
    policy = _require_policy(policy)
    if not callable(operation):
        raise RetryPolicyValidationError("INVALID_OPERATION", "operation",
                                         "operation must be a zero-argument callable")
    started, elapsed, slept = _read_clock(policy.clock), 0.0, 0.0
    history: list[AttemptRecord] = []
    attempt, delay_before = 1, 0.0
    while True:
        elapsed = _measure_elapsed(policy.clock, started, elapsed)
        attempt_started_at, error = elapsed, None
        try:
            value = operation()
        except Exception as exc:
            error = exc
        elapsed = _measure_elapsed(policy.clock, started, elapsed)
        duration = max(0.0, elapsed - attempt_started_at)
        if error is not None:
            outcome, error_type, detail = ERROR, type(error).__name__, str(error)
            failure_value = None
        else:
            outcome, error_type, detail, failure_value = SUCCESS, None, None, value
            if value is FAILURE:
                outcome, detail, failure_value = FAILURE_RESULT, "operation returned FAILURE sentinel", None
            elif policy.is_failure is not None:
                matched = policy.is_failure(value)
                if not isinstance(matched, bool):
                    raise RetryPolicyValidationError("INVALID_PREDICATE_RESULT", "is_failure",
                                                     "is_failure predicate must return bool")
                if matched:
                    outcome, detail = FAILURE_RESULT, "operation result matched failure predicate"
        history.append(AttemptRecord(attempt, delay_before, attempt_started_at, duration,
                                     outcome, error_type, detail))
        if outcome == SUCCESS:
            return ExecutionResult(value, attempt, tuple(history), elapsed, slept)
        decision = policy.should_retry(attempt=attempt, error=error, elapsed=elapsed,
                                       failure=error is None)
        if not decision.retry:
            raise RetryExhaustedError(reason=decision.reason, attempts=attempt,
                                      attempt_history=tuple(history), elapsed=elapsed, slept=slept,
                                      last_error=error, last_value=failure_value) from error
        delay = decision.next_delay
        assert delay is not None
        history[-1] = replace(history[-1], delay_after=delay)
        if delay > 0.0:
            policy.sleep(delay)
        slept, delay_before, attempt = slept + delay, delay, attempt + 1
```

## Tests

### Input

```yaml
operation: raises ConnectionError twice, then returns "ready"
max_attempts: 4
base_delay: 0.5
multiplier: 2.0
max_delay: 5.0
max_elapsed: 10.0
```

### Expected

```yaml
attempts: 3
slept: 1.5
elapsed: 1.5
```

```python
class FakeClock:
    def __init__(self, now=0.0): self.now = now
    def __call__(self): return self.now
    def advance(self, seconds): self.now += seconds


class FakeSleeper:
    def __init__(self, clock): self.clock, self.calls = clock, []

    def __call__(self, seconds):
        self.calls.append(seconds)
        self.clock.advance(seconds)


class SequenceRandom:
    def __init__(self, values): self.values, self.index = list(values), 0

    def __call__(self):
        value = self.values[self.index]
        self.index += 1
        return value


def make_policy(**overrides):
    clock = overrides.pop("clock", FakeClock())
    sleeper = FakeSleeper(clock)
    return RetryPolicy(clock=clock, sleep=sleeper, **overrides), clock, sleeper


def raising(error):
    def operation(): raise error
    return operation


def expect_exhausted(operation, policy):
    try:
        policy.execute(operation)
    except RetryExhaustedError as exc:
        return exc
    raise AssertionError("expected RetryExhaustedError")


def expect_validation(fn, code):
    try:
        fn()
    except RetryPolicyValidationError as exc:
        assert exc.code == code and isinstance(exc.to_dict(), dict)
        return exc
    raise AssertionError(f"expected validation error {code}")


def test_backoff_delay_caps_and_jitter():
    policy = RetryPolicy(base_delay=0.5, multiplier=2.0, max_delay=3.0)
    assert [policy.backoff_delay(i) for i in range(1, 6)] == [0.5, 1.0, 2.0, 3.0, 3.0]
    assert backoff_delay(policy, 2) == 1.0
    assert RetryPolicy(base_delay=1.5, multiplier=1.0).backoff_delay(9) == 1.5
    assert RetryPolicy(base_delay=5.0, max_delay=0.0).backoff_delay(2) == 0.0
    assert RetryPolicy(base_delay=0.0).backoff_delay(4) == 0.0
    assert RetryPolicy(base_delay=1.0, multiplier=10.0, max_delay=7.0).backoff_delay(10_000) == 7.0
    jittered = RetryPolicy(base_delay=1.0, max_delay=5.0, jitter=0.5)
    source = SequenceRandom([0.25, 0.75, 0.1])
    assert [jittered.backoff_delay(i, random_source=source) for i in (1, 2, 3)] == [0.625, 1.75, 2.2]
    assert jittered.backoff_delay(4, random_source=SequenceRandom([0.0])) == 2.5
    assert jittered.backoff_delay(4, random_source=SequenceRandom([1.0])) == 5.0


def test_configuration_and_input_validation():
    cases = [
        ({"max_attempts": 0}, "OUT_OF_RANGE"), ({"max_attempts": 100_001}, "OUT_OF_RANGE"),
        ({"max_attempts": True}, "INVALID_TYPE"), ({"base_delay": -0.1}, "OUT_OF_RANGE"),
        ({"base_delay": float("inf")}, "NON_FINITE"), ({"base_delay": float("nan")}, "NON_FINITE"),
        ({"multiplier": 0.99}, "OUT_OF_RANGE"), ({"jitter": 1.01}, "OUT_OF_RANGE"),
        ({"clock": 1}, "NOT_CALLABLE"), ({"sleep": 1}, "NOT_CALLABLE"),
        ({"retryable": 1}, "NOT_CALLABLE"), ({"is_failure": 0}, "NOT_CALLABLE"),
    ]
    for overrides, code in cases:
        exc = expect_validation(lambda values=overrides: RetryPolicy(**values), code)
        assert exc.field in overrides
    policy, _, _ = make_policy(jitter=0.2)
    for bad, code in [(0, "OUT_OF_RANGE"), (True, "INVALID_TYPE"), (1.5, "INVALID_TYPE")]:
        expect_validation(lambda value=bad: policy.backoff_delay(value), code)
    for sample in (1.1, -0.1, float("nan"), "0.5"):
        expect_validation(lambda value=sample: policy.backoff_delay(
            1, random_source=SequenceRandom([value])), "INVALID_RANDOM_VALUE")
    expect_validation(lambda: policy.backoff_delay(1, random_source=7), "NOT_CALLABLE")
    good, _, _ = make_policy()
    expect_validation(lambda: good.should_retry(attempt=0), "OUT_OF_RANGE")
    expect_validation(lambda: good.should_retry(attempt=1, elapsed=-1), "OUT_OF_RANGE")
    expect_validation(lambda: good.should_retry(attempt=1, error="boom"), "INVALID_TYPE")
    expect_validation(lambda: good.should_retry(attempt=1, failure="yes"), "INVALID_TYPE")
    expect_validation(lambda: good.should_retry(
        attempt=1, error=ValueError("x"), failure=True), "INVALID_ARGUMENT")
    strict, _, _ = make_policy(retryable=lambda exc: 1)
    expect_validation(lambda: strict.should_retry(attempt=1, error=ValueError("x")),
                      "INVALID_PREDICATE_RESULT")
    broken, _, _ = make_policy(is_failure=lambda value: "yes")
    expect_validation(lambda: broken.execute(lambda: 1), "INVALID_PREDICATE_RESULT")
    for clock in (lambda: "soon", lambda: float("nan")):
        bad_clock, _, _ = make_policy(clock=clock)
        expect_validation(lambda c=bad_clock: c.execute(lambda: 1), "INVALID_CLOCK_VALUE")
    expect_validation(lambda: good.execute("nope"), "INVALID_OPERATION")
    expect_validation(lambda: execute("nope", lambda: 1), "INVALID_POLICY")


def test_should_retry_decision_matrix():
    policy = RetryPolicy(max_attempts=3, base_delay=1.0, multiplier=2.0,
                         max_delay=10.0, max_elapsed=5.0)
    first = policy.should_retry(attempt=1, error=RuntimeError("transient"))
    assert first.to_dict() == {"retry": True, "reason": "retry_scheduled", "attempt": 1,
                               "remaining_attempts": 2, "next_delay": 1.0, "elapsed": 0.0}
    second = should_retry(policy, attempt=2, error=RuntimeError("again"))
    assert (second.retry, second.next_delay, second.remaining_attempts) == (True, 2.0, 1)
    last = policy.should_retry(attempt=3, error=RuntimeError("last"))
    assert (last.retry, last.reason, last.remaining_attempts, last.next_delay) == (
        False, "max_attempts_exhausted", 0, None)
    assert policy.should_retry(attempt=9, error=RuntimeError("late")).remaining_attempts == 0
    strict = RetryPolicy(max_attempts=4, retryable=lambda exc: not isinstance(exc, ValueError))
    blocked = strict.should_retry(attempt=1, error=ValueError("bad input"))
    assert (blocked.retry, blocked.reason, blocked.remaining_attempts) == (
        False, "non_retryable_error", 3)
    assert strict.should_retry(attempt=1, error=OSError("reset")).next_delay == 0.5
    edge = policy.should_retry(attempt=2, error=RuntimeError("x"), elapsed=3.0)
    assert edge.retry is True and edge.next_delay == 2.0
    over = policy.should_retry(attempt=2, error=RuntimeError("x"), elapsed=3.01)
    assert (over.retry, over.reason, over.remaining_attempts, over.next_delay) == (
        False, "max_elapsed_exceeded", 1, None)
    assert policy.should_retry(attempt=1, failure=True).retry is True


def test_retry_plan_schedule_and_budget():
    policy = RetryPolicy(max_attempts=4, base_delay=1.0, multiplier=2.0,
                         max_delay=10.0, max_elapsed=100.0)
    plan = policy.retry_plan()
    assert (plan.delays, plan.attempts_planned, plan.total_delay) == ((1.0, 2.0, 4.0), 4, 7.0)
    assert plan.budget_limited is False and retry_plan(policy).to_dict()["delays"] == [1.0, 2.0, 4.0]
    trimmed = RetryPolicy(max_attempts=4, base_delay=1.0, multiplier=2.0,
                          max_delay=10.0, max_elapsed=3.0).retry_plan()
    assert (trimmed.delays, trimmed.attempts_planned, trimmed.total_delay) == ((1.0, 2.0), 3, 3.0)
    assert trimmed.budget_limited is True
    cut = RetryPolicy(max_attempts=4, base_delay=1.0, max_delay=10.0, max_elapsed=2.5).retry_plan()
    assert (cut.delays, cut.attempts_planned, cut.budget_limited) == ((1.0,), 2, True)
    single = RetryPolicy(max_attempts=1).retry_plan()
    assert (single.delays, single.attempts_planned, single.budget_limited) == ((), 1, False)
    jittered = RetryPolicy(max_attempts=3, base_delay=1.0, max_delay=10.0, jitter=0.5,
                           random_source=SequenceRandom([0.0, 0.5])).retry_plan()
    assert jittered.delays == (0.5, 1.5)


def test_execute_success_and_transient_retry_schedule():
    policy, _, sleeper = make_policy(max_attempts=4, base_delay=0.5, multiplier=2.0,
                                     max_delay=5.0, max_elapsed=10.0)
    calls = []

    def operation():
        calls.append(len(calls) + 1)
        if len(calls) <= 2:
            raise ConnectionError(f"upstream 503 attempt {len(calls)}")
        return {"status": 200}

    result = policy.execute(operation)
    assert result.value == {"status": 200} and result.attempts == 3 and result.retries == 2
    assert calls == [1, 2, 3] and sleeper.calls == [0.5, 1.0]
    assert result.slept == 1.5 and result.elapsed == 1.5
    assert [r.outcome for r in result.attempt_history] == ["error", "error", "success"]
    assert [r.delay_after for r in result.attempt_history] == [0.5, 1.0, None]
    assert [r.delay_before for r in result.attempt_history] == [0.0, 0.5, 1.0]
    assert [r.started_at for r in result.attempt_history] == [0.0, 0.5, 1.5]
    assert result.attempt_history[0].error_type == "ConnectionError"
    assert result.attempt_history[0].error_message == "upstream 503 attempt 1"
    assert set(result.to_dict()) == {"value", "attempts", "attempt_history", "elapsed", "slept"}
    pure, _, pure_sleeper = make_policy()
    single = pure.execute(lambda: "ok")
    assert (single.value, single.attempts, single.slept, pure_sleeper.calls) == ("ok", 1, 0.0, [])


def test_execute_exhaustion_and_non_retryable_stop():
    policy, _, sleeper = make_policy(max_attempts=2, base_delay=1.0, max_delay=10.0,
                                     max_elapsed=100.0)
    error = expect_exhausted(raising(ValueError("bad")), policy)
    assert (error.reason, error.attempts, error.slept, error.elapsed) == (
        "max_attempts_exhausted", 2, 1.0, 1.0)
    assert sleeper.calls == [1.0] and isinstance(error.last_error, ValueError)
    assert error.last_error is error.__cause__ and len(error.history) == 2
    assert error.attempt_history[-1].delay_after is None and error.last_value is None
    payload = error.to_dict()
    assert (payload["error"], payload["reason"], payload["last_error_type"]) == (
        "RetryExhaustedError", "max_attempts_exhausted", "ValueError")
    strict, _, strict_sleeper = make_policy(
        max_attempts=5, retryable=lambda exc: not isinstance(exc, ValueError))
    blocked = expect_exhausted(raising(ValueError("schema mismatch")), strict)
    assert (blocked.reason, blocked.attempts, blocked.elapsed) == ("non_retryable_error", 1, 0.0)
    assert strict_sleeper.calls == [] and isinstance(blocked.last_error, ValueError)
    one, _, one_sleeper = make_policy(max_attempts=1, base_delay=0.5)
    single = expect_exhausted(raising(OSError("down")), one)
    assert single.reason == "max_attempts_exhausted" and single.attempts == 1
    assert one_sleeper.calls == [] and one.execute(lambda: 42).value == 42


def test_execute_max_elapsed_budget_edges():
    policy, _, sleeper = make_policy(max_attempts=5, base_delay=1.0, multiplier=2.0,
                                     max_delay=10.0, max_elapsed=3.0)
    error = expect_exhausted(raising(RuntimeError("down")), policy)
    assert (error.reason, error.attempts, error.slept, error.elapsed) == (
        "max_elapsed_exceeded", 3, 3.0, 3.0)
    assert sleeper.calls == [1.0, 2.0]
    zero_budget, _, zero_sleeper = make_policy(max_attempts=4, base_delay=1.0, max_elapsed=0.0)
    blocked = expect_exhausted(raising(RuntimeError("x")), zero_budget)
    assert (blocked.reason, blocked.attempts, zero_sleeper.calls) == ("max_elapsed_exceeded", 1, [])
    zero_delay, _, no_sleep = make_policy(max_attempts=3, base_delay=0.0, max_delay=0.0,
                                          max_elapsed=0.0)
    exhausted = expect_exhausted(raising(RuntimeError("x")), zero_delay)
    assert (exhausted.reason, exhausted.attempts, exhausted.slept, exhausted.elapsed) == (
        "max_attempts_exhausted", 3, 0.0, 0.0)
    assert no_sleep.calls == []


def test_execute_failure_sentinel_and_predicate():
    policy, _, sleeper = make_policy(max_attempts=3, base_delay=0.25, multiplier=2.0,
                                     max_delay=5.0, max_elapsed=10.0)
    outputs = [FAILURE, FAILURE, "done"]
    result = policy.execute(lambda: outputs.pop(0))
    assert (result.value, result.attempts, result.slept, result.elapsed) == ("done", 3, 0.75, 0.75)
    assert sleeper.calls == [0.25, 0.5]
    assert [r.outcome for r in result.attempt_history] == ["failure_result", "failure_result", "success"]
    assert result.attempt_history[0].error_message == "operation returned FAILURE sentinel"
    sentinel, _, sentinel_sleeper = make_policy(max_attempts=2, base_delay=0.5)
    sentinel_error = expect_exhausted(lambda: FAILURE, sentinel)
    assert sentinel_error.reason == "max_attempts_exhausted" and sentinel_error.last_value is None
    assert sentinel_error.last_error is None and sentinel_sleeper.calls == [0.5]
    predicate = lambda value: isinstance(value, dict) and value.get("ok") is False
    healthy_policy, _, _ = make_policy(max_attempts=3, base_delay=0.25, is_failure=predicate)
    responses = [{"ok": False, "id": 1}, {"ok": True, "id": 2}]
    healthy = healthy_policy.execute(lambda: responses.pop(0))
    assert healthy.value == {"ok": True, "id": 2} and healthy.attempts == 2
    assert healthy.attempt_history[0].outcome == "failure_result"
    failed_policy, _, _ = make_policy(max_attempts=2, base_delay=0.5, is_failure=predicate)
    failed = expect_exhausted(lambda: {"ok": False, "id": 9}, failed_policy)
    assert failed.last_value == {"ok": False, "id": 9} and failed.last_error is None


def test_execute_clock_drift_and_forwards_jump():
    clock = FakeClock()
    policy = RetryPolicy(max_attempts=3, base_delay=1.0, max_delay=5.0, max_elapsed=100.0,
                         clock=clock, sleep=FakeSleeper(clock))
    calls = {"n": 0}

    def drifting():
        calls["n"] += 1
        if calls["n"] == 1:
            clock.advance(2.0)
            raise RuntimeError("first failure")
        clock.now = 1.5
        return "stable"

    result = policy.execute(drifting)
    assert (result.attempts, result.value, result.elapsed, result.slept) == (2, "stable", 3.0, 1.0)
    assert result.attempt_history[0].duration == 2.0
    assert result.attempt_history[1].started_at == 3.0
    assert result.attempt_history[1].duration == 0.0
    forward_clock = FakeClock()
    forward = RetryPolicy(max_attempts=3, base_delay=1.0, max_elapsed=2.5,
                          clock=forward_clock, sleep=FakeSleeper(forward_clock))

    def slow_failure():
        forward_clock.advance(2.0)
        raise RuntimeError("slow failure")

    error = expect_exhausted(slow_failure, forward)
    assert (error.reason, error.attempts, error.elapsed, error.slept) == (
        "max_elapsed_exceeded", 1, 2.0, 0.0)
```

## Examples

### Deterministic schedule without sleeping

```python
plan = RetryPolicy(max_attempts=5, base_delay=0.25, multiplier=2.0,
                   max_delay=1.0, max_elapsed=10.0).retry_plan()
print("delays:", plan.delays, "attempts planned:", plan.attempts_planned)
print("total delay:", plan.total_delay, "budget limited:", plan.budget_limited)
```

### Retrying transient failures with injected time

```python
class DemoClock:
    def __init__(self): self.now = 0.0
    def __call__(self): return self.now
    def advance(self, seconds): self.now += seconds


class DemoSleeper:
    def __init__(self, clock): self.clock, self.calls = clock, []

    def __call__(self, seconds):
        self.calls.append(seconds)
        self.clock.advance(seconds)


clock = DemoClock()
sleeper = DemoSleeper(clock)
policy = RetryPolicy(max_attempts=4, base_delay=0.5, multiplier=2.0, max_delay=5.0,
                     max_elapsed=10.0, clock=clock, sleep=sleeper)
attempts = {"n": 0}


def fetch():
    attempts["n"] += 1
    if attempts["n"] < 3:
        raise ConnectionError("upstream 503")
    return {"status": 200, "body": "ready"}


result = policy.execute(fetch)
print("value:", result.value, "attempts:", result.attempts)
print("sleeps:", sleeper.calls, "slept:", result.slept, "elapsed:", result.elapsed)
print("outcomes:", [record.outcome for record in result.attempt_history])
```

### Non-retryable error, exhaustion, and jitter

```python
strict = RetryPolicy(max_attempts=3, base_delay=1.0, clock=DemoClock(),
                     sleep=lambda seconds: None,
                     retryable=lambda exc: not isinstance(exc, ValueError))


def invalid_payload():
    raise ValueError("invalid payload")


try:
    strict.execute(invalid_payload)
except RetryExhaustedError as error:
    print("strict:", error.reason, "attempts:", error.attempts, "slept:", error.slept)

samples = iter([0.0, 0.5, 1.0])
jittered = RetryPolicy(max_attempts=4, base_delay=1.0, max_delay=4.0, max_elapsed=20.0,
                       jitter=0.5, clock=DemoClock(), sleep=lambda seconds: None,
                       random_source=lambda: next(samples))
outputs = [FAILURE, FAILURE, "recovered"]
result = jittered.execute(lambda: outputs.pop(0))
print("jittered delays:", [record.delay_after for record in result.attempt_history])
print("value:", result.value, "attempts:", result.attempts, "slept:", result.slept)
```

## Conformance

- Frontmatter matches the composition registry: `example-retry-policy`,
  `Retry Policy Component`, `2.0.0`, type `component`, MIT, Python `>=3.12`,
  no dependencies, all four capabilities, and filesystem read permission.
- The Python fence is standard-library-only, offline, typed, documented, and
  free of network or filesystem side effects.
- Each capability exists as a `RetryPolicy` method and matching module-level
  function over the same validated implementation.
- Clock, sleeper, random source, retryable predicate, and failure predicate are
  injected; tests never sleep and remain deterministic.
- Python fences execute in document order; all `test_*` assertions pass and the
  examples run without touching real time.

## Failure Modes

| Condition | Signal | Behavior |
|-----------|--------|----------|
| Invalid policy field | `RetryPolicyValidationError` `INVALID_TYPE`, `OUT_OF_RANGE`, `NON_FINITE` | Raised at construction before any attempt |
| Non-callable injection or predicate | `NOT_CALLABLE` | Raised at construction or override |
| Non-callable operation | `INVALID_OPERATION` | Raised before reading the clock |
| Wrong policy object | `INVALID_POLICY` | Raised by every module-level capability |
| Clock returns non-number or non-finite | `INVALID_CLOCK_VALUE` | Raised on the offending clock read |
| Random sample outside `[0, 1]` | `INVALID_RANDOM_VALUE` | Raised while computing jitter |
| Predicate returns non-bool | `INVALID_PREDICATE_RESULT` | Raised instead of coercing truthiness |
| Attempt budget used up | `RetryExhaustedError` `max_attempts_exhausted` | Raised after the final attempt without extra sleep |
| Exception rejected by predicate | `RetryExhaustedError` `non_retryable_error` | Raised immediately with original exception as cause |
| Next delay exceeds elapsed budget | `RetryExhaustedError` `max_elapsed_exceeded` | Raised without sleeping; prior sleeps remain counted |
| `FAILURE` or predicate match | `RetryExhaustedError` with `last_value` when exhausted | Retried like a transient failure until budget ends |
| Backwards clock drift | Clamped elapsed | Never negative or below the prior high-water mark |
| `BaseException` such as `KeyboardInterrupt` | Propagates unchanged | Not caught, recorded, or retried |

## Quick Reference

```text
RetryPolicy(max_attempts=3, base_delay=0.5, multiplier=2.0, max_delay=30.0,
            max_elapsed=60.0, jitter=0.0, clock=..., sleep=..., random_source=...,
            retryable=..., is_failure=None)

delay(attempt) = min(max_delay, base_delay * multiplier ** (attempt - 1))
jittered       = delay(attempt) * (1 - jitter * (1 - u)),  u in [0, 1]
retry when     = attempt < max_attempts and retryable(error)
                 and elapsed + jittered <= max_elapsed

policy.execute(operation) -> ExecutionResult | raises RetryExhaustedError
policy.should_retry(attempt=..., error=..., elapsed=..., failure=...) -> RetryDecision
policy.backoff_delay(attempt, random_source=...) -> float
policy.retry_plan() -> RetryPlan
```

- Reasons: `retry_scheduled`, `max_attempts_exhausted`, `non_retryable_error`,
  `max_elapsed_exceeded`; outcomes: `success`, `error`, `failure_result`.
- Validation codes: `INVALID_TYPE`, `OUT_OF_RANGE`, `NON_FINITE`,
  `NOT_CALLABLE`, `INVALID_POLICY`, `INVALID_OPERATION`, `INVALID_ARGUMENT`,
  `INVALID_CLOCK_VALUE`, `INVALID_RANDOM_VALUE`, `INVALID_PREDICATE_RESULT`.

## Related Modules

- [Circuit Breaker](./component.mam) — sibling resilience component that stops
  forwarding calls to a failing dependency while this component schedules
  bounded retries; wrap each attempt in a breaker call to compose them.
- [Component System](../system.mam) — composition root for example components.
- [Component Example README](../README.md) — folder layout and commands.
- [Component Template](../../../templates/component/) — template for `component`.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [MAM Documentation](../../../../MAM.md)
- [Examples Index](../../README.md)
