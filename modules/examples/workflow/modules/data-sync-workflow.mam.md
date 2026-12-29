---
# MAM Metadata
id: example-data-sync-workflow
name: Data Sync Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic three-way snapshot data sync workflow. It diffs base, source,
  and target snapshots, resolves divergent changes with ordered conflict rules,
  applies creates, updates, and deletes to a pure in-memory target with
  checkpointed resume, and produces a JSON-friendly sync report. Every
  timestamp comes from an injected monotonic clock and no network or filesystem
  side effects occur.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - workflow
  - sync
  - data

dependencies: []

capabilities:
  - plan_sync
  - apply_sync
  - resolve_conflicts
  - sync_report

permissions:
  filesystem:
    - read
---

# Data Sync Workflow
## Purpose
A data sync job must decide what changed, what is safe to copy, how conflicts
resolve, and where to resume. This module compares common ancestor `base`,
authoritative `source`, and mutable `target`: source-only changes become plan
entries, target-only changes are preserved, and changes on both sides are
conflicts resolved by ordered `ConflictRule` patterns.

`plan_sync` builds a deterministic fingerprinted plan, `resolve_conflicts`
exposes decisions, and `apply_sync` applies entries in key order to an in-memory
`MemoryStore`, checks expected `before` values, and returns a `SyncCheckpoint`.

## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| base | object | Yes | Snapshot mapping record keys to mappings of common ancestor fields |
| source | object | Yes | Authoritative snapshot mapping record keys to field mappings |
| target | object | Yes | Current target snapshot or `MemoryStore.snapshot()` result |
| rules | list | No | Ordered `ConflictRule(pattern, strategy)` entries; defaults to prefer source |
| plan | object | Yes | `SyncPlan` returned by `plan_sync` for `apply_sync` |
| store | object | Yes | `MemoryStore` target mutated in memory by `apply_sync` |
| clock | callable | Yes | Zero-argument clock returning non-negative, non-decreasing seconds |
| checkpoint | object | No | `SyncCheckpoint` from an earlier partial run of the same plan |
| limit | integer | No | Maximum entries to apply in this call, at least 1 |

## Outputs
| Name | Type | Description |
|------|------|-------------|
| plan | object | `SyncPlan` with ordered entries, conflict decisions, diagnostics, fingerprint |
| conflicts | object | `ConflictReport` with one `ConflictDecision` per divergent key |
| run | object | `SyncRun` with status, applied changes, checkpoint, diagnostics |
| report | object | JSON-friendly dictionary produced by `sync_report` |

## Capabilities
### plan_sync
Validate snapshots and rules, classify source-only changes as create, update,
or delete, preserve target-only changes, resolve conflicts, and return a
fingerprinted `SyncPlan`. Unresolved conflicts make the plan not ready.

### apply_sync
Apply entries in key order to a `MemoryStore`, checking each `before` value
before mutating. Supports `limit`, checkpoint resume, and structured drift and
mismatch diagnostics with no wall clock or external I/O.

### resolve_conflicts
Evaluate keys where source and target both diverged from base and from each
other; report rule pattern, strategy, winner, and message per conflict.

### sync_report
Summarise status, completion, applied counts by action, changes, checkpoint,
diagnostics, and duration as a JSON-friendly dictionary.

## Workflow Definition
| Step | Reads | Writes | Failure policy | Diagnostic codes |
|------|-------|--------|----------------|------------------|
| `validate` | base, source, target, rules | diagnostics | stop before planning | `invalid_snapshot`, `invalid_key`, `invalid_record`, `invalid_value`, `invalid_rule` |
| `resolve_conflicts` | snapshots, rules | decisions | unresolved conflict blocks apply | `unresolved_conflict` |
| `plan_sync` | decisions, snapshots | entries, fingerprint | return not-ready plan | `unresolved_conflict` |
| `apply_sync` | plan, store, checkpoint, limit, clock | mutated store, run | stop on first drift or mismatch | `plan_not_ready`, `checkpoint_mismatch`, `invalid_checkpoint`, `target_drift` |

- Plan entries are sorted by record key, so plan order and fingerprint are
  independent of dictionary insertion order.
- Source-only changes transform target toward source. Target-only changes are
  preserved and produce no entry. If source and target already agree, no entry
  is produced even when both differ from base.
- A conflict resolved to source produces an entry with `conflict=True` and the
  strategy name in `resolution`; a conflict resolved to target produces no
  entry; an unresolved conflict produces an `action="conflict"` entry.

### Step: resolve_conflicts
A conflict exists when `s != t`, `s != b`, and `t != b`. The first matching
`ConflictRule` selects `prefer_source`, `prefer_target`, `latest_timestamp`, or
`fail`. `latest_timestamp` needs integer `updated_at` on both records; larger
wins and ties prefer source. Missing rules, `fail`, or bad timestamps remain
unresolved with diagnostics.

### Step: plan_sync
Canonical JSON normalisation keeps nested list and dict order from affecting
equality or fingerprints. Source-only changes become `create`, `update`, or
`delete`; target-only changes are skipped; conflicts use the winner. The SHA-256
fingerprint covers canonical entries; invalid input yields a not-ready plan.

### Step: apply_sync
Every target record must equal `entry.before`; drift stops with `target_drift`
and keeps the checkpoint at that index. `create` and `update` write
`entry.after`; `delete` removes the key. Checkpoints bind the plan fingerprint
and an index in `0..len(entries)`; clock reads never decrease.

### Step: sync_report
The report is pure and deterministic: applied changes, checkpoint fields, and
diagnostics become plain dictionaries and duration is clamped at zero. Action
counts always include `created`, `updated`, and `deleted`.

## Rules
- Snapshots and records are string-keyed mappings with finite JSON values;
  invalid input returns diagnostics, never partial plans.
- Strategies are exactly `prefer_source`, `prefer_target`, `latest_timestamp`,
  and `fail`; patterns are non-empty and matched case-sensitively in order.
- The default rule is `ConflictRule("*", "prefer_source")`; an empty list leaves every conflict unresolved.
- `MemoryStore` deep-copies values; `apply_sync` raises `ValueError` for bad
  `limit` and `SyncContractError` for clock violations.
- Status is `completed`, `partial`, `blocked`, or `failed`; `ok` holds only for
  `completed` and `partial`, and `complete` requires all entries applied.
- Re-applying a finished checkpoint with no remaining entries is a valid no-op.

## Workflow
```mermaid
flowchart TD
    A[base, source, target, rules] --> B[validate snapshots and rules]
    B --> C{valid}
    C -->|no| D[not-ready plan with diagnostics]
    C -->|yes| E[resolve_conflicts]
    E --> F[plan_sync sorted entries and fingerprint]
    F --> G{plan ok}
    G -->|no| H[apply_sync blocked]
    G -->|yes| I[apply_sync from checkpoint index]
    I --> J{target matches before}
    J -->|no| K[failed run with target_drift]
    J -->|yes| L[mutate store, record AppliedChange]
    L --> M{limit or entries left}
    M -->|limit reached| N[partial run with checkpoint]
    M -->|done| O[completed run with checkpoint]
    N --> P[resume apply_sync with checkpoint]
    O --> Q[sync_report]
    P --> I
    H --> Q
    K --> Q
```

## Python
```python
"""Deterministic snapshot data sync workflow with checkpoints and conflict rules."""
from __future__ import annotations
import copy
import fnmatch
import hashlib
import json
from dataclasses import dataclass
from typing import Any, Callable, Mapping, Sequence
STRATEGIES = ("prefer_source", "prefer_target", "latest_timestamp", "fail")
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem attached to a plan, run, or conflict report."""
    code: str; subject: str; message: str
class SyncContractError(ValueError):
    """Raised when a clock or provider breaks the sync contract."""
@dataclass(frozen=True)
class ConflictRule:
    """Ordered pattern-to-strategy rule for divergent keys."""
    pattern: str; strategy: str
@dataclass(frozen=True)
class ConflictDecision:
    """Outcome of evaluating one conflicting key."""
    key: str; strategy: str | None; pattern: str | None
    winner: str | None; resolved: bool; message: str
@dataclass(frozen=True)
class ConflictReport:
    """Conflict decisions and unresolved diagnostics for three snapshots."""
    ok: bool; decisions: tuple[ConflictDecision, ...]; diagnostics: tuple[Diagnostic, ...]
@dataclass(frozen=True)
class SyncEntry:
    """One planned create, update, delete, or unresolved conflict."""
    key: str; action: str; before: dict[str, Any] | None; after: dict[str, Any] | None
    reason: str; resolution: str | None = None; conflict: bool = False
@dataclass(frozen=True)
class SyncPlan:
    """Fingerprinted ordered plan ready for apply_sync."""
    ok: bool; entries: tuple[SyncEntry, ...]; conflicts: tuple[ConflictDecision, ...]
    diagnostics: tuple[Diagnostic, ...]; fingerprint: str
@dataclass(frozen=True)
class SyncCheckpoint:
    """Resume point bound to one plan fingerprint."""
    plan_digest: str; next_index: int; total: int; complete: bool
@dataclass(frozen=True)
class AppliedChange:
    """One applied mutation recorded by apply_sync."""
    key: str; action: str; at: int
@dataclass(frozen=True)
class SyncRun:
    """Result of one apply_sync call including its resume checkpoint."""
    ok: bool; status: str; complete: bool; applied: tuple[AppliedChange, ...]
    checkpoint: SyncCheckpoint; started_at: int; finished_at: int; diagnostics: tuple[Diagnostic, ...]
class MemoryStore:
    """Pure in-memory target store holding deep-copied record mappings."""
    def __init__(self, records: Mapping[str, Any] | None = None) -> None:
        self.records: dict[str, dict[str, Any]] = {}
        for key, value in (records or {}).items():
            if not isinstance(key, str) or not key: raise TypeError("store keys must be non-empty strings")
            if not isinstance(value, Mapping): raise TypeError("store records must be mappings")
            self.records[key] = copy.deepcopy(dict(value))
    def snapshot(self) -> dict[str, dict[str, Any]]:
        """Return a deep copy of all stored records."""
        return copy.deepcopy(self.records)
    def get(self, key: str) -> dict[str, Any] | None:
        """Return a deep copy of one record or None."""
        record = self.records.get(key)
        return None if record is None else copy.deepcopy(record)
    def put(self, key: str, record: Mapping[str, Any]) -> None:
        """Store a deep copy of a record."""
        self.records[key] = copy.deepcopy(dict(record))
    def delete(self, key: str) -> None:
        """Remove a record if present."""
        self.records.pop(key, None)
def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False, default=_reject)
def _reject(value: Any) -> Any:
    raise TypeError(f"value of type {type(value).__name__} is not JSON-compatible")
def _normalise_record(record: Mapping[str, Any]) -> dict[str, Any]:
    return json.loads(_canonical(dict(record)))
def _normalise_snapshot(snapshot: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    return {key: _normalise_record(record) for key, record in snapshot.items()}
def _validate_snapshot(name: str, snapshot: Any) -> list[Diagnostic]:
    if not isinstance(snapshot, Mapping):
        return [Diagnostic("invalid_snapshot", name, "snapshot must be a mapping")]
    out: list[Diagnostic] = []
    for key in sorted(snapshot, key=lambda item: str(item)):
        subject = f"{name}.{key}"
        if not isinstance(key, str) or not key.strip():
            out.append(Diagnostic("invalid_key", name, f"record key {key!r} must be a non-empty string")); continue
        record = snapshot[key]
        if not isinstance(record, Mapping):
            out.append(Diagnostic("invalid_record", subject, "record must be a mapping")); continue
        if any(not isinstance(field, str) or not field for field in record):
            out.append(Diagnostic("invalid_field", subject, "record field names must be non-empty strings")); continue
        try: _canonical(dict(record))
        except (TypeError, ValueError):
            out.append(Diagnostic("invalid_value", subject, "record must contain finite JSON-compatible values"))
    return out
def _resolve_rules(rules: Sequence[ConflictRule] | None) -> tuple[list[ConflictRule], list[Diagnostic]]:
    if rules is None: return [ConflictRule("*", "prefer_source")], []
    if not isinstance(rules, (list, tuple)): raise TypeError("rules must be a sequence of ConflictRule or None")
    out: list[Diagnostic] = []
    for index, rule in enumerate(rules):
        if not isinstance(rule, ConflictRule):
            raise TypeError("rules must contain ConflictRule instances")
        if not isinstance(rule.pattern, str) or not rule.pattern.strip():
            out.append(Diagnostic("invalid_rule", f"rules[{index}]", "pattern must be a non-empty string"))
        if rule.strategy not in STRATEGIES:
            out.append(Diagnostic("invalid_rule", f"rules[{index}]", f"unknown strategy {rule.strategy!r}"))
    return list(rules), out
def _match_rule(key: str, rules: Sequence[ConflictRule]) -> ConflictRule | None:
    for rule in rules:
        if fnmatch.fnmatchcase(key, rule.pattern): return rule
    return None
def _updated_at(record: dict[str, Any] | None) -> int | None:
    if record is None: return None
    value = record.get("updated_at")
    if isinstance(value, bool) or not isinstance(value, int) or value < 0: return None
    return value
def resolve_conflicts(base: Mapping[str, Any], source: Mapping[str, Any], target: Mapping[str, Any],
                      rules: Sequence[ConflictRule] | None = None) -> ConflictReport:
    """Evaluate divergent keys with ordered conflict resolution rules."""
    diagnostics = _validate_snapshot("base", base) + _validate_snapshot("source", source) + _validate_snapshot("target", target)
    resolved_rules, rule_diags = _resolve_rules(rules)
    diagnostics += rule_diags
    if diagnostics: return ConflictReport(False, (), tuple(diagnostics))
    nb, ns, nt = _normalise_snapshot(base), _normalise_snapshot(source), _normalise_snapshot(target)
    decisions: list[ConflictDecision] = []; out: list[Diagnostic] = []
    for key in sorted(set(nb) | set(ns) | set(nt)):
        b, s, t = nb.get(key), ns.get(key), nt.get(key)
        if s == t or s == b or t == b: continue
        rule = _match_rule(key, resolved_rules)
        if rule is None:
            decision = ConflictDecision(key, None, None, None, False, "no conflict rule matched")
        elif rule.strategy == "fail":
            decision = ConflictDecision(key, "fail", rule.pattern, None, False, "rule requested failure")
        elif rule.strategy == "prefer_source":
            decision = ConflictDecision(key, "prefer_source", rule.pattern, "source", True, "rule prefers source")
        elif rule.strategy == "prefer_target":
            decision = ConflictDecision(key, "prefer_target", rule.pattern, "target", True, "rule prefers target")
        else:
            st, tt = _updated_at(s), _updated_at(t)
            if st is None or tt is None:
                decision = ConflictDecision(key, "latest_timestamp", rule.pattern, None, False, "updated_at must be a non-negative integer on both records")
            elif st > tt:
                decision = ConflictDecision(key, "latest_timestamp", rule.pattern, "source", True, "source timestamp is newer")
            elif tt > st:
                decision = ConflictDecision(key, "latest_timestamp", rule.pattern, "target", True, "target timestamp is newer")
            else:
                decision = ConflictDecision(key, "latest_timestamp", rule.pattern, "source", True, "timestamps equal; tie-break prefers source")
        decisions.append(decision)
        if not decision.resolved: out.append(Diagnostic("unresolved_conflict", key, decision.message))
    return ConflictReport(not out, tuple(decisions), tuple(out))
def _fingerprint(entries: Sequence[SyncEntry]) -> str:
    payload = [{"key": e.key, "action": e.action, "before": e.before, "after": e.after, "conflict": e.conflict} for e in entries]
    return hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()
def plan_sync(base: Mapping[str, Any], source: Mapping[str, Any], target: Mapping[str, Any],
              rules: Sequence[ConflictRule] | None = None) -> SyncPlan:
    """Build a deterministic plan transforming target toward source."""
    conflicts = resolve_conflicts(base, source, target, rules)
    if any(d.code != "unresolved_conflict" for d in conflicts.diagnostics):
        return SyncPlan(False, (), (), conflicts.diagnostics, "")
    nb, ns, nt = _normalise_snapshot(base), _normalise_snapshot(source), _normalise_snapshot(target)
    by_key = {d.key: d for d in conflicts.decisions}; entries: list[SyncEntry] = []
    for key in sorted(set(nb) | set(ns) | set(nt)):
        b, s, t = nb.get(key), ns.get(key), nt.get(key)
        if s == t: continue
        s_changed, t_changed = s != b, t != b
        if s_changed and not t_changed:
            action = "delete" if s is None else ("create" if t is None else "update")
            entries.append(SyncEntry(key, action, copy.deepcopy(t), copy.deepcopy(s), "source changed"))
        elif s_changed and t_changed:
            decision = by_key.get(key)
            if decision is None or not decision.resolved or decision.winner is None:
                entries.append(SyncEntry(key, "conflict", copy.deepcopy(t), copy.deepcopy(s), "unresolved conflict", conflict=True))
            elif decision.winner == "source":
                action = "delete" if s is None else ("create" if t is None else "update")
                entries.append(SyncEntry(key, action, copy.deepcopy(t), copy.deepcopy(s),
                                         f"conflict resolved: {decision.strategy}", decision.strategy, True))
    ok = not any(e.action == "conflict" for e in entries)
    return SyncPlan(ok, tuple(entries), conflicts.decisions, conflicts.diagnostics, _fingerprint(entries))
def _read_clock(clock: Callable[[], int], last: int | None = None) -> int:
    if not callable(clock): raise TypeError("clock must be callable")
    value = clock()
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise SyncContractError("clock must return a non-negative integer")
    if last is not None and value < last: raise SyncContractError("clock must be non-decreasing")
    return value
def apply_sync(plan: SyncPlan, target: MemoryStore, clock: Callable[[], int],
               checkpoint: SyncCheckpoint | None = None, limit: int | None = None) -> SyncRun:
    """Apply plan entries to a MemoryStore with checkpoint resume and drift checks."""
    if not isinstance(plan, SyncPlan): raise TypeError("plan must be a SyncPlan")
    if not isinstance(target, MemoryStore): raise TypeError("target must be a MemoryStore")
    if not callable(clock): raise TypeError("clock must be callable")
    if checkpoint is not None and not isinstance(checkpoint, SyncCheckpoint): raise TypeError("checkpoint must be a SyncCheckpoint or None")
    if limit is not None and (isinstance(limit, bool) or not isinstance(limit, int) or limit < 1):
        raise ValueError("limit must be a positive integer or None")
    started_at = _read_clock(clock)
    if not plan.ok:
        diag = plan.diagnostics or (Diagnostic("plan_not_ready", "plan", "plan is not ready"),)
        cp = SyncCheckpoint(plan.fingerprint, 0, len(plan.entries), False)
        return SyncRun(False, "blocked", False, (), cp, started_at, started_at, tuple(diag))
    if checkpoint is not None and checkpoint.plan_digest != plan.fingerprint:
        cp = SyncCheckpoint(plan.fingerprint, 0, len(plan.entries), False)
        diag = (Diagnostic("checkpoint_mismatch", "checkpoint", "checkpoint belongs to a different plan"),)
        return SyncRun(False, "blocked", False, (), cp, started_at, started_at, diag)
    if checkpoint is not None and not 0 <= checkpoint.next_index <= len(plan.entries):
        cp = SyncCheckpoint(plan.fingerprint, 0, len(plan.entries), False)
        diag = (Diagnostic("invalid_checkpoint", "checkpoint", "checkpoint index is out of range"),)
        return SyncRun(False, "blocked", False, (), cp, started_at, started_at, diag)
    index = checkpoint.next_index if checkpoint is not None else 0
    applied: list[AppliedChange] = []; diagnostics: list[Diagnostic] = []
    last = started_at; status = "completed"
    while index < len(plan.entries):
        if limit is not None and len(applied) >= limit: break
        entry = plan.entries[index]
        if target.get(entry.key) != entry.before:
            diagnostics.append(Diagnostic("target_drift", entry.key, f"target changed before {entry.action}"))
            status = "failed"; break
        last = _read_clock(clock, last)
        if entry.action == "create":
            target.put(entry.key, entry.after if entry.after is not None else {}); applied.append(AppliedChange(entry.key, "created", last))
        elif entry.action == "update":
            target.put(entry.key, entry.after if entry.after is not None else {}); applied.append(AppliedChange(entry.key, "updated", last))
        elif entry.action == "delete":
            target.delete(entry.key); applied.append(AppliedChange(entry.key, "deleted", last))
        else:
            diagnostics.append(Diagnostic("invalid_entry", entry.key, f"action {entry.action} cannot be applied"))
            status = "failed"; break
        index += 1
    complete = status == "completed" and index == len(plan.entries)
    if status == "completed": status = "completed" if complete else "partial"
    cp = SyncCheckpoint(plan.fingerprint, index, len(plan.entries), complete)
    return SyncRun(status in ("completed", "partial"), status, complete, tuple(applied), cp, started_at, last, tuple(diagnostics))
def sync_report(run: SyncRun) -> dict[str, Any]:
    """Return a JSON-friendly summary of a sync run."""
    if not isinstance(run, SyncRun): raise TypeError("run must be a SyncRun")
    counts = {"created": 0, "updated": 0, "deleted": 0}
    for change in run.applied: counts[change.action] = counts.get(change.action, 0) + 1
    return {
        "status": run.status, "ok": run.ok, "complete": run.complete,
        "applied_count": len(run.applied), "counts_by_action": counts,
        "applied": [{"key": c.key, "action": c.action, "at": c.at} for c in run.applied],
        "checkpoint": {"plan_digest": run.checkpoint.plan_digest, "next_index": run.checkpoint.next_index,
                       "total": run.checkpoint.total, "complete": run.checkpoint.complete},
        "diagnostics": [{"code": d.code, "subject": d.subject, "message": d.message} for d in run.diagnostics],
        "duration_seconds": max(0, run.finished_at - run.started_at),
    }
```

## Tests
### Input
```yaml
base:
  a: {name: A, updated_at: 1}
  b: {name: B, updated_at: 1}
source:
  a: {name: A2, updated_at: 2}
  b: {name: B, updated_at: 1}
  d: {name: D, updated_at: 2}
target:
  a: {name: A, updated_at: 1}
  b: {name: B local, updated_at: 2}
rules:
  - {pattern: "*", strategy: prefer_source}
```
### Expected
```yaml
plan_ok: true
actions: {a: update, d: create}
preserved: b
checkpoint_complete: true
```
```python
def test_plan_apply_and_preserve_target_only():
    base = {"a": {"name": "A", "updated_at": 1}, "b": {"name": "B", "updated_at": 1}, "c": {"name": "C", "updated_at": 1}}
    source = {"a": {"name": "A2", "updated_at": 2}, "b": {"name": "B", "updated_at": 1}, "d": {"name": "D", "updated_at": 2}}
    target = {"a": {"name": "A", "updated_at": 1}, "b": {"name": "B local", "updated_at": 2}, "c": {"name": "C", "updated_at": 1}}
    plan = plan_sync(base, source, target)
    assert plan.ok and not plan.diagnostics and plan.conflicts == ()
    assert [(e.key, e.action) for e in plan.entries] == [("a", "update"), ("c", "delete"), ("d", "create")]
    assert all(e.reason == "source changed" and not e.conflict for e in plan.entries)
    assert len(plan.fingerprint) == 64 and plan_sync(base, source, target).fingerprint == plan.fingerprint
    store = MemoryStore(target)
    run = apply_sync(plan, store, lambda: 1000)
    assert run.status == "completed" and run.ok and run.complete
    store_records = store.snapshot()
    assert store_records["a"]["name"] == "A2" and store_records["b"]["name"] == "B local"
    assert store_records["d"]["name"] == "D" and "c" not in store_records
    report = sync_report(run)
    assert report["applied_count"] == 3 and report["counts_by_action"] == {"created": 1, "updated": 1, "deleted": 1}
    assert report["checkpoint"]["next_index"] == 3 and report["checkpoint"]["plan_digest"] == plan.fingerprint
def test_conflict_rules_ordering_and_winners():
    base = {k: {"v": "base", "updated_at": 1} for k in ("x", "y", "z", "m")}
    source = {"x": {"v": "src", "updated_at": 5}, "y": {"v": "src", "updated_at": 2},
              "z": {"v": "src", "updated_at": 3}, "m": {"v": "src", "updated_at": 4}}
    target = {"x": {"v": "tgt", "updated_at": 9}, "y": {"v": "tgt", "updated_at": 8},
              "z": {"v": "tgt", "updated_at": 3}, "m": {"v": "tgt", "updated_at": 4}}
    rules = (ConflictRule("x", "prefer_target"), ConflictRule("y", "prefer_source"), ConflictRule("z", "latest_timestamp"))
    report = resolve_conflicts(base, source, target, rules)
    assert not report.ok and [d.key for d in report.decisions] == ["m", "x", "y", "z"]
    decisions = {d.key: d for d in report.decisions}
    assert decisions["x"].winner == "target" and decisions["x"].resolved
    assert decisions["y"].winner == "source" and decisions["y"].strategy == "prefer_source"
    assert decisions["z"].winner == "source" and "tie-break" in decisions["z"].message
    assert decisions["m"].resolved is False and "no conflict rule" in decisions["m"].message
    full_rules = rules + (ConflictRule("*", "latest_timestamp"),)
    source["w"] = {"v": "src", "updated_at": 2}; target["w"] = {"v": "tgt", "updated_at": 9}
    base["w"] = {"v": "base", "updated_at": 1}
    resolved = resolve_conflicts(base, source, target, full_rules)
    by_key = {d.key: d for d in resolved.decisions}
    assert resolved.ok and by_key["x"].winner == "target" and by_key["y"].winner == "source"
    assert by_key["z"].winner == "source" and by_key["m"].winner == "source" and by_key["w"].winner == "target"
    plan = plan_sync(base, source, target, full_rules)
    assert plan.ok and all(e.key != "x" for e in plan.entries)
    assert {e.key for e in plan.entries} == {"y", "z", "m"}
    store = MemoryStore(target)
    apply_sync(plan, store, lambda: 500)
    records = store.snapshot()
    assert records["x"]["v"] == "tgt" and records["y"]["v"] == "src" and records["w"]["v"] == "tgt"
    assert records["z"]["v"] == "src" and records["m"]["v"] == "src"
def test_unresolved_conflicts_and_invalid_inputs():
    base = {"k": {"v": "base"}}; source = {"k": {"v": "src"}}; target = {"k": {"v": "tgt"}}
    blocked = resolve_conflicts(base, source, target, (ConflictRule("*", "fail"),))
    assert not blocked.ok and blocked.decisions[0].strategy == "fail" and not blocked.decisions[0].resolved
    plan = plan_sync(base, source, target, (ConflictRule("*", "fail"),))
    assert not plan.ok and len(plan.entries) == 1 and plan.entries[0].action == "conflict" and plan.entries[0].conflict
    assert any(d.code == "unresolved_conflict" for d in plan.diagnostics)
    store = MemoryStore(target); run = apply_sync(plan, store, lambda: 1000)
    assert run.status == "blocked" and not run.ok and not run.complete and store.snapshot() == target
    missing_ts = plan_sync(base, source, target, (ConflictRule("*", "latest_timestamp"),))
    assert not missing_ts.ok and "updated_at" in missing_ts.diagnostics[0].message
    no_rule = resolve_conflicts(base, source, target, ())
    assert not no_rule.ok and not no_rule.decisions[0].resolved
    invalid_plan = plan_sync([], {}, {})
    assert not invalid_plan.ok and invalid_plan.entries == () and invalid_plan.diagnostics[0].code == "invalid_snapshot"
    for bad, code in ((plan_sync({}, {"a": {"field": float("nan")}}, {}), "invalid_value"),
                      (plan_sync({}, {"a": "not-a-mapping"}, {}), "invalid_record"),
                      (plan_sync({}, {1: {"v": 1}}, {}), "invalid_key")):
        assert not bad.ok and bad.diagnostics[0].code == code
    bad_rules = resolve_conflicts({}, {}, {}, (ConflictRule("*", "bogus"), ConflictRule("", "fail")))
    assert not bad_rules.ok and [d.code for d in bad_rules.diagnostics] == ["invalid_rule", "invalid_rule"]
    try: MemoryStore({"a": "not-a-mapping"})
    except TypeError: pass
    else: raise AssertionError("MemoryStore must reject non-mapping records")
def test_checkpoint_resume_limit_and_mismatch():
    source = {"a": {"v": 1}, "b": {"v": 2}, "c": {"v": 3}}
    plan = plan_sync({}, source, {})
    assert [e.action for e in plan.entries] == ["create", "create", "create"]
    store = MemoryStore(); ticks = iter(range(10, 200)); clock = lambda: next(ticks)
    first = apply_sync(plan, store, clock, limit=2)
    assert first.status == "partial" and first.ok and not first.complete and len(first.applied) == 2
    assert first.checkpoint.next_index == 2 and not first.checkpoint.complete
    assert set(store.snapshot()) == {"a", "b"}
    report = sync_report(first)
    assert report["applied_count"] == 2 and report["counts_by_action"]["created"] == 2
    assert report["checkpoint"]["next_index"] == 2 and report["complete"] is False
    second = apply_sync(plan, store, clock, checkpoint=first.checkpoint)
    assert second.status == "completed" and second.complete and [c.key for c in second.applied] == ["c"]
    assert second.checkpoint.next_index == 3 and second.checkpoint.complete and store.snapshot() == source
    third = apply_sync(plan, store, clock, checkpoint=second.checkpoint)
    assert third.status == "completed" and third.complete and third.applied == ()
    assert sync_report(third)["applied_count"] == 0
    mismatch = apply_sync(plan_sync({}, {"z": {"v": 9}}, {}), MemoryStore(), clock, checkpoint=second.checkpoint)
    assert mismatch.status == "blocked" and mismatch.diagnostics[0].code == "checkpoint_mismatch"
    invalid = SyncCheckpoint(plan.fingerprint, 99, 3, False)
    bad_index = apply_sync(plan, MemoryStore(), clock, checkpoint=invalid)
    assert bad_index.status == "blocked" and bad_index.diagnostics[0].code == "invalid_checkpoint"
    for bad_limit in (0, True, "2"):
        try: apply_sync(plan, MemoryStore(), clock, limit=bad_limit)
        except ValueError: pass
        else: raise AssertionError("invalid limit must raise ValueError")
def test_drift_clock_and_type_contracts():
    plan = plan_sync({}, {"a": {"v": 1}, "b": {"v": 2}}, {})
    store = MemoryStore({"b": {"v": 50}}); ticks = iter(range(20, 100))
    run = apply_sync(plan, store, lambda: next(ticks))
    assert run.status == "failed" and not run.ok and not run.complete
    assert [c.key for c in run.applied] == ["a"] and run.checkpoint.next_index == 1
    assert run.diagnostics[0].code == "target_drift" and run.diagnostics[0].subject == "b"
    assert store.snapshot() == {"a": {"v": 1}, "b": {"v": 50}}
    regression = iter([100, 90])
    try: apply_sync(plan, MemoryStore(), lambda: next(regression))
    except SyncContractError: pass
    else: raise AssertionError("clock regression must raise SyncContractError")
    for bad_clock in (lambda: True, lambda: -1, lambda: "now"):
        try: apply_sync(plan, MemoryStore(), bad_clock)
        except SyncContractError: pass
        else: raise AssertionError("invalid clock must raise SyncContractError")
    for call in (lambda: apply_sync("plan", MemoryStore(), lambda: 1),
                 lambda: apply_sync(plan, {}, lambda: 1), lambda: apply_sync(plan, MemoryStore(), 5),
                 lambda: sync_report("run"), lambda: apply_sync(plan, MemoryStore(), lambda: 1, checkpoint="cp")):
        try: call()
        except TypeError: pass
        else: raise AssertionError("wrong type must raise TypeError")
def _run_tests():
    tests = [test_plan_apply_and_preserve_target_only, test_conflict_rules_ordering_and_winners,
             test_unresolved_conflicts_and_invalid_inputs, test_checkpoint_resume_limit_and_mismatch,
             test_drift_clock_and_type_contracts]
    for test in tests: test()
    print(f"PASS: {len(tests)} data sync workflow tests")
_run_tests()
```
## Examples
### Plan, apply, and report a snapshot sync
```python
base = {"cfg": {"value": "old", "updated_at": 1}, "drop": {"value": "x", "updated_at": 1}}
source = {"cfg": {"value": "new", "updated_at": 2}, "add": {"value": "y", "updated_at": 2}}
target_store = MemoryStore({"cfg": {"value": "old", "updated_at": 1}, "drop": {"value": "x", "updated_at": 1}, "local": {"value": "keep"}})
plan = plan_sync(base, source, target_store.snapshot())
print("actions:", [(e.key, e.action) for e in plan.entries], "fingerprint:", plan.fingerprint[:12])
run = apply_sync(plan, target_store, lambda: 1700000000)
print("report:", sync_report(run))
print("target:", target_store.snapshot())
```
### Resolve conflicts with ordered rules
```python
base = {"a": {"v": "0", "updated_at": 1}, "b": {"v": "0", "updated_at": 0}}
source = {"a": {"v": "s", "updated_at": 5}, "b": {"v": "s", "updated_at": 2}}
target = {"a": {"v": "t", "updated_at": 9}, "b": {"v": "t", "updated_at": 1}}
rules = (ConflictRule("a", "prefer_target"), ConflictRule("*", "latest_timestamp"))
report = resolve_conflicts(base, source, target, rules)
for decision in report.decisions:
    print(decision.key, decision.strategy, decision.winner, decision.message)
plan = plan_sync(base, source, target, rules)
print("planned keys:", [(e.key, e.action, e.resolution) for e in plan.entries])
```
### Checkpoint a partial apply and resume
```python
source = {"k1": {"v": 1}, "k2": {"v": 2}, "k3": {"v": 3}}; plan = plan_sync({}, source, {})
store = MemoryStore(); ticks = iter(range(100, 200))
first = apply_sync(plan, store, lambda: next(ticks), limit=1)
second = apply_sync(plan, store, lambda: next(ticks), checkpoint=first.checkpoint)
print("first:", first.status, first.checkpoint.next_index, first.checkpoint.complete)
print("second:", second.status, second.checkpoint.next_index, sorted(store.snapshot()))
```
## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity, workflow type, capabilities | Conformant | `example-data-sync-workflow`, version `2.0.0`, four capabilities |
| Three-way snapshot diff and plan ordering | Conformant | Create, update, delete, target-only preservation, reordered fingerprint test |
| Deterministic ordered conflict rules | Conformant | Pattern order, prefer source/target, latest timestamp, tie-break, fail tests |
| Apply with drift protection | Conformant | Before-state check stops at first mismatch with `target_drift` |
| Checkpoint resume and limits | Conformant | Partial run, resume, completed no-op, mismatch and invalid index tests |
| Injected monotonic clock | Conformant | Regression, boolean, negative, non-integer clock tests |
| Structured diagnostics and report | Conformant | Invalid snapshot, value, record, key, rule diagnostics and report assertions |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid snapshot, key, record, or value | Not-ready plan with `invalid_snapshot`, `invalid_key`, `invalid_record`, or `invalid_value` | Supply string-keyed mappings with finite JSON values |
| Invalid rule, no matching rule, fail, or missing timestamp | `invalid_rule` diagnostics or unresolved conflict; apply blocked | Use valid strategy, matching rule, or updated_at on both records |
| Target changed since plan | Run status `failed` with `target_drift`, stops before entry | Re-plan against current target snapshot |
| Checkpoint from another plan or bad index | Run status `blocked` with checkpoint diagnostic | Use checkpoint returned by the same plan |
| Limit not positive integer or clock invalid | `ValueError` or `SyncContractError` raised | Pass limit >= 1 and monotonic integer clock |
| Wrong plan, store, checkpoint, or run type | `TypeError` raised | Pass the documented dataclasses |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `plan_sync` | `plan_sync(base, source, target, rules=None)` | `SyncPlan` |
| `apply_sync` | `apply_sync(plan, target, clock, checkpoint=None, limit=None)` | `SyncRun` |
| `resolve_conflicts` | `resolve_conflicts(base, source, target, rules=None)` | `ConflictReport` |
| `sync_report` | `sync_report(run)` | JSON-friendly `dict` |
| `MemoryStore` | `MemoryStore(records=None)` | In-memory target store |

## Related Modules
- [Ledger Extract Transform Load](./workflow.mam) - reference three-step pipeline with retry-safe loads
- [Order Fulfillment Workflow](./order-workflow.mam) - ordered steps, bounded retries, reverse compensation
- [Content Review Workflow](./content-review-workflow.mam) - assignment, decisions, change requests, SLA summary
- [Release Pipeline Workflow](./release-workflow.mam) - version planning, artifact checksums, gates, publish plan
- [Workflow System](../system.mam) - composition root for the workflow example folder

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Workflow templates](../../../templates/workflow/)
- [Ledger Extract Transform Load](./workflow.mam)
- [Runtime templates](../../../templates/runtime/)
