---
# MAM Metadata
id: example-hook-extension
name: Lifecycle Hook Extension Point
version: 2.0.0
type: extension

author: MAM Team

description: >
  Extension point for host lifecycle hooks. Extensions register before and
  after handlers, the host orders them deterministically by priority and
  identity, checks host API compatibility, isolates handler failures under
  collect, continue, or abort policies, and returns a structured dispatch
  result with trace and diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - extension
  - hooks
  - lifecycle

dependencies: []

capabilities:
  - register_hook
  - unregister_hook
  - dispatch_hook
  - list_hooks

permissions:
  filesystem:
    - read
---

# Lifecycle Hook Extension Point

## Purpose

A host with a fixed lifecycle needs extensions to observe and enrich its phases
without editing the host. This module defines that extension point. A hook is a
named phase such as `before_render` or `after_save`, an owning extension, a
handler callable, a priority, and the host API version the handler targets.

The host owns ordering and failure semantics. Extensions only declare a
priority; ties break by ascending extension id, never by registration order.
Failures become structured diagnostics, and the policy decides whether the host
collects, continues, or aborts.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| hook | string | Yes | Phase name matching `[a-z][a-z0-9_.-]*` |
| extension_id | string | Yes | Stable extension identifier |
| handler | callable | Yes | Function receiving a context dict and returning a value |
| api_version | string | Yes | Host API version the handler targets |
| priority | integer | No | Ordering weight in `[-1000, 1000]`, default `0` |
| payload | object | No | Per-dispatch data copied for each handler |
| policy | string | No | `collect` (default), `continue`, or `abort` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| registration | object | Public descriptor: hook, extension, priority, phase, API version |
| removed | boolean | `true` when `unregister_hook` removed a registration |
| hooks | list | Catalogue sorted by hook, priority descending, extension id |
| dispatch | object | Values, errors, skips, trace, and diagnostics for one dispatch |

## Capabilities

### register_hook

Validate and store a handler after checking naming, priority, callability,
host API compatibility, and duplicate ownership for the same hook.

### unregister_hook

Remove a handler registered by an extension for a hook and report whether a
record existed.

### dispatch_hook

Run compatible handlers in deterministic order under the chosen failure policy
and return an immutable result with trace and diagnostics.

### list_hooks

Return copied descriptors, optionally for one hook and optionally including
registrations incompatible with the current host range.

## Hook Contract

A handler receives one fresh context dictionary:

```text
{"hook": "before_render", "payload": {...}, "extension_id": "com.acme.audit",
 "priority": 20, "host_api": "1.4.0"}
```

The host guarantees to run handlers by descending priority and ascending
`extension_id`, deep-copy the payload per handler, catch exceptions, skip
incompatible handlers, and never expose registry state to a handler. A handler
guarantees determinism, performs no network or filesystem I/O, returns any
value for the result list, and never relies on registration order.

## Discovery

- Extensions register explicitly; the host never imports an extension by name.
- Registration is atomic: a rejected call leaves the registry unchanged.
- The phase label derives from the name: `before_*` maps to `before`, `after_*`
  maps to `after`, and other names map to `general`.
- Unregistering an unknown pair is idempotent and returns `false`.

## Host Compatibility

- The default host API range is `>=1.0.0 <2.0.0` against host API `1.4.0`.
- Registration is refused when `api_version` is outside the range; the
  diagnostic names the extension, hook, declared version, host version, and
  range.
- Compatibility is re-checked at dispatch. If the host narrows its range later,
  outdated handlers are skipped with reason `incompatible_api` and a warning.
- Ranges are parsed strictly: comparators `>=`, `>`, `<=`, `<`, `=` before
  `MAJOR.MINOR.PATCH` tokens; malformed syntax is an error.

## Rules

- Hook names match `^[a-z][a-z0-9_.-]*$`; extension ids match
  `^[a-z0-9][a-z0-9._-]*$`.
- Priority is an integer in `[-1000, 1000]`; booleans are rejected.
- One extension may register a hook once; duplicates fail with `duplicate_hook`
  and leave the existing handler active.
- Several extensions may share a hook; equal priorities order by extension id.
- Results preserve execution order with extension identity and priority.
- `collect` never raises for handler failures, `continue` runs all handlers and
  raises once at the end, `abort` skips the rest and raises immediately.
- Catalogue entries exclude handler references and are defensive copies.
- No filesystem or network access occurs in any capability.

## Workflow

```mermaid
flowchart TD
    A[extension declares handler] --> B[register_hook]
    B --> C{name priority callable valid}
    C -->|no| R[reject atomically]
    C -->|yes| D{api_version in host range}
    D -->|no| R
    D -->|yes| E{extension owns hook already}
    E -->|yes| R
    E -->|no| F[store registration]
    F --> G[dispatch_hook]
    G --> H[sort priority desc then extension_id]
    H --> I{still compatible}
    I -->|no| J[skip with incompatible_api]
    I -->|yes| K[invoke with copied payload]
    K --> L{raised}
    L -->|no| M[record value and success trace]
    L -->|yes| N[record diagnostic]
    N --> O{policy}
    O -->|collect| M
    O -->|continue| M
    O -->|abort| P[skip remaining and raise]
    M --> Q[return dispatch result]
    F --> S[list_hooks or unregister_hook]
```

## Python

```python
from __future__ import annotations

import copy
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Tuple

HOST_API_RANGE = ">=1.0.0 <2.0.0"
HOOK_PATTERN = re.compile(r"^[a-z][a-z0-9_.-]*$")
EXTENSION_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
POLICIES = ("collect", "continue", "abort")
_VERSION = re.compile(r"^\d+\.\d+\.\d+$")
_CONSTRAINT = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")


@dataclass(frozen=True)
class Diagnostic:
    """Structured message produced during registration or dispatch."""

    code: str
    severity: str
    message: str
    hook: str = ""
    extension_id: Optional[str] = None
    context: Mapping[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary representation."""
        return {"code": self.code, "severity": self.severity, "message": self.message,
                "hook": self.hook, "extension_id": self.extension_id, "context": dict(self.context)}


class HookError(ValueError):
    """Structured error raised for invalid hook operations."""

    def __init__(self, code: str, message: str, diagnostics: Iterable[Diagnostic] = ()) -> None:
        super().__init__(message)
        self.code = code
        self.diagnostics: Tuple[Diagnostic, ...] = tuple(diagnostics)

    def to_dict(self) -> Dict[str, Any]:
        """Return a serialisable error description."""
        return {"code": self.code, "message": str(self),
                "diagnostics": [item.to_dict() for item in self.diagnostics]}


class HookDispatchError(HookError):
    """Raised by continue and abort policies when a handler failed."""

    def __init__(self, result: "DispatchResult") -> None:
        names = [error.extension_id for error in result.errors]
        super().__init__("hook_dispatch_failed",
                         f"dispatch of {result.hook!r} failed for {len(result.errors)} handler(s): {names}",
                         result.errors)
        self.result = result


@dataclass(frozen=True)
class HookRegistration:
    """Internal registration record; the handler is never exposed publicly."""

    hook: str
    extension_id: str
    handler: Callable[[Dict[str, Any]], Any]
    api_version: str
    priority: int
    phase: str

    def public(self, compatible: bool = True) -> Dict[str, Any]:
        """Return the public descriptor without the handler reference."""
        return {"hook": self.hook, "extension_id": self.extension_id, "api_version": self.api_version,
                "priority": self.priority, "phase": self.phase, "compatible": compatible}


@dataclass(frozen=True)
class DispatchResult:
    """Immutable outcome of one lifecycle hook dispatch."""

    hook: str
    policy: str
    invoked: Tuple[str, ...]
    results: Tuple[Dict[str, Any], ...]
    errors: Tuple[Diagnostic, ...]
    skipped: Tuple[Dict[str, str], ...]
    trace: Tuple[Dict[str, Any], ...]
    diagnostics: Tuple[Diagnostic, ...]
    aborted: bool = False

    @property
    def ok(self) -> bool:
        """True when no handler failed."""
        return not self.errors

    def to_dict(self) -> Dict[str, Any]:
        """Return a plain dictionary suitable for assertions and logs."""
        return {"hook": self.hook, "policy": self.policy, "ok": self.ok, "aborted": self.aborted,
                "invoked": list(self.invoked), "results": [dict(r) for r in self.results],
                "errors": [e.to_dict() for e in self.errors], "skipped": [dict(s) for s in self.skipped],
                "trace": [dict(t) for t in self.trace],
                "diagnostics": [d.to_dict() for d in self.diagnostics]}


def _version_tuple(version: str) -> Tuple[int, int, int]:
    """Parse a strict MAJOR.MINOR.PATCH version string."""
    if not isinstance(version, str) or not _VERSION.match(version):
        raise HookError("invalid_api_version", f"api_version must be MAJOR.MINOR.PATCH, got {version!r}")
    major, minor, patch = (int(part) for part in version.split("."))
    return major, minor, patch


def _parse_range(spec: str) -> List[Tuple[str, Tuple[int, int, int]]]:
    """Parse a comparator range string into operator and version pairs."""
    if not isinstance(spec, str) or not spec.strip():
        raise HookError("invalid_api_range", "host API range must be a non-empty string")
    constraints: List[Tuple[str, Tuple[int, int, int]]] = []
    position = 0
    for match in _CONSTRAINT.finditer(spec):
        if spec[position:match.start()].strip():
            raise HookError("invalid_api_range", f"cannot parse host API range {spec!r}")
        constraints.append((match.group(1), _version_tuple(match.group(2))))
        position = match.end()
    if spec[position:].strip() or not constraints:
        raise HookError("invalid_api_range", f"cannot parse host API range {spec!r}")
    return constraints


def _range_contains(spec: str, version: str) -> bool:
    """Return True when version satisfies every comparator in spec."""
    current = _version_tuple(version)
    for operator, target in _parse_range(spec):
        order = (current > target) - (current < target)
        if operator == ">=" and order < 0 or operator == ">" and order <= 0:
            return False
        if operator == "<=" and order > 0 or operator == "<" and order >= 0 or operator == "=" and order != 0:
            return False
    return True


def _validate_hook_name(hook: str) -> str:
    """Validate and return a lifecycle hook name."""
    if not isinstance(hook, str) or not HOOK_PATTERN.match(hook):
        raise HookError("invalid_hook_name", f"hook name {hook!r} must match [a-z][a-z0-9_.-]*")
    return hook


def _validate_extension_id(extension_id: str) -> str:
    """Validate and return an extension identifier."""
    if not isinstance(extension_id, str) or not EXTENSION_PATTERN.match(extension_id):
        raise HookError("invalid_extension_id", f"extension_id {extension_id!r} must match [a-z0-9][a-z0-9._-]*")
    return extension_id


def _phase_for(hook: str) -> str:
    """Derive the lifecycle phase label from a hook name."""
    if hook.startswith("before_"):
        return "before"
    if hook.startswith("after_"):
        return "after"
    return "general"


class HookRegistry:
    """Host-side registry and dispatcher for lifecycle hook extensions."""

    def __init__(self, host_api: str = "1.4.0", api_range: str = HOST_API_RANGE) -> None:
        _version_tuple(host_api)
        _parse_range(api_range)
        self.host_api = host_api
        self.api_range = api_range
        self._entries: Dict[str, Dict[str, HookRegistration]] = {}

    def register_hook(self, hook: str, extension_id: str, handler: Callable[[Dict[str, Any]], Any],
                      api_version: str, priority: int = 0) -> Dict[str, Any]:
        """Register a lifecycle handler after validating the full contract."""
        _validate_hook_name(hook)
        _validate_extension_id(extension_id)
        if not callable(handler):
            raise HookError("invalid_handler", f"handler for {hook!r} from {extension_id} must be callable",
                            [Diagnostic("invalid_handler", "error", "handler is not callable", hook, extension_id)])
        if isinstance(priority, bool) or not isinstance(priority, int) or not -1000 <= priority <= 1000:
            raise HookError("invalid_priority", "priority must be an integer within [-1000, 1000]")
        _version_tuple(api_version)
        if not _range_contains(self.api_range, api_version):
            diagnostic = Diagnostic(
                "incompatible_api_version", "error",
                f"extension {extension_id} targets host API {api_version}, host {self.host_api} accepts {self.api_range}",
                hook, extension_id,
                {"api_version": api_version, "host_api": self.host_api, "api_range": self.api_range})
            raise HookError("incompatible_api_version", diagnostic.message, [diagnostic])
        bucket = self._entries.setdefault(hook, {})
        if extension_id in bucket:
            diagnostic = Diagnostic("duplicate_hook", "error",
                                    f"extension {extension_id} already registered a handler for {hook!r}",
                                    hook, extension_id, {"priority": bucket[extension_id].priority})
            raise HookError("duplicate_hook", diagnostic.message, [diagnostic])
        bucket[extension_id] = HookRegistration(hook, extension_id, handler, api_version, priority, _phase_for(hook))
        return bucket[extension_id].public(compatible=True)

    def unregister_hook(self, hook: str, extension_id: str) -> bool:
        """Remove a registration, returning False when none existed."""
        _validate_hook_name(hook)
        _validate_extension_id(extension_id)
        bucket = self._entries.get(hook)
        if not bucket or extension_id not in bucket:
            return False
        del bucket[extension_id]
        if not bucket:
            del self._entries[hook]
        return True

    def list_hooks(self, hook: Optional[str] = None, include_incompatible: bool = False) -> List[Dict[str, Any]]:
        """Return public descriptors in deterministic catalogue order."""
        if hook is not None:
            _validate_hook_name(hook)
            buckets = [self._entries.get(hook, {})]
        else:
            buckets = list(self._entries.values())
        records = sorted((entry for bucket in buckets for entry in bucket.values()),
                         key=lambda entry: (entry.hook, -entry.priority, entry.extension_id))
        catalogue = []
        for entry in records:
            compatible = _range_contains(self.api_range, entry.api_version)
            if compatible or include_incompatible:
                catalogue.append(entry.public(compatible=compatible))
        return catalogue

    def dispatch_hook(self, hook: str, payload: Optional[Mapping[str, Any]] = None,
                      policy: str = "collect") -> DispatchResult:
        """Invoke compatible handlers for a hook under the chosen failure policy."""
        _validate_hook_name(hook)
        if policy not in POLICIES:
            raise HookError("invalid_policy", f"policy must be one of {POLICIES}, got {policy!r}")
        if payload is not None and not isinstance(payload, Mapping):
            raise HookError("invalid_payload", "payload must be a mapping or None")
        base_payload: Dict[str, Any] = dict(payload or {})
        try:
            copy.deepcopy(base_payload)
        except Exception as exc:
            raise HookError("invalid_payload", f"payload must be deep-copyable: {exc}") from exc
        ordered = sorted(self._entries.get(hook, {}).values(), key=lambda e: (-e.priority, e.extension_id))
        invoked: List[str] = []
        results: List[Dict[str, Any]] = []
        errors: List[Diagnostic] = []
        skipped: List[Dict[str, str]] = []
        trace: List[Dict[str, Any]] = []
        diagnostics: List[Diagnostic] = []
        aborted = False
        if not ordered:
            diagnostics.append(Diagnostic("hook_not_found", "info", f"no handlers registered for {hook!r}", hook))
        for index, entry in enumerate(ordered):
            step = len(trace) + 1
            if not _range_contains(self.api_range, entry.api_version):
                skipped.append({"extension_id": entry.extension_id, "reason": "incompatible_api"})
                trace.append({"step": step, "extension_id": entry.extension_id, "priority": entry.priority,
                              "outcome": "skipped", "reason": "incompatible_api"})
                diagnostics.append(Diagnostic(
                    "incompatible_api", "warning",
                    f"skipped {entry.extension_id} on {hook!r}: targets {entry.api_version}, host accepts {self.api_range}",
                    hook, entry.extension_id, {"api_version": entry.api_version, "host_api": self.host_api}))
                continue
            context = {"hook": hook, "payload": copy.deepcopy(base_payload), "extension_id": entry.extension_id,
                       "priority": entry.priority, "host_api": self.host_api}
            invoked.append(entry.extension_id)
            try:
                value = entry.handler(context)
            except Exception as exc:
                diagnostic = Diagnostic(
                    "handler_failed", "error",
                    f"handler {entry.extension_id} failed on {hook!r}: {type(exc).__name__}: {exc}",
                    hook, entry.extension_id, {"exception": type(exc).__name__, "priority": entry.priority})
                errors.append(diagnostic)
                diagnostics.append(diagnostic)
                trace.append({"step": step, "extension_id": entry.extension_id, "priority": entry.priority,
                              "outcome": "error", "exception": type(exc).__name__})
                if policy == "abort":
                    aborted = True
                    for remaining in ordered[index + 1:]:
                        skipped.append({"extension_id": remaining.extension_id, "reason": "aborted"})
                        trace.append({"step": len(trace) + 1, "extension_id": remaining.extension_id,
                                      "priority": remaining.priority, "outcome": "skipped", "reason": "aborted"})
                    break
                continue
            results.append({"extension_id": entry.extension_id, "priority": entry.priority, "value": value})
            trace.append({"step": step, "extension_id": entry.extension_id, "priority": entry.priority,
                          "outcome": "success"})
        result = DispatchResult(hook, policy, tuple(invoked), tuple(results), tuple(errors), tuple(skipped),
                                tuple(trace), tuple(diagnostics), aborted)
        if errors and policy in ("continue", "abort"):
            raise HookDispatchError(result)
        return result


def build_host() -> HookRegistry:
    """Build a host with two built-in lifecycle handlers."""
    registry = HookRegistry()
    registry.register_hook("before_render", "mam.core.audit",
                           lambda ctx: {"stage": "before", "seen": sorted(ctx["payload"].keys())},
                           "1.0.0", priority=10)
    registry.register_hook("after_render", "mam.core.telemetry",
                           lambda ctx: {"stage": "after", "hook": ctx["hook"]}, "1.1.0", priority=5)
    return registry
```

## Tests

### Input

```yaml
hook: before_render
extension_id: com.acme.banner
api_version: 1.2.0
priority: 20
```

### Expected

```yaml
accepted: true
phase: before
dispatch_order: [com.acme.banner, mam.core.audit]
```

```python
def test_builtin_host_lists_hooks_in_catalogue_order():
    host = build_host()
    hooks = host.list_hooks()
    assert [entry["hook"] for entry in hooks] == ["after_render", "before_render"]
    assert hooks[1]["extension_id"] == "mam.core.audit"
    assert hooks[1]["phase"] == "before"
    assert "handler" not in hooks[1]


def test_register_and_dispatch_are_deterministic():
    def make_handler(name: str, log: List[str]):
        def handler(context: Dict[str, Any]) -> str:
            log.append(name)
            return f"{name}:{context['payload'].get('n', 0)}"
        return handler

    log: List[str] = []
    first = HookRegistry()
    first.register_hook("before_save", "com.b", make_handler("b", log), "1.0.0", priority=5)
    first.register_hook("before_save", "com.a", make_handler("a", log), "1.0.0", priority=5)
    first.register_hook("before_save", "com.c", make_handler("c", log), "1.0.0", priority=9)
    second = HookRegistry()
    second.register_hook("before_save", "com.c", make_handler("c", log), "1.0.0", priority=9)
    second.register_hook("before_save", "com.a", make_handler("a", log), "1.0.0", priority=5)
    second.register_hook("before_save", "com.b", make_handler("b", log), "1.0.0", priority=5)
    result = first.dispatch_hook("before_save", {"n": 3})
    assert log == ["c", "a", "b"]
    log.clear()
    other = second.dispatch_hook("before_save", {"n": 3})
    assert log == ["c", "a", "b"]
    assert [item["extension_id"] for item in result.results] == ["com.c", "com.a", "com.b"]
    assert result.to_dict() == other.to_dict()
    assert [step["step"] for step in result.trace] == [1, 2, 3]


def test_duplicate_registration_is_rejected_atomically():
    host = build_host()
    before = host.list_hooks()
    try:
        host.register_hook("before_render", "mam.core.audit", lambda ctx: "other", "1.0.0", priority=99)
    except HookError as exc:
        assert exc.code == "duplicate_hook"
        assert exc.diagnostics[0].severity == "error"
    else:
        raise AssertionError("expected duplicate_hook rejection")
    assert host.list_hooks() == before


def test_invalid_inputs_are_rejected_with_stable_codes():
    host = HookRegistry()
    for hook in ["Before_Render", "1render", "", "before render", "before!"]:
        try:
            host.register_hook(hook, "com.acme", lambda ctx: None, "1.0.0")
        except HookError as exc:
            assert exc.code == "invalid_hook_name"
        else:
            raise AssertionError(f"expected invalid hook name for {hook!r}")
    for extension_id in ["", "Com.Acme", "-bad", "bad id"]:
        try:
            host.register_hook("before_render", extension_id, lambda ctx: None, "1.0.0")
        except HookError as exc:
            assert exc.code == "invalid_extension_id"
        else:
            raise AssertionError(f"expected invalid extension id for {extension_id!r}")
    try:
        host.register_hook("before_render", "com.acme", "not-callable", "1.0.0")  # type: ignore[arg-type]
    except HookError as exc:
        assert exc.code == "invalid_handler"
    else:
        raise AssertionError("expected invalid_handler")
    for priority in [True, "5", 1.5, 1001, -1001]:
        try:
            host.register_hook("before_render", "com.acme", lambda ctx: None, "1.0.0", priority)  # type: ignore[arg-type]
        except HookError as exc:
            assert exc.code == "invalid_priority"
        else:
            raise AssertionError(f"expected invalid priority for {priority!r}")
    assert host.list_hooks() == []


def test_incompatible_api_version_is_rejected_with_context():
    host = HookRegistry()
    for version in ("0.9.9", "2.0.0", "3.1.4"):
        try:
            host.register_hook("before_render", "com.acme", lambda ctx: None, version)
        except HookError as exc:
            assert exc.code == "incompatible_api_version"
            diagnostic = exc.diagnostics[0]
            assert diagnostic.context["api_version"] == version
            assert diagnostic.context["host_api"] == "1.4.0"
            assert "accepts" in diagnostic.message
        else:
            raise AssertionError(f"expected rejection for {version}")


def test_range_parser_handles_valid_and_malformed_specs():
    assert _range_contains(">=1.0.0 <2.0.0", "1.0.0") is True
    assert _range_contains(">=1.0.0 <2.0.0", "1.9.9") is True
    assert _range_contains(">=1.0.0 <2.0.0", "2.0.0") is False
    assert _range_contains(">=1.2.0 <1.5.0", "1.4.0") is True
    assert _range_contains(">=1.2.0 <1.5.0", "1.5.0") is False
    for malformed in ["", "anything", ">=1.0", ">=1.0.0 garbage", "~1.2.0", ">=1.0.0 <"]:
        try:
            _parse_range(malformed)
        except HookError as exc:
            assert exc.code in ("invalid_api_range", "invalid_api_version")
        else:
            raise AssertionError(f"expected malformed range rejection for {malformed!r}")


def test_unregister_is_idempotent_and_allows_reregistration():
    host = build_host()
    assert host.unregister_hook("before_render", "mam.core.audit") is True
    assert host.unregister_hook("before_render", "mam.core.audit") is False
    assert host.unregister_hook("missing_hook", "mam.core.audit") is False
    assert host.list_hooks("before_render") == []
    host.register_hook("before_render", "mam.core.audit", lambda ctx: "back", "1.0.0", priority=1)
    assert host.list_hooks("before_render")[0]["priority"] == 1


def test_payload_is_copied_per_handler():
    host = HookRegistry()
    seen: List[int] = []

    def mutator(context: Dict[str, Any]) -> str:
        context["payload"]["count"] = 99
        seen.append(context["payload"]["count"])
        return "mutated"

    def observer(context: Dict[str, Any]) -> int:
        seen.append(context["payload"]["count"])
        return context["payload"]["count"]

    host.register_hook("before_save", "com.mutator", mutator, "1.0.0", priority=10)
    host.register_hook("before_save", "com.observer", observer, "1.0.0", priority=1)
    original = {"count": 1}
    result = host.dispatch_hook("before_save", original)
    assert seen == [99, 1]
    assert original == {"count": 1}
    assert result.results[1]["value"] == 1


def test_collect_policy_isolates_failures_and_keeps_results():
    host = HookRegistry()

    def boom(context: Dict[str, Any]) -> None:
        raise RuntimeError("disk on fire")

    def okay(context: Dict[str, Any]) -> str:
        return "still-here"

    host.register_hook("before_save", "com.a.boom", boom, "1.0.0", priority=10)
    host.register_hook("before_save", "com.b.okay", okay, "1.0.0", priority=5)
    result = host.dispatch_hook("before_save", policy="collect")
    assert result.ok is False
    assert result.aborted is False
    assert len(result.errors) == 1
    assert result.errors[0].code == "handler_failed"
    assert result.errors[0].extension_id == "com.a.boom"
    assert result.errors[0].context["exception"] == "RuntimeError"
    assert result.results == ({"extension_id": "com.b.okay", "priority": 5, "value": "still-here"},)
    assert [step["outcome"] for step in result.trace] == ["error", "success"]
    assert result.diagnostics[0].severity == "error"


def test_continue_policy_runs_all_then_raises_with_result():
    host = HookRegistry()
    ran: List[str] = []

    def boom(context: Dict[str, Any]) -> None:
        ran.append("boom")
        raise ValueError("expected failure")

    def after(context: Dict[str, Any]) -> str:
        ran.append("after")
        return "done"

    host.register_hook("after_save", "com.a.boom", boom, "1.0.0", priority=10)
    host.register_hook("after_save", "com.b.after", after, "1.0.0", priority=5)
    try:
        host.dispatch_hook("after_save", policy="continue")
    except HookDispatchError as exc:
        assert exc.code == "hook_dispatch_failed"
        assert exc.result.ok is False and exc.result.aborted is False
        assert ran == ["boom", "after"]
        assert [item["extension_id"] for item in exc.result.results] == ["com.b.after"]
        assert len(exc.diagnostics) == 1
    else:
        raise AssertionError("expected HookDispatchError under continue policy")


def test_abort_policy_stops_at_first_failure_and_skips_remaining():
    host = HookRegistry()
    ran: List[str] = []

    def boom(context: Dict[str, Any]) -> None:
        ran.append("boom")
        raise KeyError("missing")

    def never(context: Dict[str, Any]) -> str:
        ran.append("never")
        return "unreachable"

    host.register_hook("after_save", "com.a.boom", boom, "1.0.0", priority=10)
    host.register_hook("after_save", "com.b.never", never, "1.0.0", priority=5)
    host.register_hook("after_save", "com.c.never", never, "1.0.0", priority=1)
    try:
        host.dispatch_hook("after_save", policy="abort")
    except HookDispatchError as exc:
        result = exc.result
        assert ran == ["boom"]
        assert result.aborted is True
        assert result.invoked == ("com.a.boom",)
        assert result.results == ()
        assert [item["extension_id"] for item in result.skipped] == ["com.b.never", "com.c.never"]
        assert {item["reason"] for item in result.skipped} == {"aborted"}
        assert [step["outcome"] for step in result.trace] == ["error", "skipped", "skipped"]
    else:
        raise AssertionError("expected HookDispatchError under abort policy")


def test_dispatch_skips_handlers_after_host_range_narrows():
    host = HookRegistry()
    host.register_hook("before_export", "com.old", lambda ctx: "old", "1.1.0", priority=10)
    host.register_hook("before_export", "com.new", lambda ctx: "new", "1.3.0", priority=5)
    host.api_range = ">=1.2.0 <2.0.0"
    result = host.dispatch_hook("before_export")
    assert result.ok is True
    assert result.invoked == ("com.new",)
    assert result.skipped == ({"extension_id": "com.old", "reason": "incompatible_api"},)
    assert [entry["extension_id"] for entry in host.list_hooks("before_export")] == ["com.new"]
    both = host.list_hooks("before_export", include_incompatible=True)
    assert [(entry["extension_id"], entry["compatible"]) for entry in both] == [("com.old", False), ("com.new", True)]
    warning = [item for item in result.diagnostics if item.code == "incompatible_api"][0]
    assert warning.severity == "warning"


def test_dispatch_validation_unknown_hook_and_catalogue_copies():
    host = build_host()
    empty = host.dispatch_hook("before_missing")
    assert empty.ok is True and empty.results == () and empty.trace == ()
    assert [item.code for item in empty.diagnostics] == ["hook_not_found"]
    assert empty.diagnostics[0].severity == "info"
    for policy in ["ignore", "", None]:
        try:
            host.dispatch_hook("before_render", policy=policy)  # type: ignore[arg-type]
        except HookError as exc:
            assert exc.code == "invalid_policy"
        else:
            raise AssertionError(f"expected invalid policy for {policy!r}")
    for payload in [[1, 2], "text", 5]:
        try:
            host.dispatch_hook("before_render", payload=payload)  # type: ignore[arg-type]
        except HookError as exc:
            assert exc.code == "invalid_payload"
        else:
            raise AssertionError(f"expected invalid payload for {payload!r}")
    catalogue = host.list_hooks()
    catalogue[0]["extension_id"] = "tampered"
    catalogue.clear()
    fresh = host.list_hooks()
    assert len(fresh) == 2
    assert "tampered" not in [entry["extension_id"] for entry in fresh]
    expected_priority = fresh[0]["priority"]
    fresh[0]["priority"] = 9999
    assert host.list_hooks()[0]["priority"] == expected_priority


def test_handler_context_exposes_contract_fields():
    host = HookRegistry(host_api="1.5.1")
    captured: Dict[str, Any] = {}

    def observer(context: Dict[str, Any]) -> str:
        captured.update(context)
        return "ok"

    host.register_hook("before_render", "com.acme.observer", observer, "1.5.0", priority=7)
    host.dispatch_hook("before_render", {"region": "emea"})
    assert captured == {"hook": "before_render", "payload": {"region": "emea"},
                        "extension_id": "com.acme.observer", "priority": 7, "host_api": "1.5.1"}
```

## Examples

```python
def main() -> None:
    host = build_host()
    host.register_hook(
        "before_render", "com.acme.banner",
        lambda ctx: f"banner for {ctx['payload'].get('report', 'unknown')}",
        "1.2.0", priority=20,
    )

    result = host.dispatch_hook("before_render", {"report": "quarterly"})
    print("dispatch ok:", result.ok)
    print("order:", [entry["extension_id"] for entry in result.results])
    print("values:", [entry["value"] for entry in result.results])
    print("trace:", [(step["step"], step["extension_id"], step["outcome"]) for step in result.trace])
    print("catalogue:", [entry["extension_id"] for entry in host.list_hooks()])

    host.register_hook(
        "after_render", "com.acme.flaky",
        lambda ctx: (_ for _ in ()).throw(RuntimeError("render failed")),
        "1.2.0", priority=50,
    )
    try:
        host.dispatch_hook("after_render", policy="abort")
    except HookDispatchError as exc:
        print("aborted:", exc.result.aborted, exc.result.errors[0].code)
        print("skipped:", [item["extension_id"] for item in exc.result.skipped])

    removed = host.unregister_hook("before_render", "com.acme.banner")
    print("removed:", removed)
    print("remaining:", [entry["extension_id"] for entry in host.list_hooks("before_render")])
    for version in ("0.9.0", "2.0.0"):
        try:
            host.register_hook("before_save", "com.acme.old", lambda ctx: None, version)
        except HookError as exc:
            print("refused", version, exc.code)


main()
# dispatch ok: True
# order: ['com.acme.banner', 'mam.core.audit']
# values: ['banner for quarterly', {'stage': 'before', 'seen': ['report']}]
# trace: [(1, 'com.acme.banner', 'success'), (2, 'mam.core.audit', 'success')]
# catalogue: ['mam.core.telemetry', 'com.acme.banner', 'mam.core.audit']
# aborted: True handler_failed
# skipped: ['mam.core.telemetry']
# removed: True
# remaining: ['mam.core.audit']
# refused 0.9.0 incompatible_api_version
# refused 2.0.0 incompatible_api_version
```

## Conformance

- Deterministic ordering: the catalogue sorts by hook, descending priority, and
  ascending extension id; registration order is never consulted.
- Atomic registration: validation precedes every mutation, and tests compare
  the catalogue before and after a rejected duplicate.
- Failure isolation: `collect` never raises for handler failures; `continue`
  and `abort` raise only `HookDispatchError` carrying the structured result.
- Host compatibility: load-time rejection and dispatch-time skipping are both
  covered, with a warning diagnostic for skipped handlers.
- Defensive copies: catalogues and descriptors are copies, and each handler
  receives a deep copy of the payload.
- Structured diagnostics: each failure carries a stable code, severity,
  message, hook, extension id, and context mapping.
- Offline execution: only the standard library is used; no filesystem,
  network, clock, or environment access occurs.

## Failure Modes

| Code | Severity | Trigger | Host behaviour |
|------|----------|---------|----------------|
| `invalid_hook_name` | error | Hook fails `[a-z][a-z0-9_.-]*` | Reject, registry unchanged |
| `invalid_extension_id` | error | Extension id fails pattern | Reject, registry unchanged |
| `invalid_handler` | error | Handler not callable | Reject with diagnostic |
| `invalid_priority` | error | Non-integer, boolean, or out of range | Reject registration |
| `invalid_api_version` / `invalid_api_range` | error | Malformed version or range | Reject operation |
| `incompatible_api_version` | error | Version outside host range at load | Reject naming both versions |
| `duplicate_hook` | error | Extension already owns hook | Reject, existing handler stays |
| `invalid_policy` / `invalid_payload` | error | Bad dispatch input | Reject before invoking anyone |
| `handler_failed` | error | Handler raised during dispatch | Isolated per policy, recorded |
| `incompatible_api` | warning | Range narrowed after registration | Skip handler and trace reason |
| `hook_not_found` | info | No handlers for hook | Return empty result with diagnostic |
| `hook_dispatch_failed` | error | `continue` or `abort` saw failure | Raise `HookDispatchError` with result |

## Quick Reference

```text
host = HookRegistry(host_api="1.4.0", api_range=">=1.0.0 <2.0.0")
host.register_hook("before_render", "com.acme.x", handler, "1.2.0", priority=10)
host.list_hooks()                                   # priority desc, id asc
host.unregister_hook("before_render", "com.acme.x")  # -> bool
result = host.dispatch_hook("before_render", {"key": "value"}, policy="collect")
result.ok, result.results, result.errors, result.skipped, result.trace
```

| Policy | On handler failure | Raises |
|--------|--------------------|--------|
| `collect` | Record error, continue, return result | Never for handler failure |
| `continue` | Record error, run remaining | `HookDispatchError` after all hooks |
| `abort` | Record error, skip rest with `aborted` | `HookDispatchError` immediately |

## Related Modules

- [Formatter Extension Point](extension.mam) — single-winner registry for report
  formatters with priority override semantics.
- [Document Validator Extension Point](validator.mam) — aggregated diagnostics
  across document validation phases.
- [Storage Provider Extension Point](provider.mam) — provider selection with
  capability filters and injected-clock health.
- [Command Palette Extension Point](command.mam) — namespaced commands with
  visibility, permission, and argument validation.
- [Extension System](../../system.mam) — composition root for this folder.

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Extension templates](../../../templates/extension/)
- [Interface templates](../../../templates/interface/)
