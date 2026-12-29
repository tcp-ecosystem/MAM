---
# MAM Metadata
id: examples-workflow
name: Workflow System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five workflow examples — ledger ETL, order fulfillment, data sync,
  content review, and release pipeline — into one validated deterministic system
  with registry contracts, ordering guarantees, retries, compensation, inventory
  reporting, and an end-to-end lifecycle demo driven by an injected clock.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - workflow

dependencies:
  - name: example-workflow
    version: ">=2.0.0"
  - name: example-order-workflow
    version: ">=2.0.0"
  - name: example-data-sync-workflow
    version: ">=2.0.0"
  - name: example-content-review-workflow
    version: ">=2.0.0"
  - name: example-release-workflow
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
# Workflow System
## Purpose
Composition root for the `workflow` example folder. It wires five deterministic workflow modules into one
acyclic lifecycle: Ledger ETL -> Order Fulfillment -> Data Sync -> Content Review -> Release Pipeline.
It validates contracts, ordering, retries, and compensation guarantees, exposes `validate` and `inventory`
modes, and runs an offline deterministic `demo` through embedded in-memory handlers with an injected
monotonic clock, structured diagnostics, and an ordered trace.
## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options; omitted keys use deterministic defaults |
| clock_start | integer | No | Non-negative injected clock start; defaults to `1700000000` |
| ledger_load_failures | integer | No | Initial transient ledger sink failures; defaults to `1` |
| dispatch_failures | integer | No | Initial transient carrier failures; defaults to `1` |
| resolve_strategy | string | No | `prefer_source`, `prefer_target`, `latest_timestamp`, or `fail` |
| request_changes | boolean | No | Run a content revision round before approval; defaults to `true` |
| approvals | list | No | Distinct release approver ids; defaults to `["alice", "bob"]` |
## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `ok`, `failed` for a demo stage failure, or `error` for invalid input |
| order, modules, capabilities, edges | list | Deterministic order, ids, capability union, and requirement edges |
| registry, inventory | list, object | Descriptors with contracts/steps/guarantees and ownership report |
| dependencies | object | Declared requirements per workflow id |
| diagnostics, errors, warnings | list | Structured validation/runtime diagnostics and formatted messages |
| trace, result | list, object | Ordered stage/step trace and demo stages, failure, trace, diagnostics |
## Modules

| Module ID | Name | Capabilities | Ordered Steps |
|-----------|------|--------------|---------------|
| `example-workflow` | Ledger Extract Transform Load | `extract`, `transform`, `load`, `run_pipeline` | extract -> transform -> load |
| `example-order-workflow` | Order Fulfillment Workflow | `validate_steps`, `execute_order`, `compensate_order`, `order_report` | reserve -> pack -> dispatch |
| `example-data-sync-workflow` | Data Sync Workflow | `plan_sync`, `apply_sync`, `resolve_conflicts`, `sync_report` | resolve_conflicts -> plan_sync -> apply_sync |
| `example-content-review-workflow` | Content Review Workflow | `assign_review`, `record_decision`, `request_changes`, `review_summary` | assign_review -> request_changes -> record_decision |
| `example-release-workflow` | Release Pipeline Workflow | `plan_release`, `build_artifacts`, `verify_release`, `publish_release` | plan_release->build_artifacts->verify_release->publish_release |
## Capabilities
### compose
Assemble descriptors with contracts, ordered steps, inputs, outputs, retries, and compensation guarantees.
### inventory
Report workflow count, order, edges, capability ownership, system capabilities, and full descriptors.
### orchestrate
Run all five embedded handlers with an injected clock, retries, compensation, trace, and diagnostics.
### validate
Check duplicate ids, local capabilities, ownership conflicts, empty fields, bad requirements, edge errors, and cycles.
## Rules
- Registry validation runs first; capabilities have one owner and requirements/edges reference declared ids.
- Topological order is deterministic and acyclic: ledger ETL -> order -> sync -> review -> release.
- Ledger retries only transient load failures; order retries dispatch then compensates completed steps in reverse.
- Sync conflicts are deterministic; review assigns the least-loaded reviewer; release runs all gates; modes are offline, stdlib-only, side-effect free.
## Workflow

```mermaid
flowchart LR
    Ledger[Ledger ETL] --> Order[Order Fulfillment]
    Order --> Sync[Data Sync]
    Sync --> Review[Content Review]
    Review --> Release[Release Pipeline]
    Release --> Report[System Report]
```
## Python

```python
"""Deterministic workflow system composition, validation, and lifecycle demo."""
from __future__ import annotations
import copy
import hashlib
import json
import re
from collections import deque
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_CLOCK_START, LEDGER_RETRIES = 1_700_000_000, 3
ORDER_BUDGETS = (("reserve", 2), ("pack", 1), ("dispatch", 2))
CONFLICT_STRATEGIES = ("prefer_source", "prefer_target", "latest_timestamp", "fail")
DEFAULT_APPROVERS = ("alice", "bob")
APPROVER_RE = re.compile(r"^[a-z][a-z0-9._-]{1,31}$")
SEMVER_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
CHANNELS, ARTIFACT_KINDS = ("stable", "beta", "canary"), ("wheel", "tarball", "binary", "manifest")
CHANGE_KINDS = ("breaking", "security", "feat", "fix", "docs", "chore")
KIND_ORDER = {kind: index for index, kind in enumerate(CHANGE_KINDS)}
BUMP_RANK = {"none": 0, "patch": 1, "minor": 2, "major": 3}
class SystemError(ValueError):
    """Raised when system input or a mode violates the contract."""
class StepRefused(RuntimeError):
    """Permanent workflow refusal that must never be retried."""
    def __init__(self, step: str, reason: str) -> None:
        super().__init__(f"{step}: {reason}"); self.step, self.reason = step, reason
@dataclass(frozen=True)
class Diagnostic:
    """Structured validation or runtime diagnostic."""
    severity: str; code: str; message: str; source: str = "examples-workflow"
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class WorkflowSpec:
    """Contract, ordering, retry, and compensation metadata for one module."""
    id: str; name: str; contract: str
    capabilities: tuple[str, ...]; inputs: tuple[str, ...]; outputs: tuple[str, ...]
    requires: tuple[str, ...] = (); steps: tuple[str, ...] = ()
    retry_policy: str = ""; compensation: str = ""; version: str = "2.0.0"
WORKFLOWS: tuple[WorkflowSpec, ...] = (
    WorkflowSpec("example-workflow", "Ledger Extract Transform Load", "Three-step ledger ETL: extract, normalise, deduplicate, load",
                 ("extract", "transform", "load", "run_pipeline"), ("raw", "batch_id", "sink", "retries"), ("records", "rows", "written", "run"), steps=("extract", "transform", "load"),
                 retry_policy="Load only: up to 3 attempts for transient sink failures; refusals are never retried", compensation="All-or-nothing batch write appends nothing on failure so retries never duplicate rows"),
    WorkflowSpec("example-order-workflow", "Order Fulfillment Workflow", "Reserve, pack, and dispatch an order with bounded retries and reverse compensation",
                 ("validate_steps", "execute_order", "compensate_order", "order_report"), ("order", "inventory", "carrier", "clock", "policy"), ("validation", "run", "compensation", "report"), requires=("example-workflow",),
                 steps=("reserve", "pack", "dispatch"), retry_policy="Reserve and dispatch retry transient provider failures; permanent refusals stop at once", compensation="Failed orders compensate in reverse: discard package, release stock, cancel shipment"),
    WorkflowSpec("example-data-sync-workflow", "Data Sync Workflow", "Three-way snapshot sync with ordered conflict rules, fingerprinted plans, and checkpoints",
                 ("plan_sync", "apply_sync", "resolve_conflicts", "sync_report"), ("base", "source", "target", "rules", "store", "clock", "checkpoint", "limit"), ("plan", "conflicts", "run", "report"), requires=("example-order-workflow",),
                 steps=("validate", "resolve_conflicts", "plan_sync", "apply_sync"), retry_policy="Drift or invalid checkpoints stop as blocked or failed; no partial retry is attempted", compensation="Checkpoint binds the plan fingerprint so a partial apply resumes only after re-planning"),
    WorkflowSpec("example-content-review-workflow", "Content Review Workflow", "Deterministic review rounds with least-loaded assignment, decisions, and change requests",
                 ("assign_review", "record_decision", "request_changes", "review_summary"), ("board", "content", "reviewer", "content_id", "reviewer_id", "decision", "instructions"), ("assignment", "decision", "change_request", "summary"), requires=("example-data-sync-workflow",),
                 steps=("register_reviewer", "assign_review", "request_changes", "record_decision", "review_summary"), retry_policy="No automatic retries; refused transitions return diagnostics until the author resubmits", compensation="Open change requests resolve on resubmission; approved and rejected assignments close permanently"),
    WorkflowSpec("example-release-workflow", "Release Pipeline Workflow", "Fingerprinted release plan, in-memory checksums, ordered gates, and ready or blocked publish plan",
                 ("plan_release", "build_artifacts", "verify_release", "publish_release"), ("request", "clock", "policy", "approvals"), ("plan", "build", "verification", "publish_plan"), requires=("example-content-review-workflow",),
                 steps=("plan_release", "build_artifacts", "verify_release", "publish_release"), retry_policy="No automatic retries; every gate runs and publish stays blocked until all bindings pass", compensation="Every publish plan carries redeploy_previous or withdraw rollback steps before going live"),
)
MODULES = tuple(w.id for w in WORKFLOWS)
EDGES = tuple((w.requires[0], w.id) for w in WORKFLOWS if w.requires)
WORKFLOW_CAPABILITIES = tuple(sorted({cap for w in WORKFLOWS for cap in w.capabilities}))
CAPABILITIES = tuple(sorted(set(WORKFLOW_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
@dataclass(frozen=True)
class CompositionReport:
    """Validated workflow system composition."""
    status: str; modules: tuple[str, ...]; order: tuple[str, ...]; capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]; dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = ()
    @property
    def ok(self) -> bool:
        return self.status == "ok"
def describe_workflows(workflows: Sequence[WorkflowSpec] = WORKFLOWS) -> list[dict[str, Any]]:
    """Return registry descriptors in declaration order."""
    return [{"id": w.id, "name": w.name, "version": w.version, "contract": w.contract, "capabilities": list(w.capabilities), "inputs": list(w.inputs),
             "outputs": list(w.outputs), "requires": list(w.requires), "steps": list(w.steps), "retry_policy": w.retry_policy, "compensation": w.compensation} for w in workflows]
def validate_registry(workflows: Sequence[WorkflowSpec] = WORKFLOWS) -> list[Diagnostic]:
    """Validate ids, required fields, capabilities, ownership, and requirements."""
    out, seen, owners = [], set(), {}
    fields = (("name", "EMPTY_WORKFLOW_NAME", "a name"), ("contract", "EMPTY_CONTRACT", "a contract"), ("capabilities", "EMPTY_CAPABILITIES", "capabilities"), ("inputs", "EMPTY_INPUTS", "inputs"), ("outputs", "EMPTY_OUTPUTS", "outputs"), ("steps", "EMPTY_STEPS", "ordered steps"), ("retry_policy", "EMPTY_RETRY_POLICY", "a retry policy"), ("compensation", "EMPTY_COMPENSATION", "a compensation guarantee"))
    for w in workflows:
        if not w.id.strip(): out.append(Diagnostic("error", "EMPTY_WORKFLOW_ID", "workflow id must be non-empty")); continue
        if w.id in seen: out.append(Diagnostic("error", "DUPLICATE_WORKFLOW_ID", f"workflow id {w.id!r} is duplicated", w.id))
        seen.add(w.id)
        for attr, code, label in fields:
            value = getattr(w, attr)
            if not value or (isinstance(value, str) and not value.strip()) or (isinstance(value, tuple) and any(not str(i).strip() for i in value)):
                out.append(Diagnostic("error", code, f"workflow {w.id!r} must declare {label}", w.id))
        if len(set(w.capabilities)) != len(w.capabilities): out.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY", f"workflow {w.id!r} repeats a capability", w.id))
        for cap in w.capabilities:
            owner = owners.get(cap)
            if owner is not None and owner != w.id: out.append(Diagnostic("error", "CAPABILITY_CONFLICT", f"capability {cap!r} owned by {owner!r} and {w.id!r}", w.id))
            else: owners[cap] = w.id
    known = {w.id for w in workflows}
    for w in workflows:
        if len(set(w.requires)) != len(w.requires): out.append(Diagnostic("error", "DUPLICATE_REQUIREMENT", f"workflow {w.id!r} repeats a requirement", w.id))
        for req in w.requires:
            if not req.strip(): out.append(Diagnostic("error", "EMPTY_REQUIREMENT", f"workflow {w.id!r} has an empty requirement", w.id))
            elif req == w.id: out.append(Diagnostic("error", "SELF_REQUIREMENT", f"workflow {w.id!r} cannot require itself", w.id))
            elif req not in known: out.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"workflow {w.id!r} requires unknown {req!r}", w.id))
    return out
def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known workflow ids."""
    out, known_set, seen = [], set(known), set()
    for source, target in edges:
        if source not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set: out.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target: out.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen: out.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return out
def _adjacency(workflows: Sequence[WorkflowSpec]) -> dict[str, set[str]]:
    known, adjacency = {w.id for w in workflows}, {w.id: set() for w in workflows}
    for w in workflows:
        for req in w.requires:
            if req in known and req != w.id: adjacency.setdefault(req, set()).add(w.id)
    return adjacency
def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            if (cycle := visit(target)) is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node); return None
    return next((cycle for node in sorted(adjacency) if (cycle := visit(node)) is not None), None)
def topological_order(workflows: Sequence[WorkflowSpec] = WORKFLOWS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency, indegree = _adjacency(workflows), {w.id: 0 for w in workflows}
    for targets in adjacency.values():
        for target in targets: indegree[target] += 1
    ready, order = deque(sorted(node for node, degree in indegree.items() if degree == 0)), []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: ready.append(target)
    out = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        out.append(Diagnostic("error", "WORKFLOW_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle or ('unknown',))}"))
        out.extend(Diagnostic("error", "UNORDERED_WORKFLOW", f"workflow {node!r} could not be ordered") for node in sorted(set(adjacency) - set(order)))
    return tuple(order), out
def validate_composition(workflows: Sequence[WorkflowSpec] = WORKFLOWS, edges: Sequence[tuple[str, str]] | None = None) -> CompositionReport:
    """Validate the complete workflow system composition."""
    if edges is None: edges = tuple((w.requires[0], w.id) for w in workflows if w.requires)
    out = validate_registry(workflows) + validate_edges(edges, [w.id for w in workflows])
    cycle = _find_cycle(_adjacency(workflows))
    if cycle is not None: out.append(Diagnostic("error", "WORKFLOW_CYCLE", f"composition graph contains a cycle: {' -> '.join(cycle)}"))
    order, order_out = topological_order(workflows); out.extend(order_out)
    capabilities = tuple(sorted({cap for w in workflows for cap in w.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport("error" if any(d.severity == "error" for d in out) else "ok", tuple(w.id for w in workflows), order, capabilities, tuple(edges), {w.id: tuple(w.requires) for w in workflows}, tuple(out))
def inventory(workflows: Sequence[WorkflowSpec] = WORKFLOWS) -> dict[str, Any]:
    """Return a structured inventory of workflows, guarantees, and ownership."""
    ownership: dict[str, list[str]] = {}
    for w in workflows:
        for cap in w.capabilities: ownership.setdefault(cap, []).append(w.id)
    return {"count": len(workflows), "order": list(topological_order(workflows)[0]), "edges": [[w.requires[0], w.id] for w in workflows if w.requires],
            "workflows": describe_workflows(workflows), "capabilities": {k: sorted(v) for k, v in sorted(ownership.items())}, "system_capabilities": list(SYSTEM_CAPABILITIES)}
class _Clock:
    """Injected monotonic integer clock; each read advances by one second."""
    def __init__(self, start: int = DEFAULT_CLOCK_START) -> None:
        if isinstance(start, bool) or not isinstance(start, int) or start < 0: raise SystemError("clock_start must be a non-negative integer")
        self._value = start
    def __call__(self) -> int:
        value, self._value = self._value, self._value + 1
        return value
def extract(raw: Sequence[str]) -> list[dict[str, Any]]:
    """Parse id,currency,amount lines into records; refuse malformed input."""
    if not raw: raise StepRefused("extract", "export contained no lines")
    records = []
    for number, line in enumerate(raw, start=1):
        parts = str(line).split(",")
        if len(parts) != 3: raise StepRefused("extract", f"line {number} is not three comma-separated fields")
        entry_id, currency, amount = (part.strip() for part in parts)
        if not entry_id: raise StepRefused("extract", f"line {number} has no entry id")
        records.append({"entry_id": entry_id, "currency": currency, "amount": amount})
    return records
def transform(records: Sequence[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Normalise amounts to integer cents and keep the first entry per id."""
    rows, seen = [], set()
    for record in records:
        raw_amount = str(record["amount"])
        if not raw_amount.lstrip("-").isdigit(): raise StepRefused("transform", f"amount {raw_amount!r} is not an integer number of cents")
        entry_id = str(record["entry_id"])
        if entry_id not in seen:
            seen.add(entry_id); rows.append({"entry_id": entry_id, "currency": str(record["currency"]).upper(), "amount_cents": int(raw_amount)})
    return rows
def load(sink: list[dict[str, Any]], batch_id: str, rows: Sequence[Mapping[str, Any]], failures: int = 0, retries: int = LEDGER_RETRIES) -> dict[str, Any]:
    """Write once, retrying transient sink failures within the load budget."""
    attempts = max(1, retries)
    if failures < attempts:
        sink.extend(dict(row) for row in rows); return {"ok": True, "attempts": failures + 1, "written": len(rows), "error": None}
    return {"ok": False, "attempts": attempts, "written": 0, "error": f"sink for {batch_id} is not ready on attempt {attempts}"}
def run_pipeline(raw: Sequence[str], batch_id: str, failures: int = 0, retries: int = LEDGER_RETRIES, clock: Callable[[], int] | None = None) -> dict[str, Any]:
    """Run extract, transform, and load in order, stopping at the first refusal."""
    tick, sink, run, records, rows = clock or (lambda: 0), [], [], [], []
    for name in ("extract", "transform", "load"):
        try:
            if name == "extract": records = extract(raw)
            elif name == "transform": rows = transform(records)
            else:
                outcome = load(sink, batch_id, rows, failures, retries)
                run.append({"step": name, "attempts": outcome["attempts"], "ok": outcome["ok"], "error": outcome["error"], "at": tick()})
                return {"ok": outcome["ok"], "failed_at": None if outcome["ok"] else name, "run": run, "written": outcome["written"], "rows": rows, "sink_rows": len(sink)}
        except StepRefused as exc:
            run.append({"step": name, "attempts": 1, "ok": False, "error": exc.reason, "at": tick()})
            return {"ok": False, "failed_at": name, "run": run, "written": 0, "rows": rows, "sink_rows": len(sink)}
        run.append({"step": name, "attempts": 1, "ok": True, "error": None, "at": tick()})
    raise AssertionError("unreachable")
class _OrderProviders:
    """Pure in-memory inventory and carrier providers for the order demo."""
    def __init__(self, on_hand: Mapping[str, int], dispatch_failures: int = 0) -> None:
        self.on_hand, self.dispatch_failures, self.reservations, self.shipments, self.attempts = dict(on_hand), dispatch_failures, {}, {}, {}
    def reserve(self, order_id: str, lines: Sequence[tuple[str, int]]) -> dict[str, int]:
        if order_id in self.reservations: return dict(self.reservations[order_id])
        required: dict[str, int] = {}
        for sku, qty in lines: required[sku] = required.get(sku, 0) + qty
        for sku in sorted(required):
            if self.on_hand.get(sku, 0) < required[sku]: raise StepRefused("reserve", f"insufficient stock for {sku}")
            self.on_hand[sku] -= required[sku]
        self.reservations[order_id] = {sku: required[sku] for sku in sorted(required)}; return dict(self.reservations[order_id])
    def release(self, order_id: str) -> bool:
        reserved = self.reservations.pop(order_id, None)
        if reserved is None: return False
        for sku, qty in reserved.items(): self.on_hand[sku] = self.on_hand.get(sku, 0) + qty
        return True
    def dispatch(self, order_id: str, units: int, sku_count: int) -> dict[str, Any]:
        self.attempts[order_id] = self.attempts.get(order_id, 0) + 1
        if self.attempts[order_id] <= self.dispatch_failures: raise StepRefused("dispatch", f"transient: carrier unavailable on attempt {self.attempts[order_id]}")
        if order_id not in self.shipments: self.shipments[order_id] = {"tracking": f"TRK-{order_id}", "units": units, "sku_count": sku_count}
        return dict(self.shipments[order_id])
def validate_order_steps(order: Mapping[str, Any]) -> tuple[str, ...]:
    """Validate an order and return the fixed reserve, pack, dispatch plan."""
    order_id, customer, lines = order.get("order_id"), order.get("customer"), order.get("lines")
    if not isinstance(order_id, str) or not re.match(r"^[A-Z0-9][A-Z0-9-]{2,31}$", order_id): raise StepRefused("validate_steps", "invalid order_id")
    if not isinstance(customer, str) or not customer.strip() or len(customer) > 64: raise StepRefused("validate_steps", "customer must be 1..64 characters")
    if not isinstance(lines, (list, tuple)) or not lines: raise StepRefused("validate_steps", "order must contain at least one line")
    seen: set[str] = set()
    for line in lines:
        sku, qty = (line.get("sku"), line.get("quantity")) if isinstance(line, Mapping) else (None, None)
        if not isinstance(sku, str) or not re.match(r"^[A-Z0-9][A-Z0-9-]{1,15}$", sku) or sku in seen: raise StepRefused("validate_steps", "invalid or duplicate sku")
        seen.add(sku)
        if isinstance(qty, bool) or not isinstance(qty, int) or not 1 <= qty <= 1000: raise StepRefused("validate_steps", "quantity must be 1..1000")
    return tuple(name for name, _ in ORDER_BUDGETS)
def execute_order(order: Mapping[str, Any], providers: _OrderProviders, clock: Callable[[], int]) -> dict[str, Any]:
    """Execute reserve, pack, and dispatch with per-step retry budgets."""
    validate_order_steps(order); order_id, budgets = str(order["order_id"]), dict(ORDER_BUDGETS)
    lines = tuple((str(line["sku"]), int(line["quantity"])) for line in order["lines"])
    steps, reservation, package, failed_at = [], None, None, None
    for name in ("reserve", "pack", "dispatch"):
        attempts = 0
        while True:
            attempts += 1
            try:
                if name == "reserve": reservation = providers.reserve(order_id, lines); detail = f"reserved {sum(reservation.values())} unit(s)"
                elif name == "pack":
                    if reservation != {sku: qty for sku, qty in lines}: raise StepRefused("pack", "reservation does not match order lines")
                    package = {"units": sum(reservation.values()), "items": dict(reservation)}; detail = f"packed {package['units']} unit(s)"
                else: detail = f"dispatched tracking {providers.dispatch(order_id, int(package['units']), len(package['items']))['tracking']}"
            except StepRefused as exc:
                if str(exc).startswith("dispatch: transient") and attempts <= budgets[name]: continue
                steps.append({"step": name, "status": "failed", "attempts": attempts, "error": str(exc), "detail": None, "at": clock()}); failed_at = name; break
            else: steps.append({"step": name, "status": "succeeded", "attempts": attempts, "error": None, "detail": detail, "at": clock()}); break
        if failed_at is not None: break
    return {"order_id": order_id, "status": "completed" if failed_at is None else "failed", "failed_at": failed_at, "steps": steps}
def compensate_order(run: Mapping[str, Any], providers: _OrderProviders, clock: Callable[[], int]) -> dict[str, Any]:
    """Compensate completed steps in reverse order; idempotent per step."""
    actions, order_id = [], str(run["order_id"])
    for step in reversed(run["steps"]):
        if step["status"] != "succeeded": continue
        if step["step"] == "dispatch": detail = "shipment cancelled" if providers.shipments.pop(order_id, None) else "no shipment to cancel"
        elif step["step"] == "pack": detail = "package discarded"
        else: detail = "reservation released" if providers.release(order_id) else "no reservation to release"
        actions.append({"step": step["step"], "ok": True, "detail": detail, "at": clock()})
    return {"ok": True, "actions": actions}
def order_report(run: Mapping[str, Any], compensation: Mapping[str, Any], providers: _OrderProviders) -> dict[str, Any]:
    """Return a JSON-friendly order fulfillment report."""
    steps, actions = [dict(s) for s in run["steps"]], [dict(a) for a in compensation["actions"]]
    return {"order_id": run["order_id"], "status": run["status"], "ok": run["status"] == "completed", "failed_at": run["failed_at"], "steps": steps,
            "completed_steps": [s["step"] for s in steps if s["status"] == "succeeded"], "total_attempts": sum(s["attempts"] for s in steps),
            "compensation": {"ok": bool(compensation["ok"]), "actions": actions}, "inventory": {"on_hand": dict(sorted(providers.on_hand.items())), "reservations": sorted(providers.reservations)},
            "carrier": {"shipments": sorted(providers.shipments)}}
def resolve_conflicts(base: Mapping[str, Any], source: Mapping[str, Any], target: Mapping[str, Any], strategy: str = "prefer_source") -> dict[str, Any]:
    """Evaluate divergent keys with a deterministic conflict strategy."""
    if strategy not in CONFLICT_STRATEGIES: raise StepRefused("resolve_conflicts", f"unknown strategy {strategy!r}")
    decisions = []
    for key in sorted(set(base) | set(source) | set(target)):
        before, incoming, current = base.get(key), source.get(key), target.get(key)
        if incoming == current or incoming == before or current == before: continue
        decision = {"key": key, "strategy": strategy, "winner": None, "resolved": False, "message": "rule requested failure"}
        if strategy in ("prefer_source", "prefer_target"):
            winner = "source" if strategy == "prefer_source" else "target"; decision.update(winner=winner, resolved=True, message=f"rule prefers {winner}")
        elif strategy == "latest_timestamp":
            s_at, t_at = (incoming.get("updated_at") if isinstance(incoming, Mapping) else None), (current.get("updated_at") if isinstance(current, Mapping) else None)
            if all(isinstance(v, int) and not isinstance(v, bool) and v >= 0 for v in (s_at, t_at)):
                winner = "source" if s_at >= t_at else "target"; decision.update(winner=winner, resolved=True, message="timestamps equal; tie-break prefers source" if s_at == t_at else f"{winner} timestamp is newer")
            else: decision["message"] = "updated_at must be a non-negative integer on both records"
        decisions.append(decision)
    diagnostics = [{"code": "unresolved_conflict", "subject": d["key"], "message": d["message"]} for d in decisions if not d["resolved"]]
    return {"ok": not diagnostics, "decisions": decisions, "diagnostics": diagnostics}
def plan_sync(base: Mapping[str, Any], source: Mapping[str, Any], target: Mapping[str, Any], strategy: str = "prefer_source") -> dict[str, Any]:
    """Build a fingerprinted, key-sorted sync plan from three snapshots."""
    conflicts = resolve_conflicts(base, source, target, strategy); by_key, entries = {d["key"]: d for d in conflicts["decisions"]}, []
    for key in sorted(set(base) | set(source) | set(target)):
        before, incoming, current = base.get(key), source.get(key), target.get(key)
        if incoming == current: continue
        s_changed, t_changed, entry = incoming != before, current != before, None
        if s_changed and not t_changed:
            action = "delete" if incoming is None else ("create" if current is None else "update")
            entry = {"key": key, "action": action, "before": copy.deepcopy(current), "after": copy.deepcopy(incoming), "reason": "source changed", "resolution": None, "conflict": False}
        elif s_changed and t_changed:
            decision = by_key.get(key)
            if decision is None or not decision["resolved"] or decision["winner"] is None: entry = {"key": key, "action": "conflict", "before": copy.deepcopy(current), "after": copy.deepcopy(incoming), "reason": "unresolved conflict", "resolution": None, "conflict": True}
            elif decision["winner"] == "source":
                action = "delete" if incoming is None else ("create" if current is None else "update")
                entry = {"key": key, "action": action, "before": copy.deepcopy(current), "after": copy.deepcopy(incoming), "reason": f"conflict resolved: {strategy}", "resolution": strategy, "conflict": True}
        if entry is not None: entries.append(entry)
    fingerprint = hashlib.sha256(json.dumps(entries, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
    return {"ok": not any(e["action"] == "conflict" for e in entries), "entries": entries, "decisions": conflicts["decisions"], "diagnostics": conflicts["diagnostics"], "fingerprint": fingerprint}
def apply_sync(plan: Mapping[str, Any], target: Mapping[str, Any], clock: Callable[[], int]) -> dict[str, Any]:
    """Apply ready plan entries in key order with before-state drift checks."""
    store, applied, out, total = copy.deepcopy(dict(target)), [], [], len(plan["entries"])
    if not plan["ok"]: return {"ok": False, "status": "blocked", "applied": [], "records": store, "diagnostics": list(plan["diagnostics"]), "checkpoint": {"plan_digest": plan["fingerprint"], "next_index": 0, "total": total, "complete": False}}
    for index, entry in enumerate(plan["entries"]):
        if store.get(entry["key"]) != entry["before"]:
            out.append({"code": "target_drift", "subject": entry["key"], "message": f"target changed before {entry['action']}"})
            return {"ok": False, "status": "failed", "applied": applied, "records": store, "diagnostics": out, "checkpoint": {"plan_digest": plan["fingerprint"], "next_index": index, "total": total, "complete": False}}
        at = clock()
        if entry["action"] == "delete": store.pop(entry["key"], None); action = "deleted"
        else: store[entry["key"]] = copy.deepcopy(entry["after"]); action = "created" if entry["action"] == "create" else "updated"
        applied.append({"key": entry["key"], "action": action, "at": at})
    return {"ok": True, "status": "completed", "applied": applied, "records": store, "diagnostics": [], "checkpoint": {"plan_digest": plan["fingerprint"], "next_index": total, "total": total, "complete": True}}
def sync_report(plan: Mapping[str, Any], run: Mapping[str, Any]) -> dict[str, Any]:
    """Return a JSON-friendly sync report with counts and checkpoint."""
    counts = {"created": 0, "updated": 0, "deleted": 0}
    for change in run["applied"]: counts[change["action"]] = counts.get(change["action"], 0) + 1
    return {"status": run["status"], "ok": bool(run["ok"]), "plan_ok": bool(plan["ok"]), "fingerprint": plan["fingerprint"], "planned_entries": len(plan["entries"]),
            "decisions": [dict(d) for d in plan["decisions"]], "applied_count": len(run["applied"]), "counts_by_action": counts, "applied": [dict(c) for c in run["applied"]],
            "checkpoint": dict(run["checkpoint"]), "records": sorted(run["records"]), "diagnostics": [dict(d) for d in run["diagnostics"]]}
@dataclass(frozen=True)
class _Reviewer:
    reviewer_id: str; skills: tuple[str, ...]; capacity: int = 2; active: bool = True
class _ReviewBoard:
    """Pure in-memory review board with injected clock and SLA tracking."""
    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise SystemError("clock must be callable")
        self.clock, self.max_rounds = clock, 3; self.slas = {"low": 259200, "medium": 86400, "high": 28800}
        self.reviewers, self.current, self.history, self.requests, self.decisions = {}, {}, [], [], []
    def load(self, reviewer_id: str) -> int:
        return sum(1 for i in self.current.values() if i["reviewer_id"] == reviewer_id and i["status"] == "assigned")
    def close(self, assignment: Mapping[str, Any], status: str) -> int:
        now = self.clock(); updated = dict(assignment, status=status, completed_at=now); self.current[updated["content_id"]] = updated
        for index in range(len(self.history) - 1, -1, -1):
            item = self.history[index]
            if item["content_id"] == updated["content_id"] and item["round"] == updated["round"]: self.history[index] = dict(updated); break
        return now
def assign_review(board: _ReviewBoard, content: Mapping[str, Any]) -> dict[str, Any]:
    """Assign the next round to the least-loaded eligible reviewer."""
    content_id, title, author, kind, risk = (content.get(k) for k in ("content_id", "title", "author", "kind", "risk"))
    if not isinstance(content_id, str) or not re.match(r"^[A-Z][A-Z0-9-]{2,31}$", content_id): raise StepRefused("assign_review", "content_id must match uppercase id rules")
    if not isinstance(title, str) or not title.strip() or len(title) > 120: raise StepRefused("assign_review", "title must be 1..120 characters")
    if not isinstance(author, str) or not author.strip() or len(author) > 64: raise StepRefused("assign_review", "author must be 1..64 characters")
    if kind not in ("article", "video", "post", "guide") or risk not in board.slas: raise StepRefused("assign_review", "kind or risk is not allowed")
    previous, round_number = board.current.get(content_id), 1
    if previous is not None:
        if previous["status"] in ("assigned", "approved", "rejected"): raise StepRefused("assign_review", f"content is {previous['status']}")
        if previous["round"] >= board.max_rounds: raise StepRefused("assign_review", "content reached the round limit")
        round_number = previous["round"] + 1
    eligible = [(board.load(r.reviewer_id), r.reviewer_id) for r in board.reviewers.values() if r.active and kind in r.skills and r.reviewer_id != author and board.load(r.reviewer_id) < r.capacity]
    if not eligible: raise StepRefused("assign_review", "no active reviewer with skill and capacity")
    _, reviewer_id = min(eligible); assigned_at = board.clock()
    if previous is not None:
        for request in board.requests:
            if request["content_id"] == content_id and not request["resolved"]: request.update(resolved=True, resolved_at=assigned_at)
    assignment = {"content_id": content_id, "reviewer_id": reviewer_id, "round": round_number, "assigned_at": assigned_at, "due_at": assigned_at + board.slas[risk], "status": "assigned"}
    board.current[content_id] = dict(assignment); board.history.append(dict(assignment)); return assignment
def record_decision(board: _ReviewBoard, content_id: str, reviewer_id: str, decision: str, note: str | None = None) -> dict[str, Any]:
    """Record approve or reject on an active assignment."""
    cleaned = note.strip() if isinstance(note, str) else None
    if decision not in ("approve", "reject") or (decision == "reject" and not cleaned): raise StepRefused("record_decision", "invalid decision or missing rejection note")
    assignment = board.current.get(content_id)
    if assignment is None: raise StepRefused("record_decision", "content has no assignment")
    if assignment["reviewer_id"] != reviewer_id: raise StepRefused("record_decision", "only the assigned reviewer may decide")
    if assignment["status"] != "assigned": raise StepRefused("record_decision", f"assignment is {assignment['status']}")
    now = board.close(assignment, "approved" if decision == "approve" else "rejected")
    record = {"content_id": content_id, "reviewer_id": reviewer_id, "decision": decision, "note": cleaned, "round": assignment["round"], "decided_at": now, "due_at": assignment["due_at"], "sla_met": now <= assignment["due_at"]}
    board.decisions.append(record); return dict(record)
def request_changes(board: _ReviewBoard, content_id: str, reviewer_id: str, instructions: str, priority: str = "normal") -> dict[str, Any]:
    """Open a numbered change request and move the assignment to changes_requested."""
    if not isinstance(instructions, str) or not instructions.strip() or priority not in ("normal", "urgent"): raise StepRefused("request_changes", "invalid instructions or priority")
    assignment = board.current.get(content_id)
    if assignment is None: raise StepRefused("request_changes", "content has no assignment")
    if assignment["reviewer_id"] != reviewer_id: raise StepRefused("request_changes", "only the assigned reviewer may request changes")
    if assignment["status"] != "assigned": raise StepRefused("request_changes", f"assignment is {assignment['status']}")
    if assignment["round"] >= board.max_rounds: raise StepRefused("request_changes", "final round requires approve or reject")
    now = board.close(assignment, "changes_requested"); seconds = 43200 if priority == "urgent" else 86400
    request = {"request_id": f"CR-{len(board.requests) + 1:04d}", "content_id": content_id, "reviewer_id": reviewer_id, "round": assignment["round"], "instructions": instructions.strip(), "priority": priority, "requested_at": now, "due_at": now + seconds, "on_time": now <= assignment["due_at"], "resolved": False, "resolved_at": None}
    board.requests.append(request); return dict(request)
def review_summary(board: _ReviewBoard) -> dict[str, Any]:
    """Aggregate statuses, decisions, change requests, and SLA breaches."""
    as_of = board.clock(); statuses = {name: 0 for name in ("assigned", "changes_requested", "approved", "rejected")}
    for item in board.current.values(): statuses[item["status"]] = statuses.get(item["status"], 0) + 1
    decisions = {"approve": 0, "reject": 0}
    for item in board.decisions: decisions[item["decision"]] = decisions.get(item["decision"], 0) + 1
    breaches = sorted({i["content_id"] for i in board.history if i.get("completed_at") is not None and i["completed_at"] > i["due_at"]})
    overdue = sorted(cid for cid, i in board.current.items() if i["status"] == "assigned" and as_of > i["due_at"])
    return {"as_of": as_of, "total_contents": len(board.current), "by_status": statuses, "decisions": decisions, "change_requests_total": len(board.requests), "open_change_requests": sum(1 for i in board.requests if not i["resolved"]), "sla_breaches": breaches, "overdue_open": overdue, "rounds_by_content": {cid: i["round"] for cid, i in sorted(board.current.items())}}
def _d(code: str, subject: str, message: str) -> dict[str, str]:
    return {"code": code, "subject": subject, "message": message}
def _digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()
def _change_key(change: Mapping[str, Any]) -> tuple[int, str, str]:
    return KIND_ORDER[change["kind"]], change["summary"], change.get("reference") or ""
def _classify_bump(changes: Sequence[Mapping[str, Any]]) -> str:
    kinds = {c["kind"] for c in changes}
    return "major" if "breaking" in kinds else "minor" if "feat" in kinds else "patch" if kinds & {"fix", "security"} else "none"
def _changelog(version: str, changes: Sequence[Mapping[str, Any]]) -> str:
    titles = {"breaking": "Breaking Changes", "security": "Security", "feat": "Features", "fix": "Fixes", "docs": "Documentation", "chore": "Chores"}; lines = [f"## v{version}"]
    for kind in CHANGE_KINDS:
        group = [c for c in changes if c["kind"] == kind]
        if group:
            lines.extend(["", f"### {titles[kind]}"])
            lines.extend(f"- {c['summary']}" + (f" ({c['reference']})" if c.get("reference") else "") for c in group)
    return "\n".join(lines)
def _artifacts(plan: Mapping[str, Any]) -> list[dict[str, Any]]:
    return [{"name": a["name"], "kind": a["kind"], "size": len(a["content"].encode("utf-8")), "sha256": hashlib.sha256(a["content"].encode("utf-8")).hexdigest()} for a in plan.get("artifacts", [])]
def _release_digest(plan: Mapping[str, Any]) -> str:
    return _digest({k: plan[k] for k in ("version", "previous_version", "channel", "tag", "bump", "changes", "changelog", "artifacts", "approvals_required", "rollback", "created_at")})
def _build_digest(version: str, tag: str, artifacts: Sequence[Mapping[str, Any]]) -> str:
    return _digest({"version": version, "tag": tag, "artifacts": [[a["name"], a["kind"], a["size"], a["sha256"]] for a in artifacts]})
def plan_release(request: Mapping[str, Any], clock: Callable[[], int]) -> dict[str, Any]:
    """Validate request shape and bump policy, then fingerprint a release plan."""
    created_at, problems = clock(), []
    version, previous, channel = request.get("version"), request.get("previous_version"), request.get("channel")
    changes, artifacts = request.get("changes"), request.get("artifacts")
    if not isinstance(version, str) or not SEMVER_RE.match(version): problems.append(_d("invalid_version", "version", "strict MAJOR.MINOR.PATCH required"))
    if previous is not None and (not isinstance(previous, str) or not SEMVER_RE.match(previous)): problems.append(_d("invalid_previous_version", "previous_version", "strict semver or null required"))
    if channel not in CHANNELS: problems.append(_d("invalid_channel", "channel", "stable, beta, or canary required"))
    if not isinstance(changes, (list, tuple)) or not changes or any(not isinstance(c, Mapping) or c.get("kind") not in CHANGE_KINDS or not isinstance(c.get("summary"), str) or not c["summary"].strip() for c in changes): problems.append(_d("invalid_changes", "changes", "non-empty valid changes required"))
    if not isinstance(artifacts, (list, tuple)) or not artifacts or any(not isinstance(a, Mapping) or not isinstance(a.get("name"), str) or not NAME_RE.match(a["name"]) or a.get("kind") not in ARTIFACT_KINDS or not isinstance(a.get("content"), str) or not a["content"] for a in artifacts): problems.append(_d("invalid_artifacts", "artifacts", "non-empty valid artifacts required"))
    ordered_changes = [] if problems else sorted([{"kind": c["kind"], "summary": c["summary"].strip(), "reference": c.get("reference")} for c in changes], key=_change_key)
    ordered_artifacts = [] if problems else sorted([{"name": a["name"], "kind": a["kind"], "content": a["content"]} for a in artifacts], key=lambda a: a["name"])
    bump = _classify_bump(ordered_changes)
    if not problems and isinstance(previous, str):
        new, old = tuple(int(p) for p in version.split(".")), tuple(int(p) for p in previous.split(".")); actual = "major" if new[0] > old[0] else "minor" if new[1] > old[1] else "patch"
        if new <= old: problems.append(_d("version_not_incremented", "version", "version must exceed previous_version"))
        elif BUMP_RANK[actual] < BUMP_RANK[bump]: problems.append(_d("version_bump_mismatch", "version", f"{bump} increment required"))
    if problems:
        return {"ok": False, "version": version if isinstance(version, str) else "", "previous_version": previous, "channel": channel if isinstance(channel, str) else "", "tag": "", "bump": "none", "changes": [], "changelog": "", "artifacts": [], "approvals_required": 0, "created_at": created_at, "digest": "", "rollback": {"strategy": "unavailable", "tag": "", "previous_version": previous, "steps": []}, "diagnostics": problems}
    tag = f"v{version}"
    rollback = {"strategy": "redeploy_previous", "tag": tag, "previous_version": previous, "steps": [f"freeze {channel} channel for {tag}", f"restore previous version {previous} on {channel}", f"verify health of v{previous}", f"record incident and notify approvers for {tag}"]} if isinstance(previous, str) else {"strategy": "withdraw", "tag": tag, "previous_version": None, "steps": [f"withdraw {tag} from {channel}", f"disable distribution links for {tag}", f"notify approvers and record incident for {tag}"]}
    plan = {"ok": True, "version": version, "previous_version": previous, "channel": channel, "tag": tag, "bump": bump, "changes": ordered_changes, "changelog": _changelog(str(version), ordered_changes), "artifacts": ordered_artifacts, "approvals_required": {"stable": 2, "beta": 1, "canary": 1}[channel], "rollback": rollback, "created_at": created_at, "diagnostics": []}
    plan["digest"] = _release_digest(plan); return plan
def build_artifacts(plan: Mapping[str, Any], clock: Callable[[], int]) -> dict[str, Any]:
    """Compute deterministic UTF-8 sizes and SHA-256 checksums in memory."""
    built_at = clock()
    if not plan.get("ok"): return {"ok": False, "version": plan.get("version", ""), "tag": plan.get("tag", ""), "artifacts": [], "built_at": built_at, "digest": "", "diagnostics": list(plan.get("diagnostics", []))}
    built = _artifacts(plan)
    return {"ok": True, "version": plan["version"], "tag": plan["tag"], "artifacts": built, "built_at": built_at, "digest": _build_digest(plan["version"], plan["tag"], built), "diagnostics": []}
def verify_release(plan: Mapping[str, Any], build: Mapping[str, Any], approvals: Any, clock: Callable[[], int]) -> dict[str, Any]:
    """Evaluate plan, changelog, artifact, approval, and rollback gates in order."""
    verified_at, gates, diagnostics = clock(), [], []
    def gate(name: str, issues: list[dict[str, str]], detail: str) -> None:
        diagnostics.extend(issues); gates.append({"name": name, "passed": not issues, "detail": detail if not issues else f"{len(issues)} issue(s)"})
    ordered = sorted(plan.get("changes", []), key=_change_key) if plan.get("ok") else []
    integrity = [] if plan.get("ok") and plan.get("digest") == _release_digest(plan) and plan.get("tag") == f"v{plan.get('version')}" else [_d("invalid_plan", "plan", "plan digest, tag, or readiness is invalid")]
    gate("plan_integrity", integrity, "plan digest and tag verified")
    version_issues = []
    if not ordered: version_issues.append(_d("invalid_plan_changes", "changes", "changes must not be empty"))
    else:
        if plan.get("bump") != _classify_bump(ordered): version_issues.append(_d("bump_mismatch", "bump", "bump does not match changes"))
        if plan.get("changelog") != _changelog(str(plan.get("version")), ordered): version_issues.append(_d("changelog_mismatch", "changelog", "changelog does not match changes"))
    gate("version_and_changelog", version_issues, f"version {plan.get('version')} bump {plan.get('bump')} verified")
    expected, artifact_issues = _artifacts(plan), []
    if not plan.get("ok") or not expected: artifact_issues.append(_d("invalid_plan_artifacts", "artifacts", "plan artifacts are missing"))
    if not build.get("ok") or build.get("version") != plan.get("version") or build.get("tag") != plan.get("tag"): artifact_issues.append(_d("build_not_ready", "build", "build is not ready or does not bind plan"))
    if build.get("artifacts") != expected: artifact_issues.append(_d("artifact_mismatch", "build", "built artifacts do not match plan specs"))
    if build.get("digest") != _build_digest(build.get("version", ""), build.get("tag", ""), build.get("artifacts", [])): artifact_issues.append(_d("build_digest_mismatch", "build", "build digest does not match artifacts"))
    gate("artifact_checksums", artifact_issues, f"{len(expected)} artifact checksums verified")
    approval_issues, approvers = [], set()
    if not isinstance(approvals, (list, tuple)): approval_issues.append(_d("invalid_approvals", "approvals", "approvals must be a list"))
    else:
        for index, item in enumerate(approvals):
            subject = f"approvals[{index}]"
            if not isinstance(item, Mapping): approval_issues.append(_d("invalid_approval", subject, "approval must be a mapping")); continue
            approver, version, approved_at = item.get("approver"), item.get("version"), item.get("approved_at")
            if not isinstance(approver, str) or not APPROVER_RE.match(approver) or version != plan.get("version") or isinstance(approved_at, bool) or not isinstance(approved_at, int) or not plan.get("created_at", 0) <= approved_at <= verified_at: approval_issues.append(_d("invalid_approval", subject, "approval must bind version and fall between plan and verification"))
            else: approvers.add(approver)
    required = int(plan.get("approvals_required", 0))
    if len(approvers) < required: approval_issues.append(_d("insufficient_approvals", "approvals", f"{len(approvers)} valid approvals, {required} required"))
    gate("approvals", approval_issues, f"{len(approvers)} distinct valid approvals (required {required})")
    rollback = plan.get("rollback")
    rollback_ok = isinstance(rollback, Mapping) and bool(rollback.get("steps")) and rollback.get("strategy") in ("redeploy_previous", "withdraw") and (rollback.get("strategy") != "redeploy_previous" or bool(rollback.get("previous_version")))
    gate("rollback_readiness", [] if rollback_ok else [_d("rollback_incomplete", "rollback", "rollback plan is incomplete")], "rollback plan verified")
    return {"ok": all(g["passed"] for g in gates) and not diagnostics, "version": plan.get("version", ""), "tag": plan.get("tag", ""), "gates": gates, "verified_at": verified_at, "plan_digest": plan.get("digest", ""), "build_digest": build.get("digest", ""), "approvals_count": len(approvers), "diagnostics": diagnostics}
def publish_release(plan: Mapping[str, Any], build: Mapping[str, Any], verification: Mapping[str, Any], clock: Callable[[], int]) -> dict[str, Any]:
    """Return a ready or blocked publish plan; never performs external actions."""
    created_at, diagnostics = clock(), []
    if not plan.get("ok"): diagnostics.extend(plan.get("diagnostics") or [_d("plan_not_ready", "plan", "plan is not ready")])
    if not build.get("ok"): diagnostics.extend(build.get("diagnostics") or [_d("build_not_ready", "build", "build is not ready")])
    if not verification.get("ok"): diagnostics.extend(verification.get("diagnostics") or [_d("verification_not_ready", "verification", "verification failed")])
    if not (verification.get("plan_digest") == plan.get("digest") and verification.get("build_digest") == build.get("digest") and verification.get("version") == plan.get("version") and verification.get("tag") == plan.get("tag") and build.get("version") == plan.get("version") and build.get("tag") == plan.get("tag")): diagnostics.append(_d("verification_binding_mismatch", "verification", "plan, build, and verification do not bind"))
    if build.get("artifacts") != _artifacts(plan) or build.get("digest") != _build_digest(build.get("version", ""), build.get("tag", ""), build.get("artifacts", [])): diagnostics.append(_d("artifact_mismatch", "build", "built artifacts do not match plan specs"))
    rollback = plan.get("rollback")
    if not isinstance(rollback, Mapping) or not rollback.get("steps"): diagnostics.append(_d("rollback_incomplete", "rollback", "rollback plan is incomplete"))
    unique = list({(d["code"], d["subject"], d["message"]): d for d in diagnostics}.values())
    base = {"version": plan.get("version", ""), "tag": plan.get("tag", ""), "channel": plan.get("channel", ""), "created_at": created_at, "rollback": dict(rollback) if isinstance(rollback, Mapping) else {}}
    if unique:
        checksums = [[a["name"], a["sha256"]] for a in build.get("artifacts", [])] if build.get("ok") else []
        return {"ok": False, "status": "blocked", **base, "steps": [], "artifact_checksums": checksums, "digest": "", "diagnostics": unique}
    checksums = [[a["name"], a["sha256"]] for a in build["artifacts"]]; steps = [f"freeze changelog for {plan['tag']} on {plan['channel']}"]
    steps.extend(f"stage {a['name']} ({a['kind']}, {a['size']} bytes, sha256 {a['sha256']})" for a in build["artifacts"])
    steps.extend([f"attach changelog and release notes to {plan['tag']}", f"mark {plan['tag']} live on {plan['channel']}", f"record rollback plan {rollback['strategy']} for {plan['tag']}"])
    digest = _digest({"tag": plan["tag"], "channel": plan["channel"], "checksums": checksums, "steps": steps, "rollback": dict(rollback)})
    return {"ok": True, "status": "ready", **base, "steps": steps, "artifact_checksums": checksums, "digest": digest, "diagnostics": []}
def _order_stage(clock: Callable[[], int], failures: int) -> dict[str, Any]:
    order = {"order_id": "ORD-1001", "customer": "Ada Lovelace", "priority": "express", "lines": [{"sku": "SKU-A", "quantity": 2}, {"sku": "SKU-B", "quantity": 1}]}
    providers = _OrderProviders({"SKU-A": 5, "SKU-B": 3}, failures); run = execute_order(order, providers, clock)
    report = order_report(run, compensate_order(run, providers, clock) if run["status"] == "failed" else {"ok": True, "actions": []}, providers)
    return {"ok": report["ok"], "report": report}
def _sync_stage(clock: Callable[[], int], strategy: str) -> dict[str, Any]:
    base = {"a": {"name": "A", "updated_at": 1}, "b": {"name": "B", "updated_at": 1}, "c": {"name": "C", "updated_at": 1}, "x": {"name": "base", "updated_at": 1}}
    source = {"a": {"name": "A2", "updated_at": 2}, "b": {"name": "B", "updated_at": 1}, "d": {"name": "D", "updated_at": 2}, "x": {"name": "src", "updated_at": 5}}
    target = {"a": {"name": "A", "updated_at": 1}, "b": {"name": "B local", "updated_at": 2}, "c": {"name": "C", "updated_at": 1}, "x": {"name": "tgt", "updated_at": 8}}
    plan = plan_sync(base, source, target, strategy); run = apply_sync(plan, target, clock); report = sync_report(plan, run)
    return {"ok": bool(report["ok"]), "plan": plan, "run": run, "report": report, "diagnostics": report["diagnostics"]}
def _review_stage(clock: Callable[[], int], request_revision: bool) -> dict[str, Any]:
    board = _ReviewBoard(clock)
    for reviewer in (_Reviewer("r1", ("article", "guide"), 2, True), _Reviewer("r2", ("article", "video"), 1, True), _Reviewer("r3", ("video",), 2, True), _Reviewer("r4", ("article",), 2, False)): board.reviewers[reviewer.reviewer_id] = reviewer
    content = {"content_id": "ART-001", "title": "Delivery notes", "author": "alice", "kind": "article", "risk": "medium"}
    first = assign_review(board, content); assignments, change_requests, assignment = [first], [], first
    if request_revision:
        request_changes(board, "ART-001", first["reviewer_id"], "Tighten the intro and cite sources", "urgent"); change_requests.append(board.requests[-1])
        assignment = assign_review(board, dict(content, title="Delivery notes v2")); assignments.append(assignment)
    decision = record_decision(board, "ART-001", assignment["reviewer_id"], "approve", "Ready to publish")
    return {"ok": True, "assignments": assignments, "change_requests": change_requests, "decision": decision, "summary": review_summary(board)}
def _release_stage(clock: Callable[[], int], approvers: Sequence[str]) -> dict[str, Any]:
    request = {"version": "2.1.0", "previous_version": "1.4.2", "channel": "stable",
               "changes": [{"kind": "feat", "summary": "Add export endpoint", "reference": "PR-12"}, {"kind": "breaking", "summary": "Remove legacy hook", "reference": "PR-14"}, {"kind": "fix", "summary": "Fix retry timer", "reference": "PR-13"}],
               "artifacts": [{"name": "app.whl", "kind": "wheel", "content": "wheel-bytes"}, {"name": "app.tar.gz", "kind": "tarball", "content": "app-bytes"}]}
    plan = plan_release(request, clock); build = build_artifacts(plan, clock); approvals = [{"approver": name, "version": "2.1.0", "approved_at": clock()} for name in approvers]
    verification = verify_release(plan, build, approvals, clock); publish = publish_release(plan, build, verification, clock)
    return {"ok": bool(publish["ok"]), "plan": plan, "build": build, "verification": verification, "publish_plan": publish, "diagnostics": list(publish["diagnostics"])}
def _payload_options(payload: Mapping[str, Any] | None) -> tuple[dict[str, Any], list[str]]:
    options: dict[str, Any] = {"clock_start": DEFAULT_CLOCK_START, "ledger_load_failures": 1, "dispatch_failures": 1, "resolve_strategy": "prefer_source", "request_changes": True, "approvals": list(DEFAULT_APPROVERS)}
    if payload is None: return options, []
    if not isinstance(payload, Mapping): return options, ["INVALID_PAYLOAD: payload must be an object"]
    errors = [f"INVALID_PAYLOAD: unknown keys {', '.join(str(k) for k in sorted(set(payload) - set(options)))}"] if set(payload) - set(options) else []
    for key in ("clock_start", "ledger_load_failures", "dispatch_failures"):
        if key in payload and (isinstance(payload[key], bool) or not isinstance(payload[key], int) or payload[key] < 0): errors.append(f"INVALID_PAYLOAD: {key} must be a non-negative integer")
        elif key in payload: options[key] = payload[key]
    if "resolve_strategy" in payload:
        if payload["resolve_strategy"] not in CONFLICT_STRATEGIES: errors.append(f"INVALID_PAYLOAD: resolve_strategy must be one of {', '.join(CONFLICT_STRATEGIES)}")
        else: options["resolve_strategy"] = payload["resolve_strategy"]
    if "request_changes" in payload:
        if not isinstance(payload["request_changes"], bool): errors.append("INVALID_PAYLOAD: request_changes must be a boolean")
        else: options["request_changes"] = payload["request_changes"]
    if "approvals" in payload:
        value = payload["approvals"]
        if not isinstance(value, (list, tuple)) or any(not isinstance(i, str) or not APPROVER_RE.match(i) for i in value): errors.append("INVALID_PAYLOAD: approvals must be a list of valid approver ids")
        else: options["approvals"] = list(value)
    return options, errors
def simulate_workflow(options: Mapping[str, Any]) -> dict[str, Any]:
    """Run the deterministic five-stage workflow lifecycle with embedded handlers."""
    clock, stages, trace, diagnostics = _Clock(int(options["clock_start"])), {}, [], []
    def note(stage: str, step: str, ok: bool, detail: str, attempts: int = 1) -> None:
        trace.append({"stage": stage, "step": step, "status": "ok" if ok else "failed", "attempts": attempts, "at": clock(), "detail": detail})
    def fail(stage: str, code: str, message: str) -> dict[str, Any]:
        diagnostics.append({"severity": "error", "code": code, "message": message, "source": stage}); return finish()
    def finish() -> dict[str, Any]:
        completed = [m for m in MODULES if m in stages and stages[m].get("ok")]; failed = next((m for m in MODULES if m in stages and not stages[m].get("ok")), None)
        return {"status": "ok" if failed is None else "failed", "stages": stages, "completed_stages": completed, "failed_stage": failed, "trace": trace, "diagnostics": diagnostics}
    stages["example-workflow"] = ledger = run_pipeline(["E-1,eur,1250", "E-2,USD, 900", "E-1,eur,1250"], "2026-03-01", int(options["ledger_load_failures"]), LEDGER_RETRIES, clock)
    for item in ledger["run"]: note("example-workflow", item["step"], item["ok"], item["error"] or f"completed at {item['at']}", item["attempts"])
    if not ledger["ok"]: return fail("example-workflow", "LEDGER_PIPELINE_FAILED", f"ledger pipeline failed at {ledger['failed_at']}")
    order_stage = _order_stage(clock, int(options["dispatch_failures"])); stages["example-order-workflow"] = order_stage; report = order_stage["report"]
    note("example-order-workflow", "validate_steps", True, f"{len(report['steps'])} ordered steps planned")
    for item in report["steps"]: note("example-order-workflow", item["step"], item["status"] == "succeeded", item["error"] or item["detail"] or "", item["attempts"])
    for action in report["compensation"]["actions"]: note("example-order-workflow", "compensate_order", action["ok"], f"{action['step']}: {action['detail']}")
    note("example-order-workflow", "order_report", report["ok"], f"status={report['status']} attempts={report['total_attempts']}")
    if not order_stage["ok"]: return fail("example-order-workflow", "ORDER_WORKFLOW_FAILED", f"order failed at {report['failed_at']}; {len(report['compensation']['actions'])} compensation action(s)")
    sync_stage = _sync_stage(clock, str(options["resolve_strategy"])); stages["example-data-sync-workflow"] = sync_stage; plan, sync_data = sync_stage["plan"], sync_stage["report"]
    note("example-data-sync-workflow", "resolve_conflicts", all(d["resolved"] for d in plan["decisions"]), f"{len(plan['decisions'])} conflict decision(s)", len(plan["decisions"]))
    note("example-data-sync-workflow", "plan_sync", plan["ok"], f"{len(plan['entries'])} planned entries; fingerprint {plan['fingerprint'][:12]}")
    note("example-data-sync-workflow", "apply_sync", sync_stage["ok"], f"status={sync_data['status']}", len(sync_stage["run"]["applied"]))
    note("example-data-sync-workflow", "sync_report", sync_stage["ok"], f"applied={sync_data['applied_count']} counts={sync_data['counts_by_action']}")
    if not sync_stage["ok"]:
        for item in sync_stage["diagnostics"] or [{"code": "sync_blocked", "subject": "plan", "message": "sync plan is blocked"}]: diagnostics.append({"severity": "error", "code": str(item["code"]).upper(), "message": str(item["message"]), "source": "example-data-sync-workflow"})
        return finish()
    try: review_stage = _review_stage(clock, bool(options["request_changes"]))
    except StepRefused as exc: review_stage = {"ok": False, "error": str(exc)}
    stages["example-content-review-workflow"] = review_stage
    if not review_stage["ok"]:
        note("example-content-review-workflow", "assign_review", False, review_stage.get("error", "review refused"))
        return fail("example-content-review-workflow", "CONTENT_REVIEW_FAILED", review_stage.get("error", "review refused"))
    note("example-content-review-workflow", "register_reviewer", True, "4 reviewers registered")
    for assignment in review_stage["assignments"]: note("example-content-review-workflow", "assign_review", True, f"round {assignment['round']} -> {assignment['reviewer_id']}")
    for request in review_stage["change_requests"]: note("example-content-review-workflow", "request_changes", True, f"{request['request_id']} resolved={request['resolved']} priority={request['priority']}")
    decision, summary = review_stage["decision"], review_stage["summary"]
    note("example-content-review-workflow", "record_decision", decision["sla_met"], f"{decision['decision']} round {decision['round']} sla_met={decision['sla_met']}")
    note("example-content-review-workflow", "review_summary", True, f"approved={summary['by_status']['approved']} open_changes={summary['open_change_requests']}")
    release_stage = _release_stage(clock, list(options["approvals"])); stages["example-release-workflow"] = release_stage
    r_plan, r_build, r_verify, publish = release_stage["plan"], release_stage["build"], release_stage["verification"], release_stage["publish_plan"]
    note("example-release-workflow", "plan_release", r_plan["ok"], f"{r_plan['tag']} bump={r_plan['bump']}")
    note("example-release-workflow", "build_artifacts", r_build["ok"], f"{len(r_build['artifacts'])} artifact(s) checksummed")
    note("example-release-workflow", "verify_release", r_verify["ok"], f"{sum(1 for g in r_verify['gates'] if g['passed'])}/{len(r_verify['gates'])} gates passed", len(r_verify["gates"]))
    note("example-release-workflow", "publish_release", publish["ok"], f"status={publish['status']} steps={len(publish['steps'])}")
    if not release_stage["ok"]:
        for item in release_stage["diagnostics"] or [{"code": "publish_blocked", "subject": "publish", "message": "publish plan is blocked"}]: diagnostics.append({"severity": "error", "code": str(item["code"]).upper(), "message": str(item["message"]), "source": "example-release-workflow"})
    return finish()
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [i.format() for i in report.diagnostics if i.severity == "error"]; warnings = [i.format() for i in report.diagnostics if i.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities), "edges": [list(e) for e in report.edges], "dependencies": {k: list(v) for k, v in report.dependencies.items()}, "registry": describe_workflows(), "diagnostics": [d.to_dict() for d in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    options, payload_errors = _payload_options(payload)
    if payload_errors: result.update(status="error", reason="invalid payload", errors=errors + payload_errors); return result
    outcome = simulate_workflow(options); result["result"], result["trace"] = outcome, outcome["trace"]
    result["diagnostics"] = [d.to_dict() for d in report.diagnostics] + outcome["diagnostics"]; result["status"] = "ok" if outcome["status"] == "ok" else "failed"
    if outcome["status"] != "ok":
        result["reason"] = f"workflow failed at {outcome['failed_stage']}"; result["errors"] = errors + [f"[{i['severity']}] {i['code']} ({i['source']}): {i['message']}" for i in outcome["diagnostics"]]
    return result
```
## Tests
### Input
```yaml
mode: demo
clock_start: 1700000000
```
### Expected
```yaml
status: ok
failed_stage: null
module_count: 5
```
```python
def test_registry_graph_and_modes():
    report = validate_composition()
    assert report.ok and report.modules == MODULES and report.order == MODULES and report.edges == EDGES and len(EDGES) == 4
    assert set(WORKFLOW_CAPABILITIES) <= set(CAPABILITIES) and "orchestrate" in CAPABILITIES
    assert all(w["retry_policy"] and w["compensation"] and w["steps"] for w in describe_workflows()) and len(inventory()["capabilities"]) == len(WORKFLOW_CAPABILITIES)
    validated, listed = run_system("validate"), run_system("inventory")
    assert validated["status"] == "ok" and validated["inventory"]["count"] == 5 and listed["mode"] == "inventory" and [w["id"] for w in listed["inventory"]["workflows"]] == list(MODULES)
    assert "DUPLICATE_WORKFLOW_ID" in {d.code for d in validate_registry(WORKFLOWS + (WORKFLOWS[0],))}
    extra = WorkflowSpec("extra", "Extra", "x", ("extract",), ("i",), ("o",), steps=("s",), retry_policy="r", compensation="c")
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(WORKFLOWS + (extra,))}
    assert {"EMPTY_WORKFLOW_NAME", "EMPTY_CONTRACT", "EMPTY_INPUTS", "EMPTY_OUTPUTS"} <= {d.code for d in validate_registry((WorkflowSpec("empty", "", "", ("c",), (), ()),))}
    bad = WorkflowSpec("a", "A", "x", ("a1", "a1"), ("i",), ("o",), requires=("a", "missing", ""), steps=("s",), retry_policy="r", compensation="c")
    assert {"DUPLICATE_LOCAL_CAPABILITY", "SELF_REQUIREMENT", "UNKNOWN_REQUIREMENT", "EMPTY_REQUIREMENT"} <= {d.code for d in validate_registry((bad,))}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b"), ("x", "b"), ("a", "y")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET"} <= edge_codes
    a = WorkflowSpec("a", "A", "x", ("a1",), ("i",), ("o",), requires=("b",), steps=("s",), retry_policy="r", compensation="c")
    b = WorkflowSpec("b", "B", "x", ("b1",), ("i",), ("o",), requires=("a",), steps=("s",), retry_policy="r", compensation="c")
    order, diagnostics = topological_order((a, b)); assert order == () and any(d.code == "WORKFLOW_CYCLE" for d in diagnostics)
    cyc = validate_composition((a, b), (("a", "missing"),)); assert {"WORKFLOW_CYCLE", "DANGLING_EDGE_TARGET", "UNORDERED_WORKFLOW"} <= {d.code for d in cyc.diagnostics}


def test_demo_lifecycle_and_failures():
    result = run_system("demo"); assert result == run_system("demo") and result["status"] == "ok" and result["errors"] == []
    outcome, stages = result["result"], result["result"]["stages"]
    assert outcome["completed_stages"] == list(MODULES) and outcome["failed_stage"] is None and list(dict.fromkeys(s["stage"] for s in result["trace"])) == list(MODULES)
    ledger = stages["example-workflow"]; assert ledger["written"] == 2 and ledger["run"][-1]["attempts"] == 2
    assert [r["entry_id"] for r in ledger["rows"]] == ["E-1", "E-2"] and [r["amount_cents"] for r in ledger["rows"]] == [1250, 900]
    order = stages["example-order-workflow"]["report"]; assert order["status"] == "completed" and order["steps"][2]["attempts"] == 2 and order["compensation"]["actions"] == []
    assert order["inventory"]["on_hand"] == {"SKU-A": 3, "SKU-B": 2} and order["carrier"]["shipments"] == ["ORD-1001"]
    sync = stages["example-data-sync-workflow"]["report"]; assert sync["status"] == "completed" and sync["applied_count"] == 4 and sync["records"] == ["a", "b", "d", "x"]
    assert sync["counts_by_action"] == {"created": 1, "updated": 2, "deleted": 1} and sync["checkpoint"]["complete"]
    review = stages["example-content-review-workflow"]; assert len(review["assignments"]) == 2 and review["assignments"][0]["reviewer_id"] == "r1"
    assert review["change_requests"][0]["resolved"] and review["decision"]["decision"] == "approve" and review["summary"]["open_change_requests"] == 0
    release = stages["example-release-workflow"]; assert release["plan"]["tag"] == "v2.1.0" and release["plan"]["bump"] == "major" and release["verification"]["ok"]
    assert [g["name"] for g in release["verification"]["gates"]] == ["plan_integrity", "version_and_changelog", "artifact_checksums", "approvals", "rollback_readiness"]
    assert release["publish_plan"]["status"] == "ready" and len(release["publish_plan"]["steps"]) == 6 and len(release["publish_plan"]["digest"]) == 64
    failed = run_system("demo", {"dispatch_failures": 3}); report = failed["result"]["stages"]["example-order-workflow"]["report"]
    assert failed["status"] == "failed" and failed["result"]["failed_stage"] == "example-order-workflow" and report["steps"][2]["attempts"] == 3
    assert [a["step"] for a in report["compensation"]["actions"]] == ["pack", "reserve"] and report["inventory"]["on_hand"] == {"SKU-A": 5, "SKU-B": 3} and any(s["step"] == "compensate_order" for s in failed["trace"])
    ledger_fail = run_system("demo", {"ledger_load_failures": 3}); assert ledger_fail["result"]["failed_stage"] == "example-workflow" and ledger_fail["result"]["stages"]["example-workflow"]["run"][-1]["attempts"] == 3
    blocked = run_system("demo", {"resolve_strategy": "fail"}); assert blocked["result"]["failed_stage"] == "example-data-sync-workflow" and "UNRESOLVED_CONFLICT" in blocked["errors"][0]
    latest = run_system("demo", {"resolve_strategy": "latest_timestamp"}); assert latest["status"] == "ok" and latest["result"]["stages"]["example-data-sync-workflow"]["report"]["records"] == ["a", "b", "d", "x"]
    missing = run_system("demo", {"approvals": ["alice"]}); assert missing["status"] == "failed" and missing["result"]["stages"]["example-release-workflow"]["publish_plan"]["status"] == "blocked" and "INSUFFICIENT_APPROVALS" in missing["errors"][0]
    no_rev = run_system("demo", {"request_changes": False, "clock_start": 1000}); review = no_rev["result"]["stages"]["example-content-review-workflow"]
    assert no_rev["status"] == "ok" and len(review["assignments"]) == 1 and review["change_requests"] == [] and no_rev["result"]["stages"]["example-workflow"]["run"][0]["at"] == 1000
    assert run_system("demo", {"request_changes": False, "clock_start": 1000}) == no_rev


def test_refusals_errors_and_modes():
    try: run_system("deploy")
    except ValueError: pass
    else: raise AssertionError("unknown mode must be rejected")
    for refusal, feed in ((extract, ["bad"]), (extract, []), (extract, [",eur,1"]), (transform, [{"entry_id": "E-1", "currency": "eur", "amount": "x"}])):
        try: refusal(feed)
        except StepRefused: pass
        else: raise AssertionError("invalid input must be refused")
    try: validate_order_steps({"order_id": "bad", "customer": "", "lines": []})
    except StepRefused: pass
    else: raise AssertionError("invalid order must be refused")
    sink = []; assert load(sink, "B-1", [{"entry_id": "E-1"}], failures=0)["written"] == 1 and sink == [{"entry_id": "E-1"}]
    assert load([], "B-1", [{"entry_id": "E-1"}], failures=2, retries=2)["attempts"] == 2
    for payload in ("bad", {"nope": 1}, {"clock_start": True}, {"ledger_load_failures": -1}, {"dispatch_failures": "1"}, {"resolve_strategy": "random"}, {"request_changes": 1}, {"approvals": ["Bad!"]}):
        assert run_system("demo", payload)["status"] == "error"
    assert run_system("demo", {"approvals": []})["status"] == "failed"
```
## Examples
```python
result = run_system("demo")
print(result["status"], result["result"]["completed_stages"], len(result["trace"]))
print(result["result"]["stages"]["example-release-workflow"]["publish_plan"]["status"])
print(run_system("inventory")["inventory"]["capabilities"]["plan_sync"])
```
## Failure Modes
| Condition | Diagnostic / Result | Remedy |
|-----------|---------------------|--------|
| Duplicate id or capability conflict | `DUPLICATE_WORKFLOW_ID`, `CAPABILITY_CONFLICT` | Keep ids and capability owners unique |
| Empty fields | `EMPTY_*` diagnostics | Declare all descriptor fields |
| Bad requirement or edge | `UNKNOWN_REQUIREMENT`, `DANGLING_EDGE_*`, `SELF_EDGE`, `DUPLICATE_EDGE` | Reference declared ids |
| Dependency cycle | `WORKFLOW_CYCLE`, `UNORDERED_WORKFLOW` | Remove the requirement closing the cycle |
| Ledger sink unavailable | `LEDGER_PIPELINE_FAILED` after load retries | Check `ledger_load_failures` |
| Order dispatch failure | `ORDER_WORKFLOW_FAILED` with compensation trace | Inspect `dispatch_failures` |
| Unresolved sync conflict | `UNRESOLVED_CONFLICT`, sync `blocked` | Use a resolving strategy other than `fail` |
| Missing release approvals | `INSUFFICIENT_APPROVALS`, publish `blocked` | Supply distinct approver ids |
| Invalid mode or payload | `SystemError` or `INVALID_PAYLOAD` | Use documented modes and keys |
## Related Modules
- [Ledger Extract Transform Load](./modules/workflow.mam)
- [Order Fulfillment Workflow](./modules/order-workflow.mam)
- [Data Sync Workflow](./modules/data-sync-workflow.mam)
- [Content Review Workflow](./modules/content-review-workflow.mam)
- [Release Pipeline Workflow](./modules/release-workflow.mam)
## References
- [workflow README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
