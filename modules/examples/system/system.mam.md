---
# MAM Metadata
id: examples-system
name: System System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five system modules - order processing, fulfillment, billing,
  approval, and notification - into one validated order lifecycle with registry
  metadata, deterministic graph checks, inventory reporting, and an end-to-end
  demo covering charges, approvals, shipment, invoices, refunds, and delivery.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - orders
  - composition

dependencies:
  - name: example-system
    version: ">=2.0.0"
  - name: example-fulfillment-system
    version: ">=2.0.0"
  - name: example-billing-system
    version: ">=2.0.0"
  - name: example-approval-system
    version: ">=2.0.0"
  - name: example-notification-system
    version: ">=2.0.0"

capabilities:
  - compose
  - inventory
  - orchestrate
  - validate

permissions:
  filesystem:
    - read
---

# System System

## Purpose

The System System is the composition root for the `system` example folder. It wires five
independently useful systems into one deterministic order lifecycle: Order Processing validates
and charges an order, Approval authorizes it through threshold-selected stages, Fulfillment
reserves stock, packs boxes, and dispatches a carrier shipment, Billing issues an integer-cent
invoice with payment and refund ledger entries, and Notification renders, routes, and delivers
the customer update.

The system validates the declared registry before doing work: unique module ids, unique
capability ownership, required contracts, guarantees, requirements, known dependencies, and an
acyclic composition graph. It then exposes structured `validate`, `inventory`, and `demo` modes
through `run_system(...)`, preserves a trace of every capability invoked, compensates failed
fulfillment work, and returns deterministic structured results without network or filesystem
side effects.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `order`, `preferences`, `refund_cents`, `carrier`, `simulate_escalation` |
| order | object | No | Order overrides merged over the deterministic demo order |
| preferences | object | No | Recipient channel opt-in flags for notification routing |
| refund_cents | integer | No | Non-negative goodwill refund in cents; `0` skips the refund; defaults to `5000` |
| carrier | string | No | `standard`, `express`, or `freight`; defaults to `standard` |
| simulate_escalation | boolean | No | Advance the injected clock past the first SLA to exercise escalation; defaults to `true` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok` on success, `rejected` for a lifecycle refusal, or `error` for invalid input |
| mode | string | Requested execution mode |
| modules | list | Declared module ids in registry order |
| order | list | Deterministic dependency-respecting module order |
| capabilities | list | Sorted union of module and system capabilities |
| edges | list | Directed composition edges between modules |
| dependencies | object | Declared requirements per module |
| diagnostics | list | Structured validation diagnostics |
| errors | list | Formatted error strings, empty when healthy |
| warnings | list | Formatted warning strings, empty when healthy |
| inventory | object | Module, guarantee, requirement, and capability ownership inventory |
| result | object | Demo lifecycle outcome with stages, reports, trace, and diagnostics |
| trace | list | Ordered capability invocations recorded during demo execution |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-system` | Order Processing System | Order validation, charge capture, fulfillment orchestration | `validate_order`, `charge_order`, `fulfil_order`, `orchestrate` |
| `example-fulfillment-system` | Fulfillment Pipeline System | Atomic reservations, packing, dispatch, compensation | `reserve_inventory`, `pack_shipment`, `dispatch_shipment`, `fulfillment_report` |
| `example-billing-system` | Billing and Invoice System | Integer-cent invoices, payments, refunds, ledger | `calculate_invoice`, `apply_payment`, `issue_refund`, `billing_report` |
| `example-approval-system` | Approval Workflow System | Threshold stages, role decisions, SLA escalation, audit | `submit_request`, `decide_request`, `escalate_request`, `approval_report` |
| `example-notification-system` | Notification Dispatch System | Safe templates, routing, delivery, dedup | `compose_message`, `route_notification`, `deliver_notification`, `notification_report` |

## Capabilities

### compose

Assemble the five module descriptors with contracts, guarantees, requirements, inputs, outputs,
and explicit composition edges in a deterministic dependency-respecting order.

### inventory

Report module metadata, guarantees, requirements, capability ownership, dependency edges, and
aggregate counts as a structured inventory.

### orchestrate

Run a deterministic end-to-end order lifecycle across all five modules: validate, charge,
approve with escalation, reserve, pack, dispatch, invoice, pay, refund, notify, and report,
stopping at the first refusal with reverse-order fulfillment compensation.

### validate

Check the registry and graph for duplicate ids, duplicate local capabilities, ownership
conflicts, empty fields, unknown or self requirements, dangling, self, or duplicate edges, and
cycles without executing orders.

## Rules

- Every module id must be unique and non-empty; every capability has exactly one owner.
- Every module must declare a contract, inputs, outputs, guarantees, and requirements.
- Composition edges must reference declared module ids and form an acyclic deterministic chain.
- All monetary values are integer cents; basis-point rounding is half-up integer arithmetic.
- The order total must be positive, within the credit limit, and captured before fulfilment.
- Approval must complete before stock is reserved; dispatch must precede notification.
- Failed packing releases the reservation; failed dispatch cancels packing and releases stock.
- Every timestamp comes from the injected deterministic clock; no wall clock is read.
- Invalid modes, payloads, or orders return structured diagnostics, never partial success.
- Every mode is offline, pure in-memory, and free of network or filesystem side effects.

## Workflow

```mermaid
flowchart LR
    Order[Order Processing] --> Approval[Approval Workflow]
    Approval --> Fulfil[Fulfillment Pipeline]
    Fulfil --> Billing[Billing and Invoice]
    Billing --> Notify[Notification Dispatch]
    Notify --> Reports[System Reports]
    Fulfil -->|refusal| Comp[Reverse Compensation]
```

## Python

```python
"""System System: deterministic five-module order lifecycle composition root."""
from __future__ import annotations

import copy
import hashlib
import json
import re
import string
from collections import deque
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
MODULE_SOURCE = "examples-system"
DEFAULT_NOW = datetime(2026, 7, 1, 9, 0, tzinfo=timezone.utc)
MAX_CAPTURE_CENTS = 90_000
CARRIERS: dict[str, str] = {"standard": "STD", "express": "EXP", "freight": "FRT"}
CHANNELS = ("email", "sms", "push")
CATEGORY_CHANNELS: dict[str, tuple[str, ...]] = {
    "security": ("email", "push"),
    "transactional": ("email",),
    "marketing": ("email", "sms", "push"),
    "reminder": ("sms", "push"),
}
CATEGORY_OPT_IN: dict[str, tuple[str, ...]] = {
    "security": ("email", "push"),
    "transactional": ("email",),
    "marketing": ("sms",),
    "reminder": ("push",),
}
PLACEHOLDER_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
DEFAULT_ORDER: dict[str, Any] = {
    "order_id": "ORD-2001",
    "customer": "acme",
    "card_last4": "4242",
    "destination": "DE-BERLIN",
    "items": [{"sku": "SKU-1", "quantity": 5, "unit_price_cents": 15_000}],
}


class SystemError(ValueError):
    """Raised when system input, wiring, or a mode violates the contract."""


@dataclass(frozen=True)
class Diagnostic:
    """Structured validation diagnostic."""

    severity: str
    code: str
    message: str
    source: str = MODULE_SOURCE

    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"

    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code,
                "message": self.message, "source": self.source}


@dataclass(frozen=True)
class ModuleSpec:
    """Static descriptor with contract, guarantees, requirements, and wiring metadata."""

    id: str
    name: str
    contract: str
    capabilities: tuple[str, ...]
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    requires: tuple[str, ...] = ()
    guarantees: tuple[str, ...] = ()
    requirements: tuple[str, ...] = ()
    version: str = "2.0.0"


MODULE_SPECS: tuple[ModuleSpec, ...] = (
    ModuleSpec(
        id="example-system",
        name="Order Processing System",
        contract="Order validation, consumer charge capture, fulfilment orchestration, and lifecycle trace",
        capabilities=("validate_order", "charge_order", "fulfil_order", "orchestrate"),
        inputs=("order_id", "customer", "destination", "items", "credit_limit", "card_last4"),
        outputs=("status", "total_cents", "capture_id", "shipment", "trace"),
        guarantees=(
            "Validation runs before charging and fulfilment",
            "Totals use integer cents only and never accept floats",
            "A refusal names the first refusing stage and stops later stages",
            "Capture and shipment identifiers are deterministic hashes",
        ),
        requirements=(
            "order_id, customer, and destination must be non-empty strings",
            "items must be non-empty with positive integer quantities and prices",
            "card_last4 must contain exactly four digits",
        ),
    ),
    ModuleSpec(
        id="example-fulfillment-system",
        name="Fulfillment Pipeline System",
        contract="Atomic inventory reservation, deterministic first-fit packing, carrier dispatch, and compensation",
        capabilities=("reserve_inventory", "pack_shipment", "dispatch_shipment", "fulfillment_report"),
        inputs=("order_id", "destination", "lines", "inventory", "carrier", "max_box_weight_grams"),
        outputs=("reservation", "packing", "dispatch", "shipment", "compensations", "summary"),
        requires=("example-system",),
        guarantees=(
            "Reservations hold every line atomically or none at all",
            "Packing is deterministic first-fit decreasing within the weight limit",
            "Packing failure releases stock; dispatch failure cancels packing and releases stock",
            "Replayed orders return stored reservations without double-decrementing stock",
        ),
        requirements=(
            "lines must be unique non-empty SKUs with positive integer quantities",
            "carrier must be standard, express, or freight",
            "inventory must hold non-negative on-hand stock and positive weights",
        ),
    ),
    ModuleSpec(
        id="example-billing-system",
        name="Billing and Invoice System",
        contract="Integer-cent invoice math, payment capture, capped refunds, and append-only ledger reporting",
        capabilities=("calculate_invoice", "apply_payment", "issue_refund", "billing_report"),
        inputs=("invoice_id", "customer", "lines", "discount_bps", "tax_rate_bps", "currency"),
        outputs=("invoice", "payment", "refund", "summary", "entries"),
        requires=("example-fulfillment-system",),
        guarantees=(
            "Discount and tax rounding is half-up using integer arithmetic only",
            "Invoices, payments, and refunds are idempotent by identifier with conflict detection",
            "Refunds never exceed captured funds and require a non-empty reason",
            "Every accepted money movement appends one ledger entry",
        ),
        requirements=(
            "lines must carry a description, positive quantity, and non-negative unit price",
            "discount_bps and tax_rate_bps must be integers between 0 and 10000",
            "currency must be a three-letter code normalized to uppercase",
        ),
    ),
    ModuleSpec(
        id="example-approval-system",
        name="Approval Workflow System",
        contract="Threshold-selected multi-stage approvals with role authorization, SLA escalation, and audit",
        capabilities=("submit_request", "decide_request", "escalate_request", "approval_report"),
        inputs=("request_id", "requester", "amount_cents", "policy", "decision", "clock"),
        outputs=("request", "outcome", "from_role", "to_role", "due_at", "summary", "audit"),
        requires=("example-billing-system",),
        guarantees=(
            "Applicable stages are selected by amount threshold in policy order",
            "Only the current stage role may decide and rejections require a comment",
            "Escalation requires an overdue stage and extends the deadline by the escalation SLA",
            "Submissions, decisions, escalations, and replays are recorded in an audit log",
        ),
        requirements=(
            "request_id and requester must be non-empty strings",
            "amount_cents must be a non-negative integer",
            "policy stages must declare unique names, roles, thresholds, and positive SLAs",
        ),
    ),
    ModuleSpec(
        id="example-notification-system",
        name="Notification Dispatch System",
        contract="Safe template rendering, preference routing, deterministic retry delivery, deduplication, and reporting",
        capabilities=("compose_message", "route_notification", "deliver_notification", "notification_report"),
        inputs=("notification_id", "recipient", "category", "template", "variables", "preferences"),
        outputs=("body", "subject", "channels", "deliveries", "summary"),
        requires=("example-approval-system",),
        guarantees=(
            "Templates accept only plain identifier placeholders, never attribute or index syntax",
            "Channel selection follows explicit requests, category defaults, and recipient preferences",
            "Delivery retries use deterministic backoff timestamps and provider failure counts",
            "Identical replays return duplicate; changed payloads for one key return DEDUP_CONFLICT",
        ),
        requirements=(
            "recipient and notification_id must be non-empty strings",
            "category must be security, transactional, marketing, or reminder",
            "template variables must be strings or integers and cover every placeholder",
        ),
    ),
)

MODULES = tuple(spec.id for spec in MODULE_SPECS)
EDGES = tuple((spec.requires[0], spec.id) for spec in MODULE_SPECS if spec.requires)
MODULE_CAPABILITIES = tuple(sorted({cap for spec in MODULE_SPECS for cap in spec.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))


@dataclass(frozen=True)
class CompositionReport:
    """Validated module composition."""

    status: str
    modules: tuple[str, ...]
    order: tuple[str, ...]
    capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]
    dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)

    @property
    def ok(self) -> bool:
        return self.status == "ok"

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "modules": list(self.modules),
            "order": list(self.order),
            "capabilities": list(self.capabilities),
            "edges": [list(edge) for edge in self.edges],
            "dependencies": {key: list(value) for key, value in self.dependencies.items()},
            "diagnostics": [item.to_dict() for item in self.diagnostics],
        }


def validate_registry(modules: Sequence[ModuleSpec] = MODULE_SPECS) -> list[Diagnostic]:
    """Validate ids, metadata fields, capabilities, ownership, and requirements."""
    diagnostics: list[Diagnostic] = []
    seen_ids: set[str] = set()
    owners: dict[str, str] = {}
    for module in modules:
        if not isinstance(module.id, str) or not module.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_ID", "module id must be non-empty"))
            continue
        if module.id in seen_ids:
            diagnostics.append(Diagnostic("error", "DUPLICATE_MODULE_ID",
                                           f"module id {module.id!r} is duplicated", module.id))
        seen_ids.add(module.id)
        if not module.name.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_MODULE_NAME",
                                           f"module {module.id!r} must have a name", module.id))
        if not module.contract.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_CONTRACT",
                                           f"module {module.id!r} must declare a contract", module.id))
        fields = (
            ("inputs", module.inputs, "EMPTY_INPUTS"),
            ("outputs", module.outputs, "EMPTY_OUTPUTS"),
            ("guarantees", module.guarantees, "EMPTY_GUARANTEES"),
            ("requirements", module.requirements, "EMPTY_REQUIREMENTS"),
        )
        for field_name, values, code in fields:
            if not values or any(not isinstance(item, str) or not item.strip() for item in values):
                diagnostics.append(Diagnostic("error", code,
                                               f"module {module.id!r} must declare non-empty {field_name}",
                                               module.id))
        if not module.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES",
                                           f"module {module.id!r} must declare capabilities", module.id))
        if len(set(module.capabilities)) != len(module.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY",
                                           f"module {module.id!r} repeats a capability", module.id))
        for capability in module.capabilities:
            if not isinstance(capability, str) or not capability.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITY",
                                               f"module {module.id!r} declares an empty capability", module.id))
                continue
            owner = owners.get(capability)
            if owner is not None and owner != module.id:
                diagnostics.append(Diagnostic(
                    "error", "CAPABILITY_CONFLICT",
                    f"capability {capability!r} is owned by both {owner!r} and {module.id!r}",
                    module.id,
                ))
            else:
                owners[capability] = module.id
    known = {module.id for module in modules}
    for module in modules:
        for requirement in module.requires:
            if not isinstance(requirement, str) or not requirement.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_REQUIREMENT",
                                               f"module {module.id!r} declares an empty requirement", module.id))
            elif requirement == module.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT",
                                               f"module {module.id!r} cannot require itself", module.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT",
                                               f"module {module.id!r} requires unknown {requirement!r}",
                                               module.id))
    return diagnostics


def validate_edges(edges: Sequence[tuple[str, str]], known: Sequence[str]) -> list[Diagnostic]:
    """Validate directed composition edges against declared module ids."""
    diagnostics: list[Diagnostic] = []
    known_set = set(known)
    seen: set[tuple[str, str]] = set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE",
                                           f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET",
                                           f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE",
                                           f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE",
                                           f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics


def _adjacency(modules: Sequence[ModuleSpec]) -> dict[str, set[str]]:
    known = {module.id for module in modules}
    adjacency: dict[str, set[str]] = {module.id: set() for module in modules}
    for module in modules:
        for requirement in module.requires:
            if requirement in known and requirement != module.id:
                adjacency.setdefault(requirement, set()).add(module.id)
    return adjacency


def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting: set[str] = set()
    visited: set[str] = set()
    stack: list[str] = []

    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            index = stack.index(node)
            return tuple(stack[index:] + [node])
        if node in visited:
            return None
        visiting.add(node)
        stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop()
        visiting.remove(node)
        visited.add(node)
        return None

    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None


def topological_order(modules: Sequence[ModuleSpec] = MODULE_SPECS
                      ) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(modules)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft()
        order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        path = " -> ".join(cycle) if cycle else "unknown cycle"
        diagnostics.append(Diagnostic("error", "MODULE_CYCLE",
                                       f"composition graph contains a cycle: {path}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_MODULE",
                                           f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics


def validate_composition(modules: Sequence[ModuleSpec] = MODULE_SPECS,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete module composition and graph."""
    diagnostics = validate_registry(modules)
    diagnostics.extend(validate_edges(edges, [module.id for module in modules]))
    order, order_diagnostics = topological_order(modules)
    diagnostics.extend(order_diagnostics)
    status = "error" if any(item.severity == "error" for item in diagnostics) else "ok"
    capabilities = tuple(sorted({
        capability for module in modules for capability in module.capabilities
    } | set(SYSTEM_CAPABILITIES)))
    dependencies = {module.id: tuple(module.requires) for module in modules}
    return CompositionReport(
        status=status,
        modules=tuple(module.id for module in modules),
        order=order,
        capabilities=capabilities,
        edges=tuple(edges),
        dependencies=dependencies,
        diagnostics=tuple(diagnostics),
    )


def inventory(modules: Sequence[ModuleSpec] = MODULE_SPECS,
              edges: Sequence[tuple[str, str]] = EDGES) -> dict[str, Any]:
    """Return a structured inventory of modules, guarantees, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for module in modules:
        for capability in module.capabilities:
            ownership.setdefault(capability, []).append(module.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(modules)
    return {
        "count": len(modules),
        "order": list(order),
        "modules": [
            {
                "id": module.id,
                "name": module.name,
                "contract": module.contract,
                "capabilities": list(module.capabilities),
                "inputs": list(module.inputs),
                "outputs": list(module.outputs),
                "requires": list(module.requires),
                "guarantees": list(module.guarantees),
                "requirements": list(module.requirements),
                "version": module.version,
            }
            for module in modules
        ],
        "capabilities": dict(sorted(ownership.items())),
        "edges": [list(edge) for edge in edges],
        "totals": {
            "module_count": len(modules),
            "capability_count": len(ownership),
            "edge_count": len(edges),
            "guarantee_count": sum(len(module.guarantees) for module in modules),
        },
    }


def _canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _digest(payload: Any, length: int = 16) -> str:
    raw = _canonical_json(payload).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:length].upper()


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _clean_text(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _diag(code: str, message: str, field: str | None = None, severity: str = "error") -> dict[str, Any]:
    return {"code": code, "severity": severity, "message": message, "field": field, "source": MODULE_SOURCE}


def _refusal(stage: str, diagnostics: Sequence[Mapping[str, Any]], **extra: Any) -> dict[str, Any]:
    return {
        "ok": False,
        "stage": stage,
        "status": "rejected",
        "diagnostics": [copy.deepcopy(dict(item)) for item in diagnostics],
        **extra,
    }


def _resolve_clock(clock: Callable[[], datetime] | None) -> tuple[datetime | None, dict[str, Any] | None]:
    source: Any = clock if clock is not None else (lambda: DEFAULT_NOW)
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


class FixedClock:
    """Deterministic clock that advances only through explicit calls."""

    def __init__(self, start: datetime = DEFAULT_NOW) -> None:
        if not isinstance(start, datetime):
            raise SystemError("start must be a datetime")
        self._now = start if start.tzinfo is not None else start.replace(tzinfo=timezone.utc)

    def __call__(self) -> datetime:
        return self._now

    def advance(self, **kwargs: float) -> datetime:
        self._now = self._now + timedelta(**kwargs)
        return self._now


class InventoryStore:
    """Pure in-memory stock ledger tracking on-hand, reserved, and reservation records."""

    def __init__(self, items: Mapping[str, Mapping[str, Any]] | None = None) -> None:
        self._items: dict[str, dict[str, int]] = {}
        self._reservations: dict[str, dict[str, Any]] = {}
        self._by_order: dict[str, str] = {}
        self._shipped: dict[str, dict[str, Any]] = {}
        if items is not None:
            if not isinstance(items, Mapping):
                raise SystemError("inventory items must be a mapping of sku to specification")
            for sku, spec in items.items():
                self.add(sku, spec)

    def add(self, sku: str, spec: Mapping[str, Any]) -> None:
        clean_sku = _clean_text(sku)
        if clean_sku is None:
            raise SystemError("sku must be a non-empty string")
        if clean_sku in self._items:
            raise SystemError(f"sku {clean_sku!r} is already registered")
        if not isinstance(spec, Mapping):
            raise SystemError(f"specification for {clean_sku!r} must be a mapping")
        on_hand = spec.get("on_hand")
        weight_grams = spec.get("weight_grams")
        if not _is_int(on_hand) or on_hand < 0:
            raise SystemError(f"on_hand for {clean_sku!r} must be a non-negative integer")
        if not _is_int(weight_grams) or weight_grams <= 0:
            raise SystemError(f"weight_grams for {clean_sku!r} must be a positive integer")
        self._items[clean_sku] = {"on_hand": on_hand, "reserved": 0, "weight_grams": weight_grams}

    def snapshot(self) -> dict[str, dict[str, int]]:
        return {sku: dict(state) for sku, state in sorted(self._items.items())}

    def reservation(self, reservation_id: str) -> dict[str, Any] | None:
        record = self._reservations.get(reservation_id)
        return copy.deepcopy(record) if record is not None else None

    def reservation_for_order(self, order_id: str) -> dict[str, Any] | None:
        reservation_id = self._by_order.get(order_id)
        return self.reservation(reservation_id) if reservation_id is not None else None

    def release(self, reservation_id: str) -> dict[str, Any]:
        record = self._reservations.get(reservation_id)
        if record is None:
            return {"ok": False, "status": "missing", "reason": "unknown reservation"}
        if record["status"] == "released":
            return {"ok": True, "status": "already_released", "released_units": 0}
        if record["status"] == "committed":
            return {"ok": False, "status": "committed", "reason": "reservation already committed"}
        released_units = 0
        for line in record["lines"]:
            state = self._items[line["sku"]]
            state["reserved"] = max(0, state["reserved"] - line["quantity"])
            released_units += line["quantity"]
        record["status"] = "released"
        if self._by_order.get(record["order_id"]) == reservation_id:
            self._by_order.pop(record["order_id"], None)
        return {"ok": True, "status": "released", "released_units": released_units}

    def commit(self, reservation_id: str) -> dict[str, Any]:
        record = self._reservations.get(reservation_id)
        if record is None:
            return {"ok": False, "status": "missing", "reason": "unknown reservation"}
        if record["status"] == "committed":
            return {"ok": True, "status": "already_committed", "committed_units": 0}
        if record["status"] == "released":
            return {"ok": False, "status": "released", "reason": "reservation already released"}
        for line in record["lines"]:
            state = self._items[line["sku"]]
            if state["on_hand"] < line["quantity"] or state["reserved"] < line["quantity"]:
                return {"ok": False, "status": "inconsistent", "reason": "reservation exceeds stock ledger"}
        committed_units = 0
        for line in record["lines"]:
            state = self._items[line["sku"]]
            state["on_hand"] -= line["quantity"]
            state["reserved"] -= line["quantity"]
            committed_units += line["quantity"]
        record["status"] = "committed"
        return {"ok": True, "status": "committed", "committed_units": committed_units}


def reserve_inventory(order: Mapping[str, Any], inventory: InventoryStore) -> dict[str, Any]:
    """Reserve every order line atomically with order-id idempotency and conflict detection."""
    stage = "reserve_inventory"
    diagnostics: list[dict[str, Any]] = []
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
    pairs: list[tuple[str, int]] = []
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
            if sku is None:
                diagnostics.append(_diag("INVALID_SKU", "line sku must be a non-empty string", field))
                continue
            if not _is_int(quantity) or quantity <= 0:
                diagnostics.append(_diag("INVALID_QUANTITY", "line quantity must be a positive integer", field))
                continue
            if sku in seen:
                diagnostics.append(_diag("DUPLICATE_LINE", f"sku {sku!r} appears more than once", field))
                continue
            seen.add(sku)
            pairs.append((sku, quantity))
    if diagnostics or order_id is None or destination is None or not isinstance(inventory, InventoryStore):
        return _refusal(stage, diagnostics, reservation={})
    fingerprint = _digest({"order_id": order_id, "destination": destination, "lines": sorted(pairs)}, 64)
    existing = inventory.reservation_for_order(order_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            return {"ok": True, "stage": stage, "status": "already_reserved", "replayed": True,
                    "reservation": existing, "diagnostics": []}
        return _refusal(stage, [_diag("RESERVATION_CONFLICT",
                                      "order_id already reserved with different content", "order_id")],
                        reservation={})
    for sku, quantity in pairs:
        state = inventory._items.get(sku)
        if state is None:
            diagnostics.append(_diag("UNKNOWN_SKU", f"sku {sku!r} is not registered", "lines"))
            continue
        if quantity > state["on_hand"] - state["reserved"]:
            diagnostics.append(_diag("INSUFFICIENT_STOCK",
                                     f"sku {sku!r} has insufficient available stock", "lines"))
    if diagnostics:
        return _refusal(stage, diagnostics, reservation={})
    reservation_id = "RSV-" + _digest({"order_id": order_id, "lines": sorted(pairs)}, 12)
    lines = [{"sku": sku, "quantity": quantity,
              "weight_grams": inventory._items[sku]["weight_grams"]} for sku, quantity in sorted(pairs)]
    record = {"reservation_id": reservation_id, "order_id": order_id, "destination": destination,
              "lines": lines, "status": "reserved", "fingerprint": fingerprint,
              "total_units": sum(quantity for _, quantity in pairs)}
    for line in lines:
        inventory._items[line["sku"]]["reserved"] += line["quantity"]
    inventory._reservations[reservation_id] = copy.deepcopy(record)
    inventory._by_order[order_id] = reservation_id
    return {"ok": True, "stage": stage, "status": "reserved", "replayed": False,
            "reservation": copy.deepcopy(record), "diagnostics": []}


def pack_shipment(reservation: Mapping[str, Any], max_box_weight_grams: int = 15_000) -> dict[str, Any]:
    """Pack reserved lines into deterministic first-fit decreasing boxes."""
    stage = "pack_shipment"
    diagnostics: list[dict[str, Any]] = []
    if not _is_int(max_box_weight_grams) or max_box_weight_grams <= 0:
        diagnostics.append(_diag("INVALID_BOX_LIMIT", "max_box_weight_grams must be a positive integer",
                                 "max_box_weight_grams"))
    if not isinstance(reservation, Mapping):
        diagnostics.append(_diag("INVALID_RESERVATION", "reservation must be a mapping", "reservation"))
        return _refusal(stage, diagnostics, packing={})
    lines = reservation.get("lines")
    if reservation.get("status") != "reserved":
        diagnostics.append(_diag("INVALID_RESERVATION", "reservation is not active", "reservation"))
    if not isinstance(lines, (list, tuple)) or not lines:
        diagnostics.append(_diag("INVALID_LINES", "reservation lines must be a non-empty list", "lines"))
    if diagnostics:
        return _refusal(stage, diagnostics, packing={})
    items: list[tuple[int, str]] = []
    total_weight = 0
    for index, line in enumerate(lines):
        if not isinstance(line, Mapping):
            diagnostics.append(_diag("INVALID_LINE", "each line must be a mapping", f"lines[{index}]"))
            continue
        sku = _clean_text(line.get("sku"))
        quantity = line.get("quantity")
        weight = line.get("weight_grams")
        if sku is None or not _is_int(quantity) or quantity <= 0 or not _is_int(weight) or weight <= 0:
            diagnostics.append(_diag("INVALID_LINE", "line needs sku, positive quantity, and positive weight",
                                     f"lines[{index}]"))
            continue
        if weight > max_box_weight_grams:
            diagnostics.append(_diag("ITEM_TOO_HEAVY", f"sku {sku!r} exceeds the box weight limit",
                                     f"lines[{index}]"))
            continue
        items.extend((weight, sku) for _ in range(quantity))
        total_weight += weight * quantity
    if diagnostics:
        return _refusal(stage, diagnostics, packing={})
    boxes: list[dict[str, Any]] = []
    for weight, sku in sorted(items, key=lambda item: (-item[0], item[1])):
        for box in boxes:
            if box["weight_grams"] + weight <= max_box_weight_grams:
                box["weight_grams"] += weight
                for entry in box["items"]:
                    if entry["sku"] == sku:
                        entry["quantity"] += 1
                        break
                else:
                    box["items"].append({"sku": sku, "quantity": 1})
                break
        else:
            boxes.append({"box_number": len(boxes) + 1, "items": [{"sku": sku, "quantity": 1}],
                          "weight_grams": weight})
    packages = [
        {"package_id": f"BOX-{box['box_number']}",
         "items": sorted(box["items"], key=lambda entry: entry["sku"]),
         "weight_grams": box["weight_grams"]}
        for box in boxes
    ]
    packing = {
        "packing_id": "PKG-" + _digest({"reservation_id": reservation.get("reservation_id"),
                                        "packages": packages, "limit": max_box_weight_grams}, 12),
        "reservation_id": reservation.get("reservation_id"),
        "order_id": reservation.get("order_id"),
        "packages": packages,
        "package_count": len(packages),
        "total_units": len(items),
        "total_weight_grams": total_weight,
        "max_box_weight_grams": max_box_weight_grams,
    }
    return {"ok": True, "stage": stage, "status": "packed", "packing": packing, "diagnostics": []}


def dispatch_shipment(packing: Mapping[str, Any], carrier: str, clock: Callable[[], datetime] | None,
                      inventory: InventoryStore) -> dict[str, Any]:
    """Validate carrier and clock, commit stock, and mint a deterministic tracking identifier."""
    stage = "dispatch_shipment"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(inventory, InventoryStore):
        diagnostics.append(_diag("INVALID_INVENTORY", "inventory must be an InventoryStore", "inventory"))
    if not isinstance(packing, Mapping):
        diagnostics.append(_diag("INVALID_PACKING", "packing must be a mapping", "packing"))
        return _refusal(stage, diagnostics, dispatch={})
    if carrier not in CARRIERS:
        diagnostics.append(_diag("UNKNOWN_CARRIER", "carrier must be standard, express, or freight", "carrier"))
    if _clean_text(packing.get("packing_id")) is None or _clean_text(packing.get("reservation_id")) is None:
        diagnostics.append(_diag("INVALID_PACKING", "packing needs packing_id and reservation_id", "packing"))
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None:
        diagnostics.append(clock_error)
    if diagnostics or moment is None or not isinstance(inventory, InventoryStore):
        return _refusal(stage, diagnostics, dispatch={})
    commit = inventory.commit(packing["reservation_id"])
    if not commit.get("ok"):
        return _refusal(stage, [_diag("COMMIT_FAILED", commit.get("reason", "stock commit failed"),
                                      "reservation_id")], dispatch={})
    dispatched_at = moment.isoformat()
    carrier_code = CARRIERS[carrier]
    tracking_id = "TRK-" + _digest({"packing_id": packing["packing_id"], "carrier": carrier_code,
                                    "dispatched_at": dispatched_at}, 12)
    dispatch = {
        "tracking_id": tracking_id,
        "reservation_id": packing["reservation_id"],
        "packing_id": packing["packing_id"],
        "order_id": packing.get("order_id"),
        "carrier": carrier,
        "carrier_code": carrier_code,
        "dispatched_at": dispatched_at,
        "package_count": packing.get("package_count", 0),
        "committed_units": commit["committed_units"],
    }
    return {"ok": True, "stage": stage, "status": "dispatched", "dispatch": dispatch, "diagnostics": []}


def _shipment_from(dispatch: Mapping[str, Any], packing: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "shipment_id": dispatch["tracking_id"],
        "tracking_id": dispatch["tracking_id"],
        "carrier": dispatch["carrier"],
        "carrier_code": dispatch["carrier_code"],
        "warehouse": "eu-west-1",
        "lines": packing.get("total_units", 0),
        "package_count": packing.get("package_count", 0),
        "dispatched_at": dispatch["dispatched_at"],
    }


def fulfillment_report(runs: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Aggregate fulfillment runs into deterministic delivery and compensation counters."""
    stage = "fulfillment_report"
    if runs is None:
        runs = ()
    if not isinstance(runs, Sequence) or isinstance(runs, (str, bytes)):
        return _refusal(stage, [_diag("INVALID_RUNS", "runs must be a sequence of run mappings", "runs")],
                        summary={}, orders=[])
    dispatched = rejected = replayed = units = packages = compensations = 0
    failed_stages: dict[str, int] = {}
    rows: list[dict[str, Any]] = []
    for index, run in enumerate(runs):
        if not isinstance(run, Mapping):
            return _refusal(stage, [_diag("INVALID_RUN", "each run must be a mapping", f"runs[{index}]")],
                            summary={}, orders=[])
        status = run.get("status")
        if status not in ("dispatched", "rejected"):
            return _refusal(stage, [_diag("INVALID_RUN", "run status must be dispatched or rejected",
                                          f"runs[{index}]")], summary={}, orders=[])
        order_id = run.get("order_id")
        run_replayed = bool(run.get("replayed", False))
        comp_count = len(run.get("compensations", ()) or ())
        compensations += comp_count
        if status == "dispatched":
            if run_replayed:
                replayed += 1
            else:
                dispatched += 1
                packing = run.get("packing") if isinstance(run.get("packing"), Mapping) else {}
                units += int(packing.get("total_units", 0) or 0)
                packages += int(packing.get("package_count", 0) or 0)
        else:
            rejected += 1
            failed = run.get("failed_stage")
            if isinstance(failed, str) and failed:
                failed_stages[failed] = failed_stages.get(failed, 0) + 1
        rows.append({"order_id": order_id, "status": status, "replayed": run_replayed,
                     "failed_stage": run.get("failed_stage"), "compensations": comp_count,
                     "units": 0 if status == "rejected" or run_replayed else int(
                         (run.get("packing") or {}).get("total_units", 0) or 0)})
    return {"ok": True, "stage": stage, "status": "reported",
            "summary": {"runs": len(rows), "dispatched": dispatched, "rejected": rejected,
                        "replayed": replayed, "units": units, "packages": packages,
                        "compensations": compensations,
                        "failed_stages": dict(sorted(failed_stages.items()))},
            "orders": rows, "diagnostics": []}


def validate_order(order: Mapping[str, Any]) -> dict[str, Any]:
    """Validate order identity, destination, lines, integer totals, and credit limit."""
    stage = "validate_order"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(order, Mapping):
        return _refusal(stage, [_diag("INVALID_ORDER", "order must be a mapping", "order")], total_cents=0)
    if _clean_text(order.get("order_id")) is None:
        diagnostics.append(_diag("INVALID_ORDER_ID", "order_id must be a non-empty string", "order_id"))
    if _clean_text(order.get("customer")) is None:
        diagnostics.append(_diag("INVALID_CUSTOMER", "customer must be a non-empty string", "customer"))
    if _clean_text(order.get("destination")) is None:
        diagnostics.append(_diag("INVALID_DESTINATION", "destination must be a non-empty string", "destination"))
    credit_limit = order.get("credit_limit", 100_000)
    if not _is_int(credit_limit) or credit_limit <= 0:
        diagnostics.append(_diag("INVALID_CREDIT_LIMIT", "credit_limit must be a positive integer", "credit_limit"))
    items = order.get("items")
    total = 0
    if not isinstance(items, (list, tuple)) or not items:
        diagnostics.append(_diag("INVALID_ITEMS", "items must be a non-empty list", "items"))
    else:
        seen: set[str] = set()
        for index, item in enumerate(items):
            field = f"items[{index}]"
            if not isinstance(item, Mapping):
                diagnostics.append(_diag("INVALID_ITEM", "each item must be a mapping", field))
                continue
            sku = _clean_text(item.get("sku"))
            quantity = item.get("quantity")
            price = item.get("unit_price_cents")
            if sku is None:
                diagnostics.append(_diag("INVALID_SKU", "item sku must be a non-empty string", field))
                continue
            if sku in seen:
                diagnostics.append(_diag("DUPLICATE_ITEM", f"sku {sku!r} appears more than once", field))
                continue
            if not _is_int(quantity) or quantity <= 0:
                diagnostics.append(_diag("INVALID_QUANTITY", "quantity must be a positive integer", field))
                continue
            if not _is_int(price) or price < 0:
                diagnostics.append(_diag("INVALID_PRICE", "unit_price_cents must be a non-negative integer", field))
                continue
            seen.add(sku)
            total += quantity * price
    if not diagnostics and total <= 0:
        diagnostics.append(_diag("INVALID_TOTAL", "order total must be positive", "items"))
    if not diagnostics and _is_int(credit_limit) and total > credit_limit:
        diagnostics.append(_diag("CREDIT_LIMIT", "order exceeds the credit limit", "items"))
    if diagnostics:
        return _refusal(stage, diagnostics, total_cents=total)
    return {"ok": True, "stage": stage, "status": "valid", "total_cents": total,
            "item_count": len(items), "diagnostics": []}


def charge_order(order: Mapping[str, Any]) -> dict[str, Any]:
    """Capture a deterministic charge after validating the total and card reference."""
    stage = "charge_order"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(order, Mapping):
        return _refusal(stage, [_diag("INVALID_ORDER", "order must be a mapping", "order")], capture_id=None)
    order_id = _clean_text(order.get("order_id"))
    if order_id is None:
        diagnostics.append(_diag("INVALID_ORDER_ID", "order_id must be a non-empty string", "order_id"))
    total = order.get("total_cents", order.get("total"))
    if not _is_int(total) or total <= 0:
        diagnostics.append(_diag("INVALID_TOTAL", "total_cents must be a positive integer", "total_cents"))
    card_last4 = order.get("card_last4")
    if not isinstance(card_last4, str) or len(card_last4) != 4 or not card_last4.isdigit():
        diagnostics.append(_diag("INVALID_CARD", "card_last4 must contain exactly four digits", "card_last4"))
    if not diagnostics and isinstance(total, int) and total > MAX_CAPTURE_CENTS:
        diagnostics.append(_diag("CAPTURE_LIMIT",
                                 f"captures above {MAX_CAPTURE_CENTS} cents need manual approval", "total_cents"))
    if diagnostics:
        return _refusal(stage, diagnostics, capture_id=None)
    capture_id = "CAP-" + _digest({"order_id": order_id, "total_cents": total, "card_last4": card_last4}, 12)
    return {"ok": True, "stage": stage, "status": "captured", "captured_cents": total,
            "capture_id": capture_id, "diagnostics": []}


def fulfil_order(order: Mapping[str, Any], inventory: InventoryStore,
                 clock: Callable[[], datetime] | None = None, carrier: str = "standard",
                 max_box_weight_grams: int = 15_000) -> dict[str, Any]:
    """Reserve, pack, and dispatch an order with reverse-order compensation on refusal."""
    stage = "fulfil_order"
    if not isinstance(order, Mapping):
        return _refusal(stage, [_diag("INVALID_ORDER", "order must be a mapping", "order")],
                        failed_stage="reserve_inventory", order_id=None, reservation={}, packing={},
                        dispatch={}, compensations=[], shipment={})
    order_id = _clean_text(order.get("order_id")) or ""
    reserved = reserve_inventory(order, inventory)
    if not reserved.get("ok"):
        return {**reserved, "stage": stage, "failed_stage": "reserve_inventory", "order_id": order_id,
                "reservation": reserved.get("reservation", {}), "packing": {}, "dispatch": {},
                "compensations": [], "shipment": {}}
    reservation = reserved["reservation"]
    if reserved.get("replayed") and reservation.get("status") == "committed":
        shipped = inventory._shipped.get(order_id)
        if shipped is not None:
            replay = copy.deepcopy(shipped)
            replay["replayed"] = True
            return replay
    packed = pack_shipment(reservation, max_box_weight_grams)
    if not packed.get("ok"):
        release = inventory.release(reservation["reservation_id"])
        compensations = [{"type": "release_inventory", "ok": bool(release.get("ok")),
                          "reservation_id": reservation["reservation_id"]}]
        return _refusal(stage, packed["diagnostics"], failed_stage="pack_shipment", order_id=order_id,
                        reservation=reservation, packing={}, dispatch={},
                        compensations=compensations, shipment={})
    packing = packed["packing"]
    dispatched = dispatch_shipment(packing, carrier, clock, inventory)
    if not dispatched.get("ok"):
        release = inventory.release(reservation["reservation_id"])
        compensations = [
            {"type": "cancel_packing", "ok": True, "packing_id": packing["packing_id"]},
            {"type": "release_inventory", "ok": bool(release.get("ok")),
             "reservation_id": reservation["reservation_id"]},
        ]
        return _refusal(stage, dispatched["diagnostics"], failed_stage="dispatch_shipment",
                        order_id=order_id, reservation=reservation, packing=packing, dispatch={},
                        compensations=compensations, shipment={})
    dispatch = dispatched["dispatch"]
    result = {"ok": True, "stage": stage, "status": "dispatched", "failed_stage": None,
              "replayed": False, "order_id": order_id, "reservation": reservation, "packing": packing,
              "dispatch": dispatch, "compensations": [],
              "shipment": _shipment_from(dispatch, packing), "diagnostics": []}
    inventory._shipped[order_id] = copy.deepcopy(result)
    return result


class BillingLedger:
    """Pure in-memory ledger holding invoices, payment and refund idempotency, and entries."""

    def __init__(self) -> None:
        self._invoices: dict[str, dict[str, Any]] = {}
        self._payments: dict[str, dict[str, Any]] = {}
        self._refunds: dict[str, dict[str, Any]] = {}
        self._entries: list[dict[str, Any]] = []
        self._sequence = 0

    def invoice(self, invoice_id: str) -> dict[str, Any] | None:
        record = self._invoices.get(invoice_id)
        return copy.deepcopy(record) if record is not None else None

    def invoices(self) -> list[dict[str, Any]]:
        return [copy.deepcopy(self._invoices[key]) for key in sorted(self._invoices)]

    def entries(self) -> list[dict[str, Any]]:
        return copy.deepcopy(self._entries)

    def _append(self, entry_type: str, invoice: Mapping[str, Any], at: str,
                amount_cents: int, **extra: Any) -> dict[str, Any]:
        self._sequence += 1
        entry = {"sequence": self._sequence, "type": entry_type, "invoice_id": invoice["invoice_id"],
                 "currency": invoice["currency"], "amount_cents": amount_cents, "at": at,
                 "status_after": invoice["status"], "balance_after_cents": invoice["balance_cents"],
                 **extra}
        self._entries.append(entry)
        return copy.deepcopy(entry)


def _round_bps(amount_cents: int, bps: int) -> int:
    """Round amount times basis points over 10000 half-up with integer arithmetic only."""
    return (amount_cents * bps + 5_000) // 10_000


def _invoice_balance(invoice: Mapping[str, Any]) -> int:
    return max(0, int(invoice["total_cents"]) - int(invoice["paid_cents"]))


def _invoice_status(invoice: Mapping[str, Any]) -> str:
    paid = int(invoice["paid_cents"])
    refunded = int(invoice["refunded_cents"])
    balance = _invoice_balance(invoice)
    if refunded > 0:
        return "refunded" if paid > 0 and refunded >= paid and balance == 0 else "partially_refunded"
    if paid >= int(invoice["total_cents"]):
        return "paid"
    return "partially_paid" if paid > 0 else "issued"


def calculate_invoice(request: Mapping[str, Any], ledger: BillingLedger,
                      clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Validate and issue an integer-cent invoice with half-up discount and tax rounding."""
    stage = "calculate_invoice"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, BillingLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger"))
    if not isinstance(request, Mapping):
        diagnostics.append(_diag("INVALID_INVOICE", "invoice request must be a mapping", "invoice"))
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    invoice_id = _clean_text(request.get("invoice_id"))
    if invoice_id is None:
        diagnostics.append(_diag("INVALID_INVOICE_ID", "invoice_id must be a non-empty string", "invoice_id"))
    customer = _clean_text(request.get("customer"))
    if customer is None:
        diagnostics.append(_diag("INVALID_CUSTOMER", "customer must be a non-empty string", "customer"))
    raw_currency = request.get("currency", "USD")
    currency = _clean_text(raw_currency)
    if currency is None or len(currency) != 3 or not currency.isalpha():
        diagnostics.append(_diag("INVALID_CURRENCY", "currency must be a three-letter code", "currency"))
        currency = None
    else:
        currency = currency.upper()
    discount_bps = request.get("discount_bps", 0)
    tax_rate_bps = request.get("tax_rate_bps", 0)
    if not _is_int(discount_bps) or not 0 <= discount_bps <= 10_000:
        diagnostics.append(_diag("INVALID_DISCOUNT", "discount_bps must be an integer from 0 to 10000",
                                 "discount_bps"))
    if not _is_int(tax_rate_bps) or not 0 <= tax_rate_bps <= 10_000:
        diagnostics.append(_diag("INVALID_TAX_RATE", "tax_rate_bps must be an integer from 0 to 10000",
                                 "tax_rate_bps"))
    raw_lines = request.get("lines")
    lines: list[dict[str, Any]] = []
    subtotal = 0
    if not isinstance(raw_lines, (list, tuple)) or not raw_lines:
        diagnostics.append(_diag("INVALID_LINES", "lines must be a non-empty list", "lines"))
    else:
        for index, line in enumerate(raw_lines):
            field = f"lines[{index}]"
            if not isinstance(line, Mapping):
                diagnostics.append(_diag("INVALID_LINE", "each line must be a mapping", field))
                continue
            description = _clean_text(line.get("description"))
            quantity = line.get("quantity")
            price = line.get("unit_price_cents")
            if description is None:
                diagnostics.append(_diag("INVALID_DESCRIPTION", "line description must be non-empty", field))
                continue
            if not _is_int(quantity) or quantity <= 0:
                diagnostics.append(_diag("INVALID_QUANTITY", "line quantity must be a positive integer", field))
                continue
            if not _is_int(price) or price < 0:
                diagnostics.append(_diag("INVALID_PRICE", "unit_price_cents must be non-negative", field))
                continue
            lines.append({"description": description, "quantity": quantity, "unit_price_cents": price})
            subtotal += quantity * price
    if diagnostics or not isinstance(ledger, BillingLedger) or invoice_id is None or customer is None \
            or currency is None or not _is_int(discount_bps) or not _is_int(tax_rate_bps):
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    discount = _round_bps(subtotal, discount_bps)
    taxable = subtotal - discount
    tax = _round_bps(taxable, tax_rate_bps)
    total = taxable + tax
    if total <= 0:
        return _refusal(stage, [_diag("INVALID_TOTAL", "invoice total must be positive", "lines")],
                        replayed=False, invoice={})
    fingerprint = _digest({"invoice_id": invoice_id, "customer": customer, "currency": currency,
                           "lines": lines, "discount_bps": discount_bps, "tax_rate_bps": tax_rate_bps}, 64)
    existing = ledger._invoices.get(invoice_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            return {"ok": True, "stage": stage, "status": "already_issued", "replayed": True,
                    "invoice": copy.deepcopy(existing), "diagnostics": []}
        return _refusal(stage, [_diag("INVOICE_CONFLICT",
                                      "invoice_id already exists with different content", "invoice_id")],
                        replayed=False, invoice={})
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        replayed=False, invoice={})
    issued_at = moment.isoformat()
    invoice = {"invoice_id": invoice_id, "customer": customer, "currency": currency, "lines": lines,
               "discount_bps": discount_bps, "tax_rate_bps": tax_rate_bps, "subtotal_cents": subtotal,
               "discount_cents": discount, "taxable_cents": taxable, "tax_cents": tax,
               "total_cents": total, "paid_cents": 0, "refunded_cents": 0, "balance_cents": total,
               "status": "issued", "issued_at": issued_at, "updated_at": issued_at,
               "fingerprint": fingerprint}
    ledger._invoices[invoice_id] = copy.deepcopy(invoice)
    entry = ledger._append("invoice_issued", invoice, issued_at, total)
    return {"ok": True, "stage": stage, "status": "issued", "replayed": False,
            "ledger_sequence": entry["sequence"], "invoice": copy.deepcopy(invoice), "diagnostics": []}


def apply_payment(payment: Mapping[str, Any], ledger: BillingLedger,
                  clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Apply a positive payment up to the outstanding balance with idempotency."""
    stage = "apply_payment"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, BillingLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger"))
    if not isinstance(payment, Mapping):
        diagnostics.append(_diag("INVALID_PAYMENT", "payment must be a mapping", "payment"))
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    payment_id = _clean_text(payment.get("payment_id"))
    if payment_id is None:
        diagnostics.append(_diag("INVALID_PAYMENT_ID", "payment_id must be a non-empty string", "payment_id"))
    invoice_id = _clean_text(payment.get("invoice_id"))
    if invoice_id is None:
        diagnostics.append(_diag("INVALID_INVOICE_ID", "invoice_id must be a non-empty string", "invoice_id"))
    amount = payment.get("amount_cents")
    if not _is_int(amount) or amount <= 0:
        diagnostics.append(_diag("INVALID_AMOUNT", "amount_cents must be a positive integer", "amount_cents"))
    if diagnostics or not isinstance(ledger, BillingLedger) or payment_id is None \
            or invoice_id is None or not _is_int(amount):
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    fingerprint = _digest({"payment_id": payment_id, "invoice_id": invoice_id, "amount_cents": amount}, 64)
    existing = ledger._payments.get(payment_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay.update({"status": "already_applied", "replayed": True,
                           "invoice": copy.deepcopy(ledger._invoices.get(invoice_id, {}))})
            return replay
        return _refusal(stage, [_diag("PAYMENT_CONFLICT",
                                      "payment_id already exists with different content", "payment_id")],
                        replayed=False, invoice={})
    invoice = ledger._invoices.get(invoice_id)
    if invoice is None:
        return _refusal(stage, [_diag("UNKNOWN_INVOICE", f"invoice {invoice_id!r} does not exist",
                                      "invoice_id")], replayed=False, invoice={})
    balance = _invoice_balance(invoice)
    if invoice["status"] == "refunded":
        return _refusal(stage, [_diag("INVOICE_CLOSED", "fully refunded invoice accepts no payments",
                                      "invoice_id")], replayed=False, invoice=copy.deepcopy(invoice))
    if balance <= 0:
        return _refusal(stage, [_diag("INVOICE_PAID", "invoice has no outstanding balance", "invoice_id")],
                        replayed=False, invoice=copy.deepcopy(invoice))
    if amount > balance:
        return _refusal(stage, [_diag("PAYMENT_EXCEEDS_BALANCE",
                                      f"payment exceeds outstanding balance of {balance} cents", "amount_cents")],
                        replayed=False, invoice=copy.deepcopy(invoice))
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        replayed=False, invoice=copy.deepcopy(invoice))
    applied_at = moment.isoformat()
    invoice["paid_cents"] += amount
    invoice["status"] = _invoice_status(invoice)
    invoice["balance_cents"] = _invoice_balance(invoice)
    invoice["updated_at"] = applied_at
    entry = ledger._append("payment", invoice, applied_at, amount, payment_id=payment_id)
    result = {"ok": True, "stage": stage, "status": "applied", "replayed": False,
              "payment_id": payment_id, "invoice_id": invoice_id, "amount_cents": amount,
              "applied_at": applied_at, "ledger_sequence": entry["sequence"],
              "invoice": copy.deepcopy(invoice), "diagnostics": []}
    ledger._payments[payment_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def issue_refund(refund: Mapping[str, Any], ledger: BillingLedger,
                 clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Refund captured funds within the paid-minus-refunded cap with idempotency."""
    stage = "issue_refund"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, BillingLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger"))
    if not isinstance(refund, Mapping):
        diagnostics.append(_diag("INVALID_REFUND", "refund must be a mapping", "refund"))
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    refund_id = _clean_text(refund.get("refund_id"))
    if refund_id is None:
        diagnostics.append(_diag("INVALID_REFUND_ID", "refund_id must be a non-empty string", "refund_id"))
    invoice_id = _clean_text(refund.get("invoice_id"))
    if invoice_id is None:
        diagnostics.append(_diag("INVALID_INVOICE_ID", "invoice_id must be a non-empty string", "invoice_id"))
    amount = refund.get("amount_cents")
    if not _is_int(amount) or amount <= 0:
        diagnostics.append(_diag("INVALID_AMOUNT", "amount_cents must be a positive integer", "amount_cents"))
    reason = _clean_text(refund.get("reason"))
    if reason is None:
        diagnostics.append(_diag("MISSING_REASON", "refund reason must be a non-empty string", "reason"))
    if diagnostics or not isinstance(ledger, BillingLedger) or refund_id is None \
            or invoice_id is None or not _is_int(amount) or reason is None:
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    fingerprint = _digest({"refund_id": refund_id, "invoice_id": invoice_id, "amount_cents": amount,
                           "reason": reason}, 64)
    existing = ledger._refunds.get(refund_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay.update({"status": "already_refunded", "replayed": True,
                           "invoice": copy.deepcopy(ledger._invoices.get(invoice_id, {}))})
            return replay
        return _refusal(stage, [_diag("REFUND_CONFLICT",
                                      "refund_id already exists with different content", "refund_id")],
                        replayed=False, invoice={})
    invoice = ledger._invoices.get(invoice_id)
    if invoice is None:
        return _refusal(stage, [_diag("UNKNOWN_INVOICE", f"invoice {invoice_id!r} does not exist",
                                      "invoice_id")], replayed=False, invoice={})
    refundable = int(invoice["paid_cents"]) - int(invoice["refunded_cents"])
    if refundable <= 0:
        return _refusal(stage, [_diag("NO_REFUNDABLE_AMOUNT", "invoice has no captured funds to refund",
                                      "invoice_id")], replayed=False, invoice=copy.deepcopy(invoice))
    if amount > refundable:
        return _refusal(stage, [_diag("REFUND_EXCEEDS_PAID",
                                      f"refund exceeds refundable amount of {refundable} cents",
                                      "amount_cents")], replayed=False, invoice=copy.deepcopy(invoice))
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        replayed=False, invoice=copy.deepcopy(invoice))
    refunded_at = moment.isoformat()
    invoice["refunded_cents"] += amount
    invoice["status"] = _invoice_status(invoice)
    invoice["balance_cents"] = _invoice_balance(invoice)
    invoice["updated_at"] = refunded_at
    entry = ledger._append("refund", invoice, refunded_at, amount, refund_id=refund_id, reason=reason)
    result = {"ok": True, "stage": stage, "status": "refunded", "replayed": False,
              "refund_id": refund_id, "invoice_id": invoice_id, "amount_cents": amount,
              "reason": reason, "refunded_at": refunded_at, "ledger_sequence": entry["sequence"],
              "invoice": copy.deepcopy(invoice), "diagnostics": []}
    ledger._refunds[refund_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def billing_report(ledger: BillingLedger) -> dict[str, Any]:
    """Aggregate invoices, collections, refunds, balances, and ledger entries."""
    stage = "billing_report"
    if not isinstance(ledger, BillingLedger):
        return _refusal(stage, [_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger")],
                        summary={}, invoices=[], entries=[])
    invoices = ledger.invoices()
    entries = ledger.entries()
    status_counts = {status: 0 for status in
                     ("issued", "partially_paid", "paid", "partially_refunded", "refunded")}
    for invoice in invoices:
        status_counts[invoice["status"]] = status_counts.get(invoice["status"], 0) + 1
    summary = {
        "invoice_count": len(invoices),
        "invoices_by_status": status_counts,
        "total_invoiced_cents": sum(item["total_cents"] for item in invoices),
        "total_collected_cents": sum(item["paid_cents"] for item in invoices),
        "total_refunded_cents": sum(item["refunded_cents"] for item in invoices),
        "net_collected_cents": sum(item["paid_cents"] - item["refunded_cents"] for item in invoices),
        "outstanding_cents": sum(item["balance_cents"] for item in invoices),
        "payment_count": len(ledger._payments),
        "refund_count": len(ledger._refunds),
        "ledger_entry_count": len(entries),
    }
    return {"ok": True, "stage": stage, "status": "reported", "summary": summary,
            "invoices": invoices, "entries": entries, "diagnostics": []}


def default_policy() -> dict[str, Any]:
    """Return a fresh two-stage approval policy with manager escalation to director."""
    return {
        "stages": [
            {"name": "manager", "role": "manager", "min_amount_cents": 0, "sla_hours": 24},
            {"name": "finance", "role": "finance", "min_amount_cents": 50_000, "sla_hours": 48},
        ],
        "escalation_role": "director",
        "escalation_sla_hours": 12,
        "max_escalations": 1,
    }


def _normalize_policy(policy: Any) -> dict[str, Any]:
    if not isinstance(policy, Mapping):
        raise SystemError("policy must be a mapping")
    raw_stages = policy.get("stages")
    if not isinstance(raw_stages, (list, tuple)) or not raw_stages:
        raise SystemError("policy stages must be a non-empty list")
    escalation_role = _clean_text(policy.get("escalation_role"))
    if escalation_role is None:
        raise SystemError("policy escalation_role must be a non-empty string")
    escalation_sla = policy.get("escalation_sla_hours")
    if not _is_int(escalation_sla) or escalation_sla <= 0:
        raise SystemError("escalation_sla_hours must be a positive integer")
    max_escalations = policy.get("max_escalations")
    if not _is_int(max_escalations) or max_escalations < 0:
        raise SystemError("max_escalations must be a non-negative integer")
    stages: list[dict[str, Any]] = []
    names: set[str] = set()
    for index, raw_stage in enumerate(raw_stages):
        if not isinstance(raw_stage, Mapping):
            raise SystemError(f"stage {index} must be a mapping")
        name = _clean_text(raw_stage.get("name"))
        role = _clean_text(raw_stage.get("role"))
        min_amount = raw_stage.get("min_amount_cents", 0)
        sla_hours = raw_stage.get("sla_hours")
        stage_escalation = raw_stage.get("escalation_role")
        if name is None or role is None:
            raise SystemError(f"stage {index} needs name and role")
        if name in names:
            raise SystemError(f"stage name {name!r} is duplicated")
        if not _is_int(min_amount) or min_amount < 0:
            raise SystemError(f"stage {name!r} min_amount_cents must be a non-negative integer")
        if not _is_int(sla_hours) or sla_hours <= 0:
            raise SystemError(f"stage {name!r} sla_hours must be a positive integer")
        resolved_escalation = escalation_role
        if stage_escalation is not None:
            clean_escalation = _clean_text(stage_escalation)
            if clean_escalation is None:
                raise SystemError(f"stage {name!r} escalation_role must be non-empty")
            resolved_escalation = clean_escalation
        names.add(name)
        stages.append({"name": name, "role": role, "min_amount_cents": min_amount,
                       "sla_hours": sla_hours, "escalation_role": resolved_escalation})
    return {"stages": stages, "escalation_role": escalation_role,
            "escalation_sla_hours": escalation_sla, "max_escalations": max_escalations}


class ApprovalLedger:
    """Pure in-memory approval store with policy, requests, decisions, and an append-only audit log."""

    def __init__(self, policy: Mapping[str, Any] | None = None) -> None:
        raw = default_policy() if policy is None else policy
        self.policy = _normalize_policy(raw)
        self._requests: dict[str, dict[str, Any]] = {}
        self._decisions: dict[str, dict[str, Any]] = {}
        self._audit: list[dict[str, Any]] = []
        self._sequence = 0

    def request(self, request_id: str) -> dict[str, Any] | None:
        record = self._requests.get(request_id)
        return copy.deepcopy(record) if record is not None else None

    def requests(self) -> list[dict[str, Any]]:
        return [copy.deepcopy(self._requests[key]) for key in sorted(self._requests)]

    def audit_log(self) -> list[dict[str, Any]]:
        return copy.deepcopy(self._audit)

    def _append_audit(self, entry_type: str, request_id: str, at: str,
                      actor: str | None, details: Mapping[str, Any]) -> dict[str, Any]:
        self._sequence += 1
        entry = {"sequence": self._sequence, "type": entry_type, "request_id": request_id,
                 "at": at, "actor": actor, "details": copy.deepcopy(dict(details))}
        self._audit.append(entry)
        return copy.deepcopy(entry)


def submit_request(request: Mapping[str, Any], ledger: ApprovalLedger,
                   clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Validate a request, select threshold stages, and activate the first stage with an SLA."""
    stage = "submit_request"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(request, Mapping):
        diagnostics.append(_diag("INVALID_REQUEST", "request must be a mapping", "request"))
        return _refusal(stage, diagnostics, replayed=False, request={})
    request_id = _clean_text(request.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    requester = _clean_text(request.get("requester"))
    if requester is None:
        diagnostics.append(_diag("INVALID_REQUESTER", "requester must be a non-empty string", "requester"))
    title = _clean_text(request.get("title", request_id))
    if title is None:
        diagnostics.append(_diag("INVALID_TITLE", "title must be a non-empty string", "title"))
    category = _clean_text(request.get("category", "general"))
    if category is None:
        diagnostics.append(_diag("INVALID_CATEGORY", "category must be a non-empty string", "category"))
    amount = request.get("amount_cents")
    if not _is_int(amount) or amount < 0:
        diagnostics.append(_diag("INVALID_AMOUNT", "amount_cents must be a non-negative integer", "amount_cents"))
    if diagnostics or not isinstance(ledger, ApprovalLedger) or request_id is None or requester is None \
            or title is None or category is None or not _is_int(amount):
        return _refusal(stage, diagnostics, replayed=False, request={})
    fingerprint = _digest({"request_id": request_id, "requester": requester, "title": title,
                           "category": category, "amount_cents": amount}, 64)
    existing = ledger._requests.get(request_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            return {"ok": True, "stage": stage, "status": "already_submitted", "replayed": True,
                    "request": copy.deepcopy(existing), "diagnostics": []}
        return _refusal(stage, [_diag("REQUEST_CONFLICT",
                                      "request_id already exists with different content", "request_id")],
                        replayed=False, request={})
    applicable = [spec for spec in ledger.policy["stages"] if amount >= spec["min_amount_cents"]]
    if not applicable:
        return _refusal(stage, [_diag("NO_APPLICABLE_STAGE", "no policy stage applies to this amount",
                                      "amount_cents")], replayed=False, request={})
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        replayed=False, request={})
    submitted_at = moment.isoformat()
    stages: list[dict[str, Any]] = []
    for index, spec in enumerate(applicable):
        first = index == 0
        stages.append({
            "name": spec["name"], "role": spec["role"], "original_role": spec["role"],
            "min_amount_cents": spec["min_amount_cents"], "sla_hours": spec["sla_hours"],
            "escalation_role": spec["escalation_role"], "status": "pending" if first else "waiting",
            "activated_at": submitted_at if first else None,
            "due_at": (moment + timedelta(hours=spec["sla_hours"])).isoformat() if first else None,
            "decided_at": None, "decided_by": None, "decided_role": None, "outcome": None,
            "comment": None, "on_time": None, "escalated": False, "escalated_at": None,
            "escalation_count": 0, "escalations": [],
        })
    record = {**{"request_id": request_id, "requester": requester, "title": title,
                 "category": category, "amount_cents": amount}, "fingerprint": fingerprint,
              "status": "pending", "current_stage": stages[0]["name"], "current_role": stages[0]["role"],
              "stage_index": 0, "stages": stages, "submitted_at": submitted_at,
              "updated_at": submitted_at, "completed_at": None, "escalation_count": 0,
              "decision_ids": []}
    ledger._requests[request_id] = copy.deepcopy(record)
    audit = ledger._append_audit("submitted", request_id, submitted_at, requester,
                                 {"amount_cents": amount, "first_stage": stages[0]["name"],
                                  "due_at": stages[0]["due_at"]})
    return {"ok": True, "stage": stage, "status": "submitted", "replayed": False,
            "ledger_sequence": audit["sequence"], "request": copy.deepcopy(record), "diagnostics": []}


def decide_request(decision: Mapping[str, Any], ledger: ApprovalLedger,
                   clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Record an authorized approve or reject decision for the current stage idempotently."""
    stage = "decide_request"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(decision, Mapping):
        diagnostics.append(_diag("INVALID_DECISION", "decision must be a mapping", "decision"))
        return _refusal(stage, diagnostics, replayed=False, request={})
    decision_id = _clean_text(decision.get("decision_id"))
    if decision_id is None:
        diagnostics.append(_diag("INVALID_DECISION_ID", "decision_id must be a non-empty string", "decision_id"))
    request_id = _clean_text(decision.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    target_stage = _clean_text(decision.get("stage"))
    if target_stage is None:
        diagnostics.append(_diag("INVALID_STAGE", "stage must be a non-empty string", "stage"))
    actor = _clean_text(decision.get("actor"))
    if actor is None:
        diagnostics.append(_diag("INVALID_ACTOR", "actor must be a non-empty string", "actor"))
    role = _clean_text(decision.get("role"))
    if role is None:
        diagnostics.append(_diag("INVALID_ROLE", "role must be a non-empty string", "role"))
    outcome = decision.get("outcome")
    if outcome not in ("approve", "reject"):
        diagnostics.append(_diag("INVALID_OUTCOME", "outcome must be approve or reject", "outcome"))
    raw_comment = decision.get("comment")
    comment = raw_comment.strip() if isinstance(raw_comment, str) and raw_comment.strip() else None
    if raw_comment is not None and not isinstance(raw_comment, str):
        diagnostics.append(_diag("INVALID_COMMENT", "comment must be a string", "comment"))
    if outcome == "reject" and comment is None:
        diagnostics.append(_diag("MISSING_COMMENT", "a rejection requires a non-empty comment", "comment"))
    if diagnostics or not isinstance(ledger, ApprovalLedger) or decision_id is None or request_id is None \
            or target_stage is None or actor is None or role is None:
        return _refusal(stage, diagnostics, replayed=False, request={})
    fingerprint = _digest({"decision_id": decision_id, "request_id": request_id, "stage": target_stage,
                           "actor": actor, "role": role, "outcome": outcome, "comment": comment}, 64)
    existing = ledger._decisions.get(decision_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay.update({"status": "already_recorded", "replayed": True,
                           "request": copy.deepcopy(ledger._requests.get(request_id, {}))})
            return replay
        return _refusal(stage, [_diag("DECISION_CONFLICT",
                                      "decision_id already exists with different content", "decision_id")],
                        replayed=False, request={})
    record = ledger._requests.get(request_id)
    if record is None:
        return _refusal(stage, [_diag("UNKNOWN_REQUEST", f"request {request_id!r} does not exist",
                                      "request_id")], replayed=False, request={})
    if record["status"] != "pending" or record["stage_index"] is None:
        return _refusal(stage, [_diag("REQUEST_CLOSED", "request has no pending stage", "request_id")],
                        replayed=False, request=copy.deepcopy(record))
    index = record["stage_index"]
    current = record["stages"][index]
    if current["name"] != target_stage:
        return _refusal(stage, [_diag("STAGE_MISMATCH",
                                      f"request is waiting on stage {current['name']!r}, not {target_stage!r}",
                                      "stage")], replayed=False, request=copy.deepcopy(record))
    if role != current["role"]:
        return _refusal(stage, [_diag("ROLE_NOT_AUTHORIZED",
                                      f"role {role!r} cannot decide stage {current['name']!r}; "
                                      f"requires {current['role']!r}", "role")],
                        replayed=False, request=copy.deepcopy(record))
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        replayed=False, request=copy.deepcopy(record))
    decided_at = moment.isoformat()
    due_at = datetime.fromisoformat(current["due_at"])
    on_time = moment <= due_at
    current.update({"decided_at": decided_at, "decided_by": actor, "decided_role": role,
                    "outcome": outcome, "comment": comment, "on_time": on_time})
    record["updated_at"] = decided_at
    record["decision_ids"].append(decision_id)
    if outcome == "reject":
        current["status"] = "rejected"
        record.update({"status": "rejected", "current_stage": None, "current_role": None,
                       "stage_index": None, "completed_at": decided_at})
        audit = ledger._append_audit("stage_rejected", request_id, decided_at, actor,
                                     {"stage": current["name"], "role": role, "comment": comment,
                                      "on_time": on_time, "amount_cents": record["amount_cents"]})
    else:
        current["status"] = "approved"
        next_stage: dict[str, Any] | None = None
        if index + 1 < len(record["stages"]):
            next_stage = record["stages"][index + 1]
            next_stage.update({"status": "pending", "activated_at": decided_at,
                               "due_at": (moment + timedelta(hours=next_stage["sla_hours"])).isoformat()})
            record.update({"stage_index": index + 1, "current_stage": next_stage["name"],
                           "current_role": next_stage["role"], "status": "pending", "completed_at": None})
        else:
            record.update({"status": "approved", "current_stage": None, "current_role": None,
                           "stage_index": None, "completed_at": decided_at})
        audit = ledger._append_audit("stage_approved", request_id, decided_at, actor,
                                     {"stage": current["name"], "role": role, "comment": comment,
                                      "on_time": on_time, "amount_cents": record["amount_cents"],
                                      "final": next_stage is None,
                                      "next_stage": next_stage["name"] if next_stage else None})
    result = {"ok": True, "stage": stage, "status": "recorded", "outcome": outcome, "replayed": False,
              "decision_id": decision_id, "request_id": request_id, "stage_decided": target_stage,
              "ledger_sequence": audit["sequence"], "request": copy.deepcopy(record), "diagnostics": []}
    ledger._decisions[decision_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def escalate_request(escalation: Mapping[str, Any], ledger: ApprovalLedger,
                     clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Escalate an overdue pending stage to its escalation role and extend the deadline."""
    stage = "escalate_request"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(ledger, ApprovalLedger):
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger"))
    if not isinstance(escalation, Mapping):
        diagnostics.append(_diag("INVALID_ESCALATION", "escalation must be a mapping", "escalation"))
        return _refusal(stage, diagnostics, request={})
    request_id = _clean_text(escalation.get("request_id"))
    if request_id is None:
        diagnostics.append(_diag("INVALID_REQUEST_ID", "request_id must be a non-empty string", "request_id"))
    reason = _clean_text(escalation.get("reason"))
    if reason is None:
        diagnostics.append(_diag("MISSING_REASON", "escalation reason must be a non-empty string", "reason"))
    requested_by = escalation.get("requested_by")
    if requested_by is not None:
        requested_by = _clean_text(requested_by)
        if requested_by is None:
            diagnostics.append(_diag("INVALID_REQUESTED_BY", "requested_by must be non-empty", "requested_by"))
    if diagnostics or not isinstance(ledger, ApprovalLedger) or request_id is None or reason is None:
        return _refusal(stage, diagnostics, request={})
    record = ledger._requests.get(request_id)
    if record is None:
        return _refusal(stage, [_diag("UNKNOWN_REQUEST", f"request {request_id!r} does not exist",
                                      "request_id")], request={})
    if record["status"] != "pending" or record["stage_index"] is None:
        return _refusal(stage, [_diag("REQUEST_CLOSED", "request has no pending stage", "request_id")],
                        request=copy.deepcopy(record))
    index = record["stage_index"]
    current = record["stages"][index]
    if current["escalation_count"] >= ledger.policy["max_escalations"]:
        return _refusal(stage, [_diag("MAX_ESCALATIONS", "stage already reached its escalation limit",
                                      "request_id")], request=copy.deepcopy(record))
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        request=copy.deepcopy(record))
    due_at = datetime.fromisoformat(current["due_at"])
    if moment < due_at:
        return _refusal(stage, [_diag("NOT_OVERDUE", "stage has not reached its SLA deadline",
                                      "request_id")], request=copy.deepcopy(record))
    escalated_at = moment.isoformat()
    previous_role = current["role"]
    new_role = current["escalation_role"]
    next_due = (moment + timedelta(hours=ledger.policy["escalation_sla_hours"])).isoformat()
    current.update({"escalated": True, "escalated_at": escalated_at, "role": new_role,
                    "due_at": next_due})
    current["escalation_count"] += 1
    current["escalations"].append({"escalation_number": current["escalation_count"], "at": escalated_at,
                                   "reason": reason, "requested_by": requested_by,
                                   "from_role": previous_role, "to_role": new_role, "due_at": next_due})
    record["current_role"] = new_role
    record["escalation_count"] += 1
    record["updated_at"] = escalated_at
    audit = ledger._append_audit("escalated", request_id, escalated_at, requested_by,
                                 {"stage": current["name"], "reason": reason,
                                  "from_role": previous_role, "to_role": new_role,
                                  "due_at": next_due, "escalation_number": current["escalation_count"]})
    return {"ok": True, "stage": stage, "status": "escalated", "request_id": request_id,
            "stage_escalated": current["name"], "from_role": previous_role, "to_role": new_role,
            "due_at": next_due, "escalation_count": current["escalation_count"],
            "ledger_sequence": audit["sequence"], "request": copy.deepcopy(record), "diagnostics": []}


def approval_report(ledger: ApprovalLedger, clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Aggregate approval statuses, amounts, overdue work, escalations, and audit entries."""
    stage = "approval_report"
    if not isinstance(ledger, ApprovalLedger):
        return _refusal(stage, [_diag("INVALID_LEDGER", "ledger must be an ApprovalLedger", "ledger")],
                        summary={}, requests=[], audit=[])
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        summary={}, requests=[], audit=[])
    status_counts = {"pending": 0, "approved": 0, "rejected": 0}
    total_amount = approved_amount = rejected_amount = pending_amount = 0
    escalated_requests = total_escalations = overdue_pending = 0
    rows: list[dict[str, Any]] = []
    for record in ledger.requests():
        status = record["status"]
        status_counts[status] = status_counts.get(status, 0) + 1
        amount = record["amount_cents"]
        total_amount += amount
        if status == "approved":
            approved_amount += amount
        elif status == "rejected":
            rejected_amount += amount
        else:
            pending_amount += amount
        escalation_count = record["escalation_count"]
        total_escalations += escalation_count
        escalated_requests += 1 if escalation_count > 0 else 0
        current_due_at = None
        overdue = False
        if status == "pending" and record["stage_index"] is not None:
            current = record["stages"][record["stage_index"]]
            current_due_at = current["due_at"]
            if current_due_at is not None and moment >= datetime.fromisoformat(current_due_at):
                overdue = True
                overdue_pending += 1
        rows.append({"request_id": record["request_id"], "requester": record["requester"],
                     "status": status, "current_stage": record["current_stage"],
                     "current_role": record["current_role"], "amount_cents": amount,
                     "stage_count": len(record["stages"]), "overdue": overdue,
                     "escalated": escalation_count > 0, "escalation_count": escalation_count,
                     "submitted_at": record["submitted_at"], "due_at": current_due_at,
                     "completed_at": record["completed_at"]})
    summary = {
        "total_requests": len(rows), "pending": status_counts["pending"],
        "approved": status_counts["approved"], "rejected": status_counts["rejected"],
        "total_amount_cents": total_amount, "pending_amount_cents": pending_amount,
        "approved_amount_cents": approved_amount, "rejected_amount_cents": rejected_amount,
        "escalated_requests": escalated_requests, "escalation_events": total_escalations,
        "overdue_pending": overdue_pending, "decision_count": len(ledger._decisions),
        "audit_event_count": len(ledger._audit),
    }
    return {"ok": True, "stage": stage, "status": "reported", "generated_at": moment.isoformat(),
            "summary": summary, "requests": rows, "audit": ledger.audit_log(), "diagnostics": []}


def compose_message(message: Mapping[str, Any]) -> dict[str, Any]:
    """Validate a template and variables, then render a deterministic subject and body."""
    stage = "compose_message"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(message, Mapping):
        diagnostics.append(_diag("INVALID_MESSAGE", "message must be a mapping", "message"))
        return _refusal(stage, diagnostics, subject=None, body="", variables_used=[], template_hash=None)
    template = message.get("template")
    subject_template = message.get("subject")
    if not isinstance(template, str) or not template.strip():
        diagnostics.append(_diag("INVALID_TEMPLATE", "template must be a non-empty string", "template"))
        template = None
    elif len(template) > 2000:
        diagnostics.append(_diag("TEMPLATE_TOO_LONG", "template exceeds 2000 characters", "template"))
    if subject_template is not None:
        if not isinstance(subject_template, str) or not subject_template.strip():
            diagnostics.append(_diag("INVALID_SUBJECT", "subject must be a non-empty string or null", "subject"))
            subject_template = None
        elif len(subject_template) > 200:
            diagnostics.append(_diag("SUBJECT_TOO_LONG", "subject exceeds 200 characters", "subject"))
    fields: list[str] = []
    for raw in (template, subject_template):
        if raw is None:
            continue
        try:
            for _, field_name, format_spec, conversion in string.Formatter().parse(raw):
                if field_name is None:
                    continue
                if not PLACEHOLDER_PATTERN.match(field_name):
                    raise SystemError(f"invalid placeholder {{{field_name}}}")
                if format_spec or conversion:
                    raise SystemError("format specs and conversions are not allowed")
                if field_name not in fields:
                    fields.append(field_name)
        except (ValueError, SystemError) as exc:
            diagnostics.append(_diag("INVALID_PLACEHOLDER", str(exc), "template"))
    raw_variables = message.get("variables", {})
    variables: dict[str, str] = {}
    if not isinstance(raw_variables, Mapping):
        diagnostics.append(_diag("INVALID_VARIABLES", "variables must be a mapping", "variables"))
    else:
        for key, value in raw_variables.items():
            if not isinstance(key, str) or not PLACEHOLDER_PATTERN.match(key):
                diagnostics.append(_diag("INVALID_VARIABLE_NAME", f"invalid variable name {key!r}", "variables"))
                continue
            if isinstance(value, bool) or not isinstance(value, (str, int)):
                diagnostics.append(_diag("INVALID_VARIABLE", f"variable {key!r} must be a string or integer",
                                         f"variables.{key}"))
                continue
            variables[key] = str(value)
    for field_name in fields:
        if field_name not in variables:
            diagnostics.append(_diag("MISSING_VARIABLE", f"missing variable {field_name!r}",
                                     f"variables.{field_name}"))
    if diagnostics or template is None:
        return _refusal(stage, diagnostics, subject=None, body="", variables_used=fields, template_hash=None)
    try:
        body = template.format(**variables)
        subject = subject_template.format(**variables) if subject_template is not None else None
    except (KeyError, ValueError) as exc:
        return _refusal(stage, [_diag("RENDER_ERROR", str(exc), "template")],
                        subject=None, body="", variables_used=fields, template_hash=None)
    if len(body) > 4000:
        return _refusal(stage, [_diag("MESSAGE_TOO_LONG", "rendered body exceeds 4000 characters", "template")],
                        subject=subject, body="", variables_used=fields, template_hash=None)
    return {"ok": True, "stage": stage, "status": "composed", "subject": subject, "body": body,
            "variables_used": sorted(fields),
            "template_hash": _digest({"template": template, "subject": subject_template}, 16),
            "diagnostics": []}


def route_notification(notification: Mapping[str, Any],
                       preferences: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Select eligible channels by category defaults, explicit request, and preferences."""
    stage = "route_notification"
    diagnostics: list[dict[str, Any]] = []
    if not isinstance(notification, Mapping):
        return _refusal(stage, [_diag("INVALID_NOTIFICATION", "notification must be a mapping",
                                      "notification")], channels=[], dedup_key=None, route_id=None)
    notification_id = _clean_text(notification.get("notification_id"))
    if notification_id is None:
        diagnostics.append(_diag("INVALID_NOTIFICATION_ID", "notification_id must be non-empty",
                                 "notification_id"))
    recipient = _clean_text(notification.get("recipient"))
    if recipient is None:
        diagnostics.append(_diag("INVALID_RECIPIENT", "recipient must be non-empty", "recipient"))
    category = notification.get("category")
    if category not in CATEGORY_CHANNELS:
        diagnostics.append(_diag("UNKNOWN_CATEGORY", f"category must be one of {sorted(CATEGORY_CHANNELS)}",
                                 "category"))
        category = None
    body = notification.get("body")
    if not isinstance(body, str) or not body.strip():
        diagnostics.append(_diag("INVALID_BODY", "body must be a non-empty string", "body"))
    subject = notification.get("subject")
    if subject is not None and not isinstance(subject, str):
        diagnostics.append(_diag("INVALID_SUBJECT", "subject must be a string or null", "subject"))
    requested: list[str] | None = None
    raw_channels = notification.get("channels")
    if raw_channels is not None:
        if not isinstance(raw_channels, (list, tuple)) or not raw_channels:
            diagnostics.append(_diag("INVALID_CHANNELS", "channels must be a non-empty list", "channels"))
        else:
            collected: list[str] = []
            for index, item in enumerate(raw_channels):
                if not isinstance(item, str) or item not in CHANNELS:
                    diagnostics.append(_diag("UNKNOWN_CHANNEL", f"channel must be one of {list(CHANNELS)}",
                                             f"channels[{index}]"))
                elif item not in collected:
                    collected.append(item)
            if collected:
                requested = collected
    raw_dedup = notification.get("dedup_key")
    if raw_dedup is None:
        dedup_key = notification_id
    else:
        dedup_key = _clean_text(raw_dedup)
        if dedup_key is None:
            diagnostics.append(_diag("INVALID_DEDUP_KEY", "dedup_key must be non-empty", "dedup_key"))
    prefs: dict[str, bool] = {}
    if preferences is not None:
        if not isinstance(preferences, Mapping):
            diagnostics.append(_diag("INVALID_PREFERENCES", "preferences must be a mapping", "preferences"))
        elif recipient is not None and recipient in preferences:
            raw_pref = preferences[recipient]
            if not isinstance(raw_pref, Mapping):
                diagnostics.append(_diag("INVALID_PREFERENCES", "recipient preferences must be a mapping",
                                         "preferences"))
            else:
                for key, flag in raw_pref.items():
                    if key not in CHANNELS:
                        diagnostics.append(_diag("INVALID_PREFERENCE", f"unknown channel {key!r}", "preferences"))
                    elif not isinstance(flag, bool):
                        diagnostics.append(_diag("INVALID_PREFERENCE",
                                                 f"preference for {key!r} must be boolean",
                                                 f"preferences.{key}"))
                    else:
                        prefs[key] = flag
    if diagnostics or notification_id is None or recipient is None or category is None \
            or not isinstance(body, str) or dedup_key is None:
        return _refusal(stage, diagnostics, channels=[], dedup_key=dedup_key, route_id=None)
    candidates_set = set(requested) if requested is not None else set(CATEGORY_CHANNELS[category])
    candidates = [channel for channel in CHANNELS if channel in candidates_set]
    defaults = set(CATEGORY_OPT_IN[category])
    selected = [channel for channel in candidates
                if prefs.get(channel, channel in defaults)]
    route_payload = {"notification_id": notification_id, "recipient": recipient, "category": category,
                     "dedup_key": dedup_key, "channels": selected}
    route_id = "RTE-" + _digest(route_payload, 16)
    if not selected:
        warning = _diag("NO_ELIGIBLE_CHANNEL", "no requested channel is enabled for this recipient",
                        "preferences", "warning")
        return {"ok": True, "stage": stage, "status": "suppressed", "notification_id": notification_id,
                "recipient": recipient, "category": category, "subject": subject, "dedup_key": dedup_key,
                "route_id": route_id, "channels": [], "diagnostics": [warning]}
    channels = [{"channel": channel, "recipient": recipient, "subject": subject, "body": body}
                for channel in selected]
    return {"ok": True, "stage": stage, "status": "routed", "notification_id": notification_id,
            "recipient": recipient, "category": category, "subject": subject, "dedup_key": dedup_key,
            "route_id": route_id, "channels": channels, "diagnostics": []}


class DeliveryCenter:
    """Pure in-memory provider policy, retry configuration, and deduplication records."""

    def __init__(self, provider_policy: Mapping[str, Any] | None = None,
                 max_attempts: int = 3, retry_backoff_seconds: int = 60) -> None:
        if not _is_int(max_attempts) or max_attempts <= 0:
            raise SystemError("max_attempts must be a positive integer")
        if not _is_int(retry_backoff_seconds) or retry_backoff_seconds < 0:
            raise SystemError("retry_backoff_seconds must be a non-negative integer")
        policy: dict[str, int] = {}
        if provider_policy is not None:
            if not isinstance(provider_policy, Mapping):
                raise SystemError("provider_policy must be a mapping")
            for channel, config in provider_policy.items():
                if channel not in CHANNELS:
                    raise SystemError(f"provider_policy channel {channel!r} is unknown")
                if not isinstance(config, Mapping):
                    raise SystemError(f"provider policy for {channel!r} must be a mapping")
                fails = config.get("fail_attempts", 0)
                if not _is_int(fails) or fails < 0:
                    raise SystemError(f"fail_attempts for {channel!r} must be a non-negative integer")
                policy[channel] = fails
        self.policy = policy
        self.max_attempts = max_attempts
        self.retry_backoff_seconds = retry_backoff_seconds
        self._dedup: dict[str, dict[str, Any]] = {}

    def dedup_keys(self) -> list[str]:
        return sorted(self._dedup)


def deliver_notification(route: Mapping[str, Any], center: DeliveryCenter,
                         clock: Callable[[], datetime] | None = None) -> dict[str, Any]:
    """Deliver a routed notification with deterministic retries and deduplication."""
    stage = "deliver_notification"
    if not isinstance(center, DeliveryCenter):
        return _refusal(stage, [_diag("INVALID_CENTER", "center must be a DeliveryCenter", "center")],
                        duplicate=False, deliveries=[], dedup_key=None)
    if not isinstance(route, Mapping) or not route.get("ok") or route.get("status") not in ("routed", "suppressed"):
        return _refusal(stage, [_diag("INVALID_ROUTE", "route must be a successful routed or suppressed result",
                                      "route")], duplicate=False, deliveries=[], dedup_key=None)
    dedup_key = _clean_text(route.get("dedup_key"))
    if dedup_key is None:
        return _refusal(stage, [_diag("INVALID_ROUTE", "route needs a non-empty dedup_key", "route")],
                        duplicate=False, deliveries=[], dedup_key=None)
    if route["status"] == "suppressed":
        return {"ok": True, "stage": stage, "status": "suppressed", "duplicate": False,
                "deliveries": [], "dedup_key": dedup_key, "channels_delivered": [],
                "channels_failed": [], "attempt_count": 0, "diagnostics": []}
    raw_channels = route.get("channels")
    if not isinstance(raw_channels, (list, tuple)) or not raw_channels:
        return _refusal(stage, [_diag("INVALID_ROUTE", "routed notification needs channels", "route")],
                        duplicate=False, deliveries=[], dedup_key=dedup_key)
    payload = {"notification_id": route.get("notification_id"), "recipient": route.get("recipient"),
               "category": route.get("category"), "dedup_key": dedup_key,
               "channels": [{key: channel.get(key) for key in ("channel", "recipient", "subject", "body")}
                            for channel in raw_channels if isinstance(channel, Mapping)]}
    fingerprint = _digest(payload, 64)
    existing = center._dedup.get(dedup_key)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay.update({"status": "duplicate", "duplicate": True})
            return replay
        return _refusal(stage, [_diag("DEDUP_CONFLICT",
                                      "dedup_key already delivered with different content", "dedup_key")],
                        duplicate=False, deliveries=[], dedup_key=dedup_key)
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(stage, [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
                        duplicate=False, deliveries=[], dedup_key=dedup_key)
    deliveries: list[dict[str, Any]] = []
    attempt_count = 0
    for channel_payload in raw_channels:
        if not isinstance(channel_payload, Mapping) or channel_payload.get("channel") not in CHANNELS:
            return _refusal(stage, [_diag("INVALID_ROUTE", "route channel payload is malformed", "route")],
                            duplicate=False, deliveries=[], dedup_key=dedup_key)
        channel = channel_payload["channel"]
        fail_attempts = center.policy.get(channel, 0)
        attempts: list[dict[str, Any]] = []
        delivered = False
        for attempt in range(1, center.max_attempts + 1):
            at = (moment + timedelta(seconds=center.retry_backoff_seconds * (attempt - 1))).isoformat()
            ok_attempt = attempt > fail_attempts
            attempts.append({"attempt": attempt, "ok": ok_attempt, "at": at})
            attempt_count += 1
            if ok_attempt:
                delivered = True
                break
        provider_ref = None
        if delivered:
            provider_ref = "PRV-" + _digest({"channel": channel, "recipient": channel_payload.get("recipient"),
                                             "body": channel_payload.get("body"),
                                             "attempts": len(attempts)}, 12)
        deliveries.append({"channel": channel, "status": "delivered" if delivered else "failed",
                           "attempts": attempts, "attempt_count": len(attempts),
                           "provider_ref": provider_ref,
                           "error": None if delivered else "PROVIDER_FAILURE"})
    delivered_channels = [item["channel"] for item in deliveries if item["status"] == "delivered"]
    failed_channels = [item["channel"] for item in deliveries if item["status"] == "failed"]
    if not failed_channels:
        status = "delivered"
    elif delivered_channels:
        status = "partial"
    else:
        status = "failed"
    result = {"ok": True, "stage": stage, "status": status, "duplicate": False,
              "deliveries": deliveries, "dedup_key": dedup_key, "channels_delivered": delivered_channels,
              "channels_failed": failed_channels, "attempt_count": attempt_count, "diagnostics": []}
    center._dedup[dedup_key] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def notification_report(runs: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
    """Aggregate notification run records into deterministic delivery and retry counters."""
    stage = "notification_report"
    if runs is None:
        runs = ()
    if not isinstance(runs, Sequence) or isinstance(runs, (str, bytes)):
        return _refusal(stage, [_diag("INVALID_RUNS", "runs must be a sequence of run mappings", "runs")],
                        summary={}, notifications=[])
    status_counts: dict[str, int] = {}
    channels_delivered = {channel: 0 for channel in CHANNELS}
    channels_failed = {channel: 0 for channel in CHANNELS}
    total_attempts = total_retries = duplicate_count = 0
    rows: list[dict[str, Any]] = []
    for index, run in enumerate(runs):
        if not isinstance(run, Mapping):
            return _refusal(stage, [_diag("INVALID_RUN", "each run must be a mapping", f"runs[{index}]")],
                            summary={}, notifications=[])
        status = run.get("status")
        if not isinstance(status, str) or not status:
            return _refusal(stage, [_diag("INVALID_RUN", "run status must be a non-empty string",
                                          f"runs[{index}]")], summary={}, notifications=[])
        status_counts[status] = status_counts.get(status, 0) + 1
        duplicate = bool(run.get("duplicate", False))
        duplicate_count += 1 if duplicate else 0
        delivery = run.get("delivery") if isinstance(run.get("delivery"), Mapping) else {}
        run_attempts = int(delivery.get("attempt_count", 0) or 0)
        total_attempts += run_attempts
        delivered = delivery.get("channels_delivered", []) if isinstance(delivery, Mapping) else []
        failed = delivery.get("channels_failed", []) if isinstance(delivery, Mapping) else []
        for channel in delivered if isinstance(delivered, (list, tuple)) else []:
            if channel in channels_delivered:
                channels_delivered[channel] += 1
        for channel in failed if isinstance(failed, (list, tuple)) else []:
            if channel in channels_failed:
                channels_failed[channel] += 1
        retries = max(0, run_attempts - len(delivered if isinstance(delivered, (list, tuple)) else []))
        total_retries += retries
        rows.append({"notification_id": run.get("notification_id"), "status": status,
                     "duplicate": duplicate, "channels_delivered": list(delivered) if isinstance(delivered, (list, tuple)) else [],
                     "channels_failed": list(failed) if isinstance(failed, (list, tuple)) else [],
                     "attempts": run_attempts, "retries": retries})
    summary = {"runs": len(rows), "statuses": dict(sorted(status_counts.items())),
               "duplicates": duplicate_count, "channels_delivered": channels_delivered,
               "channels_failed": channels_failed, "total_attempts": total_attempts,
               "total_retries": total_retries}
    return {"ok": True, "stage": stage, "status": "reported", "summary": summary,
            "notifications": rows, "diagnostics": []}


class ModuleRuntime:
    """Validated runtime module that installs and invokes capability handlers."""

    def __init__(self, spec: ModuleSpec) -> None:
        self.spec = spec
        self._handlers: dict[str, Callable[..., dict[str, Any]]] = {}

    def install(self, capability: str, handler: Callable[..., dict[str, Any]]) -> None:
        if capability not in self.spec.capabilities:
            raise SystemError(f"capability {capability!r} is not declared by {self.spec.id!r}")
        if capability in self._handlers:
            raise SystemError(f"capability {capability!r} is already installed")
        if not callable(handler):
            raise SystemError(f"handler for {capability!r} is not callable")
        self._handlers[capability] = handler

    def validate_wiring(self) -> dict[str, Any]:
        installed = [cap for cap in self.spec.capabilities if cap in self._handlers]
        missing = [cap for cap in self.spec.capabilities if cap not in self._handlers]
        return {"module": self.spec.id, "ok": not missing, "installed": installed, "missing": missing}

    def invoke(self, capability: str, **kwargs: Any) -> dict[str, Any]:
        handler = self._handlers.get(capability)
        if handler is None:
            raise SystemError(f"module {self.spec.id!r} has no installed {capability!r} handler")
        return handler(**kwargs)


class SystemRuntime:
    """Composition root holding pure in-memory models and wired capability handlers."""

    def __init__(self, preferences: Mapping[str, Any] | None = None, refund_cents: int = 5_000,
                 carrier: str = "standard", simulate_escalation: bool = True,
                 clock: FixedClock | None = None, inventory: InventoryStore | None = None) -> None:
        self.clock = clock or FixedClock()
        if not _is_int(refund_cents) or refund_cents < 0:
            raise SystemError("refund_cents must be a non-negative integer")
        if carrier not in CARRIERS:
            raise SystemError(f"unknown carrier: {carrier}")
        if not isinstance(simulate_escalation, bool):
            raise SystemError("simulate_escalation must be a boolean")
        self.inventory = inventory or InventoryStore({
            "SKU-1": {"on_hand": 10, "weight_grams": 400},
            "SKU-2": {"on_hand": 5, "weight_grams": 9_000},
        })
        self.billing = BillingLedger()
        self.approvals = ApprovalLedger()
        self.center = DeliveryCenter()
        self.preferences = copy.deepcopy(dict(preferences)) if preferences is not None else {
            "acme": {"email": True, "sms": False, "push": False},
            "ada": {"email": True, "sms": True, "push": False},
        }
        self.refund_cents = refund_cents
        self.carrier = carrier
        self.simulate_escalation = simulate_escalation
        self.trace: list[dict[str, Any]] = []
        self.fulfillment_runs: list[dict[str, Any]] = []
        self.notification_runs: list[dict[str, Any]] = []
        self.modules: dict[str, ModuleRuntime] = {
            spec.id: ModuleRuntime(spec) for spec in MODULE_SPECS
        }
        self._wire()

    def _wire(self) -> None:
        self.modules["example-system"].install("validate_order", lambda order: validate_order(order))
        self.modules["example-system"].install("charge_order", lambda order: charge_order(order))
        self.modules["example-system"].install("fulfil_order", lambda order: self._fulfil_via_modules(order))
        self.modules["example-system"].install("orchestrate", lambda order: self.orchestrate(order))
        fulfillment = self.modules["example-fulfillment-system"]
        fulfillment.install("reserve_inventory", lambda order: reserve_inventory(order, self.inventory))
        fulfillment.install("pack_shipment", lambda reservation, max_box_weight_grams=15_000:
                            pack_shipment(reservation, max_box_weight_grams))
        fulfillment.install("dispatch_shipment", lambda packing, carrier:
                            dispatch_shipment(packing, carrier, self.clock, self.inventory))
        fulfillment.install("fulfillment_report", lambda: fulfillment_report(self.fulfillment_runs))
        billing = self.modules["example-billing-system"]
        billing.install("calculate_invoice", lambda request: calculate_invoice(request, self.billing, self.clock))
        billing.install("apply_payment", lambda payment: apply_payment(payment, self.billing, self.clock))
        billing.install("issue_refund", lambda refund: issue_refund(refund, self.billing, self.clock))
        billing.install("billing_report", lambda: billing_report(self.billing))
        approval = self.modules["example-approval-system"]
        approval.install("submit_request", lambda request: submit_request(request, self.approvals, self.clock))
        approval.install("decide_request", lambda decision: decide_request(decision, self.approvals, self.clock))
        approval.install("escalate_request", lambda escalation:
                         escalate_request(escalation, self.approvals, self.clock))
        approval.install("approval_report", lambda: approval_report(self.approvals, self.clock))
        notification = self.modules["example-notification-system"]
        notification.install("compose_message", lambda message: compose_message(message))
        notification.install("route_notification", lambda notification_payload, preferences=None:
                             route_notification(notification_payload, self.preferences
                                                if preferences is None else preferences))
        notification.install("deliver_notification", lambda route: deliver_notification(route, self.center, self.clock))
        notification.install("notification_report", lambda: notification_report(self.notification_runs))

    def validate_wiring(self) -> dict[str, Any]:
        modules = [module.validate_wiring() for module in self.modules.values()]
        return {"ok": all(item["ok"] for item in modules), "modules": modules}

    def invoke(self, module_id: str, capability: str, **kwargs: Any) -> dict[str, Any]:
        module = self.modules.get(module_id)
        if module is None:
            raise SystemError(f"unknown module: {module_id}")
        return module.invoke(capability, **kwargs)

    def _call(self, module_id: str, capability: str, **kwargs: Any) -> dict[str, Any]:
        result = self.invoke(module_id, capability, **kwargs)
        self.trace.append({"step": len(self.trace) + 1, "module": module_id,
                           "capability": capability, "ok": bool(result.get("ok")),
                           "status": result.get("status")})
        return result

    def _fulfil_via_modules(self, order: Mapping[str, Any]) -> dict[str, Any]:
        stage = "fulfil_order"
        if not isinstance(order, Mapping):
            return _refusal(stage, [_diag("INVALID_ORDER", "order must be a mapping", "order")],
                            failed_stage="reserve_inventory", order_id=None, reservation={}, packing={},
                            dispatch={}, compensations=[], shipment={})
        order_id = _clean_text(order.get("order_id")) or ""
        reserved = self._call("example-fulfillment-system", "reserve_inventory", order=order)
        if not reserved.get("ok"):
            return {**reserved, "stage": stage, "failed_stage": "reserve_inventory", "order_id": order_id,
                    "reservation": reserved.get("reservation", {}), "packing": {}, "dispatch": {},
                    "compensations": [], "shipment": {}}
        reservation = reserved["reservation"]
        if reserved.get("replayed") and reservation.get("status") == "committed":
            shipped = self.inventory._shipped.get(order_id)
            if shipped is not None:
                replay = copy.deepcopy(shipped)
                replay["replayed"] = True
                return replay
        packed = self._call("example-fulfillment-system", "pack_shipment", reservation=reservation)
        if not packed.get("ok"):
            release = self.inventory.release(reservation["reservation_id"])
            compensations = [{"type": "release_inventory", "ok": bool(release.get("ok")),
                              "reservation_id": reservation["reservation_id"]}]
            return _refusal(stage, packed["diagnostics"], failed_stage="pack_shipment", order_id=order_id,
                            reservation=reservation, packing={}, dispatch={}, compensations=compensations,
                            shipment={})
        packing = packed["packing"]
        dispatched = self._call("example-fulfillment-system", "dispatch_shipment",
                                packing=packing, carrier=self.carrier)
        if not dispatched.get("ok"):
            release = self.inventory.release(reservation["reservation_id"])
            compensations = [
                {"type": "cancel_packing", "ok": True, "packing_id": packing["packing_id"]},
                {"type": "release_inventory", "ok": bool(release.get("ok")),
                 "reservation_id": reservation["reservation_id"]},
            ]
            return _refusal(stage, dispatched["diagnostics"], failed_stage="dispatch_shipment",
                            order_id=order_id, reservation=reservation, packing=packing, dispatch={},
                            compensations=compensations, shipment={})
        dispatch = dispatched["dispatch"]
        result = {"ok": True, "stage": stage, "status": "dispatched", "failed_stage": None,
                  "replayed": False, "order_id": order_id, "reservation": reservation,
                  "packing": packing, "dispatch": dispatch, "compensations": [],
                  "shipment": _shipment_from(dispatch, packing), "diagnostics": []}
        self.inventory._shipped[order_id] = copy.deepcopy(result)
        return result

    def orchestrate(self, order: Mapping[str, Any]) -> dict[str, Any]:
        """Run validate -> charge -> approve -> fulfil -> bill -> notify -> report lifecycle."""
        stages: dict[str, Any] = {}
        context: dict[str, Any] = {"order_id": None, "total_cents": 0, "compensations": []}

        def reject(stage_name: str, result: Mapping[str, Any]) -> dict[str, Any]:
            diagnostics = [copy.deepcopy(dict(item)) for item in result.get("diagnostics", [])
                           if isinstance(item, Mapping)]
            if not diagnostics:
                diagnostics = [_diag("STAGE_REFUSED", str(result.get("reason") or f"{stage_name} refused"),
                                     stage_name)]
            reason = diagnostics[0].get("message", f"{stage_name} refused")
            self.trace.append({"step": len(self.trace) + 1, "module": "example-system",
                               "capability": "orchestrate", "ok": False, "status": "rejected"})
            return {"ok": False, "status": "rejected", "failed_stage": stage_name, "reason": reason,
                    "order_id": context["order_id"], "total_cents": context["total_cents"],
                    "stages": copy.deepcopy(stages), "reports": {}, "trace": copy.deepcopy(self.trace),
                    "diagnostics": diagnostics, "compensations": copy.deepcopy(context["compensations"])}

        if not isinstance(order, Mapping):
            return reject("validate_order", {"diagnostics": [_diag("INVALID_ORDER",
                                                                     "order must be a mapping", "order")]})
        staged = copy.deepcopy(dict(order))
        context["order_id"] = staged.get("order_id")
        validated = self._call("example-system", "validate_order", order=staged)
        stages["validate_order"] = validated
        if not validated.get("ok"):
            return reject("validate_order", validated)
        total = validated["total_cents"]
        context["total_cents"] = total
        staged["total_cents"] = total
        staged["total"] = total
        charged = self._call("example-system", "charge_order", order=staged)
        stages["charge_order"] = charged
        if not charged.get("ok"):
            return reject("charge_order", charged)
        request_id = _clean_text(staged.get("approval_request_id")) or f"REQ-{staged['order_id']}"
        submitted = self._call("example-approval-system", "submit_request", request={
            "request_id": request_id, "requester": staged["customer"],
            "title": f"Order {staged['order_id']}", "category": "order", "amount_cents": total})
        stages["submit_request"] = submitted
        if not submitted.get("ok"):
            return reject("submit_request", submitted)
        current = submitted["request"]
        if self.simulate_escalation:
            self.clock.advance(hours=self.approvals.policy["stages"][0]["sla_hours"] + 1)
            escalated = self._call("example-approval-system", "escalate_request", escalation={
                "request_id": request_id, "reason": "stage SLA elapsed", "requested_by": "system"})
            stages["escalate_request"] = escalated
            if not escalated.get("ok"):
                return reject("escalate_request", escalated)
            current = escalated["request"]
        decision_number = 0
        while current.get("status") == "pending":
            decision_number += 1
            stage_name = current["current_stage"]
            role = current["current_role"]
            self.clock.advance(minutes=5)
            actor = {"manager": "dana" if self.simulate_escalation else "mark", "finance": "bob"}.get(
                stage_name, "reviewer")
            decided = self._call("example-approval-system", "decide_request", decision={
                "decision_id": f"DEC-{staged['order_id']}-{decision_number}", "request_id": request_id,
                "stage": stage_name, "actor": actor, "role": role, "outcome": "approve",
                "comment": "approved by lifecycle policy"})
            stages[f"decide_request_{decision_number}"] = decided
            if not decided.get("ok"):
                return reject("decide_request", decided)
            current = decided["request"]
        if current.get("status") != "approved":
            return reject("decide_request", {"diagnostics": [_diag("APPROVAL_INCOMPLETE",
                                                                   "approval did not complete", "request_id")]})
        fulfilment_order = {"order_id": staged["order_id"], "destination": staged["destination"],
                            "lines": [{"sku": item["sku"], "quantity": item["quantity"]}
                                      for item in staged["items"]]}
        fulfilled = self._call("example-system", "fulfil_order", order=fulfilment_order)
        stages["fulfil_order"] = fulfilled
        self.fulfillment_runs.append(copy.deepcopy(fulfilled))
        context["compensations"] = copy.deepcopy(fulfilled.get("compensations", []))
        if not fulfilled.get("ok"):
            return reject(fulfilled.get("failed_stage") or "fulfil_order", fulfilled)
        invoice_id = _clean_text(staged.get("invoice_id")) or f"INV-{staged['order_id']}"
        issued = self._call("example-billing-system", "calculate_invoice", request={
            "invoice_id": invoice_id, "customer": staged["customer"],
            "currency": staged.get("currency", "USD"),
            "lines": [{"description": item["sku"], "quantity": item["quantity"],
                       "unit_price_cents": item["unit_price_cents"]} for item in staged["items"]],
            "discount_bps": staged.get("discount_bps", 0),
            "tax_rate_bps": staged.get("tax_rate_bps", 0)})
        stages["calculate_invoice"] = issued
        if not issued.get("ok"):
            return reject("calculate_invoice", issued)
        invoice = issued["invoice"]
        paid = self._call("example-billing-system", "apply_payment", payment={
            "payment_id": _clean_text(staged.get("payment_id")) or f"PAY-{staged['order_id']}",
            "invoice_id": invoice_id, "amount_cents": invoice["total_cents"],
            "currency": invoice["currency"]})
        stages["apply_payment"] = paid
        if not paid.get("ok"):
            return reject("apply_payment", paid)
        if self.refund_cents > 0:
            refunded = self._call("example-billing-system", "issue_refund", refund={
                "refund_id": _clean_text(staged.get("refund_id")) or f"REF-{staged['order_id']}",
                "invoice_id": invoice_id, "amount_cents": self.refund_cents,
                "reason": "post-delivery goodwill", "currency": invoice["currency"]})
            stages["issue_refund"] = refunded
            if not refunded.get("ok"):
                return reject("issue_refund", refunded)
        notification_id = _clean_text(staged.get("notification_id")) or f"NTF-{staged['order_id']}"
        recipient = _clean_text(staged.get("notification_recipient")) or staged["customer"]
        composed = self._call("example-notification-system", "compose_message", message={
            "template": "Hello {name}, your order {order_id} has shipped. Total: {total} {currency}.",
            "subject": "Order {order_id} shipped",
            "variables": {"name": staged["customer"], "order_id": staged["order_id"],
                          "total": f"{total / 100:.2f}", "currency": staged.get("currency", "USD")}})
        stages["compose_message"] = composed
        if not composed.get("ok"):
            return reject("compose_message", composed)
        routed = self._call("example-notification-system", "route_notification", notification_payload={
            "notification_id": notification_id, "recipient": recipient, "category": "transactional",
            "subject": composed["subject"], "body": composed["body"]})
        stages["route_notification"] = routed
        if not routed.get("ok"):
            return reject("route_notification", routed)
        delivered = self._call("example-notification-system", "deliver_notification", route=routed)
        stages["deliver_notification"] = delivered
        if not delivered.get("ok"):
            return reject("deliver_notification", delivered)
        self.notification_runs.append({
            "notification_id": notification_id, "status": delivered["status"],
            "duplicate": bool(delivered.get("duplicate", False)), "compose": composed,
            "route": routed, "delivery": delivered,
            "diagnostics": copy.deepcopy(routed.get("diagnostics", [])) +
            copy.deepcopy(delivered.get("diagnostics", []))})
        if delivered["status"] in ("failed", "rejected"):
            return reject("deliver_notification", {"diagnostics": delivered.get("diagnostics") or [
                _diag("DELIVERY_FAILED", "all notification channels failed", "notification_id")]})
        reports = {
            "fulfillment": self._call("example-fulfillment-system", "fulfillment_report"),
            "billing": self._call("example-billing-system", "billing_report"),
            "approval": self._call("example-approval-system", "approval_report"),
            "notification": self._call("example-notification-system", "notification_report"),
        }
        for report in reports.values():
            if not report.get("ok"):
                return reject("reporting", report)
        self.trace.append({"step": len(self.trace) + 1, "module": "example-system",
                           "capability": "orchestrate", "ok": True, "status": "fulfilled"})
        return {"ok": True, "status": "fulfilled", "failed_stage": None, "reason": None,
                "order_id": staged["order_id"], "total_cents": total, "stages": copy.deepcopy(stages),
                "reports": copy.deepcopy(reports), "trace": copy.deepcopy(self.trace),
                "diagnostics": [], "compensations": copy.deepcopy(fulfilled.get("compensations", []))}


def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo lifecycle mode."""
    if mode not in VALID_MODES:
        raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [item.format() for item in report.diagnostics if item.severity == "error"]
    warnings = [item.format() for item in report.diagnostics if item.severity == "warning"]
    result: dict[str, Any] = {
        "status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities),
        "edges": [list(edge) for edge in report.edges],
        "dependencies": {key: list(value) for key, value in report.dependencies.items()},
        "diagnostics": [item.to_dict() for item in report.diagnostics],
        "errors": errors, "warnings": warnings,
    }
    if not report.ok:
        result["reason"] = "invalid composition"
        return result
    if mode in ("validate", "inventory"):
        result["inventory"] = inventory()
        return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update({"status": "error", "reason": "invalid payload",
                       "errors": errors + ["INVALID_PAYLOAD: payload must be an object"]})
        return result
    options = dict(payload or {})
    allowed = {"order", "preferences", "refund_cents", "carrier", "simulate_escalation"}
    unknown = sorted(set(options) - allowed)
    if unknown:
        result.update({"status": "error", "reason": "unknown payload keys",
                       "errors": errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]})
        return result
    refund_cents = options.get("refund_cents", 5_000)
    carrier = options.get("carrier", "standard")
    simulate = options.get("simulate_escalation", True)
    preferences = options.get("preferences")
    payload_problems: list[str] = []
    if not _is_int(refund_cents) or refund_cents < 0:
        payload_problems.append("INVALID_PAYLOAD: refund_cents must be a non-negative integer")
    if carrier not in CARRIERS:
        payload_problems.append("INVALID_PAYLOAD: carrier must be standard, express, or freight")
    if not isinstance(simulate, bool):
        payload_problems.append("INVALID_PAYLOAD: simulate_escalation must be a boolean")
    if preferences is not None and not isinstance(preferences, Mapping):
        payload_problems.append("INVALID_PAYLOAD: preferences must be an object")
    order = copy.deepcopy(DEFAULT_ORDER)
    if "order" in options:
        if not isinstance(options["order"], Mapping):
            payload_problems.append("INVALID_PAYLOAD: order must be an object")
        else:
            order.update(copy.deepcopy(dict(options["order"])))
    if payload_problems:
        result.update({"status": "error", "reason": "invalid payload",
                       "errors": errors + payload_problems})
        return result
    try:
        runtime = SystemRuntime(preferences=preferences, refund_cents=refund_cents,
                                carrier=carrier, simulate_escalation=simulate)
        wiring = runtime.validate_wiring()
        if not wiring["ok"]:
            missing = [item["module"] for item in wiring["modules"] if not item["ok"]]
            raise SystemError(f"incomplete wiring for modules: {', '.join(missing)}")
        outcome = runtime.invoke("example-system", "orchestrate", order=order)
    except SystemError as exc:
        result.update({"status": "error", "reason": "invalid demo configuration",
                       "errors": errors + [f"SYSTEM_ERROR: {exc}"]})
        return result
    result["result"] = outcome
    result["trace"] = outcome["trace"]
    if not outcome["ok"]:
        result["status"] = "rejected"
        result["reason"] = outcome["reason"]
        result["errors"] = errors + [
            f"[{item['severity']}] {item['code']}: {item['message']}"
            for item in outcome["diagnostics"]
        ]
    return result
```

## Tests

### Input

```yaml
mode: demo
```

### Expected

```yaml
status: ok
result:
  status: fulfilled
  total_cents: 75000
module_count: 5
```

```python
def _spec(module_id="m", **overrides):
    values = {
        "id": module_id,
        "name": "Module",
        "contract": "Contract",
        "capabilities": ("cap_one",),
        "inputs": ("input",),
        "outputs": ("output",),
        "requires": (),
        "guarantees": ("Guaranteed behavior",),
        "requirements": ("Requirement",),
    }
    values.update(overrides)
    return ModuleSpec(**values)


def test_system_composition():
    report = validate_composition()
    assert report.ok
    assert report.modules == MODULES
    assert report.order == (
        "example-system",
        "example-fulfillment-system",
        "example-billing-system",
        "example-approval-system",
        "example-notification-system",
    )
    assert len(report.order) == 5
    assert len(report.edges) == 4
    assert set(MODULE_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(report.capabilities)
    assert len(MODULE_CAPABILITIES) == 20


def test_registry_validation_errors():
    duplicate = MODULE_SPECS + (MODULE_SPECS[0],)
    assert "DUPLICATE_MODULE_ID" in {d.code for d in validate_registry(duplicate)}
    conflict = MODULE_SPECS + (_spec("extra", capabilities=("validate_order",)),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    local = (_spec("local", capabilities=("dup", "dup")),)
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry(local)}
    empty = (_spec("empty", name=" ", contract="", inputs=(), guarantees=(), requirements=()),)
    codes = {d.code for d in validate_registry(empty)}
    assert {"EMPTY_MODULE_NAME", "EMPTY_CONTRACT", "EMPTY_INPUTS",
            "EMPTY_GUARANTEES", "EMPTY_REQUIREMENTS"} <= codes
    broken = (_spec("broken", requires=("missing",)),)
    assert "UNKNOWN_REQUIREMENT" in {d.code for d in validate_registry(broken)}
    own = (_spec("self", requires=("self",)),)
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry(own)}


def test_graph_cycle_and_edge_validation():
    a = _spec("a", requires=("b",))
    b = _spec("b", capabilities=("b1",), requires=("a",))
    order, diagnostics = topological_order((a, b))
    assert order == ()
    assert any(d.code == "MODULE_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok
    assert "DANGLING_EDGE_TARGET" in {d.code for d in report.diagnostics}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok"
    assert validated["inventory"]["count"] == 5
    caps = validated["inventory"]["capabilities"]
    assert caps["validate_order"] == ["example-system"]
    assert caps["reserve_inventory"] == ["example-fulfillment-system"]
    assert caps["calculate_invoice"] == ["example-billing-system"]
    assert caps["escalate_request"] == ["example-approval-system"]
    assert caps["compose_message"] == ["example-notification-system"]
    assert len(caps) == 20
    inv = run_system("inventory")
    assert inv["mode"] == "inventory"
    modules = inv["inventory"]["modules"]
    assert [item["id"] for item in modules] == list(MODULES)
    assert all(item["guarantees"] and item["requirements"] for item in modules)
    assert inv["inventory"]["totals"]["module_count"] == 5


def test_demo_lifecycle_success_and_determinism():
    result = run_system("demo")
    assert result["status"] == "ok"
    assert result["result"]["status"] == "fulfilled"
    assert result["result"]["total_cents"] == 75_000
    assert result["result"]["failed_stage"] is None
    trace = result["result"]["trace"]
    assert all(step["ok"] for step in trace)
    called = {step["capability"] for step in trace}
    assert set(MODULE_CAPABILITIES) | {"orchestrate"} == called
    reports = result["result"]["reports"]
    assert reports["fulfillment"]["summary"]["dispatched"] == 1
    assert reports["fulfillment"]["summary"]["units"] == 5
    assert reports["billing"]["summary"]["total_invoiced_cents"] == 75_000
    assert reports["billing"]["summary"]["net_collected_cents"] == 70_000
    assert reports["billing"]["summary"]["invoices_by_status"]["partially_refunded"] == 1
    assert reports["approval"]["summary"]["approved"] == 1
    assert reports["approval"]["summary"]["escalation_events"] == 1
    assert reports["notification"]["summary"]["statuses"] == {"delivered": 1}
    assert run_system("demo") == run_system("demo")


def test_demo_payload_options_and_refusal_paths():
    small = {
        "order_id": "ORD-9001",
        "customer": "acme",
        "destination": "DE-BERLIN",
        "items": [{"sku": "SKU-1", "quantity": 1, "unit_price_cents": 2_500}],
    }
    result = run_system("demo", {"order": small, "refund_cents": 0,
                                 "carrier": "express", "simulate_escalation": False})
    assert result["status"] == "ok"
    assert result["result"]["stages"]["charge_order"]["capture_id"].startswith("CAP-")
    called = {step["capability"] for step in result["result"]["trace"]}
    assert "escalate_request" not in called
    assert "issue_refund" not in called
    assert result["result"]["reports"]["approval"]["summary"]["approved"] == 1
    refunded = run_system("demo", {"order": small, "refund_cents": 5_000})
    assert refunded["status"] == "rejected"
    assert refunded["result"]["failed_stage"] == "issue_refund"
    assert any(d["code"] == "REFUND_EXCEEDS_PAID"
               for d in refunded["result"]["diagnostics"])
    invalid = run_system("demo", {"order": {**small, "items": []}})
    assert invalid["status"] == "rejected"
    assert invalid["result"]["failed_stage"] == "validate_order"
    assert "INVALID_ITEMS" in {d["code"] for d in invalid["result"]["diagnostics"]}


def test_order_and_charge_handlers():
    order = copy.deepcopy(DEFAULT_ORDER)
    validated = validate_order(order)
    assert validated["ok"] and validated["total_cents"] == 75_000
    assert validate_order({**order, "card_last4": "4242", "credit_limit": 10})["diagnostics"][0]["code"] == "CREDIT_LIMIT"
    assert validate_order({**order, "items": [{"sku": "SKU-1", "quantity": 0, "unit_price_cents": 1}]})["diagnostics"][0]["code"] == "INVALID_QUANTITY"
    charged = charge_order({**order, "total_cents": 75_000})
    assert charged["ok"] and charged["capture_id"].startswith("CAP-")
    assert charge_order({**order, "total_cents": 75_000, "card_last4": "42"})["diagnostics"][0]["code"] == "INVALID_CARD"
    assert charge_order({**order, "total_cents": MAX_CAPTURE_CENTS + 1})["diagnostics"][0]["code"] == "CAPTURE_LIMIT"


def test_fulfilment_handlers_compensation_and_report():
    clock = FixedClock()
    store = InventoryStore({"SKU-1": {"on_hand": 3, "weight_grams": 400},
                            "HEAVY": {"on_hand": 1, "weight_grams": 20_000}})
    order = {"order_id": "ORD-1", "destination": "DE-BERLIN",
             "lines": [{"sku": "SKU-1", "quantity": 2}]}
    result = fulfil_order(order, store, clock, "express")
    assert result["status"] == "dispatched"
    assert store.snapshot()["SKU-1"] == {"on_hand": 1, "reserved": 0, "weight_grams": 400}
    replay = fulfil_order(order, store, clock, "express")
    assert replay["ok"] and replay["status"] == "dispatched"
    assert store.snapshot()["SKU-1"]["on_hand"] == 1
    insufficient = fulfil_order({"order_id": "ORD-2", "destination": "DE-BERLIN",
                                 "lines": [{"sku": "SKU-1", "quantity": 9}]}, store, clock)
    assert insufficient["failed_stage"] == "reserve_inventory"
    assert "INSUFFICIENT_STOCK" in {d["code"] for d in insufficient["diagnostics"]}
    heavy = fulfil_order({"order_id": "ORD-3", "destination": "US-NYC",
                          "lines": [{"sku": "HEAVY", "quantity": 1}]}, store, clock)
    assert heavy["failed_stage"] == "pack_shipment"
    assert [c["type"] for c in heavy["compensations"]] == ["release_inventory"]
    assert store.snapshot()["HEAVY"]["reserved"] == 0
    bad_carrier = fulfil_order({"order_id": "ORD-4", "destination": "US-NYC",
                                "lines": [{"sku": "SKU-1", "quantity": 1}]}, store, clock, "drone")
    assert bad_carrier["failed_stage"] == "dispatch_shipment"
    assert [c["type"] for c in bad_carrier["compensations"]] == ["cancel_packing", "release_inventory"]
    assert store.snapshot()["SKU-1"]["on_hand"] == 1 and store.snapshot()["SKU-1"]["reserved"] == 0
    report = fulfillment_report([result, heavy, bad_carrier])
    assert report["summary"]["dispatched"] == 1
    assert report["summary"]["rejected"] == 2
    assert report["summary"]["compensations"] == 3
    assert report["summary"]["units"] == 2


def test_billing_handlers_math_idempotency_and_refunds():
    clock = FixedClock()
    ledger = BillingLedger()
    request = {"invoice_id": "INV-1", "customer": "acme", "currency": "usd",
               "lines": [{"description": "Consulting", "quantity": 3, "unit_price_cents": 1999}],
               "discount_bps": 750, "tax_rate_bps": 825}
    issued = calculate_invoice(request, ledger, clock)
    invoice = issued["invoice"]
    assert invoice["subtotal_cents"] == 5_997
    assert invoice["discount_cents"] == 450
    assert invoice["taxable_cents"] == 5_547
    assert invoice["tax_cents"] == 458
    assert invoice["total_cents"] == 6_005
    replay = calculate_invoice(request, ledger, clock)
    assert replay["status"] == "already_issued" and replay["replayed"]
    conflict = calculate_invoice({**request, "discount_bps": 0}, ledger, clock)
    assert conflict["diagnostics"][0]["code"] == "INVOICE_CONFLICT"
    partial = apply_payment({"payment_id": "PAY-1", "invoice_id": "INV-1", "amount_cents": 2_000},
                            ledger, clock)
    assert partial["invoice"]["status"] == "partially_paid"
    final = apply_payment({"payment_id": "PAY-2", "invoice_id": "INV-1", "amount_cents": 4_005},
                          ledger, clock)
    assert final["invoice"]["status"] == "paid"
    over = apply_payment({"payment_id": "PAY-3", "invoice_id": "INV-1", "amount_cents": 1},
                         ledger, clock)
    assert over["diagnostics"][0]["code"] == "INVOICE_PAID"
    refund = issue_refund({"refund_id": "REF-1", "invoice_id": "INV-1", "amount_cents": 1_000,
                           "reason": "goodwill"}, ledger, clock)
    assert refund["invoice"]["status"] == "partially_refunded"
    assert issue_refund({"refund_id": "REF-1", "invoice_id": "INV-1", "amount_cents": 1_000,
                         "reason": "goodwill"}, ledger, clock)["replayed"]
    too_much = issue_refund({"refund_id": "REF-2", "invoice_id": "INV-1", "amount_cents": 99_999,
                             "reason": "too much"}, ledger, clock)
    assert too_much["diagnostics"][0]["code"] == "REFUND_EXCEEDS_PAID"
    summary = billing_report(ledger)["summary"]
    assert summary["total_invoiced_cents"] == 6_005
    assert summary["net_collected_cents"] == 5_005
    assert summary["ledger_entry_count"] == 4


def test_approval_handlers_escalation_and_audit():
    clock = FixedClock()
    ledger = ApprovalLedger()
    submitted = submit_request({"request_id": "REQ-1", "requester": "alice",
                                "amount_cents": 75_000, "category": "software"}, ledger, clock)
    assert submitted["request"]["current_stage"] == "manager"
    assert [stage["name"] for stage in submitted["request"]["stages"]] == ["manager", "finance"]
    early = escalate_request({"request_id": "REQ-1", "reason": "too soon"}, ledger, clock)
    assert early["diagnostics"][0]["code"] == "NOT_OVERDUE"
    clock.advance(hours=25)
    escalated = escalate_request({"request_id": "REQ-1", "reason": "SLA elapsed",
                                  "requested_by": "ops"}, ledger, clock)
    assert escalated["status"] == "escalated"
    assert escalated["from_role"] == "manager" and escalated["to_role"] == "director"
    wrong_role = decide_request({"decision_id": "DEC-1", "request_id": "REQ-1", "stage": "manager",
                                 "actor": "mark", "role": "manager", "outcome": "approve"},
                                ledger, clock)
    assert wrong_role["diagnostics"][0]["code"] == "ROLE_NOT_AUTHORIZED"
    first = decide_request({"decision_id": "DEC-2", "request_id": "REQ-1", "stage": "manager",
                            "actor": "dana", "role": "director", "outcome": "approve"},
                           ledger, clock)
    assert first["request"]["current_stage"] == "finance"
    second = decide_request({"decision_id": "DEC-3", "request_id": "REQ-1", "stage": "finance",
                             "actor": "bob", "role": "finance", "outcome": "approve"},
                            ledger, clock)
    assert second["request"]["status"] == "approved"
    replay = decide_request({"decision_id": "DEC-3", "request_id": "REQ-1", "stage": "finance",
                             "actor": "bob", "role": "finance", "outcome": "approve"},
                            ledger, clock)
    assert replay["status"] == "already_recorded" and replay["replayed"]
    missing = submit_request({"request_id": "REQ-2", "requester": "carol",
                              "amount_cents": 1_000}, ledger, clock)
    reject_missing = decide_request({"decision_id": "DEC-4", "request_id": "REQ-2",
                                     "stage": "manager", "actor": "mark", "role": "manager",
                                     "outcome": "reject"}, ledger, clock)
    assert reject_missing["diagnostics"][0]["code"] == "MISSING_COMMENT"
    rejected = decide_request({"decision_id": "DEC-5", "request_id": "REQ-2",
                               "stage": "manager", "actor": "mark", "role": "manager",
                               "outcome": "reject", "comment": "not budgeted"}, ledger, clock)
    assert rejected["request"]["status"] == "rejected"
    summary = approval_report(ledger, clock)["summary"]
    assert summary["approved"] == 1 and summary["rejected"] == 1
    assert summary["escalation_events"] == 1
    assert summary["decision_count"] == 3
    assert missing["status"] == "submitted"


def test_notification_handlers_routing_retry_and_dedup():
    clock = FixedClock()
    composed = compose_message({"subject": "Update for {name}",
                                "template": "Hello {name}, order {order} shipped.",
                                "variables": {"name": "Ada", "order": "ORD-1"}})
    assert composed["body"] == "Hello Ada, order ORD-1 shipped."
    assert composed["variables_used"] == ["name", "order"]
    invalid = compose_message({"template": "Hello {name}", "variables": {"name": True}})
    assert invalid["diagnostics"][0]["code"] == "INVALID_VARIABLE"
    route = route_notification({"notification_id": "NTF-1", "recipient": "ada",
                                "category": "transactional", "subject": composed["subject"],
                                "body": composed["body"]},
                               {"ada": {"email": True, "sms": True, "push": False}})
    assert route["status"] == "routed"
    assert [item["channel"] for item in route["channels"]] == ["email"]
    center = DeliveryCenter({"email": {"fail_attempts": 1}}, max_attempts=3,
                            retry_backoff_seconds=60)
    delivered = deliver_notification(route, center, clock)
    assert delivered["status"] == "delivered"
    attempts = delivered["deliveries"][0]["attempts"]
    assert [a["attempt"] for a in attempts] == [1, 2]
    assert attempts[1]["at"] != attempts[0]["at"]
    duplicate = deliver_notification(route, center, clock)
    assert duplicate["status"] == "duplicate" and duplicate["duplicate"]
    suppressed = route_notification({"notification_id": "NTF-2", "recipient": "ada",
                                     "category": "transactional", "body": "Receipt"},
                                    {"ada": {"email": False}})
    assert suppressed["status"] == "suppressed"
    assert suppressed["diagnostics"][0]["code"] == "NO_ELIGIBLE_CHANNEL"
    no_work = deliver_notification(suppressed, center, clock)
    assert no_work["status"] == "suppressed" and no_work["attempt_count"] == 0
    report = notification_report([{"notification_id": "NTF-1", "status": "delivered",
                                   "delivery": delivered}])
    assert report["summary"]["total_attempts"] == 2
    assert report["summary"]["total_retries"] == 1


def test_invalid_modes_payloads_and_wiring():
    try:
        run_system("deploy")
    except SystemError:
        pass
    else:
        raise AssertionError("unknown mode must be rejected")
    bad_payload = run_system("demo", "not-an-object")
    assert bad_payload["status"] == "error"
    bad_keys = run_system("demo", {"nope": 1})
    assert bad_keys["status"] == "error" and "INVALID_PAYLOAD" in bad_keys["errors"][0]
    assert run_system("demo", {"refund_cents": -1})["status"] == "error"
    assert run_system("demo", {"carrier": "drone"})["status"] == "error"
    assert run_system("demo", {"simulate_escalation": "yes"})["status"] == "error"
    assert run_system("demo", {"order": []})["status"] == "error"
    runtime = SystemRuntime()
    wiring = runtime.validate_wiring()
    assert wiring["ok"]
    assert len(wiring["modules"]) == 5
    module = ModuleRuntime(MODULE_SPECS[0])
    module.install("validate_order", validate_order)
    assert not module.validate_wiring()["ok"]
    try:
        module.install("validate_order", validate_order)
    except SystemError:
        pass
    else:
        raise AssertionError("duplicate install must be rejected")
    assert run_system("validate") == run_system("validate")
```

## Examples

```python
report = run_system("validate")
print(report["status"], len(report["modules"]), len(report["capabilities"]))
inventory_report = run_system("inventory")["inventory"]
print(inventory_report["count"], inventory_report["order"])
result = run_system("demo")
outcome = result["result"]
print(result["status"], outcome["status"], outcome["total_cents"])
print([step["capability"] for step in outcome["trace"]])
print(outcome["reports"]["fulfillment"]["summary"])
print(outcome["reports"]["billing"]["summary"])
print(outcome["reports"]["approval"]["summary"])
print(outcome["reports"]["notification"]["summary"])
rejected = run_system("demo", {"order": {"items": []}})
print(rejected["status"], rejected["result"]["failed_stage"], rejected["errors"])
```

## Conformance

- [ ] The system composes exactly five module modules and declares every dependency in frontmatter.
- [ ] Registry validation diagnoses duplicate ids, duplicate local capabilities, ownership conflicts,
      empty metadata fields, unknown requirements, self requirements, dangling edges, self edges,
      duplicate edges, and cycles.
- [ ] Topological order is deterministic and matches the documented five-module chain.
- [ ] Inventory reports module contracts, guarantees, requirements, and unique capability ownership.
- [ ] Demo lifecycle invokes every module capability across all five modules and stops at the first refusal.
- [ ] Denied orders reject before approval, fulfilment, billing, and notification; failed fulfilment
      records reverse-order compensations and restores available stock.
- [ ] Monetary values stay integer cents; basis-point rounding is half-up integer arithmetic.
- [ ] All outputs, diagnostics, traces, hashes, and timestamps are deterministic and offline.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id or local capability | `DUPLICATE_MODULE_ID` / `DUPLICATE_LOCAL_CAPABILITY` | Remove or rename the duplicate declaration |
| Capability owned twice | `CAPABILITY_CONFLICT` | Keep capability names unique per module |
| Missing metadata field | `EMPTY_CONTRACT` / `EMPTY_GUARANTEES` / `EMPTY_REQUIREMENTS` | Document the module descriptor |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Point requirements at declared modules |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Fix the composition edge |
| Dependency cycle | `MODULE_CYCLE` | Remove the back edge that closes the cycle |
| Invalid order or credit limit | `INVALID_ITEMS` / `CREDIT_LIMIT` | Use positive items and a valid limit |
| Charge refused | `INVALID_CARD` / `CAPTURE_LIMIT` | Supply four digits or split the capture |
| Approval escalation refused | `NOT_OVERDUE` / `MAX_ESCALATIONS` | Advance the clock past the SLA or raise the cap |
| Inventory or carrier refused | `INSUFFICIENT_STOCK` / `UNKNOWN_CARRIER` | Restock, reduce quantity, or use a valid carrier |
| Billing or refund refused | `REFUND_EXCEEDS_PAID` / `PAYMENT_EXCEEDS_BALANCE` | Keep amounts within captured funds |
| Delivery or payload refused | `INVALID_PAYLOAD` / `DEDUP_CONFLICT` | Use supported keys and unique deduplication keys |

## Quick Reference

- `MODULES`: module ids in registry order.
- `MODULE_SPECS`: contracts, capabilities, guarantees, requirements, and dependencies.
- `EDGES`: directed composition edges for the five-module chain.
- `validate_composition()`: registry and graph validation report.
- `topological_order()`: deterministic order with cycle diagnostics.
- `inventory()`: module metadata and capability ownership report.
- `SystemRuntime`: composition root wiring all twenty capability handlers.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Order Processing System](./modules/system.mam)
- [Fulfillment Pipeline System](./modules/fulfillment-system.mam)
- [Billing and Invoice System](./modules/billing-system.mam)
- [Approval Workflow System](./modules/approval-system.mam)
- [Notification Dispatch System](./modules/notification-system.mam)

## References

- [system README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
