---
# MAM Metadata
id: example-order-workflow
name: Order Fulfillment Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic three-stage order fulfillment workflow. It validates order
  lines and retry policy, reserves inventory, packs the parcel, and dispatches
  it with bounded retries, then compensates completed steps in reverse order
  when a later stage fails and produces a structured run report. All providers
  are pure in-memory objects and all timestamps come from an injected clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - workflow
  - order
  - fulfillment

dependencies: []

capabilities:
  - validate_steps
  - execute_order
  - compensate_order
  - order_report

permissions:
  filesystem:
    - read
---

# Order Fulfillment Workflow
## Purpose
An order is fulfilled only when stock is reserved, the parcel is packed, and a
carrier accepts it. This workflow fixes that step order, the retry budget per
step, and how earlier work is undone when a later step cannot complete. The
steps are always `reserve`, `pack`, and `dispatch`; every attempt and
compensation action is timestamped by an injected clock. `reserve` and
`dispatch` use pure in-memory providers with configurable transient failures or
permanent rejection, while `pack` is a deterministic transformation. Retries
send the same payload, providers are idempotent per order id, and compensation
runs in reverse completion order.

## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| order | object | Yes | `order_id`, `customer`, `priority`, and non-empty `lines` |
| inventory | object | Yes | `InventoryProvider` with on-hand stock and fault plans |
| carrier | object | Yes | `CarrierProvider` recording shipments and rejections |
| clock | callable | Yes | Zero-argument clock returning non-negative, non-decreasing seconds |
| policy | object | No | `RetryPolicy` with retry budgets, limits, and allowed priorities |

## Outputs
| Name | Type | Description |
|------|------|-------------|
| validation | object | `ValidationReport` with `ok`, ordered `steps`, and `diagnostics` |
| run | object | `OrderRun` with status, step records, compensation report, diagnostics |
| compensation | object | `CompensationReport` with reverse-order actions and timestamps |
| report | object | JSON-friendly dictionary produced by `order_report` |

## Capabilities
### validate_steps
Validate order fields and retry policy and return ordered step specifications
with retry budgets and compensation labels. Invalid input returns diagnostics
and no steps; nothing runs and the clock is not read.

### execute_order
Run `reserve`, `pack`, and `dispatch` in order. Transient failures retry with
the same payload up to the step budget; permanent refusals stop at once. When a
step fails, completed steps are compensated in reverse order.

### compensate_order
Undo completed steps in reverse order by cancelling a shipment, discarding the
package, and releasing the reservation. Compensation is idempotent and works on
a completed run to cancel it.

### order_report
Return a JSON-friendly summary with status, failed step, attempts and timings,
completed steps, compensation actions, diagnostics, and duration.

## Workflow Definition
| Step | Reads | Writes | Retries | Compensation | Refuses permanently when |
|------|-------|--------|---------|--------------|--------------------------|
| `reserve` | `order.lines` | reservation | `policy.reserve_retries` | release reservation | stock cannot cover a line |
| `pack` | reservation | package | `policy.pack_retries` | discard package | reservation does not match the order |
| `dispatch` | package | shipment | `policy.dispatch_retries` | cancel shipment | carrier rejects the order |

- Steps run strictly in order and stop at the first step that cannot complete.
- `ProviderUnavailable` is retried while attempts remain; `ProviderRejected`
  and `StepRefused` are permanent and never retried.
- Retries reuse the same order lines or package, never a rebuilt payload.
- Compensation walks completed steps backwards: `pack` discards the package,
  `reserve` releases stock, and `dispatch` cancels the shipment. Rejected
  orders execute no steps and do not read the clock.

### Step: reserve
`InventoryProvider.reserve` counts attempts per order, raises
`ProviderUnavailable` for configured initial attempts, checks aggregate stock
in sorted SKU order, and raises `ProviderRejected` on the first shortage
without changing stock. It decrements stock once and stores the reservation;
repeated calls after success return that reservation without decrementing
stock again, which makes retries safe.

### Step: pack
`pack` checks that the reservation exists and matches the validated order lines
exactly, sorts lines by SKU, sums units, and returns an immutable `Package`.
Packing has no external side effects; its compensation is a recorded no-op.

### Step: dispatch
`CarrierProvider.dispatch` applies the same retry contract: configured initial
attempts raise `ProviderUnavailable`, rejected order ids raise
`ProviderRejected`, and a repeated dispatch returns the same tracking number
`TRK-<order_id>`. Shipments record units and distinct SKU count.

### Step: compensation order
`compensate_order` reads the clock once per action and records only steps with
status `succeeded` not already compensated. Provider release and cancel methods
are idempotent and report whether anything was reversed.

## Rules
- Retry budgets are integers 0 through 5, quantities are 1..`max_quantity`,
  and booleans are rejected wherever an integer is expected, including clocks.
- Order ids match `^[A-Z0-9][A-Z0-9-]{2,31}$`, SKUs match
  `^[A-Z0-9][A-Z0-9-]{1,15}$`, and duplicate SKUs in one order are refused.
- Customer names are 1..64 characters; priority defaults to `standard` and
  must appear in `policy.allowed_priorities`.
- Step names, order, and compensation labels are fixed; policy changes only
  budgets and limits, never sequence.
- The clock returns non-negative integers that never decrease within a run;
  violations raise `ProviderContractError`.
- Providers use plain in-memory dictionaries with no network, filesystem writes,
  sleeping, randomness, or wall-clock reads.
- Status is `completed`, `failed`, `rejected`, or `compensated`; only
  `completed` runs have `ok` set to `True`, and `order_report` is pure.

## Workflow
```mermaid
flowchart TD
    A[validate_steps] --> B{order and policy valid}
    B -->|no| C[rejected run with diagnostics]
    B -->|yes| D[reserve]
    D --> E{reserved}
    E -->|transient and attempts left| D
    E -->|no| F[compensate completed steps in reverse]
    E -->|yes| G[pack]
    G --> H{packed}
    H -->|no| F
    H -->|yes| I[dispatch]
    I --> J{dispatched}
    J -->|transient and attempts left| I
    J -->|no| F
    J -->|yes| K[completed run]
    F --> L[failed run with compensation]
    C --> M[order_report]
    K --> M
    L --> M
```

## Python
```python
"""Deterministic order fulfillment workflow with retries and compensation."""
from __future__ import annotations
import re
from dataclasses import dataclass
from typing import Any, Callable, Mapping, Sequence
ORDER_ID_RE = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,31}$")
SKU_RE = re.compile(r"^[A-Z0-9][A-Z0-9-]{1,15}$")
MAX_RETRIES = 5
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem attached to a validation report or run."""
    code: str; subject: str; message: str
class ProviderUnavailable(Exception):
    """Transient provider failure; the same payload may succeed on retry."""
class ProviderRejected(Exception):
    """Permanent provider refusal; retrying the same payload cannot help."""
class ProviderContractError(ValueError):
    """Raised when a clock or provider breaks the workflow contract."""
class StepRefused(Exception):
    """Permanent in-step refusal with a step name and reason."""
    def __init__(self, step: str, reason: str) -> None:
        super().__init__(f"{step}: {reason}"); self.step = step; self.reason = reason
@dataclass(frozen=True)
class RetryPolicy:
    """Retry budgets, order limits, and allowed priorities."""
    reserve_retries: int = 2; pack_retries: int = 1; dispatch_retries: int = 3
    max_lines: int = 50; max_quantity: int = 1000
    allowed_priorities: tuple[str, ...] = ("standard", "express")
@dataclass(frozen=True)
class StepSpec:
    name: str; retries: int; compensation: str
@dataclass(frozen=True)
class ValidationReport:
    ok: bool; steps: tuple[StepSpec, ...]; diagnostics: tuple[Diagnostic, ...]
@dataclass(frozen=True)
class Reservation:
    order_id: str; lines: tuple[tuple[str, int], ...]
    @property
    def units(self) -> int: return sum(quantity for _, quantity in self.lines)
@dataclass(frozen=True)
class Package:
    order_id: str; priority: str; items: tuple[tuple[str, int], ...]
    @property
    def units(self) -> int: return sum(quantity for _, quantity in self.items)
@dataclass(frozen=True)
class Shipment:
    order_id: str; tracking: str; units: int; sku_count: int
@dataclass(frozen=True)
class StepResult:
    name: str; status: str; attempts: int; started_at: int; finished_at: int
    error: str | None = None; detail: str | None = None
@dataclass(frozen=True)
class CompensationAction:
    step: str; ok: bool; detail: str; at: int
@dataclass(frozen=True)
class CompensationReport:
    actions: tuple[CompensationAction, ...]; ok: bool
@dataclass(frozen=True)
class OrderRun:
    """Complete immutable record of an order workflow execution."""
    order_id: str; status: str; ok: bool; steps: tuple[StepResult, ...]
    compensation: CompensationReport
    started_at: int; finished_at: int; failed_at: str | None
    diagnostics: tuple[Diagnostic, ...]
class InventoryProvider:
    """Pure in-memory stock ledger with configurable transient failures."""
    def __init__(self, on_hand: Mapping[str, int], flaky: Mapping[str, int] | None = None) -> None:
        self.on_hand: dict[str, int] = {}
        for sku, quantity in on_hand.items():
            if not isinstance(sku, str) or not sku: raise TypeError("on_hand keys must be non-empty strings")
            if isinstance(quantity, bool) or not isinstance(quantity, int): raise TypeError("quantities must be integers")
            if quantity < 0: raise ValueError("quantities must be non-negative")
            self.on_hand[sku] = quantity
        self.flaky = dict(flaky or {}); self.reservations: dict[str, Reservation] = {}
        self.attempts: dict[str, int] = {}
    def reserve(self, order_id: str, lines: Sequence[tuple[str, int]]) -> Reservation:
        """Reserve stock for an order; safe to retry after success."""
        attempt = self.attempts.get(order_id, 0) + 1; self.attempts[order_id] = attempt
        if attempt <= self.flaky.get(order_id, 0):
            raise ProviderUnavailable(f"inventory unavailable for {order_id} on attempt {attempt}")
        existing = self.reservations.get(order_id)
        if existing is not None: return existing
        required: dict[str, int] = {}
        for sku, quantity in lines: required[sku] = required.get(sku, 0) + quantity
        for sku in sorted(required):
            if self.on_hand.get(sku, 0) < required[sku]:
                raise ProviderRejected(f"insufficient stock for {sku}")
        for sku in sorted(required): self.on_hand[sku] = self.on_hand.get(sku, 0) - required[sku]
        reservation = Reservation(order_id, tuple((sku, required[sku]) for sku in sorted(required)))
        self.reservations[order_id] = reservation
        return reservation
    def release(self, order_id: str) -> bool:
        """Release a reservation and restore stock; idempotent."""
        reservation = self.reservations.pop(order_id, None)
        if reservation is None: return False
        for sku, quantity in reservation.lines:
            self.on_hand[sku] = self.on_hand.get(sku, 0) + quantity
        return True
    def reservation(self, order_id: str) -> Reservation | None:
        """Return the stored reservation for an order, if any."""
        return self.reservations.get(order_id)
class CarrierProvider:
    """Pure in-memory carrier with flaky attempts and permanent rejections."""
    def __init__(self, flaky: Mapping[str, int] | None = None, rejected: Sequence[str] = ()) -> None:
        self.flaky = dict(flaky or {}); self.rejected = set(rejected)
        self.shipments: dict[str, Shipment] = {}; self.attempts: dict[str, int] = {}
    def dispatch(self, order_id: str, package: Package) -> Shipment:
        """Accept a package; idempotent for an already accepted order."""
        attempt = self.attempts.get(order_id, 0) + 1; self.attempts[order_id] = attempt
        if attempt <= self.flaky.get(order_id, 0):
            raise ProviderUnavailable(f"carrier unavailable for {order_id} on attempt {attempt}")
        if order_id in self.rejected: raise ProviderRejected(f"carrier rejected {order_id}")
        existing = self.shipments.get(order_id)
        if existing is not None: return existing
        shipment = Shipment(order_id, f"TRK-{order_id}", package.units, len(package.items))
        self.shipments[order_id] = shipment
        return shipment
    def cancel(self, order_id: str) -> bool:
        """Cancel a shipment if present; idempotent."""
        return self.shipments.pop(order_id, None) is not None
    def shipment(self, order_id: str) -> Shipment | None:
        """Return the stored shipment for an order, if any."""
        return self.shipments.get(order_id)
def _coerce_policy(policy: RetryPolicy | None) -> RetryPolicy:
    if policy is None: return RetryPolicy()
    if not isinstance(policy, RetryPolicy): raise TypeError("policy must be a RetryPolicy or None")
    return policy
def _validate_policy(policy: RetryPolicy) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    for name in ("reserve_retries", "pack_retries", "dispatch_retries"):
        value = getattr(policy, name)
        if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= MAX_RETRIES:
            out.append(Diagnostic("invalid_policy", name, f"{name} must be integer 0..{MAX_RETRIES}"))
    for name, low, high in (("max_lines", 1, 500), ("max_quantity", 1, 100000)):
        value = getattr(policy, name)
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            out.append(Diagnostic("invalid_policy", name, f"{name} must be integer {low}..{high}"))
    priorities = policy.allowed_priorities
    bad_priorities = (not isinstance(priorities, tuple) or not priorities
                      or any(not isinstance(p, str) or not p.strip() for p in priorities)
                      or len(set(priorities)) != len(priorities))
    if bad_priorities:
        out.append(Diagnostic("invalid_policy", "allowed_priorities", "must be unique non-empty strings"))
    return out
def _validate_order(order: Any, policy: RetryPolicy) -> list[Diagnostic]:
    if not isinstance(order, Mapping):
        return [Diagnostic("order_not_mapping", "order", "order must be a mapping")]
    out: list[Diagnostic] = []
    order_id = order.get("order_id")
    if not isinstance(order_id, str) or not ORDER_ID_RE.match(order_id):
        out.append(Diagnostic("invalid_order_id", "order_id", "order_id must be uppercase id with hyphens"))
    customer = order.get("customer")
    if not isinstance(customer, str) or not customer.strip() or len(customer) > 64:
        out.append(Diagnostic("invalid_customer", "customer", "customer must be 1..64 characters"))
    priority = order.get("priority", "standard")
    if not isinstance(priority, str) or priority not in policy.allowed_priorities:
        out.append(Diagnostic("invalid_priority", "priority", "priority must be allowed by policy"))
    lines = order.get("lines")
    if not isinstance(lines, (list, tuple)):
        out.append(Diagnostic("invalid_lines", "lines", "lines must be a list or tuple")); return out
    if not lines:
        out.append(Diagnostic("no_lines", "lines", "order must contain at least one line")); return out
    if len(lines) > policy.max_lines:
        out.append(Diagnostic("too_many_lines", "lines", f"order exceeds {policy.max_lines} lines"))
    seen: set[str] = set()
    for index, line in enumerate(lines):
        subject = f"lines[{index}]"
        if not isinstance(line, Mapping):
            out.append(Diagnostic("invalid_line", subject, "line must be a mapping")); continue
        sku = line.get("sku")
        if not isinstance(sku, str) or not SKU_RE.match(sku):
            out.append(Diagnostic("invalid_sku", subject, "sku must be uppercase sku"))
        elif sku in seen:
            out.append(Diagnostic("duplicate_sku", subject, f"sku {sku} appears more than once"))
        else: seen.add(sku)
        quantity = line.get("quantity")
        if isinstance(quantity, bool) or not isinstance(quantity, int):
            out.append(Diagnostic("invalid_quantity", subject, "quantity must be an integer"))
        elif not 1 <= quantity <= policy.max_quantity:
            out.append(Diagnostic("invalid_quantity", subject, f"quantity must be 1..{policy.max_quantity}"))
    return out
def validate_steps(order: Mapping[str, Any], policy: RetryPolicy | None = None) -> ValidationReport:
    """Validate an order and policy, returning the fixed step plan."""
    resolved = _coerce_policy(policy)
    diagnostics = _validate_order(order, resolved) + _validate_policy(resolved)
    if diagnostics: return ValidationReport(False, (), tuple(diagnostics))
    steps = (StepSpec("reserve", resolved.reserve_retries, "release reservation"),
             StepSpec("pack", resolved.pack_retries, "discard package"),
             StepSpec("dispatch", resolved.dispatch_retries, "cancel shipment"))
    return ValidationReport(True, steps, ())
def _read_clock(clock: Callable[[], int], last: int | None = None) -> int:
    if not callable(clock): raise TypeError("clock must be callable")
    value = clock()
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ProviderContractError("clock must return a non-negative integer")
    if last is not None and value < last: raise ProviderContractError("clock must be non-decreasing")
    return value
def _pack_order(order: Mapping[str, Any], reservation: Reservation | None) -> Package:
    if reservation is None: raise StepRefused("pack", "reservation is missing")
    expected = {str(line["sku"]): int(line["quantity"]) for line in order["lines"]}
    if {sku: qty for sku, qty in reservation.lines} != expected:
        raise StepRefused("pack", "reservation does not match order lines")
    return Package(str(order["order_id"]), str(order.get("priority", "standard")), reservation.lines)
def execute_order(order: Mapping[str, Any], inventory: InventoryProvider, carrier: CarrierProvider,
                  clock: Callable[[], int], policy: RetryPolicy | None = None) -> OrderRun:
    """Execute reserve, pack, and dispatch with retries and compensation."""
    if not isinstance(inventory, InventoryProvider): raise TypeError("inventory must be an InventoryProvider")
    if not isinstance(carrier, CarrierProvider): raise TypeError("carrier must be a CarrierProvider")
    if not callable(clock): raise TypeError("clock must be callable")
    resolved = _coerce_policy(policy)
    validation = validate_steps(order, resolved)
    if not validation.ok:
        order_id = str(order.get("order_id", "")) if isinstance(order, Mapping) else ""
        return OrderRun(order_id, "rejected", False, (), CompensationReport((), True), 0, 0, None, validation.diagnostics)
    order_id = str(order["order_id"])
    lines = tuple((str(line["sku"]), int(line["quantity"])) for line in order["lines"])
    last: int | None = None
    def tick() -> int:
        nonlocal last
        last = _read_clock(clock, last)
        return last
    started_at = tick(); reservation: Reservation | None = None; package: Package | None = None
    steps: list[StepResult] = []; status = "completed"; failed_at: str | None = None
    for spec in validation.steps:
        allowed = spec.retries + 1; attempts = 0; step_started = tick()
        while True:
            attempts += 1
            try:
                if spec.name == "reserve":
                    reservation = inventory.reserve(order_id, lines)
                    detail = f"reserved {reservation.units} unit(s) across {len(reservation.lines)} sku(s)"
                elif spec.name == "pack":
                    package = _pack_order(order, reservation)
                    detail = f"packed {package.units} unit(s) ({package.priority})"
                else:
                    if package is None: raise StepRefused("dispatch", "package is missing")
                    shipment = carrier.dispatch(order_id, package)
                    detail = f"dispatched tracking {shipment.tracking}"
            except (ProviderUnavailable, ProviderRejected, StepRefused) as exc:
                if isinstance(exc, ProviderUnavailable) and attempts < allowed: continue
                steps.append(StepResult(spec.name, "failed", attempts, step_started, tick(), str(exc), None))
                failed_at, status = spec.name, "failed"; break
            else:
                steps.append(StepResult(spec.name, "succeeded", attempts, step_started, tick(), None, detail)); break
        if status == "failed": break
    run = OrderRun(order_id, status, status == "completed", tuple(steps), CompensationReport((), True),
                   started_at, tick(), failed_at, ())
    return compensate_order(run, inventory, carrier, clock) if status == "failed" else run
def compensate_order(run: OrderRun, inventory: InventoryProvider, carrier: CarrierProvider,
                     clock: Callable[[], int]) -> OrderRun:
    """Compensate completed steps in reverse order; idempotent."""
    if not isinstance(run, OrderRun): raise TypeError("run must be an OrderRun")
    if not isinstance(inventory, InventoryProvider): raise TypeError("inventory must be an InventoryProvider")
    if not isinstance(carrier, CarrierProvider): raise TypeError("carrier must be a CarrierProvider")
    if not callable(clock): raise TypeError("clock must be callable")
    actions = list(run.compensation.actions); done = {action.step for action in actions}
    last: int | None = None; added = False
    for step in reversed(run.steps):
        if step.status != "succeeded" or step.name in done: continue
        at = _read_clock(clock, last); last = at
        if step.name == "reserve":
            detail = "reservation released" if inventory.release(run.order_id) else "no reservation to release"
        elif step.name == "pack": detail = "package discarded"
        elif step.name == "dispatch":
            detail = "shipment cancelled" if carrier.cancel(run.order_id) else "no shipment to cancel"
        else: continue
        actions.append(CompensationAction(step.name, True, detail, at)); done.add(step.name); added = True
    if not added: return run
    report = CompensationReport(tuple(actions), all(action.ok for action in actions))
    new_status = "failed" if run.status == "failed" else "compensated"
    finished_at = max(run.finished_at, last if last is not None else run.finished_at)
    return OrderRun(run.order_id, new_status, False, run.steps, report, run.started_at,
                    finished_at, run.failed_at, run.diagnostics)
def order_report(run: OrderRun) -> dict[str, Any]:
    """Return a JSON-friendly summary of an order run."""
    if not isinstance(run, OrderRun): raise TypeError("run must be an OrderRun")
    step_keys = ("name", "status", "attempts", "started_at", "finished_at", "error", "detail")
    action_keys = ("step", "ok", "detail", "at")
    return {
        "order_id": run.order_id, "status": run.status, "ok": run.ok, "failed_at": run.failed_at,
        "steps": [{k: getattr(s, k) for k in step_keys} for s in run.steps],
        "completed_steps": [s.name for s in run.steps if s.status == "succeeded"],
        "total_attempts": sum(s.attempts for s in run.steps),
        "compensation": {"ok": run.compensation.ok,
                         "actions": [{k: getattr(a, k) for k in action_keys} for a in run.compensation.actions]},
        "diagnostics": [{"code": d.code, "subject": d.subject, "message": d.message} for d in run.diagnostics],
        "duration_seconds": max(0, run.finished_at - run.started_at),
    }
```

## Tests
### Input
```yaml
order:
  order_id: ORD-1001
  customer: Ada Lovelace
  priority: express
  lines:
    - {sku: SKU-A, quantity: 2}
    - {sku: SKU-B, quantity: 1}
policy: {reserve_retries: 2, pack_retries: 1, dispatch_retries: 3}
```

### Expected
```yaml
status: completed
ok: true
step_order: [reserve, pack, dispatch]
tracking: TRK-ORD-1001
total_attempts: 3
```

```python
def _sample_order(**overrides):
    order = {"order_id": "ORD-1001", "customer": "Ada Lovelace", "priority": "express",
             "lines": [{"sku": "SKU-A", "quantity": 2}, {"sku": "SKU-B", "quantity": 1}]}
    order.update(overrides); return order
def test_validate_steps_report_and_diagnostics():
    report = validate_steps(_sample_order())
    assert report.ok and report.diagnostics == () and report.steps[0].compensation == "release reservation"
    assert [(s.name, s.retries) for s in report.steps] == [("reserve", 2), ("pack", 1), ("dispatch", 3)]
    bad = {"order_id": "bad id", "customer": "", "priority": "overnight", "lines": [
        {"sku": "bad sku", "quantity": 0}, {"sku": "SKU-A", "quantity": True}, {"sku": "SKU-A", "quantity": 1}, "line"]}
    broken = validate_steps(bad, RetryPolicy(reserve_retries=9, max_lines=0, max_quantity=0))
    assert not broken.ok and broken.steps == ()
    assert {"invalid_order_id", "invalid_customer", "invalid_priority", "invalid_sku", "invalid_quantity",
            "duplicate_sku", "invalid_line", "invalid_policy"}.issubset({d.code for d in broken.diagnostics})
    assert [d.code for d in validate_steps(_sample_order(lines=[])).diagnostics] == ["no_lines"]
    many = [{"sku": f"SKU-{i:02d}", "quantity": 1} for i in range(3)]
    assert "too_many_lines" in [d.code for d in validate_steps(_sample_order(lines=many), RetryPolicy(max_lines=2)).diagnostics]
    assert not validate_steps(_sample_order(), RetryPolicy(pack_retries=-1)).ok
    assert not validate_steps(_sample_order(), RetryPolicy(dispatch_retries=True)).ok
    assert not validate_steps(_sample_order(), RetryPolicy(allowed_priorities=())).ok
def test_happy_path_retry_compensation_and_report():
    inventory = InventoryProvider({"SKU-A": 5, "SKU-B": 2}); carrier = CarrierProvider()
    run = execute_order(_sample_order(), inventory, carrier, lambda: 1000)
    assert run.status == "completed" and run.ok and run.failed_at is None and run.compensation.actions == ()
    assert [(s.name, s.status, s.attempts) for s in run.steps] == [("reserve", "succeeded", 1), ("pack", "succeeded", 1), ("dispatch", "succeeded", 1)]
    assert inventory.on_hand == {"SKU-A": 3, "SKU-B": 1} and carrier.shipment("ORD-1001").tracking == "TRK-ORD-1001"
    report = order_report(run)
    assert report["status"] == "completed" and report["total_attempts"] == 3 and report["duration_seconds"] == 0
    assert report["compensation"] == {"ok": True, "actions": []}
    assert report["steps"][2]["detail"] == "dispatched tracking TRK-ORD-1001"
    flaky = InventoryProvider({"SKU-A": 5, "SKU-B": 2}, flaky={"ORD-1001": 2})
    retried = execute_order(_sample_order(), flaky, CarrierProvider(), lambda: 1000, RetryPolicy(reserve_retries=2))
    assert retried.status == "completed" and retried.steps[0].attempts == 3 and flaky.on_hand == {"SKU-A": 3, "SKU-B": 1}
    exhausted = InventoryProvider({"SKU-A": 5, "SKU-B": 2}, flaky={"ORD-1001": 5})
    failed = execute_order(_sample_order(), exhausted, CarrierProvider(), lambda: 1000, RetryPolicy(reserve_retries=2))
    assert failed.failed_at == "reserve" and failed.steps[0].attempts == 3 and failed.compensation.actions == ()
    assert exhausted.on_hand == {"SKU-A": 5, "SKU-B": 2}
def test_dispatch_exhaustion_compensates_and_permanent_failures():
    ticks = iter(range(100, 200)); inventory = InventoryProvider({"SKU-A": 5, "SKU-B": 2})
    carrier = CarrierProvider(flaky={"ORD-1001": 5})
    run = execute_order(_sample_order(), inventory, carrier, lambda: next(ticks), RetryPolicy(dispatch_retries=2))
    assert run.status == "failed" and run.failed_at == "dispatch" and run.steps[2].attempts == 3
    assert [(a.step, a.detail) for a in run.compensation.actions] == [("pack", "package discarded"), ("reserve", "reservation released")]
    assert inventory.on_hand == {"SKU-A": 5, "SKU-B": 2} and inventory.reservation("ORD-1001") is None
    assert carrier.shipment("ORD-1001") is None and order_report(run)["failed_at"] == "dispatch"
    assert order_report(run)["duration_seconds"] == run.finished_at - run.started_at
    rejected = CarrierProvider(rejected=["ORD-1001"]); inv2 = InventoryProvider({"SKU-A": 5, "SKU-B": 2})
    perm = execute_order(_sample_order(), inv2, rejected, lambda: 1000)
    assert perm.failed_at == "dispatch" and perm.steps[2].attempts == 1 and rejected.attempts["ORD-1001"] == 1
    assert "carrier rejected" in perm.steps[2].error and [a.step for a in perm.compensation.actions] == ["pack", "reserve"]
    short = InventoryProvider({"SKU-A": 1, "SKU-B": 2})
    refused = execute_order(_sample_order(), short, CarrierProvider(), lambda: 1000)
    assert refused.failed_at == "reserve" and short.attempts["ORD-1001"] == 1 and short.on_hand == {"SKU-A": 1, "SKU-B": 2}
    assert "insufficient stock for SKU-A" in refused.steps[0].error
def test_explicit_compensation_is_idempotent_and_rejected_run_contract():
    inventory = InventoryProvider({"SKU-A": 5, "SKU-B": 2}); carrier = CarrierProvider()
    run = execute_order(_sample_order(), inventory, carrier, lambda: 1000)
    cancelled = compensate_order(run, inventory, carrier, lambda: 2000)
    assert cancelled.status == "compensated" and not cancelled.ok
    assert [a.step for a in cancelled.compensation.actions] == ["dispatch", "pack", "reserve"]
    assert carrier.shipments == {} and inventory.reservations == {} and inventory.on_hand == {"SKU-A": 5, "SKU-B": 2}
    calls = []; again = compensate_order(cancelled, inventory, carrier, lambda: calls.append(1) or 3000)
    assert again is cancelled and calls == []
    clock_calls = []
    rejected = execute_order(_sample_order(lines=[]), InventoryProvider({"SKU-A": 5}), CarrierProvider(),
                             lambda: clock_calls.append(1) or 1000)
    assert rejected.status == "rejected" and not rejected.ok and clock_calls == []
    assert order_report(rejected)["duration_seconds"] == 0
def test_clock_and_type_contracts():
    inventory = InventoryProvider({"SKU-A": 5, "SKU-B": 2}); carrier = CarrierProvider(); ticks = iter([100, 90])
    for call in (lambda: execute_order(_sample_order(), inventory, carrier, lambda: next(ticks)),
                 lambda: execute_order(_sample_order(), inventory, carrier, lambda: True)):
        try: call()
        except ProviderContractError: pass
        else: raise AssertionError("invalid clock must raise ProviderContractError")
    for call in (lambda: execute_order(_sample_order(), object(), carrier, lambda: 1),
                 lambda: validate_steps(_sample_order(), "policy"), lambda: order_report("run")):
        try: call()
        except TypeError: pass
        else: raise AssertionError("wrong type must raise TypeError")
def _run_tests():
    tests = [test_validate_steps_report_and_diagnostics, test_happy_path_retry_compensation_and_report,
             test_dispatch_exhaustion_compensates_and_permanent_failures,
             test_explicit_compensation_is_idempotent_and_rejected_run_contract, test_clock_and_type_contracts]
    for test in tests: test()
    print(f"PASS: {len(tests)} order workflow tests")
_run_tests()
```

## Examples
### Reserve, pack, and dispatch a happy order
```python
inventory = InventoryProvider({"SKU-A": 5, "SKU-B": 2}); carrier = CarrierProvider()
order = {"order_id": "ORD-2001", "customer": "Grace Hopper", "priority": "express",
         "lines": [{"sku": "SKU-A", "quantity": 2}, {"sku": "SKU-B", "quantity": 1}]}
run = execute_order(order, inventory, carrier, lambda: 1700000000)
summary = order_report(run)
print(summary["status"], summary["total_attempts"], summary["steps"][2]["detail"])
print("stock left:", inventory.on_hand, "shipment:", carrier.shipment("ORD-2001"))
```

### Retry an outage and compensate in reverse order
```python
ticks = iter(range(5000, 5100)); inventory = InventoryProvider({"SKU-C": 4})
carrier = CarrierProvider(flaky={"ORD-3001": 10})
order = {"order_id": "ORD-3001", "customer": "Alan Turing", "lines": [{"sku": "SKU-C", "quantity": 3}]}
run = execute_order(order, inventory, carrier, lambda: next(ticks), RetryPolicy(dispatch_retries=2))
print(run.status, "failed at:", run.failed_at, "attempts:", run.steps[-1].attempts)
print("actions:", [(a.step, a.detail, a.at) for a in run.compensation.actions])
print("stock restored:", inventory.on_hand, "reservations:", inventory.reservations)
```

### Inspect validation diagnostics before execution
```python
broken = {"order_id": "x", "customer": "", "priority": "teleport", "lines": [{"sku": "bad sku", "quantity": 0}]}
report = validate_steps(broken, RetryPolicy(reserve_retries=6))
print("ok:", report.ok, "steps:", report.steps)
for item in report.diagnostics: print(f"{item.code} at {item.subject}: {item.message}")
```

## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity, workflow type, and capabilities | Conformant | `example-order-workflow`, version `2.0.0`, four capabilities |
| Ordered steps reserve, pack, dispatch | Conformant | Fixed `StepSpec` order and happy-path assertions |
| Bounded retries with idempotent payload | Conformant | Reserve and dispatch flaky-provider tests |
| Permanent refusals are never retried | Conformant | Carrier rejection and insufficient-stock tests |
| Reverse-order compensation | Conformant | Dispatch failure restores stock, lists pack then reserve |
| Injected monotonic clock | Conformant | Rejected run, regression, boolean, and timing assertions |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid order or policy | `ValidationReport` with diagnostics, no steps | Fix ids, lines, quantities, priorities, or budgets |
| Transient inventory or carrier outage | Retry until step budget exhausted | Raise budget or adjust provider fault plan |
| Insufficient stock | `ProviderRejected`, no retry, no compensation | Replenish stock or reduce quantities |
| Pack reservation mismatch | `StepRefused`, earlier steps compensated | Rebuild reservation from the validated order |
| Carrier permanent rejection | `ProviderRejected`, earlier steps compensated | Correct order data or rejection configuration |
| Invalid or regressing clock | `ProviderContractError` raised | Inject a monotonic integer clock |
| Wrong provider, policy, or run type | `TypeError` raised | Pass the documented classes |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `validate_steps` | `validate_steps(order, policy=None)` | `ValidationReport` |
| `execute_order` | `execute_order(order, inventory, carrier, clock, policy=None)` | `OrderRun` |
| `compensate_order` | `compensate_order(run, inventory, carrier, clock)` | `OrderRun` |
| `order_report` | `order_report(run)` | JSON-friendly `dict` |
| `InventoryProvider` | `InventoryProvider(on_hand, flaky=None)` | In-memory stock ledger |
| `CarrierProvider` | `CarrierProvider(flaky=None, rejected=())` | In-memory carrier |
| `RetryPolicy` | `RetryPolicy(reserve_retries=2, pack_retries=1, dispatch_retries=3, ...)` | Immutable policy |

## Related Modules
- [Ledger Extract Transform Load](./workflow.mam) - reference three-step pipeline with retry-safe loads
- [Data Sync Workflow](./data-sync-workflow.mam) - snapshot diff, conflict rules, and resumable checkpoints
- [Content Review Workflow](./content-review-workflow.mam) - assignment, decisions, change requests, and SLA summary
- [Release Pipeline Workflow](./release-workflow.mam) - version planning, checksums, gates, and publish plan
- [Workflow System](../system.mam) - composition root for the workflow example folder

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Workflow templates](../../../templates/workflow/)
- [Ledger Extract Transform Load](./workflow.mam)
- [Runtime templates](../../../templates/runtime/)
