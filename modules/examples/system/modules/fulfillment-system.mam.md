---
# MAM Metadata
id: example-fulfillment-system
name: Fulfillment Pipeline System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes inventory reservation, packing, and carrier dispatch into a
  deterministic fulfillment pipeline with atomic multi-line holds, order-id
  idempotency, reverse compensation on packing or dispatch refusal, injected
  clock timestamps, and a structured fulfillment report.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - fulfillment
  - composition

dependencies: []

capabilities:
  - reserve_inventory
  - pack_shipment
  - dispatch_shipment
  - fulfillment_report

permissions:
  filesystem:
    - read
---

# Fulfillment Pipeline System

## Purpose

Fulfillment moves two scarce things: stock and customer trust. This system wires four cooperating parts into one
deterministic pipeline: `reserve_inventory` holds every line atomically, `pack_shipment` converts the hold into
deterministic boxes, `dispatch_shipment` validates the carrier, stamps the clock, and commits stock, and
`fulfillment_report` summarizes what happened. The composition is explicit about ordering and about what happens
when a later part refuses: work already done is compensated in reverse order instead of being left
half-finished.

The system owns sequencing, idempotent replay, compensation, and the run record. The parts own their rules and
are callable on their own, which keeps each concern testable without booting a pipeline. All state lives in a
pure in-memory `InventoryStore`; no network, filesystem, process, or random source is touched.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| order_id | string | Yes | Unique order identifier; drives idempotency and replay |
| destination | string | Yes | Non-empty shipping destination label |
| lines | list | Yes | Non-empty list of `sku` and positive integer `quantity` pairs |
| inventory | mapping or InventoryStore | Yes | SKU specifications with non-negative `on_hand` and positive `weight_grams` |
| carrier | string | No | `standard`, `express`, or `freight`; defaults to `standard` |
| max_box_weight_grams | integer | No | Positive box limit; defaults to `15000` |
| clock | callable | No | Zero-argument callable returning a `datetime`; injected into dispatch |
| runs | list | Report only | Run records consumed by `fulfillment_report` |
| inventory snapshot | mapping | Report only | Optional SKU balance snapshot copied into the report |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `dispatched` or `rejected`; report uses `reported` |
| failed_stage | string or null | First refusing stage, or null when dispatched |
| replayed | boolean | True when a previously dispatched order was replayed |
| units / package_count | integer | Committed units and packages; zero on rejection |
| reservation | object | Reservation result with `reservation_id`, lines, and weights |
| packing | object | Packing result with `packing_id`, packages, and counts |
| dispatch | object | Dispatch result with `tracking_id`, carrier code, and timestamp |
| compensations | list | Reverse-order compensation records for a rejected run |
| diagnostics | list | Structured `code`/`severity`/`message`/`field` findings |
| summary | object | Report aggregates: counts, units, packages, failures, diagnostics |
| orders | list | Per-run compact rows returned by `fulfillment_report` |

## Capabilities

### reserve_inventory

Validate an order, check every SKU against sellable stock, and create an atomic hold with an order-id
idempotency record. Repeated identical orders return `already_reserved`; different content for the same order id
is refused with `RESERVATION_CONFLICT`. A released hold can be reserved again on retry.

### pack_shipment

Turn a reservation into deterministic packages using first-fit decreasing placement ordered by weight descending
and SKU ascending. Each package respects the box weight limit and receives a deterministic package id; the
packing id hashes the exact package contents.

### dispatch_shipment

Validate the packing and carrier, resolve the injected clock, commit the reservation against stock, and mint a
deterministic tracking id. Carrier, packing, and clock failures are refused before any stock is committed.

### fulfillment_report

Aggregate run records and an optional inventory snapshot into deterministic counters for dispatched orders,
rejected orders, replays, compensation events, packages, units, failed stages, and diagnostic codes. Replayed
dispatches are counted but excluded from unit and package totals so duplicate work is never double-counted.

## Modules

| Module | Owns | Depends on | Capability |
|--------|------|------------|------------|
| `inventory` | Idempotent stock reservations, releases, and commits | nothing | `reserve_inventory` |
| `packing` | Deterministic first-fit-decreasing box packing | `inventory` | `pack_shipment` |
| `dispatch` | Carrier validation, clock timestamps, stock commit | `packing` | `dispatch_shipment` |
| `reporting` | Aggregate fulfillment reporting | `dispatch` | `fulfillment_report` |

The `PART_SPECS` declaration in code matches this table. `build_fulfillment_system` installs all four parts;
`validate_wiring` reports `ok`, `installed`, `missing`, and defensive copies of the declared parts. `install`
rejects duplicate names, empty names, and non-callables.

## System Definition

- The system owns the fixed sequence `reserve_inventory -> pack_shipment -> dispatch_shipment` and stops at the first refusal; `fulfillment_report` runs only when called.
- Parts are installed by name through `install(name, fn)` and looked up at call time; a missing required part raises `FulfillmentError`, never a partial run.
- Compensation is explicit and reverse-ordered: packing failure releases the inventory hold; dispatch failure records `cancel_packing` and then `release_inventory`.
- Stock commit happens inside `dispatch_shipment` only after packing, carrier, and clock validation succeed, so a refused dispatch leaves stock untouched.
- Composite idempotency lives in the system: a dispatched order id replays the original record with `replayed =
  true` and no repeated stock decrement; different content is refused with `ORDER_CONFLICT`.
- Every capability returns a defensive copy; caller mutations never alter inventory or stored run records, and caller orders are never mutated.
- The clock is injected at the system or capability boundary; the default clock is the current UTC time, naive datetimes are treated as UTC, and clock failures become `CLOCK_ERROR` diagnostics.
- The system performs no I/O. Persistent storage, carrier APIs, and real payments belong in host adapters that implement the same part contracts.

## Rules

- Orders require a non-empty `order_id`, a non-empty `destination`, and a non-empty `lines` list; every line
  needs a non-empty `sku` and a positive integer `quantity`, and duplicate SKUs in one order are rejected.
- Reservation is all-or-nothing: unknown SKUs and insufficient stock are collected as diagnostics and no line is held unless every line passes.
- Available stock is `on_hand - reserved`; reservations increment `reserved`, releases decrement it, and commits decrement both `on_hand` and `reserved` exactly once.
- All weights are positive integer grams and all unit counts are integers; no float touches a quantity or weight.
- Packing uses first-fit decreasing sorted by `(-weight_grams, sku)`; a line heavier than the box limit is refused with `ITEM_TOO_HEAVY`.
- Allowed carriers are exactly `standard`, `express`, and `freight`; unknown carriers are refused with `UNKNOWN_CARRIER`.
- Compensations run in reverse order of the work performed, and each compensation records its own `ok` flag.
- Replays are allowed only for identical normalized order content; report summaries exclude replayed runs from `units_dispatched` and `packages_dispatched`.
- Every refusal returns a non-empty structured diagnostics list; configuration misuse raises `FulfillmentError`.

## Workflow

```mermaid
flowchart TD
    A[order arrives] --> B[reserve_inventory]
    B --> C{order valid and stock available}
    C -->|no| R1[rejected at reserve_inventory]
    C -->|yes| D[hold reserved]
    D --> E[pack_shipment]
    E --> F{fits box limit}
    F -->|no| G[release_inventory compensation]
    F -->|yes| H[packing deterministic boxes]
    H --> I[dispatch_shipment]
    I --> J{carrier, packing, clock valid}
    J -->|no| K[cancel_packing + release_inventory]
    J -->|yes| L[commit stock and stamp tracking]
    L --> M[dispatched record stored]
    G --> R2[rejected at pack_shipment]
    K --> R3[rejected at dispatch_shipment]
    R1 --> N[run record appended]
    R2 --> N
    R3 --> N
    M --> N
    N --> O[fulfillment_report]
```

## Python

```python
"""Fulfillment Pipeline System: deterministic reservation, packing, dispatch, and reporting."""
from __future__ import annotations

import copy
import hashlib
import json
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

Clock = Callable[[], datetime]

DEFAULT_MAX_BOX_WEIGHT_GRAMS = 15_000
CARRIERS: dict[str, str] = {"standard": "STD", "express": "EXP", "freight": "FRT"}
RUN_STATUSES = ("dispatched", "rejected")
PART_SPECS: tuple[dict[str, Any], ...] = (
    {
        "name": "inventory",
        "capability": "reserve_inventory",
        "requires": (),
        "owns": "idempotent stock reservations, releases, and commits",
    },
    {
        "name": "packing",
        "capability": "pack_shipment",
        "requires": ("inventory",),
        "owns": "deterministic first-fit-decreasing box packing",
    },
    {
        "name": "dispatch",
        "capability": "dispatch_shipment",
        "requires": ("packing",),
        "owns": "carrier validation, clock timestamps, and stock commit",
    },
    {
        "name": "reporting",
        "capability": "fulfillment_report",
        "requires": ("dispatch",),
        "owns": "aggregate fulfillment reporting",
    },
)


class FulfillmentError(Exception):
    """Raised for invalid system configuration or wiring, never for a refused order."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured finding returned to callers instead of leaking exceptions."""

    code: str
    severity: str
    message: str
    field: str | None = None

    def as_dict(self) -> dict[str, Any]:
        """Serialize the diagnostic into a JSON-compatible mapping."""
        return {
            "code": self.code,
            "severity": self.severity,
            "message": self.message,
            "field": self.field,
        }


def _diag(code: str, message: str, field: str | None = None, severity: str = "error") -> Diagnostic:
    return Diagnostic(code=code, severity=severity, message=message, field=field)


def _serialize(diagnostics: Sequence[Diagnostic]) -> list[dict[str, Any]]:
    return [item.as_dict() for item in diagnostics]


def _refusal(stage: str, diagnostics: Sequence[Diagnostic], **extra: Any) -> dict[str, Any]:
    return {
        "ok": False,
        "stage": stage,
        "status": "rejected",
        "diagnostics": _serialize(diagnostics),
        **extra,
    }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _clean_text(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _order_fingerprint(order_id: str, destination: str, pairs: Sequence[tuple[str, int]]) -> str:
    payload = _canonical_json(
        {"order_id": order_id, "destination": destination, "lines": sorted(pairs)}
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _incoming_fingerprint(order: Any) -> str | None:
    if not isinstance(order, Mapping):
        return None
    order_id = _clean_text(order.get("order_id"))
    destination = _clean_text(order.get("destination"))
    lines = order.get("lines")
    if order_id is None or destination is None:
        return None
    if not isinstance(lines, (list, tuple)) or not lines:
        return None
    pairs: list[tuple[str, int]] = []
    for line in lines:
        if not isinstance(line, Mapping):
            return None
        sku = _clean_text(line.get("sku"))
        quantity = line.get("quantity")
        if sku is None or not _is_int(quantity) or quantity <= 0:
            return None
        pairs.append((sku, quantity))
    if len({sku for sku, _ in pairs}) != len(pairs):
        return None
    return _order_fingerprint(order_id, destination, pairs)


def _resolve_clock(clock: Clock | None) -> tuple[datetime | None, Diagnostic | None]:
    source: Any = clock if clock is not None else (lambda: datetime.now(timezone.utc))
    if not callable(source):
        return None, _diag("INVALID_CLOCK", "clock must be a zero-argument callable", "clock")
    try:
        moment = source()
    except Exception:
        return None, _diag("CLOCK_ERROR", "clock raised while resolving the current time", "clock")
    if not isinstance(moment, datetime):
        return None, _diag("INVALID_CLOCK", "clock must return a datetime", "clock")
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc), None


class InventoryStore:
    """Pure in-memory stock ledger tracking on-hand, reserved, and reservation records."""

    def __init__(self, items: Mapping[str, Mapping[str, Any]] | None = None) -> None:
        self._items: dict[str, dict[str, int]] = {}
        self._reservations: dict[str, dict[str, Any]] = {}
        self._by_order: dict[str, str] = {}
        if items is not None:
            if not isinstance(items, Mapping):
                raise FulfillmentError("inventory items must be a mapping of sku to specification")
            for sku, spec in items.items():
                self.add(sku, spec)

    def add(self, sku: str, spec: Mapping[str, Any]) -> None:
        """Register one SKU with on-hand stock and a positive unit weight."""
        clean_sku = _clean_text(sku)
        if clean_sku is None:
            raise FulfillmentError("sku must be a non-empty string")
        if clean_sku in self._items:
            raise FulfillmentError(f"sku {clean_sku!r} is already registered")
        if not isinstance(spec, Mapping):
            raise FulfillmentError(f"specification for {clean_sku!r} must be a mapping")
        on_hand = spec.get("on_hand")
        weight_grams = spec.get("weight_grams")
        if not _is_int(on_hand) or on_hand < 0:
            raise FulfillmentError(f"on_hand for {clean_sku!r} must be a non-negative integer")
        if not _is_int(weight_grams) or weight_grams <= 0:
            raise FulfillmentError(f"weight_grams for {clean_sku!r} must be a positive integer")
        self._items[clean_sku] = {
            "on_hand": on_hand,
            "reserved": 0,
            "weight_grams": weight_grams,
        }

    def snapshot(self) -> dict[str, dict[str, int]]:
        """Return a defensive copy of every SKU balance."""
        return {sku: dict(state) for sku, state in sorted(self._items.items())}

    def available(self, sku: str) -> int:
        """Return sellable units after active reservations."""
        state = self._items.get(sku)
        if state is None:
            return 0
        return state["on_hand"] - state["reserved"]

    def reservation(self, reservation_id: str) -> dict[str, Any] | None:
        """Return a defensive copy of a reservation record, or None."""
        record = self._reservations.get(reservation_id)
        return copy.deepcopy(record) if record is not None else None

    def reservation_for_order(self, order_id: str) -> dict[str, Any] | None:
        """Return the reservation currently indexed by order id, or None."""
        reservation_id = self._by_order.get(order_id)
        return self.reservation(reservation_id) if reservation_id is not None else None

    def release(self, reservation_id: str) -> dict[str, Any]:
        """Release a reserved hold back to available stock; idempotent after release."""
        record = self._reservations.get(reservation_id)
        if record is None:
            return {"ok": False, "status": "missing", "reservation_id": reservation_id, "reason": "unknown reservation"}
        if record["status"] == "released":
            return {"ok": True, "status": "already_released", "reservation_id": reservation_id, "released_units": 0}
        if record["status"] == "committed":
            return {"ok": False, "status": "committed", "reservation_id": reservation_id, "reason": "reservation already committed"}
        released_units = 0
        for line in record["lines"]:
            state = self._items[line["sku"]]
            state["reserved"] = max(0, state["reserved"] - line["quantity"])
            released_units += line["quantity"]
        record["status"] = "released"
        return {"ok": True, "status": "released", "reservation_id": reservation_id, "released_units": released_units}

    def commit(self, reservation_id: str) -> dict[str, Any]:
        """Commit a reservation by removing on-hand stock; idempotent after commit."""
        record = self._reservations.get(reservation_id)
        if record is None:
            return {"ok": False, "status": "missing", "reservation_id": reservation_id, "reason": "unknown reservation"}
        if record["status"] == "committed":
            return {"ok": True, "status": "already_committed", "reservation_id": reservation_id, "committed_units": 0}
        if record["status"] == "released":
            return {"ok": False, "status": "released", "reservation_id": reservation_id, "reason": "reservation already released"}
        committed_units = 0
        for line in record["lines"]:
            state = self._items[line["sku"]]
            if state["on_hand"] < line["quantity"] or state["reserved"] < line["quantity"]:
                return {"ok": False, "status": "inconsistent", "reservation_id": reservation_id, "reason": "reservation exceeds stock ledger"}
            state["on_hand"] -= line["quantity"]
            state["reserved"] -= line["quantity"]
            committed_units += line["quantity"]
        record["status"] = "committed"
        return {"ok": True, "status": "committed", "reservation_id": reservation_id, "committed_units": committed_units}


def reserve_inventory(order: Mapping[str, Any], inventory: InventoryStore) -> dict[str, Any]:
    """Reserve every line atomically, with order-id idempotency and conflict detection."""
    stage = "reserve_inventory"
    diagnostics: list[Diagnostic] = []
    if not isinstance(inventory, InventoryStore):
        diagnostics.append(_diag("INVALID_INVENTORY", "inventory must be an InventoryStore", "inventory"))
    if not isinstance(order, Mapping):
        diagnostics.append(_diag("INVALID_ORDER", "order must be a mapping", "order"))
        return _refusal(stage, diagnostics, reservation={})

    order_id = _clean_text(order.get("order_id"))
    if order_id is None:
        diagnostics.append(_diag("INVALID_ORDER_ID", "order_id must be a non-empty string", "order_id"))
    destination = _clean_text(order.get("destination"))
    if destination is None:
        diagnostics.append(_diag("INVALID_DESTINATION", "destination must be a non-empty string", "destination"))

    raw_lines = order.get("lines")
    normalized: list[tuple[str, int]] = []
    if not isinstance(raw_lines, (list, tuple)) or not raw_lines:
        diagnostics.append(_diag("INVALID_LINES", "lines must be a non-empty list", "lines"))
    else:
        seen: set[str] = set()
        for index, line in enumerate(raw_lines):
            field = f"lines[{index}]"
            if not isinstance(line, Mapping):
                diagnostics.append(_diag("INVALID_LINE", "each line must be a mapping", field))
                continue
            sku = _clean_text(line.get("sku"))
            quantity = line.get("quantity")
            line_ok = True
            if sku is None:
                diagnostics.append(_diag("INVALID_LINE", "each line needs a non-empty sku", f"{field}.sku"))
                line_ok = False
            if not _is_int(quantity) or quantity <= 0:
                diagnostics.append(_diag("INVALID_QUANTITY", "quantity must be a positive integer", f"{field}.quantity"))
                line_ok = False
            if sku is not None:
                if sku in seen:
                    diagnostics.append(_diag("DUPLICATE_LINE", f"sku {sku!r} appears more than once", f"{field}.sku"))
                    line_ok = False
                seen.add(sku)
            if line_ok and sku is not None:
                normalized.append((sku, int(quantity)))

    if diagnostics:
        return _refusal(stage, diagnostics, reservation={})
    assert order_id is not None and destination is not None

    for sku, quantity in normalized:
        state = inventory._items.get(sku)
        if state is None:
            diagnostics.append(_diag("UNKNOWN_SKU", f"sku {sku!r} is not in inventory", "lines"))
            continue
        available = state["on_hand"] - state["reserved"]
        if available < quantity:
            diagnostics.append(
                _diag(
                    "INSUFFICIENT_STOCK",
                    f"sku {sku!r} has {available} available but {quantity} requested",
                    "lines",
                )
            )
    if diagnostics:
        return _refusal(stage, diagnostics, reservation={})

    fingerprint = _order_fingerprint(order_id, destination, normalized)
    existing_id = inventory._by_order.get(order_id)
    existing = inventory._reservations.get(existing_id) if existing_id is not None else None
    if existing is not None and existing["status"] in ("reserved", "committed"):
        if existing["fingerprint"] == fingerprint:
            return {
                "ok": True,
                "stage": stage,
                "status": "already_reserved",
                "order_id": order_id,
                "reservation_id": existing["reservation_id"],
                "destination": existing["destination"],
                "lines": copy.deepcopy(existing["lines"]),
                "total_units": existing["total_units"],
                "total_weight_grams": existing["total_weight_grams"],
                "fingerprint": existing["fingerprint"],
                "diagnostics": [],
            }
        return _refusal(
            stage,
            [_diag("RESERVATION_CONFLICT", "order_id already has a different reservation", "order_id")],
            order_id=order_id,
            reservation={},
        )

    lines: list[dict[str, Any]] = []
    for sku, quantity in normalized:
        unit_weight = inventory._items[sku]["weight_grams"]
        lines.append(
            {
                "sku": sku,
                "quantity": quantity,
                "unit_weight_grams": unit_weight,
                "weight_grams": unit_weight * quantity,
            }
        )
    reservation_id = "RSV-" + hashlib.sha256(
        f"reservation:{order_id}:{fingerprint}".encode("utf-8")
    ).hexdigest()[:12].upper()
    total_units = sum(line["quantity"] for line in lines)
    total_weight = sum(line["weight_grams"] for line in lines)
    record = {
        "reservation_id": reservation_id,
        "order_id": order_id,
        "destination": destination,
        "fingerprint": fingerprint,
        "lines": lines,
        "total_units": total_units,
        "total_weight_grams": total_weight,
        "status": "reserved",
    }
    for line in lines:
        inventory._items[line["sku"]]["reserved"] += line["quantity"]
    inventory._reservations[reservation_id] = record
    inventory._by_order[order_id] = reservation_id
    return {
        "ok": True,
        "stage": stage,
        "status": "reserved",
        "order_id": order_id,
        "reservation_id": reservation_id,
        "destination": destination,
        "lines": copy.deepcopy(lines),
        "total_units": total_units,
        "total_weight_grams": total_weight,
        "fingerprint": fingerprint,
        "diagnostics": [],
    }


def pack_shipment(
    reservation: Mapping[str, Any],
    max_box_weight_grams: int = DEFAULT_MAX_BOX_WEIGHT_GRAMS,
) -> dict[str, Any]:
    """Pack reserved lines into the fewest boxes using deterministic first-fit decreasing."""
    stage = "pack_shipment"
    diagnostics: list[Diagnostic] = []
    if not isinstance(reservation, Mapping):
        return _refusal(
            stage,
            [_diag("INVALID_RESERVATION", "reservation must be a mapping", "reservation")],
            packing={},
        )
    if reservation.get("ok") is not True:
        diagnostics.append(_diag("INVALID_RESERVATION", "reservation was not accepted", "reservation"))
    if not _is_int(max_box_weight_grams) or max_box_weight_grams <= 0:
        diagnostics.append(
            _diag("INVALID_BOX_LIMIT", "max_box_weight_grams must be a positive integer", "max_box_weight_grams")
        )
    order_id = _clean_text(reservation.get("order_id"))
    reservation_id = _clean_text(reservation.get("reservation_id"))
    if order_id is None:
        diagnostics.append(_diag("INVALID_RESERVATION", "reservation needs an order_id", "order_id"))
    if reservation_id is None:
        diagnostics.append(_diag("INVALID_RESERVATION", "reservation needs a reservation_id", "reservation_id"))
    raw_lines = reservation.get("lines")
    lines: list[dict[str, Any]] = []
    if not isinstance(raw_lines, (list, tuple)) or not raw_lines:
        diagnostics.append(_diag("EMPTY_PACKING", "reservation has no lines to pack", "lines"))
    else:
        for index, line in enumerate(raw_lines):
            field = f"lines[{index}]"
            if not isinstance(line, Mapping):
                diagnostics.append(_diag("INVALID_RESERVATION_LINE", "each line must be a mapping", field))
                continue
            sku = _clean_text(line.get("sku"))
            quantity = line.get("quantity")
            weight = line.get("weight_grams")
            if sku is None:
                diagnostics.append(_diag("INVALID_RESERVATION_LINE", "line needs a non-empty sku", f"{field}.sku"))
                continue
            if not _is_int(quantity) or quantity <= 0:
                diagnostics.append(
                    _diag("INVALID_RESERVATION_LINE", "line quantity must be a positive integer", f"{field}.quantity")
                )
                continue
            if not _is_int(weight) or weight <= 0:
                diagnostics.append(
                    _diag("INVALID_RESERVATION_LINE", "line weight_grams must be a positive integer", f"{field}.weight_grams")
                )
                continue
            lines.append({"sku": sku, "quantity": quantity, "weight_grams": weight})
    if diagnostics:
        return _refusal(stage, diagnostics, packing={})
    assert order_id is not None and reservation_id is not None

    for index, line in enumerate(lines):
        if line["weight_grams"] > max_box_weight_grams:
            diagnostics.append(
                _diag(
                    "ITEM_TOO_HEAVY",
                    f"{line['sku']} weighs {line['weight_grams']}g and exceeds box limit {max_box_weight_grams}g",
                    f"lines[{index}]",
                )
            )
    if diagnostics:
        return _refusal(stage, diagnostics, packing={})

    ordered = sorted(lines, key=lambda item: (-item["weight_grams"], item["sku"]))
    boxes: list[dict[str, Any]] = []
    for line in ordered:
        placed = False
        for box in boxes:
            if box["weight_grams"] + line["weight_grams"] <= max_box_weight_grams:
                box["items"].append(copy.deepcopy(line))
                box["weight_grams"] += line["weight_grams"]
                placed = True
                break
        if not placed:
            boxes.append({"items": [copy.deepcopy(line)], "weight_grams": line["weight_grams"]})

    content = [
        [(item["sku"], item["quantity"], item["weight_grams"]) for item in box["items"]]
        for box in boxes
    ]
    packing_id = "PAK-" + hashlib.sha256(
        f"packing:{order_id}:{reservation_id}:{_canonical_json(content)}".encode("utf-8")
    ).hexdigest()[:12].upper()
    packages: list[dict[str, Any]] = []
    for index, box in enumerate(boxes, start=1):
        package_id = "PKG-" + hashlib.sha256(
            f"{packing_id}:{index}".encode("utf-8")
        ).hexdigest()[:10].upper()
        packages.append(
            {
                "package_id": package_id,
                "sequence": index,
                "items": box["items"],
                "weight_grams": box["weight_grams"],
            }
        )
    return {
        "ok": True,
        "stage": stage,
        "status": "packed",
        "order_id": order_id,
        "reservation_id": reservation_id,
        "packing_id": packing_id,
        "packages": packages,
        "package_count": len(packages),
        "total_weight_grams": sum(package["weight_grams"] for package in packages),
        "max_box_weight_grams": max_box_weight_grams,
        "diagnostics": [],
    }


def dispatch_shipment(
    packing: Mapping[str, Any],
    *,
    carrier: str = "standard",
    clock: Clock | None = None,
    inventory: InventoryStore | None = None,
) -> dict[str, Any]:
    """Validate carrier and clock, commit reserved stock, and mint a deterministic tracking id."""
    stage = "dispatch_shipment"
    diagnostics: list[Diagnostic] = []
    if not isinstance(packing, Mapping):
        return _refusal(
            stage,
            [_diag("INVALID_PACKING", "packing must be a mapping", "packing")],
            dispatch={},
        )
    if packing.get("ok") is not True:
        diagnostics.append(_diag("INVALID_PACKING", "packing was not accepted", "packing"))
    order_id = _clean_text(packing.get("order_id"))
    packing_id = _clean_text(packing.get("packing_id"))
    reservation_id = _clean_text(packing.get("reservation_id"))
    if order_id is None:
        diagnostics.append(_diag("INVALID_PACKING", "packing needs an order_id", "order_id"))
    if packing_id is None:
        diagnostics.append(_diag("INVALID_PACKING", "packing needs a packing_id", "packing_id"))
    if reservation_id is None:
        diagnostics.append(_diag("INVALID_PACKING", "packing needs a reservation_id", "reservation_id"))
    packages = packing.get("packages")
    if not isinstance(packages, (list, tuple)) or not packages:
        diagnostics.append(_diag("INVALID_PACKING", "packing needs at least one package", "packages"))
    else:
        for index, package in enumerate(packages):
            field = f"packages[{index}]"
            if not isinstance(package, Mapping):
                diagnostics.append(_diag("INVALID_PACKING", "each package must be a mapping", field))
                continue
            if _clean_text(package.get("package_id")) is None:
                diagnostics.append(_diag("INVALID_PACKING", "package needs a package_id", f"{field}.package_id"))
            items = package.get("items")
            if not isinstance(items, (list, tuple)) or not items:
                diagnostics.append(_diag("INVALID_PACKING", "package needs at least one item", f"{field}.items"))
            weight = package.get("weight_grams")
            if not _is_int(weight) or weight <= 0:
                diagnostics.append(_diag("INVALID_PACKING", "package weight must be positive", f"{field}.weight_grams"))
    if not isinstance(carrier, str) or carrier not in CARRIERS:
        diagnostics.append(
            _diag(
                "UNKNOWN_CARRIER",
                f"carrier must be one of {sorted(CARRIERS)}",
                "carrier",
            )
        )
    if inventory is not None and not isinstance(inventory, InventoryStore):
        diagnostics.append(_diag("INVALID_INVENTORY", "inventory must be an InventoryStore", "inventory"))
    if diagnostics:
        return _refusal(stage, diagnostics, dispatch={})
    assert order_id is not None and packing_id is not None and reservation_id is not None

    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")], dispatch={})

    committed = False
    if inventory is not None:
        commit_result = inventory.commit(reservation_id)
        if not commit_result["ok"]:
            return _refusal(
                stage,
                [_diag("COMMIT_FAILED", str(commit_result.get("reason", "stock commit failed")), "reservation_id")],
                dispatch={},
            )
        committed = True

    tracking_id = "TRK-" + hashlib.sha256(
        f"dispatch:{order_id}:{packing_id}:{carrier}".encode("utf-8")
    ).hexdigest()[:12].upper()
    return {
        "ok": True,
        "stage": stage,
        "status": "dispatched",
        "order_id": order_id,
        "reservation_id": reservation_id,
        "packing_id": packing_id,
        "carrier": carrier,
        "carrier_code": CARRIERS[carrier],
        "tracking_id": tracking_id,
        "dispatched_at": moment.isoformat(),
        "package_count": len(packages),
        "total_weight_grams": sum(int(package["weight_grams"]) for package in packages),
        "committed": committed,
        "diagnostics": [],
    }


def fulfillment_report(
    runs: Sequence[Mapping[str, Any]],
    inventory: Mapping[str, Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """Aggregate pipeline runs and an optional inventory snapshot into a deterministic report."""
    stage = "fulfillment_report"
    diagnostics: list[Diagnostic] = []
    if not isinstance(runs, Sequence) or isinstance(runs, (str, bytes)):
        return _refusal(
            stage,
            [_diag("INVALID_RUNS", "runs must be a list or tuple of run records", "runs")],
            summary={},
            orders=[],
            inventory={},
        )
    inventory_snapshot: dict[str, Any] = {}
    if inventory is not None:
        if not isinstance(inventory, Mapping):
            diagnostics.append(_diag("INVALID_INVENTORY", "inventory must be a mapping snapshot", "inventory"))
        else:
            inventory_snapshot = copy.deepcopy(dict(inventory))
    normalized_runs: list[Mapping[str, Any]] = []
    for index, entry in enumerate(runs):
        if not isinstance(entry, Mapping):
            diagnostics.append(_diag("INVALID_RUN", "each run must be a mapping", f"runs[{index}]"))
            continue
        if entry.get("status") not in RUN_STATUSES:
            diagnostics.append(
                _diag("INVALID_RUN", "run status must be 'dispatched' or 'rejected'", f"runs[{index}].status")
            )
            continue
        normalized_runs.append(entry)
    if diagnostics:
        return _refusal(stage, diagnostics, summary={}, orders=[], inventory={})

    summary: dict[str, Any] = {
        "total_runs": 0,
        "dispatched": 0,
        "rejected": 0,
        "replayed": 0,
        "compensation_events": 0,
        "packages_dispatched": 0,
        "units_dispatched": 0,
        "failed_by_stage": {},
        "diagnostic_counts": {},
    }
    orders: list[dict[str, Any]] = []
    diagnostic_counts: dict[str, int] = {}
    failed_by_stage: dict[str, int] = {}
    for entry in normalized_runs:
        summary["total_runs"] += 1
        status = entry["status"]
        replayed = bool(entry.get("replayed", False))
        if replayed:
            summary["replayed"] += 1
        compensations = entry.get("compensations")
        if isinstance(compensations, Sequence) and not isinstance(compensations, (str, bytes)):
            summary["compensation_events"] += len(compensations)
        units = entry.get("units")
        unit_count = units if _is_int(units) and units >= 0 else 0
        packages = entry.get("package_count")
        package_count = packages if _is_int(packages) and packages >= 0 else 0
        failed_stage = entry.get("failed_stage")
        if status == "dispatched":
            summary["dispatched"] += 1
            if not replayed:
                summary["packages_dispatched"] += package_count
                summary["units_dispatched"] += unit_count
        else:
            summary["rejected"] += 1
            stage_name = failed_stage if isinstance(failed_stage, str) and failed_stage else "unspecified"
            failed_by_stage[stage_name] = failed_by_stage.get(stage_name, 0) + 1
            unit_count = 0
            package_count = 0
        entry_diagnostics = entry.get("diagnostics")
        if isinstance(entry_diagnostics, Sequence) and not isinstance(entry_diagnostics, (str, bytes)):
            for item in entry_diagnostics:
                if isinstance(item, Mapping) and isinstance(item.get("code"), str):
                    code = item["code"]
                    diagnostic_counts[code] = diagnostic_counts.get(code, 0) + 1
        orders.append(
            {
                "order_id": entry.get("order_id"),
                "status": status,
                "failed_stage": failed_stage if status == "rejected" else None,
                "replayed": replayed,
                "package_count": package_count,
                "units": unit_count,
            }
        )
    summary["failed_by_stage"] = {key: failed_by_stage[key] for key in sorted(failed_by_stage)}
    summary["diagnostic_counts"] = {key: diagnostic_counts[key] for key in sorted(diagnostic_counts)}
    return {
        "ok": True,
        "stage": stage,
        "status": "reported",
        "summary": summary,
        "orders": orders,
        "inventory": inventory_snapshot,
        "diagnostics": [],
    }


def _run_record(
    order_id: Any,
    status: str,
    failed_stage: str | None,
    reservation: Mapping[str, Any],
    packing: Mapping[str, Any],
    dispatch: Mapping[str, Any],
    compensations: Sequence[Mapping[str, Any]],
    replayed: bool = False,
) -> dict[str, Any]:
    diagnostics: list[dict[str, Any]] = []
    for stage_result in (reservation, packing, dispatch):
        raw = stage_result.get("diagnostics") if isinstance(stage_result, Mapping) else None
        if isinstance(raw, list):
            diagnostics.extend(copy.deepcopy(raw))
    units = 0
    package_count = 0
    if status == "dispatched":
        raw_units = reservation.get("total_units")
        units = raw_units if _is_int(raw_units) and raw_units >= 0 else 0
        raw_packages = packing.get("package_count")
        package_count = raw_packages if _is_int(raw_packages) and raw_packages >= 0 else 0
    return {
        "order_id": order_id,
        "status": status,
        "failed_stage": failed_stage,
        "replayed": replayed,
        "units": units,
        "package_count": package_count,
        "reservation": copy.deepcopy(dict(reservation)) if isinstance(reservation, Mapping) else {},
        "packing": copy.deepcopy(dict(packing)) if isinstance(packing, Mapping) else {},
        "dispatch": copy.deepcopy(dict(dispatch)) if isinstance(dispatch, Mapping) else {},
        "compensations": [copy.deepcopy(dict(item)) for item in compensations],
        "diagnostics": diagnostics,
    }


class FulfillmentPipelineSystem:
    """Composition root: wires the four parts, enforces order, and compensates failures."""

    RUN_PARTS = ("inventory", "packing", "dispatch")
    ALL_PARTS = ("inventory", "packing", "dispatch", "reporting")

    def __init__(
        self,
        inventory: InventoryStore | Mapping[str, Mapping[str, Any]] | None = None,
        clock: Clock | None = None,
        max_box_weight_grams: int = DEFAULT_MAX_BOX_WEIGHT_GRAMS,
    ) -> None:
        if isinstance(inventory, InventoryStore):
            self.inventory = inventory
        elif inventory is None or isinstance(inventory, Mapping):
            self.inventory = InventoryStore(inventory)
        else:
            raise FulfillmentError("inventory must be an InventoryStore or a mapping of sku specifications")
        if not _is_int(max_box_weight_grams) or max_box_weight_grams <= 0:
            raise FulfillmentError("max_box_weight_grams must be a positive integer")
        if clock is not None and not callable(clock):
            raise FulfillmentError("clock must be a zero-argument callable")
        self.clock = clock
        self.max_box_weight_grams = max_box_weight_grams
        self.modules: list[dict[str, Any]] = []
        self.runs: list[dict[str, Any]] = []
        self._shipped: dict[str, dict[str, Any]] = {}

    def install(self, name: str, fn: Callable[..., dict[str, Any]]) -> None:
        """Install one named part, rejecting duplicates and non-callables."""
        clean_name = _clean_text(name)
        if clean_name is None:
            raise FulfillmentError("module name must be a non-empty string")
        if not callable(fn):
            raise FulfillmentError(f"module {clean_name!r} is not callable")
        if any(module["name"] == clean_name for module in self.modules):
            raise FulfillmentError(f"module {clean_name!r} is already installed")
        self.modules.append({"name": clean_name, "fn": fn})

    def _installed(self) -> dict[str, Callable[..., dict[str, Any]]]:
        return {module["name"]: module["fn"] for module in self.modules}

    def _require(self, names: Sequence[str]) -> dict[str, Callable[..., dict[str, Any]]]:
        installed = self._installed()
        missing = [name for name in names if name not in installed]
        if missing:
            raise FulfillmentError(f"modules not installed: {', '.join(missing)}")
        return installed

    def validate_wiring(self) -> dict[str, Any]:
        """Report whether every declared part is installed in dependency order."""
        installed = self._installed()
        missing = [name for name in self.ALL_PARTS if name not in installed]
        return {
            "ok": not missing,
            "installed": [module["name"] for module in self.modules],
            "missing": missing,
            "parts": [copy.deepcopy(spec) for spec in PART_SPECS],
        }

    def run(self, order: Mapping[str, Any], carrier: str = "standard") -> dict[str, Any]:
        """Run reserve -> pack -> dispatch, compensating earlier work on later refusal."""
        installed = self._require(self.RUN_PARTS)
        incoming = copy.deepcopy(dict(order)) if isinstance(order, Mapping) else order
        raw_order_id = incoming.get("order_id") if isinstance(incoming, Mapping) else None
        order_id = _clean_text(raw_order_id)
        incoming_fingerprint = _incoming_fingerprint(incoming)
        if order_id is not None and order_id in self._shipped:
            shipped = self._shipped[order_id]
            if shipped["fingerprint"] == incoming_fingerprint:
                replay = copy.deepcopy(shipped["record"])
                replay["replayed"] = True
                self.runs.append(copy.deepcopy(replay))
                return copy.deepcopy(replay)
            refusal = _refusal(
                "reserve_inventory",
                [_diag("ORDER_CONFLICT", "order_id was already dispatched with different order content", "order_id")],
                reservation={},
            )
            record = _run_record(order_id, "rejected", "reserve_inventory", refusal, {}, {}, [])
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        reservation = installed["inventory"](incoming, inventory=self.inventory)
        if not reservation.get("ok"):
            record = _run_record(order_id, "rejected", "reserve_inventory", reservation, {}, {}, [])
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        packing = installed["packing"](reservation, max_box_weight_grams=self.max_box_weight_grams)
        if not packing.get("ok"):
            release = self.inventory.release(reservation["reservation_id"])
            compensation = {
                "type": "release_inventory",
                "ok": release["ok"],
                "reservation_id": reservation["reservation_id"],
            }
            record = _run_record(order_id, "rejected", "pack_shipment", reservation, packing, {}, [compensation])
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        dispatch = installed["dispatch"](
            packing,
            carrier=carrier,
            clock=self.clock,
            inventory=self.inventory,
        )
        if not dispatch.get("ok"):
            release = self.inventory.release(reservation["reservation_id"])
            compensations = [
                {"type": "cancel_packing", "ok": True, "packing_id": packing["packing_id"]},
                {
                    "type": "release_inventory",
                    "ok": release["ok"],
                    "reservation_id": reservation["reservation_id"],
                },
            ]
            record = _run_record(order_id, "rejected", "dispatch_shipment", reservation, packing, dispatch, compensations)
            self.runs.append(copy.deepcopy(record))
            return copy.deepcopy(record)

        record = _run_record(order_id, "dispatched", None, reservation, packing, dispatch, [])
        self.runs.append(copy.deepcopy(record))
        fingerprint = reservation.get("fingerprint")
        if order_id is not None and isinstance(fingerprint, str):
            self._shipped[order_id] = {"fingerprint": fingerprint, "record": copy.deepcopy(record)}
        return copy.deepcopy(record)

    def report(self) -> dict[str, Any]:
        """Run the installed reporting part over recorded runs and the live inventory snapshot."""
        installed = self._require(("reporting",))
        return installed["reporting"](self.runs, inventory=self.inventory.snapshot())


def describe_parts() -> list[dict[str, Any]]:
    """Return defensive copies of the declared part wiring in dependency order."""
    return [copy.deepcopy(spec) for spec in PART_SPECS]


def build_fulfillment_system(
    inventory: InventoryStore | Mapping[str, Mapping[str, Any]] | None = None,
    clock: Clock | None = None,
    max_box_weight_grams: int = DEFAULT_MAX_BOX_WEIGHT_GRAMS,
) -> FulfillmentPipelineSystem:
    """Build the canonical system with all four parts installed."""
    system = FulfillmentPipelineSystem(
        inventory=inventory,
        clock=clock,
        max_box_weight_grams=max_box_weight_grams,
    )
    system.install("inventory", reserve_inventory)
    system.install("packing", pack_shipment)
    system.install("dispatch", dispatch_shipment)
    system.install("reporting", fulfillment_report)
    return system
```

## Tests

### Input

```yaml
order_id: ORD-1001
destination: DE-BERLIN
lines:
  - sku: SKU-1
    quantity: 2
  - sku: SKU-2
    quantity: 1
inventory:
  SKU-1:
    on_hand: 10
    weight_grams: 400
  SKU-2:
    on_hand: 5
    weight_grams: 9000
```

### Expected

```yaml
status: dispatched
failed_stage: null
units: 3
package_count: 1
```

```python
from datetime import datetime, timedelta, timezone

NOW = datetime(2026, 3, 1, 12, 0, tzinfo=timezone.utc)


class FakeClock:
    def __init__(self, moment):
        self.moment = moment

    def __call__(self):
        return self.moment

    def advance(self, **kwargs):
        self.moment = self.moment + timedelta(**kwargs)


def _inventory():
    return {
        "SKU-1": {"on_hand": 10, "weight_grams": 400},
        "SKU-2": {"on_hand": 5, "weight_grams": 9000},
    }


def _order(**overrides):
    order = {
        "order_id": "ORD-1001",
        "destination": "DE-BERLIN",
        "lines": [
            {"sku": "SKU-1", "quantity": 2},
            {"sku": "SKU-2", "quantity": 1},
        ],
    }
    order.update(overrides)
    return order


def test_happy_path_dispatches_and_commits_stock():
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    result = system.run(_order())
    assert result["status"] == "dispatched"
    assert result["failed_stage"] is None
    assert result["reservation"]["stage"] == "reserve_inventory"
    assert result["packing"]["stage"] == "pack_shipment"
    assert result["dispatch"]["stage"] == "dispatch_shipment"
    assert result["dispatch"]["tracking_id"].startswith("TRK-")
    assert result["dispatch"]["dispatched_at"] == "2026-03-01T12:00:00+00:00"
    assert result["dispatch"]["carrier_code"] == "STD"
    assert result["units"] == 3
    assert result["package_count"] == 1
    assert result["replayed"] is False
    snapshot = system.inventory.snapshot()
    assert snapshot["SKU-1"] == {"on_hand": 8, "reserved": 0, "weight_grams": 400}
    assert snapshot["SKU-2"] == {"on_hand": 4, "reserved": 0, "weight_grams": 9000}
    reservation = system.inventory.reservation_for_order("ORD-1001")
    assert reservation["status"] == "committed"


def test_parts_are_declared_in_dependency_order_and_wiring_is_checked():
    parts = describe_parts()
    assert [part["name"] for part in parts] == ["inventory", "packing", "dispatch", "reporting"]
    assert [part["capability"] for part in parts] == [
        "reserve_inventory",
        "pack_shipment",
        "dispatch_shipment",
        "fulfillment_report",
    ]
    assert parts[1]["requires"] == ("inventory",)
    assert parts[3]["requires"] == ("dispatch",)
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    wiring = system.validate_wiring()
    assert wiring["ok"] is True
    assert wiring["installed"] == ["inventory", "packing", "dispatch", "reporting"]
    assert wiring["missing"] == []

    partial = FulfillmentPipelineSystem(_inventory(), clock=FakeClock(NOW))
    partial.install("inventory", reserve_inventory)
    assert partial.validate_wiring()["missing"] == ["packing", "dispatch", "reporting"]
    try:
        partial.run(_order())
    except FulfillmentError as exc:
        assert "packing" in str(exc)
    else:
        raise AssertionError("expected FulfillmentError for missing packing part")
    for name, fn in (("inventory", reserve_inventory), ("bad-name", "not callable"), ("", reserve_inventory)):
        try:
            partial.install(name, fn)
        except FulfillmentError:
            continue
        raise AssertionError(f"expected FulfillmentError for {name!r}")


def test_reserve_is_idempotent_and_detects_conflicts():
    store = InventoryStore(_inventory())
    first = reserve_inventory(_order(), store)
    assert first["ok"] is True and first["status"] == "reserved"
    second = reserve_inventory(_order(), store)
    assert second["ok"] is True and second["status"] == "already_reserved"
    assert second["reservation_id"] == first["reservation_id"]
    assert store.snapshot()["SKU-1"]["reserved"] == 2
    conflict = reserve_inventory(_order(lines=[{"sku": "SKU-1", "quantity": 1}]), store)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "RESERVATION_CONFLICT"
    assert store.snapshot()["SKU-1"]["reserved"] == 2


def test_reserve_rejects_invalid_orders_without_holding_stock():
    store = InventoryStore(_inventory())
    assert reserve_inventory("not a mapping", store)["diagnostics"][0]["code"] == "INVALID_ORDER"
    cases = (
        (_order(order_id=""), "INVALID_ORDER_ID"),
        (_order(destination="  "), "INVALID_DESTINATION"),
        (_order(lines=[]), "INVALID_LINES"),
        (_order(lines=["SKU-1"]), "INVALID_LINE"),
        (_order(lines=[{"sku": "", "quantity": 1}]), "INVALID_LINE"),
        (_order(lines=[{"sku": "SKU-1", "quantity": 0}]), "INVALID_QUANTITY"),
        (_order(lines=[{"sku": "SKU-1", "quantity": True}]), "INVALID_QUANTITY"),
        (_order(lines=[{"sku": "SKU-1", "quantity": 1}, {"sku": "SKU-1", "quantity": 2}]), "DUPLICATE_LINE"),
    )
    for order, expected in cases:
        result = reserve_inventory(order, store)
        assert result["ok"] is False
        assert expected in {item["code"] for item in result["diagnostics"]}
    snapshot = store.snapshot()
    assert snapshot["SKU-1"]["reserved"] == 0 and snapshot["SKU-2"]["reserved"] == 0
    assert store.reservation_for_order("ORD-1001") is None


def test_reserve_reports_unknown_sku_and_insufficient_stock_atomically():
    store = InventoryStore(_inventory())
    order = _order(
        lines=[
            {"sku": "SKU-1", "quantity": 2},
            {"sku": "SKU-2", "quantity": 9},
            {"sku": "SKU-9", "quantity": 1},
        ]
    )
    result = reserve_inventory(order, store)
    codes = {item["code"] for item in result["diagnostics"]}
    assert result["ok"] is False
    assert codes == {"INSUFFICIENT_STOCK", "UNKNOWN_SKU"}
    snapshot = store.snapshot()
    assert snapshot["SKU-1"]["reserved"] == 0
    assert snapshot["SKU-2"]["reserved"] == 0
    rejected_store = reserve_inventory(_order(), "not a store")
    assert rejected_store["diagnostics"][0]["code"] == "INVALID_INVENTORY"


def test_pack_splits_into_deterministic_boxes():
    store = InventoryStore(
        {
            "A": {"on_hand": 1, "weight_grams": 6000},
            "B": {"on_hand": 1, "weight_grams": 6000},
            "C": {"on_hand": 1, "weight_grams": 4000},
        }
    )
    order = {
        "order_id": "ORD-2001",
        "destination": "FR-PARIS",
        "lines": [
            {"sku": "C", "quantity": 1},
            {"sku": "B", "quantity": 1},
            {"sku": "A", "quantity": 1},
        ],
    }
    reservation = reserve_inventory(order, store)
    first = pack_shipment(reservation, 10000)
    assert first["ok"] is True
    assert first["package_count"] == 2
    assert first["total_weight_grams"] == 16000
    assert first["packing_id"].startswith("PAK-")
    for package in first["packages"]:
        assert package["weight_grams"] <= 10000
        assert package["package_id"].startswith("PKG-")
    skus = [[item["sku"] for item in package["items"]] for package in first["packages"]]
    assert skus == [["A", "C"], ["B"]]
    second = pack_shipment(reservation, 10000)
    assert first == second


def test_pack_rejects_overweight_items_and_malformed_inputs():
    store = InventoryStore({"HEAVY": {"on_hand": 2, "weight_grams": 20000}})
    order = {"order_id": "ORD-2002", "destination": "US-NYC", "lines": [{"sku": "HEAVY", "quantity": 1}]}
    reservation = reserve_inventory(order, store)
    heavy = pack_shipment(reservation, 15000)
    assert heavy["ok"] is False
    assert heavy["diagnostics"][0]["code"] == "ITEM_TOO_HEAVY"
    assert pack_shipment(reservation, 0)["diagnostics"][-1]["code"] == "INVALID_BOX_LIMIT"
    assert pack_shipment("nope")["diagnostics"][0]["code"] == "INVALID_RESERVATION"
    refused = pack_shipment({"ok": False, "order_id": "X", "reservation_id": "Y", "lines": []})
    codes = {item["code"] for item in refused["diagnostics"]}
    assert {"INVALID_RESERVATION", "EMPTY_PACKING"} <= codes
    bad_line = pack_shipment(
        {"ok": True, "order_id": "X", "reservation_id": "Y", "lines": [{"sku": "A", "quantity": 1, "weight_grams": 0}]}
    )
    assert bad_line["diagnostics"][0]["code"] == "INVALID_RESERVATION_LINE"


def test_dispatch_failures_do_not_commit_stock():
    store = InventoryStore(_inventory())
    reservation = reserve_inventory(_order(), store)
    packing = pack_shipment(reservation)
    unknown = dispatch_shipment(packing, carrier="drone", clock=FakeClock(NOW), inventory=store)
    assert unknown["ok"] is False
    assert unknown["diagnostics"][0]["code"] == "UNKNOWN_CARRIER"

    def broken_clock():
        raise RuntimeError("clock offline")

    clock_error = dispatch_shipment(packing, carrier="standard", clock=broken_clock, inventory=store)
    assert clock_error["diagnostics"][0]["code"] == "CLOCK_ERROR"
    bad_clock = dispatch_shipment(packing, carrier="standard", clock=lambda: "noon", inventory=store)
    assert bad_clock["diagnostics"][0]["code"] == "INVALID_CLOCK"
    malformed = dispatch_shipment({}, carrier="standard", clock=FakeClock(NOW), inventory=store)
    assert malformed["diagnostics"][0]["code"] == "INVALID_PACKING"
    bad_inventory = dispatch_shipment(packing, carrier="standard", clock=FakeClock(NOW), inventory="store")
    assert bad_inventory["diagnostics"][0]["code"] == "INVALID_INVENTORY"
    snapshot = store.snapshot()
    assert snapshot["SKU-1"]["on_hand"] == 10 and snapshot["SKU-1"]["reserved"] == 2
    assert store.reservation(reservation["reservation_id"])["status"] == "reserved"


def test_dispatch_commits_once_and_accepts_naive_clock():
    store = InventoryStore(_inventory())
    reservation = reserve_inventory(_order(), store)
    packing = pack_shipment(reservation)
    clock = lambda: datetime(2026, 3, 1, 12, 0)
    first = dispatch_shipment(packing, carrier="express", clock=clock, inventory=store)
    assert first["ok"] is True
    assert first["carrier_code"] == "EXP"
    assert first["dispatched_at"] == "2026-03-01T12:00:00+00:00"
    assert first["committed"] is True
    snapshot = store.snapshot()
    assert snapshot["SKU-1"] == {"on_hand": 8, "reserved": 0, "weight_grams": 400}
    second = dispatch_shipment(packing, carrier="express", clock=clock, inventory=store)
    assert second["ok"] is True
    assert second["tracking_id"] == first["tracking_id"]
    assert store.snapshot() == snapshot


def test_packing_failure_releases_reservation():
    inventory = {"HEAVY": {"on_hand": 2, "weight_grams": 20000}}
    system = build_fulfillment_system(inventory, clock=FakeClock(NOW))
    order = {"order_id": "ORD-3001", "destination": "US-NYC", "lines": [{"sku": "HEAVY", "quantity": 1}]}
    result = system.run(order)
    assert result["status"] == "rejected"
    assert result["failed_stage"] == "pack_shipment"
    assert [item["type"] for item in result["compensations"]] == ["release_inventory"]
    assert result["compensations"][0]["ok"] is True
    assert "ITEM_TOO_HEAVY" in {item["code"] for item in result["diagnostics"]}
    snapshot = system.inventory.snapshot()
    assert snapshot["HEAVY"] == {"on_hand": 2, "reserved": 0, "weight_grams": 20000}
    assert system.inventory.reservation_for_order("ORD-3001")["status"] == "released"


def test_dispatch_failure_compensates_in_reverse_order_and_allows_retry():
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    failed = system.run(_order(), carrier="drone")
    assert failed["status"] == "rejected"
    assert failed["failed_stage"] == "dispatch_shipment"
    assert [item["type"] for item in failed["compensations"]] == ["cancel_packing", "release_inventory"]
    assert all(item["ok"] for item in failed["compensations"])
    snapshot = system.inventory.snapshot()
    assert snapshot["SKU-1"]["on_hand"] == 10 and snapshot["SKU-1"]["reserved"] == 0
    assert system.inventory.reservation_for_order("ORD-1001")["status"] == "released"
    retried = system.run(_order(), carrier="standard")
    assert retried["status"] == "dispatched"
    assert retried["replayed"] is False
    assert system.inventory.snapshot()["SKU-1"]["on_hand"] == 8


def test_system_replay_is_idempotent_and_conflicts_are_rejected():
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    first = system.run(_order())
    second = system.run(_order())
    assert second["status"] == "dispatched"
    assert second["replayed"] is True
    assert second["dispatch"]["tracking_id"] == first["dispatch"]["tracking_id"]
    assert second["reservation"]["reservation_id"] == first["reservation"]["reservation_id"]
    assert system.inventory.snapshot()["SKU-1"]["on_hand"] == 8
    assert len(system.runs) == 2
    conflict = system.run(_order(lines=[{"sku": "SKU-1", "quantity": 1}]))
    assert conflict["status"] == "rejected"
    assert conflict["failed_stage"] == "reserve_inventory"
    assert conflict["diagnostics"][0]["code"] == "ORDER_CONFLICT"
    assert conflict["replayed"] is False
    assert system.inventory.snapshot()["SKU-1"]["on_hand"] == 8


def test_report_aggregates_runs_and_excludes_replayed_duplicates():
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    success = system.run(_order())
    replay = system.run(_order())
    heavy_system = build_fulfillment_system({"HEAVY": {"on_hand": 2, "weight_grams": 20000}}, clock=FakeClock(NOW))
    rejected = heavy_system.run(
        {"order_id": "ORD-3001", "destination": "US-NYC", "lines": [{"sku": "HEAVY", "quantity": 1}]}
    )
    report = fulfillment_report([success, rejected, replay], inventory=system.inventory.snapshot())
    assert report["ok"] is True
    summary = report["summary"]
    assert summary["total_runs"] == 3
    assert summary["dispatched"] == 2
    assert summary["rejected"] == 1
    assert summary["replayed"] == 1
    assert summary["compensation_events"] == 1
    assert summary["packages_dispatched"] == 1
    assert summary["units_dispatched"] == 3
    assert summary["failed_by_stage"] == {"pack_shipment": 1}
    assert summary["diagnostic_counts"] == {"ITEM_TOO_HEAVY": 1}
    assert len(report["orders"]) == 3
    assert report["inventory"]["SKU-1"]["on_hand"] == 8
    system_report = system.report()
    assert system_report["summary"]["total_runs"] == 2
    assert system_report["summary"]["units_dispatched"] == 3
    assert system_report["inventory"] == system.inventory.snapshot()


def test_report_rejects_invalid_inputs_and_handles_empty_runs():
    assert fulfillment_report("runs")["diagnostics"][0]["code"] == "INVALID_RUNS"
    assert fulfillment_report([1])["diagnostics"][0]["code"] == "INVALID_RUN"
    assert fulfillment_report([{"status": "mystery"}])["diagnostics"][0]["code"] == "INVALID_RUN"
    assert fulfillment_report([], inventory=5)["diagnostics"][0]["code"] == "INVALID_INVENTORY"
    empty = fulfillment_report([])
    assert empty["ok"] is True
    assert empty["summary"]["total_runs"] == 0
    assert empty["summary"]["failed_by_stage"] == {}


def test_release_and_commit_are_idempotent_and_guarded():
    store = InventoryStore(_inventory())
    first = reserve_inventory(_order(), store)
    reservation_id = first["reservation_id"]
    released = store.release(reservation_id)
    assert released["ok"] is True and released["status"] == "released" and released["released_units"] == 3
    again = store.release(reservation_id)
    assert again["ok"] is True and again["status"] == "already_released"
    assert store.commit(reservation_id)["ok"] is False
    retry = reserve_inventory(_order(), store)
    assert retry["ok"] is True and retry["status"] == "reserved"
    committed = store.commit(reservation_id)
    assert committed["ok"] is True and committed["status"] == "committed" and committed["committed_units"] == 3
    repeated = store.commit(reservation_id)
    assert repeated["ok"] is True and repeated["status"] == "already_committed"
    assert store.release(reservation_id)["ok"] is False
    assert store.release("RSV-MISSING")["ok"] is False
    assert store.commit("RSV-MISSING")["ok"] is False
    assert reserve_inventory(_order(), store)["status"] == "already_reserved"


def test_constructor_and_inventory_validation():
    bad_specs = (
        {"SKU-1": {"on_hand": -1, "weight_grams": 100}},
        {"SKU-1": {"on_hand": 1, "weight_grams": 0}},
        {"SKU-1": {"on_hand": True, "weight_grams": 100}},
        {"": {"on_hand": 1, "weight_grams": 100}},
    )
    for spec in bad_specs:
        try:
            InventoryStore(spec)
        except FulfillmentError:
            continue
        raise AssertionError(f"expected FulfillmentError for {spec}")
    for kwargs in (
        {"max_box_weight_grams": 0},
        {"max_box_weight_grams": True},
        {"clock": 5},
        {"inventory": "nope"},
    ):
        try:
            FulfillmentPipelineSystem(**kwargs)
        except FulfillmentError:
            continue
        raise AssertionError(f"expected FulfillmentError for {kwargs}")


def test_results_are_defensive_copies_and_inputs_are_not_mutated():
    system = build_fulfillment_system(_inventory(), clock=FakeClock(NOW))
    order = _order()
    original = str(order)
    result = system.run(order)
    assert str(order) == original
    result["reservation"]["lines"][0]["quantity"] = 999
    result["dispatch"]["tracking_id"] = "TAMPERED"
    fresh = system.report()
    assert fresh["orders"][0]["units"] == 3
    assert system._shipped["ORD-1001"]["record"]["dispatch"]["tracking_id"].startswith("TRK-")
    parts = describe_parts()
    parts[0]["name"] = "mutated"
    assert describe_parts()[0]["name"] == "inventory"
```

## Examples

```python
# Example 1: happy path with an injected deterministic clock.
from datetime import datetime, timezone

fixed_clock = lambda: datetime(2026, 3, 1, 12, 0, tzinfo=timezone.utc)
system = build_fulfillment_system(
    {
        "SKU-1": {"on_hand": 10, "weight_grams": 400},
        "SKU-2": {"on_hand": 5, "weight_grams": 9000},
    },
    clock=fixed_clock,
)
order = {
    "order_id": "ORD-1001",
    "destination": "DE-BERLIN",
    "lines": [{"sku": "SKU-1", "quantity": 2}, {"sku": "SKU-2", "quantity": 1}],
}
result = system.run(order)
print(result["status"], result["dispatch"]["tracking_id"], result["package_count"])
print(system.inventory.snapshot())

# Example 2: packing failure compensates the reservation.
heavy_store = {"HEAVY": {"on_hand": 2, "weight_grams": 20000}}
heavy_system = build_fulfillment_system(heavy_store, clock=fixed_clock)
overweight = heavy_system.run(
    {"order_id": "ORD-3001", "destination": "US-NYC", "lines": [{"sku": "HEAVY", "quantity": 1}]}
)
print(overweight["status"], overweight["failed_stage"])
print([item["type"] for item in overweight["compensations"]])
print(heavy_system.inventory.snapshot())

# Example 3: dispatch failure rolls back packing and inventory, then a retry succeeds.
retry_system = build_fulfillment_system(
    {
        "SKU-1": {"on_hand": 10, "weight_grams": 400},
        "SKU-2": {"on_hand": 5, "weight_grams": 9000},
    },
    clock=fixed_clock,
)
failed = retry_system.run(order, carrier="drone")
print(failed["status"], failed["failed_stage"], [item["type"] for item in failed["compensations"]])
retried = retry_system.run(order, carrier="express")
print(retried["status"], retried["dispatch"]["carrier_code"], retried["dispatch"]["tracking_id"])

# Example 4: replay is idempotent and the report excludes duplicate work.
replay = retry_system.run(order, carrier="express")
print(replay["replayed"], replay["status"], retry_system.inventory.snapshot()["SKU-1"])
report = retry_system.report()
print(report["summary"])
```

## Conformance

- [ ] Frontmatter preserves id `example-fulfillment-system`, name `Fulfillment Pipeline System`, type `system`,
      version `2.0.0`, author, MIT license, Python `>=3.12`, tags, empty dependencies, the four capabilities,
      and filesystem read permission.
- [ ] `reserve_inventory` validates every field, rejects duplicates, holds atomically, is idempotent by order content, and detects conflicting content.
- [ ] `pack_shipment` produces deterministic first-fit-decreasing packages within the box limit and refuses overweight lines and malformed reservations.
- [ ] `dispatch_shipment` validates carrier and clock before committing stock and returns a deterministic tracking id and ISO timestamp.
- [ ] Packing and dispatch failures record reverse-order compensations and restore available stock.
- [ ] Replaying a dispatched order returns `replayed = true` without double stock decrement; conflicting content returns `ORDER_CONFLICT`.
- [ ] `fulfillment_report` aggregates runs deterministically and excludes replayed dispatches from unit and package totals.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Malformed order | Not a mapping or bad id, destination, or lines | `INVALID_ORDER`, `INVALID_ORDER_ID`, `INVALID_DESTINATION`, `INVALID_LINES` | Fix payload |
| Bad order line | Malformed line or non-positive quantity | `INVALID_LINE`, `INVALID_QUANTITY` | Fix line values |
| Duplicate SKU line | Same SKU appears twice in one order | `DUPLICATE_LINE` | Aggregate quantities into one line |
| Unknown SKU | SKU is not registered in the store | `UNKNOWN_SKU` | Register the SKU or correct the order |
| Insufficient stock | Requested quantity exceeds `on_hand - reserved` | `INSUFFICIENT_STOCK` | Replenish or reduce quantity |
| Reservation conflict | Same order id submitted with different content | `RESERVATION_CONFLICT` | Use a new order id for different content |
| Bad box limit | Limit is zero, negative, or boolean | `INVALID_BOX_LIMIT` | Pass a positive integer |
| Overweight line | Single line exceeds the box limit | `ITEM_TOO_HEAVY` | Raise the limit or split the order |
| Unknown carrier | Carrier is not standard, express, or freight | `UNKNOWN_CARRIER` | Use an allowed carrier |
| Clock failure | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return an aware `datetime` |
| Commit failure | Dispatch targets a released reservation | `COMMIT_FAILED` | Retry with a fresh reservation |
| Replay conflict | Same order id dispatched earlier with different content | `ORDER_CONFLICT` | Use a new order id |
| Bad report input | Runs not a sequence or invalid run status | `INVALID_RUNS`, `INVALID_RUN`, `INVALID_INVENTORY` | Pass system run records and a mapping snapshot |

## Quick Reference

| Task | Function or Class |
|------|-------------------|
| Reserve stock | `reserve_inventory(order, inventory)` |
| Pack a reservation | `pack_shipment(reservation, max_box_weight_grams=15000)` |
| Dispatch a packing | `dispatch_shipment(packing, *, carrier="standard", clock=None, inventory=None)` |
| Build a report | `fulfillment_report(runs, inventory=None)` |
| Build the wired system | `build_fulfillment_system(inventory=None, clock=None, max_box_weight_grams=15000)` |
| Run the pipeline | `FulfillmentPipelineSystem.run(order, carrier="standard")` |
| Inspect wiring | `describe_parts()`, `system.validate_wiring()`, `PART_SPECS` |
| In-memory stock | `InventoryStore`, `snapshot()`, `reservation()`, `release()`, `commit()` |
| Constants | `CARRIERS`, `DEFAULT_MAX_BOX_WEIGHT_GRAMS` |
| Diagnostics | `Diagnostic.as_dict()`, `FulfillmentError` |

## Related Modules

- [Order Processing System](system.mam) shows the smaller validate-charge-fulfil composition this pipeline generalizes.
- [Billing and Invoice System](billing-system.mam) shares the idempotency, injected-clock, and structured-diagnostic patterns.
- [Approval Workflow System](approval-system.mam) applies the same explicit part wiring with SLA timers and audit entries.
- [Notification Dispatch System](notification-system.mam) applies deterministic retries and deduplication to outbound messages.

## References

- [MAM Specification](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [System Example](../../system.mam)
- Python `hashlib`, `json`, and `dataclasses` standard library documentation
