---
# MAM Metadata
id: examples-repository
name: Repository System
version: 2.0.0
type: system

author: MAM Team

description: >
  Composes five repository modules - content-addressed document store, branch
  and merge repository, annotated release tags, pack index with reachability
  GC, and hash-chained audit log - into one validated system with deterministic
  graph checks, inventory reporting, and an end-to-end repository lifecycle demo.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - system
  - repository

dependencies:
  - name: example-repository
    version: ">=2.0.0"
  - name: example-branch-repository
    version: ">=2.0.0"
  - name: example-tag-repository
    version: ">=2.0.0"
  - name: example-pack-repository
    version: ">=2.0.0"
  - name: example-audit-repository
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

# Repository System

## Purpose

The Repository System is the composition root for the `repository` example. It wires five modules
into one deterministic lifecycle: a content-addressed document store records immutable commits, a
branch repository classifies merges and protects refs, a tag repository pins releases with
annotated SemVer checksums, a pack repository verifies canonical packs and reachability GC, and an
append-only audit log chains events with an injected clock. It validates its registry and graph
before work, rejecting duplicate ids or capabilities, ownership conflicts, empty fields, unknown or
self requirements, dangling or self edges, duplicate edges, and cycles. All modes are deterministic,
offline, stdlib-only, and free of network, filesystem writes, secrets, or real clock reads.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| mode | string | No | `validate`, `inventory`, or `demo`; defaults to `demo` |
| payload | object | No | Demo options: `author`, `branch`, `tag`, `clock_start`, `clock_step` |
| author | string | No | Lowercase actor identifier; defaults to `mam-team` |
| branch | string | No | Feature branch for the lifecycle; defaults to `feature/lifecycle` |
| tag | string | No | SemVer release tag for the lifecycle; defaults to `v1.0.0` |
| clock_start | integer | No | First injected audit timestamp; defaults to 1000 |
| clock_step | integer | No | Positive audit clock increment; defaults to 10 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status, mode | string | `ok` or `error`, plus the requested mode |
| modules, order | list | Declared ids and deterministic dependency order |
| capabilities, edges | list | Sorted capability union and directed composition edges |
| dependencies | object | Declared requirements per module |
| diagnostics, errors, warnings | list | Structured diagnostics and formatted findings |
| inventory | object | Descriptor metadata and unique capability ownership |
| trace, result | list, object | Demo trace plus stage outputs, checks, trace, and errors |

## Modules

| Module ID | Name | Contract Focus | Capabilities |
|-----------|------|----------------|--------------|
| `example-repository` | Document Store Repository | Blobs, commits, checkout | `commit`, `read_blob`, `checkout` |
| `example-branch-repository` | Branch and Merge Repository | Refs, merges, history, deletion | `create_branch`, `merge_branches`, `branch_history`, `delete_branch` |
| `example-tag-repository` | Release Tag Repository | SemVer tags, checksums, lookup | `create_tag`, `resolve_tag`, `list_tags`, `verify_tag` |
| `example-pack-repository` | Pack Index Repository | Packs, indexes, verification, GC | `write_pack`, `verify_pack`, `read_pack_index`, `gc_packs` |
| `example-audit-repository` | Repository Audit Log | Hash chain, queries, summaries | `append_audit`, `query_audit`, `verify_chain`, `audit_summary` |

## Capabilities

- **compose**: assemble descriptors with contracts, guarantees, ports, requirements, and edges.
- **inventory**: report order, descriptor metadata, and unique capability ownership.
- **orchestrate**: run the deterministic lifecycle through embedded reference handlers with trace.
- **validate**: diagnose ids, capabilities, fields, requirements, edges, and cycles without running.

## Rules

- Module ids and capability names are unique; each capability has exactly one owner.
- Descriptor contract, lifecycle, versioning, integrity, ownership, inputs, and outputs are non-empty.
- Requirements and edges reference declared ids; self and duplicate references are errors.
- Order is deterministic: document store, branch repository, tag repository, pack repository, audit.
- Blob, commit, tag, and pack identities are SHA-256 content addresses; audit uses an injected clock.
- Merge conflicts sort by path, refs never move on conflict, and tags or anchors stay immutable.
- GC repacks only clean walks; audit verification never repairs a damaged chain.
- All modes are offline, stdlib-only, deterministic, and free of side effects.

## Workflow

```mermaid
flowchart LR
    Store[Document Store] --> Branch[Branch and Merge]
    Branch --> Tag[Release Tags]
    Tag --> Pack[Pack Index]
    Pack --> Audit[Audit Log]
    Audit --> Report[Lifecycle Report]
```

## Python

```python
"""Deterministic composition root and lifecycle demo for repository modules."""
import hashlib, hmac, json, re
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Mapping, Sequence
SYSTEM_CAPABILITIES = ("compose", "inventory", "orchestrate", "validate")
VALID_MODES = ("demo", "inventory", "validate")
DEFAULT_AUTHOR, DEFAULT_BRANCH, DEFAULT_TAG = "mam-team", "feature/lifecycle", "v1.0.0"
DEFAULT_CLOCK_START, DEFAULT_CLOCK_STEP = 1000, 10
DEMO_PAYLOAD_KEYS = {"author", "branch", "tag", "clock_start", "clock_step"}
_HEX64 = re.compile(r"^[0-9a-f]{64}$")
_BRANCH_RE = re.compile(r"^[a-z][a-z0-9._/-]{0,63}$")
_ACTOR_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
_PATH_RE = re.compile(r"^[a-z][a-z0-9._-]*(/[a-z0-9][a-z0-9._-]*)*$")
_TAG_RE = re.compile(r"^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$")
_DETAIL_KEY_RE = re.compile(r"^[a-z][a-z0-9_]{0,31}$")
_TARGET_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/@:-]{0,127}$")
_DOC_OWNERS = {"charter/": "office-of-the-chief", "policy/": "governance"}
_PACK_MAGIC, _PACK_KINDS = b"MAMPACK1\n", ("blob", "tree", "commit", "tag")
_AUDIT_KINDS, _AUDIT_GENESIS = ("commit", "checkout", "ref_update", "tag"), "0" * 64
class SystemError(ValueError):
    """Raised when system input, mode, or demo option violates the contract."""
class _HandlerError(ValueError):
    """Semantic failure raised by an embedded repository reference handler."""
@dataclass(frozen=True)
class Diagnostic:
    """Structured composition or lifecycle diagnostic."""
    severity: str; code: str; message: str; source: str = "examples-repository"
    def format(self) -> str:
        return f"[{self.severity}] {self.code} ({self.source}): {self.message}"
    def to_dict(self) -> dict[str, str]:
        return {"severity": self.severity, "code": self.code, "message": self.message, "source": self.source}
@dataclass(frozen=True)
class RepositorySpec:
    """Contract, guarantees, and wiring metadata for one repository module."""
    id: str; name: str; contract: str; lifecycle_stage: str; versioning: str; integrity: str
    ownership: str; capabilities: tuple[str, ...]; inputs: tuple[str, ...]; outputs: tuple[str, ...]
    requires: tuple[str, ...] = (); version: str = "2.0.0"
REPOSITORIES = (
    RepositorySpec("example-repository", "Document Store Repository",
        "Content-addressed blob storage, immutable commits, and checkout by ref",
        "Document store foundation written before branching",
        "Blobs and commits are immutable content addresses; trunk moves forward only",
        "Blob ids hash UTF-8 content; commit ids hash canonical parent, tree, message, author",
        "Paths are validated and owned prefixes refuse foreign contributions before mutation",
        ("commit", "read_blob", "checkout"), ("message", "changes", "branch", "blob_id", "ref"),
        ("commit_id", "snapshot", "history"), ()),
    RepositorySpec("example-branch-repository", "Branch and Merge Repository",
        "Movable refs, deterministic merge classification, history walks, and safe deletion",
        "Branch lifecycle over commit snapshots before release tagging",
        "Branch refs advance while commits remain immutable and merges record parent pairs",
        "Commit ids hash ordered parents, sorted tree, message, author; conflicts sort by path",
        "Trunk is protected; checked-out and protected refs are never deleted",
        ("create_branch", "merge_branches", "branch_history", "delete_branch"),
        ("name", "start_point", "target", "source", "message", "author", "force"),
        ("branch_ref", "merge_result", "history", "deletion"), ("example-repository",)),
    RepositorySpec("example-tag-repository", "Release Tag Repository",
        "Immutable annotated SemVer tags with checksums, resolution, listing, and verification",
        "Release tagging pins an approved commit before pack creation",
        "Release names are immutable tags and anchors preserve original checksums",
        "Tag checksums hash canonical name, target, message, and tagger with SHA-256",
        "Tags target registered commits only and duplicate release names are refused",
        ("create_tag", "resolve_tag", "list_tags", "verify_tag"),
        ("name", "target", "message", "tagger", "prefix", "descending", "limit", "expected_checksum", "expected_target"),
        ("tag", "resolved", "tags", "verification"), ("example-branch-repository",)),
    RepositorySpec("example-pack-repository", "Pack Index Repository",
        "Canonical typed object packs with checksum trailers, offset indexes, and GC",
        "Packing and verifying repository objects after release resolution",
        "Packs are content-addressed canonical streams and GC never rewrites source objects",
        "Trailers and object ids are SHA-256; verification checks magic, headers, order, size",
        "GC keeps rooted object graphs and reports missing references without repacking",
        ("write_pack", "verify_pack", "read_pack_index", "gc_packs"),
        ("objects", "pack", "packs", "roots", "dry_run", "kind", "payload"),
        ("pack", "verification", "index", "gc_report"), ("example-tag-repository",)),
    RepositorySpec("example-audit-repository", "Repository Audit Log",
        "Append-only hash-chained events with injected clock, queries, summaries, and anchors",
        "Audit logging after refs, tags, and packs are finalized",
        "Events are immutable and sequence links expose edits, truncation, or reordering",
        "Event hashes chain the previous digest over canonical fields with digest comparisons",
        "Only append_audit writes events and the injected clock enforces monotonic times",
        ("append_audit", "query_audit", "verify_chain", "audit_summary"),
        ("log", "kind", "actor", "target", "detail", "timestamp", "filters", "page", "page_size", "expected_head", "expected_length"),
        ("event", "chain", "page", "summary"), ("example-pack-repository",)),
)
MODULES: list[str] = [s.id for s in REPOSITORIES]
EDGES: list[tuple[str, str]] = [(s.requires[0], s.id) for s in REPOSITORIES if s.requires]
REPOSITORY_CAPABILITIES = tuple(sorted({c for s in REPOSITORIES for c in s.capabilities}))
CAPABILITIES: list[str] = sorted(set(REPOSITORY_CAPABILITIES) | set(SYSTEM_CAPABILITIES))
@dataclass(frozen=True)
class CompositionReport:
    """Validated repository composition report."""
    status: str; modules: tuple[str, ...]; order: tuple[str, ...]; capabilities: tuple[str, ...]
    edges: tuple[tuple[str, str], ...]; dependencies: dict[str, tuple[str, ...]]
    diagnostics: tuple[Diagnostic, ...] = field(default_factory=tuple)
    @property
    def ok(self) -> bool:
        return self.status == "ok"
    def to_dict(self) -> dict[str, Any]:
        return {"status": self.status, "modules": list(self.modules), "order": list(self.order),
                "capabilities": list(self.capabilities), "edges": [list(e) for e in self.edges],
                "dependencies": {k: list(v) for k, v in self.dependencies.items()},
                "diagnostics": [d.to_dict() for d in self.diagnostics]}
def validate_registry(repositories: Sequence[RepositorySpec] = REPOSITORIES) -> list[Diagnostic]:
    """Validate ids, descriptor metadata, capabilities, and requirements."""
    diagnostics, seen, owners = [], set(), {}
    for spec in repositories:
        if not isinstance(spec.id, str) or not spec.id.strip():
            diagnostics.append(Diagnostic("error", "EMPTY_REPOSITORY_ID", "module id must be non-empty")); continue
        if spec.id in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_REPOSITORY_ID", f"module id {spec.id!r} is duplicated", spec.id))
        seen.add(spec.id)
        for label, value, code in (("name", spec.name, "EMPTY_REPOSITORY_NAME"), ("contract", spec.contract, "EMPTY_CONTRACT"),
            ("lifecycle_stage", spec.lifecycle_stage, "EMPTY_LIFECYCLE_STAGE"), ("versioning", spec.versioning, "EMPTY_VERSIONING_GUARANTEE"),
            ("integrity", spec.integrity, "EMPTY_INTEGRITY_GUARANTEE"), ("ownership", spec.ownership, "EMPTY_OWNERSHIP_GUARANTEE"),
            ("version", spec.version, "EMPTY_VERSION")):
            if not isinstance(value, str) or not value.strip():
                diagnostics.append(Diagnostic("error", code, f"module {spec.id!r} needs {label}", spec.id))
        for label, values, code in (("inputs", spec.inputs, "EMPTY_INPUTS"), ("outputs", spec.outputs, "EMPTY_OUTPUTS")):
            if not values or any(not isinstance(v, str) or not v.strip() for v in values):
                diagnostics.append(Diagnostic("error", code, f"module {spec.id!r} needs {label}", spec.id))
        if not spec.capabilities:
            diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITIES", f"module {spec.id!r} needs capabilities", spec.id))
        if len(set(spec.capabilities)) != len(spec.capabilities):
            diagnostics.append(Diagnostic("error", "DUPLICATE_LOCAL_CAPABILITY", f"module {spec.id!r} repeats a capability", spec.id))
        for capability in spec.capabilities:
            if not isinstance(capability, str) or not capability.strip():
                diagnostics.append(Diagnostic("error", "EMPTY_CAPABILITY", f"module {spec.id!r} has blank capability", spec.id)); continue
            owner = owners.get(capability)
            if owner is not None and owner != spec.id:
                diagnostics.append(Diagnostic("error", "CAPABILITY_CONFLICT", f"capability {capability!r} is owned by both {owner!r} and {spec.id!r}", spec.id))
            else:
                owners[capability] = spec.id
        if len(set(spec.requires)) != len(spec.requires):
            diagnostics.append(Diagnostic("error", "DUPLICATE_REQUIREMENT", f"module {spec.id!r} repeats a requirement", spec.id))
    known = {s.id for s in repositories if isinstance(s.id, str) and s.id.strip()}
    for spec in repositories:
        if not isinstance(spec.id, str) or not spec.id.strip():
            continue
        for requirement in spec.requires:
            if requirement == spec.id:
                diagnostics.append(Diagnostic("error", "SELF_REQUIREMENT", f"module {spec.id!r} cannot require itself", spec.id))
            elif requirement not in known:
                diagnostics.append(Diagnostic("error", "UNKNOWN_REQUIREMENT", f"module {spec.id!r} requires unknown {requirement!r}", spec.id))
    return diagnostics
def validate_edges(edges: Sequence[tuple[str, str]], known: Iterable[str]) -> list[Diagnostic]:
    """Validate directed composition edges against known module ids."""
    diagnostics, known_set, seen = [], set(known), set()
    for source, target in edges:
        if source not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_SOURCE", f"edge source {source!r} is unknown"))
        if target not in known_set:
            diagnostics.append(Diagnostic("error", "DANGLING_EDGE_TARGET", f"edge target {target!r} is unknown"))
        if source == target:
            diagnostics.append(Diagnostic("error", "SELF_EDGE", f"edge {source!r} cannot point to itself"))
        if (source, target) in seen:
            diagnostics.append(Diagnostic("error", "DUPLICATE_EDGE", f"edge {source!r} -> {target!r} is duplicated"))
        seen.add((source, target))
    return diagnostics
def _adjacency(repositories: Sequence[RepositorySpec], edges: Sequence[tuple[str, str]] | None = None) -> dict[str, set[str]]:
    known = {s.id for s in repositories if isinstance(s.id, str) and s.id.strip()}
    adjacency: dict[str, set[str]] = {s.id: set() for s in repositories if s.id in known}
    for spec in repositories:
        for requirement in spec.requires:
            if requirement in known and requirement != spec.id:
                adjacency.setdefault(requirement, set()).add(spec.id)
    for source, target in edges or ():
        if source in known and target in known and source != target:
            adjacency.setdefault(source, set()).add(target)
    return adjacency
def _find_cycle(adjacency: Mapping[str, Sequence[str]]) -> tuple[str, ...] | None:
    visiting, visited, stack = set(), set(), []
    def visit(node: str) -> tuple[str, ...] | None:
        if node in visiting:
            return tuple(stack[stack.index(node):] + [node])
        if node in visited:
            return None
        visiting.add(node); stack.append(node)
        for target in sorted(adjacency.get(node, ())):
            cycle = visit(target)
            if cycle is not None:
                return cycle
        stack.pop(); visiting.remove(node); visited.add(node)
        return None
    for node in sorted(adjacency):
        cycle = visit(node)
        if cycle is not None:
            return cycle
    return None
def topological_order(repositories: Sequence[RepositorySpec] = REPOSITORIES,
                      edges: Sequence[tuple[str, str]] | None = None) -> tuple[tuple[str, ...], list[Diagnostic]]:
    """Return a deterministic topological order and cycle diagnostics."""
    adjacency = _adjacency(repositories, EDGES if edges is None else edges)
    indegree = {node: 0 for node in adjacency}
    for targets in adjacency.values():
        for target in targets:
            indegree[target] += 1
    ready = deque(sorted(node for node, degree in indegree.items() if degree == 0))
    order: list[str] = []
    while ready:
        node = ready.popleft(); order.append(node)
        for target in sorted(adjacency.get(node, ())):
            indegree[target] -= 1
            if indegree[target] == 0:
                ready.append(target)
    diagnostics: list[Diagnostic] = []
    if len(order) != len(adjacency):
        cycle = _find_cycle(adjacency)
        diagnostics.append(Diagnostic("error", "REPOSITORY_CYCLE",
            f"composition graph contains a cycle: {' -> '.join(cycle) if cycle else 'unknown cycle'}"))
        for node in sorted(set(adjacency) - set(order)):
            diagnostics.append(Diagnostic("error", "UNORDERED_REPOSITORY", f"module {node!r} could not be ordered"))
    return tuple(order), diagnostics
def validate_composition(repositories: Sequence[RepositorySpec] = REPOSITORIES,
                         edges: Sequence[tuple[str, str]] = EDGES) -> CompositionReport:
    """Validate the complete repository composition."""
    diagnostics = validate_registry(repositories)
    diagnostics.extend(validate_edges(edges, [spec.id for spec in repositories]))
    order, order_diagnostics = topological_order(repositories, edges)
    diagnostics.extend(order_diagnostics)
    capabilities = tuple(sorted({c for s in repositories for c in s.capabilities} | set(SYSTEM_CAPABILITIES)))
    return CompositionReport("error" if any(d.severity == "error" for d in diagnostics) else "ok",
        tuple(s.id for s in repositories), order, capabilities, tuple(edges),
        {s.id: tuple(s.requires) for s in repositories}, tuple(diagnostics))
def inventory(repositories: Sequence[RepositorySpec] = REPOSITORIES) -> dict[str, Any]:
    """Return descriptor metadata, lifecycle order, and capability ownership."""
    ownership: dict[str, list[str]] = {}
    for spec in repositories:
        for capability in spec.capabilities:
            ownership.setdefault(capability, []).append(spec.id)
    for owners in ownership.values():
        owners.sort()
    order, _ = topological_order(repositories)
    return {"count": len(repositories), "order": list(order), "system_capabilities": list(SYSTEM_CAPABILITIES),
            "repositories": [{"id": s.id, "name": s.name, "contract": s.contract,
                "lifecycle_stage": s.lifecycle_stage, "versioning": s.versioning, "integrity": s.integrity,
                "ownership": s.ownership, "capabilities": list(s.capabilities), "inputs": list(s.inputs),
                "outputs": list(s.outputs), "requires": list(s.requires), "version": s.version} for s in repositories],
            "capabilities": dict(sorted(ownership.items()))}
def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
def _canonical(value: Any) -> str:
    return json.dumps(value, separators=(",", ":"), sort_keys=True, ensure_ascii=True)
def _one_line(value: Any, role: str = "commit") -> str:
    if not isinstance(value, str):
        raise TypeError(f"{role} message must be a string")
    text = value.strip()
    if not text or "\n" in text or "\r" in text:
        raise _HandlerError(f"{role} message must be one line")
    return text
def _document_path(value: Any) -> str:
    if not isinstance(value, str) or not _PATH_RE.match(value) or ".." in value:
        raise _HandlerError(f"invalid document path {value!r}")
    return value
class _DocumentStore:
    """Content-addressed document store matching the document repository contract."""
    def __init__(self, name: str) -> None:
        self.name, self.blobs, self.commits, self.branches = name, {}, {}, {"trunk": None}
    def put_blob(self, content: str) -> str:
        if not isinstance(content, str):
            raise _HandlerError("documents are UTF-8 text in this version")
        address = _sha256(content); self.blobs.setdefault(address, content); return address
    def read_blob(self, address: str) -> str:
        if address not in self.blobs:
            raise KeyError(f"no blob {address!r} in {self.name}")
        return self.blobs[address]
    def commit(self, message: str, changes: Mapping[str, str], branch: str = "trunk", author: str = DEFAULT_AUTHOR) -> str:
        text = _one_line(message)
        if not isinstance(changes, Mapping) or not changes: raise _HandlerError("a commit must change at least one document")
        if branch not in self.branches: raise KeyError(f"no line named {branch!r} in {self.name}")
        if not isinstance(author, str) or not _ACTOR_RE.match(author): raise _HandlerError(f"invalid author {author!r}")
        clean = dict(sorted(changes.items()))
        for path, content in clean.items():
            _document_path(path)
            if any(path.startswith(prefix) for prefix in _DOC_OWNERS):
                raise _HandlerError(f"{path} is owned by {next(v for k, v in _DOC_OWNERS.items() if path.startswith(k))}; foreign contributions are refused")
            if not isinstance(content, str): raise _HandlerError("documents are UTF-8 text in this version")
        parent = self.branches[branch]; tree = dict(self.commits[parent]["tree"]) if parent else {}
        for path, content in clean.items(): tree[path] = self.put_blob(content)
        address = _sha256(_canonical({"parent": parent, "message": text, "tree": tree, "author": author}))
        self.commits.setdefault(address, {"id": address, "parent": parent, "message": text, "tree": tree, "author": author})
        self.branches[branch] = address; return address
    def fork(self, line: str, base: str = "trunk") -> None:
        if line in self.branches: raise _HandlerError(f"line {line!r} already exists")
        if base not in self.branches: raise KeyError(f"no line named {base!r} in {self.name}")
        self.branches[line] = self.branches[base]
    def checkout(self, ref: str) -> dict[str, str]:
        head = self.branches.get(ref, ref)
        if head is None or head not in self.commits: raise KeyError(f"nothing to check out at {ref!r}")
        return {path: self.read_blob(addr) for path, addr in sorted(self.commits[head]["tree"].items())}
class _BranchStore:
    """Branch and merge handler matching the branch repository contract."""
    def __init__(self) -> None:
        self.commits, self.branches, self.protected, self.checked_out = {}, {"trunk": None}, {"trunk"}, "trunk"
    @staticmethod
    def _name(value: Any) -> str:
        bad = not isinstance(value, str) or not _BRANCH_RE.match(value) or ".." in value or "//" in value \
            or value.endswith(".lock") or any(not p or p[0] == "." or p[-1] == "." for p in value.split("/"))
        if bad: raise _HandlerError(f"invalid branch name {value!r}")
        return value
    def _store(self, parents: tuple[str, ...], tree: Mapping[str, str], message: str, author: str) -> str:
        if any(parent not in self.commits for parent in parents): raise _HandlerError("unknown parent commit")
        clean = {}
        for raw in sorted(tree):
            _document_path(raw)
            if not isinstance(tree[raw], str) or not _HEX64.match(tree[raw]): raise _HandlerError(f"blob id for {raw!r} is not SHA-256")
            clean[raw] = tree[raw]
        text = _one_line(message)
        if not isinstance(author, str) or not _ACTOR_RE.match(author): raise _HandlerError(f"invalid author {author!r}")
        address = _sha256(_canonical({"parents": list(parents), "tree": clean, "message": text, "author": author}))
        self.commits.setdefault(address, {"id": address, "parents": parents, "tree": tuple(sorted(clean.items())),
                                          "message": text, "author": author})
        return address
    def commit(self, branch: str, message: str, changes: Mapping[str, str], author: str = DEFAULT_AUTHOR) -> str:
        if branch not in self.branches: raise _HandlerError(f"no branch named {branch!r}")
        if not isinstance(changes, Mapping) or not changes: raise _HandlerError("a commit must change at least one path")
        parent = self.branches[branch]; tree = dict(self.commits[parent]["tree"]) if parent is not None else {}
        for raw in sorted(changes):
            if not isinstance(changes[raw], str): raise TypeError("document content must be a string")
            tree[_document_path(raw)] = _sha256(changes[raw])
        address = self._store((parent,) if parent is not None else (), tree, message, author)
        self.branches[branch] = address; return address
    def create_branch(self, name: str, start_point: str | None = None, checkout: bool = False) -> dict[str, Any]:
        name = self._name(name)
        if name in self.branches: raise _HandlerError(f"branch {name!r} already exists")
        source = self.checked_out if start_point is None else start_point
        if source in self.branches: target = self.branches[source]
        elif source in self.commits: target = source
        else: raise _HandlerError(f"unknown start point {source!r}")
        self.branches[name] = target
        if checkout: self.checked_out = name
        return {"name": name, "target": target, "source": source, "checked_out": self.checked_out == name}
    def _distances(self, start: str | None) -> dict[str, int]:
        if start is None: return {}
        distances, queue = {start: 0}, deque([start])
        while queue:
            current = queue.popleft()
            for parent in self.commits[current]["parents"]:
                if parent not in distances:
                    distances[parent] = distances[current] + 1; queue.append(parent)
        return distances
    def merge_branches(self, target: str, source: str, message: str | None = None, author: str = DEFAULT_AUTHOR) -> dict[str, Any]:
        target, source = self._name(target), self._name(source)
        if target not in self.branches or source not in self.branches: raise _HandlerError(f"unknown branch in merge {target!r} <- {source!r}")
        if target == source: raise _HandlerError("cannot merge a branch into itself")
        if not isinstance(author, str) or not _ACTOR_RE.match(author): raise _HandlerError(f"invalid author {author!r}")
        clean_message = _one_line(message if message is not None else f"Merge branch '{source}' into '{target}'", "merge")
        target_head, source_head = self.branches[target], self.branches[source]
        result = {"base_commit": None, "target_before": target_head, "source_before": source_head,
                  "target_after": target_head, "commit_id": None, "conflicts": []}
        if target_head == source_head or source_head is None:
            result.update(kind="up_to_date", base_commit=target_head if target_head == source_head else None); return result
        left, right = self._distances(target_head), self._distances(source_head)
        common = set(left) & set(right)
        base = min(common, key=lambda c: (left[c] + right[c], left[c], c)) if common else None
        result["base_commit"] = base
        if target_head is None or target_head == base:
            self.branches[target] = source_head
            result.update(kind="fast_forward", target_after=source_head, commit_id=source_head); return result
        if source_head == base:
            result["kind"] = "up_to_date"; return result
        base_tree = dict(self.commits[base]["tree"]) if base is not None else {}
        target_tree, source_tree = dict(self.commits[target_head]["tree"]), dict(self.commits[source_head]["tree"])
        merged: dict[str, str] = {}
        for path in sorted(set(base_tree) | set(target_tree) | set(source_tree)):
            b, t, s = base_tree.get(path), target_tree.get(path), source_tree.get(path)
            if t == s:
                if t is not None: merged[path] = t
            elif t == b:
                if s is not None: merged[path] = s
            elif s == b:
                if t is not None: merged[path] = t
            else:
                kind = "add_add" if b is None else "delete_modify" if t is None else "modify_delete" if s is None else "both_modified"
                result["conflicts"].append({"path": path, "kind": kind})
        if result["conflicts"]:
            result["kind"] = "conflict"; return result
        commit_id = self._store((target_head, source_head), merged, clean_message, author)
        self.branches[target] = commit_id
        result.update(kind="three_way", target_after=commit_id, commit_id=commit_id); return result
    def branch_history(self, name: str, limit: int | None = None) -> list[dict[str, Any]]:
        name = self._name(name)
        if name not in self.branches: raise _HandlerError(f"no branch named {name!r}")
        head = self.branches[name]
        if head is None: return []
        distances = self._distances(head); ordered = sorted(distances, key=lambda c: (distances[c], c))
        if limit is not None: ordered = ordered[:limit]
        return [{"id": c, "parents": self.commits[c]["parents"], "message": self.commits[c]["message"],
                 "author": self.commits[c]["author"], "tree_size": len(self.commits[c]["tree"]),
                 "distance": distances[c], "is_head": c == head} for c in ordered]
    def delete_branch(self, name: str, force: bool = False) -> dict[str, Any]:
        name = self._name(name)
        if name not in self.branches: raise _HandlerError(f"no branch named {name!r}")
        head = self.branches[name]
        if name == self.checked_out: raise _HandlerError(f"branch {name!r} is checked out")
        if name in self.protected: raise _HandlerError(f"branch {name!r} is protected")
        default_head = self.branches.get("trunk")
        merged = head is None or (default_head is not None and head in self._distances(default_head))
        if not merged and not force: raise _HandlerError(f"branch {name!r} is not merged into 'trunk'")
        del self.branches[name]
        return {"name": name, "target": head, "merged": merged, "forced_removal": bool(force and not merged), "deleted": True}
def _tag_checksum(name: str, target: str, message: str, tagger: str) -> str:
    return _sha256(_canonical({"name": name, "target": target, "message": message, "tagger": tagger}))
def _parse_tag_name(name: Any) -> tuple[int, int, int, tuple[str, ...]]:
    if not isinstance(name, str): raise _HandlerError("tag name must be a string")
    match = _TAG_RE.match(name) if len(name) <= 128 else None
    if not match: raise _HandlerError(f"invalid release tag name {name!r}")
    prerelease = tuple(match.group(4).split(".")) if match.group(4) else ()
    if any(p.isdigit() and len(p) > 1 and p.startswith("0") for p in prerelease): raise _HandlerError(f"leading zero in prerelease {name!r}")
    return int(match.group(1)), int(match.group(2)), int(match.group(3)), prerelease
def _tag_precedence(version: tuple[int, int, int, tuple[str, ...]]) -> tuple[Any, ...]:
    major, minor, patch, prerelease = version
    parsed = tuple((0, int(p)) if p.isdigit() else (1, p) for p in prerelease)
    return major, minor, patch, 0 if parsed else 1, parsed
class _TagStore:
    """Annotated release tag handler matching the tag repository contract."""
    def __init__(self) -> None:
        self.commits, self.tags, self.anchors = {}, {}, {}
    def add_commit(self, commit_id: str, summary: str = "") -> str:
        if not isinstance(commit_id, str) or not _HEX64.match(commit_id): raise _HandlerError(f"invalid commit id {commit_id!r}")
        self.commits.setdefault(commit_id, summary); return commit_id
    @staticmethod
    def _clean_fields(name: Any, target: Any, message: Any, tagger: Any) -> tuple[str, str, str, str]:
        _parse_tag_name(name)
        if not isinstance(target, str) or not _HEX64.match(target): raise _HandlerError(f"invalid commit target {target!r}")
        if not isinstance(message, str) or not message.strip(): raise _HandlerError("tag message must be non-empty")
        if not isinstance(tagger, str) or not _ACTOR_RE.match(tagger): raise _HandlerError(f"invalid tagger {tagger!r}")
        return name, target, message.strip(), tagger
    def create_tag(self, name: str, target: str, message: str, tagger: str = DEFAULT_AUTHOR) -> dict[str, str]:
        clean = self._clean_fields(name, target, message, tagger)
        if clean[1] not in self.commits: raise _HandlerError(f"commit {clean[1]!r} is not registered")
        if clean[0] in self.tags: raise _HandlerError(f"tag {clean[0]!r} already exists")
        tag = {"name": clean[0], "target": clean[1], "message": clean[2], "tagger": clean[3], "checksum": _tag_checksum(*clean)}
        self.tags[clean[0]], self.anchors[clean[0]] = tag, tag["checksum"]; return dict(tag)
    def resolve_tag(self, name: str) -> dict[str, str]:
        _parse_tag_name(name)
        if name not in self.tags: raise _HandlerError(f"no tag named {name!r}")
        return dict(self.tags[name])
    def list_tags(self, prefix: str | None = None, descending: bool = False, limit: int | None = None) -> list[dict[str, str]]:
        if prefix is not None and not isinstance(prefix, str): raise TypeError("prefix must be a string or None")
        if limit is not None and (isinstance(limit, bool) or not isinstance(limit, int) or limit < 0):
            raise _HandlerError("limit must be a non-negative integer")
        selected = [t for t in self.tags.values() if prefix is None or t["name"].startswith(prefix)]
        selected.sort(key=lambda t: (_tag_precedence(_parse_tag_name(t["name"])), t["name"]), reverse=descending)
        return [dict(t) for t in (selected if limit is None else selected[:limit])]
    def verify_tag(self, tag: Mapping[str, Any], expected_checksum: str | None = None, expected_target: str | None = None) -> dict[str, Any]:
        if not isinstance(tag, Mapping): raise TypeError("tag must be a mapping")
        problems, label, computed = [], str(tag.get("name", "")), ""
        try:
            computed = _tag_checksum(*self._clean_fields(tag.get("name"), tag.get("target"), tag.get("message"), tag.get("tagger")))
            stored_checksum = tag.get("checksum")
            if not isinstance(stored_checksum, str) or not _HEX64.match(stored_checksum) or not hmac.compare_digest(stored_checksum, computed):
                problems.append("checksum_mismatch")
        except (_HandlerError, TypeError):
            problems.append("invalid_field")
        if expected_checksum is not None and (not computed or not hmac.compare_digest(computed, expected_checksum)): problems.append("anchor_mismatch")
        if expected_target is not None and tag.get("target") != expected_target: problems.append("target_mismatch")
        if label not in self.tags: problems.append("tag_missing")
        elif self.tags[label] != dict(tag): problems.append("tag_mismatch")
        anchor = self.anchors.get(label)
        if anchor is None: problems.append("anchor_missing")
        elif not computed or not hmac.compare_digest(computed, anchor): problems.append("anchor_mismatch")
        if tag.get("target") not in self.commits: problems.append("unknown_commit")
        return {"ok": not problems, "name": label, "checksum": computed,
                "expected_checksum": expected_checksum, "target": tag.get("target"), "problems": tuple(problems)}
def _object_id(kind: str, payload: str) -> str:
    if kind not in _PACK_KINDS: raise _HandlerError(f"unknown object kind {kind!r}")
    if not isinstance(payload, str): raise TypeError("payload must be a string")
    return hashlib.sha256(kind.encode("ascii") + b"\0" + payload.encode("utf-8")).hexdigest()
@dataclass(frozen=True)
class _PackObject:
    """Typed UTF-8 object addressed by kind and payload."""
    kind: str; payload: str
    @property
    def id(self) -> str:
        return _object_id(self.kind, self.payload)
@dataclass(frozen=True)
class _PackFile:
    """Canonical sorted pack with a SHA-256 trailer checksum."""
    objects: tuple[_PackObject, ...]; checksum: str
    def to_bytes(self) -> bytes:
        body = _pack_body(self.objects); return body + hashlib.sha256(body).hexdigest().encode("ascii")
    def ids(self) -> tuple[str, ...]:
        return tuple(obj.id for obj in self.objects)
def _make_blob(text: str) -> _PackObject:
    return _PackObject("blob", text)
def _make_tree(mapping: Mapping[str, str]) -> _PackObject:
    if any(not isinstance(k, str) or not isinstance(v, str) or not _HEX64.match(v) for k, v in mapping.items()):
        raise _HandlerError("tree must map paths to SHA-256 ids")
    return _PackObject("tree", _canonical(dict(mapping)))
def _make_commit(tree_id: str, parents: Sequence[str] = (), message: str = "") -> _PackObject:
    if not _HEX64.match(tree_id) or any(not isinstance(p, str) or not _HEX64.match(p) for p in parents):
        raise _HandlerError("commit tree and parents must be SHA-256 ids")
    return _PackObject("commit", _canonical({"tree": tree_id, "parents": list(parents), "message": message}))
def _make_tag(name: str, target: str, message: str = "") -> _PackObject:
    if not _HEX64.match(target): raise _HandlerError("tag target must be a SHA-256 id")
    return _PackObject("tag", _canonical({"name": name, "target": target, "message": message}))
def _pack_body(objects: Sequence[_PackObject]) -> bytes:
    chunks = [_PACK_MAGIC]
    for obj in objects:
        payload = obj.payload.encode("utf-8"); chunks.extend([f"{obj.kind} {len(payload)}\n".encode("ascii"), payload])
    return b"".join(chunks)
def _write_pack(objects: Iterable[_PackObject]) -> _PackFile:
    unique: dict[str, _PackObject] = {}
    for obj in objects:
        if not isinstance(obj, _PackObject) or obj.kind not in _PACK_KINDS: raise _HandlerError("pack entries must be valid PackObject instances")
        unique[obj.id] = obj
    if not unique: raise _HandlerError("a pack must contain at least one object")
    ordered = tuple(unique[address] for address in sorted(unique))
    return _PackFile(ordered, hashlib.sha256(_pack_body(ordered)).hexdigest())
def _decode_pack(data: bytes) -> tuple[tuple[_PackObject, ...], list[str], str]:
    if not data.startswith(_PACK_MAGIC): return (), ["bad_magic"], ""
    if len(data) < len(_PACK_MAGIC) + 64: return (), ["truncated_checksum"], ""
    body, trailer = data[:-64], data[-64:]; computed = hashlib.sha256(body).hexdigest()
    trailer_text = trailer.decode("ascii", "ignore")
    problems = [] if _HEX64.match(trailer_text) and hmac.compare_digest(trailer_text, computed) else ["checksum_mismatch"]
    objects: list[_PackObject] = []; pos = len(_PACK_MAGIC)
    while pos < len(body):
        end = body.find(b"\n", pos)
        if end == -1: problems.append("truncated_header"); break
        parts = body[pos:end].decode("ascii", "replace").split(" ")
        if len(parts) != 2 or parts[0] not in _PACK_KINDS or not parts[1].isdigit(): problems.append("malformed_entry"); break
        length, start = int(parts[1]), end + 1
        if start + length > len(body): problems.append("truncated_payload"); break
        try: payload = body[start:start + length].decode("utf-8")
        except UnicodeDecodeError: problems.append("invalid_utf8"); break
        objects.append(_PackObject(parts[0], payload)); pos = start + length
    ids = [obj.id for obj in objects]
    if len(ids) != len(set(ids)): problems.append("duplicate_object")
    elif ids != sorted(ids): problems.append("unsorted_objects")
    return tuple(objects), problems, computed
def _verify_pack(pack: Any) -> dict[str, Any]:
    if isinstance(pack, _PackFile):
        problems, valid, ids = [], [], []
        for obj in pack.objects:
            if not isinstance(obj, _PackObject) or obj.kind not in _PACK_KINDS or not isinstance(obj.payload, str):
                problems.append("invalid_object"); continue
            valid.append(obj); ids.append(obj.id)
        if len(ids) != len(set(ids)): problems.append("duplicate_object")
        if ids != sorted(ids): problems.append("unsorted_objects")
        body = _pack_body(tuple(valid)); computed, stored = hashlib.sha256(body).hexdigest(), pack.checksum
        if not isinstance(stored, str) or not _HEX64.match(stored): problems.append("invalid_checksum")
        elif not hmac.compare_digest(stored, computed): problems.append("checksum_mismatch")
        return {"ok": not problems, "checksum": computed, "byte_size": len(body) + 64,
                "object_ids": tuple(ids), "problems": tuple(problems)}
    if isinstance(pack, (bytes, bytearray)):
        data = bytes(pack); objects, problems, computed = _decode_pack(data)
        return {"ok": not problems, "checksum": computed, "byte_size": len(data),
                "object_ids": tuple(obj.id for obj in objects), "problems": tuple(problems)}
    raise TypeError("pack must be a PackFile or bytes")
def _read_pack_index(pack: Any) -> dict[str, Any]:
    report = _verify_pack(pack)
    if not report["ok"]: raise _HandlerError("pack is invalid: " + ", ".join(report["problems"]))
    objects = tuple(pack.objects) if isinstance(pack, _PackFile) else _decode_pack(bytes(pack))[0]
    entries, offset = [], len(_PACK_MAGIC)
    for obj in objects:
        length = len(obj.payload.encode("utf-8"))
        entries.append({"object_id": obj.id, "kind": obj.kind, "offset": offset, "length": length})
        offset += len(f"{obj.kind} {length}\n".encode("ascii")) + length
    return {"checksum": report["checksum"], "byte_size": report["byte_size"], "entries": tuple(entries)}
def _gc_packs(packs: Iterable[_PackFile], roots: Iterable[str], dry_run: bool = True) -> dict[str, Any]:
    pack_list, union = list(packs), {}
    for pack in pack_list:
        for obj in pack.objects: union[obj.id] = obj
    root_set, reachable, problems = set(roots), set(), []
    queue, queued = deque(sorted(root_set)), set(root_set)
    while queue:
        oid = queue.popleft(); obj = union.get(oid)
        if obj is None:
            problems.append({"code": "missing_root" if oid in root_set else "missing_reference", "id": oid}); continue
        if oid in reachable: continue
        reachable.add(oid); refs: tuple[str, ...] = ()
        if obj.kind != "blob":
            try:
                data = json.loads(obj.payload)
                if obj.kind == "tag" and isinstance(data, dict) and isinstance(data.get("target"), str): refs = (data["target"],)
                elif obj.kind == "commit" and isinstance(data, dict): refs = (data["tree"], *data.get("parents", []))
                elif obj.kind == "tree" and isinstance(data, dict): refs = tuple(sorted(set(data.values())))
            except (ValueError, TypeError):
                problems.append({"code": "malformed_object", "id": oid}); continue
        for ref in sorted(refs):
            if not isinstance(ref, str) or not _HEX64.match(ref): problems.append({"code": "malformed_object", "id": oid})
            elif ref not in reachable and ref not in queued: queued.add(ref); queue.append(ref)
    kept, dropped = tuple(sorted(reachable)), tuple(sorted(set(union) - reachable)); ok = not problems
    repacked = _write_pack([union[oid] for oid in kept]) if ok and not dry_run and kept else None
    return {"ok": ok, "dry_run": dry_run, "kept": kept, "dropped": dropped, "repacked": repacked,
            "packs_before": len(pack_list), "packs_after": len(pack_list) if dry_run or not ok else int(repacked is not None),
            "problems": tuple(problems)}
@dataclass(frozen=True)
class _AuditEvent:
    """Immutable hash-chained audit event."""
    sequence: int; kind: str; actor: str; target: str
    detail: tuple[tuple[str, str], ...]; timestamp: int; prev_hash: str; event_hash: str
    def to_dict(self) -> dict[str, Any]:
        return {"sequence": self.sequence, "kind": self.kind, "actor": self.actor, "target": self.target,
                "detail": dict(self.detail), "timestamp": self.timestamp, "prev_hash": self.prev_hash, "event_hash": self.event_hash}
class _AuditLog:
    """Append-only log with an injected clock and stored anchors."""
    def __init__(self, clock: Callable[[], int]) -> None:
        if not callable(clock): raise TypeError("clock must be callable")
        self.clock, self.events, self.anchored_head, self.anchored_length = clock, [], _AUDIT_GENESIS, 0
def _audit_hash(sequence: int, kind: str, actor: str, target: str, detail: Mapping[str, str], timestamp: int, prev_hash: str) -> str:
    return _sha256(_canonical({"sequence": sequence, "kind": kind, "actor": actor, "target": target,
        "detail": {key: detail[key] for key in sorted(detail)}, "timestamp": timestamp, "prev_hash": prev_hash}))
def _append_audit(log: _AuditLog, kind: str, actor: str, target: str,
                  detail: Mapping[str, str] | None = None, timestamp: int | None = None) -> _AuditEvent:
    if kind not in _AUDIT_KINDS: raise _HandlerError(f"unknown event kind {kind!r}")
    if not isinstance(actor, str) or not _ACTOR_RE.match(actor): raise _HandlerError(f"invalid actor {actor!r}")
    if not isinstance(target, str) or not _TARGET_RE.match(target): raise _HandlerError(f"invalid target {target!r}")
    clean: dict[str, str] = {}
    for key, value in dict(detail or {}).items():
        if not isinstance(key, str) or not _DETAIL_KEY_RE.match(key) or not isinstance(value, str) or len(value) > 256:
            raise _HandlerError(f"invalid detail for {key!r}")
        clean[key] = value
    value_ts = log.clock() if timestamp is None else timestamp
    if isinstance(value_ts, bool) or not isinstance(value_ts, int) or value_ts < 0: raise _HandlerError("timestamp must be a non-negative integer")
    if log.events:
        last = log.events[-1]
        if value_ts < last.timestamp: raise _HandlerError("timestamp precedes the last event")
        sequence, prev_hash = last.sequence + 1, last.event_hash
    else: sequence, prev_hash = 1, _AUDIT_GENESIS
    digest = _audit_hash(sequence, kind, actor, target, clean, value_ts, prev_hash)
    event = _AuditEvent(sequence, kind, actor, target, tuple(sorted(clean.items())), value_ts, prev_hash, digest)
    log.events.append(event); log.anchored_head, log.anchored_length = digest, len(log.events); return event
def _verify_chain(source: _AuditLog | Sequence[_AuditEvent], expected_head: str | None = None,
                  expected_length: int | None = None) -> dict[str, Any]:
    anchored_head = anchored_length = None
    if isinstance(source, _AuditLog):
        events, anchored_head, anchored_length = list(source.events), source.anchored_head, source.anchored_length
    else: events = list(source)
    problems: list[dict[str, Any]] = []
    expected_prev, expected_sequence, last_ts, computed_head = _AUDIT_GENESIS, 1, None, _AUDIT_GENESIS
    for index, event in enumerate(events, 1):
        if not isinstance(event, _AuditEvent): raise TypeError("source must contain only audit events")
        if event.sequence != expected_sequence: problems.append({"code": "sequence_gap", "sequence": index})
        expected_sequence = event.sequence + 1
        if event.prev_hash != expected_prev: problems.append({"code": "prev_hash_mismatch", "sequence": index})
        digest = _audit_hash(event.sequence, event.kind, event.actor, event.target, dict(event.detail), event.timestamp, event.prev_hash)
        if not isinstance(event.event_hash, str) or not _HEX64.match(event.event_hash) or not hmac.compare_digest(event.event_hash, digest):
            problems.append({"code": "event_hash_mismatch", "sequence": index})
        if last_ts is not None and event.timestamp < last_ts: problems.append({"code": "timestamp_regression", "sequence": index})
        last_ts, expected_prev, computed_head = event.timestamp, event.event_hash, event.event_hash
    length = len(events)
    if anchored_length is not None and length != anchored_length: problems.append({"code": "length_mismatch", "sequence": length})
    if anchored_head is not None and computed_head != anchored_head: problems.append({"code": "head_mismatch", "sequence": length})
    if expected_length is not None and length != expected_length: problems.append({"code": "length_mismatch", "sequence": length})
    if expected_head is not None and computed_head != expected_head: problems.append({"code": "head_mismatch", "sequence": length})
    return {"ok": not problems, "length": length, "head_hash": computed_head, "problems": tuple(problems)}
def _audit_events(source: _AuditLog | Sequence[_AuditEvent]) -> list[_AuditEvent]:
    return list(source.events) if isinstance(source, _AuditLog) else list(source)
def _query_audit(source: _AuditLog | Sequence[_AuditEvent], kinds: Iterable[str] | None = None,
                 actor: str | None = None, target: str | None = None, since: int | None = None,
                 until: int | None = None, page: int = 1, page_size: int = 20, newest_first: bool = False) -> dict[str, Any]:
    events = _audit_events(source); kind_filter = None if kinds is None else set(kinds)
    if kind_filter is not None and not kind_filter <= set(_AUDIT_KINDS): raise _HandlerError("unknown kind in filter")
    if page < 1 or not 1 <= page_size <= 1000 or (since is not None and until is not None and since > until):
        raise _HandlerError("invalid audit pagination or bounds")
    filtered = [e for e in events if (kind_filter is None or e.kind in kind_filter)
                and (actor is None or e.actor == actor) and (target is None or e.target == target)
                and (since is None or e.timestamp >= since) and (until is None or e.timestamp <= until)]
    ordered = sorted(filtered, key=lambda e: e.sequence, reverse=newest_first)
    total, start = len(ordered), (page - 1) * page_size; pages = (total + page_size - 1) // page_size if total else 0
    return {"items": tuple(e.to_dict() for e in ordered[start:start + page_size]), "total": total,
            "page": page, "page_size": page_size, "pages": pages,
            "has_next": start + page_size < total, "has_previous": page > 1 and total > 0}
def _audit_summary(source: _AuditLog | Sequence[_AuditEvent], since: int | None = None, until: int | None = None) -> dict[str, Any]:
    events = _audit_events(source)
    if since is not None and until is not None and since > until: raise _HandlerError("since must not exceed until")
    matched = [e for e in events if (since is None or e.timestamp >= since) and (until is None or e.timestamp <= until)]
    kinds, actors, stamps = sorted({e.kind for e in matched}), sorted({e.actor for e in matched}), [e.timestamp for e in matched]
    return {"total": len(events), "matched": len(matched),
            "counts_by_kind": tuple((k, sum(1 for e in matched if e.kind == k)) for k in kinds),
            "counts_by_actor": tuple((a, sum(1 for e in matched if e.actor == a)) for a in actors),
            "unique_actors": len(actors), "unique_targets": len({e.target for e in matched}),
            "period_start": min(stamps) if stamps else None, "period_end": max(stamps) if stamps else None,
            "since": since, "until": until}
def _validate_demo_options(options: Mapping[str, Any]) -> dict[str, Any]:
    author, branch, tag = options.get("author", DEFAULT_AUTHOR), options.get("branch", DEFAULT_BRANCH), options.get("tag", DEFAULT_TAG)
    if not isinstance(author, str) or not _ACTOR_RE.match(author): raise SystemError("author must match [a-z0-9][a-z0-9._-]{0,31}")
    bad_branch = (not isinstance(branch, str) or branch == "trunk" or not _BRANCH_RE.match(branch) or ".." in branch
                  or "//" in branch or branch.endswith(".lock") or any(not p or p[0] == "." or p[-1] == "." for p in branch.split("/")))
    if bad_branch: raise SystemError("branch must be a valid non-trunk feature branch name")
    try: _parse_tag_name(tag)
    except (_HandlerError, TypeError) as exc: raise SystemError(f"tag must be a valid SemVer release tag: {exc}") from exc
    start, step = options.get("clock_start", DEFAULT_CLOCK_START), options.get("clock_step", DEFAULT_CLOCK_STEP)
    if isinstance(start, bool) or not isinstance(start, int) or start < 0: raise SystemError("clock_start must be a non-negative integer")
    if isinstance(step, bool) or not isinstance(step, int) or step <= 0: raise SystemError("clock_step must be a positive integer")
    return {"author": author, "branch": branch, "tag": tag, "clock_start": start, "clock_step": step}
def run_lifecycle(options: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Run the deterministic five-module repository lifecycle demo."""
    settings = _validate_demo_options(dict(options or {}))
    author, branch, tag = settings["author"], settings["branch"], settings["tag"]
    trace: list[dict[str, Any]] = []; checks: list[dict[str, Any]] = []; stages: dict[str, Any] = {}
    def step(module: str, capability: str, **details: Any) -> None:
        trace.append({"step": len(trace) + 1, "module": module, "capability": capability, **details})
    def check(name: str, condition: bool) -> None:
        checks.append({"name": name, "ok": bool(condition)})
        if not condition: raise _HandlerError(f"lifecycle check failed: {name}")
    try:
        store = _DocumentStore("lifecycle")
        seed_commit = store.commit("Seed lifecycle documents", {
            "design/keys.md": "Keys are content addresses.\n", "design/queue.md": "Queues are first in, first out.\n"}, author=author)
        step("example-repository", "commit", commit=seed_commit, branch="trunk"); store.fork(branch)
        feature_commit = store.commit("Add lifecycle notes", {
            "design/keys.md": "Keys are SHA-256 content addresses.\n", "design/notes.md": "Release notes are immutable tags.\n"},
            branch=branch, author=author)
        step("example-repository", "commit", commit=feature_commit, branch=branch)
        note_blob = store.commits[feature_commit]["tree"]["design/notes.md"]; note_text = store.read_blob(note_blob)
        step("example-repository", "read_blob", blob_id=note_blob, size=len(note_text))
        trunk_snapshot, feature_snapshot = store.checkout("trunk"), store.checkout(feature_commit)
        step("example-repository", "checkout", ref=branch, documents=len(feature_snapshot))
        check("document_store_content_addressed", note_blob == _sha256(note_text))
        check("document_store_checkout_isolated", "design/notes.md" not in trunk_snapshot and "design/notes.md" in feature_snapshot)
        stages["document_store"] = {"trunk_commit": seed_commit, "feature_commit": feature_commit, "blob_id": note_blob,
                                    "trunk_documents": sorted(trunk_snapshot), "feature_documents": sorted(feature_snapshot)}
        branches = _BranchStore()
        b_seed = branches.commit("trunk", "Seed branch workflow", {"design/keys.md": "Keys are content addresses.\n"}, author=author)
        branch_ref = branches.create_branch(branch, start_point="trunk")
        step("example-branch-repository", "create_branch", name=branch, target=branch_ref["target"])
        b_trunk = branches.commit("trunk", "Clarify queue ordering", {"design/queue.md": "Queues are FIFO.\n"}, author=author)
        b_feature = branches.commit(branch, "Add branch notes", {"design/notes.md": "Branch notes.\n"}, author=author)
        merge = branches.merge_branches("trunk", branch, message="Merge lifecycle branch", author=author)
        step("example-branch-repository", "merge_branches", kind=merge["kind"], commit=merge["commit_id"], conflicts=len(merge["conflicts"]))
        check("branch_three_way_merge", merge["kind"] == "three_way" and merge["commit_id"] is not None and not merge["conflicts"])
        history = branches.branch_history("trunk")
        step("example-branch-repository", "branch_history", count=len(history), head=history[0]["id"])
        check("branch_history_head", history[0]["id"] == merge["commit_id"] and history[0]["parents"] == (b_trunk, b_feature))
        deletion = branches.delete_branch(branch)
        step("example-branch-repository", "delete_branch", name=branch, merged=deletion["merged"], deleted=deletion["deleted"])
        check("branch_deleted_after_merge", deletion["deleted"] and deletion["merged"])
        stages["branches"] = {"name": branch, "seed_commit": b_seed, "trunk_commit": b_trunk, "feature_commit": b_feature,
            "merge_kind": merge["kind"], "merged_commit": merge["commit_id"], "history_length": len(history),
            "deleted": deletion["name"], "forced_removal": deletion["forced_removal"]}
        tags = _TagStore()
        for entry in history: tags.add_commit(entry["id"], entry["message"])
        merge_commit = merge["commit_id"]; created = tags.create_tag(tag, merge_commit, f"Release {tag}", tagger=author)
        step("example-tag-repository", "create_tag", name=created["name"], target=created["target"], checksum=created["checksum"])
        resolved = tags.resolve_tag(tag); step("example-tag-repository", "resolve_tag", name=resolved["name"])
        listed = tags.list_tags(); step("example-tag-repository", "list_tags", names=[item["name"] for item in listed])
        verification = tags.verify_tag(resolved, expected_checksum=resolved["checksum"], expected_target=merge_commit)
        step("example-tag-repository", "verify_tag", ok=verification["ok"], problems=len(verification["problems"]))
        check("tag_verified", verification["ok"] and resolved["target"] == merge_commit)
        stages["tags"] = {"name": created["name"], "target": created["target"], "checksum": created["checksum"],
            "listed": [item["name"] for item in listed], "verified": verification["ok"], "problems": list(verification["problems"])}
        blobs: dict[str, _PackObject] = {}
        for snapshot in (trunk_snapshot, feature_snapshot):
            for path in sorted(snapshot):
                blob = _make_blob(snapshot[path]); blobs[blob.id] = blob
        trunk_tree = _make_tree({p: _make_blob(c).id for p, c in sorted(trunk_snapshot.items())})
        feature_tree = _make_tree({p: _make_blob(c).id for p, c in sorted(feature_snapshot.items())})
        pack_commit1 = _make_commit(trunk_tree.id, (), "Seed lifecycle documents")
        pack_commit2 = _make_commit(feature_tree.id, (pack_commit1.id,), "Add lifecycle notes")
        pack_tag_obj = _make_tag(tag, pack_commit2.id, f"Release {tag}")
        pack = _write_pack([*blobs.values(), trunk_tree, feature_tree, pack_commit1, pack_commit2, pack_tag_obj])
        step("example-pack-repository", "write_pack", objects=len(pack.objects), checksum=pack.checksum)
        pack_report, byte_report = _verify_pack(pack), _verify_pack(pack.to_bytes())
        step("example-pack-repository", "verify_pack", ok=pack_report["ok"] and byte_report["ok"], problems=len(byte_report["problems"]))
        check("pack_verified", pack_report["ok"] and byte_report["ok"])
        pack_index = _read_pack_index(pack)
        step("example-pack-repository", "read_pack_index", entries=len(pack_index["entries"]), byte_size=pack_index["byte_size"])
        check("pack_index_entries", len(pack_index["entries"]) == len(pack.objects))
        orphan_blob = _make_blob("orphan\n"); orphan_tree = _make_tree({"orphan.md": orphan_blob.id})
        orphan_commit = _make_commit(orphan_tree.id, (), "Orphan commit"); extra_pack = _write_pack([orphan_blob, orphan_tree, orphan_commit])
        gc_report = _gc_packs([pack, extra_pack], sorted([pack_tag_obj.id, pack_commit2.id]), dry_run=False)
        step("example-pack-repository", "gc_packs", kept=len(gc_report["kept"]), dropped=len(gc_report["dropped"]),
             repacked=gc_report["repacked"] is not None)
        check("pack_gc_repacked", gc_report["ok"] and gc_report["repacked"] is not None
              and _verify_pack(gc_report["repacked"])["ok"] and gc_report["repacked"].ids() == gc_report["kept"])
        stages["packs"] = {"checksum": pack.checksum, "object_count": len(pack.objects),
            "verified": bool(pack_report["ok"] and byte_report["ok"]), "index_entries": len(pack_index["entries"]),
            "gc_kept": len(gc_report["kept"]), "gc_dropped": len(gc_report["dropped"]),
            "repacked_checksum": gc_report["repacked"].checksum if gc_report["repacked"] is not None else None}
        clock_state = {"now": settings["clock_start"]}
        def clock() -> int:
            value = clock_state["now"]; clock_state["now"] += settings["clock_step"]; return value
        log = _AuditLog(clock)
        _append_audit(log, "commit", author, b_feature, {"path": "design/notes.md"})
        _append_audit(log, "checkout", author, "refs/heads/trunk")
        _append_audit(log, "ref_update", author, "refs/heads/trunk", {"from": b_trunk, "to": merge_commit})
        _append_audit(log, "tag", "release-bot", tag, {"target": merge_commit})
        step("example-audit-repository", "append_audit", events=len(log.events), head=log.anchored_head)
        chain = _verify_chain(log, expected_head=log.anchored_head, expected_length=len(log.events))
        step("example-audit-repository", "verify_chain", ok=chain["ok"], length=chain["length"], problems=len(chain["problems"]))
        check("audit_chain_verified", chain["ok"] and chain["length"] == 4)
        page = _query_audit(log, kinds=["commit", "tag"])
        step("example-audit-repository", "query_audit", total=page["total"], items=len(page["items"]))
        check("audit_query_filtered", page["total"] == 2)
        summary = _audit_summary(log)
        step("example-audit-repository", "audit_summary", total=summary["total"], matched=summary["matched"], unique_actors=summary["unique_actors"])
        check("audit_summary_counts", summary["total"] == 4 and summary["matched"] == 4)
        stages["audit"] = {"head": chain["head_hash"], "length": chain["length"], "verified": chain["ok"],
            "query_total": page["total"], "summary_total": summary["total"],
            "kinds": [name for name, _ in summary["counts_by_kind"]],
            "period_start": summary["period_start"], "period_end": summary["period_end"]}
        return {"ok": True, "author": author, "branch": branch, "tag": tag, "stages": stages,
                "checks": checks, "trace": trace, "errors": [], "diagnostics": []}
    except (KeyError, TypeError, ValueError) as exc:
        return {"ok": False, "author": author, "branch": branch, "tag": tag, "stages": stages,
                "checks": checks, "trace": trace, "errors": [f"{type(exc).__name__}: {exc}"],
                "diagnostics": [Diagnostic("error", "LIFECYCLE_FAILURE", str(exc)).to_dict()]}
def run_system(mode: str = "demo", payload: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """Validate the composition and run validate, inventory, or demo mode."""
    if mode not in VALID_MODES: raise SystemError(f"unknown mode: {mode}")
    report = validate_composition()
    errors = [d.format() for d in report.diagnostics if d.severity == "error"]
    warnings = [d.format() for d in report.diagnostics if d.severity == "warning"]
    result: dict[str, Any] = {"status": report.status, "mode": mode, "modules": list(report.modules),
        "order": list(report.order), "capabilities": list(report.capabilities), "edges": [list(edge) for edge in report.edges],
        "dependencies": {k: list(v) for k, v in report.dependencies.items()},
        "diagnostics": [d.to_dict() for d in report.diagnostics], "errors": errors, "warnings": warnings}
    if not report.ok: result["reason"] = "invalid composition"; return result
    if mode in ("validate", "inventory"): result["inventory"] = inventory(); return result
    if payload is not None and not isinstance(payload, Mapping):
        result.update(status="error", reason="invalid payload", errors=errors + ["INVALID_PAYLOAD: payload must be an object"]); return result
    options = dict(payload or {}); unknown = sorted(set(options) - DEMO_PAYLOAD_KEYS)
    if unknown:
        result.update(status="error", reason="unknown payload keys", errors=errors + [f"INVALID_PAYLOAD: unknown keys {', '.join(unknown)}"]); return result
    try: outcome = run_lifecycle(options)
    except SystemError as exc:
        result.update(status="error", reason="invalid demo options", errors=errors + [f"INVALID_REQUEST: {exc}"]); return result
    result["result"], result["trace"] = outcome, outcome["trace"]
    result["diagnostics"] = result["diagnostics"] + outcome["diagnostics"]
    if not outcome["ok"]:
        result.update(status="error", reason="lifecycle verification failed", errors=errors + outcome["errors"])
    return result
```

## Tests

### Input

```yaml
mode: demo
payload:
  branch: feature/lifecycle
  tag: v1.0.0
```

### Expected

```yaml
status: ok
module_count: 5
merge_kind: three_way
audit_verified: true
```

```python
from dataclasses import replace


def test_repository_composition():
    report = validate_composition()
    assert report.ok and report.modules == tuple(MODULES) and report.order == tuple(MODULES)
    assert len(report.order) == 5 and len(report.edges) == 4
    assert set(REPOSITORY_CAPABILITIES) <= set(report.capabilities)
    assert set(SYSTEM_CAPABILITIES) <= set(CAPABILITIES) and len(set(CAPABILITIES)) == len(CAPABILITIES)


def test_registry_validation_errors():
    duplicate = REPOSITORIES + (REPOSITORIES[0],)
    assert "DUPLICATE_REPOSITORY_ID" in {d.code for d in validate_registry(duplicate)}
    conflict = REPOSITORIES + (replace(REPOSITORIES[0], id="example-extra", capabilities=("commit",), requires=()),)
    assert "CAPABILITY_CONFLICT" in {d.code for d in validate_registry(conflict)}
    local = replace(REPOSITORIES[0], id="example-local", capabilities=("commit", "commit"), requires=())
    assert "DUPLICATE_LOCAL_CAPABILITY" in {d.code for d in validate_registry((local,))}
    empty = replace(REPOSITORIES[0], id="example-empty", name=" ", contract="", lifecycle_stage="",
                    versioning="", integrity="", ownership="", inputs=(), outputs=(), capabilities=())
    assert {"EMPTY_REPOSITORY_NAME", "EMPTY_CONTRACT", "EMPTY_LIFECYCLE_STAGE", "EMPTY_VERSIONING_GUARANTEE",
            "EMPTY_INTEGRITY_GUARANTEE", "EMPTY_OWNERSHIP_GUARANTEE", "EMPTY_INPUTS", "EMPTY_OUTPUTS",
            "EMPTY_CAPABILITIES"} <= {d.code for d in validate_registry((empty,))}
    broken = replace(REPOSITORIES[0], id="example-broken", capabilities=("broken_cap",), requires=("missing",))
    assert "UNKNOWN_REQUIREMENT" in {d.code for d in validate_registry((broken,))}
    own = replace(REPOSITORIES[0], id="example-self", capabilities=("self_cap",), requires=("example-self",))
    assert "SELF_REQUIREMENT" in {d.code for d in validate_registry((own,))}
    assert "EMPTY_REPOSITORY_ID" in {d.code for d in validate_registry((replace(REPOSITORIES[0], id="  ", capabilities=("x",), requires=()),))}


def test_edges_and_cycles():
    a = replace(REPOSITORIES[0], id="a", capabilities=("a1",), requires=("b",))
    b = replace(REPOSITORIES[1], id="b", capabilities=("b1",), requires=("a",))
    order, diagnostics = topological_order((a, b), ())
    assert order == () and any(d.code == "REPOSITORY_CYCLE" for d in diagnostics)
    report = validate_composition((a, b), (("a", "missing"),))
    assert not report.ok and {"DANGLING_EDGE_TARGET", "REPOSITORY_CYCLE"} <= {d.code for d in report.diagnostics}
    edge_codes = {d.code for d in validate_edges((("a", "a"), ("a", "b"), ("a", "b"), ("missing", "a")), ("a", "b"))}
    assert {"SELF_EDGE", "DUPLICATE_EDGE", "DANGLING_EDGE_SOURCE"} <= edge_codes


def test_validate_and_inventory_modes():
    validated = run_system("validate")
    assert validated["status"] == "ok" and validated["modules"] == MODULES
    assert validated["capabilities"] == CAPABILITIES and validated["edges"] == [list(e) for e in EDGES]
    assert validated["inventory"]["count"] == 5 and validated["inventory"]["order"] == MODULES
    assert validated["inventory"]["capabilities"]["commit"] == ["example-repository"]
    inv = run_system("inventory")
    assert inv["status"] == "ok" and inv["mode"] == "inventory"
    assert [i["id"] for i in inv["inventory"]["repositories"]] == MODULES
    assert all(i["integrity"] and i["ownership"] and i["versioning"] for i in inv["inventory"]["repositories"])


def test_demo_lifecycle_and_trace():
    result = run_system("demo")
    assert result["status"] == "ok" and result["errors"] == []
    outcome = result["result"]
    assert outcome["ok"] and outcome["errors"] == [] and all(c["ok"] for c in outcome["checks"])
    stages = outcome["stages"]
    assert stages["document_store"]["blob_id"] == _sha256("Release notes are immutable tags.\n")
    assert stages["branches"]["merge_kind"] == "three_way" and stages["branches"]["history_length"] == 4
    assert stages["branches"]["deleted"] == "feature/lifecycle"
    assert stages["tags"]["verified"] and stages["tags"]["listed"] == ["v1.0.0"]
    assert stages["packs"]["verified"] and stages["packs"]["gc_dropped"] == 3 and stages["packs"]["gc_kept"] == 9
    assert stages["audit"]["verified"] and stages["audit"]["length"] == 4
    assert stages["audit"]["period_start"] == 1000 and stages["audit"]["period_end"] == 1030
    trace = result["trace"]
    assert trace == outcome["trace"] and {i["step"] for i in trace} == set(range(1, len(trace) + 1))
    assert {i["module"] for i in trace} == set(MODULES) and {i["capability"] for i in trace} == set(REPOSITORY_CAPABILITIES)
    assert len(trace) == 20 and run_system("demo") == result


def test_demo_options_and_errors():
    custom = run_system("demo", {"author": "alice", "branch": "feature/custom", "tag": "v2.1.0-rc.1", "clock_start": 2000, "clock_step": 5})
    assert custom["status"] == "ok" and custom["result"]["branch"] == "feature/custom"
    assert custom["result"]["stages"]["tags"]["listed"] == ["v2.1.0-rc.1"]
    assert custom["result"]["stages"]["audit"]["period_start"] == 2000 and custom["result"]["stages"]["audit"]["period_end"] == 2015
    try: run_system("deploy")
    except ValueError: pass
    else: raise AssertionError("unknown mode must be rejected")
    assert run_system("demo", "not-an-object")["status"] == "error"
    bad_key = run_system("demo", {"nope": 1})
    assert bad_key["status"] == "error" and "INVALID_PAYLOAD" in bad_key["errors"][0]
    for bad in ({"branch": "trunk"}, {"branch": "Bad Name"}, {"tag": "1.2.3"}, {"author": "Bad Name"},
                {"clock_start": -1}, {"clock_step": 0}, {"clock_start": True}):
        invalid = run_system("demo", bad)
        assert invalid["status"] == "error" and "INVALID_REQUEST" in invalid["errors"][0]


def test_reference_handler_semantics():
    store = _DocumentStore("t"); first = store.commit("first", {"design/keys.md": "keys\n"})
    assert len(first) == 64 and store.checkout(first) == {"design/keys.md": "keys\n"}
    try: store.commit("bad", {"charter/why.md": "x\n"})
    except _HandlerError as exc: assert "office-of-the-chief" in str(exc)
    else: raise AssertionError("ownership refusal expected")
    try: store.read_blob("0" * 64)
    except KeyError: pass
    else: raise AssertionError("unknown blob must fail")
    branches = _BranchStore(); branches.commit("trunk", "seed", {"a.md": "a\n"})
    branches.create_branch("feature/a", start_point="trunk"); branches.create_branch("feature/b", start_point="trunk")
    branches.commit("feature/a", "left", {"a.md": "left\n"}); branches.commit("feature/b", "right", {"a.md": "right\n"})
    conflict = branches.merge_branches("feature/a", "feature/b")
    assert conflict["kind"] == "conflict" and conflict["conflicts"] == [{"path": "a.md", "kind": "both_modified"}]
    assert branches.delete_branch("feature/b", force=True)["forced_removal"] is True
    tags = _TagStore(); tags.add_commit(first)
    for name in ("v1.0.0", "v1.0.0-rc.1", "v1.2.0"): tags.create_tag(name, first, f"Release {name}")
    assert [t["name"] for t in tags.list_tags()] == ["v1.0.0-rc.1", "v1.0.0", "v1.2.0"]
    assert [t["name"] for t in tags.list_tags(descending=True, limit=1)] == ["v1.2.0"]
    tampered = dict(tags.resolve_tag("v1.0.0"), message="tampered")
    assert "checksum_mismatch" in tags.verify_tag(tampered)["problems"]
    blob = _make_blob("alpha\n"); pack = _write_pack([blob])
    assert _verify_pack(pack)["ok"] and _verify_pack(pack.to_bytes())["ok"]
    assert not _verify_pack(pack.to_bytes()[:-64] + b"0" * 64)["ok"]
    assert len(_read_pack_index(pack.to_bytes())["entries"]) == 1
    assert _gc_packs([pack], [blob.id], dry_run=False)["repacked"] == pack
    ticks = iter([100, 105, 110]); log = _AuditLog(lambda: next(ticks))
    _append_audit(log, "commit", "alice", "a" * 64); _append_audit(log, "tag", "alice", "v1.0.0")
    _append_audit(log, "checkout", "alice", "refs/heads/trunk")
    assert _verify_chain(log)["ok"] and _audit_summary(log)["matched"] == 3
    events = list(log.events); corrupted = [replace(events[0], actor="mallory"), events[1], events[2]]
    assert "event_hash_mismatch" in {p["code"] for p in _verify_chain(corrupted)["problems"]}
    assert _query_audit(log, newest_first=True, page_size=2)["items"][0]["sequence"] == 3
```

## Examples

```python
report = run_system("demo")
print(report["status"], report["result"]["stages"]["branches"]["merge_kind"],
      report["result"]["stages"]["packs"]["gc_dropped"], len(report["trace"]))
print(run_system("inventory")["inventory"]["order"])
```

## Conformance

- Five modules are composed with frontmatter dependencies and descriptor guarantees.
- Duplicate ids, local capabilities, capability conflicts, empty fields, unknown or self
  requirements, dangling edges, self edges, duplicate edges, and cycles are diagnosed.
- Ordering is deterministic and matches store, branch, tag, pack, audit.
- Demo mode exercises all 19 module capabilities with SHA-256 addressing, injected clock,
  structured checks, errors, diagnostics, and an ordered trace.
- All modes are deterministic, offline, stdlib-only, and free of filesystem side effects.

## Failure Modes

| Condition | Diagnostic Code | Remedy |
|-----------|-----------------|--------|
| Duplicate module id | `DUPLICATE_REPOSITORY_ID` | Remove or rename the duplicate |
| Capability conflict | `CAPABILITY_CONFLICT` | Keep capability names unique |
| Duplicate local capability | `DUPLICATE_LOCAL_CAPABILITY` | Remove the repeated entry |
| Empty descriptor field | `EMPTY_*` | Document every descriptor field |
| Unknown or self requirement | `UNKNOWN_REQUIREMENT` / `SELF_REQUIREMENT` | Fix the dependency id |
| Bad edge | `DANGLING_EDGE_*` / `SELF_EDGE` / `DUPLICATE_EDGE` | Use distinct declared modules |
| Cycle | `REPOSITORY_CYCLE` | Remove the back edge |
| Invalid mode or payload | `SystemError` / `INVALID_PAYLOAD` | Use supported modes and keys |
| Invalid demo option | `INVALID_REQUEST` | Use valid actor, branch, tag, clock |
| Handler failure | `LIFECYCLE_FAILURE` | Inspect errors and trace |

## Quick Reference

- `REPOSITORIES`, `MODULES`, `CAPABILITIES`, `EDGES`: composition metadata.
- `validate_registry()`, `validate_edges()`, `validate_composition()`: graph validation.
- `topological_order()`, `inventory()`: deterministic order and descriptor report.
- `run_lifecycle(options)`: deterministic five-stage repository lifecycle.
- `run_system(mode, payload)`: run `validate`, `inventory`, or `demo`.

## Related Modules

- [Document Store Repository](./modules/repository.mam)
- [Branch and Merge Repository](./modules/branch-repository.mam)
- [Release Tag Repository](./modules/tag-repository.mam)
- [Pack Index Repository](./modules/pack-repository.mam)
- [Repository Audit Log](./modules/audit-repository.mam)

## References

- [repository README](./README.md)
- [Examples index](../README.md)
- [MAM specification](../../../spec/SPEC.md)
- [MAM spec system composition](../../../spec/SPEC.mam)
