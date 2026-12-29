---
# MAM Metadata
id: example-billing-system
name: Billing and Invoice System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes integer-cent invoice calculation with discount and tax rounding,
  payment application, capped refunds, and ledger reporting in one deterministic
  billing system with idempotency, conflict detection, injected clock
  timestamps, and an append-only in-memory ledger.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - billing
  - composition

dependencies: []

capabilities:
  - calculate_invoice
  - apply_payment
  - issue_refund
  - billing_report

permissions:
  filesystem:
    - read
---

# Billing and Invoice System

## Purpose

Billing is where arithmetic, state, and audit meet. This system wires four parts around one append-only
in-memory `BillingLedger`: `calculate_invoice` performs discount and tax math in integer cents and basis points,
`apply_payment` captures payments against the outstanding balance, `issue_refund` returns captured funds within
strict caps, and `billing_report` summarizes invoices, collections, refunds, outstanding balances, and entries.
Every money-moving capability is idempotent by its own identifier and rejects conflicting payloads instead of
silently overwriting history.

The system owns the lifecycle sequence `invoice -> payments -> refunds -> report`, the trace, and the
stop-at-first-refusal rule. The parts own their validation and arithmetic and can be called independently. All
state is pure in-memory data; no network, filesystem, process, or random side effect is performed, and the clock
is injected wherever a timestamp is needed.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| invoice_id | string | Yes | Unique invoice identifier; drives invoice idempotency |
| customer | string | Yes | Non-empty customer label |
| lines | list | Yes | Non-empty list of `description`, positive integer `quantity`, and non-negative integer `unit_price_cents` |
| discount_bps | integer | No | Integer basis points from `0` to `10000`; defaults to `0` |
| tax_rate_bps | integer | No | Integer basis points from `0` to `10000`; defaults to `0` |
| currency | string | No | Three-letter currency code, normalized to uppercase; defaults to `USD` |
| payment_id / refund_id | string | Yes | Unique identifier per payment or refund; drives idempotency |
| amount_cents | integer | Yes | Positive integer amount for payments and refunds |
| reason | string | Refund only | Non-empty refund reason recorded in the ledger entry |
| case | object | System run | `invoice` request plus optional `payments` and `refunds` lists |
| clock | callable | No | Zero-argument callable returning a `datetime`; injected timestamps |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | True when the operation was accepted or replayed; false on refusal |
| status | string | Capability status (`issued`, `applied`, `refunded`, `reported`, `completed`) or `rejected` |
| replayed | boolean | True when an idempotent replay returned stored state |
| invoice | object | Invoice snapshot with computed totals, lifecycle status, paid/refunded cents, balance, and timestamps |
| summary | object | Report totals, status counts, payment/refund counts, ledger size, and per-currency buckets |
| invoices / entries | list | Sorted invoice snapshots and append-only ledger entries |
| trace | list | Ordered lifecycle steps with `stage`, `ok`, `status`, `replayed`, id, and diagnostics |
| payments / refunds | list | Capability results recorded during `BillingSystem.run` |
| diagnostics | list | Structured `code`/`severity`/`message`/`field` findings |

## Capabilities

### calculate_invoice

Validate an invoice request, compute line totals, round discount and tax half-up using integer arithmetic, and
reject zero or negative totals. When a ledger is supplied, the invoice is issued once with an `issued_at`
timestamp from the injected clock and an `invoice_issued` ledger entry; identical replays return
`already_issued`, and different content for the same id returns `INVOICE_CONFLICT`.

### apply_payment

Apply a positive payment up to the outstanding balance, advancing invoice status through `partially_paid` and
`paid`, and append a `payment` entry. Payments are idempotent by `payment_id`; identical replays return
`already_applied` without touching the ledger, while conflicting payloads return `PAYMENT_CONFLICT`.
Overpayments, currency mismatches, unknown invoices, and closed invoices are refused with structured
diagnostics.

### issue_refund

Refund captured funds up to `paid_cents - refunded_cents`, require a non-empty reason, update lifecycle status
to `partially_refunded` or `refunded`, and append a `refund` entry. Refunds are idempotent by `refund_id` with
`REFUND_CONFLICT` on payload changes; over-refunds return `REFUND_EXCEEDS_PAID` and exhausted invoices return
`NO_REFUNDABLE_AMOUNT`.

### billing_report

Aggregate a ledger into deterministic totals: invoice count, status histogram,
invoiced/collected/refunded/net/outstanding cents, payment and refund counts, ledger entry count, per-currency
buckets, sorted invoice snapshots, and entry history. Invalid ledgers return an `INVALID_LEDGER` diagnostic
instead of raising.

## Modules

| Module | Owns | Depends on | Capability |
|--------|------|------------|------------|
| `invoicing` | Invoice validation, integer-cent discount/tax math, invoice idempotency | nothing | `calculate_invoice` |
| `payments` | Payment capture, balance checks, lifecycle status, payment idempotency | `invoicing` | `apply_payment` |
| `refunds` | Refund caps, reasons, refund idempotency | `payments` | `issue_refund` |
| `reporting` | Invoice, collection, refund, and outstanding reporting | `refunds` | `billing_report` |

`PART_SPECS` declares the same names, capabilities, and dependency chain. `build_billing_system` installs all
four parts; `validate_wiring` returns `ok`, `installed`, `missing`, and declared parts. `install` rejects
duplicates, empty names, and non-callables.

## System Definition

- The system runs `calculate_invoice -> apply_payment* -> issue_refund*` in order and stops at the first refusal, returning `failed_stage`, diagnostics, the trace, and the current invoice snapshot.
- Captured payments are external effects and are never rolled back automatically; a failed later stage leaves earlier ledger entries intact for audit and explicit refund.
- All state lives in one `BillingLedger`; invoices, payment records, refund records, and append-only entries are returned as defensive copies.
- Invoice lifecycle status is derived from paid and refunded totals: `issued`, `partially_paid`, `paid`, `partially_refunded`, or `refunded`.
- Replays do not append ledger entries and do not call the clock when an idempotency match is found; failed operations also leave the ledger unchanged.
- The system and every capability accept an injected clock; naive datetimes are treated as UTC, and clock failures are returned as `CLOCK_ERROR` or `INVALID_CLOCK`.
- Configuration misuse raises `BillingError`; transaction and payload refusals always return structured diagnostics with `ok = false`.
- The system performs no I/O; payment gateways, tax tables, and persistent stores belong in host adapters implementing the same contracts.

## Rules

- Money is represented only as integer cents and rates only as integer basis points; no float touches an amount.
- Discount and tax each round half-up via `(amount * bps + 5000) // 10000`; discount applies to the subtotal and tax applies to the discounted taxable amount.
- Subtotals and totals must be positive; a 100 percent discount yields `INVALID_TOTAL`.
- Currency codes must be three ASCII letters after trimming and uppercasing; explicit payment or refund currency must match the invoice currency.
- Payments must be positive and at most the outstanding balance; fully paid invoices refuse further payments with `INVOICE_PAID`, fully refunded invoices refuse them with `INVOICE_CLOSED`.
- Refunds require a non-empty reason and may not exceed `paid_cents - refunded_cents`; a full refund sets status `refunded` and balance zero.
- A partial refund reopens the outstanding balance; subsequent payments apply up to the new balance while preserving the refunded amount.
- Idempotency payloads include all identifying fields and the optional currency field; matching payloads replay, differing payloads conflict.
- Ledger entries are append-only with strictly increasing `sequence` numbers and record status and balance after each event.
- Report output is deterministic and sorted; per-currency buckets prevent mixing currencies in summary views.

## Workflow

```mermaid
flowchart TD
    A[case arrives] --> B[calculate_invoice]
    B --> C{valid and unique}
    C -->|no| X1[rejected at calculate_invoice]
    C -->|yes| D[invoice issued]
    D --> E{more payments}
    E -->|yes| F[apply_payment]
    F --> G{accepted or replayed}
    G -->|no| X2[rejected at apply_payment]
    G -->|yes| E
    E -->|no| H{more refunds}
    H -->|yes| I[issue_refund]
    I --> J{accepted or replayed}
    J -->|no| X3[rejected at issue_refund]
    J -->|yes| H
    H -->|no| K[status completed with trace]
    K --> L[billing_report]
    X1 --> M[reason and diagnostics returned]
    X2 --> M
    X3 --> M
```

## Python

```python
"""Billing and Invoice System: deterministic invoicing, payments, refunds, and ledger reporting."""
from __future__ import annotations

import copy
import hashlib
import json
import re
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

Clock = Callable[[], datetime]

DEFAULT_CURRENCY = "USD"
CURRENCY_PATTERN = re.compile(r"^[A-Z]{3}$")
INVOICE_STATUSES = ("issued", "partially_paid", "paid", "partially_refunded", "refunded")
PART_SPECS: tuple[dict[str, Any], ...] = (
    {
        "name": "invoicing",
        "capability": "calculate_invoice",
        "requires": (),
        "owns": "integer-cent invoice math, discount and tax rounding, and invoice idempotency",
    },
    {
        "name": "payments",
        "capability": "apply_payment",
        "requires": ("invoicing",),
        "owns": "payment capture, balance checks, and payment idempotency",
    },
    {
        "name": "refunds",
        "capability": "issue_refund",
        "requires": ("payments",),
        "owns": "refund caps, reasons, and refund idempotency",
    },
    {
        "name": "reporting",
        "capability": "billing_report",
        "requires": ("refunds",),
        "owns": "invoice, collection, refund, and outstanding reporting",
    },
)


class BillingError(Exception):
    """Raised for invalid system configuration or wiring, never for a refused transaction."""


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


def _round_bps(amount_cents: int, bps: int) -> int:
    """Round amount * basis points / 10000 half-up using integer arithmetic only."""
    return (amount_cents * bps + 5_000) // 10_000


def _normalize_currency(value: Any, diagnostics: list[Diagnostic], field: str) -> str | None:
    if not isinstance(value, str):
        diagnostics.append(_diag("INVALID_CURRENCY", "currency must be a three-letter code", field))
        return None
    normalized = value.strip().upper()
    if not CURRENCY_PATTERN.match(normalized):
        diagnostics.append(_diag("INVALID_CURRENCY", "currency must be a three-letter code", field))
        return None
    return normalized


def _validate_lines(
    raw_lines: Any,
    diagnostics: list[Diagnostic],
) -> list[dict[str, Any]]:
    lines: list[dict[str, Any]] = []
    if not isinstance(raw_lines, (list, tuple)) or not raw_lines:
        diagnostics.append(_diag("INVALID_LINES", "lines must be a non-empty list", "lines"))
        return lines
    for index, line in enumerate(raw_lines):
        field = f"lines[{index}]"
        if not isinstance(line, Mapping):
            diagnostics.append(_diag("INVALID_LINE", "each line must be a mapping", field))
            continue
        description = _clean_text(line.get("description"))
        quantity = line.get("quantity")
        unit_price = line.get("unit_price_cents")
        line_ok = True
        if description is None:
            diagnostics.append(_diag("INVALID_DESCRIPTION", "each line needs a non-empty description", f"{field}.description"))
            line_ok = False
        if not _is_int(quantity) or quantity <= 0:
            diagnostics.append(_diag("INVALID_QUANTITY", "quantity must be a positive integer", f"{field}.quantity"))
            line_ok = False
        if not _is_int(unit_price) or unit_price < 0:
            diagnostics.append(
                _diag("INVALID_UNIT_PRICE", "unit_price_cents must be a non-negative integer", f"{field}.unit_price_cents")
            )
            line_ok = False
        if line_ok and description is not None:
            lines.append(
                {
                    "description": description,
                    "quantity": int(quantity),
                    "unit_price_cents": int(unit_price),
                    "line_total_cents": int(quantity) * int(unit_price),
                }
            )
    return lines


def _normalize_invoice_request(
    request: Any,
    diagnostics: list[Diagnostic],
) -> dict[str, Any] | None:
    if not isinstance(request, Mapping):
        diagnostics.append(_diag("INVALID_REQUEST", "invoice request must be a mapping", "request"))
        return None
    invoice_id = _clean_text(request.get("invoice_id"))
    if invoice_id is None:
        diagnostics.append(_diag("INVALID_INVOICE_ID", "invoice_id must be a non-empty string", "invoice_id"))
    customer = _clean_text(request.get("customer"))
    if customer is None:
        diagnostics.append(_diag("INVALID_CUSTOMER", "customer must be a non-empty string", "customer"))
    raw_currency = request.get("currency", DEFAULT_CURRENCY)
    if raw_currency is None:
        diagnostics.append(_diag("INVALID_CURRENCY", "currency must be a three-letter code", "currency"))
        currency = None
    else:
        currency = _normalize_currency(raw_currency, diagnostics, "currency")
    discount_bps = request.get("discount_bps", 0)
    if not _is_int(discount_bps) or not 0 <= discount_bps <= 10_000:
        diagnostics.append(
            _diag("INVALID_DISCOUNT", "discount_bps must be an integer from 0 to 10000", "discount_bps")
        )
    tax_rate_bps = request.get("tax_rate_bps", 0)
    if not _is_int(tax_rate_bps) or not 0 <= tax_rate_bps <= 10_000:
        diagnostics.append(
            _diag("INVALID_TAX_RATE", "tax_rate_bps must be an integer from 0 to 10000", "tax_rate_bps")
        )
    lines = _validate_lines(request.get("lines"), diagnostics)
    if diagnostics:
        return None
    assert invoice_id is not None and customer is not None and currency is not None
    subtotal = sum(line["line_total_cents"] for line in lines)
    if subtotal <= 0:
        diagnostics.append(_diag("INVALID_TOTAL", "invoice subtotal must be positive", "lines"))
        return None
    discount_cents = _round_bps(subtotal, int(discount_bps))
    taxable = subtotal - discount_cents
    tax_cents = _round_bps(taxable, int(tax_rate_bps))
    total = taxable + tax_cents
    if total <= 0:
        diagnostics.append(_diag("INVALID_TOTAL", "invoice total must be positive", "lines"))
        return None
    return {
        "invoice_id": invoice_id,
        "customer": customer,
        "currency": currency,
        "discount_bps": int(discount_bps),
        "tax_rate_bps": int(tax_rate_bps),
        "lines": lines,
        "subtotal_cents": subtotal,
        "discount_cents": discount_cents,
        "taxable_cents": taxable,
        "tax_cents": tax_cents,
        "total_cents": total,
    }


def _invoice_fingerprint(normalized: Mapping[str, Any]) -> str:
    payload = {
        "invoice_id": normalized["invoice_id"],
        "customer": normalized["customer"],
        "currency": normalized["currency"],
        "discount_bps": normalized["discount_bps"],
        "tax_rate_bps": normalized["tax_rate_bps"],
        "lines": [
            [line["description"], line["quantity"], line["unit_price_cents"]]
            for line in normalized["lines"]
        ],
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


def _payment_fingerprint(payment_id: str, invoice_id: str, amount: int, currency: str | None) -> str:
    payload = {
        "payment_id": payment_id,
        "invoice_id": invoice_id,
        "amount_cents": amount,
        "currency": currency,
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


def _refund_fingerprint(
    refund_id: str,
    invoice_id: str,
    amount: int,
    reason: str,
    currency: str | None,
) -> str:
    payload = {
        "refund_id": refund_id,
        "invoice_id": invoice_id,
        "amount_cents": amount,
        "reason": reason,
        "currency": currency,
    }
    return hashlib.sha256(_canonical_json(payload).encode("utf-8")).hexdigest()


def _invoice_status(invoice: Mapping[str, Any]) -> str:
    paid = invoice["paid_cents"]
    refunded = invoice["refunded_cents"]
    if paid > 0 and refunded >= paid:
        return "refunded"
    if refunded > 0:
        return "partially_refunded"
    if paid >= invoice["total_cents"]:
        return "paid"
    if paid > 0:
        return "partially_paid"
    return "issued"


def _invoice_balance(invoice: Mapping[str, Any]) -> int:
    if invoice["status"] == "refunded":
        return 0
    return invoice["total_cents"] - (invoice["paid_cents"] - invoice["refunded_cents"])


class BillingLedger:
    """Pure in-memory ledger holding invoices, payment/refund idempotency records, and entries."""

    def __init__(self) -> None:
        self._invoices: dict[str, dict[str, Any]] = {}
        self._payments: dict[str, dict[str, Any]] = {}
        self._refunds: dict[str, dict[str, Any]] = {}
        self._entries: list[dict[str, Any]] = []
        self._sequence = 0

    def invoice(self, invoice_id: str) -> dict[str, Any] | None:
        """Return a defensive copy of one invoice, or None when unknown."""
        record = self._invoices.get(invoice_id)
        return copy.deepcopy(record) if record is not None else None

    def invoices(self) -> list[dict[str, Any]]:
        """Return defensive copies of all invoices ordered by invoice id."""
        return [copy.deepcopy(self._invoices[key]) for key in sorted(self._invoices)]

    def entries(self) -> list[dict[str, Any]]:
        """Return defensive copies of the append-only ledger entries in sequence order."""
        return copy.deepcopy(self._entries)

    def payment(self, payment_id: str) -> dict[str, Any] | None:
        """Return the stored result for a payment id, or None."""
        record = self._payments.get(payment_id)
        return copy.deepcopy(record["result"]) if record is not None else None

    def refund(self, refund_id: str) -> dict[str, Any] | None:
        """Return the stored result for a refund id, or None."""
        record = self._refunds.get(refund_id)
        return copy.deepcopy(record["result"]) if record is not None else None

    def snapshot(self) -> dict[str, Any]:
        """Return a deterministic copy of ledger state for inspection and tests."""
        return {
            "invoices": self.invoices(),
            "entries": self.entries(),
            "sequence": self._sequence,
            "payment_ids": sorted(self._payments),
            "refund_ids": sorted(self._refunds),
        }

    def _append_entry(
        self,
        entry_type: str,
        invoice: Mapping[str, Any],
        at: str,
        amount_cents: int,
        **extra: Any,
    ) -> dict[str, Any]:
        self._sequence += 1
        entry = {
            "sequence": self._sequence,
            "type": entry_type,
            "invoice_id": invoice["invoice_id"],
            "currency": invoice["currency"],
            "amount_cents": amount_cents,
            "at": at,
            "status_after": invoice["status"],
            "balance_after_cents": invoice["balance_cents"],
            **extra,
        }
        self._entries.append(entry)
        return copy.deepcopy(entry)


def calculate_invoice(
    request: Mapping[str, Any],
    ledger: BillingLedger | None = None,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Calculate an invoice in integer cents and optionally issue it idempotently into a ledger."""
    stage = "calculate_invoice"
    diagnostics: list[Diagnostic] = []
    normalized = _normalize_invoice_request(request, diagnostics)
    ledger_ok = ledger is None or isinstance(ledger, BillingLedger)
    if not ledger_ok:
        diagnostics.append(_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger"))
    if diagnostics or normalized is None:
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    assert ledger_ok
    fingerprint = _invoice_fingerprint(normalized)
    invoice_id = normalized["invoice_id"]
    if ledger is not None:
        existing = ledger._invoices.get(invoice_id)
        if existing is not None:
            if existing["fingerprint"] == fingerprint:
                return {
                    "ok": True,
                    "stage": stage,
                    "status": "already_issued",
                    "replayed": True,
                    "ledger_sequence": None,
                    "invoice": copy.deepcopy(existing),
                    "diagnostics": [],
                }
            return _refusal(
                stage,
                [_diag("INVOICE_CONFLICT", "invoice_id already exists with different content", "invoice_id")],
                replayed=False,
                invoice={},
            )

    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            replayed=False,
            invoice={},
        )
    issued_at = moment.isoformat()
    invoice = {
        **normalized,
        "status": "issued",
        "paid_cents": 0,
        "refunded_cents": 0,
        "balance_cents": normalized["total_cents"],
        "issued_at": issued_at,
        "updated_at": issued_at,
        "fingerprint": fingerprint,
    }
    sequence: int | None = None
    if ledger is not None:
        ledger._invoices[invoice_id] = copy.deepcopy(invoice)
        entry = ledger._append_entry("invoice_issued", invoice, issued_at, invoice["total_cents"])
        sequence = entry["sequence"]
    return {
        "ok": True,
        "stage": stage,
        "status": "issued",
        "replayed": False,
        "ledger_sequence": sequence,
        "invoice": copy.deepcopy(invoice),
        "diagnostics": [],
    }


def apply_payment(
    payment: Mapping[str, Any],
    ledger: BillingLedger,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Apply a positive payment up to the outstanding balance, idempotently by payment id."""
    stage = "apply_payment"
    diagnostics: list[Diagnostic] = []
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
    raw_currency = payment.get("currency")
    currency = _normalize_currency(raw_currency, diagnostics, "currency") if raw_currency is not None else None
    if diagnostics:
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    assert payment_id is not None and invoice_id is not None and isinstance(amount, int)

    fingerprint = _payment_fingerprint(payment_id, invoice_id, amount, currency)
    existing = ledger._payments.get(payment_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay["status"] = "already_applied"
            replay["replayed"] = True
            replay["invoice"] = copy.deepcopy(ledger._invoices[invoice_id])
            return replay
        return _refusal(
            stage,
            [_diag("PAYMENT_CONFLICT", "payment_id already exists with different content", "payment_id")],
            replayed=False,
            invoice={},
        )

    invoice = ledger._invoices.get(invoice_id)
    if invoice is None:
        return _refusal(
            stage,
            [_diag("UNKNOWN_INVOICE", f"invoice {invoice_id!r} does not exist", "invoice_id")],
            replayed=False,
            invoice={},
        )
    if currency is not None and currency != invoice["currency"]:
        return _refusal(
            stage,
            [_diag("CURRENCY_MISMATCH", "payment currency does not match the invoice currency", "currency")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    current_status = _invoice_status(invoice)
    balance = _invoice_balance({**invoice, "status": current_status})
    if current_status == "refunded":
        return _refusal(
            stage,
            [_diag("INVOICE_CLOSED", "invoice was fully refunded and accepts no further payments", "invoice_id")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    if balance <= 0:
        return _refusal(
            stage,
            [_diag("INVOICE_PAID", "invoice has no outstanding balance", "invoice_id")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    if amount > balance:
        return _refusal(
            stage,
            [_diag("PAYMENT_EXCEEDS_BALANCE", f"payment exceeds outstanding balance of {balance} cents", "amount_cents")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    applied_at = moment.isoformat()
    invoice["paid_cents"] += amount
    invoice["status"] = _invoice_status(invoice)
    invoice["balance_cents"] = _invoice_balance(invoice)
    invoice["updated_at"] = applied_at
    entry = ledger._append_entry(
        "payment",
        invoice,
        applied_at,
        amount,
        payment_id=payment_id,
    )
    result = {
        "ok": True,
        "stage": stage,
        "status": "applied",
        "replayed": False,
        "payment_id": payment_id,
        "invoice_id": invoice_id,
        "amount_cents": amount,
        "currency": invoice["currency"],
        "applied_at": applied_at,
        "ledger_sequence": entry["sequence"],
        "invoice": copy.deepcopy(invoice),
        "diagnostics": [],
    }
    ledger._payments[payment_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def issue_refund(
    refund: Mapping[str, Any],
    ledger: BillingLedger,
    clock: Clock | None = None,
) -> dict[str, Any]:
    """Refund captured funds up to the unrefunded paid amount, idempotently by refund id."""
    stage = "issue_refund"
    diagnostics: list[Diagnostic] = []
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
    raw_currency = refund.get("currency")
    currency = _normalize_currency(raw_currency, diagnostics, "currency") if raw_currency is not None else None
    if diagnostics:
        return _refusal(stage, diagnostics, replayed=False, invoice={})
    assert refund_id is not None and invoice_id is not None and isinstance(amount, int) and reason is not None

    fingerprint = _refund_fingerprint(refund_id, invoice_id, amount, reason, currency)
    existing = ledger._refunds.get(refund_id)
    if existing is not None:
        if existing["fingerprint"] == fingerprint:
            replay = copy.deepcopy(existing["result"])
            replay["status"] = "already_refunded"
            replay["replayed"] = True
            replay["invoice"] = copy.deepcopy(ledger._invoices[invoice_id])
            return replay
        return _refusal(
            stage,
            [_diag("REFUND_CONFLICT", "refund_id already exists with different content", "refund_id")],
            replayed=False,
            invoice={},
        )

    invoice = ledger._invoices.get(invoice_id)
    if invoice is None:
        return _refusal(
            stage,
            [_diag("UNKNOWN_INVOICE", f"invoice {invoice_id!r} does not exist", "invoice_id")],
            replayed=False,
            invoice={},
        )
    if currency is not None and currency != invoice["currency"]:
        return _refusal(
            stage,
            [_diag("CURRENCY_MISMATCH", "refund currency does not match the invoice currency", "currency")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    refundable = invoice["paid_cents"] - invoice["refunded_cents"]
    if refundable <= 0:
        return _refusal(
            stage,
            [_diag("NO_REFUNDABLE_AMOUNT", "invoice has no captured funds left to refund", "invoice_id")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    if amount > refundable:
        return _refusal(
            stage,
            [_diag("REFUND_EXCEEDS_PAID", f"refund exceeds refundable amount of {refundable} cents", "amount_cents")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    moment, clock_error = _resolve_clock(clock)
    if clock_error is not None or moment is None:
        return _refusal(
            stage,
            [clock_error or _diag("CLOCK_ERROR", "clock failed", "clock")],
            replayed=False,
            invoice=copy.deepcopy(invoice),
        )
    refunded_at = moment.isoformat()
    invoice["refunded_cents"] += amount
    invoice["status"] = _invoice_status(invoice)
    invoice["balance_cents"] = _invoice_balance(invoice)
    invoice["updated_at"] = refunded_at
    entry = ledger._append_entry(
        "refund",
        invoice,
        refunded_at,
        amount,
        refund_id=refund_id,
        reason=reason,
    )
    result = {
        "ok": True,
        "stage": stage,
        "status": "refunded",
        "replayed": False,
        "refund_id": refund_id,
        "invoice_id": invoice_id,
        "amount_cents": amount,
        "currency": invoice["currency"],
        "reason": reason,
        "refunded_at": refunded_at,
        "ledger_sequence": entry["sequence"],
        "invoice": copy.deepcopy(invoice),
        "diagnostics": [],
    }
    ledger._refunds[refund_id] = {"fingerprint": fingerprint, "result": copy.deepcopy(result)}
    return result


def billing_report(ledger: BillingLedger) -> dict[str, Any]:
    """Aggregate invoices, collections, refunds, balances, and entries from a ledger."""
    stage = "billing_report"
    if not isinstance(ledger, BillingLedger):
        return _refusal(
            stage,
            [_diag("INVALID_LEDGER", "ledger must be a BillingLedger", "ledger")],
            summary={},
            invoices=[],
            entries=[],
        )
    invoices = ledger.invoices()
    entries = ledger.entries()
    status_counts = {status: 0 for status in INVOICE_STATUSES}
    by_currency: dict[str, dict[str, Any]] = {}
    for invoice in invoices:
        status = invoice["status"]
        status_counts[status] = status_counts.get(status, 0) + 1
        currency = invoice["currency"]
        bucket = by_currency.setdefault(
            currency,
            {
                "invoice_count": 0,
                "total_invoiced_cents": 0,
                "total_collected_cents": 0,
                "total_refunded_cents": 0,
                "net_collected_cents": 0,
                "outstanding_cents": 0,
            },
        )
        bucket["invoice_count"] += 1
        bucket["total_invoiced_cents"] += invoice["total_cents"]
        bucket["total_collected_cents"] += invoice["paid_cents"]
        bucket["total_refunded_cents"] += invoice["refunded_cents"]
        bucket["net_collected_cents"] += invoice["paid_cents"] - invoice["refunded_cents"]
        bucket["outstanding_cents"] += invoice["balance_cents"]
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
        "currencies": sorted(by_currency),
        "by_currency": {key: by_currency[key] for key in sorted(by_currency)},
    }
    return {
        "ok": True,
        "stage": stage,
        "status": "reported",
        "summary": summary,
        "invoices": invoices,
        "entries": entries,
        "diagnostics": [],
    }


def _case_refusal(diagnostics: Sequence[Diagnostic], trace: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    return {
        "ok": False,
        "stage": "billing_system",
        "status": "rejected",
        "failed_stage": "input",
        "reason": diagnostics[0].message if diagnostics else "invalid case",
        "diagnostics": _serialize(diagnostics),
        "trace": copy.deepcopy(list(trace)),
        "invoice": {},
        "payments": [],
        "refunds": [],
    }


class BillingSystem:
    """Composition root: wires invoicing, payments, refunds, and reporting over one ledger."""

    ALL_PARTS = ("invoicing", "payments", "refunds", "reporting")

    def __init__(self, ledger: BillingLedger | None = None, clock: Clock | None = None) -> None:
        if ledger is None:
            self.ledger = BillingLedger()
        elif isinstance(ledger, BillingLedger):
            self.ledger = ledger
        else:
            raise BillingError("ledger must be a BillingLedger")
        if clock is not None and not callable(clock):
            raise BillingError("clock must be a zero-argument callable")
        self.clock = clock
        self.modules: list[dict[str, Any]] = []

    def install(self, name: str, fn: Callable[..., dict[str, Any]]) -> None:
        """Install one named part, rejecting duplicates and non-callables."""
        clean_name = _clean_text(name)
        if clean_name is None:
            raise BillingError("module name must be a non-empty string")
        if not callable(fn):
            raise BillingError(f"module {clean_name!r} is not callable")
        if any(module["name"] == clean_name for module in self.modules):
            raise BillingError(f"module {clean_name!r} is already installed")
        self.modules.append({"name": clean_name, "fn": fn})

    def _installed(self) -> dict[str, Callable[..., dict[str, Any]]]:
        return {module["name"]: module["fn"] for module in self.modules}

    def _require(self, names: Sequence[str]) -> dict[str, Callable[..., dict[str, Any]]]:
        installed = self._installed()
        missing = [name for name in names if name not in installed]
        if missing:
            raise BillingError(f"modules not installed: {', '.join(missing)}")
        return installed

    def validate_wiring(self) -> dict[str, Any]:
        """Report whether every declared part is installed."""
        installed = self._installed()
        missing = [name for name in self.ALL_PARTS if name not in installed]
        return {
            "ok": not missing,
            "installed": [module["name"] for module in self.modules],
            "missing": missing,
            "parts": [copy.deepcopy(spec) for spec in PART_SPECS],
        }

    def issue(self, request: Mapping[str, Any]) -> dict[str, Any]:
        """Calculate and issue an invoice through the installed invoicing part."""
        installed = self._require(("invoicing",))
        return installed["invoicing"](request, ledger=self.ledger, clock=self.clock)

    def pay(self, payment: Mapping[str, Any]) -> dict[str, Any]:
        """Apply a payment through the installed payments part."""
        installed = self._require(("payments",))
        return installed["payments"](payment, ledger=self.ledger, clock=self.clock)

    def refund(self, refund: Mapping[str, Any]) -> dict[str, Any]:
        """Issue a refund through the installed refunds part."""
        installed = self._require(("refunds",))
        return installed["refunds"](refund, ledger=self.ledger, clock=self.clock)

    def report(self) -> dict[str, Any]:
        """Build the billing report through the installed reporting part."""
        installed = self._require(("reporting",))
        return installed["reporting"](self.ledger)

    def run(self, case: Mapping[str, Any]) -> dict[str, Any]:
        """Process invoice, payments, and refunds in order, stopping at the first refusal."""
        installed = self._require(("invoicing", "payments", "refunds"))
        trace: list[dict[str, Any]] = []
        if not isinstance(case, Mapping):
            return _case_refusal([_diag("INVALID_CASE", "case must be a mapping", "case")], trace)
        if "invoice" not in case:
            return _case_refusal([_diag("INVALID_CASE", "case needs an invoice mapping", "invoice")], trace)
        raw_payments = case.get("payments", [])
        raw_refunds = case.get("refunds", [])
        if not isinstance(raw_payments, (list, tuple)):
            return _case_refusal([_diag("INVALID_CASE", "payments must be a list", "payments")], trace)
        if not isinstance(raw_refunds, (list, tuple)):
            return _case_refusal([_diag("INVALID_CASE", "refunds must be a list", "refunds")], trace)
        invoice_request = copy.deepcopy(dict(case["invoice"])) if isinstance(case["invoice"], Mapping) else case["invoice"]

        issued = installed["invoicing"](invoice_request, ledger=self.ledger, clock=self.clock)
        trace.append(
            {
                "stage": "calculate_invoice",
                "ok": bool(issued.get("ok")),
                "status": issued.get("status"),
                "replayed": bool(issued.get("replayed", False)),
                "invoice_id": invoice_request.get("invoice_id") if isinstance(invoice_request, Mapping) else None,
                "diagnostics": copy.deepcopy(issued.get("diagnostics", [])),
            }
        )
        if not issued.get("ok"):
            diagnostics = issued.get("diagnostics", [])
            return {
                "ok": False,
                "stage": "billing_system",
                "status": "rejected",
                "failed_stage": "calculate_invoice",
                "reason": diagnostics[0]["message"] if diagnostics else "invoice refused",
                "diagnostics": copy.deepcopy(diagnostics),
                "trace": trace,
                "invoice": {},
                "payments": [],
                "refunds": [],
            }

        invoice_id = issued["invoice"]["invoice_id"]
        payment_results: list[dict[str, Any]] = []
        for raw_payment in raw_payments:
            result = installed["payments"](raw_payment, ledger=self.ledger, clock=self.clock)
            trace.append(
                {
                    "stage": "apply_payment",
                    "ok": bool(result.get("ok")),
                    "status": result.get("status"),
                    "replayed": bool(result.get("replayed", False)),
                    "payment_id": raw_payment.get("payment_id") if isinstance(raw_payment, Mapping) else None,
                    "diagnostics": copy.deepcopy(result.get("diagnostics", [])),
                }
            )
            payment_results.append(result)
            if not result.get("ok"):
                diagnostics = result.get("diagnostics", [])
                return {
                    "ok": False,
                    "stage": "billing_system",
                    "status": "rejected",
                    "failed_stage": "apply_payment",
                    "reason": diagnostics[0]["message"] if diagnostics else "payment refused",
                    "diagnostics": copy.deepcopy(diagnostics),
                    "trace": trace,
                    "invoice": self.ledger.invoice(invoice_id) or {},
                    "payments": payment_results,
                    "refunds": [],
                }

        refund_results: list[dict[str, Any]] = []
        for raw_refund in raw_refunds:
            result = installed["refunds"](raw_refund, ledger=self.ledger, clock=self.clock)
            trace.append(
                {
                    "stage": "issue_refund",
                    "ok": bool(result.get("ok")),
                    "status": result.get("status"),
                    "replayed": bool(result.get("replayed", False)),
                    "refund_id": raw_refund.get("refund_id") if isinstance(raw_refund, Mapping) else None,
                    "diagnostics": copy.deepcopy(result.get("diagnostics", [])),
                }
            )
            refund_results.append(result)
            if not result.get("ok"):
                diagnostics = result.get("diagnostics", [])
                return {
                    "ok": False,
                    "stage": "billing_system",
                    "status": "rejected",
                    "failed_stage": "issue_refund",
                    "reason": diagnostics[0]["message"] if diagnostics else "refund refused",
                    "diagnostics": copy.deepcopy(diagnostics),
                    "trace": trace,
                    "invoice": self.ledger.invoice(invoice_id) or {},
                    "payments": payment_results,
                    "refunds": refund_results,
                }

        return {
            "ok": True,
            "stage": "billing_system",
            "status": "completed",
            "failed_stage": None,
            "reason": None,
            "diagnostics": [],
            "trace": trace,
            "invoice": self.ledger.invoice(invoice_id) or {},
            "payments": payment_results,
            "refunds": refund_results,
        }


def describe_parts() -> list[dict[str, Any]]:
    """Return defensive copies of the declared part wiring in dependency order."""
    return [copy.deepcopy(spec) for spec in PART_SPECS]


def build_billing_system(
    ledger: BillingLedger | None = None,
    clock: Clock | None = None,
) -> BillingSystem:
    """Build the canonical system with all four parts installed."""
    system = BillingSystem(ledger=ledger, clock=clock)
    system.install("invoicing", calculate_invoice)
    system.install("payments", apply_payment)
    system.install("refunds", issue_refund)
    system.install("reporting", billing_report)
    return system
```

## Tests

### Input

```yaml
invoice_id: INV-1001
customer: acme
currency: usd
lines:
  - description: Consulting
    quantity: 3
    unit_price_cents: 1999
discount_bps: 750
tax_rate_bps: 825
```

### Expected

```yaml
ok: true
status: issued
invoice:
  subtotal_cents: 5997
  discount_cents: 450
  taxable_cents: 5547
  tax_cents: 458
  total_cents: 6005
```

```python
from datetime import datetime, timedelta, timezone

NOW = datetime(2026, 4, 10, 9, 30, tzinfo=timezone.utc)


class FakeClock:
    def __init__(self, moment):
        self.moment = moment

    def __call__(self):
        return self.moment

    def advance(self, **kwargs):
        self.moment = self.moment + timedelta(**kwargs)


def _invoice(**overrides):
    request = {
        "invoice_id": "INV-1001",
        "customer": "acme",
        "currency": "usd",
        "lines": [
            {"description": "Consulting", "quantity": 3, "unit_price_cents": 1999},
        ],
        "discount_bps": 750,
        "tax_rate_bps": 825,
    }
    request.update(overrides)
    return request


def _payment(**overrides):
    payment = {"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 3000}
    payment.update(overrides)
    return payment


def _refund(**overrides):
    refund = {
        "refund_id": "REF-1",
        "invoice_id": "INV-1001",
        "amount_cents": 500,
        "reason": "goodwill",
    }
    refund.update(overrides)
    return refund


def test_invoice_math_is_integer_only_with_half_up_rounding():
    result = calculate_invoice(_invoice(), clock=FakeClock(NOW))
    assert result["ok"] is True
    assert result["status"] == "issued"
    invoice = result["invoice"]
    assert invoice["currency"] == "USD"
    assert invoice["lines"][0]["line_total_cents"] == 5997
    assert invoice["subtotal_cents"] == 5997
    assert invoice["discount_cents"] == 450
    assert invoice["taxable_cents"] == 5547
    assert invoice["tax_cents"] == 458
    assert invoice["total_cents"] == 6005
    assert invoice["paid_cents"] == 0
    assert invoice["refunded_cents"] == 0
    assert invoice["balance_cents"] == 6005
    assert invoice["issued_at"] == "2026-04-10T09:30:00+00:00"
    for key in (
        "subtotal_cents",
        "discount_cents",
        "taxable_cents",
        "tax_cents",
        "total_cents",
        "balance_cents",
    ):
        assert type(invoice[key]) is int
    rounding = calculate_invoice(
        {
            "invoice_id": "INV-R",
            "customer": "acme",
            "lines": [{"description": "penny", "quantity": 1, "unit_price_cents": 1}],
            "tax_rate_bps": 5000,
        },
        clock=FakeClock(NOW),
    )
    assert rounding["invoice"]["tax_cents"] == 1
    assert rounding["invoice"]["total_cents"] == 2
    full_discount = calculate_invoice(_invoice(discount_bps=10000), clock=FakeClock(NOW))
    assert full_discount["ok"] is False
    assert full_discount["diagnostics"][0]["code"] == "INVALID_TOTAL"


def test_invoice_validation_reports_structured_diagnostics():
    assert calculate_invoice("nope")["diagnostics"][0]["code"] == "INVALID_REQUEST"
    cases = (
        (_invoice(invoice_id=""), "INVALID_INVOICE_ID"),
        (_invoice(customer="  "), "INVALID_CUSTOMER"),
        (_invoice(currency="US"), "INVALID_CURRENCY"),
        (_invoice(currency=None), "INVALID_CURRENCY"),
        (_invoice(discount_bps=10001), "INVALID_DISCOUNT"),
        (_invoice(discount_bps=True), "INVALID_DISCOUNT"),
        (_invoice(tax_rate_bps=-1), "INVALID_TAX_RATE"),
        (_invoice(lines=[]), "INVALID_LINES"),
        (_invoice(lines=["bad"]), "INVALID_LINE"),
        (_invoice(lines=[{"description": "", "quantity": 1, "unit_price_cents": 10}]), "INVALID_DESCRIPTION"),
        (_invoice(lines=[{"description": "a", "quantity": 0, "unit_price_cents": 10}]), "INVALID_QUANTITY"),
        (_invoice(lines=[{"description": "a", "quantity": 1, "unit_price_cents": -1}]), "INVALID_UNIT_PRICE"),
        (_invoice(lines=[{"description": "a", "quantity": 1, "unit_price_cents": True}]), "INVALID_UNIT_PRICE"),
        (_invoice(lines=[{"description": "free", "quantity": 1, "unit_price_cents": 0}]), "INVALID_TOTAL"),
    )
    ledger = BillingLedger()
    for request, expected in cases:
        result = calculate_invoice(request, ledger, FakeClock(NOW))
        assert result["ok"] is False
        assert expected in {item["code"] for item in result["diagnostics"]}
    multiple = calculate_invoice({"invoice_id": "", "lines": []}, ledger, FakeClock(NOW))
    codes = {item["code"] for item in multiple["diagnostics"]}
    assert {"INVALID_INVOICE_ID", "INVALID_CUSTOMER", "INVALID_LINES"} <= codes
    assert ledger.invoices() == [] and ledger.entries() == []


def test_invoice_issue_is_idempotent_and_detects_conflicts():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    first = calculate_invoice(_invoice(), ledger, clock)
    assert first["ok"] is True and first["replayed"] is False
    assert first["ledger_sequence"] == 1
    assert len(ledger.entries()) == 1
    assert ledger.entries()[0]["type"] == "invoice_issued"
    clock.advance(days=1)
    second = calculate_invoice(_invoice(), ledger, clock)
    assert second["ok"] is True
    assert second["status"] == "already_issued"
    assert second["replayed"] is True
    assert second["invoice"]["issued_at"] == "2026-04-10T09:30:00+00:00"
    assert len(ledger.entries()) == 1
    changed = _invoice(lines=[{"description": "Other", "quantity": 1, "unit_price_cents": 100}])
    conflict = calculate_invoice(changed, ledger, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "INVOICE_CONFLICT"
    assert len(ledger.invoices()) == 1 and len(ledger.entries()) == 1


def test_invoice_validation_of_ledger_and_clock():
    assert calculate_invoice(_invoice(), "ledger", FakeClock(NOW))["diagnostics"][0]["code"] == "INVALID_LEDGER"
    assert calculate_invoice(_invoice(), ledger=None, clock=5)["diagnostics"][0]["code"] == "INVALID_CLOCK"
    broken = calculate_invoice(_invoice(), clock=lambda: "noon")
    assert broken["ok"] is False
    assert broken["diagnostics"][0]["code"] == "INVALID_CLOCK"

    def exploding_clock():
        raise RuntimeError("offline")

    ledger = BillingLedger()
    failed = calculate_invoice(_invoice(), ledger, exploding_clock)
    assert failed["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert ledger.invoices() == [] and ledger.entries() == []


def test_partial_and_final_payments_update_status_and_ledger():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    clock.advance(minutes=5)
    first = apply_payment(_payment(amount_cents=2000), ledger, clock)
    assert first["ok"] is True
    assert first["status"] == "applied" and first["replayed"] is False
    assert first["ledger_sequence"] == 2
    assert first["applied_at"] == "2026-04-10T09:35:00+00:00"
    assert first["invoice"]["status"] == "partially_paid"
    assert first["invoice"]["paid_cents"] == 2000
    assert first["invoice"]["balance_cents"] == 4005
    clock.advance(minutes=5)
    second = apply_payment(_payment(payment_id="PAY-2", amount_cents=4005, currency="USD"), ledger, clock)
    assert second["ok"] is True
    assert second["invoice"]["status"] == "paid"
    assert second["invoice"]["paid_cents"] == 6005
    assert second["invoice"]["balance_cents"] == 0
    entries = ledger.entries()
    assert [entry["type"] for entry in entries] == ["invoice_issued", "payment", "payment"]
    assert [entry["sequence"] for entry in entries] == [1, 2, 3]
    assert entries[1]["balance_after_cents"] == 4005
    assert entries[1]["status_after"] == "partially_paid"
    assert entries[2]["balance_after_cents"] == 0
    assert entries[2]["status_after"] == "paid"


def test_payment_validation_and_balance_guards():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    assert apply_payment(_payment(amount_cents=6006), ledger, clock)["diagnostics"][0]["code"] == "PAYMENT_EXCEEDS_BALANCE"
    assert apply_payment(_payment(amount_cents=0), ledger, clock)["diagnostics"][0]["code"] == "INVALID_AMOUNT"
    assert apply_payment(_payment(amount_cents=-5), ledger, clock)["diagnostics"][0]["code"] == "INVALID_AMOUNT"
    assert apply_payment(_payment(amount_cents=True), ledger, clock)["diagnostics"][0]["code"] == "INVALID_AMOUNT"
    assert apply_payment(_payment(invoice_id="INV-NOPE"), ledger, clock)["diagnostics"][0]["code"] == "UNKNOWN_INVOICE"
    assert apply_payment(_payment(currency="EUR"), ledger, clock)["diagnostics"][0]["code"] == "CURRENCY_MISMATCH"
    assert apply_payment(_payment(currency="us"), ledger, clock)["diagnostics"][0]["code"] == "INVALID_CURRENCY"
    assert apply_payment(_payment(payment_id=""), ledger, clock)["diagnostics"][0]["code"] == "INVALID_PAYMENT_ID"
    assert apply_payment(_payment(invoice_id=""), ledger, clock)["diagnostics"][0]["code"] == "INVALID_INVOICE_ID"
    assert apply_payment("not a payment", ledger, clock)["diagnostics"][0]["code"] == "INVALID_PAYMENT"
    assert apply_payment(_payment(), "ledger", clock)["diagnostics"][0]["code"] == "INVALID_LEDGER"
    assert apply_payment(_payment(), ledger, lambda: 1)["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert len(ledger.entries()) == 1
    paid = apply_payment(_payment(amount_cents=6005), ledger, clock)
    assert paid["ok"] is True
    again = apply_payment(_payment(payment_id="PAY-2", amount_cents=1), ledger, clock)
    assert again["ok"] is False
    assert again["diagnostics"][0]["code"] == "INVOICE_PAID"
    assert len(ledger.entries()) == 2


def test_payment_idempotency_replays_and_conflicts():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    first = apply_payment(_payment(amount_cents=1000), ledger, clock)
    assert first["ok"] is True

    def broken_clock():
        raise RuntimeError("replay must not read the clock")

    replay = apply_payment(_payment(amount_cents=1000), ledger, broken_clock)
    assert replay["ok"] is True
    assert replay["status"] == "already_applied"
    assert replay["replayed"] is True
    assert replay["invoice"]["paid_cents"] == 1000
    assert len(ledger.entries()) == 2
    conflict = apply_payment(_payment(amount_cents=1001), ledger, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "PAYMENT_CONFLICT"
    assert ledger.invoice("INV-1001")["paid_cents"] == 1000
    stored = ledger.payment("PAY-1")
    assert stored["replayed"] is False and stored["status"] == "applied"
    assert ledger.payment("PAY-MISSING") is None


def test_refund_validation_and_caps():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    unpayable = issue_refund(_refund(amount_cents=100), ledger, clock)
    assert unpayable["ok"] is False
    assert unpayable["diagnostics"][0]["code"] == "NO_REFUNDABLE_AMOUNT"
    apply_payment(_payment(amount_cents=1000), ledger, clock)
    assert issue_refund(_refund(reason=" "), ledger, clock)["diagnostics"][0]["code"] == "MISSING_REASON"
    assert issue_refund(_refund(amount_cents=0), ledger, clock)["diagnostics"][0]["code"] == "INVALID_AMOUNT"
    assert issue_refund(_refund(amount_cents=1001), ledger, clock)["diagnostics"][0]["code"] == "REFUND_EXCEEDS_PAID"
    assert issue_refund(_refund(invoice_id="INV-NOPE"), ledger, clock)["diagnostics"][0]["code"] == "UNKNOWN_INVOICE"
    assert issue_refund(_refund(currency="EUR"), ledger, clock)["diagnostics"][0]["code"] == "CURRENCY_MISMATCH"
    assert issue_refund(_refund(refund_id=""), ledger, clock)["diagnostics"][0]["code"] == "INVALID_REFUND_ID"
    assert issue_refund("not a refund", ledger, clock)["diagnostics"][0]["code"] == "INVALID_REFUND"
    assert issue_refund(_refund(), "ledger", clock)["diagnostics"][0]["code"] == "INVALID_LEDGER"
    assert issue_refund(_refund(), ledger, lambda: 1)["diagnostics"][0]["code"] == "INVALID_CLOCK"
    assert ledger.invoice("INV-1001")["refunded_cents"] == 0
    assert len(ledger.entries()) == 2


def test_refund_lifecycle_idempotency_and_reopened_balance():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    apply_payment(_payment(amount_cents=6005), ledger, clock)
    clock.advance(hours=1)
    first = issue_refund(_refund(amount_cents=1000), ledger, clock)
    assert first["ok"] is True
    assert first["status"] == "refunded" and first["replayed"] is False
    assert first["refunded_at"] == "2026-04-10T10:30:00+00:00"
    assert first["invoice"]["status"] == "partially_refunded"
    assert first["invoice"]["paid_cents"] == 6005
    assert first["invoice"]["refunded_cents"] == 1000
    assert first["invoice"]["balance_cents"] == 1000
    entries_before = len(ledger.entries())
    replay = issue_refund(_refund(amount_cents=1000), ledger, clock)
    assert replay["ok"] is True
    assert replay["status"] == "already_refunded"
    assert replay["replayed"] is True
    assert replay["invoice"]["refunded_cents"] == 1000
    assert len(ledger.entries()) == entries_before
    conflict = issue_refund(_refund(amount_cents=999), ledger, clock)
    assert conflict["ok"] is False
    assert conflict["diagnostics"][0]["code"] == "REFUND_CONFLICT"
    reopened = apply_payment(_payment(payment_id="PAY-2", amount_cents=1000), ledger, clock)
    assert reopened["ok"] is True
    assert reopened["invoice"]["paid_cents"] == 7005
    assert reopened["invoice"]["refunded_cents"] == 1000
    assert reopened["invoice"]["balance_cents"] == 0
    assert reopened["invoice"]["status"] == "partially_refunded"
    closed = issue_refund(_refund(refund_id="REF-2", amount_cents=6005, reason="return"), ledger, clock)
    assert closed["ok"] is True
    assert closed["invoice"]["status"] == "refunded"
    assert closed["invoice"]["refunded_cents"] == 7005
    assert closed["invoice"]["balance_cents"] == 0
    blocked = apply_payment(_payment(payment_id="PAY-3", amount_cents=10), ledger, clock)
    assert blocked["ok"] is False
    assert blocked["diagnostics"][0]["code"] == "INVOICE_CLOSED"
    nothing = issue_refund(_refund(refund_id="REF-3", amount_cents=1, reason="late"), ledger, clock)
    assert nothing["ok"] is False
    assert nothing["diagnostics"][0]["code"] == "NO_REFUNDABLE_AMOUNT"
    entries = ledger.entries()
    assert [entry["type"] for entry in entries] == [
        "invoice_issued",
        "payment",
        "refund",
        "payment",
        "refund",
    ]
    assert entries[2]["reason"] == "goodwill"


def test_billing_report_aggregates_invoices_currencies_and_entries():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)
    apply_payment(_payment(amount_cents=2000), ledger, clock)
    calculate_invoice(
        _invoice(
            invoice_id="INV-1002",
            lines=[{"description": "Support", "quantity": 2, "unit_price_cents": 500}],
            discount_bps=0,
            tax_rate_bps=0,
        ),
        ledger,
        clock,
    )
    apply_payment(_payment(payment_id="PAY-B", invoice_id="INV-1002", amount_cents=1000), ledger, clock)
    issue_refund(_refund(refund_id="REF-B", invoice_id="INV-1002", amount_cents=400, reason="credit"), ledger, clock)
    calculate_invoice(
        _invoice(
            invoice_id="INV-2001",
            customer="globex",
            currency="EUR",
            lines=[{"description": "Audit", "quantity": 1, "unit_price_cents": 5000}],
            discount_bps=0,
            tax_rate_bps=0,
        ),
        ledger,
        clock,
    )
    report = billing_report(ledger)
    assert report["ok"] is True
    summary = report["summary"]
    assert summary["invoice_count"] == 3
    assert summary["invoices_by_status"] == {
        "issued": 1,
        "partially_paid": 1,
        "paid": 0,
        "partially_refunded": 1,
        "refunded": 0,
    }
    assert summary["total_invoiced_cents"] == 6005 + 1000 + 5000
    assert summary["total_collected_cents"] == 3000
    assert summary["total_refunded_cents"] == 400
    assert summary["net_collected_cents"] == 2600
    assert summary["outstanding_cents"] == 4005 + 400 + 5000
    assert summary["payment_count"] == 2
    assert summary["refund_count"] == 1
    assert summary["ledger_entry_count"] == 6
    assert summary["currencies"] == ["EUR", "USD"]
    assert summary["by_currency"]["USD"] == {
        "invoice_count": 2,
        "total_invoiced_cents": 7005,
        "total_collected_cents": 3000,
        "total_refunded_cents": 400,
        "net_collected_cents": 2600,
        "outstanding_cents": 4405,
    }
    assert summary["by_currency"]["EUR"]["outstanding_cents"] == 5000
    assert [item["invoice_id"] for item in report["invoices"]] == ["INV-1001", "INV-1002", "INV-2001"]
    assert len(report["entries"]) == 6
    assert billing_report("ledger")["diagnostics"][0]["code"] == "INVALID_LEDGER"
    empty = billing_report(BillingLedger())
    assert empty["summary"]["invoice_count"] == 0
    assert empty["summary"]["invoices_by_status"]["issued"] == 0
    assert empty["invoices"] == [] and empty["entries"] == []


def test_system_lifecycle_run_success_and_trace_order():
    clock = FakeClock(NOW)
    system = build_billing_system(clock=clock)
    case = {
        "invoice": _invoice(),
        "payments": [{"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 3000}],
        "refunds": [{"refund_id": "REF-1", "invoice_id": "INV-1001", "amount_cents": 500, "reason": "goodwill"}],
    }
    original = str(case)
    result = system.run(case)
    assert str(case) == original
    assert result["ok"] is True
    assert result["status"] == "completed"
    assert result["failed_stage"] is None
    assert [item["stage"] for item in result["trace"]] == ["calculate_invoice", "apply_payment", "issue_refund"]
    assert all(item["ok"] for item in result["trace"])
    invoice = result["invoice"]
    assert invoice["paid_cents"] == 3000
    assert invoice["refunded_cents"] == 500
    assert invoice["balance_cents"] == 3505
    assert invoice["status"] == "partially_refunded"
    assert len(result["payments"]) == 1 and len(result["refunds"]) == 1
    report = system.report()
    assert report["summary"]["invoice_count"] == 1
    assert report["summary"]["ledger_entry_count"] == 3
    assert report["summary"]["total_refunded_cents"] == 500


def test_system_run_stops_at_first_refusal_and_keeps_prior_effects():
    clock = FakeClock(NOW)
    system = build_billing_system(clock=clock)
    rejected_payment = system.run(
        {
            "invoice": _invoice(),
            "payments": [
                {"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 1000},
                {"payment_id": "PAY-2", "invoice_id": "INV-1001", "amount_cents": 99_999},
            ],
            "refunds": [{"refund_id": "REF-9", "invoice_id": "INV-1001", "amount_cents": 1, "reason": "x"}],
        }
    )
    assert rejected_payment["ok"] is False
    assert rejected_payment["status"] == "rejected"
    assert rejected_payment["failed_stage"] == "apply_payment"
    assert [item["stage"] for item in rejected_payment["trace"]] == [
        "calculate_invoice",
        "apply_payment",
        "apply_payment",
    ]
    assert rejected_payment["trace"][2]["ok"] is False
    assert len(rejected_payment["payments"]) == 2
    assert rejected_payment["refunds"] == []
    assert rejected_payment["invoice"]["paid_cents"] == 1000
    assert rejected_payment["diagnostics"][0]["code"] == "PAYMENT_EXCEEDS_BALANCE"
    assert len(system.report()["entries"]) == 2

    second = build_billing_system(clock=clock)
    rejected_refund = second.run(
        {
            "invoice": _invoice(),
            "payments": [{"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 1000}],
            "refunds": [{"refund_id": "REF-1", "invoice_id": "INV-1001", "amount_cents": 5000, "reason": "too much"}],
        }
    )
    assert rejected_refund["failed_stage"] == "issue_refund"
    assert [item["stage"] for item in rejected_refund["trace"]] == [
        "calculate_invoice",
        "apply_payment",
        "issue_refund",
    ]
    assert rejected_refund["refunds"][0]["ok"] is False
    assert rejected_refund["invoice"]["refunded_cents"] == 0
    assert rejected_refund["invoice"]["paid_cents"] == 1000


def test_system_run_validates_case_shape_and_refuses_bad_parts():
    system = build_billing_system(clock=FakeClock(NOW))
    assert system.run("not a case")["diagnostics"][0]["code"] == "INVALID_CASE"
    assert system.run({})["diagnostics"][0]["code"] == "INVALID_CASE"
    bad_payments = system.run({"invoice": _invoice(), "payments": "none"})
    assert bad_payments["failed_stage"] == "input"
    assert bad_payments["diagnostics"][0]["code"] == "INVALID_CASE"
    bad_refunds = system.run({"invoice": _invoice(), "refunds": {}})
    assert bad_refunds["diagnostics"][0]["code"] == "INVALID_CASE"
    bad_invoice = system.run({"invoice": {"invoice_id": "INV-1001"}})
    assert bad_invoice["ok"] is False
    assert bad_invoice["failed_stage"] == "calculate_invoice"
    assert len(bad_invoice["trace"]) == 1
    bad_payment = system.run({"invoice": _invoice(), "payments": ["not a payment"]})
    assert bad_payment["failed_stage"] == "apply_payment"
    assert bad_payment["diagnostics"][0]["code"] == "INVALID_PAYMENT"


def test_system_wiring_and_constructor_validation():
    parts = describe_parts()
    assert [part["name"] for part in parts] == ["invoicing", "payments", "refunds", "reporting"]
    assert [part["capability"] for part in parts] == [
        "calculate_invoice",
        "apply_payment",
        "issue_refund",
        "billing_report",
    ]
    assert parts[1]["requires"] == ("invoicing",)
    assert parts[3]["requires"] == ("refunds",)
    system = build_billing_system(clock=FakeClock(NOW))
    assert system.validate_wiring()["ok"] is True
    partial = BillingSystem(clock=FakeClock(NOW))
    partial.install("invoicing", calculate_invoice)
    assert partial.validate_wiring()["missing"] == ["payments", "refunds", "reporting"]
    assert partial.issue(_invoice())["ok"] is True
    try:
        partial.pay(_payment())
    except BillingError as exc:
        assert "payments" in str(exc)
    else:
        raise AssertionError("expected BillingError for missing payments part")
    for name, fn in (("invoicing", calculate_invoice), ("other", "not callable"), ("", calculate_invoice)):
        try:
            partial.install(name, fn)
        except BillingError:
            continue
        raise AssertionError(f"expected BillingError for {name!r}")
    for kwargs in ({"ledger": "nope"}, {"clock": 5}):
        try:
            BillingSystem(**kwargs)
        except BillingError:
            continue
        raise AssertionError(f"expected BillingError for {kwargs}")
    parts[0]["name"] = "mutated"
    assert describe_parts()[0]["name"] == "invoicing"


def test_results_and_ledger_are_defensive_copies():
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    issued = calculate_invoice(_invoice(), ledger, clock)
    issued["invoice"]["total_cents"] = 1
    issued["invoice"]["lines"][0]["quantity"] = 99
    assert ledger.invoice("INV-1001")["total_cents"] == 6005
    assert ledger.invoice("INV-1001")["lines"][0]["quantity"] == 3
    payment = _payment(amount_cents=1000)
    snapshot = str(payment)
    applied = apply_payment(payment, ledger, clock)
    assert str(payment) == snapshot
    applied["invoice"]["paid_cents"] = 99_999
    assert ledger.invoice("INV-1001")["paid_cents"] == 1000
    entries = ledger.entries()
    entries[0]["amount_cents"] = 0
    assert ledger.entries()[0]["amount_cents"] == 6005
    report = billing_report(ledger)
    report["invoices"][0]["total_cents"] = 0
    assert ledger.invoice("INV-1001")["total_cents"] == 6005
    snap = ledger.snapshot()
    snap["invoices"].clear()
    assert len(ledger.snapshot()["invoices"]) == 1
    assert ledger.invoice("INV-MISSING") is None and ledger.refund("REF-MISSING") is None


def test_determinism_and_broken_clock_leaves_no_partial_state():
    case = {
        "invoice": _invoice(),
        "payments": [{"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 6005}],
        "refunds": [{"refund_id": "REF-1", "invoice_id": "INV-1001", "amount_cents": 1000, "reason": "return"}],
    }
    first = build_billing_system(clock=FakeClock(NOW)).run(case)
    second = build_billing_system(clock=FakeClock(NOW)).run(case)
    assert first == second
    ledger = BillingLedger()
    clock = FakeClock(NOW)
    calculate_invoice(_invoice(), ledger, clock)

    def broken_clock():
        raise RuntimeError("offline")

    failed_payment = apply_payment(_payment(amount_cents=1000), ledger, broken_clock)
    assert failed_payment["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert ledger.invoice("INV-1001")["paid_cents"] == 0
    assert len(ledger.entries()) == 1
    apply_payment(_payment(amount_cents=1000), ledger, clock)
    failed_refund = issue_refund(_refund(amount_cents=100), ledger, broken_clock)
    assert failed_refund["diagnostics"][0]["code"] == "CLOCK_ERROR"
    assert ledger.invoice("INV-1001")["refunded_cents"] == 0
    assert len(ledger.entries()) == 2
```

## Examples

```python
# Example 1: calculate and issue an invoice in integer cents.
from datetime import datetime, timezone

fixed_clock = lambda: datetime(2026, 4, 10, 9, 30, tzinfo=timezone.utc)
invoice_request = {
    "invoice_id": "INV-1001",
    "customer": "acme",
    "currency": "usd",
    "lines": [{"description": "Consulting", "quantity": 3, "unit_price_cents": 1999}],
    "discount_bps": 750,
    "tax_rate_bps": 825,
}
ledger = BillingLedger()
issued = calculate_invoice(invoice_request, ledger, fixed_clock)
invoice = issued["invoice"]
print(invoice["subtotal_cents"], invoice["discount_cents"], invoice["taxable_cents"])
print(invoice["tax_cents"], invoice["total_cents"], invoice["status"])

# Example 2: partial payment, final payment, refund, and refund replay.
partial = apply_payment(
    {"payment_id": "PAY-1", "invoice_id": "INV-1001", "amount_cents": 2000}, ledger, fixed_clock
)
print(partial["invoice"]["status"], partial["invoice"]["balance_cents"])
final = apply_payment(
    {"payment_id": "PAY-2", "invoice_id": "INV-1001", "amount_cents": 4005}, ledger, fixed_clock
)
print(final["invoice"]["status"], final["invoice"]["balance_cents"])
refund = issue_refund(
    {"refund_id": "REF-1", "invoice_id": "INV-1001", "amount_cents": 1000, "reason": "goodwill"},
    ledger,
    fixed_clock,
)
print(refund["invoice"]["status"], refund["invoice"]["refunded_cents"], refund["invoice"]["balance_cents"])
replay = issue_refund(
    {"refund_id": "REF-1", "invoice_id": "INV-1001", "amount_cents": 1000, "reason": "goodwill"},
    ledger,
    fixed_clock,
)
print(replay["status"], replay["replayed"], len(ledger.entries()))

# Example 3: structured diagnostics for invalid billing input.
print(calculate_invoice({"invoice_id": "", "lines": []}, ledger, fixed_clock)["diagnostics"])
print(apply_payment({"payment_id": "PAY-9", "invoice_id": "INV-1001", "amount_cents": 99999}, ledger, fixed_clock)["diagnostics"])

# Example 4: one scripted lifecycle case through the wired system.
case_system = build_billing_system(clock=fixed_clock)
case = {
    "invoice": {**invoice_request, "invoice_id": "INV-2001"},
    "payments": [{"payment_id": "PAY-C1", "invoice_id": "INV-2001", "amount_cents": 3000}],
    "refunds": [{"refund_id": "REF-C1", "invoice_id": "INV-2001", "amount_cents": 500, "reason": "discount"}],
}
result = case_system.run(case)
print(result["status"], [step["stage"] for step in result["trace"]])
print(result["invoice"]["status"], result["invoice"]["balance_cents"])
print(case_system.report()["summary"])
```

## Conformance

- [ ] Frontmatter preserves id `example-billing-system`, name `Billing and Invoice System`, type `system`,
      version `2.0.0`, author, MIT license, Python `>=3.12`, tags, empty dependencies, the four capabilities,
      and filesystem read permission.
- [ ] `calculate_invoice` uses integer cents and basis points only, rounds half-up, rejects invalid inputs, and is idempotent with conflict detection.
- [ ] `apply_payment` enforces positive amounts, outstanding balance, currency match, lifecycle transitions, idempotency, and conflict detection.
- [ ] `issue_refund` requires a reason, enforces paid-minus-refunded caps, updates lifecycle status, and is idempotent with conflict detection.
- [ ] `billing_report` returns deterministic totals, status counts, per-currency buckets, invoices, and entries, and refuses invalid ledgers.
- [ ] `build_billing_system` installs all parts, validates wiring, stops lifecycle runs at the first refusal, and preserves prior ledger effects.
- [ ] Replays and failed clock validations do not mutate the ledger or append entries.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Malformed invoice | Not a mapping or bad id, customer, or lines | `INVALID_REQUEST`, `INVALID_INVOICE_ID`, `INVALID_CUSTOMER`, `INVALID_LINES`, `INVALID_LINE` | Fix invoice fields |
| Bad invoice line | Bad description, quantity, or unit price | `INVALID_DESCRIPTION`, `INVALID_QUANTITY`, `INVALID_UNIT_PRICE` | Fix line values |
| Bad rate or currency | Discount/tax out of range or non-ISO currency | `INVALID_DISCOUNT`, `INVALID_TAX_RATE`, `INVALID_CURRENCY` | Use 0-10000 bps and three-letter codes |
| Zero total | Subtotal zero or full discount | `INVALID_TOTAL` | Price at least one line or lower the discount |
| Invoice conflict | Same invoice id with different content | `INVOICE_CONFLICT` | Use a new invoice id |
| Unknown invoice | Payment or refund references a missing invoice | `UNKNOWN_INVOICE` | Issue the invoice first |
| Payment over balance | Amount exceeds outstanding balance | `PAYMENT_EXCEEDS_BALANCE`, `INVOICE_PAID`, `INVOICE_CLOSED` | Reduce amount or use a new invoice |
| Payment conflict | Same payment id with changed payload | `PAYMENT_CONFLICT` | Use a new payment id |
| Invalid refund | Missing reason or amount above refundable total | `MISSING_REASON`, `REFUND_EXCEEDS_PAID`, `NO_REFUNDABLE_AMOUNT` | Provide a reason and stay within paid minus refunded |
| Refund conflict | Same refund id with changed payload | `REFUND_CONFLICT` | Use a new refund id |
| Currency mismatch | Payment or refund currency differs from invoice | `CURRENCY_MISMATCH` | Use the invoice currency |
| Clock failure | Clock raises or returns a non-datetime | `CLOCK_ERROR`, `INVALID_CLOCK` | Return an aware `datetime` |
| Bad ledger or case | Wrong ledger type or malformed case lists | `INVALID_LEDGER`, `INVALID_CASE` | Pass `BillingLedger` and list fields |

## Quick Reference

| Task | Function or Class |
|------|-------------------|
| Calculate/issue invoice | `calculate_invoice(request, ledger=None, clock=None)` |
| Apply payment | `apply_payment(payment, ledger, clock=None)` |
| Issue refund | `issue_refund(refund, ledger, clock=None)` |
| Build report | `billing_report(ledger)` |
| Build wired system | `build_billing_system(ledger=None, clock=None)` |
| Lifecycle run | `BillingSystem.run(case)` |
| Convenience calls | `system.issue()`, `system.pay()`, `system.refund()`, `system.report()` |
| Inspect wiring | `describe_parts()`, `system.validate_wiring()`, `PART_SPECS` |
| Ledger state | `BillingLedger.snapshot()`, `invoices()`, `entries()`, `invoice()`, `payment()`, `refund()` |
| Constants | `DEFAULT_CURRENCY`, `INVOICE_STATUSES` |
| Diagnostics | `Diagnostic.as_dict()`, `BillingError` |

## Related Modules

- [Order Processing System](system.mam) charges an order and shows the original three-part system wiring.
- [Fulfillment Pipeline System](fulfillment-system.mam) shares reservation idempotency, compensation records, and injected clocks.
- [Approval Workflow System](approval-system.mam) uses the same idempotent audit and threshold patterns for approval decisions.
- [Notification Dispatch System](notification-system.mam) sends billing notices with the same deterministic delivery contract.

## References

- [MAM Specification](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [System Example](../../system.mam)
- Python `hashlib`, `json`, and `datetime` standard library documentation
