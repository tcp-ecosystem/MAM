---
# MAM Metadata
id: example-branch-repository
name: Branch and Merge Repository
version: 2.0.0
type: repository

author: MAM Team

description: >
  A content-addressed branch and merge repository: branch refs point to
  immutable commit hashes, merges classify up-to-date, fast-forward and
  three-way plans with deterministic conflict reports, history walks reachable
  commits newest first, and deletion refuses checked-out, protected or
  unmerged branches without force.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - repository
  - branch
  - merge

dependencies: []

capabilities:
  - create_branch
  - merge_branches
  - branch_history
  - delete_branch

permissions:
  filesystem:
    - read
---

# Branch and Merge Repository

## Purpose

A branch is a movable name for one immutable commit. This module models a pure
in-memory repository where commits are addressed by SHA-256 over canonical
content, refs are the only mutable state, and merges are explicit plans before
any ref moves. `merge_branches` returns `up_to_date`, `fast_forward`,
`three_way`, or `conflict` with sorted conflicts and no mutation on failure.
No network, filesystem, clock, or random source is consulted.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | Yes | Branch name to create, inspect, or delete |
| start_point | string | No | Branch name or commit id a new branch starts from |
| target | string | Yes | Branch that receives a merge |
| source | string | Yes | Branch whose commits are merged into `target` |
| message | string | No | Single-line commit message for a merge commit |
| author | string | No | Author identifier, defaults to `mam-team` |
| force | boolean | No | Allow deleting an unmerged branch, defaults to `false` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| branch_ref | object | `name`, `target`, `source`, `checked_out` for the new ref |
| merge_result | object | `MergeResult` with kind, plan, heads, tree, and conflicts |
| history | list | Records with `id`, `parents`, `message`, `author`, `tree_size`, `distance`, `is_head` |
| deletion | object | `name`, `target`, `merged`, `forced_removal`, `deleted` |

## Capabilities

### create_branch
Create a branch ref at a head or commit id; validate name, resolve start point.

### merge_branches
Merge `source` into `target`; conflicts sort by path and never move refs.

### branch_history
List reachable commits nearest first by head distance, then commit id.

### delete_branch
Delete a ref after safety checks; `force` only overrides unmerged refusals.

## Contents

- `commits`: immutable `Commit` records keyed by content address; each stores
  sorted `(path, blob_id)` pairs where blob ids are SHA-256 of document text.
- `branches`: mutable ref map from name to commit id or `None`; `protected`
  names are never deleted and `checked_out` names the current branch.

## Layout

- Commit identity covers ordered parents, sorted tree map, message and author.
- Branch names match `[a-z][a-z0-9._/-]{0,63}` without `..`, `//`, `.lock`, or
  dot components; tree paths reject absolute paths, `..`, trailing slash.
- Merge base minimizes total distance from both heads, then target distance,
  then commit id; `trunk` is the protected default branch.

## Versioning Strategy

- Branch refs move forward; existing commit ids are never rewritten.
- Recreating canonical content reuses the record and moves only the ref.
- Fast-forward merges add no commit; three-way merges record both parent heads.
- Deleting a ref never deletes commits, so historical ids stay resolvable.

## Contribution Rules

- Validate every branch name before creating a ref; merge messages default to
  `Merge branch '<source>' into '<target>'` and must be one non-empty line.
- Conflicts never mutate refs or the store; deleting unmerged work requires
  `force=True`, while checked-out and protected branches stay non-deletable.

## Integrity

- `commit_id` is a pure SHA-256 over compact sorted-key canonical JSON; every
  parent must exist and commit records are immutable.
- Conflicts carry base, target, and source blob ids plus `both_modified`,
  `add_add`, `modify_delete`, or `delete_modify`; trees stay sorted.

## Rules

- Raise `TypeError` for wrong types and `BranchError` with frozen
  `Diagnostic(code, branch, message)` items for semantic failures.
- `trunk` exists at construction and is protected; more branches may be added.
- `create_branch` refuses duplicate names, invalid names, unknown start points;
  an unborn branch has `None` head, empty history, and merges count as merged.
- Merging a branch with itself or an unknown branch is refused; an unborn
  target fast-forwards, and an unborn or already-merged source is `up_to_date`.
- Only a conflict-free `three_way` merge commits and advances the ref; commits
  need one path change, valid paths, string content, message, and author.

## Workflow

```mermaid
flowchart TD
    A[create_branch validates name and start point] --> B[commit content-addressed snapshots]
    B --> C[merge_branches resolves both heads]
    C --> D[find deterministic merge base]
    D --> E{heads equal or source merged}
    E -->|yes| F[up_to_date]
    E -->|no| G{base equals target head}
    G -->|yes| H[fast_forward target ref]
    G -->|no| I[three-way tree merge]
    I --> J{conflicts}
    J -->|yes| K[sorted conflict report, refs unchanged]
    J -->|no| L[merge commit, advance ref, history]
```

## Python
```python
"""Deterministic branch and merge repository over content-addressed commits."""
import hashlib
import json
import re
from collections import deque
from dataclasses import dataclass
from typing import Any, Mapping, NamedTuple, Sequence
BRANCH_RE = re.compile(r"^[a-z][a-z0-9._/-]{0,63}$")
AUTHOR_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")
PATH_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
DEFAULT_BRANCH = "trunk"
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem emitted by a branch operation."""
    code: str
    branch: str
    message: str
class BranchError(ValueError):
    """Semantic branch or merge failure carrying immutable diagnostics."""
    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))
class Commit(NamedTuple):
    """Immutable content-addressed snapshot with ordered parents."""
    id: str
    parents: tuple[str, ...]
    tree: tuple[tuple[str, str], ...]
    message: str
    author: str
class Conflict(NamedTuple):
    """One path neither merge side resolves automatically."""
    path: str
    kind: str
    base: str | None
    target: str | None
    source: str | None
@dataclass(frozen=True)
class MergeResult:
    """Deterministic merge plan and outcome."""
    kind: str
    base_commit: str | None
    target_before: str | None
    source_before: str | None
    target_after: str | None
    commit_id: str | None
    merged_tree: tuple[tuple[str, str], ...]
    conflicts: tuple[Conflict, ...]
    plan: tuple[str, ...]
def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
def _repo(value: Any) -> "BranchRepository":
    if not isinstance(value, BranchRepository): raise TypeError("repo must be a BranchRepository")
    return value
def _name(value: Any, role: str = "branch") -> str:
    if not isinstance(value, str): raise TypeError(f"{role} name must be a string")
    return value
def _branch_name(value: Any) -> str:
    name = _name(value)
    bad = ".." in name or "//" in name or name.endswith(".lock")
    bad = bad or any(not p or p[0] == "." or p[-1] == "." for p in name.split("/"))
    if not BRANCH_RE.match(name) or bad: raise BranchError([Diagnostic("invalid_branch_name", name, f"invalid branch name {name!r}")])
    return name
def _message(value: Any, role: str = "commit") -> str:
    if not isinstance(value, str): raise TypeError(f"{role} message must be a string")
    text = value.strip()
    if not text or "\n" in text or "\r" in text: raise BranchError([Diagnostic("invalid_message", "", f"{role} message must be one line")])
    return text
def _match(value: Any, role: str, pattern: re.Pattern[str], code: str) -> str:
    if not isinstance(value, str): raise TypeError(f"{role} must be a string")
    if not pattern.match(value): raise BranchError([Diagnostic(code, "", f"invalid {role} {value!r}")])
    return value
def _author(value: Any) -> str:
    return _match(value, "author", AUTHOR_RE, "invalid_author")
def _path(value: Any) -> str:
    text = _match(value, "tree path", PATH_RE, "invalid_path")
    if ".." in text or "//" in text or text.endswith("/"): raise BranchError([Diagnostic("invalid_path", "", f"invalid tree path {value!r}")])
    return text
def commit_id(parents: Sequence[str], tree: Mapping[str, str], message: str, author: str) -> str:
    """Return the content address for a commit payload."""
    payload = {"parents": list(parents), "tree": {p: tree[p] for p in sorted(tree)},
               "message": message, "author": author}
    return _sha256(json.dumps(payload, separators=(",", ":"), sort_keys=True, ensure_ascii=True))
class BranchRepository:
    """In-memory repository of immutable commits and movable branch refs."""
    def __init__(self, default_branch: str = DEFAULT_BRANCH) -> None:
        self.default_branch = _branch_name(default_branch)
        self.commits: dict[str, Commit] = {}
        self.branches: dict[str, str | None] = {self.default_branch: None}
        self.protected: set[str] = {self.default_branch}
        self.checked_out: str = self.default_branch
    def _store(self, parents: tuple[str, ...], tree: Mapping[str, str],
               message: str, author: str) -> str:
        for parent in parents:
            if parent not in self.commits: raise BranchError([Diagnostic("unknown_parent", "", f"parent {parent!r} is not stored")])
        clean: dict[str, str] = {}
        for raw in sorted(tree):
            blob = tree[raw]
            if not isinstance(blob, str): raise TypeError("tree values must be blob id strings")
            if not SHA_RE.match(blob): raise BranchError([Diagnostic("invalid_blob", "", f"blob id for {raw!r} is not SHA-256")])
            clean[_path(raw)] = blob
        text, who = _message(message), _author(author)
        address = commit_id(parents, clean, text, who)
        if address not in self.commits:
            self.commits[address] = Commit(address, parents, tuple(sorted(clean.items())), text, who)
        return address
    def commit(self, branch: str, message: str, changes: Mapping[str, str],
               author: str = "mam-team") -> str:
        return record_commit(self, branch, message, changes, author)
def _head(repo: BranchRepository, name: Any) -> str | None:
    name = _name(name)
    if name not in repo.branches: raise BranchError([Diagnostic("unknown_branch", name, f"no branch named {name!r}")])
    return repo.branches[name]
def record_commit(repo: BranchRepository, branch: str, message: str,
                  changes: Mapping[str, str], author: str = "mam-team") -> str:
    """Append a content-addressed snapshot to a branch and return its id."""
    repo, branch = _repo(repo), _name(branch)
    if branch not in repo.branches: raise BranchError([Diagnostic("unknown_branch", branch, f"no branch named {branch!r}")])
    if not isinstance(changes, Mapping): raise TypeError("changes must be a mapping of path to content")
    if not changes: raise BranchError([Diagnostic("empty_changes", branch, "a commit must change at least one path")])
    parent = repo.branches[branch]
    tree = dict(repo.commits[parent].tree) if parent is not None else {}
    for raw in sorted(changes):
        if not isinstance(changes[raw], str): raise TypeError("document content must be a string")
        tree[_path(raw)] = _sha256(changes[raw])
    address = repo._store((parent,) if parent is not None else (), tree, message, author)
    repo.branches[branch] = address
    return address
def create_branch(repo: BranchRepository, name: str, start_point: str | None = None,
                  checkout: bool = False) -> dict[str, Any]:
    """Create a branch ref from a branch name or commit id."""
    repo, name = _repo(repo), _branch_name(name)
    if not isinstance(checkout, bool): raise TypeError("checkout must be a boolean")
    if name in repo.branches: raise BranchError([Diagnostic("duplicate_branch", name, f"branch {name!r} already exists")])
    source = start_point if start_point is not None else repo.checked_out
    if not isinstance(source, str): raise TypeError("start_point must be a string")
    if start_point is None or start_point in repo.branches:
        target = repo.branches[source]
    elif start_point in repo.commits:
        target = start_point
    else:
        raise BranchError([Diagnostic("unknown_start_point", name, f"unknown start point {start_point!r}")])
    repo.branches[name] = target
    if checkout:
        repo.checked_out = name
    return {"name": name, "target": target, "source": source, "checked_out": repo.checked_out == name}
def _distances(repo: BranchRepository, start: str | None) -> dict[str, int]:
    if start is None:
        return {}
    distances: dict[str, int] = {start: 0}
    queue: deque[str] = deque([start])
    while queue:
        current = queue.popleft()
        for parent in repo.commits[current].parents:
            if parent not in distances:
                distances[parent] = distances[current] + 1
                queue.append(parent)
    return distances
def _merge_base(repo: BranchRepository, target: str | None, source: str | None) -> str | None:
    if target is None or source is None:
        return None
    left, right = _distances(repo, target), _distances(repo, source)
    common = set(left) & set(right)
    if not common:
        return None
    return min(common, key=lambda cid: (left[cid] + right[cid], left[cid], cid))
def _merge_trees(base: Mapping[str, str], target: Mapping[str, str],
                 source: Mapping[str, str]) -> tuple[dict[str, str], tuple[Conflict, ...]]:
    merged: dict[str, str] = {}
    conflicts: list[Conflict] = []
    for path in sorted(set(base) | set(target) | set(source)):
        base_blob, target_blob, source_blob = base.get(path), target.get(path), source.get(path)
        if target_blob == source_blob:
            if target_blob is not None: merged[path] = target_blob
        elif target_blob == base_blob:
            if source_blob is not None: merged[path] = source_blob
        elif source_blob == base_blob:
            if target_blob is not None: merged[path] = target_blob
        else:
            kind = ("add_add" if base_blob is None else "delete_modify" if target_blob is None
                    else "modify_delete" if source_blob is None else "both_modified")
            conflicts.append(Conflict(path, kind, base_blob, target_blob, source_blob))
    return merged, tuple(conflicts)
def merge_branches(repo: BranchRepository, target: str, source: str,
                   message: str | None = None, author: str = "mam-team") -> MergeResult:
    """Merge source into target and return the deterministic merge plan."""
    repo = _repo(repo)
    target, source = _name(target, "target branch"), _name(source, "source branch")
    target_head, source_head = _head(repo, target), _head(repo, source)
    if target == source: raise BranchError([Diagnostic("same_branch", target, "cannot merge a branch into itself")])
    clean_author = _author(author)
    clean_message = _message(message if message is not None else
                             f"Merge branch '{source}' into '{target}'", "merge")
    if target_head == source_head or source_head is None:
        base = target_head if target_head == source_head else None
        return MergeResult("up_to_date", base, target_head, source_head, target_head, None,
                       (), (), ("resolve_heads", "up_to_date"))
    base = _merge_base(repo, target_head, source_head)
    if target_head is None or target_head == base:
        repo.branches[target] = source_head
        return MergeResult("fast_forward", base, target_head, source_head, source_head, source_head,
                       repo.commits[source_head].tree, (), ("classify_fast_forward",))
    if source_head == base:
        return MergeResult("up_to_date", base, target_head, source_head, target_head, None,
                       repo.commits[target_head].tree, (), ("source_already_merged",))
    base_tree = dict(repo.commits[base].tree) if base is not None else {}
    merged_tree, conflicts = _merge_trees(
        base_tree, dict(repo.commits[target_head].tree), dict(repo.commits[source_head].tree))
    sorted_tree = tuple(sorted(merged_tree.items()))
    if conflicts:
        return MergeResult("conflict", base, target_head, source_head, target_head, None,
                       sorted_tree, conflicts, ("find_merge_base", "merge_trees", "report_conflicts"))
    merge_commit = repo._store((target_head, source_head), merged_tree, clean_message, clean_author)
    repo.branches[target] = merge_commit
    return MergeResult("three_way", base, target_head, source_head, merge_commit, merge_commit,
                   sorted_tree, (), ("find_merge_base", "merge_trees", "create_merge_commit", "advance_target"))
def branch_history(repo: BranchRepository, name: str, limit: int | None = None) -> list[dict[str, Any]]:
    """List commits reachable from a branch head, newest first."""
    repo, name = _repo(repo), _name(name)
    head = _head(repo, name)
    if limit is not None:
        if isinstance(limit, bool) or not isinstance(limit, int): raise TypeError("limit must be an integer or None")
        if limit < 0: raise BranchError([Diagnostic("invalid_limit", name, "limit must be non-negative")])
    if head is None:
        return []
    distances = _distances(repo, head)
    ordered = sorted(distances, key=lambda cid: (distances[cid], cid))
    if limit is not None:
        ordered = ordered[:limit]
    return [{"id": c.id, "parents": c.parents, "message": c.message, "author": c.author,
             "tree_size": len(c.tree), "distance": distances[c.id], "is_head": c.id == head}
            for c in (repo.commits[cid] for cid in ordered)]
def delete_branch(repo: BranchRepository, name: str, force: bool = False) -> dict[str, Any]:
    """Delete a branch ref after checked-out, protected, and merge-safety checks."""
    repo, name = _repo(repo), _name(name)
    if not isinstance(force, bool): raise TypeError("force must be a boolean")
    head = _head(repo, name)
    if name == repo.checked_out: raise BranchError([Diagnostic("checked_out_branch", name, f"branch {name!r} is checked out")])
    if name in repo.protected: raise BranchError([Diagnostic("protected_branch", name, f"branch {name!r} is protected")])
    default_head = repo.branches.get(repo.default_branch)
    merged = head is None or (default_head is not None and head in _distances(repo, default_head))
    if not merged and not force: raise BranchError([Diagnostic("unmerged_branch", name,
                                     f"branch {name!r} is not merged into {repo.default_branch!r}")])
    del repo.branches[name]
    return {"name": name, "target": head, "merged": merged,
            "forced_removal": bool(force and not merged), "deleted": True}
def seed_repository() -> BranchRepository:
    """Build a small repository with trunk history and one feature branch."""
    repo = BranchRepository()
    repo.commit("trunk", "Seed the design notes", {"design/keys.md": "Keys are hashes.\n"})
    repo.commit("trunk", "Document the queue", {"design/queue.md": "Queue is FIFO.\n"})
    create_branch(repo, "feature/merge", start_point="trunk")
    return repo
```
## Tests
### Input
```yaml
name: release/1.0
start_point: trunk
checkout: true
```
### Expected
```yaml
created: true
target_length: 64
checked_out: release/1.0
```
```python
def _err(kind, fn):
    try:
        fn()
    except kind as exc:
        return exc
    raise AssertionError(f"expected {kind.__name__}")

def test_create_branch_and_validation():
    repo = seed_repository()
    head = repo.branches["trunk"]
    ref = create_branch(repo, "release/1.0", start_point="trunk", checkout=True)
    assert (ref["name"], ref["target"], ref["source"], ref["checked_out"]) == ("release/1.0", head, "trunk", True)
    assert repo.checked_out == "release/1.0" and create_branch(repo, "hotfix", start_point=head)["target"] == head
    assert _err(BranchError, lambda: create_branch(repo, "release/1.0")).diagnostics[0].code == "duplicate_branch"
    assert _err(BranchError, lambda: create_branch(repo, "x", start_point="0" * 64)).diagnostics[0].code == "unknown_start_point"
    for bad in ("", "Feature", "a..b", "a//b", ".hidden", "topic.lock", "a/.x"):
        assert _err(BranchError, lambda b=bad: create_branch(repo, b)).diagnostics[0].code == "invalid_branch_name"
    for bad_call in (lambda: create_branch(repo, 5), lambda: create_branch(repo, "ok", start_point=7),
                     lambda: create_branch(repo, "ok", checkout="yes"), lambda: create_branch(object(), "ok")):
        _err(TypeError, bad_call)

def test_commits_merges_and_conflicts():
    left, right = BranchRepository(), BranchRepository()
    first = left.commit("trunk", "first", {"a.md": "alpha\n"})
    assert first == right.commit("trunk", "first", {"a.md": "alpha\n"}) and len(first) == 64
    third = left.commit("trunk", "second", {"b.md": "beta\n"}, author="alice")
    tree = dict(left.commits[third].tree)
    assert tree["a.md"] == hashlib.sha256(b"alpha\n").hexdigest() and set(tree) == {"a.md", "b.md"}
    assert commit_id(("p",), tree, "m", "a") == commit_id(("p",), dict(reversed(list(tree.items()))), "m", "a")
    assert commit_id((), tree, "m", "a") != commit_id(("p",), tree, "m", "a")
    for message, changes in (("", {"a.md": "x"}), ("two\nlines", {"a.md": "x"}), ("ok", {})):
        _err(BranchError, lambda m=message, c=changes: left.commit("trunk", m, c))
    for bad in (lambda: left.commit("trunk", "ok", {"../x": "x"}), lambda: left.commit("nope", "ok", {"a.md": "x"}),
                lambda: left.commit("trunk", "ok", {"a.md": "x"}, author="Bad Name")):
        _err(BranchError, bad)
    for bad_type in (lambda: left.commit("trunk", "ok", {"a.md": 3}), lambda: left.commit("trunk", "ok", [("a.md", "x")])):
        _err(TypeError, bad_type)
    repo = seed_repository()
    create_branch(repo, "feature/fast", start_point="trunk")
    tip = repo.commit("feature/fast", "Add notes", {"design/notes.md": "Notes.\n"})
    before = repo.branches["trunk"]
    ff = merge_branches(repo, "trunk", "feature/fast")
    assert (ff.kind, ff.commit_id, ff.base_commit, ff.target_after) == ("fast_forward", tip, before, tip)
    assert "classify_fast_forward" in ff.plan and merge_branches(repo, "trunk", "feature/fast").kind == "up_to_date"
    _err(TypeError, lambda: merge_branches(repo, "trunk", "feature/fast", author=7))
    _err(BranchError, lambda: merge_branches(repo, "feature/fast", "feature/fast"))
    _err(BranchError, lambda: merge_branches(repo, "trunk", "missing"))
    _err(BranchError, lambda: merge_branches(repo, "trunk", "feature/fast", message="bad\nmsg"))
    create_branch(repo, "feature/a", start_point="trunk")
    create_branch(repo, "feature/b", start_point="trunk")
    a_commit = repo.commit("feature/a", "Edit keys", {"design/keys.md": "Keys are SHA-256.\n"})
    b_commit = repo.commit("feature/b", "Edit queue", {"design/queue.md": "Queue is ordered.\n"})
    base = repo.branches["trunk"]
    merged = merge_branches(repo, "feature/a", "feature/b", message="Merge queue work", author="alice")
    assert (merged.kind, merged.base_commit, merged.target_before, merged.source_before) == ("three_way", base, a_commit, b_commit)
    assert merged.commit_id == merged.target_after and repo.commits[merged.commit_id].parents == (a_commit, b_commit)
    assert repo.commits[merged.commit_id].author == "alice" and merged.plan[-1] == "advance_target"
    clash = seed_repository()
    create_branch(clash, "left", start_point="trunk")
    create_branch(clash, "right", start_point="trunk")
    clash.commit("left", "Left keys", {"design/keys.md": "Left keys.\n", "left.md": "L\n"})
    clash.commit("right", "Right keys", {"design/keys.md": "Right keys.\n"})
    stored = set(clash.commits)
    result = merge_branches(clash, "left", "right")
    assert result.kind == "conflict" and result.commit_id is None and result.target_after == clash.branches["left"]
    assert set(clash.commits) == stored and result == merge_branches(clash, "left", "right")
    conflict = result.conflicts[0]
    assert [c.path for c in result.conflicts] == ["design/keys.md"] and conflict.kind == "both_modified"
    expected = tuple(hashlib.sha256(x).hexdigest() for x in (b"Keys are hashes.\n", b"Left keys.\n", b"Right keys.\n"))
    assert (conflict.base, conflict.target, conflict.source) == expected
    assert "design/keys.md" not in dict(result.merged_tree)
    assert _merge_trees({"p": "b"}, {"p": "t"}, {})[1][0].kind == "modify_delete"
    assert _merge_trees({"p": "b"}, {}, {"p": "s"})[1][0].kind == "delete_modify"
    add = BranchRepository()
    add.commit("trunk", "base", {"base.md": "b\n"})
    create_branch(add, "a", start_point="trunk")
    create_branch(add, "b", start_point="trunk")
    add.commit("a", "a add", {"same.md": "a\n"})
    add.commit("b", "b add", {"same.md": "b\n"})
    assert merge_branches(add, "a", "b").conflicts[0].kind == "add_add"

def test_history_and_limits():
    hist = seed_repository()
    create_branch(hist, "feature/hist", start_point="trunk")
    third = hist.commit("feature/hist", "Feature third", {"notes.md": "n\n"})
    hist.commit("trunk", "Trunk third", {"trunk.md": "t\n"})
    merged = merge_branches(hist, "trunk", "feature/hist")
    history = branch_history(hist, "trunk")
    assert merged.kind == "three_way" and len(history) == 5
    assert history[0]["id"] == hist.branches["trunk"] and history[0]["is_head"] and history[0]["distance"] == 0
    assert history[0]["parents"] == (merged.target_before, merged.source_before)
    ids = [entry["id"] for entry in history]
    assert len(ids) == len(set(ids)) and third in ids and ids[1:3] == sorted([merged.target_before, merged.source_before])
    assert [e["message"] for e in branch_history(hist, "feature/hist")][:2] == ["Feature third", "Document the queue"]
    assert [e["id"] for e in branch_history(hist, "feature/hist", limit=1)] == [third]
    assert branch_history(hist, "feature/hist", limit=0) == []
    empty_repo = BranchRepository()
    create_branch(empty_repo, "empty")
    assert branch_history(empty_repo, "empty") == []
    assert _err(BranchError, lambda: branch_history(hist, "missing")).diagnostics[0].code == "unknown_branch"
    assert _err(BranchError, lambda: branch_history(hist, "trunk", limit=-1)).diagnostics[0].code == "invalid_limit"
    _err(TypeError, lambda: branch_history(hist, "trunk", limit="2"))

def test_delete_branch_and_unborn_merges():
    repo = seed_repository()
    create_branch(repo, "feature/gone", start_point="trunk")
    repo.commit("feature/gone", "Unmerged work", {"wip.md": "w\n"})
    assert _err(BranchError, lambda: delete_branch(repo, "feature/gone")).diagnostics[0].code == "unmerged_branch"
    repo.protected.add("release")
    create_branch(repo, "release", start_point="trunk")
    assert _err(BranchError, lambda: delete_branch(repo, "release", force=True)).diagnostics[0].code == "protected_branch"
    assert _err(BranchError, lambda: delete_branch(repo, "trunk", force=True)).diagnostics[0].code == "checked_out_branch"
    repo.checked_out = "feature/gone"
    assert _err(BranchError, lambda: delete_branch(repo, "feature/gone", force=True)).diagnostics[0].code == "checked_out_branch"
    repo.checked_out = "trunk"
    forced = delete_branch(repo, "feature/gone", force=True)
    assert (forced["deleted"], forced["merged"], forced["forced_removal"]) == (True, False, True)
    create_branch(repo, "feature/merged")
    repo.commit("feature/merged", "Merged work", {"merged.md": "m\n"})
    merge_branches(repo, "trunk", "feature/merged")
    merged = delete_branch(repo, "feature/merged")
    assert merged["merged"] is True and merged["forced_removal"] is False
    empty = BranchRepository()
    create_branch(empty, "empty")
    assert delete_branch(empty, "empty")["target"] is None
    assert _err(BranchError, lambda: delete_branch(repo, "missing")).diagnostics[0].code == "unknown_branch"
    _err(TypeError, lambda: delete_branch(repo, "trunk", force=1))
    fresh = BranchRepository()
    create_branch(fresh, "empty")
    fresh.commit("trunk", "base", {"a.md": "a\n"})
    forward = merge_branches(fresh, "empty", "trunk")
    assert forward.kind == "fast_forward" and forward.base_commit is None and fresh.branches["empty"] == fresh.branches["trunk"]
    assert merge_branches(fresh, "trunk", "empty").kind == "up_to_date"
    create_branch(fresh, "blank")
    assert merge_branches(fresh, "trunk", "blank").kind == "up_to_date"
    assert set(seed_repository().branches) == {"trunk", "feature/merge"}

def _run_tests():
    tests = [test_create_branch_and_validation, test_commits_merges_and_conflicts,
             test_history_and_limits, test_delete_branch_and_unborn_merges]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} branch repository tests")

_run_tests()
```
## Examples
### Create, fast-forward, and list history
```python
demo = seed_repository()
ref = create_branch(demo, "feature/notes", start_point="trunk")
tip = demo.commit("feature/notes", "Add release notes", {"docs/notes.md": "Notes.\n"})
ff = merge_branches(demo, "trunk", "feature/notes")
print("created:", ref["name"], "merge:", ff.kind, "tip matches:", demo.branches["trunk"] == tip)
for entry in branch_history(demo, "trunk"):
    print(" ", entry["distance"], entry["message"], entry["author"])
```
### Resolve a clean three-way merge
```python
three = seed_repository()
create_branch(three, "feature/keys", start_point="trunk")
create_branch(three, "feature/queue", start_point="trunk")
three.commit("feature/keys", "Clarify keys", {"design/keys.md": "Keys are SHA-256.\n"})
three.commit("feature/queue", "Clarify queue", {"design/queue.md": "Queue is FIFO.\n"})
plan = merge_branches(three, "feature/keys", "feature/queue", message="Merge queue clarifications")
print("kind:", plan.kind, "paths:", [path for path, _ in plan.merged_tree], "plan:", plan.plan)
```
### Report a conflict and delete safely
```python
clash = seed_repository()
create_branch(clash, "left", start_point="trunk")
create_branch(clash, "right", start_point="trunk")
clash.commit("left", "Left edit", {"design/keys.md": "Left.\n"})
clash.commit("right", "Right edit", {"design/keys.md": "Right.\n"})
conflict = merge_branches(clash, "left", "right")
print("conflict:", conflict.kind, "unchanged:", conflict.target_before == conflict.target_after)
print("conflicts:", [(c.path, c.kind) for c in conflict.conflicts])
try:
    delete_branch(clash, "left")
except BranchError as exc:
    print("delete refused:", exc.diagnostics[0].code)
removed = delete_branch(clash, "left", force=True)
print("force deleted:", removed["name"], "merged:", removed["merged"])
```
## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-branch-repository`, version `2.0.0`, four capabilities |
| Content-addressed commits and branch creation | Conformant | Pure SHA-256 `commit_id`; name, duplicate and start-point rules tested |
| Merge classification and conflicts | Conformant | Up-to-date, fast-forward, three-way and sorted conflict cases tested |
| History and safe deletion | Conformant | Reachable commits, limits, checked-out, protected, unmerged and forced cases |
| Offline stdlib-only behavior | Conformant | Standard library only; no I/O, network, clock, or randomness |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid or duplicate branch name | `BranchError` with `invalid_branch_name` or `duplicate_branch` | Choose a lowercase unused name |
| Unknown branch or start point | `BranchError` with `unknown_branch` or `unknown_start_point` | Create the branch or pass a stored commit id |
| Empty changes or bad message | `BranchError` with `empty_changes` or `invalid_message` | Supply a path and one message line |
| Both sides change one path differently | `kind="conflict"`, sorted conflicts, refs unchanged | Resolve manually and commit |
| Delete unmerged branch without force | `BranchError` with `unmerged_branch` | Merge the branch or pass `force=True` |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `create_branch` | `create_branch(repo, name, start_point=None, checkout=False)` | branch ref dict |
| `merge_branches` | `merge_branches(repo, target, source, message=None, author="mam-team")` | `MergeResult` |
| `branch_history` | `branch_history(repo, name, limit=None)` | list of history dicts |
| `delete_branch` | `delete_branch(repo, name, force=False)` | deletion dict |
| `record_commit` | `record_commit(repo, branch, message, changes, author="mam-team")` | commit id |

## Related Modules

- [Document Store Repository](./repository.mam) — blob, commit, and checkout basics
- [Release Tag Repository](./tag-repository.mam) — immutable release tags over commits
- [Pack Index Repository](./pack-repository.mam) — deterministic packfiles and reachability GC
- [Repository Audit Log](./audit-repository.mam) — hash-chained log of ref updates and merges
- [Repository System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Repository templates](../../../templates/repository/)
- [Document Store Repository](./repository.mam)
- [Pack Index Repository](./pack-repository.mam)
