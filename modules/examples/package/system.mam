---
# MAM Metadata
id: examples-package
name: Package System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five package lifecycle modules — manifest, lockfile, compatibility,
  installer, and publisher — into one validated system with deterministic graph
  checks, descriptor and composition digests, inventory reporting, and an offline
  end-to-end package release demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - package

dependencies:
  - name: example-package
    version: ">=2.0.0"
  - name: example-lockfile
    version: ">=2.0.0"
  - name: example-package-compat
    version: ">=2.0.0"
  - name: example-package-installer
    version: ">=2.0.0"
  - name: example-package-publisher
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
# Package System
## Purpose
Composes five package lifecycle modules into one deterministic offline system: manifest, lockfile,
compatibility, installer, publisher. `run_system` exposes `validate`, `inventory`, and `demo`.
## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, `demo`; defaults to `demo` |
| payload | object | No | Demo options: `environment`, `install_prefix`, `channel` |
| environment | object | No | Dependency versions; clean defaults for runtime, httpx, pydantic |
| install_prefix | string | No | Absolute POSIX prefix; defaults to `/opt/mam` |
| channel | string | No | `nightly`, `beta`, or `stable`; defaults to `stable` |
## Outputs
| Name | Type | Description |
|------|------|-------------|
| status / mode | string | `ok` or `error`; requested execution mode |
| modules / order / edges | list | Registry, topological order, directed edges |
| capabilities / dependencies | list / object | Sorted capability union; declared requirements |
| diagnostics / errors / warnings / composition_digest | list / string | Findings and SHA-256 composition digest |
| inventory / result / trace | object / list | Metadata, stage outputs, numbered trace |
## Modules
| Module ID | Name | Capabilities | Requires |
|-----------|------|--------------|----------|
| `example-package` | Summarizer Package Manifest | `resolve`, `verify`, `describe` | none |
| `example-lockfile` | Dependency Lockfile Package | `freeze_lockfile`, `verify_lockfile`, `diff_lockfile`, `describe_lockfile` | `example-package` |
| `example-package-compat` | Package Compatibility Matrix | `evaluate_range`, `check_environment`, `conflict_report`, `upgrade_plan` | `example-lockfile` |
| `example-package-installer` | Package Installer Plan | `plan_install`, `verify_layout`, `permission_audit`, `rollback_plan` | `example-package-compat` |
| `example-package-publisher` | Package Publisher Manifest | `build_manifest`, `validate_artifacts`, `compute_checksums`, `release_plan` | `example-package-installer` |
Lifecycle order: `example-package -> example-lockfile -> example-package-compat ->
example-package-installer -> example-package-publisher`; all capabilities are unique.
## Capabilities
### compose
Assemble descriptors with contracts, integrity, guarantees, inputs, outputs, digests, order, edges.
### inventory
Report count, order, digests, contracts, guarantees, inputs, outputs, requirements, ownership.
### orchestrate
Validate the registry and run one lifecycle with embedded offline handlers for all nineteen capabilities.
### validate
Check ids, capabilities, ownership, fields, versions, requirements, edges, and cycles.
## Rules
- Ids and capabilities are unique; descriptors declare complete fields and non-empty guarantees.
- Requirements and edges reference declared ids once; graph is acyclic and deterministic.
- Digests use canonical compact JSON with SHA-256; handlers are pure, offline, side-effect free.
- Failed stages return `status: error` with diagnostics; invalid modes raise `SystemError`.
## Workflow
```mermaid
flowchart LR
    Package[Summarizer Package Manifest] --> Lockfile[Dependency Lockfile Package]
    Lockfile --> Compat[Package Compatibility Matrix]
    Compat --> Installer[Package Installer Plan]
    Installer --> Publisher[Package Publisher Manifest]
```
## Python
```python
"""Package lifecycle system composition root (standard library only)."""
import hashlib, json, re
from dataclasses import dataclass, replace
from typing import Any, Mapping, Sequence
SYSTEM_SOURCE, SYSTEM_CAPABILITIES = "examples-package", ("compose", "inventory", "orchestrate", "validate")
VALID_MODES, DEFAULT_INSTALL_PREFIX, CHANNEL_ORDER = ("demo", "inventory", "validate"), "/opt/mam", ("nightly", "beta", "stable")
DEFAULT_ENVIRONMENT = {"mam-runtime": "1.5.0", "httpx": "0.27.2", "pydantic": "2.6.1"}
CORE_VERSION_RE, PACKAGE_NAME_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$"), re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
SHA256_RE, RANGE_TOKEN_RE = re.compile(r"^[0-9a-f]{64}$"), re.compile(r"^(>=|<=|>|<|==|!=|=)?(.+)$")
LOCK_SCHEMA, PUBLISH_SCHEMA = "mam-lock/1", "mam-publish/1"
class SystemError(ValueError):
    """Raised when a system mode or request violates the system contract."""
class HandlerError(ValueError):
    """Deterministic reference-handler failure carrying diagnostic details."""
    def __init__(self, code: str, message: str, details: Sequence[tuple[str, str]] | None = None) -> None:
        self.code, self.details = code, tuple(details) if details else ((code, message),); super().__init__(message)
@dataclass(frozen=True)
class Diagnostic:
    """Structured composition diagnostic."""
    severity: str; code: str; message: str; source: str = SYSTEM_SOURCE
    def format(self) -> str: return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]: return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class ModuleSpec:
    """Static contract, integrity, and wiring metadata for one module."""
    id: str; name: str; version: str; contract: str; integrity: str; capabilities: tuple[str, ...]; inputs: tuple[str, ...]; outputs: tuple[str, ...]; guarantees: tuple[str, ...]; module_type: str = "package"; requires: tuple[str, ...] = ()
DESCRIPTORS: tuple[ModuleSpec, ...] = (
    ModuleSpec("example-package", "Summarizer Package Manifest", "2.0.0", "Verify, resolve, and describe manifest digests and ranges", "SHA-256 per file; canonical manifest digest",
               ("resolve", "verify", "describe"), ("contents", "digests", "environment", "requires"), ("verification", "resolution", "layout"),
               ("Digest per path", "Tamper detection", "Conflict report")),
    ModuleSpec("example-lockfile", "Dependency Lockfile Package", "2.0.0", "Pin ranges with checksums, verify locks, diff, and describe", "Canonical lockfile digest; per-artifact SHA-256",
               ("freeze_lockfile", "verify_lockfile", "diff_lockfile", "describe_lockfile"), ("requirements", "available", "dependencies", "checksums", "artifacts", "lockfile"), ("lockfile", "verification", "diff", "description"),
               ("Deterministic resolution", "Backtracking", "Artifact classification"), requires=("example-package",)),
    ModuleSpec("example-package-compat", "Package Compatibility Matrix", "2.0.0", "Evaluate SemVer ranges, check environments, report conflicts, plan upgrades", "Strict SemVer precedence; deterministic range parsing",
               ("evaluate_range", "check_environment", "conflict_report", "upgrade_plan"), ("version", "range", "requirement", "environment", "graph", "available", "locked"), ("evaluation", "report", "matrix", "plan"),
               ("Range shorthands", "Environment diagnostics", "Conflict matrix", "Ordered upgrades"), requires=("example-lockfile",)),
    ModuleSpec("example-package-installer", "Package Installer Plan", "2.0.0", "Map files to a safe layout, verify layouts, audit permissions, plan rollback", "Plan digest over canonical payload; relative POSIX paths",
               ("plan_install", "verify_layout", "permission_audit", "rollback_plan"), ("prefix", "manifest", "existing", "observed", "plan"), ("plan", "report", "audit", "rollback"),
               ("Safe layout", "Parent-first steps", "Mode audit", "Reverse rollback"), requires=("example-package-compat",)),
    ModuleSpec("example-package-publisher", "Package Publisher Manifest", "2.0.0", "Hash files, validate artifacts and channels, build manifest, plan release", "SHA-256 over bytes; canonical manifest digest",
               ("build_manifest", "validate_artifacts", "compute_checksums", "release_plan"), ("package", "version", "channel", "tag", "files", "artifacts", "manifest"), ("records", "report", "manifest", "plan"),
               ("Sorted rows", "Duplicate and path checks", "Channel rules", "Ordered release plan"), requires=("example-package-installer",)),
)
MODULES = tuple(d.id for d in DESCRIPTORS)
EDGES = tuple((d.requires[0], d.id) for d in DESCRIPTORS if d.requires)
MODULE_CAPABILITIES = tuple(sorted({c for d in DESCRIPTORS for c in d.capabilities}))
CAPABILITIES = tuple(sorted(set(MODULE_CAPABILITIES) | set(SYSTEM_CAPABILITIES)))
def _canonical_json(value: Any) -> str:
    """Serialize a JSON-compatible value canonically for stable hashing."""
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
def _sha256(payload: str | bytes | bytearray) -> str:
    """Return the lowercase SHA-256 hex digest of UTF-8 text or raw bytes."""
    return hashlib.sha256(payload.encode("utf-8") if isinstance(payload, str) else bytes(payload)).hexdigest()
def _diag(severity: str, code: str, message: str, source: str = SYSTEM_SOURCE) -> Diagnostic:
    return Diagnostic(severity, code, message, source)
def descriptor_digest(descriptor: ModuleSpec) -> str:
    """Return a deterministic SHA-256 digest of one module descriptor."""
    return _sha256(_canonical_json({"id": descriptor.id, "name": descriptor.name, "version": descriptor.version, "type": descriptor.module_type,
        "contract": descriptor.contract, "integrity": descriptor.integrity, "capabilities": list(descriptor.capabilities), "inputs": list(descriptor.inputs),
        "outputs": list(descriptor.outputs), "guarantees": list(descriptor.guarantees), "requires": list(descriptor.requires)}))
def _composition_digest(descriptors: Sequence[ModuleSpec], order: Sequence[str], edges: Sequence[tuple[str, str]]) -> str:
    return _sha256(_canonical_json({"descriptors": {d.id: descriptor_digest(d) for d in sorted(descriptors, key=lambda x: x.id)}, "order": list(order), "edges": [list(e) for e in edges]}))
def validate_registry(descriptors: Sequence[ModuleSpec] = DESCRIPTORS) -> list[Diagnostic]:
    """Validate ids, fields, versions, capabilities, ownership, and requirements."""
    out, seen, owners = [], set(), {c: "system" for c in SYSTEM_CAPABILITIES}
    for d in descriptors:
        if not d.id.strip(): out.append(_diag("error", "EMPTY_MODULE_ID", "module id must be non-empty")); continue
        if d.id in seen: out.append(_diag("error", "DUPLICATE_MODULE_ID", f"duplicate id {d.id}", d.id))
        seen.add(d.id)
        if not CORE_VERSION_RE.match(d.version or ""): out.append(_diag("error", "INVALID_MODULE_VERSION", f"invalid version {d.version!r}", d.id))
        for val, code in ((d.name, "EMPTY_MODULE_NAME"), (d.contract, "EMPTY_CONTRACT"), (d.integrity, "EMPTY_INTEGRITY"), (d.capabilities, "EMPTY_CAPABILITIES"), (d.inputs, "EMPTY_INPUTS"), (d.outputs, "EMPTY_OUTPUTS"), (d.guarantees, "EMPTY_GUARANTEES")):
            if (isinstance(val, str) and not val.strip()) or (isinstance(val, (tuple, list)) and not val): out.append(_diag("error", code, f"module {d.id!r} violates {code.lower()}", d.id))
        if len(set(d.capabilities)) != len(d.capabilities): out.append(_diag("error", "DUPLICATE_LOCAL_CAPABILITY", f"{d.id!r} repeats a capability", d.id))
        if len(set(d.guarantees)) != len(d.guarantees): out.append(_diag("error", "DUPLICATE_GUARANTEE", f"{d.id!r} repeats a guarantee", d.id))
        for vals, code in ((d.inputs, "BLANK_INPUT"), (d.outputs, "BLANK_OUTPUT"), (d.guarantees, "BLANK_GUARANTEE")):
            if any(not isinstance(v, str) or not v.strip() for v in vals): out.append(_diag("error", code, f"{d.id!r} has a blank entry", d.id))
        for cap in d.capabilities:
            if not isinstance(cap, str) or not cap.strip(): out.append(_diag("error", "EMPTY_CAPABILITY", f"{d.id!r} has a blank capability", d.id))
            elif cap in owners and owners[cap] != d.id: out.append(_diag("error", "CAPABILITY_CONFLICT", f"{cap!r} owned by {owners[cap]!r} and {d.id!r}", d.id))
            else: owners[cap] = d.id
    known = {d.id for d in descriptors if d.id.strip()}
    for d in descriptors:
        reqs = set()
        for req in d.requires:
            if not isinstance(req, str) or not req.strip(): out.append(_diag("error", "EMPTY_REQUIREMENT", "blank requirement", d.id))
            elif req in reqs: out.append(_diag("error", "DUPLICATE_REQUIREMENT", f"{d.id!r} repeats {req!r}", d.id))
            elif req == d.id: out.append(_diag("error", "SELF_REQUIREMENT", f"{d.id!r} requires itself", d.id))
            elif req not in known: out.append(_diag("error", "UNKNOWN_REQUIREMENT", f"{d.id!r} requires unknown {req!r}", d.id))
            reqs.add(req)
    return out
def validate_edges(edges: Sequence[tuple[str, str]], known: Sequence[str] | set[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    out, known_set, seen = [], set(known), set()
    for source, target in edges:
        if source not in known_set: out.append(_diag("error", "DANGLING_EDGE_SOURCE", f"unknown source {source!r}"))
        if target not in known_set: out.append(_diag("error", "DANGLING_EDGE_TARGET", f"unknown target {target!r}"))
        if source == target: out.append(_diag("error", "SELF_EDGE", f"self edge {source!r}"))
        if (source, target) in seen: out.append(_diag("error", "DUPLICATE_EDGE", f"duplicate edge {source!r} -> {target!r}"))
        seen.add((source, target))
    return out
def _adjacency(descriptors: Sequence[ModuleSpec]) -> dict[str, set[str]]:
    known = {d.id for d in descriptors}; adj: dict[str, set[str]] = {d.id: set() for d in descriptors}
    for d in descriptors:
        for req in d.requires:
            if req in known and req != d.id: adj.setdefault(req, set()).add(d.id)
    return adj
def _find_cycle(adj: Mapping[str, set[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting: return tuple(stack[stack.index(node):] + [node])
        if node in visited: return None
        visiting.add(node); stack.append(node)
        for target in sorted(adj.get(node, ())):
            cycle = visit(target)
            if cycle is not None: return cycle
        stack.pop(); visiting.remove(node); visited.add(node); return None
    for node in sorted(adj):
        cycle = visit(node)
        if cycle is not None: return cycle
    return None
def topological_order(descriptors: Sequence[ModuleSpec] = DESCRIPTORS) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return deterministic topological order and cycle diagnostics."""
    adj = _adjacency(descriptors); indegree = {node: 0 for node in adj}
    for targets in adj.values():
        for target in targets: indegree[target] += 1
    ready = sorted(node for node, degree in indegree.items() if degree == 0); order: list[str] = []
    while ready:
        node = ready.pop(0); order.append(node)
        for target in sorted(adj.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0: ready.append(target); ready.sort()
    out: list[Diagnostic] = []
    if len(order) != len(adj):
        cycle = _find_cycle(adj); out.append(_diag("error", "PACKAGE_CYCLE", f"cycle: {' -> '.join(cycle) if cycle else 'unknown'}")); out.extend(_diag("error", "UNORDERED_MODULE", f"module {n!r} could not be ordered") for n in sorted(set(adj) - set(order)))
    return tuple(order), out
@dataclass(frozen=True)
class CompositionReport:
    """Validated module composition with deterministic digest."""
    status: str; modules: tuple[str, ...]; order: tuple[str, ...]; capabilities: tuple[str, ...]; edges: tuple[tuple[str, str], ...]; dependencies: dict[str, tuple[str, ...]]; digest: str; diagnostics: tuple[Diagnostic, ...] = ()
    @property
    def ok(self) -> bool: return self.status == "ok"
    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order), "capabilities": list(self.capabilities), "edges": [list(e) for e in self.edges],
                "dependencies": {k: list(v) for k, v in self.dependencies.items()}, "digest": self.digest, "diagnostics": [d.to_dict() for d in self.diagnostics]}
def validate_composition(descriptors: Sequence[ModuleSpec] = DESCRIPTORS, edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete module composition and graph."""
    diags = validate_registry(descriptors); diags.extend(validate_edges(edges, [d.id for d in descriptors])); cycle = _find_cycle(_adjacency(descriptors))
    if cycle is not None:
        message = f"cycle: {' -> '.join(cycle)}"
        if not any(d.code == "PACKAGE_CYCLE" and d.message == message for d in diags): diags.append(_diag("error", "PACKAGE_CYCLE", message))
    order, order_diags = topological_order(descriptors); diags.extend(item for item in order_diags if item not in diags); caps = tuple(sorted({c for d in descriptors for c in d.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport("error" if any(d.severity == "error" for d in diags) else "ok", tuple(d.id for d in descriptors), order, caps, tuple(edges),
                             {d.id: tuple(d.requires) for d in descriptors}, _composition_digest(descriptors, order, edges), tuple(diags))
def inventory(descriptors: Sequence[ModuleSpec] = DESCRIPTORS) -> dict[str, Any]:
    """Return structured module metadata, digests, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for d in descriptors:
        for cap in d.capabilities: ownership.setdefault(cap, []).append(d.id)
    for owners in ownership.values(): owners.sort()
    order, _ = topological_order(descriptors); derived = tuple((r, d.id) for d in descriptors for r in d.requires)
    return {"count": len(descriptors), "order": list(order), "composition_digest": _composition_digest(descriptors, order, derived), "system_capabilities": list(SYSTEM_CAPABILITIES),
            "capabilities": dict(sorted(ownership.items())), "modules": [{"id": d.id, "name": d.name, "type": d.module_type, "version": d.version, "contract": d.contract,
            "integrity": d.integrity, "descriptor_digest": descriptor_digest(d), "capabilities": list(d.capabilities), "inputs": list(d.inputs), "outputs": list(d.outputs),
            "guarantees": list(d.guarantees), "requires": list(d.requires)} for d in descriptors]}
# Embedded reference handlers -------------------------------------------------
def _ver(text: Any) -> tuple[int, int, int]:
    if not isinstance(text, str) or not CORE_VERSION_RE.match(text): raise HandlerError("invalid_version", f"invalid version {text!r}")
    return tuple(int(x) for x in text.split("."))
def _rng(spec: Any, subject: str = "range") -> tuple[tuple[str, tuple[int, int, int]], ...]:
    if not isinstance(spec, str): raise HandlerError("invalid_range", f"{subject} range must be a string")
    text = spec.strip()
    if text == "*": return ()
    if not text: raise HandlerError("invalid_range", f"{subject} range is empty")
    out = []
    for token in (t for t in re.split(r"[\s,]+", text) if t):
        match = RANGE_TOKEN_RE.match(token)
        if not match: raise HandlerError("invalid_range", f"invalid token {token!r}")
        op = "==" if (match.group(1) or "==") == "=" else (match.group(1) or "==")
        try: out.append((op, _ver(match.group(2))))
        except HandlerError: raise HandlerError("invalid_range", f"invalid bound in {token!r}") from None
    return tuple(out)
def _rmatch(version: tuple[int, int, int], parsed: Sequence[tuple[str, tuple[int, int, int]]]) -> bool:
    for op, bound in parsed:
        c = (version > bound) - (version < bound)
        if not {">=": c >= 0, "<=": c <= 0, ">": c > 0, "<": c < 0, "==": c == 0, "!=": c != 0}.get(op, False): return False
    return True
REFERENCE_CONTENTS = {
    "mam_summarizer/__init__.py": '"""Public surface of the summarizer package."""\n' 'from .summarize import summarize\n\n__all__ = ["summarize"]\n',
    "mam_summarizer/summarize.py": '"""Turn a list of sentences into a bounded summary."""\n\n' "MAX_SENTENCES = 3\n\n\ndef summarize(text, limit=MAX_SENTENCES):\n" '    """Return at most `limit` sentences of `text`."""\n' "    parts = [p.strip() for p in text.split('.') if p.strip()]\n" "    return '. '.join(parts[:limit]) + '.'\n",
    "mam_summarizer/py.typed": "", "CHANGELOG.md": "# Changelog\n\n## 1.4.2\n- Cap the summary at three sentences.\n"}
REFERENCE_DIGESTS = {path: _sha256(value) for path, value in REFERENCE_CONTENTS.items()}
REFERENCE_REQUIRES = {"mam-runtime": ">=1.2.0 <2.0.0", "httpx": ">=0.27.0 <1.0.0", "pydantic": ">=2.5.0 <3.0.0"}
REFERENCE_ENTRY_POINTS, REFERENCE_INSTALL_PREFIX = {"mam-summarize": "mam_summarizer.summarize:summarize"}, "/usr/lib/python3.12/site-packages"
def verify(contents: Mapping[str, str] | None = None, digests: Mapping[str, str] | None = None) -> dict[str, Any]:
    src, dec = REFERENCE_CONTENTS if contents is None else contents, REFERENCE_DIGESTS if digests is None else digests
    if not isinstance(src, Mapping) or not isinstance(dec, Mapping): raise HandlerError("invalid_manifest", "contents and digests must be mappings")
    files = []
    for path in sorted(set(src) | set(dec)):
        exp = str(dec[path]).lower() if path in dec else None; act = _sha256(src[path]) if path in src else None; ok = exp is not None and act is not None and act == exp; reason = None if ok else ("missing declared digest" if exp is None else "missing from the artifact" if act is None else "digest mismatch"); files.append({"path": path, "ok": ok, "expected": exp, "actual": act, "reason": reason})
    return {"ok": bool(files) and all(f["ok"] for f in files), "files": files}
def resolve(environment: Mapping[str, str], requires: Mapping[str, str] | None = None) -> dict[str, Any]:
    if not isinstance(environment, Mapping): raise HandlerError("invalid_environment", "environment must be a mapping")
    table, satisfied, conflicts = REFERENCE_REQUIRES if requires is None else requires, [], []
    for name in sorted(table):
        spec = table[name]
        if name not in environment: conflicts.append(f"{name} is required {spec} but is not installed"); continue
        try: ok = _rmatch(_ver(environment[name]), _rng(spec, name))
        except HandlerError as exc: conflicts.append(f"{name} {environment[name]!r} is not a valid version: {exc}"); continue
        (satisfied if ok else conflicts).append(f"{name} {environment[name]} satisfies {spec}" if ok else f"{name} {environment[name]} does not satisfy {spec}")
    return {"ok": not conflicts, "satisfied": satisfied, "conflicts": conflicts}
def describe(contents: Mapping[str, str] | None = None, digests: Mapping[str, str] | None = None, install_prefix: str = REFERENCE_INSTALL_PREFIX) -> dict[str, Any]:
    src, dec = REFERENCE_CONTENTS if contents is None else contents, REFERENCE_DIGESTS if digests is None else digests
    if not isinstance(src, Mapping) or not isinstance(dec, Mapping): raise HandlerError("invalid_manifest", "contents and digests must be mappings")
    if not isinstance(install_prefix, str) or not install_prefix.startswith("/"): raise HandlerError("invalid_prefix", "install prefix must be absolute POSIX")
    prefix = install_prefix.rstrip("/") or "/"; digest = _sha256(_canonical_json({"contents": {p: _sha256(src[p]) for p in sorted(src)}, "digests": {p: str(dec[p]).lower() for p in sorted(dec)}}))
    return {"name": "mam-summarizer", "version": "1.4.2", "install_prefix": prefix, "import_package": "mam_summarizer", "file_count": len(src), "entry_points": dict(REFERENCE_ENTRY_POINTS),
            "installs": {p: f"{prefix.rstrip('/')}/{p}" for p in sorted(src)}, "requires": dict(REFERENCE_REQUIRES), "manifest_digest": digest}
def _lp(lock: Mapping[str, Any]) -> dict[str, Any]:
    return {"schema": lock["schema"], "requires": dict(lock["requires"]), "packages": [{"name": r["name"], "version": r["version"], "checksum": r["checksum"], "requires": dict(r["requires"])} for r in lock["packages"]]}
def _ld(lock: Mapping[str, Any]) -> str: return _sha256(_canonical_json(_lp(lock)))
def freeze_lockfile(requirements: Mapping[str, str], available: Mapping[str, Sequence[str]], dependencies: Mapping[str, Any] | None = None, checksums: Mapping[str, Mapping[str, str]] | None = None) -> dict[str, Any]:
    """Resolve requirement ranges into a deterministic pinned lockfile."""
    if not isinstance(requirements, Mapping) or not requirements: raise HandlerError("empty_requirements", "at least one requirement is required")
    roots = {n: requirements[n].strip() for n in sorted(requirements)}
    for n, s in roots.items():
        if not PACKAGE_NAME_RE.match(n): raise HandlerError("invalid_name", f"invalid package name {n!r}")
        _rng(s, n)
    if not isinstance(available, Mapping): raise HandlerError("invalid_available", "available must be a mapping")
    index = {}
    for n, raw in sorted(available.items()):
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence): raise HandlerError("invalid_available", "candidates must be sequences")
        if len(set(raw)) != len(raw): raise HandlerError("duplicate_candidate", f"duplicate candidate in {n}")
        for v in raw: _ver(v)
        index[n] = sorted(set(raw), key=_ver, reverse=True)
    deps = {} if dependencies is None else dependencies; checks = {n: {v: str(c).lower() for v, c in pv.items()} for n, pv in (checksums or {}).items()}; notes, steps = [], [0]
    def search(sel, cons):
        steps[0] += 1
        if steps[0] > 10_000: raise HandlerError("resolution_limit", "resolution limit reached")
        todo = [n for n in sorted(cons) if n not in sel]
        if not todo: return dict(sel)
        name, versions = todo[0], index.get(todo[0], [])
        if not versions: notes.append(("missing_package", f"{name} has no candidates")); return None
        cand = [v for v in versions if all(_rmatch(_ver(v), p) for _, _, p in cons[name])]
        if not cand: notes.append(("no_satisfying_version", f"no version of {name} satisfies ranges")); return None
        for v in cand:
            nxt, ncons, ok = {**sel, name: v}, {k: list(x) for k, x in cons.items()}, True; raw = deps.get(name, {}); edges = raw.get(v, {}) if isinstance(raw, Mapping) and isinstance(raw.get(v, {}), Mapping) else {}
            for dep, spec in sorted(edges.items()):
                try: parsed = _rng(spec, dep)
                except HandlerError: raise HandlerError("invalid_dependency", f"bad range for {dep}") from None
                if dep in nxt:
                    if not _rmatch(_ver(nxt[dep]), parsed): notes.append(("dependency_conflict", f"conflict on {dep}")); ok = False; break
                else: ncons.setdefault(dep, []).append((f"{name}@{v}", spec, parsed))
            if ok:
                got = search(nxt, ncons)
                if got is not None: return got
        return None
    solved = search({}, {n: [(n, roots[n], _rng(roots[n], n))] for n in sorted(roots)})
    if solved is None: code, msg = notes[-1] if notes else ("resolution_failed", "no resolution exists"); raise HandlerError(code, msg)
    pkgs = []
    for n in sorted(solved):
        v = solved[n]; raw = deps.get(n, {}); edges = raw.get(v, {}) if isinstance(raw, Mapping) and isinstance(raw.get(v, {}), Mapping) else {}; rq = {d: edges[d] for d in sorted(edges)}; pkgs.append({"name": n, "version": v, "checksum": checks.get(n, {}).get(v) or _sha256(_canonical_json({"name": n, "version": v, "requires": rq})), "requires": rq})
    lock = {"schema": LOCK_SCHEMA, "requires": {n: roots[n] for n in sorted(roots)}, "packages": pkgs}; lock["digest"] = _ld(lock); return lock
def verify_lockfile(lock: Mapping[str, Any], artifacts: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(lock, Mapping) or not isinstance(artifacts, Mapping): raise HandlerError("invalid_lockfile", "lockfile and artifacts must be mappings")
    diagnostics, rows = [], lock.get("packages")
    if lock.get("schema") != LOCK_SCHEMA: diagnostics.append({"code": "invalid_schema", "message": "unsupported schema"})
    if not isinstance(rows, list) or not rows: raise HandlerError("invalid_lockfile", "lockfile contains no pinned packages")
    if lock.get("digest") != _ld(lock): diagnostics.append({"code": "lockfile_digest_mismatch", "message": "digest mismatch"})
    pinned = {f"{r['name']}=={r['version']}": r for r in rows}; matched, mismatches, untracked = [], [], []
    for key in sorted(artifacts):
        payload = artifacts[key]
        if not isinstance(payload, (str, bytes, bytearray)): raise HandlerError("invalid_artifact", "bad payload")
        if key not in pinned: untracked.append(key); continue
        actual = _sha256(payload)
        if actual == pinned[key]["checksum"]: matched.append(key)
        else: mismatches.append([pinned[key]["name"], pinned[key]["checksum"], actual])
    missing = sorted(k for k in pinned if k not in artifacts)
    return {"ok": not diagnostics and not missing and not mismatches and not untracked and bool(pinned), "checked": len(artifacts), "matched": matched, "missing": missing, "mismatches": mismatches, "untracked": untracked, "diagnostics": diagnostics}
def diff_lockfile(old: Mapping[str, Any], new: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(old, Mapping) or not isinstance(new, Mapping): raise HandlerError("invalid_lockfile", "old and new must be lockfile mappings")
    old_rows, new_rows = {r["name"]: r for r in old["packages"]}, {r["name"]: r for r in new["packages"]}; changes, counts, check_changes = [], {k: 0 for k in ("added", "removed", "upgraded", "downgraded", "unchanged")}, 0
    for name in sorted(set(old_rows) | set(new_rows)):
        before, after = old_rows.get(name), new_rows.get(name)
        if before is None or after is None: kind, changed = ("added" if before is None else "removed"), False
        elif before["version"] == after["version"]: changed = before["checksum"] != after["checksum"]; kind = "checksum_changed" if changed else "unchanged"
        else: changed = before["checksum"] != after["checksum"]; kind = "upgraded" if _ver(after["version"]) > _ver(before["version"]) else "downgraded"
        if kind in counts: counts[kind] += 1
        check_changes += int(changed); changes.append({"name": name, "kind": kind, "old_version": before["version"] if before else None, "new_version": after["version"] if after else None, "checksum_changed": changed})
    return {"changes": changes, **counts, "checksum_changed": check_changes, "requirements_changed": old.get("requires") != new.get("requires")}
def describe_lockfile(lock: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(lock, Mapping): raise HandlerError("invalid_lockfile", "lockfile must be a mapping")
    roots = dict(lock.get("requires", {})); packages = [{"name": r["name"], "version": r["version"], "checksum": r["checksum"], "direct": r["name"] in roots, "requires": sorted(r["requires"])} for r in lock["packages"]]
    return {"schema": lock["schema"], "digest": _ld(lock), "root_requirements": {n: roots[n] for n in sorted(roots)}, "package_count": len(packages), "packages": packages}
SEMVER_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$")
WILD_MAJOR_RE, WILD_MINOR_RE = re.compile(r"^(0|[1-9]\d*)\.(?:x|X|\*)$"), re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(?:x|X|\*)$")
COMPAT_TOKEN_RE, REQUIREMENT_KEYS = re.compile(r"^(>=|<=|>|<|==|=|!=)?(.+)$"), {"runtime", "language", "capabilities", "packages"}
def _sv(text: Any, subject: str = "version") -> tuple[Any, ...]:
    if not isinstance(text, str) or not SEMVER_RE.match(text): raise HandlerError("invalid_version", f"invalid SemVer version {text!r}")
    match = SEMVER_RE.match(text); pre = []
    if match.group(4):
        for ident in match.group(4).split("."):
            if ident.isdigit():
                if len(ident) > 1 and ident.startswith("0"): raise HandlerError("invalid_version", f"leading zero in pre-release {text!r}")
                pre.append((0, int(ident)))
            else: pre.append((1, ident))
    return (int(match.group(1)), int(match.group(2)), int(match.group(3))), 0 if pre else 1, tuple(pre)
def _cbounds(token: str, subject: str) -> tuple[tuple[str, tuple[Any, ...]], ...]:
    if token in ("*", "x", "X"): return ()
    match = WILD_MAJOR_RE.match(token)
    if match: m = int(match.group(1)); return ((">=", _sv(f"{m}.0.0")), ("<", _sv(f"{m + 1}.0.0")))
    match = WILD_MINOR_RE.match(token)
    if match: m, n = int(match.group(1)), int(match.group(2)); return ((">=", _sv(f"{m}.{n}.0")), ("<", _sv(f"{m}.{n + 1}.0")))
    if token[0] in "^~":
        try: base = _sv(token[1:], subject)
        except HandlerError: raise HandlerError("invalid_range", f"invalid range token {token!r}") from None
        m, n, p = base[0]; upper = (f"{m + 1}.0.0" if m > 0 else f"0.{n + 1}.0" if n > 0 else f"0.0.{p + 1}") if token[0] == "^" else f"{m}.{n + 1}.0"
        return ((">=", base), ("<", _sv(upper)))
    match = COMPAT_TOKEN_RE.match(token)
    if not match: raise HandlerError("invalid_range", f"invalid range token {token!r}")
    op = "==" if (match.group(1) or "==") == "=" else (match.group(1) or "==")
    try: return ((op, _sv(match.group(2), subject)),)
    except HandlerError: raise HandlerError("invalid_range", f"invalid range token {token!r}") from None
def _crange(spec: Any, subject: str = "range") -> tuple[tuple[tuple[str, tuple[Any, ...]], ...], ...]:
    if not isinstance(spec, str) or not spec.strip(): raise HandlerError("invalid_range", f"{subject} range must be non-empty")
    clauses = []
    for raw in spec.strip().split("||"):
        clause = raw.strip()
        if not clause: raise HandlerError("invalid_range", f"{subject} has an empty OR clause")
        bounds = [b for token in (p for p in re.split(r"[\s,]+", clause) if p) for b in _cbounds(token, subject)]; clauses.append(tuple(bounds))
    return tuple(clauses)
def _cm(version: tuple[Any, ...], clauses: Sequence[Sequence[tuple[str, tuple[Any, ...]]]]) -> bool:
    for clause in clauses:
        ok = True
        for op, bound in clause:
            c = (version > bound) - (version < bound)
            if not {">=": c >= 0, "<=": c <= 0, ">": c > 0, "<": c < 0, "==": c == 0, "!=": c != 0}.get(op, False): ok = False; break
        if ok: return True
    return False
def evaluate_range(version: str, spec: str) -> dict[str, Any]:
    key, clauses = _sv(version, "version"), _crange(spec); matched = next((i for i, c in enumerate(clauses, 1) if _cm(key, (c,))), None)
    return {"version": version, "range": spec, "satisfied": matched is not None, "matched_clause": matched, "clauses": len(clauses)}
def _slist(value: Any, label: str) -> list[str]:
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence): raise HandlerError("invalid_capability", f"{label} must be a sequence")
    if any(not isinstance(item, str) or not item.strip() for item in value): raise HandlerError("invalid_capability", f"{label} entries must be non-blank")
    return list(value)
def _smap(value: Any, label: str) -> dict[str, str]:
    if not isinstance(value, Mapping): raise HandlerError("invalid_mapping", f"{label} must be a mapping")
    if any(not isinstance(k, str) or not isinstance(v, str) or not PACKAGE_NAME_RE.match(k) for k, v in value.items()): raise HandlerError("invalid_name", f"{label} must map package names to strings")
    return dict(value)
def check_environment(requirement: Mapping[str, Any], environment: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(requirement, Mapping) or not isinstance(environment, Mapping): raise HandlerError("invalid_requirement", "requirement and environment must be mappings")
    unknown = sorted(set(requirement) - REQUIREMENT_KEYS)
    if unknown: raise HandlerError("unknown_field", f"unknown fields: {', '.join(unknown)}")
    rr, rl = requirement.get("runtime"), requirement.get("language")
    if rr is not None and (not isinstance(rr, str) or not rr.strip()): raise HandlerError("invalid_runtime", "runtime must be non-empty")
    lang_parsed = _crange(rl, "language") if rl is not None else None; rcaps = sorted(set(_slist(requirement.get("capabilities", []), "capabilities"))); rpkgs = _smap(requirement.get("packages", {}), "requirement packages"); parsed = {n: _crange(s, n) for n, s in rpkgs.items()}; er = environment.get("runtime")
    if not isinstance(er, str): raise HandlerError("invalid_environment", "environment runtime must be a string")
    lang = environment.get("language_version"); ecaps = set(_slist(environment.get("capabilities", []), "environment capabilities")); epkgs = _smap(environment.get("packages", {}), "environment packages"); ever = {n: _sv(v, n) for n, v in epkgs.items()}; diags, rok, lok = [], rr is None or rr == er, lang_parsed is None or _cm(_sv(lang, "language"), lang_parsed)
    if not rok: diags.append({"code": "runtime_mismatch", "subject": "runtime", "message": f"got runtime {er!r}"})
    if not lok: diags.append({"code": "language_mismatch", "subject": "language", "message": f"language {lang} does not satisfy {rl}"})
    missing = [c for c in rcaps if c not in ecaps]; diags.extend({"code": "missing_capability", "subject": c, "message": f"missing capability {c}"} for c in missing); satisfied, unsatisfied = [], []
    for name in sorted(rpkgs):
        spec = rpkgs[name]
        if name not in epkgs: unsatisfied.append(f"{name} is required {spec} but is not installed"); diags.append({"code": "missing_package", "subject": name, "message": f"{name} is not installed"})
        elif _cm(ever[name], parsed[name]): satisfied.append(f"{name} {epkgs[name]} satisfies {spec}")
        else: unsatisfied.append(f"{name} {epkgs[name]} does not satisfy {spec}"); diags.append({"code": "package_mismatch", "subject": name, "message": f"{name} {epkgs[name]} does not satisfy {spec}"})
    return {"ok": rok and lok and not missing and not unsatisfied, "runtime_ok": rok, "language_ok": lok, "missing_capabilities": missing, "satisfied_packages": satisfied, "unsatisfied_packages": unsatisfied, "checked_packages": len(rpkgs), "diagnostics": diags}
def _cindex(available: Any) -> dict[str, list[tuple[str, tuple[Any, ...]]]]:
    if not isinstance(available, Mapping): raise HandlerError("invalid_available", "available must be a mapping")
    out = {}
    for name in sorted(available):
        raw = available[name]
        if isinstance(raw, (str, bytes)) or not isinstance(raw, Sequence): raise HandlerError("invalid_available", f"available[{name!r}] must be a sequence")
        pairs = {}
        for item in raw:
            key = _sv(item, name)
            if item in pairs: raise HandlerError("duplicate_version", f"version {item} is listed twice")
            pairs[item] = key
        out[name] = sorted(pairs.items(), key=lambda pair: pair[1])
    return out
def _probes(entries: Sequence[tuple[str, str, Any]]) -> list[tuple[str, tuple[Any, ...]]]:
    kept = {"0.0.0": _sv("0.0.0")}
    for _, _, clauses in entries:
        for clause in clauses:
            for _, bound in clause:
                major, minor, patch = bound[0]; core = f"{major}.{minor}.{patch}"
                for text in (core, f"{major}.{minor}.{patch + 1}", f"{major}.{minor + 1}.0", f"{major + 1}.0.0", f"{core}-0"): kept.setdefault(text, _sv(text))
    return sorted(kept.items(), key=lambda pair: pair[1])
def conflict_report(graph: Mapping[str, Mapping[str, str]], available: Mapping[str, Sequence[str]] | None = None) -> dict[str, Any]:
    if not isinstance(graph, Mapping): raise HandlerError("invalid_graph", "graph must be a mapping")
    constraints = {}
    for requester in sorted(graph):
        edges = graph[requester]
        if not isinstance(edges, Mapping): raise HandlerError("invalid_graph", f"graph[{requester!r}] must be a mapping")
        for dep in sorted(edges): constraints.setdefault(dep, []).append((requester, edges[dep], _crange(edges[dep], dep)))
    index = _cindex(available) if available is not None else None; rows, conflicts, diags = [], [], []
    for dep in sorted(constraints):
        entries = constraints[dep]; candidates = index.get(dep, []) if index is not None else _probes(entries); sat = [t for t, k in candidates if all(_cm(k, p) for _, _, p in entries)]; rows.append({"package": dep, "constraints": [{"requester": r, "range": s} for r, s, _ in entries], "candidates_considered": len(candidates), "satisfying": sat, "conflict": not sat})
        if not sat:
            conflicts.append(dep); detail = "; ".join(f"{r} requires {s}" for r, s, _ in entries); code = "missing_package" if index is not None and dep not in index else "conflict"; diags.append({"code": code, "subject": dep, "message": f"no version of {dep} satisfies: {detail}"})
    return {"ok": not conflicts, "rows": rows, "conflicts": conflicts, "checked": len(constraints), "diagnostics": diags}
def upgrade_plan(current_requirements: Mapping[str, str], target_requirements: Mapping[str, str], available: Mapping[str, Sequence[str]], locked: Mapping[str, str] | None = None) -> dict[str, Any]:
    current, target = _smap(current_requirements, "current_requirements"), _smap(target_requirements, "target_requirements")
    for mapping in (current, target):
        for name, spec in mapping.items(): _crange(spec, name)
    index = _cindex(available); locked_map = _smap(locked, "locked") if locked is not None else {}
    for name, version in locked_map.items(): _sv(version, name)
    pending, target_lock, missing = [], [], []
    for name in sorted(target):
        spec = target[name]; matches = [t for t, k in index.get(name, []) if _cm(k, _crange(spec, name))]
        if not matches: missing.append(name); continue
        chosen, before = matches[-1], locked_map.get(name); target_lock.append([name, chosen])
        if before is None: pending.append((1, "add", name, None, chosen, spec))
        else:
            left, right = _sv(before, name), _sv(chosen, name); pending.append((3, "keep", name, before, chosen, spec) if left == right else (1, "upgrade", name, before, chosen, spec) if left < right else (1, "downgrade", name, before, chosen, spec))
    if missing: raise HandlerError("no_satisfying_version", "; ".join(f"{n} unsatisfied" for n in missing))
    for name in sorted(locked_map):
        if name not in target: pending.append((0, "remove", name, locked_map[name], None, None))
    pending.sort(key=lambda row: (row[0], row[2])); steps = [{"order": i, "action": a, "package": n, "from_version": b, "to_version": af, "target_range": spec} for i, (_, a, n, b, af, spec) in enumerate(pending, 1)]; counts = {a: sum(1 for s in steps if s["action"] == a) for a in ("add", "remove", "upgrade", "downgrade", "keep")}; changed = sorted(n for n in set(current) | set(target) if current.get(n) != target.get(n))
    return {"steps": steps, "target_lock": sorted(target_lock), "changed_requirements": changed, "adds": counts["add"], "removes": counts["remove"], "upgrades": counts["upgrade"], "downgrades": counts["downgrade"], "keeps": counts["keep"]}
INSTALL_USER_RE, MODE_TEXT_RE, BIN_PREFIXES = re.compile(r"^[a-z_][a-z0-9_-]{0,31}$"), re.compile(r"^[0-7]{3,4}$"), ("bin/", "sbin/")
def _rp(path: Any, role: str) -> list[tuple[str, str]]:
    if not isinstance(path, str): raise HandlerError("invalid_path", f"{role} path must be a string")
    out = []
    if not path or len(path) > 256: out.append(("invalid_path", f"{role} path length invalid"))
    if path.startswith("/") or path.endswith("/") or "\\" in path or any(p in ("", ".", "..") for p in path.split("/")): out.append(("unsafe_path", f"{role} path must be safe relative POSIX"))
    if any(ord(c) < 32 for c in path): out.append(("invalid_path", f"{role} path has control characters"))
    return out
def _prefix(prefix: Any) -> str:
    if not isinstance(prefix, str) or not prefix.startswith("/") or "\\" in prefix or any(ord(c) < 32 for c in prefix): raise HandlerError("invalid_prefix", f"invalid prefix {prefix!r}")
    parts = prefix.split("/")[1:]
    if prefix.endswith("/") and prefix != "/": parts = parts[:-1]
    if any(p in ("", ".", "..") for p in parts): raise HandlerError("invalid_prefix", f"unsafe prefix {prefix!r}")
    return "/" + "/".join(parts) if parts else "/"
def _mode(value: Any, default: int = 0o644) -> int:
    if value is None: return default
    if isinstance(value, str) and MODE_TEXT_RE.match(value): return int(value, 8)
    if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 0o777: return value
    raise HandlerError("invalid_mode", f"invalid mode {value!r}")
def plan_install(prefix: str, manifest: Mapping[str, Any], existing: Sequence[str] | Mapping[str, Any] = ()) -> dict[str, Any]:
    normalized = _prefix(prefix)
    if not isinstance(manifest, Mapping): raise HandlerError("invalid_manifest", "manifest must be a mapping")
    existing_set = set(existing.keys() if isinstance(existing, Mapping) else existing); problems = []; add = lambda c, m: problems.append((c, m)); name, version, owner, group = (manifest.get(k) for k in ("name", "version", "owner", "group"))
    if not isinstance(name, str) or not PACKAGE_NAME_RE.match(name): add("invalid_package", "invalid package name")
    if not isinstance(version, str) or not CORE_VERSION_RE.match(version): add("invalid_version", "invalid version")
    files_raw = manifest.get("files", [])
    if isinstance(files_raw, (str, bytes)) or not isinstance(files_raw, Sequence): raise HandlerError("invalid_manifest", "files must be a sequence")
    planned, sources, dests = [], set(), set()
    for entry in files_raw:
        if not isinstance(entry, Mapping): raise HandlerError("invalid_manifest", "file entries must be mappings")
        source, target = entry.get("source"), entry.get("target", entry.get("source")); sbad, tbad = _rp(source, "source"), _rp(target, "target"); problems.extend(sbad); problems.extend(tbad)
        try: mode = _mode(entry.get("mode"), 0o644)
        except HandlerError as exc: add(exc.code, str(exc)); mode = 0o644
        size, digest = entry.get("size"), entry.get("sha256")
        if size is not None and (isinstance(size, bool) or not isinstance(size, int) or size < 0): add("invalid_size", "invalid size")
        if digest is not None and (not isinstance(digest, str) or not SHA256_RE.match(digest)): add("invalid_checksum", "invalid checksum")
        if not sbad:
            if source in sources: add("duplicate_source", f"duplicate source {source}")
            sources.add(source)
        if not tbad:
            if target in dests: add("duplicate_destination", f"duplicate destination {target}")
            dests.add(target); planned.append({"source": source, "destination": target, "mode": mode, "size": size, "sha256": digest})
    if not files_raw: add("empty_files", "manifest must list at least one file")
    explicit = list(manifest.get("directories", [])); dir_set = set(explicit) | {"/".join(r["destination"].split("/")[:i]) for r in planned for i in range(1, len(r["destination"].split("/")))}
    for c in sorted({r["destination"] for r in planned} & dir_set): add("path_collision", f"{c} is both file and directory")
    for d in sorted(dir_set):
        if d in dests or d in existing_set: add("path_collision", f"{d} conflicts")
    for r in planned:
        if r["destination"] in existing_set: add("destination_exists", f"{r['destination']} exists")
    if problems:
        unique = list(dict.fromkeys(problems)); raise HandlerError(unique[0][0], "; ".join(m for _, m in unique), unique)
    files = sorted(planned, key=lambda r: r["destination"]); dirs = sorted(dir_set, key=lambda p: (p.count("/"), p)); md = _sha256(_canonical_json(dict(manifest))); rows = [{"source": r["source"], "destination": r["destination"], "mode": f"{r['mode']:04o}", "size": r["size"], "sha256": r["sha256"]} for r in files]; steps = [{"order": i, "action": "create_dir", "path": d, "mode": "0755"} for i, d in enumerate(dirs, 1)]; base = len(steps); steps.extend({"order": base + i, "action": "install_file", "path": r["destination"], "mode": r["mode"]} for i, r in enumerate(rows, 1)); payload = {"prefix": normalized, "package": name, "version": version, "owner": owner, "group": group, "manifest_digest": md, "directories": dirs, "files": rows}
    return {**payload, "steps": steps, "digest": _sha256(_canonical_json(payload))}
def verify_layout(plan: Mapping[str, Any], observed: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(plan, Mapping) or not isinstance(observed, Mapping): raise HandlerError("invalid_layout", "plan and observed must be mappings")
    expected = {r["destination"]: r for r in plan.get("files", [])}; matched, missing, unexpected, modified, mode_mismatches, diags = [], [], [], [], [], []
    for path in sorted(observed):
        attrs = observed[path]
        if path not in expected: unexpected.append(path); continue
        row, problems, mode_bad = expected[path], [], False
        if row.get("sha256") is not None and attrs.get("sha256") != row["sha256"]: problems.append(("sha256", "digest mismatch"))
        if row.get("size") is not None and attrs.get("size") is not None and attrs.get("size") != row["size"]: problems.append(("size", "size mismatch"))
        try: mode = _mode(attrs.get("mode"))
        except HandlerError: problems.append(("mode", "invalid mode"))
        else:
            if mode != int(row["mode"], 8): mode_bad = True; mode_mismatches.append([path, row["mode"], f"{mode:04o}"])
        modified.extend([[path, f, d] for f, d in problems]); diags.extend({"code": "modified_file", "severity": "error", "path": path, "message": d} for _, d in problems)
        if not problems and not mode_bad: matched.append(path)
    missing = sorted(p for p in expected if p not in observed); diags.extend({"code": "mode_mismatch", "severity": "error", "path": p, "message": "mode mismatch"} for p, _, _ in mode_mismatches); diags.extend({"code": "missing_file", "severity": "error", "path": p, "message": "missing file"} for p in missing); diags.extend({"code": "unexpected_file", "severity": "error", "path": p, "message": "unexpected"} for p in unexpected)
    return {"ok": not missing and not unexpected and not modified and not mode_mismatches and not diags, "matched": matched, "missing": missing, "unexpected": unexpected, "modified": modified, "mode_mismatches": mode_mismatches, "diagnostics": diags}
def permission_audit(plan: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(plan, Mapping): raise HandlerError("invalid_plan", "plan must be a mapping")
    findings = []
    def note(code, sev, path, msg): findings.append({"code": code, "severity": sev, "path": path, "message": msg})
    for row in plan.get("files", []):
        m, p = int(row["mode"], 8), row["destination"]
        for bad, code, sev, msg in ((m & 0o7000, "special_bits", "error", "special bits"), (m & 0o022, "insecure_mode", "error", "group/world write"), (m not in (0o644, 0o755), "nonstandard_mode", "error", "nonstandard"), (m == 0o755 and not p.startswith(BIN_PREFIXES), "executable_outside_bin", "warning", "outside bin"), (p.startswith(BIN_PREFIXES) and m != 0o755, "non_executable_in_bin", "warning", "not executable")):
            if bad: note(code, sev, p, msg)
    owner, group, prefix = plan.get("owner"), plan.get("group"), plan.get("prefix", "")
    if owner is not None and group is None: note("group_not_specified", "warning", prefix, "no group")
    if group is not None and owner is None: note("owner_not_specified", "error", prefix, "no owner")
    if owner == "root" and group not in (None, "root"): note("non_root_group_with_root", "warning", prefix, "group mismatch")
    findings.sort(key=lambda item: (item["path"], item["code"])); return {"ok": not any(f["severity"] == "error" for f in findings), "expected_owner": owner or "current-user", "expected_group": group or "current-group", "checked": len(plan.get("files", [])), "findings": findings}
def rollback_plan(plan: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(plan, Mapping): raise HandlerError("invalid_plan", "plan must be a mapping")
    steps = [{"order": i, "action": "remove_file", "path": r["destination"]} for i, r in enumerate(sorted(plan.get("files", []), key=lambda x: x["destination"], reverse=True), 1)]
    for directory in reversed(plan.get("directories", [])): steps.append({"order": len(steps) + 1, "action": "remove_dir", "path": directory})
    return {"package": plan.get("package"), "version": plan.get("version"), "prefix": plan.get("prefix"), "plan_digest": plan.get("digest"), "file_count": len(plan.get("files", [])), "directory_count": len(plan.get("directories", [])), "steps": steps}
PUBLISH_VERSION_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$")
def _ppath(path: Any) -> list[tuple[str, str, str]]:
    if not isinstance(path, str): raise HandlerError("invalid_path", "artifact path must be a string")
    if not path: return [("invalid_path", "", "empty artifact path")]
    out = []
    if len(path) > 256: out.append(("invalid_path", path, "path too long"))
    if path.startswith(("/", "\\")) or "\\" in path or path.endswith("/") or any(p in ("", ".", "..") for p in path.split("/")): out.append(("unsafe_path", path, "path must be safe relative POSIX file"))
    if any(ord(c) < 32 for c in path): out.append(("invalid_path", path, "control characters"))
    return out
def _pconflicts(paths: Sequence[str]) -> list[tuple[str, str]]:
    known, found = set(paths), set()
    for path in sorted(known):
        parts = path.split("/")
        for i in range(1, len(parts)):
            ancestor = "/".join(parts[:i])
            if ancestor in known: found.add((ancestor, path))
    return sorted(found)
def compute_checksums(files: Mapping[str, str | bytes | bytearray]) -> list[dict[str, Any]]:
    """Hash every file payload and return records sorted by path."""
    if not isinstance(files, Mapping) or not files: raise HandlerError("empty_files", "at least one file is required")
    problems, rows = [], []
    for path in sorted(files):
        problems.extend(_ppath(path)); payload = files[path]
        if not isinstance(payload, (str, bytes, bytearray)): raise HandlerError("invalid_payload", f"payload for {path!r} must be str or bytes")
        data = payload.encode("utf-8") if isinstance(payload, str) else bytes(payload); rows.append({"path": path, "size": len(data), "sha256": _sha256(data)})
    for left, right in _pconflicts([r["path"] for r in rows]): problems.append(("path_conflict", right, f"{right} collides with {left}"))
    if problems: raise HandlerError(problems[0][0], "; ".join(m for _, _, m in problems), [(c, m) for c, _, m in problems])
    return rows
def validate_artifacts(artifacts: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """Validate artifact rows for paths, sizes, checksums, duplicates, and collisions."""
    if isinstance(artifacts, (str, bytes)) or not isinstance(artifacts, Sequence): raise HandlerError("invalid_artifacts", "artifacts must be a sequence")
    diagnostics, rows = [], []
    for item in artifacts:
        if not isinstance(item, Mapping): raise HandlerError("invalid_artifacts", "artifact entries must be mappings")
        if set(item) != {"path", "size", "sha256"}: diagnostics.append({"code": "invalid_artifact", "path": "", "message": "wrong artifact keys"}); continue
        path, size, digest = item["path"], item["size"], item["sha256"]; diagnostics.extend({"code": c, "path": p, "message": m} for c, p, m in _ppath(path)); valid = isinstance(size, int) and not isinstance(size, bool) and size >= 0
        if not valid: diagnostics.append({"code": "invalid_size", "path": path, "message": "invalid size"})
        if not isinstance(digest, str) or not SHA256_RE.match(digest): diagnostics.append({"code": "invalid_checksum", "path": path, "message": "invalid sha256"})
        rows.append({"path": path, "size": size if valid else 0, "sha256": digest})
    counts = {}
    for row in rows: counts[row["path"]] = counts.get(row["path"], 0) + 1
    duplicates = sorted(p for p, c in counts.items() if c > 1); diagnostics.extend({"code": "duplicate_path", "path": p, "message": "duplicate path"} for p in duplicates); conflicts = _pconflicts([r["path"] for r in rows]); diagnostics.extend({"code": "path_conflict", "path": right, "message": f"{right} collides with {left}"} for left, right in conflicts); diagnostics.sort(key=lambda d: (d["code"], d["path"], d["message"]))
    return {"ok": not diagnostics, "count": len(rows), "total_bytes": sum(r["size"] for r in rows), "duplicates": duplicates, "conflicts": [list(p) for p in conflicts], "diagnostics": diagnostics}
def _psemver(version: Any) -> re.Match[str]:
    if not isinstance(version, str) or not PUBLISH_VERSION_RE.match(version): raise HandlerError("invalid_version", f"invalid semver {version!r}")
    return PUBLISH_VERSION_RE.match(version)
def _pchannel(channel: Any, version: str) -> str:
    if not isinstance(channel, str) or channel not in CHANNEL_ORDER: raise HandlerError("invalid_channel", f"unknown channel {channel!r}")
    prerelease = bool(_psemver(version).group(4))
    if (channel == "stable" and prerelease) or (channel == "beta" and not prerelease): raise HandlerError("channel_mismatch", f"channel {channel} incompatible with {version}")
    return channel
def _ppayload(manifest: Mapping[str, Any]) -> dict[str, Any]:
    return {"schema": manifest.get("schema", PUBLISH_SCHEMA), "package": manifest.get("package"), "version": manifest.get("version"), "channel": manifest.get("channel"), "tag": manifest.get("tag"), "artifacts": manifest.get("artifacts", [])}
def build_manifest(package: str, version: str, files: Mapping[str, str | bytes | bytearray], channel: str = "stable", tag: str | None = None) -> dict[str, Any]:
    if not isinstance(package, str) or not PACKAGE_NAME_RE.match(package): raise HandlerError("invalid_package", f"invalid package name {package!r}")
    _psemver(version); resolved_channel, resolved_tag = _pchannel(channel, version), f"v{version}"
    if tag is not None and tag != resolved_tag: raise HandlerError("invalid_tag", f"tag must be {resolved_tag!r}")
    records = compute_checksums(files); report = validate_artifacts(records)
    if not report["ok"]: raise HandlerError(report["diagnostics"][0]["code"], "; ".join(d["message"] for d in report["diagnostics"]), [(d["code"], d["message"]) for d in report["diagnostics"]])
    manifest = {"schema": PUBLISH_SCHEMA, "package": package, "version": version, "channel": resolved_channel, "tag": resolved_tag, "artifacts": records}; manifest["digest"] = _sha256(_canonical_json(_ppayload(manifest))); return manifest
def release_plan(manifest: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(manifest, Mapping): raise HandlerError("invalid_manifest", "manifest must be a mapping")
    diagnostics, package, version, artifacts = [], manifest.get("package"), manifest.get("version"), manifest.get("artifacts", []); report = {"diagnostics": [], "total_bytes": 0}
    try:
        if not isinstance(package, str) or not PACKAGE_NAME_RE.match(package): raise HandlerError("invalid_package", "invalid package")
        _psemver(version); _pchannel(manifest.get("channel"), version)
        if manifest.get("tag") != f"v{version}": raise HandlerError("invalid_tag", "tag mismatch")
        report = validate_artifacts(artifacts); paths = [r.get("path", "") if isinstance(r, Mapping) else "" for r in artifacts]
        if paths != sorted(set(paths)): diagnostics.append({"code": "unsorted_artifacts", "path": "", "message": "artifacts not sorted"})
    except (HandlerError, TypeError) as exc: diagnostics.append({"code": getattr(exc, "code", "invalid_manifest"), "path": "", "message": str(exc)})
    diagnostics.extend(report["diagnostics"]); digest = _sha256(_canonical_json(_ppayload(manifest)))
    if manifest.get("digest") != digest: diagnostics.append({"code": "manifest_digest_mismatch", "path": "", "message": "digest mismatch"})
    if diagnostics:
        return {"package": package or "", "version": version or "", "tag": manifest.get("tag", ""), "channel": manifest.get("channel", ""), "manifest_digest": manifest.get("digest", ""), "artifact_count": len(artifacts), "total_bytes": report.get("total_bytes", 0), "channel_order": list(CHANNEL_ORDER), "steps": [], "blocked": True, "diagnostics": list({(d["code"], d["path"], d["message"]): d for d in diagnostics}.values())}
    steps = [{"order": 1, "action": "verify_manifest", "detail": f"verify manifest digest {digest}"}, {"order": 2, "action": "channel_gate", "detail": f"route {package} {version} to {manifest['channel']} (order {CHANNEL_ORDER.index(manifest['channel']) + 1})"}]; base = len(steps); steps.extend({"order": base + i, "action": "stage_artifact", "detail": f"stage {r['path']} ({r['size']} bytes, sha256 {r['sha256']})"} for i, r in enumerate(artifacts, 1)); steps.append({"order": len(steps) + 1, "action": "publish_simulated", "detail": f"publish {manifest['tag']} to {manifest['channel']}; no network call is made"}); steps.append({"order": len(steps) + 1, "action": "verify_checksums", "detail": f"recompute sha256 for {len(artifacts)} staged artifacts"})
    return {"package": package, "version": version, "tag": manifest["tag"], "channel": manifest["channel"], "manifest_digest": digest, "artifact_count": len(artifacts), "total_bytes": report.get("total_bytes", 0), "channel_order": list(CHANNEL_ORDER), "steps": steps, "blocked": False, "diagnostics": []}
# Lifecycle demo orchestration ------------------------------------------------
LOCK_ARTIFACTS = {"mam-summarizer==1.3.0": "mam-summarizer-1.3.0", "mam-summarizer==1.4.2": "mam-summarizer-1.4.2", "mam-runtime==1.5.0": "mam-runtime-1.5.0", "httpx==0.27.2": "httpx-0.27.2", "pydantic==2.6.1": "pydantic-2.6.1"}
LOCK_AVAILABLE = {"mam-summarizer": ["1.3.0", "1.4.2", "2.0.0"], "mam-runtime": ["1.2.0", "1.5.0", "2.0.0"], "httpx": ["0.27.2", "1.0.0"], "pydantic": ["2.5.0", "2.6.1", "3.0.0"]}
LOCK_DEPS = {"mam-summarizer": {v: {"mam-runtime": ">=1.2.0 <2.0.0", "httpx": ">=0.27.0 <1.0.0", "pydantic": ">=2.5.0 <3.0.0"} for v in ("1.3.0", "1.4.2")}}
LOCK_OLD = {"mam-summarizer": ">=1.3.0 <1.4.0"}; LOCK_NEW = {"mam-summarizer": ">=1.4.0 <2.0.0", "mam-runtime": ">=1.2.0 <2.0.0", "httpx": ">=0.27.0 <1.0.0", "pydantic": ">=2.5.0 <3.0.0"}
def _lock_checksums() -> dict[str, dict[str, str]]:
    out: dict[str, dict[str, str]] = {}
    for key, payload in LOCK_ARTIFACTS.items(): name, version = key.split("==", 1); out.setdefault(name, {})[version] = _sha256(payload)
    return out
def _trace(trace: list[dict[str, Any]], module: str, capability: str, ok: bool, detail: str) -> None:
    trace.append({"module": module, "capability": capability, "ok": ok, "detail": detail})
def _manifest_stage(env: Mapping[str, str], trace: list[dict[str, Any]]) -> dict[str, Any]:
    verification, resolution, layout = verify(REFERENCE_CONTENTS, REFERENCE_DIGESTS), resolve(env), describe(REFERENCE_CONTENTS, REFERENCE_DIGESTS); _trace(trace, "example-package", "verify", verification["ok"], f"{sum(1 for f in verification['files'] if f['ok'])}/{len(verification['files'])} files matched"); _trace(trace, "example-package", "resolve", resolution["ok"], f"{len(resolution['satisfied'])} satisfied, {len(resolution['conflicts'])} conflicts"); layout_ok = layout["file_count"] == len(REFERENCE_CONTENTS); _trace(trace, "example-package", "describe", layout_ok, f"{layout['file_count']} files install under {layout['install_prefix']}"); diags = [{"severity": "error", "code": "manifest_resolution_conflict", "module": "example-package", "message": c} for c in resolution["conflicts"]]
    if not verification["ok"]: diags.append({"severity": "error", "code": "manifest_verification_failed", "module": "example-package", "message": "digest verification failed"})
    return {"ok": verification["ok"] and resolution["ok"] and layout_ok, "verification": verification, "resolution": resolution, "layout": layout, "diagnostics": diags}
def _lockfile_stage(trace: list[dict[str, Any]]) -> dict[str, Any]:
    checksums = _lock_checksums(); baseline = freeze_lockfile(LOCK_OLD, LOCK_AVAILABLE, LOCK_DEPS, checksums); lock = freeze_lockfile(LOCK_NEW, LOCK_AVAILABLE, LOCK_DEPS, checksums); artifacts = {f"{r['name']}=={r['version']}": LOCK_ARTIFACTS[f"{r['name']}=={r['version']}"] for r in lock["packages"]}; verification, description, diff = verify_lockfile(lock, artifacts), describe_lockfile(lock), diff_lockfile(baseline, lock); _trace(trace, "example-lockfile", "freeze_lockfile", True, f"pinned {len(lock['packages'])} packages"); _trace(trace, "example-lockfile", "verify_lockfile", verification["ok"], f"{len(verification['matched'])} matched, {len(verification['mismatches'])} mismatches"); _trace(trace, "example-lockfile", "diff_lockfile", True, f"{diff['upgraded']} upgraded, {diff['added']} added, {diff['removed']} removed"); _trace(trace, "example-lockfile", "describe_lockfile", True, f"{description['package_count']} packages, digest {description['digest'][:12]}")
    diags = [{"severity": "error", "code": d["code"], "module": "example-lockfile", "message": d["message"]} for d in verification["diagnostics"]]; diags.extend({"severity": "error", "code": "missing_artifact", "module": "example-lockfile", "message": f"missing {k}"} for k in verification["missing"]); diags.extend({"severity": "error", "code": "artifact_mismatch", "module": "example-lockfile", "message": f"mismatch {n}"} for n, _, _ in verification["mismatches"]); diags.extend({"severity": "error", "code": "untracked_artifact", "module": "example-lockfile", "message": f"untracked {k}"} for k in verification["untracked"])
    return {"ok": verification["ok"] and description["package_count"] == len(lock["packages"]), "baseline": baseline, "lockfile": lock, "verification": verification, "description": description, "diff": diff, "diagnostics": diags}
def _compat_stage(env: Mapping[str, str], trace: list[dict[str, Any]]) -> dict[str, Any]:
    range_result = evaluate_range("1.4.2", ">=1.4.0 <2.0.0 || ^1.2.0"); requirement = {"runtime": "python", "language": ">=3.12.0 <4.0.0", "capabilities": ["hashlib.sha256", "filesystem.read"], "packages": dict(REFERENCE_REQUIRES)}; env_doc = {"runtime": "python", "language_version": "3.12.4", "capabilities": ["filesystem.read", "hashlib.sha256"], "packages": dict(env)}; env_report = check_environment(requirement, env_doc); matrix = conflict_report({"app": {"lib": ">=1.0.0 <2.0.0"}, "plugin": {"lib": ">=1.4.0 <2.0.0"}}, {"lib": ["1.0.0", "1.5.0", "2.0.0"]}); upgrade = upgrade_plan({"app": ">=1.0.0 <2.0.0", "lib": ">=1.0.0"}, {"app": ">=2.0.0", "lib": ">=1.5.0 <2.0.0", "cli": ">=1.0.0"}, {"app": ["1.0.0", "2.0.0"], "lib": ["1.0.0", "1.5.0"], "cli": ["1.2.0"]}, {"app": "1.0.0", "lib": "1.0.0"})
    _trace(trace, "example-package-compat", "evaluate_range", range_result["satisfied"], f"matched clause {range_result['matched_clause']} of {range_result['clauses']}"); _trace(trace, "example-package-compat", "check_environment", env_report["ok"], f"{len(env_report['satisfied_packages'])} satisfied, {len(env_report['unsatisfied_packages'])} unsatisfied"); _trace(trace, "example-package-compat", "conflict_report", matrix["ok"], f"{matrix['checked']} dependencies, {len(matrix['conflicts'])} conflicts"); _trace(trace, "example-package-compat", "upgrade_plan", bool(upgrade["steps"]), f"{upgrade['removes']} removals, {upgrade['upgrades']} upgrades, {upgrade['adds']} additions"); diags = [{"severity": "error", "code": d["code"], "module": "example-package-compat", "message": f"{d['subject']}: {d['message']}"} for d in env_report["diagnostics"]]
    if not range_result["satisfied"]: diags.append({"severity": "error", "code": "range_not_satisfied", "module": "example-package-compat", "message": f"1.4.2 does not satisfy {range_result['range']}"})
    diags.extend({"severity": "error", "code": d["code"], "module": "example-package-compat", "message": f"{d['subject']}: {d['message']}"} for d in matrix["diagnostics"])
    return {"ok": range_result["satisfied"] and env_report["ok"] and matrix["ok"] and bool(upgrade["steps"]), "range": range_result, "environment": env_report, "conflicts": matrix, "upgrade": upgrade, "diagnostics": diags}
def _installer_stage(prefix: str, trace: list[dict[str, Any]]) -> dict[str, Any]:
    files = [{"source": p, "mode": "0644", "size": len(REFERENCE_CONTENTS[p].encode("utf-8")), "sha256": REFERENCE_DIGESTS[p]} for p in sorted(REFERENCE_CONTENTS)]; plan = plan_install(prefix, {"name": "mam-summarizer", "version": "1.4.2", "owner": "root", "group": "root", "files": files}); observed = {r["destination"]: {"mode": r["mode"], "size": r["size"], "sha256": r["sha256"]} for r in plan["files"]}; layout, audit, rollback = verify_layout(plan, observed), permission_audit(plan), rollback_plan(plan); _trace(trace, "example-package-installer", "plan_install", True, f"{len(plan['files'])} files, {len(plan['directories'])} directories under {plan['prefix']}"); _trace(trace, "example-package-installer", "verify_layout", layout["ok"], f"{len(layout['matched'])} matched files")
    _trace(trace, "example-package-installer", "permission_audit", audit["ok"], f"{len(audit['findings'])} findings"); _trace(trace, "example-package-installer", "rollback_plan", True, f"{len(rollback['steps'])} ordered removal steps"); diags = [{"severity": "error", "code": d["code"], "module": "example-package-installer", "message": d["message"]} for d in layout["diagnostics"]]; diags.extend({"severity": f["severity"], "code": f["code"], "module": "example-package-installer", "message": f"{f['path']}: {f['message']}"} for f in audit["findings"])
    return {"ok": layout["ok"] and audit["ok"], "plan": plan, "layout": layout, "audit": audit, "rollback": rollback, "diagnostics": diags}
def _publisher_stage(channel: str, trace: list[dict[str, Any]]) -> dict[str, Any]:
    records = compute_checksums(REFERENCE_CONTENTS); report = validate_artifacts(records); manifest = build_manifest("mam-summarizer", "1.4.2", REFERENCE_CONTENTS, channel=channel); plan = release_plan(manifest); _trace(trace, "example-package-publisher", "compute_checksums", True, f"{len(records)} records in path order"); _trace(trace, "example-package-publisher", "validate_artifacts", report["ok"], f"{report['count']} artifacts, {report['total_bytes']} bytes"); _trace(trace, "example-package-publisher", "build_manifest", True, f"{manifest['package']} {manifest['tag']} digest {manifest['digest'][:12]}"); _trace(trace, "example-package-publisher", "release_plan", not plan["blocked"], f"{len(plan['steps'])} ordered release steps")
    diags = [{"severity": "error", "code": d["code"], "module": "example-package-publisher", "message": f"{d['path']}: {d['message']}"} for d in report["diagnostics"]]; diags.extend({"severity": "error", "code": d["code"], "module": "example-package-publisher", "message": f"{d['path']}: {d['message']}"} for d in plan["diagnostics"])
    return {"ok": report["ok"] and not plan["blocked"], "checksums": records, "artifact_report": report, "manifest": manifest, "release_plan": plan, "diagnostics": diags}
def simulate_package_lifecycle(environment: Mapping[str, str] | None = None, install_prefix: str = DEFAULT_INSTALL_PREFIX, channel: str = "stable") -> dict[str, Any]:
    """Run one deterministic lifecycle across all five module reference handlers."""
    env = dict(DEFAULT_ENVIRONMENT if environment is None else environment); trace, stages, diagnostics, errors = [], {}, [], []; runners = (("example-package", lambda: _manifest_stage(env, trace)), ("example-lockfile", lambda: _lockfile_stage(trace)), ("example-package-compat", lambda: _compat_stage(env, trace)), ("example-package-installer", lambda: _installer_stage(install_prefix, trace)), ("example-package-publisher", lambda: _publisher_stage(channel, trace)))
    for module_id, runner in runners:
        try: stage = runner()
        except (HandlerError, TypeError, ValueError) as exc:
            code = getattr(exc, "code", "handler_error"); details = getattr(exc, "details", ((code, str(exc)),)); stage = {"ok": False, "diagnostics": [{"severity": "error", "code": c, "module": module_id, "message": m} for c, m in details]}; _trace(trace, module_id, "error", False, f"{code}: {exc}")
        stages[module_id] = stage
        for item in stage.get("diagnostics", []):
            diagnostics.append(item)
            if item["severity"] == "error": errors.append(f"{module_id}: {item['code']}: {item['message']}")
        if not stage.get("ok") and not stage.get("diagnostics"): diagnostics.append({"severity": "error", "code": "stage_failed", "module": module_id, "message": "lifecycle stage failed"}); errors.append(f"{module_id}: stage_failed: lifecycle stage failed")
    return {"ok": not errors, "stages": stages, "trace": [{"step": i, **item} for i, item in enumerate(trace, 1)], "diagnostics": diagnostics, "errors": errors}
def _invalid_payload(result: dict[str, Any], errors: list[str], message: str) -> dict[str, Any]:
    result.update({"status": "error", "reason": "invalid payload", "trace": [], "errors": errors + [f"INVALID_PAYLOAD: {message}"]}); return result
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition(); errors = [d.format() for d in report.diagnostics if d.severity == "error"]; result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules), "order": list(report.order), "capabilities": list(report.capabilities), "edges": [list(e) for e in report.edges], "dependencies": {k: list(v) for k, v in report.dependencies.items()}, "diagnostics": [d.to_dict() for d in report.diagnostics], "errors": errors, "warnings": [d.format() for d in report.diagnostics if d.severity == "warning"], "composition_digest": report.digest, "inventory": inventory(), "trace": []}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): return result
    if payload is not None and not isinstance(payload, Mapping): return _invalid_payload(result, errors, "payload must be an object")
    options = dict(payload or {})
    if any(not isinstance(k, str) for k in options): return _invalid_payload(result, errors, "payload keys must be strings")
    unknown = sorted(set(options) - {"environment", "install_prefix", "channel"})
    if unknown: return _invalid_payload(result, errors, f"unknown keys {', '.join(unknown)}")
    environment, install_prefix, channel = options.get("environment", DEFAULT_ENVIRONMENT), options.get("install_prefix", DEFAULT_INSTALL_PREFIX), options.get("channel", "stable")
    if not isinstance(environment, Mapping) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in environment.items()): return _invalid_payload(result, errors, "environment must map names to version strings")
    if not isinstance(install_prefix, str): return _invalid_payload(result, errors, "install_prefix must be a string")
    if not isinstance(channel, str) or channel not in CHANNEL_ORDER: return _invalid_payload(result, errors, f"channel must be one of {', '.join(CHANNEL_ORDER)}")
    lifecycle = simulate_package_lifecycle(dict(environment), install_prefix, channel); result["result"], result["trace"] = lifecycle, lifecycle["trace"]
    if not lifecycle["ok"]: result["status"], result["reason"], result["errors"] = "error", "package lifecycle failed", errors + lifecycle["errors"]
    return result
```
## Tests
### Input
```yaml
mode: demo
environment: {mam-runtime: 1.5.0, httpx: 0.27.2, pydantic: 2.6.1}
install_prefix: /opt/mam
channel: stable
```
### Expected
```yaml
status: ok
module_count: 5
trace_steps: 19
upgraded_packages: 1
```
```python
def _spec(mid, caps, requires=(), **kw):
    base = ModuleSpec(mid, mid.title(), "2.0.0", "contract", "integrity", tuple(caps), ("in",), ("out",), ("guarantee",), requires=tuple(requires)); return replace(base, **kw) if kw else base
def _fails(call, code=None):
    try: call()
    except (HandlerError, SystemError) as exc:
        if code is not None: assert exc.code == code
        return
    raise AssertionError("expected failure")
def test_composition():
    r = validate_composition(); assert r.ok and r.modules == MODULES and r.order == MODULES and r.edges == EDGES and r.dependencies == {d.id: d.requires for d in DESCRIPTORS}; assert r.digest == validate_composition().digest and len(r.digest) == 64 and len(CAPABILITIES) == len(set(CAPABILITIES)) == 23 and len(MODULE_CAPABILITIES) == 19; ds = [descriptor_digest(d) for d in DESCRIPTORS]; assert all(len(x) == 64 for x in ds) and len(set(ds)) == 5 and descriptor_digest(DESCRIPTORS[0]) != descriptor_digest(replace(DESCRIPTORS[0], contract="x"))
def test_validation_errors():
    codes = lambda specs: {d.code for d in validate_registry(specs)}; assert "DUPLICATE_MODULE_ID" in codes(DESCRIPTORS + (DESCRIPTORS[0],)) and "CAPABILITY_CONFLICT" in codes(DESCRIPTORS + (_spec("extra", ("verify",)),)); assert "CAPABILITY_CONFLICT" in codes((_spec("a", ("compose",)),)) and "EMPTY_MODULE_ID" in codes((replace(DESCRIPTORS[0], id=""),)); broken = _spec("broken", ("u",), name="", version="2.0", contract="", integrity="", inputs=(), outputs=(), guarantees=("g", "g")); assert {"EMPTY_MODULE_NAME", "INVALID_MODULE_VERSION", "EMPTY_CONTRACT", "EMPTY_INTEGRITY", "EMPTY_INPUTS", "EMPTY_OUTPUTS", "DUPLICATE_GUARANTEE"} <= codes((broken,)); assert "DUPLICATE_LOCAL_CAPABILITY" in codes((_spec("x", ("c", "c")),)) and {"UNKNOWN_REQUIREMENT", "SELF_REQUIREMENT", "DUPLICATE_REQUIREMENT"} <= codes((_spec("y", ("a",), ("missing", "y", "missing")),))
def test_graph_errors():
    edges = (("a", "a"), ("a", "b"), ("a", "b"), ("x", "a"), ("a", "y")); assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE", "DANGLING_EDGE_TARGET"} <= {d.code for d in validate_edges(edges, ("a", "b"))}; a, b = _spec("a", ("a_cap",), ("b",)), _spec("b", ("b_cap",), ("a",)); order, diags = topological_order((a, b)); assert order == () and {"PACKAGE_CYCLE", "UNORDERED_MODULE"} <= {d.code for d in diags}; report = validate_composition((a, b), (("a", "missing"),)); assert not report.ok and {"DANGLING_EDGE_TARGET", "PACKAGE_CYCLE"} <= {d.code for d in report.diagnostics}; chain = (_spec("first", ("c1",)), _spec("second", ("c2",), ("first",)), _spec("third", ("c3",), ("first", "second"))); assert topological_order(chain) == (("first", "second", "third"), [])
def test_modes():
    v = run_system("validate"); inv = v["inventory"]; assert v["status"] == "ok" and v["mode"] == "validate" and v["order"] == list(MODULES) and v["trace"] == [] and v["errors"] == []; owners = {"resolve": "example-package", "freeze_lockfile": "example-lockfile", "check_environment": "example-package-compat", "plan_install": "example-package-installer", "build_manifest": "example-package-publisher"}; assert inv["count"] == 5 and inv["order"] == list(MODULES) and all(inv["capabilities"][c] == [o] for c, o in owners.items()) and all(len(m["descriptor_digest"]) == 64 for m in inv["modules"]); assert run_system("inventory")["inventory"] == inv and run_system("validate") == v
def test_demo_manifest_lockfile():
    result = run_system("demo"); stages = result["result"]["stages"]; trace = result["trace"]; assert result["status"] == "ok" and result["errors"] == [] and result["warnings"] == [] and result == run_system("demo"); assert list(stages) == list(MODULES) and all(s["ok"] for s in stages.values()) and [x["step"] for x in trace] == list(range(1, 20)) and all(x["ok"] for x in trace) and len({(x["module"], x["capability"]) for x in trace}) == 19; positions = [min(i for i, x in enumerate(trace) if x["module"] == m) for m in MODULES]; assert positions == sorted(positions); manifest, lock = stages["example-package"], stages["example-lockfile"]; assert manifest["verification"]["ok"] and manifest["resolution"]["ok"] and manifest["layout"]["file_count"] == 4
    assert REFERENCE_DIGESTS == {"mam_summarizer/__init__.py": "919e7311c362dcfed4df230857d1570ab702cb218606ba39e71d6fd873c216e3", "mam_summarizer/summarize.py": "e69628bbf14b1ab219cec29f615a1b1babe645bd435d8bc5a5b1b66d3726e16d", "mam_summarizer/py.typed": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "CHANGELOG.md": "2e5f28b033067f0d46284f7ef567d4c2a9a8164700a6d577062cd604f656e082"}; rows = {r["name"]: r for r in lock["lockfile"]["packages"]}; assert rows["mam-summarizer"]["version"] == "1.4.2" and rows["mam-runtime"]["version"] == "1.5.0" and lock["verification"]["ok"] and lock["description"]["package_count"] == 4 and lock["diff"]["upgraded"] == 1 and lock["diff"]["requirements_changed"]
def test_demo_install_publish():
    s = run_system("demo")["result"]["stages"]; compat = s["example-package-compat"]; assert compat["range"]["satisfied"] and compat["range"]["matched_clause"] == 1 and compat["environment"]["ok"] and compat["conflicts"]["ok"] and compat["upgrade"]["upgrades"] == 2 and compat["upgrade"]["adds"] == 1; assert [(x["order"], x["action"], x["package"]) for x in compat["upgrade"]["steps"]] == [(1, "upgrade", "app"), (2, "add", "cli"), (3, "upgrade", "lib")]; ins, plan = s["example-package-installer"], s["example-package-installer"]["plan"]; assert plan["prefix"] == "/opt/mam" and plan["directories"] == ["mam_summarizer"] and [r["destination"] for r in plan["files"]] == sorted(REFERENCE_CONTENTS)
    assert [x["action"] for x in plan["steps"]] == ["create_dir"] + ["install_file"] * 4 and ins["layout"]["ok"] and ins["audit"]["ok"] and ins["audit"]["findings"] == [] and ins["rollback"]["plan_digest"] == plan["digest"] and [x["action"] for x in ins["rollback"]["steps"]] == ["remove_file"] * 4 + ["remove_dir"]; pub = s["example-package-publisher"]; report, release = pub["artifact_report"], pub["release_plan"]; assert report["ok"] and report["count"] == 4 and report["total_bytes"] == sum(len(v.encode("utf-8")) for v in REFERENCE_CONTENTS.values()) and pub["manifest"]["tag"] == "v1.4.2" and len(pub["manifest"]["digest"]) == 64; assert not release["blocked"] and [x["order"] for x in release["steps"]] == list(range(1, 9)) and [x["action"] for x in release["steps"]] == ["verify_manifest", "channel_gate"] + ["stage_artifact"] * 4 + ["publish_simulated", "verify_checksums"] and "no network call" in release["steps"][6]["detail"]
def test_handlers():
    tampered = {**REFERENCE_CONTENTS, "mam_summarizer/py.typed": "# x\n"}; bad = [f for f in verify(tampered, REFERENCE_DIGESTS)["files"] if not f["ok"]]; assert [f["path"] for f in bad] == ["mam_summarizer/py.typed"] and bad[0]["reason"] == "digest mismatch"; partial = {k: v for k, v in REFERENCE_CONTENTS.items() if k != "CHANGELOG.md"}; assert any(f["reason"] == "missing from the artifact" for f in verify(partial, REFERENCE_DIGESTS)["files"]); assert resolve({"mam-runtime": "2.0.0", "httpx": "0.27.2", "pydantic": "2.6.1"})["conflicts"] == ["mam-runtime 2.0.0 does not satisfy >=1.2.0 <2.0.0"] and not resolve({"mam-runtime": "1.5.0"})["ok"]
    for version, spec in (("1.2", "*"), ("1.0.0", ">=1.0.0 ||")): _fails(lambda version=version, spec=spec: evaluate_range(version, spec))
    assert evaluate_range("1.9.9", "^1.2.3")["satisfied"] and not evaluate_range("2.0.0", "^1.2.3")["satisfied"] and evaluate_range("1.2.7", "1.2.*")["satisfied"] and evaluate_range("1.2.3", ">=2.0.0 || >=1.0.0 <1.5.0")["matched_clause"] == 2; env = check_environment({"runtime": "python", "language": ">=3.12.0 <4.0.0", "capabilities": ["hashlib.sha256", "filesystem.read"], "packages": {"mam-runtime": ">=1.2.0 <2.0.0"}}, {"runtime": "node", "language_version": "3.11.9", "capabilities": ["hashlib.sha256"], "packages": {"mam-runtime": "2.0.0"}}); assert not env["ok"] and env["missing_capabilities"] == ["filesystem.read"] and {"runtime_mismatch", "language_mismatch", "missing_capability", "package_mismatch"} <= {d["code"] for d in env["diagnostics"]}; clash = conflict_report({"app": {"lib": ">=1.0.0 <1.5.0"}, "plugin": {"lib": ">=1.5.0"}}, {"lib": ["1.0.0", "1.5.0"]}); assert not clash["ok"] and clash["conflicts"] == ["lib"]
    _fails(lambda: upgrade_plan({"app": "*"}, {"app": ">=9.0.0"}, {"app": ["1.0.0"]}), "no_satisfying_version")
    for manifest, code in (({"name": "mam-summarizer", "version": "1.4.2", "files": [{"source": "../escape"}]}, "unsafe_path"), ({"name": "app", "version": "1.0.0", "files": [{"source": "bin"}, {"source": "bin/tool"}]}, "path_collision")): _fails(lambda manifest=manifest: plan_install("/opt/mam", manifest), code)
    audit = permission_audit(plan_install("/opt/mam", {"name": "app", "version": "1.0.0", "files": [{"source": "a", "mode": "0777"}]})); assert not audit["ok"] and {"insecure_mode", "nonstandard_mode"} <= {f["code"] for f in audit["findings"]}
    _fails(lambda: compute_checksums({"../secret": "x"}), "unsafe_path")
    artifacts = [{"path": "a.txt", "size": 1, "sha256": "0" * 64}, {"path": "a.txt", "size": 2, "sha256": "0" * 64}]; art = validate_artifacts(artifacts); assert not art["ok"] and art["duplicates"] == ["a.txt"]; assert build_manifest("app", "2.0.0-beta.1", {"a.txt": "beta"}, channel="beta")["tag"] == "v2.0.0-beta.1"
    for call in (lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="beta"), lambda: build_manifest("app", "1.0.0", {"a": "x"}, tag="1.0.0"), lambda: build_manifest("app", "1.0.0-rc.1", {"a": "x"})): _fails(call)
    blocked = release_plan({"schema": PUBLISH_SCHEMA, "package": "app", "version": "1.0.0", "channel": "stable", "tag": "v1.0.0", "artifacts": artifacts}); assert blocked["blocked"] and blocked["steps"] == [] and "duplicate_path" in {d["code"] for d in blocked["diagnostics"]}
def test_demo_failures():
    held = run_system("demo", {"environment": {"mam-runtime": "2.0.0", "httpx": "0.27.2", "pydantic": "2.6.1"}}); assert held["status"] == "error" and not held["result"]["ok"] and held["errors"] and not held["result"]["stages"]["example-package"]["ok"] and not held["result"]["stages"]["example-package-compat"]["ok"] and held["result"]["stages"]["example-lockfile"]["ok"]; assert run_system("demo", {"install_prefix": "relative/path"})["status"] == "error" and run_system("demo", {"channel": "beta"})["status"] == "error" and run_system("demo", {"channel": "nightly"})["status"] == "ok"; assert "INVALID_PAYLOAD" in run_system("demo", "bad")["errors"][-1] and "unknown keys" in run_system("demo", {"nope": 1})["errors"][-1] and run_system("demo", {"environment": {"mam-runtime": 1}})["status"] == "error" and run_system("demo", {"channel": "lts"})["status"] == "error"
    _fails(lambda: run_system("deploy"))
    assert run_system("demo", {"environment": dict(DEFAULT_ENVIRONMENT)}) == run_system("demo")
def _run_tests():
    for test in (test_composition, test_validation_errors, test_graph_errors, test_modes, test_demo_manifest_lockfile, test_demo_install_publish, test_handlers, test_demo_failures): test()
    print("PASS: 8 package system tests")
_run_tests()
```
## Examples
```python
result = run_system("demo")
print("demo:", result["status"], len(result["modules"]), "modules", len(result["trace"]), "steps")
print("stages:", {k: v["ok"] for k, v in result["result"]["stages"].items()})
held = run_system("demo", {"environment": {"mam-runtime": "2.0.0", "httpx": "0.27.2", "pydantic": "2.6.1"}})
print("held:", held["status"], len(held["result"]["diagnostics"]), "diagnostics")
```
## Conformance
- Five modules composed with dependencies and digests; invalid ids, capabilities, fields, requirements, edges, cycles diagnosed.
- Order matches the lifecycle chain; demo exercises all nineteen capabilities offline with deterministic diagnostics, errors, trace.
## Failure Modes
| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate id or capability conflict | `DUPLICATE_MODULE_ID` / `CAPABILITY_CONFLICT` | Keep ids and capabilities unique |
| Empty or invalid descriptor field | `EMPTY_*` / `INVALID_MODULE_VERSION` | Complete fields with valid version |
| Unknown, self, duplicate requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` / `DUPLICATE_REQUIREMENT` | Reference declared modules once |
| Dangling, self, or duplicate edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Wire distinct declared pairs |
| Composition cycle | `PACKAGE_CYCLE` / `UNORDERED_MODULE` | Remove the back edge |
| Invalid mode or payload | `SystemError` / `INVALID_PAYLOAD` | Use documented modes and keys |
| Environment or release failure | `manifest_resolution_conflict` / `channel_mismatch` | Align versions, prefix, channel |
## Quick Reference
- `MODULES`, `DESCRIPTORS`, `EDGES`, `descriptor_digest`, `validate_registry`, `validate_edges`, `topological_order`, `validate_composition`, `inventory`, `simulate_package_lifecycle`, `run_system`.
## Related Modules
- [Summarizer Package Manifest](./modules/package.mam)
- [Dependency Lockfile Package](./modules/lockfile.mam)
- [Package Compatibility Matrix](./modules/compatibility.mam)
- [Package Installer Plan](./modules/installer.mam)
- [Package Publisher Manifest](./modules/publisher.mam)
## References
- [package README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../plan-doc/full-mam.md)
- [MAM v2 specification](../../../spec/SPEC.md)
- [MAM system composition](../../../spec/SPEC.mam)
